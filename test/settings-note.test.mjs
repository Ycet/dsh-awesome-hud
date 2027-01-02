// dsh-awesome-hud — v0.20.0「便笺」模块设置（条数上限）回归
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import {
  NOTE_COUNT_MIN, NOTE_COUNT_MAX, NOTE_COUNT_DEFAULT, NOTE_POPUP_EDIT_DEFAULT, NOTE_SETTING_KEYS,
  normalizeNoteMaxCount, normalizeNoteSettings, sanitizeNotePatch, noteSettingsOf,
  defaultSettings, normalizeSettings, isDefaultSettings,

  outputSettingsOf, sanitizeOutputPatch, normalizeOutputSettings,
  pluginsSettingsOf, sanitizePluginsPatch, normalizePluginsSettings, defaultPluginsSettings,
  defaultMcpSettings, normalizeMcpSettings, sanitizeMcpPatch, mcpSettingsOf,
  sanitizeCommitAiPatch, normalizeCommitAiSettings, defaultCommitAiSettings,
} from "../lib/settings.js";
import { Config } from "../lib/index.js";
import { clientSource as source, extractConst } from "./helpers/client-harness.mjs";

test("设置模型：便笺上限默认 5，编辑器默认使用浮窗，旧字段仍可读取", () => {
  assert.deepEqual([...NOTE_SETTING_KEYS], ["maxCount", "popupEdit", "composerButton", "destination"]);
  assert.equal(NOTE_COUNT_DEFAULT, 5);
  assert.equal(NOTE_POPUP_EDIT_DEFAULT, false);
  assert.deepEqual(JSON.parse(JSON.stringify(defaultSettings().note)), { maxCount: 5, popupEdit: false, composerButton: true, destination: "float" });
  assert.equal(normalizeNoteMaxCount(3), 5);
  assert.equal(normalizeNoteMaxCount(21), 20);
  assert.equal(normalizeNoteMaxCount("7"), 7);
  assert.equal(normalizeNoteMaxCount(undefined), 5);
  assert.deepEqual(JSON.parse(JSON.stringify(normalizeNoteSettings(null))), { maxCount: 5, popupEdit: false, composerButton: true, destination: "float" });
  assert.deepEqual(JSON.parse(JSON.stringify(normalizeNoteSettings({ maxCount: 99 }))), { maxCount: 20, popupEdit: false, composerButton: true, destination: "float" });
  assert.deepEqual(JSON.parse(JSON.stringify(normalizeNoteSettings({ maxCount: 7, popupEdit: true }))), { maxCount: 7, popupEdit: true, composerButton: true, destination: "float" });
  // 非布尔一律回 false（坏数据不会打开弹窗）。
  assert.equal(normalizeNoteSettings({ popupEdit: 1 }).popupEdit, false);
  assert.equal(normalizeNoteSettings({ popupEdit: "true" }).popupEdit, false);
  assert.equal(normalizeNoteSettings({ composerButton: "false" }).composerButton, true);
  assert.deepEqual(JSON.parse(JSON.stringify(normalizeSettings({ note: { maxCount: 12, popupEdit: true } }).note)), { maxCount: 12, popupEdit: true, composerButton: true, destination: "float" });
  assert.equal(noteSettingsOf({ note: { maxCount: 8, popupEdit: true } }).popupEdit, true);
  assert.equal(isDefaultSettings(defaultSettings()), true);
  assert.equal(isDefaultSettings({ ...defaultSettings(), note: { destination: "sidebar" } }), false);
  assert.equal(normalizeNoteSettings({ popupEdit: true }).destination, "float");
  assert.equal(normalizeNoteSettings({ destination: "inline" }).destination, "float");
  assert.equal(isDefaultSettings({ ...defaultSettings(), note: { maxCount: 9, popupEdit: false } }), false);
  assert.equal(isDefaultSettings({ ...defaultSettings(), note: { maxCount: 5, popupEdit: true } }), false);
  assert.equal(isDefaultSettings({ ...defaultSettings(), note: { composerButton: false } }), false);
});

test("宿主 schema：便笺设置默认值与白名单校验", () => {
  assert.equal(Config.dict.note.dict.maxCount.meta.default, 5);
  assert.equal(Config.dict.note.dict.popupEdit.meta.default, false);
  assert.equal(Config.dict.note.dict.composerButton.meta.default, true);
  assert.equal(Config.dict.note.dict.destination.meta.default, "float");
  assert.deepEqual(sanitizeNotePatch({ destination: "sidebar" }), { patch: { destination: "sidebar" }, changed: false });
  assert.deepEqual(sanitizeNotePatch({ destination: "float" }), { patch: { destination: "float" }, changed: false });
  assert.equal(sanitizeNotePatch({ maxCount: 8, destination: "inline" }), null);
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizeNotePatch({ maxCount: 8 }))), { patch: { maxCount: 8 }, changed: false });
  // v0.21.0：popupEdit 可单独下发。
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizeNotePatch({ popupEdit: true }))), { patch: { popupEdit: true }, changed: false });
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizeNotePatch({ maxCount: 6, popupEdit: false }))), { patch: { maxCount: 6, popupEdit: false }, changed: false });
  assert.equal(sanitizeNotePatch({ maxCount: 4 }), null);
  assert.equal(sanitizeNotePatch({ maxCount: 21 }), null);
  assert.equal(sanitizeNotePatch({ maxCount: 7.5 }), null);
  assert.equal(sanitizeNotePatch({ maxCount: "8" }), null);
  assert.equal(sanitizeNotePatch({ popupEdit: 1 }), null);
  assert.equal(sanitizeNotePatch({ popupEdit: "true" }), null);
  assert.deepEqual(sanitizeNotePatch({ composerButton: false }), { patch: { composerButton: false }, changed: false });
  assert.equal(sanitizeNotePatch({ composerButton: "false" }), null);
  // 同时提供合法与非法字段时整包拒绝（不做半截写入）。
  assert.equal(sanitizeNotePatch({ maxCount: 8, popupEdit: "yes" }), null);
  assert.equal(sanitizeNotePatch({}), null);
  assert.equal(sanitizeNotePatch(null), null);
});

test("宿主设置接口：GET 返回 note，POST 合并 note 并回显", async () => {
  const hostSource = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");
  const start = hostSource.indexOf("const settingsHandler =");
  const end = hostSource.indexOf("\n\n\tctx.effect", start);
  const {
    normalizeSettings, sanitizeModulesPatch, sanitizeUsagePatch, sanitizeOrderPatch, sanitizeContextPatch, sanitizePanelPatch, sanitizeNotePatch, sanitizeGitPatch, sanitizePlansPatch,
    modulesOf, usageDisplayOf, contextSettingsOf, moduleOrderOf, panelSettingsOf, noteSettingsOf, gitSettingsOf, plansSettingsOf, normalizePlansSettings, normalizeModuleOrder, defaultModuleOrder, sanitizePinnedPatch, pinnedOf, normalizePinned,
    sanitizeCommitAiPatch, normalizeCommitAiSettings, defaultCommitAiSettings,
  } = await import("../lib/settings.js");
  const context = vm.createContext({
    normalizeSettings, sanitizeModulesPatch, sanitizeUsagePatch, sanitizeOrderPatch, sanitizeContextPatch, sanitizePanelPatch, sanitizeNotePatch, sanitizeGitPatch, sanitizePlansPatch,
    modulesOf, usageDisplayOf, contextSettingsOf, moduleOrderOf, panelSettingsOf, noteSettingsOf, gitSettingsOf, plansSettingsOf, normalizePlansSettings, normalizeModuleOrder, defaultModuleOrder,
    sanitizePinnedPatch, pinnedOf, normalizePinned,
    sanitizeCommitAiPatch, normalizeCommitAiSettings, defaultCommitAiSettings,
    outputSettingsOf, sanitizeOutputPatch, normalizeOutputSettings,
    pluginsSettingsOf, sanitizePluginsPatch, normalizePluginsSettings, defaultPluginsSettings,
    defaultMcpSettings, normalizeMcpSettings, sanitizeMcpPatch, mcpSettingsOf,
    ctx: { get: () => undefined },
  });
  vm.runInContext(`let settingsScope = null; let memoryModules = null; let memoryUsage = null; let memoryContext = null; let memoryOrder = null; let memoryPinned = null; let memoryPanel = null; let memoryNote = null; let memoryGit = null; let memoryPlans = null; let memoryOutputs = null; let memoryPlugins = null; let memoryMcp = null; let memoryCommitPrompt = null; let memoryCommitAi = null; let memoryHandoffPrompt = null; let memoryHandoffReadPrompt = null;\n${hostSource.slice(start, end)}\nthis.handler = settingsHandler;`, context);
  const initial = await context.handler(true, null);
  assert.deepEqual(JSON.parse(JSON.stringify(initial.note)), { maxCount: NOTE_COUNT_DEFAULT, popupEdit: false, composerButton: true, destination: "float" });
  const saved = await context.handler(false, { note: { maxCount: 9, popupEdit: true } });
  assert.deepEqual(JSON.parse(JSON.stringify(saved.note)), { maxCount: 9, popupEdit: true, composerButton: true, destination: "float" }, "POST 保存并回显");
  await context.handler(false, { note: { composerButton: false, destination: "sidebar" } });
  const restored = await context.handler(true, null);
  assert.deepEqual(JSON.parse(JSON.stringify(restored.note)), { maxCount: 9, popupEdit: true, composerButton: false, destination: "sidebar" }, "进程内降级可读回");
  // 单独切回浮窗，保留条数上限、输入框按钮和旧设置。
  const toggled = await context.handler(false, { note: { destination: "float" } });
  assert.deepEqual(JSON.parse(JSON.stringify(toggled.note)), { maxCount: 9, popupEdit: true, composerButton: false, destination: "float" });
  await assert.rejects(context.handler(false, { note: { maxCount: 3 } }), /缺少合法的设置内容/, "非法上限整体拒绝");
  await assert.rejects(context.handler(false, { note: { popupEdit: "yes" } }), /缺少合法的设置内容/, "非法开关整体拒绝");
});

test("客户端接线：设置卡片、数字步进器、确认前校验与恢复默认", () => {
  assert.match(source, /function HudNumberStepper\(props\) \{/);
  assert.match(source, /className: "hud-number-stepper"/);
  assert.match(source, /className: "hud-number-input",\n\t+\s*type: "number",/);
  assert.match(source, /const \[noteDraft, setNoteDraft\] = react\.useState\(\(\) => normalizeNoteSettings\(props\.note\)\);/);
  assert.match(source, /className: "hud-settings-section hud-settings-section-card" \},\n\t+react\.createElement\("div", \{ className: "hud-settings-section-title" \}, t\("settingsNoteTitle"\)\)/);
  assert.match(source, /value: noteDraft\.maxCount,/);
  assert.match(source, /min: NOTE_COUNT_MIN,/);
  assert.match(source, /max: NOTE_COUNT_MAX,/);
  assert.doesNotMatch(source, /settingsNotePopup|noteDraft\.popupEdit/);
  assert.match(source, /disabled: !edited,\n\t+onClick: confirmSettings,/);
  assert.match(source, /t\("settingsConfirm"\)/);
  // v0.21.0：恢复默认改为三项菜单；右栏范围包含便笺设置。
  assert.match(source, /const resetFeatureSettings = \(\) => \{/);
  const resetStart = source.indexOf("const resetFeatureSettings = () => {");
  assert.match(source.slice(resetStart, resetStart + 600), /setNoteDraft\(defaultNoteSettings\(\)\);/);
  assert.match(source, /const resetAllSettings = \(\) => \{/);
  // 面板设置菜单把草稿一并提交给 updateSettings。
  assert.match(source, /props\.onSettingsChange\(draft, usageDraft, orderDraft, contextDraft, panelDraft, noteDraft, gitDraft, pinnedDraft, outputsDraft, plansDraft, commitAiDraft\);/);
  // 说明页与 README 用同一套 5–20 文案依据。
  // v0.21.2：说明页改为「名称：说明」一行一条，仍要写清范围与超限表现。
  // v0.21.2：说明页只讲用户能看到的功能与设置，超限现状这类边界不再写进说明页。
  assert.match(source, /guideNoteLimit: "条数上限：可在设置中调整为 5 到 20 条，默认 5 条。达到上限时标题旁的数字会标黄。"/);
  // v0.20.1：保存时不再因工作区超限而拒绝（只保留新建时的上限检查）。
  const confirmStart = source.indexOf("const confirmSettings = () => {");
  const confirmBody = source.slice(confirmStart, source.indexOf("};", confirmStart));
  assert.doesNotMatch(confirmBody, /noteCountViolations|noteCapRejected/, "保存不再做超限校验");
  assert.match(source, /if \(current\.notes\.length >= maxCount\)/);
  assert.match(source, /settingsNoteMaxHint: "5–20，默认 5"/);
  assert.match(source, /settingsNoteMaxHint: "5–20, default 5"/);
});
