// dsh-awesome-hud — v0.27.0：会话刚压缩完时官方 projectedTokens 会被钳到 0（官方 dsh-context 同样显示 0 / 0.0%），
// 上下文进度条与占用比例改为回退到七类明细合计，不再整条变空；官方三段投影缺失时用宿主明细兜底。
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { hudClient, moduleOf, nodes, settled } from "./helpers/client-harness.mjs";

const source = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");

/** 抽取上下文模块的纯函数（与 context-cache.test.mjs 同一片段与最小词法环境）。 */
function loadContextHelpers() {
	const start = source.indexOf("// —— 上下文模块");
	const end = source.indexOf("// —— git 模块", start);
	assert.ok(start > 0 && end > start, "context module slice");
	const context = vm.createContext({
		t: (key) => ({
			contextCatSystem: "System prompt",
			contextCatTools: "Tool definitions",
			contextCatUser: "User messages",
			contextCatInject: "Injected content",
			contextCatSkill: "Skill injections",
			contextCatAssistant: "Messages",
			contextCatTool: "Tool results",
		}[key] ?? key),
		interpolate: (text, values) => String(text).replace(/\{(\w+)\}/g, (_, key) => values?.[key] ?? ""),
		hudStampValue: (stamp) => typeof stamp === "number" && Number.isFinite(stamp) ? stamp : null,
	});
	vm.runInContext(
		`${source.slice(start, end)}\nthis.helpers = { contextBreakdownParts, contextDetailOnlyParts, contextBarShowsSegments, formatCompactTokens, formatExactTokens };`,
		context,
	);
	return context.helpers;
}

/** 渲染当前会话的 ContextModule 节点树（与 context-cache.test.mjs 相同的面板入口）。 */
function renderContext(projectionValues, overrides = {}) {
	const client = hudClient({
		state: { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2, projectionValues } } },
		current: "sess",
		workspaces: [{ path: "/work/session", title: "session", updatedAt: 2, sessionIds: ["sess"] }],
	});
	const context = moduleOf(client.panel(), "ContextModule");
	return nodes(context.type({ ...context.props, ...overrides }));
}

const byClass = (tree, className) => tree.find((node) => node.props.className === className);

/** 压缩后的真实状态（取自会话 e6abc1f6 压缩后的官方投影）：projectedTokens 被钳到 0，但七类明细合计 54,528。 */
const COMPACTED_PRESSURE = { pressureTokens: 599533, projectedTokens: 0, contextWindow: 1000000 };
const COMPACTED_BREAKDOWN = { systemTokens: 17665, toolsTokens: 33152, messageTokens: 3711 };

test("contextBreakdownParts：官方 contextBreakdown 缺失时用宿主七类明细兜底（工具定义记 0）", () => {
	const { contextBreakdownParts } = loadContextHelpers();
	const detail = { available: true, tokens: { system: 17665, user: 0, inject: 3595, skill: 0, assistant: 116, tool: 0 } };
	const parts = JSON.parse(JSON.stringify(contextBreakdownParts(null, detail)));
	assert.deepEqual(parts.map((part) => part.label), ["System prompt", "Tool definitions", "User messages", "Injected content", "Skill injections", "Messages", "Tool results"]);
	assert.deepEqual(parts.map((part) => part.tokens), [17665, 0, 0, 3595, 0, 116, 0]);
	assert.equal(Math.round(parts.reduce((sum, part) => sum + part.percent, 0)), 100);
	assert.equal(parts[0].color, "var(--color-indigo-500, #6366f1)");
	// 没有可用明细时仍返回空数组，与旧行为一致。
	assert.equal(contextBreakdownParts(null, { available: false, tokens: detail.tokens }).length, 0);
	assert.equal(contextBreakdownParts(null, { available: true, tokens: { system: 0, user: 0 } }).length, 0);
	assert.equal(contextBreakdownParts(null).length, 0);
});

test("会话压缩后 projectedTokens 为 0：进度条与占用比例回退到七类明细合计，不再整条变空", () => {
	const tree = renderContext({ contextPressure: COMPACTED_PRESSURE, contextBreakdown: COMPACTED_BREAKDOWN });
	// 压缩后七类合计 54,528 / 1,000,000 = 5.4528%，进度条填充不再是 0%。
	const fill = byClass(tree, "hud-bar-fill");
	const expected = 54528 / 1000000 * 100;
	assert.ok(Math.abs(Number.parseFloat(fill.props.style.width) - expected) < 1e-6, `bar width ${fill.props.style.width}`);
	assert.equal(fill.props.style.background, "var(--dsw-alias-state-success-primary)");
	// 标题占用比例不再显示「—」，悬停 title 给出精确占用 / 上限。
	const count = byClass(tree, "hud-module-count hud-context-count");
	assert.notEqual(count.children[0], "—");
	assert.equal(count.props.title, "54,528 / 1,000,000");
});

test("会话压缩后悬停 / 始终分段：分段条按占用比例绘制，七类宽度按明细合计归一", () => {
	const tree = renderContext(
		{ contextPressure: COMPACTED_PRESSURE, contextBreakdown: COMPACTED_BREAKDOWN },
		{ settings: { barStyle: "segmented", showStats: true, showUsage: true, showBreakdown: false }, fold: false },
	);
	const segments = byClass(tree, "hud-context-segments");
	assert.ok(Math.abs(Number.parseFloat(segments.props.style.width) - 54528 / 1000000 * 100) < 1e-6);
	const children = segments.children.flat().filter((node) => node?.props?.className === "hud-context-segment");
	// 只有非零的三段参与绘制：system 17,665 / tools 33,152 / messages 3,711。
	assert.equal(children.length, 3);
	assert.deepEqual(children.map((node) => Math.round(Number.parseFloat(node.props.style.width) * 10) / 10), [32.4, 60.8, 6.8]);
});

test("官方 projectedTokens 正常时仍以官方占用为准，不被明细合计覆盖", () => {
	const tree = renderContext({
		contextPressure: { projectedTokens: 199000, contextWindow: 1000000 },
		contextBreakdown: { systemTokens: 2500, toolsTokens: 27600, messageTokens: 397000 },
	});
	assert.ok(Math.abs(Number.parseFloat(byClass(tree, "hud-bar-fill").props.style.width) - 19.9) < 1e-6);
	assert.equal(byClass(tree, "hud-module-count hud-context-count").props.title, "199,000 / 1,000,000");
});

test("有七类分段但缺少上下文窗口时：计数仍为「—」，分段条按满宽展示构成", () => {
	const tree = renderContext({ contextBreakdown: COMPACTED_BREAKDOWN });
	const count = byClass(tree, "hud-module-count hud-context-count");
	assert.equal(count.children[0], "—");
	assert.equal(byClass(tree, "hud-bar-fill").props.style.width, "0%");
	const segmented = renderContext({ contextBreakdown: COMPACTED_BREAKDOWN }, {
		settings: { barStyle: "segmented", showStats: true, showUsage: true, showBreakdown: false },
	});
	assert.equal(byClass(segmented, "hud-context-segments").props.style.width, "100%");
});

test("活动统计不被较早的慢响应回滚，切换会话也不会残留上个会话的数据", async () => {
	const pending = [];
	let poll;
	const client = hudClient({
		state: { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2 } } },
		current: "sess",
		workspaces: [{ path: "/work/session", title: "session", updatedAt: 2, sessionIds: ["sess"] }],
		respond: (call) => call.url.endsWith("/context/breakdown")
			? new Promise((resolve) => pending.push((n) => resolve({ ok: true, stats: { toolTally: { bash: n } } })))
			: { ok: true },
		globals: { setInterval(fn) { poll = fn; return 1; }, clearInterval() {} },
	});
	const context = moduleOf(client.panel(), "ContextModule");
	const render = client.mount(context);
	const toolCount = () => nodes(render()).find((node) => node.props?.className === "hud-context-activity-item"
		&& node.props["data-kind"] === "tools")?.children[0].children[0];
	render();
	const cleanup = client.effects.splice(0).find((effect) => String(effect).includes("context/breakdown"))();
	void poll();
	pending[1](2);
	await settled();
	assert.equal(toolCount(), "2");
	pending[0](1);
	await settled();
	assert.equal(toolCount(), "2");
	cleanup();
	context.props.sessionId = "other";
	assert.equal(toolCount(), undefined);
});

test("上下文活动统计：工具数取工具计数表合计，与悬停卡「工具调用 N 项 · M 次」的 M 一致", async () => {
	const stats = {
		toolTally: { bash: 225, read: 47, skill: 12, job_output: 10, cua: 9 },
		toolCalls: 303,
		programTally: { git: 120, node: 60 },
		commandRuns: 225,
		skillNames: ["official-plugins", "dsh-doc"],
	};
	const client = hudClient({
		state: { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2 } } },
		current: "sess",
		workspaces: [{ path: "/work/session", title: "session", updatedAt: 2, sessionIds: ["sess"] }],
		respond: (call) => (call.url.endsWith("/context/breakdown")
			? { ok: true, available: true, tokens: { system: 0, user: 0, inject: 0, skill: 0, assistant: 0, tool: 0 }, count: 0, stats, compacting: false }
			: { ok: true }),
		// 明细轮询 effect 会调用全局 setInterval；vm 沙箱默认只有 window.setInterval，这里补上全局桩。
		globals: { setInterval: () => 1, clearInterval: () => {} },
	});
	const context = moduleOf(client.panel(), "ContextModule");
	const render = client.mount(context);
	render();
	// 只执行拉取明细的 effect（vm 环境未提供全局 setInterval，轮询定时器不在此运行）。
	for (const effect of client.effects.splice(0)) if (String(effect).includes("context/breakdown")) effect();
	await settled();
	const tree = nodes(render());
	const activityValue = (kind) => {
		const item = tree.find((node) => node.props?.className === "hud-context-activity-item" && node.props["data-kind"] === kind);
		assert.ok(item, `缺少活动项 ${kind}`);
		return item.children[0].children[0];
	};
	// 工具数 = toolTally 合计 225+47+12+10+9 = 303（悬停卡标题的「次数」用同一合计）。
	assert.equal(activityValue("tools"), "303");
	// 命令数与悬停卡总计同为 commandRuns，技能数与悬停卡同为技能名数量。
	assert.equal(activityValue("commands"), "225");
	assert.equal(activityValue("skills"), "2");
	// 即使宿主下发的 toolCalls 偏小（旧版按 surface 计数），客户端仍以计数表合计为准。
	const legacy = hudClient({
		state: { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2 } } },
		current: "sess",
		workspaces: [{ path: "/work/session", title: "session", updatedAt: 2, sessionIds: ["sess"] }],
		respond: (call) => (call.url.endsWith("/context/breakdown")
			? { ok: true, available: true, tokens: {}, count: 0, stats: { ...stats, toolCalls: 126 }, compacting: false }
			: { ok: true }),
		globals: { setInterval: () => 1, clearInterval: () => {} },
	});
	const legacyContext = moduleOf(legacy.panel(), "ContextModule");
	const legacyRender = legacy.mount(legacyContext);
	legacyRender();
	for (const effect of legacy.effects.splice(0)) if (String(effect).includes("context/breakdown")) effect();
	await settled();
	const legacyTree = nodes(legacyRender());
	const legacyTools = legacyTree.find((node) => node.props?.className === "hud-context-activity-item" && node.props["data-kind"] === "tools");
	assert.equal(legacyTools.children[0].children[0], "303");
});


test("活动统计开关同时控制展开行与折叠提示，保留会话统计和用量", async () => {
	const client = hudClient({
		state: { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2 } } },
		current: "sess",
		workspaces: [{ path: "/work/session", title: "session", updatedAt: 2, sessionIds: ["sess"] }],
		respond: () => ({ ok: true, stats: { toolTally: { bash: 3 } } }),
		globals: { setInterval: () => 1, clearInterval: () => {}, innerWidth: 1200, innerHeight: 800 },
	});
	const context = moduleOf(client.panel(), "ContextModule");
	Object.assign(context.props, { stats: { turns: 3 }, usage: { outputTokens: 25 }, fold: false });
	const render = client.mount(context);
	render();
	for (const effect of client.effects.splice(0)) if (String(effect).includes("context/breakdown")) effect();
	await settled();
	const count = name => nodes(render()).filter(node => node.props?.className === name).length;
	assert.equal(count("hud-context-activity-item"), 4);
	context.props.settings = { showActivity: false };
	assert.equal(count("hud-context-activity"), 0);
	assert.equal(count("hud-context-stat"), 2);
	context.props.fold = true;
	const anchor = { closest: () => anchor, getBoundingClientRect: () => ({ left: 900, top: 100, width: 250, height: 24, right: 1150, bottom: 124 }) };
	byClass(nodes(render()), "hud-bar").props.onMouseEnter({ currentTarget: anchor });
	assert.equal(count("hud-context-tip-line"), 2);
	assert.equal(count("hud-context-tip-activity-item"), 0);
	context.props.settings = { showActivity: true };
	assert.equal(count("hud-context-tip-activity-item"), 4);
});
