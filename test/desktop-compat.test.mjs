import { extractFunction } from './helpers/client-harness.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
const clip = (a, b) => source.slice(source.indexOf(a), source.indexOf(b, source.indexOf(a)));

test('点击子代理任务通过官方资源在右侧栏打开，保持主会话不变', async () => {
  const calls = [];
  const services = {
    sidebarRight: { openResource: (...args) => calls.push(args) },
    uiWorkspace: { openSession: () => assert.fail('不应替换主会话') },
    sessions: { openSubagent: () => assert.fail('不应使用主会话导航兜底') },
  };
  const scope = vm.createContext({ ctx: { get: name => services[name] }, t: key => key, URLSearchParams });
  vm.runInContext(clip('async function navigateSubagent', 'const NOTE_STORAGE_VERSION'), scope);
  await scope.navigateSubagent({ parentId: 'direct parent/?', id: 'child/?', mode: 'continuable' });
  const [[address, options]] = calls;
  const url = new URL(address);
  assert.equal(url.protocol, 'dsh-resource:');
  assert.equal(url.hostname, 'subagentchat');
  assert.equal(decodeURIComponent(url.pathname.slice('/session/'.length)), 'child/?');
  assert.equal(url.searchParams.get('parent'), 'direct parent/?');
  assert.equal(url.searchParams.get('mode'), 'continuable');
  // v0.21.2：不再要求新分栏，默认落到当前 docked 分栏并以标签页打开。
  assert.deepEqual(JSON.parse(JSON.stringify(options)), { kind: 'subagentchat' });
  assert.equal('preferNewPane' in options, false);
});

test('子代理保留各模式和直接父会话，缺失侧栏及打开失败均显式报错', async () => {
  const calls = [];
  const services = { sidebarRight: { openResource: address => calls.push(address) } };
  const scope = vm.createContext({ ctx: { get: name => services[name] }, t: key => key, URLSearchParams });
  vm.runInContext(clip('async function navigateSubagent', 'const NOTE_STORAGE_VERSION'), scope);
  const entry = { parentId: 'nested-parent', id: 'child', mode: 'continuable' };
  for (const mode of ['continuable', 'one-shot', 'unknown']) {
    await scope.navigateSubagent({ ...entry, mode });
    assert.equal(new URL(calls.at(-1)).searchParams.get('mode'), mode);
    assert.equal(new URL(calls.at(-1)).searchParams.get('parent'), 'nested-parent');
  }
  delete services.sidebarRight;
  services.uiWorkspace = { openSession: () => assert.fail('缺少侧栏时不应替换主会话') };
  services.sessions = { openSubagent: () => assert.fail('缺少侧栏时不应替换主会话') };
  await assert.rejects(scope.navigateSubagent(entry), /subagentOpenFailed/);
  services.sidebarRight = { openResource: async () => { throw new Error('open failed'); } };
  await assert.rejects(scope.navigateSubagent(entry), /open failed/);
});

// 模拟桌面真实的菜单、nav 和延迟挂载，验证按钮选择而非只匹配源码字符串。
function navigationFixture({ existing = false, legacy = false, target = 'opencode', accountLabel = '账号与余额', customFallback = false, withTab = true, shortcut = false, staleMenu = false } = {}) {
  let menuOpen = false, dialogOpen = existing, ticks = 0, selected = false;
  const clicks = [], errors = [];
  const button = (text, action) => ({ textContent: text, getAttribute: () => 'Account menu', click: () => { clicks.push(text); action?.(); } });
  // 官方「账号与余额」分区（dsh-account-usage 把 deepseek / opencode go 页签嵌在其内容底部）。
  const official = button(accountLabel, () => { selected = true; });
  const custom = button('账户', () => { selected = true; });
  const codex = button('Codex 订阅', () => { selected = true; });
  const navButtons = [button('通用设置'), official, codex];
  if (customFallback) navButtons.push(custom);
  const nav = { querySelectorAll: () => navButtons };
  const tab = button(target === 'deepseek' ? 'deepseek' : 'opencode go');
  const dialog = { querySelector: () => nav, querySelectorAll: () => withTab && selected && ticks >= 8 ? [tab] : [] };
  const menuItem = button('设置⌘,', () => { dialogOpen = true; });
  menuItem.cloneNode = () => ({ textContent: '设置⌘,', querySelectorAll: function () { return [{ remove: () => { this.textContent = '设置'; } }]; } });
  const menu = { querySelectorAll: () => ticks >= 4 ? [menuItem] : [] };
  const trigger = button('账号菜单', () => { menuOpen = true; });
  // 桌面端会话右键菜单：带 role="menu"、内含会话操作但没有「设置」。
  // 旧实现只取第一个菜单，会一直在这个菜单里找设置直到超时（用户截图现象）。
  const stale = { querySelectorAll: () => [button('重命名'), button('归档会话')] };
  // 旧 Web 设置入口：可访问名就是「设置」（按钮内可能没有可见文字）。
  const legacyButton = button('旧设置入口', () => { dialogOpen = true; });
  legacyButton.getAttribute = name => name === 'aria-label' ? '设置' : null;
  const document = {
    // v0.16.1：实现改为遍历全部 [role="menu"]（桌面端会话右键菜单也带该属性），
    // 桩必须支持 querySelectorAll('[role="menu"]')，否则永远找不到菜单项。
    querySelector: selector => selector.includes('data-shortcut-modal') ? (dialogOpen ? dialog : null)
      : selector.includes('aria-modal="true"') ? null
      : null,
    querySelectorAll: selector => selector === '[role="dialog"]' ? []
      : selector === '[role="menu"]' ? (menuOpen ? [...(staleMenu ? [stale] : []), menu] : [])
      : selector.includes('aria-haspopup="dialog"') && legacy ? [legacyButton] : legacy ? [] : [trigger],
    // Escape 清理残留菜单时会派发事件，桩需提供 no-op。
    dispatchEvent: () => true,
  };
  // v0.16.1：设置优先走官方 settings.open 命令（ctx.shortcuts.registry.invoke），
  // 没有该服务时继续走账号菜单点击；两种入口都要覆盖。
  const shortcuts = shortcut ? {
    registry: { invoke: (id) => { clicks.push(`shortcut:${id}`); dialogOpen = true; } },
    // 旧版宿主可能没有 settings.open：catalog 里查不到时不应盲调 invoke。
    catalog: { getSnapshot: () => shortcut === 'missing' ? [] : [{ id: 'settings.open' }] },
  } : undefined;
  const ctx = { get: name => name === 'shortcuts' ? shortcuts : undefined };
  const context = vm.createContext({ document, ctx, toast: key => errors.push(key), t: key => key,
    KeyboardEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    setTimeout: fn => { ticks++; queueMicrotask(fn); } });
  vm.runInContext(clip('let settingsNavigation = null;', 'function BalanceModule'), context);
  return { context, clicks, errors };
}

test('桌面账户菜单 → 官方「账号与余额」分区 → 延迟出现的 OpenCode 页签；重复点击不重复开关', async () => {
  const f = navigationFixture();
  const one = f.context.openSettingsAccount('opencode');
  const two = f.context.openSettingsAccount('opencode');
  assert.equal(one, two);
  await one;
  assert.deepEqual(f.clicks, ['账号菜单', '设置⌘,', '账号与余额', 'opencode go']);
  assert.deepEqual(f.errors, []);
});

test('页面上残留会话右键菜单时，仍能找到真正的账号菜单（v0.16.1 回归）', async () => {
  // 复现用户截图：侧边栏会话右键菜单先于账号菜单存在，且不含「设置」。
  // 旧实现 document.querySelector('[role="menu"]') 只会拿到它，随后超时报 settings-menu。
  const f = navigationFixture({ staleMenu: true, target: 'deepseek' });
  await f.context.openSettingsAccount('deepseek');
  assert.deepEqual(f.clicks, ['账号菜单', '设置⌘,', '账号与余额', 'deepseek']);
  assert.deepEqual(f.errors, []);
});

test('官方 settings.open 命令可用时直接打开设置，不依赖账号菜单 DOM（v0.16.1 加固）', async () => {
  // 菜单路径依赖菜单及时挂载、文案精确匹配等多个宿主细节；命令路径更稳。
  const f = navigationFixture({ shortcut: true, target: 'opencode' });
  await f.context.openSettingsAccount('opencode');
  assert.deepEqual(f.clicks, ['shortcut:settings.open', '账号与余额', 'opencode go']);
  assert.deepEqual(f.errors, []);
  // 命令未生效（例如宿主无该服务）时必须继续走原有菜单兜底，而不是直接报错。
  const fallback = navigationFixture({ shortcut: false });
  await fallback.context.openSettingsAccount('opencode');
  assert.deepEqual(fallback.clicks, ['账号菜单', '设置⌘,', '账号与余额', 'opencode go']);
  assert.deepEqual(fallback.errors, []);

  // 旧版宿主没有 settings.open 命令：catalog 查不到时必须直接走菜单兜底，
  // 不能盲调 invoke 后干等 2s 再回退。
  const missing = navigationFixture({ shortcut: 'missing' });
  await missing.context.openSettingsAccount('opencode');
  assert.deepEqual(missing.clicks, ['账号菜单', '设置⌘,', '账号与余额', 'opencode go']);
  assert.deepEqual(missing.errors, []);
});

test('DeepSeek 余额数字进入「账号与余额」并切到 deepseek 页签', async () => {
  const f = navigationFixture({ target: 'deepseek' });
  await f.context.openSettingsAccount('deepseek');
  assert.deepEqual(f.clicks, ['账号菜单', '设置⌘,', '账号与余额', 'deepseek']);
  assert.deepEqual(f.errors, []);
});

test('英文 Account 分区与旧版回退「账户」分区都能命中，且官方分区优先', async () => {
  const english = navigationFixture({ target: 'deepseek', accountLabel: 'Account' });
  await english.context.openSettingsAccount('deepseek');
  assert.deepEqual(english.clicks, ['账号菜单', '设置⌘,', 'Account', 'deepseek']);

  // 未登录/旧版 DSH 时官方账户页不存在，dsh-account-usage 注册兜底「账户」分区。
  const fallback = navigationFixture({ target: 'opencode', accountLabel: '账户' });
  await fallback.context.openSettingsAccount('opencode');
  assert.deepEqual(fallback.clicks, ['账号菜单', '设置⌘,', '账户', 'opencode go']);

  // 两种分区同时存在时优先官方「账号与余额」，页面顺序靠前即可命中。
  const both = navigationFixture({ target: 'opencode', accountLabel: '账号与余额', customFallback: true });
  await both.context.openSettingsAccount('opencode');
  assert.deepEqual(both.clicks, ['账号菜单', '设置⌘,', '账号与余额', 'opencode go']);
});

test('未安装 dsh-account-usage（无页签）时点 DeepSeek 余额仍打开「账号与余额」且不报错', async () => {
  // 页签由 dsh-account-usage 注入；缺失时应停留在官方账户页，而不是等超时后 toast。
  const f = navigationFixture({ target: 'deepseek', withTab: false });
  await f.context.openSettingsAccount('deepseek');
  assert.deepEqual(f.clicks, ['账号菜单', '设置⌘,', '账号与余额']);
  assert.deepEqual(f.errors, []);
});

test('已打开设置时不关闭，Codex 选择自身分区；旧 Web 入口仍能跳转', async () => {
  const existing = navigationFixture({ existing: true });
  await existing.context.openSettingsAccount('codex');
  assert.deepEqual(existing.clicks, ['Codex 订阅']);
  const legacy = navigationFixture({ legacy: true, target: 'deepseek' });
  await legacy.context.openSettingsAccount('deepseek');
  assert.deepEqual(legacy.clicks, ['旧设置入口', '账号与余额', 'deepseek']);
  assert.deepEqual(legacy.errors, []);
});

test('无法找到设置时有明确失败反馈', async () => {
  const context = vm.createContext({ document: { querySelector: () => null, querySelectorAll: () => [] },
    toast: value => context.error = value, t: value => value, setTimeout: fn => queueMicrotask(fn) });
  vm.runInContext(clip('let settingsNavigation = null;', 'function BalanceModule'), context);
  await context.openSettingsAccount('deepseek');
  // 找不到任何设置入口时仍要报错，但错误需带出卡住的步骤，便于定位。
  assert.match(context.error, /^settingsOpenFailed \(settings-trigger-missing\)$/);
});

test('桌面 composer 服务追加草稿且保留原文，缺少绑定时不伪报成功', async () => {
  let draft = '原草稿';
  const services = { sessions: { scope: id => ({ id }) }, conversation: { input: { for: ctx => ctx.id === 'current' ? {
    state: { getSnapshot: () => ({ draft }) }, setDraft: text => { draft = text; },
  } : undefined } } };
  const context = vm.createContext({ ctx: { get: key => services[key] } });
  vm.runInContext(clip('async function appendToComposer', '/** 通过官方右侧栏'), context);
  assert.equal(await context.appendToComposer('current', '便笺内容'), true);
  assert.equal(draft, '原草稿 便笺内容');
  assert.equal(await context.appendToComposer('unbound', '便笺内容'), false);
  assert.equal(await context.appendToComposer('current', ''), false);
});

test('切换 SnapshotStore 时同步新快照，并退订旧会话', () => {
  let value, cleanup;
  const react = { useState: fn => [value ??= fn(), next => { value = next; }], useEffect: fn => { cleanup?.(); cleanup = fn(); } };
  const context = vm.createContext({ react });
  vm.runInContext(extractFunction('useSnapshot'), context);
  const listeners = new Set();
  const first = { getSnapshot: () => 'old', subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); } };
  context.useSnapshot(first, x => x, null);
  assert.equal(value, 'old');
  const second = { getSnapshot: () => 'new', subscribe: () => () => {} };
  context.useSnapshot(second, x => x, null);
  assert.equal(value, 'new');
  assert.equal(listeners.size, 0);
});

test('新建页便笺先打开未绑定的目标会话，提交中的草稿不覆盖', async () => {
  let bound = false, draft = '', phase = 'idle';
  const services = {
    sessions: { scope: id => bound ? { id } : undefined },
    uiWorkspace: { openSession: async id => { assert.equal(id, 'recent'); bound = true; } },
    conversation: { input: { for: () => ({ state: { getSnapshot: () => ({ draft, phase }) }, setDraft: value => { draft = value; } }) } },
  };
  const context = vm.createContext({ ctx: { get: key => services[key] }, setTimeout });
  vm.runInContext(clip('async function appendToComposer', '/** 通过官方右侧栏'), context);
  assert.equal(await context.appendToComposer('recent', '新建页便笺'), true);
  assert.equal(draft, '新建页便笺');
  phase = 'submitting';
  assert.equal(await context.appendToComposer('recent', '不可追加'), false);
  assert.equal(draft, '新建页便笺');
});
