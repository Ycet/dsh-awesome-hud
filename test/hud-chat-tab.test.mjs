// dsh-awesome-hud — v0.24.2：HUD 面板只在会话页的「对话」标签页展示
// 覆盖：标签页判定（含旧宿主降级）/ 非对话页隐藏 / 入口禁用 / 切回恢复且不改写记忆。
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");
const coordination = source.slice(
	source.indexOf("let sidebarExpanded ="),
	source.indexOf("// —— 样式"),
);

/** 造一个标签条桩：[{ label, selected }] → 官方渲染标记的形状。 */
function strip(tabs, { hidden = false, width = 320, height = 32 } = {}) {
	return {
		closest: (selector) => (hidden && selector === "[hidden]" ? { hidden: true } : null),
		getBoundingClientRect: () => ({ width, height, left: 0, right: width, top: 0, bottom: height }),
		querySelectorAll: (selector) => (selector === '[role="tab"]' ? tabs.map((tab) => ({
			label: tab.label,
			getAttribute: (name) => (name === "aria-selected" ? (tab.selected === true ? "true" : "false") : null),
		})) : []),
	};
}

/** 搭环境：document 只回答标签条查询，其余按切片外依赖注入。 */
function setup({ hudOpen = true, strips = [], width = 1600, sidebar = false } = {}) {
	const timers = new Map();
	let timerSeq = 0;
	const observers = new Set();

	const context = vm.createContext({
		window: {
			innerWidth: width,
			setTimeout: (fn, ms) => { const id = ++timerSeq; timers.set(id, { fn, ms }); return id; },
			clearTimeout: (id) => { timers.delete(id); },
		},
		document: {
			body: {},
			querySelector: (selector) => {
				if (selector === "[data-phase]") return { getBoundingClientRect: () => ({ width, right: width }) };
				return null;
			},
			querySelectorAll: (selector) => {
				if (selector === "[data-conversation-tabs]") return strips;
				return [];
			},
			addEventListener() {},
			removeEventListener() {},
		},
		MutationObserver: class {
			constructor(fn) { this.fn = fn; }
			observe() { observers.add(this.fn); }
			disconnect() { observers.delete(this.fn); }
		},
	});
	const prelude = `
		let hudOpenState = ${hudOpen === true};
		const hudListeners = new Set();
		function subscribeHud(listener) { hudListeners.add(listener); return () => hudListeners.delete(listener); }
		function publishHud() { for (const listener of [...hudListeners]) listener(); }
		function getHudOpen() { return hudOpenState; }
		function setHudOpen(open) { if (hudOpenState === open) return; hudOpenState = open; publishHud(); }
		function getHudOverlayOpen() { return hudOverlayOpen; }
		function setHudOverlayOpen(open) { const next = open === true; if (hudOverlayOpen === next) return; hudOverlayOpen = next; publishHud(); }
		function getPanelSide() { return "right"; }
		function readLeftDrawerOpen() { return false; }
		function setLeftDrawerOpen() {}
		function getLeftDrawerOpen() { return false; }
	`;
	vm.runInContext(`${prelude}\n${coordination}`, context);
	const ctx = { get: () => undefined };
	return {
		context,
		ctx,
		get chatTab() { return context.getChatTabActive(); },
		get visible() { return context.isHudVisible(); },
		get hudOpen() { return vm.runInContext("hudOpenState", context); },
		read() { return context.readChatTabActive(); },
		sync() { context.setChatTabActive(context.readChatTabActive()); },
		toggle() { context.toggleHud(ctx); },
		// 等价于打开侧栏：让浮层资格成立，验证窄窗/侧栏路径也受标签页限制。
		setSidebar(value) { context.setSidebarExpanded(value === true); },
		flush(threshold = 1000) {
			for (let guard = 0; guard < 20; guard += 1) {
				const due = [...timers.entries()].filter(([, timer]) => timer.ms <= threshold).sort(([a], [b]) => a - b);
				if (due.length === 0) return;
				for (const [id, timer] of due) { timers.delete(id); timer.fn(); }
			}
		},
	};
}

test("没有标签条（单视图 / 新建会话页 / 旧宿主）一律按对话处理", () => {
	const env = setup({ hudOpen: true, strips: [] });
	assert.equal(env.read(), true, "读不到标签条时降级为对话，HUD 保持可用");
	env.sync();
	assert.equal(env.visible, true);
});

test("标签条首个标签选中 = 停在对话标签页", () => {
	const env = setup({ strips: [strip([{ label: "对话", selected: true }, { label: "轨迹", selected: false }])] });
	assert.equal(env.read(), true);
});

test("第二个及之后的标签选中 = 非对话标签页", () => {
	for (const index of [1, 2, 3]) {
		const tabs = [{ label: "对话", selected: false }, { label: "轨迹", selected: false }, { label: "上下文", selected: false }, { label: "编队", selected: false }];
		tabs[index].selected = true;
		const env = setup({ strips: [strip(tabs)] });
		assert.equal(env.read(), false, `第 ${index + 1} 个标签选中应判为非对话`);
	}
});

test("隐藏的标签条被跳过：取当前可见页的选中项", () => {
	const env = setup({
		strips: [
			strip([{ label: "对话", selected: false }, { label: "轨迹", selected: true }], { hidden: true }),
			strip([{ label: "对话", selected: true }, { label: "轨迹", selected: false }]),
		],
	});
	assert.equal(env.read(), true, "只认可见标签条，不能读成被隐藏会话的轨迹页");
});

test("零尺寸标签条同样跳过（收起动画期间的残留节点）", () => {
	const env = setup({
		strips: [
			strip([{ label: "对话", selected: false }, { label: "轨迹", selected: true }], { width: 0, height: 0 }),
			strip([{ label: "对话", selected: true }, { label: "轨迹", selected: false }]),
		],
	});
	assert.equal(env.read(), true);
});

test("标签条存在但没有选中标记时按对话处理", () => {
	const env = setup({ strips: [strip([{ label: "对话", selected: false }, { label: "轨迹", selected: false }])] });
	assert.equal(env.read(), true, "不误把面板整体隐藏");
});

test("非对话标签页：面板隐藏、按钮禁用、点击无响应", () => {
	const env = setup({ hudOpen: true, strips: [strip([{ label: "对话", selected: false }, { label: "轨迹", selected: true }])] });
	env.sync();
	assert.equal(env.chatTab, false);
	assert.equal(env.visible, false, "即便该会话的开合记忆是展开，也必须隐藏");

	env.toggle();
	assert.equal(env.hudOpen, true, "点击不得改写开合记忆");
	assert.equal(env.visible, false, "点击不得打开面板");
});

test("非对话标签页同样限制浮层（侧栏展开路径）", () => {
	const env = setup({ hudOpen: false, strips: [strip([{ label: "对话", selected: false }, { label: "轨迹", selected: true }])] });
	env.setSidebar(true);
	env.sync();
	env.toggle();
	assert.equal(vm.runInContext("hudOverlayOpen", env.context), false, "非对话页连浮层都不打开");
	assert.equal(env.visible, false);
});

test("切到其他标签页再切回：隐藏与恢复自动完成，且不改写开合记忆", () => {
	const env = setup({ hudOpen: true });
	let tabs = [strip([{ label: "对话", selected: true }, { label: "轨迹", selected: false }])];
	let strips = tabs;
	env.context.document.querySelectorAll = (selector) => (selector === "[data-conversation-tabs]" ? strips : []);

	env.sync();
	assert.equal(env.chatTab, true);
	assert.equal(env.visible, true, "前置：对话页按记忆展开");

	// 切到轨迹页。
	strips = [strip([{ label: "对话", selected: false }, { label: "轨迹", selected: true }])];
	env.sync();
	assert.equal(env.chatTab, false);
	assert.equal(env.visible, false, "切走即隐藏");

	// 切回对话页。
	strips = tabs;
	env.sync();
	assert.equal(env.chatTab, true);
	assert.equal(env.visible, true, "切回按原状态恢复");
	assert.equal(env.hudOpen, true, "开合记忆全程未被改写");
});

test("源码接线：按钮禁用、悬停说明与样式", () => {
	assert.match(source, /if \(!chatTabActive\) return false;/, "派生可见性先受标签页限制");
	assert.match(source, /if \(!chatTabActive\) return;/, "入口点击在非对话页直接返回");
	assert.match(source, /disabled: !chatTab,/, "头部按钮与浮动入口都按标签页禁用");
	assert.match(source, /hudChatOnly: "仅「对话」标签页可用",/, "禁用原因文案（中文）");
	assert.match(source, /hudChatOnly: "Available only on the Chat tab",/, "禁用原因文案（英文）");
	assert.match(source, /className: "hud-btn-wrap",/, "禁用态用包裹层承载悬停说明");
	assert.match(source, /\.hud-btn:disabled\{cursor:not-allowed;opacity:\.45\}/, "禁用样式");
	assert.match(source, /if \(typeof strip\.closest === "function" && strip\.closest\("\[hidden\]"\) !== null\) continue;/, "隐藏标签条跳过");
});
