// dsh-awesome-hud — v0.18.5：设置弹窗「使用说明」标签页
// 覆盖：标签行结构与默认页、随时切换、目录/内容与大纲一致、图标、草稿保留、
// 底部栏常驻、目录高亮纯函数、中英文字典齐全、样式与接线。
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {
  MODULE_KEYS,
  defaultModules,
  defaultUsageDisplay,
  defaultContextSettings,
  normalizeContextSettings,
  normalizeModuleOrder,
  defaultPanelSettings,
  normalizePanelSettings,
  DEFAULT_OUTPUT_EXTENSIONS,
  defaultOutputSettings,
  normalizeOutputMaxCount,
  normalizeOutputExtension,
  normalizeOutputExtensions,
  normalizeOutputSettings,
  defaultPluginsSettings,
  normalizePluginsSettings,
  defaultMcpSettings,
  normalizeMcpSettings,
  mcpSettingsOf,
  PLUGINS_PAGE_SIZE_MIN,
  PLUGINS_PAGE_SIZE_MAX,
  PLUGINS_PAGE_SIZE_DEFAULT,
  MCP_PAGE_SIZE_MIN,
  MCP_PAGE_SIZE_MAX,
  MCP_PAGE_SIZE_DEFAULT,
  normalizePluginsPageSize,
  normalizeMcpPageSize,
} from '../lib/settings.js';
import { clientSettingRules, extractFunction, extractConst, hudClient, nodes, clientSource } from './helpers/client-harness.mjs';
import { assetFileFor } from '../lib/index.js';

const USAGE_SETTING_KEYS = ['deepseek', 'opencode', 'codex'];
const MODULE_LABELS = Object.fromEntries(MODULE_KEYS.map(key => [key, () => `label:${key}`]));

/**
 * 极简 hooks 运行时（与 settings-dialog-layout 同一套思路）：
 * state 按调用顺序保存在槽位里，setState 后由测试重新渲染，从而真实走一遍
 * 「点标签 → 渲染说明页 → 点回设置页」的交互。
 */
function createRuntime(primitives = null) {
  const slots = [];
  const refs = [];
  let cursor = 0;
  const context = vm.createContext({
    ...clientSettingRules('normalizePinned', 'normalizeCommitAiSettings', 'defaultCommitAiSettings'),
    primitives,
    Icon: 'Icon',
    t: key => key,
    interpolate: (value, params) => String(value).replace(/\{(\w+)\}/gu, (match, key) => (params && key in params ? String(params[key]) : match)),
    isImeComposing: () => false,
    // v0.28.1：设置页 Git 卡片订阅模型目录；轻量运行时不需要真实目录。
    useSnapshot: () => null,
    suppressNativeDragImage: () => {},
    MODULE_KEYS: [...MODULE_KEYS],
    MODULE_LABELS,
    USAGE_SETTING_KEYS,
    normalizeUsageFolded: value => (['none', 'deepseek', 'oc-5h', 'oc-1w', 'oc-1m', 'codex-5h', 'codex-1w'].includes(value) ? value : 'none'),
    defaultModules,
    defaultUsageDisplay,
    defaultContextSettings,
    normalizeContextSettings,
    normalizeModuleOrder,
    defaultPanelSettings,
    normalizePanelSettings,
    // v0.20.0：便笺条数上限
    NOTE_COUNT_MIN: 5,
    NOTE_COUNT_MAX: 20,
    defaultNoteSettings: () => ({ maxCount: 5, popupEdit: false }),
    normalizeNoteMaxCount: (value) => {
      const number = Number(value);
      return Number.isFinite(number) ? Math.min(20, Math.max(5, Math.round(number))) : 5;
    },
    defaultGitSettings: () => ({ view: 'list', showFiles: true, destination: 'float', showLocalChanges: false }),
    normalizeGitView: value => value === 'tree' ? 'tree' : 'list',
    normalizeGitSettings: raw => ({ view: raw?.view === 'tree' ? 'tree' : 'list', showFiles: raw?.showFiles !== false, destination: raw?.showFiles === false && raw?.destination === 'sidebar' ? 'sidebar' : 'float', showLocalChanges: raw?.showLocalChanges === true }),
    defaultPlansSettings: () => ({ destination: 'float' }),
    normalizePlansSettings: raw => ({ destination: raw?.destination === 'sidebar' ? 'sidebar' : 'float' }),
    GIT_VIEW_DEFAULT: 'list',
    OUTPUT_COUNT_MIN: 5,
    OUTPUT_COUNT_MAX: 20,
    OUTPUT_COUNT_DEFAULT: 10,
    OUTPUT_EXT_MAX_TAGS: 40,
    OUTPUT_EXT_MAX_LENGTH: 10,
    DEFAULT_OUTPUT_EXTENSIONS,
    defaultOutputSettings,
    normalizeOutputMaxCount,
    normalizeOutputExtension,
    normalizeOutputExtensions,
    normalizeOutputSettings,
    defaultPluginsSettings,
    normalizePluginsSettings,
    defaultMcpSettings,
    normalizeMcpSettings,
    PLUGINS_PAGE_SIZE_MIN,
    PLUGINS_PAGE_SIZE_MAX,
    PLUGINS_PAGE_SIZE_DEFAULT,
    MCP_PAGE_SIZE_MIN,
    MCP_PAGE_SIZE_MAX,
    MCP_PAGE_SIZE_DEFAULT,
    normalizePluginsPageSize,
    normalizeMcpPageSize,
    sameMcpSettings: (value) => (value === null || value === undefined || typeof value !== 'object' ? true : value.paged !== true && normalizeMcpPageSize(value.pageSize) === MCP_PAGE_SIZE_DEFAULT),
    samePluginsSettings: value => (value === null || typeof value !== 'object' ? true : value.paged !== true && normalizePluginsPageSize(value.pageSize) === PLUGINS_PAGE_SIZE_DEFAULT),
    normalizeNoteSettings: (raw) => ({ maxCount: raw !== null && raw !== undefined && Number.isFinite(Number(raw.maxCount)) ? Math.min(20, Math.max(5, Math.round(Number(raw.maxCount)))) : 5, popupEdit: raw?.popupEdit === true }),
    noteCountViolations: () => [],
    toast: () => {},
    IME_INPUT_PROPS: {},
    window: { clearTimeout() {}, setTimeout() {} },
    document: { activeElement: null },
  });
  context.react = {
    Fragment: 'fragment',
    createElement: (type, props, ...children) => ({
      type,
      props: children.length === 0 ? (props ?? {}) : { ...(props ?? {}), children: children.length === 1 ? children[0] : children },
      children,
    }),
    useState(init) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof init === 'function' ? init() : init;
      return [slots[index], next => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }];
    },
    useRef(value) {
      const index = cursor++;
      if (!(index in refs)) refs[index] = { current: value };
      return refs[index];
    },
    useEffect() {},
    useCallback(fn) { return fn; },
  };
  context.react_dom = { createPortal: node => node };
  vm.runInContext(
    [
      `const HUD_MENU_WIDTH = 200;`,
      `const HUD_MENU_ITEM_HEIGHT = 29;`,
      `const HUD_MENU_DIVIDER_HEIGHT = 9;`,
      `const HUD_MENU_PADDING = 12;`,
      `const HUD_MENU_MARGIN = 8;`,
      `const RESET_MENU_WIDTH = 248;`,
      `const HUD_SELECT_WIDTH_MIN = 180;`,
      `const HUD_SELECT_WIDTH_MAX = 320;`,
      `const HUD_SELECT_ITEM_HEIGHT = 34;`,
      `const HUD_SELECT_PADDING = 4;`,
      extractConst('HUD_CHEVRON_PATH'),
      extractConst('HUD_CHECK_PATH'),
      extractFunction('guideActiveKey'),
      extractConst('GUIDE_SECTIONS'),
      // v0.21.2：小标题结构 +「名称：说明」拆行 + 用量模块的关联插件地址。
      extractConst('GUIDE_LINKS'),
      extractFunction('splitGuideLine'),
      extractFunction('officialIcon'),
      extractFunction('officialControl'),
      extractFunction('viewportSize'),
      extractFunction('clampMenuPosition'),
      extractFunction('menuAnchorFrom'),
      extractFunction('useMenuFocus'),
      extractFunction('focusMenuItem'),
      extractFunction('HudMenu'),
      extractFunction('hudSelectMenuWidth'),
      extractFunction('measureSelectLabelWidth'),
      extractFunction('selectMenuPlacement'),
      extractFunction('HudSelectGlyph'),
      extractFunction('HudSelect'),
      extractFunction('HudSwitch'),
      extractFunction('HudSegmented'),
      extractFunction('HudNumberStepper'),
      extractFunction('HudTagInput'),
      extractFunction('sameOutputExtensions'),
      extractFunction('sameOutputSettings'),
      extractFunction('SettingRow'),
      extractFunction('SettingsGuide'),
      extractFunction('sameOrder'),
      extractFunction('sameSettingsDraft'),
      extractFunction('isDefaultModulesSettings'),
      extractFunction('isDefaultFeatureSettings'),
      extractFunction('isDefaultDraft'),
      extractFunction('useOverlayDismiss'),
      extractFunction('pinButtonState'),
      extractFunction('moveKeyToFront'),
      extractFunction('restoreKeyAt'),
      extractFunction('commitAiModelChoices'),
      extractFunction('SettingsDialog'),
    ].join('\n'),
    context,
  );
  // 顶层 const 不是全局对象属性，需要在同一词法环境里取值。
  const exposed = vm.runInContext('({ sections: GUIDE_SECTIONS, links: GUIDE_LINKS, activeKey: guideActiveKey })', context);
  // 官方控件保留为叶子节点，便于断言「确实用了官方组件」；其余本地函数组件展开成元素树。
  const keep = new Set([primitives?.Switch, primitives?.SegmentedControl].filter(Boolean));
  const expand = node => {
    if (node === null || typeof node !== 'object') return node;
    if (typeof node.type === 'function' && !keep.has(node.type)) return expand(node.type(node.props));
    return { ...node, children: (node.children ?? []).flat(Infinity).map(expand) };
  };
  let props = null;
  let last = null;
  return {
    sections: JSON.parse(JSON.stringify(exposed.sections)),
    links: JSON.parse(JSON.stringify(exposed.links)),
    guideActiveKey: exposed.activeKey,
    render(nextProps) {
      if (nextProps !== undefined) props = nextProps;
      cursor = 0;
      last = expand(context.SettingsDialog(props));
      return last;
    },
    get element() { return last; },
  };
}

function baseProps(overrides = {}) {
  return {
    modules: defaultModules(),
    usage: defaultUsageDisplay(),
    context: defaultContextSettings(),
    order: normalizeModuleOrder(null),
    panel: defaultPanelSettings(),
    note: { maxCount: 5, popupEdit: false },
    plugins: defaultPluginsSettings(),
    balanceAvailable: true,
    usageAvailability: { deepseek: true, opencode: true, codex: true },
    usageReasons: {},
    onClose() {},
    onConfirm() {},
    ...overrides,
  };
}

const classOf = node => node?.props?.className;
const byClass = (root, name) => nodes(root).filter(node => classOf(node) === name);
const textOf = node => {
  if (typeof node === 'string') return node;
  if (node === null || typeof node !== 'object') return '';
  return (node.children ?? []).flat(Infinity).map(textOf).join('');
};
const findTab = (root, key) => nodes(root).find(node => node.type === 'button' && node.props?.role === 'tab' && node.props?.id === `hud-settings-tab-${key}`);
const clickTab = (root, key) => findTab(root, key).props.onClick();
const switchesOf = root => nodes(root).filter(node => node.type === 'button' && node.props?.role === 'switch');

test('标签行：默认停在「HUD 设置」，三个 role=tab 且 aria 属性完整', () => {
  const runtime = createRuntime();
  const dialog = runtime.render(baseProps());

  const tabs = nodes(dialog).filter(node => node.type === 'button' && node.props?.role === 'tab');
  // v0.20.1：追加第三个标签「更新日志」。
  assert.equal(tabs.length, 3);
  assert.deepEqual(tabs.map(textOf), ['settingsTitle', 'settingsGuideTab', 'settingsChangelogTab'], '标签顺序固定：HUD 设置 → 使用说明 → 更新日志');
  assert.deepEqual(tabs.map(node => node.props['aria-selected']), [true, false, false]);
  assert.deepEqual(tabs.map(node => node.props['data-active']), [true, false, false]);
  assert.deepEqual(tabs.map(node => node.props.tabIndex), [0, -1, -1]);
  assert.equal(tabs[0].props.id, 'hud-settings-tab-settings');
  assert.equal(tabs[1].props.id, 'hud-settings-tab-guide');
  assert.equal(tabs[2].props.id, 'hud-settings-tab-changelog');
  assert.equal(tabs[0].props['aria-controls'], 'hud-settings-panel-settings');
  assert.equal(tabs[1].props['aria-controls'], 'hud-settings-panel-guide');
  assert.equal(tabs[2].props['aria-controls'], 'hud-settings-panel-changelog');
  assert.equal(nodes(dialog).filter(node => node.props?.role === 'tablist').length, 1);
  // 三个标签各带图标：设置页用官方 outline 齿轮（assets/icons/settings-outline.svg），
  // 说明页用「提示」图标（assets/icons/hint.svg），更新日志用「更新记录」图标（assets/icons/changelog.svg）。
  assert.deepEqual(tabs.map(tab => nodes(tab).find(node => node.type === 'Icon').props.name), ['settings-outline', 'hint', 'changelog']);

  // 默认只渲染设置页；说明页与更新日志页都不渲染。
  const body = byClass(dialog, 'hud-settings-body');
  assert.equal(body.length, 1, '头部与底部之间应有共享高度容器');
  assert.equal(byClass(body[0], 'hud-settings-panes').length, 1);
  assert.equal(byClass(body[0], 'hud-settings-guide').length, 0);
  assert.equal(byClass(body[0], 'hud-settings-changelog').length, 0);
});

test('点「使用说明」切到说明页，再点「HUD 设置」切回（随时切换）', () => {
  const runtime = createRuntime();
  let dialog = runtime.render(baseProps());
  clickTab(dialog, 'guide');
  dialog = runtime.render();

  const guide = byClass(dialog, 'hud-settings-guide');
  assert.equal(guide.length, 1, '说明页应渲染');
  assert.equal(guide[0].props.role, 'tabpanel');
  assert.equal(guide[0].props.id, 'hud-settings-panel-guide');
  assert.equal(guide[0].props['aria-labelledby'], 'hud-settings-tab-guide');

  clickTab(dialog, 'settings');
  dialog = runtime.render();
  const panes = byClass(dialog, 'hud-settings-panes');
  assert.equal(panes.length, 1, '再切回设置页');
  assert.equal(panes[0].props['data-hidden'], false);
  assert.equal(byClass(dialog, 'hud-settings-guide').length, 0);
});

test('说明页：14 个模块小节，每节按小标题分组并逐行「名称：说明」', () => {
  const runtime = createRuntime();
  const sections = runtime.sections;
  assert.equal(sections.length, 14, '每个模块一个小节');
  // 顺序按用户确认的清单（HUD 面板 → 会话 → 上下文 → 用量 → 产物 → Git → 任务 → 侧边对话 → 子代理 → 计划清单 → 便笺 → 待办 → MCP → 插件）。
  assert.deepEqual(sections.map(section => section.key), [
    'panel', 'session', 'context', 'usage', 'outputs', 'git', 'tasks', 'sidechat', 'subagents', 'plans', 'note', 'todo', 'mcp', 'plugins',
  ]);

  let dialog = runtime.render(baseProps());
  clickTab(dialog, 'guide');
  dialog = runtime.render();

  const toc = byClass(dialog, 'hud-guide-toc-item');
  assert.equal(toc.length, sections.length, '左侧目录项与大纲数量一致');
  assert.deepEqual(toc.map(textOf), sections.map(section => section.title));

  // v0.21.2：小标题固定按「小标题数量 ∈ 1–3」，HUD 面板与 Git 是三段，上下文、计划清单与便笺是两段。
  assert.deepEqual(sections.map(section => section.groups.length), [3, 1, 2, 1, 1, 3, 1, 1, 1, 2, 2, 1, 1, 1]);

  const rendered = byClass(dialog, 'hud-guide-section');
  assert.equal(rendered.length, sections.length);
  for (const [index, section] of sections.entries()) {
    const node = rendered[index];
    assert.equal(node.props.id, `hud-guide-section-${section.key}`);
    assert.equal(textOf(byClass(node, 'hud-guide-section-title')[0]), section.title);
    assert.equal(textOf(byClass(node, 'hud-guide-section-summary')[0]), section.summary, `${section.key} 的简介应与大纲一致`);
    const groups = byClass(node, 'hud-guide-group');
    assert.equal(groups.length, section.groups.length, `${section.key} 的小标题数量与大纲一致`);
    let total = 0;
    for (const [groupIndex, group] of section.groups.entries()) {
      // 小标题用 h3 呈现，替代原来的「展示 / 功能 / 设置」标签。
      const title = byClass(groups[groupIndex], 'hud-guide-group-title')[0];
      assert.equal(textOf(title), group.title, `${section.key}/${group.key} 小标题`);
      assert.equal(nodes(groups[groupIndex]).filter(node => node.props?.['data-kind'] !== undefined).length, 0, '不再按展示 / 功能 / 设置分组');
      const items = byClass(groups[groupIndex], 'hud-guide-item');
      const linkCount = (group.links === undefined ? 0 : runtime.links[group.links].length);
      assert.equal(items.length, group.items.length + linkCount, `${section.key}/${group.key} 的条目数量应与大纲一致`);
      // 正文条目：文案原样输出（名称与说明由客户端按冒号切开渲染，文本节点拼回原文）。
      assert.deepEqual(items.slice(0, group.items.length).map(textOf), group.items, `${section.key}/${group.key} 的条目应与大纲一致`);
      // 关联插件地址：名称 + 可点击链接。
      for (const [linkIndex, link] of (group.links === undefined ? [] : runtime.links[group.links]).entries()) {
        const linkItem = items[group.items.length + linkIndex];
        assert.ok(textOf(linkItem).includes(link.href), `${link.name} 需要渲染地址`);
        const anchor = nodes(linkItem).find(child => child.type === 'a');
        assert.equal(anchor.props.href, link.href);
        assert.equal(anchor.props.target, '_blank');
        assert.equal(anchor.props.rel, 'noreferrer noopener');
      }
      // 每个小标题下的条目保持克制（便笺模块说明 10 条是上限）。
      assert.ok(items.length >= 1 && items.length <= 12, `${section.key}/${group.key} 条目数量应克制（1–12 条）`);
      total += items.length;
    }
    // 整节上限：HUD 面板（8 + 2 + 11，v0.24.0 增加「官方面板互斥」；v0.24.2 增加「对话标签页」与「侧栏浮层」；
    // v0.24.3 增加「更多入口」与「悬停提示」）、
    // Git（7 + 3 + 4）、便笺（9 + 11，v0.22.0 增加「引用到输入框」与「切换便笺」）与计划清单（4 + 4）分多个小标题，允许更多；
    // 上下文分为模块说明和交接文档两组，v0.27.11 增加提示词配置说明、v0.29.0 增加交接引导说明后共 10 + 6 条。
    // Git 图谱组在 v0.29.0 增加合并冲突说明后共 12 + 6 + 3 条。
    const limit = section.key === 'context' ? 16 : section.key === 'panel' ? 23 : section.key === 'note' ? 20 : section.key === 'plan' ? 5 : section.key === 'git' ? 21 : 12;
    assert.ok(total >= 3 && total <= limit, `${section.key} 整节条目总数应为 3–${limit} 条（保持简短）`);
  }
});

test('说明页不渲染图标：目录项与小节标题只有文字（图标只加在「使用说明」标签上）', () => {
  const runtime = createRuntime();
  const sections = runtime.sections;
  let dialog = runtime.render(baseProps());
  clickTab(dialog, 'guide');
  dialog = runtime.render();

  const toc = byClass(dialog, 'hud-guide-toc-item');
  assert.equal(toc.length, sections.length);
  for (const item of toc) assert.equal(nodes(item).filter(node => node.type === 'Icon').length, 0, '左侧目录项不再带图标');

  const rendered = byClass(dialog, 'hud-guide-section');
  assert.equal(rendered.length, sections.length);
  for (const section of rendered) {
    const title = byClass(section, 'hud-guide-section-title')[0];
    assert.equal(nodes(title).filter(node => node.type === 'Icon').length, 0, '右侧小节标题不再带图标');
    assert.equal(textOf(title), sections[rendered.indexOf(section)].title);
  }
});

test('切换标签不丢设置草稿：切走再切回，开关仍是改后的值，确认时照常提交', () => {
  const confirmations = [];
  const runtime = createRuntime();
  let dialog = runtime.render(baseProps({ onConfirm: (...args) => confirmations.push(args) }));

  // 设置页「HUD面板通用设置」第一个开关：新建会话页默认展示（默认关）。
  const panelCard = () => byClass(dialog, 'hud-settings-section hud-settings-section-card')[0];
  assert.equal(switchesOf(panelCard())[0].props['aria-checked'], false);
  switchesOf(panelCard())[0].props.onClick();
  dialog = runtime.render();

  clickTab(dialog, 'guide');
  dialog = runtime.render();
  clickTab(dialog, 'settings');
  dialog = runtime.render();

  assert.equal(switchesOf(panelCard())[0].props['aria-checked'], true, '切走再切回仍保留改后的草稿');

  nodes(dialog).find(node => node.type === 'button' && node.props?.['data-kind'] === 'confirm').props.onClick();
  assert.equal(confirmations.length, 1);
  const panelDraft = JSON.parse(JSON.stringify(confirmations[0][4]));
  assert.equal(panelDraft.newSessionOpen, true);
});

test('切换标签时弹窗高度不变：设置页保持挂载（隐藏）+ 说明页绝对定位覆盖同一区域', () => {
  const runtime = createRuntime();
  let dialog = runtime.render(baseProps());
  const bodyBefore = byClass(dialog, 'hud-settings-body')[0];
  const panesBefore = byClass(bodyBefore, 'hud-settings-panes')[0];
  assert.ok(panesBefore);
  assert.equal(panesBefore.props['data-hidden'], false);
  assert.equal(byClass(bodyBefore, 'hud-settings-guide').length, 0);

  clickTab(dialog, 'guide');
  dialog = runtime.render();
  const bodyAfter = byClass(dialog, 'hud-settings-body')[0];
  const panesAfter = byClass(bodyAfter, 'hud-settings-panes')[0];
  const guideAfter = byClass(bodyAfter, 'hud-settings-guide')[0];
  assert.ok(panesAfter, '说明页打开时设置页仍挂载，作为高度基准');
  assert.equal(panesAfter.props['data-hidden'], true, '此时设置页不可见也不可交互');
  assert.equal(panesAfter.props['aria-hidden'], true);
  assert.ok(guideAfter, '说明页覆盖在同一区域上');
  assert.equal(bodyAfter.children.filter(Boolean).length, 2, 'body 中同时存在高度基准与说明页');

  // 样式保证「隐藏但仍占位」与「绝对定位覆盖」，因此两个标签下弹窗高度完全一致。
  assert.match(clientSource, /\.hud-settings-body\{flex:1 1 auto;min-height:0;position:relative;display:flex;align-items:stretch\}/);
  assert.match(clientSource, /\.hud-settings-panes\[data-hidden=true\]\{visibility:hidden;pointer-events:none\}/);
  assert.match(clientSource, /\.hud-settings-guide\{position:absolute;inset:0;display:flex;align-items:stretch\}/);
});

test('底部栏常驻：未改动时「恢复默认」「保存设置」都置灰，改动后可提交', () => {
  const confirmations = [];
  const runtime = createRuntime();
  let dialog = runtime.render(baseProps({ onConfirm: (...args) => confirmations.push(args) }));
  const footer = () => nodes(dialog).filter(node => node.type === 'button' && node.props?.['data-kind']);
  // v0.20.1：设置页移除「取消」按钮，底部只剩「恢复默认 / 保存设置」。
  assert.deepEqual(footer().map(node => node.props['data-kind']), ['reset', 'confirm']);
  assert.equal(footer()[0].props.disabled, true, '没有改动时「恢复默认」置灰');
  // v0.20.0：本次打开设置页后没有改动时，「保存设置」同样置灰。
  assert.equal(footer()[1].props.disabled, true, '没有改动时「保存设置」置灰');
  footer()[1].props.onClick();
  assert.equal(confirmations.length, 0, '置灰时点击不提交');

  // 改一个开关后再切到说明页：底部栏仍常驻，且「保存设置」可提交。
  const switchNode = nodes(dialog).find(node => node.props?.role === 'switch' && node.type === 'button');
  assert.ok(switchNode, '设置页应有可切换的开关');
  switchNode.props.onClick();
  dialog = runtime.render();
  clickTab(dialog, 'guide');
  dialog = runtime.render();
  assert.deepEqual(footer().map(node => node.props['data-kind']), ['reset', 'confirm']);
  assert.equal(footer()[1].props.disabled, false, '改动后「保存设置」可点');
  footer()[1].props.onClick();
  assert.equal(confirmations.length, 1);
  assert.equal(confirmations[0].length, 11, "确认提交当前设置草稿");
});

test('guideActiveKey：首屏 / 阈值边界 / 末尾 / 负滚动位置 / 空大纲', () => {
  const runtime = createRuntime();
  const activeKey = runtime.guideActiveKey;
  const keys = ['a', 'b', 'c'];
  const offsets = [0, 120, 260];
  assert.equal(activeKey(keys, offsets, 0), 'a', '首屏停在第一节');
  assert.equal(activeKey(keys, offsets, 100), 'a', '未越过阈值仍是第一节');
  assert.equal(activeKey(keys, offsets, 104), 'b', '越过阈值切到第二节');
  assert.equal(activeKey(keys, offsets, 243), 'b');
  assert.equal(activeKey(keys, offsets, 244), 'c');
  assert.equal(activeKey(keys, offsets, 100000), 'c', '滚到底停在最后一节');
  assert.equal(activeKey(keys, offsets, -50), 'a', '负滚动位置回落第一节');
  assert.equal(activeKey([], [], 0), '');
});

test('双语：大纲与标签引用的键在 zh / en 字典中都存在且非空', () => {
  const sections = vm.runInNewContext(`${extractConst('GUIDE_SECTIONS')}\nGUIDE_SECTIONS;`);
  const keys = ['settingsGuideTab'];
  for (const section of sections) {
    keys.push(section.title);
    keys.push(section.summary);
    for (const group of section.groups) {
      keys.push(group.title);
      keys.push(...group.items);
    }
  }

  const client = hudClient();
  const dicts = client.dictionaries[0];
  assert.ok(dicts !== undefined, '应注册中英字典');
  for (const key of keys) {
    assert.equal(typeof dicts.zh[key], 'string', `中文缺键：${key}`);
    assert.equal(typeof dicts.en[key], 'string', `英文缺键：${key}`);
    assert.ok(dicts.zh[key].length > 0 && dicts.en[key].length > 0, `${key} 不应为空`);
  }

  // 新增说明键两侧数量一致（不出现单侧漏写）。
  const guideKeys = dict => Object.keys(dict).filter(key => key.startsWith('guide') || key === 'settingsGuideTab').sort();
  assert.deepEqual(guideKeys(dicts.zh), guideKeys(dicts.en));
});

test('样式：目录 240px 与设置页左栏对齐、内容区独立滚动、选中标签品牌色下划线', () => {
  assert.match(clientSource, /\.hud-settings-head\{flex:none;padding:0 14px;height:40px;align-items:stretch;box-sizing:border-box\}/);
  assert.match(clientSource, /\.hud-settings-tab\[data-active=true\]\{color:var\(--dsw-alias-label-primary\);border-bottom-color:var\(--dsw-alias-state-business-primary\)\}/);
  assert.match(clientSource, /\.hud-settings-body\{flex:1 1 auto;min-height:0;position:relative;display:flex;align-items:stretch\}/);
  assert.match(clientSource, /\.hud-guide-toc\{flex:none;width:240px;box-sizing:border-box;overflow-y:auto/);
  assert.match(clientSource, /\.hud-guide-content\{flex:1 1 auto;min-width:0;overflow-y:auto/);
  assert.match(clientSource, /\.hud-guide-section\{display:flex;flex-direction:column;gap:8px;scroll-margin-top:8px/);
  assert.match(clientSource, /\.hud-guide-group\{display:flex;flex-direction:column;gap:3px;min-width:0\}/);
  // v0.21.2：分组标签换成小标题，条目名称单独加重，附加插件地址用链接色。
  assert.match(clientSource, /\.hud-guide-group-title\{margin:2px 0 0;font-size:11\.5px;line-height:17px;font-weight:600;color:var\(--dsw-alias-label-primary\)\}/);
  assert.match(clientSource, /\.hud-guide-item-name\{font-weight:600;color:var\(--dsw-alias-label-primary\)\}/);
  assert.match(clientSource, /\.hud-guide-link\{color:var\(--dsw-alias-state-business-primary\);text-decoration:none/);
  assert.match(clientSource, /\.hud-guide-item\{font-size:12\.5px;line-height:19px;color:var\(--dsw-alias-label-secondary\);overflow-wrap:anywhere\}/);
});

test('接线：SettingsDialog 持有标签状态，说明页与设置页共享高度容器', () => {
  assert.match(clientSource, /const \[tab, setTab\] = react\.useState\("settings"\);/);
  assert.match(clientSource, /role: "tablist"/);
  assert.match(clientSource, /className: "hud-settings-body" \},/);
  assert.match(clientSource, /"data-hidden": tab !== "settings", "aria-hidden": tab !== "settings", className: "hud-settings-panes" \},/);
  assert.match(clientSource, /tab === "guide" \? react\.createElement\(SettingsGuide, \{ panelId: "hud-settings-panel-guide", labelledBy: "hud-settings-tab-guide" \}\) : null, tab === "changelog" \? react\.createElement\(SettingsChangelog, \{ panelId: "hud-settings-panel-changelog", labelledBy: "hud-settings-tab-changelog" \}\) : null\),/);
  assert.match(clientSource, /function SettingsGuide\(props\) \{/);
  assert.match(clientSource, /function SettingsChangelog\(props\) \{/);
  assert.match(clientSource, /const CHANGELOG_ENTRIES = \[/);
  assert.match(clientSource, /function guideActiveKey\(keys, offsets, scrollTop, threshold = 16\) \{/);
  // 「使用说明」标签左侧用 assets/icons/hint.svg；大纲与页面内不再配图标。
  assert.match(clientSource, /react\.createElement\(Icon, \{ name: "hint", size: 14, color: "inherit" \}\)/);
  assert.match(clientSource, /className: "hud-guide-group",/);
  // v0.21.2：分组用 h3 小标题，不再出现 data-kind。
  assert.match(clientSource, /className: "hud-guide-group-title" \}, t\(group\.title\)\)/);
  assert.doesNotMatch(clientSource, /"data-kind": group\.kind,/);
  assert.doesNotMatch(clientSource, /\{ key: "panel", icon:/);
});

test('宿主资产白名单已放行标签图标（hint.svg、settings-outline.svg 与 changelog.svg）', () => {
  for (const name of ['hint.svg', 'settings-outline.svg', 'changelog.svg']) {
    const asset = assetFileFor(name);
    assert.ok(asset.path.endsWith(`/assets/icons/${name}`), asset.path);
    assert.equal(asset.contentType, 'image/svg+xml');
  }
  // 白名单同时承担防路径穿越：未登记文件名直接抛错。
  assert.throws(() => assetFileFor('../package.json'));
});
