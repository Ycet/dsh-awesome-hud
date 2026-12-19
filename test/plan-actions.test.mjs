// dsh-awesome-hud — v0.23.0：计划清单行的悬浮操作栏只保留 @（引用到输入框）。
//  1) @ 按钮把计划全文交给 appendNoteQuoteToComposer，成功静默、失败按 reason 提示。
//  2) 每行只有一个按钮：删除/二次确认/按会话隐藏的整条链路已移除。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import {
  clientSource as source,
  extractConst,
  extractFunction,
  hudClient,
  moduleOf,
  settled,
} from "./helpers/client-harness.mjs";

const { zh } = hudClient().dictionaries[0];

const nodes = (tree) => {
  const list = [];
  const visit = (node) => {
    if (node === null || node === undefined) return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (typeof node !== "object") return;
    list.push(node);
    (node.children ?? []).forEach(visit);
  };
  visit(tree);
  return list;
};
const byClass = (tree, className) => nodes(tree).filter((node) => node.props?.className === className);
const buttonsWith = (tree, label) => nodes(tree).filter((node) => node.type === "button" && (node.props?.["aria-label"] === label || node.props?.title === label));

/** 顺序槽位式 useState：PlansModule 的槽位依次是 hoverTip / expanded。 */
function makeWorld(options = {}) {
  const slots = [];
  let cursor = 0;
  const calls = { quote: [], toast: [] };
  const context = vm.createContext({
    Set,
    Number,
    Math,
    JSON,
    Array,
    String,
    react: {
      Fragment: "fragment",
      useState: (initial) => {
        const index = cursor;
        cursor += 1;
        if (index >= slots.length) slots[index] = typeof initial === "function" ? initial() : initial;
        const set = (next) => {
          const value = typeof next === "function" ? next(slots[index]) : next;
          slots[index] = value;
        };
        return [slots[index], set];
      },
      useRef: () => ({ current: null }),
      useEffect: () => undefined,
      createElement: (type, props, ...children) => ({
        type: typeof type === "string" ? type : type?.name ?? "Component",
        props: props ?? {},
        children,
      }),
    },
    ModuleHead: (props) => ({ type: "ModuleHead", props, children: [] }),
    Icon: (props) => ({ type: "Icon", props, children: [] }),
    renderMarkdown: (text) => ({ type: "Markdown", props: {}, children: [String(text)] }),
    formatPlanTime: (time) => String(time),
    ActivityStatusGlyph: () => null,
    officialIcon: (name) => name,
    t: (key) => zh[key] ?? key,
    interpolate: (template, values) => String(template).replace(/\{(\w+)\}/gu, (_, key) => values[key] ?? ""),
    toast: (message) => calls.toast.push(message),
    appendNoteQuoteToComposer: async (...args) => {
      calls.quote.push(args);
      return options.quoteResult ?? { ok: true };
    },
  });
  vm.runInContext(
    `${extractConst("LIST_PREVIEW_COUNT")}\n${extractFunction("previewListRows")}\n${extractFunction("listMoreButton")}\n${extractFunction("planStatusMeta")}\n${extractFunction("activityStatusIcon")}\n${extractFunction("activityTrailingIcon")}\n${extractFunction("PlansModule")}\nthis.PlansModule = PlansModule;`,
    context,
  );
  // 每次「渲染」都要从第 0 个槽位重新开始，否则重复渲染会让槽位整体错位。
  const render = (props) => {
    cursor = 0;
    return context.PlansModule(props);
  };
  return { context, calls, slots, render };
}

const planItem = (index) => ({
  id: `plan-${index}`,
  title: `计划 ${index}`,
  status: "pending",
  time: null,
  plan: `# 计划 ${index}\n\n正文 ${index}`,
});

test("计划清单：@ 按钮把计划全文与标题交给引用助手", async () => {
  const world = makeWorld();
  const plans = [planItem(1), planItem(2)];
  const tree = world.render({ sessionId: "s1", plans, fold: false, onOpen: () => {}, onFoldChange: () => {} });
  const items = byClass(tree, "hud-activity-item");
  assert.equal(items.length, 2, "两条计划各一行");

  const at = byClass(items[0], "hud-ic-btn").filter((node) => node.props?.["aria-label"] === zh.planAddToInput);
  assert.equal(at.length, 1, "每行一个 @ 按钮");
  assert.equal(at[0].props["data-tone"], "info", "@ 用语义蓝");
  at[0].props.onClick({ stopPropagation() {} });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(world.calls.quote.length, 1);
  const [sessionId, note, images, labels] = world.calls.quote[0];
  assert.equal(sessionId, "s1");
  assert.equal(images.length, 0, "计划没有图片附件");
  assert.equal(note.text, plans[0].plan, "引用正文是计划全文");
  assert.equal(note.title, plans[0].title);
  assert.equal(labels.chipLabel("标题"), "计划：标题", "chip 显示「计划：标题」");
});

test("计划清单：每行只有 @ 按钮，不再有删除/二次确认", () => {
  const world = makeWorld();
  const tree = world.render({ sessionId: "s1", plans: [planItem(1), planItem(2)], fold: false, onOpen: () => {}, onFoldChange: () => {} });
  for (const item of byClass(tree, "hud-activity-item")) {
    assert.equal(item.props["data-confirming"], undefined, "不再有确认态标记");
    const buttons = nodes(item).filter((node) => node.type === "button" && node.props?.className === "hud-ic-btn");
    assert.equal(buttons.length, 1, "悬浮操作栏只剩一个按钮");
    assert.equal(buttons[0].props["aria-label"], zh.planAddToInput);
  }
  // 旧删除入口与隐藏存储的代码已删除，避免后续误接回来。
  assert.doesNotMatch(source, /planDelete|planHideHint|PLAN_HIDDEN_STORAGE_KEY|loadHiddenPlanIds|persistHiddenPlanIds|hidePlan\(|hiddenIds/);
  assert.match(source, /const visiblePlans = props\.plans;/);
});

test("计划清单：引用失败按原因提示", async () => {
  const world = makeWorld({ quoteResult: { ok: false, reason: "busy" } });
  const tree = world.render({ sessionId: "s1", plans: [planItem(1)], fold: false, onOpen: () => {}, onFoldChange: () => {} });
  const at = byClass(tree, "hud-ic-btn").filter((node) => node.props?.["aria-label"] === zh.planAddToInput);
  at[0].props.onClick({ stopPropagation() {} });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(world.calls.toast, [zh.noteQuoteBusy]);
});

test("Git 悬浮操作栏出现时隐藏 +- 统计（避免与按钮重叠）", () => {
  assert.match(source, /\.hud-git-file-row:hover \.hud-file-diff,/);
  assert.match(source, /\.hud-git-file-row:hover \.hud-file-diff,\.hud-git-dir-row:hover \.hud-file-diff,\.hud-git-file-row:has\(:focus-visible\) \.hud-file-diff,\.hud-git-dir-row:has\(:focus-visible\) \.hud-file-diff\{visibility:hidden\}/);
});

test("计划清单：左侧图标区分三种状态，右侧使用官方右上箭头", () => {
  const world = makeWorld();
  const plans = ["pending", "approved", "discarded"].map((status, index) => ({ ...planItem(index), status }));
  const tree = world.render({ sessionId: "s1", plans, fold: false, onFoldChange: () => {} });
  const rows = byClass(tree, "hud-plan-row");
  assert.deepEqual(rows.map((row) => row.props["data-state"]), ["pending", "approved", "discarded"]);
  assert.deepEqual(rows.map((row) => row.children[0].props["data-status"]), ["running", "done", "canceled"]);
  assert.deepEqual(rows.map((row) => row.children[0].props["aria-label"]), [zh.plansPending, zh.plansApproved, zh.plansDiscarded]);
  assert.ok(rows.every((row) => row.children.at(-1).children[0].type === "IconRightUpOutlineRegular"));
  assert.match(source, /\.hud-activity-item:hover \.hud-activity-actions,\.hud-activity-item:focus-within \.hud-activity-actions\{opacity:1\}/);
});

test("计划清单行通过官方浮窗打开 Markdown 详情，并跟踪当前计划状态", async () => {
  const current = "fixture";
  const plan = planItem(1);
  const definitions = new Map();
  const opened = [];
  const client = hudClient({
    current,
    state: { current, byId: { [current]: { cwd: "/repo" } } },
    effectFilter: (label) => /styles|dictionaries|awesome-hud-plan tab/.test(label),
    respond: ({ url }) => url.endsWith("/plans") ? { ok: true, plans: [{ ...plan, status: "approved" }] } : { ok: true },
    extraServices: {
      sidebarRightTabs: {
        get: (kind) => definitions.get(kind),
        register: (definition) => { definitions.set(definition.kind, definition); },
      },
      sidebarRight: {
        screen: () => ({ sessionId: current }),
        openContent: (kind, params, options) => opened.push({ kind, params, options }),
      },
    },
  });
  client.panel();
  client.effects.filter(effect => String(effect).includes("const refreshPlans")).forEach(effect => effect());
  await settled();
  const plans = moduleOf(client.panel(), "PlansModule");
  const tree = plans.type({ ...plans.props, fold: false, plans: [plan] });
  byClass(tree, "hud-plan-row")[0].props.onClick();
  assert.equal(opened.length, 1);
  const [{ kind, params, options }] = opened;
  assert.equal(options.destination, "float");
  assert.equal(options.key, JSON.stringify([current, plan.id]));
  assert.equal(params.plan, plan);
  assert.equal(nodes(tree).some(node => node.props?.role === "dialog"), false);

  const tab = { visible: true, signal: new AbortController().signal, navigation: { params } };
  const slotProps = { useTabInfo: () => ({ tab }) };
  const titleSlot = client.slotEntries.find(({ meta }) => meta.name === "sidebar.right.pane.tab.title" && meta.key === kind);
  assert.deepEqual(titleSlot.Component(slotProps).children, [plan.title]);
  const bodySlot = client.slotEntries.find(({ meta }) => meta.name === "sidebar.right.pane.tab" && meta.key === kind);
  const render = client.mount(bodySlot.Component(slotProps));
  const effectStart = client.effects.length;
  const before = render();
  assert.equal(byClass(before, "hud-chip")[0].children[0], "plansPending");
  assert.ok(nodes(before).some(node => node.type === "p" && nodes(node).some(part => part.children.includes("正文 1"))));
  const cleanup = client.effects[effectStart]();
  await settled();
  assert.equal(byClass(render(), "hud-chip")[0].children[0], "plansApproved");
  cleanup();
});

test("计划清单默认打开方式跟随设置：侧栏展示时以 sidebar 打开", async () => {
  const current = "fixture";
  const plan = planItem(1);
  const definitions = new Map();
  const opened = [];
  const client = hudClient({
    current,
    state: { current, byId: { [current]: { cwd: "/repo" } } },
    effectFilter: (label) => /styles|dictionaries|awesome-hud-plan tab/.test(label),
    respond: ({ url }) => {
      if (url.endsWith("/settings")) return { ok: true, plans: { destination: "sidebar" } };
      if (url.endsWith("/plans")) return { ok: true, plans: [{ ...plan, status: "approved" }] };
      return { ok: true };
    },
    extraServices: {
      sidebarRightTabs: {
        get: (kind) => definitions.get(kind),
        register: (definition) => { definitions.set(definition.kind, definition); },
      },
      sidebarRight: {
        screen: () => ({ sessionId: current }),
        openContent: (kind, params, options) => opened.push({ kind, params, options }),
      },
    },
  });
  client.panel();
  // 手动执行初始化读取（含 settings 与计划列表轮询），随后重新取得面板：模块级缓存已写入宿主返回的 plans.destination=sidebar。
  client.effects.filter(effect => /getSettings|refreshPlans/.test(String(effect))).forEach(effect => effect());
  await settled();
  await settled();
  const panel = client.panel();
  client.effects.filter(effect => String(effect).includes("const refreshPlans")).forEach(effect => effect());
  await settled();
  const plans = moduleOf(panel, "PlansModule");
  assert.ok(plans, "面板应渲染 PlansModule");
  assert.equal(plans.props.destination, "sidebar");
  const tree = plans.type({ ...plans.props, fold: false, plans: [plan] });
  byClass(tree, "hud-plan-row")[0].props.onClick();
  assert.equal(opened.length, 1);
  assert.equal(opened[0].options.destination, "sidebar");
  assert.equal(opened[0].options.key, JSON.stringify([current, plan.id]));
});

test("计划清单默认打开方式默认浮窗：未配置时 destination 为 float", async () => {
  const current = "fixture";
  const plan = planItem(1);
  const definitions = new Map();
  const client = hudClient({
    current,
    state: { current, byId: { [current]: { cwd: "/repo" } } },
    effectFilter: (label) => /styles|dictionaries|awesome-hud-plan tab/.test(label),
    respond: ({ url }) => url.endsWith("/plans") ? { ok: true, plans: [plan] } : { ok: true },
    extraServices: {
      sidebarRightTabs: {
        get: (kind) => definitions.get(kind),
        register: (definition) => { definitions.set(definition.kind, definition); },
      },
      sidebarRight: { screen: () => ({ sessionId: current }), openContent() {} },
    },
  });
  client.panel();
  await settled();
  client.effects.filter(effect => String(effect).includes("const refreshPlans")).forEach(effect => effect());
  await settled();
  const plans = moduleOf(client.panel(), "PlansModule");
  assert.equal(plans.props.destination, "float");
});
