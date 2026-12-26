// dsh-awesome-hud — v0.21.0：Git 文件夹批量操作（paths 数组）
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { batchGitPaths } from "../lib/git.js";
import { createHarness, createRepo, cleanupRepo, gitIn } from "./helpers/host-harness.mjs";

const exists = async (path) => stat(path).then(() => true, () => false);

test("超过 64 KiB 的中文路径列表可整组暂存、取消暂存和撤销，其他接口保持原限制", { timeout: 30000 }, async (t) => {
  const root = await createRepo("hud-large-paths-");
  t.after(() => cleanupRepo(root));
  const { call } = createHarness(root);
  const paths = Array.from({ length: 450 }, (_, i) => "docs/" + "汉".repeat(50) + i + ".txt");
  assert.ok(Buffer.byteLength(JSON.stringify({ paths })) > 64 * 1024);
  for (const path of paths) await writeFile(join(root, path), "new\n");
  await writeFile(join(root, "unrelated.txt"), "keep");
  const oversized = await call("git", { paths });
  assert.equal(oversized.status, 400);
  assert.equal(oversized.error, "request body too large");
  const excessive = await call("git/stage", { paths: Array(2001).fill(paths[0]) });
  assert.equal(excessive.status, 400);
  assert.match(excessive.error, /2000/);
  const staged = await call("git/stage", { paths });
  assert.equal(staged.status, 200, staged.error);
  assert.equal(staged.counts.staged, paths.length);
  const unstaged = await call("git/unstage", { paths });
  assert.equal(unstaged.status, 200, unstaged.error);
  assert.equal(unstaged.counts.staged, 0);
  const versions = new Map(unstaged.files.map((file) => [file.path, file.revertRevision]));
  const revertRevisions = paths.map((path) => versions.get(path));
  const reverted = await call("git/revert-file", { paths, revertRevisions });
  assert.equal(reverted.status, 200, reverted.error);
  assert.equal(reverted.skippedRevert, undefined);
  assert.deepEqual(reverted.files.map((file) => file.path), ["unrelated.txt"]);
  assert.equal(await readFile(join(root, "unrelated.txt"), "utf8"), "keep");
});

test("git/stage、git/unstage、git/revert-file 支持 paths 批量（文件夹操作）", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-batch-");
  try {
    const { call } = createHarness(root);
    await writeFile(join(root, "tracked.txt"), "two\n");
    await writeFile(join(root, "docs/a.md"), "a2\n");
    await writeFile(join(root, "new.txt"), "new\n");
    await gitIn(root, ["add", "-N", "new.txt"]); // intent-to-add：revert 时应删除

    const staged = await call("git/stage", { paths: ["tracked.txt", "docs/a.md", "new.txt", "tracked.txt"] });
    assert.equal(staged.status, 200, JSON.stringify(staged));
    assert.equal(staged.counts.staged, 3, "重复路径去重后三个文件都进入暂存区");

    const unstaged = await call("git/unstage", { paths: ["tracked.txt", "docs/a.md", "new.txt"] });
    assert.equal(unstaged.status, 200, JSON.stringify(unstaged));
    assert.equal(unstaged.counts.staged, 0, "批量移出暂存区");

    const paths = ["tracked.txt", "docs/a.md", "new.txt"];
    const revertRevisions = paths.map((path) => unstaged.files.find((file) => file.path === path).revertRevision);
    const reverted = await call("git/revert-file", { paths, revertRevisions });
    assert.equal(reverted.status, 200, JSON.stringify(reverted));
    assert.equal(await readFile(join(root, "tracked.txt"), "utf8"), "one\n");
    assert.equal(await readFile(join(root, "docs/a.md"), "utf8"), "a\n");
    assert.equal(await exists(join(root, "new.txt")), false, "intent-to-add 文件应被删除");
    assert.equal(reverted.skippedRevert, undefined);
  } finally { await cleanupRepo(root); }
});

test("git 批量接口：空数组 / 非字符串 / 不在快照中的路径被拒绝", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-batch-invalid-");
  try {
    const { call } = createHarness(root);
    await writeFile(join(root, "tracked.txt"), "two\n");
    const empty = await call("git/stage", { paths: [] });
    assert.equal(empty.status, 400);
    const bad = await call("git/stage", { paths: [42] });
    assert.equal(bad.status, 400);
    const missing = await call("git/stage", { paths: ["missing.txt"] });
    assert.equal(missing.status, 404, "只允许操作当前变更快照中的文件");
    // 单路径旧行为仍可用。
    const single = await call("git/stage", { path: "tracked.txt" });
    assert.equal(single.status, 200, JSON.stringify(single));
    assert.equal(single.counts.staged, 1);
  } finally { await cleanupRepo(root); }
});

test("git/revert-file 批量部分失败：返回 skippedRevert 而不是整体报错", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-batch-skip-");
  try {
    const { call } = createHarness(root);
    // 嵌套仓库目录：git clean -fd 无法删除，revertEntries 会跳过。
    await gitIn(root, ["init", "nested"]);
    await writeFile(join(root, "tracked.txt"), "two\n");
    const before = await call("git");
    assert.equal(before.files.some((file) => file.path === "nested/"), true, "快照应包含嵌套仓库目录条目");
    const paths = ["tracked.txt", "nested/"];
    const revertRevisions = paths.map((path) => before.files.find((file) => file.path === path).revertRevision);
    const reverted = await call("git/revert-file", { paths, revertRevisions });
    assert.equal(reverted.status, 200, JSON.stringify(reverted));
    assert.deepEqual(JSON.parse(JSON.stringify(reverted.skippedRevert)), ["nested/"]);
    assert.equal(await readFile(join(root, "tracked.txt"), "utf8"), "one\n", "其余文件仍然撤销成功");
  } finally { await cleanupRepo(root); }
});

test("取消暂存单项、文件夹和全部时移除重命名的两个路径，保留工作树文件", async () => {
  const root = await createRepo("hud-unstage-rename-");
  try {
    const { call } = createHarness(root);
    for (const [method, payload] of [
      ["git/unstage", { path: "docs/renamed.txt" }],
      ["git/unstage", { paths: ["docs/renamed.txt", "docs/a.md"] }],
      ["git/unstage-all", {}],
    ]) {
      await gitIn(root, ["mv", "tracked.txt", "docs/renamed.txt"]);
      if (payload.paths) {
        await writeFile(join(root, "docs/a.md"), "edited\n");
        await gitIn(root, ["add", "docs/a.md"]);
      }
      const result = await call(method, payload);
      assert.equal(result.status, 200, JSON.stringify(result));
      assert.equal(await gitIn(root, ["diff", "--cached", "--name-status"]), "");
      assert.equal(await readFile(join(root, "docs/renamed.txt"), "utf8"), "one\n");
      await gitIn(root, ["add", "-A"]);
      await gitIn(root, ["reset", "--hard", "HEAD"]);
    }
  } finally {
    await cleanupRepo(root);
  }
});

test("macOS 长路径批次按 UTF-8 字节数控制，保留文件顺序", () => {
  const paths = Array.from({ length: 480 }, (_, i) => "多字节目录/".repeat(48) + i + ".txt");
  const batches = batchGitPaths(paths, "darwin");
  assert.ok(batches.length > 1);
  assert.deepEqual(batches.flat(), paths);
  assert.ok(batches.every((items) => Buffer.byteLength(items.join("\0")) < 192 * 1024));
});

test("Windows 长路径分批计入空格、分隔符和参数转义", () => {
  const paths = Array.from({ length: 500 }, (_, i) => `测试目录/${"带空格 的目录/".repeat(14)}${i}.txt`);
  const windows = batchGitPaths(paths, "win32");
  assert.ok(windows.length > 1);
  assert.deepEqual(windows.flat(), paths);
  assert.ok(windows.every((batch) => batch.reduce((length, path) => length + path.length * 2 + 3, 0) <= 30_000));
  assert.equal(batchGitPaths(paths, "darwin").length, 1);
});
