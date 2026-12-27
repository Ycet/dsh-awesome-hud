// v0.18.1：工作区标题（hover 态、菜单、原位改名）
//
// 覆盖点：
//   1. 标题从纯文本 span 升级为可聚焦按钮（hover 灰底、点击/右键开菜单）；
//   2. 菜单三项顺序固定，文案随宿主文件管理器变化，能力缺失时置灰并带原因；
//   3. 菜单坐标按视口夹取，菜单宽度/层级沿用既有 .hud-git-menu 体系；
//   4. 文本控件接入 IME 生命周期，编辑态不渲染取消/确认按钮。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { hudClient, moduleOf, nodes } from './helpers/client-harness.mjs';

const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');

function slice(from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start + from.length);
  assert.ok(start >= 0 && end > start, `slice ${from}`);
  return source.slice(start, end);
}

/** 在独立 vm 上下文里执行「菜单项构建 + 坐标夹取」相关的真实源码。 */
function menuContext() {
  const context = vm.createContext({});
  vm.runInContext(slice('// —— 标题菜单项（v0.18.1）——', 'function panelVisibleModules'), context);
  vm.runInContext(slice('const HUD_MENU_WIDTH = 200;', 'function GitMenu('), context);
  return {
    context,
    workspaceMenuItems: vm.runInContext('workspaceMenuItems', context),
    folderMenuItems: context.folderMenuItems,
    sessionMenuItems: vm.runInContext('sessionMenuItems', context),
    clampMenuPosition: vm.runInContext('clampMenuPosition', context),
    menuAnchorFrom: vm.runInContext('menuAnchorFrom', context),
    constants: vm.runInContext('({ width: HUD_MENU_WIDTH, margin: HUD_MENU_MARGIN, item: HUD_MENU_ITEM_HEIGHT, divider: HUD_MENU_DIVIDER_HEIGHT, padding: HUD_MENU_PADDING })', context),
  };
}

const t = (key) => key;

const workingWorkspace = () => ({
  workspaceId: 'w1',
  path: '/work/session',
  title: 'Session',
  updatedAt: 2,
  sessionIds: ['sess'],
});

function workspaceClient(extra = {}) {
  return hudClient({
    state: { current: 'sess', byId: { sess: { cwd: '/work/session', updatedAt: 2, displayTitle: 'Session A' } } },
    current: 'sess',
    workspaces: [workingWorkspace()],
    ...extra,
  });
}

test('工作区标题是按钮：hover 灰底、点击与右键都能打开菜单', () => {
  const client = workspaceClient();
  const session = moduleOf(client.panel(), 'SessionModule');
  assert.equal(session.props.workspacePath, '/work/session');
  assert.equal(session.props.canRenameWorkspace, true);
  const title = moduleOf(session.type(session.props), 'WorkspaceTitle');
  assert.equal(typeof title.props.onRename, 'function');
  assert.equal(typeof title.props.onCopyName, 'function');
  const folders = moduleOf(session.type(session.props), 'WorkspaceFolders');
  assert.equal(typeof folders.props.onRevealWorkspace, 'function');
  assert.equal(typeof folders.props.onCopyWorkspacePath, 'function');
  assert.deepEqual([...folders.props.folders], ['/work/session']);
  const tree = nodes(title.type(title.props));
  const button = tree.find((node) => node.props.className === 'hud-module-title hud-workspace-name');
  assert.equal(button.type, 'button');
  assert.equal(typeof button.props.onClick, 'function');
  assert.equal(typeof button.props.onContextMenu, 'function');
  assert.equal(button.props['aria-haspopup'], 'menu');
  // v0.24.3：名称改用官方悬停框展示完整信息，不再挂原生 title（否则两个提示会叠在一起）。
  assert.equal(button.props.title, undefined);
  assert.equal(button.props.text ?? button.children[0], 'Session', '标题文本仍完整渲染，省略号由 CSS 负责');
  // v0.24.3：名称行里还有一个「···」更多按钮，与右键菜单同一入口。
  const more = tree.find((node) => node.props?.className === 'hud-more-btn');
  assert.ok(more, '名称行渲染「···」按钮');
  assert.equal(more.props['data-hud-more'], 'workspace');
  assert.equal(more.props['aria-haspopup'], 'menu');
  assert.equal(typeof more.props.onClick, 'function');
  // 名称行与悬停框外层都在（`.hud-name-hover` 承担 flex 尺寸，官方 HoverCard 自己再包一层）。
  assert.ok(tree.some((node) => node.props?.className === 'hud-name-row'), '名称与「···」同排');
  assert.ok(tree.some((node) => node.props?.className === 'hud-name-hover'), '整行外包悬停框容器');
});

test('工作区标题不再渲染铅笔/确认类按钮，编辑态只有输入框', () => {
  const start = source.indexOf('function WorkspaceTitle(props)');
  const end = source.indexOf('function SessionTitleRow(props)', start);
  assert.ok(start > 0 && end > start);
  const body = source.slice(start, end);
  assert.equal(body.includes('hud-ic-btn'), false, '编辑态不得再出现取消/确认按钮');
  assert.equal(body.includes('react.createElement(Icon, { name: "close"'), false);
  assert.equal(body.includes('react.createElement(Icon, { name: "check"'), false);
  assert.match(body, /\.\.\.IME_INPUT_PROPS/);
  assert.match(body, /className: "hud-workspace-edit"/);
  // 失焦提交：文档级 pointerdown 监听，命中输入框内部则忽略
  assert.match(body, /addEventListener\("pointerdown", onPointerDown, true\)/);
  assert.match(body, /removeEventListener\("pointerdown", onPointerDown, true\)/);
});

test('工作区菜单只提供名称和编辑操作，文件夹菜单使用官方平台文案', () => {
  const { workspaceMenuItems, folderMenuItems } = menuContext();
  const items = workspaceMenuItems({ t, canRename: true, onEdit() {}, onCopyName() {}, workspaceTitle: "Project" });
  assert.deepEqual([...items.map(item => item.key)], ['rename', 'edit', 'copy-name']);
  assert.ok(items.every(item => !item.disabled));
  for (const fileManager of ['finder', 'explorer', 'directory', null]) {
    const folder = folderMenuItems({ t, desktopAvailable: true, fileManager }, '/work');
    assert.deepEqual([...folder.map(item => item.label)], [fileManager === 'finder' ? 'workspaceMenuRevealFinder' : 'folderMenuReveal', 'workspaceMenuCopyPath']);
    assert.equal(folder[0].disabled, false);
  }
});

test('旧版缺少编辑服务时可复制名称，文件管理器不可用时仍可复制路径', () => {
  const { workspaceMenuItems, folderMenuItems } = menuContext();
  const items = workspaceMenuItems({ t, workspaceTitle: 'Project', onCopyName() {}, canRename: false, renameReason: 'workspaceRenameUnregistered' });
  assert.equal(items[0].reason, 'workspaceRenameUnregistered');
  assert.equal(items[1].disabled, true);
  assert.equal(items[1].reason, 'workspaceEditUnavailable');
  assert.equal(items[2].disabled, false);
  const folder = folderMenuItems({ t, desktopAvailable: false }, '/work');
  assert.equal(folder[0].disabled, true);
  assert.equal(folder[0].reason, 'revealUnavailable');
  assert.ok(!folder[1].disabled);
});

test('编辑调用官方工作区服务并传递当前工作区 ID', async () => {
  const fired = [];
  const client = workspaceClient({ extraServices: { uiWorkspace: { editProject: id => fired.push(id) } } });
  const session = moduleOf(client.panel(), 'SessionModule');
  const title = moduleOf(session.type(session.props), 'WorkspaceTitle');
  const items = menuContext().workspaceMenuItems({ ...title.props, t,
    onRename: () => fired.push('rename'), onCopyName: () => fired.push('copy') });
  for (const item of items) await item.run();
  assert.deepEqual(fired, ['rename', 'w1', 'copy']);
});

test('多个目录以工作区主目录为首，展开、右键、更多按钮和收起互不干扰', async () => {
  const main = 'C:/work/main', other = 'C:/extra/tools';
  const values = [];
  let cursor = 0;
  const client = workspaceClient({
    primitives: { IconFolderCloseRegular: () => null },
    workspaces: [{ ...workingWorkspace(), path: main, defaultEnvironmentId: 'env' }],
    workspaceApi: { environments: { getSnapshot: () => [{ environmentId: 'env', resources:
      [main, other, main].map(path => ({ kind: 'dir', path })) }], subscribe: () => () => {} } },
    reactOverrides: { useState(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = typeof initial === 'function' ? initial() : initial;
      return [values[i], value => { values[i] = typeof value === 'function' ? value(values[i]) : value; }];
    } },
  });
  const session = moduleOf(client.panel(), 'SessionModule');
  const view = moduleOf(session.type(session.props), 'WorkspaceFolders');
  const start = cursor;
  const copied = [];
  const render = () => {
    cursor = start;
    return view.type({ ...view.props, desktopAvailable: true, onCopyWorkspacePath: path => copied.push(path) });
  };
  const rows = () => nodes(render()).filter(n => n.props.className === 'hud-name-row hud-folder-row');
  assert.equal(rows().length, 1);
  assert.equal(rows()[0].children[0].props.title, main);
  assert.ok(nodes(render()).some(n => n.props.name === 'IconFolderCloseRegular'));
  assert.ok(nodes(render()).some(n => n.children.includes('+1')));
  rows()[0].children[0].props.onClick();
  assert.equal(rows().length, 2);
  assert.equal(rows()[1].children[0].props.title, other);
  const event = { preventDefault() {}, stopPropagation() {}, clientX: 15, clientY: 24 };
  rows()[1].props.onContextMenu(event);
  const menu = () => moduleOf(render(), 'HudMenu').props;
  await menu().items[0].run();
  assert.deepEqual(JSON.parse(JSON.stringify(client.calls.at(-1).payload)), { path: other, action: 'reveal', workspaceId: 'w1' });
  menu().onClose();
  rows()[1].children[1].props.onClick(event);
  menu().items[1].run();
  assert.deepEqual(copied, [other]);
  menu().onClose();
  rows()[0].children[0].props.onClick();
  assert.equal(rows().length, 1);
});

test('菜单坐标夹取到视口内，未知视口保持原始坐标', () => {
  const { clampMenuPosition, constants } = menuContext();
  const viewportContext = menuContext();
  viewportContext.context.innerWidth = 800;
  viewportContext.context.innerHeight = 600;
  const clamped = viewportContext.clampMenuPosition(790, 590, 5, 1);
  const maxLeft = 800 - constants.width - constants.margin;
  const maxTop = 600 - (constants.padding + 5 * constants.item + constants.divider) - constants.margin;
  assert.equal(clamped.left, maxLeft);
  assert.equal(clamped.top, maxTop);

  const corner = viewportContext.clampMenuPosition(2, 3, 3, 0);
  assert.equal(corner.left, constants.margin);
  assert.equal(corner.top, constants.margin);

  const raw = clampMenuPosition(30, 40, 3, 0);
  assert.deepEqual({ left: raw.left, top: raw.top }, { left: 30, top: 40 });
});

test('菜单锚点优先鼠标位置，键盘触发退回元素左下角', () => {
  const { menuAnchorFrom } = menuContext();
  const point = (event) => { const anchor = menuAnchorFrom(event); return { x: anchor.x, y: anchor.y }; };
  assert.deepEqual(point({ clientX: 120, clientY: 240 }), { x: 120, y: 240 });
  const rect = { left: 40, bottom: 60 };
  assert.deepEqual(point({ clientX: 0, clientY: 0, currentTarget: { getBoundingClientRect: () => rect } }), { x: 40, y: 64 });
  assert.deepEqual(point(undefined), { x: 8, y: 8 });
});

test('工作区标题样式：hover 灰底、编辑输入框与置顶图钉都在样式表里', () => {
  const client = workspaceClient();
  const css = client.styles.join('');
  // v0.24.3：hover 灰底改由整行（名称 + 「···」）承担，名称按钮自身不再画胶囊。
  assert.match(css, /\.hud-name-row:hover\{background:color-mix\(in srgb,var\(--dsw-alias-label-primary\) 8%,transparent\)\}/);
  assert.match(css, /\.hud-workspace-name:hover:not\(:disabled\)\{background:0 0\}/);
  assert.match(css, /\.hud-name-row\{display:flex;align-items:center;gap:2px;min-width:0;width:100%/);
  assert.match(css, /\.hud-workspace-edit\{/);
  assert.match(css, /\.hud-pin-mark\{/);
  // 旧的「会话行里的确认按钮」样式必须移除
  assert.equal(css.includes('.hud-session-name-row .hud-ic-btn'), false);
});

test('工作区名称与编辑态使用官方立方体图标，保留旧版回退', () => {
  for (const supported of [true, false]) {
    const client = workspaceClient({ primitives: supported ? { IconCubeOutlineRegular: () => null } : {} });
    const session = moduleOf(client.panel(), 'SessionModule');
    const title = moduleOf(session.type(session.props), 'WorkspaceTitle');
    const row = nodes(title.type(title.props)).find(n => n.props.className === 'hud-name-row');
    const icon = row.children[0];
    assert.equal(icon.props.className, 'hud-workspace-cube');
    assert.equal(icon.props['aria-hidden'], 'true');
    if (supported) assert.equal(icon.children[0].props.name, 'IconCubeOutlineRegular');
    else assert.equal(icon.children[0].type, 'svg');
    assert.match(client.styles.join(''), /\.hud-workspace-cube\{[^}]*pointer-events:none/);
    assert.match(source, /className: "hud-workspace-edit-row" \},\s*workspaceIcon,/);
  }
});

/** 在最小 react 桩里执行真实的 HudMenu：验证菜单结构、置灰原因与点击顺序。 */
function renderMenu(items, options = {}) {
  const closed = [];
  const ran = [];
  const context = vm.createContext({
    react: {
      Fragment: 'fragment',
      createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
      useEffect: () => undefined,
      // v0.22.1：HudMenu 渲染后按实测尺寸夹取，需要 useRef 与 useState。
      useRef: (value) => ({ current: value }),
      useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => undefined],
    },
    react_dom: { createPortal: (node) => node },
    document: { body: {} },
    MenuIcon: () => null,
    Icon: () => null,
    isImeComposing: () => false,
  });
  vm.runInContext(slice('const HUD_MENU_WIDTH = 200;', 'function GitMenu('), context);
  const tree = vm.runInContext('HudMenu', context)({
    items,
    x: 20,
    y: 30,
    label: 'menu-label',
    onClose: () => closed.push(true),
  });
  const nodesOf = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return [];
    return [node, ...(node.children ?? []).flat(Infinity).flatMap(nodesOf)];
  };
  const all = nodesOf(tree);
  const menu = all.find((node) => node.props.role === 'menu');
  const buttons = all.filter((node) => node.props.role === 'menuitem');
  const backdrop = all.find((node) => node.props.style?.position === 'fixed' && node.props.style?.zIndex === 2147483004);
  return { menu, buttons, backdrop, closed, ran, all };
}

test('菜单渲染：portal 遮罩 + role=menu + 置灰项带原因，点击项先关闭再执行', async () => {
  const item = { key: 'k', label: 'label', icon: undefined, run: () => undefined };
  const built = menuContext().workspaceMenuItems({ t, workspacePath: '/work/session', canRename: false, renameReason: 'workspaceRenameUnregistered', desktopAvailable: true, fileManager: 'finder' });
  const rendered = renderMenu(built);
  assert.ok(rendered.backdrop, '需要有透明遮罩用于点击关闭');
  assert.ok(rendered.menu, 'role=menu 容器必须存在');
  assert.equal(rendered.menu.props['aria-label'], 'menu-label');
  assert.equal(rendered.menu.props.style.width, 200);
  assert.equal(rendered.buttons.length, 3);
  assert.equal(rendered.buttons[0].props.disabled, true);
  assert.equal(rendered.buttons[0].props.title, 'workspaceRenameUnregistered');
  assert.equal(rendered.buttons[1].props.disabled, true);

  const fired = [];
  const live = renderMenu([{ ...item, run: () => fired.push('run') }]);
  live.buttons[0].props.onClick({ stopPropagation() {} });
  assert.deepEqual(fired, ['run']);
  assert.equal(live.closed.length, 1);

  // 置灰项点击：不执行、不关闭
  const disabled = renderMenu([{ ...item, disabled: true, reason: 'why', run: () => fired.push('bad') }]);
  disabled.buttons[0].props.onClick({ stopPropagation() {} });
  assert.deepEqual(fired, ['run']);
  assert.equal(disabled.closed.length, 0);
});

test('复制工作区名称项前有分割线', () => {
  const { workspaceMenuItems } = menuContext();
  const items = workspaceMenuItems({ t, workspacePath: '/work/session', canRename: true, desktopAvailable: true, fileManager: 'finder' });
  // 三项顺序不变，只有复制项前插入分割线（HudMenu 已支持 separatorBefore）
  assert.deepEqual([...items.map((item) => item.key)], ['rename', 'edit', 'copy-name']);
  assert.deepEqual([...items.map((item) => item.separatorBefore === true)], [false, false, true]);
  // 分割线复用现有样式，不新增类名
  assert.equal(source.includes('.hud-menu-divider'), false);
  assert.match(source, /\.hud-git-menu-divider\{flex:none;height:1px;/);
});
