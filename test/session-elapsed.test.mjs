// dsh-awesome-hud — v0.25.2：会话状态标签默认静态、悬停会话模块显示实时用时。
// 覆盖：回合起点提取、中文/英文仅用时格式、四种活动状态、交接状态优先级、会话树排除、时钟偏差、hook 悬停接线。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { sessionLastTurnStartedAt } from "../lib/status.js";
import { hudClient, extractFunction, moduleOf, nodes, settled } from "./helpers/client-harness.mjs";

const clientSource = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");
const hostSource = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");
const { zh, en } = hudClient().dictionaries[0];

/** 从真实 bundle 抽取纯函数，用指定语言字典求值时用。 */
function helpersFor(dict) {
	return vm.runInNewContext([
		extractFunction("sessionStatusHasElapsed"),
		extractFunction("formatSessionElapsed"),
		extractFunction("formatSessionHoverElapsed"),
		extractFunction("sessionActivitySnapshotOf"),
		extractFunction("sessionElapsedMs"),
		extractFunction("sessionDisplayStatus"),
		extractFunction("handoffTreeIds"),
		extractFunction("ordinarySubagentActive"),
		`({ sessionStatusHasElapsed, formatSessionElapsed, formatSessionHoverElapsed, sessionActivitySnapshotOf, sessionElapsedMs, sessionDisplayStatus, handoffTreeIds, ordinarySubagentActive })`,
	].join("\n"), {
		t: (key) => dict[key] ?? key,
		interpolate: (value, params) => String(value).replace(/\{(\w+)\}/gu, (match, key) => (params && key in params ? String(params[key]) : match)),
	});
}

test("宿主：最近一次 turn/start 的 time 作为当前任务起点", () => {
	assert.equal(sessionLastTurnStartedAt([]), null);
	assert.equal(sessionLastTurnStartedAt([{ type: "turn/end", time: 900 }]), null);
	assert.equal(sessionLastTurnStartedAt([{ type: "turn/start", time: "1000" }]), null, "非数字时间忽略");
	assert.equal(sessionLastTurnStartedAt([{ type: "turn/start", time: Number.NaN }]), null, "非有限数字忽略");
	const events = [
		{ type: "turn/start", time: 1000 },
		{ type: "turn/end", time: 2000, data: { reason: { kind: "completed" } } },
		{ type: "turn/start", time: 3000 },
		{ type: "assistant/message", time: 3500 },
	];
	assert.equal(sessionLastTurnStartedAt(events), 3000, "取最新一轮，不因上一轮结束而清空");
});

test("宿主 session/failure 同时返回最近回合起点与宿主当前时间", () => {
	assert.match(hostSource, /const ownEvents = ownSessionEvents\(snapshot\.events, snapshot\.inheritedEventCount\);/);
	assert.match(hostSource, /turnStartedAt: sessionLastTurnStartedAt\(ownEvents\)/);
	assert.match(hostSource, /now: Date\.now\(\)/);
});

test("状态分类：只有四种活动状态参与用时，失败、空闲、交接与未知状态不参与", () => {
	const h = helpersFor(zh);
	for (const key of ["running", "approval", "answer", "subagents"]) assert.equal(h.sessionStatusHasElapsed(key), true, key);
	for (const key of ["failed", "idle", "handoff", "compacting", undefined, "", "other"]) assert.equal(h.sessionStatusHasElapsed(key), false, String(key));
});

test("悬停用时文案：只显示用时，中文/英文单位与分层口径保持", () => {
	const zhH = helpersFor(zh);
	const enH = helpersFor(en);
	const zhTr = (key) => zh[key] ?? key;
	const enTr = (key) => en[key] ?? key;
	assert.equal(zhH.formatSessionHoverElapsed(0, zhTr), "用时 0 秒");
	assert.equal(zhH.formatSessionHoverElapsed(999, zhTr), "用时 0 秒");
	assert.equal(zhH.formatSessionHoverElapsed(1000, zhTr), "用时 1 秒");
	assert.equal(zhH.formatSessionHoverElapsed(34000, zhTr), "用时 34 秒");
	assert.equal(zhH.formatSessionHoverElapsed(59999, zhTr), "用时 59 秒");
	assert.equal(zhH.formatSessionHoverElapsed(60000, zhTr), "用时 1 分 0 秒");
	assert.equal(zhH.formatSessionHoverElapsed(65000, zhTr), "用时 1 分 5 秒");
	assert.equal(zhH.formatSessionHoverElapsed(3725000, zhTr), "用时 1 小时 2 分 5 秒");
	assert.equal(zhH.formatSessionHoverElapsed(-5000, zhTr), "用时 0 秒");
	assert.equal(enH.formatSessionHoverElapsed(34000, enTr), "34s elapsed");
	assert.equal(enH.formatSessionHoverElapsed(65000, enTr), "1m 5s elapsed");
	assert.equal(enH.formatSessionHoverElapsed(3725000, enTr), "1h 2m 5s elapsed");
	// 旧版「状态名：用时 …」的文案与函数已移除，避免标签默认带用时的旧行为残留。
	assert.doesNotMatch(clientSource, /statusElapsedSuffix/);
	assert.doesNotMatch(clientSource, /function formatSessionStatusText\(/);
});

test("展示状态优先级：主会话四种活动状态高于交接，交接高于空闲与失败", () => {
	const h = helpersFor(zh);
	for (const key of ["running", "approval", "answer", "subagents"]) {
		assert.equal(h.sessionDisplayStatus(key, true), key, `交接期间主状态 ${key} 仍优先`);
		assert.equal(h.sessionDisplayStatus(key, false), key);
	}
	assert.equal(h.sessionDisplayStatus("idle", true), "handoff");
	assert.equal(h.sessionDisplayStatus("failed", true), "handoff", "交接中覆盖失败，结束后再恢复失败");
	assert.equal(h.sessionDisplayStatus("idle", false), "idle");
	assert.equal(h.sessionDisplayStatus("failed", false), "failed");
	// v0.25.3：压缩中覆盖所有基础状态与交接，结束后恢复原优先级。
	for (const key of ["running", "approval", "answer", "subagents", "failed", "idle"]) {
		assert.equal(h.sessionDisplayStatus(key, true, true), "compacting", `压缩中覆盖 ${key} + 交接`);
		assert.equal(h.sessionDisplayStatus(key, false, true), "compacting", `压缩中覆盖 ${key}`);
		assert.equal(h.sessionDisplayStatus(key, true, false) === "compacting", false, "未压缩时不误显示");
	}
});

test("交接子代理树排除：交接本身与其后代不算普通子代理，其它普通子代理仍会触发等待", () => {
	const h = helpersFor(zh);
	const entries = [
		{ id: "handoff-root", parentId: "session", activity: "running" },
		{ id: "handoff-child", parentId: "handoff-root", activity: "running" },
		{ id: "handoff-grandchild", parentId: "handoff-child", activity: "running" },
	];
	const ids = [...h.handoffTreeIds(entries, ["handoff-root"])];
	assert.deepEqual(ids.sort(), ["handoff-child", "handoff-grandchild", "handoff-root"]);
	assert.equal(h.ordinarySubagentActive(entries, ["handoff-root"]), false, "只有交接树运行时不算普通子代理活动");
	entries.push({ id: "other", parentId: "session", activity: "running" });
	assert.equal(h.ordinarySubagentActive(entries, ["handoff-root"]), true, "其它普通子代理仍会让主状态显示等待子任务");
	assert.equal(h.ordinarySubagentActive([{ id: "other", parentId: "session", activity: "running" }], []), true);
	assert.equal(h.ordinarySubagentActive([{ id: "idle-one", parentId: "session", activity: "inactive" }], []), false);
	// 子节点先于父节点传入时也要能递归归属。
	const reversed = [
		{ id: "grandchild", parentId: "child", activity: "running" },
		{ id: "child", parentId: "root", activity: "running" },
		{ id: "root", parentId: "session", activity: "running" },
	];
	assert.equal(h.ordinarySubagentActive(reversed, ["root"]), false);
});

test("计时：宿主时钟偏差不影响已用时间，过期或无快照时不猜测用时", () => {
	const h = helpersFor(zh);
	const snapshot = h.sessionActivitySnapshotOf({ failed: false, at: null, turnStartedAt: 1000, now: 35000 }, 5000);
	assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), { failed: false, at: null, elapsedAtFetch: 34000, fetchedAt: 5000 });
	assert.equal(h.sessionElapsedMs(4500, snapshot, 6250), 35250, "宿主已用 34000ms + 本地收到响应后 1250ms");
	assert.equal(h.sessionElapsedMs(10000, snapshot, 11000), null, "活动在快照之后才开始时不使用旧快照");
	assert.equal(h.sessionElapsedMs(10000, null, 14000), null, "旧宿主没有计时字段时返回 null，不用本地观察冒充任务起点");
	const oldHost = h.sessionActivitySnapshotOf({ failed: true, at: 100 }, 5000);
	assert.deepEqual(JSON.parse(JSON.stringify(oldHost)), { failed: true, at: 100, elapsedAtFetch: null, fetchedAt: 5000 });
	assert.equal(h.sessionElapsedMs(10000, oldHost, 11500), null);
	const missing = h.sessionActivitySnapshotOf({ failed: false, at: null, missing: true, turnStartedAt: null, now: 35000 }, 7000);
	assert.equal(missing.elapsedAtFetch, null);
	assert.equal(h.sessionElapsedMs(5000, missing, 12000), null);
});

test("标题行 hook：未悬停或非活动状态返回原状态名，悬停活动状态只显示用时并每秒刷新", () => {
	const clock = { now: 1_050_000 };
	const refs = [];
	const states = [];
	const effects = [];
	let refIndex = 0;
	let stateIndex = 0;
	let interval = null;
	const cleared = [];
	const react = {
		useRef(init) {
			const index = refIndex;
			refIndex += 1;
			if (!(index in refs)) refs[index] = { current: init };
			return refs[index];
		},
		useState(init) {
			const index = stateIndex;
			stateIndex += 1;
			if (!(index in states)) states[index] = typeof init === "function" ? init() : init;
			return [states[index], (value) => { states[index] = typeof value === "function" ? value(states[index]) : value; }];
		},
		useEffect(fn) { effects.push(fn); },
	};
	const context = vm.createContext({
		react,
		Date: { now: () => clock.now },
		window: {
			setInterval(fn, ms) { interval = { fn, ms }; return 7; },
			clearInterval(id) { cleared.push(id); },
		},
		interpolate: (value, params) => String(value).replace(/\{(\w+)\}/gu, (match, key) => (params && key in params ? String(params[key]) : match)),
		t: undefined,
	});
	vm.runInContext([
		extractFunction("sessionStatusHasElapsed"),
		extractFunction("formatSessionElapsed"),
		extractFunction("formatSessionHoverElapsed"),
		extractFunction("sessionElapsedMs"),
		extractFunction("useSessionStatusLabel"),
	].join("\n"), context);
	const translate = (key) => zh[key] ?? key;
	const resetHooks = () => {
		refs.length = 0;
		states.length = 0;
		effects.length = 0;
		refIndex = 0;
		stateIndex = 0;
	};
	const render = (statusKey = "running", statusText = "任务中", activity = { elapsedAtFetch: 34000, fetchedAt: 1_050_000 }, hovered = true, sessionId = "sess") => {
		refIndex = 0;
		stateIndex = 0;
		return context.useSessionStatusLabel(statusKey, statusText, sessionId, activity, translate, hovered);
	};
	const runLatestEffect = () => {
		const fn = effects.pop();
		assert.equal(typeof fn, "function");
		return fn();
	};

	// 默认静态：活动状态未悬停时只显示状态名，且 effect 不启动计时器。
	resetHooks();
	assert.equal(render("running", "任务中", null, false), "任务中");
	assert.equal(runLatestEffect(), undefined);
	assert.equal(interval, null, "未悬停的 effect 不设置定时器");
	assert.equal(render("subagents", "等待子任务", null, false), "等待子任务");
	assert.equal(runLatestEffect(), undefined);

	// 悬停活动状态：只显示用时，首帧用宿主快照；每秒重渲染并在活动状态之间保持连续。
	resetHooks();
	assert.equal(render(), "用时 34 秒", "悬停首帧使用宿主快照显示已有用时");
	assert.equal(render(), "用时 34 秒", "重复渲染不会丢失悬停状态");
	const cleanup = runLatestEffect();
	assert.equal(interval.ms, 1000, "每秒刷新一次");
	clock.now += 1000;
	interval.fn();
	render();
	assert.equal(render(), "用时 35 秒", "每秒重渲染后文字递增");
	clock.now += 1000;
	interval.fn();
	render("subagents", "等待子任务");
	assert.equal(render("subagents", "等待子任务"), "用时 36 秒", "活动状态之间切换仍保持连续计时");
	// 离开悬停：恢复原状态名、清理旧计时器，新 effect 不设置计时器。
	const setClearedBefore = cleared.length;
	cleanup();
	effects.length = 0;
	assert.equal(render("subagents", "等待子任务", undefined, false), "等待子任务");
	assert.equal(runLatestEffect(), undefined);
	assert.equal(cleared.length, setClearedBefore + 1, "离开悬停时清理旧定时器");
	// 活动状态仍未悬停且没有宿主快照：不能用本地观察时间伪造 0 秒。
	resetHooks();
	clock.now = 1_050_000;
	assert.equal(render("running", "任务中", null, true), "任务中", "无宿主快照时回退原状态名");
	assert.equal(runLatestEffect(), undefined, "无有效快照时不启动计时器");
	// 交接状态永远不切换用时，即使悬停且存在旧的任务快照。
	resetHooks();
	assert.equal(render("handoff", "生成交接文档中", { elapsedAtFetch: 34000, fetchedAt: 1_050_000 }, true), "生成交接文档中");
	assert.equal(runLatestEffect(), undefined, "交接状态不启动计时器");
	// v0.25.3：压缩中标签同样永不切换用时，也不启动计时器。
	resetHooks();
	interval = null;
	assert.equal(render("compacting", "压缩中", { elapsedAtFetch: 34000, fetchedAt: 1_050_000 }, true), "压缩中");
	assert.equal(runLatestEffect(), undefined, "压缩中状态不启动计时器");
	assert.equal(interval, null, "压缩中状态不设置每秒定时器");
});

test("标题行 hook：已在活动状态后悬停立即显示用时；悬停时变活动立即显示", () => {
	const clock = { now: 1_050_000 };
	const refs = [];
	const states = [];
	const effects = [];
	let refIndex = 0;
	let stateIndex = 0;
	let interval = null;
	const react = {
		useRef(init) { const index = refIndex++; if (!(index in refs)) refs[index] = { current: init }; return refs[index]; },
		useState(init) { const index = stateIndex++; if (!(index in states)) states[index] = typeof init === "function" ? init() : init; return [states[index], (value) => { states[index] = typeof value === "function" ? value(states[index]) : value; }]; },
		useEffect(fn) { effects.push(fn); },
	};
	const context = vm.createContext({
		react,
		Date: { now: () => clock.now },
		window: { setInterval(fn, ms) { interval = { fn, ms }; return 3; }, clearInterval() {} },
		interpolate: (value, params) => String(value).replace(/\{(\w+)\}/gu, (match, key) => (params && key in params ? String(params[key]) : match)),
		t: undefined,
	});
	vm.runInContext([
		extractFunction("sessionStatusHasElapsed"),
		extractFunction("formatSessionElapsed"),
		extractFunction("formatSessionHoverElapsed"),
		extractFunction("sessionElapsedMs"),
		extractFunction("useSessionStatusLabel"),
	].join("\n"), context);
	const translate = (key) => zh[key] ?? key;
	const render = (statusKey, statusText, activity, hovered) => {
		refIndex = 0;
		stateIndex = 0;
		return context.useSessionStatusLabel(statusKey, statusText, "sess", activity, translate, hovered);
	};
	const activity = { elapsedAtFetch: 34000, fetchedAt: 1_050_000 };
	// 先活动但未悬停：静态、不计时。
	assert.equal(render("running", "任务中", activity, false), "任务中");
	const idleEffect = effects.pop()();
	assert.equal(idleEffect, undefined);
	assert.equal(interval, null);
	// 时钟前进 10 秒后悬停：活动起点保持，首帧显示 44 秒。
	clock.now += 10_000;
	assert.equal(render("running", "任务中", activity, true), "用时 44 秒");
	const cleanup = effects.pop()();
	assert.equal(interval.ms, 1000);
	cleanup();
	// 重置后验证「悬停中从空闲变为活动」立刻显示，不需移出再移入。
	refs.length = 0; states.length = 0; effects.length = 0; refIndex = 0; stateIndex = 0; interval = null;
	clock.now = 2_000_000;
	assert.equal(render("idle", "空闲中", null, true), "空闲中");
	assert.equal(effects.pop()(), undefined);
	assert.equal(interval, null);
	clock.now = 2_001_000;
	assert.equal(render("running", "任务中", { elapsedAtFetch: 0, fetchedAt: 2_001_000 }, true), "用时 0 秒");
	const cleanupActive = effects.pop()();
	assert.equal(interval.ms, 1000);
	clock.now = 2_002_000;
	interval.fn();
	assert.equal(render("running", "任务中", { elapsedAtFetch: 0, fetchedAt: 2_001_000 }, true), "用时 1 秒");
	cleanupActive();
});

test("客户端接线：默认静态、悬停传入会话模块状态，活动状态即时刷新并保留失败/状态快照", () => {
	assert.match(clientSource, /const refreshSessionFailure = singleFlight\(async \(\) => \{/);
	assert.match(clientSource, /setSessionFailure\(\{\s+\.\.\.sessionActivitySnapshotOf\(body, Date\.now\(\)\)/);
	assert.match(clientSource, /sessionActivityRefreshRef\.current = refreshSessionFailure;/);
	assert.match(clientSource, /sessionActivityRefreshRef\.current\?\.\(\)/);
	assert.match(clientSource, /function useSessionStatusLabel\(statusKey, statusText, sessionId, activity, translate, hovered\)/);
	assert.match(clientSource, /const showElapsed = hovered === true && active;/);
	assert.match(clientSource, /window\.setInterval\(\(\) => setNow\(Date\.now\(\)\), 1000\)/);
	assert.match(clientSource, /props\.moduleHovered === true && !editing/);
	assert.match(clientSource, /return formatSessionHoverElapsed\(current, translate\);/);
	assert.match(clientSource, /className: "hud-chip hud-session-status-chip"/);
	assert.match(clientSource, /const statusKey = sessionDisplayStatus\(baseStatusKey, handoffActive, compactingActive\);/);
	assert.match(clientSource, /const subagentActive = ordinarySubagentActive\(subagents, trackedHandoffIds\);/);
	assert.match(clientSource, /const sessionStatusActive = sessionStatusHasElapsed\(baseStatusKey\);/);
	// 悬停框仍显示原始状态名，不跟随每秒刷新；交接标签由上层状态同步传入。
	assert.match(clientSource, /react\.createElement\("span", null, props\.statusText \?\? ""\)\)\);/);
	assert.match(clientSource, /statusKey,\s+sessionId,\s+sessionActivity: sessionFailure,/);
	// 状态标签不再测量换行，也不再携带旧换行属性。
	assert.doesNotMatch(clientSource, /sessionStatusShouldWrap|sessionStatusOnNextLine|data-wrap|data-align-left/);
});

test("客户端：活动会话从宿主响应取得计时快照并传给会话模块", async () => {
	const state = { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 123, running: true, displayTitle: "Session A" } } };
	const workspaces = [{ workspaceId: "ws-1", path: "/work/session", title: "Session", createdAt: "2026-09-10T12:20:00.000Z" }];
	const client = hudClient({
		state,
		workspaces,
		current: "sess",
		respond: (call) => {
			if (call.url.endsWith("/session/failure")) return { ok: true, failed: false, at: null, turnStartedAt: 1000, now: 35000 };
			if (call.url.endsWith("/subagents")) return { ok: true, entries: [], handoffSubagentIds: [] };
			if (call.url.endsWith("/git")) return { ok: true, isRepo: false };
			if (call.url.endsWith("/plans")) return { ok: true, plans: [] };
			if (call.url.endsWith("/outputs")) return { ok: true, files: [], limit: 10 };
			return {};
		},
	});
	client.panel();
	client.runPolls();
	await settled();
	await settled();
	const session = moduleOf(client.panel(), "SessionModule");
	assert.equal(session.props.statusKey, "running");
	assert.equal(session.props.statusText, "statusRunning", "默认静态状态文案（测试夹具的语言绑定返回字典键）");
	assert.equal(session.props.sessionActivity.elapsedAtFetch, 34000);
	assert.equal(typeof session.props.sessionActivity.fetchedAt, "number");
	const row = nodes(session.type(session.props)).find((node) => node?.type?.name === "SessionTitleRow");
	assert.ok(row, "会话标题行已渲染");
	assert.equal(row.props.statusKey, "running");
	assert.equal(row.props.sessionActivity.elapsedAtFetch, 34000);
	assert.equal(row.props.moduleHovered, false, "初始未悬停");
});
