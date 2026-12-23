// 各平台的应用启动与诊断。宿主路由负责验证工作区文件。
import { constants } from "node:fs";
import { lstat, mkdir, open, rename } from "node:fs/promises";
import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { promisify } from "node:util";
import { dirname, join, win32 } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * v0.22.0 / v0.22.0-fix：应用打开的三档超时。
 * - 官方接口给 6 秒内部预算：冷启动场景下官方链路可能既不返回也不拉起应用，超时即视为不可用。
 * - 自研链每一步给 5 秒：`open`/`launchctl`/`osascript` 都是「投递请求即返回」的命令，
 *   20 秒会把「点了没反应」的等待时间拉得过长；真正的冷启动等待由存活校验承担。
 * - 整条链给 12 秒总预算：避免多级降级叠加后越过客户端看门狗。
 */
const OPEN_APP_OFFICIAL_BUDGET_MS = 6000;
const OPEN_APP_STEP_TIMEOUT_MS = 5000;
const OPEN_APP_CHAIN_BUDGET_MS = 12000;

/**
 * 官方接口的实际预算。允许用 `DSH_HUD_OPEN_BUDGET_MS` 环境变量覆盖，
 * 仅用于测试（否则用例要真的等 8 秒）；生产环境不会设置该变量。
 */
export function openBudgetMs() {
	const raw = Number(process.env.DSH_HUD_OPEN_BUDGET_MS ?? "");
	return Number.isFinite(raw) && raw > 0 ? raw : OPEN_APP_OFFICIAL_BUDGET_MS;
}

/** 给一个 Promise 加硬超时；超时后不再关心原 Promise 的结局。 */
export function withDeadline(promise, ms, label) {
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => reject(new Error(`${label} ${ms}ms 内没有返回`)), ms);
		promise.then(
			(value) => { clearTimeout(timer); resolve(value); },
			(error) => { clearTimeout(timer); reject(error); },
		);
	});
}

/**
 * v0.22.0：执行一条「打开」系统命令并收集退出码与 stderr。
 * 与 reveal 系列不同，这里需要把失败原因回传给前端，避免用户看到「点了没反应」。
 * @returns {ok, stdout, stderr, error}
 */
async function runOpenCommand(ctx, argv, cwd, timeoutMs = OPEN_APP_STEP_TIMEOUT_MS) {
	const subprocess = ctx.get("subprocess");
	if (subprocess === undefined || subprocess === null) return { ok: false, error: "子进程服务不可用" };
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const handle = subprocess.spawn({
			argv,
			cwd,
			stdio: { stdin: "null", stdout: { maxBytes: 4096 }, stderr: { maxBytes: 4096 } },
			graceMs: 2000,
			signal: controller.signal,
		});
		const outcome = await handle.done;
		const stdout = handle.collected?.stdout?.readFrom(0)?.text ?? "";
		const stderr = handle.collected?.stderr?.readFrom(0)?.text ?? "";
		if (outcome?.exitCode === 0) return { ok: true, stdout, stderr };
		const detail = (stderr || stdout).trim().slice(0, 300);
		return { ok: false, stdout, stderr, error: detail === "" ? `退出码 ${String(outcome?.exitCode ?? "null")}` : detail };
	} catch (error) {
		return { ok: false, error: error instanceof Error ? error.message : String(error) };
	} finally { clearTimeout(timer); }
}

/**
 * v0.22.0：绕开 subprocess 服务，由宿主进程直接 `execFile`（官方实现就是这条路径）。
 * 实测：同一条 `open -a` 经子进程服务执行时，目标应用会闪注册后消失；
 * 而宿主进程内执行与普通 shell 子进程都能真正拉起应用，所以这条路径升为启动链首级。
 * 测试通过 `ctx.get("openExecFile")` 注入替身，避免单测真的启动外部应用。
 */
function openExecFileOf(ctx) {
	const injected = typeof ctx?.get === "function" ? ctx.get("openExecFile") : undefined;
	return typeof injected === "function" ? injected : execFileAsync;
}

/**
 * 启动应用时会「污染」子进程的环境变量。
 * 实测根因：DSH 自身以 `ELECTRON_RUN_AS_NODE=1` 方式跑在本机（宿主进程环境里带着它），
 * `open` 会把调用方环境转交给被启动的应用；于是被启动的 Electron 应用（VS Code 等）
 * 直接进入 Node 模式，200ms 内以退出码 0 结束——表现为「命令成功、应用没出现」。
 * 所以投递给系统的启动命令必须先把这些变量从环境里摘掉。
 */
const LAUNCH_ENV_STRIP = ["ELECTRON_RUN_AS_NODE", "ELECTRON_NO_ATTACH_CONSOLE"];

/** 供宿主进程内 execFile 使用的干净环境（去掉 Electron/Node 注入变量）。 */
function launchEnv() {
	const env = { ...process.env };
	for (const key of LAUNCH_ENV_STRIP) delete env[key];
	return env;
}

/** 给经子进程服务执行、无法直接指定 env 的命令套上 `env -u`，达到同样的净化效果。 */
function stripLaunchEnv(argv) {
	return ["/usr/bin/env", ...LAUNCH_ENV_STRIP.flatMap((key) => ["-u", key]), ...argv];
}

async function runOpenDirect(ctx, argv, cwd, timeoutMs = OPEN_APP_STEP_TIMEOUT_MS, env = {}, windowsHide = true) {
	try {
		const { stdout, stderr } = await openExecFileOf(ctx)(argv[0], argv.slice(1), {
			cwd,
			timeout: timeoutMs,
			maxBuffer: 1 << 20,
			windowsHide,
			// 宿主进程内执行时直接把净化后的环境交给子进程
			env: { ...launchEnv(), ...env },
		});
		return { ok: true, stdout: String(stdout), stderr: String(stderr) };
	} catch (error) {
		const stdout = String(error?.stdout ?? "");
		const stderr = String(error?.stderr ?? "");
		const detail = (stderr || stdout || (error instanceof Error ? error.message : String(error))).trim().slice(0, 300);
		return { ok: false, stdout, stderr, code: error?.killed ? undefined : error?.code, error: detail };
	}
}

/** 旧版宿主的 Windows 文件管理器兜底。Explorer 本身需要可见窗口。 */
export async function runWindowsFileManager(ctx, target, select) {
	const explorer = win32.join(process.env.SystemRoot || "C:\\Windows", "explorer.exe");
	// Explorer 把逗号和等号当分隔符。文件 URL 保留这些转义，中文等非 ASCII 字符则按原文传入。
	const path = pathToFileURL(target, { windows: true }).href
		.replace(/(?:%[89A-F][0-9A-F])+/giu, (bytes) => decodeURIComponent(bytes))
		.replaceAll(",", "%2C").replaceAll("=", "%3D");
	const args = select ? ["/select,", path] : [path];
	const result = await runOpenDirect(ctx, [explorer, ...args], undefined, 5000, {}, false);
	// 已运行的 Explorer 接管请求时可能以 1 退出。
	return result.ok || (result.code === 1 && result.stderr.trim() === "");
}

/** macOS 应用显示名：`/Applications/Foo.app` → `Foo`。 */
function macApplicationName(appPath) {
	const base = appPath.replace(/[/\\]+$/u, "").split(/[/\\]/u).pop() ?? "";
	return base.endsWith(".app") ? base.slice(0, -4) : base;
}

/** 读取 macOS 应用的 bundle id；读不到时返回 null（非 macOS、应用被移动、Info.plist 不可读）。 */
async function macBundleIdOf(ctx, appPath) {
	const result = await runOpenCommand(ctx, ["/usr/bin/defaults", "read", join(appPath, "Contents", "Info"), "CFBundleIdentifier"], dirname(appPath), 5000);
	if (!result.ok) return null;
	const value = String(result.stdout ?? "").trim();
	return /^[a-z0-9.-]+$/iu.test(value) ? value : null;
}

/**
 * v0.22.0：macOS 系统工具的绝对路径。
 * 宿主进程由桌面 App 或 GUI 拉起时 PATH 可能不含 /usr/bin，
 * 用绝对路径避免 `execFile("open")` 直接 ENOENT（这正是「命令没执行、界面没反应」的一种成因）。
 */
const DARWIN_OPEN = "/usr/bin/open";
const DARWIN_LSAPPINFO = "/usr/bin/lsappinfo";
const DARWIN_LAUNCHCTL = "/bin/launchctl";

const execFileAsync = promisify(execFile);

/** 追踪日志上限：超过即轮转为 `.prev.log`，避免长期使用后无限增长。 */
const OPEN_TRACE_LIMIT_BYTES = 256 * 1024;
let pendingTrace = Promise.resolve();

/** 诊断含工作区路径，仅写入当前用户的私有日志目录。 */
export function openTracePath() {
	const raw = process.env.DSH_HUD_OPEN_TRACE_PATH;
	if (typeof raw === "string" && raw !== "") return raw;
	const logs = process.platform === "darwin" ? ["Library", "Logs"] : [".local", "state"];
	return join(homedir(), ...logs, "dsh-awesome-hud", "open-trace.log");
}

export function appendOpenTrace(entry) {
	const path = openTracePath();
	const uid = process.getuid?.();
	if (uid === undefined) return Promise.resolve();
	const directory = dirname(path);
	const write = async () => {
		await mkdir(directory, { recursive: true, mode: 0o700 });
		const dir = await lstat(directory);
		if (!dir.isDirectory() || dir.uid !== uid || (dir.mode & 0o077) !== 0) return;
		const line = `${JSON.stringify(entry)}\n`;
		const flags = constants.O_WRONLY | constants.O_APPEND | constants.O_NOFOLLOW | constants.O_NONBLOCK;
		// 对已打开的句柄核验权限、所有者和文件类型，拒绝软链、硬链及非普通文件。
		const file = await open(path, flags | constants.O_CREAT, 0o600);
		try {
			const info = await file.stat();
			if (!info.isFile() || info.uid !== uid || info.nlink !== 1 || (info.mode & 0o077) !== 0) return;
			if (info.size <= OPEN_TRACE_LIMIT_BYTES) {
				await file.appendFile(line, "utf8");
				return;
			}
		} finally {
			await file.close();
		}
		await rename(path, `${path}.prev.log`);
		await open(path, flags | constants.O_CREAT | constants.O_EXCL, 0o600).then(async (next) => {
			try { await next.appendFile(line, "utf8"); } finally { await next.close(); }
		});
	};
	// 串行化写入与轮转，诊断失败不影响打开操作。
	pendingTrace = pendingTrace.then(write).catch(() => {});
	return pendingTrace;
}

/** 应用可观察状态：running（有活着的进程）/ absent（没有注册或已退出）/ unknown（无法判定）。 */
const APP_RUNNING = "running";
const APP_ABSENT = "absent";
const APP_UNKNOWN = "unknown";

/** 读取应用进程的 pid；读不到返回 null。 */
async function appPidOf(ctx, asn) {
	const result = await runOpenCommand(ctx, [DARWIN_LSAPPINFO, "info", "-only", "pid", asn], "/tmp", 3000);
	if (!result.ok) return null;
	const matched = /"pid"\s*=\s*(\d+)/u.exec(String(result.stdout ?? ""));
	if (matched === null) return null;
	const pid = Number(matched[1]);
	return Number.isInteger(pid) && pid > 0 ? pid : null;
}

/** 进程是否仍然存活：`kill(pid, 0)` 成功即存活；EPERM 说明进程在但无权发信号，同样算存活。 */
function processAlive(pid) {
	if (!Number.isInteger(pid) || pid <= 0) return false;
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return error?.code === "EPERM";
	}
}

/**
 * v0.22.0-fix：判断 bundle 对应的应用当前的真实状态。
 * 旧实现只看 `lsappinfo find` 是否有输出，而实测中「经子进程服务投递的 open」会让应用
 * 闪注册（<200ms）后立刻消失，于是被误判成「已启动」；这里改为连 pid 存活一起看。
 */
async function appState(ctx, bundleId) {
	if (bundleId === null || bundleId === "") return { state: APP_UNKNOWN, reason: "应用缺少 bundle id" };
	const found = await runOpenCommand(ctx, [DARWIN_LSAPPINFO, "find", `bundleID=${bundleId}`], "/tmp", 3000);
	if (!found.ok) return { state: APP_UNKNOWN, reason: `无法查询应用注册信息：${String(found.error ?? "命令失败")}` };
	const asn = String(found.stdout ?? "").trim();
	if (asn === "") return { state: APP_ABSENT, reason: "应用尚未注册到 LaunchServices" };
	const pid = await appPidOf(ctx, asn);
	if (pid === null) return { state: APP_UNKNOWN, asn, reason: "应用已注册但读不到 pid" };
	if (!processAlive(pid)) return { state: APP_ABSENT, asn, pid, reason: "应用注册后进程已经退出" };
	return { state: APP_RUNNING, asn, pid };
}

/**
 * 存活校验窗口（毫秒）：轮询等待应用出现「活着的进程」的上限。
 * 冷启动时 LaunchServices 注册有延迟，只查一次会把「其实起来了」误判成失败。
 * 默认 2.5 秒，可用 `DSH_HUD_LAUNCH_VERIFY_MS` 覆盖（测试用）。
 */
function launchVerifyMs() {
	return envMs("DSH_HUD_LAUNCH_VERIFY_MS", 2500);
}

/**
 * 读取毫秒级环境变量覆盖值。
 * 注意不能用 `Number(process.env.X ?? "")`：变量缺失时得到 `Number("") === 0`，
 * 会把校验窗口/稳定期误配成 0，导致「闪注册」被当成成功（真实踩过的坑）。
 */
function envMs(name, fallback) {
	const raw = process.env[name];
	if (raw === undefined || String(raw).trim() === "") return fallback;
	const value = Number(raw);
	return Number.isFinite(value) && value >= 0 ? value : fallback;
}

/**
 * 稳定期（毫秒）：看到运行中的进程后还要再等这么久复核，只有仍在运行才算真的拉起来了。
 * 专治「闪注册后消失」的假成功；默认 800ms，可用 `DSH_HUD_LAUNCH_SETTLE_MS` 覆盖（测试用）。
 */
function launchSettleMs() {
	return envMs("DSH_HUD_LAUNCH_SETTLE_MS", 800);
}

/** 链尾延迟复核窗口（毫秒）：整条链都没确认成功时，再给慢冷启动的应用一次机会；0 表示跳过。 */
function launchLateMs() {
	return envMs("DSH_HUD_LAUNCH_LATE_MS", 4000);
}

/**
 * 等待应用「真的在运行」：先轮询到运行状态，再等稳定期后复核进程仍存活。
 * @returns {{state: "running"|"absent"|"unknown", asn?: string, pid?: number, reason?: string}}
 */
async function waitForLiveApp(ctx, bundleId, timeoutMs = launchVerifyMs(), settleMs = launchSettleMs()) {
	if (bundleId === null || bundleId === "") return { state: APP_UNKNOWN, reason: "应用缺少 bundle id" };
	const deadline = Date.now() + timeoutMs;
	for (;;) {
		const observed = await appState(ctx, bundleId);
		if (observed.state === APP_RUNNING) {
			if (settleMs <= 0) return observed;
			await new Promise((resolve) => setTimeout(resolve, settleMs));
			const settled = await appState(ctx, bundleId);
			if (settled.state === APP_RUNNING) return settled;
			return {
				state: APP_ABSENT,
				asn: settled.asn,
				pid: settled.pid,
				reason: settled.state === APP_UNKNOWN ? "应用运行状态无法复核" : "应用启动后进程已经退出",
			};
		}
		// unknown 不能当作「不算失败」一直等下去，直接交给下一级降级。
		if (observed.state === APP_UNKNOWN) return observed;
		if (Date.now() >= deadline) return { ...observed, reason: `应用在 ${String(timeoutMs)}ms 内没有启动` };
		await new Promise((resolve) => setTimeout(resolve, 400));
	}
}

/**
 * v0.22.0：桌面端「用应用打开」失败时采集宿主环境现场。
 * 关键判断依据：宿主进程所在的 launchd 会话（Aqua / Background）——
 * 后台会话里的 `open` 会返回 0 却无法把应用拉到用户桌面，这是桌面端独有的坑。
 */
export async function collectOpenDiagnostics(ctx, application) {
	const probes = [
		["user", ["/usr/bin/id", "-u"]],
		["session", [DARWIN_LAUNCHCTL, "managername"]],
		["front", [DARWIN_LSAPPINFO, "front"]],
		["apps", [DARWIN_LSAPPINFO, "list"]],
		// `open -Ra` 只做 LaunchServices 注册查询、不拉起应用：能区分「注册表不可达」与「注册表可达但启动被忽略」
		["openRa", [DARWIN_OPEN, "-Ra", typeof application === "string" && application !== "" ? application : "/System/Applications/TextEdit.app"]],
		["osascript", ["/usr/bin/osascript", "-e", "return 1"]],
		["version", ["/usr/bin/sw_vers", "-productVersion"]],
		["ps", ["/bin/ps", "-o", "pid,ppid,comm", "-p", String(process.pid)]],
	];
	const diagnostics = {
		pid: process.pid,
		execPath: process.execPath,
		bundleId: process.env.__CFBundleIdentifier ?? null,
		path: process.env.PATH ?? null,
	};
	for (const [key, argv] of probes) {
		const result = await runOpenCommand(ctx, argv, "/tmp", 3000);
		diagnostics[key] = result.ok ? String(result.stdout ?? "").trim().slice(0, 300) : `失败：${result.error}`;
	}
	return diagnostics;
}

/** AppleEvent 被系统拒绝时的特征（-10004 权限违例 / 未授权自动化）。 */
const APPLE_EVENT_DENIED = /-10004|权限违例|not authori[sz]ed|Permission denied|不允许/u;

/** 把一次失败的步骤整理成可回传给前端的中文原因。 */
function describeStepFailure(step, result) {
	const detail = String(result.error ?? "").trim();
	if (step.stage === "script" && APPLE_EVENT_DENIED.test(detail)) return `阶段 ${step.stage}：系统拒绝了 AppleEvent 自动化授权`;
	return detail === "" ? `阶段 ${step.stage}：命令执行失败` : `阶段 ${step.stage}：${detail}`;
}

/**
 * v0.22.0-fix：依次尝试启动链的每一步。
 * - `argv` 可以是单条命令，也可以是按顺序执行的一组命令；
 * - `direct: true` 的步骤由宿主进程内 `execFile` 执行，其余走 DSH 子进程服务；
 * - 带 `bundleId` 的步骤必须通过「稳定期后进程仍存活」的复核才算成功，
 *   否则继续降级——对抗「命令退出码 0 但应用闪退」的假成功；
 * - `verified: true` 才算确认应用已启动；无 bundleId 的步骤返回 `unverifiable: true`。
 */
async function runLaunchChain(ctx, steps, cwd, { deadlineMs = OPEN_APP_CHAIN_BUDGET_MS } = {}) {
	const attempts = [];
	let lastError = null;
	const deadline = Date.now() + deadlineMs;
	for (const step of steps) {
		if (Date.now() >= deadline) { lastError = lastError ?? "启动链总预算耗尽"; break; }
		const commands = Array.isArray(step.argv[0]) ? step.argv : [step.argv];
		let accepted = true;
		for (const argv of commands) {
			const result = step.direct === true
				? await runOpenDirect(ctx, argv, cwd)
				: await runOpenCommand(ctx, argv, cwd);
			attempts.push({
				stage: step.stage,
				argv,
				via: step.direct === true ? "host" : "subprocess",
				ok: result.ok,
				error: result.ok ? null : result.error,
				// 退出码 0 也可能伴随警告，保留 stderr 便于判断系统是否真的受理了请求
				stderr: String(result.stderr ?? "").trim().slice(0, 300),
			});
			if (!result.ok) { lastError = describeStepFailure(step, result); accepted = false; break; }
		}
		if (!accepted) continue;
		if (step.bundleId === undefined || step.bundleId === null) {
			// 无法确定应用身份（未指定应用 / 读不到 bundle id）：只能以命令结果为准。
			return { stage: step.stage, error: null, attempts, verified: false, unverifiable: true };
		}
		const live = await waitForLiveApp(ctx, step.bundleId, step.verifyMs ?? launchVerifyMs(), step.settleMs ?? launchSettleMs());
		const last = attempts[attempts.length - 1];
		last.running = live.state === APP_RUNNING;
		last.state = live.state;
		if (live.pid !== undefined) last.pid = live.pid;
		if (live.state === APP_RUNNING) return { stage: step.stage, error: null, attempts, verified: true, pid: live.pid };
		lastError = `阶段 ${step.stage}：${String(live.reason ?? "应用没有启动")}`;
	}
	return { stage: null, error: lastError, attempts, verified: false };
}

/**
 * v0.22.0-fix：自研「用应用打开」启动链。
 * macOS 依次尝试：宿主进程内 `open -a <应用路径>` → 同一命令经 `launchctl asuser <uid>`
 * 放回用户 GUI 会话 → 子进程服务 `open -a` → `open -b <bundleId>` → `open -n -b` →
 * `open -a <应用名>` → osascript AppleEvent → 先激活应用再默认打开 → 默认打开。
 * 每一级都要通过「稳定期后进程仍存活」的复核才算成功，否则如实降级并保留原因。
 * 顺序依据实测：宿主进程内执行与 `launchctl asuser` 能真正拉起未运行的应用，
 * 而经 DSH 子进程服务投递的 `open` 会让应用闪注册后消失（命令却返回 0）。
 * Windows 的默认打开走系统关联，指定应用由宿主的注册应用服务处理。
 */
export async function openWithApplicationChain(ctx, target, application) {
	const cwd = dirname(target);
	const hasApplication = typeof application === "string" && application !== "";
	if (process.platform === "darwin") {
		const bundle = hasApplication ? await macBundleIdOf(ctx, application) : null;
		const uid = typeof process.getuid === "function" ? String(process.getuid()) : null;
		const steps = [];
		if (hasApplication) {
			const name = macApplicationName(application);
			// ① 宿主进程内直接 execFile（与官方实现同一路径）：实测能拉起未运行的应用
			steps.push({ stage: "direct", argv: [DARWIN_OPEN, "-a", application, target], bundleId: bundle, direct: true });
			// ② 同一命令经用户的 GUI 会话再发起一次：宿主若不在 Aqua 会话，
			//    直接 `open` 会「退出码 0 但什么也不发生」，`launchctl asuser` 可把命令放回用户会话。
			if (uid !== null) steps.push({ stage: "asuser", argv: [DARWIN_LAUNCHCTL, "asuser", uid, DARWIN_OPEN, "-a", application, target], bundleId: bundle, direct: true });
			// ③ 子进程服务路径：保留作为兜底（个别环境下它的可见性更好）
			steps.push({ stage: "path", argv: stripLaunchEnv([DARWIN_OPEN, "-a", application, target]), bundleId: bundle });
			if (bundle !== null) {
				// ④ bundle id：应用被移动或重命名后仍能命中
				steps.push({ stage: "bundle", argv: stripLaunchEnv([DARWIN_OPEN, "-b", bundle, target]), bundleId: bundle });
				// ⑤ 强制新实例：已运行实例不响应打开请求时的兜底
				steps.push({ stage: "new", argv: stripLaunchEnv([DARWIN_OPEN, "-n", "-b", bundle, target]), bundleId: bundle });
			}
			if (name !== "") steps.push({ stage: "name", argv: stripLaunchEnv([DARWIN_OPEN, "-a", name, target]), bundleId: bundle });
			// ⑥ AppleEvent 转发：绕过 LaunchServices，直接请目标应用自己打开文件（可能需要一次自动化授权）
			if (bundle !== null) {
				const script = `tell application id "${bundle}" to open POSIX file "${target.replace(/\\/gu, "\\\\").replace(/"/gu, '\\"')}"`;
				steps.push({ stage: "script", argv: stripLaunchEnv(["/usr/bin/osascript", "-e", script]), bundleId: bundle });
			}
			// ⑦ 先激活应用，再让系统按关联打开文件
			steps.push({ stage: "activate", argv: [stripLaunchEnv([DARWIN_OPEN, "-a", application]), stripLaunchEnv([DARWIN_OPEN, target])], bundleId: bundle });
		}
		steps.push({ stage: "default", argv: stripLaunchEnv([DARWIN_OPEN, target]), ...(bundle === null ? {} : { bundleId: bundle }) });
		let result = await runLaunchChain(ctx, steps, cwd);
		// 有些应用冷启动比逐级校验窗口慢，链尾再给一次稍长的复核机会（仍要求稳定期后进程存活）
		const lateMs = launchLateMs();
		if (!result.verified && bundle !== null && lateMs > 0) {
			const late = await waitForLiveApp(ctx, bundle, Math.min(lateMs, Math.max(600, launchVerifyMs())), Math.min(1500, launchSettleMs()));
			if (late.state === APP_RUNNING) result = { ...result, stage: `${result.stage ?? "default"}（延迟确认）`, verified: true, pid: late.pid };
		}
		await appendOpenTrace({
			at: new Date().toISOString(),
			platform: process.platform,
			target,
			application: application ?? null,
			bundle,
			settleMs: launchSettleMs(),
			stage: result.stage,
			verified: result.verified,
			pid: result.pid ?? null,
			error: result.error,
			attempts: result.attempts,
		});
		return result;
	}
	if (process.platform === "win32") {
		if (hasApplication) return { stage: null, error: "指定应用需要由宿主核验", verified: false };
		// 固定脚本通过环境变量接收文件路径，由系统文件关联决定用哪个应用打开。
		const systemRoot = process.env.SystemRoot || "C:\\Windows";
		const powershell = win32.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
		const script = [
			"$ErrorActionPreference = 'Stop'",
			"$info = New-Object System.Diagnostics.ProcessStartInfo",
			"$info.UseShellExecute = $true",
			"$info.FileName = $env:DSH_HUD_OPEN_TARGET",
			"[void][System.Diagnostics.Process]::Start($info)",
		].join("; ");
		const result = await runOpenDirect(ctx, [powershell, "-NoProfile", "-NonInteractive", "-Command", script], undefined,
			OPEN_APP_STEP_TIMEOUT_MS, { DSH_HUD_OPEN_TARGET: target });
		return { stage: result.ok ? "native" : null, error: result.error, verified: result.ok };
	}
	const result = await runLaunchChain(ctx, [{ stage: "xdg", argv: ["xdg-open", target], direct: true }], cwd);
	return { ...result, verified: result.stage !== null };
}
