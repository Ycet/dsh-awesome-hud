/**
 * 第三方插件模块 host 侧：读取已安装 bundle、启动时检查更新、归一插件状态。
 *
 * 设计约束：
 * - 复用官方插件管理器的组合包、运行状态和版本查询，不读取 profile 目录。
 * - 每个 DSH 宿主启动后异步检查一次，结果只留内存。
 * @module dsh-awesome-hud/plugins
 */

/** 本插件自身包名：模块内固定排第一位，且禁止在模块里关闭。 */
export const SELF_PLUGIN_NAME = "dsh-awesome-hud";

/** 启动更新检查的最大并发。 */
export const PLUGIN_UPDATE_CHECK_CONCURRENCY = 3;

/**
 * 读取本地化文本：先按完整小写语言标签命中，再按主语言命中，最后回退英文。
 * @param text 字符串或 `{en, [locale]}` 翻译表。
 * @param language 客户端语言（如 zh-CN）。
 * @returns 命中的文本；都没有时返回 undefined。
 */
export function localizedTextOf(text, language) {
	if (typeof text === "string") return text === "" ? undefined : text;
	if (text === null || typeof text !== "object") return undefined;
	const tag = typeof language === "string" ? language.trim().toLowerCase() : "";
	const primary = tag.includes("-") ? tag.slice(0, tag.indexOf("-")) : tag;
	const keys = [tag, primary, "en"].filter((key) => key !== "");
	for (const key of keys) {
		const value = text[key];
		if (typeof value === "string" && value !== "") return value;
	}
	return undefined;
}

/**
 * 插件显示名：优先本地化标题，缺失时回退包名。
 * @param bundle 插件管理器返回的 bundle。
 * @param language 客户端语言。
 */
export function pluginTitleOf(bundle, language) {
	const title = localizedTextOf(bundle?.meta?.title, language);
	if (title !== undefined) return title;
	return typeof bundle?.name === "string" ? bundle.name : "";
}

/**
 * 过滤出 profile 声明已安装的第三方插件，保留文件缺失的安装记录以显示异常。
 * @param bundles `listBundles()` 的结果。
 * @returns 第三方已安装 bundle 列表（保持原顺序）。
 */
export function selectThirdPartyBundles(bundles) {
	return (Array.isArray(bundles) ? bundles : []).filter((bundle) => bundle !== null
		&& typeof bundle === "object"
		&& typeof bundle.name === "string"
		&& bundle.name !== ""
		&& bundle.official !== true
		&& bundle.installed === true);
}

/**
 * 官方插件列表中不展示的官方 bundle。
 * 与 DSH 官方插件页的隐藏清单一致：这些 bundle 没有插件页卡片，或由独立配置入口管理。
 */
const HIDDEN_OFFICIAL_BUNDLES = new Set([
	"@deepseek-ai/dsh-experimental-tool-worktree",
	"@deepseek-ai/dsh-client-ui-exec-host",
]);

/**
 * 过滤出官方插件列表中应展示的官方 bundle：
 * - 官方标记为 true，且安装包已随 DSH 提供或已安装到 profile；
 * - 平台不支持等默认隐藏项只在已启用或已安装时展示；
 * - 排除官方插件页隐藏的 bundle。
 * @param bundles `listBundles()` 的结果。
 * @returns 官方 bundle 列表（保持原顺序）。
 */
export function selectOfficialBundles(bundles) {
	return (Array.isArray(bundles) ? bundles : []).filter((bundle) => bundle !== null
		&& typeof bundle === "object"
		&& typeof bundle.name === "string"
		&& bundle.name !== ""
		&& bundle.official === true
		&& bundle.availability !== "missing"
		&& !HIDDEN_OFFICIAL_BUNDLES.has(bundle.name)
		&& (bundle.listedByDefault !== false || bundle.enabled === true || bundle.installed === true));
}

/**
 * 把官方 bundle 归一成客户端需要的行数据。
 * 除名称、版本、图标与启用状态外，还带上本地化说明和「实验性」标记，供官方标签页展示。
 * @param bundle bundle 记录。
 * @param language 客户端语言。
 */
export function toOfficialPluginRow(bundle, language) {
	const icon = bundle?.meta?.icon;
	const description = localizedTextOf(bundle?.meta?.description, language)
		?? (typeof bundle?.description === "string" ? bundle.description : "");
	const abnormal = bundle?.availability === "missing" || Boolean(bundle?.error);
	return {
		name: bundle.name,
		title: pluginTitleOf(bundle, language),
		version: typeof bundle.version === "string" ? bundle.version : "",
		...(typeof icon === "string" && icon !== "" ? { icon } : {}),
		...(description === "" ? {} : { description }),
		enabled: bundle.enabled === true,
		official: true,
		experimental: bundle.optional === true,
		...(abnormal ? { abnormal: true } : {}),
	};
}

/**
 * 把 bundle 归一成客户端需要的行数据。
 * @param bundle bundle 记录。
 * @param language 客户端语言。
 * @param failedEntryIds 当前启动失败的 Loader 条目 id。
 */
export function toPluginRow(bundle, language, failedEntryIds) {
	// 插件图标由官方插件管理器从包清单读取（meta.icon 是 base64 图片 data URL）；缺失时不带字段。
	const icon = bundle?.meta?.icon;
	// 组合包的兼容性和加载错误由 listBundles 报告，子组件启动失败按 Loader 条目 id 匹配。
	const abnormal = bundle.availability === "missing" || Boolean(bundle.error)
		|| (bundle.enabled === true && bundle.rows?.some((row) => failedEntryIds?.has(row.entryId)));
	return {
		name: bundle.name,
		title: pluginTitleOf(bundle, language),
		version: typeof bundle.version === "string" ? bundle.version : "",
		...(typeof icon === "string" && icon !== "" ? { icon } : {}),
		enabled: bundle.enabled === true,
		self: bundle.name === SELF_PLUGIN_NAME,
		update: bundle.update === "registry" || bundle.update === "git" ? bundle.update : null,
		...(abnormal ? { abnormal: true } : {}),
	};
}

/**
 * 插件短名：与官方插件管理页 `shortName()` 同构（去掉 scope 与前缀 `dsh-`/`dsh-host-`/`dsh-client-`）。
 * 官方列表按短名 `localeCompare` 排序，本模块照此复刻，才能与插件管理页顺序一致。
 * @param name 包名。
 */
export function pluginShortName(name) {
	const text = typeof name === "string" ? name : "";
	const scoped = text.startsWith("@") ? text.slice(text.indexOf("/") + 1) : text;
	return scoped.replace(/^dsh-(?:host-|client-)?/u, "");
}

/**
 * 模块内排序：本插件固定第一位，其余按官方插件管理页的短名升序；启用状态不影响位置。
 * @param rows 行数据。
 */
export function sortPluginRows(rows) {
	const list = Array.isArray(rows) ? rows : [];
	const self = list.filter((row) => row.name === SELF_PLUGIN_NAME);
	const rest = list.filter((row) => row.name !== SELF_PLUGIN_NAME);
	rest.sort((a, b) => pluginShortName(a.name).localeCompare(pluginShortName(b.name)));
	return [...self, ...rest];
}

/**
 * 数字标签：已启用数量。
 * @param rows 行数据。
 */
export function enabledPluginCount(rows) {
	return (Array.isArray(rows) ? rows : []).reduce((count, row) => count + (row.enabled === true ? 1 : 0), 0);
}

/** 版本能否就地替换已安装副本：声明了 bundle 且与当前 DSH 版本兼容。 */
export function installablePluginVersion(version) {
	return version !== null
		&& typeof version === "object"
		&& version.bundle === true
		&& version.incompatible === undefined;
}

/**
 * 从 `listVersions()` 的降序结果选择最新的正式版或预发布版，跳过弃用和不兼容版本。
 * @param list `listVersions()` 返回。
 * @param options.prerelease 是否选择预发布版，默认选择正式版。
 * @returns 命中的版本对象；没有则为 null。
 */
export function updateCandidateOf(list, { prerelease = false } = {}) {
	if (list === null || typeof list !== "object" || list.status !== "listed" || !Array.isArray(list.versions)) return null;
	for (const version of list.versions) {
		if (!installablePluginVersion(version)) continue;
		if (version.deprecated !== undefined) continue;
		if ((version.prerelease === true) !== prerelease) continue;
		return version;
	}
	return null;
}

/**
 * 解析版本号里的数字段（容忍 v 前缀与 +build 后缀；解析失败返回 null）。
 * @param version 版本字符串。
 * @returns 数字段数组；不可解析时 null。
 */
export function versionPartsOf(version) {
	if (typeof version !== "string") return null;
	const cleaned = version.trim().replace(/^v/iu, "").split("+")[0];
	if (cleaned === "") return null;
	const core = cleaned.split("-")[0];
	const parts = core.split(".");
	if (parts.length === 0 || parts.length > 4) return null;
	const numbers = [];
	for (const part of parts) {
		if (!/^\d+$/u.test(part)) return null;
		numbers.push(Number(part));
	}
	return numbers;
}

/**
 * 比较两个插件版本：主版本数字段缺位补 0，同一正式版本下按 SemVer 顺序比较预发布标识。
 * @param left 左版本。
 * @param right 右版本。
 * @returns 左大于右为 1，相等为 0，小于为 -1；任一不可解析时为 null。
 */
export function comparePluginVersions(left, right) {
	const a = versionPartsOf(left);
	const b = versionPartsOf(right);
	if (a === null || b === null) return null;
	const size = Math.max(a.length, b.length);
	for (let index = 0; index < size; index += 1) {
		const diff = (a[index] ?? 0) - (b[index] ?? 0);
		if (diff !== 0) return diff > 0 ? 1 : -1;
	}
	const leftPrerelease = prereleasePartsOf(left);
	const rightPrerelease = prereleasePartsOf(right);
	// 同一核心版本的正式版高于所有预发布版。
	if (leftPrerelease.length === 0 || rightPrerelease.length === 0) {
		return Number(rightPrerelease.length > 0) - Number(leftPrerelease.length > 0);
	}
	const common = Math.min(leftPrerelease.length, rightPrerelease.length);
	for (let index = 0; index < common; index += 1) {
		const leftId = leftPrerelease[index];
		const rightId = rightPrerelease[index];
		if (leftId === rightId) continue;
		const leftNumeric = /^\d+$/u.test(leftId);
		const rightNumeric = /^\d+$/u.test(rightId);
		if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
		if (!leftNumeric) return leftId < rightId ? -1 : 1;
		const leftValue = BigInt(leftId);
		const rightValue = BigInt(rightId);
		if (leftValue !== rightValue) return leftValue < rightValue ? -1 : 1;
	}
	return Math.sign(leftPrerelease.length - rightPrerelease.length);
}

function prereleasePartsOf(version) {
	const core = version.trim().split("+", 1)[0];
	const separator = core.indexOf("-");
	return separator === -1 ? [] : core.slice(separator + 1).split(".");
}

/**
 * 已装版本是否已经追上了待更新版本：追平或更高则不再提示更新。
 * 版本不可解析时回退为字符串相等比较，避免标签永久残留。
 * @param installedVersion 已安装版本。
 * @param pendingVersion 上次检查到的可更新版本。
 * @returns 是否应继续显示对应的更新标签。
 */
export function shouldKeepPendingUpdate(installedVersion, pendingVersion) {
	const order = comparePluginVersions(installedVersion, pendingVersion);
	if (order === null) return installedVersion !== pendingVersion;
	return order < 0;
}

/**
 * 创建当前宿主的启动更新检查器。DSH 的版本列表只支持 registry 安装的插件。
 * 单个插件查询失败不影响其它插件，后续面板刷新只读取本次启动的结果。
 */
export function createPluginStartupCheck() {
	let started = false;
	/** 每个插件分别记录最新可用的正式版与预发布版。 */
	let latest = new Map();
	/** 进行中的检查 Promise；null 表示空闲。 */
	let pending = null;

	async function inspect(manager) {
		const bundles = selectThirdPartyBundles(await manager.listBundles());
		const candidates = bundles.filter((bundle) => bundle.update === "registry");
		const found = new Map();
		let cursor = 0;
		const workerCount = Math.min(PLUGIN_UPDATE_CHECK_CONCURRENCY, candidates.length);
		const workers = Array.from({ length: workerCount }, async () => {
			while (cursor < candidates.length) {
				const bundle = candidates[cursor];
				cursor += 1;
				try {
					const list = await manager.listVersions(bundle.name);
					const pendingVersion = updateCandidateOf(list)?.version;
					const prereleaseVersion = updateCandidateOf(list, { prerelease: true })?.version;
					if (pendingVersion !== undefined || prereleaseVersion !== undefined) {
						found.set(bundle.name, { pendingVersion, prereleaseVersion });
					}
				} catch { /* 单个插件检查失败：忽略，不影响其它插件 */ }
			}
		});
		await Promise.all(workers);
		return found;
	}

	return {
		/** 最近一次检查得到的可更新版本。 */
		get latest() { return latest; },
		/** 等待进行中的检查完成（测试与收尾用）；空闲时立即 resolve。 */
		wait() { return pending ?? Promise.resolve(); },
		/** 是否有检查在跑。 */
		get checking() { return pending !== null; },
		/** 插件管理器就绪时开始检查。重复挂载时复用同一次启动的结果。 */
		start(manager) {
			if (started || typeof manager?.listBundles !== "function" || typeof manager.listVersions !== "function") return;
			started = true;
			pending = inspect(manager)
				.then((found) => { latest = found; })
				.catch(() => { /* 启动时无法读取安装列表，本次没有可用的版本检查结果。 */ })
				.finally(() => { pending = null; });
		},
	};
}
