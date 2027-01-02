// dsh-awesome-hud — v0.29.0：Git 图谱工具栏「分支」按钮复用 Git 模块分支菜单。
import assert from "node:assert/strict";
import test from "node:test";
import { createHarness, createRepo, cleanupRepo, gitIn } from "./helpers/host-harness.mjs";
import { hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";

const textOf = (node) => (typeof node === "string" ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(""));
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(predicate, timeoutMs = 6000) {
  const started = Date.now();
  for (;;) {
    const value = await predicate();
    if (value) return value;
    if (Date.now() - started > timeoutMs) throw new Error("waitFor timeout");
    await delay(15);
  }
}

test("Git graph 工具栏分支按钮：复用分支菜单并支持创建、重命名、删除与切换", { timeout: 30000 }, async (t) => {
  const root = await createRepo("hud-graph-branch-");
  t.after(() => cleanupRepo(root));
  await gitIn(root, ["branch", "dev"]);
  await gitIn(root, ["branch", "remove-me"]);
  const harness = createHarness(root);
  const state = { current: "fixture", byId: { fixture: { cwd: root, updatedAt: 2, displayTitle: "Session" } } };
  const client = hudClient({
    current: "fixture",
    state,
    workspaces: [{ workspaceId: "w1", path: root, title: "test", updatedAt: 2, sessionIds: ["fixture"] }],
    language: "zh",
    globals: { innerWidth: 1280, innerHeight: 800 },
    respond: async ({ url, payload }) => harness.call(url.split("/api/")[1], payload),
  });
  const element = moduleOf(client.panel(), "GitModule");
  const snapshot = await harness.call("git");
  const render = client.mount({ ...element, props: { ...element.props, fold: false, git: snapshot, onGit() {} } });
  const graphButton = nodes(render()).find((node) => node?.type === "button" && node?.props?.title === "git 图谱");
  assert.ok(graphButton, "Git 模块提供 git 图谱按钮");
  graphButton.props.onClick();
  await waitFor(() => moduleOf(render(), "GitGraphView"));

  const toolbar = () => nodes(render()).find((node) => node?.props?.className === "hud-git-graph-toolbar");
  const toolbarNodes = nodes(toolbar());
  const toolbarButtons = toolbarNodes.filter((node) => node?.type === "button");
  assert.deepEqual(toolbarButtons.map((node) => node.props.className), [
    "hud-btn-small hud-graph-locate",
    "hud-btn-small hud-graph-branch-btn",
    "hud-btn-small hud-git-merge-current-btn",
  ], "分支按钮位于定位到 Head 右侧、合并当前分支左侧");
  const branchButton = () => nodes(render()).find((node) => node?.type === "button" && node?.props?.className === "hud-btn-small hud-graph-branch-btn");
  const branchButtonNode = branchButton();
  assert.ok(branchButtonNode, "Git 图谱工具栏提供分支按钮");
  assert.equal(branchButtonNode.props.title, "切换分支");
  assert.equal(branchButtonNode.props["aria-haspopup"], "menu");
  const buttonIcon = nodes(branchButtonNode).find((node) => typeof node?.type === "function" && node.type.name === "Icon");
  assert.equal(buttonIcon?.props?.name, "git-branch", "复用分支行图标");
  const buttonLabel = nodes(branchButtonNode).find((node) => node?.props?.className === "hud-graph-branch-label");
  assert.equal(textOf(buttonLabel), "main", "按钮文字显示当前分支名");
  assert.match(client.styles.join("\n"), /\.hud-graph-branch-btn\{max-width:220px;min-width:0\}/);
  assert.match(client.styles.join("\n"), /\.hud-graph-branch-label\{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap\}/);

  const clickBranchButton = () => {
    const button = branchButton();
    assert.ok(button, "分支按钮存在");
    button.props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: () => ({ left: 20, top: 40, bottom: 66, right: 120 }) } });
  };
  const findMenu = () => nodes(render()).find((node) => node?.props?.className === "hud-branch-menu");
  const itemFor = (name) => {
    const menu = findMenu();
    if (menu === undefined) return undefined;
    return nodes(menu).find((node) => node?.props?.className === "hud-branch-item"
      && nodes(node).some((child) => child?.props?.className === "hud-branch-name" && textOf(child) === name));
  };
  const branchNames = async () => (await gitIn(root, ["branch", "--format=%(refname:short)"])).trim().split(/\r?\n/).sort();
  const graphCalls = () => client.calls.filter((call) => call.url.endsWith("/git/graph")).length;

  // 创建分支：从图谱分支按钮打开菜单，默认不切换。
  clickBranchButton();
  await waitFor(() => itemFor("main") && itemFor("dev") && itemFor("remove-me"));
  assert.equal(branchButton().props["aria-expanded"], true, "打开菜单后按钮标记展开");
  assert.ok(nodes(findMenu()).some((node) => node?.props?.className === "hud-branch-rename-btn"), "菜单提供重命名操作");
  assert.ok(nodes(findMenu()).some((node) => node?.props?.className === "hud-branch-delete"), "菜单提供删除操作");
  nodes(findMenu()).find((node) => node?.props?.className?.includes("hud-branch-add-btn")).props.onClick({ stopPropagation() {} });
  await waitFor(() => nodes(findMenu()).find((node) => node?.props?.className === "hud-branch-add-input"));
  nodes(findMenu()).find((node) => node?.props?.className === "hud-branch-add-input").props.onChange({ target: { value: "feature-x" } });
  const addConfirm = nodes(findMenu()).find((node) => node?.props?.["data-kind"] === "confirm");
  assert.equal(addConfirm.props.disabled, false);
  let beforeGraph = graphCalls();
  await addConfirm.props.onClick();
  await waitFor(() => !findMenu());
  assert.ok((await branchNames()).includes("feature-x"), "创建分支成功");
  assert.ok(graphCalls() > beforeGraph, "创建成功后刷新图谱");
  const createCall = client.calls.find((call) => call.url.endsWith("/git/create-branch"));
  assert.equal(createCall.payload.switch, false, "默认停留当前分支");

  // 重命名分支：菜单保持打开并刷新图谱。
  clickBranchButton();
  await waitFor(() => itemFor("dev"));
  nodes(itemFor("dev")).find((node) => node?.props?.className === "hud-branch-rename-btn").props.onClick({ stopPropagation() {} });
  await waitFor(() => nodes(findMenu()).find((node) => node?.props?.className === "hud-branch-rename-input"));
  nodes(findMenu()).find((node) => node?.props?.className === "hud-branch-rename-input").props.onChange({ target: { value: "dev-renamed" } });
  const renameConfirm = nodes(findMenu()).find((node) => node?.props?.["data-branch-rename-control"] === "confirm");
  assert.equal(renameConfirm.props.disabled, false);
  beforeGraph = graphCalls();
  await renameConfirm.props.onClick();
  await waitFor(() => itemFor("dev-renamed"));
  await waitFor(async () => (await branchNames()).includes("dev-renamed") && !(await branchNames()).includes("dev"));
  await waitFor(() => graphCalls() > beforeGraph);
  assert.ok(graphCalls() > beforeGraph, "重命名成功后刷新图谱");
  await delay(50);

  // 删除分支：先点删除进入确认态，再点确认。
  nodes(itemFor("remove-me")).find((node) => node?.props?.className === "hud-branch-delete").props.onClick({ stopPropagation() {} });
  const deleteConfirm = nodes(itemFor("remove-me")).find((node) => node?.props?.className === "hud-branch-delete" && node?.props?.["aria-label"] === "确认删除");
  assert.ok(deleteConfirm, "删除提供行内二次确认");
  beforeGraph = graphCalls();
  await deleteConfirm.props.onClick({ stopPropagation() {} });
  await waitFor(() => !itemFor("remove-me"));
  await waitFor(async () => !(await branchNames()).includes("remove-me"));
  await waitFor(() => graphCalls() > beforeGraph);
  assert.ok(!(await branchNames()).includes("remove-me"), "删除分支成功");
  assert.ok(graphCalls() > beforeGraph, "删除成功后刷新图谱");
  await delay(50);

  // 切换分支：图谱按钮文字同步为新的当前分支。
  await waitFor(() => itemFor("dev-renamed"));
  const switchRow = nodes(itemFor("dev-renamed")).find((node) => node?.type === "button" && node?.props?.role === "menuitem");
  assert.ok(switchRow, "分支行提供切换入口");
  const checkoutCallBefore = client.calls.filter((call) => call.url.endsWith("/git/checkout")).length;
  await switchRow.props.onClick({ stopPropagation() {} });
  await waitFor(() => !findMenu());
  await waitFor(() => textOf(nodes(branchButton()).find((node) => node?.props?.className === "hud-graph-branch-label")) === "dev-renamed");
  assert.equal(client.calls.filter((call) => call.url.endsWith("/git/checkout")).length, checkoutCallBefore + 1, "发送 git/checkout");
  assert.equal((await gitIn(root, ["rev-parse", "--abbrev-ref", "HEAD"])).trim(), "dev-renamed", "已切换到所选分支");
  assert.equal(branchButton().props["aria-expanded"], false, "切换后菜单关闭");
});

test("Git graph 分支按钮优先显示图谱返回的当前分支并可打开菜单", async () => {
  const commit = { hash: "a".repeat(40), subject: "First", message: "First", date: "now", refs: [] };
  const client = hudClient({
    current: "fixture",
    state: { current: "fixture", byId: { fixture: { cwd: "/repo", updatedAt: 2 } } },
    workspaces: [{ path: "/repo", title: "repo", updatedAt: 2, sessionIds: ["fixture"] }],
    language: "zh",
    globals: { innerWidth: 1280, innerHeight: 800 },
    respond: ({ url }) => {
      if (url.endsWith("/git/graph")) return { ok: true, commits: [commit], currentBranch: "feature/very-long-branch-name", hasMore: false };
      if (url.endsWith("/git/reset-status")) return { ok: true, allowed: false, code: "current-head" };
      if (url.endsWith("/git/branches")) return { ok: true, branches: ["main", "feature/very-long-branch-name"], current: "feature/very-long-branch-name", worktrees: [] };
      if (url.endsWith("/git/merge-options")) return { ok: true, current: { branch: "feature/very-long-branch-name", isMain: true, dirty: false }, sourceAvailable: true, targets: [], main: { available: false } };
      return { ok: true };
    },
  });
  const git = moduleOf(client.panel(), "GitModule");
  const render = client.mount({ ...git, props: { ...git.props, fold: false, git: { isRepo: true, branch: "main", files: [] }, onGit() {} } });
  nodes(render()).find((node) => node?.type === "button" && node?.props?.title === "git 图谱").props.onClick();
  await waitFor(() => moduleOf(render(), "GitGraphView"));
  const branchButton = () => nodes(render()).find((node) => node?.type === "button" && node?.props?.className === "hud-btn-small hud-graph-branch-btn");
  await waitFor(() => textOf(nodes(branchButton()).find((node) => node?.props?.className === "hud-graph-branch-label")) === "feature/very-long-branch-name");
  assert.equal(textOf(nodes(branchButton()).find((node) => node?.props?.className === "hud-graph-branch-label")), "feature/very-long-branch-name", "优先显示图谱返回的当前分支");
  branchButton().props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: () => ({ left: 20, top: 40, bottom: 66 }) } });
  await waitFor(() => nodes(render()).find((node) => node?.props?.className === "hud-branch-menu" && nodes(node).some((child) => child?.props?.className === "hud-branch-name" && textOf(child) === "main")));
});
