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
