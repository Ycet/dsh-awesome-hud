// dsh-awesome-hud — v0.28.1：切换 DSH 语言后 Git 模块文案刷新回归。
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const textOf = (node) => (typeof node === "string" ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(""));
const triggerText = (tree) => {
  const trigger = nodes(tree).find((node) => node?.type?.name === "GitFilesPanelTrigger");
  return trigger ? textOf(trigger.type(trigger.props)) : "";
};

const gitSnapshot = {
  isRepo: true,
  branch: "main",
  head: "abcdef1234567890abcdef1234567890abcdef12",
  root: "/work/repo",
  prefix: "",
  changedCount: 0,
  counts: { staged: 0, unstaged: 0 },
  files: [],
};

test("切换语言后 Git 模块收到新的 locale 属性并刷新分支类型与查看变更文件", async () => {
  const client = hudClient({
    current: "sess",
    state: { current: "sess", byId: { sess: { cwd: "/work/repo", updatedAt: 2, displayTitle: "Session" } } },
    workspaces: [{ workspaceId: "w1", path: "/work/repo", title: "repo", updatedAt: 2, sessionIds: ["sess"] }],
    language: "zh",
    extraServices: {
      sidebarRight: { openContent() {}, screen() { return null; } },
      sidebarRightTabs: { get: () => ({ kind: "gitFiles" }) },
    },
    respond: async (request) => {
      if (request.url.endsWith("/git/branches")) return { ok: true, branches: ["main"], current: "main", worktrees: [] };
      return { ok: true };
    },
  });
  const git = moduleOf(client.panel(), "GitModule");
  assert.ok(git, "会话页应渲染 Git 模块");
  assert.equal(git.props.locale, "zh", "中文语言值传入 Git 模块");
  const mountGit = (element) => client.mount({ ...element, props: { ...element.props, git: gitSnapshot, fold: false, showFiles: false, onGit() {} } });
  let tree = mountGit(git)();
  let text = textOf(tree);
  assert.match(text, /项目目录/, "中文分支行显示目录类型");
  assert.match(triggerText(tree), /查看变更文件/, "中文界面显示查看变更文件入口");

  client.setLanguage("en");
  const englishGit = moduleOf(client.panel(), "GitModule");
  assert.equal(englishGit.props.locale, "en", "切换语言后新的 locale 属性穿透 react.memo 比较");
  tree = mountGit(englishGit)();
  text = textOf(tree);
  assert.match(text, /Project directory/, "英文分支行显示目录类型");
  assert.match(triggerText(tree), /View changed files/, "英文界面显示查看变更文件入口");
  assert.equal(text.includes("项目目录"), false, "分支行不再残留中文目录类型");
  assert.equal(triggerText(tree).includes("查看变更文件"), false, "变更文件入口不再残留中文文案");
});

test("源码接线：HUD 订阅语言变化并把当前语言传给 MemoGitModule", async () => {
  const entry = await readFile(join(root, "src/client/entry.js"), "utf8");
  assert.match(entry, /function readActiveLocale\(\)/);
  assert.match(entry, /ctx\.locale\?\.getSnapshot\?\.\(\)\.active/);
  assert.match(entry, /ctx\.locale\?\.subscribe\?\.\(/);
  assert.match(entry, /const activeLocale = useActiveLocale\(\);/);
  assert.match(entry, /react\.createElement\(MemoGitModule, \{[\s\S]{0,220}locale: activeLocale,/);
  assert.match(entry, /const MemoGitModule = react\.memo\(GitModule\);/);
});

test("Git 模块三个操作按钮与变更菜单文案随语言切换", async () => {
  const client = hudClient({
    current: "sess",
    state: { current: "sess", byId: { sess: { cwd: "/work/repo", updatedAt: 2, displayTitle: "Session" } } },
    workspaces: [{ workspaceId: "w1", path: "/work/repo", title: "repo", updatedAt: 2, sessionIds: ["sess"] }],
    language: "zh",
    extraServices: {
      sidebarRight: { openContent() {}, screen() { return null; } },
      sidebarRightTabs: { get: () => ({ kind: "gitFiles" }) },
    },
    respond: async (request) => {
      if (request.url.endsWith("/git/branches")) return { ok: true, branches: ["main"], current: "main", worktrees: [] };
      return { ok: true };
    },
  });
  const actionTexts = (element) => {
    const render = client.mount({ ...element, props: { ...element.props, git: gitSnapshot, fold: false, showFiles: true, onGit() {} } });
    return nodes(render()).filter((node) => node?.type === "button" && (node?.props?.className ?? "").split(" ").includes("hud-git-btn")).map(textOf);
  };
  const git = moduleOf(client.panel(), "GitModule");
  assert.deepEqual(actionTexts(git), ["git 图谱", "提交", "丢弃变更"], "中文界面三个操作按钮显示中文");
  const { zh, en } = client.dictionaries[0];
  assert.equal(zh.gitAddToStage, "暂存文件");
  assert.equal(zh.gitAddFolderToStage, "暂存文件夹");
  assert.equal(zh.gitRemoveFromStage, "移除暂存");
  assert.equal(zh.gitRevertOption, "丢弃变更");
  assert.equal(zh.gitMergeInto, "合并至「{branch}」");
  assert.equal(zh.gitMergeToCurrent, "合并至「当前分支」");
  assert.equal(en.gitGraph, "git graph");
  assert.equal(en.gitCommitTitle, "commit");
  assert.equal(en.gitRevertOption, "discard");
  assert.equal(en.gitAddToStage, "add to stage");
  assert.equal(en.gitAddFolderToStage, "add to stage");
  assert.equal(en.gitRemoveFromStage, "remove from stage");
  assert.equal(en.gitMergeInto, "Merge into {branch}");
  client.setLanguage("en");
  const englishGit = moduleOf(client.panel(), "GitModule");
  assert.deepEqual(actionTexts(englishGit), ["git graph", "commit", "discard"], "英文界面显示 git graph / commit / discard");
});
