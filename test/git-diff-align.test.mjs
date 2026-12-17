// dsh-awesome-hud — v0.22.0：Git 变更行 +/- 右对齐，不超出面板
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { clientSource as source, extractFunction, hudClient, moduleOf, nodes } from './helpers/client-harness.mjs';

test('名称与目录可收缩，+/- 固定在右列', () => {
  assert.match(source, /\.hud-change-name\{flex:0 1 auto;max-width:45%;min-width:0;/);
  assert.match(source, /\.hud-change-dir\{flex:1 1 0;min-width:0;padding-right:8px;/);
  assert.match(source, /\.hud-file-diff\{flex:none;min-width:3\.2em;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums\}/);
});

test('行容器裁掉溢出，避免 +/- 溢出面板', () => {
  assert.match(source, /\.hud-git-file-row\{max-width:100%;overflow:hidden\}/);
});

test('渲染顺序：状态、名称、目录、+/-（两个数值都保留）', () => {
  const current = 'session';
  const client = hudClient({ current, state: { current, byId: { [current]: { cwd: '/repo' } } } });
  const git = moduleOf(client.panel(), 'GitModule');
  const files = [
    { path: '原型.html', status: 'M', staged: true, unstaged: true, added: 6, deleted: 3,
      stagedStats: { added: 5, deleted: 1 }, unstagedStats: { added: 1, deleted: 2 } },
    { path: 'asset.png', status: 'M', unstaged: true, unstagedStats: null },
    { path: 'old.txt', status: 'M', unstaged: true, added: 3, deleted: 0 },
  ];
  for (const gitView of ['list', 'tree']) {
    const panel = git.type({ ...git.props, fold: false, gitView, git: { isRepo: true, branch: 'main', files } });
    const rows = nodes(panel).filter(node => node.props?.className === 'hud-git-file-row');
    const staged = rows.find(node => node.props.key === 'staged:原型.html');
    const button = nodes(staged).find(node => node.props?.className === 'hud-git-file-btn');
    assert.deepEqual(button.children.map(child => child.props.className), [
      'hud-file-status', 'hud-change-name', 'hud-change-dir', 'hud-file-diff',
    ]);
    const stats = Object.fromEntries(rows.map(row => [
      row.props.key, nodes(row).find(node => node.props?.className === 'hud-file-diff').children.flat(),
    ]));
    const countText = (children) => children.map(child => typeof child === 'string' ? child : child.children[0]).join('');
    assert.equal(countText(stats['staged:原型.html']), '+5 -1');
    assert.equal(countText(stats['changes:原型.html']), '+1 -2');
    assert.equal(countText(stats['changes:asset.png']), '—');
    assert.equal(countText(stats['changes:old.txt']), '+3 -0');
  }
});

test('快照去重识别分组行数变化，即使总行数一致', () => {
  const keyOf = vm.runInNewContext(`${extractFunction('gitSnapshotKeyOf')}\ngitSnapshotKeyOf`);
  const file = { path: 'tracked.txt', added: 5, deleted: 0, staged: true, unstaged: true };
  assert.notEqual(
    keyOf({ files: [{ ...file, stagedStats: { added: 3, deleted: 0 }, unstagedStats: { added: 2, deleted: 0 } }] }),
    keyOf({ files: [{ ...file, stagedStats: { added: 2, deleted: 0 }, unstagedStats: { added: 3, deleted: 0 } }] }),
  );
});

test('+/- 仍兼容列表与树视图（深浅不影响右对齐）', () => {
  // 树视图只改左侧缩进，右列由 .hud-file-diff 自身保证
  assert.match(source, /style: depth === 0 \? undefined : \{ paddingLeft: depth \* GIT_TREE_INDENT \}/);
  assert.match(source, /\.hud-git-file-row\{position:relative;min-width:0\}/);
});
