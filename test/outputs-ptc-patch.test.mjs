// dsh-awesome-hud — v0.25.4：产物模块兼容 DSH 新版的工具记录。
// 覆盖：原生 apply_patch（新增/更新/移动/删除）、PTC tool/ptc-dispatch 嵌套调用、
// deliverables/presented 官方交付记录，以及 gpt_imagegen 的 PTC 派发结果。
import assert from "node:assert/strict";
import test from "node:test";
import { collectOutputs } from "../lib/index.js";

const plain = (value) => JSON.parse(JSON.stringify(value));

/** 构造一条原生 tool/call 事件（arguments 为 JSON 字符串）。 */
const callEvent = (seq, turn, name, args, time) => ({
	type: "tool/call",
	seq,
	...(time === undefined ? {} : { time }),
	data: { turn, name, arguments: JSON.stringify(args) },
});

/** 构造一条 PTC 已结算的嵌套调用事件（arguments 已是对象）。 */
const dispatchEvent = (seq, time, name, args, extra = {}) => ({
	type: "tool/ptc-dispatch",
	seq,
	time,
	data: {
		rootCallId: "call_run",
		parentCallId: "call_run",
		subCallId: `call_run:ptc:${seq}`,
		name,
		arguments: args,
		isError: false,
		content: [],
		...extra,
	},
});

test("v0.25.4：原生 apply_patch 新增、更新与移动目标进入产物，删除与 hunk 内容不收录", async () => {
	const patch = [
		"*** Begin Patch",
		"*** Add File: docs/new.md",
		"+hello",
		"+*** Add File: docs/fake-add.md",
		"*** Update File: dsh-awesome-hud/README.md",
		"@@",
		"-old",
		" *** Add File: docs/fake-context.md",
		"+new",
		"*** Update File: docs/old-name.md",
		"*** Move to: docs/new-name.md",
		"@@",
		" a",
		"*** Delete File: docs/deleted.md",
		"*** End Patch",
	].join("\n");
	const events = [
		callEvent(1, 1, "apply_patch", { input: patch }, 1000),
		callEvent(2, 1, "apply_patch", { input: "*** Begin Patch\n*** Add File: docs/code.ts\n+x\n*** End Patch" }, 1100),
		callEvent(3, 1, "apply_patch", { input: "not a patch" }, 1200),
		callEvent(4, 1, "read", { file_path: "docs/read.md" }, 1300),
	];
	const existing = new Set([
		"docs/new.md",
		"dsh-awesome-hud/README.md",
		"docs/new-name.md",
		"docs/deleted.md",
		"docs/fake-add.md",
		"docs/fake-context.md",
		"docs/code.ts",
		"docs/read.md",
	]);
	const output = await collectOutputs({
		sessionId: "s1",
		cwd: "/work/proj",
		events,
		exists: async (path) => existing.has(path),
	});
	assert.deepEqual(
		plain(output.files.map((file) => file.path)).sort(),
		["docs/new-name.md", "docs/new.md", "dsh-awesome-hud/README.md"],
		"新增、更新与移动目标计入；删除目标、补丁内容伪装的文件头、白名单外后缀与只读工具不收录",
	);
	assert.equal(output.total, 4, "移动前的源路径也作为候选参与存在性检查，删除目标不是候选");
});

test("v0.25.4：PTC 派发的 write/edit/apply_patch/present 进入产物，失败派发跳过并继承轮次", async () => {
	const events = [
		{ type: "tool/call", seq: 1, time: 900, data: { turn: 7, callId: "call_run", name: "run_code", arguments: "{}" } },
		dispatchEvent(10, 1000, "write", { file_path: "out/ptc-write.png", content: "x" }),
		dispatchEvent(11, 1100, "edit", { file_path: "docs/ptc-edit.md", old_string: "a", new_string: "b" }),
		dispatchEvent(12, 1200, "apply_patch", { input: "*** Begin Patch\n*** Add File: docs/ptc-patch.md\n+x\n*** End Patch" }),
		dispatchEvent(13, 1300, "present", { files: [{ path: "docs/ptc-present.md" }] }),
		dispatchEvent(14, 1400, "write", { file_path: "docs/failed.md", content: "x" }, {
			isError: true,
			error: { name: "FsError", code: "FS_PERMISSION_DENIED" },
		}),
	];
	const output = await collectOutputs({ sessionId: "s1", cwd: "/ws", events, exists: async () => true });
	assert.deepEqual(
		plain(output.files.map((file) => file.path)),
		["docs/ptc-present.md", "docs/ptc-patch.md", "docs/ptc-edit.md", "out/ptc-write.png"],
		"PTC 派发的四类工具路径进入产物，按事件时间倒序，失败派发不收录",
	);
	assert.equal(output.files.every((file) => file.turn === 7), true, "PTC 事件从外层 run_code 调用继承轮次");
	assert.equal(output.files.every((file) => file.source === "session"), true, "仍按来源会话归属");
});

test("v0.25.4：deliverables/presented 作为交付证据，与旧版 present 调用去重并保留最新", async () => {
	const events = [
		callEvent(1, 1, "present", { files: [{ path: "docs/a.md" }] }, 100),
		{
			type: "deliverables/presented",
			seq: 2,
			time: 200,
			data: {
				turn: 1,
				callId: "call_present_1",
				files: [
					{ path: "/ws/docs/a.md", description: "报告" },
					{ path: "out/b.png" },
					{ path: "/tmp/outside.md" },
				],
			},
		},
		{
			type: "deliverables/presented",
			seq: 3,
			time: 300,
			data: { turn: 2, callId: "call_present_2", files: [{ path: "docs/a.md" }] },
		},
	];
	const output = await collectOutputs({
		sessionId: "s1",
		cwd: "/ws",
		events,
		exists: async () => true,
	});
	assert.deepEqual(plain(output.files.map((file) => file.path)).sort(), ["docs/a.md", "out/b.png"]);
	const shared = output.files.find((file) => file.path === "docs/a.md");
	assert.equal(shared.seq, 3, "同一路径保留最新一次交付记录");
	assert.equal(shared.time, 300);
	assert.equal(shared.turn, 2);
	assert.equal(output.total, 2, "工作区外交付路径丢弃，与旧版 present 调用去重");
});

test("v0.25.4：PTC 派发的 gpt_imagegen 结果文本同样解析图片路径", async () => {
	const text = "图片任务已完成。\n\n## result\n```json\n{\"filePath\":\"/ws/out/a.png\",\"filePaths\":[\"/ws/out/b.png\",\"/tmp/outside.png\"]}\n```\n";
	const events = [
		dispatchEvent(1, 1000, "mcp__gpt_imagegen__get_image_task", {}, {
			content: [{ type: "text", text }],
		}),
	];
	const output = await collectOutputs({
		sessionId: "s1",
		cwd: "/ws",
		events,
		exists: async () => true,
	});
	assert.deepEqual(plain(output.files.map((file) => file.path)).sort(), ["out/a.png", "out/b.png"]);
});
