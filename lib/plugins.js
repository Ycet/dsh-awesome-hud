/**
 * 第三方插件模块 host 侧：读取已安装 bundle、每日更新检查、启停结果归一。
 *
 * 设计约束：
 * - 只读官方插件管理器已暴露的 Remote 能力（listBundles / setBundleEnabled / listVersions），
 *   不接触 profile 目录、不安装、不卸载。
 * - 更新检查按「每天第一次」触发：进程内记住上次检查的本地日期，跨天后有一次异步检查；
 *   检查中通过 `checking` 告知客户端加快轮询，结果只留内存。
 * - 所有派生逻辑保持纯函数，便于 node --test 直接覆盖。
 * @module dsh-awesome-hud/plugins
 */

/** 本插件自身包名：模块内固定排第一位，且禁止在模块里关闭。 */
export const SELF_PLUGIN_NAME = "dsh-awesome-hud";

/** 每日更新检查的最大并发。 */
export const PLUGIN_UPDATE_CHECK_CONCURRENCY = 3;

/** 本地日期键（按系统时区），用于「每天第一次」判定。 */
function localDayKey(nowMs) {
	const date = new Date(nowMs);
	return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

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
 * 过滤出「已安装的第三方插件」：官方插件、未安装、以及 profile 里缺失的记录都不展示。
 * @param bundles `listBundles()` 的结果。
 * @returns 第三方已安装 bundle 列表（保持原顺序）。
 */
export function selectThirdPartyBundles(bundles) {
	return (Array.isArray(bundles) ? bundles : []).filter((bundle) => bundle !== null
		&& typeof bundle === "object"
		&& typeof bundle.name === "string"
		&& bundle.name !== ""
		&& bundle.official !== true
		&& bundle.installed === true
		&& bundle.availability !== "missing");
}

/**
 * 把 bundle 归一成客户端需要的行数据。
 * @param bundle bundle 记录。
 * @param language 客户端语言。
 */
export function toPluginRow(bundle, language) {
	// 插件图标由官方插件管理器从包清单读取（meta.icon 是 base64 图片 data URL）；缺失时不带字段。
	const icon = bundle?.meta?.icon;
	return {
		name: bundle.name,
		title: pluginTitleOf(bundle, language),
		version: typeof bundle.version === "string" ? bundle.version : "",
		...(typeof icon === "string" && icon !== "" ? { icon } : {}),
		enabled: bundle.enabled === true,
		self: bundle.name === SELF_PLUGIN_NAME,
		update: bundle.update === "registry" || bundle.update === "git" ? bundle.update : null,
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
 * 从 `listVersions()` 结果里挑出可安装的更新目标：与插件管理页相同的规则——
 * 最新、非预发布、未弃用、兼容当前 DSH。
 * @param list `listVersions()` 返回。
 * @returns 命中的版本对象；没有则为 null。
 */
export function updateCandidateOf(list) {
	if (list === null || typeof list !== "object" || list.status !== "listed" || !Array.isArray(list.versions)) return null;
	for (const version of list.versions) {
		if (!installablePluginVersion(version)) continue;
		if (version.deprecated !== undefined) continue;
		if (version.prerelease === true) continue;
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
 * 比较两个插件版本（按数字段逐位比较，缺位补 0）。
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
	return 0;
}

/**
 * 已装版本是否已经追上了待更新版本：追平或更高则不再提示更新。
 * 版本不可解析时回退为字符串相等比较，避免标签永久残留。
 * @param installedVersion 已安装版本。
 * @param pendingVersion 上次检查到的可更新版本。
 * @returns 是否应继续显示「待更新」。
 */
export function shouldKeepPendingUpdate(installedVersion, pendingVersion) {
	const order = comparePluginVersions(installedVersion, pendingVersion);
	if (order === null) return installedVersion !== pendingVersion;
	return order < 0;
}

/**
 * 创建进程内的每日更新检查器。
 * - 同一天只发起一次检查；检查进行中 `checking` 为 true（客户端据此加快轮询）。
 * - 检查只覆盖 registry 安装的插件；git 安装无法比较版本，跳过。
 * - 单个插件失败不影响其它插件；全部失败也只按「今天已检查」计一次，不反复请求 registry。
 * @param options.now 注入时间函数（测试用）。
 */
export function createPluginDailyCheck(options = {}) {
	const now = typeof options.now === "function" ? options.now : Date.now;
	/** 上次检查的本地日期键；"" 表示从未检查。 */
	let lastDay = "";
	/** name → { version }，只含发现更新的插件。 */
	let latest = new Map();
	/** 进行中的检查 Promise；null 表示空闲。 */
	let pending = null;

	async function inspect(bundles, manager) {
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
					const candidate = updateCandidateOf(list);
					if (candidate !== null) found.set(bundle.name, { version: candidate.version });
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
		/**
		 * 按需触发当天第一次检查。
		 * @param bundles 第三方 bundle 列表。
		 * @param manager pluginManager 服务。
		 * @returns `{ checking }`：当前是否有检查在跑。
		 */
		start(bundles, manager) {
			if (pending !== null) return { checking: true };
			const day = localDayKey(now());
			if (day === lastDay) return { checking: false };
			lastDay = day;
			pending = inspect(bundles, manager)
				.then((found) => { latest = found; })
				.catch(() => { /* 检查失败保持上一次结果 */ })
				.finally(() => { pending = null; });
			return { checking: true };
		},
	};
}
