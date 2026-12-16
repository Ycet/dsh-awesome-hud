// dsh-awesome-hud — 本轮：当前会话压缩时禁用「压缩」按钮
//  1) 纯函数 sessionCompactingOf：最后一条 compaction 标记是 start 且未过期才算压缩中；
//  2) 宿主跟踪：会话事件流维护开关、首次查询按日志兜底补扫、超过有效期视为陈旧；
//  3) 接线：context/breakdown 下发 compacting，客户端据此把拆分按钮两半置灰并改文案。
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { COMPACTING_MAX_AGE_MS, sessionCompactingOf } from "../lib/status.js";
import { extractFunction } from "./helpers/client-harness.mjs";

const clientSource = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");
const hostSource = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");

const NOW = 2_000_000_000_000;
const startEvent = (time = NOW - 1000, compactionId = "c1") => ({ type: "compaction/start", time, data: { compactionId } });
const endEvent = (time = NOW - 500, compactionId = "c1") => ({ type: "compaction/end", time, data: { compactionId } });

test("压缩态纯函数：最后一条标记是 start 才算压缩中", () => {
  assert.equal(sessionCompactingOf([], { now: NOW }), false);
  assert.equal(sessionCompactingOf(null, { now: NOW }), false);
  assert.equal(sessionCompactingOf([startEvent()], { now: NOW }), true);
  assert.equal(sessionCompactingOf([startEvent(), endEvent()], { now: NOW }), false, "已结束");
  assert.equal(sessionCompactingOf([endEvent(), startEvent()], { now: NOW }), true, "结束后又开了一次");
  // 无关事件不影响判定。
  assert.equal(sessionCompactingOf([{ type: "turn/start", time: NOW, data: {} }, startEvent()], { now: NOW }), true);
});

test("压缩态纯函数：未配对的 start 超过有效期即视为陈旧标记", () => {
  const stale = startEvent(NOW - COMPACTING_MAX_AGE_MS - 1);
  assert.equal(sessionCompactingOf([stale], { now: NOW }), false);
  assert.equal(sessionCompactingOf([stale], { now: NOW, maxAgeMs: COMPACTING_MAX_AGE_MS + 5000 }), true, "窗口可配置");
  // 缺时间戳按「刚刚开始」处理，不误判为陈旧。
  assert.equal(sessionCompactingOf([{ type: "compaction/start", data: {} }], { now: NOW }), true);
});

/** 把宿主侧那段压缩态跟踪（Map + 两个箭头函数）抽出来，在同一份源码上验证行为。 */
function loadHostTracker(initialEvents) {
  const start = hostSource.indexOf("const compactionOpen = new Map();");
  const end = hostSource.indexOf("/**\n\t * v0.20.0：当前生效的自定义「AI 生成提示词」");
  assert.ok(start > 0 && end > start, "host tracker slice");
  const slice = hostSource.slice(start, end);
  const context = vm.createContext({ Map, Set, Date, Number, Array, Object, JSON, sessionCompactingOf, COMPACTING_MAX_AGE_MS });
  vm.runInContext(
    [
      // 订阅块引用 ctx：这里给出最小桩（on 返回解绑函数、effect 立即执行）。
      "const sessionListeners = [];",
      "const ctx = { on: (name, fn, options) => { sessionListeners.push({ name, fn, options }); return () => {}; }, effect: (fn) => fn() };",
      `const sessionEvents = ${JSON.stringify(initialEvents ?? [])};`,
      slice,
      "this.tracker = { noteCompactionEvent, compactingOfSession, compactionOpen, compactionScanned };",
      "this.sessionListeners = sessionListeners;",
    ].join("\n"),
    context,
  );
  return context;
}

test("宿主跟踪：compaction/start 打开、compaction/end 关闭", () => {
  const context = loadHostTracker([]);
  const { noteCompactionEvent, compactingOfSession } = context.tracker;
  const session = { id: "s1", snapshotEvents: () => [] };
  assert.equal(compactingOfSession(session, "s1"), false, "初始未压缩");
  noteCompactionEvent(session, startEvent(Date.now()));
  assert.equal(compactingOfSession(session, "s1"), true, "收到 start 后压缩中");
  noteCompactionEvent(session, endEvent(Date.now()));
  assert.equal(compactingOfSession(session, "s1"), false, "收到 end 后恢复");
});

test("宿主跟踪：结束事件只关闭同一次压缩，不影响随后开始的另一次", () => {
  const context = loadHostTracker([]);
  const { noteCompactionEvent, compactingOfSession } = context.tracker;
  const session = { id: "s1", snapshotEvents: () => [] };
  noteCompactionEvent(session, startEvent(Date.now(), "c1"));
  noteCompactionEvent(session, startEvent(Date.now(), "c2"));
  noteCompactionEvent(session, endEvent(Date.now(), "c1"));
  assert.equal(compactingOfSession(session, "s1"), true, "c1 的结束事件不能关掉 c2");
  noteCompactionEvent(session, endEvent(Date.now(), "c2"));
  assert.equal(compactingOfSession(session, "s1"), false);
});

test("宿主跟踪：宿主重启漏事件时按会话日志兜底补扫，过期标记不生效", () => {
  // 日志里留着一条未配对的 start（进程在压缩中途退出）→ 未过期时判定为压缩中。
  const fresh = loadHostTracker([]);
  const freshSession = { id: "s1", snapshotEvents: () => [startEvent(Date.now())] };
  assert.equal(fresh.tracker.compactingOfSession(freshSession, "s1"), true, "兜底补扫能识别未配对 start");
  // 过期标记：既不算压缩中，也不留在 Map 里。
  const stale = loadHostTracker([]);
  const staleSession = { id: "s1", snapshotEvents: () => [startEvent(Date.now() - COMPACTING_MAX_AGE_MS - 1)] };
  assert.equal(stale.tracker.compactingOfSession(staleSession, "s1"), false, "陈旧标记不生效");
  // 已配对的日志不算压缩中。
  const closed = loadHostTracker([]);
  const closedSession = { id: "s1", snapshotEvents: () => [startEvent(Date.now() - 2000), endEvent(Date.now() - 1000)] };
  assert.equal(closed.tracker.compactingOfSession(closedSession, "s1"), false);
});

test("宿主接线：订阅会话事件并在明细响应里下发 compacting", () => {
  assert.match(hostSource, /ctx\.on\("session\/event", \(session, event\) => noteCompactionEvent\(session, event\), \{ global: true \}\)/, "以 global 订阅 session/event，才能收到各会话作用域的结束事件");
  assert.match(hostSource, /ctx\.effect\(\(\) => \{\s*\n\s*const off = ctx\.on\("session\/event"/, "订阅走 ctx.effect 以便卸载解绑");
  assert.ok(hostSource.includes("compacting: compactingOfSession(session, sessionId)"), "活会话的两处返回都带 compacting");
  assert.ok(hostSource.includes("return { ...cold, compacting: false };"), "冷读路径一律视为未压缩");
});

test("宿主会话事件监听使用 global，并能在轮询前收到其它作用域会话的结束事件", () => {
  const context = loadHostTracker([]);
  const listener = context.sessionListeners.find((item) => item.name === "session/event");
  assert.ok(listener, "已订阅 session/event");
  assert.equal(listener.options?.global, true, "必须穿透会话作用域订阅全局事件");
  const session = { id: "scoped-session", snapshotEvents: () => [startEvent(Date.now())] };
  // 首次查询通过日志兜底看见 start（模拟宿主刚恢复，内存中尚无记录）。
  assert.equal(context.tracker.compactingOfSession(session, "scoped-session"), true);
  listener.fn(session, endEvent(Date.now(), "c1"));
  assert.equal(context.tracker.compactingOfSession(session, "scoped-session"), false, "全局监听到达结束事件后立即清除，不能等 10 分钟兜底");
});

test("客户端接线：远端压缩态与本地点击态合并后置灰两半并改文案", () => {
  assert.match(clientSource, /const \[remoteCompactingMap, setRemoteCompactingMap\] = react\.useState\(\{\}\);/, "按会话记录远端压缩态");
  assert.match(clientSource, /const compactingNow = body\?\.compacting === true;\s*\n\s*setRemoteCompactingMap\(/, "轮询结果写入远端压缩态");
  assert.match(clientSource, /const compacting = localCompacting \|\| remoteCompacting;/, "本地与远端取并集");
  assert.match(clientSource, /const disabled = compacting \|\| props\.running \|\| handoffBusy;/, "两半共用禁用态");
  assert.match(clientSource, /compacting \? t\("contextCompressing"\) : t\("contextCompress"\)/, "压缩中改文案");
  // 拆分按钮两半都直接用 disabled，不需要额外的远端分支。
  assert.equal((clientSource.match(/disabled,\n\s*onClick: onCompact,/gu) ?? []).length, 1, "压缩主按钮使用统一 disabled");
});

test("客户端接线：压缩态只来自明细轮询，不额外发请求", () => {
  const sliced = clientSource.slice(clientSource.indexOf("function ContextModule(props) {"), clientSource.indexOf("const [handoffMenu, setHandoffMenu]"));
  assert.match(sliced, /call\("context\/breakdown", \{ sessionId \}\)/, "复用明细轮询");
  assert.equal(/call\("compaction/.test(sliced), false, "没有新增压缩状态请求");
  // 纯函数 noteSpaceAfterInsert 之类的无关抽取不应命中（防御性断言，确保切片范围正确）。
  assert.match(extractFunction("ContextModule"), /setRemoteCompactingMap/);
});
