// dsh-awesome-hud — v0.26.0：任务模块兼容官方时间线插件（@deepseek-ai/dsh-timeline）。
// 覆盖：timeline 会话投影读面、状态/层级派生、活动树选择、todo 回退、渲染、隐藏规则与订阅缓存。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import {
  clientSource as source,
  extractConst,
  extractFunction,
  hudClient,
  moduleOf,
} from "./helpers/client-harness.mjs";

const { zh, en } = hudClient().dictionaries[0];
const plain = (value) => JSON.parse(JSON.stringify(value));
const walk = (node) => {
  if (node === null || node === undefined) return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  if (typeof node !== "object") return [node];
  return [node, ...(node.children ?? []).flatMap(walk)];
};
const textOf = (node) => walk(node).filter((child) => typeof child === "string" || typeof child === "number").join("");
const rowsOf = (node) => walk(node).filter((child) => child.props?.className === "hud-task-row");
const nameOf = (row) => textOf(walk(row).find((child) => child.props?.className === "hud-task-name"));
const chipOf = (row) => walk(row).find((child) => child.props?.className === "hud-chip");
const summaryLines = (node) => walk(node)
  .filter((child) => typeof child.props?.className === "string" && child.props.className.split(" ").includes("hud-git-summary"))
  .map(textOf);

/** 抽取纯函数并在独立 realm 中运行（与现有测试相同的做法）。 */
function loadTimelinePure() {
  const context = vm.createContext({});
  vm.runInContext(
    [
      extractFunction("timelineTaskStatusOf"),
      extractFunction("timelineMeasureOf"),
      extractFunction("formatTimelineProgress"),
      extractFunction("timelineRowsOf"),
      extractFunction("timelineTaskSourceOf"),
      extractFunction("selectTaskView"),
    ].join("\n")
      + "\nthis.api = { timelineTaskStatusOf, timelineMeasureOf, formatTimelineProgress, timelineRowsOf, timelineTaskSourceOf, selectTaskView };",
    context,
  );
  return context.api;
}
const pure = loadTimelinePure();

/** 用真实 TasksModule 实现跑渲染，只注入最小依赖。 */
function loadTasksModule(initial = [false, false]) {
  const controls = { toggles: [] };
  const states = [...initial];
  const context = vm.createContext({
    Set, Number, Math,
    react: {
      useState: () => {
        const value = states.length > 0 ? states.shift() : false;
        return [value, (next) => { controls.toggles.push(next); }];
      },
      createElement: (type, props, ...children) => ({
        type: typeof type === "string" ? type : type?.name ?? "Component",
        props: props ?? {},
        children,
      }),
    },
    ModuleHead: (props) => ({ type: "ModuleHead", props, children: [] }),
    Icon: (props) => ({ type: "Icon", props, children: [] }),
    ActivityStatusGlyph: (props) => ({ type: "ActivityStatusGlyph", props, children: [] }),
    officialControl: (name) => name === "StateDot" ? "StateDot" : null,
    officialIcon: () => null,
    t: (key) => zh[key] ?? key,
    interpolate: (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? ""),
  });
  vm.runInContext(
    `${extractFunction("splitCompleted")}\n${extractFunction("listMoreButton")}\n${extractFunction("formatTimelineProgress")}\n${extractFunction("taskStatusIcon")}\n${extractFunction("TasksModule")}\nthis.TasksModule = TasksModule;`,
    context,
  );
  return { TasksModule: context.TasksModule, controls };
}

/** 构造一个可读、可切换快照、可记录订阅的 timeline 投影面。 */
function timelineFace(initialView) {
  let view = initialView;
  const listeners = new Set();
  const face = {
    subscribeCount: 0,
    getSnapshot: () => view,
    subscribe: (listener) => {
      face.subscribeCount += 1;
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set: (next) => { view = next; },
    listeners,
  };
  return face;
}

/** 挂载真实 HUD 面板，绑定当前会话的 timeline 读面与事件窗口。 */
function mountPanel({ timelineView, todos = [], extraServices = {}, face } = {}) {
  const session = { cwd: "/work/timeline", updatedAt: 1, running: true, projectionValues: { todos } };
  const readable = face ?? timelineFace(timelineView);
  let entries = [];
  const client = hudClient({
    current: "s1",
    state: { current: "s1", byId: { s1: session } },
    workspaces: [{ path: "/work/timeline", title: "Timeline", sessionIds: ["s1"] }],
    extraServices,
  });
  client.services.sessions.binding = (id) => id !== "s1" ? undefined : ({
    eventSource: { getSnapshot: () => ({ entries }), subscribe: () => () => {} },
    session: { projections: { faceOf: (key) => key === "timeline" ? readable : undefined } },
  });
  return {
    client,
    session,
    face: readable,
    setEntries: (next) => { entries = next; },
  };
}

const start = { type: "event", event: { type: "turn/start" } };
const end = (kind) => ({ type: "event", event: { type: "turn/end", data: { reason: { kind } } } });

function tree(id, title, tasks) {
  return { id, title, tasks };
}

test("timelineRowsOf：按 parent 先序展平，过滤 retired/未知/非法，孤儿安全降级", () => {
  const rows = pure.timelineRowsOf([
    { id: "root", parent: null, title: "根", status: "active" },
    { id: "child-b", parent: "root", title: "子B", status: "blocked" },
    { id: "child-a", parent: "root", title: "子A", status: "done" },
    { id: "grand", parent: "child-a", title: "孙", status: "pending" },
    { id: "retired", parent: "root", title: "已移除", status: "retired" },
    { id: "unknown", parent: "root", title: "未知", status: "mystery" },
    { id: "orphan", parent: "missing", title: "孤儿", status: "paused" },
    null,
    "bad",
    { id: "root", parent: null, title: "重复", status: "done" },
  ]);
  assert.deepEqual(plain(rows), [
    { id: "root", content: "根", status: "in_progress", depth: 0 },
    { id: "child-b", content: "子B", status: "blocked", depth: 1 },
    { id: "child-a", content: "子A", status: "completed", depth: 1 },
    { id: "grand", content: "孙", status: "pending", depth: 2 },
    { id: "orphan", content: "孤儿", status: "paused", depth: 0 },
  ]);
  assert.deepEqual(plain(pure.timelineRowsOf(null)), []);
});

test("timelineRowsOf：成环任务每行只出现一次，缩进深度封顶", () => {
  const cyclic = pure.timelineRowsOf([
    { id: "a", parent: "b", title: "A", status: "active" },
    { id: "b", parent: "a", title: "B", status: "pending" },
    { id: "c", parent: "c", title: "C", status: "blocked" },
    { id: "d", parent: "a", title: "D", status: "done" },
  ]);
  const ids = plain(cyclic).map((row) => row.id);
  assert.deepEqual(ids, ["a", "b", "d", "c"]);
  assert.equal(new Set(ids).size, ids.length, "成环任务不能重复出现");

  const chain = Array.from({ length: 12 }, (_, index) => ({
    id: `n${index}`,
    parent: index === 0 ? null : `n${index - 1}`,
    title: `节点${index}`,
    status: "pending",
  }));
  const flat = plain(pure.timelineRowsOf(chain));
  assert.equal(flat.length, 12);
  assert.equal(flat[0].depth, 0);
  assert.equal(flat[11].depth, 8, "缩进最多 8 级");
});

test("timelineTaskSourceOf：选 activeTreeId，缺失/无效时回退第一棵有可见任务的树", () => {
  const first = tree("t1", "第一棵", [{ id: "a", parent: null, title: "A", status: "done" }]);
  const second = tree("t2", "第二棵", [{ id: "b", parent: null, title: "B", status: "active" }]);
  const picked = pure.timelineTaskSourceOf({ trees: [first, second], activeTreeId: "t2" });
  assert.equal(picked.treeId, "t2");
  assert.equal(picked.treeTitle, "第二棵");
  assert.equal(picked.source, "timeline");
  assert.equal(picked.allDone, false);
  assert.equal(picked.progressStatus, "active");
  assert.equal(picked.progress, 0);
  assert.equal(picked.progressParts.active, 1);

  const fallback = pure.timelineTaskSourceOf({
    trees: [
      tree("empty", "空树", [{ id: "r", parent: null, title: "移除", status: "retired" }]),
      first,
    ],
    activeTreeId: "missing",
  });
  assert.equal(fallback.treeId, "t1");
  assert.equal(fallback.allDone, true);
  assert.equal(fallback.progressStatus, "done");
  assert.equal(fallback.progress, 1);

  assert.equal(pure.timelineTaskSourceOf(null), null);
  assert.equal(pure.timelineTaskSourceOf({ trees: [] }), null);
  assert.equal(pure.timelineTaskSourceOf({ trees: [tree("x", "X", [{ id: "r", parent: null, title: "R", status: "retired" }])] }), null);
});

test("timelineMeasureOf：复刻官方加权进度/状态/分段，叶子取 done 比例，分组忽略自身 done", () => {
  const overall = pure.timelineMeasureOf([
    { id: "root", parent: null, title: "根", status: "active", timeShare: 1, done: [0, 1] },
    { id: "a", parent: "root", title: "A", status: "done", timeShare: 3, done: [1, 1] },
    { id: "b", parent: "root", title: "B", status: "active", timeShare: 1, done: [1, 2] },
    { id: "c", parent: "root", title: "C", status: "pending", timeShare: 1, done: [0, 1] },
  ]);
  assert.equal(overall.status, "active");
  assert.ok(Math.abs(overall.progress - 0.7) < 1e-9, "按同级最大权重归一：(3*1 + 1*0.5 + 1*0) / 5 = 0.7");
  assert.ok(Math.abs(overall.parts.done - 0.7) < 1e-9);
  assert.ok(Math.abs(overall.parts.active - 0.1) < 1e-9);
  assert.ok(Math.abs(overall.parts.pending - 0.2) < 1e-9);
  assert.equal(overall.parts.blocked, 0);

  const top = pure.timelineMeasureOf([
    { id: "a", parent: null, title: "A", status: "done", timeShare: 3, done: [1, 1] },
    { id: "b", parent: null, title: "B", status: "pending", timeShare: 1, done: [0, 1] },
  ]);
  assert.equal(top.status, "pending", "没有 active 的未完成任务，整体状态归为 pending");
  assert.equal(top.progress, 0.75);
  assert.equal(top.parts.done, 0.75);
  assert.equal(top.parts.pending, 0.25);

  const capped = pure.timelineMeasureOf([
    { id: "a", parent: null, title: "A", status: "active", done: [9999, 10000] },
  ]);
  assert.equal(capped.progress, 0.9999, "未完成时封顶 0.9999");
  const allDone = pure.timelineMeasureOf([
    { id: "a", parent: null, title: "A", status: "done", done: [1, 1] },
  ]);
  assert.equal(allDone.progress, 1);
  assert.equal(allDone.status, "done");
  assert.equal(pure.timelineMeasureOf([]), null);
});

test("formatTimelineProgress：两位小数且未完成最多 99.99%", () => {
  assert.equal(pure.formatTimelineProgress(0), "0.00");
  assert.equal(pure.formatTimelineProgress(0.7), "70.00");
  assert.equal(pure.formatTimelineProgress(1), "100.00");
  assert.equal(pure.formatTimelineProgress(0.99999), "99.99");
  assert.equal(pure.formatTimelineProgress(Number.NaN), "0.00");
});

test("selectTaskView：时间线有可见任务时优先；否则沿用现有 todo", () => {
  const timeline = {
    source: "timeline", treeId: "t", treeTitle: "Tree", total: 1, allDone: false,
    rows: [{ id: "t", content: "时间线任务", status: "active", depth: 0 }],
  };
  const chosen = pure.selectTaskView([{ content: "旧待办", status: "pending" }], timeline);
  assert.equal(chosen.source, "timeline");
  assert.equal(chosen.rows[0].content, "时间线任务");

  const fallback = pure.selectTaskView([{ content: "完成项", status: "completed" }], null);
  assert.equal(fallback.source, "todo");
  assert.equal(fallback.rows.length, 1);
  assert.equal(fallback.allDone, true);

  const emptyTimeline = pure.selectTaskView([{ content: "待办", status: "pending" }], { rows: [] });
  assert.equal(emptyTimeline.source, "todo");
  assert.equal(emptyTimeline.allDone, false);

  const empty = pure.selectTaskView([], null);
  assert.equal(empty.source, "todo");
  assert.equal(empty.rows.length, 0);
});

test("TasksModule：时间线层级、暂停/阻塞标签、计数与树标题", () => {
  const { TasksModule } = loadTasksModule();
  const rows = [
    { id: "a", content: "根任务", status: "in_progress", depth: 0 },
    { id: "b", content: "子任务A", status: "completed", depth: 1 },
    { id: "c", content: "子任务B", status: "blocked", depth: 1 },
    { id: "d", content: "子任务C", status: "paused", depth: 2 },
    { id: "e", content: "待开始", status: "pending", depth: 1 },
  ];
  const rendered = TasksModule({
    todos: rows, taskSource: "timeline", treeTitle: "交付验收",
    progress: 0.7, progressStatus: "active",
    progressParts: { done: 0.7, active: 0.1, pending: 0.2, blocked: 0 },
    fold: false, onFoldChange: () => {},
  });
  const renderedRows = rowsOf(rendered);
  assert.deepEqual(renderedRows.map(nameOf), ["根任务", "子任务B", "子任务C", "待开始"], "已完成项默认折叠在下方");
  assert.equal(renderedRows[2].props.style.marginInlineStart, "28px", "按 depth 缩进");
  assert.equal(renderedRows[2].props["data-status"], "paused");
  assert.equal(renderedRows[0].props.style, undefined, "根任务不缩进");

  const blockedChip = chipOf(renderedRows[1]);
  assert.equal(blockedChip.props["data-kind"], "pending");
  assert.equal(textOf(blockedChip), "已阻塞");
  const pausedChip = chipOf(renderedRows[2]);
  assert.equal(pausedChip.props["data-kind"], "warn");
  assert.equal(textOf(pausedChip), "已暂停");
  assert.equal(chipOf(renderedRows[0]), undefined);

  const blockedIcon = walk(renderedRows[1]).find((child) => child.props?.className === "hud-task-icon");
  assert.equal(blockedIcon.props["aria-label"], "已阻塞");
  const stateDot = walk(blockedIcon)[1];
  assert.equal(stateDot.type, "StateDot");
  assert.equal(stateDot.props.state, "warning");

  const head = walk(rendered).find((child) => child.type === "ModuleHead");
  assert.equal(head.props.countText, "1/5");
  assert.deepEqual(summaryLines(rendered), ["交付验收", "1 已完成 · 1 进行中 · 1 待处理 · 1 已阻塞 · 1 已暂停"]);

  const progressRow = walk(rendered).find((child) => child.props?.className === "hud-task-progress-row");
  assert.ok(progressRow, "时间线任务应显示进度条行");
  const bar = walk(progressRow).find((child) => child.props?.className === "hud-task-progress");
  assert.equal(bar.props.role, "progressbar");
  assert.equal(bar.props["aria-label"], "任务进度");
  assert.equal(bar.props["data-status"], "active");
  assert.equal(bar.props["aria-valuenow"], 70);
  assert.equal(bar.props["aria-valuetext"], "70.00%");
  const partOf = (state) => walk(bar).find((child) => child.props?.["data-part"] === state);
  assert.ok(Math.abs(Number.parseFloat(partOf("done").props.style.width) - 70) < 1e-9);
  assert.ok(Math.abs(Number.parseFloat(partOf("active").props.style.width) - 10) < 1e-9);
  assert.ok(Math.abs(Number.parseFloat(partOf("pending").props.style.width) - 20) < 1e-9);
  assert.equal(partOf("blocked").props.style.width, "0%");
  const flow = walk(bar).find((child) => child.props?.className === "hud-task-progress-flow");
  assert.equal(flow.props["data-flow"], true);
  assert.ok(Math.abs(Number.parseFloat(flow.props.style.width) - 80) < 1e-9);
  const percent = walk(progressRow).find((child) => child.props?.className === "hud-task-progress-percent");
  assert.equal(textOf(percent), "70.00%");

  assert.equal(walk(rendered).find((child) => textOf(child) === "打开时间线"), undefined, "任务模块不提供额外打开入口");
});

test("TasksModule：时间线未完成项超过 10 条折叠，todo 路径保持原样", () => {
  const rows = Array.from({ length: 12 }, (_, index) => ({
    id: `n${index}`, content: `任务${index}`, status: "pending", depth: 0,
  }));
  const collapsed = loadTasksModule([false, false]).TasksModule({
    todos: rows, taskSource: "timeline", treeTitle: "长树", fold: false, onFoldChange: () => {},
  });
  assert.equal(rowsOf(collapsed).length, 10, "默认只显示前 10 条未完成任务");
  const expand = walk(collapsed).find((child) => child.props?.className === "hud-list-more");
  assert.equal(textOf(expand), "展开其余 2 个任务");

  const expanded = loadTasksModule([false, true]).TasksModule({
    todos: rows, taskSource: "timeline", treeTitle: "长树", fold: false, onFoldChange: () => {},
  });
  assert.equal(rowsOf(expanded).length, 12, "展开后显示全部未完成任务");
  const collapse = walk(expanded).find((child) => child.props?.className === "hud-list-more");
  assert.equal(textOf(collapse), "收起");

  const todo = loadTasksModule([false, false]).TasksModule({
    todos: rows, fold: false, onFoldChange: () => {},
  });
  assert.equal(rowsOf(todo).length, 12, "todo 任务源不启用 10 条折叠");
  assert.equal(walk(todo).find((child) => child.props?.className === "hud-list-more"), undefined);
  assert.equal(walk(todo).find((child) => child.props?.className === "hud-task-progress-row"), undefined, "todo 任务源不显示时间线进度条");
});

test("TasksModule：展开已完成组仍可查看，todo 结构不受影响", () => {
  const rows = [
    { id: "a", content: "进行中", status: "in_progress", depth: 1 },
    { id: "b", content: "已完成", status: "completed", depth: 2 },
  ];
  const expanded = loadTasksModule([true, false]).TasksModule({
    todos: rows, taskSource: "timeline", treeTitle: "T", fold: false, onFoldChange: () => {},
  });
  const rendered = rowsOf(expanded);
  assert.deepEqual(rendered.map(nameOf), ["进行中", "已完成"]);
  assert.equal(rendered[1].props["data-done"], true);
  assert.equal(rendered[1].props.style.marginInlineStart, "28px");
});

/** 以固定 cacheRef 模拟同一组件跨渲染保留的 ref；useCallback 直接透传。 */
function makeTimelineHook() {
  const state = { ref: null, captured: null };
  const react = {
    useRef: (init) => {
      if (state.ref === null) state.ref = { current: init };
      return state.ref;
    },
    useCallback: (fn) => fn,
    useSyncExternalStore: (subscribe, getSnapshot) => {
      state.captured = { subscribe, getSnapshot };
      return getSnapshot();
    },
  };
  const context = vm.createContext({ react, Set, Number, Math });
  vm.runInContext(
    [
      "timelineTaskStatusOf", "timelineMeasureOf", "timelineRowsOf", "timelineTaskSourceOf", "timelineProjectionFace", "useTimelineTasks",
    ].map(extractFunction).join("\n") + "\nthis.api = { useTimelineTasks };",
    context,
  );
  return { state, use: (service, sessionId) => context.api.useTimelineTasks(service, sessionId) };
}

test("useTimelineTasks：只订阅 faceOf('timeline')；报告/讨论更新复用任务源，树变化才重算", () => {
  const t1 = tree("t1", "旧树", [{ id: "a", parent: null, title: "A", status: "done" }]);
  const t2 = tree("t2", "当前", [{ id: "b", parent: null, title: "B", status: "active" }]);
  const trees = [t1, t2];
  const face = timelineFace({ trees, activeTreeId: "t2", reports: [], annotations: [] });
  const calls = [];
  const service = {
    binding: (id) => {
      calls.push(["binding", id]);
      return { session: { projections: { faceOf: (key) => { calls.push(["faceOf", key]); return face; } } } };
    },
  };
  const hook = makeTimelineHook();
  const first = hook.use(service, "s1");
  assert.deepEqual(calls, [["binding", "s1"], ["faceOf", "timeline"]]);
  assert.equal(first.treeId, "t2");
  assert.equal(first.rows[0].content, "B");

  const firstSnapshot = hook.state.captured.getSnapshot();
  face.set({ trees, activeTreeId: "t2", reports: [{ id: "r" }], annotations: [{ id: "n" }] });
  const afterReports = hook.state.captured.getSnapshot();
  assert.equal(afterReports, firstSnapshot, "仅报告/讨论变化应复用同一任务源引用");

  face.set({ trees, activeTreeId: "t1", reports: [], annotations: [] });
  const afterSelect = hook.state.captured.getSnapshot();
  assert.notEqual(afterSelect, firstSnapshot, "activeTreeId 变化应重新派生");
  assert.equal(afterSelect.treeId, "t1");

  face.set({ trees: [{ ...t2, tasks: [...t2.tasks] }], activeTreeId: "t1", reports: [], annotations: [] });
  assert.notEqual(hook.state.captured.getSnapshot().rows[0], afterSelect.rows[0], "任务数组变化应重新派生");

  const listener = () => {};
  const unsubscribe = hook.state.captured.subscribe(listener);
  assert.equal(face.subscribeCount, 1);
  assert.equal(face.listeners.size, 1);
  unsubscribe();
  assert.equal(face.listeners.size, 0);
});

test("useTimelineTasks：无 binding、无 timeline 面、读取抛错时安全返回 null", () => {
  const noBinding = makeTimelineHook();
  assert.equal(noBinding.use({}, "s1"), null, "sessions 服务无 binding 时返回 null");
  assert.equal(noBinding.use({ binding: () => undefined }, "s1"), null, "未绑定时返回 null");

  const noFace = makeTimelineHook();
  assert.equal(noFace.use({ binding: () => ({ session: { projections: { faceOf: () => undefined } } }) }, "s1"), null);

  const throwing = makeTimelineHook();
  assert.equal(throwing.use({
    binding: () => ({ session: { projections: { faceOf: () => ({ getSnapshot: () => { throw new Error("gone"); }, subscribe: () => () => {} }) } } }),
  }, "s1"), null, "快照读取抛错时不应冒泡");

  const badFace = makeTimelineHook();
  assert.equal(badFace.use({ binding: () => ({ session: { projections: { faceOf: () => ({}) } } }) }, "s1"), null, "形状不完整的面被忽略");
});

test("HudPanel：时间线投影优先于旧 todos，活动树任务传入任务模块", () => {
  const view = {
    trees: [
      tree("t1", "旧树", [{ id: "o", parent: null, title: "旧任务", status: "done" }]),
      tree("t2", "当前计划", [
        { id: "a", parent: null, title: "根", status: "active" },
        { id: "b", parent: "a", title: "子", status: "paused" },
      ]),
    ],
    activeTreeId: "t2",
    reports: [],
    annotations: [],
    error: null,
  };
  const { client } = mountPanel({ timelineView: view, todos: [{ content: "旧待办", status: "pending" }] });
  const tasks = moduleOf(client.panel(), "TasksModule");
  assert.ok(tasks, "时间线有任务时应渲染任务模块");
  assert.equal(tasks.props.taskSource, "timeline");
  assert.equal(tasks.props.treeTitle, "当前计划");
  assert.equal(tasks.props.progressStatus, "paused", "分组状态由子任务派生，进度与状态一并传入模块");
  assert.equal(tasks.props.progress, 0);
  assert.equal(tasks.props.progressParts.pending, 1);
  assert.deepEqual(plain(Array.from(tasks.props.todos, (row) => ({
    id: row.id, content: row.content, status: row.status, depth: row.depth,
  }))), [
    { id: "a", content: "根", status: "in_progress", depth: 0 },
    { id: "b", content: "子", status: "paused", depth: 1 },
  ]);
  assert.equal(tasks.props.todos.some((row) => row.content === "旧待办"), false, "时间线优先时不混入旧 todo");
});

test("HudPanel：时间线任务模块插入或移除时，其余滚动区模块保留身份", () => {
  const { client, face } = mountPanel({ timelineView: { trees: [], activeTreeId: null } });
  const moduleKeys = (panel) => {
    const body = walk(panel).find((node) => node.props?.className === "hud-panel-body");
    return new Map(body.children[0].map((node) => [node.type, node.props.key]));
  };
  const withoutTasks = moduleKeys(client.panel());
  face.set({
    trees: [tree("t", "计划", [{ id: "a", parent: null, title: "任务", status: "active" }])],
    activeTreeId: "t",
  });
  const withTasks = moduleKeys(client.panel());
  assert.equal(withTasks.size, withoutTasks.size + 1);
  assert.equal(new Set(withTasks.values()).size, withTasks.size, "每个模块都应具有唯一键");
  for (const [module, key] of withoutTasks) {
    assert.equal(typeof key, "string", module.name);
    assert.equal(withTasks.get(module), key, module.name);
  }
});

test("HudPanel：无 timeline 数据、只有 retired、结构非法或读面缺失时回退 todos", () => {
  const cases = [
    null,
    { trees: [], activeTreeId: null },
    { trees: [tree("t", "T", [{ id: "r", parent: null, title: "移除", status: "retired" }])], activeTreeId: "t" },
    { trees: "broken", activeTreeId: null },
  ];
  for (const view of cases) {
    const { client } = mountPanel({ timelineView: view, todos: [{ content: "旧待办", status: "pending" }] });
    const tasks = moduleOf(client.panel(), "TasksModule");
    assert.ok(tasks, `回退 todo 后应显示任务模块（case ${JSON.stringify(view)}）`);
    assert.equal(tasks.props.taskSource, "todo");
    assert.equal(tasks.props.todos[0].content, "旧待办");
  }

  // 读面不存在：只有 todo。
  const session = { cwd: "/work/timeline", updatedAt: 1, running: true, projectionValues: { todos: [{ content: "旧待办", status: "pending" }] } };
  const client = hudClient({
    current: "s1",
    state: { current: "s1", byId: { s1: session } },
    workspaces: [{ path: "/work/timeline", title: "Timeline", sessionIds: ["s1"] }],
  });
  client.services.sessions.binding = () => ({ eventSource: { getSnapshot: () => ({ entries: [] }) } });
  const tasks = moduleOf(client.panel(), "TasksModule");
  assert.equal(tasks.props.taskSource, "todo");
  assert.equal(tasks.props.todos[0].content, "旧待办");
});

test("HudPanel：时间线全部完成且本轮正常结束时隐藏，暂停/阻塞或运行中保留", () => {
  const doneView = {
    trees: [tree("t1", "T", [{ id: "a", parent: null, title: "A", status: "done" }])],
    activeTreeId: "t1",
  };
  const { client, session, face, setEntries } = mountPanel({
    timelineView: doneView,
    todos: [{ content: "旧待办仍在", status: "pending" }],
  });
  const visible = () => Boolean(moduleOf(client.panel(), "TasksModule"));
  assert.equal(visible(), true, "运行中即使时间线任务已完成也保留模块");

  setEntries([start, end("completed")]);
  session.running = false;
  assert.equal(visible(), false, "本轮正常结束且时间线可见任务全部完成时隐藏（旧 todo 不参与）");

  const pausedView = {
    trees: [tree("t1", "T", [
      { id: "a", parent: null, title: "A", status: "done" },
      { id: "b", parent: null, title: "B", status: "paused" },
    ])],
    activeTreeId: "t1",
  };
  face.set(pausedView);
  assert.equal(visible(), true, "时间线仍有暂停任务时保留模块");

  const blockedView = {
    trees: [tree("t1", "T", [{ id: "b", parent: null, title: "B", status: "blocked" }])],
    activeTreeId: "t1",
  };
  face.set(blockedView);
  session.running = true;
  setEntries([start]);
  assert.equal(visible(), true, "运行中/阻塞任务保留模块");
});

test("来源守卫：只经逐键投影读面读取 timeline，不依赖列表 summary 或官方包源码", () => {
  assert.ok(source.includes('faceOf?.("timeline")'), "必须经 faceOf('timeline') 读取投影");
  assert.equal(source.includes("projectionValues.timeline"), false, "不得依赖列表 summary 的 timeline 值");
  assert.equal(source.includes("@deepseek-ai/dsh-timeline"), false, "不得 import 官方时间线包源码");
});

test("HudPanel：上一轮的时间线内容保持隐藏，本轮创建或更新任务时恢复", () => {
  const turnStart = (time) => ({ type: "event", event: { type: "turn/start", time } });
  const turnEnd = (kind, time) => ({ type: "event", event: { ...end(kind).event, time } });
  const doneTree = {
    id: "old", title: "上一轮", createdAt: 110, lastTaskUpdate: 140,
    tasks: [{ id: "old-task", title: "旧任务", status: "done", updatedAt: 140 }],
  };
  const oldView = { trees: [doneTree], activeTreeId: doneTree.id };
  const { client, session, face, setEntries } = mountPanel({
    timelineView: oldView,
    todos: [{ content: "旧待办", status: "pending" }],
  });
  const tasks = () => moduleOf(client.panel(), "TasksModule");
  const firstStart = turnStart(100);
  const firstEnd = turnEnd("completed", 150);
  const secondStart = turnStart(200);
  setEntries([firstStart]);
  assert.equal(tasks().props.todos[0].content, "旧任务", "本轮达到 100% 时仍在展示");
  setEntries([firstStart, firstEnd]);
  session.running = false;
  assert.equal(Boolean(tasks()), false);
  session.running = true;
  assert.equal(Boolean(tasks()), false, "运行状态先到达时仍隐藏已完成的上一轮");
  setEntries([firstStart, firstEnd, secondStart]);
  assert.equal(Boolean(tasks()), false, "新回合开始时不显示残留内容");
  face.set({ ...oldView, reports: [{ id: "report" }] });
  assert.equal(Boolean(tasks()), false, "新增报告不会唤回残留内容");

  const resumed = {
    ...doneTree,
    tasks: [...doneTree.tasks, { id: "resumed", title: "续做任务", status: "active", updatedAt: 210 }],
  };
  face.set({ ...oldView, trees: [resumed] });
  assert.equal(tasks().props.todos.at(-1).content, "续做任务", "本轮更新同一棵树也可恢复");
  setEntries([firstStart, firstEnd, secondStart, turnEnd("interrupted", 215)]);
  session.running = false;
  assert.equal(tasks().props.todos.at(-1).content, "续做任务", "本轮任务中断时继续显示");

  const thirdStart = turnStart(220);
  setEntries([thirdStart]);
  session.running = true;
  assert.equal(Boolean(tasks()), false, "上轮中断的任务也不在新回合中冒出");
  const fresh = { id: "new", title: "本轮", createdAt: 225, tasks: [] };
  face.set({ trees: [resumed, fresh], activeTreeId: fresh.id });
  assert.equal(Boolean(tasks()), false, "仅建空树时仍不显示旧任务");
  const newTree = { ...fresh, tasks: [{ id: "new-task", title: "新任务", status: "active", updatedAt: 230 }] };
  face.set({ trees: [resumed, newTree], activeTreeId: newTree.id });
  assert.equal(tasks().props.todos[0].content, "新任务");
});

test("页面内容：说明页包含时间线来源与进度条说明，更新日志包含时间线兼容条目", () => {
  const sections = vm.runInNewContext(`${extractConst("GUIDE_SECTIONS")}\nGUIDE_SECTIONS;`);
  const tasks = [...sections].find((section) => String(section.key) === "tasks");
  const items = Array.from(tasks.groups[0].items, String);
  assert.ok(items.includes("guideTasksSource"), "说明页任务模块应包含时间线来源说明");
  assert.ok(items.includes("guideTasksProgress"), "说明页任务模块应包含进度条说明");
  assert.match(zh.guideTasksSource, /时间线/);
  assert.match(zh.guideTasksProgress, /进度条/);
  assert.match(en.guideTasksSource, /Timeline/);
  assert.match(en.guideTasksProgress, /Progress/);

  const entries = vm.runInNewContext(`${extractConst("CHANGELOG_ENTRIES")}\nCHANGELOG_ENTRIES;`);
  const timelineRelease = entries.find((entry) => entry.version === "v0.25.9");
  const itemsOf = (title) => Array.from(timelineRelease.groups.find((group) => group.title === title)?.items ?? [], String);
  assert.ok(itemsOf("changelogGroupFeature").includes("changelog0259Timeline"), "更新日志新增功能应包含时间线兼容");
  assert.ok(!itemsOf("changelogGroupUi").includes("changelog0259TimelineProgress"), "更新日志 UI 调整不再包含时间线进度条条目");
  assert.match(zh.changelog0259Timeline, /时间线/);
  assert.match(en.changelog0259Timeline, /Timeline/);
});
