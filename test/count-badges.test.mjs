// dsh-awesome-hud — v0.25.3：便笺与 Git 标题数字标签口径及配色。
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { clientSource as source, extractFunction, hudClient, moduleOf, nodes } from './helpers/client-harness.mjs';

const plain = (value) => JSON.parse(JSON.stringify(value));

function loadBadgeHelpers() {
  const context = vm.createContext({ Number, Math, String });
  vm.runInContext(`${extractFunction('noteCountBadge')}\n${extractFunction('gitCountBadge')}\nthis.helpers = { noteCountBadge, gitCountBadge };`, context);
  return context.helpers;
}

const fileOf = (path, staged, unstaged = !staged) => ({
  path, status: staged ? "M" : "?", staged, unstaged, added: 1, deleted: 0, mtime: 10, intentToAdd: false,
});

function snapshotOf(files, extra = {}) {
  return {
    isRepo: true,
    branch: "main",
    prefix: "",
    root: "/work/session",
    changedCount: files.length,
    counts: {
      staged: files.filter((file) => file.staged === true).length,
      unstaged: files.filter((file) => file.unstaged === true).length,
    },
    revertable: 0,
    files,
    ...extra,
  };
}

function makeGitClient() {
  const state = { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2 } } };
  return hudClient({
    state,
    current: "sess",
    workspaces: [{ path: "/work/session", title: "session", updatedAt: 2, sessionIds: ["sess"] }],
  });
}

/** 直接给 GitModule 注入快照，取 ModuleHead 的入参与真实渲染出的数字药丸。 */
function renderGitHead(snapshot, fold = false) {
  const client = makeGitClient();
  const git = moduleOf(client.panel(), "GitModule");
  assert.ok(git, "会话页应渲染 Git 模块");
  const tree = nodes(git.type({ ...git.props, git: snapshot, fold }));
  const head = tree.find((node) => node?.type?.name === "ModuleHead");
  assert.ok(head, "Git 模块应渲染 ModuleHead");
  const headTree = nodes(head.type(head.props));
  const pill = headTree.find((node) => typeof node.props?.className === "string" && node.props.className.includes("hud-module-pill"));
  return { head, pill };
}

test("展开态数字标签紧跟 git 名称；折叠态计数位于标题行右侧、折叠按钮之前", () => {
  const expanded = renderGitHead(snapshotOf([fileOf("a", true)]));
  assert.equal(expanded.head.props.countText, "1");
  assert.equal(expanded.head.props.countBesideTitle, true);
  assert.equal(expanded.pill.children[0], "1");
  const header = expanded.head.type(expanded.head.props);
  const label = header.children.find((node) => node?.props?.className === "hud-module-label");
  assert.equal(label.children[0].props.className, "hud-module-title");
  assert.match(label.children[1].props.className, /hud-module-pill/);
  assert.equal(header.children[2], null, "仓库态标题行不再有旧分支按钮");
  assert.equal(header.children.at(-1).props.className, "hud-module-fold");
  const collapsed = renderGitHead(snapshotOf([fileOf("a", true)]), true);
  assert.equal(collapsed.head.props.countText, "1");
  assert.equal(collapsed.head.props.countBesideTitle, false);
  const collapsedHeader = collapsed.head.type(collapsed.head.props);
  assert.equal(collapsedHeader.children[1].props.className, "hud-module-title hud-git-head-title");
  assert.match(collapsedHeader.children[3].props.className, /hud-module-pill/);
  assert.equal(collapsedHeader.children[4].props.className, "hud-module-fold");
  assert.match(source, /\.hud-module-label\{[^}]*flex:1 1 auto/);
  assert.match(source, /\.hud-module-head>\.hud-module-fold\{margin-inline-start:auto\}/);
});

test("便笺计数纯函数：只显示当前数量，达到/超过上限标黄，空列表不显示", () => {
  const { noteCountBadge } = loadBadgeHelpers();
  assert.equal(noteCountBadge(0, 5), null);
  assert.deepEqual(plain(noteCountBadge(2, 8)), { text: "2" });
  assert.deepEqual(plain(noteCountBadge(5, 5)), { text: "5", tone: "warn" });
  assert.deepEqual(plain(noteCountBadge(6, 5)), { text: "6", tone: "warn" });
  assert.equal(noteCountBadge(-1, 5), null);
});

test("Git 计数纯函数：只展示当前变更文件数量；变更区为空绿色，有未暂存文件黄色", () => {
  const { gitCountBadge } = loadBadgeHelpers();
  assert.equal(gitCountBadge(0, 0), null);
  assert.deepEqual(plain(gitCountBadge(19, 1)), { text: "19", tone: "warn" });
  assert.deepEqual(plain(gitCountBadge(19, 0)), { text: "19", tone: "success" });
  assert.deepEqual(plain(gitCountBadge(3, 2)), { text: "3", tone: "warn" });
  assert.deepEqual(plain(gitCountBadge(3, 0)), { text: "3", tone: "success" });
  assert.deepEqual(plain(gitCountBadge(24)), { text: "24", tone: "warn" }, "未提供变更区数量时保守标黄");
  assert.equal(gitCountBadge(NaN, 0), null);
});

test("Git 模块标题：只显示当前变更文件总数；变更区有文件标黄，全部完整暂存标绿", () => {
  const twoStagedOnePending = [fileOf("a.md", true, false), fileOf("b.js", true, true), fileOf("c.txt", false, true)];
  let rendered = renderGitHead(snapshotOf(twoStagedOnePending), true);
  assert.equal(rendered.head.props.countText, "3", "合并去重后的全部变更 3 个，不显示暂存比例");
  assert.equal(rendered.head.props.countTone, "warn");
  assert.equal(rendered.pill.children[0], "3");
  assert.equal(rendered.pill.props["data-tone"], "warn", "尚有未暂存变更时数字标签标黄");
  assert.equal(rendered.pill.props["data-pending"], undefined);

  rendered = renderGitHead(snapshotOf([fileOf("a.md", false, true), fileOf("b.js", false, true)]), true);
  assert.equal(rendered.head.props.countText, "2");
  assert.equal(rendered.head.props.countTone, "warn");
  assert.equal(rendered.pill.props["data-tone"], "warn");

  // 所有文件都在暂存区，但其中 b 还有未暂存改动、仍在变更区：标签必须仍为黄色。
  const allStaged = [fileOf("a.md", true, false), fileOf("b.js", true, true), fileOf("c.txt", true, false)];
  rendered = renderGitHead(snapshotOf(allStaged), true);
  assert.equal(rendered.head.props.countText, "3");
  assert.equal(rendered.head.props.countTone, "warn");
  assert.equal(rendered.pill.children[0], "3");
  assert.equal(rendered.pill.props["data-tone"], "warn", "即使文件已在暂存区，只要变更区仍有它就标黄");

  // 所有变更文件都完整暂存、变更区为空：绿色。
  const clean = [fileOf("a.md", true, false), fileOf("b.js", true, false), fileOf("c.txt", true, false)];
  rendered = renderGitHead(snapshotOf(clean), true);
  assert.equal(rendered.head.props.countText, "3");
  assert.equal(rendered.head.props.countTone, "success");
  assert.equal(rendered.pill.children[0], "3");
  assert.equal(rendered.pill.props["data-tone"], "success", "变更区为空时数字标签标绿");
});

test("Git 模块标题：旧快照缺 counts 时按文件列表计数；无变更不渲染标签", () => {
  const files = [fileOf("a.md", true, false), fileOf("b.js", false, true)];
  const legacy = snapshotOf(files, { counts: undefined, changedCount: 2 });
  let rendered = renderGitHead(legacy, true);
  assert.equal(rendered.head.props.countText, "2");
  assert.equal(rendered.head.props.countTone, "warn");
  rendered = renderGitHead(snapshotOf([fileOf("a.md", true, false)], { counts: undefined, changedCount: 1 }), true);
  assert.equal(rendered.head.props.countText, "1");
  assert.equal(rendered.head.props.countTone, "success", "缺 counts 时按文件列表判断变更区为空");

  rendered = renderGitHead(snapshotOf([], { changedCount: 0, counts: { staged: 0, unstaged: 0 } }), true);
  assert.equal(rendered.head.props.countText, null, "无变更时不显示数字标签");
  assert.equal(rendered.pill, undefined);
});

test("标题标签样式与接线：warn 黄、success 绿，写操作中仍显示进度文案", () => {
  assert.match(source, /const countTone = \["warn", "success", "error"\]\.includes\(props\.countTone\) \? props\.countTone : undefined;/);
  assert.match(source, /"data-tone": countTone,/);
  assert.match(source, /\.hud-module-pill\[data-tone=error\]\{color:var\(--dsw-alias-state-error-primary\)/);
  assert.match(source, /\.hud-module-pill\[data-tone=warn\]\{color:var\(--dsw-alias-state-warn-primary\);background:color-mix\(in srgb,var\(--dsw-alias-state-warn-primary\) 15%,transparent\)\}/);
  assert.match(source, /\.hud-module-pill\[data-tone=success\]\{color:var\(--dsw-alias-state-success-primary\);background:color-mix\(in srgb,var\(--dsw-alias-state-success-primary\) 15%,transparent\)\}/);
  assert.match(source, /\.hud-module-count\[data-tone=warn\]\{color:var\(--dsw-alias-state-warn-primary\)\}/);
  assert.match(source, /\.hud-module-count\[data-tone=success\]\{color:var\(--dsw-alias-state-success-primary\)\}/);
	assert.match(source, /countText: writing !== null \? t\("gitBusy"\) : isRepo && gitCount !== null \? gitCount\.text : null,/);
  assert.match(source, /countTone: writing !== null \|\| !isRepo \? undefined : gitCount\?\.tone,/);
  assert.match(source, /countText: noteCount\?\.text,\s*\n\s*countTone: noteCount\?\.tone,/);
});

test("Git 变更分组标题：staged / changes 右侧不再显示数字标签", () => {
  const start = source.indexOf("const renderGitGroupHead =");
  const end = source.indexOf("const renderFileGroups =", start);
  assert.ok(start > 0 && end > start);
  const groupHead = source.slice(start, end);
  assert.doesNotMatch(groupHead, /hud-git-group-count/);
  assert.doesNotMatch(groupHead, /String\(count\)/);
  assert.match(source, /renderGitGroupHead\("staged", "gitUnstageAllTitle"/);
  assert.match(source, /renderGitGroupHead\("changes", "gitStageAllTitle"/);
});
