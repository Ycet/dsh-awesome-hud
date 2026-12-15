// dsh-awesome-hud — 会话状态推导（纯函数，host 与 client 双端共享同一份映射语义）
// 需求状态：任务中 / 待审批 / 空闲中 / 待回答 / 等待子任务
// 优先级（Q4 已确认）：待审批 > 待回答 > 等待子任务 > 任务中 > 空闲中
// 输入为最小标量集合（无 live 对象）；client 侧镜像同逻辑，修改必须同步（见 lib/client.js）。

export const STATUS_KEYS = Object.freeze([
	"awaiting-approval",
	"awaiting-answer",
	"waiting-subagents",
	"running",
	"failed",
	"idle",
]);

/**
 * @param {object} input
 * @param {boolean} input.running agent 是否正在运行（SessionListEntry.running / agent.status）
 * @param {string|undefined} input.pendingInteraction 'approval' | 'plan-review' | 'question' | undefined
 * @param {boolean} input.subagentActive 是否存在正在运行的子代理（后代树中 activity==='running'）
 * @param {boolean} input.failed 最近一次回合是否以 error 结束（宿主 session/failure 接口判定；新回合开始即清除）
 * @returns 上述 STATUS_KEYS 之一
 */
export function deriveSessionStatus({ running = false, pendingInteraction, subagentActive = false, failed = false }) {
	if (pendingInteraction === "approval") return "awaiting-approval";
	if (pendingInteraction === "question" || pendingInteraction === "plan-review") return "awaiting-answer";
	if (subagentActive) return "waiting-subagents";
	if (running) return "running";
	// v0.23.2：回合以 error 结束后显示失败；有新回合开始（running）时上面已优先返回任务中。
	if (failed) return "failed";
	return "idle";
}

/**
 * 子代理状态映射：activity + 宿主判定的结束状态 → 展示键。
 *
 * 宿主（lib/index.js 的 `subagents` 接口）会给出 `status`：
 *   - running：仍在执行（activity==="running" 时以活动状态为准）；
 *   - failed：最后一次回合因错误结束（turn/end 的 reason.kind === "error"）；
 *   - done：正常结束或没有失败证据。
 * 旧宿主不带 status 时保持 v0.22.0 的行为（仅区分执行中/已完成）。
 * @param activity 子代理活动状态（running / inactive）。
 * @param status 宿主判定的结束状态（running / failed / done，可选）。
 * @returns "running" | "failed" | "done"（对应客户端状态标签的展示键）。
 */
export function subagentStatusKey(activity, status) {
	if (activity === "running" || status === "running") return "running";
	if (status === "failed") return "failed";
	return "done";
}

/**
 * 「正在压缩上下文」的判定窗口。
 * 官方 compaction 会在会话日志里写一对标记：`compaction/start` → … → `compaction/end`。
 * 宿主崩溃或进程被替换时可能只留下未配对的 start，这里用一个时间窗口兜底，
 * 超过窗口即视为陈旧标记，避免压缩按钮被永久置灰。
 */
export const COMPACTING_MAX_AGE_MS = 10 * 60 * 1000;

/** 与「压缩」相关的会话事件类型（只关心打开/关闭这一对）。 */
export const COMPACTION_EVENT_TYPES = Object.freeze(["compaction/start", "compaction/end"]);

/**
 * 根据会话事件序列判断当前是否正在压缩上下文。
 * 取最后一条 compaction 标记：是 `compaction/start` 且未超过有效期 → true，其余一律 false。
 * @param events 会话事件数组（可为快照或增量，顺序按发生时间）。
 * @param options.now 当前时间戳（毫秒），默认 Date.now()。
 * @param options.maxAgeMs 未配对 start 的有效期，默认 COMPACTING_MAX_AGE_MS。
 * @returns {boolean} 正在压缩上下文。
 */
export function sessionCompactingOf(events, options = {}) {
	if (!Array.isArray(events) || events.length === 0) return false;
	const now = Number.isFinite(options.now) ? options.now : Date.now();
	const maxAgeMs = Number.isFinite(options.maxAgeMs) ? options.maxAgeMs : COMPACTING_MAX_AGE_MS;
	let marker = null;
	for (const event of events) {
		if (event === null || typeof event !== "object") continue;
		if (!COMPACTION_EVENT_TYPES.includes(event.type)) continue;
		marker = event;
	}
	if (marker === null || marker.type !== "compaction/start") return false;
	const time = Number.isFinite(marker.time) ? marker.time : now;
	return now - time <= maxAgeMs;
}

/**
 * v0.25.1：读取最近一次 `turn/start` 的发起时间，供会话状态标签显示实时用时。
 *
 * 只接受带有限数字 `time` 的事件；fork 继承的前缀由调用方先用 `ownSessionEvents` 剔除。
 * 取最近一次开始时间而非只认仍在开放的回合：等待子任务时主回合可能已结束，
 * 但后台子任务仍属于同一任务，计时应从这轮的起点连续计算。
 * @param events 会话自身的 durable 事件（升序）。
 * @returns Unix 毫秒时间；没有可用的 `turn/start` 时返回 null。
 */
export function sessionLastTurnStartedAt(events) {
	let startedAt = null;
	for (const event of Array.isArray(events) ? events : []) {
		if (event === null || typeof event !== "object" || event.type !== "turn/start") continue;
		if (typeof event.time === "number" && Number.isFinite(event.time)) startedAt = event.time;
	}
	return startedAt;
}
