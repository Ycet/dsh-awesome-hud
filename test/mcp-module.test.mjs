// dsh-awesome-hud — v0.25.0：MCP 模块行（图标 + 名称 + 失败标签 + 齿轮 + 开关）、列表弹窗、启停分派与齿轮三级跳转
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
      openSection: options.openSection,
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
    __officialReturnLog: [],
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
      createElement: (type, props, ...children) => type.name === "HudListDialog"
        ? type({ ...props, children })
        : {
          type: typeof type === "string" ? type : type?.name ?? "Component",
          props: props ?? {},
          children,
        },
    },
    react_dom: { createPortal: (node) => node },
    document: options.document ?? { body: {}, querySelector: () => null },
    ModuleHead: (props) => ({ type: "ModuleHead", props, children: [] }),
    Icon: (props) => ({ type: "Icon", props, children: [] }),
    isImeComposing: () => false,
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
      extractConst("MCP_CONNECTOR_TAB_ID"),
      extractConst("MCP_INSTALLED_TAB_ID"),
      extractConst("MCP_CONNECTOR_TAB_LABELS"),
      extractFunction("pluginPageNavigationStore"),
      extractFunction("clickConnectorTabInDom"),
      extractFunction("openMcpConnectorPage"),
      extractFunction("useOverlayDismiss"),
      extractFunction("HudListDialog"),
      extractFunction("renderDialogEmptyState"),
      `let officialDialogRestore = ${JSON.stringify(options.restore ?? null)};`,
      "function officialDialogRestoreOf(kind) { return officialDialogRestore !== null && officialDialogRestore.kind === kind ? officialDialogRestore : null; }",
      "function clearOfficialDialogRestore(kind) { if (officialDialogRestore !== null && officialDialogRestore.kind === kind) officialDialogRestore = null; }",
      "function rememberOfficialReturn(kind, tab) { __officialReturnLog.push([kind, tab]); officialDialogRestore = { kind, tab }; }",
      extractFunction("McpModule"),
      "this.McpModule = McpModule;",
    ].join("\n"),
    context,
  );
  const render = (props) => {
    cursor = 0;
    return context.McpModule({
      servers: [], enabled: 0, total: 0,
      onState: (body) => calls.state.push(body),
      onMutate: () => {},
      ...props,
    });
  };
  const openList = (props) => {
    nodes(render(props)).find((node) => node.type === "ModuleHead").props.onOpenDialog();
    return render(props);
  };
  /** 打开弹窗后切换到指定标签页并重新渲染。 */
  const openTab = (props, label) => {
    const opened = openList(props);
    const tab = nodes(opened).find((node) => node.type === "button" && node.props?.role === "tab" && textOf(node) === label);
    assert.ok(tab, `缺少标签 ${label}`);
    tab.props.onClick();
    return render(props);
  };
  return { calls, render, openList, openTab, context };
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

test("MCP 标签页：默认显示自定义 MCP，官方连接器在另一标签页", () => {
  const world = makeWorld();
  const props = { servers: ROWS, enabled: 2, total: 4 };
  const customTree = world.openList(props);
  const tabs = nodes(customTree).filter((node) => node.props?.role === "tab");
  assert.deepEqual(tabs.map(textOf), [zh.mcpTabCustom, zh.mcpTabOfficial]);
  assert.equal(tabs[0].props["data-on"], true, "默认选中自定义 MCP");
  assert.equal(tabs[1].props["data-on"], false);
  assert.deepEqual(byClass(customTree, "hud-mcp-row").map((row) => row.props["data-kind"]), ["server", "server"]);

  const officialTree = world.openTab(props, zh.mcpTabOfficial);
  const officialTabs = nodes(officialTree).filter((node) => node.props?.role === "tab");
  assert.equal(officialTabs[1].props["data-on"], true, "点击后官方连接器标签选中");
  assert.deepEqual(byClass(officialTree, "hud-mcp-row").map((row) => row.props["data-kind"]), ["connector", "connector"]);
});

test("MCP 行渲染：图标（连接器品牌图 / 占位插画）+ 名称 + 失败标签 + 齿轮 + 开关，齿轮在开关左侧", () => {
  const world = makeWorld();
  const props = { servers: ROWS, enabled: 2, total: 4 };
  const customTree = world.openList(props);
  const customRows = byClass(customTree, "hud-mcp-row");
  assert.equal(customRows.length, 2);
  assert.deepEqual(customRows.map((row) => row.props["data-off"]), [false, true]);
  assert.deepEqual(customRows.map((row) => row.props.key), ["server:gpt_imagegen", "server:tencent_docs"]);

  const officialTree = world.openTab(props, zh.mcpTabOfficial);
  const officialRows = byClass(officialTree, "hud-mcp-row");
  assert.equal(officialRows.length, 2);
  assert.deepEqual(officialRows.map((row) => row.props["data-off"]), [false, true]);
  assert.deepEqual(officialRows.map((row) => row.props.key), ["connector:@deepseek-ai/dsh-notion", "connector:@deepseek-ai/dsh-linear"]);

  // 连接器有 meta.icon → <img> 品牌图标；缺失 → 通用蓝分子占位插画。
  const notionIcon = officialRows[0].children.find((child) => child.props?.className === "hud-mcp-icon");
  assert.equal(notionIcon.type, "img");
  assert.equal(notionIcon.props.src, "data:image/png;base64,notion");
  assert.equal(notionIcon.props.width, 28);
  const linearIcon = officialRows[1].children.find((child) => child.props?.className === "hud-mcp-icon");
  assert.equal(linearIcon.type, "span");
  assert.equal(linearIcon.props["data-empty"], "true");
  assert.equal(nodes(linearIcon).some((node) => node.type === "PluginDefaultArtwork"), true, "无图标时用通用插画占位");
  const serverIcon = customRows[0].children.find((child) => child.props?.className === "hud-mcp-icon");
  assert.equal(serverIcon.props["data-empty"], "true", "自定义 MCP 一律用占位插画");

  // 名称：连接器用本地化 title，自定义 MCP 用 serverName。
  assert.deepEqual(customRows.map((row) => textOf(byClass(row, "hud-mcp-name-text")[0])), ["gpt_imagegen", "tencent_docs"]);
  assert.deepEqual(officialRows.map((row) => textOf(byClass(row, "hud-mcp-name-text")[0])), ["Notion", "Linear"]);

  // 失败标签：只出现在失败行，title 为宿主诊断原文。
  assert.equal(byClass(customTree, "hud-mcp-failed").length, 1);
  const failedTag = byClass(customRows[1], "hud-mcp-failed")[0];
  assert.equal(textOf(failedTag), zh.mcpFailedTag);
  assert.equal(failedTag.props.title, "启动失败：ENOENT");
  assert.equal(byClass(officialTree, "hud-mcp-failed").length, 0);

  // 齿轮按钮：常显、位于开关左侧、带无障碍文案。
  for (const row of [...customRows, ...officialRows]) {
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
  assert.equal(gearOf(officialRows[0]).props.title, "设置 Notion");
  assert.equal(gearOf(customRows[0]).props["aria-label"], "设置 gpt_imagegen");
});

test("MCP 点击标题打开列表弹窗，两个标签页分别展示且不受旧分页设置限制", () => {
  const world = makeWorld();
  const list = [
    ROWS[0], ROWS[1],
    ...Array.from({ length: 5 }, (_, index) => ({ kind: "server", name: `srv-${index}`, id: `mcp-${index}`, enabled: index % 2 === 0 })),
  ];
  const props = { servers: list, enabled: 4, total: 7, fold: true, paged: true, pageSize: 5 };
  assert.equal(byClass(world.render(props), "hud-mcp-row").length, 0);

  const opened = world.openList(props);
  const dialog = nodes(opened).find((node) => node.props?.role === "dialog");
  assert.equal(dialog.props["aria-label"], zh.mcpPopupTitle);
  const customRows = byClass(dialog, "hud-mcp-row");
  assert.equal(customRows.length, 5, "默认自定义标签页显示全部自定义 MCP，不按旧分页截断");
  assert.ok(customRows.every((row) => row.props["data-kind"] === "server" && gearOf(row)));
  assert.equal(byClass(opened, "hud-module-body").length, 0);

  const officialOpened = world.openTab(props, zh.mcpTabOfficial);
  const officialRows = byClass(officialOpened, "hud-mcp-row");
  assert.equal(officialRows.length, 2, "官方标签页只显示官方连接器");
  assert.ok(officialRows.every((row) => row.props["data-kind"] === "connector" && gearOf(row)));

  dialog.props.onKeyDown({ key: "Escape", stopPropagation() {} });
  assert.equal(nodes(world.render(props)).some((node) => node.props?.role === "dialog"), false);
});

test("MCP 空列表也能打开弹窗，两个标签页都显示与变更文件浮窗一致的空态", () => {
  const world = makeWorld();
  const checkEmpty = (tree, kind, title) => {
    const empty = byClass(tree, "hud-dialog-empty");
    assert.equal(empty.length, 1, "空态使用独立容器");
    assert.equal(empty[0].props["data-kind"], kind);
    assert.equal(byClass(tree, "hud-row-label").length, 0, "不再渲染旧的行式空态");
    assert.equal(byClass(empty[0], "hud-dialog-empty-art")[0].props["aria-hidden"], "true");
    const icon = nodes(empty[0]).find((node) => node.type === "Icon");
    assert.equal(icon.props.name, "mcp");
    assert.equal(icon.props.size, 24, "圆环内图标与变更文件浮窗一致为 24px");
    assert.equal(textOf(byClass(empty[0], "hud-dialog-empty-title")[0]), title);
    assert.equal(byClass(empty[0], "hud-dialog-empty-hint").length, 0, "空态只显示图标和标题，不带说明文字");
  };
  checkEmpty(world.openList({}), "mcp-custom", zh.mcpNone);
  checkEmpty(world.openTab({}, zh.mcpTabOfficial), "mcp-official", zh.mcpOfficialEmpty);
});

test("启停分派：连接器带 kind 与包名，自定义 MCP 传 server；需重启时 toast 提示", async () => {
  const world = makeWorld({ toggleResult: { ok: true, servers: ROWS, enabled: 2, total: 4, needRestart: true } });
  const props = { servers: ROWS, enabled: 2, total: 4 };
  const officialTree = world.openTab(props, zh.mcpTabOfficial);
  const connectorRows = byClass(officialTree, "hud-mcp-row");

  await nodes(connectorRows[0]).find((node) => node.type === "HudSwitch").props.onChange(false);
  assert.deepEqual(plain(world.calls.rpc.at(-1)), { method: "mcp/toggle", payload: { kind: "connector", name: "@deepseek-ai/dsh-notion", enabled: false, language: "zh-CN" } });
  assert.equal(world.calls.toast.at(-1).message, zh.mcpToggleRestart);
  assert.equal(world.calls.toast.at(-1).tone, "success");

  const customTree = world.openList(props);
  const customRows = byClass(customTree, "hud-mcp-row");
  await nodes(customRows[0]).find((node) => node.type === "HudSwitch").props.onChange(false);
  assert.deepEqual(plain(world.calls.rpc.at(-1)), { method: "mcp/toggle", payload: { server: "gpt_imagegen", enabled: false, language: "zh-CN" } });
  assert.equal(world.calls.toast.at(-1).message, zh.mcpToggleRestart, "自定义 MCP 仍展示宿主返回的消息");
});

test("启停分派：连接器成功且无需重启保持静默；自定义 MCP 展示宿主 message", async () => {
  const props = { servers: ROWS, enabled: 2, total: 4 };
  const silent = makeWorld({ toggleResult: { ok: true, servers: ROWS, enabled: 2, total: 4, needRestart: false } });
  let tree = silent.openTab(props, zh.mcpTabOfficial);
  await nodes(byClass(tree, "hud-mcp-row")[0]).find((node) => node.type === "HudSwitch").props.onChange(true);
  assert.equal(silent.calls.toast.length, 0);

  const withMessage = makeWorld({ toggleResult: { ok: true, servers: ROWS, enabled: 2, total: 4, message: "已全局启用" } });
  tree = withMessage.openList(props);
  await nodes(byClass(tree, "hud-mcp-row")[0]).find((node) => node.type === "HudSwitch").props.onChange(false);
  assert.equal(withMessage.calls.toast.at(-1).message, "已全局启用");
});

test("齿轮 L1：官方连接器调用官方 openBundle 打开插件详情；自定义 MCP 仍定位 server:<行id>", () => {
  const world = makeWorld();
  const props = { servers: ROWS, enabled: 2, total: 4 };
  let tree = world.openTab(props, zh.mcpTabOfficial);
  const connectorGear = nodes(byClass(tree, "hud-mcp-row")[0]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  connectorGear.props.onClick();
  assert.deepEqual(plain(world.calls.bundles), ["@deepseek-ai/dsh-notion"]);
  assert.equal(world.calls.toast.length, 0, "openBundle 成功时不提示");
  assert.deepEqual(world.calls.views, [], "官方连接器不再走连接器配置子页");
  assert.deepEqual(world.calls.tabs, [], "官方 openBundle 自带已安装标签切换");
  assert.deepEqual(plain(world.context.__officialReturnLog), [["mcp", "official"]], "记录来源标签以便返回后恢复弹窗");

  tree = world.openList(props);
  let gear = nodes(byClass(tree, "hud-mcp-row")[0]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  gear.props.onClick();
  assert.deepEqual(world.calls.layout, ["plugins"]);
  assert.deepEqual(world.calls.tabs, ["connectors"]);
  assert.deepEqual(plain(world.calls.views), [{ kind: "tabPage", tab: "connectors", page: "server:mcp-gpt-image" }]);
  assert.deepEqual(plain(world.context.__officialReturnLog.at(-1)), ["mcp", "custom"]);
});

test("DSH 0.4 自定义 MCP 齿轮直达所选服务，保留弹窗来源且不触发开关", () => {
  const opened = [];
  const world = makeWorld({ openSection: (...args) => opened.push(args) });
  const tree = world.openList({ servers: ROWS, enabled: 2, total: 4 });
  const gears = nodes(tree).filter(node => node.props?.className?.includes("hud-mcp-gear"));
  gears[0].props.onClick();
  assert.deepEqual(opened, [["connectors", "server:mcp-gpt-image"]]);
  assert.deepEqual(world.calls.tabs, []);
  assert.deepEqual(world.calls.views, []);
  assert.deepEqual(world.calls.rpc, []);
  assert.deepEqual(plain(world.context.__officialReturnLog), [["mcp", "custom"]]);
});

test("DSH 0.4 导航服务抛错时仍按分区定位停用中的自定义 MCP", () => {
  const world = makeWorld({ openSection() { throw new Error("暂不可用"); } });
  const tree = world.openList({ servers: ROWS, enabled: 2, total: 4 });
  gearOf(byClass(tree, "hud-mcp-row")[1]).props.onClick();
  assert.deepEqual(world.calls.tabs, ["installed"]);
  assert.deepEqual(plain(world.calls.views), [{ kind: "section", sectionId: "connectors", entryId: "server:mcp-tencent-docs" }]);
  assert.deepEqual(world.calls.rpc, []);
});

test("MCP 模块：从官方详情返回后按原标签页恢复弹窗", () => {
  const world = makeWorld({ restore: { kind: "mcp", tab: "official" } });
  const tree = world.render({ servers: ROWS, enabled: 2, total: 4 });
  assert.ok(nodes(tree).some((node) => node.props?.role === "dialog"), "恢复时弹窗直接处于打开状态");
  const tabs = nodes(tree).filter((node) => node.props?.role === "tab");
  assert.equal(tabs[1].props["data-on"], true, "恢复到跳转前所在的官方连接器标签页");
  assert.deepEqual(byClass(tree, "hud-mcp-row").map((row) => row.props.key), ["connector:@deepseek-ai/dsh-notion", "connector:@deepseek-ai/dsh-linear"]);
});

test("齿轮降级：openBundle 缺失或抛错时，官方连接器走已安装标签的 package 详情页", () => {
  for (const options of [{ noOpenBundle: true }, { openBundleThrows: true }]) {
    const world = makeWorld(options);
    const tree = world.openTab({ servers: ROWS, enabled: 2, total: 4 }, zh.mcpTabOfficial);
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
  const tree = world.openTab({ servers: ROWS, enabled: 2, total: 4 }, zh.mcpTabOfficial);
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
  const tree = world.openList({ servers: ROWS, enabled: 2, total: 4 });
  const gear = nodes(byClass(tree, "hud-mcp-row")[0]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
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
  const tree = world.openList({ servers: ROWS, enabled: 2, total: 4 });
  const gear = nodes(byClass(tree, "hud-mcp-row")[0]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  gear.props.onClick();
  assert.deepEqual(clicked, ["connectors"]);
  assert.equal(world.calls.toast.length, 0);
});

test("齿轮 L3：所有导航能力都不可用时打开插件页并 toast 提示手动路径", () => {
  const world = makeWorld({ store: null, layout: null });
  const tree = world.openList({ servers: ROWS, enabled: 2, total: 4 });
  const gear = nodes(byClass(tree, "hud-mcp-row")[0]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  gear.props.onClick();
  assert.equal(world.calls.openList, 1, "仍尝试打开插件页列表");
  assert.equal(world.calls.toast.at(-1).message, zh.mcpOpenSettingsManual);
  assert.equal(world.calls.toast.at(-1).tone, "info");
});

test("齿轮：selectPanel 抛错不影响后续 store 跳转；任何导航失败都不抛出", () => {
  const world = makeWorld({ layoutThrows: true });
  const tree = world.openList({ servers: ROWS, enabled: 2, total: 4 });
  const gear = nodes(byClass(tree, "hud-mcp-row")[0]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  assert.doesNotThrow(() => gear.props.onClick());
  assert.deepEqual(plain(world.calls.views.at(-1)), { kind: "tabPage", tab: "connectors", page: "server:mcp-gpt-image" });

  // setTab / setView 都抛错 → 落到 DOM / 提示，并且不抛出。
  const throwing = makeWorld({ store: { create: () => ({ actions: { setTab: () => { throw new Error("boom"); }, setView: () => { throw new Error("boom"); } } }) } });
  const tree2 = throwing.openList({ servers: ROWS, enabled: 2, total: 4 });
  const gear2 = nodes(byClass(tree2, "hud-mcp-row")[0]).find((node) => node.type === "button" && String(node.props?.className ?? "").includes("hud-mcp-gear"));
  assert.doesNotThrow(() => gear2.props.onClick());
  assert.equal(throwing.calls.toast.at(-1).message, zh.mcpOpenSettingsManual);
});

test("样式：MCP 行图标、失败标签、齿轮规则与名称字号和插件模块一致，都在 style 注入里", () => {
  assert.match(clientSource, /\.hud-mcp-name\{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var\(--dsw-alias-label-primary\);font-size:13px;line-height:19px\}/);
  assert.match(clientSource, /\.hud-plugin-popup-card :is\(\.hud-plugin-name,\.hud-mcp-name-text\)\{font-weight:550\}/);
  assert.match(clientSource, /\.hud-mcp-icon\{flex:none;width:28px;height:28px;border-radius:8px/);
  assert.match(clientSource, /\.hud-mcp-icon\[data-empty=true\]\{display:inline-flex/);
  assert.match(clientSource, /\.hud-mcp-failed\{[^}]*--dsw-alias-state-error-primary/);
  assert.match(clientSource, /\.hud-mcp-gear\{/);
});
