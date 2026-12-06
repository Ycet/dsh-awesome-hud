// dsh-awesome-hud — v0.22.1：会话标题点击改名、右键菜单实测夹取、
// Git 二次确认顺序、分支删除图标配色、上下文明细常驻开关的回归。
import assert from 'node:assert/strict';
import test from 'node:test';
import { CONTEXT_SETTING_KEYS, contextSettingsOf, defaultContextSettings, normalizeContextSettings, sanitizeContextPatch } from '../lib/settings.js';
import { hudClient, nodes, moduleOf, clientSource } from './helpers/client-harness.mjs';

const source = clientSource;

function functionBody(name, nextName) {
	const start = source.indexOf(`function ${name}(`);
	assert.ok(start > 0, `缺少 function ${name}`);
	const end = nextName === undefined ? source.length : source.indexOf(nextName, start);
	const body = source.slice(start, end === -1 ? source.length : end);
	// 组件体内还有内部函数，取到下一个顶层声明即可；此处只做关键片段断言。
	return body;
}

test('工作区/会话标题：左键进入重命名，右键保持菜单', () => {
	for (const [name, nextName, varName] of [
		['WorkspaceTitle', 'function SessionTitleRow(', 'workspace'],
		['SessionTitleRow', 'function SessionTooltip', 'session'],
	]) {
		const body = functionBody(name, nextName);
		assert.match(body, /const onNameClick = \(event\) => \{/, `${name} 需要有 onNameClick`);
		assert.match(body, /if \(props\.canRename === true\) \{/, `${name} 左键按可重命名能力分支`);
		assert.match(body, /startEdit\(\);/, `${name} 左键进入编辑态`);
		assert.match(body, /openMenu\(event\);/, `${name} 不可重命名时回退菜单`);
		assert.match(body, /onClick: onNameClick,/, `${name} 按钮左键接 onNameClick`);
		assert.match(body, /onContextMenu: openMenu,/, `${name} 按钮右键仍是菜单`);
	}
});

test('HudMenu：渲染后按实测尺寸再夹取，长菜单不被视口截断', () => {
	const start = source.indexOf('function HudMenu(props)');
	assert.ok(start > 0);
	const body = source.slice(start, source.indexOf('function ', start + 10));
	assert.match(body, /const menuRef = react\.useRef\(null\);/, '需要 DOM 引用');
	assert.match(body, /getBoundingClientRect\(\)/, '需要实测菜单尺寸');
	assert.match(body, /const effective = measured !== null && measured\.key === placementKey \? measured : position;/);
	assert.match(body, /ref: menuRef/);
	assert.match(body, /left: effective\.left, top: effective\.top/, '最终位置使用实测结果');
	assert.match(source, /\.hud-git-menu\{[^}]*max-height:calc\(100vh - 16px\)/, '兜底滚动仍然保留');
});

test('Git 二次确认：取消在左、确认在右', () => {
	const start = source.indexOf('const renderMenuConfirmation =');
	assert.ok(start > 0, '缺少 renderMenuConfirmation');
	const end = source.indexOf('function GitGraph', start);
	const body = source.slice(start, end === -1 ? start + 4000 : end);
	const cancel = body.indexOf('"hud-git-menu-cancel"');
	const confirm = body.indexOf('"hud-git-menu-confirm"');
	assert.ok(cancel > 0 && confirm > 0, '两个按钮都要渲染');
	assert.ok(cancel < confirm, '取消必须在确认左侧');
});

test('分支菜单删除按钮：trash 图标使用错误色（红色）', () => {
	assert.match(source, /name: "trash-outline", size: 12, color: "var\(--dsw-alias-state-error-primary\)"/);
	assert.match(source, /\.hud-branch-delete:hover\{[^}]*color:var\(--dsw-alias-state-error-primary\)/);
});

test('上下文明细开关：默认关闭、坏值回退，开启后进度条下方常驻七类明细', () => {
	// 主机与客户端共用同一份默认值。
	assert.equal(defaultContextSettings().showBreakdown, false);
	assert.equal(contextSettingsOf({ context: { showBreakdown: true } }).showBreakdown, true);
	assert.equal(normalizeContextSettings({ showBreakdown: "yes" }).showBreakdown, false);
	// 客户端把第三行之后的新开关接进草稿与保存链路。
	assert.match(source, /t\("settingsContextBreakdown"\)/);
	assert.match(source, /t\("settingsContextBreakdownHint"\)/);
	// 保存时整体提交通道上下文草稿，host 白名单负责过滤。
	assert.match(source, /context: \{ \.\.\.contextDraft \}/);
	assert.ok(CONTEXT_SETTING_KEYS.includes("showBreakdown"), "host 白名单包含 showBreakdown");
	assert.deepEqual(sanitizeContextPatch({ showBreakdown: true }), { patch: { showBreakdown: true }, changed: false });
	assert.deepEqual(sanitizeContextPatch({ pinned: true }), null, "旧的 pinned 字段仍被忽略");

	const projectionValues = {
		contextPressure: { projectedTokens: 200000, contextWindow: 1000000 },
		contextBreakdown: { systemTokens: 1000, toolsTokens: 500, messageTokens: 500 },
		sessionStats: null,
		tokenUsage: null,
	};
	const client = hudClient({
		state: { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2, projectionValues } } },
		current: "sess",
		workspaces: [{ path: "/work/session", title: "session", updatedAt: 2, sessionIds: ["sess"] }],
	});
	const context = moduleOf(client.panel(), "ContextModule");
	const baseProps = { ...context.props };
	const off = nodes(context.type({ ...baseProps, settings: { ...baseProps.settings, showBreakdown: false } }));
	assert.equal(off.some(node => node.props?.className === "hud-context-breakdown"), false, '默认不常驻明细');
	const on = nodes(context.type({ ...baseProps, settings: { ...baseProps.settings, showBreakdown: true } }));
	const box = on.find(node => node.props?.className === "hud-context-breakdown");
	assert.ok(box, '开启后渲染明细容器');
	const rows = on.filter(node => node.props?.className === "hud-context-breakdown-row");
	assert.equal(rows.length, 3, '宿主明细缺失时退回三段视图');
	for (const row of rows) {
		const children = nodes(row);
		assert.ok(children.some(node => node.props?.className === "hud-context-breakdown-label"), '每行带标签');
		assert.ok(children.some(node => node.props?.className === "hud-context-breakdown-tokens"), '每行带令牌数');
		assert.ok(children.some(node => node.props?.className === "hud-context-breakdown-percent"), '每行带占比');
	}
	assert.match(source, /\.hud-context-breakdown\{display:flex;flex-direction:column;gap:3px/);
});
