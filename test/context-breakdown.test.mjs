// v0.21.6：上下文分段条的宿主侧估算（七类明细）。
import assert from "node:assert/strict";
import test from "node:test";
import { contextActivityOf, contextCategoryOf, contextTokensOf, estimateContextImageTokens, estimateContextMessage, shellProgramsOf } from "../lib/index.js";

test("estimateContextMessage：对齐 dsh-context 的文本与角色开销", () => {
	// "abcd" 4 字符 → ceil(4/4)=1，加块开销 4，再加角色开销 4。
	assert.equal(estimateContextMessage({ content: [{ type: "text", text: "abcd" }] }), 9);
	// 非 system 消息一律加角色开销，内容为空也加 4。
	// 空内容消息在 surface 侧已被 deriveEventMessage 返回 null，不会记进分类。
	assert.equal(estimateContextMessage({ content: [] }), 4);
	assert.equal(estimateContextMessage({}), 4);
	assert.equal(estimateContextMessage(null), 0);
	// system 消息走纯文本口径：不加块开销，只加角色开销。
	// 10 字符 → ceil(10/4)=3，加 4 = 7（若按块口径会是 3+4+4=11）。
	assert.equal(estimateContextMessage({ role: "system", content: [{ type: "text", text: "0123456789" }] }), 7);
	// 推理块与文本块同价（dsh-context 把两者放在同一个分支）。
	assert.equal(
		estimateContextMessage({ content: [{ type: "reasoning", text: "abcd" }] }),
		estimateContextMessage({ content: [{ type: "text", text: "abcd" }] }),
	);
	// 文本块为空也保留块开销（dsh-context 的 te(text || '')：4 + 4 角色开销）。
	assert.equal(estimateContextMessage({ content: [{ type: "text", text: "" }] }), 8);
	// 非对象块固定计一个块开销（+4 角色开销）。
	assert.equal(estimateContextMessage({ content: [null] }), 8);
	// 工具调用块：参数在事件里是字符串，按字符串长度计（不是 JSON.stringify 后的长度）。
	const args = "{\"command\":\"ls\"}";
	const call = estimateContextMessage({ content: [{ type: "tool-call", name: "bash", arguments: args }] });
	assert.equal(call, Math.ceil(4 / 4) + Math.ceil(args.length / 4) + 4 + 4);
});

test("estimateContextMessage：助手 / 开发者空消息不计 token，图片按附件尺寸换算", () => {
	// dsh-context 对内容为空的助手 / 开发者消息跳过计价。
	assert.equal(estimateContextMessage({ content: [] }, "assistant/message"), 0);
	assert.equal(estimateContextMessage({ content: [] }, "developer/message"), 0);
	assert.equal(estimateContextMessage({}, "assistant/message"), 0);
	// 用户消息空内容仍计角色开销。
	assert.equal(estimateContextMessage({ content: [] }, "user/message"), 4);

	// 图片按附件宽高做视觉网格换算（数值用 dsh-context 原算法实测固化）。
	assert.equal(estimateContextImageTokens(526, 608), 212);
	assert.equal(estimateContextImageTokens(762, 876), 422);
	assert.equal(estimateContextImageTokens(390, 1100), 299);
	assert.equal(estimateContextImageTokens(390, 1500), 398);
	// 超大图压缩到 1024 token 以内；非法宽高返回 null（退回 JSON 长度）。
	assert.ok(estimateContextImageTokens(4000, 3000) <= 1024);
	assert.equal(estimateContextImageTokens(0, 10), null);
	assert.equal(estimateContextImageTokens(10, Number.NaN), null);
	// 带附件宽高的图片块：网格 token + 块开销 4 + 角色开销 4。
	assert.equal(
		estimateContextMessage({ content: [{ type: "image", attachment: { width: 526, height: 608 } }] }),
		212 + 4 + 4,
	);
	// 缺少附件宽高时退回整块 JSON 长度：ceil(JSON.length / 4) + 块开销 4 + 角色开销 4。
	const bare = { type: "image", attachment: { attachmentId: "x" } };
	assert.equal(
		estimateContextMessage({ content: [bare] }),
		Math.ceil(JSON.stringify(bare).length / 4) + 4 + 4,
	);
});

test("contextCategoryOf：按事件类型与 source 归类", () => {
	assert.equal(contextCategoryOf("system/message"), "system");
	assert.equal(contextCategoryOf("developer/message"), "inject");
	assert.equal(contextCategoryOf("assistant/message"), "assistant");
	assert.equal(contextCategoryOf("tool/result"), "tool");
	assert.equal(contextCategoryOf("user/message", { kind: "user" }), "user");
	assert.equal(contextCategoryOf("user/message", { kind: "skill-invocation" }), "skill");
	assert.equal(contextCategoryOf("user/message", { kind: "skill-catalog" }), "skill");
	// 非用户来源（压缩摘要等）算注入内容。
	assert.equal(contextCategoryOf("user/message", { kind: "compaction" }), "inject");
	assert.equal(contextCategoryOf("user/message", { form: "queued" }), "inject");
	// dsh-context 的 Oe()：form 只要是字符串（含空串）就归为注入内容。
	assert.equal(contextCategoryOf("user/message", { form: "" }), "inject");
	assert.equal(contextCategoryOf(undefined, undefined), "user");
});

test("contextTokensOf：空消息不计入，按七类求和", () => {
	const tokens = contextTokensOf([
		{ type: "system/message", message: { role: "system", content: [{ type: "text", text: "abcd" }] } },
		{ type: "user/message", source: { kind: "user" }, message: { content: [{ type: "text", text: "abcd" }] } },
		// 内容为空的助手消息按 dsh-context 口径计 0（事件类型参与计价）。
		{ type: "assistant/message", message: { content: [] } },
		{ type: "user/message", message: null },
		null,
	]);
	assert.equal(tokens.system, 5);
	assert.equal(tokens.user, 9);
	assert.equal(tokens.assistant, 0);
	assert.equal(tokens.inject, 0);
	// 六类键齐全（tools 取官方值，不在事件估算里）。
	assert.deepEqual(Object.keys(tokens).sort(), ["assistant", "inject", "skill", "system", "tool", "user"].sort());
});

test("shellProgramsOf：拆分命令程序名并处理环境变量、路径、heredoc 与 run_code", () => {
	assert.deepEqual(shellProgramsOf("ls -la; echo hi | head -5", "bash"), ["ls", "echo", "head"]);
	assert.deepEqual(shellProgramsOf("cd /tmp && FOO=1 git status", "bash"), ["git"]);
	assert.deepEqual(shellProgramsOf("python3 - <<'PY'\nimport x\nprint(1)\nPY\necho done", "bash"), ["python3", "echo"]);
	assert.deepEqual(shellProgramsOf("/usr/bin/node app.js", "bash"), ["node"]);
	assert.deepEqual(shellProgramsOf("x = 1", "run_code"), ["run_code"]);
	assert.deepEqual(shellProgramsOf("", "bash"), ["shell"]);
});

test("contextActivityOf：独立累计工具、命令、技能，不依赖 dsh-context", () => {
	const events = [
		null,
		{ type: "tool/call", data: { callId: "c1", name: "bash", arguments: JSON.stringify({ command: "git status && echo hi" }) } },
		{ type: "tool/result", data: { toolCallId: "c1", message: { content: [{ type: "text", text: "ok" }] } } },
		{ type: "tool/call", data: { callId: "c2", name: "run_code", arguments: JSON.stringify({ code: "x = 1" }) } },
		{ type: "tool/result", data: { toolCallId: "c2", message: { content: [{ type: "text", text: "ok" }] } } },
		{ type: "tool/call", data: { callId: "c2s", name: "skill", arguments: JSON.stringify({ name: "computer-use" }) } },
		{ type: "tool/result", data: { toolCallId: "c2s", message: { content: [{ type: "text", text: "<skill_content name=\"computer-use\">" }] } } },
		{ type: "user/message", data: { source: { kind: "skill-invocation", name: "demo-skill" }, content: [{ type: "text", text: "hi" }] } },
		{ type: "tool/call", data: { callId: "c3", name: "read", arguments: "{}" } },
		// 没有结果的调用不计入 toolTally，但其他工具仍正常累计。
	];
	const activity = contextActivityOf(events);
	assert.deepEqual(activity.toolTally, { bash: 1, run_code: 1, skill: 1 });
	assert.equal(activity.toolCalls, 3, "toolCalls 恒等于 toolTally 合计（与悬停卡次数一致）");
	assert.deepEqual(activity.programTally, { git: 1, echo: 1, run_code: 1 });
	assert.equal(activity.commandRuns, 2);
	assert.deepEqual(activity.skillNames, ["computer-use", "demo-skill"]);

	// 代码模式（run_code）内层工具调用、后台命令与 job/settled 结算。
	const codeMode = contextActivityOf([
		{ type: "tool/call", data: { callId: "root", name: "run_code", arguments: JSON.stringify({ code: "x" }) } },
		{ type: "tool/ptc-dispatch-start", data: { rootCallId: "root", subCallId: "sub1", name: "bash", arguments: { command: "echo hi && git status" } } },
		{ type: "tool/ptc-dispatch", data: { rootCallId: "root", subCallId: "sub1", name: "bash", content: [{ type: "text", text: "hi" }] } },
		{ type: "tool/ptc-dispatch-start", data: { rootCallId: "root", subCallId: "sub2", name: "read", arguments: { file_path: "x" } } },
		{ type: "tool/ptc-dispatch", data: { rootCallId: "root", subCallId: "sub2", name: "read", content: [{ type: "text", text: "ok" }] } },
		{ type: "tool/result", data: { toolCallId: "root", message: { content: [{ type: "text", text: "done" }] } } },
		{ type: "tool/call", data: { callId: "bg", name: "bash", arguments: JSON.stringify({ command: "sleep 10", run_in_background: true }) } },
		{ type: "tool/result", data: { toolCallId: "bg", message: { content: [{ type: "text", text: "started background job bash-123\n" }] } } },
		{ type: "job/settled", data: { toolCall: { callId: "bg" }, status: "completed" } },
	]);
	assert.deepEqual(codeMode.toolTally, { run_code: 1, bash: 2, read: 1 }, "内层工具调用计入 toolTally");
	assert.equal(codeMode.toolCalls, 4, "外层 + 内层工具调用合计");
	assert.deepEqual(codeMode.programTally, { run_code: 1, echo: 1, git: 1, sleep: 1 }, "内层命令程序计入 programTally");
	assert.equal(codeMode.commandRuns, 3, "直接命令、内层命令与后台命令在结束后各计一次");
});

test("contextActivityOf：技能名只认合法技能块，正文里引用的示例标记不算已加载技能", () => {
	const events = [
		// 真实会话里的误报来源：用 read 读 context-breakdown.js 自身注释，正文中间出现 name="..." 的示例标记。
		{ type: "tool/call", data: { callId: "r1", name: "read", arguments: "{}" } },
		{ type: "tool/result", data: { toolCallId: "r1", message: { content: [{ type: "text", text: "<path>/x/lib/context-breakdown.js</path>\n449: * - skillNames：`<skill_content name=\"...\">` 标记" }] } } },
		// 即使非 skill 工具的正文以标记开头（如 grep / head 输出），也不算加载技能。
		{ type: "tool/call", data: { callId: "r2", name: "read", arguments: "{}" } },
		{ type: "tool/result", data: { toolCallId: "r2", message: { content: [{ type: "text", text: "<skill_content name=\"fake-skill\">" }] } } },
		// 调用名未知的结果按开头标记提取（兼容缺少 tool/call 的旧日志）；省略号等不合法技能名被过滤。
		{ type: "tool/result", data: { toolCallId: "unknown-1", message: { content: [{ type: "text", text: "<skill_content name=\"legacy-skill\">" }] } } },
		{ type: "tool/result", data: { toolCallId: "unknown-2", message: { content: [{ type: "text", text: "<skill_content name=\"...\">" }] } } },
		// skill 工具结果：正常提取（标记前允许空白）。
		{ type: "tool/call", data: { callId: "s1", name: "skill", arguments: JSON.stringify({ name: "opencli-browser" }) } },
		{ type: "tool/result", data: { toolCallId: "s1", message: { content: [{ type: "text", text: "\n<skill_content name=\"opencli-browser\">\n<skill_resources>" }] } } },
		// skill-invocation 来源名同样按官方技能名语法校验。
		{ type: "user/message", data: { source: { kind: "skill-invocation", name: "..." }, content: [{ type: "text", text: "hi" }] } },
		{ type: "user/message", data: { source: { kind: "skill-invocation", name: "customize-dsh-plugins" }, content: [{ type: "text", text: "<skill_content name=\"customize-dsh-plugins\">" }] } },
	];
	const activity = contextActivityOf(events);
	assert.deepEqual(activity.skillNames, ["legacy-skill", "opencli-browser", "customize-dsh-plugins"]);
	// toolTally 只统计能对上 tool/call 的结果（r1、r2、s1），未知调用名不计入也不报错。
	assert.deepEqual(activity.toolTally, { read: 2, skill: 1 });
	assert.equal(activity.toolCalls, 3);
});

// v0.21.6：宿主 context/breakdown 路由（真实 host 分发 + 信任围栏）。
import { createHarness } from "./helpers/host-harness.mjs";

function fakeSessions(events) {
	const session = {
		header: { cwd: process.cwd() },
		// surface.nodes 是事件序号数组（DSH 的 SessionSurface）。
		surface: { nodes: events.map((event) => event.seq), contentGeneration: 1 },
		eventAt: (seq) => events.find((event) => event.seq === seq),
		snapshotEvents: () => events,
		deriveEventMessage: (event) => event.message,
	};
	return { get: (id) => (id === "fixture" ? session : undefined) };
}

test("context/breakdown：扫描 surface 后按七类汇总并带缓存", { timeout: 30000 }, async () => {
	const events = [
		{ seq: 1, type: "system/message", data: {}, message: { role: "system", content: [{ type: "text", text: "abcd" }] } },
		{ seq: 2, type: "user/message", data: { source: { kind: "user" } }, message: { content: [{ type: "text", text: "abcd" }] } },
		{ seq: 3, type: "user/message", data: {}, message: null },
	];
	const { call } = createHarness(process.cwd(), { sessions: fakeSessions(events) });
	const body = await call("context/breakdown", {});
	assert.equal(body.status, 200, JSON.stringify(body));
	assert.equal(body.available, true);
	assert.equal(body.count, 2, "空消息不计入");
	assert.equal(body.tokens.system, 5);
	assert.equal(body.tokens.user, 9);
	// 第二次命中缓存，结果不变。
	const again = await call("context/breakdown", {});
	assert.deepEqual(again.tokens, body.tokens);
});

test("context/breakdown：响应附带工具/命令/技能统计，供上下文模块悬停卡使用", { timeout: 30000 }, async () => {
	const toolResult = (callId, text) => ({
		seq: 0,
		type: "tool/result",
		data: { toolCallId: callId, message: { role: "tool", source: { kind: "tool", callId }, content: [{ type: "text", text }] } },
	});
	const result1 = { ...toolResult("c1", "ok"), seq: 2, message: { role: "tool", content: [{ type: "text", text: "ok" }] } };
	const result2 = { ...toolResult("c2", "<skill_content name=\"computer-use\">"), seq: 4, message: { role: "tool", content: [{ type: "text", text: "<skill_content name=\"computer-use\">" }] } };
	const events = [
		{ seq: 1, type: "tool/call", data: { callId: "c1", name: "bash", arguments: JSON.stringify({ command: "git status && echo hi" }) } },
		result1,
		{ seq: 3, type: "tool/call", data: { callId: "c2", name: "skill", arguments: "{}" } },
		result2,
		{ seq: 5, type: "user/message", data: { source: { kind: "skill-invocation", name: "demo-skill" }, content: [{ type: "text", text: "hi" }] }, message: { content: [{ type: "text", text: "hi" }] } },
	];
	const { call } = createHarness(process.cwd(), { sessions: fakeSessions(events) });
	const body = await call("context/breakdown", {});
	assert.equal(body.status, 200, JSON.stringify(body));
	assert.equal(body.stats.toolCalls, 2, "工具调用总次数（与悬停卡次数同口径：toolTally 合计）");
	assert.deepEqual(body.stats.toolTally, { bash: 1, skill: 1 });
	assert.deepEqual(body.stats.programTally, { git: 1, echo: 1 });
	assert.equal(body.stats.commandRuns, 1);
	assert.deepEqual(body.stats.skillNames, ["computer-use", "demo-skill"]);
	const again = await call("context/breakdown", {});
	assert.deepEqual(again.stats, body.stats, "缓存命中时统计不丢失");
});

test("context/breakdown：工具调用次数按全会话事件累计，压缩后 surface 缩减不与悬停卡不一致", { timeout: 30000 }, async () => {
	const toolResult = (seq, callId, text) => ({
		seq,
		type: "tool/result",
		data: { toolCallId: callId, message: { role: "tool", source: { kind: "tool", callId }, content: [{ type: "text", text }] } },
		message: { role: "tool", content: [{ type: "text", text }] },
	});
	const events = [
		{ seq: 1, type: "tool/call", data: { callId: "c1", name: "read", arguments: "{}" } },
		toolResult(2, "c1", "ok"),
		{ seq: 3, type: "tool/call", data: { callId: "c2", name: "bash", arguments: JSON.stringify({ command: "ls -la" }) } },
		toolResult(4, "c2", "file-a\nfile-b"),
		{ seq: 5, type: "tool/call", data: { callId: "c3", name: "skill", arguments: JSON.stringify({ name: "dsh-doc" }) } },
		toolResult(6, "c3", "<skill_content name=\"dsh-doc\">\n<skill_resources>"),
	];
	const sessions = fakeSessions(events);
	// 模拟压缩 / 裁剪：旧工具结果被替换出 surface，只剩最后一条技能结果节点。
	sessions.get("fixture").surface.nodes = [6];
	const { call } = createHarness(process.cwd(), { sessions });
	const body = await call("context/breakdown", {});
	assert.equal(body.status, 200, JSON.stringify(body));
	assert.equal(body.count, 1, "当前 surface 只剩一条消息节点");
	// 修复前 toolCalls 取当前 surface 的 tool/result 节点数（1），与悬停卡「工具调用 3 项 · 3 次」不一致。
	assert.equal(body.stats.toolCalls, 3, "工具调用次数按全会话事件累计，不随 surface 缩减");
	const tallyTotal = Object.values(body.stats.toolTally).reduce((sum, count) => sum + count, 0);
	assert.equal(body.stats.toolCalls, tallyTotal, "恒等于悬停卡展示的工具次数（toolTally 合计）");
	assert.deepEqual(body.stats.toolTally, { read: 1, bash: 1, skill: 1 });
	assert.deepEqual(body.stats.skillNames, ["dsh-doc"]);
});

for (const mode of ["live", "live-seq", "inspectSession", "observeSession"]) {
	test("上下文节点未变时更新代码模式的命令和技能统计：" + mode, async () => {
		const events = [
			{ seq: 0, type: "user/message", surfaceOp: "append", data: { content: [{ type: "text", text: "hello" }] } },
		];
		const session = fakeSessions(events).get("fixture");
		let derived = 0;
		session.deriveEventMessage = (event) => { derived += 1; return event.data; };
		if (mode === "live-seq") Object.defineProperty(session, "seq", { get: () => events.length });
		const { call } = createHarness(process.cwd(), {
			sessions: { get: () => mode.startsWith("live") ? session : undefined },
			sessionQuery: mode === "observeSession" ? { observeSession: async () => ({ events }) }
				: { inspectSession: async (_, read) => read(session) },
		});
		const first = await call("context/breakdown");
		assert.equal(first.stats.toolCalls, 0);
		events.push(
			{ seq: 1, type: "tool/ptc-dispatch-start", data: { name: "bash", subCallId: "sub", arguments: { command: "git status" } } },
			{ seq: 2, type: "tool/ptc-dispatch", data: { name: "bash", subCallId: "sub", content: [] } },
			{ seq: 3, type: "tool/ptc-dispatch", data: { name: "skill", arguments: { name: "test-skill" } } },
		);
		const next = await call("context/breakdown");
		assert.equal(next.stats.toolCalls, 2);
		assert.equal(next.stats.commandRuns, 1);
		assert.deepEqual(next.stats.programTally, { git: 1 });
		assert.deepEqual(next.stats.skillNames, ["test-skill"]);
		assert.deepEqual(next.tokens, first.tokens);
		assert.deepEqual((await call("context/breakdown")).stats, next.stats);
		if (mode !== "observeSession") assert.equal(derived, 1);
	});
}

test("context/breakdown：追加节点后缓存必须失效（v0.21.7 回归）", { timeout: 30000 }, async () => {
	// contentGeneration 只在 surface 被替换/投影时递增，普通追加不动它。
	// 旧实现的缓存键只看 contentGeneration，导致明细冻结在首次快照上。
	const events = [
		{ seq: 1, type: "system/message", data: {}, message: { role: "system", content: [{ type: "text", text: "abcd" }] } },
		{ seq: 2, type: "user/message", data: { source: { kind: "user" } }, message: { content: [{ type: "text", text: "abcd" }] } },
	];
	const sessions = fakeSessions(events);
	const { call } = createHarness(process.cwd(), { sessions });
	const first = await call("context/breakdown", {});
	assert.equal(first.status, 200, JSON.stringify(first));
	assert.equal(first.tokens.assistant, 0);
	// 追加一条助手消息：节点变多，但 contentGeneration 仍然是 1。
	events.push({ seq: 3, type: "assistant/message", data: {}, message: { content: [{ type: "text", text: "abcd" }] } });
	sessions.get("fixture").surface.nodes = events.map((event) => event.seq);
	const second = await call("context/breakdown", {});
	assert.equal(second.tokens.assistant, 9, "追加后必须重新计算");
	assert.equal(second.count, 3);
});

test("context/breakdown：未知会话与不支持 surface 的会话被拒绝", { timeout: 30000 }, async () => {
	const { call } = createHarness(process.cwd(), { sessions: { get: (id) => (id === "fixture" ? { header: { cwd: process.cwd() } } : undefined) } });
	const noSurface = await call("context/breakdown", {});
	assert.equal(noSurface.status, 503, JSON.stringify(noSurface));
	const unknown = await call("context/breakdown", { sessionId: "missing" });
	assert.equal(unknown.status, 404, JSON.stringify(unknown));
});

// v0.23.2：会话不在 live 表（web 刷新后宿主尚未装回内存）时冷读持久化日志。
test("context/breakdown：live 会话缺失时走 sessionQuery.inspectSession 冷读", { timeout: 30000 }, async () => {
	const events = [
		{ seq: 1, type: "system/message", data: {}, message: { role: "system", content: [{ type: "text", text: "abcd" }] } },
		{ seq: 2, type: "user/message", data: { source: { kind: "user" } }, message: { content: [{ type: "text", text: "abcd" }] } },
	];
	const coldSession = {
		id: "fixture",
		header: { cwd: process.cwd() },
		surface: { nodes: [1, 2], contentGeneration: 1 },
		snapshotEvents: () => events,
		deriveEventMessage: (event) => event.message,
	};
	const seen = [];
	const { call } = createHarness(process.cwd(), {
		sessions: { get: () => undefined },
		sessionQuery: {
			inspectSession: async (id, read) => {
				seen.push(id);
				return id === "fixture" ? read(coldSession) : null;
			},
		},
	});
	const body = await call("context/breakdown", {});
	assert.equal(body.status, 200, JSON.stringify(body));
	assert.equal(body.available, true);
	assert.equal(body.count, 2);
	assert.equal(body.tokens.system, 5);
	assert.equal(body.tokens.user, 9);
	assert.deepEqual(seen, ["fixture"]);
	// 第二次请求命中冷读缓存：不再重新派生消息。
	const again = await call("context/breakdown", {});
	assert.equal(again.status, 200);
	assert.equal(again.count, 2);
});

test("context/breakdown：冷读也找不到会话时返回 404", { timeout: 30000 }, async () => {
	const { call } = createHarness(process.cwd(), {
		sessions: { get: () => undefined },
		sessionQuery: { inspectSession: async () => null },
	});
	const body = await call("context/breakdown", {});
	assert.equal(body.status, 404);
	assert.equal(body.ok, false);
});

test("当前 DSH 冷读接口重放模型表面，释放观察对象并区分会话缺失", async () => {
	let disposals = 0;
	const events = [
		{ seq: 0, type: "system/message", surfaceOp: "append", data: { message: { role: "system", content: [{ type: "text", text: "base" }] } } },
		{ seq: 1, type: "user/message", surfaceOp: "append", data: { source: { kind: "user" }, content: [{ type: "text", text: "old" }] } },
		{ seq: 2, type: "user/message", surfaceOp: { startSeq: 1, endSeq: 1 }, data: { source: { kind: "compaction" }, content: [{ type: "text", text: "summary" }] } },
	];
	const { call } = createHarness(process.cwd(), {
		sessions: { get: () => undefined },
		sessionQuery: {
			async observeSession(id, options) {
				assert.equal(options.projectionMode, "none");
				if (id !== "observed-test") throw Object.assign(new Error("missing"), { code: "SESSION_QUERY_SESSION_NOT_FOUND" });
				return { events, [Symbol.dispose]() { disposals += 1; } };
			},
		},
	});
	const cold = await call("context/breakdown", { sessionId: "observed-test" });
	assert.equal(cold.status, 200);
	assert.equal(cold.count, 2);
	assert.equal(cold.tokens.user, 0);
	assert.ok(cold.tokens.inject > 0);
	assert.equal(disposals, 1);
	assert.equal((await call("context/breakdown", { sessionId: "missing" })).status, 404);
});
