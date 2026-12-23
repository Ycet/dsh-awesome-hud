// dsh-awesome-hud — v0.22.0：Git 文件夹「在文件夹显示」（workspace/reveal-dir）
//  1) 校验与 workspace/reveal-file 同源：会话 id、相对路径形状、realpath 仍在工作根内
//  2) 官方 openWorkspacePath（action=reveal）优先，失败回退平台命令
//  3) 只接受文件夹；文件、越界（软链逃逸）、不存在都分别报错
//  4) 客户端 Git 文件夹定位改用该接口，不再调只接受注册工作区根的 workspace/reveal
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './helpers/host-harness.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

/** 创建带子目录的临时工作区。 */
async function workspace() {
  const dir = await mkdtemp(join(tmpdir(), 'hud-reveal-dir-'));
  await mkdir(join(dir, 'docs', 'guides'), { recursive: true });
  await writeFile(join(dir, 'a.md'), '# a\n');
  return dir;
}

test('宿主 workspace/reveal-dir：官方定位成功时直接返回 revealed', async () => {
  const dir = await workspace();
  try {
    const requests = [];
    const spawns = [];
    const sessionController = {
      openWorkspacePath: async (request) => { requests.push(request); return { opened: true }; },
    };
    const subprocess = {
      spawn: (options) => {
        spawns.push(options.argv);
        return { done: Promise.resolve({ exitCode: 0 }), collected: { stderr: { readFrom: () => ({ text: '' }) } } };
      },
    };
    const { call } = createHarness(dir, { sessionController, subprocess, desktopFiles: { open: sessionController.openWorkspacePath } });

    const result = await call('workspace/reveal-dir', { path: 'docs/guides' });
    assert.equal(result.status, 200, JSON.stringify(result));
    assert.equal(result.revealed, true);
    assert.equal(requests.length, 1, '官方接口被调用一次');
    assert.deepEqual(requests[0], { path: await realpath(join(dir, 'docs', 'guides')), action: 'reveal' });
    assert.equal(spawns.length, 0, '官方成功时不再回退平台命令');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('宿主 workspace/reveal-dir：macOS/Linux 官方失败时回退平台命令', { skip: process.platform === 'win32' }, async () => {
  const dir = await workspace();
  try {
    const spawns = [];
    const subprocess = {
      spawn: (options) => {
        spawns.push({ argv: options.argv, cwd: options.cwd });
        return { done: Promise.resolve({ exitCode: 0 }), collected: { stderr: { readFrom: () => ({ text: '' }) } } };
      },
    };
    const sessionController = { openWorkspacePath: async () => { throw new Error('official unavailable'); } };
    const { call } = createHarness(dir, { sessionController, subprocess });

    const target = await realpath(join(dir, 'docs', 'guides'));
    const result = await call('workspace/reveal-dir', { path: 'docs/guides' });
    assert.equal(result.status, 200, JSON.stringify(result));
    assert.equal(result.revealed, true);
    assert.equal(spawns.length, 1);
    const expected = process.platform === 'darwin'
      ? ['open', '-R', target]
      : ['xdg-open', dirname(target)];
    assert.deepEqual(spawns[0].argv, expected, '定位命令按平台生成');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('宿主 workspace/reveal-dir：非文件夹、越界软链与不存在分别报错', async () => {
  const dir = await workspace();
  const outside = await mkdtemp(join(tmpdir(), 'hud-reveal-outside-'));
  try {
    const { call } = createHarness(dir, {
      sessionController: { openWorkspacePath: async () => ({ opened: true }) },
      subprocess: { spawn: () => ({ done: Promise.resolve({ exitCode: 0 }), collected: { stderr: { readFrom: () => ({ text: '' }) } } }) },
    });

    const file = await call('workspace/reveal-dir', { path: 'a.md' });
    assert.equal(file.status, 400);
    assert.match(String(file.error), /文件夹/);

    const absolute = await call('workspace/reveal-dir', { path: '/etc' });
    assert.equal(absolute.status, 400, '拒绝绝对路径');

    const traversal = await call('workspace/reveal-dir', { path: '../outside' });
    assert.equal(traversal.status, 400, '拒绝 .. 穿越');
    assert.match(String(traversal.error), /相对路径/);

    // 软链接指向工作区外：形状合法，但 realpath 越界，必须 403
    await symlink(outside, join(dir, 'leak'));
    const escaped = await call('workspace/reveal-dir', { path: 'leak' });
    assert.equal(escaped.status, 403, JSON.stringify(escaped));

    const missing = await call('workspace/reveal-dir', { path: 'docs/missing' });
    assert.equal(missing.status, 404);
  } finally {
    await rm(dir, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test('客户端：Git 文件夹定位改走 workspace/reveal-dir，菜单不再给文件夹提供默认应用打开', async () => {
  const client = await readFile(join(root, 'lib/client.js'), 'utf8');
  assert.match(client, /await call\("workspace\/reveal-dir", \{ sessionId: props\.sessionId, cwd: props\.cwd, path \}\)/);
  // v0.22.0：文件夹主路径是 workspace/reveal-dir；`workspace/reveal` 只作为旧宿主（无该路由）的兜底。
  const dirBranch = client.slice(
    client.indexOf('if (isDirectory) {'),
    client.indexOf('const path = gitWorkspacePath(target);\n\t\t\t\t\tif (path === null) { toast(t("chatAddOutside")); return; }'),
  );
  assert.match(dirBranch, /call\("workspace\/reveal-dir"/, '主路径使用新接口');
  // 官方接口优先：宿主进程仍跑旧代码时也能定位子目录，不必等重启（v0.24.4 起走 desktopFiles 兼容层）。
  assert.match(dirBranch, /officialRequestPathAction\(ctx, absolute, \{ action: "reveal" \}\)/, '先尝试官方默认应用/文件管理器接口');
  // v0.22.0：官方服务探测抽成 officialSessionOf，供 Git 定位与产物菜单共用。
  const helper = client.slice(
    client.indexOf('function officialSessionOf(ctx) {'),
    client.indexOf('/** 读取模块设置（GET）。 */'),
  );
  assert.match(helper, /\["remote\.session", "remote"\]/, '兼容两种官方服务暴露方式');
  assert.match(dirBranch, /officialRequestPathAction/, '目录分支复用同一个兼容层');
  assert.doesNotMatch(client, /open-default/, '「在默认应用中打开」已整体移除');
  // v0.22.0：文件菜单新增浮窗与默认应用两项（8 / 10），文件夹菜单仍是 6 / 8。
  assert.match(client, /const items = group === "staged" \? 9 : 11;/);
  assert.match(client, /const items = group === "staged" \? 6 : 8;/);
  // 宿主进程仍是旧版（没有 workspace/reveal-dir 路由）时，客户端必须给出可读提示而不是裸 unknown method。
  assert.match(client, /unknown method/i, '识别旧宿主的未知方法错误');
  assert.match(client, /revealDirNeedsRestart/, '旧宿主时使用专门的提示文案');
  assert.match(client, /call\("workspace\/reveal", \{ path: absolute \}\)/, '旧宿主时先退回工作区根定位');

  const host = await readFile(join(root, 'lib/index.js'), 'utf8');
  assert.match(host, /async "workspace\/reveal-dir"\(payload\) \{/);
  assert.match(host, /async "workspace\/reveal-dir"\(/);
});
