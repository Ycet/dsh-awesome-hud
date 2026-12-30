// dsh-awesome-hud — v0.20.0 便笺模块渲染：列表视图 / 编辑视图（状态化 hooks 运行时）
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { clientSource as source, extractFunction, extractConst, nodes, hudClient } from './helpers/client-harness.mjs';

const locales = hudClient().dictionaries[0];
const cls = (node) => node?.props?.className;
const byClass = (node, name) => nodes(node).filter((child) => typeof cls(child) === 'string' && cls(child) === name);
const textOf = (node) => (typeof node === 'string' ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(''));

/** 便笺模块的渲染运行时：hooks 槽位跨重渲染保留，setState 后由测试手动重渲染。 */
function loadNoteUi(options = {}) {
  const states = [];
  const refs = [];
  const effects = [];
  const listeners = new Map();
  const timers = new Map();
  let nextTimer = 0;
  let stateCursor = 0;
  let refCursor = 0;
  const toasts = [];
  const storage = new Map(Object.entries(options.storage ?? {}));
  const write = (key, value) => {
    if (options.failWrites?.()) throw new DOMException('模拟配额不足', 'QuotaExceededError');
    storage.set(key, String(value));
  };
  const dictionary = {
    noteDefaultTitle: '便笺{count}', noteUntitled: '未命名便笺', noteEmpty: '还没有便笺，点「添加便笺」新建。',
    noteAdd: '添加便笺', noteCreateFromChat: '从聊天创建', noteDeleteAll: '删除全部便笺',
    noteDeleteAllTitle: '删除全部便笺', noteDeleteAllNote: '将删除全部 {count} 条便笺及其图片，此操作不可撤销。',
    noteDeleteAllConfirm: '删除全部', noteDeleteTitle: '删除便笺', noteDeleteNote: '将删除「{title}」及其图片，此操作不可撤销。',
    noteDeleteConfirm: '删除', noteDelete: '删除便笺', noteCopy: '复制便笺', noteCopySuffix: '_副本', noteEdit: '编辑便笺', noteBack: '返回便笺列表',
    noteAddToInput: '添加至输入框',
    noteDrag: '拖动排序', noteTitlePlaceholder: '便笺标题', noteStorageUnavailable: '保存失败：无法写入本地存储',
    noteLimitReached: '便笺数量已达上限 {count} 条，请在 HUD 设置中调整', noteImageRemove: '移除图片', noteImageReference: locales[options.language ?? 'zh'].noteImageReference,
    noteImageRefText: locales[options.language ?? 'zh'].noteImageRefText,
    noteImageCopy: '复制图片', noteImageCopied: '已复制图片', noteImageCopyFailed: '复制图片失败',
    noteImageLimit: '便笺最多保存 {count} 张图片', noteImageStorageUnavailable: '当前环境无法持久化图片',
    noteClear: '清空', noteClearImages: '清空图片', noteClearText: '清空文字', noteClearAll: '清空全部', noteUndo: '撤回', noteClearFailed: '清空失败', noteImportFromChat: '从聊天导入',
    noteFindCount: '{index}/{count}',
    noteImportEmpty: '输入框里没有内容', noteSendToChat: '添加至聊天', noteConfirmOverwrite: '清空并写入',
    noteModule: '便笺', noteImportSkippedFiles: '跳过 {count} 个附件',
  };
  const context = vm.createContext({
    ctx: { get: name => name === 'fileDrag' ? options.fileDrag : undefined },
    globalThis: {
      setTimeout(fn) { const id = ++nextTimer; timers.set(id, fn); return id; },
      clearTimeout(id) { timers.delete(id); },
      localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: write, removeItem: (key) => storage.delete(key) },
      addEventListener(type, fn) {
        const bucket = listeners.get(type) ?? new Set();
        bucket.add(fn);
        listeners.set(type, bucket);
      },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    },
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: write, removeItem: (key) => storage.delete(key) },
    Date, JSON, Object, Array, String, Number, Boolean, Set, Map, Math, Promise, console, setTimeout, clearTimeout,
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    indexedDB: undefined,
    document: { body: {}, addEventListener() {}, removeEventListener() {} },
    t: (key) => dictionary[key] ?? key,
    interpolate: (template, values) => String(template).replace(/\{(\w+)\}/g, (match, key) => String(values?.[key] ?? '')),
    toast: (message, kind) => toasts.push({ message, kind }),
    copyNoteImage: options.copyNoteImage ?? (async () => true),
    Icon: 'Icon',
    officialIcon: (name) => ({ IconUndoOutlineRegular: options.undoIcon, IconSearchOutlineRegular: options.searchIcon }[name] ?? null),
    HudSelect: 'HudSelect',
    // v0.22.3：模块头的折叠箭头改为官方 chevron 组件，沙箱给出同名桩。
    FoldChevron: (props) => ({ type: 'FoldChevron', props: props ?? {}, children: [] }),
    IME_INPUT_PROPS: {},
    composingInputs: new WeakSet(),
    isImeComposing: () => false,
    Icons: {},
    useComposerHasContent: () => options.composerHasContent === true,
    readComposerForNote: async () => options.composerContent ?? { text: '', files: [], skippedFiles: 0 },
    resolveComposerTarget: () => options.targetSessionId ?? 's1',
    replaceComposerWithNote: () => {},
    migrateWorkspaceStorage: () => ({ migrated: false }),
    loadJsonStorage: (key) => (storage.has(key) ? JSON.parse(storage.get(key)) : null),
  });
  context.react = {
    Fragment: 'fragment',
    createElement: (type, props, ...children) => ({
      type,
      props: children.length === 0 ? (props ?? {}) : { ...(props ?? {}), children: children.length === 1 ? children[0] : children },
      children,
    }),
    useState(init) {
      const index = stateCursor++;
      if (!(index in states)) states[index] = typeof init === 'function' ? init() : init;
      return [states[index], (next) => { states[index] = typeof next === 'function' ? next(states[index]) : next; }];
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
  context.react_dom = { createPortal: (node) => node };
  vm.runInContext(`
    const NOTE_NATIVE_SCROLL = ${options.nativeScroll === true};
    ${extractFunction('positionNoteMirror')}
    const NOTES_STORAGE_KEY = 'dsh-awesome-hud:notes';
    const NOTE_STORAGE_VERSION = 4;
    const NOTE_DEFAULT_HEIGHT = 180;
    const NOTE_CHANGE_EVENT = 'dsh-awesome-hud:note-change';
    const NOTE_MAX_IMAGES = 20;
    const NOTE_IMAGE_DB = 'dsh-awesome-hud';
    const NOTE_IMAGE_STORE = 'noteImages';
    const NOTE_COUNT_MIN = 5;
    const NOTE_COUNT_MAX = 20;
    const NOTE_COUNT_DEFAULT = 5;
    function normalizeNoteMaxCount(value) {
      const number = Number(value);
      return Number.isFinite(number) ? Math.min(NOTE_COUNT_MAX, Math.max(NOTE_COUNT_MIN, Math.round(number))) : NOTE_COUNT_DEFAULT;
    }
    ${extractFunction('defaultNoteTitle')}
    ${extractFunction('newNoteId')}
    ${extractFunction('nextNoteNumber')}
    ${extractFunction('normalizeNoteDocument')}
    ${extractFunction('readNoteDocument')}
    ${extractFunction('initialNoteDocument')}
    ${extractFunction('persistNoteDocument')}
    ${extractFunction('noteScope')}
    ${extractFunction('publishNoteChange')}
    ${extractFunction('noteImageAcceptable')}
    ${extractFunction('notePasteImageFiles')}
    ${extractFunction('noteMergeImages')}
    const noteImageMemory = new Map();
    let noteImageDbPromise = null;
    ${extractFunction('openNoteImageDb')}
    ${extractFunction('noteImageRequest')}
    async ${extractFunction('readNoteImageValue')}
    async ${extractFunction('writeNoteImageMap')}
    ${extractFunction('hydrateNoteImages')}
    ${extractFunction('dehydrateNoteImages')}
    ${extractFunction('releaseNoteImage')}
    ${extractFunction('sameOrder')}
    ${extractFunction('dropIndexAt')}
    ${extractFunction('noteImageDragReached')}
    ${extractFunction('noteImageDropIndex')}
    ${extractFunction('previewModuleOrder')}
    ${extractFunction('previewOffsets')}
    ${extractFunction('suppressNativeDragImage')}
    ${extractFunction('ModuleHead')}
    ${extractFunction('noteCountBadge')}
    ${extractFunction('NoteConfirmDialog')}
    ${extractFunction('useOverlayDismiss')}
    const noteImageWriteQueues = new Map();
    const openNoteFloat = () => false;
    ${extractFunction('NoteImageLightbox')}
    ${extractFunction('noteRelativeAge')}
    ${extractConst('NOTE_MENU_ICON_SHAPES')}
    ${extractFunction('noteMenuIcon')}
    ${extractFunction('noteTokenSegments')}
    ${extractFunction('noteImageRefLabel')}
    ${extractFunction('normalizeNoteImageRefs')}
    ${extractFunction('noteReplaceImageRefRange')}
    ${extractFunction('noteTextEdit')}
    ${extractFunction('normalizeNoteMentionKinds')}
    ${extractFunction('moveNoteMentionKinds')}
    ${extractFunction('reconcileNoteImageRefs')}
    ${extractFunction('renumberNoteImageRefs')}
    ${extractFunction('noteMirrorSegments')}
    ${extractFunction('noteFindMatches')}
    ${extractFunction('replaceNoteMatches')}
    ${extractFunction('markNoteFindMatch')}
    ${extractFunction('revealNoteTextRange')}
    const composerNoteRequests = [];
    const composerNoteRequestListeners = new Set();
    this.composerNoteRequests = composerNoteRequests;
    ${extractFunction('NoteModule')}
    this.NoteModule = NoteModule;
  `, context);
  const render = (props = {}, presets) => {
    stateCursor = 0;
    refCursor = 0;
    effects.length = 0;
    if (presets !== undefined) {
      for (let index = 0; index < presets.length; index += 1) states[index] = presets[index];
    }
    return context.NoteModule({
      sessionId: 's1', workspaceKey: '/tmp/w', workspaceCandidates: [], sendSessionId: 's1', noteMaxCount: 5,
      fold: false, onFold() {}, ...props,
    });
  };
  const flush = () => { for (const effect of effects.splice(0)) { const cleanup = effect(); if (typeof cleanup === 'function') cleanup(); } };
  const emit = (type, event) => {
    for (const fn of [...(listeners.get(type) ?? [])]) fn(event);
  };
  const runTimers = () => { for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } };
  return { render, flush, toasts, states, storage, emit, listeners, runTimers,
    storedImages: () => context.readNoteImageValue('/tmp/w'),
    mountEffects: () => effects.splice(0).map(effect => effect()),
    seedImages: (images, key = '/tmp/w') => context.writeNoteImageMap(key, images), requests: context.composerNoteRequests };
}

test('列表视图：空态标题与提示 + 两个半宽按钮 + 空列表不显示删除全部', () => {
  const ui = loadNoteUi({ storage: { 'dsh-awesome-hud:notes': JSON.stringify({}) } });
  const tree = ui.render();
  assert.equal(byClass(tree, 'hud-note-empty').length, 1);
  const row = byClass(tree, 'hud-note-list-actions')[0];
  assert.equal(row.children.filter((child) => child.type === 'button').length, 2);
  const deleteAll = nodes(tree).find((node) => typeof cls(node) === 'string' && cls(node).includes('hud-note-delete-all'));
  assert.equal(deleteAll, undefined);
});

test('列表视图：便笺条（拖动条 / 可点击标题 / @ / 复制与删除按钮）', () => {
  const storage = {
    'dsh-awesome-hud:notes': JSON.stringify({
      '/tmp/w': { v: 4, height: 180, notes: [{ id: 'n1', title: '便笺1', text: '第一条', updatedAt: 1 }] },
    }),
  };
  const ui = loadNoteUi({ storage });
  const tree = ui.render();
  const bar = byClass(tree, 'hud-note-bar')[0];
  assert.ok(bar, '应渲染便笺条');
  assert.equal(byClass(bar, 'hud-note-grip').length, 1);
  const title = byClass(bar, 'hud-note-bar-title')[0];
  assert.equal(textOf(title), '便笺1');
  // v0.20.1：标题即可点击进入编辑视图；编辑按钮移除。
  assert.equal(title.props.role, 'button');
  assert.equal(typeof title.props.onClick, 'function');
  const actions = byClass(bar, 'hud-note-bar-actions')[0];
  const buttons = actions.children
    .flatMap((child) => (child.type === 'fragment' ? child.children : [child]))
    .filter((child) => child.type === 'button');
  // v0.22.0：@（引用到输入框）放在复制按钮左侧，操作区共三个按钮。
  assert.equal(buttons.length, 3, '操作区为 @ + 复制 + 删除');
  assert.equal(buttons[0].props['aria-label'], '添加至输入框');
  assert.equal(buttons[1].props['aria-label'], '复制便笺');
  assert.equal(buttons[2].props['aria-label'], '删除便笺');
});

test('编辑视图：返回 + 可编辑标题 + 图片区 + 共用高度 + 三个动作按钮', () => {
  const note = { id: 'n1', title: '便笺1', text: '第一条', updatedAt: 1 };
  const storage = { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 220, notes: [note] } }) };
  const ui = loadNoteUi({ storage });
  const doc = { notes: [note], height: 220, legacy: false };
  const tree = ui.render({}, [doc, { noteId: 'n1' }, []]);
  assert.equal(byClass(tree, 'hud-note-back').length, 1);
  const title = byClass(tree, 'hud-note-title-input')[0];
  assert.equal(title.props.value, '便笺1');
  const area = byClass(tree, 'hud-note-area')[0];
  assert.equal(area.props.value, '第一条');
  assert.equal(area.props.style.height, '220px');
  const buttons = nodes(byClass(tree, 'hud-note-buttons')[0]).filter((node) => node.type === 'button');
  assert.equal(byClass(tree, 'hud-note-clear')[0].props.label, '清空');
  assert.deepEqual(buttons.map(textOf), ['从聊天导入', '添加至聊天']);
});

test('编辑视图：标题与正文输入即保存（写回 localStorage 的对应便笺）', () => {
  const note = { id: 'n1', title: '便笺1', text: '旧', updatedAt: 1 };
  const storage = { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: [note] } }) };
  const ui = loadNoteUi({ storage });
  const doc = { notes: [note], height: 180, legacy: false };
  let tree = ui.render({}, [doc, { noteId: 'n1' }, []]);
  byClass(tree, 'hud-note-title-input')[0].props.onChange({ target: { value: '新标题' } });
  tree = ui.render();
  byClass(tree, 'hud-note-area')[0].props.onChange({ target: { value: '新正文' } });
  ui.flush();
  const stored = JSON.parse(ui.storage.get('dsh-awesome-hud:notes'));
  assert.equal(stored['/tmp/w'].notes[0].title, '新标题');
  assert.equal(stored['/tmp/w'].notes[0].text, '新正文');
});

test('列表视图：删除单条改为行内二次确认（取消 / 确认），不再弹窗', () => {
  const note = { id: 'n1', title: '便笺1', text: 'x', updatedAt: 1 };
  const storage = { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: [note] } }) };
  const ui = loadNoteUi({ storage });
  let tree = ui.render({}, [{ notes: [note], height: 180, legacy: false }, null, []]);
  const actionsOf = () => byClass(byClass(tree, 'hud-note-bar')[0], 'hud-note-bar-actions')[0];
  const buttonsOf = () => actionsOf().children
    .flatMap((child) => (child.type === 'fragment' ? child.children : [child]))
    .filter((child) => child.type === 'button');
  buttonsOf().find((child) => child.props['aria-label'] === '删除便笺').props.onClick();
  tree = ui.render();
  // 行内确认：取消（close）+ 确认（check，红色），没有弹窗。
  const confirmButtons = nodes(actionsOf()).filter((child) => child.type === 'button');
  assert.equal(confirmButtons.length, 2, '删除按钮换成取消 + 确认');
  assert.deepEqual(confirmButtons.map((child) => child.props.key), ['cancel', 'confirm'], '确认态按钮使用独立 key');
  assert.ok(nodes(confirmButtons[0]).some((node) => node?.props?.name === 'close'), '取消按钮用叉号图标');
  assert.ok(nodes(confirmButtons[1]).some((node) => node?.props?.name === 'check'), '确认按钮用对勾图标');
  let blurred = 0;
  confirmButtons[0].props.onClick({ currentTarget: { blur() { blurred += 1; } } });
  tree = ui.render();
  assert.equal(blurred, 1, '点击取消必须释放操作区焦点');
  assert.equal(nodes(actionsOf()).filter((child) => child.type === 'button').length, 3, '取消后回到 @ + 复制 + 删除');
  assert.deepEqual(buttonsOf().map((child) => child.props.key), ['at', 'copy', 'delete'], '常规与确认态 key 不同，取消按钮不会被复用为 @');
  assert.equal(byClass(tree, 'hud-note-bar')[0].props['data-confirming'], undefined, '取消后退出确认态');
  assert.equal(JSON.parse(ui.storage.get('dsh-awesome-hud:notes'))['/tmp/w'].notes.length, 1, '取消后便笺仍在');

  // 再次删除并确认 → 真正删除。
  buttonsOf().find((child) => child.props['aria-label'] === '删除便笺').props.onClick();
  tree = ui.render();
  buttonsOf().find((child) => child.props['aria-label'] === '删除便笺').props.onClick();
  ui.flush();
  assert.equal(JSON.parse(ui.storage.get('dsh-awesome-hud:notes'))['/tmp/w'].notes.length, 0, '确认后删除');
});

test('编辑视图：标题清空后失焦自动补「便笺n」，编号取现有最大编号 + 1', () => {
  const first = { id: 'n1', title: '便笺1', text: 'a', updatedAt: 1 };
  const second = { id: 'n2', title: '便笺4', text: 'b', updatedAt: 2 };
  const storage = { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: [first, second] } }) };
  const ui = loadNoteUi({ storage });
  let tree = ui.render({}, [{ notes: [first, second], height: 180, legacy: false }, { noteId: 'n1' }, []]);
  const title = byClass(tree, 'hud-note-title-input')[0];
  title.props.onChange({ target: { value: '' } });
  tree = ui.render();
  byClass(tree, 'hud-note-title-input')[0].props.onBlur();
  ui.flush();
  const stored = JSON.parse(ui.storage.get('dsh-awesome-hud:notes'));
  assert.equal(stored['/tmp/w'].notes[0].title, '便笺5', '应取现有最大值 4 再加 1');
});

test('v0.25.3 图片拖动阈值与槽位纯函数：水平 8px 激活、按中心距离找最近槽位', () => {
  const context = vm.createContext({});
  vm.runInContext(`${extractFunction('noteImageDragReached')}\n${extractFunction('noteImageDropIndex')}\nthis.api = { noteImageDragReached, noteImageDropIndex };`, context);
  const { noteImageDragReached: reached, noteImageDropIndex: drop } = context.api;
  assert.equal(reached(100, 100, 107, 100), false, '7px 尚未激活');
  assert.equal(reached(100, 100, 92, 100), true, '反向水平 8px 同样激活');
  assert.equal(reached(100, 100, 108, 100), true, '水平 8px 激活');
  assert.equal(reached(100, 100, 109, 100), true);
  assert.equal(reached(100, 100, 108, 108), false, '垂直分量不小时不激活');
  assert.equal(reached(100, 100, 100, 130), false, '纯垂直拖动不激活');
  assert.equal(reached(NaN, 100, 120, 100), false);
  // 三个 64px 槽位：中心 32 / 102 / 172，分界 67 / 137。
  assert.equal(drop([0, 70, 140], [64, 64, 64], 50), 0);
  assert.equal(drop([0, 70, 140], [64, 64, 64], 67), 0, '正中间等距时保持前一个槽位，避免边界抖动');
  assert.equal(drop([0, 70, 140], [64, 64, 64], 68), 1);
  assert.equal(drop([0, 70, 140], [64, 64, 64], 136), 1);
  assert.equal(drop([0, 70, 140], [64, 64, 64], 138), 2);
  assert.equal(drop([], [], 30), -1);
  assert.equal(drop([0], [64], NaN), -1);
});

test('v0.25.3 图片拖动：轻微拖动不进入拖动、不换位，普通点击仍可打开大图；越过阈值与槽位中点才换位', () => {
  const note = { id: 'n1', title: '便笺1', text: 'x', updatedAt: 1 };
  const storage = { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: [note] } }) };
  const doc = { notes: [note], height: 180, legacy: false };
  const images = [
    { id: 'a', url: 'blob:a', type: 'image/png', name: 'a.png', blob: {} },
    { id: 'b', url: 'blob:b', type: 'image/png', name: 'b.png', blob: {} },
    { id: 'c', url: 'blob:c', type: 'image/png', name: 'c.png', blob: {} },
  ];
  const rects = [100, 170, 240].map((left) => ({ left, top: 0, width: 64, height: 64, right: left + 64, bottom: 64 }));
  const fakeStrip = () => {
    const strip = { scrollLeft: 0, children: rects.map((rect) => ({ getBoundingClientRect: () => rect })), getBoundingClientRect: () => ({ left: 100, top: 0, width: 204, height: 64, right: 304, bottom: 64 }) };
    return strip;
  };
  const presets = [doc, { noteId: 'n1' }, images];
  const pointerDown = (ui, tree, index, clientX) => {
    const strip = byClass(tree, 'hud-note-images')[0];
    assert.ok(strip, '编辑视图应渲染缩略图栏');
    strip.props.ref.current = fakeStrip();
    let prevented = 0;
    byClass(tree, 'hud-note-thumb')[index].props.onPointerDown({
      button: 0, pointerId: 1, clientX, clientY: 32,
      target: { closest: () => null },
      preventDefault() { prevented += 1; },
    });
    return { strip, prevented: () => prevented };
  };
  const move = (ui, clientX, pointerId = 1) => ui.emit('pointermove', { pointerId, clientX, clientY: 32, preventDefault() {} });
  const up = (ui, pointerId = 1) => ui.emit('pointerup', { pointerId });

  // 1) 阈值内：不产生拖动标记，不换位；松手后的普通 click 仍打开大图预览。
  const ui = loadNoteUi({ storage });
  let tree = ui.render({}, presets);
  const down = pointerDown(ui, tree, 1, 230);
  assert.equal(down.prevented(), 0, '按下时不抢先拦截点击');
  assert.equal(ui.listeners.get('pointermove')?.size ?? 0, 1, '按下时注册全局 pointermove 监听');
  move(ui, 237);
  tree = ui.render();
  assert.deepEqual(byClass(tree, 'hud-note-thumb').map((node) => node.props.key), ['a', 'b', 'c'], '7px 不换位');
  assert.equal(byClass(tree, 'hud-note-thumb').some((node) => node.props['data-dragging'] === true), false, '阈值内不显示拖动态');
  up(ui);
  tree = ui.render();
  byClass(tree, 'hud-note-thumb')[1].props.onClick();
  tree = ui.render();
  const lightbox = nodes(tree).find((node) => typeof node.type === 'function' && node.type.name === 'NoteImageLightbox');
  assert.ok(lightbox, '未激活拖动时点击仍打开大图预览');
  assert.equal(lightbox.props.images[lightbox.props.index].id, 'b', '打开的是被点击的图片');

  // 2) 激活后：按在右缘、移动 9px 仍锚定原槽位；中心跨过相邻槽位中点才换位。
  const ui2 = loadNoteUi({ storage });
  let tree2 = ui2.render({}, presets);
  pointerDown(ui2, tree2, 1, 230);
  move(ui2, 239, 2);
  tree2 = ui2.render();
  assert.deepEqual(byClass(tree2, 'hud-note-thumb').map((node) => node.props.key), ['a', 'b', 'c'], '错误 pointerId 不参与拖动');
  assert.equal(byClass(tree2, 'hud-note-thumb').some((node) => node.props['data-dragging'] === true), false, '其它指针移动不激活拖动');
  move(ui2, 239, 1);
  tree2 = ui2.render();
  assert.deepEqual(byClass(tree2, 'hud-note-thumb').map((node) => node.props.key), ['a', 'b', 'c'], '越过阈值但未跨槽位中点不换位');
  assert.equal(byClass(tree2, 'hud-note-thumb')[1].props['data-dragging'], true, '越过阈值后进入拖动态');
  move(ui2, 270, 1);
  tree2 = ui2.render();
  // 拖动期间 DOM 顺序保持原始顺序，靠 translateX 预览落位：b 让到第三槽（+70），c 让到第二槽（-70）。
  let thumbs2 = byClass(tree2, 'hud-note-thumb');
  assert.deepEqual(thumbs2.map((node) => node.props.key), ['a', 'b', 'c'], '拖动中仅做原位位移预览');
  assert.equal(thumbs2[1].props.style?.transform, 'translateX(70px)', '图片中心越过槽位中点后预览换位');
  assert.equal(thumbs2[2].props.style?.transform, 'translateX(-70px)', '相邻图片让位');
  up(ui2, 1);
  tree2 = ui2.render();
  assert.deepEqual(byClass(tree2, 'hud-note-thumb').map((node) => node.props.key), ['a', 'c', 'b'], '松手提交新顺序');
  assert.equal(byClass(tree2, 'hud-note-thumb').some((node) => node.props['data-dragging'] === true), false, '松手后清除拖动态');

  // 3) pointercancel：放弃预览并恢复原位，不写回新顺序。
  const ui3 = loadNoteUi({ storage });
  let tree3 = ui3.render({}, presets);
  pointerDown(ui3, tree3, 1, 200);
  move(ui3, 240, 1);
  tree3 = ui3.render();
  let thumbs3 = byClass(tree3, 'hud-note-thumb');
  assert.equal(thumbs3[1].props.style?.transform, 'translateX(70px)', '取消前已产生预览位移');
  ui3.emit('pointercancel', { pointerId: 1 });
  tree3 = ui3.render();
  thumbs3 = byClass(tree3, 'hud-note-thumb');
  assert.deepEqual(thumbs3.map((node) => node.props.key), ['a', 'b', 'c'], '取消后恢复原位');
  assert.equal(thumbs3.some((node) => node.props.style?.transform !== undefined), false, '取消后清空预览位移');
  assert.equal(byClass(tree3, 'hud-note-thumb').some((node) => node.props['data-dragging'] === true), false);
  assert.equal(JSON.parse(ui3.storage.get('dsh-awesome-hud:notes'))['/tmp/w'].notes.length, 1, '取消不改写便笺文档');

  // 4) 编辑弹窗复用同一图片区：弹窗打开时同样渲染图片缩略图，拖动阈值逻辑共用。
  const popup = loadNoteUi({ storage });
  let popupTree = popup.render({ editorNoteId: 'n1' }, [doc, null, images]);
  assert.ok(byClass(popupTree, 'hud-note-thumb').length === 3, '弹窗编辑路径也使用同一图片区');
  const popupStrip = byClass(popupTree, 'hud-note-images')[0];
  popupStrip.props.ref.current = fakeStrip();
  byClass(popupTree, 'hud-note-thumb')[1].props.onPointerDown({ button: 0, pointerId: 1, clientX: 230, clientY: 32, target: { closest: () => null }, preventDefault() {} });
  move(popup, 230 + 7);
  popupTree = popup.render({ editorNoteId: 'n1' });
  assert.deepEqual(byClass(popupTree, 'hud-note-thumb').map((node) => node.props.key), ['a', 'b', 'c'], '弹窗内轻微抖动不换位');
  assert.equal(byClass(popupTree, 'hud-note-thumb').some((node) => node.props['data-dragging'] === true), false);
  up(popup);
});

test('便笺模块标题：只显示当前条数，不再显示上限；达到上限标黄，空列表不显示', () => {
  const noteA = { id: 'n1', title: '便笺1', text: 'a', updatedAt: 1 };
  const noteB = { id: 'n2', title: '便笺2', text: 'b', updatedAt: 2 };
  const headOf = (tree) => {
    const head = nodes(tree).find((node) => node?.type?.name === 'ModuleHead');
    assert.ok(head, '应有模块标题');
    return head;
  };
  const countOf = (tree) => {
    const head = headOf(tree);
    const headTree = head.type(head.props);
    return nodes(headTree).find((node) => typeof cls(node) === 'string' && cls(node).includes('hud-module-count'));
  };
  const ui = loadNoteUi({ storage: { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: [noteA, noteB] } }) } });
  let tree = ui.render({ noteMaxCount: 8 });
  assert.equal(textOf(countOf(tree)), '2', '只显示当前便笺条数，不显示上限');
  assert.equal(countOf(tree).props['data-tone'], undefined, '未达上限时保持默认灰色');
  assert.equal(headOf(tree).props.countTone, undefined);
  // 删除一条后（同一存储重载）计数变为 1。
  const one = loadNoteUi({ storage: { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: [noteA] } }) } });
  tree = one.render({ noteMaxCount: 8 });
  assert.equal(textOf(countOf(tree)), '1');
  assert.equal(countOf(tree).props['data-tone'], undefined);
  // 当前条数等于上限：数字标签变为黄色。
  const five = [1, 2, 3, 4, 5].map((index) => ({ id: `n${index}`, title: `便笺${index}`, text: 'x', updatedAt: index }));
  const full = loadNoteUi({ storage: { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: five } }) } });
  tree = full.render({ noteMaxCount: 5 });
  assert.equal(textOf(countOf(tree)), '5', '达到上限时仍只显示当前数量');
  assert.equal(headOf(tree).props.countTone, 'warn');
  assert.equal(countOf(tree).props['data-tone'], 'warn', '达到上限的标签标黄');
  // 调低上限造成已有便笺超出：同样视为已满，继续标黄（保留已有便笺）。
  const six = [...five, { id: 'n6', title: '便笺6', text: 'y', updatedAt: 6 }];
  const over = loadNoteUi({ storage: { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: six } }) } });
  tree = over.render({ noteMaxCount: 5 });
  assert.equal(textOf(countOf(tree)), '6');
  assert.equal(countOf(tree).props['data-tone'], 'warn', '超过上限也标黄');
  // 空列表不渲染计数。
  const empty = loadNoteUi({ storage: { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: [] } }) } });
  assert.equal(countOf(empty.render({ noteMaxCount: 5 })), undefined);
});

test('新建便笺标题：按当前列表最大编号 + 1（删除最大编号后会复用）', () => {
  const note2 = { id: 'n2', title: '便笺2', text: 'b', updatedAt: 2 };
  const note8 = { id: 'n8', title: '便笺8', text: 'h', updatedAt: 8 };
  const storage = { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: [note2, note8] } }) };
  const ui = loadNoteUi({ storage });
  let tree = ui.render();
  const addButton = () => nodes(tree).find((node) => node.type === 'button' && textOf(node) === '添加便笺');
  assert.ok(addButton(), '空态/列表都应有「添加便笺」');
  addButton().props.onClick();
  ui.flush();
  let stored = JSON.parse(ui.storage.get('dsh-awesome-hud:notes'))['/tmp/w'].notes;
  assert.equal(stored.at(-1).title, '便笺9', '列表最大编号 8 → 新建 9');

  // 删除「便笺8」后，列表最大编号回到 2 → 新建为便笺3（复用被删的编号）。
  const storage2 = { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: [note2, note8] } }) };
  const ui2 = loadNoteUi({ storage: storage2 });
  tree = ui2.render();
  const actions = () => byClass(byClass(tree, 'hud-note-bar')[1], 'hud-note-bar-actions')[0];
  const actionButtons = () => nodes(actions())
    .filter((node) => node.type === 'button');
  actionButtons().find((node) => node.props['aria-label'] === '删除便笺').props.onClick();
  tree = ui2.render();
  actionButtons().find((node) => node.props['aria-label'] === '删除便笺').props.onClick();
  ui2.flush();
  stored = JSON.parse(ui2.storage.get('dsh-awesome-hud:notes'))['/tmp/w'].notes;
  assert.deepEqual(stored.map((note) => note.title), ['便笺2'], '便笺8 已删除');
  tree = ui2.render();
  nodes(tree).find((node) => node.type === 'button' && textOf(node) === '添加便笺').props.onClick();
  ui2.flush();
  stored = JSON.parse(ui2.storage.get('dsh-awesome-hud:notes'))['/tmp/w'].notes;
  assert.equal(stored.at(-1).title, '便笺3', '当前最大编号 2 → 新建 3');
});

const REF_IMAGES = [
  { id: 'a', url: 'blob:a', type: 'image/png', name: 'a.png', blob: {} },
  { id: 'b', url: 'blob:b', type: 'image/png', name: 'b.png', blob: {} },
  { id: 'c', url: 'blob:c', type: 'image/png', name: 'c.png', blob: {} },
];

test('便笺缩略图在引用下方复制所选图片，内联视图和弹窗共用入口', async () => {
  const doc = { notes: [{ id: 'n1', title: '便笺', text: '', updatedAt: 1 }], height: 180, nextNumber: 2 };
  for (const popup of [false, true]) {
    const selected = [];
    const ui = loadNoteUi({ copyNoteImage: async (image) => { selected.push(image.id); return true; } });
    const editor = ui.render({ editorNoteId: popup ? 'n1' : undefined }, [doc, popup ? null : { noteId: 'n1' }, REF_IMAGES]);
    const thumb = byClass(editor, 'hud-note-thumb')[1];
    assert.equal(thumb.children.at(-2).props.className, 'hud-note-thumb-ref');
    const copy = thumb.children.at(-1);
    assert.equal(copy.props.className, 'hud-note-thumb-copy');
    assert.equal(copy.props['aria-label'], '复制图片');
    let stopped = false;
    copy.props.onClick({ stopPropagation() { stopped = true; } });
    await Promise.resolve();
    assert.equal(stopped, true);
    assert.deepEqual(selected, ['b']);
    assert.deepEqual(ui.toasts, [{ message: '已复制图片', kind: 'success' }]);
  }
});

test('便笺图片引用：序号、橙色镜像与按当前光标插入；内联与弹窗渲染一致', () => {
  const note = {
    id: 'n1', title: '便笺1', text: '先看图1再看图2', updatedAt: 1,
    imageRefs: [
      { imageId: 'a', start: 2, length: 2 },
      { imageId: 'b', start: 6, length: 2 },
    ],
  };
  const doc = { notes: [note], height: 180, legacy: false, nextNumber: 2 };
  const storage = { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: [note], nextNumber: 2 } }) };
  const ui = loadNoteUi({ storage });
  let tree = ui.render({}, [doc, { noteId: 'n1' }, REF_IMAGES]);
  assert.deepEqual(byClass(tree, 'hud-note-thumb-index').map(textOf), ['1', '2', '3'], '缩略图左上角按实际顺序显示序号');
  assert.equal(byClass(tree, 'hud-note-thumb-index')[0].props['aria-hidden'], 'true');
  const refButtons = byClass(tree, 'hud-note-thumb-ref');
  assert.equal(refButtons.length, 3, '每张图都有引用按钮');
  assert.equal(refButtons[0].props.title, '引用');
  assert.equal(refButtons[0].props['aria-label'], '引用');
  assert.equal(byClass(tree, 'hud-note-ref').map(textOf).join('|'), '图1|图2', '引用以独立镜像 span 着色');

  // 光标在正文开头之后：新引用插入该处，原来的两个引用范围整体后移。
  byClass(tree, 'hud-note-area')[0].props.onSelect({ target: { selectionStart: 1, selectionEnd: 1 } });
  refButtons[0].props.onClick({ stopPropagation() {} });
  tree = ui.render();
  const stored = JSON.parse(ui.storage.get('dsh-awesome-hud:notes'))['/tmp/w'].notes[0];
  assert.equal(stored.text, '先图1看图1再看图2');
  assert.deepEqual(JSON.parse(JSON.stringify(stored.imageRefs)), [
    { imageId: 'a', start: 1, length: 2 },
    { imageId: 'a', start: 4, length: 2 },
    { imageId: 'b', start: 8, length: 2 },
  ]);
  assert.equal(byClass(tree, 'hud-note-ref').map(textOf).join('|'), '图1|图1|图2');

  // 弹窗模式走同一份序号与引用渲染。
  const popup = loadNoteUi({ storage });
  const popupTree = popup.render({ editorNoteId: 'n1' }, [doc, null, REF_IMAGES]);
  assert.deepEqual(byClass(popupTree, 'hud-note-thumb-index').map(textOf), ['1', '2', '3']);
  assert.equal(byClass(popupTree, 'hud-note-thumb-ref').length, 3);
  assert.match(source, /\.hud-note-thumb:hover \.hud-note-thumb-index,[\s\S]{0,180}?opacity:0;visibility:hidden/);
  assert.match(source, /\.hud-note-thumb:hover \.hud-note-thumb-ref,[\s\S]{0,180}?opacity:1;visibility:visible/);
  assert.match(source, /\.hud-note-thumb-ref\{[^}]*top:22px;right:2px/);
  assert.match(source, /\.hud-note-ref\{color:var\(--dsw-alias-state-warn-primary/);
});

test('便笺内联和弹窗编辑：中文选词期间同步候选字并保留高亮，选词完成后持久化', () => {
  const note = {
    id: 'n1', title: '便笺1', text: '图1 /skill @file', updatedAt: 1,
    imageRefs: [{ imageId: 'a', start: 0, length: 2 }],
  };
  const doc = { notes: [note], height: 180 };
  const key = 'dsh-awesome-hud:notes';
  const storage = { [key]: JSON.stringify({ '/tmp/w': { v: 4, ...doc } }) };
  for (const popup of [false, true]) {
    const ui = loadNoteUi({ storage });
    const props = { editorNoteId: popup ? 'n1' : undefined };
    const areaClass = popup ? 'hud-note-area hud-note-area-fixed' : 'hud-note-area';
    let tree = ui.render(props, [doc, popup ? null : { noteId: 'n1' }, REF_IMAGES]);
    const area = { value: note.text };
    byClass(tree, areaClass)[0].props.onCompositionStart({ currentTarget: area });
    area.value = 'kan ' + note.text;
    byClass(tree, areaClass)[0].props.onChange({ target: area });
    tree = ui.render(props);
    assert.ok(textOf(byClass(tree, 'hud-note-mirror')[0]).startsWith('kan '));
    assert.deepEqual(byClass(tree, 'hud-note-ref').map(textOf), ['图1']);
    assert.deepEqual(byClass(tree, 'hud-note-token').map(textOf), ['/skill', '@file']);
    assert.equal(ui.storage.get(key), storage[key]);
    area.value = '看 ' + note.text;
    byClass(tree, areaClass)[0].props.onCompositionEnd({ currentTarget: area });
    const stored = JSON.parse(ui.storage.get(key))['/tmp/w'].notes[0];
    assert.equal(stored.text, '看 图1 /skill @file');
    assert.deepEqual(stored.imageRefs, [{ imageId: 'a', start: 2, length: 2 }]);
  }
});

test('便笺内联和弹窗编辑：纯文字使用原生滚动，含高亮时只同步镜像位移', () => {
  for (const popup of [false, true]) {
    const areaClass = popup ? 'hud-note-area hud-note-area-fixed' : 'hud-note-area';
    const plain = { id: 'n1', title: '便笺1', text: '很长的便笺正文\n'.repeat(80), updatedAt: 1 };
    for (const highlighted of [false, true]) {
      const note = { ...plain, text: highlighted ? plain.text + '@file /skill' : plain.text };
      const doc = { notes: [note], height: 180 };
      const ui = loadNoteUi();
      const tree = ui.render({ editorNoteId: popup ? note.id : undefined }, [doc, popup ? null : { noteId: note.id }, []]);
      const { onScroll, ref } = byClass(tree, areaClass)[0].props;
      assert.equal(byClass(tree, 'hud-note-mirror').length, highlighted ? 1 : 0);
      if (!highlighted) {
        assert.equal(onScroll, undefined);
        continue;
      }

      const positions = [];
      const mirror = {
        get scrollTop() { return positions.at(-1) ?? 0; },
        set scrollTop(value) { positions.push(value); },
        scrollLeft: 0,
        get style() { assert.fail('滚动不得读写样式'); },
      };
      const area = {
        scrollTop: 190,
        scrollLeft: 0,
        previousElementSibling: mirror,
        get offsetWidth() { assert.fail('滚动不得测量尺寸'); },
        get clientWidth() { assert.fail('滚动不得测量尺寸'); },
      };
      ref(area);
      area.scrollTop = 980;
      onScroll({ currentTarget: area });
      onScroll({ currentTarget: area });
      area.scrollTop = 0;
      onScroll({ currentTarget: area });
      assert.deepEqual(positions, [190, 980, 0]);
    }
  }
});

test('支持滚动时间轴时，弹窗和内联高亮编辑器不挂 JS 滚动监听', () => {
  const note = { id: 'n1', title: '便笺1', text: '图1 /skill @file\n'.repeat(80), updatedAt: 1,
    imageRefs: [{ imageId: 'a', start: 0, length: 2 }] };
  const doc = { notes: [note], height: 180 };
  for (const popup of [false, true]) {
    const ui = loadNoteUi({ nativeScroll: true });
    const tree = ui.render({ editorNoteId: popup ? 'n1' : undefined }, [doc, popup ? null : { noteId: 'n1' }, REF_IMAGES]);
    assert.equal(byClass(tree, 'hud-note-editorbox')[0].props['data-native-scroll'], true);
    assert.equal(byClass(tree, 'hud-note-mirror-text').length, 1);
    assert.equal(byClass(tree, 'hud-note-ref').length, 80, '除已登记的引用外，手输的相同图号也全部着色');
    const textarea = byClass(tree, popup ? 'hud-note-area hud-note-area-fixed' : 'hud-note-area')[0];
    assert.equal(textarea.props.onScroll, undefined);
    textarea.props.ref({ get scrollTop() { assert.fail('挂载原生高亮层时无需同步滚动'); } });
  }
});

test('便笺图片重排：引用重编号并保留正文滚动位置', () => {
  const note = {
    id: 'n1', title: '便笺1', text: '先看图1再看图2', updatedAt: 1,
    imageRefs: [
      { imageId: 'a', start: 2, length: 2 },
      { imageId: 'b', start: 6, length: 2 },
    ],
  };
  const doc = { notes: [note], height: 180, legacy: false, nextNumber: 2 };
  const storage = { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: [note] } }) };
  const ui = loadNoteUi({ storage });
  let tree = ui.render({}, [doc, { noteId: 'n1' }, REF_IMAGES]);
  const area = {
    scrollTop: 318, scrollLeft: 0, selectionStart: 2, selectionEnd: 2,
    setSelectionRange() { this.scrollTop = 0; },
    focus() { assert.fail('重排不应抢回正文焦点'); },
  };
  const textarea = byClass(tree, 'hud-note-area')[0];
  textarea.props.ref(area);
  textarea.props.onSelect({ target: area });
  const rects = [100, 170, 240].map((left) => ({ left, top: 0, width: 64, height: 64, right: left + 64, bottom: 64 }));
  byClass(tree, 'hud-note-images')[0].props.ref.current = {
    scrollLeft: 0,
    children: rects.map((rect) => ({ getBoundingClientRect: () => rect })),
    getBoundingClientRect: () => ({ left: 100, top: 0, width: 204, height: 64, right: 304, bottom: 64 }),
  };
  byClass(tree, 'hud-note-thumb')[1].props.onPointerDown({
    button: 0, pointerId: 1, clientX: 230, clientY: 32,
    target: { closest: () => null }, preventDefault() {},
  });
  ui.emit('pointermove', { pointerId: 1, clientX: 160, clientY: 32, preventDefault() {} });
  ui.emit('pointerup', { pointerId: 1 });
  tree = ui.render();
  area.scrollTop = 0; // 模拟浏览器在写入 textarea 的新值时重设滚动位置。
  byClass(tree, 'hud-note-area')[0].props.ref(area);
  assert.equal(area.scrollTop, 318);
  const stored = JSON.parse(ui.storage.get('dsh-awesome-hud:notes'))['/tmp/w'].notes[0];
  assert.equal(stored.text, '先看图2再看图1', '第二张移到第一位后，对原第一张的引用图1→图2、原第二张图2→图1');
  assert.deepEqual(JSON.parse(JSON.stringify(stored.imageRefs)), [
    { imageId: 'a', start: 2, length: 2 },
    { imageId: 'b', start: 6, length: 2 },
  ], '元数据继续跟踪被引用的原图片，只改可见编号');
  assert.equal(byClass(tree, 'hud-note-ref').map(textOf).join('|'), '图2|图1');
});

test('便笺删除图片：引用带红色删除线，重新打开仍保留，撤回后复原', async () => {
  const note = {
    id: 'n1', title: '便笺1', text: '图1图2', updatedAt: 1,
    imageRefs: [
      { imageId: 'a', start: 0, length: 2 },
      { imageId: 'b', start: 2, length: 2 },
    ],
  };
  const doc = { notes: [note], height: 180, legacy: false, nextNumber: 2 };
  const storage = { 'dsh-awesome-hud:notes': JSON.stringify({ '/tmp/w': { v: 4, height: 180, notes: [note] } }) };
  const ui = loadNoteUi({ storage });
  let tree = ui.render({}, [doc, { noteId: 'n1' }, REF_IMAGES]);
  byClass(tree, 'hud-note-thumb-remove')[0].props.onClick({ stopPropagation() {} });
  tree = ui.render();
  const stored = JSON.parse(ui.storage.get('dsh-awesome-hud:notes'))['/tmp/w'].notes[0];
  assert.equal(stored.text, '图1图1', '被删图片保留原编号，第二张由 图2 改为 图1');
  assert.deepEqual(stored.imageRefs, [{ ...note.imageRefs[0], deleted: true }, note.imageRefs[1]]);
  assert.deepEqual(byClass(tree, 'hud-note-ref').map((ref) => [textOf(ref), ref.props['data-deleted']]), [['图1', true], ['图1', undefined]]);
  assert.match(source, /\.hud-note-ref\[data-deleted=true\]\{color:var\(--dsw-alias-state-error-primary,[^)]+\);text-decoration:line-through\}/);
  const reopened = loadNoteUi({ storage: Object.fromEntries(ui.storage) }).render({ editorNoteId: 'n1' });
  assert.deepEqual(byClass(reopened, 'hud-note-ref').map((ref) => ref.props['data-deleted']), [true]);
  byClass(tree, 'hud-note-area')[0].props.onKeyDown({
    key: 'z', ctrlKey: true, preventDefault() {}, stopPropagation() {},
  });
  tree = ui.render();
  assert.deepEqual(byClass(tree, 'hud-note-thumb').map((thumb) => thumb.props.key), ['a', 'b', 'c']);
  assert.deepEqual(byClass(tree, 'hud-note-ref').map(textOf), ['图1', '图2']);
  assert.ok(byClass(tree, 'hud-note-ref').every((ref) => ref.props['data-deleted'] === undefined));
  await new Promise(setImmediate);
  const images = await ui.storedImages();
  assert.deepEqual(Array.from(images.n1, (image) => image.id), ['a', 'b', 'c']);
});

test('查找替换：三种便笺编辑视图支持按钮、快捷键、逐处替换、全部替换及撤回', () => {
  const key = 'dsh-awesome-hud:notes';
  const text = 'A+B 图1 @docs/a.md a+b 图2';
  const note = {
    id: 'n1', title: '便笺1', text, updatedAt: 1,
    imageRefs: [{ imageId: 'a', start: text.indexOf('图1'), length: 2 }, { imageId: 'deleted', start: text.indexOf('图2'), length: 2, deleted: true }],
    mentionKinds: [{ token: '@docs/a.md', start: text.indexOf('@'), kind: 'file' }],
  };
  const doc = { notes: [note], height: 180 };
  const storage = { [key]: JSON.stringify({ '/tmp/w': { v: 4, ...doc } }) };
  const SearchIcon = () => null;
  for (const placement of [undefined, 'float', 'sidebar']) {
    const ui = loadNoteUi({ storage, searchIcon: SearchIcon });
    const props = { editorNoteId: placement ? 'n1' : undefined, editorPlacement: placement };
    let tree = ui.render(props, [doc, placement ? null : { noteId: 'n1' }, REF_IMAGES]);
    const editor = () => byClass(tree, placement ? 'hud-note-pane' : 'hud-note-editor')[0];
    const toggle = () => byClass(editor(), 'hud-note-switch-btn hud-note-find-toggle')[0];
    const findByText = (label) => nodes(editor()).find((node) => node.type === 'button' && textOf(node) === label);
    const stored = () => JSON.parse(ui.storage.get(key))['/tmp/w'].notes[0];
    const match = () => nodes(editor()).find((node) => node.props['data-note-find-match']);
    assert.equal(toggle().children[0].type, SearchIcon);
    const tools = byClass(editor(), 'hud-note-switch').find((node) => node.children.includes(toggle()));
    assert.equal(tools.children[1].props.className, 'hud-note-switch-btn hud-note-undo');
    toggle().props.onClick();
    tree = ui.render(props);
    assert.equal(toggle().props['aria-expanded'], true);
    const keydown = (key, modifiers = {}) => editor().props.onKeyDownCapture({ key, preventDefault() {}, stopPropagation() {}, ...modifiers });
    keydown('Escape');
    tree = ui.render(props);
    assert.equal(toggle().props['aria-expanded'], false);

    keydown('f', placement ? { ctrlKey: true } : { metaKey: true });
    tree = ui.render(props);
    const setFindInput = (index, value) => byClass(editor(), 'hud-note-find-input')[index].props.onChange({ target: { value } });
    setFindInput(0, 'a+b');
    tree = ui.render(props);
    assert.equal(textOf(byClass(editor(), 'hud-note-find-count')[0]), '1/2');
    assert.equal(textOf(match()), 'A+B');
    nodes(editor()).find((node) => node.props['aria-label'] === 'noteFindNext').props.onClick();
    tree = ui.render(props);
    assert.equal(textOf(byClass(editor(), 'hud-note-find-count')[0]), '2/2');
    assert.equal(textOf(match()), 'a+b');
    setFindInput(1, '新');
    tree = ui.render(props);
    findByText('noteFindReplaceOne').props.onClick();
    tree = ui.render(props);
    assert.equal(stored().text, 'A+B 图1 @docs/a.md 新 图2');
    setFindInput(1, '$&');
    tree = ui.render(props);
    findByText('noteFindReplaceAll').props.onClick();
    tree = ui.render(props);
    const replaced = stored();
    assert.equal(replaced.text, '$& 图1 @docs/a.md 新 图2', '搜索和替换内容按字面处理');
    assert.deepEqual(replaced.imageRefs.map((ref) => [replaced.text.slice(ref.start, ref.start + ref.length), ref.deleted]), [['图1', undefined], ['图2', true]]);
    assert.equal(replaced.mentionKinds[0].start, replaced.text.indexOf('@'));
    byClass(editor(), 'hud-note-switch-btn hud-note-undo')[0].props.onClick();
    tree = ui.render(props);
    assert.equal(stored().text, 'A+B 图1 @docs/a.md 新 图2');
  }
});

test('从便笺下拉菜单选择范围立即清空，支持撤回', () => {
  const key = 'dsh-awesome-hud:notes';
  const note = { id: 'n1', title: '便笺1', text: '看图1', updatedAt: 1, imageRefs: [{ imageId: 'a', start: 1, length: 2 }] };
  const doc = { notes: [note], height: 180 };
  const storage = { [key]: JSON.stringify({ '/tmp/w': { v: 4, ...doc } }) };
  const labels = ['清空图片', '清空文字', '清空全部'];
  for (const placement of [undefined, "float", "sidebar"]) {
    for (let index = 0; index < labels.length; index++) {
      const ui = loadNoteUi({ storage });
      const props = { editorNoteId: placement ? 'n1' : undefined, editorPlacement: placement };
      let tree = ui.render(props, [doc, placement ? null : { noteId: 'n1' }, REF_IMAGES]);
      const clear = byClass(tree, 'hud-note-clear')[0].props;
      assert.deepEqual(Array.from(clear.options, (option) => option.label), labels);
      assert.equal(ui.storage.get(key), storage[key], '打开菜单前后保持原内容');
      clear.onAction(clear.options[index].value);
      tree = ui.render(props);
      assert.equal(byClass(tree, 'hud-note-thumb').length, index === 1 ? 3 : 0);
      const area = () => byClass(tree, placement ? 'hud-note-area hud-note-area-fixed' : 'hud-note-area')[0];
      assert.equal(area().props.value, index === 0 ? note.text : '');
      assert.deepEqual(byClass(tree, 'hud-note-ref').map((ref) => ref.props['data-deleted']), index === 0 ? [true] : []);
      byClass(tree, 'hud-note-switch-btn hud-note-undo')[0].props.onClick();
      tree = ui.render(props);
      assert.equal(area().props.value, note.text);
      assert.equal(byClass(tree, 'hud-note-thumb').length, 3);
      assert.deepEqual(byClass(tree, 'hud-note-ref').map(textOf), ['图1']);
      assert.equal(byClass(tree, 'hud-note-editor-content').length, placement ? 1 : 0);
    }
  }
});

test('引用图片后聚焦插入点，原生时间轴尚未更新时也能滚到插入处', () => {
  const note = { id: 'n1', title: '便笺1', text: '看图\n'.repeat(70), updatedAt: 1, imageRefs: [] };
  const doc = { notes: [note], height: 180 };
  for (const popup of [false, true]) {
    const ui = loadNoteUi({ nativeScroll: true });
    const props = { editorNoteId: popup ? 'n1' : undefined };
    const areaClass = popup ? 'hud-note-area hud-note-area-fixed' : 'hud-note-area';
    let tree = ui.render(props, [doc, popup ? null : { noteId: 'n1' }, REF_IMAGES]);
    let focused = false;
    let selection = [];
    const start = note.text.length;
    const area = {
      focus() { focused = true; },
      setSelectionRange(...args) { selection = args; },
      clientTop: 1, clientHeight: 180, scrollTop: 0,
      getBoundingClientRect: () => ({ top: 100 }),
      // 模拟上一帧的动画位移，插入定位应使用引用相对于镜像正文的位置。
      previousElementSibling: { firstElementChild: { offsetTop: 8, getBoundingClientRect: () => ({ top: 59 }) } },
      parentNode: { querySelector(selector) {
        assert.equal(selector, `.hud-note-ref[data-start="${start}"]`);
        return { getBoundingClientRect: () => ({ top: 410, bottom: 430, height: 20 }) };
      } },
    };
    byClass(tree, areaClass)[0].props.ref(area);
    byClass(tree, 'hud-note-thumb-ref')[0].props.onClick({ stopPropagation() {} });
    tree = ui.render(props);
    ui.runTimers();
    assert.equal(byClass(tree, 'hud-note-ref')[0].props['data-start'], start);
    assert.equal(focused, true);
    assert.deepEqual(selection, [start + 2, start + 2]);
    assert.equal(area.scrollTop, 199);
  }
});

test('输入框快捷按钮请求桥：匹配当前便笺后展开模块、消费一次并复用从聊天创建流程', async () => {
  const ui = loadNoteUi({ composerContent: { text: '来自输入框', files: [], skippedFiles: 0 } });
  const folds = [];
  ui.requests.push({ id: 1, sessionId: 's1', workspaceKey: '/tmp/w' });
  ui.render({ fold: true, onFoldChange: (value) => folds.push(value) });
  ui.flush();
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(folds, [false], '创建前先要求展开便笺模块');
  assert.equal(ui.requests.length, 0, '请求只消费一次');
  const stored = JSON.parse(ui.storage.get('dsh-awesome-hud:notes'))['/tmp/w'];
  assert.equal(stored.notes.length, 1);
  assert.equal(stored.notes[0].text, '来自输入框');
  assert.deepEqual(stored.notes[0].imageRefs, []);

  // 不匹配的会话/工作区请求不消费，留给对应的便笺模块。
  const other = loadNoteUi({ composerContent: { text: '别的会话', files: [], skippedFiles: 0 } });
  other.requests.push({ id: 2, sessionId: 's2', workspaceKey: '/tmp/other' });
  other.render();
  other.flush();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(other.requests.length, 1);
  assert.equal(other.storage.has('dsh-awesome-hud:notes'), false);
});

test('便笺编辑器的撤回在切换按钮左侧，底部清空单独放在左侧', () => {
  const UndoIcon = () => null;
  const note = { id: 'n1', title: '开发笔记', text: '@test.md', updatedAt: 1 };
  const ui = loadNoteUi({ undoIcon: UndoIcon });
  for (const editorPlacement of ['float', 'sidebar']) {
    const editor = ui.render({ editorNoteId: note.id, editorPlacement }, [{ notes: [note] }, null, []]);
    const [head, , footer] = byClass(editor, 'hud-note-pane')[0].children;
    const [title, undoGroup, switchGroup] = head.children;
    assert.equal(title.props.value, note.title);
    assert.equal(undoGroup.props.className, switchGroup.props.className);
    const [find, undo] = undoGroup.children;
    assert.equal(find.props.className, 'hud-note-switch-btn hud-note-find-toggle');
    assert.equal(undo.props.className, 'hud-note-switch-btn hud-note-undo');
    assert.equal(undo.props['aria-label'], '撤回');
    assert.equal(undo.props.disabled, true);
    assert.equal(undo.children[0].type, UndoIcon);
    const [clear, transfer] = byClass(footer, 'hud-note-buttons')[0].children;
    assert.equal(clear.props.className, 'hud-note-clear');
    assert.equal(clear.props.label, '清空');
    assert.equal(transfer.props.className, 'hud-note-transfer');
    assert.deepEqual(transfer.children.map(textOf), ['从聊天导入', '添加至聊天']);
    assert.equal(byClass(footer, 'hud-note-switch-btn hud-note-undo').length, 0);
  }
});

test('便笺正文保留 Skill 和文件高亮，点击只用于编辑', () => {
  const note = { id: 'n1', title: '开发笔记', text: '/review @test.md', updatedAt: 1 };
  for (const editorPlacement of ['float', 'sidebar']) {
    const ui = loadNoteUi();
    let closed = 0;
    const editor = ui.render({ editorNoteId: note.id, editorPlacement, onCloseEditor: () => { closed += 1; } },
      [{ notes: [note] }, null, []]);
    const tokens = byClass(editor, 'hud-note-token');
    assert.deepEqual(tokens.map(textOf), ['/review', '@test.md']);
    assert.ok(tokens.every((token) => token.props['data-openable'] === undefined));
    const input = byClass(editor, 'hud-note-area hud-note-area-fixed')[0];
    assert.equal(input.props.onPointerMove, undefined);
    for (const selectionStart of [2, 11]) {
      const area = { value: note.text, selectionStart, selectionEnd: selectionStart };
      input.props.ref(area);
      input.props.onClick({ currentTarget: area, button: 0, detail: 1 });
    }
    assert.equal(closed, 0);
    assert.equal(input.props.value, note.text);
  }
});

const noteStoreKey = 'dsh-awesome-hud:notes';
const savedNote = () => ({
  [noteStoreKey]: JSON.stringify({
    '/tmp/w': { v: 4, notes: [{ id: 'old-note', title: '原便笺', text: '原正文', updatedAt: 1 }] },
  }),
});
const savedText = ui => JSON.parse(ui.storage.get(noteStoreKey))['/tmp/w'].notes[0]?.text;

test('切换主目录后便笺编辑器可读回旧图片数组及另一目录的会话图片，清空后不复活', async () => {
  for (const id of ['one', 'two']) {
    const doc = { v: 4, notes: [{ id: 'one', text: 'A' }, { id: 'two', text: 'B', imageKey: 'k' }],
      imageSources: [{ path: '/former', keys: ['one'] }, { path: '/current', fallback: 's2', keys: ['k'] }] };
    const ui = loadNoteUi({ storage: { [noteStoreKey]: JSON.stringify({ '/tmp/w': doc }) } });
    await ui.seedImages([{ id: 'a', blob: new Blob(['a']) }], '/former');
    await ui.seedImages({ k: [{ id: 'b', blob: new Blob(['b']) }] }, 's2');
    const props = { editorNoteId: id };
    ui.render(props);
    const cleanups = ui.mountEffects();
    await new Promise(resolve => setImmediate(resolve));
    const thumbs = byClass(ui.render(props), 'hud-note-thumb');
    assert.deepEqual(thumbs.map(node => node.props.key), [id === 'one' ? 'a' : 'b']);
    for (const cleanup of cleanups) cleanup?.();
    await ui.seedImages({});
    ui.render(props);
    const stops = ui.mountEffects();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(byClass(ui.render(props), 'hud-note-thumb').length, 0);
    for (const cleanup of stops) cleanup?.();
  }
});

test('从聊天覆盖在保存失败后保留原正文和原图片', async () => {
  const ui = loadNoteUi({
    storage: savedNote(), composerHasContent: true,
    composerContent: { text: '新正文', files: [], skippedFiles: 0 },
    failWrites: () => true,
  });
  await ui.seedImages({ 'old-note': [{ id: 'original', blob: new Blob(['fixture']) }] });
  const props = { editorNoteId: 'old-note' };
  const trigger = nodes(ui.render(props)).find(node => node.props?.className?.includes?.('hud-note-import'));
  await trigger.props.onClick();
  nodes(ui.render(props)).find(node => node.type?.name === 'NoteConfirmDialog').props.onConfirm();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(savedText(ui), '原正文');
  assert.equal((await ui.storedImages())['old-note'][0].id, 'original');
  assert.equal(ui.toasts.some(item => item.message === '清空失败'), true);
});

test('全部删除在保存失败后保留旧图片，成功重试才清理', async () => {
  let unavailable = true;
  const ui = loadNoteUi({ storage: savedNote(), failWrites: () => unavailable });
  await ui.seedImages({ 'old-note': [{ id: 'original', blob: new Blob(['fixture']) }] });
  const confirm = () => {
    const { extra } = nodes(ui.render()).find(node => node.type?.name === 'ModuleHead').props;
    extra.props.onClick({ stopPropagation() {} });
    nodes(ui.render()).find(node => node.type?.name === 'NoteConfirmDialog').props.onConfirm();
  };
  confirm();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(savedText(ui), '原正文');
  assert.equal((await ui.storedImages())['old-note'][0].id, 'original');
  unavailable = false;
  confirm();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(savedText(ui), undefined);
  assert.equal((await ui.storedImages())['old-note'], undefined);
});

test("手动输入图号后追加附件立即着色，删除前一张图片后引用按原图跟随", () => {
  const note = { id: 'n1', title: '便笺1', text: '', imageRefs: [] };
  const ui = loadNoteUi();
  let tree = ui.render({}, [{ notes: [note], height: 180, nextNumber: 2 }, { noteId: 'n1' }, REF_IMAGES]);
  const area = () => byClass(tree, 'hud-note-area')[0].props;
  const refs = () => byClass(tree, 'hud-note-ref').map(textOf);
  area().onChange({ target: { value: '图1 图2 图3 图4 图10' } });
  tree = ui.render();
  assert.deepEqual(refs(), ['图1', '图2', '图3']);
  area().onPaste({ clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => ({ type: 'image/png', name: '4.png' }) }] } });
  tree = ui.render();
  assert.deepEqual(refs(), ['图1', '图2', '图3', '图4']);
  byClass(tree, 'hud-note-thumb-remove')[0].props.onClick({ stopPropagation() {} });
  tree = ui.render();
  assert.equal(area().value, '图1 图1 图2 图3 图10');
  assert.deepEqual(byClass(tree, 'hud-note-ref').map(n => !!n.props['data-deleted']), [true, false, false, false]);
});

// 模拟浏览器的受保护拖动阶段，只有 drop 能读取文件。
function noteDragEvent(type, dataTransfer) {
  return {
    type, dataTransfer, currentTarget: { contains: target => target === 'child' },
    preventDefault() { this.prevented = true; },
    stopPropagation() { this.stopped = true; },
  };
}

for (const placement of ['float', 'sidebar']) {
  test(`便笺 ${placement} 拖图：隔离聊天附件、按顺序追加到当前便笺并整批撤回`, async () => {
    const doc = { notes: [{ id: 'n1', title: '一', text: '其他' }, { id: 'n2', title: '二', text: '参考图2' }], height: 180 };
    const ui = loadNoteUi();
    await ui.seedImages({ n1: REF_IMAGES });
    const props = { editorPlacement: placement, editorNoteId: 'n2' };
    ui.render(props, [doc, null, REF_IMAGES.slice(0, 1)]);
    const pane = () => byClass(ui.render(props), 'hud-note-pane')[0].props;
    const files = [{ name: '一.png', type: 'image/png' }, { name: 'a.txt', type: 'text/plain' }, { name: '二.jpg', type: 'image/jpeg' }];
    const items = files.map(file => ({ kind: 'file', type: file.type, getAsFile: () => file }));
    const transfer = { types: ['Files'], items, files: [] };
    const over = noteDragEvent('dragover', transfer);
    pane().onDragOver(over);
    assert.ok(over.prevented && over.stopped);
    assert.equal(transfer.dropEffect, 'copy');
    assert.equal(pane()['data-image-drop'], true);
    pane().onDragLeave({ ...noteDragEvent('dragleave', transfer), relatedTarget: 'child' });
    assert.equal(pane()['data-image-drop'], true);
    pane().onDragLeave(noteDragEvent('dragleave', transfer));
    assert.equal(pane()['data-image-drop'], false);
    pane().onDragEnter(noteDragEvent('dragenter', transfer));
    const drop = noteDragEvent('drop', { ...transfer, files });
    pane().onDrop(drop);
    assert.ok(drop.prevented && drop.stopped);
    assert.equal(pane()['data-image-drop'], false);
    const tree = ui.render(props);
    assert.equal(byClass(tree, 'hud-note-area hud-note-area-fixed')[0].props.value, '参考图2');
    assert.deepEqual(byClass(tree, 'hud-note-ref').map(textOf), ['图2']);
    await new Promise(setImmediate);
    const saved = await ui.storedImages();
    assert.deepEqual(Array.from(saved.n2, image => image.name), ['a.png', '一.png', '二.jpg']);
    assert.deepEqual(Array.from(saved.n1, image => image.id), ['a', 'b', 'c']);
    byClass(tree, 'hud-note-area hud-note-area-fixed')[0].props.onKeyDown({ key: 'z', ctrlKey: true, preventDefault() {}, stopPropagation() {} });
    assert.equal(byClass(ui.render(props), 'hud-note-thumb').length, 1);
  });
}

test('便笺拖图：支持 DSH 图片和仅提供 items 的文件，不接管普通文本', () => {
  const image = { name: 'chat.png', type: 'image/png' };
  const ui = loadNoteUi({ fileDrag: { read: transfer => transfer.token === 'ok' ? image : undefined } });
  const props = { editorPlacement: 'sidebar', editorNoteId: 'n1' };
  ui.render(props, [{ notes: [{ id: 'n1', title: '一', text: '' }] }, null, []]);
  const pane = () => byClass(ui.render(props), 'hud-note-pane')[0].props;
  const text = noteDragEvent('drop', { types: ['text/plain'] });
  pane().onDrop(text);
  assert.ok(!text.prevented && !text.stopped);
  pane().onDrop(noteDragEvent('drop', { types: ['Files'], files: [{ type: 'text/plain' }] }));
  assert.equal(ui.states[2].length, 0);
  pane().onDrop(noteDragEvent('drop', { types: ['application/x-dsh-file'], token: 'ok' }));
  pane().onDrop(noteDragEvent('drop', { types: ['Files'], items: [
    { kind: 'file', type: 'image/jpeg', getAsFile: () => ({ name: 'next.jpg', type: 'image/jpeg' }) },
  ] }));
  assert.deepEqual(Array.from(ui.states[2], item => item.name), ['chat.png', 'next.jpg']);
});

test('便笺一次拖入超过 20 张时只保存前 20 张并提示上限', () => {
  const ui = loadNoteUi();
  const tree = ui.render({ editorPlacement: 'float', editorNoteId: 'n1' }, [{ notes: [{ id: 'n1', title: '一', text: '' }] }, null, []]);
  const files = Array.from({ length: 21 }, (_, i) => ({ name: i + '.png', type: 'image/png' }));
  byClass(tree, 'hud-note-pane')[0].props.onDrop(noteDragEvent('drop', { types: ['Files'], files }));
  assert.equal(ui.states[2].length, 20);
  assert.equal(ui.states[2][19].name, '19.png');
  assert.ok(ui.toasts.some(item => item.message.includes('20 张')));
});

test('英文便笺点击 Quote 插入 image n，手输 image n 和 Image n 均着色并可撤回', () => {
  for (const placement of [undefined, 'float', 'sidebar']) {
    const doc = { notes: [{ id: 'n1', title: 'Note 1', text: 'See here.' }], height: 180 };
    const props = placement ? { editorNoteId: 'n1', editorPlacement: placement } : {};
    const ui = loadNoteUi({ language: 'en' });
    let tree = ui.render(props, [doc, placement ? null : { noteId: 'n1' }, REF_IMAGES]);
    const area = () => nodes(tree).find(node => node.type === 'textarea').props;
    const refs = () => byClass(tree, 'hud-note-ref').map(textOf);
    area().onSelect({ target: { selectionStart: 4, selectionEnd: 8 } });
    const quote = byClass(tree, 'hud-note-thumb-ref')[1];
    assert.equal(quote.props.title, 'Quote');
    quote.props.onClick({ stopPropagation() {} });
    tree = ui.render(props);
    assert.equal(area().value, 'See image 2.');
    assert.deepEqual(refs(), ['image 2']);
    area().onChange({ target: { value: 'See image 2. Image 3, image 1, Image 4.' } });
    tree = ui.render(props);
    assert.deepEqual(refs(), ['image 2', 'Image 3', 'image 1']);
    byClass(tree, 'hud-note-thumb-remove')[0].props.onClick({ stopPropagation() {} });
    tree = ui.render(props);
    assert.equal(area().value, 'See image 1. Image 2, image 1, Image 4.');
    assert.deepEqual(byClass(tree, 'hud-note-ref').map(n => !!n.props['data-deleted']), [false, false, true]);
    // 切回中文重开便笺，同号的有效引用与已删除引用仍分别指向原图。
    const reopened = loadNoteUi({ language: 'zh', storage: Object.fromEntries(ui.storage) });
    reopened.states[2] = REF_IMAGES.slice(1);
    const saved = reopened.render({ editorNoteId: 'n1' });
    assert.deepEqual(byClass(saved, 'hud-note-ref').map(n => [textOf(n), !!n.props['data-deleted']]),
      [['image 1', false], ['Image 2', false], ['image 1', true]]);
    area().onKeyDown({ key: 'z', ctrlKey: true, preventDefault() {}, stopPropagation() {} });
    tree = ui.render(props);
    assert.equal(area().value, 'See image 2. Image 3, image 1, Image 4.');
    assert.deepEqual(refs(), ['image 2', 'Image 3', 'image 1']);
  }
});

test('删除后补回同编号图片，恢复中英文引用并保存新图片绑定，撤回恢复删除线', () => {
  const ui = loadNoteUi();
  const note = { id: 'n1', text: '图1 image 1 Image 1 图2', title: 'Note' };
  let tree = ui.render({}, [{ notes: [note], height: 180 }, { noteId: 'n1' }, REF_IMAGES.slice(0, 1)]);
  const area = () => byClass(tree, 'hud-note-area')[0].props;
  const deleted = () => byClass(tree, 'hud-note-ref').map(n => !!n.props['data-deleted']);
  byClass(tree, 'hud-note-thumb-remove')[0].props.onClick({ stopPropagation() {} });
  tree = ui.render();
  assert.deepEqual(deleted(), [true, true, true]);
  area().onPaste({ clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => ({ type: 'image/png', name: 'new.png' }) }] } });
  tree = ui.render();
  assert.deepEqual(deleted(), [false, false, false]);
  const saved = JSON.parse(ui.storage.get('dsh-awesome-hud:notes'))['/tmp/w'].notes[0];
  assert.ok(saved.imageRefs.every(ref => ref.imageId === ui.states[2][0].id && !ref.deleted));
  area().onKeyDown({ key: 'z', ctrlKey: true, preventDefault() {}, stopPropagation() {} });
  tree = ui.render();
  assert.deepEqual(deleted(), [true, true, true]);
});
