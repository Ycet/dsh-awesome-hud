import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test("HUD client reads rc.1 pending interactions through the standard root hook", async () => {
  const [source, packageText] = await Promise.all([
    readFile(join(root, "lib/client.js"), "utf8"),
    readFile(join(root, "package.json"), "utf8")
  ]);
  const pkg = JSON.parse(packageText);

  assert.ok(pkg.dsh.client.inject.includes("@deepseek-ai/dsh-client-ui-session"));
  assert.match(source, /function HudPanel\(\{ useSessionPendingInteraction = useNoPendingInteraction, closing = false, overlayMode = false, renderFactorySlot \}\)/);
  // v0.24.2：窄窗口浮层的外部点击要放过 HUD 自己 portal 的弹窗。
  assert.ok(source.includes("target.closest(\"[class*='hud-']\") !== null"), '浮层外部点击应忽略 HUD 自有弹层');
  assert.match(source, /const pending = useSessionPendingInteraction\(\(snapshot\) =>/);
  assert.match(source, /current === undefined \? undefined : snapshot\?\.get\?\.\(current\)/);
  assert.match(source, /pendingInteraction: pending\?\.kind/);
  assert.doesNotMatch(source, /pendingInteraction: summary\?\.pendingInteraction/);
  assert.match(source, /function HudPanelRoot\(\{ useSessionPendingInteraction, usePanelInfo, renderFactorySlot \}\)/);
  assert.match(source, /react\.createElement\(HudPanel, \{/);
  assert.match(source, /useSessionPendingInteraction,/);
});

test("HUD-03 reserves only the conversation body so rc.1 width handles and turn navigation remain usable", async () => {
  const source = await readFile(join(root, "lib/client.js"), "utf8");
  assert.match(source, /const TURN_NAVIGATION_RIGHT_GAP = 12;/);
  assert.match(source, /const TURN_NAVIGATION_MIN_COLUMN_WIDTH = 720;/);
  // 新建会话页没有 conversation.session 宿主，改由滚动容器反查会话根
  assert.match(source, /const conversationRoot = resolveConversationRoot\(\);/);
  assert.match(source, /const sessionRoot = sessionHost\?\.closest\?\.\("\[data-phase\]"\) \?\? null;/);
  assert.match(source, /return document\.querySelector\("\[data-conversation-scroll\]"\)\?\.closest\?\.\("\[data-phase\]"\) \?\? null;/);
  // v0.16.1：正文容器改由 [data-conversation-content] 反查（DSH 0.2.2-rc.2
  // 在滚动容器与正文容器之间插入了包装层，parentElement 会命中包装层）。
  assert.match(source, /(?:const|let) conversationBody = resolveConversationBody\(scrollEl\);/);
  assert.match(source, /function resolveConversationBody\(scrollEl\) \{/);
  // A 方案（v0.24.0）：让位只写宿主预留变量，正文/输入框由 ConversationRoot 自行 pad；
  // 不再改写内容宽度、列宽、滚动容器或轮次导航样式。
  assert.match(source, /body\.style\.setProperty\("--dsh-chat-end-reserve", reserveValue\);/);
  assert.doesNotMatch(source, /--dsh-chat-content-width", HUD_CONTENT_WIDTH/);
  assert.doesNotMatch(source, /conversationBody\.style\.setProperty\("--dsh-awesome-hud-column-width"/);
  assert.doesNotMatch(source, /slot\.style\.setProperty\("display", "block"\)/);
  assert.doesNotMatch(source, /nav\.style\.setProperty\("right"/);
  assert.doesNotMatch(source, /conversationRoot\.style\.setProperty\("margin-right"/);
});
