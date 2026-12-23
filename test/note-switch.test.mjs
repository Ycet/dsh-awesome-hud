import assert from "node:assert/strict";
import test from "node:test";
import { clientSource as source, hudClient } from "./helpers/client-harness.mjs";

const dictionaries = hudClient().dictionaries;
const zh = dictionaries[0].zh;
const en = dictionaries[0].en;

test("便笺切换：标题右侧两个按钮，禁用条件与文案齐备", () => {
  // 切换按钮已抽成共用 helper，紧跟标题输入框使用（内联视图与浮窗同源）。
  const helper = source.indexOf("const renderNoteSwitch = () =>");
  assert.ok(helper > 0, "找不到 renderNoteSwitch");
  assert.ok(source.indexOf('className: "hud-note-switch"', helper) > helper);
  assert.match(source, /className: "hud-note-switch-btn",/);
  assert.match(source, /"aria-label": t\("noteSwitchPrev"\)/);
  assert.match(source, /"aria-label": t\("noteSwitchNext"\)/);
  assert.match(source, /disabled: doc\.notes\.length < 2/);
  assert.match(source, /onClick: \(\) => switchNote\(-1\)/);
  assert.match(source, /onClick: \(\) => switchNote\(1\)/);
  assert.equal(zh.noteSwitchPrev, "上一条便笺");
  assert.equal(zh.noteSwitchNext, "下一条便笺");
  assert.equal(en.noteSwitchPrev, "Previous note");
  assert.equal(en.noteSwitchNext, "Next note");
});

test("便笺切换：浮窗编辑同样有上一条 / 下一条，共用清空范围和撤回", () => {
  const popup = source.indexOf("const renderPaneEditor = ");
  assert.ok(popup > 0, "找不到浮窗编辑渲染");
  const body = source.slice(popup, source.indexOf('const previewIndex', popup));
  // v0.22.0：撤回和切换按钮都在标题行。
  assert.match(body, /className: "hud-note-editor-head"/);
  assert.match(body, /renderNoteTitleInput\(note\),\s*renderNoteTools\(note\),\s*renderNoteSwitch\(\)/, "浮窗标题行要有切换按钮");
  assert.match(body, /renderNoteButtons\(note\)/, "浮窗复用同一套动作按钮（含清空分裂）");

  assert.match(source, /className: "hud-note-switch-btn hud-note-undo"/);

  // 内联编辑视图与浮窗都走同一个 renderNoteSwitch / renderNoteButtons，避免两处逻辑漂移。
  const helper = source.indexOf("const renderNoteSwitch = () =>");
  assert.ok(helper > 0, "切换按钮应抽成共用 helper");
  const inline = source.indexOf("const renderEditor = ");
  assert.match(source.slice(inline, popup), /renderNoteTitleInput\(note\),\s*renderNoteTools\(note\),\s*renderNoteSwitch\(\)/);
});

test("便笺切换：按列表顺序循环，离开前给空标题补默认名", () => {
  const start = source.indexOf("const switchNote = (delta) => {");
  assert.ok(start > 0, "找不到 switchNote");
  const body = source.slice(start, start + 600);
  assert.match(body, /const list = docRef\.current\.notes;/);
  assert.match(body, /const currentId = editNoteIdRef\.current;/);
  assert.match(body, /const index = list\.findIndex\(\(item\) => item\.id === currentId\);/);
  assert.match(body, /const target = list\[\(index \+ delta \+ list\.length\) % list\.length\];/, "循环取模");
  assert.match(body, /assignAutoTitle\(leaving\.id\)/, "离开前补默认标题");
  assert.match(body, /openNoteEditor\(target\.id\)/);
  assert.match(body, /if \(list\.length < 2\) return;/, "少于两条不切换");
});

test("HUD 设置页：顶部标签栏加高，上下留白更宽", () => {
  assert.match(source, /\.hud-settings-head\{flex:none;padding:0 14px;height:40px;align-items:stretch;box-sizing:border-box\}/);
  assert.match(source, /@media\(max-height:640px\)\{\.hud-settings-head\{height:36px\}\.hud-guide-toc/);
});

test("说明页提供中英文切换便笺说明", () => {
  assert.equal(typeof zh.guideNoteSwitch, "string");
  assert.equal(typeof en.guideNoteSwitch, "string");
  assert.match(source, /"guideNoteSwitch",/);
});

test("悬浮按钮：图标颜色跟随按钮的语义色（内联 color 不能压过 data-tone）", () => {
  // 旧实现给 Icon 的 span 写了内联 color，导致按钮上的 color:var(--...success) 传不进 svg。
  assert.doesNotMatch(source, /color: props\.color \?\? "var\(--dsw-alias-label-primary\)"/);
  assert.match(source, /\.\.\.\(props\.color === undefined \? \{\} : \{ color: props\.color \}\)/);
  assert.match(source, /\.hud-icon\{color:var\(--dsw-alias-label-primary\)\}/);
  for (const tone of ["info", "success", "danger"]) {
    assert.match(source, new RegExp(`\\.hud-ic-btn\\[data-tone=${tone}\\] \\.hud-icon,`), `${tone} 的图标要继承按钮颜色`);
    assert.match(source, new RegExp(`\\.hud-git-file-action\\[data-tone=${tone}\\] \\.hud-icon\\{color:inherit\\}`));
  }
});
