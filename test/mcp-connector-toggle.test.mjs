// dsh-awesome-hud — v0.25.0：MCP 快照（连接器 + 自定义行）与连接器启停的 host 端测试
import test from 'node:test';
import assert from 'node:assert/strict';
import { mcpSnapshotOf, toggleConnectorBundle, toggleMcpServer } from '../lib/index.js';

const MANAGER = '@deepseek-ai/dsh-mcp-manager/server';
const CLIENT = '@deepseek-ai/dsh-mcp-client';

function entryOf({ id, name, serverName, disabled = false, extra = {} }) {
  return { id: `include:${id}`, options: { id, name, config: { serverName, ...extra } }, disabled };
}

function makeCtx({ entries = [], manager } = {}) {
  const services = { loader: { entries: () => entries } };
  if (manager !== undefined) services.pluginManager = manager;
  return { get: (name) => services[name] };
}

/** 仿真官方插件管理器：清单行 + 连接器 bundle 列表 + 两个写入方法。 */
function makeManager({ pluginRows = [], bundles = [], enabledConnector = 'applied', calls = [] } = {}) {
  return {
    calls,
    listPlugins: async () => pluginRows,
    listBundles: async (options) => {
      calls.push({ method: 'listBundles', names: options?.names });
      return bundles;
    },
    setPluginEnabled: async (entryId, enabled) => { calls.push({ method: 'setPluginEnabled', entryId, enabled }); return { application: 'applied', changed: true }; },
    setBundleEnabled: async (name, enabled) => { calls.push({ method: 'setBundleEnabled', name, enabled }); return enabledConnector === 'throw' ? Promise.reject(new Error('boom')) : { application: enabledConnector, changed: true }; },
  };
}

const BUNDLES = [
  { name: '@deepseek-ai/dsh-linear', installed: true, enabled: false, meta: { icon: 'data:image/png;base64,linear' } },
  { name: '@deepseek-ai/dsh-notion', installed: true, enabled: true, meta: { title: { zh: 'Notion', en: 'Notion' }, icon: 'data:image/png;base64,notion' } },
  { name: '@deepseek-ai/dsh-feishu', installed: false, enabled: false },
];

test('mcpSnapshotOf：已安装连接器在前、自定义行在后，计数合并，失败态取 fiberPhase/diagnostic', async () => {
  const entries = [
    entryOf({ id: 'mcp-gpt-image', name: MANAGER, serverName: 'gpt_imagegen', extra: { command: 'node', headers: { Authorization: 'Bearer secret-token' } } }),
    entryOf({ id: 'mcp-tencent-docs', name: MANAGER, serverName: 'tencent_docs', disabled: true }),
    entryOf({ id: 'mcp-legacy', name: CLIENT, serverName: 'legacy_srv' }),
  ];
  const manager = makeManager({
    pluginRows: [
      { patchId: 'mcp-gpt-image', entryId: 'include:mcp-gpt-image', fiberPhase: 'failed', diagnostic: '启动失败：\nspawn ENOENT' },
      { patchId: 'mcp-tencent-docs', entryId: 'include:mcp-tencent-docs', fiberPhase: 'unloading' },
    ],
    bundles: BUNDLES,
  });
  const snapshot = await mcpSnapshotOf(makeCtx({ entries, manager }), 'zh-CN');
  assert.deepEqual(snapshot.servers.map((row) => [row.kind, row.name, row.enabled]), [
    ['connector', '@deepseek-ai/dsh-notion', true],
    ['connector', '@deepseek-ai/dsh-linear', false],
    ['server', 'gpt_imagegen', true],
    ['server', 'tencent_docs', false],
    ['server', 'legacy_srv', true],
  ]);
  assert.equal(snapshot.enabled, 3);
  assert.equal(snapshot.total, 5);
  assert.deepEqual(snapshot.servers[0], {
    kind: 'connector', name: '@deepseek-ai/dsh-notion', id: 'notion', title: 'Notion', enabled: true, installed: true, icon: 'data:image/png;base64,notion',
  });
  assert.equal(snapshot.servers[1].title, 'Linear', 'meta.title 缺失时回退内置名');
  // 失败态：只标在失败的自定义行上，原因已合并空白。
  const failedRow = snapshot.servers.find((row) => row.name === 'gpt_imagegen');
  assert.equal(failedRow.failed, true);
  assert.equal(failedRow.reason, '启动失败： spawn ENOENT');
  assert.equal(snapshot.servers.some((row) => row.failed === true && row.name !== 'gpt_imagegen'), false);
  // 隐私：不得下发 headers / command 等配置内容。
  const text = JSON.stringify(snapshot);
  assert.equal(text.includes('secret-token'), false);
  assert.equal(text.includes('Authorization'), false);
  assert.equal(text.includes('command'), false);
  // 连接器按名筛选只请求 7 个官方包名。
  assert.equal(manager.calls.find((call) => call.method === 'listBundles').names.length, 7);
});

test('mcpSnapshotOf：管理能力缺失时降级（无连接器 / 无失败态 / 列表仍可用）', async () => {
  const entries = [entryOf({ id: 'mcp-a', name: MANAGER, serverName: 'srv_a' })];
  // 完全没有 pluginManager。
  const bare = await mcpSnapshotOf(makeCtx({ entries }), 'en-US');
  assert.deepEqual(bare, { servers: [{ kind: 'server', name: 'srv_a', id: 'mcp-a', enabled: true }], enabled: 1, total: 1 });
  // listBundles 抛错、listPlugins 抛错：都不阻断自定义行。
  const broken = {
    listPlugins: async () => Promise.reject(new Error('nope')),
    listBundles: async () => Promise.reject(new Error('nope')),
  };
  const degraded = await mcpSnapshotOf(makeCtx({ entries, manager: broken }), 'en-US');
  assert.equal(degraded.total, 1);
  assert.equal(degraded.servers[0].failed, undefined);
  // 缺少 loader → 503。
  await assert.rejects(() => mcpSnapshotOf({ get: () => undefined }, 'en-US'), (error) => error.status === 503);
});

test('toggleMcpServer：mcp-manager/server 行按 patchId 定位并 setPluginEnabled，回传合并快照', async () => {
  const entries = [
    entryOf({ id: 'mcp-gpt-image', name: MANAGER, serverName: 'gpt_imagegen' }),
    entryOf({ id: 'mcp-legacy', name: CLIENT, serverName: 'legacy_srv' }),
  ];
  const manager = makeManager({
    bundles: BUNDLES,
    pluginRows: [
      { patchId: 'mcp-gpt-image', entryId: 'include:mcp-gpt-image', fiberPhase: 'active', enabled: true },
      { patchId: 'mcp-legacy', entryId: 'include:mcp-legacy', fiberPhase: 'active', enabled: true },
    ],
  });
  // 仿真热重载：写入后条目 disabled 翻转，后续快照重读即为新状态。
  const write = manager.setPluginEnabled;
  manager.setPluginEnabled = async (entryId, enabled) => {
    const result = await write(entryId, enabled);
    const entry = entries.find((item) => item.id === entryId);
    if (entry !== undefined) entry.disabled = !enabled;
    return result;
  };
  const snapshot = await toggleMcpServer(makeCtx({ entries, manager }), { server: 'gpt_imagegen', enabled: false, language: 'zh-CN' });
  assert.deepEqual(manager.calls.find((call) => call.method === 'setPluginEnabled'), { method: 'setPluginEnabled', entryId: 'include:mcp-gpt-image', enabled: false });
  assert.equal(snapshot.ok, true);
  assert.equal(snapshot.message, '已全局禁用');
  assert.equal(snapshot.servers.find((item) => item.kind === 'server' && item.name === 'gpt_imagegen').enabled, false);
  // 连接器仍然出现在快照里，计数按合并列表算（Notion 与 legacy_srv 启用 = 2）。
  assert.equal(snapshot.servers.filter((item) => item.kind === 'connector').length, 2);
  assert.equal(snapshot.total, 4);
  assert.equal(snapshot.enabled, 2);
});

test('toggleMcpServer：旧 mcp-client 行照旧可启停，实际状态未生效时返回 409', async () => {
  const entries = [entryOf({ id: 'mcp-legacy', name: CLIENT, serverName: 'legacy_srv' })];
  const manager = makeManager({
    bundles: [],
    pluginRows: [{ patchId: 'mcp-legacy', entryId: 'include:mcp-legacy', fiberPhase: 'active', enabled: true }],
  });
  // 管理器写入后状态没有变化 → 与旧实现一致，409 且不伪造状态。
  const error = await toggleMcpServer(makeCtx({ entries, manager }), { server: 'legacy_srv', enabled: false }).then(() => null, (caught) => caught);
  assert.equal(error.status, 409);
  assert.equal(entries[0].disabled, false);
});

test('toggleConnectorBundle：白名单外包名 400 且无副作用；合法包名走 setBundleEnabled 并回传 needRestart', async () => {
  const entries = [entryOf({ id: 'mcp-a', name: MANAGER, serverName: 'srv_a' })];
  const manager = makeManager({ bundles: BUNDLES });
  const ctx = makeCtx({ entries, manager });
  await assert.rejects(() => toggleConnectorBundle(ctx, { kind: 'connector', name: 'dsh-awesome-hud', enabled: false }), (error) => error.status === 400);
  await assert.rejects(() => toggleConnectorBundle(ctx, { kind: 'connector', name: '@deepseek-ai/dsh-client-ui-connectors', enabled: true }), (error) => error.status === 400);
  await assert.rejects(() => toggleConnectorBundle(ctx, { kind: 'connector', name: '@deepseek-ai/dsh-notion', enabled: 'yes' }), (error) => error.status === 400);
  assert.equal(manager.calls.some((call) => call.method === 'setBundleEnabled'), false);

  const body = await toggleConnectorBundle(ctx, { kind: 'connector', name: '@deepseek-ai/dsh-notion', enabled: false, language: 'zh-CN' });
  assert.deepEqual(manager.calls.find((call) => call.method === 'setBundleEnabled'), { method: 'setBundleEnabled', name: '@deepseek-ai/dsh-notion', enabled: false });
  assert.equal(body.ok, true);
  assert.equal(body.changed, true);
  assert.equal(body.needRestart, false);
  assert.equal(body.total, 3);
  assert.equal(body.servers[0].name, '@deepseek-ai/dsh-notion');
});

test('toggleConnectorBundle：restart-required 标记 needRestart；failed 返回 409；缺管理器 503', async () => {
  const entries = [entryOf({ id: 'mcp-a', name: MANAGER, serverName: 'srv_a' })];
  const restart = await toggleConnectorBundle(makeCtx({ entries, manager: makeManager({ bundles: BUNDLES, enabledConnector: 'restart-required' }) }), { kind: 'connector', name: '@deepseek-ai/dsh-linear', enabled: true });
  assert.equal(restart.needRestart, true);
  assert.equal(restart.changed, true);

  const failed = await toggleConnectorBundle(makeCtx({ entries, manager: makeManager({ bundles: BUNDLES, enabledConnector: 'failed' }) }), { kind: 'connector', name: '@deepseek-ai/dsh-linear', enabled: false })
    .then(() => null, (error) => error);
  assert.equal(failed.status, 409);
  assert.equal(failed.code, 'toggle-failed');

  const threw = await toggleConnectorBundle(makeCtx({ entries, manager: makeManager({ bundles: BUNDLES, enabledConnector: 'throw' }) }), { kind: 'connector', name: '@deepseek-ai/dsh-linear', enabled: false })
    .then(() => null, (error) => error);
  assert.equal(threw.status, 502);

  const noManager = await toggleConnectorBundle(makeCtx({ entries }), { kind: 'connector', name: '@deepseek-ai/dsh-linear', enabled: true })
    .then(() => null, (error) => error);
  assert.equal(noManager.status, 503);
});
