// dsh-awesome-hud — v0.25.0：MCP 配置行发现（mcp-manager/server 行 + 旧 mcp-client 行）与失败态收敛
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MCP_SERVER_ROW_MODULES,
  MCP_MANAGER_SERVER_ROW_MODULE,
  MCP_FAILURE_REASON_MAX_LENGTH,
  isMcpServerEntry,
  mcpRowKindOf,
  collectMcpRows,
  truncateMcpReason,
  mcpFailureIndex,
  mcpFailureOf,
} from '../lib/mcp.js';

const MANAGER = '@deepseek-ai/dsh-mcp-manager/server';
const CLIENT = '@deepseek-ai/dsh-mcp-client';

/** 构造一条 Loader 条目。 */
function entryOf({ id, name, serverName, disabled = false }) {
  return { id: `include:${id}`, options: { id, name, config: { serverName } }, disabled };
}

test('isMcpServerEntry：管理器服务器行与旧 mcp-client 实例都算，其它模块不算', () => {
  assert.deepEqual([...MCP_SERVER_ROW_MODULES], [MANAGER, CLIENT, 'mcp-client']);
  assert.equal(MCP_MANAGER_SERVER_ROW_MODULE, MANAGER);
  assert.equal(isMcpServerEntry(entryOf({ id: 'a', name: MANAGER, serverName: 'srv_a' })), true);
  assert.equal(isMcpServerEntry(entryOf({ id: 'b', name: CLIENT, serverName: 'srv_b' })), true);
  assert.equal(isMcpServerEntry(entryOf({ id: 'c', name: 'mcp-client', serverName: 'srv_c' })), true);
  assert.equal(isMcpServerEntry(entryOf({ id: 'd', name: '@deepseek-ai/dsh-plugin-manager', serverName: 'srv_d' })), false);
  assert.equal(isMcpServerEntry({}), false);
  assert.equal(isMcpServerEntry(null), false);
});

test('mcpRowKindOf：管理器服务器行为 manager，旧实例为 client', () => {
  assert.equal(mcpRowKindOf(entryOf({ id: 'a', name: MANAGER, serverName: 'srv_a' })), 'manager');
  assert.equal(mcpRowKindOf(entryOf({ id: 'b', name: CLIENT, serverName: 'srv_b' })), 'client');
  assert.equal(mcpRowKindOf(null), 'client');
});

test('collectMcpRows：两类行都收集，enabled 取 disabled 取反，保持声明顺序', () => {
  const entries = [
    entryOf({ id: 'mcp-gpt-image', name: MANAGER, serverName: 'gpt_imagegen' }),
    entryOf({ id: 'mcp-tencent-docs', name: MANAGER, serverName: 'tencent_docs', disabled: true }),
    entryOf({ id: 'mcp-legacy', name: CLIENT, serverName: 'legacy_srv' }),
    { id: 'include:other', options: { id: 'other', name: '@deepseek-ai/dsh-other', config: { serverName: 'other_srv' } }, disabled: false },
  ];
  const rows = collectMcpRows(entries);
  assert.deepEqual(rows, [
    { name: 'gpt_imagegen', id: 'mcp-gpt-image', kind: 'manager', enabled: true },
    { name: 'tencent_docs', id: 'mcp-tencent-docs', kind: 'manager', enabled: false },
    { name: 'legacy_srv', id: 'mcp-legacy', kind: 'client', enabled: true },
  ]);
});

test('collectMcpRows：非法或缺失的 serverName 跳过；行 id 缺失时回退 entry.id 末段', () => {
  const entries = [
    entryOf({ id: 'bad-name', name: MANAGER, serverName: '带空格 的 名称' }),
    entryOf({ id: 'missing-name', name: MANAGER, serverName: undefined }),
    { id: 'include:fallback-id', options: { name: CLIENT, config: { serverName: 'fallback_srv' } }, disabled: false },
    { id: '', options: { name: CLIENT, config: { serverName: 'no_id_srv' } }, disabled: false },
  ];
  const rows = collectMcpRows(entries);
  assert.deepEqual(rows, [{ name: 'fallback_srv', id: 'fallback-id', kind: 'client', enabled: true }]);
  assert.deepEqual(collectMcpRows(null), []);
});

test('collectMcpRows：同名服务器只保留首条，避免同一开关产生歧义', () => {
  const entries = [
    entryOf({ id: 'first', name: MANAGER, serverName: 'dup_srv' }),
    entryOf({ id: 'second', name: CLIENT, serverName: 'dup_srv', disabled: true }),
  ];
  const rows = collectMcpRows(entries);
  assert.deepEqual(rows, [{ name: 'dup_srv', id: 'first', kind: 'manager', enabled: true }]);
});

test('truncateMcpReason：合并空白并按码点截断到 80 字', () => {
  assert.equal(truncateMcpReason(undefined), '');
  assert.equal(truncateMcpReason('  \n '), '');
  assert.equal(truncateMcpReason('spawn  ENOENT\n  又一行'), 'spawn ENOENT 又一行');
  const long = '错'.repeat(100);
  const cut = truncateMcpReason(long);
  assert.equal(Array.from(cut).length, MCP_FAILURE_REASON_MAX_LENGTH);
  assert.equal(MCP_FAILURE_REASON_MAX_LENGTH, 80);
  // 恰好 80 字不截断，81 字截断。
  assert.equal(truncateMcpReason('a'.repeat(80)), 'a'.repeat(80));
  assert.equal(truncateMcpReason('a'.repeat(81)), 'a'.repeat(80));
});

test('mcpFailureIndex / mcpFailureOf：只认 fiberPhase=failed，用 patchId 与 entryId 双键索引', () => {
  const rows = [
    { patchId: 'mcp-a', entryId: 'include:mcp-a', fiberPhase: 'failed', diagnostic: '启动失败：ENOENT' },
    { patchId: 'mcp-b', entryId: 'include:mcp-b', fiberPhase: 'active' },
    { patchId: 'mcp-c', entryId: 'include:mcp-c', fiberPhase: 'failed' },
    { patchId: 'mcp-d', entryId: 'include:mcp-d', fiberPhase: 'failed', diagnostic: 'x'.repeat(120) },
    null,
    { entryId: 'include:no-patch', fiberPhase: 'failed', diagnostic: 'no patch id' },
  ];
  const index = mcpFailureIndex(rows);
  assert.deepEqual(mcpFailureOf(index, 'mcp-a'), { reason: '启动失败：ENOENT' });
  assert.equal(mcpFailureOf(index, 'mcp-b'), undefined);
  assert.deepEqual(mcpFailureOf(index, 'mcp-c'), { reason: '' });
  assert.equal(mcpFailureIndex(rows).get('include:mcp-a'), '启动失败：ENOENT');
  assert.equal(mcpFailureIndex(rows).get('include:no-patch'), 'no patch id');
  assert.equal(Array.from(mcpFailureIndex(rows).get('mcp-d')).length, 80);
  assert.equal(mcpFailureOf(index, 'unknown'), undefined);
  assert.equal(mcpFailureOf(null, 'mcp-a'), undefined);
  assert.deepEqual(mcpFailureIndex(null).size, 0);
});
