// dsh-awesome-hud — v0.26.1：变更文件浮窗 / 侧栏 UI 重设计回归
// 覆盖：增删行数汇总纯函数、摘要头部（分支 / 总数 / 暂存进度轨 / 图例 / 增删合计）、
// 分组文字操作按钮、空态 / 加载 / 错误 / 非仓库态、刷新按钮与面板接线、主题样式和文案键。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { clientSource, extractConst, extractFunction, hudClient, moduleOf, nodes, settled } from "./helpers/client-harness.mjs";

const plain = (value) => (value === undefined || value === null ? value : JSON.parse(JSON.stringify(value)));

/** 渲染 GitModule 的浮窗（filesOnly）分支，返回虚拟节点树与断言辅助。 */
function renderPanel({ files, git = {}, props = {}, client: supplied, gitError = null } = {}) {
  const current = "fixture";
  const client = supplied ?? hudClient({ current, state: { current, byId: { [current]: { cwd: "/repo" } } } });
  const module = moduleOf(client.panel(), "GitModule");
  const snapshot = files === null ? null : {
    isRepo: true,
    branch: "main",
    changedCount: files.length,
    counts: {
      staged: files.filter((file) => file.staged === true).length,
      unstaged: files.filter((file) => file.unstaged === true).length,
    },
    files,
    ...git,
  };
  return module.type({ ...module.props, fold: false, filesOnly: true, gitView: "list", git: snapshot, gitError, ...props });
}

const byClass = (tree, className) => nodes(tree).filter((node) => typeof node?.props?.className === "string" && node.props.className.split(/\s+/).includes(className));
const one = (tree, className) => {
  const found = byClass(tree, className);
  assert.equal(found.length, 1, `应恰有一个 .${className}，实际 ${found.length}`);
  return found[0];
};

const SAMPLE_FILES = [
  { path: "lib/client.js", status: "M", staged: true, unstaged: true, stagedStats: { added: 42, deleted: 7 }, unstagedStats: { added: 18, deleted: 4 }, added: 60, deleted: 11 },
  { path: "README.md", status: "A", staged: true, unstaged: false, stagedStats: { added: 36, deleted: 0 }, unstagedStats: null, added: 36, deleted: 0 },
  { path: "new.test.js", status: "?", staged: false, unstaged: true, added: 28, deleted: null, untrackedCounted: true },
];

test("gitFileDiffTotals：分别累加暂存与未暂存行数，未跟踪文件按行数计新增", () => {
  const totals = vm.runInNewContext(`${extractFunction("gitFileDiffTotals")}\ngitFileDiffTotals;`);
  assert.equal(totals(null), null);
  assert.equal(totals([]), null);
  // 同一文件同时出现在暂存区与变更区时两组都计入：42+18+36+28=124，7+4=11。
  assert.deepEqual(plain(totals(SAMPLE_FILES)), { added: 124, deleted: 11 });
  // 未跟踪文件没有行数（计数不可用）或旧宿主缺少分组统计时返回 null，头部不会显示不完整合计。
  assert.equal(totals([{ path: "big.bin", status: "?", staged: false, unstaged: true, added: null, deleted: null }]), null);
  assert.equal(totals([{ path: "legacy.txt", status: "M", staged: true, unstaged: false, added: 3, deleted: 1 }]), null);
  assert.equal(totals([{ path: "broken.txt", status: "M", staged: false, unstaged: true, unstagedStats: { added: 2, deleted: null } }]), null);
  // 已暂存的空文件统计为 0 行是有效合计。
  assert.deepEqual(plain(totals([{ path: "empty.txt", status: "A", staged: true, unstaged: false, stagedStats: { added: 0, deleted: 0 } }])), { added: 0, deleted: 0 });
});

test("浮窗头部：分支、文件总数、暂存进度轨、双色图例与增删合计", () => {
  const tree = renderPanel({ files: SAMPLE_FILES });
  const root = one(tree, "hud-git-files-panel");
  assert.equal(root.props["data-state"], "changes");
  const head = one(tree, "hud-git-files-head");
  assert.ok(nodes(head).some((node) => node.props?.name === "git-branch"), "分支前带 git-branch 图标");
  assert.deepEqual(one(tree, "hud-git-files-branch-name").children, ["main"]);
  // t 在测试环境返回键名；插值结果由真实字典模板决定。
  assert.deepEqual(one(tree, "hud-git-files-total").children, ["gitFilesTotal"]);

  // 进度轨按已暂存 / 未暂存条目数分配比例：暂存 2、未暂存 2。
  const rail = one(tree, "hud-git-files-rail");
  assert.equal(rail.props["aria-hidden"], "true");
  const segments = byClass(rail, "hud-git-files-rail-seg");
  assert.deepEqual(segments.map((node) => [node.props["data-kind"], node.props.style.flexGrow]), [["staged", 2], ["changes", 2]]);

  const legends = byClass(tree, "hud-git-files-legend-item");
  assert.deepEqual(legends.map((node) => [node.props["data-kind"], node.children[0], node.children[1].children[0]]), [
    ["staged", "gitFilesStagedLabel", "2"],
    ["changes", "gitFilesUnstagedLabel", "2"],
  ]);
  const balance = one(tree, "hud-git-files-balance");
  assert.deepEqual(balance.children.map((node) => [node.props.className, node.children[0]]), [
    ["hud-diff-add", "+124"],
    ["hud-diff-del", "-11"],
  ]);
});

test("浮窗头部：统计不可用时省略增删合计，仅暂存或仅未暂存时仍展示进度轨", () => {
  const legacy = renderPanel({ files: [{ path: "legacy.txt", status: "M", staged: true, unstaged: false, added: 3, deleted: 1 }] });
  assert.equal(byClass(legacy, "hud-git-files-balance").length, 0, "缺少分组统计时不展示合计");
  const segments = byClass(one(legacy, "hud-git-files-rail"), "hud-git-files-rail-seg");
  assert.deepEqual(segments.map((node) => [node.props["data-kind"], node.props.style.flexGrow]), [["staged", 1]]);
  assert.equal(byClass(legacy, "hud-git-files-legend-item")[1].props["data-zero"], "true", "计数为 0 的图例淡化显示");

  const onlyChanges = renderPanel({ files: [{ path: "new.txt", status: "?", staged: false, unstaged: true, added: 4, deleted: null }] });
  const onlySegments = byClass(one(onlyChanges, "hud-git-files-rail"), "hud-git-files-rail-seg");
  assert.deepEqual(onlySegments.map((node) => node.props["data-kind"]), ["changes"]);
  assert.equal(byClass(onlyChanges, "hud-git-files-legend-item")[0].props["data-zero"], "true");
});

test("分组标题：浮窗与内联模块都保留 staged / changes 并使用图标加文字的批量按钮", () => {
  const tree = renderPanel({ files: SAMPLE_FILES, props: { onRefresh: () => {} } });
  const groups = byClass(tree, "hud-git-group");
  assert.deepEqual(groups.map((node) => node.children[0].children[0]), ["staged", "changes"]);
  const buttons = groups.map((node) => node.children.find((child) => child?.props?.className === "hud-git-group-btn"));
  assert.deepEqual(buttons.map((node) => node.props["aria-label"]), ["gitUnstageAllTitle", "gitStageAllTitle"]);
  assert.deepEqual(buttons.map((node) => node.children.map((child) => typeof child === "string" ? child : typeof child.type === "string" ? child.children[0] : child.props?.name)), [
    ["minus", "gitFilesUnstageAllAction"],
    ["plus", "gitFilesStageAllAction"],
  ]);
  // 浮窗中文件行与目录行仍是原来的结构，悬停操作和右键菜单继续复用。
  assert.equal(byClass(tree, "hud-git-file-row").length, 4, "同一文件可同时出现在 staged 与 changes");
  assert.equal(byClass(tree, "hud-git-file-actions").length, 4);
  // 内联模块同步新样式：同一套图标加文字按钮、暂存概览与分隔线。
  const client = hudClient({ current: "fixture", state: { current: "fixture", byId: { fixture: { cwd: "/repo" } } } });
  const module = moduleOf(client.panel(), "GitModule");
  const inline = module.type({
    ...module.props, fold: false, gitView: "list",
    git: { isRepo: true, branch: "main", changedCount: 3, counts: { staged: 2, unstaged: 2 }, files: SAMPLE_FILES },
  });
  const inlineButtons = byClass(inline, "hud-git-group-btn");
  assert.deepEqual(inlineButtons.map((node) => node.children.map((child) => typeof child === "string" ? child : typeof child.type === "string" ? child.children[0] : child.props?.name)), [
    ["minus", "gitFilesUnstageAllAction"],
    ["plus", "gitFilesStageAllAction"],
  ]);
  assert.equal(byClass(inline, "hud-git-files-panel").length, 0, "内联模块不渲染浮窗面板");
  const inlineWrap = one(inline, "hud-git-files-inline");
  assert.ok(inlineWrap.props.className.split(/\s+/).includes("hud-git-review"), "内联文件区复用审阅样式作用域");
  assert.equal(byClass(inline, "hud-git-files-overview").length, 1, "内联文件区显示暂存概览");
  assert.equal(byClass(inline, "hud-git-files-rail").length, 1);
  assert.equal(byClass(inline, "hud-git-files-legend").length, 1);
  assert.equal(byClass(inline, "hud-git-summary").length, 0, "原文件列表下方的修改 / 新增 / 删除 / 未跟踪统计行已移除");
});

test("分割线：staged 与 changes 同时存在时显示在两组之间，单组时不显示；浮窗与内联模块一致", () => {
  const both = renderPanel({ files: SAMPLE_FILES });
  const divider = one(both, "hud-git-files-divider");
  assert.equal(divider.props.role, "separator");
  assert.equal(divider.props["aria-orientation"], "horizontal");
  const flat = nodes(both);
  const groups = byClass(both, "hud-git-group");
  assert.ok(flat.indexOf(groups[0]) < flat.indexOf(divider), "分割线位于 staged 分组之后");
  assert.ok(flat.indexOf(divider) < flat.indexOf(groups[1]), "分割线位于 changes 分组之前");
  // 分割线必须在已暂存文件行之后，而不是紧贴第一组标题。
  const stagedRows = byClass(both, "hud-git-file-row").filter((node) => node.props.key?.startsWith("staged:"));
  assert.equal(stagedRows.length, 2);
  for (const row of stagedRows) assert.ok(flat.indexOf(row) < flat.indexOf(divider));

  // 只有一组时无需分割线。
  const onlyStaged = renderPanel({ files: [{ path: "README.md", status: "A", staged: true, unstaged: false, stagedStats: { added: 36, deleted: 0 } }] });
  assert.equal(byClass(onlyStaged, "hud-git-group").length, 1);
  assert.equal(byClass(onlyStaged, "hud-git-files-divider").length, 0);
  const onlyChanges = renderPanel({ files: [{ path: "new.test.js", status: "?", staged: false, unstaged: true, added: 28 }] });
  assert.equal(byClass(onlyChanges, "hud-git-group").length, 1);
  assert.equal(byClass(onlyChanges, "hud-git-files-divider").length, 0);

  // 内联 HUD 模块同步：两组同时存在时同样在两组之间显示分割线，且概览位于列表上方。
  const current = "fixture";
  const client = hudClient({ current, state: { current, byId: { [current]: { cwd: "/repo" } } } });
  const module = moduleOf(client.panel(), "GitModule");
  const inline = module.type({
    ...module.props, fold: false, gitView: "list",
    git: {
      isRepo: true, branch: "main", changedCount: 3, counts: { staged: 2, unstaged: 2 },
      files: [{ path: "a.js", status: "M", staged: true, unstaged: false, stagedStats: { added: 1, deleted: 0 } }, { path: "b.js", status: "M", staged: false, unstaged: true, unstagedStats: { added: 1, deleted: 0 } }],
    },
  });
  assert.equal(byClass(inline, "hud-git-group").length, 2);
  assert.equal(byClass(inline, "hud-git-files-divider").length, 1);
  const inlineFlat = nodes(inline);
  assert.ok(inlineFlat.indexOf(one(inline, "hud-git-files-overview")) < inlineFlat.indexOf(one(inline, "hud-git-files-divider")), "内联模块的暂存概览位于文件分组上方");
  // 只有一组或关闭内联展示时不渲染分割线/概览。
  const inlineSingle = module.type({
    ...module.props, fold: false, gitView: "list",
    git: { isRepo: true, branch: "main", changedCount: 1, counts: { staged: 1, unstaged: 0 }, files: [{ path: "README.md", status: "A", staged: true, unstaged: false, stagedStats: { added: 2, deleted: 0 } }] },
  });
  assert.equal(byClass(inlineSingle, "hud-git-files-divider").length, 0);
  assert.equal(byClass(inlineSingle, "hud-git-files-overview").length, 1, "单组仍有暂存概览");
  // 提供可用的官方内容侧栏服务，模拟「浮窗 / 侧栏展示」设置生效时内联文件区隐藏的状态。
  const hiddenClient = hudClient({
    current, state: { current, byId: { [current]: { cwd: "/repo" } } },
    extraServices: {
      sidebarRightTabs: { get: (kind) => (kind === "awesome-hud-git-files" ? {} : undefined), register: () => () => {} },
      sidebarRight: { openContent: () => {}, screen: () => ({ sessionId: current }) },
    },
  });
  const hiddenModule = moduleOf(hiddenClient.panel(), "GitModule");
  const inlineHidden = hiddenModule.type({
    ...hiddenModule.props, fold: false, gitView: "list", showFiles: false,
    git: { isRepo: true, branch: "main", changedCount: 1, counts: { staged: 0, unstaged: 1 }, files: [{ path: "b.js", status: "M", staged: false, unstaged: true, unstagedStats: { added: 1, deleted: 0 } }] },
  });
  assert.equal(byClass(inlineHidden, "hud-git-files-overview").length, 0, "文件在浮窗展示时内联不显示概览");
  assert.equal(byClass(inlineHidden, "hud-git-files-divider").length, 0);
  assert.equal(byClass(inlineHidden, "hud-git-files-inline").length, 0, "文件在浮窗展示时内联不渲染文件区");
  assert.equal(byClass(inlineHidden, "hud-git-summary").length, 0);
  // 干净工作区同样不再显示统计行或空的文件区容器。
  const inlineClean = module.type({
    ...module.props, fold: false, gitView: "list",
    git: { isRepo: true, branch: "main", changedCount: 0, counts: { staged: 0, unstaged: 0 }, files: [] },
  });
  assert.equal(byClass(inlineClean, "hud-git-files-inline").length, 0);
  assert.equal(byClass(inlineClean, "hud-git-summary").length, 0);
});

test("浮窗空态：工作区干净提示、分支插画与说明文案，刷新按钮按需出现并能触发回调", () => {
  let refreshed = 0;
  const tree = renderPanel({ files: [], props: { onRefresh: () => { refreshed += 1; } } });
  const root = one(tree, "hud-git-files-panel");
  assert.equal(root.props["data-state"], "clean");
  assert.deepEqual(one(tree, "hud-git-files-branch-name").children, ["main"]);
  assert.deepEqual(one(tree, "hud-git-files-clean").children, ["gitFilesClean"]);
  assert.equal(byClass(tree, "hud-git-files-rail").length, 0, "干净工作区不显示进度轨");
  assert.equal(byClass(tree, "hud-git-files-scroll").length, 0, "空态占满内容区");
  const state = one(tree, "hud-git-files-state");
  assert.equal(state.props["data-kind"], "clean");
  const art = one(tree, "hud-git-files-art");
  assert.equal(art.props["aria-hidden"], "true");
  assert.ok(nodes(art).some((node) => node.type?.name === "Icon" && node.props.name === "git-branch" && node.props.size === 24));
  assert.ok(nodes(art).some((node) => node.type?.name === "Icon" && node.props.name === "check" && node.props.size === 12));
  assert.deepEqual(one(tree, "hud-git-files-empty-title").children, ["gitFilesEmpty"]);
  assert.deepEqual(one(tree, "hud-git-files-empty-hint").children, ["gitFilesEmptyHint"]);
  const refresh = one(tree, "hud-git-files-refresh");
  assert.equal(refresh.props.title, "gitFilesRefresh");
  assert.equal(refresh.props["aria-label"], "gitFilesRefresh");
  refresh.props.onClick();
  assert.equal(refreshed, 1, "点击刷新按钮调用外部刷新回调");
  // 忙碌态：按钮置灰并带旋转标记。
  const busy = renderPanel({ files: [], props: { onRefresh: () => {}, refreshing: true } });
  const busyButton = one(busy, "hud-git-files-refresh");
  assert.equal(busyButton.props.disabled, true);
  assert.equal(busyButton.props["data-busy"], "true");
  // 没有注入回调时不渲染刷新按钮（内联/测试直出时保持只读）。
  const plainTree = renderPanel({ files: [] });
  assert.equal(byClass(plainTree, "hud-git-files-refresh").length, 0);
});

test("浮窗状态：加载、错误、非仓库与游离 HEAD 均有专用呈现", () => {
  const loading = renderPanel({ files: null });
  assert.equal(one(loading, "hud-git-files-panel").props["data-state"], "loading");
  assert.equal(one(loading, "hud-git-files-state").props.role, "status");
  assert.equal(byClass(loading, "hud-git-files-spinner").length, 1);
  assert.deepEqual(byClass(loading, "hud-git-files-state-text").map((node) => node.children[0]), ["gitLoading"]);
  assert.equal(byClass(loading, "hud-git-files-head").length, 0, "加载中没有摘要头部");
  assert.equal(byClass(loading, "hud-git-files-refresh").length, 0);

  const error = renderPanel({ files: null, gitError: { message: "spawn git ENOENT" } });
  assert.equal(one(error, "hud-git-files-panel").props["data-state"], "error");
  assert.equal(one(error, "hud-git-files-state").props.role, "alert");
  assert.equal(byClass(error, "hud-git-files-art")[0].props["data-tone"], "danger");
  assert.deepEqual(one(error, "hud-git-files-empty-title").children, ["gitErrorTitle"]);
  assert.ok(one(error, "hud-git-files-error-detail").children.length >= 1);
  const retry = one(error, "hud-git-files-retry");
  assert.deepEqual(retry.children.filter((child) => typeof child === "string"), ["gitRetry"]);
  assert.equal(typeof retry.props.onClick, "function");

  const noRepo = renderPanel({ files: [], props: { git: { isRepo: false } } });
  assert.equal(one(noRepo, "hud-git-files-panel").props["data-state"], "no-repo");
  assert.deepEqual(one(noRepo, "hud-git-files-empty-title").children, ["gitNoRepo"]);

  const detached = renderPanel({ files: SAMPLE_FILES, git: { branch: null } });
  assert.deepEqual(one(detached, "hud-git-files-branch-name").children, ["gitFilesDetached"]);
  assert.equal(one(detached, "hud-git-files-panel").props["data-state"], "changes");
});

test("面板接线：刷新按钮复用内容页的单飞轮询，点击后再次请求 git 快照", async () => {
  const current = "fixture";
  const definitions = new Map();
  const snapshot = {
    isRepo: true, branch: "main", changedCount: 1, counts: { staged: 0, unstaged: 1 },
    files: [{ path: "edited.txt", status: "M", staged: false, unstaged: true, unstagedStats: { added: 1, deleted: 0 }, added: 1, deleted: 0 }],
  };
  const client = hudClient({
    current,
    state: { current, byId: { [current]: { cwd: "/repo" } } },
    effectFilter: (label) => /styles|dictionaries|awesome-hud-git-files tab/.test(label),
    respond: () => ({ ok: true, ...snapshot }),
    extraServices: {
      sidebarRightTabs: {
        register: (definition) => { definitions.set(definition.kind, definition); return () => definitions.delete(definition.kind); },
        get: (kind) => definitions.get(kind),
      },
      sidebarRight: { screen: () => ({ sessionId: current }), openContent: () => {} },
    },
  });
  const slot = client.slotEntries.find(({ meta }) => meta.name === "sidebar.right.pane.tab" && definitions.has(meta.key));
  assert.ok(slot, "应注册变更文件内容槽位");
  const signal = new AbortController().signal;
  const params = { sessionId: current, localChangesSessionId: current, cwd: "/repo", gitView: "list", sendSessionId: current };
  const content = slot.Component({ useTabInfo: () => ({ tab: { visible: true, signal, navigation: { params } } }) });
  const render = client.mount(content);
  const effectStart = client.effects.length;
  const first = render();
  const cleanup = client.effects.slice(effectStart).map((effect) => effect());
  await settled();
  const initial = client.calls.filter((call) => call.url.endsWith("/git")).length;
  assert.equal(initial, 1, "打开面板时先拉取一次快照");
  const floated = render();
  const button = one(floated.type(floated.props), "hud-git-files-refresh");
  assert.equal(button.props.disabled, false);
  // 桩环境的 useRef 不跨渲染保持同一对象，这里调用首帧 GitModule 拿到的刷新回调
  //（它与真实 React 中按钮点击调用的都是同一个单飞轮询函数）。
  assert.equal(typeof first.props.onRefresh, "function");
  first.props.onRefresh();
  await settled();
  await settled();
  assert.equal(client.calls.filter((call) => call.url.endsWith("/git")).length, initial + 1, "点击刷新应再次请求 git 快照");
  cleanup.forEach((dispose) => dispose?.());
});

test("样式与文案：面板专用样式使用宿主主题变量、支持停靠底色、减少动效与中英成对词典", () => {
  const client = hudClient({ current: "fixture", state: { current: "fixture", byId: { fixture: { cwd: "/repo" } } } });
  const css = client.styles.join("\n");
  const ruleBody = (selector) => {
    const start = css.indexOf(`${selector}{`);
    assert.ok(start >= 0, `缺少样式 ${selector}`);
    const end = css.indexOf("}", start);
    return css.slice(start + selector.length + 1, end);
  };
  const panel = ruleBody(".hud-git-files-panel");
  assert.match(panel, /--hud-git-panel-bg:var\(--dsw-alias-bg-layer-2,var\(--dsw-alias-bg-layer-1\)\)/);
  assert.match(css, /\[data-dockkit-host="dock"\] \.hud-git-files-panel\{--hud-git-panel-bg:var\(--dsw-alias-bg-base\)\}/);
  assert.match(ruleBody(".hud-git-files-head"), /flex:none/);
  assert.match(ruleBody(".hud-git-files-head"), /border-bottom:\.5px solid var\(--dsw-alias-border-l3\)/);
  assert.match(ruleBody(".hud-git-files-rail"), /height:4px/);
  assert.match(ruleBody(".hud-git-files-rail-seg[data-kind=staged]"), /background:var\(--dsw-alias-state-business-primary\)/);
  assert.match(ruleBody(".hud-git-files-empty-hint"), /white-space:pre-line/);
  assert.match(ruleBody(".hud-git-review .hud-git-files-divider"), /height:1px/);
  assert.match(ruleBody(".hud-git-review .hud-git-files-divider"), /background:var\(--dsw-alias-border-l3\)/);
  assert.match(ruleBody(".hud-git-review .hud-git-files-divider + .hud-git-group"), /padding-top:8px/);
  assert.match(ruleBody(".hud-git-files-inline"), /min-width:0/);
  assert.match(ruleBody(".hud-git-review"), /--hud-git-row-hover:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 6%,var\(--hud-git-panel-bg\)\)/);
  assert.match(ruleBody(".hud-git-files-inline"), /--hud-git-panel-bg:var\(--hud-surface-bg\)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.hud-git-files-refresh\[data-busy=true\] \.hud-icon,\.hud-git-files-spinner\{animation:none\}\}/);
  assert.match(css, /\.hud-git-review \.hud-git-file-actions,[^{]*\{[^}]*background:linear-gradient\(90deg,transparent 0,var\(--hud-git-row-hover\) 22px\)/);
  // 新面板样式中不应写死浅色 / 深色表面色。
  assert.doesNotMatch(panel + ruleBody(".hud-git-files-head") + ruleBody(".hud-git-files-art-badge"), /#[0-9a-f]{3,8}\b/i);

  const { zh, en } = client.dictionaries[0];
  const keys = [
    "gitFilesEmptyHint", "gitFilesTotal", "gitFilesStagedLabel", "gitFilesUnstagedLabel", "gitFilesClean",
    "gitFilesDetached", "gitFilesRefresh", "gitFilesStageAllAction", "gitFilesUnstageAllAction",
    "changelog0261GitFilesStates", "changelog0270DialogsUi", "changelog0270ModulesUi", "changelog0270SubagentsName",
  ];
  for (const key of keys) {
    assert.equal(typeof zh[key], "string", `中文缺少 ${key}`);
    assert.equal(typeof en[key], "string", `英文缺少 ${key}`);
    assert.notEqual(zh[key], "", key);
    assert.notEqual(en[key], "", key);
  }
  assert.match(zh.gitFilesTotal, /\{count\}/);
  assert.match(en.gitFilesTotal, /\{count\}/);
  assert.equal(zh.gitFilesEmptyHint.split("\n").length, 2, "空态说明分两行显示");
  assert.equal(en.gitFilesEmptyHint.split("\n").length, 2);
  assert.equal(typeof zh.guideGitShowFiles, "string");
  assert.match(zh.guideGitShowFiles, /暂存进度/);
  assert.match(en.guideGitShowFiles, /staging progress/);
  assert.equal(zh.gitSummary, undefined, "已移除的 Git 统计行词典键不再保留");
  assert.equal(en.gitSummary, undefined);

  // 更新日志：检查收录该界面调整的版本及其分类顺序。
  const entries = vm.runInNewContext(`${extractConst("CHANGELOG_ENTRIES")}\nCHANGELOG_ENTRIES;`);
  assert.equal(entries.length, 20, "更新日志最多保留最新 20 个版本");
  const release = entries.find((entry) => entry.version === "v0.27.0");
  assert.deepEqual(plain(release.groups.map((group) => [group.title, group.items])), [
    ["changelogGroupFeature", ["changelog0270NoteDeletedImageRef", "changelog0270NoteFindReplace", "changelog0270DialogTabs", "changelog0270ContextActivity"]],
    ["changelogGroupExperience", ["changelog0261GitFilesStates", "changelog0270CommitAiHint", "changelog0270OfficialBackReturn", "changelog0270PluginUpdateReturn", "changelog0270OutputsPath"]],
    ["changelogGroupUi", ["changelog0270DialogsUi", "changelog0270ModulesUi", "changelog0270SubagentsName"]],
    ["changelogGroupFix", ["changelog0270CommitRefresh", "changelog0270GraphCopyMessage", "changelog0270ContextBreakdownImages", "changelog0270ContextCompactBar", "changelog0270GitSafety", "changelog0270GitCompatibility", "changelog0270DesktopFileSafety", "changelog0270ContextActivityFix", "changelog0270HudFlicker"]],
    ["changelogGroupOther", ["changelog0270Maintenance"]],
  ]);
  const ui = release.groups.find((group) => group.title === "changelogGroupUi");
  assert.deepEqual(Array.from(ui.items, (key) => zh[key]), [
    "调整了hud面板各弹窗、浮窗页面的UI。",
    "调整了Git模块、便笺模块、待办模块、计划清单模块的UI。",
    "「子代理任务」默认改名为「子智能体」模块。",
  ]);
});

test("HUD 设置下拉按钮：浅色主题填充色改为 #eeeeef，悬停与展开为中性加深色，深色主题不受影响", () => {
  // 只改浅色 HUD 设置弹窗里的 .hud-select-trigger（浮窗展示 / 计划清单 / 便笺 / 用量折叠展示）。
  assert.match(clientSource, /body:not\(\[data-ds-dark-theme\]\) \.hud-settings-modal \.hud-select-trigger\{background:#eeeeef\}/);
  assert.match(clientSource, /body:not\(\[data-ds-dark-theme\]\) \.hud-settings-modal \.hud-select-trigger:is\(:hover,\[aria-expanded=true\]\)\{background:#e3e3e5\}/);
  assert.doesNotMatch(clientSource, /body:not\(\[data-ds-dark-theme\]\) \.hud-settings-modal \.hud-select-trigger\{background:var\(--dsw-static-neutral-bluish-100/);
  assert.doesNotMatch(clientSource, /body:not\(\[data-ds-dark-theme\]\) \.hud-settings-modal \.hud-select-trigger:is\([^)]*\)\{background:var\(--dsw-static-neutral-bluish-200/);
  // 通用规则仍以主题 token 为深色主题提供底色；新的浅色规则有 body:not(...) 限定，不会覆盖深色。
  assert.match(clientSource, /\.hud-select-trigger\{[^}]*background:var\(--dsw-alias-bg-module-platform,var\(--hud-surface-bg\)\)/);
  // 便笺「清空」动作菜单用 hud-settings-btn，不是本次调整的下拉按钮。
  assert.match(clientSource, /className: actionMenu \? "hud-settings-btn" : "hud-select-trigger"/);
  // 打开菜单（aria-expanded=true）时箭头旋转 180° 成为向上的收起图标；收起/选择后属性复位，箭头自动转回。
  assert.match(clientSource, /\.hud-select-trigger \.hud-select-chevron\{transition:transform \.16s var\(--ds-ease-in-out,ease\)\}/);
  assert.match(clientSource, /\.hud-select-trigger\[aria-expanded=true\] \.hud-select-chevron\{transform:rotate\(180deg\)\}/);
  assert.match(clientSource, /@media\(prefers-reduced-motion:reduce\)\{\.hud-select-trigger,\.hud-select-trigger \.hud-select-chevron\{transition:none\}\}/);
});
