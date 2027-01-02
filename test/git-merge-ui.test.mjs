// dsh-awesome-hud — Git graph 目标选择与工作树分支菜单合并入口的客户端回归
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

async function makeFixture() {
  const root = await createRepo("hud-merge-ui-");
  const base = await mkdtemp(join(tmpdir(), "hud-merge-ui-wt-"));
  const devWorktree = join(base, "dev");
  await gitIn(root, ["checkout", "-q", "-b", "dev"]);
  await writeFile(join(root, "docs/a.md"), "dev\n");
  await writeFile(join(root, "dev.txt"), "dev\n");
  await gitIn(root, ["add", "-A"]);
  await gitIn(root, ["commit", "-qm", "dev work"]);
  await gitIn(root, ["checkout", "-q", "main"]);
  await writeFile(join(root, "main.txt"), "main\n");
  await gitIn(root, ["add", "-A"]);
  await gitIn(root, ["commit", "-qm", "main work"]);
  await gitIn(root, ["branch", "side", "main"]);
  await gitIn(root, ["worktree", "add", "-q", devWorktree, "dev"]);
  return { root, base, devWorktree };
}

async function cleanup(fixture) {
  await cleanupRepo(fixture.root);
  await cleanupRepo(fixture.base);
}

function setupClient(fixture, cwd) {
  const harness = createHarness(cwd);
  const client = hudClient({
    current: "fixture",
    state: { current: "fixture", byId: { fixture: { cwd, updatedAt: 2, displayTitle: "Session" } } },
    workspaces: [{ workspaceId: "w1", path: cwd, title: "test", updatedAt: 2, sessionIds: ["fixture"] }],
    language: "zh",
    globals: { innerWidth: 1280, innerHeight: 800 },
    respond: async ({ url, payload }) => {
      const method = url.split("/api/")[1];
      return harness.call(method, payload);
    },
  });
  return { harness, client };
}

async function mountGit(harness, client) {
  const element = moduleOf(client.panel(), "GitModule");
  const snapshot = await harness.call("git");
  const render = client.mount({ ...element, props: { ...element.props, fold: false, git: snapshot, onGit() {} } });
  return { element, snapshot, render };
}

const findModal = (render) => nodes(render()).find((node) => node?.props?.["data-hud-dialog"] === "merge-branch");
const pathShown = (text, root) => text.includes(root) || text.includes(root.replace(/^\/var\//, "/private/var/"));
const isMergeTarget = (node) => (node?.props?.className ?? "").split(" ").includes("hud-git-merge-target");

test("Git graph 顶部：将 dev 合并到 main，不切换当前分支", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  const { harness, client } = setupClient(fixture, fixture.devWorktree);
  const { render } = await mountGit(harness, client);
  const graphButton = nodes(render()).find((node) => node?.type === "button" && node?.props?.title === "git 图谱");
  assert.ok(graphButton, "展开的 Git 模块应有 git 图谱按钮");
  graphButton.props.onClick();
  await waitFor(() => moduleOf(render(), "GitGraphView"));
  const graph = client.mount(moduleOf(render(), "GitGraphView"));
  const graphCard = nodes(render()).find((node) => node?.props?.["data-hud-dialog"] === "graph");
  assert.ok(graphCard);
  const sections = graphCard.children.filter(Boolean);
  assert.deepEqual(sections.map((node) => node.props.className), ["hud-modal-head hud-git-graph-head", "hud-git-graph-toolbar", "hud-modal-body"], "顶部栏下方是一行工具栏，再往下是列表正文");
  assert.equal(nodes(sections[0]).some((node) => node?.props?.className?.includes?.("hud-graph-locate")), false, "定位按钮不在标题栏内");
  const locateButton = nodes(sections[1]).find((node) => node?.props?.className?.includes?.("hud-graph-locate"));
  const mergeButtonInBar = nodes(sections[1]).find((node) => node?.props?.className?.includes?.("hud-git-merge-current-btn"));
  assert.equal(locateButton?.props?.className, "hud-btn-small hud-graph-locate", "定位按钮与合并按钮使用同一按钮样式类");
  assert.match(mergeButtonInBar?.props?.className ?? "", /^hud-btn-small /, "合并按钮使用 hud-btn-small");
  assert.ok(mergeButtonInBar, "合并按钮与定位按钮同一行");
  const heads = nodes(graph()).filter((node) => node?.props?.className === "hud-git-head");
  assert.ok(heads.length > 0);
  heads[0].props.onContextMenu({ preventDefault() {}, clientX: 220, clientY: 210 });
  const graphMenu = () => nodes(graph()).find((node) => (node?.props?.className ?? "").split(" ").includes("hud-git-graph-menu") && !(node?.props?.className ?? "").includes("hud-git-merge-picker"));
  assert.ok(graphMenu(), "右键应打开提交菜单");
  assert.ok(nodes(graphMenu()).some((node) => textOf(node) === "合并至「dev」"), "提交右键菜单显示当前会话仓库的实际分支名");
  assert.ok(nodes(graphMenu()).some((node) => textOf(node) === "从此处创建分支"), "右键菜单保留从此处创建分支");
  assert.equal(nodes(graphMenu()).some((node) => textOf(node).includes("将「dev」合并到")), false, "提交右键菜单不应出现当前分支合并项");
  const mergeButton = () => nodes(render()).find((node) => node?.type === "button" && node?.props?.className === "hud-btn-small hud-git-merge-current-btn");
  assert.ok(mergeButton(), "Git graph 标题栏下方应有合并当前分支按钮");
  assert.equal(textOf(mergeButton()), "将「dev」合并到…");
  mergeButton().props.onClick({ currentTarget: { getBoundingClientRect: () => ({ left: 40, bottom: 80 }) } });
  await waitFor(() => nodes(render()).some((node) => node?.props?.className?.includes?.("hud-git-merge-picker")));
  assert.equal(moduleOf(render(), "GitGraphView").props.mergePickerOpen, true, "打开页面级选择器时给提交菜单传收起标志");
  const picker = () => nodes(render()).find((node) => node?.props?.className?.includes?.("hud-git-merge-picker"));
  assert.match(picker().props.className, /hud-git-merge-picker/);
  const targetOf = (name) => {
    const menu = picker();
    return menu === undefined ? undefined : nodes(menu).find((node) => isMergeTarget(node) && textOf(node).startsWith(name));
  };
  await waitFor(() => targetOf("main"));
  const mainTarget = targetOf("main");
  assert.equal(mainTarget.props.disabled, false);
  const devTarget = targetOf("dev");
  assert.equal(devTarget.props.disabled, true, "当前分支作为目标应置灰");
  assert.equal(devTarget.props.title, "当前分支");
  assert.ok(targetOf("side"), "未检出的本地分支也可选择");
  mainTarget.props.onClick();
  await waitFor(() => findModal(render));
  const modal = findModal(render);
  const modalText = textOf(modal);
  assert.match(modalText, /dev\s*→\s*main/);
  assert.match(modalText, /主目录/);
  assert.ok(pathShown(modalText, fixture.root));
  assert.match(modalText, /仅合并已提交内容/);
  const confirm = nodes(modal).find((node) => node?.props?.className === "hud-btn-small hud-git-merge-submit");
  assert.ok(confirm);
  await confirm.props.onClick();
  await waitFor(() => !findModal(render));
  assert.equal(client.calls.some((call) => call.url.endsWith("/git/checkout")), false, "不应切换当前分支");
  const mergeCall = client.calls.find((call) => call.url.endsWith("/git/merge-branch"));
  assert.ok(mergeCall);
  assert.equal(mergeCall.payload.branch, "main");
  assert.equal(mergeCall.payload.deferSnapshot, true);
  assert.equal(mergeCall.payload.toMain, undefined);
  assert.equal((await gitIn(fixture.root, ["rev-parse", "--abbrev-ref", "HEAD"])).trim(), "main");
  assert.equal((await gitIn(fixture.devWorktree, ["rev-parse", "--abbrev-ref", "HEAD"])).trim(), "dev");
  assert.ok((await gitIn(fixture.root, ["ls-tree", "--name-only", "main"])).includes("dev.txt"));
  await waitFor(() => client.calls.filter((call) => call.url.endsWith("/git/graph")).length >= 2);
});

test("工作树会话分支菜单底部：合并到主目录当前分支", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  const { harness, client } = setupClient(fixture, fixture.devWorktree);
  const { render } = await mountGit(harness, client);
  const branchRow = nodes(render()).find((node) => node?.type === "button" && node?.props?.className === "hud-git-branch-row");
  assert.ok(branchRow);
  branchRow.props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: () => ({ bottom: 80, left: 20 }) } });
  const footerNode = () => {
    const menu = nodes(render()).find((node) => node?.props?.className === "hud-branch-menu");
    return menu === undefined ? undefined : nodes(menu).find((node) => node?.props?.className?.includes?.("hud-branch-merge-main"));
  };
  await waitFor(() => footerNode()?.props.disabled === false);
  const footer = footerNode();
  assert.equal(textOf(footer), "合并到主目录当前分支");
  assert.match(footer.props.title, /dev/);
  assert.match(footer.props.title, /main/);
  footer.props.onClick({ stopPropagation() {} });
  await waitFor(() => findModal(render));
  const modal = findModal(render);
  const modalText = textOf(modal);
  assert.match(modalText, /dev\s*→\s*main/);
  assert.match(modalText, /主目录/);
  assert.ok(pathShown(modalText, fixture.root));
  assert.match(modalText, /仅合并已提交内容/);
  const confirm = nodes(modal).find((node) => node?.props?.className === "hud-btn-small hud-git-merge-submit");
  await confirm.props.onClick();
  await waitFor(() => !findModal(render));
  const mergeCall = client.calls.find((call) => call.url.endsWith("/git/merge-branch"));
  assert.ok(mergeCall);
  assert.equal(mergeCall.payload.branch, "main");
  assert.equal(mergeCall.payload.toMain, true);
  assert.ok((await gitIn(fixture.root, ["ls-tree", "--name-only", "main"])).includes("dev.txt"));
  assert.equal((await gitIn(fixture.devWorktree, ["rev-parse", "--abbrev-ref", "HEAD"])).trim(), "dev");
  assert.equal(client.calls.some((call) => call.url.endsWith("/git/checkout")), false);
});

test("主目录会话不显示工作树合并入口；主目录有未提交修改时入口置灰", async () => {
  const branchBody = {
    branches: ["main", "wt-one-branch"],
    current: "wt-one-branch",
    worktrees: [
      { path: "/work/main", name: "main", branch: "main", main: true, current: false },
      { path: "/work/main/.agents/worktrees/wt-one", name: "wt-one", branch: "wt-one-branch", main: false, current: true },
    ],
  };
  const makeClient = (optionsBody, branchesBody) => hudClient({
    current: "sess",
    state: { current: "sess", byId: { sess: { cwd: "/work/main/.agents/worktrees/wt-one", updatedAt: 2, displayTitle: "Session" } } },
    workspaces: [{ workspaceId: "w1", path: "/work/main/.agents/worktrees/wt-one", title: "Wt", updatedAt: 2, sessionIds: ["sess"] }],
    language: "zh",
    respond: async (request) => (request.url.endsWith("/git/branches") ? { ok: true, ...branchesBody } : request.url.endsWith("/git/merge-options") ? { ok: true, ...optionsBody } : { ok: true }),
  });
  const openMenu = async (client, gitProps) => {
    const element = moduleOf(client.panel(), "GitModule");
    const render = client.mount({ ...element, props: { ...element.props, fold: false, git: gitProps, onGit() {} } });
    const row = nodes(render()).find((node) => node?.type === "button" && node?.props?.className === "hud-git-branch-row");
    row.props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: () => ({ bottom: 80, left: 20 }) } });
    return { render, getMenu: () => nodes(render()).find((node) => node?.props?.className === "hud-branch-menu") };
  };
  const dirtyClient = makeClient({
    current: { branch: "wt-one-branch", isMain: false, dirty: false },
    sourceAvailable: true,
    targets: [{ name: "main", available: false, reason: "target-dirty", worktree: { path: "/work/main", name: "main", main: true } }],
    main: { path: "/work/main", branch: "main", available: false, reason: "main-dirty" },
  }, branchBody);
  const dirtyMenu = await openMenu(dirtyClient, { isRepo: true, branch: "wt-one-branch", root: "/work/main/.agents/worktrees/wt-one", files: [] });
  const disabledFooter = await waitFor(() => {
    const menu = dirtyMenu.getMenu();
    return menu === undefined ? undefined : nodes(menu).find((node) => node?.props?.className?.includes?.("hud-branch-merge-main"));
  });
  assert.equal(disabledFooter.props.disabled, true);
  assert.equal(disabledFooter.props.title, "主目录有未提交修改");
  // 游离 HEAD：底部入口同样置灰，并显示源分支不可合并的原因。
  const detachedClient = makeClient({
    current: { branch: null, isMain: false, dirty: false },
    sourceAvailable: false,
    sourceReason: "detached-head",
    targets: [{ name: "main", available: true, reason: null, worktree: { path: "/work/main", name: "main", main: true } }],
    main: { path: "/work/main", branch: "main", available: true, reason: null },
  }, branchBody);
  const detachedMenu = await openMenu(detachedClient, { isRepo: true, branch: null, head: "abcdef1234567890abcdef1234567890abcdef12", root: "/work/main/.agents/worktrees/wt-one", files: [] });
  const detachedFooter = await waitFor(() => {
    const menu = detachedMenu.getMenu();
    return menu === undefined ? undefined : nodes(menu).find((node) => node?.props?.className?.includes?.("hud-branch-merge-main"));
  });
  assert.equal(detachedFooter.props.disabled, true);
  assert.equal(detachedFooter.props.title, "当前未在本地分支上，无法合并");
  const mainBranches = {
    branches: ["main", "wt-one-branch"],
    current: "main",
    worktrees: [
      { path: "/work/main", name: "main", branch: "main", main: true, current: true },
      { path: "/work/main/.agents/worktrees/wt-one", name: "wt-one", branch: "wt-one-branch", main: false, current: false },
    ],
  };
  const mainClient = makeClient({
    current: { branch: "main", isMain: true, dirty: false },
    sourceAvailable: true,
    targets: [],
    main: { path: "/work/main", branch: "main", available: false, reason: "main-current" },
  }, mainBranches);
  const mainMenu = await openMenu(mainClient, { isRepo: true, branch: "main", root: "/work/main", files: [] });
  await waitFor(() => mainMenu.getMenu());
  assert.equal(nodes(mainMenu.getMenu()).some((node) => node?.props?.className?.includes?.("hud-branch-merge-main")), false, "主目录会话不显示工作树合并入口");
});

test("Git graph 目标选择：未提交修改的目标与当前分支置灰并给出原因", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  await writeFile(join(fixture.root, "main.txt"), "dirty\n");
  const { harness, client } = setupClient(fixture, fixture.devWorktree);
  const { render } = await mountGit(harness, client);
  const graphButton = nodes(render()).find((node) => node?.type === "button" && node?.props?.title === "git 图谱");
  graphButton.props.onClick();
  await waitFor(() => moduleOf(render(), "GitGraphView"));
  const graph = client.mount(moduleOf(render(), "GitGraphView"));
  const mergeButton = nodes(render()).find((node) => node?.type === "button" && node?.props?.className === "hud-btn-small hud-git-merge-current-btn");
  assert.ok(mergeButton, "顶部合并按钮独立于提交右键菜单");
  mergeButton.props.onClick({ currentTarget: { getBoundingClientRect: () => ({ left: 40, bottom: 80 }) } });
  const target = (name) => nodes(render()).find((node) => isMergeTarget(node) && textOf(node).startsWith(name));
  await waitFor(() => target("main"));
  assert.equal(target("main").props.disabled, true);
  assert.equal(target("main").props.title, "目标目录有未提交修改");
  assert.equal(target("side").props.disabled, false);
});

test("Git graph 顶栏采用设置弹窗同款背景、分割线与关闭按钮 hover", () => {
  const css = hudClient().styles.join("\n");
  assert.match(css, /\.hud-git-graph-toolbar\{[^}]*display:flex[^}]*justify-content:flex-start/);
  assert.equal(css.includes("[data-hud-dialog=graph]>.hud-git-graph-toolbar .hud-graph-locate{"), false, "定位按钮不再使用专属蓝色样式");
  assert.match(css, /\[data-hud-dialog=graph\]>\.hud-git-graph-head\{[^}]*height:40px[^}]*background:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 3%,var\(--hud-surface-bg\)\)[^}]*border-bottom:1px solid color-mix\(in srgb,var\(--dsw-alias-label-primary\) 9%,transparent\)/);
  assert.match(css, /\[data-hud-dialog=graph\]>\.hud-git-graph-head \.hud-modal-close\{[^}]*border-radius:7px[^}]*background:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 6%,transparent\)/);
  assert.match(css, /\[data-hud-dialog=graph\]>\.hud-git-graph-head \.hud-modal-close:hover:not\(:disabled\)\{[^}]*background:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 11%,transparent\)/);
});

test("分离 HEAD 时提交右键合并项保留通用文案", async (t) => {
  const fixture = await makeFixture();
  t.after(() => cleanup(fixture));
  await gitIn(fixture.devWorktree, ["checkout", "-q", "--detach"]);
  const { harness, client } = setupClient(fixture, fixture.devWorktree);
  const { render } = await mountGit(harness, client);
  const graphButton = nodes(render()).find((node) => node?.type === "button" && node?.props?.title === "git 图谱");
  assert.ok(graphButton, "分离 HEAD 时仍可打开 git 图谱");
  graphButton.props.onClick();
  await waitFor(() => moduleOf(render(), "GitGraphView"));
  const graph = client.mount(moduleOf(render(), "GitGraphView"));
  const heads = nodes(graph()).filter((node) => node?.props?.className === "hud-git-head");
  assert.ok(heads.length > 0);
  heads[0].props.onContextMenu({ preventDefault() {}, clientX: 220, clientY: 210 });
  const graphMenu = () => nodes(graph()).find((node) => (node?.props?.className ?? "").split(" ").includes("hud-git-graph-menu") && !(node?.props?.className ?? "").includes("hud-git-merge-picker"));
  assert.ok(graphMenu(), "右键应打开提交菜单");
  assert.ok(nodes(graphMenu()).some((node) => textOf(node) === "合并至「当前分支」"), "分离 HEAD 时回退通用文案");
  assert.equal(nodes(graphMenu()).some((node) => textOf(node).includes("null")), false, "不回退成 null 分支名");
});
