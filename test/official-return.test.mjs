// dsh-awesome-hud — 从插件/MCP 弹窗跳转官方详情页后的返回行为回归。
// 官方详情页左上角返回按钮应回到原会话页（含新建会话页），由 HUD 弹窗恢复逻辑接管；
// 非返回按钮、非插件面板或已被切走的旧记录都不能误拦截。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { clientSource as source, extractConst, extractFunction } from "./helpers/client-harness.mjs";

/** 加载真实的返回状态辅助函数与桩服务。 */
function makeWorld() {
	const calls = [];
	let activePanelId = null;
	const listeners = [];
	const layout = {
		panelInfo: {
			getSnapshot: () => ({ activePanelId }),
			subscribe: (listener) => {
				listeners.push(listener);
				return () => {};
			},
		},
		selectPanel: (panelId) => {
			calls.push(["selectPanel", panelId]);
			activePanelId = panelId;
			for (const listener of listeners) listener();
		},
	};
	const documentStub = {
		addEventListener: (type, handler, capture) => calls.push(["addEventListener", type, capture]),
	};
	const context = vm.createContext({
		ctx: { get: (name) => name === "layout" ? layout : undefined },
		document: documentStub,
	});
	vm.runInContext([
		extractConst("OFFICIAL_RETURN"),
		extractFunction("rememberOfficialReturn"),
		extractFunction("officialDialogRestoreOf"),
		extractFunction("clearOfficialDialogRestore"),
		extractFunction("handleOfficialReturnBackClick"),
		"this.api = { OFFICIAL_RETURN, rememberOfficialReturn, officialDialogRestoreOf, clearOfficialDialogRestore, handleOfficialReturnBackClick };",
	].join("\n"), context);
	return { api: context.api, calls, layout, setActivePanel: (id) => { activePanelId = id; } };
}

const plain = (value) => JSON.parse(JSON.stringify(value));

const backEvent = (className) => {
	const event = {
		target: { closest: (selector) => selector === "button" ? { className } : null },
		prevented: false, stopped: false, immediate: false,
		preventDefault() { this.prevented = true; },
		stopPropagation() { this.stopped = true; },
		stopImmediatePropagation() { this.immediate = true; },
	};
	return event;
};

test("跳转官方详情后点击返回按钮：回到会话页并保留弹窗恢复记录", () => {
	const world = makeWorld();
	world.setActivePanel("plugins");
	world.api.rememberOfficialReturn("plugins", "official");
	const state = world.api.OFFICIAL_RETURN;
	assert.deepEqual(plain(state.pending), { kind: "plugins" });
	assert.deepEqual(plain(state.restore), { kind: "plugins", tab: "official" });
	assert.deepEqual(plain(world.calls.filter((call) => call[0] === "addEventListener")), [["addEventListener", "click", true]], "只绑定一次捕获监听");

	const event = backEvent("_crumb_abc123");
	world.api.handleOfficialReturnBackClick(event);
	assert.equal(event.prevented, true, "阻止官方返回按钮默认回到插件列表");
	assert.equal(event.stopped, true);
	assert.equal(event.immediate, true);
	assert.deepEqual(plain(world.calls.filter((call) => call[0] === "selectPanel")), [["selectPanel", null]], "切回原来的会话页或新建会话页");
	assert.equal(state.pending, null, "返回后清空待返回标记");
	assert.deepEqual(plain(state.restore), { kind: "plugins", tab: "official" }, "保留恢复记录供 HUD 重新挂载时开弹窗");
});

test("非返回按钮或不在插件面板时不拦截；面板被其他入口切走时清空旧记录", () => {
	const world = makeWorld();
	world.setActivePanel("plugins");
	world.api.rememberOfficialReturn("mcp", "custom");

	const other = backEvent("hud-mcp-gear");
	world.api.handleOfficialReturnBackClick(other);
	assert.equal(other.prevented, false, "非返回按钮不拦截");
	assert.deepEqual(plain(world.api.OFFICIAL_RETURN.pending), { kind: "mcp" });

	// 通过其他入口切走面板：旧待返回标记清空，后续手动进入插件页不会被误拦截。
	world.layout.selectPanel(null);
	assert.equal(world.api.OFFICIAL_RETURN.pending, null);
	const manual = backEvent("crumb");
	world.api.handleOfficialReturnBackClick(manual);
	assert.equal(manual.prevented, false, "陈旧记录不误拦截手动进入的插件页返回按钮");
});

test("恢复记录只对匹配的模块生效，清理时只清理对应模块", () => {
	const world = makeWorld();
	world.api.rememberOfficialReturn("plugins", "official");
	assert.deepEqual(plain(world.api.officialDialogRestoreOf("plugins")), { kind: "plugins", tab: "official" });
	assert.equal(world.api.officialDialogRestoreOf("mcp"), null);
	world.api.clearOfficialDialogRestore("mcp");
	assert.deepEqual(plain(world.api.officialDialogRestoreOf("plugins")), { kind: "plugins", tab: "official" }, "其他模块清理不影响本模块");
	world.api.clearOfficialDialogRestore("plugins");
	assert.equal(world.api.officialDialogRestoreOf("plugins"), null);
});

test("返回逻辑源码接线：官方导航打开详情不再关闭弹窗", () => {
	assert.match(source, /rememberOfficialReturn\("plugins", tab\)/);
	assert.match(source, /rememberOfficialReturn\("mcp", tab\)/);
	assert.match(source, /if \(result === "detail"\) rememberOfficialReturn\("mcp", tab\);/);
});
