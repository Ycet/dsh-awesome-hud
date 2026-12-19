// dsh-awesome-hud — host settings 命名空间的默认值/校验（纯函数）
// 实际 z(schemastery) schema 定义在 lib/index.js；此处的纯函数保证:
//  - 读侧：任何历史/手工改坏的 section 都能收敛为安全值
//  - 写侧：浏览器传入的 patch 只接受白名单字段

export const MODULE_KEYS = Object.freeze(["context", "git", "outputs", "subagents", "tasks", "mcp", "balance", "plans", "note", "todo", "plugins"]);
/**
 * 「用量」模块三行数据的展示开关（默认全展示；false = 隐藏对应行）。
 * v0.20.1：移除「跳转」按钮与 showJump 字段。
 */
export const USAGE_DISPLAY_KEYS = Object.freeze(["deepseek", "opencode", "codex"]);
/**
 * v0.20.1：「用量模块折叠后展示信息」的可选值。
 * none = 不展示；deepseek = 余额；oc-5h / oc-1w / oc-1m = OpenCode Go 三个窗口；
 * codex-5h / codex-1w = Codex 5 小时 / 周额度（未订阅时降级展示免费额度）。
 */
export const USAGE_FOLDED_VALUES = Object.freeze(["none", "deepseek", "oc-5h", "oc-1w", "oc-1m", "codex-5h", "codex-1w"]);
export const USAGE_FOLDED_DEFAULT = "none";

/** 收敛「折叠后展示信息」：未知值回落 none（兼容旧设置与坏数据）。 */
export function normalizeUsageFolded(value) {
	return USAGE_FOLDED_VALUES.includes(value) ? value : USAGE_FOLDED_DEFAULT;
}
/** 「上下文」模块的进度条样式：默认（仅悬浮分段）/ 始终分段。 */
export const CONTEXT_BAR_STYLES = Object.freeze(["default", "segmented"]);
/**
 * 「上下文」模块的展示项。v0.21.2：移除 pinned（改为顶层「任一模块置顶」）。
 * v0.22.1：追加 showBreakdown（进度条下方常驻展示七类占用明细，默认关闭）。
 * v0.25.3：移除 keepBarFolded（折叠上下文模块时始终保留进度条；旧配置中的该字段被忽略）。
 */
export const CONTEXT_SETTING_KEYS = Object.freeze(["barStyle", "showStats", "showUsage", "showBreakdown"]);
/** v0.18.2：HUD 面板可展开的侧位（默认右侧，与历史行为一致）。 */
export const PANEL_SIDES = Object.freeze(["left", "right"]);
/**
 * v0.20.0：HUD 面板样式。
 * card = 圆角矩形悬浮卡片（v0.19.2 及更早的视觉，默认值）；sidebar = 通高贴边边栏，靠分隔线与内容区区分。
 */
export const PANEL_STYLES = Object.freeze(["card", "sidebar"]);
/** v0.18.2：「HUD 面板设置」的字段。v0.20.0：追加 style（面板样式）。 */
export const PANEL_SETTING_KEYS = Object.freeze(["style", "side", "newSessionOpen", "chatOpen"]);
/**
 * v0.16.0：HUD 面板内模块的**默认展示顺序**（自 v0.9 起的既有顺序，保持向后兼容）。
 * 排序只影响面板内各模块的先后，不影响可见性；缺失的键由 normalizeModuleOrder 补齐。
 */
export const DEFAULT_MODULE_ORDER = Object.freeze(["context", "balance", "outputs", "git", "subagents", "tasks", "plans", "note", "todo", "mcp", "plugins"]);

/**
 * v0.23.3：调整前的默认顺序（MCP 在 plans 与 note 之间）。
 * 只用于读侧一次性迁移：持久化顺序**严格等于**该数组时才换成新默认，
 * 真正拖动排序过的顺序保持不变。
 */
export const LEGACY_DEFAULT_MODULE_ORDER = Object.freeze(["context", "balance", "outputs", "git", "subagents", "tasks", "plans", "mcp", "note", "todo", "plugins"]);

export function defaultModules() {
	return Object.fromEntries(MODULE_KEYS.map((key) => [key, true]));
}

export function defaultUsageDisplay() {
	return { ...Object.fromEntries(USAGE_DISPLAY_KEYS.map((key) => [key, true])), folded: USAGE_FOLDED_DEFAULT };
}

/** 收敛「用量」展示设置：三行开关 + 折叠后展示信息。 */
export function normalizeUsageDisplay(raw) {
	const base = defaultUsageDisplay();
	if (!isPlainObject(raw)) return base;
	const out = {};
	for (const key of USAGE_DISPLAY_KEYS) out[key] = typeof raw[key] === "boolean" ? raw[key] : base[key];
	out.folded = normalizeUsageFolded(raw.folded);
	return out;
}

export function defaultModuleOrder() {
	return [...DEFAULT_MODULE_ORDER];
}

export function defaultContextSettings() {
	// v0.21.2：pinned 已移出 context 段（改为顶层「任一模块置顶」）。
	// v0.22.1：showBreakdown 默认关闭，保持既有的「仅悬浮看明细」行为。
	// v0.25.3：折叠始终保留进度条，不再保存开关字段。
	return { barStyle: "default", showStats: true, showUsage: true, showBreakdown: false };
}

/** 收敛上下文设置：未知样式/非布尔值回到默认，保证旧设置可直接升级。 */
export function normalizeContextSettings(raw) {
	const base = defaultContextSettings();
	if (!isPlainObject(raw)) return base;
	return {
		barStyle: CONTEXT_BAR_STYLES.includes(raw.barStyle) ? raw.barStyle : base.barStyle,
		showStats: typeof raw.showStats === "boolean" ? raw.showStats : base.showStats,
		showUsage: typeof raw.showUsage === "boolean" ? raw.showUsage : base.showUsage,
		showBreakdown: typeof raw.showBreakdown === "boolean" ? raw.showBreakdown : base.showBreakdown,
	};
}

/** 收敛上下文设置 patch：只接受白名单字段和合法取值。 */
export function sanitizeContextPatch(patch) {
	if (!isPlainObject(patch)) return null;
	const result = {};
	for (const key of CONTEXT_SETTING_KEYS) {
		const value = patch[key];
		if (value === undefined) continue;
		if (key === "barStyle") {
			if (typeof value !== "string" || !CONTEXT_BAR_STYLES.includes(value)) return null;
		} else if (typeof value !== "boolean") {
			return null;
		}
		result[key] = value;
	}
	return Object.keys(result).length > 0 ? { patch: result, changed: false } : null;
}

/**
 * v0.18.2：「HUD 面板设置」默认值。
 * 侧位默认右侧（与历史行为一致）；新建会话页默认隐藏（该页从来只写内存），
 * 聊天会话页默认展示（无开合记忆的会话历史行为就是展开）。
 * v0.20.0：样式默认 card —— 新装与升级都不改变既有外观，边栏样式由用户手动切换。
 */
export function defaultPanelSettings() {
	return { style: "card", side: "right", newSessionOpen: false, chatOpen: true };
}

/** 收敛面板设置：未知样式/侧位、非布尔值回到默认，旧 profile（无该段/含已移除字段）可直接升级。 */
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

/** 收敛面板设置 patch：只接受白名单字段与合法取值，坏输入整包拒绝。 */
export function sanitizePanelPatch(patch) {
	if (!isPlainObject(patch)) return null;
	const result = {};
	for (const key of PANEL_SETTING_KEYS) {
		const value = patch[key];
		if (value === undefined) continue;
		if (key === "style") {
			if (typeof value !== "string" || !PANEL_STYLES.includes(value)) return null;
		} else if (key === "side") {
			if (typeof value !== "string" || !PANEL_SIDES.includes(value)) return null;
		} else if (typeof value !== "boolean") {
			return null;
		}
		result[key] = value;
	}
	return Object.keys(result).length > 0 ? { patch: result, changed: false } : null;
}

/**
 * v0.20.0：「AI 生成提示词」的最大字符数（避免 profile 设置被整段 diff 撑爆）。
 */
export const COMMIT_PROMPT_MAX_LENGTH = 20000;

/**
 * v0.20.0：收敛「AI 生成提示词」。
 * 空字符串表示使用内置默认提示词；换行统一为 \n、去掉首尾空白，超长直接截断（不抛错）。
 * @param value 浏览器 / profile 里保存的提示词。
 * @returns 规范化后的提示词（可能是空字符串）。
 */
export function normalizeCommitPrompt(value) {
	if (typeof value !== "string") return "";
	const text = value.replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "").trim();
	return text.length > COMMIT_PROMPT_MAX_LENGTH ? text.slice(0, COMMIT_PROMPT_MAX_LENGTH) : text;
}

/**
 * v0.20.0：「便笺」模块设置——同时保存的便笺条数上限。
 * 允许区间 5–20，默认 5；非法值一律回默认，避免坏数据把设置卡死。
 * v0.21.0：新增 popupEdit（在弹窗中编辑便笺内容，默认关闭）。
 */
export const NOTE_COUNT_MIN = 5;
export const NOTE_COUNT_MAX = 20;
export const NOTE_COUNT_DEFAULT = 5;
/** v0.21.0：「在弹窗页面中进行便笺内容编辑」的默认值（关闭）。 */
export const NOTE_POPUP_EDIT_DEFAULT = false;
/** 旧配置缺少此字段时，输入框便笺快捷按钮默认显示。 */
export const NOTE_COMPOSER_BUTTON_DEFAULT = true;
export const NOTE_SETTING_KEYS = Object.freeze(["maxCount", "popupEdit", "composerButton", "destination"]);

/**
 * 收敛便笺条数上限：取整并夹到 5–20；非数字回默认。
 * @param value 浏览器 / profile 里的原始值。
 * @returns 5–20 的整数。
 */
export function normalizeNoteMaxCount(value) {
	const number = typeof value === "number" ? value : Number(value);
	if (!Number.isFinite(number)) return NOTE_COUNT_DEFAULT;
	return Math.min(NOTE_COUNT_MAX, Math.max(NOTE_COUNT_MIN, Math.round(number)));
}

/** 收敛「便笺」模块设置，缺失或非法字段回落到各自的默认值。 */
export function normalizeNoteSettings(raw) {
	if (!isPlainObject(raw)) raw = {};
	return {
		maxCount: normalizeNoteMaxCount(raw.maxCount),
		popupEdit: raw.popupEdit === true,
		composerButton: typeof raw.composerButton === "boolean" ? raw.composerButton : NOTE_COMPOSER_BUTTON_DEFAULT,
		destination: raw.destination === "sidebar" ? "sidebar" : "float",
	};
}

/**
 * 收敛「便笺」设置 patch：校验条数上限、布尔开关与编辑器打开位置。
 * 未提供的字段保持现状；提供了但非法则整包拒绝，避免半截写入。
 * @returns {{ patch: { maxCount?: number, popupEdit?: boolean, composerButton?: boolean, destination?: "float"|"sidebar" }, changed: boolean } | null}
 */
export function sanitizeNotePatch(patch) {
	if (!isPlainObject(patch)) return null;
	const result = {};
	if (patch.maxCount !== undefined) {
		const number = typeof patch.maxCount === "number" ? patch.maxCount : NaN;
		if (!Number.isInteger(number) || number < NOTE_COUNT_MIN || number > NOTE_COUNT_MAX) return null;
		result.maxCount = number;
	}
	if (patch.popupEdit !== undefined) {
		if (typeof patch.popupEdit !== "boolean") return null;
		result.popupEdit = patch.popupEdit;
	}
	if (patch.composerButton !== undefined) {
		if (typeof patch.composerButton !== "boolean") return null;
		result.composerButton = patch.composerButton;
	}
	if (patch.destination !== undefined) {
		if (patch.destination !== "float" && patch.destination !== "sidebar") return null;
		result.destination = patch.destination;
	}
	return Object.keys(result).length > 0 ? { patch: result, changed: false } : null;
}

/** v0.20.0：只取「便笺」模块设置，供 API 响应。 */
export function noteSettingsOf(settings) {
	return normalizeNoteSettings(settings?.note);
}


/**
 * v0.21.0：「git变更」模块设置——``view`` 控制变更文件的展示方式。
 * list（列表，默认）/ tree（文件树）；非法值一律回默认。
 */
export const GIT_VIEWS = Object.freeze(["list", "tree"]);
export const GIT_VIEW_DEFAULT = "list";
const GIT_FILE_DESTINATIONS = Object.freeze(["float", "sidebar"]);
/** 「git变更」模块设置字段。 */
export const GIT_SETTING_KEYS = Object.freeze(["view", "showFiles", "destination", "showLocalChanges"]);

/** 收敛 Git 变更文件查看方式：仅接受 list / tree，其余回 list。 */
export function normalizeGitView(value) {
	return value === "tree" ? "tree" : GIT_VIEW_DEFAULT;
}

/** 收敛「git变更」模块设置：未知/非法字段回默认。 */
export function normalizeGitSettings(raw) {
	const settings = isPlainObject(raw) ? raw : {};
	const showFiles = settings.showFiles !== false;
	return {
		view: normalizeGitView(settings.view),
		showFiles,
		// 旧设置没有 destination，关闭内联列表时沿用浮窗。
		destination: !showFiles && settings.destination === "sidebar" ? "sidebar" : "float",
		// 「本地变更」按钮默认隐藏；仅显式开启时展示。
		showLocalChanges: settings.showLocalChanges === true,
	};
}

/**
 * 校验 Git 设置补丁，只更新传入的查看方式和展示位置。
 * @returns {{ patch: { view?: string, showFiles?: boolean, destination?: "float" | "sidebar" }, changed: boolean } | null}
 */
export function sanitizeGitPatch(patch) {
	if (!isPlainObject(patch)) return null;
	const result = {};
	for (const key of GIT_SETTING_KEYS) {
		const value = patch[key];
		if (value === undefined) continue;
		if (key === "view" && !GIT_VIEWS.includes(value)) return null;
		if (key === "showFiles" && typeof value !== "boolean") return null;
		if (key === "destination" && !GIT_FILE_DESTINATIONS.includes(value)) return null;
		if (key === "showLocalChanges" && typeof value !== "boolean") return null;
		result[key] = value;
	}
	return Object.keys(result).length > 0 ? { patch: result, changed: false } : null;
}

/** v0.21.0：只取「git变更」模块设置，供 API 响应。 */
export function gitSettingsOf(settings) {
	return normalizeGitSettings(settings?.git);
}

/**
 * 「计划清单」模块设置——destination 控制点击计划清单时的默认展示位置。
 * float（浮窗，默认）/ sidebar（侧栏）；非法值一律回默认。
 */
export const PLAN_OPEN_DESTINATIONS = Object.freeze(["float", "sidebar"]);
export const PLAN_OPEN_DESTINATION_DEFAULT = "float";

/** 「计划清单」模块设置默认值：浮窗展示。 */
export function defaultPlansSettings() {
	return { destination: PLAN_OPEN_DESTINATION_DEFAULT };
}

/** 收敛「计划清单」模块设置：未知/非法字段回默认。 */
export function normalizePlansSettings(raw) {
	const settings = isPlainObject(raw) ? raw : {};
	return {
		destination: settings.destination === "sidebar" ? "sidebar" : PLAN_OPEN_DESTINATION_DEFAULT,
	};
}

/**
 * 校验计划清单设置补丁，只接受 float / sidebar 两种展示位置。
 * @returns {{ patch: { destination: "float" | "sidebar" }, changed: boolean } | null}
 */
export function sanitizePlansPatch(patch) {
	if (!isPlainObject(patch)) return null;
	const result = {};
	if (patch.destination !== undefined) {
		if (!PLAN_OPEN_DESTINATIONS.includes(patch.destination)) return null;
		result.destination = patch.destination;
	}
	return Object.keys(result).length > 0 ? { patch: result, changed: false } : null;
}

/** 只取「计划清单」模块设置，供 API 响应。 */
export function plansSettingsOf(settings) {
	return normalizePlansSettings(settings?.plans);
}

/**
 * v0.22.0：「产物」模块设置——最大展示数量 + 监控文件格式白名单。
 * v0.23.0：追加「手动添加产物」开关与压缩包迁移标记。
 *
 * - `maxCount`：产物模块最多收集/展示的文件数，5–20，默认 10。
 *   只影响「能保存展示多少个」，模块内超过 3 个时仍默认折叠（阈值在客户端固定）。
 * - `extensions`：筛选自动产物的扩展名白名单，小写、无点、纯字母数字，最多 40 个。
 *   默认 21 项（不再含压缩包）；空数组表示不自动监控任何格式（手动添加的条目仍展示）。
 * - `manualAdd`：是否允许在产物模块里手动添加文件（默认关闭）。
 * - `migrated`：v0.23.0 迁移标记。0 = 尚未完成「压缩包剔除」迁移，1 = 已完成。
 *   宿主在读侧按标记一次性剔除旧清单中的压缩包格式，并在下一次保存 settings 时写回 1。
 *
 * 合法值全部由本模块收敛，host schema 只保证是数字/字符串数组/对象。
 */
export const OUTPUT_COUNT_MIN = 5;
export const OUTPUT_COUNT_MAX = 20;
export const OUTPUT_COUNT_DEFAULT = 10;
/** 监控格式标签上限（默认 21 项，留 19 项余量）。 */
export const OUTPUT_EXT_MAX_TAGS = 40;
/** 单个格式标签最大长度（扩展名都很短，10 足够且避免脏输入）。 */
export const OUTPUT_EXT_MAX_LENGTH = 10;
/**
 * 默认监控格式 v0.23.0：移除全部压缩包格式（zip/tar/gz/tgz/rar/7z）。
 * 旧 profile 由 migrated 标记一次性剔除；用户仍可手动把压缩包加回清单。
 */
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
/**
 * v0.23.0：压缩包格式（含 `tgz`，兼容旧清单里的 `taz` 笔误由迁移过滤覆盖）。
 * 新默认清单不再包含这些格式；升级时一次性从已保存清单中剔除。
 */
export const OUTPUT_ARCHIVE_EXTENSIONS = Object.freeze(["zip", "tar", "gz", "tgz", "rar", "7z"]);
/** v0.23.0：单个会话手动添加产物的上限（仅浏览器 localStorage）。 */
export const OUTPUT_MANUAL_MAX = 50;
/** v0.23.0：单个会话隐藏（删除）产物记录的上限（仅浏览器 localStorage）。 */
export const OUTPUT_HIDDEN_MAX = 200;
/** 「产物」模块设置字段白名单。v0.23.0 追加 manualAdd。 */
export const OUTPUT_SETTING_KEYS = Object.freeze(["maxCount", "extensions", "manualAdd"]);
/** 规范化后的格式标签只允许小写字母与数字，长度 1–10。 */
const OUTPUT_EXTENSION_PATTERN = /^[a-z0-9]{1,10}$/u;

/**
 * 收敛「产物最大展示数量」：取整并夹到 5–20；非数字/空串回默认 10。
 * @param value 浏览器 / profile 里的原始值。
 * @returns 5–20 的整数。
 */
export function normalizeOutputMaxCount(value) {
	if (typeof value === "string" && value.trim() === "") return OUTPUT_COUNT_DEFAULT;
	const number = typeof value === "number" ? value : Number(value);
	if (!Number.isFinite(number)) return OUTPUT_COUNT_DEFAULT;
	return Math.min(OUTPUT_COUNT_MAX, Math.max(OUTPUT_COUNT_MIN, Math.round(number)));
}

/**
 * 收敛单个格式标签：去空白、去前导点、转小写；只接受小写字母数字且长度 1–10。
 * 例：` .PNG ` → `png`；`tar.gz` / `中文` / 超长 → 空串（由调用方丢弃或拒绝）。
 * @param value 用户输入或 profile 里的原始值。
 * @returns 规范化后的扩展名；非法时为空串。
 */
export function normalizeOutputExtension(value) {
	if (typeof value !== "string") return "";
	// 前后空白与用户手误打出的前导点都要摘掉（`.png` 与 `png` 等价）。
	const trimmed = value.trim().replace(/^\.+/u, "").toLowerCase();
	return OUTPUT_EXTENSION_PATTERN.test(trimmed) ? trimmed : "";
}

/**
 * 收敛监控格式列表：非数组回默认；逐项规范化、丢空、按首次出现去重、最多 40 个。
 * @param raw profile / 浏览器传入的原始数组。
 * @returns 小写扩展名数组（可能是空数组）。
 */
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

/** v0.22.0：「产物」模块设置默认值。v0.23.0：追加手动添加/迁移标记。 */
export function defaultOutputSettings() {
	return {
		maxCount: OUTPUT_COUNT_DEFAULT,
		extensions: [...DEFAULT_OUTPUT_EXTENSIONS],
		manualAdd: false,
		// 0 = 尚未完成压缩包剔除迁移；下一次 settings 保存时宿主写回 1。
		migrated: 0,
	};
}

/**
 * 收敛「产物」模块设置：未知/非法字段回默认，旧 profile（无该段）可直接升级。
 * v0.23.0：migrated !== 1 时一次性剔除已保存清单里的压缩包格式（不改其它自定义格式）。
 */
export function normalizeOutputSettings(raw) {
	if (!isPlainObject(raw)) return defaultOutputSettings();
	const migrated = raw.migrated === 1 ? 1 : 0;
	const extensions = normalizeOutputExtensions(raw.extensions);
	return {
		maxCount: normalizeOutputMaxCount(raw.maxCount),
		extensions: migrated === 1
			? extensions
			: extensions.filter((extension) => !OUTPUT_ARCHIVE_EXTENSIONS.includes(extension)),
		manualAdd: raw.manualAdd === true,
		migrated,
	};
}

/**
 * 收敛「产物」设置 patch：接受 maxCount、extensions、manualAdd。
 * 未提供的字段保持现状；提供了但非法则整包拒绝，避免半截写入。
 * v0.23.0：`migrated` 属于宿主维护的一次性迁移标记，客户端不可写（由 index.js 强制置 1）。
 * @returns {{ patch: { maxCount?: number, extensions?: string[], manualAdd?: boolean }, changed: boolean } | null}
 */
export function sanitizeOutputPatch(patch) {
	if (!isPlainObject(patch)) return null;
	const result = {};
	if (patch.maxCount !== undefined) {
		const number = typeof patch.maxCount === "number" ? patch.maxCount : NaN;
		if (!Number.isInteger(number) || number < OUTPUT_COUNT_MIN || number > OUTPUT_COUNT_MAX) return null;
		result.maxCount = number;
	}
	if (patch.extensions !== undefined) {
		if (!Array.isArray(patch.extensions)) return null;
		const extensions = [];
		for (const item of patch.extensions) {
			const extension = normalizeOutputExtension(item);
			// 写侧比读侧严格：非法项一律拒绝（读侧才会静默丢弃）。
			if (extension === "") return null;
			if (extensions.includes(extension)) continue; // 大小写不同的重复项合并
			extensions.push(extension);
			if (extensions.length > OUTPUT_EXT_MAX_TAGS) return null;
		}
		result.extensions = extensions;
	}
	if (patch.manualAdd !== undefined) {
		if (typeof patch.manualAdd !== "boolean") return null;
		result.manualAdd = patch.manualAdd;
	}
	return Object.keys(result).length > 0 ? { patch: result, changed: false } : null;
}

/** v0.22.0：只取「产物」模块设置，供 API 响应。 */
export function outputSettingsOf(settings) {
	return normalizeOutputSettings(settings?.outputs);
}

/**
 * 分页每页数量的公共收敛：取整并夹到区间；非数字回默认。
 * 插件与 MCP 两个模块共用这条口径，避免两处区间慢慢走偏。
 * @param value 浏览器 / profile 里的原始值。
 * @param min 下限（含）。
 * @param max 上限（含）。
 * @param fallback 非数字时使用的默认值。
 * @returns 区间内的整数。
 */
function clampPageSize(value, min, max, fallback) {
	const number = typeof value === "number" ? value : Number(value);
	if (!Number.isFinite(number)) return fallback;
	return Math.min(max, Math.max(min, Math.round(number)));
}

/**
 * 「插件」模块设置——paged 控制插件列表是否分页展示，pageSize 控制每页最大展示数量。
 * v0.23.1 引入 paged（每页固定 5 个）；v0.23.3 追加 popup；本轮删除 popup
 * （弹窗改为分页区上方的「查看全部插件」入口触发），并新增 pageSize（2–20，默认 5）。
 * 落盘数据里可能仍留着旧 popup 字段：读侧忽略它，写侧归一化时自然丢弃。
 */
export const PLUGINS_SETTING_KEYS = Object.freeze(["paged", "pageSize"]);
export const PLUGINS_PAGED_DEFAULT = false;
export const PLUGINS_PAGE_SIZE_MIN = 2;
export const PLUGINS_PAGE_SIZE_MAX = 20;
export const PLUGINS_PAGE_SIZE_DEFAULT = 5;
/** 已弃用字段名：v0.23.3 的 popup；schema 仍接受以便老配置通过校验，但读写都不再使用。 */
export const PLUGINS_POPUP_DEPRECATED_KEY = "popup";

/** 收敛「插件」每页数量：取整并夹到 2–20；非数字回默认 5。 */
export function normalizePluginsPageSize(value) {
	return clampPageSize(value, PLUGINS_PAGE_SIZE_MIN, PLUGINS_PAGE_SIZE_MAX, PLUGINS_PAGE_SIZE_DEFAULT);
}

/** 收敛「插件」模块设置：未知/非法字段回默认；已弃用的 popup 不再出现在结果里。 */
export function defaultPluginsSettings() {
	return { paged: PLUGINS_PAGED_DEFAULT, pageSize: PLUGINS_PAGE_SIZE_DEFAULT };
}

export function normalizePluginsSettings(raw) {
	const base = defaultPluginsSettings();
	if (!isPlainObject(raw)) return base;
	return { paged: raw.paged === true, pageSize: normalizePluginsPageSize(raw.pageSize) };
}

/**
 * 收敛「插件」设置 patch：接受 paged（布尔）与 pageSize（2–20 的整数）；
 * 提供了但非法则整包拒绝，避免半截写入。旧客户端提交的 popup 属于已弃用字段，静默忽略。
 * @returns {{ patch: { paged?: boolean, pageSize?: number }, changed: boolean } | null}
 */
export function sanitizePluginsPatch(patch) {
	if (!isPlainObject(patch)) return null;
	const result = {};
	if (patch.paged !== undefined) {
		if (typeof patch.paged !== "boolean") return null;
		result.paged = patch.paged;
	}
	if (patch.pageSize !== undefined) {
		const number = typeof patch.pageSize === "number" ? patch.pageSize : NaN;
		if (!Number.isInteger(number) || number < PLUGINS_PAGE_SIZE_MIN || number > PLUGINS_PAGE_SIZE_MAX) return null;
		result.pageSize = number;
	}
	return Object.keys(result).length > 0 ? { patch: result, changed: false } : null;
}

/** v0.23.1：只取「插件」模块设置，供 API 响应。 */
export function pluginsSettingsOf(settings) {
	return normalizePluginsSettings(settings?.plugins);
}

/**
 * 「MCP」模块设置——paged 控制 MCP 列表是否分页展示，pageSize 控制每页最大展示数量。
 * v0.23.3 引入 paged（每页固定 5 个）；本轮新增 pageSize（2–20，默认 5）。
 */
export const MCP_SETTING_KEYS = Object.freeze(["paged", "pageSize"]);
export const MCP_PAGED_DEFAULT = false;
export const MCP_PAGE_SIZE_MIN = 2;
export const MCP_PAGE_SIZE_MAX = 20;
export const MCP_PAGE_SIZE_DEFAULT = 5;

/** 收敛「MCP」每页数量：取整并夹到 2–20；非数字回默认 5。 */
export function normalizeMcpPageSize(value) {
	return clampPageSize(value, MCP_PAGE_SIZE_MIN, MCP_PAGE_SIZE_MAX, MCP_PAGE_SIZE_DEFAULT);
}

/** 收敛「MCP」模块设置：未知/非法字段回默认。 */
export function defaultMcpSettings() {
	return { paged: MCP_PAGED_DEFAULT, pageSize: MCP_PAGE_SIZE_DEFAULT };
}

export function normalizeMcpSettings(raw) {
	const base = defaultMcpSettings();
	if (!isPlainObject(raw)) return base;
	return { paged: raw.paged === true, pageSize: normalizeMcpPageSize(raw.pageSize) };
}

/**
 * 收敛「MCP」设置 patch：接受 paged（布尔）与 pageSize（2–20 的整数）；未提供合法字段返回 null。
 * @returns {{ patch: { paged?: boolean, pageSize?: number }, changed: boolean } | null}
 */
export function sanitizeMcpPatch(patch) {
	if (!isPlainObject(patch)) return null;
	const result = {};
	if (patch.paged !== undefined) {
		if (typeof patch.paged !== "boolean") return null;
		result.paged = patch.paged;
	}
	if (patch.pageSize !== undefined) {
		const number = typeof patch.pageSize === "number" ? patch.pageSize : NaN;
		if (!Number.isInteger(number) || number < MCP_PAGE_SIZE_MIN || number > MCP_PAGE_SIZE_MAX) return null;
		result.pageSize = number;
	}
	return Object.keys(result).length > 0 ? { patch: result, changed: false } : null;
}

/** v0.23.3：只取「MCP」模块设置，供 API 响应。 */
export function mcpSettingsOf(settings) {
	return normalizeMcpSettings(settings?.mcp);
}

export function defaultSettings() {
	return {
		version: 1,
		modules: defaultModules(),
		usage: defaultUsageDisplay(),
		context: defaultContextSettings(),
		order: defaultModuleOrder(),
		// v0.21.2：置顶模块（空字符串 = 未置顶）。
		pinned: PINNED_NONE,
		panel: defaultPanelSettings(),
		// v0.20.0：自定义「AI 生成提示词」；空字符串 = 使用内置默认提示词。
		commitPrompt: "",
		// v0.20.0：「便笺」模块设置（便笺条数上限，5–20，默认 5）。
		// v0.21.0：追加 popupEdit（弹窗编辑便笺内容，默认关闭）。
		note: normalizeNoteSettings(),
		// v0.21.0：「git变更」模块设置——变更文件查看方式（默认列表）。
		git: normalizeGitSettings(),
		// 「计划清单」模块设置——点击计划清单时的默认展示位置（默认浮窗）。
		plans: normalizePlansSettings(),
		// v0.22.0：「产物」模块设置——最大展示数量（默认 10）与监控格式（v0.23.0 起 21 项、不含压缩包）。
		outputs: defaultOutputSettings(),
		// v0.23.1：「插件」模块设置——是否分页展示（默认关闭）。
		// v0.23.3：追加 popup（弹窗展示插件列表，默认关闭）。
		plugins: defaultPluginsSettings(),
		// v0.23.3：「MCP」模块设置——是否分页展示（默认关闭）。
		mcp: defaultMcpSettings(),
	};
}

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** 收敛模块勾选 patch：只保留合法键与布尔值。 */
export function sanitizeModulesPatch(patch) {
	if (!isPlainObject(patch)) return null;
	const result = {};
	let changed = false;
	for (const key of MODULE_KEYS) {
		const value = patch[key];
		if (value === undefined) continue; // 未提供 → 保持现状
		if (typeof value === "boolean") {
			result[key] = value;
		} else {
			changed = true; // 提供了但非法 → 作为坏输入标记（调用方整体拒绝更安全）
			return null;
		}
	}
	// 至少一个合法布尔才视为有效 patch
	const has = Object.keys(result).length > 0;
	return has ? { patch: result, changed } : null;
}

/** 收敛「用量模块内容」勾选 patch：只保留合法键与布尔值。 */
export function sanitizeUsagePatch(patch) {
	if (!isPlainObject(patch)) return null;
	const result = {};
	for (const key of USAGE_DISPLAY_KEYS) {
		const value = patch[key];
		if (value === undefined) continue; // 未提供 → 保持现状
		if (typeof value === "boolean") {
			result[key] = value;
		} else {
			return null; // 提供了但非法 → 整体拒绝更安全
		}
	}
	// v0.20.1：折叠后展示信息；非法值整体拒绝。
	if (patch.folded !== undefined) {
		if (typeof patch.folded !== "string" || !USAGE_FOLDED_VALUES.includes(patch.folded)) return null;
		result.folded = patch.folded;
	}
	return Object.keys(result).length > 0 ? { patch: result, changed: false } : null;
}

/**
 * v0.16.0：收敛模块顺序，保证是 MODULE_KEYS 的一个完整排列。
 * 规则（都对坏输入保持安全，不抛错）：
 *   1. 只接受字符串数组；非数组 → 返回默认顺序。
 *   2. 丢弃未知键与重复键（重复只保留首次出现）。
 *   3. 按默认顺序补齐缺失键，保证每个模块都有位置。
 *   4. 补齐的键按 ORDER_ANCHORS 落位（outputs 排在 git 之前）；但**已保存的键保持原位**——
 *      锚点只服务于旧配置迁移，不能覆盖用户拖动后的排序（v0.19.2 修复）。
 * @param value 浏览器传来的顺序（可能残缺、含未知键或重复）。
 * @returns 完整且无重复的模块顺序。
 */
export function normalizeModuleOrder(value) {
	const fallback = defaultModuleOrder();
	if (!Array.isArray(value)) return fallback;
	// v0.23.3：旧默认顺序一次性迁移到「MCP 紧邻插件上方」的新默认；
	// 只有逐项严格相等才算「从未自定义」，自定义过的顺序原样保留。
	if (isLegacyDefaultModuleOrder(value)) return fallback;
	const seen = new Set();
	const out = [];
	for (const key of value) {
		if (typeof key !== "string" || !MODULE_KEYS.includes(key) || seen.has(key)) continue;
		seen.add(key);
		out.push(key);
	}
	for (const key of DEFAULT_MODULE_ORDER) {
		if (seen.has(key)) continue;
		seen.add(key);
		insertAtAnchor(out, key);
	}
	return out;
}

/**
 * v0.19.1：新增模块在**已有顺序**里的落位锚点（`outputs` 排在 `git` 之前）。
 * 只在「保存的顺序里根本没有这个键」时使用；用户手动排过的位置不再被改写。
 */
const ORDER_ANCHORS = Object.freeze({ outputs: "git" });

/**
 * 把缺失的模块键插到它的锚点之前；没有锚点（或锚点也不在列表里）时追加到末尾。
 * @param list 就地修改的完整顺序数组。
 * @param key 需要补齐的模块键。
 */
function insertAtAnchor(list, key) {
	const anchor = ORDER_ANCHORS[key];
	const anchorIndex = anchor === undefined ? -1 : list.indexOf(anchor);
	if (anchorIndex >= 0) list.splice(anchorIndex, 0, key);
	else list.push(key);
}

/**
 * v0.23.3：判断持久化顺序是否逐项等于调整前的默认顺序。
 * 只有这种「从未自定义」的配置才迁移到新默认；任一位置不同即视为用户自定义。
 * @param value 浏览器/磁盘读到的顺序数组。
 */
export function isLegacyDefaultModuleOrder(value) {
	if (!Array.isArray(value) || value.length !== LEGACY_DEFAULT_MODULE_ORDER.length) return false;
	return value.every((key, index) => key === LEGACY_DEFAULT_MODULE_ORDER[index]);
}

/** 收敛排序 patch：非数组或空数组视为无效（避免把面板顺序清空）。 */
export function sanitizeOrderPatch(patch) {
	if (!Array.isArray(patch) || patch.length === 0) return null;
	return { patch: normalizeModuleOrder(patch), changed: false };
}

/**
 * v0.21.2：「置顶模块」——空字符串表示未置顶，合法值是 MODULE_KEYS 里的一个模块键。
 * 与 order 一样是全局设置：置顶模块在面板里固定在「会话」模块下方，同时只允许一个。
 */
export const PINNED_NONE = "";

/**
 * 收敛置顶键：只接受 MODULE_KEYS 里的键，其它（含非字符串、旧布尔值）一律视为未置顶。
 * @param value 任意历史/坏数据
 * @returns 合法模块键或 PINNED_NONE
 */
export function normalizePinned(value) {
	return typeof value === "string" && MODULE_KEYS.includes(value) ? value : PINNED_NONE;
}

/**
 * 读侧迁移：旧版把「上下文模块位置固定」存成 `context.pinned`（布尔）。
 * 顶层还没有 pinned 且旧字段为 true 时按「上下文置顶」处理；保存过一次后
 * schema 会丢弃旧字段，迁移只发生一次，回退版本需要手动重开该开关。
 * @param raw 宿主读到的原始设置
 * @returns 收敛后的置顶键
 */
export function pinnedOfSettings(raw) {
	if (!isPlainObject(raw)) return PINNED_NONE;
	const explicit = normalizePinned(raw.pinned);
	if (explicit !== PINNED_NONE) return explicit;
	return isPlainObject(raw.context) && raw.context.pinned === true ? "context" : PINNED_NONE;
}

/** 收敛置顶 patch：只接受 "" 或 MODULE_KEYS 里的键；其它值整体拒绝。 */
export function sanitizePinnedPatch(patch) {
	if (patch === undefined) return null;
	if (typeof patch !== "string") return null;
	if (patch === PINNED_NONE) return { patch: PINNED_NONE, changed: false };
	return MODULE_KEYS.includes(patch) ? { patch, changed: false } : null;
}

/** 判断当前设置是否与默认设置完全一致（用于「恢复默认」按钮的激活态）。 */
export function isDefaultSettings(settings) {
	const current = normalizeSettings(settings);
	const defaultContext = defaultContextSettings();
	const defaultPanel = defaultPanelSettings();
	return MODULE_KEYS.every((key) => current.modules[key] === true)
		&& USAGE_DISPLAY_KEYS.every((key) => current.usage[key] === true)
		&& current.usage.folded === USAGE_FOLDED_DEFAULT
		&& CONTEXT_SETTING_KEYS.every((key) => current.context[key] === defaultContext[key])
		&& PANEL_SETTING_KEYS.every((key) => current.panel[key] === defaultPanel[key])
		&& current.note.maxCount === NOTE_COUNT_DEFAULT
		&& current.note.popupEdit === NOTE_POPUP_EDIT_DEFAULT
		&& current.note.composerButton === NOTE_COMPOSER_BUTTON_DEFAULT
		&& current.note.destination === "float"
		&& current.git.view === GIT_VIEW_DEFAULT
		&& current.git.showFiles === true
		&& current.git.showLocalChanges === false
		// 「计划清单」打开方式同样参与「恢复默认」判定（默认浮窗）。
		&& current.plans.destination === PLAN_OPEN_DESTINATION_DEFAULT
		// v0.22.0：「产物」上限与监控格式同样参与「恢复默认」判定。
		// v0.23.0：手动添加开关也纳入判定；migrated 只是迁移标记，不参与。
		&& current.outputs.maxCount === OUTPUT_COUNT_DEFAULT
		&& current.outputs.extensions.length === DEFAULT_OUTPUT_EXTENSIONS.length
		&& current.outputs.extensions.every((ext, index) => ext === DEFAULT_OUTPUT_EXTENSIONS[index])
		&& current.outputs.manualAdd === false
		// v0.23.1：「插件」分页开关也参与「恢复默认」判定。
		&& current.plugins.paged === PLUGINS_PAGED_DEFAULT
		// 本轮：插件与 MCP 的「每页最大展示数量」也参与「恢复默认」判定。
		&& current.plugins.pageSize === PLUGINS_PAGE_SIZE_DEFAULT
		&& current.mcp.paged === MCP_PAGED_DEFAULT
		&& current.mcp.pageSize === MCP_PAGE_SIZE_DEFAULT
		&& current.pinned === PINNED_NONE
		&& current.order.length === DEFAULT_MODULE_ORDER.length
		&& current.order.every((key, index) => key === DEFAULT_MODULE_ORDER[index]);
}

/**
 * 读侧收敛：把任意可能损坏的 section 收敛为完整 settings。
 * 不改变合法的历史结构（如未来新增字段）。
 */
export function normalizeSettings(raw) {
	const base = defaultSettings();
	if (!isPlainObject(raw)) return base;
	const modules = isPlainObject(raw.modules) ? raw.modules : {};
	const usage = normalizeUsageDisplay(raw.usage);
	const out = {
		version: typeof raw.version === "number" ? raw.version : base.version,
		modules: {},
		usage: {},
		context: normalizeContextSettings(raw.context),
		order: normalizeModuleOrder(raw.order),
		// v0.21.2：置顶键（含旧 context.pinned 的一次性迁移）。
		pinned: pinnedOfSettings(raw),
		panel: normalizePanelSettings(raw.panel),
		commitPrompt: normalizeCommitPrompt(raw.commitPrompt),
		note: normalizeNoteSettings(raw.note),
		git: normalizeGitSettings(raw.git),
		// 「计划清单」模块设置（旧 profile 无该段时回默认浮窗）。
		plans: normalizePlansSettings(raw.plans),
		// v0.22.0：「产物」模块设置（旧 profile 无该段时回默认）。
		outputs: normalizeOutputSettings(raw.outputs),
		// v0.23.1：「插件」模块设置（旧 profile 无该段时回默认）。
		plugins: normalizePluginsSettings(raw.plugins),
		// v0.23.3：「MCP」模块设置（旧 profile 无该段时回默认）。
		mcp: normalizeMcpSettings(raw.mcp),
	};
	for (const key of MODULE_KEYS) {
		out.modules[key] = typeof modules[key] === "boolean" ? modules[key] : base.modules[key];
	}
	for (const key of USAGE_DISPLAY_KEYS) {
		out.usage[key] = typeof usage[key] === "boolean" ? usage[key] : base.usage[key];
	}
	out.usage.folded = normalizeUsageFolded(usage.folded);
	return out;
}

/** 只取本插件关心的模块键（与 schema 字段对齐），供 API 响应。 */
export function modulesOf(settings) {
	return { ...settings.modules };
}

/** 只取「用量模块内容」展示键（含折叠后展示信息），供 API 响应。 */
export function usageDisplayOf(settings) {
	return normalizeUsageDisplay(settings?.usage);
}

/** 只取「上下文」模块设置，供 API 响应。 */
export function contextSettingsOf(settings) {
	return normalizeContextSettings(settings?.context);
}

/** 只取模块顺序，供 API 响应（始终返回完整排列）。 */
export function moduleOrderOf(settings) {
	return normalizeModuleOrder(settings?.order);
}

/** v0.18.2：只取「HUD 面板设置」，供 API 响应。 */
export function panelSettingsOf(settings) {
	return normalizePanelSettings(settings?.panel);
}

/** v0.20.0：只取「AI 生成提示词」，供 API 响应（空字符串 = 使用默认提示词）。 */
export function commitPromptOf(settings) {
	return normalizeCommitPrompt(settings?.commitPrompt);
}

/** v0.21.2：只取置顶模块键，供 API 响应（空字符串 = 未置顶）。 */
export function pinnedOf(settings) {
	return normalizePinned(settings?.pinned);
}
