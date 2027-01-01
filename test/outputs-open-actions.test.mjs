// dsh-awesome-hud — 「产物」右键菜单新增的两个打开动作（v0.22.0）：
//  0) 在浮窗中打开：sidebarRight.openResource(address, { destination: "float" })，
//     与 DSH 官方文件菜单同款（只指定宿主，不展开右侧栏、不收起 HUD 面板）。
//  1) 用 xxx 打开：remote.session.openWorkspacePath({ path, application })，
//     应用名来自 remote.session.workspacePathApplications 里的 default 项；
//     答案未到时菜单先显示「使用默认应用打开」，300ms 内到达则原地换成应用名。
//  2) 能力缺失（旧 DSH 没有 options.destination / 没有 remote 会话 / 文件缺绝对路径）时
//     对应菜单项**不生成**，不留下点不动的死项。
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import {
  clientSource as source,
  extractConst,
  extractFunction,
  hudClient,
} from "./helpers/client-harness.mjs";

const read = (name) => readFileSync(new URL(`../lib/client.js`, import.meta.url), "utf8") && name;

/** 与 outputs-module.test.mjs 同构的 OutputsModule 沙箱（react stub + 受控 state）。 */
function loadOutputsModule(dict, extra = {}) {
  const states = [];
  const refs = [];
  const timers = new Map();
  const effects = [];
  let cursor = 0;
  let nextTimer = 1;
  const context = vm.createContext({
    Set,
    Number,
    Math,
    Map,
    String,
    Promise,
    react: {
      Fragment: "fragment",
      useState: (init) => {
        const index = cursor++;
        if (!(index in states)) states[index] = typeof init === "function" ? init() : init;
        return [states[index], (next) => {
          states[index] = typeof next === "function" ? next(states[index]) : next;
        }];
      },
      useRef: (init) => {
        const index = cursor++;
        if (!(index in refs)) refs[index] = { current: init };
        return refs[index];
      },
      useEffect: (effect) => { effects.push(effect); return undefined; },
      createElement: (type, props, ...children) => ({
        type: typeof type === "string" ? type : type?.name ?? "Component",
        props: props ?? {},
        children,
      }),
    },
    // v0.23.0：手动条目/隐藏表用会话级 localStorage，测试用内存实现。
    localStorage: (() => {
      const map = new Map();
      return {
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => { map.set(key, String(value)); },
        removeItem: (key) => { map.delete(key); },
      };
    })(),
    react_dom: { createPortal: (node) => node },
    document: { body: {} },
    window: {
      setTimeout: (fn, delay) => { const id = nextTimer++; timers.set(id, { fn, delay, cleared: false }); return id; },
      clearTimeout: (id) => { const timer = timers.get(id); if (timer !== undefined) timer.cleared = true; },
      addEventListener() {}, removeEventListener() {},
      innerWidth: 1280, innerHeight: 800,
    },
    ModuleHead: (props) => ({ type: "ModuleHead", props, children: [] }),
    HudMenu: (props) => ({ type: "HudMenu", props, children: [] }),
    // v0.22.3：定位文案与工作区菜单共用，测试沙箱给出同一实现。
    revealFolderLabel: (t, fileManager) => fileManager === "finder" ? t("workspaceMenuRevealFinder")
      : fileManager === "explorer" ? t("workspaceMenuRevealExplorer")
        : t("workspaceMenuRevealFolder"),
    // v0.22.3：产物行悬浮操作栏使用图标组件。
    Icon: (props) => ({ type: "Icon", props, children: [] }),
    folderIcon: () => ({ type: "folder-icon", props: {}, children: [] }),
    // v0.24.3：「···」更多按钮的图标（沙箱里给一个可断言的占位组件）。
    moreIcon: (size) => ({ type: "MoreIcon", props: { size }, children: [] }),
    // v0.24.3：菜单锚点常量（「···」按钮兜底用）。
    HUD_MENU_MARGIN: 8,
    MenuIcon: (props) => ({ type: "MenuIcon", props, children: [] }),
    resolveComposerTarget: async () => null,
    copyWithToast: async () => false,
    call: async () => { throw new Error("no host"); },
    toast: () => {},
    t: (key) => dict[key] ?? key,
    interpolate: (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? ""),
    getPanelSide: () => "right",
    ...extra,
  });
  vm.runInContext(
    `${extractConst("LIST_PREVIEW_COUNT")}\n${extractConst("OUTPUTS_PREVIEW_COUNT")}\n${extractConst("FILE_TIP_DELAY_MS")}\n${extractConst("HOVER_TIP_CLOSE_DELAY_MS")}\n${extractConst("HUD_HOVERCARD_GAP")}\n${extractConst("HUD_HOVERCARD_MARGIN")}\n${extractConst("OUTPUT_APP_WAIT_MS")}\n`
    + `${extractConst("OUTPUT_MANUAL_MAX")}\n${extractConst("OUTPUT_HIDDEN_MAX")}\n`
    + `${extractConst("OUTPUT_MANUAL_KEY")}\n${extractConst("OUTPUT_HIDDEN_KEY")}\n`
    + `${extractConst("outputsRefreshHooks")}\n`
    + `${extractFunction("loadJsonStorage")}\n${extractFunction("isStorageRecord")}\n`
    + `${extractFunction("commitStorage")}\n${extractFunction("outputScopeRecord")}\n`
    + `${extractFunction("writeOutputScopeRecord")}\n`
    + `${extractFunction("hudOutsideTipPlacement")}\n${extractFunction("hudOutsideTipStyle")}\n${extractFunction("cancelHoverTipClose")}\n${extractFunction("armHoverTipClose")}\n${extractFunction("hudHoverCardPath")}\n${extractFunction("hudHoverCardContent")}\n${extractFunction("formatHoverDateTime")}\n${extractFunction("previewListRows")}\n`
    + `${extractFunction("listMoreButton")}\n${extractFunction("splitRelativePath")}\n${extractFunction("outputExtensionOf")}\n`
    + `${extractFunction("outputFileMention")}\n${extractFunction("chatAddToastKey")}\n`
    + `async ${extractFunction("addPathToChat")}\n${extractFunction("OutputsModule")}\n`
    + `this.OutputsModule = OutputsModule; this.OUTPUT_APP_WAIT_MS = OUTPUT_APP_WAIT_MS;`,
    context,
  );
  const render = (props) => { cursor = 0; effects.length = 0; return context.OutputsModule(props); };
  /** 触发到期的计时器（按 delay 过滤，未清除的才执行）。 */
  const fireTimers = (delay) => {
    for (const [, timer] of timers) {
      if (timer.clear === true || timer.cleared === true) continue;
      if (delay !== undefined && timer.delay !== delay) continue;
      timer.cleared = true;
      timer.fn();
    }
  };
  return { render, fireTimers, context, wait: context.OUTPUT_APP_WAIT_MS };
}

const walk = (node) => {
  if (node === null || node === undefined) return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  if (typeof node !== "object") return [node];
  return [node, ...(node.children ?? []).flatMap(walk)];
};

/** 打开某个产物行的右键菜单，返回第一帧渲染出的菜单元素。 */
function openMenu(runtime, props, file, x = 20, y = 30) {
  let tree = runtime.render(props);
  const row = walk(tree).find((node) => node.type === "button" && node.props.className === "hud-output-row");
  assert.ok(row, "应渲染产物行");
  row.props.onContextMenu({ preventDefault() {}, stopPropagation() {}, clientX: x, clientY: y });
  return openMenuFromTree(runtime, props);
}

function openMenuFromTree(runtime, props) {
  const tree = runtime.render(props);
  const menu = walk(tree).find((node) => node.type === "HudMenu");
  assert.ok(menu, "右键后应出现菜单");
  return menu;
}

const keyOf = (items) => items.map((item) => item.key);
const itemOf = (items, key) => items.find((item) => item.key === key);

const baseFile = {
  path: "docs/a.md",
  name: "a.md",
  dir: "docs",
  display: "docs/a.md",
  absolutePath: "/abs/docs/a.md",
  address: "dsh-resource://file/session/s1/docs/a.md",
};

/** 目录里取一次 zh 字典（字典键在渲染后作为文案出现）。 */
const { zh } = hudClient().dictionaries[0];

test("能力齐备：菜单顺序对齐官方（浮窗在显示之前，默认应用在其后）", () => {
  const runtime = loadOutputsModule(zh);
  const props = {
    files: [baseFile], limit: 10, truncated: false, fold: false,
    sessionId: "s1", sendSessionId: "s1", onOpen() {}, onFoldChange() {},
    canOpenFloat: true, canOpenNative: true,
    onOpenFloat() {}, onOpenWithApplication() {}, applicationsOf: async () => null, cachedApplicationOf: () => null,
  };
  const menu = openMenu(runtime, props, baseFile);
  assert.deepEqual(
    JSON.parse(JSON.stringify(keyOf(menu.props.items))),
    ["add-to-chat", "float", "reveal", "open-app", "copy-name", "copy-relative", "copy-absolute", "remove-output"],
  );
  assert.equal(itemOf(menu.props.items, "float").label, zh.outputsOpenInFloat);
  // 关联答案未到时用官方通用文案，而不是空白或应用名。
  assert.equal(itemOf(menu.props.items, "open-app").label, zh.outputsOpenDefaultApp);
});

test("能力缺失：浮窗项 / 默认应用项分别隐藏，其余菜单不变", () => {
  const runtime = loadOutputsModule(zh);
  const base = {
    files: [baseFile], limit: 10, truncated: false, fold: false,
    sessionId: "s1", sendSessionId: "s1", onOpen() {}, onFoldChange() {},
  };
  // 旧 DSH：既没有 openResource 也没有官方 remote 会话。
  const legacy = openMenu(runtime, { ...base, canOpenFloat: false, canOpenNative: false }, baseFile);
  assert.deepEqual(
    JSON.parse(JSON.stringify(keyOf(legacy.props.items))),
    ["add-to-chat", "reveal", "copy-name", "copy-relative", "copy-absolute", "remove-output"],
  );
  // 只有浮窗能力。
  const floatOnly = openMenu(runtime, { ...base, canOpenFloat: true, canOpenNative: false }, baseFile);
  assert.deepEqual(JSON.parse(JSON.stringify(keyOf(floatOnly.props.items))), ["add-to-chat", "float", "reveal", "copy-name", "copy-relative", "copy-absolute", "remove-output"]);
  // 只有默认应用能力。
  const nativeOnly = openMenu(runtime, { ...base, canOpenFloat: false, canOpenNative: true }, baseFile);
  assert.deepEqual(JSON.parse(JSON.stringify(keyOf(nativeOnly.props.items))), ["add-to-chat", "reveal", "open-app", "copy-name", "copy-relative", "copy-absolute", "remove-output"]);
});

test("浮窗项：只调用 onOpenFloat，不触碰 onOpen / onOpenWithApplication", () => {
  const runtime = loadOutputsModule(zh);
  const calls = [];
  const props = {
    files: [baseFile], limit: 10, truncated: false, fold: false,
    sessionId: "s1", sendSessionId: "s1", onOpen: () => calls.push("open"), onFoldChange() {},
    canOpenFloat: true, canOpenNative: true,
    onOpenFloat: (file) => calls.push(["float", file.path]),
    onOpenWithApplication: () => calls.push("native"),
    applicationsOf: async () => null, cachedApplicationOf: () => null,
  };
  const menu = openMenu(runtime, props, baseFile);
  itemOf(menu.props.items, "float").run();
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [["float", "docs/a.md"]]);
});

test("默认应用项：先在 300ms 内回退文案，答案到达后原地换成应用名并带图标", async () => {
  const runtime = loadOutputsModule(zh);
  const application = { id: "com.microsoft.VSCode", name: "Visual Studio Code.app", default: true, icon: "data:image/png;base64,AA" };
  const props = {
    files: [baseFile], limit: 10, truncated: false, fold: false,
    sessionId: "s1", sendSessionId: "s1", onOpen() {}, onFoldChange() {},
    canOpenFloat: false, canOpenNative: true,
    onOpenFloat() {}, onOpenWithApplication() {},
    applicationsOf: async () => application, cachedApplicationOf: () => null,
  };
  const first = openMenu(runtime, props, baseFile);
  assert.equal(itemOf(first.props.items, "open-app").label, zh.outputsOpenDefaultApp, "首帧是通用文案");
  await new Promise((resolve) => setTimeout(resolve, 0));
  const settled = openMenuFromTree(runtime, props);
  const appItem = itemOf(settled.props.items, "open-app");
  assert.equal(appItem.label, "用 Visual Studio Code.app 打开");
  assert.equal(appItem.icon.src, application.icon);
});

test("答案超时：保持通用文案，迟到答案不再改动标签", async () => {
  const runtime = loadOutputsModule(zh);
  let resolveQuery;
  const props = {
    files: [baseFile], limit: 10, truncated: false, fold: false,
    sessionId: "s1", sendSessionId: "s1", onOpen() {}, onFoldChange() {},
    canOpenFloat: false, canOpenNative: true,
    onOpenFloat() {}, onOpenWithApplication() {},
    applicationsOf: () => new Promise((resolve) => { resolveQuery = resolve; }),
    cachedApplicationOf: () => null,
  };
  openMenu(runtime, props, baseFile);
  // 查询在一个微任务里发起，先让出一次事件循环再让计时器到期。
  await new Promise((resolve) => setTimeout(resolve, 0));
  runtime.fireTimers(runtime.wait);
  resolveQuery({ id: "x", name: "Late.app", default: true, icon: null });
  await new Promise((resolve) => setTimeout(resolve, 0));
  const after = openMenuFromTree(runtime, props);
  assert.equal(itemOf(after.props.items, "open-app").label, zh.outputsOpenDefaultApp, "超时后不再回填");
});

test("无默认应用：即使答案到达也显示通用文案，且不带图标", async () => {
  const runtime = loadOutputsModule(zh);
  const props = {
    files: [baseFile], limit: 10, truncated: false, fold: false,
    sessionId: "s1", sendSessionId: "s1", onOpen() {}, onFoldChange() {},
    canOpenFloat: false, canOpenNative: true,
    onOpenFloat() {}, onOpenWithApplication() {},
    applicationsOf: async () => null, cachedApplicationOf: () => null,
  };
  openMenu(runtime, props, baseFile);
  await new Promise((resolve) => setTimeout(resolve, 0));
  const menu = openMenuFromTree(runtime, props);
  const item = itemOf(menu.props.items, "open-app");
  assert.equal(item.label, zh.outputsOpenDefaultApp);
  assert.equal(item.icon.src, undefined);
});

test("点击默认应用项：把文件与应用 id 交给 onOpenWithApplication", () => {
  const runtime = loadOutputsModule(zh);
  const application = { id: "com.microsoft.VSCode", name: "Visual Studio Code.app", default: true, icon: null };
  const calls = [];
  const props = {
    files: [baseFile], limit: 10, truncated: false, fold: false,
    sessionId: "s1", sendSessionId: "s1", onOpen() {}, onFoldChange() {},
    canOpenFloat: false, canOpenNative: true,
    onOpenFloat() {},
    onOpenWithApplication: (file, id) => calls.push([file.path, id]),
    applicationsOf: async () => application,
    cachedApplicationOf: () => application,
  };
  const menu = openMenu(runtime, props, baseFile);
  itemOf(menu.props.items, "open-app").run();
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [["docs/a.md", "com.microsoft.VSCode"]]);
  const windowsMenu = openMenu(loadOutputsModule(zh), { ...props, fileManager: "explorer" }, baseFile);
  itemOf(windowsMenu.props.items, "open-app").run();
  assert.deepEqual(calls[1], ["docs/a.md", undefined]);
});

test("接线：HudPanel 用官方能力探测并注入五个 prop", () => {
  // 浮窗能力只看 openResource 是否存在（不做版本探测）。
  assert.match(source, /const outputsCanOpenFloat = typeof ctx\.get\?\.\("sidebarRight"\)\?\.openResource === "function";/);
  // 浮窗调用带 destination: "float"，与官方一致。
  assert.match(source, /sidebar\.openResource\(address, \{ destination: "float" \}\)/);
  // 桌面能力来自官方探测（v0.24.4：desktopFiles.canOpen，旧 canOpenWorkspacePath 兜底），每页一次。
  assert.match(source, /await officialCanOpenWithApplication\(ctx\)/);
  assert.match(source, /function officialCanOpenWithApplication\(ctx\)/);
  // 关联查询与打开动作都走统一兼容层（v0.24.4：desktopFiles 优先、旧 remote.session 兜底）。
  assert.match(source, /officialApplicationsOf\(ctx, absolute\)/);
  assert.match(source, /deps\.call\("workspace\/open-file", \{/);
  assert.match(source, /officialRequestPathAction\(deps\.ctx, absolute, \{ application \}\)/);
  assert.match(source, /const OUTPUT_OPEN_TIMEOUT_MS = 25000;/);
  // HudPanel 只做薄封装：把会话/工作区/超时交给模块级请求函数。
  assert.match(source, /const openOutputWithApplication = \(file, applicationId\) => requestOpenWithApplication\(\{/);
  assert.match(source, /cwd: target\?\.path \?\? summary\?\.cwd \?\? ""/);
  // 关联答案按扩展名缓存（与官方 associationKey 同义）。
  assert.match(source, /`extension:\$\{name\.slice\(dot\)\}`/);
  // 五个 prop 注入到产物模块。
  // 五个 prop 以对象字面量注入产物模块（`prop,` 简写或 `prop: value` 均可）。
  for (const prop of ["canOpenFloat", "canOpenNative", "onOpenFloat", "onOpenWithApplication", "applicationsOf"]) {
    assert.match(source, new RegExp(`${prop}[:,\\s]`), `应注入 ${prop}`);
  }
  // 官方普通打开（左键）未被改动。
  assert.match(source, /target\.openResource\(address\);/);
});

test("源码：等待窗口为 300ms，且与官方 FIRST_ANSWER_WAIT_MS 一致", () => {
  const wait = Number(extractConst("OUTPUT_APP_WAIT_MS").match(/=\s*(\d+)/)[1]);
  assert.equal(wait, 300);
  // 关闭菜单时让在途答案失效。
  assert.match(source, /appSeqRef\.current \+= 1;\s*\n\s*setMenu\(null\);/);
});

test("字典：五个新键中英成对且非空", () => {
  const { zh: zhDict, en: enDict } = hudClient().dictionaries[0];
  for (const key of ["outputsOpenInFloat", "outputsOpenDefaultApp", "outputsOpenWithApp", "outputsOpenAppFailed", "outputsOpenFloatFailed"]) {
    assert.equal(typeof zhDict[key], "string", `zh 缺少 ${key}`);
    assert.equal(typeof enDict[key], "string", `en 缺少 ${key}`);
    assert.ok(zhDict[key].length > 0 && enDict[key].length > 0, `${key} 不能为空`);
  }
  // 应用名占位符必须在文案里，否则「用 xxx 打开」会丢名字。
  assert.match(zhDict.outputsOpenWithApp, /\{app\}/);
  assert.match(enDict.outputsOpenWithApp, /\{app\}/);
});

test("菜单图标：应用图标失败时回退到官方打开图标", () => {
  assert.match(source, /className: "hud-menu-app-icon"/);
  assert.match(source, /onError: \(\) => setFailed\(true\)/);
  assert.match(source, /officialIcon\("IconRightUpOutlineRegular"\)|name: "IconRightUpOutlineRegular"/);
});

// —— v0.22.0 冷启动修复：宿主路由优先 + 官方回落 + 20s 看门狗 ——

/** 只加载 requestOpenWithApplication 的沙箱（假 window 计时器 + 记录调用）。 */
function loadOpenRequest(options = {}) {
  const timers = new Map();
  let nextTimer = 1;
  const events = { calls: [], toasts: [], official: [] };
  const session = options.session ?? {
    openWorkspacePath: async (payload) => { events.official.push(payload); return { ok: true }; },
  };
  // v0.24.4：官方 0.3.0 起把「默认应用」能力放在 remote.desktopFiles 上（canOpen / applications / open）。
  const desktopFiles = options.desktopFiles ?? {
    canOpen: async () => ({ ok: true, value: true }),
    applications: async () => ({ ok: true, value: [] }),
    open: async (request) => { events.official.push(request); return { ok: true }; },
  };
  const context = vm.createContext({
    Promise, Error, String, RegExp, Object, Array,
    window: {
      setTimeout: (fn, delay) => { const id = nextTimer++; timers.set(id, { fn, delay, cleared: false }); return id; },
      clearTimeout: (id) => { const timer = timers.get(id); if (timer !== undefined) timer.cleared = true; },
    },
  });
  // extractFunction 从 `function <name>(` 起截取，async 声明需要补回关键字，否则 await 不是合法语句。
  const fn = (name) => `${source.includes(`async function ${name}(`) ? "async " : ""}${extractFunction(name)}`;
  vm.runInContext(
    `${fn("officialSessionOf")}\n${fn("officialDesktopFilesOf")}\n`
    + `${fn("officialApplicationsOf")}\n${fn("officialRequestPathAction")}\n`
    + `${fn("requestOpenWithApplication")}\n`
    + `this.requestOpenWithApplication = requestOpenWithApplication;`,
    context,
  );
  const deps = {
    call: (method, payload) => {
      events.calls.push({ method, payload });
      return options.call === undefined ? Promise.resolve({ opened: true, stage: "official" }) : options.call(method, payload);
    },
    toast: (message, level) => events.toasts.push({ message, level }),
    t: (key) => zh[key] ?? key,
    interpolate: (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? ""),
    ctx: { get: (key) => (key === "remote.session" ? session : key === "remote" ? { session, desktopFiles } : undefined) },
    sessionId: "s1",
    cwd: "/ws",
    timeoutMs: 25000,
  };
  return {
    events,
    deps,
    timers,
    run: (file, applicationId) => context.requestOpenWithApplication(deps, file, applicationId),
    /** 触发看门狗（20s）计时器。 */
    fireTimeout: () => {
      for (const [, timer] of timers) {
        if (timer.cleared === true || timer.delay !== 25000) continue;
        timer.cleared = true;
        timer.fn();
      }
    },
  };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test("冷启动修复：优先调用宿主 workspace/open-file，成功时保持静默", async () => {
  const runtime = loadOpenRequest();
  await runtime.run(baseFile, "/Applications/Visual Studio Code.app");
  await flush();
  assert.equal(runtime.events.calls.length, 1);
  assert.equal(runtime.events.calls[0].method, "workspace/open-file");
  assert.deepEqual(JSON.parse(JSON.stringify(runtime.events.calls[0].payload)), {
    sessionId: "s1", cwd: "/ws", path: "docs/a.md", application: "/Applications/Visual Studio Code.app",
  });
  assert.equal(runtime.events.official.length, 0, "宿主成功时不应再碰官方接口");
  assert.equal(runtime.events.toasts.length, 0, "成功路径保持静默");
});

test("冷启动修复：旧宿主没有该路由（unknown method）时回落官方接口", async () => {
  const runtime = loadOpenRequest({ call: async () => { throw new Error("unknown method workspace/open-file"); } });
  await runtime.run(baseFile, "/Applications/Visual Studio Code.app");
  await flush();
  assert.equal(runtime.events.official.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(runtime.events.official[0])), {
    path: "/abs/docs/a.md", application: "/Applications/Visual Studio Code.app",
  });
  assert.equal(runtime.events.toasts.length, 0);
});

test("冷启动修复：宿主返回失败时 toast 带上宿主原因", async () => {
  const runtime = loadOpenRequest({ call: async () => { throw new Error("打开失败：系统默认应用；no such app"); } });
  await runtime.run(baseFile, "/Applications/NoSuch.app");
  await flush();
  assert.equal(runtime.events.toasts.length, 1);
  assert.equal(runtime.events.toasts[0].level, "error");
  assert.match(runtime.events.toasts[0].message, /^无法打开该文件：/);
  assert.match(runtime.events.toasts[0].message, /no such app/);
});

test("冷启动修复：请求挂起 20 秒后提示超时", async () => {
  const runtime = loadOpenRequest({ call: () => new Promise(() => {}) });
  // 请求本身不会 settle，先拿到 Promise 再手动推进计时器。
  const pending = runtime.run(baseFile, "/Applications/Visual Studio Code.app");
  await flush();
  assert.equal(runtime.events.toasts.length, 0, "超时前不应提示");
  runtime.fireTimeout();
  await pending;
  await flush();
  assert.equal(runtime.events.toasts.length, 1);
  assert.equal(runtime.events.toasts[0].message, zh.outputsOpenAppTimeout);
});

test("冷启动修复：缺相对路径时不发请求，直接给出可读原因", async () => {
  const runtime = loadOpenRequest();
  await runtime.run({ ...baseFile, path: "" }, undefined);
  await flush();
  assert.equal(runtime.events.calls.length, 0);
  assert.equal(runtime.events.toasts.length, 1);
  assert.match(runtime.events.toasts[0].message, /^无法打开该文件：/);
});
