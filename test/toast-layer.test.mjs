// dsh-awesome-hud — v0.29.0：右下角 toast 固定在最上层，并脱离 HUD 根容器的层叠上下文。
import assert from "node:assert/strict";
import test from "node:test";
import { clientSource } from "./helpers/client-harness.mjs";

test("右下角 toast 使用最高 z-index 并 portal 到 document.body", () => {
  assert.match(clientSource, /\.hud-toasts\{position:fixed;bottom:12px;right:12px;z-index:2147483647;/, "toast 容器使用最高可用 z-index");
  const zIndexes = [...clientSource.matchAll(/z-index:(\d+)/g)].map((match) => Number(match[1]));
  assert.ok(zIndexes.length > 0);
  assert.equal(Math.max(...zIndexes), 2147483647, "toast 层级高于所有浮窗、菜单、弹窗与图片预览层");
  const start = clientSource.indexOf("function ToastLayer() {");
  assert.ok(start >= 0, "ToastLayer 存在");
  const end = clientSource.indexOf("// —— HUD 面板错误边界", start);
  assert.ok(end > start);
  const layerSource = clientSource.slice(start, end);
  assert.match(layerSource, /react_dom\.createPortal\(react\.createElement\("div", \{ className: "hud-toasts", "aria-live": "polite" \}/, "toast 通过 portal 渲染");
  assert.match(layerSource, /document\.body\);/, "toast 挂载到 document.body 顶层");
});
