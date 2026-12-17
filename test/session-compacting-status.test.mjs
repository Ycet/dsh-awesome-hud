// dsh-awesome-hud — v0.25.3：会话模块「压缩中」状态标签。
// 覆盖：事件窗口推导、订阅 hook、官方 /compact 与上下文按钮双入口、旧宿主轮询降级、宿主动态字段。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { createHarness } from "./helpers/host-harness.mjs";
import {
	clientSource,
	extractConst,
	extractFunction,
	hudClient,
	moduleOf,
	nodes,
	settled,
} from "./helpers/client-harness.mjs";

const NOW = 2_000_000_000_000;
const startEvent = (time = NOW - 1000, compactionId = "c1", seq = 10) => ({
	type: "event",
	event: { seq, type: "compaction/start", time, data: { compactionId } },
});
const endEvent = (time = NOW - 500, compactionId = "c1", seq = 11) => ({
	type: "event",
	event: { seq, type: "compaction/end", time, data: { compactionId } },
});

function compactionHelpers() {
	const context = vm.createContext({ Date, Number, Array });
	vm.runInContext([
		extractConst("SESSION_COMPACTING_MAX_AGE_MS"),
		extractFunction("sessionCompactionStateFromEventEntries"),
		"this.maxAge = SESSION_COMPACTING_MAX_AGE_MS;",
		"this.stateOf = sessionCompactionStateFromEventEntries;",
	].join("\n"), context);
	return context;
}

test("事件窗口推导：只认压缩起止标记，忽略 transient、配对 compactionId 并处理有效期", () => {
	const { stateOf, maxAge } = compactionHelpers();
	assert.equal(maxAge, 10 * 60 * 1000);
	assert.deepEqual(JSON.parse(JSON.stringify(stateOf([], NOW))), { active: false, expiresAt: null });
	const started = stateOf([startEvent(NOW - 1000)], NOW);
	assert.equal(started.active, true);
	assert.equal(started.expiresAt, NOW - 1000 + maxAge);
	assert.equal(stateOf([startEvent(NOW - 1000), endEvent(NOW - 500)], NOW).active, false, "结束后恢复");
	// 旧压缩的结束事件不能关闭随后开始的新压缩；反过来相同 id 可以正常结束。
	assert.equal(stateOf([
		startEvent(NOW - 3000, "c1"),
		startEvent(NOW - 2000, "c2"),
		endEvent(NOW - 1000, "c1"),
	], NOW).active, true, "c1 的 end 不能关掉 c2");
	assert.equal(stateOf([
		startEvent(NOW - 3000, "c1"),
		startEvent(NOW - 2000, "c2"),
		endEvent(NOW - 1000, "c1"),
		endEvent(NOW - 500, "c2"),
	], NOW).active, false);
	// transient 条目与直接事件容错。
	assert.deepEqual(JSON.parse(JSON.stringify(stateOf([
		{ type: "event", event: startEvent(NOW - 1000).event },
		{ type: "transient", event: { type: "assistant/live-chunk", time: NOW, data: {} } },
	], NOW))).active, true);
	assert.equal(stateOf([{ type: "event", event: { type: "compaction/start", data: {} } }], NOW).active, true, "缺时间按刚刚开始");
	assert.equal(stateOf([startEvent(NOW - maxAge - 1)], NOW).active, false, "未配对 start 超过有效期失效");
	assert.equal(stateOf([startEvent(NOW - maxAge)], NOW).active, true, "有效期末尾仍算压缩中");
	assert.equal(stateOf([endEvent(NOW, "orphan")], NOW).active, false, "无对应 start 的 end 忽略");
});

test("乐观压缩计数：按会话隔离、并发可累加、归零删除且不产生负数", () => {
	const context = vm.createContext({});
	const update = vm.runInNewContext(`${extractFunction("updatePendingCompactionCount")}\nupdatePendingCompactionCount;`, context);
	const toJSON = (value) => JSON.parse(JSON.stringify(value));
	let map = {};
	map = update(map, "A", 1);
	assert.deepEqual(toJSON(map), { A: 1 });
	map = update(map, "A", 1);
	map = update(map, "B", 1);
	assert.deepEqual(toJSON(map), { A: 2, B: 1 }, "并发请求按会话分别计数");
	map = update(map, "A", -1);
	assert.deepEqual(toJSON(map), { A: 1, B: 1 });
	map = update(map, "A", -1);
	assert.deepEqual(toJSON(map), { B: 1 }, "归零删除 A，不影响 B");
	map = update(map, "A", -1);
	assert.deepEqual(toJSON(map), { B: 1 }, "重复 settle 不会产生负数");
	assert.deepEqual(toJSON(update(null, "A", 1)), { A: 1 });
	assert.deepEqual(toJSON(update(map, "", 1)), { B: 1 });
});

test("订阅 hook：事件窗口更新即同步状态，设置过期清理定时器，卸载时退订", () => {
	let entries = [];
	let source = null;
	const listeners = new Set();
	const eventSource = {
		getSnapshot: () => ({ entries: entries.slice() }),
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
	};
	const states = [];
	const effects = [];
	let stateIndex = 0;
	let nextTimer = 1;
	const timers = new Map();
	const react = {
		useState(init) {
			const index = stateIndex++;
			if (!(index in states)) states[index] = typeof init === "function" ? init() : init;
			return [states[index], (next) => { states[index] = typeof next === "function" ? next(states[index]) : next; }];
		},
		useEffect(fn) { effects.push(fn); },
	};
	const window = {
		setTimeout(fn, ms) {
			const id = nextTimer++;
			timers.set(id, { fn, ms });
			return id;
		},
		clearTimeout(id) { timers.delete(id); },
	};
	const context = vm.createContext({ react, window, Date, Number, Array, Math, WeakMap, Set });
	vm.runInContext([
		extractConst("SESSION_COMPACTING_MAX_AGE_MS"),
		extractConst("SESSION_COMPACTION_MEMORY"),
		extractFunction("sessionCompactionStateFromEventEntries"),
		extractFunction("sessionCompactionEndSeq"),
		extractFunction("sessionEventSourceOf"),
		extractFunction("useSessionEventCompacting"),
		"this.useHook = useSessionEventCompacting;",
	].join("\n"), context);
	const services = { binding: (id) => (id === "sess" ? { eventSource } : undefined) };
	const render = (id = "sess") => {
		stateIndex = 0;
		return context.useHook(services, id);
	};
	entries = [];
	assert.deepEqual(JSON.parse(JSON.stringify(render())), { available: true, active: false, completionRevision: 0 });
	const effect = effects[0];
	assert.equal(typeof effect, "function");
	const cleanup = effect();
	assert.equal(listeners.size, 1, "订阅当前会话事件窗口");
	const fire = () => { for (const listener of [...listeners]) listener(); };

	entries = [startEvent(Date.now() - 1000)];
	fire();
	assert.equal(render().active, true, "收到 compaction/start 后立即更新");
	assert.equal(render().completionRevision, 0, "仅 start 不会增加已完成序号");
	assert.equal(timers.size, 1, "为未配对 start 安排过期检查");
	const [timer] = [...timers.values()];
	assert.ok(timer.ms > 590_000 && timer.ms <= 600_100, `定时器应接近剩余有效期，实际 ${timer.ms}`);

	entries.push(endEvent(Date.now() - 100, "c1"));
	fire();
	assert.equal(render().active, false, "收到 compaction/end 后恢复非压缩");
	assert.equal(render().completionRevision, 11, "end 的会话序号推进完成版本，供乐观请求立即让位");
	assert.equal(timers.size, 0, "结束后清除过期定时器");
	// 窗口截断或重放只剩旧 start：结束过的同一 compaction 不得再次点亮。
	entries = [startEvent(Date.now() - 900, "c1", 8)];
	fire();
	assert.equal(render().active, false, "已确认结束的 c1 不会因旧 start 重现而再次显示压缩中");
	cleanup();
	assert.equal(listeners.size, 0, "卸载时退订");
	entries.push(startEvent(Date.now(), "c2"));
	fire();
	assert.equal(render().active, false, "退订后的事件不再驱动已卸载订阅");
	assert.equal(render("missing").available, false, "无绑定时交给轮询降级");
});

function createUi({ eventSource, failure = { ok: true, failed: false, at: null, turnStartedAt: null, now: NOW, compacting: false }, compactReply = null } = {}) {
	const state = { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 123, running: false, displayTitle: "Session A" } } };
	const listStore = { getSnapshot: () => state, subscribe: () => () => {} };
	const extraServices = eventSource === undefined
		? undefined
		: { sessions: { list: listStore, binding: (id) => (id === "sess" ? { eventSource } : undefined) } };
	return hudClient({
		state,
		current: "sess",
		workspaces: [{ workspaceId: "ws-1", path: "/work/session", title: "Session", createdAt: "2026-09-10T12:20:00.000Z" }],
		extraServices,
		respond: (request) => {
			if (request.url.endsWith("/session/failure")) return failure;
			if (request.url.endsWith("/compact")) return compactReply ?? { ok: true };
			if (request.url.endsWith("/subagents")) return { ok: true, entries: [], handoffSubagentIds: [] };
			if (request.url.endsWith("/git")) return { ok: true, isRepo: false };
			if (request.url.endsWith("/plans")) return { ok: true, plans: [] };
			if (request.url.endsWith("/outputs")) return { ok: true, files: [], limit: 10 };
			return { ok: true };
		},
	});
}

function titleRowOf(client) {
	const session = moduleOf(client.panel(), "SessionModule");
	const row = nodes(session.type(session.props)).find((node) => node?.type?.name === "SessionTitleRow");
	assert.ok(row, "会话标题行已渲染");
	return { session, row };
}

test("官方事件流：/compact 起止立即驱动状态标签并正确处理交错压缩", () => {
	const entries = [];
	const eventSource = {
		getSnapshot: () => ({ entries: entries.slice() }),
		subscribe: () => () => {},
	};
	const client = createUi({ eventSource });
	let { session, row } = titleRowOf(client);
	assert.equal(session.props.statusKey, "idle");
	// 官方 /compact 在会话日志写下 start：即使当前空闲也显示工作态「压缩中」。
	entries.push(startEvent(Date.now(), "official"));
	({ session, row } = titleRowOf(client));
	assert.equal(session.props.statusKey, "compacting");
	assert.equal(session.props.statusText, "statusCompacting");
	assert.equal(session.props.statusKind, "busy");
	assert.equal(row.props.statusKey, "compacting", "标题行使用压缩中状态，悬停也不切用时");
	assert.equal(row.props.statusText, "statusCompacting");
	// 交错压缩 id：旧 end 不关当前压缩，匹配 end 后才恢复。
	entries.push(startEvent(Date.now(), "c2"));
	entries.push(endEvent(Date.now(), "official"));
	({ session } = titleRowOf(client));
	assert.equal(session.props.statusKey, "compacting");
	entries.push(endEvent(Date.now(), "c2"));
	({ session, row } = titleRowOf(client));
	assert.equal(session.props.statusKey, "idle");
	assert.equal(session.props.statusText, "statusIdle");
});

test("上下文按钮：点击立即乐观显示压缩中，成功或失败落定后撤销且不串会话", async () => {
	let release;
	const gate = new Promise((resolve) => { release = resolve; });
	const client = createUi({ compactReply: gate });
	let panel = client.panel();
	let context = moduleOf(panel, "ContextModule");
	const button = nodes(context.type(context.props)).find((node) => node?.props?.className === "hud-split-main");
	assert.ok(button, "找到压缩按钮");
	const pending = button.props.onClick();
	let { session } = titleRowOf(client);
	assert.equal(session.props.statusKey, "compacting", "请求尚未返回就显示压缩中");
	// 同一面板回调的并发/其它会话计数隔离。
	context.props.onCompactingStart("other");
	context.props.onCompactingSettled("other");
	({ session } = titleRowOf(client));
	assert.equal(session.props.statusKey, "compacting");
	release({ ok: true });
	await pending;
	await settled();
	({ session } = titleRowOf(client));
	assert.equal(session.props.statusKey, "idle", "成功返回后撤销乐观标签");
	// 失败同样在 finally 回滚，不残留压缩中。
	const failing = createUi({ compactReply: { ok: false, code: "command-error", error: "boom" } });
	context = moduleOf(failing.panel(), "ContextModule");
	const failedButton = nodes(context.type(context.props)).find((node) => node?.props?.className === "hud-split-main");
	await failedButton.props.onClick();
	await settled();
	({ session } = titleRowOf(failing));
	assert.equal(session.props.statusKey, "idle", "压缩失败立即恢复状态");
});

test("客户端权威结束：上下文按钮的 HTTP 请求未落定时，匹配的 end 事件也立即清除会话标签", async () => {
	let release;
	const gate = new Promise((resolve) => { release = resolve; });
	const entries = [];
	const eventSource = {
		getSnapshot: () => ({ entries: entries.slice() }),
		subscribe: () => () => {},
	};
	// 先记一条已结束的历史压缩，确保新的完成序号必须超过发起请求时的基线。
	entries.push(startEvent(Date.now() - 5000, "old", 1), endEvent(Date.now() - 4000, "old", 2));
	const client = createUi({ eventSource, compactReply: gate });
	let context = moduleOf(client.panel(), "ContextModule");
	let button = nodes(context.type(context.props)).find((node) => node?.props?.className === "hud-split-main");
	const pending = button.props.onClick();
	let { session } = titleRowOf(client);
	assert.equal(session.props.statusKey, "compacting", "点击后 HTTP 未落定也立即显示压缩中");
	entries.push(startEvent(Date.now(), "new", 20));
	({ session } = titleRowOf(client));
	assert.equal(session.props.statusKey, "compacting", "收到新的 start 后保持压缩中");
	entries.push(endEvent(Date.now(), "new", 21));
	({ session } = titleRowOf(client));
	assert.equal(session.props.statusKey, "idle", "匹配 end 到达即恢复，不等 HTTP 返回或下一次轮询");
	// 旧压缩的 end 序号低于基线，不能清掉之后新建的请求。
	context = moduleOf(client.panel(), "ContextModule");
	button = nodes(context.type(context.props)).find((node) => node?.props?.className === "hud-split-main");
	// 当前仍有 pending=1（上一步 HTTP 未落定）；额外发出的旧 end 不应影响已清除状态。
	entries.push(endEvent(Date.now(), "older", 19));
	({ session } = titleRowOf(client));
	assert.equal(session.props.statusKey, "idle", "更旧的 end 不会误清或重新点亮");
	release({ ok: true });
	await pending;
	await settled();
	({ session } = titleRowOf(client));
	assert.equal(session.props.statusKey, "idle", "迟到的 HTTP 成功落定不复发");
});

test("旧宿主降级：事件源不可用时使用 session/failure.compacting，结束后下一次轮询恢复", async () => {
	const failure = { ok: true, failed: false, at: null, turnStartedAt: null, now: NOW, compacting: true };
	const client = createUi({ failure });
	client.panel();
	client.runPolls();
	await settled();
	await settled();
	let { session } = titleRowOf(client);
	assert.equal(session.props.statusKey, "compacting", "轮询 compacting=true 显示压缩中");
	failure.compacting = false;
	client.runPolls();
	await settled();
	await settled();
	({ session } = titleRowOf(client));
	assert.equal(session.props.statusKey, "idle");
	// 事件窗口可用时以事件流为准，不被滞后的轮询值覆盖。
	const entries = [];
	const eventSource = { getSnapshot: () => ({ entries: entries.slice() }), subscribe: () => () => {} };
	const hybrid = createUi({ eventSource, failure: { ...failure, compacting: true } });
	hybrid.panel();
	hybrid.runPolls();
	await settled();
	await settled();
	({ session } = titleRowOf(hybrid));
	assert.equal(session.props.statusKey, "idle", "事件流明确没有在压缩时忽略过期轮询 true");
	entries.push(endEvent(Date.now(), "c1"));
	({ session } = titleRowOf(hybrid));
	assert.equal(session.props.statusKey, "idle");
});

test("宿主 session/failure：附带实时压缩态，冷会话与结束后的日志返回 false", async () => {
	const live = (events) => ({
		get: (id) => (id === "fixture" ? {
			id: "fixture",
			header: { cwd: process.cwd() },
			inheritedEventCount: 0,
			snapshotEvents: () => events,
		} : undefined),
	});
	const started = await createHarness(process.cwd(), { sessions: live([startEvent(Date.now()).event]) }).call("session/failure");
	assert.equal(started.status, 200, JSON.stringify(started));
	assert.equal(started.compacting, true, "未配对 start 下发 compacting=true");
	assert.equal(started.failed, false);
	const ended = await createHarness(process.cwd(), { sessions: live([
		startEvent(Date.now() - 2000).event,
		endEvent(Date.now() - 1000).event,
	]) }).call("session/failure");
	assert.equal(ended.status, 200, JSON.stringify(ended));
	assert.equal(ended.compacting, false, "已配对 end 下发 false");
	const stale = await createHarness(process.cwd(), { sessions: live([startEvent(Date.now() - 11 * 60 * 1000).event]) }).call("session/failure");
	assert.equal(stale.compacting, false, "过期未配对 start 不下发压缩中");
});

test("客户端源码接线：回调成对、状态传递与轮询字段完整", () => {
	assert.match(clientSource, /props\.onCompactingStart\?\.\(props\.sessionId\);/);
	assert.match(clientSource, /props\.onCompactingSettled\?\.\(props\.sessionId\);/);
	assert.match(clientSource, /onCompactingStart: beginCompactionRequest,/);
	assert.match(clientSource, /onCompactingSettled: settleCompactionRequest,/);
	assert.match(clientSource, /setRemoteSessionCompacting\(body\?\.compacting === true\);/);
	assert.match(clientSource, /const sessionEventCompacting = useSessionEventCompacting\(sessionsService, current \?\? ""\);/);
	assert.match(clientSource, /case "compacting": return \{ kind: "busy", textKey: "statusCompacting", color: "var\(--dsw-alias-state-business-primary\)" \};/);
	// 两个语言字典均包含静态压缩中标签，且与按钮的「压缩中…」文案区分。
	const { zh, en } = hudClient().dictionaries[0];
	assert.equal(zh.statusCompacting, "压缩中");
	assert.equal(en.statusCompacting, "Compacting");
	assert.equal(zh.contextCompressing, "压缩中…");
});
