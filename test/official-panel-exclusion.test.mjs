// dsh-awesome-hud — HUD 与官方「会话面板」互斥（v0.24.4 顺序化版本）
// 覆盖：可见性判定、让位顺序（先收起 HUD 再派发点击）、放置稳定窗口、补点上限、
// 释放按值扫描、文档与版本一致性。
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractFunction, extractConst, hudClient, clientSource } from './helpers/client-harness.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const manifest = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const readmeZh = readFileSync(resolve(root, 'README.md'), 'utf8');
const readmeEn = readFileSync(resolve(root, 'README_en.md'), 'utf8');

/** 与 changelog 页同一词法环境取版本数据，避免测试里再抄一份。 */
const entries = vm.runInNewContext(`${extractConst('CHANGELOG_ENTRIES')}\nCHANGELOG_ENTRIES;`);

test('官方会话面板按渲染标记判定：data-session-panel + 可见性', () => {
  const source = extractFunction('visibleOfficialSessionPanel');
  assert.match(source, /data-session-panel/);
  assert.match(source, /closest\("\[hidden\]"\)/);
  assert.match(source, /getBoundingClientRect/);
  assert.match(source, /window\.innerWidth/);
  assert.match(source, /typeof document === "undefined"/);
});

test('HUD 可见性叠加官方会话面板：官方优先，HUD 让位', () => {
  const source = extractFunction('isHudVisible');
  assert.match(source, /officialPanelOpen/);
  // v0.24.2：可见性收敛为「浮层 / 停靠」两条返回，官方互斥必须排在任何一条之前。
  assert.match(source, /if \(officialPanelOpen\) return false;/);
  assert.ok(source.indexOf('officialPanelOpen') < source.indexOf('return hudOverlayOpen'));
  assert.ok(source.indexOf('officialPanelOpen') < source.indexOf('return getHudOpen'));
});

test('官方会话面板开合由 body MutationObserver 驱动，且只观察相关属性', () => {
  const source = extractFunction('attachOfficialPanelWatcher');
  assert.match(source, /new MutationObserver/);
  assert.match(source, /observer\.observe\(document\.body/);
  assert.match(source, /attributeFilter/);
  assert.match(source, /"data-session-panel"/);
  assert.match(source, /"hidden"/);
  assert.match(source, /typeof MutationObserver === "undefined"/);
});

test('首帧三处派生状态都叠加官方会话面板判断', () => {
  assert.equal(clientSource.split('&& !getOfficialPanelOpen()').length - 1, 3);
});

test('互斥：打开 HUD 前点官方开关关闭官方，且不改官方记忆/DOM 显隐', () => {
  const openHud = extractFunction('openHud');
  assert.match(openHud, /getOfficialPanelOpen\(\)/);
  assert.match(openHud, /closeOfficialPanel\(\)/);
  assert.ok(openHud.indexOf('closeOfficialPanel()') < openHud.indexOf('setHudOpen(true)'));
  const close = extractFunction('closeOfficialPanel');
  assert.match(close, /officialToggleElement\(\)/);
  assert.match(close, /\.click\(\)/);
  const pick = extractFunction('officialToggleElement');
  assert.match(pick, /data-session-panel-toggle/);
  assert.match(pick, /getBoundingClientRect/);
  assert.ok(!/\[data-session-panel[^\]]*\]\s*\{[^}]*display\s*:\s*none/.test(clientSource), '不能隐藏官方面板');
  assert.ok(!clientSource.includes('dsh.sessionPanel.'), '不能读写官方开合记忆');
});

test('找不到官方开关时退化为 Esc，并向调用方回报结果', () => {
  const close = extractFunction('closeOfficialPanel');
  assert.match(close, /KeyboardEvent/);
  assert.match(close, /"Escape"/);
  assert.match(close, /return true/);
  assert.match(close, /return false/);
});

test('让位 = 清浮层态 + 写会话记忆：HUD 收起后布局彻底释放', () => {
  const yieldFn = extractFunction('yieldHudToOfficial');
  assert.match(yieldFn, /setHudOverlayOpen\(false\)/);
  assert.match(yieldFn, /setHudOpen\(false\)/, '让位必须真正收起 HUD，否则它会和官方面板抢同一块空间');
});

test('按下官方开关：捕获阶段拦下点击，先让位，等布局稳定后再派发一次', () => {
  const watcher = extractFunction('attachOfficialPanelWatcher');
  assert.match(watcher, /document\.addEventListener\("click", onClickCapture, true\);/);
  assert.match(watcher, /event\.stopPropagation\(\)/);
  // 顺序：先 yieldHudToOfficial()，再在 OFFICIAL_SETTLE_MS 后派发；反过来会让官方读到被 HUD 压窄的布局。
  const defer = watcher.slice(watcher.indexOf('const deferOfficialPress'), watcher.indexOf('const syncNow'));
  assert.match(defer, /yieldHudToOfficial\(\)/);
  assert.match(defer, /OFFICIAL_SETTLE_MS/);
  assert.ok(defer.indexOf('yieldHudToOfficial()') < defer.indexOf('OFFICIAL_SETTLE_MS'));
  assert.match(watcher, /pressOpenedPanel/, '官方出现过就不再补点，避免第二次点击把它关掉');
  assert.doesNotMatch(watcher, /applyOfficialDockReserve|clearOfficialDockReserve/, '不再维护临时停靠预留');
  assert.doesNotMatch(watcher, /onPressDown/, '不再在 pointerdown 里抢动作');
});

test('释放内联推挤按「属性 + 写入值」扫描，不依赖节点引用', () => {
  const release = extractFunction('releaseInlinePushOwned');
  assert.match(release, /querySelectorAll\("\[data-conversation-content\]"\)/);
  assert.match(release, /getPropertyValue\(property\) !== value/);
  assert.match(clientSource, /releaseInlinePushOwned\("margin-left"/, '左让位走扫描释放');
  assert.match(clientSource, /releaseInlinePushOwned\("--dsh-chat-end-reserve"/, '右侧预留走扫描释放');
});

test('使用说明与更新日志都有本版条目，双语键齐全', () => {
  const { zh, en } = hudClient().dictionaries[0];
  for (const key of ['guideOfficialPanel', 'changelog0240GroupPanel', 'changelog0240OfficialPriority',
    'changelog0240OfficialRestore', 'changelog0240OfficialJudge', 'changelog0240OfficialDegrade',
    'changelog0241GroupPanel', 'changelog0241OfficialOrder', 'changelog0241OfficialRetry', 'changelog0241SidebarRestore',
    'changelog0241GroupLook', 'changelog0241SmoothReset', 'changelog0241GroupNote', 'changelog0241NoteAlign', 'changelog0241NoteCompose',
    'changelog0241HudSwitch', 'changelog0241OfficialPress', 'changelog0241HudRestore', 'changelog0241OfficialYield',
    // v0.24.2：更新日志改用固定五类分组；条目覆盖侧栏交互、恢复默认与对话标签页。
    'changelogGroupFeature', 'changelogGroupExperience', 'changelogGroupChange', 'changelogGroupFix', 'changelogGroupOther',
    'changelog0242SidebarUx', 'changelog0242ChatTabOnly', 'changelog0242ResetDefaults',
    // v0.24.3：「···」入口、官方悬停框与官方气泡。
    'changelog0243DotsSession', 'changelog0243DotsRows', 'changelog0243HoverCards',
    'changelog0243HoverCardRows', 'changelog0243Tooltip',
    'moreActions', 'hudShowPanel', 'hudHidePanel', 'hoverCreatedAt', 'hoverTimeAgo',
    'timeNow', 'timeMinutes', 'timeHours', 'timeDays', 'timeMonths', 'timeYears', 'dateYmd',
    'guidePanelChatTab', 'guidePanelOverlay', 'hudChatOnly']) {
    assert.equal(typeof zh[key], 'string', `zh 缺少 ${key}`);
    assert.equal(typeof en[key], 'string', `en 缺少 ${key}`);
  }
  assert.equal(entries[0].version, `v${manifest.version}`);
  assert.match(entries[0].date, /^\d{4}-\d{2}-\d{2}$/, '版本日期格式由 changelog-date 脚本守护');
  assert.equal(`v${manifest.version}`, entries[0].version);
});

test('关闭官方后才补打开 HUD：等观察器确认，避免被 official=true 重新关掉', () => {
  const openHud = extractFunction('openHud');
  assert.match(openHud, /schedulePendingHudOpen\(\)/);
  assert.ok(openHud.indexOf('schedulePendingHudOpen()') < openHud.indexOf('return;'));
  const setter = extractFunction('applyOfficialPanelOpen');
  assert.match(setter, /if \(pendingHudOpen\)/);
  assert.match(setter, /if \(!next\) \{/);
  assert.match(setter, /setHudOpen\(true\);/, '官方确认关闭后应补打开 HUD');
  const scheduler = extractFunction('schedulePendingHudOpen');
  assert.match(scheduler, /pendingHudOpen = true/);
  assert.match(scheduler, /window\.setTimeout/);
  assert.match(scheduler, /!getOfficialPanelOpen\(\)/);
});

test('README 双语都写明与官方面板的互斥行为与降级', () => {
  assert.match(readmeZh, /官方会话面板/);
  assert.match(readmeZh, /互斥/);
  assert.match(readmeEn, /official session panel/i);
  assert.match(readmeEn, /mutually exclusive/i);
  assert.ok(!readmeZh.includes('1004 tests / 1001 pass'), '中文 README 基线应已更新');
  assert.ok(!readmeEn.includes('1004 tests / 1001 passed'), '英文 README 基线应已更新');
});

test('HUD 开关不会变成死键：关不掉官方时重试并补挂待办', () => {
  assert.match(clientSource, /function retryOfficialClose\(attempt = 0\) \{/u);
  assert.match(clientSource, /if \(attempt >= 1 && typeof document !== "undefined" && typeof KeyboardEvent === "function"\)/u, '第二次仍关不掉时补 Esc');
  assert.match(clientSource, /schedulePendingHudOpen\(\);/u, '重试后补挂待办');
});

/** 构造一份 attachOfficialPanelWatcher 的运行时环境（可控时钟、可控官方渲染状态）。 */
const build = ({ hudVisible = true, panelPresent = false, autoOpen = true } = {}) => {
  const listeners = new Map();
  const timers = new Map();
  let nextTimerId = 1;
  const state = {
    panelPresent,
    toggleClicks: 0,
    prevented: 0,
    stopped: 0,
    yields: 0,
    now: 1700000000000,
  };
  let observerCallback = null;
  const context = vm.createContext({
    window: {
      setTimeout: (fn, ms) => { const id = nextTimerId; nextTimerId += 1; timers.set(id, { fn, ms: ms ?? 0 }); return id; },
      clearTimeout: (id) => { timers.delete(id); },
    },
    document: {
      body: {},
      addEventListener: (type, fn, capture) => listeners.set(`${type}:${capture === true ? 'capture' : 'bubble'}`, fn),
      removeEventListener: (type, _fn, capture) => listeners.delete(`${type}:${capture === true ? 'capture' : 'bubble'}`),
      querySelector: (sel) => {
        if (sel === '[data-session-panel]') return state.panelPresent ? { id: 'panel' } : null;
        return null;
      },
      querySelectorAll: () => [],
    },
    MutationObserver: class {
      constructor(callback) { observerCallback = callback; }
      observe() {}
      disconnect() { observerCallback = null; }
    },
    Date: { now: () => state.now },
    readOfficialPanelOpen: () => ({ open: state.panelPresent, presentation: state.panelPresent ? 'docked' : null }),
    setOfficialPanelOpen: () => {},
    cancelOfficialOpenCheck: () => {},
    pendingHudOpen: false, pendingHudOpenTimer: null,
    // v0.24.2：观察器同一批刷新里顺带重算标签页状态；本用例只关心官方面板互斥。
    readChatTabActive: () => true,
    setChatTabActive: () => {},
    isHudVisible: () => hudVisible,
    yieldHudToOfficial: () => { state.yields += 1; },
    scheduler: () => {}, // 占位，保持 vm 上下文结构清晰
    officialToggleElement: () => ({
      click() {
        state.toggleClicks += 1;
        if (autoOpen) state.panelPresent = true;
        const listener = listeners.get('click:capture');
        if (listener) listener({ target: context.makeTarget(), preventDefault() {}, stopPropagation() {} });
      },
    }),
  });
  context.makeTarget = () => {
    const element = new context.Element();
    element.closest = sel => (sel === '[data-session-panel-toggle]' ? element : null);
    return element;
  };
  vm.runInContext('class Element {}; this.Element = Element;\n'
    + extractFunction('attachOfficialPanelWatcher')
    + '\nthis.start = () => attachOfficialPanelWatcher();', context);
  const stop = context.start();
  const event = () => ({ target: context.makeTarget(), preventDefault() { state.prevented += 1; }, stopPropagation() { state.stopped += 1; } });
  return {
    state, listeners, timers, stop,
    press: () => listeners.get('click:capture')(event()),
    runTimers: () => {
      let guard = 0;
      while (timers.size > 0 && guard < 50) {
        guard += 1;
        const [id, timer] = [...timers][0];
        timers.delete(id);
        state.now += Math.max(1, timer.ms);
        timer.fn();
      }
    },
    fire: () => { if (observerCallback !== null) observerCallback(); },
    setPanel: (present) => { state.panelPresent = present; },
  };
};

test('按下官方开关：当场让位、拦下点击，稳定窗口过后只派发一次', () => {
  const run = build({ hudVisible: true, autoOpen: true });
  run.press();
  assert.equal(run.state.prevented, 1, '必须拦下官方自己的 toggle');
  assert.equal(run.state.stopped, 1, '必须阻止事件冒泡到 React 根监听器');
  assert.equal(run.state.yields, 1, '必须先把 HUD 收起来（释放布局）');
  assert.equal(run.state.toggleClicks, 0, '布局未稳定前不得派发点击');
  run.runTimers();
  assert.equal(run.state.toggleClicks, 1, '稳定窗口过后只派发一次');
  run.stop();
});

test('官方从未出现时补点一次，最多两次', () => {
  const run = build({ hudVisible: true, autoOpen: false });
  run.press();
  run.runTimers();
  assert.equal(run.state.toggleClicks, 2, '官方始终没出现时补点一次（上限两次）');
  run.stop();
});

test('官方一旦出现过就不再补点（否则第二次点击会把它关掉）', () => {
  const run = build({ hudVisible: true, autoOpen: false });
  run.press();
  // 让位后官方自行停靠出来（停靠偏好本来就是开着的）：此时绝不能再派发点击，否则等于把它关掉。
  run.state.panelPresent = true;
  run.runTimers();
  assert.equal(run.state.toggleClicks, 0, '官方已出现时不得再点击');
  run.stop();
});

test('HUD 不可见时不拦截也不派发', () => {
  const run = build({ hudVisible: false });
  run.press();
  assert.equal(run.state.prevented, 0);
  assert.equal(run.state.toggleClicks, 0);
  assert.equal(run.timers.size, 0);
  run.stop();
});

test('连点合并：一次按压只派发一次', () => {
  const run = build({ hudVisible: true, autoOpen: true });
  run.press();
  run.press();
  run.press();
  run.runTimers();
  assert.equal(run.state.toggleClicks, 1);
  run.stop();
});

test('销毁时摘掉捕获监听并清掉待执行定时器', () => {
  const run = build({ hudVisible: true, autoOpen: true });
  run.press();
  run.stop();
  assert.equal(run.listeners.has('click:capture'), false, '销毁后不得残留 click 监听');
  assert.equal(run.timers.size, 0, '销毁时应清掉待执行定时器');
});

test('官方打开的确认窗口不会被高频 DOM 变更饿死', () => {
  // 右侧栏开合会让官方渲染标记瞬变；确认窗口若被每次通知重置，就永远等不到 → 白让位。
  const run = build({ hudVisible: true, autoOpen: true });
  run.press();
  for (let i = 0; i < 50; i += 1) run.fire();
  run.runTimers();
  assert.equal(run.state.toggleClicks, 1, '重复通知不得重置确认窗口，也不得重复派发');
  run.stop();
});

test('让位释放按值扫描：宿主重建正文节点后也不会把让位永久留下', () => {
  const makeNode = () => {
    const map = new Map();
    return {
      style: {
        setProperty: (name, value) => map.set(name, value),
        getPropertyValue: (name) => map.get(name) ?? '',
        removeProperty: (name) => { map.delete(name); },
      },
    };
  };
  const live = makeNode();
  live.style.setProperty('margin-left', '300px');
  const context = vm.createContext({
    document: { querySelectorAll: (sel) => (sel === '[data-conversation-content]' ? [live] : []) },
    inlinePushOriginals: new Map(),
  });
  vm.runInContext([
    extractFunction('releaseInlinePushOwned'),
    'this.release = releaseInlinePushOwned;',
  ].join('\n'), context);
  context.release('margin-left', '300px', undefined, null);
  assert.equal(live.style.getPropertyValue('margin-left'), '', '当前文档里的正文容器必须被释放');
});
