// dsh-awesome-hud — 「产物 / Outputs」模块（v0.21.5 语义）：
//  0) 只认**本会话及其子会话**证据：write/edit 的 file_path 与 present 的 files[].path；
//     不再扫描工作区、不读每轮摘要，避免其它会话的产物与用户自己的编辑混进来。
//  1) 汇总本会话**所有轮次**里指定格式、位于工作区内、仍存在的改动文件；
//     按最后改动轮次倒序，最多展示 OUTPUT_LIMIT（10）个；界面默认先显示前 5 个、可展开全部。
//  2) 点击行在官方右侧栏打开文件内容：地址按 DSH 的 file 资源语法逐段编码。
//  3) 客户端：默认位于 git 之上、无产物时整模块隐藏、新建会话页不展示。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { access, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  OUTPUT_EXTENSIONS,
  OUTPUT_LIMIT,
  Config,
  collectOutputs,
  isOutputCandidatePath,
  sessionFileAddress,
} from "../lib/index.js";
import {
  clientSource as source,
  extractArrowHandler,
  extractConst,
  extractFunction,
  hudClient,
} from "./helpers/client-harness.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const plain = (value) => JSON.parse(JSON.stringify(value));

/** 构造一条 workspace/changes 事件（只带 host 侧真正用到的字段）。 */
const changeEvent = (seq, turn) => ({ type: "workspace/changes", seq, data: { turn } });

/** 构造一个按 seq 返回摘要的 summaryFor。 */
const summariesOf = (table) => (seq) => table[seq];

test("格式白名单：默认 21 种扩展名（压缩包已移出）、大小写不敏感，其它一律排除", () => {
  assert.deepEqual(
    [...OUTPUT_EXTENSIONS].sort(),
    ["csv", "doc", "docx", "gif", "html", "jpeg", "jpg", "m4v", "md", "mov", "mp4",
      "pdf", "png", "ppt", "pptx", "svg", "txt", "webm", "webp", "xls", "xlsx"].sort(),
    "默认白名单应恰为约定的 21 项",
  );
  // v0.23.0：压缩包格式不再默认监控；用户可在设置里手动加回（传入 extensions 后生效）。
  for (const ext of ["zip", "tar", "gz", "tgz", "rar", "7z"]) {
    assert.equal(isOutputCandidatePath(`dist/a.${ext}`), false, `.${ext} 默认不应入选`);
    assert.equal(isOutputCandidatePath(`dist/a.${ext}`, [...OUTPUT_EXTENSIONS, ext]), true, `.${ext} 加入设置后应入选`);
  }
  assert.equal(isOutputCandidatePath("docs/a.md", []), false, "清空监控格式后不自动收录任何文件");
  for (const ext of OUTPUT_EXTENSIONS) {
    assert.equal(isOutputCandidatePath(`docs/a.${ext}`), true, `.${ext} 应入选`);
    assert.equal(isOutputCandidatePath(`docs/a.${ext.toUpperCase()}`), true, `.${ext.toUpperCase()} 应入选`);
  }
  for (const path of ["a.ts", "a.json", "a.png.bak", "a", "docs/", "../a.md", "/abs/a.md", "C:/a.md", "a/b/../c.md", ""]) {
    assert.equal(isOutputCandidatePath(path), false, `${path} 不应入选`);
  }
  assert.equal(isOutputCandidatePath(undefined), false);
});

// v0.21.10：视频、旧版 Office 与 txt 入选；cd 与 clark 等旧格式不再入选。
// v0.23.0：压缩包从默认白名单移除，只在设置里显式添加后纳入。
test("格式白名单：视频/旧版 Office/txt 默认入选，压缩包默认排除可手动加回", () => {
  for (const path of [
    "media/clip.mp4", "media/clip.mov", "media/clip.webm", "media/clip.m4v", "media/CLIP.MP4",
    "docs/old.doc", "docs/old.xls", "docs/old.ppt", "docs/notes.txt",
  ]) {
    assert.equal(isOutputCandidatePath(path), true, `${path} 应入选`);
  }
  const withArchives = [...OUTPUT_EXTENSIONS, "zip", "tar", "gz", "tgz", "rar", "7z"];
  for (const path of ["dist/bundle.zip", "dist/bundle.tar", "dist/bundle.tar.gz", "dist/bundle.tgz", "dist/bundle.rar", "dist/bundle.7z"]) {
    assert.equal(isOutputCandidatePath(path), false, `${path} 默认不应入选`);
    assert.equal(isOutputCandidatePath(path, withArchives), true, `${path} 手动加回后应入选`);
  }
  for (const path of ["notes/a.cd", "notes/b.clark", "a.cd", "a.clark", "a.json", "a.exe"]) {
    assert.equal(isOutputCandidatePath(path), false, `${path} 不应入选`);
  }
});

/** 构造一条 durable 的 write/edit 工具调用（v0.21.4 起产物唯一的证据来源）。 */
const writeCall = (seq, turn, path, name = "write", time) => ({
  type: "tool/call",
  seq,
  ...(time === undefined ? {} : { time }),
  data: { turn, name, arguments: JSON.stringify({ file_path: path }) },
});

test("collectOutputs：跨全部轮次取并集，同一文件以最后一次改动为准", async () => {
  const events = [];
  for (let turn = 1; turn <= 30; turn += 1) {
    events.push(writeCall(turn * 10, turn, `docs/t${turn}.md`));
    // shared.md 每轮都改一次：同一路径只保留最后一条，轮次取 30。
    events.push(writeCall(turn * 10 + 1, turn, "docs/shared.md"));
  }
  const base = { sessionId: "s1", events, exists: async () => true };
  const output = await collectOutputs(base);
  assert.equal(output.total, 31, "去重后的候选总数 = 30 个独立文件 + 1 个共享文件");
  assert.equal(output.files.length, 10, "展示仍受 10 条上限约束");
  assert.equal(output.truncated, true);
  assert.equal(output.files.map((file) => file.path).includes("docs/t1.md"), false, "最早的轮次排在 10 名之外");

  const all = await collectOutputs({ ...base, limit: 100 });
  const allPaths = all.files.map((file) => file.path);
  assert.ok(allPaths.includes("docs/t1.md"), "放大上限后能拿到最早轮次的文件");
  assert.equal(allPaths.filter((path) => path === "docs/shared.md").length, 1, "同一文件只出现一次");
  const shared = all.files.find((file) => file.path === "docs/shared.md");
  assert.equal(shared.turn, 30, "重复改动取最后一次轮次");
  assert.equal(all.files[0].turn, 30, "按最后改动倒序");
});

test("collectOutputs：按最后改动倒序，最多 10 个并标记截断", async () => {
  const events = [];
  for (let index = 1; index <= 30; index += 1) events.push(writeCall(index, 1, `out/f${index}.png`));
  const output = await collectOutputs({ sessionId: "s1", events, exists: async () => true });
  assert.equal(OUTPUT_LIMIT, 10);
  assert.equal(output.files.length, 10, "只返回 10 个");
  assert.equal(output.total, 30);
  assert.equal(output.truncated, true);
  assert.equal(output.files[0].path, "out/f30.png", "同一轮内按事件序号倒序");
  const small = await collectOutputs({ sessionId: "s1", events, exists: async () => true, limit: 3 });
  assert.equal(small.files.length, 3);
  assert.equal(small.truncated, true);
  const exact = await collectOutputs({ sessionId: "s1", events: events.slice(0, 3), exists: async () => true });
  assert.equal(exact.truncated, false, "不足 10 个时不算截断");
});

test("collectOutputs：只保留仍存在的文件，且存在性检查有次数上限", async () => {
  const events = [];
  for (let index = 1; index <= 30; index += 1) events.push(writeCall(index, 1, `out/f${index}.md`));
  const checks = [];
  const output = await collectOutputs({
    sessionId: "s1",
    events,
    limit: 100,
    exists: async (path) => {
      checks.push(path);
      // 前 10 个已被删除
      const index = Number(path.match(/f(\d+)\.md/)[1]);
      return index > 10;
    },
  });
  assert.equal(output.files.length, 20, "删除的文件不进列表");
  assert.equal(output.files[0].path, "out/f30.md");
  assert.equal(new Set(checks).size, checks.length, "同一路径不重复检查");
  assert.ok(output.stats <= 64, "存在性检查次数受 statLimit 约束");

  const capped = await collectOutputs({ sessionId: "s1", events, exists: async () => false, statLimit: 5 });
  assert.equal(capped.files.length, 0);
  assert.equal(capped.stats, 5, "到达次数上限即停止检查");
});

test("collectOutputs：坏事件安全跳过，不抛错", async () => {
  const events = [
    null, undefined, { type: "other", seq: 1 }, { type: "tool/call" },
    { type: "tool/call", seq: 2, data: { turn: 1, name: "write", arguments: "not json" } },
    writeCall(3, 1, "a.md"),
    writeCall(4, 1, "b.pdf"),
    writeCall(5, 2, "src/deep/a.png"),
  ];
  const output = await collectOutputs({ sessionId: "s1", events, exists: async () => true });
  assert.deepEqual(output.files.map((file) => file.path), ["src/deep/a.png", "b.pdf", "a.md"]);
  const nested = output.files[0];
  assert.equal(nested.name, "a.png");
  assert.equal(nested.dir, "src/deep");
  assert.equal(output.files[2].display, "a.md", "工具证据的展示名就是路径");
});

test("会话文件地址：逐段编码，`:` 保持字面，与 DSH 的 file 资源语法一致", () => {
  assert.equal(sessionFileAddress("s1", "src/a.md"), "dsh-resource://file/session/s1/src/a.md");
  assert.equal(
    sessionFileAddress("s 1", "src/a b#c?.md"),
    "dsh-resource://file/session/s%201/src/a%20b%23c%3F.md",
    "空格/#/? 逐段编码",
  );
  assert.equal(sessionFileAddress("s1", "docs/报告.md"), "dsh-resource://file/session/s1/docs/%E6%8A%A5%E5%91%8A.md");
  assert.equal(sessionFileAddress("s1", "a:b.md"), "dsh-resource://file/session/s1/a:b.md", "`:` 保持字面");
  assert.equal(sessionFileAddress("s1", "./x/y.png"), "dsh-resource://file/session/s1/x/y.png", "去掉前导 ./");
});

test("宿主契约：默认开启、命令在白名单里、图标资产已放行", async () => {
  const outputsSchema = Config.dict.modules.dict.outputs;
  assert.equal(outputsSchema.type, "boolean", "modules.outputs 是布尔开关");
  assert.equal(outputsSchema.meta.default, true, "新模块默认开启");
  const hostSource = await readFile(join(root, "lib/index.js"), "utf8");
  assert.match(hostSource, /async "outputs"\(/, "outputs 必须在 API 方法白名单里");
  assert.match(hostSource, /"outputs\.svg": "svg"/, "图标必须在资产白名单里");
  await access(join(root, "assets/icons/outputs.svg"));
});

test("客户端接线：默认位于 git 之上、新建会话页不展示、说明页与文案齐全", () => {
  const moduleKeys = vm.runInNewContext(`${extractConst("MODULE_KEYS")}\nMODULE_KEYS;`);
  const newSessionKeys = vm.runInNewContext(`${extractConst("NEW_SESSION_MODULE_KEYS")}\nNEW_SESSION_MODULE_KEYS;`);
  assert.equal(moduleKeys.indexOf("outputs"), moduleKeys.indexOf("git") - 1, "默认位于 git 之上");
  assert.equal(newSessionKeys.includes("outputs"), false, "新建会话页不展示该模块");
  // v0.23.3：只要宿主支持 outputs 路由、且（有产物文件或手动添加开关已开）才渲染模块；
  // 两者都不满足时整块隐藏，不再展示空态。
  assert.match(source, /if \(activeModules\.outputs === false \|\| outputs\?\.unsupported === true\) return null;/, "模块关闭或旧宿主缺路由时才隐藏");
  assert.match(source, /const manualAddOn = outputs\?\.manualAdd === true \|\| outputsSettings\?\.manualAdd === true;/);
  assert.match(source, /if \(outputs === null && !manualAddOn\) return null;/);
  assert.match(source, /if \(outputFiles\.length === 0 && !manualAddOn\) return null;/, "无产物且未开手动添加时不渲染模块");
  assert.doesNotMatch(source, /supported: outputs\.supported !== false/, "不再向组件传 supported");
  assert.match(source, /const refreshOutputs = async \(optimistic = null\) => \{/, "轮询存在");
  assert.match(source, /const polls = \[refreshGit, refreshSubagents, refreshPlans, refreshSessionFailure\];/, "git/子代理/计划/会话失败并入 5 秒轮询批次");
  assert.match(source, /void refreshOutputs\(\);/, "产物刷新在同一 5 秒批次里触发");
  assert.match(source, /withOptimisticOutput\(prev, entry\)/, "手动添加后先乐观插入列表顶部");
  assert.equal(source.includes("const manual = Object.entries(manualRecord).map(([path, addedAt]) => ({ path, addedAt }));"), true, "客户端按宿主约定发送手动条目数组（记录表在本地）");
  assert.match(source, /setOutputs\(null\);/, "新建会话页/切会话时清空快照");
  // v0.21.2：折叠状态按会话保存，默认集里产物是展开（false）。
  assert.match(source, /const FOLD_MODULE_KEYS = Object\.freeze\(\["context", "usage", "git", "outputs"/);
  assert.match(source, /return \{ context: false, tasks: false, subagents: false, sidechat: false, plans: false, outputs: false/, "默认集包含产物且为展开");
  assert.match(source, /icon: "outputs"/);
  // 说明页第 12 节
  assert.match(source, /\{ key: "outputs", title: "guideOutputsTitle"/);
  const sections = vm.runInNewContext(`${extractConst("GUIDE_SECTIONS")}\nGUIDE_SECTIONS;`);
  assert.equal(sections.length, 14, "说明页新增一节");
  // v0.21.2：单小节「模块说明」，不再分展示 / 功能。
  assert.deepEqual(plain(sections.find((section) => section.key === "outputs").groups.map((group) => group.key)), ["module"]);
  // 中英文案成对
  const { zh, en } = hudClient().dictionaries[0];
  for (const key of ["outputsModule", "outputsOpenFailed",
    "guideOutputsTitle", "guideOutputsShowList", "guideOutputsShowOrder", "guideOutputsOpen", "guideOutputsScope"]) {
    assert.equal(typeof zh[key], "string", `${key} 需要中文`);
    assert.equal(typeof en[key], "string", `${key} 需要英文`);
  }
  // v0.23.0：空态也算内容，需要空态文案与手动添加入口文案（中英成对）。
  for (const key of ["outputsEmpty", "outputsAddFile", "outputsAddHint", "outputsAddPlaceholder",
    "outputsAddConfirm", "outputsAddCancel", "outputsRemove"]) {
    assert.equal(typeof zh[key], "string", `${key} 需要中文`);
    assert.equal(typeof en[key], "string", `${key} 需要英文`);
  }
});

/**
 * 在沙箱里跑真实的 OutputsModule，验证渲染结果而不依赖宿主。
 * 这里给出一套最小但「有状态」的 hooks 运行时：state/ref 按调用顺序存槽位，
 * 重新调用 render 即可看到 setState 后的结果；定时器由 window 桩攒起来，测试可手动触发。
 * controls.expanded 用来模拟「已展开」的初始 state；controls.next 保留最后一次 setState 的值。
 */
function loadOutputsModule(dict, controls = {}, extra = {}) {
  const states = [];
  const refs = [];
  const timers = new Map();
  const effects = [];
  let cursor = 0;
  let nextTimer = 1;
  const timersByDelay = (delay) => [...timers].filter(([, timer]) => timer.delay === delay && timer.cleared !== true);
  const storage = new Map();
  const context = vm.createContext({
    Set,
    Number,
    Math,
    // v0.23.0：产物手动条目 / 隐藏表走 localStorage，沙箱给一个内存实现。
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => { storage.set(key, String(value)); },
      removeItem: (key) => { storage.delete(key); },
    },
    react: {
      Fragment: "fragment",
      useState: (init) => {
        const index = cursor++;
        if (!(index in states)) states[index] = typeof init === "function" ? init() : init;
        return [states[index], (next) => {
          const value = typeof next === "function" ? next(states[index]) : next;
          states[index] = value;
          controls.next = value;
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
    // v0.23.0：产物视图通过集合回调接收刷新/乐观插入通知；测试只记录最后一条。
    notifyOutputsChanged: (entry) => { controls.notified = entry; },
    toast: () => {},
    t: (key) => dict[key] ?? key,
    interpolate: (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? ""),
    getPanelSide: () => "right",
    ...extra,
  });
  vm.runInContext(
    `${extractConst("LIST_PREVIEW_COUNT")}\n${extractConst("OUTPUTS_PREVIEW_COUNT")}\n${extractConst("FILE_TIP_DELAY_MS")}\n${extractConst("HOVER_TIP_CLOSE_DELAY_MS")}\n${extractConst("HUD_HOVERCARD_GAP")}\n${extractConst("HUD_HOVERCARD_MARGIN")}\n`
    + `${extractConst("OUTPUT_MANUAL_KEY")}\n${extractConst("OUTPUT_HIDDEN_KEY")}\n${extractConst("OUTPUT_MANUAL_MAX")}\n${extractConst("OUTPUT_HIDDEN_MAX")}\n`
    + `${extractFunction("loadJsonStorage")}\n${extractFunction("persistSessionField")}\n${extractFunction("isStorageRecord")}\n${extractFunction("outputScopeRecord")}\n${extractFunction("writeOutputScopeRecord")}\n${extractFunction("commitStorage")}\n`
    + `${extractFunction("optimisticOutputEntry")}\n`
    + `${extractConst("IME_INPUT_PROPS")}\n${extractFunction("isImeComposing")}\n`
    + `${extractFunction("hudOutsideTipPlacement")}\n${extractFunction("hudOutsideTipStyle")}\n${extractFunction("cancelHoverTipClose")}\n${extractFunction("armHoverTipClose")}\n${extractFunction("hudHoverCardPath")}\n${extractFunction("hudHoverCardContent")}\n${extractFunction("formatHoverDateTime")}\n${extractFunction("previewListRows")}\n${extractFunction("listMoreButton")}\n${extractFunction("splitRelativePath")}\n${extractFunction("outputExtensionOf")}\n${extractFunction("outputFileMention")}\n${extractFunction("chatAddToastKey")}\n`
    + `async ${extractFunction("addPathToChat")}\n`
    + `${extractFunction("OutputsModule")}\n`
    + `this.OutputsModule = OutputsModule; this.outputExtensionOf = outputExtensionOf; this.outputFileMention = outputFileMention; this.previewListRows = previewListRows; this.hudOutsideTipPlacement = hudOutsideTipPlacement; this.FILE_TIP_DELAY_MS = FILE_TIP_DELAY_MS; this.OUTPUTS_PREVIEW_COUNT = OUTPUTS_PREVIEW_COUNT;`,
    context,
  );
  // 预置「已展开」的初始 state（组件内是 useState(false)，槽位 0 即展开态）。
  if (controls.expanded !== undefined) states[0] = controls.expanded === true;
  const render = (props) => {
    cursor = 0;
    effects.length = 0;
    return context.OutputsModule(props);
  };
  const fireTimers = (delay) => {
    for (const [, timer] of timersByDelay(delay)) {
      if (timer.cleared === true) continue;
      timer.cleared = true;
      timer.fn();
    }
  };
  return {
    render,
    fireTimers,
    timersByDelay,
    context,
    rowsView: context.previewListRows,
    placement: context.hudOutsideTipPlacement,
    delay: context.FILE_TIP_DELAY_MS,
  };
}

/** 悬停提示的假锚点：提供 closest('.hud-panel') 与真实矩形读取接口。 */
function tipAnchor(anchorRect, panelRect = { left: 1000, right: 1272, top: 40, bottom: 760 }) {
  const panel = { getBoundingClientRect: () => panelRect };
  return {
    isConnected: true,
    closest: (selector) => (selector === ".hud-panel" ? panel : null),
    getBoundingClientRect: () => anchorRect,
  };
}

const walk = (node) => {
  if (node === null || node === undefined) return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  if (typeof node !== "object") return [node];
  return [node, ...(node.children ?? []).flatMap(walk)];
};
const textOf = (node) => walk(node).filter((child) => typeof child === "string" || typeof child === "number").join("");

test("产物行：文件名后显示相对路径目录，样式与 Git 变更文件一致", () => {
  const { zh } = hudClient().dictionaries[0];
  const runtime = loadOutputsModule(zh);
  const files = [
    { path: "src/deep/b.md" },
    { path: "CLAUDE.md", name: "CLAUDE.md", dir: "" },
    { path: "docs\\guide\\AGENTS.md" },
  ];
  const tree = runtime.render({ files, limit: 10, truncated: false, fold: false, onOpen: () => {}, onFoldChange: () => {} });
  const rows = walk(tree).filter((node) => node.type === "button" && node.props.className === "hud-output-row");
  assert.equal(rows.length, 3);
  // 宿主未给 name/dir 时，从相对路径拆出文件名与相对目录（与 Git 模块 splitRelativePath 同源）。
  assert.equal(rows[0].children[1].props.className, "hud-output-name");
  assert.equal(rows[0].children[1].children[0], "b.md");
  assert.equal(rows[0].children[2].props.className, "hud-output-dir");
  assert.equal(rows[0].children[2].children[0], "src/deep");
  // 工作区根目录也有明确提示，Windows 分隔符仍按相对路径拆分。
  assert.equal(rows[1].children[1].children[0], "CLAUDE.md");
  assert.equal(rows[1].children[2].props.className, "hud-output-dir");
  assert.equal(rows[1].children[2].children[0], ".");
  assert.equal(rows[2].children[1].children[0], "AGENTS.md");
  assert.equal(rows[2].children[2].children[0], "docs\\guide");
  // 样式参考 Git 变更文件行：文件名限宽省略，目录占剩余宽度并省略。
  assert.match(source, /\.hud-output-name\{flex:0 1 auto;max-width:45%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;color:var\(--dsw-alias-label-primary\)\}/);
  assert.match(source, /\.hud-output-dir\{flex:1 1 0;min-width:0;padding-right:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11\.5px;line-height:18px;color:var\(--dsw-alias-label-secondary\)\}/);
});

test("组件：计数、文件名与目录、截断提示；无产物时整个模块不渲染", () => {
  const { zh } = hudClient().dictionaries[0];
  const runtime = loadOutputsModule(zh);
  const opened = [];
  const files = [
    { path: "docs/a.md", display: "docs/a.md", name: "a.md", dir: "docs" },
    { path: "out.png", display: "out.png", name: "out.png", dir: "" },
  ];
  const tree = runtime.render({ files, limit: 10, truncated: true, fold: false, onOpen: (file) => opened.push(file.path), onFoldChange: () => {} });
  assert.equal(tree.type, "div");
  // v0.20.0：产物列表有自己的容器类，供「文件行向右缩进」的样式作用域使用。
  assert.equal(tree.props.className, "hud-section hud-output-section");
  const head = walk(tree).find((node) => node.type === "ModuleHead");
  assert.equal(head.props.icon, "outputs");
  assert.equal(head.props.countText, "2", "计数为文件数");
  assert.equal(head.props.title, zh.outputsModule);
  const rows = walk(tree).filter((node) => node.type === "button" && node.props.className === "hud-output-row");
  assert.equal(rows.length, 2);
  // v0.22.3：每个产物行外包一层悬浮容器，右侧是悬浮操作栏（默认只有 @，默认应用按钮按能力出现）。
  // v0.23.0：操作栏最右固定垃圾桶（自动 / 手动条目都有）。
  assert.equal(walk(tree).filter((node) => node.props?.className === "hud-output-item").length, 2, "每行一个悬浮容器");
  const bars = walk(tree).filter((node) => node.props?.className === "hud-output-actions");
  assert.equal(bars.length, 2, "每行一个悬浮操作栏");
  const barButtons = walk(bars[0]).filter((node) => node.type === "button");
  // v0.24.3：操作栏最右新增「···」更多按钮（打开同一右键菜单）。
  assert.equal(barButtons.length, 3, "能力缺失时渲染 @、垃圾桶与「···」三个按钮");
  assert.equal(barButtons[0].props.disabled, true, "无发送目标时 @ 置灰");
  assert.equal(barButtons[1].props["aria-label"], zh.outputsRemove, "垃圾桶仍在「···」左侧");
  assert.equal(walk(barButtons[1]).some((node) => node.type === "Icon" && node.props.name === "trash-outline"), true);
  assert.equal(barButtons[2].props["data-hud-more"], "output", "最右是「···」更多按钮");
  assert.equal(barButtons[2].props["aria-label"], zh.moreActions);
  assert.equal(walk(barButtons[2]).some((node) => node.type === "MoreIcon"), true, "使用官方省略号图标");
  assert.equal(rows[0].props.className, "hud-output-row");
  // v0.25.1：自定义悬停信息卡（0.2s、贴在 HUD 面板外侧），不再挂原生 title 或跟随鼠标。
  assert.equal(rows[0].props.title, undefined);
  assert.equal(typeof rows[0].props.onMouseEnter, "function");
  assert.equal(rows[0].props.onMouseMove, undefined, "悬停框按文件行定位，不再跟随鼠标");
  assert.equal(typeof rows[0].props.onMouseLeave, "function");
  assert.equal(rows[0].props["aria-label"], "docs/a.md");
  // v0.22.3：后缀标签是纯文本，颜色由 CSS 统一控制（不内联颜色）。
  assert.equal(rows[0].children[0].type, "span");
  assert.equal(rows[0].children[0].props.className, "hud-output-ext");
  assert.equal(rows[0].children[0].props["data-len"], "2");
  assert.equal(rows[0].children[0].props.style, undefined, "后缀标签不再内联颜色");
  assert.equal(rows[0].children[0].children[0], "md");
  assert.equal(rows[0].children[1].children[0], "a.md");
  assert.equal(rows[0].children[2].children[0], "docs");
  assert.equal(rows[1].children[0].children[0], "png");
  assert.equal(rows[1].children[2].children[0], ".", "根目录产物仍显示目录提示");
  rows[0].props.onClick();
  assert.deepEqual(opened, ["docs/a.md"]);
  // v0.21.9：截断提示已移除，列表底部只留展开 / 收起入口。
  assert.doesNotMatch(textOf(tree), /仅展示最近改动的/);
  assert.equal(walk(tree).find((node) => node.props?.className === "hud-output-hint"), undefined, "不再渲染截断提示");

  // v0.23.0：空态也算内容——没有产物时仍渲染模块，展示空态提示；未开启手动添加时不给「+」。
  const emptyTree = runtime.render({ files: [], limit: 10, truncated: false, fold: false, manualAdd: false });
  assert.ok(emptyTree, "空产物也渲染模块");
  assert.equal(textOf(walk(emptyTree).find((node) => node.props?.className === "hud-output-empty")), zh.outputsEmpty, "空态提示可见");
  const emptyHead = walk(emptyTree).find((node) => node.type === "ModuleHead");
  assert.equal(emptyHead.props.countText, null, "空态不显示数量药丸");
  assert.equal(emptyHead.props.extra, undefined, "未开启手动添加时标题旁没有「+」");
  const emptyManual = runtime.render({ files: [], limit: 10, truncated: false, fold: false, manualAdd: true });
  const manualHead = walk(emptyManual).find((node) => node.type === "ModuleHead");
  assert.equal(manualHead.props.extra?.props?.className, "hud-btn-small hud-module-add", "开启手动添加后空态也有入口");
  assert.equal(manualHead.props.countText, null, "空态仍不显示数量药丸");
  // v0.23.1：点「+」展开输入行后入口隐藏，取消后恢复；输入行不再显示上方说明文字。
  manualHead.props.extra.props.onClick({ stopPropagation: () => {} });
  const openManual = runtime.render({ files: [], limit: 10, truncated: false, fold: false, manualAdd: true });
  const openHead = walk(openManual).find((node) => node.type === "ModuleHead");
  assert.equal(openHead.props.extra, undefined, "输入行展开时隐藏「+」");
  const addRowNode = walk(openManual).find((node) => node.props?.className === "hud-output-add");
  assert.ok(addRowNode, "输入行可见");
  assert.equal(walk(addRowNode).find((node) => node.props?.className === "hud-output-add-hint"), undefined, "不再显示说明文字");
  walk(addRowNode).find((node) => node.props?.className === "hud-output-add-cancel").props.onClick({ stopPropagation: () => {} });
  const closedHead = walk(runtime.render({ files: [], limit: 10, truncated: false, fold: false, manualAdd: true }))
    .find((node) => node.type === "ModuleHead");
  assert.equal(closedHead.props.extra?.props?.className, "hud-btn-small hud-module-add", "取消后恢复「+」");
  // v0.23.0：渲染门已上移——组件本身不再返回 null，宿主快照缺失由外层渲染门处理。
  assert.ok(runtime.render({ limit: 10, truncated: false, fold: false }), "组件层不再自行隐藏");

  const folded = runtime.render({ files, limit: 10, truncated: false, fold: true, onFoldChange: () => {} });
  assert.equal(walk(folded).filter((node) => node.type === "button").length, 0, "折叠时不渲染列表行");
});

test("v0.22.3：产物行悬浮操作栏——@ 与默认应用打开按钮（图标复用右键菜单的关联应用图标）", () => {
  const { zh } = hudClient().dictionaries[0];
  const calls = [];
  const files = [{ path: "docs/a.md", display: "docs/a.md", name: "a.md", dir: "docs" }];
  const runtime = loadOutputsModule(zh);
  const tree = runtime.render({
    files,
    limit: 10,
    truncated: false,
    fold: false,
    onOpen: () => {},
    onFoldChange: () => {},
    sendSessionId: "s1",
    canOpenNative: true,
    cachedApplicationOf: () => ({ id: "app-1", name: "Preview", icon: "data:image/png;base64,AAAA" }),
    applicationsOf: async () => ({ id: "app-1", name: "Preview", icon: "data:image/png;base64,AAAA" }),
    onOpenWithApplication: (file, id) => calls.push({ path: file.path, id }),
  });
  const item = walk(tree).find((node) => node.props?.className === "hud-output-item");
  assert.ok(item, "产物行外包悬浮容器");
  const row = walk(item).find((node) => node.type === "button" && node.props.className === "hud-output-row");
  assert.ok(row, "容器内仍是原来的产物行按钮");
  const actions = walk(item).find((node) => node.props?.className === "hud-output-actions");
  assert.ok(actions, "渲染悬浮操作栏");
  const buttons = walk(actions).filter((node) => node.type === "button");
  // v0.24.3：再加一个「···」更多按钮。
  assert.equal(buttons.length, 4, "能力齐备时渲染 @、默认应用、垃圾桶与「···」四个按钮");
  // @ 在最左（与便笺列表同款信息色），点击只加入聊天、不打开文件。
  assert.equal(buttons[0].props.className, "hud-ic-btn");
  assert.equal(buttons[0].props["data-tone"], "info");
  assert.equal(buttons[0].props["aria-label"], zh.chatAddToChat);
  assert.equal(buttons[0].props.disabled, false);
  assert.equal(walk(buttons[0]).some((node) => node.type === "Icon" && node.props.name === "at"), true);
  // 默认应用按钮：图标来自关联应用（img），点击把文件与应用 id 交给 onOpenWithApplication。
  assert.equal(buttons[1].props["aria-label"], zh.outputsOpenWithApp.replace("{app}", "Preview"));
  // 图标组件：关联应用有 icon 时传 src（真机上渲染应用图标，失败回退官方打开图标）。
  const appIcon = walk(buttons[1]).find((node) => node.type === "MenuIcon");
  assert.equal(appIcon?.props.src, "data:image/png;base64,AAAA");
  buttons[1].props.onClick({ stopPropagation: () => {} });
  assert.deepEqual(calls, [{ path: "docs/a.md", id: "app-1" }], "默认应用按钮与右键菜单同源");
  assert.equal(buttons[2].props["aria-label"], zh.outputsRemove, "垃圾桶始终在最右");
  // v0.23.0：垃圾桶不是直接删除，而是进入「✕ / ✓」二次确认（点外部或 Esc 取消）。
  buttons[2].props.onClick({ stopPropagation: () => {} });
  const confirmingTree = runtime.render({
    files,
    limit: 10,
    truncated: false,
    fold: false,
    onOpen: () => {},
    onFoldChange: () => {},
    sendSessionId: "s1",
    canOpenNative: true,
  });
  const confirmingItem = walk(confirmingTree).find((node) => node.props?.className === "hud-output-item");
  assert.equal(confirmingItem.props["data-confirming"], true, "删除后进入确认态");
  const confirmButtons = walk(confirmingItem).filter((node) => node.props?.className === "hud-ic-btn");
  assert.equal(confirmButtons.length, 2, "确认态只保留取消与确认两个按钮");
  assert.equal(confirmButtons[0].props["aria-label"], zh.settingsCancel);
  assert.equal(walk(confirmButtons[1]).some((node) => node.type === "Icon" && node.props.name === "check"), true);
  // ✕ 取消：回到非确认态。
  confirmButtons[0].props.onClick({ stopPropagation: () => {} });
  const cancelled = runtime.render({ files, limit: 10, truncated: false, fold: false, onOpen: () => {}, onFoldChange: () => {} });
  assert.notEqual(walk(cancelled).find((node) => node.props?.className === "hud-output-item").props["data-confirming"], true, "取消后恢复");
  // @ 点击走 addPathToChat（无输入框时给出提示，不抛错）。
  buttons[0].props.onClick({ stopPropagation: () => {} });
});

test("产物列表默认给前 5 个，超过 5 个才提供「展开其余 n 个文件 / 收起」", () => {
  const { zh } = hudClient().dictionaries[0];
  const files = Array.from({ length: 8 }, (_, index) => ({
    path: `docs/f${index + 1}.md`,
    display: `docs/f${index + 1}.md`,
    name: `f${index + 1}.md`,
    dir: "docs",
  }));

  // 产物模块显式用 5 条预览：超过 5 个才折叠，展开给全部。
  const collapsed = loadOutputsModule(zh);
  assert.equal(collapsed.context.OUTPUTS_PREVIEW_COUNT, 5);
  assert.equal(collapsed.rowsView(files, false, 5).rows.length, 5);
  assert.equal(collapsed.rowsView(files, false, 5).remaining, 3);
  assert.equal(collapsed.rowsView(files, false, 5).expanded, false);
  assert.equal(collapsed.rowsView(files, true, 5).rows.length, 8);
  assert.equal(collapsed.rowsView(files, true, 5).remaining, 3);
  assert.equal(collapsed.rowsView(files, true, 5).expanded, true);
  // 不超过 5 个时无需展开：直接全量展示，不出现入口。
  assert.equal(collapsed.rowsView(files.slice(0, 4), false, 5).rows.length, 4);
  assert.equal(collapsed.rowsView(files.slice(0, 4), false, 5).remaining, 0);
  assert.equal(collapsed.rowsView(files.slice(0, 5), false, 5).expanded, true, "恰好 5 个时不折叠");

  // 折叠态：5 行 + 第 5 行下方的「展开其余 3 个文件」。
  const foldControls = {};
  const collapsedModule = loadOutputsModule(zh, foldControls);
  const foldedTree = collapsedModule.render({ files, limit: 10, truncated: false, fold: false, onOpen: () => {}, onFoldChange: () => {} });
  const rows = walk(foldedTree).filter((node) => node.type === "button" && node.props.className === "hud-output-row");
  assert.equal(rows.length, 5, "折叠时只渲染 5 行");
  assert.equal(rows[4].props["aria-label"], "docs/f5.md", "第 5 行就是切分点");
  const more = walk(foldedTree).find((node) => node.type === "button" && node.props.className === "hud-list-more");
  assert.ok(more, "超过 5 个时出现展开入口");
  assert.match(textOf(more), /展开其余 3 个文件/);
  more.props.onClick();
  assert.equal(foldControls.next, true, "点击展开");

  // 展开态：全部行 + 最后一行下方的「收起」。
  const openControls = { expanded: true };
  const expandedModule = loadOutputsModule(zh, openControls);
  const expandedTree = expandedModule.render({ files, limit: 10, truncated: true, fold: false, onOpen: () => {}, onFoldChange: () => {} });
  const expandedRows = walk(expandedTree).filter((node) => node.type === "button" && node.props.className === "hud-output-row");
  assert.equal(expandedRows.length, 8, "展开后渲染全部行");
  const collapse = walk(expandedTree).find((node) => node.type === "button" && node.props.className === "hud-list-more");
  assert.match(textOf(collapse), /收起/);
  collapse.props.onClick();
  assert.equal(openControls.next, false, "点击收起");
  // v0.21.9：截断提示已移除，展开态同样没有该行。
  assert.doesNotMatch(textOf(expandedTree), /仅展示最近改动的/);

  // 5 个及以内不出现任何展开 / 收起入口；恰好 6 个时只隐藏第 6 个。
  const smallTree = expandedModule.render({ files: files.slice(0, 5), limit: 10, truncated: false, fold: false });
  assert.equal(walk(smallTree).find((node) => node.props?.className === "hud-list-more"), undefined, "不超过 5 个时没有入口");
  const sixTree = loadOutputsModule(zh).render({ files: files.slice(0, 6), limit: 10, truncated: false, fold: false });
  assert.equal(walk(sixTree).filter((node) => node.type === "button" && node.props.className === "hud-output-row").length, 5);
  assert.match(textOf(walk(sixTree).find((node) => node.props?.className === "hud-list-more")), /展开其余 1 个文件/);
});

test("v0.25.1：悬停 0.2 秒在 HUD 面板外侧展示三行产物信息卡", () => {
  const { zh } = hudClient().dictionaries[0];
  const runtime = loadOutputsModule(zh);
  assert.equal(runtime.delay, 200, "悬停延迟固定为 0.2 秒");
  const editedAt = new Date(2026, 11, 15, 16, 4, 0).getTime();
  const files = [{ path: "docs/a.md", display: "docs/a.md", name: "a.md", dir: "docs", absolutePath: "/work/docs/a.md", mtime: editedAt }];
  const props = { files, cwd: "/work", limit: 10, truncated: false, fold: false, onOpen: () => {}, onFoldChange: () => {} };

  let tree = runtime.render(props);
  let row = walk(tree).find((node) => node.type === "button" && node.props.className === "hud-output-row");
  assert.equal(row.props.onMouseMove, undefined, "不再用 mousemove 跟随鼠标");
  row.props.onMouseEnter({ currentTarget: tipAnchor({ left: 1040, right: 1200, top: 200, bottom: 224 }) });
  // 计时器未到：不弹提示。
  tree = runtime.render(props);
  assert.equal(walk(tree).find((node) => node.props?.className === "hud-info-tip"), undefined, "0.2 秒内不出现提示");

  runtime.fireTimers(200);
  tree = runtime.render(props);
  const tip = walk(tree).find((node) => node.props?.className === "hud-info-tip");
  assert.ok(tip, "悬停满 0.2 秒后出现提示");
  assert.equal(tip.props.role, "tooltip");
  // 面板停右：信息卡紧贴面板左缘外侧 10px；宽度上限 340，纵向与文件行顶部对齐。
  assert.deepEqual(JSON.parse(JSON.stringify(tip.props.style)), { right: 290, top: 200, maxWidth: 340, maxHeight: 592 });
  const lines = walk(tip).filter((node) => /^hud-hovercard-(title|path|time)$/u.test(node.props?.className ?? "")).map(textOf);
  assert.deepEqual(lines, ["a.md", "/work/docs/a.md", "编辑于 2026-12-15 16:04"], "文件名、绝对路径、编辑时间分三行");

  // 换到视口下半屏的行：信息卡改为底边对齐该行、向上展开；位置只由行矩形决定。
  row.props.onMouseLeave();
  tree = runtime.render(props);
  row = walk(tree).find((node) => node.type === "button" && node.props.className === "hud-output-row");
  row.props.onMouseEnter({ currentTarget: tipAnchor({ left: 1040, right: 1200, top: 600, bottom: 624 }) });
  runtime.fireTimers(200);
  tree = runtime.render(props);
  const lower = walk(tree).find((node) => node.props?.className === "hud-info-tip");
  assert.deepEqual(JSON.parse(JSON.stringify(lower.props.style)), { right: 290, bottom: 176, maxWidth: 340, maxHeight: 616 });
});

test("v0.25.1：离开 / 按下 / 点击都会收起产物悬停信息卡", () => {
  const { zh } = hudClient().dictionaries[0];
  const runtime = loadOutputsModule(zh);
  const files = [{ path: "out.png", display: "out.png", name: "out.png", dir: "" }];
  const opened = [];
  const props = { files, limit: 10, truncated: false, fold: false, onOpen: (file) => opened.push(file.path), onFoldChange: () => {} };
  const rowOf = (tree) => walk(tree).filter((node) => node.type === "button" && node.props.className === "hud-output-row")[0];
  const anchor = tipAnchor({ left: 1040, right: 1200, top: 200, bottom: 224 });

  // 200ms 内离开：计时器被取消，不再弹提示。
  let tree = runtime.render(props);
  rowOf(tree).props.onMouseEnter({ currentTarget: anchor });
  rowOf(tree).props.onMouseLeave();
  runtime.fireTimers(200);
  tree = runtime.render(props);
  assert.equal(walk(tree).find((node) => node.props?.className === "hud-info-tip"), undefined, "离开后不再弹出");

  // 弹出后离开热区：不立即消失，延迟 200ms 收起。
  rowOf(tree).props.onMouseEnter({ currentTarget: anchor });
  runtime.fireTimers(200);
  tree = runtime.render(props);
  assert.ok(walk(tree).find((node) => node.props?.className === "hud-info-tip"));
  rowOf(tree).props.onMouseLeave();
  tree = runtime.render(props);
  assert.ok(walk(tree).find((node) => node.props?.className === "hud-info-tip"), "离开热区后先保留，留出移入提示框的时间");
  runtime.fireTimers(200);
  tree = runtime.render(props);
  assert.equal(walk(tree).find((node) => node.props?.className === "hud-info-tip"), undefined, "离开热区满 200ms 后收起");

  // 弹出后按下（拖拽 / 右键）也会收起。
  rowOf(tree).props.onMouseEnter({ currentTarget: anchor });
  runtime.fireTimers(200);
  tree = runtime.render(props);
  rowOf(tree).props.onPointerDown();
  tree = runtime.render(props);
  assert.equal(walk(tree).find((node) => node.props?.className === "hud-info-tip"), undefined, "按下即收起");

  // 弹出后点击：先收起提示，再打开文件。
  rowOf(tree).props.onMouseEnter({ currentTarget: anchor });
  runtime.fireTimers(200);
  tree = runtime.render(props);
  rowOf(tree).props.onClick();
  tree = runtime.render(props);
  assert.equal(walk(tree).find((node) => node.props?.className === "hud-info-tip"), undefined, "点击即收起");
  assert.deepEqual(opened, ["out.png"], "点击仍然打开文件");
});

test("v0.25.1：悬停框延迟收起，移入提示框或回到热区会保持展示", () => {
  const runtime = loadOutputsModule(hudClient().dictionaries[0].zh);
  const files = [{ path: "out.png", display: "out.png", name: "out.png", dir: "", absolutePath: "/work/out.png", mtime: 1 }];
  const props = { files, limit: 10, truncated: false, fold: false, onOpen: () => {}, onFoldChange: () => {} };
  const rowOf = (tree) => walk(tree).filter((node) => node.type === "button" && node.props.className === "hud-output-row")[0];
  const tipOf = (tree) => walk(tree).find((node) => node.props?.className === "hud-info-tip");
  const anchor = tipAnchor({ left: 1040, right: 1200, top: 200, bottom: 224 });
  let tree = runtime.render(props);
  rowOf(tree).props.onMouseEnter({ currentTarget: anchor });
  runtime.fireTimers(200);
  tree = runtime.render(props);
  let tip = tipOf(tree);
  assert.ok(tip);
  assert.match(String(tip.props.onMouseEnter), /cancelTipClose|cancelHoverTipClose/);
  assert.match(String(tip.props.onMouseLeave), /scheduleTipClose|armHoverTipClose/);

  // 离开热区后移入提示框：200ms 内取消收起，可以停在框内选取文字。
  rowOf(tree).props.onMouseLeave();
  tree = runtime.render(props);
  assert.ok(tipOf(tree), "离开热区后先保持展示");
  tip = tipOf(tree);
  tip.props.onMouseEnter();
  runtime.fireTimers(200);
  tree = runtime.render(props);
  assert.ok(tipOf(tree), "移入提示框后保持展示，不因原热区计时器到点而消失");

  // 离开提示框：仍延迟 200ms 收起。
  tip = tipOf(tree);
  tip.props.onMouseLeave();
  tree = runtime.render(props);
  assert.ok(tipOf(tree), "移出提示框后先保持展示");
  runtime.fireTimers(200);
  tree = runtime.render(props);
  assert.equal(tipOf(tree), undefined, "移出提示框满 200ms 后收起");

  // 延迟收起期间回到原热区：保持原卡片，不重新等待打开。
  rowOf(tree).props.onMouseEnter({ currentTarget: anchor });
  runtime.fireTimers(200);
  tree = runtime.render(props);
  assert.ok(tipOf(tree));
  rowOf(tree).props.onMouseLeave();
  tree = runtime.render(props);
  rowOf(tree).props.onMouseEnter({ currentTarget: anchor });
  runtime.fireTimers(200);
  tree = runtime.render(props);
  assert.ok(tipOf(tree), "从延迟收起窗口回到原热区，卡片保持展示");
});

test("v0.25.1：hudOutsideTipPlacement 左右面板都贴外侧，并收敛宽度与视口边界", () => {
  const runtime = loadOutputsModule(hudClient().dictionaries[0].zh);
  const placement = runtime.placement;
  const plainPlacement = (...args) => JSON.parse(JSON.stringify(placement(...args)));
  const anchor = { top: 200, bottom: 224 };
  // 面板停右：框在面板左外侧，右缘 = 视口宽 - 面板左缘 + 10。
  assert.deepEqual(plainPlacement("right", { left: 900, right: 1270 }, anchor, 1280, 800, 520), { right: 390, top: 200, maxWidth: 520, maxHeight: 592 });
  // 面板停左：框在面板右外侧，左缘 = 面板右缘 + 10。
  assert.deepEqual(plainPlacement("left", { left: 20, right: 500 }, anchor, 1280, 800, 520), { left: 510, top: 200, maxWidth: 520, maxHeight: 592 });
  // 外侧可用宽度不足期望宽度时按外侧空间收敛，绝不跨回面板。
  assert.deepEqual(plainPlacement("right", { left: 400, right: 900 }, anchor, 1280, 800, 520), { right: 890, top: 200, maxWidth: 382, maxHeight: 592 });
  // 视口下半屏：底边对齐行底部、框向上展开。
  assert.deepEqual(plainPlacement("right", { left: 900, right: 1270 }, { top: 600, bottom: 624 }, 1280, 800, 520), { right: 390, bottom: 176, maxWidth: 520, maxHeight: 616 });
  // 面板外侧连 80px 都没有：返回 null，宁可不显示也不压住面板。
  assert.equal(placement("right", { left: 40, right: 300 }, anchor, 1280, 800, 520), null);
  assert.equal(placement("left", { left: 20, right: 1190 }, anchor, 1280, 800, 520), null);
});

test("v0.25.1：产物悬停信息卡使用共享外侧定位与三行主题内容", () => {
  // 文件行与「展开其余 / 收起」按模块标题文字对齐（14px 模块内边距 + 24px 缩进）。
  assert.match(source, /\.hud-output-section \.hud-output-row,\.hud-output-section \.hud-list-more\{padding-left:24px\}/);
  assert.match(source, /className: "hud-info-tip"/);
  assert.match(source, /setTip\(\{ file, style \}\);/);
  assert.match(source, /hudOutsideTipStyle\(anchorEl, 340\)/);
  assert.match(source, /hudHoverCardContent\(tipInfo\)/);
  assert.match(source, /hoverEditedAt/);
  assert.match(source, /\.hud-info-tip\{[^}]*pointer-events:auto;-webkit-user-select:text;user-select:text;cursor:text/);
  assert.match(source, /const scheduleTipClose = \(\) => \{[\s\S]*?armHoverTipClose\(tipCloseTimerRef, window, \(\) => setTip\(null\)\);/);
  assert.doesNotMatch(source, /fileHoverTipPlacement|tipPosRef|fileTipPosRef/);
  // 说明页要点：悬停 0.2 秒、贴在 HUD 面板外侧、显示完整信息。
  const { zh, en } = hudClient().dictionaries[0];
  assert.match(zh.guideOutputsHover, /0\.2 秒/);
  assert.match(zh.guideOutputsHover, /外侧/);
  assert.match(en.guideOutputsHover, /0\.2-second/);
  assert.match(en.guideOutputsHover, /outside/);
});

test("点击打开：调用 sidebarRight.openResource；服务缺失或抛错时 toast", () => {
  const make = (ctxOverrides) => {
    const toasts = [];
    const opened = [];
    const context = vm.createContext({
      ctx: {
        get: (key) => {
          if (key !== "sidebarRight") return undefined;
          return ctxOverrides?.sidebarRight;
        },
      },
      toast: (text, kind) => toasts.push({ text, kind }),
      t: (key) => ({ outputsOpenFailed: "无法在右侧栏打开该文件。" })[key] ?? key,
    });
    vm.runInContext(`${extractArrowHandler("openOutputFile")}\nthis.openOutputFile = openOutputFile;`, context);
    return { openOutputFile: context.openOutputFile, toasts, opened };
  };

  const collected = [];
  const ok = make({ sidebarRight: { openResource: (address) => collected.push(address) } });
  ok.openOutputFile({ path: "docs/a.md", address: "dsh-resource://file/session/s1/docs/a.md" });
  assert.deepEqual(collected, ["dsh-resource://file/session/s1/docs/a.md"], "地址原样交给右侧栏");
  assert.equal(ok.toasts.length, 0, "打开成功不打扰用户");

  const missing = make(undefined);
  missing.openOutputFile({ path: "docs/a.md", address: "dsh-resource://file/session/s1/docs/a.md" });
  assert.equal(missing.toasts.length, 1);
  assert.equal(missing.toasts[0].kind, "error");
  assert.match(missing.toasts[0].text, /右侧栏/);

  const throwing = make({ sidebarRight: { openResource: () => { throw new Error("no surface"); } } });
  throwing.openOutputFile({ path: "docs/a.md", address: "dsh-resource://file/session/s1/docs/a.md" });
  assert.equal(throwing.toasts.length, 1, "抛错也要给出提示");

  const noAddress = make({ sidebarRight: { openResource: () => {} } });
  noAddress.openOutputFile({ path: "docs/a.md" });
  assert.equal(noAddress.toasts.length, 1, "缺地址视为打开失败");
});

// —— v0.21.2：产物改为「本会话可归因」证据，不再扫描工作区 ——

/** 构造一条 tool/call 事件（arguments 为 JSON 字符串，与 DSH durable 事件一致）。 */
const toolCallEvent = (seq, turn, name, filePath) => ({
  type: "tool/call",
  seq,
  data: { turn, name, arguments: JSON.stringify({ file_path: filePath }) },
});

test("collectOutputs：本会话 write/edit 的路径进产物，只读工具与非法路径不入列", async () => {
  const events = [
    toolCallEvent(1, 1, "write", "/work/proj/out/generated.html"),
    toolCallEvent(2, 1, "edit", "docs/edited.md"),
    toolCallEvent(3, 1, "read", "out/read-only.md"),
    toolCallEvent(4, 1, "bash", "out/shell.md"),
    toolCallEvent(5, 2, "write", "/tmp/outside.md"),
    toolCallEvent(6, 2, "write", "notes.log"),
    { type: "tool/call", seq: 7, data: { turn: 2, name: "write", arguments: "not json" } },
  ];
  const output = await collectOutputs({
    sessionId: "s1",
    cwd: "/work/proj",
    events,
    exists: async () => true,
  });
  assert.deepEqual(plain(output.files.map((file) => file.path)), ["docs/edited.md", "out/generated.html"], "绝对路径按 cwd 归一；read/bash/非白名单后缀/工作区外都丢弃");
  assert.equal(output.total, 2);
  assert.equal(output.files[1].address.startsWith("dsh-resource://file/session/s1/"), true);
});

test("collectOutputs：工具证据按事件时间倒序，时间缺失时退回轮次与序号", async () => {
  const timed = await collectOutputs({
    sessionId: "s1",
    cwd: "/work/proj",
    events: [writeCall(8, 2, "out/late.md", "write", 3000), writeCall(9, 3, "out/new.md", "edit", 1000)],
    exists: async () => true,
  });
  assert.deepEqual(plain(timed.files.map((file) => file.path)), ["out/late.md", "out/new.md"], "事件时间大的在前");

  const legacy = await collectOutputs({
    sessionId: "s1",
    events: [writeCall(1, 2, "b.md"), writeCall(2, 3, "a.md")],
    exists: async () => true,
  });
  assert.deepEqual(plain(legacy.files.map((file) => file.path)), ["a.md", "b.md"], "无时间戳时轮次大的在前");
});

/** 构造一条 present 工具调用（v0.21.5 起的第二类产物证据：交付声明）。 */
const presentCall = (seq, turn, files, time) => ({
  type: "tool/call",
  seq,
  ...(time === undefined ? {} : { time }),
  data: { turn, name: "present", arguments: JSON.stringify({ files }) },
});

test("v0.21.5：present 交付的文件列入产物，绝对路径按工作区归一", async () => {
  const events = [
    presentCall(1, 1, [
      { path: "docs/report.md", description: "报告" },
      { path: "/work/proj/out/chart.PNG", description: "图表" },
      { path: "docs/code.ts", description: "代码" },
      { path: "docs/archive.exe", description: "可执行文件" },
      { path: "   ", description: "空路径" },
    ]),
    presentCall(2, 1, ["docs/list-form.md"]),
    { type: "tool/call", seq: 3, data: { turn: 1, name: "present", arguments: "not json" } },
  ];
  const output = await collectOutputs({ sessionId: "s1", cwd: "/work/proj", events, exists: async () => true });
  assert.deepEqual(
    plain(output.files.map((file) => file.path)).sort(),
    ["docs/list-form.md", "docs/report.md", "out/chart.PNG"],
    "对象与字符串两种写法都收录，绝对路径归一，白名单外与空路径丢弃",
  );
  assert.equal(output.total, 3);
  assert.equal(output.files.every((file) => file.address.startsWith("dsh-resource://file/session/s1/")), true);
});

test("v0.21.5：present 的工作区外路径丢弃，同一路径保留最晚一次交付", async () => {
  const events = [
    presentCall(10, 1, [{ path: "docs/same.md" }], 1000),
    presentCall(20, 2, [{ path: "/tmp/outside.md" }, { path: "../escape.md" }], 2000),
    presentCall(30, 3, [{ path: "docs/same.md" }, { path: "docs/same.md" }], 3000),
  ];
  const output = await collectOutputs({ sessionId: "s1", cwd: "/work/proj", events, exists: async () => true });
  assert.deepEqual(plain(output.files.map((file) => file.path)), ["docs/same.md"]);
  assert.equal(output.files[0].turn, 3, "同一路径取最晚的交付事件");
  assert.equal(output.files[0].time, 3000);
});

test("v0.21.5：present 与 write/edit 共用去重、上限与存在性检查", async () => {
  const events = [
    writeCall(5, 1, "docs/shared.md", "write", 500),
    presentCall(9, 1, [{ path: "docs/shared.md" }, { path: "docs/delivered.md" }], 900),
  ];
  const output = await collectOutputs({
    sessionId: "s1",
    cwd: "/work/proj",
    events,
    exists: async (path) => path !== "docs/delivered.md",
  });
  assert.deepEqual(plain(output.files.map((file) => file.path)), ["docs/shared.md"], "交付与写出去重后只留一条，文件不存在时剔除");
  assert.equal(output.files[0].seq, 9, "更晚的 present 事件覆盖更早的 write");
  assert.equal(output.stats, 2, "存在性检查按候选逐个进行");
});

test("v0.21.2：宿主不再扫描工作区，产物只吃本会话证据", async () => {
  const host = await import("../lib/index.js");
  assert.equal("collectWorkspaceOutputs" in host, false, "工作区扫描已移除");
  assert.equal("mergeOutputFiles" in host, false, "两路合并已移除");
  assert.equal("resolveSessionStartedAt" in host, false, "会话起点时间只服务扫描，已移除");
  const text = await readFile(join(root, "lib/index.js"), "utf8");
  assert.match(text, /const collected = await collectOutputs\(\{/);
  assert.doesNotMatch(text, /collectWorkspaceOutputs/);
  // v0.23.0：新增 mtime/lookup 排序，但仍不发每轮摘要。
  assert.doesNotMatch(text, /summariesOf|turnSummaries/);
});

test("v0.21.0：产物右键菜单：五项、分割线、添加至聊天/定位/复制与禁用态", async () => {
  const { zh } = hudClient().dictionaries[0];
  const refs = [];
  const copies = [];
  const calls = [];
  const runtime = loadOutputsModule(zh, {}, {
    resolveComposerTarget: async (sessionId) => ({
      sessionId,
      input: {
        addFiles: (items, ids) => { refs.push([items, ids]); return true; },
        focus() {},
      },
    }),
    copyWithToast: async (text, label) => { copies.push([text, label]); return true; },
    call: async (method, body) => { calls.push([method, body]); return { opened: true }; },
  });
  const files = [{ path: "docs/a.md", name: "a.md", dir: "docs", display: "docs/a.md", absolutePath: "/abs/docs/a.md" }];
  const props = { files, limit: 10, truncated: false, fold: false, sessionId: "s1", cwd: "/abs", sendSessionId: "s1", onOpen() {}, onFoldChange() {} };
  let tree = runtime.render(props);
  const row = walk(tree).find((node) => node.type === "button" && node.props.className === "hud-output-row");
  assert.ok(row, "应渲染产物行");
  assert.equal(row.children[0].props.className, "hud-output-ext");
  // v0.22.3：后缀标签只有扩展名文字，颜色由 CSS 统一控制（不内联颜色）。
  assert.equal(row.children[0].props.style, undefined);
  assert.equal(row.children[0].children[0], "md");
  row.props.onContextMenu({ preventDefault() {}, stopPropagation() {}, clientX: 30, clientY: 40 });
  tree = runtime.render(props);
  const menu = walk(tree).find((node) => node.type === "HudMenu");
  assert.ok(menu, "右键应打开菜单");
  assert.equal(menu.props.x, 30);
  assert.equal(menu.props.y, 40);
  const items = JSON.parse(JSON.stringify(menu.props.items.map((item) => ({
    key: item.key, label: item.label, disabled: item.disabled === true, separatorBefore: item.separatorBefore === true,
    icon: item.icon,
  }))));
  // v0.22.0：未注入浮窗 / 默认应用能力时，菜单是 2 个动作 + 3 个复制项；
  // 能力齐备时的完整顺序见 outputs-open-actions.test.mjs。
  // v0.27.11：右键菜单最下方提供「移除产物文件」，直接隐藏且无需二次确认。
  assert.deepEqual(items.map((item) => item.key), ["add-to-chat", "reveal", "copy-name", "copy-relative", "copy-absolute", "remove-output"]);
  assert.equal(items[0].icon.asset, "at");
  assert.equal(items[1].icon.asset, "folder");
  assert.equal(items[2].separatorBefore, true, "复制组前应有分割线");
  assert.equal(items[2].icon.asset, "copy");
  assert.equal(items[4].disabled, false);
  assert.equal(items[5].separatorBefore, true, "移除项前应有分割线");
  assert.equal(items[5].label, zh.outputsRemoveMenu);
  assert.equal(items[5].icon.asset, "trash-outline");

  // 添加至聊天：生成官方 @ 引用并通过 input.addFiles 插入。
  menu.props.items[0].run();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(refs.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(refs[0])), [[{
    source: "reference", ref: "@docs/a.md", label: "a.md", appearance: "file", clipboardText: "@docs/a.md",
  }], []]);

  // 定位：调用 Host workspace/reveal-file，使用产物相对路径。
  menu.props.items[1].run();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [["workspace/reveal-file", { sessionId: "s1", cwd: "/abs", path: "docs/a.md" }]]);

  // 三个复制项：名称 / 相对路径 / 绝对路径。
  menu.props.items[2].run();
  menu.props.items[3].run();
  menu.props.items[4].run();
  assert.deepEqual(copies, [
    ["a.md", zh.copiedOutputName],
    ["docs/a.md", zh.copiedOutputRelativePath],
    ["/abs/docs/a.md", zh.copiedOutputAbsolutePath],
  ]);

  // v0.27.11：移除产物文件立即写入隐藏记录，不需要二次确认。
  menu.props.items[5].run();
  const hiddenRecord = JSON.parse(runtime.context.localStorage.getItem("dsh-awesome-hud:outputs-hidden:v1"));
  assert.ok(hiddenRecord.s1["docs/a.md"] > 0, "移除后立即隐藏该文件");
});

test("v0.21.0：无目标会话 / 旧宿主绝对路径 / 带空格路径的菜单边界", async () => {
  const { zh } = hudClient().dictionaries[0];
  const runtime = loadOutputsModule(zh, {}, { resolveComposerTarget: async () => null });
  assert.equal(runtime.context.outputFileMention("a b/c.md"), '@"a b/c.md"');
  assert.equal(runtime.context.outputFileMention('a"b.md'), null, '含引号不支持 @ 引用');
  const files = [{ path: "a b/c.md", name: "c.md", dir: "a b", display: "a b/c.md" }];
  const props = { files, limit: 10, truncated: false, fold: false, sessionId: "", sendSessionId: "", onOpen() {}, onFoldChange() {} };
  let tree = runtime.render(props);
  const row = walk(tree).find((node) => node.type === "button" && node.props.className === "hud-output-row");
  row.props.onContextMenu({ preventDefault() {}, stopPropagation() {}, clientX: 10, clientY: 20 });
  tree = runtime.render(props);
  const menu = walk(tree).find((node) => node.type === "HudMenu");
  const items = menu.props.items;
  assert.equal(items[0].disabled, true, "无目标会话时添加至聊天置灰");
  assert.equal(items[0].reason, zh.chatAddNoTarget);
  assert.equal(items[4].disabled, true, "旧宿主缺 absolutePath 时绝对路径复制置灰");
});

// —— v0.21.3：产物收录子会话（子代理）写出的文件 ——

/** 构造一条带事件时间的 `write` / `edit` 工具调用事件（时间用于跨会话排序）。 */
const timedToolCall = (seq, time, path, name = "write") => ({ ...toolCallEvent(seq, 0, name, path), time });

test("v0.21.3：sources 里的子会话候选一并汇总，按改动时间倒序且与主会话去重", async () => {
  const output = await collectOutputs({
    sessionId: "s1",
    cwd: "/ws",
    events: [timedToolCall(1, 100, "docs/main.md")],
    exists: async () => true,
    sources: [
      {
        cwd: "/ws",
        events: [timedToolCall(1, 300, "docs/handoff/a.md"), timedToolCall(2, 200, "docs/main.md")],
      },
    ],
  });
  assert.deepEqual(
    output.files.map((file) => file.path),
    ["docs/handoff/a.md", "docs/main.md"],
    "子会话产物按时间插进列表，不另起一段",
  );
  assert.equal(output.total, 2, "同一路径只算一条候选");
  // 去重保留先扫描到的主会话记录（产物模块以主会话的展示信息为准）。
  const shared = output.files.find((file) => file.path === "docs/main.md");
  assert.equal(shared.source, "session");
  assert.equal(output.files[0].source, "subagent", "子会话产物标记来源");
  // 子会话同样只认 write / edit 与白名单后缀。
  const filtered = await collectOutputs({
    sessionId: "s1",
    cwd: "/ws",
    exists: async () => true,
    sources: [
      {
        cwd: "/ws",
        events: [
          timedToolCall(1, 10, "notes.log", "write"),
          timedToolCall(2, 20, "docs/a.md", "bash"),
          timedToolCall(3, 30, "docs/b.md", "edit"),
        ],
      },
    ],
  });
  assert.deepEqual(filtered.files.map((file) => file.path), ["docs/b.md"], "非白名单后缀与其它工具都不收录");
});

test("v0.21.3：不同工作区的子会话按主工作区换算路径，越界文件丢弃", async () => {
  const output = await collectOutputs({
    sessionId: "s1",
    cwd: "/ws",
    exists: async () => true,
    sources: [
      // 与主会话共用工作区：路径原样保留。
      { cwd: "/ws", events: [timedToolCall(1, 10, "docs/same.md")] },
      // 运行在 worktree 里：绝对路径落在主工作区内，换算成主会话相对路径。
      { cwd: "/ws/worktrees/wt", events: [timedToolCall(1, 20, "docs/wt.md")] },
      // 运行在完全无关的目录：换算后越界，直接丢弃。
      { cwd: "/elsewhere", events: [timedToolCall(1, 30, "docs/outside.md")] },
      // 坏数据：sources 里混入 null 不应让整次收集失败。
      null,
    ],
  });
  assert.deepEqual(
    output.files.map((file) => file.path),
    ["worktrees/wt/docs/wt.md", "docs/same.md"],
    "worktree 产物换算进主工作区，工作区外的丢弃",
  );
});

test("v0.21.3：子会话产物与主会话共用上限、stat 预算与右侧栏地址", async () => {
  const childEvents = [];
  for (let index = 1; index <= 12; index += 1) childEvents.push(timedToolCall(index, index, `out/f${index}.png`));
  let stats = 0;
  const output = await collectOutputs({
    sessionId: "s1",
    cwd: "/ws",
    exists: async () => { stats += 1; return true; },
    sources: [{ cwd: "/ws", events: childEvents }],
  });
  assert.equal(output.files.length, 10, "上限对合并后的列表生效");
  assert.equal(output.truncated, true);
  assert.equal(output.stats, stats, "stats 与实际检查次数一致");
  assert.equal(output.files[0].path, "out/f12.png", "最新改动在前");
  assert.equal(output.files[0].address, "dsh-resource://file/session/s1/out/f12.png", "地址用主会话 id 拼");

  const capped = await collectOutputs({
    sessionId: "s1",
    cwd: "/ws",
    exists: async () => true,
    statLimit: 3,
    sources: [{ cwd: "/ws", events: childEvents }],
  });
  assert.equal(capped.stats, 3, "子会话候选同样受 stat 预算约束");
});

// v0.21.6：目录引用必须与官方 @ 引用同一形状（尾斜杠 + appearance "folder" + 标签带斜杠），
// 否则输入框会把文件夹渲染成文件芯片。
test("目录引用与官方形状一致：@dir/、appearance folder、标签带尾斜杠", async () => {
  const inserted = [];
  const context = vm.createContext({
    resolveComposerTarget: async () => ({
      input: { addFiles: (refs) => { inserted.push(refs[0]); return true; }, focus: () => {} },
    }),
  });
  vm.runInContext(
    `${extractFunction("outputFileMention")}\nasync ${extractFunction("addPathToChat")}\nthis.addPathToChat = addPathToChat; this.outputFileMention = outputFileMention;`,
    context,
  );
  const status = await context.addPathToChat("s1", "docs/guides", "guides", true);
  assert.equal(status, "ok");
  assert.deepEqual(JSON.parse(JSON.stringify(inserted)), [{
    source: "reference",
    ref: "@docs/guides/",
    label: "guides/",
    appearance: "folder",
    clipboardText: "@docs/guides/",
  }]);
  const spaced = context.outputFileMention("docs/my notes", true);
  assert.equal(spaced, '@"docs/my notes/"', "含空格的目录用引号包住并保留尾斜杠");
  assert.equal(context.outputFileMention("docs/a.md", false), "@docs/a.md", "文件路径不带尾斜杠");
});


test("v0.23.1：删除只移除目标条目，不覆盖其它入口刚加入的手动记录（权威记录写回）", () => {
  const { zh } = hudClient().dictionaries[0];
  const manualKey = "dsh-awesome-hud:outputs-manual:v1";
  const hiddenKey = "dsh-awesome-hud:outputs-hidden:v1";
  const runtime = loadOutputsModule(zh);
  // 组件挂载时读到 a/b 两条记录；随后 Git 菜单入口又加入了 c（组件状态没有同步，仍是旧快照）。
  runtime.context.localStorage.setItem(manualKey, JSON.stringify({ s1: { "docs/a.md": 1, "docs/b.md": 2 } }));
  const files = [
    { path: "docs/a.md", display: "docs/a.md", name: "a.md", dir: "docs" },
    { path: "docs/b.md", display: "docs/b.md", name: "b.md", dir: "docs" },
    { path: "docs/c.md", display: "docs/c.md", name: "c.md", dir: "docs" },
  ];
  const props = { files, limit: 10, truncated: false, fold: false, sessionId: "s1", onOpen: () => {}, onFoldChange: () => {} };
  runtime.render(props);
  runtime.context.localStorage.setItem(manualKey, JSON.stringify({ s1: { "docs/a.md": 1, "docs/b.md": 2, "docs/c.md": 3 } }));
  // 点在 a 的垃圾桶上 → 进入确认态 → 点 ✓ 确认。
  const itemOf = (tree, name) => walk(tree).find((node) => node.props?.className === "hud-output-item"
    && walk(node).some((child) => child.type === "button" && child.props?.className === "hud-output-row"
      && walk(child).some((text) => text === name)));
  const first = itemOf(runtime.render(props), "a.md");
  // v0.24.3：操作栏最右多了「···」，垃圾桶按 aria-label 取，不再用「最后一个按钮」。
  const trash = walk(first).find((node) => node.type === "button" && node.props?.["aria-label"] === zh.outputsRemove);
  assert.ok(trash, "找到垃圾桶按钮");
  trash.props.onClick({ stopPropagation: () => {} });
  const confirming = itemOf(runtime.render(props), "a.md");
  const confirmButtons = walk(confirming).filter((node) => node.props?.className === "hud-ic-btn")
    .filter((node) => node.props?.["data-hud-more"] === undefined);
  assert.equal(confirmButtons.length, 2, "确认态只剩取消与确认（「···」不计入）");
  confirmButtons[1].props.onClick({ stopPropagation: () => {} });
  // 写回后：a 被移除，组件状态里没有的 c 必须保留（不能整表覆盖）。
  const manualRecord = JSON.parse(runtime.context.localStorage.getItem(manualKey) ?? "{}");
  assert.deepEqual(Object.keys(manualRecord.s1 ?? {}), ["docs/b.md", "docs/c.md"], "只删目标条目，外部新增的 c 保留");
  const hiddenRecord = JSON.parse(runtime.context.localStorage.getItem(hiddenKey) ?? "{}");
  assert.deepEqual(Object.keys(hiddenRecord.s1 ?? {}), ["docs/a.md"], "隐藏表也只记录目标路径");
  // 操作栏按钮在 mousedown 阶段阻止默认行为，避免点击过的按钮在复用时保留焦点。
  let prevented = false;
  confirmButtons[0].props.onMouseDown({ preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true, "取消/确认按钮阻止 mousedown 聚焦");
});

test("产物按自定义数量折叠，文件数未超出时不显示展开按钮", () => {
  const { zh } = hudClient().dictionaries[0];
  const files = Array.from({ length: 8 }, (_, index) => ({ path: `f${index}.md` }));
  const runtime = loadOutputsModule(zh);
  const render = previewCount => walk(runtime.render({ files, previewCount, fold: false }));
  const rows = tree => tree.filter(node => node.props?.className === "hud-output-row").length;
  const more = tree => tree.find(node => node.props?.className === "hud-list-more");
  for (const count of [1, 3, 7, 8, 20]) {
    const tree = render(count);
    assert.equal(rows(tree), Math.min(count, files.length));
    if (count >= files.length) {
      assert.equal(more(tree), undefined);
      continue;
    }
    assert.equal(textOf(more(tree)), `展开其余 ${files.length - count} 个文件`);
    more(tree).props.onClick();
    const expanded = render(count);
    assert.equal(rows(expanded), files.length);
    more(expanded).props.onClick();
    assert.equal(rows(render(count)), count);
  }
});
