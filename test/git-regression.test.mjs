// dsh-awesome-hud — git 功能回归（真实 git + 真实 host 路由）
//
// 覆盖 Git 模块用到的全部 host 接口：快照、暂存/取消暂存、提交、AI 生成提交信息、
// 撤销（单文件/全部）、分支列表与创建、切换分支、合并、提交图（含分页）、reset 与
// 其资格校验、以及非 ASCII / 含空格文件名的边界。所有断言同时校验接口返回与仓库真实状态。
import assert from 'node:assert/strict';
import test from 'node:test';
import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHarness, createRepo, cleanupRepo, fileOf, gitIn } from './helpers/host-harness.mjs';

const exists = async (path) => stat(path).then(() => true, () => false);

test('SHA-256 仓库能加载图谱，并对完整提交 ID 执行分支和回退操作', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hud-git-sha256-'));
  try {
    await gitIn(root, ['init', '--object-format=sha256', '-b', 'main']);
    await gitIn(root, ['config', 'user.name', 'HUD Test']);
    await gitIn(root, ['config', 'user.email', 'hud-test@example.invalid']);
    await gitIn(root, ['config', 'commit.gpgsign', 'false']);
    await gitIn(root, ['commit', '--allow-empty', '-m', 'first']);
    const first = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();
    await gitIn(root, ['commit', '--allow-empty', '-m', 'second']);
    const second = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();
    const { call } = createHarness(root);
    const graph = await call('git/graph', { offset: 0 });
    assert.equal(graph.status, 200);
    assert.deepEqual(graph.commits.map((commit) => commit.hash), [second, first]);
    assert.deepEqual(graph.commits[0].parents, [first]);
    assert.equal((await call('git/reset-status', { commit: first })).allowed, true);
    assert.equal((await call('git/create-branch', { branch: 'fixture', commit: second })).status, 200);
    const { resetRevision } = await call('git/reset-status', { commit: first });
    assert.equal((await call('git/reset', { commit: first, mode: 'soft', resetRevision })).status, 200);
    assert.equal((await gitIn(root, ['rev-parse', 'HEAD'])).trim(), first);
  } finally { await cleanupRepo(root); }
});

test('快照与分支列表：返回当前分支、变更计数与文件明细', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-snap-');
  try {
    const { call } = createHarness(root);
    const snap = await call('git');
    assert.equal(snap.status, 200);
    assert.equal(snap.isRepo, true);
    assert.equal(snap.branch, 'main');
    assert.equal(snap.changedCount, 0);
    assert.deepEqual(Array.from(snap.files), []);
    assert.deepEqual({ ...snap.counts }, { staged: 0, unstaged: 0 });

    await writeFile(join(root, 'tracked.txt'), 'two\n');
    await writeFile(join(root, 'fresh.txt'), 'new\n');
    await rm(join(root, 'docs/a.md'));
    // v0.22.1：宿主快照缓存 TTL 1.5s，裸写文件不会使缓存失效，等它过期再读。
    await new Promise(resolve => setTimeout(resolve, 1600));
    const dirty = await call('git');
    assert.equal(dirty.changedCount, 3);
    assert.equal(fileOf(dirty, 'tracked.txt').status, 'M');
    assert.equal(fileOf(dirty, 'tracked.txt').unstaged, true);
    assert.equal(fileOf(dirty, 'fresh.txt').status, '?');
    assert.equal(fileOf(dirty, 'fresh.txt').untrackedCounted, true);
    assert.equal(fileOf(dirty, 'docs/a.md').status, 'D');
    assert.deepEqual({ ...dirty.counts }, { staged: 0, unstaged: 3 });

    const branches = await call('git/branches');
    assert.deepEqual(Array.from(branches.branches), ['main']);
    assert.equal(branches.current, 'main');
  } finally { await cleanupRepo(root); }
});

test('快照：中文路径分别返回暂存和未暂存行数，二进制不返回伪造的零行', async () => {
  const root = await createRepo('hud-reg-numstat-');
  try {
    const path = '原型 说明.html';
    await writeFile(join(root, path), 'original\nkeep\n');
    await writeFile(join(root, 'asset.bin'), Buffer.from([0, 1]));
    await gitIn(root, ['add', '--', path, 'asset.bin']);
    await gitIn(root, ['commit', '-q', '-m', 'test: seed files']);
    await writeFile(join(root, path), 'staged\nkeep\nextra\n');
    await gitIn(root, ['add', '--', path]);
    await writeFile(join(root, path), 'staged\nextra\n');
    await writeFile(join(root, 'asset.bin'), Buffer.from([0, 2]));
    await gitIn(root, ['config', 'core.quotePath', 'true']);
    await gitIn(root, ['config', 'diff.relative', 'true']);

    const { call } = createHarness(join(root, 'docs'));
    const snapshot = await call('git');
    assert.equal(snapshot.status, 200);
    const file = fileOf(snapshot, path);
    assert.equal(file.staged && file.unstaged, true);
    assert.deepEqual([file.added, file.deleted], [2, 2]);
    assert.deepEqual(file.stagedStats, { added: 2, deleted: 1 });
    assert.deepEqual(file.unstagedStats, { added: 0, deleted: 1 });
    const binary = fileOf(snapshot, 'asset.bin');
    assert.deepEqual([binary.added, binary.deleted, binary.unstagedStats], [null, null, null]);
  } finally { await cleanupRepo(root); }
});

test('暂存与取消暂存：单个、全部、跨 500 文件分批都正确', { timeout: 60000 }, async () => {
  const root = await createRepo('hud-reg-stage-');
  try {
    const { call } = createHarness(root);
    await writeFile(join(root, 'tracked.txt'), 'two\n');
    await writeFile(join(root, 'fresh.txt'), 'new\n');

    // 单个文件
    const staged = await call('git/stage', { path: 'fresh.txt' });
    assert.equal(staged.status, 200);
    assert.equal(staged.counts.staged, 1);
    assert.equal(fileOf(staged, 'fresh.txt').staged, true);
    const unstaged = await call('git/unstage', { path: 'fresh.txt' });
    assert.equal(unstaged.status, 200);
    assert.equal(unstaged.counts.staged, 0);
    assert.equal(fileOf(unstaged, 'fresh.txt').status, '?');

    // 暂存区外/不存在的文件
    const missing = await call('git/stage', { path: 'nope.txt' });
    assert.equal(missing.status, 404);
    assert.match(missing.error, /未找到变更文件/);

    // 全部：修改 + 未跟踪 + 删除
    await rm(join(root, 'docs/a.md'));
    const all = await call('git/stage-all');
    assert.equal(all.status, 200);
    assert.equal(all.counts.staged, 3);
    assert.equal(fileOf(all, 'docs/a.md').status, 'D');
    const clearedAll = await call('git/unstage-all');
    assert.equal(clearedAll.status, 200);
    assert.equal(clearedAll.counts.staged, 0);
    assert.equal(clearedAll.counts.unstaged, 3);
    assert.equal(fileOf(clearedAll, 'docs/a.md').status, 'D');

    // 空暂存区再次取消暂存
    const empty = await call('git/unstage-all');
    assert.equal(empty.status, 400);
    assert.match(empty.error, /没有已暂存的变更/);

    // 跨 500 文件分批（stage-all / unstage-all 内部按 500 分组）
    await mkdir(join(root, 'bulk'));
    for (let index = 0; index < 520; index += 1) await writeFile(join(root, `bulk/f${index}.txt`), `${index}\n`);
    const bulk = await call('git/stage-all');
    assert.equal(bulk.status, 200);
    assert.equal(bulk.counts.staged - clearedAll.counts.unstaged, 520, '520 个新文件必须全部暂存');
    const bulkCleared = await call('git/unstage-all');
    assert.equal(bulkCleared.status, 200);
    assert.equal(bulkCleared.counts.staged, 0);
    assert.equal(fileOf(bulkCleared, 'bulk/f519.txt').status, '?');
  } finally { await cleanupRepo(root); }
});

test('提交：正常提交、空暂存区与非法信息都被正确拒绝', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-commit-');
  try {
    const { call } = createHarness(root);
    await writeFile(join(root, 'tracked.txt'), 'two\n');

    const nothing = await call('git/commit', { message: 'x' });
    assert.equal(nothing.status, 400);
    assert.match(nothing.error, /没有可提交的变更/);

    await call('git/stage-all');
    const blank = await call('git/commit', { message: '   ' });
    assert.equal(blank.status, 400);
    assert.match(blank.error, /提交信息不能为空/);

    const tooLong = await call('git/commit', { message: 'x'.repeat(2001) });
    assert.equal(tooLong.status, 400);
    assert.match(tooLong.error, /提交信息过长/);

    const message = '[261015] hud-regression v0.0.2：回归验证提交';
    const committed = await call('git/commit', { message });
    assert.equal(committed.status, 200, JSON.stringify(committed));
    assert.equal(committed.counts.staged, 0);
    assert.equal(committed.changedCount, 0);
    const log = await gitIn(root, ['log', '--pretty=format:%s']);
    assert.equal(log.split('\n')[0], message);
    assert.equal(log.split('\n').length, 2);
  } finally { await cleanupRepo(root); }
});

test('提交：多行提交信息完整写入，CRLF 统一为 LF', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-commit-multiline-');
  try {
    const { call } = createHarness(root);
    await writeFile(join(root, 'tracked.txt'), 'two\n');
    await call('git/stage-all');

    // 标题 + 空行 + 多行正文：换行必须原样保留，不能被截成首行或整条拒绝
    const message = '[261219] hud-regression v0.0.2：支持多行提交信息\n\n正文第一行：说明改动原因\n正文第二行：补充影响范围';
    const committed = await call('git/commit', { message });
    assert.equal(committed.status, 200, JSON.stringify(committed));
    const log = await gitIn(root, ['log', '-1', '--pretty=format:%B']);
    assert.equal(log, `${message}\n`);
    const graph = await call('git/graph', { offset: 0 });
    assert.equal(graph.status, 200);
    assert.equal(graph.commits[0].subject, message.split('\n')[0]);
    assert.equal(graph.commits[0].message, message);
    assert.equal(Date.parse(graph.commits[0].committedAt), Number(await gitIn(root, ['log', '-1', '--format=%ct'])) * 1000);
    assert.deepEqual(Array.from(graph.commits[0].files, (file) => file.path), ['tracked.txt']);

    // 宿主接口也可能收到 CRLF：写入提交对象前统一归一为 LF，不残留 \r
    await writeFile(join(root, 'tracked.txt'), 'three\n');
    await call('git/stage-all');
    const crlf = '[261219] hud-regression v0.0.2：Windows 换行\r\n\r\n正文第一行\r\n正文第二行';
    const second = await call('git/commit', { message: crlf });
    assert.equal(second.status, 200, JSON.stringify(second));
    const secondLog = await gitIn(root, ['log', '-1', '--pretty=format:%B']);
    assert.equal(secondLog, '[261219] hud-regression v0.0.2：Windows 换行\n\n正文第一行\n正文第二行\n');
    assert.equal(secondLog.includes('\r'), false, '提交信息不应残留 CR');

    // 只含换行与空白的提交信息仍按空提交信息拒绝
    await writeFile(join(root, 'tracked.txt'), 'four\n');
    await call('git/stage-all');
    const blankLines = await call('git/commit', { message: '\n  \n\n' });
    assert.equal(blankLines.status, 400);
    assert.match(blankLines.error, /提交信息不能为空/);
  } finally { await cleanupRepo(root); }
});

test('撤销：未跟踪文件删除、已跟踪文件还原、revert-all 不影响暂存区', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-revert-');
  try {
    const { call } = createHarness(root);
    // 未跟踪：revert 即删除
    const revertFile = async (path) => {
      const snapshot = await call('git', { fresh: true });
      return call('git/revert-file', { path, revertRevision: fileOf(snapshot, path).revertRevision });
    };
    await writeFile(join(root, 'fresh.txt'), 'new\n');
    const removed = await revertFile('fresh.txt');
    assert.equal(removed.status, 200);
    assert.equal(await exists(join(root, 'fresh.txt')), false);

    // 已跟踪未暂存：还原内容
    await writeFile(join(root, 'tracked.txt'), 'changed\n');
    const restored = await revertFile('tracked.txt');
    assert.equal(restored.status, 200);
    assert.equal(await readFile(join(root, 'tracked.txt'), 'utf8'), 'one\n');

    // 已删除的已跟踪文件：还原
    await rm(join(root, 'docs/a.md'));
    const undeleted = await revertFile('docs/a.md');
    assert.equal(undeleted.status, 200);
    assert.equal(await readFile(join(root, 'docs/a.md'), 'utf8'), 'a\n');

    // 暂存中的新文件：revert-file 不得误删（客户端也只对 changes 组提供 revert）
    await writeFile(join(root, 'fresh2.txt'), 'new\n');
    await call('git/stage', { path: 'fresh2.txt' });
    const stagedFile = await revertFile('fresh2.txt');
    assert.equal(stagedFile.status, 409);
    assert.equal(stagedFile.code, 'revert-confirmation-required');
    assert.equal(await exists(join(root, 'fresh2.txt')), true, '暂存中的新文件不得被 revert 删除');
    assert.equal(fileOf(await call('git'), 'fresh2.txt').staged, true);

    // revert-all：还原已跟踪 + 删除未跟踪；暂存区保持不变
    await writeFile(join(root, 'tracked.txt'), 'changed\n');
    await writeFile(join(root, 'untracked.txt'), 'x\n');
    const { revertRevision } = await call('git', { fresh: true });
    const all = await call('git/revert-all', { revertRevision });
    assert.equal(all.status, 200, JSON.stringify(all));
    assert.equal(await readFile(join(root, 'tracked.txt'), 'utf8'), 'one\n');
    assert.equal(await exists(join(root, 'untracked.txt')), false);
    assert.equal(all.counts.staged, 1, 'revert-all 不得影响暂存区');
    assert.equal(fileOf(all, 'fresh2.txt').staged, true);
  } finally { await cleanupRepo(root); }
});

test('切换分支：工作区内容随分支变化，冲突与不存在的分支被拒绝', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-checkout-');
  try {
    const { call } = createHarness(root);
    // dev 分支：改动 docs/a.md 并新增 dev.txt
    await gitIn(root, ['checkout', '-q', '-b', 'dev']);
    await writeFile(join(root, 'docs/a.md'), 'dev-a\n');
    await writeFile(join(root, 'dev.txt'), 'dev\n');
    await gitIn(root, ['add', '-A']);
    await gitIn(root, ['commit', '-q', '-m', 'feat: dev 分支内容']);
    await gitIn(root, ['checkout', '-q', 'main']);

    const branches = await call('git/branches');
    assert.deepEqual(Array.from(branches.branches).sort(), ['dev', 'main']);
    assert.equal(branches.current, 'main');

    // main → dev：文件内容与新增文件都必须落盘
    const toDev = await call('git/checkout', { branch: 'dev' });
    assert.equal(toDev.status, 200, JSON.stringify(toDev));
    assert.equal(toDev.branch, 'dev');
    assert.equal(await readFile(join(root, 'docs/a.md'), 'utf8'), 'dev-a\n');
    assert.equal(await exists(join(root, 'dev.txt')), true);

    // dev → main：dev 独有文件必须从工作区消失
    const toMain = await call('git/checkout', { branch: 'main' });
    assert.equal(toMain.status, 200);
    assert.equal(toMain.branch, 'main');
    assert.equal(await readFile(join(root, 'docs/a.md'), 'utf8'), 'a\n');
    assert.equal(await exists(join(root, 'dev.txt')), false);

    // 不存在的分支
    const missing = await call('git/checkout', { branch: 'nope' });
    assert.equal(missing.status, 400);
    assert.match(missing.error, /未找到分支/);

    // 本地修改会被切换覆盖：结构化冲突错误，且 HEAD 不变
    await writeFile(join(root, 'docs/a.md'), 'local\n');
    const conflict = await call('git/checkout', { branch: 'dev' });
    assert.equal(conflict.status, 400, JSON.stringify(conflict));
    assert.equal(conflict.code, 'local-changes-conflict');
    const afterConflict = await call('git');
    assert.equal(afterConflict.branch, 'main', '冲突时不得切换分支');
    assert.equal(await readFile(join(root, 'docs/a.md'), 'utf8'), 'local\n');

    // 已在目标分支：保持幂等（客户端也会先短路）
    const same = await call('git/checkout', { branch: 'main' });
    assert.equal(same.status, 200);
    assert.equal(same.branch, 'main');
  } finally { await cleanupRepo(root); }
});

test('创建分支：默认不切换，可显式切换；从当前 HEAD 或指定提交创建', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-branch-');
  try {
    const { call } = createHarness(root);
    const base = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();

    const created = await call('git/create-branch', { branch: 'feature/a' });
    assert.equal(created.status, 200, JSON.stringify(created));
    assert.equal(created.branch, 'main', '默认停留在当前分支');
    assert.equal((await gitIn(root, ['symbolic-ref', '--short', 'HEAD'])).trim(), 'main');
    assert.equal((await gitIn(root, ['rev-parse', 'refs/heads/feature/a'])).trim(), base, '新分支指向当前 HEAD');
    assert.equal((await gitIn(root, ['rev-parse', 'HEAD'])).trim(), base, '从不切换创建不改变提交');

    const duplicate = await call('git/create-branch', { branch: 'feature/a' });
    assert.equal(duplicate.status, 400);
    assert.match(duplicate.error, /已存在/);

    const invalid = await call('git/create-branch', { branch: 'bad name' });
    assert.equal(invalid.status, 400);
    assert.match(invalid.error, /分支名/);

    const injected = await call('git/create-branch', { branch: '--upload-pack=echo' });
    assert.equal(injected.status, 400, '分支名不得被当作 git 选项');

    // 从指定提交创建（git graph 右键路径）：默认同样不切换。
    await writeFile(join(root, 'tracked.txt'), 'two\n');
    await call('git/stage-all');
    await call('git/commit', { message: '[261015] hud-regression v0.0.3：第二个提交' });
    const head = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();
    const fromCommit = await call('git/create-branch', { branch: 'from-base', commit: base });
    assert.equal(fromCommit.status, 200, JSON.stringify(fromCommit));
    assert.equal(fromCommit.branch, 'main');
    assert.equal((await gitIn(root, ['rev-parse', 'from-base'])).trim(), base);
    assert.equal((await gitIn(root, ['rev-parse', 'HEAD'])).trim(), head);
    assert.ok(head !== base);

    // 显式勾选「切换至新分支」时才切换，并停在该提交。
    const switched = await call('git/create-branch', { branch: 'switch-me', commit: base, switch: true });
    assert.equal(switched.status, 200, JSON.stringify(switched));
    assert.equal(switched.branch, 'switch-me');
    assert.equal((await gitIn(root, ['symbolic-ref', '--short', 'HEAD'])).trim(), 'switch-me');
    assert.equal((await gitIn(root, ['rev-parse', 'HEAD'])).trim(), base);
  } finally { await cleanupRepo(root); }
});

test('合并提交：快进、已包含提示与冲突自动回滚', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-merge-');
  try {
    const { call } = createHarness(root);
    const base = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();

    // 快进合并：feature 直接基于 base 前进
    await gitIn(root, ['checkout', '-q', '-b', 'feature']);
    await writeFile(join(root, 'feature.txt'), 'f\n');
    await gitIn(root, ['add', '-A']);
    await gitIn(root, ['commit', '-q', '-m', 'feat: feature']);
    const featureCommit = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();
    await gitIn(root, ['checkout', '-q', 'main']);
    const merged = await call('git/merge-commit', { commit: featureCommit });
    assert.equal(merged.status, 200, JSON.stringify(merged));
    assert.equal(merged.upToDate, false);
    assert.equal(await exists(join(root, 'feature.txt')), true);
    assert.equal((await gitIn(root, ['rev-parse', 'HEAD'])).trim(), featureCommit);

    // 已包含：upToDate 提示且不产生新提交
    const again = await call('git/merge-commit', { commit: featureCommit });
    assert.equal(again.status, 200);
    assert.equal(again.upToDate, true);

    // 冲突：两分支改同一文件 → 自动回滚并列出冲突文件
    await gitIn(root, ['checkout', '-q', '-b', 'conflict-side', base]);
    await writeFile(join(root, 'tracked.txt'), 'side\n');
    await gitIn(root, ['add', '-A']);
    await gitIn(root, ['commit', '-q', '-m', 'feat: side']);
    const sideCommit = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();
    await gitIn(root, ['checkout', '-q', 'main']);
    await writeFile(join(root, 'tracked.txt'), 'main-side\n');
    await gitIn(root, ['add', '-A']);
    await gitIn(root, ['commit', '-q', '-m', 'feat: main side']);
    const headBefore = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();

    const conflict = await call('git/merge-commit', { commit: sideCommit });
    assert.equal(conflict.status, 400, JSON.stringify(conflict));
    assert.equal(conflict.code, 'merge-conflict');
    assert.equal((await gitIn(root, ['rev-parse', 'HEAD'])).trim(), headBefore, '冲突后 HEAD 必须保持不变');
    assert.equal(await readFile(join(root, 'tracked.txt'), 'utf8'), 'main-side\n');
    assert.equal((await gitIn(root, ['status', '--porcelain'])).trim(), '', '冲突后工作区必须完全干净');
  } finally { await cleanupRepo(root); }
});

test('提交图：分页、当前分支与提交内容', { timeout: 60000 }, async () => {
  const root = await createRepo('hud-reg-graph-');
  try {
    const { call } = createHarness(root);
    // 84 个空提交 + 1 个初始提交 = 85 条 → 首页 80 条，hasMore=true
    for (let index = 0; index < 84; index += 1) await gitIn(root, ['commit', '-q', '--allow-empty', '-m', `chore: bulk ${index}`]);

    const first = await call('git/graph', { offset: 0 });
    assert.equal(first.status, 200);
    assert.equal(first.commits.length, 80);
    assert.equal(first.hasMore, true);
    assert.equal(first.currentBranch, 'main');
    assert.equal(first.commits[0].subject, 'chore: bulk 83', '最新提交排在最前');

    const second = await call('git/graph', { offset: 80 });
    assert.equal(second.commits.length, 5);
    assert.equal(second.hasMore, false);

    // 提交内容：文件行解析（含中文名文件的 name-status）
    await writeFile(join(root, '中文 文件.txt'), 'x\n');
    await gitIn(root, ['add', '-A']);
    await gitIn(root, ['commit', '-q', '-m', 'docs: 中文文件']);
    const after = await call('git/graph', { offset: 0 });
    assert.equal(after.commits[0].subject, 'docs: 中文文件');
    assert.deepEqual(Array.from(after.commits[0].files, (file) => file.path), ['中文 文件.txt']);
  } finally { await cleanupRepo(root); }
});

test('reset：资格校验与 soft / mixed / hard 三种模式', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-reset-');
  try {
    const { call } = createHarness(root);
    const base = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();
    await writeFile(join(root, 'tracked.txt'), 'two\n');
    await call('git/stage-all');
    await call('git/commit', { message: '[261015] hud-regression v0.0.4：第三个提交' });
    const head = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();

    // 资格：当前 HEAD 不可回退
    const current = await call('git/reset-status', { commit: head });
    assert.equal(current.status, 200);
    assert.equal(current.allowed, false);
    assert.equal(current.code, 'current-head');
    // 祖先提交允许
    const ancestor = await call('git/reset-status', { commit: base });
    assert.equal(ancestor.allowed, true);
    assert.equal(ancestor.branch, 'main');

    // 非祖先提交被拒绝
    await gitIn(root, ['checkout', '-q', '-b', 'side', base]);
    await writeFile(join(root, 'side.txt'), 's\n');
    await gitIn(root, ['add', '-A']);
    await gitIn(root, ['commit', '-q', '-m', 'feat: side']);
    const sideCommit = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();
    await gitIn(root, ['checkout', '-q', 'main']);
    const notAncestor = await call('git/reset-status', { commit: sideCommit });
    assert.equal(notAncestor.allowed, false);
    assert.equal(notAncestor.code, 'not-current-ancestor');
    const rejected = await call('git/reset', { commit: sideCommit, mode: 'soft' });
    assert.equal(rejected.status, 409);
    assert.equal(rejected.code, 'not-current-ancestor');
    assert.equal((await gitIn(root, ['rev-parse', 'HEAD'])).trim(), head, '被拒绝的 reset 不得改动仓库');

    // soft：回退但保留暂存（随后重新提交，保证下一次 reset 的目标不是当前 HEAD）
    const soft = await call('git/reset', { commit: base, mode: 'soft', resetRevision: ancestor.resetRevision });
    assert.equal(soft.status, 200, JSON.stringify(soft));
    assert.equal(soft.mode, 'soft');
    assert.equal((await gitIn(root, ['rev-parse', 'HEAD'])).trim(), base);
    assert.equal(soft.counts.staged, 1, 'soft reset 后变更应留在暂存区');
    const recommitted = await call('git/commit', { message: '[261015] hud-regression v0.0.4：soft 后重新提交' });
    assert.equal(recommitted.status, 200);
    const head2 = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();
    assert.notEqual(head2, base);

    // mixed：取消暂存但保留工作区
    const mixed = await call('git/reset', { commit: base, mode: 'mixed', resetRevision: (await call('git/reset-status', { commit: base })).resetRevision });
    assert.equal(mixed.status, 200, JSON.stringify(mixed));
    assert.equal(mixed.counts.staged, 0);
    assert.equal(await readFile(join(root, 'tracked.txt'), 'utf8'), 'two\n');

    // hard：丢弃变更（先重新提交一次，使目标不是当前 HEAD）
    await call('git/stage-all');
    await call('git/commit', { message: '[261015] hud-regression v0.0.5：hard 前提交' });
    await writeFile(join(root, 'tracked.txt'), 'dirty\n');
    const hard = await call('git/reset', { commit: base, mode: 'hard', resetRevision: (await call('git/reset-status', { commit: base })).resetRevision });
    assert.equal(hard.status, 200, JSON.stringify(hard));
    assert.equal(hard.changedCount, 0);
    assert.equal(await readFile(join(root, 'tracked.txt'), 'utf8'), 'one\n');
    assert.equal((await gitIn(root, ['rev-parse', 'HEAD'])).trim(), base);
  } finally { await cleanupRepo(root); }
});

test('AI 生成提交信息：固定官方 Flash 模型并使用暂存差异生成', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-ai-');
  try {
    await writeFile(join(root, 'package.json'), JSON.stringify({ name: 'hud-regression', version: '0.0.1' }));
    await gitIn(root, ['add', '-A']);
    await gitIn(root, ['commit', '-q', '-m', 'chore: add package.json']);
    await writeFile(join(root, 'tracked.txt'), 'two\n');

    const prompts = [];
    const generated = "feat(git): 修复回归测试夹具\n\n确认默认提示词保留正文。\n\nCloses #123";
    const { call } = createHarness(root, {
      llm: {
        stream: async function* (request) {
          prompts.push(request);
          yield { type: 'text-delta', text: generated };
          yield { type: 'finish', reason: { kind: 'stop' } };
        },
      },
    });

    const empty = await call('git/commit-ai');
    assert.equal(empty.status, 400, JSON.stringify(empty));
    assert.match(empty.error, /没有可提交的变更/);

    await call('git/stage-all');
    // v0.28.1：模型与思考等级来自 HUD 设置保存的配置，忽略请求体伪造的 provider/model。
    const savedConfig = await call('git/commit-ai-config', { provider: 'fixture-provider', model: 'fixture-model', reasoningEffort: 'high' });
    assert.equal(savedConfig.status, 200, JSON.stringify(savedConfig));
    assert.equal(savedConfig.provider, 'fixture-provider');
    assert.equal(savedConfig.model, 'fixture-model');
    assert.equal(savedConfig.reasoningEffort, 'high');
    const result = await call('git/commit-ai', { provider: 'deepseek-account', model: 'deepseek-flash' });
    assert.equal(result.status, 200, JSON.stringify(result));
    // v0.28.1：默认提示词遵循 Conventional Commits，保留多行标题、正文与页脚，不再改写日期或版本。
    assert.equal('warn' in result, false, '不再返回版本告警字段');
    assert.equal(result.message, generated);
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0].provider, 'fixture-provider');
    assert.equal(prompts[0].model, 'fixture-model');
    assert.equal(prompts[0].reasoningEffort, 'high');
    // 生成请求仍携带会话 id 作为路由元数据（不影响设置中选择的模型）。
    assert.equal(prompts[0].sessionId, 'fixture');
    assert.match(prompts[0].messages[0].content[0].text, /tracked\.txt/, '提示词需包含暂存差异');
    assert.match(prompts[0].system, /Follow the Conventional Commits specification EXACTLY/);
    assert.doesNotMatch(prompts[0].system, /CURRENT version is 0\.0\.1|\[YYMMDD\]/);
    // 只生成不提交
    assert.equal((await gitIn(root, ['log', '--pretty=format:%s'])).split('\n').length, 2);
  } finally { await cleanupRepo(root); }
});

test('非 ASCII 与含空格、引号的文件名全流程可用', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-unicode-');
  try {
    const { call } = createHarness(root);
    const name = '“260912 「购」知识库汇报记录”-转文本结果.txt';
    await mkdir(join(root, '目录 空格'));
    await writeFile(join(root, name), 'x\n');
    await writeFile(join(root, '目录 空格/inner.md'), 'y\n');

    const snap = await call('git');
    assert.equal(fileOf(snap, name).status, '?');
    assert.equal(fileOf(snap, '目录 空格/inner.md').status, '?');

    const staged = await call('git/stage', { path: name });
    assert.equal(staged.status, 200, JSON.stringify(staged));
    assert.equal(fileOf(staged, name).staged, true);
    const unstaged = await call('git/unstage', { path: name });
    assert.equal(unstaged.status, 200);
    assert.equal(fileOf(unstaged, name).status, '?');

    await call('git/stage-all');
    const committed = await call('git/commit', { message: '[261015] hud-regression v0.0.2：中文文件名' });
    assert.equal(committed.status, 200, JSON.stringify(committed));
    assert.equal(committed.changedCount, 0);
    assert.equal((await gitIn(root, ['status', '--porcelain=v1', '-uall'])).trim(), '');

    // 提交图能正确列出中文路径（-c core.quotepath=false）
    const graph = await call('git/graph', { offset: 0 });
    const paths = Array.from(graph.commits[0].files, (file) => file.path).sort();
    assert.deepEqual(paths, ['目录 空格/inner.md', name].sort());
  } finally { await cleanupRepo(root); }
});

test('冲突文件清单随错误回传（切换分支与合并的提示需要它列出文件）', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-conflict-files-');
  try {
    const { call } = createHarness(root);
    await gitIn(root, ['checkout', '-q', '-b', 'dev']);
    await writeFile(join(root, 'docs/a.md'), 'dev-a\n');
    await gitIn(root, ['add', '-A']);
    await gitIn(root, ['commit', '-q', '-m', 'feat: dev']);
    await gitIn(root, ['checkout', '-q', 'main']);
    await writeFile(join(root, 'docs/a.md'), 'local\n');
    const conflict = await call('git/checkout', { branch: 'dev' });
    assert.equal(conflict.code, 'local-changes-conflict');
    assert.deepEqual(Array.from(conflict.files), ['docs/a.md'], '前端需要文件清单才能显示「以下文件的本地变更会阻止切换」');

    const devCommit = (await gitIn(root, ['rev-parse', 'dev'])).trim();

    // 本地修改会被合并覆盖（同一条结构化错误路径）
    const mergeLocal = await call('git/merge-commit', { commit: devCommit });
    assert.equal(mergeLocal.code, 'local-changes-conflict', JSON.stringify(mergeLocal));
    assert.deepEqual(Array.from(mergeLocal.files), ['docs/a.md']);

    // 真正的合并冲突（两分支改了同一文件）同样回传清单，且自动回滚
    await gitIn(root, ['checkout', '--', 'docs/a.md']);
    await writeFile(join(root, 'docs/a.md'), 'main-side\n');
    await gitIn(root, ['add', '-A']);
    await gitIn(root, ['commit', '-q', '-m', 'feat: main side']);
    const headBefore = (await gitIn(root, ['rev-parse', 'HEAD'])).trim();
    const merge = await call('git/merge-commit', { commit: devCommit });
    assert.equal(merge.code, 'merge-conflict');
    assert.deepEqual(Array.from(merge.files), ['docs/a.md'], '前端需要文件清单才能显示冲突文件');
    assert.equal((await gitIn(root, ['rev-parse', 'HEAD'])).trim(), headBefore, '冲突后必须已回滚');
    assert.equal((await gitIn(root, ['status', '--porcelain'])).trim(), '');
  } finally { await cleanupRepo(root); }
});

test('游离 HEAD 时切换分支必须真正生效', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-detached-');
  try {
    const { call } = createHarness(root);
    await gitIn(root, ['checkout', '-q', '--detach', 'HEAD']);
    const detached = await call('git');
    assert.equal(detached.branch, null, '游离 HEAD 时快照的 branch 为 null');
    const switched = await call('git/checkout', { branch: 'main' });
    assert.equal(switched.status, 200);
    assert.equal(switched.branch, 'main', '游离状态下切换分支必须真正切过去');
    assert.equal((await gitIn(root, ['symbolic-ref', '--short', '-q', 'HEAD'])).trim(), 'main');
  } finally { await cleanupRepo(root); }
});

test('越权与非法输入：非回环来源、缺会话、路径注入都被拒绝', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-guard-');
  try {
    const { call } = createHarness(root);
    const foreign = await call('git', { sessionId: 'other' });
    // v0.21.7：会话缺失是预期内暂态，返回 404 + missing-session，客户端据此不落错误终态。
    assert.equal(foreign.status, 404);
    assert.equal(foreign.code, 'missing-session');
    assert.match(foreign.error, /找不到会话/);

    const noSession = await call('git', { sessionId: '' });
    assert.equal(noSession.status, 400);
    assert.match(noSession.error, /会话 id/);

    // 路径注入：以 - 开头的路径必须被拒绝（避免被当作 git 选项）
    await writeFile(join(root, 'tracked.txt'), 'two\n');
    const injected = await call('git/stage', { path: '-A' });
    assert.equal(injected.status, 400);
    assert.match(injected.error, /非法的文件路径/);

    // git 目录不可写时（模拟上游失败）错误如实回传，不静默成功
    await chmod(join(root, '.git'), 0o500);
    try {
      const failed = await call('git/stage-all');
      assert.equal(failed.status, 400, JSON.stringify(failed));
      assert.ok(typeof failed.error === 'string' && failed.error.length > 0, '必须回传 git 的错误信息');
    } finally {
      await chmod(join(root, '.git'), 0o700);
    }
    // 恢复后仍可正常工作（错误没有被缓存成「不可用」）
    const recovered = await call('git/stage-all');
    assert.equal(recovered.status, 200, JSON.stringify(recovered));
  } finally { await cleanupRepo(root); }
});

// v0.21.8（issue #3 残留）：宿主 sessions.get() 只认已加载的 live 会话，客户端却可能挑到
// 磁盘上未加载的会话。此时 git 接口必须用客户端上报的**已注册工作区路径**兜底，
// 否则每次轮询都 404，Git 模块永远停在加载态。
test('会话不在 live 表时用已注册工作区路径兜底（未注册路径仍拒绝）', { timeout: 30000 }, async () => {
  const root = await createRepo('hud-reg-fallback-');
  try {
    // 幽灵会话不在 live 表（模拟宿主重启后客户端快照滞后 / 旧会话已卸载）；
    // fixture 仍按正常 live 会话返回，用于验证「live 优先于 cwd 提示」。
    const { call } = createHarness(root, {
      sessions: { get: (id) => (id === 'fixture' ? { header: { cwd: root } } : undefined) },
      workspaceRegistry: { list: () => [{ path: root }] },
    });

    // 只有 cwd 提示：走兜底，正常返回快照
    const viaCwd = await call('git', { sessionId: 'session-ghost', cwd: root });
    assert.equal(viaCwd.status, 200);
    assert.equal(viaCwd.isRepo, true);

    // 未注册路径：拒绝（安全边界与 workspace/reveal 一致）
    const outside = await call('git', { sessionId: 'session-ghost', cwd: '/tmp' });
    assert.equal(outside.status, 403);
    assert.equal(outside.code, 'unregistered-path');

    // 没有任何兜底信息：仍是 missing-session（客户端据此计入有界暂态）
    const bare = await call('git', { sessionId: 'session-ghost' });
    assert.equal(bare.status, 404);
    assert.equal(bare.code, 'missing-session');

    // 回归：live 会话仍优先于 cwd 提示（用未注册的 cwd 也不应影响会话路径解析）
    const live = await call('git', { sessionId: 'fixture', cwd: '/tmp' });
    assert.equal(live.status, 200);
    assert.equal(live.isRepo, true);
  } finally { await cleanupRepo(root); }
});

test('仓库子目录审阅只匹配工作区内文件，Git 写入保留原始路径', async () => {
  const root = await createRepo('hud-reg-exact-path-');
  try {
    const dir = join(root, 'nested');
    await mkdir(dir);
    const { call: review } = createHarness(dir, {
      sessions: { get: () => ({
        header: { cwd: dir },
        snapshotEvents: () => [{ seq: 3, type: 'workspace/changes', data: { turn: 1 } }],
      }) },
      workspaceChanges: { summary: () => ({ files: [{ path: 'same.txt' }] }) },
    });
    assert.equal((await review('git/changes-review', { path: 'same.txt' })).status, 404);
    assert.equal((await review('git/changes-review', { path: 'nested/same.txt' })).index, 0);

    // Windows 文件系统不支持文件名尾部空格。前导空格在该平台仍可区分。
    const literal = process.platform === 'win32' ? ' plain.txt' : 'plain.txt ';
    await writeFile(join(root, 'plain.txt'), 'a');
    await writeFile(join(root, literal), 'b');
    const { call } = createHarness(root);
    const staged = await call('git/stage', { paths: [literal] });
    assert.equal(staged.status, 200, JSON.stringify(staged));
    assert.equal(await gitIn(root, ['diff', '--cached', '--name-only', '-z']), literal + '\0');
  } finally { await cleanupRepo(root); }
});
