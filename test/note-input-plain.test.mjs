// dsh-awesome-hud — v0.23.3 便笺补全菜单：
//  1) 输入框支持 `/` 技能菜单与 `@` 文件/文件夹/会话菜单，插入纯文本 mention
//  2) 触发仅在行首或空白之后；引号内（@"dir/）允许空格并支持目录下钻
//  3) mention 语法：文件 @path / @"path"、目录 @"dir/、会话为可见纯文本 @标题（含空格加引号）
//  4) 说明页与中英字典同步新增条目
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { hudClient, clientSource as source, extractFunction } from "./helpers/client-harness.mjs";

const FUNCTIONS = [
  "noteTriggerAt",
  "noteInsertToken",
  "noteFileMention",
  "noteBase64Url",
  "noteSessionMention",
  "noteFilterSkills",
  "noteSkillItemsFrom",
];

/** 只抽取便笺菜单的纯函数，在独立 vm 中验证行为（不依赖 DOM 与 React）。 */
function loadPure() {
  const code = [
    "const NOTE_TRIGGER_MAX_ITEMS = 40;",
    ...FUNCTIONS.map((name) => extractFunction(name)),
    `({ ${FUNCTIONS.join(", ")} })`,
  ].join("\n");
  return vm.runInNewContext(code, { TextEncoder, btoa, console, t: (key) => key });
}

test("补全实现存在：token 解析、菜单、数据源与样式", () => {
  for (const marker of [
    "noteTriggerAt",
    "noteInsertToken",
    "noteCaretPoint",
    "NoteTriggerMenu",
    "hud-note-menu",
    "loadNoteSkills",
    "loadNoteReferenceItems",
    "hud-note-mirror",
    "noteTokenSegments",
    "noteRelativeAge",
    "hud-note-menu-icon",
    "hud-note-token",
  ]) {
    assert.equal(source.includes(marker), true, `${marker} 应存在`);
  }
  assert.match(source, /fileReferences/);
  assert.match(source, /sessionReferenceResolver/);
  // `/` 菜单只查技能：不再读取命令列表。
  assert.equal(/remote\?\.commands|loadNoteCommands/.test(source), false, "不再读取命令列表");
});

test("便笺 textarea 挂输入/点击/键盘监听并渲染菜单", () => {
  const noteStart = source.indexOf('className: "hud-note-editorbox",');
  assert.ok(noteStart > 0, "应存在便笺高亮输入框");
  const noteBlock = source.slice(noteStart, source.indexOf("const renderNoteButtons", noteStart));
  assert.match(noteBlock, /updateNote\(note\.id, \{ text: area\.value \}, \{ inputType \}\)/, "仍即时写回文字");
  assert.match(noteBlock, /syncTriggerMenu\(note\.id/, "输入后同步菜单");
  assert.match(noteBlock, /onKeyDown: onNoteTextareaKeyDown/, "键盘导航");
  assert.match(noteBlock, /NoteTriggerMenu/, "渲染补全菜单");
  assert.match(noteBlock, /onPaste,/);
  assert.match(source, /hud-note-menu-drill/, "目录行显示下钻提示");
  assert.match(source, /hud-note-menu-svg/, "菜单行显示图标");
});

test("noteTriggerAt：行首/空白后触发，正文中与引号闭合后不触发", () => {
  const { noteTriggerAt } = loadPure();
  const plain = (value) => (value === null ? null : JSON.parse(JSON.stringify(value)));
  assert.deepEqual(plain(noteTriggerAt("ab /sk", 6)), { trigger: "/", start: 3, end: 6, query: "sk", quoted: false });
  assert.deepEqual(plain(noteTriggerAt("@foo", 4)), { trigger: "@", start: 0, end: 4, query: "foo", quoted: false });
  assert.deepEqual(plain(noteTriggerAt("x @dir/sub", 10)), { trigger: "@", start: 2, end: 10, query: "dir/sub", quoted: false });
  // 行首触发
  assert.deepEqual(plain(noteTriggerAt("/", 1)), { trigger: "/", start: 0, end: 1, query: "", quoted: false });
  // 正文中间（前面不是空白）不触发
  assert.equal(noteTriggerAt("ab@foo", 6), null);
  assert.equal(noteTriggerAt("ab/foo", 6), null);
  // 引号内允许空格，仍处于补全状态
  assert.deepEqual(plain(noteTriggerAt('@"my file', 9)), { trigger: "@", start: 0, end: 9, query: "my file", quoted: true });
  // 引号闭合后视为普通文本
  assert.equal(noteTriggerAt('@"a b"', 6), null);
  // `/` 不把路径斜杠算进 token
  assert.equal(noteTriggerAt("/a/b", 4), null);
});

test("noteInsertToken：替换 token 并把光标放到插入文本末尾", () => {
  const { noteInsertToken } = loadPure();
  const result = noteInsertToken("abc /x 后文", { start: 4, end: 6 }, "/skill");
  assert.equal(result.text, "abc /skill 后文");
  assert.equal(result.caret, 10);
  // token 越界时收敛到合法区间
  const clamped = noteInsertToken("abc", { start: 99, end: 200 }, "@x");
  assert.equal(clamped.text, "abc@x");
  assert.equal(clamped.caret, 5);
});

test("noteFileMention：普通路径直接 @，空格加引号，目录保留开引号", () => {
  const { noteFileMention } = loadPure();
  assert.equal(noteFileMention("src/a.js", "file", false), "@src/a.js");
  assert.equal(noteFileMention("src/a b.js", "file", false), '@"src/a b.js"');
  // 目录不含空白时与官方一致用裸 `@docs/`；显式保留引号时返回开口引号。
  assert.equal(noteFileMention("docs", "directory", false), "@docs/");
  assert.equal(noteFileMention("docs/", "directory", false), "@docs/");
  assert.equal(noteFileMention("docs", "directory", true), '@"docs/');
  assert.equal(noteFileMention('a"b.js', "file", false), undefined);
  assert.equal(noteFileMention("", "file", false), undefined);
});

test("noteSessionMention：纯文本 @标题，含空格时加引号", () => {
  const { noteSessionMention } = loadPure();
  assert.equal(noteSessionMention("交接文档", "s1"), "@交接文档");
  assert.equal(noteSessionMention("Side: New thread", "s2"), '@"Side: New thread"');
  assert.equal(noteSessionMention("", "s3"), "@s3");
  assert.equal(noteSessionMention("bad\"title", "s4"), "");
  assert.equal(noteSessionMention("标题", ""), "");
});

test("noteFilterSkills：前缀优先、子串次之，空查询按原顺序展示", () => {
  const { noteFilterSkills } = loadPure();
  const items = [{ name: "write-doc" }, { name: "doc-lint" }, { name: "other" }];
  assert.deepEqual(JSON.parse(JSON.stringify(noteFilterSkills(items, "doc").map((item) => item.name))), ["doc-lint", "write-doc"]);
  assert.deepEqual(JSON.parse(JSON.stringify(noteFilterSkills(items, "").map((item) => item.name))), ["write-doc", "doc-lint", "other"]);
  assert.equal(noteFilterSkills(items, "zzz").length, 0);
});

test("noteSkillItemsFrom：按残缺指令即时过滤并生成技能行", () => {
  const { noteSkillItemsFrom } = loadPure();
  const skills = [
    { name: "ycet-prototype-create", description: "原型", modelInvocable: true },
    { name: "ab-test-analysis", description: "AB", modelInvocable: false },
  ];
  const items = JSON.parse(JSON.stringify(noteSkillItemsFrom(skills, "ycet")));
  assert.equal(items.length, 1);
  assert.equal(items[0].name, "ycet-prototype-create");
  assert.equal(items[0].mention, "/ycet-prototype-create");
  assert.equal(items[0].group, "skills");
  assert.equal(items[0].description, "原型");
  assert.match(JSON.parse(JSON.stringify(noteSkillItemsFrom(skills, "ab")))[0].description, /noteMenuUserOnly/);
});
test("说明页便笺引用文案与菜单字典成对", () => {
  const dicts = hudClient().dictionaries[0];
  assert.match(dicts.zh.guideNoteQuote, /@/);
  assert.match(dicts.zh.guideNoteQuote, /\//);
  const menuKeys = ["noteMenuSkills", "noteMenuSessions", "noteMenuFiles", "noteMenuEmpty", "noteMenuLoading", "noteMenuHint"];
  for (const key of menuKeys) {
    assert.equal(typeof dicts.zh[key], "string", `zh 缺少 ${key}`);
    assert.equal(typeof dicts.en[key], "string", `en 缺少 ${key}`);
  }
  for (const lang of ["zh", "en"]) {
    assert.equal(typeof dicts[lang].guideNoteQuote, "string", `${lang} 缺少便笺引用说明`);
    assert.match(dicts[lang].guideNoteQuote, /@/);
  }
});

test("便笺 / 菜单不截断完整 Skill 目录", () => {
  const { noteSkillItemsFrom } = loadPure();
  const skills = Array.from({ length: 330 }, (_, index) => ({ name: `skill-${index}`, description: "" }));
  assert.equal(noteSkillItemsFrom(skills, "").length, 330);
  assert.equal(noteSkillItemsFrom(skills, "skill-329")[0].mention, "/skill-329");
});

test("官方菜单使用便笺自己的候选快照和目录操作", () => {
  const entry = { options: { id: "slash-menu" }, component() {}, locale: "slash.menu" };
  const { noteNativeMenuComponent, OfficialNoteTriggerMenu } = vm.runInNewContext([
    ...["noteMenuGroupTitle", "noteNativeMenuComponent", "noteNativeMenuData", "OfficialNoteTriggerMenu"].map((name) => extractFunction(name)),
    "({ noteNativeMenuComponent, OfficialNoteTriggerMenu })",
  ].join("\n"), {
    ctx: { locale: { bind: () => (key) => key }, get: () => ({ entriesOfSlot: () => [entry] }) },
    t: (key) => key,
    react: { createElement: (type, props, ...children) => ({ type, props, children }) },
    react_dom: { createPortal: (element) => element },
    document: { body: {} },
  });
  assert.equal(noteNativeMenuComponent(), entry);
  const folder = { group: "files", name: "docs/", fileKind: "directory", mention: "@docs/" };
  const session = { group: "sessions", name: "测试会话", sessionId: "s1" };
  const picks = [];
  const menu = OfficialNoteTriggerMenu({
    entry, kind: "@", items: [folder, session], active: 1, loading: false, drilled: true,
    token: { query: "demo/", quoted: true }, style: { left: 10, top: 20, maxHeight: 400 },
    onPick: (item, action) => picks.push([item.mention ?? item.sessionId, action]),
  });
  const [native] = menu.children;
  assert.equal(native.type, entry.component);
  assert.equal(native.props.menu.getSnapshot().highlight.source, "sessions");
  native.props.onPick("files", 0, "drill");
  native.props.onPick("sessions", 0);
  native.props.onCrumb("files", 0);
  assert.deepEqual(picks, [["@docs/", "drill"], ["s1", "settle"], ['@"', "drill"]]);
});

test("蓝字调用官方 Skill 和文件预览，按引用类别区分同名会话", async () => {
  const scope = {};
  const calls = [];
  const service = { sessionOf: (target) => {
    assert.equal(target, scope);
    return { openReference: (source, { ref, appearance }) => { calls.push([source, ref, appearance]); return true; } };
  } };
  const open = vm.runInNewContext(`async ${extractFunction("openNoteReference")}\nopenNoteReference`, {
    ctx: { get: (key) => key === "sessions" ? { scope: () => scope } : service },
    noteSessionSnapshot: () => ({ s1: { cwd: "/workspace" } }),
    remoteApi: () => ({ stat: async (_id, path) => ({ ok: path === "/workspace/old.md", value: { absolutePath: path } }) }),
  });
  assert.equal(await open("s1", "/skill"), true);
  assert.equal(await open("s1", '@"My File.md"', "file"), true);
  assert.equal(await open("s1", "@old.md"), true);
  assert.equal(await open("s1", "@old.md", "session"), false);
  assert.equal(await open("s1", "@docs/", "folder"), false);
  assert.equal(await open("s1", "@unknown"), false);
  assert.deepEqual(calls, [["skill", "/skill", undefined], ["reference", '@"My File.md"', "file"], ["reference", "@old.md", "file"]]);
});
