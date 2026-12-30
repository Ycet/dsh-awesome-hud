// 团队协作时在模型信息行末显示图标，颜色随思考等级变化。
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { extractConst, extractFunction, hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = await readFile(join(root, "lib/client.js"), "utf8");

/** 在沙箱里加载 isAgentTeamEnabled，直接测投影判定。 */
function loadIsAgentTeamEnabled() {
  const context = vm.createContext({});
  vm.runInContext(extractFunction("isAgentTeamEnabled"), context);
  return (projectionValues) => context.isAgentTeamEnabled(projectionValues);
}

/** 打开会话页的 HUD 面板，返回「会话」模块元素（真实 HudPanel 传参路径）。 */
function openSession(projectionValues) {
  const summary = { cwd: "/ws/s1", updatedAt: 1 };
  if (projectionValues !== undefined) summary.projectionValues = projectionValues;
  const state = { current: "s1", byId: { s1: summary } };
  const client = hudClient({
    state,
    current: "s1",
    workspaces: [{ path: "/ws/s1", title: "S1", updatedAt: 1, sessionIds: ["s1"] }],
    respond: () => ({ ok: true, isRepo: true }),
  });
  // 传入 current 后 shell.overlay 默认直接挂载面板，没有悬浮按钮，直接取面板元素。
  const panel = client.panel();
  const session = moduleOf(panel, "SessionModule");
  assert.ok(session, "会话页必须渲染会话模块");
  return session;
}

function modelRow(session, providerLabel, modelInfo) {
  const tree = session.type({ ...session.props, providerLabel, modelInfo });
  const model = moduleOf(tree, "SessionModelRow");
  if (!model) return undefined;
  return nodes(model.type(model.props)).find(node => node.props.className === "hud-model-row");
}

const isAgentTeamEnabled = loadIsAgentTeamEnabled();

test("纯函数：只有 agentTeam.enabled === true 才算开启", () => {
  assert.equal(isAgentTeamEnabled({ agentTeam: { enabled: true } }), true);
  assert.equal(isAgentTeamEnabled({ agentTeam: { enabled: true, tasks: [], failure: "x" } }), true);
  // 关闭态、缺失投影、旧版 DSH 常见形态。
  assert.equal(isAgentTeamEnabled({ agentTeam: { enabled: false, tasks: [] } }), false);
  assert.equal(isAgentTeamEnabled({}), false);
  assert.equal(isAgentTeamEnabled({ todos: [] }), false);
  // 数据异常：非对象、null、数组、字符串、enabled 非布尔真值。
  assert.equal(isAgentTeamEnabled(null), false);
  assert.equal(isAgentTeamEnabled(undefined), false);
  assert.equal(isAgentTeamEnabled([]), false);
  assert.equal(isAgentTeamEnabled("team"), false);
  assert.equal(isAgentTeamEnabled({ agentTeam: null }), false);
  assert.equal(isAgentTeamEnabled({ agentTeam: [] }), false);
  assert.equal(isAgentTeamEnabled({ agentTeam: "true" }), false);
  assert.equal(isAgentTeamEnabled({ agentTeam: { enabled: "true" } }), false);
});

test("团队开启时按提供商、模型、等级、团队图标排列，使用三个中点", () => {
  const session = openSession({ agentTeam: { enabled: true } });
  assert.equal(session.props.agentTeamEnabled, true);
  assert.equal(modelRow(session, null, null), undefined);
  for (const level of ["low", "mid", "default", "high"]) {
    const row = modelRow(session, "minimax-cn", { model: "DeepSeek-Flash", effort: "Max", level });
    assert.equal(row.props["data-level"], level);
    const parts = row.children.flat(Infinity);
    assert.deepEqual(parts.map(part => part.props.className), [
      "hud-model-provider", "hud-model-sep", "hud-model-text", "hud-model-sep",
      "hud-model-effort", "hud-model-sep", "hud-model-team-icon",
    ]);
    assert.deepEqual(parts.slice(0, -1).map(part => part.children[0]), ["minimax-cn", "·", "DeepSeek-Flash", "·", "Max", "·"]);
    const team = parts.at(-1);
    assert.equal(team.props.title, undefined);
    assert.equal(team.props["aria-label"], "sessionTeamTitle");
    assert.equal(team.children[0].props.name, "ic-agents-outline-medium");
    assert.equal(team.children[0].props.color, "inherit");
  }
});

test("关闭团队协作或不支持投影时隐藏行尾图标和分隔点", () => {
  for (const projection of [undefined, { agentTeam: { enabled: false } }, { agentTeam: { enabled: "true" } }]) {
    const session = openSession(projection);
    assert.equal(session.props.agentTeamEnabled, false);
    const row = modelRow(session, "provider", { model: "model", effort: "Max", level: "high" });
    assert.deepEqual(row.children.flat(Infinity).map(part => part.children[0]), ["provider", "·", "model", "·", "Max"]);
  }
});

test("关闭思考、缺少提供商或只有提供商时不留多余中点", () => {
  const session = openSession({ agentTeam: { enabled: true } });
  const model = { model: "plain", effort: null, level: "off" };
  const parts = (provider, info) => modelRow(session, provider, info).children.flat(Infinity)
    .map(part => part.props.role === "img" ? "icon" : part.children[0]);
  assert.deepEqual(parts("provider", model), ["provider", "·", "plain", "·", "icon"]);
  assert.deepEqual(parts(null, model), ["plain", "·", "icon"]);
  assert.deepEqual(parts("provider", null), ["provider"]);
});

test("产物截断提示已彻底移除：渲染、字典、样式与死代码", () => {
  assert.doesNotMatch(source, /hud-output-hint/);
  assert.doesNotMatch(source, /outputsLimitHint/);
  assert.doesNotMatch(source, /const limit = Number\.isSafeInteger\(props\.limit\)/);
  const { zh, en } = hudClient().dictionaries[0];
  assert.equal(zh.outputsLimitHint, undefined);
  assert.equal(en.outputsLimitHint, undefined);
});

test("文案：团队图标的悬停说明在中英词典里成对存在", () => {
  const { zh, en } = hudClient().dictionaries[0];
  assert.equal(zh.sessionTeamBadge, "Agent Team");
  assert.equal(en.sessionTeamBadge, "Agent Team");
  assert.equal(zh.sessionTeamTitle, "本会话已开启智能体团队协作");
  assert.equal(en.sessionTeamTitle, "Agent teamwork is on for this session");
});

test("说明页：会话一节补团队图标说明，产物一节保持不变", () => {
  const { zh, en } = hudClient().dictionaries[0];
  assert.equal(typeof zh.guideSessionShowTeam, "string");
  assert.equal(typeof en.guideSessionShowTeam, "string");
  const sections = vm.runInNewContext(`${extractConst("GUIDE_SECTIONS")}\nGUIDE_SECTIONS;`);
  const session = sections.find((section) => section.key === "session");
  assert.ok(session.groups[0].items.includes("guideSessionShowTeam"), "会话一节要列出团队图标说明");
  const outputs = sections.find((section) => section.key === "outputs");
  assert.ok(outputs.groups[0].items.includes("guideOutputsShowOrder"), "产物一节仍描述排序与条数");
  assert.equal(outputs.groups[0].items.some((key) => /LimitHint/.test(key)), false, "产物一节不再引用截断提示");
});
