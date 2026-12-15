// dsh-awesome-hud — 本轮：「插件 / MCP」分页设置与「查看全部」入口
//  1) 设置契约：plugins / mcp 只有 paged + pageSize（2–20，默认 5），旧 popup 字段被丢弃；
//  2) 客户端镜像同一口径：非法值夹取、默认值一致；
//  3) MCP 模块：按设置数量分页、翻页按钮上方有「查看全部MCP」（灰色居中文字按钮）、点击打开全量弹窗；
//  4) 宿主接线：settingsScope 读侧带上 mcp、保存后归一化（popup 不再写回）。
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  MCP_PAGE_SIZE_DEFAULT,
  MCP_PAGE_SIZE_MAX,
  MCP_PAGE_SIZE_MIN,
  MCP_SETTING_KEYS,
  PLUGINS_PAGE_SIZE_DEFAULT,
  PLUGINS_PAGE_SIZE_MAX,
  PLUGINS_PAGE_SIZE_MIN,
  PLUGINS_SETTING_KEYS,
  defaultMcpSettings,
  defaultPluginsSettings,
  isDefaultSettings,
  normalizeMcpPageSize,
  normalizeMcpSettings,
  normalizePluginsPageSize,
  normalizePluginsSettings,
  sanitizeMcpPatch,
  sanitizePluginsPatch,
} from "../lib/settings.js";
import { extractConst, extractFunction, hudClient } from "./helpers/client-harness.mjs";

const source = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");
const hostSource = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");
const { zh, en } = hudClient().dictionaries[0];

const nodes = (tree) => {
  const list = [];
  const visit = (node) => {
    if (node === null || node === undefined) return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (typeof node !== "object") return;
    list.push(node);
    (node.children ?? []).forEach(visit);
  };
  visit(tree);
  return list;
};
const byClass = (tree, className) => nodes(tree).filter((node) => node.props?.className === className);

/** 用最小依赖渲染 McpModule，取回元素树。 */
function makeMcpWorld() {
  let cursor = 0;
  const slots = [];
  const calls = { rpc: [], state: [], toast: [] };
  const context = vm.createContext({
    Set, Number, Math, JSON, Array, Object, String,
    react: {
      Fragment: "fragment",
      useState: (initial) => {
        const index = cursor;
        cursor += 1;
        if (index >= slots.length) slots[index] = typeof initial === "function" ? initial() : initial;
        return [slots[index], (next) => { slots[index] = typeof next === "function" ? next(slots[index]) : next; }];
      },
      useRef: () => ({ current: null }),
      useEffect: () => undefined,
      createElement: (type, props, ...children) => ({
        type: typeof type === "string" ? type : type?.name ?? "Component",
        props: props ?? {},
        children,
      }),
    },
    react_dom: { createPortal: (node) => node },
    document: { body: {} },
    ModuleHead: (props) => ({ type: "ModuleHead", props, children: [] }),
    Icon: (props) => ({ type: "Icon", props, children: [] }),
    HudSwitch: (props) => ({ type: "HudSwitch", props, children: [] }),
    toast: (message, tone) => calls.toast.push({ message, tone }),
    interpolate: (template, values) => String(template).replace(/\{(\w+)\}/gu, (_, key) => values[key] ?? ""),
    t: (key) => zh[key] ?? key,
    call: async (method, payload) => {
      calls.rpc.push({ method, payload });
      return { ok: true, servers: [], enabled: 0, total: 0 };
    },
  });
  vm.runInContext(
    [
      extractConst("MCP_PAGE_SIZE_MIN"),
      extractConst("MCP_PAGE_SIZE_MAX"),
      extractConst("MCP_PAGE_SIZE_DEFAULT"),
      extractFunction("normalizeMcpPageSize"),
      // v0.25.0：行内图标占位复用插件模块的默认插画（蓝分子）。
      extractFunction("PluginDefaultArtwork"),
      extractFunction("McpModule"),
      "this.McpModule = McpModule;",
    ].join("\n"),
    context,
  );
  const render = (props) => {
    cursor = 0;
    return context.McpModule(props);
  };
  return { calls, render };
}

const servers = (count) => Array.from({ length: count }, (_, index) => ({ name: `mcp-${index}`, enabled: index % 2 === 0 }));

const mcpBaseProps = (world, list, extra = {}) => ({
  sessionId: "s1",
  servers: list,
  enabled: list.filter((server) => server.enabled).length,
  total: list.length,
  fold: false,
  pageSize: MCP_PAGE_SIZE_DEFAULT,
  onState: (body) => world.calls.state.push(body),
  onMutate: () => {},
  onFoldChange: () => {},
  ...extra,
});

test("设置契约：插件与 MCP 只有 paged + pageSize，旧 popup 字段已删除", () => {
  assert.deepEqual(JSON.parse(JSON.stringify([...PLUGINS_SETTING_KEYS])), ["paged", "pageSize"]);
  assert.deepEqual(JSON.parse(JSON.stringify([...MCP_SETTING_KEYS])), ["paged", "pageSize"]);
  assert.deepEqual(PLUGINS_PAGE_SIZE_MIN, 2);
  assert.deepEqual(PLUGINS_PAGE_SIZE_MAX, 20);
  assert.deepEqual(PLUGINS_PAGE_SIZE_DEFAULT, 5);
  assert.deepEqual(MCP_PAGE_SIZE_MIN, 2);
  assert.deepEqual(MCP_PAGE_SIZE_MAX, 20);
  assert.deepEqual(MCP_PAGE_SIZE_DEFAULT, 5);
  // 默认值与「恢复默认」判定：都带有 pageSize 5。
  assert.deepEqual(JSON.parse(JSON.stringify(defaultPluginsSettings())), { paged: false, pageSize: 5 });
  assert.deepEqual(JSON.parse(JSON.stringify(defaultMcpSettings())), { paged: false, pageSize: 5 });
  assert.equal(isDefaultSettings({}), true);
});

test("设置契约：pageSize 读侧夹取到 2–20、非法值回默认，写侧非法值整包拒绝", () => {
  assert.equal(normalizePluginsPageSize(0), 2);
  assert.equal(normalizePluginsPageSize(21), 20);
  assert.equal(normalizePluginsPageSize("8"), 8);
  assert.equal(normalizePluginsPageSize("abc"), 5);
  assert.equal(normalizeMcpPageSize(-3), 2);
  assert.equal(normalizeMcpPageSize(99), 20);
  assert.equal(normalizeMcpPageSize(undefined), 5);
  // null 会被 Number(null)=0 收敛到下限（与便笺上限同一口径）。
  assert.equal(normalizeMcpPageSize(null), 2);
  // 读侧：非对象回默认；对象则补齐 pageSize。
  assert.deepEqual(JSON.parse(JSON.stringify(normalizePluginsSettings({ paged: true }))), { paged: true, pageSize: 5 });
  assert.deepEqual(JSON.parse(JSON.stringify(normalizeMcpSettings({ paged: true, pageSize: 12 }))), { paged: true, pageSize: 12 });
  // 写侧：合法 patch 通过，越界或非整数拒绝。
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizePluginsPatch({ paged: true, pageSize: 8 }))), { patch: { paged: true, pageSize: 8 }, changed: false });
  assert.equal(sanitizePluginsPatch({ pageSize: 21 }), null);
  assert.equal(sanitizePluginsPatch({ pageSize: 5.5 }), null);
  assert.equal(sanitizeMcpPatch({ pageSize: 1 }), null);
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizeMcpPatch({ pageSize: 20 }))), { patch: { pageSize: 20 }, changed: false });
});

test("设置契约：遗留的 popup 字段在归一化时被丢弃（读写都不再使用）", () => {
  const legacy = { paged: true, popup: true };
  assert.deepEqual(JSON.parse(JSON.stringify(normalizePluginsSettings(legacy))), { paged: true, pageSize: 5 });
  assert.equal("popup" in normalizePluginsSettings(legacy), false, "读侧不再回传 popup");
  // 写侧：旧客户端仍提交 popup 时不报错，但不进入 patch。
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizePluginsPatch({ paged: false, popup: true }))), { patch: { paged: false }, changed: false });
});

test("宿主接线：读侧快照带上 mcp，保存后归一化清掉遗留 popup", () => {
  assert.match(hostSource, /mcp: config\.mcp\?\.get\?\.\(\) \?\? \{\}/, "settingsScope.get 必须回传 mcp");
  assert.match(hostSource, /const mergedPlugins = normalizePluginsSettings\(\{ \.\.\.current\.plugins, \.\.\.\(pluginsResult\?\.patch \?\? \{\}\) \}\)/, "插件设置保存前归一化");
  assert.match(hostSource, /const mergedMcp = normalizeMcpSettings\(\{ \.\.\.current\.mcp, \.\.\.\(mcpResult\?\.patch \?\? \{\}\) \}\)/, "MCP 设置保存前归一化");
  // zod 仍接受已弃用的 popup，保证老 cordis.patch.yml 通过校验。
  assert.match(hostSource, /plugins: z\.object\(\{[\s\S]*?pageSize: z\.number\(\)\.default\(5\)[\s\S]*?popup: z\.boolean\(\)\.default\(false\)/, "schema 保留 popup 兼容字段");
  assert.match(hostSource, /mcp: z\.object\(\{[\s\S]*?pageSize: z\.number\(\)\.default\(5\)/, "MCP schema 增加 pageSize");
});

test("客户端镜像：pageSize 夹取与设置页提交口径一致", () => {
  const context = vm.createContext({ Number, Math, Array });
  vm.runInContext(
    [
      extractConst("PLUGINS_PAGE_SIZE_MIN"),
      extractConst("PLUGINS_PAGE_SIZE_MAX"),
      extractConst("PLUGINS_PAGE_SIZE_DEFAULT"),
      extractConst("MCP_PAGE_SIZE_MIN"),
      extractConst("MCP_PAGE_SIZE_MAX"),
      extractConst("MCP_PAGE_SIZE_DEFAULT"),
      extractFunction("normalizePluginsPageSize"),
      extractFunction("normalizeMcpPageSize"),
      "this.normalizePluginsPageSize = normalizePluginsPageSize; this.normalizeMcpPageSize = normalizeMcpPageSize;",
    ].join("\n"),
    context,
  );
  assert.equal(context.normalizePluginsPageSize(1), 2);
  assert.equal(context.normalizePluginsPageSize(50), 20);
  assert.equal(context.normalizePluginsPageSize(undefined), 5);
  assert.equal(context.normalizeMcpPageSize(7), 7);
  assert.equal(context.normalizeMcpPageSize("x"), 5);
});

test("MCP 模块：按「每页最大展示MCP数」分页，页码与翻页按钮同步", () => {
  const world = makeMcpWorld();
  const list = servers(7);
  const props = mcpBaseProps(world, list, { paged: true, pageSize: 2 });
  const tree = world.render(props);
  assert.equal(byClass(tree, "hud-mcp-row").length, 2, "每页只渲染 2 个服务");
  const pager = byClass(tree, "hud-plugin-pager")[0];
  assert.ok(pager, "分页开启时渲染翻页条");
  assert.equal(byClass(pager, "hud-plugin-page-info")[0].children[0], "1/4", "7 个服务按每页 2 个共 4 页");
});

test("MCP 模块：翻页按钮上方渲染「查看全部MCP」，点击打开全量弹窗", () => {
  const world = makeMcpWorld();
  const list = servers(7);
  const props = mcpBaseProps(world, list, { paged: true });
  let tree = world.render(props);
  const body = byClass(tree, "hud-module-body")[0];
  const classes = (body.children ?? []).map((child) => child?.props?.className);
  const entryIndex = classes.indexOf("hud-list-more hud-list-more-center");
  const pagerIndex = classes.indexOf("hud-plugin-pager");
  assert.ok(entryIndex >= 0, "有「查看全部MCP」入口");
  assert.ok(pagerIndex > entryIndex, "入口排在翻页按钮上方（本轮调整）");
  const entry = body.children[entryIndex];
  assert.equal(entry.type, "button", "入口是按钮");
  assert.equal(entry.children[0], zh.mcpViewAll, "入口文案为「查看全部MCP」");
  entry.props.onClick({ stopPropagation: () => {} });
  tree = world.render(props);
  const card = nodes(tree).find((node) => String(node.props?.className ?? "").includes("hud-plugin-popup-card"));
  assert.ok(card, "弹窗复用插件弹窗的卡片样式");
  const popupBody = nodes(tree).find((node) => String(node.props?.className ?? "").includes("hud-mcp-popup-body"));
  assert.ok(popupBody, "弹窗正文带专用滚动类");
  assert.equal(nodes(popupBody).filter((node) => node.props?.className === "hud-mcp-row").length, 7, "弹窗里展示全部 MCP");
  assert.ok(nodes(tree).some((node) => node.type === "Icon" && node.props.name === "mcp"), "弹窗标题带 MCP 图标");
  assert.ok(nodes(tree).some((node) => node.children?.[0] === zh.mcpPopupTitle), "弹窗标题为「已安装MCP」");
});

test("MCP 模块：分页关闭时不分页、也不渲染「查看全部MCP」入口", () => {
  const world = makeMcpWorld();
  const list = servers(7);
  const tree = world.render(mcpBaseProps(world, list, { paged: false }));
  assert.equal(byClass(tree, "hud-mcp-row").length, 7, "不分页时全部渲染");
  assert.equal(byClass(tree, "hud-plugin-pager").length, 0, "没有翻页条");
  assert.equal(nodes(tree).filter((node) => node.props?.className === "hud-list-more hud-list-more-center").length, 0, "没有查看全部入口");
});

test("v0.25.2：插件与 MCP 弹窗入口统一为「在弹窗中查看」", () => {
  assert.equal(zh.pluginsViewAll, "在弹窗中查看");
  assert.equal(zh.mcpViewAll, "在弹窗中查看");
  assert.equal(en.pluginsViewAll, "View in dialog");
  assert.equal(en.mcpViewAll, "View in dialog");
  assert.match(
    source,
    /className: "hud-list-more hud-list-more-center",\s*\n\s*onClick: \(\) => setPopupOpen\(true\),/,
    "两个模块的查看全部按钮共用同一组类名",
  );
  // 灰色居中文字按钮的样式：复用待办的 hud-list-more，只用修饰类把文字居中。
  assert.match(source, /\.hud-list-more-center\{text-align:center\}/, "居中修饰类已注入");
  assert.match(source, /\.hud-list-more\{[^}]*color:var\(--dsw-alias-label-secondary\)/, "沿用待办按钮的灰色文字样式");
});
