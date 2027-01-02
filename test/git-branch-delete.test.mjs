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

test('客户端：分支行提供重命名，仅可删除分支显示删除，二次确认后调用宿主', async () => {
  const client = await readFile(join(root, 'lib/client.js'), 'utf8');
  assert.match(client, /className: "hud-branch-item"/);
  assert.match(client, /v0\.29\.0：所有分支都提供重命名/);
  assert.match(client, /className: "hud-branch-rename-btn"/);
  assert.match(client, /const canDelete = !current && !disabled;/);
  assert.match(client, /const deleteButton = canDelete \? react\.createElement\("button", \{/);
  assert.match(client, /"aria-label": t\("gitBranchDeleteConfirm"\)/);
  assert.match(client, /call\("git\/delete-branch", \{ \.\.\.gitTarget, deferSnapshot: true, branch: name \}\)/);
  assert.match(client, /setBranchList\(\(prev\) => \(Array\.isArray\(prev\) \? prev\.filter\(\(item\) => item !== name\) : prev\)\)/);
});

test('取消删除后鼠标焦点不再锁住操作栏，保留确认、键盘及触屏操作', async () => {
  const client = await readFile(join(root, 'lib/client.js'), 'utf8');
  // React 会复用取消按钮，取消后即使焦点仍在，鼠标移出也应恢复默认隐藏。
  assert.match(client, /\.hud-branch-actions\{[^}]*opacity:0;pointer-events:none/);
  assert.doesNotMatch(client, /\.hud-branch-actions:focus-within/);
  assert.match(client, /className: "hud-branch-actions",\s*"data-confirming": confirming/);
  assert.match(client, /\.hud-branch-item:hover \.hud-branch-actions,\.hud-branch-item:has\(:focus-visible\) \.hud-branch-actions,\.hud-branch-actions\[data-confirming=true\]:focus-within\{opacity:1;pointer-events:auto\}/);
  assert.match(client, /@media\(hover:none\)\{\.hud-branch-actions\{opacity:1;pointer-events:auto\}\}/);
});

test('宿主：只做安全删除，不使用 -D 强删', async () => {
  const host = await readFile(join(root, 'lib/index.js'), 'utf8');
  const start = host.indexOf('async "git/delete-branch"(payload)');
  assert.ok(start >= 0, 'git/delete-branch 缺失');
  const body = host.slice(start, start + 1300);
  assert.match(body, /\["branch", "-d", branch\]/);
  assert.doesNotMatch(body, /"-D"/);
  assert.match(host, /async "git\/delete-branch"\(/);
});
