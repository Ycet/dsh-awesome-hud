// dsh-awesome-hud — v0.20.0：Git commit 弹窗内的「AI 生成提示词」回归
//  1) 宿主：默认模板 / 占位符渲染 / 提示词收敛 / schema 默认值 / generate 链路接线；
//  2) 客户端：默认折叠、展开后回填（默认或自定义）、编辑保存、恢复默认、空值与失败提示。
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DEFAULT_COMMIT_PROMPT, LOCAL_COMMIT_SPEC, COMMIT_PROMPT_PLACEHOLDERS, COMMIT_PROMPT_PRECEDENCE,
  commitPromptProjectFacts, renderCommitPromptTemplate, Config,
  generateCommitMessage,
} from "../lib/index.js";
import {
  COMMIT_PROMPT_MAX_LENGTH, normalizeCommitPrompt, defaultSettings, normalizeSettings, commitPromptOf,
} from "../lib/settings.js";
import { clientSource, extractFunction, hudClient } from "./helpers/client-harness.mjs";

const HOST_SOURCE = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");

test("宿主：默认模板遵循 Conventional Commits 规范，并仍作为空模板回退值", () => {
  assert.match(DEFAULT_COMMIT_PROMPT, /Follow the Conventional Commits specification EXACTLY/);
  assert.match(DEFAULT_COMMIT_PROMPT, /<type>\(<scope>\): <subject>/);
  for (const type of ["feat", "fix", "docs", "style", "refactor", "test", "chore", "perf"]) {
    assert.match(DEFAULT_COMMIT_PROMPT, new RegExp(`\\b${type}\\b`), `默认模板缺少类型 ${type}`);
  }
  assert.match(DEFAULT_COMMIT_PROMPT, /Keep the header at most 50 characters/);
  assert.match(DEFAULT_COMMIT_PROMPT, /Keep each body line at most 72 characters/);
  assert.match(DEFAULT_COMMIT_PROMPT, /The body is optional/);
  assert.match(DEFAULT_COMMIT_PROMPT, /The footer is optional/);
  assert.match(DEFAULT_COMMIT_PROMPT, /feat\(auth\): 添加 JWT 登录功能/);
  assert.match(DEFAULT_COMMIT_PROMPT, /fix\(api\): 修复分页参数越界导致的 500 错误/);
  // v0.28.1：默认规范改为 Conventional Commits，不再要求日期前缀、项目名或版本号。
  assert.doesNotMatch(DEFAULT_COMMIT_PROMPT, /never Conventional Commits|YYMMDD|package\.json|项目版本号|修改内容/);
  for (const key of ["spec", "today", "project", "sessionContext"]) {
    assert.doesNotMatch(DEFAULT_COMMIT_PROMPT, new RegExp(`\\{\\{${key}\\}\\}`), `默认模板不引用 {{${key}}}`);
  }
  assert.deepEqual([...COMMIT_PROMPT_PLACEHOLDERS], ["spec", "today", "project"]);
  assert.match(HOST_SOURCE, /spec: LOCAL_COMMIT_SPEC,/, "旧自定义提示词仍可注入 {{spec}}");
  assert.equal(renderCommitPromptTemplate("", {}), DEFAULT_COMMIT_PROMPT, "空模板回退默认");
  assert.equal(renderCommitPromptTemplate(null, {}), DEFAULT_COMMIT_PROMPT);
  assert.equal(renderCommitPromptTemplate("   ", {}), DEFAULT_COMMIT_PROMPT, "纯空白同样回退");
});

test("宿主：旧自定义提示词仍可注入本地规范，新默认模板不受这些注入影响", () => {
  const legacyTemplate = "按 {{spec}} 输出，日期 {{today}}，项目 {{project}}";
  const values = { spec: LOCAL_COMMIT_SPEC, today: "261116", project: "P v1.0.0", sessionContext: "" };
  const legacy = renderCommitPromptTemplate(legacyTemplate, values);
  assert.match(legacy, /\[时间\] 修改内容/);
  assert.match(legacy, /261116/);
  assert.match(legacy, /P v1\.0\.0/);
  const current = renderCommitPromptTemplate(DEFAULT_COMMIT_PROMPT, values);
  assert.equal(current, DEFAULT_COMMIT_PROMPT, "默认模板不含占位符，不混入旧本地规范或会话内容");
});

test("宿主：renderCommitPromptTemplate 注入动态值、保留未知占位符、压缩空行", () => {
  const rendered = renderCommitPromptTemplate("A {{today}} B {{project}} C {{spec}} D {{sessionContext}} E", {
    today: "261114", project: "P v1.0.0", spec: "SPEC-TEXT", sessionContext: "",
  });
  assert.equal(rendered, "A 261114 B P v1.0.0 C SPEC-TEXT D  E");

  // 未知占位符原样保留，用户能看出自己写错了名字。
  assert.equal(renderCommitPromptTemplate("x {{foo}} y", { spec: "s" }), "x {{foo}} y");
  // 会话上下文为空时不留大段空行（模板里的空占位符会被压缩）。
  assert.equal(renderCommitPromptTemplate("a\n\n{{sessionContext}}\n\nb", { sessionContext: "" }), "a\n\nb");
  // 自定义模板不依赖占位符也能原样生效。
  assert.equal(renderCommitPromptTemplate("只用英文，不加项目名。", {}), "只用英文，不加项目名。");
  // CRLF 归一。
  assert.equal(renderCommitPromptTemplate("a\r\nb", {}), "a\nb");
});

test("宿主：提示词收敛——换行归一、去首尾空白、超长截断、坏输入回落默认", () => {
  assert.equal(normalizeCommitPrompt("  a\r\nb  "), "a\nb");
  assert.equal(normalizeCommitPrompt(""), "");
  assert.equal(normalizeCommitPrompt(undefined), "");
  assert.equal(normalizeCommitPrompt(42), "");
  const long = "x".repeat(COMMIT_PROMPT_MAX_LENGTH + 100);
  assert.equal(normalizeCommitPrompt(long).length, COMMIT_PROMPT_MAX_LENGTH);
  assert.equal(defaultSettings().commitPrompt, "");
  assert.equal(normalizeSettings({ commitPrompt: " a \r\nb " }).commitPrompt, "a\nb");
  assert.equal(normalizeSettings({ commitPrompt: 1 }).commitPrompt, "");
  assert.equal(commitPromptOf({ commitPrompt: "x" }), "x");
  assert.equal(commitPromptOf({}), "");
  // schema 默认值为空字符串（= 使用内置默认模板）。
  assert.equal(Config.dict.commitPrompt.meta.default, "");
});

test("默认提示词：只依据提示词与暂存区变更，不再引用会话上下文（v0.21.2）", () => {
  assert.match(DEFAULT_COMMIT_PROMPT, /are the only basis for the message/);
  assert.match(DEFAULT_COMMIT_PROMPT, /You do not read the session conversation/);
  assert.match(DEFAULT_COMMIT_PROMPT, /Describe only changes present in the staged diff/);
  // 旧模板里依赖会话的两句必须消失。
  assert.doesNotMatch(DEFAULT_COMMIT_PROMPT, /use that note as the 修改内容/);
  assert.doesNotMatch(DEFAULT_COMMIT_PROMPT, /CURRENT version exactly as recorded/);
  assert.doesNotMatch(DEFAULT_COMMIT_PROMPT, /conversation context/i);
  // 宿主生成函数内不得再出现会话读取（函数体按起止注释切出来单独断言）。
  const start = HOST_SOURCE.indexOf("export async function generateCommitMessage");
  const end = HOST_SOURCE.indexOf("/** 读取客户端上报的工作区路径提示", start);
  assert.ok(start > 0 && end > start, "生成函数体定位失败");
  const body = HOST_SOURCE.slice(start, end);
  assert.doesNotMatch(body, /sessions/, "生成过程不得读取会话服务");
  assert.doesNotMatch(body, /extractSessionContext|Conversation context/);
  assert.match(body, /Staged changes \(git diff --staged\):/, "用户消息仍只携带暂存区差异");
});

test("宿主接线：generate 使用保存的提示词模板，git/prompt 读写并回传默认模板", () => {
  // 生成函数签名接收模板，并用 renderCommitPromptTemplate 注入动态值。
  assert.match(HOST_SOURCE, /export async function generateCommitMessage\(ctx, subprocess, cwd, sessionId, promptTemplate, signal, selection\) \{/);
  assert.match(HOST_SOURCE, /const customPrompt = typeof promptTemplate === "string" && promptTemplate\.trim\(\) !== "";/);
  assert.match(HOST_SOURCE, /const rendered = renderCommitPromptTemplate\(customPrompt \? promptTemplate : DEFAULT_COMMIT_PROMPT, \{/);
  assert.match(HOST_SOURCE, /spec: LOCAL_COMMIT_SPEC,/);
  assert.match(HOST_SOURCE, /today,/);
  // v0.28.1：默认路径也不再注入旧的「必须写版本号」规则，只保留项目事实占位符兼容。
  assert.match(HOST_SOURCE, /project: commitPromptProjectFacts\(pkg\),/);
  // v0.21.2：占位符仍注入空串（兼容旧自定义提示词），但不再从会话里取内容。
  assert.match(HOST_SOURCE, /sessionContext: "",/);
  // 用户消息只携带 diff；默认路径不再强制日期前缀、版本号或单行化。
  assert.match(HOST_SOURCE, /const prompt = \["Staged changes \(git diff --staged\):", body\]\.join\("\\n"\);/);
  const generateStart = HOST_SOURCE.indexOf("export async function generateCommitMessage");
  const generateEnd = HOST_SOURCE.indexOf("/** 读取客户端上报的工作区路径提示", generateStart);
  const generateBody = HOST_SOURCE.slice(generateStart, generateEnd);
  assert.doesNotMatch(generateBody, /defaultProjectInstruction|head\[1\] !== today|pinVersionInMessage/, "默认路径不得再补日期、版本号或旧强制规则");
  assert.match(generateBody, /if \(customPrompt\) \{[\s\S]{0,260}text\.replace\(\/\\s\*\\n\\s\*\/g, " "\)/);
  assert.match(generateBody, /text\.replace\(\/\\r\\n\/g, "\\n"\)\.replace\(\/\[ \\t\]\+\\n\/g, "\\n"\)/, "默认路径保留多行正文与页脚");
  assert.doesNotMatch(generateBody, /exempt\(message\)/);
  // commit-ai 读取已保存的自定义提示词（空字符串 = 默认模板）。
  assert.match(HOST_SOURCE, /return await generateCommitMessage\(ctx, subprocess, cwd, sessionId, currentCommitPrompt\(\), signal, currentCommitAiSelection\(\)\);/);
  // git/prompt：无 prompt 字段读取，有则保存（""=恢复默认），返回 { default, custom, persistent }。
  assert.match(HOST_SOURCE, /async "git\/prompt"\(payload\) \{/);
  assert.match(HOST_SOURCE, /return \{ default: DEFAULT_COMMIT_PROMPT, custom: currentCommitPrompt\(\), persistent: settingsScope !== null \};/);
  // 写入时带上全部设置字段（与 settingsHandler 一致），避免清空其它设置。
  assert.match(HOST_SOURCE, /await settingsScope\.update\(\{[\s\S]{0,700}commitPrompt: next,[\s\S]{0,80}commitAi: current\.commitAi,[\s\S]{0,80}handoffPrompt: current\.handoffPrompt,/);
  assert.match(HOST_SOURCE, /memoryCommitPrompt = next;/);
  assert.match(HOST_SOURCE, /async "git\/prompt"\(/, "路由白名单必须放行 git/prompt");
});

/**
 * 极简有状态 hooks 运行时：state/effects 按调用顺序存槽位，重新 render 即可看到 setState 结果；
 * call 由测试注入响应，用来观察「读取 / 保存 / 恢复默认」发出的请求。
 */
function loadCommitPromptSection(dict, options = {}) {
  const states = [];
  const effects = [];
  const calls = [];
  const toasts = [];
  let cursor = 0;
  let respond = options.respond ?? (async () => ({ ok: true, default: "DEFAULT PROMPT", custom: "", persistent: true }));
  const context = vm.createContext({
    react: {
      useState: (init) => {
        const index = cursor++;
        if (!(index in states)) states[index] = typeof init === "function" ? init() : init;
        return [states[index], (next) => { states[index] = typeof next === "function" ? next(states[index]) : next; }];
      },
      useEffect: (effect) => { effects.push(effect); return undefined; },
      createElement: (type, props, ...children) => ({
        type: typeof type === "string" ? type : type?.name ?? "Component",
        props: props ?? {},
        children,
      }),
    },
    Icon: (props) => ({ type: "Icon", props, children: [] }),
    // v0.22.3：提示词折叠箭头改为官方 chevron 组件，沙箱给出同名桩。
    FoldChevron: (props) => ({ type: "FoldChevron", props: props ?? {}, children: [] }),
    IME_INPUT_PROPS: { onCompositionStart() {}, onCompositionEnd() {}, onCompositionUpdate() {} },
    t: (key) => dict[key] ?? key,
    interpolate: (text, values) => Object.entries(values ?? {}).reduce((next, [key, value]) => next.replace(`{${key}}`, String(value)), text),
    call: async (method, payload) => {
      calls.push({ method, payload });
      return respond(method, payload);
    },
    toast: (text) => { toasts.push(text); },
  });
  vm.runInContext(`${extractFunction("CommitPromptSection")}; this.CommitPromptSection = CommitPromptSection;`, context);
  const render = () => {
    cursor = 0;
    effects.length = 0;
    return context.CommitPromptSection();
  };
  const runEffects = () => {
    for (const effect of [...effects]) effect();
    effects.length = 0;
  };
  return {
    render,
    runEffects,
    calls,
    toasts,
    setRespond: (next) => { respond = next; },
  };
}

const walk = (node) => {
  if (node === null || node === undefined) return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  if (typeof node !== "object") return [node];
  return [node, ...(node.children ?? []).flatMap(walk)];
};
const byClass = (node, className) => walk(node).filter((child) => child.props?.className === className);
const textOf = (node) => walk(node).filter((child) => typeof child === "string" || typeof child === "number").join("");
/** vm 里创建的对象跨 realm，deepEqual 前先转成本域普通对象。 */
const plain = (value) => JSON.parse(JSON.stringify(value));
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** 生成链路的桩环境：临时工作区（package.json）+ git 输出 + 捕获 system/messages 的 llm。 */
/**
 * 生成链路的桩环境：临时工作区（默认带 package.json）+ git 输出 + 捕获 system/messages 的 llm。
 * serviceReads 记录 ctx.get 请求过的服务名，用于断言生成过程没有读会话；
 * options.packageJson 传 null 表示工作区里没有可解析的 package.json。
 */
async function withGenerateStub(run, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), "hud-commit-prompt-"));
  try {
    const pkg = options.packageJson === undefined ? { name: "probe-app", version: "1.2.3" } : options.packageJson;
    if (pkg !== null) await writeFile(join(dir, "package.json"), JSON.stringify(pkg));
    const diff = "diff --git a/a.txt b/a.txt\n--- a/a.txt\n+++ b/a.txt\n@@ -1 +1 @@\n-old\n+new\n";
    const subprocess = {
      spawn({ argv }) {
        const joined = argv.join(" ");
        const text = joined === "git diff --staged" ? diff
          : joined === "git diff --staged --name-only" ? "a.txt\n"
            : "";
        return {
          done: Promise.resolve({ exitCode: 0 }),
          collected: { stdout: { readFrom: () => ({ text }) }, stderr: { readFrom: () => ({ text: "" }) } },
        };
      },
    };
    const captured = [];
    const serviceReads = [];
    const ctx = {
      get(name) {
        serviceReads.push(name);
        // v0.21.2：生成不再需要会话服务；仍提供桩实现，确保「误读会话」能被 serviceReads 检测到。
        if (name === "sessions") return { get: () => ({ snapshotEvents: () => [] }) };
        if (name !== "llm") return undefined;
        return {
          stream: async function* (request) {
            captured.push(request);
            yield { type: "text-delta", text: options.output ?? "CUSTOM OUTPUT ONLY" };
            yield { type: "finish", reason: { kind: "stop" } };
          },
        };
      },
    };
    return await run({ dir, diff, subprocess, ctx, captured, serviceReads });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("宿主：自定义提示词完整接管生成——原样返回，不再补日期前缀/版本号", async () => {
  await withGenerateStub(async ({ dir, diff, subprocess, ctx, captured }) => {
    const custom = "请只输出一行：CUSTOM OUTPUT ONLY。不要日期前缀，不要版本号。";
    const result = await generateCommitMessage(ctx, subprocess, dir, "", custom);
    assert.equal(result.message, "CUSTOM OUTPUT ONLY", "自定义提示词下不得改写模型输出");
    // v0.21.1：自定义提示词后面追加「提示词是唯一规则来源 + 内部冲突时后者优先」的声明
    assert.equal(captured[0].system, `${custom}\n\n${COMMIT_PROMPT_PRECEDENCE}`, "system 必须换成自定义提示词");
    assert.equal(captured[0].system.startsWith(custom), true);
    // 用户消息只携带 diff，不再重复写死的默认指令（避免与自定义提示词冲突）。
    assert.equal(captured[0].messages[0].content[0].text, `Staged changes (git diff --staged):\n${diff}`);
  });
});

test("升级兼容：已保存的自定义提示词不被新默认模板覆盖，并继续用于生成", async () => {
  const custom = "旧自定义提示词：只输出一行。";
  assert.notEqual(custom, DEFAULT_COMMIT_PROMPT);
  assert.equal(Config({ commitPrompt: custom }).commitPrompt.get(), custom, "配置 schema 原样保留自定义提示词");
  assert.equal(normalizeSettings({ commitPrompt: custom }).commitPrompt, custom, "设置归一化不替换自定义提示词");
  assert.equal(commitPromptOf({ commitPrompt: custom }), custom);
  await withGenerateStub(async ({ dir, subprocess, ctx, captured }) => {
    const result = await generateCommitMessage(ctx, subprocess, dir, "", custom);
    assert.equal(result.message, "CUSTOM OUTPUT ONLY", "自定义提示词继续接管生成");
    assert.equal(captured[0].system, `${custom}\n\n${COMMIT_PROMPT_PRECEDENCE}`, "生成时仍使用用户的自定义提示词");
  });
});

test("宿主：默认提示词按 Conventional Commits 生成并保留多行正文与页脚", async () => {
  const output = "feat(api): 修复提交信息生成\n\n调整默认提示词。\n\nCloses #123";
  await withGenerateStub(async ({ dir, subprocess, ctx, captured }) => {
    const result = await generateCommitMessage(ctx, subprocess, dir, "");
    assert.equal(result.message, output, "默认路径原样保留标题、正文与页脚");
    assert.equal("warn" in result, false, "不再返回版本相关告警字段");
    assert.match(captured[0].system, /Follow the Conventional Commits specification EXACTLY/);
    assert.match(captured[0].system, /Keep the header at most 50 characters/);
    assert.match(captured[0].system, /Keep each body line at most 72 characters/);
    assert.doesNotMatch(captured[0].system, /\[YYMMDD\]|项目版本号|CURRENT version/);
    assert.doesNotMatch(captured[0].system, /Project facts for reference/);
    assert.doesNotMatch(captured[0].system, /Prompt precedence:/);
  }, { output });
});

test("宿主：默认路径清理围栏包装但保留正文与页脚空行", async () => {
  const output = "```text\nfeat(api): 修复提交信息\n\n正文第一行。\n正文第二行。\n\nCloses #123\n```";
  await withGenerateStub(async ({ dir, subprocess, ctx }) => {
    const result = await generateCommitMessage(ctx, subprocess, dir, "");
    assert.equal(result.message, "feat(api): 修复提交信息\n\n正文第一行。\n正文第二行。\n\nCloses #123");
  }, { output });
});

test("宿主：生成提交信息不读取会话上下文，旧提示词的 {{sessionContext}} 被替换为空串（v0.21.2）", async () => {
  await withGenerateStub(async ({ dir, subprocess, ctx, captured, serviceReads }) => {
    await generateCommitMessage(ctx, subprocess, dir, "session-legacy");
    assert.deepEqual([...serviceReads], ["llm"], "生成只需要 llm 服务，不再读取会话");
    assert.doesNotMatch(captured[0].system, /Conversation context/);
    assert.doesNotMatch(captured[0].system, /\{\{sessionContext\}\}/);
    assert.equal(captured[0].messages.length, 1, "用户消息只有一条，且只含暂存区差异");
  }, { output: "X" });

  await withGenerateStub(async ({ dir, subprocess, ctx, captured }) => {
    await generateCommitMessage(ctx, subprocess, dir, "", "旧提示词：{{sessionContext}}\n只输出一行。");
    assert.match(captured[0].system, /^旧提示词：/, "自定义提示词仍然原样生效");
    assert.doesNotMatch(captured[0].system, /\{\{sessionContext\}\}/, "旧提示词里的占位符不得漏出");
  }, { output: "X" });
});

test("客户端：默认折叠，展开后回填默认提示词；无自定义时不显示「已自定义」", async () => {
  const { zh } = hudClient().dictionaries[0];
  const runtime = loadCommitPromptSection(zh);
  let tree = runtime.render();
  assert.equal(byClass(tree, "hud-commit-prompt").length, 1, "提示词区域存在");
  assert.equal(byClass(tree, "hud-commit-prompt-input").length, 0, "默认折叠，不渲染输入框");
  assert.equal(byClass(tree, "hud-commit-prompt-badge").length, 0);

  runtime.runEffects();
  await settle();
  tree = runtime.render();
  assert.deepEqual(plain(runtime.calls[0]), { method: "git/prompt", payload: {} }, "挂载时读取提示词");

  // 展开。
  byClass(tree, "hud-commit-prompt-head")[0].props.onClick();
  tree = runtime.render();
  const input = byClass(tree, "hud-commit-prompt-input")[0];
  assert.ok(input, "展开后显示输入框");
  assert.equal(input.props.value, "DEFAULT PROMPT");
  assert.equal(input.props.disabled, false);
  assert.match(textOf(byClass(tree, "hud-commit-prompt-placeholders")[0]), /\{\{spec\}\}/, "展示占位符说明");
  // 未改动时「保存」置灰、「恢复默认」置灰。
  const buttons = walk(tree).filter((node) => node.type === "button" && node.props?.className?.includes?.("hud-btn"));
  assert.equal(buttons.find((node) => node.props.className === "hud-btn-ai").props.disabled, true, "未改动时保存禁用");
  assert.equal(buttons.find((node) => node.props.className === "hud-btn-small").props.disabled, true, "无自定义时恢复默认禁用");
});

test("客户端：编辑后保存发送自定义提示词；与默认一致时按默认（空字符串）保存", async () => {
  const { zh } = hudClient().dictionaries[0];
  const runtime = loadCommitPromptSection(zh);
  let tree = runtime.render();
  runtime.runEffects();
  await settle();
  tree = runtime.render();
  byClass(tree, "hud-commit-prompt-head")[0].props.onClick();
  tree = runtime.render();
  byClass(tree, "hud-commit-prompt-input")[0].props.onChange({ target: { value: "CUSTOM {{today}}" } });
  tree = runtime.render();
  const save = walk(tree).find((node) => node.type === "button" && node.props?.className === "hud-btn-ai");
  assert.equal(save.props.disabled, false, "有改动后可保存");

  runtime.setRespond(async (method, payload) => ({ ok: true, default: "DEFAULT PROMPT", custom: payload.prompt, persistent: true }));
  save.props.onClick();
  await settle();
  tree = runtime.render();
  assert.deepEqual(plain(runtime.calls.at(-1)), { method: "git/prompt", payload: { prompt: "CUSTOM {{today}}" } });
  assert.match(textOf(byClass(tree, "hud-commit-prompt-note")[0]), /已保存提示词/);
  assert.match(runtime.toasts.at(-1), /已保存提示词/, "保存成功同时给出 toast");
  assert.equal(byClass(tree, "hud-commit-prompt-badge").length, 1, "保存自定义后显示「已自定义」");
  assert.equal(byClass(tree, "hud-commit-prompt-input")[0].props.value, "CUSTOM {{today}}");

  // 把输入框改回默认内容再保存：按「默认」保存（空字符串），不会留下等价的自定义提示词。
  byClass(tree, "hud-commit-prompt-input")[0].props.onChange({ target: { value: " DEFAULT PROMPT " } });
  tree = runtime.render();
  runtime.setRespond(async (method, payload) => ({ ok: true, default: "DEFAULT PROMPT", custom: payload.prompt, persistent: true }));
  walk(tree).find((node) => node.type === "button" && node.props?.className === "hud-btn-ai").props.onClick();
  await settle();
  assert.deepEqual(plain(runtime.calls.at(-1).payload), { prompt: "" }, "与默认一致时保存空字符串");
});

test("客户端：恢复默认清空自定义提示词并回填默认模板", async () => {
  const { zh } = hudClient().dictionaries[0];
  const runtime = loadCommitPromptSection(zh, {
    respond: async () => ({ ok: true, default: "DEFAULT PROMPT", custom: "CUSTOM", persistent: true }),
  });
  let tree = runtime.render();
  runtime.runEffects();
  await settle();
  tree = runtime.render();
  byClass(tree, "hud-commit-prompt-head")[0].props.onClick();
  tree = runtime.render();
  assert.equal(byClass(tree, "hud-commit-prompt-input")[0].props.value, "CUSTOM");
  assert.equal(byClass(tree, "hud-commit-prompt-badge").length, 1, "有自定义时显示徽标");

  runtime.setRespond(async (method, payload) => ({ ok: true, default: "DEFAULT PROMPT", custom: payload.prompt, persistent: true }));
  walk(tree).find((node) => node.type === "button" && node.props?.className === "hud-btn-small").props.onClick();
  await settle();
  tree = runtime.render();
  assert.deepEqual(plain(runtime.calls.at(-1)), { method: "git/prompt", payload: { prompt: "" } });
  assert.equal(byClass(tree, "hud-commit-prompt-input")[0].props.value, "DEFAULT PROMPT");
  assert.equal(byClass(tree, "hud-commit-prompt-badge").length, 0, "恢复默认后不再显示徽标");
  assert.match(textOf(byClass(tree, "hud-commit-prompt-note")[0]), /已恢复默认提示词/);
  assert.match(runtime.toasts.at(-1), /已恢复默认提示词/);
});

test("客户端：空提示词不可保存；保存失败给出原因；旧宿主提示仅本次运行有效", async () => {
  const { zh } = hudClient().dictionaries[0];
  const runtime = loadCommitPromptSection(zh, {
    respond: async () => ({ ok: true, default: "DEFAULT PROMPT", custom: "", persistent: false }),
  });
  let tree = runtime.render();
  runtime.runEffects();
  await settle();
  tree = runtime.render();
  byClass(tree, "hud-commit-prompt-head")[0].props.onClick();
  tree = runtime.render();
  // 旧宿主（persistent=false）给出提示。
  assert.match(textOf(walk(byClass(tree, "hud-commit-prompt")).find((node) => node.props?.["data-kind"] === "warn")), /本次运行/);

  byClass(tree, "hud-commit-prompt-input")[0].props.onChange({ target: { value: "   " } });
  tree = runtime.render();
  assert.equal(walk(tree).find((node) => node.type === "button" && node.props?.className === "hud-btn-ai").props.disabled, true, "空提示词不能保存");

  byClass(tree, "hud-commit-prompt-input")[0].props.onChange({ target: { value: "CUSTOM" } });
  tree = runtime.render();
  runtime.setRespond(async () => { throw new Error("boom"); });
  walk(tree).find((node) => node.type === "button" && node.props?.className === "hud-btn-ai").props.onClick();
  await settle();
  tree = runtime.render();
  assert.match(textOf(byClass(tree, "hud-commit-prompt-note")[0]), /提示词保存失败：boom/);
});

test("客户端接线：提交信息提示词设置迁到 HUD 设置 Git 卡片，提交弹窗不再承载配置", () => {
  const modalStart = clientSource.indexOf('className: "hud-modal-body hud-commit-modal-body"');
  assert.ok(modalStart > 0, "定位提交弹窗");
  const modal = clientSource.slice(modalStart, clientSource.indexOf('commitMenuNode));', modalStart));
  assert.doesNotMatch(modal, /CommitPromptSection|hud-commit-ai-config/, "提交弹窗不承载提示词与模型设置");
  const settingsStart = clientSource.indexOf('t("settingsGitTitle")');
  const settingsEnd = clientSource.indexOf('t("settingsPlansTitle")', settingsStart);
  assert.ok(settingsStart > 0 && settingsEnd > settingsStart, "定位 Git 设置卡片");
  assert.match(clientSource.slice(settingsStart, settingsEnd), /"data-prompt-target": "commit"/, "Git 卡片提供提交提示词配置入口");
  assert.match(clientSource, /\.hud-commit-modal-body\{overflow-y:auto;overscroll-behavior:contain\}/);
  // 文案：中英成对。
  const { zh, en } = hudClient().dictionaries[0];
  for (const key of ["gitPromptTitle", "gitPromptCustom", "gitPromptHint", "gitPromptPlaceholders", "gitPromptSave", "gitPromptRestore", "gitPromptSaved", "gitPromptRestored", "gitPromptLoadFailed", "gitPromptSaveFailed", "gitPromptNotPersistent"]) {
    assert.equal(typeof zh[key], "string", `中文缺键：${key}`);
    assert.equal(typeof en[key], "string", `英文缺键：${key}`);
  }
});

test("AI 提交信息：收到 finish 就交付正文，不等待上游清理", { timeout: 3000 }, async () => {
  await withGenerateStub(async ({ dir, subprocess, ctx }) => {
    let cleanup = false;
    ctx.get = () => ({
      async *stream() {
        try {
          yield { type: "text-delta", text: "已完成" };
          yield { type: "finish", reason: { kind: "stop" } };
          await new Promise(() => {});
        } finally {
          cleanup = true;
          await new Promise(() => {});
        }
      },
    });
    const result = await generateCommitMessage(ctx, subprocess, dir, "fixture", "仅返回正文");
    assert.equal(result.message, "已完成");
    assert.equal(cleanup, true);
  });
});

test("AI 提交信息：生成等待不设超时，显式取消时丢弃半截消息", { timeout: 3000 }, async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await withGenerateStub(async ({ dir, subprocess, ctx }) => {
    let started;
    const ready = new Promise(resolve => { started = resolve; });
    ctx.get = () => ({
      async *stream({ signal }) {
        yield { type: "text-delta", text: "未完成" };
        started(signal);
        await new Promise(() => {});
      },
    });
    const request = new AbortController();
    const result = generateCommitMessage(ctx, subprocess, dir, "fixture", "", request.signal);
    const signal = await ready;
    t.mock.timers.tick(10 * 60 * 1000);
    assert.equal(signal.aborted, false, "等待长时间后仍不自动超时");
    const check = assert.rejects(result, { status: 499 });
    request.abort();
    await check;
    assert.ok(signal.aborted, "用户取消时通知模型停止");
  });
});

test("AI 提交信息：请求断开时通知模型停止，不等 60 秒", { timeout: 3000 }, async () => {
  await withGenerateStub(async ({ dir, subprocess, ctx }) => {
    const request = new AbortController();
    let upstream;
    ctx.get = () => ({
      async *stream({ signal }) {
        upstream = signal;
        request.abort();
        await new Promise(() => {});
      },
    });
    await assert.rejects(generateCommitMessage(ctx, subprocess, dir, "fixture", "", request.signal), { status: 499 });
    assert.ok(upstream.aborted);
  });
});
