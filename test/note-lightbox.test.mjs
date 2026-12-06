// dsh-awesome-hud — v0.22.0：便笺图片放大预览（缩放 / 平移 / 切换 / 操作栏）
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { extractFunction, clientSource as source } from './helpers/client-harness.mjs';

/** 在沙箱里求值客户端的纯函数（缩放上下限常量按源码注入）。 */
function loadFunction(name) {
  const code = extractFunction(name);
  const sandbox = { Math, Number, NOTE_ZOOM_MIN: 0.25, NOTE_ZOOM_MAX: 4 };
  vm.createContext(sandbox);
  vm.runInContext(`${code}\nthis.${name} = ${name};`, sandbox);
  return sandbox[name];
}

test('clampNoteZoom：夹到 25%–400%，非有限值按 100%', () => {
  const clampNoteZoom = loadFunction('clampNoteZoom');
  assert.equal(clampNoteZoom(0.1), 0.25);
  assert.equal(clampNoteZoom(1), 1);
  assert.equal(clampNoteZoom(2.5), 2.5);
  assert.equal(clampNoteZoom(9), 4);
  assert.equal(clampNoteZoom(Number.NaN), 1);
  assert.equal(clampNoteZoom(Number.POSITIVE_INFINITY), 1);
});

test('noteZoomPanForAnchor：指针锚点处的像素在缩放前后保持不动', () => {
  const noteZoomPanForAnchor = loadFunction('noteZoomPanForAnchor');
  const center = { x: 200, y: 150 };
  const pointer = { x: 260, y: 90 };
  const zoom = 1;
  const nextZoom = 2;
  const pan = { x: 12, y: -8 };
  const next = noteZoomPanForAnchor(zoom, nextZoom, pan, pointer, center);
  // 指针（相对预览区左上角）指向的图片像素：d = (pointer - center - pan) / zoom
  const ratio = nextZoom / zoom;
  const d = {
    x: (pointer.x - center.x - pan.x) / zoom,
    y: (pointer.y - center.y - pan.y) / zoom,
  };
  // 缩放后同一图片像素应仍落在指针处：center + d * nextZoom + next
  const after = {
    x: center.x + d.x * nextZoom + next.x,
    y: center.y + d.y * nextZoom + next.y,
  };
  assert.ok(Math.abs(after.x - pointer.x) < 1e-9, 'x 锚点不动');
  assert.ok(Math.abs(after.y - pointer.y) < 1e-9, 'y 锚点不动');
  assert.equal(ratio, 2);
});

test('放大预览：操作栏含上一张 / n/n / 缩放百分比 / 下一张', () => {
  assert.match(source, /className: "hud-note-lightbox-bar"/);
  assert.match(source, /"aria-label": t\("noteImagePrevious"\)/);
  assert.match(source, /"aria-label": t\("noteImageNext"\)/);
  assert.match(source, /"aria-label": t\("noteImageZoomReset"\)/);
  assert.match(source, /className: "hud-note-zoom-index" \}, \(index \+ 1\) \+ "\/" \+ images\.length/);
  assert.match(source, /className: "hud-note-zoom-btn hud-note-zoom-percent"/);
  // v0.22.0：百分比按钮位于「下一张」右侧（末尾），操作栏顺序为 ‹ n/n › 百分比
  const barStart = source.indexOf('className: "hud-note-lightbox-bar"');
  assert.ok(barStart >= 0);
  const bar = source.slice(barStart, barStart + 2600);
  const nextAt = bar.indexOf('t("noteImageNext")');
  const percentAt = bar.indexOf("hud-note-zoom-percent");
  assert.ok(nextAt >= 0 && percentAt > nextAt, "百分比在「下一张」右侧");
  // 只有一张图时左右箭头禁用
  assert.match(source, /const canNavigate = images\.length > 1;/);
  assert.match(source, /disabled: !canNavigate/);
});

test('缩放交互：滚轮 / 捏合 / 拖拽平移 / 键盘 / 点击复位', () => {
  assert.match(source, /const onWheel = \(event\) => \{/);
  assert.match(source, /const sensitivity = event\.ctrlKey \? 0\.01 : 0\.0015;/);
  assert.match(source, /clampNoteZoom\(zoom \* Math\.exp\(-event\.deltaY \* sensitivity\)\)/);
  assert.match(source, /setPointerCapture\?\.\(event\.pointerId\)/);
  assert.match(source, /Math\.hypot\(dx, dy\) > 4/);
  assert.match(source, /suppressClickRef\.current = true;/);
  assert.match(source, /event\.key === "ArrowLeft"/);
  assert.match(source, /event\.key === "ArrowRight"/);
  assert.match(source, /onClick: resetZoom/);
  assert.match(source, /const percent = Math\.round\(zoom \* 100\) \+ "%";/);
});

test('样式：操作栏悬浮在图片底部，指针抓取与拖动反馈', () => {
  assert.match(source, /\.hud-note-lightbox-bar\{position:absolute;left:50%;bottom:20px;/);
  assert.match(source, /\.hud-note-zoom-btn\{flex:none;min-width:28px;height:28px;/);
  assert.match(source, /\.hud-note-zoom-percent\{min-width:56px;/);
  assert.match(source, /\.hud-note-lightbox img\{max-width:92vw;max-height:88vh;border-radius:10px;cursor:grab;/);
  assert.match(source, /\.hud-note-lightbox-frame\[data-dragging=true\]/);
});
