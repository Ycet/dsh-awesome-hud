import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { extractFunction, hudClient, moduleOf, nodes, settled } from './helpers/client-harness.mjs';

async function activityFixture(language) {
  const client = hudClient({
    language, current: 'sess',
    state: { current: 'sess', byId: { sess: { cwd: '/work/session', updatedAt: 2 } } },
    workspaces: [{ path: '/work/session', title: 'session', updatedAt: 2, sessionIds: ['sess'] }],
    respond: () => ({ ok: true, stats: { toolTally: { read: 94 }, commandRuns: 69, skillNames: ['a', 'b', 'c'] } }),
    globals: { setInterval: () => 1, clearInterval() {} },
  });
  const render = client.mount(moduleOf(client.panel(), 'ContextModule'));
  render();
  for (const effect of client.effects.splice(0)) if (String(effect).includes('context/breakdown')) effect();
  await settled();
  const rows = nodes(render()).filter(node => node.props.className === 'hud-context-activity-row');
  assert.equal(rows.length, 1);
  return { row: rows[0], styles: client.styles.join('\n') };
}

test('英文活动统计四项单行排列，使用 subagents 并保留独立悬停入口', async () => {
  const { row } = await activityFixture('en');
  assert.equal(row.props['data-layout'], 'en');
  const items = nodes(row).filter(node => node.props.role === 'listitem');
  assert.deepEqual(items.map(item => item.children[0].children[0] + ' ' + item.children[2].children[0]),
    ['94 tools', '69 commands', '3 skills', '0 subagents']);
  assert.ok(items.every(item => item.props.onMouseEnter && item.props.onMouseLeave));
  assert.equal((await activityFixture('zh')).row.props['data-layout'], 'zh');
});

// 使用真实模块的节点和样式，浏览器负责排版、字形测量与 ResizeObserver 通知。
const runtime = process.env.HUD_TEST_PLAYWRIGHT_ROOT;
test('英文活动行随可用宽度统一缩放，字号不小于 10px，变宽后恢复', {
  skip: !runtime, timeout: 30000,
}, async t => {
  const { chromium } = createRequire(import.meta.url)(runtime);
  const { row, styles } = await activityFixture('en');
  const browser = await chromium.launch({ headless: true, executablePath: process.env.HUD_TEST_BROWSER_EXECUTABLE });
  try {
    const page = await browser.newPage();
    await page.setContent('<div class="hud-context-activity" style="font-family:system-ui;box-sizing:border-box;width:300px"></div>');
    await page.addStyleTag({ content: styles });
    await page.addScriptTag({ content: extractFunction('watchContextActivityWidth') });
    await page.evaluate(tree => {
      function build(node) {
        if (typeof node === 'string') return document.createTextNode(node);
        const element = document.createElement(node.type);
        element.className = node.props.className ?? '';
        if (node.props['data-layout']) element.dataset.layout = node.props['data-layout'];
        element.append(...node.children.flat(Infinity).map(build));
        return element;
      }
      const line = build(tree);
      document.querySelector('.hud-context-activity').append(line);
      window.stopFit = watchContextActivityWidth(line);
    }, JSON.parse(JSON.stringify(row)));
    const measure = width => page.evaluate(async width => {
      const line = document.querySelector('.hud-context-activity-row');
      line.parentElement.style.width = width + 'px';
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const parts = Array.from(line.querySelectorAll('b,span'));
      return {
        size: parseFloat(getComputedStyle(line).fontSize),
        sizes: new Set(parts.map(part => getComputedStyle(part).fontSize)).size,
        lines: new Set(parts.filter(part => part.tagName === "B").map(part => Math.round(part.getBoundingClientRect().bottom))).size,
        width: line.clientWidth, scroll: line.scrollWidth,
        natural: line.lastElementChild.getBoundingClientRect().right - line.firstElementChild.getBoundingClientRect().left,
      };
    }, width);
    const normal = await measure(300);
    assert.equal(normal.width, normal.scroll);
    assert.equal(normal.sizes, 1);
    const wide = await measure(440);
    assert.equal(wide.size, 11);
    const tight = await measure(Math.floor(wide.natural * 0.95) + 18);
    assert.ok(tight.size < 11 && tight.size >= 10, JSON.stringify(tight));
    assert.equal(tight.width, tight.scroll);
    assert.equal(tight.sizes, 1);
    const narrow = await measure(165);
    assert.equal(narrow.size, 10);
    assert.ok(narrow.scroll > narrow.width);
    assert.equal(narrow.lines, 1);
    assert.equal(normal.lines, 1);
    await page.evaluate(() => {
      const counts = document.querySelectorAll('.hud-context-activity-value');
      counts[0].textContent = '1,234';
      counts[1].textContent = '1,056';
    });
    const long = await measure(300);
    assert.equal(long.lines, 1);
    assert.equal(long.sizes, 1);
    assert.equal(long.width, long.scroll);
    t.diagnostic(JSON.stringify({ normal, tight, long, narrow }));
    assert.equal((await measure(440)).size, 11);
    await page.evaluate(() => window.stopFit());
  } finally {
    await browser.close();
  }
});
