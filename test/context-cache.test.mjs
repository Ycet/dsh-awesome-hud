import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";

const source = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");

function loadContextHelpers() {
	const start = source.indexOf("// —— 上下文模块");
	const end = source.indexOf("// —— git 模块", start);
	assert.ok(start > 0 && end > start, "context module slice");
	const context = vm.createContext({
		t: (key) => ({
			contextDurationSeconds: "{seconds}s",
			contextDurationMinutes: "{minutes}m{seconds}s",
			contextStatsLlmTime: "Model time",
			contextStatsToolTime: "Tool time",
			contextStatsTtft: "TTFT average",
			contextStatsTps: "Output speed (TPS)",
			contextUsageCacheHit: "Cache hit",
			contextUsageUncached: "Uncached input",
			contextUsageCacheRead: "Cache read",
			contextUsageCacheWrite: "Cache write",
			contextUsageOutput: "Output",
			contextUsageLine: "{total} tok · cache hit {percent}%",
			contextUsageLineNoCache: "{total} tok",
			contextCatSystem: "System prompt",
			contextCatTools: "Tool definitions",
			contextCatUser: "User messages",
			contextCatInject: "Injected content",
			contextCatSkill: "Skill injections",
			contextCatAssistant: "Messages",
			contextCatTool: "Tool results",
		}[key] ?? key),
		interpolate: (text, values) => String(text).replace(/\{(\w+)\}/g, (_, key) => values?.[key] ?? ""),
		hudStampValue: (stamp) => typeof stamp === "number" && Number.isFinite(stamp) ? stamp
			: typeof stamp === "string" && stamp !== "" && Number.isFinite(Date.parse(stamp)) ? Date.parse(stamp) : null,
	});
	vm.runInContext(
		`${source.slice(start, end)}\nthis.helpers = { formatCompactTokens, formatExactTokens, contextBreakdownParts, contextBarShowsSegments, scaleContextMessageTokens, contextStatsSpeed, contextStatsRows, contextUsageRows, contextUsageLine, formatDurationMs, contextTallyColor, contextTallyRows, contextAgentItems };`,
		context,
	);
	return context.helpers;
}

test("上下文紧凑数字：K/M 与官方格式一致", () => {
	const { formatCompactTokens } = loadContextHelpers();
	assert.equal(formatCompactTokens(999), "999");
	assert.equal(formatCompactTokens(2500), "2.5K");
	assert.equal(formatCompactTokens(27600), "27.6K");
	assert.equal(formatCompactTokens(199000), "199K");
	assert.equal(formatCompactTokens(500000), "500K");
	assert.equal(formatCompactTokens(1048576), "1M");
	assert.equal(formatCompactTokens(226327021), "226M");
});

test("contextBreakdown 三段：颜色与 dsh-context 一致（System prompt 靛 / Tool definitions 琥珀 / Messages 蓝）", () => {
	const { contextBreakdownParts } = loadContextHelpers();
	const parts = JSON.parse(JSON.stringify(contextBreakdownParts({ systemTokens: 2500, toolsTokens: 27600, messageTokens: 397000 })));
	assert.deepEqual(parts.map((part) => part.label), ["System prompt", "Tool definitions", "Messages"]);
	assert.ok(parts[0].color.includes("--color-indigo-500"));
	assert.ok(parts[1].color.includes("--color-amber-500"));
	assert.ok(parts[2].color.includes("--color-blue-500"));
	assert.equal(Math.round(parts.reduce((sum, part) => sum + part.percent, 0)), 100);
	assert.equal(contextBreakdownParts(null).length, 0);
	assert.equal(contextBreakdownParts({ systemTokens: 0, toolsTokens: 0, messageTokens: 0 }).length, 0);
});

test("contextBreakdown 七类（v0.21.6）：官方三段 + 宿主五类明细，占比合计 100", () => {
	const { contextBreakdownParts } = loadContextHelpers();
	const detail = {
		available: true,
		tokens: { user: 400, inject: 800, skill: 1600, assistant: 24000, tool: 32000 },
	};
	const parts = JSON.parse(JSON.stringify(contextBreakdownParts({ systemTokens: 2500, toolsTokens: 27600, messageTokens: 58800 }, detail)));
	assert.deepEqual(parts.map((part) => part.label), ["System prompt", "Tool definitions", "User messages", "Injected content", "Skill injections", "Messages", "Tool results"]);
	// 五类消息之和必须等于官方 messageTokens。
	const messageSum = parts.slice(2).reduce((sum, part) => sum + part.tokens, 0);
	assert.equal(messageSum, 58800);
	assert.equal(Math.round(parts.reduce((sum, part) => sum + part.percent, 0)), 100);
	// 七类颜色逐项对齐 dsh-context 的配色。
	assert.deepEqual(parts.map((part) => part.color), [
		"var(--color-indigo-500, #6366f1)",
		"var(--color-amber-500, #f59e0b)",
		"var(--color-green-500, #22c55e)",
		"var(--color-purple-500, #a855f7)",
		"var(--color-orange-500, #f97316)",
		"var(--color-blue-500, #3b82f6)",
		"var(--color-teal-500, #14b8a6)",
	]);
	// 无明细或明细不可用时退回三段。
	assert.equal(contextBreakdownParts({ systemTokens: 1, toolsTokens: 1, messageTokens: 1 }).length, 3);
	assert.equal(contextBreakdownParts({ systemTokens: 1, toolsTokens: 1, messageTokens: 1 }, { available: false }).length, 3);
});

test("scaleContextMessageTokens：余数补给最大的一类且不出现负数", () => {
	const { scaleContextMessageTokens } = loadContextHelpers();
	const scaled = JSON.parse(JSON.stringify(scaleContextMessageTokens({ user: 1, inject: 1, skill: 1, assistant: 1, tool: 1 }, 100)));
	assert.equal(Object.values(scaled).reduce((sum, value) => sum + value, 0), 100);
	assert.equal(Object.values(scaled).every((value) => value >= 0), true);
	assert.equal(scaleContextMessageTokens(null, 100), null);
	assert.equal(scaleContextMessageTokens({ user: 0 }, 100), null);
	// v0.23.2：官方 messageTokens 暂不可用（0）时用明细自身合计兜底，仍返回五类。
	const fallback = scaleContextMessageTokens({ user: 10 }, 0);
	assert.deepEqual(JSON.parse(JSON.stringify(fallback)), { user: 10, inject: 0, skill: 0, assistant: 0, tool: 0 });
});

test("contextBreakdown 七类（v0.23.2）：官方 messageTokens 为 0 时明细仍展示七类", () => {
	const { contextBreakdownParts } = loadContextHelpers();
	const detail = { available: true, tokens: { user: 400, inject: 800, skill: 1600, assistant: 24000, tool: 32000 } };
	const parts = JSON.parse(JSON.stringify(contextBreakdownParts({ systemTokens: 2500, toolsTokens: 27600, messageTokens: 0 }, detail)));
	assert.equal(parts.length, 7, "官方消息总量缺失时也用明细自身合计，不能退回三段");
	assert.deepEqual(parts.map((part) => part.label), ["System prompt", "Tool definitions", "User messages", "Injected content", "Skill injections", "Messages", "Tool results"]);
	assert.equal(parts.slice(2).reduce((sum, part) => sum + part.tokens, 0), 58800);
	assert.equal(Math.round(parts.reduce((sum, part) => sum + part.percent, 0)), 100);
});

test("上下文活动统计：工具/命令排行前 5 项、其余数量与 dsh-context 哈希配色", () => {
	const { contextTallyRows, contextTallyColor } = loadContextHelpers();
	const rows = contextTallyRows({ bash: 209, run_code: 205, terminal_read: 74, terminal_send: 25, cua: 19, read: 8, edit: 2 });
	assert.equal(rows.items, 7);
	assert.equal(rows.total, 542);
	assert.deepEqual(JSON.parse(JSON.stringify(rows.rows.map((row) => [row.name, row.n]))), [["bash", 209], ["run_code", 205], ["terminal_read", 74], ["terminal_send", 25], ["cua", 19]]);
	assert.equal(rows.rest, 2);
	assert.equal(contextTallyColor("bash"), contextTallyColor("bash"), "同名工具颜色稳定");
	assert.equal(contextTallyColor("bash").includes("--color-"), true);
	assert.deepEqual(JSON.parse(JSON.stringify(contextTallyRows(undefined))), { items: 0, total: 0, rows: [], rest: 0 });
	// 命令卡总计必须是命令执行次数（与统计行一致），不是各程序出现次数之和。
	const commands = JSON.parse(JSON.stringify(contextTallyRows({ echo: 1532, git: 604, head: 100 }, 542)));
	assert.equal(commands.total, 542);
	assert.equal(commands.items, 3);
	assert.deepEqual(commands.rows.map((row) => row.name), ["echo", "git", "head"]);
});

test("上下文子 Agent 悬停卡：复用 HUD 子代理列表并按运行中、更新时间排序", () => {
	const { contextAgentItems } = loadContextHelpers();
	const items = contextAgentItems([
		{ id: "child-1", label: "交接文档", activity: "running", createdAt: 100 },
		{ id: "child-2", label: null, activity: "done", createdAt: 200 },
		{ id: "child-3", label: "最新完成", activity: "done", createdAt: 400 },
	], { "child-2": { title: "调研子代理", updatedAt: 1_700_000_000_000 } });
	assert.deepEqual(JSON.parse(JSON.stringify(items)), [
		{ id: "child-1", label: "交接文档", running: true, updatedAt: 100 },
		{ id: "child-2", label: "调研子代理", running: false, updatedAt: 1_700_000_000_000 },
		{ id: "child-3", label: "最新完成", running: false, updatedAt: 400 },
	]);
	assert.deepEqual(JSON.parse(JSON.stringify(contextAgentItems(null, null))), []);
});

test("会话统计与 Token 用量：格式化时长、TTFT、TPS、精确 token 数与缓存命中", () => {
	const helpers = loadContextHelpers();
	const stats = { turns: 19, steps: 781, llmMs: 6435000, toolMs: 587000, ttftMs: 4400, ttftSteps: 1, decodeMs: 10000, decodeTokens: 1750 };
	const speed = helpers.contextStatsSpeed(stats);
	assert.equal(speed, 175);
	const statsRows = JSON.parse(JSON.stringify(helpers.contextStatsRows(stats, speed)));
	assert.deepEqual(statsRows.map((row) => row.label), ["Model time", "Tool time", "TTFT average", "Output speed (TPS)"]);
	assert.deepEqual(statsRows.map((row) => row.value), ["107m15s", "9m47s", "4.4s", "175 tok/s"]);

	const usage = { uncachedInputTokens: 2223544, cacheReadTokens: 223577472, cacheWriteTokens: 0, outputTokens: 526005 };
	const usageRows = JSON.parse(JSON.stringify(helpers.contextUsageRows(usage, "99.0")));
	assert.deepEqual(usageRows.map((row) => row.label), ["Cache hit", "Uncached input", "Cache read", "Output"]);
	assert.deepEqual(usageRows.map((row) => row.value), ["99%", "2,223,544 tok", "223,577,472 tok", "526,005 tok"]);
	assert.equal(helpers.contextUsageLine(usage, "99.0"), "226M tok · cache hit 99%");
	assert.equal(helpers.contextUsageLine(usage, null), "226M tok");
});

test("上下文模块接线：标题、占用格式、分段进度条、统计行与设置", () => {
	assert.match(source, /contextModule: "上下文"/);
	assert.match(source, /contextModule: "Context"/);
	assert.match(source, /contextOccupancy: "\{used\} \/ \{limit\}（\{percent\}%）"/);
	assert.match(source, /className: "hud-module-count hud-context-count"/);
	assert.match(source, /className: "hud-context-segments"/);
	assert.match(source, /className: "hud-context-segment"/);
	assert.match(source, /className: "hud-context-stat"/);
	assert.match(source, /className: "hud-context-activity"/);
	assert.match(source, /className: "hud-context-activity-item"/);
	// 英文活动统计四项共用同一行和字号。
	assert.match(source, /contextActivityAgents: "subagents"/);
	assert.match(source, /contextTipAgentsTitle: "Subagents"/);
	assert.match(source, /activityItems\.flatMap/);
	assert.match(source, /\.hud-context-activity-row\[data-layout=en\][^{]*\{flex-wrap:nowrap/);
	assert.match(source, /\.hud-context-activity\{[^}]*font-size:11px;line-height:18px;color:var\(--dsw-alias-label-tertiary\)/);
	assert.match(source, /\.hud-context-activity-value\{color:var\(--dsw-alias-label-primary\);font-variant-numeric:tabular-nums;font-weight:600\}/);
	assert.match(source, /className: "hud-context-activity-value"/);
	// 悬停态与下方会话统计 / Token 用量两行一致：浅灰圆角背景，不再使用下划线。
	assert.match(source, /\.hud-context-activity-item:hover\{background:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 6%,transparent\)\}/);
	assert.match(source, /\.hud-context-stat:hover\{background:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 6%,transparent\)\}/);
	assert.doesNotMatch(source, /\.hud-context-activity-item:hover\{text-decoration:underline/);
	assert.match(source, /\.hud-context-activity-sep\{padding:0 4px/);
	assert.match(source, /contextTipToolsTitle/);
	assert.match(source, /contextTipCommandsTitle/);
	assert.match(source, /contextTipSkillsTitle/);
	assert.match(source, /contextTipAgentsTitle/);
	assert.match(source, /contextTipMore/);
	assert.match(source, /className: "hud-context-tip-head-summary"/);
	assert.match(source, /\.hud-context-tip-head-summary b\{[^}]*font-size:16px;font-weight:600/);
	assert.match(source, /\.hud-context-tip-foot\{[^}]*border-top:1px solid var\(--dsw-alias-border-l1\)/);
	assert.doesNotMatch(source, /contextTipOpen|contextOpenDetails|点击查看完整详情/);
	assert.match(source, /className: "hud-context-tip"/);
	assert.match(source, /name: "gauge"/);
	assert.match(source, /name: "database"/);
	// 官方图标内联：不依赖旧 host 的新资产路由，regular 线宽为 1。
	assert.match(source, /const INLINE_ICONS = Object\.freeze/);
	assert.match(source, /gauge: `<svg/);
	assert.match(source, /database: `<svg/);
	assert.match(source, /stroke-width="1"/);
	assert.match(source, /if \(INLINE_ICONS\[name\] !== undefined\)/);
	// 进度条视觉仍为 8px，但外层 18px 作为悬浮判定区域。
	assert.match(source, /className: "hud-bar-track"/);
	assert.match(source, /\.hud-bar\{[^}]*height:18px/);
	assert.match(source, /\.hud-bar-track\{[^}]*height:8px/);
	assert.match(source, /breakdown,/);
	assert.match(source, /stats,/);
	assert.match(source, /settings: contextSettings/);
	assert.doesNotMatch(source, /contextUsed:/);
	assert.doesNotMatch(source, /contextCacheHit:/);
});

test("v0.25.3 上下文整区悬停：关闭始终分段时悬停整个模块即分段，开启时始终分段", () => {
	const { contextBarShowsSegments } = loadContextHelpers();
	// 「始终显示分段进度条」关闭（default）：未悬停单色，悬停整个模块即分段，移出恢复单色。
	assert.equal(contextBarShowsSegments("default", false, 7), false);
	assert.equal(contextBarShowsSegments("default", true, 7), true);
	// 开关开启（segmented）：无论是否悬停都分段，移出也不回落。
	assert.equal(contextBarShowsSegments("segmented", false, 7), true);
	assert.equal(contextBarShowsSegments("segmented", true, 7), true);
	// 没有有效分段（总量为 0）时不渲染分段条。
	assert.equal(contextBarShowsSegments("segmented", true, 0), false);
	assert.equal(contextBarShowsSegments("default", true, 0), false);

	const projectionValues = {
		contextPressure: { projectedTokens: 199000, contextWindow: 1000000 },
		contextBreakdown: { systemTokens: 2500, toolsTokens: 27600, messageTokens: 397000 },
	};
	const client = hudClient({
		state: { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2, projectionValues } } },
		current: "sess",
		workspaces: [{ path: "/work/session", title: "session", updatedAt: 2, sessionIds: ["sess"] }],
	});
	const context = moduleOf(client.panel(), "ContextModule");
	const treeNodes = nodes(context.type(context.props));
	const section = treeNodes.find((node) => node?.props?.className === "hud-section");
	const bar = treeNodes.find((node) => node?.props?.className === "hud-bar");
	assert.ok(section && bar, "上下文模块与进度条已渲染");
	// 整区热区挂在模块根节点（标题/进度条/按钮/明细/统计行共同祖先）。
	assert.match(String(section.props.onMouseEnter), /setContextHovered\(true\)/);
	assert.match(String(section.props.onMouseLeave), /setContextHovered\(false\)/);
	// 进度条只负责分段明细提示，不再单独切换样式，避免移入标题或统计行后回落单色。
	assert.doesNotMatch(String(bar.props.onMouseEnter), /setContextHovered/);
	assert.doesNotMatch(String(bar.props.onMouseLeave), /setContextHovered/);
	assert.match(String(bar.props.onMouseEnter), /showTip\(event, "breakdown"\)/);
	assert.equal(typeof bar.props.onMouseLeave, "function", "离开进度条热区直接调用立即隐藏处理器");
	assert.doesNotMatch(String(bar.props.onMouseLeave), /scheduleHideTip|setTimeout|armHoverTipClose/);
	assert.match(source, /const segmented = contextBarShowsSegments\(settings\.barStyle, contextHovered, parts\.length\);/);
	assert.doesNotMatch(source, /\bbarHover\b/);
	// 折叠时同一 section 仍在外层，保留进度条的情况下悬停标题区域也能分段。
	assert.match(source, /className: "hud-section",\s*\n\s*\/\/ v0\.25\.3：进度条分段样式的悬停热区扩大到上下文模块整体区域。\s*\n\s*onMouseEnter: \(\) => setContextHovered\(true\),\s*\n\s*onMouseLeave: \(\) => setContextHovered\(false\)/);
});

test("HudPanel 将完整投影传给上下文模块，并渲染会话统计/Token 用量两行", () => {
	const projectionValues = {
		contextPressure: { projectedTokens: 199000, contextWindow: 1000000 },
		contextBreakdown: { systemTokens: 2500, toolsTokens: 27600, messageTokens: 397000 },
		sessionStats: { turns: 19, steps: 781, llmMs: 6435000, toolMs: 587000, ttftMs: 4400, ttftSteps: 1, decodeMs: 10000, decodeTokens: 1750 },
		tokenUsage: { uncachedInputTokens: 2223544, cacheReadTokens: 223577472, cacheWriteTokens: 0, outputTokens: 526005 },
	};
	const client = hudClient({
		state: { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2, projectionValues } } },
		current: "sess",
		workspaces: [{ path: "/work/session", title: "session", updatedAt: 2, sessionIds: ["sess"] }],
	});
	const context = moduleOf(client.panel(), "ContextModule");
	assert.equal(context.props.breakdown.systemTokens, 2500);
	assert.equal(context.props.stats.turns, 19);
	assert.equal(context.props.usage.cacheReadTokens, 223577472);
	const tree = context.type(context.props);
	assert.equal(nodes(tree).filter((node) => node.props.className === "hud-context-stat").length, 2);
	assert.equal(nodes(tree).some((node) => node.props.className === "hud-module-count hud-context-count"), true);
});

test("模型运行中暂缺占用数据时，保留同会话进度条的宽度和分段", () => {
	const refs = [];
	const layouts = [];
	let tracking = false;
	let refIndex = 0;
	const client = hudClient({
		current: "a",
		state: { current: "a", byId: { a: { cwd: "/work/session", updatedAt: 1 } } },
		workspaces: [{ path: "/work/session", title: "session", updatedAt: 1, sessionIds: ["a"] }],
		reactOverrides: {
			useRef(value) {
				if (!tracking) return { current: value };
				const index = refIndex++;
				return refs[index] ??= { current: value };
			},
			useLayoutEffect(effect) { if (tracking) layouts.push(effect); },
		},
	});
	const context = moduleOf(client.panel(), "ContextModule");
	tracking = true;
	const render = (props) => {
		refIndex = 0;
		const tree = nodes(context.type({ ...context.props, ...props }));
		layouts.splice(0).forEach((effect) => effect());
		return tree;
	};
	const byClass = (tree, className) => tree.find((node) => node.props.className === className);
	const active = { sessionId: "a", running: true, settings: { barStyle: "segmented" } };
	const first = render({
		...active, pressure: { projectedTokens: 55, contextWindow: 100 },
		breakdown: { systemTokens: 10, toolsTokens: 20, messageTokens: 25 },
	});
	const bar = byClass(first, "hud-context-segments");
	assert.equal(Math.round(Number.parseFloat(bar.props.style.width)), 55);
	const missing = render({ ...active, pressure: null, breakdown: null });
	assert.deepEqual(byClass(missing, "hud-context-segments"), bar);
	assert.equal(byClass(missing, "hud-module-count hud-context-count").children[0], "—");
	const resumed = render({ ...active, pressure: { projectedTokens: 20, contextWindow: 100 }, breakdown: null });
	assert.equal(byClass(resumed, "hud-bar-fill").props.style.width, "20%");
	const other = render({ ...active, sessionId: "b", pressure: null, breakdown: null });
	assert.equal(byClass(other, "hud-bar-fill").props.style.width, "0%");
});

test("上下文模块三行垂直节奏：进度条行与统计/用量两行视觉等距", () => {
	// 进度条轨道在 18px 行盒内居中（上下各 5px），统计行自带 2px 上下内边距：
	// 条形底 → 首行文字 = 5 + 2（行盒底距）+ 2（首行上内边距）≈ 9px 盒间距；
	// 两行文字之间 = 2 + 3（行距）+ 2 ≈ 7px 盒间距，加上行高留白后视觉上同为约 11px。
	assert.match(source, /\.hud-context-row\{display:flex;align-items:center;gap:10px;padding:2px 14px 2px\}/);
	assert.match(source, /\.hud-context-stats\{display:flex;flex-direction:column;gap:3px;padding:0 14px 10px\}/);
	assert.match(source, /\.hud-context-stat\{display:flex;align-items:center;gap:6px;min-width:0;padding:2px 6px;/);
});

test("上下文模块折叠：保留标题行与进度条（占用率仍在），压缩按钮与统计行隐藏", () => {
	const projectionValues = {
		contextPressure: { projectedTokens: 199000, contextWindow: 1000000 },
		contextBreakdown: { systemTokens: 2500, toolsTokens: 27600, messageTokens: 397000 },
		sessionStats: { turns: 19, steps: 781, llmMs: 6435000, toolMs: 587000, ttftMs: 4400, ttftSteps: 1, decodeMs: 10000, decodeTokens: 1750 },
		tokenUsage: { uncachedInputTokens: 2223544, cacheReadTokens: 223577472, cacheWriteTokens: 0, outputTokens: 526005 },
	};
	const client = hudClient({
		state: { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2, projectionValues } } },
		current: "sess",
		workspaces: [{ path: "/work/session", title: "session", updatedAt: 2, sessionIds: ["sess"] }],
	});
	const context = moduleOf(client.panel(), "ContextModule");
	// 面板把折叠状态与回调接进来（默认展开，与其它模块共用同一份 localStorage 状态）。
	assert.equal(context.props.fold, false);
	assert.equal(typeof context.props.onFoldChange, "function");

	// 展开态：进度条行、压缩按钮与两行统计都在，标题行右侧有折叠按钮。
	const openTree = context.type(context.props);
	const openNodes = nodes(openTree);
	assert.equal(openNodes.some((node) => node.props.className === "hud-context-row"), true);
	assert.equal(openNodes.filter((node) => node.props.className === "hud-context-stat").length, 2);
	const foldButton = openNodes.find((node) => node.props.className === "hud-module-fold");
	assert.ok(foldButton, "标题行要有折叠按钮");
	assert.equal(foldButton.props["data-fold"], false);
	assert.equal(foldButton.props["aria-label"], "collapseModule");

	// v0.25.3：折叠态固定保留进度条，压缩/交接按钮与两行常驻统计隐藏。
	const foldedNodes = nodes(context.type({ ...context.props, fold: true }));
	assert.equal(foldedNodes.some((node) => node.props.className === "hud-context-row hud-context-row-folded"), true);
	assert.equal(foldedNodes.some((node) => node.props.className === "hud-bar"), true);
	assert.equal(foldedNodes.some((node) => node.props.className === "hud-split"), false);
	assert.equal(foldedNodes.some((node) => node.props.className === "hud-context-stats"), false);
	assert.equal(foldedNodes.some((node) => node.props.className === "hud-module-head"), true);
	assert.equal(foldedNodes.some((node) => node.props.className === "hud-module-count hud-context-count"), true);
	const expandButton = foldedNodes.find((node) => node.props.className === "hud-module-fold");
	assert.equal(expandButton.props["data-fold"], true);
	assert.equal(expandButton.props["aria-label"], "expandModule");

	// 折叠状态持久化（v0.21.2 起按会话保存）：默认集在 defaultFoldMap 里，逐字段收敛在 normalizeFoldMap 里。
	assert.match(source, /return \{ context: false, tasks: false, subagents: false, sidechat: false, plans: false, outputs: false, usage: true, git: true, note: true, todo: true \};/);
	assert.match(source, /for \(const key of FOLD_MODULE_KEYS\) \{\n\t+if \(typeof value\[key\] === "boolean"\) base\[key\] = value\[key\];/);
	assert.match(source, /const FOLDS_STORAGE_KEY = "dsh-awesome-hud:folds:v2";/);
	assert.match(source, /fold: folds\.context/);
});
