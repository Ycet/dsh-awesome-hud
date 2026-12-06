// dsh-awesome-hud — v0.22.0：便笺编辑视图的两处交互
//  1) 「清空」不再是同一个按钮反复变文案，而是点一次分裂成「取消」+「确认删除」。
//  2) 标题右侧新增 ‹ / ›，按便笺列表当前顺序循环切换上一条 / 下一条。
import assert from "node:assert/strict";
import test from "node:test";
import { clientSource as source, hudClient } from "./helpers/client-harness.mjs";

const dictionaries = hudClient().dictionaries;
const zh = dictionaries[0].zh;
const en = dictionaries[0].en;

test("清空按钮：确认态渲染「取消 + 确认删除」两个按钮", () => {
  const actions = source.indexOf('className: "hud-note-buttons"');
  assert.ok(actions > 0);
  const group = source.indexOf('className: "hud-note-clear-group"', actions);
  const cancel = source.indexOf('className: "hud-btn-small hud-note-clear-cancel"', group);
  const confirm = source.indexOf('className: "hud-btn-small hud-note-clear-confirm"', group);
  const plain = source.indexOf('className: "hud-btn-small hud-note-clear"', actions);
  assert.ok(group > actions, "确认态用一个容器包住两个按钮");
  assert.ok(cancel > group && confirm > cancel, "顺序是 取消 → 确认删除");
  assert.ok(plain > confirm, "非确认态仍是单个「清空」按钮");
  assert.match(source, /"aria-label": t\("noteClearCancel"\)/);
  assert.match(source, /"aria-label": t\("noteClearConfirm"\)/);
  assert.equal(zh.noteClearCancel, "取消");
  assert.equal(zh.noteClearConfirm, "确认删除", "确认键要点明是删除");
  assert.equal(en.noteClearCancel, "Cancel");
  assert.equal(en.noteClearConfirm, "Confirm delete");
});

test("清空按钮：确认键用错误色，取消键与普通按钮一致", () => {
  assert.match(source, /\.hud-note-clear-confirm\{border-color:var\(--dsw-alias-state-error-primary\);color:var\(--dsw-alias-state-error-primary\)\}/);
  assert.match(source, /\.hud-note-buttons\[data-stacked\] \.hud-note-clear-confirm,\.hud-note-buttons\[data-stacked\] \.hud-note-clear-cancel\{flex:1 1 0;min-width:0;justify-content:center\}/);
  // 两个按钮要占满原来「清空」那一整行，导入 / 发送留在下一行（不能挤成一行）。
  assert.match(source, /\.hud-note-buttons\[data-stacked\] \.hud-note-clear-group\{order:-1;flex:1 0 100%\}/);
  assert.match(source, /\.hud-note-buttons\[data-stacked\] \.hud-note-clear-group>\.hud-btn-small\{flex:1 1 0;min-width:0\}/);
  // 计时器与外部点击取消仍然生效（与旧版一致的兜底）。
  assert.match(source, /const NOTE_CLEAR_CONFIRM_MS = 2000;/);
  assert.match(source, /const cancelClearConfirmation = react\.useCallback\(\(\) => \{/);
});

test("便笺切换：标题右侧两个按钮，禁用条件与文案齐备", () => {
  // 切换按钮已抽成共用 helper，紧跟标题输入框使用（内联视图与弹窗同源）。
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

test("便笺切换：弹窗编辑同样有上一条 / 下一条，清空分裂两键共用", () => {
  const popup = source.indexOf("const renderPopupEditor = ");
  assert.ok(popup > 0, "找不到弹窗编辑渲染");
  const body = source.slice(popup, popup + 700);
  // v0.22.0：弹窗标题行与内联编辑一致，都是「标题 + 切换按钮」。
  assert.match(body, /className: "hud-note-editor-head"/);
  assert.match(body, /renderNoteTitleInput\(note\),\s*renderNoteSwitch\(\)/, "弹窗标题行要有切换按钮");
  assert.match(body, /renderNoteButtons\(note\)/, "弹窗复用同一套动作按钮（含清空分裂）");

  // 内联编辑视图与弹窗都走同一个 renderNoteSwitch / renderNoteButtons，避免两处逻辑漂移。
  const helper = source.indexOf("const renderNoteSwitch = () =>");
  assert.ok(helper > 0, "切换按钮应抽成共用 helper");
  const inline = source.indexOf("const renderEditor = ");
  assert.match(source.slice(inline, inline + 900), /renderNoteTitleInput\(note\),\s*renderNoteSwitch\(\)/);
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
  assert.match(source, /\.hud-settings-head\{padding:0 14px;height:58px;align-items:stretch\}/);
  assert.match(source, /@media\(max-height:640px\)\{\.hud-settings-head\{height:50px\}\.hud-guide-toc/);
});

test("说明页与更新日志补上本轮三项改动的文案", () => {
  for (const key of ["guideNoteSwitch", "changelog0220NoteSwitch", "changelog0220NoteClearSplit"]) {
    assert.equal(typeof zh[key], "string", `${key} 需要中文文案`);
    assert.equal(typeof en[key], "string", `${key} 需要英文文案`);
  }
  assert.match(source, /"guideNoteSwitch",/);
  assert.match(source, /"changelog0220NoteSwitch", "changelog0220NoteClearSplit"/);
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
