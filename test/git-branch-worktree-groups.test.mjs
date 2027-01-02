// dsh-awesome-hud — v0.27.11：Git 分支菜单按主目录与工作树目录分组，工作树会话标题显示 worktree 标记
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { realpath } from "node:fs/promises";
import { basename, join } from "node:path";
import { createHarness, createRepo, cleanupRepo, gitIn } from "./helpers/host-harness.mjs";
import { clientSource, extractFunctionFrom, hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";

const plain = (value) => JSON.parse(JSON.stringify(value));
const textOf = (node) => (typeof node === "string" ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(""));
const settle = () => new Promise((resolve) => setImmediate(resolve));

function loadGitBranchGroups() {
  const context = vm.createContext({});
  vm.runInContext(`${extractFunctionFrom(clientSource, "gitBranchGroups")}\nthis.gitBranchGroups = gitBranchGroups;`, context);
  return context.gitBranchGroups;
}

function worktreeSessionClient(extra = {}) {
  const state = {
    current: "sess",
    byId: {
      sess: {
        cwd: "/work/main",
        updatedAt: 2,
        displayTitle: "Session A",
        projectionValues: {
          workingDirectory: "/work/main/.agents/worktrees/wt-one",
          sessionWorktree: { path: "/work/main/.agents/worktrees/wt-one", branch: "wt-one-branch", from: "refs/heads/dev", baseCommit: "abcdef1", repositoryRoot: "/work/main" },
        },
      },
    },
  };
  const workspaces = [{ workspaceId: "w1", path: "/work/main", title: "Main", updatedAt: 2, sessionIds: ["sess"] }];
  return hudClient({ state, workspaces, current: "sess", language: "zh", ...extra });
}

const gitSnapshot = {
  isRepo: true,
  branch: "wt-one-branch",
  root: "/work/main/.agents/worktrees/wt-one",
  changedCount: 0,
  counts: { staged: 0, unstaged: 0 },
  files: [],
};

test("git/branches：返回主目录与各工作树检出的分支，并标记当前目录", async () => {
  const root = await createRepo("hud-branch-groups-");
  try {
    const wtOne = join(root, "wt-one");
    const wtTwo = join(root, "wt-two");
    await gitIn(root, ["worktree", "add", "-b", "wt-one-branch", wtOne]);
    await gitIn(root, ["worktree", "add", "-b", "wt-two-branch", wtTwo]);
    await gitIn(root, ["branch", "feature-other"]);
    const harness = createHarness(root, {
      sessions: {
        get: (id) => {
          if (id === "main-session") return { header: { cwd: root } };
          if (id === "fixture") return { header: { cwd: wtOne } };
          if (id === "wt-two-session") return { header: { cwd: wtTwo } };
          return undefined;
        },
      },
    });
    const mainBody = await harness.call("git/branches", { sessionId: "main-session" });
    assert.equal(mainBody.status, 200, JSON.stringify(mainBody));
    assert.equal(mainBody.current, "main");
    assert.deepEqual(mainBody.branches, ["feature-other", "main", "wt-one-branch", "wt-two-branch"]);
    assert.equal(mainBody.worktrees.length, 3);
    const mainEntry = mainBody.worktrees[0];
    assert.equal(mainEntry.main, true, "主工作树固定为第一项");
    assert.equal(mainEntry.branch, "main");
    assert.equal(mainEntry.current, true);
    assert.equal(mainEntry.name, basename(root));
    assert.equal(await realpath(mainEntry.path), await realpath(root));
    const wtOneMeta = mainBody.worktrees.find((item) => item.branch === "wt-one-branch");
    assert.equal(wtOneMeta.main, false);
    assert.equal(wtOneMeta.current, false);
    assert.equal(wtOneMeta.name, "wt-one");
    assert.equal(await realpath(wtOneMeta.path), await realpath(wtOne));
    assert.equal(mainBody.worktrees.filter((item) => item.current === true).length, 1);

    const wtBody = await harness.call("git/branches", { sessionId: "fixture" });
    assert.equal(wtBody.status, 200, JSON.stringify(wtBody));
    assert.equal(wtBody.current, "wt-one-branch");
    const currentEntries = wtBody.worktrees.filter((item) => item.current === true);
    assert.equal(currentEntries.length, 1);
    assert.equal(currentEntries[0].branch, "wt-one-branch");
    assert.equal(currentEntries[0].main, false, "工作树会话不应把主目录标为当前");
    assert.equal(await realpath(currentEntries[0].path), await realpath(wtOne));
    const wtTwoMeta = wtBody.worktrees.find((item) => item.branch === "wt-two-branch");
    assert.equal(wtTwoMeta.current, false);
    assert.equal(wtTwoMeta.main, false);
  } finally {
    await cleanupRepo(root);
  }
});

test("gitBranchGroups：按主目录、当前工作树、其他工作树与未检出分支分组排序", () => {
  const gitBranchGroups = loadGitBranchGroups();
  const worktrees = [
    { path: "/repo", name: "01_dsh插件制作", branch: "dev", main: true, current: false },
    { path: "/repo/.agents/worktrees/wt-b", name: "wt-b", branch: "feat-b", main: false, current: false },
    { path: "/repo/.agents/worktrees/wt-a", name: "wt-a", branch: "feat-a", main: false, current: true },
  ];
  const branches = ["dev", "feat-a", "feat-b", "main", "zeta"];
  const groups = gitBranchGroups(branches, worktrees);
  assert.deepEqual(plain(groups), [
    { key: "worktree:/repo", kind: "main", path: "/repo", name: "01_dsh插件制作", current: false, branches: ["dev"] },
    { key: "worktree:/repo/.agents/worktrees/wt-a", kind: "worktree", path: "/repo/.agents/worktrees/wt-a", name: "wt-a", current: true, branches: ["feat-a"] },
    { key: "worktree:/repo/.agents/worktrees/wt-b", kind: "worktree", path: "/repo/.agents/worktrees/wt-b", name: "wt-b", current: false, branches: ["feat-b"] },
    { key: "other", kind: "other", path: "", name: "", current: false, branches: ["main", "zeta"] },
  ]);
  const fromMain = gitBranchGroups(branches, worktrees.map((item) => ({ ...item, current: item.main === true })));
  assert.deepEqual(plain(fromMain.map((group) => [group.kind, group.name, group.branches])), [
    ["main", "01_dsh插件制作", ["dev"]],
    ["worktree", "wt-b", ["feat-b"]],
    ["worktree", "wt-a", ["feat-a"]],
    ["other", "", ["main", "zeta"]],
  ], "主目录会话不重复展示当前工作树，其他工作树保持宿主顺序");
  assert.deepEqual(plain(gitBranchGroups(["main"], undefined)), [
    { key: "all", kind: "all", path: "", name: "", current: false, branches: ["main"] },
  ], "旧宿主不返回工作树信息时退回单组平铺");
});

test("客户端：仓库态折叠标题显示分支名与目录类型，展开态恢复 Git 并新增分支行", () => {
  const client = worktreeSessionClient();
  const git = moduleOf(client.panel(), "GitModule");
  assert.equal(git.props.isWorktree, true, "工作树投影应传入 Git 模块");
  assert.equal(git.props.worktreeBase, "dev", "工作树来源分支应传入 Git 模块");
  const collapsed = nodes(git.type({ ...git.props, git: gitSnapshot, fold: true }));
  const collapsedHead = collapsed.find((node) => node?.type?.name === "ModuleHead");
  const collapsedTitleNodes = nodes(collapsedHead.props.title);
  assert.equal(textOf(collapsedTitleNodes.find((node) => node?.props?.className === "hud-git-head-branch")), "wt-one-branch");
  assert.equal(textOf(collapsedTitleNodes.find((node) => node?.props?.className === "hud-git-head-kind")), "工作树 · 基于 dev");
  assert.equal(collapsedHead.props.titleClassName, "hud-git-head-title");
  assert.equal(collapsedHead.props.countBesideTitle, false, "折叠态计数放在标题行右侧");
  assert.equal(collapsedHead.props.extra, null, "仓库态不再显示旧分支按钮");

  const expanded = nodes(git.type({ ...git.props, git: gitSnapshot, fold: false }));
  const expandedHead = expanded.find((node) => node?.type?.name === "ModuleHead");
  assert.equal(expandedHead.props.title, "Git");
  assert.equal(expandedHead.props.titleClassName, undefined);
  assert.equal(expandedHead.props.countBesideTitle, true, "展开态计数保留在 Git 文字右侧");
  const body = expanded.find((node) => node?.props?.className === "hud-module-body");
  assert.ok(body, "展开态应渲染模块正文");
  const bodyActions = body.children.find((node) => node?.props?.className === "hud-git-actions");
	  const bodyBranchRow = body.children.find((node) => node?.props?.className === "hud-git-branch-row-wrap");
  assert.ok(bodyActions, "展开态应先渲染三个操作按钮");
	  assert.ok(bodyBranchRow, "展开态应在三个操作按钮下方显示分支行热区");
  assert.ok(body.children.indexOf(bodyActions) < body.children.indexOf(bodyBranchRow), "分支行位于操作按钮之后");
  const branchRow = expanded.find((node) => node?.type === "button" && node.props?.className === "hud-git-branch-row");
  assert.ok(branchRow, "展开态应显示分支行");
  assert.equal(textOf(nodes(branchRow).find((node) => node?.props?.className === "hud-git-branch-row-name")), "wt-one-branch");
  assert.equal(textOf(nodes(branchRow).find((node) => node?.props?.className === "hud-git-branch-row-kind")), "工作树 · 基于 dev");
  const branchIcon = nodes(branchRow).find((node) => node?.type?.name === "Icon");
  assert.equal(branchIcon?.props?.name, "git-branch", "分支行使用分支图标");
  assert.equal(branchIcon?.props?.size, 16, "分支行图标列与下方官方入口行同宽");
  const dict = client.dictionaries[0];
  assert.equal(dict.zh.gitDirProject, "项目目录");
  assert.equal(dict.en.gitDirProject, "Project directory");
  assert.equal(dict.zh.gitDetachedHead, "未在分支上");
  assert.equal(dict.en.gitDetachedHead, "Not on a branch");
  assert.equal(dict.zh.gitBranchOccupied, "已被其他工作树检出");
  assert.equal(dict.en.gitBranchOccupied, "Checked out in another worktree");

  const plainState = { current: "sess", byId: { sess: { cwd: "/work/main", updatedAt: 2, displayTitle: "Session A" } } };
  const plainClient = hudClient({ state: plainState, workspaces: [{ workspaceId: "w1", path: "/work/main", title: "Main", updatedAt: 2, sessionIds: ["sess"] }], current: "sess", language: "zh" });
  const plainGit = moduleOf(plainClient.panel(), "GitModule");
  assert.equal(plainGit.props.isWorktree, false);
  const plainCollapsed = nodes(plainGit.type({ ...plainGit.props, git: { ...gitSnapshot, branch: "main", root: "/work/main" }, fold: true }));
  const plainHead = plainCollapsed.find((node) => node?.type?.name === "ModuleHead");
  const plainTitle = nodes(plainHead.props.title);
  assert.equal(textOf(plainTitle.find((node) => node?.props?.className === "hud-git-head-branch")), "main");
  assert.equal(textOf(plainTitle.find((node) => node?.props?.className === "hud-git-head-kind")), "项目目录");
});

test("客户端：分支菜单保留分组，置灰行与当前分支只提供重命名，不显示删除", async () => {
  const branchBody = {
    branches: ["dev", "feature-other", "wt-one-branch"],
    current: "wt-one-branch",
    worktrees: [
      { path: "/work/main", name: "01_dsh插件制作", branch: "dev", main: true, current: false },
      { path: "/work/main/.agents/worktrees/wt-one", name: "wt-one", branch: "wt-one-branch", main: false, current: true },
    ],
  };
  const client = worktreeSessionClient({
    respond: async (request) => (request.url.endsWith("/git/branches") ? { ok: true, ...branchBody } : { ok: true }),
  });
  const git = moduleOf(client.panel(), "GitModule");
  const render = client.mount({ ...git, props: { ...git.props, git: gitSnapshot, fold: false } });
  let tree = render();
  const head = nodes(tree).find((node) => node?.type?.name === "ModuleHead");
  assert.ok(head, "Git 模块应渲染 ModuleHead");
  assert.equal(head.props.extra, null, "展开态标题行不再有旧分支按钮");
  const button = nodes(tree).find((node) => node?.type === "button" && node?.props?.className === "hud-git-branch-row");
  assert.ok(button, "展开态应有分支行作为菜单入口");
  button.props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: () => ({ bottom: 80, left: 20 }) } });
  await settle(); await settle(); await settle();
  tree = render();
  const menu = nodes(tree).find((node) => node?.props?.className === "hud-branch-menu");
  assert.ok(menu, "点击后应打开分支菜单");
  const titles = nodes(menu).filter((node) => node?.props?.className === "hud-branch-group-title");
  assert.deepEqual(titles.map(textOf), ["主目录01_dsh插件制作", "工作树wt-one", "未检出"]);
  assert.equal(titles[0].props.title, "/work/main");
  assert.equal(titles[1].props.title, "/work/main/.agents/worktrees/wt-one");
  assert.equal(titles[2].props.title, undefined);
  assert.equal(nodes(menu).filter((node) => node?.props?.className === "hud-branch-divider").length, 4, "添加分支下方 1 条、3 组之间 2 条、底部合并入口前 1 条分割线");
  const items = nodes(menu).filter((node) => node?.props?.className === "hud-branch-item");
  assert.deepEqual(items.map((node) => textOf(node).replace("\u2713", "")), ["dev", "wt-one-branch", "feature-other"]);
  assert.equal(items[1].props["data-current"], true, "当前工作树的分支保留勾选标记");
  assert.equal(items[0].props["data-disabled"], "true", "其他工作树（主目录）中的分支不可切换");
  assert.equal(items[2].props["data-disabled"], undefined, "未检出分支归入「未检出」组，保持可切换");
  const disabledRow = nodes(items[0]).find((node) => node?.props?.className === "hud-git-menu-item hud-branch-disabled");
  assert.ok(disabledRow, "禁用行应使用独立样式");
  assert.equal(disabledRow.props["aria-disabled"], "true");
  assert.equal(disabledRow.props.title, "已被其他工作树检出");
  assert.equal(nodes(items[0]).some((node) => node?.type === "button" && node?.props?.className === "hud-git-menu-item"), false, "禁用行不是可点击按钮");
  const buttonsOf = (item, className) => nodes(item).filter((node) => node?.type === "button" && node?.props?.className === className);
  assert.ok(nodes(items[0]).some((node) => node?.props?.className === "hud-branch-actions"), "禁用行保留重命名操作栏");
  assert.equal(buttonsOf(items[0], "hud-branch-rename-btn").length, 1, "禁用行只显示重命名按钮");
  assert.equal(buttonsOf(items[0], "hud-branch-delete").length, 0, "禁用行不显示删除按钮");
  assert.equal(buttonsOf(items[1], "hud-branch-rename-btn").length, 1, "当前分支显示重命名按钮");
  assert.equal(buttonsOf(items[1], "hud-branch-delete").length, 0, "当前分支不显示删除按钮");
  assert.equal(buttonsOf(items[2], "hud-branch-rename-btn").length, 1, "可删除分支同时显示重命名");
  assert.equal(buttonsOf(items[2], "hud-branch-delete").length, 1, "可切换的非当前分支保留删除按钮");
  const css = client.styles.join("");
  assert.match(css, /\.hud-branch-group-title\{[^}]*font-size:11px/);
  assert.match(css, /\.hud-branch-group-dir\{[^}]*text-overflow:ellipsis/);
  assert.match(css, /\.hud-git-branch-row\{[^}]*display:flex/);
  assert.match(css, /\.hud-git-head-kind,\.hud-git-branch-row-kind\{[^}]*flex:0 0 auto[^}]*white-space:nowrap/);
  assert.match(css, /\.hud-git-head-branch,\.hud-git-branch-row-name\{[^}]*min-width:0[^}]*text-overflow:ellipsis/);
});

test("Git 模块汇总所有会话的工作树基点并传给 graph", () => {
  const state = {
    current: "s1",
    byId: {
      s1: { cwd: "/work/main", projectionValues: { sessionWorktree: { path: "/work/main/.agents/worktrees/wt-one", branch: "wt-one-branch", from: "refs/heads/dev" } } },
      s2: { cwd: "/work/main", projectionValues: { sessionWorktree: { path: "/work/main/.agents/worktrees/wt-two", branch: "wt-two-branch", from: "refs/heads/main" } } },
      s3: { cwd: "/work/main", projectionValues: { sessionWorktree: { path: "/work/main/.agents/worktrees/wt-three", branch: "wt-three-branch", from: null, baseCommit: "abcdef1234567" } } },
    },
  };
  const client = hudClient({ state, workspaces: [{ workspaceId: "w1", path: "/work/main", title: "Main", updatedAt: 2, sessionIds: ["s1", "s2", "s3"] }], current: "s1", language: "zh" });
  const git = moduleOf(client.panel(), "GitModule");
  assert.equal(git.props.worktreeBases["wt-one-branch"], "dev");
  assert.equal(git.props.worktreeBases["wt-two-branch"], "main", "其他工作树的基点也来自会话投影");
  assert.equal(git.props.worktreeBases["wt-three-branch"], "abcdef1", "缺少基点分支时使用短提交");
});
test("工作树目录悬停卡片：官方两行式显示分支名与工作树基点，并保留带图标的路径", async () => {
	const client = worktreeSessionClient();
	const git = moduleOf(client.panel(), "GitModule");
	const render = client.mount({ ...git, props: { ...git.props, git: gitSnapshot, fold: true } });
	let tree = render();
	const head = nodes(tree).find((node) => node?.type?.name === "ModuleHead");
	assert.ok(head.props.headProps?.onMouseEnter);
	const hoverAnchor = {
		isConnected: true,
		closest: () => ({ getBoundingClientRect: () => ({ left: 930, right: 1230, top: 90, bottom: 700 }) }),
		getBoundingClientRect: () => ({ left: 950, right: 1210, top: 130, bottom: 170 }),
	};
	head.props.headProps.onMouseEnter({ currentTarget: hoverAnchor });
	await new Promise((resolve) => setTimeout(resolve, 230));
	tree = render();
	const tip = nodes(tree).find((node) => node?.props?.className === "hud-info-tip hud-session-tip");
	assert.ok(tip, "200ms 后显示目录卡片");
	const worktreeRow = nodes(tip).find((node) => node?.props?.className === "hud-hovercard-worktree");
	assert.ok(worktreeRow, "首部使用两行式分支信息");
	const branchIcon = nodes(worktreeRow).find((node) => node?.props?.className === "hud-hovercard-worktree-icon");
	assert.ok(nodes(branchIcon).some((node) => node?.props?.name === "git-branch"), "首行左侧为分支图标");
	assert.equal(textOf(nodes(worktreeRow).find((node) => node?.props?.className === "hud-hovercard-worktree-branch")), "wt-one-branch", "首行为分支名");
	assert.equal(textOf(nodes(worktreeRow).find((node) => node?.props?.className === "hud-hovercard-worktree-note")), "工作树 · 基于 dev", "第二行为工作树基点");
	const pathRow = nodes(tip).find((node) => node?.props?.className === "hud-hovercard-path-row");
	assert.ok(pathRow, "下方保留路径行");
	assert.ok(nodes(pathRow).some((node) => node?.props?.name === "folder"), "路径行左侧为文件夹图标");
	assert.equal(textOf(nodes(pathRow).find((node) => node?.props?.className === "hud-hovercard-path")), "/work/main/.agents/worktrees/wt-one");
});
