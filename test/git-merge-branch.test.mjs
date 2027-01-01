// dsh-awesome-hud — 不切换分支的分支合并（宿主路由与真实 Git 回归）
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHarness, createRepo, cleanupRepo, gitIn } from "./helpers/host-harness.mjs";

async function makeFixture() {
  const root = await createRepo("hud-merge-");
  const base = await mkdtemp(join(tmpdir(), "hud-merge-wt-"));
  const devWorktree = join(base, "dev");
  await gitIn(root, ["checkout", "-q", "-b", "dev"]);
  await writeFile(join(root, "docs/a.md"), "dev\n");
  await writeFile(join(root, "dev.txt"), "dev\n");
  await gitIn(root, ["add", "-A"]);
  await gitIn(root, ["commit", "-qm", "dev work"]);
  await gitIn(root, ["checkout", "-q", "main"]);
  await writeFile(join(root, "main.txt"), "main\n");
  await gitIn(root, ["add", "-A"]);
  await gitIn(root, ["commit", "-qm", "main work"]);
  await gitIn(root, ["branch", "side", "main"]);
  await gitIn(root, ["checkout", "-q", "-b", "side-conflict", "main"]);
  await writeFile(join(root, "docs/a.md"), "side conflict\n");
  await gitIn(root, ["add", "-A"]);
  await gitIn(root, ["commit", "-qm", "side conflict"]);
  await gitIn(root, ["checkout", "-q", "main"]);
  await gitIn(root, ["worktree", "add", "-q", devWorktree, "dev"]);
  return { root, base, devWorktree };
}

async function cleanup(fixture) {
  await cleanupRepo(fixture.root);
  await cleanupRepo(fixture.base);
}

async function worktreeCount(cwd) {
  const raw = await gitIn(cwd, ["worktree", "list", "--porcelain"]);
  return raw.split("\n").filter((line) => line.startsWith("worktree ")).length;
}

const branchOf = async (cwd) => (await gitIn(cwd, ["rev-parse", "--abbrev-ref", "HEAD"])).trim();
const headOf = async (cwd) => (await gitIn(cwd, ["rev-parse", "HEAD"])).trim();

test("git/merge-options：列出本地分支、当前分支与主目录是否可用", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  const { call } = createHarness(fixture.devWorktree);
  const body = await call("git/merge-options");
  assert.equal(body.status, 200);
  assert.equal(body.current.branch, "dev");
  assert.equal(body.current.isMain, false);
  assert.equal(body.current.dirty, false);
  assert.equal(body.sourceAvailable, true);
  assert.ok(body.targets.some((item) => item.name === "main" && item.available === true && item.worktree?.main === true));
  assert.ok(body.targets.some((item) => item.name === "side" && item.available === true && item.worktree === null));
  const current = body.targets.find((item) => item.name === "dev");
  assert.equal(current.available, false);
  assert.equal(current.reason, "current-branch");
  assert.equal(body.main.branch, "main");
  assert.equal(body.main.available, true);
  assert.equal(await realpath(body.main.path), await realpath(fixture.root));
});

test("工作树会话不切分支：把 dev 合并到主目录 main，并刷新主目录快照缓存", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  const sessions = { get: (id) => ({ dev: { header: { cwd: fixture.devWorktree } }, main: { header: { cwd: fixture.root } } }[id]) };
  const { call } = createHarness(fixture.devWorktree, { sessions });
  const before = await call("git", { sessionId: "main", cwd: fixture.root });
  assert.equal(before.status, 200);
  assert.equal(before.head, await headOf(fixture.root));
  const merged = await call("git/merge-branch", { sessionId: "dev", cwd: fixture.devWorktree, branch: "main", toMain: true, deferSnapshot: true });
  assert.equal(merged.status, 200, JSON.stringify(merged));
  assert.equal(merged.ok, true);
  assert.equal(merged.refreshRequired, true);
  assert.equal(merged.sourceBranch, "dev");
  assert.equal(merged.targetBranch, "main");
  assert.equal(merged.toMain, true);
  assert.equal(merged.upToDate, false);
  assert.equal(merged.temporary, false);
  assert.equal(await branchOf(fixture.devWorktree), "dev");
  assert.equal(await branchOf(fixture.root), "main");
  assert.equal(await readFile(join(fixture.root, "dev.txt"), "utf8"), "dev\n");
  assert.equal(await readFile(join(fixture.root, "main.txt"), "utf8"), "main\n");
  assert.equal(await readFile(join(fixture.devWorktree, "docs/a.md"), "utf8"), "dev\n");
  const parents = (await gitIn(fixture.root, ["log", "-1", "--format=%P", "main"])).trim().split(" ");
  assert.equal(parents.length, 2, "分叉历史应生成合并提交");
  assert.equal(await worktreeCount(fixture.root), 2);
  const after = await call("git", { sessionId: "main", cwd: fixture.root });
  assert.equal(after.head, await headOf(fixture.root));
  assert.notEqual(after.head, before.head, "目标工作树的缓存必须失效并读到新 HEAD");
  assert.equal(after.changedCount, 0);
  const again = await call("git/merge-branch", { sessionId: "dev", cwd: fixture.devWorktree, branch: "main", toMain: true, deferSnapshot: true });
  assert.equal(again.status, 200, JSON.stringify(again));
  assert.equal(again.upToDate, true, "已包含当前分支时返回 upToDate");
});

test("通用目标：当前 main 可合并到工作树中的 dev，主目录不切换分支", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  const { call } = createHarness(fixture.root);
  const mainHead = await headOf(fixture.root);
  const merged = await call("git/merge-branch", { branch: "dev", deferSnapshot: true });
  assert.equal(merged.status, 200, JSON.stringify(merged));
  assert.equal(merged.sourceBranch, "main");
  assert.equal(merged.targetBranch, "dev");
  assert.equal(merged.temporary, false);
  assert.equal(await branchOf(fixture.root), "main");
  assert.equal(await headOf(fixture.root), mainHead, "当前 main 不应前移");
  assert.equal(await branchOf(fixture.devWorktree), "dev");
  assert.equal(await readFile(join(fixture.devWorktree, "main.txt"), "utf8"), "main\n");
  assert.equal(await worktreeCount(fixture.root), 2);
});

test("未检出的目标分支使用临时工作树完成合并并自动清理", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  const { call } = createHarness(fixture.devWorktree);
  const mainHead = await headOf(fixture.root);
  const merged = await call("git/merge-branch", { branch: "side", deferSnapshot: true });
  assert.equal(merged.status, 200, JSON.stringify(merged));
  assert.equal(merged.temporary, true);
  assert.equal(merged.targetPath, null);
  assert.equal(merged.sourceBranch, "dev");
  assert.equal(merged.targetBranch, "side");
  assert.equal(merged.cleanupWarning, undefined);
  assert.equal(await headOf(fixture.root), mainHead, "当前会话与主目录都未切换或前移");
  assert.equal(await branchOf(fixture.devWorktree), "dev");
  assert.equal(await readFile(join(fixture.devWorktree, "docs/a.md"), "utf8"), "dev\n");
  const sideHead = (await gitIn(fixture.root, ["rev-parse", "side"])).trim();
  assert.notEqual(sideHead, mainHead);
  assert.equal(await readFile(join(fixture.root, "dev.txt"), "utf8").catch(() => ""), "", "主目录文件不应出现 dev 的内容");
  const tree = await gitIn(fixture.root, ["ls-tree", "--name-only", "side"]);
  assert.match(tree, /dev\.txt/);
  assert.match(tree, /main\.txt/);
  assert.equal(await worktreeCount(fixture.root), 2, "临时工作树应自动清理");
});

test("目标工作树有未提交修改时置灰并拒绝执行", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  await writeFile(join(fixture.root, "main.txt"), "main dirty\n");
  const { call } = createHarness(fixture.devWorktree);
  const options = await call("git/merge-options");
  assert.equal(options.status, 200);
  assert.equal(options.main.available, false);
  assert.equal(options.main.reason, "main-dirty");
  const target = options.targets.find((item) => item.name === "main");
  assert.equal(target.available, false);
  assert.equal(target.reason, "target-dirty");
  const head = await headOf(fixture.root);
  const refused = await call("git/merge-branch", { branch: "main", toMain: true, deferSnapshot: true });
  assert.equal(refused.status, 409);
  assert.equal(refused.code, "main-dirty");
  assert.ok(Array.isArray(refused.files) && refused.files.includes("main.txt"));
  assert.equal(await headOf(fixture.root), head);
});

test("临时工作树合并冲突时列出文件、自动回滚并清理临时工作树", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  const { call } = createHarness(fixture.devWorktree);
  const before = (await gitIn(fixture.root, ["rev-parse", "side-conflict"])).trim();
  const merged = await call("git/merge-branch", { branch: "side-conflict", deferSnapshot: true });
  assert.equal(merged.status, 409);
  assert.equal(merged.code, "merge-conflict");
  assert.ok(merged.files.includes("docs/a.md"));
  assert.equal((await gitIn(fixture.root, ["rev-parse", "side-conflict"])).trim(), before);
  assert.equal(await worktreeCount(fixture.root), 2, "冲突回滚后临时工作树仍需清理");
  const list = await gitIn(fixture.root, ["worktree", "list", "--porcelain"]);
  assert.doesNotMatch(list, /dsh-hud-merge-/);
  assert.equal(await branchOf(fixture.devWorktree), "dev");
  assert.equal(await readFile(join(fixture.devWorktree, "docs/a.md"), "utf8"), "dev\n");
});

test("游离 HEAD、自合并、缺失分支与目标变化均返回结构化错误", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  const { call } = createHarness(fixture.devWorktree);
  const same = await call("git/merge-branch", { branch: "dev", deferSnapshot: true });
  assert.equal(same.status, 409);
  assert.equal(same.code, "same-branch");
  const missing = await call("git/merge-branch", { branch: "no-such", deferSnapshot: true });
  assert.equal(missing.status, 404);
  assert.equal(missing.code, "branch-missing");
  await gitIn(fixture.root, ["checkout", "-q", "-b", "other", "main"]);
  const changed = await call("git/merge-branch", { branch: "main", toMain: true, deferSnapshot: true });
  assert.equal(changed.status, 409);
  assert.equal(changed.code, "target-changed");
  await gitIn(fixture.root, ["checkout", "-q", "main"]);
  await gitIn(fixture.devWorktree, ["checkout", "-q", "--detach"]);
  const options = await call("git/merge-options");
  assert.equal(options.current.branch, null);
  assert.equal(options.sourceAvailable, false);
  assert.equal(options.sourceReason, "detached-head");
  const detached = await call("git/merge-branch", { branch: "main", deferSnapshot: true });
  assert.equal(detached.status, 409);
  assert.equal(detached.code, "detached-head");
});

test("git/graph 给已检出分支附带工作树或主仓库位置", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  const { call } = createHarness(fixture.devWorktree);
  const graph = await call("git/graph", { offset: 0 });
  assert.equal(graph.status, 200, JSON.stringify(graph));
  const refs = graph.commits.flatMap((commit) => commit.refs);
  const devRef = refs.find((ref) => ref.kind === "branch" && ref.text === "dev");
  assert.ok(devRef?.worktree, "工作树分支应附带检出位置");
  assert.equal(devRef.worktree.main, false);
  assert.equal(await realpath(devRef.worktree.path), await realpath(fixture.devWorktree));
  const mainRef = refs.find((ref) => ref.kind === "branch" && ref.text === "main");
  assert.ok(mainRef?.worktree, "主目录分支应附带检出位置");
  assert.equal(mainRef.worktree.main, true);
  assert.equal(await realpath(mainRef.worktree.path), await realpath(fixture.root));
  const sideRef = refs.find((ref) => ref.kind === "branch" && ref.text === "side");
  assert.ok(sideRef);
  assert.equal(sideRef.worktree, undefined, "未检出分支不附带位置");
});
