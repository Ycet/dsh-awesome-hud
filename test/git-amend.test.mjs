// dsh-awesome-hud — 提交弹窗「修订上次提交」宿主回归。
import assert from "node:assert/strict";
import test from "node:test";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cleanupRepo, createHarness, createRepo, gitIn } from "./helpers/host-harness.mjs";

test("修订上次提交：暂存变更并入原提交，提交次数、父提交、信息和作者不变", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-amend-");
  try {
    await writeFile(join(root, "tracked.txt"), "two\n");
    await gitIn(root, ["add", "-A"]);
    await gitIn(root, ["commit", "-q", "-m", "feat: second commit\n\nkeep body"]);
    await writeFile(join(root, "tracked.txt"), "three\n");
    await writeFile(join(root, "added.txt"), "new\n");
    await gitIn(root, ["add", "tracked.txt", "added.txt"]);
    // 未暂存改动保留在工作区，不得进入修订后的提交。
    await writeFile(join(root, "docs/a.md"), "unstaged\n");

    const beforeHead = (await gitIn(root, ["rev-parse", "HEAD"])).trim();
    const beforeParent = (await gitIn(root, ["rev-parse", "HEAD^"])).trim();
    const beforeMessage = await gitIn(root, ["log", "-1", "--format=%B"]);
    const beforeAuthor = (await gitIn(root, ["log", "-1", "--format=%an <%ae> %aI"])).trim();
    const beforeCount = (await gitIn(root, ["rev-list", "--count", "HEAD"])).trim();

    const { call } = createHarness(root);
    const amended = await call("git/amend-commit", { message: "不应采用的草稿", deferSnapshot: true });
    assert.equal(amended.status, 200, JSON.stringify(amended));
    assert.equal(amended.refreshRequired, true, "延迟刷新响应与其它 Git 写操作一致");

    const afterHead = (await gitIn(root, ["rev-parse", "HEAD"])).trim();
    assert.notEqual(afterHead, beforeHead, "HEAD 应被改写为新提交对象");
    assert.equal((await gitIn(root, ["rev-parse", "HEAD^"])).trim(), beforeParent, "父提交保持不变");
    assert.equal((await gitIn(root, ["rev-list", "--count", "HEAD"])).trim(), beforeCount, "不创建新提交");
    assert.equal(await gitIn(root, ["log", "-1", "--format=%B"]), beforeMessage, "保留原提交信息");
    assert.equal((await gitIn(root, ["log", "-1", "--format=%an <%ae> %aI"])).trim(), beforeAuthor, "保留原作者信息");
    assert.equal(await gitIn(root, ["show", "HEAD:tracked.txt"]), "three\n", "暂存修改进入原提交");
    assert.equal(await gitIn(root, ["show", "HEAD:added.txt"]), "new\n", "暂存新文件进入原提交");
    assert.equal(await gitIn(root, ["show", "HEAD:docs/a.md"]), "a\n", "未暂存改动不得进入原提交");
    assert.equal((await gitIn(root, ["diff", "--cached", "--name-only"])).trim(), "", "暂存区清空");
    assert.equal((await gitIn(root, ["status", "--porcelain"])).trim(), "M docs/a.md", "未暂存改动保留在工作区");

    const snapshot = await call("git", { fresh: true });
    assert.equal(snapshot.status, 200);
    assert.equal(snapshot.counts.staged, 0);
    assert.equal(snapshot.counts.unstaged, 1);
  } finally { await cleanupRepo(root); }
});

test("修订上次提交：未传 deferSnapshot 时返回刷新后的 Git 快照", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-amend-default-");
  try {
    await writeFile(join(root, "tracked.txt"), "changed\n");
    await gitIn(root, ["add", "tracked.txt"]);
    const { call } = createHarness(root);
    const amended = await call("git/amend-commit");
    assert.equal(amended.status, 200, JSON.stringify(amended));
    assert.equal(amended.counts.staged, 0);
    assert.equal((await gitIn(root, ["log", "-1", "--format=%s"])).trim(), "chore: seed");
  } finally { await cleanupRepo(root); }
});

test("修订上次提交：无暂存变更时拒绝且不改写 HEAD", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-amend-empty-");
  try {
    const headBefore = (await gitIn(root, ["rev-parse", "HEAD"])).trim();
    const { call } = createHarness(root);
    const refused = await call("git/amend-commit");
    assert.equal(refused.status, 400);
    assert.equal(refused.code, "amend-empty-staged");
    assert.match(refused.error, /没有可加入上次提交的变更/);
    assert.equal((await gitIn(root, ["rev-parse", "HEAD"])).trim(), headBefore);
  } finally { await cleanupRepo(root); }
});

test("修订上次提交：尚未提交过的分支拒绝并保留暂存内容", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-amend-unborn-", { seed: false });
  try {
    await writeFile(join(root, "tracked.txt"), "first\n");
    await gitIn(root, ["add", "-A"]);
    const { call } = createHarness(root);
    const refused = await call("git/amend-commit");
    assert.equal(refused.status, 409);
    assert.equal(refused.code, "amend-no-head");
    assert.match(refused.error, /还没有提交/);
    await assert.rejects(gitIn(root, ["rev-parse", "--verify", "HEAD"]), "不得创建首个提交");
    assert.equal((await gitIn(root, ["diff", "--cached", "--name-only"])).trim(), "tracked.txt");
  } finally { await cleanupRepo(root); }
});
