// dsh-awesome-hud — 回归：HUD 内 Git 提交后，变更文件浮窗 / 侧栏立即刷新
// 旧问题：变更文件内容页只靠自己的 5s 轮询，HUD 里 commit 完成后仍显示提交前的文件列表。
// 修复：Git 写操作统一经 emitGitResult 广播，其他挂载中的 Git 视图收到 refreshRequired 后立即重拉快照。
import assert from "node:assert/strict";
import test from "node:test";
import { hudClient, moduleOf, nodes, settled } from "./helpers/client-harness.mjs";

const byClass = (tree, className) => nodes(tree).filter((node) => typeof node?.props?.className === "string" && node.props.className.split(/\s+/).includes(className));

test("端到端：HUD 内提交后变更文件浮窗立即显示提交后的空列表，不等待 5s 轮询", async () => {
  const current = "fixture";
  const cwd = "/repo";
  const definitions = new Map();
  const dirty = {
    ok: true,
    isRepo: true,
    branch: "main",
    changedCount: 1,
    counts: { staged: 1, unstaged: 0 },
    files: [{
      path: "a.txt", status: "M", staged: true, unstaged: false,
      stagedStats: { added: 1, deleted: 0 }, added: 1, deleted: 0,
    }],
  };
  const clean = {
    ok: true,
    isRepo: true,
    branch: "main",
    changedCount: 0,
    counts: { staged: 0, unstaged: 0 },
    files: [],
  };
  let snapshot = dirty;
  const client = hudClient({
    current,
    state: { current, byId: { [current]: { cwd } } },
    effectFilter: (label) => /styles|dictionaries|awesome-hud-git-files tab/.test(label),
    respond: ({ url }) => {
      if (url.endsWith("/git/commit")) {
        snapshot = clean;
        return { ok: true, refreshRequired: true };
      }
      if (url.endsWith("/git")) return snapshot;
      return { ok: true };
    },
    extraServices: {
      sidebarRightTabs: {
        register: (definition) => {
          definitions.set(definition.kind, definition);
          return () => definitions.delete(definition.kind);
        },
        get: (kind) => definitions.get(kind),
      },
      sidebarRight: { screen: () => ({ sessionId: current }), openContent: () => {} },
    },
  });

  // 1. 写入 HUD 初始快照（带 1 个已暂存文件）。
  const initialHud = moduleOf(client.panel(), "GitModule");
  initialHud.props.onGit(dirty);

  // 2. 挂载变更文件浮窗 / 侧栏内容页，并执行它的 effect（轮询 + 写入广播订阅）。
  const slot = client.slotEntries.find(({ meta }) => meta.name === "sidebar.right.pane.tab" && definitions.has(meta.key));
  assert.ok(slot, "应注册变更文件内容槽位");
  const signal = new AbortController().signal;
  const params = { sessionId: current, localChangesSessionId: current, cwd, gitView: "list", sendSessionId: current };
  const content = slot.Component({ useTabInfo: () => ({ tab: { visible: true, signal, navigation: { params } } }) });
  const renderFloating = client.mount(content);
  const floatingEffectStart = client.effects.length;
  renderFloating();
  const floatingCleanup = client.effects.slice(floatingEffectStart).map((effect) => effect());
  await settled();
  const before = renderFloating();
  const beforeTree = before.type(before.props);
  assert.equal(byClass(beforeTree, "hud-git-files-panel")[0].props["data-state"], "changes");
  assert.equal(byClass(beforeTree, "hud-git-file-row").length, 1, "提交前浮窗仍显示暂存文件");

  // 3. 渲染 HUD 内联 GitModule 并订阅写入广播。
  const hudElement = moduleOf(client.panel(), "GitModule");
  const hudSubEffect = client.effects.find((effect) => String(effect).includes("subscribeGitSnapshot"));
  assert.ok(hudSubEffect, "HUD 面板应订阅其它 Git 视图的写入广播");
  const hudCleanup = hudSubEffect();
  hudElement.props.fold = false;
  const renderHud = client.mount(hudElement);

  // 4. 走真实提交流程：打开弹窗 → 填提交信息 → 点击确认提交。
  const findButton = (key) => nodes(renderHud()).find((node) => node.type === "button" && node.props.title === key);
  await findButton("gitCommitTitle").props.onClick();
  renderHud();
  const input = nodes(renderHud()).find((node) => node.type === "textarea" && node.props.className === "hud-commit-input");
  assert.ok(input, "应渲染提交信息输入框");
  input.props.onChange({ target: { value: "feat: test commit" } });
  renderHud();
  const confirm = nodes(renderHud()).find((node) => node.type === "button"
    && (node.children ?? []).includes("gitConfirmCommit"));
  assert.ok(confirm, "应渲染确认提交按钮");
  const gitReadsBefore = client.calls.filter((call) => call.url.endsWith("/git")).length;
  await confirm.props.onClick();
  await settled();
  await settled();
  await settled();

  // 5. 提交后浮窗无需等定时器：立即重新读取快照并切到干净状态。
  const after = renderFloating();
  const afterTree = after.type(after.props);
  assert.equal(byClass(afterTree, "hud-git-files-panel")[0].props["data-state"], "clean", "提交后浮窗应立即显示干净工作区");
  assert.equal(byClass(afterTree, "hud-git-file-row").length, 0, "提交前的暂存文件行应立即消失");
  assert.ok(client.calls.filter((call) => call.url.endsWith("/git")).length > gitReadsBefore, "提交后应立即再次请求 git 快照");
  assert.equal(client.calls.filter((call) => call.url.endsWith("/git/commit")).length, 1);

  hudCleanup?.();
  floatingCleanup.forEach((dispose) => dispose?.());
});
