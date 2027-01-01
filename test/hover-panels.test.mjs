// dsh-awesome-hud — v0.25.1：悬停信息卡内容与宿主 Git 编辑时间。
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { mkdtempSync, statSync, utimesSync, writeFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectGitSnapshot } from "../lib/index.js";
import { hudClient, extractFunction, extractConst, clientSource } from "./helpers/client-harness.mjs";

const zh = hudClient().dictionaries[0].zh;
const walk = (node) => {
	if (node === null || node === undefined) return [];
	if (Array.isArray(node)) return node.flatMap(walk);
	if (typeof node !== "object") return [node];
	return [node, ...(node.children ?? []).flatMap(walk)];
};
const textOf = (node) => walk(node).filter((child) => typeof child === "string" || typeof child === "number").join("");
const linesOfCard = (node) => walk(node)
	.filter((child) => /^hud-hovercard-(title|path|time|status)$/u.test(child.props?.className ?? ""))
	.map(textOf);
const fakeAnchor = { isConnected: true, getBoundingClientRect: () => ({ left: 1000, top: 200, right: 1200, bottom: 224 }) };
const translateZh = (key) => zh[key] ?? key;

function gitHoverContext() {
	const context = vm.createContext({
		react: { createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }) },
		interpolate: (template, values) => String(template).replace(/\{(\w+)\}/gu, (_, key) => values[key] ?? ""),
		splitRelativePath: (path) => {
			const slash = path.lastIndexOf("/");
			return slash < 0 ? { name: path, dir: "" } : { name: path.slice(slash + 1), dir: path.slice(0, slash) };
		},
		formatHoverDateTime: (time) => (time === 0 ? "" : "2026-12-15 16:04"),
		folderIcon: () => ({ type: "folder-icon", props: {}, children: [] }),
		t: translateZh,
	});
	vm.runInContext(`${extractFunction("gitChangeHoverInfo")}\n${extractFunction("hudHoverCardPath")}\n${extractFunction("hudHoverCardContent")}`, context);
	return context;
}

test("Git 悬停信息：同一文件同时有两类变更时，每组只显示自己的标签", () => {
	const context = gitHoverContext();
	const root = "/work/repo";
	const target = { path: "dsh/lib/client.js", staged: true, unstaged: true, mtime: 1 };
	const both = context.gitChangeHoverInfo({
		kind: "file", group: "changes", target,
	}, root, translateZh);
	assert.deepEqual(JSON.parse(JSON.stringify(both)), {
		title: "client.js",
		path: "/work/repo/dsh/lib/client.js",
		timeText: "编辑于 2026-12-15 16:04",
		statuses: [{ label: "未暂存", kind: "pending" }],
	});
	assert.deepEqual(linesOfCard(context.hudHoverCardContent(both)), [
		"client.js", "/work/repo/dsh/lib/client.js", "编辑于 2026-12-15 16:04", "未暂存",
	], "文件信息分为四行");
	assert.deepEqual(Array.from(context.hudHoverCardContent(both).children).map((node) => node.props.className), [
		"hud-hovercard-title", "hud-hovercard-path-row", "hud-hovercard-time", "hud-hovercard-status",
	]);
	const staged = context.gitChangeHoverInfo({ kind: "file", group: "staged", target }, root, translateZh);
	assert.deepEqual(JSON.parse(JSON.stringify(staged.statuses)), [{ label: "已暂存", kind: "done" }]);

	const deleted = context.gitChangeHoverInfo({
		kind: "file", group: "changes", target: { path: "gone.txt", staged: false, unstaged: true, mtime: 0 },
	}, root, translateZh);
	assert.equal(deleted.timeText, "编辑时间未知", "删除文件没有 mtime 时仍保留编辑时间行");
	assert.equal(deleted.path, "/work/repo/gone.txt");
	assert.deepEqual(JSON.parse(JSON.stringify(deleted.statuses)), [{ label: "未暂存", kind: "pending" }]);

	const folderStaged = context.gitChangeHoverInfo({ kind: "folder", group: "staged", target: { name: "lib", path: "dsh/lib" } }, root, translateZh);
	assert.deepEqual(JSON.parse(JSON.stringify(folderStaged)), {
		title: "lib",
		path: "/work/repo/dsh/lib",
		statuses: [{ label: "已暂存", kind: "done" }],
	});
	assert.deepEqual(linesOfCard(context.hudHoverCardContent(folderStaged)), ["lib", "/work/repo/dsh/lib", "已暂存"], "文件夹信息分为三行");
	const folderChanges = context.gitChangeHoverInfo({ kind: "folder", group: "changes", target: { name: "lib", path: "dsh/lib" } }, "", translateZh);
	assert.equal(folderChanges.path, "dsh/lib", "仓库根不可用时仍用相对路径占位");
	assert.deepEqual(JSON.parse(JSON.stringify(folderChanges.statuses)), [{ label: "未暂存", kind: "pending" }]);
});

test("宿主 git 快照为现有变更文件带 mtime，删除文件为 0，轻量快照不额外 stat", async () => {
	const dir = mkdtempSync(join(tmpdir(), "hud-git-mtime-"));
	try {
		const existing = join(dir, "existing.txt");
		const added = join(dir, "added.txt");
		writeFileSync(existing, "changed\n");
		writeFileSync(added, "new\n");
		const fixed = new Date(2026, 11, 15, 16, 4, 0);
		utimesSync(existing, fixed, fixed);
		utimesSync(added, fixed, fixed);
		const root = realpathSync(dir);
		const spawn = ({ argv }) => {
			const command = argv.slice(1).join(" ");
			let stdout = "";
			let exitCode = 0;
			if (command === "rev-parse --show-prefix --show-toplevel") stdout = `\n${root}\n`;
			else if (command.includes("status --porcelain=v2 --branch")) {
				const metadata = "N... 100644 100644 100644 abc abc";
				stdout = `# branch.oid abc\0# branch.head main\x001 .M ${metadata} existing.txt\x001 .D ${metadata} deleted.txt\0? added.txt\0`;
			}
			else if (command.startsWith("diff ")) stdout = "";
			else exitCode = 1;
			return {
				done: Promise.resolve({ exitCode }),
				collected: {
					stdout: { readFrom: () => ({ text: stdout }) },
					stderr: { readFrom: () => ({ text: exitCode === 0 ? "" : "unsupported test command" }) },
				},
			};
		};
		const snapshot = await collectGitSnapshot({ spawn }, root, () => 123456);
		const byPath = Object.fromEntries(snapshot.files.map((file) => [file.path, file]));
		assert.ok(snapshot.isRepo);
		assert.equal(byPath["existing.txt"].mtime, Math.trunc(statSync(existing).mtimeMs), "现有文件带真实编辑时间");
		assert.ok(byPath["added.txt"].mtime > 0, "未跟踪新文件也有编辑时间");
		assert.equal(byPath["deleted.txt"].mtime, 0, "已删除文件拿不到 mtime 时返回 0");
		const light = await collectGitSnapshot({ spawn }, root, () => 123456, { light: true });
		assert.equal(light.files.every((file) => file.mtime === 0), true, "写前轻量快照不增加 stat 成本");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("计划清单悬停：0.2 秒后生成三行信息卡（名称 / 创建时间 / 状态）", () => {
	const states = [];
	const refs = [];
	const timers = new Map();
	let cursor = 0;
	let nextTimer = 1;
	const react = {
		Fragment: "fragment",
		useState: (init) => {
			const index = cursor++;
			if (!(index in states)) states[index] = typeof init === "function" ? init() : init;
			return [states[index], (next) => { states[index] = typeof next === "function" ? next(states[index]) : next; }];
		},
		useRef: (init) => {
			const index = cursor++;
			if (!(index in refs)) refs[index] = { current: init };
			return refs[index];
		},
		useEffect: () => undefined,
		createElement: (type, props, ...children) => ({ type: typeof type === "string" ? type : type?.name ?? "Component", props: props ?? {}, children }),
	};
	const context = vm.createContext({
		Set, Number, Math, JSON, Date, String, Promise,
		react,
		react_dom: { createPortal: (node) => node },
		Icon: (props) => ({ type: "Icon", props, children: [] }),
		ModuleHead: (props) => ({ type: "ModuleHead", props, children: [] }),
		window: {
			setTimeout: (fn, delay) => { const id = nextTimer++; timers.set(id, { fn, delay, cleared: false }); return id; },
			clearTimeout: (id) => { const timer = timers.get(id); if (timer !== undefined) timer.cleared = true; },
			addEventListener() {}, removeEventListener() {},
		},
		document: { body: {} },
		t: (key) => zh[key] ?? key,
		interpolate: (template, values) => String(template).replace(/\{(\w+)\}/gu, (_, key) => values[key] ?? ""),
		planStatusMeta: (status) => status === "approved" ? { kind: "done", label: zh.plansApproved } : status === "discarded" ? { kind: "warn", label: zh.plansDiscarded } : { kind: "pending", label: zh.plansPending },
		activityStatusIcon: () => null,
		activityTrailingIcon: () => null,
		formatPlanTime: (time) => String(time),
		formatHoverDateTime: (time) => (time === null ? "" : "2026-12-15 16:04"),
		hudOutsideTipStyle: () => ({ right: 290, top: 200, maxWidth: 340, maxHeight: 592 }),
		previewListRows: (rows, expanded) => ({ rows: expanded ? rows : rows.slice(0, 3), remaining: Math.max(0, rows.length - 3), expanded: expanded === true }),
		listMoreButton: () => null,
		subscribePanelPrefs: () => () => {},
		subscribeHud: () => () => {},
		subscribeSidebar: () => () => {},
		appendNoteQuoteToComposer: async () => ({ ok: true }),
		toast: () => {},
		renderMarkdown: (text) => ({ type: "Markdown", props: {}, children: [String(text)] }),
	});
	vm.runInContext(`${extractConst("FILE_TIP_DELAY_MS")}\n${extractConst("HOVER_TIP_CLOSE_DELAY_MS")}\n${extractFunction("cancelHoverTipClose")}\n${extractFunction("armHoverTipClose")}\n${extractFunction("hudHoverCardContent")}\n${extractFunction("PlansModule")}`, context);
	const plans = [
		{ id: "p1", title: "HUD 悬停信息框统一外置贴边", status: "pending", time: 123, plan: "body" },
		{ id: "p2", title: "旧计划", status: "approved", time: null, plan: "body" },
	];
	const render = () => {
		cursor = 0;
		return context.PlansModule({ sessionId: "s1", plans, fold: false, onOpen: () => {}, onFoldChange: () => {} });
	};
	const firePending = () => {
		for (const [, timer] of timers) {
			if (timer.delay !== 200 || timer.cleared) continue;
			timer.cleared = true;
			timer.fn();
		}
	};
	let tree = render();
	const item = walk(tree).find((node) => node.props?.className === "hud-activity-item");
	assert.ok(item);
	item.props.onMouseEnter({ currentTarget: fakeAnchor });
	assert.equal(walk(render()).some((node) => node.props?.className === "hud-info-tip"), false, "200ms 前不显示");
	firePending();
	tree = render();
	const tip = walk(tree).find((node) => node.props?.className === "hud-info-tip");
	assert.ok(tip, "200ms 后显示计划信息卡");
	assert.deepEqual(linesOfCard(tip), [
		"HUD 悬停信息框统一外置贴边",
		"创建于 2026-12-15 16:04",
		"待审批",
	], "计划名称、创建时间、状态标签分三行");
	assert.equal(walk(tip).some((node) => node.props?.className === "hud-chip" && node.props?.["data-kind"] === "pending"), true);
	// 离开计划行先延迟收起；移入提示框取消收起，离开提示框后再次延迟收起。
	walk(tree).find((node) => node.props?.className === "hud-activity-item").props.onMouseLeave();
	tree = render();
	assert.ok(walk(tree).find((node) => node.props?.className === "hud-info-tip"), "离开计划行后仍短暂展示");
	firePending();
	tree = render();
	assert.equal(walk(tree).find((node) => node.props?.className === "hud-info-tip"), undefined, "离开满 200ms 后收起");
	walk(tree).find((node) => node.props?.className === "hud-activity-item").props.onMouseEnter({ currentTarget: fakeAnchor });
	firePending();
	tree = render();
	let visibleTip = walk(tree).find((node) => node.props?.className === "hud-info-tip");
	assert.ok(visibleTip);
	walk(tree).find((node) => node.props?.className === "hud-activity-item").props.onMouseLeave();
	tree = render();
	visibleTip = walk(tree).find((node) => node.props?.className === "hud-info-tip");
	visibleTip.props.onMouseEnter();
	firePending();
	tree = render();
	assert.ok(walk(tree).find((node) => node.props?.className === "hud-info-tip"), "移入计划悬停框后保持展示");
	visibleTip = walk(tree).find((node) => node.props?.className === "hud-info-tip");
	visibleTip.props.onMouseLeave();
	firePending();
	tree = render();
	assert.equal(walk(tree).find((node) => node.props?.className === "hud-info-tip"), undefined, "移出悬停框满 200ms 后收起");
});

test("v0.25.2 状态标签单行：移除换行测宽逻辑，名称让位且标签右对齐不换行", () => {
	// 旧的换行判定、测宽 ref/状态与 data-wrap/data-align-left 全部移除。
	assert.doesNotMatch(clientSource, /sessionStatusShouldWrap|sessionStatusOnNextLine|statusChipRef|statusWrap|statusNextLine|data-wrap|data-align-left/);
	assert.match(clientSource, /\.hud-session-name-row\{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;min-width:0;min-height:22px\}/);
	assert.doesNotMatch(clientSource, /\.hud-session-name-row\{[^}]*flex-wrap:wrap/);
	assert.match(clientSource, /\.hud-status-slot\{display:flex;flex:none;margin-left:auto;min-width:0\}/);
	assert.match(clientSource, /\.hud-session-status-chip\{white-space:nowrap\}/);
	assert.match(clientSource, /\.hud-name-hover\{flex:1 1 auto;min-width:0;display:block\}/);
	assert.match(clientSource, /\.hud-session-name\{flex:1 1 auto\}/);
	assert.match(clientSource, /\.hud-session-name\{[^}]*overflow:hidden;text-overflow:ellipsis;white-space:nowrap/);
	assert.match(clientSource, /className: "hud-status-slot",/);
});

test("v0.25.2 悬停热区：整个会话模块监听指针进入/离开，仅鼠标触发", () => {
	assert.match(clientSource, /const \[moduleHovered, setModuleHovered\] = react\.useState\(false\);/);
	assert.match(clientSource, /const onModulePointerEnter = \(event\) => \{/);
	assert.match(clientSource, /if \(type === undefined \|\| type === "" \|\| type === "mouse"\) setModuleHovered\(true\);/);
	assert.match(clientSource, /className: "hud-section",\s+onPointerEnter: onModulePointerEnter,\s+onPointerLeave: onModulePointerLeave,\s+onPointerCancel: onModulePointerLeave,/);
	assert.match(clientSource, /moduleHovered,/);
	assert.match(clientSource, /props\.moduleHovered === true && !editing/);
	assert.doesNotMatch(clientSource, /onFocus[^\n]*setModuleHovered|onClick[^\n]*setModuleHovered/);
});

test("共享延迟收起：默认 200ms，重新计时会取消旧计时器，取消后不再关闭", () => {
	const timers = new Map();
	let next = 1;
	let closed = 0;
	const host = {
		setTimeout: (fn, delay) => { const id = next++; timers.set(id, { fn, delay, cleared: false }); return id; },
		clearTimeout: (id) => { const timer = timers.get(id); if (timer !== undefined) timer.cleared = true; },
	};
	const context = vm.createContext({ Number });
	const api = vm.runInContext(`${extractConst("HOVER_TIP_CLOSE_DELAY_MS")}\n${extractFunction("cancelHoverTipClose")}\n${extractFunction("armHoverTipClose")}\n({ cancel: cancelHoverTipClose, arm: armHoverTipClose, delay: HOVER_TIP_CLOSE_DELAY_MS });`, context);
	assert.equal(api.delay, 200);
	const ref = { current: null };
	api.arm(ref, host, () => { closed += 1; });
	const first = ref.current;
	assert.equal(timers.get(first).delay, 200);
	api.arm(ref, host, () => { closed += 1; });
	const second = ref.current;
	assert.notEqual(second, first);
	assert.equal(timers.get(first).cleared, true, "重新计时必须取消旧计时器");
	assert.equal(closed, 0);
	api.cancel(ref, host);
	assert.equal(timers.get(second).cleared, true);
	assert.equal(ref.current, null);
	for (const timer of timers.values()) if (!timer.cleared) timer.fn();
	assert.equal(closed, 0, "取消后到点不关闭");
	api.arm(ref, host, () => { closed += 1; });
	const third = ref.current;
	timers.get(third).cleared = true;
	timers.get(third).fn();
	assert.equal(closed, 1);
	assert.equal(ref.current, null, "触发后清空计时器引用");
});

test("上下文悬停框离开热区立即收起；Git graph 与文件提示保留延迟收起和可交互指针", () => {
	assert.doesNotMatch(clientSource, /const scheduleHideTip = /);
	assert.match(clientSource, /const hideTip = \(\) => \{\s*[\s\S]*?setTip\(null\);\s*\};/);
	assert.match(clientSource, /const scheduleTipClose = \(\) => \{[\s\S]*?armHoverTipClose\(tipCloseTimer, globalThis, \(\) => setTip\(null\)\);/);
	assert.match(clientSource, /const scheduleFileTipClose = \(\) => \{[\s\S]*?armHoverTipClose\(fileTipCloseTimer, globalThis, \(\) => setFileTip\(null\)\);/);
	assert.match(clientSource, /className: "hud-context-tip",\s*\n\s*role: "tooltip",\s*\n\s*"data-kind": tip\.kind,\s*\n\s*style: tip\.style,/);
	assert.doesNotMatch(clientSource, /className: "hud-context-tip",[\s\S]{0,180}onMouseEnter/);
	assert.match(clientSource, /const statsLineNode = statsLine === null \? null : react\.createElement\("div", \{\s*\n\s*className: "hud-context-stat",\s*\n\s*onMouseEnter:[\s\S]{0,160}?onMouseLeave: hideTip,/);
	assert.match(clientSource, /const usageLineNode = usageLine === null \? null : react\.createElement\("div", \{\s*\n\s*className: "hud-context-stat",\s*\n\s*onMouseEnter:[\s\S]{0,160}?onMouseLeave: hideTip,/);
	assert.match(clientSource, /onMouseLeave: hideTip,\s*\n\s*\},\s*\n\s*react\.createElement\("div", \{ className: "hud-bar-track"/);
	assert.match(clientSource, /className: "hud-git-tip",[\s\S]*?onMouseEnter: cancelTipClose,[\s\S]*?onMouseLeave: scheduleTipClose,/);
	assert.match(clientSource, /className: "hud-file-tip",[\s\S]*?onMouseEnter: cancelFileTipClose,[\s\S]*?onMouseLeave: scheduleFileTipClose,/);
	for (const className of ["hud-context-tip", "hud-git-tip", "hud-info-tip", "hud-file-tip"]) {
		assert.match(clientSource, new RegExp(`\\.${className}\\{[^}]*pointer-events:auto;-webkit-user-select:text;user-select:text;cursor:text`), `${className} 必须可接收指针并允许选取文字`);
	}
});
