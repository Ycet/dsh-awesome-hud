// dsh-awesome-hud — Git graph 加载速度与吸顶标题修复回归。
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hudClient, moduleOf, nodes, settled } from "./helpers/client-harness.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test("宿主 git/graph 并行读取分支、首屏日志与工作树信息", async () => {
  const host = await readFile(join(root, "lib/index.js"), "utf8");
  const start = host.indexOf('async "git/graph"(payload)');
  const body = host.slice(start, start + 4200);
  assert.match(body, /const \[branchRaw, firstLog, worktreeRaw, locationRaw\] = await Promise\.all\(\[/, "分支、首屏日志与工作树信息并行读取");
  assert.ok(body.indexOf('["symbolic-ref", "--short", "-q", "HEAD"]') < body.indexOf("if (firstLog.exitCode !== 0)"), "分支读取与首屏日志同一批发出");
  assert.match(body, /if \(firstLog\.exitCode !== 0\) \{[\s\S]{0,220}rev-parse", "-q", "--verify", "HEAD"/, "首屏失败时才探测 HEAD，区分空仓库与真实错误");
  assert.match(body, /parseGitWorktrees\(worktreeRaw\.stdout\)/, "复用已并行读取的工作树清单");
});

test("Git graph 预取首屏、复开保留上次列表并后台刷新", async () => {
  const current = "fixture";
  const git = { isRepo: true, branch: "main", files: [] };
  const pending = [];
  let graphCalls = 0;
  const client = hudClient({
    current,
    state: { current, byId: { [current]: { cwd: "/repo" } } },
    language: "zh",
    respond: ({ url }) => {
      if (url.endsWith("/git/graph")) {
        graphCalls += 1;
        return new Promise((resolve) => pending.push(resolve));
      }
      return { ok: true, ...git };
    },
  });
  const element = moduleOf(client.panel(), "GitModule");
  const render = client.mount({ ...element, props: { ...element.props, fold: false, git } });
  const commit = (subject) => ({ hash: subject.padEnd(40, "0").slice(0, 40), parents: [], refs: [], subject, date: "刚刚", message: subject, files: [] });
  const findGraphButton = () => nodes(render()).find((node) => node?.type === "button" && node.props.title === "git graph");
  const hasLoading = () => nodes(render()).some((node) => node?.props?.className === "hud-graph-loading");

  // 悬停先预取；点击复用同一请求，不重复发送（同一渲染中的按钮闭包共享 ref）。
  const firstButton = findGraphButton();
  firstButton.props.onMouseEnter();
  assert.equal(graphCalls, 1, "悬停 git graph 按钮开始预取首屏");
  firstButton.props.onClick();
  render();
  assert.equal(graphCalls, 1, "点击复用预取中的请求");
  assert.equal(hasLoading(), true, "首次打开且无缓存时显示加载态");
  pending.shift()({ ok: true, commits: [commit("首次打开")], currentBranch: "main", hasMore: false });
  await settled();
  await settled();
  render();
  assert.equal(hasLoading(), false);
  const graphSubject = () => moduleOf(render(), "GitGraphView")?.props?.commits?.[0]?.subject;
  assert.equal(graphSubject(), "首次打开", "首次加载完成后显示提交列表");

  // 关闭后复开：先展示上次列表，不闪加载态；新响应到达后再替换。
  const close = nodes(render()).find((node) => node?.type === "button" && node.props?.className === "hud-modal-close");
  close.props.onClick();
  render();
  findGraphButton().props.onClick();
  render();
  assert.equal(hasLoading(), false, "复开时保留上次列表，不再显示加载态");
  assert.equal(graphSubject(), "首次打开", "复开立即展示上次提交列表");
  assert.equal(graphCalls, 2, "复开仍请求最新数据");
  pending.shift()({ ok: true, commits: [commit("后台刷新")], currentBranch: "main", hasMore: false });
  await settled();
  await settled();
  render();
  assert.equal(graphSubject(), "后台刷新", "后台响应返回后替换为最新列表");
});

test("HUD 吸顶模块标题始终铺设不透明底色并高于滚动内容", async () => {
  const styles = await readFile(join(root, "src/client/styles.js"), "utf8");
  assert.match(styles, /\.hud-panel-body>\.hud-section>\.hud-module-head,\.hud-panel-pin>\.hud-section>\.hud-module-head\{position:sticky;top:0;z-index:3;background:var\(--hud-surface-bg\)\}/, "吸顶标题不再依赖 data-stuck 才显示底色");
  assert.doesNotMatch(styles, /\.hud-module-head\[data-stuck=true\],\.hud-panel-pin>\.hud-section>\.hud-module-head\[data-stuck=true\]\{background:/, "移除只在吸附态才铺底色的旧规则");
  assert.match(styles, /\.hud-panel\[data-style=sidebar\] \.hud-panel-body>\.hud-section>\.hud-module-head::before,\.hud-panel\[data-style=sidebar\] \.hud-panel-pin>\.hud-section>\.hud-module-head::before\{content:'';position:absolute;left:0;right:0;top:0;height:1px;pointer-events:none\}/, "边栏样式分隔线始终画在吸顶标题伪元素上，不被不透明底色盖住");
});
