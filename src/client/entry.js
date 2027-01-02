// dsh-awesome-hud — browser half（ModuleLoader bundle）
//
// 功能：
//   1. 会话头部「HUD面板」按钮（conversation.session.header.utilities，order 1，
//      放在「更多」右侧、底部边栏按钮左侧）。
//   2. 新建会话页（无会话 / 空白会话过渡态）：该页不渲染 session header，故经
//      shell.overlay 在右侧边栏按钮左侧提供悬浮「HUD面板」按钮；
//      该页恒从隐藏开始（内存态、不写 localStorage），点击后展开并让输入框等内容左移让位，
//      面板位置与已有会话完全一致（固定贴页面右侧）。
//   3. 悬浮 HUD 面板（shell.overlay）：单卡片分区样式（与实际设计稿一致：
//      整卡 + 细分隔线分区、实心色调徽章/芯片、灰底药丸计数、启停开关与 HUD 设置右栏同款）；
//      v0.20.0 起面板样式可切换（「HUD面板通用设置 → HUD 面板样式」，默认卡片样式）：
//      卡片样式保持圆角悬浮卡片；边栏样式改为通高贴边、透明底，与内容区之间用一条分隔线区分，
//      模块之间的分隔线左右各缩进 14px（模块内容与交互完全不变）；
//      新建会话页只展示该页有数据源的模块（会话 / 用量 / 便笺 / 待办 / MCP，
//      以及目标工作区确为 git 仓库时的 git）。
//   4. HUD 设置弹窗（会话模块右上角）：模块显隐、排列顺序、面板样式/侧位与用量模块内容，写入 host settings。
//   5. 「便笺」「待办」按工作区共享（v0.12.0 起）：同一工作区目录下的所有会话共用
//      一份内容（含便笺高度与待办顺序）；无 cwd 的会话降级为会话级隔离；
//      升级时按工作区做一次性归并迁移（旧会话级键保留，便于回滚）。
//   6. 面板开合状态按会话独立（v0.13.0 起）：各会话各自记忆，互不影响；
//      新建会话页恒从隐藏开始（只存内存态、不持久化）。
//      v0.15.3 起可见性改为派生：可见 = 会话展开记忆 && 右侧栏未展开；
//      侧栏开合只临时遮挡、不改写记忆，关闭侧栏后自然恢复（除非用户手动收起过 HUD）。
//   7. 全部图标经 host 资产路由 /awesome-hud/assets/<name>.svg 加载内联渲染；
//      单色图标注入 currentColor 以跟随主题。
//   8. v0.21.0：「便笺」新增弹窗编辑设置（默认关闭，开启后点击便笺条在弹窗中编辑、模块保持列表）；
//      「恢复默认设置」改为鼠标位置弹出三项菜单（全部 / 仅左栏 / 仅右栏，只改草稿）；
//      更新日志页最多保留最新 20 个版本；「用量模块折叠后展示信息」改用与官方一致的下拉菜单。
//   9. v0.21.2：上下文模块的「压缩」改为拆分按钮（文字区 │ 下拉图标），下拉菜单里的「交接」
//      由当前会话派 fork 子代理把交接文档写进工作区 docs/handoff/（静默完成，不回传主会话）；
//      HUD 设置左栏每张卡片新增「置顶」图钉（任一模块可置顶，同时只允许一个），置顶模块在
//      面板里固定显示在「会话」下方、最高 40vh、标题照常吸附；
//      「初始化仓库」成功后由宿主创建或补全工作区根的 .gitignore；
//      「使用说明」页改为「小标题 + 每条一行 名称：说明」（去掉了展示 / 功能 / 设置三分法），
//      用量模块末尾附两个关联插件的仓库地址。
//  10. v0.21.3：「产物」模块除主会话外，也收录本会话子会话写出的同类文件；
//      更新日志页左栏的当前版本号右侧加上与右栏一致的「最新 / Current」徽标。
//  11. v0.21.4：「MCP」模块每行的启停开关改用 HUD 设置右栏的同一个开关组件
//      （官方 Switch 优先，缺失时回退同几何的本地实现），旧的自定义开关样式已删除。
//  12. v0.21.5：「产物」模块也收录本会话用 present 交付的文件（工作区外路径仍不列入）。
//  13. v0.21.6：Git 模块变更文件与文件夹（暂存区与变更区）的右键菜单与「产物」模块对齐——
//      顶部仍是暂存 / 撤销 / 忽略，其后是添加至聊天、在文件管理器中显示与三项复制（图标同产物）；
//      文件夹行同样提供「添加至聊天」与三个复制项（官方 @ 引用支持目录）；
//      子目录会话按快照 prefix 换算工作区路径，绝对路径取快照 root，已删除 / 工作区外 / 无输入框置灰；
//      菜单按真实条目数夹取到视口、portal 到 body 渲染并按需滚动，不再被面板裁剪；
//      Git 文件树的折叠标记与模块标题的折叠标记同尺寸、同字形（16px 框、13px 字形）；
//      上下文模块的悬浮分段条由 3 段细化为 7 类（系统提示词、工具定义、用户消息、注入内容、
//      技能注入、助手消息、工具结果），五类消息按官方 messageTokens 等比缩放，未占用区仍是灰底。
//  14. v0.21.7：上下文明细修复——宿主 context/breakdown 的缓存键补上节点数与末尾序号，
//      修复「contentGeneration 不随追加递增」导致明细冻结在首次快照（技能注入虚高、助手与工具结果恒 0）；
//      逐节点按序号缓存估算结果，长会话每 4 秒轮询只补算新增节点；
//      估算逐条对齐官方 token-meter：推理块与文本块同价、工具参数按字符串长度、system 走纯文本口径；
//      gpt_imagegen 生成的图片纳入产物：扫描 tool/result 的完成文本（## result JSON 块），
//      经 callId 关联工具名后解析 filePath/filePaths，绝对路径按会话工作区归一，工作区外不列入。
window.__ModuleLoader__.load({
	id: "dsh-awesome-hud",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_dom = require("react-dom");
		// v0.18.1：菜单图标直接使用 DSH 官方图标包。该包是 Web 前端的平台 seed 模块
		// （与 react/react-dom 同一张表），因此无需新增依赖、资产或 inject 声明；
		// 极老版本没有这个 seed 时静默降级为内置资产图标，面板照常加载。
/* @include dsh-ui */
		// 布局推挤必须在同一提交内应用/清理（侧栏展开→面板卸载→同步移除正文留白），
		// 因此优先使用 useLayoutEffect；缺失时回退 useEffect，不引入额外依赖。
		const useLayoutEffect = typeof react.useLayoutEffect === "function" ? react.useLayoutEffect : react.useEffect;

/* @include settings-values */
		const NS = "awesomeHud";
		const PREFIX = "/awesome-hud/api";
		const ASSET_PATH = "/awesome-hud/assets";
		const HUD_OPEN_KEY = "dsh-awesome-hud:open";
		// v0.24.3：名称悬停框与面板外沿之间的视觉间隙（也作为实测失败时的兜底值）。
		const HUD_HOVERCARD_GAP = 10;
		// 悬停信息框在视口边缘保留的安全边距。
		const HUD_HOVERCARD_MARGIN = 8;
		// 产物与 Git 变更文件路径提示的悬停延迟（v0.25.1 统一为 0.2 秒）。
		const FILE_TIP_DELAY_MS = 200;
		// v0.25.1：指针离开热区或提示框后延迟收起，留出从热区移入提示框选取文字的时间（与官方 HoverCard 一致）。
		const HOVER_TIP_CLOSE_DELAY_MS = 200;
		/** 取消尚未到期的提示框延迟收起。 */
		function cancelHoverTipClose(timerRef, host) {
			if (timerRef.current !== null && timerRef.current !== undefined) {
				host.clearTimeout(timerRef.current);
				timerRef.current = null;
			}
		}
		/** 重新安排提示框延迟收起；到点关闭由调用方提供的 close 决定。 */
		function armHoverTipClose(timerRef, host, close) {
			cancelHoverTipClose(timerRef, host);
			timerRef.current = host.setTimeout(() => {
				timerRef.current = null;
				close();
			}, HOVER_TIP_CLOSE_DELAY_MS);
		}
		// v0.21.2：折叠/展开状态改为按会话保存；旧全局键只清理、不迁移。
		const FOLDS_STORAGE_KEY = "dsh-awesome-hud:folds:v2";
		const FOLDS_STORAGE_KEY_LEGACY = "dsh-awesome-hud:folds";
		/** 最多保留最近使用的会话数，超出按 LRU 淘汰，避免 localStorage 无限增长。 */
		const FOLDS_MAX_SESSIONS = 200;
		/** 可折叠模块的键（与模块 id 一致），用于校验与补齐。 */
		const FOLD_MODULE_KEYS = Object.freeze(["context", "usage", "git", "outputs", "subagents", "sidechat", "tasks", "plans", "note", "todo"]);
		const NOTES_STORAGE_KEY = "dsh-awesome-hud:notes";
		const TODOS_STORAGE_KEY = "dsh-awesome-hud:todos";
		// 便笺/待办按工作区共享（v0.12.0 起）；迁移标记键记录「已按工作区归并过」的路径。
		const WORKSPACE_MIGRATED_KEY = "dsh-awesome-hud:workspace-migrated";
		const WORKSPACE_MIGRATED_VERSION = 1;
		const CSS_TAG = "dsh-awesome-hud/client.css";
		const PANEL_WIDTH = 300;
		// v0.18.2：面板可展开的侧位与边距；「HUD 面板设置」localStorage 首帧镜像键。
		const HUD_PANEL_GAP = 8;
		// A 方案：卡片面板开合与官方会话面板一致的动画时长（ms）。
		const HUD_PANEL_ANIM_MS = 160;
		// v0.25.3：右侧面板打开时，根属性用于启用主会话正文的宽度守卫。
		// 值就是当前面板样式（card / sidebar），由注入的 CSS 分别给出对应上限。
		const HUD_WIDTH_GUARD_ATTR = "data-dsh-awesome-hud-width-guard";
		/** 右侧面板通过宿主预留让出的宽度：面板宽 + 侧距 + 40px 呼吸间距。 */
		function hudPanelReserveWidth(style = "card") {
			return PANEL_WIDTH + (style === "sidebar" ? 40 : HUD_PANEL_GAP + 40);
		}
		/**
		 * v0.25.3：右侧会话宽度守卫的两个边界。
		 * safeGap 额外留出宿主计算预留最大值时扣掉的 32px（两侧各 16px 内边距），
		 * 保证 --dsh-chat-end-reserve-max 不小于预留值，宿主不会撤掉右置 HUD 的让位。
		 * limitGap 再留 26px，使正文列左侧沟槽至少 58px，两侧宽度拖拽手柄都能保持 10px 可点击宽度。
		 */
		function hudWidthGuardGaps(style = "card") {
			const reserve = hudPanelReserveWidth(style);
			return { reserve, safeGap: reserve + 32, limitGap: reserve + 58 };
		}
		/**
		 * v0.25.3：右侧 HUD 有效正文宽度上限的样式规则。
		 * 只覆盖宿主解析后的有效宽度，不改写用户的 --dsh-chat-user-width 原始拖动偏好。
		 * 选择器限定主会话且宿主已发布现代宽度变量，旧版 DSH 不命中。
		 */
		function hudWidthGuardCss(style = "card") {
			const { safeGap, limitGap } = hudWidthGuardGaps(style);
			const scope = `html[${HUD_WIDTH_GUARD_ATTR}="${style}"] [data-conversation-content]:not([data-conversation-variant="embedded"])[style*="--dsh-conversation-column-width"][style*="--dsh-conversation-viewport-width"]`;
			return `${scope}{--dsh-chat-content-width-resolved:min(var(--dsh-chat-user-width,clamp(680px,calc(var(--dsh-conversation-column-width) * .64),880px)),max(640px,calc(var(--dsh-conversation-viewport-width) - ${limitGap}px)),max(0px,calc(var(--dsh-conversation-viewport-width) - ${safeGap}px)))!important}`;
		}
		/**
		 * v0.25.3：HUD 停靠期间压住官方「会话面板」的停靠探针。
		 * 官方面板默认记住开启状态；正文被拖宽时它因探针宽度为 0 而隐藏，但开启记忆仍为真。
		 * HUD 打开后会收窄正文并让出 348px，官方探针恰好得到 1px 停靠空间，随即自动停靠，
		 * 触发与 HUD 的互斥把刚打开的 HUD 隐藏。此规则只在 HUD 守卫启用时把探针宽度压为 0，
		 * HUD 主动让位给官方或关闭时会先清守卫，探针随即恢复。
		 */
		function hudWidthGuardProbeCss() {
			return `html[${HUD_WIDTH_GUARD_ATTR}] [data-session-panel-probe]{width:0!important;max-width:0!important}`;
		}
		// 左侧面板最近一次测量到的水平锚点（会话区左缘 + 8px）：缓存后重开面板不必等一帧再定位。
		let lastPanelLeft = HUD_PANEL_GAP;
		const PANEL_SETTINGS_KEY = "dsh-awesome-hud:panel";
		// 新建会话页几何：面板与已有会话完全一致（固定贴视口右侧、宽度 300、顶部同标题栏下沿）；
		// 新建页按钮位于右侧边栏按钮左侧；Windows 额外避开原生标题栏，全屏时取消该偏移。
		const HUD_NEW_SESSION_TOP = 52;
		const HUD_FLOAT_INSET = 12;
		const HUD_FLOAT_RIGHT = 72;
		/** 悬浮入口与右侧按钮簇的间距（与聊天页 utilities 的 gap 一致）。 */
		const HUD_FLOAT_GAP = 8;
		/** 右侧栏角落按钮的宽度（DSH 与 better-sidebar 的按钮均为 28px）。 */
		const HUD_FLOAT_SLOT_SIZE = 28;
		/** 便笺可保存的图片张数上限（与宿主 maxImagesPerMessage 的默认值一致）。 */
		const NOTE_MAX_IMAGES = 20;
		/**
		 * 输入框「从聊天创建便笺」快捷按钮与便笺模块之间的页面内请求队列。
		 * 按钮只产生一次性请求，真正的新建/持久化/打开编辑仍由唯一的 NoteModule 完成；
		 * 放在模块级使请求在 HUD 尚隐藏、NoteModule 尚未挂载时也能保留到面板打开。
		 */
		const composerNoteRequests = [];
		const composerNoteRequestListeners = new Set();
		let composerNoteRequestSeq = 0;
		const COMPOSER_NOTE_BUTTON_KEY = "dsh-awesome-hud:composer-note-button";
		const COMPOSER_NOTE_REQUEST_TIMEOUT_MS = 3000;
		// —— v0.23.0：「产物」模块新增手动添加 / 删除隐藏 ——
		/** 产物手动添加条目与隐藏表：均按会话存 localStorage。 */
		const OUTPUT_MANUAL_KEY = "dsh-awesome-hud:outputs-manual:v1";
		const OUTPUT_HIDDEN_KEY = "dsh-awesome-hud:outputs-hidden:v1";
		// v0.23.1：分支会话是否已从来源会话继承过产物手动/隐藏记录（一会话一条）。
		const OUTPUT_FORK_KEY = "dsh-awesome-hud:outputs-fork:v1";
		/**
		 * v0.23.0：产物列表的跨组件通知（设置保存、手动添加/移除后立即刷新）。
		 * 用集合保存所有已挂载视图的回调，而不是单槽 { current }：
		 * 单槽在面板卸载/重建的竞态里可能被置空，添加后只能等 5 秒轮询，表现为「没有马上展示」。
		 * 回调可接收一个可选的「乐观条目」：先插入列表顶部立即展示，随后的拉取再按 path 去重校准。
		 */
		const outputsRefreshHooks = new Set();
		/** 通知所有已挂载的产物视图刷新；单个回调异常不影响其它实例。 */
		function notifyOutputsChanged(entry = null) {
			for (const refreshHook of Array.from(outputsRefreshHooks)) {
				try { refreshHook(entry); } catch { /* 忽略单个视图的异常 */ }
			}
		}
		/**
		 * v0.23.0：把宿主解析结果转成产物列表条目（乐观插入用）。
		 * 字段与宿主 `outputs` 返回的 manual 条目保持一致，避免渲染时缺字段。
		 */
		function optimisticOutputEntry(resolved, fallbackPath) {
			const path = typeof resolved?.path === "string" && resolved.path !== "" ? resolved.path : fallbackPath;
			if (typeof path !== "string" || path === "") return null;
			const name = typeof resolved?.name === "string" && resolved.name !== "" ? resolved.name : path.split("/").pop() ?? path;
			return {
				path,
				name,
				dir: typeof resolved?.dir === "string" ? resolved.dir : "",
				absolutePath: typeof resolved?.absolutePath === "string" ? resolved.absolutePath : "",
				time: Number.isFinite(resolved?.mtime) ? resolved.mtime : Date.now(),
				manual: true,
				kind: "manual",
			};
		}
		/**
		 * v0.23.0：乐观插入——把条目插到列表顶部立即展示。
		 * 按 path 去重（已存在则原样返回，交给随后的拉取校准）；旧宿主/未就绪快照不插入。
		 */
		function withOptimisticOutput(prev, entry) {
			if (entry === null || typeof entry !== "object" || typeof entry.path !== "string") return prev;
			if (prev === null || prev.unsupported === true) return prev;
			const files = Array.isArray(prev.files) ? prev.files : [];
			if (files.some(file => file?.path === entry.path)) return prev;
			return { ...prev, files: [entry, ...files] };
		}
		/** v0.21.0：「恢复默认设置」三项菜单的宽度（文案较长，需比通用菜单宽）。 */
		const RESET_MENU_WIDTH = 248;
		/** v0.21.0：「更新日志」页最多保留/展示的版本数，更旧的记录从数据源删除。 */
		const CHANGELOG_MAX_VERSIONS = 20;
		const GIT_TREE_INDENT = 12;
		const GIT_FILES_TAB = "awesome-hud-git-files";
		const PLAN_TAB = "awesome-hud-plan";
		const NOTE_EDITOR_TAB = "awesome-hud-note-editor";
		// v0.23.3：便笺内的 `/` 技能菜单与 `@` 文件/会话引用菜单。
		/** 查询去抖：连续输入时只发最后一次候选请求。 */
		const NOTE_TRIGGER_DEBOUNCE_MS = 120;
		/** @ 菜单的候选数上限，避免工作区文件列表拖慢面板。 */
		const NOTE_TRIGGER_MAX_ITEMS = 300;
		/** 技能候选按会话缓存 60 秒，打开菜单不必每次都请求宿主。 */
		const NOTE_SKILL_CACHE_MS = 60000;

		/** Windows 原生标题栏占用的视口高度；跟随宿主变量，避免按钮与面板进入窗口控件区域。 */
		function hudChromeTop() {
			if (typeof document === "undefined") return 0;
			const root = document.documentElement;
			if (!root?.hasAttribute("data-windows-titlebar") || root.hasAttribute("data-fullscreen")) return 0;
			const style = window.getComputedStyle(root);
			const top = Number.parseFloat(style.getPropertyValue("--dsh-frame-chrome-top") || style.getPropertyValue("--dsh-windows-titlebar-height"));
			return Number.isFinite(top) && top >= 0 ? top : 40;
		}
		// 新建会话页可展示的模块白名单（其余模块在该页没有数据源，不占位）
		const NEW_SESSION_MODULE_KEYS = ["balance", "context", "git", "mcp", "note", "todo", "plugins"];
		const TURN_NAVIGATION_RIGHT_GAP = 12;
		const TURN_NAVIGATION_MIN_COLUMN_WIDTH = 720;
		// Mirrors rc.1 ConversationRoot's width resolver, but uses the HUD-reserved
		// body width so the host's drag preference remains valid while the panel is open.
		const HUD_CONTENT_WIDTH = "min(var(--dsh-chat-user-width, clamp(680px, calc(var(--dsh-awesome-hud-column-width) * .64), 920px)), max(640px, calc(var(--dsh-awesome-hud-column-width) - 176px)))";
		/**
		 * HUD 为面板让位时会改写会话正文容器的内联属性（v0.15.10 起集中登记）。
		 * v0.18.2：同时登记左右两侧的外边距——切换「面板展开位置」时，旧侧位由卸载
		 * 流程按原值还原，新侧位再写入，不会把上一次写入的 300px 当成宿主原值。
		 */
		const INLINE_PUSH_PROPS = ["margin-left", "margin-right", "--dsh-awesome-hud-column-width", "--dsh-chat-content-width", "--dsh-composer-card-max-width"];
		/**
		 * 让位时还要把「会话滚动容器」向面板的对侧补回面板宽度（见 pushScrollContainer）：
		 * 右侧面板补右缘、左侧面板补左缘，滚动条因此仍停在窗口右缘（macOS 覆盖式滚动条与
		 * 常驻滚动条都成立），而不是被正文收窄带到面板边缘。
		 */
		const SCROLL_PUSH_PROPS = ["margin-left", "margin-right", "padding-left", "padding-right"];
		/**
		 * v0.15.16：「轨迹」「统计」等视图把输入框改成绝对定位浮层（视图根节点带
		 * data-conversation-composer-overlay），宿主的 composerSeat 于是从 sticky 变成
		 * `position:absolute; left:0; right:var(--dsh-scrollbar-width)`。绝对定位的百分比/auto
		 * 尺寸按 **padding box** 解析，而 HUD 让位靠给滚动容器加 padding —— 对绝对定位
		 * 子元素无效，输入框仍横跨整窗并压到面板下方。这里按同一选择器补写对应侧收窄。
		 */
		const COMPOSER_OVERLAY_SELECTOR = "[data-conversation-composer-overlay]";
		/** 输入框座位被让位时改写的属性（只写 margin，保留宿主自己的 left/right 原值）。 */
		const COMPOSER_SEAT_PUSH_PROPS = ["margin-left", "margin-right"];
		/** 输入框座位（[data-composer-seat]）——宿主 ConversationRoot 渲染的 composer 容器。 */
		const COMPOSER_SEAT_SELECTOR = "[data-composer-seat]";
		/**
		 * 节点 → 属性 → 「插件首次改写前」的原值。WeakMap 跨面板挂载周期保留：
		 * 旧实现每次挂载都把当前值当原值，只要有一次卸载没跑完（宿主重建节点、
		 * 异常退出），快照就会把插件自己写的 300px 记成原值，此后每次卸载都写回
		 * 300px —— 正文永久变窄、右侧留下一条没有内容的空白带（v0.15.10 修复）。
		 */
		const inlinePushOriginals = new WeakMap();
		function rememberInlineOriginal(node, property) {
			if (node === null || node === undefined) return { property, value: "", priority: "" };
			let map = inlinePushOriginals.get(node);
			if (map === undefined) {
				map = new Map();
				inlinePushOriginals.set(node, map);
			}
			const known = map.get(property);
			if (known !== undefined) return known;
			const saved = {
				property,
				value: node.style.getPropertyValue(property),
				priority: node.style.getPropertyPriority(property),
			};
			map.set(property, saved);
			return saved;
		}
		/**
		 * 释放插件写过的内联推挤：按「属性 + 写入值」扫描当前所有正文容器，
		 * 而不是只认某个节点引用——宿主重建正文节点后旧引用已不在文档里，
		 * 只按引用复原会让新节点一直保留让位（实测：HUD 关闭后正文与输入框仍向右让位）。
		 * @param property 要释放的内联属性名。
		 * @param value 插件写入过的值；当前值不等于它的节点不动（宿主或他人改过）。
		 * @param skip 可选的跳过判定（例如官方会话面板正占用这份预留时不要动）。
		 */
		function releaseInlinePushOwned(property, value, skip, extra) {
			const nodes = new Set();
			if (typeof document !== "undefined" && typeof document.querySelectorAll === "function") {
				for (const node of document.querySelectorAll("[data-conversation-content]")) nodes.add(node);
			}
			// 显式节点：挂载时记下的引用（宿主重建前的那个节点，或测试替身）。
			if (extra !== null && extra !== undefined) nodes.add(extra);
			for (const node of nodes) {
				if (node === null || node === undefined || node.style === undefined) continue;
				if (typeof skip === "function" && skip(node)) continue;
				if (node.style.getPropertyValue(property) !== value) continue;
				const saved = inlinePushOriginals.get(node)?.get(property);
				if (saved === undefined || saved.value === "") node.style.removeProperty(property);
				else node.style.setProperty(property, saved.value, saved.priority);
			}
		}
		/** 把写入过的内联属性还原成首次改写前的值；当前值已被宿主或他人改过时不覆盖。 */
		function restoreInlinePush(node, writes) {
			if (node === null || node === undefined) return;
			for (const [property, value] of writes) {
				if (node.style.getPropertyValue(property) !== value) continue;
				const saved = rememberInlineOriginal(node, property);
				if (saved.value === "") node.style.removeProperty(property);
				else node.style.setProperty(property, saved.value, saved.priority);
			}
		}
		/**
		 * v0.16.1：解析「会话正文容器」（让位时要收窄的那个节点）。
		 *
		 * 旧实现直接用 `scrollEl.parentElement` 当正文容器，这在旧版 DSH 成立——
		 * 那时 [data-conversation-scroll] 是正文容器的**直接子元素**。DSH 0.2.2-rc.2 起，
		 * 宿主在两者之间插入了新的包装层（实测为 div.QwyHXq_layer + div[data-slot="conversation.hero.frame"]），
		 * parentElement 于是命中包装层，让位写到了错误的节点上：
		 * 正文/输入框都不左移、与 HUD 面板重叠，而滚动容器的右缘补偿却照常生效。
		 *
		 * 现在改为「向上找最近的 [data-conversation-content]」：
		 *   - 新版：命中真正的正文容器（滚动容器的祖先，中间隔几层都不影响）；
		 *   - 旧版：滚动容器的父节点本身就是正文容器，结果与旧实现一致（向后兼容）；
		 *   - 兜底：万一属性被改名，退回 parentElement，保持既有行为而不是完全不让位。
		 * @param scrollEl 会话滚动容器（[data-conversation-scroll]）。
		 * @returns 正文容器；滚动容器不存在时返回 null。
		 */
		function resolveConversationBody(scrollEl) {
			if (scrollEl === null || scrollEl === undefined) return null;
			if (typeof scrollEl.closest === "function") {
				const body = scrollEl.closest("[data-conversation-content]");
				if (body !== null && body !== undefined) return body;
			}
			return scrollEl.parentElement ?? null;
		}
		/**
		 * 给 HUD 面板让位时，正文容器被加了对应侧的外边距；滚动条是该容器的子元素
		 * （[data-conversation-scroll]）自己的，于是也被挤到面板边缘。这里把滚动容器向
		 * 面板的对侧补回面板宽度，并用等量 padding 守住内容宽度：
		 *   - 右侧面板：补右缘（margin-right 负值 / padding-right 正值），滚动条停在窗口最右侧；
		 *   - 左侧面板（v0.18.2）：补左缘（margin-left 负值 / padding-left 正值），滚动条仍在
		 *     窗口右侧（滚动条属于滚动容器，与占位侧无关），正文仍停在面板右侧不重叠。
		 * 不改变正文容器的既有变量与测量，也就不会挪动会话页右缘的「轮次导航」指示条。
		 * @param scrollEl 会话滚动容器（[data-conversation-scroll]）。
		 * @param side 面板侧位（"left" | "right"），缺省按右侧（历史行为）。
		 * @returns 本次写入的「属性 → 值」；调用方登记到 pushWrites，卸载时按归属还原。
		 */
		function pushScrollContainer(scrollEl, side = "right") {
			const writes = new Map();
			if (scrollEl === null || scrollEl === undefined || !scrollEl.style) return writes;
			for (const property of SCROLL_PUSH_PROPS) rememberInlineOriginal(scrollEl, property);
			const margin = `${-PANEL_WIDTH}px`;
			const padding = `${PANEL_WIDTH}px`;
			const marginProp = side === "left" ? "margin-left" : "margin-right";
			const paddingProp = side === "left" ? "padding-left" : "padding-right";
			if (scrollEl.style.getPropertyValue(marginProp) !== margin) scrollEl.style.setProperty(marginProp, margin);
			if (scrollEl.style.getPropertyValue(paddingProp) !== padding) scrollEl.style.setProperty(paddingProp, padding);
			writes.set(marginProp, margin);
			writes.set(paddingProp, padding);
			return writes;
		}
		/**
		 * v0.15.16：给「输入框浮层视图」的 composer 座位补写面板侧收窄。
		 *
		 * 背景：常规对话视图的 composerSeat 是文档流内的 sticky 元素，宽度受滚动容器的
		 * padding 约束，HUD 让位天然生效。但「轨迹」「统计」等视图的根节点带
		 * `data-conversation-composer-overlay`，宿主的规则把座位改成
		 * `position:absolute; left:0; right:var(--dsh-scrollbar-width); bottom:0`：
		 * 绝对定位元素按 padding box 解析，滚动容器的 padding 完全不起作用，于是
		 * 座位宽度仍是「窗口宽 − 滚动条」，而滚动容器又被 HUD 拉回窗口边缘 ——
		 * 输入框实打实地横跨到面板下方。
		 *
		 * 修复：只在该浮层视图存在时，给座位写面板侧的 `margin`（300px）。绝对定位元素同时
		 * 指定 left/right 时，margin 直接参与可用宽度计算，能精确减掉面板宽度；不覆写宿主的
		 * `left/right`，保留它自己的滚动条补偿，也避免与宿主后续版本改动打架。
		 * 常规对话视图（无该属性）一律不写，避免与 sticky 布局叠加造成双重收窄。
		 * @param scrollEl 会话滚动容器（[data-conversation-scroll]）。
		 * @param side 面板侧位（"left" | "right"），缺省按右侧（历史行为）。
		 * @param style 面板样式（"card" | "sidebar"），缺省卡片样式。
		 * @returns 本次写入的「属性 → 值」；调用方登记到 pushWrites，卸载时按归属还原。
		 */
		function pushComposerSeat(scrollEl, side = "right", style = "card") {
			const writes = new Map();
			if (scrollEl === null || scrollEl === undefined || typeof scrollEl.querySelector !== "function") return writes;
			// v0.20.1：边栏样式下滚动容器没有「补回窗口右缘」的负 margin/padding，正文右缘本身
			// 已停在分隔线处；座位若再加 300px margin 会被二次收窄（输入框明显偏窄）。
			if (style === "sidebar") return writes;
			// 只有「输入框浮层」视图才需要：常规对话视图的 sticky 座位已由滚动容器 padding 收窄。
			if (scrollEl.querySelector(COMPOSER_OVERLAY_SELECTOR) === null) return writes;
			const seat = scrollEl.querySelector(COMPOSER_SEAT_SELECTOR);
			if (seat === null || seat === undefined || !seat.style) return writes;
			for (const property of COMPOSER_SEAT_PUSH_PROPS) rememberInlineOriginal(seat, property);
			const margin = `${PANEL_WIDTH}px`;
			const prop = side === "left" ? "margin-left" : "margin-right";
			if (seat.style.getPropertyValue(prop) !== margin) seat.style.setProperty(prop, margin);
			writes.set(prop, margin);
			return writes;
		}
		// 菜单可隐藏的模块（会话模块恒展示）
/* @include settings-keys */

		// 输入法选词期间的 Enter / Escape 属于候选窗口，不能触发 HUD 的提交或取消操作。
		// 同时记录输入控件的 composition 状态，兼容 React 包装事件和缺少 isComposing 的环境。
		const composingInputs = new WeakSet();
		const IME_INPUT_PROPS = {
			onCompositionStart: (event) => { composingInputs.add(event.currentTarget); },
			onCompositionEnd: (event) => { composingInputs.delete(event.currentTarget); },
			onBlur: (event) => { composingInputs.delete(event.currentTarget); },
		};
		function isImeComposing(event) {
			const nativeEvent = event.nativeEvent;
			// 229 是旧式 IME 键码；compositionend 先于确认键 keydown 时仍需忽略该确认键。
			return event.isComposing === true || nativeEvent?.isComposing === true
				|| event.keyCode === 229 || nativeEvent?.keyCode === 229
				|| composingInputs.has(event.target);
		}

/* @include locales */
		// 默认应用能力的解析结果（df:* / can:*）：只作内部排查记录，不在界面上展示。
		let officialDesktopDiag = "df:?";

		/**
		 * v0.24.4：DSH 0.3.0 把「默认应用」能力从 remote.session 迁到 remote.desktopFiles
		 * （canOpen / applications / open），旧接口已移除，导致 Git 菜单只剩通用文案、产物模块整组入口消失。
		 * 这里按「新接口优先、旧接口兜底」解析，桌面端与 web 端、升级前后的宿主都走同一套调用点。
		 */
		function officialDesktopFilesOf(ctx) {
			// 官方客户端是在 inject 里按「点号服务名」声明的（remote.desktopFiles），
			// 因此优先用点号名解析，再退到聚合命名空间与直接挂载。
			const lookups = [
				["dot", () => ctx.get?.("remote.desktopFiles")],
				["ns", () => ctx.get?.("remote")?.desktopFiles],
				["bare", () => ctx.get?.("desktopFiles")],
				["prop", () => ctx.remote?.desktopFiles],
			];
			for (const [tag, lookup] of lookups) {
				try {
					const files = lookup();
					if (files !== null && files !== undefined
						&& typeof files.open === "function" && typeof files.applications === "function") { officialDesktopDiag = `df:${tag}`; return files; }
				} catch { /* 服务未就绪：试下一个取法 */ }
			}
			officialDesktopDiag = "df:missing";
			return null;
		}
		/** 桌面应用能力探测：新接口 canOpen()，旧接口 canOpenWorkspacePath()。失败一律按不可用处理。 */
		async function officialCanOpenWithApplication(ctx) {
			const files = officialDesktopFilesOf(ctx);
			if (files !== null) {
				try {
					const result = await files.canOpen();
					officialDesktopDiag = `can:${result?.ok === true ? String(result.value) : "notok"}`;
					return result?.ok === true && result.value === true;
				} catch { officialDesktopDiag = "can:throw"; return false; }
			}
			const session = officialSessionOf(ctx);
			if (session === null || typeof session.canOpenWorkspacePath !== "function") return false;
			try {
				const result = await session.canOpenWorkspacePath();
				return result?.ok === true && result.value === true;
			} catch { return false; }
		}
		/**
		 * 文件当前的关联应用列表（每项含 id / name / default / icon）。
		 * 宿主不支持或查询失败返回 null，调用方保留通用文案而不是报错。
		 */
		async function officialApplicationsOf(ctx, absolutePath) {
			const target = typeof absolutePath === "string" ? absolutePath : "";
			if (target === "") return null;
			const files = officialDesktopFilesOf(ctx);
			if (files !== null) {
				try {
					const result = await files.applications({ path: target });
					return result?.ok === true && Array.isArray(result.value) ? result.value : null;
				} catch { return null; }
			}
			const session = officialSessionOf(ctx);
			if (session === null || typeof session.workspacePathApplications !== "function") return null;
			try {
				const result = await session.workspacePathApplications({ path: target });
				return result?.ok === true && Array.isArray(result.value) ? result.value : null;
			} catch { return null; }
		}
		/**
		 * 交给桌面「打开 / 定位」一个绝对路径。
		 * 新接口 desktopFiles.open({ path, action, application })，旧接口 openWorkspacePath({ path, application })。
		 * 统一返回 { ok } 形状，调用方只需判断 ok。
		 */
		function officialRequestPathAction(ctx, target, options = {}) {
			const path = typeof target === "string" ? target : "";
			if (path === "") return Promise.resolve({ ok: false });
			const { action, application } = options;
			const files = officialDesktopFilesOf(ctx);
			if (files !== null) {
				const request = action === "reveal" ? { path, action } : { path, ...(application === undefined ? {} : { application }) };
				return Promise.resolve()
					.then(() => files.open(request))
					.then((result) => (result === null || result === undefined ? { ok: true } : result), (error) => ({ ok: false, error }));
			}
			const session = officialSessionOf(ctx);
			if (session === null) return Promise.resolve({ ok: false });
			const payload = application === undefined
				? (action === "reveal" ? { path, action: "reveal" } : { path })
				: { path, application };
			return Promise.resolve()
				.then(() => session.openWorkspacePath(payload))
				.then((result) => (result === null || result === undefined ? { ok: true } : result), (error) => ({ ok: false, error }));
		}

		/**
		 * v0.22.0：用指定应用（或系统默认应用）打开产物的请求逻辑
		 *
		 * 宿主路由 `workspace/open-file` 负责「宿主进程内执行 → launchctl asuser → 子进程服务 → 官方兜底」
		 * 的逐级降级，并以「稳定期后进程仍存活」判定成功，应用未启动时也能被拉起，失败还能带回原因。
		 * 宿主未重启、路由不存在（unknown method）时回落官方 remote，保持升级前后的行为连续。
		 * 25 秒看门狗兜住「请求挂起」，避免用户面对「点了没反应」。
		 */
		function requestOpenWithApplication(deps, file, applicationId) {
			const application = typeof applicationId === "string" && applicationId !== "" ? applicationId : undefined;
			const path = typeof file?.path === "string" ? file.path : "";
			const fail = (error) => deps.toast(deps.interpolate(deps.t("outputsOpenAppFailed"), { detail: error?.message ?? String(error) }), "error");
			if (path === "") {
				fail(new Error(deps.t("outputsAbsolutePathUnavailable")));
				return Promise.resolve();
			}
			let timer = undefined;
			const watchdog = new Promise((resolve, reject) => {
				timer = window.setTimeout(() => {
					const timeout = new Error(deps.t("outputsOpenAppTimeout"));
					timeout.code = "timeout";
					reject(timeout);
				}, deps.timeoutMs);
			});
			const request = deps.call("workspace/open-file", {
				sessionId: deps.sessionId,
				cwd: deps.cwd,
				...(deps.workspaceId ? { workspaceId: deps.workspaceId } : {}),
				path,
				...(application === undefined ? {} : { application }),
			});
			return Promise.race([request, watchdog]).then(() => undefined, (error) => {
				// 旧宿主没有这条路由：退回官方接口。
				if (/unknown method/i.test(String(error?.message ?? error))) {
					const absolute = typeof file?.absolutePath === "string" ? file.absolutePath : "";
					if (absolute === "") { fail(new Error(deps.t("outputsAbsolutePathUnavailable"))); return undefined; }
					// 官方接口（desktopFiles 优先、旧 remote.session 兜底）：桌面端与 web 端同一套。
					return officialRequestPathAction(deps.ctx, absolute, { application })
						.then((result) => { if (result?.ok === false) fail(new Error(deps.t("outputsOpenAppUnavailable"))); }, fail);
				}
				// 超时本身就是完整提示，不再套「无法打开该文件：」前缀。
				if (error?.code === "timeout") { deps.toast(error.message, "error"); return undefined; }
				fail(error);
				return undefined;
			}).finally(() => { window.clearTimeout(timer); });
		}

		/** v0.22.0：Git 文件「默认应用打开」复用产物同一宿主路由，看门狗时长保持一致。 */
		const GIT_OPEN_TIMEOUT_MS = 25000;

		/** 读取模块设置（GET）。 */
		function getSettings() {
			return fetch(`${PREFIX}/settings`).then(async (response) => {
				const body = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
				if (!response.ok || body.ok !== true) throw new Error(typeof body.error === "string" ? body.error : `HTTP ${response.status}`);
				return body;
			});
		}

		// —— 图标：host 资产文本 + 内联渲染（单色注入 currentColor 跟随主题）——
		const ICON_CACHE = {};
		// 会话统计/Token 用量使用 DSH 官方 StatsPills 同款图标（regular / stroke-width 1）。
		// 内联而不是新增资产路由：这两个图标随本次客户端改动立即生效，旧 host 也不会 404。
		const INLINE_ICONS = Object.freeze({
			// v0.21.2：设置左栏的「置顶」图钉——内联优先，不占资产路由，旧 host 也不会 404。
			pin: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><path d="M8 2h8v2h-2v6l3 3v2H7v-2l3-3V4H8z" fill="currentColor"></path><path d="M11 15h2v7h-2z" fill="currentColor"></path></svg>`,
			// v0.21.7（issue #3）：git 错误终态「重试」按钮的刷新图标——内联，不占资产白名单，旧 host 也不 404。
			refresh: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M13.65 6.5A6 6 0 1 0 12.4 10.9"></path><path d="M13.9 2.3V6.6H9.6"></path></svg>`,
			gauge: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1"><path d="M3.4041 13.096C2.49514 12.187 1.87614 11.0288 1.62537 9.76798C1.37459 8.50716 1.50331 7.20028 1.99525 6.01261C2.48719 4.82494 3.32025 3.80981 4.3891 3.09557C5.45795 2.38134 6.71458 2.00008 8.0001 2C9.28563 2.00008 10.5423 2.38134 11.6111 3.09557C12.68 3.80981 13.513 4.82494 14.005 6.01261C14.4969 7.20028 14.6256 8.50716 14.3748 9.76798C14.1241 11.0288 13.5051 12.187 12.5961 13.096" stroke="currentColor"></path><path d="M8 8.49994L11.6114 4.88855" stroke="currentColor"></path><path d="M8 9.75C8.69036 9.75 9.25 9.19036 9.25 8.5C9.25 7.80964 8.69036 7.25 8 7.25C7.30964 7.25 6.75 7.80964 6.75 8.5C6.75 9.19036 7.30964 9.75 8 9.75Z" fill="currentColor"></path></svg>`,
			database: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1"><path d="M13.1967 5.1869C13.7232 4.77378 14.0003 4.30517 14.0001 3.82819C14.0003 3.3512 13.7232 2.88259 13.1967 2.46947C12.6702 2.05635 11.9128 1.71328 11.0006 1.47475C10.0885 1.23621 9.05371 1.11062 8.00039 1.1106C6.94707 1.11057 5.9123 1.23612 5.00009 1.47461C4.08742 1.71301 3.32948 2.05604 2.80249 2.46919C2.2755 2.88235 1.99805 3.35106 1.99805 3.82819C1.99805 4.30531 2.2755 4.77402 2.80249 5.18718C3.32948 5.60033 4.08742 5.94336 5.00009 6.18176C5.9123 6.42025 6.94707 6.5458 8.00039 6.54578C9.05371 6.54575 10.0885 6.42016 11.0006 6.18163C11.9128 5.94309 12.6702 5.60002 13.1967 5.1869Z" stroke="currentColor"></path><path d="M2 3.80371V11.7848" stroke="currentColor"></path><path d="M14 3.80371V11.7848" stroke="currentColor"></path><path d="M2 7.81396C2 8.60524 2.63214 9.36411 3.75736 9.92363C4.88258 10.4832 6.4087 10.7975 8 10.7975C9.5913 10.7975 11.1174 10.4832 12.2426 9.92363C13.3679 9.36411 14 8.60524 14 7.81396" stroke="currentColor"></path><path d="M2 11.7847C2 12.6081 2.63214 13.3977 3.75736 13.98C4.88258 14.5622 6.4087 14.8893 8 14.8893C9.5913 14.8893 11.1174 14.5622 12.2426 13.98C13.3679 13.3977 14 12.6081 14 11.7847" stroke="currentColor"></path></svg>`,
			"plugin-update": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1"><path vector-effect="non-scaling-stroke" d="M14.5001 8C14.5 9.28552 14.1188 10.5422 13.4045 11.611C12.6903 12.6799 11.6752 13.5129 10.4875 14.0049C9.29982 14.4968 7.99295 14.6255 6.73212 14.3747C5.4713 14.124 4.31314 13.505 3.4041 12.596C2.49514 11.687 1.87614 10.5288 1.62537 9.26798C1.37459 8.00716 1.50331 6.70028 1.99525 5.51261C2.48719 4.32494 3.32025 3.30981 4.3891 2.59557C5.45795 1.88134 6.71458 1.50008 8.0001 1.5C9.9001 1.5 11.7001 2.3 13.0001 3.6L14.5001 5.1" stroke="currentColor"></path><path vector-effect="non-scaling-stroke" d="M14.4999 1.5V5.1H10.8999" stroke="currentColor"></path></svg>`,
			// 会话与团队图标取自 dsh-builtin，保留 SVG 的 currentColor 以跟随界面配色。
			"ic-queue-outline-14": `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7.00049 0.199829C3.24488 0.199829 0.199952 3.24408 0.199707 6.99963C0.199707 8.0414 0.434087 9.03061 0.854004 9.91467L1.11279 10.4576L2.19775 9.94202L1.94092 9.39905L1.81787 9.12268C1.5498 8.46885 1.40186 7.75171 1.40186 6.99963C1.4021 3.90808 3.90888 1.40198 7.00049 1.40198C10.0919 1.40219 12.5979 3.90821 12.5981 6.99963C12.5981 10.0913 10.0921 12.5981 7.00049 12.5983C6.36734 12.5983 5.90348 12.5535 5.49268 12.4401C5.08803 12.3283 4.7041 12.1414 4.24463 11.8209C3.57111 11.3511 2.60588 11.1855 1.81006 11.6881L1.79736 11.6959L1.78467 11.7047L1.25537 12.0778L1.65381 13.2672L2.46045 12.6989C2.75029 12.5214 3.18004 12.5442 3.55615 12.8063C4.10063 13.1861 4.60863 13.4423 5.17334 13.5983C5.73194 13.7525 6.31665 13.8004 7.00049 13.8004C10.7561 13.8002 13.8003 10.7553 13.8003 6.99963C13.8 3.24421 10.7559 0.200041 7.00049 0.199829ZM3.81201 7.47327V8.67542H7.11572V7.47327H3.81201ZM3.81201 6.34924H10.2173V5.14709H3.81201V6.34924Z" fill="currentColor" /></svg>`,
			"ic-agents-outline-medium": `<svg width="16" height="16" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect vector-effect="non-scaling-stroke" x="2.6" y="3.35" width="7.6" height="5.4" rx="1.8" stroke="currentColor"></rect><path vector-effect="non-scaling-stroke" d="M6.4 3.35V1.85" stroke="currentColor"></path><circle cx="5.05" cy="6.05" r="0.65" fill="currentColor"></circle><circle cx="7.75" cy="6.05" r="0.65" fill="currentColor"></circle><path vector-effect="non-scaling-stroke" d="M2.15 13.85C2.15 11.45 4 10.45 6.4 10.45C8.8 10.45 10.65 11.45 10.65 13.85" stroke="currentColor"></path><path vector-effect="non-scaling-stroke" d="M11.95 4.45H12.15C12.9 4.45 13.4 4.95 13.4 5.7V7.5C13.4 8.25 12.9 8.75 12.15 8.75H11.95" stroke="currentColor"></path><path vector-effect="non-scaling-stroke" d="M11.9 10.95C13.05 11.3 13.8 12.2 13.85 13.85" stroke="currentColor"></path></svg>`,
		});
		function iconKey(name, keepColors) { return `${name}|${keepColors ? 1 : 0}`; }
		/**
		 * v0.20.1：资产不可用时的内联兜底图标（只在 fetch 失败时使用，优先级低于宿主资产）。
		 * 「更新日志」标签图标正式来源是 assets/icons/changelog.svg；旧宿主尚未放行白名单时
		 * 该文件会 404，这里用同一路径渲染，刷新页面即可看到图标，重启 DSH 后自动回到资产来源。
		 */
		const FALLBACK_ICONS = Object.freeze({
			// 侧边对话模块标题图标：官方侧边对话使用的 queue-outline 图标（气泡与两条文字线，与 assets/icons/sidechat.svg 同形，旧宿主白名单 404 时兜底）。
			sidechat: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1"><path vector-effect="non-scaling-stroke" d="M5 6.75H11" stroke="currentColor"></path><path vector-effect="non-scaling-stroke" d="M5 9H8" stroke="currentColor"></path><path vector-effect="non-scaling-stroke" d="M2.37067 11.2497C1.5872 9.89252 1.32042 8.29798 1.61945 6.7597C1.91847 5.22141 2.76317 3.84293 3.99801 2.87809C5.23285 1.91325 6.7747 1.427 8.33964 1.50888C9.90458 1.59076 11.3873 2.23526 12.5147 3.32369C13.6422 4.41232 14.3384 5.8717 14.4751 7.43304C14.6118 8.99438 14.1797 10.5525 13.2585 11.8205C12.3372 13.0885 10.9889 13.9809 9.4617 14.3334C8.18666 14.6277 6.8587 14.529 5.64964 14.0601C5.17095 13.8745 4.76937 13.4929 4.26509 13.3963C3.67389 13.2832 2.95232 13.5595 2.0377 14.3334" stroke="currentColor"></path></svg>`,
			changelog: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="none"><path d="M829.952 65.536H196.608c-60.928 0-116.224 51.2-116.224 112.128v668.672c0 58.88 49.152 112.128 116.224 112.128h633.344c62.976 0 116.224-49.152 116.224-112.128V177.664c0-55.296-65.024-112.128-116.224-112.128z m58.88 780.8c0 31.232-25.6 55.296-56.832 55.296H204.288c-31.232 0-56.832-25.6-56.832-55.296V183.296c0-31.232 25.6-56.832 56.832-56.832H312.32v391.68l116.224-112.128 116.224 112.128V126.464h289.28c31.232 0 56.832 25.6 56.832 55.296v665.088h-2.048z" fill="currentColor"></path></svg>`,
			// v0.21.1：「添加至 .gitignore」图标（旧宿主未放行白名单时兜底）。
			ignore: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="none"><path d="M815.9 253.1c0-11.6-4.4-23.1-13.1-31.8-17.5-17.5-46.1-17.5-63.6 0L218.4 742.1c-8.7 8.7-13.1 20.3-13.1 31.8s4.3 23 13.1 31.8c17.5 17.5 46.1 17.5 63.6 0l520.8-520.8c8.7-8.7 13.1-20.3 13.1-31.8z" fill="currentColor"></path><path d="M512 136.3c50.7 0 99.9 9.9 146.2 29.5 44.7 18.9 84.9 46 119.5 80.6 34.5 34.5 61.6 74.7 80.6 119.5 19.6 46.3 29.5 95.5 29.5 146.2s-9.9 99.9-29.5 146.2c-18.9 44.7-46 84.9-80.6 119.5-34.5 34.5-74.7 61.6-119.5 80.6-46.3 19.6-95.5 29.5-146.2 29.5s-99.9-9.9-146.2-29.5c-44.7-18.9-84.9-46-119.4-80.6-34.5-34.5-61.6-74.7-80.6-119.5-19.6-46.3-29.5-95.5-29.5-146.2s9.9-99.9 29.5-146.2c18.9-44.7 46-84.9 80.6-119.5 34.5-34.5 74.7-61.6 119.4-80.6 46.3-19.6 95.5-29.5 146.2-29.5m0-70C265.9 66.3 66.3 265.9 66.3 512S265.9 957.7 512 957.7 957.7 758.1 957.7 512 758.1 66.3 512 66.3z" fill="currentColor"></path></svg>`,
		});
		function adaptIcon(text, keepColors) {
			let out = text;
			if (!keepColors) {
				out = out
					.replace(/fill="#(?:000000|2c2c2c|1f1f1f|333333)"/gi, 'fill="currentColor"')
					.replace(/stroke="#(?:000000|2c2c2c|1f1f1f|333333)"/gi, 'stroke="currentColor"');
			}
			return out
				.replace(/\swidth="[0-9.]+"/, "")
				.replace(/\sheight="[0-9.]+"/, "")
				.replace("<svg ", '<svg width="16" height="16" style="display:block;width:16px;height:16px" ');
		}
		function loadIcon(name, keepColors) {
			const key = iconKey(name, keepColors);
			if (ICON_CACHE[key] === undefined) {
				if (INLINE_ICONS[name] !== undefined) {
					ICON_CACHE[key] = Promise.resolve(adaptIcon(INLINE_ICONS[name], keepColors));
				} else {
					ICON_CACHE[key] = fetch(`${hostBase()}${ASSET_PATH}/${name}.svg`).then((response) => {
						if (!response.ok) throw new Error(`icon ${name}: HTTP ${response.status}`);
						return response.text();
					}).then((text) => adaptIcon(text, keepColors))
						// v0.20.1：资产 404（旧宿主未放行白名单）时回退到内联同款图标；没有兜底的图标仍按原样报错。
						.catch((error) => {
							const fallback = FALLBACK_ICONS[name];
							if (fallback === undefined) throw error;
							return adaptIcon(fallback, keepColors);
						});
				}
			}
			return ICON_CACHE[key];
		}
		/** 16px 内联图标。 */
		function Icon(props) {
			const svgSize = props.size ?? 16;
			const [svg, setSvg] = react.useState("");
			react.useEffect(() => {
				let alive = true;
				loadIcon(props.name, props.keepColors ?? false).then((text) => { if (alive) setSvg(text); }).catch(() => { /* 加载失败静默占位 */ });
				return () => { alive = false; };
			}, [props.name, props.keepColors]);
			return react.createElement("span", {
				className: "hud-icon",
				"aria-hidden": "true",
				"data-size": svgSize === 16 ? undefined : svgSize,
				// v0.22.0：默认颜色改由 CSS 的 .hud-icon 决定，显式 color 才写内联样式；
				// 这样按钮上的语义色（data-tone）能通过 color:inherit 传到 svg.currentColor。
				style: { width: svgSize, height: svgSize, display: "inline-flex", flex: "none", ...(props.color === undefined ? {} : { color: props.color }) },
				dangerouslySetInnerHTML: svg === "" ? undefined : { __html: svg },
			});
		}

		/** 官方图标（默认 14px）：颜色跟随 currentColor，seed 缺失时返回 null 交给调用方回退。 */
		function OfficialIcon(props) {
			const Component = officialIcon(props.name);
			if (Component === null) return null;
			const iconSize = props.size ?? 14;
			return react.createElement("span", {
				className: props.className === undefined ? "hud-icon hud-official-icon" : `hud-icon hud-official-icon ${props.className}`,
				"aria-hidden": "true",
				style: { width: iconSize, height: iconSize, display: "inline-flex", flex: "none", color: props.color ?? "var(--dsw-alias-label-secondary)" },
			}, react.createElement(Component, { size: iconSize }));
		}

		/**
		 * 应用图标（v0.22.0）：宿主返回的关联应用图标是 data URL。
		 * 与官方 `ContextMenuApplicationIcon` 同形：图片失败时回退到官方打开图标，
		 * 因此坏图标不会留出空白，也不需要额外请求。
		 */
		function MenuAppIcon(props) {
			const [failed, setFailed] = react.useState(false);
			if (props.src !== undefined && props.src !== null && props.src !== "" && !failed) {
				return react.createElement("img", {
					className: "hud-menu-app-icon",
					src: props.src,
					width: 14,
					height: 14,
					alt: "",
					draggable: false,
					onError: () => setFailed(true),
				});
			}
			return react.createElement(OfficialIcon, { name: "IconRightUpOutlineRegular", size: 14 });
		}

		/** 菜单行图标：优先官方图标，缺失时回退到内置资产图标（仍缺失则不渲染）。 */
		function MenuIcon(props) {
			// v0.22.0：关联应用图标（data URL）优先，失败自动回退到官方打开图标。
			if (props.src !== undefined) return react.createElement(MenuAppIcon, { src: props.src });
			if (officialIcon(props.official) !== null) return react.createElement(OfficialIcon, { name: props.official, size: 14 });
			return props.asset === undefined ? null : react.createElement(Icon, { name: props.asset, size: 14 });
		}

		// —— 通用上下文菜单（v0.18.1）——
		// 菜单固定宽度与行高：与既有 .hud-git-menu 视觉一致，仅用于视口夹取的尺寸估算。
		const HUD_MENU_WIDTH = 200;
		const HUD_MENU_ITEM_HEIGHT = 29;
		const HUD_MENU_DIVIDER_HEIGHT = 9;
		const HUD_MENU_PADDING = 12;
		const HUD_MENU_MARGIN = 8;
		// v0.22.1：Git 菜单比通用菜单宽一些，容纳「用 <应用名> 打开」这类长文案。
		const GIT_MENU_WIDTH = 250;

		/** 视口尺寸：测试环境没有 window.innerWidth 时返回 0（不夹取，仅用原始坐标）。 */
		function viewportSize() {
			const width = Number(globalThis.innerWidth) || Number(globalThis.window?.innerWidth) || 0;
			const height = Number(globalThis.innerHeight) || Number(globalThis.window?.innerHeight) || 0;
			return { width, height };
		}

		/** 把菜单左上角夹取到视口内（四周 8px 边距）。v0.21.0：支持自定义菜单宽度（默认 200）。 */
		function clampMenuPosition(x, y, itemCount, dividerCount, menuWidth) {
			const { width, height } = viewportSize();
			const estimatedHeight = HUD_MENU_PADDING + itemCount * HUD_MENU_ITEM_HEIGHT + dividerCount * HUD_MENU_DIVIDER_HEIGHT;
			const cardWidth = Number.isFinite(menuWidth) && menuWidth > 0 ? menuWidth : HUD_MENU_WIDTH;
			const left = Number.isFinite(x) ? x : 0;
			const top = Number.isFinite(y) ? y : 0;
			return {
				left: width > 0 ? Math.max(HUD_MENU_MARGIN, Math.min(left, width - cardWidth - HUD_MENU_MARGIN)) : left,
				top: height > 0 ? Math.max(HUD_MENU_MARGIN, Math.min(top, height - estimatedHeight - HUD_MENU_MARGIN)) : top,
			};
		}

		/**
		 * 菜单锚点：优先鼠标位置；键盘触发（clientX/Y 为 0）时退到元素左下角。
		 * 测试里的事件对象可能没有 currentTarget，因此全程做可选调用。
		 */
		function menuAnchorFrom(event) {
			const rect = typeof event?.currentTarget?.getBoundingClientRect === "function" ? event.currentTarget.getBoundingClientRect() : null;
			const pointerX = typeof event?.clientX === "number" && event.clientX > 0 ? event.clientX : null;
			const pointerY = typeof event?.clientY === "number" && event.clientY > 0 ? event.clientY : null;
			return {
				x: pointerX ?? (rect === null ? HUD_MENU_MARGIN : rect.left),
				y: pointerY ?? (rect === null ? HUD_MENU_MARGIN : rect.bottom + 4),
			};
		}

		/** 键盘打开菜单时移入焦点，关闭后将焦点交回原控件。 */
		function useMenuFocus(menuRef) {
			react.useEffect?.(() => {
				const menu = menuRef.current;
				if (!menu) return;
				const previous = document.activeElement;
				menu.querySelector('[role="menuitem"]:not(:disabled)')?.focus();
				return () => {
					const active = document.activeElement;
					if (previous?.isConnected && (active === document.body || menu.contains(active))) previous.focus();
				};
			}, []);
		}

		function focusMenuItem(event) {
			if (isImeComposing(event) || event.target?.matches?.("input, textarea, [contenteditable]")) return;
			const key = event.key;
			if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
			const items = Array.from(event.currentTarget.querySelectorAll('[role="menuitem"]:not(:disabled)'));
			if (items.length === 0) return;
			const index = items.indexOf(document.activeElement);
			const next = key === "Home" ? 0 : key === "End" ? items.length - 1
				: key === "ArrowDown" ? (index + 1) % items.length
					: (index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length);
			event.preventDefault();
			items[next].focus();
		}

		/**
		 * HUD 通用菜单：portal 到 body，透明遮罩点击关闭，Esc 关闭。
		 * 打开期间固定坐标不跟随面板滚动或窗口缩放（与 v0.18.1 的交互约定一致）。
		 */
		function HudMenu(props) {
			const items = (Array.isArray(props.items) ? props.items : []).filter((item) => item !== null && item !== undefined);
			const dividers = items.filter((item) => item.separatorBefore === true).length;
			// v0.21.0：「恢复默认设置」三项菜单文案较长，允许调用方放宽菜单宽度。
			const menuWidth = Number.isFinite(props.width) && props.width > 0 ? props.width : HUD_MENU_WIDTH;
			const position = clampMenuPosition(props.x, props.y, items.length, dividers, menuWidth);
			// v0.22.1：估算高度按固定行高，长文案换行会低估实际高度、把菜单顶出视口。
			// 渲染后按实测尺寸再夹取一次，保证菜单完整可见（估算位置仍用于首帧，避免跳动）。
			const menuRef = react.useRef(null);
			useMenuFocus(menuRef);
			const placementKey = `${position.left}:${position.top}:${items.length}`;
			const [measured, setMeasured] = react.useState(null);
			const useMenuLayout = typeof react.useLayoutEffect === "function" ? react.useLayoutEffect : react.useEffect;
			useMenuLayout(() => {
				const el = menuRef.current;
				if (el === null || el === undefined || typeof el.getBoundingClientRect !== "function") return;
				const rect = el.getBoundingClientRect();
				if (!(rect.width > 0) || !(rect.height > 0)) return;
				const { width: viewportW, height: viewportH } = viewportSize();
				if (viewportW <= 0 || viewportH <= 0) return;
				const left = Math.min(position.left, Math.max(HUD_MENU_MARGIN, viewportW - rect.width - HUD_MENU_MARGIN));
				const top = Math.min(position.top, Math.max(HUD_MENU_MARGIN, viewportH - rect.height - HUD_MENU_MARGIN));
				if (left === position.left && top === position.top) return;
				setMeasured({ key: placementKey, left, top });
			}, [placementKey]);
			const effective = measured !== null && measured.key === placementKey ? measured : position;
			const close = props.onClose;
			react.useEffect(() => {
				if (props.nested || typeof globalThis.addEventListener !== "function") return undefined;
				const onKeyDown = (event) => {
					// 输入法选词期间的 Esc 属于候选窗口，不关闭菜单。
					if (isImeComposing(event)) return;
					if (event.key !== "Escape") return;
					event.stopPropagation?.();
					props.onClose?.();
				};
				globalThis.addEventListener("keydown", onKeyDown, true);
				return () => globalThis.removeEventListener("keydown", onKeyDown, true);
			}, [close]);
			const menu = react.createElement("div", { ref: menuRef, className: "hud-git-menu hud-context-menu", "data-document-list": props.documentList || undefined, role: "menu", onKeyDown: focusMenuItem, "aria-label": props.label, style: { left: effective.left, top: effective.top, width: menuWidth, ...(props.documentList ? { boxSizing: "border-box" } : {}) } },
				items.map((item) => react.createElement(react.Fragment, { key: item.key },
					item.separatorBefore === true ? react.createElement("div", { className: "hud-git-menu-divider" }) : null,
					react.createElement("button", {
						type: "button",
						role: "menuitem",
						className: "hud-git-menu-item",
						disabled: item.disabled === true,
						"aria-disabled": item.disabled === true ? "true" : undefined,
						title: item.disabled === true ? item.reason ?? item.label : item.title,
						"aria-haspopup": item.openSubmenu ? "menu" : undefined,
						"aria-expanded": item.openSubmenu ? !!props.children : undefined,
						onClick: (event) => {
							event?.stopPropagation?.();
							if (item.disabled === true) return;
							if (item.openSubmenu) {
								item.openSubmenu(menuRef.current.getBoundingClientRect(), event.currentTarget.getBoundingClientRect());
								return;
							}
							close?.();
							item.run?.();
						},
					},
					item.icon === undefined ? null : react.createElement(MenuIcon, item.icon),
					react.createElement("span", { className: "hud-menu-label" }, item.label)))));
			return react_dom.createPortal(react.createElement(react.Fragment, null,
				props.nested ? null : react.createElement("div", {
					style: { position: "fixed", inset: 0, zIndex: 2147483004, background: "transparent" },
					onClick: () => close?.(),
					onContextMenu: (event) => { event.preventDefault(); close?.(); },
				}),
				menu, props.children), document.body);
		}

		/**
		 * v0.22.1：Git 模块菜单容器。
		 * 估算位置只用于首帧；渲染后按实测尺寸夹取一次，避免长文案换行或靠近视口底部时被裁掉；
		 * 默认应用名是异步补全的（文案变长会改变高度），因此每次渲染都重新夹取。
		 */
		function GitMenu(props) {
			const menuRef = react.useRef(null);
			useMenuFocus(menuRef);
			const itemCount = Array.isArray(props.children) ? props.children.length : 1;
			const anchorKey = `${props.left}:${props.top}:${props.width}:${itemCount}`;
			const [measured, setMeasured] = react.useState(null);
			const useMenuLayout = typeof react.useLayoutEffect === "function" ? react.useLayoutEffect : react.useEffect;
			useMenuLayout(() => {
				const el = menuRef.current;
				if (el === null || el === undefined || typeof el.getBoundingClientRect !== "function") return;
				const rect = el.getBoundingClientRect();
				if (!(rect.width > 0) || !(rect.height > 0)) return;
				const { width: viewportW, height: viewportH } = viewportSize();
				if (viewportW <= 0 || viewportH <= 0) return;
				const left = Math.max(HUD_MENU_MARGIN, Math.min(props.left, viewportW - rect.width - HUD_MENU_MARGIN));
				const top = Math.max(HUD_MENU_MARGIN, Math.min(props.top, viewportH - rect.height - HUD_MENU_MARGIN));
				setMeasured((prev) => (prev !== null && prev.key === anchorKey && prev.left === left && prev.top === top
					? prev
					: { key: anchorKey, left, top }));
			});
			const position = measured !== null && measured.key === anchorKey ? measured : { left: props.left, top: props.top };
			return react.createElement("div", { ref: menuRef, className: "hud-git-menu", role: "menu", onKeyDown: focusMenuItem, style: { left: position.left, top: position.top, width: props.width } },
				props.children);
		}

		/**
		 * v0.20.0：收敛宿主响应里的面板设置。
		 * 旧宿主的 schema 里没有 style 字段，响应天然缺该键；此时沿用 fallbackStyle（当前内存/镜像里的样式），
		 * 不能用默认值把它覆盖掉（否则用户切到边栏后一刷新就被打回卡片）。
		 * @param raw 宿主返回的 panel 段。
		 * @param fallbackStyle 缺 style 时沿用的样式。
		 * @returns 收敛后的面板设置；raw 为空时返回 null（调用方保持现状）。
		 */
		function normalizeHostPanelSettings(raw, fallbackStyle) {
			if (raw === null || raw === undefined || typeof raw !== "object") return null;
			const style = raw.style === "sidebar" || raw.style === "card"
				? raw.style
				: (fallbackStyle === "sidebar" ? "sidebar" : "card");
			return normalizePanelSettings({ ...raw, style });
		}
		const normalizeNoteSettings = noteSettingsValues;
		// —— v0.22.0：「产物」模块设置（最大展示数量 5–20、监控文件格式标签）——
		/** 收敛最大展示数量：取整并夹到 5–20，非数字回默认 10。 */
		const normalizeOutputMaxCount = clampOutputMaxCount;
		/** 监控格式是否仍是默认清单（顺序一致视为默认）。 */
		function sameOutputExtensions(list) {
			const value = Array.isArray(list) ? list : [];
			if (value.length !== DEFAULT_OUTPUT_EXTENSIONS.length) return false;
			return value.every((extension, index) => extension === DEFAULT_OUTPUT_EXTENSIONS[index]);
		}
		const defaultOutputSettings = defaultOutputValues;
		function normalizeOutputSettings(raw) {
			return outputSettingsValues(raw, normalizeOutputMaxCount);
		}
		/** 「产物」设置是否全部为默认（用于设置页「恢复默认」判断与脏检查）。 */
		function sameOutputSettings(settings) {
			if (settings === null || typeof settings !== "object") return true;
			const defaults = defaultOutputSettings();
			return settings.maxCount === defaults.maxCount
				&& settings.previewCount === defaults.previewCount
				&& settings.manualAdd !== true
				&& sameOutputExtensions(settings.extensions);
		}

		function loadPanelPrefsMirror() {
			try {
				const raw = globalThis.localStorage?.getItem(PANEL_SETTINGS_KEY) ?? null;
				if (raw === null || raw === "") return defaultPanelSettings();
				return normalizePanelSettings(JSON.parse(raw));
			} catch { return defaultPanelSettings(); }
		}
		function savePanelPrefsMirror(next) {
			try { globalThis.localStorage?.setItem(PANEL_SETTINGS_KEY, JSON.stringify(next)); } catch { /* 存储不可用仅内存 */ }
		}
		let panelPrefs = loadPanelPrefsMirror();
		let panelPrefsPromise = null;
		/**
		 * 面板设置的订阅者（面板根）：侧位会影响「左侧抽屉展开时隐藏面板」的派生可见性，
		 * 所以把缓存变化统一广播出来，而不是各组件自己去轮询。
		 */
		const panelPrefsListeners = new Set();
		function subscribePanelPrefs(listener) { panelPrefsListeners.add(listener); return () => panelPrefsListeners.delete(listener); }
		function publishPanelPrefs() { for (const listener of [...panelPrefsListeners]) { try { listener(); } catch { /* 单个订阅者异常不影响其它组件 */ } } }
		// 最近一次「成功读/写」的设置快照：只作为面板重挂时的首帧种子（避免先闪一帧旧值）。
		// 注意：不能把它当成「整页只读一次」的缓存——面板在切页面、关开面板、开合右侧栏时都会重挂，
		// 若重挂时复用页面加载时的旧快照，就会把用户刚确认的设置（面板侧位、跳转开关…）回退掉。
		let lastSettingsBody = null;
		// v0.27.11：交接 / 读取交接自定义提示词缓存（空字符串 = 使用默认提示词）。
		// 「读取交接」写入草稿时需要同步可读；保存提示词后立即更新，不需要重挂页面。
		const handoffPromptState = { handoff: "", read: "" };
		function applyHandoffPromptSettings(body) {
			if (body === null || typeof body !== "object") return;
			if (typeof body.handoffPrompt === "string") handoffPromptState.handoff = normalizePromptSetting(body.handoffPrompt);
			if (typeof body.handoffReadPrompt === "string") handoffPromptState.read = normalizePromptSetting(body.handoffReadPrompt);
		}
		const gitFilesViewListeners = new Set();
		// 所有挂载中的 Git 视图（HUD 内联模块、变更文件浮窗 / 侧栏）共享写操作广播：
		// 任一视图暂存、提交或切换分支后，同会话 / 同工作区的其它视图立即重新拉取快照，而不是等 5s 轮询。
		const gitSnapshotListeners = new Set();
		function subscribeGitSnapshot(listener) {
			gitSnapshotListeners.add(listener);
			return () => gitSnapshotListeners.delete(listener);
		}
		function publishGitSnapshot(result, source) {
			for (const listener of [...gitSnapshotListeners]) {
				// 发起写入的视图已通过 props.onGit 自行刷新，避免重复请求。
				if (listener.handler === source.handler) continue;
				const sameSession = source.sessionId !== "" && source.sessionId === listener.sessionId;
				const sameCwd = source.cwd !== "" && source.cwd === listener.cwd;
				if (!sameSession && !sameCwd) continue;
				try { listener.handler(result); } catch { /* 单个视图刷新异常不影响其它视图 */ }
			}
		}
		// 输入框可能先于 HUD 挂载。本地镜像为首帧提供开关值，宿主读取或保存成功后再对账。
		let composerNoteButtonEnabled = true;
		try { composerNoteButtonEnabled = globalThis.localStorage?.getItem(COMPOSER_NOTE_BUTTON_KEY) !== "0"; } catch { /* 存储不可用时用默认值 */ }
		const composerNoteButtonListeners = new Set();
		function rememberSettingsBody(body) {
			if (body === null || body === undefined || body.ok !== true) return;
			const previousGitView = lastSettingsBody?.git?.view;
			lastSettingsBody = body;
			// v0.27.11：宿主返回的自定义提示词同步到同步可读缓存。
			applyHandoffPromptSettings(body);
			if (body.git?.view !== undefined && body.git.view !== previousGitView) {
				for (const listener of gitFilesViewListeners) listener(normalizeGitView(body.git.view));
			}
			const enabled = body.note?.composerButton;
			if (typeof enabled !== "boolean" || composerNoteButtonEnabled === enabled) return;
			composerNoteButtonEnabled = enabled;
			try { globalThis.localStorage?.setItem(COMPOSER_NOTE_BUTTON_KEY, enabled ? "1" : "0"); } catch { /* 存储不可用时仅内存 */ }
			for (const listener of composerNoteButtonListeners) listener();
		}
		// 最近一次被接受的「用量设置」。旧宿主的 usage 里没有 v0.20.1 新增的 folded，
		// 缺键时沿用本次运行内的选择；重启宿主后自然回到默认 none。
		let lastUsageDisplay = null;
		function acceptUsageDisplay(raw) {
			if (raw === null || raw === undefined) return null;
			const out = { ...raw };
			for (const key of USAGE_SETTING_KEYS) {
				if (typeof out[key] !== "boolean") out[key] = (lastUsageDisplay?.[key] ?? true) === true;
			}
			// 旧宿主没有 folded：沿用本次运行内的选择（重启后回默认 none）。
			out.folded = normalizeUsageFolded(raw.folded === undefined ? lastUsageDisplay?.folded : raw.folded);
			lastUsageDisplay = out;
			return out;
		}
		/** 面板侧位（同步可读，供面板定位与几何让位使用）。 */
		function getPanelSide() { return panelPrefs.side === "left" ? "left" : "right"; }
		/** v0.20.0：面板样式（同步可读，供面板根节点与几何 effect 使用）；未知值回退 card。 */
		function getPanelStyle() { return panelPrefs.style === "sidebar" ? "sidebar" : "card"; }
		/**
		 * 首次加载宿主面板设置：单次请求、结果缓存（useHudModules 复用同一 promise，避免二次 GET）。
		 * 旧宿主响应里没有 panel 字段时不清空镜像，避免把用户已选好的侧位/默认值冲掉。
		 */
		function ensurePanelPrefs() {
			if (panelPrefsPromise !== null) return panelPrefsPromise;
			panelPrefsPromise = getSettings().then((body) => {
				// 启动快照可作为首次进入面板时的首帧数据源，但仍然会随写入刷新。
				rememberSettingsBody(body);
				// v0.20.0：缺 style 时沿用当前样式（旧宿主没有该字段）。
				const raw = normalizeHostPanelSettings(body?.panel, getPanelStyle());
				if (raw === null) {
					// 旧宿主没有 panel 段：设置本身不变，但仍要广播一次，让订阅者拿到最新一致状态。
					publishPanelPrefs();
					return panelPrefs;
				}
				// 只在首次加载时对账当前作用域开合；用户本次运行手动开合过则不动。
				applyPanelPrefs(raw, { reconcile: true });
				return panelPrefs;
			}).catch(() => panelPrefs);
			return panelPrefsPromise;
		}
		/** 写入缓存 + 镜像 + 广播；reconcile 时把「无记忆」作用域的初始开合对齐到新默认值。 */
		function applyPanelPrefs(next, options = {}) {
			panelPrefs = normalizePanelSettings(next);
			savePanelPrefsMirror(panelPrefs);
			if (options.reconcile === true && !hudUserToggled) reconcileScopeOpenState();
			publishPanelPrefs();
		}
		/** 把当前作用域的初始开合对齐到设置默认值：已有记忆的会话永远保留记忆。 */
		function reconcileScopeOpenState() {
			if (hudScopeKey === NEW_SESSION_SCOPE) {
				setHudOpenTransient(panelPrefs.newSessionOpen);
				return;
			}
			loadHudStorage();
			if (hudPersisted.has(hudScopeKey)) return;
			setHudOpenTransient(panelPrefs.chatOpen);
		}

		// —— HUD 开合状态（模块级 store，localStorage 持久化；无记录默认展开）——
		//     开合状态按会话独立保存：`NEW_SESSION_SCOPE` 为新建会话页的临时态，
		//     从不持久化，故每次新建会话都按「新建会话页默认展示/隐藏」初始化；真实会话各写各的键。
		//     旧版本（≤ v0.12.0）把单一布尔值直接存在 HUD_OPEN_KEY 下，首次激活时迁移为
		//     「会话 id → 状态」的对象存储（默认仅作用于该次会话，不扩散到其它会话）。
		const NEW_SESSION_SCOPE = "\u0000new-session";
		const hudPersisted = new Map();
		// 初始作用域即「新建会话页」：按设置里的默认值起步，避免刷新后先闪一下相反状态。
		let hudOpenState = panelPrefs.newSessionOpen;
		/** 用户本次运行是否手动开合过面板：为真时不再用设置默认值纠正当前状态。 */
		let hudUserToggled = false;
		let hudScopeKey = NEW_SESSION_SCOPE;
		let hudStorageLoaded = false;
		function loadHudStorage() {
			if (hudStorageLoaded) return;
			hudStorageLoaded = true;
			let raw = null;
			try { raw = globalThis.localStorage?.getItem(HUD_OPEN_KEY) ?? null; } catch { raw = null; }
			if (raw === null || raw === "") return;
			try {
				const parsed = JSON.parse(raw);
				if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
					for (const [key, value] of Object.entries(parsed)) {
						if (value === "1" || value === 1 || value === true) hudPersisted.set(key, true);
						else if (value === "0" || value === 0 || value === false) hudPersisted.set(key, false);
					}
					return;
				}
			} catch { /* 非 JSON：按旧版单一布尔值处理 */ }
			// 旧格式 "1"/"0" 在首个激活的作用域上生效
			if (raw === "1" || raw === "0") hudPersisted.set("\u0000legacy", raw === "1");
		}
		function saveHudStorage() {
			try {
				globalThis.localStorage?.setItem(HUD_OPEN_KEY, JSON.stringify(Object.fromEntries(
					Array.from(hudPersisted, ([key, value]) => [key, value ? "1" : "0"]),
				)));
			} catch { /* 存储不可用时仅内存 */ }
		}
		/** 切换到某个作用域（会话 id / 新建会话页）的开合状态；变更时通知订阅者。 */
		function activateHudScope(sessionId) {
			const next = typeof sessionId === "string" && sessionId !== "" ? sessionId : NEW_SESSION_SCOPE;
			if (next === hudScopeKey) return;
			loadHudStorage();
			if (hudScopeKey !== NEW_SESSION_SCOPE) hudPersisted.set(hudScopeKey, hudOpenState);
			hudScopeKey = next;
			if (next === NEW_SESSION_SCOPE) {
				// v0.18.2：按「新建会话页默认展示/隐藏」初始化（仍只写内存，不落任何会话记忆）。
				hudOpenState = panelPrefs.newSessionOpen;
			} else if (hudPersisted.has("\u0000legacy")) {
				// 旧版本没有会话维度：把上次记忆交给首个会话，之后不再复用
				hudOpenState = hudPersisted.get("\u0000legacy");
				hudPersisted.delete("\u0000legacy");
				hudPersisted.set(next, hudOpenState);
				saveHudStorage();
			} else {
				// 无开合记忆的会话按「聊天会话页默认展示/隐藏」起步。
				hudOpenState = hudPersisted.has(next) ? hudPersisted.get(next) : panelPrefs.chatOpen;
			}
			publishHud();
		}
		/** 渲染期安全版：只读取目标作用域的状态，不切换、不广播（供 useState 初始化）。 */
		function peekHudOpen(sessionId) {
			const next = typeof sessionId === "string" && sessionId !== "" ? sessionId : NEW_SESSION_SCOPE;
			if (next === hudScopeKey) return hudOpenState;
			if (next === NEW_SESSION_SCOPE) return panelPrefs.newSessionOpen;
			loadHudStorage();
			if (hudPersisted.has(next)) return hudPersisted.get(next);
			if (hudPersisted.has("\u0000legacy")) return hudPersisted.get("\u0000legacy");
			return panelPrefs.chatOpen;
		}
		const hudListeners = new Set();
		function getHudOpen() { return hudOpenState; }
		function subscribeHud(listener) { hudListeners.add(listener); return () => hudListeners.delete(listener); }
		function publishHud() { for (const listener of [...hudListeners]) listener(); }
		function setHudOpen(open) {
			if (hudOpenState === open) return;
			hudOpenState = open;
			// 新建会话页只改内存态：保证该页每次进入都从隐藏开始，也不污染任何会话的记忆
			if (hudScopeKey !== NEW_SESSION_SCOPE) {
				hudPersisted.set(hudScopeKey, open);
				saveHudStorage();
			}
			publishHud();
		}
		/** 仅切换内存态不写 localStorage（新会话页临时收起/recover 用）。 */
		function setHudOpenTransient(open) {
			if (hudOpenState === open) return;
			hudOpenState = open;
			publishHud();
		}
		function getHudOverlayOpen() { return hudOverlayOpen; }
		function setHudOverlayOpen(open) {
			if (hudOverlayOpen === open) return;
			hudOverlayOpen = open;
			publishHud();
		}

		/** 主会话判定同时供面板、入口与侧栏恢复守卫使用，不能放在 apply 的局部作用域。 */
		function activeSessionId(binding, snapshot) {
			// 新版 DSH 以 uiSession 的主视图绑定为准；sessions.list.current 可能不再更新。
			if (binding !== null && binding !== undefined) return binding.key;
			return snapshot?.current;
		}
		function isNewSessionPage(snapshot, current) {
			// 显式传入 undefined 表示主视图没有会话；只有省略参数时才使用旧版列表 current。
			if (arguments.length < 2) current = snapshot?.current;
			if (snapshot === null || snapshot === undefined) return false;
			if (current === undefined || current === null) return true;
			return (snapshot.byId?.[current]?.blank ?? false) === true;
		}

/* @include sidebar */
		// —— 样式（完全对照 HUD_preview 设计稿：单卡片 + 分隔线分区；
		//     颜色全部经 --dsw-alias-* token / color-mix，支持浅深主题）——
/* @include base-styles */

		/** store 基础 hook（SnapshotStore → React 订阅）。 */
		function useSnapshot(store, selector, fallback) {
			const [value, setValue] = react.useState(() => (store === undefined ? fallback : selector(store.getSnapshot())));
			react.useEffect(() => {
				if (store === undefined) return undefined;
				const listener = () => setValue(selector(store.getSnapshot()));
				const unsubscribe = store.subscribe(listener);
				// 订阅后立即同步，覆盖会话切换以及 render 到 effect 之间发生的更新。
				listener();
				return () => unsubscribe();
			}, [store, selector]);
			return value;
		}


/* @include graph-layout */
		/** 镜像 lib/status.js 的 deriveSessionStatus（bundle 自包含，无包内 import；两处必须同步修改）。 */
		function deriveSessionStatus(facts) {
			if (facts.pendingInteraction === "approval") return "approval";
			if (facts.pendingInteraction === "question" || facts.pendingInteraction === "plan-review") return "answer";
			if (facts.subagentActive) return "subagents";
			if (facts.running) return "running";
			if (facts.failed) return "failed";
			return "idle";
		}

		/**
		 * v0.19.0：会话状态 → 视觉口径（徽章 kind + i18n 文案键 + 鲸鱼配色）。
		 * 「空闲 = 黑 / 等待（待批准·待回答·等子代理）= 黄 / 工作中 = 蓝」统一在此映射。
		 * @param statusKey deriveSessionStatus 的结果。
		 */
		function sessionStatusView(statusKey) {
			const pending = { kind: "pending", color: "var(--dsw-alias-state-warn-primary)" };
			switch (statusKey) {
				case "running": return { kind: "busy", textKey: "statusRunning", color: "var(--dsw-alias-state-business-primary)" };
				case "approval": return { ...pending, textKey: "statusApproval" };
				case "answer": return { ...pending, textKey: "statusAnswer" };
				case "subagents": return { ...pending, textKey: "statusSubagents" };
				case "failed": return { kind: "failed", textKey: "statusFailed", color: "var(--dsw-alias-state-error-primary)" };
				// v0.25.2：交接子代理运行中的专用状态，不参与悬停用时切换。
				case "handoff": return { ...pending, textKey: "statusHandoff" };
				// v0.25.3：会话压缩中的专用状态，使用工作态配色且不参与悬停用时切换。
				case "compacting": return { kind: "busy", textKey: "statusCompacting", color: "var(--dsw-alias-state-business-primary)" };
				default: return { kind: "idle", textKey: "statusIdle", color: "var(--dsw-alias-label-primary)" };
			}
		}

		/**
		 * v0.25.1：哪些状态需要显示当前任务已执行时间。
		 * 任务中与三种等待处理的状态算同一段活动；失败与空闲中保持原标签。
		 */
		function sessionStatusHasElapsed(statusKey) {
			return statusKey === "running" || statusKey === "approval" || statusKey === "answer" || statusKey === "subagents";
		}

		/**
		 * v0.25.3：未配对 compaction/start 的兜底有效期，与宿主 lib/status.js 的 COMPACTING_MAX_AGE_MS 一致。
		 * 事件流或页面重载后若漏掉 end，超过此窗口即视为陈旧标记，避免「压缩中」永久停留。
		 */
		const SESSION_COMPACTING_MAX_AGE_MS = 10 * 60 * 1000;
		/** 每个事件源已确认结束的压缩：窗口截断或重放旧 start 时不得再次点亮。 */
		const SESSION_COMPACTION_MEMORY = new WeakMap();

		/**
		 * v0.25.3：从客户端会话事件窗口推导当前是否正在压缩上下文。
		 * 窗口条目通常为 `{ type: "event", event }`，也接受直接事件用于窄范围测试；transient 条目忽略。
		 * 与宿主事件跟踪保持同一口径：start 打开、匹配的 end 关闭，旧压缩的 end 不会误关后一次压缩。
		 * @param entries 会话事件窗口条目（按发生顺序）。
		 * @param now 当前浏览器时间戳，默认 Date.now()。
		 * @param maxAgeMs 未配对 start 的有效期，默认 10 分钟。
		 * @returns {{ active: boolean, expiresAt: number | null }} 压缩态与当前未配对 start 的失效时间。
		 */
		function sessionCompactionStateFromEventEntries(entries, now = Date.now(), maxAgeMs = SESSION_COMPACTING_MAX_AGE_MS, completed = null) {
			const baseNow = Number.isFinite(now) ? now : Date.now();
			const windowMs = Number.isFinite(maxAgeMs) && maxAgeMs > 0 ? maxAgeMs : SESSION_COMPACTING_MAX_AGE_MS;
			let open = null;
			for (const entry of Array.isArray(entries) ? entries : []) {
				if (entry === null || typeof entry !== "object") continue;
				const event = entry.type === "event" && entry.event !== null && typeof entry.event === "object"
					? entry.event
					: entry;
				if (event.type === "transient" || event.type === "assistant/live-chunk") continue;
				if (event.type === "compaction/start") {
					const startedId = typeof event.data?.compactionId === "string" ? event.data.compactionId : undefined;
					const startedSeq = Number(event.seq);
					if (completed !== null && (
						(startedId !== undefined && completed.ids.has(startedId))
						|| (Number.isFinite(startedSeq) && startedSeq > 0 && startedSeq <= completed.maxEndSeq)
					)) continue;
					open = {
						compactionId: startedId,
						at: typeof event.time === "number" && Number.isFinite(event.time) ? event.time : baseNow,
					};
					continue;
				}
				if (event.type !== "compaction/end") continue;
				const endedId = typeof event.data?.compactionId === "string" ? event.data.compactionId : undefined;
				const endedSeq = Number(event.seq);
				if (completed !== null) {
					if (endedId !== undefined) completed.ids.add(endedId);
					if (Number.isFinite(endedSeq) && endedSeq > completed.maxEndSeq) completed.maxEndSeq = endedSeq;
				}
				if (open === null) continue;
				if (open.compactionId === undefined || endedId === undefined || open.compactionId === endedId) open = null;
			}
			if (open === null) return { active: false, expiresAt: null };
			const expiresAt = open.at + windowMs;
			return baseNow <= expiresAt ? { active: true, expiresAt } : { active: false, expiresAt: null };
		}

		/**
		 * 取事件窗口里最后一条 compaction/end 的会话序号。
		 * 会话事件序号单调递增，可用于判断本地乐观请求之后是否已经真的结束，
		 * 避免 HTTP 晚落定或未落定时把标签一直压成「压缩中」。
		 */
		function sessionCompactionEndSeq(entries) {
			let max = 0;
			for (const entry of Array.isArray(entries) ? entries : []) {
				if (entry === null || typeof entry !== "object") continue;
				const event = entry.type === "event" && entry.event !== null && typeof entry.event === "object"
					? entry.event
					: entry;
				if (event.type !== "compaction/end") continue;
				const seq = Number(event.seq);
				if (Number.isFinite(seq) && seq > max) max = seq;
			}
			return max;
		}

		/**
		 * v0.25.1：把毫秒格式化为会话状态用时。
		 * 规则由用户确认：中文单位、不补前导零；不足一分钟只显示秒，满一分钟显示分与秒，满一小时显示时、分、秒。
		 * 单位文案与后缀放在双语字典中，英文界面使用紧凑写法。
		 */
		function formatSessionElapsed(ms, translate) {
			const total = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
			const hours = Math.floor(total / 3600);
			const minutes = Math.floor(total / 60) % 60;
			const seconds = total % 60;
			const tr = typeof translate === "function" ? translate : (key) => key;
			if (hours > 0) return interpolate(tr("statusElapsedHours"), { h: String(hours), m: String(minutes), s: String(seconds) });
			if (total >= 60) return interpolate(tr("statusElapsedMinutes"), { m: String(minutes), s: String(seconds) });
			return interpolate(tr("statusElapsedSeconds"), { n: String(seconds) });
		}

		/**
		 * v0.25.2：悬停会话模块时活动状态标签只显示用时，不再拼状态名。
		 * 中文示例「用时 8 分 8 秒」，英文示例「8m 8s elapsed」。
		 * @param elapsedMs 当前任务已执行毫秒数。
		 * @param translate 可选翻译函数，缺省返回字典键。
		 */
		function formatSessionHoverElapsed(elapsedMs, translate) {
			const tr = typeof translate === "function" ? translate : (key) => key;
			return interpolate(tr("statusHoverElapsed"), { duration: formatSessionElapsed(elapsedMs, tr) });
		}

		/**
		 * v0.25.2：交接子代理及其全部后代的 id 集合。
		 * 交接子代理使用 fork，理论上也可能再派生子代理；这些后代同属交接任务，
		 * 不应被当作普通运行中子代理而触发「等待子任务」。
		 * @param entries 宿主 subagents 返回的会话树节点（含 id、parentId、activity）。
		 * @param handoffIds 宿主登记的交接子代理根 id 列表。
		 * @returns {Set<string>} 交接子代理根与全部后代 id。
		 */
		function handoffTreeIds(entries, handoffIds) {
			const ids = new Set();
			if (Array.isArray(handoffIds)) {
				for (const id of handoffIds) if (typeof id === "string" && id !== "") ids.add(id);
			}
			if (ids.size === 0 || !Array.isArray(entries)) return ids;
			let changed = true;
			while (changed) {
				changed = false;
				for (const entry of entries) {
					if (entry === null || typeof entry !== "object" || typeof entry.id !== "string" || ids.has(entry.id)) continue;
					if (typeof entry.parentId === "string" && ids.has(entry.parentId)) {
						ids.add(entry.id);
						changed = true;
					}
				}
			}
			return ids;
		}

		/**
		 * v0.25.2：是否存在不属于交接树的普通运行中子代理。
		 * 交接子代理本身不计入「等待子任务」，但其他普通子代理仍按原逻辑优先展示。
		 */
		function ordinarySubagentActive(entries, handoffIds) {
			if (!Array.isArray(entries)) return false;
			const excluded = handoffTreeIds(entries, handoffIds);
			return entries.some((entry) => entry !== null && typeof entry === "object"
				&& entry.activity === "running" && !excluded.has(entry.id));
		}

		/**
		 * v0.25.2：最终展示状态。主会话的四种活动状态优先级最高；没有这些状态时，
		 * 交接子代理运行中显示「生成交接文档中」；否则恢复基础状态（空闲或失败）。
		 * v0.25.3：当前会话正在压缩上下文时覆盖以上所有状态，统一显示「压缩中」。
		 * @param baseStatusKey 排除交接子代理后 deriveSessionStatus 的结果。
		 * @param handoffActive 是否有宿主跟踪或待确认的交接子代理。
		 * @param compactingActive 当前会话是否正在压缩上下文。
		 * @returns {string} 展示状态键，可能是 "handoff"。
		 */
		function sessionDisplayStatus(baseStatusKey, handoffActive, compactingActive = false) {
			if (compactingActive === true) return "compacting";
			if (sessionStatusHasElapsed(baseStatusKey)) return baseStatusKey;
			return handoffActive === true ? "handoff" : baseStatusKey;
		}

		/**
		 * v0.25.2：按会话 id 增减待确认的交接请求计数，0 时删除键。
		 * 单独抽出便于确保 begin/settle 成对时不会出现负计数或跨会话误清。
		 */
		function updatePendingHandoffCount(previous, sessionId, delta) {
			const base = previous !== null && typeof previous === "object" ? previous : {};
			if (typeof sessionId !== "string" || sessionId === "" || !Number.isFinite(delta)) return base;
			const nextCount = Math.max(0, (Number(base[sessionId]) || 0) + delta);
			if (nextCount > 0) return { ...base, [sessionId]: nextCount };
			if (!(sessionId in base)) return base;
			const next = { ...base };
			delete next[sessionId];
			return next;
		}

		/**
		 * v0.25.3：按会话 id 增减本客户端发起的乐观压缩请求计数，归零时删除键。
		 * 请求可能并发或在切换会话后才落定，必须按发起时的会话 id 记账，避免误亮/误清当前会话标签。
		 */
		function updatePendingCompactionCount(previous, sessionId, delta) {
			const base = previous !== null && typeof previous === "object" ? previous : {};
			if (typeof sessionId !== "string" || sessionId === "" || !Number.isFinite(delta)) return base;
			const nextCount = Math.max(0, (Number(base[sessionId]) || 0) + delta);
			if (nextCount > 0) return { ...base, [sessionId]: nextCount };
			if (!(sessionId in base)) return base;
			const next = { ...base };
			delete next[sessionId];
			return next;
		}

		/**
		 * v0.25.2：交接调用成功后的权威 id 列表。
		 * 新宿主给 handoffSubagentIds（即使是空数组也直接采用）；旧宿主缺这个字段时
		 * 退回把 subagentId 并入原有本地快照，维持当前面板内的降级显示。
		 */
		function handoffReceiptIds(started, previous) {
			const prev = Array.isArray(previous) ? previous.filter((id) => typeof id === "string" && id !== "") : [];
			if (started === null || typeof started !== "object") return prev;
			if (Array.isArray(started.handoffSubagentIds)) {
				return started.handoffSubagentIds.filter((id) => typeof id === "string" && id !== "");
			}
			const fallbackId = typeof started.subagentId === "string" && started.subagentId !== "" ? started.subagentId : null;
			return fallbackId === null ? prev : Array.from(new Set([...prev, fallbackId]));
		}

		/**
		 * v0.25.1：把宿主 session/failure 响应收敛为客户端计时快照。
		 * elapsedAtFetch 由宿主时间差算出，避免远程 Web 访问时浏览器与宿主时钟偏差；
		 * fetchedAt 是浏览器本地收到响应的时间，用本地时钟继续向前计时。
		 */
		function sessionActivitySnapshotOf(body, fetchedAt, now = Date.now()) {
			const failed = body?.failed === true;
			const at = typeof body?.at === "number" && Number.isFinite(body.at) ? body.at : null;
			const turnStartedAt = typeof body?.turnStartedAt === "number" && Number.isFinite(body.turnStartedAt) ? body.turnStartedAt : null;
			const serverNow = typeof body?.now === "number" && Number.isFinite(body.now) ? body.now : null;
			const elapsedAtFetch = turnStartedAt !== null && serverNow !== null ? Math.max(0, serverNow - turnStartedAt) : null;
			// 缺数字段时保留 null 而不是用旧数据猜测；旧宿主回退为本地观察到活动的时间。
			return { failed, at, elapsedAtFetch, fetchedAt: Number.isFinite(fetchedAt) ? fetchedAt : now };
		}

		/**
		 * v0.25.1：计算当前活动状态的已执行毫秒数。
		 * 宿主快照必须是在本次活动被观察到之后获取的才可用于校正，避免切到新回合时短暂显示上一轮的用时。
		 * 拿不到宿主回合起点时返回 null，由标题行保留原状态文字；不能用本地打开视图的时间冒充任务起点。
		 * @param observedAt 本次活动首次在标题行被观察到时的浏览器时间。
		 * @param activity sessionActivitySnapshotOf 的结果，可为空。
		 * @param now 当前浏览器时间。
		 * @returns 已执行毫秒数；暂无有效宿主快照时为 null。
		 */
		function sessionElapsedMs(observedAt, activity, now) {
			const base = Number.isFinite(now) ? now : Date.now();
			const observed = Number.isFinite(observedAt) ? observedAt : base;
			const fetchedAt = activity?.fetchedAt;
			const elapsedAtFetch = activity?.elapsedAtFetch;
			if (typeof fetchedAt === "number" && Number.isFinite(fetchedAt)
				&& typeof elapsedAtFetch === "number" && Number.isFinite(elapsedAtFetch) && fetchedAt >= observed) {
				return Math.max(0, elapsedAtFetch + Math.max(0, base - fetchedAt));
			}
			return null;
		}

		/**
		 * v0.25.2：会话标题行专用的悬停状态文字。默认返回原状态名；
		 * 只有指针位于会话模块内且当前是四种活动状态时，才每秒重渲染并只显示用时。
		 * 活动状态切换为另一种活动状态时保持计时连续；进入非活动状态或离开悬停即停表。
		 * @param statusKey 当前状态键。
		 * @param statusText 原始状态文案；非悬停状态与悬停框使用它。
		 * @param sessionId 会话 id，用于在切换会话时重置本地观察起点。
		 * @param activity 宿主返回并保存在 hud 面板的计时快照。
		 * @param translate 当前语言翻译函数，由组件调用方传入。
		 * @param hovered 鼠标是否位于整个会话模块内。
		 */
		function useSessionStatusLabel(statusKey, statusText, sessionId, activity, translate, hovered) {
			const active = sessionStatusHasElapsed(statusKey);
			const showElapsed = hovered === true && active;
			const observedRef = react.useRef({ sessionId: null, active: false, at: 0 });
			if (observedRef.current.sessionId !== sessionId || observedRef.current.active !== active) {
				observedRef.current = { sessionId, active, at: active ? Date.now() : 0 };
			}
			const [now, setNow] = react.useState(() => Date.now());
			// 悬停首帧也用当前时间校正，避免等待 effect 的第二次渲染才追平快照之后经过的时间。
			const current = showElapsed
				? sessionElapsedMs(observedRef.current.at, activity, Math.max(now, Date.now(), observedRef.current.at))
				: null;
			const elapsedAvailable = current !== null;
			react.useEffect(() => {
				// 旧宿主缺少有效计时快照时不启动每秒计时器，等宿主快照到达后由 elapsedAvailable 重新触发。
				if (!showElapsed || !elapsedAvailable) return undefined;
				setNow(Date.now());
				const timer = window.setInterval(() => setNow(Date.now()), 1000);
				return () => window.clearInterval(timer);
			}, [showElapsed, sessionId, elapsedAvailable]);
			if (!showElapsed) return statusText;
			// 旧宿主无计时字段或首帧快照未到：先保留原始状态名，绝不用本地观察时间伪造任务起点。
			if (current === null) return statusText;
			return formatSessionHoverElapsed(current, translate);
		}

		function sessionEventSourceOf(sessionsService, sessionId) {
			try {
				return sessionId ? sessionsService?.binding?.(sessionId)?.eventSource ?? null : null;
			} catch {
				return null;
			}
		}

		/**
		 * v0.25.3：订阅当前会话官方事件窗口里的压缩起止标记。
		 * 同一份事件流覆盖官方 /compact 与上下文模块「压缩」按钮（后者也执行官方命令）。
		 * 能力缺失（旧版 DSH 没有 binding.eventSource）时返回 available=false，由宿主状态轮询降级。
		 * @param sessionsService 客户端 `sessions` 服务。
		 * @param sessionId 当前会话 id。
		 * @returns {{ available: boolean, active: boolean, completionRevision: number }}
		 *   事件流是否可用、当前是否正在压缩，以及已观察到的最后一条 compaction/end 序号。
		 */
		function useSessionEventCompacting(sessionsService, sessionId) {
			const source = sessionEventSourceOf(sessionsService, sessionId);
			const usable = source !== null && typeof source === "object"
				&& typeof source.getSnapshot === "function" && typeof source.subscribe === "function";
			let memory = null;
			if (usable) {
				memory = SESSION_COMPACTION_MEMORY.get(source);
				if (memory === undefined) {
					memory = { ids: new Set(), maxEndSeq: 0 };
					SESSION_COMPACTION_MEMORY.set(source, memory);
				}
			}
			const read = () => {
				if (!usable) return { active: false, expiresAt: null, endSeq: 0 };
				try {
					const entries = source.getSnapshot()?.entries;
					return {
						...sessionCompactionStateFromEventEntries(entries, Date.now(), SESSION_COMPACTING_MAX_AGE_MS, memory),
						endSeq: sessionCompactionEndSeq(entries),
					};
				} catch {
					return { active: false, expiresAt: null, endSeq: 0 };
				}
			};
			const [snapshot, setSnapshot] = react.useState(() => {
				const initial = read();
				return {
					sessionId: usable ? sessionId : null,
					source: usable ? source : null,
					active: initial.active === true,
					expiresAt: initial.expiresAt,
					completionRevision: initial.endSeq,
				};
			});
			react.useEffect(() => {
				if (!usable) return undefined;
				let disposed = false;
				let expiryTimer = null;
				let lastResult = null;
				const clearExpiry = () => {
					if (expiryTimer !== null) {
						window.clearTimeout(expiryTimer);
						expiryTimer = null;
					}
				};
				const sync = (force = false) => {
					if (disposed) return;
					let next = null;
					let nextEndSeq = null;
					try {
						const windowSnapshot = source.getSnapshot();
						const change = windowSnapshot?.change;
						if (!force && lastResult !== null && change !== undefined) {
							// 助手流式输出会频繁追加 transient 条目：不读取整份事件窗口，直接沿用上次压缩态。
							const irrelevant = change.kind === "settle-assistant"
								|| (change.kind === "append" && Array.isArray(change.entries) && change.entries.every((entry) => {
									const event = entry?.type === "event" ? entry.event : entry;
									return event?.type !== "compaction/start" && event?.type !== "compaction/end";
								}));
							const expired = lastResult.active === true && Number.isFinite(lastResult.expiresAt)
								&& Date.now() > lastResult.expiresAt;
							if (irrelevant && !expired) next = lastResult;
						}
						if (next === null) {
							next = sessionCompactionStateFromEventEntries(windowSnapshot?.entries, Date.now(), SESSION_COMPACTING_MAX_AGE_MS, memory);
							nextEndSeq = sessionCompactionEndSeq(windowSnapshot?.entries);
						}
					} catch {
						next = { active: false, expiresAt: null };
					}
					// 与上次结果完全沿用同一个对象时，既不重设过期定时器，也不触发组件重渲染。
					if (next === lastResult && nextEndSeq === null) return;
					lastResult = next;
					clearExpiry();
					if (next.active === true && Number.isFinite(next.expiresAt)) {
						// 未配对 start 到点自动失效，并触发一次重渲染；事件流持续追加不会重复设置定时器。
						const delay = Math.min(Math.max(0, next.expiresAt - Date.now()) + 20, 2147483647);
						expiryTimer = window.setTimeout(() => {
							expiryTimer = null;
							sync(true);
						}, delay);
					}
					setSnapshot((previous) => (
						(() => {
							const previousRevision = previous.sessionId === sessionId && previous.source === source
								? previous.completionRevision
								: 0;
							const completionRevision = nextEndSeq === null
								? previousRevision
								: Math.max(previousRevision, nextEndSeq);
							return previous.sessionId === sessionId && previous.source === source
								&& previous.active === (next.active === true) && previous.expiresAt === next.expiresAt
								&& previous.completionRevision === completionRevision
								? previous
								: { sessionId, source, active: next.active === true, expiresAt: next.expiresAt, completionRevision };
						})()
					));
				};
				let unsubscribe;
				try {
					// 订阅通知不传参，强制让 sync 走增量判定，避免流式输出每帧重扫整份事件窗口。
					unsubscribe = source.subscribe(() => sync());
					sync(true);
				} catch {
					clearExpiry();
					return undefined;
				}
				return () => {
					disposed = true;
					clearExpiry();
					if (typeof unsubscribe === "function") unsubscribe();
				};
			}, [sessionId, source, usable]);
			if (!usable) return { available: false, active: false };
			if (snapshot.sessionId === sessionId && snapshot.source === source) {
				return {
					available: true,
					active: snapshot.active === true,
					completionRevision: snapshot.completionRevision ?? 0,
				};
			}
			// 会话切换后的首帧直接读取新窗口，避免先闪一帧旧会话状态。
			const fresh = read();
			return {
				available: true,
				active: fresh.active === true,
				completionRevision: fresh.endSeq,
			};
		}

		/** 读取最近回合的起止时间和结果，流式追加结束事件时沿用已知起点。 */
		function taskTurnOf(entries, previous) {
			let startedAt;
			let endedAt = null;
			let reason;
			for (let index = Array.isArray(entries) ? entries.length - 1 : -1; index >= 0; index -= 1) {
				const entry = entries[index];
				if (entry?.type === "transient") continue;
				const event = entry?.type === "event" ? entry.event : entry;
				if (event?.type === "turn/start") {
					startedAt = Number.isFinite(event.time) ? event.time : null;
					if (reason === undefined) reason = null;
					break;
				}
				if (event?.type !== "turn/end") continue;
				if (reason !== undefined) {
					startedAt = null;
					break;
				}
				endedAt = Number.isFinite(event.time) ? event.time : null;
				reason = event.data?.reason?.kind ?? null;
			}
			if (reason === undefined) return previous;
			if (startedAt === undefined) startedAt = previous?.endedAt === null ? previous.startedAt : null;
			return { startedAt, endedAt, reason };
		}

		function useTaskTurn(sessionsService, sessionId) {
			const source = sessionEventSourceOf(sessionsService, sessionId);
			const subscribe = react.useCallback((listener) => source?.subscribe?.(listener) ?? (() => {}), [source]);
			const read = react.useMemo(() => {
				let previous;
				let turn;
				return () => {
					try {
						const snapshot = source?.getSnapshot?.();
						if (snapshot === previous) return turn;
						const change = snapshot?.change;
						const incremental = Number.isFinite(snapshot?.revision) && snapshot.revision === previous?.revision + 1;
						// 流式 token 不必展开整份会话窗口。窗口替换或漏掉增量时才回读全量。
						if (incremental && change?.kind === "append") {
							turn = taskTurnOf(change.entries, turn);
						} else if (!incremental || (change?.kind !== "settle-assistant" && (change?.kind !== "prepend" || turn?.startedAt == null))) {
							turn = taskTurnOf(snapshot?.entries);
						}
						previous = snapshot;
						return turn;
					} catch {
						return undefined;
					}
				};
			}, [source]);
			return typeof react.useSyncExternalStore === "function" ? react.useSyncExternalStore(subscribe, read, read) : read();
		}

		/**
		 * v0.24.3：把 HUD 的状态徽标类别映射到官方状态点的语义（与官方左边栏一致）。
		 * busy=进行中（官方 ongoing）、pending=等用户处理（warning）、failed=error、idle=idle。
		 */
		function statusDotState(kind) {
			switch (kind) {
				case "busy": return "ongoing";
				case "pending": return "warning";
				case "failed": return "error";
				case "idle": return "idle";
				default: return null;
			}
		}

		/** Root hook is supplied by dsh-client-ui-session in rc.1. Keep the HUD
		 * renderable if an older or incomplete module graph omits that hook. */
		function useNoPendingInteraction() {
			return undefined;
		}

		/** 模型提供商显示名解析（同 dsh-session-plus label 语义；失败回退 provider 原始值）。 */
		function resolveProviderLabel(current, groups) {
			if (current === null || current === undefined || typeof current.provider !== "string") return null;
			if (Array.isArray(groups)) {
				for (const group of groups) {
					if (group !== null && typeof group === "object" && group.id === current.provider && typeof group.name === "string" && group.name.length > 0) {
						return group.name;
					}
				}
			}
			return current.provider;
		}

		/**
		 * 模型名与思考等级独立返回，避免按标点拆分含冒号的模型 ID。
		 *  - level "off"：关闭思考或没有思考档位，只显示模型名；
		 *  - level "default"：没存过等级，显示蓝色 Default；
		 *  - level "low"：最低启用档（排除 Off 后的第一位），灰色；
		 *  - level "high"：最高档，紫色；
		 *  - level "mid"：其余档位，蓝色。
		 * 档位顺序以 provider 在 `model.reasoning.efforts` 里声明的顺序为准。
		 */
		function resolveModelInfo(current, groups, translate) {
			if (current === null || current === undefined || typeof current.model !== "string" || !current.model.trim()) return null;
			const t = typeof translate === "function" ? translate : (key) => key;
			// Off/None/Disabled 视为「关闭思考」：只显示模型名，不显示档位文字。
			const offIds = ["off", "none", "disabled"];
			const isOffEffort = (effort) => {
				if (effort === null || typeof effort !== "object") return false;
				const id = typeof effort.id === "string" ? effort.id.toLowerCase() : "";
				const name = typeof effort.name === "string" ? effort.name.toLowerCase() : "";
				return offIds.includes(id) || offIds.includes(name);
			};
			let efforts = [];
			if (Array.isArray(groups)) {
				for (const group of groups) {
					if (group === null || typeof group !== "object" || group.id !== current.provider || !Array.isArray(group.models)) continue;
					let entry = null;
					for (const model of group.models) {
						if (model !== null && typeof model === "object" && model.id === current.model) { entry = model; break; }
					}
					if (entry !== null) {
						efforts = Array.isArray(entry.reasoning?.efforts) ? entry.reasoning.efforts : [];
						break;
					}
				}
			}
			const enabled = efforts.filter((effort) => effort !== null && typeof effort === "object" && !isOffEffort(effort));
			// 纯对话模型（无 efforts）或只有 Off 一档：只显示模型名。
			if (enabled.length === 0) return { model: current.model, effort: null, level: "off" };
			const effortId = typeof current.reasoningEffort === "string" ? current.reasoningEffort : "";
			if (effortId === "") return { model: current.model, effort: t("sessionEffortDefault"), level: "default" };
			if (efforts.some((effort) => isOffEffort(effort) && effort.id === effortId)) return { model: current.model, effort: null, level: "off" };
			const index = enabled.findIndex((effort) => effort.id === effortId);
			// 会话里存的等级已不在目录中（模型下线/脏数据）：保留原始 id，按普通档着色。
			if (index < 0) return { model: current.model, effort: effortId, level: "mid" };
			const name = typeof enabled[index].name === "string" && enabled[index].name.length > 0 ? enabled[index].name : effortId;
			const level = index === 0 ? "low" : index === enabled.length - 1 ? "high" : "mid";
			return { model: current.model, effort: name, level };
		}

		/**
		 * v0.21.2：设置页「置顶」按钮的可用性判定（纯函数，设置弹窗使用）。
		 * 规则：
		 *  - 本页不渲染的模块（lockedModules）不可置顶，与整张卡片只读的口径一致；
		 *  - 已有其它模块置顶时不可置顶——同时只允许一个模块置顶；
		 *  - 自己已置顶时按钮照常可点，用于取消置顶。
		 * @param pinnedDraft 当前草稿里的置顶键（空字符串 = 未置顶）
		 * @param key 本卡片对应的模块键
		 * @param locked 本卡片是否因「本页不渲染」而只读
		 * @returns {{ allowed: boolean, reason: null | "locked" | "occupied" }}
		 */
		function pinButtonState(pinnedDraft, key, locked, enabled) {
			// 已置顶的模块随时可以取消置顶（即使它在本页不渲染，也要能取消）。
			if (pinnedDraft === key) return { allowed: true, reason: null };
			if (locked) return { allowed: false, reason: "locked" };
			// 已有其它模块置顶时优先提示「先取消置顶」：那是唯一可解的动作。
			if (pinnedDraft !== "") return { allowed: false, reason: "occupied" };
			// v0.21.2：模块已关闭（复选框未勾选）时不能置顶——置顶一个不展示的模块没有意义。
			if (enabled === false) return { allowed: false, reason: "disabled" };
			return { allowed: true, reason: null };
		}

		/**
		 * v0.21.2：把置顶键移到顺序首位（纯函数，不改入参）。
		 * @param order 当前顺序（任意，内部归一化）
		 * @param key 要置顶的模块键
		 * @returns 完整且无重复的新顺序
		 */
		function moveKeyToFront(order, key) {
			const normalized = normalizeModuleOrder(order);
			if (!MODULE_KEYS.includes(key)) return normalized;
			return [key, ...normalized.filter((item) => item !== key)];
		}

		/**
		 * v0.21.2：取消置顶时把模块插回置顶前的下标（纯函数，不改入参）。
		 * 下标越界时钳制到合法范围（置顶期间其它卡片可能被拖动过）。
		 * @param order 当前顺序
		 * @param key 要插回的模块键
		 * @param index 置顶前它在顺序里的下标
		 * @returns 完整且无重复的新顺序
		 */
		function restoreKeyAt(order, key, index) {
			const normalized = normalizeModuleOrder(order);
			if (!MODULE_KEYS.includes(key)) return normalized;
			const rest = normalized.filter((item) => item !== key);
			const limit = Number.isInteger(index) ? Math.max(0, Math.min(index, rest.length)) : rest.length;
			rest.splice(limit, 0, key);
			return rest;
		}

		// 会话入口依赖两个服务：先等列表就绪，再读取当前视图；否则新建页首帧可能没有按钮。
		const inject = ["slots", "locale", "sessions", "uiSession"];

		/** 同一 bundle 实例只 apply 一次：防宿主对同一实例重复应用造成
		 *  slots 注册/面板内容重复累积（HMR 新 bundle 走新闭包，不受影响）。 */
		let applied = false;

		function apply(ctx) {
			if (applied) return;
			applied = true;
			ctx.effect(() => ctx.locale.register(NS, { zh, en }), "dsh-awesome-hud: dictionaries");
			const t = ctx.locale.bind(NS);
			/** v0.28.1：读取并订阅 DSH 界面语言，供 react.memo 包裹的模块在切换语言后重渲染。 */
			function readActiveLocale() {
				try { return ctx.locale?.getSnapshot?.().active ?? ""; } catch { return ""; }
			}
			function useActiveLocale() {
				const [, setVersion] = react.useState(0);
				react.useEffect(() => {
					let unsubscribe = null;
					try { unsubscribe = ctx.locale?.subscribe?.(() => setVersion((value) => value + 1)) ?? null; }
					catch { unsubscribe = null; }
					return typeof unsubscribe === "function" ? unsubscribe : undefined;
				}, []);
				// 每次渲染直接读取快照，保证即使订阅不可用也能拿到宿主重渲染时的最新语言。
				return readActiveLocale();
			}

			// —— 新建页折叠快照与访问世代 ——
			// 必须在 apply 开头声明：下面的切页订阅会在 apply 期间同步跑一次，
			// 声明放到函数体后半段会命中 TDZ（Cannot access before initialization），
			// 那会让 apply 抛错、后续 slot 注册全部丢失——入口按钮直接消失。
			/**
			 * 新建/空白会话页上的折叠快照（内存，跨面板重挂保留）。
			 * 带 `epoch`：只有同一次访问生成的快照才允许沿用，重新进入新建页时作废。
			 */
			let newPageFoldsMemory = null;
			/** 新建页的「访问世代」：每次从会话页进入新建页都递增。 */
			let newPageEpoch = 0;
			/**
			 * 上一次观测到的「是否新建页」。面板渲染与切页订阅都会推进它，
			 * 因此面板在切页时没挂载也能记录「去过会话页、又回到新建页」这一跳。
			 */
			let newPagePhase = null;

			ctx.effect(() => {
				if (typeof document === "undefined") return;
				const tag = document.createElement("style");
				tag.dataset.plugin = "dsh-awesome-hud";
				tag.dataset.pluginCss = CSS_TAG;
/* @include styles */
				document.head.appendChild(tag);
				return () => tag.remove();
			}, "dsh-awesome-hud: styles");

			ctx.effect(() => {
				const sync = attachSidebarWatcher(ctx);
				const stop = typeof ctx.on === "function" ? ctx.on("slots/changed", () => sync()) : null;
				// v0.24.0：官方会话面板开合参与互斥——官方打开时 HUD 派生隐藏；
				// 打开 HUD 的路径见 openHud：会先点官方开关关闭官方。
				const stopOfficial = attachOfficialPanelWatcher();
				return () => { if (stop !== null) stop(); sync.dispose(); stopOfficial(); };
			}, "dsh-awesome-hud: sidebar watcher");

			// v0.18.2：启动即拉一次设置，让「面板展开位置 / 两处默认开合」在首个面板渲染前
			// 就拿到宿主权威值（localStorage 镜像只负责更早的第一帧）。请求 single-flight，
			// useHudModules 复用同一 promise，不会产生第二次 GET。
			ctx.effect(() => {
				void ensurePanelPrefs();
				return () => {};
			}, "dsh-awesome-hud: panel prefs");

			// v0.21.2：跟踪「是否新建页」的阶段。面板在切页时可能根本没挂载
			// （新建页恒为收起、会话页也可能收着），只靠面板渲染看不到中间那一跳；
			// 这里用会话列表与主视图绑定的订阅在模块级记录，重新进入新建页时世代 +1。
			ctx.effect(() => {
				const offs = [];
				// 这段只做阶段跟踪：任何异常都就地吞掉，绝不允许它中断 apply 里的 slot 注册。
				try {
					const sessionsStore = ctx.get("sessions")?.list;
					const bindingStore = ctx.uiSession?.adapter?.current;
					const sync = () => {
						try {
							const state = typeof sessionsStore?.getSnapshot === "function" ? sessionsStore.getSnapshot() : undefined;
							if (state === null || state === undefined) return;
							const binding = typeof bindingStore?.getSnapshot === "function" ? bindingStore.getSnapshot() : undefined;
							advanceNewPageVisit(isNewSessionPage(state, activeSessionId(binding, state)));
						} catch { /* 阶段跟踪失败只影响新建页重置，不影响面板其它功能 */ }
					};
					for (const store of [sessionsStore, bindingStore]) {
						if (typeof store?.subscribe !== "function") continue;
						const off = store.subscribe(sync);
						if (typeof off === "function") offs.push(off);
					}
					// 首次同步放到微任务：apply 还没执行完，别在期间触碰尚未初始化的状态。
					Promise.resolve().then(sync).catch(() => {});
				} catch { /* 订阅不可用就当没有阶段跟踪 */ }
				return () => { for (const off of offs) { try { off(); } catch { /* 已释放 */ } } };
			}, "dsh-awesome-hud: new page visit");

			// —— toast 层 ——
			let toastState = { toasts: [] };
			const toastListeners = new Set();
			const toastSubscribe = (listener) => { toastListeners.add(listener); return () => toastListeners.delete(listener); };
			const toastPublish = () => { for (const listener of [...toastListeners]) listener(toastState); };
			const toast = (message, kind = "error") => {
				const id = `${Date.now()}-${Math.random()}`;
				toastState = { toasts: [...toastState.toasts, { id, message, kind }] };
				toastPublish();
				window.setTimeout(() => {
					toastState = { toasts: toastState.toasts.filter((item) => item.id !== id) };
					toastPublish();
				}, 2400);
			};
			function ToastLayer() {
				const [state, setState] = react.useState(() => toastState);
				react.useEffect(() => toastSubscribe((next) => setState(next)), []);
				if (state.toasts.length === 0) return null;
				// v0.29.0：toast 经 body portal 脱离 HUD 根容器的层叠上下文，配合最高 z-index 显示在所有浮窗与弹窗上方。
				return react_dom.createPortal(react.createElement("div", { className: "hud-toasts", "aria-live": "polite" },
					state.toasts.map((item) => react.createElement("div", { className: "hud-toast", "data-kind": item.kind, key: item.id }, item.message))), document.body);
			}

			// —— HUD 面板错误边界：组件树异常时显示错误占位而非卸载整个面板；
			//     同时把错误信息呈现出来（toast + 占位），便于定位与恢复 ——
			class HudErrorBoundary extends react.Component {
				constructor(props) {
					super(props);
					this.state = { error: null };
				}
				static getDerivedStateFromError(error) {
					return { error };
				}
				componentDidCatch(error) {
					try { toast(`HUD 渲染异常：${error?.message ?? String(error)}`, "error"); } catch { /* toast 失效时忽略 */ }
				}
				render() {
					if (this.state.error !== null) {
						return react.createElement("div", { className: "hud-graph-error", style: { margin: 12 } },
							`HUD 渲染异常：${this.state.error?.message ?? String(this.state.error)}`);
					}
					return this.props.children;
				}
			}

			// —— 头部按钮：HUD 面板（不可见时图标置灰；非对话标签页整体置灰禁用）——
			function HudButton() {
				// 首帧读取目标会话自己的展开记忆，避免切会话瞬间按钮外观错位。
				const [visible, setVisible] = react.useState(() => peekHudOpen(activeHudScopeSessionId(ctx)) && !getSidebarExpanded() && !getOfficialPanelOpen());
				// v0.24.2：非「对话」标签页时按钮置灰且不可点。
				const [chatTab, setChatTab] = react.useState(() => getChatTabActive());
				react.useEffect(() => {
					const sync = () => {
						setVisible(isHudVisible());
						setChatTab(getChatTabActive());
					};
					const stopHud = subscribeHud(sync);
					const stopSidebar = subscribeSidebar(sync);
					return () => { stopHud(); stopSidebar(); };
				}, []);
				const button = react.createElement("button", {
					type: "button",
					className: "hud-btn",
					"data-hud-toggle": "",
					"data-open": visible,
					"data-disabled": chatTab ? undefined : "true",
					// 非对话标签页禁用：原生 disabled 让键盘与点击都失效，原因交给 aria-label 与悬停提示。
					disabled: !chatTab,
					"aria-label": chatTab ? t(visible ? "hudHidePanel" : "hudShowPanel") : t("hudChatOnly"),
					onClick: () => toggleHud(ctx),
				}, react.createElement(Icon, { name: "hud-toggle", size: 15, color: visible && chatTab ? undefined : "var(--dsw-alias-label-tertiary)" }));
				// v0.24.3：悬浮提示改用官方 Tooltip（200ms 后出现在按钮下方），文案随开合切换；
				// 非对话标签页给禁用原因。禁用按钮在 Chrome 下不派发指针事件，因此禁用态先包一层
				// span 让官方气泡有可悬停的锚点。
				const anchor = chatTab ? button : react.createElement("span", {
					className: "hud-btn-wrap",
					"data-hud-disabled-wrap": "",
				}, button);
				return HudTooltip({
					label: chatTab ? t(visible ? "hudHidePanel" : "hudShowPanel") : t("hudChatOnly"),
					side: "bottom",
					align: "end",
					delayMs: 200,
					children: anchor,
				});
			}

			ctx.slots.inject("conversation.session.header.utilities", () => ctx.slots.register({
				name: "conversation.session.header.utilities",
				id: "hud-toggle",
				order: 1,
				locale: NS,
			}, HudButton));

			// —— v0.25.3：输入框模型选择按钮左侧的「从聊天创建便笺」快捷按钮 ——
			/** 通知已挂载的便笺模块消费新建请求；没有监听者时请求留在队列里等待 HUD 打开。 */
			function notifyComposerNoteRequests() {
				for (const listener of Array.from(composerNoteRequestListeners)) {
					try { listener(); } catch { /* 单个监听器失败不影响其它实例 */ }
				}
			}

			/**
			 * 登记一次「从聊天创建便笺」请求；同一会话已有待处理请求时复用，
			 * 避免双击或面板挂载前的重复点击创建多条便笺。
			 * @returns {{ id: number, sessionId: string, workspaceKey: string | null }}
			 */
			function requestComposerNote(sessionId) {
				const existing = composerNoteRequests.find((item) => item.sessionId === sessionId);
				if (existing !== undefined) return existing;
				let workspaceKey = null;
				try {
					const snapshot = ctx.get("sessions")?.list?.getSnapshot?.();
					const items = ctx.get("workspaces")?.list?.getSnapshot?.()?.items;
					workspaceKey = resolveTargetWorkspace(snapshot, items, sessionId).workspaceKey;
				} catch { /* 快照暂不可用时按会话 id 匹配 */ }
				const request = { id: ++composerNoteRequestSeq, sessionId, workspaceKey };
				composerNoteRequests.push(request);
				notifyComposerNoteRequests();
				return request;
			}

			/** 撤回尚未被消费的请求（超时提示或取消）；返回是否确实移除。 */
			function withdrawComposerNoteRequest(id) {
				const index = composerNoteRequests.findIndex((item) => item.id === id);
				if (index < 0) return false;
				composerNoteRequests.splice(index, 1);
				return true;
			}

			/**
			 * 输入框快捷按钮：只负责可用态、200ms 提示与发起请求。
			 * 由官方 conversation.input.right 槽位渲染在模型选择按钮之前，同时覆盖
			 * 新建会话页与已有会话页；真正的便笺创建仍委托给现有 NoteModule。
			 */
			function NoteComposerButton(props) {
				const input = props.useInput((snapshot) => snapshot);
				const sessionId = typeof props.sessionId === "string" ? props.sessionId : "";
				const hasContent = composerDraftHasContent(input);
				const [busy, setBusy] = react.useState(false);
				const [enabled, setEnabled] = react.useState(() => composerNoteButtonEnabled);
				const resetTimerRef = react.useRef(null);
				const noticeTimerRef = react.useRef(null);
				react.useEffect(() => {
					const sync = () => setEnabled(composerNoteButtonEnabled);
					composerNoteButtonListeners.add(sync);
					sync();
					return () => { composerNoteButtonListeners.delete(sync); };
				}, []);
				react.useEffect(() => () => {
					if (resetTimerRef.current !== null) globalThis.clearTimeout?.(resetTimerRef.current);
					if (noticeTimerRef.current !== null) globalThis.clearTimeout?.(noticeTimerRef.current);
				}, []);
				if (!enabled) return null;
				const disabled = !hasContent || sessionId === "" || busy;
				const label = t("composerNoteFromChat");
				const onClick = () => {
					if (disabled || !composerNoteButtonEnabled) return;
					const request = requestComposerNote(sessionId);
					// 便笺模块可能在隐藏的 HUD 内：先让面板可见，挂载后的 NoteModule 会消费请求。
					openHud(ctx);
					setBusy(true);
					if (resetTimerRef.current !== null) globalThis.clearTimeout?.(resetTimerRef.current);
					resetTimerRef.current = globalThis.setTimeout?.(() => {
						resetTimerRef.current = null;
						setBusy(false);
					}, 500) ?? null;
					if (noticeTimerRef.current !== null) globalThis.clearTimeout?.(noticeTimerRef.current);
					noticeTimerRef.current = globalThis.setTimeout?.(() => {
						noticeTimerRef.current = null;
						if (withdrawComposerNoteRequest(request.id)) toast(t("noteCreateModuleHidden"), "warn");
					}, COMPOSER_NOTE_REQUEST_TIMEOUT_MS) ?? null;
				};
				const button = react.createElement("button", {
					type: "button",
					className: "hud-composer-note",
					disabled,
					"aria-label": label,
					onClick,
				}, react.createElement(Icon, { name: "note", size: 16 }));
				return HudTooltip({
					label,
					side: "top",
					align: "center",
					delayMs: 200,
					children: react.createElement("span", {
						className: "hud-composer-note-wrap",
						"data-disabled": disabled ? "true" : undefined,
					}, button),
				});
			}

			ctx.slots.inject("conversation.input.right", () => ctx.slots.register({
				name: "conversation.input.right",
				id: "awesome-hud-note-from-chat",
				order: 100,
				locale: NS,
			}, NoteComposerButton));

			// —— 模块标题/折叠头 ——
			/**
			 * v0.22.3：HUD 面板内所有展开 / 折叠与下拉箭头统一使用 DSH 官方的 chevron 图形。
			 * 官方 14px 原语缺失时 HudSelectGlyph 会内联同一路径的 SVG，旧版 DSH 外观也一致。
			 */
			function FoldChevron(props) {
				return react.createElement(HudSelectGlyph, { size: props?.size ?? 14, className: props?.className });
			}
			function ModuleHead(props) {
				const foldable = props.foldable ?? true;
				const fold = props.fold ?? false;
				const countTone = ["warn", "success", "error"].includes(props.countTone) ? props.countTone : undefined;
				const headProps = { className: "hud-module-head", "data-fold": foldable ? fold : false, ...(props.headProps !== null && typeof props.headProps === "object" ? props.headProps : {}) };
				if (foldable && props.onToggle) headProps.onClick = () => props.onToggle();
				const title = react.createElement("span", {
					className: typeof props.titleClassName === "string" && props.titleClassName !== "" ? `hud-module-title ${props.titleClassName}` : "hud-module-title",
				}, props.title);
				const count = props.countText === undefined || props.countText === null ? null : react.createElement("span", {
						className: props.pill === false ? "hud-module-count" : "hud-module-count hud-module-pill",
						"data-tone": countTone,
					}, props.countText);
				const inlineCount = count !== null && props.countBesideTitle !== false;
				const leadingIcon = react.createElement(Icon, { name: props.icon });
				if (props.onOpenDialog) {
					const OpenIcon = officialIcon("IconRightUpOutlineRegular");
					return react.createElement("button", {
						type: "button",
						className: "hud-module-head hud-module-dialog-trigger",
						"aria-haspopup": "dialog",
						onClick: props.onOpenDialog,
					}, leadingIcon, react.createElement("span", { className: "hud-module-label" }, title, count),
					react.createElement("span", { className: "hud-module-open-icon", "aria-hidden": "true" },
						OpenIcon === null ? "\u2197" : react.createElement(OpenIcon, { size: 16 })));
				}
				return react.createElement("div", headProps,
					leadingIcon,
					inlineCount ? react.createElement("div", { className: "hud-module-label" }, title, count) : title,
					props.extra ?? null,
					inlineCount ? null : count,
					foldable ? react.createElement("button", {
						type: "button",
						className: "hud-module-fold",
						"data-fold": fold,
						"aria-label": t(fold ? "expandModule" : "collapseModule"),
						onClick: (event) => { event.stopPropagation(); props.onToggle?.(); },
					}, react.createElement(FoldChevron)) : null);
			}

			/**
			 * v0.25.3：便笺模块标题计数——只显示当前便笺数量；达到/超过上限时标黄。
			 * @param count 当前便笺条数。
			 * @param maxCount 已收敛的条数上限。
			 * @returns {{ text: string, tone?: "warn" } | null} 无便笺时不显示标签。
			 */
			function noteCountBadge(count, maxCount) {
				const current = Number.isFinite(count) ? Math.trunc(count) : 0;
				if (current <= 0) return null;
				const warning = Number.isFinite(maxCount) && maxCount > 0 && current >= maxCount;
				return warning ? { text: String(current), tone: "warn" } : { text: String(current) };
			}

			/**
			 * Git 模块标题计数：只展示当前全部变更文件的数量。
			 * 变更区没有文件（全部变更都已完整暂存）时用绿色；只要变更区仍有文件
			 * （包括同一文件既在暂存区、又在变更区的部分暂存），就保持黄色。
			 * @param changedTotal 所有变更文件总数（已暂存与未暂存合并去重后的文件数）。
			 * @param unstagedCount 变更区（未暂存）文件数量。
			 * @returns {{ text: string, tone: "warn" | "success" } | null} 无变更时不显示标签。
			 */
			function gitCountBadge(changedTotal, unstagedCount = 1) {
				const total = Number.isFinite(changedTotal) ? Math.max(0, Math.trunc(changedTotal)) : 0;
				const unstaged = Number.isFinite(unstagedCount) ? Math.max(0, Math.trunc(unstagedCount)) : 0;
				if (total <= 0) return null;
				return { text: String(total), tone: unstaged > 0 ? "warn" : "success" };
			}

			/**
			 * v0.26.1：变更文件面板头部汇总的增删行数。
			 * 同一文件可能同时有暂存与未暂存内容，两组行数分别计入；未跟踪文件没有 git numstat，
			 * 按快照逐文件统计的行数计入新增。只要任一分组缺少可信统计就返回 null，头部不展示合计，
			 * 避免把不完整的数字当成总数。
			 * @param files git 快照中的变更文件数组
			 * @returns {{ added: number, deleted: number } | null}
			 */
			function gitFileDiffTotals(files) {
				if (!Array.isArray(files) || files.length === 0) return null;
				let added = 0;
				let deleted = 0;
				for (const file of files) {
					if (file === null || typeof file !== "object") continue;
					for (const [active, key] of [[file.staged === true, "stagedStats"], [file.unstaged === true, "unstagedStats"]]) {
						if (!active) continue;
						const stats = file[key];
						if (stats !== undefined && stats !== null) {
							if (!Number.isFinite(stats.added) || !Number.isFinite(stats.deleted)) return null;
							added += stats.added;
							deleted += stats.deleted;
						} else if (file.status === "?" && Number.isFinite(file.added)) {
							added += file.added;
						} else {
							// 旧宿主没有分组统计，或该组行数不可用：宁可不显示合计。
							return null;
						}
					}
				}
				return { added, deleted };
			}

			// —— 模块设置（host settings 持久化）——
			function useHudModules() {
				// v0.18.2：面板重挂（切页面 / 关开面板 / 右侧栏开合）时先用「最近一次成功读/写的快照」
				// 渲染首帧，避免闪回旧值；随后仍会重新 GET 对账（其它窗口的改动也能看到）。
				const seed = lastSettingsBody;
				const seedModules = seed?.modules ?? null;
				const seedUsage = lastUsageDisplay ?? seed?.usage ?? null;
				const [modules, setModules] = react.useState(seedModules);
				const [usageDisp, setUsageDisp] = react.useState(seedUsage);
				const [contextSettings, setContextSettings] = react.useState(() => (seed === null ? null : normalizeContextSettings(seed.context)));
				// v0.16.0：模块展示顺序（全局生效，跨会话共享）。
				const [order, setOrder] = react.useState(() => (seed === null ? null : normalizeModuleOrder(seed.order)));
				// v0.21.2：置顶模块键（全局生效；空字符串 = 未置顶）。
				const [pinned, setPinned] = react.useState(() => (seed === null ? "" : pinnedOfSettings(seed)));
				// v0.18.2：面板设置（侧位 + 两处默认开合）；首帧用模块级缓存，宿主返回后对账。
				const [panelSettings, setPanelSettings] = react.useState(() => ({ ...panelPrefs }));
				// v0.20.0：「便笺」模块设置（条数上限）；旧宿主没有该段时保持默认/当前值。
				const [noteSettings, setNoteSettings] = react.useState(() => (seed === null || seed.note === undefined ? defaultNoteSettings() : normalizeNoteSettings(seed.note)));
				// v0.21.0：「git变更」模块设置（列表/文件树）；旧宿主没有该段时保持默认。
				const [gitSettings, setGitSettings] = react.useState(() => (seed === null || seed.git === undefined ? defaultGitSettings() : normalizeGitSettings(seed.git)));
				// v0.29.0：「提交信息生成模型」设置（设置页草稿，随保存设置落盘）。
				const [commitAiSettings, setCommitAiSettings] = react.useState(() => (seed === null || seed.commitAi === undefined ? defaultCommitAiSettings() : normalizeCommitAiSettings(seed.commitAi)));
				// 「计划清单」模块设置（点击计划清单时的默认展示位置）；旧宿主没有该段时保持默认浮窗。
				const [planSettings, setPlanSettings] = react.useState(() => (seed === null || seed.plans === undefined ? defaultPlansSettings() : normalizePlansSettings(seed.plans)));
				// v0.22.0：「产物」模块设置（最大展示数量 + 监控格式）；旧宿主没有该段时保持默认。
				const [outputsSettings, setOutputsSettings] = react.useState(() => (seed === null || seed.outputs === undefined ? defaultOutputSettings() : normalizeOutputSettings(seed.outputs)));
				const latestRef = react.useRef(seedModules);
				const usageRef = react.useRef(seedUsage);
				const contextRef = react.useRef(seed === null ? null : normalizeContextSettings(seed.context));
				const orderRef = react.useRef(seed === null ? null : normalizeModuleOrder(seed.order));
				const pinnedRef = react.useRef(seed === null ? "" : pinnedOfSettings(seed));
				const panelRef = react.useRef({ ...panelPrefs });
				const noteRef = react.useRef(noteSettings);
				const gitRef = react.useRef(gitSettings);
				const commitAiRef = react.useRef(commitAiSettings);
				const planRef = react.useRef(planSettings);
				const outputsRef = react.useRef(outputsSettings);
				const editRevisionRef = react.useRef(0);
				const saveQueueRef = react.useRef(Promise.resolve());
				react.useEffect(() => {
					let alive = true;
					const initialRevision = editRevisionRef.current;
					ensurePanelPrefs();
					// 每次挂载都重新读取：面板会随页面切换/关开/右侧栏开合重挂，必须拿到最新设置。
					getSettings().then((body) => {
						// 用户已确认过新设置时，忽略较晚返回的旧初始化快照。
						if (!alive || editRevisionRef.current !== initialRevision) return;
						rememberSettingsBody(body);
						const acceptedUsage = acceptUsageDisplay(body.usage);
						latestRef.current = body.modules ?? null;
						usageRef.current = acceptedUsage;
						contextRef.current = normalizeContextSettings(body.context);
						orderRef.current = normalizeModuleOrder(body.order);
						pinnedRef.current = pinnedOfSettings(body);
						// 旧宿主没有 panel 段：保持当前缓存（镜像/上次确认的值），不要用默认值覆盖。
						// v0.20.0：旧宿主响应也没有 style 字段 —— 用「当前样式」补齐，避免用户切到边栏后
						// 被宿主的旧 schema 回显打回卡片；未知值交给 normalizePanelSettings 收敛为 card。
						const hostPanelRaw = body.panel;
						if (hostPanelRaw !== null && hostPanelRaw !== undefined && typeof hostPanelRaw === "object") {
							const hostStyle = hostPanelRaw.style === "sidebar" || hostPanelRaw.style === "card"
								? hostPanelRaw.style
								: panelRef.current.style;
							const nextPanel = normalizePanelSettings({ ...hostPanelRaw, style: hostStyle });
							// 宿主为权威值：同步回模块级缓存与首帧镜像（不重推当前开合，避免面板被莫名关掉/打开）。
							applyPanelPrefs(nextPanel);
							panelRef.current = nextPanel;
						}
						setModules(body.modules ?? null);
						setUsageDisp(acceptedUsage);
						setContextSettings(normalizeContextSettings(body.context));
						setOrder(normalizeModuleOrder(body.order));
						setPinned(pinnedOfSettings(body));
						setPanelSettings({ ...panelRef.current });
						// v0.20.0：便笺设置——宿主有该段才更新，旧宿主保持当前值。
						if (body.note !== undefined && body.note !== null) {
							const nextNote = normalizeNoteSettings(body.note);
							noteRef.current = nextNote;
							setNoteSettings(nextNote);
						}
						// v0.21.0：git 变更查看方式——宿主有该段才更新，旧宿主保持当前值。
						if (body.git !== undefined && body.git !== null) {
							const nextGit = normalizeGitSettings(body.git);
							gitRef.current = nextGit;
							setGitSettings(nextGit);
						}
						// v0.29.0：提交信息生成设置——宿主有该段才更新，旧宿主保持当前值。
						if (body.commitAi !== undefined && body.commitAi !== null) {
							const nextCommitAi = normalizeCommitAiSettings(body.commitAi);
							commitAiRef.current = nextCommitAi;
							setCommitAiSettings(nextCommitAi);
						}
						// 「计划清单」打开方式——宿主有该段才更新，旧宿主保持当前值。
						if (body.plans !== undefined && body.plans !== null) {
							const nextPlans = normalizePlansSettings(body.plans);
							planRef.current = nextPlans;
							setPlanSettings(nextPlans);
						}
						// v0.22.0：「产物」设置——同样只在宿主返回该段时更新。
						if (body.outputs !== undefined && body.outputs !== null) {
							const nextOutputs = normalizeOutputSettings(body.outputs);
							outputsRef.current = nextOutputs;
							setOutputsSettings(nextOutputs);
						}
					}).catch(() => {
						if (!alive || editRevisionRef.current !== initialRevision) return;
						// 读取失败时保留首帧种子（上次成功读/写的值），不要把已确认的设置重置回默认；
						// 只有本次运行还没有任何成功快照时才回落到默认值。
						if (seed !== null && seed !== undefined) return;
						setModules(null);
						setUsageDisp(null);
						setContextSettings(null);
					});
					return () => { alive = false; };
				}, []);
				const save = react.useCallback((nextModules, nextUsage, nextOrder, nextContext, nextPanel, nextNote, nextGit, nextPinned, nextOutputs, nextPlans, nextCommitAi) => {
					// 设置按确认顺序串行写入，避免连续确认时旧请求后完成并覆盖新值。
					const operation = saveQueueRef.current
						.catch(() => undefined)
						.then(() => call("settings", { modules: nextModules, usage: nextUsage, context: nextContext, order: nextOrder, panel: nextPanel, note: nextNote, git: nextGit, pinned: nextPinned, outputs: nextOutputs, plans: nextPlans, commitAi: nextCommitAi }));
					saveQueueRef.current = operation;
					operation.catch((error) => {
						toast(interpolate(t("settingsSaveFailed"), { detail: error?.message ?? String(error) }));
					});
					return operation;
				}, []);
				// v0.16.0：第三个参数是模块顺序（完整排列）；不传则保持当前顺序。
				// 第四个参数是上下文模块设置（分段进度条 / 会话统计 / Token 用量）。
				// v0.18.2：第五个参数是「HUD 面板设置」（侧位 + 两处默认开合）。
				// v0.21.2：第八个参数是置顶模块键（空字符串 = 取消置顶）。
				const updateSettings = react.useCallback((modulesPatch, usagePatch, orderPatch, contextPatch, panelPatch, notePatch, gitPatch, pinnedPatch, outputsPatch, plansPatch, commitAiPatch) => {
					const nextModules = { ...(latestRef.current ?? defaultModules()), ...modulesPatch };
					const nextUsage = acceptUsageDisplay({ ...(usageRef.current ?? defaultUsageDisplay()), ...usagePatch }) ?? defaultUsageDisplay();
					const nextOrder = orderPatch === undefined ? (orderRef.current ?? defaultModuleOrder()) : normalizeModuleOrder(orderPatch);
					const nextContext = contextPatch === undefined ? (contextRef.current ?? defaultContextSettings()) : normalizeContextSettings(contextPatch);
					const nextPanel = normalizePanelSettings(panelPatch === undefined ? panelRef.current : { ...panelRef.current, ...panelPatch });
					const nextNote = normalizeNoteSettings(notePatch === undefined ? noteRef.current : { ...noteRef.current, ...notePatch });
					const composerButtonChanged = nextNote.composerButton !== noteRef.current.composerButton;
					const noteDestinationChanged = nextNote.destination !== noteRef.current.destination;
					const nextGit = normalizeGitSettings(gitPatch === undefined ? gitRef.current : { ...gitRef.current, ...gitPatch });
					const gitShowFilesChanged = nextGit.showFiles !== gitRef.current.showFiles;
					const gitDestinationChanged = nextGit.destination !== gitRef.current.destination;
					const gitShowLocalChangesChanged = nextGit.showLocalChanges !== gitRef.current.showLocalChanges;
					// 「计划清单」打开方式整包收敛（destination）。
					const nextPlans = normalizePlansSettings(plansPatch === undefined ? planRef.current : { ...planRef.current, ...plansPatch });
					const planDestinationChanged = nextPlans.destination !== planRef.current.destination;
					// v0.22.0：「产物」设置整包收敛（maxCount + extensions 必须同时合法）。
					const nextOutputs = normalizeOutputSettings(outputsPatch === undefined ? outputsRef.current : outputsPatch);
					const nextPinned = pinnedPatch === undefined ? pinnedRef.current : normalizePinned(pinnedPatch);
					// v0.29.0：提交信息生成模型与思考等级随设置页草稿一起提交。
					const nextCommitAi = normalizeCommitAiSettings(commitAiPatch === undefined ? commitAiRef.current : commitAiPatch);
					const commitAiChanged = nextCommitAi.provider !== commitAiRef.current.provider || nextCommitAi.model !== commitAiRef.current.model || nextCommitAi.reasoningEffort !== commitAiRef.current.reasoningEffort;
					editRevisionRef.current += 1;
					latestRef.current = nextModules;
					usageRef.current = nextUsage;
					contextRef.current = nextContext;
					orderRef.current = nextOrder;
					// 面板设置立即写入模块级缓存：面板位置与开合默认值要马上生效，不等请求返回。
					applyPanelPrefs(nextPanel);
					panelRef.current = nextPanel;
					noteRef.current = nextNote;
					gitRef.current = nextGit;
					planRef.current = nextPlans;
					outputsRef.current = nextOutputs;
					pinnedRef.current = nextPinned;
					commitAiRef.current = nextCommitAi;
					setModules(nextModules);
					setUsageDisp(nextUsage);
					setContextSettings(nextContext);
					setOrder(nextOrder);
					setPanelSettings(nextPanel);
					setNoteSettings(nextNote);
					setGitSettings(nextGit);
					setPlanSettings(nextPlans);
					setOutputsSettings(nextOutputs);
					setPinned(nextPinned);
					setCommitAiSettings(nextCommitAi);
					const operation = save(nextModules, nextUsage, nextOrder, nextContext, nextPanel, nextNote, nextGit, nextPinned, nextOutputs, nextPlans, nextCommitAi);
					// 旧宿主不认识 panel：提示一次「重启后生效」，其余设置照常保存。
					operation.then((body) => {
						// 写入成功：刷新「最近一次成功快照」，面板重挂时首帧即为最新值。
						rememberSettingsBody(body);
						// v0.22.0：产物上限/格式改动后立即重拉一次产物列表，不必等下一轮 5s 轮询。
						if (body !== null && body !== undefined && body.ok === true) notifyOutputsChanged();
						const hostOutdated = body !== null && body !== undefined && body.ok === true
							&& (body.panel === undefined || body.git?.view === undefined || body.outputs === undefined
								|| (composerButtonChanged && typeof body.note?.composerButton !== "boolean")
								|| (noteDestinationChanged && nextNote.destination === "sidebar" && body.note?.destination !== "sidebar")
								|| (gitShowFilesChanged && body.git?.showFiles !== nextGit.showFiles)
								|| (gitDestinationChanged && nextGit.destination === "sidebar" && body.git?.destination !== "sidebar")
								|| (gitShowLocalChangesChanged && typeof body.git?.showLocalChanges !== "boolean")
								|| (planDestinationChanged && nextPlans.destination === "sidebar" && body.plans?.destination !== "sidebar")
								|| (commitAiChanged && (body.commitAi === undefined || body.commitAi === null)));
						if (hostOutdated) toast(t("settingsHostOutdated"), "warn");
					}).catch(() => undefined);
					return operation;
				}, [save]);
				// v0.21.2：第九项是置顶模块键（空字符串 = 未置顶）。
				return [modules, usageDisp, updateSettings, order, contextSettings, panelSettings, noteSettings, gitSettings, pinned, outputsSettings, planSettings, commitAiSettings];
			}

			// —— 会话模块（不可折叠；右上角设置按钮）——
			const MODULE_LABELS = {
				context: () => t("contextModule"),
				git: () => t("gitModule"),
				outputs: () => t("outputsModule"),
				sidechat: () => t("sidechatModule"),
				subagents: () => t("subagentsModule"),
				tasks: () => t("tasksModule"),
				mcp: () => t("mcpModule"),
				balance: () => t("balanceModule"),
				plans: () => t("plansModule"),
				note: () => t("noteModule"),
				todo: () => t("todoModule"),
				plugins: () => t("pluginsModule"),
			};

			/**
			 * 拖动排序：按指针落点找出目标槽位（槽位取拖动开始时的原始布局，不受预览位移影响）。
			 * 指在最后一张卡片下半部分或列表外时落到最后一位。
			 */
			function moduleDropIndex(tops, step, relY) {
				if (tops.length === 0) return -1;
				const index = tops.findIndex((top) => relY < top + step / 2);
				return index === -1 ? tops.length - 1 : index;
			}

			/**
			 * 拖动排序的预览顺序：把 key 插到目标下标（先移除再插入）。
			 * 目标下标按原始槽位计算，与 key 原来的位置无关。
			 * v0.21.2 修复（issue：置顶恒在首位）：floorIndex 为可落位的最小下标——
			 * 置顶模块占据首位（下标 0）时传 1，其他卡片不得被拖到它上方。
			 */
			function previewModuleOrder(order, key, index, floorIndex = 0) {
				const from = order.indexOf(key);
				if (from === -1) return order.slice();
				const target = Math.max(floorIndex, Math.min(index, order.length - 1));
				const next = order.slice();
				next.splice(from, 1);
				next.splice(target, 0, key);
				return next;
			}

			/** 两个顺序数组是否完全一致（拖动预览去重用）。 */
			function sameOrder(left, right) {
				if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
				return left.every((value, index) => value === right[index]);
			}

			/**
			 * 预览顺序只包含当前可见的模块键；落盘前按完整顺序还原，
			 * 让不可见/不可用而被过滤掉的键（例如未启用的用量模块）保持原位置。
			 * v0.21.2 修复（issue：置顶恒在首位）：pinnedKey 非空时把该键提升到最前，
			 * 防止拖动/迁移写入的顺序把置顶模块压到下面（渲染层不再单独兜底）。
			 */
			function mergePreviewOrder(fullOrder, visibleOrder, previewOrder, pinnedKey = "") {
				const visible = new Set(visibleOrder);
				let cursor = 0;
				const merged = fullOrder.map((key) => (visible.has(key) ? previewOrder[cursor++] : key));
				if (typeof pinnedKey === "string" && pinnedKey !== "") {
					return [pinnedKey, ...merged.filter((key) => key !== pinnedKey)];
				}
				return merged;
			}

			/**
			 * 行高不一致的列表（待办）拖动落点：按指针在原始条目里的上半/下半区判定目标下标。
			 * tops/heights 必须与当前 DOM 顺序一一对应。
			 */
			function dropIndexAt(tops, heights, relY) {
				if (tops.length === 0) return -1;
				for (let index = 0; index < tops.length; index += 1) {
					if (relY < tops[index] + (heights[index] ?? 0) / 2) return index;
				}
				return tops.length - 1;
			}

			/**
			 * v0.20.1：按指针相对列表的纵向位置求落点，允许指针在列表外。
			 * 指针在列表上方 → 首位；在下方 → 末位；列表内沿用 {@link dropIndexAt}。
			 * 拖动时指针移出模块后松手，也能落到首/末位，而不是回退原位。
			 * @param tops 每个条目相对列表顶部的原始 top。
			 * @param heights 每个条目的高度。
			 * @param relY 指针相对列表顶部的纵向位置（允许为负/超出）。
			 * @param count 可放置的条目数（未完成条目数）。
			 * @returns 落点下标；没有可放置条目时返回 -1。
			 */
			function dragIndexForPointer(tops, heights, relY, count) {
				if (!Array.isArray(tops) || tops.length === 0 || !Number.isFinite(relY)) return -1;
				const limit = Number.isSafeInteger(count) && count > 0 ? count : tops.length;
				if (relY < (tops[0] ?? 0)) return 0;
				const last = tops.length - 1;
				const lastBottom = (tops[last] ?? 0) + (heights[last] ?? 0);
				if (relY > lastBottom) return Math.max(0, limit - 1);
				const index = dropIndexAt(tops, heights, relY);
				return index === -1 ? -1 : Math.min(Math.max(0, index), limit - 1);
			}

			/**
			 * 行高不一致时的拖动预览位移：按预览顺序重新堆叠各条目的高度，
			 * 返回「id → 相对原始位置的 translateY」。这样多行文本的待办也能精确让位。
			 */
			function previewOffsets(order, previewOrder, tops, heights, gap) {
				const heightById = {};
				for (let index = 0; index < order.length; index += 1) heightById[order[index]] = heights[index] ?? 0;
				const targetTop = {};
				let y = tops.length > 0 ? tops[0] : 0;
				for (const id of previewOrder) {
					targetTop[id] = y;
					y += (heightById[id] ?? 0) + gap;
				}
				const offsets = {};
				for (let index = 0; index < order.length; index += 1) {
					const id = order[index];
					offsets[id] = targetTop[id] === undefined ? 0 : targetTop[id] - tops[index];
				}
				return offsets;
			}

			/**
			 * v0.25.3：便笺图片拖动是否达到激活阈值。
			 * 只接受明显且以水平方向为主的位移，普通点击与轻微抖动不进入拖动。
			 * @param startX 按下时指针横坐标。
			 * @param startY 按下时指针纵坐标。
			 * @param currentX 当前指针横坐标。
			 * @param currentY 当前指针纵坐标。
			 * @returns 是否已经越过 8px 激活阈值。
			 */
			function noteImageDragReached(startX, startY, currentX, currentY) {
				const values = [startX, startY, currentX, currentY];
				if (!values.every(Number.isFinite)) return false;
				const dx = currentX - startX;
				const dy = currentY - startY;
				return Math.abs(dx) >= 8 && Math.abs(dx) > Math.abs(dy);
			}

			function folderIcon() {
				return officialIcon("IconFolderCloseRegular")
					? react.createElement(OfficialIcon, { name: "IconFolderCloseRegular", size: 16, color: "currentColor" })
					: react.createElement(Icon, { name: "folder", size: 16 });
			}

			function folderPathLine(path) {
				return react.createElement("div", { key: path, className: "hud-folder-path-line" },
					folderIcon(), react.createElement("span", { className: "hud-hovercard-path" }, path));
			}

			/** 展开状态仅属于当前工作区。菜单保存目标路径，避免点击更多时折叠列表。 */
			function WorkspaceFolders(props) {
				const [expanded, setExpanded] = react.useState(false);
				const [menu, setMenu] = react.useState(null);
				// 每行宽度相同，整组共用一次测距与订阅。
				const foldersRef = react.useRef(null);
				const layout = useHoverCardLayout(foldersRef);
				const count = props.folders.length - 1;
				const rows = expanded ? props.folders : props.folders.slice(0, 1);
				return react.createElement("div", { className: "hud-folders", ref: foldersRef },
					...rows.map((path, index) => {
						const toggle = index === 0 && count > 0;
						const trimmed = path.replace(/[\\/]+$/u, "");
						const cut = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\")) + 1;
						const name = trimmed.slice(cut) || path;
						const parent = trimmed.slice(0, cut);
						const open = event => {
							event.preventDefault();
							event.stopPropagation();
							setMenu({ path, ...menuAnchorFrom(event) });
						};
						const anchor = react.createElement("div", {
							key: path, className: "hud-name-row hud-folder-row", "data-child": index > 0, "data-first-child": index === 1,
							onContextMenu: open,
						},
							react.createElement(toggle ? "button" : "span", {
								className: "hud-folder-body", title: officialControl("HoverCard") ? undefined : path, tabIndex: 0,
								...(toggle ? { type: "button", "aria-expanded": expanded, onClick: () => setExpanded(value => !value) } : {}),
							},
								folderIcon(),
								react.createElement("span", { className: "hud-folder-name" }, name),
								toggle ? react.createElement("span", { className: "hud-folder-count" }, "+" + count)
									: parent ? react.createElement("span", { className: "hud-folder-parent" },
										"· ", /^(?:[A-Za-z]:)?[\\/]$/u.test(parent) ? parent : parent.slice(0, -1)) : null),
							react.createElement("button", {
								type: "button", className: "hud-more-btn", "data-hud-more": "folder",
								"aria-label": t("moreActions") + " · " + name, "aria-haspopup": "menu",
								"aria-expanded": menu?.path === path, title: t("moreActions"), onClick: open,
							}, moreIcon()));
						return HudHoverCard({
							key: path, anchor, content: folderPathLine(path), openDelayMs: 200,
							side: layout.side, gap: layout.gap, disabled: menu !== null,
						});
					}),
					menu && react.createElement(HudMenu, {
						items: folderMenuItems({ ...props, t }, menu.path),
						label: menu.path, x: menu.x, y: menu.y, onClose: () => setMenu(null),
					}));
			}

			/**
			 * v0.25.3：便笺图片拖动落点（按被拖图片中心最近的原始槽位）。
			 * 调用方已把按下时的抓取偏移折算进 center，避免按在缩略图边缘时一移动就跳槽。
			 * @param lefts 每个槽位相对缩略图栏左缘的原始左坐标。
			 * @param widths 每个槽位的宽度。
			 * @param center 被拖图片当前中心，与 lefts 使用同一坐标系。
			 * @returns 目标槽位下标；无槽位或坐标非法时返回 -1。
			 */
			function noteImageDropIndex(lefts, widths, center) {
				if (!Array.isArray(lefts) || lefts.length === 0 || !Number.isFinite(center)) return -1;
				let best = 0;
				let bestDistance = Infinity;
				for (let index = 0; index < lefts.length; index += 1) {
					const width = Number.isFinite(widths?.[index]) ? widths[index] : 0;
					const slotCenter = lefts[index] + width / 2;
					const distance = Math.abs(center - slotCenter);
					if (distance < bestDistance) {
						bestDistance = distance;
						best = index;
					}
				}
				return best;
			}

/* @include settings */
			function SessionModelRow(props) {
				const area = react.useRef(null);
				const layout = useHoverCardLayout(area);
				// 只在实际展示的相邻项之间插入中点，关闭思考或团队协作时不留下占位。
				const info = props.modelInfo;
				const team = info && props.agentTeamEnabled === true;
				const modelItems = [
					props.providerLabel && react.createElement("span", {
						key: "provider", className: "hud-model-provider",
					}, props.providerLabel),
					info && react.createElement("span", {
						key: "model", className: "hud-model-text",
					}, info.model),
					info?.effort && react.createElement("span", {
						key: "effort", className: "hud-model-effort",
					}, info.effort),
					team && react.createElement("span", {
						key: "team", className: "hud-model-team-icon", role: "img",
						"aria-label": t("sessionTeamTitle"),
					}, react.createElement(Icon, { name: "ic-agents-outline-medium", size: 16, color: "inherit" })),
				].filter(Boolean);
				// 整行共用官方悬停框，避免在分隔点和不同字段之间移动时重复计时。
				const modelText = info?.effort ? info.model + t("sessionEffortSeparator") + info.effort : info?.model;
				const teamLabel = team ? t("sessionTeamBadge") : null;
				const anchor = react.createElement("div", {
					className: "hud-model-row", "data-level": info?.level,
					title: officialControl("HoverCard") ? undefined : [props.providerLabel, modelText, teamLabel].filter(Boolean).join(" · "),
				}, modelItems.flatMap((item, index) => index === 0 ? [item] : [
					react.createElement("span", { key: "sep-" + index, className: "hud-model-sep", "aria-hidden": "true" }, "·"),
					item,
				]));
				const content = react.createElement("div", { className: "hud-hovercard hud-model-card" },
					props.providerLabel ? react.createElement("div", { className: "hud-model-card-provider" },
						react.createElement("span", { className: "hud-model-card-dot", "aria-hidden": "true" }),
						react.createElement("span", null, props.providerLabel)) : null,
					info ? react.createElement("div", { className: "hud-model-badges" },
						react.createElement("span", { className: "hud-model-badge", "data-level": info.level }, modelText),
						team ? react.createElement("span", { className: "hud-model-badge", "data-team": "true" }, teamLabel) : null) : null);
				return react.createElement("div", { className: "hud-model-hover", ref: area },
					HudHoverCard({ anchor, content, openDelayMs: 200, disabled: props.disabled, ...layout }));
			}

			function SessionModule(props) {
				// v0.17.0：齿轮不再打开设置菜单，而是打开设置弹窗（选项一致，按模块分卡片）。
				const [settingsOpen, setSettingsOpen] = react.useState(false);
				// v0.25.2：整个会话模块共用鼠标悬停态；仅鼠标指针触发，触屏/笔/键盘聚焦不切换用时。
				const [moduleHovered, setModuleHovered] = react.useState(false);
				const onModulePointerEnter = (event) => {
					if (settingsOpen) return;
					const type = event?.pointerType;
					if (type === undefined || type === "" || type === "mouse") setModuleHovered(true);
				};
				const onModulePointerLeave = () => setModuleHovered(false);
				// v0.25.3：HUD 设置打开/关闭都会接管指针；任一次状态切换都清掉会话悬停态，
				// 这样关闭设置后鼠标仍在模块外时，状态标签立即恢复文字而不是残留实时用时。
				react.useEffect(() => { setModuleHovered(false); }, [settingsOpen]);
				const closeSettings = react.useCallback(() => { setModuleHovered(false); setSettingsOpen(false); }, []);
				const openSettings = react.useCallback(() => { setModuleHovered(false); setSettingsOpen(true); }, []);
				const settingsDialog = settingsOpen ? react.createElement(SettingsDialog, {
					// v0.28.1：Git 卡片的生成模型配置页需要会话所属模型目录。
					sessionId: props.sessionId,
					modules: props.modules,
					usage: props.usage,
					context: props.context,
					order: props.order,
					// v0.18.2：「HUD 面板设置」草稿来源 + 用量行置灰原因。
					panel: props.panel,
					// v0.20.0：「便笺」模块设置（条数上限）。
					note: props.note,
					// v0.21.0：「git变更」模块设置（列表/文件树）。
					git: props.git,
					// v0.29.0：提交信息生成模型与思考等级（设置页草稿来源）。
					commitAi: props.commitAi,
					// 「计划清单」模块设置（点击计划清单时的默认展示位置）。
					plans: props.plans,
					// 官方「本地变更」插件是否启用：每次打开设置时重新读取槽位注册，插件启停后立即生效。
					localChangesAvailable: officialLocalChangesAvailable(ctx.get?.("slots") ?? ctx.slots),
					// v0.22.0：「产物」模块设置（最大展示数量 + 监控文件格式）。
					outputs: props.outputs,
					// v0.21.2：置顶模块键（空字符串 = 未置顶）。
					pinned: props.pinnedModule,
					// v0.18.3：本页不展示的模块在左栏置灰只读（保留真实开关状态）。
					lockedModules: props.lockedModules,
					balanceAvailable: props.balanceAvailable,
					usageAvailability: props.usageAvailability,
					usageReasons: props.usageReasons,
					onClose: closeSettings,
					onConfirm: (draft, usageDraft, orderDraft, contextDraft, panelDraft, noteDraft, gitDraft, pinnedDraft, outputsDraft, plansDraft, commitAiDraft) => {
						props.onSettingsChange(draft, usageDraft, orderDraft, contextDraft, panelDraft, noteDraft, gitDraft, pinnedDraft, outputsDraft, plansDraft, commitAiDraft);
						closeSettings();
					},
				}) : null;
				return react.createElement("div", {
					className: "hud-section",
					onPointerEnter: onModulePointerEnter,
					onPointerLeave: onModulePointerLeave,
					onPointerCancel: onModulePointerLeave,
					"data-hud-session": "",
				},
					react.createElement("div", { className: "hud-module-head" },
						react.createElement(WorkspaceTitle, {
							workspaceTitle: props.workspaceTitle,
							folders: props.folders,
							workspacePath: props.workspacePath,
							// v0.24.3：名称悬停框展示「创建于 …」。
							workspaceCreatedAt: props.workspaceCreatedAt,
							canRename: props.canRenameWorkspace,
							renameReason: props.workspaceRenameReason,
							onRename: props.onRenameWorkspace,
							onEdit: props.onEditWorkspace,
							onCopyName: props.onCopyWorkspaceName,
						}),
						react.createElement("button", {
							type: "button",
							className: "hud-settings-btn",
							"aria-label": t("settingsTitle"),
							title: t("settingsTitle"),
							"aria-haspopup": "dialog",
							"aria-expanded": settingsOpen,
							// v0.20.1 修复：先刷新用量可用性再打开弹窗（插件启停发生在插件管理页，
							// 只靠 60s 轮询会让设置里短暂显示上一次的可用状态）。
							onClick: () => { props.onUsageRefresh?.(); openSettings(); },
						}, react.createElement(Icon, { name: "settings", color: "var(--dsw-alias-label-primary)" })),
						settingsDialog),
					react.createElement("div", { className: "hud-session-meta" },
						props.folders?.length ? react.createElement(WorkspaceFolders, {
							key: JSON.stringify([props.workspaceId, props.folders]), folders: props.folders,
							desktopAvailable: props.desktopAvailable, fileManager: props.fileManager,
							onRevealWorkspace: props.onRevealWorkspace, onCopyWorkspacePath: props.onCopyWorkspacePath,
						}) : null,
						// v0.18.1：新建会话页（无会话/空白会话）不展示会话标题与状态徽标。
						props.hasSession === false ? null : react.createElement("div", { className: "hud-session-name-row" },
							react.createElement(SessionTitleRow, {
								sessionTitle: props.sessionTitle,
								pinned: props.pinned,
								canRename: props.canRenameSession,
								canPin: props.canPin,
								pinReason: props.pinReason,
								canFork: props.canFork,
								canCopy: props.canCopySession,
								canArchive: props.canArchive,
								archived: props.archived,
								onRename: props.onRename,
								onTogglePin: props.onTogglePin,
								onFork: props.onFork,
								onCopyId: props.onCopySessionId,
								onCopyName: props.onCopySessionName,
								onArchive: props.onArchive,
								statusKind: props.statusKind,
								statusText: props.statusText,
								// v0.25.1：活动状态标签每秒刷新用时；悬停框仍用原始状态文案。
								statusKey: props.statusKey,
								sessionId: props.sessionId,
								sessionActivity: props.sessionActivity,
								// v0.25.2：整个会话模块的鼠标悬停态传给标题行，由状态标签决定是否显示用时。
								moduleHovered,
								// v0.24.3：名称悬停框展示会话路径与相对时间。
								agentPreset: props.agentPreset,
								// v0.27.11：工作树会话在智能体模式下方显示分支与基点。
								sessionWorktree: props.sessionWorktree,
								sessionPath: props.sessionPath,
								sessionUpdatedAt: props.sessionUpdatedAt,
							})),
						!props.providerLabel && !props.modelInfo ? null : react.createElement(SessionModelRow, {
							providerLabel: props.providerLabel,
							modelInfo: props.modelInfo,
							agentTeamEnabled: props.agentTeamEnabled,
							disabled: settingsOpen,
						})));
			}

			/**
			 * 工作区标题（v0.18.1）：hover 灰底；点击在鼠标位置打开菜单；
			 * 重命名时原位变输入框——失焦或 Enter 提交、Esc 取消，不提供取消/确认按钮。
			 */
			function WorkspaceTitle(props) {
				const [menu, setMenu] = react.useState(null);
				const [editing, setEditing] = react.useState(false);
				const [draft, setDraft] = react.useState("");
				const draftRef = react.useRef("");
				const committing = react.useRef(false);
				const inputRef = react.useRef(null);
				const title = props.workspaceTitle ?? "";
				const workspaceIcon = react.createElement("span", { className: "hud-workspace-cube", "aria-hidden": "true" },
					officialIcon("IconCubeOutlineRegular")
						? react.createElement(OfficialIcon, { name: "IconCubeOutlineRegular", size: 16, color: "currentColor" })
						: react.createElement("svg", { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeLinejoin: "round" },
							react.createElement("path", { d: "M8 1 14 4.4V11.6L8 15 2 11.6V4.4ZM2 4.4 8 8l6-3.6M8 8v7" })));
				// v0.24.3：名称区容器（测距用）与官方悬停框的横向 gap。
				const nameAreaRef = react.useRef(null);
				const hoverLayout = useHoverCardLayout(nameAreaRef);
				const updateDraft = (value) => { draftRef.current = value; setDraft(value); };
				const stopEdit = () => { committing.current = false; setEditing(false); updateDraft(""); };
				const commitEdit = async () => {
					if (committing.current) return;
					const next = draftRef.current.trim();
					// 空白或未改动：直接退出编辑态，不发请求也不提示。
					if (next === "" || next === title) { stopEdit(); return; }
					committing.current = true;
					try {
						await props.onRename?.(next);
						toast(t("workspaceRenameDone"), "success");
					} catch (error) {
						// 失败按官方弹窗语义退回原名：输入不保留，避免界面与真实工作区名不一致。
						toast(interpolate(t("workspaceRenameFailed"), { detail: error?.message ?? String(error) }), "error");
					} finally {
						stopEdit();
					}
				};
				const startEdit = () => {
					if (props.canRename !== true) return;
					updateDraft(title);
					committing.current = false;
					setEditing(true);
				};
				// 编辑态：自动聚焦并全选，便于直接覆盖输入。
				react.useEffect(() => {
					if (!editing) return undefined;
					const el = inputRef.current;
					if (el === null || el === undefined) return undefined;
					if (typeof el.focus === "function") el.focus();
					if (typeof el.select === "function") el.select();
					return undefined;
				}, [editing]);
				// 点击其他区域即提交：文档级 pointerdown，命中输入框内部则忽略。
				react.useEffect(() => {
					if (!editing) return undefined;
					if (typeof document === "undefined" || typeof document.addEventListener !== "function") return undefined;
					const onPointerDown = (event) => {
						const el = inputRef.current;
						const target = event?.target ?? null;
						if (el !== null && el !== undefined && target !== null && typeof el.contains === "function" && el.contains(target)) return;
						commitEdit();
					};
					document.addEventListener("pointerdown", onPointerDown, true);
					return () => document.removeEventListener("pointerdown", onPointerDown, true);
				}, [editing]);
				const openMenu = (event) => {
					if (editing) return;
					event?.preventDefault?.();
					event?.stopPropagation?.();
					const anchor = menuAnchorFrom(event);
					setMenu({ x: anchor.x, y: anchor.y });
				};
				/**
				 * v0.22.1：左键直接进入重命名；工作区不可重命名时退回菜单，右键始终开菜单。
				 * 这样「改名」不再需要先进菜单再点一次。
				 */
				const onNameClick = (event) => {
					if (props.canRename === true) {
						event?.preventDefault?.();
						event?.stopPropagation?.();
						startEdit();
						return;
					}
					openMenu(event);
				};
				const items = workspaceMenuItems({ ...props, t, onRename: startEdit });
				const menuNode = menu === null ? null : react.createElement(HudMenu, {
					items,
					x: menu.x,
					y: menu.y,
					label: t("workspaceMenuLabel"),
					onClose: () => setMenu(null),
				});
				if (editing) {
					return react.createElement(react.Fragment, null,
						react.createElement("span", { className: "hud-workspace-edit-row" },
							workspaceIcon,
							react.createElement("input", {
								...IME_INPUT_PROPS,
								ref: inputRef,
								type: "text",
								className: "hud-workspace-edit",
								value: draft,
								maxLength: 200,
								placeholder: title,
								"aria-label": t("workspaceRenameTitle"),
								onChange: (event) => updateDraft(event.target.value),
								onKeyDown: (event) => {
									if (isImeComposing(event)) return;
									if (event.key === "Enter") { event.preventDefault(); commitEdit(); }
									else if (event.key === "Escape") { event.preventDefault(); stopEdit(); }
								},
							})),
						menuNode);
				}
				// v0.24.3：名称行 = 名称按钮 + 悬浮才出现的「···」（官方「更多」同款图标）。
				// 整行外包官方名称悬停框；原生 title 移除，避免与官方悬停框叠着弹两个提示。
				const nameRow = react.createElement("span", {
					className: "hud-name-row",
					// v0.24.3：整行都是热区——空白处点击与右键等价于点名称（点在名称/「···」上时不重复触发）。
					onClick: (event) => { if (event.target !== event.currentTarget) return; onNameClick(event); },
					onContextMenu: (event) => { if (event.target !== event.currentTarget) return; openMenu(event); },
				},
					workspaceIcon,
					react.createElement("button", {
						type: "button",
						className: "hud-module-title hud-workspace-name",
						"aria-haspopup": "menu",
						"aria-expanded": menu !== null,
						// v0.22.1：左键改名（不可改名时开菜单），右键开菜单。
						onClick: onNameClick,
						onContextMenu: openMenu,
					}, title),
					react.createElement("button", {
						type: "button",
						className: "hud-more-btn",
						"data-hud-more": "workspace",
						onContextMenu: openMenu,
						"aria-label": t("moreActions"),
						"aria-haspopup": "menu",
						"aria-expanded": menu !== null,
						title: t("moreActions"),
						onClick: (event) => {
							event.preventDefault();
							event.stopPropagation();
							const el = event.currentTarget;
							if (el === null || el === undefined || typeof el.getBoundingClientRect !== "function") { setMenu({ x: HUD_MENU_MARGIN, y: HUD_MENU_MARGIN }); return; }
							const rect = el.getBoundingClientRect();
							setMenu({ x: rect.left, y: rect.bottom + 4 });
						},
					}, moreIcon()));
				const hoverPaths = props.folders ?? (props.workspacePath ? [props.workspacePath] : []);
				const hoverCreated = hudCreatedLabel(props.workspaceCreatedAt);
				const hoverContent = react.createElement("div", { className: "hud-hovercard" },
					react.createElement("div", { className: "hud-hovercard-title" }, title),
					hoverPaths.length ? react.createElement("div", { className: "hud-folder-paths" }, ...hoverPaths.map(folderPathLine)) : null,
					hoverCreated === null ? null : react.createElement("div", { className: "hud-hovercard-time" }, hoverCreated));
				return react.createElement(react.Fragment, null,
					react.createElement("div", { className: "hud-name-hover", ref: nameAreaRef },
						HudHoverCard({
							anchor: nameRow,
							content: hoverContent,
							openDelayMs: 200,
							side: hoverLayout.side,
							// 实测名称区到面板外沿的距离，气泡落在面板外侧。
							gap: hoverLayout.gap,
							// 菜单打开时收起悬停框。
							disabled: menu !== null,
						})),
					menuNode);
			}

			// 内置模式沿用 DSH 的语言包，自定义模式优先使用该会话记录的显示名称。
			function useSessionPresetName(sessionId, preset) {
				const [label, setLabel] = react.useState(null);
				const id = typeof preset === "string" ? preset.trim() : "";
				react.useEffect(() => {
					if (!sessionId || !id) return;
					let active = true;
					const load = async () => {
						const result = await remoteApi("agentPresets")?.label?.(sessionId);
						const source = result?.ok ? result.value : null;
						if (active && source?.id === id && typeof source.name === "string") {
							setLabel({ sessionId, id, name: source.name });
						}
					};
					load().catch(() => {}); // 旧宿主无此接口时保留模式标识。
					return () => { active = false; };
				}, [sessionId, id]);
				if (label?.sessionId === sessionId && label?.id === id && label.name) return label.name;
				// 与会话页顶部的 presetDisplayText 一致。新版沿用 ptc 标识，但名称键已改为 presetAgentName。
				const keys = {
					standard: ["presetStandardName"], chat: ["presetChatName"],
					ptc: ["presetAgentName", "presetPtcName"],
					minimal: ["presetMinimalName"], cordis: ["presetCordisName"],
				};
				if (Object.hasOwn(keys, id)) {
					try {
						const translate = ctx.locale.bind("settings.agentPreset");
						for (const key of keys[id]) {
							const name = translate(key);
							if (name && name !== key) return name;
						}
					} catch { /* 未注册官方语言包 */ }
				}
				return id;
			}

			/**
			 * 会话名称行（v0.18.1）：名称 hover 灰底，点击在鼠标位置打开菜单；
			 * 右侧为置顶图钉（仅置顶时显示）与状态徽标；编辑态为内联输入框，无取消/确认按钮。
			 */
			function SessionTitleRow(props) {
				const [menu, setMenu] = react.useState(null);
				const [editing, setEditing] = react.useState(false);
				const [draft, setDraft] = react.useState("");
				const draftRef = react.useRef("");
				const committing = react.useRef(false);
				const inputRef = react.useRef(null);
				const title = props.sessionTitle ?? "";
				const presetName = useSessionPresetName(props.sessionId, props.agentPreset);
				const sessionWorktree = props.sessionWorktree ?? null;
				// v0.25.2：仅当鼠标位于会话模块内且当前为活动状态时才每秒刷新用时；
				// 重命名输入时状态标签隐藏，也不启动计时器。
				const statusLabelText = useSessionStatusLabel(
					props.statusKey,
					props.statusText,
					props.sessionId ?? "",
					props.sessionActivity ?? null,
					t,
					props.moduleHovered === true && !editing,
				);
				// v0.24.3：名称区容器（测距用）与官方悬停框的横向 gap。
				const nameAreaRef = react.useRef(null);
				const hoverLayout = useHoverCardLayout(nameAreaRef);
				const updateDraft = (value) => { draftRef.current = value; setDraft(value); };
				const stopEdit = () => { committing.current = false; setEditing(false); updateDraft(""); };
				const commitEdit = async () => {
					if (committing.current) return;
					const next = draftRef.current.trim();
					if (next === "" || next === title) { stopEdit(); return; }
					committing.current = true;
					try {
						await props.onRename?.(next);
						toast(t("sessionRenameDone"), "success");
					} catch (error) {
						toast(interpolate(t("sessionRenameFailed"), { detail: error?.message ?? String(error) }), "error");
					} finally {
						stopEdit();
					}
				};
				const startEdit = () => {
					if (props.canRename !== true) return;
					updateDraft(title);
					committing.current = false;
					setEditing(true);
				};
				react.useEffect(() => {
					if (!editing) return undefined;
					const el = inputRef.current;
					if (el === null || el === undefined) return undefined;
					if (typeof el.focus === "function") el.focus();
					if (typeof el.select === "function") el.select();
					return undefined;
				}, [editing]);
				react.useEffect(() => {
					if (!editing) return undefined;
					if (typeof document === "undefined" || typeof document.addEventListener !== "function") return undefined;
					const onPointerDown = (event) => {
						const el = inputRef.current;
						const target = event?.target ?? null;
						if (el !== null && el !== undefined && target !== null && typeof el.contains === "function" && el.contains(target)) return;
						commitEdit();
					};
					document.addEventListener("pointerdown", onPointerDown, true);
					return () => document.removeEventListener("pointerdown", onPointerDown, true);
				}, [editing]);
				const openMenu = (event) => {
					if (editing) return;
					event?.preventDefault?.();
					event?.stopPropagation?.();
					const anchor = menuAnchorFrom(event);
					setMenu({ x: anchor.x, y: anchor.y });
				};
				/** v0.22.1：与会话/工作区标题一致——左键直接重命名，右键才开菜单。 */
				const onNameClick = (event) => {
					if (props.canRename === true) {
						event?.preventDefault?.();
						event?.stopPropagation?.();
						startEdit();
						return;
					}
					openMenu(event);
				};
				const items = sessionMenuItems({ ...props, t, onRename: startEdit });
				const menuNode = menu === null ? null : react.createElement(HudMenu, {
					items,
					x: menu.x,
					y: menu.y,
					label: t("sessionMenuLabel"),
					onClose: () => setMenu(null),
				});
				const statusChip = props.statusText === undefined || props.statusText === null
					? null
					: react.createElement("span", {
						className: "hud-chip hud-session-status-chip",
						"data-kind": props.statusKind,
					}, statusLabelText);
				const statusSlot = statusChip === null ? null : react.createElement("span", {
					className: "hud-status-slot",
				}, statusChip);
				if (editing) {
					return react.createElement(react.Fragment, null,
						react.createElement("input", {
							...IME_INPUT_PROPS,
							ref: inputRef,
							type: "text",
							className: "hud-session-edit",
							value: draft,
							maxLength: 200,
							placeholder: title,
							"aria-label": t("sessionRename"),
							onChange: (event) => updateDraft(event.target.value),
							onKeyDown: (event) => {
								if (isImeComposing(event)) return;
								if (event.key === "Enter") { event.preventDefault(); commitEdit(); }
								else if (event.key === "Escape") { event.preventDefault(); stopEdit(); }
							},
						}),
						// v0.23.2：重命名输入框展示时隐藏状态标签，输入框占满整行。
						menuNode);
				}
				// v0.24.3：名称 + 悬浮「···」合成一行，外包官方名称悬停框（名称 / 路径 / 相对时间 / 状态点）。
				const nameRow = react.createElement("span", {
					className: "hud-name-row",
					// v0.24.3：整行都是热区——空白处点击与右键等价于点名称（点在名称/「···」上时不重复触发）。
					onClick: (event) => { if (event.target !== event.currentTarget) return; onNameClick(event); },
					onContextMenu: (event) => { if (event.target !== event.currentTarget) return; openMenu(event); },
				},
					react.createElement("span", { className: "hud-session-icon", "aria-hidden": "true" },
						react.createElement(Icon, { name: "ic-queue-outline-14", size: 14 })),
					react.createElement("button", {
						type: "button",
						className: "hud-session-name",
						"aria-haspopup": "menu",
						"aria-expanded": menu !== null,
						// v0.22.1：左键重命名（不可改名时开菜单），右键开菜单。
						onClick: onNameClick,
						onContextMenu: openMenu,
					}, title),
					react.createElement("button", {
						type: "button",
						className: "hud-more-btn",
						"data-hud-more": "session",
						"aria-label": t("moreActions"),
						"aria-haspopup": "menu",
						"aria-expanded": menu !== null,
						title: t("moreActions"),
						onClick: (event) => {
							event.preventDefault();
							event.stopPropagation();
							const el = event.currentTarget;
							if (el === null || el === undefined || typeof el.getBoundingClientRect !== "function") { setMenu({ x: HUD_MENU_MARGIN, y: HUD_MENU_MARGIN }); return; }
							const rect = el.getBoundingClientRect();
							setMenu({ x: rect.left, y: rect.bottom + 4 });
						},
					}, moreIcon()));
				const hoverPath = typeof props.sessionPath === "string" ? props.sessionPath : "";
				const hoverTime = hudAgoLabel(props.sessionUpdatedAt);
				const statusState = statusDotState(props.statusKind);
				const hoverContent = react.createElement("div", { className: "hud-hovercard" },
					react.createElement("div", { className: "hud-hovercard-title" }, title),
					hoverPath === "" ? null : hudHoverCardPath(hoverPath),
					!presetName ? null : react.createElement("div", { className: "hud-hovercard-preset" },
						react.createElement("span", { className: "hud-hovercard-leading-icon", "aria-hidden": "true" },
							react.createElement(OfficialIcon, { name: "IconAgentPresetOutlineRegular", size: 14, color: "currentColor" })),
						react.createElement("span", { className: "hud-hovercard-preset-text" }, presetName)),
					sessionWorktree === null ? null : react.createElement("div", { className: "hud-hovercard-worktree" },
						react.createElement("span", { className: "hud-hovercard-worktree-icon", "aria-hidden": "true" },
							officialIcon("IconGitBranchOutlineRegular") === null
								? react.createElement(Icon, { name: "git-branch", size: 12, color: "currentColor" })
								: react.createElement(OfficialIcon, { name: "IconGitBranchOutlineRegular", size: 12, color: "currentColor" })),
						react.createElement("span", { className: "hud-hovercard-worktree-body" },
							react.createElement("span", { className: "hud-hovercard-worktree-branch" }, sessionWorktree.branch),
							sessionWorktree.base === "" ? null : react.createElement("span", { className: "hud-hovercard-worktree-note" },
								interpolate(t("sessionWorktreeFrom"), { base: sessionWorktree.base })))),
					hoverTime === null ? null : react.createElement("div", { className: "hud-hovercard-time" }, hoverTime),
					statusState === null ? null : react.createElement("div", { className: "hud-hovercard-status" },
						HudStateDot({ state: statusState }),
						react.createElement("span", null, props.statusText ?? "")));
				return react.createElement(react.Fragment, null,
					react.createElement("div", { className: "hud-name-hover", ref: nameAreaRef },
						HudHoverCard({
							anchor: nameRow,
							content: hoverContent,
							openDelayMs: 200,
							side: hoverLayout.side,
							// 实测名称区到面板外沿的距离，气泡落在面板外侧。
							gap: hoverLayout.gap,
							disabled: menu !== null,
						})),
					props.pinned === true
						? react.createElement("span", { className: "hud-pin-mark", title: t("sessionMenuUnpin") },
							react.createElement(OfficialIcon, { name: "IconPinFillRegular", size: 12, color: "var(--dsw-alias-label-tertiary)" }))
						: null,
					statusSlot,
					menuNode);
			}

			/** 当前会话累计输入 token 中，来自缓存读取的比例。 */
			function cacheHitPercent(usage) {
				if (usage === null || typeof usage !== "object") return null;
				const uncached = usage.uncachedInputTokens;
				const cacheRead = usage.cacheReadTokens;
				const cacheWrite = usage.cacheWriteTokens;
				if (![uncached, cacheRead, cacheWrite].every((value) => typeof value === "number" && Number.isFinite(value) && value >= 0)) return null;
				const billedInput = uncached + cacheRead + cacheWrite;
				return billedInput === 0 ? null : (cacheRead / billedInput * 100).toFixed(1);
			}

			// —— 上下文模块（不可折叠）——
			// v0.21.6：分组从 3 段（系统/工具/消息）细化为 7 类，参考 dsh-context 的分类：
			// 系统提示词、工具定义、用户消息、注入内容、技能注入、助手消息、工具结果。
			// 前两类沿用 DSH 官方 breakdown；后五类由宿主扫描当前会话的 surface 估算
			// （估算口径与 dsh-context 对齐，含图片按附件尺寸换算），再按官方 messageTokens 等比缩放，
			// 保证七段之和等于官方总量，且分类数值与 dsh-context 一致。
			// 七类颜色与 dsh-context 的进度条保持一致（同一组 DSH 颜色变量，附同名色值兜底）。
			const CONTEXT_CATEGORY_ROWS = [
				{ key: "system", labelKey: "contextCatSystem", color: "var(--color-indigo-500, #6366f1)" },
				{ key: "tools", labelKey: "contextCatTools", color: "var(--color-amber-500, #f59e0b)" },
				{ key: "user", labelKey: "contextCatUser", color: "var(--color-green-500, #22c55e)" },
				{ key: "inject", labelKey: "contextCatInject", color: "var(--color-purple-500, #a855f7)" },
				{ key: "skill", labelKey: "contextCatSkill", color: "var(--color-orange-500, #f97316)" },
				{ key: "assistant", labelKey: "contextCatAssistant", color: "var(--color-blue-500, #3b82f6)" },
				{ key: "tool", labelKey: "contextCatTool", color: "var(--color-teal-500, #14b8a6)" },
			];
			// 归入「消息」的五类：官方 messageTokens 只统计它们，不含系统提示词。
			const CONTEXT_MESSAGE_KEYS = ["user", "inject", "skill", "assistant", "tool"];
			// 宿主不可用时的三行回退（与 v0.21.5 及更早版本一致，颜色沿用 dsh-context 配色）。
			const CONTEXT_PART_ROWS = [
				{ key: "systemTokens", labelKey: "contextCatSystem", color: "var(--color-indigo-500, #6366f1)" },
				{ key: "toolsTokens", labelKey: "contextCatTools", color: "var(--color-amber-500, #f59e0b)" },
				{ key: "messagesTokens", labelKey: "contextCatAssistant", color: "var(--color-blue-500, #3b82f6)" },
			];
			// 工具 / 命令排行色板与哈希算法对齐 dsh-context（同一名称始终同一颜色）。
			const CONTEXT_TALLY_COLORS = [
				"var(--color-blue-500, #3b82f6)",
				"var(--color-green-500, #22c55e)",
				"var(--color-purple-500, #a855f7)",
				"var(--color-orange-500, #f97316)",
				"var(--color-teal-500, #14b8a6)",
				"var(--color-pink-500, #ec4899)",
				"var(--color-indigo-500, #6366f1)",
				"var(--color-amber-500, #f59e0b)",
			];

			function contextTallyColor(name) {
				let hash = 5381;
				const text = String(name ?? "");
				for (let index = 0; index < text.length; index += 1) hash = ((hash << 5) + hash + text.charCodeAt(index)) >>> 0;
				return CONTEXT_TALLY_COLORS[hash % CONTEXT_TALLY_COLORS.length];
			}

			/**
			 * 把宿主统计的计数表排序并切成「前 5 项 + 其余数量」，与 dsh-context 的悬停卡一致。
			 * totalOverride 用于命令卡：总计显示命令执行次数（与统计行一致），而不是各程序出现次数之和。
			 */
			function contextTallyRows(tally, totalOverride = null) {
				const entries = tally !== null && typeof tally === "object" && !Array.isArray(tally)
					? Object.entries(tally).filter(([name, count]) => typeof name === "string" && name !== ""
						&& typeof count === "number" && Number.isFinite(count) && count > 0)
					: [];
				entries.sort((left, right) => right[1] - left[1] || (left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0));
				const sum = entries.reduce((total, entry) => total + entry[1], 0);
				const total = typeof totalOverride === "number" && Number.isFinite(totalOverride) && totalOverride >= 0 ? totalOverride : sum;
				return {
					items: entries.length,
					total,
					rows: entries.slice(0, 5).map(([name, n]) => ({ name, n, color: contextTallyColor(name) })),
					rest: Math.max(0, entries.length - 5),
				};
			}

			/** 子 Agent 悬停卡数据：复用 HUD 已有的子代理列表与会话快照，不依赖 dsh-context。 */
			function contextAgentItems(subagents, rows) {
				const byId = rows !== null && typeof rows === "object" ? rows : {};
				const items = (Array.isArray(subagents) ? subagents : []).map((entry) => {
					const row = byId[entry?.id];
					const label = (typeof entry?.label === "string" && entry.label !== "" ? entry.label : null)
						?? (typeof row?.title === "string" && row.title !== "" ? row.title : null)
						?? (typeof row?.displayTitle === "string" && row.displayTitle !== "" ? row.displayTitle : null)
						?? String(entry?.id ?? "");
					return {
						id: String(entry?.id ?? ""),
						label,
						running: entry?.activity === "running",
						updatedAt: hudStampValue(row?.updatedAt) ?? hudStampValue(entry?.createdAt),
					};
				});
				// 与 dsh-context 排序一致：运行中的在前，其次按更新时间倒序，最后按 id 升序。
				return items.sort((left, right) => (Number(right.running) - Number(left.running))
					|| ((right.updatedAt ?? 0) - (left.updatedAt ?? 0))
					|| (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
			}

			/** 上下文占用的紧凑数字：1.2K / 27.6K / 397K / 1M。 */
			function formatCompactTokens(value) {
				if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "—";
				if (value < 1000) return String(Math.round(value));
				const divisor = value < 1_000_000 ? 1000 : 1_000_000;
				const suffix = divisor === 1000 ? "K" : "M";
				const scaled = value / divisor;
				const rounded = scaled >= 100 ? Math.round(scaled) : Math.round(scaled * 10) / 10;
				return `${rounded}${suffix}`;
			}

			/** 精确数字（千分位），用于悬停提示框。 */
			function formatExactTokens(value) {
				if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "—";
				return Math.round(value).toLocaleString("en-US");
			}

			/** 缓存命中率去掉无意义的 .0：99.0 → 99，99.9 → 99.9。 */
			function formatPercentCompact(value) {
				const number = typeof value === "number" ? value : Number(value);
				return Number.isFinite(number) ? String(number) : "—";
			}

			function contextNumber(value) {
				return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
			}

			function formatDurationMs(ms) {
				if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return "—";
				const seconds = ms / 1000;
				if (seconds < 60) return interpolate(t("contextDurationSeconds"), { seconds: Math.round(seconds * 10) / 10 });
				const whole = Math.round(seconds);
				return interpolate(t("contextDurationMinutes"), { minutes: Math.floor(whole / 60), seconds: whole % 60 });
			}

			/**
			 * 会话投影值（contextPressure / contextBreakdown / sessionStats / todos …）：
			 * 唯一来源是会话列表快照 `sessions.list.byId[id].projectionValues`——客户端 `sessions`
			 * 服务**没有** `projectionValues(sessionId)` 方法（那是内部 SessionsManager 的私有方法），
			 * 对服务做可选调用只会拿到 undefined，因此一律从快照读取。
			 */
			function projectionValuesOf(summary) {
				if (summary === null || typeof summary !== "object") return {};
				const values = summary.projectionValues;
				return values !== null && typeof values === "object" ? values : {};
			}

			/**
			 * 当前会话是否开启官方「智能体团队协作」（v0.21.9）：
			 * 只认 `agentTeam.enabled === true`——投影缺失（旧版 DSH / 未安装该插件）、
			 * 类型异常或关闭态一律按未开启处理，不显示行末团队图标。
			 */
			function isAgentTeamEnabled(projectionValues) {
				if (projectionValues === null || typeof projectionValues !== "object") return false;
				const team = projectionValues.agentTeam;
				return team !== null && typeof team === "object" && team.enabled === true;
			}
			/**
			 * v0.27.11：会话在工作树中运行时，读取官方 sessionWorktree 投影。
			 * 只认对象且 branch 非空的值；缺失、null 或类型异常按普通会话处理。
			 * from 为完整分支引用（refs/heads/... 或 refs/remotes/...），没有基点分支时用 baseCommit 前 7 位。
			 * @param projectionValues 会话列表快照里的 projectionValues。
			 * @returns {{branch:string, base:string}|null}
			 */
			function sessionWorktreeOf(projectionValues) {
				const worktree = projectionValues !== null && typeof projectionValues === "object" ? projectionValues.sessionWorktree : null;
				if (worktree === null || typeof worktree !== "object") return null;
				const branch = typeof worktree.branch === "string" ? worktree.branch.trim() : "";
				if (branch === "") return null;
				const from = typeof worktree.from === "string" && worktree.from !== "" ? worktree.from : null;
				let base = "";
				if (from !== null) {
					const prefix = ["refs/heads/", "refs/remotes/"].find((candidate) => from.startsWith(candidate) && from.length > candidate.length);
					base = prefix === undefined ? from : from.slice(prefix.length);
				} else if (typeof worktree.baseCommit === "string") {
					base = worktree.baseCommit.slice(0, 7);
				}
				return { branch, base };
			}

			/** 汇总会话快照里各工作树分支的基点，供 Git graph 分支标签显示「基于 xxx」。 */
			function worktreeBasesOf(sessionMap, currentWorktree) {
				const bases = new Map();
				for (const item of Object.values(sessionMap ?? {})) {
					const info = sessionWorktreeOf(projectionValuesOf(item));
					if (info === null || info.base === "" || bases.has(info.branch)) continue;
					bases.set(info.branch, info.base);
				}
				if (currentWorktree !== null && currentWorktree !== undefined && currentWorktree.branch !== "" && currentWorktree.base !== "") {
					bases.set(currentWorktree.branch, currentWorktree.base);
				}
				return Object.fromEntries([...bases.entries()].sort(([left], [right]) => left.localeCompare(right)));
			}

			/**
			 * v0.27.11：当前会话是否运行在工作树中。
			 * 分离 HEAD 的工作树也按路径识别，避免只凭 branch 判断而漏掉标题标记。
			 * @param projectionValues 会话列表快照里的 projectionValues。
			 * @returns {boolean}
			 */
			function sessionIsWorktree(projectionValues) {
				const worktree = projectionValues !== null && typeof projectionValues === "object" ? projectionValues.sessionWorktree : null;
				if (worktree === null || typeof worktree !== "object") return false;
				const hasPath = typeof worktree.path === "string" && worktree.path.trim() !== "";
				const hasBranch = typeof worktree.branch === "string" && worktree.branch.trim() !== "";
				return hasPath || hasBranch;
			}

			/** 五类消息按官方 messageTokens 等比缩放（余数补给最大的一类）。 */
			function scaleContextMessageTokens(raw, total) {
				if (raw === null || typeof raw !== "object") return null;
				const parts = CONTEXT_MESSAGE_KEYS.map((key) => ({ key, tokens: contextNumber(raw[key]) }));
				const sum = parts.reduce((acc, part) => acc + part.tokens, 0);
				if (sum <= 0) return null;
				// v0.23.2：官方 messageTokens 暂不可用（为 0，web 端偶发）时，直接用宿主明细
				// 自身的合计作为缩放基准，保证明细请求成功后仍展示 7 类，而不是退回 3 段。
				const basis = total > 0 ? total : sum;
				const scaled = parts.map((part) => ({ ...part, tokens: Math.round(basis * part.tokens / sum) }));
				const rest = Math.round(basis) - scaled.reduce((acc, part) => acc + part.tokens, 0);
				if (rest !== 0) {
					let target = 0;
					for (let index = 1; index < scaled.length; index += 1) {
						if (scaled[index].tokens > scaled[target].tokens) target = index;
					}
					scaled[target] = { ...scaled[target], tokens: Math.max(0, scaled[target].tokens + rest) };
				}
				const values = {};
				for (const part of scaled) values[part.key] = part.tokens;
				return values;
			}

			/**
			 * v0.27.0：官方 contextBreakdown 缺失（投影尚未到达或被清空）时，仅凭宿主七类明细兜底：
			 * 系统提示词取明细的 system，五类消息取明细原值；工具定义没有官方来源，记 0。
			 * 明细也不可用时返回空数组（与旧行为一致，不展示分段）。
			 */
			function contextDetailOnlyParts(tokens) {
				if (tokens === null || typeof tokens !== "object") return [];
				const values = { system: contextNumber(tokens.system), tools: 0 };
				for (const key of CONTEXT_MESSAGE_KEYS) values[key] = contextNumber(tokens[key]);
				const rows = CONTEXT_CATEGORY_ROWS.map((row) => ({ ...row, label: t(row.labelKey), tokens: contextNumber(values[row.key]) }));
				const total = rows.reduce((sum, row) => sum + row.tokens, 0);
				if (total <= 0) return [];
				return rows.map((row) => ({ ...row, percent: row.tokens / total * 100 }));
			}

			/** breakdown（可带宿主明细）→ 有颜色的分段；总量为 0 时不展示分段。 */
			function contextBreakdownParts(breakdown, detail = null) {
				const raw = detail !== null && typeof detail === "object" && detail.available === true ? detail.tokens : null;
				// v0.27.0：官方三段缺失时用宿主明细兜底，避免进度条分段直接消失。
				if (breakdown === null || typeof breakdown !== "object") return contextDetailOnlyParts(raw);
				const systemTokens = contextNumber(breakdown.systemTokens);
				const toolsTokens = contextNumber(breakdown.toolsTokens);
				const messageTokens = contextNumber(breakdown.messageTokens);
				const scaled = scaleContextMessageTokens(raw, messageTokens);
				// 宿主明细缺失时退回三段视图，避免分段条直接消失。
				if (scaled === null) {
					const fallback = [
						{ ...CONTEXT_PART_ROWS[0], tokens: systemTokens },
						{ ...CONTEXT_PART_ROWS[1], tokens: toolsTokens },
						{ ...CONTEXT_PART_ROWS[2], tokens: messageTokens },
					];
					const fallbackTotal = fallback.reduce((sum, row) => sum + row.tokens, 0);
					if (fallbackTotal <= 0) return [];
					return fallback.map((row) => ({ ...row, label: t(row.labelKey), percent: row.tokens / fallbackTotal * 100 }));
				}
				const values = { system: systemTokens, tools: toolsTokens, ...scaled };
				const rows = CONTEXT_CATEGORY_ROWS.map((row) => ({ ...row, label: t(row.labelKey), tokens: contextNumber(values[row.key]) }));
				const total = rows.reduce((sum, row) => sum + row.tokens, 0);
				if (total <= 0) return [];
				return rows.map((row) => ({ ...row, percent: row.tokens / total * 100 }));
			}

			function contextStatsSpeed(stats) {
				if (stats === null || typeof stats !== "object") return null;
				const decodeMs = contextNumber(stats.decodeMs);
				const decodeTokens = contextNumber(stats.decodeTokens);
				return decodeMs > 0 ? decodeTokens / (decodeMs / 1000) : null;
			}

			function contextStatsLine(stats, speed) {
				const turns = contextNumber(stats?.turns);
				const steps = contextNumber(stats?.steps);
				if (speed === null) return interpolate(t("contextStatsCounts"), { turns, steps });
				return interpolate(t("contextStatsCountsSpeed"), { turns, steps, tps: Math.round(speed) });
			}

			function contextStatsRows(stats, speed) {
				const rows = [];
				const llmMs = contextNumber(stats?.llmMs);
				const toolMs = contextNumber(stats?.toolMs);
				const ttftSteps = contextNumber(stats?.ttftSteps);
				const ttftMs = contextNumber(stats?.ttftMs);
				if (llmMs > 0) rows.push({ label: t("contextStatsLlmTime"), value: formatDurationMs(llmMs) });
				if (toolMs > 0) rows.push({ label: t("contextStatsToolTime"), value: formatDurationMs(toolMs) });
				if (ttftSteps > 0) rows.push({ label: t("contextStatsTtft"), value: formatDurationMs(ttftMs / ttftSteps) });
				if (speed !== null) rows.push({ label: t("contextStatsTps"), value: `${Math.round(speed)} tok/s` });
				return rows;
			}

			function contextUsageTotal(usage) {
				if (usage === null || typeof usage !== "object") return 0;
				return contextNumber(usage.uncachedInputTokens) + contextNumber(usage.cacheReadTokens) + contextNumber(usage.cacheWriteTokens) + contextNumber(usage.outputTokens);
			}

			function contextUsageLine(usage, cacheHit) {
				const total = formatCompactTokens(contextUsageTotal(usage));
				if (cacheHit === null) return interpolate(t("contextUsageLineNoCache"), { total });
				return interpolate(t("contextUsageLine"), { total, percent: formatPercentCompact(cacheHit) });
			}

			function contextUsageRows(usage, cacheHit) {
				const rows = [];
				if (cacheHit !== null) rows.push({ label: t("contextUsageCacheHit"), value: `${formatPercentCompact(cacheHit)}%` });
				rows.push({ label: t("contextUsageUncached"), value: `${formatExactTokens(contextNumber(usage?.uncachedInputTokens))} tok` });
				rows.push({ label: t("contextUsageCacheRead"), value: `${formatExactTokens(contextNumber(usage?.cacheReadTokens))} tok` });
				if (contextNumber(usage?.cacheWriteTokens) !== 0) rows.push({ label: t("contextUsageCacheWrite"), value: `${formatExactTokens(contextNumber(usage?.cacheWriteTokens))} tok` });
				rows.push({ label: t("contextUsageOutput"), value: `${formatExactTokens(contextNumber(usage?.outputTokens))} tok` });
				return rows;
			}

			/**
			 * v0.25.3：上下文进度条是否展示分段样式。
			 * 开启「始终显示分段进度条」时恒为分段；关闭时只要指针位于整个上下文模块区域内就临时分段。
			 */
			function contextBarShowsSegments(barStyle, moduleHovered, partCount) {
				return partCount > 0 && (barStyle === "segmented" || moduleHovered === true);
			}
			/**
			 * v0.25.3：计算上下文进度条悬停框要展示的内容。
			 * 展开态只在有七类明细时展示原明细；折叠态额外附带活动统计、会话统计与用量。
			 * v0.27.3：折叠态新增工具 / 命令 / 技能 / 子 Agent 数量行（与展开态活动统计同口径）。
			 * @param fold 当前模块是否折叠。
			 * @param partCount 七类明细数量。
			 * @param statsLine 已按设置与数据可用性计算出的统计行；不可用为 null。
			 * @param usageLine 已按设置与数据可用性计算出的用量行；不可用为 null。
			 * @param activityItems 活动统计项（value 已格式化、label 已本地化）；无数据时为空数组。
			 * @returns {{ hasParts: boolean, extraLines: Array<object>, showsBreakdown: boolean }}
			 */
			function contextTipPresentation(fold, partCount, statsLine, usageLine, activityItems = []) {
				const hasParts = Number.isFinite(partCount) && partCount > 0;
				const activity = Array.isArray(activityItems) ? activityItems.filter((item) => item !== null && typeof item === "object") : [];
				const extraLines = fold === true
					? [
						...(activity.length > 0 ? [{ kind: "activity", items: activity }] : []),
						...(typeof statsLine === "string" && statsLine !== "" ? [{ kind: "stats", icon: "gauge", text: statsLine }] : []),
						...(typeof usageLine === "string" && usageLine !== "" ? [{ kind: "usage", icon: "database", text: usageLine }] : []),
					]
					: [];
				return { hasParts, extraLines, showsBreakdown: hasParts || extraLines.length > 0 };
			}

			// 英文活动行实测排版宽度。每次从原字号开始，避免面板变宽后仍沿用缩小的字号。
			function watchContextActivityWidth(row) {
				const reset = () => {
					row.style.removeProperty("font-size");
					row.style.removeProperty("--hud-activity-gap");
				};
				const fit = () => {
					reset();
					const available = row.clientWidth;
					if (!available || row.scrollWidth <= available) return;
					const base = parseFloat(getComputedStyle(row).fontSize);
					// 数值、标签和分隔点共用字号。低于 10px 时改为收紧间距，极窄时保留横向滚动。
					const size = Math.max(10, base * (available - 1) / row.scrollWidth);
					row.style.fontSize = size + "px";
					if (row.scrollWidth > available) row.style.setProperty("--hud-activity-gap", "0.14em");
				};
				fit();
				const observer = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
				if (observer) observer.observe(row);
				else window.addEventListener("resize", fit);
				document.fonts?.addEventListener?.("loadingdone", fit);
				return () => {
					observer?.disconnect();
					if (!observer) window.removeEventListener("resize", fit);
					document.fonts?.removeEventListener?.("loadingdone", fit);
					reset();
				};
			}

			/** 只操作当前绑定的输入框。用官方引用芯片和追加草稿接口保留已有内容，不执行提交。 */
			function insertHandoffDraft(sessionId, name) {
				const mention = outputFileMention("docs/handoff/" + name);
				if (!mention) return "unsupported";
				try {
					// DSH 的 for 接受会话作用域，requestDraftInitialization 则校验绑定对象本身。
					const sessions = ctx.get("sessions");
					const binding = sessions?.binding?.(sessionId);
					const scope = sessions?.scope?.(sessionId);
					const hub = ctx.get("conversation")?.input;
					const input = binding && scope && hub?.for?.(scope);
					if (!input) return "no-target";
					if (typeof hub.requestDraftInitialization !== "function" || typeof input.addFiles !== "function") return "unsupported";
					if (composerBusyPhase(input.state.getSnapshot().phase)) return "failed";
					const reference = { source: "reference", ref: mention, label: name, appearance: "file", clipboardText: mention };
					if (!input.addFiles([reference], [])) return "failed";
					// v0.27.11：优先使用自定义的「读取交接」提示词；空字符串回退界面语言的默认提示词。
					const customPrompt = typeof handoffPromptState !== "undefined" && handoffPromptState !== null && typeof handoffPromptState.read === "string"
						? handoffPromptState.read.trim()
						: "";
					const promptText = customPrompt !== "" ? customPrompt : t("handoffReadPrompt");
					const result = hub.requestDraftInitialization(binding, { prompt: promptText, whenDraftExists: "append" });
					if (result !== "applied") return "failed";
					try { input.focus?.(); } catch { /* 草稿已经写入 */ }
					return "ok";
				} catch { return "failed"; }
			}

			// 尚未绑定会话时只打开工作区的空白草稿，不向最近使用的会话追加内容。
			async function readHandoffDocument(sessionId, workspaceId, name) {
				const insert = id => {
					const status = insertHandoffDraft(id, name);
					if (status !== "ok") toast(t(chatAddToastKey(status)), "error");
				};
				if (sessionId) return insert(sessionId);
				try {
					const workspace = ctx.get("uiWorkspace");
					if (!workspaceId || typeof workspace?.openWorkspace !== "function") {
						toast(t("chatAddNoTarget"), "error");
						return;
					}
					await workspace.openWorkspace(workspaceId, insert);
				} catch { toast(t("chatAddFailed"), "error"); }
			}

			function BlankContextModule({ sessionId, workspaceId }) {
				const [anchor, setAnchor] = react.useState(null);
				const button = react.createElement("button", {
					type: "button", className: "hud-btn-small", "aria-haspopup": "menu", "aria-expanded": !!anchor,
					onClick: event => {
						event.stopPropagation();
						setAnchor(anchor ? null : event.currentTarget.getBoundingClientRect());
					},
				}, react.createElement(Icon, { name: "at", size: 14 }), t("handoffRead"));
				return react.createElement("div", { className: "hud-section" },
					react.createElement(ModuleHead, { icon: "context", title: t("contextModule"), foldable: false, extra: button }),
					anchor && react.createElement(HandoffDocuments, {
						sessionId, workspaceId, anchor, standalone: true, onClose: () => setAnchor(null),
					}));
			}

			function HandoffDocuments({ sessionId, workspaceId, anchor, standalone = false, onClose }) {
				const [result, setResult] = react.useState(null);
				react.useEffect(() => {
					let active = true;
					if (!sessionId && !workspaceId) return;
					call("handoff/list", sessionId ? { sessionId } : { workspaceId }).then(body => {
						if (active) setResult(body);
					}).catch(() => { if (active) setResult({ failed: true }); });
					return () => { active = false; };
				}, [sessionId, workspaceId]);
				const placeholder = !sessionId && !workspaceId ? "handoffNoWorkspace" : !result ? "handoffLoading" : result.failed ? "handoffListError"
					: result.missing ? "handoffMissing" : "handoffEmpty";
				const items = result?.files?.length ? result.files.map(name => ({
					key: name, label: name, title: name,
					run: () => readHandoffDocument(sessionId, workspaceId, name),
				})) : [{ key: placeholder, label: t(placeholder), disabled: true }];
				// HUD 可停靠在任意一侧，优先向空间较大的一侧展开。
				const viewport = viewportSize().width;
				const right = viewport - anchor.right;
				const left = anchor.left;
				const width = Math.min(standalone ? 320 : Math.max(180, Math.max(left, right) - 16), 360, Math.max(120, viewport - 16));
				return react.createElement(HudMenu, {
					key: result ? "loaded" : "loading", nested: !standalone, documentList: true, items, width,
					x: standalone ? anchor.right - width : left > right ? left - width - 4 : anchor.right + 4,
					y: standalone ? anchor.bottom + 4 : anchor.top - 6,
					label: t("handoffRead"), onClose,
				});
			}

			function ContextModule(props) {
				const pressure = props.pressure;
				const cacheHit = cacheHitPercent(props.usage);
				const settings = normalizeContextSettings(props.settings);
				// v0.21.6：七类明细由宿主扫描当前 surface 得出；拉不到时退回三段视图。
				const [detailSnapshot, setDetail] = react.useState(null);
				const detail = detailSnapshot?.sessionId === props.sessionId ? detailSnapshot?.body ?? null : null;
				// 本轮：宿主判定的「当前会话正在压缩」状态，随明细的 4 秒轮询一起下发。
				// 按会话 id 键控：切到别的会话时不会被上一个会话的压缩态牵连。
				const [remoteCompactingMap, setRemoteCompactingMap] = react.useState({});
				react.useEffect(() => {
					const sessionId = typeof props.sessionId === "string" ? props.sessionId : "";
					if (sessionId === "") { setDetail(null); return undefined; }
					let cancelled = false;
					// Web 端慢响应可能跨越轮询周期，不能让旧统计或旧压缩态覆盖新结果。
					let requested = 0;
					let applied = 0;
					const load = async () => {
						const request = ++requested;
						try {
							const body = await call("context/breakdown", { sessionId });
							if (cancelled || request < applied) return;
							applied = request;
							setDetail({ sessionId, body });
							// 宿主在每次明细响应里带上 compacting；只依赖这一个来源，不额外发请求。
							const compactingNow = body?.compacting === true;
							setRemoteCompactingMap((prev) => (prev[sessionId] === compactingNow ? prev : { ...prev, [sessionId]: compactingNow }));
						} catch {
							// 宿主不可用时保留上一次结果，避免分段条闪烁。
						}
					};
					void load();
					// 明细随对话增长，低频轮询即可；会话切换时 effect 重建。
					const timer = setInterval(load, 4000);
					return () => { cancelled = true; clearInterval(timer); };
				}, [props.sessionId]);
				const parts = contextBreakdownParts(props.breakdown, detail);
				// 工具 / 命令 / 技能 / 子 Agent 统计：由 HUD 宿主从会话事件独立累计，不依赖 dsh-context。
				const activityStats = settings.showActivity !== false && detail?.stats != null && typeof detail.stats === "object"
					? detail.stats : null;
				const toolTally = contextTallyRows(activityStats?.toolTally);
				const programTally = contextTallyRows(activityStats?.programTally, activityStats?.commandRuns);
				const skillNames = Array.isArray(activityStats?.skillNames)
					? activityStats.skillNames.filter((name) => typeof name === "string" && name !== "")
					: [];
				const agentItems = contextAgentItems(props.subagents, props.subagentRows);
				const activityRow = activityStats === null ? null : {
					// v0.27.0：工具数与悬停卡「工具调用 N 项 · M 次」的 M 同口径，直接取工具计数表合计，
					// 保证两处数字一致（宿主下发的 toolCalls 也是同一合计值）。
					tools: toolTally.total,
					commands: contextNumber(activityStats.commandRuns),
					skills: skillNames.length,
					agents: agentItems.length,
				};
				const contextEnglish = (() => {
					try {
						const active = ctx.locale?.getSnapshot?.().active;
						return typeof active === "string" && active !== "" && !active.toLowerCase().startsWith("zh");
					} catch { return false; }
				})();
				const activityItems = activityRow === null ? [] : [
					{ kind: "tools", labelKey: "contextActivityTools", value: activityRow.tools },
					{ kind: "commands", labelKey: "contextActivityCommands", value: activityRow.commands },
					{ kind: "skills", labelKey: "contextActivitySkills", value: activityRow.skills },
					{ kind: "agents", labelKey: "contextActivityAgents", value: activityRow.agents },
				];
				const activityItemNode = (item) => react.createElement("span", {
					key: item.kind,
					className: "hud-context-activity-item",
					role: "listitem",
					"data-kind": item.kind,
					onMouseEnter: (event) => showTip(event, item.kind),
					onMouseLeave: hideTip,
				},
					react.createElement("b", { className: "hud-context-activity-value" }, formatExactTokens(item.value)),
					" ",
					react.createElement("span", null, t(item.labelKey)));
				const activityRef = react.useRef(null);
				const activityLayout = { ref: activityRef, "data-layout": contextEnglish ? "en" : "zh" };
				const activityLineNode = () => react.createElement("div", { className: "hud-context-activity-row", ...activityLayout },
					activityItems.flatMap((item, index) => index === 0
						? [activityItemNode(item)]
						: [react.createElement("span", { key: `sep-${item.kind}`, className: "hud-context-activity-sep", "aria-hidden": "true" }, "·"), activityItemNode(item)]));
				// v0.25.3：悬停态覆盖整个上下文模块区域，不再只由进度条自身触发。
				const [contextHovered, setContextHovered] = react.useState(false);
				const [tip, setTip] = react.useState(null);
				const tipCloseTimerRef = react.useRef(null);
				// 压缩状态按会话独立（Map 键控）：各会话互不影响，切换会话后另一会话不残留「压缩中」。
				const [compactingMap, setCompactingMap] = react.useState({});
				const localCompacting = compactingMap[props.sessionId] === true;
				// 本轮：自动压缩（上下文快满时由系统触发）没有本地点击动作，必须靠宿主判定，最多落后 4 秒。
				const remoteCompacting = remoteCompactingMap[props.sessionId] === true;
				const compacting = localCompacting || remoteCompacting;
				// v0.21.2：「交接」下拉菜单（null = 关闭）与启动交接请求中的忙碌态。
				const [handoffMenu, setHandoffMenu] = react.useState(null);
				react.useEffect(() => { setHandoffMenu(null); }, [props.sessionId]);
				// 「压缩 / 下拉」拆分按钮容器：菜单右侧与它对齐。
				const splitRef = react.useRef(null);
				const [handoffBusy, setHandoffBusy] = react.useState(false);
				/** v0.29.0：交接先打开弹窗，收集可留空的引导提示词。 */
				const [handoffDialogOpen, setHandoffDialogOpen] = react.useState(false);
				const [handoffGuidance, setHandoffGuidance] = react.useState("");
				const handoffBusyRef = react.useRef(false);
				react.useEffect(() => { setHandoffDialogOpen(false); setHandoffGuidance(""); }, [props.sessionId]);
				// 两个半边共用禁用态：压缩中、会话运行中（与「压缩」口径一致）、交接请求进行中。
				const disabled = compacting || props.running || handoffBusy;
				const projected = contextNumber(pressure?.projectedTokens);
				const windowSize = contextNumber(pressure?.contextWindow);
				// v0.27.0：会话刚压缩完时，官方 contextPressure 仍按压缩前的采样点（pressureTokens / sampledSurfaceTokens）
				// 计算，而 surfaceTokens 已被压掉一大截，projectedTokens 会被钳到 0（官方 dsh-context 此时同样显示
				// 0 / 0.0%）。若只认 projectedTokens，进度条会整条变空；改为回退到七类明细合计（压缩后当前 surface
				// 的真实构成），与 dsh-context 用明细合计相对窗口绘制分段条的口径一致。
				const partsTotal = parts.reduce((sum, part) => sum + contextNumber(part.tokens), 0);
				const usedTokens = projected > 0 ? projected : partsTotal;
				const ratio = windowSize > 0 && usedTokens > 0 ? Math.min(100, (usedTokens / windowSize) * 100) : null;
				const usedText = ratio === null ? "—" : formatCompactTokens(usedTokens);
				const limitText = windowSize > 0 ? formatCompactTokens(windowSize) : "—";
				const countText = ratio === null ? "—" : interpolate(t("contextOccupancy"), { used: usedText, limit: limitText, percent: ratio.toFixed(1) });
				// 重试时投影可能暂时缺失。只保留同一会话的进度条快照，标题和明细仍读当前投影。
				const lastBar = react.useRef(null);
				const barColor = ratio === null ? "color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)"
					: ratio <= 40 ? "var(--dsw-alias-state-success-primary)"
						: ratio <= 90 ? "var(--dsw-alias-state-warn-primary)"
							: "var(--dsw-alias-state-error-primary)";
				const segmented = contextBarShowsSegments(settings.barStyle, contextHovered, parts.length);
				// 有分段却拿不到窗口（ratio 为 null）时，分段条按满宽展示构成，不因缺少分母而消失。
				const segmentsWidth = ratio ?? (partsTotal > 0 ? 100 : 0);
				const currentBar = { sessionId: props.sessionId, ratio, segmentsWidth, color: barColor, segmented, parts };
				useLayoutEffect(() => {
					if (ratio !== null) lastBar.current = currentBar;
					else if (!props.running || lastBar.current?.sessionId !== props.sessionId) lastBar.current = null;
				});
				const bar = ratio === null && props.running && lastBar.current !== null && lastBar.current.sessionId === props.sessionId
					? lastBar.current
					: currentBar;
				// v0.22.1：开启「始终显示占用明细」后，把七类明细常驻在进度条下方。
				const breakdownVisible = settings.showBreakdown === true && parts.length > 0;
				const speed = contextStatsSpeed(props.stats);
				const showStats = settings.showStats !== false && props.stats !== null && typeof props.stats === "object"
					&& (contextNumber(props.stats.turns) > 0 || contextNumber(props.stats.steps) > 0);
				const statsLine = showStats ? contextStatsLine(props.stats, speed) : null;
				const statsCountsText = showStats ? contextStatsLine(props.stats, null) : null;
				const statsRows = showStats ? contextStatsRows(props.stats, speed) : [];
				const showUsage = settings.showUsage !== false && props.usage !== null && typeof props.usage === "object"
					&& (contextUsageTotal(props.usage) > 0 || cacheHit !== null);
				const usageLine = showUsage ? contextUsageLine(props.usage, cacheHit) : null;
				const usageRows = showUsage ? contextUsageRows(props.usage, cacheHit) : [];
				const onCompact = async () => {
					if (disabled) return;
					setCompactingMap((prev) => ({ ...prev, [props.sessionId]: true }));
					// v0.25.3：会话模块状态标签立即显示「压缩中」；结束后由事件流或本回调清除乐观态。
					props.onCompactingStart?.(props.sessionId);
					try {
						await call("compact", { sessionId: props.sessionId });
						toast(t("contextCompressed"), "success");
					} catch (error) {
						// bili 接管压缩时宿主返回 bili-managed：只给明确说明，不显示「压缩失败」
						if (error?.code === "bili-managed") toast(t("contextCompactBiliManaged"), "warn");
						else if (error?.code === "busy") toast(t("contextBusy"));
						else if (error?.code === "unavailable") toast(t("contextUnavailable"));
						else toast(interpolate(t("contextFailed"), { detail: error?.message ?? String(error) }));
					} finally {
						setCompactingMap((prev) => ({ ...prev, [props.sessionId]: false }));
						props.onCompactingSettled?.(props.sessionId);
					}
				};
				/**
				 * v0.21.2：打开/关闭「交接」下拉菜单。
				 * 菜单宽度与「压缩」拆分按钮同宽、右侧对齐、贴按钮下沿 4px。
				 */
				const toggleHandoffMenu = (event) => {
					event?.stopPropagation?.();
					if (disabled) return;
					if (handoffMenu !== null) { setHandoffMenu(null); return; }
					// 用拆分按钮右边缘定位，拿不到时退回下拉按钮。
					const splitRect = splitRef.current !== null && splitRef.current !== undefined
						&& typeof splitRef.current.getBoundingClientRect === "function"
						? splitRef.current.getBoundingClientRect()
						: null;
					const rect = splitRect ?? (typeof event?.currentTarget?.getBoundingClientRect === "function"
						? event.currentTarget.getBoundingClientRect()
						: null);
					// 一级菜单只需容纳图标和两种语言中各自的最长标签。
					const width = t("handoffRead").length <= 4 ? 112 : 142;
					if (rect === null) { setHandoffMenu({ x: 8, y: 8, width }); return; }
					setHandoffMenu({
						x: Math.max(8, Math.round(rect.right - width)),
						y: Math.round(rect.bottom + 4),
						width,
					});
				};
				/** v0.29.0：点击「交接」先打开弹窗；取消、Esc 或点外部关闭，不启动子代理。 */
				const openHandoffDialog = () => {
					if (disabled) return;
					setHandoffMenu(null);
					setHandoffGuidance("");
					setHandoffDialogOpen(true);
				};
				const closeHandoffDialog = () => {
					if (handoffBusy || handoffBusyRef.current) return;
					setHandoffDialogOpen(false);
					setHandoffGuidance("");
				};
				const handoffDialogDismiss = useOverlayDismiss(closeHandoffDialog, handoffDialogOpen);
				/**
				 * v0.21.2：在当前会话下启动 fork 子代理生成交接文档。
				 * v0.29.0：弹窗发送时把用户引导作为可选追加内容提交给宿主；留空只发基础提示词。
				 * 子代理写完后不回传主会话（宿主侧 delivery=caller），这里只负责发起与失败提示。
				 */
				const startHandoff = async () => {
					if (!handoffDialogOpen || disabled || handoffBusyRef.current) return;
					const targetSession = typeof props.sessionId === "string" ? props.sessionId : "";
					if (targetSession === "") {
						toast(interpolate(t("handoffFailed"), { detail: t("contextUnavailable") }), "error");
						return;
					}
					// v0.25.2：点击即显示「生成交接文档中」，不等待宿主创建子代理的往返；
					// 成功/失败都必须 settle 以清除这份乐观标记。
					props.onHandoffStart?.(targetSession);
					handoffBusyRef.current = true;
					setHandoffBusy(true);
					try {
						// 文件名后缀跟随当前 HUD 界面语言；语言服务不可用时回退中文后缀。
						let handoffLanguage = "zh-CN";
						try {
							const active = ctx.locale?.getSnapshot?.().active;
							if (typeof active === "string" && active !== "") handoffLanguage = active;
						} catch { /* 语言服务不可用时使用中文后缀 */ }
						const guidance = handoffGuidance.trim();
						const payload = { sessionId: targetSession, label: t("handoffLabel"), language: handoffLanguage, ...(guidance === "" ? {} : { guidance }) };
						const started = await call("handoff", payload);
						props.onHandoffSettled?.(targetSession, started ?? {});
						toast(t("handoffStarted"), "success");
						setHandoffDialogOpen(false);
						setHandoffGuidance("");
					} catch (error) {
						props.onHandoffSettled?.(targetSession, null);
						// 宿主错误码映射成本地化文案（其余错误原样展示宿主信息）。
						const code = error?.code;
						if (code === "missing") toast(t("handoffNoAgent"), "error");
						else if (code === "unsupported") toast(t("handoffUnsupported"), "error");
						else toast(interpolate(t("handoffFailed"), { detail: error?.message ?? String(error) }), "error");
					} finally {
						handoffBusyRef.current = false;
						setHandoffBusy(false);
					}
				};
				/** v0.25.1：上下文明细提示同样贴在 HUD 面板外侧，以当前进度条/统计行为纵向锚点。 */
				const showTip = (event, kind) => {
					cancelHoverTipClose(tipCloseTimerRef, globalThis);
					const style = hudOutsideTipStyle(event?.currentTarget ?? null, 260);
					if (style === null) { setTip(null); return; }
					setTip({ kind, style });
				};
				const cancelTipClose = () => cancelHoverTipClose(tipCloseTimerRef, globalThis);
				const hideTip = () => {
					cancelTipClose();
					setTip(null);
				};
				const tipOpen = tip !== null;
				react.useEffect(() => {
					if (!tipOpen) return undefined;
					const hide = () => hideTip();
					globalThis.addEventListener?.("scroll", hide, true);
					const stopPanelPrefs = subscribePanelPrefs(hide);
					const stopHud = subscribeHud(hide);
					const stopSidebar = subscribeSidebar(hide);
					return () => {
						cancelHoverTipClose(tipCloseTimerRef, globalThis);
						globalThis.removeEventListener?.("scroll", hide, true);
						stopPanelPrefs();
						stopHud();
						stopSidebar();
					};
				}, [tipOpen]);
				const tipRows = (rows) => react.createElement("div", { className: "hud-context-tip-rows" },
					rows.map((row) => react.createElement("div", { className: "hud-context-tip-row", key: row.label },
						react.createElement("span", { className: "hud-context-tip-label" },
							row.color === undefined ? null : react.createElement("span", { className: "hud-context-swatch", style: { background: row.color } }),
							row.label),
						// v0.23.0：百分比单独成列并用次要色（灰）展示；token 数与百分比合在右侧一组，避免中间留大空隙。
						row.percent === undefined
							? react.createElement("span", { className: "hud-context-tip-value" }, row.value)
							: react.createElement("span", { className: "hud-context-tip-numbers" },
								react.createElement("span", { className: "hud-context-tip-value" }, row.value),
								react.createElement("span", { className: "hud-context-tip-percent" }, row.percent)))));
				// v0.27.3：折叠态悬停框里的活动统计项（与展开态活动行同一组数值与文案）。
				const activityTipItems = activityRow === null ? [] : activityItems.map((item) => ({
					kind: item.kind,
					value: formatExactTokens(item.value),
					label: t(item.labelKey),
				}));
				// v0.25.3：折叠态进度条悬停框额外展示活动统计、统计与用量；展开态保持原七类明细提示。
				const contextTip = contextTipPresentation(props.fold === true, parts.length, statsLine, usageLine, activityTipItems);
				const foldedTipLines = contextTip.extraLines;
				// 展开行与折叠提示互斥，复用同一个测量入口。计数变化时重新测量，普通轮询不触发布局。
				const activityVisible = activityRow !== null && (!props.fold || tip?.kind === "breakdown");
				useLayoutEffect(() => {
					if (contextEnglish && activityVisible && activityRef.current) return watchContextActivityWidth(activityRef.current);
				}, [contextEnglish, activityVisible, props.fold, activityRow?.tools, activityRow?.commands, activityRow?.skills, activityRow?.agents]);
				/** 工具 / 命令 / 技能 / 子 Agent 悬停卡：只做信息展示，不提供打开上下文标签页的入口。 */
				const renderActivityTip = (kind) => {
					const head = (title, summary) => react.createElement("div", { className: "hud-context-tip-head" },
						react.createElement("span", null, title),
						react.createElement("span", { className: "hud-context-tip-head-summary" }, summary));
					const countSummary = (count, withRuns) => [
						react.createElement("b", { key: "n" }, formatExactTokens(count)),
						" ",
						t("contextTipItemsUnit"),
						...(withRuns
							? [" ", react.createElement("i", { key: "dot" }, "·"), " ", react.createElement("b", { key: "total" }, formatExactTokens(withRuns)), " ", t("contextTipRunsUnit")]
							: []),
					];
					const empty = react.createElement("div", { className: "hud-context-tip-empty" }, t("contextTipEmpty"));
					if (kind === "tools" || kind === "commands") {
						const info = kind === "tools" ? toolTally : programTally;
						const title = t(kind === "tools" ? "contextTipToolsTitle" : "contextTipCommandsTitle");
						const max = info.rows.length > 0 ? info.rows[0].n : 1;
						return react.createElement(react.Fragment, null,
							head(title, countSummary(info.items, info.total)),
							info.rows.length === 0 ? empty : react.createElement("div", { className: "hud-context-rank-rows" },
								info.rows.map((row) => react.createElement("div", { className: "hud-context-rank-row", key: row.name },
									react.createElement("div", { className: "hud-context-rank-top" },
										react.createElement("span", { className: "hud-context-rank-name" },
											react.createElement("i", { style: { background: row.color } }),
											row.name),
										react.createElement("span", { className: "hud-context-rank-count" }, `×${formatExactTokens(row.n)}`)),
									react.createElement("span", { className: "hud-context-rank-track", "aria-hidden": "true" },
										react.createElement("i", { style: { width: `${Math.round(row.n / Math.max(max, 1) * 100)}%`, background: row.color } }))))),
							info.rest > 0 ? react.createElement("div", { className: "hud-context-tip-foot" }, interpolate(t("contextTipMore"), { count: info.rest })) : null);
					}
					if (kind === "skills") {
						const names = skillNames.slice(-5).reverse();
						const rest = Math.max(0, skillNames.length - names.length);
						return react.createElement(react.Fragment, null,
							head(t("contextTipSkillsTitle"), countSummary(skillNames.length)),
							names.length === 0 ? empty : react.createElement("div", { className: "hud-context-skill-rows" },
								names.map((name) => react.createElement("div", { className: "hud-context-skill-row", key: name },
									react.createElement("svg", { width: 12, height: 12, viewBox: "0 0 10 10", "aria-hidden": "true" },
										react.createElement("path", { d: "M5 1.2l.9 2.6 2.6.9-2.6.9L5 8.8 4.1 5.6 1.5 4.7l2.6-.9z", fill: "currentColor" })),
									react.createElement("span", null, name)))),
							rest > 0 ? react.createElement("div", { className: "hud-context-tip-foot" }, interpolate(t("contextTipMore"), { count: rest })) : null);
					}
					const shown = agentItems.slice(0, 5);
					const rest = Math.max(0, agentItems.length - shown.length);
					return react.createElement(react.Fragment, null,
						head(t("contextTipAgentsTitle"), countSummary(agentItems.length)),
						shown.length === 0 ? empty : react.createElement("div", { className: "hud-context-agent-rows" },
							shown.map((agent) => {
								const ago = agent.running ? null : hudAgoLabel(agent.updatedAt);
								const stateText = agent.running
									? t("contextTipAgentRunning")
									: [t("contextTipAgentIdle"), ago].filter((part) => typeof part === "string" && part !== "").join(" · ");
								return react.createElement("div", { className: "hud-context-agent-row", key: agent.id },
									react.createElement("i", { className: "hud-context-agent-dot", "data-on": agent.running, "aria-hidden": "true" }),
									react.createElement("span", { className: "hud-context-agent-name" }, agent.label),
									react.createElement("span", { className: "hud-context-agent-state", "data-on": agent.running }, stateText));
							})),
						rest > 0 ? react.createElement("div", { className: "hud-context-tip-foot" }, interpolate(t("contextTipMore"), { count: rest })) : null);
				};
				let tipNode = null;
				if (tip !== null) {
					let body = null;
					if (tip.kind === "breakdown" && contextTip.showsBreakdown) {
						// v0.21.6：七类明细带占比，与 dsh-context 的图例一致。
						const breakdownRows = !contextTip.hasParts ? null : tipRows(parts.map((part) => ({
							label: part.label,
							color: part.color,
							value: `~${formatCompactTokens(part.tokens)}`,
							percent: `${part.percent.toFixed(1)}%`,
						})));
						const extraLines = foldedTipLines.length === 0 ? null : react.createElement(react.Fragment, null,
							breakdownRows === null ? null : react.createElement("div", { className: "hud-context-tip-rule" }),
							react.createElement("div", { className: "hud-context-tip-lines" },
								foldedTipLines.map((line) => line.kind === "activity"
									? react.createElement("div", {
										key: line.kind,
										className: "hud-context-tip-line hud-context-tip-activity",
										...activityLayout,
									},
										line.items.map((item, index) => react.createElement(react.Fragment, { key: item.kind },
											index === 0 ? null : react.createElement("span", { className: "hud-context-activity-sep", "aria-hidden": "true" }, "·"),
											react.createElement("span", { className: "hud-context-tip-activity-item" },
												react.createElement("b", { className: "hud-context-activity-value" }, item.value),
												" ",
												react.createElement("span", null, item.label)))))
									: react.createElement("div", {
										key: line.kind,
										className: "hud-context-tip-line",
									},
										react.createElement(Icon, { name: line.icon, size: 14 }),
										react.createElement("span", null, line.text)))));
						body = react.createElement(react.Fragment, null, breakdownRows, extraLines);
					} else if (tip.kind === "stats" && statsRows.length > 0) {
						body = react.createElement(react.Fragment, null,
							react.createElement("div", { className: "hud-context-tip-head" },
								react.createElement(Icon, { name: "gauge", size: 14 }),
								react.createElement("span", null, t("contextStatsTitle")),
								react.createElement("span", { className: "hud-context-tip-head-value" }, statsCountsText)),
							react.createElement("div", { className: "hud-context-tip-rule" }),
							tipRows(statsRows));
					} else if (tip.kind === "usage" && usageRows.length > 0) {
						body = react.createElement(react.Fragment, null,
							react.createElement("div", { className: "hud-context-tip-head" },
								react.createElement(Icon, { name: "database", size: 14 }),
								react.createElement("span", null, t("contextUsageTitle")),
								react.createElement("span", { className: "hud-context-tip-head-value" }, `${formatExactTokens(contextUsageTotal(props.usage))} tok`)),
							react.createElement("div", { className: "hud-context-tip-rule" }),
							tipRows(usageRows));
					} else if (tip.kind === "tools" || tip.kind === "commands" || tip.kind === "skills" || tip.kind === "agents") {
						if (activityRow !== null) body = renderActivityTip(tip.kind);
					}
					if (body !== null) {
						tipNode = react_dom.createPortal(react.createElement("div", {
							className: "hud-context-tip",
							role: "tooltip",
							"data-kind": tip.kind,
							style: tip.style,
						}, body), document.body);
					}
				}
				const statsLineNode = statsLine === null ? null : react.createElement("div", {
					className: "hud-context-stat",
					onMouseEnter: (event) => { if (statsRows.length > 0) showTip(event, "stats"); },
					onMouseLeave: hideTip,
				},
					react.createElement(Icon, { name: "gauge", size: 14 }),
					react.createElement("span", { className: "hud-context-stat-text" }, statsLine));
				const usageLineNode = usageLine === null ? null : react.createElement("div", {
					className: "hud-context-stat",
					onMouseEnter: (event) => { if (usageRows.length > 0) showTip(event, "usage"); },
					onMouseLeave: hideTip,
				},
					react.createElement(Icon, { name: "database", size: 14 }),
					react.createElement("span", { className: "hud-context-stat-text" }, usageLine));
				/** v0.22.3：进度条节点（展开态与「折叠时保留进度条」共用同一份渲染）。 */
				const contextBarNode = react.createElement("div", {
					className: "hud-bar",
					role: "img",
					"aria-label": countText,
					// v0.25.3：进度条自身只负责分段明细提示；样式切换到外层模块区域统一处理。
					onMouseEnter: (event) => {
						if (contextTip.showsBreakdown) showTip(event, "breakdown");
					},
					onMouseLeave: hideTip,
				},
					react.createElement("div", { className: "hud-bar-track" },
						bar.segmented
							? react.createElement("div", { className: "hud-context-segments", style: { width: `${bar.segmentsWidth ?? bar.ratio ?? 0}%` } },
								bar.parts.filter((part) => part.tokens > 0).map((part) => react.createElement("div", {
									key: part.key,
									className: "hud-context-segment",
									style: { width: `${part.percent}%`, background: part.color },
								})))
							: react.createElement("div", { className: "hud-bar-fill", style: { width: `${bar.ratio ?? 0}%`, background: bar.color } })));
				/** v0.29.0：交接引导弹窗（portal 到 body，不受面板 overflow 裁切）。 */
				const handoffDialogNode = !handoffDialogOpen ? null : react_dom.createPortal(
					react.createElement("div", {
						className: "hud-modal",
						role: "dialog",
						"aria-modal": "true",
						"aria-label": t("contextHandoff"),
						...handoffDialogDismiss,
					},
						react.createElement("div", { className: "hud-modal-card hud-modal-card-sm hud-handoff-modal", "data-hud-dialog": "handoff", onClick: (event) => event.stopPropagation() },
							react.createElement("div", { className: "hud-modal-head" },
								react.createElement(Icon, { name: "list-pen", size: 14 }),
								react.createElement("span", { className: "hud-modal-title" }, t("contextHandoff")),
								react.createElement("button", { type: "button", className: "hud-modal-close", onClick: closeHandoffDialog, disabled: handoffBusy }, t("closeModal"))),
							react.createElement("div", { className: "hud-modal-body" },
								react.createElement("div", { className: "hud-confirm-body" },
									react.createElement("label", { className: "hud-handoff-label", htmlFor: "hud-handoff-guidance" }, t("handoffGuidanceLabel")),
									react.createElement("textarea", {
										id: "hud-handoff-guidance",
										className: "hud-handoff-input",
										rows: 5,
										maxLength: 20000,
										value: handoffGuidance,
										placeholder: t("handoffGuidancePlaceholder"),
										"data-autofocus": "true",
										disabled: handoffBusy,
										...IME_INPUT_PROPS,
										onChange: (event) => setHandoffGuidance(event?.target?.value ?? ""),
									}),
									react.createElement("div", { className: "hud-handoff-hint" }, t("handoffGuidanceHint")),
									react.createElement("div", { className: "hud-confirm-actions" },
										react.createElement("button", { type: "button", className: "hud-settings-btn", "data-kind": "cancel", onClick: closeHandoffDialog, disabled: handoffBusy }, t("settingsCancel")),
										react.createElement("button", { type: "button", className: "hud-settings-btn", "data-kind": "confirm", onClick: () => { void startHandoff(); }, disabled }, handoffBusy ? t("handoffSending") : t("handoffSend"))))))), document.body);
				/** v0.25.3：折叠时始终保留进度条，压缩 / 交接按钮隐藏。 */
				return react.createElement(react.Fragment, null,
					react.createElement("div", {
						className: "hud-section",
						// v0.25.3：进度条分段样式的悬停热区扩大到上下文模块整体区域。
						onMouseEnter: () => setContextHovered(true),
						onMouseLeave: () => setContextHovered(false),
					},
						react.createElement("div", {
							className: "hud-module-head",
							"data-fold": props.fold === true,
							// 与其它模块一致：点标题行任意处都能折叠/展开。
							onClick: () => props.onFoldChange?.(props.fold !== true),
						},
							react.createElement(Icon, { name: "context" }),
							react.createElement("span", { className: "hud-module-title" }, t("contextModule")),
							react.createElement("span", { className: "hud-module-count hud-context-count", title: ratio === null ? undefined : `${formatExactTokens(usedTokens)} / ${formatExactTokens(windowSize)}` }, countText),
							// v0.19.2：上下文模块可折叠，折叠后只保留标题行（占用率仍在标题里）。
							react.createElement("button", {
								type: "button",
								className: "hud-module-fold",
								"data-fold": props.fold === true,
								"aria-label": t(props.fold === true ? "expandModule" : "collapseModule"),
								onClick: (event) => { event.stopPropagation(); props.onFoldChange?.(props.fold !== true); },
							}, react.createElement(FoldChevron))),
						react.createElement("div", {
							className: props.fold === true ? "hud-context-row hud-context-row-folded" : "hud-context-row",
						},
							contextBarNode,
							// v0.22.3：折叠时只保留进度条，压缩 / 交接入口隐藏。
							props.fold === true ? null : react.createElement("div", { className: "hud-split", ref: splitRef },
								react.createElement("button", {
									type: "button",
									className: "hud-split-main",
									disabled,
									onClick: onCompact,
								}, compacting ? t("contextCompressing") : t("contextCompress")),
								react.createElement("span", { className: "hud-split-divider", "aria-hidden": "true" }),
								react.createElement("button", {
									type: "button",
									className: "hud-split-toggle",
									disabled,
									"data-open": handoffMenu !== null,
									"aria-haspopup": "menu",
									"aria-expanded": handoffMenu !== null,
									"aria-label": t("contextHandoffMenu"),
									title: t("contextHandoffMenu"),
									onClick: toggleHandoffMenu,
								}, react.createElement(FoldChevron, { size: 12 })))),
						// v0.22.1：明细列表（开关关闭时保持 v0.21 的「仅悬浮查看」）。
						props.fold === true || !breakdownVisible ? null : react.createElement("div", { className: "hud-context-breakdown", role: "list" },
							parts.map((part) => react.createElement("div", { className: "hud-context-breakdown-row", role: "listitem", key: part.key },
								react.createElement("span", { className: "hud-context-breakdown-label" },
									react.createElement("span", { className: "hud-context-swatch", style: { background: part.color } }),
									part.label),
								react.createElement("span", { className: "hud-context-breakdown-tokens" }, `~${formatCompactTokens(part.tokens)}`),
								react.createElement("span", { className: "hud-context-breakdown-percent" }, `${part.percent.toFixed(1)}%`)))),
						props.fold === true || activityRow === null ? null : react.createElement("div", {
							className: "hud-context-activity",
							role: "list",
						}, activityLineNode()),
						props.fold === true || (statsLineNode === null && usageLineNode === null) ? null : react.createElement("div", { className: "hud-context-stats" },
							statsLineNode,
							usageLineNode)),
					// v0.21.2：「交接」下拉菜单（portal 到 body，不受面板 overflow 裁切）。
					handoffMenu === null ? null : react.createElement(HudMenu, {
						items: [
							{ key: "handoff", label: t("contextHandoff"), icon: { asset: "list-pen" }, run: openHandoffDialog },
							{ key: "read", label: t("handoffRead"), icon: { asset: "at" },
								openSubmenu: (menu, row) => setHandoffMenu({ ...handoffMenu,
									anchor: handoffMenu.anchor ? null : { left: menu.left, right: menu.right, top: row.top },
								}) },
						],
						x: handoffMenu.x,
						y: handoffMenu.y,
						width: handoffMenu.width,
						label: t("contextHandoffMenu"),
						onClose: () => setHandoffMenu(null),
					}, handoffMenu.anchor ? react.createElement(HandoffDocuments, {
						key: props.sessionId, sessionId: props.sessionId, anchor: handoffMenu.anchor,
						onClose: () => setHandoffMenu(null),
					}) : null),
					tipNode,
					handoffDialogNode);
			}

/* @include git */
			// —— 子代理模块 ——
			/**
			 * v0.22.1：Git 模块按快照引用做浅比较 memo——其它模块更新或轮询内容不变时不再整块重渲染。
			 */
			const MemoGitModule = react.memo(GitModule);

			function ActivityStatusGlyph({ status }) {
				const StateDot = officialControl("StateDot");
				if (status === "running") {
					return StateDot === null
						? react.createElement("span", { className: "hud-activity-spinner", "aria-hidden": "true" })
						: react.createElement(StateDot, { state: "ongoing", size: 14 });
				}
				if (status === "attention") {
					// 与官方会话面板 attention 状态同形：实心圆内镂空感叹号（evenodd 挖空，跟随主题色）。
					return react.createElement("svg", {
						width: 14, height: 14, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true",
					}, react.createElement("path", {
						fillRule: "evenodd", clipRule: "evenodd", fill: "currentColor",
						d: "M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1ZM8 4.05a.75.75 0 0 1 .75.75v3.6a.75.75 0 0 1-1.5 0V4.8a.75.75 0 0 1 .75-.75ZM8 10.32a.88.88 0 1 1 0 1.76.88.88 0 0 1 0-1.76Z",
					}));
				}
				const CheckCircle = officialIcon("IconCheckCircleOutlineRegular");
				if (status === "done" && CheckCircle !== null) return react.createElement(CheckCircle, { size: 14 });
				const mark = { failed: "M5 5l6 6m0-6-6 6", canceled: "M5 5l6 6", done: "m5 8 2 2 4-4" }[status];
				return react.createElement("svg", {
					width: 14, height: 14, viewBox: "0 0 16 16", fill: "none",
					stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round",
					"aria-hidden": "true",
				}, react.createElement("circle", { cx: 8, cy: 8, r: 6.3 }), react.createElement("path", { d: mark }));
			}

			function activityStatusIcon(status, label) {
				return react.createElement("span", { className: "hud-activity-status", "data-status": status, role: "img", "aria-label": label },
					react.createElement(ActivityStatusGlyph, { status }));
			}

			function activityTrailingIcon(name = "IconChevronRightOutlineRegular", fallback = "\u203a") {
				const TrailingIcon = officialIcon(name);
				return react.createElement("span", { className: "hud-activity-chevron", "aria-hidden": "true" },
					TrailingIcon === null ? fallback : react.createElement(TrailingIcon, { size: 14 }));
			}

			function useNativeSubagentItems(sessionId, visible) {
				// 与官方会话面板共用会话活动快照；HUD 的执行状态和侧栏打开逻辑仍由原入口提供。
				const hub = ctx.get?.("sessionPanelActivities");
				const select = react.useCallback((snapshot) => snapshot.get(sessionId)?.get("subagents"), [sessionId]);
				const items = useSnapshot(visible ? hub?.items : undefined, select, undefined);
				react.useEffect(() => visible ? hub?.hold?.(sessionId) : undefined, [hub, sessionId, visible]);
				return visible ? items : undefined;
			}

			function subagentActivity(entry, item, row, now) {
				const status = entry.activity === "running" ? "running" : entry.status === "failed" ? "failed" : "done";
				const statusLabel = t(status === "running" ? "subagentRunning" : status === "failed" ? "subagentFailed" : "subagentDone");
				const timing = row?.projectionValues?.subagentTiming;
				const stamp = item?.time ?? (status === "running" ? timing?.active?.since ?? entry.createdAt : timing?.lastTurnEndedAt ?? row?.updatedAt);
				const time = typeof item?.time === "string" ? item.time : status === "running"
					? (Number.isFinite(stamp) ? formatSessionElapsed(Math.max(0, now - stamp), t) : undefined)
					: hudAgoLabel(stamp) ?? undefined;
				const details = item?.details;
				const facts = [];
				if (Number.isFinite(details?.usage?.tokens)) {
					facts.push({ kind: "tokens", label: `${formatCompactTokens(details.usage.tokens)} tok` });
				}
				if (status !== "running" && Number.isFinite(details?.usage?.durationMs)) {
					facts.push({ kind: "duration", label: formatSessionElapsed(details.usage.durationMs, t) });
				}
				return {
					status, statusLabel, time, facts,
					detailStatus: item?.status === status ? details?.statusText ?? statusLabel : statusLabel,
					lines: details?.description,
				};
			}

			function newestSubagentsFirst(entries, byId, nativeById) {
				// 旧宿主按目录写入顺序返回；无时间或时间相同的记录也按新条目在前展示。
				const ranked = [...entries].reverse().map((entry) => ({
					entry,
					time: hudStampValue(entry.createdAt)
						?? hudStampValue(byId[entry.id]?.createdAt)
						?? hudStampValue(nativeById.get(entry.id)?.time)
						?? hudStampValue(byId[entry.id]?.updatedAt)
						?? 0,
				}));
				return ranked.sort((left, right) => right.time - left.time).map(({ entry }) => entry);
			}

			function SubagentsModule(props) {
				// v0.19.2：子代理超过 3 个时默认只展示 3 个，与「产物」模块同一套折叠交互。
				const [expanded, setExpanded] = react.useState(false);
				const rowsRef = react.useRef(null);
				const hoverLayout = useHoverCardLayout(rowsRef, props.fold);
				const nativeItems = useNativeSubagentItems(props.sessionId, !props.fold && Boolean(props.sessionId));
				const nativeById = new Map(nativeItems?.map((item) => [item.id, item]));
				const view = previewListRows(newestSubagentsFirst(props.entries, props.byId, nativeById), expanded);
				const hasRunning = view.rows.some((entry) => entry.activity === "running");
				const [, tick] = react.useState(0);
				react.useEffect(() => {
					if (props.fold) return undefined;
					const timer = setInterval(() => tick((value) => value + 1), hasRunning ? 1000 : 60000);
					return () => clearInterval(timer);
				}, [props.fold, hasRunning]);
				const now = Date.now();
				return react.createElement("div", { className: "hud-section" },
					react.createElement(ModuleHead, {
						icon: "subagents",
						title: t("subagentsModule"),
						countText: String(props.entries.length),
						fold: props.fold,
						onToggle: () => props.onFoldChange(!props.fold),
					}),
					props.fold ? null : react.createElement("div", { className: "hud-module-body hud-activity-list", ref: rowsRef },
						view.rows.map((entry) => {
							const row = props.byId[entry.id];
							const nativeItem = nativeById.get(entry.id);
							const label = nativeItem?.text ?? entry.label ?? row?.title ?? row?.displayTitle ?? entry.id;
							const { status, statusLabel, time, detailStatus, lines, facts } = subagentActivity(entry, nativeItem, row, now);
							// v0.23.3：悬停操作条 —— @ 把子代理会话作为官方 mention 插入当前输入框。
							const mention = (event) => {
								event.stopPropagation();
								void mentionSubagentInComposer(props.sessionId, entry, label).then((result) => {
									if (result.ok === true) return;
									if (result.reason === "no-target") { toast(t("noteSendTargetMissing"), "error"); return; }
									if (result.reason === "busy") { toast(t("noteQuoteBusy"), "error"); return; }
									if (result.reason === "unsupported") { toast(t("noteQuoteUnsupported"), "error"); return; }
									toast(t("subagentMentionFailed"), "error");
								});
							};
							const glyph = activityStatusIcon(status, statusLabel);
							const fallback = hudHoverCardContent({ title: label, timeText: [detailStatus, time].filter(Boolean).join(" · ") });
							const content = props.renderFactorySlot?.("conversation.session.panel.details", {
								title: label,
								status: { label: detailStatus, time },
								statusIcon: glyph,
								lines,
								facts,
							}, { fallback }) ?? fallback;
							const anchor = react.createElement("div", {
								className: "hud-activity-item",
								style: { marginInlineStart: Math.max(0, (entry.depth ?? 1) - 1) * 14 },
							},
								react.createElement("button", {
									type: "button",
									className: "hud-subagent-row",
									onClick: () => { props.onOpen(entry); },
								},
									glyph,
									react.createElement("span", { className: "hud-activity-label" }, label),
									time ? react.createElement("span", { className: "hud-activity-time" }, time) : null,
									activityTrailingIcon()),
								react.createElement("span", { className: "hud-activity-actions" },
									react.createElement("button", {
										type: "button",
										className: "hud-ic-btn",
										"data-tone": "info",
										"aria-label": t("subagentAddToInput"),
										title: t("subagentAddToInput"),
										onClick: mention,
									}, react.createElement(Icon, { name: "at", size: 13 }))));
							return react.createElement(HudHoverCard, { key: entry.id, anchor, content, openDelayMs: 200, ...hoverLayout });
						}),
						listMoreButton({
							expanded: view.expanded,
							remaining: view.remaining,
							expandText: interpolate(t("subagentsExpandRest"), { count: String(view.remaining) }),
							onToggle: setExpanded,
						})));
			}

			// —— 侧边对话模块（v0.28.0）——
			/** 与官方会话面板共用 sidechat 活动快照：数据、归档过滤、状态与打开动作都由官方插件给出。 */
			function useNativeSidechatItems(sessionId, visible) {
				const hub = ctx.get?.("sessionPanelActivities");
				const select = react.useCallback((snapshot) => snapshot.get(sessionId)?.get("sidechat"), [sessionId]);
				const items = useSnapshot(visible ? hub?.items : undefined, select, undefined);
				react.useEffect(() => visible ? hub?.hold?.(sessionId) : undefined, [hub, sessionId, visible]);
				return visible && Array.isArray(items) ? items : [];
			}

			/** 官方 ActivitySection 的排序口径：进行中在前（需要处理 → 运行中），已结束在后；组内时间倒序。 */
			function orderedSidechatItems(items) {
				const list = Array.isArray(items) ? items.filter((item) => item !== null && typeof item === "object" && typeof item.id === "string") : [];
				const stamp = (item) => (typeof item.time === "number" && Number.isFinite(item.time) ? item.time : undefined);
				const latestFirst = (left, right) => {
					const a = stamp(left), b = stamp(right);
					if (a === b) return 0;
					if (a === undefined) return 1;
					if (b === undefined) return -1;
					return b - a;
				};
				const tier = (status) => status === "attention" ? 0 : status === "running" ? 1 : status === "waiting" ? 2 : 3;
				const active = list.filter((item) => tier(item.status) < 3);
				const settled = list.filter((item) => tier(item.status) >= 3);
				active.sort((left, right) => tier(left.status) - tier(right.status) || latestFirst(left, right));
				settled.sort(latestFirst);
				return [...active, ...settled];
			}

			/** 侧边对话状态 → HUD 状态（官方活动只会给出 attention / running / done）。 */
			function sidechatStatusOf(status) {
				return status === "attention" ? "attention" : status === "running" || status === "waiting" ? "running" : "done";
			}

			/** 官方活动行口径的用时：秒 / 分秒 / 时分 / 天时。 */
			function sidechatDurationLabel(ms) {
				const total = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
				const days = Math.floor(total / 86400);
				const hours = Math.floor(total / 3600) % 24;
				const minutes = Math.floor(total / 60) % 60;
				const seconds = total % 60;
				if (days > 0) return interpolate(t("sidechatDurationDays"), { days: String(days), hours: String(hours) });
				if (hours > 0) return interpolate(t("sidechatDurationHours"), { hours: String(hours), minutes: String(minutes) });
				if (minutes > 0) return interpolate(t("sidechatDurationMinutes"), { minutes: String(minutes), seconds: String(seconds) });
				return interpolate(t("sidechatDurationSeconds"), { seconds: String(seconds) });
			}

			/** 官方活动行口径的相对时间（无空格的紧凑写法）。 */
			function sidechatRelativeLabel(at, now) {
				const bucket = hudRelativeTime(at, now);
				const key = {
					now: "sidechatRelativeNow",
					minutes: "sidechatRelativeMinutes",
					hours: "sidechatRelativeHours",
					days: "sidechatRelativeDays",
					months: "sidechatRelativeMonths",
					years: "sidechatRelativeYears",
				}[bucket.unit];
				if (key === undefined) return undefined;
				return bucket.unit === "now" ? t(key) : interpolate(t(key), { n: String(bucket.n) });
			}

			/** 复制官方 rowTimeOf：running 显示用时，done 显示相对时间，attention 不显示时间。 */
			function sidechatRowTime(item, now) {
				const time = item?.time;
				if (typeof time === "string") return time === "" ? undefined : time;
				if (typeof time !== "number" || !Number.isFinite(time)) return undefined;
				if (item.status === "running") return sidechatDurationLabel(Math.max(0, now - time));
				if (item.status === "done" || item.status === "failed" || item.status === "canceled") return sidechatRelativeLabel(time, now);
				return undefined;
			}

			function sidechatHoverDetails(item, statusLabel, time, statusIcon) {
				const details = item?.details;
				const title = details?.title === null ? undefined : (details?.title ?? item?.text ?? "");
				return {
					title,
					status: { label: statusLabel, time: time === statusLabel ? undefined : time },
					statusIcon,
					lines: details?.description,
				};
			}

			function SidechatsModule(props) {
				const [expanded, setExpanded] = react.useState(false);
				const rowsRef = react.useRef(null);
				const hoverLayout = useHoverCardLayout(rowsRef, props.fold);
				const items = orderedSidechatItems(props.items);
				const view = previewListRows(items, expanded);
				const hasRunning = items.some((item) => sidechatStatusOf(item.status) === "running");
				const [, tick] = react.useState(0);
				react.useEffect(() => {
					if (props.fold) return undefined;
					const timer = setInterval(() => tick((value) => value + 1), hasRunning ? 1000 : 30000);
					return () => clearInterval(timer);
				}, [props.fold, hasRunning]);
				const now = Date.now();
				return react.createElement("div", { className: "hud-section" },
					react.createElement(ModuleHead, {
						icon: "sidechat",
						title: t("sidechatModule"),
						countText: String(items.length),
						fold: props.fold,
						onToggle: () => props.onFoldChange(!props.fold),
					}),
					props.fold ? null : react.createElement("div", { className: "hud-module-body hud-activity-list", ref: rowsRef },
						view.rows.map((item) => {
							const status = sidechatStatusOf(item.status);
							const statusLabel = t(status === "running" ? "sidechatRunning" : status === "attention" ? "sidechatAttention" : "sidechatDone");
							const time = sidechatRowTime(item, now);
							const label = item?.text ?? item?.details?.title ?? item.id;
							const glyph = activityStatusIcon(status, statusLabel);
							const fallback = hudHoverCardContent({ title: label, timeText: [statusLabel, time].filter(Boolean).join(" · ") });
							const content = props.renderFactorySlot?.("conversation.session.panel.details",
								sidechatHoverDetails(item, statusLabel, time, glyph), { fallback }) ?? fallback;
							const open = () => {
								try { item.action?.onClick?.(); } catch { /* 官方打开动作异常时保持列表可用 */ }
							};
							const anchor = react.createElement("div", { className: "hud-activity-item" },
								react.createElement("button", {
									type: "button",
									className: "hud-subagent-row hud-sidechat-row",
									onClick: open,
								},
									glyph,
									react.createElement("span", { className: "hud-activity-label" }, label),
									time ? react.createElement("span", { className: "hud-activity-time" }, time) : null,
									activityTrailingIcon("IconRightUpOutlineRegular", "\u2197")));
							return react.createElement(HudHoverCard, { key: item.id, anchor, content, openDelayMs: 200, ...hoverLayout });
						}),
						listMoreButton({
							expanded: view.expanded,
							remaining: view.remaining,
							expandText: interpolate(t("sidechatExpandRest"), { count: String(view.remaining) }),
							onToggle: setExpanded,
						})));
			}

			// —— 任务模块 ——
			/**
			 * 取官方时间线插件的会话投影读面。timeline 投影声明了 summary:false，
			 * 不属于会话列表 summary 契约；官方客户端的 useProjection 也走同一个读面。
			 */
			function timelineProjectionFace(sessionsService, sessionId) {
				if (typeof sessionId !== "string" || sessionId === "") return undefined;
				try {
					const face = sessionsService?.binding?.(sessionId)?.session?.projections?.faceOf?.("timeline");
					return face !== null && typeof face === "object"
						&& typeof face.getSnapshot === "function" && typeof face.subscribe === "function" ? face : undefined;
				} catch { return undefined; }
			}

			/** 官方时间线状态 → HUD 任务状态；retired 与未知状态返回 null（不展示）。 */
			function timelineTaskStatusOf(status) {
				if (status === "done") return "completed";
				if (status === "active") return "in_progress";
				if (status === "pending" || status === "paused" || status === "blocked") return status;
				return null;
			}

			/**
			 * 复刻官方 timeline 的 measureAll 加权进度与分段口径：
			 * 同级权重 timeShare 按最大值归一；分组进度与状态由子任务派生，叶子取 done 比例。
			 * 返回 null 表示没有可测量的任务；不计算 remaining 与悬浮标题。
			 */
			function timelineMeasureOf(tasks) {
				if (!Array.isArray(tasks)) return null;
				const valid = [];
				const seen = new Set();
				for (const task of tasks) {
					if (task === null || typeof task !== "object") continue;
					if (typeof task.id !== "string" || task.id === "" || seen.has(task.id)) continue;
					if (typeof task.title !== "string" || task.title.trim() === "") continue;
					if (timelineTaskStatusOf(task.status) === null) continue;
					seen.add(task.id);
					const weight = Number.isFinite(task.timeShare) && task.timeShare > 0 ? task.timeShare : 1;
					const done = Array.isArray(task.done) && Number.isFinite(task.done[0]) && Number.isFinite(task.done[1]) && task.done[1] > 0
						? task.done : [0, 1];
					const parent = typeof task.parent === "string" && task.parent !== "" ? task.parent : null;
					valid.push({ id: task.id, parent, status: task.status, weight, done });
				}
				if (valid.length === 0) return null;
				const byId = new Map(valid.map((task) => [task.id, task]));
				const children = new Map();
				for (const task of valid) {
					const parent = task.parent !== null && byId.has(task.parent) ? task.parent : null;
					const siblings = children.get(parent);
					if (siblings === undefined) children.set(parent, [task]);
					else siblings.push(task);
				}
				const remainderState = (status) => status === "active" || status === "blocked" ? status : "pending";
				const emptyParts = () => ({ done: 0, active: 0, pending: 0, blocked: 0 });
				const aggregate = (items) => {
					if (items.length === 0 || items.some((item) => item.value === null)) return null;
					let largest = 0;
					for (const item of items) if (item.task.weight > largest) largest = item.task.weight;
					if (!(largest > 0)) return null;
					let total = 0;
					for (const item of items) total += item.task.weight / largest;
					if (!(total > 0)) return null;
					let allDone = true;
					let hasActive = false;
					let hasBlocked = false;
					let hasPaused = false;
					let weighted = 0;
					const parts = emptyParts();
					for (const item of items) {
						const share = item.task.weight / largest;
						const value = item.value;
						weighted += share * value.progress;
						if (value.status !== "done") allDone = false;
						if (value.status === "active") hasActive = true;
						else if (value.status === "blocked") hasBlocked = true;
						else if (value.status === "paused") hasPaused = true;
						for (const state of ["done", "active", "pending", "blocked"]) {
							parts[state] += (share / total) * value.parts[state];
						}
					}
					const status = allDone ? "done" : hasActive ? "active" : hasBlocked ? "blocked" : hasPaused ? "paused" : "pending";
					const progress = status === "done" ? 1 : Math.min(0.9999, weighted / total);
					parts.done = progress;
					const rest = parts.active + parts.pending + parts.blocked;
					for (const state of ["active", "pending", "blocked"]) {
						parts[state] = rest === 0 ? 0 : (parts[state] / rest) * (1 - progress);
					}
					if (rest === 0) parts[remainderState(status)] = 1 - progress;
					return { progress, status, parts };
				};
				const visiting = new Set();
				const measure = (task) => {
					if (visiting.has(task.id)) return null;
					const rows = children.get(task.id);
					if (rows === undefined || rows.length === 0) {
						const progress = task.status === "done" ? 1 : Math.max(0, Math.min(1, task.done[0] / task.done[1]));
						const parts = emptyParts();
						parts.done = progress;
						parts[remainderState(task.status)] += 1 - progress;
						return { progress, status: task.status, parts };
					}
					visiting.add(task.id);
					const items = rows.map((child) => ({ task: child, value: measure(child) }));
					visiting.delete(task.id);
					return aggregate(items);
				};
				const roots = children.get(null) ?? [];
				if (roots.length === 0) return null;
				return aggregate(roots.map((task) => ({ task, value: measure(task) })));
			}

			/** 与官方 formatProgress 的默认两位小数同口径：未完成最多 99.99%，完成后 100.00%。 */
			function formatTimelineProgress(value) {
				const clamped = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
				return Math.min(clamped * 100, clamped < 1 ? 99.99 : 100).toFixed(2);
			}

			/**
			 * 把单棵时间线任务树按 parent 先序展开为 HUD 行：过滤 retired 与非法节点，
			 * 孤儿提升为根，成环节点从平铺入口安全展开，避免死循环或丢任务。
			 */
			function timelineRowsOf(tasks) {
				if (!Array.isArray(tasks)) return [];
				const valid = [];
				const seen = new Set();
				for (const task of tasks) {
					if (task === null || typeof task !== "object") continue;
					if (typeof task.id !== "string" || task.id === "" || seen.has(task.id)) continue;
					if (typeof task.title !== "string" || task.title.trim() === "") continue;
					const status = timelineTaskStatusOf(task.status);
					if (status === null) continue;
					const parent = typeof task.parent === "string" && task.parent !== "" ? task.parent : null;
					seen.add(task.id);
					valid.push({ id: task.id, parent, title: task.title, status });
				}
				const byId = new Map(valid.map((task) => [task.id, task]));
				const children = new Map();
				for (const task of valid) {
					const parent = task.parent !== null && byId.has(task.parent) ? task.parent : null;
					const siblings = children.get(parent);
					if (siblings === undefined) children.set(parent, [task]);
					else siblings.push(task);
				}
				const rows = [];
				const visited = new Set();
				const visit = (parent, depth) => {
					for (const task of children.get(parent) ?? []) {
						if (visited.has(task.id)) continue;
						visited.add(task.id);
						rows.push({ id: task.id, content: task.title, status: task.status, depth: Math.min(depth, 8) });
						visit(task.id, depth + 1);
					}
				};
				visit(null, 0);
				// 无根或成环的任务没有入口：按原顺序在根层展开，避免静默丢失。
				for (const task of valid) {
					if (visited.has(task.id)) continue;
					visited.add(task.id);
					rows.push({ id: task.id, content: task.title, status: task.status, depth: 0 });
					visit(task.id, 1);
				}
				return rows;
			}

			/**
			 * 从官方 timeline 投影的 view 选当前活动树：优先 activeTreeId，找不到就用第一棵有可见任务的树。
			 * 无可见任务返回 null，调用方回退到现有 todo 任务源。
			 */
			function timelineTaskSourceOf(view) {
				if (view === null || typeof view !== "object" || !Array.isArray(view.trees)) return null;
				const activeId = typeof view.activeTreeId === "string" ? view.activeTreeId : null;
				let first = null;
				let firstTasks = null;
				let active = null;
				let activeTasks = null;
				for (const tree of view.trees) {
					if (tree === null || typeof tree !== "object" || typeof tree.id !== "string") continue;
					const rows = timelineRowsOf(tree.tasks);
					if (rows.length === 0) continue;
					const activityAt = tree.tasks.reduce((latest, task) =>
						Number.isFinite(task?.updatedAt) ? Math.max(latest, task.updatedAt) : latest,
						Math.max(
							Number.isFinite(tree.createdAt) ? tree.createdAt : -Infinity,
							Number.isFinite(tree.lastTaskUpdate) ? tree.lastTaskUpdate : -Infinity,
						),
					);
					const candidate = {
						source: "timeline",
						treeId: tree.id,
						treeTitle: typeof tree.title === "string" ? tree.title : "",
						rows,
						total: rows.length,
						allDone: rows.every((row) => row.status === "completed"),
						activityAt: Number.isFinite(activityAt) ? activityAt : null,
					};
					if (first === null) {
						first = candidate;
						firstTasks = tree.tasks;
					}
					if (tree.id === activeId) {
						active = candidate;
						activeTasks = tree.tasks;
						break;
					}
				}
				if (first === null) return null;
				const chosen = active ?? first;
				const measure = timelineMeasureOf(active !== null ? activeTasks : firstTasks) ?? {
					progress: 0,
					status: "pending",
					parts: { done: 0, active: 0, pending: 0, blocked: 0 },
				};
				return {
					...chosen,
					progress: measure.progress,
					progressStatus: measure.status,
					progressParts: measure.parts,
				};
			}

			/** 统一任务视图：时间线有可见任务时优先；否则沿用现有官方 todo 投影。 */
			function selectTaskView(todos, timelineSource) {
				if (timelineSource !== null && timelineSource !== undefined
					&& Array.isArray(timelineSource.rows) && timelineSource.rows.length > 0) return timelineSource;
				const rows = Array.isArray(todos) ? todos : [];
				return {
					source: "todo",
					treeId: "",
					treeTitle: "",
					rows,
					total: rows.length,
					allDone: rows.every((item) => item.status === "completed"),
				};
			}

			/**
			 * 订阅当前会话官方 timeline 投影：仅 trees / activeTreeId 变化时重新派生，
			 * 只更新报告或讨论时复用上一次任务源，避免无谓重渲染。
			 */
			function useTimelineTasks(sessionsService, sessionId) {
				const face = timelineProjectionFace(sessionsService, sessionId);
				const cacheRef = react.useRef({ face: undefined, trees: undefined, activeTreeId: undefined, source: null });
				const read = react.useCallback(() => {
					if (face === undefined) return null;
					let view;
					try { view = face.getSnapshot(); } catch { view = undefined; }
					const trees = view !== null && typeof view === "object" && Array.isArray(view.trees) ? view.trees : undefined;
					const activeTreeId = view !== null && typeof view === "object" ? view.activeTreeId : undefined;
					const cache = cacheRef.current;
					if (cache.face === face && cache.trees === trees && cache.activeTreeId === activeTreeId) return cache.source;
					const source = trees === undefined ? null : timelineTaskSourceOf(view);
					cacheRef.current = { face, trees, activeTreeId, source };
					return source;
				}, [face]);
				const subscribe = react.useCallback((listener) => {
					if (face === undefined) return () => {};
					try {
						const unsubscribe = face.subscribe(listener);
						return typeof unsubscribe === "function" ? unsubscribe : () => {};
					} catch { return () => {}; }
				}, [face]);
				if (typeof react.useSyncExternalStore === "function") {
					return react.useSyncExternalStore(subscribe, read, read);
				}
				const [value, setValue] = react.useState(read);
				react.useEffect(() => {
					const listener = () => setValue(read());
					const unsubscribe = subscribe(listener);
					listener();
					return unsubscribe;
				}, [subscribe, read]);
				return value;
			}

			function taskStatusIcon(status) {
				// 与 DSH 的 TodoPanel 共用 StateDot；时间线另有 blocked / paused 两种状态。
				const [state, title] = status === "completed" ? ["done", "taskDone"]
					: status === "in_progress" ? ["ongoing", "taskInProgress"]
						: status === "blocked" ? ["warning", "taskBlocked"]
							: status === "paused" ? ["idle", "taskPaused"]
								: ["idle", "taskTodo"];
				const StateDot = officialControl("StateDot");
				let glyph;
				if (StateDot !== null) glyph = react.createElement(StateDot, { state });
				else if (state === "ongoing") glyph = react.createElement(ActivityStatusGlyph, { status: "running" });
				else if (state === "done") glyph = react.createElement(Icon, { name: "tasks-done", keepColors: true });
				else if (state === "warning") {
					const Warning = officialIcon("IconWarningOutlineRegular");
					glyph = Warning !== null ? react.createElement(Warning, { size: 14 }) : react.createElement(Icon, { name: "tasks-todo" });
				} else glyph = react.createElement(Icon, { name: "tasks-todo" });
				return react.createElement("span", { className: "hud-task-icon", role: "img", "aria-label": t(title) }, glyph);
			}

			function TasksModule(props) {
				// v0.19.2：已完成任务整组移到列表最下方并默认折叠，组内保持原有先后（先完成的在上面）。
				// v0.26.0：时间线任务源额外支持层级缩进、blocked / paused 标签与未完成项折叠。
				const [doneExpanded, setDoneExpanded] = react.useState(false);
				const [openExpanded, setOpenExpanded] = react.useState(false);
				const items = Array.isArray(props.todos) ? props.todos : [];
				const view = splitCompleted(items, (item) => item.status === "completed");
				const done = view.completed.length;
				const active = items.filter((item) => item.status === "in_progress").length;
				const blocked = items.filter((item) => item.status === "blocked").length;
				const paused = items.filter((item) => item.status === "paused").length;
				const pending = items.length - done - active - blocked - paused;
				const timeline = props.taskSource === "timeline";
				// 时间线单树最多允许 500 个任务；未完成项超过 10 条时折叠，避免 HUD 面板被长树撑爆。
				const openOverflow = timeline ? Math.max(view.open.length - 10, 0) : 0;
				const visibleOpen = openOverflow > 0 && openExpanded !== true ? view.open.slice(0, 10) : view.open;
				const renderTask = (item, index) => {
					const isDone = item.status === "completed";
					const depth = Number.isFinite(item.depth) ? Math.max(0, Math.trunc(item.depth)) : 0;
					const rowProps = {
						className: "hud-task-row",
						"data-done": isDone,
						"data-status": item.status ?? "pending",
						key: typeof item.id === "string" ? item.id : `${item.content}-${index}`,
					};
					if (depth > 0) rowProps.style = { marginInlineStart: `${Math.min(depth, 8) * 14}px` };
					const stateLabel = item.status === "blocked" ? t("taskBlocked") : item.status === "paused" ? t("taskPaused") : null;
					return react.createElement("div", rowProps,
						taskStatusIcon(item.status),
						react.createElement("span", { className: "hud-task-name" }, item.content),
						stateLabel === null ? null : react.createElement("span", {
							className: "hud-chip",
							"data-kind": item.status === "blocked" ? "pending" : "warn",
						}, stateLabel));
				};
				const openToggle = listMoreButton({
					expanded: openExpanded,
					remaining: openOverflow,
					expandText: interpolate(t("tasksExpandRest"), { count: String(openOverflow) }),
					onToggle: setOpenExpanded,
				});
				const doneToggle = listMoreButton({
					expanded: doneExpanded,
					remaining: view.completed.length,
					expandText: t("tasksExpandDone"),
					onToggle: setDoneExpanded,
				});
				const summary = interpolate(t("tasksSummary"), { done, active, pending });
				const extraSummary = blocked > 0 || paused > 0
					? interpolate(t("tasksSummaryExtra"), { blocked, paused })
					: "";
				// v0.26.0：时间线活动树的官方口径加权进度条与百分比（仅在时间线任务源下显示）。
				const progressStatus = timeline && typeof props.progressStatus === "string" ? props.progressStatus : "pending";
				const progressValue = timeline && Number.isFinite(props.progress) ? Math.max(0, Math.min(1, props.progress)) : 0;
				const progressText = timeline ? formatTimelineProgress(progressValue) : "";
				const parts = props.progressParts !== null && typeof props.progressParts === "object" ? props.progressParts : null;
				const fractionOf = (state) => parts !== null && Number.isFinite(parts[state])
					? Math.max(0, Math.min(1, parts[state])) : 0;
				const progressWork = parts === null ? progressValue : Math.min(1, fractionOf("done") + fractionOf("active"));
				const progressNode = timeline
					? react.createElement("div", { className: "hud-task-progress-row" },
						react.createElement("div", {
							className: "hud-task-progress",
							"data-status": progressStatus,
							"data-segmented": parts === null ? undefined : true,
							role: "progressbar",
							"aria-label": t("taskProgress"),
							"aria-valuemin": 0,
							"aria-valuemax": 100,
							"aria-valuenow": Number(progressText),
							"aria-valuetext": `${progressText}%`,
						},
							parts === null
								? react.createElement("span", { style: { width: `${progressValue * 100}%` } })
								: ["done", "active", "pending", "blocked"].map((state) => react.createElement("span", {
									key: state,
									"data-part": state,
									"aria-hidden": "true",
									style: { width: `${fractionOf(state) * 100}%` },
								})),
							parts === null ? null : react.createElement("span", {
								key: "flow",
								className: "hud-task-progress-flow",
								"data-flow": progressStatus === "active" && progressWork > 0 ? true : undefined,
								"aria-hidden": "true",
								style: { width: `${progressWork * 100}%` },
							})),
						react.createElement("span", { className: "hud-task-progress-percent" }, `${progressText}%`))
					: null;
				return react.createElement("div", { className: "hud-section" },
					react.createElement(ModuleHead, {
						icon: "tasks",
						title: t("tasksModule"),
						countText: `${done}/${items.length}`,
						fold: props.fold,
						onToggle: () => props.onFoldChange(!props.fold),
					}),
					props.fold ? null : react.createElement("div", { className: "hud-module-body" },
						timeline && typeof props.treeTitle === "string" && props.treeTitle !== ""
							? react.createElement("div", { className: "hud-git-summary hud-task-tree-title", title: props.treeTitle }, props.treeTitle)
							: null,
						progressNode,
						visibleOpen.map(renderTask),
						openToggle,
						doneExpanded ? view.completed.map(renderTask) : null,
						doneToggle,
						react.createElement("div", { className: "hud-git-summary" },
							extraSummary === "" ? summary : `${summary} · ${extraSummary}`)));
			}

			// —— 「便笺」模块：按工作区共享（无 cwd 时降级会话级）+ localStorage 持久化；
			//     底部可拖拽调高度的 textarea +「添加至对话」把内容追加进目标会话输入框
			//     （composer draft），不清空便笺 ——
			/** 将文本追加到当前会话输入框（composer draft，空格分隔；同 better-sidebar 的 appendToDraft 语义）。 */
			async function appendToComposer(sessionId, text) {
				if (typeof sessionId !== "string" || sessionId === "" || typeof text !== "string" || text.trim() === "") return false;
				try {
					const sessions = ctx.get("sessions");
					let actx = sessions?.scope?.(sessionId);
					// 新建页选出的最近会话可能尚未绑定；先打开目标，让用户能看到追加的草稿。
					if (actx === undefined && typeof ctx.get("uiWorkspace")?.openSession === "function") {
						await ctx.get("uiWorkspace").openSession(sessionId);
						for (let attempt = 0; attempt < 30 && actx === undefined; attempt += 1) {
							actx = sessions?.scope?.(sessionId);
							if (actx === undefined) await new Promise(resolve => globalThis.setTimeout(resolve, 100));
						}
					}
					if (actx === undefined) return false;
					const conversation = ctx.get("conversation");
					if (conversation === undefined) return false;
					const input = conversation.input?.for?.(actx);
					if (input === undefined || input.state === undefined || typeof input.setDraft !== "function") return false;
					const snapshot = input.state.getSnapshot();
					if (snapshot.phase === "adjudicating" || snapshot.phase === "submitting") return false;
					const draft = String(snapshot.draft ?? "");
					input.setDraft(draft.trim() === "" ? text : `${draft.trim()} ${text}`);
					return true;
				} catch { return false; }
			}

			/**
			 * v0.23.3：编码官方「会话引用」内联 token——与宿主 dsh-session-reference/uri.ts 完全一致：
			 * `@[label](dsh-session:<base64url(JSON.stringify(sessionId))>)`，label 转义 `\`、`[`、`]`。
			 * 宿主在 agent/pre-step 解析该 token 并把目标会话快照注入模型上下文，因此可以直接发出去。
			 * @param sessionId 目标会话 id。
			 * @param label 输入框里展示的标题（缺省回落到会话 id）。
			 * @returns 可直接写进草稿的 mention 文本。
			 */
			function formatSessionReferenceMention(sessionId, label) {
				const id = String(sessionId ?? "");
				const escaped = String(label ?? id)
					.replaceAll("\\", "\\\\")
					.replaceAll("[", "\\[")
					.replaceAll("]", "\\]");
				try {
					const json = JSON.stringify(id);
					let payload;
					if (typeof globalThis.Buffer?.from === "function") {
						payload = globalThis.Buffer.from(json, "utf8").toString("base64url");
					} else {
						// 浏览器环境没有 Buffer：先按 UTF-8 取字节再做 base64url。
						const bytes = new TextEncoder().encode(json);
						let binary = "";
						for (const byte of bytes) binary += String.fromCharCode(byte);
						payload = btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
					}
					return `@[${escaped}](dsh-session:${payload})`;
				} catch {
					return `@${escaped}`;
				}
			}

			/**
			 * v0.23.3：把子代理会话引用插入当前输入框（官方原子 reference token，不是纯文本）。
			 * 走宿主会话输入框的 `insertReference`：它与 @ 菜单插入的 mention 完全同构，
			 * chip 显示为会话标题，发送时由宿主转换为会话引用而不是普通文本。
			 * @param sessionId 当前面板所在会话 id（插入目标）。
			 * @param entry 子代理行数据（含 id）。
			 * @param title 子代理标题（用于 chip 展示）。
			 */
			async function mentionSubagentInComposer(sessionId, entry, title) {
				if (typeof sessionId !== "string" || sessionId === "") return { ok: false, reason: "no-target" };
				const target = await resolveComposerTarget(sessionId);
				if (target === null) return { ok: false, reason: "no-target" };
				const { input, snapshot } = target;
				if (composerBusyPhase(snapshot.phase)) return { ok: false, reason: "busy" };
				if (typeof input.insertReference !== "function") return { ok: false, reason: "unsupported" };
				const draft = String(snapshot.draft ?? "");
				const mention = formatSessionReferenceMention(entry.id, title);
				try {
					const accepted = await input.insertReference(
						{ source: "reference", ref: mention, label: title, appearance: "session", clipboardText: mention },
						{ start: draft.length, end: draft.length, draftRev: snapshot.draftRev },
					);
					return accepted === false ? { ok: false, reason: "failed" } : { ok: true };
				} catch {
					return { ok: false, reason: "failed" };
				}
			}

			/** 通过官方右侧栏打开子会话，携带直接父会话与模式；缺少侧栏时显式报错。 */
			async function navigateSubagent(entry) {
				const sidebar = ctx.get("sidebarRight");
				if (typeof sidebar?.openResource !== "function") throw new Error(t("subagentOpenFailed"));
				const query = new URLSearchParams({ parent: entry.parentId, mode: entry.mode });
				const address = `dsh-resource://subagentchat/session/${encodeURIComponent(entry.id)}?${query}`;
				// v0.21.2：不再要求新分栏（preferNewPane:true 会在右侧栏里再分一列）。
				// 默认落到当前 docked 分栏并以标签页打开；同一子代理已打开时由
				// openResource 的默认 revealIfOpened 切到已有标签，不重复开。
				return await sidebar.openResource(address, { kind: "subagentchat" });
			}

			// v0.20.0：便笺升级为「多条便笺」。localStorage 按工作区一条作用域记录（标题/文字/高度），
			// IndexedDB 按同一作用域一条记录（图片按便笺 id 分桶）。旧单便笺（v3）首次读取时迁移为「便笺1」。
			const NOTE_STORAGE_VERSION = 4;
			const NOTE_DEFAULT_HEIGHT = 180;
			const NOTE_CHANGE_EVENT = "dsh-awesome-hud:note-change";
			// 便笺图片持久化：IndexedDB 存原图（localStorage 只存标题/文字/高度），按工作区一条记录。
			const NOTE_IMAGE_DB = "dsh-awesome-hud";
			const NOTE_IMAGE_STORE = "noteImages";
			/** IndexedDB 不可用时的进程内降级（仅本次页面有效）。 */
			const noteImageMemory = new Map();
			let noteImageDbPromise = null;

			// —— v0.23.3：便笺 `/` 技能与 `@` 文件/会话菜单的纯函数与光标测量 ——
			// 说明：便笺是普通 textarea，官方 input-trigger 管线只服务会话输入框的 TokenSpan，
			// 因此这里自行解析 token、自绘菜单；数据仍取官方 remote 命名空间，不接触命令执行。
			/**
			 * 解析光标前待补全的 token：仅在行首或空白之后识别 `/` 与 `@`。
			 * @param value 输入框全文。
			 * @param caret 光标位置（selectionStart）。
			 * @returns null 或 { trigger, start, end, query, quoted }。
			 */
			function noteTriggerAt(value, caret) {
				const text = typeof value === "string" ? value : "";
				const pos = Math.max(0, Math.min(Number.isFinite(caret) ? caret : text.length, text.length));
				const head = text.slice(0, pos);
				// 从最靠后的候选开始逐个校验：`@dir/sub` 里的斜杠是路径分隔符，不能据此判定为 `/` 触发。
				const candidates = [];
				const at = head.lastIndexOf("@");
				if (at >= 0) candidates.push(at);
				const slash = head.lastIndexOf("/");
				if (slash >= 0) candidates.push(slash);
				candidates.sort((a, b) => b - a);
				for (const start of candidates) {
					const trigger = text[start];
					// 触发字符必须在行首或空白之后，避免在正文中间误触（邮箱、路径片段等）。
					const before = start === 0 ? "" : text[start - 1];
					if (before !== "" && !/\s/.test(before)) continue;
					const raw = head.slice(start + 1);
					// 引号内的文件名允许空格（@"my file），其余情况遇到空白即视为 token 已结束。
					const quoted = trigger === "@" && raw.startsWith('"');
					if (!quoted && /\s/.test(raw)) continue;
					// `/` 只接受技能名，不把路径斜杠当作 token 的一部分。
					if (trigger === "/" && raw.includes("/")) continue;
					const query = quoted ? raw.slice(1) : raw;
					// 引号已闭合（或中途又出现引号）时视为普通文本，不再弹菜单。
					if (quoted && query.includes('"')) continue;
					return { trigger, start, end: pos, query, quoted };
				}
				return null;
			}
			/**
			 * 用插入文本替换 token 区间，返回新全文与插入后的光标位置（光标落在插入文本末尾）。
			 */
			function noteInsertToken(value, token, insertText) {
				const text = typeof value === "string" ? value : "";
				const start = Math.max(0, Math.min(token?.start ?? 0, text.length));
				const end = Math.max(start, Math.min(token?.end ?? start, text.length));
				const insert = typeof insertText === "string" ? insertText : "";
				return { text: text.slice(0, start) + insert + text.slice(end), caret: start + insert.length };
			}
			/**
			 * 插入 mention 后的补空格规则（本轮确认）：只要插入位置后面不是空格就补一个空格。
			 * 注意这条规则覆盖「后面紧跟换行」与「插入点就在行尾」两种情形，行尾会留下一个看不见的空格。
			 * @param text 已替换成 mention 的全文（noteInsertToken 的结果）。
			 * @param caret 插入文本末尾的位置。
			 * @returns {{ text: string, caret: number }} 补好空格后的全文与光标位置。
			 */
			function noteSpaceAfterInsert(text, caret) {
				const source = typeof text === "string" ? text : "";
				const pos = Math.max(0, Math.min(Number.isFinite(caret) ? caret : source.length, source.length));
				if (source.charAt(pos) === " ") return { text: source, caret: pos };
				return { text: source.slice(0, pos) + " " + source.slice(pos), caret: pos + 1 };
			}
			/**
			 * 文件 mention 文本，语法对齐官方 file-reference/grammar：
			 * 文件 `@path`（含空白时 `@"path"`）；目录 `@"path/`（保留开引号便于下钻）。
			 * @returns 无法安全表示的路径返回 undefined。
			 */
			function noteFileMention(path, kind, forceQuote) {
				if (typeof path !== "string" || path === "") return undefined;
				const base = kind === "directory" ? path.replace(/[\\/]+$/, "") : path;
				if (base === "") return undefined;
				const suffix = kind === "directory" ? `${base}/` : base;
				if (/[\u0000-\u001f\u007f-\u009f"]/u.test(suffix)) return undefined;
				const quoted = forceQuote === true || /\s/u.test(suffix);
				if (!quoted) return `@${suffix}`;
				if (kind === "directory") return `@"${suffix}`;
				return `@"${suffix}"`;
			}
			/** UTF-8 安全的 base64url（与宿主 Buffer.toString("base64url") 同结果）。 */
			function noteBase64Url(text) {
				const bytes = new TextEncoder().encode(typeof text === "string" ? text : "");
				let binary = "";
				for (const byte of bytes) binary += String.fromCharCode(byte);
				const encoded = typeof globalThis.btoa === "function" ? globalThis.btoa(binary) : "";
				return encoded.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
			}
			/** 会话 mention：`@[label](dsh-session:<base64url(JSON.stringify(sessionId))>)`，label 转义 `\\` 与 `]`。 */
			/**
			 * 便笺里的会话引用是纯文本：`@标题`，标题含空格时加引号。
			 * 便笺不携带官方 mention 链接，这样输入框高亮层与真实文本逐字一致，不会出现光标错位。
			 */
			function noteSessionMention(label, sessionId) {
				if (typeof sessionId !== "string" || sessionId === "") return "";
				const shown = (typeof label === "string" && label.trim() !== "" ? label : sessionId).replace(/\s+/g, " ").trim();
				if (shown === "" || /[\u0000-\u001f\u007f-\u009f"]/u.test(shown)) return "";
				return /\s/u.test(shown) ? `@"${shown}"` : `@${shown}`;
			}
			/** 技能过滤：名称子串匹配、前缀命中优先；空查询展示完整目录。 */
			/**
			 * 技能候选行：把技能列表按已输入的残缺指令过滤成菜单项。
			 * 抽成独立函数，键入时可用缓存列表即时过滤，避免等宿主往返期间菜单仍显示旧列表。
			 */
			function noteSkillItemsFrom(skills, query) {
				return noteFilterSkills(skills ?? [], query).map((skill) => ({
					group: "skills",
					key: `skill:${skill.name}`,
					name: skill.name,
					description: skill.modelInvocable === false ? `${t("noteMenuUserOnly")} · ${skill.description}` : skill.description,
					mention: `/${skill.name}`,
				}));
			}
			function noteFilterSkills(items, query) {
				const needle = typeof query === "string" ? query.toLowerCase() : "";
				const list = (Array.isArray(items) ? items : []).filter((item) => typeof item?.name === "string" && item.name !== "");
				if (needle === "") return list;
				const prefix = [];
				const other = [];
				for (const item of list) {
					const name = item.name.toLowerCase();
					if (name.startsWith(needle)) prefix.push(item);
					else if (name.includes(needle)) other.push(item);
				}
				return [...prefix, ...other];
			}
			/**
			 * 测量 textarea 光标在视口中的位置（镜像 div 复制字体/内边距/换行规则）。
			 * 测量失败时退回输入框左下角，菜单仍可用。
			 */
			function noteCaretPoint(textarea) {
				if (textarea === null || textarea === undefined || typeof textarea.getBoundingClientRect !== "function") return null;
				const rect = textarea.getBoundingClientRect();
				const style = typeof globalThis.getComputedStyle === "function" ? globalThis.getComputedStyle(textarea) : null;
				const lineHeight = Number.parseFloat(style?.lineHeight ?? "") || 18;
				const fallback = { left: rect.left, top: rect.bottom - lineHeight, bottom: rect.bottom, height: lineHeight };
				if (typeof document === "undefined" || document.body === null || document.body === undefined) return fallback;
				const value = String(textarea.value ?? "");
				const caret = typeof textarea.selectionStart === "number" ? textarea.selectionStart : value.length;
				const mirror = document.createElement("div");
				if (style !== null && style !== undefined) {
					for (const prop of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing", "lineHeight", "textTransform", "wordSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "boxSizing"]) {
						mirror.style[prop] = style[prop];
					}
				}
				mirror.style.position = "absolute";
				mirror.style.visibility = "hidden";
				mirror.style.top = "0";
				mirror.style.left = "0";
				mirror.style.width = `${textarea.clientWidth}px`;
				mirror.style.height = "auto";
				mirror.style.whiteSpace = "pre-wrap";
				mirror.style.overflowWrap = "break-word";
				mirror.style.overflow = "hidden";
				mirror.textContent = value.slice(0, caret);
				const marker = document.createElement("span");
				marker.textContent = "\u200b";
				mirror.appendChild(marker);
				let measured = fallback;
				try {
					document.body.appendChild(mirror);
					const mirrorRect = mirror.getBoundingClientRect();
					const markerRect = marker.getBoundingClientRect();
					const left = rect.left + (markerRect.left - mirrorRect.left);
					const top = rect.top + (markerRect.top - mirrorRect.top) - (textarea.scrollTop || 0);
					measured = { left, top, bottom: top + lineHeight, height: lineHeight };
				} catch {
					measured = fallback;
				} finally {
					mirror.parentNode?.removeChild?.(mirror);
				}
				return measured;
			}
			/** 将镜像层中的引用或查找结果滚到正文可见区。 */
			function revealNoteTextRange(area, selector) {
				if (!NOTE_NATIVE_SCROLL) positionNoteMirror(area);
				const ref = area.parentNode?.querySelector?.(selector);
				const mirrorText = NOTE_NATIVE_SCROLL ? area.previousElementSibling?.firstElementChild : null;
				const refBounds = ref?.getBoundingClientRect?.();
				const viewportTop = area.getBoundingClientRect().top + (area.clientTop || 0);
				let bounds = refBounds ?? noteCaretPoint(area);
				if (mirrorText && refBounds) {
					// 点击引用后浏览器可能还没采样新的滚动动画。用镜像内的相对坐标换算，避免用到上一帧的位移。
					const textTop = mirrorText.getBoundingClientRect().top;
					const top = viewportTop + mirrorText.offsetTop + refBounds.top - textTop - area.scrollTop;
					bounds = { top, bottom: top + refBounds.height };
				}
				if (bounds === null) return;
				const viewportBottom = viewportTop + area.clientHeight;
				if (bounds.top < viewportTop) area.scrollTop += bounds.top - viewportTop;
				else if (bounds.bottom > viewportBottom) area.scrollTop += bounds.bottom - viewportBottom;
				if (!NOTE_NATIVE_SCROLL) positionNoteMirror(area);
			}
			/** 菜单定位：默认贴在光标下方，下方放不下且上方有空间时翻到上方，并夹在视口内。 */
			function noteMenuPlacement(point, width = 440, height = 400) {
				const gap = 6;
				const vw = typeof globalThis.innerWidth === "number" ? globalThis.innerWidth : 1024;
				const vh = typeof globalThis.innerHeight === "number" ? globalThis.innerHeight : 768;
				const left = Math.min(Math.max(8, point.left), Math.max(8, vw - width - 8));
				const below = vh - point.bottom - gap - 8;
				const above = point.top - gap - 8;
				// 优先在光标下方展开；下方不够且上方更宽裕时上翻；两侧都不够就占满可视高度并允许内部滚动。
				let top = point.bottom + gap;
				let maxHeight = Math.min(height, Math.max(160, below));
				if (below < Math.min(height, 240) && above > below) {
					maxHeight = Math.min(height, Math.max(160, above));
					top = Math.max(8, point.top - gap - maxHeight);
				}
				top = Math.min(Math.max(8, top), Math.max(8, vh - maxHeight - 8));
				return { left, top, maxHeight };
			}

			// —— v0.23.3：便笺菜单的候选数据源（全部走官方 remote 命名空间，失败一律降级空列表） ——
			/** 技能候选缓存：同一会话 60 秒内复用，避免每次输入都请求宿主。 */
			const noteSkillCache = { sessionId: null, at: 0, items: null };
			/** 读取 remote 命名空间：优先聚合 `remote.xxx`，兼容只提供具名服务的旧宿主。 */
			function remoteApi(name) {
				// 聚合对象与具名服务两种暴露方式都尝试；任一读取抛错不影响另一种。
				try {
					const aggregate = ctx.get("remote");
					if (aggregate !== undefined && aggregate !== null && aggregate[name] !== undefined && aggregate[name] !== null) return aggregate[name];
				} catch { /* 聚合对象不存在时继续尝试具名服务 */ }
				try {
					return ctx.get(`remote.${name}`);
				} catch {
					return undefined;
				}
			}
			/** 列出当前会话可调用的技能（按会话缓存 60 秒；失败返回 null 由调用方降级空列表）。 */
			async function loadNoteSkills(sessionId) {
				if (typeof sessionId !== "string" || sessionId === "") return null;
				const now = Date.now();
				if (noteSkillCache.sessionId === sessionId && now - noteSkillCache.at < NOTE_SKILL_CACHE_MS) return noteSkillCache.items;
				const skills = remoteApi("skills");
				if (typeof skills?.list !== "function") return null;
				try {
					const result = await skills.list({ sessionId });
					if (result === null || result === undefined || result.ok !== true) return null;
					const entries = Array.isArray(result.value) ? result.value : Array.isArray(result.value?.skills) ? result.value.skills : [];
					const items = entries
						.map((entry) => ({
							name: typeof entry?.name === "string" ? entry.name : "",
							description: typeof entry?.description === "string" ? entry.description : "",
							modelInvocable: entry?.modelInvocable !== false,
						}))
						.filter((entry) => entry.name !== "");
					noteSkillCache.sessionId = sessionId;
					noteSkillCache.at = now;
					noteSkillCache.items = items;
					return items;
				} catch {
					return null;
				}
			}
			/**
			 * 查询 `@` 菜单候选：文件/文件夹 + 会话（引号内只查文件，与官方一致）。
			 * 返回扁平候选，item.group 用于分组标题：files / sessions。
			 */
			/** 文件行右侧说明：文件显示父目录，目录不显示（与官方「位置」信息一致）。 */
			function noteFolderOf(path) {
				const trimmed = String(path).replace(/[\\/]+$/, "");
				const slash = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
				if (slash <= 0) return "";
				return trimmed.slice(0, slash);
			}
			/** 会话相对时间：与官方「对话」分组的 1天 / 2天 展示一致。 */
			function noteRelativeAge(stamp) {
				const value = Number(stamp);
				if (!Number.isFinite(value) || value <= 0) return "";
				const diff = Math.max(0, Date.now() - value);
				const minute = 60 * 1000;
				const hour = 60 * minute;
				const day = 24 * hour;
				const month = 30 * day;
				if (diff < minute) return t("noteAgeNow");
				if (diff < hour) return interpolate(t("noteAgeMinutes"), { n: String(Math.max(1, Math.floor(diff / minute))) });
				if (diff < day) return interpolate(t("noteAgeHours"), { n: String(Math.floor(diff / hour)) });
				if (diff < month) return interpolate(t("noteAgeDays"), { n: String(Math.floor(diff / day)) });
				return interpolate(t("noteAgeMonths"), { n: String(Math.floor(diff / month)) });
			}
			/** 菜单行图标：直接复刻 DSH 官方 ReferenceIconRegular（16 视图、14px、stroke 1）的路径。 */
			const NOTE_MENU_ICON_SHAPES = {
				file: [
					{ d: "M4.9375 5.90295H11.0625", stroke: "currentColor" },
					{ d: "M4.9375 9.02991H8.27841", stroke: "currentColor" },
					{ d: "M12.5 1.32617C13.3039 1.32617 14 1.95171 14 2.77637V13.2246C13.9996 14.0489 13.3036 14.6738 12.5 14.6738H3.5C2.69637 14.6738 2.00042 14.0489 2 13.2246V2.77637C2 1.95171 2.69613 1.32617 3.5 1.32617H12.5ZM3.5 2.32617C3.1993 2.32617 3 2.55186 3 2.77637V13.2246C3.00044 13.4489 3.19963 13.6738 3.5 13.6738H12.5C12.8004 13.6738 12.9996 13.4489 13 13.2246V2.77637C13 2.55186 12.8007 2.32617 12.5 2.32617H3.5Z", fill: "currentColor" },
				],
				folder: [
					{ d: "M1.50439 3.11059C1.50439 2.55831 1.95211 2.1106 2.50439 2.1106H5.43389C5.67773 2.1106 5.91318 2.19969 6.09593 2.36113L7.71649 3.79265C7.89924 3.95409 8.1347 4.04319 8.3785 4.04319H13.4958C14.0481 4.04319 14.4958 4.4909 14.4958 5.04319V12.8894C14.4958 13.4417 14.0481 13.8894 13.4958 13.8894H2.50439C1.95211 13.8894 1.50439 13.4417 1.50439 12.8894V4.04319V3.11059Z", stroke: "currentColor" },
					{ d: "M3.63501 7.66614H12.3647", stroke: "currentColor" },
				],
				session: [
					{ d: "M5 6.75H11", stroke: "currentColor" },
					{ d: "M5 9H8", stroke: "currentColor" },
					{ d: "M2.37067 11.2497C1.5872 9.89252 1.32042 8.29798 1.61945 6.7597C1.91847 5.22141 2.76317 3.84293 3.99801 2.87809C5.23285 1.91325 6.7747 1.427 8.33964 1.50888C9.90458 1.59076 11.3873 2.23526 12.5147 3.32369C13.6422 4.41232 14.3384 5.8717 14.4751 7.43304C14.6118 8.99438 14.1797 10.5525 13.2585 11.8205C12.3372 13.0885 10.9889 13.9809 9.4617 14.3334C8.18666 14.6277 6.8587 14.529 5.64964 14.0601C5.17095 13.8745 4.76937 13.4929 4.26509 13.3963C3.67389 13.2832 2.95232 13.5595 2.0377 14.3334", stroke: "currentColor" },
				],
			};
			function noteMenuIcon(kind) {
				const shapes = NOTE_MENU_ICON_SHAPES[kind];
				if (shapes === undefined) return null;
				return react.createElement("svg", {
					className: "hud-note-menu-svg",
					viewBox: "0 0 16 16",
					width: 14,
					height: 14,
					fill: "none",
					strokeWidth: 1,
					"aria-hidden": "true",
				}, shapes.map((shape, index) => react.createElement("path", { key: index, d: shape.d, fill: shape.fill ?? "none", stroke: shape.stroke ?? "none" })));
			}
			// 支持滚动时间轴时，textarea 和镜像由浏览器同帧驱动，触控板惯性滚动无需等待 JS。
			const NOTE_NATIVE_SCROLL = globalThis.CSS?.supports?.("(animation-timeline: --hud-note-scroll) and (timeline-scope: --hud-note-scroll) and (height: 1cqh)") === true;
			/** 旧浏览器仍共用 CSS 排版，滚动时只同步偏移。 */
			function positionNoteMirror(area) {
				const mirror = area.previousElementSibling;
				if (!mirror) return;
				const top = area.scrollTop;
				const left = area.scrollLeft;
				if (mirror.scrollTop !== top) mirror.scrollTop = top;
				if (mirror.scrollLeft !== left) mirror.scrollLeft = left;
			}
			/** 便笺 token 切分：行首/空白后的 /技能 与 @文件、@"含空格文件"，用于高亮层着色。 */
			function noteTokenSegments(text) {
				const source = typeof text === "string" ? text : "";
				const segments = [];
				// 正则放在函数内：测试从源码抽取该函数时能自带模式，避免额外依赖。
				const pattern = /(^|\s)(@(?:\[[^\]]*\]\([^)]*\)|"[^"\n]*"?|[^\s]+)|\/[A-Za-z0-9][\w.-]*)/g;
				let last = 0;
				let match = pattern.exec(source);
				while (match !== null) {
					const token = match[2];
					const start = match.index + match[1].length;
					if (start > last) segments.push({ text: source.slice(last, start) });
					segments.push({ text: token, token: true, start });
					last = start + token.length;
					pattern.lastIndex = last;
					match = pattern.exec(source);
				}
				if (last < source.length) segments.push({ text: source.slice(last) });
				return segments;
			}
			async function loadNoteReferenceItems(sessionId, token, signal) {
				if (typeof sessionId !== "string" || sessionId === "") return [];
				const query = typeof token?.query === "string" ? token.query : "";
				const filesApi = remoteApi("fileReferences");
				const sessionsApi = remoteApi("sessionReferenceResolver");
				const fileLookup = typeof filesApi?.list === "function"
					? noteWithTimeout(filesApi.list(sessionId, query, signal).then((result) => (result?.ok === true && Array.isArray(result.value) ? result.value : [])).catch(() => []), 2500)
					: Promise.resolve([]);
				const sessionLookup = token?.quoted === true || typeof sessionsApi?.candidates !== "function"
					? Promise.resolve([])
					: noteWithTimeout(sessionsApi.candidates(sessionId, query, signal).then((result) => (result?.ok === true && Array.isArray(result.value) ? result.value : [])).catch(() => []), 2500);
				const [fileItems, sessionItems] = await Promise.all([fileLookup, sessionLookup]);
				const groups = { files: [], subagents: [], sessions: [] };
				const seenSessions = new Set();
				for (const candidate of fileItems) {
					const path = typeof candidate?.path === "string" ? candidate.path : "";
					if (path === "") continue;
					const kind = candidate?.kind === "directory" ? "directory" : "file";
					const draft = noteFileMention(path, kind, token.quoted === true);
					if (draft === undefined) continue;
					const mention = kind === "directory" && draft.startsWith('@"') ? `${draft}"` : draft;
					const trimmed = path.replace(/[\\/]+$/, "");
					const basename = trimmed.split(/[\\/]/).pop() || trimmed;
					groups.files.push({ group: "files", key: `file:${path}`, fileKind: kind, path, mention, drillMention: kind === "directory" ? draft : undefined, name: kind === "directory" ? `${basename}/` : basename, description: noteFolderOf(path), icon: kind === "directory" ? "folder" : "file" });
				}
				const appendSession = (target, label, updatedAt, group) => {
					if (target === "" || target === sessionId || seenSessions.has(target)) return;
					const mention = noteSessionMention(label, target);
					if (mention === "") return;
					seenSessions.add(target);
					groups[group].push({ group, key: `session:${target}`, sessionId: target, mention, name: label, description: noteRelativeAge(updatedAt), icon: "session" });
				};
				if (token.quoted === true) return groups.files.slice(0, NOTE_TRIGGER_MAX_ITEMS);
				const snapshot = noteSessionSnapshot();
				const groupOf = (summary) => (summary?.origin === "subagent" && summary?.parentId === sessionId ? "subagents" : "sessions");
				for (const candidate of sessionItems) {
					const target = typeof candidate?.sessionId === "string" ? candidate.sessionId : "";
					const summary = snapshot[target];
					const label = typeof candidate?.displayTitle === "string" && candidate.displayTitle !== "" ? candidate.displayTitle
						: typeof candidate?.label === "string" && candidate.label !== "" ? candidate.label
							: typeof summary?.title === "string" && summary.title !== "" ? summary.title : target;
					appendSession(target, label, Number(summary?.updatedAt) || Number(candidate?.createdAt) || 0, groupOf(summary));
				}
				// 宿主候选列表可能只包含部分会话（官方输入框还会按需补全），这里用会话快照兜底，保证与侧栏一致。
				const extraSessions = [];
				for (const target of Object.keys(snapshot)) {
					const summary = snapshot[target];
					if (target === sessionId || seenSessions.has(target)) continue;
					const label = typeof summary?.title === "string" ? summary.title.trim() : "";
					if (label === "") continue;
					const lowered = label.toLowerCase();
					const normalizedQuery = query.replace(/^@"?/, "").toLowerCase();
					if (normalizedQuery !== "" && !lowered.includes(normalizedQuery)) continue;
					extraSessions.push({ target, label, summary, group: groupOf(summary), updatedAt: Number(summary?.updatedAt) || 0 });
				}
				extraSessions.sort((left, right) => right.updatedAt - left.updatedAt);
				const extraLimit = NOTE_TRIGGER_MAX_ITEMS;
				for (const item of extraSessions.slice(0, extraLimit)) {
					appendSession(item.target, item.label, item.updatedAt, item.group);
				}
				return [...groups.files, ...groups.subagents, ...groups.sessions].slice(0, NOTE_TRIGGER_MAX_ITEMS);
			}
			/** 候选请求兜底：宿主接口超时或拒绝时返回空列表，避免菜单一直停在「加载中」。 */
			function noteWithTimeout(promise, ms) {
				return new Promise((resolve) => {
					let settled = false;
					const finish = (value) => { if (settled) return; settled = true; globalThis.clearTimeout?.(timer); resolve(value); };
					const timer = globalThis.setTimeout?.(() => finish([]), ms) ?? null;
					Promise.resolve(promise).then((value) => finish(value), () => finish([]));
				});
			}
			/** 会话快照：与 HUD 其他模块同源；读不到时返回空对象，不影响文件补全。 */
			function noteSessionSnapshot() {
				try {
					const sessions = ctx.get("sessions");
					const snapshot = sessions?.list?.getSnapshot?.();
					const byId = snapshot?.byId;
					return byId !== null && typeof byId === "object" ? byId : {};
				} catch {
					return {};
				}
			}
			/** 菜单分组标题的 i18n 键。 */
			function noteMenuGroupTitle(group) {
				if (group === "skills") return t("noteMenuSkills");
				if (group === "sessions") return t("noteMenuSessions");
				if (group === "subagents") return t("noteMenuSubagents");
				return t("noteMenuFiles");
			}
			function noteNativeMenuComponent() {
				const slots = ctx.get?.("slots") ?? ctx.slots;
				const entries = slots?.entriesOfSlot?.("conversation.input.overlay") ?? slots?.entries?.("conversation.input.overlay");
				const entry = entries?.find((item) => item.options?.id === "slash-menu");
				return typeof entry?.component === "function" && entry.locale ? entry : null;
			}
			function noteNativeMenuData(props) {
				const groups = new Map();
				const activeItem = props.items[props.active];
				let highlight = null;
				for (const item of props.items) {
					if (!groups.has(item.group)) groups.set(item.group, []);
					const rows = groups.get(item.group);
					if (item === activeItem) highlight = { source: item.group, index: rows.length };
					rows.push(item);
				}
				const headers = new Map();
				const { token } = props;
				if (props.drilled && token?.query.includes("/")) {
					const activePath = token.query.slice(0, token.query.lastIndexOf("/") + 1);
					const parts = activePath.split("/").filter(Boolean);
					if (!groups.has("files")) groups.set("files", []);
					headers.set("files", [
						{ label: t("noteMenuFiles"), value: token.quoted ? '@"' : "@" },
						...parts.map((part, index) => ({
							label: part,
							value: `${token.quoted ? '@"' : "@"}${parts.slice(0, index + 1).join("/")}/`,
							current: index === parts.length - 1,
						})),
					]);
				}
				if (groups.size === 0) groups.set(props.kind === "/" ? "skills" : "files", []);
				const menuGroups = Array.from(groups, ([source, rows]) => ({
					source,
					status: props.loading ? "pending" : "ready",
					items: rows.map(({ name, description, icon, fileKind }) => ({ name, description, icon, drill: fileKind === "directory" })),
				}));
				return { groups, headers, menuGroups, highlight };
			}
			/** 只接官方视图，便笺的候选和插入回调独立于聊天输入框控制器。 */
			function OfficialNoteTriggerMenu({ entry, ...props }) {
				if (!props.loading && props.items.length === 0) return null;
				const { groups, headers, menuGroups, highlight } = noteNativeMenuData(props);
				const locale = ctx.locale ?? ctx.get?.("locale");
				const officialText = locale.bind(entry.locale);
				// 官方组件从只读快照渲染，随便笺的 React 状态提交更新。
				const snapshot = (value) => ({ getSnapshot: () => value, subscribe: () => () => {} });
				return react_dom.createPortal(react.createElement("div", {
					className: "hud-note-native-menu",
					"data-hud-hold": "",
					style: { left: props.style.left, top: props.style.top, "--hud-note-menu-height": `${props.style.maxHeight}px` },
				}, react.createElement(entry.component, {
					menu: snapshot({ open: true, groups: menuGroups, highlight }),
					headers: snapshot(headers),
					t: (key) => groups.has(key) ? noteMenuGroupTitle(key) : officialText(key),
					onPick: (source, index, action) => props.onPick(groups.get(source)?.[index], action === "drill" ? "drill" : "settle"),
					onHover: (source, index) => props.onHover(props.items.indexOf(groups.get(source)?.[index])),
					onCrumb: (source, index) => {
						const crumb = headers.get(source)?.[index];
						if (crumb) props.onPick({ fileKind: "directory", mention: crumb.value }, "drill");
					},
					onDismiss: props.onClose,
				})), document.body);
			}
			/**
			 * 便笺 `/` `@` 补全菜单：portal 到 body 的浮层，避免被面板或弹窗的滚动容器裁剪。
			 * 键盘事件由便笺 textarea 自己处理，这里只负责渲染与鼠标选中。
			 */
			function NoteTriggerMenu(props) {
				const entry = noteNativeMenuComponent();
				return react.createElement(entry ? OfficialNoteTriggerMenu : NoteTriggerMenuFallback, entry ? { ...props, entry } : props);
			}
			function NoteTriggerMenuFallback(props) {
				const menuRef = react.useRef(null);
				react.useEffect(() => {
					const onPointerDown = (event) => { if (!menuRef.current?.contains?.(event.target)) props.onClose(); };
					document.addEventListener("pointerdown", onPointerDown, true);
					return () => document.removeEventListener("pointerdown", onPointerDown, true);
				}, [props]);
				const rows = [];
				let lastGroup = null;
				props.items.forEach((item, index) => {
					if (item.group !== lastGroup) {
						lastGroup = item.group;
						rows.push(react.createElement("div", { key: `group:${item.group}`, className: "hud-note-menu-group" }, noteMenuGroupTitle(item.group)));
					}
					const drill = item.fileKind === "directory"
						? react.createElement("span", { className: "hud-note-menu-drill" },
							react.createElement("span", { className: "hud-note-menu-drill-text" }, t("noteMenuEnter")),
							react.createElement("kbd", { className: "hud-note-menu-kbd" }, "Tab"),
							react.createElement("span", { className: "hud-note-menu-chevron" }, "›"))
						: null;
					rows.push(react.createElement("button", {
						key: item.key,
						type: "button",
						role: "option",
						"aria-selected": index === props.active,
						"data-active": index === props.active,
						className: "hud-note-menu-item",
						onMouseDown: (event) => event.preventDefault(),
						onMouseEnter: () => props.onHover(index),
						onClick: () => props.onPick(item, "settle"),
					},
						// 官方菜单：@ 行 14px 官方图标 + 名称（完整展示不截断）+ 右对齐说明；/ 技能行不显示图标。
						item.icon === undefined ? null : react.createElement("span", { className: "hud-note-menu-icon" }, noteMenuIcon(item.icon)),
						react.createElement("span", { className: "hud-note-menu-name" }, props.kind === "/" ? `/${item.name}` : item.name),
						item.description === "" ? null : react.createElement("span", { className: "hud-note-menu-desc" }, item.description),
						drill));
				});
				const menu = react.createElement("div", {
					ref: menuRef,
					className: "hud-note-menu",
					"data-hud-hold": "",
					role: "listbox",
					"aria-label": props.kind === "/" ? t("noteMenuSkills") : t("noteMenuFiles"),
					style: props.style,
					onMouseDown: (event) => event.preventDefault(),
				},
					props.loading
						? react.createElement("div", { className: "hud-note-menu-empty" }, t("noteMenuLoading"))
						: props.items.length === 0
							? react.createElement("div", { className: "hud-note-menu-empty" }, t("noteMenuEmpty"))
							: rows,
					props.loading || props.items.length === 0 ? null : react.createElement("div", { className: "hud-note-menu-hint" }, t("noteMenuHint")));
				return react_dom.createPortal(menu, document.body);
			}

/* @include notes */
/* @include todos */
			// —— 轻量 Markdown 渲染（计划正文支持标题、强调、代码、列表、链接、引用和分隔线）——
			const INLINE_PATTERN = /(`[^`\n]+`)|\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)/g;
			function renderInline(text, keyBase) {
				const out = [];
				let last = 0;
				let index = 0;
				let match;
				INLINE_PATTERN.lastIndex = 0;
				while ((match = INLINE_PATTERN.exec(text)) !== null) {
					if (match.index > last) {
						out.push(react.createElement(react.Fragment, { key: `${keyBase}-t${index++}` }, text.slice(last, match.index)));
					}
					const token = match[0];
					if (token.startsWith("`")) {
						out.push(react.createElement("code", { key: `${keyBase}-c${index++}` }, token.slice(1, -1)));
					} else if (token.startsWith("[")) {
						out.push(react.createElement("a", { key: `${keyBase}-a${index++}`, href: match[3], target: "_blank", rel: "noopener noreferrer", onClick: (event) => event.stopPropagation() }, match[2]));
					} else if (token.startsWith("**")) {
						out.push(react.createElement("strong", { key: `${keyBase}-b${index++}` }, token.slice(2, -2)));
					} else {
						out.push(react.createElement("em", { key: `${keyBase}-i${index++}` }, token.slice(1, -1)));
					}
					last = match.index + token.length;
				}
				if (last < text.length) out.push(react.createElement(react.Fragment, { key: `${keyBase}-t${index++}` }, text.slice(last)));
				return out.length > 0 ? out : null;
			}
			/** GFM 表格行分割：跳过 `\|` 转义与反引号代码 span 内的 `|`。 */
			function splitTableRow(line) {
				const text = line.trim();
				const inner = /^\|(.*)\|$/.exec(text);
				const body = inner !== null ? inner[1] : text.replace(/^\|/, "");
				const cells = [];
				let current = "";
				let inCode = false;
				for (let i = 0; i < body.length; i++) {
					const ch = body[i];
					if (ch === "\\" && i + 1 < body.length) { current += body[i + 1]; i++; continue; }
					if (ch === "`") { inCode = !inCode; current += ch; continue; }
					if (ch === "|" && !inCode) { cells.push(current.trim()); current = ""; continue; }
					current += ch;
				}
				cells.push(current.trim());
				return cells;
			}
			/** 表格分隔行对齐：每列返回 "center" | "right" | "left" | null（null = 默认左对齐）。 */
			function parseAlignRow(sepRow) {
				return splitTableRow(sepRow).map((cell) => {
					const c = cell.trim();
					if (c.startsWith(":") && c.endsWith(":")) return "center";
					if (c.endsWith(":")) return "right";
					if (c.startsWith(":")) return "left";
					return null;
				});
			}
			/** 将确认的表格候选（表头 + 分隔行 + 数据行）渲染为滚动容器中的 table。 */
			function renderTableBlock(rows) {
				const header = splitTableRow(rows[0]);
				const aligns = parseAlignRow(rows[1]);
				const cellProps = (align, key) => ({
					key,
					...(align !== null && align !== "left" ? { style: { textAlign: align } } : {}),
				});
				const headRow = react.createElement("tr", { key: "thead-tr" },
					header.map((cell, i) => react.createElement("th", cellProps(aligns[i] ?? null, `th-${i}`), renderInline(cell, `thc-${i}`))));
				const bodyRows = rows.slice(2).map(splitTableRow);
				const body = bodyRows.map((row, r) => react.createElement("tr", { key: `tr-${r}` },
					row.map((cell, i) => react.createElement("td", cellProps(aligns[i] ?? null, `td-${r}-${i}`), renderInline(cell, `tdc-${r}-${i}`)))));
				return react.createElement("div", { className: "hud-plan-table-wrap" },
					react.createElement("table", null,
						react.createElement("thead", null, headRow),
						react.createElement("tbody", null, body)));
			}
			function renderMarkdown(text) {
				const lines = String(text ?? "").replace(/\r\n/g, "\n").split("\n");
				const out = [];
				let keySeq = 0;
				const nextKey = (prefix) => `${prefix}-${keySeq++}`;
				let inCode = false;
				let codeBuf = [];
				let listTag = null;
				let listItems = [];
				let tableBuf = null; // GFM 表格候选行缓冲（首行起连续 | 行）
				const pushList = () => {
					if (listItems.length === 0) return;
					out.push(react.createElement(listTag, { key: nextKey("list") },
						listItems.map((item) => react.createElement("li", { key: nextKey("li") }, renderInline(item, nextKey("in"))))));
					listTag = null;
					listItems = [];
				};
				const isTableCandidate = (trimmed) => /^\s*\|.*\|\s*$/.test(trimmed);
				const flushTable = () => {
					if (tableBuf === null) return;
					const sep = tableBuf[1]?.trim() ?? "";
					if (tableBuf.length >= 2 && /-+/.test(sep) && /^\s*\|?[\s:|-]+\|?\s*$/.test(sep)) {
						// 表头 + 分隔行 + 数据行 → 表格
						pushList();
						out.push(renderTableBlock(tableBuf));
					} else {
						// 仅含 | 的普通文本行 → 按段落原样输出
						for (const tline of tableBuf) {
							pushList();
							out.push(react.createElement("p", { key: nextKey("p") }, renderInline(tline, nextKey("in"))));
						}
					}
					tableBuf = null;
				};
				for (const line of lines) {
					const trimmed = line.trim();
					if (inCode) {
						if (/^```/.test(trimmed)) {
							out.push(react.createElement("pre", { key: nextKey("pre") }, react.createElement("code", null, codeBuf.join("\n"))));
							inCode = false;
						} else {
							codeBuf.push(line);
						}
						continue;
					}
					if (/^```/.test(trimmed)) { inCode = true; codeBuf = []; continue; }
					// 非表格候选行出现时先结束挂起的表格候选（标题/列表/引用/hr/段落等统一在此 flush）
					if (tableBuf !== null && !isTableCandidate(trimmed)) flushTable();
					const heading = /^(#{1,6})\s+\S/.exec(trimmed);
					if (heading !== null) {
						pushList();
						out.push(react.createElement(`h${heading[1].length}`, { key: nextKey("h") },
							renderInline(trimmed.replace(/^#{1,6}\s+/, ""), nextKey("in"))));
						continue;
					}
					const ulItem = /^[-*+]\s+/.exec(trimmed);
					const olItem = /^\d+[.)]\s+/.exec(trimmed);
					if (ulItem !== null || olItem !== null) {
						const tag = ulItem !== null ? "ul" : "ol";
						if (listTag !== tag) pushList();
						listTag = tag;
						listItems.push(ulItem !== null ? trimmed.slice(ulItem[0].length) : trimmed.replace(/^\d+[.)]\s+/, ""));
						continue;
					}
					if (/^>\s?/.test(trimmed)) {
						pushList();
						out.push(react.createElement("blockquote", { key: nextKey("bq") },
							renderInline(trimmed.replace(/^>\s?/, ""), nextKey("in"))));
						continue;
					}
					if (/^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed) || /^_{3,}$/.test(trimmed)) {
						pushList();
						out.push(react.createElement("hr", { key: nextKey("hr") }));
						continue;
					}
					if (isTableCandidate(trimmed)) {
						if (tableBuf === null) tableBuf = [];
						tableBuf.push(line);
						continue;
					}
					if (trimmed === "") { pushList(); continue; }
					pushList();
					out.push(react.createElement("p", { key: nextKey("p") }, renderInline(line, nextKey("in"))));
				}
				if (inCode && codeBuf.length > 0) {
					out.push(react.createElement("pre", { key: nextKey("pre") }, react.createElement("code", null, codeBuf.join("\n"))));
				}
				flushTable();
				pushList();
				return out.length > 0 ? out : null;
			}

			// —— 计划清单模块 ——
			function planStatusMeta(status) {
				if (status === "approved") return { kind: "done", glyph: "done", label: t("plansApproved") };
				if (status === "discarded") return { kind: "warn", glyph: "canceled", label: t("plansDiscarded") };
				return { kind: "pending", glyph: "running", label: t("plansPending") };
			}
			function formatPlanTime(time) {
				if (typeof time !== "number" || !Number.isFinite(time)) return "";
				const date = new Date(time);
				const pad = (n) => String(n).padStart(2, "0");
				return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
			}
			/** v0.25.1：悬停信息卡里的完整本地时间（年-月-日 时:分）；无效或 0 返回空串。 */
			function formatHoverDateTime(time) {
				if (typeof time !== "number" || !Number.isFinite(time) || time <= 0) return "";
				const date = new Date(time);
				const pad = (n) => String(n).padStart(2, "0");
				return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
			}
			/** v0.25.1：把 Git 悬停目标（文件或文件夹）整理成名称、绝对路径、编辑时间与暂存状态。 */
			function gitChangeHoverInfo(tip, root, translate) {
				const t = translate;
				const absoluteOf = (path) => {
					const base = typeof root === "string" ? root.replace(/[\\/]+$/u, "") : "";
					const rel = typeof path === "string" ? path : "";
					return base === "" || rel === "" ? rel : `${base}/${rel}`;
				};
				const staged = tip.group === "staged";
				const statuses = [{ label: t(staged ? "hoverStaged" : "hoverUnstaged"), kind: staged ? "done" : "pending" }];
				if (tip.kind === "folder") {
					return {
						title: tip.target.name,
						path: absoluteOf(tip.target.path),
						statuses,
					};
				}
				const file = tip.target;
				const time = formatHoverDateTime(file.mtime);
				return {
					title: splitRelativePath(file.path).name || file.path,
					path: absoluteOf(file.path),
					timeText: time === "" ? t("hoverEditedAtUnknown") : interpolate(t("hoverEditedAt"), { time }),
					statuses,
				};
			}
			function PlanFloatTitle({ useTabInfo }) {
				const { tab } = useTabInfo();
				const plan = tab.navigation?.params?.plan;
				const title = plan?.title ?? plan?.excerpt ?? t("plansUntitled");
				return react.createElement("span", { title }, title);
			}

			function PlanFloatTab({ useTabInfo }) {
				const { tab } = useTabInfo();
				const target = tab.navigation?.params;
				if (typeof target?.plan?.plan !== "string") return null;
				return react.createElement(PlanFloatContent, {
					key: JSON.stringify([target.sessionId, target.plan.id]),
					sessionId: target.sessionId,
					initialPlan: target.plan,
					visible: tab.visible,
					signal: tab.signal,
				});
			}

			function PlanFloatContent({ sessionId, initialPlan, visible, signal }) {
				const [plan, setPlan] = react.useState(initialPlan);
				react.useEffect(() => {
					setPlan(initialPlan);
					if (!visible) return undefined;
					let active = true;
					const refresh = singleFlight(async () => {
						try {
							const body = await call("plans", { sessionId });
							const latest = body.plans?.find((item) => item.id === initialPlan.id);
							if (active && !signal?.aborted && latest) {
								setPlan((previous) => previous.status === latest.status && previous.plan === latest.plan && previous.time === latest.time ? previous : latest);
							}
						} catch { /* 切页或暂时离线时保留打开时的计划。 */ }
					});
					void refresh();
					const timer = window.setInterval(refresh, 5000);
					return () => { active = false; window.clearInterval(timer); };
				}, [sessionId, initialPlan, visible, signal]);
				const meta = planStatusMeta(plan.status);
				return react.createElement("div", { className: "hud-plan-float" },
					react.createElement("div", { className: "hud-plan-meta" },
						react.createElement("span", { className: "hud-chip", "data-kind": meta.kind }, meta.label),
						plan.time == null ? null : react.createElement("span", null, interpolate(t("plansCreatedAt"), { time: formatPlanTime(plan.time) }))),
					react.createElement("div", { className: "hud-plan-body" }, renderMarkdown(plan.plan)));
			}

			function PlansModule(props) {
				const sessionId = typeof props.sessionId === "string" ? props.sessionId : "";
				// v0.25.1：计划清单行悬停 0.2s 后在 HUD 面板外侧展示名称、创建时间与状态。
				const [hoverTip, setHoverTip] = react.useState(null);
				const hoverTimerRef = react.useRef(null);
				const hoverCloseTimerRef = react.useRef(null);
				// v0.19.2：计划超过 3 条时默认只展示 3 条，与「产物」模块同一套折叠交互。
				const [expanded, setExpanded] = react.useState(false);
				// v0.23.0：计划清单不再提供删除/隐藏，只保留「引用到输入框」。
				const visiblePlans = props.plans;
				const planView = previewListRows(visiblePlans, expanded);
				/** 把计划全文引用到当前输入框（复用便笺 @ 的插入链路；计划没有图片）。 */
				const quotePlan = (item) => {
					const title = String(item.title ?? item.excerpt ?? t("plansUntitled"));
					void appendNoteQuoteToComposer(sessionId, { text: String(item.plan ?? ""), title }, [], {
						chipLabel: (value) => interpolate(t("planQuoteChipLabel"), { title: value }),
					}).then((result) => {
						if (result.ok === true) return;
						if (result.reason === "no-target") { toast(t("noteSendTargetMissing"), "error"); return; }
						if (result.reason === "busy") { toast(t("noteQuoteBusy"), "error"); return; }
						if (result.reason === "unsupported") { toast(t("noteQuoteUnsupported"), "error"); return; }
						if (result.reason === "empty") { toast(t("noteQuoteEmpty"), "error"); return; }
						toast(t("planQuoteFailed"), "error");
					});
				};
				const cancelPlanHover = () => {
					if (hoverTimerRef.current !== null) {
						window.clearTimeout(hoverTimerRef.current);
						hoverTimerRef.current = null;
					}
					cancelHoverTipClose(hoverCloseTimerRef, window);
					setHoverTip(null);
				};
				const cancelPlanHoverClose = () => cancelHoverTipClose(hoverCloseTimerRef, window);
				const schedulePlanHoverClose = () => {
					if (hoverTip === null) { cancelPlanHover(); return; }
					armHoverTipClose(hoverCloseTimerRef, window, () => setHoverTip(null));
				};
				const schedulePlanHover = (event, item) => {
					const anchorEl = event?.currentTarget ?? null;
					cancelPlanHoverClose();
					if (hoverTip !== null && hoverTip.item?.id === item.id) return;
					if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
					if (hoverTip !== null) setHoverTip(null);
					hoverTimerRef.current = window.setTimeout(() => {
						hoverTimerRef.current = null;
						if (anchorEl?.isConnected === false) return;
						const style = hudOutsideTipStyle(anchorEl, 340);
						if (style === null) return;
						setHoverTip({ item, style });
					}, FILE_TIP_DELAY_MS);
				};
				react.useEffect(() => () => {
					if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
					cancelHoverTipClose(hoverCloseTimerRef, window);
				}, []);
				react.useEffect(() => {
					if (hoverTip === null) return undefined;
					const hide = () => cancelPlanHover();
					window.addEventListener("scroll", hide, true);
					window.addEventListener("resize", hide);
					const stopPanelPrefs = subscribePanelPrefs(hide);
					const stopHud = subscribeHud(hide);
					const stopSidebar = subscribeSidebar(hide);
					return () => {
						window.removeEventListener("scroll", hide, true);
						window.removeEventListener("resize", hide);
						stopPanelPrefs();
						stopHud();
						stopSidebar();
					};
				}, [hoverTip]);
				let hoverNode = null;
				if (hoverTip !== null) {
					const item = hoverTip.item;
					const time = formatHoverDateTime(item.time);
					const meta = planStatusMeta(item.status);
					hoverNode = react_dom.createPortal(react.createElement("div", {
						className: "hud-info-tip",
						role: "tooltip",
						style: hoverTip.style,
						onMouseEnter: cancelPlanHoverClose,
						onMouseLeave: schedulePlanHoverClose,
					}, hudHoverCardContent({
						title: item.title ?? item.excerpt ?? t("plansUntitled"),
						timeText: time === "" ? t("hoverPlanCreatedAtUnknown") : interpolate(t("hoverPlanCreatedAt"), { time }),
						statuses: [{ label: meta.label, kind: meta.kind }],
					})), document.body);
				}
				return react.createElement(react.Fragment, null,
					react.createElement("div", { className: "hud-section" },
						react.createElement(ModuleHead, {
							icon: "plans",
							title: t("plansModule"),
							countText: String(visiblePlans.length),
							fold: props.fold,
							onToggle: () => props.onFoldChange(!props.fold),
						}),
						props.fold ? null : react.createElement("div", { className: "hud-module-body hud-activity-list" },
							planView.rows.map((item) => {
								const meta = planStatusMeta(item.status);
								const label = item.title ?? item.excerpt ?? t("plansUntitled");
								// v0.23.0：整行可点开详情；悬浮操作区只保留「引用到输入框」。
								return react.createElement("div", {
									key: item.id,
									className: "hud-activity-item",
									onMouseEnter: (event) => schedulePlanHover(event, item),
									onMouseLeave: schedulePlanHoverClose,
									onPointerDown: cancelPlanHover,
								},
									react.createElement("button", {
										type: "button",
										className: "hud-plan-row",
										"data-state": item.status,
										onClick: () => {
											cancelPlanHover();
											// 按设置选择浮窗或侧栏打开；同一标签键在切换展示位置时由宿主移动已有标签。
											const opened = openHudContentTab(PLAN_TAB, sessionId, { sessionId, plan: item },
												{ destination: props.destination === "sidebar" ? "sidebar" : "float", key: JSON.stringify([sessionId, item.id]) });
											if (!opened) toast(t("planFloatUnavailable"), "info");
										},
									},
										activityStatusIcon(meta.glyph, meta.label),
										react.createElement("span", { className: "hud-plan-name hud-activity-label" }, label),
										activityTrailingIcon("IconRightUpOutlineRegular", "\u2197")),
									react.createElement("span", { className: "hud-activity-actions" },
										react.createElement("button", {
											type: "button",
											className: "hud-ic-btn",
											"data-tone": "info",
											"aria-label": t("planAddToInput"),
											title: t("planAddToInput"),
											onClick: () => quotePlan(item),
										}, react.createElement(Icon, { name: "at", size: 13 }))));
							}),
							listMoreButton({
								expanded: planView.expanded,
								remaining: planView.remaining,
								expandText: interpolate(t("plansExpandRest"), { count: String(planView.remaining) }),
								onToggle: setExpanded,
							}))),
					hoverNode);
			}

/* @include outputs */
			// —— MCP 模块（v0.25.0：官方连接器 + 自定义 MCP 同源展示，图标 + 名称 + 失败标签 + 齿轮 + 开关） ——
			/** 官方连接器页签在「插件」页里的注册 id（自定义 MCP 的配置子页仍走这里）。 */
			const MCP_CONNECTOR_TAB_ID = "connectors";
			/** 官方插件页「已安装」主标签页 id（官方连接器是插件 bundle，详情页位于此标签下）。 */
			const MCP_INSTALLED_TAB_ID = "installed";
			/** 官方连接器页签的标签文案（DOM 兜底点击时按文案匹配；中英两套）。 */
			const MCP_CONNECTOR_TAB_LABELS = Object.freeze(["连接器", "Connectors"]);
			/**
			 * 读取官方「插件」页注册时声明的导航 store。
			 * 旧版宿主缺少分区导航服务，从 slots 的 main/plugins 注册项上取；
			 * 取不到返回 null，由调用方走降级分支。
			 */
			function pluginPageNavigationStore() {
				try {
					const slots = ctx.get?.("slots");
					if (slots === undefined || slots === null || typeof slots.entries !== "function") return null;
					const entries = slots.entries("main");
					if (!Array.isArray(entries)) return null;
					const entry = entries.find((item) => item?.options?.key === "plugins");
					const seat = entry?.store;
					if (seat === undefined || seat === null) return null;
					const instance = typeof seat.create === "function" ? seat.create() : seat;
					return instance !== null && typeof instance === "object" ? instance : null;
				} catch { return null; }
			}
			/** DOM 兜底：点击官方插件页标签栏里的「连接器」标签（store 不可用时）。 */
			function clickConnectorTabInDom() {
				try {
					const doc = globalThis.document;
					if (doc === undefined || doc === null || typeof doc.querySelector !== "function") return false;
					const bar = doc.querySelector('[data-plugin-header-part="tabs"]');
					if (bar === null || bar === undefined) return false;
					const tabs = typeof bar.querySelectorAll === "function" ? Array.from(bar.querySelectorAll('[role="tab"]')) : [];
					const target = tabs.find((node) => MCP_CONNECTOR_TAB_LABELS.includes(String(node.textContent ?? "").trim()));
					if (target === undefined || typeof target.click !== "function") return false;
					target.click();
					return true;
				} catch { return false; }
			}
			/**
			 * 从 HUD 的插件/MCP 弹窗跳转到官方详情页后，点击官方返回按钮应回到原会话页（含新建会话页），
			 * 并保持对应弹窗与标签页打开。
			 * pending：仅在停留于官方插件面板期间有效；restore：供返回后重新挂载的弹窗初始化使用。
			 */
			const OFFICIAL_RETURN = { pending: null, restore: null, clickBound: false, panelWatching: false };
			/** 记录 HUD 发起的官方详情页跳转及需要恢复的弹窗来源与标签页。 */
			function rememberOfficialReturn(kind, tab) {
				OFFICIAL_RETURN.pending = { kind };
				OFFICIAL_RETURN.restore = { kind, tab: tab === "official" ? "official" : "custom" };
				const doc = globalThis.document;
				if (!OFFICIAL_RETURN.clickBound && doc !== undefined && doc !== null && typeof doc.addEventListener === "function") {
					doc.addEventListener("click", handleOfficialReturnBackClick, true);
					OFFICIAL_RETURN.clickBound = true;
				}
				// 面板被其他入口切走时清掉待返回标记，避免陈旧记录误拦截后续返回按钮。
				if (!OFFICIAL_RETURN.panelWatching) {
					try {
						const info = ctx.get?.("layout")?.panelInfo;
						if (info !== undefined && info !== null && typeof info.subscribe === "function") {
							OFFICIAL_RETURN.panelWatching = true;
							info.subscribe(() => {
								const active = typeof info.getSnapshot === "function" ? info.getSnapshot()?.activePanelId : null;
								if (active !== "plugins") OFFICIAL_RETURN.pending = null;
							});
						}
					} catch { /* 无面板信息服务时仅依赖返回按钮点击处理 */ }
				}
			}
			/** 返回会话页后读取待恢复的弹窗状态（不消费，挂载 effect 再清理）。 */
			function officialDialogRestoreOf(kind) {
				return OFFICIAL_RETURN.restore !== null && OFFICIAL_RETURN.restore.kind === kind ? OFFICIAL_RETURN.restore : null;
			}
			/** 弹窗完成恢复或用户关闭弹窗后清掉恢复记录。 */
			function clearOfficialDialogRestore(kind) {
				if (OFFICIAL_RETURN.restore !== null && OFFICIAL_RETURN.restore.kind === kind) OFFICIAL_RETURN.restore = null;
			}
			/** 捕获官方插件详情页左上角返回按钮（CSS Module 类名含 crumb）：改为回到原会话页。 */
			function handleOfficialReturnBackClick(event) {
				if (OFFICIAL_RETURN.pending === null) return;
				const target = event?.target;
				const button = target !== null && target !== undefined && typeof target.closest === "function" ? target.closest("button") : null;
				if (button === null || button === undefined || !/crumb/i.test(String(button.className ?? ""))) return;
				const layout = ctx.get?.("layout");
				const info = layout?.panelInfo;
				const active = typeof info?.getSnapshot === "function" ? info.getSnapshot()?.activePanelId : null;
				if (active !== "plugins") {
					OFFICIAL_RETURN.pending = null;
					return;
				}
				OFFICIAL_RETURN.pending = null;
				event.preventDefault?.();
				event.stopPropagation?.();
				if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
				try {
					if (typeof layout?.selectPanel === "function") layout.selectPanel(null);
				} catch { /* 面板恢复失败时保持当前页面 */ }
			}
			/**
			 * 跳转到某个 MCP 在官方插件页里的对应页面。
			 * v0.25.3：官方连接器（随 DSH 安装的插件 bundle）齿轮直达「插件 → 已安装 → 该插件详情」；
			 * 自定义 MCP 仍到「插件 → 连接器」里的 server:<行id> 配置页。
			 * 官方能力缺失/抛错时逐级降级，任何一步失败都不抛出，也不影响 HUD 面板自身状态。
			 * @param row MCP 行（connector 或 server）。
			 * @returns "detail" 表示已进入官方详情页；"page" 表示进入官方列表/标签页；false 表示失败。
			 */
			function openMcpConnectorPage(row) {
				const isConnector = row?.kind === "connector";
				const packageName = typeof row?.name === "string" ? row.name : "";
				if (isConnector) {
					// L1：官方公开导航服务直接打开 bundle 详情页（会切到「已安装」并写入 package 视图）。
					if (packageName !== "") {
						try {
							const navigation = ctx.get?.("pluginNavigation");
							if (typeof navigation?.openBundle === "function") {
								navigation.openBundle(packageName);
								return "detail";
							}
						} catch { /* 落到插件页导航 store / 手动提示 */ }
					}
					try {
						const layout = ctx.get?.("layout");
						if (layout !== undefined && layout !== null && typeof layout.selectPanel === "function") layout.selectPanel("plugins");
					} catch { /* 面板切换失败不影响后续导航 */ }
					// L2：直接使用官方插件页导航 store 切到已安装标签下的 package 详情。
					const actions = pluginPageNavigationStore()?.actions;
					if (packageName !== "" && actions !== undefined && actions !== null
						&& typeof actions.setTab === "function" && typeof actions.setView === "function") {
						try {
							actions.setTab(MCP_INSTALLED_TAB_ID);
							actions.setView({ kind: "package", name: packageName });
							return "detail";
						} catch { /* 落到插件列表与提示 */ }
					}
					// L3：打开插件页列表并提示手动路径，绝不退回旧的连接器配置页。
					try {
						const navigation = ctx.get?.("pluginNavigation");
						if (typeof navigation?.openList === "function") navigation.openList();
					} catch { /* 提示本身已足够 */ }
					toast(t("mcpOpenSettingsManual"), "info");
					return false;
				}

				// DSH 0.4 把自定义 MCP 移到「我的」分区，仍以配置行 ID 定位服务。
				const page = `server:${row?.id ?? ""}`;
				let hasSections = false;
				try {
					const navigation = ctx.get?.("pluginNavigation");
					if (typeof navigation?.openSection === "function") {
						hasSections = true;
						navigation.openSection(MCP_CONNECTOR_TAB_ID, page);
						return "detail";
					}
				} catch { /* 导航服务不可用时，按宿主支持的视图格式直接设置。 */ }
				try {
					const layout = ctx.get?.("layout");
					if (layout !== undefined && layout !== null && typeof layout.selectPanel === "function") layout.selectPanel("plugins");
				} catch { /* 面板切换失败不影响后面的标签/子页尝试 */ }
				const actions = pluginPageNavigationStore()?.actions;
				// L1：精确子页（自定义 MCP → server:<行id>）。
				if (actions !== undefined && actions !== null && typeof actions.setTab === "function" && typeof actions.setView === "function") {
					try {
						actions.setTab(hasSections ? MCP_INSTALLED_TAB_ID : MCP_CONNECTOR_TAB_ID);
						actions.setView(hasSections
							? { kind: "section", sectionId: MCP_CONNECTOR_TAB_ID, entryId: page }
							: { kind: "tabPage", tab: MCP_CONNECTOR_TAB_ID, page });
						return "detail";
					} catch { /* 落到 L2 */ }
				}
				// L2：只切到「连接器」标签页（列表）。
				if (actions !== undefined && actions !== null && typeof actions.setTab === "function") {
					try {
						actions.setTab(hasSections ? MCP_INSTALLED_TAB_ID : MCP_CONNECTOR_TAB_ID);
						if (typeof actions.setView === "function") actions.setView({ kind: "list" });
						return "page";
					} catch { /* 落到 DOM 兜底 */ }
				}
				if (clickConnectorTabInDom()) return "page";
				// L3：打开插件页（若可用）并提示手动路径。
				try {
					const navigation = ctx.get?.("pluginNavigation");
					if (typeof navigation?.openList === "function") navigation.openList();
				} catch { /* 提示本身已足够 */ }
				toast(t("mcpOpenSettingsManual"), "info");
				return false;
			}
			// HUD 列表弹窗挂到 body，避免被面板的滚动容器裁剪。
			function HudListDialog(props) {
				const dismiss = useOverlayDismiss(props.onClose);
				const closeRef = react.useRef(null);
				react.useEffect(() => {
					const previous = typeof document === "undefined" ? null : document.activeElement;
					closeRef.current?.focus?.();
					return () => {
						// 跳转到官方页面或更新弹窗后，保留新界面的焦点。
						if (previous?.isConnected && document.activeElement === document.body) previous.focus();
					};
				}, []);
				const modal = react.createElement("div", {
					className: "hud-modal",
					role: "dialog",
					"aria-modal": "true",
					"aria-label": props.title,
					...dismiss,
					onKeyDown: (event) => {
						if (isImeComposing(event) || event.key !== "Escape") return;
						event.stopPropagation();
						props.onClose();
					},
				},
					react.createElement("div", { className: "hud-modal-card hud-plugin-popup-card", "data-hud-dialog": props.icon, onClick: (event) => event.stopPropagation() },
						react.createElement("div", { className: "hud-modal-head" },
							react.createElement(Icon, { name: props.icon }),
							react.createElement("span", { className: "hud-modal-title" }, props.title),
							react.createElement("span", { className: "hud-list-dialog-count", title: t("hudEnabledTotal") }, props.summary),
						react.createElement("button", { type: "button", className: "hud-modal-close", ref: closeRef, onClick: props.onClose }, t("closeModal"))),
						react.createElement("div", { className: `hud-modal-body ${props.bodyClassName}` }, props.children)));
				if (react_dom !== undefined && typeof react_dom.createPortal === "function" && typeof document !== "undefined") {
					return react_dom.createPortal(modal, document.body);
				}
				return modal;
			}

			/**
			 * v0.27.2：插件 / MCP 弹窗的空态。
			 * 结构沿用变更文件浮窗空态（hud-git-files-state）：居中圆环图标 + 标题。
			 * 这里写成普通函数直接返回节点，便于测试在精简运行时里直接遍历节点树。
			 */
			function renderDialogEmptyState(props) {
				return react.createElement("div", { className: "hud-dialog-empty", "data-kind": props.kind },
					react.createElement("div", { className: "hud-dialog-empty-inner" },
						react.createElement("div", { className: "hud-dialog-empty-art", "aria-hidden": "true" },
							react.createElement("span", { className: "hud-dialog-empty-art-ring" },
								react.createElement(Icon, { name: props.icon, size: 24 }))),
						react.createElement("div", { className: "hud-dialog-empty-title" }, props.title)));
			}

			function McpModule(props) {
				const restoredDialog = officialDialogRestoreOf("mcp");
				const [toggling, setToggling] = react.useState(null);
				const [popupOpen, setPopupOpen] = react.useState(() => restoredDialog !== null);
				// 弹窗标签页：默认展示用户自己安装的第三方 MCP（自定义连接器），官方连接器放在另一标签。
				const [tab, setTab] = react.useState(() => restoredDialog?.tab === "official" ? "official" : "custom");
				react.useEffect(() => { clearOfficialDialogRestore("mcp"); }, []);
				const servers = Array.isArray(props.servers) ? props.servers : [];
				const officialServers = servers.filter((row) => row.kind === "connector");
				const customServers = servers.filter((row) => row.kind !== "connector");
				/** 行的稳定键：连接器与服务器可能重名，按类别区分。 */
				const rowKeyOf = (row) => `${row.kind === "connector" ? "connector" : "server"}:${row.name}`;
				const languageOf = () => {
					let language = "en";
					try { language = ctx.locale?.getSnapshot?.().active ?? language; } catch { /* 语言服务不可用时用英文 */ }
					return language;
				};
				const toggle = async (row, enabled) => {
					const key = rowKeyOf(row);
					setToggling(key);
					// 先递增父级的启停序号：早于本次操作发出的 mcp 轮询即使晚到也会被丢弃，避免旧状态回滚开关。
					props.onMutate?.();
					try {
						const isConnector = row.kind === "connector";
						// v0.25.0：连接器按包名走官方 setBundleEnabled；自定义 MCP 仍按 serverName 写行。
						const body = await call("mcp/toggle", isConnector
							? { kind: "connector", name: row.name, enabled, language: languageOf() }
							: { server: row.name, enabled, language: languageOf() });
						props.onState(body);
						if (isConnector) {
							// 连接器启停需重启时给出提示；成功且无需重启保持静默。
							if (body.needRestart === true) toast(t("mcpToggleRestart"), "success");
						} else if (body.message !== undefined) {
							toast(body.message, "success");
						}
					} catch (error) {
						toast(interpolate(t("mcpToggleFailed"), { detail: error?.message ?? String(error) }));
					} finally {
						setToggling(null);
					}
				};
				/** 行显示名：title 优先（连接器的本地化名），缺失时回退 name。 */
				const labelOf = (row) => (typeof row.title === "string" && row.title !== "" ? row.title : String(row.name ?? ""));
				/** 渲染单行 MCP：图标 + 名称（失败时追加红标签）+ 齿轮 + 开关。 */
				const renderRow = (row) => {
					const key = rowKeyOf(row);
					const label = labelOf(row);
					const icon = typeof row.icon === "string" && row.icon !== "" ? row.icon : null;
					const failed = row.failed === true;
					const reason = typeof row.reason === "string" ? row.reason : "";
					const settingsLabel = interpolate(t("mcpOpenSettingsTitle"), { name: label });
					return react.createElement("div", { className: "hud-mcp-row", key, "data-off": row.enabled !== true, "data-kind": row.kind === "connector" ? "connector" : "server" },
						icon !== null
							? react.createElement("img", { className: "hud-mcp-icon", src: icon, alt: "", width: 28, height: 28, draggable: false })
							: react.createElement("span", { className: "hud-mcp-icon", "data-empty": "true", "aria-hidden": "true" }, react.createElement(PluginDefaultArtwork, { size: 28 })),
						react.createElement("span", { className: "hud-mcp-name", title: label },
							react.createElement("span", { className: "hud-mcp-name-text" }, label),
							failed ? react.createElement("span", { className: "hud-mcp-failed", title: reason === "" ? undefined : reason }, t("mcpFailedTag")) : null),
						// v0.25.0：齿轮位于开关左侧，点击跳到官方「插件 → 连接器」里该 MCP 的配置页。
						react.createElement("button", {
							type: "button",
							className: "hud-ic-btn hud-mcp-gear",
							title: settingsLabel,
							"aria-label": settingsLabel,
							onClick: () => {
								const result = openMcpConnectorPage(row);
								if (result === "detail") rememberOfficialReturn("mcp", tab);
								else if (result === "page") setPopupOpen(false);
							},
						}, react.createElement(Icon, { name: "settings-outline", size: 14 })),
						// v0.21.4：启停开关使用与 HUD 设置右栏同一个 HudSwitch（官方 Switch 优先，缺失时回退 .hud-official-switch）。
						react.createElement(HudSwitch, {
							checked: row.enabled === true,
							disabled: toggling === key,
							label,
							title: label,
							onChange: (next) => toggle(row, next),
						}));
				};
				const tabButton = (id, label) => react.createElement("button", {
					type: "button",
					role: "tab",
					className: "hud-seg-item",
					"data-on": tab === id,
					"aria-selected": tab === id,
					onClick: () => setTab(id),
				}, label);
				return react.createElement(react.Fragment, null,
					react.createElement("div", { className: "hud-section", "data-hud-module": "mcp" },
						react.createElement(ModuleHead, {
							icon: "mcp",
							title: t("mcpModule"),
							countText: `${props.enabled ?? 0}/${props.total ?? 0}`,
							onOpenDialog: () => { clearOfficialDialogRestore("mcp"); setTab("custom"); setPopupOpen(true); },
						})),
					popupOpen ? react.createElement(HudListDialog, {
						icon: "mcp",
						title: t("mcpPopupTitle"),
						summary: `${props.enabled ?? 0}/${props.total ?? 0}`,
						bodyClassName: "hud-mcp-popup-body",
						onClose: () => { clearOfficialDialogRestore("mcp"); setPopupOpen(false); },
					},
						react.createElement("div", { className: "hud-seg hud-dialog-tabs", role: "tablist" },
							tabButton("custom", t("mcpTabCustom")),
							tabButton("official", t("mcpTabOfficial"))),
						react.createElement("div", { className: "hud-dialog-tab-body", role: "tabpanel" },
							tab === "official"
								? (officialServers.length === 0
									? renderDialogEmptyState({ kind: "mcp-official", icon: "mcp", title: t("mcpOfficialEmpty") })
									: officialServers.map(renderRow))
								: (customServers.length === 0
									? renderDialogEmptyState({ kind: "mcp-custom", icon: "mcp", title: t("mcpNone") })
									: customServers.map(renderRow)))) : null);
			}

			// 官方插件管理页的默认插画（蓝色分子）：包清单没声明图标时用它，保证与插件管理页一致。
			function PluginDefaultArtwork(props) {
				const size = props.size ?? 28;
				return react.createElement("svg", { width: size, height: size, viewBox: "0 0 36 36", fill: "none", "aria-hidden": "true" },
					react.createElement("path", { d: "M24.6294 8.63696C26.2862 8.63705 27.6294 9.98016 27.6294 11.637V12.7825C27.6292 14.4391 26.2861 15.7824 24.6294 15.7825H23.4839C22.6519 15.7825 21.5454 16.3459 21.5454 17.1778V18.1573C21.5454 18.7757 22.216 19.1966 22.8345 19.1965H24.6294C26.2861 19.1965 27.6292 20.5398 27.6294 22.1965V23.9924C27.6292 25.6491 26.2861 26.9924 24.6294 26.9924H22.8345C21.1778 26.9924 19.8347 25.649 19.8345 23.9924V22.1965C19.8345 21.7148 19.4957 21.2327 19.014 21.2327H16.4792C15.7975 21.2327 15.3374 22.0061 15.3374 22.6877V23.8333C15.3373 25.49 13.9942 26.8333 12.3374 26.8333H11.1919C9.53509 26.8333 8.19198 25.49 8.19189 23.8333V22.6877C8.19189 21.0309 9.53504 19.6877 11.1919 19.6877H12.3374C13.1964 19.6877 14.3999 19.0959 14.3999 18.2369V16.0185C14.3999 14.9518 15.2646 14.0872 16.3312 14.0872H19.435C20.0596 14.0872 20.484 13.4071 20.4839 12.7825V11.637C20.4839 9.98011 21.827 8.63696 23.4839 8.63696H24.6294ZM13.4116 11.2468C13.4116 12.6882 12.2431 13.8567 10.8018 13.8567C9.36037 13.8567 8.19189 12.6882 8.19189 11.2468C8.19189 9.80544 9.36037 8.63696 10.8018 8.63696C12.2431 8.63696 13.4116 9.80544 13.4116 11.2468Z", fill: "url(#hud-plugin-artwork-gradient)" }),
					react.createElement("defs", null,
						react.createElement("linearGradient", { id: "hud-plugin-artwork-gradient", x1: "15.1481", y1: "9.94188", x2: "15.1481", y2: "13.6375", gradientUnits: "userSpaceOnUse" },
							react.createElement("stop", { stopColor: "#54ECE7" }),
							react.createElement("stop", { offset: "1", stopColor: "#658EFF" }))));
			}
			// DSH 的更新状态和 UpdateDialog 属于官方插件页。借用注册项的组件和
			// inject，在 shell.overlay 里挂载隐藏页面，由官方 Modal 自己 portal 到 body。
			let officialPluginUpdatePending = false;
			function checkOfficialPluginVersions(face, store, name) {
				return new Promise((resolve, reject) => {
					let stop;
					// 官方会先查版本列表、再查各版本清单，单次查询的默认上限就有 20 秒。
					let settled = false;
					const timer = globalThis.setTimeout(() => finish(reject, new Error(t("pluginsUpdateTimeout"))), 90000);
					const finish = (settle, value) => {
						if (settled) return;
						settled = true;
						globalThis.clearTimeout(timer);
						stop?.();
						settle(value);
					};
					const read = () => {
						const check = store.getSnapshot().versions?.[name];
						if (check?.phase === "done") finish(resolve, check.list);
					};
					try {
						stop = store.subscribe(read);
						Promise.resolve(face.checkVersions(name)).catch(error => finish(reject, error));
						read();
					} catch (error) {
						finish(reject, error);
					}
				});
			}

			async function openOfficialPluginUpdate(row, version, onUpdated, openManager) {
				if (officialPluginUpdatePending) return false;
				const slots = ctx.get?.("slots");
				const entries = slots?.entriesOfSlot?.("main") ?? slots?.entries?.("main");
				const entry = entries?.find((item) => item?.options?.key === "plugins");
				if (typeof entry?.inject !== "function" || typeof entry.component !== "function" || !entry.store || !entry.locale) return null;
				const face = entry.inject();
				const store = face?.hooks?.pluginManager;
				if (typeof store?.getSnapshot !== "function" || typeof store.subscribe !== "function"
					|| typeof face.checkVersions !== "function" || typeof face.openUpdate !== "function"
					|| typeof face.closeUpdate !== "function" || typeof slots.register !== "function") return null;
				if (row.self && typeof face.runUpdate !== "function") return null;
				if (store.getSnapshot().update != null) return false;

				officialPluginUpdatePending = true;
				try {
					let list = await checkOfficialPluginVersions(face, store, row.name);
					// 等官方释放同名查询后只重试一次临时网络故障，不重试安装或绕过兼容性检查。
					if (list?.status === "refused" && list.problem === "network") {
						await new Promise(resolve => globalThis.setTimeout(resolve, 500));
						if (store.getSnapshot().update != null) return false;
						list = await checkOfficialPluginVersions(face, store, row.name);
					}
					if (list?.status !== "listed" || list.installed !== row.version
						|| !list.versions?.some((item) => item.version === version && item.bundle === true
							&& item.incompatible === undefined && item.deprecated === undefined)) {
						throw new Error(list?.reason || t("pluginsUpdateChanged"));
					}
					if (store.getSnapshot().update != null) return false;
					face.openUpdate(row.name, version);
					const opened = store.getSnapshot().update;
					if (opened?.packageName !== row.name || opened.to !== version) return null;

					let unregister;
					let unsubscribe;
					let refreshed = false;
					const dispose = () => { unsubscribe?.(); unregister?.(); };
					const matches = (update) => update?.packageName === row.name && update.to === version;
					// HUD 自更新会卸载临时挂载的页面。确认后先切到官方页面，由它继续显示同一份更新状态。
					const runSelfUpdate = () => {
						const update = store.getSnapshot().update;
						if (update !== opened || update.phase !== "confirm") return;
						if (!openManager(row.name)) {
							face.closeUpdate();
							return;
						}
						dispose();
						face.runUpdate();
					};
					class OfficialUpdateBoundary extends react.Component {
						static getDerivedStateFromError() { return { failed: true }; }
						componentDidCatch() {
							if (matches(store.getSnapshot().update)) face.closeUpdate();
							dispose();
							toast(t("pluginsUpdateUnavailable"), "error");
						}
						render() { return this.state?.failed ? null : this.props.children; }
					}
					function OfficialUpdateSurface(props) {
						const officialPageVisible = props.usePanelInfo((info) => info.activePanelId === "plugins");
						const update = props.usePluginManager((state) => state.update);
						if (officialPageVisible || !matches(update)) return null;
						return react.createElement("div", { hidden: true, "data-hud-official-update": "" },
							react.createElement(OfficialUpdateBoundary, null, react.createElement(entry.component, {
								...props,
								runUpdate: row.self ? runSelfUpdate : props.runUpdate,
								// 隐藏的管理页只承载官方更新弹窗，安装和卸载弹窗由原管理页处理。
								usePluginManager: (select) => props.usePluginManager((state) => select({
									...state, highlight: null, confirm: null, install: { ...state.install, open: false },
								})),
								renderSlot: () => null,
								renderFactorySlot: () => null,
							})));
					}
					try {
						unregister = slots.register({
							name: "shell.overlay",
							id: "awesome-hud.official-plugin-update",
							locale: entry.locale,
							store: entry.store,
							inject: entry.inject,
						}, OfficialUpdateSurface);
						unsubscribe = store.subscribe(() => {
							const update = store.getSnapshot().update;
							if (!matches(update)) { dispose(); return; }
							const application = update.result?.result?.application;
							if (!refreshed && update.phase === "done" && (application === "applied" || application === "restart-required")) {
								refreshed = true;
								onUpdated?.();
							}
						});
					} catch (error) {
						dispose();
						face.closeUpdate();
						throw error;
					}
					return true;
				} finally {
					officialPluginUpdatePending = false;
				}
			}

			// —— 插件模块（第三方已安装插件；点击名称区跳插件管理页，开关热启停）——
			function PluginsModule(props) {
				const restoredDialog = officialDialogRestoreOf("plugins");
				const [toggling, setToggling] = react.useState(null);
				const [popupOpen, setPopupOpen] = react.useState(() => restoredDialog !== null);
				const [updating, setUpdating] = react.useState(false);
				// 弹窗标签页：默认展示用户自己安装的第三方插件（自定义插件），官方插件放在另一标签。
				const [tab, setTab] = react.useState(() => restoredDialog?.tab === "official" ? "official" : "custom");
				react.useEffect(() => { clearOfficialDialogRestore("plugins"); }, []);
				const list = Array.isArray(props.plugins) ? props.plugins : [];
				const officialList = Array.isArray(props.officialPlugins) ? props.officialPlugins : [];
				const hasUpdateVersion = (version) => typeof version === "string" && version !== "";
				const hasUpdate = (row) => hasUpdateVersion(row.pendingVersion) || hasUpdateVersion(row.prereleaseVersion);
				const UpdateIcon = officialIcon("IconRefreshOutlineRegular");
				// 本插件固定第一，三类状态同级优先，各组内沿用插件管理页顺序。
				const priorityOf = (row) => {
					if (row.self === true) return 0;
					return row.abnormal === true || hasUpdate(row) ? 1 : 2;
				};
				const orderedPlugins = [...list].sort((left, right) => priorityOf(left) - priorityOf(right));
				const languageOf = () => {
					let language = "en";
					try { language = ctx.locale?.getSnapshot?.().active ?? language; } catch { /* 语言服务不可用时用英文 */ }
					return language;
				};
				const openPlugin = (name) => {
					const navigation = ctx.get?.("pluginNavigation");
					if (navigation !== undefined && navigation !== null && typeof navigation.openBundle === "function") {
						try {
							navigation.openBundle(name);
							rememberOfficialReturn("plugins", tab);
							return true;
						} catch { /* 落到下面的失败提示 */ }
					}
					toast(t("pluginsOpenManual"), "info");
					return false;
				};
				const requestUpdate = async (row) => {
					setUpdating(true);
					try {
						const target = hasUpdateVersion(row.pendingVersion) ? row.pendingVersion : row.prereleaseVersion;
						const opened = await openOfficialPluginUpdate(row, target, () => props.onRefresh?.(languageOf()), openPlugin);
						// 确认前保留插件列表，取消时无需跳转。
						if (opened === null) toast(t("pluginsUpdateInManager"), "info");
					} catch (error) {
						toast(interpolate(t("pluginsUpdateFailed"), { detail: error?.message ?? String(error) }), "error");
					} finally {
						setUpdating(false);
					}
				};
				const toggle = async (row, enabled) => {
					props.onMutate?.();
					setToggling(row.name);
					try {
						const body = await call("plugins/toggle", { name: row.name, enabled, language: languageOf() });
						props.onState(body);
						if (body.needRestart === true) toast(t("pluginsToggleRestart"), "success");
					} catch (error) {
						toast(interpolate(t("pluginsToggleFailed"), { detail: error?.message ?? String(error) }), "error");
					} finally {
						setToggling(null);
					}
				};
				/** 版本号后显示可同时出现的状态标签。 */
				const renderRow = (row) => {
					const { pendingVersion, prereleaseVersion } = row;
					const versionLabel = typeof row.version === "string" && row.version !== "" ? `v${row.version}` : "";
					const updateLabel = interpolate(t("pluginsUpdateAction"), { name: row.title || row.name });
					// 插件图标：官方插件管理器提供包清单图标（data URL）；缺失时用通用图标占位，保证行对齐。
					const icon = typeof row.icon === "string" && row.icon !== "" ? row.icon : null;
					return react.createElement("div", { className: "hud-plugin-row", key: row.name },
						icon !== null
							? react.createElement("img", { className: "hud-plugin-icon", src: icon, alt: "", width: 28, height: 28, draggable: false })
							: react.createElement("span", { className: "hud-plugin-icon", "data-empty": "true", "aria-hidden": "true" }, react.createElement(PluginDefaultArtwork, { size: 28 })),
						react.createElement("button", {
							type: "button",
							className: "hud-plugin-main",
							title: row.title,
							onClick: () => openPlugin(row.name),
						},
							react.createElement("span", { className: "hud-plugin-name" }, row.title === "" ? row.name : row.title),
							react.createElement("span", { className: "hud-plugin-chips" },
								versionLabel === "" ? null : react.createElement("span", { className: "hud-plugin-version" }, versionLabel),
								row.experimental === true ? react.createElement("span", {
									className: "hud-plugin-version",
									"data-experimental": "true",
								}, t("pluginsExperimentalTag")) : null,
								row.abnormal === true ? react.createElement("span", {
									className: "hud-plugin-version",
									"data-abnormal": "true",
								}, t("pluginsAbnormal")) : null,
								hasUpdateVersion(pendingVersion) ? react.createElement("span", {
									className: "hud-plugin-version",
									"data-update": "true",
									title: interpolate(t("pluginsUpdateTitle"), { version: pendingVersion }),
								}, t("pluginsPendingUpdate")) : null,
								hasUpdateVersion(prereleaseVersion) ? react.createElement("span", {
									className: "hud-plugin-version",
									"data-update": "true",
									title: interpolate(t("pluginsUpdateTitle"), { version: prereleaseVersion }),
								}, t("pluginsPrereleaseUpdate")) : null)),
						hasUpdate(row) ? react.createElement("button", {
							type: "button",
							className: "hud-ic-btn hud-plugin-update",
							"aria-label": updateLabel,
							title: updateLabel,
							disabled: updating,
							onClick: () => { void requestUpdate(row); },
						}, UpdateIcon === null
							? react.createElement(Icon, { name: "plugin-update", size: 14 })
							: react.createElement(UpdateIcon, { size: 14, "aria-hidden": "true" })) : null,
						react.createElement(HudSwitch, {
							checked: row.enabled === true,
							disabled: row.self === true || toggling === row.name,
							label: row.title === "" ? row.name : row.title,
							title: row.self === true ? t("pluginsSelfLocked") : row.title,
							onChange: (next) => { void toggle(row, next); },
						}));
				};
				const tabButton = (id, label) => react.createElement("button", {
					type: "button",
					role: "tab",
					className: "hud-seg-item",
					"data-on": tab === id,
					"aria-selected": tab === id,
					onClick: () => setTab(id),
				}, label);
				return react.createElement(react.Fragment, null,
					react.createElement("div", { className: "hud-section", "data-hud-module": "plugins" },
						react.createElement(ModuleHead, {
							icon: "plugins",
							title: t("pluginsModule"),
							countText: `${props.enabled ?? 0}/${props.total ?? 0}`,
							// v0.29.0：只有已开启且待更新的插件才让标题数字标签变黄；已关闭插件不参与标黄。
							countTone: list.some((row) => row.enabled === true && row.abnormal === true) ? "error"
								: list.some((row) => row.enabled === true && hasUpdate(row)) ? "warn" : undefined,
							onOpenDialog: () => { clearOfficialDialogRestore("plugins"); setTab("custom"); setPopupOpen(true); },
						})),
					popupOpen ? react.createElement(HudListDialog, {
						icon: "plugins",
						title: t("pluginsPopupTitle"),
						summary: `${props.enabled ?? 0}/${props.total ?? 0}`,
						bodyClassName: "hud-plugin-popup-body",
						onClose: () => { clearOfficialDialogRestore("plugins"); setPopupOpen(false); },
					},
						react.createElement("div", { className: "hud-seg hud-dialog-tabs", role: "tablist" },
							tabButton("custom", t("pluginsTabCustom")),
							tabButton("official", t("pluginsTabOfficial"))),
						react.createElement("div", { className: "hud-dialog-tab-body", role: "tabpanel" },
							tab === "official"
								? (officialList.length === 0
									? renderDialogEmptyState({ kind: "plugins-official", icon: "plugins", title: t("pluginsOfficialEmpty") })
									: officialList.map(renderRow))
								: (orderedPlugins.length === 0
									? renderDialogEmptyState({ kind: "plugins-custom", icon: "plugins", title: t("pluginsEmpty") })
									: orderedPlugins.map(renderRow)))) : null);
			}

			// —— 余额模块（数据源 = dsh-account-usage 插件同源路由 /api/account-usage/deepseek-summary；
			//     仅当该插件已安装且配置了 DEEPSEEK_PLATFORM_TOKEN 时才展示，否则整体隐藏；
			//     金额格式与 dsh-account-usage 保持一致（fmtMoney 镜像））——
			const ACCOUNT_SUMMARY_URL = "/api/account-usage/deepseek-summary";
			const ACCOUNT_OPENCODE_URL = "/api/account-usage/opencode";
			function fmtBalanceMoney(value, currency) {
				if (value === null || value === undefined || Number.isNaN(value)) return "—";
				const sym = currency === "CNY" ? "¥" : currency === "USD" ? "$" : "";
				const s = value !== 0 && Math.abs(value) < 0.01 ? value.toFixed(4) : value.toFixed(2);
				return sym + s;
			}
			/** OpenCode Go 窗口百分比（dsh-account-usage 的 pickWindow 同构：percent 缺失显示 —）。 */
			function fmtOcPercent(windowData) {
				const percent = windowData !== null && windowData !== undefined && typeof windowData.percent === "number" && Number.isFinite(windowData.percent)
					? windowData.percent
					: null;
				return percent === null ? "—" : `${Math.round(percent)}%`;
			}
			const CODEX_FIVE_HOUR_SECONDS = 5 * 60 * 60;
			const CODEX_WEEKLY_SECONDS = 7 * 24 * 60 * 60;
			// 未订阅（免费）账号的 codex 额度只返回一个约 30 天的月度窗口，
			// 该窗口即「codex 免费额度」，与 5h / 周额度互斥展示。
			const CODEX_FREE_QUOTA_SECONDS = 30 * 24 * 60 * 60;
			const CODEX_WINDOW_TOLERANCE = 0.05;
			function codexDisplayablePercent(window) {
				return typeof window?.remainingPercent === "number"
					&& Number.isFinite(window.remainingPercent)
					&& window.remainingPercent >= 0
					&& window.remainingPercent <= 100
					? window.remainingPercent
					: null;
			}
			function codexWindowPercent(windows, expectedSeconds) {
				const candidates = (Array.isArray(windows) ? windows : [])
					.map((window) => ({
						window,
						remainingPercent: codexDisplayablePercent(window),
						distance: typeof window?.windowSeconds === "number" ? Math.abs(window.windowSeconds - expectedSeconds) : Number.POSITIVE_INFINITY,
					}))
					.filter((item) => typeof item.window?.windowSeconds === "number"
						&& Number.isFinite(item.window.windowSeconds)
						&& item.window.windowSeconds > 0
						&& Math.abs(item.window.windowSeconds - expectedSeconds) <= expectedSeconds * CODEX_WINDOW_TOLERANCE
						&& item.remainingPercent !== null)
					.sort((left, right) => left.distance - right.distance);
				return candidates[0]?.remainingPercent ?? null;
			}
			/** 免费额度剩余百分比：优先月度窗口；时长与预期不符时回退首个可用窗口（有数据就不显示 —）。 */
			function codexFreeQuotaPercent(windows) {
				const monthly = codexWindowPercent(windows, CODEX_FREE_QUOTA_SECONDS);
				if (monthly !== null) return monthly;
				const fallback = (Array.isArray(windows) ? windows : [])
					.map((window) => codexDisplayablePercent(window))
					.find((value) => value !== null);
				return fallback ?? null;
			}
			function selectCodexQuotaWindows(usage) {
				const limit = Array.isArray(usage?.rateLimits)
					? usage.rateLimits.find((item) => item !== null && typeof item === "object" && item.id === "codex")
					: null;
				const windows = limit?.windows;
				const fiveHour = codexWindowPercent(windows, CODEX_FIVE_HOUR_SECONDS);
				const weekly = codexWindowPercent(windows, CODEX_WEEKLY_SECONDS);
				// 订阅与否只能按窗口形状判定（订阅插件的 RPC 不暴露套餐字段）：
				// 出现 5h 或周窗口即视为订阅，否则按免费额度展示该额度窗口。
				const subscription = fiveHour !== null || weekly !== null;
				return {
					fiveHour,
					weekly,
					free: subscription ? null : codexFreeQuotaPercent(windows),
					mode: subscription ? "subscription" : "free",
				};
			}
			// gpt-reserve 额度：codex-subscription 把它作为 additional_rate_limits 返回，
			// 其 id 即 metered_feature、显示名取自 limit_name；仅在该额度真实存在时展示。
			// 真实数据形状（/wham/usage → additional_rate_limits → codex-subscription 转发）：
			//   { id: "base_model_inference", name: "gpt-reserve", windows: [{ windowSeconds, remainingPercent }] }
			// 即 gpt-reserve 是**额度名称**（limit_name），不是 id（id 是 metered_feature）。
			// 因此 id 与 name 两侧都要按归一化后匹配；写成精确串比较的另一原因是避免
			// 子串匹配（例如 "gpt-reserve-x" 不应被误判）。
			const CODEX_RESERVE_LIMIT_NAMES = new Set(["gpt-reserve", "gptreserve"]);
			function normalizedLimitName(value) {
				return typeof value === "string" ? value.trim().toLowerCase().replace(/[_\s-]+/g, "") : "";
			}
			function isCodexReserveLimit(limit) {
				if (limit === null || typeof limit !== "object") return false;
				return CODEX_RESERVE_LIMIT_NAMES.has(normalizedLimitName(limit.id))
					|| CODEX_RESERVE_LIMIT_NAMES.has(normalizedLimitName(limit.name));
			}
			/** 该额度的主窗口剩余百分比（窗口顺序即主/次窗口顺序，取第一项）。 */
			function codexReservePrimaryPercent(limit) {
				const windows = (Array.isArray(limit?.windows) ? limit.windows : [])
					.filter((window) => Number.isFinite(window?.remainingPercent) && window.remainingPercent >= 0 && window.remainingPercent <= 100);
				return windows[0]?.remainingPercent ?? null;
			}
			/** 附加展示名：name 与默认文案同义（如 "gpt-reserve"）时返回 null，避免行标题重复。 */
			function codexReserveDisplayName(limit) {
				if (typeof limit?.name !== "string") return null;
				const name = limit.name.trim();
				if (name === "") return null;
				return CODEX_RESERVE_LIMIT_NAMES.has(normalizedLimitName(name)) ? null : name;
			}
			/** 全部 gpt-reserve 额度（可能有多个：多账号/多计量维度）。 */
			function selectCodexReserveLimits(usage) {
				const limits = Array.isArray(usage?.rateLimits) ? usage.rateLimits : [];
				return limits.filter(isCodexReserveLimit).map((limit) => ({
					id: typeof limit.id === "string" && limit.id !== "" ? limit.id : "gpt-reserve",
					name: codexReserveDisplayName(limit),
					remainingPercent: codexReservePrimaryPercent(limit),
				}));
			}
			async function callCodexSubscription(rpc, endpoint, payload) {
				try {
					// Subscription 2.1+ uses the authenticated /api transport.
					return await rpc.call("/api", `codex-subscription/${endpoint}`, payload);
				} catch (error) {
					// Only a missing route warrants trying the pre-2.1 transport.
					// Authentication, network and upstream failures must not fall back.
					if (error?.message !== `transport failure for /api/codex-subscription/${endpoint}: HTTP 404`) throw error;
					return rpc.call("/codex-subscription", endpoint, payload);
				}
			}
			function fmtCodexPercent(value) {
				return typeof value === "number" && Number.isFinite(value) ? `${Math.round(value)}%` : "—";
			}
			// 同一时刻仅执行一次跳转，避免快速重复点击把已打开的设置关掉。
			let settingsNavigation = null;
			/**
			 * v0.16.1：把按钮文字归一化后再匹配。
			 *
			 * 旧实现直接 `pattern.test(textContent.trim())`，而宿主会在按钮里渲染
			 * aria-hidden 的快捷键字形（如「设置⌥⌘,」）与装饰性空节点。此前靠
			 * 「先克隆再移除 aria-hidden」处理，但同名文案只要有一次没被清掉，
			 * 精确全匹配就失败——表现为点余额数值时等待超时并弹出
			 * 「无法打开账户设置」。这里统一做归一化：
			 *   1. 移除 aria-hidden 子树；
			 *   2. 去掉零宽字符、首尾空白，并折叠内部连续空白；
			 *   3. 移除常见的快捷键记号（⌥⌘⇧⌃ + 组合键尾部）。
			 * @param node 目标按钮/菜单项。
			 * @returns 归一化后的可比较文本。
			 */
			function normalizedControlText(node) {
				if (node === null || node === undefined) return "";
				const copy = node.cloneNode?.(true) ?? node;
				if (copy !== node) copy.querySelectorAll?.('[aria-hidden="true"]').forEach(hidden => hidden.remove());
				let text = copy.textContent ?? "";
				// 零宽字符与不换行空格会影响精确匹配。
				text = text.replace(/[\u200B-\u200D\uFEFF\u00A0]/g, " ");
				// 快捷键记号（如 ⌥⌘, ⌘K）从尾部剥离。
				text = text.replace(/[\s]*[\u2318\u2325\u21E7\u2303][\u2318\u2325\u21E7\u2303A-Za-z0-9,.\s]*$/u, "");
				return text.replace(/\s+/g, " ").trim();
			}
			function openSettingsAccount(target) {
				if (settingsNavigation !== null) return settingsNavigation;
				settingsNavigation = (async () => {
					const findButton = (scope, pattern) => Array.from(scope?.querySelectorAll("button, [role=menuitem]") ?? [])
						.find(node => pattern.test(normalizedControlText(node))) ?? null;
					/**
					 * v0.16.1：在页面上**所有** [role="menu"] 中查找匹配项。
					 *
					 * 旧实现用 `document.querySelector('[role="menu"]')` 只取第一个菜单，
					 * 而 DSH 里会话右键菜单（置顶会话/重命名/分叉会话/复制 Session ID/归档会话）、
					 * 模型选择菜单、定时任务菜单都带 role="menu"。桌面端只要侧边栏会话菜单
					 * 恰好打开或残留，就会命中那个菜单，在里面找不到「设置」，
					 * 于是等到超时并报「无法打开账户设置 (settings-menu)」——
					 * 截图里同时出现的会话右键菜单正是这个误命中。
					 *
					 * 注意：必须定义在 openSettingsAccount 内部，才能访问上面的 findButton
					 * （曾放在函数外部导致 ReferenceError: findButton is not defined）。
					 * @param pattern 菜单项文案正则（已归一化后比较）。
					 * @returns 命中的菜单项按钮，或 null。
					 */
					const findMenuItemAnywhere = (pattern) => {
						for (const menu of Array.from(document.querySelectorAll('[role="menu"]'))) {
							const hit = findButton(menu, pattern);
							if (hit !== null) return hit;
						}
						return null;
					};
					const settingsDialog = () => document.querySelector('[data-shortcut-modal="settings"]')
						?? Array.from(document.querySelectorAll('[role="dialog"]')).find(node => findButton(node.querySelector("nav"), /^(通用设置|General|General settings)$/i) !== null) ?? null;
					// 按实际挂载状态等待；桌面菜单和设置分区不依赖固定的 140ms/260ms 延时。
					const waitFor = async (read, reason) => {
						for (let attempt = 0; attempt < 60; attempt += 1) {
							const value = read();
							if (value !== null && value !== undefined) return value;
							await new Promise(resolve => globalThis.setTimeout(resolve, 50));
						}
						// v0.16.1：把「卡在哪一步」带上，便于用户反馈时定位，
						// 而不是一律显示同一句无信息量的失败文案。
						throw new Error(`${t("settingsOpenFailed")} (${reason ?? "timeout"})`);
					};
					/** 可选等待：超时返回 null（用于「页签可能不存在」的场景，不把缺页签当失败）。 */
					const waitForOptional = async (read, attempts = 40) => {
						for (let attempt = 0; attempt < attempts; attempt += 1) {
							const value = read();
							if (value !== null && value !== undefined) return value;
							await new Promise(resolve => globalThis.setTimeout(resolve, 50));
						}
						return null;
					};
					/**
					 * v0.16.1：优先通过官方命令直接打开设置，完全绕开 DOM 菜单点击。
					 *
					 * 账号菜单 → 设置 这条路依赖三件事同时成立：账号按钮能被 aria-label 找到、
					 * 点击后菜单立刻挂载、菜单项文案能精确匹配。桌面端只要其中任一环节变化
					 * （会话右键菜单残留、账号按钮结构微调、宿主异步渲染延迟），就会卡在
					 * `settings-menu` 并弹「无法打开账户设置」。而设置页本身由官方
					 * `settings.open` 命令拥有，`ctx.shortcuts` 的注册表提供 invoke()
					 * （原生菜单选择也走它），调用它才是稳定入口。
					 *
					 * 该注册表属于宿主内部实现（公开类型里没有 invoke），因此：
					 *   - 只做能力探测，缺失时返回 false，继续走原来的菜单点击兜底；
					 *   - 已有任何模态框时不调用：settings.open 在 modal 非 settings 时会被
					 *     拦截，若硬传 null 又可能把设置叠到别的对话框上；
					 *   - invoke 是同步的，但设置面板由 React 异步提交，随后仍需等待 dialog。
					 * @returns 是否成功向宿主发出打开设置命令。
					 */
					const invokeSettingsCommand = () => {
						try {
							const service = typeof ctx !== "undefined" ? ctx.get?.("shortcuts") : undefined;
							const registry = service?.registry;
							if (registry === null || registry === undefined || typeof registry.invoke !== "function") return false;
							// 先确认 settings.open 已注册：旧版宿主的 shortcuts 服务可能没有该命令，
							// 此时直接 invoke 不会报错、只会静默失败，白白多等一个渲染周期。
							const catalog = service?.catalog?.getSnapshot?.();
							if (Array.isArray(catalog) && !catalog.some(row => row?.id === "settings.open")) return false;
							// 任何已打开的对话框（登录、审批等）都先让位，避免把设置开在其上。
							if (document.querySelector('[role="dialog"][aria-modal="true"]') !== null) return false;
							registry.invoke("settings.open", { source: "menu", region: "page", modal: null, target: null });
							return true;
						} catch (error) {
							// 宿主升级后若移除该内部字段，静默降级到账号菜单路径即可。
							console.debug("[dsh-awesome-hud] settings.open shortcut unavailable:", error);
							return false;
						}
					};
					if (settingsDialog() === null && invokeSettingsCommand()) {
						// 命令已发出：等 React 提交设置面板（最多 2s），成功就不再碰菜单。
						await waitForOptional(settingsDialog, 40);
					}
					if (settingsDialog() === null) {
						// 新桌面端入口：账号菜单 → 设置；旧 Web 仍可通过 dialog 按钮进入。
						// v0.16.1：页面上可能同时存在其它菜单（会话右键菜单、模型选择等），
						// 必须遍历全部 [role="menu"] 找真正的账号菜单，不能只取第一个。
						let menuItem = findMenuItemAnywhere(/^(设置|Settings)$/i);
						if (menuItem === null) {
							const trigger = Array.from(document.querySelectorAll('button[aria-haspopup="menu"]'))
								.find(node => /账号|账户|account/i.test(node.getAttribute("aria-label") ?? ""));
							// v0.16.1：先关掉可能残留的其它菜单（如侧边栏会话右键菜单）。
							// 否则点开账号菜单后两个菜单并存，菜单项匹配与后续点击都可能落到错的那个上。
							if (document.querySelectorAll('[role="menu"]').length > 0) {
								document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
								await new Promise(resolve => globalThis.setTimeout(resolve, 80));
							}
							if (trigger !== undefined) trigger.click();
							else {
								// v0.16.1：旧 Web 的设置入口是一个 aria-haspopup="dialog" 的按钮，
								// 但页面上同类按钮很多（上下文用量、统计药丸等），不能取第一个。
								// 只认「设置/Settings」这个可访问名，避免点开无关浮层后干等超时。
								const legacy = Array.from(document.querySelectorAll('button[aria-haspopup="dialog"]'))
									.find(node => /^(设置|Settings)$/i.test((node.getAttribute("aria-label") ?? "").trim())
										|| /^(设置|Settings)$/i.test(normalizedControlText(node))) ?? null;
								if (legacy === null) throw new Error(`${t("settingsOpenFailed")} (settings-trigger-missing)`);
								legacy.click();
							}
							menuItem = await waitFor(() => settingsDialog() ?? findMenuItemAnywhere(/^(设置|Settings)$/i), "settings-menu");
						}
						// v0.16.1：menuItem 可能为 null（账号菜单里没有「设置」项，例如
						// 桌面端未登录态或菜单项被裁剪）。旧实现直接 .click() 会抛
						// TypeError 并被外层 catch 转成「无法打开账户设置」，掩盖真因。
						if (settingsDialog() === null) {
							if (menuItem === null) throw new Error(`${t("settingsOpenFailed")} (settings-menu-missing)`);
							menuItem.click();
						}
					}
					const dialog = await waitFor(settingsDialog, "settings-dialog");
					// 账户页有两种来源：
					//   1) DSH 0.2.2+ 官方「账号与余额」（zh）/ Account（en）分区，dsh-account-usage
					//      把 deepseek / opencode go 页签嵌在官方页面底部（当前形态）；
					//   2) 官方页面不可用（未登录/旧版）时 dsh-account-usage 的兜底「账户」分区。
					// 两种标题都要能命中；分区间用精确全匹配，避免误选「账号菜单」等其它分区。
					const sectionPattern = target === "codex"
						? /^codex(?:\s*(?:订阅|subscription))?$/i
						: /^(账号与余额|账户|account(?:\s*&\s*balance)?)$/i;
					const section = await waitFor(() => findButton(dialog.querySelector("nav"), sectionPattern), "account-section");
					// v0.16.1：若该分区已经是激活态（例如用户先前就停在账号页），
					// 重复点击可能触发宿主的「关闭/切换」动画而把对话框关掉，
					// 表现为跳出「无法打开账户设置」。此时直接跳过点击。
					if (section.getAttribute?.("aria-current") !== "true") section.click();
					if (target !== "codex") {
						// deepseek / opencode go 页签由 dsh-account-usage 注入；未安装/未启用时页面只有官方账户内容，
						// 此时仍应停留在「账号与余额」（DeepSeek 余额数字的点击依赖该行为），不要因找不到页签而报错。
						const tab = await waitForOptional(() => findButton(dialog, target === "opencode" ? /^opencode\s*go$/i : /^deepseek$/i));
						tab?.click();
					}
				})().catch((error) => {
					// v0.16.1：把真实失败原因带出来。旧实现用 `.catch(() => toast(...))`
					// 把异常整个丢弃，用户只看到一句没有信息量的「无法打开账户设置」，
					// 排查时无从下手——上一版加的「卡在哪一步」也因此完全没被展示过。
					// 现在：toast 显示原因，同时写一条 console.warn 便于抓现场。
					const detail = error instanceof Error ? error.message : String(error);
					console.warn("[dsh-awesome-hud] openSettingsAccount failed:", error);
					toast(detail === "" || detail === t("settingsOpenFailed") ? t("settingsOpenFailed") : detail);
				}).finally(() => { settingsNavigation = null; });
				return settingsNavigation;
			}
			function BalanceModule(props) {
				const balance = props.balance;
				const opencode = props.opencode;
				const codex = props.codex;
				const dsOk = balance !== null && balance.available === true && balance.error === null;
				const ocUsable = opencode !== null && opencode.available === true;
				const codexUsable = codex !== null && codex.available === true;
				const display = props.display ?? null;
				const showDs = display === null || display.deepseek !== false;
				const showOc = display === null || display.opencode !== false;
				const showCodex = display === null || display.codex !== false;
				// DeepSeek 余额 = 充值余额 + 赠送余额（仅 deepseek 可用时展示该行）
				const total = (balance?.data?.toppedUp ?? 0) + (balance?.data?.granted ?? 0);
				const oc = ocUsable ? opencode.usage : null;
				const codexQuota = codexUsable ? codex.usage : null;
				// 未订阅（免费）账号只展示「codex 免费额度」单行；订阅账号展示 5h / 周两行，两者互斥
				const codexFreeMode = codexQuota?.mode === "free";
				// gpt-reserve：codex-subscription 返回该额度时才渲染（样式与 5h/周额度一致）
				const codexReserve = codexUsable ? selectCodexReserveLimits(codex.usage) : [];
				// v0.20.1：彻底移除「跳转」按钮；折叠后在标题右侧展示「折叠后展示信息」。
				const foldedParts = (() => {
					const folded = normalizeUsageFolded(display?.folded);
					if (folded === "none") return null;
					if (folded === "deepseek") {
						return { icon: "deepseek", label: null, value: dsOk ? fmtBalanceMoney(total, balance.data?.currency) : "—" };
					}
					if (folded === "oc-5h" || folded === "oc-1w" || folded === "oc-1m") {
						if (!ocUsable || oc === null) return null;
						const label = folded === "oc-5h" ? "5h" : folded === "oc-1w" ? "1w" : "1m";
						const value = folded === "oc-5h" ? oc.rolling : folded === "oc-1w" ? oc.weekly : oc.monthly;
						return { icon: "icon-opencode", label, value: fmtOcPercent(value) };
					}
					// codex-5h / codex-1w：未订阅（免费额度）时降级为「图标 + （免费额度）」。
					if (!codexUsable) return null;
					if (codexFreeMode) return { icon: "ChatGPT", label: null, value: fmtCodexPercent(codexQuota?.free) };
					const label = folded === "codex-5h" ? "5h" : "1w";
					const value = folded === "codex-5h" ? codexQuota?.fiveHour : codexQuota?.weekly;
					return { icon: "ChatGPT", label, value: fmtCodexPercent(value) };
				})();
				const foldedNode = props.fold && foldedParts !== null
					? react.createElement("span", { className: "hud-usage-folded" },
						react.createElement(Icon, { name: foldedParts.icon, size: 13 }),
						foldedParts.label === null ? null : react.createElement("span", { className: "hud-usage-folded-label" }, foldedParts.label),
						react.createElement("span", { className: "hud-usage-folded-value" }, interpolate(t("usageFoldedValue"), { value: foldedParts.value })))
					: null;
				return react.createElement("div", { className: "hud-section" },
					react.createElement(ModuleHead, {
						icon: "balance-usage",
						title: t("balanceModule"),
						fold: props.fold,
						onToggle: () => props.onFoldChange?.(!props.fold),
						extra: foldedNode,
					}),
					props.fold ? null : react.createElement("div", { className: "hud-module-body" },
						// DeepSeek 余额行恒展示（无数据时显示 —）：数据可来自 dsh-account-usage 或官方账户兜底；
						// 点击始终打开「设置 → 账号与余额」，即使没有 dsh-account-usage 注入的页签。
						showDs
							? react.createElement("div", { className: "hud-row hud-usage-row" },
								react.createElement(Icon, { name: "deepseek" }), react.createElement("span", { className: "hud-row-label" }, t("balanceTotal")),
								react.createElement("span", { className: "hud-balance-value hud-click", title: t("valueOpenDeepseek"), onClick: () => openSettingsAccount("deepseek") }, dsOk ? fmtBalanceMoney(total, balance.data?.currency) : "—"))
							: null,
						showDs && !dsOk && typeof balance?.error === "string" && balance.error !== ""
							? react.createElement("div", { className: "hud-git-summary" }, balance.error)
							: null,
						ocUsable && oc !== null && showOc
							? react.createElement(react.Fragment, null,
								react.createElement("div", { className: "hud-row hud-usage-row" },
									react.createElement(Icon, { name: "icon-opencode" }), react.createElement("span", { className: "hud-row-label" }, t("ocRolling")),
									react.createElement("span", { className: "hud-balance-value hud-click", title: t("valueOpenOpencode"), onClick: () => openSettingsAccount("opencode") }, fmtOcPercent(oc.rolling))),
								react.createElement("div", { className: "hud-row hud-usage-row" },
									react.createElement(Icon, { name: "icon-opencode" }), react.createElement("span", { className: "hud-row-label" }, t("ocWeekly")),
									react.createElement("span", { className: "hud-balance-value hud-click", title: t("valueOpenOpencode"), onClick: () => openSettingsAccount("opencode") }, fmtOcPercent(oc.weekly))),
								react.createElement("div", { className: "hud-row hud-usage-row" },
									react.createElement(Icon, { name: "icon-opencode" }), react.createElement("span", { className: "hud-row-label" }, t("ocMonthly")),
									react.createElement("span", { className: "hud-balance-value hud-click", title: t("valueOpenOpencode"), onClick: () => openSettingsAccount("opencode") }, fmtOcPercent(oc.monthly))))
							: null,
						codexUsable && showCodex
							? react.createElement(react.Fragment, null,
								codexFreeMode
									? react.createElement("div", { className: "hud-row hud-usage-row" },
										react.createElement(Icon, { name: "ChatGPT" }), react.createElement("span", { className: "hud-row-label" }, t("codexFreeQuota")),
										react.createElement("span", { className: "hud-balance-value hud-click", title: t("valueOpenCodex"), onClick: () => openSettingsAccount("codex") }, fmtCodexPercent(codexQuota?.free)))
									: react.createElement(react.Fragment, null,
										react.createElement("div", { className: "hud-row hud-usage-row" },
											react.createElement(Icon, { name: "ChatGPT" }), react.createElement("span", { className: "hud-row-label" }, t("codexFiveHour")),
											react.createElement("span", { className: "hud-balance-value hud-click", title: t("valueOpenCodex"), onClick: () => openSettingsAccount("codex") }, fmtCodexPercent(codexQuota?.fiveHour))),
										react.createElement("div", { className: "hud-row hud-usage-row" },
											react.createElement(Icon, { name: "ChatGPT" }), react.createElement("span", { className: "hud-row-label" }, t("codexWeekly")),
											react.createElement("span", { className: "hud-balance-value hud-click", title: t("valueOpenCodex"), onClick: () => openSettingsAccount("codex") }, fmtCodexPercent(codexQuota?.weekly)))),
								codexReserve.map((limit, index) => react.createElement("div", { className: "hud-row hud-usage-row", key: `${limit.id}-${index}` },
									react.createElement(Icon, { name: "ChatGPT" }),
									react.createElement("span", { className: "hud-row-label" }, limit.name === null
										? t("codexReserve")
										: interpolate(t("codexReserveNamed"), { name: limit.name })),
									react.createElement("span", { className: "hud-balance-value hud-click", title: t("valueOpenCodex"), onClick: () => openSettingsAccount("codex") }, fmtCodexPercent(limit.remainingPercent)))))
							: null,
						!dsOk && !ocUsable && !codexUsable
							? react.createElement("div", { className: "hud-git-summary" }, t("usageEmptyHint"))
							: null));
			}


			/**
			 * 新建会话页与刚创建会话的默认折叠集（false = 展开，true = 折叠）。
			 * 默认展开：上下文、任务、子智能体、侧边对话、计划清单、产物。
			 * 默认折叠：用量、Git、便笺和待办。
			 */
			function defaultFoldMap() {
				return { context: false, tasks: false, subagents: false, sidechat: false, plans: false, outputs: false, usage: true, git: true, note: true, todo: true };
			}

			/**
			 * 判定本次渲染是否属于「新一次新建页访问」。
			 * 上一次不是新建页、这一次是 → 说明刚进入新建页，返回 reset=true 让调用方丢弃旧快照。
			 * @param isNewPage 当前是否新建/空白会话页。
			 * @param wasNewPage 上一次渲染是否新建页（首次渲染传 null）。
			 * @param token 当前访问编号。
			 * @returns `{ token, reset }`。
			 */
			function nextNewPageVisit(isNewPage, wasNewPage, token) {
				if (isNewPage === true && wasNewPage !== true) return { token: token + 1, reset: true };
				return { token, reset: false };
			}

			/**
			 * 取新建页要展示的折叠集：同一次访问内沿用内存快照（面板重挂不丢改动），
			 * 其余情况（首次进入、重新进入、不在新建页）一律用默认集。
			 * @param isNewPage 当前是否新建/空白会话页。
			 * @param memory 模块级快照 `{ folds, epoch }`。
			 * @param token 当前访问世代。
			 */
			function pickNewPageFolds(isNewPage, memory, token) {
				if (isNewPage !== true || memory === null || memory === undefined || memory.epoch !== token) return defaultFoldMap();
				return normalizeFoldMap(memory.folds);
			}
			/**
			 * 推进一次阶段观测，返回推进后的访问世代。
			 * 与 `nextNewPageVisit` 同语义，但直接读写模块级状态，供面板渲染与切页订阅共用；
			 * 判成新一次访问时顺手清掉折叠快照。
			 * @param isNewPage 当前是否新建/空白会话页。
			 * @returns 当前访问世代。
			 */
			function advanceNewPageVisit(isNewPage) {
				const visit = nextNewPageVisit(isNewPage, newPagePhase, newPageEpoch);
				newPagePhase = isNewPage;
				if (visit.reset === true) newPageFoldsMemory = null;
				newPageEpoch = visit.token;
				return newPageEpoch;
			}
			/** 收敛一份折叠快照：缺字段/坏类型逐项回退默认值，永不抛错。 */
			function normalizeFoldMap(value) {
				const base = defaultFoldMap();
				if (value === null || typeof value !== "object" || Array.isArray(value)) return base;
				for (const key of FOLD_MODULE_KEYS) {
					if (typeof value[key] === "boolean") base[key] = value[key];
				}
				return base;
			}

			/**
			 * 读取按会话保存的折叠表：`{ sessions: { [sessionId]: FoldMap }, order: sessionId[] }`。
			 * 顺带删除 v0.21.1 的全局键（只清理、不迁移）；任何异常都回退空表。
			 */
			function readFoldsStore() {
				const empty = { sessions: {}, order: [] };
				try {
					globalThis.localStorage?.removeItem?.(FOLDS_STORAGE_KEY_LEGACY);
				} catch { /* 存储不可用仅内存 */ }
				let raw = null;
				try {
					raw = globalThis.localStorage?.getItem(FOLDS_STORAGE_KEY) ?? null;
				} catch { raw = null; }
				if (typeof raw !== "string" || raw === "") return empty;
				let parsed = null;
				try { parsed = JSON.parse(raw); } catch { return empty; }
				if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return empty;
				const sessions = {};
				const source = parsed.sessions !== null && typeof parsed.sessions === "object" && !Array.isArray(parsed.sessions) ? parsed.sessions : {};
				for (const key of Object.keys(source)) {
					if (key === "") continue;
					sessions[key] = normalizeFoldMap(source[key]);
				}
				const order = (Array.isArray(parsed.order) ? parsed.order : []).filter((id) => typeof id === "string" && id !== "" && sessions[id] !== undefined);
				for (const id of Object.keys(sessions)) {
					if (!order.includes(id)) order.push(id);
				}
				return trimFoldsStore({ sessions, order });
			}

			/** 只保留 LRU 末尾的最多 FOLDS_MAX_SESSIONS 个会话。 */
			function trimFoldsStore(store) {
				const sessions = store !== null && typeof store === "object" ? (store.sessions ?? {}) : {};
				const order = (store !== null && typeof store === "object" && Array.isArray(store.order) ? store.order : []).filter((id) => typeof id === "string" && sessions[id] !== undefined);
				const keep = order.slice(-FOLDS_MAX_SESSIONS);
				const trimmed = {};
				for (const id of keep) trimmed[id] = normalizeFoldMap(sessions[id]);
				return { sessions: trimmed, order: keep };
			}

			/** 写回折叠表；失败（隐私模式/配额满）时静默降级为内存态。 */
			function writeFoldsStore(store) {
				if (store === null || typeof store !== "object") return;
				try {
					globalThis.localStorage?.setItem?.(FOLDS_STORAGE_KEY, JSON.stringify(store));
				} catch { /* 存储不可用仅内存 */ }
			}

			/** 取某个会话的折叠快照：没有记录时用默认集（不写入）。 */
			function foldsForSession(store, sessionId) {
				if (store === null || typeof store !== "object" || typeof sessionId !== "string" || sessionId === "") return defaultFoldMap();
				const entry = store.sessions?.[sessionId];
				return entry === undefined ? defaultFoldMap() : normalizeFoldMap(entry);
			}

			/** 写入某个会话的一条折叠改动：顺带把该会话移到 LRU 末尾并按上限裁剪。 */
			function setFoldsForSession(store, sessionId, key, value) {
				const base = store !== null && typeof store === "object" ? store : { sessions: {}, order: [] };
				const sessions = { ...(base.sessions ?? {}) };
				const next = normalizeFoldMap(sessions[sessionId]);
				next[key] = value === true;
				sessions[sessionId] = next;
				const order = (Array.isArray(base.order) ? base.order : []).filter((id) => typeof id === "string" && id !== sessionId);
				order.push(sessionId);
				return trimFoldsStore({ sessions, order });
			}

			/** 给还没有记录的会话播种折叠快照（从新建会话页创建会话时用）。 */
			function seedFoldsForSession(store, sessionId, folds) {
				const base = store !== null && typeof store === "object" ? store : { sessions: {}, order: [] };
				const sessions = { ...(base.sessions ?? {}), [sessionId]: normalizeFoldMap(folds) };
				const order = (Array.isArray(base.order) ? base.order : []).filter((id) => typeof id === "string" && id !== sessionId);
				order.push(sessionId);
				return trimFoldsStore({ sessions, order });
			}

			// 跨面板卸载保留成功快照；账号按全局、Git 按目录、会话数据按会话隔离。
			const moduleSnapshots = new Map();
			function useModuleSnapshot(key, fallback) {
				const [local, setLocal] = react.useState(() => ({ key, value: moduleSnapshots.get(key) ?? fallback }));
				const setValue = react.useCallback((update) => {
					const previous = moduleSnapshots.get(key) ?? fallback;
					const value = typeof update === "function" ? update(previous) : update;
					moduleSnapshots.delete(key);
					moduleSnapshots.set(key, value);
					if (moduleSnapshots.size > 200) moduleSnapshots.delete(moduleSnapshots.keys().next().value);
					setLocal({ key, value });
				}, [key]);
				return [local.key === key ? local.value : (moduleSnapshots.get(key) ?? fallback), setValue];
			}
			// 同一路轮询串行执行，避免慢请求堆积和旧快照晚到覆盖新快照。
			function singleFlight(refresh) {
				let busy = false;
				return async () => {
					if (busy) return;
					busy = true;
					try { await refresh(); } finally { busy = false; }
				};
			}

			/**
			 * v0.20.1 修复：codex 不可用时，HUD 设置里置灰行下方红字原因的字典键。
			 * - missing：插件未安装/未启用（路由随插件卸载注销，请求得到 404）
			 * - unauthenticated：插件在、但未登录
			 * - 其余（额度接口/网络异常、尚未取到状态）：当前不可用
			 */
			function codexUsageReasonKey(state) {
				if (state?.reason === "missing") return "settingsUsageCodexMissing";
				if (state?.reason === "unauthenticated") return "settingsUsageCodexUnconfigured";
				return "settingsUsageCodexUnavailable";
			}

			/**
			 * v0.20.0：新建会话页「顶部 chrome 行」的下沿（纯函数）。
			 * 该页没有会话页眉，右上角只有一行固定控制（插件自己的悬浮「HUD面板」入口与右侧边栏按钮等），
			 * 它们都在 `HUD_FLOAT_INSET` 处、高 `HUD_FLOAT_SLOT_SIZE`。边栏样式要从这一行的下沿起算，
			 * 否则会沿用卡片样式的 52px 基线、在面板上方留下一条空隙。
			 * @param chromeTop Windows 原生标题栏占用的高度（其它平台为 0）。
			 */
			function hudChromeRowBottom(chromeTop) {
				return HUD_FLOAT_INSET + HUD_FLOAT_SLOT_SIZE + chromeTop;
			}
			/**
			 * v0.20.0：面板顶部位置（纯函数，便于单测与两种样式对照）。
			 * 卡片样式 = 页眉下沿 + 8px 间距（没有页眉时用 52px 基线，维持既有悬浮卡片位置）；
			 * 边栏样式 = 页眉下沿（不留间距）；没有页眉（新建会话页）时从顶部 chrome 行下沿起，做到通高无空隙。
			 * @param minimumTop 卡片样式的最小顶部（新建会话页基线）。
			 * @param headerBottom 会话页眉下沿；undefined/非有限数表示没有页眉。
			 * @param style 面板样式（"card" | "sidebar"）。
			 * @param chromeBottom 顶部 chrome 行下沿（边栏样式在没有页眉时使用）。
			 */
			function hudPanelTop(minimumTop, headerBottom, style, chromeBottom = minimumTop) {
				const hasHeader = typeof headerBottom === "number" && Number.isFinite(headerBottom);
				if (style === "sidebar") {
					const base = hasHeader ? headerBottom : chromeBottom;
					return Number.isFinite(base) ? Math.max(0, Math.round(base)) : minimumTop;
				}
				return hasHeader ? Math.max(minimumTop, Math.round(headerBottom + 8)) : minimumTop;
			}
			/**
			 * v0.20.0：面板左侧锚点（纯函数）。
			 * 卡片样式与会话区左缘留 8px；边栏样式直接贴会话区左缘，分隔线画在朝向正文的一侧。
			 * @param anchorLeft 未让位时的会话区左缘。
			 * @param style 面板样式（"card" | "sidebar"）。
			 * @param gap 卡片样式的侧距（默认 8px）。
			 */
			function hudPanelLeft(anchorLeft, style, gap = HUD_PANEL_GAP) {
				return Math.max(0, style === "sidebar" ? anchorLeft : anchorLeft + gap);
			}

			// —— 面板主体 ——
			function HudPanel({ useSessionPendingInteraction = useNoPendingInteraction, closing = false, overlayMode = false, renderFactorySlot }) {
				const activeLocale = useActiveLocale();
				const sessionsService = ctx.get("sessions");
				const sessionsStore = sessionsService?.list;
				const state = useSnapshot(sessionsStore, (s) => s, null);				const binding = useSnapshot(ctx.uiSession?.adapter?.current, (s) => s, null);
				const workspacesStore = ctx.get("workspaces")?.list;
				const workspaceItems = useSnapshot(workspacesStore, (s) => s.items, []);
				const environmentStore = ctx.get("workspaces")?.environments;
				const environments = useSnapshot(typeof environmentStore?.subscribe === "function" && typeof environmentStore.getSnapshot === "function"
					? environmentStore : undefined, rows => rows, []);
				// v0.18.1：会话置顶状态（宿主权威置顶集，决定菜单文案与名称右侧图钉）
				const pinnedSessionIds = useSnapshot(workspacesStore, (s) => s.pinnedSessionIds, []);
				// v0.18.1：宿主原生打开能力（决定「在 Finder 中显示」可用性与文案）
				const [hostDesktop, setHostDesktop] = react.useState(() => ({ available: false, fileManager: null }));
				react.useEffect(() => {
					let alive = true;
					readHostDesktop().then((info) => { if (alive) setHostDesktop(info); });
					return () => { alive = false; };
				}, []);
				const current = activeSessionId(binding, state);
				const summary = current === undefined ? undefined : state?.byId?.[current];
				// v0.26.0：当前会话官方时间线的活动任务源（无插件/无投影读面/无任务时为 null）。
				const timelineSource = useTimelineTasks(sessionsService, current);
				const taskTurn = useTaskTurn(sessionsService, current);
				// 旧宿主事件窗口缺失时，只采信当前运行阶段发起的查询，避免上一轮成功遮掉本轮中断。
				const taskRunRef = react.useRef(null);
				const running = summary?.running === true;
				if (taskRunRef.current?.sessionId !== current || taskRunRef.current?.running !== running) {
					taskRunRef.current = { sessionId: current, running };
				}
				const pending = useSessionPendingInteraction((snapshot) =>
					current === undefined ? undefined : snapshot?.get?.(current)
				);
				const [modules, usageDisp, updateSettings, moduleOrder, contextSettings, panelSettings, noteSettings, gitSettings, pinnedModule, outputsSettings, planSettings, commitAiSettings] = useHudModules();
				// v0.18.2：面板侧位（宿主设置优先；首帧/设置未就绪时用模块级缓存）。
				const panelSide = panelSettings !== null && panelSettings !== undefined && panelSettings.side !== undefined
					? (panelSettings.side === "left" ? "left" : "right")
					: getPanelSide();
				// v0.20.0：面板样式（card 圆角卡片 / sidebar 通高贴边边栏）；未知值回退 card。
				const panelStyle = panelSettings !== null && panelSettings !== undefined && PANEL_STYLES.includes(panelSettings.style)
					? panelSettings.style
					: getPanelStyle();
				// 新建会话页（无会话/空白会话）：面板无会话数据源，且便笺/待办改由工作区代理会话驱动
				const newSessionPage = isNewSessionPage(state, current);
				// 目标工作区：工作区级存储键 + git 模块与便笺「发送到对话」的代理会话
				const target = react.useMemo(() => resolveTargetWorkspace(state, workspaceItems, current), [state, workspaceItems, current]);
				const moduleSessionId = current ?? target.gitSessionId ?? "";
				// v0.27.11：Git 快照按会话实际工作目录（工作树内为工作树路径）缓存，避免复用主仓库挂载键。
				const gitKey = `git:${target.path ?? summary?.cwd ?? moduleSessionId}`;
				const [git, setGit] = useModuleSnapshot(gitKey, null);
				const gitRevision = react.useRef(0);
				// 切换主目录后可能还没有新会话。此时直接绑定已登记的工作区，不发送旧会话 ID。
				const gitWorkspaceId = current == null && target.workspacePath ? target.workspaceId : null;
				const gitScope = react.useMemo(() => ({
					sessionId: moduleSessionId, cwd: target.path ?? summary?.cwd ?? "",
					...(gitWorkspaceId ? { workspaceId: gitWorkspaceId } : {}),
				}), [moduleSessionId, target.path, summary?.cwd, gitWorkspaceId]);
				const activeGitScope = react.useRef(gitScope);
				activeGitScope.current = gitScope;
				// v0.22.1：上一次写入状态的快照指纹（内容去重，避免 5s 轮询触发整面板重渲染）。
				const gitSnapshotKeyRef = react.useRef("");
				// v0.21.7（issue #3 交互修正）：「是否已有快照」与「连续失败次数」用 ref 跟踪——
				// 不把 git 放进轮询 effect 依赖，避免每次快照更新都拆掉重建 5s 轮询。
				const gitSnapshotRef = react.useRef(false);
				const gitFailuresRef = react.useRef(0);
				// v0.21.7（issue #3）：git 轮询终态错误。仅在还没有任何快照时展示，
				// 避免网络抖动把已有数据闪成错误；拿到快照即清空。按 gitKey 记忆，切会话互不污染。
				const [gitError, setGitError] = useModuleSnapshot(`gitError:${gitKey}`, null);
				// 启停序号：每次点击 MCP 开关递增，用于丢弃切换前发出的旧轮询响应（防止开关回滚）。
				const mcpMutation = react.useRef(0);
				const [subagents, setSubagents] = useModuleSnapshot(`subagents:${current ?? ""}`, []);
				// v0.25.2：宿主权威跟踪的交接子代理 id；与子代理列表同一次轮询更新。
				const [handoffIds, setHandoffIds] = useModuleSnapshot(`handoff:${current ?? ""}`, []);
				// v0.25.2：点击「交接」后、宿主确认前的乐观标记，按发起请求时的会话 id 计数，
				// 这样切换会话不会误清另一个会话的交接标签；启动失败时由 settle 回滚。
				const [pendingHandoffs, setPendingHandoffs] = react.useState({});
				// v0.25.3：上下文模块点击「压缩」后的乐观请求计数，按发起请求的会话 id 记账。
				// 使用模块级快照，HUD 在请求期间关闭重开也不会丢掉标签；请求落定成对撤销。
				const [pendingCompactions, setPendingCompactions] = useModuleSnapshot("pendingCompactions", {});
				// 每个本客户端发起的压缩记住发起时的事件完成序号：观察到更新的
				// compaction/end 后，即使 HTTP 尚未落定也立即撤销乐观标签。
				const [pendingCompactionBaselines, setPendingCompactionBaselines] = useModuleSnapshot("pendingCompactionBaselines", {});
				// v0.25.3：宿主 session/failure 轮询下发的压缩态，仅在官方事件窗口不可用时降级使用。
				const [remoteSessionCompacting, setRemoteSessionCompacting] = useModuleSnapshot(`sessionCompacting:${current ?? ""}`, false);
				// v0.23.2：会话失败状态（宿主读最近一次 turn/end 的 error 原因；与 subagents 同 5s 轮询）。
				const [sessionFailure, setSessionFailure] = useModuleSnapshot(`sessionFailure:${current ?? ""}`, null);
				// v0.25.3：实时订阅当前会话事件窗口的压缩起止标记，覆盖官方 /compact 与上下文按钮两条入口。
				const sessionEventCompacting = useSessionEventCompacting(sessionsService, current ?? "");
				const [mcp, setMcp] = useModuleSnapshot("mcp", null);
				// v0.23.0：「插件」模块快照（profile 全局数据，与 MCP 同口径）。
				const pluginsMutation = react.useRef(0);
				// v0.25.1：活动状态出现时立即刷新一次计时快照，不等 5s 轮询。
				const sessionActivityRefreshRef = react.useRef(null);
				// v0.25.2：交接成功后可立即刷新一次子代理列表，并用请求序号丢弃更早的在途响应。
				const subagentsRefreshRef = react.useRef(null);
				const subagentsRequestSeq = react.useRef(0);
				const [pluginsState, setPluginsState] = useModuleSnapshot("plugins", null);
				const [plans, setPlans] = useModuleSnapshot(`plans:${current ?? ""}`, []);
				// v0.19.1：「产物」模块按会话保存快照（切会话重新拉取，避免显示上一会话的文件）
				const [outputs, setOutputs] = useModuleSnapshot(`outputs:${current ?? ""}`, null);
				// 余额模块：调 dsh-account-usage 同源路由（其 host 端有 30s 缓存）；
				// —— deepseek / opencode go 各自独立可用：
				//    deepseek：ok → 有数据；no-token → 未配置；404 → 插件未装。
				//    opencode：ok + keySource → 已配置（订阅中）；no-key → 未配置；
				//    unauthorized → 未订阅/订阅到期；其余失败 → 视为不可用。
				// 模块恒定可见（DeepSeek 行无数据时显示 —）；OpenCode Go / Codex 行按数据可用性渲染。
				// 余额来源：dsh-account-usage 路由 → 失败时回退到 host 的官方 deepseekAccount。
				// 刷新规则与 dsh-account-usage 一致：面板打开时立即 + 每 60s 轮询。
				// v0.20.1 修复：把三路 poller 注册到这里，供「打开 HUD 设置时立即刷新」
				// 使用——插件被停用后打开设置能马上看到正确的置灰态，不必等下一次 60s 轮询。
				const usageRefreshRef = react.useRef({ balance: null, opencode: null, codex: null });
				const [balance, setBalance] = useModuleSnapshot("balance", null);
				const [opencode, setOpencode] = useModuleSnapshot("opencode", null);
				const [codex, setCodex] = useModuleSnapshot("codex", null);
				react.useEffect(() => {
					let alive = true;
					/** 官方账户平台请求头需要的客户端标识（版本取自页面 boot manifest）。 */
					const clientMetadata = () => {
						let version = "";
						try { version = typeof globalThis.__DSH_BOOT__?.release?.version === "string" ? globalThis.__DSH_BOOT__.release.version : ""; } catch { /* 非浏览器环境无 boot manifest */ }
						let locale = "zh-CN";
						try { locale = ctx.locale?.getSnapshot?.().active ?? locale; } catch { /* 语言服务不可用时用默认 */ }
						return { version, locale, timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60 };
					};
					/** 未安装/未启用 dsh-account-usage 时，用 HUD host 的官方 deepseekAccount 余额兜底。 */
					const readHostAccountBalance = async () => {
						try {
							const body = await call("usage/account", clientMetadata());
							return body !== null && body.ok === true ? body : null;
						} catch { return null; }
					};
					const refreshBalance = async () => {
						let response;
						try {
							response = await fetch(`${hostBase()}${ACCOUNT_SUMMARY_URL}`);
						} catch {
							// 暂时请求失败时保留上次快照。
							return;
						}
						let body = null;
						if (response.status !== 404) {
							try { body = await response.json(); } catch { body = null; }
						}
						if (!alive) return;
						if (body !== null && body.ok === true) {
							setBalance({ available: true, data: body.balance ?? null, error: null });
							return;
						}
						// 无插件路由（404）、未配置 token 或路由失败：改用官方账户服务兜底，
						// 这样未安装 dsh-account-usage 时「用量」模块仍能显示 DeepSeek 余额。
						const hostBalance = await readHostAccountBalance();
						if (!alive) return;
						if (hostBalance !== null && hostBalance.available === true) {
							setBalance({ available: true, data: { toppedUp: hostBalance.toppedUp ?? null, granted: hostBalance.granted ?? null, currency: hostBalance.currency ?? null }, error: null });
							return;
						}
						if (body !== null && body.code === "no-token") {
							// 插件已装但未配置 DEEPSEEK_PLATFORM_TOKEN
							setBalance({ available: false, data: null, error: null });
						} else if (response.status === 404) {
							setBalance({ available: false, data: null, error: null });
						} else {
							setBalance(previous => ({ available: previous?.available === true, data: previous?.data ?? null, error: (body !== null && typeof body.message === "string" && body.message !== "") ? body.message : t("balanceLoadFailed") }));
						}
					};
					const refreshOpencode = async () => {
						let response;
						try {
							response = await fetch(`${hostBase()}${ACCOUNT_OPENCODE_URL}`);
						} catch {
							// 暂时请求失败时保留上次快照。
							return;
						}
						if (response.status === 404) { // 未安装 dsh-account-usage
							if (alive) setOpencode({ available: false, missing: true, usage: null });
							return;
						}
						let body = null;
						try { body = await response.json(); } catch { body = null; }
						if (!alive) return;
						// ok + keySource：已配置且订阅有效；no-key/unauthorized/其他失败 → 不可用
						const usable = body !== null && body.ok === true
							&& typeof body.keySource === "string" && body.keySource !== "";
						if (usable) setOpencode({ available: true, usage: body.usage ?? null });
						else if (body?.code === "no-key" || body?.code === "unauthorized") setOpencode({ available: false, missing: false, usage: null });
					};
					const pollBalance = singleFlight(refreshBalance);
					const pollOpencode = singleFlight(refreshOpencode);
					// 注册给「打开设置时立即刷新」（抽取式测试没有该变量，用 typeof 守卫）。
					if (typeof usageRefreshRef !== "undefined" && usageRefreshRef !== null) {
						usageRefreshRef.current.balance = pollBalance;
						usageRefreshRef.current.opencode = pollOpencode;
					}
					pollBalance(); pollOpencode();
					const timer = window.setInterval(() => { pollBalance(); pollOpencode(); }, 60000);
					return () => {
						alive = false;
						window.clearInterval(timer);
						// 只清理自己注册的函数，避免误删后续 effect 的注册。
						if (typeof usageRefreshRef !== "undefined" && usageRefreshRef !== null) {
							if (usageRefreshRef.current.balance === pollBalance) usageRefreshRef.current.balance = null;
							if (usageRefreshRef.current.opencode === pollOpencode) usageRefreshRef.current.opencode = null;
						}
					};
				}, []);
				react.useEffect(() => {
					let alive = true;
					// v0.20.1 修复：只有「已认证后额度（usage）接口失败」才降级保留上一次的展示模式
					// （订阅账号请求暂时失败仍显示 5h / 周两行、数值置 —，不会误切「免费额度」）。
					// 插件被停用时，它注册的 /api/codex-subscription/* 路由会随卸载注销，status 请求得到 404；
					// 这条路径必须直接置为不可用，否则「先有数据、再停用插件」会永远保留可展示状态。
					const emptyQuota = (mode = null) => ({ fiveHour: null, weekly: null, free: null, mode });
					/** 不可用：无条件写入（不参考上一次是否可用），并把原因分档写进 state。 */
					const markCodexUnavailable = (missing, reason) => {
						if (!alive) return;
						setCodex({ available: false, missing, reason, usage: null });
					};
					/** 降级：仅用于已认证后的额度请求失败，保留上一次的展示模式。 */
					const markCodexDegraded = () => {
						if (!alive) return;
						setCodex((previous) => previous?.available === true
							? { available: true, missing: false, reason: null, usage: emptyQuota(previous.usage?.mode ?? null), degraded: true }
							: { available: false, missing: false, reason: "unavailable", usage: null });
					};
					/** 路由缺失（插件未安装/未启用）时 transport 会抛 HTTP 404/410 或 unknown endpoint；这类错误按「插件不可用」处理。 */
					const looksMissingRoute = (error) => /HTTP 40(?:4|10)|not found|unknown (?:method|endpoint|route)|no such (?:method|endpoint|route)|unregistered/i
						.test(String(error instanceof Error ? error.message : error));
					const refreshCodex = async () => {
						const rpc = ctx.get("connection")?.rpc;
						if (rpc === undefined || typeof rpc.call !== "function") {
							markCodexUnavailable(true, "missing");
							return;
						}
						let status;
						try {
							status = await callCodexSubscription(rpc, "status", {});
						} catch (error) {
							// 插件停用 → 路由消失（missing）；其余传输失败按「当前不可用」。
							if (looksMissingRoute(error)) markCodexUnavailable(true, "missing");
							else markCodexUnavailable(false, "unavailable");
							return;
						}
						if (status?.ok !== true) {
							markCodexUnavailable(false, "unavailable");
							return;
						}
						if (status.value?.authenticated !== true) {
							markCodexUnavailable(false, "unauthenticated");
							return;
						}
						try {
							const response = await callCodexSubscription(rpc, "usage", { force: false });
							if (response?.ok !== true) throw new Error("Codex usage unavailable");
							if (alive) setCodex({ available: true, missing: false, reason: null, usage: {
								...selectCodexQuotaWindows(response.value),
								// Keep additional limits for the optional reserve rows; the
								// standard window projection alone discards this information.
								rateLimits: Array.isArray(response.value?.rateLimits) ? response.value.rateLimits : [],
							}, degraded: false });
						} catch {
							markCodexDegraded();
						}
					};
					const pollCodex = singleFlight(refreshCodex);
					// 供「打开 HUD 设置时立即刷新」使用；按代码片段抽取 effect 的测试里没有该变量，用 typeof 守卫。
					if (typeof usageRefreshRef !== "undefined" && usageRefreshRef !== null) usageRefreshRef.current.codex = pollCodex;
					pollCodex();
					const timer = window.setInterval(pollCodex, 60000);
					return () => {
						alive = false;
						window.clearInterval(timer);
						// 清理注册：只清掉自己注册的那个函数，避免误删新 effect 的注册。
						if (typeof usageRefreshRef !== "undefined" && usageRefreshRef !== null && usageRefreshRef.current.codex === pollCodex) usageRefreshRef.current.codex = null;
					};
				}, []);
				/**
				 * v0.20.1 修复：打开 HUD 设置时立即刷新三路用量。
				 * 插件启停是在插件管理页完成的，HUD 只能靠轮询感知；打开设置这一动作是最自然的
				 * 「用户正在看用量设置」时刻，先刷新再打开弹窗，避免显示上一次的可用状态。
				 */
				const refreshUsageNow = react.useCallback(() => {
					const refresh = usageRefreshRef.current;
					refresh.balance?.();
					refresh.opencode?.();
					refresh.codex?.();
				}, []);
				// v0.21.2：折叠状态按会话保存——会话页各存各的；新建会话页用内存态。
				// v0.21.2 修复：新建页常常绑定一个「空白会话」，旧实现只在「主视图没有会话」时
				// 重置，导致重新进入新建页仍沿用上次的状态。现在按「访问世代」判定：
				// 世代由切页订阅与面板渲染共同推进（面板没挂载也看得到会话页→新建页那一跳），
				// 世代一变就作废旧快照、立刻回默认；同一次访问内重挂仍沿用改动。
				const epoch = advanceNewPageVisit(newSessionPage);
				const [foldsStore, setFoldsStore] = react.useState(readFoldsStore);
				// 新建页折叠状态与「访问世代」绑定：世代变了（重新进入新建页）就立刻回默认。
				// 只判定挂载不够——面板在切页时可能一直不重挂，旧 state 会一直留着；
				// 这里用渲染期纠正（React 允许在渲染中按新 props 调整 state），界面不会先闪一下旧状态。
				const [newPageState, setNewPageState] = react.useState(() => ({
					epoch,
					folds: pickNewPageFolds(newSessionPage, newPageFoldsMemory, epoch),
				}));
				if (newPageState.epoch !== epoch) {
					setNewPageState({ epoch, folds: defaultFoldMap() });
				}
				const newPageFolds = newPageState.epoch === epoch ? newPageState.folds : defaultFoldMap();
				// 变更即写 localStorage；写的是整张按会话的表（含 LRU 顺序）。
				react.useEffect(() => {
					writeFoldsStore(foldsStore);
				}, [foldsStore]);
				// 当前会话的折叠快照：没有记录时用默认集（不落盘，直到用户真正改动）。
				const sessionFolds = typeof current === "string" && current !== "" ? foldsForSession(foldsStore, current) : defaultFoldMap();
				const folds = newSessionPage ? newPageFolds : sessionFolds;
				/** 折叠改动入口：新建页只改内存；会话页写该会话并做 LRU。 */
				const setFoldValue = react.useCallback((key, value) => {
					if (newSessionPage) {
						setNewPageState((prev) => ({
							epoch,
							folds: { ...(prev.epoch === epoch ? prev.folds : defaultFoldMap()), [key]: value === true },
						}));
						return;
					}
					if (typeof current !== "string" || current === "") return;
					setFoldsStore((prev) => setFoldsForSession(prev, current, key, value));
				}, [newSessionPage, current]);
				// 同一次访问内同步到模块级内存：面板重挂（关开 HUD、右侧栏互斥）后改动不丢。
				react.useEffect(() => {
					if (!newSessionPage) return;
					newPageFoldsMemory = { folds: newPageFolds, epoch };
				}, [newSessionPage, newPageFolds]);
				// 面板在「会话页」卸载时清掉快照：说明这次新建页访问已经结束。
				// 面板可能在切页过程中一直卸载，只靠渲染期的 SESSION→NEW 判定看不到中间那一跳。
				react.useEffect(() => () => {
					if (!newSessionPage) newPageFoldsMemory = null;
				}, [newSessionPage]);

				// 空白会话发出第一条消息后不再算「新建页」：把当时的折叠状态播种给该会话。
				const prevNewPageRef = react.useRef(newSessionPage);
				react.useEffect(() => {
					const wasNewPage = prevNewPageRef.current;
					prevNewPageRef.current = newSessionPage;
					if (wasNewPage !== true || newSessionPage) return;
					if (typeof current !== "string" || current === "") return;
					const snapshot = normalizeFoldMap(newPageFolds);
					setFoldsStore((prev) => (prev.sessions?.[current] === undefined ? seedFoldsForSession(prev, current, snapshot) : prev));
					newPageFoldsMemory = null;
				}, [current, newSessionPage, newPageFolds]);
				// v0.20.0：首帧顶部按样式起算——边栏样式从顶部 chrome 行下沿起（新建会话页才会用到），
				// 卡片样式仍用 52px 基线；有页眉的会话页由几何 effect 覆盖成页眉下沿。
				const [top, setTop] = react.useState(() => (panelStyle === "sidebar"
					? hudChromeRowBottom(hudChromeTop())
					: HUD_NEW_SESSION_TOP + hudChromeTop()));
				const [limitH, setLimitH] = react.useState(null); // 高度上限（≤ 视口内，留 8px 底部边距）
				// v0.18.2：左侧面板的水平锚点（会话区左缘 + 8px，由几何 effect 测量并缓存）。
				const [left, setLeft] = react.useState(() => lastPanelLeft);
				// v0.24.2：面板贴会话区右缘，右侧栏展开时自动左移，避免压住侧栏。
				const [rightGap, setRightGap] = react.useState(HUD_PANEL_GAP);
				const bodyRef = react.useRef(null);
				// v0.21.2：置顶区是独立滚动容器，标题吸附检测要一并覆盖它。
				const pinRef = react.useRef(null);
				// A 方案：卡片样式与官方会话面板一致的 160ms 进退场（Web Animations，不改全局样式表）。
				const panelRef = react.useRef(null);
				react.useEffect(() => {
					if (panelStyle !== "card") return undefined;
					const node = panelRef.current;
					if (node === null || typeof node.animate !== "function") return undefined;
					const anim = node.animate(
						[{ opacity: 0, transform: "translateX(8px)" }, { opacity: 1, transform: "none" }],
						{ duration: HUD_PANEL_ANIM_MS, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
					);
					return () => { anim.cancel(); };
				}, [panelStyle]);
				react.useEffect(() => {
					// 卡片与边栏共用同一退场动画：面板淡出右移 8px，正文预留同步复位（官方 160ms 曲线）。
					if (!closing) return undefined;
					const node = panelRef.current;
					if (node === null || typeof node.animate !== "function") return undefined;
					const anim = node.animate(
						[{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(8px)" }],
						{ duration: HUD_PANEL_ANIM_MS, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" },
					);
					// 退场中恢复展开会复用节点，须取消动画，清除 fill 留下的透明状态。
					return () => { anim.cancel(); };
				}, [closing]);
				// 布局推挤：可见时写自有变量；卸载（收起/侧栏展开）→ 归零，同一提交内完成。
				useLayoutEffect(() => {
					document.documentElement.style.setProperty("--dsh-awesome-hud-width", `${PANEL_WIDTH}px`);
					return () => document.documentElement.style.setProperty("--dsh-awesome-hud-width", "0px");
				}, []);

				// 面板定位：顶部 = 会话头部（header 元素）底部 + 8px；
				// 高度上限 = 输入框底部 - 面板顶（面板撑满时底部与输入框底部平齐）。
				// rc.1 的标题栏与正文位于同一个会话根节点。HUD 仅收窄标题栏下方的
				// 正文容器，并同步覆盖其内容宽度变量，避免移动宿主标题栏操作按钮。
				// 侧栏展开时面板会卸载，这里用 layout effect 保证留白在同一次提交内清除。
				// A 方案（v0.24.0）：让位改为「向宿主声明预留」——
				// 只写 --dsh-chat-end-reserve，由 ConversationRoot 的 scrollBody 自行 pad 并移动正文/输入框；
				// 不再改写 margin 与 --dsh-chat-content-width，避免把官方面板的停靠探针挤成 0（官方浮层化或自动收起）。
				// 预留增减与面板开合共用官方 160ms 曲线：过渡写在 scrollBody 的内联 transition 上（官方由 :has 规则提供同一效果）。
				useLayoutEffect(() => {
					// 宿主只提供 inline-end（右侧）预留；左侧面板仍用 margin 让位（不覆写内容宽度，官方探针不受影响）。
					const overlay = overlayMode === true;
					const useReserve = panelSide !== "left";
					const pushStyle = panelStyle;
					// 预留 = 面板宽 + 面板侧距 + 40px 呼吸间距（对齐官方 --panel-clear），正文不贴面板。
					const reservePx = hudPanelReserveWidth(panelStyle);
					const reserveValue = `${reservePx}px`;
					/** v0.25.3：右侧 HUD 的宽度守卫挂在根节点上，宿主重建正文节点后仍自动生效。 */
					const applyWidthGuard = () => {
						if (!useReserve || overlay) return;
						const root = typeof document === "undefined" ? null : document.documentElement;
						if (root === null || root === undefined || typeof root.setAttribute !== "function") return;
						root.setAttribute(HUD_WIDTH_GUARD_ATTR, pushStyle);
					};
					/** 只移除本面板实例写入的守卫属性，避免切侧位/切样式时误清其它实例。 */
					const clearWidthGuard = () => {
						const root = typeof document === "undefined" ? null : document.documentElement;
						if (root === null || root === undefined || typeof root.getAttribute !== "function" || typeof root.removeAttribute !== "function") return;
						if (root.getAttribute(HUD_WIDTH_GUARD_ATTR) !== pushStyle) return;
						root.removeAttribute(HUD_WIDTH_GUARD_ATTR);
					};
					const readScroll = () => document.querySelector("[data-conversation-scroll]");
					const applyReserve = (body, scroll) => {
						if (body === null || body === undefined) return;
							// 先登记首次原值再改写；宿主或官方面板已经写过的值不会被覆盖记录。
						rememberInlineOriginal(body, "--dsh-chat-end-reserve");
						body.style.setProperty("--dsh-chat-end-reserve", reserveValue);
						if (scroll !== null && scroll !== undefined) {
							scroll.style.setProperty("transition", "padding-inline-end 160ms cubic-bezier(0.4, 0, 0.2, 1)");
						}
					};
					// 左侧镜像：只收左缘，不动内容宽度变量（避免影响官方停靠探针）。
					const applyLeftMargin = (body) => {
						if (body === null || body === undefined) return;
						rememberInlineOriginal(body, "margin-left");
						body.style.setProperty("margin-left", `${PANEL_WIDTH}px`);
					};
					let scrollEl = readScroll();
					let conversationBody = resolveConversationBody(scrollEl);
					let released = false;
					// 窄窗口浮层：不让位（不写预留、不动 margin），面板直接盖在内容上。
					if (!overlay) {
						if (useReserve) {
							applyReserve(conversationBody, scrollEl);
							applyWidthGuard();
						}
						else applyLeftMargin(conversationBody);
					}
					// 宿主重建正文节点（切会话、整页重渲染）后，把预留补写到新节点。
					let frame = null;
					const reconcile = () => {
						if (frame !== null) return;
						frame = window.requestAnimationFrame(() => {
							frame = null;
							scrollEl = readScroll();
							conversationBody = resolveConversationBody(scrollEl);
							if (!released && !overlay) {
								if (useReserve) {
									applyReserve(conversationBody, scrollEl);
									applyWidthGuard();
								}
								else applyLeftMargin(conversationBody);
							}
						});
					};
					const domObserver = typeof MutationObserver === "undefined" ? null : new MutationObserver(reconcile);
					domObserver?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
					// 官方开关 pointerdown 的同步释放：先撤预留，官方停靠探针立即看到空间；卡片退场动画由面板自身承担。
					const release = () => {
						if (released) return;
						released = true;
						// 先撤右侧宽度守卫，再撤预留，保证官方停靠探针看到的是宿主原始宽度。
						clearWidthGuard();
						// 释放前补写过渡：节点被宿主重建后内联 transition 会丢失，补上才能平滑复位。
						if (scrollEl !== null && scrollEl !== undefined) {
							scrollEl.style.setProperty("transition", "padding-inline-end 160ms cubic-bezier(0.4, 0, 0.2, 1)");
						}
						// 官方会话面板正占用这份预留时不要复原：复原会把 348px 一起抹掉，官方随即失去停靠空间。
						// 扫描释放：宿主可能已经重建过正文节点，只按引用复原会把旧让位留在新节点上。
						releaseInlinePushOwned("--dsh-chat-end-reserve", reserveValue, undefined, conversationBody);
					};
					hudLayoutRelease = release;
					// 左缘还原与预留共用同一释放入口。
					const releaseLeft = () => {
						// 扫描释放：宿主重建节点后旧引用失效，按引用复原会把左让位永久留下。
						releaseInlinePushOwned("margin-left", `${PANEL_WIDTH}px`, undefined, conversationBody);
					};
					const releaseAll = useReserve ? release : () => { release(); releaseLeft(); };
					hudLayoutRelease = releaseAll;
					// 几何定位（A 方案只换让位实现，不改面板定位）：顶部跟会话页眉、限高跟输入框、左侧贴会话区左缘。
					const headerEl = document.querySelector("[data-conversation-header-corner]")?.closest("header")
						?? document.querySelector('[data-slot="conversation.session.header"]')?.closest("header")
						?? null;
					const composerEl = document.querySelector('[data-slot="conversation.composer.bar"]')
						?? document.querySelector('[data-slot="conversation.composer"]');
					const conversationRoot = resolveConversationRoot();
					const updateGeometry = () => {
						const headRect = headerEl?.getBoundingClientRect();
						const compRect = composerEl?.getBoundingClientRect?.();
						const minimumTop = HUD_NEW_SESSION_TOP + hudChromeTop();
						const nextTop = hudPanelTop(minimumTop, headRect?.bottom, pushStyle, hudChromeRowBottom(hudChromeTop()));
						setTop(nextTop);
						if (pushStyle !== "sidebar") {
							// 保持与历史一致：能取到输入框 rect 时底部停在输入框上沿，取不到则用视口高度。
							const vhLimit = Math.max(120, Math.round(window.innerHeight - nextTop - 8));
							if (compRect !== undefined && compRect.bottom > nextTop + 120) {
								setLimitH(Math.min(Math.round(compRect.bottom - nextTop), vhLimit));
							} else {
								setLimitH(vhLimit);
							}
						}
						const anchorLeft = conversationLeftEdge(conversationRoot ?? headerEl);
						if (anchorLeft !== null) {
							lastPanelLeft = hudPanelLeft(anchorLeft, pushStyle);
							setLeft(lastPanelLeft);
						}
						// 右侧锚点：会话区（[data-phase]）右缘距窗口的间隙。右侧栏展开时该值变大，
						// 面板随之左移，不再覆盖在侧栏上；窗口缩放同样会经 ResizeObserver 重算。
						const frameRect = (conversationRoot ?? headerEl)?.getBoundingClientRect?.();
						if (frameRect !== undefined && frameRect.width > 0) {
							setRightGap(Math.max(HUD_PANEL_GAP, Math.round(window.innerWidth - frameRect.right) + HUD_PANEL_GAP));
						}
					};
					updateGeometry();
					const geoObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateGeometry);
					if (composerEl !== null) geoObserver?.observe(composerEl);
					if (conversationBody !== null) geoObserver?.observe(conversationBody);
					window.addEventListener("resize", updateGeometry);
					const settleTimers = [
						window.setTimeout(updateGeometry, 350),
						window.setTimeout(updateGeometry, 900),
					];
					// 关闭动画期间重新打开：把预留重新声明回来（官方在同一时序里撤销/恢复请求）。
					hudLayoutReapply = () => {
						if (!released) return;
						released = false;
						if (overlay) return;
						if (useReserve) {
							applyReserve(conversationBody, scrollEl);
							applyWidthGuard();
						}
						else applyLeftMargin(conversationBody);
					};
					return () => {
						if (hudLayoutRelease === releaseAll) hudLayoutRelease = null;
						if (hudLayoutReapply !== null) hudLayoutReapply = null;
						domObserver?.disconnect();
						if (frame !== null) window.cancelAnimationFrame(frame);
						geoObserver?.disconnect();
						window.removeEventListener("resize", updateGeometry);
						for (const timer of settleTimers) window.clearTimeout(timer);
						clearWidthGuard();
						// 卸载清理同样按值扫描：节点被重建时也要把让位释放干净。
						releaseInlinePushOwned("--dsh-chat-end-reserve", reserveValue, undefined, conversationBody);
						releaseInlinePushOwned("margin-left", `${PANEL_WIDTH}px`, undefined, conversationBody);
						if (scrollEl !== null && scrollEl !== undefined) scrollEl.style.removeProperty("transition");
					};
				}, [current, panelSide, panelStyle, overlayMode]);

				const sessionId = current ?? "";
				// MCP 是 profile 全局数据，独立刷新；即使新建页没有任何会话或工作区也能查询与启停。
				react.useEffect(() => {
					let alive = true;
					const refreshMcp = singleFlight(async () => {
						const revision = mcpMutation.current;
						try {
							// v0.25.0：带上界面语言，宿主据此本地化官方连接器的显示名。
							let language = "en";
							try { language = ctx.locale?.getSnapshot?.().active ?? language; } catch { /* 语言服务不可用时用英文 */ }
							const body = await call("mcp", { language });
							// 请求期间发生过启停：该响应的状态已过时，应用它会覆盖刚生效的开关。
							if (alive && revision === mcpMutation.current) setMcp(body);
						} catch { /* 保留上次成功数据，避免暂时离线被误显示为无 MCP。 */ }
					});
					refreshMcp();
					const timer = window.setInterval(refreshMcp, 5000);
					return () => { alive = false; window.clearInterval(timer); };
				}, []);
				// 面板开启后定期读取异常状态；宿主的启动更新检查仍在进行时，加快读取结果。
				react.useEffect(() => {
					let alive = true;
					let followup = null;
					const refreshPlugins = singleFlight(async () => {
						const revision = pluginsMutation.current;
						let language = "en";
						try { language = ctx.locale?.getSnapshot?.().active ?? language; } catch { /* 语言服务不可用时用英文 */ }
						try {
							const body = await call("plugins", { language });
							if (!alive) return;
							if (revision === pluginsMutation.current) setPluginsState(body);
							if (followup !== null) window.clearTimeout(followup);
							followup = body.checking === true ? window.setTimeout(() => {
								followup = null;
							refreshPlugins();
							}, 1500) : null;
						} catch { /* 保留上次成功数据 */ }
					});
					refreshPlugins();
					const interval = window.setInterval(refreshPlugins, 5000);
					return () => { alive = false; window.clearInterval(interval); if (followup !== null) window.clearTimeout(followup); };
				}, []);
				// git / 子代理 / 计划：面板打开时轮询（5s），切会话立即刷新。
				// 新建会话页只轮询目标工作区代理会话的 git，其余会话级模块该页不展示。
				react.useEffect(() => {
					// v0.21.7（issue #3 交互修正）：进入/切换会话一律从「加载态」开始——
					// 清掉上一轮运行的错误缓存与失败计数，错误只在本次运行内连续失败后重新出现。
					gitSnapshotRef.current = false;
					gitFailuresRef.current = 0;
					// v0.22.2：切到新的 gitKey 后，首拍指纹可能恰好与上一视图相同（例如两个空仓库都叫 main）。
					// 不清空指纹会让去重把这一拍当成「未变化」跳过，新 key 拿不到快照，模块一直停在加载态。
					gitSnapshotKeyRef.current = "";
					setGitError(null);
					let alive = true;
					// 避免慢请求跨越 5 秒间隔时叠加轮询，旧响应不能覆盖新快照。
					const refreshGit = singleFlight(async () => {
						const revision = gitRevision.current;
						try {
							const body = await call("git", gitScope);
							// v0.22.1：内容未变不写状态——5s 轮询下大多数轮次快照完全相同。
							if (!alive || revision !== gitRevision.current) return;
							const snapshotKey = gitSnapshotKeyOf(body);
							if (snapshotKey !== gitSnapshotKeyRef.current) {
								gitSnapshotKeyRef.current = snapshotKey;
								setGit(body);
							}
							// v0.21.7（issue #3）：成功即清终态错误与失败计数
							gitSnapshotRef.current = true;
							gitFailuresRef.current = 0;
							if (alive) setGitError(null);
						} catch (error) {
							if (!alive || revision !== gitRevision.current) return;
							// 会话缺失允许多一次重试。旧宿主未返回错误码时按消息识别。
							const missing = error?.code === "missing-session" || /找不到会话|not a live session/i.test(String(error?.message ?? ""));
							gitFailuresRef.current += 1;
							const limit = missing ? 3 : 2;
							if (gitFailuresRef.current >= limit && gitSnapshotRef.current !== true) setGitError(error);
						}
					});
					if (newSessionPage) {
						setSubagents([]);
						setPlans([]);
						setOutputs(null);
						if (moduleSessionId === "" && !gitWorkspaceId) { setGit(null); return undefined; }
						refreshGit();
						const timer = window.setInterval(refreshGit, 5000);
						return () => { alive = false; window.clearInterval(timer); };
					}
					if (sessionId === "") {
						setGit(null);
						gitSnapshotKeyRef.current = "";
						setSubagents([]);
						if (typeof setHandoffIds === "function") setHandoffIds([]);
						setPlans([]);
						if (typeof subagentsRefreshRef !== "undefined") subagentsRefreshRef.current = null;
						if (typeof subagentsRequestSeq !== "undefined") subagentsRequestSeq.current += 1;
						return undefined;
					}
					const refreshSubagents = async () => {
						// v0.25.2：请求序号防止启动交接前发出的旧轮询晚到，把刚写入的 handoffIds 覆盖为空。
						const seq = typeof subagentsRequestSeq !== "undefined" ? (subagentsRequestSeq.current += 1) : 0;
						try {
							const body = await call("subagents", { sessionId });
							if (!alive) return;
							if (typeof subagentsRequestSeq !== "undefined" && seq !== subagentsRequestSeq.current) return;
							setSubagents(body.entries ?? []);
							// 旧宿主没有 handoffSubagentIds 时保留现有本地快照，实现降级兼容。
							if (Array.isArray(body.handoffSubagentIds) && typeof setHandoffIds === "function") {
								setHandoffIds(body.handoffSubagentIds.filter((id) => typeof id === "string" && id !== ""));
							}
						} catch { /* 保留上次成功数据。 */ }
					};
					const refreshPlans = async () => {
						try {
							const body = await call("plans", { sessionId });
							if (alive) setPlans(Array.isArray(body.plans) ? body.plans : []);
						} catch { /* 保留上次成功数据。 */ }
					};
					// v0.23.0：手动添加成功后先乐观插入列表顶部，点完立即能看到；随后的拉取按 path 去重校准。
					const applyOutputOptimistic = (entry) => {
						setOutputs(prev => withOptimisticOutput(prev, entry));
					};
					// v0.23.0：请求序号——并发/过期响应直接丢弃，避免 5s 轮询的旧快照覆盖刚插入的手动条目。
					let outputsRequestSeq = 0;
					// v0.19.1：「产物」模块的数据刷新。
					// v0.19.2：没有产物（含旧宿主能力不可用）时模块整体隐藏，
					// 因此这里只维护列表快照，不再区分「空」与「不可用」两种展示。
					const refreshOutputs = async (optimistic = null) => {
						if (optimistic !== null) applyOutputOptimistic(optimistic);
						const seq = ++outputsRequestSeq;
						try {
							// v0.23.0：手动条目与本会话删除记录只存在浏览器，按会话读出来交给宿主收敛。
							// 本地存的是「路径→时间戳」对象表；宿主入参约定为 [{ path, addedAt }] 数组。
							const manualRecord = outputScopeRecord(OUTPUT_MANUAL_KEY, sessionId);
							const hidden = outputScopeRecord(OUTPUT_HIDDEN_KEY, sessionId);
							const manual = Object.entries(manualRecord).map(([path, addedAt]) => ({ path, addedAt }));
							const body = await call("outputs", { sessionId, manual, hidden });
							if (!alive || seq !== outputsRequestSeq) return;
							// v0.23.1：分支会话沿用来源会话的手动添加/删除记录——先复制记录，再立即用新记录重拉。
							const forkSource = typeof body.forkSource === "string" && body.forkSource !== "" ? body.forkSource : null;
							if (forkSource !== null && inheritOutputScope(forkSource, sessionId)) {
								void refreshOutputs();
								return;
							}
							setOutputs({
								limit: body.limit,
								truncated: body.truncated === true,
								files: Array.isArray(body.files) ? body.files : [],
								// v0.23.0：模块头的「+」入口与手动条数。
								manualAdd: body.manualAdd === true,
								manualCount: Number.isSafeInteger(body.manualCount) ? body.manualCount : manual.length,
							});
							// v0.23.0：自动条目消失后宿主回报 missing 的手动条目，清掉本地记录避免越攒越多。
							if (Array.isArray(body.missing) && body.missing.length > 0) {
								const next = { ...outputScopeRecord(OUTPUT_MANUAL_KEY, sessionId) };
								let dirty = false;
								for (const path of body.missing) {
									if (typeof path !== "string" || next[path] === undefined || next[path] !== manualRecord[path]) continue;
									delete next[path];
									dirty = true;
								}
								if (dirty) writeOutputScopeRecord(OUTPUT_MANUAL_KEY, sessionId, next);
							}
							// v0.23.0：文件在本会话被删除后又出现——清掉旧隐藏记录，之后按正常条目展示。
							if (Array.isArray(body.revived) && body.revived.length > 0) {
								const next = { ...outputScopeRecord(OUTPUT_HIDDEN_KEY, sessionId) };
								let dirty = false;
								for (const path of body.revived) {
									if (typeof path !== "string" || next[path] === undefined || next[path] !== hidden[path]) continue;
									delete next[path];
									dirty = true;
								}
								if (dirty) writeOutputScopeRecord(OUTPUT_HIDDEN_KEY, sessionId, next);
							}
						} catch (error) {
							if (!alive || seq !== outputsRequestSeq) return;
							const code = error?.code;
							const unsupported = code === "unsupported" || code === 404 || code === 405;
							// 旧宿主没有 outputs 路由：标记 unsupported，手动添加开关打开时也不显示空模块。
							if (unsupported) setOutputs({ limit: 10, truncated: false, files: [],								manualAdd: false, manualCount: 0, unsupported: true });
							// 其它失败（网络/服务抖动）保留上次成功列表。
						}
					};
					// v0.25.1：会话轮询除失败态外还带回最近回合起点，供状态标签实时计时。
					const refreshSessionFailure = singleFlight(async () => {
						const taskRun = taskRunRef.current;
						try {
							const body = await call("session/failure", { sessionId });
							if (alive) {
								setSessionFailure({
									...sessionActivitySnapshotOf(body, Date.now()), taskRun,
									turnEndReason: body?.turnEndReason, turnStartedAt: body?.turnStartedAt,
								});
								// v0.25.3：旧宿主没有实时事件窗口能力时，用现有 5 秒轮询兜底恢复压缩态。
								setRemoteSessionCompacting(body?.compacting === true);
							}
						} catch { /* 旧宿主没有该接口：保持空状态，不显示失败标签。 */ }
					});
					const polls = [refreshGit, refreshSubagents, refreshPlans, refreshSessionFailure];
					sessionActivityRefreshRef.current = refreshSessionFailure;
					if (typeof subagentsRefreshRef !== "undefined") subagentsRefreshRef.current = refreshSubagents;
					const refresh = () => {
						polls.forEach(poll => { poll(); });
						// 产物不再套 singleFlight：序号守卫会丢弃过期响应，添加后必须能发出新请求。
						void refreshOutputs();
					};
					// v0.23.0：把本实例的刷新/乐观插入回调注册到全局集合。
					// 设置保存、手动添加/移除都会通知这里立即重拉（不再依赖单槽 current 钩子）。
					const refreshOutputsWithOptimistic = (entry = null) => { void refreshOutputs(entry); };
					outputsRefreshHooks.add(refreshOutputsWithOptimistic);
					// v0.21.7（issue #3 交互修正）：快照有无用 ref 跟踪，git 不再进依赖——
					// 避免快照更新拆掉重建轮询，切会话/重启后保持稳定的 5s 节奏。
					refresh();
					const timer = window.setInterval(refresh, 5000);
					return () => {
						alive = false;
						window.clearInterval(timer);
						// 卸载后注销回调，避免通知打到已销毁的组件上（其它实例的注册不受影响）。
						outputsRefreshHooks.delete(refreshOutputsWithOptimistic);
						if (sessionActivityRefreshRef.current === refreshSessionFailure) sessionActivityRefreshRef.current = null;
						if (typeof subagentsRefreshRef !== "undefined" && subagentsRefreshRef.current === refreshSubagents) subagentsRefreshRef.current = null;
					};
				}, [sessionId, gitKey, moduleSessionId, newSessionPage, gitScope]);

				// 切换会话：若面板滚动区已滚动过（不在顶层），复位滚动到顶部
				react.useEffect(() => {
					const el = bodyRef.current;
					if (el !== null && el.scrollTop > 0) el.scrollTop = 0;
				}, [sessionId]);

				/**
				 * v0.21.0：模块标题吸附态检测。
				 * 标题本身用 position:sticky 固定在滚动区顶部（会话/上下文固定区下方），
				 * 并始终铺设不透明底色，避免快速滚动时内容透出标题造成重叠；
				 * data-stuck=true 仅在被固定区遮住时写出，用来显示标题上沿的分割线。
				 */
				react.useEffect(() => {
					// v0.21.2：滚动区与置顶区各自独立滚动，两处标题都要吸附。
					const containers = [bodyRef.current, pinRef.current].filter((el) => el !== null && el !== undefined
						&& typeof el.addEventListener === "function" && typeof el.getBoundingClientRect === "function");
					if (containers.length === 0) return undefined;
					let frame = 0;
					const sync = () => {
						frame = 0;
						for (const body of containers) {
							const bodyTop = body.getBoundingClientRect().top;
							const scrolled = Number(body.scrollTop) > 0;
							for (const section of Array.from(body.children ?? [])) {
								if (section === null || typeof section !== "object" || section.classList?.contains?.("hud-section") !== true) continue;
								const head = section.querySelector?.(":scope > .hud-module-head");
								if (head === null || head === undefined) continue;
								const headTop = head.getBoundingClientRect().top;
								const sectionBottom = section.getBoundingClientRect().bottom;
								const stuck = scrolled && headTop <= bodyTop + 1 && sectionBottom > bodyTop + 2;
								if (stuck) head.setAttribute("data-stuck", "true");
								else head.removeAttribute("data-stuck");
							}
						}
					};
					const schedule = () => {
						if (frame !== 0) return;
						const raf = globalThis.requestAnimationFrame;
						if (typeof raf === "function") frame = raf(sync);
						else frame = globalThis.setTimeout?.(sync, 16) ?? 0;
					};
					for (const body of containers) body.addEventListener("scroll", schedule, { passive: true });
					sync();
					const ResizeObserverCtor = globalThis.ResizeObserver;
					const observer = typeof ResizeObserverCtor === "function" ? new ResizeObserverCtor(schedule) : null;
					for (const body of containers) observer?.observe?.(body);
					return () => {
						for (const body of containers) body.removeEventListener("scroll", schedule);
						observer?.disconnect?.();
						if (frame !== 0) {
							globalThis.cancelAnimationFrame?.(frame);
							globalThis.clearTimeout?.(frame);
						}
					};
				// v0.21.2：置顶区出现/消失时也要重新绑定（pinRef 那时才有节点）；
				// 这里直接算键，避免依赖后面才声明的 pinnedKey（会命中 TDZ）。
				}, [sessionId, panelStyle, moduleOrder, folds, normalizePinned(pinnedModule)]);


				const workspaceTitle = target.workspaceTitle ?? resolveWorkspaceTitle(target.workspacePath ?? summary?.cwd ?? target.path);
				// 当前会话的投影值（contextPressure / contextBreakdown / sessionStats / todos …）：
				// 统一取会话列表快照（客户端 sessions 服务没有 projectionValues(sessionId) 方法）。
				const projection = projectionValuesOf(summary);
				// v0.27.11：工作树会话的 Git 模块标题显示 worktree 标记。
				const isWorktreeSession = sessionIsWorktree(projection);
				// v0.28.0：Git 模块折叠标题与分支行展示工作树来源基点（不猜测来源）。
				const worktreeInfo = sessionId !== "" && !newSessionPage ? sessionWorktreeOf(projection) : null;
				// Git graph 的分支标签需要知道其他工作树的基点；快照内容不变时复用同一对象，避免打断 GitModule 的 memo。
				const worktreeBases = worktreeBasesOf(state?.byId, worktreeInfo);
				const worktreeBasesKey = JSON.stringify(worktreeBases);
				const stableWorktreeBases = react.useMemo(() => worktreeBases, [worktreeBasesKey]);
				const todos = Array.isArray(projection.todos) ? projection.todos.filter((item) => item && typeof item === "object" && typeof item.content === "string") : [];
				// v0.26.0：时间线有可见任务时优先，否则沿用现有官方 todo 任务源。
				const taskView = selectTaskView(todos, timelineSource);
				const pressure = projection.contextPressure ?? null;
				const breakdown = projection.contextBreakdown ?? null;
				const stats = projection.sessionStats ?? null;
				// v0.25.2：交接子代理单独由宿主跟踪；它及其后代不再计入普通子代理活动。
				const trackedHandoffIds = Array.isArray(handoffIds) ? handoffIds : [];
				const handoffPendingCount = pendingHandoffs[current ?? ""] ?? 0;
				const handoffActive = handoffPendingCount > 0 || trackedHandoffIds.length > 0;
				const subagentActive = ordinarySubagentActive(subagents, trackedHandoffIds);
				const baseStatusKey = deriveSessionStatus({
					running: summary?.running ?? false,
					pendingInteraction: pending?.kind,
					subagentActive,
					// v0.23.2：失败只在空闲时兜底展示；running/等待类状态优先级更高。
					failed: sessionFailure?.failed === true,
				});
				// v0.25.3：压缩中标签优先级最高；结束或失败后自动恢复基础状态、交接或失败状态。
				const pendingCompactionCount = Number(pendingCompactions[sessionId]) || 0;
				const pendingCompactionBaseline = pendingCompactionBaselines[sessionId];
				const pendingCompactionSuperseded = pendingCompactionCount > 0
					&& sessionEventCompacting.available === true
					&& Number.isFinite(pendingCompactionBaseline)
					&& (sessionEventCompacting.completionRevision ?? 0) > pendingCompactionBaseline;
				const optimisticCompactionActive = pendingCompactionCount > 0 && !pendingCompactionSuperseded;
				const compactingActive = sessionEventCompacting.available
					? sessionEventCompacting.active === true || optimisticCompactionActive
					: optimisticCompactionActive || remoteSessionCompacting === true;
				// 已观察到结束事件时清掉对应会话的乐观计数；迟到的 HTTP finally
				// 再减一次也不会变成负数，且不会影响之后的新请求。
				react.useEffect(() => {
					if (!pendingCompactionSuperseded) return;
					setPendingCompactionBaselines((previous) => {
						if (!(sessionId in previous)) return previous;
						const next = { ...previous };
						delete next[sessionId];
						return next;
					});
					setPendingCompactions((previous) => updatePendingCompactionCount(previous, sessionId, -pendingCompactionCount));
				}, [pendingCompactionSuperseded, pendingCompactionCount, sessionId, setPendingCompactions, setPendingCompactionBaselines]);
				// 主会话四种活动状态优先；否则交接中覆盖空闲/失败；其余恢复基础状态；压缩中覆盖全部。
				const statusKey = sessionDisplayStatus(baseStatusKey, handoffActive, compactingActive);
				const statusView = sessionStatusView(statusKey);
				const statusKind = statusView.kind;
				const statusText = t(statusView.textKey);
				const sessionStatusActive = sessionStatusHasElapsed(baseStatusKey);
				// 运行开始或结束时立即刷新当前回合，旧端没有事件窗口时也能及时判断任务模块是否应隐藏。
				react.useEffect(() => {
					if (current === undefined) return undefined;
					void sessionActivityRefreshRef.current?.();
					return undefined;
				}, [current, sessionStatusActive]);
				const currentActivity = sessionFailure?.taskRun === taskRunRef.current ? sessionFailure : null;
				const taskEndReason = taskTurn === undefined ? currentActivity?.turnEndReason : taskTurn.reason;
				const tasksFinished = !sessionStatusActive && taskEndReason === "completed"
					&& taskView.allDone;
				const taskTurnStartedAt = taskTurn?.startedAt ?? currentActivity?.turnStartedAt;
				// 新回合只展示本轮启动或更新的任务树。忙碌状态可能先于新回合事件到达，
				// 此时继续隐藏上一轮已完成的任务树，避免它短暂闪现。
				const staleTimelineTasks = taskView.source === "timeline" && Number.isFinite(taskView.activityAt)
					&& ((Number.isFinite(taskTurnStartedAt) && taskView.activityAt < taskTurnStartedAt)
						|| (taskEndReason === "completed" && taskView.allDone
							&& Number.isFinite(taskTurn?.endedAt) && taskView.activityAt <= taskTurn.endedAt));

				// 订阅模型目录快照，模型/推理等级切换后立即更新，无需等待会话列表或轮询。
				let modelStore;
				try { modelStore = ctx.get("modelDirectories")?.directoryFor?.(sessionId)?.store; } catch { /* 未绑定的会话无模型目录 */ }
				const modelValue = useSnapshot(modelStore, s => s, null);
				const modelSnapshot = modelStore === undefined ? null : modelValue;
				const selection = modelSnapshot?.current;
				const modelMeta = selection === null || selection === undefined ? { providerLabel: null, modelInfo: null } : {
					providerLabel: resolveProviderLabel(selection, modelSnapshot.groups ?? []) ?? selection.provider,
					modelInfo: resolveModelInfo(selection, modelSnapshot.groups ?? [], t),
				};
				// v0.21.9：agentTeam 投影随会话列表快照下发；关闭或旧版 DSH 缺失时降级为未开启。
				const agentTeamEnabled = isAgentTeamEnabled(projection);

				// v0.18.2：「用量设置」恒列出三项；只有真正取到数据（已安装且已配置/已登录）
				// 的项可切换，其余置灰并在行内给出原因。DeepSeek 走内置官方余额源，恒可切换。
				const usageAvailability = {
					deepseek: true,
					opencode: opencode !== null && opencode.available === true,
					codex: codex !== null && codex.available === true,
				};
				// v0.20.1：原因文案区分「插件不可用」与「已启用但未登录/未配置」，并用作置灰行的红字说明。
				// v0.20.1 修复：codex 再加一档「当前不可用」（插件已停用或接口异常），
				// 避免停用插件后仍显示「已启用但未登录」这种错误原因。
				const usageReasons = {
					opencode: opencode?.missing === true ? t("settingsUsageOpencodeMissing") : t("settingsUsageOpencodeUnconfigured"),
					codex: t(codexUsageReasonKey(codex)),
				};
				// 「用量」模块恒定展示（除非在 HUD 设置里手动隐藏）：数据源缺失时 DeepSeek 行显示 —
				// 且仍可点击进入「账号与余额」；OpenCode Go / Codex 行仅在数据可用时渲染。
				// 新建会话页：只保留该页有数据源的模块（git 需目标工作区确实是 git 仓库）
				const activeModules = panelVisibleModules(
					modules ?? defaultModules(),
					newSessionPage,
				);
				// v0.18.3：新建会话页不展示的模块只在「HUD 设置」左栏置灰只读——
				// 既不能把「本页不渲染」误当成「用户关闭」，也不能在本页改动它们的全局开关。
				const lockedModuleKeys = newSessionPage
					? MODULE_KEYS.filter((key) => !NEW_SESSION_MODULE_KEYS.includes(key))
					: [];
				// v0.21.2：置顶模块——任一模块置顶后移出滚动容器，渲染在「会话」模块正下方
				// （与会话模块同一「固定头区」语义）。模块被隐藏时不渲染置顶区，也不留空容器。
				const pinnedKey = normalizePinned(pinnedModule);
				const pinnedActive = pinnedKey !== "" && activeModules[pinnedKey] !== false;
				// 侧边对话：官方 sessionPanelActivities 的 sidechat 活动快照；无条目（或模块关闭/新建页）时自动隐藏。
				// 折叠时仍保持订阅，标题行才能继续显示数量；列表由模块内部按 fold 隐藏。
				const sidechatItems = useNativeSidechatItems(sessionId, activeModules.sidechat !== false && newSessionPage !== true);
				// 便笺、待办按稳定的工作区 ID 共享；没有注册信息时沿用目录或会话键。
				const workspaceKey = target.workspaceKey;
				const scopeProps = {
					sessionId: moduleSessionId,
					workspaceKey,
					workspaceCandidates: target.candidates,
					workspacePaths: target.legacyPaths,
					sendSessionId: current ?? target.sendSessionId ?? null,
				};
				const scopeKey = workspaceKey ?? moduleSessionId;
				const notePreferences = normalizeNoteSettings(noteSettings);

				/**
				 * v0.19.1：在官方右侧栏打开「产物」里的一行。
				 * 地址由 Host 按 DSH 的 file 资源语法拼好（`dsh-resource://file/session/...`），
				 * 这里只负责转交；服务缺失或打开失败都归一成一句可读提示。
				 */
				const openOutputFile = (file) => {
					const address = typeof file?.address === "string" ? file.address : "";
					const target = address === "" ? undefined : ctx.get?.("sidebarRight");
					if (address === "" || target === undefined || target === null || typeof target.openResource !== "function") {
						toast(t("outputsOpenFailed"), "error");
						return;
					}
					try {
						target.openResource(address);
					} catch {
						toast(t("outputsOpenFailed"), "error");
					}
				};

				const openSubagent = (entry) => {
					void navigateSubagent(entry).catch(() => toast(t("subagentOpenFailed")));
				};

				// —— v0.22.0：产物菜单的浮窗 / 默认应用两个动作，全部走 DSH 官方能力 ——
				// 官方文件菜单的实现：浮窗 = sidebarRight.openResource(address, { destination: "float" })；
				// 默认应用 = remote.desktopFiles.open({ path, application })（0.3.0 起；更早的宿主是 remote.session.openWorkspacePath），
				// 应用名来自对应 applications({ path }) 结果里的 default 项。

				/** 侧栏能力：缺 openResource 的旧版 DSH 不显示浮窗项。 */
				const outputsCanOpenFloat = typeof ctx.get?.("sidebarRight")?.openResource === "function";

				/**
				 * v0.22.0：在浮窗面板中打开一个产物文件。
				 * 与官方一致：只指定 destination，不展开右侧栏、不收起 HUD 面板；
				 * 地址由 Host 拼好，这里只转交；失败给专门文案。
				 */
				const openOutputInFloat = (file) => {
					const address = typeof file?.address === "string" ? file.address : "";
					const sidebar = address === "" ? null : ctx.get?.("sidebarRight");
					if (sidebar === null || sidebar === undefined || typeof sidebar.openResource !== "function") {
						toast(t("outputsOpenFloatFailed"), "error");
						return;
					}
					try {
						sidebar.openResource(address, { destination: "float" });
					} catch {
						toast(t("outputsOpenFloatFailed"), "error");
					}
				};

				/**
				 * 官方桌面打开能力：每页探测一次（新接口 canOpen / 旧接口 canOpenWorkspacePath）。
				 * v0.24.4：能力探测失败会让整组「默认应用」入口消失，因此它同时决定菜单是否生成这两项。
				 */
				const [outputsDesktop, setOutputsDesktop] = react.useState(false);
				react.useEffect(() => {
					let alive = true;
					// v0.24.4：remote 服务可能晚于面板挂载注册（reload 后尤其明显），
					// 因此按 300ms 间隔重试，最多 10 次；成功即停，全程失败按非桌面处理。
					const probe = async () => {
						for (let attempt = 0; attempt < 10; attempt += 1) {
							if (!alive) return;
							if (await officialCanOpenWithApplication(ctx)) { if (alive) setOutputsDesktop(true); return; }
							await new Promise((resolve) => window.setTimeout(resolve, 300));
						}
					};
					void probe();
					return () => { alive = false; };
				}, []);

				/** 关联答案按「扩展名」缓存，与官方 associationKey 同义（同名后缀共享一次查询）。 */
				const applicationCacheRef = react.useRef(new Map());
				/** 后端名（含点）→ 关联答案；无后缀时退化为完整路径，避免不同无后缀文件串答案。 */
				const outputAssociationKey = (file) => {
					const name = String(file?.name ?? file?.path ?? "");
					const dot = name.lastIndexOf(".");
					return dot > 0 && dot < name.length - 1 ? `extension:${name.slice(dot)}` : `path:${file?.absolutePath ?? name}`;
				};
				/** 关联答案里的默认应用（无默认值时返回 null → 菜单显示通用文案）。 */
				const defaultApplicationOf = (applications) => {
					if (!Array.isArray(applications)) return null;
					return applications.find((app) => app?.default === true) ?? null;
				};
				/** 只读缓存（不发起查询）：第二次打开同一扩展名时菜单立刻带应用名。 */
				const cachedApplicationOf = (file) => defaultApplicationOf(applicationCacheRef.current.get(outputAssociationKey(file)));
				/**
				 * 查询该产物的默认关联应用。失败/不支持的宿主返回 null（菜单保留通用文案，不报错）。
				 * @param file 产物文件。
				 * @returns 默认应用，或 null。
				 */
				/**
				 * 产物文件的绝对路径：宿主扫描出的条目不一定带 absolutePath，
				 * 缺失时用「会话工作目录 + 相对路径」补出来，否则关联应用查询会直接放弃、
				 * 菜单只能显示通用文案（Git 行有仓库根，不受影响）。
				 */
				const outputAbsolutePath = (file) => {
					const direct = typeof file?.absolutePath === "string" ? file.absolutePath : "";
					if (direct !== "") return direct;
					const base = target?.path ?? summary?.cwd ?? "";
					const rel = typeof file?.path === "string" ? file.path : "";
					if (base === "" || rel === "") return "";
					return `${base.replace(/[\\/]+$/u, "")}/${rel.replace(/^[\\/]+/u, "")}`;
				};
				const applicationsOf = async (file) => {
					const absolute = outputAbsolutePath(file);
					if (absolute === "") return null;
					const key = outputAssociationKey(file);
					if (applicationCacheRef.current.has(key)) return defaultApplicationOf(applicationCacheRef.current.get(key));
					// v0.24.4：统一走兼容层（官方 0.3.0 起是 remote.desktopFiles.applications）。
					const applications = await officialApplicationsOf(ctx, absolute);
					if (applications === null) return null;
					applicationCacheRef.current.set(key, applications);
					return defaultApplicationOf(applications);
				};
				/**
				 * v0.22.0：用指定应用（或系统默认应用）打开产物文件。
				 * 宿主路由 workspace/open-file 优先（应用未启动也能拉起），失败与超时有可读提示；
				 * 没有默认应用时退回不带 application 的默认打开。逻辑见 requestOpenWithApplication。
				 */
				const openOutputWithApplication = (file, applicationId) => requestOpenWithApplication({
					call,
					toast,
					t,
					interpolate,
					ctx,
					sessionId,
					// 与 Git 模块同源：优先工作区路径，会话不在宿主 live 表时也能解析。
					cwd: target?.path ?? summary?.cwd ?? "",
					timeoutMs: OUTPUT_OPEN_TIMEOUT_MS,
				}, file, applicationId);

				/**
				 * v0.25.2：交接启动的乐观标记。ContextModule 在真正发出 handoff 请求前调用，
				 * 启动失败或成功后都用 settle 成对清除；按发起请求的会话 id 记账。
				 */
				const beginHandoffRequest = (targetSession) => {
					if (typeof targetSession !== "string" || targetSession === "") return;
					setPendingHandoffs((previous) => updatePendingHandoffCount(previous, targetSession, 1));
				};
				/**
				 * 交接请求落定：无论成功失败都先撤掉一个乐观请求；成功时用宿主回传的
				 * handoffSubagentIds 校准宿主快照（旧宿主退回 subagentId），并立即刷新一次子代理列表。
				 */
				const settleHandoffRequest = (targetSession, started) => {
					if (typeof targetSession === "string" && targetSession !== "") {
						setPendingHandoffs((previous) => updatePendingHandoffCount(previous, targetSession, -1));
					}
					if (started === null || started === undefined) return;
					setHandoffIds((previous) => handoffReceiptIds(started, previous));
					// 旧宿主没有 handoffSubagentIds 时，这次刷新保持本地快照；当前宿主则据此校准。
					if (targetSession === sessionId) void subagentsRefreshRef.current?.();
				};

				/**
				 * v0.25.3：点击「压缩」后立即登记该会话的乐观态，不必等待宿主事件或轮询回来。
				 * 请求成功、失败或抛错都在 ContextModule 的 finally 中成对撤销。
				 */
				const beginCompactionRequest = (targetSession) => {
					if (typeof targetSession !== "string" || targetSession === "") return;
					if (sessionEventCompacting.available) {
						const revision = sessionEventCompacting.completionRevision ?? 0;
						setPendingCompactionBaselines((previous) => ({ ...previous, [targetSession]: revision }));
					}
					setPendingCompactions((previous) => updatePendingCompactionCount(previous, targetSession, 1));
				};
				/** 压缩请求落定：只撤销发起时那个会话的一份计数，不影响其它会话或并发请求。 */
				const settleCompactionRequest = (targetSession) => {
					if (typeof targetSession !== "string" || targetSession === "") return;
					setPendingCompactionBaselines((previous) => {
						if (!(targetSession in previous)) return previous;
						const next = { ...previous };
						delete next[targetSession];
						return next;
					});
					setPendingCompactions((previous) => updatePendingCompactionCount(previous, targetSession, -1));
				};

				/** v0.18.7：上下文模块节点（滚动区与固定区共用同一份 props，避免两处走样）。 */
				const contextNode = () => newSessionPage
					? react.createElement(BlankContextModule, {
						key: JSON.stringify([sessionId, target.workspaceId, target.path]), sessionId, workspaceId: target.workspaceId,
					})
					: react.createElement(ContextModule, {
						key: "context",
						sessionId,
						pressure,
						breakdown,
						stats,
						subagents,
						subagentRows: state?.byId ?? {},
						usage: projection.tokenUsage ?? null,
						settings: contextSettings,
						running: summary?.running ?? false,
						// v0.19.2：上下文模块支持折叠（与其它模块同一份 localStorage 折叠状态）。
						fold: folds.context,
						onFoldChange: (value) => setFoldValue("context", value),
						// v0.25.2：点击交接后立即显示专用状态，成功后与宿主跟踪对齐，失败则回滚。
						onHandoffStart: beginHandoffRequest,
						onHandoffSettled: settleHandoffRequest,
						// v0.25.3：点击压缩后立即显示会话「压缩中」标签，请求落定或事件结束后恢复。
						onCompactingStart: beginCompactionRequest,
						onCompactingSettled: settleCompactionRequest,
					});
				/**
				 * v0.16.0：面板模块渲染表 —— 键 → 「何时渲染 + 如何渲染」。
				 * 顺序不再写死在 JSX 里，而由 moduleOrder（全局设置）决定；
				 * 这里只负责「该模块现在有没有数据 / 是否被隐藏」。
				 * 返回 null 表示该模块当前不渲染（隐藏或无数据），调用方过滤掉。
				 */
				// v0.22.1：稳定引用回调——配合 react.memo(GitModule)，轮询/其它模块更新不再打断 Git 模块渲染。
				// v0.22.2：setFoldValue 随当前会话变化（newSessionPage / current 更新后换新函数）。空依赖会永久捕获
				// 首帧的 setter：面板跨会话常驻时，切换到其他会话后折叠仍写回旧会话，表现为「部分会话 Git 折不动」。
				const gitFoldChange = react.useCallback((value) => setFoldValue("git", value), [setFoldValue]);
				// v0.22.2：setGit 是按 gitKey 闭包的 setter，空依赖会在切换会话/工作区后写回旧缓存键，
				// 界面读新 key 永远拿不到新快照（叠加指纹去重后轮询也会跳过），因此必须跟随 setGit 更新。
				const gitOnSnapshot = react.useCallback((result) => {
					if (activeGitScope.current !== gitScope) return;
					const revision = ++gitRevision.current;
					const current = () => activeGitScope.current === gitScope && revision === gitRevision.current;
					const accept = (snapshot) => {
						if (!current()) return;
						gitSnapshotKeyRef.current = gitSnapshotKeyOf(snapshot);
						gitSnapshotRef.current = true;
						gitFailuresRef.current = 0;
						setGit(snapshot);
						setGitError(null);
					};
					if (result?.refreshRequired !== true) {
						accept(result);
						return;
					}
					// 写入后刷新列表，打开提交弹窗时跳过缓存。拒收旧轮询及切换页面后回来的结果。
					const fresh = result.fresh === true;
					return call("git", fresh ? { ...gitScope, fresh } : gitScope).then(accept, (error) => {
						const message = fresh ? "gitErrorGeneric" : "gitWriteRefreshFailed";
						if (current()) toast(interpolate(t(message), { detail: error?.message ?? String(error) }), "warn");
					});
				}, [gitScope, setGit, setGitError, t]);
				// 其它 Git 视图（变更文件浮窗 / 侧栏）完成写入后，HUD 内联模块也立即刷新。
				react.useEffect(() => subscribeGitSnapshot({
					handler: gitOnSnapshot,
					sessionId: gitScope.sessionId ?? "",
					cwd: gitScope.cwd ?? "",
				}), [gitOnSnapshot, gitScope.sessionId, gitScope.cwd]);
				const MODULE_RENDERERS = {
					// v0.21.2：context 的节点构造函数抽出，供「滚动区」与「固定区」共用；
					// 置顶时的去重由 renderOrderedModules 过滤 pinnedKey 完成（渲染器本身不判断置顶，
					// 否则固定区从同一个渲染器取节点也会拿到 null）。
					context: () => activeModules.context === false ? null : contextNode(),
					balance: () => activeModules.balance === false
						? null
						: react.createElement(BalanceModule, { key: "balance", balance, opencode, codex, display: usageDisp, fold: folds.usage, onFoldChange: (value) => setFoldValue("usage", value) }),
					// v0.21.2：一进会话页就渲染 Git 模块（不等快照）——快照未到时模块内展示加载态，
					// 标题行不摆分支/初始化按钮，正文说明正在加载，避免模块整块迟到。
					// 例外：没有可探测的会话（例如刚打开的空工作区新建页）时保持隐藏，避免永远转圈。
					git: () => activeModules.git === false || (git === null && moduleSessionId === "" && !gitWorkspaceId) ? null : react.createElement(MemoGitModule, {
						key: `${moduleSessionId}-${target.path ?? ""}`,
						// v0.28.1：语言切换需要穿透 react.memo，否则分支行目录类型与「查看变更文件」沿用旧语言。
						locale: activeLocale,
						...gitScope,
						localChangesSessionId: sessionId,
						// v0.27.11：当前会话在工作树中时，Git 模块标题追加 worktree 标记。
						isWorktree: sessionId !== "" && !newSessionPage && isWorktreeSession,
						worktreeBase: worktreeInfo?.base ?? "",
						worktreeBases: stableWorktreeBases,
						git: git ?? null,
						// v0.21.7（issue #3）：轮询终态错误传给 GitModule，加载态让位给错误提示 + 重试
						gitError: git === null ? (gitError ?? null) : null,
						// v0.21.0：变更文件查看方式（list 列表 / tree 文件树）。
						gitView: gitSettings?.view === "tree" ? "tree" : "list",
						showFiles: gitSettings?.showFiles !== false,
						destination: gitSettings?.destination,
						// 「本地变更」按钮显隐（默认隐藏）。
						showLocalChanges: gitSettings?.showLocalChanges === true,
						// v0.21.6：右键「添加至聊天」的目标输入框（与产物模块同一个来源）。
						sendSessionId: scopeProps.sendSessionId,
						fold: folds.git,
						onFoldChange: gitFoldChange,
						onGit: gitOnSnapshot,
						// v0.22.3：右键「显示」文案跟随宿主文件管理器（与工作区菜单同口径）。
						fileManager: hostDesktop.fileManager,
					}),
					sidechat: () => activeModules.sidechat === false || sidechatItems.length === 0 ? null : react.createElement(SidechatsModule, {
						key: "sidechat",
						items: sidechatItems,
						fold: folds.sidechat,
						onFoldChange: (value) => setFoldValue("sidechat", value),
						renderFactorySlot,
					}),
					outputs: () => {
						// v0.23.0：空态也算内容——只要宿主支持 outputs 路由，没有产物时也渲染模块，
						// 由组件展示空态提示与「添加文件」入口；模块被关掉或旧宿主没有该路由时才隐藏。
						if (activeModules.outputs === false || outputs?.unsupported === true) return null;
						// v0.23.2：web 端刷新后宿主可能暂时还拿不到会话（请求 404），此时不能把
						// 模块永久隐藏——手动添加开关已开时照样渲染空态模块，宿主恢复后轮询自动补列表。
						const manualAddOn = outputs?.manualAdd === true || outputsSettings?.manualAdd === true;
						if (outputs === null && !manualAddOn) return null;
						const outputFiles = Array.isArray(outputs?.files) ? outputs.files : [];
						// v0.23.3：关闭「允许手动添加文件」且当前会话没有产物文件时，整个模块不展示
						// （此前空态仍会渲染，与设置项描述不符）。
						if (outputFiles.length === 0 && !manualAddOn) return null;
						return react.createElement(OutputsModule, {
							key: "outputs",
							files: outputFiles,
							limit: outputs?.limit ?? outputsSettings?.maxCount ?? 10,
							previewCount: outputsSettings.previewCount,
							truncated: outputs?.truncated === true,
							// v0.21.0：右键「添加至聊天」的目标输入框 / 「在文件管理器中显示」的会话身份。
							sessionId,
							cwd: target.path ?? summary?.cwd ?? "",
							sendSessionId: scopeProps.sendSessionId,
							onOpen: openOutputFile,
							// v0.23.0：手动添加入口与手动条数（v0.23.2：宿主暂不可用时按设置展示入口）。
							manualAdd: manualAddOn,
							manualCount: Number.isSafeInteger(outputs?.manualCount) ? outputs.manualCount : 0,
							// v0.22.0：浮窗 / 默认应用两项按环境能力注入；能力缺失时对应菜单项不生成。
							canOpenFloat: outputsCanOpenFloat,
							canOpenNative: hostDesktop.fileManager === "explorer" ? hostDesktop.available : outputsDesktop,
							onOpenFloat: openOutputInFloat,
							onOpenWithApplication: openOutputWithApplication,
							applicationsOf,
							cachedApplicationOf,
							// v0.22.3：右键「显示」文案跟随宿主文件管理器（与工作区菜单同口径）。
							fileManager: hostDesktop.fileManager,
							fold: folds.outputs,
							onFoldChange: (value) => setFoldValue("outputs", value),
						});
					},
					subagents: () => activeModules.subagents === false || subagents.length === 0 ? null : react.createElement(SubagentsModule, {
						key: "subagents",
						entries: subagents,
						byId: state?.byId ?? {},
						onOpen: openSubagent,
						renderFactorySlot,
						// v0.23.3：悬停 @ 把子代理会话引用到当前输入框（需要目标会话 id）。
						sessionId,
						fold: folds.subagents,
						onFoldChange: (value) => setFoldValue("subagents", value),
					}),
					tasks: () => activeModules.tasks === false || taskView.rows.length === 0 || tasksFinished || staleTimelineTasks ? null : react.createElement(TasksModule, {
						key: "tasks",
						todos: taskView.rows,
						taskSource: taskView.source,
						treeTitle: taskView.treeTitle,
						progress: taskView.progress,
						progressStatus: taskView.progressStatus,
						progressParts: taskView.progressParts,
						fold: folds.tasks,
						onFoldChange: (value) => setFoldValue("tasks", value),
					}),
					plans: () => activeModules.plans === false || plans.length === 0 ? null : react.createElement(PlansModule, {
						key: "plans",
						sessionId,
						plans: [...plans].reverse(),
						// 「计划清单」默认打开方式（浮窗 / 侧栏）。
						destination: planSettings?.destination === "sidebar" ? "sidebar" : "float",
						fold: folds.plans,
						onFoldChange: (value) => setFoldValue("plans", value),
					}),
					mcp: () => activeModules.mcp === false || mcp === null ? null : react.createElement(McpModule, {
						key: "mcp",
						servers: mcp.servers,
						enabled: mcp.enabled,
						total: mcp.total,
						onState: (body) => setMcp(body),
						onMutate: () => { mcpMutation.current += 1; },
					}),
					// 第三方插件列表弹窗。
					plugins: () => activeModules.plugins === false || pluginsState === null ? null : react.createElement(PluginsModule, {
						key: "plugins",
						plugins: Array.isArray(pluginsState.plugins) ? pluginsState.plugins : [],
						officialPlugins: Array.isArray(pluginsState.officialPlugins) ? pluginsState.officialPlugins : [],
						enabled: pluginsState.enabled,
						total: pluginsState.total,
						onState: (body) => setPluginsState(body),
						onMutate: () => { pluginsMutation.current += 1; },
						onRefresh: async (language) => {
							const revision = ++pluginsMutation.current;
							try {
								const body = await call("plugins", { language });
								if (revision === pluginsMutation.current) setPluginsState(body);
							} catch { /* 更新已完成，读取失败时交给常规轮询刷新。 */ }
						},
					}),
					// 便笺/待办：key 唯一（模块间不得重复——同级重复 key 会使
					// React diff 错乱、每次重渲染累积重复模块）；key 按「工作区键」派生，
					// 同工作区切会话不重挂载（内容共享），跨工作区必重挂载（避免编辑态串数据）。
					// v0.16.0 起这两个模块可被排序，因此 key 前缀保证与其它模块不冲突。
					note: () => activeModules.note === false ? null : react.createElement(NoteModule, {
						key: `note-${scopeKey}`,
						...scopeProps,
						noteMaxCount: notePreferences.maxCount,
						noteDestination: notePreferences.destination,
						fold: folds.note,
						onFoldChange: (value) => setFoldValue("note", value),
					}),
					todo: () => activeModules.todo === false ? null : react.createElement(TodoModule, {
						key: `todo-${scopeKey}`,
						...scopeProps,
						fold: folds.todo,
						onFoldChange: (value) => setFoldValue("todo", value),
					}),
				};
				/**
				 * 按 moduleOrder 输出面板模块。
				 * normalizeModuleOrder 保证顺序是完整排列，因此这里不会漏渲染任何模块；
				 * 隐藏项直接过滤。各模块保留自己的键，任务出现或消失时不会重挂载其余模块。
				 */
				// v0.21.2 修复（issue：置顶恒在首位）：渲染顺序也把置顶键提升到最前——
				// 历史上已保存过「置顶被拖到下面」的顺序时，取消置顶后该模块直接回到面板首位。
				const renderOrderedModules = () => {
					const order = normalizeModuleOrder(moduleOrder);
					const pinnedFirst = pinnedKey !== "" ? [pinnedKey, ...order.filter((key) => key !== pinnedKey)] : order;
					return pinnedFirst
						// v0.21.2：置顶模块在固定区渲染，滚动区不再重复渲染它。
						.filter((key) => key !== pinnedKey)
						.map((key) => MODULE_RENDERERS[key]?.() ?? null)
						.filter((node) => node !== null);
				};
				/**
				 * v0.21.2：置顶区节点——取该模块自己的渲染器；当前无数据（无子代理/任务/产物）时
				 * 得到 null，据此不渲染空置顶区（每帧只构建一次，避免重复创建元素）。
				 */
				const pinnedContent = pinnedActive ? (MODULE_RENDERERS[pinnedKey]?.() ?? null) : null;

				// —— v0.18.1：标题菜单动作 ——
				const sessionTitle = summary?.displayTitle ?? summary?.title ?? t("fallbackSession");
				const workspaceId = typeof target.workspaceId === "string" && target.workspaceId !== "" ? target.workspaceId : null;
				const workspacePath = typeof target.workspacePath === "string" && target.workspacePath !== ""
					? target.workspacePath
					: (typeof summary?.cwd === "string" && summary.cwd !== "" ? summary.cwd : null);
				const workspaceApi = ctx.get("workspaces");
				const canRenameWorkspace = workspaceId !== null && typeof workspaceApi?.rename === "function";
				const workspaceRenameReason = workspaceId === null ? t("workspaceRenameUnregistered") : t("workspaceRenameServiceDown");
				const archivedNow = Array.isArray(state?.archivedSessionIds) && state.archivedSessionIds.includes(sessionId);
				const pinnedNow = Array.isArray(pinnedSessionIds) && pinnedSessionIds.includes(sessionId);
				const uiWorkspaceApi = ctx.get("uiWorkspace");
				const hasSessionNow = sessionId !== "";
				const canPinSession = hasSessionNow && !archivedNow && typeof uiWorkspaceApi?.pinSession === "function";
				const canForkSession = hasSessionNow && typeof uiWorkspaceApi?.forkSession === "function";
				// v0.19.2：归档能力——已归档的会话不再提供归档项。
				const canArchiveSession = hasSessionNow && !archivedNow && typeof uiWorkspaceApi?.archiveSession === "function";

				/** 工作区重命名：本地先做重名预检，服务端 name-conflict 再兜底成可读文案。 */
				const doRenameWorkspace = async (nextTitle) => {
					if (!canRenameWorkspace) throw new Error(workspaceRenameReason);
					const duplicated = workspaceItems.some((item) => item !== null && typeof item === "object"
						&& item.workspaceId !== workspaceId && typeof item.title === "string" && item.title === nextTitle);
					if (duplicated) throw new Error(interpolate(t("workspaceRenameConflict"), { name: nextTitle }));
					try {
						await workspaceApi.rename(workspaceId, nextTitle);
					} catch (error) {
						const message = error instanceof Error ? error.message : String(error);
						throw new Error(message.includes("workspace/name-conflict")
							? interpolate(t("workspaceRenameConflict"), { name: nextTitle })
							: message);
					}
				};
				// 使用当前工作区的主目录，不把历史会话的旧 cwd 混入目录列表。
				const owner = workspaceId ? workspaceItems.find(item => item?.workspaceId === workspaceId) : null;
				const environment = owner?.defaultEnvironmentId && Array.isArray(environments)
					? environments.find(row => row.environmentId === owner.defaultEnvironmentId) : null;
				const folders = new Set(workspacePath ? [workspacePath] : []);
				for (const resource of environment?.resources ?? []) {
					if (resource.kind === "dir" && typeof resource.path === "string" && resource.path) folders.add(resource.path);
				}
				const doEditWorkspace = workspaceId && typeof uiWorkspaceApi?.editProject === "function" ? async () => {
					try { await uiWorkspaceApi.editProject(workspaceId); }
					catch { toast(t("workspaceEditUnavailable"), "error"); }
				} : undefined;
				const doRevealWorkspace = async (path) => {
					try { await call("workspace/reveal", { path, action: "reveal", ...(workspaceId ? { workspaceId } : {}) }); }
					catch (error) { toast(interpolate(t("revealFailed"), { detail: error?.message ?? String(error) }), "error"); }
				};
				const doCopyWorkspacePath = path => copyWithToast(path, t("copiedWorkspacePath"));
				/** 置顶 / 取消置顶：走官方 uiWorkspace，保证与侧栏的顺序 reconcile 一致。 */
				const doTogglePin = async (nextPinned) => {
					const api = ctx.get("uiWorkspace");
					try {
						if (nextPinned) await api.pinSession(sessionId);
						else await api.unpinSession(sessionId);
						toast(t(nextPinned ? "sessionPinDone" : "sessionUnpinDone"), "success");
					} catch (error) {
						toast(interpolate(t("sessionPinFailed"), { detail: error?.message ?? String(error) }), "error");
					}
				};
				/** 分支会话：与官方一致不跳转；需要迁移源会话时给出明确引导。 */
				const doForkSession = async () => {
					const api = ctx.get("uiWorkspace");
					try {
						await api.forkSession(sessionId, undefined, { allowMigration: false });
						toast(t("sessionForkDone"), "success");
					} catch (error) {
						const message = error instanceof Error ? error.message : String(error);
						toast(message.includes("migration-required")
							? t("sessionForkNeedsOpen")
							: interpolate(t("sessionForkFailed"), { detail: message }), "error");
					}
				};
				/** 归档当前会话：走官方 uiWorkspace.archiveSession，成功后侧栏会话列表自动刷新。 */
				const doArchiveSession = async () => {
					const api = ctx.get("uiWorkspace");
					try {
						await api.archiveSession(sessionId);
						toast(t("sessionArchiveDone"), "success");
					} catch (error) {
						toast(interpolate(t("sessionArchiveFailed"), { detail: error?.message ?? String(error) }), "error");
					}
				};
				const doCopySessionId = async () => { await copyWithToast(sessionId, t("copiedSessionId")); };
				const doCopySessionName = async () => { await copyWithToast(sessionTitle, t("copiedSessionName")); };

				/** 重命名当前会话：走 client 会话面 ISession.rename（成功后列表标题自动刷新）。 */
				const doRenameSession = async (title) => {
					if (sessionId === "") throw new Error(t("sessionRenameUnavailable"));
					const sessionsApi = ctx.get("sessions");
					const face = sessionsApi?.binding?.(sessionId)?.session ?? sessionsApi?.sessionOf?.(ctx);
					if (face === undefined || face === null || typeof face.rename !== "function") {
						throw new Error(t("sessionRenameUnavailable"));
					}
					const result = await face.rename(title);
					if (result === null || result === undefined || result.ok !== true) {
						const message = result?.error?.message ?? result?.error?.code ?? t("sessionRenameFailed");
						throw new Error(typeof message === "string" ? message.replace(/\{detail\}/, message) : String(message));
					}
					return result;
				};

				return react.createElement("section", {
					ref: panelRef,
					className: "hud-panel",
					// A 方案：卡片样式退场期间保留挂载，data-state 交给 CSS/测试识别。
					"data-state": closing ? "closing" : "open",
					// v0.18.2：侧位由设置决定；右侧沿用历史 8px，左侧用测量到的会话区左缘 + 8px。
					"data-side": panelSide,
					// v0.20.0：样式由设置决定——card 保持历史圆角卡片几何；sidebar 通高贴边，
					// 顶部从会话页眉下沿起、底部到视口底部、外侧不留边距，靠 CSS 画朝向内容一侧的分隔线。
					"data-style": panelStyle,
					// v0.24.2：窄窗口浮层——改为不透明卡片材质，盖住下方内容。
					"data-overlay": overlayMode ? "true" : undefined,
					style: {
						top,
						maxHeight: panelStyle === "sidebar" ? "none" : (limitH === null ? undefined : `${limitH}px`),
						bottom: panelStyle === "sidebar" ? 0 : undefined,
						left: panelSide === "left" ? `${left}px` : "auto",
						// 边栏样式贴会话区右缘（无间隙）；卡片样式保留 8px 呼吸位。
						// v0.24.2：浮层（窄窗或右侧栏展开）一律按会话区右缘对齐，
						// 否则边栏样式会贴到窗口右缘、压在展开的右侧栏上层。
						right: panelSide === "right" ? `${panelStyle === "sidebar" && overlayMode !== true ? 0 : rightGap}px` : "auto",
					},
					"aria-label": t("hudLabel"),
				},
					// 「会话」模块固定在面板顶部（hud-panel 直属头区）：不参与 body 滚动，
					// 面板内容上下滑动时会话信息始终可见；body 仅承载其余可滚动模块
					react.createElement(SessionModule, {
						key: sessionId,
						// v0.20.1 修复：打开 HUD 设置时立即刷新用量可用性。
						onUsageRefresh: refreshUsageNow,
						workspaceTitle,
						workspacePath,
						// v0.24.3：工作区名称悬停框的「创建于 …」。
						workspaceCreatedAt: target.workspaceCreatedAt,
						canRenameWorkspace,
						workspaceRenameReason,
						desktopAvailable: hostDesktop.available,
						fileManager: hostDesktop.fileManager,
						onRenameWorkspace: doRenameWorkspace,
						workspaceId,
						folders: [...folders],
						onEditWorkspace: doEditWorkspace,
						onCopyWorkspaceName: workspaceId || workspacePath ? () => copyWithToast(workspaceTitle, t("copiedWorkspaceName")) : undefined,
						onRevealWorkspace: doRevealWorkspace,
						onCopyWorkspacePath: doCopyWorkspacePath,
						// v0.18.1：新建会话页不展示会话标题与状态
						hasSession: sessionId !== "" && !newSessionPage,
						sessionTitle,
						pinned: pinnedNow,
						canRenameSession: hasSessionNow,
						canPin: canPinSession,
						pinReason: canPinSession ? undefined : (archivedNow ? t("sessionPinArchived") : t("sessionPinUnavailable")),
						canFork: canForkSession,
						canCopySession: hasSessionNow,
						canArchive: canArchiveSession,
						archived: archivedNow,
						onTogglePin: doTogglePin,
						onFork: doForkSession,
						onArchive: doArchiveSession,
						onCopySessionId: doCopySessionId,
						onCopySessionName: doCopySessionName,
						statusText,
						statusKind,
						// v0.25.1：状态键与计时快照只用于标题行的实时用时。
						statusKey,
						sessionId,
						sessionActivity: sessionFailure,
						// v0.24.3：会话名称悬停框的路径与相对时间。
						agentPreset: projection.agentPreset,
						// v0.27.11：工作树会话的悬停框信息（普通会话为 null）。
						sessionWorktree: sessionWorktreeOf(projection),
						// v0.27.11：路径优先使用会话当前工作目录投影，工作树会话显示工作树路径。
						sessionPath: sessionWorkingDirectoryOfClient(summary) ?? target.path ?? null,
						sessionUpdatedAt: Number(summary?.updatedAt) || null,
						onRename: hasSessionNow ? doRenameSession : undefined,
						providerLabel: modelMeta.providerLabel,
						modelInfo: modelMeta.modelInfo,
						agentTeamEnabled,
						// 设置弹窗读真实设置（不是本页过滤后的 activeModules），否则新建会话页会
						// 把「本页不展示」的模块显示成关闭、并在确认时写成关闭。
						modules: modules ?? defaultModules(),
						lockedModules: lockedModuleKeys,
						usage: usageDisp,
						context: contextSettings,
						order: moduleOrder,
						panel: panelSettings,
						note: noteSettings,
						git: gitSettings,
						// v0.29.0：提交信息生成模型与思考等级（设置弹窗草稿来源）。
						commitAi: commitAiSettings,
						// 「计划清单」模块设置（设置弹窗草稿来源）。
						plans: planSettings,
						// v0.22.0：「产物」模块设置（设置弹窗草稿来源）。
						outputs: outputsSettings,
						// v0.21.2：设置弹窗的置顶草稿来源（与面板置顶区同一份设置）。
						pinnedModule,
						balanceAvailable: true,
						usageAvailability,
						usageReasons,
						onSettingsChange: updateSettings,
					}),
					// v0.21.2：置顶模块——与会话模块同属「固定头区」，不参与 body 滚动；
					// 固定区自身限高并可内部滚动（矮窗口下不会把下方滚动区压没）。
					// v0.21.2：限高由 CSS 的 40vh 决定（固定区内部滚动，标题吸附）。
					pinnedContent === null ? null : react.createElement("div", { className: "hud-panel-pin", ref: pinRef }, pinnedContent),
					react.createElement("div", { className: "hud-panel-body", ref: bodyRef },
						renderOrderedModules()));
			}

			function resolveWorkspaceTitle(cwd) {
				if (typeof cwd !== "string" || cwd === "") return t("workspaceFallback");
				// 仅标题拆分路径；工作区存储键保留宿主原始路径，避免 Windows 旧数据失联。
				const base = String(cwd).split(/[\\/]/).filter(Boolean).pop();
				return base ?? t("workspaceFallback");
			}

			// —— 新建会话页悬浮入口：该页不渲染 conversation.session.header（无会话 id），
			//     故经 shell.overlay 自带一个固定在视口右上角的按钮（与标题栏按钮同一视觉位置，
			//     只是该页没有标题栏可依附）；开合状态与原按钮共用（新建会话页恒从隐藏开始）——
			function HudFloatingButton() {
				// 与面板同一派生可见性：侧栏展开时面板隐藏，该页入口也整体不展示（不再「移到侧栏左侧」）。
				const [visible, setVisible] = react.useState(() => peekHudOpen(undefined) && !getSidebarExpanded() && !getOfficialPanelOpen());
				const [sidebarOpen, setSidebarOpen] = react.useState(() => getSidebarExpanded());
				// v0.18.2：面板在左侧时，左侧会话列表抽屉（窄窗口遮罩）展开期间同样整体不展示入口。
				const [drawerOpen, setDrawerOpen] = react.useState(() => getLeftDrawerOpen());
				// v0.24.2：与真实会话页同一口径——非「对话」标签页置灰不可点。
				// 新建会话页通常没有标签条，按对话处理，因此这里实际恒为可用，只做口径统一。
				const [chatTab, setChatTab] = react.useState(() => getChatTabActive());
				const [sidebarInset, setSidebarInset] = react.useState(HUD_FLOAT_RIGHT);
				const [previewOpen, setPreviewOpen] = react.useState(() => fullscreenPreviewOpen());
				react.useEffect(() => {
					const sync = () => {
						setSidebarOpen(getSidebarExpanded());
						setDrawerOpen(getLeftDrawerOpen());
						setVisible(isHudVisible());
						setChatTab(getChatTabActive());
					};
					const stopHud = subscribeHud(sync);
					const stopSidebar = subscribeSidebar(sync);
					return () => { stopHud(); stopSidebar(); };
				}, []);
				// 位置测量放在 layout 阶段：首帧绘制前即校正，避免初始兜底右偏移与右侧按钮重叠一帧。
				useLayoutEffect(() => watchFloatingHudPosition(ctx, setSidebarInset), []);
				react.useEffect(() => watchFullscreenPreview(setPreviewOpen), []);
				// 大图预览覆盖全屏时让位：HUD 入口层级高于预览，会浮在大图与关闭按钮之上
				if (previewOpen) return null;
				// 官方右侧栏（含 better-sidebar）展开期间不展示入口：避免按钮悬在侧栏左缘，
				// 与「侧栏与 HUD 互斥」保持一致；关闭侧栏后自动恢复并回到该页此前的开合状态。
				if (sidebarOpen) return null;
				// 左侧抽屉展开且面板在左侧时，面板本身已被抽屉挤掉，入口一并隐藏避免悬空。
				if (getPanelSide() === "left" && drawerOpen) return null;
				const button = react.createElement("button", {
					type: "button",
					className: "hud-btn hud-btn-float",
					"data-hud-float": "",
					"data-open": visible,
					"data-disabled": chatTab ? undefined : "true",
					// HUD 面板位于标题栏下方，开合不改变入口位置；仅在官方边栏展开时避让。
					style: { right: `${sidebarInset}px` },
					// v0.24.2：非「对话」标签页禁用。
					disabled: !chatTab,
					"aria-label": chatTab ? t(visible ? "hudHidePanel" : "hudShowPanel") : t("hudChatOnly"),
					onClick: () => toggleHud(ctx),
				}, react.createElement(Icon, { name: "hud-toggle", size: 15, color: visible && chatTab ? undefined : "var(--dsw-alias-label-tertiary)" }));
				// v0.24.3：与头部按钮同一套官方 Tooltip；按钮本身是固定定位，官方气泡按锚点矩形自行定位，无需额外包裹。
				return HudTooltip({
					label: chatTab ? t(visible ? "hudHidePanel" : "hudShowPanel") : t("hudChatOnly"),
					side: "bottom",
					align: "end",
					delayMs: 200,
					children: button,
				});
			}

			/** 会话根节点左缘（像素）；测不到或越界返回 null。 */
			function conversationLeftEdge(root) {
				const target = root ?? resolveConversationRoot();
				if (target === null || target === undefined || typeof target.getBoundingClientRect !== "function") return null;
				let left = NaN;
				try { left = Math.round(target.getBoundingClientRect().left); } catch { return null; }
				return Number.isFinite(left) && left >= 0 ? left : null;
			}

			// —— HUD 面板壳（监听 open 状态，关闭即卸载）——
			// 浮窗与侧栏的容器由 DSH 管理，HUD 只注册内容。
			function registerHudContentTab(kind, titleKey, Body, Title) {
				const register = (scope) => scope.effect(() =>
					scope.get("sidebarRightTabs")?.register?.({ id: kind, kind, title: () => t(titleKey) }),
				`dsh-awesome-hud: ${kind} tab`);
				if (typeof ctx.inject === "function") ctx.inject(["sidebarRightTabs"], register);
				else register(ctx);
				ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({ name: "sidebar.right.pane.tab", key: kind }, Body));
				if (Title) {
					ctx.slots.inject("sidebar.right.pane.tab.title", () => ctx.slots.register({ name: "sidebar.right.pane.tab.title", key: kind }, Title));
				}
			}
			registerHudContentTab(GIT_FILES_TAB, "gitFilesPanelTitle", GitFilesPanelTab);
			registerHudContentTab(PLAN_TAB, "plansModule", PlanFloatTab, PlanFloatTitle);
			registerHudContentTab(NOTE_EDITOR_TAB, "noteEditDialogTitle", NoteFloatTab);

			ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "awesome-hud",
				order: 70,
				label: () => t("hudLabel"),
				locale: NS,
			}, function HudPanelRoot({ useSessionPendingInteraction, usePanelInfo, renderFactorySlot }) {
				const conversationActive = usePanelInfo((info) => info.activePanelId === null);
				const blankSessionsStore = ctx.get("sessions")?.list;
				const blankSnap = useSnapshot(blankSessionsStore, (s) => s, null);
				const binding = useSnapshot(ctx.uiSession?.adapter?.current, (s) => s, null);
				const current = activeSessionId(binding, blankSnap);
				const newSession = isNewSessionPage(blankSnap, current);
				const scopeSessionId = newSession ? undefined : current;
				// 首帧用只读 peek 拿到目标会话自己的展开记忆，再叠加右侧栏互斥得到派生可见性，
				// 避免刷新后先闪一下错误值或与已展开的右侧栏重叠。
				const [visible, setVisible] = react.useState(() => peekHudOpen(scopeSessionId) && !getSidebarExpanded() && !getOfficialPanelOpen());
				// A 方案：预留不再改写内容宽度，官方停靠探针始终可用，不再需要「托底壳」。
				// 卡片样式关闭时保留 160ms 挂载做退场动画，时长与官方会话面板一致。
				const [rendered, setRendered] = react.useState(visible);
				const [closing, setClosing] = react.useState(false);
				// v0.24.2：浮层状态（窄窗口或右侧栏展开时手动点开 / 点外部关闭）。
				// 形态不再需要单独的窄窗标记：hudOverlayOpen 只可能在浮层资格成立时为真。
				const [overlay, setOverlay] = react.useState(() => hudOverlayOpen);
				react.useEffect(() => {
					const sync = () => {
						refreshHudNarrow();
						const nextVisible = isHudVisible();
						// 退场期间保留上次显示的定位方式，避免边栏样式突然吸附到窗口右缘。
						if (nextVisible) setOverlay(hudOverlayOpen);
						setVisible(nextVisible);
					};
					const stopHud = subscribeHud(sync);
					const stopSidebar = subscribeSidebar(sync);
					// 侧位会参与 isHudVisible 的左侧抽屉判定，面板设置变化后同步一次可见性。
					const stopPanel = subscribePanelPrefs(sync);
					return () => { stopHud(); stopSidebar(); stopPanel(); };
				}, []);
				// 窄窗口测量：监听窗口尺寸与会话区宽度变化；进入窄窗口自动隐藏，恢复宽屏后按记忆重新展示。
				react.useEffect(() => {
					if (typeof window === "undefined") return undefined;
					let frame = null;
					const schedule = () => {
						if (frame !== null) return;
						frame = window.requestAnimationFrame(() => {
							frame = null;
							refreshHudNarrow();
						});
					};
					const target = resolveConversationRoot();
					const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
					if (target !== null) observer?.observe(target);
					else if (typeof document !== "undefined") observer?.observe(document.body);
					window.addEventListener("resize", schedule);
					schedule();
					return () => {
						window.removeEventListener("resize", schedule);
						observer?.disconnect();
						if (frame !== null) window.cancelAnimationFrame(frame);
					};
				}, [scopeSessionId, conversationActive]);
				// 浮层（窄窗口或右侧栏展开）：点击面板与入口按钮以外区域直接关闭，对齐官方会话面板。
				react.useEffect(() => {
					// 退场时只保留位置，停止处理浮层外点击。
					if (!visible || !overlay || typeof document === "undefined") return undefined;
					const onPointerDown = (event) => {
						const target = event.target;
						if (target instanceof Element && (target.closest(".hud-panel") !== null || target.closest(".hud-btn-float") !== null || target.closest("[data-hud-toggle]") !== null)) return;
						// v0.24.3：官方开关不在这里关浮层——让位统一交给「官方确认渲染」的观察器，
						// 否则官方没打开时 HUD 先消失，用户会两头都空。
						if (target instanceof Element && target.closest("[data-session-panel-toggle]") !== null) return;
						// 设置弹窗、便笺菜单等由 HUD 自己 portal 到 body：点它们不算「面板以外」，避免误关浮层。
						if (target instanceof Element && target.closest("[class*='hud-']") !== null) return;
						// 官方「本地变更」的菜单渲染在 body，选中菜单项前保留 HUD 浮层。
						if (target instanceof Element && target.closest('[data-menu-material][role="menu"]') !== null
							&& document.querySelector('[data-hud-local-changes] [aria-expanded="true"]') !== null) return;
						if (target instanceof Element && target.closest('[role="presentation"]:has([data-plugin-update])') !== null) return;
						setHudOverlayOpen(false);
					};
					document.addEventListener("pointerdown", onPointerDown, true);
					return () => document.removeEventListener("pointerdown", onPointerDown, true);
				}, [overlay, visible]);
				// A 方案：关闭时先释放正文预留并保留 160ms 挂载做退场；期间重新打开则撤销关闭。
				react.useEffect(() => {
					if (visible) {
						setRendered(true);
						setClosing(false);
						if (typeof hudLayoutReapply === "function") hudLayoutReapply();
						return undefined;
					}
					if (!rendered) return undefined;
					setClosing(true);
					// 与官方一致：关闭开始时立即释放预留，正文/输入框与面板退场同时做 160ms 动画；
					// 面板本身保留到退场结束再卸载，期间不会瞬间消失造成重叠。
					if (typeof hudLayoutRelease === "function") hudLayoutRelease();
					const timer = window.setTimeout(() => {
						setClosing(false);
						setRendered(false);
					}, HUD_PANEL_ANIM_MS);
					return () => window.clearTimeout(timer);
				}, [visible, rendered]);
				// 开合状态按会话独立：会话/页面切换后（在 effect 中，避免渲染期跨根更新）
				// 切换作用域；变更即通知所有订阅者（标题栏按钮 / 悬浮按钮 / 面板本体）。
				// 新建会话页（无会话 / blank：未开始的空会话）语义：
				//   1) 右上角展示固定悬浮入口按钮（该页不渲染 conversation.session.header，原按钮缺失）；
				//   2) 从隐藏开始（该页状态只存内存，不写 localStorage）；
				//   3) 用户在该页手动展开后保持展开，直到离开该页或自行收起。
				// 进入真实会话后加载该会话自己的记忆状态。面板位置与已有会话完全一致（固定贴右侧）。
				react.useEffect(() => {
					activateHudScope(scopeSessionId);
				}, [scopeSessionId]);
				// 新会话页兜底：作用域切换本身已按「新建会话页默认展示/隐藏」初始化，这里再对齐一次，
				// 覆盖「首次判定时 store 尚未就绪」等边角情形（只改内存态，不写 localStorage）。
				react.useEffect(() => {
					if (newSession) setHudOpenTransient(panelPrefs.newSessionOpen);
				}, [newSession]);
				// 插件管理等全局主页面与会话共用 overlay，非会话页不得露出 HUD。
				if (!conversationActive) return null;
				return react.createElement(react.Fragment, null,
					newSession ? react.createElement(HudFloatingButton, null) : null,
					rendered
						? react.createElement(HudErrorBoundary, null, react.createElement(HudPanel, {
							useSessionPendingInteraction,
							closing,
							overlayMode: overlay,
							renderFactorySlot,
						}))
						: null,
					react.createElement(ToastLayer, null));
			}));
		}

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
