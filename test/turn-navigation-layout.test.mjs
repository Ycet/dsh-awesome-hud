import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");

// A 方案（v0.24.0）后，HUD 只向宿主声明 --dsh-chat-end-reserve，正文与轮次导航一起由
// ConversationRoot 的 scrollBody 让位；旧的轮次导航样式覆盖（syncTurnNavigation /
// restoreTurnNavigation / turnNavStyles）已删除，这里锁住“不再回潮”。
test("A 方案：轮次导航不再单独覆盖样式，正文预留由宿主统一处理", () => {
  assert.doesNotMatch(source, /syncTurnNavigation\(/);
  assert.doesNotMatch(source, /restoreTurnNavigation\(/);
  assert.doesNotMatch(source, /turnNavStyles/);
  // 预留仍由面板 effect 写入正文容器，宿主据此 pad 正文（含轮次导航区域）。
  assert.match(source, /body\.style\.setProperty\("--dsh-chat-end-reserve", reserveValue\);/);
  assert.match(source, /conversationBody = resolveConversationBody\(scrollEl\);/);
});

test("预留值与过渡同源：卡片 348、边栏 340、动画 160ms", () => {
  assert.match(source, /function hudPanelReserveWidth\(style = "card"\) \{\s*return PANEL_WIDTH \+ \(style === "sidebar" \? 40 : HUD_PANEL_GAP \+ 40\);/);
  assert.match(source, /const reservePx = hudPanelReserveWidth\(panelStyle\);/);
  assert.match(source, /const HUD_PANEL_ANIM_MS = 160;/);
  assert.match(source, /scroll\.style\.setProperty\("transition", "padding-inline-end 160ms cubic-bezier\(0\.4, 0, 0\.2, 1\)"\)/);
});
