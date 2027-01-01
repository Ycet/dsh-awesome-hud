// dsh-awesome-hud — v0.28.0：侧边对话模块回归
// 覆盖：默认顺序（子智能体上方）与迁移锚点、默认开关、资产与兜底图标、
// 官方活动排序/状态/时间口径、模块渲染与官方详情工厂复用、空列表自动隐藏。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Config, assetFileFor } from "../lib/index.js";
import {
  MODULE_KEYS, DEFAULT_MODULE_ORDER, defaultModuleOrder, defaultModules, defaultSettings,
  normalizeModuleOrder, normalizeSettings, sanitizeOrderPatch,
} from "../lib/settings.js";
import { clientSource as source, extractConst, extractFunction, hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const { zh, en } = hudClient().dictionaries[0];

const walk = (node) => {
  if (node === null || node === undefined) return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  if (typeof node !== "object") return [node];
  return [node, ...walk(node.props?.anchor), ...walk(node.children ?? [])];
};
const textOf = (node) => walk(node).filter((child) => typeof child === "string" || typeof child === "number").join("");

test("默认顺序与开关：sidechat 紧邻子智能体上方且默认启用", async () => {
  assert.ok(MODULE_KEYS.includes("sidechat"), "模块集合包含侧边对话");
  assert.equal(DEFAULT_MODULE_ORDER.indexOf("sidechat"), DEFAULT_MODULE_ORDER.indexOf("subagents") - 1, "默认位于子智能体上方");
  assert.deepEqual(defaultModuleOrder(), [...DEFAULT_MODULE_ORDER]);
  assert.equal(defaultModules().sidechat, true, "模块开关默认启用");
  assert.equal(defaultSettings().modules.sidechat, true);
  // 宿主设置读取与写侧也识别 sidechat 开关（旧设置缺该字段时按默认 true 补齐）。
  assert.equal(normalizeSettings({}).modules.sidechat, true);
  const { sanitizeModulesPatch } = await import("../lib/settings.js");
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizeModulesPatch({ sidechat: false }))), { patch: { sidechat: false }, changed: false });
  const hostSource = readFileSync(resolve(root, "lib/index.js"), "utf8");
  assert.match(hostSource, /sidechat: z\.boolean\(\)\.default\(true\),/, "宿主 Config schema 声明 sidechat 默认 true");
  // 折叠默认集包含 sidechat 且默认展开。
  const foldKeys = vm.runInNewContext(`${extractConst("FOLD_MODULE_KEYS")}\nFOLD_MODULE_KEYS;`);
  assert.ok(Array.from(foldKeys).includes("sidechat"));
  const defaults = vm.runInNewContext([
    extractFunction("defaultFoldMap"),
    "defaultFoldMap();",
  ].join("\n"));
  assert.equal(defaults.sidechat, false, "侧边对话默认展开");
  // 新建会话页白名单不包含侧边对话。
  const newSessionKeys = vm.runInNewContext(`${extractConst("NEW_SESSION_MODULE_KEYS")}\nNEW_SESSION_MODULE_KEYS;`);
  assert.equal(Array.from(newSessionKeys).includes("sidechat"), false, "新建会话页不展示");
});

test("旧顺序迁移：缺失 sidechat 时插到子智能体上方，已保存位置保留", () => {
  const legacyDefault = ["context", "balance", "outputs", "git", "subagents", "tasks", "plans", "note", "todo", "mcp", "plugins"];
  const migrated = normalizeModuleOrder(legacyDefault);
  assert.equal(migrated.length, MODULE_KEYS.length);
  assert.equal(migrated.indexOf("sidechat"), migrated.indexOf("subagents") - 1);
  assert.deepEqual(migrated.filter((key) => key !== "sidechat"), legacyDefault, "其余模块相对顺序保持不变");
  assert.deepEqual(sanitizeOrderPatch(legacyDefault).patch, migrated, "写侧与读侧一致");
  assert.deepEqual(normalizeSettings({ order: legacyDefault }).order, migrated);

  const custom = ["todo", "context", "subagents", "git"];
  const normalized = normalizeModuleOrder(custom);
  assert.equal(normalized.indexOf("sidechat"), normalized.indexOf("subagents") - 1, "插入到子智能体上方");
  assert.deepEqual(normalized.slice(0, normalized.indexOf("sidechat")), ["todo", "context"], "已保存的前置位置不动");

  // 用户已自定义 sidechat 的位置时原样保留。
  const explicit = ["sidechat", "todo", "note", "mcp", "plans", "tasks", "subagents", "git", "outputs", "balance", "context", "plugins"];
  assert.deepEqual(normalizeModuleOrder(explicit), explicit);
  assert.deepEqual(normalizeModuleOrder(normalizeModuleOrder(legacyDefault)), migrated, "迁移幂等");
});

test("图标资产：sidechat.svg 已放行且使用官方侧边对话 queue-outline 图标", () => {
  const file = resolve(root, "assets/icons/sidechat.svg");
  assert.equal(existsSync(file), true);
  const asset = assetFileFor("sidechat.svg");
  assert.equal(asset.contentType, "image/svg+xml");
  assert.ok(asset.path.endsWith("/assets/icons/sidechat.svg"));
  const svg = readFileSync(file, "utf8");
  assert.match(svg, /viewBox="0 0 16 16"/);
  assert.match(svg, /stroke-width="1"/);
  assert.match(svg, /d="M5 6\.75H11"/, "官方图标第一条文字线");
  assert.match(svg, /d="M5 9H8"/, "官方图标第二条文字线");
  assert.match(svg, /M2\.37067 11\.2497/, "官方气泡轮廓");
  assert.doesNotMatch(svg, /M14 9a2 2/, "不再使用双气泡图标");
  assert.match(source, /\bsidechat:\s*`<svg/ , "客户端内联兜底图标存在");
  const fallbackStart = source.indexOf("sidechat: `<svg");
  const fallback = source.slice(fallbackStart, source.indexOf("</svg>", fallbackStart) + 6);
  assert.equal((fallback.match(/<path/g) ?? []).length, 3, "兜底图标含官方图标的三条路径");
  assert.match(fallback, /M5 6\.75H11/);
  assert.match(fallback, /M2\.37067 11\.2497/);
  assert.match(fallback, /stroke="currentColor"/, "跟随主题色");
  assert.doesNotMatch(fallback, /M14 9a2 2/, "兜底不再使用双气泡图标");
});

test("官方活动口径：排序、状态与时间文案", () => {
  const context = vm.createContext({
    Number, Math, Date,
    t: (key) => zh[key] ?? key,
    interpolate: (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? ""),
    officialControl: () => null,
  });
  vm.runInContext([
    extractFunction("hudRelativeTime"),
    extractFunction("orderedSidechatItems"),
    extractFunction("sidechatStatusOf"),
    extractFunction("sidechatDurationLabel"),
    extractFunction("sidechatRelativeLabel"),
    extractFunction("sidechatRowTime"),
    "this.api = { orderedSidechatItems, sidechatStatusOf, sidechatDurationLabel, sidechatRowTime };",
  ].join("\n"), context);
  const { orderedSidechatItems, sidechatStatusOf, sidechatRowTime } = context.api;
  const now = 1_700_000_000_000;
  const items = [
    { id: "done-old", status: "done", time: now - 3 * 3600 * 1000 },
    { id: "attention", status: "attention", time: now - 5 * 60 * 1000 },
    { id: "running", status: "running", time: now - 65 * 1000 },
    { id: "done-new", status: "done", time: now - 3600 * 1000 },
  ];
  const copy = [...items];
  const ordered = orderedSidechatItems(items);
  assert.deepEqual(JSON.parse(JSON.stringify(ordered.map((item) => item.id))), ["attention", "running", "done-new", "done-old"], "进行中在前、已结束在后，组内时间倒序");
  assert.deepEqual(items.map((item) => item.id), copy.map((item) => item.id), "排序不改写原数组");
  assert.equal(sidechatStatusOf("attention"), "attention");
  assert.equal(sidechatStatusOf("running"), "running");
  assert.equal(sidechatStatusOf("waiting"), "running");
  assert.equal(sidechatStatusOf("done"), "done");
  assert.equal(sidechatRowTime({ status: "running", time: now - 65 * 1000 }, now), "1分5秒");
  assert.equal(sidechatRowTime({ status: "running", time: now - (2 * 24 + 3) * 3600 * 1000 }, now), "2天3小时");
  assert.equal(sidechatRowTime({ status: "done", time: now - 2 * 3600 * 1000 }, now), "2小时前");
  assert.equal(sidechatRowTime({ status: "done", time: now - 30 * 1000 }, now), "刚刚");
  assert.equal(sidechatRowTime({ status: "attention", time: now - 5000 }, now), undefined, "attention 不显示时间");
  assert.equal(sidechatRowTime({ status: "done", time: "literal" }, now), "literal", "字符串时间原样返回");
  assert.equal(sidechatRowTime({ status: "done" }, now), undefined);
  // 英文口径用同一组字典键。
  const enContext = vm.createContext({ Number, Math, Date, t: (key) => en[key] ?? key, interpolate: (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? ""), officialControl: () => null });
  vm.runInContext([extractFunction("hudRelativeTime"), extractFunction("sidechatDurationLabel"), extractFunction("sidechatRelativeLabel"), extractFunction("sidechatRowTime"), "this.api = { sidechatRowTime };"].join("\n"), enContext);
  assert.equal(enContext.api.sidechatRowTime({ status: "running", time: now - 120 * 1000 }, now), "2m 0s");
  assert.equal(enContext.api.sidechatRowTime({ status: "done", time: now - 17 * 3600 * 1000 }, now), "17h ago");
});

function makeComponentSandbox(controls, extra = {}) {
  const slots = [];
  let cursor = 0;
  const useState = (initial) => {
    const index = cursor;
    cursor += 1;
    if (index >= slots.length) slots[index] = index === 0 && controls.expanded === true ? true : (typeof initial === "function" ? initial() : initial);
    const set = (next) => {
      const value = typeof next === "function" ? next(slots[index]) : next;
      slots[index] = value;
      controls.next = value;
    };
    return [slots[index], set];
  };
  return vm.createContext({
    Set, Map, Number, Math, JSON, Date,
    react: {
      useState,
      useRef: () => ({ current: null }),
      useEffect: () => undefined,
      createElement: (type, props, ...children) => ({
        type: typeof type === "string" ? type : type?.name ?? String(type),
        props: props ?? {},
        children,
      }),
    },
    ModuleHead: (props) => ({ type: "ModuleHead", props, children: [] }),
    useHoverCardLayout: () => ({ side: "start", gap: 22 }),
    activityStatusIcon: (status, label) => ({ type: "status", status, label, children: [] }),
    activityTrailingIcon: () => ({ type: "trailing", props: {}, children: [] }),
    HudHoverCard: (props) => ({ type: "HudHoverCard", props, children: [props.anchor] }),
    hudHoverCardContent: (info) => ({ type: "fallback", info, children: [] }),
    officialControl: () => null,
    t: (key) => zh[key] ?? key,
    interpolate: (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? ""),
    ...extra,
  });
}

function loadSidechatsModule(context) {
  vm.runInContext([
    extractConst("LIST_PREVIEW_COUNT"),
    extractFunction("previewListRows"),
    extractFunction("listMoreButton"),
    extractFunction("hudRelativeTime"),
    extractFunction("orderedSidechatItems"),
    extractFunction("sidechatStatusOf"),
    extractFunction("sidechatDurationLabel"),
    extractFunction("sidechatRelativeLabel"),
    extractFunction("sidechatRowTime"),
    extractFunction("sidechatHoverDetails"),
    extractFunction("SidechatsModule"),
    "this.SidechatsModule = SidechatsModule;",
  ].join("\n"), context);
  return context.SidechatsModule;
}

test("组件：状态/时间/默认三条/官方详情工厂与回退/点击行打开", () => {
  const opened = [];
  const factoryCalls = [];
  const now = Date.now();
  const items = [
    { id: "s1", status: "done", text: "侧边一", time: now - 2 * 3600 * 1000, details: { title: "侧边一" }, action: { kind: "goto", onClick: () => opened.push("s1") } },
    { id: "s2", status: "running", text: "侧边二", time: now - 65 * 1000, details: { title: "侧边二" }, action: { kind: "goto", onClick: () => opened.push("s2") } },
    { id: "s3", status: "attention", text: "侧边三", time: now - 5000, details: { title: "侧边三" }, action: { kind: "goto", onClick: () => opened.push("s3") } },
    { id: "s4", status: "done", text: "侧边四", time: now - 3600 * 1000, details: { title: "侧边四" }, action: { kind: "goto", onClick: () => opened.push("s4") } },
    { id: "s5", status: "done", text: "侧边五", time: now - 60 * 1000, details: { title: "侧边五" }, action: { kind: "goto", onClick: () => opened.push("s5") } },
  ];
  const controls = {};
  const context = makeComponentSandbox(controls);
  const SidechatsModule = loadSidechatsModule(context);
  const factory = (name, props, options) => { factoryCalls.push({ name, props, options }); return { type: "official-details", props, children: [] }; };
  const tree = SidechatsModule({ items, fold: false, onFoldChange: () => {}, renderFactorySlot: factory });
  const head = walk(tree).find((node) => node.type === "ModuleHead");
  assert.equal(head.props.icon, "sidechat", "标题行图标为双气泡 sidechat");
  assert.equal(head.props.title, "侧边对话");
  assert.equal(head.props.countText, "5");
  const rows = walk(tree).filter((node) => node.type === "button" && node.props.className === "hud-subagent-row hud-sidechat-row");
  assert.equal(rows.length, 3, "默认只显示前三条");
  // 排序：attention → running → done（新到旧），前三条为 s3, s2, s5
  assert.deepEqual(rows.map((row) => textOf(row).includes("侧边三") ? "s3" : textOf(row).includes("侧边二") ? "s2" : "s5"), ["s3", "s2", "s5"]);
  const rowTexts = rows.map((row) => textOf(row));
  // 状态图标以 props 传递（aria-label 由 activityStatusIcon 提供），行文本只含标题与时间。
  const glyphs = rows.map((row) => row.children.find((child) => child?.type === "status"));
  assert.equal(glyphs[0].status, "attention", "attention 状态图标");
  assert.equal(glyphs[0].label, "需要处理", "attention 状态文案");
  assert.doesNotMatch(rowTexts[0], /分钟|小时|刚刚/, "attention 不显示时间");
  assert.equal(glyphs[1].status, "running");
  assert.equal(glyphs[1].label, "运行中");
  assert.match(rowTexts[1], /1分/, "运行中显示用时");
  assert.equal(glyphs[2].status, "done");
  assert.equal(glyphs[2].label, "已完成");
  assert.match(rowTexts[2], /分钟前/, "已完成显示相对时间");
  // 点击行触发官方 action.onClick
  rows[0].props.onClick();
  rows[1].props.onClick();
  assert.deepEqual(opened, ["s3", "s2"]);
  // 官方详情工厂：conversation.session.panel.details，携带标题/状态/时间与回退
  assert.equal(factoryCalls.length, 3);
  assert.ok(factoryCalls.every((call) => call.name === "conversation.session.panel.details"));
  assert.equal(factoryCalls[0].props.title, "侧边三");
  assert.equal(factoryCalls[0].props.status.label, "需要处理");
  assert.equal(factoryCalls[0].props.status.time, undefined);
  assert.ok(factoryCalls[0].props.statusIcon);
  assert.ok(factoryCalls[0].options.fallback, "提供本地兜底内容");
  assert.equal(factoryCalls[1].props.status.label, "运行中");
  assert.ok(factoryCalls[1].props.status.time);
  // 悬停框复用 HudHoverCard + 200ms
  const cards = walk(tree).filter((node) => node.type === "HudHoverCard");
  assert.equal(cards.length, 3);
  assert.ok(cards.every((card) => card.props.openDelayMs === 200));
  // 展开其余
  const more = walk(tree).find((node) => node.type === "button" && node.props.className === "hud-list-more");
  assert.match(textOf(more), /展开其余 2 个侧边对话/);
  more.props.onClick();
  assert.equal(controls.next, true, "点击展开全部");
  // 展开态渲染全部 5 条
  const openContext = makeComponentSandbox({ expanded: true });
  const OpenModule = loadSidechatsModule(openContext);
  const expanded = OpenModule({ items, fold: false, onFoldChange: () => {}, renderFactorySlot: factory });
  assert.equal(walk(expanded).filter((node) => node.type === "button" && node.props.className === "hud-subagent-row hud-sidechat-row").length, 5);
  // 无官方工厂时回退本地内容
  const fallbackTree = SidechatsModule({ items: items.slice(0, 1), fold: false, onFoldChange: () => {} });
  const fallbackCard = walk(fallbackTree).find((node) => node.type === "HudHoverCard");
  assert.equal(fallbackCard.props.content.type, "fallback");
  // 折叠态不渲染行
  const folded = SidechatsModule({ items, fold: true, onFoldChange: () => {} });
  assert.equal(walk(folded).filter((node) => node.type === "button" && node.props.className === "hud-subagent-row hud-sidechat-row").length, 0);
  assert.equal(walk(folded).find((node) => node.type === "ModuleHead").props.fold, true);
});

test("面板接线：有侧边对话才渲染模块，空列表与折叠/新建页自动隐藏", () => {
  const makeHub = (itemsBySession) => {
    const snapshot = new Map(Object.entries(itemsBySession).map(([sid, items]) => [sid, new Map([["sidechat", items]])]));
    return { items: { getSnapshot: () => snapshot, subscribe: () => () => {} }, hold: () => () => {} };
  };
  const items = [{ id: "sc1", status: "done", text: "侧边一", time: Date.now() - 60 * 1000, action: { kind: "goto", onClick: () => {} } }];
  const base = {
    current: "s1",
    state: { current: "s1", byId: { s1: { cwd: "/tmp/ws" } } },
    storage: { "dsh-awesome-hud:open": JSON.stringify({ s1: "1" }) },
    language: "zh",
  };
  // 空列表：模块不渲染
  const empty = hudClient({ ...base, extraServices: { sessionPanelActivities: makeHub({}) } });
  assert.equal(moduleOf(empty.panel(), "SidechatsModule"), undefined, "没有侧边对话时不渲染模块");
  // 有数据：渲染并传递官方条目
  const client = hudClient({ ...base, extraServices: { sessionPanelActivities: makeHub({ s1: items }) } });
  const module = moduleOf(client.panel(), "SidechatsModule");
  assert.ok(module, "存在侧边对话时渲染模块");
  assert.equal(module.props.items, items, "直接使用官方活动快照条目");
  assert.equal(module.props.fold, false, "默认展开");
  // 折叠记忆：当前会话折叠后仍渲染模块标题行，仅隐藏列表（fold=true）。
  const folded = hudClient({ ...base, storage: { ...base.storage, "dsh-awesome-hud:folds:v2": JSON.stringify({ sessions: { s1: { sidechat: true } }, order: ["s1"] }) }, extraServices: { sessionPanelActivities: makeHub({ s1: items }) } });
  const foldedModule = moduleOf(folded.panel(), "SidechatsModule");
  assert.ok(foldedModule, "折叠后模块标题行保留");
  assert.equal(foldedModule.props.fold, true, "按会话读取折叠状态");
  // 官方活动服务缺失：隐藏且不抛错
  const missingHub = hudClient({ ...base });
  assert.equal(moduleOf(missingHub.panel(), "SidechatsModule"), undefined, "官方服务缺失时静默隐藏");
});

test("双语字典与说明页接线：键成对且说明页有侧边对话小节", () => {
  assert.equal(zh.sidechatModule, "侧边对话", "中文标题为侧边对话");
  assert.equal(en.sidechatModule, "Side conversations", "英文标题为 Side conversations");
  for (const key of ["sidechatModule", "sidechatRunning", "sidechatAttention", "sidechatDone", "sidechatExpandRest",
    "sidechatRelativeNow", "sidechatRelativeMinutes", "sidechatRelativeHours", "sidechatRelativeDays", "sidechatRelativeMonths", "sidechatRelativeYears",
    "sidechatDurationSeconds", "sidechatDurationMinutes", "sidechatDurationHours", "sidechatDurationDays",
    "guideSidechatTitle", "guideSidechatSummary", "guideSidechatShowList", "guideSidechatShowState", "guideSidechatHover", "guideSidechatOpen", "guideSidechatOnly",
    "changelog0280SidechatModule", "changelog0280SidechatHover"]) {
    assert.equal(typeof zh[key], "string", `${key} 需要中文`);
    assert.equal(typeof en[key], "string", `${key} 需要英文`);
  }
  const sections = vm.runInNewContext(`${extractConst("GUIDE_SECTIONS")}\nGUIDE_SECTIONS;`);
  const sidechatSection = Array.from(sections).find((section) => section.key === "sidechat");
  assert.ok(sidechatSection, "说明页包含侧边对话小节");
  const subagentsIndex = Array.from(sections).findIndex((section) => section.key === "subagents");
  assert.equal(Array.from(sections).indexOf(sidechatSection), subagentsIndex - 1, "位于子智能体小节上方");
  assert.deepEqual(Array.from(sidechatSection.groups).map((group) => group.key), ["module"]);
});
