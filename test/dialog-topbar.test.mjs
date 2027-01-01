// dsh-awesome-hud — 提交、MCP 与插件弹窗顶部栏沿用 git graph 样式回归。
import assert from "node:assert/strict";
import test from "node:test";
import { hudClient } from "./helpers/client-harness.mjs";

/** 取指定选择器开头的规则体（源码里样式保留换行）。 */
function ruleBody(css, selector) {
  const start = css.indexOf(selector + "{");
  assert.ok(start >= 0, "样式缺少 " + selector);
  return css.slice(start + selector.length + 1, css.indexOf("}", start));
}

test("提交、MCP 与插件弹窗顶部栏沿用 git graph 的高度、底色、分割线与关闭按钮", () => {
  const css = hudClient().styles.join("");
  const headSelector = [
    "[data-hud-dialog=commit]>.hud-modal-head",
    "[data-hud-dialog=mcp]>.hud-modal-head",
    "[data-hud-dialog=plugins]>.hud-modal-head",
  ].join(",\n");
  const head = ruleBody(css, headSelector);
  assert.match(head, /height:40px/);
  assert.match(head, /padding:0 14px/);
  assert.match(head, /align-items:center/);
  assert.match(head, /background:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 3%,var\(--hud-surface-bg\)\)/);
  assert.match(head, /border-bottom:1px solid color-mix\(in srgb,var\(--dsw-alias-label-primary\) 9%,transparent\)/);

  const closeSelector = [
    "[data-hud-dialog=commit]>.hud-modal-head .hud-modal-close",
    "[data-hud-dialog=mcp]>.hud-modal-head .hud-modal-close",
    "[data-hud-dialog=plugins]>.hud-modal-head .hud-modal-close",
  ].join(",\n");
  const close = ruleBody(css, closeSelector);
  assert.match(close, /align-self:center/);
  assert.match(close, /border-radius:7px/);
  assert.match(close, /border-color:transparent/);
  assert.match(close, /background:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 6%,transparent\)/);
  const closeHover = ruleBody(css, closeSelector.split(",\n").map((part) => part + ":hover:not(:disabled)").join(",\n"));
  assert.match(closeHover, /background:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 11%,transparent\)/);

  assert.match(css, /\[data-hud-dialog=graph\]>\.hud-modal-head>\.hud-icon,\n  \[data-hud-dialog=commit\]>\.hud-modal-head>\.hud-icon,\n  \[data-hud-dialog=mcp\]>\.hud-modal-head>\.hud-icon,\n  \[data-hud-dialog=plugins\]>\.hud-modal-head>\.hud-icon\{padding:3px\}/, "窄屏图标内边距与 graph 一致");
  assert.match(css, /\[data-hud-dialog=graph\]>\.hud-git-graph-head\{[^}]*height:40px/, "原有 graph 顶部栏规则保持不变");
  assert.doesNotMatch(css, /\[data-hud-dialog=commit\] \.hud-modal-title\{font-size:14px;line-height:20px\}/, "commit 标题字号与 graph 的 15px 一致");
  assert.doesNotMatch(css, /\[data-hud-dialog=commit\] :is\(\.hud-modal-close,/, "commit 关闭按钮字号不再单独缩小");
});
