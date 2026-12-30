// dsh-awesome-hud — v0.24.3：名称区/文件行的「···」入口、官方名称悬停框与官方按钮气泡的接线。
// 覆盖三层：
//  1) 官方 primitives（Tooltip / HoverCard / StateDot / relativeTime）存在时按官方组件渲染，参数与需求一致；
//  2) primitives 缺失（旧宿主）时退回锚点本身，面板照常可用；
//  3) 纯函数文案（相对时间 / 创建时间）与源码级约定（四处入口、样式类、文案键、更新日志口径）。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { hudClient, nodes, moduleOf, extractConst, extractFunction, clientSource } from "./helpers/client-harness.mjs";

/** 假装成官方 seed 模块：组件是具名函数，便于按 type.name 断言。 */
function fakePrimitives({ tooltip = true, hoverCard = true, stateDot = true, relativeTime = true } = {}) {
  const primitives = {};
  if (tooltip) {
    primitives.Tooltip = function Tooltip(props) { return { type: { name: "Tooltip" }, props, children: [props.children] }; };
  }
  if (hoverCard) {
    primitives.HoverCard = function HoverCard(props) { return { type: { name: "HoverCard" }, props, children: [] }; };
  }
  if (stateDot) {
    primitives.StateDot = function StateDot(props) { return { type: { name: "StateDot" }, props, children: [] }; };
  }
  if (relativeTime) {
    // 与官方 relative-time 同规则的分桶。
    primitives.relativeTime = (at, now) => {
      const MINUTE = 60000;
      const HOUR = 3600000;
      const DAY = 86400000;
      const diff = Math.max(0, now - at);
      if (diff < MINUTE) return { unit: "now", n: 0 };
      if (diff < HOUR) return { unit: "minutes", n: Math.floor(diff / MINUTE) };
      if (diff < DAY) return { unit: "hours", n: Math.floor(diff / HOUR) };
      if (diff < 30 * DAY) return { unit: "days", n: Math.floor(diff / DAY) };
      if (diff < 365 * DAY) return { unit: "months", n: Math.floor(diff / (30 * DAY)) };
      return { unit: "years", n: Math.floor(diff / (365 * DAY)) };
    };
  }
  primitives.IconEllipsisOutlineRegular = function IconEllipsisOutlineRegular(props) {
    return { type: { name: "IconEllipsisOutlineRegular" }, props, children: [] };
  };
  return primitives;
}

const state = { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: Date.now() - 23 * 60000, displayTitle: "Session A" } } };
const workspaces = [{ workspaceId: "ws-1", path: "/work/session", title: "Session", createdAt: "2026-09-10T12:20:00.000Z" }];

/** 取面板里的会话模块实例。 */
function sessionModule(client) {
  return moduleOf(client.panel(), "SessionModule");
}
/** 会话模块树里的 SessionTitleRow 元素。 */
function titleRowElement(session) {
  const row = nodes(session.type(session.props)).find((node) => node?.type?.name === "SessionTitleRow");
  assert.ok(row, "会话模块包含名称行");
  return row;
}
const cardOf = (tree) => nodes(tree).find((node) => node?.type?.name === "HoverCard") ?? null;
const classNames = (node) => nodes(node).map((child) => child?.props?.className).filter(Boolean);
/** 收集渲染树里的纯文本节点（nodes() 只遍历对象节点）。 */
function textsOf(node) {
  const out = [];
  const walk = (value) => {
    if (typeof value === "string") { out.push(value); return; }
    if (value === null || typeof value !== "object") return;
    for (const child of (value.children ?? []).flat(Infinity)) walk(child);
  };
  walk(node);
  return out;
}

test("官方 Tooltip：头部入口按钮与新建页入口按钮都包 200ms 的底部气泡", () => {
  const sessionClient = hudClient({ primitives: fakePrimitives(), state, workspaces, current: "sess" });
  const header = sessionClient.slotEntries.find((entry) => entry.meta.id === "hud-toggle");
  assert.ok(header, "头部工具区注册了 HUD 入口按钮");
  const headerNode = header.Component();
  assert.equal(headerNode.type.name, "Tooltip", "入口按钮由官方 Tooltip 包裹");
  assert.equal(headerNode.props.side, "bottom", "气泡在按钮下方");
  assert.equal(headerNode.props.align, "end", "气泡右对齐按钮右缘");
  assert.equal(headerNode.props.delayMs, 200, "悬停 200ms 后出现");
  assert.equal(headerNode.props.portal, true, "气泡 portal 到 body，避免面板裁剪");
  assert.ok(["hudShowPanel", "hudHidePanel"].includes(headerNode.props.label), "文案取自按状态切换的两个键");
  assert.equal(headerNode.children[0].type, "button", "气泡锚点仍是原来的按钮");

  // 新建会话页的悬浮入口：同一套官方气泡。
  const blankClient = hudClient({ primitives: fakePrimitives(), state: { byId: {} }, workspaces });
  const floating = blankClient.button();
  assert.ok(floating, "新建会话页渲染悬浮入口");
  assert.equal(floating.type.name, "Tooltip", "悬浮入口同样使用官方气泡");
  assert.equal(floating.props.delayMs, 200);
  assert.equal(floating.children[0].type, "button");
  assert.equal(floating.children[0].props.className, "hud-btn hud-btn-float", "锚点仍是原来的悬浮按钮");
});
test("官方 primitives 缺失：入口退回裸按钮，交互不报错", () => {
  const sessionClient = hudClient({ primitives: null, state, workspaces, current: "sess" });
  const header = sessionClient.slotEntries.find((entry) => entry.meta.id === "hud-toggle");
  const headerNode = header.Component();
  assert.equal(headerNode.type, "button", "没有 Tooltip 时直接渲染按钮");
  assert.equal(headerNode.props["data-hud-toggle"], "", "仍是原入口按钮");
  const blankClient = hudClient({ primitives: null, state: { byId: {} }, workspaces });
  const floating = blankClient.button();
  assert.equal(floating.type, "button", "悬浮入口同样退回按钮");
});
test("名称行「···」：工作区与会话都有一条，点击在按钮位置打开菜单", () => {
  const client = hudClient({ primitives: fakePrimitives(), state, workspaces, current: "sess" });
  const session = sessionModule(client);

  const workspace = moduleOf(session.type(session.props), "WorkspaceTitle");
  const workspaceTree = workspace.type(workspace.props);
  const workspaceCard = cardOf(workspaceTree);
  assert.ok(workspaceCard, "工作区名称外包官方悬停框");
  const workspaceRow = workspaceCard.props.anchor;
  assert.equal(workspaceRow.props.className, "hud-name-row", "名称与「···」同排");
  const workspaceMore = nodes(workspaceRow).find((node) => node?.props?.className === "hud-more-btn");
  assert.ok(workspaceMore, "工作区名称行渲染「···」");
  assert.equal(workspaceMore.props["data-hud-more"], "workspace");
  assert.equal(workspaceMore.props["aria-haspopup"], "menu");
  assert.equal(workspaceMore.props["aria-expanded"], false);
  // 点击处理必须存在（沙箱的 useState 不跨渲染保留，菜单本身的渲染由 workspace-title-menu 用例覆盖）。
  assert.equal(typeof workspaceMore.props.onClick, "function", "「···」可打开工作区菜单");

  const row = titleRowElement(session);
  const sessionCard = cardOf(row.type(row.props));
  assert.ok(sessionCard, "会话名称外包官方悬停框");
  const sessionRow = sessionCard.props.anchor;
  assert.equal(sessionRow.props.className, "hud-name-row");
  const sessionMore = nodes(sessionRow).find((node) => node?.props?.className === "hud-more-btn");
  assert.ok(sessionMore, "会话名称行渲染「···」");
  assert.equal(sessionMore.props["data-hud-more"], "session");
});

test("官方 HoverCard：工作区悬停框 200ms，内容为名称 / 路径 / 创建时间", () => {
  const client = hudClient({ primitives: fakePrimitives(), state, workspaces, current: "sess" });
  const session = sessionModule(client);
  const workspace = moduleOf(session.type(session.props), "WorkspaceTitle");
  const card = cardOf(workspace.type(workspace.props));
  assert.equal(card.props.openDelayMs, 200, "悬停 200ms 后出现");
  assert.equal(card.props.disabled, false, "菜单未打开时悬停框可用");
  assert.equal(card.props.surface, "theme", "悬停框使用主题表面");
  const classes = classNames(card.props.content);
  assert.ok(classes.includes("hud-hovercard-title"), "标题行");
  assert.ok(classes.includes("hud-hovercard-path"), "路径行");
  assert.ok(classes.includes("hud-hovercard-time"), "创建时间行");
  // 标题与路径是纯文本节点（文案走 t，沙箱里 t 返回键名，因此这里比对文本本身）。
  const texts = textsOf(card.props.content);
  assert.ok(texts.includes("Session"), "标题文本");
  assert.ok(texts.includes("/work/session"), "路径文本");
});

test("官方 HoverCard：会话悬停框带相对时间与状态点", () => {
  const client = hudClient({ primitives: fakePrimitives(), state, workspaces, current: "sess" });
  const row = titleRowElement(sessionModule(client));
  const card = cardOf(row.type(row.props));
  assert.equal(card.props.openDelayMs, 200);
  assert.equal(card.props.surface, "theme", "会话悬停框同样使用主题表面");
  const classes = classNames(card.props.content);
  assert.ok(classes.includes("hud-hovercard-title"));
  assert.ok(classes.includes("hud-hovercard-path"));
  assert.ok(classes.includes("hud-hovercard-time"));
  assert.ok(classes.includes("hud-hovercard-status"), "状态行");
  const dots = nodes(card.props.content).filter((node) => node?.type?.name === "StateDot");
  assert.equal(dots.length, 1, "状态点使用官方 StateDot");
  assert.equal(dots[0].props.state, "idle", "空闲会话给 idle 状态点");
  const texts = textsOf(card.props.content);
  assert.ok(texts.includes("Session A"), "会话标题");
  assert.ok(texts.includes("/work/session"), "会话路径");
});

test("悬停框缺数据时省略对应行，不渲染空行", () => {
  const client = hudClient({
    primitives: fakePrimitives(),
    // 没有 createdAt、没有 updatedAt、没有 cwd：三行都该省略，只留标题。
    state: { current: "sess", byId: { sess: { displayTitle: "Session A" } } },
    workspaces: [{ workspaceId: "ws-1", path: "/work/session", title: "Session" }],
    current: "sess",
  });
  const session = sessionModule(client);
  const workspace = moduleOf(session.type(session.props), "WorkspaceTitle");
  const workspaceClasses = classNames(cardOf(workspace.type(workspace.props)).props.content);
  assert.ok(workspaceClasses.includes("hud-hovercard-title"));
  assert.equal(workspaceClasses.includes("hud-hovercard-time"), false, "没有创建时间就不出时间行");

  const row = titleRowElement(session);
  const sessionClasses = classNames(cardOf(row.type(row.props)).props.content);
  assert.ok(sessionClasses.includes("hud-hovercard-title"));
  assert.equal(sessionClasses.includes("hud-hovercard-time"), false, "没有更新时间就不出相对时间行");
  assert.equal(sessionClasses.includes("hud-hovercard-path"), false, "没有 cwd 就不出路径行");
});

test("悬停框文案：相对时间与创建时间对齐官方口径", () => {
  const { zh } = hudClient({ primitives: fakePrimitives(), state, workspaces, current: "sess" }).dictionaries[0];
  const interpolate = vm.runInNewContext(`${extractFunction("interpolate")}\ninterpolate;`);
  const context = vm.createContext({
    t: (key) => (typeof zh[key] === "string" ? zh[key] : key),
    interpolate,
    primitives: { relativeTime: fakePrimitives().relativeTime },
    Date, Number, String, Math,
  });
  vm.runInContext([
    "function officialControl(name) { return primitives[name] ?? null; }",
    extractFunction("hudStampValue"),
    extractFunction("hudRelativeTime"),
    extractFunction("hudAgoLabel"),
    extractFunction("hudCreatedLabel"),
    "globalThis.hud = { hudRelativeTime, hudAgoLabel, hudCreatedLabel };",
  ].join("\n"), context);
  const { hudAgoLabel, hudCreatedLabel, hudRelativeTime } = context.hud;
  const now = Date.now();

  assert.deepEqual(hudRelativeTime(now - 23 * 60000, now), { unit: "minutes", n: 23 });
  assert.equal(hudAgoLabel(now - 23 * 60000), "23 分钟前", "分钟桶走「{time}前」");
  assert.equal(hudAgoLabel(now - 3 * 3600000), "3 小时前");
  assert.equal(hudAgoLabel(now - 2000), zh.timeNow, "刚刚不带前缀");
  assert.equal(hudAgoLabel(undefined), null, "没有时间戳返回 null，调用方据此省略该行");

  const created = hudCreatedLabel(Date.UTC(2026, 8, 10, 12, 20));
  assert.equal(hudCreatedLabel("2026-09-10T20:20:59+08:00"), created, "Git 提交时间按本地时区显示到分钟，不四舍五入");
  assert.match(created, /^创建于 \d{4}年\d{1,2}月\d{1,2}日 \d{1,2}:\d{2}$/, "与官方同款绝对时间");
  assert.equal(hudCreatedLabel(undefined), null);
});

test("四处「···」入口与样式类都在源码里，且各自打开对应菜单", () => {
  // 会话模块两处：点击在名称区打开同一个菜单。
  for (const marker of ['"data-hud-more": "workspace"', '"data-hud-more": "session"']) {
    const index = clientSource.indexOf(marker);
    assert.ok(index > 0, `源码中必须有 ${marker}`);
    assert.ok(clientSource.slice(index, index + 1600).includes("setMenu("), `${marker} 必须打开名称菜单`);
  }
  // 产物行：直接调用 openOutputMenu（在按钮矩形处打开）。
  const outputsMore = clientSource.indexOf('"data-hud-more": "output"');
  assert.ok(outputsMore > 0, "产物行有「···」");
  assert.ok(clientSource.slice(outputsMore, outputsMore + 1600).includes("openOutputMenu("), "产物「···」必须打开产物菜单");
  // Git 行的「···」统一走 renderMoreAction，调用点分别打开文件/目录菜单。
  assert.ok(clientSource.includes('renderMoreAction((element, event) => openFileMenu('), "文件行「···」打开文件菜单");
  assert.ok(clientSource.includes('renderMoreAction((element, event) => openDirMenu('), "文件夹行「···」打开目录菜单");
  // Git 行的「···」渲染器只负责按钮外观，打开哪个菜单由调用点决定（见上面的两处断言）。
  // 名称悬停与「···」的样式。
  for (const rule of [".hud-name-row{", ".hud-name-hover{", ".hud-more-btn{", ".hud-hovercard{", ".hud-hovercard-title{"]) {
    assert.ok(clientSource.includes(rule), `样式表必须包含 ${rule}`);
  }
  assert.ok(clientSource.includes(".hud-hovercard-title{min-width:0;max-width:100%;font-size:14px;line-height:20px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}"), "悬停框标题使用主题主文字色并允许长词换行");
  assert.ok(clientSource.includes(".hud-hovercard-path{min-width:0;max-width:100%;font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;word-break:break-all}"), "悬停框路径使用主题次要文字色并允许长词换行");
  assert.ok(clientSource.includes(".hud-hovercard-time{min-width:0;max-width:100%;font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}"), "悬停框时间使用主题次要文字色");
  assert.ok(clientSource.includes(".hud-hovercard-status{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0;max-width:100%;font-size:12px;line-height:20px;color:var(--dsw-alias-label-tertiary)}"), "悬停框状态使用主题三级文字色并允许标签换行");
  assert.equal(clientSource.includes("--dsw-alias-hovercard-label-"), false, "不再使用仅适配深色表面的文字色");
  // 「···」在名称行里默认隐藏、悬浮时才出现（避免常驻遮挡名称）。
  assert.ok(clientSource.includes(".hud-name-row .hud-more-btn{opacity:0;visibility:hidden"), "名称行内默认隐藏");
  assert.ok(clientSource.includes(".hud-name-row:hover .hud-more-btn"), "悬浮时出现");
});

test("文案：新增键中英成对；版本与更新日志按固定分类分组", () => {
  const client = hudClient({ primitives: fakePrimitives(), state, workspaces, current: "sess" });
  const { zh, en } = client.dictionaries[0];
  const keys = [
    "moreActions", "hudShowPanel", "hudHidePanel",
    "hoverCreatedAt", "hoverTimeAgo", "timeNow", "timeMinutes", "timeHours", "timeDays", "timeMonths", "timeYears", "dateYmd",
    "changelog0251HoverSurface",
  ];
  for (const key of keys) {
    assert.equal(typeof zh[key], "string", `中文缺 ${key}`);
    assert.equal(typeof en[key], "string", `英文缺 ${key}`);
  }
  const entries = vm.runInNewContext(`${extractConst("CHANGELOG_ENTRIES")}\nCHANGELOG_ENTRIES;`);
  const latest = entries[0];
  const order = ["changelogGroupFeature", "changelogGroupExperience", "changelogGroupUi", "changelogGroupChange", "changelogGroupFix", "changelogGroupOther"];
  const positions = latest.groups.map((group) => order.indexOf(group.title));
  assert.ok(positions.every((index) => index >= 0), "分组只能取自固定分类");
  assert.equal(JSON.stringify([...positions].sort((a, b) => a - b)), JSON.stringify([...positions]), "分组顺序固定");
  assert.ok(latest.groups.length >= 1, "本版至少有一个非空分类");
  assert.ok(latest.groups.every((group) => group.items.length >= 1), "分类不能为空");
});

test("工作区逐行列出带图标的全路径，文件夹单独悬停 200ms 后展示完整路径", () => {
  const paths = ["/work/session", "C:/other/sub"];
  const client = hudClient({ primitives: fakePrimitives(), state, current: "sess",
    workspaces: [{ ...workspaces[0], sessionIds: ["sess"], defaultEnvironmentId: "env" }],
    workspaceApi: { environments: { getSnapshot: () => [{ environmentId: "env", resources: paths.map(path => ({ kind: "dir", path })) }], subscribe: () => () => {} } },
  });
  const session = sessionModule(client);
  const tree = session.type(session.props);
  const title = moduleOf(tree, "WorkspaceTitle");
  const content = cardOf(title.type(title.props)).props.content;
  const lines = nodes(content).filter(n => n.props.className === "hud-folder-path-line");
  assert.deepEqual(lines.map(n => n.children[1].children[0]), paths);
  assert.ok(lines.every(n => n.children[0].props.name === "folder"));
  const folders = moduleOf(tree, "WorkspaceFolders");
  const card = cardOf(folders.type(folders.props));
  assert.equal(card.props.openDelayMs, 200);
  assert.equal(card.props.side, "start");
  assert.ok(textsOf(card.props.content).includes(paths[0]));
  assert.equal(card.props.anchor.children[0].props.title, undefined);
});

test("子智能体悬停框从内容行起算，左右面板外均保留 10px", () => {
  for (const side of ["right", "left"]) {
    const panel = { getBoundingClientRect: () => ({ left: 100, right: 400 }) };
    const list = {
      classList: { contains: key => key === "hud-activity-list" },
      getBoundingClientRect: panel.getBoundingClientRect,
      firstElementChild: { getBoundingClientRect: () => ({ left: 114, right: 386 }) },
    };
    let layout;
    const context = vm.createContext({
      HUD_HOVERCARD_GAP: 10, getPanelSide: () => side,
      document: { querySelector: () => panel },
      react: { useState: init => [init(), update => { layout = update(init()); }] },
      useLayoutEffect: fn => fn(), subscribeHud() {}, subscribeSidebar() {}, subscribePanelPrefs() {},
    });
    vm.runInContext([extractFunction("hudHoverCardLayout"), extractFunction("useHoverCardLayout")].join("\n"), context);
    context.useHoverCardLayout({ current: list }, false);
    assert.equal(layout.side, side === "right" ? "start" : "end");
    assert.equal(layout.gap, 24);
  }
});

test("模型信息整行悬停 200ms 显示完整提供商、原模型标签和独立团队标签", () => {
  for (const language of ["zh", "en"]) {
    const client = hudClient({ primitives: fakePrimitives(), state, workspaces, current: "sess", language });
    const session = sessionModule(client);
    const show = (enabled, effort) => {
      const tree = session.type({ ...session.props, providerLabel: "minimax-cn",
        modelInfo: { model: "DeepSeek-Flash", effort, level: effort ? "mid" : "off" }, agentTeamEnabled: enabled });
      const row = moduleOf(tree, "SessionModelRow");
      return cardOf(row.type(row.props)).props;
    };
    const card = show(true, "High");
    assert.equal(card.openDelayMs, 200);
    assert.equal(card.surface, "theme");
    assert.equal(card.side, "start");
    assert.equal(card.anchor.props.className, "hud-model-row");
    assert.equal(nodes(card.anchor).some(node => node.props.title), false, "避免原生提示与悬停框重叠");
    const label = language === "zh" ? "DeepSeek-Flash：High" : "DeepSeek-Flash: High";
    assert.deepEqual(textsOf(card.content), ["minimax-cn", label, "Agent Team"]);
    const badges = nodes(card.content).filter(node => node.props.className === "hud-model-badge");
    assert.equal(badges.length, 2);
    assert.equal(badges[0].props["data-level"], "mid");
    assert.equal(badges[1].props["data-team"], "true");
    assert.deepEqual(textsOf(show(false, "High").content), ["minimax-cn", label]);
    assert.deepEqual(textsOf(show(false, null).content), ["minimax-cn", "DeepSeek-Flash"]);
  }
});

test("会话悬停框在路径和时间之间展示当前会话的智能体模式和官方图标", () => {
  const sess = { ...state.byId.sess, projectionValues: { agentPreset: "ptc" } };
  const client = hudClient({ primitives: fakePrimitives(), state: { current: "sess", byId: { sess } }, workspaces, current: "sess" });
  const row = titleRowElement(sessionModule(client));
  const content = cardOf(row.type(row.props)).props.content;
  const classes = classNames(content);
  const index = classes.indexOf("hud-hovercard-preset");
  assert.ok(index > classes.indexOf("hud-hovercard-path") && index < classes.indexOf("hud-hovercard-time"));
  assert.ok(textsOf(content).includes("ptc"));
  assert.ok(nodes(content).some(n => n.props?.name === "IconAgentPresetOutlineRegular"));
});

test("会话模式使用官方翻译和自定义名称，切换会话不沿用旧名称", async () => {
  let label = null;
  let dictionary = { presetAgentName: "智能体模式", presetPtcName: "PTC 模式" };
  const effects = [];
  const context = vm.createContext({
    react: { useState: () => [label, value => { label = value; }], useEffect: fn => effects.push(fn) },
    ctx: { locale: { bind: ns => key => ns === "settings.agentPreset" ? dictionary[key] ?? key : key } },
    remoteApi: () => ({ label: async sessionId => ({ ok: true, value: { id: "custom", name: sessionId + " mode" } }) }),
  });
  const name = vm.runInContext("(" + extractFunction("useSessionPresetName") + ")", context);
  assert.equal(name("a", "ptc"), "智能体模式");
  dictionary = { presetAgentName: "Agent Mode", presetChatName: "Chat mode" };
  assert.equal(name("a", "ptc"), "Agent Mode");
  assert.equal(name("a", "chat"), "Chat mode");
  dictionary = { presetPtcName: "PTC mode" };
  assert.equal(name("a", "ptc"), "PTC mode");
  assert.equal(name("a", "custom"), "custom");
  effects.pop()();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(name("a", "custom"), "a mode");
  assert.equal(name("b", "custom"), "custom");
  assert.equal(name("b", undefined), "");
});
