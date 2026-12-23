// dsh-awesome-hud — 计划清单 / 子代理任务默认显示 3 条；产物单独放宽为 5 条。
//  1) 超过阈值时给出「展开其余 n 个…」，展开后最后一条下方给出「收起」。
//  2) 三个模块共用 previewListRows / listMoreButton，文案按模块区分（文件 / 计划 / 子代理）。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import {
  clientSource as source,
  extractConst,
  extractFunction,
  hudClient,
} from "./helpers/client-harness.mjs";

const { zh } = hudClient().dictionaries[0];

const walk = (node) => {
  if (node === null || node === undefined) return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  if (typeof node !== "object") return [node];
  return [node, ...walk(node.props?.anchor), ...(node.children ?? []).flatMap(walk)];
};
const textOf = (node) => walk(node).filter((child) => typeof child === "string" || typeof child === "number").join("");
const buttonsOf = (node, className) => walk(node).filter((child) => child.type === "button" && child.props.className === className);

/**
 * 构造一个最小 react 沙箱。
 * useState 按「调用顺序」分槽：首个槽位沿用 controls.expanded，其余槽位取各自初始值；
 * setter 把结果写回槽位，并把最近一次 setter 的目标值写到 controls.next（供展开/收起断言）。
 */
function makeSandbox(controls, extra = {}) {
  const slots = [];
  let cursor = 0;
  const useState = (initial) => {
    const index = cursor;
    cursor += 1;
    if (index >= slots.length) {
      // controls.expandedSlot 指定「展开状态」落在第几个 useState 槽位（PlansModule 的首槽是 hoverTip）。
      const expandedSlot = controls.expandedSlot ?? 0;
      const value = index === expandedSlot ? controls.expanded === true : (typeof initial === "function" ? initial() : initial);
      slots[index] = value;
    }
    const set = (next) => {
      const value = typeof next === "function" ? next(slots[index]) : next;
      slots[index] = value;
      controls.next = value;
    };
    return [slots[index], set];
  };
  return vm.createContext({
    Set,
    Number,
    Math,
    JSON,
    react: {
      Fragment: "fragment",
      useState,
      useRef: () => ({ current: null }),
      useEffect: () => undefined,
      createElement: (type, props, ...children) => ({
        type: typeof type === "string" ? type : type?.name ?? "Component",
        props: props ?? {},
        children,
      }),
    },
    ModuleHead: (props) => ({ type: "ModuleHead", props, children: [] }),
    useHoverCardLayout: () => ({ side: "start", gap: 22 }),
    useNativeSubagentItems: () => undefined,
    activityStatusIcon: (status, label) => ({ status, label }),
    activityTrailingIcon: () => null,
    HudHoverCard: () => null,
    hudHoverCardContent: () => null,
    formatSessionElapsed: () => "0 秒",
    hudAgoLabel: () => null,
    Icon: (props) => ({ type: "Icon", props, children: [] }),
    renderMarkdown: (text) => ({ type: "Markdown", props: {}, children: [String(text)] }),
    formatPlanTime: (time) => String(time),
    t: (key) => zh[key] ?? key,
    interpolate: (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? ""),
    // v0.22.0：计划清单的隐藏列表与「引用到输入框」依赖这些模块级工具。
    loadHiddenPlanIds: () => [],
    persistHiddenPlanIds: () => {},
    appendNoteQuoteToComposer: async () => ({ ok: true }),
    toast: () => {},
    ...extra,
  });
}

test("三个列表模块共用同一套折叠交互（产物阈值 5，计划与子代理仍为 3）", () => {
  // 结构断言：三个模块都走 previewListRows / listMoreButton；产物显式传 5，其余沿用 3。
  assert.match(source, /const LIST_PREVIEW_COUNT = 3;/);
  assert.match(source, /const OUTPUTS_PREVIEW_COUNT = 5;/);
  for (const name of ["OutputsModule", "PlansModule", "SubagentsModule"]) {
    const start = source.indexOf(`function ${name}(props) {`);
    assert.ok(start > 0, `找不到 ${name}`);
    // 截到下一个同级函数定义为止：模块变长后固定字数的窗口会漏掉靠后的调用。
    const next = source.indexOf("\n\t\t\tfunction ", start + 1);
    const slice = source.slice(start, next < 0 ? source.length : next);
    assert.match(slice, /previewListRows\(/, `${name} 应使用 previewListRows`);
    assert.match(slice, /listMoreButton\(/, `${name} 应使用 listMoreButton`);
    assert.match(slice, /react\.useState\(false\)/, `${name} 应维护折叠状态`);
  }
  const outputsStart = source.indexOf("function OutputsModule(props) {");
  const outputsSlice = source.slice(outputsStart, source.indexOf("\n\t\t\tfunction ", outputsStart + 1));
  assert.match(outputsSlice, /previewListRows\(files, expanded, OUTPUTS_PREVIEW_COUNT\)/);
  // 文案：三个模块各自的展开文案 + 共用的收起文案。
  for (const [key, zhText, enText] of [
    ["outputsExpandRest", "展开其余 {count} 个文件", "Show {count} more files"],
    ["plansExpandRest", "展开其余 {count} 条计划", "Show {count} more plans"],
    ["subagentsExpandRest", "展开其余 {count} 个子代理", "Show {count} more subagents"],
    ["listCollapse", "收起", "Collapse"],
  ]) {
    assert.equal(zh[key], zhText, `${key} 中文文案`);
    assert.equal(hudClient().dictionaries[0].en[key], enText, `${key} 英文文案`);
  }
});

test("子代理任务：超过 3 个默认只渲染 3 个，展开后全部渲染并可收起", () => {
  const entries = Array.from({ length: 5 }, (_, index) => ({
    id: `sa${index + 1}`,
    label: `subagent ${index + 1}`,
    depth: 1,
    createdAt: index * 1000,
    activity: index === 2 ? "running" : "done",
    status: index === 3 ? "failed" : "done",
  }));
  const byId = {};

  const controls = {};
  const context = makeSandbox(controls);
  vm.runInContext(
    `${extractConst("LIST_PREVIEW_COUNT")}\n${extractFunction("previewListRows")}\n${extractFunction("listMoreButton")}\n${extractFunction("hudStampValue")}\n${extractFunction("newestSubagentsFirst")}\n${extractFunction("subagentActivity")}\n${extractFunction("SubagentsModule")}\nthis.SubagentsModule = SubagentsModule;`,
    context,
  );

  const openedIds = [];
  const factoryCalls = [];
  const folded = context.SubagentsModule({
    entries, byId, fold: false, onOpen: (entry) => openedIds.push(entry.id), onFoldChange: () => {},
    renderFactorySlot: (name, props) => { factoryCalls.push({ name, props }); return {}; },
  });
  const visibleRows = buttonsOf(folded, "hud-subagent-row");
  assert.equal(visibleRows.length, 3, "折叠时只渲染 3 行");
  assert.deepEqual(visibleRows.map((row) => walk(row).find((node) => node.props?.className === "hud-activity-label").children[0]),
    ["subagent 5", "subagent 4", "subagent 3"], "创建时间倒序后取最新三条");
  assert.deepEqual(visibleRows.map((row) => row.children[0].status), ["done", "failed", "running"]);
  assert.deepEqual(entries.map((entry) => entry.id), ["sa1", "sa2", "sa3", "sa4", "sa5"], "排序不改写原快照");
  visibleRows[0].props.onClick();
  assert.deepEqual(openedIds, ["sa5"]);
  assert.ok(factoryCalls.every((call) => call.name === "conversation.session.panel.details"));
  const cards = walk(folded).filter((node) => node.type === "HudHoverCard");
  assert.equal(cards.length, 3);
  assert.ok(cards.every((card) => card.props.openDelayMs === 200));
  const more = buttonsOf(folded, "hud-list-more")[0];
  assert.ok(more, "超过 3 个时出现展开入口");
  assert.match(textOf(more), /展开其余 2 个子代理/);
  more.props.onClick();
  assert.equal(controls.next, true, "点击展开全部");

  const openControls = { expanded: true };
  const openContext = makeSandbox(openControls);
  vm.runInContext(
    `${extractConst("LIST_PREVIEW_COUNT")}\n${extractFunction("previewListRows")}\n${extractFunction("listMoreButton")}\n${extractFunction("hudStampValue")}\n${extractFunction("newestSubagentsFirst")}\n${extractFunction("subagentActivity")}\n${extractFunction("SubagentsModule")}\nthis.SubagentsModule = SubagentsModule;`,
    openContext,
  );
  const expanded = openContext.SubagentsModule({ entries, byId, fold: false, onOpen: () => {}, onFoldChange: () => {} });
  assert.equal(buttonsOf(expanded, "hud-subagent-row").length, 5, "展开后渲染全部行");
  const collapse = buttonsOf(expanded, "hud-list-more")[0];
  assert.match(textOf(collapse), /^收起$/);
  collapse.props.onClick();
  assert.equal(openControls.next, false, "点击收起");

  // 恰好 3 个：不出现入口。
  const small = openContext.SubagentsModule({ entries: entries.slice(0, 3), byId, fold: false, onOpen: () => {}, onFoldChange: () => {} });
  assert.equal(buttonsOf(small, "hud-list-more").length, 0);
});

test("子代理任务：旧会话缺少创建时间也按新到旧展示", () => {
  const newestFirst = vm.runInNewContext([
    extractFunction("hudStampValue"),
    extractFunction("newestSubagentsFirst"),
    "newestSubagentsFirst;",
  ].join("\n"));
  const entries = ["oldest", "old", "new", "newest"].map((id) => ({ id }));
  const ids = (rows) => Array.from(rows, ({ id }) => id);
  const expected = ["newest", "new", "old", "oldest"];
  assert.deepEqual(ids(newestFirst(entries, {}, new Map())), expected, "旧接口的目录顺序倒排");
  const times = new Map(entries.map((entry, index) => [entry.id, { time: (index + 1) * 1000 }]));
  assert.deepEqual(ids(newestFirst([entries[2], entries[0], entries[3], entries[1]], {}, times)), expected, "可用活动时间优先于旧接口顺序");
});

test("计划清单：超过 3 条默认只渲染 3 条，展开后全部渲染并可收起", () => {
  const plans = Array.from({ length: 5 }, (_, index) => ({
    id: `plan${index + 1}`,
    title: `plan ${index + 1}`,
    status: index === 0 ? "approved" : "pending",
    time: null,
    plan: "body",
  }));

  // PlansModule 的 useState 依次是 hoverTip 和 expanded。
  const controls = { expandedSlot: 1 };
  const context = makeSandbox(controls, {
    planStatusMeta: () => ({ kind: "pending", label: "待审批" }),
  });
  vm.runInContext(
    `${extractConst("LIST_PREVIEW_COUNT")}\n${extractFunction("previewListRows")}\n${extractFunction("listMoreButton")}\n${extractFunction("PlansModule")}\nthis.PlansModule = PlansModule;`,
    context,
  );

  const folded = context.PlansModule({ sessionId: "s1", plans, fold: false, onOpen: () => {}, onFoldChange: () => {} });
  assert.equal(buttonsOf(folded, "hud-plan-row").length, 3, "折叠时只渲染 3 行");
  const more = buttonsOf(folded, "hud-list-more")[0];
  assert.match(textOf(more), /展开其余 2 条计划/);
  assert.ok(walk(folded).every((node) => node.props?.className !== "hud-git-summary"), "预览列表下方不再显示状态汇总");
  more.props.onClick();
  assert.equal(controls.next, true, "点击展开全部");

  const openControls = { expanded: true, expandedSlot: 1 };
  const openContext = makeSandbox(openControls, {
    planStatusMeta: () => ({ kind: "pending", label: "待审批" }),
  });
  vm.runInContext(
    `${extractConst("LIST_PREVIEW_COUNT")}\n${extractFunction("previewListRows")}\n${extractFunction("listMoreButton")}\n${extractFunction("PlansModule")}\nthis.PlansModule = PlansModule;`,
    openContext,
  );
  const expanded = openContext.PlansModule({ sessionId: "s1", plans, fold: false, onOpen: () => {}, onFoldChange: () => {} });
  assert.equal(buttonsOf(expanded, "hud-plan-row").length, 5, "展开后渲染全部行");
  const collapse = buttonsOf(expanded, "hud-list-more")[0];
  assert.match(textOf(collapse), /^收起$/);
  assert.ok(walk(expanded).every((node) => node.props?.className !== "hud-git-summary"), "展开列表下方不再显示状态汇总");
  collapse.props.onClick();
  assert.equal(openControls.next, false, "点击收起");
});
