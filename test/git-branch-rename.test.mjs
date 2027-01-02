// dsh-awesome-hud — v0.29.0：分支菜单行内重命名（宿主真实 Git 路由）。
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHarness, createRepo, cleanupRepo, gitIn } from "./helpers/host-harness.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test("重命名当前分支：更新 HEAD 与分支引用，提交保持不变", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-branch-rename-current-");
  try {
    const before = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    const { call } = createHarness(repo);
    const body = await call("git/rename-branch", { branch: "main", nextBranch: "trunk" });
    assert.equal(body.status, 200, JSON.stringify(body));
    assert.equal(body.branch, "trunk", "快照返回新的当前分支名");
    assert.equal((await gitIn(repo, ["symbolic-ref", "--short", "HEAD"])).trim(), "trunk");
    assert.equal((await gitIn(repo, ["rev-parse", "HEAD"])).trim(), before, "重命名不改变提交");
    const list = (await gitIn(repo, ["for-each-ref", "--format=%(refname:short)", "refs/heads"])).split("\n").filter(Boolean);
    assert.deepEqual(list, ["trunk"]);
  } finally { await cleanupRepo(repo); }
});

test("重命名其他工作树已检出的分支：同步该工作树 HEAD，不切换当前工作区", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-branch-rename-wt-");
  const wt = join(repo, "wt-one");
  try {
    await gitIn(repo, ["worktree", "add", "-b", "wt-one", wt]);
    const { call } = createHarness(repo);
    const body = await call("git/rename-branch", { branch: "wt-one", nextBranch: "wt-renamed" });
    assert.equal(body.status, 200, JSON.stringify(body));
    assert.equal((await gitIn(wt, ["symbolic-ref", "--short", "HEAD"])).trim(), "wt-renamed", "工作树的检出分支跟随改名");
    assert.equal((await gitIn(repo, ["symbolic-ref", "--short", "HEAD"])).trim(), "main", "当前工作区保持原分支");
    const list = (await gitIn(repo, ["for-each-ref", "--format=%(refname:short)", "refs/heads"])).split("\n").filter(Boolean);
    assert.ok(list.includes("wt-renamed"));
    assert.equal(list.includes("wt-one"), false);
  } finally { await cleanupRepo(repo); }
});

test("重命名分支的非法输入：不存在 404、重名 400、同名 400、非法名 400", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-branch-rename-errors-");
  try {
    await gitIn(repo, ["branch", "taken"]);
    const { call } = createHarness(repo);
    const missing = await call("git/rename-branch", { branch: "no-such", nextBranch: "other" });
    assert.equal(missing.status, 404);
    assert.match(missing.error, /不存在/);
    const duplicate = await call("git/rename-branch", { branch: "main", nextBranch: "taken" });
    assert.equal(duplicate.status, 400);
    assert.match(duplicate.error, /已存在/);
    const same = await call("git/rename-branch", { branch: "main", nextBranch: "main" });
    assert.equal(same.status, 400);
    assert.match(same.error, /相同/);
    const invalid = await call("git/rename-branch", { branch: "main", nextBranch: "bad name" });
    assert.equal(invalid.status, 400);
    assert.match(invalid.error, /分支名/);
  } finally { await cleanupRepo(repo); }
});

test("空仓库可重命名尚未提交的当前分支", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-branch-rename-empty-", { seed: false });
  try {
    const { call } = createHarness(repo);
    const body = await call("git/rename-branch", { branch: "main", nextBranch: "trunk" });
    assert.equal(body.status, 200, JSON.stringify(body));
    assert.equal((await gitIn(repo, ["symbolic-ref", "--short", "HEAD"])).trim(), "trunk");
  } finally { await cleanupRepo(repo); }
});

test("宿主只用 git branch -m 重命名，不执行切换检出", async () => {
  const host = await readFile(join(root, "lib/index.js"), "utf8");
  const start = host.indexOf('async "git/rename-branch"(payload)');
  assert.ok(start >= 0, "git/rename-branch 缺失");
  const body = host.slice(start, start + 1800);
  assert.match(body, /\["branch", "-m", branch, nextBranch\]/);
  assert.doesNotMatch(body, /"checkout"/);
  assert.match(body, /sanitizeGitBranch\(payload\?\.branch\)/);
  assert.match(body, /sanitizeGitBranch\(payload\?\.nextBranch\)/);
});
