// dsh-awesome-hud — v0.23.0：「插件」模块（第三方已安装插件列表）。
//  1) 标题行显示「已启用/总数」，每行是「名称 + 版本标签（或黄色待更新）」+ 右侧开关；
//  2) 本插件恒在第一位且开关置灰，其余行可启停；点击左侧跳到插件管理页对应插件；
//  3) 启停成功后用服务端快照替换整表（避免开关回滚），失败给出行内提示。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { clientSource as source, extractConst, extractFunction, hudClient } from "./helpers/client-harness.mjs";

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
  const calls = { nav: [], rpc: [], state: [], toast: [], fold: [] };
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
      createElement: (type, props, ...children) => ({
        type: typeof type === "string" ? type : type?.name ?? "Component",
        props: props ?? {},
        children,
      }),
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
      extractConst("PLUGINS_PAGE_SIZE_MIN"),
      extractConst("PLUGINS_PAGE_SIZE_MAX"),
      extractConst("PLUGINS_PAGE_SIZE_DEFAULT"),
      extractConst("MCP_PAGE_SIZE_MIN"),
      extractConst("MCP_PAGE_SIZE_MAX"),
      extractConst("MCP_PAGE_SIZE_DEFAULT"),
      extractFunction("normalizePluginsPageSize"),
      extractFunction("normalizeMcpPageSize"),
      extractFunction("PluginDefaultArtwork"),
      "this.PluginDefaultArtwork = PluginDefaultArtwork;",
      "let officialPluginUpdatePending = false;",
      extractFunction("checkOfficialPluginVersions"),
      "async " + extractFunction("openOfficialPluginUpdate"),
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

const baseProps = (world, rows) => ({
  plugins: rows,
  enabled: rows.filter((row) => row.enabled).length,
  total: rows.length,
  fold: false,
  // 本轮：每页最大展示插件数（设置里可改，默认 5）。
  pageSize: 5,
  onState: (body) => world.calls.state.push(body),
  onMutate: () => {},
  onFoldChange: (value) => world.calls.fold.push(value),
});

test("插件模块：每行最左侧显示插件图标，缺失图标时用通用占位", () => {
  const world = makeWorld();
  const rows = [
    { ...selfRow, icon: "data:image/png;base64,AAAA" },
    { ...otherRow, icon: undefined },
  ];
  const tree = world.render(baseProps(world, rows));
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
  const tree = world.render(baseProps(world, [selfRow, otherRow]));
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
  const tree = world.render(baseProps(world, [selfRow, otherRow]));
  const rows = byClass(tree, "hud-plugin-row");
  byClass(rows[1], "hud-plugin-main")[0].props.onClick();
  assert.deepEqual(world.calls.nav, ["other-plugin"], "传包名给 pluginNavigation.openBundle");
});

test("插件模块：异常插件在列表和全量弹窗里显示红色标签，可同时显示待更新", () => {
  const world = makeWorld();
  const props = { ...baseProps(world, [selfRow, { ...otherRow, abnormal: true }]), paged: true };
  const tree = world.render(props);
  const [normal, abnormal] = byClass(tree, "hud-plugin-row");
  assert.equal(byClass(normal, "hud-plugin-version").length, 1);
  const statusLabels = (row) => byClass(row, "hud-plugin-version").map((node) => node.children[0]);
  assert.deepEqual(statusLabels(abnormal), ["v1.2.0", "异常", "待更新"]);
  assert.equal(byClass(abnormal, "hud-plugin-version")[1].props["data-abnormal"], "true");

  byClass(tree, "hud-list-more hud-list-more-center")[0].props.onClick();
  const popup = byClass(world.render(props), "hud-modal-body hud-plugin-popup-body")[0];
  assert.deepEqual(statusLabels(byClass(popup, "hud-plugin-row")[1]), ["v1.2.0", "异常", "待更新"]);
  assert.match(hudClient().styles.join(""), /\.hud-plugin-version\[data-abnormal=true\]\{color:var\(--dsw-alias-state-error-primary\)/u);
});

test("插件模块：仅有预发布时显示专用标签，与正式更新共存时各显示版本", () => {
  const world = makeWorld();
  const prerelease = { ...otherRow, pendingVersion: undefined, prereleaseVersion: "1.3.0-rc.3" };
  const rows = [prerelease, { ...otherRow, name: "both", prereleaseVersion: "1.4.0-beta.2" }];
  const props = { ...baseProps(world, rows), paged: true };
  const tree = world.render(props);
  const labelsOf = (root, name) => byClass(byClass(root, "hud-plugin-row").find(row => row.props.key === name), "hud-plugin-version");
  assert.deepEqual(labelsOf(tree, prerelease.name).map(label => label.children[0]), ["v1.2.0", "有预发布更新"]);
  assert.match(labelsOf(tree, prerelease.name)[1].props.title, /1\.3\.0-rc\.3/);
  assert.deepEqual(labelsOf(tree, "both").map(label => label.children[0]), ["v1.2.0", "待更新", "有预发布更新"]);

  byClass(tree, "hud-list-more hud-list-more-center")[0].props.onClick();
  const popup = byClass(world.render(props), "hud-modal-body hud-plugin-popup-body")[0];
  assert.equal(labelsOf(popup, prerelease.name)[1].children[0], "有预发布更新");
});

test("插件模块：启停成功后用服务端快照替换整表，失败按错误提示", async () => {
  const snapshot = { plugins: [{ ...otherRow, enabled: true, pendingVersion: null }, selfRow], enabled: 2, total: 2, checking: false };
  const world = makeWorld({ toggleResult: snapshot });
  const tree = world.render(baseProps(world, [selfRow, otherRow]));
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
  const failingTree = failing.render(baseProps(failing, [selfRow, otherRow]));
  const failingSwitch = nodes(byClass(failingTree, "hud-plugin-row")[1]).find((node) => node.type === "HudSwitch");
  failingSwitch.props.onChange(true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(failing.calls.toast.length, 1);
  assert.match(failing.calls.toast[0].message, /boom/);
  assert.equal(failing.calls.toast[0].tone, "error");
});

test("插件模块：未加载时正文不渲染，折叠时只留标题行", () => {
  const world = makeWorld();
  const folded = world.render({ ...baseProps(world, [selfRow, otherRow]), fold: true });
  assert.equal(byClass(folded, "hud-plugin-row").length, 0, "折叠后不渲染行");
  const head = nodes(folded).find((node) => node.type === "ModuleHead");
  assert.equal(head.props.fold, true);
  head.props.onToggle();
  assert.deepEqual(world.calls.fold, [false], "点标题行请求展开");
});

test("插件模块：设置页模块键与渲染表一致（源码接线）", () => {
  // 面板渲染、设置列表、新建页白名单、折叠表都要包含 plugins，避免只改一半。
  assert.match(source, /const FOLD_MODULE_KEYS = Object\.freeze\(\[[^\]]*"plugins"\]\);/);
  assert.match(source, /const NEW_SESSION_MODULE_KEYS = \[[^\]]*"plugins"\];/);
  assert.match(source, /const MODULE_KEYS = \[[^\]]*"plugins"\];/);
  assert.match(source, /plugins: \(\) => t\("pluginsModule"\)/);
  assert.match(source, /plugins: true \};/);
});

test("插件模块：分页关闭（默认）时一次展示全部插件，不渲染翻页条", () => {
  const world = makeWorld();
  const rows = [selfRow, ...Array.from({ length: 6 }, (_, index) => ({ ...otherRow, name: `plugin-${index}`, title: `Plugin ${index}` }))];
  const tree = world.render(baseProps(world, rows));
  assert.equal(byClass(tree, "hud-plugin-row").length, 7, "不分页时全部渲染");
  assert.equal(byClass(tree, "hud-plugin-pager").length, 0, "不分页时没有翻页条");
});

test("插件模块：分页开启时每页 5 个，底部翻页按钮与「当前页/总页数」", () => {
  const world = makeWorld();
  const rows = [selfRow, ...Array.from({ length: 6 }, (_, index) => ({ ...otherRow, name: `plugin-${index}`, title: `Plugin ${index}` }))];
  const renderPaged = () => world.render({ ...baseProps(world, rows), paged: true });

  let tree = renderPaged();
  assert.equal(byClass(tree, "hud-plugin-row").length, 5, "第一页最多 5 个");
  const pager = byClass(tree, "hud-plugin-pager")[0];
  assert.ok(pager, "分页开启时渲染翻页条");
  assert.equal(byClass(pager, "hud-plugin-page-info")[0].children[0], "1/2", "页码信息显示 1/2");
  const buttons = byClass(pager, "hud-plugin-page-btn");
  assert.equal(buttons.length, 2, "上一页/下一页两个按钮");
  assert.equal(buttons[0].props.disabled, true, "第一页不能上一页");
  assert.equal(buttons[1].props.disabled, false, "第一页可以下一页");

  buttons[1].props.onClick();
  tree = renderPaged();
  assert.equal(byClass(tree, "hud-plugin-page-info")[0].children[0], "2/2", "翻到第二页");
  assert.equal(byClass(tree, "hud-plugin-row").length, 2, "第二页只剩 2 个");
  const lastButtons = byClass(byClass(tree, "hud-plugin-pager")[0], "hud-plugin-page-btn");
  assert.equal(lastButtons[1].props.disabled, true, "最后一页不能下一页");
  lastButtons[0].props.onClick();
  tree = renderPaged();
  assert.equal(byClass(tree, "hud-plugin-page-info")[0].children[0], "1/2", "可以翻回第一页");
});

test("插件模块：分页开启且插件数不足一页时，页码固定 1/1 且两键都置灰", () => {
  const world = makeWorld();
  const tree = world.render({ ...baseProps(world, [selfRow, otherRow]), paged: true });
  const pager = byClass(tree, "hud-plugin-pager")[0];
  assert.ok(pager);
  assert.equal(byClass(pager, "hud-plugin-page-info")[0].children[0], "1/1");
  const buttons = byClass(pager, "hud-plugin-page-btn");
  assert.equal(buttons[0].props.disabled, true);
  assert.equal(buttons[1].props.disabled, true);
  assert.equal(byClass(tree, "hud-plugin-row").length, 2);
});

test("插件模块：翻页按钮上方渲染「查看全部插件」，点击打开全量弹窗", () => {
  const world = makeWorld();
  const props = { ...baseProps(world, [selfRow, otherRow]), paged: true };
  let tree = world.render(props);
  const body = byClass(tree, "hud-module-body")[0];
  const classes = (body.children ?? []).map((child) => child?.props?.className);
  const entryIndex = classes.indexOf("hud-list-more hud-list-more-center");
  const pagerIndex = classes.indexOf("hud-plugin-pager");
  assert.ok(entryIndex >= 0, "分页开启时有「查看全部插件」入口");
  assert.ok(pagerIndex > entryIndex, "入口排在翻页按钮上方");
  const entry = body.children[entryIndex];
  assert.equal(entry.children[0], zh.pluginsViewAll, "入口文案为「查看全部插件」");
  entry.props.onClick({ stopPropagation: () => {} });
  tree = world.render(props);
  const card = nodes(tree).find((node) => String(node.props?.className ?? "").includes("hud-plugin-popup-card"));
  assert.ok(card, "弹窗卡片带专用宽度类");
  const popupBody = nodes(tree).find((node) => String(node.props?.className ?? "").includes("hud-plugin-popup-body"));
  assert.ok(popupBody, "弹窗正文带滚动类");
  const bodyRows = nodes(popupBody).filter((node) => node.props?.className === "hud-plugin-row");
  assert.equal(bodyRows.length, 2, "弹窗里展示全部已安装插件");
});

test("插件模块：每页数量按「每页最大展示插件数」生效", () => {
  const world = makeWorld();
  const rows = [selfRow, ...Array.from({ length: 6 }, (_, index) => ({ ...otherRow, name: `plugin-${index}`, title: `Plugin ${index}` }))];
  const tree = world.render({ ...baseProps(world, rows), paged: true, pageSize: 2 });
  assert.equal(byClass(tree, "hud-plugin-row").length, 2, "每页只渲染 2 个");
  assert.equal(byClass(byClass(tree, "hud-plugin-pager")[0], "hud-plugin-page-info")[0].children[0], "1/4", "共 4 页");
});

test("插件模块：分页关闭时不渲染「查看全部插件」入口", () => {
  const world = makeWorld();
  const tree = world.render(baseProps(world, [selfRow, otherRow]));
  assert.equal(nodes(tree).filter((node) => node.props?.className === "hud-list-more hud-list-more-center").length, 0, "未分页时没有入口");
});

test("插件模块：三类状态插件同级优先，列表和全量弹窗使用同一顺序", () => {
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
  assert.deepEqual(names(world.render(props)), expected);

  const paged = { ...props, paged: true, pageSize: 3 };
  const firstPage = world.render(paged);
  assert.deepEqual(names(firstPage), expected.slice(0, 3));
  byClass(firstPage, "hud-list-more hud-list-more-center")[0].props.onClick();
  const popupOf = (tree) => byClass(tree, "hud-modal-body hud-plugin-popup-body")[0];
  assert.deepEqual(names(popupOf(world.render(paged))), expected);

  const cleared = rows.map((row) => ({ ...row, abnormal: false, pendingVersion: null, prereleaseVersion: null }));
  assert.deepEqual(names(popupOf(world.render({ ...paged, plugins: cleared }))), rows.map((row) => row.name));
});

test("插件模块：有待更新插件时标题计数标签恒高亮，无待更新时保持灰色", () => {
  const world = makeWorld();
  const withPending = world.render(baseProps(world, [selfRow, otherRow]));
  assert.equal(nodes(withPending).find((node) => node.type === "ModuleHead").props.countPending, true,
    "有待更新插件时不需要设置项即高亮");
  const withoutPending = world.render(baseProps(world, [selfRow, { ...otherRow, pendingVersion: null }]));
  assert.equal(nodes(withoutPending).find((node) => node.type === "ModuleHead").props.countPending, false,
    "没有待更新时保持灰色");
  const prereleaseOnly = world.render(baseProps(world, [{ ...otherRow, pendingVersion: null, prereleaseVersion: "1.3.0-rc.1" }]));
  assert.equal(nodes(prereleaseOnly).find((node) => node.type === "ModuleHead").props.countPending, true);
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
  const tree = world.render(props);
  const row = byClass(tree, "hud-plugin-row")[1];
  const button = byClass(row, "hud-ic-btn hud-plugin-update")[0];
  assert.equal(row.children.at(-2), button);
  assert.equal(button.children[0].props.name, "plugin-update");
  button.props.onClick();
  await new Promise(setImmediate);
  assert.deepEqual(manager.nativeCalls, [[otherRow.name, "1.4.0-beta.1"]]);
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
  byClass(world.render(baseProps(world, [row])), "hud-ic-btn hud-plugin-update")[0].props.onClick();
  await new Promise(setImmediate);
  assert.deepEqual(manager.nativeCalls, [[otherRow.name, "1.3.0"]]);
  manager.face.closeUpdate();

  const older = makeWorld();
  byClass(older.render(baseProps(older, [row])), "hud-ic-btn hud-plugin-update")[0].props.onClick();
  await new Promise(setImmediate);
  assert.deepEqual(older.calls.nav, []);
  assert.deepEqual(older.calls.toast, [{ message: zh.pluginsUpdateInManager, tone: "info" }]);
  assert.deepEqual(older.calls.rpc, []);
});
