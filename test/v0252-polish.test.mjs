// dsh-awesome-hud — v0.25.2 附加优化：会话模块移除鲸鱼图标并对齐左端。
import assert from "node:assert/strict";
import test from "node:test";
import { clientSource, hudClient, moduleOf, nodes } from "./helpers/client-harness.mjs";

test("v0.25.2 会话模块标题行移除鲸鱼图标，工作区名称左端与会话名称对齐", () => {
	const state = { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 1, displayTitle: "Session A" } } };
	const workspaces = [{ workspaceId: "ws", path: "/work/session", title: "Workspace A" }];
	const client = hudClient({ state, workspaces, current: "sess" });
	const panel = client.panel();
	const session = moduleOf(panel, "SessionModule");
	assert.ok(session, "会话模块已渲染");
	const tree = session.type(session.props);
	const head = nodes(tree).find((node) => node.props?.className === "hud-module-head");
	assert.ok(head, "会话模块标题行存在");
	const headerChildren = (head.children ?? []).flat(Infinity).filter((child) => child !== null && child !== undefined && typeof child === "object");
	assert.equal(headerChildren[0]?.type?.name, "WorkspaceTitle", "标题行第一个元素直接是工作区标题，左侧不再有图标");
	assert.equal(nodes(head).some((node) => node.type?.name === "Icon" && node.props?.name === "session"), false, "不渲染 session 鲸鱼图标");
	assert.equal(nodes(tree).some((node) => node.type?.name === "Icon" && node.props?.name === "session"), false, "会话模块不再引用 session 图标");
	// 对齐依据：标题行与会话信息区同为 14px 左内边距；名称行容器用 -6px 外边距 + 6px 内边距抵消，文字起点一致。
	assert.match(clientSource, /\.hud-module-head\{display:flex;align-items:center;gap:8px;padding:10px 14px;min-height:20px;cursor:default;position:relative\}/);
	assert.match(clientSource, /\.hud-session-meta\{display:flex;flex-direction:column;gap:6px;padding:2px 14px 12px\}/);
	assert.match(clientSource, /\.hud-name-row\{display:flex;align-items:center;gap:2px;min-width:0;width:100%;box-sizing:border-box;padding:2px 6px;margin:-2px -6px;/);
	assert.match(clientSource, /\.hud-name-row>\.hud-workspace-name,\.hud-name-row>\.hud-session-name\{padding:0;margin:0;border-radius:0;cursor:pointer\}/);
});
