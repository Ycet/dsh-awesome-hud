// dsh-awesome-hud — Git 模块性能修复回归（v0.22.1）
//
// 覆盖宿主侧三处优化：未跟踪文件行数改由 Node 统计（不再每个文件跑一次
// `git diff --no-index`）、快照命令并行、按 cwd 的 1.5s TTL 缓存与 single-flight
// 合并，以及写操作后的强制刷新回填。断言以「git 子进程 spawn 次数」为准——
// 这是本次修复的核心收益，也防止以后回退成逐文件跑 git。
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHarness, createRepo, cleanupRepo, fileOf, localSubprocess } from './helpers/host-harness.mjs';

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** 包装真实 git subprocess：统计 spawn 次数（用来验证缓存/并行/计数实现）。 */
function countingSubprocess() {
  const base = localSubprocess();
  const stats = { spawns: 0 };
  return {
    stats,
    adapter: {
      spawn(args) {
        stats.spawns += 1;
        return base.spawn(args);
      },
    },
  };
}

/**
 * 一次快照所需的 git 子进程数（固定并发）：仓库判定、当前分支、前缀/根、status、
 * 两条 numstat。未跟踪文件不再逐个跑 git，所以文件再多这个数字也不变。
 */
const SNAPSHOT_SPAWNS = 6;

test('未跟踪文件行数由 Node 统计：不额外 spawn git 子进程', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-perf-count-');
  try {
    const { stats, adapter } = countingSubprocess();
    const { call } = createHarness(root, { subprocess: adapter });
    const clean = await call('git');
    assert.equal(clean.status, 200);
    assert.equal(stats.spawns, SNAPSHOT_SPAWNS);

    // 三种未跟踪文件：普通多行（2 行）、空文件（0 行）、含 NUL 的二进制（无法按行统计）。
    await writeFile(join(root, 'multi.txt'), 'a\nb\n');
    await writeFile(join(root, 'empty.txt'), '');
    await writeFile(join(root, 'binary.bin'), Buffer.from([0x00, 0x01, 0x02, 0x0a]));

    // 绕过 TTL 拿新快照：spawn 次数仍应等于一次快照的固定并发命令数。
    await sleep(1600);
    stats.spawns = 0;
    const dirty = await call('git');
    assert.equal(stats.spawns, SNAPSHOT_SPAWNS, '未跟踪文件不应再逐个跑 git');

    const multi = fileOf(dirty, 'multi.txt');
    assert.equal(multi.status, '?');
    assert.equal(multi.untrackedCounted, true);
    assert.equal(multi.added, 2);
    assert.equal(fileOf(dirty, 'empty.txt').added, 0);
    assert.equal(fileOf(dirty, 'binary.bin').added, null);
  } finally { await cleanupRepo(root); }
});

test('TTL 内重复读取命中缓存：不再 spawn git', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-perf-ttl-');
  try {
    const { stats, adapter } = countingSubprocess();
    const { call } = createHarness(root, { subprocess: adapter });
    await call('git');
    const afterFirst = stats.spawns;
    assert.equal(afterFirst, SNAPSHOT_SPAWNS);

    stats.spawns = 0;
    const again = await call('git');
    assert.equal(again.status, 200);
    assert.equal(stats.spawns, 0, '1.5s 内应命中缓存');
    assert.equal(again.isRepo, true);

    await sleep(1600);
    stats.spawns = 0;
    await call('git');
    assert.equal(stats.spawns, SNAPSHOT_SPAWNS, 'TTL 过期后应重新采集');
  } finally { await cleanupRepo(root); }
});

test('并发读取合并为一次采集（single-flight）', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-perf-flight-');
  try {
    const { stats, adapter } = countingSubprocess();
    const { call } = createHarness(root, { subprocess: adapter });
    stats.spawns = 0;
    const results = await Promise.all([call('git'), call('git'), call('git'), call('git')]);
    for (const snapshot of results) assert.equal(snapshot.status, 200);
    assert.equal(stats.spawns, SNAPSHOT_SPAWNS, '4 个并发请求只应跑一次快照命令');
  } finally { await cleanupRepo(root); }
});

test('写操作后强制刷新并回填缓存：不等待 TTL 即可看到变化', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-perf-write-');
  try {
    const { stats, adapter } = countingSubprocess();
    const { call } = createHarness(root, { subprocess: adapter });
    await call('git');
    await writeFile(join(root, 'fresh.txt'), 'new\n');

    const staged = await call('git/stage', { path: 'fresh.txt' });
    assert.equal(staged.status, 200);
    assert.equal(fileOf(staged, 'fresh.txt').staged, true);

    // 写后已 fresh 回填缓存：紧接着读快照不应再 spawn git。
    stats.spawns = 0;
    const after = await call('git');
    assert.equal(stats.spawns, 0);
    assert.equal(fileOf(after, 'fresh.txt').staged, true);
  } finally { await cleanupRepo(root); }
});

test('客户端接线：内容指纹去重、memo 与忙碌态守卫均已接入', async () => {
  const source = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8');
  const count = (pattern) => (source.match(pattern) ?? []).length;

  assert.match(source, /function gitSnapshotKeyOf\(snapshot\)/);
  assert.equal(count(/snapshotKey !== gitSnapshotKeyRef\.current/g), 2, '两处轮询都要去重');
  assert.equal(count(/gitSnapshotKeyRef\.current = snapshotKey;/g), 2, '两处轮询成功后都记录指纹');
  assert.match(source, /const MemoGitModule = react\.memo\(GitModule\);/);
  assert.match(source, /react\.createElement\(MemoGitModule, \{/);
  assert.equal(count(/onGit: gitOnSnapshot,/g), 1, 'git 渲染项使用稳定回调');
  assert.equal(count(/const stagedTree = react\.useMemo/g), 1);
  assert.equal(count(/const changesTree = react\.useMemo/g), 1);
  assert.match(source, /if \(writingRef\.current\) return;/);
  assert.ok(count(/disabled: writing !== null,/g) >= 4, '行内与表头按钮都要置灰');
  assert.equal(count(/countText: writing !== null \? t\("gitBusy"\)/g), 1);
  assert.match(source, /gitBusy: "正在执行…",/);
  assert.match(source, /gitBusy: "Working…",/);
});
