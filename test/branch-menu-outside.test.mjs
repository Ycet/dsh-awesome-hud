// dsh-awesome-hud — v0.28.1：Git 分支菜单外置贴边、限高滚动与分支行更多菜单回归。
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const settle = () => new Promise((resolve) => setImmediate(resolve));
const textOf = (node) => (typeof node === "string" ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(""));
/** 展开 HudMenu 函数组件，返回真实菜单节点（测试运行时不自动渲染子组件）。 */
const openMoreMenu = (render) => {
  const hudMenu = nodes(render()).find((node) => node?.type?.name === "HudMenu");
  if (!hudMenu) return null;
  const tree = hudMenu.type(hudMenu.props);
  const menu = nodes(tree).find((node) => node?.props?.className === "hud-git-menu hud-context-menu");
  return menu ? { hudMenu, menu } : null;
};

const gitSnapshot = {
  isRepo: true,
  branch: "main",
  head: "abcdef1234567890abcdef1234567890abcdef12",
  root: "/work/repo",
  prefix: "",
  changedCount: 0,
  counts: { staged: 0, unstaged: 0 },
  files: [],
};

function makeClient(extra = {}) {
  const branchBody = {
    branches: ["main", "dev", "feature", "release", "hotfix"],
    current: "main",
    worktrees: [{ path: "/work/repo", name: "repo", branch: "main", main: true, current: true }],
  };
  return hudClient({
    current: "sess",
    state: { current: "sess", byId: { sess: { cwd: "/work/repo", updatedAt: 2, displayTitle: "Session" } } },
    workspaces: [{ workspaceId: "w1", path: "/work/repo", title: "repo", updatedAt: 2, sessionIds: ["sess"] }],
    language: "zh",
    globals: { innerWidth: 1280, innerHeight: 800 },
    respond: async (request) => {
      if (request.url.endsWith("/git/branches")) return { ok: true, ...branchBody };
      if (request.url.endsWith("/git/merge-options")) return { ok: true, current: { branch: "main", isMain: true, dirty: false }, sourceAvailable: true, targets: [], main: { path: "/work/repo", branch: "main", available: false, reason: "main-current" } };
      return { ok: true, branches: [], servers: [], total: 0, enabled: 0, isRepo: true };
    },
    ...extra,
  });
}

function mountGit(client, git = gitSnapshot, fold = false, extra = {}) {
  const element = moduleOf(client.panel(), "GitModule");
  const render = client.mount({ ...element, props: { ...element.props, ...extra, git, fold, onGit() {} } });
  return { render, element };
}

const panelRect = { left: 900, right: 1200, top: 80, bottom: 700 };
const outsideAnchor = {
  closest: () => ({ getBoundingClientRect: () => panelRect }),
  getBoundingClientRect: () => ({ left: 916, right: 1184, top: 140, bottom: 170 }),
};

test("分支菜单贴 HUD 面板外侧展示，经 body portal，限高且列表独立滚动", async () => {
  const portals = [];
  const client = makeClient({
    reactDomOverrides: { createPortal: (node, target) => { portals.push(target); return node; } },
  });
  const { render } = mountGit(client);
  let tree = render();
  const row = nodes(tree).find((node) => node?.type === "button" && node?.props?.className === "hud-git-branch-row");
  row.props.onClick({ stopPropagation() {}, currentTarget: outsideAnchor });
  await settle(); await settle(); await settle();
  tree = render();
  const menu = nodes(tree).find((node) => node?.props?.className === "hud-branch-menu");
  assert.ok(menu, "点击分支行后打开分支菜单");
  assert.ok(portals.length > 0, "分支菜单通过 createPortal 挂到 document.body 外侧");
  const style = menu.props.style;
  assert.equal(style.position, "fixed");
  assert.equal(style.left, undefined, "面板在右侧时向左外展，不设置 left");
  assert.equal(style.right, 390, "贴近面板左外沿并留 10px 间距");
  assert.equal(style.top, 140, "与触发分支行顶部对齐");
  assert.equal(style.width, 260, "外侧菜单与悬停卡片同宽");
  assert.equal(style.maxWidth, 260);
  assert.ok(style.maxHeight <= 320, "菜单高度受限");
  assert.equal(style.visibility, "visible", "外侧定位同步完成，无需等待");
  assert.equal(menu.props.role, "menu");
  assert.match(menu.props.className, /hud-branch-menu/);
  const classes = menu.children.map((node) => node?.props?.className);
  assert.equal(classes[0], "hud-branch-add", "添加分支固定在最顶部");
  assert.equal(classes[2], "hud-branch-scroll", "分支列表位于独立滚动区");
  const scroll = menu.children[2];
  assert.equal(nodes(scroll).some((node) => node?.props?.className === "hud-branch-add"), false, "滚动区不含顶部添加分支");
  assert.equal(nodes(scroll).some((node) => node?.props?.className === "hud-branch-merge-main"), false, "滚动区不含底部合并入口");
});

test("工作树分支菜单：底部合并入口不随列表滚动", async () => {
  const worktreeClient = makeClient({
    respond: async (request) => {
      if (request.url.endsWith("/git/branches")) {
        return { ok: true, branches: ["main", "wt-dev"], current: "wt-dev", worktrees: [
          { path: "/work/repo", name: "repo", branch: "main", main: true, current: false },
          { path: "/work/repo/.agents/worktrees/wt", name: "wt", branch: "wt-dev", main: false, current: true },
        ] };
      }
      if (request.url.endsWith("/git/merge-options")) {
        return { ok: true, current: { branch: "wt-dev", isMain: false, dirty: false }, sourceAvailable: true, targets: [{ name: "main", available: true, worktree: { path: "/work/repo", name: "repo", main: true } }], main: { path: "/work/repo", branch: "main", available: true, reason: null } };
      }
      return { ok: true };
    },
  });
  const { render } = mountGit(worktreeClient, { ...gitSnapshot, branch: "wt-dev", root: "/work/repo/.agents/worktrees/wt" });
  let tree = render();
  const row = nodes(tree).find((node) => node?.type === "button" && node?.props?.className === "hud-git-branch-row");
  row.props.onClick({ stopPropagation() {}, currentTarget: outsideAnchor });
  await settle(); await settle(); await settle();
  tree = render();
  const menu = nodes(tree).find((node) => node?.props?.className === "hud-branch-menu");
  assert.ok(menu);
  const scroll = nodes(menu).find((node) => node?.props?.className === "hud-branch-scroll");
  const footer = nodes(menu).find((node) => node?.props?.className?.includes?.("hud-branch-merge-main"));
  assert.ok(scroll);
  assert.ok(footer, "工作树分支菜单保留底部合并入口");
  assert.equal(nodes(scroll).some((node) => node === footer), false, "合并入口位于滚动区之外");
  const last = menu.children.at(-1);
  assert.ok(last?.props?.className?.includes?.("hud-branch-merge-main") || nodes(last).includes(footer), "合并入口作为菜单底部固定区");
  const css = worktreeClient.styles.join("");
  assert.match(css, /\.hud-branch-menu\{[^}]*overflow:hidden[^}]*display:flex;flex-direction:column/);
  assert.match(css, /\.hud-branch-add\{flex:none/);
  assert.match(css, /\.hud-branch-scroll\{[^}]*overflow-y:auto[^}]*min-height:0;flex:1 1 auto/);
  assert.match(css, /\.hud-branch-menu \.hud-branch-merge-main\{flex:none\}/);
});

test("面板外侧空间不足时回退到分支行下方浮层", async () => {
  const client = makeClient();
  const { render } = mountGit(client);
  let tree = render();
  const row = nodes(tree).find((node) => node?.type === "button" && node?.props?.className === "hud-git-branch-row");
  const cramped = {
    closest: () => ({ getBoundingClientRect: () => ({ left: 10, right: 300, top: 80, bottom: 700 }) }),
    getBoundingClientRect: () => ({ left: 20, top: 100, bottom: 130 }),
  };
  row.props.onClick({ stopPropagation() {}, currentTarget: cramped });
  await settle();
  tree = render();
  const menu = nodes(tree).find((node) => node?.props?.className === "hud-branch-menu");
  assert.ok(menu);
  assert.equal(menu.props.style.left, 20, "回退到分支行左下方");
  assert.equal(menu.props.style.top, 134);
  assert.equal(menu.props.style.visibility, "hidden", "回退定位在测量完成前保持隐藏");
});

test("分支行更多按钮：悬停热区、菜单项顺序、查看分支与官方目录操作", async () => {
  const copied = [];
  const client = makeClient({ globals: { innerWidth: 1280, innerHeight: 800, navigator: { clipboard: { writeText: async (text) => { copied.push(text); } } } } });
  // 用 finder 文案验证与官方会话面板一致。
  const { render: renderFinder } = mountGit(client, { ...gitSnapshot }, false, { fileManager: "finder" });
  let tree = renderFinder();
  const wrap = nodes(tree).find((node) => node?.props?.className === "hud-git-branch-row-wrap");
  assert.ok(wrap, "展开态分支行外包悬停热区");
  const more = nodes(wrap).find((node) => node?.type === "button" && String(node?.props?.className).includes("hud-git-branch-more"));
  assert.ok(more, "分支行右侧渲染省略号按钮");
  assert.match(more.props.className, /hud-git-branch-more hud-more-btn/);
  assert.equal(more.props["aria-label"], "更多分支操作");
  assert.equal(more.props.title, "更多分支操作");
  assert.equal(more.props["aria-haspopup"], "menu");
  assert.equal(more.props.disabled, false);
  const moreIcon = nodes(more).find((node) => node?.type?.name === "Icon");
  assert.equal(moreIcon?.props?.name, "more", "使用官方同款更多图标");
  const css = client.styles.join("");
  assert.match(css, /\.hud-git-branch-row-wrap\{position:relative;display:flex;align-items:center;width:100%;min-width:0\}/);
  assert.match(css, /\.hud-git-branch-row-wrap>\.hud-git-branch-row\{[^}]*padding-right:30px\}/);
  assert.match(css, /\.hud-git-branch-row-wrap>\.hud-git-branch-more\{[^}]*opacity:0;visibility:hidden/);
  assert.match(css, /\.hud-git-branch-row-wrap:hover>\.hud-git-branch-more,\.hud-git-branch-row-wrap:focus-within>\.hud-git-branch-more/);
  assert.match(css, /@media\(hover:none\)\{\.hud-git-branch-row-wrap>\.hud-git-branch-more\{opacity:1;visibility:visible\}/);
  // 点击省略号打开菜单。
  more.props.onClick({ preventDefault() {}, stopPropagation() {}, currentTarget: { getBoundingClientRect: () => ({ left: 220, right: 240, top: 160, bottom: 180 }) } });
  tree = renderFinder();
  const opened = openMoreMenu(renderFinder);
  assert.ok(opened, "点击省略号打开上下文菜单");
  const menu = opened.menu;
  const items = nodes(menu).filter((node) => node?.type === "button");
  assert.deepEqual(items.map(textOf), ["查看分支", "在 Finder 中显示", "复制文件夹路径"], "查看分支位于最上方，其后是官方目录菜单选项");
  assert.ok(nodes(menu).some((node) => node?.props?.className === "hud-git-menu-divider"), "查看分支与目录操作之间有分割线");
  const viewItem = items[0];
  const revealItem = items[1];
  const copyItem = items[2];
  // 复制文件夹路径
  copyItem.props.onClick({ stopPropagation() {} });
  await settle(); await settle();
  assert.deepEqual(copied, ["/work/repo"], "复制当前仓库目录的绝对路径");
  // 在 Finder 中显示：无官方桌面服务时回退到宿主目录定位路由
  revealItem.props.onClick({ stopPropagation() {} });
  await settle(); await settle();
  const revealCall = client.calls.find((call) => call.url.endsWith("/workspace/reveal-dir"));
  assert.ok(revealCall, "调用宿主目录定位路由");
  assert.equal(revealCall.payload.path, ".");
  // 查看分支：打开外置分支菜单并拉取分支列表
  const before = client.calls.filter((call) => call.url.endsWith("/git/branches")).length;
  viewItem.props.onClick({ stopPropagation() {} });
  await settle(); await settle(); await settle();
  tree = renderFinder();
  assert.ok(nodes(tree).some((node) => node?.props?.className === "hud-branch-menu"), "查看分支打开分支菜单");
  assert.ok(client.calls.filter((call) => call.url.endsWith("/git/branches")).length > before, "查看分支刷新分支列表");
  assert.equal(nodes(tree).some((node) => node?.type?.name === "HudMenu"), false, "查看分支后关闭更多菜单");
});

test("分支行右键打开同一菜单，折叠态不显示更多按钮", async () => {
  const client = makeClient();
  const { render } = mountGit(client);
  let tree = render();
  for (const fold of [true]) {
    const collapsed = mountGit(client, { ...gitSnapshot }, fold);
    const collapsedTree = collapsed.render();
    assert.equal(nodes(collapsedTree).some((node) => node?.props?.className === "hud-git-branch-row-wrap"), false, "折叠态不显示分支行与更多按钮");
    assert.equal(nodes(collapsedTree).some((node) => String(node?.props?.className).includes("hud-git-branch-more")), false);
  }
  const wrap = nodes(tree).find((node) => node?.props?.className === "hud-git-branch-row-wrap");
  let prevented = false;
  wrap.props.onContextMenu({ preventDefault() { prevented = true; }, stopPropagation() {}, clientX: 120, clientY: 180 });
  tree = render();
  const opened = openMoreMenu(render);
  assert.ok(opened, "右键分支行打开菜单");
  const menu = opened.menu;
  assert.equal(prevented, true, "阻止浏览器默认右键菜单");
  const items = nodes(menu).filter((node) => node?.type === "button");
  assert.deepEqual(items.map(textOf), ["查看分支", "在文件夹中显示", "复制文件夹路径"]);
});

test("源码接线：分支菜单外置样式与更多菜单使用共享组件", async () => {
  const source = await readFile(join(root, "src/client/git.js"), "utf8");
  assert.match(source, /const BRANCH_MENU_WIDTH = 260;/);
  assert.match(source, /const BRANCH_MENU_MAX_HEIGHT = 320;/);
  assert.match(source, /const outside = hudOutsideTipStyle\(anchorEl, BRANCH_MENU_WIDTH\);/);
  assert.match(source, /branchMenu === null \? null : react_dom\.createPortal\(react\.createElement\("div", \{/);
  assert.match(source, /className: "hud-git-branch-row-wrap",/);
  assert.match(source, /className: "hud-git-branch-more hud-more-btn",/);
  assert.match(source, /className: "hud-git-branch-row",/);
  assert.match(source, /react\.createElement\(HudMenu, \{\s*items: \[\s*\{ key: "view-branches", label: t\("gitBranchView"\)/);
  // v0.29.0：新建分支输入框在点击输入组之外或关闭菜单时退出编辑态。
  assert.match(source, /if \(branchAddOpen === true && target\.closest\("\.hud-branch-add"\) === null\) resetBranchAdd\(\);/);
  assert.match(source, /setBranchAddOpen\(false\); setBranchAddText\(""\); setBranchAddBusy\(false\); setBranchAddSwitch\(false\);/);
  assert.match(source, /\}, \[branchMenu, branchAddOpen, branchRename, branchRenameBusy\]\);/);
  // v0.29.0：重命名输入框的取消、确认、Esc 与点击外部退出，编辑按钮位于删除按钮左侧。
  assert.match(source, /if \(branchRename !== null && target\.closest\("\.hud-branch-rename"\) === null\) cancelBranchRename\(\);/);
  assert.match(source, /if \(branchRename !== null\) \{ cancelBranchRename\(\); return; \}/);
  assert.match(source, /className: "hud-branch-rename"/);
  assert.match(source, /className: "hud-branch-rename-input",/);
  assert.match(source, /"data-branch-rename-control": "cancel"/);
  assert.match(source, /"data-branch-rename-control": "confirm"/);
  assert.match(source, /react\.createElement\(react\.Fragment, null, renameButton, deleteButton\);/);
  assert.match(source, /officialIcon\("IconEditOutlineRegular"\) === null/);
});

const branchSnapshot = { ...gitSnapshot };
const mergeOptions = { ok: true, current: { branch: "main", isMain: true, dirty: false }, sourceAvailable: true, targets: [], main: { path: "/work/repo", branch: "main", available: false, reason: "main-current" } };

function branchMenuClient(branchBodyRef, handlers = {}) {
  return makeClient({
    respond: async (request) => {
      if (request.url.endsWith("/git/branches")) return { ok: true, ...branchBodyRef.current };
      if (request.url.endsWith("/git/merge-options")) return mergeOptions;
      if (request.url.endsWith("/git/create-branch")) return handlers.create ? handlers.create(request.payload) : { ok: true, refreshRequired: true };
      if (request.url.endsWith("/git/rename-branch")) return handlers.rename ? handlers.rename(request.payload) : { ok: true, refreshRequired: true };
      return { ok: true };
    },
  });
}

async function openBranchMenuFor(render, snapshot = branchSnapshot) {
  let tree = render();
  const row = nodes(tree).find((node) => node?.type === "button" && node?.props?.className === "hud-git-branch-row");
  row.props.onClick({ stopPropagation() {}, currentTarget: outsideAnchor });
  await settle(); await settle(); await settle();
  tree = render();
  const menu = nodes(tree).find((node) => node?.props?.className === "hud-branch-menu");
  assert.ok(menu, "分支菜单已打开");
  return tree;
}

test("分支菜单创建分支：默认不切换，勾选「切换至新分支」后才提交 switch:true", async () => {
  const createCalls = [];
  const branchBodyRef = { current: { branches: ["main", "dev"], current: "main", worktrees: [{ path: "/work/repo", name: "repo", branch: "main", main: true, current: true }] } };
  const client = branchMenuClient(branchBodyRef, { create: (payload) => { createCalls.push(payload); return { ok: true, refreshRequired: true }; } });
  const { render } = mountGit(client);
  let tree = await openBranchMenuFor(render);
  const addButton = (currentTree) => nodes(currentTree).find((node) => node?.props?.className === "hud-git-menu-item hud-branch-add-btn");
  addButton(tree).props.onClick({ stopPropagation() {} });
  tree = render();
  let checkbox = nodes(tree).find((node) => node?.props?.type === "checkbox");
  assert.ok(checkbox, "创建输入框下方渲染复选框");
  assert.equal(checkbox.props.checked, false, "默认不勾选，创建后保持当前分支");
  const option = nodes(tree).find((node) => node?.props?.className === "hud-branch-switch-option");
  assert.match(textOf(option), /切换至新分支/);
  nodes(tree).find((node) => node?.props?.className === "hud-branch-add-input").props.onChange({ target: { value: "topic" } });
  tree = render();
  nodes(tree).find((node) => node?.props?.["data-kind"] === "confirm").props.onClick();
  await settle(); await settle(); await settle();
  assert.equal(createCalls.length, 1);
  assert.equal(createCalls[0].branch, "topic");
  assert.equal(createCalls[0].switch, false, "默认创建请求不切换分支");
  tree = await openBranchMenuFor(render);
  addButton(tree).props.onClick({ stopPropagation() {} });
  tree = render();
  checkbox = nodes(tree).find((node) => node?.props?.type === "checkbox");
  checkbox.props.onChange({ target: { checked: true } });
  tree = render();
  assert.equal(nodes(tree).find((node) => node?.props?.type === "checkbox").props.checked, true, "勾选状态写入草稿");
  nodes(tree).find((node) => node?.props?.className === "hud-branch-add-input").props.onChange({ target: { value: "switched" } });
  tree = render();
  nodes(tree).find((node) => node?.props?.["data-kind"] === "confirm").props.onClick();
  await settle(); await settle(); await settle();
  assert.equal(createCalls.length, 2);
  assert.equal(createCalls[1].branch, "switched");
  assert.equal(createCalls[1].switch, true, "勾选后创建请求显式切换新分支");
});

test("分支菜单行内重命名：不可删除分支只显示重命名，取消与确认接线正确且菜单保持打开", async () => {
  const renameCalls = [];
  const branchBodyRef = { current: { branches: ["main", "wt", "feature"], current: "main", worktrees: [
    { path: "/work/repo", name: "repo", branch: "main", main: true, current: true },
    { path: "/work/other", name: "other", branch: "wt", main: false, current: false },
  ] } };
  const client = branchMenuClient(branchBodyRef, { rename: (payload) => {
    renameCalls.push(payload);
    const body = branchBodyRef.current;
    branchBodyRef.current = { ...body, branches: body.branches.map((name) => name === payload.branch ? payload.nextBranch : name), current: payload.branch === body.current ? payload.nextBranch : body.current, worktrees: body.worktrees.map((item) => item.branch === payload.branch ? { ...item, branch: payload.nextBranch } : item) };
    return { ok: true, refreshRequired: true };
  } });
  const { render } = mountGit(client);
  let tree = await openBranchMenuFor(render);
  const items = () => nodes(render()).filter((node) => node?.props?.className === "hud-branch-item");
  const buttons = (item, className) => nodes(item).filter((node) => node?.type === "button" && node?.props?.className === className);
  let rows = items();
  assert.deepEqual(rows.map((node) => textOf(node).replace("\u2713", "")), ["main", "wt", "feature"]);
  assert.equal(buttons(rows[0], "hud-branch-rename-btn").length, 1, "当前分支提供重命名");
  assert.equal(buttons(rows[0], "hud-branch-delete").length, 0, "当前分支不显示删除");
  assert.equal(buttons(rows[1], "hud-branch-rename-btn").length, 1, "其他工作树占用分支提供重命名");
  assert.equal(buttons(rows[1], "hud-branch-delete").length, 0, "其他工作树占用分支不显示删除");
  const featureActionButtons = nodes(rows[2]).filter((node) => node?.type === "button" && ["hud-branch-rename-btn", "hud-branch-delete"].includes(node?.props?.className));
  assert.deepEqual(featureActionButtons.map((node) => node.props.className), ["hud-branch-rename-btn", "hud-branch-delete"], "重命名按钮位于删除按钮左侧");
  // 行内编辑：预填当前名称，未改动时确认置灰；取消退出。
  buttons(rows[0], "hud-branch-rename-btn")[0].props.onClick({ stopPropagation() {} });
  tree = render();
  let input = nodes(tree).find((node) => node?.props?.className === "hud-branch-rename-input");
  assert.ok(input, "点击编辑按钮后分支行切换为输入框");
  assert.equal(input.props.value, "main");
  assert.equal(input.props["data-branch-rename-control"], "input");
  assert.equal(nodes(tree).find((node) => node?.props?.["data-branch-rename-control"] === "confirm").props.disabled, true, "名称未改动时不可确认");
  nodes(tree).find((node) => node?.props?.["data-branch-rename-control"] === "cancel").props.onClick({ stopPropagation() {} });
  tree = render();
  assert.equal(nodes(tree).some((node) => node?.props?.className === "hud-branch-rename-input"), false, "取消后恢复分支行");
  // 重新进入编辑并确认重命名。
  rows = items();
  buttons(rows[0], "hud-branch-rename-btn")[0].props.onClick({ stopPropagation() {} });
  tree = render();
  input = nodes(tree).find((node) => node?.props?.className === "hud-branch-rename-input");
  input.props.onChange({ target: { value: "trunk" } });
  tree = render();
  const confirm = nodes(tree).find((node) => node?.props?.["data-branch-rename-control"] === "confirm");
  assert.equal(confirm.props.disabled, false, "输入新名称后可确认");
  confirm.props.onClick();
  await settle(); await settle(); await settle(); await settle();
  assert.equal(renameCalls.length, 1);
  assert.equal(renameCalls[0].branch, "main");
  assert.equal(renameCalls[0].nextBranch, "trunk");
  assert.equal(renameCalls[0].deferSnapshot, true);
  tree = render();
  assert.equal(nodes(tree).some((node) => node?.props?.className === "hud-branch-rename-input"), false, "成功后退出编辑态");
  assert.ok(nodes(tree).some((node) => node?.props?.className === "hud-branch-menu"), "重命名成功后分支菜单保持打开");
  assert.deepEqual(items().map((node) => textOf(node).replace("\u2713", "")), ["trunk", "wt", "feature"], "分支列表立即显示新名称");
});
