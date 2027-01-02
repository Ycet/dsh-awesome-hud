// dsh-awesome-hud — v0.26.1：待办模块 UI 重设计回归
// 覆盖：单张清单纸上的紧凑行、始终显示的拖动手柄、浅底输入区与蓝色添加按钮、
// 已完成分组（计数 / 展开收起 / 清空入口）、空态插画、行内编辑与删除确认。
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
const hasClass = (node, name) => typeof node?.props?.className === "string" && node.props.className.split(/\s+/).includes(name);

const TODOS = [
  { id: "t1", text: "重构便笺模块的卡片布局", done: false },
  { id: "t2", text: "检查 Windows 下的字体渲染", done: false },
  { id: "t3", text: "整理发布说明", done: false },
  { id: "t4", text: "这是一个比较长的待办事项用来检查自动换行时复选框和右侧操作按钮是否仍然对齐", done: false },
  { id: "t5", text: "更新插件版本号", done: true },
  { id: "t6", text: "补充设置项说明", done: true },
  { id: "t7", text: "已完成的旧待办", done: true },
];

/** 状态化 hooks 运行时：useState / useRef 槽位跨重渲染保留，effects 不执行。 */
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

/** 挂载待办模块，返回重渲染函数。 */
function mountTodos(todos, reactDomOverrides = {}) {
  const hooks = createHooks();
  const client = hudClient({
    current: "s1",
    storage: { "dsh-awesome-hud:todos": JSON.stringify({ "/ws": todos }) },
    reactOverrides: hooks.reactOverrides, reactDomOverrides,
  });
  const module = moduleOf(client.panel(), "TodoModule");
  assert.ok(module, "应找到 TodoModule");
  hooks.reset();
  const props = { ...module.props, workspaceKey: "/ws", workspaceCandidates: [], sessionId: "s1", fold: false, onFoldChange() {} };
  const render = () => { hooks.rewind(); return module.type(props); };
  return { client, props, render };
}

test("词典与更新日志：待办空态、已完成分组与 v0.27.0 条目中英成对", () => {
  const { zh, en } = hudClient().dictionaries[0];
  for (const key of ["todoEmpty", "todoDoneGroup", "changelog0270ModulesUi"]) {
    assert.equal(typeof zh[key], "string", `中文缺少 ${key}`);
    assert.equal(typeof en[key], "string", `英文缺少 ${key}`);
    assert.ok(zh[key].length > 0 && en[key].length > 0);
  }
  assert.match(zh.todoDoneGroup, /\{count\}/);
  assert.match(en.todoDoneGroup, /\{count\}/);
  assert.match(zh.guideTodoClear, /已完成分组右侧/);
  assert.match(en.guideTodoClear, /right of the completed group/);
  assert.match(zh.guideTodoDrag, /拖动行左侧的手柄/);
  assert.match(en.guideTodoDrag, /Drag the handle at the left of a row/);
  assert.match(zh.changelog0270ModulesUi, /待办模块/);
  assert.match(en.changelog0270ModulesUi, /To-do/);

  const entries = vm.runInNewContext(`${extractConst("CHANGELOG_ENTRIES")}\nCHANGELOG_ENTRIES;`);
  const release = entries.find((entry) => entry.version === "v0.27.0");
  const items = release.groups.flatMap((group) => group.items);
  assert.ok(items.includes("changelog0270ModulesUi"));
});

test("清单视图：单张清单纸承载紧凑行，不再逐行套卡片边框", () => {
  const { render } = mountTodos(TODOS);
  const tree = render();
  assert.equal(byClass(tree, "hud-todo-view").length, 1);
  assert.equal(byClass(tree, "hud-todo-list").length, 1);
  // 折叠态只渲染 4 条未完成待办。
  const rows = byClass(tree, "hud-todo-item");
  assert.equal(rows.length, 4);
  for (const row of rows) {
    assert.equal(row.props["data-done"], false);
    assert.equal(byClass(row, "hud-todo-check").length, 1);
    assert.equal(byClass(row, "hud-todo-text").length, 1);
    assert.equal(byClass(row, "hud-todo-actions").length, 1);
    assert.equal(byClass(row, "hud-todo-grip").length, 1, "未完成行保留拖动手柄");
  }
  assert.equal(textOf(rows[0].children.find((child) => hasClass(child, "hud-todo-text"))), TODOS[0].text);
  // 输入行只剩输入框与添加按钮；清空已完成已移入已完成分组。
  const inputRow = one(tree, "hud-todo-input-row");
  assert.equal(inputRow.children.filter((child) => child?.type === "button").length, 1);
  assert.equal(byClass(tree, "hud-todo-clear-done").length, 1);

  // 清单纸：统一底色 + 4px 内边距 + 2px 行距；行自身声明 border-box，36px 最小高度包含 5px 上下内边距与 2px 边框，与便笺条一致。
  assert.match(source, /\.hud-todo-view \.hud-todo-list\{gap:2px;padding:4px;border-radius:12px;background:var\(--hud-todo-sheet\)\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-item\{box-sizing:border-box;position:relative;align-items:center;gap:4px;min-height:36px;padding:5px 8px 5px 4px;border:1px solid transparent;border-radius:9px;--hud-todo-bg:var\(--hud-todo-sheet\);background:var\(--hud-todo-bg\)/);
  assert.match(source, /\.hud-todo-view \.hud-todo-item:not\(\[data-dragging=true\]\):hover\{--hud-todo-bg:var\(--hud-todo-row-hover\);border-color:transparent\}/);
  assert.match(source, /--hud-todo-sheet:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 3%,var\(--hud-surface-bg\)\)/);
  assert.match(source, /--hud-todo-row-hover:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 6%,var\(--hud-surface-bg\)\)/);
});

test("拖动手柄与勾选：手柄始终显示、24px 圆形热区与蓝色悬停提示", () => {
  // 手柄始终显示（静止 .7），悬停 / 键盘聚焦 / 拖动中加深到 1；触屏同样常显，文字仍为右侧操作按钮留白。
  assert.match(source, /\.hud-todo-view \.hud-todo-grip\{align-self:center;width:20px;height:22px;min-height:0;margin:0;padding:0;border-radius:6px;color:var\(--dsw-alias-label-tertiary\);opacity:\.7;/);
  assert.match(source, /\.hud-todo-view \.hud-todo-item:hover \.hud-todo-grip,\.hud-todo-view \.hud-todo-item:has\(:focus-visible\) \.hud-todo-grip,\.hud-todo-view \.hud-todo-item\[data-dragging=true\] \.hud-todo-grip\{opacity:1\}/);
  assert.doesNotMatch(source, /\.hud-todo-view \.hud-todo-grip\{[^}]*opacity:0/);
  assert.match(source, /@media\(hover:none\)\{\.hud-todo-view \.hud-todo-text\{padding-right:60px\}\}/);
  // 复选框：24px 圆形热区；悬停时未完成图标转蓝（已完成图标自带绿色填充，不受影响）。
  assert.match(source, /\.hud-todo-view \.hud-todo-check\{flex:none;width:24px;height:24px;border-radius:999px;color:var\(--dsw-alias-label-secondary\)/);
  assert.match(source, /\.hud-todo-view \.hud-todo-check \.hud-icon\{color:inherit\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-check:hover:not\(:disabled\)\{background:var\(--hud-todo-quiet-bg-hover\);color:var\(--hud-todo-accent\)\}/);
  // 文本：可点击编辑、可见焦点；完成态次要色 + 柔和删除线。
  // v0.27.11：待办文字最多两行，超出以省略号截断。
  assert.match(source, /\.hud-todo-view \.hud-todo-text\{flex:1 1 auto;min-width:0;padding:0;border-radius:4px;font-size:13px;line-height:19px;color:var\(--dsw-alias-label-primary\);cursor:pointer;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden;text-overflow:ellipsis;overflow-wrap:anywhere\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-text:focus-visible\{outline:2px solid var\(--hud-todo-accent\);outline-offset:2px\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-item\[data-done=true\] \.hud-todo-text\{color:var\(--dsw-alias-label-secondary\);text-decoration:line-through;text-decoration-color:color-mix\(in srgb,currentColor 55%,transparent\)\}/);
  // 悬停操作栏紧贴行右侧；拖动时整行使用不透明的蓝色浅底，遮罩与行底一致。
  assert.match(source, /\.hud-todo-view \.hud-todo-actions\{right:4px;gap:2px\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-item\[data-dragging=true\]\{--hud-todo-bg:color-mix\(in srgb,var\(--hud-todo-accent\) 10%,var\(--hud-surface-bg\)\);background:var\(--hud-todo-bg\);border-color:transparent;outline:1px dashed color-mix\(in srgb,var\(--hud-todo-accent\) 55%,transparent\);outline-offset:-1px\}/);
});

test("输入区：浅底输入框 + 软底加号按钮，草稿非空时添加按钮变蓝", () => {
  const { render } = mountTodos(TODOS);
  let tree = render();
  const input = one(tree, "hud-todo-input");
  assert.equal(input.props.value, "");
  assert.equal(input.props.placeholder, "todoPlaceholder");
  let add = one(tree, "hud-todo-add");
  assert.equal(add.props.disabled, true, "空草稿时添加按钮置灰");
  assert.equal(add.props["data-kind"], "confirm");

  // 输入草稿 → 添加按钮启用；点击后新待办置顶、输入框清空。
  input.props.onChange({ target: { value: "写一条新的待办" } });
  tree = render();
  add = one(tree, "hud-todo-add");
  assert.equal(add.props.disabled, false, "有草稿后添加按钮可用");
  add.props.onClick();
  tree = render();
  assert.equal(one(tree, "hud-todo-input").props.value, "", "添加后清空输入框");
  const first = byClass(tree, "hud-todo-item")[0];
  assert.equal(textOf(first.children.find((child) => hasClass(child, "hud-todo-text"))), "写一条新的待办");
  assert.equal(byClass(tree, "hud-todo-item").length, 5);

  // 输入框：无描边浅底 + 蓝色内描边与柔和外环；添加按钮：软底圆角方块，有草稿时蓝底蓝图标。
  assert.match(source, /\.hud-todo-view \.hud-todo-input\{box-sizing:border-box;flex:1 1 auto;min-width:0;min-height:34px;padding:7px 11px;border:1px solid transparent;border-radius:10px;background:var\(--hud-todo-quiet-bg\);/);
  assert.match(source, /\.hud-todo-view \.hud-todo-input:focus-visible\{outline:none;background:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 3%,var\(--hud-surface-bg\)\);box-shadow:inset 0 0 0 1px color-mix\(in srgb,var\(--hud-todo-accent\) 48%,transparent\),0 0 0 3px color-mix\(in srgb,var\(--hud-todo-accent\) 10%,transparent\)\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-add\{flex:none;width:30px;height:30px;border-radius:9px;background:var\(--hud-todo-quiet-bg\);/);
  assert.match(source, /\.hud-todo-view \.hud-todo-add:not\(:disabled\)\{background:color-mix\(in srgb,var\(--hud-todo-accent\) 11%,transparent\);color:var\(--hud-todo-accent\)\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-add \.hud-icon\{color:inherit\}/);
});

test("已完成分组：计数栏折叠/展开、已完成行后置、清空入口与确认弹窗", () => {
  const { render } = mountTodos(TODOS);
  let tree = render();
  const bar = one(tree, "hud-todo-done-bar");
  assert.ok(bar, "有已完成待办时显示分组栏");
  assert.equal(byClass(tree, "hud-list-more").length, 0, "不再使用通用的 list-more 文字链接");
  const toggle = one(tree, "hud-todo-done-toggle");
  assert.equal(toggle.props["aria-expanded"], false);
  assert.equal(textOf(one(toggle, "hud-todo-done-label")), "todoDoneGroup");
  const chevron = one(toggle, "hud-todo-done-chevron");
  assert.equal(chevron.props["data-expanded"], false);
  assert.equal(chevron.props["aria-hidden"], "true");
  // 源码确认计数通过 todoDoneGroup 模板插值。
  assert.match(source, /interpolate\(t\("todoDoneGroup"\), \{ count: String\(doneTodos\.length\) \}\)/);
  // 清空入口在分组栏右侧；点击打开原有确认弹窗。
  const clear = one(tree, "hud-todo-clear-done");
  assert.equal(clear.props["aria-label"], "todoClear");
  assert.equal(clear.props.title, "todoClear");
  clear.props.onClick();
  tree = render();
  assert.equal(byClass(tree, "hud-modal").length, 1, "点击清空打开确认弹窗");
  assert.equal(textOf(one(tree, "hud-modal-title")), "todoClearTitle");
  assert.equal(one(tree, "hud-modal-card").props["data-hud-dialog"], "clear");
  // 关闭弹窗后展开分组：已完成行追加在分组栏之后，且不提供拖动手柄。
  one(tree, "hud-modal-close").props.onClick();
  tree = render();
  one(tree, "hud-todo-done-toggle").props.onClick();
  tree = render();
  assert.equal(one(tree, "hud-todo-done-toggle").props["aria-expanded"], true);
  assert.equal(one(tree, "hud-todo-done-chevron").props["data-expanded"], true);
  const expandedRows = byClass(tree, "hud-todo-item");
  assert.equal(expandedRows.length, 7);
  const doneRows = expandedRows.filter((row) => row.props["data-done"] === true);
  assert.equal(doneRows.length, 3);
  for (const row of doneRows) {
    assert.equal(byClass(row, "hud-todo-grip").length, 0, "已完成行不提供拖动手柄");
    assert.equal(byClass(row, "hud-todo-check").length, 1);
  }
  assert.equal(textOf(doneRows[0].children.find((child) => hasClass(child, "hud-todo-text"))), TODOS[4].text);
  // 列表子节点顺序：未完成行 → 分组栏 → 已完成行。
  const list = one(tree, "hud-todo-list");
  const kinds = list.children.flat(Infinity).filter(Boolean).map((child) => hasClass(child, "hud-todo-done-bar") ? "bar" : child.props?.["data-done"] === true ? "done" : "open");
  assert.deepEqual(kinds, ["open", "open", "open", "open", "bar", "done", "done", "done"]);

  // 折叠态：点击分组栏只保留未完成行。
  one(tree, "hud-todo-done-toggle").props.onClick();
  tree = render();
  assert.equal(byClass(tree, "hud-todo-item").length, 4);
  // 没有已完成待办时：分组栏与清空入口都不渲染。
  const onlyOpen = mountTodos(TODOS.filter((item) => !item.done)).render();
  assert.equal(byClass(onlyOpen, "hud-todo-done-bar").length, 0);
  assert.equal(byClass(onlyOpen, "hud-todo-clear-done").length, 0);

  // 分组栏样式：细分隔线、计数文字、箭头旋转与清空按钮的红色悬停。
  assert.match(source, /\.hud-todo-view \.hud-todo-done-bar\{display:flex;align-items:center;gap:4px;min-height:28px;margin-top:2px;padding:4px 0 0 2px;border-top:1px solid var\(--hud-todo-hairline\)\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-done-bar:first-child\{margin-top:0;padding-top:0;border-top:0\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-done-chevron\{display:inline-flex;flex:none;color:var\(--dsw-alias-label-tertiary\);transition:transform \.16s var\(--ds-ease-in-out,ease\)\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-done-chevron\[data-expanded=true\]\{transform:rotate\(180deg\)\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-clear-done\{flex:none;width:26px;height:24px;margin-left:auto;border-radius:7px;color:var\(--dsw-alias-label-tertiary\)/);
  assert.match(source, /\.hud-todo-view \.hud-todo-clear-done:hover:not\(:disabled\)\{background:color-mix\(in srgb,var\(--dsw-alias-state-error-primary\) 10%,transparent\);color:var\(--dsw-alias-state-error-primary\)\}/);
});

test("空态：三行清单插画与提示，保留输入区且不显示分组栏", () => {
  const { render } = mountTodos([]);
  const tree = render();
  const empty = one(tree, "hud-todo-empty");
  assert.equal(textOf(one(empty, "hud-todo-empty-text")), "todoEmpty");
  assert.equal(one(tree, "hud-todo-input-row").children.filter((child) => child?.type === "button").length, 1, "空态仍保留添加按钮");
  assert.equal(byClass(tree, "hud-todo-list").length, 0, "空态不渲染空清单纸");
  assert.equal(byClass(tree, "hud-todo-done-bar").length, 0);
  assert.equal(byClass(tree, "hud-todo-clear-done").length, 0);
  const art = one(empty, "hud-todo-empty-art");
  assert.equal(art.props["aria-hidden"], "true");
  assert.equal(byClass(art, "hud-todo-art-ring").length, 3);
  assert.equal(byClass(art, "hud-todo-art-tick").length, 2);
  assert.equal(byClass(art, "hud-todo-art-line").length, 3);
  // 插画用蓝色强调勾选与中性灰线条，跟随深浅主题。
  assert.match(source, /\.hud-todo-view \.hud-todo-art-ring\{fill:none;stroke:var\(--hud-todo-accent\);stroke-width:1\.6\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-art-tick\{stroke:var\(--hud-todo-accent\);stroke-width:1\.5;stroke-linecap:round;stroke-linejoin:round\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-art-line\{fill:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 24%,transparent\)\}/);
  assert.match(source, /\.hud-todo-view \.hud-todo-empty\{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:10px 8px 6px;/);
});

test("行内编辑与删除确认保持原有交互，编辑器换成蓝色描边输入框", () => {
  const { render } = mountTodos(TODOS);
  let tree = render();
  const firstText = byClass(tree, "hud-todo-item")[0].children.find((child) => hasClass(child, "hud-todo-text"));
  firstText.props.onClick();
  tree = render();
  const edit = one(tree, "hud-todo-edit");
  assert.equal(edit.props.value, TODOS[0].text);
  assert.equal(edit.props["data-todo-edit-control"], "input", "编辑输入框标记为外部点击豁免控件");
  assert.equal(edit.props.placeholder, "todoPlaceholder");
  const editRow = byClass(tree, "hud-todo-item")[0];
  const editButtons = editRow.children.filter((child) => child?.type === "button");
  assert.equal(editButtons.length, 2, "编辑态有取消与确认两个图标按钮");
  assert.deepEqual(editButtons.map((button) => button.props["data-todo-edit-control"]), ["cancel", "confirm"]);
  // v0.29.0：点击输入框及取消/确认按钮以外的区域时退出编辑态。
  assert.match(source, /document\.addEventListener\("pointerdown", onPointerDown, true\);/);
  assert.match(source, /event\?\.target\?\.closest\?\.\("\[data-todo-edit-control\]"\)/);
  assert.match(source, /if \(control !== null && control !== undefined\) return;\n\s*setEditingId\(null\);/);
  // 取消退出编辑态。
  editRow.children.filter((child) => child?.type === "button")[0].props.onClick();
  tree = render();
  assert.equal(byClass(tree, "hud-todo-edit").length, 0);

  // 删除二次确认：行内显示取消与红色确认。
  const deleteButton = nodes(byClass(tree, "hud-todo-item")[0]).find((node) => node?.props?.["aria-label"] === "todoDelete");
  deleteButton.props.onClick();
  tree = render();
  const confirmingRow = byClass(tree, "hud-todo-item")[0];
  assert.equal(confirmingRow.props["data-confirming"], true);
  assert.equal(byClass(confirmingRow, "hud-todo-delete-confirm").length, 1);

  assert.match(source, /\.hud-todo-view \.hud-todo-edit\{box-sizing:border-box;flex:1 1 auto;min-width:0;padding:4px 9px;border:1px solid color-mix\(in srgb,var\(--hud-todo-accent\) 45%,transparent\);border-radius:8px;background:var\(--hud-surface-bg\);/);
  assert.match(source, /\.hud-todo-view \.hud-todo-edit:focus-visible\{outline:none;box-shadow:0 0 0 3px color-mix\(in srgb,var\(--hud-todo-accent\) 10%,transparent\)\}/);
});

test("主题、焦点与动效：全部取宿主 token，键盘焦点可见并尊重减少动效", () => {
  // 强调色用宿主业务蓝（浅色 #4176e6，深色自动切到深色蓝），清单纸/悬停底取标签色与表面色混合。
  assert.match(source, /\.hud-todo-view\{--hud-todo-accent:var\(--dsw-alias-state-business-primary,#4176e6\);/);
  assert.match(source, /--hud-todo-quiet-bg:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 5%,transparent\)/);
  assert.match(source, /--hud-todo-hairline:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 8%,transparent\)/);
  // 焦点：输入框与编辑器有蓝色焦点环，文本 / 分组按钮 / 清空按钮有 2px 焦点描边。
  assert.match(source, /\.hud-todo-view \.hud-todo-done-toggle:focus-visible,\.hud-todo-view \.hud-todo-clear-done:focus-visible\{outline:2px solid var\(--hud-todo-accent\);outline-offset:1px\}/);
  // 复选框、拖动手柄、添加按钮与行内编辑按钮同样显示蓝色焦点环。
  assert.match(source, /\.hud-todo-view button:focus-visible\{outline:2px solid var\(--hud-todo-accent\);outline-offset:1px\}/);
  // 减少动效：所有新增过渡关闭。
  assert.match(source, /@media\(prefers-reduced-motion:reduce\)\{\.hud-todo-view \.hud-todo-input,\.hud-todo-view \.hud-todo-add,\.hud-todo-view \.hud-todo-item,\.hud-todo-view \.hud-todo-grip,\.hud-todo-view \.hud-todo-check,\.hud-todo-view \.hud-todo-done-toggle,\.hud-todo-view \.hud-todo-done-chevron,\.hud-todo-view \.hud-todo-clear-done\{transition:none\}\}/);
  // 新增样式只作用于 .hud-todo-view 内部，不改动通用 hud-list-more / hud-ic-btn 规则。
  const styleStart = source.indexOf("// v0.26.1：待办模块界面优化");
  const styleEnd = source.indexOf("document.head.appendChild(tag);", styleStart);
  const block = source.slice(styleStart, styleEnd);
  for (const line of block.split("\n")) {
    if (!line.startsWith(".hud-todo-view")) continue;
    assert.ok(line.startsWith(".hud-todo-view"), "新增规则应限定在 .hud-todo-view 内");
  }
});

test("清空已完成待办的确认框挂载到页面顶层，脱离 HUD 层叠上下文", () => {
  const calls = [];
  const { render } = mountTodos(TODOS, { createPortal(node, target) { calls.push({ node, target }); return node; } });
  one(render(), "hud-todo-clear-done").props.onClick();
  const modal = one(render(), "hud-modal");
  assert.ok(calls.some(call => call.node === modal && call.target));
});
