// dsh-awesome-hud — v0.23.2：会话失败状态（宿主判定 + 客户端标签）回归。
//  1) 宿主 sessionFailureOf：只把 turn/end 的 error 视为失败，并在下一次 turn/start 清除；
//  2) 路由白名单放行 session/failure；
//  3) 客户端失败状态标签的文案与样式接线。
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { sessionFailureOf } from "../lib/index.js";
import { createHarness } from "./helpers/host-harness.mjs";
import { STATUS_KEYS } from "../lib/status.js";
import { hudClient, extractFunctionFrom } from "./helpers/client-harness.mjs";

const clientSource = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");
const hostSource = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");

/** 构造 turn/end 事件（reason.kind 为 DSH 的轮次结束原因）。 */
function turnEnd(kind, at = 1000) {
	return { type: "turn/end", time: at, data: { reason: { kind } } };
}

test("sessionFailureOf：异常结束判定为失败并记录时间", () => {
	const result = sessionFailureOf([{ type: "turn/start", time: 1 }, turnEnd("error", 1234)]);
	assert.equal(result.failed, true);
	assert.equal(result.at, 1234);
});

test("sessionFailureOf：正常完成 / 主动停止 / token 上限 / 拒绝执行都不算失败", () => {
	for (const kind of ["completed", "aborted", "interrupted", "max-tokens", "blocked", "forked"]) {
		assert.deepEqual(sessionFailureOf([turnEnd(kind)]), { failed: false, at: null }, kind);
	}
});

test("sessionFailureOf：没有轮次结束事件时保持非失败", () => {
	assert.deepEqual(sessionFailureOf([]), { failed: false, at: null });
	assert.deepEqual(sessionFailureOf([{ type: "turn/start", time: 5 }]), { failed: false, at: null });
});

test("sessionFailureOf：新的轮次开始会清除上一轮的失败", () => {
	const events = [turnEnd("error", 900), { type: "turn/start", time: 1000 }];
	assert.deepEqual(sessionFailureOf(events), { failed: false, at: null });
	// 本轮再次失败时重新标记
	assert.deepEqual(sessionFailureOf([...events, turnEnd("error", 1500)]), { failed: true, at: 1500 });
});

test("STATUS_KEYS 含失败键；会话状态优先级测试见 status-settings.test.mjs", () => {
	assert.ok(STATUS_KEYS.includes("failed"));
});

test("宿主路由白名单放行 session/failure，并注册对应的 RPC 方法", () => {
	assert.match(hostSource, /method === "session\/failure"/);
	assert.match(hostSource, /async "session\/failure"\(payload\)/);
	assert.match(hostSource, /sessionTurnOutcomeOf\(ownEvents\)/);
});

test("宿主状态接口报告本轮完成和中断，随后开始的新轮清掉旧结果", async () => {
	const start = { type: "turn/start", time: 10 };
	let events = [start, turnEnd("completed")];
	const session = { header: { cwd: process.cwd() }, snapshotEvents: () => events };
	const host = createHarness(process.cwd(), { sessions: { get: () => session } });
	assert.equal((await host.call("session/failure")).turnEndReason, "completed");
	events = [...events, start];
	assert.equal((await host.call("session/failure")).turnEndReason, null);
	events = [...events, turnEnd("interrupted")];
	assert.equal((await host.call("session/failure")).turnEndReason, "interrupted");
});

test("客户端：失败状态使用红色标签，并在会话轮询里刷新", () => {
	const statusView = extractFunctionFrom(clientSource, "sessionStatusView");
	assert.match(statusView, /case "failed": return \{ kind: "failed", textKey: "statusFailed", color: "var\(--dsw-alias-state-error-primary\)" \}/);
	assert.match(clientSource, /\.hud-chip\[data-kind=failed\]\{color:var\(--dsw-alias-state-error-primary\)/);
	const [dicts] = hudClient().dictionaries;
	assert.equal(dicts.zh.statusFailed, "失败");
	assert.equal(dicts.en.statusFailed, "Failed");
	// 轮询：失败查询加入了会话级 polls，并在状态推导中生效。
	assert.match(clientSource, /const refreshSessionFailure = singleFlight\(async \(\) =>/);
	assert.match(clientSource, /const polls = \[refreshGit, refreshSubagents, refreshPlans, refreshSessionFailure\];/);
	assert.match(clientSource, /failed: sessionFailure\?\.failed === true/);
});
