// dsh-awesome-hud — v0.21.1：无变更文件时 commit 按钮仍可打开弹窗
//  1) 模块里的 commit 按钮不再因 stagedCount === 0 置灰
//  2) 弹窗内 AI generate / commit 在无暂存变更时置灰，并显示空态提示行
//  3) 动作函数自带兜底（回车或程序化触发也不会提交/生成）
//  4) 中英文案成对
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { clientSource as source, hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";
import { cleanupRepo, createHarness, createRepo, gitIn } from "./helpers/host-harness.mjs";

const ZERO_HINT = "gitCommitEmptyStaged";

/** 取 [from, to) 之间的源码片段。 */
const slice = (from, to, name) => {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  assert.ok(start > 0 && end > start, `定位不到${name}`);
  return source.slice(start, end);
};

test("模块动作区：commit 按钮不再按暂存数量置灰，仍绑定 openCommit", () => {
  const actions = slice('react.createElement("div", { className: "hud-git-actions" }', 'react.createElement(OfficialLocalChanges', "动作区");
  const commitStart = actions.indexOf('title: t("gitCommitTitle")');
  assert.ok(commitStart > 0, "动作区里应有 commit 按钮");
  const commitButton = actions.slice(Math.max(0, commitStart - 400), commitStart + 200);
  assert.match(commitButton, /onClick: openCommit/);
  assert.doesNotMatch(commitButton, /disabled: stagedCount === 0/, "commit 按钮不得再因无暂存而置灰");
  // git graph / revert 的置灰规则保持原样
  assert.match(actions, /disabled: revertableCount === 0 \|\| writing !== null,/, "revert 仍按可撤销数量置灰（并受写操作忙碌态约束）");
});

test("commit 弹窗：无暂存变更时三个按钮置灰，并显示空态提示行", () => {
  const modal = slice('className: "hud-modal-body hud-commit-modal-body"', "return react.createElement(react.Fragment, null,", "commit 弹窗");
  // AI generate
  assert.match(modal, /disabled: commitChecking \|\| aiBusy \|\| stagedCount === 0,/);
  // amend
  assert.match(modal, /disabled: commitChecking \|\| aiBusy \|\| writing !== null \|\| stagedCount === 0 \|\| !hasHead,/);
  // commit
  assert.match(modal, /disabled: commitChecking \|\| commitMessage\.trim\(\) === "" \|\| aiBusy \|\| writing !== null \|\| stagedCount === 0,/);
  // 空态提示替换统计行
  assert.match(modal, /stagedCount === 0\s*\n\s*\? t\("gitCommitEmptyStaged"\)\s*\n\s*: interpolate\(t\("gitCommitSummary"\), \{ count: stagedCount \}\)\),/);
  // 提示词区域仍在统计行之上，保持可查看/可修改
  const promptIndex = modal.indexOf("react.createElement(CommitPromptSection, null)");
  const noteIndex = modal.indexOf('className: "hud-commit-note"');
  assert.ok(promptIndex > 0 && noteIndex > promptIndex, "提示词区域必须仍可访问");
});

test("外部暂存后打开 commit 立即刷新，生成按钮无需等待轮询", async (spec) => {
  const root = await createRepo("hud-commit-open-");
  try {
    // 固定快照时钟，让测试在缓存有效期内完成，与执行机速度无关。
    const now = Date.now();
    spec.mock.method(Date, "now", () => now);
    const host = createHarness(root);
    const client = hudClient({
      current: "fixture",
      state: { byId: { fixture: { cwd: root } }, current: "fixture" },
      respond: ({ url, payload }) => host.call(url.split("/").at(-1), payload),
    });
    const gitModule = () => moduleOf(client.panel(), "GitModule");
    gitModule().props.onGit(await host.call("git"));
    await writeFile(join(root, "tracked.txt"), "edited\n");
    await gitIn(root, ["add", "--", "tracked.txt"]);
    assert.equal((await host.call("git")).counts.staged, 0, "普通快照仍在缓存有效期内");

    const element = gitModule();
    element.props.fold = false;
    const render = client.mount(element);
    const button = (key) => nodes(render()).find((node) => node.type === "button" && node.props.title === key);
    const generate = () => nodes(render()).find((node) => node.type === "button" && node.props["aria-label"] === "gitAiGenerate");
    const open = button("gitCommitTitle").props.onClick();
    assert.equal(generate().props.title, "gitLoading");
    assert.ok(generate().props.disabled);
    await open;
    assert.deepEqual(client.calls.map(({ payload }) => payload), [{ sessionId: "fixture", cwd: root, fresh: true }]);
    element.props.git = gitModule().props.git;
    assert.equal(element.props.git.counts.staged, 1);
    assert.equal(generate().props.disabled, false);
    assert.equal((await host.call("git")).counts.staged, 1, "普通读取复用强制刷新后的快照");

    nodes(render()).find((node) => node.props?.className === "hud-modal-close").props.onClick();
    await gitIn(root, ["restore", "--staged", "tracked.txt"]);
    await button("gitCommitTitle").props.onClick();
    element.props.git = gitModule().props.git;
    assert.equal(generate().props.title, ZERO_HINT);
    assert.ok(generate().props.disabled);
  } finally {
    await cleanupRepo(root);
  }
});

test("动作函数自带兜底：无暂存变更时不提交、不调用模型", () => {
  const doCommit = slice("const doCommit = async () => {", "const doAiGenerate", "doCommit");
  assert.match(doCommit, /if \(stagedCount === 0\) \{ toast\(t\("gitCommitEmptyStaged"\)\); return; \}/);
  const doAi = slice("const doAiGenerate = async () => {", "const onAiGenerateClick", "doAiGenerate");
  assert.match(doAi, /if \(stagedCount === 0\) \{ toast\(t\("gitCommitEmptyStaged"\)\); return; \}/);
  // 兜底必须发生在真正调用 host 之前
  assert.ok(doAi.indexOf("stagedCount === 0") < doAi.indexOf('call("git/commit-ai"'), "无暂存时不得发起生成");
  assert.ok(doCommit.indexOf("stagedCount === 0") < doCommit.indexOf('runWrite("git/commit"'), "无暂存时不得提交");
  const doAmend = slice("const doAmendCommit = async () => {", "const doAiGenerate", "doAmendCommit");
  assert.match(doAmend, /if \(stagedCount === 0\) \{ toast\(t\("gitCommitEmptyStaged"\)\); return; \}/);
  assert.match(doAmend, /if \(!hasHead\) \{ toast\(t\("gitAmendNoHead"\), "warn"\); return; \}/);
  assert.ok(doAmend.indexOf("stagedCount === 0") < doAmend.indexOf('runWrite("git/amend-commit"'), "无暂存时不得修订");
  assert.ok(doAmend.indexOf("!hasHead") < doAmend.indexOf('runWrite("git/amend-commit"'), "无上次提交时不得修订");
});

test("中英文案：空态提示键成对存在且措辞明确", () => {
  const { zh, en } = hudClient().dictionaries[0];
  assert.equal(typeof zh[ZERO_HINT], "string");
  assert.equal(typeof en[ZERO_HINT], "string");
  assert.match(zh[ZERO_HINT], /暂存/);
  assert.match(en[ZERO_HINT], /staged/i);
});

test("宿主侧同样拒绝空提交（回归保护）", () => {
  const host = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");
  assert.match(host, /if \(!before\.files\.some\(\(file\) => file\.staged === true\)\) throw Object\.assign\(new Error\("暂存区没有可提交的变更"\), \{ status: 400 \}\);/);
});
