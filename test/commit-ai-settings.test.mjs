// dsh-awesome-hud — v0.28.1：提交信息生成模型/思考等级与提示词迁入 HUD 设置 Git 卡片。
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { clientSource, clientSettingRules, extractFunction, extractFunctionFrom, hudClient } from "./helpers/client-harness.mjs";
import { createHarness, createRepo, cleanupRepo, gitIn } from "./helpers/host-harness.mjs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";

const walk = (node) => {
  if (node === null || node === undefined) return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  if (typeof node !== "object") return [node];
  return [node, ...(node.children ?? []).flatMap(walk)];
};
const one = (tree, className) => walk(tree).find((node) => typeof node.props?.className === "string" && node.props.className.split(/\s+/).includes(className));
const callOf = (tree, method) => walk(tree).find((node) => node.props?.onClick) && walk(tree).filter((node) => node.props?.onClick);
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("HUD 设置 Git 卡片：模型双下拉内联选择与提示词配置入口位于同一卡片内", () => {
  const start = clientSource.indexOf('t("settingsGitTitle")');
  const end = clientSource.indexOf('t("settingsPlansTitle")', start);
  assert.ok(start > 0 && end > start, "定位 Git 设置卡片");
  const card = clientSource.slice(start, end);
  assert.match(card, /hud-commit-ai-inline/);
  assert.match(card, /className: "hud-commit-ai-model-inline"/);
  assert.match(card, /className: "hud-commit-ai-effort-inline"/);
  assert.match(card, /"data-prompt-target": "commit"/);
  assert.match(card, /setPromptEditor\("commit"\)/);
  assert.doesNotMatch(card, /"data-prompt-target": "commit-ai"/, "模型选择改为内联双下拉，不再进入二级页面");
  assert.match(clientSource, /\.hud-commit-ai-inline\{[^}]*display:flex[^}]*gap:6px[^}]*flex-wrap:nowrap/);
  assert.match(clientSource, /\.hud-commit-ai-model-inline\{flex:1 1 auto;min-width:0;max-width:100%\}/);
  assert.match(clientSource, /\.hud-commit-ai-effort-inline\{flex:0 0 96px;max-width:120px\}/);
  // 提交弹窗不再承载设置项。
  const modalStart = clientSource.indexOf('className: "hud-modal-body hud-commit-modal-body"');
  const modal = clientSource.slice(modalStart, clientSource.indexOf('commitMenuNode));', modalStart));
  assert.doesNotMatch(modal, /CommitPromptSection|hud-commit-ai-config|hud-commit-ai-model/);
});

test("commitAiModelChoices：模型目录拍平成 Model · Provider 选项并带思考等级", () => {
  const context = vm.createContext({});
  vm.runInContext(`${extractFunctionFrom(clientSource, "commitAiModelChoices")}\nthis.fn = commitAiModelChoices;`, context);
  const choices = JSON.parse(JSON.stringify(context.fn({
    groups: [
      { id: "deepseek-account", name: "DeepSeek", models: [
        { id: "deepseek-flash", name: "DeepSeek Flash", reasoning: { efforts: [{ id: "low", name: "Low" }, { id: "high", name: "High" }] } },
      ] },
      { id: "other", models: [{ id: "plain" }] },
      { id: "broken" },
    ],
  })));
  assert.equal(choices.length, 2);
  assert.equal(choices[0].label, "DeepSeek Flash · DeepSeek");
  assert.deepEqual(choices[0].efforts, [{ value: "low", label: "Low" }, { value: "high", label: "High" }]);
  assert.equal(choices[1].label, "plain · other");
  assert.deepEqual(choices[1].efforts, []);
});

function promptRuntime({ target = "commit", custom = "", onBack = () => {}, fail = false } = {}) {
  const slots = [];
  const effects = [];
  const calls = [];
  const toasts = [];
  let cursor = 0;
  let saved = custom;
  const react = {
    Fragment: "fragment",
    createElement: (type, props, ...children) => ({ type: typeof type === "string" ? type : type?.name ?? type?.name ?? "Component", props: props ?? {}, children }),
    useState(init) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof init === "function" ? init() : init;
      return [slots[index], (next) => { slots[index] = typeof next === "function" ? next(slots[index]) : next; }];
    },
    useRef(value) { const index = cursor++; if (!(index in slots)) slots[index] = { current: value }; return slots[index]; },
    useEffect(fn) { effects.push(fn); },
  };
  const dict = {
    gitPromptTitle: "AI 生成提示词", gitPromptHint: "提交提示词说明",
    promptBack: "返回", promptSave: "保存", promptRestore: "恢复默认",
    promptSaved: "提示词已保存", promptRestored: "已恢复默认提示词",
    promptLoading: "正在加载", promptNotPersistent: "不持久化",
    promptLoadFailed: "加载失败：{detail}", promptSaveFailed: "保存失败：{detail}",
    closeModal: "关闭", handoffReadPrompt: "默认读取提示词", gitPromptCustom: "已自定义",
  };
  const context = vm.createContext({
    ...clientSettingRules("normalizePromptSetting"),
    react,
    t: (key) => dict[key] ?? key,
    interpolate: (template, values) => String(template).replace(/\{(\w+)\}/g, (match, key) => values[key] ?? ""),
    isImeComposing: () => false,
    IME_INPUT_PROPS: {},
    toast: (message, kind) => toasts.push([message, kind]),
    ctx: { locale: { getSnapshot: () => ({ active: "zh-CN" }) } },
    document: { body: {}, addEventListener() {}, removeEventListener() {} },
    call: async (method, payload) => {
      calls.push([method, payload]);
      if (fail) throw new Error("boom");
      if (method === "git/prompt") {
        if (Object.prototype.hasOwnProperty.call(payload, "prompt")) saved = payload.prompt;
        return { default: "DEFAULT PROMPT", custom: saved, persistent: true };
      }
      if (method === "handoff/prompt") {
        if (Object.prototype.hasOwnProperty.call(payload, "prompt")) saved = payload.prompt;
        return { default: "DEFAULT PROMPT", handoffPrompt: target === "handoff" || target === "read" ? saved : "", handoffReadPrompt: target === "read" ? saved : "", persistent: true };
      }
      return { default: "DEFAULT PROMPT", handoffPrompt: "", handoffReadPrompt: "", persistent: true };
    },
  });
  vm.runInContext(`${extractFunction("promptPageLanguage")}\n${extractFunction("PromptEditorPage")}\nthis.PromptEditorPage = PromptEditorPage;`, context);
  const render = () => { cursor = 0; effects.length = 0; return context.PromptEditorPage({ target, onBack }); };
  return { render, runEffects: () => { for (const fn of [...effects]) fn(); }, calls, toasts, get saved() { return saved; } };
}

test("提示词二级页面：commit 目标读写 git/prompt，默认状态时恢复默认置灰", async () => {
  const backs = [];
  const runtime = promptRuntime({ target: "commit", custom: "", onBack: () => backs.push("back") });
  let tree = runtime.render();
  assert.equal(one(tree, "hud-settings-prompt-title").children[0], "AI 生成提示词");
  assert.equal(one(tree, "hud-settings-prompt-badge"), undefined, "未加载前不显示自定义标签");
  runtime.runEffects();
  await settle();
  tree = runtime.render();
  assert.equal(one(tree, "hud-settings-prompt-badge"), undefined, "默认提示词不显示自定义标签");
  let footer = one(tree, "hud-settings-prompt-footer");
  let buttons = walk(footer).filter((node) => node.type === "button");
  assert.deepEqual(buttons.map((node) => node.children[0]), ["恢复默认", "保存"]);
  assert.equal(buttons[0].props.disabled, true, "提示词已为默认时恢复默认置灰");
  assert.equal(one(tree, "hud-settings-prompt-input").props.value, "DEFAULT PROMPT");
  one(tree, "hud-settings-prompt-input").props.onChange({ target: { value: "  自定义提交提示词  " } });
  tree = runtime.render();
  footer = one(tree, "hud-settings-prompt-footer");
  buttons = walk(footer).filter((node) => node.type === "button");
  buttons[1].props.onClick();
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(runtime.calls.at(-1))), ["git/prompt", { prompt: "自定义提交提示词" }]);
  assert.equal(runtime.saved, "自定义提交提示词");
  assert.equal(backs.length, 1, "保存后返回设置页");
  // 自定义提示词下恢复默认可用，并停留在二级页面。
  const restoreRuntime = promptRuntime({ target: "commit", custom: "旧提示词" });
  restoreRuntime.render();
  restoreRuntime.runEffects();
  await settle();
  tree = restoreRuntime.render();
  footer = one(tree, "hud-settings-prompt-footer");
  buttons = walk(footer).filter((node) => node.type === "button");
  assert.equal(buttons[0].props.disabled, false, "自定义提示词下恢复默认可点");
  buttons[0].props.onClick();
  await settle();
  assert.equal(restoreRuntime.saved, "");
  assert.equal(restoreRuntime.toasts.at(-1)[0], "已恢复默认提示词");
});

test("宿主：git/commit-ai-config 保存模型与思考等级，校验非法值", async () => {
  const root = await createRepo("hud-commit-ai-config-");
  try {
    const { call } = createHarness(root);
    const initial = await call("git/commit-ai-config", {});
    assert.equal(initial.status, 200, JSON.stringify(initial));
    assert.equal(initial.provider, "deepseek-official");
    assert.equal(initial.model, "deepseek-flash");
    assert.equal(initial.reasoningEffort, "low");
    const saved = await call("git/commit-ai-config", { provider: "fixture", model: "fixture-model", reasoningEffort: "" });
    assert.equal(saved.status, 200, JSON.stringify(saved));
    assert.equal(saved.provider, "fixture");
    assert.equal(saved.model, "fixture-model");
    assert.equal(saved.reasoningEffort, "", "无思考等级的模型允许保存空字符串");
    const invalid = await call("git/commit-ai-config", { provider: "", model: "m", reasoningEffort: "low" });
    assert.equal(invalid.status, 400, "空 provider 被拒绝");
    const loaded = await call("git/commit-ai-config", {});
    assert.equal(loaded.provider, "fixture");
    assert.equal(loaded.model, "fixture-model");
  } finally {
    await cleanupRepo(root);
  }
});

test("提示词二级页面：交接、读取交接与提交生成在已自定义时显示标签，恢复默认后隐藏", async () => {
  for (const target of ["handoff", "read", "commit"]) {
    const runtime = promptRuntime({ target, custom: "旧提示词" });
    let tree = runtime.render();
    assert.equal(one(tree, "hud-settings-prompt-badge"), undefined, `${target} 加载前不显示标签`);
    runtime.runEffects();
    await settle();
    tree = runtime.render();
    assert.equal(one(tree, "hud-settings-prompt-badge")?.children[0], "已自定义", `${target} 已保存自定义提示词时显示标签`);
    const buttons = walk(one(tree, "hud-settings-prompt-footer")).filter((node) => node.type === "button");
    assert.equal(buttons[0].props.disabled, false, `${target} 自定义状态下恢复默认可点`);
    buttons[0].props.onClick();
    await settle();
    tree = runtime.render();
    assert.equal(one(tree, "hud-settings-prompt-badge"), undefined, `${target} 恢复默认后隐藏标签`);
  }
});

test("宿主 settings：commitAi 随设置读取与保存，非法值被拒绝且不覆盖其它设置", async () => {
  const root = await createRepo("hud-settings-commit-ai-");
  try {
    const harness = createHarness(root);
    const getSettings = async () => {
      const handler = harness.routes.find((route) => route.path === "/awesome-hud/api").handler;
      const req = Readable.from([]);
      Object.assign(req, { method: "GET", url: "/awesome-hud/api/settings", headers: { host: "127.0.0.1:1234" } });
      let result; let status;
      await handler(req, { writeHead: (code) => { status = code; }, end: (data) => { result = JSON.parse(data); } });
      return { status, ...result };
    };
    const defaults = { provider: "deepseek-official", model: "deepseek-flash", reasoningEffort: "low" };
    const custom = { provider: "fixture", model: "fixture-model", reasoningEffort: "high" };
    const initial = await getSettings();
    assert.equal(initial.status, 200, JSON.stringify(initial));
    assert.deepEqual(JSON.parse(JSON.stringify(initial.commitAi)), defaults, "GET 返回默认 DeepSeek API Flash / low");
    const saved = await harness.call("settings", { commitAi: custom });
    assert.equal(saved.status, 200, JSON.stringify(saved));
    assert.deepEqual(JSON.parse(JSON.stringify(saved.commitAi)), custom, "POST 回显保存的 commitAi");
    const loaded = await getSettings();
    assert.deepEqual(JSON.parse(JSON.stringify(loaded.commitAi)), custom, "GET 读回持久化的 commitAi");
    const other = await harness.call("settings", { git: { view: "tree" } });
    assert.equal(other.status, 200, JSON.stringify(other));
    assert.deepEqual(JSON.parse(JSON.stringify(other.commitAi)), custom, "只保存其它设置时保留 commitAi");
    const invalid = await harness.call("settings", { commitAi: { provider: "", model: "m", reasoningEffort: "low" } });
    assert.equal(invalid.status, 400, "非法 commitAi 被拒绝");
    const afterInvalid = await getSettings();
    assert.deepEqual(JSON.parse(JSON.stringify(afterInvalid.commitAi)), custom, "非法值不覆盖已有配置");
  } finally {
    await cleanupRepo(root);
  }
});

