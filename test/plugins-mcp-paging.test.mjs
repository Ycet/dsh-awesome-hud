// 旧版客户端和 Cordis 配置仍可使用宿主侧的分页设置契约。
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  MCP_PAGE_SIZE_DEFAULT,
  MCP_PAGE_SIZE_MAX,
  MCP_PAGE_SIZE_MIN,
  MCP_SETTING_KEYS,
  PLUGINS_PAGE_SIZE_DEFAULT,
  PLUGINS_PAGE_SIZE_MAX,
  PLUGINS_PAGE_SIZE_MIN,
  PLUGINS_SETTING_KEYS,
  defaultMcpSettings,
  defaultPluginsSettings,
  isDefaultSettings,
  normalizeMcpPageSize,
  normalizeMcpSettings,
  normalizePluginsPageSize,
  normalizePluginsSettings,
  sanitizeMcpPatch,
  sanitizePluginsPatch,
} from "../lib/settings.js";

const hostSource = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");

test("设置契约：插件与 MCP 只有 paged + pageSize，旧 popup 字段已删除", () => {
  assert.deepEqual(JSON.parse(JSON.stringify([...PLUGINS_SETTING_KEYS])), ["paged", "pageSize"]);
  assert.deepEqual(JSON.parse(JSON.stringify([...MCP_SETTING_KEYS])), ["paged", "pageSize"]);
  assert.deepEqual(PLUGINS_PAGE_SIZE_MIN, 2);
  assert.deepEqual(PLUGINS_PAGE_SIZE_MAX, 20);
  assert.deepEqual(PLUGINS_PAGE_SIZE_DEFAULT, 5);
  assert.deepEqual(MCP_PAGE_SIZE_MIN, 2);
  assert.deepEqual(MCP_PAGE_SIZE_MAX, 20);
  assert.deepEqual(MCP_PAGE_SIZE_DEFAULT, 5);
  // 默认值与「恢复默认」判定：都带有 pageSize 5。
  assert.deepEqual(JSON.parse(JSON.stringify(defaultPluginsSettings())), { paged: false, pageSize: 5 });
  assert.deepEqual(JSON.parse(JSON.stringify(defaultMcpSettings())), { paged: false, pageSize: 5 });
  assert.equal(isDefaultSettings({}), true);
});

test("设置契约：pageSize 读侧夹取到 2–20、非法值回默认，写侧非法值整包拒绝", () => {
  assert.equal(normalizePluginsPageSize(0), 2);
  assert.equal(normalizePluginsPageSize(21), 20);
  assert.equal(normalizePluginsPageSize("8"), 8);
  assert.equal(normalizePluginsPageSize("abc"), 5);
  assert.equal(normalizeMcpPageSize(-3), 2);
  assert.equal(normalizeMcpPageSize(99), 20);
  assert.equal(normalizeMcpPageSize(undefined), 5);
  // null 会被 Number(null)=0 收敛到下限（与便笺上限同一口径）。
  assert.equal(normalizeMcpPageSize(null), 2);
  // 读侧：非对象回默认；对象则补齐 pageSize。
  assert.deepEqual(JSON.parse(JSON.stringify(normalizePluginsSettings({ paged: true }))), { paged: true, pageSize: 5 });
  assert.deepEqual(JSON.parse(JSON.stringify(normalizeMcpSettings({ paged: true, pageSize: 12 }))), { paged: true, pageSize: 12 });
  // 写侧：合法 patch 通过，越界或非整数拒绝。
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizePluginsPatch({ paged: true, pageSize: 8 }))), { patch: { paged: true, pageSize: 8 }, changed: false });
  assert.equal(sanitizePluginsPatch({ pageSize: 21 }), null);
  assert.equal(sanitizePluginsPatch({ pageSize: 5.5 }), null);
  assert.equal(sanitizeMcpPatch({ pageSize: 1 }), null);
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizeMcpPatch({ pageSize: 20 }))), { patch: { pageSize: 20 }, changed: false });
});

test("设置契约：遗留的 popup 字段在归一化时被丢弃（读写都不再使用）", () => {
  const legacy = { paged: true, popup: true };
  assert.deepEqual(JSON.parse(JSON.stringify(normalizePluginsSettings(legacy))), { paged: true, pageSize: 5 });
  assert.equal("popup" in normalizePluginsSettings(legacy), false, "读侧不再回传 popup");
  // 写侧：旧客户端仍提交 popup 时不报错，但不进入 patch。
  assert.deepEqual(JSON.parse(JSON.stringify(sanitizePluginsPatch({ paged: false, popup: true }))), { patch: { paged: false }, changed: false });
});

test("宿主接线：读侧快照带上 mcp，保存后归一化清掉遗留 popup", () => {
  assert.match(hostSource, /mcp: config\.mcp\?\.get\?\.\(\) \?\? \{\}/, "settingsScope.get 必须回传 mcp");
  assert.match(hostSource, /const mergedPlugins = normalizePluginsSettings\(\{ \.\.\.current\.plugins, \.\.\.\(pluginsResult\?\.patch \?\? \{\}\) \}\)/, "插件设置保存前归一化");
  assert.match(hostSource, /const mergedMcp = normalizeMcpSettings\(\{ \.\.\.current\.mcp, \.\.\.\(mcpResult\?\.patch \?\? \{\}\) \}\)/, "MCP 设置保存前归一化");
  // zod 仍接受已弃用的 popup，保证老 cordis.patch.yml 通过校验。
  assert.match(hostSource, /plugins: z\.object\(\{[\s\S]*?pageSize: z\.number\(\)\.default\(5\)[\s\S]*?popup: z\.boolean\(\)\.default\(false\)/, "schema 保留 popup 兼容字段");
  assert.match(hostSource, /mcp: z\.object\(\{[\s\S]*?pageSize: z\.number\(\)\.default\(5\)/, "MCP schema 增加 pageSize");
});
