// dsh-awesome-hud — v0.25.1：会话状态标签实时用时回归。
// 覆盖：回合起点提取、中文/英文时长格式、四种活动状态与失败/空闲、宿主时钟偏差、客户端接线。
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
		extractFunction("formatSessionStatusText"),
		extractFunction("sessionActivitySnapshotOf"),
		extractFunction("sessionElapsedMs"),
		`({ sessionStatusHasElapsed, formatSessionElapsed, formatSessionStatusText, sessionActivitySnapshotOf, sessionElapsedMs })`,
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

test("状态文案：四种活动状态追加用时，失败、空闲与其他状态保持不变", () => {
	const h = helpersFor(zh);
	const tr = (key) => zh[key] ?? key;
	assert.equal(h.formatSessionStatusText("running", "任务中", 34000, tr), "任务中：用时 34 秒");
	assert.equal(h.formatSessionStatusText("subagents", "等待子任务", 34000, tr), "等待子任务：用时 34 秒");
	assert.equal(h.formatSessionStatusText("approval", "待审批", 34000, tr), "待审批：用时 34 秒");
	assert.equal(h.formatSessionStatusText("answer", "待回答", 34000, tr), "待回答：用时 34 秒");
	assert.equal(h.formatSessionStatusText("failed", "失败", 34000, tr), "失败");
	assert.equal(h.formatSessionStatusText("idle", "空闲中", 34000, tr), "空闲中");
	assert.equal(h.formatSessionStatusText(undefined, "未知", 34000, tr), "未知");
	assert.equal(h.formatSessionStatusText("running", null, 34000, tr), null);
});

test("时长格式：中文单位、不补前导零，按秒向下取整并正确处理分与小时", () => {
	const h = helpersFor(zh);
	const tr = (key) => zh[key] ?? key;
	const format = (ms) => h.formatSessionStatusText("running", "任务中", ms, tr);
	assert.equal(format(0), "任务中：用时 0 秒");
	assert.equal(format(999), "任务中：用时 0 秒");
	assert.equal(format(1000), "任务中：用时 1 秒");
	assert.equal(format(34000), "任务中：用时 34 秒");
	assert.equal(format(59999), "任务中：用时 59 秒");
	assert.equal(format(60000), "任务中：用时 1 分 0 秒");
	assert.equal(format(65000), "任务中：用时 1 分 5 秒");
	assert.equal(format(3725000), "任务中：用时 1 小时 2 分 5 秒");
	assert.equal(format(-5000), "任务中：用时 0 秒");
});

test("英文界面使用紧凑单位与英文后缀", () => {
	const h = helpersFor(en);
	const tr = (key) => en[key] ?? key;
	assert.equal(h.formatSessionStatusText("running", "Running", 34000, tr), "Running: 34s elapsed");
	assert.equal(h.formatSessionStatusText("subagents", "Waiting for subagents", 65000, tr), "Waiting for subagents: 1m 5s elapsed");
	assert.equal(h.formatSessionStatusText("approval", "Awaiting approval", 3725000, tr), "Awaiting approval: 1h 2m 5s elapsed");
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

test("标题行 hook：用调用方传入的翻译函数渲染，并每秒刷新且卸载时清理定时器", () => {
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
		extractFunction("formatSessionStatusText"),
		extractFunction("sessionElapsedMs"),
		extractFunction("useSessionStatusLabel"),
	].join("\n"), context);
	const translate = (key) => zh[key] ?? key;
	const render = (statusKey = "running", statusText = "任务中", activity = { elapsedAtFetch: 34000, fetchedAt: 1_050_000 }) => {
		refIndex = 0;
		stateIndex = 0;
		return context.useSessionStatusLabel(statusKey, statusText, "sess", activity, translate);
	};
	assert.equal(render("running", "任务中", null), "任务中", "没有宿主快照时保留原始状态文字，不显示假的 0 秒");
	// 清掉上一组 hook 槽位，重新从有效快照开始验证逐秒递增。
	refs.length = 0;
	states.length = 0;
	effects.length = 0;
	refIndex = 0;
	stateIndex = 0;
	assert.equal(render(), "任务中：用时 34 秒", "首帧使用宿主快照显示已有用时");
	assert.equal(effects.length, 1, "活动状态下注册计时副作用");
	const cleanup = effects.shift()();
	assert.equal(interval.ms, 1000, "每秒刷新一次");
	clock.now += 1000;
	interval.fn();
	assert.equal(render(), "任务中：用时 35 秒", "每秒重渲染后文字递增");
	// 活动状态之间切换时仍保持连续计时。
	clock.now += 1000;
	interval.fn();
	assert.equal(render("subagents", "等待子任务"), "等待子任务：用时 36 秒");
	cleanup();
	assert.deepEqual(cleared, [7], "离开活动状态或卸载时清理定时器");
});

test("客户端接线：活动状态出现立即刷新，轮询保存快照，标题行单独每秒刷新", () => {
	assert.match(clientSource, /const refreshSessionFailure = singleFlight\(async \(\) => \{/);
	assert.match(clientSource, /setSessionFailure\(sessionActivitySnapshotOf\(body, Date\.now\(\)\)\)/);
	assert.match(clientSource, /sessionActivityRefreshRef\.current = refreshSessionFailure;/);
	assert.match(clientSource, /sessionActivityRefreshRef\.current\?\.\(\)/);
	assert.match(clientSource, /function useSessionStatusLabel\(statusKey, statusText, sessionId, activity, translate\)/);
	assert.match(clientSource, /window\.setInterval\(\(\) => setNow\(Date\.now\(\)\), 1000\)/);
	assert.match(clientSource, /const statusLabelText = useSessionStatusLabel\(props\.statusKey, props\.statusText, props\.sessionId \?\? "", props\.sessionActivity \?\? null, t\);/);
	assert.match(clientSource, /const statusLabelText = useSessionStatusLabel\(props\.statusKey, props\.statusText/);
	assert.match(clientSource, /className: "hud-chip hud-session-status-chip"/);
	assert.match(clientSource, /\}, statusLabelText\);/);
	// 悬停框仍显示原始状态名，不跟随每秒重渲染。
	assert.match(clientSource, /react\.createElement\("span", null, props\.statusText \?\? ""\)\)\);/);
	assert.match(clientSource, /statusKey,\s+sessionId,\s+sessionActivity: sessionFailure,/);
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
			if (call.url.endsWith("/subagents")) return { ok: true, entries: [] };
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
	assert.equal(session.props.sessionActivity.elapsedAtFetch, 34000);
	assert.equal(typeof session.props.sessionActivity.fetchedAt, "number");
	const row = nodes(session.type(session.props)).find((node) => node?.type?.name === "SessionTitleRow");
	assert.ok(row, "会话标题行已渲染");
	assert.equal(row.props.statusKey, "running");
	assert.equal(row.props.sessionActivity.elapsedAtFetch, 34000);
});
