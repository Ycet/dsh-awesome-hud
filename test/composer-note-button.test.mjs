// dsh-awesome-hud — v0.25.3：输入框模型选择按钮左侧的「从聊天创建便笺」快捷按钮。
import assert from "node:assert/strict";
import test from "node:test";
import { clientSource as source, hudClient, moduleOf, nodes, settled } from "./helpers/client-harness.mjs";

function loadButton(options = {}) {
  const client = hudClient({
    state: { current: "sess", byId: { sess: { id: "sess", cwd: "/work/session", updatedAt: 1 } } },
    current: "sess",
    primitives: {
      Tooltip: function TestTooltip(props) { return { type: "TooltipResult", props }; },
      ...(options.primitives ?? {}),
    },
    storage: options.storage ?? {},
    effectFilter: options.effectFilter,
    respond: options.respond,
  });
  const entry = client.slotEntries.find((item) => item.meta.name === "conversation.input.right");
  assert.ok(entry, "必须注册到官方 conversation.input.right 槽位");
  const dict = client.dictionaries[0];
  // hudClient 的语言绑定桩使用 key 本身；翻译文案由字典单独断言，真实宿主会绑定当前语言。
  const t = (key) => key;
  let input = { draft: "", attachmentIds: [], phase: "plain" };
  const render = (sessionId = "sess") => entry.Component({
    sessionId,
    useInput: (selector) => (typeof selector === "function" ? selector(input) : input),
    t,
  });
  const cleanup = () => {
    for (const effect of client.effects.splice(0)) {
      const dispose = effect();
      if (typeof dispose === "function") dispose();
    }
  };
  return { client, entry, dict, render, cleanup, setInput: (next) => { input = next; } };
}

test("快捷按钮通过官方槽位放在模型选择按钮左侧，使用便笺图标并保留 200ms 官方气泡", () => {
  assert.match(source, /ctx\.slots\.inject\("conversation\.input\.right", \(\) => ctx\.slots\.register\(\{\s*\n\s*name: "conversation\.input\.right",\s*\n\s*id: "awesome-hud-note-from-chat",\s*\n\s*order: 100,/);
  const ui = loadButton();
  assert.equal(ui.entry.meta.name, "conversation.input.right");
  assert.equal(ui.entry.meta.order, 100);
  assert.equal(ui.entry.meta.id, "awesome-hud-note-from-chat");
  const tree = ui.render();
  assert.equal(tree.type.name, "TestTooltip", "气泡回归官方 Tooltip 组件");
  assert.equal(tree.props.label, "composerNoteFromChat");
  assert.equal(tree.props.delayMs, 200);
  assert.equal(tree.props.side, "top");
  const button = nodes(tree).find((node) => node.type === "button");
  assert.ok(button, "应渲染按钮");
  assert.equal(button.props.className, "hud-composer-note");
  assert.equal(button.props["aria-label"], "composerNoteFromChat");
  assert.equal(button.props.title, undefined, "仅使用官方气泡，不叠加原生延迟提示");
  const icon = nodes(button).find((node) => node.type?.name === "Icon");
  assert.equal(icon.props.name, "note");
  assert.equal(icon.props.size, 16);
  assert.equal(ui.dict.zh.composerNoteFromChat, "从聊天创建便笺");
  assert.equal(ui.dict.en.composerNoteFromChat, "Create note from chat");
  assert.match(source, /\.hud-composer-note\{[^}]*width:28px;height:28px/);
  assert.match(source, /\.hud-composer-note:disabled\{[^}]*opacity:\.38;cursor:not-allowed\}/);
  ui.cleanup();
});

test("空文字且无图片时置灰不可点；有文字、仅有图片、文字加图片时均可用", () => {
  const ui = loadButton();
  const buttonOf = () => nodes(ui.render()).find((node) => node.type === "button");
  let button = buttonOf();
  assert.equal(button.props.disabled, true, "空输入框置灰");
  // 置灰态仍包在 Tooltip 的可悬停 span 里，气泡可以展示。
  const tree = ui.render();
  assert.equal(nodes(tree).find((node) => node.props?.className === "hud-composer-note-wrap").props["data-disabled"], "true");
  ui.setInput({ draft: "", attachmentIds: [], phase: "plain" });
  assert.equal(buttonOf().props.disabled, true);
  ui.setInput({ draft: "一段文字", attachmentIds: [], phase: "plain" });
  assert.equal(buttonOf().props.disabled, false);
  ui.setInput({ draft: "", attachmentIds: ["img-1"], phase: "plain" });
  assert.equal(buttonOf().props.disabled, false, "仅图片也可创建便笺");
  ui.setInput({ draft: "文字", attachmentIds: ["img-1", "img-2"], phase: "plain" });
  assert.equal(buttonOf().props.disabled, false);
  ui.cleanup();
});

test("点击有内容的按钮会请求 HUD 展示以便便笺模块消费；空内容点击无动作", () => {
  const ui = loadButton();
  let tree = ui.render();
  let button = nodes(tree).find((node) => node.type === "button");
  button.props.onClick();
  button.props.onClick();
  assert.equal(ui.client.persisted.has("dsh-awesome-hud:open"), false, "置灰按钮不触发打开或请求");

  // 有内容后按钮可用：点击会进入请求 + 打开 HUD 流程（实际落盘由 HUD 作用域 store 负责）。
  ui.setInput({ draft: "来自输入框", attachmentIds: [], phase: "plain" });
  tree = ui.render();
  button = nodes(tree).find((node) => node.type === "button");
  assert.equal(button.props.disabled, false);
  assert.doesNotThrow(() => button.props.onClick());
  assert.match(source, /const request = requestComposerNote\(sessionId\);\s*\n\s*\/\/ 便笺模块可能在隐藏的 HUD 内：先让面板可见，挂载后的 NoteModule 会消费请求。\s*\n\s*openHud\(ctx\);/);
  ui.cleanup();
});

test("文案字典与业务失败提示覆盖中英文；按钮不读取或清空输入框", () => {
  assert.equal(hudClient().dictionaries[0].zh.noteImageReference, "引用");
  assert.equal(hudClient().dictionaries[0].en.noteImageReference, "Quote");
  assert.equal(hudClient().dictionaries[0].zh.noteCreateModuleHidden, "请先在 HUD 设置中启用便笺模块，再创建便笺");
  assert.equal(hudClient().dictionaries[0].en.composerNoteFromChat, "Create note from chat");
  assert.match(source, /const request = requestComposerNote\(sessionId\);\s*\n\s*\/\/ 便笺模块可能在隐藏的 HUD 内：先让面板可见，挂载后的 NoteModule 会消费请求。\s*\n\s*openHud\(ctx\);/);
  assert.doesNotMatch(source, /NoteComposerButton[\s\S]{0,1600}setDraft/);
});

test("HUD 关闭时也会从宿主恢复输入框按钮设置，刷新后首帧沿用上次的选择", async () => {
  const ui = loadButton({
    storage: { "dsh-awesome-hud:open": "0" },
    effectFilter: (label) => /styles|dictionaries|panel prefs/.test(label ?? ""),
    respond: () => ({ ok: true, note: { composerButton: false } }),
  });
  assert.ok(ui.render(""), "新建会话页默认有快捷按钮");
  assert.ok(ui.render(), "会话页默认有快捷按钮");
  await settled();
  assert.ok(ui.client.calls.some((call) => call.url.endsWith("/settings")));
  assert.equal(ui.render(""), null);
  assert.equal(ui.render(), null);

  const reloaded = loadButton({ storage: Object.fromEntries(ui.client.persisted) });
  assert.equal(reloaded.render(""), null);
  assert.equal(reloaded.render(), null);
  reloaded.cleanup();
  ui.cleanup();
});

test("保存便笺设置后，两个输入框都能关闭并重新显示快捷按钮", async () => {
  const ui = loadButton({
    respond: ({ payload }) => ({ ok: true, panel: payload.panel, note: payload.note, git: payload.git, outputs: payload.outputs, mcp: payload.mcp }),
  });
  const panel = ui.client.panel();
  const change = moduleOf(panel, "SessionModule").props.onSettingsChange;
  const save = (composerButton) => change({}, {}, undefined, undefined, undefined, { composerButton });
  await save(false);
  assert.equal(ui.render(""), null);
  assert.equal(ui.render(), null);
  assert.ok(moduleOf(panel, "NoteModule"));

  await save(true);
  assert.ok(ui.render(""));
  assert.ok(ui.render());
});
