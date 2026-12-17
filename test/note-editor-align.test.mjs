// dsh-awesome-hud — 便笺编辑器「输入指示条与内容高度错位」回归（v0.24.1 修订）：
//  1) 便笺 textarea 必须是块级：默认的 inline-block 会让父盒子被行内基线多撑约 5px，
//     镜像层（inset:0）与焦点框都比可见编辑区高一截，编辑弹窗与编辑视图里都表现为「指示条错位」。
//  2) 组合输入期间继续由镜像层渲染文字和高亮。
import assert from "node:assert/strict";
import test from "node:test";
import { clientSource as source } from "./helpers/client-harness.mjs";

test("便笺输入框改为块级，父盒子不再被行内基线撑高", () => {
  const rule = source.match(/\.hud-note-editorbox>\.hud-note-area\{([^}]*)\}/);
  assert.ok(rule !== null, "缺少便笺输入框的覆盖规则");
  assert.match(rule[1], /display:block/, "textarea 必须是块级，否则父盒子多出约 5px 基线间隙");
  // 镜像层仍是覆盖整个编辑盒的绝对层，两边才严格同框。
  assert.match(source, /\.hud-note-mirror\{position:absolute;inset:0;/);
});
