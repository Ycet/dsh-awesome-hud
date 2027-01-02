// dsh-awesome-hud：第三方插件弹窗、启停和官方更新入口。
//  1) 标题行显示「已启用/总数」，每行是「名称 + 版本标签（或黄色待更新）」+ 右侧开关；
//  2) 本插件恒在第一位且开关置灰，其余行可启停；点击左侧跳到插件管理页对应插件；
//  3) 启停成功后用服务端快照替换整表（避免开关回滚），失败给出行内提示。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { clientSource as source, extractFunction, hudClient } from "./helpers/client-harness.mjs";

const { zh } = hudClient().dictionaries[0];

const nodes = (tree) => {
  const list = [];
  const visit = (node) => {
    if (node === null || node === undefined) return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (typeof node !== "object") return;
    list.push(node);
    (node.children ?? []).forEach(visit);
  };
  visit(tree);
  return list;
};
const byClass = (tree, className) => nodes(tree).filter((node) => node.props?.className === className);

function makeWorld(options = {}) {
  const slots = [];
  let cursor = 0;
  const calls = { nav: [], rpc: [], state: [], toast: [] };
  const context = vm.createContext({
    __officialReturnLog: [],
    Set,
    Number,
    Math,
    JSON,
    Array,
    Object,
    String,
    setTimeout,
    clearTimeout,
    react: {
      Fragment: "fragment",
      Component: class {},
      useState: (initial) => {
        const index = cursor;
        cursor += 1;
        if (index >= slots.length) slots[index] = typeof initial === "function" ? initial() : initial;
        const set = (next) => {
          slots[index] = typeof next === "function" ? next(slots[index]) : next;
        };
        return [slots[index], set];
      },
      useRef: () => ({ current: null }),
      useEffect: () => undefined,
      createElement: (type, props, ...children) => type.name === "HudListDialog"
        ? type({ ...props, children })
        : {
          type: typeof type === "string" ? type : type?.name ?? "Component",
          props: props ?? {},
          children,
        },
    },
    // 弹窗走 react_dom.createPortal；测试里直接返回节点，并补一个 document.body 桩。
    react_dom: { createPortal: (node) => node },
    document: { body: {} },
    ModuleHead: (props) => ({ type: "ModuleHead", props, children: [] }),
    officialIcon: () => null,
    Icon: (props) => ({ type: "Icon", props, children: [] }),
    HudSwitch: (props) => ({ type: "HudSwitch", props, children: [] }),
    toast: (message, tone) => calls.toast.push({ message, tone }),
    interpolate: (template, values) => String(template).replace(/\{(\w+)\}/gu, (_, key) => values[key] ?? ""),
    t: (key) => zh[key] ?? key,
    ctx: {
      get: (name) => name === "pluginNavigation" ? { openBundle: (pkg) => calls.nav.push(pkg) } : name === "slots" ? options.registry : undefined,
      locale: { getSnapshot: () => ({ active: "zh-CN" }) },
    },
    call: async (method, payload) => {
      calls.rpc.push({ method, payload });
      return options.toggleResult ?? { plugins: [], enabled: 0, total: 0, checking: false };
    },
  });
  vm.runInContext(
    [
      extractFunction("PluginDefaultArtwork"),
      "this.PluginDefaultArtwork = PluginDefaultArtwork;",
      "let officialPluginUpdatePending = false;",
      extractFunction("checkOfficialPluginVersions"),
      "async " + extractFunction("openOfficialPluginUpdate"),
      extractFunction("useOverlayDismiss"),
      extractFunction("HudListDialog"),
      extractFunction("renderDialogEmptyState"),
      `let officialDialogRestore = ${JSON.stringify(options.restore ?? null)};`,
      "function officialDialogRestoreOf(kind) { return officialDialogRestore !== null && officialDialogRestore.kind === kind ? officialDialogRestore : null; }",
      "function clearOfficialDialogRestore(kind) { if (officialDialogRestore !== null && officialDialogRestore.kind === kind) officialDialogRestore = null; }",
      "function rememberOfficialReturn(kind, tab) { __officialReturnLog.push([kind, tab]); officialDialogRestore = { kind, tab }; }",
      extractFunction("PluginsModule"),
      "this.PluginsModule = PluginsModule;",
    ].join("\n"),
    context,
  );
  // 每次「渲染」都从第 0 个槽位重新开始，避免重复渲染时槽位错位。
  const render = (props) => {
    cursor = 0;
    return context.PluginsModule(props);
  };
  return { context, calls, slots, render };
}

const selfRow = { name: "dsh-awesome-hud", title: "DSH Awesome HUD", version: "0.23.0", enabled: true, self: true, pendingVersion: null };
const otherRow = { name: "other-plugin", title: "Other Plugin", version: "1.2.0", enabled: false, self: false, pendingVersion: "1.3.0" };

const openList = (world, props) => {
  nodes(world.render(props)).find((node) => node.type === "ModuleHead").props.onOpenDialog();
  return world.render(props);
};
const textOf = (node) => {
  if (typeof node === "string") return node;
  if (node === null || typeof node !== "object") return "";
  return (node.children ?? []).flat(Infinity).map(textOf).join("");
};
/** 打开弹窗后切换到指定标签页并重新渲染。 */
const openTab = (world, props, label) => {
  const opened = openList(world, props);
  const tab = nodes(opened).find((node) => node.type === "button" && node.props?.role === "tab" && textOf(node) === label);
  assert.ok(tab, `缺少标签 ${label}`);
  tab.props.onClick();
  return world.render(props);
};

const baseProps = (world, rows) => ({
  plugins: rows,
  enabled: rows.filter((row) => row.enabled).length,
  total: rows.length,
  onState: (body) => world.calls.state.push(body),
  onMutate: () => {},
});

test("插件模块：每行最左侧显示插件图标，缺失图标时用通用占位", () => {
  const world = makeWorld();
  const rows = [
    { ...selfRow, icon: "data:image/png;base64,AAAA" },
    { ...otherRow, icon: undefined },
  ];
  const tree = openList(world, baseProps(world, rows));
  const iconNodes = byClass(tree, "hud-plugin-icon");
  assert.equal(iconNodes.length, 2, "两行都有图标槽位");
  assert.equal(iconNodes[0].type, "img", "有图标时渲染 img");
  assert.equal(iconNodes[0].props.src, "data:image/png;base64,AAAA");
  assert.equal(iconNodes[1].type, "span", "无图标时渲染占位");
  assert.equal(iconNodes[1].props["data-empty"], "true");
  const fallback = nodes(iconNodes[1]).find((node) => node.type === "PluginDefaultArtwork");
  assert.ok(fallback, "无图标时用官方同款默认插画（蓝色分子），不用通用齿轮图标");
  // 图标必须在行内第一个位置，保证与名称列对齐。
  const row = byClass(tree, "hud-plugin-row")[0];
  assert.equal(row.children[0], iconNodes[0]);
});

test("插件模块：标题计数「已启用/总数」、行名与版本、本插件开关置灰", () => {
  const world = makeWorld();
  const tree = openList(world, baseProps(world, [selfRow, otherRow]));
  const head = nodes(tree).find((node) => node.type === "ModuleHead");
  assert.equal(head.props.countText, "1/2", "标题右侧是已启用/总数");

  const rows = byClass(tree, "hud-plugin-row");
  assert.equal(rows.length, 2, "两条插件各一行");
  assert.deepEqual(byClass(rows[0], "hud-plugin-name").map((node) => node.children[0]), ["DSH Awesome HUD"]);
  assert.equal(byClass(rows[0], "hud-plugin-version")[0].children[0], "v0.23.0", "普通行显示版本号");
  // v0.23.3：「待更新」不再覆盖版本号，而是在版本号后面单独加一个黄色标签。
  const versions = byClass(rows[1], "hud-plugin-version");
  assert.equal(versions[0].children[0], "v1.2.0", "有更新时仍显示当前版本号");
  assert.equal(versions[0].props["data-update"], undefined, "版本号标签保持中性色");
  assert.equal(versions[1].children[0], "待更新", "版本号后面追加「待更新」标签");
  assert.equal(versions[1].props["data-update"], "true", "待更新标签用黄色语义");
  assert.match(versions[1].props.title, /1\.3\.0/, "悬浮提示给出新版本号");

  const firstSwitch = nodes(rows[0]).find((node) => node.type === "HudSwitch");
  const secondSwitch = nodes(rows[1]).find((node) => node.type === "HudSwitch");
  assert.equal(firstSwitch.props.checked, true);
  assert.equal(firstSwitch.props.disabled, true, "本插件开关置灰");
  assert.equal(secondSwitch.props.checked, false);
  assert.notEqual(secondSwitch.props.disabled, true, "普通插件可以切换");
});

test("插件模块：点击左侧在插件管理页打开该插件", () => {
  const world = makeWorld();
  const tree = openList(world, baseProps(world, [selfRow, otherRow]));
  const rows = byClass(tree, "hud-plugin-row");
  byClass(rows[1], "hud-plugin-main")[0].props.onClick();
  assert.deepEqual(world.calls.nav, ["other-plugin"], "传包名给 pluginNavigation.openBundle");
});

test("插件模块：异常插件在列表弹窗里显示红色标签，可同时显示待更新", () => {
  const world = makeWorld();
  const tree = openList(world, baseProps(world, [selfRow, { ...otherRow, abnormal: true }]));
  const [normal, abnormal] = byClass(tree, "hud-plugin-row");
  assert.equal(byClass(normal, "hud-plugin-version").length, 1);
  const statusLabels = (row) => byClass(row, "hud-plugin-version").map((node) => node.children[0]);
  assert.deepEqual(statusLabels(abnormal), ["v1.2.0", "异常", "待更新"]);
  assert.equal(byClass(abnormal, "hud-plugin-version")[1].props["data-abnormal"], "true");

  assert.match(hudClient().styles.join(""), /\.hud-plugin-version\[data-abnormal=true\]\{color:var\(--dsw-alias-state-error-primary\)/u);
});

test("插件模块：仅有预发布时显示专用标签，与正式更新共存时各显示版本", () => {
  const world = makeWorld();
  const prerelease = { ...otherRow, pendingVersion: undefined, prereleaseVersion: "1.3.0-rc.3" };
  const rows = [prerelease, { ...otherRow, name: "both", prereleaseVersion: "1.4.0-beta.2" }];
  const tree = openList(world, baseProps(world, rows));
  const labelsOf = (root, name) => byClass(byClass(root, "hud-plugin-row").find(row => row.props.key === name), "hud-plugin-version");
  assert.deepEqual(labelsOf(tree, prerelease.name).map(label => label.children[0]), ["v1.2.0", "有预发布更新"]);
  assert.match(labelsOf(tree, prerelease.name)[1].props.title, /1\.3\.0-rc\.3/);
  assert.deepEqual(labelsOf(tree, "both").map(label => label.children[0]), ["v1.2.0", "待更新", "有预发布更新"]);

});

test("插件模块：启停成功后用服务端快照替换整表，失败按错误提示", async () => {
  const snapshot = { plugins: [{ ...otherRow, enabled: true, pendingVersion: null }, selfRow], enabled: 2, total: 2, checking: false };
  const world = makeWorld({ toggleResult: snapshot });
  const tree = openList(world, baseProps(world, [selfRow, otherRow]));
  const normalSwitch = nodes(byClass(tree, "hud-plugin-row")[1]).find((node) => node.type === "HudSwitch");
  normalSwitch.props.onChange(true);
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(world.calls.rpc.map((item) => item.method), ["plugins/toggle"]);
  const payload = world.calls.rpc[0].payload;
  assert.equal(payload.name, "other-plugin");
  assert.equal(payload.enabled, true);
  assert.equal(payload.language, "zh-CN", "带当前语言，便于服务端本地化");
  assert.equal(world.calls.state.length, 1);
  assert.deepEqual(world.calls.state[0], snapshot, "成功回调把快照交给面板替换");

  // 失败分支：RPC 抛错时给出行内 toast，且开关回到原状态。
  const failing = makeWorld({ toggleResult: null });
  failing.context.call = async () => { throw new Error("boom"); };
  const failingTree = openList(failing, baseProps(failing, [selfRow, otherRow]));
  const failingSwitch = nodes(byClass(failingTree, "hud-plugin-row")[1]).find((node) => node.type === "HudSwitch");
  failingSwitch.props.onChange(true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(failing.calls.toast.length, 1);
  assert.match(failing.calls.toast[0].message, /boom/);
  assert.equal(failing.calls.toast[0].tone, "error");
});

test("插件模块：点击标题直接打开完整列表，关闭后只显示标题", () => {
  const world = makeWorld();
  const rows = [selfRow, ...Array.from({ length: 12 }, (_, index) => ({ ...otherRow, name: `plugin-${index}` }))];
  const props = { ...baseProps(world, rows), fold: true, paged: true, pageSize: 2 };
  assert.equal(byClass(world.render(props), "hud-plugin-row").length, 0);

  const opened = openList(world, props);
  const dialog = nodes(opened).find((node) => node.props?.role === "dialog");
  assert.equal(dialog.props["aria-label"], zh.pluginsPopupTitle);
  assert.equal(byClass(opened, "hud-module-body").length, 0, "HUD 内没有列表正文");
  assert.equal(byClass(dialog, "hud-plugin-row").length, 13, "旧分页设置不影响弹窗");
  assert.equal(byClass(dialog, "hud-plugin-pager").length, 0);

  byClass(dialog, "hud-modal-close")[0].props.onClick();
  assert.equal(nodes(world.render(props)).some((node) => node.props?.role === "dialog"), false);
});

/** 断言弹窗空态的结构：圆环图标 + 标题（与变更文件浮窗空态一致）。 */
const assertDialogEmpty = (tree, kind, title) => {
  const empty = byClass(tree, "hud-dialog-empty");
  assert.equal(empty.length, 1, "空态使用独立容器");
  assert.equal(empty[0].props["data-kind"], kind);
  assert.equal(byClass(tree, "hud-row-label").length, 0, "不再渲染旧的行式空态");
  assert.equal(byClass(empty[0], "hud-dialog-empty-art")[0].props["aria-hidden"], "true");
  const icon = nodes(empty[0]).find((node) => node.type === "Icon");
  assert.equal(icon.props.name, "plugins");
  assert.equal(icon.props.size, 24, "圆环内图标与变更文件浮窗一致为 24px");
  assert.equal(textOf(byClass(empty[0], "hud-dialog-empty-title")[0]), title);
  assert.equal(byClass(empty[0], "hud-dialog-empty-hint").length, 0, "空态只显示图标和标题，不带说明文字");
};

test("插件模块：空列表也能打开弹窗，显示与变更文件浮窗一致的空态", () => {
  const world = makeWorld();
  const opened = openList(world, baseProps(world, []));
  assertDialogEmpty(opened, "plugins-custom", zh.pluginsEmpty);
});

test("插件模块：弹窗标签页默认展示自定义插件，官方插件在另一标签页", async () => {
  const world = makeWorld();
  const officialPlugins = [
    { name: "@deepseek-ai/dsh-timeline", title: "时间线", description: "用任务树跟踪长程任务。", version: "0.3.0", enabled: false, official: true, experimental: true, icon: "data:image/png;base64,TIME" },
    { name: "@deepseek-ai/dsh-subagent-codex", title: "Codex 子智能体", description: "把任务委派给 Codex。", version: "0.3.0", enabled: true, official: true, experimental: false },
  ];
  const props = { ...baseProps(world, [selfRow, otherRow]), officialPlugins };

  const customTree = openList(world, props);
  const tabs = nodes(customTree).filter((node) => node.props?.role === "tab");
  assert.deepEqual(tabs.map(textOf), [zh.pluginsTabCustom, zh.pluginsTabOfficial]);
  assert.equal(tabs[0].props["data-on"], true, "默认选中自定义插件");
  assert.equal(tabs[1].props["data-on"], false);
  assert.deepEqual(byClass(customTree, "hud-plugin-row").map((row) => row.props.key), [selfRow.name, otherRow.name]);

  const officialTree = openTab(world, props, zh.pluginsTabOfficial);
  const officialTabs = nodes(officialTree).filter((node) => node.props?.role === "tab");
  assert.equal(officialTabs[1].props["data-on"], true, "切换到官方插件标签");
  const rows = byClass(officialTree, "hud-plugin-row");
  assert.deepEqual(rows.map((row) => row.props.key), ["@deepseek-ai/dsh-timeline", "@deepseek-ai/dsh-subagent-codex"]);
  assert.deepEqual(rows.map((row) => textOf(byClass(row, "hud-plugin-name")[0])), ["时间线", "Codex 子智能体"]);
  assert.equal(byClass(officialTree, "hud-plugin-desc").length, 0, "官方插件行与自定义插件行样式一致，不额外显示说明行");
  // 与自定义插件行结构一致：图标 + 主按钮（名称/版本与标签）+ 开关。
  const customRowClasses = byClass(openList(world, { ...props, plugins: [selfRow] }), "hud-plugin-row")[0]
    .children.filter(Boolean).map((child) => child.props.className ?? child.type);
  for (const row of rows) {
    assert.deepEqual(row.children.filter(Boolean).map((child) => child.props.className ?? child.type), customRowClasses);
  }
  assert.deepEqual(byClass(rows[0], "hud-plugin-version").map(textOf), ["v0.3.0", zh.pluginsExperimentalTag]);
  assert.deepEqual(byClass(rows[1], "hud-plugin-version").map(textOf), ["v0.3.0"]);

  // 官方插件开关同样走 plugins/toggle，成功后用快照替换整表。
  const snapshot = { ...props, officialPlugins: [{ ...officialPlugins[0], enabled: true }, officialPlugins[1]], enabled: 1, total: 2 };
  world.context.call = async (method, payload) => {
    world.calls.rpc.push({ method, payload });
    return snapshot;
  };
  const switchNode = nodes(rows[0]).find((node) => node.type === "HudSwitch");
  assert.equal(switchNode.props.checked, false, "官方插件行显示真实启用状态");
  switchNode.props.onChange(true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(world.calls.rpc.at(-1).method, "plugins/toggle");
  assert.equal(world.calls.rpc.at(-1).payload.name, "@deepseek-ai/dsh-timeline");
  assert.equal(world.calls.rpc.at(-1).payload.enabled, true);
  assert.deepEqual(world.calls.state.at(-1), snapshot);
});

test("插件模块：官方插件为空时显示官方空态，重新打开弹窗回到自定义标签", () => {
  const world = makeWorld();
  const props = { ...baseProps(world, [selfRow]), officialPlugins: [] };
  const officialTree = openTab(world, props, zh.pluginsTabOfficial);
  assertDialogEmpty(officialTree, "plugins-official", zh.pluginsOfficialEmpty);

  const dialog = nodes(officialTree).find((node) => node.props?.role === "dialog");
  byClass(dialog, "hud-modal-close")[0].props.onClick();
  const reopened = openList(world, props);
  const tabs = nodes(reopened).filter((node) => node.props?.role === "tab");
  assert.equal(tabs[0].props["data-on"], true, "重新打开弹窗默认回到自定义插件");
  assert.deepEqual(byClass(reopened, "hud-plugin-row").map((row) => row.props.key), [selfRow.name]);
});

test("插件与 MCP 弹窗：正文高度固定，标签页内容在内部滚动", () => {
  assert.match(source, /\.hud-plugin-popup-card>\.hud-modal-body\{[^}]*height:min\(60vh,560px\)/);
  assert.match(source, /\.hud-plugin-popup-card>\.hud-modal-body\{[^}]*max-height:min\(60vh,560px\)/);
  assert.match(source, /\.hud-plugin-popup-card>\.hud-modal-body\{[^}]*overflow:hidden/);
  assert.match(source, /\.hud-plugin-popup-card \.hud-dialog-tab-body\{[^}]*flex:1 1 auto/);
  assert.match(source, /\.hud-plugin-popup-card \.hud-dialog-tab-body\{[^}]*overflow-y:auto/);
});

test("插件模块：点击插件名跳转官方详情时保留弹窗并记录来源标签", () => {
  const world = makeWorld();
  const props = baseProps(world, [selfRow, otherRow]);
  const customTree = openList(world, props);
  byClass(customTree, "hud-plugin-main")[1].props.onClick();
  assert.deepEqual(world.calls.nav, ["other-plugin"]);
  assert.deepEqual(JSON.parse(JSON.stringify(world.context.__officialReturnLog)), [["plugins", "custom"]]);
  assert.ok(nodes(world.render(props)).some((node) => node.props?.role === "dialog"), "跳转时弹窗不关闭（返回后可直接保持打开）");

  const official = { name: "@deepseek-ai/dsh-timeline", title: "时间线", version: "0.3.0", enabled: false, official: true, experimental: true };
  const officialProps = { ...props, officialPlugins: [official] };
  const officialTree = openTab(world, officialProps, zh.pluginsTabOfficial);
  byClass(officialTree, "hud-plugin-main")[0].props.onClick();
  assert.deepEqual(JSON.parse(JSON.stringify(world.context.__officialReturnLog.at(-1))), ["plugins", "official"]);
});

test("插件模块：从官方详情返回后按原标签页恢复弹窗", () => {
  const world = makeWorld({ restore: { kind: "plugins", tab: "official" } });
  const official = { name: "@deepseek-ai/dsh-timeline", title: "时间线", version: "0.3.0", enabled: false, official: true, experimental: true };
  const props = { ...baseProps(world, [selfRow]), officialPlugins: [official] };
  const tree = world.render(props);
  assert.ok(nodes(tree).some((node) => node.props?.role === "dialog"), "恢复时弹窗直接处于打开状态");
  const tabs = nodes(tree).filter((node) => node.props?.role === "tab");
  assert.equal(tabs[1].props["data-on"], true, "恢复到跳转前所在的官方插件标签页");
  assert.deepEqual(byClass(tree, "hud-plugin-row").map((row) => row.props.key), ["@deepseek-ai/dsh-timeline"]);
});

test("插件模块：通用显示设置及新建页入口保留", () => {
  // 待更新 / 异常标签只靠标签着色提示，插件行不常驻灰色背景，仅悬停时显示。
  assert.doesNotMatch(source, /\.hud-plugin-popup-card \.hud-plugin-row:has\(\.hud-plugin-version:is\(\[data-update=true\],\[data-abnormal=true\]\)\)\{/);
  // 齿轮与更新按钮常驻只显示图标，不铺灰色背景；悬停时才出现灰色背景。
  assert.match(source, /\.hud-plugin-popup-card :is\(\.hud-mcp-gear,\.hud-plugin-update\)\{[^}]*background:transparent[^}]*\}/);
  assert.match(source, /\.hud-plugin-popup-card :is\(\.hud-mcp-gear,\.hud-plugin-update\):hover:not\(:disabled\)\{background:var\(--hud-ui-fill\)\}/);
  assert.match(source, /const NEW_SESSION_MODULE_KEYS = \[[^\]]*"plugins"\];/);
  assert.match(source, /const MODULE_KEYS = \[[^\]]*"plugins"\];/);
  assert.match(source, /plugins: \(\) => t\("pluginsModule"\)/);
});

test("插件模块：弹窗中三类状态插件同级优先", () => {
  const world = makeWorld();
  const rows = [
    { ...selfRow, abnormal: true },
    { ...otherRow, name: "alpha", pendingVersion: null },
    { ...otherRow, name: "beta", pendingVersion: null, prereleaseVersion: "1.3.0-rc.1" },
    { ...otherRow, name: "delta", pendingVersion: null, abnormal: true },
    { ...otherRow, name: "epsilon", pendingVersion: "1.3.0" },
    { ...otherRow, name: "gamma", pendingVersion: null },
    { ...otherRow, name: "omega", abnormal: true, prereleaseVersion: "1.4.0-rc.1" },
  ];
  const names = (tree) => byClass(tree, "hud-plugin-row").map((row) => row.props.key);
  const props = baseProps(world, rows);
  const expected = ["dsh-awesome-hud", "beta", "delta", "epsilon", "omega", "alpha", "gamma"];
  assert.deepEqual(names(openList(world, props)), expected);

  const cleared = rows.map((row) => ({ ...row, abnormal: false, pendingVersion: null, prereleaseVersion: null }));
  assert.deepEqual(names(world.render({ ...props, plugins: cleared })), rows.map((row) => row.name));
});

test("插件计数优先级：已启用异常标红，已启用更新标黄，其余为灰色", () => {
  const world = makeWorld();
  const tone = (...plugins) => nodes(world.render(baseProps(world, plugins)))
    .find((node) => node.type === "ModuleHead").props.countTone;
  const issue = { ...otherRow, abnormal: true, pendingVersion: null };
  const disabled = { ...issue, enabled: false };
  const prerelease = { ...selfRow, prereleaseVersion: "1.3.0-rc.1" };
  assert.equal(tone(selfRow, otherRow), undefined, "已关闭插件即使待更新也不使标题数字标签变黄");
  assert.equal(tone({ ...otherRow, enabled: true }), "warn", "已开启插件待更新时标题数字标签标黄");
  assert.equal(tone({ ...otherRow, enabled: false, pendingVersion: null, prereleaseVersion: "1.4.0-rc.1" }), undefined, "已关闭插件的预发布更新不标黄");
  assert.equal(tone(disabled), undefined);
  assert.equal(tone(disabled, prerelease), "warn");
  assert.equal(tone({ ...issue, enabled: true }), "error");
  assert.equal(tone({ ...issue, enabled: true }, prerelease), "error");
  assert.equal(tone(selfRow), undefined);
});

function nativePluginManager() {
  const listeners = new Set();
  let snapshot = { versions: {}, update: null };
  const publish = (patch) => {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener();
  };
  const nativeCalls = [];
  let overlay;
  const open = (name, to) => publish({ update: { packageName: name, to, phase: "confirm" } });
  const store = {
    getSnapshot: () => snapshot,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
  const face = {
    hooks: { pluginManager: store },
    checkVersions(name) {
      queueMicrotask(() => publish({ versions: { [name]: { phase: "done", list: {
        status: "listed", installed: otherRow.version,
        versions: [{ version: "1.3.0", bundle: true }, { version: "1.4.0-beta.1", bundle: true }],
      } } } }));
    },
    openUpdate(name, version) { nativeCalls.push([name, version]); open(name, version); },
    closeUpdate() { publish({ update: null }); },
  };
  const entry = {
    options: { key: "plugins" }, locale: "pluginManager", store: { create() {} }, inject: () => face,
    component: function PluginManagerPage() {},
  };
  const registry = {
    entries: () => [entry],
    register(options, component) {
      overlay = { options, component };
      return () => { overlay = undefined; };
    },
  };
  return { face, entry, registry, nativeCalls, store, overlay: () => overlay, publish };
}

test("插件更新使用官方页面、更新状态和弹窗，在关闭时移除临时挂载", async () => {
  const manager = nativePluginManager();
  const world = makeWorld({ registry: manager.registry });
  const refreshes = [];
  const prerelease = { ...otherRow, pendingVersion: null, prereleaseVersion: "1.4.0-beta.1" };
  const props = { ...baseProps(world, [selfRow, prerelease]), onRefresh: (language) => refreshes.push(language) };
  const tree = openList(world, props);
  const row = byClass(tree, "hud-plugin-row")[1];
  const button = byClass(row, "hud-ic-btn hud-plugin-update")[0];
  assert.equal(row.children.at(-2), button);
  assert.equal(button.children[0].props.name, "plugin-update");
  button.props.onClick();
  await new Promise(setImmediate);
  assert.deepEqual(manager.nativeCalls, [[otherRow.name, "1.4.0-beta.1"]]);
  assert.ok(nodes(world.render(props)).some((node) => node.props?.role === "dialog"), "打开更新弹窗时原插件弹窗保持打开");
  assert.deepEqual(world.calls.nav, []);
  assert.deepEqual(world.calls.rpc, []);
  const { options, component } = manager.overlay();
  assert.equal(options.name, "shell.overlay");
  assert.equal(options.inject, manager.entry.inject);
  assert.equal(options.store, manager.entry.store);
  assert.equal(options.locale, manager.entry.locale);
  const nativeProps = {
    usePanelInfo: (select) => select({ activePanelId: null }),
    usePluginManager: (select) => select(manager.store.getSnapshot()),
  };
  assert.ok(nodes(component(nativeProps)).some((node) => node.type === "PluginManagerPage"));
  assert.equal(component({ ...nativeProps, usePanelInfo: (select) => select({ activePanelId: "plugins" }) }), null);
  assert.deepEqual(refreshes, []);
  const update = manager.store.getSnapshot().update;
  manager.publish({ update: { ...update, phase: "done", result: { result: { application: "applied" } } } });
  assert.deepEqual(refreshes, ["zh-CN"]);
  manager.face.closeUpdate();
  assert.equal(manager.overlay(), undefined);
  assert.ok(nodes(world.render(props)).some((node) => node.props?.role === "dialog"), "更新完成并关闭更新弹窗后回到原插件弹窗");
});

test("插件更新弹窗取消后仍回到原插件弹窗页面", async () => {
  const manager = nativePluginManager();
  const world = makeWorld({ registry: manager.registry });
  const props = baseProps(world, [selfRow, otherRow]);
  const tree = openList(world, props);
  byClass(tree, "hud-ic-btn hud-plugin-update")[0].props.onClick();
  await new Promise(setImmediate);
  assert.deepEqual(manager.nativeCalls, [[otherRow.name, "1.3.0"]]);
  assert.ok(nodes(world.render(props)).some((node) => node.props?.role === "dialog"));
  manager.face.closeUpdate();
  const after = world.render(props);
  assert.ok(nodes(after).some((node) => node.props?.role === "dialog"), "取消更新后原插件弹窗仍打开");
  assert.ok(byClass(after, "hud-plugin-row").some((row) => row.props.key === otherRow.name));
});

test("同时有正式版和预发布版时优先正式版，旧端保留当前页面并提示官方路径", async () => {
  const row = { ...otherRow, prereleaseVersion: "1.4.0-beta.1" };
  const manager = nativePluginManager();
  const world = makeWorld({ registry: manager.registry });
  byClass(openList(world, baseProps(world, [row])), "hud-ic-btn hud-plugin-update")[0].props.onClick();
  await new Promise(setImmediate);
  assert.deepEqual(manager.nativeCalls, [[otherRow.name, "1.3.0"]]);
  manager.face.closeUpdate();

  const older = makeWorld();
  byClass(openList(older, baseProps(older, [row])), "hud-ic-btn hud-plugin-update")[0].props.onClick();
  await new Promise(setImmediate);
  assert.deepEqual(older.calls.nav, []);
  assert.deepEqual(older.calls.toast, [{ message: zh.pluginsUpdateInManager, tone: "info" }]);
  assert.deepEqual(older.calls.rpc, []);
});

test("慢速版本查询超过 20 秒仍能打开官方确认窗口，网络故障只重试一次", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const manager = nativePluginManager();
  const world = makeWorld({ registry: manager.registry });
  const original = manager.face.checkVersions;
  let attempts = 0;
  manager.face.checkVersions = (name) => {
    if (++attempts === 1) {
      setTimeout(() => manager.publish({ versions: { [name]: { phase: "done", list: {
        status: "refused", problem: "network",
      } } } }), 21000);
    } else {
      manager.publish({ versions: { [name]: { phase: "checking" } } });
      original(name);
    }
  };
  const button = byClass(openList(world, baseProps(world, [otherRow])), "hud-ic-btn hud-plugin-update")[0];
  button.props.onClick();
  t.mock.timers.tick(21000);
  await new Promise(setImmediate);
  t.mock.timers.tick(500);
  await new Promise(setImmediate);
  assert.equal(attempts, 2);
  assert.deepEqual(manager.nativeCalls, [[otherRow.name, "1.3.0"]]);
  assert.deepEqual(world.calls.toast, []);
  manager.face.closeUpdate();
});

test("版本已变化或不再兼容时不打开更新窗口，也不自动重试", async () => {
  const manager = nativePluginManager();
  const world = makeWorld({ registry: manager.registry });
  let attempts = 0;
  manager.face.checkVersions = name => {
    attempts += 1;
    manager.publish({ versions: { [name]: { phase: "done", list: {
      status: "listed", installed: otherRow.version, versions: [{ version: "1.3.0", bundle: true, incompatible: {} }],
    } } } });
  };
  byClass(openList(world, baseProps(world, [otherRow])), "hud-ic-btn hud-plugin-update")[0].props.onClick();
  await new Promise(setImmediate);
  assert.equal(attempts, 1);
  assert.deepEqual(manager.nativeCalls, []);
  assert.equal(world.calls.toast[0].tone, "error");
});

async function openHudUpdate() {
  const manager = nativePluginManager();
  const world = makeWorld({ registry: manager.registry });
  const row = { ...selfRow, version: otherRow.version, pendingVersion: "1.3.0" };
  const props = baseProps(world, [row]);
  const runs = [];
  manager.face.runUpdate = () => {
    // 记录执行更新那一刻的导航状态，确保顺序正确且不会重复执行。
    runs.push([...world.calls.nav]);
    manager.publish({ update: { ...manager.store.getSnapshot().update, phase: "running" } });
  };
  byClass(openList(world, props), "hud-ic-btn hud-plugin-update")[0].props.onClick();
  await new Promise(setImmediate);
  assert.deepEqual(world.calls.nav, []);
  const surface = manager.overlay().component({
    ...manager.face,
    usePanelInfo: select => select({ activePanelId: null }),
    usePluginManager: select => select(manager.store.getSnapshot()),
  });
  const page = nodes(surface).find(node => node.type === "PluginManagerPage");
  return { manager, world, props, runs, confirm: page.props.runUpdate };
}

test("HUD 自更新确认后先跳官方页，再用原弹窗状态执行一次更新", async () => {
  const { manager, world, runs, confirm } = await openHudUpdate();
  confirm();
  confirm();
  assert.deepEqual(runs, [[selfRow.name]]);
  assert.deepEqual(world.calls.nav, [selfRow.name]);
  assert.deepEqual(manager.nativeCalls, [[selfRow.name, "1.3.0"]]);
  assert.equal(manager.store.getSnapshot().update.phase, "running");
  assert.equal(manager.overlay(), undefined);
});

test("取消 HUD 自更新留在插件列表，失效的确认回调不能触发更新", async () => {
  const { manager, world, props, runs, confirm } = await openHudUpdate();
  manager.face.closeUpdate();
  confirm();
  assert.deepEqual(runs, []);
  assert.deepEqual(world.calls.nav, []);
  assert.equal(manager.overlay(), undefined);
  assert.equal(byClass(world.render(props), "hud-plugin-row").length, 1);
});

test("官方导航不可用时不在临时页面启动 HUD 自更新", async () => {
  const { manager, world, runs, confirm } = await openHudUpdate();
  world.context.ctx.get = () => undefined;
  confirm();
  assert.deepEqual(runs, []);
  assert.equal(manager.store.getSnapshot().update, null);
  assert.equal(manager.overlay(), undefined);
  assert.equal(world.calls.toast[0].message, zh.pluginsOpenManual);
});
