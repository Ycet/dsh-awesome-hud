// dsh-awesome-hud — v0.28.0：悬停框内容排版与图标回归。
// 覆盖：路径行统一带官方文件夹图标、待办标题行带待办图标、会话悬停框路径图标、
// 统一卡片外壳与间距/对齐样式，以及四个模块的接线。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { hudClient, nodes, moduleOf, extractConst, extractFunction, clientSource } from "./helpers/client-harness.mjs";

const zh = hudClient().dictionaries[0].zh;
const walk = (node) => {
  if (node === null || node === undefined) return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  if (typeof node !== "object") return [node];
  return [node, ...walk(node.children ?? [])];
};
const textOf = (node) => walk(node).filter((n) => typeof n === "string" || typeof n === "number").map(String).join("");

function hoverContentSandbox() {
  const context = vm.createContext({
    react: { createElement: (type, props, ...children) => ({ type: typeof type === "string" ? type : type?.name ?? "Component", props: props ?? {}, children }) },
    Icon: (props) => ({ type: "Icon", props, children: [] }),
    folderIcon: () => ({ type: "folder-icon", props: {}, children: [] }),
  });
  vm.runInContext(`${extractFunction("hudHoverCardPath")}\n${extractFunction("hudHoverCardContent")}`, context);
  return context;
}

test("共享悬停内容：带图标的路径行包裹完整路径，标题/时间/状态保持原有顺序", () => {
  const context = hoverContentSandbox();
  const card = context.hudHoverCardContent({
    title: "a.md",
    path: "/work/docs/a.md",
    timeText: "编辑于 2026-12-15 16:04",
    statuses: [{ label: "已暂存", kind: "done" }],
  });
  assert.deepEqual(Array.from(card.children).map((child) => child.props.className), [
    "hud-hovercard-title", "hud-hovercard-path-row", "hud-hovercard-time", "hud-hovercard-status",
  ]);
  const pathRow = Array.from(card.children).find((child) => child.props.className === "hud-hovercard-path-row");
  assert.equal(pathRow.children.length, 2);
  assert.equal(pathRow.children[0].props.className, "hud-hovercard-leading-icon", "路径左侧为固定图标列");
  assert.equal(pathRow.children[0].children[0].type, "folder-icon", "路径行使用官方文件夹图标");
  assert.equal(pathRow.children[1].props.className, "hud-hovercard-path");
  assert.equal(pathRow.children[1].children[0], "/work/docs/a.md", "路径文字放在图标右侧同一文字列");
  assert.equal(textOf(card), "a.md/work/docs/a.md编辑于 2026-12-15 16:04已暂存");

  const withoutPath = context.hudHoverCardContent({ title: "仅标题" });
  assert.deepEqual(Array.from(withoutPath.children).filter(Boolean).map((child) => child.props.className), ["hud-hovercard-title"], "缺数据时省略路径行");
});

test("共享悬停内容：待办全文使用带待办图标的标题行", () => {
  const context = hoverContentSandbox();
  const card = context.hudHoverCardContent({ title: "这是一条很长的待办事项完整内容", icon: "todo" });
  const children = Array.from(card.children).filter((child) => child !== null && child !== undefined);
  assert.equal(children.length, 1);
  const row = children[0];
  assert.equal(row.props.className, "hud-hovercard-title hud-hovercard-title-row");
  assert.equal(row.children[0].props.className, "hud-hovercard-leading-icon");
  assert.equal(row.children[0].children[0].type, "Icon");
  assert.equal(row.children[0].children[0].props.name, "todo", "左侧使用待办模块图标");
  assert.equal(row.children[0].children[0].props.size, 16);
  assert.equal(row.children[1].props.className, "hud-hovercard-title-text");
  assert.equal(row.children[1].children[0], "这是一条很长的待办事项完整内容", "完整待办文字保留在图标右侧");
});

test("会话悬停框：会话路径与工作区路径均带文件夹图标，内容行保持层级顺序", () => {
  const state = { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: Date.now() - 23 * 60000, displayTitle: "Session A" } } };
  const workspaces = [{ workspaceId: "ws-1", path: "/work/session", title: "Session", createdAt: "2026-09-10T12:20:00.000Z" }];
  const primitives = {
    HoverCard: function HoverCard(props) { return { type: { name: "HoverCard" }, props, children: [] }; },
  };
  const client = hudClient({ state, workspaces, current: "sess", primitives });
  const session = moduleOf(client.panel(), "SessionModule");
  const sessionTree = session.type(session.props);
  const titleRow = nodes(sessionTree).find((node) => node?.type?.name === "SessionTitleRow");
  const sessionCard = nodes(titleRow.type(titleRow.props)).find((node) => node?.type?.name === "HoverCard");
  const cardContent = sessionCard.props.content;
  const pathRow = nodes(cardContent).find((node) => node?.props?.className === "hud-hovercard-path-row");
  assert.ok(pathRow, "会话名称悬停框的路径行带图标容器");
  assert.equal(pathRow.children[0].children[0].props.name, "folder", "路径左侧为文件夹图标");
  assert.equal(pathRow.children[1].props.className, "hud-hovercard-path");
  assert.equal(pathRow.children[1].children[0], "/work/session");
  const classes = nodes(cardContent).map((node) => node?.props?.className).filter(Boolean);
  assert.deepEqual(classes.slice(0, 3), ["hud-hovercard", "hud-hovercard-title", "hud-hovercard-path-row"]);
  // 智能体模式行同样使用 16px 图标列，与路径行文字列对齐。
  const preset = nodes(cardContent).find((node) => node?.props?.className === "hud-hovercard-preset");
  if (preset !== undefined) assert.ok(nodes(preset).some((node) => node?.props?.className === "hud-hovercard-leading-icon"));
  // 工作区悬停框：目录路径行仍带文件夹图标。
  const workspace = moduleOf(sessionTree, "WorkspaceTitle");
  const workspaceCard = nodes(workspace.type(workspace.props)).find((node) => node?.type?.name === "HoverCard");
  const folderLine = nodes(workspaceCard.props.content).find((node) => node?.props?.className === "hud-folder-path-line");
  assert.ok(folderLine, "工作区名称悬停框保留目录路径行");
  assert.equal(folderLine.children[0].props.name, "folder");
});

test("待办悬停框：完整文字左侧带待办模块图标", async () => {
  let slots = []; let cursor = 0;
  const hooks = {
    reset() { slots = []; cursor = 0; }, rewind() { cursor = 0; },
    reactOverrides: {
      useState(init) { const i = cursor++; if (!(i in slots)) slots[i] = typeof init === "function" ? init() : init; return [slots[i], (n) => { slots[i] = typeof n === "function" ? n(slots[i]) : n; }]; },
      useRef(v) { const i = cursor++; if (!(i in slots)) slots[i] = { current: v }; return slots[i]; },
      useEffect() {}, useMemo(fn) { return fn(); }, useCallback(fn) { return fn; },
    },
  };
  const todos = [{ id: "t1", text: "这是一个很长的待办事项，用来检查完整内容左侧的待办图标", done: false }];
  const client = hudClient({ current: "s1", language: "zh", storage: { "dsh-awesome-hud:todos": JSON.stringify({ "/ws": todos }) }, reactOverrides: hooks.reactOverrides });
  const module = moduleOf(client.panel(), "TodoModule");
  hooks.reset();
  const props = { ...module.props, workspaceKey: "/ws", workspaceCandidates: [], sessionId: "s1", fold: false, onFoldChange() {} };
  const render = () => { hooks.rewind(); return module.type(props); };
  const hoverAnchor = {
    isConnected: true,
    closest: () => ({ getBoundingClientRect: () => ({ left: 930, right: 1230, top: 90, bottom: 700, width: 300, height: 610 }) }),
    getBoundingClientRect: () => ({ left: 950, right: 1210, top: 130, bottom: 170, width: 260, height: 40 }),
  };
  const item = nodes(render()).find((node) => node?.props?.className === "hud-todo-item");
  item.props.onMouseEnter({ currentTarget: hoverAnchor });
  await new Promise((resolve) => setTimeout(resolve, 230));
  const tip = nodes(render()).find((node) => node?.props?.className === "hud-info-tip hud-session-tip");
  assert.ok(tip, "悬停 0.2 秒后显示待办悬停框");
  const icon = nodes(tip).find((node) => node?.props?.name === "todo");
  assert.ok(icon, "待办完整内容左侧显示待办模块图标");
  assert.equal(icon.props.size, 16);
  const titleRow = nodes(tip).find((node) => node?.props?.className === "hud-hovercard-title hud-hovercard-title-row");
  assert.ok(titleRow, "待办标题行使用带图标布局");
  assert.equal(textOf(tip), todos[0].text, "完整文字保持不变");
});

test("四个模块的悬停框接线：路径行自动带图标，排版样式统一", () => {
  // 输出与 Git 变更走共享 hudHoverCardContent，path 字段即可获得文件夹图标。
  assert.match(clientSource, /hudHoverCardContent\(tipInfo\)/);
  assert.match(clientSource, /hudHoverCardContent\(gitChangeHoverInfo\(fileTip, props\.git\?\.root, t\)\)/);
  assert.match(clientSource, /gitCheckoutHoverContent\(checkoutTip\)/);
  assert.match(clientSource, /function gitCheckoutHoverContent\(tip\)/);
  assert.match(clientSource, /hudHoverCardContent\(\{ title: hoverTip\.text, icon: "todo" \}\)/);
  // 统一卡片外壳：官方悬停框的 12px 16px 内边距、圆角与表面；244px 仅保留宽度收敛。
  const css = clientSource;
  assert.match(css, /\.hud-info-tip\{[^}]*padding:12px 16px/);
  assert.match(css, /\.hud-info-tip\{[^}]*border:0;border-radius:var\(--dsw-radius-lg,12px\)/);
  assert.match(css, /\.hud-info-tip\{[^}]*background:var\(--dsw-alias-bg-layer-1,var\(--hud-surface-bg\)\)/);
  assert.match(css, /\.hud-info-tip\{[^}]*box-shadow:var\(--dsw-elevation-panel,0 8px 26px rgba\(0,0,0,\.2\)\)/);
  assert.match(css, /\.hud-info-tip \.hud-hovercard\{gap:8px\}/);
  assert.match(css, /\.hud-info-tip\.hud-session-tip\{width:244px;max-width:min\(244px,calc\(100vw - 24px\)\)\}/);
  assert.doesNotMatch(css, /\.hud-info-tip\.hud-session-tip \.hud-hovercard-title/);
  // 内容排版：统一 8px 行距、16px 图标列 + 6px 间距、文字列可收缩换行、时间使用等宽数字。
  assert.match(css, /\.hud-hovercard\{row-gap:8px\}/);
  assert.match(css, /\.hud-hovercard-title-row\{display:flex;align-items:flex-start;gap:6px\}/);
  assert.match(css, /\.hud-hovercard-leading-icon\{display:inline-flex;flex:none;align-items:center;justify-content:center;width:16px;height:16px;color:inherit\}/);
  assert.match(css, /\.hud-hovercard-path-row\{display:flex;align-items:flex-start;gap:6px;min-width:0;max-width:100%;color:var\(--dsw-alias-label-secondary\)\}/);
  assert.match(css, /\.hud-hovercard-path-row \.hud-hovercard-path\{flex:1 1 auto;min-width:0\}/);
  assert.match(css, /\.hud-hovercard-time\{font-variant-numeric:tabular-nums\}/);
});

test("文案：悬停框排版相关指南与更新日志条目中英成对", () => {
  const { zh: zd, en: ed } = hudClient().dictionaries[0];
  for (const key of ["guideSessionPaths", "guideOutputsHover", "guideGitHoverChat", "guideTodoHover", "guideGitShowBranch", "changelog0280HoverLayout", "changelog0280NoteHover", "changelog0280GitBranchCard", "changelog0280GitHeader"]) {
    assert.equal(typeof zd[key], "string", `${key} 需要中文`);
    assert.equal(typeof ed[key], "string", `${key} 需要英文`);
  }
  const entries = vm.runInNewContext(`${extractConst("CHANGELOG_ENTRIES")}\nCHANGELOG_ENTRIES;`);
  const entry = Array.from(entries).find((item) => item.version === "v0.28.0");
  const group = Array.from(entry.groups).find((item) => Array.from(item.items).includes("changelog0280HoverLayout"));
  assert.equal(group.title, "changelogGroupUi");
});
