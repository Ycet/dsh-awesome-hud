// dsh-awesome-hud — 官方连接器（插件 → 连接器）清单与行归一（host 侧纯函数）
//
// 官方连接器是随 DSH 发布的 bundle（飞书、企业微信、钉钉、腾讯会议、Notion、腾讯文档、Linear），
// 通过 pluginManager.listBundles({ names }) 读取安装与启用状态，启停走 setBundleEnabled。
// 本模块只做常量与纯数据归一，便于 node --test 直接覆盖。
// 注意：这里只取名称、包名与公开元信息（meta.title / meta.icon），不触碰任何密钥或配置内容。

import { localizedTextOf } from "./plugins.js";

/**
 * 官方连接器清单，顺序与官方「插件 → 连接器」页一致（feishu → wecom → dingtalk →
 * tencent-meeting → notion → tencent-docs → linear）。
 * zh / en 为 bundle 元信息缺失时的内置回退名（取自官方连接器页词典）。
 */
export const OFFICIAL_CONNECTORS = Object.freeze([
	Object.freeze({ id: "feishu", packageName: "@deepseek-ai/dsh-feishu", zh: "飞书", en: "Feishu" }),
	Object.freeze({ id: "wecom", packageName: "@deepseek-ai/dsh-wecom", zh: "企业微信", en: "WeCom" }),
	Object.freeze({ id: "dingtalk", packageName: "@deepseek-ai/dsh-dingtalk", zh: "钉钉", en: "DingTalk" }),
	Object.freeze({ id: "tencent-meeting", packageName: "@deepseek-ai/dsh-tencent-meeting", zh: "腾讯会议", en: "Tencent Meeting" }),
	Object.freeze({ id: "notion", packageName: "@deepseek-ai/dsh-notion", zh: "Notion", en: "Notion" }),
	Object.freeze({ id: "tencent-docs", packageName: "@deepseek-ai/dsh-tencent-docs", zh: "腾讯文档", en: "Tencent Docs" }),
	Object.freeze({ id: "linear", packageName: "@deepseek-ai/dsh-linear", zh: "Linear", en: "Linear" }),
]);

/** 官方连接器包名列表（供 listBundles 按名读取与启停白名单校验）。 */
export const OFFICIAL_CONNECTOR_PACKAGES = Object.freeze(OFFICIAL_CONNECTORS.map((item) => item.packageName));

/**
 * 该包名是否为官方连接器。
 * @param name 包名。
 */
export function isOfficialConnectorPackage(name) {
	return typeof name === "string" && OFFICIAL_CONNECTORS.some((item) => item.packageName === name);
}

/**
 * 按包名取官方连接器定义。
 * @param name 包名。
 * @returns 定义对象，或 null（不是官方连接器）。
 */
export function connectorOfPackage(name) {
	if (typeof name !== "string") return null;
	return OFFICIAL_CONNECTORS.find((item) => item.packageName === name) ?? null;
}

/**
 * 该包名对应的连接器 id（用于跳转连接器自己的页面 `connector:<id>`）。
 * @param name 包名。
 * @returns 连接器 id，或 null。
 */
export function connectorIdOfPackage(name) {
	return connectorOfPackage(name)?.id ?? null;
}

/**
 * 连接器显示名：bundle 的 meta.title（按界面语言）→ HUD 内置中英名 → 包名。
 * @param bundle listBundles 返回的 bundle 记录。
 * @param language 客户端语言（如 zh-CN）。
 */
export function connectorTitleOf(bundle, language) {
	const title = localizedTextOf(bundle?.meta?.title, language);
	if (title !== undefined) return title;
	const entry = connectorOfPackage(bundle?.name);
	if (entry !== null) {
		const tag = typeof language === "string" ? language.trim().toLowerCase() : "";
		return tag.startsWith("zh") ? entry.zh : entry.en;
	}
	return typeof bundle?.name === "string" ? bundle.name : "";
}

/**
 * 把 listBundles({ names }) 的结果归一为 MCP 模块行。
 * 只保留已安装（installed === true）的连接器；未安装的不出现在列表里。
 * 返回顺序固定为 OFFICIAL_CONNECTORS 的顺序，与 bundle 返回顺序无关。
 * @param bundles listBundles 的返回值（可为 null / 异常形状）。
 * @param language 客户端语言。
 * @returns {Array<{kind:"connector", name:string, id:string, title:string, icon?:string, enabled:boolean, installed:true}>}
 */
export function connectorRowsOf(bundles, language) {
	const list = Array.isArray(bundles) ? bundles : [];
	const byName = new Map();
	for (const bundle of list) {
		if (bundle === null || typeof bundle !== "object") continue;
		if (typeof bundle.name !== "string" || bundle.name === "") continue;
		byName.set(bundle.name, bundle);
	}
	const out = [];
	for (const entry of OFFICIAL_CONNECTORS) {
		const bundle = byName.get(entry.packageName);
		if (bundle === undefined || bundle.installed !== true) continue;
		const row = {
			kind: "connector",
			name: entry.packageName,
			id: entry.id,
			title: connectorTitleOf(bundle, language),
			enabled: bundle.enabled === true,
			installed: true,
		};
		// 图标只有包清单确实提供时才带上（base64 data URL）；缺失时由客户端用通用占位图标。
		const icon = bundle.meta?.icon;
		if (typeof icon === "string" && icon !== "") row.icon = icon;
		out.push(row);
	}
	return out;
}
