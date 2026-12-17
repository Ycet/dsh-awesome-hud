// dsh-awesome-hud — v0.22.2：Git 写操作后「界面不刷新」与「切会话后 Git 模块无法折叠」的客户端回归。
//  1) 父组件传给 GitModule 的回调必须跟随会话/工作区切换更新（显式依赖 setter，而非首帧闭包）
//  2) 切到新 gitKey 时首拍指纹要清零，否则相同内容（如两个空仓库的 main）会被去重跳过
//  3) 会话级 git 轮询用 singleFlight，慢 git 时 5s 定时器不会叠加请求
//  4) 端到端：会话切换后 GitModule 的 onGit 仍然写当前会话的快照，界面能立即读到
import assert from "node:assert/strict";
import test from "node:test";
import { clientSource, hudClient, moduleOf, settled } from "./helpers/client-harness.mjs";

/** 用 ok() 代替 assert.match，失败时不把 760KB 的 bundle 整体打进报错。 */
function expectMatch(pattern, message) {
  assert.ok(pattern.test(clientSource), message);
}

test("回调依赖：gitOnSnapshot / gitFoldChange 显式依赖 setter，避免捕获首帧闭包", () => {
  // 旧实现 deps 为 []：setGit 按 gitKey 闭包、setFoldValue 按 sessionId 闭包，
  // 切会话后写进旧键/旧会话，界面不刷新、折叠无效。
  expectMatch(/const gitOnSnapshot = react\.useCallback\(\(result\) => \{[\s\S]{0,1600}?\}, \[gitScope, setGit, setGitError, t\]\);/, "gitOnSnapshot 必须跟随当前工作区以及快照 setter");
  expectMatch(/const gitFoldChange = react\.useCallback\(\(value\) => setFoldValue\("git", value\), \[setFoldValue\]\);/, "gitFoldChange 必须以 [setFoldValue] 为依赖");
  assert.equal(/const gitOnSnapshot = react\.useCallback\([\s\S]{0,800}?\}, \[\]\);/.test(clientSource), false, "gitOnSnapshot 不得再保留空依赖");
  assert.equal(/const gitFoldChange = react\.useCallback\(\(value\) => setFoldValue\("git", value\), \[\]\);/.test(clientSource), false, "gitFoldChange 不得再保留空依赖");
});

test("轮询：切 gitKey 清零首拍指纹，并复用 singleFlight 丢弃叠加请求", () => {
  // 新 key 首拍内容与上一视图相同时，旧指纹会让去重跳过这一拍，模块停在加载态。
  expectMatch(/gitSnapshotKeyRef\.current = "";\s*\n\s*setGitError\(null\);\s*\n\s*if \(newSessionPage\) \{/, "切换 gitKey 时必须在读取新快照前清空指纹");
  expectMatch(/const refreshGit = singleFlight\(async \(\) => \{[\s\S]*?\n\t\t\t\t\t\}\);\s*\n\s*const refreshSubagents = async \(\) => \{/, "会话级 git 轮询必须包在 singleFlight 里（闭合于 refreshSubagents 之前）");
});

test("端到端：会话切换后 onGit 仍写当前会话快照，面板立即渲染新分支", () => {
  const state = {
    byId: {
      alpha: { id: "alpha", cwd: "/repo-alpha" },
      beta: { id: "beta", cwd: "/repo-beta" },
    },
    current: "alpha",
  };
  const client = hudClient({ state, current: "alpha" });

  // 首屏：拿到 GitModule 的 onGit，写入 alpha 的快照后重渲染可见
  const before = moduleOf(client.panel(), "GitModule");
  assert.equal(typeof before.props.onGit, "function");
  before.props.onGit({ isRepo: true, branch: "alpha-main", files: [] });
  assert.equal(moduleOf(client.panel(), "GitModule").props.git.branch, "alpha-main");

  // 切到 beta 会话（gitKey 变为 beta 的 cwd）：onGit 必须写 beta 的缓存键
  client.setSession("beta");
  const after = moduleOf(client.panel(), "GitModule");
  assert.equal(after.props.git, null, "beta 会话尚未加载过快照");
  after.props.onGit({ isRepo: true, branch: "beta-dev", files: [] });
  assert.equal(moduleOf(client.panel(), "GitModule").props.git.branch, "beta-dev",
    "切会话后 onGit 写旧键会让面板一直停在 null（旧实现的「写后不刷新」）");
});

test("写请求确认后保留现有列表，较早的后台刷新无法覆盖后一次状态", async () => {
  const pending = [];
  const client = hudClient({
    state: { byId: { alpha: { id: "alpha", cwd: "/repo-alpha" } } },
    current: "alpha",
    respond: ({ url }) => url.endsWith("/git")
      ? new Promise((resolve, reject) => pending.push({ resolve, reject }))
      : { ok: true },
  });
  const gitModule = () => moduleOf(client.panel(), "GitModule");
  gitModule().props.onGit({ isRepo: true, branch: "main", files: [] });
  const { onGit } = gitModule().props;
  onGit({ refreshRequired: true });
  onGit({ refreshRequired: true });
  assert.equal(pending.length, 2);
  assert.equal(gitModule().props.git.branch, "main", "刷新完成前保留完整快照");

  pending[1].resolve({ ok: true, isRepo: true, branch: "latest", files: [] });
  await settled();
  assert.equal(gitModule().props.git.branch, "latest");
  pending[0].resolve({ ok: true, isRepo: true, branch: "outdated", files: [] });
  await settled();
  assert.equal(gitModule().props.git.branch, "latest");

  onGit({ refreshRequired: true });
  pending[2].reject(new Error("status timed out"));
  await settled();
  assert.equal(gitModule().props.git.branch, "latest", "列表读失败时保留写入结果及上一份快照");
  assert.match(client.dictionaries[0].zh.gitWriteRefreshFailed, /Git 操作已完成/);
});
