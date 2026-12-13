// dsh-awesome-hud — v0.24.0：HUD 与官方「会话面板」互斥
// 覆盖：可见性判定与 DOM 观察、首帧派生状态、绝不控制官方按钮、文档说明与版本一致性。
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
  // 兜底：没有 DOM 时不能抛错。
  assert.match(source, /typeof document === "undefined"/);
});

test('HUD 可见性叠加官方会话面板：官方优先，HUD 让位', () => {
  const source = extractFunction('isHudVisible');
  assert.match(source, /officialPanelOpen/);
  // 官方检查必须在返回 true 之前生效。
  assert.ok(source.indexOf('officialPanelOpen') < source.indexOf('return true'));
});

test('官方会话面板开合由 body MutationObserver 驱动，且只观察相关属性', () => {
  const source = extractFunction('attachOfficialPanelWatcher');
  assert.match(source, /new MutationObserver/);
  assert.match(source, /observer\.observe\(document\.body/);
  assert.match(source, /attributeFilter/);
  assert.match(source, /"data-session-panel"/);
  assert.match(source, /"hidden"/);
  // 官方服务不可用或测试环境无 MutationObserver 时降级为仅初始读取。
  assert.match(source, /typeof MutationObserver === "undefined"/);
});

test('首帧三处派生状态都叠加官方会话面板判断', () => {
  // 标题栏按钮、shell.overlay 悬浮入口、面板根各一处。
  assert.equal(clientSource.split('&& !getOfficialPanelOpen()').length - 1, 3);
});

test('互斥：打开 HUD 前点官方开关关闭官方，且不改官方记忆/DOM 显隐', () => {
  const openHud = extractFunction('openHud');
  assert.match(openHud, /getOfficialPanelOpen\(\)/);
  assert.match(openHud, /closeOfficialPanel\(\)/);
  // 必须先关官方、再置 hudOpen，否则派生可见性会把刚打开的 HUD 立刻隐藏。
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

test('官方浮层打开期间托住 HUD 布局推挤，避免宿主把刚打开的浮层自动收起', () => {
  // 宿主 SessionPanel 的浮层一旦检测到「会话页尾重新长出停靠位」就会自动关闭；
  // HUD 面板壳必须保持挂载（不可见）以继续占住尾部空间，官方浮层才能停留。
  const hold = extractFunction('getOfficialOverlayHold');
  assert.match(hold, /officialPanelOpen/);
  assert.match(hold, /officialPanelPresentation === "overlay"/);
  const setter = extractFunction('setOfficialPanelOpen');
  // 挂载首次对账（initial）只派生隐藏，不改写记忆，避免启动时默认停靠的官方面板清掉 HUD 记忆。
  assert.match(setter, /const hudWasVisible = next && isHudVisible\(\);/);
  assert.match(setter, /if \(!initial && next && hudWasVisible && getHudOpen\(\)\) setHudOpen\(false\)/);
  assert.match(extractFunction('attachOfficialPanelWatcher'), /setOfficialPanelOpen\(initial\.open, initial\.presentation, true\)/);
  const read = extractFunction('readOfficialPanelOpen');
  assert.match(read, /"data-session-panel"/);
  assert.match(read, /presentation === "overlay" \? "overlay" : "docked"/);
  assert.match(clientSource, /const showHudPanel = visible \|\| layoutHold;/);
  assert.match(clientSource, /layoutHold: !visible,/);
  assert.match(clientSource, /"data-layout-hold": layoutHold \? "" : undefined/);
  assert.match(clientSource, /\.hud-panel\[data-layout-hold\]\{visibility:hidden;pointer-events:none\}/);
});

test('使用说明与更新日志都有本版条目，双语键齐全', () => {
  const { zh, en } = hudClient().dictionaries[0];
  for (const key of ['guideOfficialPanel', 'changelog0240GroupPanel', 'changelog0240OfficialPriority',
    'changelog0240OfficialRestore', 'changelog0240OfficialJudge', 'changelog0240OfficialDegrade']) {
    assert.equal(typeof zh[key], 'string', `zh 缺少 ${key}`);
    assert.equal(typeof en[key], 'string', `en 缺少 ${key}`);
  }
  assert.equal(entries[0].version, 'v0.24.0');
  assert.equal(entries[0].date, '2026-12-13');
  assert.equal(`v${manifest.version}`, entries[0].version);
});

test('官方开关 pointerdown 先同步松开 HUD 推挤，官方才能按停靠形态打开', () => {
  // 用户点官方开关时 pointerdown 先于官方 click：这一刻必须撤销 HUD 的页尾预留，
  // 否则官方测到 room=false 会退化成浮层（落在会话区中部、且会被宿主自动收起）。
  const watcher = extractFunction('attachOfficialPanelWatcher');
  assert.match(watcher, /addEventListener\("pointerdown", onPointerDown, true\)/);
  assert.match(watcher, /closest\("\[data-session-panel-toggle\]"\)/);
  assert.match(watcher, /hudLayoutRelease\(\)/);
  assert.match(watcher, /removeEventListener\("pointerdown", onPointerDown, true\)/);
  // HUD 面板挂载时注册同步释放函数，只撤推挤、不立刻卸载。
  assert.match(clientSource, /hudLayoutRelease = releaseForOfficial;/);
  const release = clientSource.match(/const releaseForOfficial = \(\) => \{[\s\S]*?\n\t{5}\};/);
  assert.ok(release !== null, '缺少 releaseForOfficial');
  assert.match(release[0], /restoreInlinePush\(node, writes\)/);
  assert.match(release[0], /pushWrites\.clear\(\)/);
  assert.match(release[0], /restoreTurnNavigation\(\)/);
  assert.match(release[0], /domObserver\?\.disconnect\(\)/);
});

test('关闭官方后才补打开 HUD：等观察器确认，避免被 official=true 重新关掉', () => {
  const openHud = extractFunction('openHud');
  assert.match(openHud, /schedulePendingHudOpen\(\)/);
  // 官方还开着时必须先登记待办并 return，由官方关闭广播补打开 HUD。
  assert.ok(openHud.indexOf('schedulePendingHudOpen()') < openHud.indexOf('return;'));
  const setter = extractFunction('setOfficialPanelOpen');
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
  // 升级说明的测试基线随本次修正。
  assert.ok(!readmeZh.includes('1004 tests / 1001 pass'), '中文 README 基线应已更新');
  assert.ok(!readmeEn.includes('1004 tests / 1001 passed'), '英文 README 基线应已更新');
});
