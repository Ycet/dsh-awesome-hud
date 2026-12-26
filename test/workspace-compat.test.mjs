import assert from "node:assert/strict";
import test from "node:test";
import { realpath, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createRepo, cleanupRepo, createHarness, gitIn } from "./helpers/host-harness.mjs";
import { hudClient, moduleOf, settled } from "./helpers/client-harness.mjs";

// 0.4 的实体没有 path。只有发给客户端的投影拥有 path。
function registryFor(main) {
  const workspace = { id: "project", defaultEnvironmentId: "env", sessionIds: ["fixture"] };
  return {
    list: () => [{ id: "other", defaultEnvironmentId: "gone" }, workspace],
    environments: { mainDirectory(id) {
      if (id !== "env") throw new Error("missing environment");
      return main;
    } },
  };
}

test("DSH 0.4 已注册主目录可打开，历史会话可读取 Git 和产物，未注册目录仍拒绝", async t => {
  const dir = await createRepo();
  t.after(() => cleanupRepo(dir));
  const root = await realpath(dir);
  const opened = [];
  const { call } = createHarness(root, {
    sessions: { get: () => undefined },
    workspaceRegistry: registryFor(root),
    sessionController: { openWorkspacePath: ({ path }) => opened.push(path) },
    desktopFiles: { open: ({ path }) => opened.push(path) },
    sessionQuery: { observeSession: async () => ({ header: { cwd: dir }, events: [
      { type: "tool/call", seq: 1, time: 1, data: { name: "write", arguments: JSON.stringify({ file_path: "docs/a.md" }) } },
    ] }) },
  });
  assert.equal((await call("workspace/reveal", { path: dir })).status, 200);
  assert.deepEqual(opened, [root]);
  assert.equal((await call("git", { cwd: dir })).branch, "main");
  assert.equal((await call("git/branches", { cwd: dir })).current, "main");
  assert.equal((await call("git/graph", { cwd: dir, offset: 0 })).commits.length, 1);
  assert.deepEqual((await call("outputs")).files.map(file => file.path), ["docs/a.md"]);
  const unknown = join(root, "docs");
  assert.equal((await call("git", { cwd: unknown })).status, 403);
  assert.equal((await call("workspace/reveal", { path: unknown })).status, 403);
  assert.equal(opened.length, 1);
});

const oldPath = "C:\\work\\old", newPath = "C:\\work\\new";
const project = { workspaceId: "project", defaultEnvironmentId: "env", path: newPath,
  title: "项目 A", sessionIds: ["first", "second"], updatedAt: "2026-12-26T00:00:00Z" };
const other = { workspaceId: "other", defaultEnvironmentId: "other-env", path: oldPath,
  title: "项目 B", sessionIds: ["third"], updatedAt: "2026-12-25T00:00:00Z" };
const state = { byId: {
  first: { cwd: oldPath, updatedAt: 3 }, second: { cwd: newPath, updatedAt: 2 },
  third: { cwd: oldPath, updatedAt: 1 },
} };

test("切换主目录后旧会话仍重命名所属工作区，Git 使用该会话实际目录", async () => {
  const renames = [];
  const client = hudClient({ state, current: "first", workspaces: [other, project],
    workspaceApi: { rename: (...args) => renames.push(args) } });
  const panel = client.panel();
  const session = moduleOf(panel, "SessionModule").props;
  assert.equal(session.workspaceTitle, "项目 A");
  assert.equal(session.workspacePath, newPath);
  await session.onRenameWorkspace("新名称");
  assert.deepEqual(renames, [["project", "新名称"]]);
  client.runPolls();
  await settled();
  assert.equal(client.calls.find(c => c.url.endsWith("/git")).payload.cwd, oldPath);
});

test("未绑定会话时按 ISO 更新时间选择项目，只借用与主目录一致的会话", async () => {
  const client = hudClient({ state, workspaces: [other, project] });
  client.button().props.onClick();
  const panel = client.panel();
  assert.equal(moduleOf(panel, "SessionModule").props.workspaceTitle, "项目 A");
  assert.equal(moduleOf(panel, "NoteModule").props.sendSessionId, "second");
  client.runPolls();
  await settled();
  const body = client.calls.find(c => c.url.endsWith("/git")).payload;
  assert.equal(body.cwd, newPath);
  assert.equal(body.sessionId, "second");
});

test("新建页只剩旧目录会话时，Git 读写绑定新主目录，工作区变动后拒绝旧请求", async t => {
  const old = await createRepo();
  t.after(() => cleanupRepo(old));
  const next = await createRepo();
  t.after(() => cleanupRepo(next));
  await gitIn(next, ["branch", "-m", "next"]);
  for (const root of [old, next]) await writeFile(join(root, "tracked.txt"), "modified");
  const registry = registryFor(next);
  const { call } = createHarness(old, { workspaceRegistry: registry });
  const client = hudClient({ state: { byId: { fixture: { cwd: old } } },
    workspaces: [{ ...project, path: next, sessionIds: ["fixture"] }] });
  client.button().props.onClick();
  const panel = client.panel();
  assert.equal(moduleOf(panel, "NoteModule").props.sendSessionId, null);
  client.runPolls();
  await settled();
  const scope = client.calls.find(c => c.url.endsWith("/git"))?.payload;
  assert.equal(scope?.workspaceId, "project");
  assert.equal(scope.cwd, next);
  assert.equal(scope.sessionId, "");
  assert.equal((await call("git", scope)).branch, "next");
  assert.equal((await call("git/stage-all", scope)).status, 200);
  assert.equal(await gitIn(old, ["diff", "--cached", "--name-only"]), "");
  assert.equal((await gitIn(next, ["diff", "--cached", "--name-only"])).trim(), "tracked.txt");
  registry.environments.mainDirectory = () => old;
  assert.equal((await call("git/unstage-all", scope)).status, 403);
  assert.equal((await call("git", { ...scope, workspaceId: "missing" })).status, 403);
  assert.equal((await gitIn(next, ["diff", "--cached", "--name-only"])).trim(), "tracked.txt");
});

test("会话目录与写请求不一致时，禁止暂存和初始化，原目录保持不变", async t => {
  const root = await createRepo();
  t.after(() => cleanupRepo(root));
  await writeFile(join(root, "tracked.txt"), "modified");
  const { call } = createHarness(root);
  for (const method of ["git/stage-all", "git/init"]) {
    assert.equal((await call(method, { cwd: join(root, "docs") })).status, 409);
  }
  assert.equal(await gitIn(root, ["diff", "--cached", "--name-only"]), "");
});

test("工作区 ID 共享便笺与待办，旧目录数据保留，已删除内容不会重新迁入", () => {
  const notes = "dsh-awesome-hud:notes", todos = "dsh-awesome-hud:todos";
  const storage = {
    [notes]: JSON.stringify({
      [oldPath]: { v: 4, notes: [{ id: "old", text: "草稿", imageRefs: [{ id: "img" }] }] },
      [newPath]: { v: 4, notes: [{ id: "new", text: "记录" }] },
    }),
    [todos]: JSON.stringify({
      [oldPath]: [{ id: "a", text: "任务一", done: true }],
      [newPath]: [{ id: "b", text: "任务二", done: false }],
    }),
  };
  const client = hudClient({ state, current: "first", workspaces: [project], storage });
  const open = id => {
    client.setSession(id);
    const panel = client.panel();
    const note = moduleOf(panel, "NoteModule"), todo = moduleOf(panel, "TodoModule");
    assert.equal(note.props.workspaceKey, todo.props.workspaceKey);
    note.type({ ...note.props, fold: false });
    todo.type({ ...todo.props, fold: false });
    return note.props.workspaceKey;
  };
  const key = open("first");
  assert.equal(open("second"), key);
  assert.notEqual(key, oldPath);
  const docs = JSON.parse(client.persisted.get(notes));
  assert.deepEqual(docs[key].notes.map(n => n.text).sort(), ["记录", "草稿"].sort());
  assert.deepEqual(docs[key].notes.find(n => n.id === "old").imageRefs, [{ id: "img" }]);
  assert.deepEqual(docs[oldPath], JSON.parse(storage[notes])[oldPath]);
  const lists = JSON.parse(client.persisted.get(todos));
  assert.deepEqual(lists[key].map(item => item.id), ["b", "a"]);
  lists[key] = [];
  docs[key].notes = [];
  client.persisted.set(notes, JSON.stringify(docs));
  client.persisted.set(todos, JSON.stringify(lists));
  open("first");
  assert.deepEqual(JSON.parse(client.persisted.get(todos))[key], []);
  assert.deepEqual(JSON.parse(client.persisted.get(notes))[key].notes, []);
});

test("两个项目共用旧目录时不擅自分配便笺，也不删除原始记录", () => {
  const notes = "dsh-awesome-hud:notes";
  const backup = { [oldPath]: { text: "共享目录旧记录" } };
  const client = hudClient({ state, current: "first", workspaces: [project, other],
    storage: { [notes]: JSON.stringify(backup) } });
  for (const id of ["first", "third"]) {
    client.setSession(id);
    const note = moduleOf(client.panel(), "NoteModule");
    assert.ok(!note.props.workspacePaths.includes(oldPath));
    note.type({ ...note.props, fold: false });
  }
  assert.deepEqual(JSON.parse(client.persisted.get(notes)), backup);
});

test("已绑定的历史会话只能读取自己的已登记目录，新建页请求不能借用该会话越过主目录检查", async t => {
  const old = await createRepo();
  t.after(() => cleanupRepo(old));
  const next = await createRepo();
  t.after(() => cleanupRepo(next));
  const registry = registryFor(next);
  const dirs = [await realpath(old), await realpath(next)];
  const owner = { ...registry.list()[1], getSessionHeaders: () => [{ id: "fixture", cwd: old }] };
  registry.resolveBySession = () => owner;
  registry.environments.get = () => ({ resources: dirs.map(path => ({ kind: "dir", path })) });
  const opened = [];
  const open = request => opened.push(request);
  const { call } = createHarness(old, { workspaceRegistry: registry, sessions: { get: () => undefined },
    sessionController: { openWorkspacePath: open }, desktopFiles: { open } });
  assert.equal((await call("outputs/resolve", { path: "docs/a.md" })).ok, true);
  assert.equal((await call("workspace/reveal-file", { path: "docs/a.md" })).status, 200);
  assert.deepEqual(opened, [{ path: join(dirs[0], "docs/a.md"), action: "reveal" }]);
  assert.equal((await call("git", { cwd: old })).status, 200);
  assert.equal((await call("git", { cwd: next })).status, 409);
  assert.equal((await call("git/stage-all", { cwd: old, workspaceId: "project" })).status, 403);
  const live = createHarness(old, { workspaceRegistry: registry });
  assert.equal((await live.call("git", { cwd: next, workspaceId: "project" })).status, 409);
  assert.equal((await live.call("git/init", { cwd: old, workspaceId: "project" })).status, 403);
});
