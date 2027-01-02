import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { clientSettingRules } from "./helpers/client-harness.mjs";
import {
  normalizeSettings,
  sanitizeModulesPatch,
  sanitizeUsagePatch,
  sanitizeOrderPatch,
  sanitizeContextPatch,
  sanitizePanelPatch,
  modulesOf,
  usageDisplayOf,
  contextSettingsOf,
  moduleOrderOf,
  panelSettingsOf,
  sanitizeNotePatch,
  sanitizeGitPatch,
  normalizeNoteSettings,
  noteSettingsOf,
  normalizeGitSettings,
  gitSettingsOf,
  defaultPlansSettings,
  normalizePlansSettings,
  sanitizePlansPatch,
  plansSettingsOf,
  NOTE_COUNT_DEFAULT,
  normalizeModuleOrder,
  defaultModuleOrder,
  isDefaultSettings,
  DEFAULT_MODULE_ORDER,
  defaultContextSettings,
  normalizeContextSettings,
  defaultPanelSettings,
  normalizePanelSettings,
  defaultUsageDisplay,
  sanitizePinnedPatch,
  pinnedOf,
  normalizePinned,
  sanitizeCommitAiPatch,
  normalizeCommitAiSettings,
  defaultCommitAiSettings,
  outputSettingsOf,
  sanitizeOutputPatch,
  OUTPUT_COUNT_DEFAULT,
  DEFAULT_OUTPUT_EXTENSIONS,
  defaultOutputSettings,
  normalizeOutputMaxCount,
  normalizeOutputExtension,
  normalizeOutputExtensions,
  normalizeOutputSettings,
  defaultPluginsSettings,
  defaultMcpSettings,
  normalizeMcpSettings,
  sanitizeMcpPatch,
  mcpSettingsOf,
  normalizePluginsSettings,
  pluginsSettingsOf,
  sanitizePluginsPatch,
  PLUGINS_PAGE_SIZE_MIN,
  PLUGINS_PAGE_SIZE_MAX,
  PLUGINS_PAGE_SIZE_DEFAULT,
  MCP_PAGE_SIZE_MIN,
  MCP_PAGE_SIZE_MAX,
  MCP_PAGE_SIZE_DEFAULT,
  normalizePluginsPageSize,
  normalizeMcpPageSize,
} from "../lib/settings.js";

const source = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");

function loadUseHudModules(options = {}) {
  const states = [];
  const refs = [];
  let stateCursor = 0;
  let refCursor = 0;
  const calls = [];
  const initial = options.initial ?? {
    modules: { context: true, git: true },
    usage: defaultUsageDisplay(),
    context: defaultContextSettings(),
    panel: defaultPanelSettings(),
  };
  let resolveInitial;
  const initialPromise = options.deferInitial
    ? new Promise(resolve => { resolveInitial = resolve; })
    : Promise.resolve(initial);
  const react = {
    useState(value) {
      const index = stateCursor++;
      if (!(index in states)) states[index] = typeof value === "function" ? value() : value;
      return [states[index], next => { states[index] = typeof next === "function" ? next(states[index]) : next; }];
    },
    useRef(value) {
      const index = refCursor++;
      if (!(index in refs)) refs[index] = { current: value };
      return refs[index];
    },
    useEffect(effect) { effect(); },
    useCallback(fn) { return fn; },
  };
  const context = vm.createContext({
    ...clientSettingRules('normalizePinned', 'pinnedOfSettings', 'normalizeCommitAiSettings', 'defaultCommitAiSettings'),
    react,
    // v0.18.2：hook 每次挂载都会重新 GET；首帧种子来自模块级「最近一次成功快照」。
    getSettings: () => initialPromise,
    lastSettingsBody: null,
    rememberSettingsBody: () => {},
    lastUsageDisplay: null,
    acceptUsageDisplay: raw => (raw ?? null),
    call: async (method, payload) => { calls.push({ method, payload }); return { ok: true, ...payload }; },
    defaultModules: () => ({ context: true, git: true }),
    defaultUsageDisplay,
    defaultContextSettings,
    normalizeContextSettings,
    defaultModuleOrder,
    normalizeModuleOrder,
    // v0.18.2：hook 还会读面板设置的模块级缓存 / 对账入口。
    PANEL_SIDES: ["left", "right"],
    panelPrefs: defaultPanelSettings(),
    defaultPanelSettings,
    normalizePanelSettings,
    // v0.20.0：便笺条数上限
    NOTE_COUNT_MIN: 5,
    NOTE_COUNT_MAX: 20,
    NOTE_COUNT_DEFAULT,
    defaultNoteSettings: () => normalizeNoteSettings(),
    normalizeNoteMaxCount: (value) => {
      const number = Number(value);
      return Number.isFinite(number) ? Math.min(20, Math.max(5, Math.round(number))) : NOTE_COUNT_DEFAULT;
    },
    normalizeNoteSettings,
    defaultGitSettings: () => ({ view: 'list', showFiles: true, destination: 'float', showLocalChanges: false }),
    normalizeGitSettings,
    defaultPlansSettings,
    normalizePlansSettings,
    GIT_VIEW_DEFAULT: 'list',
    OUTPUT_COUNT_MIN: 5,
    OUTPUT_COUNT_MAX: 20,
    OUTPUT_COUNT_DEFAULT: 10,
    OUTPUT_EXT_MAX_TAGS: 40,
    OUTPUT_EXT_MAX_LENGTH: 10,
    DEFAULT_OUTPUT_EXTENSIONS,
    defaultOutputSettings,
    normalizeOutputMaxCount,
    normalizeOutputExtension,
    normalizeOutputExtensions,
    normalizeOutputSettings,
    defaultPluginsSettings,
    normalizePluginsSettings,
    defaultMcpSettings,
    normalizeMcpSettings,
    PLUGINS_PAGE_SIZE_MIN,
    PLUGINS_PAGE_SIZE_MAX,
    PLUGINS_PAGE_SIZE_DEFAULT,
    MCP_PAGE_SIZE_MIN,
    MCP_PAGE_SIZE_MAX,
    MCP_PAGE_SIZE_DEFAULT,
    normalizePluginsPageSize,
    normalizeMcpPageSize,
    sameMcpSettings: (value) => (value === null || value === undefined || typeof value !== 'object' ? true : value.paged !== true && normalizeMcpPageSize(value.pageSize) === MCP_PAGE_SIZE_DEFAULT),
    samePluginsSettings: value => (value === null || typeof value !== 'object' ? true : value.paged !== true && normalizePluginsPageSize(value.pageSize) === PLUGINS_PAGE_SIZE_DEFAULT),
    ensurePanelPrefs: () => Promise.resolve(defaultPanelSettings()),
    applyPanelPrefs: () => {},
    MODULE_KEYS: ["context", "git", "subagents", "tasks", "mcp", "balance", "plans", "note", "todo", "plugins"],
    toast() {}, interpolate: value => value, t: value => value,
  });
  const start = source.indexOf("function useHudModules(");
  const end = source.indexOf("// —— 会话模块", start);
  // v0.21.2：置顶键的收敛/迁移与 hook 同域执行（真实源码，不在测试里重复实现）。
  vm.runInContext(
    `${source.slice(start, end)}; this.hook = useHudModules;`,
    context,
  );
  const result = context.hook();
  return { result, states, calls, resolveInitial };
}

test("一次确认只发送一个同时包含模块与用量的设置请求", async () => {
  const harness = loadUseHudModules();
  await new Promise(resolve => setImmediate(resolve));
  const saveSettings = harness.result[2];
  saveSettings({ git: false }, { codex: false });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(JSON.parse(JSON.stringify(harness.calls)), [{
    method: "settings",
    payload: {
      modules: { context: true, git: false },
      usage: { ...defaultUsageDisplay(), codex: false },
      context: defaultContextSettings(),
      // v0.16.0：确认时同时下发模块顺序（未改动即为默认顺序）
      order: defaultModuleOrder(),
      // v0.18.2：面板设置随同一次请求落盘；v0.20.0 追加便笺上限
      panel: defaultPanelSettings(),
      note: { maxCount: NOTE_COUNT_DEFAULT, popupEdit: false, composerButton: true, destination: "float" },
      git: { view: "list", showFiles: true, destination: "float", showLocalChanges: false },
      // 「计划清单」打开方式随同一次请求落盘（默认浮窗）。
      plans: defaultPlansSettings(),
      // v0.21.2：置顶模块键随同一次请求落盘（空字符串 = 未置顶）。
      pinned: "",
      // v0.22.0：「产物」上限与监控格式同样随同一次请求落盘；
      // v0.23.0：追加手动添加开关与迁移标记（默认值原样下发）。
      outputs: defaultOutputSettings(),
      // v0.29.0：提交信息生成设置随同一次请求落盘。
      commitAi: defaultCommitAiSettings(),
    },
  }]);
});

test("settings 服务缺失时，进程内降级设置可被后续读取", async () => {
  const hostSource = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");
  const start = hostSource.indexOf("const settingsHandler =");
  const end = hostSource.indexOf("\n\n\tctx.effect", start);
  const context = vm.createContext({
    normalizeSettings, sanitizeModulesPatch, sanitizeUsagePatch, sanitizeOrderPatch, sanitizeContextPatch, sanitizePanelPatch, sanitizeNotePatch, sanitizeGitPatch, sanitizePlansPatch,
    modulesOf, usageDisplayOf, contextSettingsOf, moduleOrderOf, panelSettingsOf, noteSettingsOf, normalizeNoteSettings, normalizeGitSettings, gitSettingsOf, plansSettingsOf, normalizePlansSettings, NOTE_COUNT_DEFAULT,
    normalizeModuleOrder, defaultModuleOrder, sanitizePinnedPatch, pinnedOf, normalizePinned,
    sanitizeCommitAiPatch, normalizeCommitAiSettings, defaultCommitAiSettings,
    outputSettingsOf, sanitizeOutputPatch, normalizeOutputSettings,
    pluginsSettingsOf, sanitizePluginsPatch, normalizePluginsSettings, defaultPluginsSettings,
    defaultMcpSettings, normalizeMcpSettings, sanitizeMcpPatch, mcpSettingsOf,
    ctx: { get: () => undefined },
  });
  vm.runInContext(`let settingsScope = null; let memoryModules = null; let memoryUsage = null; let memoryContext = null; let memoryOrder = null; let memoryPinned = null; let memoryPanel = null; let memoryNote = null; let memoryGit = null; let memoryPlans = null; let memoryOutputs = null; let memoryPlugins = null; let memoryMcp = null; let memoryCommitPrompt = null; let memoryCommitAi = null; let memoryHandoffPrompt = null; let memoryHandoffReadPrompt = null;\n${hostSource.slice(start, end)}\nthis.handler = settingsHandler;`, context);
  await context.handler(false, { modules: { git: false }, usage: { codex: false }, context: { barStyle: "segmented", showActivity: false, showStats: false }, panel: { side: "left", newSessionOpen: true }, note: { maxCount: 8 } });
  await context.handler(false, { outputs: { extensions: ["html", ".ZIP", "7z"] } });
  await context.handler(false, { outputs: { previewCount: 2 } });
  await context.handler(false, { outputs: { maxCount: 17 } });
  const restored = await context.handler(true, null);
  assert.equal(restored.outputs.previewCount, 2, '单独修改列表上限后仍保留折叠数量');
  assert.equal(restored.outputs.maxCount, 17);
  assert.deepEqual(Array.from(restored.outputs.extensions), ["html", "zip", "7z"], "后续修改和读取时仍保留手动添加的压缩包格式");
  assert.equal(restored.modules.git, false);
  assert.equal(restored.usage.codex, false);
		assert.deepEqual(JSON.parse(JSON.stringify(restored.context)), { barStyle: "segmented", showActivity: false, showStats: false, showUsage: true, showBreakdown: false });
  // v0.21.2：置顶键同样可读回（此处未设置 → 空字符串）。
  assert.equal(restored.pinned, "");
  // v0.18.2：面板设置在进程内降级快照里同样可读回；v0.20.0 追加 style（未指定 → 默认 card）。
  assert.deepEqual(JSON.parse(JSON.stringify(restored.panel)), { style: "card", side: "left", newSessionOpen: true, chatOpen: true });
  // v0.20.0：便笺条数上限同样可读回。
  assert.deepEqual(JSON.parse(JSON.stringify(restored.note)), { maxCount: 8, popupEdit: false, composerButton: true, destination: "float" });
  // v0.23.1：插件设置同样可读回（未设置 → 默认不分页）。
  assert.deepEqual(JSON.parse(JSON.stringify(restored.plugins)), { paged: false, pageSize: 5 });
  // v0.23.3：MCP 设置同样可读回（未设置 → 默认不分页）。
  assert.deepEqual(JSON.parse(JSON.stringify(restored.mcp)), { paged: false, pageSize: 5 });
});

test("profile 运行时设置服务缺失不得伪装为保存成功", async () => {
  const hostSource = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");
  const start = hostSource.indexOf("const settingsHandler =");
  const end = hostSource.indexOf("\n\n\tctx.effect", start);
  const context = vm.createContext({
    normalizeSettings, sanitizeModulesPatch, sanitizeUsagePatch, sanitizeOrderPatch, sanitizeContextPatch, sanitizePanelPatch, sanitizeNotePatch, sanitizePlansPatch,
    modulesOf, usageDisplayOf, contextSettingsOf, moduleOrderOf, panelSettingsOf, noteSettingsOf, normalizeNoteSettings, normalizeGitSettings, gitSettingsOf, plansSettingsOf, normalizePlansSettings, sanitizeGitPatch,
    normalizeModuleOrder, defaultModuleOrder, sanitizePinnedPatch, pinnedOf, normalizePinned,
    sanitizeCommitAiPatch, normalizeCommitAiSettings, defaultCommitAiSettings,
    outputSettingsOf, sanitizeOutputPatch, normalizeOutputSettings,
    pluginsSettingsOf, sanitizePluginsPatch, normalizePluginsSettings, defaultPluginsSettings,
    defaultMcpSettings, normalizeMcpSettings, sanitizeMcpPatch, mcpSettingsOf,
    ctx: { get: () => ({ name: "test-profile" }) },
  });
  vm.runInContext(`let settingsScope = null; let memoryModules = null; let memoryUsage = null; let memoryContext = null; let memoryOrder = null; let memoryPinned = null; let memoryPanel = null; let memoryNote = null; let memoryGit = null; let memoryPlans = null; let memoryOutputs = null; let memoryPlugins = null; let memoryMcp = null; let memoryCommitPrompt = null; let memoryCommitAi = null; let memoryHandoffPrompt = null; let memoryHandoffReadPrompt = null;\n${hostSource.slice(start, end)}\nthis.handler = settingsHandler;`, context);
  await assert.rejects(context.handler(false, { modules: { git: false } }), /未保存偏好/);
});

test("较晚返回的初始化读取不会覆盖用户刚确认的设置", async () => {
  const harness = loadUseHudModules({ deferInitial: true });
  const saveSettings = harness.result[2];
  saveSettings({ git: false }, { codex: false });
  harness.resolveInitial({
    modules: { context: true, git: true },
    usage: defaultUsageDisplay(),
    panel: defaultPanelSettings(),
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(harness.states[0].git, false);
  assert.equal(harness.states[1].codex, false);
});

test("普通会话与新建会话页共用同一个原子设置确认入口", () => {
  assert.match(source, /props\.onSettingsChange\(draft, usageDraft, orderDraft, contextDraft, panelDraft, noteDraft, gitDraft, pinnedDraft, outputsDraft, plansDraft, commitAiDraft\)/);
  assert.doesNotMatch(source, /props\.onModulesChange\(draft\).*props\.onUsageChange/s);
  assert.match(source, /onSettingsChange: updateSettings/);
});

test("重新挂载时读取 git.view，不因 GET 回退为默认 list", async () => {
  const initial = {
    modules: { context: true, git: true },
    usage: defaultUsageDisplay(),
    context: defaultContextSettings(),
    panel: defaultPanelSettings(),
    note: { maxCount: NOTE_COUNT_DEFAULT, popupEdit: false },
    git: { view: "tree" },
    order: defaultModuleOrder(),
  };
  const harness = loadUseHudModules({ initial });
  await new Promise(resolve => setImmediate(resolve));
  // v0.21.2：state 顺序为 modules / usage / context / order / pinned / panel / note / git。
  assert.equal(harness.states[4], "", "GET 未带 pinned 时置顶为空");
  assert.equal(JSON.parse(JSON.stringify(harness.states[7])).view, "tree", "GET 的 git.view=tree 必须写回客户端状态");
  // 再保存一次 tree，确认请求携带 git，且本地状态仍为 tree。
  harness.result[2]({}, {}, undefined, undefined, undefined, undefined, { view: "tree" });
  await new Promise(resolve => setImmediate(resolve));
  const saved = harness.calls.find((entry) => entry.method === "settings");
  assert.equal(JSON.parse(JSON.stringify(saved.payload.git)).view, "tree");
  assert.equal(JSON.parse(JSON.stringify(harness.states[7])).view, "tree");
});
