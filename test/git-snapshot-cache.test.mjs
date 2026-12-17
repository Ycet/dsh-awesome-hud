// dsh-awesome-hud — v0.22.2：宿主 git 快照缓存（单飞 / TTL / LRU / 代次守卫）回归。
//  1) 相同 cwd 的并发读取共用一次采集
//  2) 1.5s 内复用缓存，过期后重新采集
//  3) 超过容量按 LRU 淘汰，并同步清理代次记录
//  4) 写操作触发的 fresh 采集先返回后，迟到的旧在途结果不得覆盖新快照（v0.22.0 起“写后不刷新”的宿主侧根因）
import assert from "node:assert/strict";
import { isAbsolute, relative, sep } from "node:path";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { extractFunctionFrom } from "./helpers/client-harness.mjs";

const hostSource = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");
const fnText = extractFunctionFrom(hostSource, "readGitSnapshotCached");

/** 构造可手动 resolve 的采集桩：每次调用记录一个槽位，测试可精确控制“哪个请求先返回”。 */
function collector() {
  const calls = [];
  const collect = (subprocess, cwd) => new Promise((resolve, reject) => { calls.push({ kind: "call", cwd, resolve, reject }); });
  return { calls, collect };
}

/** 在独立沙箱里装载 readGitSnapshotCached，时钟可控，避免真实等待 1.5s。 */
function loadCache({ clock = { now: 1000 } } = {}) {
  const stub = collector();
  const sandbox = {
    isAbsolute, relative, sep,
    collectGitSnapshot: stub.collect,
    GIT_SNAPSHOT_TTL_MS: 1500,
    GIT_SNAPSHOT_CACHE_SIZE: 16,
    Date: { now: () => clock.now },
  };
  const context = vm.createContext(sandbox);
  const invalidateText = extractFunctionFrom(hostSource, "invalidateGitSnapshots");
  const { read, invalidate } = vm.runInContext(`${fnText}\n${invalidateText}\n({ read: readGitSnapshotCached, invalidate: invalidateGitSnapshots });`, context);
  return {
    calls: stub.calls,
    clock,
    read, invalidate,
    cache: { snapshots: new Map(), inflight: new Map(), tokens: new Map() },
  };
}

/** 立刻完成下一个挂起采集。 */
async function settle(calls, index, snapshot) {
  calls[index].resolve(snapshot);
  await new Promise((resolve) => setImmediate(resolve));
}

test("单飞：同一 cwd 的并发读取只发起一次采集", async () => {
  const { calls, read, cache } = loadCache();
  const first = read(cache, {}, "/repo");
  const second = read(cache, {}, "/repo");
  assert.equal(calls.length, 1, "并发读取必须共用同一份在途结果");
  await settle(calls, 0, { isRepo: true, branch: "main" });
  assert.deepEqual(await first, { isRepo: true, branch: "main" });
  assert.deepEqual(await second, { isRepo: true, branch: "main" });
});

test("TTL：过期前复用缓存，过期后重新采集", async () => {
  const { calls, read, cache, clock } = loadCache();
  const first = read(cache, {}, "/repo");
  await settle(calls, 0, { isRepo: true, branch: "main" });

  clock.now = 2400; // 距采集 1400ms，仍在 1500ms 内
  const cached = read(cache, {}, "/repo");
  assert.equal(calls.length, 1, "TTL 内不得重复采集");
  assert.deepEqual(await cached, await first);

  clock.now = 2600; // 1600ms，已过期
  const expired = read(cache, {}, "/repo");
  assert.equal(calls.length, 2, "过期后必须重新采集");
  await settle(calls, 1, { isRepo: true, branch: "dev" });
  assert.equal((await expired).branch, "dev");
});

test("LRU：超过容量淘汰最久未用的 cwd，并清理其代次记录", async () => {
  const cache = { snapshots: new Map(), inflight: new Map(), tokens: new Map() };
  const stub = collector();
  const sandbox = {
    isAbsolute, relative, sep,
    collectGitSnapshot: stub.collect,
    GIT_SNAPSHOT_TTL_MS: 1500,
    GIT_SNAPSHOT_CACHE_SIZE: 2,
    Date: { now: () => 1000 },
  };
  const read = vm.runInContext(`${fnText}\nreadGitSnapshotCached;`, vm.createContext(sandbox));
  for (const [index, cwd] of ["/a", "/b", "/c"].entries()) {
    const pending = read(cache, {}, cwd);
    await settle(stub.calls, index, { isRepo: true, branch: cwd });
    await pending;
  }
  assert.equal(cache.snapshots.size, 2, "缓存不得超过容量");
  assert.equal(cache.snapshots.has("/a"), false, "最久未用的 /a 必须被淘汰");
  assert.equal(cache.tokens.has("/a"), false, "淘汰时同步清理代次，避免脏代次卡住后续写入");

  // 淘汰后再读 /a：必须重新采集，而不是命中残留代次被丢弃。
  const reread = read(cache, {}, "/a");
  assert.equal(stub.calls.length, 4, "被淘汰的 cwd 必须重新采集");
  await settle(stub.calls, 3, { isRepo: true, branch: "a2" });
  assert.equal((await reread).branch, "a2");
});

test("代次守卫：迟到的旧在途结果不得覆盖写操作后的新快照", async () => {
  const { calls, read, cache, invalidate } = loadCache();
  const slow = read(cache, {}, "/repo");            // 代次 1：写操作前发出的轮询
  invalidate(cache, "/repo");
  const fresh = read(cache, {}, "/repo");     // 代次 2：写操作后的强制重建
  assert.equal(calls.length, 2, "fresh 必须绕过旧的在途请求");

  // fresh 先返回（写后的状态），随后旧请求才返回（写前的状态）
  await settle(calls, 1, { isRepo: true, branch: "after-write" });
  assert.equal((await fresh).branch, "after-write");
  await settle(calls, 0, { isRepo: true, branch: "before-write" });
  assert.equal((await slow).branch, "before-write", "旧请求仍回给它自己的调用方");

  // 后续读取必须拿到写后的缓存，不能被迟到的旧结果覆盖。
  const after = await read(cache, {}, "/repo");
  assert.equal(after.branch, "after-write", "迟到的旧结果不得覆盖新快照");
  assert.equal(calls.length, 2, "缓存命中，不应再发起第三次采集");
});
