// dsh-awesome-hud — v0.22.0：Git 分支下拉菜单删除分支
import assert from 'node:assert/strict';
import test from 'node:test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness, createRepo, cleanupRepo, gitIn } from './helpers/host-harness.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test('已合并分支：git branch -d 删除成功并刷新状态', { timeout: 30000 }, async () => {
  const repo = await createRepo('hud-branch-del-ok-');
  try {
    await gitIn(repo, ['checkout', '-b', 'feat-merged']);
    await writeFile(join(repo, 'feat.txt'), 'x\n');
    await gitIn(repo, ['add', '-A']);
    await gitIn(repo, ['commit', '-q', '-m', 'feat: merged']);
    await gitIn(repo, ['checkout', 'main']);
    await gitIn(repo, ['merge', '-q', '--ff-only', 'feat-merged']);
    const { call } = createHarness(repo);
    const body = await call('git/delete-branch', { branch: 'feat-merged' });
    assert.equal(body.status, 200, JSON.stringify(body));
    const list = await gitIn(repo, ['branch', '--format=%(refname:short)']);
    assert.ok(!list.split('\n').includes('feat-merged'), '分支应被删除');
  } finally { await cleanupRepo(repo); }
});

test('当前分支：拒绝删除', { timeout: 30000 }, async () => {
  const repo = await createRepo('hud-branch-del-current-');
  try {
    const { call } = createHarness(repo);
    const body = await call('git/delete-branch', { branch: 'main' });
    assert.equal(body.status, 400, JSON.stringify(body));
    assert.match(body.error, /当前所在的分支/);
  } finally { await cleanupRepo(repo); }
});

test('存在未合并提交：git 拒绝删除，分支保留', { timeout: 30000 }, async () => {
  const repo = await createRepo('hud-branch-del-unmerged-');
  try {
    await gitIn(repo, ['checkout', '-b', 'feat-open']);
    await writeFile(join(repo, 'open.txt'), 'y\n');
    await gitIn(repo, ['add', '-A']);
    await gitIn(repo, ['commit', '-q', '-m', 'feat: unmerged']);
    await gitIn(repo, ['checkout', 'main']);
    const { call } = createHarness(repo);
    const body = await call('git/delete-branch', { branch: 'feat-open' });
    assert.equal(body.status, 400, JSON.stringify(body));
    assert.match(body.error, /not fully merged|未合并/i);
    const list = await gitIn(repo, ['branch', '--format=%(refname:short)']);
    assert.ok(list.split('\n').includes('feat-open'), '分支应保留');
  } finally { await cleanupRepo(repo); }
});

test('不存在的分支：返回 404', { timeout: 30000 }, async () => {
  const repo = await createRepo('hud-branch-del-missing-');
  try {
    const { call } = createHarness(repo);
    const body = await call('git/delete-branch', { branch: 'no-such-branch' });
    assert.equal(body.status, 404, JSON.stringify(body));
    assert.match(body.error, /不存在/);
  } finally { await cleanupRepo(repo); }
});

test('客户端：分支行非当前分支才显示删除，二次确认后调用宿主', async () => {
  const client = await readFile(join(root, 'lib/client.js'), 'utf8');
  assert.match(client, /className: "hud-branch-item"/);
  assert.match(client, /v0\.22\.0：当前分支不显示删除按钮/);
  assert.match(client, /current \? null : react\.createElement\("span", \{\s*className: "hud-branch-actions"/);
  assert.match(client, /"aria-label": t\("gitBranchDeleteConfirm"\)/);
  assert.match(client, /call\("git\/delete-branch", \{ sessionId: props\.sessionId, cwd: props\.cwd, deferSnapshot: true, branch: name \}\)/);
  assert.match(client, /setBranchList\(\(prev\) => \(Array\.isArray\(prev\) \? prev\.filter\(\(item\) => item !== name\) : prev\)\)/);
});

test('宿主：只做安全删除，不使用 -D 强删', async () => {
  const host = await readFile(join(root, 'lib/index.js'), 'utf8');
  const start = host.indexOf('async "git/delete-branch"(payload)');
  assert.ok(start >= 0, 'git/delete-branch 缺失');
  const body = host.slice(start, start + 1300);
  assert.match(body, /\["branch", "-d", branch\]/);
  assert.doesNotMatch(body, /"-D"/);
  assert.match(host, /method === "git\/delete-branch"/);
});
