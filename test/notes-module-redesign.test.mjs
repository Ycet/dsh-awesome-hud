// dsh-awesome-hud — v0.26.1：便笺模块 UI 重设计回归
// 覆盖：纸笺式便笺条（蓝色标记 / 只显示标题 / 紧凑高度）、主次分明的操作区、
// 空态插画与文案、内联与浮窗/侧栏编辑器的标题蓝条、软底工具按钮、SVG 箭头和统一底栏。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { clientSource as source, extractConst, hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";

const byClass = (tree, className) => nodes(tree).filter((node) => typeof node?.props?.className === "string" && node.props.className.split(/\s+/).includes(className));
const one = (tree, className) => {
  const found = byClass(tree, className);
  assert.equal(found.length, 1, `应恰有一个 .${className}，实际 ${found.length}`);
  return found[0];
};
const textOf = (node) => (typeof node === "string" ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(""));

const NOTES = [
  { id: "n1", title: "hud 功能优化计划", text: "1. 变更文件面板 UI 重设计\n2. 便笺模块 UI 优化", updatedAt: 10 },
  { id: "n2", title: "周末采购", text: "牛奶、咖啡豆、面包", updatedAt: 11 },
];

/**
 * 状态化的 hooks 运行时：让 NoteModule 的 useState / useRef 槽位跨重渲染保留，
 * 这样测试可以先渲染列表，再点便笺条进入内联编辑视图。effects 不执行，保持纯渲染。
 */
function createHooks() {
  let slots = [];
  let cursor = 0;
  return {
    reset() { slots = []; cursor = 0; },
    rewind() { cursor = 0; },
    reactOverrides: {
      useState(init) {
        const index = cursor++;
        if (!(index in slots)) slots[index] = typeof init === "function" ? init() : init;
        return [slots[index], (next) => { slots[index] = typeof next === "function" ? next(slots[index]) : next; }];
      },
      useRef(value) {
        const index = cursor++;
        if (!(index in slots)) slots[index] = { current: value };
        return slots[index];
      },
      useEffect() {},
      useMemo(fn) { return fn(); },
      useCallback(fn) { return fn; },
    },
  };
}

/** 挂载便笺模块（列表视图），返回重渲染与取组件的方法。 */
function mountNotes(notes) {
  const hooks = createHooks();
  const client = hudClient({
    current: "s1",
    storage: { "dsh-awesome-hud:notes": JSON.stringify({ "/ws": { v: 4, height: 180, notes } }) },
    reactOverrides: hooks.reactOverrides,
  });
  const module = moduleOf(client.panel(), "NoteModule");
  assert.ok(module, "应找到 NoteModule");
  hooks.reset();
  const props = {
    ...module.props,
    workspaceKey: "/ws",
    workspaceCandidates: [],
    fold: false,
    onFoldChange() {},
    noteMaxCount: 5,
    noteDestination: "inline",
    sendSessionId: "s1",
  };
  const render = () => { hooks.rewind(); return module.type(props); };
  return { client, props, render, hooks };
}

/** 渲染浮窗/侧栏的便笺编辑器（NoteFloatTab 复用 NoteModule 的 editorNoteId 分支）。 */
function renderPaneEditor(notes, placement = "float") {
  const hooks = createHooks();
  const client = hudClient({
    current: "s1",
    storage: { "dsh-awesome-hud:notes": JSON.stringify({ "/ws": { v: 4, height: 180, notes } }) },
    reactOverrides: hooks.reactOverrides,
  });
  const entry = client.slotEntries.find(({ meta }) => meta.name === "sidebar.right.pane.tab" && meta.key === "awesome-hud-note-editor");
  assert.ok(entry, "应注册便笺编辑浮窗标签页");
  hooks.reset();
  const view = entry.Component({ useTabInfo: () => ({ panel: { isFloating: placement === "float" }, tab: {
    navigation: { params: { workspaceKey: "/ws", sessionId: "s1", sendSessionId: "s1", noteId: notes[0].id } },
    actions: {},
  } }) });
  hooks.rewind();
  return view.type(view.props);
}

test("词典与更新日志：便笺空态标题、说明页与界面调整条目中英成对", () => {
  const { zh, en } = hudClient().dictionaries[0];
  assert.equal(zh.noteEmptyTitle, "还没有便笺");
  assert.equal(en.noteEmptyTitle, "No notes yet");
  assert.match(zh.noteEmpty, /记下想法/);
  assert.match(en.noteEmpty, /Jot a thought/);
  assert.match(zh.guideNoteList, /只显示标题/);
  assert.match(en.guideNoteList, /only its title/);
  assert.doesNotMatch(zh.guideNoteList, /摘要/);
  assert.doesNotMatch(en.guideNoteList, /excerpt/);

  assert.match(zh.changelog0270ModulesUi, /便笺模块/);
  assert.match(en.changelog0270ModulesUi, /Notes/);

  const entries = vm.runInNewContext(`${extractConst("CHANGELOG_ENTRIES")}\nCHANGELOG_ENTRIES;`);
  const release = entries.find((entry) => entry.version === "v0.27.0");
  const items = release.groups.flatMap((group) => group.items);
  assert.ok(items.includes("changelog0270ModulesUi"));
});

test("便笺列表：纸笺条只显示标题，正文不再进入列表行", () => {
  const { render } = mountNotes(NOTES);
  const tree = render();
  const bars = byClass(tree, "hud-note-bar");
  assert.equal(bars.length, 2);
  for (const [index, bar] of bars.entries()) {
    assert.equal(byClass(bar, "hud-note-bar-title").length, 1, "每条便笺只有一个标题");
    assert.equal(textOf(one(bar, "hud-note-bar-title")), NOTES[index].title);
    assert.equal(byClass(bar, "hud-note-bar-preview").length, 0, "不再渲染正文摘要行");
    assert.equal(byClass(bar, "hud-note-bar-main").length, 0, "不再需要标题与摘要的包裹层");
    assert.equal(textOf(bar).includes("变更文件面板"), false, "正文内容不出现在列表行里");
  }
  // 仍保留拖动条、可点击标题与悬停操作栏。
  assert.equal(byClass(tree, "hud-note-grip").length, 2);
  assert.equal(byClass(tree, "hud-note-bar-actions").length, 2);
  assert.equal(byClass(tree, "hud-note-bar-title")[0].props.role, "button");
});

test("便笺条样式：蓝色标记、36px 紧凑高度，深浅主题都取宿主蓝色 token", () => {
  // 红框位置：左侧书签边改为宿主业务蓝（浅色 #4176e6，深色由 --dsw-alias-state-business-primary 自动切换）。
  assert.match(source, /--hud-note-edge:var\(--dsw-alias-state-business-primary,#4176e6\)/);
  assert.doesNotMatch(source, /--hud-note-edge:var\(--dsw-alias-state-warn-primary/);
  // 便笺条：36px 最小高度 + 22px 拖动条，单行标题回到原来的紧凑观感。
  assert.match(source, /\.hud-note-bar\{align-items:center;gap:2px;min-height:36px;padding:6px 10px 6px 4px;border:1px solid transparent;border-radius:10px;/);
  assert.match(source, /\.hud-note-bar::before\{content:'';position:absolute;left:0;top:9px;bottom:9px;width:3px;border-radius:0 3px 3px 0;background:var\(--hud-note-edge\)/);
  assert.match(source, /\.hud-note-grip\{align-self:center;width:20px;height:22px;margin:0 0 0 1px;/);
  assert.match(source, /\.hud-note-list\{gap:6px\}/);
  // 触屏没有悬停：操作栏常显，标题仍要为右侧三个图标预留空间。
  assert.match(source, /@media\(hover:none\)\{\.hud-note-list \.hud-note-bar-title\{padding-right:92px\}\}/);
  // 摘要相关实现与样式已完全移除。
  assert.doesNotMatch(source, /hud-note-bar-preview|hud-note-bar-main|noteListPreview/);
});

test("列表操作：添加便笺与从聊天创建同样式，删除全部低强调且空态隐藏", () => {
  const { render } = mountNotes(NOTES);
  const tree = render();
  const row = one(tree, "hud-note-list-actions");
  const buttons = row.children.filter((child) => child?.type === "button");
  assert.equal(buttons.length, 2, "操作行仍是两个按钮");
  // 顺序保持：从聊天创建（无内容时置灰）→ 添加便笺；两者同为 hud-btn-small 浅底按钮，添加不再带加号或主按钮样式。
  assert.equal(buttons[0].props.className, "hud-btn-small hud-note-from-chat");
  assert.equal(buttons[0].props.disabled, true);
  assert.equal(buttons[1].props.className, "hud-btn-small hud-note-add");
  assert.equal(buttons[1].props.disabled, undefined);
  // hudClient 的 t 桩返回文案键；文案值由上方词典断言覆盖。
  assert.equal(textOf(buttons[1]), "noteAdd");
  assert.equal(textOf(buttons[0]), "noteCreateFromChat");
  assert.equal(buttons[1].children.some((child) => child?.type?.name === "Icon"), false, "添加便笺不再带加号图标");
  assert.doesNotMatch(source, /\.hud-note-list-actions \.hud-note-add\{[^}]*background:var\(--dsw-alias-label-primary\)/, "添加便笺不再使用实心主按钮样式");
  assert.doesNotMatch(source, /\.hud-note-list-actions \.hud-note-add:hover/, "添加便笺不再有单独的主按钮悬停样式");
  const deleteAll = moduleOf(tree, "ModuleHead").props.extra;
  assert.equal(byClass(tree, "hud-note-delete-all").length, 0, "列表区没有删除按钮");
  assert.equal(deleteAll.type, "button");
  assert.equal(deleteAll.props.className, "hud-btn-small hud-note-delete-all");
  assert.equal(deleteAll.props["aria-label"], "noteDeleteAll");
  assert.equal(deleteAll.props["aria-haspopup"], "dialog");
  assert.ok(deleteAll.children.some((child) => child?.type?.name === "Icon" && child.props.name === "trash-outline"));
  // 两个列表按钮共用同一套浅底样式；实心主按钮只保留给编辑器底栏的「添加至聊天」。
  assert.match(source, /\.hud-note-list-actions \.hud-btn-small,\.hud-note-buttons \.hud-btn-small\{[^}]*background:var\(--hud-note-quiet-bg\)/);
  assert.match(source, /\.hud-note-buttons \.hud-note-send\{border-color:transparent;background:var\(--dsw-alias-label-primary\);color:var\(--dsw-alias-bg-layer-1,var\(--hud-surface-bg\)\);font-weight:500\}/);
  let stopped = false;
  deleteAll.props.onClick({ stopPropagation() { stopped = true; } });
  assert.equal(stopped, true, "删除入口不触发模块折叠");
  assert.equal(moduleOf(render(), "NoteConfirmDialog").props.clearAll, true);
  assert.match(source, /\.hud-module-head \.hud-note-delete-all:hover:not\(:disabled\)\{background:color-mix\(in srgb,var\(--dsw-alias-state-error-primary\) 10%,transparent\);color:var\(--dsw-alias-state-error-primary\)\}/);
});

test("空态：纸笺插画 + 标题 + 引导文案，且不再渲染删除全部", () => {
  const { render } = mountNotes([]);
  const tree = render();
  const empty = one(tree, "hud-note-empty");
  assert.equal(moduleOf(tree, "ModuleHead").props.extra, null, "空列表没有可删除的便笺");
  assert.equal(byClass(tree, "hud-note-list").length, 0);
  assert.equal(byClass(tree, "hud-note-add").length, 1, "空态仍可直接添加");
  assert.equal(textOf(one(empty, "hud-note-empty-title")), "noteEmptyTitle");
  assert.equal(textOf(one(empty, "hud-note-empty-hint")), "noteEmpty");
  const art = one(empty, "hud-note-empty-art");
  assert.equal(art.props["aria-hidden"], "true", "插画只是装饰，对读屏隐藏");
  assert.equal(byClass(art, "hud-note-art-back").length, 1);
  assert.equal(byClass(art, "hud-note-art-front").length, 1);
  assert.equal(byClass(art, "hud-note-art-accent").length, 1);
  assert.equal(byClass(art, "hud-note-art-text").length, 1);
  // 插画用模块内的 CSS 变量着色（蓝色强调 + 主题中性色），不写死深浅色值。
  assert.match(source, /\.hud-note-empty-art \.hud-note-art-back\{fill:var\(--hud-note-art-back\)\}/);
  assert.match(source, /\.hud-note-empty-art \.hud-note-art-front\{fill:var\(--hud-note-art-front\);stroke:var\(--hud-note-art-line\)/);
  assert.match(source, /\.hud-note-empty-art \.hud-note-art-accent\{stroke:var\(--hud-note-edge\);stroke-width:2\.2;stroke-linecap:round\}/);
  assert.match(source, /--hud-note-art-back:color-mix\(in srgb,var\(--hud-note-edge\) 16%,transparent\)/);
  assert.match(source, /--hud-note-art-front:var\(--dsw-alias-bg-layer-1,var\(--hud-surface-bg\)\)/);
});

test("内联编辑：SVG 箭头替换字符、标题带蓝色左缘、工具按钮为软底胶囊", () => {
  const { render } = mountNotes(NOTES);
  const list = render();
  byClass(list, "hud-note-bar-title")[0].props.onClick({ stopPropagation() {} });
  const editor = render();
  assert.equal(byClass(editor, "hud-note-editor").length, 1, "点击标题进入内联编辑视图");
  // 返回按钮：内联 SVG 折线箭头，不再是「◀」字符。
  const back = one(editor, "hud-note-back");
  assert.equal(back.children.filter((child) => child?.type === "svg").length, 1);
  assert.equal(textOf(back).includes("◀"), false);
  // 上一条 / 下一条：各自是 SVG 折线箭头，不再依赖「‹ ›」字形。
  const switchButtons = byClass(editor, "hud-note-switch-btn").filter((node) => node.props.className === "hud-note-switch-btn");
  assert.equal(switchButtons.length, 2);
  for (const button of switchButtons) {
    assert.equal(button.children.filter((child) => child?.type === "svg").length, 1, "切换按钮使用 SVG 箭头");
    assert.equal(textOf(button).trim(), "");
  }
  assert.equal(textOf(editor).includes("‹") || textOf(editor).includes("›"), false);
  // 撤回按钮保持原有类名与图标。
  assert.equal(byClass(editor, "hud-note-undo").length, 1);
  assert.equal(byClass(editor, "hud-note-title-input").length, 1);
  assert.equal(byClass(editor, "hud-note-send").length, 1);
  assert.equal(byClass(editor, "hud-note-import").length, 1);
  assert.equal(byClass(editor, "hud-note-clear").length, 1);

  // 标题：透明底 + 左侧蓝色渐变竖条；悬停/聚焦用浅底与焦点环，不再是一整块灰输入框。
  assert.match(source, /\.hud-note-editor-head \.hud-note-title-input\{border:0;border-radius:8px;padding:5px 8px 5px 11px;background-color:transparent;background-image:linear-gradient\(var\(--hud-note-edge\),var\(--hud-note-edge\)\);background-repeat:no-repeat;background-size:3px calc\(100% - 12px\);background-position:3px center;/);
  assert.match(source, /\.hud-note-editor-head \.hud-note-title-input:hover\{background-color:var\(--hud-note-quiet-bg\)\}/);
  assert.match(source, /\.hud-note-editor-head \.hud-note-title-input:focus-visible\{outline:none;background-color:var\(--hud-note-quiet-bg\);box-shadow:0 0 0 2px color-mix\(in srgb,var\(--dsw-alias-state-business-primary\) 38%,transparent\)\}/);
  // 工具按钮：去掉描边，统一为浅底圆角胶囊，悬停加深。
  assert.match(source, /\.hud-note-editor-head \.hud-note-switch\{gap:0;padding:2px;border:1px solid transparent;border-radius:9px;background:var\(--hud-note-quiet-bg\)\}/);
  assert.match(source, /\.hud-note-editor-head \.hud-note-switch-btn:hover:not\(:disabled\)\{background:var\(--hud-note-quiet-bg-hover\);color:var\(--dsw-alias-label-primary\)\}/);
  assert.match(source, /\.hud-note-back\{width:28px;height:28px;border:0;border-radius:8px;background:transparent;color:var\(--dsw-alias-label-secondary\)/);
});

test("编辑器：正文纸面与焦点环、底栏主次统一，浮窗/侧栏与内联共用同一套样式", () => {
  const pane = renderPaneEditor(NOTES, "float");
  assert.equal(one(pane, "hud-note-pane").props["data-placement"], "float");
  assert.equal(byClass(pane, "hud-note-title-input").length, 1);
  assert.equal(byClass(pane, "hud-note-send").length, 1);
  assert.equal(byClass(pane, "hud-note-import").length, 1);
  assert.equal(byClass(pane, "hud-note-switch-btn").length, 4, "查找替换 + 撤回 + 上一条 + 下一条");
  const sidebar = renderPaneEditor(NOTES, "sidebar");
  assert.equal(one(sidebar, "hud-note-pane").props["data-placement"], "sidebar");
  for (const button of byClass(pane, "hud-note-switch-btn")) {
    if (button.props.className !== "hud-note-switch-btn") continue;
    assert.equal(button.children.filter((child) => child?.type === "svg").length, 1, "浮窗切换按钮同样使用 SVG 箭头");
  }

  // 正文纸面：浅色纸面底 + 1px 内描边；聚焦时显示蓝色内描边与柔和外环。textarea 自身边框透明，避免双层边。
  assert.match(source, /\.hud-note-editor \.hud-note-editorbox,\.hud-note-pane \.hud-note-editorbox\{border-radius:12px;background:var\(--hud-note-paper\);box-shadow:inset 0 0 0 1px var\(--hud-note-paper-line\)/);
  assert.match(source, /\.hud-note-editor \.hud-note-editorbox:focus-within,\.hud-note-pane \.hud-note-editorbox:focus-within\{background:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 2%,var\(--hud-surface-bg\)\);box-shadow:inset 0 0 0 1px color-mix\(in srgb,var\(--dsw-alias-state-business-primary\) 48%,transparent\),0 0 0 3px color-mix\(in srgb,var\(--dsw-alias-state-business-primary\) 10%,transparent\)\}/);
  assert.match(source, /\.hud-note-editor \.hud-note-editorbox>\.hud-note-area,\.hud-note-pane \.hud-note-editorbox>\.hud-note-area\{border-style:solid;border-color:transparent;outline:none\}/);
  // 内联编辑器的「添加至聊天」此前只有浮窗里才是实心主按钮；现在共用 .hud-note-buttons 选择器。
  assert.match(source, /\.hud-note-buttons \.hud-note-send\{border-color:transparent;background:var\(--dsw-alias-label-primary\)/);
  assert.match(source, /\.hud-note-send \.hud-icon\{color:inherit\}/);
  // 内联编辑器的底栏也有分隔线与内边距，和浮窗保持同一层次。
  assert.match(source, /\.hud-note-editor>\.hud-note-actions\{padding-top:10px;border-top:1px solid var\(--hud-note-hairline\)\}/);
  // 内联编辑器的拖拽调高指示条收成居中的短胶囊。
  assert.match(source, /\.hud-note-editor \.hud-note-resize::after\{left:50%;right:auto;width:30px;height:3px;margin-left:-15px;bottom:3px;border-radius:999px;/);
  // 键盘焦点：列表主次按钮、删除全部、切换按钮与返回按钮都保留清晰的蓝色焦点环。
  assert.match(source, /\.hud-note-list-actions \.hud-btn-small:focus-visible,\.hud-note-buttons \.hud-btn-small:focus-visible,\.hud-module-head \.hud-note-delete-all:focus-visible,\.hud-note-editor-head \.hud-note-switch-btn:focus-visible,\.hud-note-back:focus-visible\{outline:2px solid var\(--dsw-alias-state-business-primary\);outline-offset:1px\}/);
  // 减少动效：新增过渡全部关闭。
  assert.match(source, /@media\(prefers-reduced-motion:reduce\)\{\.hud-note-bar,\.hud-note-bar::before,\.hud-note-grip,\.hud-note-list-actions \.hud-btn-small,\.hud-note-buttons \.hud-btn-small,\.hud-module-head \.hud-note-delete-all,\.hud-note-title-input,\.hud-note-switch-btn,\.hud-note-back,\.hud-note-editorbox\{transition:none\}\}/);
});
