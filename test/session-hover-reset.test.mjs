// dsh-awesome-hud — v0.25.3：打开/关闭 HUD 设置都会复位会话模块悬停态，避免用时标签残留。
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { extractFunction } from './helpers/client-harness.mjs';

const nodes = (node) => {
  if (node === null || node === undefined || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  return [node, ...(node.children ?? []).flat(Infinity).flatMap(nodes)];
};

/** 状态化 React 桩：只执行 SessionModule 自身的 useState/useEffect，子组件保留为元素供断言与触发回调。 */
function createSessionRuntime() {
  const states = [];
  const effectSlots = [];
  let stateCursor = 0;
  let effectCursor = 0;
  let pendingEffects = [];
  const react = {
    Fragment: 'fragment',
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState(initial) {
      const index = stateCursor++;
      if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
      return [states[index], (next) => { states[index] = typeof next === 'function' ? next(states[index]) : next; }];
    },
    useCallback: (fn) => fn,
    useEffect(fn, deps) {
      const index = effectCursor++;
      const previous = effectSlots[index];
      const changed = previous === undefined
        || !Array.isArray(deps)
        || !Array.isArray(previous.deps)
        || deps.length !== previous.deps.length
        || deps.some((value, position) => !Object.is(value, previous.deps[position]));
      if (!changed) return;
      if (typeof previous?.cleanup === 'function') previous.cleanup();
      effectSlots[index] = { deps: Array.isArray(deps) ? [...deps] : null, cleanup: null };
      pendingEffects.push({ index, fn });
    },
  };
  const context = vm.createContext({
    react,
    WorkspaceTitle: function WorkspaceTitle() { return null; },
    SessionTitleRow: function SessionTitleRow() { return null; },
    SettingsDialog: function SettingsDialog() { return null; },
    Icon: function Icon() { return null; },
    t: (key) => key,
  });
  vm.runInContext(`const SESSION_ENVIRONMENT_ROWS = "conversation.session.panel.environment.row";\n${extractFunction('readSessionEnvironmentRows')}\n${extractFunction('officialLocalChangesAvailable')}\n${extractFunction('SessionModule')}\nthis.SessionModule = SessionModule;`, context);
  context.ctx = { slots: { entriesOfSlot: () => [] } };
  const render = () => {
    stateCursor = 0;
    effectCursor = 0;
    pendingEffects = [];
    return context.SessionModule({
      onSettingsChange() {},
      hasSession: true,
      providerLabel: null,
      modelBadge: null,
      agentTeamEnabled: false,
      sessionActivity: null,
    });
  };
  const flush = () => {
    const queued = pendingEffects.splice(0);
    for (const { index, fn } of queued) {
      const cleanup = fn();
      if (effectSlots[index] !== undefined) effectSlots[index].cleanup = cleanup;
    }
  };
  const rowOf = (tree) => nodes(tree).find((node) => typeof node.type === 'function' && node.type.name === 'SessionTitleRow');
  const dialogOf = (tree) => nodes(tree).find((node) => typeof node.type === 'function' && node.type.name === 'SettingsDialog');
  return { render, flush, rowOf, dialogOf };
}

test('关闭 HUD 设置后会话悬停态清零；设置打开期间不因指针事件重新悬停，关闭后可再次移入显示用时', () => {
  const runtime = createSessionRuntime();
  let tree = runtime.render();
  runtime.flush();
  tree = runtime.render();
  assert.equal(runtime.rowOf(tree).props.moduleHovered, false, '初始未悬停');

  // 鼠标移入会话模块：悬停态为 true。
  tree.props.onPointerEnter({ pointerType: 'mouse' });
  tree = runtime.render();
  assert.equal(runtime.rowOf(tree).props.moduleHovered, true, '鼠标进入会话模块后进入悬停态');

  // 点击齿轮打开 HUD 设置：立刻清空悬停态（原实现没清，导致关闭后残留）。
  const gear = nodes(tree).find((node) => node.type === 'button' && node.props?.className === 'hud-settings-btn');
  assert.ok(gear, '会话模块右上角齿轮按钮存在');
  gear.props.onClick();
  runtime.flush();
  tree = runtime.render();
  assert.equal(runtime.rowOf(tree).props.moduleHovered, false, '打开设置时清零');
  const dialog = runtime.dialogOf(tree);
  assert.ok(dialog, '设置弹窗已打开');

  // 设置打开期间即使收到 pointerenter 也不再进入悬停态。
  tree.props.onPointerEnter({ pointerType: 'mouse' });
  tree = runtime.render();
  assert.equal(runtime.rowOf(tree).props.moduleHovered, false, '设置打开期间忽略 pointerenter');
  runtime.flush();
  tree = runtime.render();
  assert.equal(runtime.rowOf(tree).props.moduleHovered, false, 'effect 触发后仍为 false');

  // 点击关闭：鼠标仍在模块外，悬停态保持 false，标签不会被 hook 切到实时用时。
  runtime.dialogOf(tree).props.onClose();
  runtime.flush();
  tree = runtime.render();
  assert.equal(runtime.dialogOf(tree), undefined, '设置弹窗已关闭');
  assert.equal(runtime.rowOf(tree).props.moduleHovered, false, '关闭设置后不残留悬停态');

  // 再次真正移入/移出仍正常切换。
  tree.props.onPointerEnter({ pointerType: 'mouse' });
  tree = runtime.render();
  assert.equal(runtime.rowOf(tree).props.moduleHovered, true, '关闭后重新移入可恢复悬停');
  tree.props.onPointerLeave();
  tree = runtime.render();
  assert.equal(runtime.rowOf(tree).props.moduleHovered, false, '移出后恢复非悬停');
});

test('保存设置关闭弹窗同样复位悬停态；触屏 pointerType 仍不触发悬停', () => {
  const runtime = createSessionRuntime();
  let tree = runtime.render();
  runtime.flush();
  tree = runtime.render();
  tree.props.onPointerEnter({ pointerType: 'mouse' });
  tree = runtime.render();
  assert.equal(runtime.rowOf(tree).props.moduleHovered, true);

  // 打开设置并走保存回调（onConfirm 后 closeSettings）。
  nodes(tree).find((node) => node.type === 'button' && node.props?.className === 'hud-settings-btn').props.onClick();
  runtime.flush();
  tree = runtime.render();
  let dialog = runtime.dialogOf(tree);
  assert.ok(dialog);
  runtime.rowOf(tree);
  dialog.props.onConfirm();
  runtime.flush();
  tree = runtime.render();
  assert.equal(runtime.dialogOf(tree), undefined);
  assert.equal(runtime.rowOf(tree).props.moduleHovered, false, '保存后关闭设置同样复位');

  // 触屏/笔不会进入悬停态。
  tree.props.onPointerEnter({ pointerType: 'touch' });
  tree = runtime.render();
  assert.equal(runtime.rowOf(tree).props.moduleHovered, false);
  tree.props.onPointerEnter({ pointerType: 'touch' });
  tree = runtime.render();
  assert.equal(runtime.rowOf(tree).props.moduleHovered, false);
});
