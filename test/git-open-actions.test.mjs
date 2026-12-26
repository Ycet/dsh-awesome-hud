// dsh-awesome-hud — Git「变更文件」右键菜单新增产物同款两项（v0.22.0）
//  1) 只有文件行有「在浮窗中打开」与「在默认应用中打开」，文件夹行不提供；
//  2) 浮窗走宿主 git/file-preview 拿地址，再 sidebarRight.openResource(address, { destination: "float" })；
//  3) 默认应用在工作区内走插件宿主 workspace/open-file（应用未启动也能拉起），工作区外退回官方接口；
//  4) 菜单标签与应用图标跟随官方 workspacePathApplications 的 default 项。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { clientSource as source } from "./helpers/client-harness.mjs";

/** 取出菜单项构造段（从 isDirMenu 到 fileMenu 之前），在沙箱里按不同 menu 求值。 */
function loadMenuItems() {
  const start = source.indexOf("const isDirMenu = menu.kind === \"dir\";");
  const end = source.indexOf("fileMenu = react.createElement", start);
  assert.ok(start > 0 && end > start, "定位不到菜单项构造段");
  const block = source.slice(start, end);
  return (menu, stubs = {}) => {
    const calls = [];
    const sandbox = {
      react: {
        createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
        Fragment: "fragment",
      },
      Icon: (props) => ({ type: "Icon", props }),
      MenuIcon: (props) => ({ type: "MenuIcon", props }),
      t: (key) => key,
      interpolate: (value, params) => `${value}(${Object.values(params ?? {}).join(",")})`,
      menu,
      setMenu: (value) => calls.push({ setMenu: value }),
      doStage: () => {}, doUnstage: () => {}, doStagePaths: () => {}, doUnstagePaths: () => {},
      openRevertFileConfirm: () => {}, openRevertPathsConfirm: () => {}, doIgnore: () => {},
      props: { sendSessionId: "s1", sessionId: "s1", git: { prefix: "", root: "/repo" } },
      gitWorkspacePath: () => "dsh-awesome-hud/lib/client.js",
      gitAbsolutePath: () => "/repo/dsh-awesome-hud/lib/client.js",
      addGitTargetToChat: () => {},
      // v0.22.3：定位文案与工作区菜单共用，测试沙箱给出同一实现。
      revealFolderLabel: (t, fileManager) => fileManager === "finder" ? t("workspaceMenuRevealFinder")
        : fileManager === "explorer" ? t("workspaceMenuRevealExplorer")
          : t("workspaceMenuRevealFolder"),
      revealGitFile: () => {},
      copyWithToast: async () => true,
      splitRelativePath: (path) => { const parts = String(path).split("/"); return { name: parts[parts.length - 1] }; },
      gitCanOpenFloat: stubs.gitCanOpenFloat ?? true,
      openGitFileInFloat: (...args) => calls.push({ fn: "openGitFileInFloat", args: [args[0].path] }),
      openGitFileWithApplication: (...args) => calls.push({ fn: "openGitFileWithApplication", args: [args[0].path, args[1]] }),
      ...stubs,
    };
    const context = vm.createContext(sandbox);
    vm.runInContext(`{ ${block} this.items = items; }`, context);
    return { raw: context.items, calls };
  };
}

const click = (item) => item.props.onClick({ stopPropagation() {} });
const findItem = (raw, key) => raw.find((item) => item.type !== "div" && item.props?.key === key);

test("文件菜单提供浮窗与默认应用，文件夹菜单不提供（v0.22.0）", () => {
  const build = loadMenuItems();
  const file = build({ kind: "file", file: { path: "dsh-awesome-hud/lib/client.js" }, group: "changes" });
  assert.ok(findItem(file.raw, "float"), "文件菜单应有「在浮窗中打开」");
  assert.ok(findItem(file.raw, "open-app"), "文件菜单应有「在默认应用中打开」");

  const dir = build({ kind: "dir", path: "docs", files: [{ path: "docs/a.md" }], group: "changes" });
  assert.equal(findItem(dir.raw, "float"), undefined, "文件夹菜单不提供浮窗项");
  assert.equal(findItem(dir.raw, "open-app"), undefined, "文件夹菜单不提供默认应用项");
});

test("新主目录无对应会话时，仅限制依赖会话的文件操作", () => {
  const build = loadMenuItems();
  const { raw } = build({ kind: "file", file: { path: "a.md" }, group: "changes" },
    { props: { sessionId: "", workspaceId: "project", sendSessionId: null } });
  for (const key of ["add-to-outputs", "float"]) {
    assert.equal(findItem(raw, key).props.disabled, true);
    assert.equal(findItem(raw, key).props.title, "gitNeedsFolderSession");
  }
  for (const key of ["open-app", "reveal", "stage"]) {
    assert.equal(findItem(raw, key).props.disabled, false);
  }
});

test("浮窗项：点击转交 sidebarRight（地址由宿主 git/file-preview 提供）", () => {
  const build = loadMenuItems();
  const file = { path: "dsh-awesome-hud/lib/client.js" };
  const { raw, calls } = build({ kind: "file", file, group: "changes" });
  click(findItem(raw, "float"));
  assert.deepEqual(calls.filter((call) => call.fn === "openGitFileInFloat"), [{ fn: "openGitFileInFloat", args: [file.path] }]);

  // 能力探测：旧版 DSH 没有 openResource 时不出现该项（避免点不动的死项）。
  const legacy = build({ kind: "file", file, group: "changes" }, { gitCanOpenFloat: false });
  assert.equal(findItem(legacy.raw, "float"), undefined, "缺 openResource 时隐藏浮窗项");
});

test("默认应用项：无关联答案时用通用文案，有答案时用应用名与应用图标", () => {
  const build = loadMenuItems();
  const plain = build({ kind: "file", file: { path: "a.md" }, group: "changes" });
  const plainItem = findItem(plain.raw, "open-app");
  assert.equal(plainItem.children[1].children[0], "outputsOpenDefaultApp");
  assert.equal(plainItem.children[0].props.official, "IconRightUpOutlineRegular");

  const themed = build({
    kind: "file",
    file: { path: "a.md" },
    group: "changes",
    application: { id: "/Applications/Visual Studio Code.app", name: "Visual Studio Code", icon: "data:image/png;base64,x" },
  });
  const appItem = findItem(themed.raw, "open-app");
  assert.equal(appItem.children[1].children[0], "outputsOpenWithApp(Visual Studio Code)");
  assert.equal(appItem.children[0].props.src, "data:image/png;base64,x");
});

test("默认应用项：点击把应用 id 传给宿主启动链；已删除文件置灰", () => {
  const build = loadMenuItems();
  const file = { path: "dsh-awesome-hud/lib/client.js" };
  const application = { id: "/Applications/Visual Studio Code.app", name: "Visual Studio Code" };
  const { raw, calls } = build({ kind: "file", file, group: "changes", application });
  click(findItem(raw, "open-app"));
  assert.deepEqual(calls.filter((call) => call.fn === "openGitFileWithApplication"), [
    { fn: "openGitFileWithApplication", args: [file.path, application.id] },
  ]);
  const windows = build({ kind: "file", file, group: "changes", application }, { props: { fileManager: "explorer" } });
  click(findItem(windows.raw, "open-app"));
  assert.deepEqual(windows.calls.filter((call) => call.fn === "openGitFileWithApplication"), [
    { fn: "openGitFileWithApplication", args: [file.path, undefined] },
  ]);

  const deleted = build({ kind: "file", file: { path: "a.md", status: "D" }, group: "changes" });
  const deletedItem = findItem(deleted.raw, "open-app");
  assert.equal(deletedItem.props.disabled, true, "已删除的文件不能再用默认应用打开");
  assert.equal(deletedItem.props.title, "gitChatDeleted");
});

test("源码：浮窗走 git/file-preview + destination float；默认应用优先宿主路由", () => {
  const floatStart = source.indexOf("const openGitFileInFloat = async (file) => {");
  const appStart = source.indexOf("const openGitFileWithApplication = (file, applicationId) => {");
  const menuStart = source.indexOf("const openFileMenu = (event, file, group) => {");
  assert.ok(floatStart > 0 && appStart > floatStart && menuStart > appStart, "三个函数顺序固定");
  const floatBody = source.slice(floatStart, appStart);
  assert.match(floatBody, /call\("git\/file-preview", \{ \.\.\.gitTarget, path: file\.path \}\)/);
  assert.match(floatBody, /sidebar\.openResource\(address, \{ destination: "float" \}\)/);
  assert.match(floatBody, /outputsOpenFloatFailed/);

  const appBody = source.slice(appStart, menuStart);
  assert.match(appBody, /requestOpenWithApplication\(\{/);
  assert.match(appBody, /timeoutMs: GIT_OPEN_TIMEOUT_MS/);
  // v0.24.4：官方接口走兼容层（0.3.0 起是 remote.desktopFiles，旧 remote.session 兜底）。
  assert.match(appBody, /officialRequestPathAction\(ctx, absolute, \{ application \}\)/);
  assert.match(source, /officialApplicationsOf\(ctx, absolute\)/);
  assert.match(source, /const application = applications\.find\(\(item\) => item\?\.default === true\) \?\? null;/);
  assert.match(source, /const GIT_OPEN_TIMEOUT_MS = 25000;/);

  // 打开菜单时异步补默认应用名，答案回来只更新同一条菜单。
  const menuBody = source.slice(menuStart, source.indexOf("const addGitTargetToChat", menuStart));
  assert.match(menuBody, /setMenu\(\{ kind: "file", file, group, application: null, \.\.\.gitMenuPlacement\(event, items, 2\) \}\);/);
  assert.match(menuBody, /void gitApplicationOf\(file\)\.then\(/);
});
