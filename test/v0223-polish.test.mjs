// dsh-awesome-hud — v0.22.3：四项体验优化的回归。
//  1) 上下文模块折叠时保留进度条（默认开启；压缩/交接隐藏），可在 HUD 设置里关闭
//  2) 产物行悬浮操作栏：@ + 用默认应用打开（图标复用右键菜单的关联应用图标）
//  3) Git 变更文件与文件夹的悬浮操作栏最左新增 @
//  4) git graph 右上角「定位到 Head」：滚动到当前分支 HEAD 并短暂高亮
import assert from "node:assert/strict";
import test from "node:test";
import { clientSource, hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";
import {
  CONTEXT_SETTING_KEYS, defaultContextSettings, normalizeContextSettings, sanitizeContextPatch, isDefaultSettings,
} from "../lib/settings.js";

/** 用 ok() 代替 assert.match，失败时不把整份 bundle 打进报错。 */
function expectMatch(pattern, message) {
  assert.ok(pattern.test(clientSource), message);
}

/** 打开会话页的 HUD 面板（与其它客户端用例同一套 hudClient 运行时）。 */
function openPanel(extra = {}) {
  const projectionValues = {
    contextPressure: { projectedTokens: 200000, contextWindow: 1000000 },
    contextBreakdown: { systemTokens: 1000, toolsTokens: 500, messageTokens: 500 },
    sessionStats: null,
    tokenUsage: null,
  };
  const state = { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2, projectionValues } } };
  const client = hudClient({
    state,
    current: "sess",
    workspaces: [{ path: "/work/session", title: "session", updatedAt: 2, sessionIds: ["sess"] }],
    ...extra,
  });
  return client;
}

test("上下文折叠始终保留进度条：v0.25.3 移除 keepBarFolded 设置并忽略旧值", () => {
  assert.equal(CONTEXT_SETTING_KEYS.includes("keepBarFolded"), false, "host 白名单不再包含 keepBarFolded");
  assert.equal(Object.hasOwn(defaultContextSettings(), "keepBarFolded"), false, "默认设置不再包含折叠保留开关");
  assert.deepEqual(normalizeContextSettings({ keepBarFolded: false }), defaultContextSettings(), "旧配置里的关闭值被忽略");
  assert.deepEqual(normalizeContextSettings({ keepBarFolded: true }), defaultContextSettings(), "旧配置里的开启值也被忽略");
  assert.equal(sanitizeContextPatch({ keepBarFolded: false }), null, "写入侧不再接受已移除字段");
  assert.equal(isDefaultSettings({ context: { ...defaultContextSettings(), keepBarFolded: false } }), true, "残留旧字段不影响默认判定");
  // 设置页与中英文案均已移除开关。
  expectMatch(/label: t\("settingsContextBreakdown"\)/, "上下文卡片保留「始终显示占用明细」");
  const { zh, en } = hudClient().dictionaries[0];
  assert.equal(zh.settingsContextKeepBar, undefined);
  assert.equal(zh.settingsContextKeepBarHint, undefined);
  assert.equal(en.settingsContextKeepBar, undefined);
  assert.equal(en.settingsContextKeepBarHint, undefined);
});

test("上下文折叠始终保留进度条：旧设置关闭时折叠态也保留进度条并隐藏压缩/交接", () => {
  const client = openPanel();
  const context = moduleOf(client.panel(), "ContextModule");
  assert.ok(context, "会话页必须渲染上下文模块");
  const baseProps = { ...context.props };
  const settingsOn = { ...baseProps.settings, keepBarFolded: true };
  const settingsOff = { ...baseProps.settings, keepBarFolded: false };

  // 无论旧设置值如何，折叠后都渲染进度条行，压缩/交接（.hud-split）隐藏。
  const foldedOn = nodes(context.type({ ...baseProps, fold: true, settings: settingsOn }));
  const foldedRow = foldedOn.find((node) => node.props?.className === "hud-context-row hud-context-row-folded");
  assert.ok(foldedRow, "折叠态渲染保留进度条的行");
  assert.ok(nodes(foldedRow).some((node) => node.props?.className === "hud-bar"), "进度条仍在");
  assert.equal(nodes(foldedOn).some((node) => node.props?.className === "hud-split"), false, "折叠时隐藏压缩/交接按钮");

  // 旧版本保存的关闭值不再隐藏进度条。
  const foldedOff = nodes(context.type({ ...baseProps, fold: true, settings: settingsOff }));
  const foldedRowOff = foldedOff.find((node) => node.props?.className === "hud-context-row hud-context-row-folded");
  assert.ok(foldedRowOff, "旧设置关闭时折叠态仍渲染进度条行");
  assert.ok(nodes(foldedRowOff).some((node) => node.props?.className === "hud-bar"), "旧设置关闭时进度条仍在");
  assert.equal(nodes(foldedOff).some((node) => node.props?.className === "hud-split"), false);

  // 展开态：进度条 + 压缩按钮都在。
  const open = nodes(context.type({ ...baseProps, fold: false, settings: settingsOff }));
  const openRow = open.find((node) => node.props?.className === "hud-context-row");
  assert.ok(openRow, "展开态渲染进度条行");
  assert.ok(nodes(openRow).some((node) => node.props?.className === "hud-bar"));
  assert.ok(nodes(openRow).some((node) => node.props?.className === "hud-split"), "展开态保留压缩按钮");
});

/** 构造一份只包含必需字段的 git 快照。 */
function gitSnapshot(files) {
  return {
    isRepo: true,
    branch: "main",
    prefix: "",
    root: "/work/session",
    changedCount: files.length,
    counts: { staged: files.filter((file) => file.staged === true).length, unstaged: files.filter((file) => file.unstaged === true).length },
    revertable: files.filter((file) => file.unstaged === true).length,
    files,
  };
}

/** 渲染 Git 模块正文（不走真实轮询，直接给快照）。 */
function renderGit(client, snapshot, props = {}) {
  const git = moduleOf(client.panel(), "GitModule");
  assert.ok(git, "会话页必须渲染 Git 模块");
  return nodes(git.type({ ...git.props, git: snapshot, fold: false, ...props }));
}

/** 悬浮操作栏里的按钮（保持渲染顺序）。 */
function actionButtons(tree) {
  const bars = tree.filter((node) => node.props?.className === "hud-git-file-actions");
  assert.ok(bars.length > 0, "必须渲染悬浮操作栏");
  return { bars, buttons: nodes(bars[0]).filter((node) => node.type === "button") };
}

test("Git 悬浮操作栏：文件与文件夹最左都是 @ 按钮，无输入框时置灰", () => {
  const client = openPanel();
  const files = [
    { path: "docs/a.md", status: "M", staged: false, unstaged: true, added: 1, deleted: 0 },
    { path: "b.txt", status: "?", staged: false, unstaged: true },
  ];
  const listTree = renderGit(client, gitSnapshot(files), { sendSessionId: "sess" });
  const listActions = actionButtons(listTree);
  assert.equal(listActions.buttons[0].props["aria-label"], "chatAddToChat", "最左是 @");
  assert.equal(listActions.buttons[0].props["data-tone"], "info");
  assert.equal(nodes(listActions.buttons[0]).some((node) => node.props?.name === "at"), true);
  // 其余按钮顺序不变：暂存（+）→ 撤销 → 最右「···」（v0.24.3，无 tone）。
  assert.deepEqual(listActions.buttons.slice(1).map((node) => node.props["data-tone"]), ["info", "danger", undefined]);
  const listMore = listActions.buttons.at(-1);
  assert.equal(listMore.props["data-hud-more"], "git", "最右是「···」更多按钮");
  assert.equal(listMore.props["aria-haspopup"], "menu");
  assert.equal(typeof listMore.props.onClick, "function");
  // 无聊天输入框：@ 置灰并给出原因。
  const noTargetTree = renderGit(client, gitSnapshot(files), { sendSessionId: "" });
  const noTargetActions = actionButtons(noTargetTree);
  assert.equal(noTargetActions.buttons[0].props.disabled, true);
  assert.equal(noTargetActions.buttons[0].props.title, "chatAddNoTarget");
  // 已删除文件同样不能 @。
  const deletedTree = renderGit(client, gitSnapshot([{ path: "gone.md", status: "D", staged: false, unstaged: true }]), { sendSessionId: "sess" });
  assert.equal(actionButtons(deletedTree).buttons[0].props.disabled, true);

  // 文件树视图：文件夹行的操作栏最左同样是 @（批量引用目录）。
  const treeView = renderGit(client, gitSnapshot([{ path: "docs/a.md", status: "M", staged: false, unstaged: true }]), { sendSessionId: "sess", gitView: "tree" });
  const folderBar = treeView.find((node) => node.props?.className === "hud-git-file-actions hud-git-folder-actions");
  assert.ok(folderBar, "文件树渲染文件夹操作栏");
  const folderButtons = nodes(folderBar).filter((node) => node.type === "button");
  assert.equal(folderButtons[0].props["aria-label"], "chatAddToChat");
  assert.equal(folderButtons[0].props["data-tone"], "info");
});

test("折叠与下拉箭头统一为官方 chevron（模块头 / 文件树 / 交接菜单 / 提示词折叠）", () => {
  // 共用组件：优先官方 14px chevron，缺失时由 HudSelectGlyph 内联同路径 SVG。
  expectMatch(/function FoldChevron\(props\) \{\s*return react\.createElement\(HudSelectGlyph, \{ size: props\?\.size \?\? 14, className: props\?\.className \}\);/, "FoldChevron 复用 HudSelectGlyph");
  expectMatch(/function HudSelectGlyph\(props\) \{[\s\S]{0,260}IconChevronDownOutline14/, "下拉 glyph 使用官方 14px chevron");
  expectMatch(/const HUD_CHEVRON_PATH = "M11\.8486 5\.5/, "官方原语缺失时内联同路径 SVG");
  // 四个渲染点都换成 FoldChevron，不再使用文本三角。
  expectMatch(/className: "hud-module-fold",[\s\S]{0,420}\}, react\.createElement\(FoldChevron\)\) : null\);/, "模块头折叠按钮");
  expectMatch(/className: "hud-module-fold",[\s\S]{0,520}\}, react\.createElement\(FoldChevron\)\)\),/, "上下文模块折叠按钮");
  expectMatch(/className: "hud-git-tree-caret",[\s\S]{0,160}react\.createElement\(FoldChevron\)\)/, "Git 文件树目录箭头");
  expectMatch(/className: "hud-commit-prompt-chevron",[\s\S]{0,120}react\.createElement\(FoldChevron\)\)/, "提示词折叠箭头");
  expectMatch(/className: "hud-split-toggle",[\s\S]{0,520}react\.createElement\(FoldChevron, \{ size: 12 \}\)\)\)\),/, "交接下拉箭头");
  // 旋转方向保持原语义：展开朝下、折叠朝右；提示词展开时朝上。
  expectMatch(/\.hud-module-fold\[data-fold=true\]\{transform:rotate\(-90deg\)\}/, "折叠模块箭头朝右");
  expectMatch(/\.hud-git-tree-caret\[data-collapsed=true\]\{transform:rotate\(-90deg\)\}/, "折叠目录箭头朝右");
  expectMatch(/\.hud-commit-prompt\[data-open=true\] \.hud-commit-prompt-chevron\{transform:rotate\(180deg\)\}/, "提示词展开时箭头朝上");

  // 渲染结果：折叠按钮内部是一个 FoldChevron 元素（不再是文本节点）。
  const client = openPanel();
  const context = moduleOf(client.panel(), "ContextModule");
  const folded = nodes(context.type({ ...context.props, fold: true }));
  const foldButton = folded.find((node) => node.props?.className === "hud-module-fold");
  assert.ok(foldButton, "上下文模块折叠按钮存在");
  assert.ok(nodes(foldButton).some((node) => typeof node.type === "function" && node.type.name === "FoldChevron"), "折叠按钮渲染官方 chevron");
  const gitTree = renderGit(client, gitSnapshot([{ path: "docs/a.md", status: "M", staged: false, unstaged: true }]), { sendSessionId: "sess", gitView: "tree" });
  const caret = gitTree.find((node) => node.props?.className === "hud-git-tree-caret");
  assert.ok(caret, "文件树目录箭头存在");
  assert.ok(nodes(caret).some((node) => typeof node.type === "function" && node.type.name === "FoldChevron"), "目录箭头渲染官方 chevron");
});

test("git graph：顶部栏下方提供「定位到 Head」，点击递增定位序号", () => {
  // 结构和顺序：标题栏 → 工具栏（定位与合并按钮均靠左，样式相同）→ 列表正文。
  const headerAt = clientSource.indexOf('className: "hud-modal-head hud-git-graph-head"');
  const toolbarAt = clientSource.indexOf('className: "hud-git-graph-toolbar"', headerAt);
  const locateAt = clientSource.indexOf('className: "hud-btn-small hud-graph-locate"', toolbarAt);
  const mergeAt = clientSource.indexOf('className: "hud-btn-small hud-git-merge-current-btn"', toolbarAt);
  const bodyAt = clientSource.indexOf('className: "hud-modal-body"', toolbarAt);
  const closeAt = clientSource.indexOf("ref: closeBtnRef", headerAt);
  assert.ok(headerAt > 0 && toolbarAt > headerAt, "工具栏位于顶部栏下方");
  assert.ok(closeAt > headerAt && closeAt < toolbarAt, "关闭按钮位于顶部栏内");
  assert.ok(locateAt > toolbarAt && locateAt < bodyAt, "定位按钮位于顶部栏下方的操作行");
  assert.ok(mergeAt > locateAt && mergeAt < bodyAt, "合并按钮在定位按钮右侧的同一行");
  expectMatch(/title: t\("gitGraphLocateHead"\)/, "定位按钮带标题");
  expectMatch(/onClick: \(\) => setHeadLocateNonce\(\(prev\) => prev \+ 1\)/, "点击递增定位序号");
  // 传给 GitGraphView 并驱动滚动。
  expectMatch(/locateHeadNonce: headLocateNonce/, "定位序号传给 GitGraphView");
  expectMatch(/const \[headLocateNonce, setHeadLocateNonce\] = react\.useState\(0\);/, "父组件持有定位序号");
  expectMatch(/const headCommit = commits\.find\(\(commit\) => Array\.isArray\(commit\.refs\) && commit\.refs\.some\(\(ref\) => ref\.kind === "head"\)\)/, "按 HEAD 引用定位");
  expectMatch(/ref\.kind === "branch" && ref\.text === currentBranch/, "回退当前分支引用");
  expectMatch(/scrollIntoView\(\{ block: "center", behavior: "smooth" \}\)/, "滚动到 HEAD");
  expectMatch(/locateHandledRef\.current === nonce/, "同一次点击只定位一次");
  const locateEffectAt = clientSource.indexOf('if (headCommit === undefined) {');
  const locateEffect = clientSource.slice(locateEffectAt, locateEffectAt + 620);
  assert.match(locateEffect, /if \(hasMore && loadError === "" && onLoadMore !== null\) \{\s*if \(loadingMore !== true\) onLoadMore\(\);\s*return undefined;\s*\}/, "HEAD 不在当前页时继续加载，加载中保持等待且不提前记为已处理");
  assert.doesNotMatch(locateEffect, /else locateHandledRef\.current = nonce;/, "加载过程中不能提前结束本次定位");
  expectMatch(/setFlashHash\(headCommit\.hash\)/, "定位后短暂高亮该行");
  expectMatch(/"data-locate": flashHash === commit\.hash \? "true" : undefined/, "行上标记高亮态");
  // 修复：每次打开 graph 都回到最新提交，只有点击按钮才定位（清掉上一次的定位序号）。
  const openGraphStart = clientSource.indexOf("const openGraph = async () => {");
  const openGraphEnd = clientSource.indexOf("};", openGraphStart);
  const openGraphBody = clientSource.slice(openGraphStart, openGraphEnd);
  assert.match(openGraphBody, /setHeadLocateNonce\(0\);/, "打开 graph 时重置定位序号");
  assert.ok(openGraphBody.indexOf("setHeadLocateNonce(0);") < openGraphBody.indexOf("setGraphState("), "先清定位序号再重置列表");
  // 中英文案成对。
  const { zh, en } = hudClient().dictionaries[0];
  assert.equal(typeof zh.gitGraphLocateHead, "string");
  assert.equal(typeof en.gitGraphLocateHead, "string");
});
