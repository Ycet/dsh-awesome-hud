// dsh-awesome-hud — v0.27.3：悬停框定位回归。
// Git graph 页面保持原来的提交行上下定位；变更文件浮窗 / 侧边栏改用鼠标左右两侧定位，
// 两侧悬停框都补齐视口夹取、内部滚动与文字换行，避免被页面截断或文字超出框外。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { clientSource as source, extractConst, extractFunction, hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";

function loadPlacement(extra = {}) {
  const context = vm.createContext({ Number, Math, ...extra });
  vm.runInContext([
    extractConst("HUD_HOVERCARD_MARGIN"),
    extractConst("HUD_HOVERCARD_GAP"),
    extractFunction("gitGraphTipPlacement"),
    extractFunction("gitGraphTipStyle"),
    extractFunction("hudPointerTipPlacement"),
    extractFunction("hudPointerOf"),
    extractFunction("hudPointerTipStyle"),
    "this.place = hudPointerTipPlacement; this.graphPlace = gitGraphTipPlacement; this.graphStyleFor = gitGraphTipStyle; this.pointerOf = hudPointerOf; this.styleFor = hudPointerTipStyle;",
  ].join("\n"), context);
  return context;
}
const plain = (value) => JSON.parse(JSON.stringify(value));

test("Git graph：空间充足时优先显示在提交行下方，与行左边对齐并留 10px 间距", () => {
  const { graphPlace } = loadPlacement();
  const result = graphPlace({ left: 50, right: 950, top: 100, bottom: 140 }, 1200, 900, 460);
  assert.deepEqual(plain(result), {
    placement: "below",
    left: 50,
    top: 150,
    maxWidth: 460,
    maxHeight: 742,
  });
  assert.ok(result.top > 140, "提示框顶边必须在提交行底边下方");
});

test("Git graph：靠近视口底部时翻到提交行上方，底边与行顶边保留间距", () => {
  const { graphPlace } = loadPlacement();
  const result = graphPlace({ left: 100, right: 700, top: 820, bottom: 860 }, 1200, 900, 460);
  assert.deepEqual(plain(result), {
    placement: "above",
    left: 100,
    bottom: 90,
    maxWidth: 460,
    maxHeight: 802,
  });
  // 固定定位 bottom=90 + 视口高 900：提示框底边 y=810，位于行顶边 820 上方 10px。
  assert.equal(900 - result.bottom, 810);
  assert.ok(900 - result.bottom <= 820 - 10);
});

test("Git graph：上下两侧都不足预计高度时选空间更大的一侧", () => {
  const { graphPlace } = loadPlacement();
  const topMore = graphPlace({ left: 20, right: 400, top: 100, bottom: 120 }, 800, 180, 460);
  assert.equal(topMore.placement, "above", "下方剩 42px、上方剩 82px，应选上方");
  assert.equal(topMore.maxHeight, 82);
  assert.equal(topMore.bottom, 90);

  const bottomMore = graphPlace({ left: 20, right: 400, top: 50, bottom: 70 }, 800, 160, 460);
  assert.equal(bottomMore.placement, "below", "下方剩 72px、上方剩 32px，二者都不足预计高度时选下方");
  assert.equal(bottomMore.maxHeight, 72);
  assert.equal(bottomMore.top, 80);
});

test("Git graph：上下均无最小可用空间、参数非法或视口过窄时返回 null", () => {
  const { graphPlace } = loadPlacement();
  assert.equal(graphPlace({ left: 20, right: 400, top: 40, bottom: 80 }, 800, 120, 460), null);
  assert.equal(graphPlace({ left: 20, right: 400, top: 100, bottom: 80 }, 800, 500, 460), null);
  assert.equal(graphPlace({ left: 20, right: 400, top: 100, bottom: 140 }, 90, 500, 460), null);
  assert.equal(graphPlace(null, 800, 500, 460), null);
  assert.equal(graphPlace({ left: 20, right: 400, top: 100, bottom: 140 }, 800, 500, 0), null);
});

test("Git graph：水平方向夹取在视口 8px 安全边距内，宽屏与窄屏都自适应", () => {
  const { graphPlace } = loadPlacement();
  const rightEdge = graphPlace({ left: 450, right: 495, top: 100, bottom: 140 }, 500, 900, 460);
  assert.equal(rightEdge.left, 32);
  assert.equal(rightEdge.maxWidth, 460);
  const narrow = graphPlace({ left: 0, right: 280, top: 100, bottom: 140 }, 300, 900, 460);
  assert.equal(narrow.left, 8);
  assert.equal(narrow.maxWidth, 284);
});

test("Git graph：DOM 包装器读取提交行矩形和视口尺寸，缺失或失败时返回 null", () => {
  const { graphStyleFor } = loadPlacement({ innerWidth: 1000, innerHeight: 800 });
  const anchor = { getBoundingClientRect: () => ({ left: 24, right: 900, top: 650, bottom: 690 }) };
  const result = plain(graphStyleFor(anchor, 460));
  assert.equal(result.placement, "above");
  assert.equal(result.bottom, 800 - 650 + 10);
  assert.equal(graphStyleFor(null, 460), null);
  assert.equal(graphStyleFor({ getBoundingClientRect: () => ({ left: NaN }) }, 460), null);
});

test("鼠标左右侧定位：鼠标在视口中间时优先显示在右侧，左缘 = 鼠标 x + 间距", () => {
  const { place } = loadPlacement();
  const result = place(600, 200, 1280, 800, 340);
  assert.deepEqual(plain(result), {
    placement: "right",
    left: 610,
    top: 190,
    maxWidth: 340,
    maxHeight: 602,
  });
  assert.ok(result.left > 600, "提示框在鼠标右侧");
  assert.equal(result.right, undefined);
});

test("鼠标左右侧定位：靠近视口右缘时翻到鼠标左侧，右缘留出间距并保持完整宽度", () => {
  const { place } = loadPlacement();
  const result = place(1220, 200, 1280, 800, 340);
  assert.deepEqual(plain(result), {
    placement: "left",
    right: 70,
    top: 190,
    maxWidth: 340,
    maxHeight: 602,
  });
  // 固定定位 right=70 + 视口宽 1280：框右缘 1210 = 鼠标 x 1220 - 间距 10。
  assert.equal(1280 - result.right, 1210);
  assert.ok(1210 <= 1220 - 10);
});

test("鼠标左右侧定位：靠近视口底部时上移提示框并给出最大高度，保证不越出视口", () => {
  const { place } = loadPlacement();
  const result = place(600, 790, 1280, 800, 340);
  assert.equal(result.placement, "right");
  assert.equal(result.top, 612, "顶部 = 视口高 - 安全边距 - 预计高度");
  assert.equal(result.maxHeight, 180);
  assert.ok(result.top + result.maxHeight <= 800 - 8, "提示框最高不越过底部安全边距");
});

test("鼠标左右侧定位：窄视口按可用空间收窄宽度；两侧都不足最小宽度或参数非法时返回 null", () => {
  const { place } = loadPlacement();
  const narrow = place(100, 100, 300, 500, 340);
  assert.equal(narrow.placement, "right");
  assert.equal(narrow.left, 110);
  assert.equal(narrow.maxWidth, 182);
  assert.equal(place(80, 100, 160, 500, 340), null, "两侧都不足 80px 时不显示");
  assert.equal(place(80, 100, 90, 500, 340), null, "视口过窄放不下最小宽度");
  assert.equal(place(Number.NaN, 100, 1280, 800, 340), null);
  assert.equal(place(600, 200, 0, 800, 340), null);
  assert.equal(place(600, 200, 1280, 800, 0), null);
  // 超出视口的鼠标坐标先夹回视口内，再按左右两侧空间定位。
  const clamped = place(99999, 99999, 1280, 800, 340);
  assert.equal(clamped.placement, "left");
  assert.equal(clamped.right, 18);
  assert.equal(clamped.top, 612);
  assert.equal(clamped.maxHeight, 180);
});

test("鼠标坐标读取：优先使用鼠标事件坐标，缺少坐标时退回触发元素中心", () => {
  const { pointerOf } = loadPlacement();
  assert.deepEqual(plain(pointerOf({ clientX: 320, clientY: 240 }, null)), { x: 320, y: 240 });
  const anchor = { getBoundingClientRect: () => ({ left: 100, right: 180, top: 40, bottom: 60 }) };
  assert.deepEqual(plain(pointerOf({}, anchor)), { x: 140, y: 50 });
  assert.equal(pointerOf({}, null), null);
  assert.equal(pointerOf({}, { getBoundingClientRect: () => ({ left: Number.NaN }) }), null);
});

test("鼠标定位包装器读取视口尺寸；缺失坐标或视口时返回 null", () => {
  const { styleFor } = loadPlacement({ innerWidth: 1000, innerHeight: 800 });
  const result = plain(styleFor({ x: 900, y: 300 }, 460));
  assert.equal(result.placement, "left");
  assert.equal(result.right, 110);
  assert.equal(result.maxWidth, 460);
  assert.equal(styleFor(null, 460), null);
  const missing = loadPlacement();
  assert.equal(missing.styleFor({ x: 10, y: 10 }, 340), null, "视口尺寸不可用时返回 null");
});

test("接线：Git graph 保持上下定位，浮窗/侧栏变更文件改用鼠标左右侧定位", () => {
  const graphStart = source.indexOf("const hoverTip = (event, commit) => {");
  const graphEnd = source.indexOf("const openMenu = (event, commit) => {", graphStart);
  const graph = source.slice(graphStart, graphEnd);
  assert.match(graph, /const placed = gitGraphTipStyle\(anchorEl, 460\);/);
  assert.match(graph, /const placed = gitGraphTipStyle\(anchorEl, 520\);/);
  assert.match(graph, /const \{ placement, \.\.\.style \} = placed;\s*\n\s*setTip\(\{ style, placement, commit \}\);/);
  assert.match(graph, /\}, FILE_TIP_DELAY_MS\);/, "提交悬停框在停留 200ms 后显示");
  assert.doesNotMatch(graph, /\},\s*500\);/, "不再使用 500ms 触发延时");
  assert.doesNotMatch(graph, /hudPointerTipStyle|hudOutsideTipStyle/);
  assert.match(source, /className: "hud-git-tip",\s*\n\s*style: tip\.style,\s*\n\s*"data-placement": tip\.placement \?\? "below",\s*\n\s*role: "tooltip",\s*\n\s*onMouseEnter: cancelTipClose,\s*\n\s*onMouseLeave: scheduleTipClose,/);
  assert.match(source, /\.hud-git-tip\{[^}]*box-sizing:border-box;max-height:calc\(100vh - 16px\);overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain\}/);
  assert.match(source, /className: "hud-git-tip-subject" \}, tip\.commit\.message \|\| tip\.commit\.subject\)/);
  assert.match(source, /\.hud-git-tip-subject\{white-space:pre-wrap\}/);

  const scheduleStart = source.indexOf("const scheduleFileTip = (event, target, group, kind) => {");
  const scheduleEnd = source.indexOf("react.useEffect(() => {", scheduleStart);
  const schedule = source.slice(scheduleStart, scheduleEnd);
  assert.match(schedule, /filePointerRef.current = hudPointerOf\(event, anchorEl\);/);
  assert.match(schedule, /filesOnly \? hudPointerTipStyle\(pointer, 340, 220\) : hudOutsideTipStyle\(anchorEl, 340\)/);
});

test("Git graph 悬停框单列创建时间，旧数据或无效时间不留空行", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const committedAt = "2026-12-29T08:07:59+08:00";
  const commits = [committedAt, undefined, "invalid"].map((stamp, i) => ({
    hash: String(i).repeat(40), subject: "标题", message: "标题\n\n正文", date: "2 hours ago", committedAt: stamp,
  }));
  const client = hudClient({
    current: "fixture", state: { current: "fixture", byId: { fixture: { cwd: "/repo" } } },
    respond: () => ({ ok: true, commits, currentBranch: "main" }),
  });
  const git = moduleOf(client.panel(), "GitModule");
  const render = client.mount({ ...git, props: { ...git.props, fold: false, git: { isRepo: true, branch: "main", files: [] } } });
  await nodes(render()).find((node) => node.props.title === "gitGraph").props.onClick();
  const graph = client.mount(moduleOf(render(), "GitGraphView"));
  const anchor = { getBoundingClientRect: () => ({ left: 50, right: 750, top: 700, bottom: 740 }) };
  for (const [i, commit] of commits.entries()) {
    nodes(graph()).filter((node) => node.props.className === "hud-git-head")[i].props.onMouseEnter({ currentTarget: anchor });
    t.mock.timers.tick(500);
    const tip = nodes(graph()).find((node) => node.props.className === "hud-git-tip");
    assert.equal(tip.props["data-placement"], "above");
    const rows = tip.children.filter(Boolean);
    assert.equal(rows[0].children[0], commit.message);
    assert.equal(nodes(tip).some((node) => node.props?.className === "hud-git-tip-checkout"), false, "无检出信息时不显示位置行");
    assert.equal(rows[1].children[0], `${commit.hash} · ${commit.date}`);
    assert.equal(rows.length, i === 0 ? 3 : 2);
    if (i === 0) {
      assert.equal(rows[2].type, "time");
      assert.equal(rows[2].props.dateTime, committedAt);
      assert.equal(rows[2].children[0], "hoverCreatedAt");
    }
  }
});

test("Git graph 悬停框在已检出分支标签内显示项目目录或工作树基点", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const refs = [
    { kind: "head", text: "HEAD" },
    { kind: "branch", text: "main", worktree: { main: true, path: "/work/main", name: "repo" } },
    { kind: "branch", text: "dev", worktree: { main: false, path: "/work/wt-one", name: "wt-one" } },
    { kind: "branch", text: "side" },
  ];
  const commits = [{ hash: "a".repeat(40), subject: "标题", message: "标题", date: "2 hours ago", committedAt: "2026-12-29T08:07:59+08:00", refs }];
  const client = hudClient({
    current: "fixture", state: { current: "fixture", byId: { fixture: { cwd: "/repo" } } }, language: "zh",
    respond: () => ({ ok: true, commits, currentBranch: "dev" }),
  });
  const git = moduleOf(client.panel(), "GitModule");
  const render = client.mount({ ...git, props: { ...git.props, fold: false, worktreeBases: { dev: "main" }, git: { isRepo: true, branch: "dev", files: [] } } });
  await nodes(render()).find((node) => node?.type === "button" && node.props.title === "git 图谱").props.onClick();
  const graph = client.mount(moduleOf(render(), "GitGraphView"));
  const anchor = { getBoundingClientRect: () => ({ left: 50, right: 750, top: 700, bottom: 740 }) };
  nodes(graph()).find((node) => node.props.className === "hud-git-head").props.onMouseEnter({ currentTarget: anchor });
  t.mock.timers.tick(500);
  const tip = nodes(graph()).find((node) => node.props.className === "hud-git-tip");
  assert.equal(nodes(tip).some((node) => node.props?.className === "hud-git-tip-checkout"), false, "不再显示独立的检出位置行");
  const pills = nodes(tip).filter((node) => (node?.props?.className ?? "").split(" ").includes("hud-git-tip-ref"));
  const pillOf = (name) => pills.find((pill) => nodes(pill).some((node) => node?.props?.className === "hud-git-tip-ref-text" && node.children[0] === name));
  const hintOf = (name) => {
    const pill = pillOf(name);
    const hint = pill === undefined ? undefined : nodes(pill).find((node) => node?.props?.className === "hud-git-tip-ref-checkout");
    return hint === undefined ? null : hint.children[0];
  };
  assert.equal(hintOf("main"), "(项目目录)", "主目录检出的分支标签用括号追加项目目录");
  assert.equal(hintOf("dev"), "(工作树 · 基于 main)", "工作树检出的分支标签用括号追加工作树与基点");
  assert.equal(pillOf("side") !== undefined, true, "未检出分支仍显示分支标签");
  assert.equal(hintOf("side"), null, "未检出分支标签不追加说明");
  const css = client.styles.join("");
  assert.match(css, /\.hud-git-tip-ref-checkout\{[^}]*color:var\(--hud-ui-blue\)/, "括号与检出说明使用蓝色文字");
  assert.doesNotMatch(css, /\.hud-git-tip-ref-checkout\{[^}]*opacity:\.82/, "蓝色文字不再被半透明弱化");
});

test("浮窗文件行悬停卡：按鼠标事件坐标放在鼠标左侧，placement 不进入内联样式", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const current = "fixture";
  const client = hudClient({ current, state: { current, byId: { [current]: { cwd: "/repo" } } } });
  const git = moduleOf(client.panel(), "GitModule");
  const snapshot = { isRepo: true, branch: "main", files: [{ path: "超级长的文件名_demo_v1_改前备份_20261225.html", status: "M", unstaged: true }] };
  const anchor = {
    getBoundingClientRect: () => ({ left: 100, right: 300, top: 200, bottom: 228 }),
    closest: () => ({ getBoundingClientRect: () => ({ left: 80, right: 360, top: 40, bottom: 760 }) }),
  };
  const render = client.mount({ ...git, props: { ...git.props, fold: false, git: snapshot, filesOnly: true } });
  const row = nodes(render()).find((node) => node.props?.className === "hud-git-file-btn");
  row.props.onMouseEnter({ currentTarget: anchor, clientX: 80, clientY: 150 });
  t.mock.timers.tick(100);
  row.props.onMouseMove({ currentTarget: anchor, clientX: 1200, clientY: 150 });
  t.mock.timers.tick(100);
  const active = nodes(render());
  const tip = active.find((node) => node.props?.className === "hud-info-tip");
  const activeRow = active.find((node) => node.props?.className === "hud-git-file-btn");
  assert.ok(tip, "200ms 后显示悬停卡");
  // 视口 1280×800：鼠标右侧只剩 62px，自动翻到左侧；右缘 = 视口宽 - 鼠标 x + 10。
  assert.equal(tip.props.style.right, 90);
  assert.equal(tip.props.style.left, undefined);
  assert.equal(tip.props.style.top, 140);
  assert.equal(tip.props.style.maxWidth, 340);
  assert.equal(tip.props.style.placement, undefined, "placement 不能作为内联样式输出");
  const node = { style: {}, getBoundingClientRect: () => ({ height: 300 }) };
  tip.props.ref(node);
  activeRow.props.onMouseMove({ currentTarget: anchor, clientX: 100, clientY: 790 });
  assert.equal(node.style.left, "110px");
  assert.equal(node.style.right, "");
  assert.equal(node.style.top, "492px", "测量换行后的真实高度，保留 8px 边距");
  activeRow.props.onMouseMove({ currentTarget: anchor, clientX: 1200, clientY: 200 });
  assert.equal(node.style.left, "");
  assert.equal(node.style.right, "90px");
  assert.equal(node.style.top, "190px");
});

test("样式：悬停框限制在视口内并允许内部滚动，悬停卡文字在框内换行", () => {
  const client = hudClient();
  const css = client.styles.join("\n");
  for (const selector of [".hud-info-tip", ".hud-file-tip", ".hud-git-tip", ".hud-context-tip"]) {
    const rule = new RegExp(`\\${selector}\\{[^}]*max-height:calc\\(100vh - 16px\\)[^}]*overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain[^}]*\\}`).exec(css);
    assert.ok(rule, `${selector} 需要视口高度上限、纵向滚动与横向隐藏`);
  }
  assert.match(css, /\.hud-info-tip\{[^}]*overflow-wrap:anywhere/);
  assert.match(css, /\.hud-file-tip\{[^}]*overflow-wrap:anywhere;word-break:break-all/);
  assert.match(css, /\.hud-hovercard-title\{[^}]*overflow-wrap:anywhere\}/);
  assert.match(css, /\.hud-hovercard-path\{[^}]*overflow-wrap:anywhere;word-break:break-all\}/);
  assert.match(css, /\.hud-hovercard-time\{[^}]*overflow-wrap:anywhere\}/);
  assert.match(css, /\.hud-hovercard-status\{[^}]*flex-wrap:wrap/);
  assert.match(css, /\.hud-hovercard\{[^}]*min-width:0;max-width:100%/);
});

test("词典：v0.27.3 更新日志条目与说明页描述中英成对", () => {
  const { zh, en } = hudClient().dictionaries[0];
  for (const key of ["changelog0273TooltipClip", "changelog0273PointerTooltip"]) {
    assert.equal(typeof zh[key], "string", `中文缺少 ${key}`);
    assert.equal(typeof en[key], "string", `英文缺少 ${key}`);
    assert.notEqual(zh[key], "", key);
    assert.notEqual(en[key], "", key);
  }
  assert.match(zh.guideGitHoverChat, /左右侧/);
  assert.match(en.guideGitHoverChat, /beside the pointer/);
  assert.match(zh.guideGitGraph, /完整提交信息/);
  assert.match(en.guideGitGraph, /full message/);
  assert.doesNotMatch(zh.changelog0273PointerTooltip, /弹窗/);
  assert.match(zh.changelog0273PointerTooltip, /git graph 页面保持原来的上下定位/);
  assert.match(en.changelog0273PointerTooltip, /Git graph page keeps its original placement/);
});
