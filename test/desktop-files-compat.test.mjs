// dsh-awesome-hud — v0.24.4：官方「默认应用」能力兼容层
// DSH 0.3.0 把 canOpenWorkspacePath / workspacePathApplications / openWorkspacePath
// 迁到 remote.desktopFiles（canOpen / applications / open）后，Git 菜单退化成通用文案、
// 产物模块整组入口消失。本文件锁定兼容层的解析顺序与请求形状。
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { extractFunction, clientSource } from './helpers/client-harness.mjs';

/** extractFunction 从 `function <name>(` 起截取，async 声明要补回关键字。 */
const fn = (name) => `${clientSource.includes(`async function ${name}(`) ? 'async ' : ''}${extractFunction(name)}`;

const load = (ctxValue) => {
  const context = vm.createContext({ Promise, Error, Array, String, Object });
  vm.runInContext([
    fn('officialSessionOf'),
    fn('officialDesktopFilesOf'),
    fn('officialCanOpenWithApplication'),
    fn('officialApplicationsOf'),
    fn('officialRequestPathAction'),
    'this.api = { officialSessionOf, officialDesktopFilesOf, officialCanOpenWithApplication, officialApplicationsOf, officialRequestPathAction };',
  ].join('\n'), context);
  return { api: context.api, ctx: { get: (key) => ctxValue[key] } };
};

test('新接口优先：remote.desktopFiles 同时具备 open 与 applications 才采用', () => {
  const modern = { canOpen: () => {}, applications: () => {}, open: () => {} };
  const onlyOpen = { open: () => {} };
  assert.equal(load({ remote: { desktopFiles: modern } }).api.officialDesktopFilesOf(load({ remote: { desktopFiles: modern } }).ctx), modern);
  assert.equal(load({ remote: { desktopFiles: onlyOpen } }).api.officialDesktopFilesOf(load({ remote: { desktopFiles: onlyOpen } }).ctx), null);
  assert.equal(load({}).api.officialDesktopFilesOf(load({}).ctx), null);
});

test('能力探测：新接口 canOpen()，旧接口 canOpenWorkspacePath()，两者都失败按不可用', async () => {
  const modern = load({ remote: { desktopFiles: { open() {}, applications() {}, canOpen: async () => ({ ok: true, value: true }) } } });
  assert.equal(await modern.api.officialCanOpenWithApplication(modern.ctx), true);

  const modernFalse = load({ remote: { desktopFiles: { open() {}, applications() {}, canOpen: async () => ({ ok: true, value: false }) } } });
  assert.equal(await modernFalse.api.officialCanOpenWithApplication(modernFalse.ctx), false);

  const legacy = load({ 'remote.session': { openWorkspacePath() {}, canOpenWorkspacePath: async () => ({ ok: true, value: true }) } });
  assert.equal(await legacy.api.officialCanOpenWithApplication(legacy.ctx), true);

  const broken = load({ remote: { desktopFiles: { open() {}, applications() {}, canOpen: async () => { throw new Error('offline'); } } } });
  assert.equal(await broken.api.officialCanOpenWithApplication(broken.ctx), false);

  const none = load({});
  assert.equal(await none.api.officialCanOpenWithApplication(none.ctx), false);
});

test('关联应用：新接口返回 id/name/default/icon 列表，失败或无能力时返回 null', async () => {
  const calls = [];
  const modern = load({
    remote: {
      desktopFiles: {
        open() {},
        canOpen: async () => ({ ok: true, value: true }),
        applications: async (request) => { calls.push(request); return { ok: true, value: [{ id: 'vscode', name: 'Visual Studio Code.app', default: true, icon: 'data:image/png;base64,AA' }] }; },
      },
    },
  });
  const list = await modern.api.officialApplicationsOf(modern.ctx, '/ws/a.md');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [{ path: '/ws/a.md' }]);
  assert.equal(list[0].default, true);
  assert.equal(list[0].icon, 'data:image/png;base64,AA');

  const failed = load({ remote: { desktopFiles: { open() {}, applications: async () => ({ ok: false }) } } });
  assert.equal(await failed.api.officialApplicationsOf(failed.ctx, '/ws/a.md'), null);

  const legacy = load({
    'remote.session': {
      openWorkspacePath() {},
      workspacePathApplications: async ({ path }) => ({ ok: true, value: [{ id: 'x', name: 'X', default: false, icon: null }] }),
    },
  });
  assert.equal((await legacy.api.officialApplicationsOf(legacy.ctx, '/ws/a.md')).length, 1);

  const empty = load({});
  assert.equal(await empty.api.officialApplicationsOf(empty.ctx, ''), null);
});

test('打开与定位：新接口按 { path, application } / { path, action: "reveal" } 传参', async () => {
  const opens = [];
  const modern = load({
    remote: {
      desktopFiles: {
        applications() {},
        open: async (request) => { opens.push(request); return { ok: true }; },
      },
    },
  });
  assert.equal((await modern.api.officialRequestPathAction(modern.ctx, '/ws/a.md', { application: 'vscode' })).ok, true);
  assert.equal((await modern.api.officialRequestPathAction(modern.ctx, '/ws', { action: 'reveal' })).ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(opens)), [{ path: '/ws/a.md', application: 'vscode' }, { path: '/ws', action: 'reveal' }]);

  const legacyCalls = [];
  const legacy = load({
    'remote.session': {
      openWorkspacePath: async (request) => { legacyCalls.push(request); return { ok: true }; },
    },
  });
  await legacy.api.officialRequestPathAction(legacy.ctx, '/ws/a.md', { application: 'vscode' });
  await legacy.api.officialRequestPathAction(legacy.ctx, '/ws', { action: 'reveal' });
  assert.deepEqual(JSON.parse(JSON.stringify(legacyCalls)), [{ path: '/ws/a.md', application: 'vscode' }, { path: '/ws', action: 'reveal' }]);

  const none = load({});
  assert.equal((await none.api.officialRequestPathAction(none.ctx, '/ws/a.md', {})).ok, false);
});

test('打开失败与宿主异常都归一成 { ok: false }，调用方只需判断 ok', async () => {
  const failed = load({ remote: { desktopFiles: { applications() {}, open: async () => ({ ok: false }) } } });
  assert.equal((await failed.api.officialRequestPathAction(failed.ctx, '/ws/a.md', {})).ok, false);

  const threw = load({ remote: { desktopFiles: { applications() {}, open: async () => { throw new Error('host down'); } } } });
  assert.equal((await threw.api.officialRequestPathAction(threw.ctx, '/ws/a.md', {})).ok, false);
});

test('接线：能力探测、关联查询、打开动作三处都走兼容层', () => {
  assert.match(clientSource, /function officialDesktopFilesOf\(ctx\)/);
  assert.match(clientSource, /ctx\.get\?\.\("remote"\)\?\.desktopFiles/);
  // 产物模块：能力探测决定「默认应用」入口是否生成。
  assert.match(clientSource, /await officialCanOpenWithApplication\(ctx\)/);
  // Git 与产物：关联应用都走同一条查询。
  assert.match(clientSource, /officialApplicationsOf\(ctx, absolute\)/);
  // 打开：Git 与产物都走同一条请求。
  assert.match(clientSource, /officialRequestPathAction\(ctx, absolute, \{ application \}\)/);
  assert.match(clientSource, /officialRequestPathAction\(ctx, absolute, \{ action: "reveal" \}\)/);
});
