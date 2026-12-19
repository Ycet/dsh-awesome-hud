// dsh-awesome-hud — v0.22.0：便笺列表复制按钮（副本插在原条下方）
import assert from 'node:assert/strict';
import test from 'node:test';
import { clientSource as source } from './helpers/client-harness.mjs';

test('操作区：复制按钮在删除按钮左侧，仅非确认态出现', () => {
  const start = source.indexOf('v0.22.0：复制按钮固定在删除按钮左侧。');
  assert.ok(start >= 0, '复制按钮注释缺失');
  const block = source.slice(start, start + 1400);
  const copyIdx = block.indexOf('t("noteCopy")');
  const deleteIdx = block.indexOf('t("noteDelete")');
  assert.ok(copyIdx >= 0, '复制按钮缺少 aria-label');
  assert.ok(deleteIdx > copyIdx, '复制按钮必须在删除按钮之前');
  assert.match(block, /react\.createElement\(Icon, \{ name: "copy", size: 13 \}\)/);
  assert.match(block, /onClick: \(\) => duplicateNote\(note\.id\)/);
});

test('duplicateNote：标题加后缀、副本紧随原条、图片按新 id 复制、通知刷新', () => {
  const start = source.indexOf('const duplicateNote = (noteId) => {');
  assert.ok(start >= 0, 'duplicateNote 缺失');
  const body = source.slice(start, start + 2200);
  assert.match(body, /String\(source\.title \?\? ""\) \+ t\("noteCopySuffix"\)/);
  assert.match(body, /notes\.splice\(index \+ 1, 0, copy\)/);
  assert.match(body, /persistDoc\(\{ \.\.\.current, notes \}\)/);
  assert.match(body, /readNoteImageValue\(scope\.key\)/);
  assert.match(body, /map\[copy\.id\] = sourceImages\.map\(\(entry\) => \(\{ \.\.\.entry \}\)\)/);
  assert.match(body, /writeNoteImageMap\(scope\.key, map\)/);
  assert.match(source, /if \(result\.persisted\) publishNoteChange\(scope\.key\)/);
});

test('上限保护：达到 maxCount 时不复制，弹出专用提示', () => {
  const start = source.indexOf('const duplicateNote = (noteId) => {');
  const body = source.slice(start, start + 900);
  assert.match(body, /if \(current\.notes\.length >= maxCount\)/);
  assert.match(body, /toast\(interpolate\(t\("noteCopyLimitReached"\), \{ count: String\(maxCount\) \}\), "warn"\)/);
});

test('文案：中英成对，后缀随语言变化', () => {
  assert.match(source, /noteCopy: "复制便笺"/);
  assert.match(source, /noteCopy: "Copy note"/);
  assert.match(source, /noteCopySuffix: "_副本"/);
  assert.match(source, /noteCopySuffix: "_copy"/);
  assert.match(source, /noteCopyLimitReached: "便笺数量已达上限 \{count\} 条，无法复制"/);
  assert.match(source, /noteCopyLimitReached: "The note limit of \{count\} blocks copying"/);
});
