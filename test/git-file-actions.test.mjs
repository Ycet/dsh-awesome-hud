import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { resolveChangesReview } from '../lib/index.js';
import { hudClient, moduleOf, nodes } from './helpers/client-harness.mjs';

const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
const clip = (a, b) => source.slice(source.indexOf(a), source.indexOf(b, source.indexOf(a)));

test('HUD 面板上下滑动不展示滚动条（v0.17.0）', () => {
  // scrollbar-width:none + WebKit 滚动条宽度 0；旧的「滚动时显示、停止后渐隐」逻辑必须移除，
  // 否则 scrollbar-width:thin 会重新占用 6px 并出现可见滑块。
  assert.match(source, /\.hud-panel-body\{[^}]*scrollbar-width:none/);
  assert.match(source, /\.hud-panel-body::-webkit-scrollbar\{width:0;height:0;display:none\}/);
  assert.doesNotMatch(source, /data-scrolling|data-fading|onPanelScroll/);
  assert.match(source, /className: "hud-panel-body", ref: bodyRef \}/);
});

test('文件行左键优先打开官方「本地变更」，右键弹原菜单', () => {
  // 左键不再走 openFileMenu；右键才 preventDefault 并打开菜单。
  // v0.20.0：renderFileRow 改为块级函数（先拆文件名 / 相对目录，再渲染按钮）。
  assert.match(source, /const renderFileRow = \(file, group, depth = 0\) => \{/);
  assert.match(source, /const parts = splitRelativePath\(file\.path\);/);
  assert.match(source, /onClick: \(\) => openFileDiff\(file, group\)/);
  assert.match(source, /onContextMenu: \(event\) => \{\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*openFileMenu\(event, file, group\);/s);
  assert.doesNotMatch(source, /title: file\.path/);
  // 文件行必须带可访问名（原生 title 被自定义提示取代后仍能被读屏识别）。
  assert.match(source, /"aria-label": file\.path/);
  // 右键菜单仍可用键盘打开：Shift+F10 / 菜单键。
  assert.match(source, /event\.key !== "ContextMenu" && !\(event\.shiftKey && event\.key === "F10"\)/);
  assert.match(source, /openFileMenu\(event, file, group\);/);

  const local = source.indexOf('openOfficialGitFileDiff(props.localChangesSessionId, file.path, group)');
  const official = source.indexOf('call("git/changes-review"');
  const fallback = source.indexOf('openGitFileDiff(props.sessionId, file, group)');
  const preview = source.indexOf('openFilePreview(file)');
  assert.ok(local > 0 && official > local && fallback > official, '本地变更优先，旧入口依次回退');
  assert.ok(preview > fallback, 'better-sidebar 之后退回官方文件预览');
  assert.match(source, /sidebarRight\.openResource\(review\.address, \{ params: \{ index: review\.index \} \}\)/);
  assert.match(source, /call\("git\/file-preview", \{ \.\.\.gitTarget, path: file\.path \}\)/);
});

test('官方「本地变更」定位仓库根相对路径，同一标签页切换暂存范围', () => {
  const sessionId = 'session-1';
  const tabId = 'changes-tab';
  const address = `dsh-resource://forge-changes/${sessionId}/local`;
  const entry = { options: { key: '@deepseek-ai/dsh-experimental-client-ui-forge/changes' } };
  const calls = [];
  let opened = false;
  let choices;
  const store = {
    getSnapshot: () => ({ byTab: { [tabId]: choices } }),
    actions: {
      navigated(id, revision) {
        assert.equal(id, tabId);
        choices = { scope: 'branch', navigated: revision, lens: 'all' };
      },
      scoped(id, scope) { assert.equal(id, tabId); choices.scope = scope; },
    },
  };
  const services = {
    forgeChanges: {
      address: () => address,
      open: (target, params) => {
        calls.push([target, params]);
        opened = true;
      },
    },
    sidebarRight: {
      tabsIn: () => opened ? [{ id: tabId, kind: 'forge-changes', contentId: address }] : [],
    },
    slots: {
      entriesOfSlot: () => [entry],
      hostFace: () => ({
        scope: () => ({ current: { getSnapshot: () => ({ key: sessionId }) } }),
        storeOf: (target) => { assert.equal(target, entry); return store; },
      }),
    },
  };
  const context = vm.createContext({ ctx: { get: (key) => services[key] } });
  vm.runInContext(clip('function setOfficialGitDiffScope', '/** 读取官方会话面板的行样式作用域'), context);
  assert.equal(context.openOfficialGitFileDiff(sessionId, 'sub/同名 file.txt', 'staged'), true);
  assert.deepEqual(choices, { scope: 'staged', navigated: -1, lens: 'all' });
  choices.navigated = 1;
  assert.equal(context.openOfficialGitFileDiff(sessionId, 'sub/同名 file.txt', 'changes'), true);
  assert.deepEqual(choices, { scope: 'unstaged', navigated: 1, lens: 'all' });
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), Array.from({ length: 2 }, () => [
    { sessionId, source: { kind: 'local' } }, { path: 'sub/同名 file.txt' },
  ]));
  delete services.forgeChanges;
  assert.equal(context.openOfficialGitFileDiff(sessionId, 'sub/同名 file.txt', 'staged'), false);
});

test('悬停文件/文件夹行 0.2s 后在 HUD 面板外侧显示信息卡（v0.25.1）', () => {
  assert.match(source, /onMouseEnter: \(event\) => scheduleFileTip\(event, file, group, "file"\)/);
  assert.match(source, /onMouseEnter: \(event\) => scheduleFileTip\(event, node, group, "folder"\)/);
  assert.match(source, /onMouseLeave: scheduleFileTipClose/);
  assert.match(source, /const scheduleFileTipClose = \(\) => \{[\s\S]*?armHoverTipClose\(fileTipCloseTimerRef, window, \(\) => setFileTip\(null\)\);/);
  assert.match(source, /onMouseEnter: cancelFileTipClose,\s*\n\s*onMouseLeave: scheduleFileTipClose,/);
  assert.match(source, /\.hud-info-tip\{[^}]*pointer-events:auto;-webkit-user-select:text;user-select:text;cursor:text/);
  assert.equal(source.match(/onMouseMove: filesOnly \? moveFileTip : undefined/g)?.length, 2);
  assert.match(source, /\}, FILE_TIP_DELAY_MS\);/);
  assert.match(source, /hudOutsideTipStyle\(anchorEl, 340\)/);
  // v0.27.3：浮窗与侧栏改为鼠标左右侧定位，内联列表继续贴 HUD 面板外侧。
  assert.match(source, /filePointerRef.current = hudPointerOf\(event, anchorEl\);/);
  assert.match(source, /filesOnly \? hudPointerTipStyle\(pointer, 340, 220\) : hudOutsideTipStyle\(anchorEl, 340\)/);
  assert.match(source, /hudHoverCardContent\(gitChangeHoverInfo\(fileTip, props\.git\?\.root, t\)\)/);
  // 文件四行：名称 / 绝对路径 / 编辑时间 / 暂存状态；文件夹三行：名称 / 绝对路径 / 暂存状态。
  assert.match(source, /function gitChangeHoverInfo\(tip, root, translate\) \{/);
  assert.match(source, /path: absoluteOf\(file\.path\),/);
  assert.match(source, /timeText: time === "" \? t\("hoverEditedAtUnknown"\) : interpolate\(t\("hoverEditedAt"\), \{ time \}\),/);
  assert.match(source, /setFileTip\(\{ target, group, kind, style \}\);/);
  // 文件夹行不再依赖原生 title 触发慢速浏览器提示。
  assert.doesNotMatch(source, /"aria-expanded": !collapsed,\s*\n\s*title: node\.path/);
  // v0.28.1：git graph 提交记录的悬停提示同样统一为 0.2s。
  assert.match(source, /const hoverTip = \(event, commit\) => \{[\s\S]*?\}, FILE_TIP_DELAY_MS\);/);
  assert.match(source, /className: "hud-info-tip"/);
  assert.match(source, /className: "hud-file-tip"/);
  assert.match(source, /role: "tooltip"/);
  // 滚动/缩放时隐藏，避免提示停在已经移走的行上方。
  assert.match(source, /window\.addEventListener\("scroll", hide, true\)/);
});

test('原生 Git 文件列表移开即隐藏悬停框，内联列表仍延迟隐藏', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const current = 'fixture';
  const client = hudClient({ current, state: { current, byId: { [current]: { cwd: '/repo' } } } });
  const git = moduleOf(client.panel(), 'GitModule');
  const snapshot = { isRepo: true, branch: 'main', files: [{ path: 'file.txt', status: 'M', unstaged: true }] };
  const anchor = {
    getBoundingClientRect: () => ({ left: 1024, right: 1260, top: 160, bottom: 188 }),
    closest: () => ({ getBoundingClientRect: () => ({ left: 990, right: 1280, top: 80, bottom: 600 }) }),
  };
  const tip = (tree) => nodes(tree).find(node => node.props?.role === 'tooltip');
  const row = (tree) => nodes(tree).find(node => node.props?.className === 'hud-git-file-btn');
  for (const filesOnly of [true, false]) {
    const render = client.mount({ ...git, props: { ...git.props, fold: false, git: snapshot, filesOnly } });
    row(render()).props.onMouseEnter({ currentTarget: anchor });
    assert.equal(tip(render()), undefined);
    t.mock.timers.tick(200);
    const hovered = render();
    assert.ok(tip(hovered), '停留 200ms 后显示悬停框');
    assert.equal(tip(hovered).props.style.pointerEvents, filesOnly ? 'none' : undefined);
    row(hovered).props.onMouseLeave();
    assert.equal(Boolean(tip(render())), !filesOnly);
    t.mock.timers.tick(200);
    assert.equal(tip(render()), undefined);
  }
});

test('git graph 悬停提示：提交带分支/标签时一并展示（v0.17.0）', () => {
  // 行内标签与悬停提示共用同一个「可见引用」过滤器（排除 HEAD 符号引用）。
  assert.match(source, /function visibleCommitRefs\(commit\) {/);
  assert.match(source, /const refs = visibleCommitRefs\(commit\);/);
  assert.match(source, /const tipRefs = tip === null \? \[\] : visibleCommitRefs\(tip\.commit\);/);
  assert.match(source, /className: "hud-git-tip-refs"/);
  assert.match(source, /className: "hud-git-ref hud-git-tip-ref"/);
  assert.match(source, /ref\.kind === "branch" \? react\.createElement\(BranchIcon, \{ size: 11 \}\) : null/);
  assert.match(source, /\.hud-git-tip-refs\{display:flex;flex-wrap:wrap/);
  // aria-label 也带上分支/标签，读屏与视觉提示一致。
  assert.match(source, /refs\.map\(\(ref\) => ref\.text\)\.join\(" · "\)/);
});

test('diff tab seed 与 better-sidebar 的 id/内容约定一致（v0.17.0 回归）', () => {
  const context = vm.createContext({});
  vm.runInContext(clip('function buildGitDiffTab', 'function GitModule'), context);

  const changed = JSON.parse(JSON.stringify(context.buildGitDiffTab({ path: 'dsh-awesome-hud/README_en.md', status: 'M' }, 'changes')));
  assert.deepEqual(changed, {
    type: 'diff',
    id: 'diff:w::u:dsh-awesome-hud/README_en.md',
    title: 'README_en.md',
    diff: { kind: 'worktree', path: 'dsh-awesome-hud/README_en.md', staged: false },
  });

  const staged = JSON.parse(JSON.stringify(context.buildGitDiffTab({ path: 'src/a.ts', status: 'M' }, 'staged')));
  assert.equal(staged.id, 'diff:w::s:src/a.ts');
  assert.equal(staged.diff.staged, true);
  assert.equal(staged.title, 'a.ts');

  // 未跟踪文件：git diff 永远为空，必须带 untracked 让查看器走全文件新增兜底。
  const untracked = JSON.parse(JSON.stringify(context.buildGitDiffTab({ path: '月累+实时家电销售岗数据通报 10月全月.xlsx', status: '?' }, 'changes')));
  assert.equal(untracked.diff.untracked, true);
  assert.equal(untracked.diff.staged, false);

  // git add -N 的预登记文件（porcelain ` A`）同样没有普通 diff，按全文件新增读取。
  const intent = JSON.parse(JSON.stringify(context.buildGitDiffTab({ path: 'new.ts', status: 'A', intentToAdd: true }, 'changes')));
  assert.equal(intent.diff.untracked, true);
  assert.equal(intent.diff.staged, false);
});

test('openGitFileDiff 交给 betterSidebar.openTab；未安装时返回 false 而不是抛错（v0.17.0）', () => {
  const calls = [];
  const sidebar = { openTab: (seed, scope) => calls.push([seed, scope]) };
  const withSidebar = vm.createContext({ ctx: { get: name => name === 'betterSidebar' ? sidebar : undefined } });
  vm.runInContext(clip('function buildGitDiffTab', 'function GitModule'), withSidebar);
  assert.equal(withSidebar.openGitFileDiff('session-1', { path: 'a/b.ts', status: 'M' }, 'changes'), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0].type, 'diff');
  assert.equal(calls[0][0].diff.path, 'a/b.ts');
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0][1])), { sessionId: 'session-1' });

  // 有会话 cwd 时随 scope 传给 better-sidebar，供未跟踪文件的全文件读取兜底。
  const withCwd = vm.createContext({ ctx: { get: name => name === 'betterSidebar'
    ? { openTab: (seed, scope) => calls.push([seed, scope]) }
    : name === 'sessions' ? { list: { getSnapshot: () => ({ byId: { 'session-1': { cwd: '/workspace/repo' } } }) } } : undefined } });
  vm.runInContext(clip('function buildGitDiffTab', 'function GitModule'), withCwd);
  assert.equal(withCwd.openGitFileDiff('session-1', { path: 'a/b.ts', status: 'M' }, 'changes'), true);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1)[1])), { sessionId: 'session-1', cwd: '/workspace/repo' });

  const missing = vm.createContext({ ctx: { get: () => undefined } });
  vm.runInContext(clip('function buildGitDiffTab', 'function GitModule'), missing);
  assert.equal(missing.openGitFileDiff('session-1', { path: 'a/b.ts', status: 'M' }, 'changes'), false);
});

test('diff 打开失败有中英文可读提示（v0.21.4 更新文案）', () => {
  assert.match(source, /gitDiffUnavailable: "无法打开该文件：安装并启用 dsh-better-sidebar 可查看工作树 diff。"/);
  assert.match(source, /gitDiffOpenFailed: "打开 git diff 失败：\{detail\}"/);
  assert.match(source, /gitDiffUnavailable: "Cannot open the file: install and enable dsh-better-sidebar to view its working-tree diff."/);
  assert.match(source, /gitDiffOpenFailed: "Failed to open the git diff: \{detail\}"/);
  assert.match(source, /toast\(t\("gitDiffUnavailable"\)\)/);
  assert.match(source, /toast\(interpolate\(t\("gitDiffOpenFailed"\), \{ detail: error\?\.message \?\? String\(error\) \}\)\)/);
});

test('官方「第 N 轮改动」review 坐标：逐轮回退、按路径边界匹配、不按 basename 猜（v0.21.4）', () => {
  const events = [
    { type: 'workspace/changes', seq: 10, data: { turn: 1 } },
    { type: 'tool/result', seq: 11 },
    { type: 'workspace/changes', seq: 20, data: { turn: 2 } },
  ];
  const summaries = {
    10: { turn: 1, files: [{ path: 'old-file.ts', display: 'old-file.ts' }] },
    20: { turn: 2, files: [
      { path: 'dsh-awesome-hud/README_en.md', display: 'dsh-awesome-hud/README_en.md' },
      { path: 'src/a.ts', display: 'src/a.ts' },
      { path: 'dsh-archive-manager/package.json', display: 'dsh-archive-manager/package.json' },
    ] },
  };
  const summaryFor = seq => summaries[seq];

  const exact = resolveChangesReview(events, summaryFor, 'session/1', 'dsh-awesome-hud/README_en.md');
  assert.deepEqual(exact, {
    address: 'dsh-resource://changes-review/session/session%2F1/20/2',
    index: 0,
    seq: 20,
    turn: 2,
  });
  // 文件可能在上几轮改过：最新一轮没有就继续向前找，不能直接放弃。
  const older = resolveChangesReview(events, summaryFor, 's', 'old-file.ts');
  assert.equal(older.turn, 1, '回退到第 1 轮');
  assert.equal(older.index, 0);

  // HUD 路径相对仓库根、摘要路径相对会话 cwd：cwd 在仓库子目录时用已验证的前缀换算为工作区相对路径。
  const nested = resolveChangesReview(events, seq => (seq === 20 ? { turn: 2, files: [{ path: 'docs/a.md' }] } : undefined), 's', 'pkg/docs/a.md', 'pkg/');
  assert.equal(nested.index, 0);
  assert.equal(nested.turn, 2);

  // v0.21.4 回归：同 basename 不同目录不算命中（点 dsh-awesome-hud/package.json 不能打开 archive-manager 的）。
  assert.equal(resolveChangesReview(events, summaryFor, 's', 'dsh-awesome-hud/package.json'), null);
  assert.equal(resolveChangesReview(events, summaryFor, 's', 'dsh-awesome-hud/client.js'), null);
  // 同名多文件时不猜测。
  const ambiguous = { 20: { turn: 2, files: [{ path: 'a/x.ts' }, { path: 'b/x.ts' }] } };
  assert.equal(resolveChangesReview(events, seq => ambiguous[seq], 's', 'c/x.ts'), null);
  // 摘要被释放/服务缺失、无 workspace/changes 事件、非法轮号。
  assert.equal(resolveChangesReview(events, () => undefined, 's', 'src/a.ts'), null);
  assert.equal(resolveChangesReview([{ type: 'tool/result', seq: 1 }], summaryFor, 's', 'src/a.ts'), null);
  assert.equal(resolveChangesReview([{ type: 'workspace/changes', seq: 30, data: { turn: 0 } }], () => ({ turn: 0, files: [{ path: 'src/a.ts' }] }), 's', 'src/a.ts'), null);
});
