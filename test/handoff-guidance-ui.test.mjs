// dsh-awesome-hud — v0.29.0：上下文交接引导提示词弹窗交互。
import assert from "node:assert/strict";
import test from "node:test";
import { hudClient, moduleOf, nodes, settled } from "./helpers/client-harness.mjs";

const textOf = (node) => (typeof node === "string" ? node : (node?.children ?? []).flat(Infinity).map(textOf).join(""));
const settleAll = async (count = 8) => { for (let index = 0; index < count; index += 1) await settled(); };
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(predicate, timeoutMs = 4000) {
  const started = Date.now();
  for (;;) {
    const value = await predicate();
    if (value) return value;
    if (Date.now() - started > timeoutMs) throw new Error("waitFor timeout");
    await delay(10);
  }
}
const findDialog = (render) => nodes(render()).find((node) => node?.props?.["data-hud-dialog"] === "handoff");
const findOverlay = (render) => nodes(render()).find((node) => node?.props?.role === "dialog" && node?.props?.["aria-label"] === "交接");
const handoffCalls = (client) => client.calls.filter((call) => call.url.endsWith("/handoff"));

function makeClient(respond, language = "zh") {
  return hudClient({
    current: "sess",
    state: { current: "sess", byId: { sess: { cwd: "/workspace", updatedAt: 2, displayTitle: "Test" } } },
    workspaces: [{ workspaceId: "w1", path: "/workspace", title: "Test", updatedAt: 2, sessionIds: ["sess"] }],
    language,
    globals: { innerWidth: 1280, innerHeight: 800 },
    respond,
  });
}
function mountContext(client) {
  return client.mount(moduleOf(client.panel(), "ContextModule"));
}
function openDialog(render) {
  const toggle = nodes(render()).find((node) => node?.props?.className === "hud-split-toggle");
  assert.ok(toggle, "上下文模块提供交接菜单按钮");
  toggle.props.onClick({});
  const menu = moduleOf(render(), "HudMenu");
  assert.ok(menu, "交接菜单已打开");
  const item = menu.props.items.find((entry) => entry.key === "handoff");
  assert.ok(item, "菜单包含交接项");
  item.run();
  return findDialog(render);
}
function typeGuidance(render, value) {
  const dialog = findDialog(render);
  assert.ok(dialog, "交接弹窗已打开");
  const textarea = nodes(dialog).find((node) => node?.type === "textarea");
  assert.ok(textarea, "弹窗包含输入框");
  textarea.props.onChange({ target: { value } });
  return findDialog(render);
}
const sendButton = (render) => {
  const dialog = findDialog(render);
  assert.ok(dialog, "交接弹窗已打开");
  return nodes(dialog).find((node) => node?.type === "button" && node?.props?.className === "hud-settings-btn" && node?.props?.["data-kind"] === "confirm");
};

test("点击交接只打开弹窗：占位文字、取消与 Esc 不调用宿主", async () => {
  const client = makeClient(async () => ({ ok: true, subagentId: "child-1", handoffSubagentIds: ["child-1"] }));
  const render = mountContext(client);
  const dialog = openDialog(render);
  assert.ok(dialog, "点击交接先打开弹窗");
  const overlay = findOverlay(render);
  assert.ok(overlay, "弹窗具备 dialog 语义");
  assert.ok(dialog.props.className.includes("hud-handoff-modal"));
  const dialogText = textOf(dialog);
  assert.match(dialogText, /交接/);
  assert.match(dialogText, /引导提示词（可选）/);
  assert.match(dialogText, /留空时只发送已配置的交接提示词/);
  assert.match(dialogText, /取消/);
  assert.match(dialogText, /发送/);
  const textarea = nodes(dialog).find((node) => node?.type === "textarea");
  assert.equal(textarea.props.value, "");
  assert.equal(textarea.props.placeholder, "例如：希望下个会话重点推进的方向、待确认的问题或需要特别注意的限制");
  assert.equal(textarea.props.maxLength, 20000);
  assert.equal(textarea.props["data-autofocus"], "true");
  assert.equal(handoffCalls(client).length, 0, "打开弹窗不调用 handoff");
  // 取消：关闭且清空输入
  typeGuidance(render, "临时引导");
  const cancel = nodes(findDialog(render)).find((node) => node?.type === "button" && node?.props?.["data-kind"] === "cancel");
  assert.ok(cancel, "弹窗提供取消按钮");
  cancel.props.onClick({ stopPropagation() {} });
  assert.equal(findDialog(render), undefined, "取消后弹窗关闭");
  assert.equal(handoffCalls(client).length, 0, "取消不启动子代理");
  // Esc：同样关闭且不启动
  openDialog(render);
  assert.equal(textOf(findDialog(render)).length > 0, true);
  const overlayAgain = findOverlay(render);
  assert.ok(overlayAgain);
  overlayAgain.props.onKeyDown({ key: "Escape", stopPropagation() {} });
  assert.equal(findDialog(render), undefined, "Esc 关闭弹窗");
  assert.equal(handoffCalls(client).length, 0, "Esc 不启动子代理");
});

test("引导提示词留空或只有空白时，发送只带基础提示词并关闭弹窗", async () => {
  for (const guidance of [null, "   \r\n\t "]) {
    const client = makeClient(async () => ({ ok: true, subagentId: "child-1", handoffSubagentIds: ["child-1"] }));
    const render = mountContext(client);
    openDialog(render);
    if (guidance !== null) typeGuidance(render, guidance);
    const send = sendButton(render);
    assert.ok(send, "弹窗提供发送按钮");
    assert.equal(send.props.disabled, false);
    send.props.onClick({ stopPropagation() {} });
    const call = await waitFor(() => handoffCalls(client)[0]);
    assert.equal(call.payload.sessionId, "sess");
    assert.equal(call.payload.label, "交接文档");
    assert.equal(call.payload.language, "zh");
    assert.equal("guidance" in call.payload, false, `输入 ${String(guidance)} 不应提交 guidance`);
    await waitFor(() => findDialog(render) === undefined);
    assert.equal(handoffCalls(client).length, 1);
  }
});

test("发送带引导提示词时去除首尾空白，成功后关闭并清空输入", async () => {
  const client = makeClient(async (request) => {
    if (request.url.endsWith("/handoff")) return { ok: true, subagentId: "child-1", handoffSubagentIds: ["child-1"] };
    return { ok: true };
  });
  const render = mountContext(client);
  openDialog(render);
  typeGuidance(render, "  优先完成冲突弹窗测试\r\n保留 README 更新  ");
  sendButton(render).props.onClick({ stopPropagation() {} });
  const call = await waitFor(() => handoffCalls(client)[0]);
  assert.equal(call.payload.guidance, "优先完成冲突弹窗测试\r\n保留 README 更新");
  assert.equal(call.payload.language, "zh");
  await waitFor(() => findDialog(render) === undefined);
  openDialog(render);
  const textarea = nodes(findDialog(render)).find((node) => node?.type === "textarea");
  assert.equal(textarea.props.value, "", "成功后再次打开为全新空输入");
});

test("发送失败时保留弹窗与已填引导，可再次发送", async () => {
  const client = makeClient(async (request) => {
    if (request.url.endsWith("/handoff")) return { ok: false, code: "missing", error: "该会话没有运行中的 agent" };
    return { ok: true };
  });
  const render = mountContext(client);
  openDialog(render);
  typeGuidance(render, "失败后保留这段引导");
  sendButton(render).props.onClick({ stopPropagation() {} });
  await waitFor(() => handoffCalls(client).length === 1);
  await settleAll(10);
  const dialog = findDialog(render);
  assert.ok(dialog, "失败后弹窗保持打开");
  const textarea = nodes(dialog).find((node) => node?.type === "textarea");
  assert.equal(textarea.props.value, "失败后保留这段引导", "失败后保留用户输入");
  assert.equal(textarea.props.disabled, false, "失败后解除忙碌态");
  assert.equal(sendButton(render).props.disabled, false, "失败后可以重试");
});

test("发送中禁用输入与按钮，重复点击不会重复启动，Esc 也不关闭", async () => {
  let resolveHandoff;
  const pending = new Promise((resolve) => { resolveHandoff = resolve; });
  const client = makeClient(async (request) => {
    if (request.url.endsWith("/handoff")) return pending;
    return { ok: true };
  });
  const render = mountContext(client);
  openDialog(render);
  typeGuidance(render, "忙碌测试");
  const send = sendButton(render);
  send.props.onClick({ stopPropagation() {} });
  await waitFor(() => handoffCalls(client).length === 1);
  const dialog = findDialog(render);
  assert.ok(dialog, "请求进行中弹窗仍打开");
  const textarea = nodes(dialog).find((node) => node?.type === "textarea");
  assert.equal(textarea.props.disabled, true, "发送中输入框禁用");
  assert.equal(sendButton(render).props.disabled, true, "发送中按钮禁用");
  const cancel = nodes(dialog).find((node) => node?.type === "button" && node?.props?.["data-kind"] === "cancel");
  assert.equal(cancel.props.disabled, true, "发送中取消禁用");
  // 即使直接触发事件，忙碌态也阻止重复调用。
  sendButton(render).props.onClick({ stopPropagation() {} });
  await settleAll(4);
  assert.equal(handoffCalls(client).length, 1, "忙碌时防重复发送");
  const overlay = findOverlay(render);
  assert.ok(overlay);
  overlay.props.onKeyDown({ key: "Escape", stopPropagation() {} });
  assert.ok(findDialog(render), "发送中 Esc 不关闭弹窗");
  resolveHandoff({ ok: true, subagentId: "child-1", handoffSubagentIds: ["child-1"] });
  await waitFor(() => findDialog(render) === undefined);
  assert.equal(handoffCalls(client).length, 1);
});

test("交接弹窗中英文占位文案与输入框样式齐全", () => {
  const css = hudClient().styles.join("\n");
  assert.match(css, /\.hud-handoff-input::placeholder\{color:var\(--dsw-alias-label-tertiary\)/);
  assert.match(css, /\.hud-handoff-modal\{width:min\(460px,calc\(100vw - 40px\)\)\}/);
  const { zh, en } = hudClient().dictionaries[0];
  for (const key of ["handoffGuidanceLabel", "handoffGuidancePlaceholder", "handoffGuidanceHint", "handoffSend", "handoffSending"]) {
    assert.equal(typeof zh[key], "string", `zh.${key}`);
    assert.equal(typeof en[key], "string", `en.${key}`);
    assert.ok(zh[key].length > 0 && en[key].length > 0, `${key} 不能为空`);
  }
  assert.match(en.handoffGuidancePlaceholder, /For example/);
});
