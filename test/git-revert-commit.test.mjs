// dsh-awesome-hud — v0.29.0：Git graph git revert 宿主与客户端接线回归。
import assert from "node:assert/strict";
import test from "node:test";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHarness, createRepo, cleanupRepo, gitIn } from "./helpers/host-harness.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const refExists = (repo, ref) => gitIn(repo, ["rev-parse", "-q", "--verify", ref]).then(() => true, () => false);

test("Git graph git revert：宿主路由、自动回滚与客户端菜单接线", async () => {
  const host = await readFile(join(root, "lib/index.js"), "utf8");
  assert.match(host, /async "git\/revert"\(payload\)/);
  assert.match(host, /\["revert", "--no-edit", commit\]/);
  assert.match(host, /\[kind, "--abort"\]/);
  assert.match(host, /"revert-conflict"/);
  const client = await readFile(join(root, "lib/client.js"), "utf8");
  assert.match(client, /call\("git\/revert", \{ \.\.\.gitTarget, deferSnapshot: true, commit: hash \}\)/);
  assert.match(client, /renderCommitActionItem\("revert", "gitRevertCommit", "revert", onRevertCommit\)/);
  assert.match(client, /gitRevertCommit: "git revert",/);
  assert.match(client, /onCherryPick: \(commit\) => doCherryPickCommit\(commit\),/);
  assert.match(client, /onRevertCommit: \(commit\) => doRevertCommit\(commit\),/);
});

test("git revert 对所选提交生成反向提交，重复执行返回空改动并保持仓库干净", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-revert-commit-");
  try {
    await writeFile(join(repo, "docs/a.md"), "changed\n");
    await writeFile(join(repo, "revert-me.txt"), "temp\n");
    await gitIn(repo, ["add", "-A"]);
    await gitIn(repo, ["commit", "-q", "-m", "feat: change docs and add file"]);
    const target = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    const { call } = createHarness(repo);

    const reverted = await call("git/revert", { commit: target });
    assert.equal(reverted.status, 200, JSON.stringify(reverted));
    assert.equal(reverted.empty, false);
    const head = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    assert.notEqual(head, target, "revert 生成新的提交");
    assert.equal((await gitIn(repo, ["rev-parse", "HEAD^"])).trim(), target, "新提交的父提交是所选提交");
    assert.equal(await readFile(join(repo, "docs/a.md"), "utf8"), "a\n", "文件内容恢复到提交前");
    await assert.rejects(readFile(join(repo, "revert-me.txt"), "utf8"), "revert 会删除提交中新增的文件");
    assert.equal((await gitIn(repo, ["rev-parse", target])).trim(), target, "原提交仍保留在历史里");
    assert.equal((await gitIn(repo, ["status", "--porcelain"])).trim(), "");
    assert.equal(await refExists(repo, "REVERT_HEAD"), false);

    const repeated = await call("git/revert", { commit: target });
    assert.equal(repeated.status, 200, JSON.stringify(repeated));
    assert.equal(repeated.empty, true, "已撤销过的提交返回空改动");
    assert.equal((await gitIn(repo, ["rev-parse", "HEAD"])).trim(), head, "空 revert 不产生新提交");
    assert.equal((await gitIn(repo, ["status", "--porcelain"])).trim(), "", "空改动执行后工作区干净");
    assert.equal(await refExists(repo, "REVERT_HEAD"), false);
  } finally { await cleanupRepo(repo); }
});

test("git revert 冲突自动回滚并返回冲突文件清单", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-revert-conflict-");
  try {
    await writeFile(join(repo, "tracked.txt"), "A\n");
    await gitIn(repo, ["add", "-A"]);
    await gitIn(repo, ["commit", "-q", "-m", "feat: A"]);
    const target = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    await writeFile(join(repo, "tracked.txt"), "B\n");
    await gitIn(repo, ["add", "-A"]);
    await gitIn(repo, ["commit", "-q", "-m", "feat: B"]);
    const before = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    const { call } = createHarness(repo);

    const body = await call("git/revert", { commit: target });
    assert.equal(body.status, 409, JSON.stringify(body));
    assert.equal(body.code, "revert-conflict");
    assert.deepEqual(Array.from(body.files), ["tracked.txt"]);
    assert.equal((await gitIn(repo, ["rev-parse", "HEAD"])).trim(), before, "冲突后 HEAD 不变");
    assert.equal((await gitIn(repo, ["status", "--porcelain"])).trim(), "", "冲突后自动回滚干净");
    assert.equal(await refExists(repo, "REVERT_HEAD"), false);
  } finally { await cleanupRepo(repo); }
});

test("git revert 遇到本地修改覆盖时拒绝且保留本地修改", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-revert-local-");
  try {
    await writeFile(join(repo, "tracked.txt"), "committed\n");
    await gitIn(repo, ["add", "-A"]);
    await gitIn(repo, ["commit", "-q", "-m", "feat: change tracked"]);
    const target = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    await writeFile(join(repo, "tracked.txt"), "local dirty\n");
    const { call } = createHarness(repo);

    const body = await call("git/revert", { commit: target });
    assert.equal(body.status, 409, JSON.stringify(body));
    assert.equal(body.code, "local-changes-conflict");
    assert.deepEqual(Array.from(body.files), ["tracked.txt"]);
    assert.equal(await readFile(join(repo, "tracked.txt"), "utf8"), "local dirty\n", "本地修改保留");
    assert.equal((await gitIn(repo, ["rev-parse", "HEAD"])).trim(), target);
    assert.equal(await refExists(repo, "REVERT_HEAD"), false);
  } finally { await cleanupRepo(repo); }
});

test("git revert 拒绝合并提交、游离 HEAD、缺失提交与进行中的 Git 操作", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-revert-reject-");
  try {
    await gitIn(repo, ["checkout", "-q", "-b", "side"]);
    await writeFile(join(repo, "side.txt"), "side\n");
    await gitIn(repo, ["add", "-A"]);
    await gitIn(repo, ["commit", "-q", "-m", "feat: side"]);
    await gitIn(repo, ["checkout", "-q", "main"]);
    await writeFile(join(repo, "main.txt"), "main\n");
    await gitIn(repo, ["add", "-A"]);
    await gitIn(repo, ["commit", "-q", "-m", "feat: main"]);
    await gitIn(repo, ["merge", "--no-ff", "--no-edit", "side"]);
    const mergeCommit = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    const { call } = createHarness(repo);

    const merged = await call("git/revert", { commit: mergeCommit });
    assert.equal(merged.status, 400, JSON.stringify(merged));
    assert.equal(merged.code, "merge-commit");

    const missing = await call("git/revert", { commit: "e".repeat(40) });
    assert.equal(missing.status, 404, JSON.stringify(missing));
    assert.equal(missing.code, "commit-missing");

    const invalid = await call("git/revert", { commit: "not-a-sha" });
    assert.equal(invalid.status, 400, JSON.stringify(invalid));

    await writeFile(join(repo, ".git", "MERGE_HEAD"), `${mergeCommit}\n`);
    const busy = await call("git/revert", { commit: mergeCommit });
    assert.equal(busy.status, 409, JSON.stringify(busy));
    assert.equal(busy.code, "operation-in-progress");
    await writeFile(join(repo, ".git", "MERGE_HEAD"), "");

    await gitIn(repo, ["checkout", "-q", "--detach", "HEAD"]);
    const detached = await call("git/revert", { commit: mergeCommit });
    assert.equal(detached.status, 409, JSON.stringify(detached));
    assert.equal(detached.code, "detached-head");
  } finally { await cleanupRepo(repo); }
});
