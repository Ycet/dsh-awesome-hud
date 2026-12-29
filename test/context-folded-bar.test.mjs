// dsh-awesome-hud — v0.25.3：上下文折叠始终保留进度条，折叠进度条悬停框追加活动统计、会话统计与用量。
// v0.27.3：折叠态悬停框补充工具 / 命令 / 技能 / 子 Agent 数量行。
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { clientSettingRules, clientSource as source, extractFunction } from './helpers/client-harness.mjs';

/** 抽取悬停框内容推导纯函数：前后端无依赖，可直接验证折叠/展开与缺失数据的组合。 */
function loadTipPresentation() {
  const context = vm.createContext({});
  vm.runInContext(`${extractFunction('contextTipPresentation')}\nthis.contextTipPresentation = contextTipPresentation;`, context);
  return context.contextTipPresentation;
}

test('contextTipPresentation：展开态只保留七类明细，折叠态追加已启用的统计/用量两行', () => {
  const present = loadTipPresentation();
  const stats = '11 轮 554 步 · 103 tok/s';
  const usage = '210M tok · 缓存命中 98.5%';

  // 展开态：即使传入两行文案，也不进入提示框额外内容。
  assert.deepEqual(JSON.parse(JSON.stringify(present(false, 7, stats, usage))), {
    hasParts: true, extraLines: [], showsBreakdown: true,
  });
  assert.equal(present(false, 0, stats, usage).showsBreakdown, false, '展开态没有七类明细时仍不显示提示');

  // 折叠态：七类明细 + 两行完整文案与各自图标，顺序固定为统计 → 用量。
  const folded = JSON.parse(JSON.stringify(present(true, 7, stats, usage)));
  assert.equal(folded.hasParts, true);
  assert.equal(folded.showsBreakdown, true);
  assert.deepEqual(folded.extraLines, [
    { kind: 'stats', icon: 'gauge', text: stats },
    { kind: 'usage', icon: 'database', text: usage },
  ]);
});

test('contextTipPresentation：折叠态按设置/数据可用性裁剪，缺失整行与空文案不占位', () => {
  const present = loadTipPresentation();
  const statsOnly = JSON.parse(JSON.stringify(present(true, 0, '1 轮 2 步', null)));
  assert.deepEqual(statsOnly, {
    hasParts: false,
    extraLines: [{ kind: 'stats', icon: 'gauge', text: '1 轮 2 步' }],
    showsBreakdown: true, // 无七类明细但仍有折叠附加信息，悬浮进度条仍展示提示框
  });
  const usageOnly = JSON.parse(JSON.stringify(present(true, 7, '', '12M tok')));
  assert.equal(usageOnly.hasParts, true);
  assert.deepEqual(usageOnly.extraLines, [{ kind: 'usage', icon: 'database', text: '12M tok' }]);
  assert.deepEqual(JSON.parse(JSON.stringify(present(true, 0, null, undefined))), {
    hasParts: false, extraLines: [], showsBreakdown: false,
  }, '统计/用量都关闭或无数据时折叠进度条不显示空提示');
});

test('contextTipPresentation：折叠态活动统计行排在统计/用量之前，展开态与无数据时不追加', () => {
  const present = loadTipPresentation();
  const activity = [
    { kind: 'tools', value: '391', label: '工具' },
    { kind: 'commands', value: '326', label: '命令' },
    { kind: 'skills', value: '1', label: '技能' },
    { kind: 'agents', value: '2', label: '子 Agent' },
  ];
  const folded = JSON.parse(JSON.stringify(present(true, 7, '11 轮 554 步', '210M tok', activity)));
  assert.deepEqual(folded.extraLines, [
    { kind: 'activity', items: activity },
    { kind: 'stats', icon: 'gauge', text: '11 轮 554 步' },
    { kind: 'usage', icon: 'database', text: '210M tok' },
  ], '顺序与展开态模块一致：活动统计 → 会话统计 → Token 用量');
  assert.deepEqual(JSON.parse(JSON.stringify(present(false, 7, '11 轮 554 步', '210M tok', activity))).extraLines, [],
    '展开态提示框不追加活动统计');
  // 仅活动统计有数据（统计/用量关闭或无数据）时，折叠进度条仍展示含活动统计的提示框。
  assert.deepEqual(JSON.parse(JSON.stringify(present(true, 0, null, null, activity))), {
    hasParts: false,
    extraLines: [{ kind: 'activity', items: activity }],
    showsBreakdown: true,
  });
  // 空数组或非法项不占位。
  assert.deepEqual(JSON.parse(JSON.stringify(present(true, 0, null, null, []))), {
    hasParts: false, extraLines: [], showsBreakdown: false,
  });
  assert.deepEqual(JSON.parse(JSON.stringify(present(true, 0, null, null, [null, 'x', activity[0]]))).extraLines,
    [{ kind: 'activity', items: [activity[0]] }], '过滤无效项');
});

test('上下文提示框接线：折叠附加行渲染在七类明细之下，展开态不渲染', () => {
  assert.match(source, /const activityTipItems = activityRow === null \? \[\] : activityItems\.map\(\(item\) => \(\{/);
  assert.match(source, /const contextTip = contextTipPresentation\(props\.fold === true, parts\.length, statsLine, usageLine, activityTipItems\);/);
  assert.match(source, /const breakdownRows = !contextTip\.hasParts \? null : tipRows\(parts\.map/);
  assert.match(source, /breakdownRows === null \? null : react\.createElement\("div", \{ className: "hud-context-tip-rule" \}\)/);
  assert.match(source, /className: "hud-context-tip-lines"/);
  assert.match(source, /className: "hud-context-tip-line"/);
  assert.match(source, /react\.createElement\(Icon, \{ name: line\.icon, size: 14 \}\),\s*\n\s*react\.createElement\("span", null, line\.text\)/);
  // 活动统计行：加粗数值 + 灰色标签，项间用「·」分隔。
  assert.match(source, /line\.kind === "activity"/);
  assert.match(source, /className: "hud-context-tip-line hud-context-tip-activity"/);
  assert.match(source, /className: "hud-context-tip-activity-item"/);
  assert.match(source, /react\.createElement\("b", \{ className: "hud-context-activity-value" \}, item\.value\)/);
  assert.match(source, /\.hud-context-tip-activity\{flex-wrap:wrap;align-items:baseline;gap:0;min-width:0;font-size:11px;line-height:18px;color:var\(--dsw-alias-label-tertiary\)\}/);
  assert.match(source, /\.hud-context-tip-activity-item\{white-space:nowrap\}/);
  assert.match(source, /\.hud-context-tip-lines\{display:flex;flex-direction:column;gap:3px\}/);
  assert.match(source, /\.hud-context-tip-line\{display:flex;align-items:center;gap:6px;min-width:0;font-size:12px;line-height:18px/);
  assert.match(source, /if \(contextTip\.showsBreakdown\) showTip\(event, "breakdown"\);/);
});

test('上下文折叠始终保留进度条：移除旧设置行，折叠行无条件渲染（旧 keepBarFolded=false 也保留）', () => {
  assert.doesNotMatch(source, /settingsContextKeepBar/);
  assert.doesNotMatch(source, /foldedBarVisible|settings\.keepBarFolded/);
  assert.match(source, /react\.createElement\("div", \{\s*\n\s*className: props\.fold === true \? "hud-context-row hud-context-row-folded" : "hud-context-row",/);
  const { defaultContextSettings, normalizeContextSettings } = clientSettingRules("defaultContextSettings", "normalizeContextSettings");
  const defaults = { barStyle: "default", showActivity: true, showStats: true, showUsage: true, showBreakdown: false };
  assert.deepEqual({ ...defaultContextSettings() }, defaults);
  assert.deepEqual({ ...normalizeContextSettings({ showBreakdown: true, keepBarFolded: false }) }, { ...defaults, showBreakdown: true });
});
