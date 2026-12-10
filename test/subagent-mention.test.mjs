// dsh-awesome-hud — v0.23.3：子代理行悬停「@」把子会话作为官方引用插入当前输入框。
//
// 关注的契约：
//  1) 写入的 token 与宿主 dsh-session-reference 完全同构：
//     `@[label](dsh-session:<base64url(JSON.stringify(sessionId))>)`；
//  2) 走官方 insertReference（不是纯文本 setDraft），以 draft 末尾为锚点并带 draftRev；
//  3) 目标会话缺失、输入框忙、宿主不支持 insertReference、写入被拒、抛错都给明确 reason。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { extractFunction } from "./helpers/client-harness.mjs";

// vm 里创建的对象与宿主 realm 原型不同，比较前统一转成普通对象。
const plain = (value) => JSON.parse(JSON.stringify(value));

const sessionId = "sess-abc-123";
const expectedPayload = Buffer.from(JSON.stringify(sessionId), "utf8").toString("base64url");
const expectedRef = `@[交接文档](dsh-session:${expectedPayload})`;

function harness(overrides = {}) {
  const calls = [];
  // resolveComposerTarget 的真实返回：{ sessionId, input, snapshot }。
  const target = {
    sessionId: "parent-1",
    snapshot: { draft: overrides.draft ?? "", draftRev: 7, phase: overrides.phase ?? "plain" },
    input: {},
  };
  if (overrides.hasInsertReference !== false) {
    target.input.insertReference = async (insert, span) => {
      calls.push({ insert, span });
      if (overrides.throwOnInsert === true) throw new Error("boom");
      return overrides.insertResult ?? true;
    };
  }
  const context = vm.createContext({
    console,
    resolveComposerTarget: async () => (overrides.noTarget === true ? null : target),
    composerBusyPhase: (phase) => phase === "adjudicating" || phase === "submitting" || phase === "sending",
  });
  if (overrides.withBuffer === true) context.Buffer = Buffer;
  else {
    context.TextEncoder = TextEncoder;
    context.btoa = (binary) => Buffer.from(binary, "binary").toString("base64");
  }
  vm.runInContext([
    extractFunction("formatSessionReferenceMention"),
    extractFunction("mentionSubagentInComposer").replace(/^function /u, "async function "),
  ].join("\n"), context);
  return { calls, context };
}

test("会话引用 token 与宿主 dsh-session-reference/uri.ts 一致", () => {
  const { context } = harness();
  assert.equal(context.formatSessionReferenceMention(sessionId, "交接文档"), expectedRef);
  // label 里的 markdown 元字符要转义，避免把 token 结构提前闭合。
  assert.equal(
    context.formatSessionReferenceMention(sessionId, "a[b]c\\d"),
    `@[a\\[b\\]c\\\\d](dsh-session:${expectedPayload})`,
  );
});

test("无 Buffer 的浏览器环境同样生成 base64url token", () => {
  const { context } = harness({ withBuffer: false });
  assert.equal(context.formatSessionReferenceMention(sessionId, "交接文档"), expectedRef);
});

test("@ 子代理：以输入框末尾为锚点插入官方 reference token", async () => {
  const { calls, context } = harness({ draft: "已有草稿" });
  const result = await context.mentionSubagentInComposer("parent-1", { id: sessionId }, "交接文档");
  assert.deepEqual(plain(result), { ok: true });
  assert.equal(calls.length, 1);
  assert.deepEqual(plain(calls[0].insert), {
    source: "reference",
    ref: expectedRef,
    label: "交接文档",
    appearance: "session",
    clipboardText: expectedRef,
  });
  assert.deepEqual(plain(calls[0].span), { start: 4, end: 4, draftRev: 7 }, "插到草稿末尾并带 draftRev");
});

test("@ 子代理：目标缺失/忙态/宿主不支持/被拒/异常都返回明确 reason", async () => {
  assert.deepEqual(plain(await harness({ noTarget: true }).context.mentionSubagentInComposer("parent-1", { id: sessionId }, "x")), { ok: false, reason: "no-target" });
  assert.deepEqual(plain(await harness({ phase: "submitting" }).context.mentionSubagentInComposer("parent-1", { id: sessionId }, "x")), { ok: false, reason: "busy" });
  assert.deepEqual(plain(await harness({ hasInsertReference: false }).context.mentionSubagentInComposer("parent-1", { id: sessionId }, "x")), { ok: false, reason: "unsupported" });
  assert.deepEqual(plain(await harness({ insertResult: false }).context.mentionSubagentInComposer("parent-1", { id: sessionId }, "x")), { ok: false, reason: "failed" });
  assert.deepEqual(plain(await harness({ throwOnInsert: true }).context.mentionSubagentInComposer("parent-1", { id: sessionId }, "x")), { ok: false, reason: "failed" });
});
