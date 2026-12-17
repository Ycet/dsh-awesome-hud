import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { extractFunction, hudClient, nodes } from "./helpers/client-harness.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

async function clientSource() {
  return readFile(join(root, "lib/client.js"), "utf8");
}

test("A 方案：让位只向宿主声明 --dsh-chat-end-reserve，不再改写正文 margin 与内容宽度", async () => {
  const source = await clientSource();

  // 官方契约：ConversationRoot 的 scrollBody 读这个变量并自行 pad，正文与输入框一起移动。
  assert.match(source, /function hudPanelReserveWidth\(style = "card"\) \{\s*return PANEL_WIDTH \+ \(style === "sidebar" \? 40 : HUD_PANEL_GAP \+ 40\);/);
  assert.match(source, /const reservePx = hudPanelReserveWidth\(panelStyle\);/);
  assert.match(source, /body\.style\.setProperty\("--dsh-chat-end-reserve", reserveValue\);/);
  assert.match(source, /rememberInlineOriginal\(body, "--dsh-chat-end-reserve"\);/);

  // 根因回归：覆盖 --dsh-chat-content-width 会把官方停靠探针挤成 0，官方浮层化并自动收起。
  assert.doesNotMatch(source, /conversationBody\.style\.setProperty\("--dsh-chat-content-width"/);
  assert.doesNotMatch(source, /target\.style\.setProperty\(prop, margin\)/);

  // 旧机制的函数可以保留作历史参考，但不得再被调用。
  assert.doesNotMatch(source, /applyScrollPushTo\(/);
  assert.doesNotMatch(source, /applyComposerPushTo\(/);
  assert.doesNotMatch(source, /syncTurnNavigation\(/);
});

test("A 方案：预留增减沿用官方 160ms 曲线", async () => {
  const source = await clientSource();

  // 官方 scrollBody 由 :has([data-session-panel-moving]) 提供同一过渡；插件改用内联 transition。
  assert.match(source, /scroll\.style\.setProperty\("transition", "padding-inline-end 160ms cubic-bezier\(0\.4, 0, 0\.2, 1\)"\)/);
  assert.match(source, /const HUD_PANEL_ANIM_MS = 160;/);
});

test("预留写入/还原：只还原「当前值仍是自己写入值」的属性", () => {
  const context = vm.createContext({ WeakMap, Map });
  vm.runInContext(`const inlinePushOriginals = new WeakMap();\n${extractFunction("rememberInlineOriginal")}\n${extractFunction("restoreInlinePush")}`, context);

  const createStyle = (initial = {}) => {
    const values = new Map(Object.entries(initial));
    return {
      getPropertyValue: (property) => values.get(property) ?? "",
      getPropertyPriority: () => "",
      setProperty: (property, value) => { values.set(property, String(value)); },
      removeProperty: (property) => { values.delete(property); },
      peek: (property) => values.get(property) ?? "",
    };
  };

  // 宿主原本没有该变量：写入后还原应移除。
  const body = { style: createStyle() };
  context.rememberInlineOriginal(body, "--dsh-chat-end-reserve");
  body.style.setProperty("--dsh-chat-end-reserve", "308px");
  context.restoreInlinePush(body, new Map([["--dsh-chat-end-reserve", "308px"]]));
  assert.equal(body.style.peek("--dsh-chat-end-reserve"), "", "还原为未设置");

  // 宿主已有原值时还原原值，而不是清空。
  const host = { style: createStyle({ "--dsh-chat-end-reserve": "120px" }) };
  context.rememberInlineOriginal(host, "--dsh-chat-end-reserve");
  host.style.setProperty("--dsh-chat-end-reserve", "308px");
  context.restoreInlinePush(host, new Map([["--dsh-chat-end-reserve", "308px"]]));
  assert.equal(host.style.peek("--dsh-chat-end-reserve"), "120px");

  // 值已被他人改过时不动。
  const changed = { style: createStyle() };
  context.rememberInlineOriginal(changed, "--dsh-chat-end-reserve");
  changed.style.setProperty("--dsh-chat-end-reserve", "308px");
  changed.style.setProperty("--dsh-chat-end-reserve", "400px");
  context.restoreInlinePush(changed, new Map([["--dsh-chat-end-reserve", "308px"]]));
  assert.equal(changed.style.peek("--dsh-chat-end-reserve"), "400px");
});

test("宿主重建正文节点后补写预留", async () => {
  const source = await clientSource();

  assert.match(source, /const reconcile = \(\) => \{/);
  assert.match(source, /conversationBody = resolveConversationBody\(scrollEl\);/);
  assert.match(source, /if \(useReserve\) \{\s*applyReserve\(conversationBody, scrollEl\);\s*applyWidthGuard\(\);\s*\}/);
  // 切会话/整页重渲染后，body 节点会重建，观察器必须触发补写。
  assert.match(source, /domObserver\?\.observe\(document\.body, \{ childList: true, subtree: true, attributes: true, attributeFilter: \["hidden"\] \}\);/);
});

test("卡片样式进退场动画与官方一致：160ms、translateX(8px)、data-state 标记", async () => {
  const source = await clientSource();

  assert.match(source, /"data-state": closing \? "closing" : "open",/);
  assert.match(source, /transform: "translateX\(8px\)"/);
  assert.match(source, /duration: HUD_PANEL_ANIM_MS, easing: "cubic-bezier\(0\.4, 0, 0\.2, 1\)"/);
  assert.match(source, /if \(!closing\) return undefined;/);
});

for (const style of ["card", "sidebar"]) {
  test(`HUD 在退场卸载前恢复展开时应立即可见（${style}）`, () => {
    const client = hudClient({
      current: "chat",
      storage: { "dsh-awesome-hud:panel": JSON.stringify({ style, chatOpen: true }) },
    });
    const panel = nodes(client.root()).find(node => node.type?.name === "HudPanel");
    const closingPanel = panel.type({ ...panel.props, closing: true });
    assert.equal(closingPanel.props["data-style"], style);
    assert.equal(closingPanel.props["data-state"], "closing");

    // 模拟动画已经播完，但页面恢复时先撤销退场、同一个 DOM 节点尚未卸载。
    let opacity = 1;
    closingPanel.props.ref.current = {
      animate(keyframes, options) {
        if (options.fill === "forwards") opacity = keyframes.at(-1).opacity;
        return { cancel: () => { opacity = 1; } };
      },
    };
    const exitEffect = client.effects.find(effect => String(effect).includes('fill: "forwards"'));
    const cleanup = exitEffect();
    assert.equal(opacity, 0, "退场结束后应保持透明，直到卸载或重新打开");

    cleanup?.();
    assert.equal(opacity, 1, "恢复展开时应撤掉退场动画，避免状态已打开但面板仍透明");
  });
}

test("resolveConversationBody：新版多一层包装时仍命中真实正文容器", () => {
  const context = vm.createContext({});
  vm.runInContext(extractFunction("resolveConversationBody"), context);

  const bodyEl = { id: "body", parentElement: null };
  const wrapper = { id: "slotWrapper", parentElement: bodyEl };
  const layer = { id: "layer", parentElement: wrapper };
  // 新版：scroll 的父节点是包装层，真正的正文容器在两层之上。
  const scrollNew = { id: "scroll", parentElement: layer, closest: sel => (sel === "[data-conversation-content]" ? bodyEl : null) };
  assert.equal(context.resolveConversationBody(scrollNew).id, "body", "必须向上命中最外层正文容器");

  // 旧版：父节点本身就是正文容器（属性在父节点上），结果一致。
  const bodyOld = { id: "bodyOld", parentElement: null };
  const scrollOld = { id: "scrollOld", parentElement: bodyOld, closest: sel => (sel === "[data-conversation-content]" ? bodyOld : null) };
  assert.equal(context.resolveConversationBody(scrollOld).id, "bodyOld");

  // 宿主改名：closest 找不到时退回 parentElement（保持既有行为，不完全失效）。
  const fallbackParent = { id: "fallbackParent", parentElement: null };
  const scrollFallback = { id: "scrollF", parentElement: fallbackParent, closest: () => null };
  assert.equal(context.resolveConversationBody(scrollFallback).id, "fallbackParent");

  // 空输入。
  assert.equal(context.resolveConversationBody(null), null);
  assert.equal(context.resolveConversationBody(undefined), null);
});

test("设置跳转失败必须带出真实原因，且菜单项缺失不得抛 TypeError（v0.16.1）", async () => {
  const source = await clientSource();

  // 旧实现 `.catch(() => toast(t("settingsOpenFailed")))` 把异常整个丢弃，
  // 导致「卡在哪一步」的诊断信息从未被展示过。
  assert.doesNotMatch(source, /\.catch\(\(\) => toast\(t\("settingsOpenFailed"\)\)\)/);
  assert.match(source, /\.catch\(\(error\) => \{/);
  assert.match(source, /console\.warn\("\[dsh-awesome-hud\] openSettingsAccount failed:", error\);/);
  // toast 优先展示真实原因，仅当原因缺失时才回退到通用文案。
  assert.match(source, /toast\(detail === "" \|\| detail === t\("settingsOpenFailed"\) \? t\("settingsOpenFailed"\) : detail\)/);

  // menuItem 为 null 时直接 .click() 会抛 TypeError 并被转成「无法打开账户设置」，掩盖真因。
  assert.doesNotMatch(source, /if \(settingsDialog\(\) === null\) menuItem\.click\(\);/);
  assert.match(source, /if \(menuItem === null\) throw new Error\(`\$\{t\("settingsOpenFailed"\)\} \(settings-menu-missing\)`\);/);

  // 三个等待步骤各自带上可区分的失败标记。
  assert.match(source, /"settings-menu"\)/);
  assert.match(source, /"settings-dialog"\)/);
  assert.match(source, /"account-section"\)/);
});

test("菜单查找遍历全部 [role=menu]，且修复必须可运行（v0.16.1 回归）", async () => {
  const source = await clientSource();

  // 桌面端会话右键菜单、模型选择菜单也带 role="menu"；只取第一个会误命中，
  // 在里面找不到「设置」后超时报 (settings-menu)——用户截图正是这个现象。
  // 注意：注释里保留了旧写法作为说明，因此只在「可执行代码」范围内断言。
  const codeOnly = source.split("\n")
    .filter(line => !/^\s*(\*|\/\/)/.test(line))
    .join("\n");
  assert.doesNotMatch(codeOnly, /document\.querySelector\(['"]\[role="menu"\]['"]\)/, "不得只取第一个菜单");
  assert.match(source, /const findMenuItemAnywhere = \(pattern\) => \{/);
  assert.match(source, /for \(const menu of Array\.from\(document\.querySelectorAll\('\[role="menu"\]'\)\)\) \{/);
  // 必须遍历到命中为止，而不是只看第一个。
  assert.match(source, /if \(hit !== null\) return hit;/);

  // 作用域约束：findMenuItemAnywhere 依赖 findButton，两者必须同处于
  // openSettingsAccount 的 async 闭包内。曾把前者放到闭包外，运行时抛
  // ReferenceError: findButton is not defined，而静态断言全部通过。
  const fnStart = source.indexOf("function openSettingsAccount(target)");
  assert.ok(fnStart > 0, "定位不到 openSettingsAccount");
  const findButtonIdx = source.indexOf("const findButton = (scope, pattern) =>", fnStart);
  const helperIdx = source.indexOf("const findMenuItemAnywhere = (pattern) => {", fnStart);
  assert.ok(findButtonIdx > 0 && helperIdx > 0, "两个辅助函数都应在 openSettingsAccount 内");
  assert.ok(findButtonIdx < helperIdx, "findButton 必须先于 findMenuItemAnywhere 定义");
});

test("findMenuItemAnywhere 在多菜单场景下只命中含目标文案的那个", async () => {
  // 直接抽出源码里的真实实现来跑，避免「测试里另写一份」而掩盖真实实现的问题。
  // （上一版就是因为另写桩 + const 提升导致 menus 未初始化，误判为未命中。）
  const source = await clientSource();
  const normSrc = extractFunction("normalizedControlText");
  const helperStart = source.indexOf("const findMenuItemAnywhere = (pattern) => {");
  assert.ok(helperStart > 0, "定位不到 findMenuItemAnywhere");
  const helperEnd = source.indexOf("\n\t\t\t\t\t};", helperStart);
  const helperSrc = source.slice(helperStart, helperEnd + "\n\t\t\t\t\t};".length);

  const makeNode = (text) => ({
    textContent: text,
    cloneNode() { return makeNode(text); },
    querySelectorAll: () => [],
  });
  const makeMenu = (texts) => ({ querySelectorAll: () => texts.map(makeNode) });

  const run = (menus) => {
    const context = vm.createContext({ document: { querySelectorAll: () => menus } });
    vm.runInContext(
      `${normSrc}
       const findButton = (scope, pattern) => Array.from(scope?.querySelectorAll("button, [role=menuitem]") ?? [])
         .find(node => pattern.test(normalizedControlText(node))) ?? null;
       ${helperSrc}
       this.hit = findMenuItemAnywhere(/^(设置|Settings)$/i);`,
      context,
    );
    return context.hit;
  };

  // 第一个菜单是会话右键菜单（不含「设置」），第二个才是账号菜单 —— 必须跳过前者。
  const hit = run([makeMenu(["置顶会话", "重命名", "分叉会话"]), makeMenu(["设置", "意见反馈"])]);
  assert.notEqual(hit, null, "必须跳过会话菜单并在账号菜单里命中");
  assert.equal(hit.textContent, "设置");

  // 带 aria-hidden 快捷键字形的「设置⌥⌘,」也应命中（归一化会剥离快捷键）。
  const hitWithShortcut = run([makeMenu(["置顶会话"]), makeMenu(["设置\u2325\u2318,", "意见反馈"])]);
  assert.notEqual(hitWithShortcut, null, "带快捷键字形的设置项也必须命中");

  // 全部菜单都不含目标时返回 null（由调用方走触发器分支），而不是抛错。
  assert.equal(run([makeMenu(["置顶会话"])]), null);
});
