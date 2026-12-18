import assert from "node:assert/strict";
import test from "node:test";
import { Readable } from "node:stream";
import {
  SUBAGENT_STATUS,
  subagentSettlementReasons,
  subagentStatusOf,
  subagentTurnEndReason,
  apply,
} from "../lib/index.js";

/** 复用真实 host 路由发一次 JSON 请求（与其它路由测试同构）。 */
function createHarness(services) {
  const routes = [];
  const ctx = {
    get: (name) => services[name],
    effect: (fn) => fn(),
    webServer: { register: (route) => { routes.push(route); return () => {}; } },
  };
  apply(ctx, { modules: { get: () => ({}) }, usage: { get: () => ({}) } });
  const api = routes.find((route) => route.path === "/awesome-hud/api").handler;
  return async function call(endpoint, body = {}) {
    const req = Readable.from([Buffer.from(JSON.stringify(body))]);
    Object.assign(req, { method: "POST", url: "/awesome-hud/api/" + endpoint, headers: { host: "127.0.0.1:1234" } });
    let status;
    let result;
    await api(req, { writeHead: (code) => { status = code; }, end: (data) => { result = JSON.parse(data); } });
    return { status, ...result };
  };
}

test("子代理状态常量覆盖三种标签", () => {
  assert.deepEqual(SUBAGENT_STATUS, ["running", "failed", "done"]);
});

test("subagentSettlementReasons：读取 durable 结算原因，忽略坏数据", () => {
  const reasons = subagentSettlementReasons([
    { type: "subagent/catalog", data: { childId: "ignored" } },
    { type: "user/message", data: { source: { kind: "subagent-settled", senderSessionId: "child-a", stopReason: "error" } } },
    { type: "user/message", data: { source: { kind: "subagent-settled", senderSessionId: "child-b", stopReason: "completed" } } },
    { type: "user/message", data: { source: { kind: "subagent-settled", senderSessionId: "", stopReason: "error" } } },
    { type: "user/message", data: { source: { kind: "subagent-settled", senderSessionId: "child-c" } } },
    { type: "user/message", data: { source: { kind: "subagent-settled", senderSessionId: "child-d", stopReason: "aborted" } } },
  ]);
  assert.equal(reasons.size, 3);
  assert.equal(reasons.get("child-a"), "error");
  assert.equal(reasons.get("child-b"), "completed");
  assert.equal(reasons.get("child-d"), "aborted");
});

test("subagentSettlementReasons：收件箱插入形态的结算通知也能读取", () => {
  const reasons = subagentSettlementReasons([
    {
      type: "agent/inbox/spliced",
      data: {
        inserted: [
          { role: "user", content: [], source: { kind: "user" } },
          { role: "user", content: [], source: { kind: "subagent-settled", senderSessionId: "inbox-fail", stopReason: "error" } },
        ],
      },
    },
  ]);
  assert.equal(reasons.get("inbox-fail"), "error");
});

test("subagentTurnEndReason：取最后一个 turn/end 的原因", () => {
  assert.equal(subagentTurnEndReason([
    { type: "turn/end", data: { reason: { kind: "error" } } },
    { type: "turn/end", data: { reason: { kind: "completed" } } },
  ]), "completed");
  assert.equal(subagentTurnEndReason([{ type: "turn/end", data: { reason: { kind: "error" } } }]), "error");
  assert.equal(subagentTurnEndReason([{ type: "write", data: {} }]), undefined);
  assert.equal(subagentTurnEndReason(null), undefined);
});

test("subagentStatusOf：仅 error 结束判定为失败", () => {
  assert.equal(subagentStatusOf("running", undefined), "running");
  assert.equal(subagentStatusOf("inactive", "error"), "failed");
  assert.equal(subagentStatusOf("inactive", "aborted"), "done");
  assert.equal(subagentStatusOf("inactive", "max-tokens"), "done");
  assert.equal(subagentStatusOf("inactive", "completed"), "done");
  assert.equal(subagentStatusOf("inactive", undefined), "done");
});

test("subagents 路由：运行中/结算失败/日志失败/日志正常分别返回 status", async () => {
  const parentEvents = [
    { type: "user/message", data: { source: { kind: "subagent-settled", senderSessionId: "settled-fail", stopReason: "error" } } },
    { type: "user/message", data: { source: { kind: "subagent-settled", senderSessionId: "settled-done", stopReason: "completed" } } },
  ];
  const childEvents = (kind) => [{ type: "turn/end", data: { reason: { kind } } }];
  const liveSession = (cwd, events) => ({
    header: { cwd },
    inheritedEventCount: 0,
    snapshotEvents: () => events,
  });
  const coldObservation = (events) => ({
    header: { cwd: "/workspace" },
    inheritedEventCount: 0,
    events,
    [Symbol.dispose]: () => {},
  });
  const services = {
    sessions: {
      get: (id) => {
        if (id === "status-fixture") return liveSession("/workspace", parentEvents);
        if (id === "live-child-fail") return liveSession("/workspace", childEvents("error"));
        return undefined;
      },
    },
    sessionQuery: {
      observeSession: async (id) => {
        if (id === "cold-child-done") return coldObservation(childEvents("completed"));
        return null;
      },
    },
    subagents: {
      listDescendants: async () => [
        { kind: "child", id: "running-child", mode: "background", activity: "running", depth: 1, parentId: "status-fixture", label: "运行中" },
        { kind: "child", id: "settled-fail", mode: "background", activity: "inactive", depth: 1, parentId: "status-fixture", label: "结算失败" },
        { kind: "child", id: "settled-done", mode: "background", activity: "inactive", depth: 1, parentId: "status-fixture", label: "结算完成" },
        { kind: "child", id: "live-child-fail", mode: "foreground", activity: "inactive", depth: 1, parentId: "status-fixture", label: "日志失败" },
        { kind: "child", id: "cold-child-done", mode: "foreground", activity: "inactive", depth: 1, parentId: "status-fixture", label: "日志完成" },
        { kind: "diagnostic", id: "ignored", activity: "inactive", depth: 1, parentId: "status-fixture" },
      ],
    },
  };
  const call = createHarness(services);
  const body = await call("subagents", { sessionId: "status-fixture" });
  assert.equal(body.status, 200);
  const statuses = Object.fromEntries(body.entries.map((entry) => [entry.id, entry.status]));
  assert.deepEqual(statuses, {
    "running-child": "running",
    "settled-fail": "failed",
    "settled-done": "done",
    "live-child-fail": "failed",
    "cold-child-done": "done",
  });
  assert.equal(body.entries.length, 5);
});

test("subagents 路由：列表省略创建时间时，从各级父会话目录读取", async () => {
  const catalog = (childId, childCreatedAt) => ({ type: "subagent/catalog", data: { childId, childCreatedAt } });
  const entries = [
    { kind: "child", id: "parent", parentId: "root", depth: 1, activity: "running" },
    { kind: "child", id: "grandchild", parentId: "parent", depth: 2, activity: "running" },
    { kind: "child", id: "sibling", parentId: "root", depth: 1, activity: "running", createdAt: 200 },
  ];
  const logs = new Map([["root", [catalog("parent", 100)]], ["parent", [catalog("grandchild", 300)]]]);
  const call = createHarness({
    subagents: { listDescendants: async () => entries },
    sessions: { get: (id) => logs.has(id) ? { snapshotEvents: () => logs.get(id) } : undefined },
  });
  const body = await call("subagents", { sessionId: "root" });
  assert.equal(body.status, 200);
  assert.deepEqual(body.entries.map(({ id, createdAt }) => [id, createdAt]), [["parent", 100], ["grandchild", 300], ["sibling", 200]]);
});

test("subagents 路由：历史会话没有 live 对象时，用 sessionQuery 冷读父日志里的结算原因", async () => {
  const parentEvents = [
    { type: "user/message", data: { source: { kind: "subagent-settled", senderSessionId: "hist-fail", stopReason: "error" } } },
  ];
  const services = {
    sessions: { get: () => undefined },
    sessionQuery: {
      observeSession: async (id) => {
        if (id === "history-root") {
          return {
            header: { cwd: "/workspace" },
            inheritedEventCount: 0,
            events: parentEvents,
            [Symbol.dispose]: () => {},
          };
        }
        return null;
      },
    },
    subagents: {
      listDescendants: async () => [
        { kind: "child", id: "hist-fail", mode: "background", activity: "inactive", depth: 1, parentId: "history-root", label: null },
      ],
    },
  };
  const call = createHarness(services);
  const body = await call("subagents", { sessionId: "history-root" });
  assert.equal(body.status, 200);
  assert.equal(body.entries[0].status, "failed");
});
