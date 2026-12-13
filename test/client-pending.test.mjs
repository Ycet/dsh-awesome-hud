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
  assert.match(source, /function HudPanel\(\{ useSessionPendingInteraction = useNoPendingInteraction, layoutHold = false \}\)/);
  assert.match(source, /const pending = useSessionPendingInteraction\(\(snapshot\) =>/);
  assert.match(source, /current === undefined \? undefined : snapshot\?\.get\?\.\(current\)/);
  assert.match(source, /pendingInteraction: pending\?\.kind/);
  assert.doesNotMatch(source, /pendingInteraction: summary\?\.pendingInteraction/);
  assert.match(source, /function HudPanelRoot\(\{ useSessionPendingInteraction, usePanelInfo \}\)/);
  assert.match(source, /react\.createElement\(HudPanel, \{/);
  assert.match(source, /useSessionPendingInteraction,/);
});

test("HUD-03 reserves only the conversation body so rc.1 width handles and turn navigation remain usable", async () => {
  const source = await readFile(join(root, "lib/client.js"), "utf8");
  assert.match(source, /const TURN_NAVIGATION_RIGHT_GAP = 12;/);
  assert.match(source, /const TURN_NAVIGATION_MIN_COLUMN_WIDTH = 720;/);
  // 新建会话页没有 conversation.session 宿主，改由滚动容器反查会话根
  assert.match(source, /const sessionRoot = sessionHost\?\.closest\("\[data-phase\]"\) \?\? null;/);
  assert.match(source, /const conversationRoot = sessionRoot \?\? scrollEl\?\.closest\("\[data-phase\]"\) \?\? null;/);
  // v0.16.1：正文容器改由 [data-conversation-content] 反查（DSH 0.2.2-rc.2
  // 在滚动容器与正文容器之间插入了包装层，parentElement 会命中包装层）。
  assert.match(source, /const conversationBody = resolveConversationBody\(scrollEl\);/);
  assert.match(source, /function resolveConversationBody\(scrollEl\) \{/);
  // v0.18.2：让位方向由面板侧位决定（右侧仍写 margin-right，左侧写 margin-left）。
  assert.match(source, /conversationBody\.style\.setProperty\(pushSide === "left" \? "margin-left" : "margin-right", `\$\{PANEL_WIDTH\}px`\);/);
  assert.match(source, /conversationBody\.style\.setProperty\("--dsh-awesome-hud-column-width", `\$\{Math\.round\(columnWidth\)\}px`\);/);
  assert.match(source, /conversationBody\.style\.setProperty\("--dsh-chat-content-width", HUD_CONTENT_WIDTH\);/);
  assert.match(source, /conversationBody\.style\.setProperty\("--dsh-composer-card-max-width", "calc\(var\(--dsh-chat-content-width\) \+ 32px\)"\);/);
  assert.match(source, /nav\[aria-label="轮次导航"\], nav\[aria-label="Turn navigation"\]/);
  assert.match(source, /slot\.style\.setProperty\("display", "block"\);/);
  assert.match(source, /nav\.style\.setProperty\("right", `\$\{TURN_NAVIGATION_RIGHT_GAP\}px`\);/);
  assert.doesNotMatch(source, /conversationRoot\.style\.setProperty\("margin-right"/);
  assert.doesNotMatch(source, /pushBody\.style\.marginRight/);
  assert.doesNotMatch(source, /sessionHost\?\.parentElement/);
});
