// dsh-awesome-hud — v0.22.0：便笺条「@」把便笺追加引用到输入框（appendNoteQuoteToComposer）。
//
// 关注的契约：
//  1) 引用正文 = 便笺全文；有图片时在正文后空一行追加「附图N：原文件名」清单，
//     让模型能把正文里的「图一/图二」和实际附件对上；
//  2) chip 只显示「便笺：标题」（summary.label），summary.body 必须为空，
//     避免正文在输入框里重复展示；
//  3) 图片走草稿附件（createDrafts → addAttachments），不清空输入框里已有的内容；
//  4) 忙态、老版本 DSH（无 insertQuote）、insertQuote 返回 false、便笺为空、图片被拒
//     都要给出明确 reason，由界面翻译成提示。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { extractFunction } from "./helpers/client-harness.mjs";

const LABELS = {
  chipLabel: (title) => `便笺：${title}`,
  imageDetail: (count) => `${count} 张图`,
  imageLine: (index, name) => `附图${index}：${name}`,
};

const image = (name, type = "image/png") => ({ id: `img-${name}`, name, type, blob: {} });

/**
 * 把两个被测算函数注入 vm：目标会话、忙态判定与 File 全部用桩替换，
 * 只保留真实实现里的分支与文案逻辑。
 */
function harness(overrides = {}) {
  const calls = { quote: [], attach: [], drafts: [], released: [], focus: 0 };
  const target = {
    sessionId: "s1",
    sessions: { binding: () => ({ session: { getSnapshot: () => ({ subagent: null }) } }) },
    conversation: {
      createDrafts: (sessionId, files) => {
        calls.drafts.push(files);
        if (overrides.createDraftsThrows === true) throw new Error("rejected");
        return files.map((file, index) => ({ id: `draft-${index + 1}`, name: file.name }));
      },
      releaseDraftAttachments: (drafts) => { calls.released.push(drafts); },
    },
    input: {
      state: { getSnapshot: () => ({ draft: "", attachmentIds: used, draftRev: 0, phase: overrides.phase ?? "plain", occurrences: [], queue: [] }) },
      addAttachments: (ids) => {
        calls.attach.push(ids);
        return overrides.addAttachmentsResult ?? true;
      },
      focus: () => { calls.focus += 1; },
    },
  };
  const used = Array.isArray(overrides.attachmentIds) ? overrides.attachmentIds : [];
  if (overrides.hasInsertQuote !== false) {
    target.input.insertQuote = (text, summary) => {
      calls.quote.push({ text, summary });
      return overrides.insertQuoteResult ?? true;
    };
  }
  const context = vm.createContext({
    console,
    globalThis: {
      File: class FakeFile {
        constructor(parts, name, options) {
          this.parts = parts;
          this.name = name;
          this.type = options?.type ?? "";
          this.blob = parts[0];
        }
      },
    },
    resolveComposerTarget: async () => (overrides.noTarget === true ? null : target),
    composerBusyPhase: (phase) => phase === "adjudicating" || phase === "submitting" || phase === "sending",
  });
  context.COMPOSER_IMAGE_LIMIT = 20;
  vm.runInContext([
    extractFunction("noteImageFile"),
    extractFunction("noteQuoteImageName"),
    extractFunction("appendDraftAttachments"),
    // extractFunction 从 `function` 关键字起截取，会丢掉声明前的 async，这里补回来。
    extractFunction("appendNoteQuoteToComposer").replace(/^function /u, "async function "),
  ].join("\n"), context);
  return { calls, context };
}

test("引用正文：全文 + 空行 + 附图清单，chip 只显示「便笺：标题」", async () => {
  const { calls, context } = harness();
  const result = await context.appendNoteQuoteToComposer(
    "s1",
    { id: "n1", title: "便笺1", text: "第一行\n第二行" },
    [image("a.png"), image("b.jpg", "image/jpeg")],
    LABELS,
  );
  assert.deepEqual({ ...result }, { ok: true, images: 2 });
  assert.equal(calls.quote.length, 1);
  // v0.22.0：标题置于引用块开头；附件与附图清单统一按「便笺标题-图N.扩展名」命名。
  assert.equal(calls.quote[0].text, "**便笺1**\n\n第一行\n第二行\n\n附图1：便笺1-图1.png\n附图2：便笺1-图2.jpg");
  assert.deepEqual(calls.drafts[0].map((file) => file.name), ["便笺1-图1.png", "便笺1-图2.jpg"]);
  assert.deepEqual({ ...calls.quote[0].summary }, {
    label: "便笺：便笺1",
    title: "便笺：便笺1",
    body: "",
    detail: "2 张图",
  });
  assert.deepEqual(calls.attach, [["draft-1", "draft-2"]]);
  assert.equal(calls.focus, 1);
});

test("无图片：只插入文字引用，不调用 createDrafts", async () => {
  const { calls, context } = harness();
  const result = await context.appendNoteQuoteToComposer("s1", { id: "n1", title: "便笺1", text: "只有文字" }, [], LABELS);
  assert.equal(result.ok, true);
  assert.equal(result.images, 0);
  assert.equal(calls.quote[0].text, "**便笺1**\n\n只有文字");
  assert.deepEqual({ ...calls.quote[0].summary }, { label: "便笺：便笺1", title: "便笺：便笺1", body: "" });
  assert.equal(calls.drafts.length, 0);
});

test("允许重复插入同一条便笺：每次点击都追加一个引用块", async () => {
  const { calls, context } = harness();
  const note = { id: "n1", title: "便笺1", text: "重复" };
  await context.appendNoteQuoteToComposer("s1", note, [], LABELS);
  await context.appendNoteQuoteToComposer("s1", note, [], LABELS);
  assert.equal(calls.quote.length, 2);
  assert.equal(calls.quote[0].text, "**便笺1**\n\n重复");
  assert.equal(calls.quote[1].text, "**便笺1**\n\n重复");
});

test("纯图便笺：用标题当引用正文，图片照常追加", async () => {
  const { calls, context } = harness();
  const result = await context.appendNoteQuoteToComposer("s1", { id: "n1", title: "图便笺", text: "   " }, [image("c.png")], LABELS);
  assert.deepEqual({ ...result }, { ok: true, images: 1 });
  assert.equal(calls.quote[0].text, "图便笺\n\n附图1：图便笺-图1.png");
  assert.equal(calls.quote[0].summary.detail, "1 张图");
});

test("提交中：返回 busy，不碰输入框", async () => {
  const { calls, context } = harness({ phase: "submitting" });
  const result = await context.appendNoteQuoteToComposer("s1", { id: "n1", title: "便笺1", text: "x" }, [], LABELS);
  assert.deepEqual({ ...result }, { ok: false, reason: "busy" });
  assert.equal(calls.quote.length, 0);
  assert.equal(calls.focus, 0);
});

test("目标会话不可用：返回 no-target", async () => {
  const { context } = harness({ noTarget: true });
  const result = await context.appendNoteQuoteToComposer("", { id: "n1", title: "便笺1", text: "x" }, [], LABELS);
  assert.deepEqual({ ...result }, { ok: false, reason: "no-target" });
});

test("老版本 DSH（没有 insertQuote）：返回 unsupported", async () => {
  const { calls, context } = harness({ hasInsertQuote: false });
  const result = await context.appendNoteQuoteToComposer("s1", { id: "n1", title: "便笺1", text: "x" }, [], LABELS);
  assert.deepEqual({ ...result }, { ok: false, reason: "unsupported" });
  assert.equal(calls.quote.length, 0);
});

test("insertQuote 返回 false：返回 insert-failed，且不追加图片", async () => {
  const { calls, context } = harness({ insertQuoteResult: false });
  const result = await context.appendNoteQuoteToComposer("s1", { id: "n1", title: "便笺1", text: "x" }, [image("a.png")], LABELS);
  assert.deepEqual({ ...result }, { ok: false, reason: "insert-failed" });
  assert.equal(calls.quote.length, 1);
  assert.equal(calls.drafts.length, 0);
});

test("便笺为空且无图片：返回 empty", async () => {
  const { context } = harness();
  const result = await context.appendNoteQuoteToComposer("s1", { id: "n1", title: "", text: "" }, [], LABELS);
  assert.deepEqual({ ...result }, { ok: false, reason: "empty" });
});

test("图片附件被拒：引用已插入，返回 ok + images-failed", async () => {
  const { calls, context } = harness({ createDraftsThrows: true });
  const result = await context.appendNoteQuoteToComposer("s1", { id: "n1", title: "便笺1", text: "x" }, [image("a.png")], LABELS);
  assert.deepEqual({ ...result }, { ok: true, reason: "images-failed", images: 0 });
  assert.equal(calls.quote.length, 1);
});

test("addAttachments 返回 false：同样按图片失败处理并释放草稿", async () => {
  const { calls, context } = harness({ addAttachmentsResult: false });
  const result = await context.appendNoteQuoteToComposer("s1", { id: "n1", title: "便笺1", text: "x" }, [image("a.png")], LABELS);
  assert.deepEqual({ ...result }, { ok: true, reason: "images-failed", images: 0 });
  assert.equal(calls.released.length, 1);
});

test("输入框图片达上限：只附上剩余额度内的图片，并回传 limited", async () => {
  // 已用 19 张，便笺带 2 张 → 只附 1 张，清单也只列这一张。
  const { calls, context } = harness({ attachmentIds: Array.from({ length: 19 }, (_, index) => `a${index}`) });
  const result = await context.appendNoteQuoteToComposer("s1", { id: "n1", title: "便笺1", text: "正文" }, [image("a.png"), image("b.png")], LABELS);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { ok: true, reason: "images-limited", images: 1, limited: { attached: 1, total: 2, used: 19, limit: 20 } });
  assert.equal(calls.quote[0].text, "**便笺1**\n\n正文\n\n附图1：便笺1-图1.png");
  assert.equal(calls.quote[0].summary.detail, "1 张图");
  assert.deepEqual(calls.drafts[0].map((file) => file.name), ["便笺1-图1.png"]);
});

test("输入框图片已满：引用照常插入，一张图也不附", async () => {
  const { calls, context } = harness({ attachmentIds: Array.from({ length: 20 }, (_, index) => `a${index}`) });
  const result = await context.appendNoteQuoteToComposer("s1", { id: "n1", title: "便笺1", text: "正文" }, [image("a.png")], LABELS);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { ok: true, reason: "images-limited", images: 0, limited: { attached: 0, total: 1, used: 20, limit: 20 } });
  assert.equal(calls.quote.length, 1);
  assert.equal(calls.drafts.length, 0);
  assert.equal(calls.quote[0].summary.detail, undefined);
});
