// dsh-awesome-hud — v0.21.1：git 模块布局
//  1) graph / commit / revert 三按钮三等分、共同铺满模块内容宽（与便笺按钮行对齐）
//  2) 分支按钮固定宽度（88px），超长分支名省略号截断，不再随分支名伸缩
//  3) 标题栏的初始化仓库按钮与动作区互不影响
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { clientSource as source, extractFunction, hudClient, moduleOf, nodes, settled } from "./helpers/client-harness.mjs";

test("本地变更：动作区之后复用环境模块的会话组件、样式和操作", () => {
  const resolveRow = vm.runInNewContext([
    extractFunction("officialSessionRowScope"), extractFunction("readOfficialLocalChanges"),
    "readOfficialLocalChanges;",
  ].join("\n"));
  const panel = { getSnapshot: () => ({ count: 2 }), subscribe: () => () => {} };
  const LocalChangesRow = () => null;
  const viewLocalChanges = () => {};
  const createChangeRequest = () => {};
  const refreshIfStale = () => {};
  const entries = [
    {
      options: { id: "forge.local" },
      component: LocalChangesRow,
      locale: "forge",
      inject: (id) => {
        assert.equal(id, "s1");
        return { hooks: { panel }, viewLocalChanges, createChangeRequest };
      },
    },
    { options: { id: "forge.checkout" }, inject: (id) => {
      assert.equal(id, "s1");
      return { refreshIfStale };
    } },
  ];
  const translate = (key) => key;
  const locale = { bind: (ns) => {
    assert.equal(ns, "forge");
    return translate;
  } };
  const doc = { styleSheets: [
    { get cssRules() { throw new Error("Cross-origin stylesheet"); } },
    { cssRules: [{ selectorText: "._host_panel :where([data-session-panel-row]), ._host_fold" }] },
  ] };
  const row = resolveRow(entries, "s1", locale, doc);
  assert.equal(row.Component, LocalChangesRow);
  assert.equal(row.styleScope, "_host_panel");
  assert.equal(row.panel, panel);
  assert.equal(row.viewLocalChanges, viewLocalChanges);
  assert.equal(row.createChangeRequest, createChangeRequest);
  assert.equal(row.refresh, refreshIfStale);
  assert.equal(row.t, translate);
  assert.equal(resolveRow([], "s1", locale, doc), null);
  const git = extractFunction("GitModule");
  const actionsAt = git.indexOf('className: "hud-git-actions"');
  assert.ok(actionsAt >= 0 && git.indexOf("react.createElement(OfficialLocalChanges") > actionsAt);
});

test("Git graph、commit 和 revert 弹窗挂到面板外的 body 层", async () => {
  const current = "fixture";
  const portals = [];
  const snapshot = {
    isRepo: true, branch: "main",
    files: [{ path: "edited.txt", status: "M", unstaged: true }],
  };
  const client = hudClient({
    current,
    state: { current, byId: { [current]: { cwd: "/repo" } } },
    respond: method => method === "git/graph" ? { ok: true, commits: [] } : { ok: true, ...snapshot },
    reactDomOverrides: {
      createPortal: (node, target) => {
        portals.push({ node, target });
        return { type: "portal", props: {}, children: [] };
      },
    },
  });
  const git = moduleOf(client.panel(), "GitModule");
  const render = client.mount({ ...git, props: { ...git.props, fold: false, git: snapshot } });
  const dialogOf = tree => nodes(tree).find(node => node.props?.role === "dialog");
  for (const [triggerLabel, dialogLabel] of [
    ["gitGraph", "gitGraph"],
    ["gitCommitTitle", "gitCommitTitle"],
    ["gitRevertAllTitle", "gitRevertAllTitle"],
  ]) {
    const trigger = nodes(render()).find(node => node.type === "button" && node.props.title === triggerLabel);
    assert.equal(trigger?.props.disabled, triggerLabel === "gitRevertAllTitle" ? false : undefined);
    await trigger.props.onClick();
    const tree = render();
    assert.equal(dialogOf(tree), undefined, "弹窗不嵌套在 HUD 面板节点下");
    const portal = portals.at(-1);
    assert.ok(portal?.target);
    const dialog = dialogOf(portal.node);
    assert.equal(dialog?.props["aria-label"], dialogLabel);
    const close = nodes(dialog).find(node => node.props?.className === "hud-modal-close");
    close.props.onClick();
    portals.length = 0;
    render();
    assert.equal(portals.length, 0);
  }
  assert.match(extractFunction("GitModule"), /createPortal\(\s*react\.createElement\(react\.Fragment, null, modal, confirmModal, commitModal, mergeBranchModal, mergeConflictModal\), document\.body\)/);
});

test("Git 查看变更文件使用官方浮窗或侧栏，保留暂存和变更分组及列表或文件树", async () => {
  const current = "fixture";
  const IconRightUpOutlineRegular = () => null;
  const definitions = new Map();
  const opens = [];
  let mountedSession = current;
  const snapshot = {
    isRepo: true,
    branch: "main",
    files: [
      { path: "lib/staged.txt", status: "M", staged: true },
      { path: "lib/edited.txt", status: "M", unstaged: true },
    ],
  };
  const client = hudClient({
    current,
    state: { current, byId: { [current]: { cwd: "/repo" } } },
    primitives: { IconRightUpOutlineRegular },
    effectFilter: (label) => /styles|dictionaries|awesome-hud-git-files tab/.test(label),
    respond: () => ({ ok: true, ...snapshot }),
    extraServices: {
      sidebarRightTabs: {
        register: (definition) => {
          definitions.set(definition.kind, definition);
          return () => definitions.delete(definition.kind);
        },
        get: (kind) => definitions.get(kind),
      },
      sidebarRight: {
        screen: () => ({ sessionId: mountedSession }),
        openContent: (kind, params, options) => opens.push({ kind, params, options }),
      },
    },
  });
  const git = moduleOf(client.panel(), "GitModule");
  const slot = client.slotEntries.find(({ meta }) => meta.name === "sidebar.right.pane.tab" && definitions.has(meta.key));
  assert.ok(slot, "注册到 DSH 官方的右侧栏及浮窗内容槽位");
  assert.equal(definitions.get(slot.meta.key).title(), "gitFilesPanelTitle");

  const groupLabels = (tree) => nodes(tree)
    .filter(node => node.props?.className === "hud-git-group")
    .map(node => node.children[0].children[0]);
  for (const [gitView, destination] of [["list", undefined], ["tree", "sidebar"], ["tree", "float"]]) {
    const props = { ...git.props, fold: false, gitView, destination, git: snapshot, localChangesSessionId: current, showLocalChanges: true };
    const inline = git.type(props);
    assert.deepEqual(groupLabels(inline), ["staged", "changes"]);
    assert.equal(moduleOf(inline, "GitFilesPanelTrigger"), undefined);

    const tree = git.type({ ...props, showFiles: false });
    assert.deepEqual(groupLabels(tree), []);
    const body = nodes(tree).find(node => node.props?.className === "hud-module-body");
    const localIndex = body.children.findIndex(node => node?.type?.name === "OfficialLocalChanges");
    assert.ok(localIndex >= 0);
    const trigger = body.children[localIndex + 1];
    assert.equal(trigger.type.name, "GitFilesPanelTrigger");
    const row = trigger.type(trigger.props);
    const button = nodes(row).find(node => node.type === "button");
    assert.ok(nodes(button).some(node => node.children.includes("gitFilesOpenPanel")));
    assert.ok(nodes(button).some(node => node.props?.name === "git-adjustment"));
    assert.ok(nodes(row).some(node => node.type === IconRightUpOutlineRegular));
    mountedSession = "other-session";
    const expectedCalls = opens.length;
    button.props.onClick();
    assert.equal(opens.length, expectedCalls, "切页时不能把变更文件打开到另一会话");
    mountedSession = current;
    button.props.onClick();
    const { kind, params, options } = opens.at(-1);
    assert.equal(kind, slot.meta.key);
    assert.equal(options.destination, destination ?? "float");
    assert.equal(options.key, opens[0].options.key, "两种展示位置为同一会话保留同一个标签键");
    assert.equal(params.sessionId, props.sessionId);
    assert.equal(params.gitView, gitView);
    assert.equal(moduleOf(tree, "HudListDialog"), undefined);

    const signal = new AbortController().signal;
    const content = slot.Component({ useTabInfo: () => ({ tab: { visible: true, signal, navigation: { params } } }) });
    const render = client.mount(content);
    const effectStart = client.effects.length;
    assert.equal(render().props.git, null);
    const cleanup = client.effects.slice(effectStart).map(effect => effect());
    await settled();
    const floated = render();
    const floatBody = floated.type(floated.props);
    assert.deepEqual(groupLabels(floatBody), ["staged", "changes"]);
    assert.equal(nodes(floatBody).filter(node => node.props?.className === "hud-git-dir-row").length, gitView === "tree" ? 2 : 0);
    assert.equal(nodes(floatBody).some(node => node.props?.role === "dialog"), false);
    assert.equal(nodes(floatBody).some(node => node.props?.className === "hud-git-actions"), false);
    assert.equal(client.intervals.size, 1);
    cleanup.forEach(dispose => dispose?.());
    assert.equal(client.intervals.size, 0, "关闭或切走浮窗时停止独立轮询");
  }
});

test("官方浮窗不可用时继续在 Git 模块直接展示文件，浮窗中的干净仓库显示空态", () => {
  const current = "fixture";
  const client = hudClient({ current, state: { current, byId: { [current]: { cwd: "/repo" } } } });
  const git = moduleOf(client.panel(), "GitModule");
  const preferredFloat = { ...git.props, fold: false, showFiles: false };
  const tree = git.type({
    ...preferredFloat,
    git: { isRepo: true, branch: "main", files: [{ path: "edited.txt", status: "M", unstaged: true }] },
  });
  assert.equal(moduleOf(tree, "GitFilesPanelTrigger"), undefined);
  assert.ok(nodes(tree).some(node => node.props?.className === "hud-git-file-row"));

  const float = git.type({
    ...preferredFloat, filesOnly: true, git: { isRepo: true, branch: "main", files: [] },
  });
  assert.ok(nodes(float).some(node => node.children?.includes("gitFilesEmpty")));
});

/** 取指定选择器的 CSS 规则体（源码里样式是压缩成一行写的）。 */
function ruleBody(selector) {
  const start = source.indexOf(`${selector}{`);
  assert.ok(start > 0, `样式缺少 ${selector}`);
  const end = source.indexOf("}", start);
  return source.slice(start + selector.length + 1, end);
}

test("Git 文件浮窗采用摘要头部与独立滚动区，文件行和目录行保持完整高度", () => {
  // v0.26.1：面板根节点改为纵向弹性布局（头部固定、列表区滚动），列表行仍不得被压缩。
  const panel = ruleBody(".hud-git-files-panel");
  assert.match(panel, /overflow:hidden/);
  assert.match(panel, /display:flex/);
  assert.match(panel, /flex-direction:column/);
  assert.match(ruleBody(".hud-git-files-scroll"), /overflow:auto/);
  assert.match(ruleBody(".hud-git-files-scroll > :is(.hud-git-file-row,.hud-git-dir-row)"), /flex-shrink:0/);
});

test("动作区：三等分铺满模块宽度，按钮内容居中且可收缩", () => {
  const actions = ruleBody(".hud-git-actions");
  assert.match(actions, /width:100%/);
  assert.match(actions, /box-sizing:border-box/);
  assert.match(actions, /display:flex/);
  assert.match(actions, /gap:6px/);
  // 面板内容宽 272px - 两个 6px 间距 = 260 / 3 ≈ 86.7px，与便笺「清空 / 从聊天导入 / 添加至聊天」的观感一致
  const button = ruleBody(".hud-git-actions .hud-btn-small");
  assert.match(button, /flex:1 1 0/);
  assert.match(button, /min-width:0/);
  assert.match(button, /justify-content:center/);
  // 动作区里的按钮拉满行高（标题栏按钮仍保持原来的 flex-start）
  assert.match(ruleBody(".hud-git-actions .hud-git-btn"), /align-self:stretch/);
  assert.match(ruleBody(".hud-git-btn"), /align-self:flex-start/);
});

test("折叠标题与分支行：优先保留目录类型，分支名省略，旧分支按钮移除", () => {
  const branch = ruleBody(".hud-git-head-branch,.hud-git-branch-row-name");
  assert.match(branch, /flex:1 1 0/);
  assert.match(branch, /min-width:0/);
  assert.match(branch, /overflow:hidden/);
  assert.match(branch, /text-overflow:ellipsis/);
  assert.match(branch, /white-space:nowrap/);
  const kind = ruleBody(".hud-git-head-kind,.hud-git-branch-row-kind");
  assert.match(kind, /flex:0 0 auto/);
  assert.match(kind, /white-space:nowrap/);
  assert.doesNotMatch(kind, /text-overflow:ellipsis/, "目录类型优先级高于分支名，不做省略截断");
  assert.match(source, /className: "hud-git-branch-row",/);
  assert.match(source, /className: "hud-git-branch-row-name"/);
  assert.match(source, /className: "hud-git-branch-row-kind"/);
  const branchRow = ruleBody(".hud-git-branch-row");
  assert.match(branchRow, /margin:2px 0/);
  assert.match(branchRow, /gap:8px/);
  assert.match(branchRow, /min-height:28px/);
  assert.match(branchRow, /padding:0 6px/);
  assert.match(source, /react\.createElement\(Icon, \{ name: "git-branch", size: 16 \}\),/);
  assert.doesNotMatch(source, /className: "hud-btn-small hud-git-btn hud-branch-switch",/);
});

test("按钮文案不会换行：短标签在三分之一宽度内单行显示", () => {
  const button = ruleBody(".hud-git-actions .hud-btn-small");
  assert.match(button, /white-space:nowrap/);
  // 三个按钮的文案都很短（git 图谱 / 提交 / 丢弃变更），英文环境同样单行
  assert.match(source, /t\("gitGraph"\)\),/);
  assert.match(source, /\}, react\.createElement\(Icon, \{ name: "commit" \}\), t\("gitCommitTitle"\)\),/);
  assert.match(source, /\}, react\.createElement\(Icon, \{ name: "revert", size: 13 \}\), t\("gitRevertOption"\)\)\)/);
});

test("本地变更：默认隐藏，开启后才渲染；官方插件可用性按 forge.local 槽位注册判断", () => {
  const current = "fixture";
  const client = hudClient({ current, state: { current, byId: { [current]: { cwd: "/repo" } } } });
  const git = moduleOf(client.panel(), "GitModule");
  assert.equal(git.props.showLocalChanges, false, "默认隐藏（未从设置拿到开启值时传 false）");
  const base = { ...git.props, fold: false, showFiles: false, git: { isRepo: true, branch: "main", files: [] } };
  assert.equal(moduleOf(git.type({ ...base, showLocalChanges: undefined }), "OfficialLocalChanges"), undefined, "未传开关时隐藏");
  assert.equal(moduleOf(git.type({ ...base, showLocalChanges: false }), "OfficialLocalChanges"), undefined, "关闭时隐藏");
  assert.ok(moduleOf(git.type({ ...base, showLocalChanges: true }), "OfficialLocalChanges"), "开启后渲染官方本地变更入口");

  const available = vm.runInNewContext([
    'const SESSION_ENVIRONMENT_ROWS = "conversation.session.panel.environment.row";',
    extractFunction("readSessionEnvironmentRows"),
    extractFunction("officialLocalChangesAvailable"),
    "officialLocalChangesAvailable;",
  ].join("\n"));
  const slotsOf = (rows) => ({ entriesOfSlot: () => rows });
  assert.equal(available(slotsOf([])), false, "无注册行时不可用");
  assert.equal(available(slotsOf([{ options: { id: "forge.local" }, component: () => null }])), false, "缺少 inject 不可用");
  assert.equal(available(slotsOf([{ options: { id: "forge.local" }, inject: () => ({}) }])), false, "缺少组件不可用");
  assert.equal(available(slotsOf([{ options: { id: "forge.local" }, component: () => null, inject: () => ({}) }])), true, "官方插件启用后可用");
  assert.equal(available(undefined), false, "槽位服务缺失时安全回退为不可用");
});
