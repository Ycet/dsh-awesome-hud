// v0.18.1：宿主 workspace/desktop 与 workspace/reveal 路由
//
// 覆盖点：
//   1. desktop 探测走官方 sessionController.workspaceDesktop，服务缺失时按平台推断；
//   2. reveal 只接受**已注册工作区**的绝对路径，并交给官方 openWorkspacePath(action: reveal)；
//   3. 服务缺失时回退平台命令（用假 subprocess 记录 argv，绝不真的拉起 Finder）；
//   4. 非法路径、未注册路径、目录不存在、服务缺失分别给出 400/403/404/503。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createHarness } from './helpers/host-harness.mjs';

async function makeDir(prefix) {
  return await mkdtemp(join(tmpdir(), prefix));
}

/** 记录 spawn 参数的假 subprocess（不执行任何真实命令）。 */
function recordingSubprocess() {
  const spawns = [];
  return {
    spawns,
    spawn(spec) {
      spawns.push(spec.argv);
      return { done: Promise.resolve({ exitCode: 0 }), collected: { stdout: { readFrom: () => ({ text: '' }) }, stderr: { readFrom: () => ({ text: '' }) } } };
    },
  };
}

test('workspace/desktop 使用官方探测结果（可用性与文件管理器类型）', async () => {
  const dir = await makeDir('hud-desktop-');
  try {
    const { call } = createHarness(dir, {
      sessionController: { workspaceDesktop: () => ({ name: 'host', available: true, fileManager: 'finder' }) },
    });
    const result = await call('workspace/desktop');
    assert.equal(result.status, 200);
    assert.equal(result.ok, true);
    assert.equal(result.available, true);
    assert.equal(result.fileManager, 'finder');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('workspace/desktop 在官方服务缺失时按平台推断并保留 subprocess 可用性', async () => {
  const dir = await makeDir('hud-desktop-fallback-');
  try {
    const { call } = createHarness(dir);
    const result = await call('workspace/desktop');
    assert.equal(result.ok, true);
    assert.equal(result.available, true, '夹具带 subprocess，应判定为可用');
    const expected = process.platform === 'darwin' ? 'finder' : process.platform === 'win32' ? 'explorer' : process.platform === 'linux' ? 'directory' : null;
    assert.equal(result.fileManager, expected);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('Windows 新版宿主没有 subprocess 时仍可进入工作区并定位文件和文件夹', async () => {
  const root = await makeDir('hud-explorer-');
  const platform = Object.getOwnPropertyDescriptor(process, 'platform');
  try {
    const dir = join(root, '文档,示例=1');
    const file = join(dir, '摘要.txt');
    await mkdir(dir);
    await writeFile(file, 'fixture');
    Object.defineProperty(process, 'platform', { ...platform, value: 'win32' });
    const requests = [];
    let enabled = true;
    const { call } = createHarness(root, {
      subprocess: undefined,
      workspaceRegistry: { list: () => [{ path: root }] },
      desktopFiles: {
        hostDesktop: () => ({ available: enabled, fileManager: 'explorer' }),
        canOpen: () => enabled,
        open: async (request, signal) => {
          assert.equal(signal.aborted, false);
          requests.push(request);
          return { opened: true };
        },
      },
    });
    assert.equal((await call('workspace/desktop')).available, true);
    assert.equal((await call('workspace/reveal', { path: root })).opened, true);
    assert.equal((await call('workspace/reveal-file', { path: '文档,示例=1/摘要.txt' })).opened, true);
    assert.equal((await call('workspace/reveal-dir', { path: '文档,示例=1' })).revealed, true);
    assert.deepEqual(requests, [
      { path: await realpath(root) },
      { path: await realpath(file), action: 'reveal' },
      { path: await realpath(dir), action: 'reveal' },
    ]);
    enabled = false;
    assert.equal((await call('workspace/desktop')).available, false);
    assert.equal((await call('workspace/reveal', { path: root })).status, 503);
    assert.equal(requests.length, 3, '宿主禁用桌面打开时不启动 Explorer');
  } finally {
    Object.defineProperty(process, 'platform', platform);
    await rm(root, { recursive: true, force: true });
  }
});

test('Windows 旧宿主直接启动可见的 Explorer，并保留中文和路径分隔符', async () => {
  const root = await makeDir('hud-explorer-legacy-');
  const platform = Object.getOwnPropertyDescriptor(process, 'platform');
  try {
    await writeFile(join(root, '摘要,一=1 文档.txt'), 'fixture');
    Object.defineProperty(process, 'platform', { ...platform, value: 'win32' });
    const launches = [];
    const { call } = createHarness(root, {
      subprocess: undefined,
      openExecFile: async (file, args, options) => {
        launches.push({ file, args, options });
        throw Object.assign(new Error('delegated'), { code: 1 });
      },
    });
    assert.equal((await call('workspace/desktop')).available, true);
    assert.equal((await call('workspace/reveal-file', { path: '摘要,一=1 文档.txt' })).opened, true);
    assert.equal(launches.length, 1);
    assert.match(launches[0].file, /\\explorer\.exe$/i);
    assert.equal(launches[0].options.windowsHide, false);
    assert.equal(launches[0].args[0], '/select,');
    assert.match(launches[0].args[1], /^file:\/\/.*\/摘要%2C一%3D1%20文档\.txt$/u);
  } finally {
    Object.defineProperty(process, 'platform', platform);
    await rm(root, { recursive: true, force: true });
  }
});

test('workspace/reveal 把已注册工作区路径交给官方原生打开（不传 action，直接进入目录）', async () => {
  const dir = await makeDir('hud-reveal-');
  try {
    const calls = [];
    const open = async (request, signal) => { calls.push({ request, aborted: signal?.aborted === true }); return { opened: true }; };
    const { call } = createHarness(dir, {
      workspaceRegistry: { list: () => [{ id: 'w1', path: dir, title: 'Workspace' }] },
      desktopFiles: { open },
      sessionController: { openWorkspacePath: open },
    });
    const result = await call('workspace/reveal', { path: dir });
    assert.equal(result.status, 200);
    assert.equal(result.ok, true);
    assert.equal(result.opened, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].aborted, false);
    // v0.22.1：不传 action，官方按「打开该路径」处理，避免 macOS 的 open -R 打开父目录。
    assert.equal(calls[0].request.action, undefined);
    assert.equal(calls[0].request.path, await realpath(dir));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('workspace/reveal 拒绝未注册路径、相对路径与不存在的目录', async () => {
  const dir = await makeDir('hud-reveal-deny-');
  const other = await makeDir('hud-reveal-other-');
  try {
    const { call } = createHarness(dir, {
      workspaceRegistry: { list: () => [{ id: 'w1', path: dir, title: 'Workspace' }] },
      sessionController: { openWorkspacePath: async () => ({ opened: true }) },
    });
    const unregistered = await call('workspace/reveal', { path: other });
    assert.equal(unregistered.status, 403);
    assert.equal(unregistered.code, 'unregistered-path');

    const relative = await call('workspace/reveal', { path: 'relative/dir' });
    assert.equal(relative.status, 400);
    assert.equal(relative.code, 'invalid-path');

    const missing = await call('workspace/reveal', { path: join(dir, 'nope') });
    assert.equal(missing.status, 404);
    assert.equal(missing.code, 'missing-path');

    const empty = await call('workspace/reveal', {});
    assert.equal(empty.status, 400);
    assert.equal(empty.code, 'invalid-path');
  } finally {
    await rm(dir, { recursive: true, force: true });
    await rm(other, { recursive: true, force: true });
  }
});

test('workspace/reveal 在缺少官方会话服务时回退 macOS/Linux 平台命令', { skip: process.platform === 'win32' }, async () => {
  const dir = await makeDir('hud-reveal-subprocess-');
  try {
    const fake = recordingSubprocess();
    const { call } = createHarness(dir, {
      subprocess: fake,
      workspaceRegistry: { list: () => [{ id: 'w1', path: dir, title: 'Workspace' }] },
    });
    const result = await call('workspace/reveal', { path: dir });
    assert.equal(result.status, 200);
    assert.equal(result.ok, true);
    assert.equal(fake.spawns.length, 1);
    const argv = fake.spawns[0];
    const expectedFirst = process.platform === 'darwin' ? 'open' : 'xdg-open';
    assert.equal(argv[0], expectedFirst);
    const resolvedDir = await realpath(dir);
    // 路径以独立 argv 元素传入。
    const accepted = new Set([dir, resolvedDir, dirname(dir), dirname(resolvedDir)]);
    assert.ok(argv.some((value) => accepted.has(value)), '路径必须以独立 argv 传入');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('workspace/reveal 在工作区服务缺失时返回 503', async () => {
  const dir = await makeDir('hud-reveal-noregistry-');
  try {
    const { call } = createHarness(dir, { sessionController: { openWorkspacePath: async () => ({ opened: true }) } });
    const result = await call('workspace/reveal', { path: dir });
    assert.equal(result.status, 503);
    assert.equal(result.code, 'unavailable');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('workspace/reveal 不把文件管理器的启动失败当作成功', async () => {
  const dir = await makeDir('hud-reveal-failed-');
  try {
    const { call } = createHarness(dir, {
      workspaceRegistry: { list: () => [{ path: dir }] },
      openExecFile: async () => { throw Object.assign(new Error('desktop unavailable'), { code: 2 }); },
      subprocess: { spawn: () => ({
        done: Promise.resolve({ exitCode: 1 }),
        collected: { stderr: { readFrom: () => ({ text: 'desktop unavailable' }) } },
      }) },
    });
    const result = await call('workspace/reveal', { path: dir });
    assert.equal(result.status, 503);
    assert.equal(result.opened, undefined);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('文件夹菜单只定位本工作区登记的目录，不能借此扩大 Git 范围', async t => {
  const root = await makeDir('hud-folders-');
  t.after(() => rm(root, { recursive: true, force: true }));
  const extra = join(root, '附加 文件夹');
  await mkdir(extra);
  const requests = [];
  const open = request => { requests.push(request); return { opened: true }; };
  let resources = [root, extra].map(path => ({ kind: 'dir', path }));
  const registry = {
    list: () => [{ id: 'project', defaultEnvironmentId: 'env' }],
    environments: { mainDirectory: () => root, get: id => id === 'env' ? { resources } : undefined },
  };
  const { call } = createHarness(root, {
    workspaceRegistry: registry, sessionController: { openWorkspacePath: open }, desktopFiles: { open },
  });
  const target = { path: extra, workspaceId: 'project', action: 'reveal' };
  assert.equal((await call('workspace/reveal', target)).opened, true);
  assert.deepEqual(requests, [{ path: await realpath(extra), action: 'reveal' }]);
  assert.equal((await call('workspace/reveal', { ...target, workspaceId: 'unknown' })).status, 403);
  assert.equal((await call('git', { sessionId: '', cwd: extra, workspaceId: 'project' })).status, 403);
  resources = resources.slice(0, 1);
  assert.equal((await call('workspace/reveal', target)).status, 403);
  assert.equal(requests.length, 1);
});
