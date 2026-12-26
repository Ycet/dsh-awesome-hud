import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHarness, createRepo, cleanupRepo, gitIn } from "./helpers/host-harness.mjs";
import { hudClient, moduleOf, nodes, settled } from "./helpers/client-harness.mjs";

async function fixture(t) {
  const root = await createRepo("hud-reset-safety-");
  t.after(() => cleanupRepo(root));
  const git = (...args) => gitIn(root, args);
  const head = async () => (await git("rev-parse", "HEAD")).trim();
  const commit = await head();
  const { call } = createHarness(root);
  const check = () => call("git/reset-status", { commit });
  const reset = (resetRevision, mode = "hard") => call("git/reset", { commit, mode, resetRevision });
  return { root, git, head, commit, call, check, reset };
}

for (const [name, path] of [
  ["同名未跟踪文件", "tracked.txt"],
  ["被忽略的同名文件", "docs/a.md"],
  ["阻挡目标目录的文件", "docs"],
  ["目标文件下的未跟踪内容", "tracked.txt/本地.txt"],
]) {
  test("硬重置保留" + name, async (t) => {
    const { root, git, head, check, reset } = await fixture(t);
    await git("rm", "-r", "docs", "tracked.txt");
    await git("commit", "-qm", "delete files");
    const old = await head();
    const { resetRevision } = await check();
    if (path.includes("/")) await mkdir(join(root, path.split("/")[0]), { recursive: true });
    if (path === "docs/a.md") await writeFile(join(root, ".gitignore"), "/docs/a.md\n");
    await writeFile(join(root, path), "local work");
    const result = await reset(resetRevision);
    assert.equal(result.status, 409);
    assert.equal(result.code, "reset-untracked-conflict");
    assert.deepEqual(result.files, [path]);
    assert.equal(await head(), old);
    assert.equal(await readFile(join(root, path), "utf8"), "local work");
  });
}

test("切换到同一 HEAD 的另一个分支后，旧的重置确认失效，重新检查读取真实分支", async (t) => {
  const { root, git, head, call, check, reset } = await fixture(t);
  await git("commit", "--allow-empty", "-qm", "next");
  const old = await head();
  await call("git");
  const { resetRevision } = await check();
  await git("checkout", "-qb", "other");
  await writeFile(join(root, "tracked.txt"), "other work");
  const stale = await reset(resetRevision);
  assert.equal(stale.status, 409);
  assert.equal(stale.code, "reset-snapshot-changed");
  assert.equal(await head(), old);
  assert.equal(await readFile(join(root, "tracked.txt"), "utf8"), "other work");
  const current = await check();
  assert.equal(current.branch, "other");
  assert.notEqual(current.resetRevision, resetRevision);
  assert.equal((await reset(current.resetRevision, "soft")).status, 200);
});

test("重置确认绑定仓库、目标提交和当前 HEAD，缺失确认时同样拒绝", async (t) => {
  const { git, head, call, commit, check, reset } = await fixture(t);
  await git("commit", "--allow-empty", "-qm", "second");
  const middle = await head();
  const old = await check();
  await git("commit", "--allow-empty", "-qm", "third");
  const latest = await head();
  assert.equal((await reset(old.resetRevision, "mixed")).status, 409);
  const { resetRevision } = await check();
  assert.equal((await call("git/reset", { commit: middle, mode: "soft", resetRevision })).status, 409);
  const other = await fixture(t);
  await other.git("fetch", "--quiet", (await git("rev-parse", "--show-toplevel")).trim(), "main");
  await other.git("checkout", "-qB", "main", "FETCH_HEAD");
  assert.equal((await other.call("git/reset", { commit, mode: "soft", resetRevision })).status, 409);
  assert.equal((await reset(undefined)).status, 409);
  assert.equal(await head(), latest);
  assert.equal(await other.head(), latest);
});

test("硬重置允许同目录下不冲突的未跟踪文件", async (t) => {
  const { root, git, commit, head, check, reset } = await fixture(t);
  await git("rm", "docs/a.md");
  await git("commit", "-qm", "remove file");
  await mkdir(join(root, "docs"), { recursive: true });
  await writeFile(join(root, "docs/local.txt"), "keep");
  assert.equal((await reset((await check()).resetRevision)).status, 200);
  assert.equal(await head(), commit);
  assert.equal(await readFile(join(root, "docs/local.txt"), "utf8"), "keep");
});

test("提交图右键菜单仍可取消、重新选择并确认硬重置，成功后刷新历史", async (t) => {
  const { root, git, head, call, commit } = await fixture(t);
  await git("commit", "--allow-empty", "-qm", "next");
  const before = await head();
  let check;
  const client = hudClient({
    current: "fixture", state: { current: "fixture", byId: { fixture: { cwd: root, updatedAt: 2 } } },
    workspaces: [{ path: root, title: "test", updatedAt: 2, sessionIds: ["fixture"] }],
    windows: true, globals: { innerWidth: 1280, innerHeight: 800 },
    respond: ({ url, payload }) => {
      const method = url.split("/api/")[1];
      const result = call(method, payload);
      if (method === "git/reset-status") check = result;
      return result;
    },
  });
  const element = moduleOf(client.panel(), "GitModule");
  const render = client.mount({ ...element, props: { ...element.props, fold: false, git: await call("git"), onGit() {} } });
  await nodes(render()).find((n) => n.type === "button" && n.props.title === "gitGraph").props.onClick();
  const graph = client.mount(moduleOf(render(), "GitGraphView"));
  const find = (cls) => nodes(graph()).filter((node) => node.props.className === cls);
  find("hud-git-head")[1].props.onContextMenu({ preventDefault() {}, clientX: 220, clientY: 210 });
  const hard = () => find("hud-git-menu-item").find((n) => n.props.key === "hard");
  assert.equal(hard().props.disabled, true);
  const { resetRevision } = await check;
  await settled();
  assert.equal(hard().props.disabled, false);
  hard().props.onClick();
  find("hud-git-menu-cancel")[0].props.onClick();
  assert.equal(await head(), before);
  hard().props.onClick();
  assert.equal(client.calls.some((c) => c.url.endsWith("/git/reset")), false);
  await find("hud-git-menu-confirm")[0].props.onClick();
  assert.equal(await head(), commit);
  assert.equal(client.calls.find((c) => c.url.endsWith("/git/reset")).payload.resetRevision, resetRevision);
  assert.equal(client.calls.filter((c) => c.url.endsWith("/git/graph")).length, 2);
});
