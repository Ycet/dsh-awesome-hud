import assert from "node:assert/strict";
import test from "node:test";
import { access, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanupRepo, createHarness, createRepo, fileOf, gitIn, localSubprocess } from "./helpers/host-harness.mjs";

function deferred() {
	let resolve;
	const promise = new Promise((done) => { resolve = done; });
	return { promise, resolve };
}

test("写请求先确认真实暂存，完整列表在后续读取时刷新", async () => {
	const root = await createRepo("hud-write-latency-");
	const releaseDiff = deferred();
	const reachedDiff = deferred();
	try {
		const base = localSubprocess();
		const commands = [];
		let blockDiff = false;
		const { call } = createHarness(root, { subprocess: {
			spawn(options) {
				commands.push(options.argv);
				const handle = base.spawn(options);
				if (!blockDiff || !options.argv.includes("--numstat")) return handle;
				reachedDiff.resolve("diff");
				return { ...handle, done: handle.done.then(async (outcome) => {
					await releaseDiff.promise;
					return outcome;
				}) };
			},
		} });
		const before = await call("git");
		const file = "中文 文件.txt";
		await writeFile(join(root, file), "one\ntwo\n");
		commands.length = 0;
		blockDiff = true;

		const pending = call("git/stage", { path: file, deferSnapshot: true });
		const staged = await Promise.race([pending, reachedDiff.promise]);
		releaseDiff.resolve();
		await pending;
		assert.notEqual(staged, "diff", "用户仍在等待写后 numstat");
		assert.equal(staged.status, 200);
		assert.equal(staged.refreshRequired, true);
		assert.ok(commands.length <= 3, `暂存前后启动了 ${commands.length} 条 Git 命令`);
		assert.equal((await gitIn(root, ["diff", "--cached", "--name-only", "-z"])).trimEnd(), file + "\0");

		const after = await call("git");
		assert.equal(fileOf(before, file), undefined);
		assert.equal(fileOf(after, file).stagedStats.added, 2);
	} finally {
		releaseDiff.resolve();
		await cleanupRepo(root);
	}
});

test("子目录会话的建仓、忽略、取消暂存、撤销和提交都在必要命令完成后确认", async () => {
	const root = await mkdtemp(join(tmpdir(), "hud-fast-git-actions-"));
	try {
		const base = localSubprocess();
		const commands = [];
		const subdir = join(root, "docs");
		const { call } = createHarness(root, {
			sessions: { get: (id) => ({ header: { cwd: id === "subdir" ? subdir : root } }) },
			subprocess: { spawn(options) {
				commands.push(options.argv);
				return base.spawn(options);
			} },
		});
		async function write(endpoint, payload, count) {
			commands.length = 0;
			const response = await call(endpoint, { ...payload, deferSnapshot: true });
			assert.equal(response.status, 200, JSON.stringify(response));
			assert.equal(response.refreshRequired, true);
			assert.equal(commands.length, count, endpoint);
			assert.ok(commands.every((argv) => !argv.includes("--numstat")), endpoint);
			return response;
		}
		const init = await write("git/init", {}, 3);
		assert.equal(init.gitignore.mode, "created");
		await mkdir(subdir);
		await gitIn(root, ["config", "user.email", "hud-test@example.invalid"]);
		await gitIn(root, ["config", "user.name", "HUD Test"]);
		await gitIn(root, ["config", "commit.gpgsign", "false"]);

		const name = "中文 [x].txt";
		await writeFile(join(subdir, name), "body\n");
		await writeFile(join(subdir, "中文 x.txt"), "leave\n");
		const payload = { sessionId: "subdir", path: "docs/" + name };
		await write("git/stage", payload, 3);
		assert.equal(await gitIn(root, ["diff", "--cached", "--name-only", "-z"]), "docs/" + name + "\0");
		await write("git/unstage", payload, 3);
		assert.equal(await gitIn(root, ["diff", "--cached", "--name-only", "-z"]), "");
		const selection = await call("git", { sessionId: "subdir", fresh: true });
		await write("git/revert-file", { ...payload, revertRevision: fileOf(selection, payload.path).revertRevision }, 4);
		await assert.rejects(access(join(subdir, name)), { code: "ENOENT" });
		assert.equal(await readFile(join(subdir, "中文 x.txt"), "utf8"), "leave\n");

		// 子目录还需在写入前确认更高优先级的反选规则。
		const ignore = await write("git/ignore", { ...payload, path: "docs/中文 x.txt" }, 4);
		assert.equal(ignore.ignore.verified, true);
		const after = await call("git");
		assert.equal(fileOf(after, "docs/中文 x.txt"), undefined);
		await write("git/stage", { ...payload, path: ".gitignore" }, 3);
		await write("git/commit", { sessionId: "subdir", message: "test commit" }, 3);
		assert.equal((await gitIn(root, ["log", "-1", "--format=%s"])).trim(), "test commit");
	} finally {
		await cleanupRepo(root);
	}
});

test("同一仓库的根目录和子目录并发添加忽略项，两个结果都保留", async () => {
	const root = await createRepo("hud-write-queue-");
	try {
		const { call } = createHarness(root, {
			sessions: { get: (id) => ({ header: { cwd: id === "subdir" ? join(root, "docs") : root } }) },
		});
		await writeFile(join(root, "a.tmp"), "a\n");
		await writeFile(join(root, "docs", "b.tmp"), "b\n");
		const before = await call("git", { sessionId: "subdir" });
		assert.equal(before.changedCount, 2);
		const results = await Promise.all([
			call("git/ignore", { path: "a.tmp", deferSnapshot: true }),
			call("git/ignore", { sessionId: "subdir", path: "docs/b.tmp", deferSnapshot: true }),
		]);
		for (const result of results) {
			assert.equal(result.status, 200, JSON.stringify(result));
			assert.equal(result.ignore.verified, true);
		}
		assert.equal(results.filter((result) => result.ignore.created).length, 1);
		const after = await call("git", { sessionId: "subdir" });
		assert.deepEqual(after.files.map((file) => file.path), [".gitignore"]);
		const ignore = await readFile(join(root, ".gitignore"), "utf8");
		assert.match(ignore, /^\/a\.tmp$/m);
		assert.match(ignore, /^\/docs\/b\.tmp$/m);
	} finally {
		await cleanupRepo(root);
	}
});
