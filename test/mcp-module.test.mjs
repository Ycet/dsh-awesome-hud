// dsh-awesome-hud — v0.25.0：MCP 模块行（图标 + 名称 + 失败标签 + 齿轮 + 开关）、合并分页/弹窗、启停分派与齿轮三级跳转
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { extractConst, extractFunction, hudClient } from "./helpers/client-harness.mjs";

const { zh } = hudClient().dictionaries[0];
const clientSource = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");

/** 用最小依赖渲染 McpModule，并注入宿主服务替身。 */
function makeWorld(options = {}) {
  let cursor = 0;
  const slots = [];
  const calls = { rpc: [], state: [], toast: [], layout: [], tabs: [], views: [], bundles: [], openList: 0, domClicks: [] };
  const services = {
    layout: {
      selectPanel: options.layoutThrows ? () => { throw new Error("layout down"); } : (panel) => calls.layout.push(panel),
      ...(options.layout === null ? { selectPanel: undefined } : {}),
    },
    pluginNavigation: {
      openList: () => { calls.openList += 1; },
      ...(options.noOpenBundle === true ? {} : {
        openBundle: (name) => {
          if (options.openBundleThrows === true) throw new Error("openBundle boom");
          calls.bundles.push(name);
        },
      }),
    },
  };
  if (options.store !== null) {
    services.slots = {
      entries: (key) => {
        assert.equal(key, "main");
        return [{ options: { key: "plugins" }, store: options.store ?? {
          create: () => ({
            actions: {
              setTab: (tab) => calls.tabs.push(tab),
              setView: (view) => calls.views.push(view),
            },
          }),
        } }];
      },
    };
  }
  const context = vm.createContext({
    Set, Number, Math, JSON, Array, Object, String, Promise,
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
    document: options.document ?? { body: {}, querySelector: () => null },
    ModuleHead: (props) => ({ type: "ModuleHead", props, children: [] }),
    Icon: (props) => ({ type: "Icon", props, children: [] }),
    HudSwitch: (props) => ({ type: "HudSwitch", props, children: [] }),
    PluginDefaultArtwork: (props) => ({ type: "PluginDefaultArtwork", props, children: [] }),
    toast: (message, tone) => calls.toast.push({ message, tone }),
    interpolate: (template, values) => String(template).replace(/\{(\w+)\}/gu, (_, key) => values[key] ?? ""),
    t: (key) => zh[key] ?? key,
    call: async (method, payload) => {
      calls.rpc.push({ method, payload });
      return options.toggleResult ?? { ok: true, servers: [], enabled: 0, total: 0 };
    },
    ctx: {
      locale: { getSnapshot: () => ({ active: "zh-CN" }) },
      get: (name) => services[name],
    },
  });
  vm.runInContext(
    [
      extractConst("MCP_PAGE_SIZE_MIN"),
      extractConst("MCP_PAGE_SIZE_MAX"),
      extractConst("MCP_PAGE_SIZE_DEFAULT"),
      extractConst("MCP_CONNECTOR_TAB_ID"),
      extractConst("MCP_INSTALLED_TAB_ID"),
      extractConst("MCP_CONNECTOR_TAB_LABELS"),
      extractFunction("normalizeMcpPageSize"),
      extractFunction("pluginPageNavigationStore"),
      extractFunction("clickConnectorTabInDom"),
      extractFunction("openMcpConnectorPage"),
      extractFunction("McpModule"),
      "this.McpModule = McpModule;",
    ].join("\n"),
    context,
  );
  const render = (props) => {
    cursor = 0;
    return context.McpModule({
      sessionId: "s1", servers: [], enabled: 0, total: 0, fold: false, paged: false, pageSize: 5,
      onState: (body) => calls.state.push(body),
      onMutate: () => {},
      onFoldChange: () => {},
      ...props,
    });
  };
  return { calls, render, context };
}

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
const gearOf = (row) => nodes(row).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
/** vm 里创建的对象原型属于另一 realm，比较前转成普通对象。 */
const plain = (value) => JSON.parse(JSON.stringify(value));
const textOf = (node) => {
  if (typeof node === "string") return node;
  if (node === null || typeof node !== "object") return "";
  return (node.children ?? []).flat(Infinity).map(textOf).join("");
};

const ROWS = [
  { kind: "connector", name: "@deepseek-ai/dsh-notion", id: "notion", title: "Notion", enabled: true, icon: "data:image/png;base64,notion" },
  { kind: "connector", name: "@deepseek-ai/dsh-linear", id: "linear", title: "Linear", enabled: false },
  { kind: "server", name: "gpt_imagegen", id: "mcp-gpt-image", enabled: true },
  { kind: "server", name: "tencent_docs", id: "mcp-tencent-docs", enabled: false, failed: true, reason: "启动失败：ENOENT" },
];

test("MCP 行渲染：图标（连接器品牌图 / 占位插画）+ 名称 + 失败标签 + 齿轮 + 开关，齿轮在开关左侧", () => {
  const world = makeWorld();
  const tree = world.render({ servers: ROWS, enabled: 2, total: 4 });
  const rows = byClass(tree, "hud-mcp-row");
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.map((row) => row.props["data-kind"]), ["connector", "connector", "server", "server"]);
  assert.deepEqual(rows.map((row) => row.props["data-off"]), [false, true, false, true]);
  assert.deepEqual(rows.map((row) => row.props.key), ["connector:@deepseek-ai/dsh-notion", "connector:@deepseek-ai/dsh-linear", "server:gpt_imagegen", "server:tencent_docs"]);

  // 连接器有 meta.icon → <img> 品牌图标；缺失 → 通用蓝分子占位插画。
  const notionIcon = rows[0].children.find((child) => child.props?.className === "hud-mcp-icon");
  assert.equal(notionIcon.type, "img");
  assert.equal(notionIcon.props.src, "data:image/png;base64,notion");
  assert.equal(notionIcon.props.width, 28);
  const linearIcon = rows[1].children.find((child) => child.props?.className === "hud-mcp-icon");
  assert.equal(linearIcon.type, "span");
  assert.equal(linearIcon.props["data-empty"], "true");
  assert.equal(nodes(linearIcon).some((node) => node.type === "PluginDefaultArtwork"), true, "无图标时用通用插画占位");
  const serverIcon = rows[2].children.find((child) => child.props?.className === "hud-mcp-icon");
  assert.equal(serverIcon.props["data-empty"], "true", "自定义 MCP 一律用占位插画");

  // 名称：连接器用本地化 title，自定义 MCP 用 serverName。
  assert.deepEqual(rows.map((row) => textOf(byClass(row, "hud-mcp-name-text")[0])), ["Notion", "Linear", "gpt_imagegen", "tencent_docs"]);

  // 失败标签：只出现在失败行，title 为宿主诊断原文。
  assert.equal(byClass(tree, "hud-mcp-failed").length, 1);
  const failedTag = byClass(rows[3], "hud-mcp-failed")[0];
  assert.equal(textOf(failedTag), zh.mcpFailedTag);
  assert.equal(failedTag.props.title, "启动失败：ENOENT");
  assert.equal(byClass(rows[0], "hud-mcp-failed").length, 0);

  // 齿轮按钮：常显、位于开关左侧、带无障碍文案。
  for (const row of rows) {
    const children = row.children;
    const gearIndex = children.findIndex((child) => child.type === "button" && String(child.props?.className ?? "").includes("hud-mcp-gear"));
    const switchIndex = children.findIndex((child) => child.type === "HudSwitch");
    assert.ok(gearIndex >= 0, "每行都要有齿轮按钮");
    assert.ok(switchIndex > gearIndex, "齿轮必须在开关左侧");
    const gear = children[gearIndex];
    assert.equal(gear.props.type, "button");
    assert.equal(String(gear.props.className).includes("hud-ic-btn"), true, "沿用 24x24 幽灵图标按钮样式");
    assert.equal(nodes(gear).some((node) => node.type === "Icon" && node.props.name === "settings-outline"), true, "复用现有齿轮图标资产");
  }
  assert.equal(gearOf(rows[0]).props.title, "设置 Notion");
  assert.equal(gearOf(rows[2]).props["aria-label"], "设置 gpt_imagegen");
});

test("MCP 分页与全量弹窗作用于合并列表（连接器 + 自定义）", () => {
  const world = makeWorld();
  const list = [
    ROWS[0], ROWS[1],
    ...Array.from({ length: 5 }, (_, index) => ({ kind: "server", name: `srv-${index}`, id: `mcp-${index}`, enabled: index % 2 === 0 })),
  ];
  const tree = world.render({ servers: list, enabled: 4, total: 7, paged: true, pageSize: 5 });
  assert.equal(byClass(tree, "hud-mcp-row").length, 5, "每页只渲染 5 行");
  const info = byClass(tree, "hud-plugin-page-info")[0];
  assert.equal(textOf(info), "1/2");
  // 「查看全部MCP」入口在翻页按钮上方。
  const viewAll = nodes(tree).find((node) => node.props?.className === "hud-list-more hud-list-more-center");
  assert.ok(viewAll);
  assert.equal(textOf(viewAll), zh.mcpViewAll);
  viewAll.props.onClick();
  const opened = world.render({ servers: list, enabled: 4, total: 7, paged: true, pageSize: 5 });
  const popupBody = nodes(opened).find((node) => String(node.props?.className ?? "").includes("hud-mcp-popup-body"));
  assert.ok(popupBody, "点击查看全部后渲染全量弹窗");
  const popupRows = nodes(popupBody).filter((node) => node.props?.className === "hud-mcp-row");
  assert.equal(popupRows.length, 7, "弹窗里展示合并后的全部行");
  assert.equal(popupRows.filter((row) => row.props["data-kind"] === "connector").length, 2);
  // 弹窗里的行同样带齿轮与开关。
  assert.equal(nodes(popupBody).filter((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear")).length, 7);
  assert.equal(nodes(popupBody).filter((node) => node.type === "HudSwitch").length, 7);
});

test("启停分派：连接器带 kind 与包名，自定义 MCP 传 server；需重启时 toast 提示", async () => {
  const world = makeWorld({ toggleResult: { ok: true, servers: ROWS, enabled: 2, total: 4, needRestart: true } });
  const tree = world.render({ servers: ROWS, enabled: 2, total: 4 });
  const rows = byClass(tree, "hud-mcp-row");

  await nodes(rows[0]).find((node) => node.type === "HudSwitch").props.onChange(false);
  assert.deepEqual(plain(world.calls.rpc.at(-1)), { method: "mcp/toggle", payload: { kind: "connector", name: "@deepseek-ai/dsh-notion", enabled: false, language: "zh-CN" } });
  assert.equal(world.calls.toast.at(-1).message, zh.mcpToggleRestart);
  assert.equal(world.calls.toast.at(-1).tone, "success");

  await nodes(rows[2]).find((node) => node.type === "HudSwitch").props.onChange(false);
  assert.deepEqual(plain(world.calls.rpc.at(-1)), { method: "mcp/toggle", payload: { server: "gpt_imagegen", enabled: false, language: "zh-CN" } });
  assert.equal(world.calls.toast.at(-1).message, zh.mcpToggleRestart, "自定义 MCP 仍展示宿主返回的消息");
});

test("启停分派：连接器成功且无需重启保持静默；自定义 MCP 展示宿主 message", async () => {
  const silent = makeWorld({ toggleResult: { ok: true, servers: ROWS, enabled: 2, total: 4, needRestart: false } });
  let tree = silent.render({ servers: ROWS, enabled: 2, total: 4 });
  await nodes(byClass(tree, "hud-mcp-row")[0]).find((node) => node.type === "HudSwitch").props.onChange(true);
  assert.equal(silent.calls.toast.length, 0);

  const withMessage = makeWorld({ toggleResult: { ok: true, servers: ROWS, enabled: 2, total: 4, message: "已全局启用" } });
  tree = withMessage.render({ servers: ROWS, enabled: 2, total: 4 });
  await nodes(byClass(tree, "hud-mcp-row")[2]).find((node) => node.type === "HudSwitch").props.onChange(false);
  assert.equal(withMessage.calls.toast.at(-1).message, "已全局启用");
});

test("齿轮 L1：官方连接器调用官方 openBundle 打开插件详情；自定义 MCP 仍定位 server:<行id>", () => {
  const world = makeWorld();
  let tree = world.render({ servers: ROWS, enabled: 2, total: 4 });
  const connectorGear = nodes(byClass(tree, "hud-mcp-row")[0]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  connectorGear.props.onClick();
  assert.deepEqual(plain(world.calls.bundles), ["@deepseek-ai/dsh-notion"]);
  assert.equal(world.calls.toast.length, 0, "openBundle 成功时不提示");
  assert.deepEqual(world.calls.views, [], "官方连接器不再走连接器配置子页");
  assert.deepEqual(world.calls.tabs, [], "官方 openBundle 自带已安装标签切换");

  tree = world.render({ servers: ROWS, enabled: 2, total: 4 });
  let gear = nodes(byClass(tree, "hud-mcp-row")[2]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  gear.props.onClick();
  assert.deepEqual(world.calls.layout, ["plugins"]);
  assert.deepEqual(world.calls.tabs, ["connectors"]);
  assert.deepEqual(plain(world.calls.views), [{ kind: "tabPage", tab: "connectors", page: "server:mcp-gpt-image" }]);
});

test("齿轮降级：openBundle 缺失或抛错时，官方连接器走已安装标签的 package 详情页", () => {
  for (const options of [{ noOpenBundle: true }, { openBundleThrows: true }]) {
    const world = makeWorld(options);
    const tree = world.render({ servers: ROWS, enabled: 2, total: 4 });
    const gear = nodes(byClass(tree, "hud-mcp-row")[0]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
    gear.props.onClick();
    assert.deepEqual(world.calls.layout, ["plugins"]);
    assert.deepEqual(world.calls.tabs, ["installed"]);
    assert.deepEqual(plain(world.calls.views), [{ kind: "package", name: "@deepseek-ai/dsh-notion" }]);
    assert.equal(world.calls.toast.length, 0);
  }
});

test("齿轮降级：官方连接器缺少 package 导航能力时打开插件列表并提示，不进入连接器配置页", () => {
  const world = makeWorld({ noOpenBundle: true, store: null });
  const tree = world.render({ servers: ROWS, enabled: 2, total: 4 });
  const gear = nodes(byClass(tree, "hud-mcp-row")[0]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  gear.props.onClick();
  assert.equal(world.calls.openList, 1);
  assert.equal(world.calls.toast.at(-1).message, zh.mcpOpenSettingsManual);
  assert.equal(world.calls.toast.at(-1).tone, "info");
  assert.deepEqual(world.calls.tabs, []);
  assert.deepEqual(world.calls.views, []);
});

test("齿轮 L2：store 只有切标签能力时只切到连接器标签页并归位列表", () => {
  const world = makeWorld({ store: { create: () => ({ actions: { setTab: (tab) => world.calls.tabs.push(tab) } }) } });
  const tree = world.render({ servers: ROWS, enabled: 2, total: 4 });
  const gear = nodes(byClass(tree, "hud-mcp-row")[2]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  gear.props.onClick();
  assert.deepEqual(world.calls.tabs, ["connectors"]);
  assert.deepEqual(world.calls.views, [], "没有 setView 时不再尝试切子页");
  assert.equal(world.calls.toast.length, 0);
});

test("齿轮 L2 兜底：store 完全不可用时按标签栏文本点击「连接器」", () => {
  const clicked = [];
  const document = {
    body: {},
    querySelector: (selector) => selector === '[data-plugin-header-part="tabs"]'
      ? { querySelectorAll: () => [{ textContent: " 已安装 " }, { textContent: " 连接器 ", click: () => clicked.push("connectors") }] }
      : null,
  };
  const world = makeWorld({ store: null, document });
  const tree = world.render({ servers: ROWS, enabled: 2, total: 4 });
  const gear = nodes(byClass(tree, "hud-mcp-row")[2]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  gear.props.onClick();
  assert.deepEqual(clicked, ["connectors"]);
  assert.equal(world.calls.toast.length, 0);
});

test("齿轮 L3：所有导航能力都不可用时打开插件页并 toast 提示手动路径", () => {
  const world = makeWorld({ store: null, layout: null });
  const tree = world.render({ servers: ROWS, enabled: 2, total: 4 });
  const gear = nodes(byClass(tree, "hud-mcp-row")[2]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  gear.props.onClick();
  assert.equal(world.calls.openList, 1, "仍尝试打开插件页列表");
  assert.equal(world.calls.toast.at(-1).message, zh.mcpOpenSettingsManual);
  assert.equal(world.calls.toast.at(-1).tone, "info");
});

test("齿轮：selectPanel 抛错不影响后续 store 跳转；任何导航失败都不抛出", () => {
  const world = makeWorld({ layoutThrows: true });
  const tree = world.render({ servers: ROWS, enabled: 2, total: 4 });
  const gear = nodes(byClass(tree, "hud-mcp-row")[2]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  assert.doesNotThrow(() => gear.props.onClick());
  assert.deepEqual(plain(world.calls.views.at(-1)), { kind: "tabPage", tab: "connectors", page: "server:mcp-gpt-image" });

  // setTab / setView 都抛错 → 落到 DOM / 提示，并且不抛出。
  const throwing = makeWorld({ store: { create: () => ({ actions: { setTab: () => { throw new Error("boom"); }, setView: () => { throw new Error("boom"); } } }) } });
  const tree2 = throwing.render({ servers: ROWS, enabled: 2, total: 4 });
  const gear2 = nodes(byClass(tree2, "hud-mcp-row")[2]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  assert.doesNotThrow(() => gear2.props.onClick());
  assert.equal(throwing.calls.toast.at(-1).message, zh.mcpOpenSettingsManual);
});

test("样式：MCP 行图标、失败标签与齿轮规则都在 style 注入里", () => {
  assert.match(clientSource, /\.hud-mcp-icon\{flex:none;width:28px;height:28px;border-radius:8px/);
  assert.match(clientSource, /\.hud-mcp-icon\[data-empty=true\]\{display:inline-flex/);
  assert.match(clientSource, /\.hud-mcp-failed\{[^}]*--dsw-alias-state-error-primary/);
  assert.match(clientSource, /\.hud-mcp-gear\{/);
});
