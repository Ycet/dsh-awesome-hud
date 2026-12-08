// dsh-awesome-hud — v0.22.0：计划清单行的悬浮操作栏（@ 引用到输入框 / 二次确认后隐藏）。
//  1) @ 按钮把计划全文交给 appendNoteQuoteToComposer，成功静默、失败按 reason 提示。
//  2) 删除按钮先进入行内二次确认（取消 / 确认），确认后写入该会话的隐藏列表并持久化。
//  3) 被隐藏的计划不再渲染，底部统计也不计入。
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
  if (typeof node !== "object") return [node, ...(node.children ?? []).flatMap(walk)];
  return [node];
};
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

/** 顺序槽位式 useState：PlansModule 的槽位依次是 openId / expanded / deleteConfirmId / hiddenIds。 */
function makeWorld(options = {}) {
  const slots = [];
  let cursor = 0;
  const calls = { quote: [], persist: [], toast: [] };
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
    planStatusMeta: () => ({ kind: "pending", label: "待审批" }),
    t: (key) => zh[key] ?? key,
    interpolate: (template, values) => String(template).replace(/\{(\w+)\}/gu, (_, key) => values[key] ?? ""),
    toast: (message) => calls.toast.push(message),
    loadHiddenPlanIds: () => [...(options.hidden ?? [])],
    persistHiddenPlanIds: (sessionId, ids) => calls.persist.push({ sessionId, ids: [...ids] }),
    appendNoteQuoteToComposer: async (...args) => {
      calls.quote.push(args);
      return options.quoteResult ?? { ok: true };
    },
  });
  vm.runInContext(
    `${extractConst("LIST_PREVIEW_COUNT")}\n${extractFunction("previewListRows")}\n${extractFunction("listMoreButton")}\n${extractFunction("PlansModule")}\nthis.PlansModule = PlansModule;`,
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
  const items = byClass(tree, "hud-plan-item");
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

test("计划清单：删除先进入行内二次确认，确认后隐藏并持久化", () => {
  const world = makeWorld();
  const plans = [planItem(1), planItem(2)];
  const render = () => world.render({ sessionId: "s1", plans, fold: false, onOpen: () => {}, onFoldChange: () => {} });

  let tree = render();
  let first = byClass(tree, "hud-plan-item")[0];
  assert.equal(first.props["data-confirming"], undefined, "初始不是确认态");
  const remove = byClass(first, "hud-ic-btn").filter((node) => node.props?.["aria-label"] === zh.planDelete);
  assert.equal(remove.length, 1);
  assert.equal(remove[0].props["data-tone"], "danger", "删除用语义红");
  remove[0].props.onClick({ stopPropagation() {} });

  tree = render();
  first = byClass(tree, "hud-plan-item")[0];
  assert.equal(first.props["data-confirming"], "true", "第一次点击进入确认态");
  const confirm = buttonsWith(first, zh.planDeleteConfirm);
  const cancel = buttonsWith(first, zh.settingsCancel);
  assert.equal(confirm.length, 1, "确认态给出「确认删除」");
  assert.equal(cancel.length, 1, "确认态给出「取消」");

  cancel[0].props.onClick({ stopPropagation() {} });
  tree = render();
  assert.equal(byClass(tree, "hud-plan-item")[0].props["data-confirming"], undefined, "取消后回到普通态");
  assert.equal(world.calls.persist.length, 0, "取消不应持久化");

  buttonsWith(byClass(render(), "hud-plan-item")[0], zh.planDelete)[0].props.onClick({ stopPropagation() {} });
  buttonsWith(byClass(render(), "hud-plan-item")[0], zh.planDeleteConfirm)[0].props.onClick({ stopPropagation() {} });
  tree = render();
  assert.equal(byClass(tree, "hud-plan-item").length, 1, "确认后只渲染剩余一条");
  assert.equal(world.calls.persist.length, 1);
  assert.deepEqual(world.calls.persist[0].ids, ["plan-1"]);
  const hidden = [...world.calls.persist[0].ids];
  // 重新挂载（模拟刷新）：持久化的隐藏列表仍然生效。
  const again = makeWorld({ hidden });
  const fresh = again.render({ sessionId: "s1", plans, fold: false, onOpen: () => {}, onFoldChange: () => {} });
  assert.equal(byClass(fresh, "hud-plan-item").length, 1, "隐藏记录跨刷新保留");
});

test("计划清单：引用失败按原因提示，且不写入隐藏列表", async () => {
  const world = makeWorld({ quoteResult: { ok: false, reason: "busy" } });
  const tree = world.render({ sessionId: "s1", plans: [planItem(1)], fold: false, onOpen: () => {}, onFoldChange: () => {} });
  const at = byClass(tree, "hud-ic-btn").filter((node) => node.props?.["aria-label"] === zh.planAddToInput);
  at[0].props.onClick({ stopPropagation() {} });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(world.calls.toast, [zh.noteQuoteBusy]);
  assert.equal(world.calls.persist.length, 0);
});

test("计划清单：隐藏列表按会话存储，键名带版本前缀", () => {
  assert.match(source, /const PLAN_HIDDEN_STORAGE_KEY = "dsh-awesome-hud:plans-hidden";/);
  assert.match(source, /function loadHiddenPlanIds\(sessionId\) \{/);
  assert.match(source, /function persistHiddenPlanIds\(sessionId, ids\) \{/);
  // 统计与标题计数都要基于过滤后的列表，否则隐藏后数字对不上。
  assert.match(source, /const visiblePlans = props\.plans\.filter\(\(item\) => !hiddenIds\.includes\(item\.id\)\);/);
});

test("Git 悬浮操作栏出现时隐藏 +- 统计（避免与按钮重叠）", () => {
  assert.match(source, /\.hud-git-file-row:hover \.hud-file-diff,/);
  assert.match(source, /\.hud-git-file-row:hover \.hud-file-diff,\.hud-git-dir-row:hover \.hud-file-diff,\.hud-git-file-row:has\(:focus-visible\) \.hud-file-diff,\.hud-git-dir-row:has\(:focus-visible\) \.hud-file-diff\{visibility:hidden\}/);
});

test("计划清单状态样式：已执行与待审批同样式，只有已废弃加删除线", () => {
  // v0.22.3：已执行（approved）不再有删除线或次要色，避免被误认为已废弃。
  assert.match(source, /\.hud-plan-row\[data-state=discarded\] \.hud-plan-name\{color:var\(--dsw-alias-label-secondary\);text-decoration:line-through\}/);
  assert.doesNotMatch(source, /\.hud-plan-row\[data-state=approved\] \.hud-plan-name\{color:var\(--dsw-alias-label-secondary\);text-decoration:line-through\}/);
  // 行本身仍按状态透传 data-state，供样式与测试定位。
  assert.match(source, /"data-state": item\.status,/);
});

test("行样式：名称与状态标签占满整行，悬浮操作栏盖住标签并隐藏它", () => {
  // 不再为右侧按钮预留空间，名称与状态标签铺满整行（恢复原来的展示样式）。
  assert.match(source, /\.hud-plan-item>\.hud-plan-row\{padding-right:0\}/);
  assert.doesNotMatch(source, /\.hud-plan-item>\.hud-plan-row\{padding-right:58px\}/);
  // 悬浮操作栏自身带渐变蒙层，避免文字从按钮底下透出。
  assert.match(source, /\.hud-plan-actions\{[^}]*background:linear-gradient\(90deg,transparent 0,var\(--hud-surface-bg\) 16px,var\(--hud-surface-bg\) 100%\)/);
  // 悬浮/键盘聚焦/二次确认三种情况下，操作栏显形且状态标签隐藏，避免相互重叠。
  assert.match(source, /\.hud-plan-item:hover \.hud-chip,\.hud-plan-item:has\(:focus-visible\) \.hud-chip,\.hud-plan-item\[data-confirming=true\] \.hud-chip\{visibility:hidden\}/);
});
