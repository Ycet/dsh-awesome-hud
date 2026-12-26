// dsh-awesome-hud — v0.27.2：插件 / MCP 模块弹窗空态 UI 回归
// 覆盖：空态组件结构（圆环图标 24px + 标题）、沿用变更文件浮窗空态样式、
// 主题变量、中英词典与使用说明、旧行式空态移除以及更新日志条目。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { clientSource as source, extractConst, extractFunction, hudClient } from "./helpers/client-harness.mjs";

test("样式：插件与 MCP 弹窗空态沿用变更文件浮窗的圆环图标与标题", () => {
  const client = hudClient();
  const css = client.styles.join("\n");
  const ruleBody = (selector) => {
    const start = css.indexOf(`${selector}{`);
    assert.ok(start >= 0, `缺少样式 ${selector}`);
    const end = css.indexOf("}", start);
    return css.slice(start + selector.length + 1, end);
  };
  const root = ruleBody(".hud-plugin-popup-card .hud-dialog-empty");
  assert.match(root, /flex:1 1 auto/, "空态占满标签页内容区，保证垂直居中");
  assert.match(root, /padding:24px 22px/, "内边距与变更文件浮窗空态一致");
  assert.match(ruleBody(".hud-plugin-popup-card .hud-dialog-empty-inner"), /margin:auto/);
  assert.match(ruleBody(".hud-plugin-popup-card .hud-dialog-empty-art"), /width:72px;height:72px/);
  const ring = ruleBody(".hud-plugin-popup-card .hud-dialog-empty-art-ring");
  assert.match(ring, /width:56px;height:56px;border-radius:50%/);
  assert.match(ring, /--dsw-alias-state-business-primary/);
  assert.match(css, /\.hud-plugin-popup-card \.hud-dialog-empty-art-ring \.hud-icon\[data-size="24"\] svg\{width:24px!important;height:24px!important\}/);
  assert.match(ruleBody(".hud-plugin-popup-card .hud-dialog-empty-title"),
    /font-size:14px;line-height:22px;font-weight:600;color:var\(--dsw-alias-label-primary\)/);
  // 空态只含图标与标题，不再带说明文字样式。
  assert.equal(css.includes(".hud-dialog-empty-hint"), false);
  // 空态样式不写死浅色 / 深色表面色，跟随宿主主题变量。
  assert.doesNotMatch(root + ring, /#[0-9a-f]{3,8}\b/i);
  // 旧的行式空态样式已移除。
  assert.equal(source.includes(".hud-plugin-popup-card .hud-usage-row{"), false);
  // 空态容器由插件与 MCP 两个模块共用。
  const moduleUses = (source.match(/renderDialogEmptyState\(\{/gu) ?? []).length;
  assert.equal(moduleUses, 4, "插件与 MCP 各有一个自定义空态和一个官方空态");
});

test("空态组件：圆环图标 24px、装饰对读屏隐藏、只渲染标题", () => {
  const react = {
    createElement: (type, props, ...children) => ({
      type: typeof type === "string" ? type : (type?.name ?? "Component"),
      props: props ?? {},
      children,
    }),
  };
  const context = vm.createContext({ react, Icon: (props) => ({ type: "Icon", props }) });
  const render = vm.runInNewContext(`${extractFunction("renderDialogEmptyState")}\nrenderDialogEmptyState;`, context);
  const tree = render({ kind: "plugins-custom", icon: "plugins", title: "暂无已安装的第三方插件" });
  assert.equal(tree.type, "div");
  assert.equal(tree.props.className, "hud-dialog-empty");
  assert.equal(tree.props["data-kind"], "plugins-custom");
  const [inner] = tree.children;
  assert.equal(inner.props.className, "hud-dialog-empty-inner");
  assert.equal(inner.children.length, 2, "空态只包含插画与标题两个子节点");
  const [art, title] = inner.children;
  assert.equal(art.props.className, "hud-dialog-empty-art");
  assert.equal(art.props["aria-hidden"], "true");
  const [ring] = art.children;
  assert.equal(ring.props.className, "hud-dialog-empty-art-ring");
  const icon = ring.children[0];
  assert.equal(icon.type, "Icon");
  assert.equal(icon.props.name, "plugins");
  assert.equal(icon.props.size, 24);
  assert.equal(title.props.className, "hud-dialog-empty-title");
  assert.deepEqual(title.children, ["暂无已安装的第三方插件"]);
});

test("词典与使用说明：空态标题中英成对且不再保留说明文案键", () => {
  const { zh, en } = hudClient().dictionaries[0];
  const keys = [
    "mcpNone", "mcpOfficialEmpty", "pluginsEmpty", "pluginsOfficialEmpty", "changelog0272DialogEmpty",
  ];
  for (const key of keys) {
    assert.equal(typeof zh[key], "string", `中文缺少 ${key}`);
    assert.equal(typeof en[key], "string", `英文缺少 ${key}`);
    assert.notEqual(zh[key], "", key);
    assert.notEqual(en[key], "", key);
  }
  for (const key of ["mcpEmptyHint", "mcpOfficialEmptyHint", "pluginsEmptyHint", "pluginsOfficialEmptyHint"]) {
    assert.equal(zh[key], undefined, `中文不应保留 ${key}`);
    assert.equal(en[key], undefined, `英文不应保留 ${key}`);
  }
  assert.match(zh.guideMcpShowList, /空列表显示图标和标题/);
  assert.match(en.guideMcpShowList, /shows an icon and title for empty lists/);
  assert.match(zh.guidePluginsShowList, /空列表显示图标和标题/);
  assert.match(en.guidePluginsShowList, /shows an icon and title for empty lists/);
});

test("更新日志：v0.27.2 收录弹窗空态 UI 调整，位于 UI调整 分组", () => {
  const entries = vm.runInNewContext(`${extractConst("CHANGELOG_ENTRIES")}\nCHANGELOG_ENTRIES;`);
  const release = entries.find((entry) => entry.version === "v0.27.2");
  assert.ok(release, "更新日志应保留 v0.27.2");
  assert.equal(release.date, "2026-12-24");
  assert.deepEqual(JSON.parse(JSON.stringify(release.groups.map((group) => [group.title, group.items]))), [
    ["changelogGroupUi", ["changelog0272DialogEmpty"]],
  ]);
});
