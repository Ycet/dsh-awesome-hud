// dsh-awesome-hud — host half
//
// 职责：
//   1. /awesome-hud/api/*   JSON API（信任围栏：回环/受信 + 同源）：
//        git         → {isRepo, branch, changedCount, files:[{status,path,added,deleted,mtime?}]}
//        git/changes-review → {address,index,seq,turn}（最新一轮官方「第 N 轮改动」review 坐标；无匹配 404）
//        git/file-preview → {address}（git 变更路径换算成官方文件预览地址；无官方 diff 时兜底）
//        outputs     → {supported,limit,cwd,total,files,truncated,stats,forkSource,manualAdd,revived,missing}
//                      （v0.23.0：手动添加条目 / 本会话隐藏表 / mtime 排序）
//        outputs/resolve → {ok,path,absolutePath,name,dir,mtime}（v0.23.0：手动添加前的路径校验；目录/越界/不存在分别报错）
//        context/breakdown → {available, tokens:{system,user,inject,skill,assistant,tool}, count}（v0.21.6：分段条七类明细）
//        git/init    → 在当前工作区初始化仓库，已是仓库时保持幂等。
//                      v0.21.2：额外返回 gitignore:{mode,path,added,error?}（创建/补全 .gitignore）
//        git/graph   → {commits:[...]}（失败时 {commits:null,error}）
//        git/merge-options → {current,sourceAvailable,sourceReason,targets,main}（不切分支合并的分支与可用性）
//        git/merge-branch  → 将当前分支合并到目标分支；在目标分支所在工作树执行，未检出时使用临时工作树；冲突自动回滚
//        git/merge-commit  → 将指定提交合并到当前分支；冲突自动回滚并回传文件清单，已包含时返回 upToDate
//        git/cherry-pick  → 将指定提交 cherry pick 到当前分支；冲突自动回滚并回传文件清单，空改动返回 empty
//        git/revert        → 生成反向提交撤销指定提交；冲突自动回滚并回传文件清单，空改动返回 empty
//        git/ignore  → 把变更文件/文件夹加入仓库根的 .gitignore。
//        Git 写接口可传 deferSnapshot，确认写入后由客户端另行刷新变更列表。
//        subagents   → {entries:[{id,mode,activity,depth,parentId,label?}], handoffSubagentIds:[...]}
//                      （v0.25.2：handoffSubagentIds 为当前仍在运行的交接子代理根 id，客户端据此显示专用状态）
//        mcp         → {servers:[{name,enabled,entryId}], enabled, total}（dsh 全局启停）
//        mcp/toggle  → 同上（委托 DSH 插件管理器写入 enablement 行并热重载，返回权威快照）
//        plugins     → {plugins:[{name,title,version,enabled,self,update,pendingVersion?,prereleaseVersion?,abnormal?}],enabled,total,checking}
//                      （第三方已安装插件、宿主诊断、启动时一次 registry 更新检查）
//        plugins/toggle → {changed,needRestart,application}（委托插件管理器启停 bundle；self 不可关）
//        usage/account → 官方 deepseekAccount 余额兜底（未装 dsh-account-usage 时仍可展示 DeepSeek 余额）
//        compact     → {ok}（官方 /compact；agent 运行中 → 409 busy；服务缺失 → 503；
//                      billion-context 接管压缩时 → 409 bili-managed，不做任何压缩尝试）
//        handoff/list → {missing, files}（当前会话 docs/handoff 下的 Markdown 文件名，按创建时间倒序）
//        handoff     → {ok, subagentId, handoffSubagentIds}（v0.21.2：以 fork 子代理生成交接文档；静默完成不回传主会话；
//                      v0.25.2：宿主内存跟踪该交接子代理，直到其激活结果结束或失败）
//        handoff/prompt → {default, handoffPrompt, handoffReadPrompt, persistent}
//                      （v0.27.11：读取或保存「交接」「读取交接」自定义提示词；空字符串表示默认）
//        workspace/desktop → {available, fileManager}（宿主是否可原生打开本地目录；v0.18.1）
//        workspace/reveal  → {opened}（在 Finder/资源管理器中显示**已注册工作区**目录；v0.18.1）
//        workspace/open-file → {opened,stage}（v0.22.0：用指定应用/默认应用打开产物文件；宿主进程内启动 → asuser → 子进程服务 → 官方兜底）
//        settings    → GET {modules} / POST {modules} → {ok, modules}
//   2. /awesome-hud/assets/*  只读 SVG 图标白名单（GET）
//   3. Config 的 volatile 字段由新版 DSH 投影为可持久化设置。
import { constants as fsConstants } from "node:fs";
import { chmod, lstat, mkdtemp, open, readdir, readFile, readlink, realpath, stat, writeFile, rename, rm } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { openWithApplicationChain, openBudgetMs, withDeadline, openTracePath, appendOpenTrace, collectOpenDiagnostics, runWindowsFileManager } from "./open-application.js";
import { basename, dirname, isAbsolute, join, relative, resolve as resolvePath, sep } from "node:path";
import { fileURLToPath } from "node:url";
import z from "@deepseek-ai/schemastery";
import { isTrustedRequest } from "./trust.js";
import { parsePorcelainZ, parsePorcelainV2Z, parseNumstat, mergeNumstat, normalizeBranch, parseBranchList, sanitizeGitBranch, parseCheckoutConflict, sanitizeGitCommit, sanitizeGitResetMode, parseMergeLocalChanges, parseMergeConflictFiles, isIntentToAdd, isDirectoryEntry, gitignoreRuleFor, mergeGitignore, buildGitignoreTemplate, mergeGitignoreDefaults, GITIGNORE_DEFAULT_LINES, batchGitPaths } from "./git.js";
import { collectMcpServers, collectMcpRows, isMcpServerEntry, mcpFailureIndex, mcpFailureOf, sanitizeSessionId, sanitizeServerName } from "./mcp.js";
// v0.25.0：官方连接器（插件 → 连接器）的清单与行归一；只读公开元信息，不触碰密钥。
import { OFFICIAL_CONNECTOR_PACKAGES, connectorRowsOf, isOfficialConnectorPackage } from "./connectors.js";
import { parseGitLogOutput, slicePage } from "./graph.js";
import { BILI_MANAGED_CODE, BILI_MANAGED_MESSAGE, decideCompactRoute, isBiliCompactionActive } from "./compact.js";
import { normalizeSettings, sanitizeModulesPatch, sanitizeUsagePatch, sanitizeOrderPatch, sanitizeContextPatch, sanitizePanelPatch, sanitizeNotePatch, sanitizeGitPatch, modulesOf, usageDisplayOf, contextSettingsOf, moduleOrderOf, panelSettingsOf, noteSettingsOf, gitSettingsOf, normalizeCommitPrompt, commitPromptOf, normalizeHandoffPrompt, normalizeHandoffReadPrompt, handoffPromptOf, handoffReadPromptOf, defaultModuleOrder, DEFAULT_MODULE_ORDER, sanitizePinnedPatch, pinnedOf, normalizePinned, DEFAULT_OUTPUT_EXTENSIONS, OUTPUT_COUNT_DEFAULT, OUTPUTS_PREVIEW_COUNT, OUTPUT_MANUAL_MAX, OUTPUT_HIDDEN_MAX, outputSettingsOf, sanitizeOutputPatch, normalizeOutputSettings, sanitizePluginsPatch, pluginsSettingsOf, normalizePluginsSettings, sanitizeMcpPatch, mcpSettingsOf, normalizeMcpSettings, sanitizePlansPatch, plansSettingsOf, normalizePlansSettings, sanitizeCommitAiPatch, defaultCommitAiSettings, normalizeCommitAiSettings, PROMPT_SETTING_MAX_LENGTH } from "./settings.js";
// 本轮：会话「正在压缩」的判定口径与有效期（与客户端共用的纯函数语义）。
import { COMPACTING_MAX_AGE_MS, sessionCompactingOf, sessionLastTurnStartedAt } from "./status.js";
import { activityRevisionOf, coldBreakdownOf, contextActivityOf, contextTokensOf } from "./context-breakdown.js";
export { contextActivityOf, contextCategoryOf, contextTokensOf, estimateContextImageTokens, estimateContextMessage, shellProgramsOf } from "./context-breakdown.js";
import { scanPlanEvents } from "./plans.js";
import { SELF_PLUGIN_NAME, createPluginStartupCheck, enabledPluginCount, selectOfficialBundles, selectThirdPartyBundles, shouldKeepPendingUpdate, sortPluginRows, toOfficialPluginRow, toPluginRow } from "./plugins.js";


export const name = "dsh-awesome-hud";
export const inject = ["webServer"];

// 同一宿主内重新挂载 HUD 时沿用检查结果，新宿主启动时建立新的检查器。
const pluginChecksByHost = new WeakMap();

const PREFIX = "/awesome-hud/api";
const ASSET_PREFIX = "/awesome-hud/assets";
const ASSET_TYPES = Object.freeze({
	"hud-toggle.svg": "svg",
	"context.svg": "svg",
	"git.svg": "svg",
	"git-graph.svg": "svg",
	"git-adjustment.svg": "svg",
	"outputs.svg": "svg",
	"copy.svg": "svg",
	"subagents.svg": "svg",
	"sidechat.svg": "svg",
	"tasks.svg": "svg",
	"tasks-done.svg": "svg",
	"tasks-todo.svg": "svg",
	"mcp.svg": "svg",
	"settings.svg": "svg",
	"balance.svg": "svg",
	// v0.23.3：用量模块图标（来源 00_assets/icons/extra/余额.svg，独立命名以绕开旧图标缓存）。
	"balance-usage.svg": "svg",
	"deepseek.svg": "svg",
	"icon-opencode.svg": "svg",
	"plans.svg": "svg",
	"commit.svg": "svg",
	"revert.svg": "svg",
	"ai-generate.svg": "svg",
	"note.svg": "svg",
	"todo.svg": "svg",
	"close.svg": "svg",
	"check.svg": "svg",
	"check-nor.svg": "svg",
	"check-lig.svg": "svg",
	"trash.svg": "svg",
	"plus.svg": "svg",
	// v0.21.0：暂存区移出按钮（来源 00_assets/icons/dsh-awesome-hud/减号.svg）。
	"minus.svg": "svg",
	// v0.21.0：产物「添加至聊天」菜单图标（来源 00_assets/icons/dsh-awesome-hud/at.svg）。
	"at.svg": "svg",
	"list-pen.svg": "svg",
	"trash-outline.svg": "svg",
	"drag.svg": "svg",
	"more.svg": "svg",
	"git-branch.svg": "svg",
	"git-merge.svg": "svg",
	// v0.29.0：Git graph 提交右键菜单的 cherry pick 图标（来源 00_assets/icons/extra/cherry pick.svg）。
	"cherry-pick.svg": "svg",
	"rename.svg": "svg",
	"ChatGPT.svg": "svg",
	"hint.svg": "svg",
	"settings-outline.svg": "svg",
	// v0.20.1：「更新日志」标签图标（来源 00_assets/icons/dsh-awesome-hud/更新记录.svg）。
	"changelog.svg": "svg",
	// v0.21.1：「添加至 .gitignore」菜单图标（来源 00_assets/icons/dsh-awesome-hud/ignore.svg）。
	"ignore.svg": "svg",
	// v0.21.6：文件夹图标（取自 DSH 官方图标集 folder-close）。
	"folder.svg": "svg",
	// v0.23.0：「插件」模块图标（来源 00_assets/icons/extra/插件管理.svg）。
	"plugins.svg": "svg",
	// v0.23.3：Git commit 的 generate 按钮图标（来源 00_assets/icons/extra/ic-sparkle-16.svg）。
	"ai-generate-sparkle.svg": "svg",
});
const ASSETS_DIR = fileURLToPath(new URL("../assets/icons/", import.meta.url));

/**
 * v0.21.2：「交接」子代理的内置提示词。
 * 前六段为用户给定原文（逐字保留，含 `docs/handoff/` 的反引号）；
 * 追加命名、静默交接约束和语言要求，保留原始文档格式。
 */
export const HANDOFF_PROMPT_LANGUAGE = "Write the document in the primary language of this conversation.";
/** 交接文件名后缀：中文界面保持「交接文档」，英文界面使用 handoff-document。 */
export const HANDOFF_SUFFIX_ZH = "交接文档";
export const HANDOFF_SUFFIX_EN = "handoff-document";
/**
 * 按客户端界面语言选择交接文件名后缀。
 * 缺失或以 zh 开头时回退中文，保持旧客户端行为；其余界面使用英文后缀。
 */
export function handoffSuffixOf(language) {
	const tag = typeof language === "string" ? language.trim().toLowerCase() : "";
	return tag === "" || tag.startsWith("zh") ? HANDOFF_SUFFIX_ZH : HANDOFF_SUFFIX_EN;
}
/** 命名约束段落：路径格式、主题要求与重名规则随后缀切换。 */
function handoffNamingLine(suffix) {
	return "Create exactly one new Markdown file with write or a single Add File patch, never via shell. Use the exact path format docs/handoff/YYMMDD-<topic>-" + suffix + ".md. Replace <topic> with a concise, specific topic based on the actual handoff content. Omit all placeholder brackets, including 【】. Keep this exact suffix even when the document is written in another language. Check existing names first. Never overwrite, edit, rename or delete an existing document. If the name is taken or creation conflicts, refine the topic or append -2, -3, etc. to the topic before -" + suffix + ".md and retry with an unused name.";
}
const HANDOFF_PROMPT_CONTENT_LINES = Object.freeze([
	"Compact the current conversation into a handoff document for another agent to pick up.",
	"Write a handoff document that summarizes the current conversation so that a new agent can continue the work. Save it to the `docs/handoff/` folder in the root of the current workspace.",
	"Include a \"Suggested Skills\" section in the document that lists the skills the next agent should call using the Skill tool.",
	"Do not repeat content already captured in other artifacts (specifications, plans, ADRs, issues, commits, diffs). Reference them by path or URL.",
	"Redact any sensitive information, such as API keys, passwords, or personally identifiable information.",
	"If the user passes parameters, treat them as a description of what the next session will focus on, and adjust the document accordingly.",
]);
const HANDOFF_PROMPT_SILENT = "This is a silent handoff. Only write the handoff document. Do not continue the underlying tasks, delegate work, or send progress, questions, results or errors to the parent or any other session. Do not use send_message or session_send_message. Finish with a local final response only.";
/** 生成指定后缀的完整提示词行；默认中文后缀。 */
export function handoffPromptLinesFor(suffix = HANDOFF_SUFFIX_ZH) {
	return Object.freeze([...HANDOFF_PROMPT_CONTENT_LINES, handoffNamingLine(suffix), HANDOFF_PROMPT_SILENT, HANDOFF_PROMPT_LANGUAGE]);
}
export const HANDOFF_PROMPT_LINES = handoffPromptLinesFor(HANDOFF_SUFFIX_ZH);
/** 完整提示词：段落之间空一行，与原提示词的排版一致。 */
export const HANDOFF_PROMPT = HANDOFF_PROMPT_LINES.join("\n\n");

/**
 * v0.29.0：收敛本次交接的用户引导提示词。
 * 空值、纯空白与非字符串返回空字符串；统一换行、去行尾空白与首尾空白，超长截断。
 * @param value 客户端随 handoff 请求提交的引导提示词。
 * @returns 规范化后的引导提示词（可能是空字符串）。
 */
function normalizeHandoffGuidance(value) {
	if (typeof value !== "string") return "";
	const text = value.replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").trim();
	return text.length > PROMPT_SETTING_MAX_LENGTH ? text.slice(0, PROMPT_SETTING_MAX_LENGTH) : text;
}

/**
 * v0.29.0：拼接交接提示词。基础模板只替换 YYMMDD，用户引导作为独立追加块，
 * 不参与日期替换，避免引导中的 YYMMDD 被误改。
 */
function composeHandoffPrompt(promptSource, suffix, date, guidance) {
	const base = promptSource.replace(/YYMMDD/g, date);
	if (guidance === "") return base;
	const heading = suffix === HANDOFF_SUFFIX_EN
		? "User guidance for this handoff (adjust the focus accordingly while keeping all requirements above):"
		: "本次交接的用户引导（请据此调整重点，同时保留上面的全部要求）：";
	return `${base}\n\n${heading}\n${guidance}`;
}

/**
 * v0.29.0：按文件创建时间倒序排列读取交接列表。
 * 创建时间不可用（birthtime 为 0）时退回修改时间；时间相同时保持文件名倒序，结果稳定。
 * @param {Array<{name: string, birthtimeNs?: bigint|number, mtimeNs?: bigint|number}>} entries
 * @returns {Array} 排序后的新数组，不修改入参。
 */
export function sortHandoffDocuments(entries) {
	const timeOf = (value) => {
		if (typeof value === "bigint") return value;
		const numeric = Number(value);
		return Number.isFinite(numeric) && numeric > 0 ? BigInt(Math.trunc(numeric)) : 0n;
	};
	const createdOf = (entry) => {
		const birth = timeOf(entry?.birthtimeNs);
		return birth > 0n ? birth : timeOf(entry?.mtimeNs);
	};
	return [...entries].sort((a, b) => {
		const aCreated = createdOf(a);
		const bCreated = createdOf(b);
		if (aCreated !== bCreated) return aCreated < bCreated ? 1 : -1;
		const aModified = timeOf(a?.mtimeNs);
		const bModified = timeOf(b?.mtimeNs);
		if (aModified !== bModified) return aModified < bModified ? 1 : -1;
		return a.name < b.name ? 1 : a.name > b.name ? -1 : 0;
	});
}

/**
 * v0.21.2：「交接」子代理在「子代理任务」列表里显示的名字。
 * 只接受 1–40 字符的字符串（客户端按当前语言传本地化文案），坏输入回退英文默认值。
 * @param value 客户端传来的 label
 * @returns 可安全使用的 label
 */
export function sanitizeHandoffLabel(value) {
	if (typeof value !== "string") return "Handoff";
	const trimmed = value.trim();
	if (trimmed === "" || trimmed.length > 40) return "Handoff";
	return trimmed;
}

/** 设置命名空间：模块勾选可见性。 */
export const Config = z.object({
	version: z.number().default(1),
	modules: z.object({
		context: z.boolean().default(true),
		git: z.boolean().default(true),
		outputs: z.boolean().default(true),
		subagents: z.boolean().default(true),
		sidechat: z.boolean().default(true),
		tasks: z.boolean().default(true),
		mcp: z.boolean().default(true),
		balance: z.boolean().default(true),
		plans: z.boolean().default(true),
		note: z.boolean().default(true),
		todo: z.boolean().default(true),
		plugins: z.boolean().default(true),
	}).volatile(),
	usage: z.object({
		deepseek: z.boolean().default(true),
		opencode: z.boolean().default(true),
		codex: z.boolean().default(true),
		// v0.20.1：「用量模块折叠后展示信息」（none / deepseek / oc-5h / oc-1w / oc-1m / codex-5h / codex-1w）。
		folded: z.string().default("none"),
	}).volatile(),
	// 上下文模块的分段进度条与会话统计/Token 用量开关。
	// barStyle 的合法值由 settings.js 的 sanitize/normalize 收敛，schema 只保证是字符串。
	// v0.21.2：移除 pinned（上下文模块位置固定），改为下面的顶层 pinned（任一模块置顶）。
	// v0.25.3：移除 keepBarFolded —— 折叠上下文模块时始终保留进度条；旧配置里的残留字段忽略。
	context: z.object({
		barStyle: z.string().default("default"),
		showActivity: z.boolean().default(true),
		showStats: z.boolean().default(true),
		showUsage: z.boolean().default(true),
		showBreakdown: z.boolean().default(false),
	}).volatile(),
	// v0.16.0：HUD 面板内模块展示顺序（全局生效）。schemastery 不校验元素取值，
	// 读侧一律经 normalizeModuleOrder 收敛成完整排列，坏数据不会让面板顺序错乱。
	order: z.array(z.string()).default([...DEFAULT_MODULE_ORDER]).volatile(),
	// v0.21.2：置顶模块（模块键，空字符串 = 未置顶；同时只允许一个）。
	// 置顶模块在面板里固定在「会话」模块下方；合法值由 settings.js 的 normalizePinned 收敛。
	pinned: z.string().default("").volatile(),
	// v0.20.0：「AI 生成提示词」（Git commit 弹窗内可编辑）。空字符串 = 使用内置默认提示词；
	// 长度与合法性由 settings.js 的 normalizeCommitPrompt 收敛，schema 只保证是字符串。
	commitPrompt: z.string().default("").volatile(),
	// v0.29.0：生成提交信息使用的模型与思考等级（空对象 = 使用默认 DeepSeek API 的 DeepSeek-V4.1-Flash 与 low）。
	commitAi: z.object({
		provider: z.string().default(""),
		model: z.string().default(""),
		reasoningEffort: z.string().default(""),
	}).volatile(),
	// v0.27.11：「交接」生成交接文档的提示词与「读取交接」添加到输入框的提示词。
	// 空字符串 = 使用内置默认提示词；规范化与长度由 settings.js 收敛。
	handoffPrompt: z.string().default("").volatile(),
	handoffReadPrompt: z.string().default("").volatile(),
	// v0.20.0：「便笺」模块设置——便笺条数上限（5–20，默认 5，由 settings.js 收敛）。
	// popupEdit 保留给旧客户端；新版由 destination 决定打开位置。
	note: z.object({
		maxCount: z.number().default(5),
		popupEdit: z.boolean().default(false),
		composerButton: z.boolean().default(true),
		destination: z.string().default("float"),
	}).volatile(),
	// v0.21.0：「git变更」模块设置——变更文件查看方式（list 列表 / tree 文件树，默认 list）。
	// 合法值由 settings.js 的 sanitize/normalize 收敛，schema 只保证是字符串。
	git: z.object({
		view: z.string().default("list"),
		// 沿用已保存的开关，关闭时由 destination 决定浮窗或侧栏。
		showFiles: z.boolean().default(true),
		destination: z.string().default("float"),
		// 「本地变更」按钮显隐（默认隐藏；需官方「变更请求与工作树」插件启用后才可开启）。
		showLocalChanges: z.boolean().default(false),
	}).volatile(),
	// 「计划清单」模块设置——destination 控制点击计划清单时的默认展示位置（float 浮窗 / sidebar 侧栏，默认 float）。
	// 合法值由 settings.js 的 sanitize/normalize 收敛，schema 只保证是字符串。
	plans: z.object({
		destination: z.string().default("float"),
	}).volatile(),
	// v0.22.0：「产物」模块设置——最大展示数量（5–20，默认 10）与监控文件格式。
	// v0.23.0：追加手动添加开关（manualAdd）与压缩包迁移标记（migrated，0/1；客户端不可写，宿主保存时强制置 1）。
	// extensions 是小写扩展名数组（默认 21 项，最多 40 个；空数组 = 不自动监控任何格式，手动条目仍展示）。
	// 合法值由 settings.js 的 normalize/sanitize 收敛，schema 只保证类型。
	outputs: z.object({
		maxCount: z.number().default(OUTPUT_COUNT_DEFAULT),
		previewCount: z.number().default(OUTPUTS_PREVIEW_COUNT),
		extensions: z.array(z.string()).default([...DEFAULT_OUTPUT_EXTENSIONS]),
		manualAdd: z.boolean().default(false),
		migrated: z.number().default(0),
	}).volatile(),
	// 「插件」模块设置——paged：列表是否分页展示（默认关闭）；
	// pageSize：每页最大展示数量（2–20，默认 5，区间由 settings.js 收敛）。
	// popup 是 v0.23.3 的弃用字段：保留在 schema 里只为让老 cordis.patch.yml 通过校验，
	// 读写两侧都不再使用，下一次保存设置时会被归一化结果覆盖掉。
	plugins: z.object({
		paged: z.boolean().default(false),
		pageSize: z.number().default(5),
		popup: z.boolean().default(false),
	}).volatile(),
	// 「MCP」模块设置——paged：列表是否分页展示；pageSize：每页最大展示数量（2–20，默认 5）。
	mcp: z.object({
		paged: z.boolean().default(false),
		pageSize: z.number().default(5),
	}).volatile(),
	// v0.18.2：「HUD 面板设置」——展开侧位与两处默认开合。
	// side 的合法值由 settings.js 的 sanitize/normalize 收敛，schema 只保证是字符串。
	// v0.20.0：style —— 面板样式（card 圆角卡片 / sidebar 通高贴边边栏），默认 card。
	// 样式同样是白名单枚举，schema 只保证是字符串，收敛交给 settings.js。
	panel: z.object({
		style: z.string().default("card"),
		side: z.string().default("right"),
		newSessionOpen: z.boolean().default(false),
		chatOpen: z.boolean().default(true),
	}).volatile(),
});

function writeJson(res, status, value) {
	res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
	res.end(JSON.stringify(value));
}

// 只给文件树批量接口预留 Git 状态清单的字节数，以及路径的 JSON 包装和每项撤销版本。
const GIT_STATUS_MAX_BYTES = 8 * 1024 * 1024;
const GIT_BATCH_METHODS = new Set(["git/stage", "git/unstage", "git/revert-file"]);

function readJsonBody(req, method) {
	const maxBytes = GIT_BATCH_METHODS.has(method) ? GIT_STATUS_MAX_BYTES + GIT_BATCH_MAX_PATHS * 128 : 64 * 1024;
	return new Promise((resolve, reject) => {
		const chunks = [];
		let bytes = 0;
		req.on("data", (chunk) => {
			bytes += chunk.length;
			if (bytes > maxBytes) { reject(new Error("request body too large")); req.destroy(); return; }
			chunks.push(chunk);
		});
		req.on("end", () => {
			try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}); } catch (error) { reject(error); }
		});
		req.on("error", reject);
	});
}

/**
 * v0.27.11：会话当前的工作目录。工作树等机制会通过 `workspace-root/change` 事件移动
 * 会话目录，而 header.cwd 始终记录最初的项目目录；优先读取官方 workingDirectory 投影，
 * 缺失时回退 header.cwd，保证 Git / 产物等路由跟随会话实际所在的工作树。
 */
export function sessionWorkingDirectoryOf(ctx, session) {
	const headerCwd = session?.header?.cwd;
	if (typeof headerCwd !== "string" || headerCwd.length === 0 || !isAbsolute(headerCwd)) return null;
	try {
		const service = ctx?.get?.("workingDirectory");
		if (service !== undefined && service !== null && typeof service.get === "function") {
			const current = service.get(session);
			if (typeof current === "string" && current.length > 0 && isAbsolute(current)) return current;
		}
	} catch { /* 旧宿主没有 workingDirectory 服务时回退 header.cwd */ }
	return headerCwd;
}

/**
 * v0.27.11：冷会话（不在宿主 live 表）的当前工作目录。
 * 从持久化日志的 workingDirectory 投影读取，使历史工作树会话在 DSH 重启后
 * 仍能使用工作树分支与路径；读取失败或旧宿主没有投影时返回 null。
 * @param {*} ctx 宿主上下文（需要可选 sessionQuery）。
 * @param {string} sessionId 会话 id。
 * @returns {Promise<string|null>}
 */
/** 从会话 header 与事件里折叠出最后一次 workspace-root/change 的目录（与官方 workingDirectory 投影同口径）。 */
function workingDirectoryFromEvents(header, events) {
	let cwd = typeof header?.cwd === "string" && header.cwd !== "" && isAbsolute(header.cwd) ? header.cwd : null;
	for (const event of Array.isArray(events) ? events : []) {
		if (event?.type !== "workspace-root/change") continue;
		const next = event.data?.cwd;
		if (typeof next === "string" && next !== "" && isAbsolute(next)) cwd = next;
	}
	return cwd;
}

async function coldSessionWorkingDirectory(ctx, sessionId) {
	const query = ctx?.get?.("sessionQuery");
	if (query === undefined || query === null || typeof query.observeSession !== "function") return null;
	let observation;
	try { observation = await query.observeSession(sessionId, { projectionMode: "all" }); } catch { return null; }
	try {
		const current = observation?.projections?.values?.workingDirectory;
		return typeof current === "string" && current !== "" && isAbsolute(current) ? current : null;
	} finally {
		try { observation?.[Symbol.dispose]?.(); } catch { /* 释放失败不影响已读到的数据 */ }
	}
}

/** 从 session store 解析会话的工作区 cwd（客户端只允许传 sessionId）。 */
export function resolveSessionCwd(sessions, sessionId, ctx) {
	if (typeof sessionId !== "string" || sessionId.length === 0) throw new Error("缺少会话 id");
	if (sessions === undefined || sessions === null) throw Object.assign(new Error("会话服务不可用"), { status: 503, code: "unavailable" });
	const session = sessions.get(sessionId);
	// v0.21.7：会话缺失是预期内的暂态（宿主重启后客户端快照滞后、会话刚归档/销毁、
	// 代理会话未拉起），带结构化 code 让客户端区分「暂态等自愈」与「真错误」。
	if (session === undefined) throw Object.assign(new Error(`找不到会话 ${sessionId}`), { status: 404, code: "missing-session" });
	const effective = sessionWorkingDirectoryOf(ctx, session);
	const cwd = effective ?? session?.header?.cwd;
	if (typeof cwd !== "string" || cwd.length === 0) throw new Error("该会话没有工作区记录");
	if (!isAbsolute(cwd)) throw new Error(`会话工作区路径不是绝对路径：${cwd}`);
	return cwd;
}

/** 0.4 的路径在默认环境中，旧宿主直接挂在工作区上。失效环境不能影响其它项目。 */
function workspaceMainDirectory(registry, workspace) {
	try {
		if (workspace?.defaultEnvironmentId && typeof registry.environments?.mainDirectory === "function") {
			return registry.environments.mainDirectory(workspace.defaultEnvironmentId);
		}
		return workspace?.path;
	} catch { return undefined; }
}

/** 核验已登记的主目录或历史会话目录。比较实际目录以兼容 macOS 软链和 Windows 路径大小写。 */
async function registeredWorkspacePath(registry, requested, { workspaceId, owner, directory, revealFolder = false } = {}) {
	if (!isAbsolute(requested) || /[\u0000-\u001f\u007f]/u.test(requested)) {
		throw Object.assign(new Error("工作区路径必须是绝对路径"), { status: 400, code: "invalid-path" });
	}
	let resolved;
	try {
		resolved = await realpath(requested);
		if (!(await stat(resolved)).isDirectory()) throw new Error("not a directory");
	} catch {
		throw Object.assign(new Error(`工作区目录不存在：${requested}`), { status: 404, code: "missing-path" });
	}
	// 历史会话可以跟随旧目录，必须同时命中该会话的宿主记录与所属环境。
	if (owner?.defaultEnvironmentId) {
		if (workspaceId !== undefined && owner.id !== workspaceId) throw gitTargetChanged();
		if (directory && relative(await realpath(directory), resolved) !== "") throw gitTargetChanged();
		if (workspaceId === undefined && directory) {
			const environment = registry.environments?.get?.(owner.defaultEnvironmentId);
			if (environment?.resources?.some(item => item.kind === "dir" && relative(item.path, resolved) === "")) return resolved;
		}
		workspaceId = owner.id;
	}
	const paths = [];
	for (const workspace of registry.list()) {
		if (workspaceId !== undefined && workspace?.id !== workspaceId) continue;
		// 只有定位操作允许附加目录。必须精确命中该工作区的资源，不扩大 Git 权限。
		if (revealFolder && workspaceId && workspace.defaultEnvironmentId) {
			const environment = registry.environments?.get?.(workspace.defaultEnvironmentId);
			for (const resource of environment?.resources ?? []) {
				if (resource.kind === "dir" && typeof resource.path === "string" && isAbsolute(resource.path)) paths.push(resource.path);
			}
		}
		const path = workspaceMainDirectory(registry, workspace);
		if (typeof path !== "string" || !isAbsolute(path)) continue;
		if (relative(path, resolved) === "") return resolved;
		paths.push(path);
	}
	// 常规路径优先，只有没有直接命中时才解析旧版宿主登记的软链。
	for (const path of paths) {
		try {
			if (relative(await realpath(path), resolved) === "") return resolved;
		} catch { /* 跳过不可访问的目录 */ }
	}
	throw Object.assign(new Error("只允许已注册工作区"), { status: 403, code: "unregistered-path" });
}

/**
 * v0.21.8：解析 git 操作的目标工作区——优先取会话记录，会话不在宿主 live 表时
 * 退回客户端上报的工作区路径。
 *
 * 背景（issue #3 仍未修复的残留）：宿主 `sessions.get()` 只返回**已加载的 live 会话**，
 * 而客户端是从会话列表快照里挑目标会话，快照包含磁盘上未加载的会话。旧会话 / 刚重启 /
 * 新建会话页的代理会话经常不在 live 表中，于是每一次 git 轮询都 404，模块永远停在加载态。
 *
 * 安全边界与 `workspace/reveal` 一致：回退路径必须是**已注册工作区**，且经 realpath
 * 归一后比较；请求本身已在信任围栏之后（已认证浏览器），不接受任意路径。
 * @param {*} ctx 宿主上下文（用于取 workspaceRegistry）
 * @param {*} sessions 会话服务
 * @param {string} sessionId 客户端给的会话 id（可为空，空时直接用路径兜底）
 * @param {string} cwdHint 客户端显示的工作目录
 * @param {string} [workspaceId] 未绑定会话的新建页额外要求目录匹配该项目的当前主目录
 * @returns {Promise<string>} 目标工作区绝对路径
 */
export async function resolveGitCwd(ctx, sessions, sessionId, cwdHint, workspaceId, preferredCwd) {
	// 普通会话跟随实际目录。新建页借用会话时，两个目录必须同时匹配。
	if (typeof sessionId === "string" && sessionId.length > 0) {
		try {
			const live = resolveSessionCwd(sessions, sessionId, ctx);
			if (workspaceId === undefined) return live;
			if (!cwdHint || !isAbsolute(cwdHint) || relative(await realpath(live), await realpath(cwdHint)) !== "") throw gitTargetChanged();
		} catch (error) {
			if (error?.code !== "missing-session") throw error;
		}
		// v0.27.11：调用方已经从会话快照折叠出当前目录时直接采用，避免重复冷读。
		if (typeof preferredCwd === "string" && preferredCwd !== "" && isAbsolute(preferredCwd)) {
			const canonical = await canonicalGitPath(preferredCwd);
			if (workspaceId === undefined) return canonical;
			if (!cwdHint || !isAbsolute(cwdHint) || relative(await realpath(canonical), await realpath(cwdHint)) !== "") throw gitTargetChanged();
			return canonical;
		}
		// v0.27.11：工作树会话的 cwd 可能不在主工作区下，冷读持久化投影优先于工作区路径校验。
		const coldCwd = await coldSessionWorkingDirectory(ctx, sessionId);
		if (coldCwd !== null) {
			const canonical = await canonicalGitPath(coldCwd);
			if (workspaceId === undefined) return canonical;
			if (!cwdHint || !isAbsolute(cwdHint) || relative(await realpath(canonical), await realpath(cwdHint)) !== "") throw gitTargetChanged();
			return canonical;
		}
	}
	// 部分产物操作只传会话 ID。宿主未加载会话时，先查持久化记录，再核对目录归属。
	const registry = ctx?.get?.("workspaceRegistry");
	const owner = sessionId ? registry?.resolveBySession?.(sessionId) : undefined;
	const directory = owner?.getSessionHeaders?.()?.find(item => item.id === sessionId)?.cwd;
	if (!cwdHint && workspaceId === undefined) cwdHint = directory;
	if (typeof cwdHint !== "string" || cwdHint.length === 0 || cwdHint.length > 4096) {
		if (typeof sessionId !== "string" || sessionId.length === 0) throw new Error("缺少会话 id");
		throw Object.assign(new Error(`找不到会话 ${sessionId}`), { status: 404, code: "missing-session" });
	}
	if (typeof registry?.list !== "function") {
		throw Object.assign(new Error("找不到会话且工作区服务不可用"), { status: 404, code: "missing-session" });
	}
	return registeredWorkspacePath(registry, cwdHint, { workspaceId, owner, directory });
}

/** v0.18.1：按宿主平台推断文件管理器类型（官方 workspaceDesktop 不可用时的兜底）。 */
function defaultFileManager() {
	if (process.platform === "darwin") return "finder";
	if (process.platform === "win32") return "explorer";
	if (process.platform === "linux") return "directory";
	return null;
}

/** 根目录 realpath 已包含尾分隔符，例如 Windows 的盘符根目录。 */
function isWithinDesktopWorkspace(root, target) {
	return target === root || target.startsWith(root.endsWith(sep) ? root : root + sep);
}

/** Windows 通过新版 DSH 宿主打开已经校验过的本地路径。 */
async function openWindowsDesktopPath(desktop, request, budget = 5000) {
	if (desktop.canOpen?.() === false) {
		throw Object.assign(new Error("宿主环境不支持打开本地文件"), { status: 503, code: "unavailable" });
	}
	const result = await withDeadline(desktop.open(request, AbortSignal.timeout(budget)), budget, "官方打开接口");
	if (result?.opened === false) {
		throw Object.assign(new Error("系统未能打开文件或文件夹"), { status: 500, code: "open-failed" });
	}
}

/** 通过平台文件管理器打开目录或选中目标。 */
async function runFileManager(ctx, target, action) {
	const openDirectory = action === "open-directory";
	if (process.platform === "win32") {
		const desktop = ctx.get("desktopFiles");
		if (typeof desktop?.open === "function") {
			await openWindowsDesktopPath(desktop, openDirectory ? { path: target } : { path: target, action: "reveal" });
			return true;
		}
		return runWindowsFileManager(ctx, target, !openDirectory);
	}
	const subprocess = ctx.get("subprocess");
	if (subprocess == null) return false;
	const cwd = dirname(target);
	const argv = process.platform === "darwin"
		? (openDirectory ? ["open", target] : ["open", "-R", target])
		: ["xdg-open", openDirectory ? target : cwd];
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 5000);
	try {
		const handle = subprocess.spawn({
			argv,
			cwd,
			stdio: { stdin: "null", stdout: { maxBytes: 4096 }, stderr: { maxBytes: 4096 } },
			graceMs: 2000,
			signal: controller.signal,
		});
		const outcome = await handle.done;
		return !controller.signal.aborted && outcome?.exitCode === 0;
	} catch { return false; }
	finally { clearTimeout(timer); }
}

/** 允许的资产文件名（天然防路径穿越）。 */
export function assetFileFor(fileName) {
	const kind = ASSET_TYPES[fileName];
	if (!kind) throw new Error(`unknown asset: ${fileName}`);
	return { path: join(ASSETS_DIR, fileName), contentType: "image/svg+xml" };
}

/** 原子写文本：写临时文件后 rename，避免 HMR 读到半写文件。 */
async function atomicWrite(path, content, expected) {
	// 对照调用方生成新文本时读到的内容，保留期间发生的外部写入。
	const before = await readFile(path, "utf8").catch(error => {
		if (error?.code !== "ENOENT") throw error;
		return null;
	});
	if (before !== expected) throw new Error("文件已被其他进程修改，请重试");
	const tmp = `${path}.dsh-awesome-hud-${randomUUID()}.tmp`;
	const original = await stat(path).catch(error => {
		if (error?.code !== "ENOENT") throw error;
		return null;
	});
	try {
		await writeFile(tmp, content, { encoding: "utf8", flag: "wx", mode: original?.mode ?? 0o666 });
		if (original && process.platform !== "win32") await chmod(tmp, original.mode & 0o777);
		// 发现外部写入时中止，保留对方最新版本。
		const current = await stat(path).catch(error => {
			if (error?.code !== "ENOENT") throw error;
			return null;
		});
		if (original?.ino !== current?.ino || original?.ctimeMs !== current?.ctimeMs || original?.size !== current?.size) {
			throw new Error("文件已被其他进程修改，请重试");
		}
		await rename(tmp, path);
	} finally {
		await rm(tmp, { force: true }).catch(() => {});
	}
}

/**
 * v0.21.2：`git init` 之后创建或补全工作区根的 `.gitignore`。
 * 口径：
 *  - 文件不存在 → 按通用模板新建；
 *  - 已存在 → 只把模板里缺失的通用项追加到末尾，已有规则原样保留；
 *  - 任何一步失败都**只降级为提示**，绝不打断建仓成功（写盘失败不抛错）。
 * @param subprocess 宿主的 subprocess 服务（用于取仓库根）
 * @param cwd 会话工作区目录
 * @returns {{ mode: "created" | "merged" | "kept" | "failed", path: string, added: string[], error?: string }}
 */
async function ensureGitignore(subprocess, cwd) {
	const result = { mode: "kept", path: ".gitignore", added: [] };
	try {
		// 仓库根取真实路径（macOS 的 /var 是 /private/var 的符号链接）
		const topRaw = await runGit(subprocess, cwd, ["rev-parse", "--show-toplevel"]);
		const rootRaw = topRaw.exitCode === 0 ? topRaw.stdout.trim() : "";
		const root = await realpath(rootRaw === "" ? cwd : rootRaw).catch(() => (rootRaw === "" ? cwd : rootRaw));
		const gitignorePath = join(root, ".gitignore");
		let existing = "";
		let created = false;
		try {
			existing = await readFile(gitignorePath, "utf8");
		} catch (error) {
			if (error?.code !== "ENOENT") throw error;
			created = true;
		}
		if (created) {
			await atomicWrite(gitignorePath, buildGitignoreTemplate(""), null);
			return { ...result, mode: "created", added: [...GITIGNORE_DEFAULT_LINES] };
		}
		const merged = mergeGitignoreDefaults(existing);
		if (!merged.changed) return result;
		await atomicWrite(gitignorePath, merged.text, existing);
		return { ...result, mode: "merged", added: merged.added };
	} catch (error) {
		return { ...result, mode: "failed", error: error instanceof Error ? error.message : String(error) };
	}
}

/**
 * 从 Loader 解析当前 profile 目录（根 include 的 config.path 指向 profile/cordis.yml）。
 * 拿不到时返回 null（调用方按 503 抛出）。
 */
export function profileDirOf(loader) {
	try {
		const entry = loader.resolve("include");
		const path = entry?.options?.config?.path;
		if (typeof path === "string" && path.startsWith("file:")) {
			return dirname(fileURLToPath(path));
		}
	} catch { /* include 条目不存在 */ }
	return null;
}

/** 官方账户余额缓存：同一客户端元信息 30s 内复用，避免页面轮询频繁打到平台接口。 */
const ACCOUNT_BALANCE_CACHE_MS = 30_000;
const accountBalanceCache = new Map();

/**
 * 校验客户端元信息（官方账户平台请求头需要 version/locale/timezoneOffsetSeconds）。
 * @returns {{version:string, locale:string, timezoneOffsetSeconds:number}|null}
 */
export function normalizeAccountClient(payload) {
	const version = typeof payload?.version === "string" ? payload.version.trim() : "";
	const locale = typeof payload?.locale === "string" ? payload.locale.trim() : "";
	const offset = payload?.timezoneOffsetSeconds;
	if (version === "" || version.length > 64) return null;
	if (locale === "" || locale.length > 32) return null;
	if (typeof offset !== "number" || !Number.isFinite(offset) || offset < -86400 || offset > 86400) return null;
	return { version, locale, timezoneOffsetSeconds: Math.round(offset) };
}

/**
 * 归一官方账户余额结果（deepseekAccount.getBalance）：
 * ready → 充值钱包合计 toppedUp + 赠金钱包合计 granted；空/失败 → available:false（不伪造 0 余额）。
 */
export function normalizeAccountBalance(result) {
	if (result === null || result === undefined) return { available: false, reason: "signed-out" };
	if (result.status !== "ready") return { available: false, reason: "unavailable" };
	const wallets = Array.isArray(result.value) ? result.value : [];
	const bonuses = Array.isArray(result.bonusWallets) ? result.bonusWallets : [];
	const currencies = [...wallets, ...bonuses]
		.map((item) => item?.currency)
		.filter((code) => typeof code === "string");
	const currency = currencies.includes("CNY") ? "CNY" : (currencies[0] ?? null);
	// 平台金额是字符串（CNY/USD 均为两位小数），按分四舍五入避免浮点误差传到界面。
	const cents = (value) => Math.round(value * 100) / 100;
	const sum = (list) => cents(list.reduce((total, item) => {
		if (currency !== null && item?.currency !== currency) return total;
		const value = Number.parseFloat(item?.balance);
		return Number.isFinite(value) ? total + value : total;
	}, 0));
	const toppedUp = sum(wallets);
	const granted = sum(bonuses);
	return { available: true, currency, toppedUp, granted, total: cents(toppedUp + granted) };
}

/**
 * 读取官方账户余额（HUD host 路由）：未安装/未启用 dsh-account-usage 时，
 * 「用量」模块仍可用 DSH 官方 deepseekAccount 服务展示 DeepSeek 余额。
 * 服务缺失、未登录、平台失败都返回 available:false（由界面显示 — 或提示），只有参数非法才抛错。
 */
export async function readAccountBalance(ctx, payload) {
	const account = ctx.get("deepseekAccount");
	if (account === undefined || typeof account.getBalance !== "function") return { available: false, reason: "no-service" };
	const client = normalizeAccountClient(payload);
	if (client === null) throw new Error("缺少合法的账户查询参数");
	const key = JSON.stringify(client);
	const cached = accountBalanceCache.get(key);
	if (cached !== undefined && Date.now() - cached.at < ACCOUNT_BALANCE_CACHE_MS) return cached.value;
	let result;
	try {
		result = await account.getBalance(client);
	} catch {
		return { available: false, reason: "unavailable" };
	}
	const value = normalizeAccountBalance(result);
	accountBalanceCache.set(key, { at: Date.now(), value });
	if (accountBalanceCache.size > 8) accountBalanceCache.delete(accountBalanceCache.keys().next().value);
	return value;
}

/**
 * MCP 全局启停：把目标条目的 disabled 状态写入 profile cordis.patch.yml，并等待热重载完成。
 *
 * 复用 DSH 官方插件管理器（pluginManager.setPluginEnabled）而不是自行拼装托管块：
 *   - 它用 yaml 文档按行编辑（保留注释、自动去重），与 DSH 设置持久化共用 package.json 文件锁；
 *   - 它在返回前完成 HMR reconcile，因此写盘后 loader 已是最新状态，页面 5 秒轮询不会再读回旧值；
 *   - 它只改目标行，不会像旧的「整段重建托管块」那样顺带删掉被夹进块内的其它插件配置行。
 *
 * @param ctx 插件上下文（需要 loader 与 pluginManager 服务）。
 * @param payload { server: string, enabled: boolean, language?: string }。
 * @returns { ok, servers, enabled, total, message } —— 热重载后的权威快照。
 */
export async function toggleMcpServer(ctx, payload) {
	const server = sanitizeServerName(payload?.server);
	if (server === null) throw new Error("缺少合法的 MCP 服务名");
	if (typeof payload?.enabled !== "boolean") throw new Error("缺少合法的启用状态");
	const loader = ctx.get("loader");
	if (loader === undefined) throw Object.assign(new Error("插件加载器服务不可用"), { status: 503 });
	const manager = ctx.get("pluginManager");
	if (manager === undefined || typeof manager.listPlugins !== "function" || typeof manager.setPluginEnabled !== "function") {
		throw Object.assign(new Error("当前环境未启用 DSH 插件管理器，无法修改 MCP 全局启停"), { status: 503 });
	}
	const entries = [...(loader.entries() ?? [])];
	// v0.25.0：同时认 dsh-mcp-manager/server 行与旧 dsh-mcp-client 实例（官方连接器页同源）。
	const servers = collectMcpRows(entries);
	const target = servers.find((item) => item.name === server);
	if (target === undefined) throw Object.assign(new Error(`未找到 MCP 服务「${server}」`), { status: 404 });

	// loader 条目 id 形如 include:<rowId>，插件管理器的 listPlugins() 用它定位；取不到时退回 patch 行 id。
	const loaderEntry = entries.find((entry) => isMcpServerEntry(entry) && (entry?.options?.id ?? "") === target.id);
	let rows;
	try {
		rows = await manager.listPlugins();
	} catch (error) {
		throw Object.assign(new Error(`读取插件清单失败：${error instanceof Error ? error.message : String(error)}`), { status: 502 });
	}
	const row = (typeof loaderEntry?.id === "string" ? rows.find((item) => item.entryId === loaderEntry.id) : undefined)
		?? rows.find((item) => item.patchId === target.id);
	if (row === undefined) {
		throw Object.assign(new Error(`插件管理器未列出 MCP 服务「${server}」，请重启 DSH 后重试`), { status: 409 });
	}
	if (typeof row.readOnlyReason === "string" && row.readOnlyReason !== "") {
		const reason = row.readOnlyReason === "unaddressable" ? "该行由更高优先级的配置定义" : "该行由 DSH 核心管理";
		throw Object.assign(new Error(`无法在 HUD 中启停 MCP 服务「${server}」：${reason}`), { status: 409 });
	}

	let result;
	try {
		result = await manager.setPluginEnabled(row.entryId, payload.enabled);
	} catch (error) {
		throw Object.assign(new Error(`MCP 服务「${server}」启停失败：${error instanceof Error ? error.message : String(error)}`), { status: 502 });
	}

	// 官方实现会在返回前完成 reconcile；这里重读快照（合并官方连接器）作为唯一权威状态。
	const snapshot = await mcpSnapshotOf(ctx, payload?.language);
	const next = snapshot.servers.filter((item) => item.kind === "server");
	const actual = next.find((item) => item.name === server);
	if (actual?.enabled === payload.enabled) {
		return { ok: true, ...snapshot, message: payload.enabled ? "已全局启用" : "已全局禁用" };
	}
	if (result?.application === "restart-required") {
		// 无 HMR 的 profile：改动已落盘，重启 DSH 后生效；界面先按意图显示。
		const shown = snapshot.servers.map((item) => (item.kind === "server" && item.name === server ? { ...item, enabled: payload.enabled } : item));
		return { ok: true, servers: shown, enabled: shown.filter((item) => item.enabled === true).length, total: shown.length, message: payload.enabled ? "已保存，重启 DSH 后启用" : "已保存，重启 DSH 后禁用" };
	}
	throw Object.assign(new Error(`MCP 服务「${server}」的启用状态未能生效（可能被更高优先级的补丁覆盖）`), { status: 409 });
}

/**
 * v0.25.0：MCP 模块的权威快照。
 * 顺序固定为「已安装官方连接器在前 + 自定义 MCP 配置行在后」；计数为合并后的已启用数与总数。
 * 连接器读取失败、插件管理器缺能力或缺少 listPlugins 时一律降级，不阻断自定义 MCP 的展示。
 * 只向下发 serverName / 行 id / 连接器包名与公开元信息（title、icon），不触碰任何 headers、env、url、command。
 * @param ctx 插件上下文。
 * @param language 客户端语言（用于连接器标题本地化）。
 * @returns { servers, enabled, total }
 */
export async function mcpSnapshotOf(ctx, language) {
	const tag = typeof language === "string" ? language : "en";
	const loader = ctx.get("loader");
	if (loader === undefined) throw Object.assign(new Error("插件加载器服务不可用"), { status: 503 });
	const entries = [...(loader.entries() ?? [])];
	const rows = collectMcpRows(entries);
	const manager = ctx.get("pluginManager");

	// 失败态来自插件管理器清单行的 fiberPhase === "failed" 与 diagnostic；不可用时省略失败态。
	let failures = new Map();
	if (manager !== undefined && manager !== null && typeof manager.listPlugins === "function") {
		try { failures = mcpFailureIndex(await manager.listPlugins()); } catch { failures = new Map(); }
	}
	const servers = rows.map((row) => {
		const failure = mcpFailureOf(failures, row.id);
		const item = { kind: "server", name: row.name, id: row.id, enabled: row.enabled === true };
		if (failure !== undefined) {
			item.failed = true;
			if (failure.reason !== "") item.reason = failure.reason;
		}
		return item;
	});

	// 已安装官方连接器：listBundles 缺能力 / 不支持按名筛选 / 抛错时降级为空列表。
	let connectors = [];
	if (manager !== undefined && manager !== null && typeof manager.listBundles === "function") {
		try {
			connectors = connectorRowsOf(await manager.listBundles({ names: [...OFFICIAL_CONNECTOR_PACKAGES] }), tag);
		} catch { connectors = []; }
	}
	const merged = [...connectors, ...servers];
	return { servers: merged, enabled: merged.filter((item) => item.enabled === true).length, total: merged.length };
}

/**
 * v0.25.0：官方连接器启停（委托插件管理器 setBundleEnabled，与官方连接器页同源）。
 * 只接受官方连接器包名白名单，防止借 HUD 启停任意其它 bundle。
 * @param ctx 插件上下文。
 * @param payload { kind: "connector", name: string, enabled: boolean, language?: string }。
 * @returns 合并快照 + { changed, needRestart, application }。
 */
export async function toggleConnectorBundle(ctx, payload) {
	const name = typeof payload?.name === "string" ? payload.name : "";
	if (!isOfficialConnectorPackage(name)) throw Object.assign(new Error("未找到官方连接器"), { status: 400, code: "connector-unknown" });
	if (typeof payload?.enabled !== "boolean") throw Object.assign(new Error("缺少合法的启用状态"), { status: 400 });
	const manager = ctx.get("pluginManager");
	if (manager === undefined || manager === null || typeof manager.setBundleEnabled !== "function") {
		throw Object.assign(new Error("插件管理器服务不可用"), { status: 503 });
	}
	let result;
	try {
		result = await manager.setBundleEnabled(name, payload.enabled);
	} catch (error) {
		throw Object.assign(new Error(error instanceof Error ? error.message : "连接器启停失败"), { status: 502 });
	}
	if (result === null || typeof result !== "object" || result.application === "failed" || result.application === "cancelled") {
		throw Object.assign(new Error(typeof result?.error === "string" && result.error !== "" ? result.error : "连接器启停失败"), { status: 409, code: "toggle-failed" });
	}
	const snapshot = await mcpSnapshotOf(ctx, payload?.language);
	return {
		ok: true,
		...snapshot,
		changed: result.changed === true,
		needRestart: result.application === "restart-required",
		application: result.application,
	};
}

/** v0.22.1：git 写命令超时。Windows 上杀毒扫描 / NTFS 索引会让写命令明显变慢，读命令仍保持 5s。 */
const GIT_WRITE_TIMEOUT_MS = 20_000;
/** 临时工作树检出可能涉及大量文件，使用更宽的等待时间。 */
const GIT_WORKTREE_TIMEOUT_MS = 60_000;
/** v0.22.1：git 快照缓存。同一 cwd 在 TTL 内直接复用，避免 5s 轮询反复跑完整快照。 */
const GIT_SNAPSHOT_TTL_MS = 1_500;
const GIT_SNAPSHOT_CACHE_SIZE = 16;
/** v0.22.1：未跟踪文件行数统计的上限（单文件字节数 / 同时打开的文件数 / 一次计入的文件数）。 */
const UNTRACKED_COUNT_MAX_BYTES = 2 * 1024 * 1024;
const UNTRACKED_READ_CONCURRENCY = 8;
const UNTRACKED_COUNT_LIMIT = 1000;

/** v0.22.1：按固定并发执行异步任务，避免一次性打开过多文件句柄（Windows 上尤其明显）。 */
async function mapWithConcurrency(items, limit, task) {
	const results = new Array(items.length);
	let next = 0;
	const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
		while (next < items.length) {
			const index = next;
			next += 1;
			results[index] = await task(items[index], index);
		}
	});
	await Promise.all(workers);
	return results;
}

/** 只缓存内容摘要和行数。普通轮询先比较文件身份和纳秒时间，执行撤销时不使用缓存。 */
function worktreeStamp(info) {
	return [info.dev, info.ino, info.mode, info.size, info.mtimeNs, info.ctimeNs].join("/");
}

async function readWorktreeVersion(root, entry, cache) {
	// 删除条目的父目录可能已经变成链接，不能再沿旧路径读取链接外的内容。
	if (entry.worktreeDeleted) return { mtime: 0, version: "missing" };
	const absolute = join(root, entry.path);
	try {
		const info = await lstat(absolute, { bigint: true });
		const stamp = worktreeStamp(info);
		const mtime = info.isFile() ? Number(info.mtimeMs) : 0;
		if (!entry.unstaged) return { mtime };
		if (info.isSymbolicLink()) return { mtime, lines: 1, version: [stamp, await readlink(absolute)] };
		if (info.isDirectory()) return { mtime, version: stamp };
		if (!info.isFile()) return { mtime };
		const cached = cache?.get(absolute);
		if (cached?.stamp === stamp) return cached;
		// 文件可能在扫描时被替换。打开后复核身份，不跟随软链，也不阻塞在命名管道上。
		const flags = fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0) | (fsConstants.O_NONBLOCK ?? 0);
		const handle = await open(absolute, flags);
		try {
			if (worktreeStamp(await handle.stat({ bigint: true })) !== stamp) return { mtime };
			const hash = createHash("sha256");
			const size = Number(info.size);
			const buffer = Buffer.allocUnsafe(Math.min(size, 128 * 1024));
			let lines = size <= UNTRACKED_COUNT_MAX_BYTES ? 0 : null;
			// 分块计算摘要，并复用同一次读取统计未跟踪文件的行数。
			for (let offset = 0; offset < size;) {
				const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, size - offset), offset);
				if (!bytesRead) return { mtime };
				const chunk = buffer.subarray(0, bytesRead);
				hash.update(chunk);
				offset += bytesRead;
				if (lines !== null && chunk.includes(0)) lines = null;
				if (lines !== null) {
					for (const byte of chunk) if (byte === 10) lines += 1;
					if (offset === size && chunk[bytesRead - 1] !== 10) lines += 1;
				}
			}
			if (worktreeStamp(await handle.stat({ bigint: true })) !== stamp) return { mtime };
			const value = { mtime, stamp, version: [stamp, hash.digest("base64url")], lines };
			if (cache) {
				cache.set(absolute, value);
				if (cache.size > 4096) cache.delete(cache.keys().next().value);
			}
			return value;
		} finally {
			await handle.close();
		}
	} catch { return { mtime: 0 }; }
}

/** 执行一次 git 只读命令并回流 stdout 文本。 */
async function runGit(subprocess, cwd, args, timeoutMs = 5000, maxStdoutBytes = 1024 * 1024) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const handle = subprocess.spawn({
			argv: ["git", ...args],
			cwd,
			stdio: {
				stdin: "null",
				stdout: { maxBytes: maxStdoutBytes },
				stderr: { maxBytes: 64 * 1024 },
			},
			graceMs: 2000,
			signal: controller.signal,
		});
		const outcome = await handle.done;
		const output = handle.collected.stdout?.readFrom(0);
		const stderr = handle.collected.stderr?.readFrom(0).text ?? "";
		return { exitCode: outcome.exitCode, stdout: output?.text ?? "", stderr, truncated: output?.lossy === true };
	} finally {
		clearTimeout(timer);
	}
}

/** v0.22.1：执行一次 git 写命令（add / reset / checkout / commit 等），超时放宽到 {@link GIT_WRITE_TIMEOUT_MS}。 */
async function runGitWrite(subprocess, cwd, args, timeoutMs = GIT_WRITE_TIMEOUT_MS) {
	return runGit(subprocess, cwd, args, timeoutMs);
}

/** 一次探测同时判断工作树、获取仓库根和会话目录前缀。 */
async function readGitLocation(subprocess, cwd) {
	const result = await runGit(subprocess, cwd, ["rev-parse", "--show-prefix", "--show-toplevel"]);
	if (result.exitCode !== 0) {
		if (/not a git repository/i.test(result.stderr)) return null;
		throw new Error(result.stderr || "Git repository check failed");
	}
	const [prefix = "", root = ""] = result.stdout.split(/\r?\n/);
	if (root === "") throw new Error("Git repository root missing");
	return { prefix, root: await canonicalGitPath(root) };
}

function canonicalGitPath(path) {
	return realpath(path).catch(() => path);
}

/**
 * 解析 `git worktree list --porcelain -z` 的输出。
 * 工作树之间以空字段（\0\0）分隔；第一项按 Git 约定为主工作树。
 * @param {string} stdout NUL 分隔的工作树清单。
	 * @returns {Array<{path:string, branch:string|null, main:boolean, detached:boolean, bare:boolean, prunable:boolean, locked:boolean}>}
	 */
function parseGitWorktrees(stdout) {
	const worktrees = [];
	for (const block of String(stdout).split("\0\0")) {
		if (block === "") continue;
		let path = null;
		let branch = null;
		let detached = false;
		let bare = false;
		let prunable = false;
		let locked = false;
		for (const field of block.split("\0")) {
			if (field.startsWith("worktree ")) path = field.slice("worktree ".length);
			else if (field.startsWith("branch refs/heads/")) branch = field.slice("branch refs/heads/".length);
			else if (field === "detached") detached = true;
			else if (field === "bare") bare = true;
			else if (field === "prunable" || field.startsWith("prunable ")) prunable = true;
			else if (field === "locked" || field.startsWith("locked ")) locked = true;
		}
		if (path === null || path === "") continue;
		worktrees.push({ path, branch, main: worktrees.length === 0, detached, bare, prunable, locked });
	}
	return worktrees;
}

/**
 * 读取仓库工作树清单及其当前检出的分支，供分支菜单区分主目录与工作树目录。
 * 命令不可用或失败时返回 null，分支列表按旧行为继续展示。
 * @param {*} subprocess 子进程服务。
 * @param {string} cwd 当前会话目录。
 * @returns {Promise<Array<{path:string, name:string, branch:string|null, main:boolean, current:boolean}>|null>}
 */
async function readGitWorktreeCheckouts(subprocess, cwd) {
	const location = await readGitLocation(subprocess, cwd).catch(() => null);
	if (location === null) return null;
	const result = await runGit(subprocess, cwd, ["worktree", "list", "--porcelain", "-z"]);
	if (result.exitCode !== 0 || result.truncated) return null;
	const entries = parseGitWorktrees(result.stdout);
	if (entries.length === 0) return null;
	const currentRoot = await canonicalGitPath(location.root);
	return Promise.all(entries.map(async (entry) => {
		const canonical = await canonicalGitPath(entry.path);
		return {
			path: entry.path,
			name: basename(entry.path),
			branch: entry.branch,
			main: entry.main,
			current: canonical === currentRoot,
		};
	}));
}

/** 给提交的本地分支 refs 附上对应的检出位置，供 Git graph 悬停框展示主仓库 / 工作树。 */
function annotateCommitCheckouts(commits, worktrees) {
	if (!Array.isArray(commits) || !Array.isArray(worktrees)) return commits;
	const byBranch = new Map();
	for (const entry of worktrees) {
		if (typeof entry?.branch === "string" && entry.branch !== "") byBranch.set(entry.branch, entry);
	}
	return commits.map((commit) => ({
		...commit,
		refs: Array.isArray(commit.refs) ? commit.refs.map((ref) => {
			if (ref?.kind !== "branch") return ref;
			const entry = byBranch.get(ref.text);
			return entry === undefined ? ref : {
				...ref,
				worktree: { path: entry.path, name: entry.name, main: entry.main === true },
			};
		}) : [],
	}));
}

/** 状态和当前分支用一次调用读取；只读采集不占用可选的索引锁。 */
async function readGitStatus(subprocess, cwd, paths = [], untracked = "-uall") {
	const pathspec = paths.length === 0 ? [] : ["--", ...paths];
	const result = await runGit(subprocess, cwd, [
		"--no-optional-locks", "--literal-pathspecs", "status", "--porcelain=v2", "--branch", "-z", untracked, ...pathspec,
	], 5000, GIT_STATUS_MAX_BYTES);
	if (result.exitCode !== 0) throw new Error(result.stderr || "Git status read failed");
	// 如果输出达到收集上限，不能拿不完整的状态来校验写操作。
	if (result.truncated || !result.stdout.startsWith("# branch.oid ") || !result.stdout.endsWith("\0")) {
		throw new Error("Git status output incomplete");
	}
	const status = parsePorcelainV2Z(result.stdout);
	status.head = sanitizeGitCommit(result.stdout.slice("# branch.oid ".length, result.stdout.indexOf("\0")));
	// porcelain 用此标记表示游离 HEAD，分支也可能恰好叫这个名字。
	if (status.branch === "(detached)") {
		const raw = await runGit(subprocess, cwd, ["symbolic-ref", "--short", "-q", "HEAD"]);
		status.branch = normalizeBranch(raw.stdout);
	}
	return status;
}

/** 单文件和文件夹只核对已选条目，其他文件的修改不影响本次撤销。 */
/** 合并分支使用的结构化错误：code 供前端置灰或提示，status 供宿主路由回传。 */
function gitMergeError(code, message, status = 409, extra = {}) {
	return Object.assign(new Error(message), { code, status, ...extra });
}

/** 读取工作树清单并补上规范化路径，用于和会话目录比较。 */
async function readGitMergeWorktrees(subprocess, cwd) {
	const result = await runGit(subprocess, cwd, ["worktree", "list", "--porcelain", "-z"]);
	if (result.exitCode !== 0 || result.truncated) {
		throw gitMergeError("worktree-list-failed", result.stderr.trim() || "读取工作树列表失败", 409);
	}
	const entries = parseGitWorktrees(result.stdout);
	return Promise.all(entries.map(async (entry) => ({
		...entry,
		canonicalPath: await canonicalGitPath(entry.path),
	})));
}

/** 读取本地分支列表；失败时阻止选择目标，避免把不完整列表当成全部可合并分支。 */
async function readGitLocalBranches(subprocess, cwd) {
	const result = await runGit(subprocess, cwd, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]);
	if (result.exitCode !== 0 || result.truncated) {
		throw gitMergeError("branch-list-failed", result.stderr.trim() || "读取分支列表失败", 400);
	}
	return parseBranchList(result.stdout);
}

/**
 * 检查一个工作树能否作为合并写入位置。
 * code 为 unavailable / operation / dirty / check-failed；ok=true 表示路径可用且工作区干净。
 */
async function inspectGitWorktreeForMerge(subprocess, dir) {
	const location = await readGitLocation(subprocess, dir).catch(() => null);
	if (location === null) return { ok: false, code: "unavailable", path: null, branch: null, dirty: false, files: [] };
	const branchRaw = await runGit(subprocess, dir, ["symbolic-ref", "--short", "-q", "HEAD"]);
	const branch = normalizeBranch(branchRaw.stdout);
	const operation = await gitOperationInProgress(subprocess, dir);
	let dirty = false;
	let files = [];
	try {
		const status = await readGitStatus(subprocess, dir, [], "-unormal");
		dirty = status.entries.length > 0;
		files = status.entries.slice(0, 20).map((entry) => entry.path).filter(Boolean);
	} catch {
		if (!operation) return { ok: false, code: "check-failed", path: location.root, branch, dirty: false, files: [] };
	}
	if (operation) return { ok: false, code: "operation", path: location.root, branch, dirty, files };
	if (dirty) return { ok: false, code: "dirty", path: location.root, branch, dirty, files };
	return { ok: true, code: null, path: location.root, branch, dirty: false, files: [] };
}

/** 目标工作树状态到前端提示码；主目录入口使用 main-* 前缀。 */
function mergeStateReason(state, prefix) {
	if (state.code === "dirty") return `${prefix}-dirty`;
	if (state.code === "operation") return `${prefix}-operation`;
	if (state.code === "unavailable") return `${prefix}-unavailable`;
	if (state.code === "check-failed") return `${prefix}-check-failed`;
	return null;
}

/** 列出所有本地分支及当前会话、主目录是否可作为合并目标。 */
async function readGitMergeOptions(subprocess, cwd) {
	const location = await readGitLocation(subprocess, cwd);
	if (location === null) throw Object.assign(new Error("当前工作区不是 git 仓库"), { status: 400 });
	const [entries, branches] = await Promise.all([
		readGitMergeWorktrees(subprocess, cwd),
		readGitLocalBranches(subprocess, cwd),
	]);
	const currentRoot = location.root;
	const currentEntry = entries.find((entry) => entry.canonicalPath === currentRoot) ?? null;
	const mainEntry = entries.find((entry) => entry.main) ?? entries[0] ?? null;
	const branchRaw = await runGit(subprocess, cwd, ["symbolic-ref", "--short", "-q", "HEAD"]);
	const currentBranch = normalizeBranch(branchRaw.stdout);
	const currentState = await inspectGitWorktreeForMerge(subprocess, currentRoot);
	const sourceReason = currentBranch === null ? "detached-head"
		: currentState.code === "operation" ? "operation-in-progress" : null;
	const inspected = new Map();
	await Promise.all(entries.map(async (entry) => {
		if (entry.bare || entry.prunable || entry.branch === null) return;
		const state = entry.canonicalPath === currentRoot
			? currentState
			: await inspectGitWorktreeForMerge(subprocess, entry.path);
		inspected.set(entry.branch, state);
	}));
	const targets = branches.map((name) => {
		const entry = entries.find((item) => item.branch === name) ?? null;
		let reason = null;
		if (name === currentBranch) reason = "current-branch";
		else if (entry !== null) {
			if (entry.bare || entry.prunable) reason = "target-unavailable";
			else {
				const state = inspected.get(name) ?? null;
				if (state === null) reason = "target-unavailable";
				else if (state.branch === null || state.branch !== name) reason = "target-changed";
				else reason = mergeStateReason(state, "target");
			}
		}
		return {
			name,
			available: reason === null,
			reason,
			worktree: entry === null ? null : { path: entry.path, name: basename(entry.path), main: entry.main },
		};
	});
	let main = { path: mainEntry?.path ?? null, branch: null, available: false, reason: "main-unavailable" };
	if (mainEntry !== null) {
		const isCurrent = mainEntry.canonicalPath === currentRoot;
		const state = isCurrent ? currentState
			: mainEntry.bare || mainEntry.prunable ? { code: "unavailable", branch: null }
				: await inspectGitWorktreeForMerge(subprocess, mainEntry.path);
		const mainBranch = state.branch ?? mainEntry.branch ?? null;
		let reason = null;
		if (mainEntry.bare || mainEntry.prunable || state.code === "unavailable") reason = "main-unavailable";
		else if (mainBranch === null) reason = "main-detached";
		else if (state.code === "operation") reason = "main-operation";
		else if (state.code === "dirty") reason = "main-dirty";
		else if (state.code === "check-failed") reason = "main-check-failed";
		else if (mainBranch === currentBranch) reason = "main-current";
		main = { path: mainEntry.path, branch: mainBranch, available: reason === null, reason };
	}
	return {
		current: {
			branch: currentBranch,
			root: currentRoot,
			isMain: currentEntry !== null && mainEntry !== null && currentEntry.canonicalPath === mainEntry.canonicalPath,
			dirty: currentState.dirty === true,
			operationInProgress: currentState.code === "operation",
		},
		sourceAvailable: sourceReason === null,
		sourceReason,
		targets,
		main,
	};
}

/** 把目标分支解析到已检出的工作树或临时工作树模式。 */
async function resolveGitMergeTarget(subprocess, sourceCwd, branch, toMain) {
	const entries = await readGitMergeWorktrees(subprocess, sourceCwd);
	const mainEntry = entries.find((entry) => entry.main) ?? entries[0] ?? null;
	if (toMain) {
		if (mainEntry === null || mainEntry.bare || mainEntry.prunable) throw gitMergeError("main-unavailable", "主目录不可用", 409);
		if (mainEntry.branch === null) throw gitMergeError("main-detached", "主目录未在分支上", 409);
		return { mode: "worktree", worktree: mainEntry, canonicalPath: mainEntry.canonicalPath, main: true };
	}
	const checkedOut = entries.find((entry) => entry.branch === branch) ?? null;
	if (checkedOut !== null) {
		if (checkedOut.bare || checkedOut.prunable) throw gitMergeError("target-unavailable", "目标分支所在目录不可用", 409);
		return { mode: "worktree", worktree: checkedOut, canonicalPath: checkedOut.canonicalPath, main: checkedOut.main };
	}
	const exists = await runGit(subprocess, sourceCwd, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`]);
	if (exists.exitCode !== 0) throw gitMergeError("branch-missing", `分支「${branch}」不存在`, 404);
	return { mode: "temporary", worktree: null, canonicalPath: null, main: false };
}

/** 清理临时链接工作树；失败时返回原因，供合并已成功的提示附带警告。 */
async function cleanupTemporaryGitWorktree(subprocess, repoCwd, tempRoot) {
	const removed = await runGitWrite(subprocess, repoCwd, ["worktree", "remove", "--force", tempRoot]).catch((error) => ({
		exitCode: 1, stdout: "", stderr: error instanceof Error ? error.message : String(error),
	}));
	if (removed.exitCode === 0) return null;
	await rm(tempRoot, { recursive: true, force: true }).catch(() => {});
	const pruned = await runGitWrite(subprocess, repoCwd, ["worktree", "prune"]).catch((error) => ({
		exitCode: 1, stdout: "", stderr: error instanceof Error ? error.message : String(error),
	}));
	if (pruned.exitCode === 0) return null;
	return removed.stderr.trim() || pruned.stderr.trim() || "临时工作树清理失败";
}

/**
 * 在目标工作树内执行标准 git merge；分支冲突时自动回滚并返回结构化错误。
 * 临时工作树在结束或失败后清理，自动回滚失败时保留现场供手动处理。
 */
async function mergeSourceBranchIntoTarget(subprocess, sourceRoot, sourceBranch, target, branch, toMain) {
	const prefix = toMain ? "main" : "target";
	const errorOf = (kind, message, extra) => gitMergeError(`${prefix}-${kind}`, message, 409, extra);
	let targetCwd = null;
	let temporary = false;
	let outcome = null;
	let primaryError = null;
	try {
		if (target.mode === "worktree") {
			const state = await inspectGitWorktreeForMerge(subprocess, target.worktree.path);
			if (state.code === "unavailable") throw errorOf("unavailable", "目标分支所在目录不可用");
			if (state.code === "check-failed") throw errorOf("check-failed", "无法检查目标目录状态");
			if (state.branch === null || state.branch !== branch) throw gitMergeError("target-changed", "目标分支所在目录已变化，请重新确认", 409);
			if (state.code === "operation") throw errorOf("operation", "目标目录有未完成的 Git 操作");
			if (state.code === "dirty") throw errorOf("dirty", `目标目录有未提交修改：${state.files.join("、")}`, { files: state.files });
			targetCwd = state.path ?? target.worktree.canonicalPath;
		} else {
			const temp = await mkdtemp(join(tmpdir(), "dsh-hud-merge-"));
			const added = await runGitWrite(subprocess, sourceRoot, ["worktree", "add", "--quiet", temp, branch], GIT_WORKTREE_TIMEOUT_MS);
			if (added.exitCode !== 0) {
				await cleanupTemporaryGitWorktree(subprocess, sourceRoot, temp);
				const detail = added.stderr.trim() || added.stdout.trim() || "创建临时工作树失败";
				if (/already checked out/i.test(detail)) throw gitMergeError("target-changed", "目标分支刚被其他工作树检出，请重新确认", 409);
				throw errorOf("unavailable", detail);
			}
			targetCwd = temp;
			temporary = true;
		}
		const result = await runGitWrite(subprocess, targetCwd, ["merge", "--no-edit", sourceBranch]);
		if (result.exitCode === 0) {
			const upToDate = /already up to date/i.test(`${result.stdout}\n${result.stderr}`);
			outcome = { upToDate, targetPath: temporary ? null : target.worktree.path, temporary };
			return outcome;
		}
		const local = parseMergeLocalChanges(result.stderr);
		if (local !== null) {
			throw Object.assign(new Error(`本地修改将被合并覆盖：${local.files.join("、")}`), local, { status: 409 });
		}
		const mergeOutput = `${result.stdout}\n${result.stderr}`;
		if (await gitRefExists(subprocess, targetCwd, "MERGE_HEAD")) {
			let files = [];
			try {
				const unmerged = await runGit(subprocess, targetCwd, ["diff", "--name-only", "--diff-filter=U", "-z"]);
				files = unmerged.stdout.split("\0").filter(Boolean);
			} catch { /* diff 失败时用 stderr 兜底 */ }
			if (files.length === 0) files = parseMergeConflictFiles(mergeOutput);
			const abort = await runGitWrite(subprocess, targetCwd, ["merge", "--abort"]);
			if (abort.exitCode !== 0) {
				const suffix = temporary ? `（临时工作树：${targetCwd}）` : "";
				throw Object.assign(new Error(`合并冲突，自动回滚失败${suffix}，请检查仓库状态：${abort.stderr.trim() || abort.stdout.trim()}`), {
					code: "merge-abort-failed", files, status: 409, keepWorktree: temporary,
				});
			}
			throw Object.assign(new Error(`合并冲突已自动回滚：${files.length === 0 ? "（无法列出冲突文件）" : files.join("、")}`), {
				code: "merge-conflict", files, status: 409,
			});
		}
		throw Object.assign(new Error(result.stderr.trim() || "合并失败"), { status: 400 });
	} catch (error) {
		primaryError = error;
		throw error;
	} finally {
		if (temporary && targetCwd !== null && primaryError?.keepWorktree !== true) {
			const cleanupWarning = await cleanupTemporaryGitWorktree(subprocess, sourceRoot, targetCwd);
			if (cleanupWarning !== null) {
				if (outcome !== null) outcome.cleanupWarning = cleanupWarning;
				else if (primaryError instanceof Error) primaryError.message += `（临时工作树清理失败：${cleanupWarning}）`;
			}
		}
	}
}


function gitFileRevision({ root, branch, head }, file, version) {
	if (file.unstaged && version === undefined) return null;
	return createHash("sha256").update(JSON.stringify([
		root, branch, head, file.path, file.oldPath, file.indexState, file.status, file.staged, file.unstaged, version,
	])).digest("base64url");
}

/** 全部撤销还要核对完整清单，避免确认后加入新文件。 */
function gitRevertRevision(revisions) {
	if (revisions.includes(null)) return null;
	return createHash("sha256").update(JSON.stringify(revisions.sort())).digest("hex");
}

function revertConfirmationRequired() {
	return Object.assign(new Error("请刷新 HUD 后重新确认撤销"), { status: 409, code: "revert-confirmation-required" });
}

function checkRevertRevision(expected, current) {
	if (expected !== current) {
		throw Object.assign(new Error("变更已更新，请刷新后重新确认"), { status: 409, code: "revert-snapshot-changed" });
	}
}

/** restore 会移除挡住路径的文件或整个目录，还原删除项前逐级核对，不能穿过链接。 */
async function checkRestoreDestination(root, path) {
	const parts = path.split("/");
	let current = root;
	for (const [index, part] of parts.entries()) {
		current = join(current, part);
		const info = await lstat(current).catch((error) => {
			if (error.code === "ENOENT") return null;
			throw error;
		});
		if (!info) return;
		if (index === parts.length - 1 || !info.isDirectory()) {
			throw Object.assign(new Error("还原路径已被占用"), { status: 409, code: "revert-path-conflict", files: [path] });
		}
	}
}

/** 写入前从磁盘重新计算，任何一个文件无法核对都不得先执行其他条目。 */
async function currentRevertRevisions(before, files) {
	return mapWithConcurrency(files, UNTRACKED_READ_CONCURRENCY, async (file) => {
		if (!file) return null;
		if (file.worktreeDeleted) await checkRestoreDestination(before.root, file.path);
		const state = file.unstaged ? await readWorktreeVersion(before.root, file) : {};
		return gitFileRevision(before, file, state.version);
	});
}

/** 采集工作区快照。轻量模式跳过行数和修改时间统计。 */
export async function collectGitSnapshot(subprocess, cwd, now = Date.now, options = {}) {
	const light = options.light === true;
	const place = await readGitLocation(subprocess, cwd);
	if (place === null) return { isRepo: false, at: now() };
	const { root, prefix } = place;
	const [{ branch, head, entries }, stagedRaw, unstagedRaw] = await Promise.all([
		readGitStatus(subprocess, cwd),
		light ? null : runGit(subprocess, cwd, ["diff", "--cached", "--numstat", "-z", "--no-relative"]),
		light ? null : runGit(subprocess, cwd, ["diff", "--numstat", "-z", "--no-relative"]),
	]);
	for (const result of [stagedRaw, unstagedRaw]) {
		if (result !== null && (result.exitCode !== 0 || result.truncated)) throw new Error(result.stderr || "Git status read failed");
	}
	const stagedByPath = mergeNumstat([parseNumstat(stagedRaw?.stdout)]);
	const unstagedByPath = mergeNumstat([parseNumstat(unstagedRaw?.stdout)]);
	const untracked = entries.filter((entry) => entry.status === "?");
	// v0.22.1：未跟踪文件的行数直接读文件统计（不再逐文件 spawn git）。
	// 文件数超过上限时整批不计数，避免超大量未跟踪目录把一次轮询拖慢。
	const countUntracked = !light && untracked.length > 0 && untracked.length <= UNTRACKED_COUNT_LIMIT;
	const versions = await mapWithConcurrency(entries, UNTRACKED_READ_CONCURRENCY, (entry) => (
		light ? { mtime: 0 } : readWorktreeVersion(root, entry, options.versions)
	));
	const files = [];
	for (const [index, entry] of entries.entries()) {
		if (entry.status === "?") {
			files.push({
				status: entry.status,
				path: entry.path,
				staged: entry.staged,
				unstaged: entry.unstaged,
				intentToAdd: false,
				added: countUntracked ? versions[index].lines ?? null : null,
				deleted: null,
				untrackedCounted: countUntracked,
			});
		} else {
			const stagedStats = stagedByPath.get(entry.path) ?? null;
			const unstagedStats = unstagedByPath.get(entry.path) ?? null;
			const counted = stagedStats !== null || unstagedStats !== null;
			files.push({
				status: entry.status,
				path: entry.path,
				staged: entry.staged,
				unstaged: entry.unstaged,
				// 预登记（git add -N）的新文件在 porcelain 中为 ` A`：不能按已跟踪文件 restore，需按未跟踪文件删除
				intentToAdd: isIntentToAdd(entry),
				// 保留旧客户端使用的合计；新版显示各组实际行数，未取到统计时为 null。
				added: counted ? (stagedStats?.added ?? 0) + (unstagedStats?.added ?? 0) : null,
				deleted: counted ? (stagedStats?.deleted ?? 0) + (unstagedStats?.deleted ?? 0) : null,
				stagedStats,
				unstagedStats,
				untrackedCounted: false,
			});
		}
	}
	const revisions = entries.map((entry, index) => gitFileRevision({ root, branch, head }, entry, versions[index].version));
	files.forEach((file, index) => {
		file.mtime = versions[index].mtime;
		if (file.unstaged) file.revertRevision = revisions[index];
	});
	const counts = {
		staged: files.filter((file) => file.staged === true).length,
		unstaged: files.filter((file) => file.unstaged === true).length,
	};
	// 可被 revert 撤销的未暂存条目数：已跟踪未暂存文件 + 未跟踪/预登记的新文件；暂存区文件不可 revert
	const revertable = files.filter((file) => file.unstaged === true && (file.status !== "?" || file.intentToAdd === true)).length;
	return {
		isRepo: true, branch, head, prefix, root, changedCount: entries.length, files, counts, revertable, at: now(),
		revertRevision: gitRevertRevision(revisions),
	};
}

/** v0.22.1：每个插件实例一份 git 快照缓存（按 cwd 缓存 + 单飞），随 ctx 回收，避免重载/测试之间串数据。 */
const gitSnapshotCaches = new WeakMap();

/** 取出（必要时创建）当前插件实例的快照缓存。 */
function gitSnapshotCacheOf(ctx) {
	let cache = gitSnapshotCaches.get(ctx);
	if (cache === undefined) {
		// v0.22.2：tokens 记录每个 cwd 最近一次采集的代次，用于丢弃迟到的旧采集结果。
		cache = { snapshots: new Map(), inflight: new Map(), tokens: new Map(), writes: new Map(), versions: new Map() };
		gitSnapshotCaches.set(ctx, cache);
	}
	return cache;
}

/** 普通读取共用缓存与在途请求。显式刷新从当前工作树重新采集。 */
async function readGitSnapshotCached(cache, subprocess, cwd, fresh = false) {
	if (fresh) {
		cache.snapshots.delete(cwd);
	} else {
		const entry = cache.snapshots.get(cwd);
		if (entry !== undefined && Date.now() - entry.at < GIT_SNAPSHOT_TTL_MS) {
			// Map 插入序当 LRU：命中后移到队尾，淘汰时从队首开始。
			cache.snapshots.delete(cwd);
			cache.snapshots.set(cwd, entry);
			return entry.snapshot;
		}
		const inflight = cache.inflight.get(cwd);
		if (inflight !== undefined) return inflight;
	}
	// 每次采集使用不同代次，写入或显式刷新后，迟到的结果不能回填缓存。
	const token = Symbol();
	cache.tokens.set(cwd, token);
	let pending;
	pending = collectGitSnapshot(subprocess, cwd, Date.now, { versions: fresh ? undefined : cache.versions }).then((snapshot) => {
		if (cache.tokens.get(cwd) !== token) return snapshot;
		cache.snapshots.delete(cwd);
		cache.snapshots.set(cwd, { at: Date.now(), snapshot });
		while (cache.snapshots.size > GIT_SNAPSHOT_CACHE_SIZE) {
			const oldest = cache.snapshots.keys().next().value;
			cache.snapshots.delete(oldest);
			cache.tokens.delete(oldest);
		}
		return snapshot;
	}).finally(() => {
		// 只清理自己这次的在途记录，避免覆盖写操作后新发起的请求。
		if (cache.inflight.get(cwd) === pending) cache.inflight.delete(cwd);
		if (cache.tokens.get(cwd) === token && !cache.snapshots.has(cwd)) cache.tokens.delete(cwd);
	});
	cache.inflight.set(cwd, pending);
	return pending;
}

/** 保留 Git 返回的文件名字面量，调用方用 -- 和 --literal-pathspecs 分隔。 */
function sanitizeGitPath(path) {
	if (typeof path !== "string") throw new Error("缺少合法的文件路径");
	if (path.trim() === "" || path.length > 4096 || path.includes("\0")) throw new Error("缺少合法的文件路径");
	if (path.startsWith("-")) throw new Error("非法的文件路径");
	return path;
}

/** 校验 git graph 分页偏移量：非负整数（数字或纯数字字符串），非法抛错。 */
function sanitizeGraphOffset(value) {
	if (typeof value === "number" && Number.isInteger(value) && value >= 0) return value;
	if (typeof value === "string" && /^\d+$/.test(value.trim())) {
		const parsed = Number(value.trim());
		if (Number.isSafeInteger(parsed)) return parsed;
	}
	throw new Error("非法的分页偏移量");
}

/** 从快照校验路径确实存在于当前变更列表（防对任意文件的写操作）。 */
function fileOfSnapshot(snapshot, path) {
	const file = snapshot.files.find((item) => item.path === path);
	if (file === undefined) throw Object.assign(new Error(`未找到变更文件「${path}」`), { status: 404 });
	return file;
}

/** v0.21.0：一次批量操作最多接受的文件数（文件树文件夹操作使用）。 */
const GIT_BATCH_MAX_PATHS = 2000;

/**
 * v0.21.0：解析 git 写操作的路径入参。
 * 兼容旧的单路径 `path`，也接受文件树文件夹操作传来的 `paths` 数组；
 * 数组逐项走 sanitizeGitPath、去重，并限制数量，避免超长命令与重复操作。
 * @returns {{ paths: string[], batch: boolean }}
 */
function sanitizeGitPaths(payload) {
	const raw = payload?.paths;
	if (raw === undefined) return { paths: [sanitizeGitPath(payload?.path)], batch: false };
	if (!Array.isArray(raw) || raw.length === 0) {
		throw Object.assign(new Error("缺少合法的文件列表"), { status: 400 });
	}
	if (raw.length > GIT_BATCH_MAX_PATHS) {
		throw Object.assign(new Error(`一次最多操作 ${GIT_BATCH_MAX_PATHS} 个文件`), { status: 400 });
	}
	const seen = new Set();
	const paths = [];
	for (const value of raw) {
		const path = sanitizeGitPath(value);
		if (seen.has(path)) continue;
		seen.add(path);
		paths.push(path);
	}
	if (paths.length === 0) throw Object.assign(new Error("缺少合法的文件列表"), { status: 400 });
	return { paths, batch: true };
}

const MAX_AI_DIFF_BYTES = 16 * 1024;
/** git graph 每页最多展示的提交数；-n 取 PAGE+1 条用于探测是否还有下一页。 */
const GRAPH_PAGE_SIZE = 80;

/**
 * 本地 git 提交规范（内置固定文本，不再读取用户的 AGENTS.md；与
 * Git&Github 提交规范.md 的「本地 git 仓库提交规范」一致）。
 * v0.28.1：默认提示词改为 Conventional Commits 规范，不再引用这段旧规范；
 * 这里继续作为 `{{spec}}` 的注入值，保证旧自定义提示词升级后的含义不变。
 */
export const LOCAL_COMMIT_SPEC = [
	"当用户需要将当前版本提交到本地 Git 仓库时，须按以下规则生成提交备注信息：",
	"- 备注格式为 [时间] 修改内容，例如 [260605] 修复了登录页面的样式问题",
	"  - 时间格式：取系统当前时间，固定格式为 YYMMDD（年份取后两位+月份+日期），例如 260101 表示 2026 年 1 月 1 日",
	"  - 修改内容：用简短的一句话总结该版本修改的所有内容",
	"- 若用户明确说明了备注信息，则直接使用用户指定的备注内容",
	"- 若该项目为开发项目，则提交信息必须加上「开发项目名称」和「开发项目版本号」，即 [YYMMDD] 开发项目名称 vx.x.x：修改内容",
	"  - 版本号取项目版本文件（如 package.json）里记录的**当前**版本号，原样沿用：不要递增、不要推断、不要改写。",
].join("\n");

/**
 * v0.28.1：「generate」默认提交信息提示词（HUD 设置的 Git 卡片中可编辑，保存后覆盖本模板）。
 * 按 Conventional Commits 规范生成：标题行为 type(scope): subject，标题不超过 50 字符，
 * 正文与页脚可选，正文每行不超过 72 字符。默认路径不再要求日期前缀或项目版本号，
 * 也不改写模型输出。占位符 {{spec}} / {{today}} / {{project}} 继续为旧自定义提示词注入。
 * 暂存区 diff 始终作为用户消息的一部分自动附加。
 */
export const DEFAULT_COMMIT_PROMPT = [
	"You are a git commit message generator embedded in DeepSeek Harness. You generate a message for a LOCAL git commit run on the user's machine.",
	"Follow the Conventional Commits specification EXACTLY.",
	"Commit message format:",
	"<type>(<scope>): <subject>\n\n<body>\n\n<footer>",
	"Rules:",
	"- The header is the first line. Use <type>(<scope>): <subject>, or <type>: <subject> when a scope is not helpful.",
	"- Use one of these common types: feat, fix, docs, style, refactor, test, chore, perf.",
	"- Keep the header at most 50 characters.",
	"- The body is optional. Put one blank line between the header and the body. Keep each body line at most 72 characters.",
	"- The footer is optional. Put one blank line between the body and the footer. Use the footer for issue links or breaking change notes.",
	"- Example headers: feat(auth): 添加 JWT 登录功能",
	"- Example headers: fix(api): 修复分页参数越界导致的 500 错误",
	"The prompt above and the staged changes are the only basis for the message. You do not read the session conversation, so never ask for it and never assume anything about it.",
	"Generate one Conventional Commits message for the staged changes. Describe only changes present in the staged diff.",
	"Write the message in Chinese unless the primary language of the changed files suggests otherwise.",
	"Reply with ONLY the commit message itself: the header, optional body and optional footer. No markdown fences, no prefixes, no commentary.",
].join("\n\n");

/** v0.20.0：模板支持的占位符（前端提示、测试与文档共用）；v0.21.2 起不再有 sessionContext。 */
export const COMMIT_PROMPT_PLACEHOLDERS = Object.freeze(["spec", "today", "project"]);

/**
 * v0.20.0：渲染提交信息提示词模板。
 * - template 为空/非字符串时退回 DEFAULT_COMMIT_PROMPT；
 * - 只替换已知占位符，未知的 {{xxx}} 原样保留（用户能看到自己写错的名字）；
 * - 统一换行、压缩连续空行（空占位符不会留下大段空白）。
 * @param template 用户模板或内置默认模板。
 * @param values 占位符取值（spec/today/project）。
 */
export function renderCommitPromptTemplate(template, values = {}) {
	const source = typeof template === "string" && template.trim() !== "" ? template : DEFAULT_COMMIT_PROMPT;
	const rendered = source.replace(/\{\{(\w+)\}\}/g, (match, key) => (
		Object.prototype.hasOwnProperty.call(values, key) ? String(values[key] ?? "") : match
	));
	return rendered.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** YYMMDD 格式化（固定 Date 输入，纯函数便于单测）。 */
export function formatStyledDate(date) {
	const pad = (n) => String(n).padStart(2, "0");
	return `${pad(date.getFullYear() % 100)}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

/**
 * 从目录向上逐级查找最近的 package.json，解析 {name, version}；找不到返回 null。
 */
async function packageMetaFromDir(dir) {
	for (;;) {
		const candidate = join(dir, "package.json");
		try {
			const text = await readFile(candidate, "utf8");
			const parsed = JSON.parse(text);
			if (parsed !== null && typeof parsed === "object" && typeof parsed.name === "string" && parsed.name.trim() !== "" && typeof parsed.version === "string" && parsed.version.trim() !== "") {
				return { name: parsed.name.trim(), version: parsed.version.trim() };
			}
		} catch { /* 该级没有可解析的 package.json */ }
		const parent = dirname(dir);
		if (parent === dir) break;
		dir = parent;
	}
	return null;
}

/**
 * 查找本次提交所属开发项目的 {name, version}：
 * 1) 会话工作区 cwd 向上逐级查找；
 * 2) cwd 无果时，依次用 extraDirs（暂存文件所在目录）向上查找
 *    —— 覆盖 monorepo 根目录无 package.json、子包内提交的场景。
 * 全部未命中返回 null。
 */
export async function findPackageMeta(cwd, extraDirs = []) {
	const hit = await packageMetaFromDir(cwd);
	if (hit !== null) return hit;
	for (const dir of extraDirs) {
		if (typeof dir !== "string" || dir === "") continue;
		const found = await packageMetaFromDir(dir);
		if (found !== null) return found;
	}
	return null;
}

/**
 * v0.21.1：旧默认模板使用的「项目与版本」规则文本（`{{project}}`）。
 * v0.28.1：默认提示词改为 Conventional Commits 后不再调用此函数；保留导出以兼容旧调用。
 * @param pkg {name, version} 或 null（工作区没有可解析的 package.json）。
 * @returns 注入 `{{project}}` 的文本。
 */
export function defaultProjectInstruction(pkg) {
	if (pkg === null) {
		return "(No package.json with name/version was found in the workspace; generate the message in the plain format [YYMMDD] 修改内容 and do not add a version number.)";
	}
	return `The project name is ${pkg.name} and its CURRENT version is ${pkg.version}. This is a development project, so the message MUST include the project name and the version in the exact form [YYMMDD] ${pkg.name} v${pkg.version}：修改内容 (full-width Chinese colon). Use the CURRENT version ${pkg.version} exactly as recorded in the version file: do NOT increment it, do NOT invent another version, and never output a higher or lower version.`;
}

/**
 * v0.21.1：自定义提示词使用的「项目与版本」注入文本（`{{project}}`）——**只提供事实**。
 * 旧实现无论是否自定义都注入「版本号必须严格大于当前版本」等强制语句，
 * 于是用户在提示词里改写版本规则（例如「沿用版本文件里的版本号，不要递增」）会被这段注入盖掉，
 * 表现为「自定义提示词不生效」。这里只给项目名与版本文件里的当前版本号，
 * 是否写、怎么写完全由用户的提示词决定。
 * @param pkg {name, version} 或 null。
 * @returns 注入 `{{project}}` 的事实文本。
 */
export function commitPromptProjectFacts(pkg) {
	if (pkg === null) {
		return "Project facts for reference: no package.json with a name and version was found in this workspace. The prompt above alone decides the message format.";
	}
	return `Project facts for reference: the project name is ${pkg.name}, and the version currently recorded in its version file is ${pkg.version}. The prompt above alone decides whether and how the name and the version appear in the message.`;
}

/**
 * v0.21.1：自定义提示词的优先级声明（追加在 system 末尾）。
 * 提示词是唯一规则来源；提示词内部出现冲突时，以**靠后**的说明为准——
 * 这样用户在默认提示词末尾追加或改写规则都能真正生效。
 */
export const COMMIT_PROMPT_PRECEDENCE = "Prompt precedence: this prompt is the only source of the rules. If two statements in this prompt conflict with each other, the statement that appears LATER in the prompt wins.";


/**
 * v0.21.1：把消息里的版本号校正为项目**当前**版本号（不再要求递增）。
 * v0.28.1：默认提交信息改为 Conventional Commits 后不再调用此函数；保留导出以兼容旧调用。
 * - 消息里已有 vX.Y.Z → 直接替换为 v<current>（只替换第一处，与旧逻辑一致）；
 * - 消息里没有版本号但已知项目名 → 在 [YYMMDD] 前缀后补「项目名 v<current>：」；
 * - 无 package.json 或版本号不可用时原样返回（不做任何猜测）。
 * @param message 模型生成的提交信息。
 * @param pkg {name, version} 或 null。
 * @returns 校正后的提交信息。
 */
export function pinVersionInMessage(message, pkg) {
	const text = typeof message === "string" ? message : "";
	if (text === "") return text;
	if (pkg === null || typeof pkg.version !== "string" || pkg.version.trim() === "") return text;
	const target = pkg.version.trim();
	const versionPattern = /\bv(\d+)\.(\d+)\.(\d+)\b/;
	if (versionPattern.test(text)) return text.replace(versionPattern, `v${target}`);
	if (typeof pkg.name === "string" && pkg.name !== "") {
		return text.replace(/^(\[\d{6}\]\s*)/, `$1${pkg.name} v${target}：`);
	}
	return text;
}

/** 请求取消时通知模型停止并丢弃不完整正文；生成等待时间不设上限。 */
async function readCommitStream(llm, options, signal) {
	const controller = new AbortController();
	const cancel = () => controller.abort(Object.assign(new Error("提交信息生成已取消"), { status: 499 }));
	if (signal?.aborted) cancel();
	controller.signal.throwIfAborted();
	signal?.addEventListener("abort", cancel, { once: true });
	try {
		return await new Promise((resolve, reject) => {
			controller.signal.addEventListener("abort", () => reject(controller.signal.reason), { once: true });
			const consume = async () => {
				const parts = [];
				for await (const chunk of llm.stream({ ...options, signal: controller.signal })) {
					if (controller.signal.aborted) return;
					if (chunk.type === "text-delta") parts.push(chunk.text);
					if (chunk.type !== "finish") continue;
					const reason = chunk.reason;
					if (reason.kind === "aborted" || reason.kind === "error") {
						reject(new Error(`模型生成失败：${reason.failure?.message ?? (reason.kind === "error" ? "provider error" : "请求已中止")}`));
					} else {
						resolve(parts);
					}
					// 先交付结果，再由 for-await 调用迭代器的 return 清理资源。
					return;
				}
				resolve(parts);
			};
			void consume().catch(reject);
		});
	} finally {
		signal?.removeEventListener("abort", cancel);
	}
}

/** 用 HUD 设置保存的模型与思考等级生成提交信息（llm.stream 拼接 text-delta）。
 * 默认使用 DeepSeek 官方 Flash 与 low；由用户在 HUD 设置的 Git 卡片中选择，sessionId 只作为路由元数据，不读取会话内容。
 * v0.28.1：默认提示词按 Conventional Commits 规范生成，保留多行标题/正文/页脚，不再补日期前缀或校正版本号；
 * 自定义提示词仍按原样使用，不修改用户保存的提示词。
 * v0.21.2：只依据提示词模板与暂存区变更生成，不再读取当前会话上下文。返回 {message}，失败抛错。 */
export async function generateCommitMessage(ctx, subprocess, cwd, sessionId, promptTemplate, signal, selection) {
	// v0.20.0：非空的自定义提示词完全接管生成指令（默认模板只在没有自定义时使用）。
	const customPrompt = typeof promptTemplate === "string" && promptTemplate.trim() !== "";
	const llm = ctx.get("llm");
	if (llm === undefined) throw Object.assign(new Error("模型服务不可用"), { status: 503 });
	const diffRaw = await runGit(subprocess, cwd, ["diff", "--staged"]);
	if (diffRaw.exitCode !== 0) throw Object.assign(new Error(diffRaw.stderr.trim() || "读取暂存区差异失败"), { status: 400 });
	const diffText = diffRaw.stdout;
	if (diffText.trim() === "") throw Object.assign(new Error("暂存区没有可提交的变更"), { status: 400 });
	const body = diffText.length > MAX_AI_DIFF_BYTES ? diffText.slice(0, MAX_AI_DIFF_BYTES) : diffText;
	const today = formatStyledDate(new Date());
	// 项目元信息：cwd 优先；monorepo 根无 package.json 时，按暂存文件所在目录定位所属包
	const nameOnly = await runGit(subprocess, cwd, ["diff", "--staged", "--name-only"]);
	const extraDirs = nameOnly.exitCode === 0
		? nameOnly.stdout.split("\n").map((line) => line.trim()).filter((line) => line !== "").map((line) => dirname(join(cwd, line)))
		: [];
	const pkg = await findPackageMeta(cwd, extraDirs);
	// v0.20.0：system 提示词由「可编辑模板 + 宿主注入的动态值」渲染；插件设置里保存的
	// 自定义提示词会作为模板传进来，diff / 日期 / 项目信息仍由这里注入，不影响生成链路。
	// v0.21.1：占位符只注入「事实」，不得往 system 里塞版本号/日期格式等内置规范，
	// 否则用户在自己的提示词里改写这些规则会被注入文本盖掉（表现为「自定义提示词不生效」）。
	// v0.21.2：生成不再读取当前会话上下文——会话事件与最近对话轮次都不参与，
	// 输入只有「提示词模板」与暂存区的文件变更（项目名与版本来自 package.json）。
	const rendered = renderCommitPromptTemplate(customPrompt ? promptTemplate : DEFAULT_COMMIT_PROMPT, {
		spec: LOCAL_COMMIT_SPEC,
		today,
		// v0.28.1：默认提示词不再要求项目名与版本号；统一只注入项目事实，避免旧强制规则混入。
		project: commitPromptProjectFacts(pkg),
		// v0.21.2：占位符仍保留并注入空串，兼容旧自定义提示词里残留的 {{sessionContext}}。
		sessionContext: "",
	});
	const aiSelection = normalizeCommitAiSettings(selection);
	// 自定义提示词：声明它是唯一规则来源，并规定「内部冲突时后写的优先」，让末尾追加的规则真正生效。
	// 默认模板不加这段。
	const system = customPrompt ? `${rendered}\n\n${COMMIT_PROMPT_PRECEDENCE}` : rendered;
	// v0.20.0：生成指令全部放在 system（可被自定义提示词替换），用户消息只携带暂存区 diff，
	// 避免写死的默认指令与自定义提示词冲突。
	const prompt = ["Staged changes (git diff --staged):", body].join("\n");
	// finish 是 DSH 的终止事件。流清理可能晚于正文完成，不能让它阻塞 HTTP 响应。
	const attempt = async () => {
		const messages = [{ role: "user", content: [{ type: "text", text: prompt }] }];
		const parts = await readCommitStream(llm, {
			// v0.28.1：使用设置中保存的模型与思考等级；未配置时回落默认官方 Flash / low。
			provider: aiSelection.provider,
			model: aiSelection.model,
			...(aiSelection.reasoningEffort === "" ? {} : { reasoningEffort: aiSelection.reasoningEffort }),
			// 带上当前会话 id：只作为路由元数据（成本与审计归属，适配器可能映射为请求头），
			// 不读取会话内容——v0.21.2 起提交信息不再依赖会话上下文。
			sessionId,
			system,
			messages,
			// maxTokens 需足够大：思考重型路由对提交任务会先输出数千 token 思考，
			// 预算不足时思考被截断 → 正文为空 →「模型返回了空提交信息」。8192 为输出上限（非消耗），模型写完即停。
			maxTokens: 8192,
			temperature: 0.3,
		}, signal);
		let text = parts.join("").trim();
		// 清理常见围栏/引号包装，避免把正文或页脚误当成围栏内容。
		text = text.replace(/^```[a-z]*\n?/i, "").replace(/```$/m, "").trim();
		if (text.startsWith('"') && text.endsWith('"') && text.length >= 2) text = text.slice(1, -1).trim();
		if (text === "") throw Object.assign(new Error("模型返回了空提交信息"), { status: 502 });
		if (customPrompt) {
			// 自定义提示词的旧行为保持不变：输出单行化，避免覆盖用户的格式要求。
			text = text.replace(/\s*\n\s*/g, " ").trim();
		} else {
			// v0.28.1：默认路径保留标题/正文/页脚的多行结构，只清理行尾空白与过多空行。
			text = text.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
		}
		return text;
	};
	const message = await attempt();
	return { message };
}

/** 读取客户端上报的工作区路径提示（仅用于会话不在 live 表时的兜底）。 */
function cwdHintOf(payload) {
	const value = payload?.cwd;
	return typeof value === "string" && value.length > 0 && value.length <= 4096 ? value : "";
}

/** 新建页没有同目录的会话时只允许显式指定工作区，不能冒用其它会话。 */
function gitSessionIdOf(payload) {
	if (payload?.sessionId === "" && typeof payload.workspaceId === "string" && payload.workspaceId.length > 0) return "";
	return sanitizeSessionId(payload?.sessionId);
}

function gitTargetChanged() {
	return Object.assign(new Error("工作区目录已变化，请刷新后重试"), { status: 409, code: "git-target-changed" });
}

/** 写入前核对本次操作所见的目录，排队期间变更也必须停止。 */
async function gitWriteDirectory(ctx, payload, sessionId) {
	const hint = cwdHintOf(payload);
	const directory = await canonicalGitPath(await resolveGitCwd(ctx, ctx.get("sessions"), sessionId, hint, payload.workspaceId));
	if (payload.cwd != null && payload.cwd !== "") {
		if (!isAbsolute(hint) || relative(await canonicalGitPath(hint), directory) !== "") throw gitTargetChanged();
	}
	return directory;
}

/** 同一工作树的写请求串行执行，队列中的请求轮到自己时再读实时状态。 */
async function queueGitWrite(cache, root, run) {
	const previous = cache.writes.get(root);
	const pending = (previous ?? Promise.resolve()).then(run);
	const settled = pending.then(() => {}, () => {});
	cache.writes.set(root, settled);
	try {
		return await pending;
	} finally {
		if (cache.writes.get(root) === settled) cache.writes.delete(root);
	}
}

/** 丢弃该工作树的旧快照，写前已发出的轮询也不能重新填入缓存。 */
function invalidateGitSnapshots(cache, root) {
	for (const cwd of new Set([...cache.snapshots.keys(), ...cache.inflight.keys()])) {
		const subdir = relative(root, cwd);
		const inside = subdir !== ".." && !subdir.startsWith(`..${sep}`) && !isAbsolute(subdir);
		if (!inside && cache.snapshots.get(cwd)?.snapshot?.root !== root) continue;
		cache.snapshots.delete(cwd);
		cache.inflight.delete(cwd);
		cache.tokens.delete(cwd);
	}
}

async function gitWriteResponse(cache, subprocess, cwd, payload, extra) {
	// 新客户端先确认写入并单独刷新列表，旧客户端仍接收完整快照。
	if (payload.deferSnapshot === true) return { refreshRequired: true, ...extra };
	return { ...await readGitSnapshotCached(cache, subprocess, cwd), ...extra };
}

async function withGitWrite(ctx, payload, run, options = {}) {
	const sessionId = gitSessionIdOf(payload);
	if (sessionId === null) throw new Error("缺少合法的会话 id");
	const subprocess = ctx.get("subprocess");
	if (subprocess === undefined) throw Object.assign(new Error("命令执行服务不可用"), { status: 503 });
	const cwd = await gitWriteDirectory(ctx, payload, sessionId);
	const before = await readGitLocation(subprocess, cwd);
	if (before === null) throw Object.assign(new Error("当前工作区不是 git 仓库"), { status: 400 });
	const { root } = before;
	const cache = gitSnapshotCacheOf(ctx);
	return queueGitWrite(cache, root, async () => {
		if (await gitWriteDirectory(ctx, payload, sessionId) !== cwd) throw gitTargetChanged();
		const actionCwd = options.fromRoot === true ? root : cwd;
		const { branch, head, entries } = await readGitStatus(subprocess, actionCwd, options.paths, options.untracked);
		const files = entries.map((entry) => ({ ...entry, intentToAdd: isIntentToAdd(entry) }));
		let extra;
		try {
			extra = await run(subprocess, actionCwd, { ...before, branch, head, files });
		} finally {
			// 批量操作、钩子或回滚可能部分生效，即使返回错误也让下一次读取重新校准。
			invalidateGitSnapshots(cache, root);
		}
		return gitWriteResponse(cache, subprocess, cwd, payload, extra);
	});
}

/** 大批量暂存与取消暂存使用一次索引写入，重命名的两个路径也会一起处理。 */
async function writeGitIndexPaths(subprocess, cwd, args, paths, fallbackError) {
	const run = async (pathspec) => {
		const result = await runGitWrite(subprocess, cwd, ["--literal-pathspecs", ...args, ...pathspec]);
		if (result.exitCode !== 0) throw Object.assign(new Error(result.stderr.trim() || fallbackError), { status: 400 });
	};
	if (batchGitPaths(paths).length < 2) {
		await run(["--", ...paths]);
		return;
	}
	const directory = await mkdtemp(join(tmpdir(), "dsh-hud-git-"));
	try {
		const path = join(directory, "paths");
		await writeFile(path, `${paths.join("\0")}\0`, { flag: "wx", mode: 0o600 });
		await run([`--pathspec-from-file=${path}`, "--pathspec-file-nul"]);
	} finally {
		await rm(directory, { recursive: true, force: true }).catch(() => {});
	}
}

/** 重命名在索引中占两个路径，复制只需要取消暂存目标。 */
function stagedGitPaths(files) {
	return [...new Set(files.flatMap((file) => (
		file.status === "R" && file.oldPath ? [file.oldPath, file.path] : [file.path]
	)))];
}

/** 删除类撤销的兜底校验：返回这些路径中仍出现在 git status 里的条目（避免静默失败却提示成功）。 */
async function remainingGitPaths(subprocess, cwd, paths) {
	const left = [];
	for (const batch of batchGitPaths(paths)) {
		const result = await runGit(subprocess, cwd, ["--literal-pathspecs", "status", "--porcelain=v1", "-z", "-uall", "--", ...batch]);
		if (result.exitCode !== 0 || result.truncated) throw Object.assign(new Error(result.stderr.trim() || "校验撤销结果失败"), { status: 400 });
		// 已暂存的删除在撤销同名未跟踪文件后仍应保留，仅检查工作区列。
		for (const entry of parsePorcelainZ(result.stdout)) if (entry.unstaged) left.push(entry.path);
	}
	return [...new Set(left)];
}

/**
 * 撤销一组「未暂存」条目（单文件与全部共用）：
 * - intent-to-add：先 reset 取消预登记（否则 restore 会把工作区文件清空），再按未跟踪删除；
 * - 未跟踪文件：git clean -f；
 * - 未跟踪目录（嵌套仓库/子模块）：git clean -fd（git 通常会拒绝删除嵌套仓库），随后校验；
 * - 已跟踪文件：git restore 还原工作区内容。
 * 返回 { skipped: [{path, reason}] }，调用方据此给出明确错误/警告，而不是静默成功。
 */
async function revertEntries(subprocess, cwd, files) {
	const intentToAdd = files.filter(file => file.intentToAdd === true).map(file => file.path);
	const dirs = files.filter(isDirectoryEntry).map(file => file.path);
	const untracked = files.filter(file => file.status === "?" && !isDirectoryEntry(file)).map(file => file.path);
	const tracked = files.filter(file => file.intentToAdd !== true && file.status !== "?").map(file => file.path);
	const failed = new Map();
	const run = async (args, paths) => {
		const succeeded = [];
		for (const batch of batchGitPaths(paths)) {
			try {
				const result = await runGitWrite(subprocess, cwd, ["--literal-pathspecs", ...args, "--", ...batch]);
				if (result.exitCode !== 0) throw new Error(result.stderr.trim() || "Git 命令失败");
				succeeded.push(...batch);
			} catch (error) {
				for (const path of batch) failed.set(path, error?.message || "撤销失败");
			}
		}
		return succeeded;
	};
	await run(["restore"], tracked);
	// 已跟踪文件无法恢复时保留尚未删除的新建文件。
	if (failed.size === 0) {
		const reset = await run(["reset", "-q"], intentToAdd);
		const cleaned = await run(["clean", "-f"], [...reset, ...untracked]);
		const cleanedDirs = await run(["clean", "-fd"], dirs);
		const candidates = [...cleaned, ...cleanedDirs];
		try {
			for (const path of await remainingGitPaths(subprocess, cwd, candidates)) {
				failed.set(path, path.endsWith("/") ? "nested-repository" : "delete-failed");
			}
		} catch (error) {
			for (const path of candidates) failed.set(path, error?.message || "校验撤销结果失败");
		}
	} else {
		for (const path of [...intentToAdd, ...untracked, ...dirs]) failed.set(path, "restore-failed");
	}
	return { skipped: Array.from(failed, ([path, reason]) => ({ path, reason })) };
}

/** Git 续作状态检测：暂停的 merge/rebase/cherry-pick/revert 不允许再启动 reset。 */
async function gitRefExists(subprocess, cwd, ref) {
	return (await runGit(subprocess, cwd, ["rev-parse", "-q", "--verify", ref])).exitCode === 0;
}

async function gitOperationInProgress(subprocess, cwd) {
	// v0.22.1：四条 ref 探测互相独立，并行发起，减少打开 reset 菜单的等待。
	const refs = await Promise.all(["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "REBASE_HEAD"].map((ref) => (
		gitRefExists(subprocess, cwd, ref)
	)));
	if (refs.some(Boolean)) return true;
	// 交互式 rebase 在停在 edit/exec 步骤时不一定有 REBASE_HEAD；检查其状态文件兜底。
	for (const relativePath of ["rebase-merge/head-name", "rebase-apply/head-name"]) {
		const result = await runGit(subprocess, cwd, ["rev-parse", "--git-path", relativePath]);
		if (result.exitCode !== 0) continue;
		const path = result.stdout.trim();
		if (path === "") continue;
		try {
			await readFile(isAbsolute(path) ? path : join(cwd, path), "utf8");
			return true;
		} catch { /* 状态文件不存在 */ }
	}
	return false;
}

/** hard 会覆盖挡住检出的未跟踪文件。这里有意不用 --exclude-standard，连被忽略的文件也要保护。 */
async function checkHardResetPaths(subprocess, root, commit) {
	const list = async (args) => {
		const result = await runGit(subprocess, root, args, GIT_WRITE_TIMEOUT_MS, 32 * 1024 * 1024);
		if (result.exitCode !== 0 || result.truncated || (result.stdout && !result.stdout.endsWith("\0"))) {
			throw Object.assign(new Error("无法完整检查未跟踪文件，已停止重置"), { status: 409, code: "reset-check-failed" });
		}
		return result.stdout.split("\0").filter(Boolean);
	};
	const [targets, others] = await Promise.all([
		list(["ls-tree", "--full-tree", "-r", "--name-only", "-z", commit]),
		list(["ls-files", "--others", "-z"]),
	]);
	// 默认不区分大小写的卷上，同名异大小写或 Unicode 组合形式也可能指向同一文件。
	const key = (path) => process.platform === "win32" || process.platform === "darwin"
		? path.normalize("NFC").toLowerCase() : path;
	const files = new Set();
	const dirs = new Set();
	for (const target of targets) {
		const name = key(target);
		files.add(name);
		for (let i = name.indexOf("/"); i >= 0; i = name.indexOf("/", i + 1)) dirs.add(name.slice(0, i));
	}
	const conflicts = [];
	for (const path of others) {
		const name = key(path.replace(/\/$/, ""));
		// 同名、文件阻挡目标目录、目标文件替换现有目录，三种情况都可能丢数据。
		let blocked = dirs.has(name) || files.has(name);
		for (let i = name.indexOf("/"); !blocked && i >= 0; i = name.indexOf("/", i + 1)) {
			blocked = files.has(name.slice(0, i));
		}
		if (blocked) conflicts.push(path);
		if (conflicts.length === 3) break;
	}
	if (conflicts.length) {
		throw Object.assign(new Error("请先移走会被覆盖的未跟踪文件"), {
			status: 409, code: "reset-untracked-conflict", files: conflicts,
		});
	}
}

/** 分支名和 HEAD 必须来自同一次实时读取，两个分支可以同时指向同一提交。 */
function resetRevisionOf(root, branch, head, commit) {
	return createHash("sha256").update(JSON.stringify([root, branch, head, commit])).digest("hex");
}

/** 统一校验 reset 目标，前端置灰与执行前复检共用同一规则。 */
async function resetEligibility(subprocess, cwd, commit, { branch, head }) {
	if (branch === null) return { allowed: false, code: "detached-head" };
	if (await gitOperationInProgress(subprocess, cwd)) return { allowed: false, code: "operation-in-progress" };
	if (!head) throw Object.assign(new Error("读取当前提交失败"), { status: 400 });
	if (head === commit) return { allowed: false, code: "current-head" };
	const ancestor = await runGit(subprocess, cwd, ["merge-base", "--is-ancestor", commit, "HEAD"]);
	if (ancestor.exitCode === 0) return { allowed: true, code: null };
	if (ancestor.exitCode === 1) return { allowed: false, code: "not-current-ancestor" };
	throw Object.assign(new Error(ancestor.stderr.trim() || "校验提交历史失败"), { status: 400 });
}

function resetEligibilityError(code) {
	const messages = {
		"detached-head": "当前未检出本地分支，无法重置分支",
		"operation-in-progress": "请先完成或中止当前 Git 操作",
		"current-head": "当前版本无需回退",
		"not-current-ancestor": "仅可重置到当前分支历史中的提交",
		"reset-snapshot-changed": "仓库或提交已变化，请重新打开提交历史并确认",
	};
	return Object.assign(new Error(messages[code] ?? "当前提交无法重置"), { code, status: 409 });
}

/** v0.29.0：cherry-pick / revert 前的提交校验：提交必须存在且不是合并提交。 */
async function inspectGitCommitForOperation(subprocess, cwd, commit) {
	const result = await runGit(subprocess, cwd, ["rev-list", "--parents", "-n", "1", commit]);
	if (result.exitCode !== 0) throw Object.assign(new Error("未找到所选提交"), { status: 404, code: "commit-missing" });
	if (result.stdout.trim().split(/\s+/).length > 2) throw Object.assign(new Error("暂不支持对合并提交执行此操作"), { status: 400, code: "merge-commit" });
}

/** v0.29.0：cherry-pick / revert 失败后的清理：冲突或空改动时回滚，返回 { empty: true } 或抛出结构化错误。 */
async function handleGitCommitOperationFailure(subprocess, cwd, kind, result) {
	const label = kind === "cherry-pick" ? "cherry pick" : "git revert";
	const inProgress = await gitRefExists(subprocess, cwd, kind === "cherry-pick" ? "CHERRY_PICK_HEAD" : "REVERT_HEAD");
	const output = `${result.stdout}\n${result.stderr}`;
	let files = [];
	if (inProgress) {
		try {
			const unmerged = await runGit(subprocess, cwd, ["diff", "--name-only", "--diff-filter=U", "-z"]);
			files = unmerged.stdout.split("\0").filter(Boolean);
		} catch { /* diff 失败时用输出兜底 */ }
		if (files.length === 0) files = parseMergeConflictFiles(output);
		const abort = await runGitWrite(subprocess, cwd, [kind, "--abort"]);
		if (abort.exitCode !== 0) {
			throw Object.assign(new Error(`${label} 失败，自动回滚失败，请检查仓库状态：${abort.stderr.trim() || abort.stdout.trim()}`), { code: `${kind}-abort-failed`, files, status: 409 });
		}
	}
	if (files.length > 0) {
		throw Object.assign(new Error(`${label} 冲突已自动回滚：${files.join("、")}`), { code: kind === "cherry-pick" ? "cherry-pick-conflict" : "revert-conflict", files, status: 409 });
	}
	if (/previous cherry-pick is now empty|nothing (?:added )?to commit|nothing to commit/i.test(output)) return { empty: true };
	const local = parseMergeLocalChanges(result.stderr);
	if (local !== null) {
		throw Object.assign(new Error(`本地修改将被覆盖：${local.files.join("、")}`), { ...local, status: 409 });
	}
	throw Object.assign(new Error(result.stderr.trim() || result.stdout.trim() || `${label} 失败`), { status: 400 });
}

/**
 * v0.17.0：从 Session 事件与服务摘要中解析官方 review 坐标。
 *
 * 官方「第 N 轮改动」review tab 的地址是
 * `dsh-resource://changes-review/session/<sessionId>/<seq>/<turn>`，
 * `params.index` 选中摘要里的文件。`workspace/changes` 事件只带轮号，
 * 摘要由 `workspaceChanges.summary(sessionId, seq)` 提供。这里从日志末尾
 * 向前逐轮查找，取「最新一轮包含该路径」的摘要——文件可能在上几轮就改过，
 * 只认最新一轮会让点击落到 better-sidebar 回退或直接失败。
 * @param events Session 事件数组（来自 snapshotEvents）。
 * @param summaryFor 按事件序号读取摘要的回调。
 * @param sessionId 当前会话 id。
 * @param path HUD git 快照里的文件路径（通常相对仓库根）。
 * @returns 找到时返回 address/index/seq/turn；否则 null。
 */
export function resolveChangesReview(events, summaryFor, sessionId, path, prefix = "") {
	if (!Array.isArray(events) || typeof summaryFor !== "function" || typeof path !== "string" || !path.startsWith(prefix)) return null;
	const workspacePath = path.slice(prefix.length);
	if (workspacePath === "" || workspacePath.split("/").includes("..")) return null;
	for (let i = events.length - 1; i >= 0; i -= 1) {
		const event = events[i];
		if (event === null || typeof event !== "object" || event.type !== "workspace/changes" || !Number.isSafeInteger(event.seq)) continue;
		let summary;
		try { summary = summaryFor(event.seq); } catch { continue; }
		if (summary === undefined || summary === null || !Array.isArray(summary.files)) continue;
		const index = summary.files.findIndex(file => file?.path === workspacePath);
		if (index < 0) continue;
		const turn = Number.isSafeInteger(summary.turn) ? summary.turn : Number(event.data?.turn);
		if (!Number.isSafeInteger(turn) || turn < 1) continue;
		return {
			address: `dsh-resource://changes-review/session/${encodeURIComponent(sessionId)}/${event.seq}/${turn}`,
			index,
			seq: event.seq,
			turn,
		};
	}
	return null;
}

/**
 * 「产物」模块的展示规则。
 *
 * 汇总本会话**所有轮次**里 `write`/`edit` 写出的路径与 `present` 声明的交付路径，
 * 只保留工作区内的相对路径与指定扩展名（文档、表格、演示、图片、视频、压缩包、txt），
 * 按最后改动轮次倒序，最多展示 {@link OUTPUT_LIMIT} 个。
 * 展开口径与官方「第 N 轮改动」一致：一路摘要只在本 Host 进程内有效（重启后为空），
 * 也不含 shell 命令产生的改动；v0.21.2 起不再扫描工作区，改为读取 durable 的
 * `tool/call` 事件补齐重启后的列表，同时避免把其它会话与用户自己的编辑算成本会话产物。
 */
/** v0.22.0：默认监控格式迁到 settings.js，这里保留导出名（默认值别名，供测试与旧调用方）。 */
export const OUTPUT_EXTENSIONS = DEFAULT_OUTPUT_EXTENSIONS;

/**
 * 「产物」模块最多展示的文件数的**兜底值**。
 * v0.22.0 起实际上限来自「产物」模块设置（5–20、默认 10），此常量仅供默认参数与测试使用。
 */
export const OUTPUT_LIMIT = OUTPUT_COUNT_DEFAULT;

/** 单次请求最多 stat 的文件数：长会话下避免每 5 秒全量 IO。 */
const OUTPUT_STAT_LIMIT = 64;

/**
 * v0.21.3：「产物」最多扫描的子会话（子代理）数量。
 * 子代理很多时只取目录顺序里的前若干个，避免每 5 秒把整棵子会话树的日志都读一遍。
 */
const OUTPUT_SUBAGENT_LIMIT = 8;

const FILE_ADDRESS_PREFIX = "dsh-resource://file/";

/** 与 DSH `sessionFileAddress` 一致的分段编码：`%3A` 还原为 `:`，便于盘符字面可读。 */
function encodeAddressSegment(segment) {
	return encodeURIComponent(String(segment)).replace(/%3A/gi, ":");
}

/** 逐段编码一条 `/` 分隔路径（反斜杠先归一为 `/`，去掉前导 `./`）。 */
function encodeAddressPath(path) {
	const normalized = String(path).replace(/\\/g, "/").replace(/^(?:\.\/)+/, "");
	return normalized.split("/").map(encodeAddressSegment).join("/");
}

/**
 * 构造官方右侧栏可打开的文件地址：`dsh-resource://file/session/<id>/<相对路径>`。
 * 与 `@deepseek-ai/dsh-util-workspace-path` 的 `sessionFileAddress` 逐段编码规则一致，
 * 因此同一文件不会因为编码差异被右侧栏当成两个 tab。
 */
export function sessionFileAddress(sessionId, path) {
	return `${FILE_ADDRESS_PREFIX}session/${encodeAddressSegment(sessionId)}/${encodeAddressPath(path)}`;
}

/**
 * 判断一个摘要路径是否值得进「产物」：必须是工作区内相对路径，且扩展名在白名单内。
 * 排除绝对路径、Windows 盘符路径、含 `..` 的上级路径、以及没有扩展名的文件。
 */
export function isOutputCandidatePath(path, extensions = OUTPUT_EXTENSIONS) {
	if (typeof path !== "string" || path === "") return false;
	const normalized = path.replace(/\\/g, "/");
	if (normalized.startsWith("/")) return false;
	if (/^[A-Za-z]:/.test(normalized)) return false;
	const segments = normalized.split("/");
	if (segments.some((segment) => segment === "..")) return false;
	const dot = normalized.lastIndexOf(".");
	if (dot <= normalized.lastIndexOf("/")) return false;
	// v0.22.0：白名单可由「产物」模块设置覆盖；v0.23.0：显式空数组 = 不监控任何格式
	// （手动添加的文件不经过本函数，仅在设置传入非法值时退回默认）。
	const allow = Array.isArray(extensions) ? extensions : OUTPUT_EXTENSIONS;
	return allow.length > 0 && allow.includes(normalized.slice(dot + 1).toLowerCase());
}

/** 把相对路径拆成「文件名 + 目录」，供模块行内展示（目录不含结尾斜杠）。 */
function splitOutputPath(path) {
	const cut = path.lastIndexOf("/");
	if (cut < 0) return { name: path, dir: "" };
	return { name: path.slice(cut + 1), dir: path.slice(0, cut) };
}

/** v0.21.2：产物证据只认会写文件的工具，其它工具（bash/read/grep…）的路径不入列。 */
const OUTPUT_TOOL_NAMES = Object.freeze(["write", "edit"]);

/**
 * v0.25.4：DSH 新版默认提供的多文件补丁工具。
 * 它的路径不在 file_path 里，而是写在 `input` 的补丁文本中（见 applyPatchPaths）。
 */
const OUTPUT_PATCH_TOOL_NAME = "apply_patch";

/**
 * v0.21.5：官方 `present` 工具声明的交付文件同样计入产物。
 *
 * `present` 只声明交付、不写文件，但它的参数里是结构化的 `files[].path`，
 * 与 `write`/`edit` 一样能归因到具体会话，因此并入同一套归一与白名单。
 */
const PRESENT_TOOL_NAME = "present";

/**
 * v0.21.7：gpt_imagegen MCP 生成图片的路径同样计入产物。
 *
 * 该 MCP 的调用分两步：`generate_image`/`edit_image` 只返回 taskId；
 * 轮询用的 `get_image_task` 在任务完成时才把图片的绝对路径写进结果文本的
 * `## result` JSON 块（`filePath` 或 `filePaths`）。因此产物扫描需要
 * 读取 `tool/result` 事件，并用 `callId` 关联出工具名。
 */
const IMAGEGEN_TOOL_PREFIX = "mcp__gpt_imagegen__";

/** gpt_imagegen 完成文本中 `## result` JSON 代码块的定位正则。 */
const IMAGEGEN_RESULT_BLOCK = /## result\s*```json\s*([\s\S]*?)```/;

/** v0.25.4：把文本内容（纯字符串或内容块数组）拼成纯文本；tool/result 与 PTC 派发共用。 */
function contentText(content) {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.filter((block) => block?.type === "text" && typeof block.text === "string")
		.map((block) => block.text)
		.join("\n");
}

/** 从 `tool/result` 的 message.content 里抽出全部文本（块数组或纯字符串）。 */
function toolResultText(message) {
	return contentText(message?.content);
}

/**
 * 从 gpt_imagegen 完成文本里取出图片的原始绝对路径列表。
 *
 * 只解析 `## result` 代码块，兼容 `filePath`（单图）与 `filePaths`（多图）；
 * 运行中或失败的轮询文本没有该块，自然返回空数组。
 * @param text `tool/result` 文本。
 * @returns 去空后的路径数组（可能为空）。
 */
function imagegenResultPaths(text) {
	const match = IMAGEGEN_RESULT_BLOCK.exec(text);
	if (match === null) return [];
	let result;
	try { result = JSON.parse(match[1]); } catch { return []; }
	if (result === null || typeof result !== "object") return [];
	const paths = [];
	if (typeof result.filePath === "string" && result.filePath.trim() !== "") paths.push(result.filePath);
	if (Array.isArray(result.filePaths)) {
		for (const path of result.filePaths) {
			if (typeof path === "string" && path.trim() !== "") paths.push(path);
		}
	}
	return paths;
}

/**
 * 从 `present` 的工具参数里取出交付路径。
 *
 * 兼容两种写法：官方 schema 的 `files: [{ path, description }]`，
 * 以及直接给字符串的 `files: ["…"]`；其它字段与空值一律忽略。
 * @param args `present` 的参数对象。
 * @returns 去空后的原始路径数组（可能为空）。
 */
function presentedPathsOf(args) {
	const files = Array.isArray(args?.files) ? args.files : [];
	const paths = [];
	for (const file of files) {
		const path = typeof file === "string" ? file : file?.path;
		if (typeof path === "string" && path.trim() !== "") paths.push(path);
	}
	return paths;
}

/**
 * v0.25.4：从 `apply_patch` 的补丁文本里取出应计入产物的目标路径。
 *
 * 参数形状是 `{ input: "*** Begin Patch..." }`；新增、更新与移动（`*** Move to:`）
 * 的目标文件会写入或保留，计入产物；删除的目标文件不属于产物。只认补丁头标记，
 * 更新 hunk 内以空格开头的上下文行即使内容恰好形似文件头也不会被误认；
 * 遇到 `*** End Patch` 即停止，不读取其后的内容。
 * @param input `apply_patch` 的补丁文本。
 * @returns 原始路径数组（可能为空，尚未做工作区归一与白名单过滤）。
 */
function applyPatchPaths(input) {
	if (typeof input !== "string" || input === "") return [];
	const paths = [];
	let mode = "none"; // none | add | update | delete
	let updateHasHunks = false;
	for (const rawLine of input.split(/\r?\n/)) {
		if (mode === "update") {
			const line = rawLine.replace(/\s+$/u, "");
			if (line === "@@" || line.startsWith("@@ ")) {
				updateHasHunks = true;
				continue;
			}
			if (line === "*** End of File") continue;
			if (!updateHasHunks && line.startsWith("*** Move to: ")) {
				paths.push(line.slice("*** Move to: ".length));
				continue;
			}
			if (!line.startsWith("*** ")) continue; // 更新 hunk 内容：忽略
			if (line === "*** End Patch") break;
			if (!(line.startsWith("*** Add File: ") || line.startsWith("*** Update File: ") || line.startsWith("*** Delete File: "))) continue;
			// 新文件的补丁头出现在 hunk 之后：退出 update 模式，交给下面的通用识别。
			mode = "none";
			updateHasHunks = false;
		}
		const header = rawLine.trim();
		if (header === "*** End Patch") break;
		if (header === "*** Begin Patch") {
			mode = "none";
			continue;
		}
		if (header.startsWith("*** Add File: ")) {
			paths.push(header.slice("*** Add File: ".length));
			mode = "add";
			continue;
		}
		if (header.startsWith("*** Update File: ")) {
			paths.push(header.slice("*** Update File: ".length));
			mode = "update";
			updateHasHunks = false;
			continue;
		}
		if (header.startsWith("*** Delete File: ")) {
			mode = "delete";
			continue;
		}
		if (header.startsWith("*** Move to: ")) {
			paths.push(header.slice("*** Move to: ".length));
		}
	}
	return paths.filter((path) => path !== "");
}

/** v0.25.4：工具参数在 tool/call 里是 JSON 字符串，在 PTC 派发里已是对象。 */
function toolArgumentsOf(raw) {
	if (raw !== null && typeof raw === "object") return raw;
	if (typeof raw !== "string" || raw === "") return null;
	try {
		const parsed = JSON.parse(raw);
		return parsed !== null && typeof parsed === "object" ? parsed : null;
	} catch {
		return null;
	}
}

/** v0.25.4：从一次工具调用的名称与参数里取出产物原始路径（write/edit/present/apply_patch）。 */
function toolOutputPathsOf(name, args) {
	if (args === null || typeof args !== "object") return [];
	if (name === PRESENT_TOOL_NAME) return presentedPathsOf(args);
	if (name === OUTPUT_PATCH_TOOL_NAME) return applyPatchPaths(args.input);
	if (OUTPUT_TOOL_NAMES.includes(name)) return [args.file_path];
	return [];
}

/**
 * 把工具参数里的路径归一到工作区相对路径。
 *
 * 相对路径原样保留（去掉前导 `./`、反斜杠归一为 `/`）；绝对路径按 cwd 求相对值，
 * 落在工作区之外（`..` 开头）时返回 `null`，由调用方丢弃。
 * @param value 工具参数里的原始路径。
 * @param cwd 会话的工作区绝对路径（可能为空字符串）。
 * @returns 归一后的工作区相对路径，无法归一为 `null`。
 */
function outputPathFromToolArgument(value, cwd) {
	if (typeof value !== "string") return null;
	const raw = value.trim();
	if (raw === "") return null;
	if (!isAbsolute(raw)) return raw.replace(/\\/g, "/").replace(/^(?:\.\/)+/, "");
	if (typeof cwd !== "string" || cwd === "") return null;
	const path = relative(cwd, raw).split(sep).join("/");
	if (path === "" || path === ".." || path.startsWith("../")) return null;
	return path;
}

/**
 * v0.21.3：把一个来源会话内的相对路径换算到主会话工作区。
 *
 * 子代理通常与主会话共用工作区（`sourceCwd === targetCwd`），此时原样返回；
 * 运行在 worktree 等其它目录的子代理，绝对路径落在主工作区之外时返回 `null`，
 * 由调用方丢弃——产物模块按主会话相对路径打开文件，工作区外的路径打不开。
 * @param path 来源会话内的相对路径。
 * @param sourceCwd 来源会话的工作区绝对路径（可为空）。
 * @param targetCwd 主会话的工作区绝对路径（可为空）。
 * @returns 主工作区内的相对路径，或 `null`。
 */
function relocateOutputPath(path, sourceCwd, targetCwd) {
	if (typeof path !== "string" || path === "") return null;
	if (typeof sourceCwd !== "string" || sourceCwd === "" || sourceCwd === targetCwd) return path;
	if (typeof targetCwd !== "string" || targetCwd === "") return null;
	let mapped;
	try { mapped = relative(targetCwd, resolvePath(sourceCwd, path)).split(sep).join("/"); } catch { return null; }
	if (mapped === "" || mapped === ".." || mapped.startsWith("../")) return null;
	return mapped;
}

/**
 * v0.21.3：把 `collectOutputs` 的入参整理成「来源列表」。
 *
 * 第一项永远是主会话（`source: "session"`），其余是子会话（`source: "subagent"`），
 * 每一项自带事件与工作区；缺字段按空处理，坏数据不会让整次收集失败。
 * @param input `collectOutputs` 的入参。
 * @param primaryCwd 主会话工作区绝对路径。
 * @returns 归一后的来源数组（至少一项）。
 */
function outputSourcesOf(input, primaryCwd) {
	const normalize = (raw, events, source) => ({
		cwd: typeof raw?.cwd === "string" && raw.cwd !== "" ? raw.cwd : primaryCwd,
		events: Array.isArray(events) ? events : [],
		source,
	});
	const sources = [normalize({ cwd: primaryCwd }, input?.events, "session")];
	const extras = Array.isArray(input?.sources) ? input.sources : [];
	for (const extra of extras) {
		if (extra === null || typeof extra !== "object") continue;
		sources.push(normalize(extra, extra.events, "subagent"));
	}
	return sources;
}

/**
 * v0.21.3：扫描一个来源的事件，把候选写进 `byPath`。
 *
 * 证据是 `write`/`edit` 的 `file_path` 与 `present` 的 `files[].path`。
 * 从最新事件向旧遍历：同一路径只保留**最后**一次改动（序号最晚），
 * 因而不需要先收集全部再回头去重；先扫描的来源（主会话）优先，
 * 同一文件被主会话与子会话都写过时保留主会话那条记录。
 * @param source 归一后的来源（事件 / 摘要回调 / 工作区 / 归属）。
 * @param primaryCwd 主会话工作区绝对路径。
 * @param byPath 路径 → 候选记录的累加表。
 * @param extensions v0.22.0：扩展名白名单（来自「产物」模块设置）。
 */
function collectSourceCandidates(source, primaryCwd, byPath, extensions) {
	const list = source.events;
	// v0.21.7：先建 callId → 工具名映射，供 tool/result 关联 gpt_imagegen 的完成文本。
	const callNames = new Map();
	// v0.25.4：PTC 派发事件没有 turn 字段，从外层 run_code 的 tool/call 取所在轮次。
	const callTurns = new Map();
	for (const event of list) {
		if (event?.type === "tool/call" && typeof event.data?.callId === "string") {
			callNames.set(event.data.callId, event.data.name);
			if (Number.isSafeInteger(event.data?.turn)) callTurns.set(event.data.callId, event.data.turn);
		}
	}
	const addPaths = (rawPaths, turn, seq, time) => {
		for (const rawPath of rawPaths) {
			const mapped = outputPathFromToolArgument(rawPath, source.cwd);
			const path = mapped === null ? null : relocateOutputPath(mapped, source.cwd, primaryCwd);
			if (path === null || byPath.has(path) || !isOutputCandidatePath(path, extensions)) continue;
			byPath.set(path, {
				path,
				display: path,
				turn,
				seq,
				time,
				source: source.source,
			});
		}
	};
	for (let index = list.length - 1; index >= 0; index -= 1) {
		const event = list[index];
		if (event === null || typeof event !== "object") continue;
		const seq = Number.isSafeInteger(event.seq) ? event.seq : 0;
		const time = Number.isSafeInteger(event.time) ? event.time : 0;
		// v0.25.4：官方交付记录只记成功的 present（含 PTC 嵌套调用），比解析工具参数更可靠。
		if (event.type === "deliverables/presented") {
			const data = event.data;
			if (data === null || typeof data !== "object" || !Array.isArray(data.files)) continue;
			addPaths(presentedPathsOf({ files: data.files }), Number.isSafeInteger(data.turn) ? data.turn : 0, seq, time);
			continue;
		}
		// v0.25.4：PTC 程序内的嵌套调用记录在 tool/ptc-dispatch（不是 tool/call）；
		// 参数已是对象，isError=true 表示调用失败，不纳入产物证据。
		if (event.type === "tool/ptc-dispatch") {
			const data = event.data;
			if (data === null || typeof data !== "object" || data.isError === true) continue;
			const name = typeof data.name === "string" ? data.name : "";
			if (name === "") continue;
			const turn = Number.isSafeInteger(data.turn)
				? data.turn
				: (callTurns.get(data.rootCallId) ?? callTurns.get(data.parentCallId) ?? 0);
			if (name.startsWith(IMAGEGEN_TOOL_PREFIX)) {
				addPaths(imagegenResultPaths(contentText(data.content)), turn, seq, time);
				continue;
			}
			addPaths(toolOutputPathsOf(name, toolArgumentsOf(data.arguments)), turn, seq, time);
			continue;
		}
		// v0.21.7：tool/result 走 gpt_imagegen 完成文本解析，与 tool/call 分支互不影响。
		if (event.type === "tool/result") {
			const message = event.data?.message;
			if (message === null || typeof message !== "object") continue;
			const name = callNames.get(message.source?.callId);
			if (typeof name !== "string" || !name.startsWith(IMAGEGEN_TOOL_PREFIX)) continue;
			addPaths(imagegenResultPaths(toolResultText(message)), Number.isSafeInteger(event.data?.turn) ? event.data.turn : 0, seq, time);
			continue;
		}
		if (event.type !== "tool/call") continue;
		const data = event.data;
		if (data === null || typeof data !== "object") continue;
		const name = typeof data.name === "string" ? data.name : "";
		if (name !== PRESENT_TOOL_NAME && name !== OUTPUT_PATCH_TOOL_NAME && !OUTPUT_TOOL_NAMES.includes(name)) continue;
		const args = toolArgumentsOf(data.arguments);
		if (args === null) continue;
		// write/edit 取 file_path；present 取 files[] 里的每个 path；apply_patch 解析补丁头；其余规则完全一致。
		addPaths(toolOutputPathsOf(name, args), Number.isSafeInteger(data.turn) ? data.turn : 0, seq, time);
	}
}

/**
 * v0.23.0：把「手动添加产物」入参收敛为 `[{ path, addedAt }]`。
 * 兼容两种客户端形状：数组 `[{ path, addedAt }]` 与对象表 `{ path: addedAt }`
 * （浏览器 localStorage 按会话存的是「路径→时间戳」表，客户端可直接透传）。
 * 只接受工作区内相对路径（反斜杠归一、拒绝对路径/盘符/`..`/控制字符/超长），
 * 按首次出现去重、最多 {@link OUTPUT_MANUAL_MAX} 条；坏项丢弃而不是整包拒绝，
 * 避免一条脏 localStorage 记录让整个产物模块不可用。
 * @param raw 客户端传入的 manual 数组或记录表。
 * @returns 归一后的手动条目数组（可能为空）。
 */
function normalizeManualOutputEntries(raw) {
	const entries = Array.isArray(raw)
		? raw
		: (raw !== null && typeof raw === "object" ? Object.entries(raw).map(([path, addedAt]) => ({ path, addedAt })) : []);
	const out = [];
	const seen = new Set();
	for (const item of entries) {
		if (out.length >= OUTPUT_MANUAL_MAX) break;
		if (item === null || typeof item !== "object") continue;
		const path = posixRelativeOutputPath(item.path);
		if (path === null || seen.has(path)) continue;
		seen.add(path);
		const addedAt = Number.isFinite(item.addedAt) ? Math.trunc(item.addedAt) : Date.now();
		out.push({ path, addedAt });
	}
	return out;
}

/**
 * v0.23.0：收敛「本会话已删除（隐藏）」的产物记录 `{ path: hiddenAt }`。
 * 与手动条目同样做路径白名单，最多 {@link OUTPUT_HIDDEN_MAX} 条；坏项丢弃。
 * @param raw 客户端传入的 hidden 对象。
 * @returns 归一后的隐藏表（可能为空对象）。
 */
function normalizeOutputHidden(raw) {
	if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return {};
	const out = {};
	let count = 0;
	for (const [key, value] of Object.entries(raw)) {
		if (count >= OUTPUT_HIDDEN_MAX) break;
		if (!Number.isFinite(value)) continue;
		const path = posixRelativeOutputPath(key);
		if (path === null || Object.hasOwn(out, path)) continue;
		out[path] = Math.trunc(value);
		count += 1;
	}
	return out;
}

/** v0.23.0：把任意路径规整为「工作区内相对路径」；非法时返回 null。 */
function posixRelativeOutputPath(raw) {
	if (typeof raw !== "string") return null;
	const normalized = raw.trim().replace(/\\/g, "/").replace(/^(?:\.\/)+/u, "");
	if (normalized === "" || normalized.length > 4096) return null;
	if (normalized.startsWith("/") || /^[A-Za-z]:/u.test(normalized)) return null;
	if (/[\u0000-\u001f\u007f]/u.test(normalized)) return null;
	if (normalized.split("/").some((segment) => segment === "..")) return null;
	return normalized;
}

/**
 * v0.23.0：校验并解析「手动添加」的一个路径。
 *
 * 相对路径以会话工作区为根、绝对路径也允许（必须落在工作区内）。
 * 先用 realpath 解析符号链接，再按「解析后的真实路径」做工作区围栏，
 * 因此指向工作区外的符号链接同样会被拒绝。目录、不存在的路径分别报错，
 * 由前端按 code 展示行内提示。
 * @param root 会话工作区的真实路径（已 realpath）。
 * @param rawPath 用户输入 / Git 菜单传入的路径。
 * @returns `{ path, absolutePath, name, dir, mtime }`（path 为 posix 相对路径）。
 */
async function resolveWorkspaceOutputPath(root, rawPath) {
	const normalized = typeof rawPath === "string" ? rawPath.trim().replace(/^["']|["']$/gu, "") : "";
	if (normalized === "" || normalized.length > 4096 || /[\u0000-\u001f\u007f]/u.test(normalized)) {
		throw Object.assign(new Error("路径格式不正确"), { status: 400, code: "invalid" });
	}
	const candidate = isAbsolute(normalized) ? normalized : resolvePath(root, normalized);
	let resolved;
	try {
		resolved = await realpath(candidate);
	} catch {
		throw Object.assign(new Error("工作区内找不到该文件"), { status: 404, code: "missing" });
	}
	if (resolved !== root && !resolved.startsWith(`${root}${sep}`)) {
		throw Object.assign(new Error("只能添加工作区内的文件"), { status: 403, code: "outside" });
	}
	let info;
	try {
		info = await stat(resolved);
	} catch {
		throw Object.assign(new Error("工作区内找不到该文件"), { status: 404, code: "missing" });
	}
	if (!info.isFile()) {
		throw Object.assign(new Error("该路径是文件夹，仅支持添加文件"), { status: 400, code: "directory" });
	}
	const relativePath = relative(root, resolved).split(sep).join("/");
	if (relativePath === "" || relativePath === ".." || relativePath.startsWith("../")) {
		throw Object.assign(new Error("只能添加工作区内的文件"), { status: 403, code: "outside" });
	}
	return {
		path: relativePath,
		absolutePath: resolved,
		mtime: Number.isFinite(info.mtimeMs) ? Math.trunc(info.mtimeMs) : 0,
		...splitOutputPath(relativePath),
	};
}

/**
 * 汇总一个会话（及其子会话）的「产物」列表（纯函数，便于单测）。
 *
 * 证据来源只有 durable 的 `tool/call`：`write`/`edit` 的 `file_path`，
 * 以及 v0.21.5 起的 `present` 交付路径 `files[].path`。
 * v0.21.7 起补充 `tool/result`：gpt_imagegen MCP 生成图片的路径只出现在
 * `get_image_task` 完成文本的 `## result` JSON 块里，经 callId 关联工具名后解析。
 * 重启 DSH 后仍能重建列表，且能归因到具体会话。v0.21.4 起不再读取
 * `workspace/changes` 每轮摘要——它是整仓工作树的轮初/轮末 diff，
 * 同一时间窗内其它会话（或用户自己）改过的文件也会被算进来。
 * v0.21.3 起可通过 `sources` 追加子会话来源，路径必须落在主工作区内。
 * v0.23.0：支持「手动添加」条目（manual）与「本会话已删除」隐藏表（hidden）；
 * 排序统一按 sortTime = max(证据时间/添加时间, 文件 mtime) 倒序——任何工具改过的
 * 文件都会上浮，刚手动添加的条目置顶；隐藏表只抑制旧证据，新证据（time > hiddenAt）
 * 会让自动条目重现，并在 `revived` 中回传路径。
 * 随后做存在性检查，凑满 `statLimit` 次检查即停止。
 * @param input.sessionId 会话 id（用于拼右侧栏地址，子会话产物同样用主会话 id）。
 * @param input.events 主会话事件数组（升序，末尾是最新）。
 * @param input.cwd 主会话工作区绝对路径，用于把工具参数里的绝对路径归一到相对路径。
 * @param input.sources v0.21.3：子会话来源 `[{ events, cwd? }]`，按顺序追加。
 * @param input.exists 判断路径当前是否仍是文件（异步，按相对路径传入）。
 * @param input.manual v0.23.0：手动条目 `[{ path, addedAt }]`（已归一的相对路径）。
 * @param input.hidden v0.23.0：隐藏表 `{ path: hiddenAt }`。
 * @param input.mtime v0.23.0：可选 mtime 读取函数 `(relativePath) => Promise<number>`，用于排序。
 * @param input.lookup v0.23.0：可选合并查询 `(relativePath) => Promise<{present, mtime}>`，
 *   提供时优先于 exists/mtime（Host 侧一次 stat 同时拿存在性与 mtime）。
 * @param input.limit 最多返回的文件数，默认 {@link OUTPUT_LIMIT}。
 * @param input.statLimit 最多做多少次存在性检查，默认 64。
 * @returns `{ total, files, truncated, stats, revived, missing }`；
 *   total 为过滤隐藏后的去重候选数；revived 为因新证据而重现的路径；
 *   missing 为已不存在的手动条目（调用方据此清理本地记录）。
 */
export async function collectOutputs(input) {
	const sessionId = input?.sessionId;
	const exists = typeof input?.exists === "function" ? input.exists : async () => true;
	const mtimeOf = typeof input?.mtime === "function" ? input.mtime : null;
	const lookup = typeof input?.lookup === "function" ? input.lookup : null;
	const limit = Number.isSafeInteger(input?.limit) && input.limit > 0 ? input.limit : OUTPUT_LIMIT;
	const statLimit = Number.isSafeInteger(input?.statLimit) && input.statLimit > 0 ? input.statLimit : OUTPUT_STAT_LIMIT;
	const cwd = typeof input?.cwd === "string" ? input.cwd : "";
	// v0.22.0：扩展名白名单可来自「产物」模块设置；未提供时沿用默认白名单。
	const extensions = Array.isArray(input?.extensions) ? input.extensions : OUTPUT_EXTENSIONS;
	// v0.23.0：手动条目（已由调用方归一）与隐藏表（本会话删除记录）。
	const manualEntries = Array.isArray(input?.manual) ? input.manual : [];
	const hidden = input?.hidden !== null && typeof input?.hidden === "object" && !Array.isArray(input.hidden)
		? input.hidden
		: {};

	// 工作区扫描与每轮摘要都已移除：前者按 mtime 收录整个工作区，后者是整仓
	// 轮初/轮末 diff，二者都会把其它会话与用户自己的编辑算成本会话产物。
	// 现在只认能归因到本会话或子会话的 durable write/edit 事件。
	const byPath = new Map();
	for (const source of outputSourcesOf(input, cwd)) collectSourceCandidates(source, cwd, byPath, extensions);

	// v0.23.0：隐藏表过滤——旧证据被抑制，新证据（time > hiddenAt）让条目重现。
	const revived = [];
	for (const [path, item] of [...byPath]) {
		const hiddenAt = hidden[path];
		if (!Number.isFinite(hiddenAt)) continue;
		if (item.time > hiddenAt) revived.push(path);
		else byPath.delete(path);
	}

	// v0.23.0：手动条目并入——不受监控格式白名单限制；显式添加视为取消隐藏。
	// 同一路径既有自动证据又手动添加时合并为一条（保留自动证据时间、记为 manual）。
	for (const entry of manualEntries) {
		const current = byPath.get(entry.path);
		if (current === undefined) {
			byPath.set(entry.path, {
				path: entry.path,
				display: entry.path,
				turn: 0,
				seq: 0,
				time: entry.addedAt,
				source: "manual",
				manual: true,
				addedAt: entry.addedAt,
			});
		} else {
			current.manual = true;
			current.addedAt = entry.addedAt;
		}
	}

	const ordered = [...byPath.values()].sort((left, right) => {
		// v0.21.3：先按事件时间倒序（子会话与主会话的时间戳共用一个时钟，可比）；
		// 时间缺失（旧夹具 / 老事件）时回退到「轮次 + 序号」口径。
		if (right.time !== left.time) return right.time - left.time;
		if (right.turn !== left.turn) return right.turn - left.turn;
		if (right.seq !== left.seq) return right.seq - left.seq;
		return left.path < right.path ? -1 : left.path > right.path ? 1 : 0;
	});

	const files = [];
	const missing = [];
	let stats = 0;
	for (const item of ordered) {
		if (stats >= statLimit) break;
		stats += 1;
		let present = false;
		let mtime = 0;
		if (lookup !== null) {
			try {
				const found = await lookup(item.path);
				present = found?.present === true;
				mtime = Number.isFinite(found?.mtime) ? found.mtime : 0;
			} catch { present = false; }
		} else {
			try { present = await exists(item.path); } catch { present = false; }
			if (present && mtimeOf !== null) {
				try {
					const value = await mtimeOf(item.path);
					mtime = Number.isFinite(value) ? value : 0;
				} catch { mtime = 0; }
			}
		}
		if (!present) {
			// v0.23.0：手动添加的文件被外部删除时回传路径，前端据此清理本地记录。
			if (item.manual === true) missing.push(item.path);
			continue;
		}
		// v0.23.0：统一排序时间——任何工具改过的文件（mtime）都会上浮。
		const sortTime = Math.max(item.time ?? 0, mtime, item.manual === true ? item.addedAt ?? 0 : 0);
		files.push({ ...item, mtime, sortTime, ...splitOutputPath(item.path), address: sessionFileAddress(sessionId, item.path) });
	}
	// v0.23.0：按 sortTime 倒序后截断；sortTime 相同（旧夹具没有 mtime/时间戳）时
	// 回退到轮次 + 序号，最后按路径稳定排序，保持与 v0.21.x 一致的确定性。
	files.sort((left, right) => right.sortTime - left.sortTime
		|| right.turn - left.turn
		|| right.seq - left.seq
		|| (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
	return { total: ordered.length, files: files.slice(0, limit), truncated: files.length > limit, stats, revived, missing };
}

/**
 * v0.21.3：只保留会话自身的事件，去掉 fork 子会话继承来的前缀。
 *
 * fork 子代理的日志以父会话已完成的轮次开头，那段是父会话的产物，不能算到子会话头上
 * （父会话本来就会自己上报）；跳过后既避免重复归因，也少扫一半事件。
 * @param events 完整事件数组（升序）。
 * @param inheritedEventCount 继承前缀长度（无效值按 0 处理）。
 * @returns 子会话自有的事件数组。
 */
function ownSessionEvents(events, inheritedEventCount) {
	if (!Array.isArray(events)) return [];
	const cut = Number.isSafeInteger(inheritedEventCount) && inheritedEventCount > 0 ? inheritedEventCount : 0;
	if (cut === 0) return events;
	return cut >= events.length ? [] : events.slice(cut);
}

// caller 只关闭宿主的自动投递。fork 仍会继承主动汇报指令，因此同时隐藏消息工具并拦截已解析的调用。
const HANDOFF_MESSAGE_TOOLS = Object.freeze(["send_message", "session_send_message"]);
// 交接任务只允许新建一个符合选定后缀命名规范的文件。沿用 DSH 的文件工具和权限校验。
function handoffWriteError(exec, date, cwd, suffix) {
	if (!["write", "edit", "apply_patch"].includes(exec.name)) return;
	const hint = "Create a new file with write or a single Add File patch at docs/handoff/" + date + "-<topic>-" + suffix + ".md. Use the actual topic without brackets. If taken, append -2 or -3 to the topic.";
	let path = exec.arguments?.file_path;
	if (exec.name === "edit") return hint;
	if (exec.name === "apply_patch") {
		const input = exec.arguments?.input;
		if (typeof input !== "string" || /^\*\*\* (?:Update File|Delete File|Move to):/mu.test(input)) return hint;
		const paths = applyPatchPaths(input);
		if (paths.length !== 1) return hint;
		path = paths[0];
	}
	if (typeof path !== "string" || path !== path.trim()) return hint;
	const target = outputPathFromToolArgument(path, cwd);
	const suffixPattern = suffix.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
	const match = new RegExp("^docs/handoff/(\\d{6})-([^<>:\"/\\\\|?*【】\\p{Cc}]+)-" + suffixPattern + "\\.md$", "u").exec(target ?? "");
	if (!match || match[1] !== date || !match[2].trim() || match[2] !== match[2].trim()
		|| /^(?:交接主题|主题|topic|交接主题，根据实际交接内容撰写)$/iu.test(match[2])) return hint;
}

function configureHandoffChild(ctx, child, date, suffix) {
	const tools = child.ctx?.get?.("tools");
	// v0.27.11：交接子代理可能运行在工作树中，写文件校验跟随会话当前目录。
	const cwd = sessionWorkingDirectoryOf(ctx, child.session) ?? child.session?.header?.cwd;
	const unguard = tools?.guard?.(exec => {
		if (HANDOFF_MESSAGE_TOOLS.includes(exec.name)) return "Silent handoff: do not send messages. Finish locally without retrying.";
		return handoffWriteError(exec, date, cwd, suffix);
	});
	let restore;
	let stopWriteIntent;
	try {
		restore = tools?.restrict?.({ deny: HANDOFF_MESSAGE_TOOLS });
		// 即使已读过同名文件，也要求 DSH 在最终落盘时排他创建，避免并发交接互相覆盖。
		stopWriteIntent = ctx.on?.("fs/write-intent", async (_target, actor, next) => {
			const intent = await next();
			return actor?.agent === child ? { kind: "createIfAbsent" } : intent;
		}, { prepend: true });
	} catch (error) {
		restore?.();
		unguard?.();
		throw error;
	}
	return () => { stopWriteIntent?.(); restore?.(); unguard?.(); };
}

async function startNamedHandoff(subagents, spec) {
	const session = spec.parent.session;
	let events = [];
	try { events = ownSessionEvents(session?.snapshotEvents?.(), session?.inheritedEventCount); } catch { /* 由官方名称预留兜底 */ }
	let ordinal = 1;
	for (const event of events) {
		if (event?.type !== "subagent/catalog") continue;
		const match = /^handoff-docs-create-([1-9]\d*)$/u.exec(event.data?.name ?? "");
		const used = Number(match?.[1]);
		if (Number.isSafeInteger(used) && used < Number.MAX_SAFE_INTEGER) ordinal = Math.max(ordinal, used + 1);
	}
	// 官方子代理服务会先预留名称。并发创建相撞时，改用下一序号。
	for (let attempt = 0; ; attempt += 1, ordinal += 1) {
		const name = `handoff-docs-create-${ordinal}`;
		try {
			return await subagents.startActivation({ ...spec, name, request: { ...spec.request, name } });
		} catch (error) {
			if (error?.code !== "DUPLICATE_AGENT_NAME" || attempt >= 31) throw error;
		}
	}
}

/**
 * v0.21.3：读取一个子会话的事件与工作区，供「产物」汇总使用。
 *
 * 优先用内存里的 Session（正在运行或刚结束的子代理），否则通过 `sessionQuery`
 * 冷读持久化日志（DSH 重启后依然能重建）；读不到时返回 `null`。
 * 冷读的 observation 是租约，必须在 finally 里立即释放，避免把整份日志留在内存。
 * @param ctx 宿主上下文。
 * @param sessionId 子会话 id。
 * @param fallbackCwd 子会话没有工作区记录时沿用的主会话工作区。
 * @returns `{ cwd, events }` 或 `null`。
 */
async function readSubagentSessionOutput(ctx, sessionId, fallbackCwd) {
	const sessions = ctx.get("sessions");
	let live;
	try { live = sessions?.get?.(sessionId); } catch { live = undefined; }
	if (live !== undefined && live !== null && typeof live.snapshotEvents === "function") {
		let events = [];
		try { events = live.snapshotEvents(); } catch { events = []; }
		const cwd = typeof live.header?.cwd === "string" && live.header.cwd !== "" ? live.header.cwd : fallbackCwd;
		return { cwd, events: ownSessionEvents(events, live.inheritedEventCount) };
	}
	const query = ctx.get("sessionQuery");
	if (query === undefined || query === null || typeof query.observeSession !== "function") return null;
	let observation;
	try { observation = await query.observeSession(sessionId, { projectionMode: "none" }); } catch { return null; }
	try {
		const cwd = typeof observation?.header?.cwd === "string" && observation.header.cwd !== ""
			? observation.header.cwd
			: fallbackCwd;
		const events = ownSessionEvents(observation?.events, observation?.inheritedEventCount);
		return { cwd, events };
	} finally {
		try { observation?.[Symbol.dispose]?.(); } catch { /* 释放失败不影响已读到的数据 */ }
	}
}

/**
 * v0.21.3：收集子会话（子代理）的产物来源。
 *
 * 子会话 id 有两个来源，取并集：
 *   1. 会话日志里的 durable `subagent/catalog` 事件（`data.childId`）——不依赖子代理服务；
 *   2. `subagents.listDescendants` 给出的整棵子会话树（可含深层子代理）。
 * 服务缺失或报错时仍能靠第 1 条拿到直接子代理，不会整块退化成空。
 * 这里只传事件——子会话的 `workspace/changes` 摘要按「存活会话」缓存，
 * 已结束的子会话读不到，durable 的 `write`/`edit` 事件才是可靠证据。
 * @param ctx 宿主上下文。
 * @param sessionId 会话 id（主会话或 fork 来源会话）。
 * @param cwd 主会话工作区绝对路径（子会话缺工作区时沿用它）。
 * @param events 该会话的事件数组（用于读日志里的子代理目录）。
 * @returns `[{ sessionId, cwd, events }]`（可能为空）。
 */
async function subagentOutputSources(ctx, sessionId, cwd, events = []) {
	const ids = new Set();
	for (const event of Array.isArray(events) ? events : []) {
		if (event === null || typeof event !== "object" || event.type !== "subagent/catalog") continue;
		const id = event.data?.childId;
		if (typeof id === "string" && id !== "" && id !== sessionId) ids.add(id);
	}
	const subagents = ctx.get("subagents");
	if (subagents !== undefined && subagents !== null && typeof subagents.listDescendants === "function") {
		try {
			const entries = await subagents.listDescendants(sessionId);
			if (Array.isArray(entries)) {
				for (const entry of entries) {
					if (entry === null || typeof entry !== "object" || entry.kind !== "child") continue;
					if (typeof entry.id !== "string" || entry.id === "") continue;
					ids.add(entry.id);
				}
			}
		} catch { /* 目录服务不可用时退回日志里的 subagent/catalog 事件 */ }
	}
	const sources = [];
	for (const id of ids) {
		if (sources.length >= OUTPUT_SUBAGENT_LIMIT) break;
		const read = await readSubagentSessionOutput(ctx, id, cwd);
		if (read !== null) sources.push({ sessionId: id, ...read });
	}
	return sources;
}

// —— v0.23.2：子代理状态（失败标签）——
/** 子代理状态标签的判定值：执行中 / 失败 / 已完成。 */
export const SUBAGENT_STATUS = Object.freeze(["running", "failed", "done"]);

/** 子代理目录事件记录创建时间，部分宿主的递归列表会省略该字段。 */
function subagentCreationTimes(events) {
	const times = new Map();
	for (const event of events) {
		if (event?.type !== "subagent/catalog") continue;
		const { childId, childCreatedAt } = event.data ?? {};
		if (typeof childId === "string" && Number.isFinite(childCreatedAt)) times.set(childId, childCreatedAt);
	}
	return times;
}

/**
 * 从父会话事件里收集「子代理已结算」的结束原因。
 *
 * DSH 在子代理交付结果后向父会话写入 durable `subagent-settled` 消息
 * （`data.senderSessionId` / `data.stopReason`）；它不依赖子代理日志是否仍在，
 * 是历史会话里判断子代理成败的首选证据。事件缺失时返回空表。
 * @param events 父会话事件数组（升序，可含 fork 继承前缀）。
 * @returns Map<childSessionId, stopReason>。
 */
export function subagentSettlementReasons(events) {
	const reasons = new Map();
	for (const event of Array.isArray(events) ? events : []) {
		if (event === null || typeof event !== "object") continue;
		// DSH 把结算通知写成 durable 的用户消息：type 为 "user/message"，
		// 消息来源 source.kind === "subagent-settled"（见 dsh-subagent/src/continuation-messages.ts）。
		// 同时兼容极少数直接把结算当独立事件投递的实现。
		// 结算通知可能先落成收件箱插入（agent/inbox/spliced 的 inserted 消息），
		// 再在下一轮成为 user/message；两处都扫，历史会话里哪种形态都能读到。
		const candidates = event.type === "user/message"
			? [event.data]
			: event.type === "agent/inbox/spliced" && Array.isArray(event.data?.inserted)
				? event.data.inserted
				: event.type === "subagent-settled" ? [event.data] : [];
		for (const message of candidates) {
			const source = message?.source;
			if (source === null || typeof source !== "object" || source.kind !== "subagent-settled") continue;
			const childId = source.senderSessionId;
			if (typeof childId !== "string" || childId === "") continue;
			const stopReason = source.stopReason;
			if (typeof stopReason === "string" && stopReason !== "") reasons.set(childId, stopReason);
		}
	}
	return reasons;
}

/** 只看最近一轮，新的 turn/start 不继承上一轮的结束原因。 */
function sessionTurnOutcomeOf(events) {
	for (let index = Array.isArray(events) ? events.length - 1 : -1; index >= 0; index -= 1) {
		const event = events[index];
		if (event?.type === "turn/start") break;
		if (event?.type !== "turn/end") continue;
		const turnEndReason = event.data?.reason?.kind ?? null;
		const failed = turnEndReason === "error";
		return { turnEndReason, failed, at: failed && Number.isFinite(event.time) ? event.time : null };
	}
	return { turnEndReason: null, failed: false, at: null };
}

/**
 * v0.23.2：当前会话最近一次回合是否以 error 结束（会话模块「失败」状态标签的唯一依据）。
 *
 * 新回合的 turn/start 会清除上一次失败；普通停止（aborted / interrupted）、
 * token 上限（max-tokens）与策略拦截（blocked）都不算失败，避免把用户主动停止误标成故障。
 * @param events 会话自身的 durable 事件（继承前缀已剔除）。
 * @returns `{ failed, at }`；at 为失败回合结束的 Unix 毫秒时间。
 */
export function sessionFailureOf(events) {
	const { failed, at } = sessionTurnOutcomeOf(events);
	return { failed, at };
}

/** 前台子代理从自有日志读取最后一个 turn/end，补足缺失的结算通知。 */
export function subagentTurnEndReason(events) {
	return sessionTurnOutcomeOf(events).turnEndReason ?? undefined;
}

/**
 * 会话事件 → 子代理状态标签。
 *
 * 只有「最后一次回合以 error 结束」才算失败（DSH 官方失败语义）；
 * aborted / max-tokens 等属于停止或受限，不算失败，避免误标。
 * @param activity 子代理活动状态（running / inactive）。
 * @param stopReason 结束原因（subagent-settled.stopReason 或 turn/end.reason.kind）。
 * @returns "running" | "failed" | "done"。
 */
export function subagentStatusOf(activity, stopReason) {
	if (activity === "running") return "running";
	return stopReason === "error" ? "failed" : "done";
}

/** 运行态优先，终态使用当前回合的结算记录或最新会话日志。 */
async function subagentStatusOfEntry(ctx, entry, settled) {
	if (entry.activity === "running") return "running";
	const read = await readSubagentSessionOutput(ctx, entry.id, "");
	const hasOwnTurn = read?.events.some(event => event?.type === "turn/start" || event?.type === "turn/end");
	const stopReason = hasOwnTurn ? subagentTurnEndReason(read.events) : settled.get(entry.id);
	return subagentStatusOf(entry.activity, stopReason);
}

/**
 * v0.23.2：读取一个会话在宿主侧的只读快照（live 优先，冷读持久化日志兜底）。
 *
 * `sessions.get()` 只返回**本进程的 live 会话**。web 端刷新页面、或宿主把闲置会话
 * 从内存卸下后，会话仍在磁盘上但不在 live 表里；此时 HUD 的上下文明细 / 产物请求
 * 会 404，客户端就退化成 3 类明细、并把产物模块标记为 unsupported 永久隐藏。
 * 这里先用 live 对象，拿不到再用 DSH 自带的 `sessionQuery` 冷读持久化日志，
 * 让会话级接口不再依赖“会话是否 live”。
 *
 * @param ctx 宿主上下文（需要 `sessions`，可选 `sessionQuery`）。
 * @param sessionId 会话 id。
 * @returns `{live, session, header, events, inheritedEventCount}`；会话不存在时返回 null。
 */
async function readSessionSnapshot(ctx, sessionId) {
	const sessions = ctx.get("sessions");
	let live;
	try { live = sessions?.get?.(sessionId); } catch { live = undefined; }
	if (live !== undefined && live !== null) {
		let events = [];
		try { events = typeof live.snapshotEvents === "function" ? live.snapshotEvents() : []; } catch { events = []; }
		return {
			live: true,
			session: live,
			header: live.header ?? null,
			events,
			inheritedEventCount: Number.isSafeInteger(live.inheritedEventCount) ? live.inheritedEventCount : 0,
		};
	}
	const query = ctx.get("sessionQuery");
	if (query === undefined || query === null || typeof query.observeSession !== "function") return null;
	let observation;
	try { observation = await query.observeSession(sessionId, { projectionMode: "none" }); } catch { return null; }
	try {
		const events = Array.isArray(observation?.events) ? observation.events : [];
		return {
			live: false,
			session: null,
			header: observation?.header ?? null,
			events,
			inheritedEventCount: Number.isSafeInteger(observation?.inheritedEventCount) ? observation.inheritedEventCount : 0,
		};
	} finally {
		try { observation?.[Symbol.dispose]?.(); } catch { /* 释放失败不影响已读到的数据 */ }
	}
}

/** fork 来源识别最多检查几个候选会话 id（嵌套分支的前缀里会同时出现多个祖先）。 */
const FORK_SOURCE_CANDIDATES = 3;

/**
 * v0.21.3：识别 fork（分支）会话的来源会话。
 *
 * DSH 的分支不记录来源 id（官方注释为「fork has no durable source relationship」），
 * 但分支日志的前缀是来源会话事件的逐字拷贝：`job/*` 等事件的 `owner` 字段仍写着来源
 * 会话 id。这里按出现次数排序候选，再用「边界事件（继承前缀最后一条）的时间与类型
 * 必须一致」校验，避免嵌套分支时认错祖先。
 * 认出后面板才能继续展示分支前的每轮改动摘要与来源会话的子代理产物。
 * @param ctx 宿主上下文（需要 `sessions`，可选 `sessionQuery`）。
 * @param sessionId 当前会话 id。
 * @param live 当前会话的 Session 对象（取 `eventAt`）。
 * @param events 当前会话的完整事件数组（升序）。
 * @param inheritedEventCount 继承前缀长度（> 0 才可能是 fork）。
 * @returns `{ id, live }` 或 `null`（无法确认时宁可不猜）。
 */
async function identifyForkSource(ctx, sessionId, live, events, inheritedEventCount) {
	if (!Number.isSafeInteger(inheritedEventCount) || inheritedEventCount <= 0) return null;
	const boundarySeq = inheritedEventCount - 1;
	const boundary = events[boundarySeq];
	if (boundary === undefined || boundary === null || typeof boundary !== "object") return null;
	// 统计前缀里出现的「外部会话 id」：只认 owner / parentSession 这类明确指向会话的字段。
	const counts = new Map();
	for (let index = 0; index < boundarySeq; index += 1) {
		const data = events[index]?.data;
		if (data === null || typeof data !== "object") continue;
		for (const key of ["owner", "parentSession"]) {
			const value = data[key];
			if (typeof value !== "string" || value === "" || value === sessionId) continue;
			counts.set(value, (counts.get(value) ?? 0) + 1);
		}
	}
	if (counts.size === 0) return null;
	const candidates = [...counts].sort((left, right) => right[1] - left[1]).slice(0, FORK_SOURCE_CANDIDATES);
	const sessions = ctx.get("sessions");
	const query = ctx.get("sessionQuery");
	for (const [candidate] of candidates) {
		let source;
		try { source = sessions?.get?.(candidate); } catch { source = undefined; }
		if (source !== undefined && source !== null) {
			// 存活会话直接比对边界事件，代价只有一次随机访问。
			const at = typeof source.eventAt === "function" ? source.eventAt(boundarySeq) : undefined;
			if (at !== undefined && at !== null && at.time === boundary.time && at.type === boundary.type) {
				return { id: candidate, live: true };
			}
			continue;
		}
		// 已关闭的来源会话只能冷读：DSH 自带按修订号缓存的 prepared session，重复请求不会反复解析。
		if (query === undefined || query === null || typeof query.observeSession !== "function") continue;
		let observation;
		try { observation = await query.observeSession(candidate, { projectionMode: "none" }); } catch { continue; }
		try {
			const at = observation?.events?.[boundarySeq];
			if (at !== undefined && at !== null && at.time === boundary.time && at.type === boundary.type) {
				return { id: candidate, live: false };
			}
		} finally {
			try { observation?.[Symbol.dispose]?.(); } catch { /* 释放失败不影响判定 */ }
		}
	}
	return null;
}

/**
 * 探测某条内置命令是否在命令表里：命令服务缺失、find 抛错都按“不可用”处理。
 * 仅用于判定压缩归属路由，不参与实际调用。
 * @param {unknown} commands commands 服务
 * @param {unknown} agent 目标 agent
 * @param {string} name 命令名（如 compact / acp）
 * @returns {boolean}
 */
function hasBuiltinCommand(commands, agent, name) {
	if (commands === undefined || commands === null) return false;
	try {
		return commands.find?.(agent, name) !== undefined;
	} catch {
		return false;
	}
}

export function apply(ctx, config = Config({})) {
	// 保留既有 API 形状，用新版 entry 配置和 settings 写入实现其数据源。
	let settingsScope = null;
	const settings = ctx.get("settings");
	if (settings !== undefined) {
		const entryId = ctx.fiber?.entry?.options?.id ?? "awesome-hud";
		settingsScope = {
			get: () => ({
				modules: config.modules?.get?.() ?? {},
				usage: config.usage?.get?.() ?? {},
				context: config.context?.get?.() ?? {},
				order: config.order?.get?.(),
				// v0.21.2 修复：置顶键必须进读侧快照，否则重启/刷新后 GET 恒回空字符串，
				// 面板就看不到已保存的置顶（写侧一直是好的，值也早已落盘）。
				pinned: config.pinned?.get?.() ?? "",
				panel: config.panel?.get?.() ?? {},
				// v0.20.0：自定义「AI 生成提示词」（空字符串 = 默认模板）。
				commitPrompt: config.commitPrompt?.get?.() ?? "",
				commitAi: config.commitAi?.get?.() ?? {},
				// v0.27.11：自定义「交接」与「读取交接」提示词（空字符串 = 默认提示词）。
				handoffPrompt: config.handoffPrompt?.get?.() ?? "",
				handoffReadPrompt: config.handoffReadPrompt?.get?.() ?? "",
				// v0.20.0：「便笺」模块设置（便笺条数上限）。
				note: config.note?.get?.() ?? {},
				// v0.21.0：「git变更」模块设置（列表/文件树）。
				git: config.git?.get?.() ?? {},
				// v0.22.0：「产物」模块设置（最大展示数量 + 监控文件格式）。
				outputs: config.outputs?.get?.() ?? {},
				// 「插件」模块设置（分页开关 + 每页最大数量）。
				plugins: config.plugins?.get?.() ?? {},
				// 本轮修复：「MCP」模块设置此前漏在读侧快照之外，保存后刷新页面会回退成默认值。
				mcp: config.mcp?.get?.() ?? {}
			}),
			update: async (patch) => {
				const descriptor = settings.describe({ redactSecrets: true }).find((row) => row.ns === entryId);
				if (descriptor === undefined || settings.writable === false) throw Object.assign(new Error("HUD 设置不可持久化"), { status: 503 });
				await settings.update(entryId, patch, descriptor.revision);
			}
		};
	}

	ctx.effect(() => ctx.webServer.register({
		kind: "prefix",
		path: ASSET_PREFIX,
		handler: async (req, res) => {
			if (req.method !== "GET") { writeJson(res, 405, { ok: false, error: "method not allowed" }); return; }
			const pathname = new URL(req.url ?? "/", "http://dsh.internal").pathname;
			const fileName = pathname.startsWith(`${ASSET_PREFIX}/`) ? pathname.slice(ASSET_PREFIX.length + 1) : "";
			let asset;
			try { asset = assetFileFor(fileName); } catch (error) {
				writeJson(res, 404, { ok: false, error: error instanceof Error ? error.message : String(error) });
				return;
			}
			try {
				const data = await readFile(asset.path);
				res.writeHead(200, { "content-type": asset.contentType, "cache-control": "no-cache" });
				res.end(data);
			} catch (error) {
				writeJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) });
			}
		},
	}), "dsh-awesome-hud: asset route");

	let memoryModules = null; // settings 服务缺失时模块勾选的进程内降级
	// 新版 Cordis 用 Symbol 保存根上下文，直接读取未声明的 ctx.root 会中断插件启动。
	const host = ctx[Symbol.for("cordis.root")] ?? ("root" in ctx ? ctx.root : undefined) ?? ctx;
	let pluginUpdateCheck = pluginChecksByHost.get(host);
	if (pluginUpdateCheck === undefined) {
		pluginUpdateCheck = createPluginStartupCheck();
		pluginChecksByHost.set(host, pluginUpdateCheck);
	}
	/**
	 * v0.23.0：组装「插件」模块快照（第三方列表 + 启用计数 + 后台检查状态）。
	 * 列表顺序：本插件第一位，其余与插件管理页一致。
	 * @param language 客户端语言（用于本地化插件标题）。
	 * @returns `{ plugins, enabled, total, checking }`。
	 */
	const pluginsSnapshotOf = async (language) => {
		const manager = ctx.get("pluginManager");
		if (manager === undefined || manager === null) throw Object.assign(new Error("插件管理器服务不可用"), { status: 503 });
		let bundles;
		try { bundles = await manager.listBundles(); } catch { throw Object.assign(new Error("读取已安装插件失败"), { status: 502 }); }
		const thirdParty = selectThirdPartyBundles(bundles);
		const failedEntryIds = new Set();
		if (typeof manager.listPlugins === "function" && thirdParty.some((bundle) => bundle.enabled && bundle.rows?.some((row) => row.entryId !== undefined))) {
			try {
				for (const entry of await manager.listPlugins()) {
					if (entry.fiberPhase === "failed" && typeof entry.entryId === "string") failedEntryIds.add(entry.entryId);
				}
			} catch { /* 运行状态不可读时仍可展示组合包层的异常。 */ }
		}
		const rows = sortPluginRows(thirdParty.map((bundle) => toPluginRow(bundle, language, failedEntryIds)));
		// 官方插件单独成组，供插件弹窗的「官方插件」标签页使用；不影响第三方插件的排序与计数。
		const officialPlugins = selectOfficialBundles(bundles).map((bundle) => toOfficialPluginRow(bundle, language));
		const latest = pluginUpdateCheck.latest;
		for (const row of rows) {
			if (row.update !== "registry") continue;
			const hit = latest.get(row.name);
			if (hit === undefined) continue;
			// 每次读取都和当前安装版本比较，更新后立即去掉已追平的标签。
			for (const field of ["pendingVersion", "prereleaseVersion"]) {
				const version = hit[field];
				if (typeof version === "string" && version !== "" && shouldKeepPendingUpdate(row.version, version)) row[field] = version;
			}
		}
		return { plugins: rows, officialPlugins, enabled: enabledPluginCount(rows), total: rows.length, checking: pluginUpdateCheck.checking };
	};
	let memoryUsage = null; // settings 服务缺失时「用量设置」的进程内降级
	let memoryContext = null; // settings 服务缺失时「上下文」模块设置的进程内降级
	let memoryOrder = null; // settings 服务缺失时模块展示顺序的进程内降级
	let memoryPinned = null; // v0.21.2：settings 服务缺失时置顶模块的进程内降级
	let memoryPanel = null; // settings 服务缺失时「HUD 面板设置」的进程内降级
	let memoryCommitPrompt = null; // v0.20.0：settings 服务缺失时「AI 生成提示词」的进程内降级
	let memoryCommitAi = null; // v0.28.1：settings 服务缺失时「生成模型与思考等级」的进程内降级
	let memoryHandoffPrompt = null; // v0.27.11：settings 服务缺失时「交接」提示词的进程内降级
	let memoryHandoffReadPrompt = null; // v0.27.11：settings 服务缺失时「读取交接」提示词的进程内降级
	let memoryNote = null; // v0.20.0：settings 服务缺失时「便笺」模块设置的进程内降级
	let memoryGit = null; // v0.21.0：settings 服务缺失时「git变更」模块设置的进程内降级
	let memoryPlans = null; // settings 服务缺失时「计划清单」模块设置的进程内降级
	let memoryOutputs = null; // v0.22.0：settings 服务缺失时「产物」模块设置的进程内降级
	let memoryPlugins = null; // v0.23.1：settings 服务缺失时「插件」模块设置的进程内降级
	let memoryMcp = null; // v0.23.3：settings 服务缺失时「MCP」模块设置的进程内降级
	// v0.21.6：上下文七类明细的短缓存（按会话 id + contentGeneration 失效）。
	const contextBreakdownCache = new Map();

	// —— 本轮：会话「正在压缩上下文」的跟踪 ——
	// 官方 compaction 在会话日志里写一对标记：compaction/start → … → compaction/end。
	// 这里用内存 Map 记住仍处于打开状态的压缩（按会话 id），供 context/breakdown 下发给客户端；
	// 宿主重启或插件热重载期间的事件会漏掉，因此每个会话首次查询时再用日志快照补扫一次。
	const compactionOpen = new Map(); // sessionId -> { compactionId, at }
	const compactionScanned = new Set(); // 已用日志快照补扫过的会话
	/** 记录一条会话事件对压缩态的影响（start 打开、end 关闭）。 */
	const noteCompactionEvent = (session, event) => {
		if (event === null || typeof event !== "object") return;
		const sessionId = typeof session?.id === "string" ? session.id : "";
		if (sessionId === "") return;
		if (event.type === "compaction/start") {
			compactionOpen.set(sessionId, {
				compactionId: typeof event.data?.compactionId === "string" ? event.data.compactionId : undefined,
				at: Number.isFinite(event.time) ? event.time : Date.now(),
			});
			return;
		}
		if (event.type !== "compaction/end") return;
		const open = compactionOpen.get(sessionId);
		if (open === undefined) return;
		const endedId = typeof event.data?.compactionId === "string" ? event.data.compactionId : undefined;
		// 只有结束的确实是打开中的那次压缩才清除，避免把随后开始的另一次压缩误关。
		if (open.compactionId === undefined || endedId === undefined || open.compactionId === endedId) compactionOpen.delete(sessionId);
	};
	/**
	 * 当前会话是否正在压缩。
	 * 先看内存 Map；没有记录且该会话从未补扫过时，用日志快照兜底（覆盖宿主重启/重载漏事件的情况）。
	 * 超过 COMPACTING_MAX_AGE_MS 的未配对 start 视为陈旧标记并清掉，避免按钮永久置灰。
	 */
	const compactingOfSession = (session, sessionId) => {
		let open = compactionOpen.get(sessionId);
		if (open === undefined && compactionScanned.has(sessionId) !== true) {
			compactionScanned.add(sessionId);
			let events = null;
			try { events = typeof session?.snapshotEvents === "function" ? session.snapshotEvents() : null; } catch { events = null; }
			if (sessionCompactingOf(events) === true) {
				open = { compactionId: undefined, at: Date.now() };
				compactionOpen.set(sessionId, open);
			}
		}
		if (open === undefined) return false;
		if (Date.now() - open.at > COMPACTING_MAX_AGE_MS) {
			compactionOpen.delete(sessionId);
			return false;
		}
		return true;
	};
	// 订阅会话事件，实时维护压缩态；插件卸载时由 ctx.effect 负责解绑。
	// 会话事件位于各自的会话作用域：必须显式订阅全局事件，否则收不到
	// compaction/end，轮询曾看到 start 后就会一直下发 compacting=true。
	if (typeof ctx.on === "function") {
		ctx.effect(() => {
			const off = ctx.on("session/event", (session, event) => noteCompactionEvent(session, event), { global: true });
			return () => { if (typeof off === "function") off(); };
		});
	}

	/**
	 * v0.20.0：当前生效的自定义「AI 生成提示词」（空字符串表示使用内置默认模板）。
	 * settings 服务缺失时退回进程内降级值，保证同一次运行内行为一致。
	 */
	/**
	 * v0.22.0：当前生效的「产物」模块设置（最大展示数量 + 监控格式）。
	 * settings 服务缺失时退回进程内降级值，保证同一次运行内行为一致。
	 */
	const currentOutputSettings = () => outputSettingsOf(
		settingsScope === null ? { outputs: memoryOutputs } : settingsScope.get(),
	);

	const currentCommitPrompt = () => normalizeCommitPrompt(
		settingsScope === null ? (memoryCommitPrompt ?? "") : (config.commitPrompt?.get?.() ?? ""),
	);
	const currentCommitAiSelection = () => normalizeCommitAiSettings(
		settingsScope === null ? memoryCommitAi : (config.commitAi?.get?.() ?? null),
	);
	// v0.27.11：当前生效的「交接」「读取交接」自定义提示词（空字符串 = 使用内置默认提示词）。
	const currentHandoffPrompt = () => normalizeHandoffPrompt(
		settingsScope === null ? (memoryHandoffPrompt ?? "") : (config.handoffPrompt?.get?.() ?? ""),
	);
	const currentHandoffReadPrompt = () => normalizeHandoffReadPrompt(
		settingsScope === null ? (memoryHandoffReadPrompt ?? "") : (config.handoffReadPrompt?.get?.() ?? ""),
	);

	// v0.25.2：交接状态权威跟踪。只保存当前宿主进程内的会话 id → 交接子代理 id，
	// 不落盘、不读取会话正文；客户端关闭/重开 HUD 或刷新页面后仍可据此恢复「生成交接文档中」。
	const activeHandoffs = new Map();
	const HANDOFF_FALLBACK_TTL_MS = 30 * 60 * 1000;
	/**
	 * 登记一次已成功启动的交接子代理。
	 * 当前 DSH 的 SubagentActivation.result 在成功/失败/中止时都会 settle，是首选的清除时机；
	 * 缺少 result 的旧宿主降级为 subagents 轮询对账（见 reconcileHandoffs）。
	 * @returns {string|null} 可用于跟踪的 childId。
	 */
	const trackHandoff = (sessionId, activation, release) => {
		const childId = typeof activation?.childId === "string" && activation.childId !== "" ? activation.childId : null;
		if (childId === null) return null;
		let bucket = activeHandoffs.get(sessionId);
		if (bucket === undefined) {
			bucket = new Map();
			activeHandoffs.set(sessionId, bucket);
		}
		const record = { fallback: false, seen: false, startedAt: Date.now(), release };
		bucket.set(childId, record);
		const untrack = () => {
			const current = activeHandoffs.get(sessionId);
			if (current?.get(childId) !== record) return;
			current.delete(childId);
			record.release?.();
			if (current.size === 0) activeHandoffs.delete(sessionId);
		};
		const result = activation?.result;
		if (result !== undefined && result !== null && typeof result.then === "function") {
			// 同时处理 resolve 与 reject，避免交接失败留下未处理的 Promise 拒绝或永久留置的标签。
			result.then(untrack, untrack);
		} else {
			record.fallback = true;
		}
		return childId;
	};
	/** 当前宿主进程里仍登记的交接子代理 id（复制数组，避免调用方改动内部状态）。 */
	const activeHandoffIds = (sessionId) => {
		const bucket = activeHandoffs.get(sessionId);
		return bucket === undefined ? [] : Array.from(bucket.keys());
	};
	/**
	 * 旧宿主没有 activation.result 时的轮询对账：
	 * 只有实际见过该子代理后才因消失/不再 running 而清除，避免首次轮询列表尚未出现就过早清掉；
	 * 超过兜底时限仍未出现也清除，避免标签永久滞留。
	 */
	const reconcileHandoffs = (sessionId, entries) => {
		const bucket = activeHandoffs.get(sessionId);
		if (bucket === undefined) return;
		const byId = new Map();
		for (const entry of Array.isArray(entries) ? entries : []) {
			if (entry !== null && typeof entry === "object" && typeof entry.id === "string") byId.set(entry.id, entry);
		}
		for (const [childId, record] of bucket) {
			if (record.fallback !== true) continue;
			const entry = byId.get(childId);
			if (entry === undefined) {
				if (record.seen === true || Date.now() - record.startedAt > HANDOFF_FALLBACK_TTL_MS) {
					bucket.delete(childId);
					record.release?.();
				}
				continue;
			}
			if (entry.activity === "running") {
				record.seen = true;
				continue;
			}
			bucket.delete(childId);
			record.release?.();
		}
		if (bucket.size === 0) activeHandoffs.delete(sessionId);
	};
	// 插件卸载/热重载时清理进程内跟踪；在途激活随后 settle 时 untrack 会安全地空操作。
	if (typeof ctx.effect === "function") {
		ctx.effect(() => () => {
			for (const bucket of activeHandoffs.values()) {
				for (const record of bucket.values()) record.release?.();
			}
			activeHandoffs.clear();
		}, "dsh-awesome-hud: handoff tracker");
	}

	const handlers = {
		async "git"(payload) {
			const sessionId = gitSessionIdOf(payload);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const sessions = ctx.get("sessions");
			const subprocess = ctx.get("subprocess");
			if (subprocess === undefined) throw Object.assign(new Error("命令执行服务不可用"), { status: 503 });
			const cwd = await resolveGitCwd(ctx, sessions, sessionId, cwdHintOf(payload), payload.workspaceId);
			return readGitSnapshotCached(gitSnapshotCacheOf(ctx), subprocess, await canonicalGitPath(cwd), payload?.fresh === true);
		},
		/**
		 * v0.17.0：为某个 git 变更文件找到最新一轮的官方 review 坐标。
		 *
		 * `workspace/changes` 事件只在 Session 日志里写轮号，摘要保留在 Host 的
		 * `workspaceChanges` 服务中；这里从日志末尾向前找到最新一条事件，
		 * 用摘要匹配文件下标，返回 `dsh-resource://changes-review/...` 地址。
		 * 客户端据此打开「第 N 轮改动」的官方 diff 页（与交付物卡片同一页面）；
		 * 最新一轮没有该文件时返回 404，客户端再回退到 better-sidebar 的 diff tab。
		 */
		async "git/changes-review"(payload) {
			const sessionId = sanitizeSessionId(payload?.sessionId);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const path = sanitizeGitPath(payload?.path);
			const session = ctx.get("sessions")?.get?.(sessionId);
			if (session === undefined || session === null) throw Object.assign(new Error("找不到会话"), { status: 404 });
			const service = ctx.get("workspaceChanges");
			if (service === undefined || typeof service.summary !== "function") {
				throw Object.assign(new Error("workspaceChanges 服务不可用"), { status: 503 });
			}
			const events = typeof session.snapshotEvents === "function"
				? session.snapshotEvents()
				: (Array.isArray(session.events) ? session.events : []);
			const cwd = resolveSessionCwd(ctx.get("sessions"), sessionId, ctx);
			const subprocess = ctx.get("subprocess");
			if (!subprocess) throw Object.assign(new Error("命令执行服务不可用"), { status: 503 });
			const location = await readGitLocation(subprocess, cwd);
			if (location === null || !path.startsWith(location.prefix)) {
				throw Object.assign(new Error("文件不在会话工作区内"), { status: 404 });
			}
			const target = resolveChangesReview(events, (seq) => service.summary(sessionId, seq),
				sessionId, path, location.prefix);
			if (target === null) throw Object.assign(new Error("最新一轮改动中没有该文件"), { status: 404 });
			return target;
		},
		/**
		 * v0.21.4：把 git 变更路径换算成官方文件预览地址。
		 *
		 * 官方 DSH 只有「第 N 轮改动」一种 diff 页面；不在本会话任何一轮里的文件
		 * （别的会话改的、用户手改的）没有官方 diff，此时打开官方文件预览而不是报错。
		 * git 快照里的路径相对仓库根，官方 file 资源相对会话工作区，这里用
		 * `git rev-parse --show-toplevel` 换算一次。
		 */
		async "git/file-preview"(payload) {
			const sessionId = sanitizeSessionId(payload?.sessionId);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const path = sanitizeGitPath(payload?.path);
			const sessions = ctx.get("sessions");
			const subprocess = ctx.get("subprocess");
			if (subprocess === undefined) throw Object.assign(new Error("命令执行服务不可用"), { status: 503 });
			const cwd = await resolveGitCwd(ctx, sessions, sessionId, cwdHintOf(payload));
			// v0.22.1：优先复用快照缓存里的仓库根，避免为了拼预览地址再跑一次 rev-parse。
			const cachedRoot = gitSnapshotCacheOf(ctx).snapshots.get(await canonicalGitPath(cwd))?.snapshot?.root;
			const rawRoot = typeof cachedRoot === "string" && cachedRoot !== ""
				? cachedRoot
				: await runGit(subprocess, cwd, ["rev-parse", "--show-toplevel"]).then((top) => (top.exitCode === 0 && top.stdout.trim() !== "" ? top.stdout.trim() : cwd));
			// macOS 的临时目录经 /var → /private/var 软链：两边都取真实路径再算相对路径。
			const realCwd = await realpath(cwd).catch(() => cwd);
			const realRoot = await realpath(rawRoot).catch(() => rawRoot);
			let relativePath;
			try { relativePath = relative(realCwd, resolvePath(realRoot, path)); } catch { relativePath = ""; }
			if (relativePath === "" || relativePath === ".." || relativePath.startsWith(`..${sep}`)) {
				throw Object.assign(new Error("文件不在会话工作区内"), { status: 400 });
			}
			return { address: sessionFileAddress(sessionId, relativePath.split(sep).join("/")) };
		},
		/**
		 * v0.21.6：上下文分段条的七类明细。
		 *
		 * 官方 `contextBreakdown` 只有系统 / 工具 / 消息三项；分段条要再细分，
		 * 只能按当前 surface 的事件类型与 source 归类后估算。这里返回七类的
		 * 估算值（system、tools 由客户端取官方值，message 由客户端按官方
		 * messageTokens 等比缩放），因此不需要与官方逐 token 对齐。
		 */
		async "context/breakdown"(payload) {
			const sessionId = sanitizeSessionId(payload?.sessionId);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			let session = ctx.get("sessions")?.get?.(sessionId);
			if (session === undefined || session === null) {
				// v0.23.2：web 端刷新后会话可能尚未装回 live 表（仍在磁盘上）。
				// 冷读持久化日志再算明细，避免客户端长期退化成 3 类明细。
				const cold = await coldBreakdownOf(ctx, sessionId);
				if (cold === null) throw Object.assign(new Error("找不到会话"), { status: 404 });
				if (cold.available !== true) throw Object.assign(new Error("该会话不支持读取 surface"), { status: 503 });
				// 冷读路径拿不到实时事件流，一律视为未在压缩（避免把历史未配对标记误判为压缩中）。
				return { ...cold, compacting: false };
			}
			const surface = session.surface;
			if (surface === undefined || surface === null || typeof session.deriveEventMessage !== "function") {
				throw Object.assign(new Error("该会话不支持读取 surface"), { status: 503 });
			}
			const nodes = Array.isArray(surface.nodes) ? surface.nodes : [];
			// v0.21.7 修复：contentGeneration 只在 surface 被替换/投影时递增，
			// 普通追加（append）不会动它，只用它做缓存键会让明细冻结在首次快照上。
			// 因此把「节点数 + 末尾节点序号」也算进签名：追加会变，替换也会变。
			const generation = typeof surface.contentGeneration === "number" ? surface.contentGeneration : nodes.length;
			const signature = `${generation}:${nodes.length}:${nodes.length > 0 ? nodes[nodes.length - 1] : -1}`;
			const previous = contextBreakdownCache.get(sessionId);
			const cached = previous?.owner.deref() === session ? previous : undefined;
			// 新宿主的 seq 随日志追加递增。未变时无需在每次轮询复制整个日志。
			const seq = Number.isSafeInteger(session.seq) ? session.seq : null;
			let batch = null;
			if ((cached?.signature !== signature || seq === null || seq !== cached.revision) && typeof session.snapshotEvents === "function") {
				try { batch = session.snapshotEvents(); } catch { batch = null; }
			}
			// 事件快照暂时不可用时保留上次统计，下一次轮询重试，不把失败缓存成 0。
			const revision = Array.isArray(batch) ? seq ?? activityRevisionOf(batch) : cached?.revision;
			const stats = cached && revision === cached.revision ? cached.stats : contextActivityOf(batch);
			if (cached?.signature === signature) {
				cached.revision = revision;
				cached.stats = stats;
				return { available: true, generation, tokens: cached.tokens, count: cached.count, stats, compacting: compactingOfSession(session, sessionId) };
			}
			const bySeq = new Map();
			if (Array.isArray(batch)) for (const event of batch) if (event !== null && event !== undefined && typeof event === "object") bySeq.set(event.seq, event);
			// 逐节点计价缓存：客户端每 4 秒轮询一次，只给新增的节点算价，
			// 避免长会话每次轮询都把上千条消息重新估算一遍。
			const prices = cached?.prices instanceof Map ? cached.prices : new Map();
			const entries = [];
			for (const seq of nodes) {
				const hit = prices.get(seq);
				if (hit !== undefined) {
					if (hit !== null) entries.push(hit);
					continue;
				}
				let event;
				if (bySeq.size > 0) event = bySeq.get(seq);
				else {
					try { event = session.eventAt(seq); } catch { continue; }
				}
				if (event === null || event === undefined || typeof event !== "object") continue;
				let message = null;
				try { message = session.deriveEventMessage(event); } catch { message = null; }
				// 空消息（如内容为空的助手节点）记 null，避免下次重复派生。
				const entry = message === null || message === undefined
					? null
					: { type: event.type, source: event.data?.source, message };
				prices.set(seq, entry);
				if (entry !== null) entries.push(entry);
			}
			// surface 被替换后旧序号不会再出现，顺手清掉，防止缓存随会话无限增长。
			if (prices.size > nodes.length) {
				const alive = new Set(nodes);
				for (const seq of prices.keys()) if (!alive.has(seq)) prices.delete(seq);
			}
			const tokens = contextTokensOf(entries);
			const record = { owner: new WeakRef(session), signature, tokens, count: entries.length, prices, stats, revision };
			contextBreakdownCache.set(sessionId, record);
			if (contextBreakdownCache.size > 16) {
				// 只保留最近 16 个会话：长时间运行时避免缓存无界增长。
				const oldest = contextBreakdownCache.keys().next().value;
				if (oldest !== undefined) contextBreakdownCache.delete(oldest);
			}
			// prices 是进程内缓存，不能回传给浏览器（Map 会被序列化成 {}）。
			return { available: true, generation, tokens, count: entries.length, stats, compacting: compactingOfSession(session, sessionId) };
		},
		async "git/init"(payload) {
			// 在当前工作区初始化 git 仓库：HUD Git 模块在非仓库工作区提供「初始化仓库」按钮。
			// 已是仓库（含 cwd 位于父目录仓库内）时保持幂等：不重复 init，直接回传当前快照。
			const sessionId = gitSessionIdOf(payload);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const subprocess = ctx.get("subprocess");
			if (subprocess === undefined) throw Object.assign(new Error("命令执行服务不可用"), { status: 503 });
			const cwd = await gitWriteDirectory(ctx, payload, sessionId);
			const cache = gitSnapshotCacheOf(ctx);
			return queueGitWrite(cache, cwd, async () => {
				if (await gitWriteDirectory(ctx, payload, sessionId) !== cwd) throw gitTargetChanged();
				const before = await readGitLocation(subprocess, cwd);
				// 已是仓库（含 cwd 位于父目录仓库内）时不重复 init。
				if (before !== null) return gitWriteResponse(cache, subprocess, cwd, payload);
				let gitignore;
				try {
					// 不传 -b：默认分支名沿用用户的 git 配置（init.defaultBranch 等）。
					const result = await runGitWrite(subprocess, cwd, ["init"]);
					if (result.exitCode !== 0) {
						throw Object.assign(new Error(result.stderr.trim() || result.stdout.trim() || "git init 失败"), { status: 400 });
					}
					gitignore = await ensureGitignore(subprocess, cwd);
				} finally {
					invalidateGitSnapshots(cache, cwd);
				}
				return gitWriteResponse(cache, subprocess, cwd, payload, { gitignore });
			});
		},
		async "git/graph"(payload) {
			const sessionId = gitSessionIdOf(payload);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const offset = sanitizeGraphOffset(payload?.offset);
			const sessions = ctx.get("sessions");
			const subprocess = ctx.get("subprocess");
			if (subprocess === undefined) throw Object.assign(new Error("命令执行服务不可用"), { status: 503 });
			const cwd = await resolveGitCwd(ctx, sessions, sessionId, cwdHintOf(payload), payload.workspaceId);
			// 每页多取一条用于探测下一页。输出被截断时缩小页，避免解析残缺数据。
			// 相对时间与带时区的绝对时间都取提交者时间，避免变基后两者指向不同日期。
			const args = ["log", "--topo-order", "--all", "--skip", String(offset),
				"--name-status", "-z", "--pretty=tformat:%x00%H%x00%P%x00%D%x00%s%x00%cr%x00%cI%x00%B"];
			const pageCount = GRAPH_PAGE_SIZE + 1;
			// 分支、首屏日志与工作树信息互不依赖：并行读取，避免打开 graph 时串行累加等待。
			const [branchRaw, firstLog, worktreeRaw, locationRaw] = await Promise.all([
				runGit(subprocess, cwd, ["symbolic-ref", "--short", "-q", "HEAD"]),
				runGit(subprocess, cwd, [...args, "-n", String(pageCount)], 5000, 16 * 1024 * 1024),
				runGit(subprocess, cwd, ["worktree", "list", "--porcelain", "-z"]),
				runGit(subprocess, cwd, ["rev-parse", "--show-prefix", "--show-toplevel"]),
			]);
			const currentBranch = normalizeBranch(branchRaw.stdout) ?? null;
			// 仓库还没有任何提交（unborn HEAD）：git log 必然失败，按「空历史」返回，
			// 避免把 “does not have any commits yet” 当成加载错误展示（刚初始化仓库时会走到这里）。
			if (firstLog.exitCode !== 0) {
				const headRaw = await runGit(subprocess, cwd, ["rev-parse", "-q", "--verify", "HEAD"]);
				if (headRaw.exitCode !== 0) return { currentBranch, commits: [], hasMore: false };
				return { commits: null, error: firstLog.stderr.trim() || "git log 失败" };
			}
			// 工作树检出信息（用于提交分支标签），同样复用已并行读取的工作树清单与仓库根，失败时不标注。
			let worktrees = null;
			if (worktreeRaw.exitCode === 0 && !worktreeRaw.truncated && locationRaw.exitCode === 0) {
				const [, root = ""] = locationRaw.stdout.split(/\r?\n/);
				const entries = parseGitWorktrees(worktreeRaw.stdout);
				if (root !== "" && entries.length > 0) {
					const currentRoot = await canonicalGitPath(root);
					worktrees = await Promise.all(entries.map(async (entry) => {
						const canonical = await canonicalGitPath(entry.path);
						return {
							path: entry.path,
							name: basename(entry.path),
							branch: entry.branch,
							main: entry.main,
							current: canonical === currentRoot,
						};
					}));
				}
			}
			let result = firstLog;
			for (let count = pageCount; count >= 1; count = Math.floor(count / 2)) {
				if (result === null) result = await runGit(subprocess, cwd, [...args, "-n", String(count)], 5000, 16 * 1024 * 1024);
				if (result.exitCode !== 0) return { commits: null, error: result.stderr.trim() || "git log 失败" };
				if (result.truncated) { result = null; continue; }
				const commits = annotateCommitCheckouts(parseGitLogOutput(result.stdout), worktrees);
				if (count > 1) return { currentBranch, ...slicePage(commits, count - 1) };
				const next = await runGit(subprocess, cwd, ["log", "--topo-order", "--all", "--format=%H", "-n", "1", "--skip", String(offset + 1)]);
				if (next.exitCode !== 0) return { commits: null, error: next.stderr.trim() || "git log 失败" };
				return { currentBranch, commits, hasMore: commits.length > 0 && next.stdout.trim() !== "" };
			}
			return { commits: null, error: "Git 提交历史输出超过上限" };
		},
		async "git/reset-status"(payload) {
			const sessionId = gitSessionIdOf(payload);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const commit = sanitizeGitCommit(payload?.commit);
			if (commit === null) throw new Error("缺少合法的提交 id");
			const sessions = ctx.get("sessions");
			const subprocess = ctx.get("subprocess");
			if (subprocess === undefined) throw Object.assign(new Error("命令执行服务不可用"), { status: 503 });
			const cwd = await resolveGitCwd(ctx, sessions, sessionId, cwdHintOf(payload), payload.workspaceId);
			const location = await readGitLocation(subprocess, cwd);
			if (!location) throw new Error("当前工作区不是 git 仓库");
			const { branch, head } = await readGitStatus(subprocess, location.root, [], "-uno");
			const eligibility = await resetEligibility(subprocess, location.root, commit, { branch, head });
			const resetRevision = eligibility.allowed ? resetRevisionOf(location.root, branch, head, commit) : null;
			return { branch, head, ...eligibility, resetRevision };
		},
		async "git/reset"(payload) {
			const commit = sanitizeGitCommit(payload?.commit);
			if (commit === null) throw new Error("缺少合法的提交 id");
			const mode = sanitizeGitResetMode(payload?.mode);
			if (mode === null) throw new Error("缺少合法的 reset 模式");
			const snapshot = await withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				const eligibility = await resetEligibility(subprocess, cwd, commit, before);
				if (eligibility.allowed !== true) throw resetEligibilityError(eligibility.code);
				if (payload.resetRevision !== resetRevisionOf(before.root, before.branch, before.head, commit)) {
					throw resetEligibilityError("reset-snapshot-changed");
				}
				if (mode === "hard") await checkHardResetPaths(subprocess, before.root, commit);
				// 路径检查可能耗时。写入前再核对一次，拒绝其他窗口刚切换的分支或刚提交的 HEAD。
				const latest = await readGitStatus(subprocess, before.root, [], "-uno");
				if (latest.branch !== before.branch || latest.head !== before.head) throw resetEligibilityError("reset-snapshot-changed");
				const result = await runGitWrite(subprocess, cwd, ["reset", `--${mode}`, commit]);
				if (result.exitCode !== 0) throw Object.assign(new Error(result.stderr.trim() || "reset 失败"), { status: 400 });
			}, { fromRoot: true, untracked: "-uno" });
			return { ...snapshot, mode, commit };
		},
		async "git/branches"(payload) {
			const sessionId = gitSessionIdOf(payload);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const sessions = ctx.get("sessions");
			const subprocess = ctx.get("subprocess");
			if (subprocess === undefined) throw Object.assign(new Error("命令执行服务不可用"), { status: 503 });
			const cwd = await resolveGitCwd(ctx, sessions, sessionId, cwdHintOf(payload), payload.workspaceId);
			const result = await runGit(subprocess, cwd, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]);
			if (result.exitCode !== 0) throw Object.assign(new Error(result.stderr.trim() || "读取分支列表失败"), { status: 400 });
			const branchRaw = await runGit(subprocess, cwd, ["symbolic-ref", "--short", "-q", "HEAD"]);
			const current = normalizeBranch(branchRaw.stdout) ?? null;
			// v0.22.2：空仓库（git init 后尚未提交）的 refs/heads 为空，但 symbolic HEAD 已指向分支名。
			// 只回 refs 列表会让分支菜单显示「无分支」，这里把当前分支补进列表，去重后按名称排序。
			const branches = [...new Set([...parseBranchList(result.stdout), ...(current === null ? [] : [current])])].sort();
			// v0.27.11：附带各工作树当前检出的分支，分支菜单据此按目录分组展示。
			const worktrees = await readGitWorktreeCheckouts(subprocess, cwd);
			return worktrees === null ? { branches, current } : { branches, current, worktrees };
		},
		async "git/merge-options"(payload) {
			const sessionId = gitSessionIdOf(payload);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const sessions = ctx.get("sessions");
			const subprocess = ctx.get("subprocess");
			if (subprocess === undefined) throw Object.assign(new Error("命令执行服务不可用"), { status: 503 });
			const cwd = await resolveGitCwd(ctx, sessions, sessionId, cwdHintOf(payload), payload.workspaceId);
			return readGitMergeOptions(subprocess, cwd);
		},
		async "git/merge-branch"(payload) {
			const branch = sanitizeGitBranch(payload?.branch);
			if (branch === null) throw Object.assign(new Error("缺少合法的分支名"), { status: 400 });
			const toMain = payload?.toMain === true;
			const sessionId = gitSessionIdOf(payload);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const subprocess = ctx.get("subprocess");
			if (subprocess === undefined) throw Object.assign(new Error("命令执行服务不可用"), { status: 503 });
			const cache = gitSnapshotCacheOf(ctx);
			const cwd = await gitWriteDirectory(ctx, payload, sessionId);
			const location = await readGitLocation(subprocess, cwd);
			if (location === null) throw Object.assign(new Error("当前工作区不是 git 仓库"), { status: 400 });
			const sourceRoot = location.root;
			const preTarget = await resolveGitMergeTarget(subprocess, sourceRoot, branch, toMain);
			const queueKey = preTarget.mode === "worktree" ? preTarget.canonicalPath : sourceRoot;
			const extra = await queueGitWrite(cache, queueKey, async () => {
				if (await gitWriteDirectory(ctx, payload, sessionId) !== cwd) throw gitTargetChanged();
				const currentLocation = await readGitLocation(subprocess, cwd);
				if (currentLocation === null) throw Object.assign(new Error("当前工作区不是 git 仓库"), { status: 400 });
				const branchRaw = await runGit(subprocess, cwd, ["symbolic-ref", "--short", "-q", "HEAD"]);
				const sourceBranch = normalizeBranch(branchRaw.stdout);
				if (sourceBranch === null) throw gitMergeError("detached-head", "当前未在本地分支上，无法合并", 409);
				if (sourceBranch === branch) throw gitMergeError("same-branch", "不能把分支合并到它自己", 409);
				const sourceState = await inspectGitWorktreeForMerge(subprocess, currentLocation.root);
				if (sourceState.code === "operation") throw gitMergeError("operation-in-progress", "请先完成或中止当前 Git 操作", 409);
				const target = await resolveGitMergeTarget(subprocess, sourceRoot, branch, toMain);
				const targetQueueKey = target.mode === "worktree" ? target.canonicalPath : sourceRoot;
				if (targetQueueKey !== queueKey) throw gitMergeError("target-changed", "目标分支所在目录已变化，请重新确认", 409);
				let targetRootForRefresh = target.mode === "worktree" ? target.canonicalPath : null;
				try {
					const outcome = await mergeSourceBranchIntoTarget(subprocess, sourceRoot, sourceBranch, target, branch, toMain);
					if (target.mode === "worktree") targetRootForRefresh = target.canonicalPath;
					return { ...outcome, sourceBranch, targetBranch: branch, toMain };
				} finally {
					invalidateGitSnapshots(cache, sourceRoot);
					if (targetRootForRefresh !== null) invalidateGitSnapshots(cache, targetRootForRefresh);
				}
			});
			return gitWriteResponse(cache, subprocess, cwd, payload, extra);
		},
		async "git/checkout"(payload) {
			// 目标分支必须存在于本地 refs/heads 列表（列表校验天然防注入；checkout 不加 -- 以避免按路径解析）
			const branch = sanitizeGitBranch(payload?.branch);
			if (branch === null) throw new Error("缺少合法的分支名");
			return withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				const raw = await runGit(subprocess, cwd, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]);
				const list = parseBranchList(raw.stdout);
				if (!list.includes(branch)) throw new Error(`未找到分支「${branch}」`);
				// 游离 HEAD（branch 为 null）时同样要执行 checkout —— 这正是切回分支的途径；
				// 只有「已经在目标分支」才跳过，避免无意义的 git 调用。
				if (before.branch !== branch) {
					const result = await runGitWrite(subprocess, cwd, ["checkout", branch]);
					if (result.exitCode !== 0) {
						const conflict = parseCheckoutConflict(result.stderr);
						if (conflict !== null) {
							// 本地修改将被切换覆盖：结构化错误（code + 冲突文件清单），供前端友好提示
							const err = new Error(`本地修改将被切换覆盖：${conflict.files.join("、")}`);
							Object.assign(err, conflict);
							throw err;
						}
						throw Object.assign(new Error(result.stderr.trim() || "切换分支失败"), { status: 400 });
					}
				}
			});
		},
		async "git/create-branch"(payload) {
			// 创建新分支：默认只建引用、不切换当前分支；payload.switch === true 时创建后切换。
			// 未传 commit 时从当前 HEAD 创建；传入 commit 时基于该提交创建（git graph 右键路径）。
			// 分支名与提交 id 均经严格校验 + 重名预检；subprocess 以参数数组执行，无 shell 拼接。
			const branch = sanitizeGitBranch(payload?.branch);
			if (branch === null) throw new Error("缺少合法的分支名");
			const hasCommit = payload?.commit !== undefined && payload?.commit !== null;
			const commit = hasCommit ? sanitizeGitCommit(payload.commit) : null;
			if (hasCommit && commit === null) throw new Error("缺少合法的提交 id");
			const shouldSwitch = payload?.switch === true;
			return withGitWrite(ctx, payload, async (subprocess, cwd) => {
				const raw = await runGit(subprocess, cwd, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]);
				const list = parseBranchList(raw.stdout);
				if (list.includes(branch)) throw new Error(`分支「${branch}」已存在`);
				if (shouldSwitch) {
					const result = await runGitWrite(subprocess, cwd, commit === null ? ["checkout", "-b", branch] : ["checkout", "-b", branch, commit]);
					if (result.exitCode !== 0) {
						// 本地修改将被切换覆盖：结构化错误（code + 冲突文件清单），与 git/checkout 保持一致
						const conflict = parseCheckoutConflict(result.stderr);
						if (conflict !== null) {
							const err = new Error(`本地修改将被切换覆盖：${conflict.files.join("、")}`);
							Object.assign(err, conflict);
							throw err;
						}
						throw Object.assign(new Error(result.stderr.trim() || "创建分支失败"), { status: 400 });
					}
					return;
				}
				// 不切换时只创建分支引用。空仓库没有可指向的提交，git branch 无法建立新分支；
				// 此时提示用户勾选「切换至新分支」，由 checkout -b 创建并切换。
				if (commit === null) {
					const head = await runGit(subprocess, cwd, ["rev-parse", "--verify", "-q", "HEAD"]);
					if (head.exitCode !== 0) throw Object.assign(new Error("当前仓库还没有提交，无法在不切换的情况下创建分支。请勾选「切换至新分支」后重试。"), { status: 400 });
				}
				const result = await runGitWrite(subprocess, cwd, commit === null ? ["branch", branch] : ["branch", branch, commit]);
				if (result.exitCode !== 0) {
					throw Object.assign(new Error(result.stderr.trim() || "创建分支失败"), { status: 400 });
				}
			});
		},
		async "git/rename-branch"(payload) {
			// 行内重命名本地分支。`git branch -m` 可重命名当前分支及其他工作树已检出的分支；
			// 不切换工作区，目标已存在或原分支不存在时给出明确错误。
			const branch = sanitizeGitBranch(payload?.branch);
			const nextBranch = sanitizeGitBranch(payload?.nextBranch);
			if (branch === null || nextBranch === null) throw new Error("缺少合法的分支名");
			if (branch === nextBranch) throw Object.assign(new Error("新分支名不能与原分支名相同"), { status: 400 });
			return withGitWrite(ctx, payload, async (subprocess, cwd) => {
				const raw = await runGit(subprocess, cwd, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]);
				const list = parseBranchList(raw.stdout);
				const currentRaw = await runGit(subprocess, cwd, ["symbolic-ref", "--short", "-q", "HEAD"]);
				const current = normalizeBranch(currentRaw.stdout);
				if (!list.includes(branch) && current !== branch) throw Object.assign(new Error(`分支「${branch}」不存在`), { status: 404 });
				if (list.includes(nextBranch)) throw Object.assign(new Error(`分支「${nextBranch}」已存在`), { status: 400 });
				const result = await runGitWrite(subprocess, cwd, ["branch", "-m", branch, nextBranch]);
				if (result.exitCode !== 0) {
					throw Object.assign(new Error(result.stderr.trim() || "重命名分支失败"), { status: 400 });
				}
			});
		},
		async "git/delete-branch"(payload) {
			// v0.22.0：删除本地分支。只做 `git branch -d` 安全删除（有未合并提交时 Git 拒绝），
			// 不做 `-D` 强删；当前所在分支直接拒绝；成功返回 undefined 让 withGitWrite 重拍快照。
			const branch = sanitizeGitBranch(payload?.branch);
			if (branch === null) throw new Error("缺少合法的分支名");
			return withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				if (before.branch === branch) throw Object.assign(new Error("不能删除当前所在的分支"), { status: 400 });
				const raw = await runGit(subprocess, cwd, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]);
				const list = parseBranchList(raw.stdout);
				if (!list.includes(branch)) throw Object.assign(new Error(`分支「${branch}」不存在`), { status: 404 });
				const result = await runGitWrite(subprocess, cwd, ["branch", "-d", branch]);
				if (result.exitCode !== 0) {
					throw Object.assign(new Error(result.stderr.trim() || "删除分支失败"), { status: 400 });
				}
			});
		},
		async "git/merge-commit"(payload) {
			// v0.28.1：Git graph 提交右键菜单的「合并至「当前分支」」；将指定提交并入当前分支。
			// 冲突后收集文件清单并自动回滚（HUD 无冲突解决编辑器）；已包含时返回 upToDate。
			const commit = sanitizeGitCommit(payload?.commit);
			if (commit === null) throw new Error("缺少合法的提交 id");
			let upToDate = false;
			const snapshot = await withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				// --no-edit：subprocess 无 TTY，禁止进入交互式合并信息编辑器
				if (await gitOperationInProgress(subprocess, cwd)) throw resetEligibilityError("operation-in-progress");
				const result = await runGitWrite(subprocess, cwd, ["merge", "--no-edit", commit]);
				if (result.exitCode === 0) {
					if (/already up to date/i.test(`${result.stdout}\n${result.stderr}`)) upToDate = true;
					return;
				}
				const local = parseMergeLocalChanges(result.stderr);
				if (local !== null) {
					const err = new Error(`本地修改将被合并覆盖：${local.files.join("、")}`);
					Object.assign(err, local);
					throw err;
				}
				// Git 会把冲突说明写入 stdout；两个输出通道都检查，避免漏掉自动回滚。
				const mergeOutput = `${result.stdout}\n${result.stderr}`;
				if (await gitRefExists(subprocess, cwd, "MERGE_HEAD")) {
					// 冲突：先收集文件清单，再自动回滚恢复操作前状态
					let files = [];
					try {
						const unmerged = await runGit(subprocess, cwd, ["diff", "--name-only", "--diff-filter=U", "-z"]);
						files = unmerged.stdout.split("\0").filter(Boolean);
					} catch { /* diff 失败时用 stderr 兜底 */ }
					if (files.length === 0) files = parseMergeConflictFiles(mergeOutput);
					const abort = await runGitWrite(subprocess, cwd, ["merge", "--abort"]);
					if (abort.exitCode !== 0) {
						throw Object.assign(new Error(`合并冲突，自动回滚失败，请检查仓库状态：${abort.stderr.trim() || abort.stdout.trim()}`), { code: "merge-abort-failed", files, status: 409 });
					}
					const err = new Error(`合并冲突已自动回滚：${files.length === 0 ? "（无法列出冲突文件）" : files.join("、")}`);
					Object.assign(err, { code: "merge-conflict", files });
					throw err;
				}
				throw Object.assign(new Error(result.stderr.trim() || "合并失败"), { status: 400 });
			});
			return { ...snapshot, upToDate };
		},
		async "git/cherry-pick"(payload) {
			// v0.29.0：Git graph 提交右键菜单的 cherry pick；将指定提交应用到当前本地分支。
			// 冲突或空改动时清理操作状态并回滚，合并提交与缺失提交在执行前拒绝。
			const commit = sanitizeGitCommit(payload?.commit);
			if (commit === null) throw Object.assign(new Error("缺少合法的提交 id"), { status: 400 });
			let empty = false;
			const snapshot = await withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				if (before.branch === null) throw Object.assign(new Error("当前未检出本地分支，无法执行此操作"), { code: "detached-head", status: 409 });
				if (await gitOperationInProgress(subprocess, cwd)) throw resetEligibilityError("operation-in-progress");
				await inspectGitCommitForOperation(subprocess, cwd, commit);
				const result = await runGitWrite(subprocess, cwd, ["cherry-pick", commit]);
				if (result.exitCode !== 0) {
					const failure = await handleGitCommitOperationFailure(subprocess, cwd, "cherry-pick", result);
					if (failure?.empty === true) empty = true;
				}
			});
			return { ...snapshot, empty };
		},
		async "git/revert"(payload) {
			// v0.29.0：Git graph 提交右键菜单的 git revert；对所选提交生成反向提交。
			// --no-edit 避免进入编辑器；冲突或空改动时清理 REVERT_HEAD 并自动回滚。
			const commit = sanitizeGitCommit(payload?.commit);
			if (commit === null) throw Object.assign(new Error("缺少合法的提交 id"), { status: 400 });
			let empty = false;
			const snapshot = await withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				if (before.branch === null) throw Object.assign(new Error("当前未检出本地分支，无法执行此操作"), { code: "detached-head", status: 409 });
				if (await gitOperationInProgress(subprocess, cwd)) throw resetEligibilityError("operation-in-progress");
				await inspectGitCommitForOperation(subprocess, cwd, commit);
				const result = await runGitWrite(subprocess, cwd, ["revert", "--no-edit", commit]);
				if (result.exitCode !== 0) {
					const failure = await handleGitCommitOperationFailure(subprocess, cwd, "revert", result);
					if (failure?.empty === true) empty = true;
				}
			});
			return { ...snapshot, empty };
		},
		/**
		 * v0.21.2：「产物」模块 —— 只列**本会话**产生、且当前仍存在的文件。
		 * v0.21.3：本会话的子会话（子代理）写出的同类文件同样列入；分支会话沿用来源会话的
		 * 子代理产物。
		 * v0.21.4：唯一证据是 durable 的 `write`/`edit` 工具调用（`tool/call` 事件，
		 * 重启 DSH 后仍可重建）。不再读取 `workspaceChanges` 每轮摘要——那是整仓工作树
		 * 的轮初/轮末 diff，同工作区其它会话或用户自己的改动会被算进本会话产物。
		 * v0.21.5：官方 `present` 声明的交付文件（`files[].path`）同样列入。
		 * v0.23.0：接受本会话的「手动添加」条目（manual）与「已删除」隐藏表（hidden），
		 * 手动条目不受监控格式限制；响应回传 manualAdd/revived/missing。
		 * 不扫描工作区；子会话路径必须落在主会话工作区内。
		 */
		async "outputs"(payload) {
			const sessionId = sanitizeSessionId(payload?.sessionId);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const sessions = ctx.get("sessions");
			// v0.23.2：会话可能存在于磁盘但尚未装回 live 表（web 刷新/宿主卸载后），
			// 用 sessionQuery 冷读兜底；快照里的 header/events 对 live 与冷读同构。
			const snapshot = await readSessionSnapshot(ctx, sessionId);
			if (snapshot === null) throw Object.assign(new Error("找不到会话"), { status: 404 });
			const session = snapshot.session;
			const sessionHeader = snapshot.header;
			const events = snapshot.events;
			const inheritedEventCount = snapshot.inheritedEventCount;
			// v0.22.0：上限与监控格式都来自「产物」模块设置（与「用量」「便笺」同一份 host settings）。
			const outputSettings = currentOutputSettings();
			// v0.23.0：手动条目与隐藏表来自浏览器 localStorage（按会话），宿主只做收敛与校验。
			const manual = normalizeManualOutputEntries(payload?.manual);
			const hidden = normalizeOutputHidden(payload?.hidden);
			const emptyResponse = {
				supported: true,
				limit: outputSettings.maxCount,
				cwd: "",
				total: 0,
				files: [],
				truncated: false,
				stats: 0,
				manualAdd: outputSettings.manualAdd,
				revived: [],
				missing: [],
				manualCount: manual.length,
			};
			// 监控格式为空且没有手动条目 = 不监控任何文件：直接回空列表，省掉事件扫描与 stat。
			// v0.23.0：有手动条目时不得短路（否则清空监控格式后手动文件会消失）。
			if (outputSettings.extensions.length === 0 && manual.length === 0) return emptyResponse;
			// 没有工作区记录的会话（罕见）按“空列表”处理，避免模块因 400 静默消失。
			let cwd;
			try {
				cwd = await resolveGitCwd(ctx, sessions, sessionId, cwdHintOf(payload) || (typeof sessionHeader?.cwd === "string" ? sessionHeader.cwd : ""), undefined, workingDirectoryFromEvents(sessionHeader, events));
			} catch {
				return emptyResponse;
			}
			// v0.21.3：分支会话的继承前缀属于来源会话的历史——认出来源后，来源会话的
			// 子代理产物也一并收录（只认 durable write/edit，v0.21.4 起不再读每轮摘要）。
			// 子代理会话（header.parentSession）不走这条：它的前缀就是父会话对话，
			// 再带上父会话的其它子代理反而会混进兄弟会话的产物。
			const isSubagentChild = typeof sessionHeader?.parentSession === "string" && sessionHeader.parentSession !== "";
			const inherited = !isSubagentChild && Number.isSafeInteger(inheritedEventCount) ? inheritedEventCount : 0;
			const fork = inherited > 0 ? await identifyForkSource(ctx, sessionId, session, events, inherited) : null;
			// 主会话只取 durable 的 write/edit，v0.21.3 起再追加子会话的同类证据。
			const sources = await subagentOutputSources(ctx, sessionId, cwd, events);
			if (fork !== null) {
				// 来源会话的子代理同样是这段历史的一部分（例如「交接」子代理写的文档）。
				const forkLive = fork.live ? sessions?.get?.(fork.id) : undefined;
				const forkEvents = forkLive !== undefined && forkLive !== null && typeof forkLive.snapshotEvents === "function"
					? forkLive.snapshotEvents()
					: [];
				const seen = new Set(sources.map((source) => source.sessionId));
				for (const source of await subagentOutputSources(ctx, fork.id, cwd, forkEvents)) {
					if (seen.has(source.sessionId)) continue;
					seen.add(source.sessionId);
					sources.push(source);
				}
			}
			// v0.23.0：一次 stat 同时拿存在性与 mtime（排序用），同路径只查一次。
			const statCache = new Map();
			const lookup = async (path) => {
				if (statCache.has(path)) return statCache.get(path);
				let result = { present: false, mtime: 0 };
				try {
					const info = await stat(join(cwd, path));
					if (info.isFile()) result = { present: true, mtime: Number.isFinite(info.mtimeMs) ? Math.trunc(info.mtimeMs) : 0 };
				} catch { /* 文件已不存在：保留默认 */ }
				statCache.set(path, result);
				return result;
			};
			const collected = await collectOutputs({
				sessionId,
				cwd,
				events,
				sources,
				// v0.22.0：上限与白名单都取用户设置（空数组且无手动条目已在上面短路）。
				limit: outputSettings.maxCount,
				extensions: outputSettings.extensions,
				manual,
				hidden,
				lookup,
			});
			return {
				supported: true,
				limit: outputSettings.maxCount,
				cwd,
				total: collected.total,
				// v0.21.0：附带绝对路径供产物右键「复制文件绝对路径」使用（Host 侧按平台分隔符拼接）。
				files: collected.files.map((file) => {
					const absolutePath = join(cwd, file.path);
					// 官方 Office 读取器直接用资源中的路径访问文件，不能传工作区相对路径。
					const address = /\.(?:docx?|xlsx?|pptx?)$/i.test(file.path)
						? sessionFileAddress(sessionId, absolutePath) : file.address;
					return { ...file, absolutePath, address };
				}),
				truncated: collected.truncated,
				stats: collected.stats,
				// v0.23.0：模块头「添加文件」入口、重现与手动条目清理线索。
				manualAdd: outputSettings.manualAdd,
				revived: collected.revived,
				missing: collected.missing,
				manualCount: manual.length,
				// v0.21.3：分支会话回报来源 id，便于排查「分支后产物是否连着」。
				forkSource: fork === null ? null : fork.id,
			};
		},
		/**
		 * v0.23.0：「产物」模块手动添加文件前的路径校验。
		 *
		 * 相对路径以会话工作区为根，绝对路径也接受（必须落在工作区内）；
		 * 用 realpath 解析符号链接后再做围栏，目录/不存在/越界分别返回错误码，
		 * 由前端展示行内提示（工作区外额外红点 + 浅红背景）。
		 */
		async "outputs/resolve"(payload) {
			const sessionId = sanitizeSessionId(payload?.sessionId);
			if (sessionId === null) throw Object.assign(new Error("缺少合法的会话 id"), { status: 400, code: "invalid" });
			const rawPath = payload?.path;
			if (typeof rawPath !== "string" || rawPath.trim() === "" || rawPath.length > 4096) {
				throw Object.assign(new Error("缺少合法的文件路径"), { status: 400, code: "invalid" });
			}
			const sessions = ctx.get("sessions");
			if (sessions === undefined || typeof sessions.get !== "function") {
				throw Object.assign(new Error("会话服务不可用"), { status: 503, code: "unavailable" });
			}
			const cwd = await resolveGitCwd(ctx, sessions, sessionId, cwdHintOf(payload));
			let root;
			try { root = await realpath(cwd); } catch {
				throw Object.assign(new Error("工作区目录不存在"), { status: 404, code: "missing" });
			}
			const resolved = await resolveWorkspaceOutputPath(root, rawPath);
			return { ok: true, ...resolved };
		},
		async "subagents"(payload) {
			const sessionId = sanitizeSessionId(payload?.sessionId);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const subagents = ctx.get("subagents");
			if (subagents === undefined) throw Object.assign(new Error("子代理服务不可用"), { status: 503 });
			const entries = await subagents.listDescendants(sessionId);
			// v0.23.2：父会话快照用于读取 durable 的 subagent-settled 结束原因（历史会话同样可用）。
			const snapshot = await readSessionSnapshot(ctx, sessionId);
			const ownEvents = snapshot === null ? [] : ownSessionEvents(snapshot.events, snapshot.inheritedEventCount);
			const settled = subagentSettlementReasons(ownEvents);
			const timesByParent = new Map([[sessionId, subagentCreationTimes(ownEvents)]]);
			const children = [];
			for (const entry of entries) {
				if (entry.kind !== "child") continue;
				const parentId = entry.parentId ?? sessionId;
				let createdAt = entry.createdAt;
				if (!Number.isFinite(createdAt)) {
					if (!timesByParent.has(parentId)) {
						const parent = await readSessionSnapshot(ctx, parentId);
						const events = parent === null ? [] : ownSessionEvents(parent.events, parent.inheritedEventCount);
						timesByParent.set(parentId, subagentCreationTimes(events));
					}
					createdAt = timesByParent.get(parentId)?.get(entry.id);
				}
				children.push({
					id: entry.id,
					mode: entry.mode,
					activity: entry.activity,
					depth: entry.depth,
					parentId: entry.parentId,
					createdAt,
					label: entry.label ?? null,
					// v0.23.2：失败标签的数据源；旧客户端忽略该字段。
					status: await subagentStatusOfEntry(ctx, entry, settled),
				});
			}
			// v0.25.2：把仍登记为活动的交接子代理 id 一并下发，客户端据此显示专用状态并排除普通子代理计数。
			reconcileHandoffs(sessionId, children);
			return { entries: children, handoffSubagentIds: activeHandoffIds(sessionId) };
		},
		/**
		 * v0.23.2：当前会话的失败状态（会话模块标题行红色「失败」标签的数据源）。
		 * 只读最近一次回合的结束原因；新回合开始即清除。冷会话走持久化日志，历史会话同样可用。
		 * v0.25.1：同时返回最近一次 turn/start 的时间与宿主当前时间，客户端据此脱离时钟偏差
		 * 计算「当前任务已执行时间」，并在本地每秒刷新。
		 * v0.25.3：同时下发宿主跟踪的压缩态，供客户端在缺少实时事件窗口能力时降级展示「压缩中」。
		 */
		async "session/failure"(payload) {
			const sessionId = sanitizeSessionId(payload?.sessionId);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const liveSession = ctx.get("sessions")?.get?.(sessionId);
			// 冷会话没有实时事件流，不能从历史里未配对的标记推断正在压缩。
			const compacting = liveSession !== undefined && liveSession !== null && compactingOfSession(liveSession, sessionId) === true;
			const snapshot = await readSessionSnapshot(ctx, sessionId);
			if (snapshot === null) return { failed: false, at: null, missing: true, turnEndReason: null, turnStartedAt: null, now: Date.now(), compacting };
			const ownEvents = ownSessionEvents(snapshot.events, snapshot.inheritedEventCount);
			return {
				...sessionTurnOutcomeOf(ownEvents),
				turnStartedAt: sessionLastTurnStartedAt(ownEvents),
				now: Date.now(),
				compacting,
			};
		},
		async "mcp"(payload) {
			// v0.25.0：合并「已安装官方连接器」与「自定义 MCP 配置行（mcp-manager/server 与旧 mcp-client）」。
			const language = typeof payload?.language === "string" ? payload.language : "en";
			return mcpSnapshotOf(ctx, language);
		},
		async "mcp/toggle"(payload) {
			// v0.25.0：kind === "connector" 时启停官方连接器 bundle（白名单包名）；否则启停自定义 MCP 行。
			if (payload?.kind === "connector") return toggleConnectorBundle(ctx, payload);
			return toggleMcpServer(ctx, payload);
		},
		async "plugins"(payload) {
			const language = typeof payload?.language === "string" ? payload.language : "en";
			return pluginsSnapshotOf(language);
		},
		async "plugins/toggle"(payload) {
			const name = typeof payload?.name === "string" ? payload.name : "";
			if (name === "") throw Object.assign(new Error("缺少插件名"), { status: 400 });
			if (name === SELF_PLUGIN_NAME) throw Object.assign(new Error("本插件不能在模块中关闭"), { status: 400, code: "self-forbidden" });
			const manager = ctx.get("pluginManager");
			if (manager === undefined || manager === null) throw Object.assign(new Error("插件管理器服务不可用"), { status: 503 });
			const enabled = payload?.enabled === true;
			let result;
			try { result = await manager.setBundleEnabled(name, enabled); } catch (error) { throw Object.assign(new Error(error instanceof Error ? error.message : "插件启停失败"), { status: 502 }); }
			if (result === null || typeof result !== "object" || result.application === "failed" || result.application === "cancelled") {
				throw Object.assign(new Error(typeof result?.error === "string" && result.error !== "" ? result.error : "插件启停失败"), { status: 409, code: "toggle-failed" });
			}
			// 成功后回传完整快照：客户端据此一次性替换列表/计数，避免开关回滚与轮询竞态。
			const language = typeof payload?.language === "string" ? payload.language : "en";
			return {
				...(await pluginsSnapshotOf(language)),
				changed: result.changed === true,
				needRestart: result.application === "restart-required",
				application: result.application,
			};
		},
		async "usage/account"(payload) {
			// 官方账户余额兜底：未装 dsh-account-usage 时「用量」模块仍可展示 DeepSeek 余额。
			return readAccountBalance(ctx, payload);
		},
		async "plans"(payload) {
			const sessionId = sanitizeSessionId(payload?.sessionId);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const sessions = ctx.get("sessions");
			if (sessions === undefined) throw Object.assign(new Error("会话服务不可用"), { status: 503 });
			const session = sessions.get(sessionId);
			if (session === undefined) throw Object.assign(new Error(`找不到会话 ${sessionId}`), { status: 404 });
			return { plans: scanPlanEvents(typeof session.snapshotEvents === "function" ? session.snapshotEvents() : session.events) };
		},
		async "git/stage"(payload) {
			const { paths } = sanitizeGitPaths(payload);
			return withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				// v0.21.0：支持单路径与文件树文件夹的批量路径。
				for (const path of paths) fileOfSnapshot(before, path);
				await writeGitIndexPaths(subprocess, cwd, ["add"], paths, "暂存失败");
			}, { fromRoot: true, paths: paths.length === 1 ? paths : [] });
		},
		async "git/unstage"(payload) {
			const { paths } = sanitizeGitPaths(payload);
			// 路径过滤会让 Git 将重命名拆成单侧新增，必须读取完整索引视图。
			return withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				// v0.21.0：支持单路径与文件树文件夹的批量路径。
				const files = paths.map((path) => {
					const file = fileOfSnapshot(before, path);
					if (file.staged !== true) throw Object.assign(new Error(`文件「${path}」不在暂存区`), { status: 400 });
					return file;
				});
				// 用 reset 而非 restore --staged：仓库尚无提交（unborn HEAD）时 restore --staged
				// 会报 “fatal: could not resolve HEAD”，而 reset 在两种仓库中语义一致（新增文件
				// 移出暂存区后回到未跟踪状态）。
				await writeGitIndexPaths(subprocess, cwd, ["reset", "-q"], stagedGitPaths(files), "移除暂存失败");
			}, { fromRoot: true, untracked: "-uno" });
		},
		async "git/stage-all"(payload) {
			return withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				const targets = before.files.filter((file) => file.unstaged === true).map((file) => file.path);
				if (targets.length === 0) throw Object.assign(new Error("当前没有未暂存的变更"), { status: 400 });
				await writeGitIndexPaths(subprocess, cwd, ["add"], targets, "暂存失败");
			}, { fromRoot: true });
		},
		async "git/unstage-all"(payload) {
			return withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				const targets = stagedGitPaths(before.files.filter((file) => file.staged === true));
				if (targets.length === 0) throw Object.assign(new Error("当前没有已暂存的变更"), { status: 400 });
				await writeGitIndexPaths(subprocess, cwd, ["reset", "-q"], targets, "移除暂存失败");
			}, { fromRoot: true, untracked: "-uno" });
		},
		async "git/revert-file"(payload) {
			const { paths, batch } = sanitizeGitPaths(payload);
			const expected = batch ? payload.revertRevisions : [payload.revertRevision];
			if (!Array.isArray(expected) || expected.length !== paths.length || expected.some((item) => typeof item !== "string")) {
				throw revertConfirmationRequired();
			}
			return withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				// 同一路径可能同时有已暂存删除和未跟踪新文件。只选工作区条目，整组校验通过后才执行。
				const changes = new Map(before.files.filter((file) => file.unstaged).map((file) => [file.path, file]));
				const files = paths.map((path) => changes.get(path));
				const revisions = await currentRevertRevisions(before, files);
				revisions.forEach((revision, index) => checkRevertRevision(expected[index], revision));
				// 单文件撤销：intent-to-add/未跟踪/目录/已跟踪分别处理，并校验删除是否真的生效
				const { skipped } = await revertEntries(subprocess, cwd, files);
				if (skipped.length === 0) return undefined;
				if (batch) {
					// 文件夹/批量撤销：部分失败时不整体报错，回传被跳过的条目由客户端提示（与 revert-all 一致）。
					return { skippedRevert: skipped.map((item) => item.path) };
				}
				const path = paths[0];
				const message = skipped[0].reason === "nested-repository"
					? `「${path}」是嵌套仓库或子模块目录，无法通过 revert 删除，请手动处理。`
					: `「${path}」删除失败（可能被占用、只读或无权限），请手动处理。`;
				throw Object.assign(new Error(message), { status: 409 });
			}, { fromRoot: true });
		},
		async "git/revert-all"(payload) {
			if (typeof payload.revertRevision !== "string") throw revertConfirmationRequired();
			return withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				const revisions = await currentRevertRevisions(before, before.files);
				checkRevertRevision(payload.revertRevision, gitRevertRevision(revisions));
				const unstaged = before.files.filter((file) => file.unstaged === true);
				if (unstaged.length === 0) {
					throw Object.assign(new Error("当前没有可撤销的未暂存变更"), { status: 400 });
				}
				const { skipped } = await revertEntries(subprocess, cwd, unstaged);
				if (skipped.length === unstaged.length) {
					// 全部条目都无法撤销（例如只剩嵌套仓库目录）：明确失败，而不是返回「已撤销」的假成功
					const list = skipped.map((item) => item.path).join("、");
					throw Object.assign(new Error(`以下条目无法通过 revert 撤销（嵌套仓库/子模块或权限限制）：${list}；请手动处理。`), { status: 409 });
				}
				// 部分成功：正常返回新快照，并把被跳过的条目透传给客户端做警告提示
				return skipped.length === 0 ? undefined : { skippedRevert: skipped.map((item) => item.path) };
			}, { fromRoot: true });
		},
		/**
		 * v0.21.1：把变更文件/文件夹加入仓库根的 .gitignore。
		 * 只追加规则、不碰索引（不执行 git rm --cached）：未跟踪文件立即生效，
		 * 已被跟踪/已暂存的文件仍会继续被跟踪，响应里的 tracked 交给客户端提示用户手动处理。
		 * 仓库没有 .gitignore 时按通用模板新建，再把本次规则追加到末尾。
		 */
		async "git/ignore"(payload) {
			const isDir = payload?.kind === "dir";
			// 目录条目在状态里可能带尾斜杠，按锚定范围读取该目录的变更。
			const path = sanitizeGitPath(payload?.path).replace(/\/+$/, "");
			if (path === "") throw Object.assign(new Error("缺少合法的文件路径"), { status: 400 });
			if (path.split("/").includes("..")) throw Object.assign(new Error("非法的文件路径"), { status: 400 });
			return withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				const { root } = before;
				// 快照里的路径是 porcelain 输出的**仓库根相对**路径（git 的 porcelain 格式恒定如此，
				// 与工作目录无关），因此直接相对仓库根解析，不要相对会话 cwd。
				const absolute = resolvePath(root, path);
				const relativePath = relative(root, absolute).split(sep).join("/");
				if (relativePath === "" || relativePath === ".." || relativePath.startsWith("../") || isAbsolute(relativePath)) {
					throw Object.assign(new Error(`「${path}」不在当前 git 仓库内`), { status: 400 });
				}
				// 先读 .gitignore 并判断是否已有等价规则：重复点击（文件已被忽略、已不在变更列表）
				// 也要能安静地回「已在 .gitignore 中」，而不是报错。
				const gitignorePath = join(root, ".gitignore");
				let existing = "";
				let created = false;
				try {
					existing = await readFile(gitignorePath, "utf8");
				} catch (error) {
					if (error?.code !== "ENOENT") {
						throw Object.assign(new Error(`读取 .gitignore 失败：${error?.message ?? String(error)}`), { status: 400 });
					}
					created = true;
				}
				const rule = gitignoreRuleFor(relativePath, isDir, { pathSeparator: "/" });
				if (!rule) throw Object.assign(new Error("该文件名无法写入 .gitignore"), { status: 400 });
				const merged = created ? null : mergeGitignore(existing, rule);
				// 只允许对当前变更列表里真实存在的条目操作，避免写入任意路径
				const inside = isDir
					? before.files.filter((file) => file.path === `${path}/` || file.path.startsWith(`${path}/`))
					: before.files.filter((file) => file.path === path);
				const tracked = inside.some((file) => file.status !== "?" || file.intentToAdd === true);
				const checkPath = `./${relativePath}${isDir ? "/" : ""}`;
				if (merged?.duplicate || relativePath.includes("/")) {
					// verbose 同时报告最后匹配的规则来源和反选。子目录的反选优先级更高，追加根规则也无效。
					const match = await runGit(subprocess, root, ["check-ignore", "-v", "--no-index", "--", checkPath]);
					const nested = /^[^\t]+\/\.gitignore"?:\d+:!/u.test(match.stdout);
					const rootNegation = /^\.gitignore:\d+:!/u.test(match.stdout);
					if ((nested && inside.length > 0) || (merged?.duplicate && !rootNegation)) {
						const verified = match.exitCode === 0 && !match.truncated && !/^[^\t]+?:\d+:!/u.test(match.stdout);
						return {
							ignore: { path: relativePath, rule, gitignorePath: ".gitignore", created: false,
								duplicate: merged?.duplicate === true, verified, tracked, ...(nested ? { conflict: "nested-negation" } : {}) },
						};
					}
				}
				if (inside.length === 0) {
					throw Object.assign(new Error(isDir ? `文件夹「${path}」当前没有变更文件` : `文件「${path}」不在当前变更列表`), { status: 400 });
				}
				// 仅在根文件内确有后续反选时，再次追加同一规则才会生效。
				const nextText = merged === null ? buildGitignoreTemplate(rule)
					: merged.duplicate ? mergeGitignore(existing, rule, { forceAppend: true }).text : merged.text;
				await atomicWrite(gitignorePath, nextText, created ? null : existing);
				// 自检规则是否被 git 认可：--no-index 让已跟踪文件也参与匹配，仅用于回报不阻断成功
				// 在仓库根下校验，避免会话 cwd 是子目录时把相对路径解析到错误位置
				const check = await runGit(subprocess, root, ["check-ignore", "-q", "--no-index", "--", checkPath]).catch(() => null);
				const verified = check?.exitCode === 0;
				return {
					ignore: { path: relativePath, rule, gitignorePath: ".gitignore", created, duplicate: false, verified, tracked },
				};
			}, { fromRoot: true, paths: [path] });
		},
		async "git/commit"(payload) {
			return withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				if (!before.files.some((file) => file.staged === true)) throw Object.assign(new Error("暂存区没有可提交的变更"), { status: 400 });
				const raw = payload?.message;
				if (typeof raw !== "string") throw new Error("缺少提交信息");
				// 提交信息支持多行（标题 + 空行 + 正文）：Git 原生接受包含换行的 -m 参数。
				// 统一换行为 LF，避免 Windows 端传入的 CRLF 在提交对象里残留 \r。
				const message = raw.replace(/\r\n?/g, "\n").trim();
				if (message === "") throw new Error("提交信息不能为空");
				if (message.length > 2000) throw new Error("提交信息过长（上限 2000 字符）");
				const result = await runGitWrite(subprocess, cwd, ["commit", "-m", message]);
				if (result.exitCode !== 0) throw Object.assign(new Error(result.stderr.trim() || "提交失败"), { status: 400 });
			}, { untracked: "-uno" });
		},
		async "git/amend-commit"(payload) {
			return withGitWrite(ctx, payload, async (subprocess, cwd, before) => {
				if (!before.files.some((file) => file.staged === true)) {
					throw Object.assign(new Error("暂存区没有可加入上次提交的变更"), { status: 400, code: "amend-empty-staged" });
				}
				if (!before.head) {
					throw Object.assign(new Error("当前分支还没有提交，无法修订上次提交"), { status: 409, code: "amend-no-head" });
				}
				// 固定保留上次提交信息：不接收也不使用客户端草稿，只把当前暂存区并入 HEAD。
				const result = await runGitWrite(subprocess, cwd, ["commit", "--amend", "--no-edit"]);
				if (result.exitCode !== 0) {
					throw Object.assign(new Error(result.stderr.trim() || "修订上次提交失败"), { status: 400, code: "amend-failed" });
				}
			}, { untracked: "-uno" });
		},
		async "git/commit-ai"(payload, signal) {
			const sessionId = gitSessionIdOf(payload);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const sessions = ctx.get("sessions");
			const subprocess = ctx.get("subprocess");
			if (sessions === undefined) throw Object.assign(new Error("会话服务不可用"), { status: 503 });
			if (subprocess === undefined) throw Object.assign(new Error("命令执行服务不可用"), { status: 503 });
			const cwd = await resolveGitCwd(ctx, sessions, sessionId, cwdHintOf(payload), payload.workspaceId);
			// v0.20.0：使用用户在 commit 弹窗里保存的提示词（空字符串 = 内置默认模板）。
			return await generateCommitMessage(ctx, subprocess, cwd, sessionId, currentCommitPrompt(), signal, currentCommitAiSelection());
		},
		/**
		 * v0.20.0：「AI 生成提示词」读取与保存（Git commit 弹窗使用）。
		 * 请求体不含 prompt 字段 → 读取；含字符串 prompt → 保存（空字符串表示恢复默认）。
		 * @returns {{ default: string, custom: string, persistent: boolean }}
		 */
		async "git/prompt"(payload) {
			const hasPrompt = payload !== null && payload !== undefined && Object.prototype.hasOwnProperty.call(payload, "prompt");
			if (!hasPrompt) {
				return { default: DEFAULT_COMMIT_PROMPT, custom: currentCommitPrompt(), persistent: settingsScope !== null };
			}
			const requested = payload?.prompt;
			if (typeof requested !== "string") throw new Error("缺少合法的提示词内容");
			const next = normalizeCommitPrompt(requested);
			if (settingsScope === null) {
				memoryCommitPrompt = next;
				return { default: DEFAULT_COMMIT_PROMPT, custom: next, persistent: false };
			}
			// 与 settingsHandler 一致：写入时带上全部设置字段，避免宿主 settings.update 的
			// 「整体替换 vs 合并」语义差异把其它设置清空。
			const current = normalizeSettings(settingsScope.get());
			await settingsScope.update({
				modules: current.modules,
				usage: current.usage,
				context: current.context,
				order: current.order,
				pinned: current.pinned,
				panel: current.panel,
				commitPrompt: next,
				commitAi: current.commitAi,
				handoffPrompt: current.handoffPrompt,
				handoffReadPrompt: current.handoffReadPrompt,
				note: current.note,
				git: current.git,
				plans: current.plans,
				outputs: current.outputs,
				plugins: current.plugins,
				mcp: current.mcp,
			});
			return { default: DEFAULT_COMMIT_PROMPT, custom: next, persistent: true };
		},
		/**
		 * v0.28.1：读取或保存生成提交信息使用的模型与思考等级（Git commit 弹窗设置项）。
		 * 请求体不含选择字段 → 读取；含 provider/model/reasoningEffort → 校验后保存。
		 */
		async "git/commit-ai-config"(payload) {
			const hasSelection = payload !== null && payload !== undefined
				&& (Object.prototype.hasOwnProperty.call(payload, "provider")
					|| Object.prototype.hasOwnProperty.call(payload, "model")
					|| Object.prototype.hasOwnProperty.call(payload, "reasoningEffort"));
			if (!hasSelection) {
				return { ...currentCommitAiSelection(), persistent: settingsScope !== null };
			}
			const next = sanitizeCommitAiPatch(payload);
			if (next === null) throw Object.assign(new Error("缺少合法的模型设置"), { status: 400, code: "invalid-commit-ai" });
			if (settingsScope === null) {
				memoryCommitAi = next;
				return { ...next, persistent: false };
			}
			// 与 settingsHandler 一致：写入时带上全部设置字段，避免整体替换语义清空其它设置。
			const current = normalizeSettings(settingsScope.get());
			await settingsScope.update({
				modules: current.modules,
				usage: current.usage,
				context: current.context,
				order: current.order,
				pinned: current.pinned,
				panel: current.panel,
				commitPrompt: current.commitPrompt,
				commitAi: next,
				handoffPrompt: current.handoffPrompt,
				handoffReadPrompt: current.handoffReadPrompt,
				note: current.note,
				git: current.git,
				plans: current.plans,
				outputs: current.outputs,
				plugins: current.plugins,
				mcp: current.mcp,
			});
			return { ...next, persistent: true };
		},
		async "compact"(payload) {
			const sessionId = sanitizeSessionId(payload?.sessionId);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const agents = ctx.get("agents");
			if (agents === undefined) throw Object.assign(new Error("代理注册服务不可用"), { status: 503, code: "unavailable" });
			const agent = agents.get(sessionId);
			if (agent === undefined) throw Object.assign(new Error("该会话没有运行中的 agent"), { status: 404, code: "missing" });
			const commands = ctx.get("commands");
			// billion-context（下称 bili）接管压缩时，会把官方 compaction 与 /compact 命令一起禁用，
			// 而它自己又没有“立即压缩”的接口。此时任何手动压缩尝试都只会失败，
			// 所以先判定归属：接管时直接回 bili-managed，由前端给出明确说明，不做无效尝试。
			let hasCompactionService = false;
			try {
				hasCompactionService = ctx.get("compaction") !== undefined;
			} catch {
				hasCompactionService = false;
			}
			const route = decideCompactRoute({
				biliFlag: isBiliCompactionActive(),
				hasCompactionService,
				hasCompactCommand: hasBuiltinCommand(commands, agent, "compact"),
				hasAcpCommand: hasBuiltinCommand(commands, agent, "acp"),
			});
			if (route === "bili") throw Object.assign(new Error(BILI_MANAGED_MESSAGE), { status: 409, code: BILI_MANAGED_CODE });
			if (commands === undefined) throw Object.assign(new Error("命令服务不可用"), { status: 503, code: "unavailable" });
			const controller = new AbortController();
			let result;
			try {
				// 与用户在输入框手动输入 /compact 走完全相同的命令流（含日志与 UI 卡片）
				result = await commands.execute(agent, "/compact", [], controller.signal);
			} catch (error) {
				throw Object.assign(new Error(error instanceof Error ? error.message : String(error)), { status: 500, code: "command-error" });
			}
			if (result === undefined) throw Object.assign(new Error("命令未注册：/compact"), { status: 404, code: "not-found" });
			// dsh-commands 的返回值是 { commandId, result: { kind, text } }，错误结果在 result 里；
			// 旧代码读 result.kind 永远拿到 undefined，会把失败当成功（v0.21.8 修复）。
			const outcome = result?.result;
			if (outcome?.kind === "error") throw Object.assign(new Error(outcome.text ?? "压缩失败"), { status: 409, code: outcome.text?.includes("active compaction") ? "busy" : "command-error" });
			return { ok: true };
		},
		// 仅列举当前会话工作区的交接文档，不接受客户端提供的目录或读取正文。
		async "handoff/list"(payload) {
			const sessionId = sanitizeSessionId(payload?.sessionId);
			let cwd;
			if (sessionId) {
				cwd = await resolveGitCwd(ctx, ctx.get("sessions"), sessionId);
			} else {
				// 无会话的新建页只信任宿主注册的工作区主目录。
				const id = payload?.workspaceId;
				const registry = ctx.get("workspaceRegistry");
				const workspace = typeof id === "string" && id ? registry?.list?.().find(item => item.id === id) : null;
				cwd = workspace && workspaceMainDirectory(registry, workspace);
				if (!cwd || !isAbsolute(cwd)) throw new Error("找不到已登记的工作区");
			}
			try {
				const root = await realpath(cwd);
				const dir = await realpath(join(root, "docs", "handoff"));
				const path = relative(root, dir);
				if (!path || path === ".." || path.startsWith(".." + sep) || isAbsolute(path)) {
					return { missing: true, files: [] };
				}
				const entries = await readdir(dir, { withFileTypes: true });
				// v0.29.0：按文件创建时间倒序（最新创建的在最上方）；创建时间不可用时退回修改时间。
				const documents = entries.filter(entry => entry.isFile() && /\.(?:md|markdown)$/iu.test(entry.name));
				const stats = await Promise.all(documents.map(async (entry) => {
					try {
						const info = await stat(join(dir, entry.name), { bigint: true });
						return { name: entry.name, birthtimeNs: info.birthtimeNs, mtimeNs: info.mtimeNs };
					} catch {
						return { name: entry.name, birthtimeNs: 0n, mtimeNs: 0n };
					}
				}));
				const files = sortHandoffDocuments(stats).map(item => item.name);
				return { missing: false, files };
			} catch (error) {
				if (error?.code === "ENOENT" || error?.code === "ENOTDIR") return { missing: true, files: [] };
				throw error;
			}
		},

		/**
		 * v0.21.2：为当前会话开启一个 fork 子代理，用它生成交接文档。
		 * 口径：
		 *  - provider 固定 fork：子代理继承本会话**已完成轮次**的日志，因此真能读到会话内容
		 *    （spawn 子代理看不到会话，不能用来写交接文档，故不降级）；
		 *  - delivery 固定 caller：完成后不向主会话投递结果消息（静默完成）；
		 *  - 沿用当前会话的模型与思考等级（fork 默认继承路由，不做模型预检）。
		 * @param {{ sessionId?: string, label?: string, language?: string, guidance?: string }} payload 会话 id、子代理显示名、界面语言与可选引导提示词
		 * @returns {{ ok: true, subagentId: string }}
		 */
		async "handoff"(payload) {
			const sessionId = sanitizeSessionId(payload?.sessionId);
			if (sessionId === null) throw new Error("缺少合法的会话 id");
			const agents = ctx.get("agents");
			const subagents = ctx.get("subagents");
			if (agents === undefined || agents === null) throw Object.assign(new Error("代理注册服务不可用"), { status: 503, code: "unavailable" });
			if (subagents === undefined || subagents === null || typeof subagents.startActivation !== "function") {
				throw Object.assign(new Error("子代理服务不可用"), { status: 503, code: "unavailable" });
			}
			// 必须是恰好存活的 Agent：DSH 的 startActivation 会用同一对象校验父会话身份。
			const agent = agents.get(sessionId);
			if (agent === undefined) throw Object.assign(new Error("该会话没有运行中的 agent"), { status: 404, code: "missing" });
			if (typeof subagents.getProvider !== "function" || subagents.getProvider("fork") === undefined) {
				throw Object.assign(new Error("当前 DSH 未启用 fork 子代理"), { status: 503, code: "unsupported" });
			}
			const maxDepth = typeof subagents.resolveMaxDepth === "function" ? subagents.resolveMaxDepth() : undefined;
			const label = sanitizeHandoffLabel(payload?.label);
			// 文件名后缀跟随 HUD 界面语言；缺失时回退中文。
			const suffix = handoffSuffixOf(payload?.language);
			/**
			 * DSH 0.2.2-rc.3（桌面端内置）的 `startActivation` 是**扁平**形状：请求字段
			 * （prompt / parent / maxDepth …）直接挂在 spec 上；更新版本把它们收进 `spec.request`。
			 * 这里两种形状同时带上——两侧各读各的字段，互不影响，插件因此不必按 DSH 版本分支。
			 */
			// 在点击交接时固定本地日期，跨午夜完成时提示词与写入校验仍一致。
			const date = formatStyledDate(new Date());
			// v0.27.11：使用设置中保存的自定义提示词；空字符串时回退默认提示词。
			const customPrompt = currentHandoffPrompt();
			const promptSource = customPrompt === "" ? handoffPromptLinesFor(suffix).join("\n\n") : customPrompt;
			// v0.29.0：用户引导作为独立追加块拼接；留空或纯空白只发送基础提示词。
			const guidance = normalizeHandoffGuidance(payload?.guidance);
			const prompt = [{ type: "text", text: composeHandoffPrompt(promptSource, suffix, date, guidance) }];
			// 预留 ID，在 agent/created 阶段就限制本次交接，不能等首轮工具执行后再按名称猜测。
			const reservedId = randomUUID();
			const request = {
				childId: reservedId,
				prompt,
				parent: agent,
				...(maxDepth === undefined ? {} : { maxDepth }),
			};
			const controller = new AbortController();
			let activation;
			let release;
			const stopListening = ctx.on?.("agent/created", ({ agent: child }) => {
				if (child?.id === reservedId && !release) release = configureHandoffChild(ctx, child, date, suffix);
			}, { global: true });
			try {
				activation = await startNamedHandoff(subagents, {
					provider: "fork",
					label,
					...request,
					request,
					signal: controller.signal,
					// 静默完成：caller 投递不回传主会话。
					delivery: "caller",
				});
				// 旧宿主可能自行分配 ID，按实际返回的子会话补装，绝不在父会话上注册。
				if (!release && activation?.childId && activation.childId !== sessionId) {
					const child = agents.get(activation.childId);
					if (child?.id === activation.childId) release = configureHandoffChild(ctx, child, date, suffix);
				}
			} catch (error) {
				release?.();
				// 深度/并发上限、会话不可用等都以 409 回传，由客户端原样展示宿主文案。
				const code = typeof error?.code === "string" ? error.code : "handoff-failed";
				throw Object.assign(new Error(error instanceof Error ? error.message : String(error)), { status: 409, code });
			} finally {
				stopListening?.();
			}
			// v0.25.2：登记成功后即可在后续轮询中持续跟踪；childId 缺失时退回旧字段但无法权威跟踪。
			const subagentId = activation?.childId ?? activation?.name ?? null;
			if (trackHandoff(sessionId, activation, release) === null) release?.();
			return { ok: true, subagentId, handoffSubagentIds: activeHandoffIds(sessionId) };
		},
		/**
		 * v0.27.11：「交接」与「读取交接」提示词的读取与保存。
		 * 请求体不含 target → 读取；含 target（handoff / read）与字符串 prompt → 保存（空字符串表示恢复默认）。
		 * 两项提示词独立于设置页的「恢复默认 / 保存设置」，只通过本接口或提示词二级页面修改。
		 * @returns {{ default: string, handoffPrompt: string, handoffReadPrompt: string, persistent: boolean }}
		 */
		async "handoff/prompt"(payload) {
			const language = typeof payload?.language === "string" ? payload.language : undefined;
			const defaultPrompt = handoffPromptLinesFor(handoffSuffixOf(language)).join("\n\n");
			const hasTarget = payload !== null && payload !== undefined && Object.prototype.hasOwnProperty.call(payload, "target");
			if (!hasTarget) {
				return {
					default: defaultPrompt,
					handoffPrompt: currentHandoffPrompt(),
					handoffReadPrompt: currentHandoffReadPrompt(),
					persistent: settingsScope !== null,
				};
			}
			const target = payload?.target;
			if (target !== "handoff" && target !== "read") throw new Error("缺少合法的提示词类型");
			const requested = payload?.prompt;
			if (typeof requested !== "string") throw new Error("缺少合法的提示词内容");
			const next = normalizeHandoffPrompt(requested);
			if (settingsScope === null) {
				if (target === "handoff") memoryHandoffPrompt = next;
				else memoryHandoffReadPrompt = next;
				return {
					default: defaultPrompt,
					handoffPrompt: currentHandoffPrompt(),
					handoffReadPrompt: currentHandoffReadPrompt(),
					persistent: false,
				};
			}
			// 与 settingsHandler 一致：写入时带上全部设置字段，避免宿主 settings.update 的
			// 「整体替换 vs 合并」语义差异把其它设置清空。
			const current = normalizeSettings(settingsScope.get());
			await settingsScope.update({
				modules: current.modules,
				usage: current.usage,
				context: current.context,
				order: current.order,
				pinned: current.pinned,
				panel: current.panel,
				commitPrompt: current.commitPrompt,
				commitAi: current.commitAi,
				note: current.note,
				git: current.git,
				plans: current.plans,
				outputs: current.outputs,
				plugins: current.plugins,
				mcp: current.mcp,
				handoffPrompt: target === "handoff" ? next : current.handoffPrompt,
				handoffReadPrompt: target === "read" ? next : current.handoffReadPrompt,
			});
			return {
				default: defaultPrompt,
				handoffPrompt: currentHandoffPrompt(),
				handoffReadPrompt: currentHandoffReadPrompt(),
				persistent: true,
			};
		},
		/**
		 * v0.18.1：宿主是否可以把本地目录交给系统文件管理器。
		 * @returns {{ available: boolean, fileManager: string | null }}
		 */
		async "workspace/desktop"() {
			const desktop = ctx.get("desktopFiles");
			const controller = ctx.get("sessionController");
			try {
				const info = desktop?.hostDesktop?.() ?? controller?.workspaceDesktop?.();
				if (info != null) {
					return {
						available: info?.available === true,
						fileManager: typeof info?.fileManager === "string" ? info.fileManager : null,
					};
				}
			} catch { /* 官方探测失败时退回本地推断 */ }
			const subprocess = ctx.get("subprocess");
			return { available: process.platform === "win32" || subprocess != null, fileManager: defaultFileManager() };
		},
		/**
		 * v0.18.1：在工作区目录上打开宿主文件管理器。
		 * v0.22.1：改为**打开目录本身**——此前传 action:"reveal"，官方在 macOS 执行 `open -R`，
		 * 打开的是工作区的父目录并选中它；现在省略 action，官方 `open <dir>` 直接进入工作区目录。
		 * 安全边界：只接受**已注册工作区**的绝对路径（防任意路径探测/打开），命令以 argv 数组执行、不经 shell。
		 * @param {{ path?: string }} payload 工作区目录绝对路径
		 * @returns {{ opened: boolean }}
		 */
		async "workspace/reveal"(payload) {
			const requested = payload?.path;
			if (typeof requested !== "string" || requested.length === 0 || requested.length > 4096) {
				throw Object.assign(new Error("缺少合法的工作区路径"), { status: 400, code: "invalid-path" });
			}
			const registry = ctx.get("workspaceRegistry");
			if (typeof registry?.list !== "function") {
				throw Object.assign(new Error("工作区服务不可用，无法定位目录"), { status: 503, code: "unavailable" });
			}
			// 文件夹菜单与官方面板一样选中目录，旧客户端仍直接进入目录。
			const revealFolder = payload.action === "reveal";
			const resolvedPath = await registeredWorkspacePath(registry, requested, { workspaceId: payload.workspaceId, revealFolder });
			const action = revealFolder ? "select-file" : "open-directory";
			const controller = ctx.get("sessionController");
			if (process.platform !== "win32" && typeof controller?.openWorkspacePath === "function") {
				try {
					await controller.openWorkspacePath({ path: resolvedPath, ...(revealFolder ? { action: "reveal" } : {}) }, new AbortController().signal);
					return { opened: true };
				} catch (error) {
					// 官方原生打开失败时退回平台命令；命令也不可用才把原始原因回给客户端。
					if (await runFileManager(ctx, resolvedPath, action)) return { opened: true };
					throw Object.assign(new Error(error instanceof Error ? error.message : String(error)), { status: 500, code: "reveal-failed" });
				}
			}
			if (await runFileManager(ctx, resolvedPath, action)) return { opened: true };
			throw Object.assign(new Error("宿主环境不支持打开本地文件管理器"), { status: 503, code: "unavailable" });
		},
		/**
		 * v0.21.0：在 Finder/资源管理器中选中「产物」里的一个文件。
		 * 客户端只传工作区相对路径，Host 负责解析到会话 cwd、校验仍在工作区内、必须是文件，
		 * 再走官方 sessionController.openWorkspacePath(action:"reveal")（会选中文件本身）。
		 */
		async "workspace/reveal-file"(payload) {
			const sessionId = gitSessionIdOf(payload);
			if (sessionId === null) throw Object.assign(new Error("缺少合法的会话 id"), { status: 400, code: "invalid-session" });
			const relative = payload?.path;
			if (typeof relative !== "string" || relative.length === 0 || relative.length > 4096) {
				throw Object.assign(new Error("缺少合法的文件路径"), { status: 400, code: "invalid-path" });
			}
			if (/^[\\/]/u.test(relative) || /^[A-Za-z]:[\\/]/u.test(relative) || relative.split(/[\\/]/u).includes("..") || /[\u0000-\u001f\u007f]/u.test(relative)) {
				throw Object.assign(new Error("产物路径必须是工作区内相对路径"), { status: 400, code: "invalid-path" });
			}
			const sessions = ctx.get("sessions");
			if (sessions === undefined || typeof sessions.get !== "function") {
				throw Object.assign(new Error("会话服务不可用"), { status: 503, code: "unavailable" });
			}
			// v0.21.8：不再要求会话必须 live——会话不在宿主表时由 resolveGitCwd 退回已注册工作区路径。
			const cwd = await resolveGitCwd(ctx, sessions, sessionId, cwdHintOf(payload), payload.workspaceId);
			let root;
			try { root = await realpath(cwd); } catch {
				throw Object.assign(new Error("工作区目录不存在"), { status: 404, code: "missing-path" });
			}
			let resolved;
			try { resolved = await realpath(resolvePath(root, relative)); } catch {
				throw Object.assign(new Error("产物文件不存在"), { status: 404, code: "missing-path" });
			}
			if (!isWithinDesktopWorkspace(root, resolved)) {
				throw Object.assign(new Error("只允许定位工作区内的产物文件"), { status: 403, code: "outside-workspace" });
			}
			let info;
			try { info = await stat(resolved); } catch {
				throw Object.assign(new Error("产物文件不存在"), { status: 404, code: "missing-path" });
			}
			if (!info.isFile()) throw Object.assign(new Error("产物路径不是文件"), { status: 400, code: "invalid-path" });
			const controller = ctx.get("sessionController");
			if (process.platform !== "win32" && typeof controller?.openWorkspacePath === "function") {
				try {
					await controller.openWorkspacePath({ path: resolved, action: "reveal" }, new AbortController().signal);
					return { opened: true };
				} catch (error) {
					if (await runFileManager(ctx, resolved, "select-file")) return { opened: true };
					throw Object.assign(new Error(error instanceof Error ? error.message : String(error)), { status: 500, code: "reveal-failed" });
				}
			}
			if (await runFileManager(ctx, resolved, "select-file")) return { opened: true };
			throw Object.assign(new Error("宿主环境不支持打开本地文件管理器"), { status: 503, code: "unavailable" });
		},
		/**
		 * v0.22.0：在文件管理器中定位 Git 树里的文件夹。
		 * 与 workspace/reveal 不同：这里用「会话 + 工作根相对路径」作为入参，realpath 后仍须落在工作根内，
		 * 因此可以定位工作区里的任意子目录（Git 文件夹右键「在文件夹显示」），
		 * 同时保留既有接口「只允许注册工作区根」的语义不变。
		 */
		async "workspace/reveal-dir"(payload) {
			const sessionId = gitSessionIdOf(payload);
			if (sessionId === null) throw Object.assign(new Error("缺少合法的会话 id"), { status: 400, code: "invalid-session" });
			const relative = payload?.path;
			if (typeof relative !== "string" || relative.length === 0 || relative.length > 4096) {
				throw Object.assign(new Error("缺少合法的文件夹路径"), { status: 400, code: "invalid-path" });
			}
			if (/^[\\/]/u.test(relative) || /^[A-Za-z]:[\\/]/u.test(relative) || relative.split(/[\\/]/u).includes("..") || /[\u0000-\u001f\u007f]/u.test(relative)) {
				throw Object.assign(new Error("路径必须是工作区内相对路径"), { status: 400, code: "invalid-path" });
			}
			const sessions = ctx.get("sessions");
			if (sessions === undefined || typeof sessions.get !== "function") {
				throw Object.assign(new Error("会话服务不可用"), { status: 503, code: "unavailable" });
			}
			const cwd = await resolveGitCwd(ctx, sessions, sessionId, cwdHintOf(payload), payload.workspaceId);
			let root;
			try { root = await realpath(cwd); } catch {
				throw Object.assign(new Error("工作区目录不存在"), { status: 404, code: "missing-path" });
			}
			let resolved;
			try { resolved = await realpath(resolvePath(root, relative)); } catch {
				throw Object.assign(new Error("文件夹不存在"), { status: 404, code: "missing-path" });
			}
			if (!isWithinDesktopWorkspace(root, resolved)) {
				throw Object.assign(new Error("只允许显示工作区内的文件夹"), { status: 403, code: "outside-workspace" });
			}
			let info;
			try { info = await stat(resolved); } catch {
				throw Object.assign(new Error("文件夹不存在"), { status: 404, code: "missing-path" });
			}
			if (!info.isDirectory()) throw Object.assign(new Error("路径不是文件夹"), { status: 400, code: "invalid-path" });
			// 定位类动作只做选中，保持 5 秒超时（与 reveal-file 一致）。
			const controller = ctx.get("sessionController");
			if (process.platform !== "win32" && typeof controller?.openWorkspacePath === "function") {
				try {
					await controller.openWorkspacePath({ path: resolved, action: "reveal" }, AbortSignal.timeout(5000));
					return { revealed: true };
				} catch {
					// 官方定位不可用时回退平台命令。
				}
			}
			if (await runFileManager(ctx, resolved, "select-directory")) return { revealed: true };
			throw Object.assign(new Error("宿主环境不支持在文件管理器中显示文件夹"), { status: 503, code: "unavailable" });
		},
		/**
		 * v0.22.0：用指定应用（或缺省时用系统默认应用）打开工作区内的产物文件。
		 *
		 * 为什么不是单纯转发官方接口：官方 `openWorkspacePath` 在目标应用**尚未启动**时
		 * 可能出现「既不返回、也不拉起应用」的静默失败，前端因此表现为「点了没反应」。
		 * 这里先走自研启动链（宿主进程内执行 → launchctl asuser → 子进程服务各变体），
		 * 每级都以「稳定期后进程仍存活」判定成功；全部失败后才用官方接口兜底，并把原因回传前端。
		 */
		async "workspace/open-file"(payload) {
			const sessionId = gitSessionIdOf(payload);
			if (sessionId === null) throw Object.assign(new Error("缺少合法的会话 id"), { status: 400, code: "invalid-session" });
			const relative = payload?.path;
			if (typeof relative !== "string" || relative.length === 0 || relative.length > 4096) {
				throw Object.assign(new Error("缺少合法的文件路径"), { status: 400, code: "invalid-path" });
			}
			if (/^[\\/]/u.test(relative) || /^[A-Za-z]:[\\/]/u.test(relative) || relative.split(/[\\/]/u).includes("..") || /[\u0000-\u001f\u007f]/u.test(relative)) {
				throw Object.assign(new Error("产物路径必须是工作区内相对路径"), { status: 400, code: "invalid-path" });
			}
			const application = typeof payload?.application === "string" && payload.application.trim() !== "" ? payload.application.trim() : undefined;
			const sessions = ctx.get("sessions");
			if (sessions === undefined || typeof sessions.get !== "function") {
				throw Object.assign(new Error("会话服务不可用"), { status: 503, code: "unavailable" });
			}
			const cwd = await resolveGitCwd(ctx, sessions, sessionId, cwdHintOf(payload), payload.workspaceId);
			let root;
			try { root = await realpath(cwd); } catch {
				throw Object.assign(new Error("工作区目录不存在"), { status: 404, code: "missing-path" });
			}
			let resolved;
			try { resolved = await realpath(resolvePath(root, relative)); } catch {
				throw Object.assign(new Error("产物文件不存在"), { status: 404, code: "missing-path" });
			}
			if (!isWithinDesktopWorkspace(root, resolved)) {
				throw Object.assign(new Error("只允许打开工作区内的产物文件"), { status: 403, code: "outside-workspace" });
			}
			let info;
			try { info = await stat(resolved); } catch {
				throw Object.assign(new Error("产物文件不存在"), { status: 404, code: "missing-path" });
			}
			if (!info.isFile()) throw Object.assign(new Error("产物路径不是文件"), { status: 400, code: "invalid-path" });
			const desktopFiles = ctx.get("desktopFiles");
			const controller = ctx.get("sessionController");
			if (process.platform === "win32" && typeof desktopFiles?.open === "function") {
				const request = application === undefined ? { path: resolved } : { path: resolved, application };
				await openWindowsDesktopPath(desktopFiles, request, openBudgetMs());
				return { opened: true, stage: "official" };
			}
			if (process.platform === "win32" && application !== undefined) {
				// 旧版会话服务先重新查询注册项，再启动指定应用。
				const budget = openBudgetMs();
				const signal = AbortSignal.timeout(budget);
				const request = { path: resolved, application };
				const openRegistered = async () => {
					if (typeof controller?.workspacePathApplications !== "function" || typeof controller?.openWorkspacePath !== "function") {
						throw Object.assign(new Error("宿主无法核验文件的关联应用"), { status: 503, code: "unavailable" });
					}
					const apps = await controller.workspacePathApplications({ path: resolved }, signal);
					signal.throwIfAborted();
					if (!Array.isArray(apps) || !apps.some((app) => app?.id === application)) {
						throw Object.assign(new Error("该应用未注册为此文件的打开方式"), { status: 403, code: "unregistered-application" });
					}
					return controller.openWorkspacePath(request, signal);
				};
				const opened = await withDeadline(openRegistered(), budget, "官方打开接口");
				if (opened?.opened === false) throw Object.assign(new Error("系统未能打开文件"), { status: 500, code: "open-failed" });
				return { opened: true, stage: "official" };
			}
			// ① 自研启动链优先：宿主进程内 `open -a` → `launchctl asuser` → 子进程服务各变体 → osascript；
			//    每一级都要通过「稳定期后进程仍存活」的复核，闪退会被识别为失败并继续降级。
			const chain = await openWithApplicationChain(ctx, resolved, application);
			// 未指定应用、或读不到应用 bundle id 时无法校验存活，按命令结果放行（沿用旧行为）。
			const needsVerification = process.platform === "darwin" && application !== undefined;
			if (chain.stage !== null && (!needsVerification || chain.verified || chain.unverifiable === true)) return { opened: true, stage: chain.stage };
			let chainError = chain.error;
			if (chain.stage !== null) {
				// 命令退出码 0 却没有拉起应用：采集宿主现场写入 trace，再给官方接口一次机会。
				chainError = chainError ?? "系统命令返回成功但应用没有启动";
				await appendOpenTrace({
					kind: "diagnostics",
					at: new Date().toISOString(),
					target: resolved,
					application,
					...(await collectOpenDiagnostics(ctx, application)),
				});
			}
			// ② 官方接口兜底：与 DSH 原生行为保持一致。
			let officialError = null;
			if (process.platform !== "win32" && typeof controller?.openWorkspacePath === "function") {
				const budget = openBudgetMs();
				try {
					await withDeadline(
						controller.openWorkspacePath(
							{ path: resolved, ...(application === undefined ? {} : { application }) },
							AbortSignal.timeout(budget),
						),
						budget,
						"官方打开接口",
					);
					return { opened: true, stage: "official" };
				} catch (error) {
					// 两段都失败时把原因一起回传，避免用户只看到「点了没反应」。
					officialError = error instanceof Error ? error.message : String(error);
				}
			}
			const detail = [application ?? "系统默认应用", chainError ?? "未知原因", officialError === null ? null : `官方接口：${officialError}`]
				.filter((part) => part !== null && part !== "").join("；");
			const trace = process.platform === "darwin" ? `（排查日志：${openTracePath()}）` : "";
			throw Object.assign(new Error(`打开失败：${detail}${trace}`), { status: 500, code: "open-failed" });
		},
	};

	// 插件管理器可能较晚就绪，更新检查随子作用域启动。
	if (typeof ctx.inject === "function") {
		ctx.inject(["pluginManager"], (scope) => {
			pluginUpdateCheck.start(scope.get("pluginManager"));
		});
	} else {
		pluginUpdateCheck.start(ctx.get("pluginManager"));
	}

	// settings 路由需要区分 GET/POST，单独处理（确保声明在读取点之前）
	const settingsHandler = async (isGet, payload) => {
		// settings 服务尚未注入时，从进程内降级快照读取，保证刷新和切换页面后仍可恢复。
		const current = normalizeSettings(settingsScope === null
			? { modules: memoryModules, usage: memoryUsage, context: memoryContext, order: memoryOrder, pinned: memoryPinned, panel: memoryPanel, commitPrompt: memoryCommitPrompt, commitAi: memoryCommitAi, handoffPrompt: memoryHandoffPrompt, handoffReadPrompt: memoryHandoffReadPrompt, note: memoryNote, git: memoryGit, plans: memoryPlans, outputs: memoryOutputs, plugins: memoryPlugins, mcp: memoryMcp }
			: settingsScope.get());
		if (isGet) {
			return {
				modules: modulesOf(current),
				usage: usageDisplayOf(current),
				context: contextSettingsOf(current),
				order: moduleOrderOf(current),
				// v0.21.2：置顶模块键（空字符串 = 未置顶）。
				pinned: pinnedOf(current),
				panel: panelSettingsOf(current),
				note: noteSettingsOf(current),
				git: gitSettingsOf(current),
				// 「计划清单」打开方式（float / sidebar）。
				plans: plansSettingsOf(current),
				// v0.22.0：「产物」上限与监控格式。
				outputs: outputSettingsOf(current),
				// v0.23.1：「插件」模块分页开关。
				plugins: pluginsSettingsOf(current),
				// v0.23.3：「MCP」模块分页开关。
				mcp: mcpSettingsOf(current),
				// v0.29.0：提交信息生成模型与思考等级（随设置页草稿一起保存/读取）。
				commitAi: normalizeCommitAiSettings(current.commitAi),
				// v0.27.11：自定义提示词（空字符串 = 默认提示词），只读不参与设置页草稿比较。
				handoffPrompt: current.handoffPrompt,
				handoffReadPrompt: current.handoffReadPrompt,
			};
		}
		const result = sanitizeModulesPatch(payload?.modules);
		const usageResult = sanitizeUsagePatch(payload?.usage);
		const contextResult = sanitizeContextPatch(payload?.context);
		const orderResult = sanitizeOrderPatch(payload?.order);
		const pinnedResult = sanitizePinnedPatch(payload?.pinned);
		const panelResult = sanitizePanelPatch(payload?.panel);
		const noteResult = sanitizeNotePatch(payload?.note);
		const gitResult = sanitizeGitPatch(payload?.git);
		// 「计划清单」模块设置（destination float / sidebar）。
		const plansResult = sanitizePlansPatch(payload?.plans);
		// v0.22.0：「产物」模块设置（maxCount 5–20；previewCount 1–20；extensions ≤40 个合法标签）。
		const outputsResult = sanitizeOutputPatch(payload?.outputs);
		// v0.23.1：「插件」模块设置（paged 布尔）。
		const pluginsResult = sanitizePluginsPatch(payload?.plugins);
		// v0.23.3：「MCP」模块设置（paged 布尔）。
		const mcpResult = sanitizeMcpPatch(payload?.mcp);
		// v0.29.0：提交信息生成模型与思考等级随设置页一起保存。
		const hasCommitAiPayload = payload !== null && payload !== undefined && Object.prototype.hasOwnProperty.call(payload, "commitAi");
		const commitAiResult = hasCommitAiPayload ? sanitizeCommitAiPatch(payload.commitAi) : null;
		if (hasCommitAiPayload && commitAiResult === null) throw Object.assign(new Error("缺少合法的模型设置"), { status: 400, code: "invalid-commit-ai" });
		if (result === null && usageResult === null && contextResult === null && orderResult === null && pinnedResult === null && panelResult === null && noteResult === null && gitResult === null && plansResult === null && outputsResult === null && pluginsResult === null && mcpResult === null && commitAiResult === null) throw new Error("缺少合法的设置内容");
		const merged = { ...current.modules, ...(result?.patch ?? {}) };
		const mergedUsage = { ...current.usage, ...(usageResult?.patch ?? {}) };
		const mergedContext = { ...current.context, ...(contextResult?.patch ?? {}) };
		// 顺序：显式传入则整体替换（已收敛成完整排列），否则保持现状。
		const mergedOrder = orderResult === null ? moduleOrderOf(current) : orderResult.patch;
		// v0.21.2：置顶键显式传入则替换，否则沿用当前值（读侧已做过旧字段迁移）。
		const mergedPinned = pinnedResult === null ? pinnedOf(current) : normalizePinned(pinnedResult.patch);
		// v0.18.2：面板设置同理，缺省字段沿用当前值。
		const mergedPanel = { ...current.panel, ...(panelResult?.patch ?? {}) };
		// v0.20.0：「便笺」模块设置同理（maxCount）。
		const mergedNote = { ...current.note, ...(noteResult?.patch ?? {}) };
		// Git 文件列表的展示位置与列表或文件树视图可分别保存。
		const mergedGit = gitSettingsOf({ git: { ...current.git, ...(gitResult?.patch ?? {}) } });
		// 「计划清单」打开方式同理（destination）。
		const mergedPlans = plansSettingsOf({ plans: { ...current.plans, ...(plansResult?.patch ?? {}) } });
		// v0.22.0：「产物」设置同理（maxCount + extensions）。
		// v0.23.0：合并后强制 migrated = 1 —— 一次成功保存即视为完成「压缩包剔除」迁移，
		// 之后用户再手动加回压缩包格式也不会被再次剔除（读侧只在 migrated === 0 时过滤）。
		const mergedOutputs = { ...current.outputs, ...(outputsResult?.patch ?? {}), migrated: 1 };
		// 「插件」设置同理（paged + pageSize）。
		// 归一化后再写回：弃用的 popup 字段不会进入结果，因此一次保存即可从配置里清掉遗留值。
		const mergedPlugins = normalizePluginsSettings({ ...current.plugins, ...(pluginsResult?.patch ?? {}) });
		// 「MCP」设置同理（paged + pageSize）。
		const mergedMcp = normalizeMcpSettings({ ...current.mcp, ...(mcpResult?.patch ?? {}) });
		// v0.29.0：未提交 commitAi 时沿用当前配置；提交时使用校验后的完整对象。
		const mergedCommitAi = commitAiResult === null ? normalizeCommitAiSettings(current.commitAi) : commitAiResult;
		if (settingsScope !== null) {
			// v0.27.11：保存其它设置时保留独立维护的提示词，避免整体替换语义把它们清空。
			await settingsScope.update({ modules: merged, usage: mergedUsage, context: mergedContext, order: mergedOrder, pinned: mergedPinned, panel: mergedPanel, commitPrompt: current.commitPrompt, commitAi: mergedCommitAi, handoffPrompt: current.handoffPrompt, handoffReadPrompt: current.handoffReadPrompt, note: mergedNote, git: mergedGit, plans: mergedPlans, outputs: mergedOutputs, plugins: mergedPlugins, mcp: mergedMcp });
		} else {
			if (ctx.get("profileContext") !== undefined) {
				throw Object.assign(new Error("HUD 设置服务不可用，未保存偏好"), { status: 503 });
			}
			// 非 profile 运行环境只提供进程内降级，响应中显式标明不持久化。
			memoryModules = { ...merged };
			// v0.27.11：保存其它设置时保留独立维护的提示词。
			memoryCommitPrompt = current.commitPrompt;
			memoryCommitAi = mergedCommitAi;
			memoryHandoffPrompt = current.handoffPrompt;
			memoryHandoffReadPrompt = current.handoffReadPrompt;
			memoryUsage = { ...mergedUsage };
			memoryContext = { ...mergedContext };
			memoryOrder = [...mergedOrder];
			memoryPinned = mergedPinned;
			memoryPanel = { ...mergedPanel };
			memoryNote = { ...mergedNote };
			memoryGit = { ...mergedGit };
			memoryPlans = normalizePlansSettings(mergedPlans);
			// v0.23.0：降级快照保留完整产物设置（含 manualAdd/migrated）。
			memoryOutputs = normalizeOutputSettings(mergedOutputs);
			// v0.23.1：降级快照保留插件设置。
			memoryPlugins = normalizePluginsSettings(mergedPlugins);
			// v0.23.3：降级快照保留 MCP 设置。
			memoryMcp = normalizeMcpSettings(mergedMcp);
		}
		return {
			ok: true,
			modules: merged,
			usage: mergedUsage,
			context: contextSettingsOf({ context: mergedContext }),
			order: mergedOrder,
			pinned: normalizePinned(mergedPinned),
			panel: panelSettingsOf({ panel: mergedPanel }),
			note: noteSettingsOf({ note: mergedNote }),
			git: gitSettingsOf({ git: mergedGit }),
			// 「计划清单」打开方式回显（与 GET 同形状）。
			plans: plansSettingsOf({ plans: mergedPlans }),
			// v0.22.0：「产物」模块设置回显（与 GET 同形状）。
			outputs: outputSettingsOf({ outputs: mergedOutputs }),
			// v0.23.1：「插件」模块设置回显（与 GET 同形状）。
			plugins: pluginsSettingsOf({ plugins: mergedPlugins }),
			// v0.23.3：「MCP」模块设置回显（与 GET 同形状）。
			mcp: mcpSettingsOf({ mcp: mergedMcp }),
			// v0.29.0：提交信息生成模型与思考等级回显（与 GET 同形状）。
			commitAi: normalizeCommitAiSettings(mergedCommitAi),
			// v0.27.11：自定义提示词回显（与 GET 同形状；设置页保存不修改它们）。
			handoffPrompt: current.handoffPrompt,
			handoffReadPrompt: current.handoffReadPrompt,
			persistent: settingsScope !== null,
		};
	};

	ctx.effect(() => ctx.webServer.register({
		kind: "prefix",
		path: PREFIX,
		auth: "required",
		handler: async (req, res, peer) => {
			// 新版 WebServer 已按完整请求认证 Peer。旧版没有该参数，沿用原有信任判定。
			const allowed = peer === undefined ? isTrustedRequest(req, ctx)
				: peer?.principal?.kind === "owner" && peer.signal?.aborted !== true;
			if (!allowed) { writeJson(res, 403, { ok: false, error: "forbidden", code: "forbidden" }); return; }
			const isGet = req.method === "GET";
			if (!isGet && req.method !== "POST") { writeJson(res, 405, { ok: false, error: "method not allowed" }); return; }
			const pathname = new URL(req.url ?? "/", "http://dsh.internal").pathname;
			const method = pathname.startsWith(`${PREFIX}/`) ? pathname.slice(PREFIX.length + 1) : "";
			try {
				let result;
				if (method === "settings") {
					result = await settingsHandler(isGet, isGet ? null : await readJsonBody(req));
				} else if (Object.hasOwn(handlers, method)) {
					if (isGet) { writeJson(res, 405, { ok: false, error: "method not allowed" }); return; }
					const payload = await readJsonBody(req, method);
					if (method === "git/commit-ai") {
						// 弹窗关闭或请求断开时停止模型调用，旧宿主没有 close 事件时仍有超时保护。
						const controller = new AbortController();
						const cancel = () => controller.abort();
						if (res.destroyed) return;
						res.once?.("close", cancel);
						try {
							result = await handlers[method](payload, controller.signal);
						} finally {
							res.off?.("close", cancel);
						}
					} else {
						result = await handlers[method](payload);
					}
				} else {
					writeJson(res, 404, { ok: false, error: `unknown method ${method}` }); return;
				}
				if (!res.destroyed) writeJson(res, 200, { ok: true, ...result });
			} catch (error) {
				if (res.destroyed) return;
				const status = Number(error?.status ?? 400);
				writeJson(res, Number.isInteger(status) && status >= 400 && status < 600 ? status : 400, {
					ok: false,
					error: error instanceof Error ? error.message : String(error),
					code: typeof error?.code === "string" ? error.code : undefined,
					// 结构化错误的附带数据（如冲突文件清单）必须回传：前端提示要列出这些文件
					...(Array.isArray(error?.files) ? { files: error.files } : {}),
				});
			}
		},
	}), "dsh-awesome-hud: api route");
}
