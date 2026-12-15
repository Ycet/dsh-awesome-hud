// dsh-awesome-hud — v0.25.2：交接子代理状态（宿主权威跟踪、客户端优先级、乐观记账纯函数）。
import assert from "node:assert/strict";
import test from "node:test";
import { Readable } from "node:stream";
import vm from "node:vm";
import { apply } from "../lib/index.js";
import { clientSource, hudClient, moduleOf, nodes, settled, extractFunction } from "./helpers/client-harness.mjs";

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
	return { promise, resolve, reject };
}

/** 真实 handoff / subagents 路由 + 假 agents/subagents 服务。 */
function createHostHarness(options = {}) {
	const { childIds = ["handoff-1"], results = [], entries: initialEntries = [] } = options;
	let entries = initialEntries;
	let starts = 0;
	const captured = [];
	const routes = [];
	const agent = { id: "fixture" };
	const liveSession = {
		header: { cwd: "/workspace" },
		inheritedEventCount: 0,
		snapshotEvents: () => [],
	};
	const services = {
		sessions: { get: (id) => (id === "fixture" ? liveSession : undefined) },
		agents: { get: (id) => (id === "fixture" ? agent : undefined) },
		subagents: {
			getProvider: (name) => (name === "fork" ? { name: "fork" } : undefined),
			resolveMaxDepth: () => 2,
			listDescendants: async (id) => (id === "fixture" ? entries : []),
			startActivation: async (spec) => {
				const index = starts;
				starts += 1;
				captured.push(spec);
				const childId = childIds[index] ?? `child-${index + 1}`;
				const activation = { childId, name: "handoff", result: results[index] };
				return activation;
			},
		},
	};
	const ctx = {
		get: (name) => services[name],
		effect: (fn) => fn(),
		webServer: { register: (route) => { routes.push(route); return () => {}; } },
	};
	apply(ctx, { modules: { get: () => ({}) }, usage: { get: () => ({}) } });
	const api = routes.find((route) => route.path === "/awesome-hud/api").handler;
	const call = async (endpoint, body = { sessionId: "fixture" }) => {
		const req = Readable.from([Buffer.from(JSON.stringify(body))]);
		Object.assign(req, { method: "POST", url: `/awesome-hud/api/${endpoint}`, headers: { host: "127.0.0.1:1234" } });
		let status;
		let result;
		await api(req, { writeHead: (code) => { status = code; }, end: (data) => { result = JSON.parse(data); } });
		return { status, ...result };
	};
	return {
		call,
		captured,
		agent,
		setEntries: (next) => { entries = next; },
	};
}

test("宿主交接跟踪：pending result 期间 handoff 与 subagents 都返回活动 id，result resolve 后清除", async () => {
	const pending = deferred();
	const runningEntry = { kind: "child", id: "handoff-1", mode: "continuable", activity: "running", depth: 1, parentId: "fixture", label: "交接文档" };
	const host = createHostHarness({ childIds: ["handoff-1"], results: [pending.promise], entries: [runningEntry] });
	const started = await host.call("handoff", { sessionId: "fixture", label: "交接文档" });
	assert.equal(started.status, 200);
	assert.equal(started.ok, true);
	assert.equal(started.subagentId, "handoff-1");
	assert.deepEqual(Array.from(started.handoffSubagentIds), ["handoff-1"]);
	let poll = await host.call("subagents", { sessionId: "fixture" });
	assert.deepEqual(Array.from(poll.handoffSubagentIds), ["handoff-1"], "激活未结束前轮询持续返回交接 id");
	assert.equal(poll.entries.length, 1);
	// 结果是权威清除时机：即使列表里的 activity 尚未更新，result resolve 后也不再算交接中。
	pending.resolve({});
	await settled();
	await settled();
	poll = await host.call("subagents", { sessionId: "fixture" });
	assert.deepEqual(Array.from(poll.handoffSubagentIds), []);
});

test("宿主交接跟踪：多个并发交接全部保留，分别 resolve/reject 后逐个清除", async () => {
	const first = deferred();
	const second = deferred();
	const host = createHostHarness({ childIds: ["handoff-a", "handoff-b"], results: [first.promise, second.promise] });
	const one = await host.call("handoff", { sessionId: "fixture" });
	assert.deepEqual(Array.from(one.handoffSubagentIds), ["handoff-a"]);
	const two = await host.call("handoff", { sessionId: "fixture" });
	assert.deepEqual(Array.from(two.handoffSubagentIds), ["handoff-a", "handoff-b"], "并发交接 id 全部保留");
	first.resolve({});
	await settled();
	await settled();
	let poll = await host.call("subagents", { sessionId: "fixture" });
	assert.deepEqual(Array.from(poll.handoffSubagentIds), ["handoff-b"], "一个结束不能清掉仍在运行的另一个");
	second.reject(new Error("handoff failed"));
	await settled();
	await settled();
	poll = await host.call("subagents", { sessionId: "fixture" });
	assert.deepEqual(Array.from(poll.handoffSubagentIds), [], "失败结束同样清除，不留下未处理的拒绝");
	assert.equal(host.captured.length, 2);
});

test("宿主交接跟踪降级：旧宿主无 activation.result 时按轮询列表对账，未出现前不早删", async () => {
	const host = createHostHarness({ childIds: ["legacy-1"] });
	const started = await host.call("handoff", { sessionId: "fixture" });
	assert.equal(started.status, 200);
	assert.equal(started.subagentId, "legacy-1");
	assert.deepEqual(Array.from(started.handoffSubagentIds), ["legacy-1"]);
	// 列表暂时还没出现：保留，避免首次轮询过早清除。
	let poll = await host.call("subagents", { sessionId: "fixture" });
	assert.deepEqual(Array.from(poll.handoffSubagentIds), ["legacy-1"]);
	// 观察到 running：保留。
	host.setEntries([{ kind: "child", id: "legacy-1", mode: "continuable", activity: "running", depth: 1, parentId: "fixture" }]);
	poll = await host.call("subagents", { sessionId: "fixture" });
	assert.deepEqual(Array.from(poll.handoffSubagentIds), ["legacy-1"]);
	// 已见过后消失或不再 running：清除。
	host.setEntries([]);
	poll = await host.call("subagents", { sessionId: "fixture" });
	assert.deepEqual(Array.from(poll.handoffSubagentIds), [], "见过后消失应清除");
});

test("宿主 handoff 兼容：既有 subagentId 与 entries 字段保持不变，新增 handoffSubagentIds 不影响旧断言", async () => {
	const host = createHostHarness({ childIds: ["child-compat"] });
	const started = await host.call("handoff", { sessionId: "fixture", label: "交接文档" });
	assert.equal(started.subagentId, "child-compat");
	assert.equal(Array.isArray(started.handoffSubagentIds), true);
	const poll = await host.call("subagents", { sessionId: "fixture" });
	assert.ok(Array.isArray(poll.entries));
	assert.deepEqual(JSON.parse(JSON.stringify(poll.entries)), []);
	assert.equal(Array.isArray(poll.handoffSubagentIds), true);
});

test("客户端纯函数：待确认交接计数按会话隔离且 begin/settle 成对不产生负数", () => {
	const context = vm.createContext({});
	const api = vm.runInNewContext(`${extractFunction("updatePendingHandoffCount")}\nupdatePendingHandoffCount;`, context);
	let map = {};
	map = api(map, "A", 1);
	assert.deepEqual(JSON.parse(JSON.stringify(map)), { A: 1 });
	map = api(map, "A", 1);
	assert.deepEqual(JSON.parse(JSON.stringify(map)), { A: 2 }, "并发两个待确认请求");
	map = api(map, "B", 1);
	map = api(map, "A", -1);
	assert.deepEqual(JSON.parse(JSON.stringify(map)), { A: 1, B: 1 }, "一个请求 settle 不影响另一个会话或另一个请求");
	map = api(map, "A", -1);
	map = api(map, "A", -1);
	assert.deepEqual(JSON.parse(JSON.stringify(map)), { B: 1 }, "归零删除且不出现负数");
	assert.deepEqual(JSON.parse(JSON.stringify(api(null, "A", 1))), { A: 1 });
	assert.deepEqual(JSON.parse(JSON.stringify(api(map, "", 1))), { B: 1 });
});

test("客户端纯函数：交接成功回执优先用宿主 handoffSubagentIds，旧宿主降级并入 subagentId", () => {
	const context = vm.createContext({});
	const api = vm.runInNewContext(`${extractFunction("handoffReceiptIds")}\nhandoffReceiptIds;`, context);
	const toJSON = (value) => JSON.parse(JSON.stringify(value));
	assert.deepEqual(toJSON(api({ handoffSubagentIds: ["h1", "", 3] }, ["old"])), ["h1"], "宿主权威列表直接采用并清洗非法项");
	assert.deepEqual(toJSON(api({ handoffSubagentIds: [] }, ["old"])), [], "宿主明确回空时清掉本地旧 id");
	assert.deepEqual(toJSON(api({ subagentId: "legacy" }, ["old"])), ["old", "legacy"], "旧宿主无该字段时并入 subagentId");
	assert.deepEqual(toJSON(api({ subagentId: "old" }, ["old"])), ["old"], "去重");
	assert.deepEqual(toJSON(api(null, ["old"])), ["old"], "失败回执不改 id 快照");
	assert.deepEqual(toJSON(api({}, ["old"])), ["old"]);
});

function createRootClient({ entries = [], handoffSubagentIds = [], failed = false } = {}) {
	const host = {
		entries,
		handoffSubagentIds,
		failure: { ok: true, failed, at: failed ? 100 : null, turnStartedAt: 1000, now: 35_000 },
	};
	const state = {
		current: "sess",
		byId: { sess: { cwd: "/work/session", updatedAt: 123, running: false, displayTitle: "Session A" } },
	};
	const workspaces = [{ workspaceId: "ws-1", path: "/work/session", title: "Session", createdAt: "2026-09-10T12:20:00.000Z" }];
	const client = hudClient({
		state,
		workspaces,
		current: "sess",
		respond: (call) => {
			if (call.url.endsWith("/session/failure")) return host.failure;
			if (call.url.endsWith("/subagents")) return { ok: true, entries: host.entries, handoffSubagentIds: host.handoffSubagentIds };
			if (call.url.endsWith("/git")) return { ok: true, isRepo: false };
			if (call.url.endsWith("/plans")) return { ok: true, plans: [] };
			if (call.url.endsWith("/outputs")) return { ok: true, files: [], limit: 10 };
			if (call.url.endsWith("/mcp")) return { ok: true, servers: [], total: 0, enabled: 0 };
			return {};
		},
	});
	return { client, host };
}

test("客户端状态优先级：交接子代理与后代不触发等待，其他普通子代理与主会话状态仍优先", async () => {
	const { client, host } = createRootClient({
		entries: [
			{ id: "handoff-1", parentId: "sess", activity: "running" },
			{ id: "handoff-child", parentId: "handoff-1", activity: "running" },
		],
		handoffSubagentIds: ["handoff-1"],
	});
	client.panel();
	client.runPolls();
	await settled();
	await settled();
	let session = moduleOf(client.panel(), "SessionModule");
	assert.equal(session.props.statusKey, "handoff");
	assert.equal(session.props.statusText, "statusHandoff", "测试夹具的语言绑定返回字典键，真实文案由字典测试覆盖");
	assert.equal(session.props.statusKind, "pending", "交接状态使用等待黄");
	let row = nodes(session.type(session.props)).find((node) => node?.type?.name === "SessionTitleRow");
	assert.equal(row.props.statusText, "statusHandoff", "交接标签也传入名称悬停框状态行");
	assert.equal(row.props.statusKey, "handoff");
	// 再加一个普通运行中子代理：等待子任务优先于交接状态。
	host.entries = [
		{ id: "handoff-1", parentId: "sess", activity: "running" },
		{ id: "handoff-child", parentId: "handoff-1", activity: "running" },
		{ id: "ordinary", parentId: "sess", activity: "running" },
	];
	client.runPolls();
	await settled();
	await settled();
	session = moduleOf(client.panel(), "SessionModule");
	assert.equal(session.props.statusKey, "subagents");
	assert.equal(session.props.statusText, "statusSubagents");
	// 去掉普通子代理并让上次失败：交接仍覆盖失败；交接结束后恢复失败。
	host.entries = [{ id: "handoff-1", parentId: "sess", activity: "running" }];
	host.failure = { ok: true, failed: true, at: 500, turnStartedAt: 1000, now: 35_000 };
	client.runPolls();
	await settled();
	await settled();
	session = moduleOf(client.panel(), "SessionModule");
	assert.equal(session.props.statusKey, "handoff");
	assert.equal(session.props.statusText, "statusHandoff");
	host.handoffSubagentIds = [];
	host.entries = [];
	client.runPolls();
	await settled();
	await settled();
	session = moduleOf(client.panel(), "SessionModule");
	assert.equal(session.props.statusKey, "failed");
	assert.equal(session.props.statusText, "statusFailed");
	assert.equal(session.props.statusKind, "failed");
});

test("客户端交接回执：ContextModule 收到成对回调，settle 后快照立即反映权威 id 与清空", async () => {
	const { client, host } = createRootClient();
	client.panel();
	client.runPolls();
	await settled();
	await settled();
	let panel = client.panel();
	let session = moduleOf(panel, "SessionModule");
	assert.equal(session.props.statusKey, "idle", "初始空闲");
	let context = moduleOf(panel, "ContextModule");
	assert.equal(typeof context.props.onHandoffStart, "function");
	assert.equal(typeof context.props.onHandoffSettled, "function");
	// 模拟成功回执：宿主返回活动 id，父级更新快照并立即拉取一次。
	host.handoffSubagentIds = ["handoff-from-receipt"];
	host.entries = [{ id: "handoff-from-receipt", parentId: "sess", activity: "running" }];
	context.props.onHandoffStart("sess");
	context.props.onHandoffSettled("sess", { ok: true, subagentId: "handoff-from-receipt", handoffSubagentIds: ["handoff-from-receipt"] });
	await settled();
	await settled();
	session = moduleOf(client.panel(), "SessionModule");
	assert.equal(session.props.statusKey, "handoff", "回执立即驱动交接标签");
	assert.equal(session.props.statusText, "statusHandoff");
	// 模拟失败回执：不改变已存在的快照（无 started），标签保持由权威列表决定。
	host.handoffSubagentIds = [];
	host.entries = [];
	context = moduleOf(client.panel(), "ContextModule");
	context.props.onHandoffSettled("sess", { handoffSubagentIds: [] });
	await settled();
	await settled();
	session = moduleOf(client.panel(), "SessionModule");
	assert.equal(session.props.statusKey, "idle", "宿主回执清空后恢复空闲");
	// 失败 settle 不抛错，也不修改快照。
	const before = session.props.statusText;
	assert.doesNotThrow(() => context.props.onHandoffSettled("sess", null));
	await settled();
	assert.equal(moduleOf(client.panel(), "SessionModule").props.statusText, before);
});

test("客户端接线：交接回调与可降级实现保留在源码中", () => {
	assert.match(clientSource, /props\.onHandoffStart\?\.\(targetSession\);/);
	assert.match(clientSource, /props\.onHandoffSettled\?\.\(targetSession, started \?\? \{\}\);/);
	assert.match(clientSource, /props\.onHandoffSettled\?\.\(targetSession, null\);/);
	assert.match(clientSource, /const beginHandoffRequest = \(targetSession\) => \{/);
	assert.match(clientSource, /const settleHandoffRequest = \(targetSession, started\) => \{/);
	assert.match(clientSource, /setPendingHandoffs\(\(previous\) => updatePendingHandoffCount\(previous, targetSession, 1\)\);/);
	assert.match(clientSource, /setPendingHandoffs\(\(previous\) => updatePendingHandoffCount\(previous, targetSession, -1\)\);/);
	assert.match(clientSource, /onHandoffStart: beginHandoffRequest,/);
	assert.match(clientSource, /onHandoffSettled: settleHandoffRequest,/);
	assert.match(clientSource, /if \(Array\.isArray\(body\.handoffSubagentIds\) && typeof setHandoffIds === "function"\)/);
	assert.match(clientSource, /setHandoffIds\(body\.handoffSubagentIds\.filter\(\(id\) => typeof id === "string" && id !== ""\)\);/);
	assert.match(clientSource, /if \(targetSession === sessionId\) void subagentsRefreshRef\.current\?\.\(\);/);
});
