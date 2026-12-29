// dsh-awesome-hud — 会话状态推导与 settings 收敛单测
import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveSessionStatus, subagentStatusKey } from "../lib/status.js";
import { MODULE_KEYS, defaultModules, defaultUsageDisplay, defaultContextSettings, normalizeSettings, normalizeContextSettings, sanitizeModulesPatch, sanitizeUsagePatch, sanitizeContextPatch, contextSettingsOf, defaultSettings, isDefaultSettings } from "../lib/settings.js";

test("状态优先级：待审批 > 待回答 > 等待子任务 > 任务中 > 失败 > 空闲中", () => {
	assert.equal(deriveSessionStatus({ running: true, pendingInteraction: "approval", subagentActive: true }), "awaiting-approval");
	assert.equal(deriveSessionStatus({ running: true, pendingInteraction: "question", subagentActive: true }), "awaiting-answer");
	assert.equal(deriveSessionStatus({ running: true, pendingInteraction: "plan-review" }), "awaiting-answer");
	assert.equal(deriveSessionStatus({ running: false, subagentActive: true }), "waiting-subagents");
	assert.equal(deriveSessionStatus({ running: true, subagentActive: true }), "waiting-subagents");
	assert.equal(deriveSessionStatus({ running: true }), "running");
	// v0.23.2：失败只在会话空闲时展示；运行中、等待类状态优先级更高。
	assert.equal(deriveSessionStatus({ failed: true }), "failed");
	assert.equal(deriveSessionStatus({ running: true, failed: true }), "running");
	assert.equal(deriveSessionStatus({ subagentActive: true, failed: true }), "waiting-subagents");
	assert.equal(deriveSessionStatus({ pendingInteraction: "approval", failed: true }), "awaiting-approval");
	assert.equal(deriveSessionStatus({}), "idle");
});

test("子代理状态映射", () => {
	assert.equal(subagentStatusKey("running"), "running");
	assert.equal(subagentStatusKey("inactive"), "done");
	// v0.23.2：宿主判定失败时显示失败标签；旧宿主（无 status）保持已完成。
	assert.equal(subagentStatusKey("inactive", "failed"), "failed");
	assert.equal(subagentStatusKey("inactive", "done"), "done");
	assert.equal(subagentStatusKey("running", "failed"), "running");
});

test("defaultModules 全键", () => {
	const modules = defaultModules();
	assert.deepEqual(Object.keys(modules).sort(), [...MODULE_KEYS].sort());
	assert.ok(Object.values(modules).every(Boolean));
});

test("normalizeSettings 收敛损坏数据", () => {
	const out = normalizeSettings({ version: 3, modules: { git: false } });
	assert.equal(out.version, 3);
	assert.equal(out.modules.git, false);
	assert.equal(out.modules.context, true); // 缺失字段回默认
	// 旧版 mcpDisabled 字段不再收敛（会话级禁用已移除）
	assert.equal("mcpDisabled" in out, false);
});

test("normalizeSettings 非对象输入", () => {
	const out = normalizeSettings(null);
	assert.deepEqual(out.modules, defaultModules());
});

test("sanitizeModulesPatch", () => {
	assert.deepEqual(sanitizeModulesPatch({ git: false, mcp: true }), { patch: { git: false, mcp: true }, changed: false });
	assert.equal(sanitizeModulesPatch({}), null);
	assert.equal(sanitizeModulesPatch({ git: "yes" }), null); // 无合法布尔
	assert.equal(sanitizeModulesPatch({ git: false, other: 1 }).patch.git, false);
	assert.equal(sanitizeModulesPatch(null), null);
});

test("defaultUsageDisplay 全键且默认展示", () => {
	const usage = defaultUsageDisplay();
	// v0.20.1：三行数据 + 折叠后展示信息（默认 none）；「跳转」字段已移除。
	assert.deepEqual(Object.keys(usage).sort(), ["codex", "deepseek", "folded", "opencode"]);
	assert.deepEqual([usage.deepseek, usage.opencode, usage.codex], [true, true, true]);
	assert.equal(usage.folded, "none");
});

test("sanitizeUsagePatch：只接受 deepseek/opencode/codex 布尔与 folded 枚举", () => {
	assert.deepEqual(sanitizeUsagePatch({ deepseek: false }), { patch: { deepseek: false }, changed: false });
	assert.deepEqual(sanitizeUsagePatch({ opencode: true }), { patch: { opencode: true }, changed: false });
	assert.deepEqual(sanitizeUsagePatch({ codex: false }), { patch: { codex: false }, changed: false });
	// v0.20.1：折叠后展示信息走同一白名单；非法枚举整体拒绝。
	assert.deepEqual(sanitizeUsagePatch({ folded: "oc-5h" }), { patch: { folded: "oc-5h" }, changed: false });
	assert.deepEqual(sanitizeUsagePatch({ folded: "none" }), { patch: { folded: "none" }, changed: false });
	assert.equal(sanitizeUsagePatch({ folded: "oc-9h" }), null);
	assert.equal(sanitizeUsagePatch({ folded: 1 }), null);
	// showJump 已移除，不再被接受。
	assert.equal(sanitizeUsagePatch({ showJump: false }), null);
	assert.equal(sanitizeUsagePatch({ deepseek: "yes" }), null);
	assert.equal(sanitizeUsagePatch({ other: true }), null); // 白名单外键
	assert.equal(sanitizeUsagePatch({}), null);
	assert.equal(sanitizeUsagePatch(null), null);
});

test("normalizeSettings：usage 缺失/损坏收敛为默认", () => {
	assert.deepEqual(normalizeSettings(null).usage, defaultUsageDisplay());
	assert.deepEqual(normalizeSettings({ usage: { deepseek: false } }).usage, { deepseek: false, opencode: true, codex: true, folded: "none" });
	assert.deepEqual(normalizeSettings({ modules: {} }).usage, defaultUsageDisplay());
	assert.deepEqual(normalizeSettings({ usage: { deepseek: "x" } }).usage, defaultUsageDisplay());
	// 历史设置（无 usage 字段）仍可完整收敛
	assert.deepEqual(normalizeSettings({ modules: { git: false } }).usage, defaultUsageDisplay());
});

test("defaultContextSettings 与 normalizeContextSettings：默认样式/展示，坏值回退", () => {
	// v0.21.2：pinned 已移出上下文设置（改为顶层「任一模块置顶」）
	assert.deepEqual(defaultContextSettings(), { barStyle: "default", showStats: true, showUsage: true, showActivity: true, showBreakdown: false });
	assert.deepEqual(normalizeContextSettings(null), defaultContextSettings());
	assert.deepEqual(normalizeContextSettings({ barStyle: "segmented", showStats: false }), { barStyle: "segmented", showStats: false, showUsage: true, showActivity: true, showBreakdown: false });
	assert.deepEqual(normalizeContextSettings({ barStyle: "x", showStats: "x", showUsage: 0 }), defaultContextSettings());
	// 旧字段被忽略，不会混进收敛结果
	assert.deepEqual(normalizeContextSettings({ pinned: true }), defaultContextSettings());
	assert.deepEqual(normalizeContextSettings({ pinned: "yes" }), defaultContextSettings());
	// 历史设置没有 context 字段时，normalizeSettings 补齐默认值
	assert.deepEqual(normalizeSettings({ modules: { git: false } }).context, defaultContextSettings());
	assert.deepEqual(contextSettingsOf({ context: { barStyle: "segmented" } }), { barStyle: "segmented", showStats: true, showUsage: true, showActivity: true, showBreakdown: false });
	// v0.25.3：旧版折叠保留开关已移除，残留值不进入收敛结果。
	assert.deepEqual(normalizeContextSettings({ keepBarFolded: false }), defaultContextSettings());
});

test("sanitizeContextPatch：只接受 barStyle 合法值与非空布尔字段", () => {
	assert.deepEqual(sanitizeContextPatch({ barStyle: "segmented" }), { patch: { barStyle: "segmented" }, changed: false });
	assert.deepEqual(sanitizeContextPatch({ showStats: false, showUsage: true }), { patch: { showStats: false, showUsage: true }, changed: false });
	// v0.21.2：旧 pinned 字段已从白名单移除，只传它会整体视为无效 patch
	assert.equal(sanitizeContextPatch({ pinned: true }), null);
	assert.equal(sanitizeContextPatch({ pinned: "yes" }), null);
	assert.equal(sanitizeContextPatch({ barStyle: "other" }), null);
	assert.equal(sanitizeContextPatch({ showStats: "yes" }), null);
	assert.equal(sanitizeContextPatch({ other: true }), null);
	assert.equal(sanitizeContextPatch({}), null);
	assert.equal(sanitizeContextPatch(null), null);
});

test("上下文设置参与 isDefaultSettings 判定", () => {
	assert.equal(isDefaultSettings(defaultSettings()), true);
	assert.equal(isDefaultSettings({ ...defaultSettings(), context: { barStyle: "segmented", showStats: true, showUsage: true } }), false);
	assert.equal(isDefaultSettings({ ...defaultSettings(), context: { barStyle: "default", showStats: false, showUsage: true } }), false);
	// v0.21.2：置顶模块不是默认值 → 同样视为「已改动」
	assert.equal(isDefaultSettings({ ...defaultSettings(), pinned: "context" }), false);
});
