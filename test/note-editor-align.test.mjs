// dsh-awesome-hud — 便笺编辑器「输入指示条与内容高度错位」回归（v0.24.1 修订）：
//  1) 便笺 textarea 必须是块级：默认的 inline-block 会让父盒子被行内基线多撑约 5px，
//     镜像层（inset:0）与焦点框都比可见编辑区高一截，编辑弹窗与编辑视图里都表现为「指示条错位」。
//  2) 输入法组合期间由输入框自身显示文字：镜像层只渲染已提交文本，组合文字只存在于 textarea 内，
//     不切换就会出现「看不见的字 + 悬空下划线」。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { clientSource as source, extractFunction } from "./helpers/client-harness.mjs";

/** 取全部 CSS 文本（样式表以字符串形式内联在 bundle 里）。 */
const cssText = source;

test("便笺输入框改为块级，父盒子不再被行内基线撑高", () => {
  const rule = source.match(/\.hud-note-editorbox>\.hud-note-area\{([^}]*)\}/);
  assert.ok(rule !== null, "缺少便笺输入框的覆盖规则");
  assert.match(rule[1], /display:block/, "textarea 必须是块级，否则父盒子多出约 5px 基线间隙");
  // 镜像层仍是覆盖整个编辑盒的绝对层，两边才严格同框。
  assert.match(source, /\.hud-note-mirror\{position:absolute;inset:0;/);
});

test("组合输入期间正文交还给输入框，镜像层隐藏", () => {
  assert.match(source, /\.hud-note-editorbox\[data-composing=true\]>\.hud-note-mirror\{visibility:hidden\}/);
  assert.match(source, /\.hud-note-editorbox\[data-composing=true\]>\.hud-note-area\{color:var\(--dsw-alias-label-primary\)\}/);
});

test("组合输入事件接线：开始置标记，结束/失焦清除", () => {
  const startIndex = source.indexOf("setComposingMark(event.currentTarget, true)");
  assert.ok(startIndex > 0, "输入框必须在组合开始时置标记");
  const region = source.slice(startIndex, source.indexOf("onPaste,", startIndex));
  assert.match(source.slice(startIndex - 400, startIndex), /composingInputs\.add\(event\.currentTarget\)/, "保留原有的组合态记录");
  assert.match(region, /setComposingMark\(area, false\)/, "组合结束要交还镜像层");
  assert.match(region, /globalThis\.setTimeout\?\.\(/, "延后一帧，避免提交渲染前末字闪透明");
  assert.match(region, /onBlur:[\s\S]*?setComposingMark\(event\.currentTarget, false\)/, "失焦必须兜底清除标记");
});

test("setComposingMark 只动编辑盒的标记，缺属性方法时安全返回", () => {
  const fn = extractFunction("setComposingMark");
  const make = () => {
    const attrs = new Map();
    const box = {
      setAttribute: (name, value) => attrs.set(name, value),
      removeAttribute: (name) => attrs.delete(name),
    };
    return { attrs, box };
  };
  const context = vm.createContext({});
  vm.runInContext(`${fn}\nthis.setComposingMark = setComposingMark;`, context);

  const { attrs, box } = make();
  context.setComposingMark({ parentElement: box }, true);
  assert.equal(attrs.get("data-composing"), "true");
  context.setComposingMark({ parentElement: box }, false);
  assert.equal(attrs.has("data-composing"), false);

  // 边界：无父节点、无属性方法、参数为空都不得抛错。
  assert.doesNotThrow(() => context.setComposingMark(null, true));
  assert.doesNotThrow(() => context.setComposingMark({ parentElement: null }, true));
  assert.doesNotThrow(() => context.setComposingMark({ parentElement: {} }, true));
});
