// dsh-awesome-hud — v0.21.0：「git变更」模块设置（列表 / 文件树）
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  GIT_VIEWS, GIT_VIEW_DEFAULT, normalizeGitView, normalizeGitSettings, sanitizeGitPatch, gitSettingsOf,
  defaultSettings, normalizeSettings, isDefaultSettings,

  outputSettingsOf, sanitizeOutputPatch, normalizeOutputSettings,
  pluginsSettingsOf, sanitizePluginsPatch, normalizePluginsSettings, defaultPluginsSettings,
  defaultMcpSettings, normalizeMcpSettings, sanitizeMcpPatch, mcpSettingsOf,
} from "../lib/settings.js";
import { clientSource as source, hudClient } from "./helpers/client-harness.mjs";

test("settings：git.view 只接受 list / tree，默认 list", () => {
  assert.deepEqual([...GIT_VIEWS], ["list", "tree"]);
  assert.equal(GIT_VIEW_DEFAULT, "list");
  assert.equal(normalizeGitView("tree"), "tree");
  assert.equal(normalizeGitView("list"), "list");
  assert.equal(normalizeGitView("grid"), "list");
  assert.equal(normalizeGitView(undefined), "list");
  assert.deepEqual(JSON.parse(JSON.stringify(normalizeGitSettings(null))), { view: "list", showFiles: true, destination: "float", showLocalChanges: false });
  assert.deepEqual(JSON.parse(JSON.stringify(normalizeGitSettings({ view: "tree" }))), { view: "tree", showFiles: true, destination: "float", showLocalChanges: false });
  assert.deepEqual(JSON.parse(JSON.stringify(gitSettingsOf({ git: { view: "tree" } }))), { view: "tree", showFiles: true, destination: "float", showLocalChanges: false });
});

test("settings：sanitizeGitPatch 拒绝非法值，接受合法的查看方式与展示位置", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizeGitPatch({ view: "tree" }))), { patch: { view: "tree" }, changed: false });
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizeGitPatch({ view: "list" }))), { patch: { view: "list" }, changed: false });
  assert.equal(sanitizeGitPatch({ view: "grid" }), null);
  assert.equal(sanitizeGitPatch({ view: 1 }), null);
  assert.deepEqual(sanitizeGitPatch({ showFiles: false, extra: true }), { patch: { showFiles: false }, changed: false });
  assert.equal(sanitizeGitPatch({ view: "tree", showFiles: "false" }), null);
  assert.deepEqual(sanitizeGitPatch({ destination: "sidebar" }), { patch: { destination: "sidebar" }, changed: false });
  assert.equal(sanitizeGitPatch({ destination: "dialog" }), null);
  assert.equal(sanitizeGitPatch({}), null);
  assert.equal(sanitizeGitPatch(null), null);
});

test("settings：默认值与 isDefaultSettings 纳入 git.view", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(defaultSettings().git)), { view: "list", showFiles: true, destination: "float", showLocalChanges: false });
  assert.deepEqual(JSON.parse(JSON.stringify(normalizeSettings({ git: { view: "tree" } }).git)), { view: "tree", showFiles: true, destination: "float", showLocalChanges: false });
  assert.equal(isDefaultSettings(defaultSettings()), true);
  assert.equal(isDefaultSettings({ git: { showFiles: false } }), false);
  assert.equal(isDefaultSettings({ ...defaultSettings(), git: { view: "tree" } }), false);
  assert.equal(isDefaultSettings({ ...defaultSettings(), git: { view: "bogus" } }), true, "非法值回默认，仍算默认");
});

test("宿主 settings 接口：GET 返回 git，POST 合并并回显", async () => {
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
    defaultMcpSettings: settings.defaultMcpSettings, normalizeMcpSettings: settings.normalizeMcpSettings, sanitizeMcpPatch: settings.sanitizeMcpPatch, mcpSettingsOf: settings.mcpSettingsOf,
    normalizePluginsSettings: settings.normalizePluginsSettings,
    defaultPluginsSettings: settings.defaultPluginsSettings,
    ctx: { get: () => undefined },
  });
  vm.runInContext(`let settingsScope = null; let memoryModules = null; let memoryUsage = null; let memoryContext = null; let memoryOrder = null; let memoryPinned = null; let memoryPanel = null; let memoryNote = null; let memoryGit = null; let memoryPlans = null; let memoryOutputs = null; let memoryPlugins = null; let memoryMcp = null; let memoryCommitPrompt = null; let memoryCommitAi = null; let memoryHandoffPrompt = null; let memoryHandoffReadPrompt = null;\n${hostSource.slice(start, end)}\nthis.handler = settingsHandler;`, context);
  const initial = await context.handler(true, null);
  assert.deepEqual(JSON.parse(JSON.stringify(initial.git)), { view: "list", showFiles: true, destination: "float", showLocalChanges: false });
  const saved = await context.handler(false, { git: { view: "tree" } });
  assert.deepEqual(JSON.parse(JSON.stringify(saved.git)), { view: "tree", showFiles: true, destination: "float", showLocalChanges: false });
  const restored = await context.handler(true, null);
  assert.deepEqual(JSON.parse(JSON.stringify(restored.git)), { view: "tree", showFiles: true, destination: "float", showLocalChanges: false }, "进程内降级可读回");
  const hidden = await context.handler(false, { git: { showFiles: false } });
  assert.deepEqual(JSON.parse(JSON.stringify(hidden.git)), { view: "tree", showFiles: false, destination: "float", showLocalChanges: false });
  assert.deepEqual(JSON.parse(JSON.stringify((await context.handler(true, null)).git)), { view: "tree", showFiles: false, destination: "float", showLocalChanges: false });
  const docked = await context.handler(false, { git: { destination: "sidebar" } });
  assert.deepEqual(JSON.parse(JSON.stringify(docked.git)), { view: "tree", showFiles: false, destination: "sidebar", showLocalChanges: false });
  assert.deepEqual(JSON.parse(JSON.stringify((await context.handler(true, null)).git)), { view: "tree", showFiles: false, destination: "sidebar", showLocalChanges: false });
  const changedView = await context.handler(false, { git: { view: "list" } });
  assert.deepEqual(JSON.parse(JSON.stringify(changedView.git)), { view: "list", showFiles: false, destination: "sidebar", showLocalChanges: false });
  const inline = await context.handler(false, { git: { showFiles: true } });
  assert.deepEqual(JSON.parse(JSON.stringify(inline.git)), { view: "list", showFiles: true, destination: "float", showLocalChanges: false });
  await assert.rejects(context.handler(false, { git: { view: "grid" } }), /缺少合法的设置内容/);
});

test("客户端接线：设置卡片、草稿、恢复默认、渲染器与旧宿主提示", () => {
  assert.match(source, /function defaultGitSettings\(\) \{\n\t+return \{ view: GIT_VIEW_DEFAULT, showFiles: true, destination: "float", showLocalChanges: false \};/);
  assert.match(source, /function normalizeGitSettings\(raw\) \{/);
  assert.match(source, /const \[gitDraft, setGitDraft\] = react\.useState\(\(\) => normalizeGitSettings\(/);
  assert.match(source, /className: "hud-settings-section-title" \}, t\("settingsGitTitle"\)\)/);
  assert.match(source, /id: "hud-settings-git-view"/);
  assert.match(source, /label: t\("settingsGitView"\)/);
  assert.match(source, /setGitDraft\(defaultGitSettings\(\)\);/);
  assert.match(source, /gitView: gitSettings\?\.view === "tree" \? "tree" : "list"/);
  assert.match(source, /body\.git\?\.view === undefined/);
  const { zh, en } = hudClient().dictionaries[0];
  assert.equal(zh.settingsGitDisplayFloat, "浮窗展示");
  assert.equal(zh.settingsGitDisplaySidebar, "侧栏展示");
  assert.equal(zh.gitFilesOpenPanel, "查看变更文件");
  assert.match(zh.settingsGitDisplayHint, /Git 模块.*浮窗或侧栏.*查看变更文件/);
  assert.match(en.settingsGitDisplayHint, /Git module.*View changed files/);
  for (const key of ["settingsGitTitle", "settingsGitDisplay", "settingsGitDisplayInline", "settingsGitDisplayFloat", "settingsGitDisplaySidebar", "gitFilesOpenPanel", "gitFilesPanelTitle", "gitFilesEmpty", "settingsGitView", "settingsGitViewHint", "settingsGitViewList", "settingsGitViewTree"]) {
    assert.equal(typeof zh[key], "string", `${key} 需要中文`);
    assert.equal(typeof en[key], "string", `${key} 需要英文`);
  }
});

test("宿主 settings 作用域读取 git（刷新/重挂后不回退 list）", () => {
  const hostSource = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");
  const start = hostSource.indexOf("let settingsScope = null;");
  const end = hostSource.indexOf("\n\n\tctx.effect(() => ctx.webServer.register", start);
  const context = vm.createContext({
    ctx: {
      get: (name) => (name === "settings" ? {
        describe: () => [{ ns: "awesome-hud", revision: 1 }],
        writable: true,
        update: async () => {},
      } : undefined),
      fiber: { entry: { options: { id: "awesome-hud" } } },
    },
    config: {
      modules: { get: () => ({}) },
      usage: { get: () => ({}) },
      context: { get: () => ({}) },
      order: { get: () => [] },
      panel: { get: () => ({}) },
      note: { get: () => ({}) },
      git: { get: () => ({ view: "tree", showFiles: false }) },
      commitPrompt: { get: () => "" },
    },
  });
  vm.runInContext(`${hostSource.slice(start, end)}\nthis.scope = settingsScope;`, context);
  assert.deepEqual(JSON.parse(JSON.stringify(context.scope.get().git)), { view: "tree", showFiles: false }, "settingsScope.get 必须透出 git，否则每次重新 GET 都回默认 list");
  assert.match(hostSource, /git: config\.git\?\.get\?\.\(\) \?\? \{\}/);
});

test("settings：git.showLocalChanges 默认隐藏，只接受布尔值", () => {
  assert.equal(normalizeGitSettings(null).showLocalChanges, false);
  assert.equal(normalizeGitSettings({ showLocalChanges: true }).showLocalChanges, true);
  assert.equal(normalizeGitSettings({ showLocalChanges: "yes" }).showLocalChanges, false, "非法值回默认隐藏");
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizeGitPatch({ showLocalChanges: true }))), { patch: { showLocalChanges: true }, changed: false });
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizeGitPatch({ showLocalChanges: false }))), { patch: { showLocalChanges: false }, changed: false });
  assert.equal(sanitizeGitPatch({ showLocalChanges: "yes" }), null);
  assert.equal(isDefaultSettings(defaultSettings()), true);
  assert.equal(isDefaultSettings({ ...defaultSettings(), git: { showLocalChanges: true } }), false, "开启后不再算默认");
});

test("宿主 settings 接口：git.showLocalChanges 合并、保留并回显", async () => {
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
  assert.equal(initial.git.showLocalChanges, false, "默认隐藏");
  const shown = await context.handler(false, { git: { showLocalChanges: true } });
  assert.equal(shown.git.showLocalChanges, true);
  assert.equal(shown.git.view, "list");
  // 调整其它 Git 字段时保留 showLocalChanges。
  const changed = await context.handler(false, { git: { view: "tree", destination: "sidebar", showFiles: false } });
  assert.equal(changed.git.showLocalChanges, true);
  assert.equal(JSON.parse(JSON.stringify((await context.handler(true, null)).git)).showLocalChanges, true, "进程内降级可读回");
  const hidden = await context.handler(false, { git: { showLocalChanges: false } });
  assert.equal(hidden.git.showLocalChanges, false);
  await assert.rejects(context.handler(false, { git: { showLocalChanges: "yes" } }), /缺少合法的设置内容/);
});

test("客户端接线：「本地变更」显隐跟随 git.showLocalChanges，未启用官方插件时禁用", () => {
  const { zh, en } = hudClient().dictionaries[0];
  assert.match(source, /showLocalChanges: gitSettings\?\.showLocalChanges === true,/);
  assert.match(source, /isRepo && props\.localChangesSessionId && props\.showLocalChanges === true \? react\.createElement\(OfficialLocalChanges/);
  assert.match(source, /localChangesAvailable: officialLocalChangesAvailable\(ctx\.get\?\.\("slots"\) \?\? ctx\.slots\),/);
  assert.match(source, /gitShowLocalChangesChanged && typeof body\.git\?\.showLocalChanges !== "boolean"/);
  for (const key of ["settingsGitLocalChanges", "settingsGitLocalChangesHint", "settingsGitLocalChangesUnavailable"]) {
    assert.equal(typeof zh[key], "string", `${key} 需要中文`);
    assert.equal(typeof en[key], "string", `${key} 需要英文`);
  }
});
