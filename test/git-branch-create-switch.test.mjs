// dsh-awesome-hud — v0.29.0：创建分支默认不切换，勾选后才切换。
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHarness, createRepo, cleanupRepo, gitIn } from "./helpers/host-harness.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test("空仓库不切换无法建分支：提示勾选，勾选后创建并切换", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-branch-empty-create-", { seed: false });
  try {
    const { call } = createHarness(repo);
    const blocked = await call("git/create-branch", { branch: "next" });
    assert.equal(blocked.status, 400);
    assert.match(blocked.error, /还没有提交/);
    assert.match(blocked.error, /切换至新分支/);
    assert.equal((await gitIn(repo, ["symbolic-ref", "--short", "HEAD"])).trim(), "main", "失败时当前分支不变");
    const created = await call("git/create-branch", { branch: "next", switch: true });
    assert.equal(created.status, 200, JSON.stringify(created));
    assert.equal(created.branch, "next");
    assert.equal((await gitIn(repo, ["symbolic-ref", "--short", "HEAD"])).trim(), "next");
  } finally { await cleanupRepo(repo); }
});

test("存在未提交修改时，不切换创建分支不会触发检出冲突", { timeout: 30000 }, async () => {
  const repo = await createRepo("hud-branch-dirty-create-");
  try {
    const before = (await gitIn(repo, ["rev-parse", "HEAD"])).trim();
    const dirty = await import("node:fs/promises");
    await dirty.writeFile(join(repo, "tracked.txt"), "dirty\n");
    const { call } = createHarness(repo);
    const created = await call("git/create-branch", { branch: "topic" });
    assert.equal(created.status, 200, JSON.stringify(created));
    assert.equal(created.branch, "main", "保留当前分支");
    assert.equal((await gitIn(repo, ["rev-parse", "refs/heads/topic"])).trim(), before);
    assert.equal((await gitIn(repo, ["symbolic-ref", "--short", "HEAD"])).trim(), "main");
    assert.match(await dirty.readFile(join(repo, "tracked.txt"), "utf8"), /dirty/, "工作区修改保持不变");
  } finally { await cleanupRepo(repo); }
});

test("宿主创建分支：默认 git branch，switch:true 才 checkout -b", async () => {
  const host = await readFile(join(root, "lib/index.js"), "utf8");
  const start = host.indexOf('async "git/create-branch"(payload)');
  const body = host.slice(start, start + 2600);
  assert.match(body, /const shouldSwitch = payload\?\.switch === true;/);
  assert.match(body, /\["branch", branch\] : \["branch", branch, commit\]/);
  assert.match(body, /\["checkout", "-b", branch\] : \["checkout", "-b", branch, commit\]/);
});
