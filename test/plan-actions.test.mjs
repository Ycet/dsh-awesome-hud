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

/** 顺序槽位式 useState：PlansModule 的槽位依次是 openId / expanded。 */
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
