// dsh-awesome-hud — v0.28.0：便笺悬停预览回归。
// 覆盖：200ms 延迟与贴边定位、高度上限、标题/图片/正文只读展示、图片不可点击放大、入框保持、框内滚动与外部滚动收起。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { extractConst, extractFunction, clientSource as source, hudClient } from "./helpers/client-harness.mjs";

const dict = hudClient().dictionaries[0].zh;
const textOf = (node) => (typeof node === "string" ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(""));
const byClass = (node, name) => {
  const out = [];
  const visit = (item) => {
    if (item === null || item === undefined) return;
    if (Array.isArray(item)) { item.forEach(visit); return; }
    if (typeof item !== "object") return;
    if (typeof item.props?.className === "string" && item.props.className.split(/\s+/u).includes(name)) out.push(item);
    visit(item.children);
  };
  visit(node);
  return out;
};
const settle = () => new Promise((resolve) => setImmediate(resolve));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 便笺悬停预览的渲染运行时：保留 hooks 状态/ref，手动触发渲染与效果。 */
function loadNoteHoverUi(options = {}) {
  const states = [];
  const refs = [];
  const effects = [];
  const cleanups = [];
  const listeners = new Map();
  let stateCursor = 0;
  let refCursor = 0;
  let blobSeq = 0;
  const storage = new Map(Object.entries(options.storage ?? {}));
  const write = (key, value) => { storage.set(key, String(value)); };
  const urlApi = { createObjectURL: () => `blob:note-${++blobSeq}`, revokeObjectURL() {} };
  const sandboxGlobal = {
    setTimeout, clearTimeout, innerWidth: 1280, innerHeight: 800,
    URL: urlApi,
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: write, removeItem: (key) => storage.delete(key) },
    addEventListener(type, fn) {
      const bucket = listeners.get(type) ?? new Set();
      bucket.add(fn);
      listeners.set(type, bucket);
    },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
  };
  const context = vm.createContext({
    ctx: { get: () => undefined },
    globalThis: sandboxGlobal,
    window: sandboxGlobal,
    localStorage: sandboxGlobal.localStorage,
    document: { body: {}, addEventListener() {}, removeEventListener() {} },
    indexedDB: undefined,
    URL: urlApi,
    Date, JSON, Object, Array, String, Number, Boolean, Set, Map, Math, Promise, console, setTimeout, clearTimeout,
    t: (key) => dict[key] ?? key,
    interpolate: (template, values) => String(template).replace(/\{(\w+)\}/g, (match, key) => String(values?.[key] ?? "")),
    toast: () => {},
    copyNoteImage: async () => true,
    Icon: (props) => ({ type: "Icon", props: props ?? {}, children: [] }),
    officialIcon: () => null,
    HudSelect: "HudSelect",
    FoldChevron: (props) => ({ type: "FoldChevron", props: props ?? {}, children: [] }),
    IME_INPUT_PROPS: {},
    composingInputs: new WeakSet(),
    isImeComposing: () => false,
    Icons: {},
    useComposerHasContent: () => false,
    readComposerForNote: async () => ({ text: "", files: [], skippedFiles: 0 }),
    resolveComposerTarget: () => "s1",
    replaceComposerWithNote: () => {},
    migrateWorkspaceStorage: () => ({ migrated: false }),
    loadJsonStorage: (key) => (storage.has(key) ? JSON.parse(storage.get(key)) : null),
    subscribePanelPrefs: () => () => {},
    subscribeHud: () => () => {},
    subscribeSidebar: () => () => {},
    getPanelSide: () => "right",
    react_dom: { createPortal: (node) => node },
  });
  context.react = {
    Fragment: "fragment",
    createElement: (type, props, ...children) => ({
      type,
      props: children.length === 0 ? (props ?? {}) : { ...(props ?? {}), children: children.length === 1 ? children[0] : children },
      children,
    }),
    useState(init) {
      const index = stateCursor++;
      if (!(index in states)) states[index] = typeof init === "function" ? init() : init;
      return [states[index], (next) => { states[index] = typeof next === "function" ? next(states[index]) : next; }];
    },
    useRef(value) {
      const index = refCursor++;
      if (!(index in refs)) refs[index] = { current: value };
      return refs[index];
    },
    useEffect(effect) { effects.push(effect); },
    useCallback(fn) { return fn; },
    useMemo(fn) { return fn(); },
  };
  vm.runInContext(`
    const NOTE_NATIVE_SCROLL = false;
    const NOTES_STORAGE_KEY = "dsh-awesome-hud:notes";
    const NOTE_STORAGE_VERSION = 4;
    const NOTE_DEFAULT_HEIGHT = 180;
    const NOTE_CHANGE_EVENT = "dsh-awesome-hud:note-change";
    const NOTE_MAX_IMAGES = 20;
    const NOTE_IMAGE_DB = "dsh-awesome-hud";
    const NOTE_IMAGE_STORE = "noteImages";
    const NOTE_COUNT_MIN = 5;
    const NOTE_COUNT_MAX = 20;
    const NOTE_COUNT_DEFAULT = 5;
    const FILE_TIP_DELAY_MS = 200;
    const HOVER_TIP_CLOSE_DELAY_MS = 200;
    const HUD_HOVERCARD_GAP = 10;
    const HUD_HOVERCARD_MARGIN = 8;
    function normalizeNoteMaxCount(value) {
      const number = Number(value);
      return Number.isFinite(number) ? Math.min(NOTE_COUNT_MAX, Math.max(NOTE_COUNT_MIN, Math.round(number))) : NOTE_COUNT_DEFAULT;
    }
    ${extractFunction("hudOutsideTipPlacement")}
    ${extractFunction("hudOutsideTipStyle")}
    ${extractFunction("cancelHoverTipClose")}
    ${extractFunction("armHoverTipClose")}
    ${extractFunction("positionNoteMirror")}
    ${extractFunction("defaultNoteTitle")}
    ${extractFunction("newNoteId")}
    ${extractFunction("nextNoteNumber")}
    ${extractFunction("normalizeNoteDocument")}
    ${extractFunction("readNoteDocument")}
    ${extractFunction("initialNoteDocument")}
    ${extractFunction("persistNoteDocument")}
    ${extractFunction("noteScope")}
    ${extractFunction("publishNoteChange")}
    ${extractFunction("noteImageAcceptable")}
    ${extractFunction("notePasteImageFiles")}
    ${extractFunction("noteMergeImages")}
    const noteImageMemory = new Map();
    let noteImageDbPromise = null;
    ${extractFunction("openNoteImageDb")}
    ${extractFunction("noteImageRequest")}
    async ${extractFunction("readNoteImageValue")}
    async ${extractFunction("writeNoteImageMap")}
    ${extractFunction("hydrateNoteImages")}
    ${extractFunction("dehydrateNoteImages")}
    ${extractFunction("releaseNoteImage")}
    ${extractFunction("sameOrder")}
    ${extractFunction("dropIndexAt")}
    ${extractFunction("noteImageDragReached")}
    ${extractFunction("noteImageDropIndex")}
    ${extractFunction("previewModuleOrder")}
    ${extractFunction("previewOffsets")}
    ${extractFunction("suppressNativeDragImage")}
    ${extractFunction("ModuleHead")}
    ${extractFunction("noteCountBadge")}
    ${extractFunction("NoteConfirmDialog")}
    ${extractFunction("useOverlayDismiss")}
    const noteImageWriteQueues = new Map();
    const openNoteFloat = () => false;
    ${extractFunction("NoteImageLightbox")}
    ${extractFunction("noteRelativeAge")}
    ${extractConst("NOTE_MENU_ICON_SHAPES")}
    ${extractFunction("noteMenuIcon")}
    ${extractFunction("noteTokenSegments")}
    ${extractFunction("noteImageRefLabel")}
    ${extractFunction("normalizeNoteImageRefs")}
    ${extractFunction("noteReplaceImageRefRange")}
    ${extractFunction("noteTextEdit")}
    ${extractFunction("normalizeNoteMentionKinds")}
    ${extractFunction("moveNoteMentionKinds")}
    ${extractFunction("reconcileNoteImageRefs")}
    ${extractFunction("renumberNoteImageRefs")}
    ${extractFunction("noteMirrorSegments")}
    ${extractFunction("noteFindMatches")}
    ${extractFunction("replaceNoteMatches")}
    ${extractFunction("markNoteFindMatch")}
    ${extractFunction("revealNoteTextRange")}
    const composerNoteRequests = [];
    const composerNoteRequestListeners = new Set();
    ${extractFunction("noteHoverCardContent")}
    ${extractFunction("NoteModule")}
    this.NoteModule = NoteModule;
  `, context);
  const render = (props = {}) => {
    stateCursor = 0;
    refCursor = 0;
    effects.length = 0;
    return context.NoteModule({
      sessionId: "s1", workspaceKey: "/tmp/w", workspaceCandidates: [], sendSessionId: "s1", noteMaxCount: 5,
      fold: false, onFold() {}, ...props,
    });
  };
  const flush = () => {
    for (const effect of effects.splice(0)) {
      const cleanup = effect();
      if (typeof cleanup === "function") cleanups.push(cleanup);
    }
  };
  const emit = (type, event) => { for (const fn of [...(listeners.get(type) ?? [])]) fn(event); };
  return {
    render, flush, emit,
    seedImages: (images) => context.writeNoteImageMap("/tmp/w", { n1: images }),
    storage, states, refs, context,
    cleanupAll: () => { for (const fn of cleanups.splice(0)) fn(); },
  };
}

const NOTES = [
  {
    id: "n1",
    title: "会议纪要",
    text: "第一行内容\n第二行：这是一段用于检查便笺悬停预览的较长正文，包含换行与标点。",
    updatedAt: 1,
  },
  { id: "n2", title: "第二条", text: "", updatedAt: 2 },
];
const storage = { "dsh-awesome-hud:notes": JSON.stringify({ "/tmp/w": { v: 4, height: 180, notes: NOTES } }) };
const panelRect = { left: 930, right: 1230, top: 90, bottom: 700, width: 300, height: 610 };
const hoverAnchor = {
  isConnected: true,
  closest: (selector) => (selector === ".hud-panel" ? { getBoundingClientRect: () => panelRect } : null),
  getBoundingClientRect: () => ({ left: 950, right: 1210, top: 130, bottom: 170, width: 260, height: 40 }),
};

test("便笺悬停预览：200ms 后贴边展示标题、图片缩略图与正文，卡片限高可滚动且只读", async () => {
  const ui = loadNoteHoverUi({ storage });
  await ui.seedImages([
    { id: "img1", type: "image/png", name: "one.png", blob: {} },
    { id: "img2", type: "image/jpeg", name: "two.jpg", blob: {} },
  ]);
  let tree = ui.render();
  const bar = byClass(tree, "hud-note-bar")[0];
  assert.equal(typeof bar.props.onMouseEnter, "function", "便笺条绑定悬停事件");
  assert.equal(typeof bar.props.onMouseLeave, "function");

  // 离开早于 200ms 时不显示，也不遗留定时器。
  bar.props.onMouseEnter({ currentTarget: hoverAnchor });
  bar.props.onMouseLeave();
  await wait(80);
  assert.equal(byClass(ui.render(), "hud-note-tip").length, 0, "未满 200ms 不显示");

  bar.props.onMouseEnter({ currentTarget: hoverAnchor });
  await wait(80);
  assert.equal(byClass(ui.render(), "hud-note-tip").length, 0, "80ms 时仍不显示");
  await wait(160);
  tree = ui.render();
  let tip = byClass(tree, "hud-note-tip")[0];
  assert.ok(tip, "悬停 200ms 后显示便笺悬停框");
  assert.equal(tip.props.role, "tooltip");
  assert.equal(tip.props["data-hud-tip"], "note");
  assert.deepEqual(JSON.parse(JSON.stringify(tip.props.style)), { right: 360, top: 130, maxWidth: 244, maxHeight: 320 }, "贴面板外侧定位并限制最大高度");

  // 标题行：便笺模块图标 + 标题。
  const titleRow = byClass(tip, "hud-hovercard-title-row")[0];
  assert.ok(titleRow, "标题行使用带图标布局");
  const noteIcon = byClass(titleRow, "hud-hovercard-leading-icon")[0].children[0];
  assert.equal(noteIcon.props.name, "note");
  assert.equal(noteIcon.props.size, 16);
  assert.equal(textOf(byClass(titleRow, "hud-hovercard-title-text")[0]), "会议纪要");

  // 图片异步加载：显示两张缩略图，且没有点击放大/按钮交互。
  for (let index = 0; index < 4; index += 1) await settle();
  tree = ui.render();
  tip = byClass(tree, "hud-note-tip")[0];
  const thumbs = byClass(tip, "hud-note-tip-image");
  assert.equal(thumbs.length, 2, "显示便笺插入的两张图片缩略图");
  for (const thumb of thumbs) {
    const img = thumb.children[0];
    assert.equal(img.type, "img");
    assert.match(img.props.src, /^blob:note-/);
    assert.equal(img.props.draggable, false);
    assert.equal(img.props.onClick, undefined, "缩略图不绑定点击放大");
    assert.equal(thumb.props.onClick, undefined);
  }
  assert.equal(byClass(tip, "hud-note-lightbox").length, 0, "悬停框内不出现放大预览层");

  // 正文：静态文本保留换行，不含输入控件。
  const body = byClass(tip, "hud-note-tip-text")[0];
  assert.ok(body, "展示便笺正文");
  assert.equal(body.children[0], NOTES[0].text);
  assert.equal(body.props.contentEditable, undefined);
  assert.equal(textOf(tip).includes(NOTES[0].text), true);
  assert.equal(byClass(tip, "hud-note-area").length, 0, "悬停框不含可编辑输入框");
  assert.equal(byClass(tip, "hud-note-title-input").length, 0);
  const controls = [];
  const visit = (node) => {
    if (node === null || node === undefined) return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (typeof node !== "object") return;
    if (node.type === "button" || node.type === "textarea" || node.type === "input") controls.push(node.type);
    visit(node.children);
  };
  visit(tip);
  assert.deepEqual(controls, [], "悬停预览内没有按钮或输入控件");

  // 样式：卡片限高并允许上下滚动；正文保留换行；缩略图不接收指针事件。
  assert.match(source, /\.hud-info-tip\.hud-note-tip\{max-height:320px;overflow-y:auto\}/);
  assert.match(source, /\.hud-note-tip-text\{[^}]*white-space:pre-wrap[^}]*\}/);
  assert.match(source, /\.hud-note-tip-image img\{[^}]*pointer-events:none[^}]*\}/);
  assert.match(source, /\.hud-note-tip-images\{[^}]*flex-wrap:nowrap[^}]*overflow-x:auto[^}]*overscroll-behavior-x:contain/);
  assert.match(source, /\.hud-note-tip-images::-webkit-scrollbar\{height:0;display:none\}/);
  assert.match(source, /\.hud-note-tip-image\{[^}]*width:16px;height:16px[^}]*border-radius:4px/);
});

test("便笺悬停交互：移入卡片保持、延迟收起，框内滚动不关闭，外部滚动关闭", async () => {
  const ui = loadNoteHoverUi({ storage });
  let tree = ui.render();
  const bar = byClass(tree, "hud-note-bar")[0];
  bar.props.onMouseEnter({ currentTarget: hoverAnchor });
  await wait(230);
  tree = ui.render();
  let tip = byClass(tree, "hud-note-tip")[0];
  assert.ok(tip);
  tip.props.onMouseEnter();
  bar.props.onMouseLeave();
  await wait(120);
  assert.equal(byClass(ui.render(), "hud-note-tip").length, 1, "移入卡片后延迟期间保持展示");

  // 执行效果后绑定了滚动监听；将 ref 指向模拟卡片节点以区分框内与外部滚动。
  const tipRef = byClass(ui.render(), "hud-note-tip")[0].props.ref;
  const inside = { tag: "in" };
  const outside = { tag: "out" };
  tipRef.current = { contains: (target) => target === inside };
  ui.flush();
  ui.emit("scroll", { target: inside });
  assert.equal(byClass(ui.render(), "hud-note-tip").length, 1, "卡片内滚动查看长正文不关闭悬停框");
  ui.emit("scroll", { target: outside });
  assert.equal(byClass(ui.render(), "hud-note-tip").length, 0, "外部滚动收起悬停框");

  // 离开卡片后满 200ms 收起。
  tree = ui.render();
  bar.props.onMouseEnter({ currentTarget: hoverAnchor });
  await wait(230);
  tree = ui.render();
  tip = byClass(tree, "hud-note-tip")[0];
  assert.ok(tip, "重新悬停显示悬停框");
  tip.props.onMouseLeave();
  await wait(100);
  assert.equal(byClass(ui.render(), "hud-note-tip").length, 1, "离开未满 200ms 仍展示");
  await wait(140);
  assert.equal(byClass(ui.render(), "hud-note-tip").length, 0, "离开卡片满 200ms 后收起");
  ui.cleanupAll();
});

test("便笺悬停预览文案与文档接线", () => {
  const { zh, en } = hudClient().dictionaries[0];
  const entries = vm.runInNewContext(`${extractConst("CHANGELOG_ENTRIES")}\nCHANGELOG_ENTRIES;`);
  const release = Array.from(entries).find((item) => item.version === "v0.28.0");
  assert.ok(Array.from(release.groups[0].items).includes("changelog0280NoteHover"));
  assert.equal(typeof zh.changelog0280NoteHover, "string");
  assert.equal(typeof en.changelog0280NoteHover, "string");
  assert.match(zh.guideNoteList, /悬停 0\.2 秒可看只读预览/);
  assert.match(en.guideNoteList, /rest 0\.2 seconds for a preview with images/);
  assert.match(source, /className: "hud-info-tip hud-session-tip hud-note-tip"/);
  assert.match(source, /noteHoverCardContent\(hoverTip\)/);
  assert.match(source, /onMouseEnter: \(event\) => scheduleNoteHover\(event, note\)/);
  assert.match(source, /maxHeight: Math\.min\(style\.maxHeight, 320\)/);
});