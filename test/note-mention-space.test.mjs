// dsh-awesome-hud — 本轮：便笺 `/`、`@` 插入后的补空格规则
// 规则（用户确认）：只要插入位置后面不是空格就补一个空格——包括后面紧跟换行与插入点在行尾。
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { extractArrowHandler, extractFunction } from "./helpers/client-harness.mjs";

const source = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");

/** 把补空格的两个纯函数放进沙箱（与客户端同一份源码）。 */
function loadSpaceHelpers() {
  const context = vm.createContext({});
  vm.runInContext(
    `${extractFunction("noteInsertToken")}\n${extractFunction("noteSpaceAfterInsert")}\nthis.noteInsertToken = noteInsertToken; this.noteSpaceAfterInsert = noteSpaceAfterInsert;`,
    context,
  );
  return context;
}

/** 模拟一次「选中候选 → 替换 token → 补空格」的完整结算（与 pickTriggerItem 的 settle 分支同序）。 */
function settle(helpers, value, token, mention) {
  const inserted = helpers.noteInsertToken(value, token, mention);
  return helpers.noteSpaceAfterInsert(inserted.text, inserted.caret);
}

test("便笺补空格：插入点后面紧跟文字时补一个空格", () => {
  const helpers = loadSpaceHelpers();
  // 光标停在「3： @」之后，后面还有正文。
  const result = settle(helpers, "3： @点击按钮", { start: 3, end: 4 }, "@auto-plan-mode/");
  assert.equal(result.text, "3： @auto-plan-mode/ 点击按钮");
  assert.equal(result.caret, "3： @auto-plan-mode/".length + 1, "光标落在补上的空格之后");
});

test("便笺补空格：插入点后面是换行时同样补一个空格", () => {
  const helpers = loadSpaceHelpers();
  // token 覆盖「@命令」三个字符，后面紧跟换行。
  const result = settle(helpers, "@命令\n下一行", { start: 0, end: 3 }, "/ab-test-analysis");
  assert.equal(result.text, "/ab-test-analysis \n下一行", "换行前也补一个空格（本轮确认的规则）");
  assert.equal(result.caret, "/ab-test-analysis ".length);
});

test("便笺补空格：插入点在行尾时同样补一个空格", () => {
  const helpers = loadSpaceHelpers();
  const result = settle(helpers, "前缀 @ab", { start: 3, end: 6 }, "@readme.md");
  assert.equal(result.text, "前缀 @readme.md ");
  assert.equal(result.caret, "前缀 @readme.md ".length);
});

test("便笺补空格：后面已经是空格时不重复补", () => {
  const helpers = loadSpaceHelpers();
  const result = settle(helpers, "@ 后文", { start: 0, end: 1 }, "@readme.md");
  assert.equal(result.text, "@readme.md 后文", "已有空格时保持原样");
  assert.equal(result.caret, "@readme.md".length);
});

test("便笺补空格：对话会话、带引号的路径与技能名一视同仁", () => {
  const helpers = loadSpaceHelpers();
  for (const [mention, expected] of [
    ['@"my file.txt"', '@"my file.txt" '],
    ['@"my dir/', '@"my dir/ '],
    ["@会话标题", "@会话标题 "],
    ["/ab-test-analysis", "/ab-test-analysis "],
  ]) {
    const result = settle(helpers, "前文 @ 后文", { start: 3, end: 4 }, mention);
    assert.equal(result.text, `前文 ${expected}后文`);
  }
});

test("便笺补空格：pickTriggerItem 改走新规则，不再按空白整体判否", () => {
  // 旧规则会把「后面是换行」当作已有分隔；本轮改成只看「后面是不是空格」。
  assert.equal(source.includes("const needsSpace = !/^\\s/.test(tail);"), false, "旧的空白判定已移除");
  assert.match(source, /const settled = noteSpaceAfterInsert\(inserted\.text, inserted\.caret\);/, "settle 分支调用新规则");
  assert.match(source, /updateNote\(menu\.noteId, .*text: settled\.text.*\);\s*\n\s*closeTriggerMenu\(\);\s*\n\s*restoreNoteCaret\(settled\.caret\);/, "写入补好空格的文本并按新光标恢复");
});

test("便笺补空格：Tab 下钻目录后收起菜单也会结算（文本未被继续编辑时）", () => {
  assert.match(source, /drillPendingRef\.current = \{ noteId: menu\.noteId, caret: inserted\.caret, before: inserted\.text \};/, "下钻时记住插入位置与当时的全文");
  assert.match(source, /const settleDrillPending = \(\) => \{[\s\S]*?if \(note\.text !== pending\.before\) return;[\s\S]*?noteSpaceAfterInsert\(note\.text, pending\.caret\)/, "收起菜单时按旧位置补空格，且文本变过就放弃");
  assert.match(source, /const closeTriggerMenu = \(\) => \{\s*\n\s*settleDrillPending\(\);/, "closeTriggerMenu 先结算下钻残留");
});

/**
 * v0.25.2 修复回归：加载真实的 pickTriggerItem / settleDrillPending。
 * docRef 只在 flush（对应 React 重新渲染）后前移，模拟同一批 setState 里
 * 选中更新后紧接着关闭菜单会读到的旧文本。
 */
function loadPickFlow() {
  const docRef = { current: { notes: [{ id: "n1", title: "便笺1", text: "@docs/handoff/", updatedAt: 1 }] } };
  const drillPendingRef = { current: { noteId: "n1", caret: "@docs/handoff/".length, before: "@docs/handoff/" } };
  const queued = [];
  const carets = [];
  const context = vm.createContext({
    docRef,
    drillPendingRef,
    triggerMenu: {
      noteId: "n1",
      token: { start: 0, end: "@docs/handoff/".length, query: "docs/handoff/", quoted: false },
      items: [],
      active: 0,
    },
    updateNote(noteId, patch) {
      const base = docRef.current;
      queued.push({
        ...base,
        notes: base.notes.map((note) => (note.id === noteId ? { ...note, ...patch, updatedAt: 2 } : note)),
      });
    },
    restoreNoteCaret(caret) { carets.push(caret); },
    closeTriggerMenu() {},
    triggerSeqRef: { current: 0 },
    triggerTimerRef: { current: null },
    triggerAbortRef: { current: null },
    setTriggerMenu() {},
    setTimeout: () => 0,
    clearTimeout() {},
    NOTE_TRIGGER_DEBOUNCE_MS: 120,
  });
  vm.runInContext([
    extractFunction("noteInsertToken"),
    extractFunction("noteSpaceAfterInsert"),
    extractFunction("moveNoteMentionKinds"),
    `${extractArrowHandler("settleDrillPending")};`,
    `${extractArrowHandler("pickTriggerItem")};`,
    "this.pickTriggerItem = pickTriggerItem; this.settleDrillPending = settleDrillPending;",
  ].join("\n"), context);
  context.closeTriggerMenu = () => {
    context.settleDrillPending();
    context.triggerMenu = null;
  };
  return {
    context, docRef, drillPendingRef, carets,
    flush() { for (const next of queued.splice(0)) docRef.current = next; },
  };
}

test("v0.25.2 修复：下钻文件夹后选中文件，只插入文件路径而不是文件夹", () => {
  const flow = loadPickFlow();
  flow.context.pickTriggerItem({ mention: "@docs/handoff/guide.md", fileKind: "file" }, "settle");
  assert.equal(flow.drillPendingRef.current, null, "选中候选后先清掉下钻残留");
  flow.flush();
  assert.equal(flow.docRef.current.notes[0].text, "@docs/handoff/guide.md ", "旧文件夹文本不能覆盖刚选中的文件路径");
  assert.deepEqual(JSON.parse(JSON.stringify(flow.docRef.current.notes[0].mentionKinds)), [{ start: 0, token: "@docs/handoff/guide.md", kind: "file" }]);
  assert.deepEqual(flow.carets, ["@docs/handoff/guide.md ".length], "光标落在补好空格后的文件引用末尾");
});

test("v0.25.2 修复：下钻后直接关闭菜单仍沿用文件夹补空格规则", () => {
  const flow = loadPickFlow();
  flow.context.closeTriggerMenu();
  flow.flush();
  assert.equal(flow.docRef.current.notes[0].text, "@docs/handoff/ ", "Esc / 失焦时未完成的文件夹引用仍补一个空格");
  assert.equal(flow.drillPendingRef.current, null);
});
