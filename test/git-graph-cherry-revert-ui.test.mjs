// dsh-awesome-hud — v0.29.0：Git graph 右键菜单 cherry pick / git revert 交互与接入。
import assert from "node:assert/strict";
import test from "node:test";
import { hudClient, moduleOf, nodes, settled } from "./helpers/client-harness.mjs";

const textOf = (node) => (typeof node === "string" ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(""));
const settleAll = async (count = 8) => { for (let index = 0; index < count; index += 1) await settled(); };

function mountGraphFixture(extraRespond = null, options = {}) {
  const hash = "a".repeat(40);
  const commit = options.commit ?? { hash, subject: "First", message: "First", date: "now", refs: [{ kind: "head", text: "HEAD" }] };
  const commits = options.commits ?? [commit];
  const client = hudClient({
    current: "fixture",
    state: { current: "fixture", byId: { fixture: { cwd: "/repo", updatedAt: 2 } } },
    workspaces: [{ path: "/repo", title: "repo", updatedAt: 2, sessionIds: ["fixture"] }],
    language: "zh",
    globals: { innerWidth: 1280, innerHeight: 800 },
    respond: async (request) => {
      if (request.url.endsWith("/git/graph")) return { ok: true, commits, currentBranch: "main", hasMore: false };
      if (request.url.endsWith("/git/reset-status")) return { ok: true, allowed: false, code: "current-head" };
      if (request.url.endsWith("/git/merge-options")) {
        return { ok: true, current: { branch: "main", isMain: true, dirty: false }, sourceAvailable: true, targets: [], main: { path: "/repo", branch: "main", available: false, reason: "main-current" } };
      }
      if (extraRespond !== null) {
        const body = await extraRespond(request);
        if (body !== undefined) return body;
      }
      return { ok: true };
    },
  });
  return { client, commit, hash };
}

async function openGraphRender(client) {
  const git = moduleOf(client.panel(), "GitModule");
  const render = client.mount({ ...git, props: { ...git.props, fold: false, git: { isRepo: true, branch: "main", files: [] }, onGit() {} } });
  const graphButton = nodes(render()).find((node) => node?.type === "button" && node.props.title === "git 图谱");
  assert.ok(graphButton, "Git 模块提供 git 图谱按钮");
  graphButton.props.onClick();
  await settleAll();
  const graphModule = moduleOf(render(), "GitGraphView");
  assert.ok(graphModule, "Git graph 已打开");
  return { graphModule, zh: client.dictionaries[0].zh };
}

const menuItems = (tree) => nodes(tree).filter((node) => node?.type === "button" && node.props?.role === "menuitem");

async function openCommitMenu(graph) {
  const row = nodes(graph()).find((node) => node?.props?.className === "hud-git-head");
  assert.ok(row, "提交行存在");
  row.props.onContextMenu({ preventDefault() {}, clientX: 220, clientY: 210 });
  await settleAll(4);
  return graph();
}

const menuOpen = (tree) => nodes(tree).some((node) => typeof node?.props?.className === "string" && node.props.className.includes("hud-git-graph-menu"));

test("Git graph 右键菜单按分组展示 cherry pick 与 git revert，点击调用操作并关闭菜单", async () => {
  const { client, hash } = mountGraphFixture();
  const { graphModule, zh } = await openGraphRender(client);
  const picked = [];
  const reverted = [];
  const graph = client.mount({
    ...graphModule,
    props: {
      ...graphModule.props,
      onCherryPick: async (commit) => { picked.push(commit.hash); },
      onRevertCommit: async (commit) => { reverted.push(commit.hash); },
    },
  });

  let tree = await openCommitMenu(graph);
  let items = menuItems(tree);
  assert.deepEqual(items.map(textOf), [
    zh.copyShortHash, zh.copyFullHash, zh.copyMessage,
    zh.gitMergeInto.replace("{branch}", "main"),
    "cherry pick",
    zh.gitBranchCreateHere,
    "git revert",
    zh.gitResetSoft, zh.gitResetMixed, zh.gitResetHard,
  ], "cherry pick 位于合并与创建分支之间，git revert 位于 reset 分组上方");
  const cherry = items.find((item) => textOf(item) === "cherry pick");
  const revert = items.find((item) => textOf(item) === "git revert");
  const iconsOf = (item) => nodes(item).filter((node) => typeof node?.type === "function" && node.type.name === "Icon").map((node) => node.props.name);
  assert.deepEqual(iconsOf(cherry), ["cherry-pick"], "cherry pick 使用专用图标");
  assert.deepEqual(iconsOf(revert), ["revert"], "git revert 使用 reset 分组图标");
  assert.equal(cherry.props.disabled, false);
  assert.equal(revert.props.disabled, false);

  cherry.props.onClick();
  await settleAll(2);
  assert.deepEqual(picked, [hash]);
  assert.equal(menuOpen(graph()), false, "点击 cherry pick 后菜单关闭");

  tree = await openCommitMenu(graph);
  items = menuItems(tree);
  const revertAgain = items.find((item) => textOf(item) === "git revert");
  revertAgain.props.onClick();
  await settleAll(2);
  assert.deepEqual(reverted, [hash]);
  assert.equal(menuOpen(graph()), false, "点击 git revert 后菜单关闭");
});

test("Git graph cherry pick 与 git revert 在 Git 操作进行中或游离 HEAD 时置灰", async () => {
  const { client } = mountGraphFixture();
  const { graphModule, zh } = await openGraphRender(client);
  const cases = [
    [{ allowed: false, code: "operation-in-progress" }, zh.gitOperationInProgress],
    [{ allowed: false, code: "detached-head" }, zh.gitCurrentBranchRequired],
  ];
  for (const [status, title] of cases) {
    const graph = client.mount({
      ...graphModule,
      props: { ...graphModule.props, onCherryPick() {}, onRevertCommit() {}, onResetStatus: async () => status },
    });
    const items = menuItems(await openCommitMenu(graph));
    const cherry = items.find((item) => textOf(item) === "cherry pick");
    const revert = items.find((item) => textOf(item) === "git revert");
    assert.ok(cherry && revert);
    assert.equal(cherry.props.disabled, true, "状态受限时 cherry pick 置灰");
    assert.equal(revert.props.disabled, true, "状态受限时 git revert 置灰");
    assert.equal(cherry.props.title, title);
    assert.equal(revert.props.title, title);
  }
});

test("Git graph 菜单操作接入 GitModule：发送宿主请求并刷新图谱", async () => {
  const { client, hash } = mountGraphFixture(async (request) => {
    if (request.url.endsWith("/git/cherry-pick")) return { ok: true, refreshRequired: true, empty: false };
    if (request.url.endsWith("/git/revert")) return { ok: true, refreshRequired: true, empty: false };
    return undefined;
  });
  const { graphModule } = await openGraphRender(client);
  const graph = client.mount(graphModule);
  const graphCalls = () => client.calls.filter((call) => call.url.endsWith("/git/graph")).length;

  let tree = await openCommitMenu(graph);
  const cherry = menuItems(tree).find((item) => textOf(item) === "cherry pick");
  const beforeCherry = graphCalls();
  cherry.props.onClick();
  await settleAll(12);
  const cherryCall = client.calls.find((call) => call.url.endsWith("/git/cherry-pick"));
  assert.ok(cherryCall, "菜单点击发送 git/cherry-pick");
  assert.equal(cherryCall.payload.commit, hash);
  assert.equal(cherryCall.payload.sessionId, "fixture");
  assert.equal(cherryCall.payload.cwd, "/repo");
  assert.equal(cherryCall.payload.deferSnapshot, true);
  assert.ok(graphCalls() > beforeCherry, "cherry pick 成功后刷新图谱");

  tree = await openCommitMenu(graph);
  const revert = menuItems(tree).find((item) => textOf(item) === "git revert");
  const beforeRevert = graphCalls();
  revert.props.onClick();
  await settleAll(12);
  const revertCall = client.calls.find((call) => call.url.endsWith("/git/revert"));
  assert.ok(revertCall, "菜单点击发送 git/revert");
  assert.equal(revertCall.payload.commit, hash);
  assert.equal(revertCall.payload.sessionId, "fixture");
  assert.equal(revertCall.payload.cwd, "/repo");
  assert.equal(revertCall.payload.deferSnapshot, true);
  assert.ok(graphCalls() > beforeRevert, "git revert 成功后刷新图谱");
});

test("Git graph 合并提交：git revert 置灰并说明原因，cherry pick 与普通提交 revert 不受影响", async () => {
  const merge = { hash: "c".repeat(40), subject: "Merge", message: "Merge", date: "now", parents: ["a".repeat(40), "b".repeat(40)], refs: [] };
  const { client } = mountGraphFixture(null, { commit: merge });
  const { graphModule, zh } = await openGraphRender(client);
  const reverted = [];
  const picked = [];
  const graph = client.mount({ ...graphModule, props: { ...graphModule.props, onCherryPick: async (commit) => { picked.push(commit.hash); }, onRevertCommit: async (commit) => { reverted.push(commit.hash); } } });
  const tree = await openCommitMenu(graph);
  const items = menuItems(tree);
  const cherry = items.find((item) => textOf(item) === "cherry pick");
  const revert = items.find((item) => textOf(item) === "git revert");
  assert.equal(cherry.props.disabled, false, "cherry pick 不因合并提交置灰");
  assert.equal(revert.props.disabled, true, "合并提交的 git revert 置灰");
  assert.equal(revert.props.title, zh.gitMergeCommitUnsupported, "置灰项说明合并提交不受支持");
  revert.props.onClick();
  await settleAll(2);
  assert.deepEqual(reverted, [], "置灰的 git revert 不执行操作");
  assert.equal(menuOpen(graph()), true, "点击置灰项不关闭菜单");
  cherry.props.onClick();
  await settleAll(2);
  assert.deepEqual(picked, [merge.hash], "合并提交仍可 cherry pick");
});
