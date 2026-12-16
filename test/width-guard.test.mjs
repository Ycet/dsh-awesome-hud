// dsh-awesome-hud — v0.25.3：右侧 HUD 会话宽度守卫。
// 覆盖：右侧卡片/边栏根属性与清理、左侧与浮层不启用、注入规则契约与宿主预留/手柄几何上限。
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { hudClient, nodes, extractFunction, clientSource } from './helpers/client-harness.mjs';

const PANEL_KEY = 'dsh-awesome-hud:panel';
const GUARD_ATTR = 'data-dsh-awesome-hud-width-guard';
const rightCardPrefs = JSON.stringify({ style: 'card', side: 'right', newSessionOpen: true, chatOpen: true });
const rightSidebarPrefs = JSON.stringify({ style: 'sidebar', side: 'right', newSessionOpen: true, chatOpen: true });
const leftCardPrefs = JSON.stringify({ style: 'card', side: 'left', newSessionOpen: true, chatOpen: true });

/** 构造布局 effect 需要的最小 DOM：正文、滚动容器、输入框座位与会话根节点。 */
function makeDom({ anchorLeft = 256 } = {}) {
  const makeStyle = () => {
    const values = new Map();
    return {
      getPropertyValue: property => values.get(property) ?? '',
      getPropertyPriority: () => '',
      setProperty: (property, value) => { values.set(property, String(value)); },
      removeProperty: property => { values.delete(property); },
      peek: property => values.get(property) ?? '',
    };
  };
  const seat = { style: makeStyle() };
  const body = {
    style: makeStyle(),
    getBoundingClientRect: () => ({ left: anchorLeft + 300, right: 1200, width: 1200 - anchorLeft - 300 }),
  };
  // 模拟现代宿主：正文节点上带发布宽度用的内联变量，供 CSS 属性选择器识别。
  body.style.setProperty('--dsh-conversation-column-width', '1200px');
  body.style.setProperty('--dsh-conversation-viewport-width', '1200px');
  const scroll = {
    style: makeStyle(),
    closest: selector => (selector === '[data-conversation-content]' ? body : null),
    querySelector: selector => {
      if (selector === '[data-conversation-composer-overlay]') return {};
      if (selector === '[data-composer-seat]') return seat;
      return null;
    },
  };
  const root = {
    getBoundingClientRect: () => ({ left: anchorLeft, right: 1200, width: 1200 - anchorLeft }),
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const header = {
    closest: selector => (selector === 'header' ? header : null),
    getBoundingClientRect: () => ({ left: anchorLeft, right: 1200, bottom: 44, top: 0 }),
  };
  const sessionHost = { closest: selector => (selector === '[data-phase]' ? root : null) };
  return { seat, body, scroll, root, header, sessionHost };
}

/** 按选择器把假 DOM 交给 harness 的 document.querySelector。 */
function selectorMap(dom) {
  const corner = { closest: selector => (selector === 'header' ? dom.header : null) };
  return selector => {
    if (selector === '[data-conversation-header-corner]') return corner;
    if (selector === '[data-slot="conversation.composer.bar"]') return { getBoundingClientRect: () => ({ bottom: 760 }) };
    if (selector === '[data-slot="conversation.session"]') return dom.sessionHost;
    if (selector === '[data-phase]') return dom.root;
    if (selector === '[data-conversation-scroll]') return dom.scroll;
    return null;
  };
}

/** 打开面板并返回布局 effect（含 data-conversation-header-corner 的 effect）。 */
function openLayout(client) {
  const rendered = () => nodes(client.root()).some(node => node?.type?.name === 'HudPanel');
  if (!rendered()) client.button().props.onClick();
  assert.ok(rendered(), '面板应处于展开态');
  const panel = client.panel();
  const geometry = client.effects.find(fn => String(fn).includes('data-conversation-header-corner'));
  assert.ok(geometry, '几何让位 effect 必须注册');
  return { panel, geometry };
}

test('右侧卡片：写入 card 守卫属性，保留宿主预留且不写正文 margin；清理与重开正确切换', () => {
  const dom = makeDom();
  const client = hudClient({ storage: { [PANEL_KEY]: rightCardPrefs }, querySelector: selectorMap(dom) });
  const { panel, geometry } = openLayout(client);

  assert.equal(panel.props['data-side'], 'right');
  assert.equal(panel.props['data-style'], 'card');
  const cleanup = geometry();
  assert.equal(client.rootAttributes.get(GUARD_ATTR), 'card');
  assert.equal(dom.body.style.peek('--dsh-chat-end-reserve'), '348px', '原有右侧预留保持不变');
  assert.equal(dom.body.style.peek('margin-right'), '', '不改为压缩正文布局宽度');
  assert.equal(dom.body.style.peek('--dsh-chat-user-width'), '', '不覆盖宿主拖动偏好');
  assert.equal(dom.body.style.peek('--dsh-chat-content-width'), '', '不改写宿主正文别名');

  cleanup();
  assert.equal(client.rootAttributes.has(GUARD_ATTR), false, '卸载应移除根守卫');
  assert.equal(dom.body.style.peek('--dsh-chat-end-reserve'), '', '卸载同时撤销宿主预留');

  geometry();
  assert.equal(client.rootAttributes.get(GUARD_ATTR), 'card', '重开/重新挂载后守卫恢复');
});

test('右侧边栏：写入 sidebar 守卫属性，宿主预留仍为 340px', () => {
  const dom = makeDom();
  const client = hudClient({ storage: { [PANEL_KEY]: rightSidebarPrefs }, querySelector: selectorMap(dom) });
  const { panel, geometry } = openLayout(client);
  assert.equal(panel.props['data-style'], 'sidebar');
  geometry();
  assert.equal(client.rootAttributes.get(GUARD_ATTR), 'sidebar');
  assert.equal(dom.body.style.peek('--dsh-chat-end-reserve'), '340px');
  assert.equal(dom.body.style.peek('margin-right'), '');
});

test('左侧面板不启用宽度守卫；清理不误删其它实例写入的同名属性', () => {
  const dom = makeDom();
  const left = hudClient({ storage: { [PANEL_KEY]: leftCardPrefs }, querySelector: selectorMap(dom) });
  const leftLayout = openLayout(left);
  const leftCleanup = leftLayout.geometry();
  assert.equal(leftLayout.panel.props['data-side'], 'left');
  assert.equal(left.rootAttributes.has(GUARD_ATTR), false, '左侧沿用原有 margin-left 让位，不启用右侧守卫');
  assert.equal(dom.body.style.peek('margin-left'), '300px');
  leftCleanup();
  assert.equal(dom.body.style.peek('margin-left'), '');

  const rightDom = makeDom();
  const right = hudClient({ storage: { [PANEL_KEY]: rightCardPrefs }, querySelector: selectorMap(rightDom) });
  const rightLayout = openLayout(right);
  const rightCleanup = rightLayout.geometry();
  assert.equal(right.rootAttributes.get(GUARD_ATTR), 'card');
  // 模拟已有另一实例/更高优先级写入 sidebar：当前实例清理不得误删别人的属性。
  right.rootAttributes.set(GUARD_ATTR, 'sidebar');
  rightCleanup();
  assert.equal(right.rootAttributes.get(GUARD_ATTR), 'sidebar');
});

test('浮层模式不让位也不启用宽度守卫，退出浮层恢复卡片守卫', () => {
  const dom = makeDom();
  const client = hudClient({ storage: { [PANEL_KEY]: rightCardPrefs }, querySelector: selectorMap(dom) });
  const hudElement = nodes(client.root()).find(node => node?.type?.name === 'HudPanel');
  assert.ok(hudElement, '右侧卡片面板应渲染');
  client.effects.length = 0;
  hudElement.type({ ...hudElement.props, overlayMode: true });
  const overlayGeometry = client.effects.find(fn => String(fn).includes('data-conversation-header-corner'));
  assert.ok(overlayGeometry, '浮层布局 effect 应注册');
  overlayGeometry();
  assert.equal(client.rootAttributes.has(GUARD_ATTR), false, '浮层直接覆盖正文，不应启用守卫');
  assert.equal(dom.body.style.peek('--dsh-chat-end-reserve'), '', '浮层不写宿主预留');

  const normalClient = hudClient({ storage: { [PANEL_KEY]: rightCardPrefs }, querySelector: selectorMap(makeDom()) });
  const normal = openLayout(normalClient);
  normal.geometry();
  assert.equal(normalClient.rootAttributes.get(GUARD_ATTR), 'card');
});

test('生命周期接线：释放与卸载清理守卫，重新打开时恢复', () => {
  const releaseStart = clientSource.indexOf('const release = () => {');
  assert.ok(releaseStart > 0, '应能定位 release');
  const releaseBody = clientSource.slice(releaseStart, releaseStart + 420);
  assert.match(releaseBody, /clearWidthGuard\(\);/, '释放宿主预留前应撤销右侧宽度守卫');

  const reapplyStart = clientSource.indexOf('hudLayoutReapply = () => {');
  assert.ok(reapplyStart > 0, '应能定位 hudLayoutReapply');
  const reapplyBody = clientSource.slice(reapplyStart, reapplyStart + 420);
  assert.match(reapplyBody, /applyWidthGuard\(\);/, '重新打开时应恢复守卫');

  const cleanupStart = clientSource.indexOf('if (hudLayoutRelease === releaseAll) hudLayoutRelease = null;');
  const cleanupBody = clientSource.slice(cleanupStart, cleanupStart + 900);
  assert.match(cleanupBody, /clearWidthGuard\(\);/, 'effect 卸载时应清理守卫');
  assert.match(clientSource, /if \(root\.getAttribute\(HUD_WIDTH_GUARD_ATTR\) !== pushStyle\) return;/);
});

test('守卫 CSS：仅作用于现代宿主的主会话，分别约束卡片与边栏解析宽度', () => {
  const client = hudClient();
  const allStyles = client.styles.join('\n');
  const cardRule = allStyles.match(/html\[data-dsh-awesome-hud-width-guard="card"\][^{]*\{[^}]*\}/)?.[0] ?? '';
  const sidebarRule = allStyles.match(/html\[data-dsh-awesome-hud-width-guard="sidebar"\][^{]*\{[^}]*\}/)?.[0] ?? '';
  assert.ok(cardRule.length > 0, '应注入 card 规则');
  assert.ok(sidebarRule.length > 0, '应注入 sidebar 规则');

  for (const rule of [cardRule, sidebarRule]) {
    assert.match(rule, /\[data-conversation-content\]:not\(\[data-conversation-variant="embedded"\]\)/);
    assert.match(rule, /\[style\*="--dsh-conversation-column-width"\]/);
    assert.match(rule, /\[style\*="--dsh-conversation-viewport-width"\]/);
    assert.match(rule, /--dsh-chat-content-width-resolved:min\(/);
    assert.match(rule, /var\(--dsh-chat-user-width,clamp\(680px,calc\(var\(--dsh-conversation-column-width\) \* \.64\),880px\)\)/);
    assert.match(rule, /!important\}/);
    assert.doesNotMatch(rule, /--dsh-chat-user-width:/, '不覆盖宿主原始宽度偏好');
    assert.doesNotMatch(rule, /--dsh-chat-end-inset:/, '不直接改写宿主预留内边距');
    assert.doesNotMatch(rule, /--dsh-chat-end-reserve:/, '保留原有宿主预留申请');
  }
  assert.match(cardRule, /max\(640px,calc\(var\(--dsh-conversation-viewport-width\) - 406px\)\)/);
  assert.match(cardRule, /max\(0px,calc\(var\(--dsh-conversation-viewport-width\) - 380px\)\)/);
  assert.match(sidebarRule, /max\(640px,calc\(var\(--dsh-conversation-viewport-width\) - 398px\)\)/);
  assert.match(sidebarRule, /max\(0px,calc\(var\(--dsh-conversation-viewport-width\) - 372px\)\)/);
});

test('官方会话面板停靠探针：HUD 守卫期间压为 0，避免隐藏的官方面板自动停靠抢走面板', () => {
  const context = vm.createContext({ HUD_WIDTH_GUARD_ATTR: GUARD_ATTR });
  vm.runInContext(extractFunction('hudWidthGuardProbeCss'), context);
  const probeCss = context.hudWidthGuardProbeCss();
  assert.equal(probeCss, 'html[data-dsh-awesome-hud-width-guard] [data-session-panel-probe]{width:0!important;max-width:0!important}');
  const client = hudClient();
  assert.ok(client.styles.join('\n').includes(probeCss), '插件样式必须注入探针压制规则');
  assert.match(clientSource, /tag\.textContent \+= hudWidthGuardCss\("card"\) \+ hudWidthGuardCss\("sidebar"\) \+ hudWidthGuardProbeCss\(\);/);
  // 规则只在根属性存在时生效：HUD 让位给官方或关闭时会清掉属性，官方探针随之恢复。
  assert.match(probeCss, /^html\[data-dsh-awesome-hud-width-guard\] \[data-session-panel-probe\]/);
});

test('宽度上限数学回归：任意拖动偏好下宿主预留保持有效，两侧手柄可操作', () => {
  const context = vm.createContext({ PANEL_WIDTH: 300, HUD_PANEL_GAP: 8, HUD_WIDTH_GUARD_ATTR: GUARD_ATTR });
  vm.runInContext([
    extractFunction('hudPanelReserveWidth'),
    extractFunction('hudWidthGuardGaps'),
    extractFunction('hudWidthGuardCss'),
  ].join('\n'), context);

  assert.deepEqual(JSON.parse(JSON.stringify(context.hudWidthGuardGaps('card'))), { reserve: 348, safeGap: 380, limitGap: 406 });
  assert.deepEqual(JSON.parse(JSON.stringify(context.hudWidthGuardGaps('sidebar'))), { reserve: 340, safeGap: 372, limitGap: 398 });
  assert.equal(context.hudPanelReserveWidth('card'), 348);
  assert.equal(context.hudPanelReserveWidth('sidebar'), 340);

  for (const style of ['card', 'sidebar']) {
    const { reserve, safeGap, limitGap } = context.hudWidthGuardGaps(style);
    for (const viewport of [1040, 1100, 1280, 1600, 2200]) {
      const defaultWidth = Math.min(880, Math.max(680, viewport * 0.64));
      const hostMax = Math.max(640, viewport - 176);
      // 模拟宿主拖动 onDrag 的 resolveContentWidth：无论用户拖到哪里，原始请求最大到 hostMax。
      const rawRequests = [defaultWidth, 680, 900, 1200, 2000, hostMax];
      for (const raw of rawRequests) {
        // 与注入 CSS 的 min(...) 等价：宿主请求、手柄可用上限、预留安全上限三者取最小。
        const effective = Math.min(raw, Math.max(640, viewport - limitGap), Math.max(0, viewport - safeGap));
        const reserveMax = viewport - effective - 32;
        assert.ok(reserveMax >= reserve - 1e-6, `${style}/${viewport}/${raw}: 预留最大值 ${reserveMax} 不得小于 ${reserve}`);

        // 宿主公式：reserve-max 足够时内边距等于 2×所缺留白；自然居中沟槽已够时内边距为零。
        const inset = Math.min(Math.max(0, (reserveMax - reserve) * 1e7 + 1000), 2 * Math.max(0, reserve - (viewport - effective) / 2));
        const rightGap = (viewport - effective + inset) / 2;
        assert.ok(rightGap >= reserve - 1e-6, `${style}/${viewport}/${raw}: 右侧实际留白 ${rightGap} 不得小于 ${reserve}`);
        const leftHandleWidth = Math.min(10, (viewport - inset - effective) / 2 - 48);
        const rightHandleWidth = Math.min(10, (viewport + inset - effective) / 2 - 48);
        assert.ok(leftHandleWidth > 0, `${style}/${viewport}/${raw}: 左侧宽度手柄仍可点击`);
        assert.ok(rightHandleWidth >= 9.999, `${style}/${viewport}/${raw}: 右侧宽度手柄保持可用`);
      }

      // 拖到宿主允许的最大值（最易重叠的场景）时，有效宽度必须被守卫压回上限内。
      const dragged = Math.min(hostMax, Math.max(640, viewport - limitGap), Math.max(0, viewport - safeGap));
      const reserveMax = viewport - dragged - 32;
      assert.ok(reserveMax >= reserve - 1e-6, `${style}/${viewport}: 拖到最大仍应保留宿主预留`);
    }
  }
});
