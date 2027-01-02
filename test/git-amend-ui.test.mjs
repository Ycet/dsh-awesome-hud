// dsh-awesome-hud — 提交弹窗拆分提交按钮与「修订上次提交」下拉菜单回归。
import assert from "node:assert/strict";
import test from "node:test";
import { clientSource, hudClient, moduleOf, nodes, settled } from "./helpers/client-harness.mjs";

const textOf = (node) => (typeof node === "string" ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(""));
const gitSnapshot = ({ head, staged = 0 }) => ({
  isRepo: true,
  branch: "main",
  head,
  files: staged > 0 ? [{ path: "a.txt", status: "M", staged: true, unstaged: false }] : [],
  counts: { staged, unstaged: 0 },
});

const rectOf = (right = 320, bottom = 200) => () => ({ left: right - 140, right, top: bottom - 40, bottom });
const splitOf = (actions) => actions.children.find((node) => node?.props?.className === "hud-split hud-commit-split");
const toggleOf = (render) => {
  const actions = nodes(render()).find((node) => node?.props?.className === "hud-commit-actions");
  return splitOf(actions)?.children.find((node) => node?.props?.className === "hud-split-toggle");
};
/** 展开 HudMenu 函数组件，返回菜单节点（测试运行时不自动渲染子组件）。 */
const openMenu = (render) => {
  const hudMenu = nodes(render()).find((node) => node?.type?.name === "HudMenu");
  if (!hudMenu) return null;
  const tree = hudMenu.type(hudMenu.props);
  const menu = nodes(tree).find((node) => node?.props?.className === "hud-git-menu hud-context-menu");
  return menu ? { hudMenu, menu } : null;
};

async function openCommit(language, git, respond) {
  const current = "fixture";
  const client = hudClient({
    current,
    state: { current, byId: { [current]: { cwd: "/repo" } } },
    language,
    respond: respond ?? (() => ({ ok: true, ...git })),
  });
  const element = moduleOf(client.panel(), "GitModule");
  const render = client.mount({ ...element, props: { ...element.props, fold: false, git } });
  const openButton = () => nodes(render()).find((node) => node?.type === "button" && node.props.title === (language === "zh" ? "提交" : "commit"));
  await openButton().props.onClick();
  render();
  const actions = () => nodes(render()).find((node) => node?.props?.className === "hud-commit-actions");
  return { client, render, openButton, actions: actions() };
}

test("提交弹窗中文：提交为拆分按钮，下拉菜单提供修订上次提交", async () => {
  const { render, actions } = await openCommit("zh", gitSnapshot({ head: "a".repeat(40), staged: 1 }));
  const directButtons = actions.children.filter((node) => node?.type === "button");
  assert.equal(directButtons.length, 1, "动作区只保留 AI生成 一个普通按钮");
  assert.equal(directButtons[0].props.className, "hud-btn-ai");
  assert.equal(textOf(directButtons[0]), "AI生成");
  assert.equal(directButtons[0].props["aria-label"], "AI生成");
  assert.equal(actions.children.some((node) => node?.type === "button" && textOf(node) === "修订上次提交"), false, "修订入口不再平铺在动作区");
  const split = splitOf(actions);
  assert.ok(split, "提交按钮使用与上下文压缩相同的 hud-split 结构");
  const [main, divider, toggle] = split.children;
  assert.equal(main.props.className, "hud-split-main");
  assert.equal(textOf(main), "提交");
  assert.deepEqual(nodes(main).filter((node) => node?.type?.name === "Icon").map((node) => node.props?.name), ["commit"]);
  assert.equal(divider.props.className, "hud-split-divider");
  assert.equal(toggle.props.className, "hud-split-toggle");
  assert.equal(toggle.props["aria-label"], "更多提交操作");
  assert.equal(toggle.props["aria-haspopup"], "menu");
  assert.equal(toggle.props["aria-expanded"], false);
  assert.equal(toggle.props.disabled, false, "有暂存和上次提交时下拉菜单可打开");
  assert.equal(main.props.disabled, true, "普通提交仍要求提交信息非空");
  assert.equal(actions.children.length, 2, "动作区为 AI生成 + 提交拆分按钮");

  toggle.props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: rectOf(320, 200) } });
  render();
  let opened = openMenu(render);
  assert.ok(opened, "点击下拉按钮应展开菜单");
  let menu = opened.menu;
  assert.equal(menu.props.role, "menu");
  assert.equal(menu.props.style.width, 132);
  assert.equal(menu.props.style.left, 188);
  assert.equal(menu.props.style.top, 204);
  assert.equal(opened.hudMenu.props.items[0].icon.asset, "commit");
  let items = nodes(menu).filter((node) => node?.type === "button" && node.props?.role === "menuitem");
  assert.equal(items.length, 1);
  assert.equal(textOf(items[0]), "修订上次提交");
  assert.equal(items[0].props.title, "将暂存区变更加入上次提交，保留原提交信息");
  assert.equal(toggleOf(render).props["aria-expanded"], true);

  toggleOf(render).props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: rectOf(320, 200) } });
  render();
  assert.equal(openMenu(render), null, "再次点击下拉按钮应关闭菜单");
  assert.equal(toggleOf(render).props["aria-expanded"], false);
});

test("菜单中的修订上次提交：只调用 git/amend-commit，成功后关闭弹窗并清空草稿", async () => {
  const current = "fixture";
  const git = gitSnapshot({ head: "d".repeat(40), staged: 1 });
  const methods = [];
  const respond = ({ url }) => {
    const method = url.split("/").at(-1);
    methods.push(method);
    return url.endsWith("/git/amend-commit") ? { ok: true, refreshRequired: true } : { ok: true, ...git };
  };
  const { client, render, openButton, actions } = await openCommit("zh", git, respond);
  const input = () => nodes(render()).find((node) => node?.type === "textarea" && node.props.className === "hud-commit-input");
  input().props.onChange({ target: { value: "草稿不应覆盖原提交信息" } });
  render();
  toggleOf(render).props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: rectOf(320, 200) } });
  render();
  const amendCallsBefore = client.calls.filter((call) => call.url.endsWith("/git/amend-commit"));
  assert.equal(amendCallsBefore.length, 0, "展开菜单本身不发请求");
  const opened = openMenu(render);
  assert.ok(opened, "下拉菜单应保持已展开状态");
  const item = nodes(opened.menu).find((node) => node?.type === "button" && node.props?.role === "menuitem");
  assert.ok(item, "菜单中应有修订上次提交按钮");
  item.props.onClick({ stopPropagation() {} });
  await settled();
  await settled();
  render();
  const amendCalls = client.calls.filter((call) => call.url.endsWith("/git/amend-commit"));
  assert.equal(amendCalls.length, 1);
  assert.equal(methods.includes("commit"), false, "修订不得创建普通提交");
  assert.deepEqual(amendCalls[0].payload, { sessionId: "fixture", cwd: "/repo", deferSnapshot: true }, "修订请求不发送输入框草稿");
  assert.equal(nodes(render()).some((node) => node?.props?.className === "hud-commit-actions"), false, "成功后关闭弹窗");
  await openButton().props.onClick();
  render();
  assert.equal(input().props.value, "", "成功后清空提交信息草稿");
});

test("提交拆分下拉按钮：无上次提交或无暂存变更时置灰并说明原因", async () => {
  const noHead = await openCommit("zh", gitSnapshot({ head: "", staged: 1 }));
  const noHeadToggle = splitOf(noHead.actions).children.find((node) => node?.props?.className === "hud-split-toggle");
  assert.equal(noHeadToggle.props.disabled, true);
  assert.equal(noHeadToggle.props.title, "当前分支还没有提交，无法修订");
  const noStaged = await openCommit("zh", gitSnapshot({ head: "c".repeat(40), staged: 0 }));
  const noStagedToggle = splitOf(noStaged.actions).children.find((node) => node?.props?.className === "hud-split-toggle");
  assert.equal(noStagedToggle.props.disabled, true);
  assert.equal(noStagedToggle.props.title, "暂存区没有可提交的变更，请先暂存文件");
});

test("提交弹窗英文：保留 generate 与 commit，下拉菜单显示 Amend last commit", async () => {
  const { render, actions } = await openCommit("en", gitSnapshot({ head: "b".repeat(40), staged: 1 }));
  const directButtons = actions.children.filter((node) => node?.type === "button");
  assert.equal(textOf(directButtons[0]), "generate");
  const split = splitOf(actions);
  assert.equal(textOf(split.children[0]), "commit");
  const toggle = split.children[2];
  assert.equal(toggle.props["aria-label"], "More commit actions");
  toggle.props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: rectOf(300, 200) } });
  render();
  const opened = openMenu(render);
  assert.ok(opened);
  const menu = opened.menu;
  assert.equal(menu.props.style.width, 172);
  assert.equal(menu.props.style.left, 128);
  const item = nodes(menu).find((node) => node?.type === "button" && node.props?.role === "menuitem");
  assert.equal(textOf(item), "Amend last commit");
  assert.equal(item.props.title, "Add staged changes to the last commit and keep its message");
});

test("样式与字典：提交拆分按钮沿用 hud-split，修订入口仅存在于下拉菜单", () => {
  const client = hudClient();
  const css = client.styles.join("");
  assert.match(css, /\.hud-split\{[^}]*display:inline-flex[^}]*border-radius:8px/);
  assert.match(css, /\[data-hud-dialog=commit\] \.hud-commit-actions>\.hud-commit-split\{min-height:32px\}/);
  assert.match(css, /\[data-hud-dialog=commit\] \.hud-commit-actions>\.hud-commit-split \.hud-split-main\{\s*display:inline-flex;align-items:center;justify-content:center;gap:5px\s*\}/);
  assert.equal(css.includes("hud-commit-amend-btn"), false, "旧的平铺修订按钮样式已移除");
  assert.match(clientSource, /className: "hud-split hud-commit-split", ref: commitSplitRef/);
  assert.match(clientSource, /className: "hud-split-toggle",[\s\S]{0,700}react\.createElement\(FoldChevron, \{ size: 12 \}\)/);
  assert.match(clientSource, /commitMenu === null \? null : react\.createElement\(HudMenu, \{/);
  assert.match(clientSource, /label: t\("gitAmendCommit"\)/);
  const { zh, en } = client.dictionaries[0];
  assert.equal(zh.gitAiGenerate, "AI生成");
  assert.equal(zh.gitConfirmCommit, "提交");
  assert.equal(zh.gitAmendCommit, "修订上次提交");
  assert.equal(zh.gitCommitMenu, "更多提交操作");
  assert.equal(en.gitAiGenerate, "generate");
  assert.equal(en.gitConfirmCommit, "commit");
  assert.equal(en.gitAmendCommit, "Amend last commit");
  assert.equal(en.gitCommitMenu, "More commit actions");
  for (const key of ["gitAmendCommit", "gitAmendDone", "gitAmendNoHead", "gitAmendHint", "gitCommitMenu"]) {
    assert.equal(typeof zh[key], "string", `中文缺少 ${key}`);
    assert.equal(typeof en[key], "string", `英文缺少 ${key}`);
    assert.notEqual(zh[key], "", key);
    assert.notEqual(en[key], "", key);
  }
});