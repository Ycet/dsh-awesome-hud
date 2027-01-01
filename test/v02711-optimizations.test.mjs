// dsh-awesome-hud — v0.27.11：产物移除入口、交接提示词自定义、待办两行截断与悬停、工作树兼容
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { Readable } from "node:stream";
import { apply, collectGitSnapshot, formatStyledDate, handoffPromptLinesFor, resolveGitCwd, resolveSessionCwd, HANDOFF_SUFFIX_ZH, HANDOFF_SUFFIX_EN } from "../lib/index.js";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clientSettingRules, extractFunction, hudClient, moduleOf, nodes, clientSource } from "./helpers/client-harness.mjs";

const byClass = (tree, className) => nodes(tree).filter((node) => typeof node?.props?.className === "string" && node.props.className.split(/\s+/u).includes(className));
const one = (tree, className) => {
  const found = byClass(tree, className);
  assert.equal(found.length, 1, `应恰有一个 .${className}，实际 ${found.length}`);
  return found[0];
};
const textOf = (node) => (typeof node === "string" ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(""));
const hasClass = (node, name) => typeof node?.props?.className === "string" && node.props.className.split(/\s+/u).includes(name);
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** 宿主路由夹具：同时提供假的 settings 服务（可持久化提示词）与 fork 子代理。 */
function createPromptHarness({ withSettings = false } = {}) {
  const routes = [];
  const captured = [];
  const state = { modules: {}, usage: {}, context: {}, order: undefined, pinned: "", panel: {}, commitPrompt: "", handoffPrompt: "", handoffReadPrompt: "", note: {}, git: {}, plans: {}, outputs: {}, plugins: {}, mcp: {} };
  const config = Object.fromEntries(Object.keys(state).map((key) => [key, { get: () => state[key] }]));
  const settings = {
    describe: () => [{ ns: "awesome-hud", revision: 1 }],
    writable: true,
    update: async (_ns, patch) => { Object.assign(state, patch); },
  };
  const agent = { id: "fixture", session: { header: { cwd: "/workspace" }, snapshotEvents: () => [] } };
  const services = {
    sessions: { get: (id) => (id === "fixture" ? agent.session : undefined) },
    agents: { get: (id) => (id === "fixture" ? agent : undefined) },
    subagents: {
      getProvider: (name) => (name === "fork" ? { name: "fork" } : undefined),
      resolveMaxDepth: () => 2,
      startActivation: async (spec) => { captured.push(spec); return { childId: "child-1", result: Promise.resolve({}) }; },
    },
    ...(withSettings ? { settings } : {}),
  };
  const ctx = {
    get: (name) => services[name],
    effect: (fn) => fn(),
    webServer: { register: (route) => { routes.push(route); return () => {}; } },
  };
  apply(ctx, config);
  const api = routes.find((route) => route.path === "/awesome-hud/api").handler;
  const request = async (method, url, body) => {
    const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
    Object.assign(req, { method, url, headers: { host: "127.0.0.1:1234" } });
    let status; let result;
    await api(req, { writeHead: (code) => { status = code; }, end: (data) => { result = JSON.parse(data); } });
    return { status, ...result };
  };
  const call = (endpoint, body = {}) => request("POST", `/awesome-hud/api/${endpoint}`, body);
  const getSettings = () => request("GET", "/awesome-hud/api/settings");
  return { call, getSettings, captured, state };
}

test("宿主 handoff/prompt：默认提示词、自定义交接提示词用于生成、空值恢复默认", async () => {
  const harness = createPromptHarness();
  const initial = await harness.call("handoff/prompt", { language: "zh-CN" });
  assert.equal(initial.ok, true);
  assert.equal(initial.default, handoffPromptLinesFor(HANDOFF_SUFFIX_ZH).join("\n\n"));
  assert.equal(initial.handoffPrompt, "");
  assert.equal(initial.handoffReadPrompt, "");
  const custom = "自定义交接：写入 docs/handoff/YYMMDD-<topic>-交接文档.md";
  const saved = await harness.call("handoff/prompt", { target: "handoff", prompt: `  ${custom}\r\n\r\n`, language: "zh-CN" });
  assert.equal(saved.handoffPrompt, custom, "保存前统一换行并去掉首尾空白");
  const started = await harness.call("handoff", { sessionId: "fixture", label: "交接文档", language: "zh-CN" });
  assert.equal(started.status, 200);
  const date = formatStyledDate(new Date());
  assert.equal(harness.captured.at(-1).prompt[0].text, custom.replace(/YYMMDD/g, date));
  const readSaved = await harness.call("handoff/prompt", { target: "read", prompt: "自定义读取提示", language: "en-US" });
  assert.equal(readSaved.handoffPrompt, custom, "保存读取交接提示词不影响交接提示词");
  assert.equal(readSaved.handoffReadPrompt, "自定义读取提示");
  const restored = await harness.call("handoff/prompt", { target: "handoff", prompt: "", language: "zh-CN" });
  assert.equal(restored.handoffPrompt, "", "空字符串恢复默认交接提示词");
  assert.equal(restored.handoffReadPrompt, "自定义读取提示", "恢复交接提示词不影响读取交接提示词");
  await harness.call("handoff", { sessionId: "fixture", label: "交接文档", language: "zh-CN" });
  assert.equal(harness.captured.at(-1).prompt[0].text, handoffPromptLinesFor(HANDOFF_SUFFIX_ZH).join("\n\n").replace("YYMMDD", date));
  const englishDefault = await harness.call("handoff/prompt", { language: "en-US" });
  assert.equal(englishDefault.default, handoffPromptLinesFor(HANDOFF_SUFFIX_EN).join("\n\n"));
  const invalid = await harness.call("handoff/prompt", { target: "other", prompt: "x" });
  assert.equal(invalid.status, 400);
});

test("宿主 settings 与 handoff/prompt：提示词独立持久化，保存其它设置与恢复默认设置不覆盖提示词", async () => {
  const harness = createPromptHarness({ withSettings: true });
  await harness.call("handoff/prompt", { target: "handoff", prompt: "CUSTOM H", language: "zh-CN" });
  await harness.call("handoff/prompt", { target: "read", prompt: "CUSTOM R", language: "zh-CN" });
  assert.equal(harness.state.handoffPrompt, "CUSTOM H");
  assert.equal(harness.state.handoffReadPrompt, "CUSTOM R");
  let settings = await harness.getSettings();
  assert.equal(settings.handoffPrompt, "CUSTOM H");
  assert.equal(settings.handoffReadPrompt, "CUSTOM R");
  // 设置页保存其它设置（类似点击「恢复默认设置」后保存）时，不得清掉独立提示词。
  const saved = await harness.call("settings", { modules: { git: false } });
  assert.equal(saved.ok, true);
  settings = await harness.getSettings();
  assert.equal(settings.handoffPrompt, "CUSTOM H");
  assert.equal(settings.handoffReadPrompt, "CUSTOM R");
  assert.equal(harness.state.handoffPrompt, "CUSTOM H");
  assert.equal(harness.state.handoffReadPrompt, "CUSTOM R");
});

test("宿主 resolveSessionCwd：工作树会话跟随 workingDirectory 投影而不是 header.cwd", () => {
  const session = { header: { cwd: "/work/main" } };
  const sessions = { get: (id) => (id === "s1" ? session : undefined) };
  const ctx = { get: (name) => (name === "workingDirectory" ? { get: (target) => (target === session ? "/work/wt" : null) } : undefined) };
  assert.equal(resolveSessionCwd(sessions, "s1", ctx), "/work/wt");
  assert.equal(resolveSessionCwd(sessions, "s1"), "/work/main", "缺少 workingDirectory 服务时回退 header.cwd");
});

test("宿主 resolveGitCwd：冷工作树会话读取持久化 workingDirectory 投影", async () => {
  const ctx = {
    get: (name) => {
      if (name === "sessions") return { get: () => undefined };
      if (name === "workspaceRegistry") return { resolveBySession: () => undefined, list: () => [] };
      if (name === "sessionQuery") {
        return {
          observeSession: async () => ({
            projectionMode: "all",
            projections: { values: { workingDirectory: "/work/main/.agents/worktrees/wt" } },
            [Symbol.dispose]() {},
          }),
        };
      }
      return undefined;
    },
  };
  const sessions = ctx.get("sessions");
  assert.equal(await resolveGitCwd(ctx, sessions, "cold-session", "/work/main/.agents/worktrees/wt"), "/work/main/.agents/worktrees/wt");
  const failing = { get: (name) => (name === "sessionQuery" ? { observeSession: async () => { throw new Error("not found"); } } : name === "workspaceRegistry" ? { list: () => [] } : undefined) };
  await assert.rejects(resolveGitCwd(failing, sessions, "cold-session", "/work/main/.agents/worktrees/wt"), (error) => error.status === 404);
});

/** 轻量状态化 hooks 运行时：用于单独挂载 PromptEditorPage。 */
function createPromptRuntime({ saved = { handoff: "", read: "" }, target = "handoff", onBack = () => {}, onClose = () => {}, language = "zh-CN", fail = false } = {}) {
  const slots = [];
  const refs = [];
  const effects = [];
  const calls = [];
  const toasts = [];
  const applied = [];
  let cursor = 0;
  const react = {
    Fragment: "fragment",
    createElement: (type, props, ...children) => ({ type: typeof type === "string" ? type : type?.name ?? "Component", props: props ?? {}, children }),
    useState(init) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof init === "function" ? init() : init;
      return [slots[index], (next) => { slots[index] = typeof next === "function" ? next(slots[index]) : next; }];
    },
    useRef(value) { const index = cursor++; if (!(index in refs)) refs[index] = { current: value }; return refs[index]; },
    useEffect(fn) { effects.push(fn); },
  };
  const dict = {
    promptHandoffTitle: "配置交接提示词", promptReadHandoffTitle: "配置读取交接提示词",
    promptHandoffHint: "交接提示", promptReadHandoffHint: "读取提示",
    promptBack: "返回", promptSave: "保存", promptRestore: "恢复默认",
    promptSaved: "提示词已保存", promptRestored: "已恢复默认提示词",
    promptLoading: "正在加载", promptNotPersistent: "不持久化",
    promptLoadFailed: "加载失败：{detail}", promptSaveFailed: "保存失败：{detail}",
    handoffReadPrompt: "默认读取提示词",
  };
  const context = vm.createContext({
    ...clientSettingRules("normalizePromptSetting"),
    react,
    t: (key) => dict[key] ?? key,
    interpolate: (template, values) => String(template).replace(/\{(\w+)\}/g, (m, key) => values[key] ?? ""),
    isImeComposing: () => false,
    IME_INPUT_PROPS: {},
    toast: (message, kind) => toasts.push([message, kind]),
    applyHandoffPromptSettings: (body) => applied.push(body),
    ctx: { locale: { getSnapshot: () => ({ active: language }) } },
    document: { body: {}, addEventListener() {}, removeEventListener() {} },
    call: async (method, payload) => {
      calls.push([method, payload]);
      if (fail) throw new Error("boom");
      if (payload.target === "handoff") saved.handoff = payload.prompt;
      if (payload.target === "read") saved.read = payload.prompt;
      return { default: "DEFAULT PROMPT", handoffPrompt: saved.handoff, handoffReadPrompt: saved.read, persistent: true };
    },
  });
  vm.runInContext(`${extractFunction("promptPageLanguage")}\n${extractFunction("PromptEditorPage")}\nthis.PromptEditorPage = PromptEditorPage;`, context);
  const props = { target, onBack, onClose };
  const render = () => { cursor = 0; effects.length = 0; return context.PromptEditorPage(props); };
  return { render, runEffect: (index = 0) => effects[index](), calls, toasts, applied, saved, get effectCount() { return effects.length; } };
}

test("提示词二级页面：默认展示默认提示词，保存后返回设置页并更新同步缓存", async () => {
  const backs = [];
  const runtime = createPromptRuntime({ onBack: () => backs.push("handoff") });
  let tree = runtime.render();
  assert.equal(one(tree, "hud-settings-prompt-title").children[0], "配置交接提示词");
  assert.equal(nodes(tree).find((n) => n.type === "textarea").props.value, "", "加载前输入框为空");
  await runtime.runEffect(0);
  await settle();
  tree = runtime.render();
  const textarea = one(tree, "hud-settings-prompt-input");
  assert.equal(textarea.props.value, "DEFAULT PROMPT", "默认展示默认提示词");
  assert.equal(textarea.props["aria-label"], "配置交接提示词");
  textarea.props.onChange({ target: { value: "  自定义交接提示词  " } });
  tree = runtime.render();
  const footer = one(tree, "hud-settings-prompt-footer");
  const buttons = nodes(footer).filter((node) => node.type === "button");
  assert.deepEqual(buttons.map((node) => node.children[0]), ["恢复默认", "保存"]);
  buttons[1].props.onClick();
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(runtime.calls.at(-1))), ["handoff/prompt", { target: "handoff", prompt: "自定义交接提示词", language: "zh-CN" }]);
  assert.equal(runtime.saved.handoff, "自定义交接提示词");
  assert.equal(backs.length, 1, "保存成功后返回 HUD 设置页");
  assert.equal(runtime.applied.length, 1, "保存结果同步到客户端提示词缓存");
  assert.deepEqual(runtime.toasts.at(-1), ["提示词已保存", "success"]);
});

test("提示词二级页面：恢复默认只改本提示词，空输入退出或保存均恢复默认", async () => {
  // 恢复默认：保存空字符串并停留在二级页面，输入框回显默认提示词。
  const backs = [];
  const restoreRuntime = createPromptRuntime({ saved: { handoff: "旧自定义", read: "" }, onBack: () => backs.push("back") });
  restoreRuntime.ensure = restoreRuntime.render();
  await restoreRuntime.runEffect(0); await settle();
  let tree = restoreRuntime.render();
  let footer = one(tree, "hud-settings-prompt-footer");
  let buttons = nodes(footer).filter((node) => node.type === "button");
  buttons[0].props.onClick();
  await settle();
  assert.equal(restoreRuntime.calls.at(-1)[1].prompt, "");
  assert.equal(restoreRuntime.saved.handoff, "");
  assert.equal(backs.length, 0, "恢复默认不退出二级页面");
  tree = restoreRuntime.render();
  assert.equal(one(tree, "hud-settings-prompt-input").props.value, "DEFAULT PROMPT");
  assert.deepEqual(restoreRuntime.toasts.at(-1), ["已恢复默认提示词", "success"]);

  // 清空输入后点返回：保存默认提示词再退出。
  const backRuntime = createPromptRuntime({ saved: { handoff: "旧自定义", read: "" }, onBack: () => backs.push("back-empty") });
  backRuntime.render(); await backRuntime.runEffect(0); await settle();
  tree = backRuntime.render();
  one(tree, "hud-settings-prompt-input").props.onChange({ target: { value: "   " } });
  tree = backRuntime.render();
  one(tree, "hud-settings-prompt-back").props.onClick();
  await settle();
  assert.equal(backRuntime.calls.at(-1)[1].prompt, "");
  assert.equal(backRuntime.saved.handoff, "");
  assert.deepEqual(backs, ["back-empty"]);

  // 清空输入后点保存：同样按默认保存并返回设置页。
  const saveRuntime = createPromptRuntime({ saved: { handoff: "旧自定义", read: "" }, onBack: () => backs.push("back-save") });
  saveRuntime.render(); await saveRuntime.runEffect(0); await settle();
  tree = saveRuntime.render();
  one(tree, "hud-settings-prompt-input").props.onChange({ target: { value: "" } });
  tree = saveRuntime.render();
  footer = one(tree, "hud-settings-prompt-footer");
  buttons = nodes(footer).filter((node) => node.type === "button");
  buttons[1].props.onClick();
  await settle();
  assert.equal(saveRuntime.calls.at(-1)[1].prompt, "");
  assert.equal(saveRuntime.saved.handoff, "");
  assert.ok(backs.includes("back-save"));

  // 返回时非空未保存草稿：直接退出，不写回草稿。
  const draftRuntime = createPromptRuntime({ saved: { handoff: "旧自定义", read: "" }, onBack: () => backs.push("back-draft") });
  draftRuntime.render(); await draftRuntime.runEffect(0); await settle();
  tree = draftRuntime.render();
  one(tree, "hud-settings-prompt-input").props.onChange({ target: { value: "未保存草稿" } });
  tree = draftRuntime.render();
  const beforeCalls = draftRuntime.calls.length;
  one(tree, "hud-settings-prompt-back").props.onClick();
  await settle();
  assert.equal(draftRuntime.calls.length, beforeCalls);
  assert.equal(draftRuntime.saved.handoff, "旧自定义");
  assert.ok(backs.includes("back-draft"));

  // 清空输入后点右上角关闭：同样先恢复默认提示词再退出。
  const closes = [];
  const closeRuntime = createPromptRuntime({ saved: { handoff: "旧自定义", read: "" }, onClose: () => closes.push("close") });
  closeRuntime.render(); await closeRuntime.runEffect(0); await settle();
  tree = closeRuntime.render();
  one(tree, "hud-settings-prompt-input").props.onChange({ target: { value: "" } });
  tree = closeRuntime.render();
  nodes(tree).find((node) => node.type === "button" && node.props.className === "hud-modal-close").props.onClick();
  await settle();
  assert.equal(closeRuntime.saved.handoff, "");
  assert.deepEqual(closes, ["close"]);
});

test("提示词二级页面：读取交接目标展示已保存提示词，空值使用界面默认提示词", async () => {
  const customRuntime = createPromptRuntime({ target: "read", saved: { handoff: "", read: "自定义读取提示" } });
  customRuntime.render(); await customRuntime.runEffect(0); await settle();
  let tree = customRuntime.render();
  assert.equal(one(tree, "hud-settings-prompt-title").children[0], "配置读取交接提示词");
  assert.equal(one(tree, "hud-settings-prompt-input").props.value, "自定义读取提示");
  const defaultRuntime = createPromptRuntime({ target: "read", saved: { handoff: "", read: "" } });
  defaultRuntime.render(); await defaultRuntime.runEffect(0); await settle();
  tree = defaultRuntime.render();
  assert.equal(one(tree, "hud-settings-prompt-input").props.value, "默认读取提示词");
});

test("读取交接使用自定义提示词；自定义为空时回退界面默认提示词", () => {
  const dict = hudClient({ language: "zh" }).dictionaries[0].zh;
  const make = (customRead) => {
    const binding = { sessionId: "fixture" };
    const scope = {};
    const draft = [];
    const input = { state: { getSnapshot: () => ({ phase: "idle" }) }, addFiles: ([ref]) => { draft.push(ref); return true; } };
    const hub = { for: (b) => (b === scope ? input : null), requestDraftInitialization(_b, opts) { draft.push(opts.prompt); return "applied"; } };
    const services = { sessions: { scope: () => scope, binding: () => binding }, conversation: { input: hub } };
    const add = vm.runInNewContext([...["outputFileMention", "composerBusyPhase", "insertHandoffDraft"].map(extractFunction), "insertHandoffDraft"].join("\n"), {
      ctx: { get: (key) => services[key] }, t: (key) => dict[key], handoffPromptState: { handoff: "", read: customRead },
    });
    assert.equal(add("fixture", "a.md"), "ok");
    return draft.at(-1);
  };
  assert.equal(make("自定义读取提示词"), "自定义读取提示词");
  assert.equal(make("   "), dict.handoffReadPrompt);
});

/** 会话模块与悬停框渲染辅助。 */
function fakePrimitives() {
  const primitives = {};
  primitives.HoverCard = function HoverCard(props) { return { type: { name: "HoverCard" }, props, children: [props.children] }; };
  primitives.StateDot = function StateDot(props) { return { type: { name: "StateDot" }, props, children: [] }; };
  primitives.Tooltip = function Tooltip(props) { return { type: { name: "Tooltip" }, props, children: [props.children] }; };
  return primitives;
}
const textsOf = (node) => {
  const out = [];
  const walk = (value) => {
    if (typeof value === "string") { out.push(value); return; }
    if (value === null || typeof value !== "object") return;
    for (const child of (value.children ?? []).flat(Infinity)) walk(child);
  };
  walk(node); return out;
};
const classNames = (node) => nodes(node).map((child) => child?.props?.className).filter(Boolean);

test("会话悬停框：工作树会话在智能体模式下方显示分支与基点，路径使用工作树目录", () => {
  const session = { cwd: "/work/main", updatedAt: Date.now() - 2 * 60000, displayTitle: "Session A", projectionValues: { agentPreset: "ptc", workingDirectory: "/work/wt", sessionWorktree: { path: "/work/wt", branch: "dsh-b8b6534a-b4c2", from: "refs/heads/dev", baseCommit: "abcdef1234567", repositoryRoot: "/work/main" } } };
  const client = hudClient({ primitives: fakePrimitives(), state: { current: "sess", byId: { sess: session } }, workspaces: [{ workspaceId: "w1", path: "/work/main", title: "Work", updatedAt: 2, sessionIds: ["sess"] }], current: "sess", language: "en" });
  const sessionModule = moduleOf(client.panel(), "SessionModule");
  const row = nodes(sessionModule.type(sessionModule.props)).find((node) => node?.type?.name === "SessionTitleRow");
  assert.ok(row);
  const card = nodes(row.type(row.props)).find((node) => node?.type?.name === "HoverCard");
  const content = card.props.content;
  const classes = classNames(content);
  const presetIndex = classes.indexOf("hud-hovercard-preset");
  const worktreeIndex = classes.indexOf("hud-hovercard-worktree");
  const timeIndex = classes.indexOf("hud-hovercard-time");
  assert.ok(presetIndex >= 0 && worktreeIndex > presetIndex && worktreeIndex < timeIndex, "工作树信息在智能体模式下方、时间上方");
  assert.ok(textsOf(content).includes("/work/wt"), "路径使用会话当前工作目录投影");
  assert.ok(textsOf(content).includes("dsh-b8b6534a-b4c2"));
  assert.ok(textsOf(content).includes("Worktree · from dev"));
  assert.equal(classes.includes("hud-hovercard-path"), true);
});

test("会话悬停框：工作树无基点分支时显示短提交，普通会话不显示工作树行", () => {
  const session = { cwd: "/work/main", updatedAt: 2, displayTitle: "S", projectionValues: { sessionWorktree: { path: "/work/wt", branch: "wt-branch", from: null, baseCommit: "abcdef1234567", repositoryRoot: "/work/main" } } };
  const client = hudClient({ primitives: fakePrimitives(), state: { current: "sess", byId: { sess: session } }, workspaces: [{ workspaceId: "w1", path: "/work/main", title: "Work", sessionIds: ["sess"] }], current: "sess", language: "zh" });
  const sessionModule = moduleOf(client.panel(), "SessionModule");
  const row = nodes(sessionModule.type(sessionModule.props)).find((node) => node?.type?.name === "SessionTitleRow");
  const content = nodes(row.type(row.props)).find((node) => node?.type?.name === "HoverCard").props.content;
  assert.ok(textsOf(content).includes("wt-branch"));
  assert.ok(textsOf(content).includes("工作树 · 基于 abcdef1"));
  const plainState = { current: "sess", byId: { sess: { cwd: "/work/main", updatedAt: 2, displayTitle: "S" } } };
  const plain = hudClient({ primitives: fakePrimitives(), state: plainState, workspaces: [{ workspaceId: "w1", path: "/work/main", title: "Work", sessionIds: ["sess"] }], current: "sess" });
  const plainModule = moduleOf(plain.panel(), "SessionModule");
  const plainRow = nodes(plainModule.type(plainModule.props)).find((node) => node?.type?.name === "SessionTitleRow");
  const plainContent = nodes(plainRow.type(plainRow.props)).find((node) => node?.type?.name === "HoverCard").props.content;
  assert.equal(classNames(plainContent).includes("hud-hovercard-worktree"), false);
});

test("设置弹窗接线：上下文卡片提供两个提示词配置入口，与设置页草稿比较和恢复默认互不影响", () => {
  assert.match(clientSource, /data-prompt-target": "handoff"[\s\S]{0,220}setPromptEditor\("handoff"\)/);
  assert.match(clientSource, /data-prompt-target": "read"[\s\S]{0,220}setPromptEditor\("read"\)/);
  assert.match(clientSource, /settingsHandoffPromptHint/);
  assert.match(clientSource, /settingsReadHandoffPromptHint/);
  const sameDraft = extractFunction("sameSettingsDraft");
  assert.equal(sameDraft.includes("handoffPrompt"), false, "提示词配置不参与设置页保存按钮的草稿比较");
  const resetFeature = clientSource.slice(clientSource.indexOf("const resetFeatureSettings = () => {"), clientSource.indexOf("// 三项菜单：范围已是默认时置灰"));
  assert.equal(resetFeature.includes("handoffPromptState"), false, "设置页恢复默认不触碰提示词配置");
  const promptPage = extractFunction("PromptEditorPage");
  assert.match(promptPage, /call\("handoff\/prompt", \{ target, prompt: next, language: promptPageLanguage\(\) \}\)/);
});

/** 状态化 hooks 运行时（待办模块）。 */
function createHooks() {
  let slots = []; let cursor = 0;
  return {
    reset() { slots = []; cursor = 0; }, rewind() { cursor = 0; },
    reactOverrides: {
      useState(init) { const i = cursor++; if (!(i in slots)) slots[i] = typeof init === "function" ? init() : init; return [slots[i], (n) => { slots[i] = typeof n === "function" ? n(slots[i]) : n; }]; },
      useRef(v) { const i = cursor++; if (!(i in slots)) slots[i] = { current: v }; return slots[i]; },
      useEffect() {}, useMemo(fn) { return fn(); }, useCallback(fn) { return fn; },
    },
  };
}
function mountTodos(todos) {
  const hooks = createHooks();
  const client = hudClient({ current: "s1", storage: { "dsh-awesome-hud:todos": JSON.stringify({ "/ws": todos }) }, reactOverrides: hooks.reactOverrides });
  const module = moduleOf(client.panel(), "TodoModule");
  hooks.reset();
  const props = { ...module.props, workspaceKey: "/ws", workspaceCandidates: [], sessionId: "s1", fold: false, onFoldChange() {} };
  return { render: () => { hooks.rewind(); return module.type(props); } };
}
const hoverAnchor = {
  isConnected: true,
  closest: () => ({ getBoundingClientRect: () => ({ left: 930, right: 1230, top: 90, bottom: 700, width: 300, height: 610 }) }),
  getBoundingClientRect: () => ({ left: 950, right: 1210, top: 130, bottom: 170, width: 260, height: 40 }),
};
test("待办悬停：悬浮待办项 0.2 秒后在悬停框中展示完整文字", async () => {
  const todos = [{ id: "t1", text: "这是一个很长的待办事项，用来检查最多两行截断后悬停时可以看到完整文字", done: false }];
  const { render } = mountTodos(todos);
  let tree = render();
  const item = one(tree, "hud-todo-item");
  item.props.onMouseEnter({ currentTarget: hoverAnchor });
  await new Promise((resolve) => setTimeout(resolve, 230));
  tree = render();
  const tip = one(tree, "hud-info-tip");
  assert.equal(tip.props.role, "tooltip");
  assert.equal(tip.props["data-hud-tip"], "todo");
  assert.equal(tip.props.className, "hud-info-tip hud-session-tip", "待办悬停框与 Git/会话悬停框共用紧凑卡片样式");
  assert.equal(tip.props.style.maxWidth, 244, "待办悬停框收起为会话同款宽度");
  assert.equal(textOf(tip), todos[0].text, "悬停框展示完整待办文字");
  // 移出后延迟收起。
  item.props.onMouseLeave();
});

test("待办悬停：200ms 内移出不会展示悬停框，文字控件不再使用原生 title", async () => {
  const todos = [{ id: "t1", text: "短待办", done: false }];
  const { render } = mountTodos(todos);
  let tree = render();
  const item = one(tree, "hud-todo-item");
  item.props.onMouseEnter({ currentTarget: hoverAnchor });
  item.props.onMouseLeave();
  await new Promise((resolve) => setTimeout(resolve, 230));
  tree = render();
  assert.equal(byClass(tree, "hud-info-tip").length, 0);
  assert.equal(one(tree, "hud-todo-text").props.title, undefined, "不再使用原生 title 与悬停框重叠");
});
test("宿主 Git 快照：工作树目录读取工作树自己的分支，主仓库保持原分支", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "hud-v02711-wt-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const main = join(root, "main");
  const worktree = join(root, "wt");
  await mkdir(main);
  const git = (cwd, args) => {
    const result = spawnSync("git", args, { cwd, encoding: "utf8" });
    if (result.status !== 0) throw new Error(result.stderr || `git ${args.join(" ")} failed`);
    return result.stdout;
  };
  git(main, ["init", "-b", "dev"]);
  git(main, ["config", "user.email", "hud-test@example.invalid"]);
  git(main, ["config", "user.name", "HUD Test"]);
  git(main, ["config", "commit.gpgsign", "false"]);
  await writeFile(join(main, "a.txt"), "one\n");
  git(main, ["add", "-A"]);
  git(main, ["commit", "-q", "-m", "init"]);
  git(main, ["worktree", "add", "-b", "dsh-b8b6534a-b4c2", worktree]);
  const subprocess = {
    spawn({ argv, cwd }) {
      const result = spawnSync(argv[0], argv.slice(1), { cwd, encoding: "utf8" });
      return {
        done: Promise.resolve({ exitCode: result.status ?? 0 }),
        collected: {
          stdout: { readFrom: () => ({ text: result.stdout ?? "" }) },
          stderr: { readFrom: () => ({ text: result.stderr ?? "" }) },
        },
      };
    },
  };
  const worktreeSnapshot = await collectGitSnapshot(subprocess, worktree);
  assert.equal(worktreeSnapshot.isRepo, true);
  assert.equal(worktreeSnapshot.branch, "dsh-b8b6534a-b4c2", "工作树会话的 Git 分支必须是工作树分支");
  const mainSnapshot = await collectGitSnapshot(subprocess, main);
  assert.equal(mainSnapshot.branch, "dev", "主仓库分支保持不变");
});
