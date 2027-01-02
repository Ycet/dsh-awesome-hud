// 客户端与宿主共用的设置默认值、读侧归一与旧数据迁移。
export const MODULE_SETTING_KEYS = Object.freeze(["context", "git", "outputs", "sidechat", "subagents", "tasks", "mcp", "balance", "plans", "note", "todo", "plugins"]);
export const USAGE_DISPLAY_KEYS = Object.freeze(["deepseek", "opencode", "codex"]);
export const USAGE_FOLDED_VALUES = Object.freeze(["none", "deepseek", "oc-5h", "oc-1w", "oc-1m", "codex-5h", "codex-1w"]);
export const USAGE_FOLDED_DEFAULT = "none";
export const CONTEXT_BAR_STYLES = Object.freeze(["default", "segmented"]);
export const PANEL_SIDES = Object.freeze(["left", "right"]);
export const PANEL_STYLES = Object.freeze(["card", "sidebar"]);
export const DEFAULT_MODULE_ORDER = Object.freeze(["context", "balance", "outputs", "git", "sidechat", "subagents", "tasks", "plans", "note", "todo", "mcp", "plugins"]);
export const LEGACY_DEFAULT_MODULE_ORDER = Object.freeze(["context", "balance", "outputs", "git", "subagents", "tasks", "plans", "mcp", "note", "todo", "plugins"]);
export const NOTE_COUNT_MIN = 5;
export const NOTE_COUNT_MAX = 20;
export const NOTE_COUNT_DEFAULT = 5;
export const NOTE_COMPOSER_BUTTON_DEFAULT = true;
export const GIT_VIEW_DEFAULT = "list";
// v0.29.0：生成提交信息默认使用 DeepSeek API 的 DeepSeek-V4.1-Flash（deepseek-official / deepseek-flash）与 low 思考等级。
export const COMMIT_AI_DEFAULT_PROVIDER = "deepseek-official";
export const COMMIT_AI_DEFAULT_MODEL = "deepseek-flash";
export const COMMIT_AI_DEFAULT_REASONING_EFFORT = "low";
export const COMMIT_AI_PROVIDER_MAX = 120;
export const COMMIT_AI_MODEL_MAX = 200;
export const COMMIT_AI_REASONING_EFFORT_MAX = 64;
export const PLAN_OPEN_DESTINATION_DEFAULT = "float";
export const OUTPUT_COUNT_MIN = 5;
export const OUTPUT_COUNT_MAX = 20;
export const OUTPUT_COUNT_DEFAULT = 10;
// 折叠只控制已收录文件的可见行数，不改变宿主收录上限。
export const OUTPUTS_PREVIEW_COUNT = 5;
export const OUTPUT_EXT_MAX_TAGS = 40;
export const OUTPUT_EXT_MAX_LENGTH = 10;
export const DEFAULT_OUTPUT_EXTENSIONS = Object.freeze([
	// 文档
	"html", "md", "pdf", "docx", "doc", "txt",
	// 表格 / 演示
	"csv", "xlsx", "pptx", "xls", "ppt",
	// 图片
	"jpg", "jpeg", "png", "gif", "webp", "svg",
	// 视频
	"mp4", "mov", "webm", "m4v",
]);
export const OUTPUT_ARCHIVE_EXTENSIONS = Object.freeze(["zip", "tar", "gz", "tgz", "rar", "7z"]);
export const OUTPUT_MANUAL_MAX = 50;
export const OUTPUT_HIDDEN_MAX = 200;
const OUTPUT_EXTENSION_PATTERN = /^[a-z0-9]{1,10}$/u;
export const PINNED_NONE = "";
// v0.27.11：交接与读取交接提示词的最大长度（与「AI 生成提示词」同一上限口径）。
export const PROMPT_SETTING_MAX_LENGTH = 20000;
/**
 * v0.27.11：收敛提示词配置。空字符串表示使用内置默认提示词；
 * 换行统一为 \n、去掉行尾空白与首尾空白，超长截断（不抛错）。
 * @param value 浏览器 / profile 里保存的提示词。
 * @param maxLength 最大长度，默认 20000。
 * @returns 规范化后的提示词（可能是空字符串）。
 */
export function normalizePromptSetting(value, maxLength = PROMPT_SETTING_MAX_LENGTH) {
	if (typeof value !== "string") return "";
	const text = value.replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "").trim();
	const limit = Number.isFinite(maxLength) && maxLength > 0 ? Math.trunc(maxLength) : PROMPT_SETTING_MAX_LENGTH;
	return text.length > limit ? text.slice(0, limit) : text;
}

/** 收敛生成提交信息的模型与思考等级；未配置或缺少 provider/model 时回落默认路由。 */
export function defaultCommitAiSettings() {
	return { provider: COMMIT_AI_DEFAULT_PROVIDER, model: COMMIT_AI_DEFAULT_MODEL, reasoningEffort: COMMIT_AI_DEFAULT_REASONING_EFFORT };
}

/** 模型标识清理：去空白与控制字符，超长截断。 */
function cleanCommitAiValue(value, maxLength) {
	if (typeof value !== "string") return "";
	const cleaned = value.replace(/[\u0000-\u001f\u007f]/gu, "").trim();
	return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned;
}

export function normalizeCommitAiSettings(raw) {
	const base = defaultCommitAiSettings();
	if (!isPlainObject(raw)) return base;
	const provider = cleanCommitAiValue(raw.provider, COMMIT_AI_PROVIDER_MAX);
	const model = cleanCommitAiValue(raw.model, COMMIT_AI_MODEL_MAX);
	// 旧配置或未保存过时 provider/model 为空：沿用内置默认路由与默认思考等级。
	if (provider === "" || model === "") return base;
	return {
		provider,
		model,
		// 模型没有思考等级时允许显式保存空字符串，生成时不再传 reasoningEffort。
		reasoningEffort: cleanCommitAiValue(raw.reasoningEffort, COMMIT_AI_REASONING_EFFORT_MAX),
	};
}

export function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function defaultModules() {
	return Object.fromEntries(MODULE_SETTING_KEYS.map((key) => [key, true]));
}

export function defaultUsageDisplay() {
	return { ...Object.fromEntries(USAGE_DISPLAY_KEYS.map((key) => [key, true])), folded: USAGE_FOLDED_DEFAULT };
}

export function normalizeUsageFolded(value) {
	return USAGE_FOLDED_VALUES.includes(value) ? value : USAGE_FOLDED_DEFAULT;
}

export function defaultModuleOrder() {
	return [...DEFAULT_MODULE_ORDER];
}

export function defaultContextSettings() {
	// v0.21.2：pinned 已移出 context 段（改为顶层「任一模块置顶」）。
	// v0.22.1：showBreakdown 默认关闭，保持既有的「仅悬浮看明细」行为。
	// v0.25.3：折叠始终保留进度条，不再保存开关字段。
	return { barStyle: "default", showActivity: true, showStats: true, showUsage: true, showBreakdown: false };
}

export function normalizeContextSettings(raw) {
	const base = defaultContextSettings();
	if (!isPlainObject(raw)) return base;
	return {
		barStyle: CONTEXT_BAR_STYLES.includes(raw.barStyle) ? raw.barStyle : base.barStyle,
		showActivity: typeof raw.showActivity === "boolean" ? raw.showActivity : base.showActivity,
		showStats: typeof raw.showStats === "boolean" ? raw.showStats : base.showStats,
		showUsage: typeof raw.showUsage === "boolean" ? raw.showUsage : base.showUsage,
		showBreakdown: typeof raw.showBreakdown === "boolean" ? raw.showBreakdown : base.showBreakdown,
	};
}

export function defaultPanelSettings() {
	return { style: "card", side: "right", newSessionOpen: false, chatOpen: true };
}

export function normalizePanelSettings(raw) {
	const base = defaultPanelSettings();
	if (!isPlainObject(raw)) return base;
	return {
		style: PANEL_STYLES.includes(raw.style) ? raw.style : base.style,
		side: PANEL_SIDES.includes(raw.side) ? raw.side : base.side,
		newSessionOpen: typeof raw.newSessionOpen === "boolean" ? raw.newSessionOpen : base.newSessionOpen,
		chatOpen: typeof raw.chatOpen === "boolean" ? raw.chatOpen : base.chatOpen,
	};
}

export function normalizeNoteMaxCount(value) {
	const number = typeof value === "number" ? value : Number(value);
	if (!Number.isFinite(number)) return NOTE_COUNT_DEFAULT;
	return Math.min(NOTE_COUNT_MAX, Math.max(NOTE_COUNT_MIN, Math.round(number)));
}

export function normalizeGitView(value) {
	return value === "tree" ? "tree" : GIT_VIEW_DEFAULT;
}

export function normalizeGitSettings(raw) {
	if (!isPlainObject(raw)) return defaultGitSettings();
	const showFiles = raw.showFiles !== false;
	return {
		view: normalizeGitView(raw.view),
		showFiles,
		// 旧设置没有 destination，关闭内联列表时沿用浮窗。
		destination: !showFiles && raw.destination === "sidebar" ? "sidebar" : "float",
		// 「本地变更」按钮默认隐藏；仅显式开启时展示。
		showLocalChanges: raw.showLocalChanges === true,
	};
}

export function defaultPlansSettings() {
	return { destination: PLAN_OPEN_DESTINATION_DEFAULT };
}

export function normalizePlansSettings(raw) {
	const settings = isPlainObject(raw) ? raw : {};
	return {
		destination: settings.destination === "sidebar" ? "sidebar" : PLAN_OPEN_DESTINATION_DEFAULT,
	};
}

export function normalizeOutputExtension(value) {
	if (typeof value !== "string") return "";
	// 前后空白与用户手误打出的前导点都要摘掉（`.png` 与 `png` 等价）。
	const trimmed = value.trim().replace(/^\.+/u, "").toLowerCase();
	return OUTPUT_EXTENSION_PATTERN.test(trimmed) ? trimmed : "";
}

export function normalizeOutputExtensions(raw) {
	if (!Array.isArray(raw)) return [...DEFAULT_OUTPUT_EXTENSIONS];
	const out = [];
	const seen = new Set();
	for (const item of raw) {
		const extension = normalizeOutputExtension(item);
		if (extension === "" || seen.has(extension)) continue;
		seen.add(extension);
		out.push(extension);
		if (out.length >= OUTPUT_EXT_MAX_TAGS) break;
	}
	return out;
}

export function isLegacyDefaultModuleOrder(value) {
	if (!Array.isArray(value) || value.length !== LEGACY_DEFAULT_MODULE_ORDER.length) return false;
	return value.every((key, index) => key === LEGACY_DEFAULT_MODULE_ORDER[index]);
}

export function normalizeModuleOrder(value) {
	const fallback = defaultModuleOrder();
	if (!Array.isArray(value)) return fallback;
	// v0.23.3：旧默认顺序一次性迁移到「MCP 紧邻插件上方」的新默认；
	// 只有逐项严格相等才算「从未自定义」，自定义过的顺序原样保留。
	if (isLegacyDefaultModuleOrder(value)) return fallback;
	const seen = new Set();
	const out = [];
	for (const key of value) {
		if (typeof key !== "string" || !MODULE_SETTING_KEYS.includes(key) || seen.has(key)) continue;
		seen.add(key);
		out.push(key);
	}
	for (const key of DEFAULT_MODULE_ORDER) {
		if (seen.has(key)) continue;
		seen.add(key);
		// 只给缺失的新模块补位置（产物在 git 前，侧边对话在子智能体上方），已保存的位置完全保留。
		let insertAt = -1;
		if (key === "outputs") insertAt = out.indexOf("git");
		else if (key === "sidechat") {
			const subIndex = out.indexOf("subagents");
			insertAt = subIndex >= 0 ? subIndex : out.indexOf("tasks");
		}
		if (insertAt < 0) out.push(key);
		else out.splice(insertAt, 0, key);
	}
	return out;
}

export function normalizePinned(value) {
	return typeof value === "string" && MODULE_SETTING_KEYS.includes(value) ? value : PINNED_NONE;
}

export function pinnedOfSettings(raw) {
	if (!isPlainObject(raw)) return PINNED_NONE;
	const explicit = normalizePinned(raw.pinned);
	if (explicit !== PINNED_NONE) return explicit;
	return isPlainObject(raw.context) && raw.context.pinned === true ? "context" : PINNED_NONE;
}

export function defaultNoteSettings() {
	return { maxCount: NOTE_COUNT_DEFAULT, composerButton: NOTE_COMPOSER_BUTTON_DEFAULT, destination: "float" };
}

export function noteSettingsValues(raw) {
	if (!isPlainObject(raw)) return defaultNoteSettings();
	return {
		maxCount: normalizeNoteMaxCount(raw.maxCount),
		composerButton: typeof raw.composerButton === "boolean" ? raw.composerButton : NOTE_COMPOSER_BUTTON_DEFAULT,
		destination: raw.destination === "sidebar" ? "sidebar" : "float",
	};
}

export function defaultGitSettings() {
	return { view: GIT_VIEW_DEFAULT, showFiles: true, destination: "float", showLocalChanges: false };
}

export function clampOutputMaxCount(value) {
	const number = typeof value === "number" ? value : Number(value);
	if (!Number.isFinite(number)) return OUTPUT_COUNT_DEFAULT;
	return Math.min(OUTPUT_COUNT_MAX, Math.max(OUTPUT_COUNT_MIN, Math.round(number)));
}

export function isOutputPreviewCount(value) {
	return Number.isInteger(value) && value >= 1 && value <= OUTPUT_COUNT_MAX;
}

export function defaultOutputValues() {
	return { maxCount: OUTPUT_COUNT_DEFAULT, previewCount: OUTPUTS_PREVIEW_COUNT, extensions: [...DEFAULT_OUTPUT_EXTENSIONS], manualAdd: false };
}

export function outputSettingsValues(raw, normalizeMaxCount) {
	if (!isPlainObject(raw)) return defaultOutputValues();
	return {
		maxCount: normalizeMaxCount(raw.maxCount),
		previewCount: isOutputPreviewCount(raw.previewCount) ? raw.previewCount : OUTPUTS_PREVIEW_COUNT,
		extensions: normalizeOutputExtensions(raw.extensions),
		manualAdd: raw.manualAdd === true,
	};
}
