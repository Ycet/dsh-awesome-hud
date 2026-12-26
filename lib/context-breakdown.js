// 模型可见消息的分类、估算和历史会话重放。
/**
 * v0.21.6：上下文分段条的七类估算。
 *
 * DSH 官方 token-meter 只给出 system / tools / message 三个总量；分段条要像
 * dsh-context 那样细分，就得按 surface 事件重新归类。为保证同一 surface 在两边
 * 估出同一组数字，v0.27.0 起逐条对齐 dsh-context 的时间线估算（其 lib/index.js
 * 的 ve / Se / ne）：
 * - 文本与推理块：字符数 / 4 再加块开销（空文本也保留块开销）；
 * - 工具调用块：name 与 arguments 各按 4 字符 1 token 计，再加块开销；
 * - 图片块：按附件宽高做视觉网格换算（过小先放大到 544×544 面积，超过 1024
 *   token 再按长宽比压缩），缺少宽高时退回块的 JSON 长度；
 * - 其他块：JSON 长度加块开销；非对象块固定计一个块开销；
 * - 非 system 消息按块估算后加角色开销，但内容为空的助手 / 开发者消息计 0；
 * - system 消息只按文本密度加角色开销（适配器把系统提示词当纯字符串发送）。
 */
const CONTEXT_CHARS_PER_TOKEN = 4;
const CONTEXT_BLOCK_OVERHEAD = 4;
const CONTEXT_MESSAGE_OVERHEAD = 4;

/** 文本块的估算：字符数 / 4 再加块开销（空文本也保留块开销，与 dsh-context 一致）。 */
function estimateContextText(text) {
	const value = typeof text === "string" ? text : "";
	return Math.ceil(value.length / CONTEXT_CHARS_PER_TOKEN) + CONTEXT_BLOCK_OVERHEAD;
}

// —— 图片块估算：按 dsh-context 的视觉网格口径（附件宽高 → token 数）——
const CONTEXT_IMAGE_MIN_PIXELS = 295936; // 小于 544×544 的图片先等比放大再计网格
const CONTEXT_IMAGE_PATCH = 14; // 视觉网格单元的像素边长
const CONTEXT_IMAGE_PATCH_GROUP = 3; // 每 3 个网格单元合并计一个 token 网格
const CONTEXT_IMAGE_FIT_UNIT = 42; // 压缩时的对齐步长（3 × 14）
const CONTEXT_IMAGE_MAX_TOKENS = 1024; // 单张图片的估算上限
const CONTEXT_IMAGE_FIT_ATTEMPTS = 10; // 反复对齐的迭代上限

/** 向下取整除法。 */
function contextFloorDiv(value, unit) {
	return Math.floor(value / unit);
}

/** 向上取整除法。 */
function contextCeilDiv(value, unit) {
	return Math.floor((value + unit - 1) / unit);
}

/** 单边对齐后的像素长度 → 网格数（14 像素一格，每 3 格合成一个 token 网格）。 */
function contextImageGrid(size) {
	return contextCeilDiv(contextFloorDiv(size, CONTEXT_IMAGE_PATCH), CONTEXT_IMAGE_PATCH_GROUP);
}

/** 网格尺寸 → token 数：高网格 ×（宽网格 + 1）+ 2。 */
function contextImageGridTokens(gridHeight, gridWidth) {
	return gridHeight * (gridWidth + 1) + 2;
}

/** 把图片按长宽比压缩进 token 上限（与 dsh-context 的压缩算法一致）。 */
function contextImageFit(height, width, maxTokens) {
	const ratio = height / width;
	const fit = Math.sqrt((maxTokens - 2) / ratio + 0.25) - 0.5;
	const fitWidth = fit * ratio;
	let bestHeight;
	let bestWidth;
	if (fit < 1) {
		bestHeight = contextFloorDiv(maxTokens - 2, 2) * CONTEXT_IMAGE_FIT_UNIT;
		bestWidth = CONTEXT_IMAGE_FIT_UNIT;
	} else if (fitWidth < 1) {
		bestHeight = (contextFloorDiv(maxTokens - 2, 1) - 1) * CONTEXT_IMAGE_FIT_UNIT;
		bestWidth = CONTEXT_IMAGE_FIT_UNIT;
	} else {
		const gridHeight = Math.trunc(fit);
		const gridWidth = Math.trunc(fitWidth);
		const cell = Math.min((gridHeight * CONTEXT_IMAGE_FIT_UNIT) / width, (gridWidth * CONTEXT_IMAGE_FIT_UNIT) / height);
		bestHeight = Math.trunc((height * cell) / CONTEXT_IMAGE_PATCH) * CONTEXT_IMAGE_PATCH;
		bestWidth = Math.trunc((width * cell) / CONTEXT_IMAGE_PATCH) * CONTEXT_IMAGE_PATCH;
	}
	const gridHeight = contextImageGrid(bestHeight);
	const gridWidth = contextImageGrid(bestWidth);
	return { gridHeight, gridWidth, bestHeight, bestWidth, numTokens: contextImageGridTokens(gridHeight, gridWidth) };
}

/** 由宽高得出对齐后的网格信息；超过 token 上限时压缩。 */
function contextImageGridOf(height, width, bestHeight, bestWidth) {
	const gridHeight = contextImageGrid(bestHeight);
	const gridWidth = contextImageGrid(bestWidth);
	const grid = { gridHeight, gridWidth, bestHeight, bestWidth, numTokens: contextImageGridTokens(gridHeight, gridWidth) };
	if (grid.numTokens <= CONTEXT_IMAGE_MAX_TOKENS) return grid;
	const fitted = contextImageFit(height, width, CONTEXT_IMAGE_MAX_TOKENS);
	if (fitted.numTokens > CONTEXT_IMAGE_MAX_TOKENS) throw new Error(`image tokens: no grid fits ${width}x${height}`);
	return fitted;
}

/** 对宽高做一次网格对齐：过小的图先放大，再按 14 像素对齐宽高。 */
function contextImageAlignedGrid(width, height) {
	let scaledWidth = width;
	let scaledHeight = height;
	const area = scaledWidth * scaledHeight;
	if (area < CONTEXT_IMAGE_MIN_PIXELS && area > 0) {
		const factor = Math.sqrt(CONTEXT_IMAGE_MIN_PIXELS / area);
		scaledWidth = Math.trunc(scaledWidth * factor);
		scaledHeight = Math.trunc(scaledHeight * factor);
	}
	const bestWidth = contextCeilDiv(scaledWidth, CONTEXT_IMAGE_PATCH) * CONTEXT_IMAGE_PATCH;
	const bestHeight = contextCeilDiv(scaledHeight, CONTEXT_IMAGE_PATCH) * CONTEXT_IMAGE_PATCH;
	return contextImageGridOf(scaledHeight, scaledWidth, bestHeight, bestWidth);
}

/**
 * 图片附件宽高 → token 估算；宽高非法或迭代不收敛时返回 null（调用方退回 JSON 长度）。
 * 与 dsh-context 的图片估算函数逐行对齐，保证同一张图在两边估出相同 token。
 */
export function estimateContextImageTokens(width, height) {
	if (typeof width !== "number" || typeof height !== "number" || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
	try {
		let grid = contextImageAlignedGrid(width, height);
		for (let attempt = 1; attempt < CONTEXT_IMAGE_FIT_ATTEMPTS; attempt += 1) {
			const next = contextImageAlignedGrid(grid.bestWidth, grid.bestHeight);
			if (next.gridHeight === grid.gridHeight && next.gridWidth === grid.gridWidth
				&& next.bestHeight === grid.bestHeight && next.bestWidth === grid.bestWidth
				&& next.numTokens === grid.numTokens) return grid.numTokens;
			grid = next;
		}
		return null;
	} catch {
		return null;
	}
}

/**
 * system 消息的估算：只按文本密度加角色开销，没有块开销。
 * 对齐官方 `estimateSystemMessage` 与 dsh-context 的 ne()：逐块 trim、空块跳过、
 * 块间加 2 个字符，全部为空返回 0。
 */
function estimateContextSystem(message) {
	if (!Array.isArray(message?.content)) return 0;
	let characters = 0;
	for (const block of message.content) {
		const text = block?.type === "text" ? String(block.text ?? "").trim() : JSON.stringify(block);
		if (typeof text !== "string" || text.length === 0) continue;
		if (characters > 0) characters += 2;
		characters += text.length;
	}
	if (characters === 0) return 0;
	return Math.ceil(characters / CONTEXT_CHARS_PER_TOKEN) + CONTEXT_MESSAGE_OVERHEAD;
}

/** 一条消息内容的估算，逐块对齐 dsh-context 的 ve()。 */
function estimateContextContent(content) {
	if (!Array.isArray(content)) return 0;
	let total = 0;
	for (const block of content) {
		if (block === null || typeof block !== "object") {
			// 非对象块（异常数据）：dsh-context 固定按一个块开销计。
			total += CONTEXT_BLOCK_OVERHEAD;
			continue;
		}
		if (block.type === "text" || block.type === "reasoning") {
			// 文本与推理块同价（dsh-context 把两者放在同一个分支）。
			total += estimateContextText(block.text);
			continue;
		}
		if (block.type === "tool-call") {
			// 工具名和参数各算一次，再加块开销；参数在事件里是字符串，非字符串才退回 JSON。
			const name = typeof block.name === "string" ? block.name : "";
			const args = typeof block.arguments === "string"
				? block.arguments
				: block.arguments === null || block.arguments === undefined ? "" : JSON.stringify(block.arguments);
			total += Math.ceil(name.length / CONTEXT_CHARS_PER_TOKEN)
				+ Math.ceil(args.length / CONTEXT_CHARS_PER_TOKEN)
				+ CONTEXT_BLOCK_OVERHEAD;
			continue;
		}
		if (block.type === "image") {
			// 图片：优先按附件宽高做视觉网格换算；拿不到宽高时退回整块 JSON 长度（与 dsh-context 一致）。
			const attachment = block.attachment;
			const imageTokens = attachment !== null && typeof attachment === "object"
				&& typeof attachment.width === "number" && typeof attachment.height === "number"
				? estimateContextImageTokens(attachment.width, attachment.height)
				: null;
			const fallback = Math.ceil(JSON.stringify(block).length / CONTEXT_CHARS_PER_TOKEN);
			total += (imageTokens ?? fallback) + CONTEXT_BLOCK_OVERHEAD;
			continue;
		}
		// 其他块：块开销 + JSON 长度。
		total += CONTEXT_BLOCK_OVERHEAD + Math.ceil(JSON.stringify(block).length / CONTEXT_CHARS_PER_TOKEN);
	}
	return total;
}

/**
 * 单条消息的估算，对齐 dsh-context 的 Se()：
 * - system 消息走纯文本口径；
 * - 助手 / 开发者消息内容为空（或不是块数组）时不计 token（dsh-context 的跳过规则）；
 * - 其余消息按块估算后加角色开销（空数组也加角色开销）。
 * @param message 派生出的消息。
 * @param type 事件类型（决定空内容的助手 / 开发者消息是否跳过计价）。
 */
export function estimateContextMessage(message, type) {
	if (message === null || message === undefined) return 0;
	if (message.role === "system") return estimateContextSystem(message);
	const skipEmpty = type === "assistant/message" || type === "developer/message";
	if (skipEmpty && (!Array.isArray(message.content) || message.content.length === 0)) return 0;
	return estimateContextContent(message?.content) + CONTEXT_MESSAGE_OVERHEAD;
}

/** 归入七类之一：系统提示词 / 注入 / 技能 / 助手 / 工具结果 / 用户。 */
export function contextCategoryOf(type, source) {
	if (type === "system/message") return "system";
	if (type === "developer/message") return "inject";
	if (type === "assistant/message") return "assistant";
	if (type === "tool/result") return "tool";
	const kind = typeof source?.kind === "string" ? source.kind : "";
	if (kind === "skill-invocation" || kind === "skill-catalog") return "skill";
	// 非用户来源（紧凑摘要、系统注入等）都算注入内容；form 只要存在（含空串）也与 dsh-context 一致归为注入。
	if (kind !== "" && kind !== "user") return "inject";
	if (typeof source?.form === "string") return "inject";
	return "user";
}

/** 把一批 `{ type, source, message }` 汇总成七类 token 估算。 */
export function contextTokensOf(entries) {
	const tokens = { system: 0, user: 0, inject: 0, skill: 0, assistant: 0, tool: 0 };
	for (const entry of entries) {
		if (entry === null || typeof entry !== "object") continue;
		if (entry.message === null || entry.message === undefined) continue;
		const category = contextCategoryOf(entry.type, entry.source);
		tokens[category] += estimateContextMessage(entry.message, entry.type);
	}
	return tokens;
}

/** 计数表上限与 dsh-context 一致：最多 128 个键，键名截断到 120 字符。 */
const ACTIVITY_TALLY_KEYS = 128;
const ACTIVITY_TALLY_KEY_CHARS = 120;

/** 递增计数表（跳过空名与 __proto__，避免原型污染）。 */
function incrementTally(tally, rawName) {
	if (typeof rawName !== "string") return;
	const name = rawName.length > ACTIVITY_TALLY_KEY_CHARS ? rawName.slice(0, ACTIVITY_TALLY_KEY_CHARS) : rawName;
	if (name === "" || name === "__proto__") return;
	const has = Object.prototype.hasOwnProperty.call(tally, name);
	if (!has && Object.keys(tally).length >= ACTIVITY_TALLY_KEYS) return;
	tally[name] = (has ? tally[name] : 0) + 1;
}

/** 解析工具调用参数（字符串 JSON 或对象）。 */
function parseToolArguments(args) {
	if (args !== null && typeof args === "object") return args;
	if (typeof args !== "string") return null;
	try {
		const parsed = JSON.parse(args);
		return parsed !== null && typeof parsed === "object" ? parsed : null;
	} catch {
		return null;
	}
}

/** 拼接消息的文本内容（字符串或块数组）。 */
function messageTextOf(message) {
	if (typeof message === "string") return message;
	const content = message?.content;
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	let text = "";
	for (const block of content) {
		if (block !== null && typeof block === "object" && block.type === "text" && typeof block.text === "string") text += `${block.text}\n`;
	}
	return text;
}

/** 技能名语法，与官方 dsh-skill 的 SKILL_NAME 一致：小写字母 / 数字组成的 kebab-case。 */
const SKILL_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

/**
 * 从技能内容块的 `<skill_content name="...">` 标记中提取技能名。
 * 只认正文开头（允许前置空白）的标记：官方 dsh-skill 的 renderSkillContent 总是以该标记起始，
 * 而读取本文件、文档或日志得到的正文里可能引用同名示例（如 name="..."），不能当成已加载技能。
 * @param text 消息文本。
 * @param toolName 产生该文本的工具名；由工具结果传入时，只认 skill 工具（空 / 未传入表示不限制工具）。
 */
function skillNameFromText(text, toolName = undefined) {
	if (typeof text !== "string") return "";
	if (typeof toolName === "string" && toolName !== "" && toolName !== "skill") return "";
	const match = /^\s*<skill_content\s+name="([^"]+)"/u.exec(text);
	if (match === null) return "";
	return SKILL_NAME_PATTERN.test(match[1]) ? match[1] : "";
}

/** 常见 shell 关键字：与 dsh-context 一样归入 shell 而不是程序名。 */
const SHELL_KEYWORDS = new Set([
	"if", "then", "else", "elif", "fi", "for", "while", "until", "do", "done",
	"case", "esac", "in", "function", "select", "time", "[[", "[", "test", "!",
]);

/** 跳过 heredoc 正文：返回结束分隔符行末尾的索引，解析失败返回 -1。 */
function skipHeredoc(text, start) {
	let cursor = start + 2;
	let stripTabs = false;
	if (text[cursor] === "-") { stripTabs = true; cursor += 1; }
	while (text[cursor] === " " || text[cursor] === "\t") cursor += 1;
	if (cursor >= text.length || text[cursor] === "\n") return -1;
	let delimiter = "";
	const quote = text[cursor];
	if (quote === "'" || quote === '"') {
		const end = text.indexOf(quote, cursor + 1);
		if (end < 0) return -1;
		delimiter = text.slice(cursor + 1, end);
	} else {
		const match = /^[^\s;&|<>()]+/u.exec(text.slice(cursor));
		if (match === null) return -1;
		delimiter = match[0];
	}
	if (delimiter === "") return -1;
	const lineEnd = text.indexOf("\n", cursor);
	if (lineEnd < 0) return text.length;
	let position = lineEnd + 1;
	while (position <= text.length) {
		const next = text.indexOf("\n", position);
		let line = text.slice(position, next < 0 ? text.length : next);
		if (line.endsWith("\r")) line = line.slice(0, -1);
		if (stripTabs) line = line.replace(/^\t+/u, "");
		if (line === delimiter) return next < 0 ? text.length : next;
		if (next < 0) return text.length;
		position = next + 1;
	}
	return text.length;
}

/** 按 shell 语法把命令拆成多段（处理引号、转义、注释与 && || ; | & 换行）。 */
function splitShellSegments(command, tool) {
	const text = typeof command === "string" ? command : "";
	const bash = tool !== "pwsh";
	const segments = [];
	let current = "";
	let quote = null;
	let comment = false;
	const flush = () => {
		if (current.trim() !== "") segments.push(current);
		current = "";
	};
	for (let index = 0; index < text.length; index += 1) {
		const ch = text[index];
		if (comment) {
			if (ch === "\n") { comment = false; flush(); }
			continue;
		}
		if (quote !== null) {
			current += ch;
			if (quote === '"' && bash && ch === "\\") {
				index += 1;
				if (index < text.length) current += text[index];
				continue;
			}
			if (ch === quote) quote = null;
			continue;
		}
		if (ch === "'" || ch === '"') {
			quote = ch;
			current += ch;
			continue;
		}
		if (bash && ch === "\\") {
			current += ch;
			index += 1;
			if (index < text.length) current += text[index];
			continue;
		}
		if (bash && ch === "<" && text[index + 1] === "<" && text[index + 2] !== "<") {
			const next = skipHeredoc(text, index);
			if (next >= 0) {
				flush();
				index = next - 1;
				continue;
			}
		}
		if (ch === "#" && (current.trim() === "" || /[\s;&|]/u.test(current.slice(-1)))) {
			comment = true;
			continue;
		}
		if (ch === "\n" || ch === ";") { flush(); continue; }
		if (ch === "|") {
			if (text[index + 1] === "|" || text[index + 1] === "&") index += 1;
			flush();
			continue;
		}
		if (ch === "&") {
			if (text[index + 1] === "&") { index += 1; flush(); continue; }
			if (text[index + 1] === ">") { current += ch; continue; }
			if (text[index - 1] !== ">") { flush(); continue; }
		}
		current += ch;
	}
	flush();
	return segments;
}

/** 单段命令的第一个程序名；变量、分组、关键字等不确定情况归为 shell。 */
function segmentProgramOf(segment, tool) {
	let text = segment.trim();
	if (text === "" || text.startsWith("(") || text.startsWith("{") || text.startsWith("#")) return "shell";
	while (text.startsWith("!")) text = text.slice(1).trimStart();
	// 去掉前置环境变量赋值（FOO=bar cmd）。
	for (let guard = 0; guard < 16; guard += 1) {
		const match = /^[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S*)\s+/u.exec(text);
		if (match === null) break;
		text = text.slice(match[0].length);
	}
	if (text === "") return "shell";
	let word = "";
	if (text.startsWith('"') || text.startsWith("'")) {
		const quote = text[0];
		const end = text.indexOf(quote, 1);
		if (end < 0) return "shell";
		word = text.slice(1, end);
	} else {
		const match = /^[^\s;&|<>()]+/u.exec(text);
		if (match === null) return "shell";
		word = match[0];
	}
	if (word === "" || /^[$`]/u.test(word) || word.includes("$(")) return "shell";
	let name = word.replace(/\\/gu, "/");
	const slash = name.lastIndexOf("/");
	if (slash >= 0) name = name.slice(slash + 1);
	name = name.replace(/\.(?:exe|cmd|bat)$/iu, "").trim();
	if (name === "" || SHELL_KEYWORDS.has(name.toLowerCase())) return "shell";
	return name;
}

/**
 * 把一条命令拆成程序名列表（与 dsh-context 的命令统计口径近似）：
 * run_code 固定记为 run_code；bash/pwsh 按子命令逐个取首个程序名；找不到可用程序时退回 shell/pwsh。
 */
export function shellProgramsOf(command, tool = "bash") {
	if (tool === "run_code") return ["run_code"];
	const segments = splitShellSegments(command, tool);
	const programs = segments.map((segment) => segmentProgramOf(segment, tool)).filter((program) => program !== "cd");
	if (programs.length > 0) return programs;
	return [tool === "pwsh" ? "pwsh" : "shell"];
}

/** 判断工具是否是命令执行工具（bash / pwsh / run_code）。 */
function isCommandTool(name) {
	return name === "bash" || name === "pwsh" || name === "run_code";
}

/** 工具结果末尾是否为后台运行确认（不计入已完成命令，等待 job/settled）。 */
function isBackgroundAckText(text) {
	return /(?:^|\n)(?:started background job \S+|\[still running after \d+ms; moved to background job [^\]\n]+\][^\n]*)\s*$/u.test(typeof text === "string" ? text : "");
}

/** 解析命令工具参数中的命令文本；参数不合法时返回 null（不计入命令统计）。 */
function commandTextOf(name, args) {
	const parsed = parseToolArguments(args);
	const command = name === "run_code" ? parsed?.code : parsed?.command;
	return typeof command === "string" ? command : null;
}

/**
 * 从会话事件累计工具/命令/技能统计（独立实现，口径对齐 dsh-context，不依赖该插件）：
 * - toolTally：顶层工具结果按工具名计数，并计入代码模式下 tool/ptc-dispatch 的内层工具调用；
 * - toolCalls：工具调用总次数，恒等于 toolTally 各项之和（与悬停卡「工具调用 N 项 · M 次」的 M 同口径）；
 * - programTally：直接命令与代码模式内层命令（tool/ptc-dispatch-start）按程序名计数；
 * - commandRuns：已结束的命令执行次数（直接命令与内层命令，含后台任务经 job/settled 结束）；
 * - skillNames：已加载技能名（skill-invocation 来源、skill 工具结果与内层 skill 调用；只认合法技能名）。
 * @param events 会话事件数组。
 * @returns {{ toolTally: Record<string, number>, toolCalls: number, programTally: Record<string, number>, commandRuns: number, skillNames: string[] }}
 */
export function contextActivityOf(events) {
	const toolTally = {};
	const programTally = {};
	const skillNames = [];
	const seenSkills = new Set();
	const callNames = new Map();
	// 尚未结束的命令调用：callId -> true；直接命令与 PTC 内层命令共用，完成后计入 commandRuns。
	const pendingCommands = new Set();
	let commandRuns = 0;
	const addSkill = (name) => {
		// 只接受官方语法允许的技能名：过滤文档示例、省略号占位等非技能文本。
		if (typeof name !== "string" || !SKILL_NAME_PATTERN.test(name) || seenSkills.has(name)) return;
		seenSkills.add(name);
		skillNames.push(name);
	};
	const addCommandPrograms = (name, args, callId) => {
		const command = commandTextOf(name, args);
		if (command === null) return;
		for (const program of shellProgramsOf(command, name)) incrementTally(programTally, program);
		if (callId !== "") pendingCommands.add(callId);
	};
	for (const event of Array.isArray(events) ? events : []) {
		if (event === null || typeof event !== "object") continue;
		const data = event.data;
		if (event.type === "tool/call") {
			const name = typeof data?.name === "string" ? data.name : "";
			if (name === "") continue;
			const callId = typeof data?.callId === "string" ? data.callId : "";
			if (callId !== "") callNames.set(callId, name);
			if (isCommandTool(name)) addCommandPrograms(name, data?.arguments, callId);
			continue;
		}
		if (event.type === "tool/ptc-dispatch-start") {
			// 代码模式下 run_code 发起的每个内层工具调用（含 bash / read 等）。
			const name = typeof data?.name === "string" ? data.name : "";
			if (name === "") continue;
			const subCallId = typeof data?.subCallId === "string" ? data.subCallId : "";
			if (isCommandTool(name)) addCommandPrograms(name, data?.arguments, subCallId);
			continue;
		}
		if (event.type === "tool/ptc-dispatch") {
			// 内层工具调用的完成事件：计入 toolTally、技能名，并结算内层命令。
			const name = typeof data?.name === "string" ? data.name : "";
			if (name !== "") incrementTally(toolTally, name);
			if (name === "skill" && data?.isError !== true) {
				const args = parseToolArguments(data?.arguments);
				addSkill(typeof args?.name === "string" ? args.name : "");
			}
			const subCallId = typeof data?.subCallId === "string" ? data.subCallId : "";
			if (subCallId !== "" && pendingCommands.has(subCallId) && !isBackgroundAckText(messageTextOf(data))) {
				pendingCommands.delete(subCallId);
				commandRuns += 1;
			}
			continue;
		}
		if (event.type === "tool/result") {
			const callId = typeof data?.toolCallId === "string"
				? data.toolCallId
				: (typeof data?.message?.source?.callId === "string" ? data.message.source.callId : "");
			const name = callId !== "" ? callNames.get(callId) : undefined;
			if (typeof name === "string" && name !== "") {
				incrementTally(toolTally, name);
				if (callId !== "") callNames.delete(callId);
			}
			const text = messageTextOf(data?.message ?? data);
			// 工具结果只在属于 skill 工具（或调用名未知，兼容缺少 tool/call 的日志）且正文以技能标记开头时才算已加载技能。
			if (text !== "") addSkill(skillNameFromText(text, typeof name === "string" ? name : undefined));
			if (callId !== "" && pendingCommands.has(callId) && !isBackgroundAckText(text)) {
				pendingCommands.delete(callId);
				commandRuns += 1;
			}
			continue;
		}
		if (event.type === "job/settled") {
			const callId = typeof data?.toolCall?.callId === "string" ? data.toolCall.callId : "";
			const status = data?.status;
			if (callId !== "" && pendingCommands.has(callId) && (status === "completed" || status === "killed" || status === "failed")) {
				pendingCommands.delete(callId);
				commandRuns += 1;
			}
			continue;
		}
		if (event.type === "user/message") {
			const source = data?.source;
			if (source?.kind === "skill-invocation") addSkill(skillNameFromText(messageTextOf(data?.message ?? data)));
			if (source?.kind === "skill-invocation" && typeof source?.name === "string") addSkill(source.name);
		}
	}
	const toolCalls = Object.values(toolTally).reduce((total, count) => total + count, 0);
	return { toolTally, toolCalls, programTally, commandRuns, skillNames };
}

/** 工具内部调用不一定写入上下文节点。旧宿主和冷读快照用事件数量与末尾序号判断追加。 */
export function activityRevisionOf(events) {
	if (!Array.isArray(events)) return null;
	const last = events[events.length - 1];
	return `${events.length}:${last?.seq ?? -1}:${last?.type ?? ""}`;
}

/** 冷读明细的进程内缓存（与 live 缓存分开：冷读不保存逐节点 prices）。 */
const persistedBreakdownCache = new WeakMap();
const observedBreakdownCache = new WeakMap();

/**
 * v0.23.2：从 detached Session 快照算七类明细（与 live 路径同算法）。
 *
 * 冷读每次都从持久化日志重新 prepare，无法复用 live 路径的逐节点价格缓存，
 * 因此这里只做「签名 → tokens」一级缓存；二级缓存的缺失由 DSH 自身的日志缓存兜底。
 */
function breakdownSnapshotOf(session) {
	const surface = session?.surface;
	if (surface === undefined || surface === null || typeof session.deriveEventMessage !== "function") return null;
	const nodes = Array.isArray(surface.nodes) ? surface.nodes : [];
	const generation = typeof surface.contentGeneration === "number" ? surface.contentGeneration : nodes.length;
	const signature = `${generation}:${nodes.length}:${nodes.length > 0 ? nodes[nodes.length - 1] : -1}`;
	let batch = null;
	if (typeof session.snapshotEvents === "function") {
		try { batch = session.snapshotEvents(); } catch { batch = null; }
	}
	const cached = Array.isArray(batch) ? persistedBreakdownCache.get(batch) : undefined;
	const revision = activityRevisionOf(batch);
	if (cached?.signature === signature) {
		if (cached.revision !== revision) {
			cached.response = { ...cached.response, stats: contextActivityOf(batch) };
			cached.revision = revision;
		}
		return cached.response;
	}
	const bySeq = new Map();
	if (Array.isArray(batch)) for (const event of batch) if (event !== null && event !== undefined && typeof event === "object") bySeq.set(event.seq, event);
	const entries = [];
	for (const seq of nodes) {
		const event = bySeq.get(seq);
		if (event === undefined) continue;
		let message = null;
		try { message = session.deriveEventMessage(event); } catch { message = null; }
		if (message === null || message === undefined) continue;
		entries.push({ type: event.type, source: event.data?.source, message });
	}
	const tokens = contextTokensOf(entries);
	// v0.27.0：stats.toolCalls 直接取 contextActivityOf 的工具调用总次数（与悬停卡「次数」一致）；
	// 不再用当前 surface 的 tool/result 节点数，否则压缩 / 裁剪后统计行会比悬停卡少一大截。
	const stats = contextActivityOf(batch);
	const response = { available: true, generation, tokens, count: entries.length, stats };
	if (Array.isArray(batch)) persistedBreakdownCache.set(batch, { signature, revision, response });
	return response;
}

/** 用 DSH 的只读会话观察还原冷会话的模型可见内容。 */
export async function coldBreakdownOf(ctx, sessionId) {
	const query = ctx.get("sessionQuery");
	if (!query) return null;
	if (typeof query.observeSession !== "function") {
		try { return await query.inspectSession?.(sessionId, breakdownSnapshotOf) ?? null; }
		catch { return null; }
	}
	let observation;
	try {
		observation = await query.observeSession(sessionId, { projectionMode: "none" });
		const observed = observation?.events;
		if (!Array.isArray(observed)) return null;
		const cached = observedBreakdownCache.get(observed);
		const revision = activityRevisionOf(observed);
		if (cached?.revision === revision) return cached.response;
		const events = [];
		const nodes = [];
		const messages = new Map();
		const projections = ctx.get("sessions")?.messageProjections ?? [];
		let generation = 0;
		// DSH 日志记录追加、范围替换及拥有方的消息投影。使用观察的同一份事件快照重放。
		for (const event of observed) {
			const projection = projections.find(item => item.type === event.type);
			if (projection) {
				for (const [seq, message] of projection.project(event, { nodes, events, baseSeq: 0, messages })) {
					messages.set(seq, message);
				}
				generation += 1;
			} else if (event.surfaceOp === "append") {
				nodes.push(event.seq);
			} else if (event.surfaceOp && typeof event.surfaceOp === "object") {
				const start = nodes.indexOf(event.surfaceOp.startSeq);
				const end = nodes.indexOf(event.surfaceOp.endSeq);
				if (start < 0 || end < start) return { available: false };
				nodes.splice(start, end - start + 1, event.seq);
				generation += 1;
			}
			events.push(event);
		}
		const response = breakdownSnapshotOf({
			surface: { nodes, contentGeneration: generation },
			snapshotEvents: () => events,
			deriveEventMessage: event => messages.get(event.seq)
				?? (event.type === "user/message" ? event.data : event.data?.message),
		});
		observedBreakdownCache.set(observed, { revision, response });
		return response;
	} catch (error) {
		return error?.code === "SESSION_QUERY_SESSION_NOT_FOUND" ? null : { available: false };
	} finally { observation?.[Symbol.dispose]?.(); }
}
