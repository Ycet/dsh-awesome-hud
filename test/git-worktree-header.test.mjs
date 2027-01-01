// dsh-awesome-hud — v0.28.0：Git 仓库态标题、游离 HEAD、外置悬停卡片与宿主 head 字段
import assert from "node:assert/strict";
import test from "node:test";
import { createHarness, createRepo, cleanupRepo, gitIn } from "./helpers/host-harness.mjs";
import { hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";

const textOf = (node) => (typeof node === "string" ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(""));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const repoSnapshot = {
  isRepo: true,
  branch: "main",
  head: "abcdef1234567890abcdef1234567890abcdef12",
  root: "/work/main",
  changedCount: 1,
  counts: { staged: 0, unstaged: 1 },
  files: [{ path: "a.txt", status: "M", unstaged: true }],
};

function gitClient(extra = {}) {
  const state = { current: "sess", byId: { sess: { cwd: "/work/main", updatedAt: 2 } } };
  return hudClient({
    state,
    current: "sess",
    workspaces: [{ workspaceId: "w1", path: "/work/main", title: "Main", updatedAt: 2, sessionIds: ["sess"] }],
    language: "zh",
    ...extra,
  });
}

function gitModule(client) {
  const git = moduleOf(client.panel(), "GitModule");
  assert.ok(git, "会话页应渲染 Git 模块");
  return git;
}

const panelRect = { left: 950, right: 1250, top: 80, bottom: 700 };
const hoverAnchor = {
  isConnected: true,
  closest: () => ({ getBoundingClientRect: () => panelRect }),
  getBoundingClientRect: () => ({ left: 960, right: 1240, top: 120, bottom: 160 }),
};

test("宿主 Git 快照返回 head，游离 HEAD 时 head 仍可读", async () => {
  const root = await createRepo("hud-head-");
  try {
    const harness = createHarness(root);
    const head = (await gitIn(root, ["rev-parse", "HEAD"])).trim();
    const before = await harness.call("git", { fresh: true });
    assert.equal(before.head, head);
    assert.equal(typeof before.branch, "string");
    await gitIn(root, ["checkout", "--detach", "HEAD"]);
    const detached = await harness.call("git", { fresh: true });
    assert.equal(detached.branch, null);
    assert.equal(detached.head, head);
  } finally {
    await cleanupRepo(root);
  }
});

test("游离 HEAD：折叠标题与分支行显示提交号，仍可打开分支菜单", async () => {
  const detached = { ...repoSnapshot, branch: null };
  const client = gitClient({
    respond: async (request) => (request.url.endsWith("/git/branches") ? { ok: true, branches: ["dev", "main"], current: null, worktrees: [{ path: "/work/main", name: "main", branch: null, main: true, current: true }] } : { ok: true }),
  });
  const git = gitModule(client);
  const render = client.mount({ ...git, props: { ...git.props, git: detached, fold: true } });
  let tree = render();
  const head = nodes(tree).find((node) => node?.type?.name === "ModuleHead");
  const title = nodes(head.props.title);
  assert.equal(textOf(title.find((node) => node?.props?.className === "hud-git-head-branch")), "未在分支上 · abcdef1");
  assert.equal(textOf(title.find((node) => node?.props?.className === "hud-git-head-kind")), "项目目录");
  assert.equal(head.props.countText, "1", "折叠态仍显示变更数量");

  const menuRender = client.mount({ ...git, props: { ...git.props, git: detached, fold: false } });
  const expanded = nodes(menuRender());
  const row = expanded.find((node) => node?.type === "button" && node.props?.className === "hud-git-branch-row");
  assert.ok(row);
  assert.equal(textOf(nodes(row).find((node) => node?.props?.className === "hud-git-branch-row-name")), "未在分支上 · abcdef1");
  row.props.onClick({ stopPropagation() {}, currentTarget: hoverAnchor });
  await wait(0); await wait(0); await wait(0);
  const menu = nodes(menuRender()).find((node) => node?.props?.className === "hud-branch-menu");
  assert.ok(menu, "游离 HEAD 仍可打开分支菜单");
  const current = nodes(menu).filter((node) => node?.props?.className === "hud-branch-item" && node.props?.["data-current"] === true);
  assert.equal(current.length, 0, "游离 HEAD 没有当前分支勾选");
});

test("仓库态折叠与展开标题都显示数量标签；非仓库/加载/错误保持旧标题", () => {
  const client = gitClient();
  const git = gitModule(client);
  const collapsed = nodes(git.type({ ...git.props, git: repoSnapshot, fold: true }))
    .find((node) => node?.type?.name === "ModuleHead");
  assert.equal(collapsed.props.countText, "1");
  const expanded = nodes(git.type({ ...git.props, git: repoSnapshot, fold: false }))
    .find((node) => node?.type?.name === "ModuleHead");
  assert.equal(expanded.props.title, "Git");
  assert.equal(expanded.props.countText, "1", "展开标题保留数字标签");
  const nonRepo = nodes(git.type({ ...git.props, git: { isRepo: false }, fold: false }));
  const nonRepoHead = nonRepo.find((node) => node?.type?.name === "ModuleHead");
  assert.equal(nonRepoHead.props.title, "Git");
  assert.ok(nodes(nonRepoHead.props.extra).some((node) => node?.type === "button" && textOf(node).includes("初始化仓库")));
  assert.equal(nonRepo.some((node) => node?.props?.className === "hud-git-branch-row"), false);
  const loading = nodes(git.type({ ...git.props, git: null, gitError: null, fold: false }));
  const loadingHead = loading.find((node) => node?.type?.name === "ModuleHead");
  assert.equal(loadingHead.props.title, "Git");
  assert.equal(loading.some((node) => node?.props?.className === "hud-git-branch-row"), false);
  const erroring = nodes(git.type({ ...git.props, git: null, gitError: { message: "offline" }, fold: false }));
  const errorHead = erroring.find((node) => node?.type?.name === "ModuleHead");
  assert.equal(errorHead.props.title, "Git");
  assert.ok(nodes(errorHead.props.extra).some((node) => node?.props?.title === "重试" || textOf(node).includes("重试")));
  assert.equal(erroring.some((node) => node?.props?.className === "hud-git-branch-row"), false);
});

test("目录悬停卡片：面板外侧、200ms 延迟、移入保持、移出延迟收起", async () => {
  const client = gitClient();
  const git = gitModule(client);
  const render = client.mount({ ...git, props: { ...git.props, git: repoSnapshot, fold: true } });
  let tree = render();
  let head = nodes(tree).find((node) => node?.type?.name === "ModuleHead");
  assert.ok(head.props.headProps?.onMouseEnter, "折叠标题行应绑定悬停事件");
  head.props.headProps.onMouseEnter({ currentTarget: hoverAnchor });
  await wait(120);
  assert.equal(nodes(render()).some((node) => node?.props?.className?.includes("hud-info-tip")), false, "未满 200ms 不显示");
  await wait(120);
  tree = render();
  let tip = nodes(tree).find((node) => node?.props?.className === "hud-info-tip hud-session-tip");
  assert.ok(tip, "200ms 后显示目录卡片");
  assert.equal(tip.props.role, "tooltip");
  assert.equal(textOf(tip), "main项目目录/work/main");
  const branchLine = nodes(tip).find((node) => node?.props?.className === "hud-hovercard-worktree-branch");
  assert.equal(textOf(branchLine), "main", "首行显示分支名");
  const kindLine = nodes(tip).find((node) => node?.props?.className === "hud-hovercard-worktree-note");
  assert.equal(textOf(kindLine), "项目目录", "第二行显示目录类型");
  const branchIcon = nodes(tip).find((node) => node?.props?.className === "hud-hovercard-worktree-icon");
  assert.ok(nodes(branchIcon).some((node) => node?.props?.name === "git-branch"), "分支名左侧显示分支图标");
  const pathRow = nodes(tip).find((node) => node?.props?.className === "hud-hovercard-path-row");
  assert.ok(pathRow, "下方保留带文件夹图标的路径行");
  assert.equal(textOf(nodes(pathRow).find((node) => node?.props?.className === "hud-hovercard-path")), "/work/main");
  assert.deepEqual(JSON.parse(JSON.stringify(tip.props.style)), { right: 340, top: 120, maxWidth: 244, maxHeight: 672 }, "卡片贴在 HUD 面板左侧外侧");
  tip.props.onMouseEnter();
  head.props.headProps.onMouseLeave();
  await wait(100);
  assert.ok(nodes(render()).some((node) => node?.props?.className === "hud-info-tip hud-session-tip"), "移入卡片后保持展示");
  const visible = nodes(render()).find((node) => node?.props?.className === "hud-info-tip hud-session-tip");
  visible.props.onMouseLeave();
  await wait(240);
  assert.equal(nodes(render()).some((node) => node?.props?.className === "hud-info-tip hud-session-tip"), false, "离开卡片满 200ms 后收起");

  const expanded = client.mount({ ...git, props: { ...git.props, git: repoSnapshot, fold: false } });
  let expandedTree = expanded();
  const expandedHead = nodes(expandedTree).find((node) => node?.type?.name === "ModuleHead");
  assert.equal(expandedHead.props.headProps, undefined, "展开标题行不触发悬停卡片");
  const row = nodes(expandedTree).find((node) => node?.type === "button" && node.props?.className === "hud-git-branch-row");
  row.props.onMouseEnter({ currentTarget: hoverAnchor });
  await wait(230);
  expandedTree = expanded();
  tip = nodes(expandedTree).find((node) => node?.props?.className === "hud-info-tip hud-session-tip");
  assert.ok(tip, "展开态分支行 200ms 后显示卡片");
  assert.equal(textOf(tip), "main项目目录/work/main");
  row.props.onMouseLeave();
  await wait(230);
});

test("统一卡片样式：244px 收敛宽度，内容统一使用官方悬停框字号", () => {
  const client = gitClient();
  const css = client.styles.join("");
  assert.match(css, /\.hud-info-tip\.hud-session-tip\{[^}]*width:244px/);
  assert.match(css, /\.hud-info-tip\{[^}]*padding:12px 16px/);
  assert.match(css, /\.hud-hovercard-title\{[^}]*font-size:14px;line-height:20px/);
  assert.match(css, /\.hud-hovercard-path\{[^}]*font-size:12px;line-height:16px/);
  assert.doesNotMatch(css, /\.hud-info-tip\.hud-session-tip \.hud-hovercard-title/);
});
