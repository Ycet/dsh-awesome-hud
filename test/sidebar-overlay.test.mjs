// dsh-awesome-hud — v0.24.2：右侧栏展开时以浮层打开 HUD 面板
// 覆盖：浮层资格判定 / 点按钮开合且不收起侧栏 / 点外部关闭 / 侧栏关闭后按侧栏前状态恢复 /
// 浮层不改写停靠开合记忆 / 官方会话面板互斥 / 窄窗与侧栏浮层不互相连坐。
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");
// 侧栏派生可见性与窄窗判定同处一个闭包片段，整段抽取：
// 从侧栏派生可见性声明开始，到样式注入之前结束。
const coordination = source.slice(
	source.indexOf("let sidebarExpanded ="),
	source.indexOf("// —— 样式"),
);

/**
 * 搭一个可控环境：
 * - hudOpen 模拟「打开侧栏前」的停靠开合记忆（真实实现在切片外，这里给同语义实现）；
 * - sidebarRight 服务记录 toggleExpanded 调用，用来断言浮层路径不会收起侧栏；
 * - document 只提供切片需要的选择器。
 */
function setup({ hudOpen = false, width = 1600, sidebar = false } = {}) {
	const timers = new Map();
	const observers = new Set();
	const listeners = new Set();
	let timerSeq = 0;
	let phaseWidth = width;
	let sidebarExpandedService = sidebar;
	let collapseCalls = 0;

	function notify() { for (const fn of [...observers, ...listeners]) fn(); }

	const services = {
		sidebarRight: {
			isExpanded: () => sidebarExpandedService,
			toggleExpanded: () => { collapseCalls += 1; sidebarExpandedService = !sidebarExpandedService; notify(); },
		},
	};

	const context = vm.createContext({
		window: {
			innerWidth: width,
			setTimeout: (fn, ms) => { const id = ++timerSeq; timers.set(id, { fn, ms }); return id; },
			clearTimeout: (id) => { timers.delete(id); },
		},
		document: {
			body: {},
			querySelector: (selector) => {
				if (selector === "[data-conversation-scroll]") return {
					closest: () => ({ getBoundingClientRect: () => ({ width: phaseWidth, right: phaseWidth }) }),
				};
				return null;
			},
			querySelectorAll: () => [],
			addEventListener() {},
			removeEventListener() {},
		},
		MutationObserver: class {
			constructor(fn) { this.fn = fn; }
			observe() { observers.add(this.fn); }
			disconnect() { observers.delete(this.fn); }
		},
	});
	// 切片外的依赖：给与真实实现同语义的最小版本（开合记忆 + 广播 + 浮层开关）。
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
	const ctx = { get: (key) => services[key] };
	return {
		context,
		ctx,
		notify,
		get collapseCalls() { return collapseCalls; },
		get hudOpen() { return vm.runInContext("hudOpenState", context); },
		get overlayOpen() { return vm.runInContext("hudOverlayOpen", context); },
		get eligible() { return context.hudOverlayEligible(); },
		get visible() { return context.isHudVisible(); },
		setWidth(value) { phaseWidth = value; },
		/** 直接改派生侧栏状态（等价于官方侧栏服务状态变化）。 */
		setSidebar(value) { context.setSidebarExpanded(value === true); },
		/** 用户点击入口按钮。 */
		toggle() { context.toggleHud(ctx); },
		/** 点面板外：组件里调用 setHudOverlayOpen(false)。 */
		closeOverlay() { context.setHudOverlayOpen(false); },
		flush(threshold = 1000) {
			for (let guard = 0; guard < 20; guard += 1) {
				const due = [...timers.entries()].filter(([, timer]) => timer.ms <= threshold).sort(([a], [b]) => a - b);
				if (due.length === 0) return;
				for (const [id, timer] of due) { timers.delete(id); timer.fn(); }
			}
		},
	};
}

test("侧栏展开时点按钮：以浮层打开，且不收起侧栏、不写停靠记忆", () => {
	const env = setup({ hudOpen: false, width: 1600 });
	env.setSidebar(true);
	assert.equal(env.eligible, true, "侧栏展开即具备浮层资格");
	assert.equal(env.visible, false, "侧栏展开期间面板默认隐藏");

	env.toggle();
	assert.equal(env.overlayOpen, true, "点按钮打开浮层");
	assert.equal(env.visible, true, "浮层可见（不再被 sidebarExpanded 挡掉）");
	assert.equal(env.collapseCalls, 0, "浮层路径不得收起右侧栏");
	assert.equal(env.hudOpen, false, "浮层不改写该会话的停靠开合记忆");

	env.toggle();
	assert.equal(env.overlayOpen, false, "再点按钮关闭浮层");
	assert.equal(env.visible, false);
	assert.equal(env.hudOpen, false);
});

test("点面板外关闭浮层，停靠记忆保持侧栏打开前的值", () => {
	const env = setup({ hudOpen: false, width: 1600 });
	env.setSidebar(true);
	env.toggle();
	assert.equal(env.visible, true);
	env.closeOverlay();
	assert.equal(env.overlayOpen, false, "点面板外关闭浮层");
	assert.equal(env.visible, false);
	assert.equal(env.hudOpen, false, "关闭浮层同样不写停靠记忆");
});

test("侧栏关闭后：面板是否出现取决于侧栏打开前的停靠状态", () => {
	// 情形一：展开侧栏前 HUD 是收起的 → 关侧栏后仍收起。
	const closedBefore = setup({ hudOpen: false, width: 1600 });
	closedBefore.setSidebar(true);
	closedBefore.toggle();
	assert.equal(closedBefore.visible, true);
	closedBefore.setSidebar(false);
	assert.equal(closedBefore.overlayOpen, false, "浮层资格消失后浮层被清除");
	assert.equal(closedBefore.visible, false, "展开侧栏前是收起 → 关侧栏后仍收起");
	assert.equal(closedBefore.hudOpen, false, "不得改写停靠记忆");

	// 情形二：展开侧栏前 HUD 是展开的 → 关侧栏后回到停靠展示。
	const openBefore = setup({ hudOpen: true, width: 1600 });
	openBefore.setSidebar(true);
	openBefore.toggle();
	assert.equal(openBefore.visible, true);
	openBefore.setSidebar(false);
	assert.equal(openBefore.overlayOpen, false);
	assert.equal(openBefore.visible, true, "展开侧栏前是展开 → 关侧栏后自动恢复停靠");
	assert.equal(openBefore.hudOpen, true, "停靠记忆未被浮层操作改写");
});

test("侧栏保持展开时窗口变宽不回关浮层（窄窗与侧栏浮层不互相连坐）", () => {
	const env = setup({ hudOpen: false, width: 900 });
	// 先进入窄窗态（900 < 1040）。
	env.context.refreshHudNarrow();
	env.flush(260);
	assert.equal(vm.runInContext("hudNarrow", env.context), true, "前置：已进入窄窗态");
	env.toggle();
	assert.equal(env.overlayOpen, true, "窄窗手动打开浮层");
	assert.equal(env.visible, true);

	// 打开右侧栏：仍是浮层资格，浮层保持。
	env.setSidebar(true);
	assert.equal(env.overlayOpen, true, "侧栏展开不应清掉已打开的浮层");

	// 窗口变宽（800 → 1600）：窄窗态退出，但侧栏仍展开 → 浮层必须保留。
	env.setWidth(1600);
	env.context.refreshHudNarrow();
	assert.equal(vm.runInContext("hudNarrow", env.context), false);
	assert.equal(env.overlayOpen, true, "侧栏仍展开时，变宽不得关掉浮层");
	assert.equal(env.visible, true);

	// 真正离开浮层资格（关侧栏）才清浮层。
	env.setSidebar(false);
	assert.equal(env.overlayOpen, false);
	assert.equal(env.visible, false, "展开侧栏前是收起 → 关侧栏后仍收起");
});

test("右侧栏展开时，一次点击先关官方，再打开 HUD 浮层", () => {
	let toggled = 0;
	const env = setup({ hudOpen: false, width: 1600 });
	const officialToggle = { click: () => { toggled += 1; }, getBoundingClientRect: () => ({ width: 24, height: 24 }) };
	// 覆写 document 桩：官方开关存在、官方面板已渲染 → readOfficialPanelOpen 为打开态。
	env.context.document.querySelectorAll = (selector) => {
		if (selector === "[data-session-panel]") return [{ closest: () => null, getBoundingClientRect: () => ({ width: 348, height: 800, left: 1200, right: 1548, top: 0, bottom: 800 }), getAttribute: () => "docked" }];
		if (selector === "[data-session-panel-toggle]") return [officialToggle];
		return [];
	};
	env.setSidebar(true);
	env.context.setOfficialPanelOpen(true, "docked");
	// 官方「打开」有 120ms 确认窗口，等到期才真正采信。
	env.flush(120);
	assert.equal(env.context.getOfficialPanelOpen(), true);
	env.toggle();
	assert.equal(toggled, 1, "官方打开时点按钮先点官方开关关闭它");
	assert.equal(env.overlayOpen, false, "这一下不开浮层");
	assert.equal(env.visible, false, "官方打开期间 HUD 不可见");
	env.context.setOfficialPanelOpen(false);
	env.flush();
	assert.equal(env.visible, true);
	assert.equal(env.overlayOpen, true);
	assert.equal(env.hudOpen, false);
	assert.equal(toggled, 1, "完成切换后不能再次翻转官方开关");
});

test("新建会话页（无标签条）不受影响：浮动入口与浮层逻辑保持" , () => {
	// 无侧栏、宽窗：仍是停靠路径（点击写开合记忆），不产生浮层。
	const env = setup({ hudOpen: false, width: 1600 });
	env.toggle();
	assert.equal(env.overlayOpen, false, "宽窗无侧栏时不开浮层");
	assert.equal(env.hudOpen, true, "走停靠路径：写展开记忆");
	assert.equal(env.visible, true);
	env.toggle();
	assert.equal(env.hudOpen, false, "再点一次收起");
});

test("源码接线：浮层判定、防连坐清理与点外关闭回调", () => {
	assert.match(source, /function hudOverlayEligible\(\) \{\s*return hudNarrow \|\| sidebarExpanded;/, "浮层资格 = 窄窗或侧栏展开");
	assert.match(source, /if \(wasEligible && !hudOverlayEligible\(\) && hudOverlayOpen\) \{/, "侧栏收起时清浮层");
	assert.match(source, /if \(!hudOverlayEligible\(\)\) hudOverlayOpen = false;/, "窄窗切换只在失去资格时清浮层");
	assert.match(source, /overlayMode: overlay,/, "面板浮层模式跟随 hudOverlayOpen");
	assert.match(source, /attributeFilter: \["data-session-panel", "data-session-panel-motion", "hidden", "aria-selected"\]/, "标签页切换由 aria-selected 驱动");
});

test("官方浮层已因点外关闭时不再补点开关，退场后直接显示 HUD", () => {
	const env = setup();
	env.setSidebar(true);
	const panel = {
		closest: () => null,
		getAttribute: key => key === "data-session-panel-motion" ? "exit" : "overlay",
		getBoundingClientRect: () => ({ width: 300, height: 500, top: 5, bottom: 505, left: 500, right: 800 }),
	};
	env.context.document.querySelectorAll = selector => selector === "[data-session-panel]" ? [panel] : [{
		getBoundingClientRect: () => ({ width: 24, height: 24 }), click: () => assert.fail("不能重新打开官方面板"),
	}];
	env.context.setOfficialPanelOpen(true, "overlay", true);
	env.toggle();
	env.context.setOfficialPanelOpen(false);
	env.flush();
	assert.equal(env.overlayOpen, true);
	assert.equal(env.hudOpen, false);
});

test("边栏样式退场期间保留浮层锚点，再次停靠时才释放", () => {
	const start = source.indexOf("const sync = () => {", source.indexOf("const [overlay, setOverlay]"));
	assert.ok(start > 0);
	const sync = source.slice(start, source.indexOf("const stopHud", start));
	const ctx = vm.createContext({
		refreshHudNarrow() {}, hudOverlayOpen: true, isHudVisible: () => ctx.show,
		setOverlay: value => { ctx.overlay = value; }, setVisible: value => { ctx.visible = value; },
		show: true,
	});
	vm.runInContext(sync + ";this.run = sync;", ctx);
	ctx.run();
	assert.equal(ctx.overlay, true);
	ctx.hudOverlayOpen = ctx.show = false;
	ctx.run();
	assert.equal(ctx.visible, false);
	assert.equal(ctx.overlay, true);
	ctx.show = true;
	ctx.run();
	assert.equal(ctx.overlay, false);
});
