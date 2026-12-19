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

test("插件模块：空列表也能打开弹窗", () => {
  const world = makeWorld();
  const opened = openList(world, baseProps(world, []));
  assert.equal(byClass(opened, "hud-row-label")[0].children[0], zh.pluginsEmpty);
});

test("插件模块：通用显示设置及新建页入口保留", () => {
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

test("插件计数优先级：已启用异常标红，更新标黄，其余为灰色", () => {
  const world = makeWorld();
  const tone = (...plugins) => nodes(world.render(baseProps(world, plugins)))
    .find((node) => node.type === "ModuleHead").props.countTone;
  const issue = { ...otherRow, abnormal: true, pendingVersion: null };
  const disabled = { ...issue, enabled: false };
  const prerelease = { ...selfRow, prereleaseVersion: "1.3.0-rc.1" };
  assert.equal(tone(selfRow, otherRow), "warn");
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
  assert.equal(nodes(world.render(props)).some((node) => node.props?.role === "dialog"), false);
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
