// dsh-awesome-hud — v0.22.0：Git 变更行 +/- 右对齐，不超出面板
import assert from 'node:assert/strict';
import test from 'node:test';
import { clientSource as source } from './helpers/client-harness.mjs';

test('名称与目录可收缩，+/- 固定在右列', () => {
  assert.match(source, /\.hud-change-name\{flex:0 1 auto;max-width:45%;min-width:0;/);
  assert.match(source, /\.hud-change-dir\{flex:1 1 0;min-width:0;padding-right:8px;/);
  assert.match(source, /\.hud-file-diff\{flex:none;min-width:3\.2em;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums\}/);
});

test('行容器裁掉溢出，避免 +/- 溢出面板', () => {
  assert.match(source, /\.hud-git-file-row\{max-width:100%;overflow:hidden\}/);
});

test('渲染顺序：状态、名称、目录、+/-（两个数值都保留）', () => {
  const start = source.indexOf('const renderFileRow = (file, group, depth = 0) => {');
  assert.ok(start >= 0);
  const body = source.slice(start, start + 2000);
  const nameIdx = body.indexOf('className: "hud-change-name"');
  const dirIdx = body.indexOf('className: "hud-change-dir"');
  const diffIdx = body.indexOf('className: "hud-file-diff"');
  assert.ok(nameIdx > 0 && dirIdx > nameIdx && diffIdx > dirIdx, '渲染顺序固定');
  assert.match(body, /className: "hud-diff-add" \}, `\+\$\{file\.added \?\? "\?"\}`/);
  assert.match(body, /className: "hud-diff-del" \}, `-\$\{file\.deleted \?\? 0\}`/);
});

test('+/- 仍兼容列表与树视图（深浅不影响右对齐）', () => {
  // 树视图只改左侧缩进，右列由 .hud-file-diff 自身保证
  assert.match(source, /style: depth === 0 \? undefined : \{ paddingLeft: depth \* GIT_TREE_INDENT \}/);
  assert.match(source, /\.hud-git-file-row\{position:relative;min-width:0\}/);
});
