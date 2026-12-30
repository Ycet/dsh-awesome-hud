// 在隔离浏览器中测量真实会话组件的布局。使用发布包内图标，无需启动 DSH。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { hudClient, moduleOf, extractFunction, extractConst } from './helpers/client-harness.mjs';

const runtime = process.env.HUD_TEST_PLAYWRIGHT_ROOT;
test('会话四行等间距，提供商、模型、等级与团队图标同排，后三项同色', {
  skip: !runtime, timeout: 30000,
}, async () => {
  const client = hudClient({
    state: { current: 's', byId: { s: { cwd: '/workspace', updatedAt: 3 } } }, current: 's',
    workspaces: [{ path: '/workspace', title: 'workspace', sessionIds: ['s'] }],
  });
  const session = moduleOf(client.panel(), 'SessionModule');
  const tree = session.type({
    ...session.props, workspaceTitle: '销冠助手原型制作',
    folders: ['/workspace/05_销冠助手原型制作--260917', '/workspace/new'],
    sessionTitle: '销冠助手 demo 优化', statusText: 'Idle', statusKind: 'idle',
    agentTeamEnabled: true, providerLabel: 'minimax-cn', modelInfo: { model: 'DeepSeek-Flash', effort: 'High', level: 'mid' },
  });
  const { icons, adapt } = vm.runInNewContext(extractConst('INLINE_ICONS') + '\n' + extractFunction('adaptIcon')
    + '\n({icons: INLINE_ICONS, adapt: adaptIcon})');
  // 展开本地组件。图标按客户端的适配逻辑载入，跳过异步资源请求。
  function render(node) {
    if (node == null) return '';
    if (typeof node !== 'object') return String(node);
    if (node.type.name === 'Icon') {
      const { name } = node.props;
      const svg = icons[name] ?? readFileSync(new URL('../assets/icons/' + name + '.svg', import.meta.url), 'utf8');
      const span = node.type(node.props);
      span.children = [adapt(svg, false)];
      return render(span);
    }
    if (typeof node.type === 'function') return render(node.type(node.props));
    const body = node.children.flat(Infinity).map(render).join('');
    if (node.type === 'fragment') return body;
    const attrs = Object.entries(node.props).filter(([key]) => key !== 'children' && !key.startsWith('on'))
      .map(([key, value]) => {
        if (key === 'style') value = Object.entries(value).map(([k,v]) => k + ':' + (typeof v === 'number' ? v + 'px' : v)).join(';');
        return typeof value === 'string' ? (key === 'className' ? 'class' : key) + '="' + value + '"' : '';
      }).join(' ');
    return '<' + node.type + ' ' + attrs + '>' + body + '</' + node.type + '>';
  }
  const { chromium } = createRequire(import.meta.url)(runtime);
  const browser = await chromium.launch({ headless: true, executablePath: process.env.HUD_TEST_BROWSER_EXECUTABLE });
  try {
    const page = await browser.newPage({ viewport: { width: 340, height: 180 }, deviceScaleFactor: 2 });
    await page.setContent('<div class="hud-panel">' + render(tree) + '</div>');
    await page.addStyleTag({ content: client.styles.join('\n') });
    await page.addStyleTag({ content: `
      body{font-family:system-ui;--dsw-alias-label-primary:#101216;--dsw-alias-label-secondary:#65696f;--dsw-alias-label-tertiary:#838891;
      --dsw-alias-state-business-primary:#4174f8;--dsw-alias-brand-primary:#101216;--hud-lane-5:#814af5;
      --dsw-alias-border-l2:#ddd;--hud-surface-bg:white}
      button{font-family:inherit}.hud-panel{top:16px;left:16px}
    ` });
    if (process.env.HUD_SESSION_SCREENSHOT) await page.locator('.hud-panel').screenshot({ path: process.env.HUD_SESSION_SCREENSHOT });
    const actual = await page.evaluate(() => {
      const rect = name => document.querySelector('.hud-' + name).getBoundingClientRect();
      const rows = ['workspace-name', 'folder-name', 'session-name', 'model-provider'].map(rect);
      const centers = rows.map(r => r.top + r.height / 2);
      const row = document.querySelector('.hud-model-row');
      const effort = document.querySelector('.hud-model-effort');
      const team = document.querySelector('.hud-model-team-icon svg path');
      const colors = ['low', 'mid', 'high'].map(level => {
        row.dataset.level = level;
        return [getComputedStyle(team).stroke, getComputedStyle(effort).color, getComputedStyle(row.querySelector('.hud-model-text')).color];
      });
      const model = rect('model-text');
      const provider = rect('model-provider');
      const label = document.querySelector('.hud-model-text');
      const fits = label.scrollWidth <= label.clientWidth;
      label.textContent = 'Long model name '.repeat(10);
      document.querySelector('.hud-model-provider').textContent = 'Long provider '.repeat(6);
      document.querySelector('.hud-session-name').textContent = '超长会话名'.repeat(30);
      return { left: rows.slice(0, 3).map(r => r.left), centers, colors, fits,
        providerAligned: provider.left === rect('session-icon').left,
        endsWithTeam: row.lastElementChild.className === 'hud-model-team-icon',
        sameRow: model.top + model.height / 2 === provider.top + provider.height / 2,
        iconWidth: rect('session-icon').width, teamWidth: rect('model-team-icon').width,
        fitsLong: rect('model-team-icon').right <= rect('model-row').right + 0.5
          && rect('model-text').width > 0 && rect('session-name').right < rect('status-slot').left };
    });
    assert.equal(new Set(actual.left).size, 1, JSON.stringify(actual));
    for (const [i, y] of actual.centers.entries()) assert.ok(Math.abs(y - actual.centers[0] - 30 * i) <= 1, JSON.stringify(actual));
    assert.equal(actual.iconWidth, 16);
    assert.equal(actual.teamWidth, 16);
    assert.ok(actual.sameRow && actual.providerAligned && actual.endsWithTeam && actual.fits && actual.fitsLong, JSON.stringify(actual));
    for (const [stroke, text, model] of actual.colors) {
      assert.equal(stroke, text);
      assert.equal(model, text);
    }
    assert.equal(new Set(actual.colors.map(pair => pair[0])).size, 3);
  } finally {
    await browser.close();
  }
});
