// 模型与思考等级分别显示，颜色沿用提供商声明的等级顺序。
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { extractFunction } from "./helpers/client-harness.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = await readFile(join(root, "lib/client.js"), "utf8");

const MODEL = "deepseek-v4.1-flash";

/** DeepSeek 适配器实际声明的档位顺序（含 Off），以及它的默认档位。 */
const DEEPSEEK_GROUPS = [{
  id: "deepseek",
  name: "DeepSeek",
  models: [{
    id: MODEL,
    name: "DeepSeek V4.1 Flash",
    reasoning: {
      efforts: [
        { id: "off", name: "Off" },
        { id: "low", name: "Low" },
        { id: "high", name: "High" },
        { id: "max", name: "Max" },
      ],
      defaultEffort: "high",
    },
  }],
}];

/** 只有 Off 一档（连接配置 thinking:"disabled"）与完全没有思考能力的模型。 */
const OFF_ONLY_GROUPS = [{ id: "deepseek", name: "DeepSeek", models: [{ id: "off-only", name: "Off Only", reasoning: { efforts: [{ id: "off", name: "Off" }], defaultEffort: "off" } }] }];
const PLAIN_GROUPS = [{ id: "plain", name: "Plain", models: [{ id: "plain-model", name: "Plain Model" }] }];

/** 在沙箱里加载 resolveModelInfo，注入与中英词典一致的Default 文案。 */
function loadBadge() {
  const context = vm.createContext({});
  vm.runInContext(extractFunction("resolveModelInfo"), context);
  return (selection, groups) => JSON.parse(JSON.stringify(context.resolveModelInfo(selection, groups, translate)));
}

/** 与中英词典一致的文案桩：Default 固定英文。 */
const translate = (key) => ({ sessionEffortDefault: "Default" }[key] ?? key);

const badge = loadBadge();
const select = (reasoningEffort) => ({ provider: "deepseek", model: MODEL, ...(reasoningEffort === undefined ? {} : { reasoningEffort }) });

test("无会话或选择为空时不渲染模型信息", () => {
  assert.equal(badge(null, DEEPSEEK_GROUPS), null);
  assert.equal(badge(undefined, DEEPSEEK_GROUPS), null);
});

test("最高档为紫色档位，最低启用档为灰色，中间档为蓝色", () => {
  assert.deepEqual(badge(select("max"), DEEPSEEK_GROUPS), { model: MODEL, effort: "Max", level: "high" });
  assert.deepEqual(badge(select("low"), DEEPSEEK_GROUPS), { model: MODEL, effort: "Low", level: "low" });
  // High 既不是最低也不是最高 → 蓝色档（mid）。
  assert.deepEqual(badge(select("high"), DEEPSEEK_GROUPS), { model: MODEL, effort: "High", level: "mid" });
});

test("关闭思考只显示模型名，并按关闭态着色", () => {
  assert.deepEqual(badge(select("off"), DEEPSEEK_GROUPS), { model: MODEL, effort: null, level: "off" });
  // 只有 Off 一档：视为关闭思考。
  assert.deepEqual(badge({ provider: "deepseek", model: "off-only", reasoningEffort: "off" }, OFF_ONLY_GROUPS), { model: "off-only", effort: null, level: "off" });
  assert.deepEqual(badge({ provider: "deepseek", model: "off-only" }, OFF_ONLY_GROUPS), { model: "off-only", effort: null, level: "off" });
});

test("未存等级显示 Default，按默认档着色", () => {
  assert.deepEqual(badge(select(""), DEEPSEEK_GROUPS), { model: MODEL, effort: "Default", level: "default" });
  assert.deepEqual(badge({ provider: "deepseek", model: MODEL }, DEEPSEEK_GROUPS), { model: MODEL, effort: "Default", level: "default" });
});

test("模型没有思考元数据时只显示模型名", () => {
  assert.deepEqual(badge({ provider: "plain", model: "plain-model" }, PLAIN_GROUPS), { model: "plain-model", effort: null, level: "off" });
});

test("存了目录里已不存在的档位时保留原始 id，按普通档着色", () => {
  assert.deepEqual(badge(select("ultra"), DEEPSEEK_GROUPS), { model: MODEL, effort: "ultra", level: "mid" });
});

test("Off 的别名（none / disabled）同样视为关闭思考", () => {
  const groups = [{ id: "x", name: "X", models: [{ id: "m", name: "M", reasoning: { efforts: [{ id: "none", name: "None" }, { id: "low", name: "Low" }] } }] }];
  assert.deepEqual(badge({ provider: "x", model: "m", reasoningEffort: "none" }, groups), { model: "m", effort: null, level: "off" });
  assert.deepEqual(badge({ provider: "x", model: "m", reasoningEffort: "low" }, groups), { model: "m", effort: "Low", level: "low" });
});

test("等级配色不再依赖胶囊，长模型名保留省略和提示", () => {
  assert.match(source, /\.hud-model-text\{color:inherit;font-weight:600\}/);
  assert.match(source, /\.hud-model-team-icon\{[^}]*color:inherit/);
  assert.match(source, /\.hud-model-provider,\.hud-model-text,\.hud-model-effort\{min-width:0;overflow:hidden;text-overflow:ellipsis/);
  assert.doesNotMatch(source, /hud-model-chip|hud-model-dot/);
});

test("含冒号的模型 ID 原样保留，档位单独返回", () => {
  const model = "vendor:flash:1";
  const groups = [{ id: "deepseek", models: [{ ...DEEPSEEK_GROUPS[0].models[0], id: model }] }];
  assert.deepEqual(badge({ ...select("max"), model }, groups), { model, effort: "Max", level: "high" });
});

test("面板使用模型目录与提供商配置", () => {
  assert.match(source, /modelInfo: resolveModelInfo\(selection, modelSnapshot\.groups \?\? \[\], t\)/);
  assert.match(source, /"data-level": info\?\.level/);
});

test("中英文都保留 Default，关闭思考时不显示等级", async () => {
  const { hudClient } = await import("./helpers/client-harness.mjs");
  const { zh, en } = hudClient().dictionaries[0];
  const context = vm.createContext({});
  vm.runInContext(extractFunction("resolveModelInfo"), context);
  for (const dict of [zh, en]) {
    const read = id => context.resolveModelInfo(select(id), DEEPSEEK_GROUPS, key => dict[key]);
    assert.equal(read(undefined).effort, "Default");
    assert.equal(read("max").effort, "Max");
    assert.equal(read("off").effort, null);
  }
});
