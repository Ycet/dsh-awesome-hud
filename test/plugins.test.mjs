// dsh-awesome-hud — v0.23.0：「插件」模块 host 侧纯逻辑（本地化标题 / 筛选 / 排序 / 更新检查）
import test from "node:test";
import assert from "node:assert/strict";
import {
  SELF_PLUGIN_NAME,
  comparePluginVersions,
  createPluginStartupCheck,
  enabledPluginCount,
  installablePluginVersion,
  localizedTextOf,
  pluginTitleOf,
  selectOfficialBundles,
  selectThirdPartyBundles,
  toOfficialPluginRow,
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
  assert.deepEqual(rows.map((row) => row.name), ["a", "missing"]);
});

test("selectOfficialBundles：只留官方且随 DSH 提供或已安装的 bundle，排除隐藏项与未提供项", () => {
  const rows = selectOfficialBundles([
    bundle({ name: "third-party" }),
    bundle({ name: "official-shipped", official: true, optional: true, installed: false, availability: "installation" }),
    bundle({ name: "official-profile", official: true, installed: true, availability: "profile" }),
    bundle({ name: "official-other", official: true, optional: true, availability: "installation" }),
    bundle({ name: "@deepseek-ai/dsh-experimental-tool-worktree", official: true, optional: true, availability: "installation" }),
    bundle({ name: "official-catalog", official: true, availability: "missing", installed: false }),
    bundle({ name: "official-unsupported", official: true, optional: true, availability: "installation", installed: false, enabled: false, listedByDefault: false }),
    bundle({ name: "official-enabled-unsupported", official: true, optional: true, availability: "installation", installed: false, listedByDefault: false, enabled: true }),
    null,
  ]);
  assert.deepEqual(rows.map((row) => row.name), ["official-shipped", "official-profile", "official-other", "official-enabled-unsupported"]);
});

test("toOfficialPluginRow：带本地化说明、图标与实验性标记，缺失字段安全回退", () => {
  const row = toOfficialPluginRow(bundle({
    name: "@deepseek-ai/dsh-timeline",
    official: true,
    optional: true,
    enabled: false,
    version: "0.3.0",
    meta: {
      title: { en: "Timeline", zh: "时间线" },
      description: { en: "Task tree", zh: "任务树" },
      icon: "data:image/png;base64,AAAA",
    },
  }), "zh-CN");
  assert.deepEqual(row, {
    name: "@deepseek-ai/dsh-timeline",
    title: "时间线",
    version: "0.3.0",
    icon: "data:image/png;base64,AAAA",
    description: "任务树",
    enabled: false,
    official: true,
    experimental: true,
  });

  const bare = toOfficialPluginRow({ name: "@deepseek-ai/dsh-subagent-codex", official: true, enabled: true }, "en");
  assert.equal(bare.title, "@deepseek-ai/dsh-subagent-codex");
  assert.equal(bare.description, undefined, "无说明时不输出空字段");
  assert.equal("icon" in bare, false, "无图标时不输出空字段");
  assert.equal(bare.experimental, false);
  assert.equal(bare.enabled, true);
});

test("plugins RPC：官方插件单独返回，不影响第三方插件排序与计数", async () => {
  const manager = managerStub({
    bundles: [
      bundle({ name: "alpha", enabled: true }),
      bundle({ name: "official-one", official: true, optional: true, installed: false, availability: "installation", enabled: false, meta: { title: { zh: "官方甲", en: "Official One" }, description: { zh: "说明甲", en: "Desc A" } } }),
      bundle({ name: "official-missing", official: true, availability: "missing", installed: false }),
    ],
  });
  await withHarness({ pluginManager: manager }, async ({ call }) => {
    const body = await call("plugins", { language: "zh-CN" });
    assert.deepEqual(body.plugins.map((row) => row.name), ["alpha"]);
    assert.equal(body.enabled, 1);
    assert.equal(body.total, 1, "官方插件不改变第三方计数");
    assert.deepEqual(body.officialPlugins.map((row) => row.name), ["official-one"]);
    assert.equal(body.officialPlugins[0].title, "官方甲");
    assert.equal(body.officialPlugins[0].description, "说明甲");
    assert.equal(body.officialPlugins[0].experimental, true);
  });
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

test("updateCandidateOf：分别选出可用的正式版和预发布版", () => {
  const list = {
    status: "listed",
    installed: "1.0.0",
    versions: [
      { version: "1.6.0-alpha.1", bundle: false, prerelease: true },
      { version: "1.5.0-beta.1", bundle: true, deprecated: "bad", prerelease: true },
      { version: "1.4.0-rc.1", bundle: true, incompatible: { reason: "engines" }, prerelease: true },
      { version: "1.3.0-rc.2", bundle: true, prerelease: true },
      { version: "1.2.0", bundle: true, deprecated: "bad" },
      { version: "1.1.5", bundle: true, incompatible: { reason: "engines" } },
      { version: "1.1.0", bundle: true },
      { version: "1.0.5", bundle: true },
    ],
  };
  assert.equal(updateCandidateOf(list)?.version, "1.1.0");
  assert.equal(updateCandidateOf(list, { prerelease: true })?.version, "1.3.0-rc.2");
  assert.equal(updateCandidateOf({ status: "refused", problem: "not-updatable" }), null);
  assert.equal(updateCandidateOf({ status: "listed", versions: [] }), null);
  assert.equal(updateCandidateOf(null), null);
});

test("createPluginStartupCheck：每次启动只查询一次，单个包的网络失败不会影响其他包", async () => {
  const manager = managerStub({ bundles: [bundle({ name: "alpha" }), bundle({ name: "broken" })] });
  const listVersions = manager.listVersions;
  manager.listVersions = async (name) => {
    const versions = await listVersions(name);
    if (name === "broken") throw new Error("network down");
    return versions;
  };
  const check = createPluginStartupCheck();
  check.start(manager);
  check.start(manager);
  assert.equal(check.checking, true);
  await check.wait();
  assert.equal(check.checking, false);
  assert.deepEqual([...check.latest.keys()], ["alpha"]);
  check.start(manager);
  assert.equal(manager.calls.listBundles, 1);
  assert.deepEqual(manager.calls.listVersions, ["alpha", "broken"]);
});

test("createPluginStartupCheck：检查已安装的第三方 registry 插件，包括已停用插件", async () => {
  const manager = managerStub({ bundles: [
    bundle({ name: "alpha", enabled: false }),
    bundle({ name: "git-one", update: "git" }),
    bundle({ name: "local", update: undefined }),
    bundle({ name: "official", official: true }),
    bundle({ name: "uninstalled", installed: false }),
  ] });
  const check = createPluginStartupCheck();
  check.start(manager);
  await check.wait();
  assert.deepEqual(manager.calls.listVersions, ["alpha"]);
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

test("预发布版本按 SemVer 顺序比较，正式版高于同核心版本的预发布版", () => {
  assert.equal(comparePluginVersions("0.3.0-rc.2", "0.3.0-rc.3"), -1);
  assert.equal(comparePluginVersions("0.3.0-rc.10", "0.3.0-rc.3"), 1);
  assert.equal(comparePluginVersions("0.3.0-rc.1", "0.3.0"), -1);
  assert.equal(comparePluginVersions("0.3.0", "0.3.0-rc.1"), 1);
  assert.equal(comparePluginVersions("0.3.0-beta.11", "0.3.0-rc.1"), -1);
  assert.equal(comparePluginVersions("0.3.0-alpha.1+build.1", "0.3.0-alpha.1+build.2"), 0);
  assert.equal(comparePluginVersions("0.3.0-alpha", "0.3.0-alpha.1"), -1);
  assert.equal(comparePluginVersions("0.3.0-alpha.1", "0.3.0-alpha.next"), -1);
});

// —— host 路由集成：真实分发表 + 信任围栏，pluginManager 用桩 ——

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHarness } from "./helpers/host-harness.mjs";
import { apply } from "../lib/index.js";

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
    assert.equal(manager.calls.listBundles, 2, "启动检查与 RPC 各读取一次安装列表");
  });
});

test("plugins RPC：插件在插件管理页更新后，待更新标签立即消失", async () => {
  let installed = [bundle({ name: "alpha", version: "1.0.0" })];
  const manager = managerStub({ bundles: installed });
  manager.listBundles = async () => installed;
  await withHarness({ pluginManager: manager }, async ({ call }) => {
    await call("plugins", {});
    // 等本次启动的后台检查落地。
    await new Promise((resolve) => setTimeout(resolve, 0));
    const before = await call("plugins", {});
    assert.equal(before.plugins[0].pendingVersion, "1.1.0", "检查后显示待更新");

    // 模拟用户已在插件管理页完成更新：安装版本追平待更新版本。
    installed = [bundle({ name: "alpha", version: "1.1.0" })];
    const after = await call("plugins", {});
    assert.equal(after.plugins[0].pendingVersion, undefined, "更新后标签立即消失");
    assert.equal(after.plugins[0].version, "1.1.0");
    assert.equal(manager.calls.listVersions.length, 1, "本次启动不重复请求 registry");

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

test("plugins RPC：启动检查不依赖 HUD 请求；多次调用复用待更新结果", async () => {
  const manager = managerStub({ bundles: [bundle({ name: "alpha" })] });
  await withHarness({ pluginManager: manager }, async ({ call }) => {
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(manager.calls.listVersions, ["alpha"], "打开 HUD 前已发起版本查询");
    await call("plugins", {});
    const body = await call("plugins", {});
    assert.equal(manager.calls.listVersions.length, 1);
    assert.equal(body.checking, false);
    assert.equal(body.plugins[0].pendingVersion, "1.1.0");
  });
});

test("plugins RPC：向已安装 RC 提示更高 RC，安装后独立清除各类标签", async () => {
  const installed = bundle({ name: "alpha", version: "0.3.0-rc.2" });
  const manager = managerStub({ bundles: [installed] });
  let checks = 0;
  manager.listVersions = async () => {
    checks += 1;
    return { status: "listed", installed: installed.version, versions: [
      { version: "0.3.0", bundle: true, prerelease: false },
      { version: "0.3.0-rc.3", bundle: true, prerelease: true },
    ] };
  };
  await withHarness({ pluginManager: manager }, async ({ call }) => {
    await new Promise((resolve) => setImmediate(resolve));
    const updates = async () => {
      const { pendingVersion, prereleaseVersion } = (await call("plugins")).plugins[0];
      return [pendingVersion, prereleaseVersion];
    };
    assert.deepEqual(await updates(), ["0.3.0", "0.3.0-rc.3"]);
    installed.version = "0.3.0-rc.3";
    assert.deepEqual(await updates(), ["0.3.0", undefined]);
    installed.version = "0.3.0";
    assert.deepEqual(await updates(), [undefined, undefined]);
    assert.equal(checks, 1);
  });
});

for (const rootKey of ["root", Symbol.for("cordis.root")]) {
  test(`宿主启动：${String(rootKey)} 上挂载 HUD 路由，同一宿主只检查一次`, async () => {
    const manager = managerStub({ bundles: [bundle({ name: "alpha" })] });
    const mount = (root) => {
      let onReady;
      const routes = [];
      const ctx = new Proxy({
        [rootKey]: root,
        get: () => undefined,
        effect: (fn) => fn(),
        inject: (keys, callback) => { assert.deepEqual(keys, ["pluginManager"]); onReady = callback; },
        webServer: { register: (route) => { routes.push(route.path); return () => {}; } },
      }, {
        get(target, key, receiver) {
          // 新版 Cordis 对未声明的字符串属性会抛错，不能靠 ?? 处理。
          if (key === "root" && rootKey !== "root") throw new Error('cannot get property "root" without inject');
          return Reflect.get(target, key, receiver);
        },
      });
      apply(ctx);
      assert.deepEqual(routes, ["/awesome-hud/assets", "/awesome-hud/api"]);
      return () => onReady({ get: () => manager });
    };
    const root = {};
    const ready = mount(root);
    assert.equal(manager.calls.listBundles, 0);
    ready();
    mount(root)();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(manager.calls.listBundles, 1);
    assert.deepEqual(manager.calls.listVersions, ["alpha"]);
    mount({})();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(manager.calls.listVersions, ["alpha", "alpha"]);
  });
}

test("plugins RPC：标记组合包异常与组件启动失败，组件恢复后清除标签", async () => {
  const manager = managerStub({ bundles: [
    bundle({ name: "incompatible", error: { code: "incompatible-version" } }),
    bundle({ name: "missing", availability: "missing", version: undefined, update: undefined }),
    bundle({ name: "broken", rows: [{ entryId: "broken-entry" }] }),
    bundle({ name: "healthy", rows: [{ entryId: "healthy-entry" }] }),
    bundle({ name: "disabled", enabled: false, rows: [{ entryId: "disabled-entry" }] }),
  ] });
  let phase = "failed";
  manager.listPlugins = async () => [
    { entryId: "broken-entry", fiberPhase: phase },
    { entryId: "healthy-entry", fiberPhase: "loading" },
    { entryId: "disabled-entry", fiberPhase: "failed" },
  ];
  await withHarness({ pluginManager: manager }, async ({ call }) => {
    const flagged = async () => (await call("plugins")).plugins.filter((row) => row.abnormal).map((row) => row.name);
    assert.deepEqual(await flagged(), ["broken", "incompatible", "missing"]);
    phase = "active";
    assert.deepEqual(await flagged(), ["incompatible", "missing"]);
    manager.listPlugins = async () => { throw new Error("inventory unavailable"); };
    assert.deepEqual(await flagged(), ["incompatible", "missing"]);
  });
});
