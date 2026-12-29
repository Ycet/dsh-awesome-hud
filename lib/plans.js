// dsh-awesome-hud — 计划清单推导（纯函数）
//
// 数据源：会话日志（Session.snapshotEvents / 旧 Session.events）中的 exit_plan_mode 记录。
//   - 计划产出   = tool/call 事件（name === "exit_plan_mode"，arguments 为 JSON，
//                 含 markdown 全文的 plan 字段）
//   - DSH 0.4+ 的 PTC（run_code）嵌套调用不产生顶层 tool/call / tool/result，
//     而是记录 tool/ptc-dispatch-start 与 tool/ptc-dispatch（arguments 为对象，
//     结果在 content 与 isError 中），按相同的产出与结果口径处理。
//   - 审批结论   = 以 callId 配对的 tool/result 事件：
//                   带 error → 拒审/要求修改/打断审查（discarded）
//                   无 error → 再按结果文案区分（计划审查工具固定输出英文渲染文案）：
//                     ·「Plan approved」→ 审批通过（approved）
//                     ·「dismissed the plan review」→ 关闭审查（discarded）：
//                       桌面端计划审查卡片的「要求修改」按钮只是关掉评审、回到输入框，
//                       工具会以成功结果返回 { approved: false }、计划模式仍在生效，
//                       从 DSH 0.2.1-rc.5 起不再抛错，必须按已废弃处理。
//                     · 文案不认识（后续版本可能改词）→ 有 plan/mode 事件时按
//                       「结果之后、下一次审查调用之前是否退出计划模式」判定；
//                       旧日志没有 plan/mode 事件时沿用「成功即已执行」的旧口径。
//   - 自动废弃   = 无配对 result 时，若该 call 之后会话日志出现 plan/mode
//                 { active: false }（用户以 /plan off 或切模式离开而无审批结论），
//                 则该计划自动标记为已废弃；否则保持待审批（pending）。
// 优先级：有配对 result 时以 result 为准；计划行的 title 取首个 # 标题，
// 无标题时行标签回退 planExcerptOf 截取正文。

export const PLAN_CALL_NAME = "exit_plan_mode";
export const PLAN_STATUS = Object.freeze({
	PENDING: "pending",
	APPROVED: "approved",
	DISCARDED: "discarded",
});

/** 审批通过的结果文案（计划审查工具固定输出英文）。 */
const APPROVED_RESULT_PATTERN = /plan approved/i;
/** 关闭审查/要求修改的结果文案：桌面端只关掉评审，工具以成功结果返回 { approved: false }。 */
const DISMISSED_RESULT_PATTERN = /dismissed the plan review/i;

/** 提取计划 markdown 的首个 # 标题（1-6 级）；无标题返回 null。 */
export function planTitleOf(plan) {
	if (typeof plan !== "string" || plan.trim() === "") return null;
	for (const line of plan.split("\n")) {
		const match = /^#{1,6}\s+(.+?)\s*$/.exec(line);
		if (match !== null && match[1].trim() !== "") return match[1].trim();
	}
	return null;
}

/** 无标题时行标签使用的正文摘要（空白折叠后前 40 字符）。 */
export function planExcerptOf(plan, max = 40) {
	const text = String(plan ?? "")
		.replace(/\s+/g, " ")
		.trim();
	if (text === "") return "";
	return text.length > max ? `${text.slice(0, max)}…` : text;
}

function isRecord(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** 解析工具参数，兼容 tool/call 的 JSON 字符串与 PTC 调度的对象，返回 plan 字符串；无效输入返回 null。 */
function planOfArguments(argumentsRaw) {
	let parsed = argumentsRaw;
	if (typeof argumentsRaw === "string") {
		try {
			parsed = JSON.parse(argumentsRaw);
		} catch {
			return null;
		}
	}
	if (!isRecord(parsed) || typeof parsed.plan !== "string") return null;
	return parsed.plan.trim() === "" ? null : parsed.plan;
}

/** 先识别新版工具消息，再兼容旧 source、嵌套结果块和直接 callId。 */
function callIdOfResult(event) {
	const message = event.data?.message;
	for (const id of [message?.toolCallId, message?.source?.callId]) {
		if (typeof id === "string" && id !== "") return id;
	}
	if (isRecord(message) && Array.isArray(message.content)) {
		for (const block of message.content) {
			if (isRecord(block) && block.type === "tool-result" && typeof block.toolCallId === "string" && block.toolCallId !== "") return block.toolCallId;
		}
	}
	const direct = event.data?.callId;
	if (typeof direct === "string" && direct !== "") return direct;
	return null;
}

/** 新版错误标记在消息上；旧结果块只检查对应调用，避免其它结果污染该计划。 */
function isResultError(event, callId) {
	if (event.data?.error !== undefined && event.data?.error !== null) return true;
	const message = event.data?.message;
	if (message?.isError === true) return true;
	if (isRecord(message) && Array.isArray(message.content)) {
		for (const block of message.content) {
			if (isRecord(block) && block.type === "tool-result" && block.toolCallId === callId && block.isError === true) return true;
		}
	}
	return false;
}

/** 收集 tool/result 的可见文案（兼容新版文本块与旧嵌套结果块）。 */
function resultTextOf(event) {
	const parts = [];
	const visit = (blocks) => {
		if (!Array.isArray(blocks)) return;
		for (const block of blocks) {
			if (!isRecord(block)) continue;
			if (typeof block.text === "string") parts.push(block.text);
			if (Array.isArray(block.content)) visit(block.content);
		}
	};
	visit(event.data?.message?.content);
	visit(event.data?.content);
	return parts.join("\n");
}

/**
 * 扫描会话日志，推导全部计划清单及其状态。
 * 返回按产出顺序（日志顺序，即旧 → 新）排列的计划数组；
 * 每条为 { id, status, title, excerpt, time, plan }。
 * 非法/不可解析的调用记录被跳过（不产生计划行）。
 */
export function scanPlanEvents(events) {
	const calls = new Map(); // callId → 计划状态收集
	const results = new Map(); // callId → { resultError, resultIndex, resultText }（result 可能先于 call 出现，需跨序配对）
	const order = [];        // callId 产出顺序
	if (!Array.isArray(events)) return [];

	/** 记录一条新的计划产出；若结果先到，一并补上配对信息。 */
	const ensureCall = (callId, plan, event, eventIndex) => {
		const existing = calls.get(callId);
		if (existing !== undefined) return existing;
		const call = {
			id: callId,
			status: null, // result 决定：见下方推断
			title: planTitleOf(plan),
			excerpt: planExcerptOf(plan),
			time: typeof event.time === "number" ? event.time : null,
			plan,
			hasResult: false,
			resultError: false,
			resultIndex: null,
			resultText: "",
			eventIndex,
		};
		calls.set(callId, call);
		order.push(callId);
		const pendingResult = results.get(callId);
		if (pendingResult !== undefined) {
			call.hasResult = true;
			call.resultError = pendingResult.resultError;
			call.resultIndex = pendingResult.resultIndex;
			call.resultText = pendingResult.resultText;
		}
		return call;
	};

	for (const [eventIndex, event] of events.entries()) {
		if (!isRecord(event)) continue;
		if (event.type === "tool/call" && isRecord(event.data) && event.data.name === PLAN_CALL_NAME) {
			const plan = planOfArguments(event.data.arguments);
			if (plan === null) continue; // 非有效计划产出（如其它同名工具或参数损坏）
			const callId = typeof event.data.callId === "string" && event.data.callId !== ""
				? event.data.callId
				: `plan-${event.seq ?? order.length}`;
			ensureCall(callId, plan, event, eventIndex);
			continue;
		}
		// PTC 嵌套调用：开始事件只登记计划，完成事件携带结果与错误标记。
		if ((event.type === "tool/ptc-dispatch-start" || event.type === "tool/ptc-dispatch")
			&& isRecord(event.data) && event.data.name === PLAN_CALL_NAME) {
			const data = event.data;
			const callId = typeof data.subCallId === "string" && data.subCallId !== ""
				? data.subCallId
				: `plan-${event.seq ?? order.length}`;
			const isDispatch = event.type === "tool/ptc-dispatch";
			let call = calls.get(callId);
			if (call === undefined) {
				const plan = planOfArguments(data.arguments);
				if (plan === null) continue; // 参数缺失或损坏的 PTC 计划调用同样跳过
				call = ensureCall(callId, plan, event, eventIndex);
			}
			if (isDispatch) {
				call.hasResult = true;
				call.resultError = data.isError === true;
				call.resultIndex = eventIndex;
				call.resultText = resultTextOf(event);
			}
			continue;
		}
		if (event.type === "tool/result" && isRecord(event.data)) {
			const callId = callIdOfResult(event);
			if (callId === null) continue;
			const call = calls.get(callId);
			if (call === undefined) {
				results.set(callId, {
					resultError: isResultError(event, callId),
					resultIndex: eventIndex,
					resultText: resultTextOf(event),
				});
				continue;
			}
			call.hasResult = true;
			call.resultError = isResultError(event, callId);
			call.resultIndex = eventIndex;
			call.resultText = resultTextOf(event);
			continue;
		}
	}

	// 无配对 result 的计划：检查其后是否存在 plan/mode active=false（自动废弃）。
	const hasPlanModeEvents = events.some((event) => isRecord(event) && event.type === "plan/mode");
	for (const callId of order) {
		const call = calls.get(callId);
		if (!call.hasResult) {
			call.status = hasLaterPlanExit(events, call.eventIndex) ? PLAN_STATUS.DISCARDED : PLAN_STATUS.PENDING;
			continue;
		}
		if (call.resultError) {
			call.status = PLAN_STATUS.DISCARDED;
			continue;
		}
		// 成功结果还要区分「审批通过」与「要求修改/关闭审查」：后者不再是错误，
		// 而是计划模式未退出的 { approved: false }（DSH 0.2.1-rc.5 起）。
		if (DISMISSED_RESULT_PATTERN.test(call.resultText)) {
			call.status = PLAN_STATUS.DISCARDED;
			continue;
		}
		if (APPROVED_RESULT_PATTERN.test(call.resultText)) {
			call.status = PLAN_STATUS.APPROVED;
			continue;
		}
		// 文案不认识（后续版本可能改词）：有 plan/mode 事件时看该结果后、下一次审查前是否退出模式。
		call.status = hasPlanModeEvents
			? (hasPlanExitBeforeNextCall(events, call.resultIndex) ? PLAN_STATUS.APPROVED : PLAN_STATUS.DISCARDED)
			: PLAN_STATUS.APPROVED;
	}

	const out = [];
	for (const callId of order) {
		const call = calls.get(callId);
		out.push({
			id: call.id,
			status: call.status,
			title: call.title,
			excerpt: call.excerpt,
			time: call.time,
			plan: call.plan,
		});
	}
	return out;
}

/** 以日志位置判断后续退出；旧日志缺少 seq 时也能识别，前面的退出不影响新计划。 */
function hasLaterPlanExit(events, callIndex) {
	for (let index = callIndex + 1; index < events.length; index += 1) {
		const event = events[index];
		if (!isRecord(event)) continue;
		if (event.type === "plan/mode" && isRecord(event.data) && event.data.active === false) return true;
	}
	return false;
}

/**
 * 审批通过的结果之后、下一次计划审查调用之前，是否出现 plan/mode active=false。
 * 桌面端审批通过会立即退出计划模式；「要求修改/关闭审查」只关掉评审，模式仍然生效，
 * 因此该信号可兜底识别未退出模式的成功结果（结果文案改词时依然有效）。
 */
function hasPlanExitBeforeNextCall(events, resultIndex) {
	if (typeof resultIndex !== "number" || resultIndex < 0) return false;
	for (let index = resultIndex + 1; index < events.length; index += 1) {
		const event = events[index];
		if (!isRecord(event)) continue;
		if (event.type === "tool/call" && isRecord(event.data) && event.data.name === PLAN_CALL_NAME) return false;
		if (event.type === "plan/mode" && isRecord(event.data) && event.data.active === false) return true;
	}
	return false;
}
