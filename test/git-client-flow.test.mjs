// dsh-awesome-hud — Git 模块客户端链路回归
//
// 客户端 bundle 的交互状态依赖真实 React 重渲染，这里沿用仓库既有做法：从 bundle 中
// 抽取处理函数，在桩环境里运行，断言「发出哪些请求、带什么参数、给出什么提示」。
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { clientSource, extractConst, extractArrowHandler, extractFunction as extractRaw, hudClient, moduleOf, nodes } from './helpers/client-harness.mjs';

test('保存和恢复 Git 提交提示词均显示成功 toast', async () => {
  const toasts = [];
  const source = extractRaw('CommitPromptSection');
  const sourceStart = source.indexOf('const save = async (value) => {');
  const handler = source.slice(sourceStart, source.indexOf('return react.createElement', sourceStart));
  const context = {
    saving: false, defaultPrompt: '默认提示词',
    call: async (_route, { prompt }) => ({ custom: prompt, default: '默认提示词' }),
    t: (key) => key,
    setSaving() {}, setNote() {}, setInfo() {}, setDraft() {},
    toast: (message, kind) => toasts.push({ message, kind }),
  };
  const save = vm.runInNewContext(`${handler}\nsave;`, context);
  await save('自定义提示词');
  await save('');
  assert.deepEqual(toasts, [
    { message: 'gitPromptSaved', kind: 'success' },
    { message: 'gitPromptRestored', kind: 'success' },
  ]);
});

/** 通用桩环境：记录 call / toast / onGit，并提供处理器需要的闭包变量。 */
function createStub(extra = {}) {
  const calls = [];
  const toasts = [];
  const context = vm.createContext({
    AbortController, setTimeout, clearTimeout, aiRequestRef: { current: null },
    call: async (method, payload) => {
      calls.push({ method, payload });
      const failure = context.__failure;
      if (failure !== null) throw Object.assign(new Error(failure.message ?? 'upstream error'), failure);
      return { ok: true, ...(context.__response ?? {}) };
    },
    props: {
      sessionId: 'session',
      git: { branch: 'main', files: [] },
      onGit: (snapshot) => calls.push({ method: '__onGit', payload: snapshot }),
      ...(extra.props ?? {}),
    },
    // Git 写操作经 emitGitResult 交给本视图并广播给其它视图。
    emitGitResult: (result) => { context.props.onGit?.(result); },
    toast: (text, kind) => toasts.push({ text, kind }),
    interpolate: (text, values) => Object.entries(values ?? {}).reduce((next, [key, value]) => next.replace(`{${key}}`, String(value)), text),
    // 保留占位符，便于断言提示里的文件清单 / 错误原因
    t: (key) => ({
      gitBranchConflict: '切换分支失败：{files}',
      gitMergeConflict: '合并冲突，已自动回滚：{files}',
      gitInitDone: '已初始化 git 仓库',
      gitInitFailed: '初始化仓库失败：{detail}',
      gitOperationFailed: '操作失败：{detail}',
      gitBranchSwitched: '已切换到分支「{branch}」',
      gitBranchFailed: '切换分支失败：{detail}',
      gitBranchAlreadyOn: '当前已在分支「{branch}」',
      ...(extra.i18n ?? {}),
    }[key] ?? key),
    __failure: null,
    __response: extra.response ?? {},
    __calls: calls,
    ...extra.globals,
  });
  vm.runInContext(extractConst("gitTarget"), context);
  return { context, calls, toasts };
}

const loadHandler = (context, name, extraPrelude = '') => {
  vm.runInContext(`${extraPrelude}\n${extractArrowHandler(name)}\nthis.handler = ${name};`, context);
  return context.handler;
};

/** vm 内创建的对象来自另一个 realm：比较前归一化为宿主对象。 */
const plain = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const recorded = (calls, method) => calls.filter((call) => call.method === method).map((call) => plain(call.payload));

test('切换分支：发送 git/checkout 并带上目标分支，成功后刷新快照并提示', async () => {
  const { context, calls, toasts } = createStub({
    response: { branch: 'dev', isRepo: true },
    globals: { graphOpen: false, closeBranchMenu: () => calls.push({ method: '__close' }), setBranchBusy: (value) => calls.push({ method: '__busy', payload: value }) },
  });
  const switchBranch = loadHandler(context, 'switchBranch', 'let branchBusy = null;');

  await switchBranch('dev');
  const checkout = calls.find((call) => call.method === 'git/checkout');
  assert.deepEqual(plain(checkout.payload), { sessionId: 'session', deferSnapshot: true, branch: 'dev' });
  assert.equal(calls.some((call) => call.method === '__onGit'), true, '成功后必须把新快照交给父组件刷新界面');
  assert.deepEqual(plain(toasts), [{ text: '已切换到分支「dev」', kind: 'success' }]);
  assert.equal(calls.some((call) => call.method === '__close'), true, '完成后关闭菜单');
  assert.deepEqual(recorded(calls, '__busy'), ['dev', null]);
});

test('切换分支：点击当前分支短路，只给出「已在当前分支」提示', async () => {
  const { context, calls, toasts } = createStub({ globals: { closeBranchMenu: () => calls.push({ method: '__close' }), setBranchBusy: () => {} } });
  const switchBranch = loadHandler(context, 'switchBranch', 'let branchBusy = null;');
  await switchBranch('main');
  assert.equal(calls.some((call) => call.method === 'git/checkout'), false, '当前分支不得发切换请求');
  assert.equal(calls.filter((call) => call.method === '__close').length, 1, '仍需关闭菜单');
  assert.equal(toasts.length, 1, '不再静默：必须给出反馈');
  assert.match(toasts[0].text, /main/);
  assert.equal(toasts[0].kind, undefined, '属信息提示，不是错误');
});

test('call()：把 host 回传的冲突文件清单透传到 error 上', async () => {
  const urls = [];
  const context = vm.createContext({
    PREFIX: '/awesome-hud/api',
    fetch: async (url) => {
      urls.push(url);
      return {
        ok: false,
        status: 400,
        json: async () => ({ ok: false, error: '本地修改将被切换覆盖：docs/a.md', code: 'local-changes-conflict', files: ['docs/a.md'] }),
      };
    },
  });
  vm.runInContext(`${extractRaw("call")}
this.call = call;`, context);
  const error = await context.call('git/checkout', { sessionId: 's', branch: 'dev' }).catch((failure) => failure);
  assert.deepEqual(urls, ['/awesome-hud/api/git/checkout'], '请求应经当前 DSH 页面所用的载体');
  assert.equal(error.status, 400);
  assert.equal(error.code, 'local-changes-conflict');
  assert.deepEqual(plain(error.files), ['docs/a.md'], '提示文案需要文件清单');
});

test('切换分支失败：冲突给出文件清单提示，其它错误给出原因', async () => {
  const conflict = createStub({
    globals: { closeBranchMenu: () => {}, setBranchBusy: () => {} },
  });
  conflict.context.__failure = { code: 'local-changes-conflict', files: ['docs/a.md'], message: '本地修改将被切换覆盖' };
  const switchConflict = loadHandler(conflict.context, 'switchBranch', 'let branchBusy = null;');
  await switchConflict('dev');
  assert.equal(conflict.toasts.length, 1);
  assert.equal(conflict.toasts[0].kind, 'warn');
  assert.match(conflict.toasts[0].text, /docs\/a\.md/, '冲突提示必须列出文件');

  const other = createStub({ globals: { closeBranchMenu: () => {}, setBranchBusy: () => {} } });
  other.context.__failure = { message: '未找到分支「nope」' };
  const switchOther = loadHandler(other.context, 'switchBranch', 'let branchBusy = null;');
  await switchOther('nope');
  assert.equal(other.toasts[0].kind, 'error');
  assert.match(other.toasts[0].text, /未找到分支/);
});

test('初始化仓库：发送 git/init 并刷新快照，失败时提示原因且恢复可点击', async () => {
  const ok = createStub({ response: { isRepo: true, branch: 'main' }, globals: { setInitBusy: (value) => ok.calls.push({ method: '__busy', payload: value }) } });
  const initRepo = loadHandler(ok.context, 'initRepo', 'let initBusy = false;');
  await initRepo({ stopPropagation() {} });
  assert.deepEqual(plain(ok.calls.find((call) => call.method === 'git/init').payload), { sessionId: 'session', deferSnapshot: true });
  assert.equal(ok.calls.some((call) => call.method === '__onGit'), true);
  assert.deepEqual(plain(ok.toasts), [{ text: '已初始化 git 仓库', kind: 'success' }]);

  const failed = createStub({ globals: { setInitBusy: (value) => failed.calls.push({ method: '__busy', payload: value }) } });
  failed.context.__failure = { message: 'fatal: could not create directory' };
  const initFailed = loadHandler(failed.context, 'initRepo', 'let initBusy = false;');
  await initFailed({ stopPropagation() {} });
  assert.equal(failed.toasts[0].kind, 'error');
  assert.match(failed.toasts[0].text, /could not create directory/);
  assert.deepEqual(recorded(failed.calls, '__busy'), [true, false], '失败后必须恢复按钮可点击');
});

test('文件操作：stage / unstage / revert 的请求参数与成功提示', async () => {
  const runWriteStub = 'const runWrite = (method, extra, onOk) => { __run.push({ method, extra }); if (onOk !== undefined) onOk({}); };';
  const { context, calls } = createStub({ globals: { __run: [] } });
  vm.runInContext(runWriteStub, context);
  const setMenu = () => calls.push({ method: '__setMenu' });
  context.setMenu = setMenu;

  const doStage = loadHandler(context, 'doStage');
  doStage({ path: 'docs/a.md' });
  const doUnstage = loadHandler(context, 'doUnstage');
  doUnstage({ path: 'docs/a.md' });

  context.changesFiles = [];
  context.stagedFiles = [];
  const doStageAll = loadHandler(context, 'doStageAll');
  const doUnstageAll = loadHandler(context, 'doUnstageAll');
  doStageAll();
  doUnstageAll();

  assert.deepEqual(plain(context.__run.map((entry) => [entry.method, entry.extra])), [
    ['git/stage', { path: 'docs/a.md' }],
    ['git/unstage', { path: 'docs/a.md' }],
  ], '空分组时 stage-all / unstage-all 不应发请求');

  context.changesFiles = [1, 2];
  context.stagedFiles = [1];
  doStageAll();
  doUnstageAll();
  assert.deepEqual(plain(context.__run.slice(2).map((entry) => [entry.method, entry.extra])), [
    ['git/stage-all', {}],
    ['git/unstage-all', {}],
  ]);

  // 单文件带路径，全部撤销带确认快照。
  const confirmStub = 'let confirm = null;';
  const revertContext = createStub({ globals: { __run: [], setConfirm: () => {} } });
  vm.runInContext(runWriteStub, revertContext.context);
  const confirmRevertHandler = loadHandler(revertContext.context, 'confirmRevert', confirmStub);
  const setConfirm = (value) => vm.runInContext(`confirm = ${JSON.stringify(value)};`, revertContext.context);
  setConfirm({ kind: 'revert-file', file: { path: 'docs/a.md', revertRevision: 'v1' } });
  confirmRevertHandler();
  setConfirm({ kind: 'revert-paths', files: [{ path: 'a', revertRevision: 'v2' }, { path: 'b', revertRevision: 'v3' }] });
  confirmRevertHandler();
  assert.deepEqual(plain(revertContext.context.__run.map((entry) => [entry.method, entry.extra])), [
    ['git/revert-file', { path: 'docs/a.md', revertRevision: 'v1' }],
    ['git/revert-file', { paths: ['a', 'b'], revertRevisions: ['v2', 'v3'] }],
  ]);
  setConfirm({ kind: 'revert-all', files: [{ path: 'a' }, { path: 'b' }], revertRevision: 'confirmed' });
  confirmRevertHandler();
  assert.deepEqual(plain(revertContext.context.__run.slice(2).map((entry) => [entry.method, entry.extra])), [['git/revert-all', { revertRevision: 'confirmed' }]]);
});

test('重置确认携带预检版本，分支变化时只提示刷新', async () => {
  const { context, calls, toasts } = createStub({ globals: { resetBusy: false, setResetBusy() {} } });
  const doReset = loadHandler(context, 'doResetCommit');
  context.__failure = { code: 'reset-snapshot-changed' };
  await doReset({ hash: 'target' }, 'hard', 'confirmed');
  assert.deepEqual(recorded(calls, 'git/reset'), [
    { sessionId: 'session', deferSnapshot: true, commit: 'target', mode: 'hard', resetRevision: 'confirmed' },
  ]);
  assert.deepEqual(recorded(calls, '__onGit'), [{ refreshRequired: true }]);
  assert.deepEqual(toasts, [{ text: 'gitResetChanged', kind: 'warn' }]);
});

test('分支菜单：当前分支勾选，点击行调用切换；空列表给出提示', () => {
  // 行：hud-git-menu-item + data-current + 勾选标记 + 分支名；点击调用 switchBranch(name)
  assert.match(clientSource, /className: "hud-git-menu-item",\s*\n\s*"data-current": current,/);
  assert.match(clientSource, /react\.createElement\("span", \{ className: "hud-branch-check" \}, current \? "\\u2713" : ""\)/);
  assert.match(clientSource, /onClick: \(event\) => \{ event\.stopPropagation\(\); switchBranch\(name\); \},/);
  assert.match(clientSource, /className: "hud-branch-note" \}, t\("gitBranchEmpty"\)\)/);
  // v0.28.0：分支入口从标题行按钮改为展开后的分支行
  assert.match(clientSource, /className: "hud-git-branch-row",/);
  assert.match(clientSource, /className: "hud-git-branch-row-name"/);
  assert.match(clientSource, /react\.createElement\(Icon, \{ name: "git-branch", size: 14 \}\)/);
  assert.doesNotMatch(clientSource, /className: "hud-btn-small hud-git-btn hud-branch-switch",/);
});

test('revert 全部确认：记录暂存区数量，并在提示里区分「已暂存不受影响」与「跳过条目」', async () => {
  const i18n = {
    gitRevertAllDone: 'done {count}',
    gitRevertAllDoneWithStaged: 'done {count} staged-left {staged}',
    gitRevertSkipped: 'skipped {count}: {paths}',
  };
  const { context, calls } = createStub({ i18n, globals: { stagedFiles: [{ path: 's1' }, { path: 's2' }], setConfirm: (value) => calls.push({ method: '__confirm', payload: value }) } });
  context.props.git = {
    branch: 'main',
    revertRevision: 'confirmed',
    counts: { staged: 2, unstaged: 2 },
    files: [
      { status: '?', path: 'new.txt', unstaged: true },
      { status: 'A', path: 'staged.txt', staged: true, unstaged: true },
      { status: 'A', path: 'done.txt', staged: true, unstaged: false },
    ],
  };

  const openRevertAllConfirm = loadHandler(context, 'openRevertAllConfirm');
  openRevertAllConfirm();
  const opened = plain(calls.find((call) => call.method === '__confirm').payload);
  assert.equal(opened.kind, 'revert-all');
  assert.equal(opened.files.length, 2, '只收集未暂存条目');
  assert.equal(opened.stagedCount, 2, '暂存区数量必须记录，供确认框说明「不会被撤销」');
  assert.equal(opened.revertRevision, 'confirmed');

  // 成功且存在暂存区文件：结果提示同时给出「已撤销」与「暂存保留」信息；host 透传 skippedRevert 时追加警告
  const runWriteStub = 'const runWrite = (method, extra, onOk) => { __run.push({ method, extra }); if (onOk !== undefined) onOk(__body); };';
  const runContext = createStub({ i18n, globals: { __run: [], __body: { skippedRevert: ['nested/'] }, setConfirm: () => {} } });
  vm.runInContext(runWriteStub, runContext.context);
  const confirmRevert = loadHandler(runContext.context, 'confirmRevert', 'let confirm = null;');
  vm.runInContext(`confirm = ${JSON.stringify(opened)};`, runContext.context);
  confirmRevert();
  const runEntries = vm.runInContext('__run.map((entry) => [entry.method, entry.extra])', runContext.context);
  assert.deepEqual(plain(runEntries), [['git/revert-all', { revertRevision: 'confirmed' }]]);
  const texts = runContext.toasts.map((toast) => toast.text);
  assert.deepEqual(texts, ['done 1 staged-left 2', 'skipped 1: nested/'], '成功数不含跳过条目');
  assert.deepEqual(runContext.toasts.map((toast) => toast.kind), ['success', 'warn']);
});

test('撤销快照过期时刷新 Git 视图并提示重新确认，不显示成功', async () => {
  const states = [];
  const { context, calls, toasts } = createStub({
    globals: { writingRef: { current: false }, setWriting: (value) => states.push(value) },
  });
  context.__failure = { code: 'revert-snapshot-changed' };
  const runWrite = loadHandler(context, 'runWrite');
  await runWrite('git/revert-all', { revertRevision: 'old' }, () => assert.fail('过期的确认不能显示成功'));
  assert.deepEqual(recorded(calls, '__onGit'), [{ refreshRequired: true }]);
  assert.deepEqual(toasts, [{ text: 'gitRevertSnapshotChanged', kind: 'warn' }]);
  assert.deepEqual(states, ['git/revert-all', null]);
});

test('revert 文案与提示：中英词条齐全，确认框渲染预登记/暂存说明，staged 组展示不受撤销影响', () => {
  const keys = [
    'gitRevertAllStagedNote',
    'gitRevertFileIntentToAdd',
    'gitRevertFileStagedPartial',
    'gitRevertAllDoneWithStaged',
    'gitRevertSkipped',
  ];
  for (const key of keys) {
    const matches = clientSource.match(new RegExp(`\\b${key}:`, 'g')) ?? [];
    assert.equal(matches.length, 2, `${key} 必须同时存在于中文与英文词典`);
  }
  // 确认框：预登记按「删除」语义渲染，并追加暂存区说明
  assert.match(clientSource, /confirm\.file\.intentToAdd === true\s*\n\s*\? interpolate\(t\("gitRevertFileIntentToAdd"\)/);
  assert.match(clientSource, /extraNotes\.map\(\(text\) => react\.createElement\("div", \{ className: "hud-confirm-note", key: text \}, text\)\)/);
  // v0.21.0：暂存区常驻说明已按需求移除。
  assert.doesNotMatch(clientSource, /gitStagedHint/);
});

test('AI 生成提交信息：客户端只传 sessionId，不再读取当前会话模型', async () => {
  const { context, calls, toasts } = createStub({
    response: { message: '  [261113] demo v0.1.0：修复  ', warn: null },
    globals: {
      ctx: { get: () => { throw new Error('不得读取当前会话模型'); } },
      // v0.21.1：无暂存变更时动作函数会提前返回，这里模拟「有暂存文件」的正常路径
      stagedCount: 1,
      setCommitMessage: (value) => calls.push({ method: '__message', payload: value }),
      setAiBusy: (value) => calls.push({ method: '__busy', payload: value }),
    },
  });
  const doAiGenerate = loadHandler(context, 'doAiGenerate');
  await doAiGenerate();
  assert.deepEqual(recorded(calls, 'git/commit-ai'), [{ sessionId: 'session' }]);
  assert.deepEqual(recorded(calls, '__message'), ['[261113] demo v0.1.0：修复']);
  assert.deepEqual(recorded(calls, '__busy'), [true, false]);
  assert.equal(toasts.length, 0);
});

test('generate 首次点击只进入确认态，超时复位，第二次点击才生成', () => {
  const calls = [];
  const context = vm.createContext({
    aiBusy: false,
    aiConfirming: false,
    aiConfirmTimerRef: { current: null },
    GIT_AI_CONFIRM_MS: 3000,
    setAiConfirming: (value) => { context.aiConfirming = value; calls.push(['confirm', value]); },
    cancelAiConfirmation: () => { context.aiConfirming = false; calls.push(['cancel']); },
    doAiGenerate: async () => { calls.push(['generate']); },
    globalThis: {
      setTimeout: (fn, ms) => { calls.push(['timeout', ms]); context.__timer = fn; return 7; },
      clearTimeout: () => {},
    },
  });
  vm.runInContext(`${extractArrowHandler('onAiGenerateClick')}; this.onAiGenerateClick = onAiGenerateClick;`, context);
  context.onAiGenerateClick();
  assert.equal(context.aiConfirming, true, '首次点击只进入确认态');
  assert.equal(calls.some(([kind]) => kind === 'generate'), false, '首次点击不得直接生成');
  assert.deepEqual(calls.find(([kind]) => kind === 'timeout'), ['timeout', 3000]);
  context.__timer();
  assert.equal(context.aiConfirming, false, '超时后自动复位');
  context.onAiGenerateClick();
  assert.equal(context.aiConfirming, true);
  context.onAiGenerateClick();
  assert.equal(calls.filter(([kind]) => kind === 'generate').length, 1, '第二次点击才生成');
  assert.equal(context.aiConfirming, false);
});

test('提交：多行提交信息原样传给宿主，客户端不得压成单行', async () => {
  const { context, calls, toasts } = createStub({
    i18n: { gitCommitEmpty: '请输入提交信息', gitCommitDone: '已提交' },
    globals: {
      stagedCount: 1,
      commitMessage: '标题行\n\n正文第一行\n正文第二行',
      setCommitOpen: (value) => calls.push({ method: '__open', payload: value }),
      setCommitMessage: (value) => calls.push({ method: '__message', payload: value }),
    },
  });
  context.runWrite = (method, extra, onOk) => { calls.push({ method, payload: extra }); onOk?.(); };
  const doCommit = loadHandler(context, 'doCommit');
  await doCommit();
  assert.deepEqual(recorded(calls, 'git/commit'), [{ message: '标题行\n\n正文第一行\n正文第二行' }]);
  assert.deepEqual(plain(toasts), [{ text: '已提交', kind: 'success' }]);
  assert.equal(calls.some((call) => call.method === '__open' && call.payload === false), true, '提交成功后关闭弹窗');
  assert.equal(calls.some((call) => call.method === '__message' && call.payload === ''), true, '提交成功后清空输入');
});

test('修订上次提交：不依赖提交信息，成功后关闭并清空且只调用 amend 接口', async () => {
  const { context, calls, toasts } = createStub({
    i18n: {
      gitAmendDone: '已修订上次提交',
      gitAmendNoHead: '当前分支还没有提交，无法修订',
      gitCommitEmptyStaged: '暂存区没有可提交的变更，请先暂存文件',
    },
    globals: {
      stagedCount: 1,
      hasHead: true,
      commitMessage: '草稿不应覆盖原提交信息',
      setCommitOpen: (value) => calls.push({ method: '__open', payload: value }),
      setCommitMessage: (value) => calls.push({ method: '__message', payload: value }),
    },
  });
  context.runWrite = (method, extra, onOk) => { calls.push({ method, payload: extra }); onOk?.(); };
  const doAmendCommit = loadHandler(context, 'doAmendCommit');
  await doAmendCommit();
  assert.deepEqual(recorded(calls, 'git/amend-commit'), [{}]);
  assert.equal(calls.some((call) => call.method === 'git/commit'), false, '修订不得创建普通提交');
  assert.deepEqual(plain(toasts), [{ text: '已修订上次提交', kind: 'success' }]);
  assert.equal(calls.some((call) => call.method === '__open' && call.payload === false), true, '修订成功后关闭弹窗');
  assert.equal(calls.some((call) => call.method === '__message' && call.payload === ''), true, '修订成功后清空输入');
  context.stagedCount = 0;
  await doAmendCommit();
  assert.equal(recorded(calls, 'git/amend-commit').length, 1, '无暂存时不得修订');
  assert.equal(toasts.at(-1).text, '暂存区没有可提交的变更，请先暂存文件');
  context.stagedCount = 1;
  context.hasHead = false;
  await doAmendCommit();
  assert.equal(recorded(calls, 'git/amend-commit').length, 1, '无上次提交时不得修订');
  assert.deepEqual(plain(toasts.at(-1)), { text: '当前分支还没有提交，无法修订', kind: 'warn' });
});

test('修订上次提交：宿主错误码转为明确提示，不触发成功回调', async () => {
  const { context, toasts } = createStub({
    i18n: {
      gitAmendNoHead: '当前分支还没有提交，无法修订',
      gitCommitEmptyStaged: '暂存区没有可提交的变更，请先暂存文件',
    },
  });
  const runWrite = loadHandler(context, 'runWrite', 'let writingRef = { current: false }; const setWriting = () => {};');
  context.call = async () => { throw Object.assign(new Error('upstream'), { code: 'amend-no-head' }); };
  await runWrite('git/amend-commit', {}, () => { throw new Error('不应成功'); });
  context.call = async () => { throw Object.assign(new Error('upstream'), { code: 'amend-empty-staged' }); };
  await runWrite('git/amend-commit', {}, () => { throw new Error('不应成功'); });
  assert.deepEqual(plain(toasts), [
    { text: '当前分支还没有提交，无法修订', kind: 'warn' },
    { text: '暂存区没有可提交的变更，请先暂存文件' },
  ]);
});

test('generate 确认态在提交信息框内展示模型说明并保留草稿', async () => {
  assert.match(clientSource, /gitAiConfirmHint: "将使用 HUD 设置中的生成模型与思考等级生成提交信息/);
  assert.match(clientSource, /gitAiConfirm: "确认？"/);
  assert.match(clientSource, /the model and reasoning level from HUD settings/);
  assert.match(clientSource, /value: aiConfirming \? t\("gitAiConfirmHint"\) : commitMessage/);
  assert.match(clientSource, /className: aiConfirming \? "hud-btn-ai hud-btn-ai-confirm" : "hud-btn-ai"/);
  assert.match(clientSource, /\.hud-btn-ai-confirm\{border-color:var\(--dsw-alias-state-error-primary\);background:var\(--hud-surface-bg\);color:var\(--dsw-alias-state-error-primary\)\}/);
  assert.match(clientSource, /react\.createElement\(Icon, \{ name: "ai-generate-sparkle", color: "inherit" \}\)/);
  assert.match(clientSource, /const GIT_AI_CONFIRM_MS = 3000;/);
  assert.match(clientSource, /aiConfirmTimerRef\.current = globalThis\.setTimeout/);
  assert.match(clientSource, /if \(!aiConfirming\) return undefined;[\s\S]{0,700}addEventListener\?\.\("pointerdown"/);
  assert.match(clientSource, /\.hud-commit-input\[data-ai-confirming=true\]\{color:var\(--dsw-alias-state-error-primary\)/, '输入框中的确认提示为红色');

  const current = 'fixture';
  const git = { isRepo: true, branch: 'main', files: [{ path: 'a.txt', staged: true }] };
  let expireConfirmation;
  const client = hudClient({
    current, state: { current, byId: { [current]: { cwd: '/repo' } } },
    respond: () => ({ ok: true, ...git }), globals: { setTimeout: (callback) => { expireConfirmation = callback; return 1; } },
  });
  const element = moduleOf(client.panel(), 'GitModule');
  const render = client.mount({ ...element, props: { ...element.props, git, fold: false } });
  const findButton = (title) => nodes(render()).find((node) => node.type === 'button' && node.props.title === title);
  const input = () => nodes(render()).find((node) => node.props.className === 'hud-commit-input');
  await findButton('gitCommitTitle').props.onClick();
  input().props.onChange({ target: { value: '已有提交草稿' } });
  findButton('gitAiGenerate').props.onClick();
  assert.equal(input().props.value, 'gitAiConfirmHint');
  assert.equal(input().props.readOnly, true);
  assert.equal(input().props.rows, 3);
  expireConfirmation();
  assert.equal(input().props.readOnly, false);
  assert.equal(input().props.value, '已有提交草稿');
});

test('v0.20.0：变更文件行改为「文件名 + 灰色相对目录」，保留状态徽章与加减行数', () => {
  // 1) 路径拆分：文件名与相对目录（兼容 `/` 与 `\`，根目录文件没有目录段）。
  const context = vm.createContext({});
  vm.runInContext(`${extractRaw('splitRelativePath')}; this.splitRelativePath = splitRelativePath;`, context);
  const split = (path) => JSON.parse(JSON.stringify(context.splitRelativePath(path)));
  assert.deepEqual(split('dsh-awesome-hud/lib/client.js'), { name: 'client.js', dir: 'dsh-awesome-hud/lib' });
  assert.deepEqual(split('a/b/c/d.ts'), { name: 'd.ts', dir: 'a/b/c' });
  assert.deepEqual(split('README.md'), { name: 'README.md', dir: '' }, '工作区根目录文件没有目录段');
  assert.deepEqual(split('dir\\win.md'), { name: 'win.md', dir: 'dir' }, '兼容反斜杠');
  assert.deepEqual(split('/root.md'), { name: 'root.md', dir: '' }, '去掉前导空段');
  assert.deepEqual(split(''), { name: '', dir: '' });
  assert.deepEqual(split(undefined), { name: '', dir: '' });

  // 2) 行结构：状态徽章 → 文件名 → 灰色目录 → 加减行数；目录为空时仍占位（flex:1），保证加减靠右。
  const rowStart = clientSource.indexOf('const renderFileRow = (file, group, depth = 0) => {');
  const rowEnd = clientSource.indexOf('// 文件行选项弹窗', rowStart);
  assert.ok(rowStart > 0 && rowEnd > rowStart, '定位不到变更文件行渲染');
  const row = clientSource.slice(rowStart, rowEnd);
  // v0.21.1：未跟踪文件的状态徽章显示「U」而非裸「?」，data-kind 同步换成合法值
  assert.match(row, /className: "hud-file-status", "data-kind": fileStatusBadge\(file\.status\)\.kind \}, fileStatusBadge\(file\.status\)\.label/);
  assert.match(row, /className: "hud-change-name" \}, parts\.name/);
  assert.match(row, /className: "hud-change-dir" \}, parts\.dir/);
  assert.match(row, /className: "hud-file-diff"/);
  assert.doesNotMatch(row, /hud-file-path/, '整段路径文本已拆成文件名 + 目录');

  // 3) 样式：文件名 500 字重、目录 11.5px 灰色次要色，与「产物」模块的文件行一致。
  assert.match(clientSource, /\.hud-change-name\{flex:0 1 auto;max-width:45%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;color:var\(--dsw-alias-label-primary\)\}/);
  assert.match(clientSource, /\.hud-change-dir\{flex:1 1 0;min-width:0;padding-right:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11\.5px;line-height:18px;color:var\(--dsw-alias-label-secondary\)\}/);
});

test('AI 提交信息：不再自动超时，取消后解除忙碌且旧响应不回填', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const requests = [];
  const busy = [];
  const messages = [];
  const { context, toasts } = createStub({ globals: {
    stagedCount: 1, setAiBusy: value => busy.push(value), setCommitMessage: text => messages.push(text),
    react: { useCallback: fn => fn },
    call: (_, payload, signal) => new Promise(resolve => requests.push({ resolve, signal })),
  } });
  const cancelCode = clientSource.slice(clientSource.indexOf('const cancelAiRequest ='), clientSource.indexOf('useLayoutEffect(() => cancelAiRequest'));
  vm.runInContext(cancelCode + "\nthis.cancelAiRequest = cancelAiRequest;", context);
  const generate = loadHandler(context, 'doAiGenerate');
  const first = generate();
  await generate();
  assert.equal(requests.length, 1);
  t.mock.timers.tick(60 * 60 * 1000);
  await Promise.resolve();
  assert.equal(requests[0].signal.aborted, false, '长时间等待不自动取消');
  context.cancelAiRequest();
  await first;
  assert.equal(requests[0].signal.aborted, true, '点击取消会中止请求');
  assert.deepEqual(busy, [true, false]);
  assert.deepEqual(toasts, [], '用户主动取消不弹错误提示');
  const second = generate();
  requests[1].resolve({ message: '新请求' });
  await second;
  requests[0].resolve({ message: '旧请求' });
  await new Promise(setImmediate);
  assert.deepEqual(messages, ['新请求']);
  assert.deepEqual(busy, [true, false, true, false]);
});
test('关闭提交弹窗后立即重开，旧请求不能清除新请求的忙碌状态', async () => {
  const requests = [];
  const busy = [];
  const messages = [];
  const { context, toasts } = createStub({ globals: {
    stagedCount: 1, setAiBusy: value => busy.push(value), setCommitMessage: text => messages.push(text),
    call: (_, payload, signal) => new Promise(resolve => requests.push({ resolve, signal })),
    setCommitOpen() {}, react: { useCallback: fn => fn },
  } });
  const generate = loadHandler(context, 'doAiGenerate');
  const cancel = clientSource.slice(clientSource.indexOf('const cancelAiRequest ='), clientSource.indexOf('useLayoutEffect(() => cancelAiRequest'));
  const close = loadHandler(context, 'closeCommit', cancel);
  const first = generate();
  close();
  const second = generate();
  await first;
  assert.equal(requests[0].signal.aborted, true);
  assert.deepEqual(busy, [true, false, true]);
  requests[0].resolve({ message: '旧消息' });
  requests[1].resolve({ message: '新消息' });
  await second;
  assert.deepEqual(messages, ['新消息']);
  assert.deepEqual(toasts, []);
});

test('Git graph cherry pick：成功、空改动、冲突、本地修改与通用失败的提示', async () => {
  const i18n = {
    gitCherryPickDone: 'cherry pick done {commit}',
    gitCherryPickEmpty: 'cherry pick empty {commit}',
    gitCherryPickConflict: 'cherry pick conflict {files}',
    gitCherryPickFailed: 'cherry pick failed {detail}',
    gitOperationLocalChanges: 'local changes {files}',
    gitOperationInProgress: 'operation busy',
    gitMergeNoConflictFiles: 'no-files',
  };
  const make = () => {
    const { context, calls, toasts } = createStub({
      i18n,
      globals: {
        cherryPickBusy: false, mergeBusy: false, resetBusy: false, branchCreateBusy: false, revertBusy: false,
        graphCommitActionWarnCodes: ['revert-conflict', 'local-changes-conflict', 'operation-in-progress', 'detached-head', 'merge-commit', 'commit-missing'],
        openMergeConflict: (conflict) => calls.push({ method: '__conflict', payload: conflict }),
        setCherryPickBusy: (value) => calls.push({ method: '__busy', payload: value }),
        fetchGraphPage: async (page) => { calls.push({ method: '__page', payload: page }); return { commits: [{ hash: 'next' }], currentBranch: 'main', hasMore: false }; },
        setGraphState: (state) => calls.push({ method: '__graph', payload: state }),
        graphBranchOf: (page) => page.currentBranch ?? null,
      },
    });
    return { context, calls, toasts, run: loadHandler(context, 'doCherryPickCommit', `${extractArrowHandler('refreshGraphHome')}\n${extractRaw('gitCommitActionErrorText')}`) };
  };

  const ok = make();
  ok.context.__response = { refreshRequired: true, empty: false };
  await ok.run({ hash: '1234567890abcdef' });
  assert.deepEqual(recorded(ok.calls, 'git/cherry-pick'), [{ sessionId: 'session', deferSnapshot: true, commit: '1234567890abcdef' }]);
  assert.deepEqual(plain(ok.toasts), [{ text: 'cherry pick done 1234567', kind: 'success' }]);
  assert.deepEqual(recorded(ok.calls, '__busy'), [true, false]);
  assert.deepEqual(recorded(ok.calls, '__page'), [0]);
  assert.equal(recorded(ok.calls, '__graph')[0].commits[0].hash, 'next');

  const empty = make();
  empty.context.__response = { refreshRequired: true, empty: true };
  await empty.run({ hash: '1234567890abcdef' });
  assert.deepEqual(plain(empty.toasts), [{ text: 'cherry pick empty 1234567', kind: 'warn' }]);

  const conflict = make();
  conflict.context.__failure = { code: 'cherry-pick-conflict', files: ['a.txt', 'b.txt'], message: 'conflict' };
  await conflict.run({ hash: '1234567890abcdef' });
  assert.deepEqual(plain(conflict.toasts), [], '冲突不再只弹 toast');
  assert.deepEqual(recorded(conflict.calls, '__conflict'), [{ kind: 'cherry-pick', files: ['a.txt', 'b.txt'], commit: '1234567890abcdef', branch: 'main' }], '冲突打开解决弹窗并携带文件与提交上下文');
  assert.equal(conflict.calls.some((call) => call.method === '__onGit'), false, '冲突不广播成功结果');

  const local = make();
  local.context.__failure = { code: 'local-changes-conflict', files: ['c.txt'] };
  await local.run({ hash: '1234567890abcdef' });
  assert.deepEqual(plain(local.toasts), [{ text: 'local changes c.txt', kind: 'warn' }]);

  const generic = make();
  generic.context.__failure = { message: 'boom' };
  await generic.run({ hash: '1234567890abcdef' });
  assert.deepEqual(plain(generic.toasts), [{ text: 'cherry pick failed boom', kind: 'error' }]);
});

test('Git graph git revert：成功、空改动、冲突、本地修改与通用失败的提示', async () => {
  const i18n = {
    gitRevertCommitDone: 'revert done {commit}',
    gitRevertCommitEmpty: 'revert empty {commit}',
    gitRevertCommitConflict: 'revert conflict {files}',
    gitRevertCommitFailed: 'revert failed {detail}',
    gitOperationLocalChanges: 'local changes {files}',
    gitOperationAbortFailed: 'abort failed',
    gitMergeNoConflictFiles: 'no-files',
    gitCommitMissing: 'commit missing',
  };
  const make = () => {
    const { context, calls, toasts } = createStub({
      i18n,
      globals: {
        cherryPickBusy: false, mergeBusy: false, resetBusy: false, branchCreateBusy: false, revertBusy: false,
        graphCommitActionWarnCodes: ['cherry-pick-conflict', 'revert-conflict', 'local-changes-conflict', 'operation-in-progress', 'detached-head', 'merge-commit', 'commit-missing'],
        setRevertBusy: (value) => calls.push({ method: '__busy', payload: value }),
        fetchGraphPage: async (page) => { calls.push({ method: '__page', payload: page }); return { commits: [{ hash: 'next' }], currentBranch: 'main', hasMore: false }; },
        setGraphState: (state) => calls.push({ method: '__graph', payload: state }),
        graphBranchOf: (page) => page.currentBranch ?? null,
      },
    });
    return { context, calls, toasts, run: loadHandler(context, 'doRevertCommit', `${extractArrowHandler('refreshGraphHome')}\n${extractRaw('gitCommitActionErrorText')}`) };
  };

  const ok = make();
  ok.context.__response = { refreshRequired: true, empty: false };
  await ok.run({ hash: 'abcdef1234567890' });
  assert.deepEqual(recorded(ok.calls, 'git/revert'), [{ sessionId: 'session', deferSnapshot: true, commit: 'abcdef1234567890' }]);
  assert.deepEqual(plain(ok.toasts), [{ text: 'revert done abcdef1', kind: 'success' }]);
  assert.deepEqual(recorded(ok.calls, '__busy'), [true, false]);
  assert.deepEqual(recorded(ok.calls, '__page'), [0]);

  const empty = make();
  empty.context.__response = { refreshRequired: true, empty: true };
  await empty.run({ hash: 'abcdef1234567890' });
  assert.deepEqual(plain(empty.toasts), [{ text: 'revert empty abcdef1', kind: 'warn' }]);

  const missing = make();
  missing.context.__failure = { code: 'commit-missing', message: 'missing' };
  await missing.run({ hash: 'deadbeef12345678' });
  assert.deepEqual(plain(missing.toasts), [{ text: 'commit missing', kind: 'warn' }], '提交缺失时给出警告提示');
  assert.deepEqual(recorded(missing.calls, '__page'), [0], '提交缺失后刷新图谱首页移除过期提交');
  assert.deepEqual(recorded(missing.calls, '__busy'), [true, false]);

  const conflict = make();
  conflict.context.__failure = { code: 'revert-conflict', files: ['a.txt'], message: 'conflict' };
  await conflict.run({ hash: 'abcdef1234567890' });
  assert.deepEqual(plain(conflict.toasts), [{ text: 'revert conflict a.txt', kind: 'warn' }]);

  const local = make();
  local.context.__failure = { code: 'local-changes-conflict', files: ['c.txt'] };
  await local.run({ hash: 'abcdef1234567890' });
  assert.deepEqual(plain(local.toasts), [{ text: 'local changes c.txt', kind: 'warn' }]);

  const abort = make();
  abort.context.__failure = { code: 'revert-abort-failed', message: 'abort detail' };
  await abort.run({ hash: 'abcdef1234567890' });
  assert.deepEqual(plain(abort.toasts), [{ text: 'abort failed', kind: 'error' }]);

  const generic = make();
  generic.context.__failure = { message: 'boom' };
  await generic.run({ hash: 'abcdef1234567890' });
  assert.deepEqual(plain(generic.toasts), [{ text: 'revert failed boom', kind: 'error' }]);
});
