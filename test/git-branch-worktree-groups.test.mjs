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
    { key: "worktree:/repo", kind: "main", path: "/repo", name: "01_dsh插件制作", branches: ["dev"] },
    { key: "worktree:/repo/.agents/worktrees/wt-a", kind: "worktree", path: "/repo/.agents/worktrees/wt-a", name: "wt-a", branches: ["feat-a"] },
    { key: "worktree:/repo/.agents/worktrees/wt-b", kind: "worktree", path: "/repo/.agents/worktrees/wt-b", name: "wt-b", branches: ["feat-b"] },
    { key: "other", kind: "other", path: "", name: "", branches: ["main", "zeta"] },
  ]);
  const fromMain = gitBranchGroups(branches, worktrees.map((item) => ({ ...item, current: item.main === true })));
  assert.deepEqual(plain(fromMain.map((group) => [group.kind, group.name, group.branches])), [
    ["main", "01_dsh插件制作", ["dev"]],
    ["worktree", "wt-b", ["feat-b"]],
    ["worktree", "wt-a", ["feat-a"]],
    ["other", "", ["main", "zeta"]],
  ], "主目录会话不重复展示当前工作树，其他工作树保持宿主顺序");
  assert.deepEqual(plain(gitBranchGroups(["main"], undefined)), [
    { key: "all", kind: "all", path: "", name: "", branches: ["main"] },
  ], "旧宿主不返回工作树信息时退回单组平铺");
});

test("客户端：工作树会话的 Git 标题显示 git（worktree），普通会话仍为 git", () => {
  const client = worktreeSessionClient();
  const git = moduleOf(client.panel(), "GitModule");
  assert.equal(git.props.isWorktree, true, "工作树投影应传入 Git 模块");
  const tree = nodes(git.type({ ...git.props, git: gitSnapshot, fold: false }));
  const head = tree.find((node) => node?.type?.name === "ModuleHead");
  assert.equal(head.props.title, "git（worktree）");
  const dict = client.dictionaries[0];
  assert.equal(dict.zh.gitTitleWorktree, "git（worktree）");
  assert.equal(dict.en.gitTitleWorktree, "git (worktree)");

  const plainState = { current: "sess", byId: { sess: { cwd: "/work/main", updatedAt: 2, displayTitle: "Session A" } } };
  const plainClient = hudClient({ state: plainState, workspaces: [{ workspaceId: "w1", path: "/work/main", title: "Main", updatedAt: 2, sessionIds: ["sess"] }], current: "sess", language: "zh" });
  const plainGit = moduleOf(plainClient.panel(), "GitModule");
  assert.equal(plainGit.props.isWorktree, false);
  const plainTree = nodes(plainGit.type({ ...plainGit.props, git: { ...gitSnapshot, branch: "main", root: "/work/main" }, fold: false }));
  assert.equal(plainTree.find((node) => node?.type?.name === "ModuleHead").props.title, "git");
});

test("客户端：分支菜单按检出位置分组，显示小字号目录名与组间分割线", async () => {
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
  const button = nodes(head.props.extra).find((node) => node?.type === "button" && String(node.props?.className ?? "").includes("hud-branch-switch"));
  assert.ok(button, "标题行应有分支切换按钮");
  button.props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: () => ({ bottom: 80, left: 20 }) } });
  await settle(); await settle(); await settle();
  tree = render();
  const menu = nodes(tree).find((node) => node?.props?.className === "hud-branch-menu");
  assert.ok(menu, "点击后应打开分支菜单");
  const titles = nodes(menu).filter((node) => node?.props?.className === "hud-branch-group-title");
  assert.deepEqual(titles.map(textOf), ["主目录01_dsh插件制作", "工作树wt-one", "其他分支"]);
  assert.equal(titles[0].props.title, "/work/main");
  assert.equal(titles[1].props.title, "/work/main/.agents/worktrees/wt-one");
  assert.equal(titles[2].props.title, undefined);
  assert.equal(nodes(menu).filter((node) => node?.props?.className === "hud-branch-divider").length, 3, "添加分支下方 1 条加 3 组之间 2 条分割线");
  const items = nodes(menu).filter((node) => node?.props?.className === "hud-branch-item");
  assert.deepEqual(items.map((node) => textOf(node).replace("\u2713", "")), ["dev", "wt-one-branch", "feature-other"]);
  assert.equal(items[1].props["data-current"], true, "当前工作树的分支保留勾选标记");
  const css = client.styles.join("");
  assert.match(css, /\.hud-branch-group-title\{[^}]*font-size:11px/);
  assert.match(css, /\.hud-branch-group-dir\{[^}]*text-overflow:ellipsis/);
});
