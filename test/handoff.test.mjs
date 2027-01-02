// dsh-awesome-hud — v0.21.2：上下文「交接」（fork 子代理生成交接文档）
//
// 覆盖点：
//   1. 内置提示词：用户给定原文逐字保留 + 末尾语言要求；
//   2. 宿主 handoff 接口：provider=fork、delivery=caller、parent 是恰好存活的 Agent、
//      maxDepth 取自 resolveMaxDepth、label 收敛；
//   3. 失败分流：无存活 agent → 404、子代理服务缺失 → 503、fork 提供者缺失 → 503、
//      宿主拒绝（并发/深度上限）→ 409；
//   4. 路由白名单收录 handoff；
//   5. 客户端：「压缩」改为拆分按钮（文字区 + 分隔线 + 下拉图标）、菜单项「交接」、
//      运行中两半一起禁用、成功/失败提示文案中英齐备。
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import { apply, formatStyledDate, HANDOFF_PROMPT, HANDOFF_PROMPT_LINES, HANDOFF_PROMPT_LANGUAGE, HANDOFF_SUFFIX_EN, HANDOFF_SUFFIX_ZH, handoffSuffixOf, sortHandoffDocuments } from "../lib/index.js";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";
import { extractFunction, clientSource, hudClient, nodes, moduleOf } from "./helpers/client-harness.mjs";

const hostSource = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");

/**
 * 用户给定的交接提示词原文（测试内独立抄写，避免与实现共用同一份串导致「改坏了也通过」）。
 * 六段原文 + 静默约束和语言要求。
 */
const SPEC_PROMPT_LINES = [
  "Compact the current conversation into a handoff document for another agent to pick up.",
  "Write a handoff document that summarizes the current conversation so that a new agent can continue the work. Save it to the `docs/handoff/` folder in the root of the current workspace.",
  "Include a \"Suggested Skills\" section in the document that lists the skills the next agent should call using the Skill tool.",
  "Do not repeat content already captured in other artifacts (specifications, plans, ADRs, issues, commits, diffs). Reference them by path or URL.",
  "Redact any sensitive information, such as API keys, passwords, or personally identifiable information.",
  "If the user passes parameters, treat them as a description of what the next session will focus on, and adjust the document accordingly.",
];

/** 真实 host 路由 + 假 agents / subagents 服务。 */
function createHarness(options = {}) {
  const {
    hasAgent = true,
    subagentsMissing = false,
    noFork = false,
    activationError = null,
    catalog = [],
    maxDepth = 2,
  } = options;
  const captured = [];
  const routes = [];
  const agent = { id: "fixture", session: { snapshotEvents: () => catalog } };
  const services = {
    workspaceRegistry: options.workspaceRegistry,
    sessions: { get: (id) => (id === "fixture" ? { header: { cwd: options.cwd ?? "/workspace" } } : undefined) },
    agents: { get: (id) => (hasAgent && id === "fixture" ? agent : options.children?.get(id)) },
  };
  if (!subagentsMissing) {
    services.subagents = {
      getProvider: (name) => (name === "fork" && !noFork ? { name: "fork" } : undefined),
      // null = 服务未给出上限（真实 DSH 的 resolveMaxDepth 可能返回 undefined）
      resolveMaxDepth: () => (maxDepth === null ? undefined : maxDepth),
      startActivation: async (spec) => {
        captured.push(spec);
        const error = typeof activationError === "function" ? activationError(spec) : activationError;
        if (error !== null) throw error;
        if (options.start) return options.start(spec);
        return { childId: "child-1", name: "handoff", result: Promise.resolve({}) };
      },
    };
  }
  const ctx = {
    on: options.on,
    get: (name) => services[name],
    effect: (fn) => fn(),
    webServer: { register: (route) => { routes.push(route); return () => {}; } },
  };
  apply(ctx, { modules: { get: () => ({}) }, usage: { get: () => ({}) } });
  const api = routes.find((route) => route.path === "/awesome-hud/api").handler;
  const call = async (endpoint, body = { sessionId: "fixture" }) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))]);
    Object.assign(req, { method: "POST", url: `/awesome-hud/api/${endpoint}`, headers: { host: "127.0.0.1:1234" } });
    let status;
    let result;
    await api(req, { writeHead: (code) => { status = code; }, end: (data) => { result = JSON.parse(data); } });
    return { status, ...result };
  };
  return { call, captured, agent };
}

test("内置提示词：用户原文逐字保留，末尾追加语言要求", () => {
  assert.equal(HANDOFF_PROMPT_LINES.length, SPEC_PROMPT_LINES.length + 3);
  for (let index = 0; index < SPEC_PROMPT_LINES.length; index += 1) {
    assert.equal(HANDOFF_PROMPT_LINES[index], SPEC_PROMPT_LINES[index], `第 ${index + 1} 段必须与原文一致`);
  }
  const naming = HANDOFF_PROMPT_LINES.at(-3);
  assert.ok(naming.includes("docs/handoff/YYMMDD-<topic>-交接文档.md"));
  assert.match(naming, /actual handoff content/);
  assert.match(naming, /Never overwrite/);
  const silent = HANDOFF_PROMPT_LINES.at(-2);
  assert.match(silent, /Do not use send_message or session_send_message/);
  assert.equal(HANDOFF_PROMPT_LINES.at(-1), HANDOFF_PROMPT_LANGUAGE);
  assert.equal(HANDOFF_PROMPT_LANGUAGE, "Write the document in the primary language of this conversation.");
  // 段落之间空一行，整体以最后一段结尾（不额外加空行）
  assert.equal(HANDOFF_PROMPT, [...SPEC_PROMPT_LINES, naming, silent, HANDOFF_PROMPT_LANGUAGE].join("\n\n"));
  assert.equal(HANDOFF_PROMPT.endsWith(LANGUAGE_TAIL()), true);
});

/** 提示词末尾不得有换行/空白。 */
function LANGUAGE_TAIL() {
  return HANDOFF_PROMPT_LANGUAGE;
}

test("交接文件名后缀按界面语言选择：中文回退，英文使用 handoff-document", () => {
  assert.equal(HANDOFF_SUFFIX_ZH, "交接文档");
  assert.equal(HANDOFF_SUFFIX_EN, "handoff-document");
  for (const language of ["zh-CN", "zh", "zh-Hans", "", undefined, null]) {
    assert.equal(handoffSuffixOf(language), HANDOFF_SUFFIX_ZH, String(language));
  }
  for (const language of ["en", "en-US", "EN-us", "ja-JP"]) {
    assert.equal(handoffSuffixOf(language), HANDOFF_SUFFIX_EN, language);
  }
});

test("宿主 handoff：按界面语言生成提示词中的文件名后缀", async () => {
  const date = formatStyledDate(new Date());
  const zh = createHarness();
  assert.equal((await zh.call("handoff", { sessionId: "fixture", label: "交接文档", language: "zh-CN" })).status, 200);
  assert.ok(zh.captured[0].prompt[0].text.includes(`docs/handoff/${date}-<topic>-交接文档.md`));
  assert.ok(!zh.captured[0].prompt[0].text.includes("handoff-document.md"));
  const en = createHarness();
  assert.equal((await en.call("handoff", { sessionId: "fixture", label: "Handoff document", language: "en-US" })).status, 200);
  assert.ok(en.captured[0].prompt[0].text.includes(`docs/handoff/${date}-<topic>-handoff-document.md`));
  assert.ok(en.captured[0].prompt[0].text.includes("before -handoff-document.md"));
  assert.ok(!en.captured[0].prompt[0].text.includes("交接文档.md"));
  const legacy = createHarness();
  assert.equal((await legacy.call("handoff")).status, 200);
  assert.ok(legacy.captured[0].prompt[0].text.includes(`docs/handoff/${date}-<topic>-交接文档.md`), "旧客户端未传 language 时保持中文后缀");
});


test("宿主 handoff：引导提示词追加在基础提示词之后，日期替换不作用于引导", async () => {
  const date = formatStyledDate(new Date());
  const harness = createHarness();
  const response = await harness.call("handoff", { sessionId: "fixture", label: "交接文档", language: "zh-CN", guidance: "  重点推进 0.30.0\r\n保留 YYMMDD 原样  " });
  assert.equal(response.status, 200, JSON.stringify(response));
  const base = HANDOFF_PROMPT.replace("YYMMDD", date);
  const text = harness.captured[0].prompt[0].text;
  assert.ok(text.startsWith(`${base}\n\n`), "引导必须追加在完整基础提示词之后");
  assert.ok(text.includes("本次交接的用户引导"));
  assert.ok(text.endsWith("重点推进 0.30.0\n保留 YYMMDD 原样"), "引导统一换行并去掉首尾空白");
  assert.equal(text.split("YYMMDD").length - 1, 1, "引导中的 YYMMDD 保留原样");
});

test("宿主 handoff：缺省、空白或非法引导只发送基础提示词", async () => {
  const date = formatStyledDate(new Date());
  const base = HANDOFF_PROMPT.replace("YYMMDD", date);
  for (const guidance of [undefined, null, "", "   \r\n\t ", 123, {}]) {
    const harness = createHarness();
    const body = { sessionId: "fixture", label: "交接文档", language: "zh-CN" };
    if (guidance !== undefined) body.guidance = guidance;
    const response = await harness.call("handoff", body);
    assert.equal(response.status, 200, `引导 ${String(guidance)} 应成功`);
    assert.equal(harness.captured[0].prompt[0].text, base, `引导 ${String(guidance)} 不应追加内容`);
  }
});

test("宿主 handoff：自定义提示词与英文引导标题生效，超长引导截断到上限", async () => {
  const date = formatStyledDate(new Date());
  const harness = createHarness();
  try {
    await harness.call("handoff/prompt", { target: "handoff", prompt: "CUSTOM YYMMDD", language: "en-US" });
    const response = await harness.call("handoff", { sessionId: "fixture", label: "Handoff document", language: "en-US", guidance: "focus YYMMDD" });
    assert.equal(response.status, 200, JSON.stringify(response));
    const text = harness.captured[0].prompt[0].text;
    assert.ok(text.startsWith(`CUSTOM ${date}\n\nUser guidance for this handoff`));
    assert.ok(text.endsWith("\nfocus YYMMDD"), "引导中的 YYMMDD 不被替换");
  } finally {
    await harness.call("handoff/prompt", { target: "handoff", prompt: "", language: "en-US" });
  }
  const long = "x".repeat(20005);
  const capped = createHarness();
  const result = await capped.call("handoff", { sessionId: "fixture", label: "交接文档", language: "zh-CN", guidance: long });
  assert.equal(result.status, 200, JSON.stringify(result));
  const prompt = capped.captured[0].prompt[0].text;
  assert.ok(prompt.endsWith("x".repeat(20000)), "引导截断到 20000 字符");
  assert.equal(prompt.endsWith("x".repeat(20001)), false);
});
test("宿主 handoff：以 fork 子代理静默生成交接文档", async () => {
  const harness = createHarness();
  const response = await harness.call("handoff", { sessionId: "fixture", label: "交接文档" });
  assert.equal(response.status, 200, JSON.stringify(response));
  assert.equal(response.ok, true);
  assert.equal(response.subagentId, "child-1");
  assert.equal(harness.captured.length, 1);
  const spec = harness.captured[0];
  assert.equal(spec.provider, "fork");
  // 静默完成：delivery=caller（不回传主会话）
  assert.equal(spec.delivery, "caller");
  assert.equal(spec.label, "交接文档");
  // parent 必须是恰好存活的同一个 Agent 对象。
  // v0.21.2 修复：DSH 0.2.2-rc.3 桌面端内置的 startActivation 读**扁平**字段（spec.parent），
  // 新版布局读 spec.request；插件两种形状同时带上，这里两者都要校验。
  for (const shape of [spec, spec.request]) {
    assert.equal(shape.name, "handoff-docs-create-1");
    assert.equal(shape.parent, harness.agent, "parent 必须是同一个 Agent 对象");
    assert.equal(shape.prompt.length, 1);
    assert.equal(shape.prompt[0].type, "text");
    assert.equal(shape.prompt[0].text, HANDOFF_PROMPT.replace("YYMMDD", formatStyledDate(new Date())));
    assert.equal(shape.maxDepth, 2);
  }
  assert.ok(spec.signal !== undefined, "必须传 AbortSignal");
});

test("交接子代理沿用父会话已有的交接任务编号", async () => {
  const harness = createHarness({
    catalog: [
      { type: "subagent/catalog", data: { name: "agent-10" } },
      { type: "subagent/catalog", data: { name: "handoff-docs-create-3" } },
    ],
  });
  const response = await harness.call("handoff");
  assert.equal(response.status, 200);
  assert.equal(harness.captured[0].name, "handoff-docs-create-4");
  assert.equal(harness.captured[0].request.name, "handoff-docs-create-4");
});

test("交接名称与另一条任务的预留冲突时尝试下一序号", async () => {
  const harness = createHarness({
    activationError: ({ name }) => name === "handoff-docs-create-1"
      ? Object.assign(new Error("name already reserved"), { code: "DUPLICATE_AGENT_NAME" })
      : null,
  });
  assert.equal((await harness.call("handoff")).status, 200);
  assert.deepEqual(harness.captured.map((spec) => spec.name), ["handoff-docs-create-1", "handoff-docs-create-2"]);
});

test("宿主 handoff：label 缺省/超长回退英文默认值，maxDepth 缺失时不传", async () => {
  const harness = createHarness({ maxDepth: null });
  const response = await harness.call("handoff", { sessionId: "fixture", label: "" });
  assert.equal(response.status, 200, JSON.stringify(response));
  assert.equal(harness.captured[0].label, "Handoff");
  const captured = harness.captured[0];
  assert.equal("maxDepth" in captured, false, "扁平形状：未给值时不得传 maxDepth");
  assert.equal("maxDepth" in captured.request, false, "嵌套形状：未给值时不得传 maxDepth");
});

test("宿主 handoff 失败分流：无存活 agent / 服务缺失 / 无 fork / 宿主拒绝", async () => {
  const noAgent = createHarness({ hasAgent: false });
  const missingAgent = await noAgent.call("handoff");
  assert.equal(missingAgent.status, 404);
  assert.equal(missingAgent.code, "missing");
  assert.equal(noAgent.captured.length, 0);

  const noService = createHarness({ subagentsMissing: true });
  const missingService = await noService.call("handoff");
  assert.equal(missingService.status, 503);
  assert.equal(missingService.code, "unavailable");

  const noFork = createHarness({ noFork: true });
  const unsupported = await noFork.call("handoff");
  assert.equal(unsupported.status, 503);
  assert.equal(unsupported.code, "unsupported");
  assert.equal(noFork.captured.length, 0);

  const rejected = createHarness({ activationError: Object.assign(new Error("too many subagents"), { code: "subagent/limit" }) });
  const limited = await rejected.call("handoff");
  assert.equal(limited.status, 409);
  assert.equal(limited.code, "subagent/limit");
  assert.match(limited.error, /too many subagents/);

  // 缺少合法会话 id
  const bad = await createHarness().call("handoff", {});
  assert.equal(bad.status, 400);
});

test("宿主：handoff 已进入路由方法白名单与接口注释表", () => {
  assert.match(hostSource, /async "handoff"\(/);
  assert.match(hostSource, /\/\/        handoff     → \{ok, subagentId, handoffSubagentIds\}/);
  assert.match(hostSource, /\/\/        subagents   → \{entries:\[\{id,mode,activity,depth,parentId,label\?\}\], handoffSubagentIds:\[\.\.\.\]\}/);
});

test("客户端：压缩按钮改为拆分按钮，左半压缩右半下拉", () => {
  const client = hudClient({
    state: { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2, displayTitle: "Session A" } } },
    current: "sess",
    workspaces: [{ workspaceId: "w1", path: "/work/session", title: "Session", updatedAt: 2, sessionIds: ["sess"] }],
  });
  const panel = client.panel();
  const context = moduleOf(panel, "ContextModule");
  assert.ok(context !== undefined, "上下文模块必须渲染");
  const tree = context.type(context.props);
  const split = nodes(tree).find((node) => node.props?.className === "hud-split");
  assert.ok(split !== undefined, "必须出现拆分按钮容器");
  const halves = nodes(split).filter((node) => node.type === "button");
  assert.equal(halves.length, 2, "拆分按钮由文字区与下拉区两个按钮组成");
  assert.equal(halves[0].props.className, "hud-split-main");
  assert.equal(halves[0].children[0], "contextCompress", "左半是「压缩」文字");
  assert.equal(halves[1].props.className, "hud-split-toggle");
  assert.equal(halves[1].props["aria-haspopup"], "menu");
  assert.equal(halves[1].props["aria-expanded"], false);
  assert.equal(halves[1].props["aria-label"], "contextHandoffMenu");
  // 中间有 1px 分隔线
  assert.ok(nodes(split).some((node) => node.props?.className === "hud-split-divider" && node.props?.["aria-hidden"] === "true"));
  // 旧的整块 hud-btn-small 已被替换
  assert.equal(nodes(tree).some((node) => node.props?.className === "hud-btn-small"), false);
});

test("客户端：会话运行中两个半边一起禁用（与压缩同口径）", () => {
  const client = hudClient({
    state: { current: "sess", byId: { sess: { cwd: "/work/session", updatedAt: 2, displayTitle: "Session A", running: true } } },
    current: "sess",
    workspaces: [{ workspaceId: "w1", path: "/work/session", title: "Session", updatedAt: 2, sessionIds: ["sess"] }],
  });
  const context = moduleOf(client.panel(), "ContextModule");
  const tree = context.type({ ...context.props, running: true });
  const halves = nodes(tree).filter((node) => node.type === "button" && String(node.props?.className ?? "").startsWith("hud-split-"));
  assert.equal(halves.length, 2);
  for (const half of halves) assert.equal(half.props.disabled, true, `${half.props.className} 必须禁用`);
});

test("客户端接线：菜单项「交接」调用 handoff 接口并给成功/失败提示", () => {
  // 菜单项：标签 contextHandoff、run 先打开引导弹窗，锚定在下拉按钮下方（右侧对齐）
  assert.ok(clientSource.includes('label: t("contextHandoff"), icon: { asset: "list-pen" }, run: openHandoffDialog'));
  assert.ok(clientSource.includes('label: t("handoffRead"), icon: { asset: "at" }'));
  assert.match(clientSource, /const toggleHandoffMenu = \(event\) => \{/);
  // v0.29.0：弹窗发送时仅在有引导文本时附带 guidance 字段。
  assert.match(clientSource, /const guidance = handoffGuidance\.trim\(\);/);
  assert.match(clientSource, /const payload = \{ sessionId: targetSession, label: t\("handoffLabel"\), language: handoffLanguage, \.\.\.\(guidance === "" \? \{\} : \{ guidance \}\) \};/);
  // v0.25.2：点击即通知父级乐观显示，成功与失败都必须 settle 清除乐观标记。
  assert.match(clientSource, /props\.onHandoffStart\?\.\(targetSession\);/);
  assert.match(clientSource, /const started = await call\("handoff", payload\);/);
  assert.match(clientSource, /let handoffLanguage = "zh-CN";/);
  assert.match(clientSource, /ctx\.locale\?\.getSnapshot\?\.\(\)\.active/);
  assert.match(clientSource, /props\.onHandoffSettled\?\.\(targetSession, started \?\? \{\}\);/);
  assert.match(clientSource, /props\.onHandoffSettled\?\.\(targetSession, null\);/);
  assert.match(clientSource, /toast\(t\("handoffStarted"\), "success"\);/);
  assert.match(clientSource, /toast\(interpolate\(t\("handoffFailed"\), \{ detail: error\?\.message \?\? String\(error\) \}\), "error"\);/);
  // 宿主错误码映射成本地化文案（缺失 agent / 无 fork 提供者），其余原样展示
  assert.match(clientSource, /if \(code === "missing"\) toast\(t\("handoffNoAgent"\), "error"\);/);
  assert.match(clientSource, /else if \(code === "unsupported"\) toast\(t\("handoffUnsupported"\), "error"\);/);
  // 运行中禁用：disabled 同时覆盖压缩中 / 运行中 / 交接请求中
  assert.match(clientSource, /const disabled = compacting \|\| props\.running \|\| handoffBusy;/);
  // 下拉菜单复用官方圆角菜单（portal 到 body，不受面板裁切）
  assert.match(clientSource, /handoffMenu === null \? null : react\.createElement\(HudMenu, \{/);
  // 菜单宽度至少容纳二级菜单入口：打开时实测按钮宽度写进状态，菜单直接用该值
  assert.match(clientSource, /const splitRef = react\.useRef\(null\);/);
  assert.match(clientSource, /x: Math\.max\(8, Math\.round\(rect\.right - width\)\),/);
  assert.match(clientSource, /width: handoffMenu\.width,/);
  assert.doesNotMatch(clientSource, /width: 168,/);
  // 拆分按钮样式：两个半边共用圆角胶囊，中间 1px 分隔线
  assert.match(clientSource, /\.hud-split\{flex:none;display:inline-flex;align-items:stretch;box-sizing:border-box;border:1px solid var\(--dsw-alias-border-l2\);border-radius:8px;/);
  assert.match(clientSource, /\.hud-split-divider\{flex:none;width:1px;background:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 14%,transparent\)\}/);
});

test("客户端文案：交接相关键中英齐备", () => {
  const client = hudClient();
  const [dicts] = client.dictionaries;
  for (const ns of ["zh", "en"]) {
    for (const key of ["contextHandoffMenu", "contextHandoff", "handoffLabel", "handoffStarted", "handoffFailed", "handoffNoAgent", "handoffUnsupported"]) {
      assert.equal(typeof dicts[ns][key], "string", `${ns}.${key} 必须是字符串`);
      assert.ok(dicts[ns][key].length > 0, `${ns}.${key} 不能为空`);
    }
  }
  assert.equal(dicts.zh.contextHandoff, "交接");
  assert.equal(dicts.en.contextHandoff, "Handoff");
  assert.equal(dicts.zh.handoffLabel, "交接文档");
  assert.equal(dicts.en.handoffLabel, "Handoff document");
});

// 模拟 fork 在 startActivation 返回之前就执行工具，消息只写入测试收件箱。
function silentFixture({ legacy = false, fail = false } = {}) {
  const created = new Set();
  const intents = new Set();
  const children = new Map();
  const inbox = [];
  const pending = Promise.withResolvers();
  function child(id) {
    const denied = new Set();
    const guards = new Set();
    const tools = {
      restrict({ deny }) {
        for (const name of deny) denied.add(name);
        return () => denied.clear();
      },
      guard(fn) { guards.add(fn); return () => guards.delete(fn); },
    };
    const agent = { id, ctx: { get: key => key === "tools" ? tools : undefined }, denied, guards };
    children.set(id, agent);
    return agent;
  }
  function dispatch(agent, name, cached = false) {
    if (!cached && agent.denied.has(name)) return false;
    const exec = { name, agent, arguments: { agent: "lead", message: "交接文档已写入" } };
    if (Array.from(agent.guards).some(fn => fn(exec) !== undefined)) return false;
    if (name === "send_message" || name === "session_send_message") inbox.push([agent.id, name]);
    return true;
  }
  const sibling = child("ordinary");
  const host = createHarness({
    children,
    on(name, fn) {
      if (name === "fs/write-intent") { intents.add(fn); return () => intents.delete(fn); }
      if (name === "agent/created") created.add(fn);
      return () => created.delete(fn);
    },
    start(spec) {
      const agent = child(legacy ? "legacy" : spec.childId ?? "assigned");
      for (const fn of created) fn({ agent: sibling });
      for (const fn of created) fn({ agent });
      if (!legacy) dispatch(agent, "send_message");
      if (fail) throw new Error("启动失败");
      return { childId: agent.id, result: pending.promise };
    },
  });
  return { ...host, pending, inbox, children, dispatch, sibling, created, intents };
}

test("交接子代理写文档时不能主动发消息唤醒主会话，普通子代理不受影响", async () => {
  const h = silentFixture();
  const response = await h.call("handoff");
  assert.equal(response.status, 200);
  assert.equal(h.created.size, 0, "启动结束后移除创建监听");
  assert.deepEqual(h.inbox, [], "子代理启动阶段不应唤醒主会话");
  const child = h.children.get(response.subagentId);
  assert.equal(h.captured[0].delivery, "caller");
  assert.equal(h.dispatch(child, "read"), true);
  for (const name of ["send_message", "session_send_message"]) {
    assert.ok(child.denied.has(name));
    assert.equal(h.dispatch(child, name, true), false, "已缓存的工具调用也不能发送");
  }
  assert.deepEqual(h.inbox, []);
  assert.equal(h.dispatch(h.sibling, "send_message"), true);
  h.pending.resolve({});
  await new Promise(setImmediate);
  assert.equal(child.guards.size + child.denied.size, 0);
  assert.deepEqual(h.inbox, [["ordinary", "send_message"]]);
});

test("交接兼容旧宿主返回的实际 ID，失败后清除工具限制", async () => {
  const h = silentFixture({ legacy: true });
  const response = await h.call("handoff");
  const child = h.children.get(response.subagentId);
  assert.equal(h.dispatch(child, "send_message"), false);
  h.pending.reject(new Error("任务失败"));
  await new Promise(setImmediate);
  assert.equal(child.guards.size + child.denied.size, 0);
});

test("交接启动失败也释放子代理的工具限制", async () => {
  const h = silentFixture({ fail: true });
  assert.equal((await h.call("handoff")).status, 409);
  assert.equal(h.created.size, 0);
  assert.deepEqual(h.inbox, []);
  for (const child of h.children.values()) assert.equal(child.guards.size + child.denied.size, 0);
});

test("DSH 实际工具注册表：交接开始前屏蔽官方 send_message，完成后解除", {
  skip: !process.env.DSH_TEST_INSTALL_ROOT,
}, async () => {
  const { pathToFileURL } = await import("node:url");
  const base = process.env.DSH_TEST_INSTALL_ROOT + "/node_modules/@deepseek-ai/";
  const load = name => import(pathToFileURL(base + name + "/lib/index.js"));
  const { Context } = await load("cordis");
  const { ToolsService } = await load("dsh-tools");
  const { createScope, scopeTarget } = await load("dsh-scope");
  const control = await load("dsh-tool-subagent-control");
  const ctx = new Context();
  ctx.provide("systemPrompt", { tools() {}, context() {}, getContextOrder() { return 1; } });
  const runtime = ctx.plugin(ToolsService);
  await runtime;
  const pending = Promise.withResolvers();
  let scope;
  let child;
  try {
    // 只注册官方消息工具，测试不接入任何真实会话或模型。
    control.apply(ctx, { interrupt: false });
    const h = createHarness({
      on: (...args) => ctx.on(...args),
      async start(spec) {
        child = { id: spec.childId };
        scope = createScope(ctx, child);
        child.ctx = scope.ctx;
        await ctx.serial(scopeTarget(child, child), "agent/created", { agent: child });
        return { childId: child.id, result: pending.promise };
      },
    });
    const answer = await h.call("handoff");
    assert.equal(answer.status, 200, JSON.stringify(answer));
    assert.equal(ctx.tools.getRegistration("send_message", child), undefined);
    assert.ok(ctx.tools.checkGuards({ name: "send_message", agent: child }));
    assert.ok(ctx.tools.getRegistration("send_message", h.agent));
    assert.equal(ctx.tools.checkGuards({ name: "send_message", agent: h.agent }), undefined);
    pending.resolve({});
    await new Promise(setImmediate);
    assert.ok(ctx.tools.getRegistration("send_message", child));
    assert.equal(ctx.tools.checkGuards({ name: "send_message", agent: child }), undefined);
  } finally {
    await scope?.dispose();
    await runtime.dispose();
  }
});

test("交接命名：使用启动时的本地日期和实际主题，拒绝占位符、旧格式与覆盖补丁", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 0, 2, 23, 59, 59).getTime() });
  const h = silentFixture();
  const answer = await h.call("handoff");
  const [guard] = h.children.get(answer.subagentId).guards;
  assert.ok(h.captured[0].prompt[0].text.includes("docs/handoff/260102-<topic>-交接文档.md"));
  t.mock.timers.tick(2000);
  const valid = "docs/handoff/260102-HUD 交接优化-交接文档.md";
  const write = file_path => guard({ name: "write", arguments: { file_path } });
  assert.equal(write(valid), undefined);
  assert.equal(write("docs/handoff/260102-HUD 交接优化-2-交接文档.md"), undefined);
  for (const path of [
    "docs/handoff/260103-跨日-交接文档.md", "docs/handoff/2026-01-02-HUD.md",
    "docs/handoff/260102-【主题】-交接文档.md", "docs/handoff/260102-交接主题-交接文档.md",
    "docs/handoff/260102- -交接文档.md", "docs/handoff/260102-路径/错误-交接文档.md",
    "docs/handoff/260102-非法:名称-交接文档.md", "docs/handoff/260102-HUD-交接文档.txt",
    "../" + valid,
  ]) assert.match(write(path), /260102-/);
  const patch = input => guard({ name: "apply_patch", arguments: { input } });
  assert.equal(patch("*** Begin Patch\n*** Add File: " + valid + "\n+正文\n*** End Patch"), undefined);
  assert.ok(patch("*** Begin Patch\n*** Update File: " + valid + "\n@@\n+覆盖\n*** End Patch"));
  assert.ok(guard({ name: "edit", arguments: { file_path: valid } }));
  h.pending.resolve({});
});

test("英文交接命名：接受 handoff-document 后缀并拒绝中文旧后缀与错误格式", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 0, 2, 23, 59, 59).getTime() });
  const h = silentFixture();
  const answer = await h.call("handoff", { sessionId: "fixture", label: "Handoff document", language: "en-US" });
  const [guard] = h.children.get(answer.subagentId).guards;
  assert.ok(h.captured[0].prompt[0].text.includes("docs/handoff/260102-<topic>-handoff-document.md"));
  t.mock.timers.tick(2000);
  const valid = "docs/handoff/260102-HUD updates-handoff-document.md";
  const write = file_path => guard({ name: "write", arguments: { file_path } });
  assert.equal(write(valid), undefined);
  assert.equal(write("docs/handoff/260102-HUD updates-2-handoff-document.md"), undefined);
  for (const path of [
    "docs/handoff/260102-HUD updates-交接文档.md",
    "docs/handoff/260103-HUD updates-handoff-document.md",
    "docs/handoff/2026-01-02-HUD updates-handoff-document.md",
    "docs/handoff/260102-【topic】-handoff-document.md",
    "docs/handoff/260102-topic-handoff-document.md",
    "docs/handoff/260102- -handoff-document.md",
    "docs/handoff/260102-路径/错误-handoff-document.md",
    "docs/handoff/260102-HUD updates-handoff-document.txt",
    "../" + valid,
  ]) assert.match(write(path), /260102-/);
  const patch = input => guard({ name: "apply_patch", arguments: { input } });
  assert.equal(patch("*** Begin Patch\n*** Add File: " + valid + "\n+正文\n*** End Patch"), undefined);
  assert.ok(patch("*** Begin Patch\n*** Update File: " + valid + "\n@@\n+覆盖\n*** End Patch"));
  assert.ok(guard({ name: "edit", arguments: { file_path: valid } }));
  h.pending.resolve({});
});

test("同名保护只作用于交接子代理，结束后释放", async () => {
  const h = silentFixture();
  const answer = await h.call("handoff");
  const child = h.children.get(answer.subagentId);
  const [intent] = h.intents;
  const prior = { kind: "replaceIfVersion", version: "v1" };
  assert.deepEqual(await intent({}, { agent: child }, () => prior), { kind: "createIfAbsent" });
  assert.equal(await intent({}, { agent: h.sibling }, () => prior), prior);
  h.pending.resolve({});
  await new Promise(setImmediate);
  assert.equal(h.intents.size, 0);
});

test("DSH 实际文件写入：已有同名文件不覆盖，并发同名写入只有一次成功", {
  skip: !process.env.DSH_TEST_INSTALL_ROOT,
}, async t => {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { pathToFileURL } = await import("node:url");
  const base = process.env.DSH_TEST_INSTALL_ROOT + "/node_modules/@deepseek-ai/";
  const { Context } = await import(pathToFileURL(base + "cordis/lib/index.js"));
  const { fileOperation } = await import(pathToFileURL(base + "dsh-util-file-operations/lib/index.js"));
  const ctx = new Context();
  const children = new Map();
  const pending = Promise.withResolvers();
  t.after(() => pending.resolve({}));
  const h = createHarness({
    children, on: (...args) => ctx.on(...args),
    async start(spec) {
      children.set(spec.childId, { id: spec.childId });
      return { childId: spec.childId, result: pending.promise };
    },
  });
  const root = await fs.mkdtemp(path.join(tmpdir(), "hud-handoff-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const directory = path.join(root, "docs", "handoff");
  await fs.mkdir(directory, { recursive: true });
  const first = children.get((await h.call("handoff")).subagentId);
  const second = children.get((await h.call("handoff")).subagentId);
  const prefix = formatStyledDate(new Date()) + "-HUD 交接优化";
  const existing = path.join(directory, prefix + "-交接文档.md");
  await fs.writeFile(existing, "保留原文");
  const write = async (agent, target, content) => {
    const expected = await ctx.waterfall("fs/write-intent", { displayPath: target }, { agent }, () => undefined);
    return fileOperation({ op: "write", path: target, display: target, content, expected, basisMaxBytes: 1024 }, { fs, path });
  };
  await assert.rejects(write(first, existing, "覆盖"), { code: "FS_NOT_OBSERVED" });
  assert.equal(await fs.readFile(existing, "utf8"), "保留原文");
  const next = path.join(directory, prefix + "-2-交接文档.md");
  const writes = await Promise.allSettled([write(first, next, "甲"), write(second, next, "乙")]);
  assert.equal(writes.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(await fs.readFile(next, "utf8"), writes[0].status === "fulfilled" ? "甲" : "乙");
});

test("读取交接排序：按创建时间倒序，创建时间缺失时退回修改时间，同时间按文件名稳定倒序", () => {
  const entries = [
    { name: "old.md", birthtimeNs: 100n, mtimeNs: 500n },
    { name: "new.md", birthtimeNs: 300n, mtimeNs: 300n },
    { name: "fallback.md", birthtimeNs: 0n, mtimeNs: 250n },
    { name: "mid.md", birthtimeNs: 200n, mtimeNs: 900n },
    { name: "tie-a.md", birthtimeNs: 150n, mtimeNs: 150n },
    { name: "tie-z.md", birthtimeNs: 150n, mtimeNs: 150n },
  ];
  const before = entries.map((entry) => entry.name);
  const ordered = sortHandoffDocuments(entries);
  assert.deepEqual(ordered.map((entry) => entry.name), ["new.md", "fallback.md", "mid.md", "tie-z.md", "tie-a.md", "old.md"]);
  assert.deepEqual(entries.map((entry) => entry.name), before, "排序不修改入参");
  assert.deepEqual(sortHandoffDocuments([{ name: "b.md", birthtimeNs: 0, mtimeNs: 100 }, { name: "a.md", birthtimeNs: 0, mtimeNs: 200 }]).map((entry) => entry.name), ["a.md", "b.md"]);
});

test("读取交接仅列出会话目录中的 Markdown 文档，按创建时间倒序并区分缺失和空目录", async t => {
  const cwd = await mkdtemp(join(tmpdir(), "hud-read-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const { call, captured } = createHarness({ cwd });
  const list = () => call("handoff/list", { sessionId: "fixture", cwd: tmpdir() });
  assert.equal((await list()).missing, true);
  const dir = join(cwd, "docs", "handoff");
  await mkdir(join(dir, "folder.md"), { recursive: true });
  await writeFile(join(dir, "ignore.png"), "");
  assert.deepEqual(await list(), { status: 200, ok: true, missing: false, files: [] });
  // 文件名顺序与实际创建时间相反，确保结果依据创建时间而不是文件名。
  for (const file of ["zz-old.md", "legacy.markdown", "mm-middle.md", "新版 交接.MD"]) {
    await writeFile(join(dir, file), "");
    await new Promise(resolve => setTimeout(resolve, 15));
  }
  assert.deepEqual((await list()).files, ["新版 交接.MD", "mm-middle.md", "legacy.markdown", "zz-old.md"]);
  assert.equal(captured.length, 0);
});
test("读取交接追加官方 @ 文件引用与本地化提示，保留草稿且不发送", () => {
  const dict = hudClient().dictionaries[0];
  for (const lang of ["zh", "en"]) {
    const binding = { sessionId: "fixture" };
    const scope = {};
    const draft = ["existing"];
    const input = { state: { getSnapshot: () => ({ phase: "idle" }) },
      addFiles: ([ref]) => { draft.push(ref); return true; }, submit: () => draft.push("sent") };
    const hub = { for: b => b === scope ? input : null,
      requestDraftInitialization(b, opts) {
        assert.equal(b, binding);
        assert.equal(opts.whenDraftExists, "append");
        draft.push(opts.prompt);
        return "applied";
      } };
    const services = { sessions: { scope: id => id === "fixture" ? scope : null, binding: id => id === "fixture" ? binding : null }, conversation: { input: hub } };
    const add = vm.runInNewContext([..."outputFileMention composerBusyPhase insertHandoffDraft".split(" ").map(k => extractFunction(k)), "insertHandoffDraft"].join("\n"),
      { ctx: { get: k => services[k] }, t: k => dict[lang][k] });
    assert.equal(add("other", "old.md"), "no-target");
    assert.equal(add("fixture", "A B.md"), "ok");
    const mention = '@"docs/handoff/A B.md"';
    assert.deepEqual(JSON.parse(JSON.stringify(draft)), ["existing", { source: "reference", label: "A B.md", ref: mention, clipboardText: mention, appearance: "file" },
      lang === "zh" ? "读取该交接文档，了解任务上下文，先不执行具体动作" : "Read this handoff document to understand the task context. Do not take any action yet."]);
  }
});

test("读取交接子菜单按需加载，左右停靠均向面板外展开，缺失、空目录和失败分别提示", async () => {
  for (const [body, label] of [
    [{ ok: true, files: ["a.md", "b.md"] }, "a.md"],
    [{ ok: true, files: [], missing: true }, "handoffMissing"],
    [{ ok: true, files: [] }, "handoffEmpty"],
    [{ ok: false }, "handoffListError"],
  ]) {
    const client = hudClient({
      state: { current: "sess", byId: { sess: { cwd: "/workspace", displayTitle: "Test" } } },
      current: "sess", language: body.missing ? "zh" : "en", respond: () => body,
    });
    const render = client.mount(moduleOf(client.panel(), "ContextModule"));
    nodes(render()).find(n => n.props?.className === "hud-split-toggle").props.onClick({});
    const main = moduleOf(render(), "HudMenu");
    assert.equal(main.props.width, body.missing ? 112 : 142);
    assert.equal(main.props.items[1].label, body.missing ? "读取交接" : "Read handoff");
    const read = nodes(main.type(main.props)).find(n => n.props?.["aria-haspopup"] === "menu");
    assert.deepEqual(read.children.map(n => n.type.name ?? n.type).join(","), "MenuIcon,span");
    assert.equal(read.children[0].props.asset, "at");
    const left = body.missing ? 20 : 1050;
    main.props.items[1].openSubmenu({ left, right: left + main.props.width }, { top: 220 });
    const sub = client.mount(moduleOf(render(), "HandoffDocuments"));
    const labels = client.dictionaries[0][body.missing ? "zh" : "en"];
    assert.equal(sub().props.items[0].label, labels.handoffLoading);
    client.effects.at(-1)();
    await new Promise(done => setImmediate(done));
    const menu = sub().props;
    assert.equal(menu.items[0].label, labels[label] ?? label);
    assert.equal(menu.items.length, body.files?.length || 1);
    assert.ok(left === 20 ? menu.x > left + main.props.width : menu.x + menu.width < left);
    assert.equal(client.calls.at(-1).payload.sessionId, "sess");
    assert.ok(client.calls.at(-1).url.endsWith("/handoff/list"));
  }
});

test("新建会话页只显示上下文标题及读取交接，首条消息后恢复完整模块", () => {
  const state = { current: "blank", byId: { blank: { blank: true, cwd: "/work" } } };
  const client = hudClient({ current: "blank", state, language: "zh" });
  client.button().props.onClick();
  const panel = client.panel();
  assert.equal(moduleOf(panel, "ContextModule"), undefined);
  const blank = moduleOf(panel, "BlankContextModule");
  assert.equal(blank.props.sessionId, "blank");
  const render = client.mount(blank);
  const head = moduleOf(render(), "ModuleHead");
  assert.equal(head.props.foldable, false);
  assert.equal(head.props.title, "上下文");
  const buttons = nodes(head.type(head.props)).filter(n => n.type === "button");
  assert.equal(buttons.length, 1);
  assert.equal(buttons[0].children.at(-1), "读取交接");
  buttons[0].props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: () => ({ right: 800, bottom: 200 }) } });
  const list = moduleOf(render(), "HandoffDocuments");
  const menu = list.type(list.props);
  assert.equal(menu.props.nested, false);
  assert.equal(menu.props.y, 204);
  state.byId.blank.blank = false;
  const chat = client.panel();
  assert.equal(moduleOf(chat, "BlankContextModule"), undefined);
  const full = moduleOf(chat, "ContextModule");
  assert.ok(nodes(full.type(full.props)).some(n => n.props?.className === "hud-split"));
});

test("无会话时仅从已登记工作区列出交接文档，不使用传入目录", async t => {
  const cwd = await mkdtemp(join(tmpdir(), "hud-blank-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await mkdir(join(cwd, "docs", "handoff"), { recursive: true });
  await writeFile(join(cwd, "docs", "handoff", "first.md"), "");
  const { call } = createHarness({ workspaceRegistry: { list: () => [{ id: "ws", path: cwd }] } });
  assert.deepEqual((await call("handoff/list", { workspaceId: "ws", cwd: "/other" })).files, ["first.md"]);
  assert.equal((await call("handoff/list", { workspaceId: "unknown", cwd })).ok, false);
});

test("未绑定新建页只使用工作区空白草稿，已绑定时直接使用当前输入框", async () => {
  const writes = [];
  const workspace = { openWorkspace(id, prepare) { assert.equal(id, "ws"); prepare("new"); } };
  const read = vm.runInNewContext("(async " + extractFunction("readHandoffDocument") + ")", {
    ctx: { get: key => key === "uiWorkspace" ? workspace : null },
    insertHandoffDraft(id, name) { writes.push([id, name]); return "ok"; },
  });
  await read("", "ws", "a.md");
  await read("bound", "ws", "b.md");
  assert.deepEqual(writes, [["new", "a.md"], ["bound", "b.md"]]);
});
