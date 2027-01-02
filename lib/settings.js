// dsh-awesome-hud — host settings 命名空间的默认值/校验（纯函数）
// 实际 z(schemastery) schema 定义在 lib/index.js；此处的纯函数保证:
//  - 读侧：任何历史/手工改坏的 section 都能收敛为安全值
//  - 写侧：浏览器传入的 patch 只接受白名单字段

import {
	MODULE_SETTING_KEYS as MODULE_KEYS, USAGE_DISPLAY_KEYS, USAGE_FOLDED_VALUES, USAGE_FOLDED_DEFAULT,
	CONTEXT_BAR_STYLES, PANEL_SIDES, PANEL_STYLES, DEFAULT_MODULE_ORDER,
	NOTE_COUNT_MIN, NOTE_COUNT_MAX, NOTE_COUNT_DEFAULT, NOTE_COMPOSER_BUTTON_DEFAULT,
	GIT_VIEW_DEFAULT, PLAN_OPEN_DESTINATION_DEFAULT, OUTPUT_COUNT_MIN, OUTPUT_COUNT_MAX,
	OUTPUT_COUNT_DEFAULT, OUTPUTS_PREVIEW_COUNT, OUTPUT_EXT_MAX_TAGS, DEFAULT_OUTPUT_EXTENSIONS, OUTPUT_ARCHIVE_EXTENSIONS, PINNED_NONE,
	defaultModules, defaultUsageDisplay, normalizeUsageFolded, defaultModuleOrder,
	defaultContextSettings, normalizeContextSettings, defaultPanelSettings, normalizePanelSettings,
	normalizeGitSettings, normalizePlansSettings, normalizeOutputExtension, normalizeModuleOrder,
	normalizePinned, pinnedOfSettings, clampOutputMaxCount, defaultOutputValues, isOutputPreviewCount,
	isPlainObject, noteSettingsValues, outputSettingsValues, normalizePromptSetting, PROMPT_SETTING_MAX_LENGTH,
	COMMIT_AI_PROVIDER_MAX, COMMIT_AI_MODEL_MAX, COMMIT_AI_REASONING_EFFORT_MAX,
	defaultCommitAiSettings, normalizeCommitAiSettings,
} from "./settings-values.js";

export {
	MODULE_SETTING_KEYS as MODULE_KEYS, USAGE_DISPLAY_KEYS, USAGE_FOLDED_VALUES, USAGE_FOLDED_DEFAULT,
	CONTEXT_BAR_STYLES, PANEL_SIDES, PANEL_STYLES, DEFAULT_MODULE_ORDER,
	LEGACY_DEFAULT_MODULE_ORDER, NOTE_COUNT_MIN, NOTE_COUNT_MAX, NOTE_COUNT_DEFAULT,
	NOTE_COMPOSER_BUTTON_DEFAULT, GIT_VIEW_DEFAULT, PLAN_OPEN_DESTINATION_DEFAULT, OUTPUT_COUNT_MIN,
	OUTPUT_COUNT_MAX, OUTPUT_COUNT_DEFAULT, OUTPUTS_PREVIEW_COUNT, OUTPUT_EXT_MAX_TAGS, OUTPUT_EXT_MAX_LENGTH,
	DEFAULT_OUTPUT_EXTENSIONS, OUTPUT_ARCHIVE_EXTENSIONS, OUTPUT_MANUAL_MAX, OUTPUT_HIDDEN_MAX,
	PINNED_NONE, defaultModules, defaultUsageDisplay, normalizeUsageFolded,
	defaultModuleOrder, defaultContextSettings, normalizeContextSettings, defaultPanelSettings,
	normalizePanelSettings, normalizeNoteMaxCount, normalizeGitView, normalizeGitSettings,
	defaultPlansSettings, normalizePlansSettings, normalizeOutputExtension, normalizeOutputExtensions,
	isLegacyDefaultModuleOrder, normalizeModuleOrder, normalizePinned, pinnedOfSettings,
	COMMIT_AI_PROVIDER_MAX, COMMIT_AI_MODEL_MAX, COMMIT_AI_REASONING_EFFORT_MAX,
	defaultCommitAiSettings, normalizeCommitAiSettings,
} from "./settings-values.js";

/**
 * 「上下文」模块的展示项。v0.21.2：移除 pinned（改为顶层「任一模块置顶」）。
 * v0.22.1：追加 showBreakdown（进度条下方常驻展示七类占用明细，默认关闭）。
 * v0.25.3：移除 keepBarFolded（折叠上下文模块时始终保留进度条；旧配置中的该字段被忽略）。
 */
export const CONTEXT_SETTING_KEYS = Object.freeze(["barStyle", "showActivity", "showStats", "showUsage", "showBreakdown"]);
/** v0.18.2：「HUD 面板设置」的字段。v0.20.0：追加 style（面板样式）。 */
export const PANEL_SETTING_KEYS = Object.freeze(["style", "side", "newSessionOpen", "chatOpen"]);

/** 收敛「用量」展示设置：三行开关 + 折叠后展示信息。 */
export function normalizeUsageDisplay(raw) {
	const base = defaultUsageDisplay();
	if (!isPlainObject(raw)) return base;
	const out = {};
	for (const key of USAGE_DISPLAY_KEYS) out[key] = typeof raw[key] === "boolean" ? raw[key] : base[key];
	out.folded = normalizeUsageFolded(raw.folded);
	return out;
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
 * v0.27.11：收敛「交接」与「读取交接」自定义提示词。
 * 空字符串表示使用内置默认提示词；其余规范化规则与 AI 生成提示词一致。
 * @param value 浏览器 / profile 里保存的提示词。
 * @returns 规范化后的提示词（可能是空字符串）。
 */
export function normalizeHandoffPrompt(value) {
	return normalizePromptSetting(value);
}
export function normalizeHandoffReadPrompt(value) {
	return normalizePromptSetting(value);
}
/** 只取「交接」自定义提示词，供 API 响应（空字符串 = 默认提示词）。 */
export function handoffPromptOf(settings) {
	return normalizeHandoffPrompt(settings?.handoffPrompt);
}
/** 只取「读取交接」自定义提示词，供 API 响应（空字符串 = 默认提示词）。 */
export function handoffReadPromptOf(settings) {
	return normalizeHandoffReadPrompt(settings?.handoffReadPrompt);
}
export { PROMPT_SETTING_MAX_LENGTH };

/** v0.21.0：「在弹窗页面中进行便笺内容编辑」的默认值（关闭）。 */
export const NOTE_POPUP_EDIT_DEFAULT = false;
export const NOTE_SETTING_KEYS = Object.freeze(["maxCount", "popupEdit", "composerButton", "destination"]);

/** 收敛「便笺」模块设置，缺失或非法字段回落到各自的默认值。 */
export function normalizeNoteSettings(raw) {
	const { maxCount, composerButton, destination } = noteSettingsValues(raw);
	return { maxCount, popupEdit: isPlainObject(raw) && raw.popupEdit === true, composerButton, destination };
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
const GIT_FILE_DESTINATIONS = Object.freeze(["float", "sidebar"]);
/** 「git变更」模块设置字段。 */
export const GIT_SETTING_KEYS = Object.freeze(["view", "showFiles", "destination", "showLocalChanges"]);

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

/** 「产物」模块设置字段白名单。v0.23.0 追加 manualAdd。 */
export const OUTPUT_SETTING_KEYS = Object.freeze(["maxCount", "previewCount", "extensions", "manualAdd"]);

/**
 * 收敛「产物最大展示数量」：取整并夹到 5–20；非数字/空串回默认 10。
 * @param value 浏览器 / profile 里的原始值。
 * @returns 5–20 的整数。
 */
export function normalizeOutputMaxCount(value) {
	return typeof value === "string" && value.trim() === "" ? OUTPUT_COUNT_DEFAULT : clampOutputMaxCount(value);
}

/** v0.22.0：「产物」模块设置默认值。v0.23.0：追加手动添加/迁移标记。 */
export function defaultOutputSettings() {
	return { ...defaultOutputValues(), migrated: 0 };
}

/**
 * 收敛「产物」模块设置：未知/非法字段回默认，旧 profile（无该段）可直接升级。
 * v0.23.0：migrated !== 1 时一次性剔除已保存清单里的压缩包格式（不改其它自定义格式）。
 */
export function normalizeOutputSettings(raw) {
	const values = outputSettingsValues(raw, normalizeOutputMaxCount);
	const migrated = isPlainObject(raw) && raw.migrated === 1 ? 1 : 0;
	// 迁移标记由宿主管理。客户端草稿没有此字段，不能在比较或保存草稿时再次剔除用户添加的压缩包。
	if (!migrated) values.extensions = values.extensions.filter(extension => !OUTPUT_ARCHIVE_EXTENSIONS.includes(extension));
	return { ...values, migrated };
}

/**
 * 收敛「产物」设置 patch：接受 maxCount、previewCount、extensions、manualAdd。
 * 未提供的字段保持现状；提供了但非法则整包拒绝，避免半截写入。
 * v0.23.0：`migrated` 属于宿主维护的一次性迁移标记，客户端不可写（由 index.js 强制置 1）。
 * @returns {{ patch: { maxCount?: number, previewCount?: number, extensions?: string[], manualAdd?: boolean }, changed: boolean } | null}
 */
export function sanitizeOutputPatch(patch) {
	if (!isPlainObject(patch)) return null;
	const result = {};
	if (patch.maxCount !== undefined) {
		const number = typeof patch.maxCount === "number" ? patch.maxCount : NaN;
		if (!Number.isInteger(number) || number < OUTPUT_COUNT_MIN || number > OUTPUT_COUNT_MAX) return null;
		result.maxCount = number;
	}
	if (patch.previewCount !== undefined) {
		if (!isOutputPreviewCount(patch.previewCount)) return null;
		result.previewCount = patch.previewCount;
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
		// v0.28.1：生成提交信息使用的模型与思考等级（默认 DeepSeek 官方 Flash / low）。
		commitAi: defaultCommitAiSettings(),
		// v0.27.11：自定义「交接」与「读取交接」提示词；空字符串 = 使用内置默认提示词。
		handoffPrompt: "",
		handoffReadPrompt: "",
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

/** 收敛排序 patch：非数组或空数组视为无效（避免把面板顺序清空）。 */
export function sanitizeOrderPatch(patch) {
	if (!Array.isArray(patch) || patch.length === 0) return null;
	return { patch: normalizeModuleOrder(patch), changed: false };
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
		&& current.outputs.previewCount === OUTPUTS_PREVIEW_COUNT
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
		commitAi: normalizeCommitAiSettings(raw.commitAi),
		// v0.27.11：「交接」与「读取交接」自定义提示词（独立于设置页的恢复默认/保存设置）。
		handoffPrompt: normalizeHandoffPrompt(raw.handoffPrompt),
		handoffReadPrompt: normalizeHandoffReadPrompt(raw.handoffReadPrompt),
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

/** 校验 commit 弹窗提交的模型选择；非法类型、过长或空 provider/model 返回 null。 */
export function sanitizeCommitAiPatch(payload) {
	if (!isPlainObject(payload)) return null;
	const valid = (value, max, allowEmpty) => {
		if (typeof value !== "string") return null;
		const trimmed = value.trim();
		if ((!allowEmpty && trimmed === "") || trimmed.length > max || /[\u0000-\u001f\u007f]/u.test(trimmed)) return null;
		return trimmed;
	};
	const provider = valid(payload.provider, COMMIT_AI_PROVIDER_MAX, false);
	const model = valid(payload.model, COMMIT_AI_MODEL_MAX, false);
	const effort = payload.reasoningEffort === undefined ? "" : valid(payload.reasoningEffort, COMMIT_AI_REASONING_EFFORT_MAX, true);
	if (provider === null || model === null || effort === null) return null;
	return normalizeCommitAiSettings({ provider, model, reasoningEffort: effort });
}

/** v0.21.2：只取置顶模块键，供 API 响应（空字符串 = 未置顶）。 */
export function pinnedOf(settings) {
	return normalizePinned(settings?.pinned);
}
