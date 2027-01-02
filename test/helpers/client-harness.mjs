import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../lib/client.js', import.meta.url), 'utf8');

/** 加载发布入口里的共享设置规则，保留函数依赖的闭包。 */
export function clientSettingRules(...names) {
  const start = source.indexOf('// 客户端与宿主共用的设置默认值');
  const end = source.indexOf('const NS = "awesomeHud";', start);
  if (start < 0 || end < 0) throw new Error('客户端产物缺少共享设置规则');
  return vm.runInNewContext(`${source.slice(start, end)}\n({ ${names.join(', ')} });`);
}

// 执行完整客户端 bundle，保留真实的 slot 组件、请求、共享快照和存储逻辑。
// React 适配器仅记录元素与 effect；测试手动重渲染，避免依赖桌面进程或网络。
export function hudClient({ state = { byId: {} }, workspaces = [], pinnedSessions = [], current, windows = false, fullscreen = false, language,
  storage = {}, workspaceApi = {}, extraServices = {}, primitives = null, querySelector = () => null,
  // v0.19.0：便笺图片走 IndexedDB / URL.createObjectURL，测试可按需注入这两个平台对象。
  globals = {}, reactOverrides = {}, reactDomOverrides = {},
  // v0.21.2：默认只执行样式/词典两类 effect；传 () => true 可按 DSH 真实语义执行 apply 期间的全部副作用，
  // 用来抓「apply 里某处抛错 → 后续 slot 注册全部丢失 → HUD 入口按钮消失」这类回归。
  effectFilter = (label) => /styles|dictionaries/.test(label ?? ''),
  respond = () => ({ ok: true, servers: [], total: 0, enabled: 0, isRepo: true }) } = {}) {
  const effects = [], styles = [], calls = [], slots = new Map(), intervals = new Map(), domListeners = new Set();
  // v0.19.0：同一 slot 可能有多个注册（如会话头部的 HUD 按钮 + 展示方式按钮），
  // slots 仍按「后注册覆盖」保留旧语义，另用 slotEntries 保留全部注册供断言。
  const slotEntries = [];
  // v0.18.5：捕获 register 传入的中英字典，供「文案键齐全」类断言使用。
  const dictionaries = [];
  // v0.25.3：根节点属性与内联样式需要可读写，供右侧宽度守卫和既有的布局测试观察。
  const rootAttributes = new Map();
  const rootStyleValues = new Map();
  let sidebarEffect;
  const persisted = new Map(Object.entries(storage));
  const store = value => ({ getSnapshot: () => value, subscribe: () => () => {} });
  // 主视图绑定与列表快照分开持有：测试可用 setSession 模拟「新建页 → 真实会话」切换。
  const binding = { key: current };
  // pinnedSessions 供会话置顶标记断言使用；workspaceApi 覆盖 workspaces 服务方法（默认提供 rename 桩）；
  // extraServices 让测试注入 uiWorkspace 等官方客户端服务。
  const workspaceStore = store({ items: workspaces, pinnedSessionIds: pinnedSessions });
  const services = { sessions: { list: store(state) },
    workspaces: { list: workspaceStore, rename: async () => ({}), pinSession: async () => {}, unpinSession: async () => {}, ...workspaceApi },
    uiSession: { adapter: { current: store(binding) } }, ...extraServices };
  const react = {
    Component: class {}, Fragment: 'fragment',
    // v0.22.1：GitModule 改用 react.memo；测试替身直接返回组件本身（浅比较不参与断言）。
    memo: component => component,
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState: init => { let value = typeof init === 'function' ? init() : init; return [value, next => { value = typeof next === 'function' ? next(value) : next; }]; },
    useRef: value => ({ current: value }), useMemo: fn => fn(), useCallback: fn => fn,
    useEffect: fn => effects.push(fn),
    ...reactOverrides,
  };
  const localeListeners = new Set();
  let activeLanguage = language;
  const ctx = {
    get: key => services[key], uiSession: services.uiSession,
    locale: {
      register: (ns, dicts) => { dictionaries.push(dicts); },
      bind: () => key => dictionaries[0]?.[activeLanguage]?.[key] ?? key,
      getSnapshot: language ? () => ({ active: activeLanguage }) : undefined,
      subscribe: (listener) => { localeListeners.add(listener); return () => localeListeners.delete(listener); },
    },
    effect: (fn, label) => {
      if (effectFilter(label)) fn();
      if (label?.includes('sidebar watcher')) sidebarEffect = fn;
    },
    slots: {
      inject: (name, fn) => fn(),
      register: (meta, Component) => { slotEntries.push({ meta, Component }); slots.set(meta.name, Component); },
    },
  };
  const document = {
    createElement: () => ({ dataset: {}, remove() {} }), head: { appendChild: tag => styles.push(tag.textContent) },
    querySelectorAll: () => [], querySelector, body: {},
    // v0.24.0：官方开关 pointerdown 的捕获监听挂在 document 上；桩里记录监听器即可。
    addEventListener() {}, removeEventListener() {},
    // 让位 effect 会往 documentElement 写自有 CSS 变量；这里给出最小 style 桩。
    documentElement: {
      style: {
        setProperty: (name, value) => { rootStyleValues.set(name, String(value)); },
        removeProperty: name => { rootStyleValues.delete(name); },
        getPropertyValue: name => rootStyleValues.get(name) ?? '',
      },
      getAttribute: name => rootAttributes.get(name) ?? null,
      setAttribute: (name, value) => { rootAttributes.set(name, String(value)); },
      removeAttribute: name => { rootAttributes.delete(name); },
      hasAttribute: name => rootAttributes.has(name)
        || (name === 'data-windows-titlebar' ? windows : name === 'data-fullscreen' && fullscreen),
    },
  };
  const window = {
    // v0.18.2：primitives 可注入（默认空对象 → 客户端走本地回退控件）。
    __ModuleLoader__: { load: ({ factory }) => { window.plugin = factory(name => name === 'react' ? react : name === 'react-dom' ? reactDom : name === '@deepseek-ai/dsh-client-ui-primitives' ? (primitives ?? {}) : {}); } },
    innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout,
    // v0.18.2：让位 effect 用 rAF 合并对账、用 ResizeObserver 跟踪列宽；测试只关心首次写入。
    requestAnimationFrame: fn => { setTimeout(fn, 0); return 0; }, cancelAnimationFrame: () => {},
    addEventListener() {}, removeEventListener() {},
    setInterval: fn => { const id = intervals.size + 1; intervals.set(id, fn); return id; }, clearInterval: id => intervals.delete(id),
    getComputedStyle: () => ({ getPropertyValue: name => name === '--dsh-windows-titlebar-height' ? '40px' : fullscreen ? '0px' : '40px' }),
  };
  const reactDom = { createPortal: (node) => node, ...reactDomOverrides };
  vm.runInNewContext(source, {
    window, document, URLSearchParams, setTimeout, clearTimeout, ...globals,
    MutationObserver: class {
      constructor(callback) { this.callback = callback; }
      observe() { domListeners.add(this.callback); }
      disconnect() { domListeners.delete(this.callback); }
    },
    ResizeObserver: class {
      constructor(callback) { this.callback = callback; }
      observe() {}
      disconnect() {}
    },
    localStorage: { getItem: key => persisted.get(key) ?? null, setItem: (key, value) => persisted.set(key, value) },
    fetch: async (url, init) => {
      const call = { url, payload: JSON.parse(init?.body ?? '{}') }; calls.push(call);
      const body = await respond(call);
      return { ok: true, json: async () => body };
    },
  });
  window.plugin.apply(ctx);
  const root = () => slots.get('shell.overlay')({ usePanelInfo: fn => fn({ activePanelId: null }) });
  const button = () => nodes(root()).find(node => node?.type?.name === 'HudFloatingButton')?.type();
  const panel = () => {
    const element = nodes(root()).find(node => node?.type?.name === 'HudPanel');
    if (!element) throw new Error('HUD panel is closed');
    effects.length = 0;
    return element.type(element.props);
  };
  // 事件触发后，保留单个组件的 state 槽位供测试重渲染。
  const mount = element => {
    const values = [];
    return () => {
      let index = 0;
      const originalUseState = react.useState;
      react.useState = initial => {
        const slot = index++;
        if (slot === values.length) values.push(typeof initial === 'function' ? initial() : initial);
        return [values[slot], next => { values[slot] = typeof next === 'function' ? next(values[slot]) : next; }];
      };
      try { return element.type(element.props); }
      finally { react.useState = originalUseState; }
    };
  };
  return { styles, calls, effects, intervals, services, persisted, dictionaries, rootAttributes, rootStyleValues, root, button, panel, mount, slotEntries,
    // 模拟 DSH 切换界面语言：更新快照并通知所有订阅者。
    setLanguage: (next) => {
      activeLanguage = next;
      for (const listener of [...localeListeners]) listener();
    },
    // 模拟「发送首条消息后进入真实会话」：同时更新列表 current 与主视图绑定。
    setSession: (id) => { state.current = id; binding.key = id; },
    runPolls: () => effects.filter(fn => /call\("(?:git|mcp)"/.test(String(fn))).map(fn => fn()),
    startSidebarWatcher: () => sidebarEffect(), notifyDOM: () => { for (const listener of domListeners) listener(); },
  };
}

export function nodes(node) {
  if (!node || typeof node !== 'object') return [];
  return [node, ...(node.children ?? []).flat(Infinity).flatMap(nodes)];
}
export function moduleOf(panel, name) { return nodes(panel).find(node => node.type?.name === name); }
export const settled = () => new Promise(resolve => setImmediate(resolve));

/** 按「函数声明 + 平衡大括号」从客户端 bundle 抽取一个函数/箭头函数体。 */
export function extractFunctionFrom(text, name) {
  const start = text.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`function ${name} must exist in lib/client.js`);
  let index = text.indexOf('(', start);
  let parens = 0;
  for (; index < text.length; index += 1) {
    if (text[index] === '(') parens += 1;
    else if (text[index] === ')') { parens -= 1; if (parens === 0) break; }
  }
  index = text.indexOf('{', index);
  let depth = 0;
  for (; index < text.length; index += 1) {
    const ch = text[index];
    if (ch === '{') depth += 1;
    else if (ch === '}') { depth -= 1; if (depth === 0) return text.slice(start, index + 1); }
  }
  throw new Error(`unbalanced braces for ${name}`);
}

/** 从默认的 lib/client.js 抽取函数（保留旧签名）。 */
export function extractFunction(name) {
  return extractFunctionFrom(source, name);
}

/** 抽取 `const <name> = async (...) => { ... };` 形式的处理器（按平衡大括号扫描）。 */
export function extractArrowHandler(name) {
  const start = source.indexOf(`const ${name} = `);
  if (start < 0) throw new Error(`handler ${name} must exist in lib/client.js`);
  const braceStart = source.indexOf('=> {', start);
  if (braceStart < 0) throw new Error(`handler ${name} is not a block arrow function`);
  let depth = 0;
  for (let index = braceStart + 3; index < source.length; index += 1) {
    const ch = source[index];
    if (ch === '{') depth += 1;
    else if (ch === '}') { depth -= 1; if (depth === 0) return source.slice(start, index + 1); }
  }
  throw new Error(`unbalanced braces for ${name}`);
}

/**
 * 抽取 `const <name> = [...]` / `const <name> = {...}` / `const <name> = <字面量>;` 形式的顶层常量：
 * 跳过字符串与模板字符串，按方括号/花括号平衡扫描，直到与开头括号配对；数字等简单字面量扫到第一个分号
 * （不依赖换行与缩进，避免格式化后失效）。
 */
export function extractConstFrom(text, name) {
  const pattern = `const ${name} = `;
  const start = text.indexOf(pattern);
  if (start < 0) throw new Error(`const ${name} must exist in lib/client.js`);
  const bodyStart = start + pattern.length;
  const opener = text[bodyStart];
  const closer = opener === '[' ? ']' : opener === '{' ? '}' : null;
  if (closer === null) {
    // 简单字面量（数字 / 字符串 / 布尔）：扫到第一个分号，跳过引号内内容。
    let simpleQuote = null;
    let simpleEscaped = false;
    for (let index = bodyStart; index < text.length; index += 1) {
      const ch = text[index];
      if (simpleQuote !== null) {
        if (simpleEscaped) simpleEscaped = false;
        else if (ch === '\\') simpleEscaped = true;
        else if (ch === simpleQuote) simpleQuote = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') { simpleQuote = ch; continue; }
      if (ch === ';') return text.slice(start, index + 1);
    }
    throw new Error(`unterminated const ${name}`);
  }
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let index = bodyStart; index < text.length; index += 1) {
    const ch = text[index];
    if (quote !== null) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === opener) depth += 1;
    else if (ch === closer) {
      depth -= 1;
      if (depth === 0) return text.slice(start, index + 1);
    }
  }
  throw new Error(`unbalanced brackets for ${name}`);
}

/** 从默认的 lib/client.js 抽取顶层常量（保留旧签名）。 */
export function extractConst(name) {
  return extractConstFrom(source, name);
}

export { source as clientSource };
