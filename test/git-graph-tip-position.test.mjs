// dsh-awesome-hud — v0.25.3：git graph 提交悬停框显示在对应提交行上方或下方。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { clientSource as source, extractConst, extractFunction } from "./helpers/client-harness.mjs";

function loadPlacement(extra = {}) {
  const context = vm.createContext({ Number, Math, ...extra });
  vm.runInContext([
    extractConst("HUD_HOVERCARD_MARGIN"),
    extractConst("HUD_HOVERCARD_GAP"),
    extractFunction("gitGraphTipPlacement"),
    extractFunction("gitGraphTipStyle"),
    "this.place = gitGraphTipPlacement; this.styleFor = gitGraphTipStyle;",
  ].join("\n"), context);
  return context;
}
const plain = (value) => JSON.parse(JSON.stringify(value));

test("空间充足时优先显示在提交行下方：与行左边对齐、留 10px 间距且不压住行", () => {
  const { place } = loadPlacement();
  const result = place({ left: 50, right: 950, top: 100, bottom: 140 }, 1200, 900, 460);
  assert.deepEqual(plain(result), {
    placement: "below",
    left: 50,
    top: 150,
    maxWidth: 460,
    maxHeight: 742,
  });
  assert.ok(result.top > 140, "提示框顶边必须在提交行底边下方");
});

test("靠近视口底部时翻到提交行上方，底边与行顶边保留间距", () => {
  const { place } = loadPlacement();
  const result = place({ left: 100, right: 700, top: 820, bottom: 860 }, 1200, 900, 460);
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

test("上下两侧都不足预计高度时选空间更大的一侧", () => {
  const { place } = loadPlacement();
  const topMore = place({ left: 20, right: 400, top: 100, bottom: 120 }, 800, 180, 460);
  assert.equal(topMore.placement, "above", "下方剩 42px、上方剩 82px，应选上方");
  assert.equal(topMore.maxHeight, 82);
  assert.equal(topMore.bottom, 90);

  const bottomMore = place({ left: 20, right: 400, top: 50, bottom: 70 }, 800, 160, 460);
  assert.equal(bottomMore.placement, "below", "下方剩 72px、上方剩 32px，二者都不足预计高度时选下方");
  assert.equal(bottomMore.maxHeight, 72);
  assert.equal(bottomMore.top, 80);
});

test("上下均无最小可用空间、参数非法或视口过窄时返回 null", () => {
  const { place } = loadPlacement();
  assert.equal(place({ left: 20, right: 400, top: 40, bottom: 80 }, 800, 120, 460), null);
  assert.equal(place({ left: 20, right: 400, top: 100, bottom: 80 }, 800, 500, 460), null);
  assert.equal(place({ left: 20, right: 400, top: 100, bottom: 140 }, 90, 500, 460), null);
  assert.equal(place(null, 800, 500, 460), null);
  assert.equal(place({ left: 20, right: 400, top: 100, bottom: 140 }, 800, 500, 0), null);
});

test("水平方向夹取在视口 8px 安全边距内，宽屏与窄屏都自适应", () => {
  const { place } = loadPlacement();
  const rightEdge = place({ left: 450, right: 495, top: 100, bottom: 140 }, 500, 900, 460);
  assert.equal(rightEdge.left, 32);
  assert.equal(rightEdge.maxWidth, 460);
  const narrow = place({ left: 0, right: 280, top: 100, bottom: 140 }, 300, 900, 460);
  assert.equal(narrow.left, 8);
  assert.equal(narrow.maxWidth, 284);
});

test("DOM 包装器读取提交行矩形和视口尺寸，缺失或失败时返回 null", () => {
  const { styleFor } = loadPlacement({ innerWidth: 1000, innerHeight: 800 });
  const anchor = { getBoundingClientRect: () => ({ left: 24, right: 900, top: 650, bottom: 690 }) };
  const result = plain(styleFor(anchor, 460));
  assert.equal(result.placement, "above");
  assert.equal(result.bottom, 800 - 650 + 10);
  assert.equal(styleFor(null, 460), null);
  assert.equal(styleFor({ getBoundingClientRect: () => ({ left: NaN }) }, 460), null);
});

test("GitGraphView 接线：提交悬停改用上下定位函数，提示节点带方位并保持可交互与滚动容器", () => {
  const start = source.indexOf("const hoverTip = (event, commit) => {");
  const end = source.indexOf("/** 提交抽屉里的变更文件行", start);
  const snippet = source.slice(start, end);
  assert.match(snippet, /const placed = gitGraphTipStyle\(anchorEl, 460\);/);
  assert.match(snippet, /const \{ placement, \.\.\.style \} = placed;\s*\n\s*setTip\(\{ style, placement, commit \}\);/);
  assert.doesNotMatch(snippet, /hudOutsideTipStyle/);
  assert.match(source, /className: "hud-git-tip",\s*\n\s*style: tip\.style,\s*\n\s*"data-placement": tip\.placement \?\? "below",\s*\n\s*role: "tooltip",\s*\n\s*onMouseEnter: cancelTipClose,\s*\n\s*onMouseLeave: scheduleTipClose,/);
  assert.match(source, /\.hud-git-tip\{[^}]*box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain\}/);
  assert.match(source, /className: "hud-git-tip-subject" \}, tip\.commit\.message \|\| tip\.commit\.subject\)/);
  assert.match(source, /\.hud-git-tip-subject\{white-space:pre-wrap\}/);
});
