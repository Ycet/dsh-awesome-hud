// dsh-awesome-hud — v0.23.0：「插件」模块 host 侧纯逻辑（本地化标题 / 筛选 / 排序 / 更新检查）
import test from "node:test";
import assert from "node:assert/strict";
import {
  SELF_PLUGIN_NAME,
  comparePluginVersions,
  createPluginDailyCheck,
  enabledPluginCount,
  installablePluginVersion,
  localizedTextOf,
  pluginTitleOf,
  selectThirdPartyBundles,
  shouldKeepPendingUpdate,
  pluginShortName,
  sortPluginRows,
  toPluginRow,
  updateCandidateOf,
  versionPartsOf,
} from "../lib/plugins.js";

const bundle = (overrides = {}) => ({
  name: "some-plugin",
  official: false,
  availability: "installation",
  version: "1.0.0",
  installed: true,
  enabled: true,
  update: "registry",
  meta: { title: { en: "Some Plugin", zh: "某插件" } },
  ...overrides,
});

test("localizedTextOf：完整语言标签命中，其次主语言，再次 en 兜底", () => {
  const text = { "zh-cn": "简体", zh: "中文", en: "English" };
  assert.equal(localizedTextOf(text, "zh-CN"), "简体");
  assert.equal(localizedTextOf({ zh: "中文", en: "English" }, "zh-CN"), "中文");
  assert.equal(localizedTextOf({ en: "English" }, "fr-FR"), "English");
  assert.equal(localizedTextOf("直接字符串", "zh-CN"), "直接字符串");
  assert.equal(localizedTextOf({}, "zh-CN"), undefined);
  assert.equal(localizedTextOf(null, "zh-CN"), undefined);
});

test("pluginTitleOf：无本地化标题时回退包名", () => {
  assert.equal(pluginTitleOf(bundle(), "zh-CN"), "某插件");
  assert.equal(pluginTitleOf(bundle({ meta: undefined }), "zh-CN"), "some-plugin");
  assert.equal(pluginTitleOf(bundle({ meta: { title: { en: "" } } }), "zh-CN"), "some-plugin");
});

test("selectThirdPartyBundles：只留已安装的第三方 bundle", () => {
  const rows = selectThirdPartyBundles([
    bundle({ name: "a" }),
    bundle({ name: "official-one", official: true }),
    bundle({ name: "not-installed", installed: false }),
    bundle({ name: "missing", availability: "missing" }),
    null,
    bundle({ name: "no-name", name: undefined }),
  ]);
  assert.deepEqual(rows.map((row) => row.name), ["a"]);
});

test("toPluginRow：归一启用状态、版本、self 与更新来源", () => {
  assert.deepEqual(toPluginRow(bundle({ name: SELF_PLUGIN_NAME }), "en"), {
    name: SELF_PLUGIN_NAME,
    title: "Some Plugin",
    version: "1.0.0",
    enabled: true,
    self: true,
    update: "registry",
  });
  assert.equal(toPluginRow(bundle({ enabled: false, version: undefined }), "en").enabled, false);
  assert.equal(toPluginRow(bundle({ enabled: false, version: undefined }), "en").version, "");
  assert.equal(toPluginRow(bundle({ update: "git" }), "en").update, "git");
  assert.equal(toPluginRow(bundle({ update: undefined }), "en").update, null);
});

test("pluginShortName：与官方插件管理页同构（去 scope、去 dsh-/dsh-host-/dsh-client- 前缀）", () => {
  assert.equal(pluginShortName("@ycet/dsh-account-usage"), "account-usage");
  assert.equal(pluginShortName("dsh-archive-manager-ycet"), "archive-manager-ycet");
  assert.equal(pluginShortName("dsh-host-git"), "git");
  assert.equal(pluginShortName("dsh-client-ui-plugin-manager"), "ui-plugin-manager");
  assert.equal(pluginShortName("auto-plan-mode"), "auto-plan-mode");
  assert.equal(pluginShortName(""), "");
});

test("sortPluginRows：本插件固定第一位，其余按官方短名升序（即插件管理页顺序）", () => {
  const sorted = sortPluginRows([
    { name: "dsh-zeta" },
    { name: SELF_PLUGIN_NAME },
    { name: "@ycet/dsh-beta" },
    { name: "alpha" },
  ]);
  assert.deepEqual(sorted.map((row) => row.name), [SELF_PLUGIN_NAME, "alpha", "@ycet/dsh-beta", "dsh-zeta"]);
});

test("sortPluginRows：启用状态不参与排序，启停后位置保持", () => {
  const before = sortPluginRows([{ name: "b", enabled: false }, { name: "a", enabled: false }]);
  const after = sortPluginRows([{ name: "b", enabled: true }, { name: "a", enabled: false }]);
  assert.deepEqual(before.map((row) => row.name), after.map((row) => row.name));
});

test("enabledPluginCount：统计已启用数量", () => {
  assert.equal(enabledPluginCount([{ enabled: true }, { enabled: false }, { enabled: true }]), 2);
  assert.equal(enabledPluginCount([]), 0);
});

test("installablePluginVersion：需要声明 bundle 且兼容当前 DSH", () => {
  assert.equal(installablePluginVersion({ bundle: true }), true);
  assert.equal(installablePluginVersion({ bundle: false }), false);
  assert.equal(installablePluginVersion({ bundle: true, incompatible: { reason: "x" } }), false);
  assert.equal(installablePluginVersion(null), false);
});

test("updateCandidateOf：跳过预发布/弃用/不兼容，取最新可安装版本", () => {
  const list = {
    status: "listed",
    installed: "1.0.0",
    versions: [
      { version: "1.3.0", bundle: true, prerelease: true },
      { version: "1.2.0", bundle: true, deprecated: "bad" },
      { version: "1.1.5", bundle: true, incompatible: { reason: "engines" } },
      { version: "1.1.0", bundle: true },
      { version: "1.0.5", bundle: true },
    ],
  };
  assert.equal(updateCandidateOf(list)?.version, "1.1.0");
  assert.equal(updateCandidateOf({ status: "refused", problem: "not-updatable" }), null);
  assert.equal(updateCandidateOf({ status: "listed", versions: [] }), null);
  assert.equal(updateCandidateOf(null), null);
});

/** 可推进的假时钟 + 计数用的 pluginManager 桩。 */
function fakeEnvironment() {
  let nowMs = Date.UTC(2026, 11, 9, 1, 0, 0);
  const calls = [];
  const manager = {
    listVersions: async (name) => {
      calls.push(name);
      if (name === "broken") throw new Error("network down");
      return { status: "listed", installed: "1.0.0", versions: [{ version: "1.1.0", bundle: true }] };
    },
  };
  return { manager, calls, now: () => nowMs, advance: (ms) => { nowMs += ms; } };
}

test("createPluginDailyCheck：同一天只检查一次，跨天后重新检查", async () => {
  const env = fakeEnvironment();
  const check = createPluginDailyCheck({ now: env.now });
  const bundles = [bundle({ name: "alpha" }), bundle({ name: "broken" })];
  assert.equal(check.start(bundles, env.manager).checking, true);
  await check.wait();
  assert.equal(check.checking, false);
  assert.deepEqual([...check.latest.keys()], ["alpha"]);
  assert.deepEqual(env.calls.sort(), ["alpha", "broken"]);
  // 同一天第二次：不再请求 registry
  env.calls.length = 0;
  assert.equal(check.start(bundles, env.manager).checking, false);
  await check.wait();
  assert.deepEqual(env.calls, []);
  // 跨天：重新检查
  env.advance(24 * 60 * 60 * 1000);
  assert.equal(check.start(bundles, env.manager).checking, true);
  await check.wait();
  assert.deepEqual(env.calls.sort(), ["alpha", "broken"]);
});

test("createPluginDailyCheck：只检查 registry 安装的插件，检查中 checking 为 true", async () => {
  const env = fakeEnvironment();
  const check = createPluginDailyCheck({ now: env.now });
  const bundles = [bundle({ name: "alpha", update: "registry" }), bundle({ name: "git-one", update: "git" })];
  const first = check.start(bundles, env.manager);
  assert.equal(first.checking, true);
  assert.equal(check.checking, true);
  await check.wait();
  env.calls.length = 0;
  // 第二天：git 安装的插件不请求 listVersions
  env.advance(24 * 60 * 60 * 1000);
  check.start(bundles, env.manager);
  await check.wait();
  assert.deepEqual(env.calls, ["alpha"]);
});

test("toPluginRow：带上插件管理器读取的 meta.icon，缺失时不带 icon 字段", () => {
  const withIcon = toPluginRow(bundle({ name: "alpha", meta: { title: { en: "Alpha" }, icon: "data:image/png;base64,AAAA" } }), "en");
  assert.equal(withIcon.icon, "data:image/png;base64,AAAA");
  const withoutIcon = toPluginRow(bundle({ name: "beta", meta: { title: { en: "Beta" } } }), "en");
  assert.equal("icon" in withoutIcon, false, "无图标时不输出空字段");
});

test("版本比较：解析数字段，追平或更高即不再提示待更新", () => {
  assert.deepEqual(versionPartsOf("v1.2.3"), [1, 2, 3]);
  assert.deepEqual(versionPartsOf("1.2.3+build.7"), [1, 2, 3]);
  assert.equal(versionPartsOf("not-a-version"), null);
  assert.equal(comparePluginVersions("1.10.0", "1.9.9"), 1);
  assert.equal(comparePluginVersions("1.0", "1.0.0"), 0);
  assert.equal(comparePluginVersions("0.9.0", "1.0.0"), -1);
  assert.equal(comparePluginVersions("bad", "1.0.0"), null);
  // 已装 1.1.0、待更新 1.1.0：更新完成，清标签。
  assert.equal(shouldKeepPendingUpdate("1.1.0", "1.1.0"), false);
  // 已装版本比待更新版本还新：同样不再提示。
  assert.equal(shouldKeepPendingUpdate("1.2.0", "1.1.0"), false);
  // 仍是旧版本：保留待更新。
  assert.equal(shouldKeepPendingUpdate("1.0.0", "1.1.0"), true);
  // 版本不可解析时回退字符串比较，避免标签永久残留。
  assert.equal(shouldKeepPendingUpdate("1.1.0", "1.1.0"), false);
  assert.equal(shouldKeepPendingUpdate("dev-a", "dev-b"), true);
});

// —— host 路由集成：真实分发表 + 信任围栏，pluginManager 用桩 ——

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHarness } from "./helpers/host-harness.mjs";

async function withHarness(fixture, run) {
  const root = await mkdtemp(join(tmpdir(), "hud-plugins-"));
  try {
    const harness = createHarness(root, fixture);
    await run(harness);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

/** 记录调用的 pluginManager 桩。 */
function managerStub(options = {}) {
  const calls = { listBundles: 0, listVersions: [], setBundleEnabled: [] };
  return {
    calls,
    listBundles: async () => {
      calls.listBundles += 1;
      return options.bundles ?? [];
    },
    listVersions: async (name) => {
      calls.listVersions.push(name);
      return { status: "listed", installed: "1.0.0", versions: [{ version: "1.1.0", bundle: true }] };
    },
    setBundleEnabled: async (name, enabled) => {
      calls.setBundleEnabled.push([name, enabled]);
      return { changed: true, application: options.application ?? "applied", enabled };
    },
  };
}

test("plugins RPC：只回第三方已安装插件，按本插件优先排序并统计启用数", async () => {
  const manager = managerStub({
    bundles: [
      bundle({ name: "alpha", enabled: true }),
      bundle({ name: SELF_PLUGIN_NAME, enabled: true }),
      bundle({ name: "official-one", official: true }),
    ],
  });
  await withHarness({ pluginManager: manager }, async ({ call }) => {
    const body = await call("plugins", { language: "zh-CN" });
    assert.equal(body.ok, true);
    assert.deepEqual(body.plugins.map((row) => row.name), [SELF_PLUGIN_NAME, "alpha"]);
    assert.equal(body.plugins[0].title, "某插件");
    assert.equal(body.enabled, 2);
    assert.equal(body.total, 2);
    assert.equal(body.checking, true);
    assert.equal(manager.calls.listBundles, 1);
  });
});

test("plugins RPC：插件在插件管理页更新后，待更新标签立即消失", async () => {
  let installed = [bundle({ name: "alpha", version: "1.0.0" })];
  const manager = managerStub({ bundles: installed });
  manager.listBundles = async () => installed;
  await withHarness({ pluginManager: manager }, async ({ call }) => {
    await call("plugins", {});
    // 等当天第一次后台检查落地。
    await new Promise((resolve) => setTimeout(resolve, 0));
    const before = await call("plugins", {});
    assert.equal(before.plugins[0].pendingVersion, "1.1.0", "检查后显示待更新");

    // 模拟用户已在插件管理页完成更新：安装版本追平待更新版本。
    installed = [bundle({ name: "alpha", version: "1.1.0" })];
    const after = await call("plugins", {});
    assert.equal(after.plugins[0].pendingVersion, undefined, "更新后标签立即消失");
    assert.equal(after.plugins[0].version, "1.1.0");
    assert.equal(manager.calls.listVersions.length, 1, "当天不重复请求 registry");

    // 更新到比待更新版本更高的版本，也不应再提示。
    installed = [bundle({ name: "alpha", version: "1.2.0" })];
    const newer = await call("plugins", {});
    assert.equal(newer.plugins[0].pendingVersion, undefined);
  });
});

test("plugins RPC：pluginManager 缺失返回 503", async () => {
  await withHarness({}, async ({ call }) => {
    const body = await call("plugins", {});
    assert.equal(body.ok, false);
    assert.equal(body.error, "插件管理器服务不可用");
  });
});

test("plugins/toggle：本插件不可关闭（400 self-forbidden）", async () => {
  const manager = managerStub();
  await withHarness({ pluginManager: manager }, async ({ call }) => {
    const body = await call("plugins/toggle", { name: SELF_PLUGIN_NAME, enabled: false });
    assert.equal(body.ok, false);
    assert.equal(body.code, "self-forbidden");
    assert.equal(manager.calls.setBundleEnabled.length, 0);
  });
});

test("plugins/toggle：转发给插件管理器并回传 needRestart", async () => {
  const manager = managerStub({ application: "restart-required" });
  await withHarness({ pluginManager: manager }, async ({ call }) => {
    const body = await call("plugins/toggle", { name: "alpha", enabled: false });
    assert.equal(body.ok, true);
    assert.equal(body.changed, true);
    assert.equal(body.needRestart, true);
    assert.deepEqual(manager.calls.setBundleEnabled, [["alpha", false]]);
  });
});

test("plugins RPC：当天第二次调用不再请求 registry，完成后能回传待更新版本", async () => {
  const manager = managerStub({ bundles: [bundle({ name: "alpha" })] });
  await withHarness({ pluginManager: manager }, async ({ call }) => {
    await call("plugins", {});
    // 等后台检查落地
    await new Promise((resolve) => setTimeout(resolve, 0));
    const body = await call("plugins", {});
    assert.equal(manager.calls.listVersions.length, 1);
    assert.equal(body.checking, false);
    assert.equal(body.plugins[0].pendingVersion, "1.1.0");
  });
});
