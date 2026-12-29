// dsh-awesome-hud — v0.23.0：产物手动添加 / 删除隐藏与重现 / 压缩包迁移 / 百分比一位小数
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdir, writeFile, stat } from "node:fs/promises";
import { join } from "node:path";
import vm from "node:vm";
import { createHarness, createRepo, cleanupRepo } from "./helpers/host-harness.mjs";
import { extractConst, extractFunction } from "./helpers/client-harness.mjs";
import {
  DEFAULT_OUTPUT_EXTENSIONS,
  OUTPUT_MANUAL_MAX,
  defaultOutputSettings,
  normalizeOutputSettings,
  sanitizeOutputPatch,
  isDefaultSettings,
} from "../lib/settings.js";

const source = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");

function fixtureServices(root) {
  return {
    sessions: {
      get: (id) => (id === "fixture" ? {
        header: { cwd: root },
        snapshotEvents: () => [{ type: "tool/call", seq: 1, time: 1000, data: { turn: 1, name: "write", arguments: JSON.stringify({ file_path: "docs/a.md" }) } }],
      } : undefined),
    },
  };
}

const manualOf = (body, path) => body.files.find((file) => file.path === path && file.source === "manual");

// —— 设置模型 ——

test("设置：默认值含手动添加开关与迁移标记", () => {
  const defaults = defaultOutputSettings();
  assert.equal(defaults.manualAdd, false);
  assert.equal(defaults.migrated, 0);
  // 默认监控格式已不含压缩包（v0.23.0 起压缩包只在手动添加时追踪）。
  for (const archive of ["zip", "tar", "gz", "tgz", "rar", "7z"]) {
    assert.equal(DEFAULT_OUTPUT_EXTENSIONS.includes(archive), false, archive);
  }
  assert.ok(DEFAULT_OUTPUT_EXTENSIONS.includes("html"));
});

test("设置：旧清单里的压缩包按 migrated 一次性剔除，自定义格式保留", () => {
  const migrated = normalizeOutputSettings({ extensions: ["html", "zip", "customx", "rar"], migrated: 0 });
  assert.deepEqual(migrated.extensions, ["html", "customx"]);
  assert.equal(migrated.migrated, 0);
  // 已完成迁移的清单原样保留（用户后续手动加回的压缩包不再被剔除）。
  const done = normalizeOutputSettings({ extensions: ["html", "zip"], migrated: 1 });
  assert.deepEqual(done.extensions, ["html", "zip"]);
  assert.equal(done.migrated, 1);
});

// —— Host：手动条目 / 隐藏与重现 / 路径校验 ——

test("outputs：手动条目即使没有 write 证据也出现，且 newest-first 排序", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-v0230-manual-");
  try {
    await mkdir(join(root, "extra"), { recursive: true });
    await writeFile(join(root, "extra/manual.txt"), "manual\n");
    const { call } = createHarness(root, fixtureServices(root));
    const body = await call("outputs", { manual: [{ path: "extra/manual.txt", addedAt: Date.now() }], hidden: {} });
    assert.equal(body.status, 200, JSON.stringify(body));
    const entry = manualOf(body, "extra/manual.txt");
    assert.ok(entry, "手动条目应出现在列表");
    assert.equal(entry.name, "manual.txt");
    assert.equal(body.manualCount, 1);
  } finally { await cleanupRepo(root); }
});

test("outputs：manual 也接受浏览器记录表形状 { path: addedAt }", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-v0230-manual-record-");
  try {
    await mkdir(join(root, "extra"), { recursive: true });
    await writeFile(join(root, "extra/record.txt"), "record\n");
    const { call } = createHarness(root, fixtureServices(root, []));
    // 客户端 localStorage 存的是「路径→时间戳」记录表，宿主必须同样接受。
    const body = await call("outputs", { manual: { "extra/record.txt": Date.now() }, hidden: {} });
    assert.equal(body.status, 200, JSON.stringify(body));
    assert.ok(manualOf(body, "extra/record.txt"), "记录表形状的手动条目也应出现在列表");
    assert.equal(body.manualCount, 1);
  } finally { await cleanupRepo(root); }
});

test("outputs：监控格式清空时手动条目仍在（不短路）", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-v0230-empty-");
  try {
    const { call } = createHarness(root, fixtureServices(root));
    await call("settings", { outputs: { extensions: [], manualAdd: true } });
    const body = await call("outputs", { manual: [{ path: "docs/a.md", addedAt: Date.now() }] });
    assert.equal(body.status, 200, JSON.stringify(body));
    assert.ok(manualOf(body, "docs/a.md"), "清空监控格式不应丢手动条目");
    assert.equal(body.manualAdd, true);
    // 没有手动条目时才是真的空列表。
    const empty = await call("outputs", { manual: [] });
    assert.equal(empty.files.length, 0);
  } finally { await cleanupRepo(root); }
});

test("outputs：隐藏表按 mtime 抑制、文件再次改动后重现", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-v0230-revive-");
  try {
    const { call } = createHarness(root, fixtureServices(root));
    const before = await stat(join(root, "docs/a.md"));
    // 隐藏时间晚于当前 mtime：文件应被隐藏。
    const hidden = await call("outputs", { hidden: { "docs/a.md": Math.trunc(before.mtimeMs) + 60000 } });
    assert.equal(hidden.files.some((file) => file.path === "docs/a.md"), false, "隐藏表中的文件不应出现");
    // 隐藏时间早于当前 mtime：文件 mtime 更新过，应重现并回报 revived。
    const revived = await call("outputs", { hidden: { "docs/a.md": 1 } });
    assert.ok(revived.files.some((file) => file.path === "docs/a.md"), "改动后应重现");
    assert.ok(revived.revived.includes("docs/a.md"), "应回报 revived 供客户端清理隐藏表");
  } finally { await cleanupRepo(root); }
});

test("outputs/resolve：文件通过；工作区外 / 目录 / 不存在分别返回错误码", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-v0230-resolve-");
  try {
    const { call } = createHarness(root, fixtureServices(root));
    const ok = await call("outputs/resolve", { path: "docs/a.md" });
    assert.equal(ok.status, 200, JSON.stringify(ok));
    assert.equal(ok.ok, true);
    assert.equal(ok.path, "docs/a.md");

    // 工作区外：存在的文件给 403 outside；不存在的给 404 missing。
    const outside = await call("outputs/resolve", { path: "/etc/hosts" });
    assert.equal(outside.status, 403);
    assert.equal(outside.code, "outside");
    const outsideMissing = await call("outputs/resolve", { path: "../outside.md" });
    assert.equal(outsideMissing.status, 404);
    assert.equal(outsideMissing.code, "missing");
    const dir = await call("outputs/resolve", { path: "docs" });
    assert.equal(dir.status, 400);
    assert.equal(dir.code, "directory");
    const missing = await call("outputs/resolve", { path: "docs/nope.md" });
    assert.equal(missing.status, 404);
    assert.equal(missing.code, "missing");
  } finally { await cleanupRepo(root); }
});

test("outputs：手动条目上限与非法条目收敛", { timeout: 30000 }, async () => {
  const root = await createRepo("hud-v0230-limit-");
  try {
    const { call } = createHarness(root, fixtureServices(root));
    const manual = Array.from({ length: OUTPUT_MANUAL_MAX + 20 }, (_, index) => ({ path: `manual/f${index}.txt`, addedAt: index }));
    const body = await call("outputs", { manual: [...manual, { path: "../escape.txt" }, { path: "/abs.txt" }, null] });
    assert.equal(body.status, 200, JSON.stringify(body));
    assert.equal(body.manualCount, OUTPUT_MANUAL_MAX);
  } finally { await cleanupRepo(root); }
});

// —— 客户端：手动记录 / 隐藏记录 ——

function loadClientHelpers(callImpl) {
  const storage = new Map();
  const localStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => { storage.set(key, String(value)); },
  };
  const refreshed = [];
  const context = vm.createContext({
    globalThis: { localStorage },
    localStorage,
    Number, Object, Set, Math, Date, String, JSON, Array,
    call: callImpl,
    toast: () => {},
  });
  vm.runInContext(
    `${extractConst("OUTPUT_MANUAL_MAX")}\n${extractConst("OUTPUT_MANUAL_KEY")}\n${extractConst("OUTPUT_HIDDEN_KEY")}\n${extractConst("OUTPUT_FORK_KEY")}\n`
    + `${extractFunction("loadJsonStorage")}\n${extractFunction("isStorageRecord")}\n`
    + `${extractFunction("commitStorage")}\n${extractFunction("outputScopeRecord")}\n`
    + `${extractFunction("writeOutputScopeRecord")}\n${extractFunction("inheritOutputScope")}\n`
    + `${extractFunction("optimisticOutputEntry")}\n${extractFunction("withOptimisticOutput")}\n`
    + `${extractConst("outputsRefreshHooks")}\n${extractFunction("notifyOutputsChanged")}\n`
    + `async ${extractFunction("addPathToOutputsModule")}\n`
    + `this.addPathToOutputsModule = addPathToOutputsModule; this.outputScopeRecord = outputScopeRecord; this.writeOutputScopeRecord = writeOutputScopeRecord; this.inheritOutputScope = inheritOutputScope;`
    + ` this.optimisticOutputEntry = optimisticOutputEntry; this.withOptimisticOutput = withOptimisticOutput;`
    + ` this.outputsRefreshHooks = outputsRefreshHooks; this.notifyOutputsChanged = notifyOutputsChanged;`,
    context,
  );
  // 通知集合式刷新：收集所有视图收到的乐观条目。
  context.outputsRefreshHooks.add((entry) => refreshed.push(entry));
  return { context, refreshed, storage };
}

test("客户端：添加路径写手动记录并清掉隐藏记录、触发刷新", async () => {
  const calls = [];
  const { context, refreshed } = loadClientHelpers(async (method, body) => {
    calls.push([method, body]);
    if (method === "outputs") return { files: [] };
    return { ok: true, path: body.path };
  });
  // 预置一条隐藏记录，添加后应被清除。
  context.writeOutputScopeRecord("dsh-awesome-hud:outputs-hidden:v1", "s1", { "docs/a.md": 1 });
  const result = await context.addPathToOutputsModule("s1", "/repo", "docs/a.md");
  assert.equal(result, "ok");
  assert.deepEqual(context.outputScopeRecord("dsh-awesome-hud:outputs-manual:v1", "s1")["docs/a.md"] !== undefined, true);
  assert.equal(context.outputScopeRecord("dsh-awesome-hud:outputs-hidden:v1", "s1")["docs/a.md"], undefined);
  assert.equal(refreshed.length, 1);
  assert.equal(refreshed[0]?.path, "docs/a.md");
});

// v0.23.0：添加后立即展示——乐观条目置顶插入，按 path 去重，旧宿主/未就绪状态不插入。
test("客户端：乐观插入置顶并按 path 去重", () => {
  const { context } = loadClientHelpers(async () => ({ files: [] }));
  const entry = context.optimisticOutputEntry(
    { ok: true, path: "docs/a.md", name: "a.md", dir: "docs", absolutePath: "/abs/docs/a.md", mtime: 123 },
    "fallback.md",
  );
  assert.equal(entry.path, "docs/a.md");
  assert.equal(entry.name, "a.md");
  assert.equal(entry.dir, "docs");
  assert.equal(entry.absolutePath, "/abs/docs/a.md");
  assert.equal(entry.time, 123);
  assert.equal(entry.manual, true);
  const prev = { limit: 10, truncated: false, files: [{ path: "auto.json" }], manualAdd: true, manualCount: 0 };
  const next = context.withOptimisticOutput(prev, entry);
  assert.deepEqual(Array.from(next.files, (file) => file.path), ["docs/a.md", "auto.json"], "新条目插到列表顶部");
  assert.equal(next.manualAdd, true, "保留原有状态字段");
  assert.equal(context.withOptimisticOutput(next, entry), next, "同一 path 已存在时原样返回（去重）");
  assert.equal(context.withOptimisticOutput(null, entry), null, "快照未就绪时不插入");
  assert.equal(context.withOptimisticOutput({ ...prev, unsupported: true }, entry).unsupported, true, "旧宿主不支持时保持原状态");
});

// v0.23.0：通知集合支持多视图；单个回调异常不影响其它视图。
test("客户端：产物刷新通知为集合式，多视图都收到且单回调异常不影响其它", () => {
  const { context } = loadClientHelpers(async () => ({ files: [] }));
  const views = [];
  const broken = () => { throw new Error("boom"); };
  const first = (entry) => views.push(["first", entry?.path]);
  const second = (entry) => views.push(["second", entry?.path]);
  context.outputsRefreshHooks.add(broken);
  context.outputsRefreshHooks.add(first);
  context.outputsRefreshHooks.add(second);
  context.notifyOutputsChanged({ path: "docs/a.md" });
  assert.deepEqual(views, [["first", "docs/a.md"], ["second", "docs/a.md"]], "异常回调之后的视图仍被通知");
  context.outputsRefreshHooks.delete(first);
  context.outputsRefreshHooks.delete(second);
  context.outputsRefreshHooks.delete(broken);
  context.notifyOutputsChanged({ path: "docs/b.md" });
  assert.equal(views.length, 2, "注销后不再收到通知");
});

// v0.23.0：两个添加入口（Git 菜单 / 模块输入行）都提交乐观条目，刷新带序号且只接受最新响应。
test("客户端：两个添加入口都触发乐观刷新，刷新只接受最新序号", () => {
  assert.match(source, /notifyOutputsChanged\(optimisticOutputEntry\(resolved, normalized\)\)/, "Git 菜单入口乐观插入");
  assert.match(source, /notifyOutputsChanged\(optimisticOutputEntry\(resolved, path\)\)/, "模块输入行入口乐观插入");
  assert.match(source, /withOptimisticOutput\(prev, entry\)/);
  assert.match(source, /const seq = \+\+outputsRequestSeq;/, "每次刷新分配单调序号");
  assert.match(source, /if \(!alive \|\| seq !== outputsRequestSeq\) return;/, "过期响应被丢弃");
});

// v0.23.0：旧宿主没有 outputs/resolve 时返回 unsupported，且不能写伪成功的手动记录。
test("客户端：旧宿主缺少 outputs/resolve 时返回 unsupported 且不写记录", async () => {
  const { context, refreshed } = loadClientHelpers(async (method) => {
    if (method === "outputs") return { files: [] };
    throw new Error("unknown method: outputs/resolve");
  });
  assert.equal(await context.addPathToOutputsModule("s1", "/repo", "docs/a.md"), "unsupported");
  assert.equal(context.outputScopeRecord("dsh-awesome-hud:outputs-manual:v1", "s1")["docs/a.md"], undefined);
  assert.equal(refreshed.length, 0);
});

test("客户端：已在列表 / 工作区外 / 手动条数上限分别返回 listed、outside、limit", async () => {
  let mode = "listed";
  const { context } = loadClientHelpers(async (method) => {
    if (method === "outputs") return { files: mode === "listed" ? [{ path: "docs/a.md" }] : [] };
    return { ok: false, code: "outside", message: "工作区外" };
  });
  assert.equal(await context.addPathToOutputsModule("s1", "/repo", "docs/a.md"), "listed");
  assert.equal(await context.addPathToOutputsModule("s1", "/repo", "docs/b.md"), "outside");
  // 塞满手动条目后返回 limit。
  const full = {};
  for (let index = 0; index < OUTPUT_MANUAL_MAX; index++) full[`f${index}.txt`] = index;
  context.writeOutputScopeRecord("dsh-awesome-hud:outputs-manual:v1", "s1", full);
  assert.equal(await context.addPathToOutputsModule("s1", "/repo", "docs/c.md"), "limit");
});

// —— 客户端：分支会话继承手动添加 / 删除记录（v0.23.1）——

test("分支继承：子会话复制父会话的手动与隐藏记录，并写入一次性标记", () => {
  const { context } = loadClientHelpers(async () => ({ files: [] }));
  context.writeOutputScopeRecord("dsh-awesome-hud:outputs-manual:v1", "parent", { "docs/a.md": 1 });
  context.writeOutputScopeRecord("dsh-awesome-hud:outputs-hidden:v1", "parent", { "docs/b.md": 2 });

  assert.equal(context.inheritOutputScope("parent", "child"), true, "首次继承应发生");
  assert.deepEqual({ ...context.outputScopeRecord("dsh-awesome-hud:outputs-manual:v1", "child") }, { "docs/a.md": 1 });
  assert.deepEqual({ ...context.outputScopeRecord("dsh-awesome-hud:outputs-hidden:v1", "child") }, { "docs/b.md": 2 });
  const marker = context.outputScopeRecord("dsh-awesome-hud:outputs-fork:v1", "child");
  assert.equal(marker.inheritedFrom, "parent");

  // 只继承一次：之后子会话自己「重现/清理」出的记录不会被父会话再次覆盖。
  assert.equal(context.inheritOutputScope("parent", "child"), false, "同一来源不重复继承");
  context.writeOutputScopeRecord("dsh-awesome-hud:outputs-hidden:v1", "child", {});
  assert.equal(context.inheritOutputScope("parent", "child"), false, "清空隐藏表后也不再从父会话灌回");
  assert.deepEqual({ ...context.outputScopeRecord("dsh-awesome-hud:outputs-hidden:v1", "child") }, {});
});

test("分支继承：子会话已有手动条目时不覆盖，只补隐藏记录", () => {
  const { context } = loadClientHelpers(async () => ({ files: [] }));
  context.writeOutputScopeRecord("dsh-awesome-hud:outputs-manual:v1", "parent", { "docs/a.md": 1 });
  context.writeOutputScopeRecord("dsh-awesome-hud:outputs-hidden:v1", "parent", { "docs/b.md": 2 });
  context.writeOutputScopeRecord("dsh-awesome-hud:outputs-manual:v1", "child", { "docs/own.md": 1 });

  assert.equal(context.inheritOutputScope("parent", "child"), true, "隐藏记录仍会继承");
  assert.deepEqual({ ...context.outputScopeRecord("dsh-awesome-hud:outputs-manual:v1", "child") }, { "docs/own.md": 1 }, "已有手动条目不覆盖");
  assert.deepEqual({ ...context.outputScopeRecord("dsh-awesome-hud:outputs-hidden:v1", "child") }, { "docs/b.md": 2 });
});

test("分支继承：自身或空来源不生效；客户端在收到 forkSource 后触发继承", () => {
  const { context } = loadClientHelpers(async () => ({ files: [] }));
  assert.equal(context.inheritOutputScope("s1", "s1"), false);
  assert.equal(context.inheritOutputScope("", "s1"), false);
  // 接线：refreshOutputs 拿到宿主回报的 forkSource 后先继承记录、再立即重拉。
  assert.match(source, /const forkSource = typeof body\.forkSource === "string"/);
  assert.match(source, /inheritOutputScope\(forkSource, sessionId\)/);
});

// —— 上下文明细百分比 ——

test("上下文：明细百分比一位小数，悬浮面板百分比用灰色独立列", () => {
  assert.match(source, /part\.percent\.toFixed\(1\)/);
  assert.match(source, /hud-context-tip-percent/);
  // 列表行与悬浮面板都不再四舍五入成整数。
  assert.doesNotMatch(source, /Math\.round\(part\.percent\)/);
});

test("产物折叠数量：旧配置默认为 5，写入只接受 1 到 20 的整数", () => {
  assert.equal(normalizeOutputSettings({ maxCount: 12 }).previewCount, 5);
  for (const previewCount of [1, 5, 12, 20]) {
    assert.deepEqual(sanitizeOutputPatch({ previewCount }).patch, { previewCount });
    assert.equal(normalizeOutputSettings({ maxCount: 5, previewCount }).previewCount, previewCount);
    assert.equal(isDefaultSettings({ outputs: { previewCount } }), previewCount === 5);
  }
  for (const previewCount of [0, -1, 21, 2.5, "7", null, false, NaN]) {
    assert.equal(sanitizeOutputPatch({ previewCount, maxCount: 15 }), null);
    assert.equal(normalizeOutputSettings({ previewCount }).previewCount, 5);
  }
});
