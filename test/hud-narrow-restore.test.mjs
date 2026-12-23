import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");
// v0.24.5：窄窗判定与侧栏监视同处一个闭包片段，这里整段抽取：
// 从侧栏派生可见性声明开始，到样式注入之前结束。
const coordination = source.slice(
	source.indexOf("let sidebarExpanded ="),
	source.indexOf("// —— 样式"),
);

/** 可控的计时器：手动 flush，复现「侧栏动画中途读数 → 复查」的时序。 */
function setup({ width = 1200, hudOpen = true, otherPhaseWidth = 0 } = {}) {
	const timers = new Map();
	const observers = new Set();
	const listeners = new Set();
	let timerSeq = 0;
	let phaseWidth = width;
	let official = false;
	let publishes = 0;
	const services = {
		sidebarRight: {
			isExpanded: () => official,
			toggleExpanded: () => { official = !official; notify(); },
		},
	};
	function notify() { for (const fn of [...observers, ...listeners]) fn(); }
	const context = vm.createContext({
		// 切片外依赖：HUD 开合记忆、面板侧位、广播（本文件只关心窄窗判定）。
		getHudOpen: () => hudOpen,
		// 官方让位会写收起记忆，这里要真实记录，才能断言「窄窗变化不会改写记忆」。
		setHudOpen: (value) => { hudOpen = value === true; },
		getPanelSide: () => "right",
		getLeftDrawerOpen: () => false,
		readLeftDrawerOpen: () => false,
		setLeftDrawerOpen: () => {},
		publishHud: () => { publishes += 1; },
		// 浮层开关在切片外定义（真实实现改写切片内的 hudOverlayOpen）：注入同签名实现，
		// 让 yieldHudToOfficial 能跑通；断言只关心开合记忆与派生可见性。
		getHudOverlayOpen: () => false,
		setHudOverlayOpen: () => {},
		window: {
			innerWidth: width,
			setTimeout: (fn, ms) => { const id = ++timerSeq; timers.set(id, { fn, ms }); return id; },
			clearTimeout: (id) => { timers.delete(id); },
		},
		document: {
			body: {},
			querySelector: (selector) => {
				if (selector === "[data-conversation-scroll]") {
					return { closest: () => ({ getBoundingClientRect: () => ({ width: phaseWidth }) }) };
				}
				if (selector === "[data-phase]") return { getBoundingClientRect: () => ({ width: otherPhaseWidth }) };
				// 左侧抽屉未展开、侧栏头部没有 collapse 按钮：都返回空。
				return null;
			},
			querySelectorAll: () => [],
		},
		MutationObserver: class {
			constructor(fn) { this.fn = fn; }
			observe() { observers.add(this.fn); }
			disconnect() { observers.delete(this.fn); }
		},
	});
	vm.runInContext(coordination, context);
	const ctx = { get: key => services[key] };
	return {
		context,
		ctx,
		notify,
		get publishes() { return publishes; },
		get hudOpen() { return hudOpen; },
		get hudOpenState() { return vm.runInContext("officialPanelOpen", context); },
		get narrow() { return vm.runInContext("hudNarrow", context); },
		get pending() { return vm.runInContext("hudNarrowTimer !== null", context); },
		get visible() { return context.isHudVisible(); },
		setWidth(value) { phaseWidth = value; },
		/** 只改侧栏服务状态（等价于用户点了右侧栏开关）。 */
		sidebar(value) { official = value; notify(); },
		/** 依次取出所有到期计时器（含回调里新注册的）。 */
		flush(threshold = 1000) {
			for (let guard = 0; guard < 20; guard += 1) {
				const due = [...timers.entries()]
					.filter(([, timer]) => timer.ms <= threshold)
					.sort(([a], [b]) => a - b);
				if (due.length === 0) return;
				for (const [id, timer] of due) {
					timers.delete(id);
					timer.fn();
				}
			}
		},
		get timerCount() { return timers.size; },
	};
}

test("侧栏动画中途的瞬时窄宽度不采信：复查到宽屏后仍按宽屏展示", () => {
	const env = setup();
	assert.equal(env.narrow, false);
	// 侧栏展开动画第一帧：会话区被压到 600（< 1040），此时不应立即进入窄窗态。
	env.setWidth(600);
	env.context.refreshHudNarrow();
	assert.equal(env.narrow, false, "首次读到窄宽度只登记待确认");
	assert.equal(env.pending, true, "确认窗口已起跑");
	// 260ms 后动画结束，会话区回到 1200：待确认被撤销，不进入窄窗态。
	env.setWidth(1200);
	env.flush(260);
	assert.equal(env.narrow, false, "动画中间值不得让 HUD 卡在窄窗态");
	assert.equal(env.pending, false);
	assert.equal(env.visible, true);
});

test("时间线进度条等高频 DOM 更新不会提前确认窄窗并隐藏整个 HUD", () => {
	const env = setup();
	const watcher = env.context.attachSidebarWatcher(env.ctx);
	try {
		env.setWidth(1020);
		env.notify();
		assert.equal(env.pending, true);

		// 进度条及会话正文可以在确认窗口内连续变动，这些通知都早于计时器到期。
		for (let index = 0; index < 8; index += 1) {
			env.notify();
			assert.equal(env.visible, true, "不能触发整块 HUD 退场");
		}

		env.setWidth(1200);
		env.notify();
		env.flush();
		assert.equal(env.narrow, false);
		assert.equal(env.visible, true);
	} finally {
		watcher.dispose();
	}
});

test("窄窗检测只测量会话框，忽略其他带 data-phase 的窄元素", () => {
	const env = setup({ width: 1200, otherPhaseWidth: 720 });
	env.context.refreshHudNarrow();
	env.flush(260);
	assert.equal(env.visible, true);
});

test("持续窄窗口才真正进入窄窗态，恢复方向立即生效", () => {
	const env = setup();
	env.setWidth(600);
	env.context.refreshHudNarrow();
	assert.equal(env.narrow, false);
	// 确认窗口到期时仍然窄：采信。
	env.flush(260);
	assert.equal(env.narrow, true);
	assert.equal(env.visible, false, "窄窗口默认隐藏 HUD");
	// 变宽：同一帧立即恢复，不必等确认窗口。
	env.setWidth(1200);
	env.context.refreshHudNarrow();
	assert.equal(env.narrow, false, "窄→宽立即生效");
	assert.equal(env.visible, true);
});

test("侧栏关闭后的复查把卡住的窄窗态纠正回来（不依赖 ResizeObserver）", () => {
	const env = setup();
	// 先制造「HUD 卡在窄窗态」：模拟旧版本直接采信瞬时值的结果。
	env.setWidth(600);
	env.context.refreshHudNarrow();
	env.flush(260);
	assert.equal(env.narrow, true, "前置：已进入窄窗态");
	assert.equal(env.visible, false);

	const watcher = env.context.attachSidebarWatcher(env.ctx);
	// 侧栏开合动画结束：会话区恢复 1200，只有侧栏状态广播（没有任何 ResizeObserver 回调）。
	env.setWidth(1200);
	env.sidebar(true);
	env.sidebar(false);
	env.flush(350);
	assert.equal(env.narrow, false, "侧栏关闭后的 350ms 复查必须重算窄窗判定");
	assert.equal(env.visible, true, "HUD 自动恢复展示");
	watcher.dispose();
	env.flush(1000);
});

test("宽屏下侧栏开合并不会把 HUD 推进窄窗态", () => {
	const env = setup();
	const watcher = env.context.attachSidebarWatcher(env.ctx);
	env.setWidth(1011);
	env.sidebar(true);
	env.flush(350);
	assert.equal(env.visible, false, "侧栏展开期间派生隐藏");
	// 关闭侧栏：会话区回到 1072（> 1040）。
	env.setWidth(1072);
	env.sidebar(false);
	env.flush(350);
	assert.equal(env.narrow, false);
	assert.equal(env.visible, true, "侧栏收起后 HUD 自动恢复");
	watcher.dispose();
	env.flush(1000);
});

test("官方会话面板让位后用窄窗切换也带不回 HUD", () => {
	const env = setup({ hudOpen: true });
	assert.equal(env.visible, true, "前置：HUD 展开且可见");
	// 官方会话面板确认渲染 → HUD 让位（v0.24.4 约定：写收起记忆，不是纯派生隐藏）。
	env.context.setOfficialPanelOpen(true, "docked");
	env.flush(120);
	assert.equal(env.hudOpenState, true, "官方会话面板处于打开态");
	assert.equal(env.hudOpen, false, "让位会写收起记忆");
	assert.equal(env.visible, false);
	// 窄窗来回切换：不得把 HUD 带回来（否则会出现「官方开着、HUD 也回来」的叠加）。
	env.setWidth(600);
	env.context.refreshHudNarrow();
	env.flush(260);
	assert.equal(env.narrow, true);
	env.setWidth(1200);
	env.context.refreshHudNarrow();
	assert.equal(env.narrow, false);
	assert.equal(env.hudOpen, false, "窄窗变化不得改写 HUD 开合记忆");
	assert.equal(env.visible, false, "官方面板仍打开时 HUD 不可见");
	// 关闭官方：按既有约定 HUD 保持关闭，由用户手动打开。
	env.context.setOfficialPanelOpen(false, null);
	assert.equal(env.visible, false);
	assert.equal(env.hudOpen, false);
});

test("窄窗恢复后，用户手动打开的 HUD 能正常展示（互斥与窄窗不互相连坐）", () => {
	const env = setup({ hudOpen: false });
	env.setWidth(600);
	env.context.refreshHudNarrow();
	env.flush(260);
	assert.equal(env.narrow, true, "前置：处于窄窗态");
	assert.equal(env.visible, false, "窄窗下默认隐藏");
	// 用户点开 HUD（新会话页点开即临时浮层，这里只验证开合记忆生效路径）。
	env.context.setHudOpen(true);
	env.setWidth(1200);
	env.context.refreshHudNarrow();
	assert.equal(env.narrow, false);
	assert.equal(env.visible, true, "窄窗结束后按记忆恢复展示");
});
