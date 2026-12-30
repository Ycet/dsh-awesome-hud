// dsh-awesome-hud — 便笺编辑浮窗的复用、同步与图片写入。
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { extractFunction, hudClient } from './helpers/client-harness.mjs';

const cls = (node) => node?.props?.className;
const byClass = (node, name) => nodes(node).filter((child) => typeof cls(child) === 'string' && cls(child).split(' ').includes(name));
const textOf = (node) => (typeof node === 'string' ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(''));
function nodes(root) {
  const out = [];
  const walk = (node) => {
    if (node === null || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const child of node) walk(child); return; }
    // 函数组件就地展开（便于断言弹窗外壳等由组件渲染出来的结构）。
    if (typeof node.type === 'function') { walk(node.type({ ...node.props, children: node.children })); return; }
    out.push(node);
    walk(node.children ?? []);
  };
  walk(root);
  return out;
}

const NOTE = { id: 'n1', title: '便笺1', text: '第一条', updatedAt: 1 };

/**
 * 便笺模块运行时：state / ref 槽位跨重渲染保留，便于真实走一遍
 * 「点便笺条 → 弹窗打开 → 改标题 → 关闭」。
 */
function loadNoteUi(options = {}) {
  let states = [];
  let refs = [];
  const instances = new Map();
  const listeners = new Map();
  const tabs = new Map();
  const opens = [];
  const effects = [];
  const toasts = [];
  let stateCursor = 0;
  let refCursor = 0;
  const storage = new Map(Object.entries(options.storage ?? {}));
  const local = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  };
  const url = options.url ?? { createObjectURL: () => 'blob:note', revokeObjectURL() {} };
  const dictionary = {
    noteDefaultTitle: '便笺{count}', noteUntitled: '未命名便笺', noteEmpty: '还没有便笺，点「添加便笺」新建。',
    noteAdd: '添加便笺', noteCreateFromChat: '从聊天创建', noteDeleteAll: '删除全部便笺',
    noteDeleteAllTitle: '删除全部便笺', noteDeleteAllNote: '将删除全部 {count} 条便笺及其图片，此操作不可撤销。',
    noteDeleteAllConfirm: '删除全部', noteDelete: '删除便笺', noteBack: '返回便笺列表',
    noteDrag: '拖动排序', noteTitlePlaceholder: '便笺标题', noteStorageUnavailable: '保存失败：无法写入本地存储',
    noteLimitReached: '便笺数量已达上限 {count} 条，请在 HUD 设置中调整', noteImageRemove: '移除图片', noteImageReference: '引用', noteImageRefText: '图{index}',
    noteImageLimit: '便笺最多保存 {count} 张图片', noteImageStorageUnavailable: '当前环境无法持久化图片',
    noteClear: '清空', noteClearImages: '清空图片', noteClearText: '清空文字', noteClearAll: '清空全部', noteUndo: '撤回', noteClearFailed: '清空失败', noteImportFromChat: '从聊天导入',
    noteImportEmpty: '输入框里没有内容', noteSendToChat: '添加至聊天', noteConfirmOverwrite: '清空并写入',
    noteModule: '便笺', noteImportSkippedFiles: '跳过 {count} 个附件', noteEditDialogTitle: '编辑便笺',
    closeModal: '关闭',
  };
  const context = vm.createContext({
    globalThis: {
      localStorage: local,
      CustomEvent: class { constructor(type, { detail }) { Object.assign(this, { type, detail }); } },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
      dispatchEvent(event) { for (const fn of listeners.get(event.type) ?? []) fn(event); },
      // v0.21.0：图片存储走 globalThis.indexedDB / globalThis.URL。
      indexedDB: options.indexedDB,
      URL: url,
    },
    ctx: {
      get(name) {
        if (options.native === false) return undefined;
        if (name === 'sidebarRightTabs') return { get: (kind) => kind === 'awesome-hud-note-editor' };
        if (name !== 'sidebarRight') return undefined;
        return {
          screen: () => ({ sessionId: options.screen?.() ?? 's1' }),
          openContent(kind, params, placement) {
            opens.push({ kind, params, placement });
            const key = placement.key;
            const tab = tabs.get(key) ?? { actions: { close: () => tabs.delete(key) } };
            tab.navigation = { params };
            tab.destination = placement.destination;
            tabs.set(key, tab);
          },
        };
      },
    },
    localStorage: local,
    Date, JSON, Object, Array, String, Number, Boolean, Set, Map, Math, Promise, console, setTimeout, clearTimeout,
    URL: url,
    indexedDB: options.indexedDB,
    document: { body: {}, addEventListener() {}, removeEventListener() {} },
    t: (key) => dictionary[key] ?? key,
    interpolate: (template, values) => String(template).replace(/\{(\w+)\}/g, (match, key) => String(values?.[key] ?? '')),
    toast: (message, kind) => toasts.push({ message, kind }),
    Icon: 'Icon',
    officialIcon: () => null,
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
      const instance = states;
      return [instance[index], (next) => { instance[index] = typeof next === 'function' ? next(instance[index]) : next; }];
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
    // v0.21.0：弹窗固定高度。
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
    ${extractFunction('useOverlayDismiss')}
    ${extractFunction('NoteConfirmDialog')}
    ${extractFunction('NoteImageLightbox')}
    const NOTE_EDITOR_TAB = 'awesome-hud-note-editor';
    const noteImageWriteQueues = new Map();
    ${extractFunction('hudContentSidebar')}
    ${extractFunction('openHudContentTab')}
    ${extractFunction('openNoteFloat')}
    ${extractFunction('NoteFloatTab')}
    this.NoteFloatTab = NoteFloatTab;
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
    const composerNoteRequests = [];
    const composerNoteRequestListeners = new Set();
    ${extractFunction('NoteModule')}
    this.NoteModule = NoteModule;
  `, context);
  const renderInstance = (component, props, key) => {
    if (!instances.has(key)) instances.set(key, { states: [], refs: [] });
    ({ states, refs } = instances.get(key));
    stateCursor = 0;
    refCursor = 0;
    effects.length = 0;
    return component(props);
  };
  const render = (props = {}) => renderInstance(context.NoteModule, {
    sessionId: 's1', workspaceKey: '/tmp/w', workspaceCandidates: [], sendSessionId: 's1', noteMaxCount: 5,
    fold: false, onFold() {}, ...props,
  }, 'list');
  const renderFloat = (sessionId = 's1') => {
    const tab = tabs.get(sessionId);
    if (!tab) return null;
    const editor = context.NoteFloatTab({ useTabInfo: () => ({ panel: { isFloating: tab.destination === "float" }, tab }) });
    return renderInstance(editor.type, editor.props, sessionId + editor.props.key);
  };
  const runEffects = () => { for (const effect of effects.splice(0)) effect(); };
  return { render, renderFloat, runEffects, opens, tabs, storage, pane: context.NoteFloatTab };

}

const storageWithNote = () => ({
  'dsh-awesome-hud:notes': JSON.stringify({
    '/tmp/w': { v: 4, height: 180, notes: [{ ...NOTE, updatedAt: 1 }] },
  }),
});

const clickTitle = (tree, index = 0) => {
  const title = byClass(tree, 'hud-note-bar-title')[index];
  assert.ok(title, '应渲染便笺条标题');
  title.props.onClick({ stopPropagation() {} });
};
const readNotes = (storage) => JSON.parse(storage.get('dsh-awesome-hud:notes'))['/tmp/w'].notes;

test('客户端通过 DSH 右侧面板服务注册便笺浮窗内容', () => {
  const definitions = new Map();
  const client = hudClient({
    extraServices: { sidebarRightTabs: { register: (definition) => definitions.set(definition.kind, definition) } },
    effectFilter: (label) => /awesome-hud-note-editor tab/.test(label),
  });
  const kind = 'awesome-hud-note-editor';
  assert.equal(definitions.get(kind)?.title(), 'noteEditDialogTitle');
  assert.equal(client.slotEntries.find(({ meta }) => meta.name === 'sidebar.right.pane.tab' && meta.key === kind)?.Component.name, 'NoteFloatTab');
});

test('当前会话反复点击便笺时复用同一浮窗，列表保留且修改分别保存', () => {
  const ui = loadNoteUi({ storage: storageWithNote() });
  const list = ui.render();
  ui.runEffects();
  clickTitle(list);
  const firstTab = ui.tabs.get('s1');
  const addButton = nodes(ui.render()).find((node) => node.type === 'button' && textOf(node) === '添加便笺');
  addButton.props.onClick();
  assert.equal(ui.tabs.get('s1'), firstTab);
  assert.equal(byClass(ui.render(), 'hud-note-bar').length, 2);

  clickTitle(ui.render(), 0);
  let editor = ui.renderFloat();
  ui.runEffects();
  assert.equal(byClass(editor, 'hud-note-area')[0].props.value, '第一条');
  byClass(editor, 'hud-note-title-input')[0].props.onChange({ target: { value: '第一条改名' } });
  assert.equal(textOf(byClass(ui.render(), 'hud-note-bar-title')[0]), '第一条改名');
  clickTitle(ui.render(), 1);
  editor = ui.renderFloat();
  assert.equal(byClass(editor, 'hud-note-area')[0].props.value, '');
  assert.equal(byClass(editor, 'hud-note-resize').length, 0);
  clickTitle(ui.render(), 0);
  assert.equal(byClass(ui.renderFloat(), 'hud-note-title-input')[0].props.value, '第一条改名');
  assert.equal(readNotes(ui.storage)[0].title, '第一条改名');
  assert.equal(ui.tabs.size, 1);
  assert.equal(ui.tabs.get('s1'), firstTab);
  assert.deepEqual(ui.opens.map(({ kind, placement }) => [kind, placement.destination, placement.key]),
    Array.from({ length: 5 }, () => ['awesome-hud-note-editor', 'float', 's1']));
});

test('同工作区切换会话后使用该会话的浮窗', () => {
  let current = 's1';
  const ui = loadNoteUi({ storage: storageWithNote(), screen: () => current });
  clickTitle(ui.render());
  current = 's2';
  clickTitle(ui.render({ sessionId: current, sendSessionId: current }));
  assert.notEqual(ui.tabs.get('s1'), ui.tabs.get('s2'));
  assert.equal(byClass(ui.renderFloat('s2'), 'hud-note-area')[0].props.value, '第一条');
});

test('无 DSH 浮窗服务时仍可在模块内编辑', () => {
  const ui = loadNoteUi({ storage: storageWithNote(), native: false });
  clickTitle(ui.render());
  const editor = ui.render();
  assert.equal(byClass(editor, 'hud-note-area')[0].props.value, '第一条');
  byClass(editor, 'hud-note-back')[0].props.onClick();
  assert.equal(byClass(ui.render(), 'hud-note-bar').length, 1);
});

test('便笺条的拖动条不触发打开，整行可打开浮窗', () => {
  const ui = loadNoteUi({ storage: storageWithNote() });
  const bar = byClass(ui.render(), 'hud-note-bar')[0];
  bar.props.onClick({ target: { closest: (selector) => selector === '.hud-note-grip' ? {} : null } });
  assert.equal(ui.tabs.size, 0);
  bar.props.onClick({ target: { closest: () => null } });
  assert.equal(ui.tabs.size, 1);
});

test('删除正在编辑的便笺时关闭浮窗', () => {
  const ui = loadNoteUi({ storage: storageWithNote() });
  clickTitle(ui.render());
  ui.renderFloat();
  ui.runEffects();
  const list = ui.render();
  nodes(list).find((node) => node.type === 'button' && node.props['aria-label'] === '删除便笺').props.onClick();
  nodes(ui.render()).find((node) => node.type === 'button' && node.props['aria-label'] === '删除便笺').props.onClick();
  assert.equal(ui.renderFloat(), null);
  ui.runEffects();
  assert.equal(ui.tabs.size, 0);
});

test('从聊天创建直接打开浮窗，图片写入结束后仍可读取附件', async () => {
  const ui = loadNoteUi({
    storage: storageWithNote(), composerHasContent: true,
    composerContent: { text: '聊天内容', files: [{ type: 'image/png', name: 'a.png', size: 1024 }], skippedFiles: 0 },
  });
  const list = ui.render();
  nodes(list).find((node) => node.type === 'button' && textOf(node) === '从聊天创建').props.onClick();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(byClass(ui.renderFloat(), 'hud-note-area')[0].props.value, '聊天内容');
  ui.runEffects();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(byClass(ui.renderFloat(), 'hud-note-thumb').length, 1);
  clickTitle(ui.render());
  ui.runEffects();
  assert.equal(byClass(ui.renderFloat(), 'hud-note-thumb').length, 0);
});

test('停靠后便笺仍按 DSH 面板位置显示对应布局', () => {
  const ui = loadNoteUi({ storage: storageWithNote() });
  clickTitle(ui.render());
  const tab = ui.tabs.get('s1');
  for (const [isFloating, expected] of [[false, 'sidebar'], [true, 'float']]) {
    const editor = ui.pane({ useTabInfo: () => ({ panel: { isFloating }, tab }) });
    assert.equal(editor.props.editorPlacement, expected);
  }
});

test('列表按打开方式设置展示便笺，编辑器内切换沿用所在位置', () => {
  const ui = loadNoteUi({ storage: storageWithNote() });
  const listProps = { noteDestination: 'sidebar' };
  clickTitle(ui.render(listProps));
  const tab = ui.tabs.get('s1');
  assert.equal(tab.destination, 'sidebar');
  const add = nodes(ui.render(listProps)).find(node => node.type === 'button' && textOf(node) === '添加便笺');
  add.props.onClick();
  assert.equal(ui.tabs.get('s1'), tab);
  assert.equal(tab.destination, 'sidebar');
  assert.equal(byClass(ui.renderFloat(), 'hud-note-pane')[0].props['data-placement'], 'sidebar');

  // 在 DSH 中手动改为浮窗后，编辑器内切换沿用浮窗。
  tab.destination = 'float';
  const next = nodes(ui.renderFloat()).find(node => node.props?.['aria-label'] === 'noteSwitchNext');
  next.props.onClick();
  assert.equal(ui.opens.at(-1).placement.destination, 'float');
  assert.equal(tab.navigation.params.noteId, 'n1');
  clickTitle(ui.render(listProps));
  assert.equal(ui.tabs.get('s1'), tab);
  assert.equal(tab.destination, 'sidebar');
});
