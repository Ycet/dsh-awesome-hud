// dsh-awesome-hud — v0.29.0：Git graph cherry pick 宿主与客户端接线回归。
import assert from "node:assert/strict";
import test from "node:test";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHarness, createRepo, cleanupRepo, gitIn } from "./helpers/host-harness.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const refExists = (repo, ref) => gitIn(repo, ["rev-parse", "-q", "--verify", ref]).then(() => true, () => false);

test("Git graph cherry pick：宿主路由、自动回滚与客户端菜单接线", async () => {
  const host = await readFile(join(root, "lib/index.js"), "utf8");
  assert.match(host, /async "git\/cherry-pick"\(payload\)/);
  assert.match(host, /\["cherry-pick", commit\]/);
  assert.match(host, /\[kind, "--abort"\]/);
  assert.match(host, /\["rev-list", "--parents", "-n", "1", commit\]/);
  assert.match(host, /"cherry-pick\.svg": "svg"/);
  assert.match(host, /"cherry-pick-conflict"/);
  const client = await readFile(join(root, "lib/client.js"), "utf8");
  assert.match(client, /call\("git\/cherry-pick", \{ \.\.\.gitTarget, deferSnapshot: true, commit: hash \}\)/);
  assert.match(client, /renderCommitActionItem\("cherry-pick", "gitCherryPick", "cherry-pick", onCherryPick\)/);
  assert.match(client, /gitCherryPick: "cherry pick",/);
  assert.match(client, /const menuH = 11 \* 31 \+ 70;/);
  // 菜单分组：cherry pick 位于合并与创建分支之间，git revert 位于 reset 分组上方。
  const mergeAt = client.indexOf("renderMergeItem(),");
  const cherryAt = client.indexOf("renderCommitActionItem(\"cherry-pick\"");
  const createAt = client.indexOf("renderBranchCreateItem(),");
  const revertAt = client.indexOf("renderCommitActionItem(\"revert\"");
  const resetAt = client.indexOf('renderResetItem("soft", "gitResetSoft")');
  assert.ok(mergeAt < cherryAt && cherryAt < createAt && createAt < revertAt && revertAt < resetAt, "菜单顺序应为合并、cherry pick、创建分支、git revert、reset");
});

test("cherry-pick 将其他分支的提交应用到当前分支，重复执行返回空改动并清理状态", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-cherry-pick-");
  try {
    await gitIn(repo, ["checkout", "-q", "-b", "feature"]);
    await writeFile(join(repo, "feature.txt"), "feature\n");
    await gitIn(repo, ["add", "-A"]);
    await gitIn(repo, ["commit", "-q", "-m", "feat: add feature"]);
    const feature = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    await gitIn(repo, ["checkout", "-q", "main"]);
    const before = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    const { call } = createHarness(repo);

    const applied = await call("git/cherry-pick", { commit: feature });
    assert.equal(applied.status, 200, JSON.stringify(applied));
    assert.equal(applied.empty, false);
    assert.equal(await readFile(join(repo, "feature.txt"), "utf8"), "feature\n");
    assert.equal((await gitIn(repo, ["symbolic-ref", "--short", "HEAD"])).trim(), "main");
    const head = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    assert.notEqual(head, before, "cherry pick 在当前分支产生新提交");
    assert.equal((await gitIn(repo, ["rev-parse", "feature"])).trim(), feature, "源分支保持不变");
    assert.equal(await refExists(repo, "CHERRY_PICK_HEAD"), false);

    const repeated = await call("git/cherry-pick", { commit: feature });
    assert.equal(repeated.status, 200, JSON.stringify(repeated));
    assert.equal(repeated.empty, true, "已包含的提交返回空改动");
    assert.equal((await gitIn(repo, ["rev-parse", "HEAD"])).trim(), head, "空 cherry pick 不产生新提交");
    assert.equal((await gitIn(repo, ["status", "--porcelain"])).trim(), "", "空改动执行后工作区干净");
    assert.equal(await refExists(repo, "CHERRY_PICK_HEAD"), false);
  } finally { await cleanupRepo(repo); }
});

test("cherry-pick 冲突自动回滚并返回冲突文件清单", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-cherry-pick-conflict-");
  try {
    await gitIn(repo, ["checkout", "-q", "-b", "feature"]);
    await writeFile(join(repo, "tracked.txt"), "feature\n");
    await gitIn(repo, ["add", "-A"]);
    await gitIn(repo, ["commit", "-q", "-m", "feat: feature text"]);
    const feature = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    await gitIn(repo, ["checkout", "-q", "main"]);
    await writeFile(join(repo, "tracked.txt"), "main\n");
    await gitIn(repo, ["add", "-A"]);
    await gitIn(repo, ["commit", "-q", "-m", "main: main text"]);
    const before = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    const { call } = createHarness(repo);

    const body = await call("git/cherry-pick", { commit: feature });
    assert.equal(body.status, 409, JSON.stringify(body));
    assert.equal(body.code, "cherry-pick-conflict");
    assert.deepEqual(Array.from(body.files), ["tracked.txt"]);
    assert.equal((await gitIn(repo, ["rev-parse", "HEAD"])).trim(), before, "冲突后 HEAD 不变");
    assert.equal((await gitIn(repo, ["status", "--porcelain"])).trim(), "", "冲突后自动回滚干净");
    assert.equal(await refExists(repo, "CHERRY_PICK_HEAD"), false);
  } finally { await cleanupRepo(repo); }
});

test("cherry-pick 遇到本地修改覆盖时拒绝且保留本地修改", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-cherry-pick-local-");
  try {
    await gitIn(repo, ["checkout", "-q", "-b", "feature"]);
    await writeFile(join(repo, "tracked.txt"), "feature\n");
    await gitIn(repo, ["add", "-A"]);
    await gitIn(repo, ["commit", "-q", "-m", "feat: feature text"]);
    const feature = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    await gitIn(repo, ["checkout", "-q", "main"]);
    const before = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    await writeFile(join(repo, "tracked.txt"), "local dirty\n");
    const { call } = createHarness(repo);

    const body = await call("git/cherry-pick", { commit: feature });
    assert.equal(body.status, 409, JSON.stringify(body));
    assert.equal(body.code, "local-changes-conflict");
    assert.deepEqual(Array.from(body.files), ["tracked.txt"]);
    assert.equal(await readFile(join(repo, "tracked.txt"), "utf8"), "local dirty\n", "本地修改保留");
    assert.equal((await gitIn(repo, ["rev-parse", "HEAD"])).trim(), before);
    assert.equal(await refExists(repo, "CHERRY_PICK_HEAD"), false);
  } finally { await cleanupRepo(repo); }
});

test("cherry-pick 拒绝合并提交、游离 HEAD、缺失提交与进行中的 Git 操作", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-cherry-pick-reject-");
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

    const merged = await call("git/cherry-pick", { commit: mergeCommit });
    assert.equal(merged.status, 400, JSON.stringify(merged));
    assert.equal(merged.code, "merge-commit");

    const missing = await call("git/cherry-pick", { commit: "f".repeat(40) });
    assert.equal(missing.status, 404, JSON.stringify(missing));
    assert.equal(missing.code, "commit-missing");

    const invalid = await call("git/cherry-pick", { commit: "bad commit" });
    assert.equal(invalid.status, 400, JSON.stringify(invalid));

    await writeFile(join(repo, ".git", "MERGE_HEAD"), `${mergeCommit}\n`);
    const busy = await call("git/cherry-pick", { commit: mergeCommit });
    assert.equal(busy.status, 409, JSON.stringify(busy));
    assert.equal(busy.code, "operation-in-progress");
    await writeFile(join(repo, ".git", "MERGE_HEAD"), "");

    await gitIn(repo, ["checkout", "-q", "--detach", "HEAD"]);
    const detached = await call("git/cherry-pick", { commit: mergeCommit });
    assert.equal(detached.status, 409, JSON.stringify(detached));
    assert.equal(detached.code, "detached-head");
  } finally { await cleanupRepo(repo); }
});
