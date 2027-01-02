// dsh-awesome-hud — 「计划清单」模块设置：点击计划清单时的默认展示位置（浮窗 / 侧栏）
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  PLAN_OPEN_DESTINATIONS,
  PLAN_OPEN_DESTINATION_DEFAULT,
  defaultPlansSettings,
  normalizePlansSettings,
  sanitizePlansPatch,
  plansSettingsOf,
  defaultSettings,
  normalizeSettings,
  isDefaultSettings,
} from "../lib/settings.js";
import { clientSource as source } from "./helpers/client-harness.mjs";

test("settings：plans.destination 只接受 float / sidebar，默认 float", () => {
  assert.deepEqual([...PLAN_OPEN_DESTINATIONS], ["float", "sidebar"]);
  assert.equal(PLAN_OPEN_DESTINATION_DEFAULT, "float");
  assert.deepEqual({ ...defaultPlansSettings() }, { destination: "float" });
  assert.deepEqual({ ...normalizePlansSettings(null) }, { destination: "float" });
  assert.deepEqual({ ...normalizePlansSettings({ destination: "sidebar" }) }, { destination: "sidebar" });
  assert.deepEqual({ ...normalizePlansSettings({ destination: "dialog" }) }, { destination: "float" }, "非法值回默认");
  assert.deepEqual({ ...plansSettingsOf({ plans: { destination: "sidebar" } }) }, { destination: "sidebar" });
});

test("settings：sanitizePlansPatch 拒绝非法值，接受合法的展示位置", () => {
  assert.deepEqual({ ...sanitizePlansPatch({ destination: "sidebar" }) }, { patch: { destination: "sidebar" }, changed: false });
  assert.deepEqual({ ...sanitizePlansPatch({ destination: "float" }) }, { patch: { destination: "float" }, changed: false });
  assert.equal(sanitizePlansPatch({ destination: "dialog" }), null);
  assert.equal(sanitizePlansPatch({ destination: 1 }), null);
  assert.equal(sanitizePlansPatch({ destination: "sidebar", extra: true }) !== null, true, "忽略未知字段");
  assert.equal(sanitizePlansPatch({}), null);
  assert.equal(sanitizePlansPatch(null), null);
});

test("settings：默认值与 isDefaultSettings 纳入 plans.destination", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(defaultSettings().plans)), { destination: "float" });
  assert.deepEqual(JSON.parse(JSON.stringify(normalizeSettings({ plans: { destination: "sidebar" } }).plans)), { destination: "sidebar" });
  assert.equal(isDefaultSettings(defaultSettings()), true);
  assert.equal(isDefaultSettings({ ...defaultSettings(), plans: { destination: "sidebar" } }), false);
  assert.equal(isDefaultSettings({ ...defaultSettings(), plans: { destination: "bogus" } }), true, "非法值回默认，仍算默认");
});

test("宿主 settings 接口：GET 返回 plans，POST 合并、持久化并回显", async () => {
  const hostSource = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");
  const start = hostSource.indexOf("const settingsHandler =");
  const end = hostSource.indexOf("\n\n\tctx.effect", start);
  const settings = await import("../lib/settings.js");
  const context = vm.createContext({
    normalizeSettings: settings.normalizeSettings,
    sanitizeModulesPatch: settings.sanitizeModulesPatch,
    sanitizeUsagePatch: settings.sanitizeUsagePatch,
    sanitizeOrderPatch: settings.sanitizeOrderPatch,
    sanitizeContextPatch: settings.sanitizeContextPatch,
    sanitizePanelPatch: settings.sanitizePanelPatch,
    sanitizeNotePatch: settings.sanitizeNotePatch,
    sanitizeGitPatch: settings.sanitizeGitPatch,
    sanitizePlansPatch: settings.sanitizePlansPatch,
    modulesOf: settings.modulesOf,
    usageDisplayOf: settings.usageDisplayOf,
    contextSettingsOf: settings.contextSettingsOf,
    moduleOrderOf: settings.moduleOrderOf,
    panelSettingsOf: settings.panelSettingsOf,
    noteSettingsOf: settings.noteSettingsOf,
    gitSettingsOf: settings.gitSettingsOf,
    plansSettingsOf: settings.plansSettingsOf,
    normalizePlansSettings: settings.normalizePlansSettings,
    normalizeModuleOrder: settings.normalizeModuleOrder,
    defaultModuleOrder: settings.defaultModuleOrder,
    sanitizePinnedPatch: settings.sanitizePinnedPatch,
    pinnedOf: settings.pinnedOf,
    normalizePinned: settings.normalizePinned,
    sanitizeCommitAiPatch: settings.sanitizeCommitAiPatch,
    normalizeCommitAiSettings: settings.normalizeCommitAiSettings,
    outputSettingsOf: settings.outputSettingsOf,
    sanitizeOutputPatch: settings.sanitizeOutputPatch,
    normalizeOutputSettings: settings.normalizeOutputSettings,
    pluginsSettingsOf: settings.pluginsSettingsOf,
    sanitizePluginsPatch: settings.sanitizePluginsPatch,
    normalizePluginsSettings: settings.normalizePluginsSettings,
    defaultPluginsSettings: settings.defaultPluginsSettings,
    defaultMcpSettings: settings.defaultMcpSettings,
    normalizeMcpSettings: settings.normalizeMcpSettings,
    sanitizeMcpPatch: settings.sanitizeMcpPatch,
    mcpSettingsOf: settings.mcpSettingsOf,
    ctx: { get: () => undefined },
  });
  vm.runInContext(`let settingsScope = null; let memoryModules = null; let memoryUsage = null; let memoryContext = null; let memoryOrder = null; let memoryPinned = null; let memoryPanel = null; let memoryNote = null; let memoryGit = null; let memoryPlans = null; let memoryOutputs = null; let memoryPlugins = null; let memoryMcp = null; let memoryCommitPrompt = null; let memoryCommitAi = null; let memoryHandoffPrompt = null; let memoryHandoffReadPrompt = null;\n${hostSource.slice(start, end)}\nthis.handler = settingsHandler;`, context);
  const initial = await context.handler(true, null);
  assert.deepEqual(JSON.parse(JSON.stringify(initial.plans)), { destination: "float" });
  const saved = await context.handler(false, { plans: { destination: "sidebar" } });
  assert.deepEqual(JSON.parse(JSON.stringify(saved.plans)), { destination: "sidebar" });
  const restored = await context.handler(true, null);
  assert.deepEqual(JSON.parse(JSON.stringify(restored.plans)), { destination: "sidebar" }, "进程内降级可读回");
  // 只改其它设置时保留 plans；改回浮窗可保存。
  const kept = await context.handler(false, { modules: { git: false } });
  assert.deepEqual(JSON.parse(JSON.stringify(kept.plans)), { destination: "sidebar" });
  const back = await context.handler(false, { plans: { destination: "float" } });
  assert.deepEqual(JSON.parse(JSON.stringify(back.plans)), { destination: "float" });
  await assert.rejects(context.handler(false, { plans: { destination: "dialog" } }), /缺少合法的设置内容/);
});

test("客户端接线：设置卡片位于 Git 卡片下方，文案双语齐全，默认值走设置快照", () => {
  // 计划清单卡片紧跟在 Git 卡片之后。
  const gitIndex = source.indexOf('t("settingsGitTitle")');
  const plansIndex = source.indexOf('t("settingsPlansTitle")');
  const noteIndex = source.indexOf('t("settingsNoteTitle")');
  assert.ok(gitIndex > 0 && plansIndex > gitIndex && noteIndex > plansIndex, "计划清单卡片应位于 Git 卡片下方、便笺卡片上方");
  assert.match(source, /const \[plansDraft, setPlansDraft\] = react\.useState\(\(\) => normalizePlansSettings\(props\.plans\)\);/);
  assert.match(source, /value: plansDraft\.destination,/);
  assert.match(source, /\{ value: "float", label: t\("settingsPlansOpenFloat"\) \},/);
  assert.match(source, /\{ value: "sidebar", label: t\("settingsPlansOpenSidebar"\) \},/);
  assert.match(source, /settingsPlansTitle: "「计划清单」模块设置",/);
  assert.match(source, /settingsPlansTitle: "Plan list module settings",/);
  assert.match(source, /settingsPlansOpenFloat: "浮窗展示",/);
  assert.match(source, /settingsPlansOpenSidebar: "侧栏展示",/);
  assert.match(source, /settingsPlansOpenFloat: "Floating panel",/);
  assert.match(source, /settingsPlansOpenSidebar: "Sidebar",/);
  // 计划清单模块点击时按设置选择浮窗或侧栏。
  assert.match(source, /destination: props\.destination === "sidebar" \? "sidebar" : "float", key: JSON\.stringify\(\[sessionId, item\.id\]\)/);
  // 旧宿主返回缺少 plans 段时也提示一次「重启后生效」。
  assert.match(source, /planDestinationChanged && nextPlans\.destination === "sidebar" && body\.plans\?\.destination !== "sidebar"/);
});
