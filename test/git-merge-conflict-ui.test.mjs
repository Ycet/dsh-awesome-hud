// dsh-awesome-hud — v0.29.0：Git 合并冲突弹窗与解决提示词预填。
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHarness, createRepo, cleanupRepo, gitIn } from "./helpers/host-harness.mjs";
import { clientSource, hudClient, moduleOf, nodes, settled } from "./helpers/client-harness.mjs";

const textOf = (node) => (typeof node === "string" ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(""));
const settleAll = async (count = 10) => { for (let index = 0; index < count; index += 1) await settled(); };
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(predicate, timeoutMs = 6000) {
  const started = Date.now();
  for (;;) {
    const value = await predicate();
    if (value) return value;
    if (Date.now() - started > timeoutMs) throw new Error("waitFor timeout");
    await delay(15);
  }
}
const pathShown = (text, root) => text.includes(root) || text.includes(root.replace(/^\/var\//, "/private/var/"));
const findConflict = (render) => nodes(render()).find((node) => node?.props?.["data-hud-dialog"] === "merge-conflict");

async function makeFixture() {
  const root = await createRepo("hud-conflict-ui-");
  const base = await mkdtemp(join(tmpdir(), "hud-conflict-ui-wt-"));
  const featureDir = join(base, "feature");
  await gitIn(root, ["checkout", "-q", "-b", "feature"]);
  await writeFile(join(root, "tracked.txt"), "feature\n");
  await gitIn(root, ["add", "-A"]);
  await gitIn(root, ["commit", "-qm", "feature conflict"]);
  await gitIn(root, ["checkout", "-q", "main"]);
  await writeFile(join(root, "tracked.txt"), "main\n");
  await gitIn(root, ["add", "-A"]);
  await gitIn(root, ["commit", "-qm", "main conflict"]);
  await gitIn(root, ["worktree", "add", "-q", featureDir, "feature"]);
  return { root, base, featureDir };
}
async function cleanup(fixture) {
  await cleanupRepo(fixture.root);
  await cleanupRepo(fixture.base);
}

test("合并到主目录冲突：弹窗列出文件，放弃保持回滚，解决只预填当前会话输入框", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  const harness = createHarness(fixture.featureDir);
  const drafts = [];
  const state = { current: "fixture", byId: { fixture: { cwd: fixture.featureDir, updatedAt: 2, displayTitle: "Session" } } };
  const client = hudClient({
    current: "fixture",
    state,
    workspaces: [{ workspaceId: "w1", path: fixture.featureDir, title: "test", updatedAt: 2, sessionIds: ["fixture"] }],
    language: "zh",
    globals: { innerWidth: 1280, innerHeight: 800 },
    extraServices: {
      sessions: { list: { getSnapshot: () => state, subscribe: () => () => {} }, scope: (id) => (id === "fixture" ? { sessionId: "fixture" } : undefined) },
      conversation: { input: { for: () => ({ state: { getSnapshot: () => ({ draft: "", phase: "idle" }) }, setDraft: (value) => drafts.push(value), focus() {} }) } },
    },
    respond: async ({ url, payload }) => harness.call(url.split("/api/")[1], payload),
  });
  const element = moduleOf(client.panel(), "GitModule");
  const snapshot = await harness.call("git");
  const render = client.mount({ ...element, props: { ...element.props, fold: false, git: snapshot, onGit() {}, sendSessionId: "fixture" } });

  const openMergeToMain = async () => {
    const branchRow = nodes(render()).find((node) => node?.type === "button" && node?.props?.className === "hud-git-branch-row");
    assert.ok(branchRow, "分支行存在");
    branchRow.props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: () => ({ bottom: 80, left: 20 }) } });
    const footerNode = () => {
      const menu = nodes(render()).find((node) => node?.props?.className === "hud-branch-menu");
      return menu === undefined ? undefined : nodes(menu).find((node) => node?.props?.className?.includes?.("hud-branch-merge-main"));
    };
    await waitFor(() => footerNode()?.props.disabled === false);
    footerNode().props.onClick({ stopPropagation() {} });
    const mergeModal = () => nodes(render()).find((node) => node?.props?.["data-hud-dialog"] === "merge-branch");
    await waitFor(mergeModal);
    const confirm = nodes(mergeModal()).find((node) => node?.props?.className === "hud-btn-small hud-git-merge-submit");
    assert.ok(confirm);
    await confirm.props.onClick();
  };

  await openMergeToMain();
  await waitFor(() => findConflict(render));
  const first = findConflict(render);
  const firstText = textOf(first);
  assert.match(firstText, /feature\s*→\s*main/);
  assert.match(firstText, /已自动回滚/);
  assert.match(firstText, /tracked\.txt/, "冲突弹窗列出冲突文件");
  assert.equal(nodes(render()).some((node) => node?.props?.["data-hud-dialog"] === "merge-branch"), false, "确认框由冲突弹窗替换");
  assert.match(clientSource, /if \(error\?\.code === "merge-conflict"\) \{\s*\/\/ v0\.29\.0/, "分支合并冲突走弹窗而非 toast");

  const abandon = nodes(first).find((node) => node?.type === "button" && textOf(node) === "放弃合并");
  assert.ok(abandon, "弹窗提供放弃合并按钮");
  abandon.props.onClick({ stopPropagation() {} });
  await waitFor(() => !findConflict(render));
  assert.deepEqual(drafts, [], "放弃合并不写入输入框");
  assert.equal(await readFile(join(fixture.root, "tracked.txt"), "utf8"), "main\n");
  assert.equal(await readFile(join(fixture.featureDir, "tracked.txt"), "utf8"), "feature\n");
  assert.equal((await gitIn(fixture.root, ["status", "--porcelain"])).trim(), "", "主目录保持回滚后的干净状态");
  assert.equal((await gitIn(fixture.featureDir, ["status", "--porcelain"])).trim(), "", "工作树保持干净");
  await assert.rejects(gitIn(fixture.root, ["rev-parse", "--verify", "-q", "MERGE_HEAD"]), "没有遗留进行中的合并");

  await openMergeToMain();
  await waitFor(() => findConflict(render));
  const resolve = nodes(findConflict(render)).find((node) => node?.type === "button" && textOf(node) === "解决冲突");
  assert.ok(resolve, "弹窗提供解决冲突按钮");
  resolve.props.onClick({ stopPropagation() {} });
  await waitFor(() => drafts.length === 1);
  await waitFor(() => !findConflict(render));
  const prompt = drafts[0];
  assert.match(prompt, /分支「feature」/);
  assert.match(prompt, /分支「main」/);
  assert.match(prompt, /tracked\.txt/);
  assert.match(prompt, /已自动回滚/);
  assert.match(prompt, /重新执行合并/);
  assert.match(prompt, /双方原有意图/);
  assert.match(prompt, /清除冲突标记/);
  assert.match(prompt, /git add/);
  assert.match(prompt, /完成合并提交/);
  assert.ok(pathShown(prompt, fixture.root), "提示词包含目标工作树路径");
  assert.equal(await readFile(join(fixture.root, "tracked.txt"), "utf8"), "main\n", "预填提示词不自动执行合并");
  assert.equal(client.calls.some((call) => call.url.endsWith("/git/merge-abort")), false, "放弃合并不重复调用 abort");
});

function mountMockGit(options = {}) {
  const hash = "b".repeat(40);
  const drafts = [];
  const state = { current: "fixture", byId: { fixture: { cwd: "/repo", updatedAt: 2, displayTitle: "Session" } } };
  const phase = options.phase ?? "idle";
  const services = {};
  if (options.composer !== false) {
    services.sessions = { list: { getSnapshot: () => state, subscribe: () => () => {} }, scope: () => ({ sessionId: "fixture" }) };
    services.conversation = { input: { for: () => ({ state: { getSnapshot: () => ({ draft: options.draft ?? "", phase }) }, setDraft: (value) => drafts.push(value), focus() {} }) } };
  }
  const client = hudClient({
    current: "fixture",
    state,
    workspaces: [{ workspaceId: "w1", path: "/repo", title: "repo", updatedAt: 2, sessionIds: ["fixture"] }],
    language: "zh",
    globals: { innerWidth: 1280, innerHeight: 800 },
    extraServices: services,
    respond: async (request) => {
      if (request.url.endsWith("/git/graph")) return { ok: true, commits: [{ hash, subject: "Main change", message: "Main change", date: "now", refs: [{ kind: "head", text: "HEAD" }] }], currentBranch: "dev", hasMore: false };
      if (request.url.endsWith("/git/reset-status")) return { ok: true, allowed: false, code: "current-head" };
      if (options.cherryPickConflict === true && request.url.endsWith("/git/cherry-pick")) return { ok: false, code: "cherry-pick-conflict", error: "conflict", files: ["src/a.js", "docs/b.md"] };
      if (request.url.endsWith("/git/merge-commit")) return { ok: false, code: "merge-conflict", error: "conflict", files: ["src/a.js", "docs/b.md"] };
      return { ok: true };
    },
  });
  const element = moduleOf(client.panel(), "GitModule");
  const render = client.mount({ ...element, props: { ...element.props, fold: false, git: { isRepo: true, branch: "dev", head: hash, files: [] }, onGit() {}, sendSessionId: "fixture" } });
  return { client, render, drafts, hash };
}

test("提交合并冲突：Git graph 右键合并打开弹窗，解决提示词追加到现有草稿且不自动发送", async () => {
  const { client, render, drafts, hash } = mountMockGit({ draft: "已有草稿" });
  const graphButton = nodes(render()).find((node) => node?.type === "button" && node?.props?.title === "git 图谱");
  graphButton.props.onClick();
  await settleAll();
  const graph = client.mount(moduleOf(render(), "GitGraphView"));
  const openMenu = async () => {
    const row = nodes(graph()).find((node) => node?.props?.className === "hud-git-head");
    assert.ok(row);
    row.props.onContextMenu({ preventDefault() {}, stopPropagation() {}, clientX: 220, clientY: 210 });
    await settleAll(4);
    return graph();
  };
  let tree = await openMenu();
  const mergeItem = nodes(tree).find((node) => node?.type === "button" && node?.props?.role === "menuitem" && textOf(node) === "合并至「dev」");
  assert.ok(mergeItem, "提交右键菜单提供合并项");
  mergeItem.props.onClick({ stopPropagation() {} });
  const confirm = nodes(graph()).find((node) => node?.type === "button" && node?.props?.className === "hud-git-menu-confirm");
  assert.ok(confirm, "合并项支持二次确认");
  confirm.props.onClick({ stopPropagation() {} });
  await waitFor(() => findConflict(render));
  const modal = findConflict(render);
  const modalText = textOf(modal);
  assert.match(modalText, /bbbbbbb/);
  assert.match(modalText, /dev/);
  assert.match(modalText, /src\/a\.js/);
  assert.match(modalText, /docs\/b\.md/);
  assert.match(modalText, /放弃合并/);
  assert.match(modalText, /解决冲突/);
  assert.equal(client.calls.some((call) => call.url.endsWith("/handoff")), false);
  const mergeCall = client.calls.find((call) => call.url.endsWith("/git/merge-commit"));
  assert.equal(mergeCall.payload.commit, hash);
  const resolve = nodes(modal).find((node) => node?.type === "button" && textOf(node) === "解决冲突");
  resolve.props.onClick({ stopPropagation() {} });
  await waitFor(() => drafts.length === 1);
  await waitFor(() => !findConflict(render));
  assert.equal(nodes(render()).some((node) => node?.props?.["data-hud-dialog"] === "graph"), false, "解决冲突后关闭 Git 图谱弹窗");
  const prompt = drafts[0];
  assert.ok(prompt.startsWith("已有草稿 "), "保留并追加现有草稿");
  assert.ok(prompt.includes(`git merge ${hash}`), "提示词指示重新执行同一次合并");
  assert.match(prompt, /src\/a\.js/);
  assert.match(prompt, /docs\/b\.md/);
  assert.match(prompt, /git add/);
  assert.match(prompt, /完成合并提交/);
  assert.equal(client.calls.some((call) => call.url.includes("/send")), false, "只填入草稿，不自动发送");
  assert.equal(client.calls.some((call) => call.url.endsWith("/git/merge-abort")), false);
});

test("解决冲突预填失败时保留弹窗与冲突文件，不关闭也不清空输入", async () => {
  const { client, render, drafts } = mountMockGit({ phase: "submitting" });
  const graphButton = nodes(render()).find((node) => node?.type === "button" && node?.props?.title === "git 图谱");
  graphButton.props.onClick();
  await settleAll();
  const graph = client.mount(moduleOf(render(), "GitGraphView"));
  const row = nodes(graph()).find((node) => node?.props?.className === "hud-git-head");
  row.props.onContextMenu({ preventDefault() {}, stopPropagation() {}, clientX: 220, clientY: 210 });
  await settleAll(4);
  const mergeItem = nodes(graph()).find((node) => node?.type === "button" && node?.props?.role === "menuitem" && textOf(node) === "合并至「dev」");
  mergeItem.props.onClick({ stopPropagation() {} });
  nodes(graph()).find((node) => node?.type === "button" && node?.props?.className === "hud-git-menu-confirm").props.onClick({ stopPropagation() {} });
  await waitFor(() => findConflict(render));
  const resolve = nodes(findConflict(render)).find((node) => node?.type === "button" && textOf(node) === "解决冲突");
  resolve.props.onClick({ stopPropagation() {} });
  await settleAll(12);
  assert.ok(findConflict(render), "预填失败后保留冲突弹窗");
  assert.equal(nodes(render()).some((node) => node?.props?.["data-hud-dialog"] === "graph"), true, "预填失败时不关闭 Git 图谱弹窗");
  assert.deepEqual(drafts, [], "输入框忙碌时不写入草稿");
  const text = textOf(findConflict(render));
  assert.match(text, /src\/a\.js/);
  assert.match(text, /docs\/b\.md/);
  assert.ok(client.calls.some((call) => call.url.endsWith("/git/merge-commit")));
});

async function triggerCherryPickConflict(client, render) {
  const graphButton = nodes(render()).find((node) => node?.type === "button" && node?.props?.title === "git 图谱");
  assert.ok(graphButton);
  graphButton.props.onClick();
  await settleAll();
  const graph = client.mount(moduleOf(render(), "GitGraphView"));
  const row = nodes(graph()).find((node) => node?.props?.className === "hud-git-head");
  assert.ok(row);
  row.props.onContextMenu({ preventDefault() {}, stopPropagation() {}, clientX: 220, clientY: 210 });
  await settleAll(4);
  const cherry = nodes(graph()).find((node) => node?.type === "button" && node?.props?.role === "menuitem" && textOf(node) === "cherry pick");
  assert.ok(cherry, "提交右键菜单提供 cherry pick");
  cherry.props.onClick({ stopPropagation() {} });
  await waitFor(() => findConflict(render));
  return findConflict(render);
}

test("cherry pick 冲突：弹窗列出文件与分支，放弃 cherry pick 只关闭且不写草稿", async () => {
  const { client, render, drafts } = mountMockGit({ cherryPickConflict: true });
  const modal = await triggerCherryPickConflict(client, render);
  const modalText = textOf(modal);
  assert.match(modalText, /cherry pick 冲突/);
  assert.match(modalText, /已自动回滚/);
  assert.match(modalText, /bbbbbbb/);
  assert.match(modalText, /dev/);
  assert.match(modalText, /src\/a\.js/);
  assert.match(modalText, /docs\/b\.md/);
  const abandon = nodes(modal).find((node) => node?.type === "button" && textOf(node) === "放弃 cherry pick");
  assert.ok(abandon, "cherry pick 弹窗提供放弃按钮");
  abandon.props.onClick({ stopPropagation() {} });
  await waitFor(() => !findConflict(render));
  assert.deepEqual(drafts, [], "放弃 cherry pick 不写入输入框");
  assert.equal(client.calls.some((call) => call.url.endsWith("/git/cherry-pick")), true);
  assert.equal(client.calls.some((call) => call.url.endsWith("/git/merge-commit")), false);
});

test("cherry pick 冲突：解决提示词追加到现有草稿，要求重新 cherry pick 并完成操作", async () => {
  const { client, render, drafts, hash } = mountMockGit({ cherryPickConflict: true, draft: "已有草稿" });
  const modal = await triggerCherryPickConflict(client, render);
  const resolve = nodes(modal).find((node) => node?.type === "button" && textOf(node) === "解决冲突");
  assert.ok(resolve);
  resolve.props.onClick({ stopPropagation() {} });
  await waitFor(() => drafts.length === 1);
  await waitFor(() => !findConflict(render));
  assert.equal(nodes(render()).some((node) => node?.props?.["data-hud-dialog"] === "graph"), false, "cherry pick 解决冲突后关闭 Git 图谱弹窗");
  const prompt = drafts[0];
  assert.ok(prompt.startsWith("已有草稿 "), "保留并追加现有草稿");
  assert.ok(prompt.includes(`git cherry-pick ${hash}`), "提示词指示重新执行同一次 cherry pick");
  assert.match(prompt, /src\/a\.js/);
  assert.match(prompt, /docs\/b\.md/);
  assert.match(prompt, /原提交意图/);
  assert.match(prompt, /清除冲突标记/);
  assert.match(prompt, /git add/);
  assert.match(prompt, /git cherry-pick --continue/);
  assert.match(prompt, /自动回滚/);
  assert.equal(client.calls.some((call) => call.url.includes("/send")), false, "只填入草稿，不自动发送");
});
test("冲突弹窗在文案键与样式上具备可点击的放弃与解决按钮", () => {
  const css = hudClient().styles.join("\n");
  assert.match(css, /\.hud-git-conflict-modal\{width:min\(440px,calc\(100vw - 40px\)\)\}/);
  assert.match(css, /\.hud-handoff-input::placeholder\{color:var\(--dsw-alias-label-tertiary\)/);
  const { zh, en } = hudClient().dictionaries[0];
  for (const key of ["gitConflictTitle", "gitConflictNotice", "gitConflictFiles", "gitConflictAbandon", "gitConflictResolve", "gitConflictPromptSent", "gitConflictPromptFailed", "gitCherryPickConflictTitle", "gitCherryPickConflictNotice", "gitCherryPickAbandon", "gitConflictPromptCherryPick"]) {
    assert.equal(typeof zh[key], "string", `zh.${key}`);
    assert.equal(typeof en[key], "string", `en.${key}`);
  }
});
