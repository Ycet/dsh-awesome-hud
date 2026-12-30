// dsh-awesome-hud — v0.25.3：便笺图片引用范围、动态改号与镜像着色纯函数。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { extractFunction } from "./helpers/client-harness.mjs";

function loadHelpers() {
  const context = vm.createContext({ Set, Array, Number, Math, String, Object, JSON });
  vm.runInContext([
    extractFunction("noteImageRefLabel"),
    extractFunction("normalizeNoteImageRefs"),
    extractFunction("noteReplaceImageRefRange"),
    extractFunction("noteTextEdit"),
    extractFunction("reconcileNoteImageRefs"),
    extractFunction("renumberNoteImageRefs"),
    extractFunction("noteTokenSegments"),
    extractFunction("noteMirrorSegments"),
    "this.api = { noteImageRefLabel, normalizeNoteImageRefs, noteReplaceImageRefRange, reconcileNoteImageRefs, renumberNoteImageRefs, noteTokenSegments, noteMirrorSegments };",
  ].join("\n"), context);
  return context.api;
}
const plain = (value) => JSON.parse(JSON.stringify(value));

test("引用范围归一化：保留有效项，丢弃坏类型、越界、非图N 与重叠项", () => {
  const { normalizeNoteImageRefs } = loadHelpers();
  const text = "甲乙图1丙图12";
  assert.deepEqual(plain(normalizeNoteImageRefs([
    { imageId: "b", start: 5, length: 3 },
    { imageId: "a", start: 2, length: 2 },
    { imageId: "bad", start: 2, length: 2 }, // 重叠
    { imageId: "", start: 2, length: 2 },
    { imageId: "x", start: 0, length: 2 }, // 不是 图N
    { imageId: "y", start: 99, length: 2 }, // 越界
    { imageId: "z", start: "4", length: 0 },
    null,
  ], text)), [
    { imageId: "a", start: 2, length: 2 },
    { imageId: "b", start: 5, length: 3 },
  ]);
  assert.deepEqual(plain(normalizeNoteImageRefs("not-array", text)), []);
});

test("在光标处插入引用：支持开头、中间、末尾与选区替换，并平移/裁剪旧引用", () => {
  const { noteReplaceImageRefRange } = loadHelpers();
  const base = noteReplaceImageRefRange("AB", [], 1, 1, "图1", "a");
  assert.equal(base.text, "A图1B");
  assert.equal(base.caret, 3);
  assert.deepEqual(plain(base.refs), [{ imageId: "a", start: 1, length: 2 }]);

  const atEnd = noteReplaceImageRefRange("A图1", base.refs, 4, 4, "图2", "b");
  assert.equal(atEnd.text, "A图1图2");
  assert.deepEqual(plain(atEnd.refs), [
    { imageId: "a", start: 1, length: 2 },
    { imageId: "b", start: 3, length: 2 },
  ]);

  const beforeRef = noteReplaceImageRefRange("前图1", base.refs.map((ref) => ({ ...ref, start: 1 })), 0, 0, "图2", "b");
  assert.equal(beforeRef.text, "图2前图1");
  assert.deepEqual(plain(beforeRef.refs), [
    { imageId: "b", start: 0, length: 2 },
    { imageId: "a", start: 3, length: 2 },
  ]);

  const replaced = noteReplaceImageRefRange("前图1后", [{ imageId: "a", start: 1, length: 2 }], 1, 3, "图2", "b");
  assert.equal(replaced.text, "前图2后");
  assert.deepEqual(plain(replaced.refs), [{ imageId: "b", start: 1, length: 2 }], "旧引用被替换时移除，新引用接管该范围");
});

test("普通编辑同步范围：改动在前后会平移，碰坏引用则退为普通文字；手输图1按图片是否存在着色", () => {
  const { reconcileNoteImageRefs, noteMirrorSegments } = loadHelpers();
  const text = "前图1后";
  const refs = [{ imageId: "a", start: 1, length: 2 }];
  const typedBefore = reconcileNoteImageRefs(text, refs, "新增前图1后");
  assert.deepEqual(plain(typedBefore), [{ imageId: "a", start: 3, length: 2 }]);
  const typedAfter = reconcileNoteImageRefs(text, refs, "前图1后新增");
  assert.deepEqual(plain(typedAfter), [{ imageId: "a", start: 1, length: 2 }]);
  assert.deepEqual(plain(reconcileNoteImageRefs(text, refs, "前图X后")), [], "改坏图1文字即去掉关联");
  assert.deepEqual(plain(reconcileNoteImageRefs(text, refs, "前图1X后")), [{ imageId: "a", start: 1, length: 2 }]);
  assert.deepEqual(plain(reconcileNoteImageRefs(text, refs, "前图1后")), [{ imageId: "a", start: 1, length: 2 }]);
  assert.deepEqual(plain(reconcileNoteImageRefs("图1", [], "图1")), []);
  const mirror = noteMirrorSegments("普通图1 @docs/a.md /skill", [], ["a"]);
  assert.deepEqual(plain(mirror.filter(part => part.ref).map(part => part.text)), ["图1"]);
  assert.ok(!noteMirrorSegments("图1", [], []).some(part => part.ref));
  assert.ok(mirror.some((part) => part.token === true && part.text === "@docs/a.md"));
  const colored = noteMirrorSegments("前图1 @docs/a.md 后", refs, ["a"]);
  assert.equal(colored.map((part) => part.text).join(""), "前图1 @docs/a.md 后", "镜像文字必须与 textarea 值逐字一致");
  assert.deepEqual(plain(colored.filter((part) => part.ref).map((part) => part.text)), ["图1"]);
});

test("图片重排：按新顺序改号并保持图片 id；两位数变化时正确调整后续范围与光标", () => {
  const { renumberNoteImageRefs } = loadHelpers();
  // 10 张图时的引用：第 10 张由 图10 改为第 1 个 图1，原第 1 张变第 2 个 图2。
  const ids = Array.from({ length: 9 }, (_, index) => `i${index + 1}`);
  ids.push("i10");
  const text = "A图10B图1C";
  const refs = [
    { imageId: "i10", start: 1, length: 3 },
    { imageId: "i1", start: 5, length: 2 },
  ];
  const reordered = renumberNoteImageRefs(text, refs, ["i10", ...ids.slice(0, 9)], 7);
  assert.equal(reordered.text, "A图1B图2C", "长度缩短后后续范围与光标同步前移");
  assert.deepEqual(plain(reordered.refs), [
    { imageId: "i10", start: 1, length: 2 },
    { imageId: "i1", start: 4, length: 2 },
  ]);
  assert.equal(reordered.caret, 6);
  const enlarged = renumberNoteImageRefs("A图1B图2C", reordered.refs, ["i2", "i1", "i10", ...ids.slice(2, 9)], 7);
  assert.equal(enlarged.text, "A图3B图2C", "原第 10 张回到第 3 位变 图3，原第 1 张仍在第 2 位图2");
  assert.equal(enlarged.caret, 7);
});

test("删除图片：保留被删引用的编号，其他引用按新顺序改号", () => {
  const { renumberNoteImageRefs, noteMirrorSegments, reconcileNoteImageRefs } = loadHelpers();
  const text = "甲图1乙图2丙";
  const refs = [
    { imageId: "a", start: 1, length: 2 },
    { imageId: "b", start: 4, length: 2 },
  ];
  const result = renumberNoteImageRefs(text, refs, ["b", "c"]);
  assert.equal(result.text, "甲图1乙图1丙");
  assert.deepEqual(plain(result.refs), [{ ...refs[0], deleted: true }, refs[1]]);
  const segments = noteMirrorSegments(result.text, result.refs, ["b", "c"]);
  assert.equal(segments.filter((part) => part.ref).map((part) => part.deleted).join(","), "true,false");
  assert.equal(segments.map((part) => part.text).join(""), result.text);
  const noIds = renumberNoteImageRefs(text, refs, []);
  assert.equal(noIds.text, text);
  assert.deepEqual(plain(noIds.refs), refs.map((ref) => ({ ...ref, deleted: true })));

  // 输入和粘贴后仍跟踪原引用位置。正常图片在异步加载期间不显示为已删除。
  const edited = `@a${result.text}`;
  const moved = reconcileNoteImageRefs(result.text, result.refs, edited);
  const adjacent = noteMirrorSegments(edited, moved, []);
  assert.equal(adjacent.map((part) => part.text).join(""), edited);
  assert.deepEqual(plain(adjacent.filter((part) => part.ref)), [{ text: "图1", ref: true, start: 3, deleted: true }]);
});

test("手输图号按完整数字串识别，不截断多位编号，不覆盖已删除引用", () => {
  const { normalizeNoteImageRefs: bind, renumberNoteImageRefs: move } = loadHelpers();
  const ids = Array.from({ length: 10 }, (_, i) => String(i + 1));
  const first = bind([], "图1", ids);
  assert.equal(bind(first, "图10", ids.slice(0, 3)).length, 0);
  assert.equal(bind(first, "图10", ids)[0].imageId, "10");
  const text = "图0图01图10图1图1图11";
  const refs = bind([], text, ids);
  assert.deepEqual(plain(refs.map(ref => ref.imageId)), ["10", "1", "1"]);
  const next = move(text, refs, ids.slice(1));
  assert.equal(next.text, "图0图01图9图1图1图11");
  assert.deepEqual(plain(bind(next.refs, next.text, ids.slice(1))), plain(next.refs));
});

test("中英文图片引用混排时保留大小写，跨两位数改号后引用和光标位置同步", () => {
  const { normalizeNoteImageRefs: bind, renumberNoteImageRefs: move, noteMirrorSegments } = loadHelpers();
  const ids = Array.from({ length: 10 }, (_, i) => String(i + 1));
  const adjacent = noteMirrorSegments("@aimage 1", [{ imageId: "1", start: 2, length: 7 }], ids);
  assert.deepEqual(plain(adjacent.map(part => part.text)), ["@a", "image 1"]);
  const text = "Image 10, image 1 和图2";
  const refs = bind([], text, ids);
  assert.deepEqual(plain(refs.map(ref => ref.imageId)), ["10", "1", "2"]);
  const next = move(text, refs, ["10", ...ids.slice(0, 9)], text.length);
  assert.equal(next.text, "Image 1, image 2 和图3");
  assert.equal(next.caret, next.text.length);
  assert.deepEqual(plain(bind(next.refs, next.text, ids.slice().reverse())), plain(next.refs));
  const parts = noteMirrorSegments(next.text, next.refs, ids);
  assert.equal(parts.map(part => part.text).join(""), next.text);
  assert.deepEqual(plain(parts.filter(part => part.ref).map(part => part.text)), ["Image 1", "image 2", "图3"]);
});

test("英文图片引用只匹配实际存在的完整编号，不误认单词后缀和无效编号", () => {
  const { normalizeNoteImageRefs: bind } = loadHelpers();
  const ids = ["a", "b"];
  const first = bind([], "image 1", ids);
  assert.equal(first[0].imageId, "a");
  assert.equal(bind(first, "image 10", ids).length, 0);
  const text = "preimage 1 @image 1 /image 1 image 0 Image 02 image 3 image1 Image 2";
  assert.deepEqual(plain(bind([], text, ids)), [{ imageId: "b", start: text.lastIndexOf("Image"), length: 7 }]);
});
