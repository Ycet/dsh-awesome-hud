// dsh-awesome-hud — v0.22.0：产物文件「用应用打开」的宿主链路（workspace/open-file）
//  1) 宿主进程内执行优先：`open -a` 由宿主 execFile 发起，不再先经 DSH 子进程服务
//  2) 闪退不算成功：只有「稳定期后进程仍存活」才收工，否则继续降级到 launchctl asuser 等
//  3) 子进程服务的各变体与官方 openWorkspacePath 依次兜底
//  4) 路径校验与 reveal-file 同源：越界 403/400、非文件 400、缺文件 404
//
// 背景：桌面端经子进程服务投递的 open 会让目标应用闪注册后消失（命令却返回 0），
// 旧实现据此误判成功并短路整条链，用户看到「点了没反应」。下面用可编排的假实现覆盖全部分支。
import assert from 'node:assert/strict';
import test from 'node:test';
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHarness } from './helpers/host-harness.mjs';
import { appendOpenTrace, openWithApplicationChain } from '../lib/open-application.js';

const OPEN = '/usr/bin/open';
const LSAPPINFO = '/usr/bin/lsappinfo';
const DEFAULTS = '/usr/bin/defaults';
const LAUNCHCTL = '/bin/launchctl';
const OSASCRIPT = '/usr/bin/osascript';
const APP = '/Applications/Visual Studio Code.app';
const APP_NAME = 'Visual Studio Code';
const BUNDLE = 'com.example.Editor';
const ASN = 'ASN:0x0-0x9f39e3-"Code":';
const ENV = '/usr/bin/env';
/**
 * 去掉 `env -u VAR ...` 前缀，拿到真正的目标命令。
 * 宿主会把 ELECTRON_RUN_AS_NODE 之类的注入变量从启动环境里摘掉：
 * 宿主内直接 execFile 走 options.env，经子进程服务的命令则套一层 `env -u`。
 */
function tailOf(argv) {
	let rest = argv;
	while (rest[0] === ENV) {
		rest = rest.slice(1);
		while (rest[0] === '-u') rest = rest.slice(2);
	}
	return rest;
}
/** 必然不存在的进程号：`process.kill(pid, 0)` 抛 ESRCH，用来模拟「闪注册后进程已退出」。 */
const DEAD_PID = 999999;

// 缩短各级等待，追踪日志写到测试专用的私有临时目录。
process.env.DSH_HUD_LAUNCH_VERIFY_MS = '20';
process.env.DSH_HUD_LAUNCH_SETTLE_MS = '0';
process.env.DSH_HUD_LAUNCH_LATE_MS = '0';
const traceDirectory = await mkdtemp(join(tmpdir(), 'hud-open-trace-test-'));
process.env.DSH_HUD_OPEN_TRACE_PATH = join(traceDirectory, 'trace.log');
test.after(() => rm(traceDirectory, { recursive: true, force: true }));

/** 创建带一个产物文件的临时工作区。 */
async function workspace() {
	const dir = await mkdtemp(join(tmpdir(), 'hud-open-file-'));
	await mkdir(join(dir, 'docs'), { recursive: true });
	await writeFile(join(dir, 'docs', 'a.md'), '# a\n');
	// 与宿主一致：先 realpath，避免 macOS `/var` → `/private/var` 的符号链接差异
	return realpath(dir);
}

/**
 * 可编排的「应用世界」：决定每条命令的结果，以及打开命令执行后应用的真实状态。
 * `effects` 按顺序消耗：`live` = 真的起来了；`flash` = 只闪一次注册、进程随即退出。
 */
function makeWorld(config = {}) {
	const effects = [...(config.effects ?? [])];
	const world = {
		bundle: config.bundle === undefined ? BUNDLE : config.bundle,
		live: config.live === true,
		flashOnce: false,
		openFails: config.openFails === true,
		calls: [],
		hostCalls: [],
		hostEnvs: [],
		serviceCalls: [],
		officialRequests: [],
		/** 打开类命令执行后施加效果，模拟「命令返回 0 之后应用到底有没有活下来」。 */
		onLaunch() {
			const effect = effects.shift();
			if (effect === 'live') { world.live = true; world.flashOnce = false; }
			else if (effect === 'flash') { world.live = false; world.flashOnce = true; }
		},
	};
	world.plan = (rawArgv) => {
		const argv = tailOf(rawArgv);
		const override = config.plan?.(argv, world);
		if (override !== undefined) return override;
		if (argv[0] === DEFAULTS) return world.bundle === null ? { exitCode: 1, stderr: 'not found' } : { stdout: `${world.bundle}\n` };
		if (argv[0] === LSAPPINFO && argv[1] === 'find') {
			if (world.live) return { stdout: ASN };
			// 闪注册只出现一次：下一次查询就查不到了
			if (world.flashOnce) { world.flashOnce = false; return { stdout: ASN }; }
			return { stdout: '' };
		}
		if (argv[0] === LSAPPINFO && argv[1] === 'info') {
			return { stdout: world.live ? `"pid"=${String(process.pid)}\n` : `"pid"=${String(DEAD_PID)}\n` };
		}
		if (argv[0] === OPEN || argv[0] === LAUNCHCTL || argv[0] === OSASCRIPT) {
			world.onLaunch();
			return world.openFails ? { exitCode: 1, stderr: 'no such app' } : { exitCode: 0 };
		}
		return { exitCode: 0 };
	};
	return world;
}

/** 对齐 DSH subprocess provider 契约的假实现（done + collected.stdout/stderr.readFrom）。 */
function fakeSubprocess(world) {
	return {
		spawn({ argv }) {
			world.calls.push(argv);
			world.serviceCalls.push(argv);
			const outcome = world.plan(argv);
			return {
				done: Promise.resolve({ exitCode: outcome.exitCode ?? 0 }),
				collected: {
					stdout: { readFrom: () => ({ text: outcome.stdout ?? '' }) },
					stderr: { readFrom: () => ({ text: outcome.stderr ?? '' }) },
				},
			};
		},
	};
}

/** 宿主进程内 `execFile` 的替身：与 promisify(execFile) 同契约（失败时 reject 且带 stdout/stderr）。 */
function fakeOpenExecFile(world) {
	return (command, args, options) => {
		const argv = [command, ...args];
		world.calls.push(argv);
		world.hostCalls.push(argv);
		world.hostEnvs.push(options?.env ?? {});
		const outcome = world.plan(argv);
		if ((outcome.exitCode ?? 0) === 0) return Promise.resolve({ stdout: outcome.stdout ?? '', stderr: outcome.stderr ?? '' });
		const error = new Error(String(outcome.stderr ?? 'failed'));
		error.stdout = outcome.stdout ?? '';
		error.stderr = outcome.stderr ?? '';
		return Promise.reject(error);
	};
}

/** 组一份完整宿主：子进程服务、宿主内执行器、官方控制器都接到同一个 world 上。 */
function harness(dir, world, sessionController) {
	return createHarness(dir, {
		subprocess: fakeSubprocess(world),
		openExecFile: fakeOpenExecFile(world),
		sessionController: sessionController ?? {
			openWorkspacePath: async (request) => { world.officialRequests.push(request); return { opened: true }; },
		},
	});
}

test('宿主 workspace/open-file：宿主进程内 open 拉起应用后不再降级', async () => {
	if (process.platform !== 'darwin') return;
	const dir = await workspace();
	try {
		const world = makeWorld({ effects: ['live'] });
		const { call } = harness(dir, world);

		const result = await call('workspace/open-file', { path: 'docs/a.md', application: APP });
		assert.equal(result.opened, true);
		assert.equal(result.stage, 'direct');
		assert.deepEqual(world.hostCalls, [[OPEN, '-a', APP, join(dir, 'docs/a.md')]]);
		assert.equal(world.serviceCalls.some((argv) => tailOf(argv)[0] === OPEN), false, '确认成功后不应再走子进程服务的 open');
		assert.equal(world.officialRequests.length, 0, '确认成功后不应再调用官方接口');
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('宿主 workspace/open-file：应用已在运行时一次成功且不触发降级', async () => {
	if (process.platform !== 'darwin') return;
	const dir = await workspace();
	try {
		const world = makeWorld({ live: true });
		const { call } = harness(dir, world);

		const result = await call('workspace/open-file', { path: 'docs/a.md', application: APP });
		assert.equal(result.stage, 'direct');
		assert.deepEqual(world.hostCalls, [[OPEN, '-a', APP, join(dir, 'docs/a.md')]]);
		assert.equal(world.serviceCalls.filter((argv) => tailOf(argv)[0] === OPEN).length, 0);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('宿主 workspace/open-file：应用闪注册后退出时降级到 launchctl asuser', async () => {
	if (process.platform !== 'darwin') return;
	const dir = await workspace();
	try {
		const world = makeWorld({ effects: ['flash', 'live'] });
		const { call } = harness(dir, world);

		const result = await call('workspace/open-file', { path: 'docs/a.md', application: APP });
		assert.equal(result.stage, 'asuser', '闪退不算成功，必须继续降级');
		assert.deepEqual(world.hostCalls, [
			[OPEN, '-a', APP, join(dir, 'docs/a.md')],
			[LAUNCHCTL, 'asuser', String(process.getuid()), OPEN, '-a', APP, join(dir, 'docs/a.md')],
		]);
		assert.equal(world.serviceCalls.filter((argv) => tailOf(argv)[0] === OPEN).length, 0);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('宿主 workspace/open-file：无法判断应用状态时不得当作成功，继续降级到官方接口', async () => {
	if (process.platform !== 'darwin') return;
	const dir = await workspace();
	try {
		// lsappinfo 不可用 → 每一步的存活校验都是 unknown
		const world = makeWorld({ plan: (argv) => (argv[0] === LSAPPINFO ? { exitCode: 1, stderr: 'lsappinfo unavailable' } : undefined) });
		const { call } = harness(dir, world);

		const result = await call('workspace/open-file', { path: 'docs/a.md', application: APP });
		assert.equal(result.stage, 'official');
		assert.equal(world.officialRequests.length, 1);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('宿主 workspace/open-file：启动链全部失败后由官方接口兜底', async () => {
	if (process.platform !== 'darwin') return;
	const dir = await workspace();
	try {
		const world = makeWorld({ openFails: true });
		const { call } = harness(dir, world);

		const result = await call('workspace/open-file', { path: 'docs/a.md', application: APP });
		assert.equal(result.opened, true);
		assert.equal(result.stage, 'official');
		assert.deepEqual(world.officialRequests, [{ path: join(dir, 'docs/a.md'), application: APP }]);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('宿主 workspace/open-file：macOS 启动链按 宿主内 → GUI 会话 → 子进程服务各变体 依次降级', async () => {
	if (process.platform !== 'darwin') return;
	const dir = await workspace();
	try {
		const world = makeWorld({ openFails: true });
		const { call } = harness(dir, world, { openWorkspacePath: async () => { throw new Error('gateway/internal: path open failed'); } });

		const result = await call('workspace/open-file', { path: 'docs/a.md', application: APP });
		assert.equal(result.ok, false);
		assert.equal(result.code, 'open-failed');
		assert.match(String(result.error), /打开失败/);
		assert.match(String(result.error), /官方接口/);
		assert.match(String(result.error), /排查日志/);
		assert.match(String(result.error), /阶段 /, '失败原因里要带上最后尝试的阶段');
		// 走宿主进程内执行的前两级：open -a → launchctl asuser
		assert.deepEqual(world.hostCalls, [
			[OPEN, '-a', APP, join(dir, 'docs/a.md')],
			[LAUNCHCTL, 'asuser', String(process.getuid()), OPEN, '-a', APP, join(dir, 'docs/a.md')],
		]);
		// 子进程服务的各变体：路径 → bundleId → 新实例 → 应用名 → 激活 → 默认
		// （过滤掉链尾 diagnostics 采集的 `open -Ra` 等探测命令，只看启动链本身）
		assert.deepEqual(world.serviceCalls.filter((argv) => tailOf(argv)[0] === OPEN).map((argv) => tailOf(argv)).slice(0, 7), [
			[OPEN, '-a', APP, join(dir, 'docs/a.md')],
			[OPEN, '-b', BUNDLE, join(dir, 'docs/a.md')],
			[OPEN, '-n', '-b', BUNDLE, join(dir, 'docs/a.md')],
			[OPEN, '-a', APP_NAME, join(dir, 'docs/a.md')],
			[OPEN, '-a', APP],
			[OPEN, join(dir, 'docs/a.md')],
		]);
		// osascript 兜底同样经子进程服务执行
		assert.equal(
			world.serviceCalls.some((argv) => {
				const cmd = tailOf(argv);
				return cmd[0] === OSASCRIPT && String(cmd[2]).includes(`tell application id "${BUNDLE}" to open POSIX file`);
			}),
			true,
		);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('宿主 workspace/open-file：读不到 bundle id 时按命令结果放行，不做存活校验', async () => {
	if (process.platform !== 'darwin') return;
	const dir = await workspace();
	try {
		const world = makeWorld({ bundle: null });
		const { call } = harness(dir, world);

		const result = await call('workspace/open-file', { path: 'docs/a.md', application: APP });
		assert.equal(result.opened, true);
		assert.equal(result.stage, 'direct');
		assert.equal(world.serviceCalls.some((argv) => tailOf(argv)[0] === LSAPPINFO), false, '没有 bundle id 时不应再查 lsappinfo');
		assert.equal(world.officialRequests.length, 0);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('宿主 workspace/open-file：全部失败且官方接口挂起时按预算超时并给出原因', async () => {
	if (process.platform !== 'darwin') return;
	const dir = await workspace();
	const previous = process.env.DSH_HUD_OPEN_BUDGET_MS;
	process.env.DSH_HUD_OPEN_BUDGET_MS = '30';
	try {
		const world = makeWorld({ openFails: true });
		const { call } = harness(dir, world, { openWorkspacePath: () => new Promise(() => {}) });

		const result = await call('workspace/open-file', { path: 'docs/a.md', application: APP });
		assert.equal(result.ok, false);
		assert.equal(result.code, 'open-failed');
		assert.match(String(result.error), /官方接口/);
	} finally {
		if (previous === undefined) delete process.env.DSH_HUD_OPEN_BUDGET_MS;
		else process.env.DSH_HUD_OPEN_BUDGET_MS = previous;
		await rm(dir, { recursive: true, force: true });
	}
});

test('宿主 workspace/open-file：越界路径 400，且不调用任何命令', async () => {
	const dir = await workspace();
	try {
		const world = makeWorld();
		const { call } = harness(dir, world);
		const result = await call('workspace/open-file', { path: '../../etc/passwd' });
		assert.equal(result.ok, false);
		assert.equal(result.status, 400);
		assert.equal(world.calls.length, 0);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('宿主 workspace/open-file：目录不算产物文件（400），缺文件 404', async () => {
	const dir = await workspace();
	try {
		const world = makeWorld();
		const { call } = harness(dir, world);
		const onDir = await call('workspace/open-file', { path: 'docs' });
		assert.equal(onDir.status, 400);
		assert.equal(onDir.code, 'invalid-path');
		const missing = await call('workspace/open-file', { path: 'docs/missing.md' });
		assert.equal(missing.status, 404);
		assert.equal(world.calls.length, 0);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('宿主 workspace/open-file：启动命令会摘掉 ELECTRON_RUN_AS_NODE 等注入变量', async () => {
	if (process.platform !== 'darwin') return;
	const dir = await workspace();
	const previous = process.env.ELECTRON_RUN_AS_NODE;
	process.env.ELECTRON_RUN_AS_NODE = '1';
	try {
		const world = makeWorld({ effects: ['live'] });
		const { call } = harness(dir, world);

		const result = await call('workspace/open-file', { path: 'docs/a.md', application: APP });
		assert.equal(result.stage, 'direct');
		// 宿主进程内执行：env 由 options.env 传入，必须已摘掉注入变量
		assert.equal(world.hostEnvs.length, 1);
		assert.equal(world.hostEnvs[0].ELECTRON_RUN_AS_NODE, undefined, 'ELECTRON 注入变量必须被摘掉，否则被启动的 Electron 应用会进 Node 模式');
	} finally {
		if (previous === undefined) delete process.env.ELECTRON_RUN_AS_NODE;
		else process.env.ELECTRON_RUN_AS_NODE = previous;
		await rm(dir, { recursive: true, force: true });
	}
});

test('宿主 workspace/open-file：经子进程服务的启动命令套了 env -u 前缀', async () => {
	if (process.platform !== 'darwin') return;
	const dir = await workspace();
	try {
		const world = makeWorld({ openFails: true });
		const { call } = harness(dir, world, { openWorkspacePath: async () => { world.officialRequests.push('official'); return { opened: true }; } });

		await call('workspace/open-file', { path: 'docs/a.md', application: APP });
		const launches = world.serviceCalls.filter((argv) => tailOf(argv)[0] === OPEN);
		assert.ok(launches.length > 0, '失败链应尝试过子进程服务的启动变体');
		assert.deepEqual(launches[0].slice(0, 5), [ENV, '-u', 'ELECTRON_RUN_AS_NODE', '-u', 'ELECTRON_NO_ATTACH_CONSOLE']);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('宿主 workspace/open-file：计时环境变量为空串时按默认值处理（回归：Number("") → 0）', async () => {
	if (process.platform !== 'darwin') return;
	const dir = await workspace();
	const previous = { verify: process.env.DSH_HUD_LAUNCH_VERIFY_MS, settle: process.env.DSH_HUD_LAUNCH_SETTLE_MS };
	// 空串是「已设置但没有值」：旧实现 Number("") === 0，会让稳定期变成 0，闪退因此被误判成成功
	process.env.DSH_HUD_LAUNCH_VERIFY_MS = '';
	process.env.DSH_HUD_LAUNCH_SETTLE_MS = '';
	try {
		const world = makeWorld({ effects: ['flash', 'live'] });
		const { call } = harness(dir, world);

		const result = await call('workspace/open-file', { path: 'docs/a.md', application: APP });
		assert.equal(result.stage, 'asuser', '空串必须回落默认稳定期，闪退要继续降级');
	} finally {
		if (previous.verify === undefined) delete process.env.DSH_HUD_LAUNCH_VERIFY_MS;
		else process.env.DSH_HUD_LAUNCH_VERIFY_MS = previous.verify;
		if (previous.settle === undefined) delete process.env.DSH_HUD_LAUNCH_SETTLE_MS;
		else process.env.DSH_HUD_LAUNCH_SETTLE_MS = previous.settle;
		await rm(dir, { recursive: true, force: true });
	}
});

test('Windows 默认打开将路径作为数据传递，指定应用不进入本地启动链', async () => {
	const platform = Object.getOwnPropertyDescriptor(process, 'platform');
	Object.defineProperty(process, 'platform', { ...platform, value: 'win32' });
	const calls = [];
	const ctx = { get: name => name === 'openExecFile' ? async (file, args, options) => {
		calls.push({ file, args, env: options.env });
		return { stdout: '', stderr: '' };
	} : undefined };
	try {
		const target = String.raw`C:\Work Folder\Quarterly Report.pdf`;
		const application = String.raw`C:\Program Files\Reader\Reader.exe`;
		assert.equal((await openWithApplicationChain(ctx, target)).verified, true);
		assert.equal((await openWithApplicationChain(ctx, target, application)).verified, false);
		assert.match(calls[0].file, /WindowsPowerShell.*powershell\.exe$/i);
		assert.equal(calls.length, 1);
		assert.ok(!calls[0].args.join(' ').includes(target));
		assert.equal(calls[0].env.DSH_HUD_OPEN_TARGET, target);
	} finally {
		Object.defineProperty(process, 'platform', platform);
	}
});

test('Windows 新版宿主默认打开交给当前的系统关联', async () => {
	const platform = Object.getOwnPropertyDescriptor(process, 'platform');
	const dir = await workspace();
	try {
		Object.defineProperty(process, 'platform', { ...platform, value: 'win32' });
		const requests = [];
		const { call } = createHarness(dir, {
			desktopFiles: { open: async request => { requests.push(request); return { opened: true }; } },
			openExecFile: async () => { throw new Error('PowerShell is unavailable'); },
		});
		const result = await call('workspace/open-file', { path: 'docs/a.md' });
		assert.equal(result.opened, true);
		assert.deepEqual(requests, [{ path: join(dir, 'docs/a.md') }]);
	} finally {
		Object.defineProperty(process, 'platform', platform);
		await rm(dir, { recursive: true, force: true });
	}
});

test('Windows 指定应用走新版宿主或旧版关联校验', async () => {
	const platform = Object.getOwnPropertyDescriptor(process, 'platform');
	const dir = await workspace();
	const application = String.raw`C:\Program Files\Reader\Reader.exe`;
	const requests = [];
	const openApp = async (request) => { requests.push(request); return { opened: true }; };
	const neverDirect = () => assert.fail('指定应用不能进入本地启动链');
	const body = { path: 'docs/a.md', application };
	try {
		Object.defineProperty(process, 'platform', { ...platform, value: 'win32' });
		const modern = createHarness(dir, { desktopFiles: { open: openApp }, openExecFile: neverDirect });
		assert.equal((await modern.call('workspace/open-file', body)).status, 200);
		const legacy = createHarness(dir, {
			openExecFile: neverDirect,
			sessionController: {
				workspacePathApplications: async () => [{ id: application }],
				openWorkspacePath: openApp,
			},
		});
		assert.equal((await legacy.call('workspace/open-file', body)).status, 200);
		assert.equal(requests.length, 2);
		assert.ok(requests.every((request) => request.path === join(dir, 'docs/a.md') && request.application === application));
		const stale = await legacy.call('workspace/open-file', { ...body, application: 'stale-app-id' });
		assert.equal(stale.status, 403);
		assert.equal(stale.code, 'unregistered-application');
		assert.equal(requests.length, 2);
	} finally {
		Object.defineProperty(process, 'platform', platform);
		await rm(dir, { recursive: true, force: true });
	}
});

test('诊断日志以私有权限创建，并拒绝已有的公开日志', { skip: typeof process.getuid !== 'function' }, async () => {
	const previousPath = process.env.DSH_HUD_OPEN_TRACE_PATH;
	const privateLog = join(traceDirectory, 'private.log');
	const publicLog = join(traceDirectory, 'public.log');
	try {
		process.env.DSH_HUD_OPEN_TRACE_PATH = privateLog;
		await appendOpenTrace({ action: 'fixture' });
		assert.equal((await stat(privateLog)).mode & 0o777, 0o600);
		assert.equal(await readFile(privateLog, 'utf8'), '{"action":"fixture"}\n');
		await writeFile(publicLog, 'existing\n', { mode: 0o644 });
		await chmod(publicLog, 0o644);
		process.env.DSH_HUD_OPEN_TRACE_PATH = publicLog;
		await appendOpenTrace({ action: 'fixture' });
		assert.equal(await readFile(publicLog, 'utf8'), 'existing\n');
	} finally {
		process.env.DSH_HUD_OPEN_TRACE_PATH = previousPath;
	}
});
