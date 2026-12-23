// dsh-awesome-hud — Git Graph 右键「复制提交信息」回归
//
// 期望：复制的是完整提交消息（标题 + 正文，对应 git log 的 %B），而不只是标题 subject。
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { extractArrowHandler } from './helpers/client-harness.mjs';

/** 在桩环境里加载 runCopy 处理器，记录写入剪贴板的文本。 */
function loadRunCopy(commit) {
	const copied = [];
	const context = vm.createContext({
		menu: { commit },
		writeClipboard: async (text) => {
			copied.push(text);
			return true;
		},
		closeMenu: () => {},
		toast: () => {},
		interpolate: (text) => text,
		t: (key) => key,
	});
	vm.runInContext(`${extractArrowHandler('runCopy')}\nthis.runCopy = runCopy;`, context);
	return { runCopy: context.runCopy, copied };
}

test('复制提交信息：包含标题与正文的完整消息', async () => {
	const full = "fix: 修复复制按钮\n\n正文第一行\n正文第二行";
	const { runCopy, copied } = loadRunCopy({ hash: "0123456789abcdef0123456789abcdef01234567", subject: "fix: 修复复制按钮", message: full });

	await runCopy("subject");
	assert.deepEqual(copied, [full], "应复制完整提交消息（标题 + 正文）");
});

test('复制提交信息：短哈希与完整哈希不受影响', async () => {
	const commit = { hash: "0123456789abcdef0123456789abcdef01234567", subject: "标题", message: "标题\n\n正文" };
	const { runCopy, copied } = loadRunCopy(commit);

	await runCopy("short");
	await runCopy("full");
	assert.deepEqual(copied, ["0123456", commit.hash]);
});

test('复制提交信息：commit.message 缺失或为空时回退到 subject', async () => {
	const { runCopy, copied } = loadRunCopy({ hash: "0".repeat(40), subject: "仅标题" });
	await runCopy("subject");

	const second = loadRunCopy({ hash: "0".repeat(40), subject: "仅标题", message: "" });
	await second.runCopy("subject");

	assert.deepEqual(copied, ["仅标题"]);
	assert.deepEqual(second.copied, ["仅标题"]);
});
