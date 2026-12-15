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
		let primitives = null;
		try { primitives = require("@deepseek-ai/dsh-client-ui-primitives"); } catch { primitives = null; }
		/** 取官方图标组件；缺失时返回 null（不校验类型：memo/forwardRef 组件是对象，React 一样能渲染）。 */
		function officialIcon(name) {
			if (primitives === null || primitives === undefined) return null;
			const component = primitives[name];
			return component === null || component === undefined ? null : component;
		}
		// 布局推挤必须在同一提交内应用/清理（侧栏展开→面板卸载→同步移除正文留白），
		// 因此优先使用 useLayoutEffect；缺失时回退 useEffect，不引入额外依赖。
		const useLayoutEffect = typeof react.useLayoutEffect === "function" ? react.useLayoutEffect : react.useEffect;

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
		const FOLD_MODULE_KEYS = Object.freeze(["context", "usage", "git", "outputs", "subagents", "tasks", "plans", "mcp", "note", "todo", "plugins"]);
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
		const PANEL_SIDES = ["left", "right"];
		// v0.20.0：面板样式（card 圆角卡片 / sidebar 通高贴边边栏）；默认 card，与宿主 settings.js 同规则。
		const PANEL_STYLES = ["card", "sidebar"];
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
		/** 便笺条数上限：允许 5–20，默认 5（可在 HUD 设置 → 便笺 中调整）。 */
		const NOTE_COUNT_MIN = 5;
		const NOTE_COUNT_MAX = 20;
		const NOTE_COUNT_DEFAULT = 5;
		// v0.22.0：「产物」模块设置——最大展示数量与监控格式的上限/默认值，
		// 与宿主 lib/settings.js 的同名常量保持一致（宿主侧才是权威校验方）。
		const OUTPUT_COUNT_MIN = 5;
		const OUTPUT_COUNT_MAX = 20;
		const OUTPUT_COUNT_DEFAULT = 10;
		const OUTPUT_EXT_MAX_TAGS = 40;
		const OUTPUT_EXT_MAX_LENGTH = 10;
		/** 默认监控格式（与宿主 DEFAULT_OUTPUT_EXTENSIONS 完全一致，共 21 项；v0.23.0 起不再含压缩包）。 */
		const DEFAULT_OUTPUT_EXTENSIONS = Object.freeze([
			"html", "md", "pdf", "docx", "doc", "txt",
			"csv", "xlsx", "pptx", "xls", "ppt",
			"jpg", "jpeg", "png", "gif", "webp", "svg",
			"mp4", "mov", "webm", "m4v",
		]);
		// —— v0.23.0：「产物」模块新增手动添加 / 删除隐藏 ——
		/** 升级迁移时从已保存列表剔除的压缩包格式（与宿主 OUTPUT_ARCHIVE_EXTENSIONS 一致）。 */
		const OUTPUT_ARCHIVE_EXTENSIONS = Object.freeze(["zip", "tar", "gz", "tgz", "rar", "7z"]);
		/** 手动添加文件条数上限（与宿主 OUTPUT_MANUAL_MAX 一致）。 */
		const OUTPUT_MANUAL_MAX = 50;
		/** 本会话「已删除」隐藏表上限（与宿主 OUTPUT_HIDDEN_MAX 一致）。 */
		const OUTPUT_HIDDEN_MAX = 200;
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
		/**
		 * v0.21.0：便笺内容编辑弹窗。
		 * 设置默认关闭；开启后点击便笺条打开弹窗，模块保持列表视图。
		 * 弹窗正文固定高度（不显示拖动柄），窄屏按 50vh 收口。
		 */
		const NOTE_POPUP_EDIT_DEFAULT = false;
		const NOTE_DIALOG_AREA_HEIGHT = 240;
		/** v0.21.0：「恢复默认设置」三项菜单的宽度（文案较长，需比通用菜单宽）。 */
		const RESET_MENU_WIDTH = 248;
		/** v0.21.0：「更新日志」页最多保留/展示的版本数，更旧的记录从数据源删除。 */
		const CHANGELOG_MAX_VERSIONS = 20;
		/** v0.21.0：「git变更」模块设置——变更文件查看方式（list 列表 / tree 文件树）。 */
		const GIT_VIEW_DEFAULT = "list";
		const GIT_TREE_INDENT = 12;
		// v0.23.3：便笺内的 `/` 技能菜单与 `@` 文件/会话引用菜单。
		/** 查询去抖：连续输入时只发最后一次候选请求。 */
		const NOTE_TRIGGER_DEBOUNCE_MS = 120;
		/** 菜单最多展示的候选数，避免超长列表拖慢面板。 */
		const NOTE_TRIGGER_MAX_ITEMS = 300;
		/** 技能候选按会话缓存 60 秒，打开菜单不必每次都请求宿主。 */
		const NOTE_SKILL_CACHE_MS = 60000;

		/** 便笺条数上限收敛：取整并夹到 5–20；非数字回默认 5。 */
		function normalizeNoteMaxCount(value) {
			const number = typeof value === "number" ? value : Number(value);
			if (!Number.isFinite(number)) return NOTE_COUNT_DEFAULT;
			return Math.min(NOTE_COUNT_MAX, Math.max(NOTE_COUNT_MIN, Math.round(number)));
		}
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
		const NEW_SESSION_MODULE_KEYS = ["balance", "git", "mcp", "note", "todo", "plugins"];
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
		// v0.23.3：MCP 默认紧邻「插件」上方（顺序调整仅影响默认值，用户自定义顺序不变）。
		const MODULE_KEYS = ["context", "balance", "outputs", "git", "subagents", "tasks", "plans", "note", "todo", "mcp", "plugins"];
		// v0.23.3：调整前的默认顺序，仅用于「从未自定义」时的一次性迁移。
		const LEGACY_MODULE_KEYS = ["context", "balance", "outputs", "git", "subagents", "tasks", "plans", "mcp", "note", "todo", "plugins"];
		// v0.20.1：「用量设置」的三行数据开关（「跳转」按钮已移除），与 host lib/settings.js 保持一致。
		const USAGE_SETTING_KEYS = ["deepseek", "opencode", "codex"];
		// v0.20.1：「用量模块折叠后展示信息」的可选值（与 host settings.js 同规则）。
		const USAGE_FOLDED_VALUES = ["none", "deepseek", "oc-5h", "oc-1w", "oc-1m", "codex-5h", "codex-1w"];
		const USAGE_FOLDED_DEFAULT = "none";
		function normalizeUsageFolded(value) {
			return USAGE_FOLDED_VALUES.includes(value) ? value : USAGE_FOLDED_DEFAULT;
		}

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

		const zh = {
			hudLabel: "HUD面板",
			hudOpen: "展开 HUD 面板",
			hudClose: "收起 HUD 面板",
			hudNewSessionOpen: "展开 HUD 面板（新建会话）",
			// v0.24.2：非「对话」标签页时按钮禁用并显示该原因。
			hudChatOnly: "仅「对话」标签页可用",
			// v0.24.3：入口按钮的官方悬停气泡文案，随面板开合切换。
			hudShowPanel: "显示 HUD 面板",
			hudHidePanel: "隐藏 HUD 面板",
			// v0.24.3：名称区与文件行的「···」更多操作入口。
			moreActions: "更多",
			// v0.24.3：名称悬停框的时间与状态文案（对齐官方左边栏）。
			hoverCreatedAt: "创建于 {time}",
			hoverTimeAgo: "{time}前",
			timeNow: "刚刚",
			timeMinutes: "{n} 分钟",
			timeHours: "{n} 小时",
			timeDays: "{n} 天",
			timeMonths: "{n} 个月",
			timeYears: "{n} 年",
			dateYmd: "{y}年{m}月{d}日",
			statusIdle: "空闲中",
			// v0.23.2：最近一次回合以 error 结束后的会话失败状态。
			statusFailed: "失败",
			statusRunning: "任务中",
			statusApproval: "待审批",
			statusAnswer: "待回答",
			statusSubagents: "等待子任务",
			// v0.25.1：活动状态标签追加实时用时；中文单位不补前导零。
			statusElapsedSuffix: "：用时 {duration}",
			statusElapsedSeconds: "{n} 秒",
			statusElapsedMinutes: "{m} 分 {s} 秒",
			statusElapsedHours: "{h} 小时 {m} 分 {s} 秒",
			workspaceFallback: "未命名工作区",
			contextModule: "上下文",
			contextCompress: "压缩",
			contextOccupancy: "{used} / {limit}（{percent}%）",
			// v0.21.6：上下文分段条的七类明细（与 dsh-context 的分类对齐）
			contextCatSystem: "系统提示词",
			contextCatTools: "工具定义",
			contextCatUser: "用户消息",
			contextCatInject: "注入内容",
			contextCatSkill: "技能注入",
			contextCatAssistant: "助手消息",
			contextCatTool: "工具结果",
			contextStatsTitle: "会话统计",
			contextStatsLlmTime: "模型用时",
			contextStatsToolTime: "工具调用用时",
			contextStatsTtft: "首 token 平均（TTFT）",
			contextStatsTps: "输出速度（TPS）",
			contextStatsCounts: "{turns} 轮 {steps} 步",
			contextStatsCountsSpeed: "{turns} 轮 {steps} 步 · {tps} tok/s",
			contextUsageTitle: "Token 用量",
			contextUsageCacheHit: "缓存命中",
			contextUsageUncached: "未缓存输入",
			contextUsageCacheRead: "缓存读取",
			contextUsageCacheWrite: "缓存写入",
			contextUsageOutput: "输出",
			contextUsageLine: "{total} tok · 缓存命中 {percent}%",
			contextUsageLineNoCache: "{total} tok",
			contextDurationSeconds: "{seconds} 秒",
			contextDurationMinutes: "{minutes} 分 {seconds} 秒",
			settingsContextTitle: "「上下文」模块设置",
			settingsContextBarStyle: "始终显示分段进度条",
			settingsContextStats: "显示「会话统计」",
			settingsContextUsage: "显示「Token 用量」",
			settingsContextStatsHint: "在进度条下方展示会话轮/步与 tok/s",
			settingsContextUsageHint: "在进度条下方展示 Token 总量与缓存命中",
			settingsContextBarStyleHint: "默认单色，开启后始终显示分段进度条",
			settingsContextBreakdown: "始终显示占用明细",
			settingsContextBreakdownHint: "开启后在进度条下方常驻展示七类占用明细与占比",
			// v0.22.3：折叠上下文模块时保留进度条（默认开启），压缩与交接入口隐藏。
			settingsContextKeepBar: "折叠时保留进度条",
			settingsContextKeepBarHint: "折叠上下文模块后仍显示占用进度条，压缩与交接按钮隐藏",
			// v0.21.2：左栏卡片的置顶按钮（同时只允许一个模块置顶）
			settingsPinModule: "置顶该模块",
			settingsUnpinModule: "取消置顶该模块",
			settingsPinOccupied: "已有其它模块置顶，先取消置顶再试",
			settingsPinLocked: "本页不展示该模块，请在会话页置顶",
			settingsPinDisabled: "模块已关闭，无法置顶",
			settingsDragPinned: "置顶的模块固定在第一位",
			contextCompressing: "压缩中…",
			// v0.21.2：「压缩」右侧下拉菜单与「交接」子代理
			contextHandoffMenu: "更多上下文操作",
			contextHandoff: "交接",
			handoffLabel: "交接文档",
			handoffStarted: "已开始生成交接文档",
			handoffFailed: "交接失败：{detail}",
			handoffNoAgent: "该会话没有运行中的代理，暂不能交接",
			handoffUnsupported: "当前 DSH 未启用 fork 子代理，暂不能交接",
			contextCompressed: "压缩完成",
			contextBusy: "会话正在运行，无法压缩",
			contextFailed: "压缩失败：{detail}",
			contextUnavailable: "压缩服务不可用",
			contextCompactBiliManaged: "billion-context插件已接管官方compact指令，无法进行手动压缩",
			settingsSaveFailed: "设置保存失败：{detail}",
			settingsOpenFailed: "无法打开账户设置，请从账号菜单进入设置",
			gitModule: "git 变更",
			outputsModule: "产物",

			outputsExpandRest: "展开其余 {count} 个文件",
			plansExpandRest: "展开其余 {count} 条计划",
			subagentsExpandRest: "展开其余 {count} 个子代理",
			listCollapse: "收起",
			outputsOpenFailed: "无法在右侧栏打开该文件。",
			outputsExtLabel: "扩展名 {ext}",
			outputsMenuLabel: "产物操作",
			chatAddToChat: "添加至聊天",
			// v0.21.6：产物与 Git 共用同一套「添加至聊天」反馈文案，键名不再带 outputs 前缀。
			chatAddDone: "已添加至聊天输入框。",
			chatAddNoTarget: "当前页面没有可用的聊天输入框。",
			chatAddFailed: "无法把该文件添加到聊天输入框。",
			chatAddUnsupported: "该文件路径无法用 @ 引用。",
			chatAddOutside: "该文件不在会话工作区内，无法用 @ 引用。",
			// v0.23.0：产物模块手动添加文件。
			outputsAddFile: "添加文件",
			outputsAddHint: "仅支持当前工作区内的文件；相对路径以工作区根目录为基准",
			outputsAddPlaceholder: "输入文件相对路径/绝对路径",
			outputsAddConfirm: "确定",
			outputsAddCancel: "取消",
			outputsAddOutside: "仅支持添加当前工作区内的文件",
			outputsAddDirectory: "只能添加文件，不能添加文件夹",
			outputsAddMissing: "文件不存在",
			outputsAddInvalid: "路径格式无效",
			outputsAddDuplicate: "该文件已在产物模块中",
			outputsAddLimit: "最多手动添加 {count} 个文件",
			outputsAddFailed: "添加失败：{detail}",
			outputsAddUnsupported: "宿主尚未加载手动添加接口，请重启 DSH 后再试",
			outputsAddDone: "已添加 {path}",
			outputsRemove: "不再显示该文件",
			outputsRemoveConfirm: "隐藏该文件？",
			outputsEmpty: "当前会话暂无产物文件",
			chatAddToOutputs: "添加至产物模块",
			chatAddToOutputsDone: "已添加至产物模块。",
			chatAddAlreadyOutputs: "该文件已在产物模块中。",
			// v0.22.0：与 DSH 官方文件菜单同名的两个动作（浮窗打开 / 默认应用打开）。
			outputsOpenInFloat: "在浮窗中打开",
			outputsOpenDefaultApp: "使用默认应用打开",
			outputsOpenWithApp: "用 {app} 打开",
			outputsOpenAppFailed: "无法打开该文件：{detail}",
			outputsOpenAppUnavailable: "宿主未提供应用打开接口",
			outputsOpenAppTimeout: "打开请求超时，请确认应用是否已启动。",
			outputsOpenFloatFailed: "无法在浮窗中打开该文件。",
			outputsCopyName: "复制文件名称",
			outputsCopyRelativePath: "复制文件相对路径",
			outputsCopyAbsolutePath: "复制文件绝对路径",
			outputsAbsolutePathUnavailable: "当前 DSH 版本不提供绝对路径，请重启 DSH。",
			outputsRevealFailed: "无法在文件管理器中显示该文件：{detail}",
			// v0.22.0：宿主进程仍是旧版（没有 workspace/reveal-dir 路由）时的提示。
			revealDirNeedsRestart: "宿主尚未加载目录定位接口，请重启 DSH 后再试",
			copiedOutputName: "已复制文件名称",
			copiedOutputRelativePath: "已复制相对路径",
			copiedOutputAbsolutePath: "已复制绝对路径",
			gitGraph: "git graph",
			// v0.22.3：Git graph 右上角的「定位到 Head」按钮。
			gitGraphLocateHead: "定位到 Head",
			gitSummary: "{modified} 修改 · {added} 新增 · {deleted} 删除 · {untracked} 未跟踪",
			gitChangedCount: "{count}",
			gitGraphFailed: "git graph 加载失败",
			graphLoading: "加载中…",
			graphEmpty: "当前仓库还没有任何提交",
			graphFilesNone: "无文件变更",
			graphLoadMore: "加载更多",
			graphLoadingMore: "加载下一页…",
			graphAllLoaded: "已显示全部提交",
			graphRetry: "重试",
			copyShortHash: "复制短哈希",
			copyFullHash: "复制完整哈希",
			copyMessage: "复制提交信息",
			copiedShortHash: "已复制短哈希",
			copiedFullHash: "已复制完整哈希",
			copiedMessage: "已复制提交信息",
			copyFailed: "复制失败：{detail}",
			gitMergeToCurrent: "合并至当前分支",
			gitMergeDone: "已合并「{commit}」至当前分支",
			gitMergeUpToDate: "该提交已包含在当前分支，无需合并",
			gitMergeLocalChanges: "本地修改将阻止合并：{files}（请先提交或暂存）",
			gitMergeConflict: "合并冲突，已自动回滚：{files}",
			gitMergeFailed: "合并失败：{detail}",
			gitBranchCreateHere: "从此处创建分支",
			gitBranchCreatedHere: "已从 {commit} 创建并切换到分支「{branch}」",
			gitBranchCreateBlocked: "Git 操作进行中，暂不能创建分支",
			gitResetSoft: "reset(soft)-保留暂存",
			gitResetMixed: "reset(mix)-取消暂存",
			gitResetHard: "reset(hard)-撤回更改",
			gitResetConfirm: "确认？",
			gitResetCancel: "取消",
			gitResetChecking: "正在检查重置条件…",
			gitResetCheckFailed: "无法检查重置条件",
			gitResetCurrentHead: "当前版本无需回退",
			gitResetNotCurrentAncestor: "仅可重置到当前分支历史中的提交",
			gitResetDetachedHead: "当前未检出本地分支，无法重置分支",
			gitResetOperationInProgress: "请先完成或中止当前 Git 操作",
			gitResetHardWarning: "将撤回已跟踪文件的未提交修改；未跟踪文件不会被删除",
			gitResetSoftDone: "已以 reset --soft 回退至 {commit}",
			gitResetMixedDone: "已以 reset --mixed 回退至 {commit}",
			gitResetHardDone: "已以 reset --hard 回退至 {commit}",
			gitResetFailed: "重置失败：{detail}",
			sessionRename: "重命名",
			sessionRenameDone: "已重命名",
			sessionRenameFailed: "重命名失败：{detail}",
			sessionRenameUnavailable: "会话服务不可用，无法重命名",
			// v0.18.1：工作区/会话标题悬浮菜单与内联改名
			workspaceMenuLabel: "工作区操作",
			workspaceMenuRename: "重命名工作区",
			workspaceMenuRevealFinder: "在 Finder 中显示",
			workspaceMenuRevealExplorer: "在资源管理器中显示",
			workspaceMenuRevealFolder: "在文件夹中显示",
			workspaceMenuCopyPath: "复制工作区路径",
			workspaceRenameTitle: "重命名工作区",
			workspaceRenameDone: "工作区已重命名",
			workspaceRenameFailed: "重命名工作区失败：{detail}",
			workspaceRenameUnregistered: "当前目录未注册为工作区，无法重命名",
			workspaceRenameServiceDown: "工作区服务不可用，无法重命名",
			workspaceRenameConflict: "工作区名称「{name}」已被占用",
			workspacePathMissing: "当前工作区没有可用路径",
			revealUnavailable: "宿主环境不支持打开本地文件管理器",
			revealFailed: "无法显示文件位置：{detail}",
			copiedWorkspacePath: "已复制工作区路径",
			sessionMenuLabel: "会话操作",
			sessionMenuPin: "置顶会话",
			sessionMenuUnpin: "取消置顶",
			sessionMenuRename: "重命名",
			sessionMenuFork: "分支会话",
			sessionMenuCopyId: "复制会话 ID",
			sessionMenuCopyName: "复制会话名称",
			sessionMenuArchive: "归档会话",
			sessionPinDone: "已置顶会话",
			sessionUnpinDone: "已取消置顶",
			sessionPinFailed: "置顶操作失败：{detail}",
			sessionPinUnavailable: "会话服务不可用，无法置顶",
			sessionPinArchived: "会话已归档，无法置顶",
			sessionForkDone: "已创建分支会话",
			sessionForkFailed: "分支会话失败：{detail}",
			sessionForkNeedsOpen: "该会话需要迁移后才能分支，请先打开它",
			sessionForkUnavailable: "会话服务不可用，无法分支",
			sessionArchiveDone: "已归档会话",
			sessionArchiveFailed: "归档会话失败：{detail}",
			sessionArchiveUnavailable: "会话服务不可用，无法归档",
			sessionArchiveArchived: "会话已归档",
			copiedSessionId: "已复制会话 ID",
			copiedSessionName: "已复制会话名称",
			subagentsModule: "子代理任务",
			subagentRunning: "执行中",
			subagentDone: "已完成",
			subagentFailed: "失败",
			// v0.23.3：子代理行悬停 @ 引用到输入框。
			subagentAddToInput: "引用到输入框",
			subagentMentionFailed: "插入子代理引用失败",
			subagentOpenFailed: "无法打开子代理会话",
			tasksModule: "任务",
			tasksExpandDone: "展开已完成任务",
			taskDone: "已完成",
			taskTodo: "待完成",
			mcpModule: "MCP",
			mcpNone: "未接入 MCP 服务",
			// 本轮：MCP 分页区上方的「查看全部」入口与全量弹窗。
			mcpViewAll: "查看全部MCP",
			mcpPopupTitle: "已安装MCP",
			mcpToggleFailed: "MCP 切换失败：{detail}",
			// v0.25.0：MCP 行（图标 + 名称 + 失败标签 + 齿轮 + 开关）与连接器直链。
			mcpToggleRestart: "已保存；重启 DSH 后生效",
			mcpFailedTag: "失败",
			mcpOpenSettingsTitle: "设置 {name}",
			mcpOpenSettingsManual: "请在 设置 → 插件 → 连接器 中打开该 MCP 的设置。",
			mcpConnectorFeishu: "飞书",
			mcpConnectorWecom: "企业微信",
			mcpConnectorDingtalk: "钉钉",
			mcpConnectorTencentMeeting: "腾讯会议",
			mcpConnectorNotion: "Notion",
			mcpConnectorTencentDocs: "腾讯文档",
			mcpConnectorLinear: "Linear",
			// v0.23.0：「插件」模块（第三方已安装插件的启用状态与快捷跳转）。
			pluginsModule: "插件",
			pluginsPendingUpdate: "待更新",
			pluginsUpdateTitle: "有新版本 v{version}",
			// v0.23.3：待更新标签独立展示（不覆盖版本号）、弹窗入口与空态。
			pluginsPopupTitle: "已安装插件",
			pluginsViewAll: "查看全部插件",
			pluginsSelfLocked: "本插件不能在此关闭",
			pluginsEmpty: "暂无已安装的第三方插件",
			pluginsToggleFailed: "插件启停失败：{detail}",
			pluginsToggleRestart: "已保存；重启 DSH 后生效",
			pluginsOpenManual: "请在 设置 → 插件 中找到该插件。",
			pluginsPrevPage: "上一页",
			pluginsNextPage: "下一页",
			settingsTitle: "HUD 设置",
			settingsModules: "展示模块",
			settingsPanelTitle: "HUD面板通用设置",
			// v0.20.0：「HUD 面板样式」（卡片 / 边栏），位于「HUD 面板展开位置」上方，默认卡片样式。
			settingsPanelStyle: "HUD 面板样式",
			settingsPanelStyleCard: "卡片样式",
			settingsPanelStyleSidebar: "边栏样式",
			settingsPanelStyleHint: "卡片样式悬浮于页面之上；边栏样式通高贴边，用一条分隔线区分",
			settingsPanelSide: "HUD 面板展开位置",
			settingsPanelSideLeft: "左侧",
			settingsPanelSideRight: "右侧",
			settingsPanelSideHint: "面板显示在正文的左侧或右侧，正文与输入框同步让位",
			settingsPanelNewSessionOpen: "新建会话页默认展示",
			settingsPanelNewSessionOpenHint: "每次进入新建会话页都按此值初始化",
			settingsPanelChatOpen: "聊天会话页默认展示",
			settingsPanelChatOpenHint: "仅影响还没有开合记忆的会话",
			settingsUsageTitle: "「用量」模块设置",
			settingsUsageDeepseek: "DeepSeek 余额",
			settingsUsageOpencode: "OpenCode Go 用量",
			settingsUsageCodex: "codex额度",
			settingsUsageDeepseekHint: "显示 DeepSeek 账户余额",
			settingsUsageOpencodeHint: "显示 OpenCode Go 的 5h/1w/1m 用量",
			settingsUsageCodexHint: "显示 Codex 账户的剩余额度",
			// v0.22.0：「产物」模块设置（最大展示数量 + 监控文件格式）。
			settingsOutputsTitle: "「产物」模块设置",
			settingsOutputsMax: "产物文件最大展示数量",
			settingsOutputsMaxHint: "5–20，默认 10；超过 3 个仍默认折叠",
			settingsOutputsExt: "监控文件格式",
			settingsOutputsExtHint: "仅监控列表中的格式；清空后「产物」模块将隐藏",
			settingsOutputsExtPlaceholder: "输入格式后回车，如 png",
			settingsOutputsExtInvalid: "格式只能包含字母或数字（自动转小写），且不超过 {max} 个字符",
			settingsOutputsExtDuplicated: "格式 {ext} 已在列表中",
			settingsOutputsExtMaxReached: "最多添加 {max} 个格式",
			settingsOutputsExtRemove: "移除格式 {ext}",
			settingsOutputsExtReset: "恢复默认监控格式",
			// v0.23.0：手动添加开关。
			settingsOutputsManualAdd: "允许手动添加文件",
			settingsOutputsManualAddHint: "在产物模块标题旁显示添加文件按钮，可手动添加工作区中的文件至产物模块中。该功能开启后，即使当前产物模块中无产物文件，也会展示产物模块",
			settingsUsageFolded: "用量模块折叠后展示信息",
			settingsUsageFoldedHint: "折叠后在标题右侧展示所选额度",
			settingsUsageFoldedNone: "无（默认）",
			settingsUsageFoldedDeepseek: "DeepSeek余额",
			settingsUsageFoldedOc5h: "opencode go 5小时额度",
			settingsUsageFoldedOc1w: "opencode go 周额度",
			settingsUsageFoldedOc1m: "opencode go 月额度",
			settingsUsageFoldedCodex5h: "codex 5小时额度",
			settingsUsageFoldedCodex1w: "codex周额度",
			usageFoldedValue: "（{value}）",
			guideUsageFolded: "折叠后可在标题右侧展示余额或某项额度。展示内容随设置切换。",
			settingsUsageOpencodeMissing: "需安装并启用 dsh-account-usage",
			settingsUsageOpencodeUnconfigured: "未配置 OpenCode Go 密钥或订阅已失效",
			settingsUsageCodexMissing: "需安装并启用 dsh-codex-subscription",
			// v0.20.1：插件已启用但未登录（原因同样以红字出现在置灰行下方）。
			settingsUsageCodexUnconfigured: "dsh-codex-subscription 已启用但未登录",
			// v0.20.1 修复：插件已停用或接口异常（无法判定具体原因）时的通用原因。
			settingsUsageCodexUnavailable: "dsh-codex-subscription 当前不可用",
			settingsCancel: "取消",
			settingsConfirm: "保存设置",
			settingsReset: "恢复默认",
			settingsDrag: "拖动排序",
			settingsDragHint: "拖动手柄排序（从上到下即面板顺序）",
			settingsModuleLocked: "新建会话页不展示该模块，开关在会话页修改",
			settingsHostOutdated: "宿主半未更新：面板位置、默认开合与便笺弹窗设置暂未持久化，重启 DSH 后生效",
			// v0.21.0：「恢复默认设置」三项菜单（在鼠标位置弹出，只改草稿，仍需保存）。
			settingsResetMenu: "恢复默认设置选项",
			settingsResetAll: "恢复所有设置",
			settingsResetModules: "恢复 hud 模块启用状态、排序",
			settingsResetModuleSettings: "恢复 hud 模块功能设置",
			settingsResetAlreadyDefault: "已是默认值",
			// —— v0.18.5：「使用说明」标签页（按模块分节，中英成对维护）；
			//     v0.19.0 起文案按 ASD-STE100 重写：一句一动作、祈使句写指令、无括号与分号 ——
			settingsGuideTab: "使用说明",
			// —— v0.21.2：说明页改为「小标题 + 每条一行 名称：说明」的紧凑格式 ——
			// 每条固定写成「功能项/展示项：内容说明」，一句一意，不加括号与分号；小标题固定 1–3 个。
			guideGroupModule: "模块说明",
			guidePanelGroupPanel: "HUD 面板",
			guidePanelGroupToggle: "HUD 面板启停按钮",
			guidePanelGroupSettings: "HUD 设置页面",
			guideGitGroupGraph: "graph 页面",
			guideGitGroupCommit: "commit 页面",
			guidePlansGroupPage: "计划清单页面",
			guideNoteGroupEdit: "便笺编辑视图",
			guidePanelTitle: "HUD 面板说明",
			guidePanelEntry: "会话页按钮：会话页右上角的「HUD 面板」按钮开合面板。",
			guidePanelEntryNew: "悬浮按钮：新建会话页使用右侧同位置的悬浮按钮。",
			guidePanelSide: "面板位置：默认在会话区右侧展开，也可以改到左侧。面板展开时正文与输入框让出位置。",
			guidePanelStyle: "面板样式：可选卡片样式或边栏样式，默认卡片样式。边栏样式与正文之间用分隔线区分。",
			guidePanelMemory: "开合记忆：开合状态按会话保存。新建会话页默认收起，默认值可在设置里调整。",
			guidePanelSidebar: "侧栏遮挡：右侧栏展开期间面板临时隐藏。点入口按钮可临时打开浮层面板。右侧栏关闭后按展开侧栏前的状态恢复。",
			guidePanelChatTab: "对话标签页：面板只在会话页的「对话」标签页展示。切到其他标签页时面板隐藏，入口按钮置灰。",
			guidePanelOverlay: "侧栏浮层：右侧栏展开时点入口按钮以浮层打开面板。正文与输入框不让位。点面板外或按钮关闭。",			// v0.24.3：「···」更多入口与官方悬停提示。
			guidePanelMore: "更多入口：名称行与文件行悬浮时右侧出现「···」按钮。点开与右键相同的菜单。",
			guidePanelHover: "悬停提示：名称与模块信息框贴在 HUD 面板外侧。入口按钮悬停 200ms 后显示官方气泡。信息框离开热区后延迟收起，移入后可选取文字。",
			guideOfficialPanel: "官方面板：与 HUD 面板互斥，一方打开时另一方隐藏。点官方开关会先让出停靠空间再放行。右侧栏合上后，HUD 自动恢复展开。",
			guidePanelNewSession: "新建会话页模块：只展示会话、用量、git、便笺、待办、MCP 与插件。",
			guidePanelFold: "折叠模块：点模块标题折叠或展开。会话模块不能折叠。折叠状态按会话保存。",
			guidePanelPin: "置顶：点卡片上的图钉可置顶该模块。置顶模块显示在会话下方。",
			guidePanelSettingsEntry: "入口：点会话模块右上角的齿轮打开设置。顶部「使用说明」打开本页。",
			guidePanelSettingsLayout: "显隐与排序：左栏勾选模块控制显隐。拖动卡片手柄排序，从上到下就是面板顺序。",
			guidePanelSettingsPin: "置顶：左栏每张卡片的图钉可置顶该模块，同时只允许一个。",
			guidePanelSettingsCards: "右栏卡片：右栏有八张设置卡片。依次是 HUD 面板、上下文、用量、产物、git 变更、便笺、MCP 与插件。",
			guidePanelSettingsSave: "保存与重置：有改动时「保存设置」可点，关闭与 Esc 不保存。左下角「恢复默认」在鼠标位置弹出重置选项。",
			guidePanelSettingsLocked: "新建页限制：新建会话页不展示的模块置灰。开关按真实状态显示，不能修改。",
			guidePanelSettingsChangelog: "更新日志：顶部「更新日志」标签打开版本记录页。当前版本号右侧有「最新」标签。",
			guidePanelSettingsDisabled: "置灰原因：设置项不可用时置灰，说明文字用红色写明原因。",
			guidePanelNoSelect: "不可选中：面板与设置页文字不可选中。使用说明与更新日志仍可选中。",
			guideSessionTitle: "会话模块",
			guideSessionShowNames: "名称与状态：显示工作区名称、会话名称与会话状态。状态有任务中、待审批、待回答、等待子任务、失败与空闲中。进行中或等待处理的状态显示实时用时。",
			guideSessionShowModel: "模型标签：模型提供商、模型名与思考等级合并成一个标签。标签按等级着色。",
			guideSessionShowTeam: "团队标签：团队协作开启后，模型标签右侧追加紫色 Agent Team。",
			sessionEffortSeparator: "：",
			sessionEffortDefault: "Default",
			// v0.21.9：开启官方「智能体团队协作」后，模型标签右侧追加的紫色标签与悬停说明。
			sessionTeamBadge: "Agent Team",
			sessionTeamTitle: "本会话已开启智能体团队协作",
			guideSessionWorkspaceMenu: "工作区菜单：点工作区名称打开菜单。菜单项有重命名、在文件管理器中显示与复制路径。",
			guideSessionSessionMenu: "会话菜单：点会话名称打开菜单。菜单项有置顶、重命名、分支会话、复制 ID、复制名称与归档。",
			guideSessionRename: "重命名：选择后名称原位变为输入框，状态标签隐藏。按 Enter 保存，按 Esc 取消，点其他位置也保存。",
			guideSessionNewPage: "新建会话页：不显示会话标题与状态徽标。",
			guideContextTitle: "上下文模块",
			guideContextShowBar: "占用进度条：颜色表示占用率。0% 到 40% 为绿色，40% 到 90% 为黄色，超过 90% 为红色。",
			guideContextShowRatio: "占用比例：标题右侧显示当前占用、最大上下文与占用率。点标题行折叠或展开模块。",
			guideContextShowLines: "两行统计：第一行是会话统计，含轮数、步数与 tok/s。第二行是 Token 用量，含总量与缓存命中。",
			guideContextHoverBar: "进度条分段：悬浮显示七类明细与占比，占比保留一位小数。七类依次是系统提示词、工具定义与用户消息。另有注入内容、技能注入、助手消息与工具结果。",
			guideContextHoverLines: "明细悬浮：鼠标悬浮在两行上显示完整统计与用量明细。",
			guideContextHoverPanel: "提示位置：上下文明细与统计提示贴面板外侧。",
			guideContextCompress: "压缩：会话空闲时可点。任务进行中或正在压缩时置灰，压缩时按钮显示压缩中。billion-context 接管时不可手动压缩。",
			guideContextHandoff: "交接：点压缩右侧的下拉菜单。子代理会把交接文档写进工作区的 docs/handoff 目录。",
			guideContextFoldedBar: "折叠保留进度条：折叠后显示进度条，压缩与交接按钮隐藏。",
			guideUsageTitle: "用量模块",
			guideUsageShowDeepseek: "DeepSeek 余额：始终展示，没有数据时显示 —。",
			guideUsageShowOpencode: "OpenCode 用量：OpenCode Go 三个窗口的用量百分比。",
			guideUsageShowCodex: "Codex 额度：已订阅时显示 5 小时与每周额度。未订阅时显示免费额度。有 gpt-reserve 额度时追加一行。",
			guideUsageClick: "点击跳转：点余额或百分比打开对应的设置页。",
			guideUsageFolded: "折叠后信息：折叠后标题右侧展示余额或某项额度。展示内容随设置切换。",
			guideUsagePlugins: "关联插件：DeepSeek 余额与 OpenCode 用量来自 dsh-account-usage。Codex 额度来自 dsh-codex-subscription。点地址可打开仓库。",
			guideOutputsTitle: "产物模块",
			guideOutputsShowList: "列表内容：本会话的产物文件。来源有写文件、交付文件、生成图片与手动添加。终端命令生成的文件不收录。",
			guideOutputsShowOrder: "排序与条数：列表按最后改动时间倒序。默认显示 3 个，其余可展开。最大数量默认 10，可设 5 到 20。",
			guideOutputsManualAdd: "添加文件：设置开启后标题旁显示按钮。开启后没有产物时仍显示空态。关闭后无产物时隐藏模块。",
			guideOutputsManualRules: "添加规则：输入工作区相对路径或绝对路径。按回车确认，按 Esc 取消。手动条目不看监控格式。",
			guideOutputsManualLimit: "数量上限：同一会话最多添加 50 个。",
			guideOutputsManualError: "错误提示：路径不存在、是目录或已在列表时提示。超出上限也提示。工作区外路径带红色圆点与浅红背景。",
			guideOutputsRemove: "移除：产物行悬停操作栏里的垃圾桶按钮。点它后需再点确认或取消。只在本会话隐藏，文件再次改动后重现。",
			guideOutputsHover: "悬停信息：文件行停留 0.2 秒。显示文件名、绝对路径与编辑时间。信息卡贴在 HUD 面板外侧。",
			guideOutputsOpen: "点击打开：点文件在右侧栏打开文件内容。没有预览的格式用默认应用打开。",
			guideOutputsHoverActions: "悬停操作：行右侧显示 @ 引用与默认应用按钮。有的格式列出多个应用。最右是「···」按钮。",
			guideOutputsScope: "范围：只列工作区内仍存在的文件。来源包括主会话与子会话。分支会话沿用分支前的产物与手动添加、移除记录。",
			guideOutputsMenu: "右键菜单：右键点击文件行可打开菜单。菜单项有添加至聊天、定位、复制与移除。",
			guideOutputsAddToChat: "添加至聊天：把该文件以 @ 引用加入聊天输入框。",
			guideGitTitle: "Git 模块",
			guideGitShowBranch: "分支与数量：标题右侧显示当前分支与变更文件数量。",
			guideGitShowFiles: "变更分组：变更文件分已暂存与未暂存两组。组名右侧是文件数量。",
			guideGitHoverChat: "悬停 0.2 秒：文件与文件夹行显示名称、绝对路径和暂存状态。文件行另显示编辑时间。最左的 @ 是引用按钮。",
			guideGitIgnore: "忽略文件：右键点击文件或文件夹，可加入仓库根的 .gitignore。",
			guideGitDiff: "diff：点文件在右侧栏打开 diff。右键菜单可暂存或取消暂存，文件夹没有产物项。还可添加至聊天、添加至产物模块、定位或复制。",
			guideGitRevert: "revert：撤销全部未暂存变更，未跟踪文件一并删除。操作前需要二次确认。",
			guideGitBranch: "分支按钮：点分支按钮可切换已有分支或新建分支。",
			guideGitBranchDelete: "删除分支：悬停分支点删除，再确认。当前分支不可删。",
			guideGitInit: "初始化仓库：工作区不是仓库时，标题行按钮会变成这一项。点击即可建仓并写入 .gitignore。",
			guideGitGraph: "打开方式：点模块里的「git graph」打开提交列表。",
			guideGitGraphMenu: "右键菜单：右键点击提交可复制、建分支、合并或 reset。",
			guideGitGraphMore: "分页：列表底部出现「加载更多」，点它加载下一页。",
			guideGitGraphLocate: "定位到 Head：点击滚动到当前分支 HEAD 并高亮该提交。",
			guideGitCommit: "提交与 AI：点「commit」提交暂存区。点「AI generate」按提示词与暂存区变更生成提交信息。",
			guideGitCommitEmpty: "无暂存时：没有暂存文件时按钮仍可打开弹窗。",
			guideGitPrompt: "提示词：生成只用提示词与暂存区变更，不读会话上下文。默认提示词含日期与版本规范。",
			guideTasksTitle: "任务模块",
			guideTasksShowList: "任务列表：待办任务列表与完成状态。进行中的任务带旋转图标。",
			guideTasksShowCount: "数量统计：底部显示已完成、进行中与待处理的数量。",
			guideTasksDone: "已完成任务：收在列表下方，可展开查看。",
			guideTasksLive: "实时刷新：任务变化时列表自动刷新。",
			guideTasksOnly: "显示条件：仅在存在任务时展示模块。",
			guideSubagentsTitle: "子代理任务模块",
			guideSubagentsShowList: "列表：当前会话的全部子代理，按层级缩进。超过 3 个时先显示 3 个。",
			guideSubagentsShowState: "状态色：执行中为黄色，失败为红色，已完成为绿色。",
			guideSubagentsOpen: "点击打开：点条目在右侧栏打开该子代理会话。主会话保持打开。",
			guideSubagentsOnly: "显示条件：仅在存在子代理时展示模块。",
			guideSubagentsAddToInput: "加入输入框：悬停子代理行点右侧 @。子代理会话随即加入当前输入框。点击行仍打开子代理聊天。",
			guidePlansTitle: "计划清单模块",
			guidePlansShowList: "计划列表：plan 模式产出的计划。待审批为黄色，已执行为绿色，已废弃为灰色并带删除线。",
			guidePlansShowCount: "数量统计：底部显示三种状态的数量。",
			guidePlansFold: "已收起计划：超过 3 个时先显示 3 个，可展开查看全部。",
			guidePlansOnly: "显示条件：仅在存在计划记录时展示模块。",
			guidePlansOpen: "打开方式：点任意一行查看计划全文。",
			guidePlansMarkdown: "Markdown：计划全文按 Markdown 渲染。",
			guidePlansQuote: "引用到输入框：行右侧的 @ 把计划全文插入输入框。",
			guidePlansHover: "悬停信息：计划行停留 0.2 秒，显示名称、创建时间与状态。信息卡贴在 HUD 面板外侧。",
			guideMcpTitle: "MCP 模块",
			guideMcpShowList: "服务列表：已安装的官方连接器与自定义 MCP 服务器。",
			guideMcpToggle: "开关：点开关立即启停，不需要刷新页面。",
			guideMcpScope: "范围：只影响目标服务。部分环境需要重启 DSH 后才生效。",
			guideMcpPaged: "分页展示：按设置的数量分页。底部显示页码。",
			guideMcpPageSize: "每页数量：2 到 20，默认 5。未开启分页时不可改。",
			guideMcpViewAll: "查看全部：分页时出现在翻页按钮上方。点它打开全量弹窗。",
			guideMcpConnectors: "连接器与自定义 MCP：行内展示图标、名称、齿轮与开关。点齿轮直达该 MCP 的配置页。启动失败时名称旁显示失败标签。",
			guidePluginsTitle: "插件模块",
			guidePluginsShowList: "插件列表：展示已安装的第三方插件，不含官方插件。",
			guidePluginsIcon: "图标：每行左侧显示插件图标。",
			guidePluginsState: "启用状态：标题右侧数字显示已启用数与插件总数。",
			guidePluginsOrder: "排列顺序：本插件恒在第一位，其余与插件管理页一致。",
			guidePluginsPending: "待更新插件：紧跟本插件展示，更新后回到原位。",
			guidePluginsToggle: "启用开关：点右侧开关立即启用或关闭该插件。部分插件需要重启 DSH。",
			guidePluginsOpen: "打开插件页：点插件名称，在插件管理页打开该插件。",
			guidePluginsSelf: "本插件开关：dsh-awesome-hud 恒在第一位且置灰。",
			guidePluginsUpdate: "更新检查：每天首次打开 DSH 时检查一次。有新版本时标签文字改为「待更新」。",
			guidePluginsPaged: "分页展示：按设置的数量分页，每页 2 到 20，默认 5。底部显示页码。",
			guidePluginsViewAll: "查看全部：分页时出现在翻页按钮上方。点它打开全量弹窗。",
			guidePluginsScope: "范围：只展示已安装插件，不能在此卸载或添加插件。",
			guideNoteTitle: "便笺模块",
			guideNoteShowShared: "工作区共享：多条便笺按工作区共享。同一工作区目录下的会话共用同一组便笺。",
			guideNoteShowCount: "单条保存：每条便笺单独保存标题与文字。字数不限，图片最多 20 张。",
			guideNoteLimit: "条数上限：在设置里调整，范围 5 到 20，默认 5。",
			guideNoteList: "列表：点便笺条进入编辑，悬停显示复制与删除按钮。",
			guideNoteDrag: "拖动排序：按住便笺条左侧的拖动条调整顺序。",
			guideNoteCreateFromChat: "从聊天创建：用输入框的文字与图片新建便笺。",
			guideNoteAdd: "添加便笺：新建空白便笺并进入编辑。",
			guideNoteQuote: "引用到输入框：悬停便笺条点 @ 插入引用，编辑时可用 @ 与 / 菜单。",
			guideNoteDeleteAll: "删除：删除时按钮换成取消与确认，点确认才删除。全部删除同样需要确认。",
			guideNoteImportEnabled: "创建与导入条件：输入框有内容时，这两个按钮才可点。",
			guideNoteEdit: "进入与返回：默认在模块内打开编辑视图。点返回按钮回到列表。",
			guideNoteTitleLabel: "标题：编辑视图可修改标题。标题为空时自动生成「便笺n」，编号取列表最大值加一。",
			guideNoteImages: "图片：可直接粘贴图片。按住缩略图左右拖动可调整顺序。",
			guideNoteResize: "高度：拖动输入框底部的手柄调整高度。所有便笺共用同一高度，弹窗中高度固定。",
			guideNoteImport: "从聊天导入：先清空便笺的文字与图片。再写入输入框的内容，图片以外的附件跳过。便笺不为空时先确认。",
			guideNoteSend: "添加至聊天：先清空会话输入框的文字与图片。再写入便笺内容，图片按便笺顺序加入。输入框不为空时先确认。",
			guideNoteClear: "清空：变为取消与确认删除，确认后清除文字与图片。",
			guideNoteSwitch: "切换便笺：标题右侧的左右箭头按列表顺序切换，可循环。",
			guideNotePopup: "弹窗编辑：在设置里开启后，点便笺条在弹窗中编辑。模块保持列表视图。",
			guideNoteImage: "图片预览：滚轮缩放，拖动平移，左右切换。",
			guideTodoTitle: "待办模块",
			guideTodoShowShared: "工作区共享：待办按工作区共享。同一工作区目录下的会话共用一份清单与顺序。",
			guideTodoShowCount: "数量与折叠：标题显示已完成数量。已完成的待办收在下方，可展开查看。",
			guideTodoCheck: "勾选完成：勾选条目即标记完成，取消勾选即恢复。",
			guideTodoEdit: "新增与编辑：在输入框输入内容按 Enter 新增。点条目文字可编辑，删除时需要确认。",
			guideTodoDrag: "拖动排序：拖动行左侧的手柄调整顺序。手柄热区覆盖整行高度，松手后保存顺序。",
			guideTodoClear: "清空已完成：需要二次确认。没有已完成项时按钮置灰。",
			guideTodoCopy: "复制待办：悬浮操作栏的复制按钮会在列表最上方插入一条内容相同的未完成待办。",
			// v0.20.1：「更新日志」标签页（左栏版本号 + 右栏按主题分组的要点，中英成对维护）。
			// 维护约定：每次升版在 CHANGELOG_ENTRIES 顶部追加一条，首条版本号必须等于 package.json 的 version。
			settingsChangelogTab: "更新日志",
			changelogLatest: "最新",
			changelogUpdatedAt: "更新时间",
			// —— v0.21.0：便笺弹窗编辑 / 分范围恢复默认 / 更新日志上限 / 官方下拉 ——
			// v0.21.1：便笺弹窗误关与图片拖动落位修复
			changelog0211GroupNote: "便笺：弹窗与图片",
			changelog0211DialogClose: "在输入框里拖选文字后移出弹窗松手，弹窗不再关闭。",
			changelog0211ImageSettle: "便笺图片拖动松手后直接落位，不再左右抽动。",
			// v0.21.1：git 提交、布局与忽略
			changelog0211GroupGit: "Git：提交、布局与忽略",
			changelog0211CommitEmpty: "没有暂存文件时，commit 按钮仍可打开弹窗。",
			changelog0211CommitEmptyGrey: "弹窗里的 AI generate 与 commit 按钮此时置灰。",
			changelog0211PromptInline: "日期与版本规范写进默认提示词，可直接修改。",
			changelog0211VersionPin: "默认按项目当前版本号生成，不再要求递增。",
			changelog0211DialogBackdrop: "commit 弹窗支持点击遮罩关闭，拖选文字不会误关。",
			changelog0211ActionsLayout: "git graph、commit、revert 三个按钮等宽铺满模块。",
			changelog0211BranchWidth: "分支按钮宽度固定，长分支名以省略号截断。",
			changelog0211GitIgnore: "右键文件或文件夹可加入仓库根的 .gitignore。",
			changelog0211StatusU: "未跟踪文件的状态字母改为 U。",
			// —— v0.21.2：合并标签 / 按会话折叠 / 行内按钮与产物归属 ——
			changelog0212GroupSession: "会话：模型与思考等级",
			changelog0212Merge: "模型名与思考等级合并成一个标签。",
			changelog0212Levels: "最低档为灰色，最高档为紫色，其余为蓝色。",
			changelog0212Off: "关闭思考时只显示模型名。",
			changelog0212Default: "默认思考等级显示为 Default。",
			changelog0212NoReasoning: "没有思考档位的模型只显示灰色模型名。",
			changelog0212GroupPanel: "HUD 面板：按会话折叠",
			changelog0212FoldsPerSession: "各模块折叠状态改为按会话保存。",
			changelog0212FoldsDefault: "会话默认展开上下文、任务、子代理任务、计划清单与产物。",
			// v0.21.2：初始化仓库写入 .gitignore、上下文交接、全模块置顶
			changelog0212GitInit: "初始化仓库时一并生成 .gitignore。",
			changelog0212GitInitMerge: "已有 .gitignore 时只补缺失的通用项。",
			changelog0212GitLoading: "进入会话页时 git 模块立即出现，加载中不显示标题按钮。",
			changelog0212CommitNoContext: "AI 生成提交信息不再读取会话上下文。",
			changelog0212CommitFromStaged: "提交信息只按提示词与暂存区变更生成。",
			changelog0212Handoff: "压缩按钮右侧的下拉菜单可生成交接文档。",
			changelog0212HandoffAgent: "交接由当前会话的子代理完成，完成后不占用主会话。",
			changelog0212GroupContext: "上下文交接",
			changelog0212GroupPin: "模块置顶",
			changelog0212Pin: "任一模块都可在 HUD 设置里置顶。",
			changelog0212PinPanel: "置顶模块固定在会话模块下方。",
			changelog0212PinOne: "同一时间只允许一个模块置顶。",
			changelog0212PinRestore: "取消置顶时模块回到原来的位置。",
			changelog0212PinMigration: "旧的位置固定选项改为上下文模块置顶。",
			changelog0212FoldsFolded: "用量、Git、便笺、待办与 MCP 默认折叠。",
			changelog0212FoldsMemory: "折叠状态在重启后仍然保留。",
			changelog0212FoldsNew: "新建会话页的改动由新建的会话继承。",
			changelog0212FoldsReenter: "重新进入新建会话页时，折叠状态回到默认。",
			changelog0212GroupGit: "Git 与产物",
			changelog0212Hover: "鼠标移开后，目录行的操作按钮立即隐藏。",
			changelog0212Keyboard: "用 Tab 键聚焦时按钮仍然可见。",
			changelog0212SubagentTab: "子代理任务在当前分栏以标签页打开。",
			changelog0212OutputsScope: "产物只列本会话产生且仍然存在的文件。",
			changelog0212OutputsNoScan: "其它会话的产物与手动编辑的文件不再出现。",
			// —— v0.21.3：产物收录子会话 / 更新日志左栏「最新」徽标 ——
			changelog0213GroupOutputs: "产物：子会话文件",
			changelog0213SubagentFiles: "子会话写出的文档、表格、演示与图片同样列入产物。",
			changelog0213Order: "主会话与子会话的产物合并成一个列表。",
			changelog0213GroupBranch: "产物：分支会话",
			changelog0213BranchKeep: "分支会话继续显示分支之前的产物。",
			changelog0213BranchSubagent: "来源会话的子代理产物也一起显示。",
			changelog0213BranchRounds: "继承轮次改动的文件从来源会话补回。",
			changelog0213GroupChangelog: "更新日志：当前版本",
			changelog0213TocBadge: "左栏当前版本号右侧显示「最新」标签。",
			changelog0213BadgeSame: "标签样式与右栏版本卡片一致。",
			changelog0214GroupMcp: "MCP 模块",
			changelog0214GroupGit: "Git：diff 定位",
			changelog0214GroupOutputs: "产物：归属",
			changelog0214OwnOnly: "只列本会话与子代理写出的文件。",
			changelog0214NoForeign: "其它会话改过的文件不再混入。",
			changelog0214Preview: "没有官方 diff 时打开官方文件预览。",
			changelog0214ReviewFallback: "文件在前几轮改过时也能打开官方 diff。",
			changelog0214SameName: "同名文件不再打开另一个目录的 diff。",
			changelog0214Switch: "启停开关改用与 HUD 设置右栏相同的样式。",
			changelog0214OldStyle: "旧的自定义开关样式已删除。",
			changelog0215GroupOutputs: "产物：交付",
			changelog0215Present: "本会话用 present 交付的文件也会列入产物。",
			changelog0215Outside: "工作区外的交付路径不列入。",
			changelog0216GroupMenu: "Git：右键菜单",
			changelog0216MenuAdd: "文件右键菜单新增添加至聊天、定位与三项复制。",
			changelog0216MenuTop: "暂存、撤销与忽略仍在菜单最上方。",
			changelog0216MenuBoth: "暂存区与变更区都提供这些选项。",
			changelog0216MenuFolder: "文件夹行同样提供定位、复制与添加至聊天。",
			changelog0216MenuFolderRef: "文件夹引用按官方目录形式写入。",
			changelog0216MenuDisabled: "已删除、工作区外或无输入框时置灰。",
			changelog0216MenuFit: "菜单贴近视口底部时自动上移并可滚动。",
			changelog0216GroupIconPath: "Git：图标与路径",
			changelog0216IconBundled: "复制与文件夹图标改用插件内置图标。",
			changelog0216IconRevert: "撤销菜单的图标已替换。",
			changelog0216TreeCaret: "文件树的折叠标记与模块标题一致。",
			changelog0216MenuSubdir: "子目录会话按工作区路径生成引用。",
			changelog0216GroupContext: "上下文：分段条",
			changelog0216ContextBar: "分段条细分为七类并显示各自占比。",
			changelog0216ContextScale: "五类消息按官方总量等比缩放。",
			changelog0219GroupSession: "会话与产物",
			changelog0219AgentTeam: "会话开启团队协作后，模型标签右侧显示紫色 Agent Team 标签。",
			changelog0219GroupPanel: "面板样式",
			changelog0219GroupNotes: "便笺",
			changelog0219NoteActions: "关闭便笺编辑弹窗后，删除按钮不再残留。",
			changelog0219PanelShadow: "卡片样式保留外侧描边，另加一层淡投影。",
			changelog0219TeamWrap: "模型标签过宽时，团队标签自动换到下一行。",
			changelog0219OutputsHint: "产物列表底部不再显示截断提示。",
			// v0.21.10：产物模块扩展名白名单调整（新增视频/压缩包/旧版 Office/txt，移除 cd 与 clark）。
			// v0.22.0：按模块归组，组内按「新增能力 → 细节修正」排列。
			changelog0220GroupNotes: "便笺",
			changelog0220NoteQuote: "便笺条悬停可把便笺引用到输入框。",
			changelog0220NoteQuoteImage: "引用带图便笺时，图片名包含标题与序号。",
			changelog0220NoteCopy: "便笺条新增复制按钮，副本标题加副本后缀。",
			changelog0220NoteSwitch: "便笺编辑视图可用箭头切换上一条与下一条。",
			changelog0220NoteClearSplit: "清空改为取消与确认删除两键。",
			changelog0220NoteZoom: "图片预览支持缩放、平移与左右切换。",
			changelog0220GroupPlan: "计划清单",
			changelog0220PlanActions: "计划清单行可引用到输入框或隐藏。",
			changelog0220GroupOutputs: "产物",
			changelog0220OutputFloat: "产物文件可在浮窗中打开。",
			changelog0220OutputApp: "产物文件可用默认应用打开。",
			changelog0220OutputMax: "可设置 5 到 20 个，默认 10 个。",
			changelog0220OutputExt: "监控格式可改，默认 27 项，最多 40 个。",
			changelog0220GroupGit: "Git",
			changelog0220GitMenuFloat: "变更文件可右键在浮窗中打开。",
			changelog0220GitMenuApp: "变更文件可右键用默认应用打开。",
			changelog0220BranchDelete: "分支菜单可删除分支，删除前二次确认。",
			changelog0220DiffAlign: "变更文件的加减统计固定右对齐，不再溢出。",
			changelog0220GroupLook: "界面",
			changelog0220ButtonTone: "悬浮按钮按语义分色，新增用蓝色，删除用红色。",
			changelog0220SettingsHead: "HUD 设置页顶部标签栏加高，间距更宽松。",
			changelog0220GroupFix: "修复",
			changelog0220RevealDir: "修复 Git 文件夹右键「在文件夹显示」的报错。",
			// v0.22.1：Git 性能修复（Windows 上打开面板缓慢的根因修复）。
			changelog0221GroupGit: "Git：性能修复",
			changelog0221GitParallel: "打开 Git 面板时，多条快照命令同时执行，等待时间更短。",
			changelog0221Untracked: "未跟踪文件的行数由插件直接统计，不再逐个文件调用 git。",
			changelog0221Cache: "面板在 1.5 秒内再次读取时复用快照，并发请求只执行一次。",
			changelog0221WriteBusy: "写操作执行期间按钮置灰，防止重复提交。",
			changelog0221GroupSession: "会话与菜单",
			changelog0221WorkspaceReveal: "「在 Finder 中显示」直接打开工作区目录，而不是上级目录。",
			changelog0221NameClick: "左键点击工作区或会话名称即可改名，右键点击打开菜单。",
			changelog0221MenuMeasured: "Git 右键菜单按实际高度收进窗口，长文案不再被裁掉。",
			changelog0221ConfirmOrder: "Git graph 页面右键菜单的二次确认改为取消在左、确认在右。",
			changelog0221BranchColor: "分支菜单的删除按钮图标改为红色。",
			changelog0221GroupContext: "上下文面板",
			changelog0221Breakdown: "新增「始终显示占用明细」开关，开启后常驻显示七类占用。",
			changelog0221GroupHud: "界面",
			changelog0221PollQuiet: "Git 面板内容未变化时不再重绘，悬停操作更跟手。",
			// v0.22.2：Git 刷新、折叠与分支菜单修复。
			changelog0222GroupRefresh: "Git：刷新",
			changelog0222RefreshNow: "Git 写操作后列表立即刷新，不再等下一轮轮询。",
			changelog0222BranchMenu: "新仓库的分支菜单直接显示当前分支，提交前也可用。",
			changelog0222GroupFold: "Git：折叠",
			changelog0222FoldFix: "切换会话后 Git 模块仍可正常折叠，不再写回旧会话。",
			changelog0222GroupCache: "Git：快照缓存",
			changelog0222CacheRace: "Git 快照读取按代次合并，旧请求不会覆盖新状态。",
			// v0.22.3：上下文档位保留进度条、产物与 Git 悬浮操作栏、git graph 定位到 Head。
			changelog0223GroupContext: "上下文：折叠保留进度条",
			changelog0223KeepBar: "新增设置：折叠上下文模块后仍显示占用进度条。",
			changelog0223HideCompact: "折叠时不显示压缩与交接按钮。",
			changelog0223GroupOutputs: "产物：悬浮操作",
			changelog0223OutputActions: "产物文件悬浮时显示引用按钮与默认应用打开按钮。",
			changelog0223GroupGit: "Git：悬浮与图定位",
			changelog0223GitChat: "变更文件与文件夹的悬浮操作最左侧新增引用按钮。",
			changelog0223GraphLocate: "git graph 右上角新增定位到 Head，点击滚到当前分支的 HEAD。",
			changelog0223GroupPlansMenu: "计划与菜单文案",
			changelog0223PlanStyle: "已执行的计划名称不再加删除线，与待审批一致。",
			changelog0223RevealLabel: "产物与 Git 菜单的定位项改用与工作区菜单相同的文案。",
			changelog0223GroupCaret: "界面：折叠箭头",
			changelog0223CaretStyle: "模块标题、文件树与下拉菜单的箭头统一为官方 chevron 样式。",
			// v0.23.0：产物手动添加 / 删除重现，上下文明细百分比精度。
			changelog0230GroupOutputs: "产物：手动添加",
			changelog0230ManualAdd: "产物模块新增「添加文件」按钮，可手动加入工作区文件。",
			changelog0230Remove: "产物行悬停操作栏新增垃圾桶，删除需要二次确认。",
			changelog0230Empty: "没有产物时模块保留空态与添加入口。",
			changelog0230Archives: "默认监控格式不再包含 zip、tar、gz 等压缩包。",
			changelog0230GitAdd: "Git 变更文件右键菜单可把文件加入产物模块。",
			changelog0230Instant: "添加成功后的文件立即显示在列表顶部。",
			changelog0230GroupContext: "上下文：占比精度",
			changelog0230Percent: "上下文明细的百分比保留一位小数。",
			changelog0230GroupCompat: "产物：默认监控格式调整",
			changelog0230Setting: "设置新增「允许手动添加文件」开关，默认关闭。",
			changelog0230Path: "添加支持工作区相对路径与绝对路径，回车确认。",
			changelog0230Error: "路径错误或超出上限时在输入行内提示。",
			changelog0230Outside: "工作区外路径提示带红色圆点与浅红背景。",
			changelog0230ManualLimit: "同一会话最多手动添加 50 个文件。",
			changelog0230NoFormat: "手动添加的条目不受监控格式限制。",
			changelog0230HideScope: "删除只在本会话隐藏，文件再次改动后自动重现。",
			changelog0230GroupPlugins: "插件模块",
			changelog0230PluginModule: "新增插件模块，展示已安装第三方插件与启停状态。",
			changelog0230PluginIcon: "插件行最左侧展示插件图标。",
			changelog0230PluginToggle: "插件行右侧开关可快速启用或关闭插件。",
			changelog0230PluginOpen: "点击插件名称，在插件管理页打开该插件。",
			changelog0230PluginOrder: "本插件恒在第一位，其余顺序与插件管理页一致。",
			changelog0230PluginCheck: "每天首次打开 DSH 时检查插件更新。",
			changelog0230PluginTag: "有新版本时版本标签变为黄色「待更新」。",
			changelog0230PluginRefresh: "插件更新后，待更新标签自动恢复为版本号。",
			changelog0230PluginScope: "插件模块只支持查看与启停插件。",
			changelog0230PluginSelf: "dsh-awesome-hud 的开关置灰，不能在此关闭。",
			changelog0230GroupPlan: "计划清单",
			changelog0230PlanNoDelete: "计划清单的悬浮操作栏只保留引用按钮。",
			// v0.23.1：计划清单 @ 按钮样式回归；产物记录随会话分支继承。
			changelog0231GroupPlan: "计划清单：悬浮操作问题修复",
			changelog0231PlanActions: "修复计划清单悬浮操作栏的@按钮不显示的问题。",
			changelog0231GroupOutputs: "产物：分支继承",
			changelog0231ForkInherit: "会话分支后沿用分支前的手动添加与移除记录。",
			changelog0231GroupPlugins: "插件：分页展示",
			changelog0231PluginsPaged: "插件模块设置新增分页展示，每页最多 5 个插件。",
			changelog0231GroupWeb: "Web 端：会话读取兜底",
			changelog0231WebDetail: "修复 Web 端上下文明细只显示 3 类的问题。",
			changelog0231WebOutputs: "修复 Web 端没有产物时不显示产物模块的问题。",
			// v0.23.2：子代理失败状态标签（含历史会话）。
			changelog0232GroupSession: "会话：失败状态",
			changelog0232FailedSession: "会话异常结束时会话头部显示红色失败标签。",
			changelog0232RenameHide: "重命名会话时隐藏状态标签，输入框占满整行。",
			changelog0232GroupSubagents: "子代理：失败状态",
			changelog0232FailedLabel: "子代理任务失败时，状态标签显示为红色「失败」。",
			changelog0232History: "历史会话中已失败的子代理任务同样显示失败标签。",
			changelog0232GroupOutputs: "产物：空态隐藏",
			changelog0232EmptyHide: "关闭手动添加后无产物时隐藏模块。",
			changelog0232GroupSubagentMention: "子代理：加入输入框",
			changelog0232SubagentMention: "子代理行悬停点 @ 加入输入框。",
			changelog0232GroupPluginsPopup: "插件：弹窗与分页",
			changelog0232PluginsPopup: "新增弹窗展示插件列表设置。",
			changelog0232PluginsPagedDisabled: "弹窗展示开启时分页设置置灰。",
			changelog0232GroupMcp: "MCP：分页设置",
			changelog0232McpPaged: "MCP 列表可设置分页展示。",
			changelog0232GroupLook: "外观与交互",
			changelog0232IconSparkle: "Commit 的 AI 按钮与用量模块换新图标。",
			changelog0240GroupPanel: "HUD 面板",
			changelog0240OfficialPriority: "双向互斥：打开一方会自动关闭另一方。",
			changelog0240OfficialRestore: "让位对齐官方：只声明宿主预留，正文与输入框由宿主移动。",
			changelog0240OfficialJudge: "判定方式：以渲染出的官方面板为准，停靠与浮层都算打开。",
			changelog0240OfficialDegrade: "兼容降级：上游改版后两者并存，不影响原有功能。",
			changelog0241GroupPanel: "面板",
			changelog0241OfficialOrder: "让位时机：官方面板出现后 HUD 才关闭。",
			changelog0241OfficialRetry: "官方没出现或刚闪退时补点一次开关。",
			changelog0241OfficialDock: "左侧让位时先让出停靠空间，官方不再浮层覆盖正文。",
			changelog0241HudSwitch: "点 HUD 开关关不掉官方时自动重试。",
			changelog0241OfficialPress: "按下官方开关时先收起 HUD，再交给官方。",
			changelog0241HudRestore: "右侧栏合上后 HUD 自动回到展开状态，新建页同样生效。",
			changelog0241OfficialYield: "官方面板打开后 HUD 立刻让位，两者不再同时显示。",
			changelog0241DesktopFiles: "Git 与产物模块改用新版官方接口打开文件。",
			changelog0241SidebarRestore: "侧栏动画的瞬时宽度不再被当成窄窗口。",
			changelog0241GroupLook: "外观",
			changelog0241SmoothReset: "关闭 HUD 时正文与输入框平滑复位，与面板退场同步 160ms。",
			changelog0241NarrowOverlay: "窄窗口自动隐藏，点开时为不透明浮层且不让位。",
			changelog0241GroupNote: "便笺",
			changelog0241NoteAlign: "输入框与高亮层同框，不再错位。",
			changelog0241NoteCompose: "组合输入时正文可见，下划线不再悬空。",
			// v0.24.2 起：更新日志按固定五类分组（顺序固定，只展示非空分类），条目写清「改了什么、影响谁」。
			changelogGroupFeature: "新增功能",
			changelogGroupExperience: "体验优化",
			changelogGroupChange: "功能变更",
			changelogGroupFix: "问题修复",
			changelogGroupOther: "其他调整",
			changelog0242SidebarUx: "优化 HUD 面板与右侧边栏的交互体验。",
			changelog0242ResetDefaults: "修复 HUD 设置页无法恢复 MCP 模块与插件模块设置项至默认的问题。",
			changelog0242ChatTabOnly: "HUD 面板只在会话页「对话」标签页中展示，其他页面隐藏 HUD 面板。",
			// v0.24.3：新增「···」入口与官方悬停框 / 气泡。
			changelog0243DotsSession: "会话模块的工作区名称与会话名称右侧新增「···」入口，点击打开对应右键菜单。",
			changelog0243DotsRows: "产物与 Git 的文件、文件夹悬浮操作栏最右侧同样新增「···」入口。",
			changelog0243HoverCards: "工作区名称与会话名称悬停 200ms 后展示官方同款悬停框。",
			changelog0243HoverCardRows: "工作区框给名称、路径与创建时间，会话框再补相对时间与状态点。",
			changelog0243Tooltip: "HUD 面板按钮悬停 200ms 后在按钮下方展示官方气泡。文案随面板开合切换为「显示 HUD 面板」或「隐藏 HUD 面板」。",
			changelog0243PageSize: "「插件」与「MCP」模块可自定义设置每页最大展示数量，仅开启分页后激活。",
			changelog0243ViewAll: "「插件」与「MCP」模块分页模式下翻页按钮上方新增「查看全部」按钮，点击可打开全量列表弹窗。",
			changelog0243NoPopup: "移除通过弹窗展示插件列表这项设置。已开启该选项的用户升级后回到常规列表，全量列表改从查看全部入口打开。",
			changelog0243NoteSpace: "修复便笺插入后不补空格的问题。插入技能、文件、文件夹或会话后，后面自动补一个空格。",
			changelog0243Compacting: "当前会话正在压缩上下文时，压缩按钮一并置灰并显示“压缩中”。压缩结束后自动恢复。",
			// v0.25.0：MCP 模块同时识别官方连接器与自定义 MCP，并新增齿轮直达配置页。
			changelog0250Connectors: "「MCP」模块现在同时列出已安装的官方连接器和自定义 MCP 服务器。",
			changelog0250Gear: "MCP 每行开关左侧新增齿轮按钮。点击后打开该 MCP 的连接器配置页。",
			changelog0250RowStyle: "MCP 行改为图标、名称与开关的样式。启动失败的服务器在名称旁显示失败标签。",
			changelog0250ManagerRows: "修复 MCP 模块识别不到官方连接器页自定义服务器的问题。这些服务器现在会正常显示并可启停。",
			// v0.25.1：状态标签实时用时与名称悬停框主题表面。
			changelog0251StatusElapsed: "「任务中」「等待子任务」「待审批」「待回答」标签新增实时用时。",
			changelog0251HoverSurface: "工作区与会话悬停框在浅色主题下改为白底黑字。",
			changelog0251HoverInfo: "计划、产物、变更文件与文件夹悬停后显示对应信息，文件与文件夹为 0.2 秒。",
			changelog0251HoverOutside: "计划、产物、上下文、Git 与名称悬停框统一贴在 HUD 面板外侧。",
			changelog0251HoverDismiss: "悬停信息框离开热区后延迟收起。延迟期间移入悬停框可保持展示并选取文字。",
			changelog0233GroupPlugins: "插件模块",
			changelog0233PendingBadge: "计数高亮：有待更新插件时，标题计数标签自动变为黄色。",
			changelog0233PendingFirst: "待更新优先：待更新插件紧跟本插件展示，更新后回到原位。",
			changelog0233GroupNote: "便笺菜单",
			changelog0233NoteAt: "引用补全：在行首或空格后输入 @，可选文件、文件夹与会话。",
			changelog0233NoteStyle: "补全菜单对齐 DSH 输入框，插入项高亮显示。",
			changelog0233NoteSlash: "技能补全：在行首或空格后输入 /，菜单只列出技能。",
			changelog0233NoteFilter: "即时过滤：技能候选随已输入文字收窄。",
			changelog0233GroupTodo: "待办模块",
			changelog0233TodoCopy: "复制待办：操作栏新增复制按钮，复制项置顶。",
			changelog0232NoSelect: "面板与设置页文字不可选中，说明与日志仍可选。",
			changelog0210GroupOutputs: "产物格式",
			changelog0210Formats: "新增视频、压缩包、旧版 Office 与 txt，移除 cd 与 clark。",
			changelog0218GroupSession: "Git：会话未就绪兜底",
			changelog0218Workspace: "会话不在宿主内存时改用工作区路径兜底，轮询不再失败。",
			changelog0218Bounded: "仍解析不到时 3 次后给出提示，不再永久停在加载态。",
			changelog0218GroupCompact: "Git 分页与上下文压缩",
			changelog0218GraphMore: "git 图滑到底部即出现「加载更多」，不再反复滑动。",
			changelog0218BiliCompact: "billion-context 接管时，压缩按钮改为说明不再报错。",
			changelog0218CompactKind: "官方压缩失败时会如实提示，不再误报完成。",
			changelog0217GroupContext: "上下文：明细口径",
			changelog0217Cache: "明细不再冻结在首次快照上。",
			changelog0217Reasoning: "助手消息含推理内容的估算。",
			changelog0217Official: "七类估算与官方口径一致。",
			changelog0217GroupGit: "Git：加载失败可见",
			changelog0217GitTrust: "信任围栏改用官方 admit，兼容绑定地址，LAN 访问不再被拒。",
			changelog0217GitError: "Git 轮询持续失败时显示原因和重试，不再停在加载态。",
			changelog0217GitSession: "会话未就绪不再误报错误，等快照同步后自动恢复。",
			changelog0217GroupPin: "排序：置顶恒在首位",
			changelog0217PinDrag: "拖动其它模块不能再越过置顶模块，保存后顺序同样保持。",
			changelog0217PinFix: "置顶被历史顺序压低时，面板打开会自动回到最前。",
			changelog021GroupNote: "便笺：弹窗编辑",
			changelog021NotePopup: "设置页新增「在弹窗页面中进行便笺内容编辑」，默认关闭。",
			changelog021NoteOpen: "开启后点击便笺条在弹窗中编辑，便笺模块保持列表视图。",
			changelog021NoteCreate: "新建便笺同样在弹窗中编辑。",
			changelog021NoteClose: "点击关闭按钮或弹窗外侧可关闭弹窗。",
			changelog021NoteSave: "弹窗内的修改照常即时保存。",
			changelog021NoteImagesFix: "修复从聊天创建时图片未导入的问题。",
			changelog021GroupReset: "设置：恢复默认选项",
			changelog021ResetMenu: "「恢复默认」点击后在鼠标位置弹出三项菜单。",
			changelog021ResetAll: "选择「恢复所有设置」，设置页全部恢复默认。",
			changelog021ResetModules: "「恢复 hud 模块启用状态、排序」只恢复左栏设置。",
			changelog021ResetFeatures: "「恢复 hud 模块功能设置」只恢复右栏设置。",
			changelog021ResetDraft: "重置只改草稿，仍需点「保存设置」落盘。",
			changelog021GroupChangelog: "更新日志：版本上限",
			changelog021Cap: "更新日志最多展示最新 20 个版本。",
			changelog021Trim: "更旧的版本记录会被清除。",
			changelog021GroupUsage: "用量：下拉菜单样式",
			changelog021Dropdown: "「用量模块折叠后展示信息」改用与官方一致的下拉菜单。",
			changelog021DropdownLayer: "下拉菜单浮层改为本地实现，不再被设置弹窗遮挡。",
			changelog021GroupGit: "git：变更文件",
			changelog021GitHover: "变更文件悬浮可直接暂存、移出暂存或撤销。",
			changelog021GitTree: "新增文件树查看方式，可展开折叠文件夹。",
			changelog021GitFolder: "文件夹行可批量暂存、移出暂存或撤销。",
			changelog021GitTreePersist: "文件树设置会保存，重开后保持。",
			changelog021GroupOutputs: "产物：标签与菜单",
			changelog021OutputExt: "产物左侧新增蓝色后缀名标签。",
			changelog021OutputMenu: "产物右键可添加至聊天、定位或复制路径。",
			changelog021GroupPanel: "面板：标题吸附",
			changelog021StickyTitle: "滚动时模块标题吸附在固定区下方。",
			changelog021Date: "更新日志显示每个版本的更新时间。",
			changelog021HintRemoved: "移除暂存区的撤销说明文案。",
			changelog021Selected: "选中项右侧显示对勾，不可用项置灰。",
			changelog021Close: "点击菜单外侧或按 Esc 可关闭下拉菜单。",
			changelog0201GroupChangelog: "更新日志：版本记录页",
			changelog0201Tab: "设置弹窗顶部新增「更新日志」标签。",
			changelog0201LatestFirst: "左栏列出全部版本号，最新版本排在最上面。",
			changelog0201PerRelease: "每次升版在页面顶部新增一条记录。",
			changelog0201GroupSettings: "设置页：保存与提示",
			changelog0201SaveButton: "底部按钮改为「保存设置」，未改动时置灰。",
			changelog0201NoCancel: "设置页移除「取消」按钮。",
			changelog0201DisabledRed: "置灰的设置项用红字说明原因。",
			changelog0201GroupUsage: "用量：折叠与插件依赖",
			changelog0201Folded: "折叠后可在标题右侧展示余额或某项额度。",
			changelog0201NoJump: "移除用量模块的「跳转」按钮。",
			changelog0201OcDependency: "未启用 dsh-account-usage 时不展示 OpenCode Go 额度。",
			changelog0201CodexDependency: "未启用 dsh-codex-subscription 时不展示 codex 额度。",
			changelog0201UsageGrey: "对应插件不可用时，两个用量设置项置灰。",
			changelog0201GroupNoteTodo: "便笺与待办：拖动与删除",
			changelog0201DragCommit: "拖动后松手，按最后预览的位置提交。",
			changelog0201DragEscape: "按 Esc 取消拖动，条目回到原位。",
			changelog0201ClickEdit: "点击待办文字或便笺标题即可编辑。",
			changelog0201InlineDelete: "单条删除改为行内二次确认。",
			changelog0201NoteNumber: "便笺编号取当前最大编号加一。",
			changelog0201GroupCommit: "Git 提交：AI 生成提示词",
			changelog0201PromptFirst: "生成时优先采用提示词与暂存区变更。",
			changelog0201ContextHint: "会话上下文只用于理解意图。",
			changelog0201NoteRule: "用户指定的备注仍须遵守日期与版本号规范。",
			changelog0200GroupPanel: "HUD 面板样式：卡片与边栏",
			changelog0200PanelStyle: "新增「HUD 面板样式」设置，可选卡片样式或边栏样式。",
			changelog0200PanelDefault: "默认卡片样式，升级后外观不变。",
			changelog0200PanelSidebar: "边栏样式通高贴边，只用一条分隔线区分面板与正文。",
			changelog0200GroupOutputs: "产物：终端改动与路径提示",
			changelog0200OutputsTerminal: "产物模块收录终端命令产生的文件改动。",
			changelog0200OutputsKeep: "重启 DSH 后产物列表仍然保留。",
			changelog0200OutputsPath: "文件行停留 0.5 秒后显示完整相对路径。",
			changelog0200GroupNote: "便笺：多条便笺与编辑视图",
			changelog0200NoteMulti: "便笺改为多条，可拖动排序。",
			changelog0200NoteLimit: "便笺上限可设为 5 到 20 条。",
			changelog0200NoteImages: "便笺可粘贴图片，每条最多 20 张。",
			changelog0200NoteFromChat: "「从聊天创建」复制输入框内容，不执行发送。",
			changelog0200GroupStability: "HUD 设置：保存与稳定性",
			changelog0200NoteSaveFix: "便笺上限只在真正改动上限时校验。",
			changelog0200SaveFix: "修复保存失败后设置弹窗无法关闭的问题。",
			changelog0200GroupCommit: "Git 提交：AI 生成提示词",
			changelog0200PromptArea: "commit 弹窗新增默认折叠的「AI 生成提示词」。",
			changelog0200PromptEdit: "提示词可编辑、保存与恢复默认。",
			changelog0200PromptBypass: "自定义提示词跳过默认的日期前缀与版本号校验。",
			changelog0200GroupOther: "其它",
			changelog0200FileRow: "变更文件行改为两段式，并显示加减行数。",
			changelog0200GuideSync: "使用说明页同步面板样式与便笺要点。",
			balanceModule: "用量",
			balanceTotal: "DeepSeek 余额",
			balanceLoadFailed: "余额获取失败",
			usageEmptyHint: "暂无用量数据：登录 DeepSeek 账号可查看余额；安装并启用 dsh-account-usage 可查看 OpenCode Go 用量；安装并登录 dsh-codex-subscription 可查看 Codex 额度。",
			valueOpenDeepseek: "打开设置 → 账号与余额 → deepseek",
			valueOpenOpencode: "打开设置 → 账号与余额 → opencode go",
			valueOpenCodex: "打开设置：Codex 订阅",
			codexFiveHour: "codex 5h额度",
			codexWeekly: "codex 周额度",
			codexFreeQuota: "codex 免费额度",
			codexReserve: "codex gpt-reserve额度",
			codexReserveNamed: "codex gpt-reserve额度（{name}）",
			ocRolling: "oc-go 5h用量",
			ocWeekly: "oc-go 1w用量",
			ocMonthly: "oc-go 1m用量",
			fallbackSession: "新会话",
			expandModule: "展开",
			collapseModule: "折叠",
			closeModal: "关闭",
			tasksSummary: "{done} 已完成 · {active} 进行中 · {pending} 待处理",
			plansModule: "计划清单",
			plansDiscarded: "已废弃",
			plansPending: "待审批",
			plansApproved: "已执行",
			plansSummary: "{approved} 已执行 · {pending} 待审批 · {discarded} 已废弃",
			plansUntitled: "未命名计划",
			plansCreatedAt: "产出于 {time}",
			hoverPlanCreatedAt: "创建于 {time}",
			hoverPlanCreatedAtUnknown: "创建时间未知",
			hoverEditedAt: "编辑于 {time}",
			hoverEditedAtUnknown: "编辑时间未知",
			hoverStaged: "已暂存",
			hoverUnstaged: "未暂存",
			// v0.22.0：计划清单行的悬浮操作（引用到输入框 / 持久隐藏）。
			planAddToInput: "添加至输入框",
			planQuoteChipLabel: "计划：{title}",
			planQuoteFailed: "插入失败：无法写入输入框",
			gitActionsTitle: "文件操作",
			gitAddToStage: "add to stage",
			gitRemoveFromStage: "remove from stage",
			// v0.21.6：已删除的变更文件无法作为 @ 引用目标。
			gitChatDeleted: "该文件已被删除，无法用 @ 引用。",
			// v0.21.6：拿不到仓库根时，「复制文件绝对路径」置灰并说明原因
			gitRootUnavailable: "当前无法获取仓库根目录，请刷新后重试。",
			gitRevertOption: "revert",
			gitRevertAllTitle: "撤销全部未暂存变更？",
			gitRevertAllConfirm: "将撤销 {count} 个未暂存变更：已跟踪文件的变更将被还原，未跟踪新建文件将被删除；暂存区不受影响。此操作不可恢复。",
			gitRevertAllStagedNote: "暂存区中的 {count} 个文件不会被撤销；如需撤销它们，请先移除暂存（remove from stage）再执行 revert。",
			gitRevertFileTitle: "撤销该文件的变更？",
			gitRevertFolderTitle: "撤销该文件夹的变更？",
			gitRevertFolderConfirm: "将撤销该文件夹下的 {count} 个变更文件：已跟踪文件还原内容，未跟踪新建文件删除。此操作不可恢复。",
			gitRevertFileUntracked: "「{path}」为新建文件，撤销将删除该文件，此操作不可恢复。",
			gitRevertFileIntentToAdd: "「{path}」为预登记（intent-to-add）的新文件，撤销将删除该文件，此操作不可恢复。",
			gitRevertFileTracked: "将还原「{path}」的未暂存变更。",
			gitRevertFileStagedPartial: "该文件在暂存区已有内容：本次只还原未暂存部分，文件与暂存内容都会保留。",
			gitAffectedFiles: "受影响文件（{count}）",
			gitCancel: "取消",
			gitConfirmDanger: "确认撤销",
			gitConfirmDelete: "确认删除",
			gitCommitTitle: "commit",
			gitCommitSummary: "将提交 {count} 个暂存文件",
			gitCommitPlaceholder: "输入提交信息",
			gitAiGenerate: "generate",
			gitAiGenerating: "生成中…",
			gitAiConfirm: "确认？",
			gitAiConfirmHint: "将调用 DeepSeek 官方 DeepSeek Flash 系列模型（effort: low）生成提交信息，不使用当前会话模型，也不读取当前会话上下文。",
			// v0.20.0：Git commit 弹窗顶部的「AI 生成提示词」区域。
			gitPromptTitle: "AI 生成提示词",
			gitPromptCustom: "已自定义",
			gitPromptHint: "仅影响「generate」生成的提交信息。生成只使用本提示词与暂存区变更，不读取会话上下文；暂存区 diff 由插件自动附加。默认路径会按项目当前版本号校正；自定义后不再校正日期前缀与版本号。",
			gitPromptPlaceholders: "可用占位符：{{spec}} 提交规范、{{today}} 当天日期、{{project}} 项目与版本。会话上下文不再注入",
			gitPromptSave: "保存",
			gitPromptRestore: "恢复默认",
			gitPromptSaved: "已保存提示词",
			gitPromptRestored: "已恢复默认提示词",
			gitPromptLoadFailed: "提示词加载失败：{detail}",
			gitPromptSaveFailed: "提示词保存失败：{detail}",
			gitPromptNotPersistent: "宿主半未更新：提示词仅在本次运行内有效，重启 DSH 后失效",
			gitCommitEmpty: "请输入提交信息",
			gitCancelOrCommit: "取消",
			gitConfirmCommit: "commit",
			gitStageDone: "已暂存「{path}」",
			gitStageAllTitle: "暂存全部未暂存文件",
			gitStageAllDone: "已暂存 {count} 个文件",
			gitUnstageAllTitle: "取消暂存全部暂存文件",
			gitUnstageAllDone: "已取消暂存 {count} 个文件",
			gitUnstageDone: "已取消暂存「{path}」",
			gitRevertDone: "已撤销「{path}」的变更",
			gitStageFolderDone: "已暂存该文件夹的 {count} 个文件",
			gitUnstageFolderDone: "已取消暂存该文件夹的 {count} 个文件",
			gitRevertFolderDone: "已撤销该文件夹下 {count} 个文件的变更",
			gitRevertAllDone: "已撤销 {count} 个文件的未暂存变更",
			gitRevertAllDoneWithStaged: "已撤销 {count} 个文件的未暂存变更；{staged} 个已暂存文件未受影响",
			gitRevertSkipped: "有 {count} 个条目无法通过 revert 撤销（嵌套仓库/子模块或权限限制）：{paths}；请手动处理。",
			gitDiffUnavailable: "无法打开该文件：安装并启用 dsh-better-sidebar 可查看工作树 diff。",
			gitDiffOpenFailed: "打开 git diff 失败：{detail}",
			gitCommitDone: "提交成功",
			gitOperationFailed: "操作失败：{detail}",
			// v0.22.1：Git 写操作进行中在标题行显示的提示文案。
			gitBusy: "正在执行…",
			// v0.21.1：无暂存变更时 commit 弹窗的空态与 .gitignore 操作文案
			gitCommitEmptyStaged: "暂存区没有可提交的变更，请先暂存文件",
			gitAddToGitignore: "添加至 .gitignore",
			gitIgnoreDone: "已加入 .gitignore：{path}",
			gitIgnoreCreated: "已创建 .gitignore 并加入：{path}",
			gitIgnoreExisting: "已在 .gitignore 中：{path}",
			gitIgnoreTrackedHint: "「{path}」已被 Git 跟踪，需手动取消跟踪后忽略才会生效",
			gitAiFailed: "提交信息生成失败：{detail}",
			gitBranchSwitch: "切换分支",
			gitBranchLoading: "加载中…",
			gitBranchEmpty: "当前仓库暂无本地分支",
			gitBranchListFailed: "获取分支列表失败：{detail}",
			gitBranchSwitched: "已切换到分支「{branch}」",
			gitBranchAlreadyOn: "当前已在分支「{branch}」",
			gitBranchFailed: "切换分支失败：{detail}",
			gitBranchConflict: "切换分支失败：以下文件的本地变更会阻止切换：{files}。请先处理这些变更（提交/暂存/移动或删除）后再试。",
			gitBranchAdd: "添加分支",
			gitBranchAddPlaceholder: "新分支名称…",
			gitBranchAddConfirm: "添加",
			gitBranchCreated: "已创建并切换到分支「{branch}」",
			gitBranchDelete: "删除分支",
			gitBranchDeleteConfirm: "确认删除",
			gitBranchDeleted: "已删除分支「{branch}」",
			gitBranchDeleteFailed: "删除分支失败：{detail}",
			gitBranchCreateFailed: "添加分支失败：{detail}",
			gitInitRepo: "初始化仓库",
			gitInitRepoTitle: "在当前工作区初始化 git 仓库",
			gitInitDone: "已初始化 git 仓库",
			// v0.21.2：初始化仓库时创建或补全 .gitignore
			gitInitIgnoreCreated: "已初始化 git 仓库并生成 .gitignore",
			gitInitIgnoreMerged: "已初始化 git 仓库并补全 .gitignore",
			gitIgnoreFailed: "写入 .gitignore 失败：{detail}",
			gitInitFailed: "初始化仓库失败：{detail}",
			gitNoRepo: "当前工作区不是 git 仓库",
			// v0.21.2：进入会话页时 git 快照还在路上
			gitLoading: "正在加载 git 状态…",
			// v0.21.7（issue #3）：git 轮询持续失败时的终态提示，附重试入口
			gitErrorTitle: "无法获取 git 状态",
			gitErrorForbidden: "请求被信任围栏拒绝：请用本机地址打开面板，或在 profile 配置 connection.trustedHosts 后重试",
			gitErrorGeneric: "刷新失败：{detail}",
			gitRetry: "重试",
			// v0.21.8：会话/工作区都解析不出来时的终态说明（issue #3 残留场景）
			gitErrorNoSession: "找不到可用会话或工作区：请在会话中重新打开面板，或确认当前目录已注册为工作区",
			noteModule: "便笺",
			notePlaceholder: "在这里随手记录…",
			noteMenuSkills: "技能",
			noteMenuSessions: "对话",
			noteMenuSubagents: "子代理会话",
			noteMenuUserOnly: "仅用户",
			noteMenuEnter: "进入目录",
			noteAgeNow: "刚刚",
			noteAgeMinutes: "{n}分钟",
			noteAgeHours: "{n}小时",
			noteAgeDays: "{n}天",
			noteAgeMonths: "{n}个月",
			noteMenuFiles: "文件与文件夹",
			noteMenuEmpty: "没有匹配项",
			noteMenuLoading: "加载中…",
			noteMenuHint: "↑↓ 选择 · Enter 插入 · Tab 下钻 · Esc 关闭",
			noteMenuDrill: "Tab 下钻",
			noteClear: "清空",
			noteClearConfirm: "确认删除",
			noteClearCancel: "取消",
			// v0.22.0：编辑视图标题行右侧的上一条 / 下一条便笺切换。
			noteSwitchPrev: "上一条便笺",
			noteSwitchNext: "下一条便笺",
			noteClearFailed: "清空失败：无法保存便笺",
			noteSendToChat: "添加至聊天",
			noteSendFailed: "添加失败：无法访问当前会话输入框",
			noteSendTargetMissing: "添加失败：当前工作区没有可用的会话",
			noteSendBusy: "添加失败：会话正在发送中，请稍后再试",
			// v0.22.0：便笺条「@」按钮把便笺引用到输入框（追加，不清空原有内容）。
			noteAddToInput: "添加至输入框",
			noteQuoteChipLabel: "便笺：{title}",
			noteQuoteImageDetail: "{count} 张图",
			noteQuoteImageLine: "附图{index}：{name}",
			noteQuoteBusy: "插入失败：输入框正在提交，请稍后再试",
			noteQuoteUnsupported: "插入失败：当前 DSH 版本不支持引用插入",
			noteQuoteFailed: "插入失败：无法写入输入框",
			noteQuoteImagesFailed: "引用已插入，但图片未能附上",
			noteQuoteImagesLimitedAttached: "已引用便笺。输入框最多 20 张图，本次只附上 {attached}/{total} 张。",
			noteQuoteImagesLimitedNone: "已引用便笺文字。输入框已有 {used} 张图，达上限，图片未附上。",
			noteQuoteEmpty: "便笺没有内容",
			// v0.19.0：便笺图片、从聊天导入与覆盖确认
			noteImageLimit: "便笺最多保存 {count} 张图片",
			noteImageRemove: "移除这张图片",
			noteImagePreview: "查看大图",
			noteImageStorageUnavailable: "当前环境无法持久化图片，图片只在本次会话内保留",
			noteImageUnavailable: "当前 DSH 版本不支持把图片加入输入框，已只写入文字",
			noteImportFromChat: "从聊天导入",
			noteImportEmpty: "会话输入框里没有可导入的内容",
			noteImportConfirm: "将先清空便笺里的文字与图片，再写入会话输入框的内容",
			noteImportSkippedFiles: "已跳过 {count} 个非图片附件",
			noteAddOverwriteConfirm: "将先清空会话输入框里的文字与图片，再写入便笺内容",
			noteConfirmOverwrite: "清空并写入",
			// v0.20.0：多便笺（列表视图 / 编辑视图 / 条数上限）。
			noteDefaultTitle: "便笺{count}",
			noteUntitled: "未命名便笺",
			noteEmpty: "还没有便笺，点「添加便笺」新建。",
			noteAdd: "添加便笺",
			noteCreateFromChat: "从聊天创建",
			noteDeleteAll: "删除全部便笺",
			noteDeleteAllTitle: "删除全部便笺",
			noteDeleteAllNote: "将删除全部 {count} 条便笺及其图片，此操作不可撤销。",
			noteDeleteAllConfirm: "删除全部",
			noteDelete: "删除便笺",
			noteCopy: "复制便笺",
			noteCopySuffix: "_副本",
			noteCopyLimitReached: "便笺数量已达上限 {count} 条，无法复制",
			noteImagePrevious: "上一张",
			noteImageNext: "下一张",
			noteImageZoomReset: "重置缩放",
			noteBack: "返回便笺列表",
			noteDrag: "拖动排序",
			noteTitlePlaceholder: "便笺标题",
			noteStorageUnavailable: "保存失败：无法写入本地存储",
			noteLimitReached: "便笺数量已达上限 {count} 条，请在 HUD 设置中调整",
			// v0.21.0：便笺内容编辑弹窗。
			noteEditDialogTitle: "编辑便笺",
			settingsNoteTitle: "「便笺」模块设置",
			settingsNoteMax: "便笺条数上限",
			settingsNoteMaxHint: "5–20，默认 5",
			settingsNotePopup: "在弹窗页面中进行便笺内容编辑",
			settingsNotePopupHint: "开启后点击便笺条在弹窗中编辑，模块保持列表视图",
			settingsGitTitle: "「git变更」模块设置",
			settingsGitView: "变更文件查看方式",
			settingsGitViewHint: "列表逐个展示；文件树按文件夹分组",
			settingsGitViewList: "列表模式",
			settingsGitViewTree: "文件树模式",
			// v0.23.1：「插件」模块设置。
			// 本轮：「插件」模块设置——删除弹窗展示开关，新增每页最大展示数量。
			settingsPluginsTitle: "「插件」模块设置",
			settingsPluginsPaged: "插件列表分页展示",
			settingsPluginsPagedHint: "开启后底部可切换页面",
			settingsPluginsPageSize: "每页最大展示插件数",
			settingsPluginsPageSizeHint: "2–20，默认 5",
			settingsPluginsPageSizeHintDisabled: "开启分页后生效",
			// 「MCP」模块设置（同插件卡片，放在插件卡片之前）。
			settingsMcpTitle: "「MCP」模块设置",
			settingsMcpPaged: "MCP 列表分页展示",
			settingsMcpPagedHint: "开启后底部可切换页面",
			settingsMcpPageSize: "每页最大展示MCP数",
			settingsMcpPageSizeHint: "2–20，默认 5",
			settingsMcpPageSizeHintDisabled: "开启分页后生效",
			todoModule: "待办",
			todoExpandDone: "展开已完成待办",
			todoPlaceholder: "添加待办事项…",
			todoCancel: "取消",
			todoConfirm: "确认",
			todoEdit: "编辑",
			todoDelete: "删除",
			todoCopy: "复制待办",
			todoDeleteConfirm: "确认删除",
			todoMarkDone: "标记为已完成",
			todoMarkPending: "标记为待完成",
			todoClear: "清空已完成",
			todoClearTitle: "清空已完成待办",
			todoClearNote: "将清空当前待办列表中所有已完成的待办事项，此操作不可撤销。",
			todoClearConfirm: "清空",
			todoDrag: "拖动排序",
		};
		const en = {
			hudLabel: "HUD panel",
			hudOpen: "Open HUD panel",
			hudClose: "Close HUD panel",
			hudNewSessionOpen: "Open HUD panel (new session)",
			// v0.24.2：the HUD button is disabled outside the Chat tab and shows this reason.
			hudChatOnly: "Available only on the Chat tab",
			// v0.24.3: official tooltip copy for the entry button, switching with the panel state.
			hudShowPanel: "Show HUD panel",
			hudHidePanel: "Hide HUD panel",
			// v0.24.3: the "more actions" entry on names and file rows.
			moreActions: "More",
			// v0.24.3: hover-card time and status copy, matching the official sidebar.
			hoverCreatedAt: "Created {time}",
			hoverTimeAgo: "{time} ago",
			timeNow: "now",
			timeMinutes: "{n} min",
			timeHours: "{n} h",
			timeDays: "{n} d",
			timeMonths: "{n} mo",
			timeYears: "{n} y",
			dateYmd: "{m}/{d}/{y}",
			statusIdle: "Idle",
			// v0.23.2: session failed state after the latest turn ended with an error.
			statusFailed: "Failed",
			statusRunning: "Running",
			statusApproval: "Awaiting approval",
			statusAnswer: "Awaiting answer",
			statusSubagents: "Waiting for subagents",
			// v0.25.1: active status labels append the live elapsed duration.
			statusElapsedSuffix: ": {duration} elapsed",
			statusElapsedSeconds: "{n}s",
			statusElapsedMinutes: "{m}m {s}s",
			statusElapsedHours: "{h}h {m}m {s}s",
			workspaceFallback: "Untitled workspace",
			contextModule: "Context",
			contextCompress: "Compact",
			contextOccupancy: "{used} / {limit} ({percent}%)",
			// v0.21.6: seven-category detail for the context bar (aligned with dsh-context)
			contextCatSystem: "System prompt",
			contextCatTools: "Tool definitions",
			contextCatUser: "User messages",
			contextCatInject: "Injected content",
			contextCatSkill: "Skill injections",
			contextCatAssistant: "Assistant messages",
			contextCatTool: "Tool results",
			contextStatsTitle: "Session stats",
			contextStatsLlmTime: "Model time",
			contextStatsToolTime: "Tool time",
			contextStatsTtft: "TTFT average",
			contextStatsTps: "Output speed (TPS)",
			contextStatsCounts: "{turns} turns · {steps} steps",
			contextStatsCountsSpeed: "{turns} turns · {steps} steps · {tps} tok/s",
			contextUsageTitle: "Token usage",
			contextUsageCacheHit: "Cache hit",
			contextUsageUncached: "Uncached input",
			contextUsageCacheRead: "Cache read",
			contextUsageCacheWrite: "Cache write",
			contextUsageOutput: "Output",
			contextUsageLine: "{total} tok · cache hit {percent}%",
			contextUsageLineNoCache: "{total} tok",
			contextDurationSeconds: "{seconds}s",
			contextDurationMinutes: "{minutes}m {seconds}s",
			settingsContextTitle: "Context module settings",
			settingsContextBarStyle: "Always show segmented bar",
			settingsContextStats: "Show session stats",
			settingsContextUsage: "Show token usage",
			settingsContextStatsHint: "Show turns/steps and tok/s below the bar",
			settingsContextUsageHint: "Show total tokens and cache hits below the bar",
			settingsContextBarStyleHint: "Single color by default; always show the segmented bar",
			settingsContextBreakdown: "Always show breakdown",
			settingsContextBreakdownHint: "Keep the seven context groups and their shares below the bar.",
			// v0.22.3: keep the usage bar visible while the context section is folded.
			settingsContextKeepBar: "Keep the bar when folded",
			settingsContextKeepBarHint: "Keep the usage bar visible while folded; compress and handoff are hidden",
			// v0.21.2: pin button on each module card in the left column (one pinned module at a time)
			settingsPinModule: "Pin this module",
			settingsUnpinModule: "Unpin this module",
			settingsPinOccupied: "Another module is pinned. Unpin it first",
			settingsPinLocked: "This page does not show the module. Pin it on a session page",
			settingsPinDisabled: "The module is off, so it cannot be pinned",
			settingsDragPinned: "The pinned module stays first",
			contextCompressing: "Compacting…",
			// v0.21.2: dropdown next to Compact and the handoff subagent
			contextHandoffMenu: "More context actions",
			contextHandoff: "Handoff",
			handoffLabel: "Handoff document",
			handoffStarted: "Handoff document generation started",
			handoffFailed: "Handoff failed: {detail}",
			handoffNoAgent: "This session has no running agent, so handoff is unavailable",
			handoffUnsupported: "This DSH build has no fork subagent, so handoff is unavailable",
			contextCompressed: "Compaction complete",
			contextBusy: "Session is running; compaction unavailable",
			contextFailed: "Compaction failed: {detail}",
			contextUnavailable: "Compaction service unavailable",
			contextCompactBiliManaged: "Manual compaction is unavailable: billion-context has taken over the official compact command",
			settingsSaveFailed: "Failed to save settings: {detail}",
			settingsOpenFailed: "Cannot open account settings; use the account menu to open Settings",
			gitModule: "Git changes",
			outputsModule: "Outputs",

			outputsExpandRest: "Show {count} more files",
			plansExpandRest: "Show {count} more plans",
			subagentsExpandRest: "Show {count} more subagents",
			listCollapse: "Collapse",
			outputsOpenFailed: "Cannot open this file in the right sidebar.",
			outputsExtLabel: "Extension {ext}",
			outputsMenuLabel: "Output actions",
			chatAddToChat: "Add to chat",
			// v0.21.6：outputs and git share one set of add-to-chat messages.
			chatAddDone: "Added to the chat input.",
			chatAddNoTarget: "No chat input is available on this page.",
			chatAddFailed: "Cannot add this file to the chat input.",
			chatAddUnsupported: "This file path cannot be referenced with @.",
			chatAddOutside: "This file is outside the session workspace and cannot be referenced with @.",
			// v0.23.0: manual files in the Outputs module.
			outputsAddFile: "Add file",
			outputsAddHint: "Only files in the current workspace; relative paths start at the workspace root",
			outputsAddPlaceholder: "Type a relative/absolute file path",
			outputsAddConfirm: "Confirm",
			outputsAddCancel: "Cancel",
			outputsAddOutside: "Only files in the current workspace can be added",
			outputsAddDirectory: "Only files can be added, not folders",
			outputsAddMissing: "The file does not exist",
			outputsAddInvalid: "Invalid path",
			outputsAddDuplicate: "This file is already in the Outputs module",
			outputsAddLimit: "At most {count} manual files",
			outputsAddFailed: "Cannot add this file: {detail}",
			outputsAddUnsupported: "the host has not loaded the manual-add route yet; restart DSH and try again",
			outputsAddDone: "Added {path}",
			outputsRemove: "Stop showing this file",
			outputsRemoveConfirm: "Hide this file?",
			outputsEmpty: "No output files in this session yet",
			chatAddToOutputs: "Add to Outputs",
			chatAddToOutputsDone: "Added to the Outputs module.",
			chatAddAlreadyOutputs: "This file is already in the Outputs module.",
			// v0.22.0：与 DSH 官方文件菜单同名的两个动作（浮窗打开 / 默认应用打开）。
			outputsOpenInFloat: "Open in floating panel",
			outputsOpenDefaultApp: "Open in default application",
			outputsOpenWithApp: "Open in {app}",
			outputsOpenAppFailed: "Cannot open this file: {detail}",
			outputsOpenAppUnavailable: "the host exposes no application opener",
			outputsOpenAppTimeout: "The open request timed out; check whether the application started.",
			outputsOpenFloatFailed: "Cannot open this file in a floating panel.",
			outputsCopyName: "Copy file name",
			outputsCopyRelativePath: "Copy relative path",
			outputsCopyAbsolutePath: "Copy absolute path",
			outputsAbsolutePathUnavailable: "This DSH version does not provide the absolute path; restart DSH.",
			outputsRevealFailed: "Cannot show this file in the file manager: {detail}",
			// v0.22.0：宿主进程仍是旧版（没有 workspace/reveal-dir 路由）时的提示。
			revealDirNeedsRestart: "the host has not loaded the folder reveal route yet; restart DSH and try again",
			copiedOutputName: "Copied file name",
			copiedOutputRelativePath: "Copied relative path",
			copiedOutputAbsolutePath: "Copied absolute path",
			gitGraph: "git graph",
			// v0.22.3: locate the current HEAD in the git graph.
			gitGraphLocateHead: "Locate HEAD",
			gitSummary: "{modified} modified · {added} added · {deleted} deleted · {untracked} untracked",
			gitChangedCount: "{count}",
			gitGraphFailed: "Failed to load git graph",
			graphLoading: "Loading…",
			graphEmpty: "This repository has no commits yet",
			graphFilesNone: "No file changes",
			graphLoadMore: "Load more",
			graphLoadingMore: "Loading next page…",
			graphAllLoaded: "All commits loaded",
			graphRetry: "Retry",
			copyShortHash: "Copy short hash",
			copyFullHash: "Copy full hash",
			copyMessage: "Copy commit message",
			copiedShortHash: "Short hash copied",
			copiedFullHash: "Full hash copied",
			copiedMessage: "Commit message copied",
			copyFailed: "Copy failed: {detail}",
			gitMergeToCurrent: "Merge into current branch",
			gitMergeDone: "Merged {commit} into current branch",
			gitMergeUpToDate: "Commit already included in current branch",
			gitMergeLocalChanges: "Local changes block the merge: {files} (commit or stash first)",
			gitMergeConflict: "Merge conflict — auto-aborted: {files}",
			gitMergeFailed: "Merge failed: {detail}",
			gitBranchCreateHere: "Create branch here",
			gitBranchCreatedHere: "Created and switched to branch \"{branch}\" from {commit}",
			gitBranchCreateBlocked: "A Git operation is in progress, so a branch cannot be created now",
			gitResetSoft: "reset (soft) — keep staged",
			gitResetMixed: "reset (mixed) — unstage changes",
			gitResetHard: "reset (hard) — discard changes",
			gitResetConfirm: "Confirm?",
			gitResetCancel: "Cancel",
			gitResetChecking: "Checking reset availability…",
			gitResetCheckFailed: "Unable to check reset availability",
			gitResetCurrentHead: "Current commit does not need a reset",
			gitResetNotCurrentAncestor: "Only commits in the current branch history can be reset to",
			gitResetDetachedHead: "No local branch is checked out, so it cannot be reset",
			gitResetOperationInProgress: "Finish or abort the current Git operation first",
			gitResetHardWarning: "This discards uncommitted changes to tracked files; untracked files are kept",
			gitResetSoftDone: "Reset --soft to {commit}",
			gitResetMixedDone: "Reset --mixed to {commit}",
			gitResetHardDone: "Reset --hard to {commit}",
			gitResetFailed: "Reset failed: {detail}",
			sessionRename: "Rename",
			sessionRenameDone: "Session renamed",
			sessionRenameFailed: "Rename failed: {detail}",
			sessionRenameUnavailable: "Session service unavailable; cannot rename",
			// v0.18.1: workspace/session title hover menus and inline renaming
			workspaceMenuLabel: "Workspace actions",
			workspaceMenuRename: "Rename workspace",
			workspaceMenuRevealFinder: "Show in Finder",
			workspaceMenuRevealExplorer: "Show in File Explorer",
			workspaceMenuRevealFolder: "Show in folder",
			workspaceMenuCopyPath: "Copy workspace path",
			workspaceRenameTitle: "Rename workspace",
			workspaceRenameDone: "Workspace renamed",
			workspaceRenameFailed: "Workspace rename failed: {detail}",
			workspaceRenameUnregistered: "This directory is not a registered workspace; cannot rename",
			workspaceRenameServiceDown: "Workspace service unavailable; cannot rename",
			workspaceRenameConflict: "Workspace name \"{name}\" is already in use",
			workspacePathMissing: "This workspace has no usable path",
			revealUnavailable: "This host cannot open a local file manager",
			revealFailed: "Could not show the file location: {detail}",
			copiedWorkspacePath: "Copied workspace path",
			sessionMenuLabel: "Session actions",
			sessionMenuPin: "Pin session",
			sessionMenuUnpin: "Unpin session",
			sessionMenuRename: "Rename",
			sessionMenuFork: "Fork session",
			sessionMenuCopyId: "Copy Session ID",
			sessionMenuCopyName: "Copy Session Name",
			sessionMenuArchive: "Archive session",
			sessionPinDone: "Session pinned",
			sessionUnpinDone: "Session unpinned",
			sessionPinFailed: "Pin failed: {detail}",
			sessionPinUnavailable: "Session service unavailable; cannot pin",
			sessionPinArchived: "This session is archived and cannot be pinned",
			sessionForkDone: "Forked session created",
			sessionForkFailed: "Fork failed: {detail}",
			sessionForkNeedsOpen: "This session must be migrated first; open it before forking",
			sessionForkUnavailable: "Session service unavailable; cannot fork",
			sessionArchiveDone: "Session archived",
			sessionArchiveFailed: "Archive failed: {detail}",
			sessionArchiveUnavailable: "Session service unavailable; cannot archive",
			sessionArchiveArchived: "The session is already archived",
			copiedSessionId: "Copied Session ID",
			copiedSessionName: "Copied session name",
			subagentsModule: "Subagents",
			subagentRunning: "Running",
			subagentDone: "Completed",
			subagentFailed: "Failed",
			subagentAddToInput: "Reference in composer",
			subagentMentionFailed: "Failed to insert the subagent reference",
			subagentOpenFailed: "Failed to open subagent session",
			tasksModule: "Tasks",
			tasksExpandDone: "Show completed tasks",
			taskDone: "Completed",
			taskTodo: "Pending",
			mcpModule: "MCP",
			mcpNone: "No MCP servers connected",
			mcpViewAll: "View all MCP servers",
			mcpPopupTitle: "Installed MCP servers",
			mcpToggleFailed: "MCP toggle failed: {detail}",
			// v0.25.0: MCP rows (icon + name + failed tag + gear + switch) and connector deep link.
			mcpToggleRestart: "Saved; restart DSH to apply",
			mcpFailedTag: "Failed",
			mcpOpenSettingsTitle: "Settings for {name}",
			mcpOpenSettingsManual: "Open Settings, then Plugins and Connectors, to find this MCP server.",
			mcpConnectorFeishu: "Feishu",
			mcpConnectorWecom: "WeCom",
			mcpConnectorDingtalk: "DingTalk",
			mcpConnectorTencentMeeting: "Tencent Meeting",
			mcpConnectorNotion: "Notion",
			mcpConnectorTencentDocs: "Tencent Docs",
			mcpConnectorLinear: "Linear",
			// v0.23.0: Plugins module (enable state and quick navigation of third-party plugins).
			pluginsModule: "Plugins",
			pluginsPendingUpdate: "Update",
			pluginsUpdateTitle: "New version v{version}",
			pluginsPopupTitle: "Installed plugins",
			pluginsViewAll: "View all plugins",
			pluginsSelfLocked: "This plugin cannot be disabled here",
			pluginsEmpty: "No third-party plugins installed",
			pluginsToggleFailed: "Plugin toggle failed: {detail}",
			pluginsToggleRestart: "Saved; restart DSH to apply",
			pluginsOpenManual: "Open Settings, then Plugins, to find this plugin.",
			pluginsPrevPage: "Previous page",
			pluginsNextPage: "Next page",
			settingsTitle: "HUD settings",
			settingsModules: "Modules",
			settingsPanelTitle: "HUD panel general settings",
			// v0.20.0：panel style (card / sidebar), above the side row; card is the default.
			settingsPanelStyle: "HUD panel style",
			settingsPanelStyleCard: "Card",
			settingsPanelStyleSidebar: "Sidebar",
			settingsPanelStyleHint: "Card style floats above the page; Sidebar style runs full height with a divider",
			// v0.19.0：panel display mode (fixed / hover)
			settingsPanelSide: "HUD panel side",
			settingsPanelSideLeft: "Left",
			settingsPanelSideRight: "Right",
			settingsPanelSideHint: "Show the panel to the left or right of the body, which makes room",
			settingsPanelNewSessionOpen: "Show by default on the new-session page",
			settingsPanelNewSessionOpenHint: "Applied every time the new-session page opens",
			settingsPanelChatOpen: "Show by default in chat sessions",
			settingsPanelChatOpenHint: "Only affects sessions without remembered state",
			settingsUsageTitle: "Usage module settings",
			settingsUsageDeepseek: "DeepSeek balance",
			settingsUsageOpencode: "OpenCode Go usage",
			settingsUsageCodex: "Codex quota",
			settingsUsageDeepseekHint: "Show the DeepSeek account balance",
			settingsUsageOpencodeHint: "Show OpenCode Go 5h/1w/1m usage",
			settingsUsageCodexHint: "Show the remaining Codex quota",
			// v0.22.0: Outputs module settings (max items + watched file types).
			settingsOutputsTitle: "Outputs module settings",
			settingsOutputsMax: "Max outputs shown",
			settingsOutputsMaxHint: "5–20, default 10; more than 3 stays collapsed by default",
			settingsOutputsExt: "Watched file types",
			settingsOutputsExtHint: "Only listed types are watched; clearing the list hides the Outputs module",
			settingsOutputsExtPlaceholder: "Type a file type and press Enter, e.g. png",
			settingsOutputsExtInvalid: "File types allow letters or digits only (auto lowercased), up to {max} characters",
			settingsOutputsExtDuplicated: "File type {ext} is already in the list",
			settingsOutputsExtMaxReached: "Up to {max} file types",
			settingsOutputsExtRemove: "Remove file type {ext}",
			settingsOutputsExtReset: "Restore the default watched formats",
			// v0.23.0: manual add switch and tag colors.
			settingsOutputsManualAdd: "Allow adding files manually",
			settingsOutputsManualAddHint: "Show the Add file button next to the Outputs title to add workspace files to the Outputs module. When enabled, the Outputs module stays visible even without any output files",
			settingsUsageFolded: "Folded usage display",
			settingsUsageFoldedHint: "Show the selected quota next to the title when folded",
			settingsUsageFoldedNone: "None (default)",
			settingsUsageFoldedDeepseek: "DeepSeek balance",
			settingsUsageFoldedOc5h: "OpenCode Go 5-hour quota",
			settingsUsageFoldedOc1w: "OpenCode Go weekly quota",
			settingsUsageFoldedOc1m: "OpenCode Go monthly quota",
			settingsUsageFoldedCodex5h: "Codex 5-hour quota",
			settingsUsageFoldedCodex1w: "Codex weekly quota",
			usageFoldedValue: "({value})",
			guideUsageFolded: "When folded, the title can show the balance or one quota. The setting picks which one.",
			settingsUsageOpencodeMissing: "Install and enable dsh-account-usage",
			settingsUsageOpencodeUnconfigured: "OpenCode Go key missing or subscription expired",
			settingsUsageCodexMissing: "Install and enable dsh-codex-subscription",
			settingsUsageCodexUnconfigured: "dsh-codex-subscription is on, but you are not signed in",
			settingsUsageCodexUnavailable: "dsh-codex-subscription is currently unavailable",
			settingsCancel: "Cancel",
			settingsConfirm: "Save settings",
			settingsReset: "Reset to defaults",
			settingsDrag: "Drag to reorder",
			settingsDragHint: "Drag the handle to reorder (top to bottom = panel order)",
			settingsModuleLocked: "Not shown on the new-session page; change it from a chat session",
			settingsHostOutdated: "The host half is not updated: panel side, defaults and the note dialog setting are not persisted yet. Restart DSH.",
			// v0.21.0: reset menu with three scopes (opened at the pointer, draft only, save still required).
			settingsResetMenu: "Reset options",
			settingsResetAll: "Reset all settings",
			settingsResetModules: "Reset module switches and order",
			settingsResetModuleSettings: "Reset module feature settings",
			settingsResetAlreadyDefault: "Already at defaults",
			// —— v0.18.5: “Usage guide” tab (one section per module; keep zh/en in pairs).
			//     From v0.19.0 the wording follows ASD-STE100: one action per sentence, imperative for instructions, no parentheses or semicolons. ——
			settingsGuideTab: "Usage guide",
			// v0.21.2: one heading per topic, each line reads “Name: description”.
			guideGroupModule: "Module",
			guidePanelGroupPanel: "HUD panel",
			guidePanelGroupToggle: "HUD panel buttons",
			guidePanelGroupSettings: "HUD settings",
			guideGitGroupGraph: "Graph page",
			guideGitGroupCommit: "Commit page",
			guidePlansGroupPage: "Plan page",
			guideNoteGroupEdit: "Note editor",
			guidePanelTitle: "HUD panel guide",
			guidePanelEntry: "Panel button: The “HUD panel” button at the top right of a chat page opens or closes the panel.",
			guidePanelEntryNew: "Floating button: The blank session page uses a floating button in the same place.",
			guidePanelSide: "Panel side: The panel opens on the right by default and you can move it to the left. The chat body and the input make room while it is open.",
			guidePanelStyle: "Panel style: Settings offer the card style or the sidebar style, and the card style is the default. The sidebar style meets the body at a divider.",
			guidePanelMemory: "Open state: Each session keeps its own open state. The blank session page starts collapsed and its default is a setting.",
			guidePanelSidebar: "Sidebar overlap: The panel hides while the right sidebar is open. A press on the entry button opens a floating panel. The panel returns to the state it had before the sidebar opened.",
			guidePanelChatTab: "Chat tab: The panel shows only on the Chat tab of a chat page. Other tabs hide the panel and grey out the entry button.",
			guidePanelOverlay: "Sidebar overlay: With the right sidebar open, the entry button floats the panel over the chat area. The body and the input stay in place. A click outside the panel or on the button closes it.",			// v0.24.3: the More entry and the official hover hints.
			guidePanelMore: "More entry: the More button appears on a name row or a file row on hover. It opens the same menu as the context menu.",
			guidePanelHover: "Hover hints: Name cards and module info cards all sit outside the HUD panel and never cover it. The entry button shows an official tooltip after 200ms. Info cards close after a brief delay and stay open for text selection on hover.",
			guideOfficialPanel: "Official panel: the HUD panel and the official session panel are mutually exclusive, so one hides while the other shows. A press frees docking space before it reaches the official toggle. The HUD comes back once the right sidebar closes.",
			guidePanelNewSession: "Blank page modules: The blank session page shows only Session, Usage, Git, Notes, To-do, MCP and Plugins.",
			guidePanelFold: "Fold a module: A click on its title folds or unfolds it. The Session module never folds. The folded state is saved per session.",
			guidePanelPin: "Pin: Click the pin on a card to pin that module. A pinned module sits right below Session.",
			guidePanelSettingsEntry: "Entry: Click the gear at the top right of the Session module. The “Usage guide” tab at the top opens this page.",
			guidePanelSettingsLayout: "Show and order: Tick modules in the left pane to show or hide them. Drag a card handle to set the panel order from top to bottom.",
			guidePanelSettingsPin: "Pin: A pin on each left-column card pins that module, and only one module can be pinned.",
			guidePanelSettingsCards: "Right pane cards: The right pane holds eight cards. They are HUD panel, Context, Usage, Outputs, Git changes, Notes, MCP and Plugins.",
			guidePanelSettingsSave: "Save and reset: “Save settings” turns active after a change, and closing or Esc discards. “Reset to defaults” opens its menu at the pointer.",
			guidePanelSettingsLocked: "Blank page limit: Modules that the blank session page hides are greyed there. The switches show the real state and do not change.",
			guidePanelSettingsChangelog: "Changelog: The “Changelog” tab at the top opens the version records. The current version carries the Current mark.",
			guidePanelSettingsDisabled: "Disabled reason: A disabled setting is greyed and its hint turns red to give the reason.",
			guidePanelNoSelect: "No selection: Panel and settings text is not selectable. Guides and changelogs stay selectable.",
			guideSessionTitle: "Session module",
			guideSessionShowNames: "Names and state: The workspace name, the session name and the session state. The states are Running, Awaiting approval, Awaiting answer, Waiting for subagents, Failed and Idle. Active and waiting labels show live elapsed time.",
			guideSessionShowModel: "Model chip: The provider, the model name and the reasoning level share one chip. The chip color follows the level.",
			guideSessionShowTeam: "Team chip: A purple Agent Team chip sits right of the model chip while teamwork is on.",
			sessionEffortSeparator: ": ",
			sessionEffortDefault: "Default",
			// v0.21.9：开启官方「智能体团队协作」后，模型标签右侧追加的紫色标签与悬停说明。
			sessionTeamBadge: "Agent Team",
			sessionTeamTitle: "Agent teamwork is on for this session",
			guideSessionWorkspaceMenu: "Workspace menu: A click on the workspace name opens a menu. The items are rename, show in the file manager and copy path.",
			guideSessionSessionMenu: "Session menu: A click on the session name opens a menu. The items are pin, rename, branch session, copy ID, copy name and archive.",
			guideSessionRename: "Rename: A click turns the name into an input and hides the state badge. Enter saves, Esc cancels and a click elsewhere also saves.",
			guideSessionNewPage: "Blank page: The blank session page shows no session title and no state badge.",
			guideContextTitle: "Context module",
			guideContextShowBar: "Fill bar: The color shows the fill ratio. Green runs from 0% to 40%, yellow from 40% to 90% and red above 90%.",
			guideContextShowRatio: "Fill ratio: The title shows the current fill, the limit and the ratio. A click on the title folds or unfolds the module.",
			guideContextShowLines: "Two lines: The first line holds the turn count, the step count and tok/s. The second line holds the token total and the cache hits.",
			guideContextHoverBar: "Fill segments: A hover shows seven categories with their share and a one-decimal percent. They are System prompt, Tool definitions and User messages. They also include Injected content, Skill injection, Assistant messages and Tool results.",
			guideContextHoverLines: "Line details: A hover on the two lines shows the full counts and usage details.",
			guideContextHoverPanel: "Hint position: Context details and stats hints sit outside the HUD panel and never cover it.",
			guideContextCompress: "Compact: The button works while the session is idle. It is greyed while a task runs or the context compacts, and reads Compacting during compaction. Billion-context blocks manual compaction while active.",
			guideContextHandoff: "Handoff: The menu to the right of Compact starts a subagent. The subagent writes a handoff document in docs/handoff.",
			guideContextFoldedBar: "Folded bar: A folded context module keeps the usage bar and hides the compress and handoff buttons. Turn it off in HUD settings.",
			guideUsageTitle: "Usage module",
			guideUsageShowDeepseek: "DeepSeek balance: It always shows, and it shows a dash when there is no data.",
			guideUsageShowOpencode: "OpenCode usage: The usage percents of the three OpenCode Go windows.",
			guideUsageShowCodex: "Codex quota: A subscription shows the 5-hour and weekly quota. Without a subscription the free quota shows. A gpt-reserve quota adds one row.",
			guideUsageClick: "Jump: A click on the balance or a percent opens the matching settings page.",
			guideUsageFolded: "Folded info: The title shows the balance or one quota while folded. The shown value follows the setting.",
			guideUsagePlugins: "Related plugins: dsh-account-usage supplies the DeepSeek balance and the OpenCode usage. dsh-codex-subscription supplies the Codex quota. A click on an address opens its repository.",
			guideOutputsTitle: "Outputs module",
			guideOutputsShowList: "List: The output files of this session. The sources are written files, delivered files, generated images and manual adds. Files from terminal commands are not listed.",
			guideOutputsShowOrder: "Order and count: The list sorts by the last change time. Three files show first and the rest expand. The maximum is 10 by default and you can set 5 to 20.",
			guideOutputsManualAdd: "Add file: A setting shows the add button. With it on, the module keeps an empty state when there are no files. With it off, a session without outputs hides the module.",
			guideOutputsManualRules: "Add rules: Type a workspace relative path or an absolute path. Press Enter to confirm and Esc to cancel. Manual entries skip the watched formats.",
			guideOutputsManualLimit: "Limit: A session holds up to 50 manual entries.",
			guideOutputsManualError: "Error hints: A missing path, a folder or a listed file shows a hint. A path beyond the limit also shows one. A workspace outside path gets a red dot and a light red background.",
			guideOutputsRemove: "Remove: The trash button sits in the hover actions of a product row. A click asks for a second confirm or cancel. The file hides only for this session and returns after it changes again.",
			guideOutputsHover: "Hover info: A 0.2-second hover on a file row shows the file name, absolute path and edit time. The card sits outside the HUD panel.",
			guideOutputsOpen: "Open: A click opens the file content in the right sidebar. A format without preview opens in the default application.",
			guideOutputsHoverActions: "Hover actions: The row right shows @ and a default application button. Some formats list more applications. The More button sits at the far right.",
			guideOutputsScope: "Scope: Only workspace files that still exist are listed. The sources are this session and its subagents. A branched session keeps the outputs and manual records from before the branch.",
			guideOutputsMenu: "Context menu: A right click on a file row opens the menu. The items are add to chat, reveal, copy and remove.",
			guideOutputsAddToChat: "Add to chat: The item adds the file as an @ reference to the chat input.",
			guideGitTitle: "Git module",
			guideGitShowBranch: "Branch and count: The title shows the current branch and the number of changed files.",
			guideGitShowFiles: "Change groups: The files come in a staged group and an unstaged group. The file count sits right of each group name.",
			guideGitHoverChat: "Hover 0.2 seconds: File and folder rows show name, absolute path and stage state. File rows also show edit time. The leftmost @ is the quote button.",
			guideGitIgnore: "Ignore: A right click on a file or folder adds it to .gitignore in the repository root.",
			guideGitDiff: "Diff: A click on a file opens the diff in the right sidebar. The menu stages or unstages the file and has no output item for folders. It also adds to the chat, adds to Outputs, reveals and copies.",
			guideGitRevert: "Revert: The button reverts all unstaged changes and deletes untracked files. A confirmation comes first.",
			guideGitBranch: "Branch button: A click switches to an existing branch or creates a new one.",
			guideGitBranchDelete: "Delete branch: Hover a branch, click delete, then confirm. The current branch has no delete button.",
			guideGitInit: "Init repository: Outside a repository the title button reads this. A click makes the repository and writes a .gitignore.",
			guideGitGraph: "Open: The “git graph” button opens the commit list.",
			guideGitGraphMenu: "Menu: A right click on a commit copies it, creates a branch, merges it or resets to it.",
			guideGitGraphMore: "Paging: A Load more button appears at the end of the list. Click it for the next page.",
			guideGitGraphLocate: "Locate HEAD: The top-right button scrolls to the HEAD of the current branch and briefly highlights the commit.",
			guideGitCommit: "Commit and AI: “commit” commits the staged files. “AI generate” writes the message from the prompt and the staged changes.",
			guideGitCommitEmpty: "Nothing staged: The button still opens the dialog with no staged file.",
			guideGitPrompt: "Prompt: Generation uses the prompt and the staged changes only and reads no conversation. The default prompt holds the date and version rules.",
			guideTasksTitle: "Tasks module",
			guideTasksShowList: "Task list: The tasks and their states. A running task has a rotating icon.",
			guideTasksShowCount: "Counts: The bottom line shows the done, running and pending counts.",
			guideTasksDone: "Done tasks: They stay at the bottom and open on click.",
			guideTasksLive: "Live: The list refreshes when the tasks change.",
			guideTasksOnly: "Shown when: The module shows only while tasks exist.",
			guideSubagentsTitle: "Subagent tasks module",
			guideSubagentsShowList: "List: All subagents of the current session, indented by level. Three show first when there are more.",
			guideSubagentsShowState: "State color: Yellow while running, red on failure and green when finished.",
			guideSubagentsOpen: "Open: A click opens that subagent session in the right sidebar. The main session stays open.",
			guideSubagentsOnly: "Shown when: The module shows only while subagents exist.",
			guideSubagentsAddToInput: "Add to input: Hover a subagent row and click the @ button. The subagent session joins the current composer. Clicking the row still opens the subagent chat.",
			guidePlansTitle: "Plan list module",
			guidePlansShowList: "Plan list: The plans from plan mode. Yellow is pending approval, green is executed and grey is discarded with a strikethrough.",
			guidePlansShowCount: "Counts: The bottom line shows the counts of the three states.",
			guidePlansFold: "Folded plans: Three show first and more open on click.",
			guidePlansOnly: "Shown when: The module shows only while plan records exist.",
			guidePlansOpen: "Open: A click on any row shows the full plan.",
			guidePlansMarkdown: "Markdown: The full plan renders as Markdown.",
			guidePlansQuote: "Quote to input: The @ on the row inserts the full plan into the input.",
			guidePlansHover: "Hover info: A 0.2-second hover on a plan row shows the name, creation time and state. The card sits outside the HUD panel.",
			guideMcpTitle: "MCP module",
			guideMcpShowList: "Server list: The installed official connectors and the custom MCP servers.",
			guideMcpToggle: "Switch: A click starts or stops the server without a page refresh.",
			guideMcpScope: "Scope: Only the target server changes. Some setups need a DSH restart.",
			guideMcpPaged: "Paging: Pages follow the configured page size. Page controls sit at the bottom.",
			guideMcpPageSize: "Page size: 2 to 20, 5 by default. Locked while paging is off.",
			guideMcpViewAll: "View all: Appears above the page controls when paging is on. Click it to open the full list.",
			guideMcpConnectors: "Connectors and custom MCP servers: Each row shows an icon, a name, a gear and a switch. Click the gear to open the connector settings page of that MCP. A server that fails to start shows a Failed tag beside its name.",
			guidePluginsTitle: "Plugins module",
			guidePluginsShowList: "Plugin list: The installed third-party plugins without the official plugins.",
			guidePluginsIcon: "Icon: Each row shows the plugin icon at its left.",
			guidePluginsState: "State: The title shows enabled plugins and the total.",
			guidePluginsOrder: "Order: This plugin is always first and the others follow the plugin list.",
			guidePluginsPending: "Pending updates: with the dialog mode off, pending plugins follow this plugin and return to their place after the update.",
			guidePluginsToggle: "Toggle: Click the switch to enable or disable a plugin. Some plugins need a DSH restart.",
			guidePluginsOpen: "Open: Click a plugin name to open its page in the plugin manager.",
			guidePluginsSelf: "This plugin: dsh-awesome-hud stays first and its switch is grey.",
			guidePluginsUpdate: "Updates: DSH checks for new versions on the first open each day. A new version shows the yellow Update tag.",
			guidePluginsPaged: "Paging: Pages follow the configured page size from 2 to 20, 5 by default. Page controls sit at the bottom.",
			guidePluginsViewAll: "View all: Appears above the page controls when paging is on. Click it to open the full list.",
			guidePluginsScope: "Scope: Only installed plugins show here. You cannot uninstall or add plugins here.",
			guideNoteTitle: "Notes module",
			guideNoteShowShared: "Workspace share: The notes are shared per workspace. All sessions in one workspace directory use one set of notes.",
			guideNoteShowCount: "Saved per note: Each note saves its own title and text. Text has no limit and images stop at 20.",
			guideNoteLimit: "Count limit: Change it in settings from 5 to 20, and the default is 5.",
			guideNoteList: "List: A click opens the editor and a hover shows copy and delete buttons.",
			guideNoteDrag: "Order: Drag the handle at the left of a note bar to change the order.",
			guideNoteCreateFromChat: "Create from chat: The input text and images start a new note.",
			guideNoteAdd: "Add note: A new empty note opens in the editor.",
			guideNoteQuote: "Quote to input: Hover a note bar and click @ to add quote, and type @ or / while editing.",
			guideNoteDeleteAll: "Delete: The button turns into cancel and confirm, and a confirm deletes. Delete all needs a confirmation too.",
			guideNoteImportEnabled: "Create and import: Both buttons work only when the input holds text or images.",
			guideNoteEdit: "Open and back: The editor opens inside the module by default. The back button returns to the list.",
			guideNoteTitleLabel: "Title: The editor changes the title. An empty title becomes “Note n” with n as the largest list n plus 1.",
			guideNoteImages: "Images: Paste images into the editor. Drag a thumbnail to change the order.",
			guideNoteResize: "Height: Drag the handle below the input to set the height. All notes share one height and the dialog keeps a fixed height.",
			guideNoteImport: "Import: The import clears the note text and images first. It then writes the input text and images and skips other attachments. A non-empty note asks first.",
			guideNoteSend: "Send to chat: The send clears the input text and images first. It then writes the note and adds images in note order. A non-empty input asks first.",
			guideNoteClear: "Clear: A click turns it into Cancel and Confirm delete. Confirming clears the text and the images. The button is greyed while the note is empty.",
			guideNoteSwitch: "Switch notes: The arrows next to the title step through notes in list order and wrap around.",
			guideNotePopup: "Dialog editor: Turn it on in settings. A click on a note bar then opens the dialog and the module stays a list.",
			guideNoteImage: "Image preview: wheel or trackpad zooms, drag pans, arrows switch.",
			guideTodoTitle: "To-do module",
			guideTodoShowShared: "Workspace share: The list is shared per workspace. All sessions in one workspace directory use one list and order.",
			guideTodoShowCount: "Count and fold: The title shows the done count. Completed items stay below and open on click.",
			guideTodoCheck: "Check: A check marks an item done and a second click restores it.",
			guideTodoEdit: "Add and edit: Type in the input and press Enter to add an item. A click on the item text edits it and a delete asks first.",
			guideTodoDrag: "Order: Drag the handle at the left of a row. The handle covers the full row height and the order saves on release.",
			guideTodoClear: "Clear done: A confirmation comes first. The button is greyed when no item is done.",
			guideTodoCopy: "Duplicate: the copy button in the hover actions inserts an identical pending todo at the top.",
			// v0.20.1: “Changelog” tab (version list on the left, grouped items on the right; keep zh/en in pairs).
			settingsChangelogTab: "Changelog",
			changelogLatest: "Current",
			changelogUpdatedAt: "Updated",
			// v0.21.0: note dialog editing, scoped resets, changelog limit, official dropdown.
			// v0.21.1: note dialog dismiss and image drag settle fixes
			changelog0211GroupNote: "Notes: dialog and images",
			changelog0211DialogClose: "Dragging a text selection out of the dialog and releasing no longer closes it.",
			changelog0211ImageSettle: "Note images settle in place after a drag without left-right jitter.",
			// v0.21.1: git commit, layout and ignore
			changelog0211GroupGit: "Git: commit, layout and ignore",
			changelog0211CommitEmpty: "The commit button opens the dialog even when nothing is staged.",
			changelog0211CommitEmptyGrey: "AI generate and commit stay disabled until a file is staged.",
			changelog0211PromptInline: "The date and version rules are part of the default prompt and can be edited.",
			changelog0211VersionPin: "The message uses the project's current version and no longer bumps it.",
			changelog0211DialogBackdrop: "The commit dialog closes on a backdrop click without breaking text selection.",
			changelog0211ActionsLayout: "The three git buttons share the full module width.",
			changelog0211BranchWidth: "The branch button has a fixed width and truncates long names.",
			changelog0211GitIgnore: "Right-click a file or a folder to add it to the root .gitignore.",
			changelog0211StatusU: "An untracked file now shows the status letter U.",
			// —— v0.21.2 ——
			changelog0212GroupSession: "Session: model and level",
			changelog0212Merge: "The model name and the reasoning level share one label.",
			changelog0212Levels: "The lowest level is grey, the highest purple, the rest blue.",
			changelog0212Off: "Thinking off shows the model name only.",
			changelog0212Default: "The default reasoning level shows as Default.",
			changelog0212NoReasoning: "Models without reasoning levels show a grey name only.",
			changelog0212GroupPanel: "HUD panel: folding per session",
			changelog0212FoldsPerSession: "Module folding is saved for each session.",
			changelog0212FoldsDefault: "A session opens context, tasks, subagents, plans and outputs by default.",
			// v0.21.2: .gitignore on repository init, context handoff, pinning for every module
			changelog0212GitInit: "Initializing a repository now writes .gitignore.",
			changelog0212GitInitMerge: "An existing .gitignore receives only the missing common entries.",
			changelog0212GitLoading: "The git module appears at once and shows no title button while it loads.",
			changelog0212CommitNoContext: "AI commit messages no longer read the session context.",
			changelog0212CommitFromStaged: "The message comes from the prompt and the staged changes only.",
			changelog0212Handoff: "A menu next to the compact button writes a handoff document.",
			changelog0212HandoffAgent: "A subagent of the current session writes it and sends no report back.",
			changelog0212GroupContext: "Context handoff",
			changelog0212GroupPin: "Module pinning",
			changelog0212Pin: "Any module can be pinned from the HUD settings.",
			changelog0212PinPanel: "A pinned module stays below the session module.",
			changelog0212PinOne: "Only one module can be pinned at a time.",
			changelog0212PinRestore: "Cancelling a pin returns the module to its earlier position.",
			changelog0212PinMigration: "The old pin-in-place option now pins the context module.",
			changelog0212FoldsFolded: "Usage, Git, Notes, To-do and MCP start folded.",
			changelog0212FoldsMemory: "Folding is kept after a restart.",
			changelog0212FoldsNew: "A new session inherits the changes made on the new-session page.",
			changelog0212FoldsReenter: "Re-entering the new-session page restores the default folding.",
			changelog0212GroupGit: "Git and outputs",
			changelog0212Hover: "Row actions hide as soon as the pointer leaves.",
			changelog0212Keyboard: "Actions stay visible when Tab moves focus.",
			changelog0212SubagentTab: "A subagent task opens as a tab in the current pane.",
			changelog0212OutputsScope: "Outputs list only files this session wrote and that still exist.",
			changelog0212OutputsNoScan: "Other sessions and manual edits no longer appear.",
			// —— v0.21.3: subagent outputs and the Current mark in the version list ——
			changelog0213GroupOutputs: "Outputs: subagent files",
			changelog0213SubagentFiles: "Documents, sheets, slides and images from subagents appear too.",
			changelog0213Order: "The list mixes both and keeps the newest change first.",
			changelog0213GroupBranch: "Outputs: branched sessions",
			changelog0213BranchKeep: "A branched session keeps the outputs from before the branch.",
			changelog0213BranchSubagent: "Subagent outputs of the source session appear as well.",
			changelog0213BranchRounds: "Inherited turns get their changed files back from the source session.",
			changelog0213GroupChangelog: "Changelog: current version",
			changelog0213TocBadge: "The version list marks the current version as Current.",
			changelog0213BadgeSame: "The mark uses the same style as the version card.",
			changelog0214GroupMcp: "MCP module",
			changelog0214GroupGit: "Git: diff target",
			changelog0214GroupOutputs: "Outputs: ownership",
			changelog0214OwnOnly: "The list covers this session and its subagents only.",
			changelog0214NoForeign: "Files changed by other sessions no longer appear.",
			changelog0214Preview: "A file without a turn review opens its file preview.",
			changelog0214ReviewFallback: "A file changed in an earlier turn still opens its review.",
			changelog0214SameName: "A file with a shared name no longer opens another directory.",
			changelog0214Switch: "The enable switches now match the settings pane.",
			changelog0214OldStyle: "The old custom switch styles are removed.",
			changelog0215GroupOutputs: "Outputs: delivered",
			changelog0215Present: "Files this session presents also join the outputs list.",
			changelog0215Outside: "A delivered path outside the workspace is not listed.",
			changelog0216GroupMenu: "Git: file menu",
			changelog0216MenuAdd: "The change file menu adds Add to chat, reveal and three copies.",
			changelog0216MenuTop: "Stage, revert and ignore stay at the top of the menu.",
			changelog0216MenuBoth: "Both the staged area and the changes area offer these items.",
			changelog0216MenuFolder: "A folder row offers the same items.",
			changelog0216MenuFolderRef: "A folder reference uses the official directory form.",
			changelog0216MenuDisabled: "A deleted file or a path outside the workspace is disabled.",
			changelog0216MenuFit: "The menu moves up near the viewport edge and scrolls.",
			changelog0216GroupIconPath: "Git: icons and paths",
			changelog0216IconBundled: "The copy and folder icons now use bundled assets.",
			changelog0216IconRevert: "The revert menu uses a new icon.",
			changelog0216TreeCaret: "The tree fold marker matches the module title.",
			changelog0216MenuSubdir: "A session in a subfolder references the file by its workspace path.",
			changelog0216GroupContext: "Context: fill bar",
			changelog0216ContextBar: "The fill bar splits into seven categories with their share.",
			changelog0216ContextScale: "The five message parts scale to the official total.",
			changelog0219GroupSession: "Session and outputs",
			changelog0219AgentTeam: "A purple Agent Team chip sits right of the model chip when teamwork is on.",
			changelog0219GroupPanel: "Panel style",
			changelog0219GroupNotes: "Notes",
			changelog0219NoteActions: "Closing the note editor no longer leaves the delete button on the row.",
			changelog0219PanelShadow: "The card style keeps its outline and adds a light shadow.",
			changelog0219TeamWrap: "When the model chip is too wide, the team chip drops to the next line.",
			changelog0219OutputsHint: "The outputs list no longer shows a truncation hint.",
			// v0.21.10: outputs extension whitelist update (videos / archives / legacy Office / txt in, cd and clark out).
			changelog0220GroupNotes: "Notes",
			changelog0220NoteQuote: "Hover a note bar to quote the note into the input.",
			changelog0220NoteQuoteImage: "Quoted note images carry the note title and an index.",
			changelog0220NoteCopy: "A copy button duplicates a note below its original.",
			changelog0220NoteSwitch: "The note editor steps to the previous and next note with arrows.",
			changelog0220NoteClearSplit: "Clear is now two keys, Cancel and Confirm delete.",
			changelog0220NoteZoom: "The image preview zooms, pans and switches images.",
			changelog0220GroupPlan: "Plan list",
			changelog0220PlanActions: "A plan row quotes into the input or hides.",
			changelog0220GroupOutputs: "Outputs",
			changelog0220OutputFloat: "An output file opens in a floating panel.",
			changelog0220OutputApp: "An output file opens in its default application.",
			changelog0220OutputMax: "Shown outputs can be set from 5 to 20 and the default is 10.",
			changelog0220OutputExt: "Watched file types are customizable with 27 by default and a limit of 40.",
			changelog0220GroupGit: "Git",
			changelog0220GitMenuFloat: "A change file opens in a floating panel from its menu.",
			changelog0220GitMenuApp: "A change file opens in its default application from its menu.",
			changelog0220BranchDelete: "The branch menu deletes a branch after a confirm step.",
			changelog0220DiffAlign: "The added and removed counts stay right aligned.",
			changelog0220GroupLook: "Interface",
			changelog0220ButtonTone: "Hover buttons color icons blue for add and red for delete.",
			changelog0220SettingsHead: "The HUD settings tab bar is taller and roomier.",
			changelog0220GroupFix: "Fixes",
			changelog0220RevealDir: "The Git folder context menu reveals the folder again.",
			// v0.22.1: Git performance fixes (root cause of the slow panel on Windows).
			changelog0221GroupGit: "Git: performance",
			changelog0221GitParallel: "The Git panel opens faster, because its snapshot commands run at the same time.",
			changelog0221Untracked: "Untracked line counts come from the plugin itself, without one git call per file.",
			changelog0221Cache: "The panel reuses one snapshot for reads within 1.5 seconds, and parallel reads run once.",
			changelog0221WriteBusy: "Buttons stay disabled while a write runs, so one action runs once.",
			changelog0221GroupSession: "Session and menus",
			changelog0221WorkspaceReveal: "Show in Finder opens the workspace folder itself, not its parent.",
			changelog0221NameClick: "Click a name to rename it, and right-click a name to open its menu.",
			changelog0221MenuMeasured: "The Git menu measures its real height and stays inside the window.",
			changelog0221ConfirmOrder: "The confirm buttons in the Git graph menu put Cancel on the left and the action on the right.",
			changelog0221BranchColor: "The delete icon of a branch is red.",
			changelog0221GroupContext: "Context panel",
			changelog0221Breakdown: "A new switch keeps the seven usage groups under the bar at all times.",
			changelog0221GroupHud: "Interface",
			changelog0221PollQuiet: "The Git panel stops repainting an unchanged list, so hover actions react faster.",
			// v0.22.2：Git refresh, folding and branch menu fixes.
			changelog0222GroupRefresh: "Git: refresh",
			changelog0222RefreshNow: "The Git list refreshes after each write, without waiting for the next poll.",
			changelog0222BranchMenu: "The branch menu shows the current branch in a new repository before the first commit.",
			changelog0222GroupFold: "Git: folding",
			changelog0222FoldFix: "The Git section folds correctly after you switch sessions.",
			changelog0222GroupCache: "Git: snapshot cache",
			changelog0222CacheRace: "An old Git snapshot read no longer overwrites newer data.",
			// v0.22.3: folded context bar, output and Git hover actions, graph HEAD locate.
			changelog0223GroupContext: "Context: folded bar",
			changelog0223KeepBar: "A new setting keeps the usage bar visible while the context section is folded.",
			changelog0223HideCompact: "Compress and handoff hide while the section is folded.",
			changelog0223GroupOutputs: "Outputs: hover actions",
			changelog0223OutputActions: "A hover on an output file shows the add-to-chat and default-application buttons.",
			changelog0223GroupGit: "Git: hover and graph",
			changelog0223GitChat: "Git change rows gain the add-to-chat button on the left of their hover actions.",
			changelog0223GraphLocate: "The git graph gains a Locate HEAD button that scrolls to the current HEAD.",
			changelog0223GroupPlansMenu: "Plans and menu labels",
			changelog0223PlanStyle: "Approved plan names no longer carry a line-through and look like pending plans.",
			changelog0223RevealLabel: "The reveal item in Outputs and Git uses the same wording as the workspace menu.",
			changelog0223GroupCaret: "UI: fold arrows",
			changelog0223CaretStyle: "Fold arrows in module heads, the file tree and dropdowns now use the official chevron.",
			// v0.23.0: manual outputs, tag colors, per-session removal and one-decimal percentages.
			changelog0230GroupOutputs: "Outputs: manual add",
			changelog0230ManualAdd: "A new Add file button on the Outputs head adds a workspace file to this session by path.",
			changelog0230Remove: "A new trash button in the hover actions asks for a second confirm.",
			changelog0230Empty: "An empty Outputs module keeps its empty state and add entry.",
			changelog0230Archives: "Default watched formats no longer include zip, tar and gz archives.",
			changelog0230GitAdd: "The Git change file menu gains Add to Outputs for files.",
			changelog0230Instant: "A manual entry appears at the top of the list at once.",
			changelog0230GroupContext: "Context: percent precision",
			changelog0230Percent: "Context breakdown percents keep one decimal place.",
			changelog0230GroupCompat: "Outputs: default watched formats",
			changelog0230Setting: "A new setting turns the Add file button on and is off by default.",
			changelog0230Path: "A manual add takes a workspace relative path or an absolute path.",
			changelog0230Error: "A missing path, a folder or a listed file shows a hint in the input row.",
			changelog0230Outside: "A path outside the workspace shows a red dot and a light red background.",
			changelog0230ManualLimit: "One session holds up to 50 manual output entries.",
			changelog0230NoFormat: "A manual entry does not need a watched format.",
			changelog0230HideScope: "A removed file hides only for this session and returns after it changes again.",
			changelog0230GroupPlugins: "Plugins module",
			changelog0230PluginModule: "A new Plugins module lists installed third-party plugins and their state.",
			changelog0230PluginIcon: "Each plugin row shows the plugin icon at its left.",
			changelog0230PluginToggle: "A switch on each plugin row enables or disables the plugin.",
			changelog0230PluginOpen: "A click on a plugin name opens its page in the plugin manager.",
			changelog0230PluginOrder: "This plugin stays first and the others follow the plugin manager order.",
			changelog0230PluginCheck: "DSH checks for plugin updates on the first open each day.",
			changelog0230PluginTag: "A new version turns the version tag yellow and shows Update.",
			changelog0230PluginRefresh: "An updated plugin drops the Update tag and shows its version.",
			changelog0230PluginScope: "The module only views and toggles the installed plugins.",
			changelog0230PluginSelf: "The switch of dsh-awesome-hud is grey and cannot turn it off.",
			changelog0230GroupPlan: "Plan list",
			changelog0230PlanNoDelete: "The plan hover actions keep only the quote button.",
			// v0.23.1: plan quote button style regression; outputs records follow a session fork.
			changelog0231GroupPlan: "Plan list: hover action fix",
			changelog0231PlanActions: "The plan hover actions no longer hide the quote button.",
			changelog0231GroupOutputs: "Outputs: fork inheritance",
			changelog0231ForkInherit: "A forked session keeps the manual add and remove records of its source session.",
			changelog0231GroupPlugins: "Plugins: paged list",
			changelog0231PluginsPaged: "The plugin module settings can page the list at five plugins per page.",
			changelog0231GroupWeb: "Web: session read fallback",
			changelog0231WebDetail: "Fix the Web HUD context detail showing only 3 categories.",
			changelog0231WebOutputs: "Fix the hidden Outputs module when a Web session has no outputs.",
			// v0.23.2: subagent failure state labels, past sessions included.
			changelog0232GroupSession: "Session: failure label",
			changelog0232FailedSession: "A failed session shows a red failure label in the session header.",
			changelog0232RenameHide: "A rename hides the state label and lets the input fill the row.",
			changelog0232GroupSubagents: "Subagents: failure state",
			changelog0232FailedLabel: "A failed subagent shows a red Failed status label.",
			changelog0232History: "Failed subagents in past sessions show the same label.",
			changelog0232GroupOutputs: "Outputs: empty state",
			changelog0232EmptyHide: "With manual add off, an empty session hides the outputs module.",
			changelog0232GroupSubagentMention: "Subagents: add to input",
			changelog0232SubagentMention: "Hover a subagent and click @ to add it to the composer.",
			changelog0232GroupPluginsPopup: "Plugins: dialog and paging",
			changelog0232PluginsPopup: "New dialog setting lists all installed plugins.",
			changelog0232PluginsPagedDisabled: "The paging switch is disabled in dialog mode.",
			changelog0232GroupMcp: "MCP: paging",
			changelog0232McpPaged: "The MCP list gets a paged display setting.",
			changelog0232GroupLook: "Look and interaction",
			changelog0232IconSparkle: "New icons for the AI generate button and the usage module.",
			changelog0240GroupPanel: "HUD panel",
			changelog0240OfficialPriority: "Two-way exclusion: opening one panel closes the other.",
			changelog0240OfficialRestore: "Host-owned reserve: declare --dsh-chat-end-reserve and let the host move content and composer.",
			changelog0240OfficialJudge: "Detection: the rendered official session panel decides, and docked and overlay panels both count.",
			changelog0240OfficialDegrade: "Compatibility: if an upstream release changes the DOM, both panels stay usable and no error appears.",
			changelog0241GroupPanel: "Panels",
			changelog0241OfficialOrder: "Yielding: the HUD closes only after the official panel renders.",
			changelog0241OfficialRetry: "A panel that fails to appear, or vanishes at once, gets one more press.",
			changelog0241OfficialDock: "The left side frees docking space so the official panel no longer covers the transcript.",
			changelog0241HudSwitch: "The HUD toggle now retries when it cannot close the official panel.",
			changelog0241OfficialPress: "A press closes the HUD before it reaches the official toggle.",
			changelog0241HudRestore: "The HUD reopens once the right sidebar closes, on the new-session page too.",
			changelog0241OfficialYield: "The HUD yields as soon as the official panel opens.",
			changelog0241DesktopFiles: "Git and outputs open files through the new official desktop API.",
			changelog0241SidebarRestore: "Animation frames no longer count as a narrow window.",
			changelog0241GroupLook: "Look",
			changelog0241SmoothReset: "Closing the HUD resets the transcript and composer smoothly in sync with the 160ms panel exit.",
			changelog0241NarrowOverlay: "On narrow windows the HUD hides and opens as an opaque overlay without reflow.",
			changelog0241GroupNote: "Notes",
			changelog0241NoteAlign: "The textarea and its highlight layer share one box.",
			changelog0241NoteCompose: "Composing text stays visible under its underline.",
			// v0.24.2 起：fixed five categories, fixed order, only non-empty groups show up.
			changelogGroupFeature: "New features",
			changelogGroupExperience: "Experience",
			changelogGroupChange: "Behavior changes",
			changelogGroupFix: "Bug fixes",
			changelogGroupOther: "Other changes",
			changelog0242SidebarUx: "The HUD panel and the right sidebar now work together more smoothly.",
			changelog0242ResetDefaults: "Restore defaults now resets the MCP and the Plugins settings on the HUD settings page.",
			changelog0242ChatTabOnly: "The HUD panel now shows only on the Chat tab of a session page and stays hidden on every other tab.",
			// v0.24.3: More entries plus the official hover cards and tooltip.
			changelog0243DotsSession: "The workspace and the session names in the Session module now carry a More entry on the right. A click opens the same context menu.",
			changelog0243DotsRows: "Product rows and Git files and folders now carry the same More entry at the far right of the hover action bar.",
			changelog0243HoverCards: "Hovering a workspace or a session name for 200ms now shows the official hover card.",
			changelog0243HoverCardRows: "The workspace card gives the name, the path and the creation time, and the session card adds the relative time and the status dot.",
			changelog0243Tooltip: "Hovering the HUD entry for 200ms now shows the official tooltip under the button. The copy switches between Show HUD panel and Hide HUD panel with the panel state.",
			changelog0243PageSize: "The Plugins and MCP modules now let you set a custom maximum number of items per page. The setting becomes active only when paging is on.",
			changelog0243ViewAll: "With paging on, the Plugins and MCP modules now show a View all button above the page controls. A click opens the full list dialog.",
			changelog0243NoPopup: "The dialog mode setting for the plugin list is gone. Anyone who had it on returns to the normal list and opens the full list from View all.",
			changelog0243NoteSpace: "Notes no longer miss the space after an insert. Inserting a skill, file, folder or session now adds a space after it.",
			changelog0243Compacting: "The Compact button is now disabled and reads Compacting while the current session compacts. It returns to normal when compaction ends.",
			// v0.25.0: The MCP module lists official connectors and custom servers together and adds a gear that opens settings.
			changelog0250Connectors: "The MCP module now lists installed official connectors and custom MCP servers together.",
			changelog0250Gear: "MCP rows now have a gear button to the left of the switch. A click opens the connector settings page of that MCP.",
			changelog0250RowStyle: "MCP rows now show an icon, a name and a switch. A server that fails to start shows a Failed tag beside its name.",
			changelog0250ManagerRows: "The MCP module now recognizes the custom servers shown on the official Connectors page. These servers appear and can be switched on or off again.",
			// v0.25.1: Live elapsed time on status labels and the themed hover card surface.
			changelog0251StatusElapsed: "The Running, Waiting for subagents, Awaiting approval and Awaiting answer labels now show live elapsed time.",
			changelog0251HoverSurface: "The workspace and session hover cards now use a white background and black text in the light theme.",
			changelog0251HoverInfo: "Plan rows, outputs, changed files and folders show info cards on hover. File and folder cards open after 0.2 seconds.",
			changelog0251HoverOutside: "Plan, output, context, Git and name hover cards now sit outside the HUD panel.",
			changelog0251HoverDismiss: "Info cards now close after a short delay when the pointer leaves. Moving the pointer onto a card keeps it open so its text can be selected.",
			changelog0233GroupPlugins: "Plugin module",
			changelog0233PendingBadge: "Count highlight: the count label turns yellow automatically while any plugin has a pending update.",
			changelog0233PendingFirst: "Pending first: plugins with a pending update follow dsh-awesome-hud and return to their place after the update.",
			changelog0233GroupNote: "Note menu",
			changelog0233NoteAt: "Reference completion: Type @ at a line start or after a space to insert a file, folder, or session.",
			changelog0233NoteStyle: "The completion menu matches the composer and highlights inserted items.",
			changelog0233NoteSlash: "Skill completion: Type / at a line start or after a space to list skills.",
			changelog0233NoteFilter: "Live filter: skill suggestions narrow as you type.",
			changelog0233GroupTodo: "Todo module",
			changelog0233TodoCopy: "Duplicate a todo: the copy button inserts a copy at the top.",
			changelog0232NoSelect: "Panel and settings text cannot be selected while guides stay selectable.",
			changelog0210GroupOutputs: "Output formats",
			changelog0210Formats: "Outputs now accept videos, archives, legacy Office files and txt, and drop cd and clark.",
			changelog0218GroupSession: "Git: session not ready",
			changelog0218Workspace: "A session missing from the host store now resolves through its registered workspace.",
			changelog0218Bounded: "If that also fails, a hint appears after three tries instead of loading forever.",
			changelog0218GroupCompact: "Git paging and compaction",
			changelog0218GraphMore: "The Git graph shows Load more at the bottom at once.",
			changelog0218BiliCompact: "With billion-context active, the compact button explains the limit.",
			changelog0218CompactKind: "Official compaction errors now report as errors.",
			changelog0217GroupContext: "Context: detail figures",
			changelog0217Cache: "The detail figures no longer freeze on the first snapshot.",
			changelog0217Reasoning: "An assistant message includes its reasoning text.",
			changelog0217Official: "The seven figures use the official density.",
			changelog0217GroupGit: "Git: visible load failures",
			changelog0217GitTrust: "The trust fence uses the official admit API and accepts the bind address, so LAN access is no longer refused.",
			changelog0217GitError: "A failing git poll shows its cause with a retry control instead of spinning forever.",
			changelog0217GitSession: "A session that is not ready no longer reports an error and recovers when snapshots sync.",
			changelog0217GroupPin: "Order: pinned stays first",
			changelog0217PinDrag: "Dragging other modules cannot move above the pinned one, and the saved order keeps it first.",
			changelog0217PinFix: "A pinned module lowered by an older saved order returns to the top when the panel opens.",
			changelog021GroupNote: "Notes: dialog editing",
			changelog021NotePopup: "The Notes card adds a dialog editing setting, and it is off by default.",
			changelog021NoteOpen: "A click on a note bar opens the dialog, and the module stays a list.",
			changelog021NoteCreate: "A new note also opens in the dialog.",
			changelog021NoteClose: "Click the close button or the area outside the dialog to close it.",
			changelog021NoteSave: "Changes in the dialog are saved as you type.",
			changelog021NoteImagesFix: "Create from chat now keeps the imported images.",
			changelog021GroupReset: "Settings: reset options",
			changelog021ResetMenu: "The reset button now opens three options at the pointer.",
			changelog021ResetAll: "“Reset all settings” restores every setting on the page.",
			changelog021ResetModules: "“Reset module switches and order” restores the left pane only.",
			changelog021ResetFeatures: "“Reset module feature settings” restores the right pane only.",
			changelog021ResetDraft: "A reset changes the draft only, and Save settings still applies it.",
			changelog021GroupChangelog: "Changelog: version limit",
			changelog021Cap: "The changelog page shows the newest 20 versions at most.",
			changelog021Trim: "Older version records are removed.",
			changelog021GroupUsage: "Usage: dropdown style",
			changelog021Dropdown: "The folded usage setting uses the official dropdown menu.",
			changelog021DropdownLayer: "The dropdown menu now renders above the settings dialog.",
			changelog021GroupGit: "Git: changed files",
			changelog021GitHover: "Changed files have hover actions to stage, unstage or revert.",
			changelog021GitTree: "A tree view groups changed files by folder and supports collapse.",
			changelog021GitFolder: "Folder rows apply stage, unstage and revert to all files inside.",
			changelog021GitTreePersist: "The tree view setting is saved and kept after restart.",
			changelog021GroupOutputs: "Outputs: tags and menu",
			changelog021OutputExt: "Output files show a blue extension tag on the left.",
			changelog021OutputMenu: "Right-click an output to add it to chat, reveal it or copy paths.",
			changelog021GroupPanel: "Panel: sticky titles",
			changelog021StickyTitle: "Module titles stick below the fixed area while scrolling.",
			changelog021Date: "The changelog shows each version date.",
			changelog021HintRemoved: "The staged hint text is removed.",
			changelog021Selected: "The selected item has a check mark, and unavailable items are greyed.",
			changelog021Close: "Click outside the menu or press Esc to close it.",
			changelog0201GroupChangelog: "Changelog: version records",
			changelog0201Tab: "The settings dialog has a new Changelog tab.",
			changelog0201LatestFirst: "The left pane lists all versions, and the newest version comes first.",
			changelog0201PerRelease: "Each release adds one entry at the top of the page.",
			changelog0201GroupSettings: "Settings: saving and hints",
			changelog0201SaveButton: "The footer button is “Save settings” and stays grey until you change a setting.",
			changelog0201NoCancel: "The settings page no longer has a Cancel button.",
			changelog0201DisabledRed: "A greyed setting shows the reason in red text.",
			changelog0201GroupUsage: "Usage: folding and plugin dependencies",
			changelog0201Folded: "When folded, the title can show the balance or one quota.",
			changelog0201NoJump: "The Jump button is removed from the Usage module.",
			changelog0201OcDependency: "The OpenCode Go quota hides when dsh-account-usage is off.",
			changelog0201CodexDependency: "The codex quota hides when dsh-codex-subscription is off.",
			changelog0201UsageGrey: "Both usage settings are greyed while their plugin is unavailable.",
			changelog0201GroupNoteTodo: "Notes and To-do: drag and delete",
			changelog0201DragCommit: "Release a drag to commit the last preview position.",
			changelog0201DragEscape: "Press Esc to cancel a drag and restore the item.",
			changelog0201ClickEdit: "Click To-do text or a note title to edit it.",
			changelog0201InlineDelete: "A single delete asks for a second click in the same row.",
			changelog0201NoteNumber: "A note number uses the largest current number plus one.",
			changelog0201GroupCommit: "Git commit: AI prompt",
			changelog0201PromptFirst: "The prompt and the staged changes come first.",
			changelog0201ContextHint: "Session context only helps to read the intent.",
			changelog0201NoteRule: "A user note must still follow the date and version rules.",
			changelog0200GroupPanel: "HUD panel style: card and sidebar",
			changelog0200PanelStyle: "HUD settings adds a panel style with Card and Sidebar.",
			changelog0200PanelDefault: "The default is Card, so the look does not change after upgrade.",
			changelog0200PanelSidebar: "Sidebar fills the height and uses one divider against the body.",
			changelog0200GroupOutputs: "Outputs: terminal changes and path hints",
			changelog0200OutputsTerminal: "The Outputs module also lists files that terminal commands write.",
			changelog0200OutputsKeep: "The list stays after you restart DSH.",
			changelog0200OutputsPath: "Point to a file row for 0.5 seconds to see its full path.",
			changelog0200GroupNote: "Notes: many notes and an editor",
			changelog0200NoteMulti: "Notes become a list that you can drag to reorder.",
			changelog0200NoteLimit: "The note limit goes from 5 to 20.",
			changelog0200NoteImages: "A note takes pasted images, up to 20 per note.",
			changelog0200NoteFromChat: "Create from chat copies the chat input and does not send it.",
			changelog0200GroupStability: "HUD settings: saving and stability",
			changelog0200NoteSaveFix: "The note limit is checked only when you change the limit.",
			changelog0200SaveFix: "A failed save no longer locks the settings dialog.",
			changelog0200GroupCommit: "Git commit: AI prompt",
			changelog0200PromptArea: "The commit dialog adds a folded AI prompt area.",
			changelog0200PromptEdit: "You can edit the prompt, save it or restore the default.",
			changelog0200PromptBypass: "A custom prompt skips the default date prefix and version check.",
			changelog0200GroupOther: "Other",
			changelog0200FileRow: "A changed file row shows name, folder and added or removed lines.",
			changelog0200GuideSync: "The usage guide follows the panel style and the notes.",
			balanceModule: "Usage",
			balanceTotal: "DeepSeek balance",
			balanceLoadFailed: "Failed to load balance",
			usageEmptyHint: "No usage data yet: sign in to DeepSeek for the balance, install and enable dsh-account-usage for OpenCode Go usage, or install and sign in to dsh-codex-subscription for Codex quota.",
			valueOpenDeepseek: "Open Settings → Account & balance → deepseek",
			valueOpenOpencode: "Open Settings → Account & balance → opencode go",
			valueOpenCodex: "Open Settings → Codex subscription",
			codexFiveHour: "Codex 5h quota",
			codexWeekly: "Codex weekly quota",
			codexFreeQuota: "Codex free quota",
			codexReserve: "Codex gpt-reserve quota",
			codexReserveNamed: "Codex gpt-reserve quota ({name})",
			ocRolling: "oc-go 5h usage",
			ocWeekly: "oc-go 1w usage",
			ocMonthly: "oc-go 1m usage",
			fallbackSession: "New session",
			expandModule: "Expand",
			collapseModule: "Collapse",
			closeModal: "Close",
			tasksSummary: "{done} completed · {active} in progress · {pending} pending",
			plansModule: "Plan list",
			plansDiscarded: "Discarded",
			plansPending: "Pending review",
			plansApproved: "Approved",
			plansSummary: "{approved} approved · {pending} pending review · {discarded} discarded",
			plansUntitled: "Untitled plan",
			plansCreatedAt: "Created {time}",
			hoverPlanCreatedAt: "Created {time}",
			hoverPlanCreatedAtUnknown: "Creation time unavailable",
			hoverEditedAt: "Edited {time}",
			hoverEditedAtUnknown: "Edit time unavailable",
			hoverStaged: "Staged",
			hoverUnstaged: "Unstaged",
			// v0.22.0: plan row hover actions (quote into the input / hide from the module).
			planAddToInput: "Add to input",
			planQuoteChipLabel: "Plan: {title}",
			planQuoteFailed: "Failed: cannot write to the input",
			gitActionsTitle: "File actions",
			gitAddToStage: "add to stage",
			gitRemoveFromStage: "remove from stage",
			// v0.21.6：a deleted change has no file to reference.
			gitChatDeleted: "This file was deleted and cannot be referenced with @.",
			gitRootUnavailable: "The repository root is unavailable. Refresh and try again.",
			gitRevertOption: "revert",
			gitRevertAllTitle: "Discard all unstaged changes?",
			gitRevertAllConfirm: "{count} unstaged change(s) will be discarded: tracked files are reverted and untracked new files are deleted; the staged area is untouched. This cannot be undone.",
			gitRevertAllStagedNote: "{count} staged file(s) will NOT be discarded; to discard them, remove them from the stage first, then run revert.",
			gitRevertFileTitle: "Discard changes of this file?",
			gitRevertFolderTitle: "Discard changes in this folder?",
			gitRevertFolderConfirm: "{count} changed file(s) under this folder will be discarded: tracked files are reverted and untracked new files are deleted. This cannot be undone.",
			gitRevertFileUntracked: "「{path}」is a new file; discarding will delete it. This cannot be undone.",
			gitRevertFileIntentToAdd: "「{path}」is an intent-to-add file; discarding will delete it. This cannot be undone.",
			gitRevertFileTracked: "The unstaged changes of 「{path}」will be reverted.",
			gitRevertFileStagedPartial: "This file also has staged content: only the unstaged part is reverted; the file and its staged content are kept.",
			gitAffectedFiles: "Affected files ({count})",
			gitCancel: "Cancel",
			gitConfirmDanger: "Discard",
			gitConfirmDelete: "Delete",
			gitCommitTitle: "commit",
			gitCommitSummary: "{count} staged file(s) will be committed",
			gitCommitPlaceholder: "Enter commit message",
			gitAiGenerate: "generate",
			gitAiGenerating: "Generating…",
			gitAiConfirm: "Confirm?",
			gitAiConfirmHint: "This will use DeepSeek's official DeepSeek Flash model (effort: low), not the current session model, and it never reads the session conversation.",
			// v0.20.0: "AI prompt" section inside the Git commit dialog.
			gitPromptTitle: "AI prompt",
			gitPromptCustom: "Custom",
			gitPromptHint: "Only affects commit messages from generate. Generation uses this prompt and the staged changes only and never reads the session conversation; the staged diff is appended automatically. The default path pins the project's current version, and a custom prompt disables both the date-prefix and version corrections.",
			gitPromptPlaceholders: "Placeholders: {{spec}} commit convention, {{today}} today's date, {{project}} project and version. The session conversation is no longer injected",
			gitPromptSave: "Save",
			gitPromptRestore: "Restore default",
			gitPromptSaved: "Prompt saved",
			gitPromptRestored: "Default prompt restored",
			gitPromptLoadFailed: "Failed to load the prompt: {detail}",
			gitPromptSaveFailed: "Failed to save the prompt: {detail}",
			gitPromptNotPersistent: "The host half is not updated: the prompt lasts only for this run and is lost after a DSH restart",
			gitCommitEmpty: "Enter a commit message",
			gitCancelOrCommit: "Cancel",
			gitConfirmCommit: "commit",
			gitStageDone: "Staged 「{path}」",
			gitStageAllTitle: "Stage all unstaged files",
			gitStageAllDone: "Staged {count} file(s)",
			gitUnstageAllTitle: "Unstage all staged files",
			gitUnstageAllDone: "Unstaged {count} file(s)",
			gitUnstageDone: "Unstaged 「{path}」",
			gitRevertDone: "Reverted 「{path}」",
			gitStageFolderDone: "Staged {count} file(s) in this folder",
			gitUnstageFolderDone: "Unstaged {count} file(s) in this folder",
			gitRevertFolderDone: "Discarded changes in {count} file(s) under this folder",
			gitRevertAllDone: "Discarded unstaged changes in {count} file(s)",
			gitRevertAllDoneWithStaged: "Discarded unstaged changes in {count} file(s); {staged} staged file(s) were left untouched",
			gitRevertSkipped: "{count} entr(y/ies) could not be reverted (nested repository/submodule or permissions): {paths}; please handle them manually.",
			gitDiffUnavailable: "Cannot open the file: install and enable dsh-better-sidebar to view its working-tree diff.",
			gitDiffOpenFailed: "Failed to open the git diff: {detail}",
			gitCommitDone: "Committed successfully",
			gitOperationFailed: "Operation failed: {detail}",
			// v0.22.1: title-row hint while a Git write is running.
			gitBusy: "Working…",
			// v0.21.1: empty commit dialog and .gitignore wording
			gitCommitEmptyStaged: "Nothing is staged for commit. Stage a file first.",
			gitAddToGitignore: "add to .gitignore",
			gitIgnoreDone: "Added to .gitignore: {path}",
			gitIgnoreCreated: "Created .gitignore and added: {path}",
			gitIgnoreExisting: "Already in .gitignore: {path}",
			gitIgnoreTrackedHint: "Git already tracks 「{path}」, so the rule applies only after you untrack it",
			gitAiFailed: "Commit message generation failed: {detail}",
			gitBranchSwitch: "Switch branch",
			gitBranchLoading: "Loading…",
			gitBranchEmpty: "No local branches",
			gitBranchListFailed: "Failed to load branches: {detail}",
			gitBranchSwitched: "Switched to branch \"{branch}\"",
			gitBranchAlreadyOn: "Already on branch \"{branch}\"",
			gitBranchFailed: "Failed to switch branch: {detail}",
			gitBranchConflict: "Failed to switch branch: local changes in these files block the switch: {files}. Commit, stash, move or delete them first.",
			gitBranchAdd: "Add branch",
			gitBranchAddPlaceholder: "New branch name…",
			gitBranchAddConfirm: "Add",
			gitBranchCreated: "Created and switched to branch \"{branch}\"",
			gitBranchDelete: "Delete branch",
			gitBranchDeleteConfirm: "Delete",
			gitBranchDeleted: "Deleted branch \"{branch}\"",
			gitBranchDeleteFailed: "Failed to delete branch: {detail}",
			gitBranchCreateFailed: "Failed to create branch: {detail}",
			gitInitRepo: "init repo",
			gitInitRepoTitle: "Initialize a git repository in the current workspace",
			gitInitDone: "Git repository initialized",
			// v0.21.2: create or complete .gitignore when the repository is initialized
			gitInitIgnoreCreated: "Git repository initialized and .gitignore created",
			gitInitIgnoreMerged: "Git repository initialized and .gitignore completed",
			gitIgnoreFailed: "Failed to write .gitignore: {detail}",
			gitInitFailed: "Failed to initialize the repository: {detail}",
			gitNoRepo: "The current workspace is not a git repository",
			// v0.21.2: git snapshot is still on its way when entering a session page
			gitLoading: "Loading git status…",
			// v0.21.7 (issue #3): terminal hint when git polling keeps failing, with a retry control
			gitErrorTitle: "Cannot load git status",
			gitErrorForbidden: "Rejected by the trust fence: open the panel from a local address, or configure connection.trustedHosts in the profile and retry",
			gitErrorGeneric: "Refresh failed: {detail}",
			gitRetry: "Retry",
			// v0.21.8: terminal hint when neither a live session nor a registered workspace resolves
			gitErrorNoSession: "No live session or workspace could be resolved: reopen the panel inside a session, or register the current directory as a workspace",
			noteModule: "Notes",
			notePlaceholder: "Jot something down…",
			noteMenuSkills: "Skills",
			noteMenuSessions: "Chats",
			noteMenuSubagents: "Subagent sessions",
			noteMenuUserOnly: "user-only",
			noteMenuEnter: "Open folder",
			noteAgeNow: "just now",
			noteAgeMinutes: "{n} min",
			noteAgeHours: "{n} h",
			noteAgeDays: "{n} d",
			noteAgeMonths: "{n} mo",
			noteMenuFiles: "Files and folders",
			noteMenuEmpty: "No matches",
			noteMenuLoading: "Loading…",
			noteMenuHint: "↑↓ to move · Enter to insert · Tab to enter folder · Esc to close",
			noteMenuDrill: "Tab to enter folder",
			noteClear: "Clear",
			noteClearConfirm: "Confirm delete",
			noteClearCancel: "Cancel",
			// v0.22.0: switch to the previous / next note from the editor title row.
			noteSwitchPrev: "Previous note",
			noteSwitchNext: "Next note",
			noteClearFailed: "Clear failed: unable to save the note",
			noteSendToChat: "Add to chat",
			noteSendFailed: "Failed: cannot access the current session input",
			noteSendTargetMissing: "Failed: no session available in this workspace",
			noteSendBusy: "Failed: the session is sending right now, try again in a moment",
			// v0.22.0: the note bar "@" button quotes a note into the input (append, never clears).
			noteAddToInput: "Add to input",
			noteQuoteChipLabel: "Note: {title}",
			noteQuoteImageDetail: "{count} images",
			noteQuoteImageLine: "Image {index}: {name}",
			noteQuoteBusy: "Failed: the input is submitting, try again later",
			noteQuoteUnsupported: "Failed: this DSH version cannot insert quotes",
			noteQuoteFailed: "Failed: cannot write to the input",
			noteQuoteImagesFailed: "Quote added, but the images were not attached",
			noteQuoteImagesLimitedAttached: "Note quoted. The input holds up to 20 images, so {attached} of {total} were attached.",
			noteQuoteImagesLimitedNone: "The note text was quoted. The input already holds {used} images, so none were attached.",
			noteQuoteEmpty: "The note is empty",
			// v0.19.0: note images, import from chat, overwrite confirmation
			noteImageLimit: "A note holds at most {count} images",
			noteImageRemove: "Remove this image",
			noteImagePreview: "View full size",
			noteImageStorageUnavailable: "Images cannot be persisted here, so they stay for this session only",
			noteImageUnavailable: "This DSH version cannot add images to the input; only the text was written",
			noteImportFromChat: "Import from chat",
			noteImportEmpty: "The session input has nothing to import",
			noteImportConfirm: "This clears the note's text and images first, then writes what the session input holds",
			noteImportSkippedFiles: "Skipped {count} non-image attachment(s)",
			noteAddOverwriteConfirm: "This clears the session input's text and images first, then writes the note",
			noteConfirmOverwrite: "Clear and write",
			// v0.20.0: multiple notes (list view / editor view / count limit).
			noteDefaultTitle: "Note {count}",
			noteUntitled: "Untitled note",
			noteEmpty: "No notes yet. Click “Add note” to create one.",
			noteAdd: "Add note",
			noteCreateFromChat: "Create from chat",
			noteDeleteAll: "Delete all notes",
			noteDeleteAllTitle: "Delete all notes",
			noteDeleteAllNote: "This deletes all {count} notes and their images. This cannot be undone.",
			noteDeleteAllConfirm: "Delete all",
			noteDelete: "Delete note",
			noteCopy: "Copy note",
			noteCopySuffix: "_copy",
			noteCopyLimitReached: "The note limit of {count} blocks copying",
			noteImagePrevious: "Previous image",
			noteImageNext: "Next image",
			noteImageZoomReset: "Reset zoom",
			noteBack: "Back to notes",
			noteDrag: "Drag to reorder",
			noteTitlePlaceholder: "Note title",
			noteStorageUnavailable: "Save failed: unable to write local storage",
			noteLimitReached: "The note limit is reached ({count}). Change it in HUD settings.",
			// v0.21.0: note editor dialog.
			noteEditDialogTitle: "Edit note",
			settingsNoteTitle: "Notes module settings",
			settingsNoteMax: "Maximum notes",
			settingsNoteMaxHint: "5–20, default 5",
			settingsNotePopup: "Edit note content in a dialog",
			settingsNotePopupHint: "Clicking a note bar opens the editor in a dialog, and the module stays a list",
			settingsGitTitle: "Git changes module settings",
			settingsGitView: "Changed-file view",
			settingsGitViewHint: "List shows each file; tree groups files by folder",
			settingsGitViewList: "List",
			settingsGitViewTree: "Tree",
			// v0.23.1: plugins module settings.
			settingsPluginsTitle: "Plugins module settings",
			settingsPluginsPaged: "Paginate the plugin list",
			settingsPluginsPagedHint: "Page controls appear at the bottom when enabled",
			settingsPluginsPageSize: "Plugins per page",
			settingsPluginsPageSizeHint: "2-20, 5 by default",
			settingsPluginsPageSizeHintDisabled: "Takes effect after pagination is on",
			settingsMcpTitle: "MCP module settings",
			settingsMcpPaged: "Paginate the MCP list",
			settingsMcpPagedHint: "Page controls appear at the bottom when enabled",
			settingsMcpPageSize: "MCP servers per page",
			settingsMcpPageSizeHint: "2-20, 5 by default",
			settingsMcpPageSizeHintDisabled: "Takes effect after pagination is on",
			todoModule: "Todo",
			todoExpandDone: "Show completed items",
			todoPlaceholder: "Add a todo…",
			todoCancel: "Cancel",
			todoConfirm: "Confirm",
			todoEdit: "Edit",
			todoDelete: "Delete",
			todoCopy: "Duplicate todo",
			todoDeleteConfirm: "Confirm delete",
			todoMarkDone: "Mark as completed",
			todoMarkPending: "Mark as pending",
			todoClear: "Clear completed",
			todoClearTitle: "Clear completed todos",
			todoClearNote: "This will remove all completed todos from the list. This action cannot be undone.",
			todoClearConfirm: "Clear",
			todoDrag: "Drag to reorder",
		};

		/** 浏览器侧 Host 基址（与官方插件同款 null-origin 兜底）。 */
		function hostBase() {
			const origin = globalThis.location?.origin;
			return origin !== undefined && origin !== "null" ? origin : "http://dsh.internal";
		}

		function interpolate(template, values) { return template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? ""); }

		/** host JSON API：POST /awesome-hud/api/<method>。错误携带 code。 */
		function call(method, payload) {
			return fetch(`${hostBase()}${PREFIX}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload ?? {}) }).then(async (response) => {
				const body = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
				if (!response.ok || body.ok !== true) {
					const error = new Error(typeof body.error === "string" ? body.error : body.error?.message || `HTTP ${response.status}`);
					error.code = typeof body.code === "string" ? body.code : undefined;
					// 冲突文件清单等结构化附带数据由 host 回传，提示文案需要它列出现有文件
					if (Array.isArray(body.files)) error.files = body.files;
					throw error;
				}
				return body;
			});
		}

		// —— 宿主原生打开能力（v0.18.1）：每页只探测一次，失败按不可用处理 ——
		// available=false 时「在 Finder 中显示」置灰；fileManager 决定该项文案（finder/explorer/directory）。
		let hostDesktopCache = null;
		function readHostDesktop() {
			if (hostDesktopCache !== null) return hostDesktopCache;
			hostDesktopCache = call("workspace/desktop")
				.then((body) => ({
					available: body?.available === true,
					fileManager: typeof body?.fileManager === "string" ? body.fileManager : null,
				}))
				.catch(() => ({ available: false, fileManager: null }));
			return hostDesktopCache;
		}

		// —— DSH 官方会话文件接口（v0.22.0）——
		// 官方把「在文件管理器中显示 / 用默认应用打开」挂在 Remote 会话命名空间上；
		// 该命名空间有两种暴露方式：`remote.session`（细粒度服务）与 `remote`（聚合对象），
		// 任一存在即可。缺失时返回 null，调用方据此隐藏菜单项或降级到宿主路由。
		function officialSessionOf(ctx) {
			for (const key of ["remote.session", "remote"]) {
				try {
					const service = ctx.get(key);
					const session = key === "remote" ? service?.session : service;
					if (session !== null && session !== undefined && typeof session.openWorkspacePath === "function") return session;
				} catch { /* 服务未就绪时试下一个 */ }
			}
			return null;
		}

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
			return fetch(`${hostBase()}${PREFIX}/settings`).then(async (response) => {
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
		});
		function iconKey(name, keepColors) { return `${name}|${keepColors ? 1 : 0}`; }
		/**
		 * v0.20.1：资产不可用时的内联兜底图标（只在 fetch 失败时使用，优先级低于宿主资产）。
		 * 「更新日志」标签图标正式来源是 assets/icons/changelog.svg；旧宿主尚未放行白名单时
		 * 该文件会 404，这里用同一路径渲染，刷新页面即可看到图标，重启 DSH 后自动回到资产来源。
		 */
		const FALLBACK_ICONS = Object.freeze({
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
				if (typeof globalThis.addEventListener !== "function") return undefined;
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
			const menu = react.createElement("div", { ref: menuRef, className: "hud-git-menu hud-context-menu", role: "menu", "aria-label": props.label, style: { left: effective.left, top: effective.top, width: menuWidth } },
				items.map((item) => react.createElement(react.Fragment, { key: item.key },
					item.separatorBefore === true ? react.createElement("div", { className: "hud-git-menu-divider" }) : null,
					react.createElement("button", {
						type: "button",
						role: "menuitem",
						className: "hud-git-menu-item",
						disabled: item.disabled === true,
						"aria-disabled": item.disabled === true ? "true" : undefined,
						title: item.disabled === true ? item.reason ?? item.label : undefined,
						onClick: (event) => {
							event?.stopPropagation?.();
							if (item.disabled === true) return;
							close?.();
							item.run?.();
						},
					},
					item.icon === undefined ? null : react.createElement(MenuIcon, item.icon),
					react.createElement("span", { className: "hud-menu-label" }, item.label)))));
			return react_dom.createPortal(react.createElement(react.Fragment, null,
				react.createElement("div", {
					style: { position: "fixed", inset: 0, zIndex: 2147483004, background: "transparent" },
					onClick: () => close?.(),
					onContextMenu: (event) => { event.preventDefault(); close?.(); },
				}),
				menu), document.body);
		}

		/**
		 * v0.22.1：Git 模块菜单容器。
		 * 估算位置只用于首帧；渲染后按实测尺寸夹取一次，避免长文案换行或靠近视口底部时被裁掉；
		 * 默认应用名是异步补全的（文案变长会改变高度），因此每次渲染都重新夹取。
		 */
		function GitMenu(props) {
			const menuRef = react.useRef(null);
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
			return react.createElement("div", { ref: menuRef, className: "hud-git-menu", role: "menu", style: { left: position.left, top: position.top, width: props.width } },
				props.children);
		}

		// —— v0.18.2：「HUD 面板设置」持有者（面板样式 + 展开侧位 + 两处默认开合）——
		//     宿主 settings 是权威值，但读取是异步的；面板首帧（位置/是否展开）必须同步可得，
		//     因此先读 localStorage 镜像，宿主设置返回后再对账（旧宿主没有 panel 段时保持镜像）。
		//     v0.20.0：追加 style（面板样式，默认 card，与宿主 lib/settings.js 同规则）。
		function defaultPanelSettings() {
			return { style: "card", side: "right", newSessionOpen: false, chatOpen: true };
		}
		function normalizePanelSettings(raw) {
			const base = defaultPanelSettings();
			if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return base;
			return {
				style: PANEL_STYLES.includes(raw.style) ? raw.style : base.style,
				side: PANEL_SIDES.includes(raw.side) ? raw.side : base.side,
				newSessionOpen: typeof raw.newSessionOpen === "boolean" ? raw.newSessionOpen : base.newSessionOpen,
				chatOpen: typeof raw.chatOpen === "boolean" ? raw.chatOpen : base.chatOpen,
			};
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
		// —— v0.20.0：「便笺」模块设置（条数上限，5–20，默认 5）——
		// v0.21.0：追加 popupEdit（在弹窗页面中进行便笺内容编辑，默认关闭）。
		// 收敛函数与便笺模块共用（函数声明提升，定义在便笺区域）。
		function defaultNoteSettings() {
			return { maxCount: NOTE_COUNT_DEFAULT, popupEdit: NOTE_POPUP_EDIT_DEFAULT };
		}
		function normalizeNoteSettings(raw) {
			const base = defaultNoteSettings();
			if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return base;
			return {
				maxCount: normalizeNoteMaxCount(raw.maxCount),
				popupEdit: raw.popupEdit === true,
			};
		}
		/** v0.21.0：「git变更」模块设置（变更文件查看方式，默认列表）。 */
		function defaultGitSettings() {
			return { view: GIT_VIEW_DEFAULT };
		}
		function normalizeGitView(value) {
			return value === "tree" ? "tree" : GIT_VIEW_DEFAULT;
		}
		function normalizeGitSettings(raw) {
			const base = defaultGitSettings();
			if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return base;
			return { view: normalizeGitView(raw.view) };
		}
		// —— v0.22.0：「产物」模块设置（最大展示数量 5–20、监控文件格式标签）——
		/** 收敛最大展示数量：取整并夹到 5–20，非数字回默认 10。 */
		function normalizeOutputMaxCount(value) {
			const number = typeof value === "number" ? value : Number(value);
			if (!Number.isFinite(number)) return OUTPUT_COUNT_DEFAULT;
			return Math.min(OUTPUT_COUNT_MAX, Math.max(OUTPUT_COUNT_MIN, Math.round(number)));
		}
		/** 收敛单个格式标签：去空白、去前导点、转小写；只接受字母数字且 ≤10 字符。 */
		function normalizeOutputExtension(value) {
			if (typeof value !== "string") return "";
			const trimmed = value.trim().replace(/^\.+/u, "").toLowerCase();
			return /^[a-z0-9]{1,10}$/u.test(trimmed) ? trimmed : "";
		}
		/** 收敛格式列表：非数组回默认；逐项规范化、丢空、去重、最多 40 个。 */
		function normalizeOutputExtensions(raw) {
			if (!Array.isArray(raw)) return [...DEFAULT_OUTPUT_EXTENSIONS];
			const out = [];
			for (const item of raw) {
				const extension = normalizeOutputExtension(item);
				if (extension === "" || out.includes(extension)) continue;
				out.push(extension);
				if (out.length >= OUTPUT_EXT_MAX_TAGS) break;
			}
			return out;
		}
		/** 监控格式是否仍是默认清单（顺序一致视为默认）。 */
		function sameOutputExtensions(list) {
			const value = Array.isArray(list) ? list : [];
			if (value.length !== DEFAULT_OUTPUT_EXTENSIONS.length) return false;
			return value.every((extension, index) => extension === DEFAULT_OUTPUT_EXTENSIONS[index]);
		}
		function defaultOutputSettings() {
			return {
				maxCount: OUTPUT_COUNT_DEFAULT,
				extensions: [...DEFAULT_OUTPUT_EXTENSIONS],
				manualAdd: false,
			};
		}
		function normalizeOutputSettings(raw) {
			if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return defaultOutputSettings();
			const source = Array.isArray(raw.extensions) ? raw.extensions : [...DEFAULT_OUTPUT_EXTENSIONS];
			let extensions = normalizeOutputExtensions(source);
			// v0.23.0：老设置没有 migrated 标记时剔除压缩包（一次性迁移）；宿主保存后会写 migrated:1。
			if (raw.migrated !== 1) extensions = extensions.filter((extension) => !OUTPUT_ARCHIVE_EXTENSIONS.includes(extension));
			return {
				maxCount: normalizeOutputMaxCount(raw.maxCount),
				extensions,
				manualAdd: raw.manualAdd === true,
			};
		}
		/** 「产物」设置是否全部为默认（用于设置页「恢复默认」判断与脏检查）。 */
		function sameOutputSettings(settings) {
			if (settings === null || typeof settings !== "object") return true;
			return settings.maxCount === OUTPUT_COUNT_DEFAULT
				&& settings.manualAdd !== true
				&& sameOutputExtensions(settings.extensions);
		}

		// —— 「插件」模块设置（列表是否分页展示 + 每页最大展示数量）——
		// 本轮：删除弹窗展示开关（改为分页区上方的「查看全部插件」入口），新增 pageSize（2–20，默认 5）。
		// 数值口径与 lib/settings.js 保持一致：读侧夹取，非法值回默认。
		const PLUGINS_PAGE_SIZE_MIN = 2;
		const PLUGINS_PAGE_SIZE_MAX = 20;
		const PLUGINS_PAGE_SIZE_DEFAULT = 5;
		/** 收敛「插件」每页数量：取整并夹到 2–20；非数字回默认。 */
		function normalizePluginsPageSize(value) {
			const number = typeof value === "number" ? value : Number(value);
			if (!Number.isFinite(number)) return PLUGINS_PAGE_SIZE_DEFAULT;
			return Math.min(PLUGINS_PAGE_SIZE_MAX, Math.max(PLUGINS_PAGE_SIZE_MIN, Math.round(number)));
		}
		function defaultPluginsSettings() {
			return { paged: false, pageSize: PLUGINS_PAGE_SIZE_DEFAULT };
		}
		function normalizePluginsSettings(raw) {
			const base = defaultPluginsSettings();
			if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return base;
			return { paged: raw.paged === true, pageSize: normalizePluginsPageSize(raw.pageSize) };
		}
		/** 「插件」设置是否全部为默认（设置页「恢复默认」判断）。 */
		function samePluginsSettings(settings) {
			if (settings === null || typeof settings !== "object") return true;
			return settings.paged !== true && normalizePluginsPageSize(settings.pageSize) === PLUGINS_PAGE_SIZE_DEFAULT;
		}

		// —— 「MCP」模块设置（列表是否分页展示 + 每页最大展示数量）——
		// 本轮：新增 pageSize（2–20，默认 5），与插件模块同口径。
		const MCP_PAGE_SIZE_MIN = 2;
		const MCP_PAGE_SIZE_MAX = 20;
		const MCP_PAGE_SIZE_DEFAULT = 5;
		/** 收敛「MCP」每页数量：取整并夹到 2–20；非数字回默认。 */
		function normalizeMcpPageSize(value) {
			const number = typeof value === "number" ? value : Number(value);
			if (!Number.isFinite(number)) return MCP_PAGE_SIZE_DEFAULT;
			return Math.min(MCP_PAGE_SIZE_MAX, Math.max(MCP_PAGE_SIZE_MIN, Math.round(number)));
		}
		function defaultMcpSettings() {
			return { paged: false, pageSize: MCP_PAGE_SIZE_DEFAULT };
		}
		function normalizeMcpSettings(raw) {
			const base = defaultMcpSettings();
			if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return base;
			return { paged: raw.paged === true, pageSize: normalizeMcpPageSize(raw.pageSize) };
		}
		/** 「MCP」设置是否全部为默认（设置页「恢复默认」判断）。 */
		function sameMcpSettings(settings) {
			if (settings === null || typeof settings !== "object") return true;
			return settings.paged !== true && normalizeMcpPageSize(settings.pageSize) === MCP_PAGE_SIZE_DEFAULT;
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
		function rememberSettingsBody(body) {
			if (body === null || body === undefined || body.ok !== true) return;
			lastSettingsBody = body;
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

		// —— 右侧栏可见性与 HUD 互斥（v0.15.3 起改为派生可见性）——
		// 侧栏开合只影响「HUD 是否可见」，不改写会话展开记忆：
		//   可见 = 会话展开记忆 && 右侧栏未展开
		// 因此关闭右侧栏自然恢复；只有用户主动点收起 HUD 才会写入收起记忆。
		// v0.18.2：面板在左侧时额外与「左侧会话列表抽屉」互斥——窄窗口下该抽屉是覆盖式遮罩，
		// 抽屉展开期间把面板临时隐藏（同样不改写展开记忆），关闭抽屉后自动恢复。
		// v0.24.0：官方「会话面板」（停靠或浮层）与 HUD 面板互斥——
		// 官方打开时 HUD 连同开合记忆一起收起；打开 HUD 前先点官方开关关闭官方，
		// 不读写官方记忆键、也不伪造其内部状态。
		let sidebarExpanded = false;
		let leftDrawerOpen = false;
		let officialPanelOpen = false;
		// v0.24.2：与官方会话面板一致——窄窗口默认隐藏，点开时浮在内容上（不让位），点外部关闭。
		let hudNarrow = false;
		let hudOverlayOpen = false;
		/** 会话区放不下「正文最小宽度 680 + 面板 300 + 间隙 + 呼吸间距」时的宽度阈值。 */
		const HUD_NARROW_MAX = 1040;
		// 窄窗判定里「由宽变窄」的确认窗口（见 refreshHudNarrow）：挡住侧栏开合动画的瞬时宽度。
		const HUD_NARROW_CONFIRM_MS = 260;
		let hudNarrowPending = false;
		let hudNarrowTimer = null;
		/**
		 * 窄窗口判定：用会话区（[data-phase]）宽度，取不到时退回窗口宽度；变化时广播重算可见性。
		 * v0.24.5：由宽变窄要经过一次确认再采信——右侧栏开合是 160ms 挤压/位移动画，
		 * 收起那一帧读到的仍是动画中间值（实测 888 < 1040），直接采信会让 HUD 卡在窄窗态，
		 * 侧栏关闭后即使会话区已经变宽也不再重算，表现为「HUD 不自动恢复」。
		 * 恢复方向（窄→宽）立即生效，避免多等一帧。
		 */
		function refreshHudNarrow() {
			if (typeof window === "undefined") return;
			let width = window.innerWidth;
			if (typeof document !== "undefined" && typeof document.querySelector === "function") {
				const frame = document.querySelector("[data-phase]");
				const rect = frame?.getBoundingClientRect?.();
				if (rect !== undefined && rect !== null && rect.width > 0) width = rect.width;
			}
			const next = width > 0 && width < HUD_NARROW_MAX;
			if (next === hudNarrow) {
				// 与当前状态一致：撤销待确认的窄窗（说明刚才那次只是动画中间的瞬时宽度）。
				cancelHudNarrowCheck();
				return;
			}
			if (next) {
				// 宽 → 窄：先挂一次确认，260ms 后复测，仍然窄才真正进入窄窗态。
				if (hudNarrowPending) {
					cancelHudNarrowCheck();
					applyHudNarrow(true);
				} else if (typeof window?.setTimeout === "function") {
					hudNarrowPending = true;
					hudNarrowTimer = window.setTimeout(() => {
						hudNarrowTimer = null;
						refreshHudNarrow();
					}, HUD_NARROW_CONFIRM_MS);
				} else {
					applyHudNarrow(true);
				}
				return;
			}
			// 窄 → 宽：立即恢复，保证侧栏收起后 HUD 尽快回来。
			cancelHudNarrowCheck();
			applyHudNarrow(false);
		}
		/** 撤销待确认的窄窗判定（状态回摆或组件销毁时调用）。 */
		function cancelHudNarrowCheck() {
			if (hudNarrowTimer !== null) {
				window.clearTimeout(hudNarrowTimer);
				hudNarrowTimer = null;
			}
			hudNarrowPending = false;
		}
		/**
		 * 真正切换窄窗态：必要时收起临时浮层，再广播重算可见性。
		 * v0.24.2：只有「再也放不下浮层」时才收起——侧栏仍展开时窗口变宽不该把用户点开的浮层关掉。
		 */
		function applyHudNarrow(next) {
			hudNarrow = next;
			if (!hudOverlayEligible()) hudOverlayOpen = false;
			publishHud();
		}
		// 官方面板形态："docked"（停靠）/ "overlay"（浮层）/ null（未打开）。
		let officialPanelPresentation = null;
		// 关闭官方后待打开 HUD：官方开关的点击是异步生效的，必须等观察器确认官方真的关闭
		// 再打开 HUD，否则会被后面的 official=true 广播重新关掉。
		let pendingHudOpen = false;
		let pendingHudOpenTimer = null;
		// 官方「会话面板」打开的确认窗口：布局动画期间渲染标记会瞬变，先等一小段时间再采信。
		const OFFICIAL_OPEN_CONFIRM_MS = 120;
		let officialOpenTimer = null;
		// HudPanel 挂载时注册的「释放布局预留」函数：官方会话面板确认渲染（或用户主动收起）后、
		// HUD 开始退场时才调用。此前预留一直保留——它正是官方停靠所需的空间（同为 348px），
		// 官方 :has() 规则随后接管，正文不会回填跳动。
		let hudLayoutRelease = null;
		// A 方案：关闭动画开始后若用户重新打开，需要把正文预留重新声明回来。
		let hudLayoutReapply = null;
		const sidebarListeners = new Set();
		function getSidebarExpanded() { return sidebarExpanded; }
		/** 左侧会话列表抽屉是否处于展开态（由宿主 frame 属性派生）。 */
		function getLeftDrawerOpen() { return leftDrawerOpen; }
		/** 官方「会话面板」是否处于打开态（停靠与浮层都算，由渲染标记派生）。 */
		function getOfficialPanelOpen() { return officialPanelOpen; }
		/** 官方面板当前形态：停靠 / 浮层 / 未打开。 */
		function getOfficialPanelPresentation() { return officialPanelPresentation; }
		/**
		 * 官方以浮层形态打开期间，HUD 面板被互斥关闭，但它的布局推挤必须继续托住：
		 * 一旦松开推挤，会话页尾会重新长出停靠位（probe 变宽 → room=true），
		 * 宿主随即把刚打开的浮层自动收起，表现为「闪一下就没了」。
		 * 因此保持 HUD 面板壳挂载（不可见、不接收指针）直到官方浮层关闭。
		 */
		function getOfficialOverlayHold() { return officialPanelOpen && officialPanelPresentation === "overlay"; }
		
		/**
		 * v0.24.0：官方「会话面板」没有公开开合 API
		 * ，互斥时只能点它自己的开关按钮；
		 * 停靠与浮层共用这一个按钮，不读写官方记忆键、不伪造内部状态。
		 */
		function officialToggleElement() {
			if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return null;
			for (const el of document.querySelectorAll("[data-session-panel-toggle]")) {
				const rect = typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : null;
				// 官方一次只挂一个可见 toggle；零尺寸的备用节点跳过。
				if (rect === null || (rect.width > 0 && rect.height > 0)) return el;
			}
			return null;
		}
		/** 关闭官方「会话面板」；按钮缺失（如浮层仅 Esc 可关）时退化为 Esc。 */
		function closeOfficialPanel() {
			if (!getOfficialPanelOpen()) return false;
			const toggle = officialToggleElement();
			if (toggle !== null && typeof toggle.click === "function") { toggle.click(); return true; }
			if (typeof document !== "undefined" && typeof KeyboardEvent === "function") {
				document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
			}
			return false;
		}
		function subscribeSidebar(listener) { sidebarListeners.add(listener); return () => sidebarListeners.delete(listener); }
		function publishSidebar() { for (const listener of [...sidebarListeners]) listener(); }
		/**
		 * v0.24.2：侧栏展开时 HUD 不再强制收起侧栏，而是以浮层展示（允许浮层资格由
		 * hudOverlayEligible 派生）。侧栏收起后浮层资格消失，这里只清浮层、
		 * **不写停靠开合记忆**——面板是否出现完全取决于「打开侧栏前」的停靠状态，与 v0.24.1 一致。
		 */
		function setSidebarExpanded(value) {
			const next = value === true;
			if (sidebarExpanded === next) return;
			const wasEligible = hudOverlayEligible();
			sidebarExpanded = next;
			if (wasEligible && !hudOverlayEligible() && hudOverlayOpen) {
				hudOverlayOpen = false;
				publishHud();
			}
			publishSidebar();
		}
		function setLeftDrawerOpen(value) {
			const next = value === true;
			if (leftDrawerOpen === next) return;
			leftDrawerOpen = next;
			publishSidebar();
		}
		/**
		 * 官方「会话面板」开合对账。
		 * v0.24.4：打开要经过一个确认窗口——官方渲染标记会在布局动画里瞬变
		 * （右侧栏开合时官方停靠探针会单帧翻面，官方面板随之闪现一帧），
		 * 直接采信会让 HUD 白让位一次；关闭立即生效，HUD 才能第一时间回来。
		 * @param initial 挂载时的首次对账：只派生隐藏，不改写 HUD 记忆——
		 *   否则宿主启动时默认停靠的官方面板会把用户此前的 HUD 开合记忆直接关掉。
		 */
		function setOfficialPanelOpen(value, presentation = null, initial = false) {
			const next = value === true;
			if (!next) { cancelOfficialOpenCheck(); applyOfficialPanelOpen(false, null, initial); return; }
			// 首次对账、以及已在打开态时的形态刷新都立即生效；运行中的「关→开」要等确认窗口。
			if (initial || officialPanelOpen) { cancelOfficialOpenCheck(); applyOfficialPanelOpen(true, presentation, initial); return; }
			// 确认窗口已经起跑：不要重置它。观察器盯的是整页 subtree，正文流式输出每秒能变更几十次，
			// 每次 clearTimeout 重排会让 120ms 永远等不到，让位就再也执行不了（HUD 与官方面板同时可见）。
			if (officialOpenTimer !== null) return;
			officialOpenTimer = window.setTimeout(() => {
				officialOpenTimer = null;
				applyOfficialPanelOpen(true, presentation, initial);
			}, OFFICIAL_OPEN_CONFIRM_MS);
		}
		/** 清掉待确认的「官方已打开」，组件销毁时也要调用。 */
		function cancelOfficialOpenCheck() {
			if (officialOpenTimer === null) return;
			window.clearTimeout(officialOpenTimer);
			officialOpenTimer = null;
		}
		/**
		 * 应用官方开合状态。
		 * 让位只发生在派生层（isHudVisible 读 officialPanelOpen）：这里绝不改写 HUD 的开合记忆，
		 * 否则官方面板出现（或一次误判）就把用户「展开」的记忆抹掉，官方关闭、布局恢复后 HUD 再也回不来。
		 */
		function applyOfficialPanelOpen(next, presentation, initial) {
			const nextPresentation = next ? (presentation === "overlay" ? "overlay" : "docked") : null;
			if (officialPanelOpen === next && officialPanelPresentation === nextPresentation) return;
			officialPanelOpen = next;
			officialPanelPresentation = nextPresentation;
			// 互斥：官方确认渲染后才让位（只清窄窗浮层态，派生可见性会自动收起 HUD）。
			if (!initial && next) yieldHudToOfficial();
			// 有「关闭官方后打开 HUD」的待办：官方确认关闭的那一刻补打开 HUD；
			// 官方反而保持/重新打开则作废待办，避免两者同时可见。
			if (pendingHudOpen) {
				if (!next) {
					pendingHudOpen = false;
					if (pendingHudOpenTimer !== null) { window.clearTimeout(pendingHudOpenTimer); pendingHudOpenTimer = null; }
					setHudOpen(true);
				} else if (next && !initial) {
					pendingHudOpen = false;
					if (pendingHudOpenTimer !== null) { window.clearTimeout(pendingHudOpenTimer); pendingHudOpenTimer = null; }
				}
			}
			publishSidebar();
		}

		/**
		 * v0.24.4：官方会话面板「确认已渲染」后让位，但只让在派生层。
		 * 可见性本来就由 isHudVisible() 里的 officialPanelOpen 决定，因此不必、也不能改写开合记忆：
		 * 一旦写 setHudOpen(false)，官方面板关闭后（或被误判一次之后）HUD 就再也回不来——
		 * 桌面端点右侧栏时正是踩到这条，导致「侧栏开了又关，HUD 不再自动展开」。
		 * 这里只清窄窗浮层态，避免官方面板之后关闭时 HUD 浮层自己弹回来。
		 */
		function yieldHudToOfficial() {
			setHudOverlayOpen(false);
			// v0.24.4：让位同时收起（写会话记忆）。只做派生隐藏时，HUD 会在官方面板掉帧时立刻回来，
			// 反复撤/加左侧推挤，把官方探针顶成 0 —— 实测表现为官方闪两下后关闭、正文让位残留。
			setHudOpen(false);
		}
		/** 宿主 frame：抽屉模式且未收起 = 抽屉正覆盖正文（[data-sidebar-collapsed] 缺省才表示展开）。 */
		function readLeftDrawerOpen() {
			if (typeof document === "undefined" || typeof document.querySelector !== "function") return false;
			return document.querySelector("[data-sidebar-drawer]:not([data-sidebar-collapsed])") !== null;
		}
		// —— v0.24.2：会话页标签页派生状态（面板只在「对话」标签页展示）——
		// 官方没有公开「当前激活视图」的接口：视图偏好存在会话 store 里，只对插槽渲染可见。
		// 这里从渲染标记派生：标签条 [data-conversation-tabs] 内 aria-selected=true 的下标为 0
		// 即表示停在「对话」——官方 view-pins 固定把 chat 视图排在可见标签首位（其余视图可能折进 More）。
		let chatTabActive = true;
		function getChatTabActive() { return chatTabActive; }
		/** 变更后走 publishHud：按钮、面板壳与浮动入口共用同一条订阅，不需要额外的监听集合。 */
		function setChatTabActive(next) {
			const value = next !== false;
			if (chatTabActive === value) return;
			chatTabActive = value;
			publishHud();
		}
		/**
		 * 读取「是否停在对话标签页」。
		 * 找不到标签条（只有一个视图、新建会话页、旧版宿主）一律按对话处理：
		 * 兼容性缺失时 HUD 只是回到旧的「处处可见」行为，不会整个不可用。
		 */
		function readChatTabActive() {
			if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return true;
			for (const strip of document.querySelectorAll("[data-conversation-tabs]")) {
				if (strip === null || strip === undefined) continue;
				// 其他会话页可能仍留在 DOM 里：只认真正可见的标签条。
				if (typeof strip.closest === "function" && strip.closest("[hidden]") !== null) continue;
				const rect = typeof strip.getBoundingClientRect === "function" ? strip.getBoundingClientRect() : null;
				if (rect !== null && rect !== undefined && (rect.width <= 0 || rect.height <= 0)) continue;
				const tabs = typeof strip.querySelectorAll === "function" ? strip.querySelectorAll('[role="tab"]') : [];
				for (let index = 0; index < tabs.length; index += 1) {
					if (tabs[index]?.getAttribute?.("aria-selected") === "true") return index === 0;
				}
				// 标签条在但没有选中标记：按对话处理，避免误把面板整体隐藏。
				return true;
			}
			return true;
		}
		/**
		 * v0.24.2：浮层资格——窄窗口，或右侧栏展开占用了停靠位。
		 * 两种情况下 HUD 都不再停靠让位，点按钮只切换「浮在会话区上的临时面板」。
		 */
		function hudOverlayEligible() {
			return hudNarrow || sidebarExpanded;
		}
		/**
		 * HUD 面板是否应展示：先受「只在对话标签页」限制，再叠加开合记忆与侧栏/官方互斥。
		 */
		function isHudVisible() {
			// v0.24.2：面板只在会话页的「对话」标签页展示，其他标签页一律隐藏。
			if (!chatTabActive) return false;
			if (officialPanelOpen) return false;
			if (getPanelSide() === "left" && leftDrawerOpen) return false;
			// 浮层资格：自动隐藏，只有用户手动点开的临时浮层才展示（不让位、不写开合记忆）。
			if (hudOverlayEligible()) return hudOverlayOpen;
			return getHudOpen();
		}
		/** 当前主视图会话的作用域 id（新建会话页返回 undefined），供按钮首帧读取正确记忆。 */
		function activeHudScopeSessionId(ctx) {
			let snapshot = null;
			let binding = null;
			try { snapshot = ctx.get("sessions")?.list?.getSnapshot?.() ?? null; } catch { snapshot = null; }
			try { binding = ctx.uiSession?.adapter?.current?.getSnapshot?.() ?? null; } catch { binding = null; }
			const current = activeSessionId(binding, snapshot);
			return isNewSessionPage(snapshot, current) ? undefined : current;
		}

		/** 保留的其他会话边栏也可能留在 DOM 中，只取当前可见且已展开的官方面板。 */
		function visibleOfficialSidebarPanel() {
			if (typeof document === "undefined") return null;
			for (const panel of document.querySelectorAll("[data-sidebar-right-panel][data-sidebar-right-open]")) {
				if (panel.closest("[hidden]") !== null) continue;
				const rect = panel.getBoundingClientRect();
				if (rect.width > 0 && rect.right > 0 && rect.left < window.innerWidth) return panel;
			}
			return null;
		}

		/**
		 * v0.24.0：官方「会话面板」当前是否可见。
		 * 只认 DOM：官方不提供开合开关与公开状态；aside 带 `data-session-panel`（停靠/浮层两种形态），
		 * 收起动画期间节点仍在，按「已打开」处理，避免 HUD 在同一帧闪入。
		 */
		function visibleOfficialSessionPanel() {
			if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return null;
			for (const panel of document.querySelectorAll("[data-session-panel]")) {
				if (panel.closest("[hidden]") !== null) continue;
				const rect = panel.getBoundingClientRect();
				if (rect.width <= 0 || rect.height <= 0) continue;
				if (rect.right <= 0 || rect.left >= window.innerWidth) continue;
				if (rect.bottom <= 0 || rect.top >= window.innerHeight) continue;
				return panel;
			}
			return null;
		}
		/** 读取官方会话面板开合与形态；仅值变化时广播。 */
		function readOfficialPanelOpen() {
			const panel = visibleOfficialSessionPanel();
			if (panel === null) return { open: false, presentation: null };
			const presentation = panel.getAttribute("data-session-panel");
			return { open: true, presentation: presentation === "overlay" ? "overlay" : "docked" };
		}


		/** 边栏收起时以官方展开按钮为锚点，避免固定右边距在不同布局中产生大空隙。 */
		function visibleOfficialSidebarExpandButton() {
			if (typeof document === "undefined") return null;
			for (const button of document.querySelectorAll("[data-sidebar-right-expand]")) {
				if (button.closest("[hidden]") !== null) continue;
				const rect = button.getBoundingClientRect();
				if (rect.width > 0 && rect.right > 0 && rect.left < window.innerWidth) return button;
			}
			return null;
		}

		/**
		 * 聊天会话页里 HUD 入口排在同排工具区首位（utilities order 1），因此位于「底部面板」切换按钮左侧；
		 * 新建会话页不渲染会话页眉，better-sidebar 会把该切换按钮以兜底形式 portal 到右侧栏按钮左侧。
		 * 计算悬浮入口位置时先预留它的宽度与间距，让两页的按钮顺序/间距一致，也不与它争同一个槽位
		 * （否则兜底按钮会被挤到入口左侧，或两个按钮在首帧/侧栏开合后短暂重叠）。
		 * 预留槽位必须在兜底按钮挂载「之前」就生效：它首次测量发生在渲染阶段，看到入口占着自然槽位就会左退，
		 * 之后入口再左移时两者会落到同一位置。因此这里先按 better-sidebar 服务是否激活预留同尺寸槽位，
		 * 节点出现后再用它的真实宽度校正（并只认与右侧栏按钮同一行、真正渲染了宽高的节点）。
		 * @param anchorRect 右侧栏展开按钮的矩形。
		 * @param ctx 插件上下文（用于判断 better-sidebar 是否激活）。
		 * @returns 需要额外预留的宽度（没有兜底按钮/未安装 better-sidebar 时为 0）。
		 */
		function floatingHudReserve(anchorRect, ctx) {
			if (typeof document !== "undefined" && typeof document.querySelector === "function") {
				const fallback = document.querySelector("[data-dsh-dock-fallback]");
				if (fallback !== null && fallback !== undefined && typeof fallback.getBoundingClientRect === "function") {
					const rect = fallback.getBoundingClientRect();
					if (rect.width > 0 && rect.height > 0) {
						// 同一行判定：纵向与右侧栏按钮重叠（没有 top/bottom 的测试桩视为同行，保持可测）。
						const sameRow = !(Number.isFinite(rect.bottom) && Number.isFinite(anchorRect.top) && rect.bottom <= anchorRect.top)
							&& !(Number.isFinite(rect.top) && Number.isFinite(anchorRect.bottom) && rect.top >= anchorRect.bottom);
						if (sameRow) return rect.width + HUD_FLOAT_GAP;
					}
				}
			}
			// 兜底按钮还没挂载：better-sidebar 已激活说明它随后会出现在同一排，先预留同尺寸槽位。
			if (ctx !== null && ctx !== undefined && typeof ctx.get === "function") {
				try {
					if (ctx.get("betterSidebar") !== undefined) return HUD_FLOAT_SLOT_SIZE + HUD_FLOAT_GAP;
				} catch { /* 服务未就绪时按未安装处理 */ }
			}
			return 0;
		}

		/**
		 * 是否正打开覆盖全屏的大图预览。
		 * dsh-codex-subscription 的图片查看器是 role=dialog + aria-modal 的固定浮层
		 * （position: fixed; inset: 0; z-index: 1000），而 HUD 入口位于层级远高于它的
		 * shell.overlay 中，会浮在大图与右上角关闭按钮之上，故预览期间隐藏悬浮入口。
		 * 只按「模态浮层语义 + 视口覆盖率」判定，不绑定第三方类名。
		 */
		function fullscreenPreviewOpen() {
			if (typeof document === "undefined" || typeof window === "undefined") return false;
			for (const node of document.querySelectorAll('[role="dialog"][aria-modal="true"]')) {
				const style = window.getComputedStyle(node);
				if (style.position !== "fixed" && style.position !== "absolute") continue;
				if (style.display === "none" || style.visibility === "hidden") continue;
				const rect = node.getBoundingClientRect();
				if (rect.width >= window.innerWidth * 0.95 && rect.height >= window.innerHeight * 0.95) return true;
			}
			return false;
		}

		/** 预览浮层在 body 子树中挂载/卸载；每次变更后重新判定入口可见性。 */
		function watchFullscreenPreview(onChange) {
			const update = () => onChange(fullscreenPreviewOpen());
			if (typeof document === "undefined" || document.body === null) return () => {};
			if (typeof MutationObserver === "undefined") { update(); return () => {}; }
			const observer = new MutationObserver(update);
			observer.observe(document.body, { subtree: true, childList: true });
			update();
			return () => { observer.disconnect(); };
		}

		/**
		 * 入口定位目标：可见展开按钮优先；其卸载后按官方面板左缘避让。
		 * kind 标明测量依据：expand=收起态按钮锚点，panel=展开中的面板，fallback=兜底右边距。
		 * 入口在侧栏展开时隐藏，因此「面板锚点」只会在收起动画的过渡期被测到，不能写入位置。
		 */
		function floatingHudTarget(ctx) {
			const expand = visibleOfficialSidebarExpandButton();
			if (expand !== null) {
				const rect = expand.getBoundingClientRect();
				// 与聊天页保持一致：入口排在右侧按钮簇（含 better-sidebar 兜底切换按钮）左侧。
				return {
					element: expand,
					kind: "expand",
					inset: Math.max(0, window.innerWidth - rect.left + HUD_FLOAT_GAP + floatingHudReserve(rect, ctx)),
				};
			}
			const panel = visibleOfficialSidebarPanel();
			return {
				element: panel,
				kind: panel !== null ? "panel" : "fallback",
				inset: panel !== null
					? Math.max(HUD_FLOAT_RIGHT, window.innerWidth - panel.getBoundingClientRect().left + 12)
					: HUD_FLOAT_RIGHT,
			};
		}

		/** 边栏开合可能跨越多次布局提交；立即更新后再校准，避免快速关闭时沿用旧面板左缘。 */
		function watchFloatingHudPosition(ctx, setInset) {
			let observed = null;
			let frame = null;
			let settleTimer = null;
			const observer = new ResizeObserver(() => scheduleSync());
			const sync = () => {
				const { element, inset, kind } = floatingHudTarget(ctx);
				if (element !== observed) {
					if (observed !== null) observer.unobserve(observed);
					if (element !== null) observer.observe(element);
					observed = element;
				}
				// 只在「确认处于收起态」时写入位置：
				//   - 侧栏展开期间入口不可见，此时测到的都是展开态布局，写进去会让关闭瞬间先闪到侧栏左缘；
				//   - 刚关闭时官方面板节点可能还没卸完（收起动画），同样不能把入口拉到旧面板位置。
				// 因此保留打开侧栏前的位置，等官方展开按钮重新挂载后的同步（含 350ms 复查）再校正。
				if (kind !== "panel" && !getSidebarExpanded()) setInset(inset);
			};
			const scheduleSync = () => {
				sync();
				if (frame !== null) window.cancelAnimationFrame(frame);
				if (settleTimer !== null) window.clearTimeout(settleTimer);
				// RAF 处理同一次 React 提交；延时复查处理边栏收起动画与按钮稍后挂载。
				frame = window.requestAnimationFrame(() => { frame = null; sync(); });
				settleTimer = window.setTimeout(() => { settleTimer = null; sync(); }, 350);
			};
			const stopSidebar = sidebarBridge(ctx).subscribeState(scheduleSync);
			const stopHud = subscribeHud(scheduleSync);
			window.addEventListener("resize", scheduleSync);
			scheduleSync();
			return () => {
				stopSidebar();
				stopHud();
				observer.disconnect();
				window.removeEventListener("resize", scheduleSync);
				if (frame !== null) window.cancelAnimationFrame(frame);
				if (settleTimer !== null) window.clearTimeout(settleTimer);
			};
		}

		/** 官方侧栏没有公开订阅接口；观察其渲染标记，服务负责主动收起。 */
		function sidebarBridge(ctx) {
			return {
				getSnapshot() {
					const official = ctx.get("sidebarRight");
					// 官方服务给的是「状态」，DOM 采样只是「像素」：右侧栏收起是 160ms 位移动画，
					// 动画期间节点仍在屏内，而动画结束只改 transform、不再产生 DOM 变更事件，
					// 只按 DOM 采样会把「已收起」永久记成「展开」，HUD 从此不再自动恢复。
					// 因此服务可用时以服务状态为准（收起瞬间即为 false），服务缺失时才退回 DOM 采样。
					const viaService = official?.isExpanded?.();
					const officialOpen = typeof viaService === "boolean" ? viaService : visibleOfficialSidebarPanel() !== null;
					return { state: { panelOpen: officialOpen || (ctx.get("betterSidebar")?.getSnapshot().state?.panelOpen ?? false) } };
				},
				subscribeState(listener) {
					const stop = ctx.get("betterSidebar")?.subscribeState(listener);
					const observer = typeof MutationObserver === "undefined" ? null : new MutationObserver(listener);
					if (typeof document !== "undefined" && document.body) {
						// v0.18.2：左侧会话列表抽屉（窄窗口遮罩）的展开/收起也要驱动派生可见性。
						observer?.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-sidebar-right-open", "hidden", "data-sidebar-drawer", "data-sidebar-collapsed"] });
					}
					return () => { stop?.(); observer?.disconnect(); };
				},
			};
		}
		function collapseSidebars(ctx) {
			const official = ctx.get("sidebarRight");
			let attempted = false;
			if (official?.isExpanded?.() && typeof official.toggleExpanded === "function") {
				try { official.toggleExpanded(); attempted = true; } catch { /* 会话已卸载时延迟恢复 HUD。 */ }
			}
			if (ctx.get("betterSidebar")?.getSnapshot().state?.panelOpen) attempted = clickSidebarCollapse() || attempted;
			return attempted;
		}

		/** 向 better-sidebar 的折叠按钮发 DOM 点击（第二按钮为右侧面板开关）。 */
		function clickSidebarCollapse() {
			if (typeof document === "undefined") return false;
			const cluster = document.querySelector("[data-dsh-toggle-cluster]");
			if (cluster === null) return false;
			const buttons = cluster.querySelectorAll("button");
			const target = buttons[1] ?? buttons[0];
			if (target === undefined) return false;
			target.click();
			return true;
		}
		/** 打开 HUD：先记录展开意图，再尝试收起右侧栏（HUD 优先）。
		 *  侧栏收起失败（版本兼容降级）时面板保持隐藏，
		 *  待用户手动关闭右侧栏后由派生可见性自动展示。 */
		/** 官方关闭后补打开 HUD；观察器迟迟不报（按钮缺失等）时用一个兜底定时器。 */
		function schedulePendingHudOpen() {
			pendingHudOpen = true;
			if (pendingHudOpenTimer !== null) window.clearTimeout(pendingHudOpenTimer);
			pendingHudOpenTimer = window.setTimeout(() => {
				pendingHudOpenTimer = null;
				if (!pendingHudOpen) return;
				pendingHudOpen = false;
				// 兜底：官方仍未关闭则不强开（保持互斥），只清掉待办。
				if (!getOfficialPanelOpen()) setHudOpen(true);
			}, 500);
		}
		/**
		 * 关闭官方后的兜底重试：官方浮层的「点外关闭」与开关翻偏好会在同一次按压里互相抵消，
		 * 表现为按了 HUD 开关却什么都没发生。这里重试关闭并重挂待办，保证开关不会变成死键。
		 */
		function retryOfficialClose(attempt = 0) {
			if (typeof window?.setTimeout !== "function") return;
			if (attempt >= 2) return;
			window.setTimeout(() => {
				if (!getOfficialPanelOpen()) return;
				// 第二次仍关不掉就补一次 Esc：官方浮层支持键盘退场。
				if (attempt >= 1 && typeof document !== "undefined" && typeof KeyboardEvent === "function") {
					document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
				} else if (closeOfficialPanel()) {
					schedulePendingHudOpen();
				}
				retryOfficialClose(attempt + 1);
			}, 450);
		}
		function openHud(ctx) {
			hudUserToggled = true;
			// v0.24.0：互斥——官方会话面板开着时先点它的开关关闭官方，
			// 等观察器确认官方真的关闭后再打开 HUD（官方面板卸载是异步的）。
			if (getOfficialPanelOpen()) {
				if (closeOfficialPanel()) {
					schedulePendingHudOpen();
					retryOfficialClose();
				} else { setHudOpen(true); collapseSidebars(ctx); }
				return;
			}
			setHudOpen(true);
			collapseSidebars(ctx);
		}
		/**
		 * 入口按钮的开合。
		 * v0.24.2：① 非「对话」标签页不响应（与按钮置灰同一口径）；
		 * ② 窄窗口或右侧栏展开时只切临时浮层：不收起侧栏、不让位、不写该会话的停靠开合记忆。
		 */
		function toggleHud(ctx) {
			hudUserToggled = true;
			if (!chatTabActive) return;
			if (hudOverlayEligible()) {
				// 官方「会话面板」优先：先点它自己的开关关闭官方，等用户再点时才开浮层。
				if (getOfficialPanelOpen()) { closeOfficialPanel(); return; }
				setHudOverlayOpen(!hudOverlayOpen);
				return;
			}
			if (isHudVisible()) setHudOpen(false);
			else openHud(ctx);
		}
		/** 侧栏可见性监视：DOM 标记 + better-sidebar 服务（服务可能晚到：slots/changed 时重挂）。 */
		function attachSidebarWatcher(ctx) {
			let unsubscribe = null;
			let settleTimer = null;
			const read = () => sidebarBridge(ctx).getSnapshot().state?.panelOpen ?? false;
			const readDrawer = () => readLeftDrawerOpen();
			const apply = () => {
				setSidebarExpanded(read());
				// v0.18.2：左侧抽屉同样影响派生可见性（仅在值变化时广播）。
				setLeftDrawerOpen(readDrawer());
			};
			/**
			 * v0.24.3：侧栏开合是 160ms 位移动画，动画结束只改 transform、不再产生 DOM 事件，
			 * 回调若落在动画中途就会读到旧的几何。每次通知后再补一次延迟对账，
			 * 保证「收起完成」这一刻的派生可见性一定会重算，HUD 才能自动恢复。
			 */
			const schedule = () => {
				apply();
				// v0.24.5：侧栏开合会改变会话区宽度，窄窗判定必须跟着重算。
				// 只靠 [data-phase] 的 ResizeObserver 时，动画中间值会把 hudNarrow 卡在「窄」，
				// 侧栏收起后即使会话区已经变宽也不再重算——这里每次通知都补一次判定。
				refreshHudNarrow();
				if (typeof window?.setTimeout !== "function") return;
				if (settleTimer !== null) window.clearTimeout(settleTimer);
				// 350ms 复查：侧栏收起动画与布局提交都在此之前结束，这里的结果才是最终宽度。
				settleTimer = window.setTimeout(() => { settleTimer = null; apply(); refreshHudNarrow(); }, 350);
			};
			const sync = () => {
				if (unsubscribe !== null) { unsubscribe(); unsubscribe = null; }
				// 初始/重挂时立即对账一次，随后由 DOM 变更与 better-sidebar 状态驱动。
				apply();
				unsubscribe = sidebarBridge(ctx).subscribeState(schedule);
			};
			sync();
			sync.dispose = () => {
				unsubscribe?.();
				unsubscribe = null;
				if (settleTimer !== null) { window.clearTimeout(settleTimer); settleTimer = null; }
			};
			return sync;
		}

		/**
		 * v0.24.0：官方「会话面板」开合监视。
		 * 官方没有公开的开合状态接口，只能观察渲染标记：aside[data-session-panel] 的挂载/卸载、
		 * 停靠↔浮层形态切换、hidden 与开合动画标记。只在值变化时广播，不触碰官方按钮。
		 */
		function attachOfficialPanelWatcher() {
			const initial = readOfficialPanelOpen();
			setOfficialPanelOpen(initial.open, initial.presentation, true);
			if (typeof MutationObserver === "undefined" || typeof document === "undefined" || document.body === null) {
				return () => {};
			}
			/*
			 * v0.24.4（仍在 0.24.1 内修订）：官方开关没有「打开」语义——dsh-client-ui-session-panel 的
			 * visibility.ts 里 toggle() 三选一：dockable === undefined 直接 return；true 翻转停靠偏好；
			 * false 开浮层，而浮层一旦探针报告「有停靠空间」就会被宿主立刻收起（setOverlay 订阅 room）。
			 * 官方探针（SessionPanel.module.css 的 .dockProbe）宽度 = max(gutter - 348 + 1px, reserveRoom)：
			 *   · gutter 来自 --dsh-chat-aside-gutter，正文让出 end reserve 时才会变宽；
			 *   · reserveRoom 只由「滚动视口宽 - 正文列宽」推导，与 --dsh-chat-end-reserve 无关。
			 * 左侧 HUD 用 margin-left 推挤正文，按下开关那一刻正文最窄、gutter 不够，dockable 读出来是
			 * false，官方于是只肯开浮层；HUD 让位后正文变宽、gutter 够了，宿主按「浮层已可停靠」把它收起——
			 * 用户看到的就是「HUD 关了，官方没打开」。右侧 HUD 用 end reserve 让位，gutter 一开始就够，
			 * 不会踩到这条。
			 * 因此按下官方开关时不再把这次点击直接交给官方，而是：
			 *   ① 先声明 348px 停靠预留，让正文把 gutter 让出来；
			 *   ② 轮询探针，等它真的报出停靠空间（最多 OFFICIAL_ROOM_WAIT_MS）；
			 *   ③ 再派发一次真实 click，官方此刻读到 dockable = true，按停靠形态打开；
			 *   ④ 若仍没渲染出来（窗口太窄、空间始终不够），补点一次保底，最差也只是官方的浮层。
			 */
			// HUD 退场动画 160ms + 官方布局复用一帧：等布局真正稳定后再派发点击。
			const OFFICIAL_SETTLE_MS = 260;
			// 补点后的复查延时，以及一次按压最多派发几次。
			const OFFICIAL_RETRY_DELAY_MS = 320;
			const OFFICIAL_MAX_ATTEMPTS = 2;
			// 连点合并窗口：这段时间内的重复点击直接吞掉，避免两次 toggle 互相抵消。
			const OFFICIAL_PRESS_WINDOW_MS = 700;
			// 正在派发脚本点击：这个 click 是我们自己发的，必须放行。
			let scripted = false;
			let settleTimer = null;
			let verifyTimer = null;
			let pressAt = 0;
			let pressAttempts = 0;
			// 本次按压期间官方是否成功渲染过面板：出现过就绝不再补点，
			// 否则第二次点击会把刚打开的面板重新翻成关闭（实测：面板闪两下后彻底关闭）。
			let pressOpenedPanel = false;
			const officialPanelRendered = () => document.querySelector("[data-session-panel]") !== null;
			/** 用官方自己的开关派发一次点击；脚本点击要绕过我们自己的拦截。 */
			const clickOfficialToggle = () => {
				const toggle = officialToggleElement();
				if (toggle === null || typeof toggle.click !== "function") return false;
				scripted = true;
				try { toggle.click(); return true; } finally { scripted = false; }
			};
			/** 派发本次按压，并复查官方是否真的开门；没开就再补一次（最多两次）。 */
			const dispatchOfficialPress = () => {
				// HUD 让位后官方面板可能已经自己停靠出来（停靠偏好本来就是开着的）：
				// 这时再把点击派发过去，就是把它重新关掉——实测表现为「闪两下后彻底关闭」。
				if (officialPanelRendered()) { pressOpenedPanel = true; return; }
				pressAttempts += 1;
				clickOfficialToggle();
				if (typeof window?.setTimeout !== "function") return;
				if (verifyTimer !== null) window.clearTimeout(verifyTimer);
				verifyTimer = window.setTimeout(() => {
					verifyTimer = null;
					// 面板出现过（哪怕随后掉了一帧）就交给观察器处理，绝不补点关闭它。
					if (pressOpenedPanel || officialPanelRendered()) return;
					if (pressAttempts >= OFFICIAL_MAX_ATTEMPTS) return;
					dispatchOfficialPress();
				}, OFFICIAL_RETRY_DELAY_MS);
			};
			/**
			 * 一次完整的「先让位，再交给官方」流程。
			 * 顺序很关键：先把 HUD 收起来（写记忆 + 释放左侧推挤），等布局稳定一帧，再把这次点击派发过去。
			 * 反过来（先点、后让位）会让官方在「被 HUD 压窄」的布局里读到 dockable=false 或翻错停靠偏好，
			 * 随后布局一变它又被收起——也就是「官方闪两下后关闭」。
			 */
			const deferOfficialPress = () => {
				pressAt = Date.now();
				pressAttempts = 0;
				pressOpenedPanel = false;
				yieldHudToOfficial();
				if (typeof window?.setTimeout !== "function") { dispatchOfficialPress(); return; }
				if (settleTimer !== null) window.clearTimeout(settleTimer);
				settleTimer = window.setTimeout(() => { settleTimer = null; dispatchOfficialPress(); }, OFFICIAL_SETTLE_MS);
			};
			// 观察器盯着整页 subtree：正文流式输出每秒会触发几十次回调。
			// 合并到每帧一次，避免同步读取几何拖慢渲染，也避免把确认窗口反复重置。
			let syncTimer = null;
			const syncNow = () => {
				const state = readOfficialPanelOpen();
				if (state.open) pressOpenedPanel = true;
				setOfficialPanelOpen(state.open, state.presentation);
				// v0.24.2：同一次批量刷新顺带重算「是否停在对话标签页」——
				// 切标签只会改 aria-selected，复用这个 16ms 节流比再挂一个 body 级观察器便宜。
				setChatTabActive(readChatTabActive());
			};
			const sync = () => {
				if (syncTimer !== null) return;
				if (typeof window?.setTimeout !== "function") { syncNow(); return; }
				syncTimer = window.setTimeout(() => { syncTimer = null; syncNow(); }, 16);
			};
			const observer = new MutationObserver(sync);
			observer.observe(document.body, {
				subtree: true,
				childList: true,
				attributes: true,
				// v0.24.2：追加 aria-selected —— 官方标签页切换只改这个属性。
				attributeFilter: ["data-session-panel", "data-session-panel-motion", "hidden", "aria-selected"],
			});
			// 挂载即对账一次：刷新页面后首帧就要拿到正确的标签页状态，避免面板先闪一下再隐藏。
			setChatTabActive(readChatTabActive());
			/**
			 * 捕获阶段拦下「HUD 可见时按下官方开关」的那次点击：
			 * 官方要到下一帧才会看到新的 dockable，直接放行只会开出必被收起的浮层。
			 */
			const onClickCapture = (event) => {
				if (scripted) return;
				const target = event.target;
				if (typeof Element === "undefined" || !(target instanceof Element)) return;
				if (target.closest("[data-session-panel-toggle]") === null) return;
				// HUD 不可见时无需介入：官方本来就不必与它互斥。
				if (!isHudVisible()) return;
				// 拦下这次点击（不让官方先开出浮层），下面按「等停靠空间就绪」再派发。
				if (typeof event.preventDefault === "function") event.preventDefault();
				if (typeof event.stopPropagation === "function") event.stopPropagation();
				// 连点合并：判定窗口内的重复点击直接吞掉，避免两次 toggle 抵消。
				if (pressAt !== 0 && Date.now() - pressAt < OFFICIAL_PRESS_WINDOW_MS) return;
				deferOfficialPress();
			};
			document.addEventListener("click", onClickCapture, true);
			return () => {
				observer.disconnect();
				document.removeEventListener("click", onClickCapture, true);
				cancelOfficialOpenCheck();
				if (syncTimer !== null) { window.clearTimeout(syncTimer); syncTimer = null; }
				if (settleTimer !== null) { window.clearTimeout(settleTimer); settleTimer = null; }
				if (verifyTimer !== null) { window.clearTimeout(verifyTimer); verifyTimer = null; }
			};
		}

		// —— 样式（完全对照 HUD_preview 设计稿：单卡片 + 分隔线分区；
		//     颜色全部经 --dsw-alias-* token / color-mix，支持浅深主题）——
		const css = ".hud-btn{border:1px solid var(--dsw-alias-border-l2);width:32px;height:32px;color:var(--dsw-alias-label-primary);cursor:pointer;background:0 0;border-radius:18px;justify-content:center;align-items:center;gap:4px;padding:0;font-size:13px;line-height:20px;display:inline-flex}.hud-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.hud-icon{color:var(--dsw-alias-label-primary)}.hud-panel{position:fixed;width:300px;max-height:calc(100vh - 24px);display:flex;flex-direction:column;box-sizing:border-box;overflow:hidden;background:var(--hud-surface-bg,var(--dsw-static-neutral-bluish-00));border:0.5px solid var(--dsw-alias-border-l2);border-radius:14px;box-shadow:var(--hud-panel-shadow);color:var(--dsw-alias-label-primary);font-size:13px;line-height:19px;user-select:none}.hud-panel[data-side=right]{right:8px}.hud-panel[data-side=left]{left:8px;right:auto}.hud-panel-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;scrollbar-width:none;border-top:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}.hud-panel-body::-webkit-scrollbar{width:0;height:0;display:none}.hud-panel-body::-webkit-scrollbar-thumb,.hud-panel-body::-webkit-scrollbar-track{background:transparent}.hud-section{flex:none;border:0;background:0 0}.hud-panel-body>.hud-section{border-top:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}.hud-panel-body>.hud-section:first-child{border-top:0}.hud-module-head{display:flex;align-items:center;gap:8px;padding:10px 14px;min-height:20px;cursor:default;position:relative}.hud-module-head[data-fold=true]{cursor:pointer}.hud-module-title{font-weight:600;font-size:13px;line-height:19px;color:var(--dsw-alias-label-primary);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1 1 auto}.hud-module-count{flex:none;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}.hud-module-pill{flex:none;background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);border-radius:999px;padding:1px 9px;font-size:11px;font-weight:400;line-height:18px;color:var(--dsw-alias-label-secondary);border:0}.hud-module-count[data-pending=true]{color:var(--dsw-alias-state-warn-primary)}.hud-module-pill[data-pending=true]{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 15%,transparent)}.hud-module-fold{flex:none;width:16px;height:16px;font-size:13px;line-height:1;color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border:0;padding:0;display:inline-flex;align-items:center;justify-content:center;transition:transform .15s var(--ds-ease-in-out,ease)}.hud-module-fold[data-fold=true]{transform:rotate(-90deg)}.hud-module-body{padding:2px 14px 12px;display:flex;flex-direction:column;gap:6px}.hud-row{display:flex;align-items:flex-start;gap:8px;padding:4px 0;min-width:0}.hud-row-label{min-width:0;flex:1 1 auto;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary)}.hud-chip{flex:none;border-radius:999px;padding:1px 9px;font-size:11px;line-height:18px;font-weight:500;border:0}.hud-chip[data-kind=busy]{color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,transparent)}.hud-chip[data-kind=done]{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 15%,transparent)}.hud-chip[data-kind=warn]{color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-chip[data-kind=pending]{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent)}.hud-chip[data-kind=idle]{color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-chip[data-kind=failed]{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent)}.hud-session-meta{display:flex;flex-direction:column;gap:6px;padding:2px 14px 12px}.hud-session-name-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;row-gap:4px}.hud-session-name{box-sizing:border-box;display:block;font:inherit;font-weight:500;font-size:13px;line-height:20px;min-width:0;max-width:100%;flex:0 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);text-align:left;border:0;appearance:none;-webkit-appearance:none;background:0 0;border-radius:6px;padding:2px 6px;margin:-2px 0 -2px -6px;cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease)}.hud-session-name:hover:not(:disabled){background:0 0}.hud-session-name:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.hud-session-name:disabled{cursor:default}.hud-session-name-row .hud-chip{margin-left:auto}.hud-session-edit{box-sizing:border-box;flex:1 1 auto;min-width:0;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);padding:3px 9px;font-size:13px;line-height:19px;font-family:inherit}.hud-session-edit:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-session-edit::placeholder{color:var(--dsw-alias-label-tertiary)}.hud-model-row{display:inline-flex;align-items:center;gap:7px;color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;min-width:0}.hud-model-row .hud-model-note{color:var(--dsw-alias-label-secondary)}.hud-model-dot{width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-brand-primary);flex:none;display:inline-block}.hud-model-chips{display:flex;align-items:center;flex-wrap:wrap;gap:4px 6px}.hud-model-chip{border-radius:999px;padding:2px 10px;font-size:11px;line-height:18px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary);border:0;flex:none;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-model-chip[data-level=default],.hud-model-chip[data-level=mid]{color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,transparent)}.hud-model-chip[data-level=high]{color:var(--hud-lane-5);background:color-mix(in srgb,var(--hud-lane-5) 14%,transparent)}.hud-model-chip[data-team=true]{color:var(--hud-lane-5);background:color-mix(in srgb,var(--hud-lane-5) 14%,transparent)}.hud-context-count{font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}.hud-context-row{display:flex;align-items:center;gap:10px;padding:2px 14px 2px}.hud-bar{position:relative;flex:1 1 auto;height:18px;display:flex;align-items:center;cursor:help}.hud-bar-track{width:100%;height:8px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);overflow:hidden}.hud-bar-fill{height:100%;border-radius:999px;transition:width .3s var(--ds-ease-in-out,ease)}.hud-context-segments{display:flex;height:100%;border-radius:999px;overflow:hidden}.hud-context-segment{height:100%;flex:none}.hud-context-stats{display:flex;flex-direction:column;gap:3px;padding:0 14px 10px}.hud-context-stat{display:flex;align-items:center;gap:6px;min-width:0;padding:2px 6px;margin-left:-6px;border-radius:6px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;cursor:help;transition:background .12s var(--ds-ease-in-out,ease)}.hud-context-stat:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}.hud-context-stat .hud-icon{color:var(--dsw-alias-label-tertiary)}.hud-context-stat-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}.hud-context-tip{position:fixed;z-index:2147483006;width:min(260px,calc(100vw - 24px));box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--hud-surface-bg);box-shadow:0 8px 26px rgba(0,0,0,.2);padding:9px 10px;pointer-events:auto;-webkit-user-select:text;user-select:text;cursor:text;color:var(--dsw-alias-label-primary);animation:hud-tip-in .12s var(--ds-ease-in-out,ease)}.hud-context-tip-head{display:flex;align-items:center;gap:6px;font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-secondary)}.hud-context-tip-head .hud-icon{color:var(--dsw-alias-label-secondary)}.hud-context-tip-head-value{margin-left:auto;font-weight:500;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;white-space:nowrap}.hud-context-tip-rule{height:1px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);margin:7px 0 5px}.hud-context-tip-rows{display:flex;flex-direction:column;gap:3px}.hud-context-tip-row{display:flex;align-items:baseline;justify-content:space-between;gap:12px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}.hud-context-tip-label{display:inline-flex;align-items:center;gap:6px;min-width:0}.hud-context-tip-value{color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;white-space:nowrap}.hud-context-tip-numbers{flex:none;display:inline-flex;align-items:baseline;gap:8px}.hud-context-tip-percent{flex:none;min-width:34px;text-align:right;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}.hud-context-swatch{display:inline-block;flex:none;width:8px;height:8px;border-radius:2px}.hud-context-breakdown{display:flex;flex-direction:column;gap:3px;margin-top:2px;padding:8px 14px 4px}.hud-context-breakdown-row{display:flex;align-items:baseline;gap:8px;font-size:12px;line-height:19px}.hud-context-breakdown-label{display:inline-flex;align-items:center;gap:7px;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}.hud-context-breakdown-tokens{flex:none;min-width:50px;text-align:right;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;white-space:nowrap}.hud-context-breakdown-percent{flex:none;min-width:34px;text-align:right;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}.hud-btn-small{flex:none;border:1px solid var(--dsw-alias-border-l2);background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary);border-radius:8px;padding:4px 12px;font-size:12px;line-height:18px;cursor:pointer;display:inline-flex;align-items:center;gap:5px}.hud-btn-small:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-btn-small:disabled{opacity:.55;cursor:not-allowed}.hud-file-row{display:flex;align-items:center;gap:8px;font-size:13px;line-height:24px;min-width:0}.hud-file-status{flex:none;border-radius:6px;padding:0 6px;min-width:18px;height:20px;display:inline-flex;align-items:center;justify-content:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:700;font-size:11px;line-height:18px;border:1px solid transparent}.hud-file-status[data-kind=M]{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 15%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 32%,transparent)}.hud-file-status[data-kind=A]{color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 30%,transparent)}.hud-file-status[data-kind=D]{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 30%,transparent)}.hud-file-status[data-kind=U]{color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent)}.hud-file-status[data-kind=R]{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,transparent)}.hud-file-status[data-kind=C]{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,transparent)}.hud-file-diff{flex:none;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:18px}.hud-diff-add{color:var(--dsw-alias-state-success-primary)}.hud-diff-del{color:var(--dsw-alias-state-error-primary)}.hud-git-btn{align-self:flex-start}.hud-git-summary{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;padding-top:2px}.hud-balance-value{flex:none;font-weight:600;color:var(--dsw-alias-label-primary)}.hud-click{cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px;text-decoration-color:color-mix(in srgb,var(--dsw-alias-label-primary) 30%,transparent)}.hud-click:hover{color:var(--dsw-alias-state-business-primary)}.hud-usage-row{padding-left:24px;align-items:center}.hud-subagent-row{display:flex;align-items:center;gap:8px;padding:5px 0;min-width:0;cursor:pointer;border:0;background:0 0;color:var(--dsw-alias-label-primary);width:100%;text-align:left;font-size:13px;line-height:20px;border-radius:6px}.hud-subagent-row:hover .hud-subagent-name{color:var(--dsw-alias-brand-primary)}.hud-subagent-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-subagent-arrow{flex:none;color:var(--dsw-alias-label-secondary)}.hud-task-row{display:flex;align-items:center;gap:8px;padding:5px 0;min-width:0}.hud-task-icon{flex:none;width:16px;height:16px;display:inline-flex}.hud-task-name{flex:1 1 auto;min-width:0;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary)}.hud-task-row[data-done=true] .hud-task-name{color:var(--dsw-alias-label-secondary);text-decoration:line-through}.hud-mcp-row{display:flex;align-items:center;gap:8px;padding:5px 0;min-width:0}.hud-mcp-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary)}.hud-mcp-row[data-off=true] .hud-mcp-name{color:var(--dsw-alias-label-secondary)}.hud-plugin-row{display:flex;align-items:center;gap:8px;padding:5px 0;min-width:0}.hud-plugin-icon{flex:none;width:28px;height:28px;border-radius:8px;object-fit:contain;box-sizing:border-box}.hud-plugin-icon[data-empty=true]{display:inline-flex;align-items:center;justify-content:center}.hud-plugin-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:2px;border:0;background:0 0;padding:0;color:var(--dsw-alias-label-primary);cursor:pointer;text-align:left;font:inherit}.hud-plugin-name{max-width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-size:13px;line-height:19px}.hud-plugin-main:hover .hud-plugin-name{color:var(--dsw-alias-state-business-primary)}.hud-plugin-main:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px;border-radius:4px}.hud-plugin-version{flex:none;border-radius:999px;padding:0 7px;font-size:11px;line-height:17px;font-weight:400;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-plugin-version[data-update=true]{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 15%,transparent)}.hud-plugin-pager{display:flex;align-items:center;justify-content:center;gap:8px;padding:6px 0 0}.hud-plugin-page-btn{flex:none;width:22px;height:22px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;font-size:13px;line-height:1}.hud-plugin-page-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}.hud-plugin-page-btn:disabled{opacity:.4;cursor:not-allowed}.hud-plugin-page-info{flex:none;min-width:34px;text-align:center;font-size:11px;line-height:17px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}.hud-settings-btn{flex:none;border:0;background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer;padding:2px;display:inline-flex;border-radius:6px}.hud-settings-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-settings-grip{flex:none;width:18px;height:22px;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-tertiary);cursor:grab;display:inline-flex;align-items:center;justify-content:center;padding:0;margin-left:-2px}.hud-settings-grip:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-secondary)}.hud-settings-grip:active{cursor:grabbing}.hud-settings-btn[data-kind=reset]{border:1px solid transparent;background:0 0;color:var(--dsw-alias-label-secondary);margin-right:auto}.hud-settings-btn[data-kind=reset]:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-primary)}.hud-settings-btn[data-kind=reset]:disabled{opacity:.45;cursor:not-allowed}.hud-settings-btn{flex:none;border-radius:8px;padding:3px 12px;font-size:12px;line-height:18px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.hud-settings-btn[data-kind=cancel]{border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary)}.hud-settings-btn[data-kind=cancel]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}.hud-settings-btn[data-kind=confirm]{border:1px solid transparent;background:var(--dsw-alias-state-business-primary);color:#fff}.hud-settings-btn[data-kind=confirm]:hover:not(:disabled){filter:brightness(1.06)}.hud-settings-btn[data-kind=confirm]:disabled{background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);color:var(--dsw-alias-label-tertiary);border-color:transparent;cursor:not-allowed;filter:none;opacity:.8}.hud-usage-folded{flex:none;display:inline-flex;align-items:center;gap:3px;max-width:180px;min-width:0;font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary)}.hud-usage-folded-label{flex:none;font-weight:600;color:var(--dsw-alias-label-primary)}.hud-usage-folded-value{flex:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-weight:600}.hud-modal{position:fixed;inset:0;z-index:2147483001;background:var(--dsw-alias-bg-mask-1);-webkit-backdrop-filter:var(--dsw-mask-blur,blur(2px));backdrop-filter:var(--dsw-mask-blur,blur(2px));display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box}.hud-modal-card{width:min(680px,calc(100vw - 40px));max-height:min(70vh,calc(100vh - 48px));display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary);box-shadow:0 18px 50px rgba(0,0,0,.28);overflow:hidden;animation:hud-modal-in .16s var(--ds-ease-in-out,ease)}.hud-modal-head{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}.hud-modal-title{flex:1 1 auto;min-width:0;font-weight:600;font-size:13px;line-height:19px;color:var(--dsw-alias-label-primary)}.hud-modal-close{border:1px solid var(--dsw-alias-border-l2);background:0 0;color:var(--dsw-alias-label-primary);border-radius:999px;padding:3px 12px;font-size:12px;line-height:18px;cursor:pointer;flex:none}.hud-modal-close:hover{background:var(--dsw-alias-interactive-bg-hover)}.hud-modal-close:focus-visible,.hud-git-btn:focus-visible,.hud-btn:focus-visible,.hud-git-head:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}.hud-modal-body{min-height:0;padding:12px 14px 14px;display:flex;flex-direction:column}.hud-git-graph{flex:1 1 auto;min-height:120px;overflow:auto;overscroll-behavior:contain;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}.hud-git-rows{display:flex;flex-direction:column;gap:2px;min-width:0;padding-bottom:2px}.hud-git-item{display:flex;align-items:stretch;min-width:0;border-radius:8px;box-sizing:border-box;background:transparent;transition:background .12s var(--ds-ease-in-out,ease)}.hud-git-item[data-open=true]{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}.hud-git-lane{position:relative;flex:none;border-radius:8px 0 0 8px;min-height:40px}.hud-git-lane-svg{position:absolute;left:0;top:0;display:block;pointer-events:none}.hud-git-content{flex:1 1 auto;min-width:0;display:flex;flex-direction:column}.hud-git-head{display:flex;align-items:center;gap:8px;width:100%;min-width:0;height:40px;padding:0 14px 0 10px;box-sizing:border-box;border:0;background:0 0;border-radius:8px;cursor:pointer;text-align:left;color:var(--dsw-alias-label-primary);font:inherit}.hud-git-head:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent)}.hud-git-head[data-open=true]{border-radius:8px 8px 0 0}.hud-git-subject{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:19px;font-weight:500;color:var(--dsw-alias-label-primary)}.hud-git-subject[data-open=true]{font-weight:600}.hud-git-refs{flex:none;display:inline-flex;align-items:center;gap:4px;max-width:40%;overflow:hidden}.hud-git-ref{flex:none;display:inline-flex;align-items:center;gap:3px;border-radius:999px;padding:1px 7px;font-size:10px;line-height:16px;border:1px solid transparent;white-space:nowrap}.hud-git-ref[data-kind=branch]{color:#fff;background:var(--dsw-alias-state-business-primary);border-color:transparent;font-weight:500}.hud-git-ref[data-kind=head]{color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 26%,transparent)}.hud-git-ref[data-kind=tag]{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 30%,transparent)}.hud-git-date{flex:none;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}.hud-git-drawer{min-height:0;overflow:auto;box-sizing:border-box;padding:0 14px 10px 18px;display:flex;flex-direction:column;justify-content:flex-start;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}.hud-git-file{display:flex;align-items:center;gap:8px;height:26px;min-width:0;font-family:var(--ds-font-family-code,ui-monospace,'SF Mono','JetBrains Mono','Fira Code',Consolas,'Liberation Mono',Menlo,Courier,'PingFang SC','Microsoft YaHei')}.hud-git-file-badge{flex:none;width:32px;font-size:11px;line-height:16px;font-weight:700;color:var(--dsw-alias-label-secondary)}.hud-git-file-badge[data-kind=js]{color:#f3b020}.hud-git-file-badge[data-kind=ts]{color:var(--dsw-alias-state-business-primary)}.hud-git-file-badge[data-kind=svg]{color:#22c55e}.hud-git-file-name{flex:none;max-width:56%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-primary)}.hud-git-file-dir{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;line-height:18px;color:var(--dsw-alias-label-secondary);padding-right:8px}.hud-git-file-status{flex:none;width:18px;text-align:right;font-size:12px;line-height:19px;font-weight:700}.hud-git-file-status[data-kind=M]{color:var(--dsw-alias-state-warn-primary)}.hud-git-file-status[data-kind=A]{color:var(--dsw-alias-state-success-primary)}.hud-git-file-status[data-kind=D]{color:var(--dsw-alias-state-error-primary)}.hud-git-file-status[data-kind=R],.hud-git-file-status[data-kind=C]{color:var(--dsw-alias-state-business-primary)}.hud-git-file-status[data-kind='?'],.hud-git-file-status[data-kind=U]{color:var(--dsw-alias-state-error-primary)}.hud-git-file-empty{display:flex;align-items:center;height:26px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}.hud-git-menu{position:fixed;z-index:2147483005;width:190px;max-height:calc(100vh - 16px);overflow-y:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--hud-surface-bg);box-shadow:0 10px 34px rgba(0,0,0,.22);padding:6px;display:flex;flex-direction:column;gap:2px}.hud-git-menu-item{display:flex;align-items:center;gap:8px;width:100%;padding:5px 8px;border:0;border-radius:7px;background:0 0;color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:19px;cursor:pointer;text-align:left}.hud-git-menu:not(.hud-branch-menu) .hud-git-menu-item>span{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}.hud-git-menu-item:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}.hud-git-menu-item:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-git-menu-item .hud-icon{color:var(--dsw-alias-label-secondary)}.hud-git-tip{position:fixed;z-index:2147483006;max-width:460px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--hud-surface-bg);box-shadow:0 8px 26px rgba(0,0,0,.2);padding:7px 10px;pointer-events:auto;-webkit-user-select:text;user-select:text;cursor:text;animation:hud-tip-in .12s var(--ds-ease-in-out,ease);display:flex;flex-direction:column;gap:2px}.hud-git-tip-subject{font-size:12.5px;line-height:18px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}.hud-git-tip-meta{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);font-family:var(--ds-font-family-code,ui-monospace,'SF Mono','JetBrains Mono','Fira Code',Consolas,'Liberation Mono',Menlo,Courier,'PingFang SC','Microsoft YaHei');word-break:break-all}.hud-git-tip-refs{display:flex;flex-wrap:wrap;gap:4px;min-width:0;max-width:100%;padding:1px 0 2px}.hud-git-tip-ref{flex:0 1 auto;min-width:0;max-width:100%}.hud-git-tip-ref-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}@keyframes hud-tip-in{from{opacity:0}to{opacity:1}}@media(prefers-reduced-motion:reduce){.hud-git-tip,.hud-file-tip{animation:none}}.hud-graph-loading{display:flex;align-items:center;justify-content:center;gap:8px;min-height:120px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;padding:4px 2px}.hud-spinner{flex:none;width:14px;height:14px;border-radius:50%;border:2px solid color-mix(in srgb,var(--dsw-alias-label-primary) 14%,transparent);border-top-color:var(--dsw-alias-state-business-primary);animation:hud-spin .7s linear infinite}.hud-graph-error{color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px;padding:6px 2px}.hud-graph-empty{display:flex;align-items:center;justify-content:center;min-height:120px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;padding:4px 2px}@keyframes hud-modal-in{from{opacity:0;transform:translateY(6px) scale(.985)}to{opacity:1;transform:none}}@keyframes hud-spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.hud-modal-card{animation:none}.hud-spinner{animation-duration:1.4s}}.hud-toasts{position:fixed;bottom:12px;right:12px;z-index:2147483002;display:flex;flex-direction:column;gap:8px;max-width:min(420px,calc(100vw - 32px))}.hud-toast{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);border-radius:9px;padding:8px 12px;font-size:13px;line-height:19px;box-shadow:0 4px 16px rgba(0,0,0,.16)}.hud-toast[data-kind=error]{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 60%,var(--dsw-alias-border-l2));color:var(--dsw-alias-state-error-primary)}.hud-toast[data-kind=success]{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,var(--dsw-alias-border-l2));color:var(--dsw-alias-state-success-primary)}.hud-toast[data-kind=warn]{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 55%,var(--dsw-alias-border-l2));color:var(--dsw-alias-state-warn-primary)}body{--hud-surface-bg:var(--dsw-static-neutral-bluish-00);--hud-lane-0:#4176e6;--hud-lane-1:#22c55e;--hud-lane-2:#f59e0b;--hud-lane-3:#f25a5a;--hud-lane-4:#60a5fa;--hud-lane-5:#7c3aed;--hud-panel-shadow:0 12px 32px rgba(15,23,42,.10),0 2px 6px rgba(15,23,42,.05)}body[data-ds-dark-theme]{--hud-surface-bg:var(--dsw-static-neutral-bluish-900);--hud-lane-0:#679efe;--hud-lane-1:#4ed17e;--hud-lane-2:#f7ad31;--hud-lane-3:#f25a5a;--hud-lane-4:#93c5fd;--hud-lane-5:#a78bfa;--hud-panel-shadow:0 14px 36px rgba(0,0,0,.42),0 2px 8px rgba(0,0,0,.24)}.hud-plan-row{display:flex;align-items:center;gap:8px;padding:5px 0;min-width:0;cursor:pointer;border:0;background:0 0;color:var(--dsw-alias-label-primary);width:100%;text-align:left;font-size:13px;line-height:20px;border-radius:6px}.hud-plan-row:hover .hud-plan-name{color:var(--dsw-alias-brand-primary)}.hud-plan-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}/* v0.22.3：只有已废弃的计划保留删除线与次要色；已执行与待审批同样式。 */.hud-plan-row[data-state=discarded] .hud-plan-name{color:var(--dsw-alias-label-secondary);text-decoration:line-through}.hud-plan-meta{display:flex;align-items:center;gap:8px;padding:0 0 8px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}.hud-plan-body{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:2px 2px 8px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}.hud-plan-body h1{font-size:17px;line-height:24px;font-weight:700;margin:10px 0 6px}.hud-plan-body h1:first-child{margin-top:0}.hud-plan-body h2{font-size:15px;line-height:22px;font-weight:700;margin:10px 0 6px}.hud-plan-body h3{font-size:14px;line-height:20px;font-weight:700;margin:8px 0 5px}.hud-plan-body h4,.hud-plan-body h5,.hud-plan-body h6{font-size:13px;line-height:19px;font-weight:700;margin:8px 0 5px}.hud-plan-body p{margin:5px 0}.hud-plan-body ul,.hud-plan-body ol{margin:5px 0;padding-left:22px}.hud-plan-body li{margin:2px 0}.hud-plan-body code{font-family:var(--ds-font-family-code,ui-monospace,'SF Mono','JetBrains Mono','Fira Code',Consolas,'Liberation Mono',Menlo,Courier,'PingFang SC','Microsoft YaHei');font-size:12px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);border-radius:4px;padding:1px 5px}.hud-plan-body pre{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);border-radius:8px;padding:8px 10px;overflow:auto;margin:6px 0}.hud-plan-body pre code{background:0 0;padding:0;font-size:12px;line-height:18px;white-space:pre}.hud-plan-body a{color:var(--dsw-alias-state-business-primary);text-decoration:underline;text-underline-offset:3px}.hud-plan-body blockquote{margin:6px 0;padding:2px 12px;border-left:3px solid color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);color:var(--dsw-alias-label-secondary)}.hud-plan-body hr{border:0;border-top:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);margin:8px 0}.hud-task-progress{color:var(--dsw-alias-state-business-primary);fill:none;display:block;animation:1s linear infinite hud-task-spin}@keyframes hud-task-spin{to{transform:rotate(360deg)}}.hud-plan-body .hud-plan-table-wrap{max-width:100%;overflow-x:auto;margin:6px 0}.hud-plan-body table{border-collapse:collapse;font-size:12.5px;line-height:19px;min-width:100%}.hud-plan-body th,.hud-plan-body td{border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 14%,transparent);padding:4px 8px;text-align:left;vertical-align:top}.hud-plan-body th{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);font-weight:600}.hud-plan-body table code{font-size:11.5px}.hud-git-actions{display:flex;align-items:stretch;gap:6px;flex-wrap:nowrap;width:100%;box-sizing:border-box;padding-bottom:2px}.hud-git-actions .hud-btn-small{flex:1 1 0;min-width:0;justify-content:center;white-space:nowrap;gap:4px;padding:4px 8px;overflow:hidden}.hud-git-actions .hud-git-btn{align-self:stretch}.hud-icon[data-size] svg{width:13px!important;height:13px!important}.hud-icon[data-size='14'] svg{width:14px!important;height:14px!important}.hud-git-group{flex:none;display:flex;align-items:baseline;gap:7px;padding:8px 0 2px;font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-secondary)}.hud-git-group-count{flex:none;font-weight:400;font-size:11px;color:var(--dsw-alias-label-tertiary)}.hud-git-group-btn{flex:none;width:18px;height:18px;margin-left:auto;padding:0;border:0;border-radius:99px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:14px;line-height:18px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.hud-git-group-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}.hud-git-group-btn:disabled{opacity:.4;cursor:not-allowed}.hud-git-file-btn{display:flex;align-items:center;gap:8px;width:100%;min-width:0;padding:2px 4px;box-sizing:border-box;border:0;border-radius:6px;background:0 0;cursor:pointer;text-align:left;font-size:13px;line-height:24px;color:var(--dsw-alias-label-primary)}.hud-git-file-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}.hud-git-file-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-info-tip{position:fixed;z-index:2147483006;max-width:min(340px,calc(100vw - 24px));box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1,var(--hud-surface-bg));box-shadow:var(--dsw-elevation-panel,0 8px 26px rgba(0,0,0,.2));padding:10px 12px;pointer-events:auto;-webkit-user-select:text;user-select:text;cursor:text;color:var(--dsw-alias-label-primary);animation:hud-tip-in .12s var(--ds-ease-in-out,ease)}.hud-info-tip .hud-hovercard{gap:6px}.hud-hovercard .hud-chip{margin-left:0}.hud-status-slot{display:flex;flex:none;margin-left:auto;min-width:0}.hud-status-slot .hud-chip{margin-left:0}.hud-status-slot[data-wrap=true]{flex:0 0 100%;margin-left:0}.hud-status-slot[data-align-left=true]{margin-left:0}.hud-file-tip{position:fixed;z-index:2147483006;max-width:min(520px,calc(100vw - 24px));box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--hud-surface-bg);box-shadow:0 8px 26px rgba(0,0,0,.2);padding:5px 9px;pointer-events:auto;-webkit-user-select:text;user-select:text;cursor:text;font-family:var(--ds-font-family-code,ui-monospace,'SF Mono','JetBrains Mono','Fira Code',Consolas,'Liberation Mono',Menlo,Courier,'PingFang SC','Microsoft YaHei');font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;word-break:break-all;animation:hud-tip-in .12s var(--ds-ease-in-out,ease)}.hud-confirm-body{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:8px}.hud-confirm-note{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow-wrap:anywhere}.hud-confirm-note-danger{color:var(--dsw-alias-state-error-primary)}.hud-confirm-list{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);border-radius:8px;padding:6px 10px;display:flex;flex-direction:column;gap:2px;font-family:var(--ds-font-family-code,ui-monospace,'SF Mono','JetBrains Mono','Fira Code',Consolas,'Liberation Mono',Menlo,Courier,'PingFang SC','Microsoft YaHei');font-size:11.5px;line-height:18px;color:var(--dsw-alias-label-secondary);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}.hud-confirm-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;border-top:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);padding-top:10px}.hud-btn-danger{flex:none;border:1px solid transparent;background:var(--dsw-alias-state-error-primary);color:#fff;border-radius:8px;padding:3px 12px;font-size:12px;line-height:18px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.hud-btn-danger:hover{filter:brightness(1.06)}.hud-btn-danger:disabled{opacity:.55;cursor:not-allowed}.hud-commit-note{color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:17px}.hud-commit-input{box-sizing:border-box;width:100%;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);padding:7px 10px;font-size:13px;line-height:19px}.hud-commit-input:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-commit-input::placeholder{color:var(--dsw-alias-label-tertiary)}.hud-commit-actions{display:flex;align-items:center;gap:8px;justify-content:flex-end;border-top:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);padding-top:10px}.hud-btn-ai{flex:none;white-space:nowrap;display:inline-flex;align-items:center;gap:5px;border:1px solid var(--dsw-alias-border-l2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--dsw-alias-label-primary);border-radius:8px;padding:4px 12px;font-size:12px;line-height:18px;cursor:pointer}.hud-btn-ai:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent)}.hud-btn-ai:disabled{opacity:.55;cursor:not-allowed}.hud-git-more{display:flex;align-items:center;justify-content:center;gap:8px;padding:10px 2px 4px}.hud-git-more-btn{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--dsw-alias-border-l2);background:0 0;color:var(--dsw-alias-label-primary);border-radius:8px;padding:5px 16px;font-size:12px;line-height:18px;cursor:pointer}.hud-git-more-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.hud-git-more-btn:disabled{opacity:.55;cursor:not-allowed}.hud-git-more-loading{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}.hud-git-more-error{color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px;text-align:center;flex-wrap:wrap}.hud-git-more-end{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;padding:8px 2px 4px}.hud-output-row{display:flex;align-items:baseline;gap:6px;width:100%;min-width:0;box-sizing:border-box;padding:3px 4px;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-primary);cursor:pointer;text-align:left;font:inherit;font-size:13px;line-height:20px}.hud-output-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}.hud-output-row:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-output-name{flex:none;max-width:60%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}.hud-output-dir{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;line-height:18px;color:var(--dsw-alias-label-secondary)}.hud-list-more{width:100%;box-sizing:border-box;padding:3px 4px;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer;font:inherit;font-size:12px;line-height:18px;text-align:left}.hud-list-more:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}.hud-list-more:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-note-area{box-sizing:border-box;width:100%;min-height:56px;resize:none;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);padding:8px 10px;font-size:13px;line-height:19px;font-family:inherit}.hud-note-area:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-note-area::placeholder{color:var(--dsw-alias-label-tertiary)}.hud-note-wrap{position:relative}.hud-note-resize{position:absolute;left:0;right:0;bottom:0;height:8px;cursor:ns-resize;touch-action:none;z-index:1;display:flex;align-items:flex-end;justify-content:center}.hud-note-resize::after{content:'';position:absolute;left:8px;right:8px;bottom:2px;height:2px;border-radius:1px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);transition:background .12s var(--ds-ease-in-out,ease)}.hud-note-resize:hover::after,.hud-note-resize:active::after{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 55%,transparent)}.hud-note-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.hud-note-buttons{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:nowrap;min-width:0;flex:1 1 100%}.hud-note-buttons[data-stacked]{flex-wrap:wrap}.hud-note-buttons[data-stacked] .hud-btn-small{box-sizing:border-box;white-space:nowrap}.hud-note-buttons[data-stacked] .hud-note-clear{order:-1;flex:1 0 100%;justify-content:center}.hud-note-buttons[data-stacked] .hud-note-import,.hud-note-buttons[data-stacked] .hud-note-send{flex:1 1 0;min-width:0;justify-content:center;padding-left:8px;padding-right:8px}.hud-todo-input-row{display:flex;align-items:center;gap:6px}.hud-todo-input{box-sizing:border-box;flex:1 1 auto;min-width:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);padding:6px 9px;font-size:13px;line-height:18px;font-family:inherit}.hud-todo-input:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-todo-input::placeholder{color:var(--dsw-alias-label-tertiary)}.hud-ic-btn{flex:none;width:24px;height:24px;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}.hud-ic-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}.hud-ic-btn:disabled{opacity:.45;cursor:not-allowed}.hud-ic-btn[data-kind=confirm]:hover:not(:disabled){color:var(--dsw-alias-state-success-primary)}.hud-todo-list{display:flex;flex-direction:column;gap:2px}.hud-todo-list[data-settling=true] .hud-todo-item{transition:none}.hud-todo-item{display:flex;align-items:center;gap:6px;padding:3px 4px;border-radius:8px;min-width:0;transition:transform .16s var(--ds-ease-in-out,ease)}.hud-todo-item[data-dragging=true]{opacity:.55;position:relative;z-index:2;background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent);outline:1px dashed color-mix(in srgb,var(--dsw-alias-state-business-primary) 55%,transparent);outline-offset:-1px}.hud-todo-check{flex:none;width:20px;height:20px;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}.hud-todo-check:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-todo-text{flex:1 1 auto;min-width:0;overflow-wrap:anywhere;font-size:13px;line-height:19px;color:var(--dsw-alias-label-primary);cursor:pointer}.hud-todo-item[data-confirming=true] .hud-todo-actions{opacity:1;visibility:visible}.hud-todo-item[data-done=true] .hud-todo-text{color:var(--dsw-alias-label-secondary);text-decoration:line-through}.hud-todo-edit{box-sizing:border-box;flex:1 1 auto;min-width:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);padding:3px 8px;font-size:13px;line-height:18px;font-family:inherit}.hud-todo-edit:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-todo-grip{flex:none;width:22px;height:24px;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-tertiary);cursor:grab;display:inline-flex;align-items:center;justify-content:center;padding:0}.hud-todo-grip:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-secondary)}.hud-todo-grip:active{cursor:grabbing}.hud-modal-card-sm{width:min(360px,calc(100vw - 40px))}.hud-branch-switch{box-sizing:border-box;width:88px;min-width:0;max-width:88px;flex:0 0 88px}.hud-branch-switch .hud-icon{color:inherit}.hud-branch-switch span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-branch-menu{position:fixed;z-index:2147483005;min-width:210px;max-width:280px;max-height:min(320px,50vh);overflow:hidden;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--hud-surface-bg);box-shadow:0 10px 34px rgba(0,0,0,.22);padding:6px;display:flex;flex-direction:column;gap:2px}.hud-branch-add{flex:none;display:flex;align-items:center;gap:4px;padding:1px 2px}.hud-branch-add-input{box-sizing:border-box;flex:1 1 auto;min-width:0;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);padding:4px 8px;font-size:12px;line-height:18px;font-family:inherit}.hud-branch-add-input:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-branch-divider{flex:none;height:1px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);margin:2px 4px}.hud-branch-scroll{overflow-y:auto;min-height:0;flex:1 1 auto;display:flex;flex-direction:column;gap:2px}.hud-branch-menu .hud-git-menu-item[data-current=true]{color:var(--dsw-alias-state-business-primary);font-weight:600}.hud-branch-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}.hud-branch-check{flex:none;width:14px;text-align:center}.hud-branch-note{padding:5px 8px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}.hud-branch-note-error{color:var(--dsw-alias-state-error-primary)}.hud-git-menu-divider{flex:none;height:1px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);margin:3px 4px}.hud-git-menu-item:disabled{opacity:.55;cursor:not-allowed}.hud-git-menu-item:disabled:hover{background:0 0}.hud-btn[data-open=false]{color:var(--dsw-alias-label-tertiary)}.hud-btn[data-open=false]:hover{color:var(--dsw-alias-label-secondary)}.hud-module-head .hud-branch-switch{margin-left:-4px}.hud-settings-modal{padding:12px}.hud-settings-modal-card{width:min(760px,calc(100vw - 40px));height:min(760px,calc(100vh - 24px));max-height:calc(100vh - 24px)}.hud-settings-panes{flex:1 1 auto;min-height:0;display:flex;align-items:stretch}.hud-settings-pane{min-height:0;box-sizing:border-box}.hud-settings-pane-modules{flex:none;width:240px;display:flex;flex-direction:column;gap:8px;padding:12px 12px 12px 14px;overflow:hidden;border-right:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}.hud-settings-pane-detail{flex:1 1 auto;min-width:0;overflow-y:auto;overscroll-behavior:contain;padding:12px 16px 14px;display:flex;flex-direction:column;gap:14px;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}.hud-settings-section{display:flex;flex-direction:column;gap:8px;min-width:0}.hud-settings-section-head{display:flex;align-items:baseline;gap:8px;min-width:0}.hud-settings-section-title{font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-secondary)}.hud-settings-section-hint{flex:1 1 auto;min-width:0;text-align:right;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}.hud-settings-pane-modules .hud-settings-section-head{flex-direction:column;align-items:flex-start;gap:2px}.hud-settings-pane-modules .hud-settings-section-hint{flex:none;text-align:left}.hud-settings-list{display:flex;flex-direction:column;gap:6px;min-height:0;flex:none}.hud-settings-list[data-settling=true] .hud-settings-card{transition:none}.hud-settings-card{display:flex;align-items:center;gap:8px;min-width:0;padding:6px 8px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent);transition:border-color .12s var(--ds-ease-in-out,ease),background .12s var(--ds-ease-in-out,ease),opacity .12s var(--ds-ease-in-out,ease),transform .16s var(--ds-ease-in-out,ease)}.hud-settings-card:hover{border-color:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}.hud-settings-card:focus-within{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 50%,var(--dsw-alias-border-l2))}.hud-settings-card[data-off=true]{opacity:.58;background:transparent}.hud-settings-card[data-off=true]:hover{opacity:.8}.hud-settings-card[data-locked=true]{opacity:.55;cursor:default}.hud-settings-card[data-locked=true]:hover{border-color:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent)}.hud-settings-card[data-locked=true] .hud-settings-card-label{cursor:default}.hud-settings-card[data-locked=true] input[type=checkbox]{cursor:not-allowed}.hud-settings-card[data-dragging=true]{opacity:.55;position:relative;z-index:2;border-style:dashed;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 55%,transparent);box-shadow:0 6px 18px rgba(0,0,0,.25)}.hud-settings-card-label{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:8px;cursor:pointer}.hud-settings-card-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;line-height:18px;color:var(--dsw-alias-label-primary)}.hud-settings-card input[type=checkbox]{flex:none;width:14px;height:14px;margin:0;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}.hud-settings-footer{flex:none;display:flex;align-items:center;gap:8px;padding:10px 16px 12px;border-top:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}.hud-settings-section-card{display:flex;flex-direction:column;gap:2px;padding:8px 12px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent)}.hud-settings-section-card>.hud-settings-section-title{padding:2px 2px 4px}.hud-setting-row{display:flex;align-items:flex-start;gap:10px;min-width:0;padding:6px 2px}.hud-setting-row[data-disabled=true] .hud-setting-name{color:var(--dsw-alias-label-secondary)}.hud-setting-row[data-disabled=true] .hud-setting-hint{color:var(--dsw-alias-state-error-primary)}.hud-setting-text{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px}.hud-setting-name{display:inline-flex;align-items:center;gap:6px;min-width:0;font-size:12.5px;line-height:18px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}.hud-setting-name .hud-icon{color:var(--dsw-alias-label-secondary);flex:none}.hud-setting-hint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}.hud-setting-control{flex:none;display:flex;align-items:center;min-height:20px}.hud-official-switch{box-sizing:border-box;position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;corner-shape:round;background:var(--dsw-alias-border-l3);cursor:pointer}.hud-official-switch[aria-checked=true]{background:var(--dsw-alias-brand-primary)}.hud-official-switch:disabled{cursor:default;opacity:.5}.hud-official-switch:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}.hud-official-switch-thumb{display:block;width:16px;height:16px;border-radius:50%;corner-shape:round;background:var(--dsw-alias-label-primary-foreground);transition:transform .12s ease}.hud-official-switch[aria-checked=false] .hud-official-switch-thumb{background:var(--dsw-alias-switch-thumb)}.hud-official-switch[aria-checked=true] .hud-official-switch-thumb{transform:translate(16px)}.hud-seg{display:inline-grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:2px;padding:4px;border-radius:var(--dsw-radius-md,8px);background:var(--dsw-alias-interactive-bg-hover)}.hud-seg-item{border:0;border-radius:var(--dsw-radius-sm,6px);background:0 0;color:var(--dsw-alias-label-secondary);padding:2px 12px;font-size:12px;line-height:18px;cursor:pointer;font-family:inherit}.hud-seg-item:hover:not(:disabled):not([data-on=true]){color:var(--dsw-alias-label-primary)}.hud-seg-item[data-on=true]{background:var(--dsw-alias-bg-layer-1,var(--hud-surface-bg));color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-soft,0 1px 2px rgba(0,0,0,.12))}.hud-seg-item:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-seg-item:disabled{opacity:.5;cursor:not-allowed}.hud-modal,.hud-modal *{-webkit-user-select:none;user-select:none}.hud-modal input,.hud-modal textarea,.hud-modal select{-webkit-user-select:text;user-select:text}.hud-panel,.hud-panel *{-webkit-user-select:none;user-select:none}.hud-panel input,.hud-panel textarea{-webkit-user-select:text;user-select:text}.hud-settings-guide,.hud-settings-guide *,.hud-settings-changelog,.hud-settings-changelog *{-webkit-user-select:text;user-select:text}@media(max-height:640px){.hud-settings-pane-modules{padding:8px 10px;gap:6px}.hud-settings-card{padding:4px 7px;gap:6px}.hud-settings-list{gap:4px}.hud-settings-pane-detail{padding:8px 14px 10px;gap:10px}.hud-setting-row{padding:4px 2px}}.hud-note-menu{position:fixed;z-index:2147483002;width:320px;max-width:calc(100vw - 16px);max-height:280px;box-sizing:border-box;overflow:auto;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--hud-surface-bg,var(--dsw-static-neutral-bluish-00));box-shadow:0 12px 32px rgba(0,0,0,.18);backdrop-filter:none;display:flex;flex-direction:column;gap:2px}.hud-note-menu-group{padding:4px 8px;font-size:10px;line-height:14px;color:var(--dsw-alias-label-tertiary)}.hud-note-menu-item{display:flex;align-items:baseline;gap:6px;width:100%;box-sizing:border-box;padding:5px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;line-height:17px;text-align:left;cursor:pointer;font-family:inherit}.hud-note-menu-item:hover,.hud-note-menu-item[data-active=true]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent)}.hud-note-menu-item:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-note-menu-name{flex:0 0 auto;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-note-menu-desc{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary);font-size:11px}.hud-note-menu-kind{flex:0 0 auto;font-size:10px;color:var(--dsw-alias-label-tertiary)}.hud-note-menu-empty{padding:8px;font-size:11px;color:var(--dsw-alias-label-tertiary)}.hud-note-menu-hint{padding:4px 8px 2px;border-top:1px solid var(--dsw-alias-border-l2);margin-top:2px;font-size:10px;color:var(--dsw-alias-label-tertiary)}";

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

		/**
		 * 「加载更多」按钮的迟滞阈值（镜像 lib/graph.js 的 GRAPH_MORE_SHOW_PX / GRAPH_MORE_HIDE_PX，
		 * bundle 自包含、无包内 import，两处必须同步修改）。
		 */
		const GRAPH_MORE_SHOW_PX = 24;
		const GRAPH_MORE_HIDE_PX = 120;

		/** 镜像 lib/graph.js 的 layoutGraph（bundle 自包含，无包内 import；两处必须同步修改）。 */
		function mirrorLayoutGraph(commits) {
			const lanes = [];
			const rows = [];
			for (const commit of commits ?? []) {
				const lanesBefore = lanes.slice();
				let found = -1;
				for (let i = 0; i < lanes.length; i += 1) {
					if (lanes[i] === commit.hash) { found = i; break; }
				}
				const continued = found !== -1;
				let col;
				if (continued) {
					col = found;
				} else {
					col = lanes.findIndex((value) => value === null);
					if (col === -1) { col = lanes.length; lanes.push(null); }
				}
				lanes[col] = null;
				const edges = [];
				let straight = false;
				const parents = Array.isArray(commit.parents) ? commit.parents : [];
				if (parents.length > 0) {
					const p0 = parents[0];
					const p0col = lanes.indexOf(p0);
					straight = p0col === -1 || p0col === col;
					if (!straight) {
						edges.push({ to: p0col });
					} else {
						lanes[col] = p0;
					}
					const seen = new Set([...edges.map((edge) => edge.to), col]);
					for (let i = 1; i < parents.length; i += 1) {
						let pc = lanes.indexOf(parents[i]);
						if (pc === -1) {
							pc = lanes.findIndex((value) => value === null);
							if (pc === -1) { pc = lanes.length; lanes.push(null); }
							lanes[pc] = parents[i];
						}
						if (!seen.has(pc)) { seen.add(pc); edges.push({ to: pc }); }
					}
				}
				const passThrough = [];
				for (let k = 0; k < lanesBefore.length; k += 1) {
					if (lanesBefore[k] !== null && k !== col) passThrough.push(k);
				}
				rows.push({ commit, col, continued, edges, passThrough, lane: col % 6, straight });
			}
			return { cols: Math.max(1, lanes.length), rows };
		}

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
		 * v0.25.1：拼接状态标签。只有活动状态追加「：用时 …」，其他状态原样返回。
		 * @param statusKey deriveSessionStatus 的结果。
		 * @param statusText 状态原有文字（如「任务中」）。
		 * @param elapsedMs 当前任务已执行毫秒数。
		 * @param translate 可选翻译函数，缺省使用组件内的 t。
		 */
		function formatSessionStatusText(statusKey, statusText, elapsedMs, translate) {
			if (!sessionStatusHasElapsed(statusKey) || statusText === null || statusText === undefined) return statusText;
			const tr = typeof translate === "function" ? translate : (key) => key;
			return `${String(statusText)}${interpolate(tr("statusElapsedSuffix"), { duration: formatSessionElapsed(elapsedMs, tr) })}`;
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
		 * v0.25.1：会话标题行专用的实时状态文字。仅该组件每秒重渲染，不带动整个 HUD 面板。
		 * 活动状态切换为另一种活动状态时保持计时连续；进入非活动状态即停表，下次活动重新起算。
		 * @param statusKey 当前状态键。
		 * @param statusText 原始状态文案；悬停框仍使用它，不带用时。
		 * @param sessionId 会话 id，用于在切换会话时重置本地观察起点。
		 * @param activity 宿主返回并保存在 hud 面板的计时快照。
		 * @param translate 当前语言翻译函数，由组件调用方传入。
		 */
		function useSessionStatusLabel(statusKey, statusText, sessionId, activity, translate) {
			const active = sessionStatusHasElapsed(statusKey);
			const observedRef = react.useRef({ sessionId: null, active: false, at: 0 });
			if (observedRef.current.sessionId !== sessionId || observedRef.current.active !== active) {
				observedRef.current = { sessionId, active, at: active ? Date.now() : 0 };
			}
			const [now, setNow] = react.useState(() => Date.now());
			react.useEffect(() => {
				if (!active) return undefined;
				setNow(Date.now());
				const timer = window.setInterval(() => setNow(Date.now()), 1000);
				return () => window.clearInterval(timer);
			}, [active, sessionId]);
			if (!active) return statusText;
			const current = sessionElapsedMs(observedRef.current.at, activity, Math.max(now, observedRef.current.at));
			// 旧宿主无计时字段或首帧快照未到：先保留原始状态名，绝不用本地观察时间伪造任务起点。
			if (current === null) return statusText;
			return formatSessionStatusText(statusKey, statusText, current, translate);
		}
		/** v0.25.1：状态标签宽度严格超过 HUD 面板宽度一半时换行；无效矩形不换行。 */
		function sessionStatusShouldWrap(chipWidth, panelWidth) {
			return Number.isFinite(chipWidth) && Number.isFinite(panelWidth) && panelWidth > 0 && chipWidth > panelWidth / 2;
		}
		/** v0.25.1：状态标签实际落到下一行时，换行后的左端需要与会话名称对齐。 */
		function sessionStatusOnNextLine(chipRect, nameRect) {
			return Number.isFinite(chipRect?.top) && Number.isFinite(nameRect?.bottom) && chipRect.top >= nameRect.bottom - 1;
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
		 * v0.21.2：会话模块的「模型名：思考等级」合并标签。
		 *
		 * 返回 null 表示不渲染（无会话）；否则返回 `{ text, level }`：
		 *  - level "off"：关闭思考或该模型没有思考档位 —— 只显示模型名，灰色；
		 *  - level "default"：没存过等级 —— 显示「模型名:Default」，蓝色；
		 *  - level "low"：最低启用档（排除 Off 后的第一位），灰色；
		 *  - level "high"：最高档，紫色；
		 *  - level "mid"：其余档位，蓝色。
		 * 档位顺序以 provider 在 `model.reasoning.efforts` 里声明的顺序为准。
		 */
		function resolveModelBadge(current, groups, translate) {
			if (current === null || current === undefined || typeof current.model !== "string") return null;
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
			const sep = t("sessionEffortSeparator");
			// 纯对话模型（无 efforts）或只有 Off 一档：灰底、只有模型名。
			if (enabled.length === 0) return { text: current.model, level: "off" };
			const effortId = typeof current.reasoningEffort === "string" ? current.reasoningEffort : "";
			if (effortId === "") return { text: `${current.model}${sep}${t("sessionEffortDefault")}`, level: "default" };
			if (efforts.some((effort) => isOffEffort(effort) && effort.id === effortId)) return { text: current.model, level: "off" };
			const index = enabled.findIndex((effort) => effort.id === effortId);
			// 会话里存的等级已不在目录中（模型下线/脏数据）：保留原始 id，按普通档着色。
			if (index < 0) return { text: `${current.model}${sep}${effortId}`, level: "mid" };
			const name = typeof enabled[index].name === "string" && enabled[index].name.length > 0 ? enabled[index].name : effortId;
			const level = index === 0 ? "low" : index === enabled.length - 1 ? "high" : "mid";
			return { text: `${current.model}${sep}${name}`, level };
		}

		function defaultModules() {
			return { context: true, git: true, outputs: true, subagents: true, tasks: true, mcp: true, balance: true, plans: true, note: true, todo: true, plugins: true };
		}
		function defaultUsageDisplay() {
			// v0.20.1：三行数据默认展示；折叠后默认不展示额外信息。
			return { deepseek: true, opencode: true, codex: true, folded: USAGE_FOLDED_DEFAULT };
		}
		function defaultContextSettings() {
			// v0.21.2：pinned 已移出上下文设置（改为顶层「任一模块置顶」）。
			// v0.22.1：showBreakdown 默认关闭（关闭时仍可悬浮进度条查看明细）。
			// v0.22.3：keepBarFolded 默认开启（折叠后保留进度条，压缩按钮隐藏）。
			return { barStyle: "default", showStats: true, showUsage: true, showBreakdown: false, keepBarFolded: true };
		}
		/** 与 host 同规则收敛上下文设置；旧设置缺字段时直接使用默认值。 */
		function normalizeContextSettings(value) {
			const base = defaultContextSettings();
			if (value === null || typeof value !== "object" || Array.isArray(value)) return base;
			return {
				barStyle: value.barStyle === "segmented" || value.barStyle === "default" ? value.barStyle : base.barStyle,
				showStats: typeof value.showStats === "boolean" ? value.showStats : base.showStats,
				showUsage: typeof value.showUsage === "boolean" ? value.showUsage : base.showUsage,
				showBreakdown: typeof value.showBreakdown === "boolean" ? value.showBreakdown : base.showBreakdown,
				keepBarFolded: typeof value.keepBarFolded === "boolean" ? value.keepBarFolded : base.keepBarFolded,
			};
		}
		/** v0.21.2：置顶模块键（空字符串 = 未置顶），与 host normalizePinned 同规则。 */
		function normalizePinned(value) {
			return typeof value === "string" && MODULE_KEYS.includes(value) ? value : "";
		}
		/**
		 * v0.21.2：读侧迁移——旧版把「上下文模块位置固定」存成 context.pinned。
		 * 顶层还没有 pinned 且旧字段为 true 时按「上下文置顶」处理（与 host 完全同规则）。
		 * @param raw 宿主返回的设置快照
		 * @returns 收敛后的置顶键
		 */
		function pinnedOfSettings(raw) {
			if (raw === null || raw === undefined || typeof raw !== "object") return "";
			const explicit = normalizePinned(raw.pinned);
			if (explicit !== "") return explicit;
			return raw.context !== null && typeof raw.context === "object" && raw.context.pinned === true ? "context" : "";
		}
		/**
		 * v0.16.0：模块默认展示顺序（与 host lib/settings.js 的 DEFAULT_MODULE_ORDER 保持一致）。
		 * 只需与 host 侧同步这一份默认值；实际顺序始终由 host 读侧收敛后下发。
		 */
		function defaultModuleOrder() {
			return [...MODULE_KEYS];
		}
		/**
		 * v0.16.0：把任意顺序收敛成 MODULE_KEYS 的完整排列（与 host normalizeModuleOrder 同规则）。
		 * 客户端也要收敛一次：设置弹窗的草稿来自可能残缺的历史数据，
		 * 面板渲染更不能因为顺序数组缺项而漏渲染模块。
		 * @param value 顺序数组（可能残缺、含未知键或重复）。
		 * @returns 完整且无重复的模块顺序。
		 */
		function normalizeModuleOrder(value) {
			const fallback = defaultModuleOrder();
			if (!Array.isArray(value)) return fallback;
			// v0.23.3：旧默认顺序（MCP 在 plans 与 note 之间）一次性迁移；
			// 只有逐项严格相等才算「从未自定义」，拖动过的自定义顺序原样保留。
			// 旧数组硬编码在内联位置，便于测试把本函数单独抽出来跑。
			const legacy = ["context", "balance", "outputs", "git", "subagents", "tasks", "plans", "mcp", "note", "todo", "plugins"];
			if (value.length === legacy.length && value.every((key, index) => key === legacy[index])) return fallback;
			const seen = new Set();
			const out = [];
			for (const key of value) {
				if (typeof key !== "string" || !MODULE_KEYS.includes(key) || seen.has(key)) continue;
				seen.add(key);
				out.push(key);
			}
			for (const key of MODULE_KEYS) {
				if (seen.has(key)) continue;
				seen.add(key);
				// v0.19.1：补齐缺失键时按锚点落位（`outputs` 排在 `git` 之前），旧配置补进来的
				// `outputs` 不会停在末尾。锚点直接内联（不引用模块级常量），这样测试可以把
				// 本函数单独抽出来跑。
				// v0.19.2：锚点只对「保存顺序里缺失的键」生效——用户拖动后的位置必须原样保留，
				// 否则每次确认设置都会被拉回锚点旁，看起来像排序没生效。
				const pair = [["outputs", "git"]].find(([anchored]) => anchored === key);
				const anchorIndex = pair === undefined ? -1 : out.indexOf(pair[1]);
				if (anchorIndex >= 0) out.splice(anchorIndex, 0, key);
				else out.push(key);
			}
			return out;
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
				tag.textContent = `${css}.hud-breakdown{justify-content:flex-start;white-space:nowrap}.hud-breakdown-item{min-width:0;overflow:hidden;text-overflow:ellipsis}.hud-breakdown-sep{flex:none;color:var(--dsw-alias-label-tertiary)}.hud-git-ref[data-kind=branch]{color:#111827;background:#e5e7eb;border-color:#d1d5db}.hud-git-ref[data-kind=branch][data-current=true]{color:#fff;background:var(--dsw-alias-state-business-primary);border-color:transparent}.hud-git-graph-menu{width:238px}.hud-git-menu-reset-confirm,.hud-git-menu-merge-confirm{display:flex;align-items:center;gap:5px;padding:1px 0}.hud-git-menu-confirm,.hud-git-menu-cancel{flex:1 1 0;border:0;border-radius:6px;padding:3px 7px;font-size:12px;line-height:17px;cursor:pointer}.hud-git-menu-confirm{background:var(--dsw-alias-state-error-primary);color:#fff}.hud-git-menu-confirm:hover:not(:disabled){filter:brightness(1.06)}.hud-git-menu-cancel{background:#e5e7eb;color:#111827}.hud-git-menu-cancel:hover:not(:disabled){background:#d1d5db}.hud-git-menu-confirm:disabled,.hud-git-menu-cancel:disabled{opacity:.55;cursor:not-allowed}.hud-commit-input{min-height:76px;resize:vertical;font-family:inherit}.hud-subagent-item{position:relative;display:flex;align-items:center;min-width:0;border-radius:6px}.hud-subagent-status{transition:opacity .1s var(--ds-ease-in-out,ease),visibility .1s var(--ds-ease-in-out,ease)}.hud-subagent-item:hover .hud-subagent-status,.hud-subagent-item:has(:focus-visible) .hud-subagent-status{opacity:0;visibility:hidden}.hud-subagent-actions{position:absolute;right:0;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:2px;padding-left:14px;border-radius:6px;background:linear-gradient(90deg,transparent,var(--hud-surface-bg) 32%);opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease),visibility .12s var(--ds-ease-in-out,ease)}.hud-subagent-item:hover .hud-subagent-actions,.hud-subagent-item:has(:focus-visible) .hud-subagent-actions{opacity:1;visibility:visible}.hud-plugin-chips{display:flex;flex-wrap:wrap;align-items:center;gap:4px;min-width:0;max-width:100%}.hud-plugin-popup-card{width:min(520px,calc(100vw - 40px))}.hud-plugin-popup-body{overflow-y:auto;overscroll-behavior:contain;max-height:min(60vh,560px);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}`;
				tag.textContent += ".hud-btn-ai{background:var(--hud-surface-bg)}.hud-btn-ai:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-btn-danger,.hud-git-menu-confirm{border:1px solid var(--dsw-alias-state-error-primary);background:var(--hud-surface-bg);color:var(--dsw-alias-state-error-primary)}.hud-btn-danger:hover:not(:disabled),.hud-git-menu-confirm:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--hud-surface-bg));filter:none}.hud-note-clear-confirm{border:1px solid var(--dsw-alias-state-error-primary);background:var(--hud-surface-bg);color:var(--dsw-alias-state-error-primary)}.hud-note-clear-confirm:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--hud-surface-bg));filter:none}.hud-commit-ai-hint{flex:1 1 auto;min-width:0;text-align:left;color:var(--dsw-alias-state-error-primary);font-size:11px;line-height:15px;overflow-wrap:anywhere}.hud-btn-ai-confirm{border-color:var(--dsw-alias-state-error-primary);background:var(--hud-surface-bg);color:var(--dsw-alias-state-error-primary)}.hud-btn-ai-confirm:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--hud-surface-bg));filter:none}";
				tag.textContent += ".hud-git-menu-cancel{border:1px solid var(--dsw-alias-label-primary);background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary)}.hud-git-menu-cancel:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,var(--hud-surface-bg))}.hud-git-menu-branch-create{display:flex;align-items:center;gap:4px;padding:1px 2px}";
				// 入口按钮与官方边栏按钮共用 28px 无边框底座、15px 图标；仅保留悬停底色。
				tag.textContent += ".hud-btn{border:0;width:28px;height:28px;border-radius:28px;padding:6px;box-sizing:border-box;line-height:1}.hud-btn .hud-icon svg{width:15px!important;height:15px!important}";
				// v0.24.2：非「对话」标签页时按钮置灰禁用；禁用态用包裹层承载悬停说明（disabled 按钮不弹 title）。
				tag.textContent += ".hud-btn:disabled{cursor:not-allowed;opacity:.45}.hud-btn-wrap{display:inline-flex;align-items:center;gap:4px}";
				// Windows 窗口控件在 HTML 层之上，需让入口位于标题栏下方；鼠标操作不触发窗口拖动。
				tag.textContent += `.hud-btn-float{position:fixed;top:${HUD_FLOAT_INSET}px;z-index:2147482000;-webkit-app-region:no-drag}html[data-windows-titlebar] .hud-btn-float{top:calc(var(--dsh-frame-chrome-top,var(--dsh-windows-titlebar-height,40px)) + ${HUD_FLOAT_INSET}px)}html[data-windows-titlebar][data-fullscreen] .hud-btn-float{top:${HUD_FLOAT_INSET}px}`;
				// v0.18.1：工作区标题（可点击菜单 + 原位改名）、置顶图钉与菜单文案。
				tag.textContent += `.hud-workspace-name{box-sizing:border-box;flex:1 1 auto;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;border:0;appearance:none;-webkit-appearance:none;background:0 0;font:inherit;font-weight:600;font-size:13px;line-height:19px;color:var(--dsw-alias-label-primary);border-radius:6px;padding:2px 6px;margin:-2px -6px;cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease)}.hud-workspace-name:hover:not(:disabled){background:0 0}.hud-workspace-name:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.hud-workspace-edit{box-sizing:border-box;flex:1 1 auto;min-width:0;max-width:100%;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);padding:2px 6px;font:inherit;font-weight:600;font-size:13px;line-height:19px;margin:-2px -6px}.hud-workspace-edit:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-workspace-edit::placeholder{color:var(--dsw-alias-label-tertiary)}.hud-pin-mark{flex:none;display:inline-flex;align-items:center;justify-content:center;width:12px;height:12px;margin-left:-2px}.hud-menu-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-menu-app-icon{flex:none;width:14px;height:14px;border-radius:3px;display:block;object-fit:contain}`;
				// v0.18.5：设置弹窗顶部标签行与「使用说明」页（左目录 240px + 右分节卡片）。
				tag.textContent += `.hud-settings-head{padding:0 14px;height:58px;align-items:stretch}.hud-settings-tabs{flex:1 1 auto;min-width:0;display:flex;align-items:stretch;gap:2px}.hud-settings-tab{display:inline-flex;align-items:center;gap:6px;padding:0 12px;border:0;border-bottom:2px solid transparent;background:0 0;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:13px;line-height:19px;font-weight:600;cursor:pointer;white-space:nowrap;transition:color .12s var(--ds-ease-in-out,ease),background .12s var(--ds-ease-in-out,ease)}.hud-settings-tab:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}.hud-settings-tab[data-active=true]{color:var(--dsw-alias-label-primary);border-bottom-color:var(--dsw-alias-state-business-primary)}.hud-settings-tab:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-settings-head .hud-modal-close{align-self:center}.hud-settings-body{flex:1 1 auto;min-height:0;position:relative;display:flex;align-items:stretch}.hud-settings-panes[data-hidden=true]{visibility:hidden;pointer-events:none}.hud-settings-guide{position:absolute;inset:0;display:flex;align-items:stretch}.hud-settings-changelog{position:absolute;inset:0;display:flex;align-items:stretch}.hud-changelog-group{display:flex;flex-direction:column;gap:4px;min-width:0}.hud-changelog-group-title{font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}.hud-changelog-badge{flex:none;margin-left:8px;border-radius:999px;padding:0 8px;font-size:10.5px;line-height:17px;font-weight:600;color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent)}.hud-guide-toc{flex:none;width:240px;box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain;padding:12px 10px 12px 14px;display:flex;flex-direction:column;gap:2px;border-right:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}.hud-guide-toc-item{display:flex;align-items:center;width:100%;min-width:0;padding:6px 10px;border:0;border-radius:8px;background:0 0;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:12.5px;line-height:18px;text-align:left;cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease),color .12s var(--ds-ease-in-out,ease)}.hud-guide-toc-item:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-primary)}.hud-guide-toc-item[data-active=true]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent);color:var(--dsw-alias-label-primary);font-weight:600}.hud-guide-toc-item:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-guide-toc-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-guide-content{flex:1 1 auto;min-width:0;overflow-y:auto;overscroll-behavior:contain;padding:12px 16px 14px;display:flex;flex-direction:column;gap:12px;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}.hud-guide-section{display:flex;flex-direction:column;gap:8px;scroll-margin-top:8px;padding:8px 12px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent)}.hud-guide-section-title{display:flex;align-items:center;margin:0;font-size:13px;line-height:19px;font-weight:600;color:var(--dsw-alias-label-primary)}.hud-guide-group{display:flex;flex-direction:column;gap:3px;min-width:0}.hud-guide-group-title{margin:2px 0 0;font-size:11.5px;line-height:17px;font-weight:600;color:var(--dsw-alias-label-primary)}.hud-guide-item-name{font-weight:600;color:var(--dsw-alias-label-primary)}.hud-guide-item-text{color:var(--dsw-alias-label-secondary)}.hud-guide-link{color:var(--dsw-alias-state-business-primary);text-decoration:none;overflow-wrap:anywhere}.hud-guide-link:hover{text-decoration:underline}.hud-guide-list{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px}.hud-guide-item{font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}@media(max-height:640px){.hud-settings-head{height:50px}.hud-guide-toc{padding:8px 8px 8px 10px}.hud-guide-content{padding:8px 14px 10px;gap:8px}.hud-guide-section{padding:6px 10px 8px}}`;
				// v0.18.5：待办条目改为卡片式（与「HUD 设置」里的模块卡片同款）；编辑/删除按钮默认隐藏，悬浮或聚焦该行时出现。
				// v0.18.7：操作区改为绝对定位浮层，文字独占整行宽度；行底色抽成变量，浮层本体用同色实底、
				//           左侧用伪元素做 16px 渐隐（实底保证按钮区绝不透字），悬浮时不再挤压文字换行
				//           （此前的「隐藏时仍占位」会白白吃掉约 60px）。
				tag.textContent += `.hud-todo-list{gap:6px}.hud-todo-item{position:relative;padding:6px 8px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);border-radius:10px;--hud-todo-bg:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--hud-surface-bg));background:var(--hud-todo-bg);transition:transform .16s var(--ds-ease-in-out,ease),border-color .12s var(--ds-ease-in-out,ease),background .12s var(--ds-ease-in-out,ease)}.hud-todo-item:not([data-dragging=true]):hover{border-color:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);--hud-todo-bg:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--hud-surface-bg))}.hud-todo-actions{position:absolute;top:0;bottom:0;right:8px;display:inline-flex;align-items:center;gap:6px;background:var(--hud-todo-bg);opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-todo-actions::before{content:'';position:absolute;top:0;bottom:0;right:100%;width:16px;pointer-events:none;background:linear-gradient(90deg,transparent 0,var(--hud-todo-bg) 16px)}.hud-todo-item:hover .hud-todo-actions,.hud-todo-item:has(:focus-visible) .hud-todo-actions{opacity:1;visibility:visible}.hud-todo-item[data-dragging=true] .hud-todo-actions{opacity:0;visibility:hidden}@media(hover:none){.hud-todo-text{padding-right:60px}.hud-todo-actions{opacity:1;visibility:visible}}`;
				// v0.18.6：待办拖动手柄的可拖动热区扩展到整行高度（多行文本也能在整列任意位置直接拖起）。
				tag.textContent += `.hud-todo-grip{align-self:stretch;height:auto;min-height:24px;margin:-6px 0;padding:6px 0}`;
				// v0.18.7：会话名称的悬浮/点击热区改为整行宽度（右侧状态胶囊与置顶图钉仍占位，高度不变）。
				//           工作区名称的基础规则本就是 flex:1 1 auto，这里一并写明，避免后续被改回按文字收缩。
				tag.textContent += `.hud-session-name{flex:1 1 auto}.hud-workspace-name{flex:1 1 auto}`;
				// v0.21.2：置顶模块——移出滚动容器，插在会话模块正下方；
				//           固定区 flex:none 不参与收缩（否则面板撑满时会被压缩、统计行被裁掉），
				//           限高 min(38vh, 300px) + 内部滚动兜住更长的模块与矮窗口。
				// v0.21.2：置顶区限高 40vh——与视口高度挂钩，窗口缩放自动跟着变；
				//           超出部分在固定区内部滚动，标题行照常吸附。
				tag.textContent += `.hud-panel-pin{flex:none;min-height:0;max-height:40vh;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;border-top:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}.hud-panel-pin::-webkit-scrollbar{width:0;height:0;display:none}`;
				// v0.19.0：便笺图片（缩略图横滑栏 / 悬浮移除 / 灯箱）。
				tag.textContent += `.hud-note-images{display:flex;gap:6px;overflow-x:auto;overflow-y:hidden;padding:2px 0 6px;scrollbar-width:none;overscroll-behavior-x:contain}.hud-note-images::-webkit-scrollbar{height:0;display:none}.hud-note-thumb{position:relative;flex:none;width:64px;height:64px;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);overflow:hidden;cursor:zoom-in}.hud-note-thumb img{display:block;width:100%;height:100%;object-fit:cover}.hud-note-thumb:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.hud-note-thumb-remove{position:absolute;top:2px;right:2px;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;cursor:pointer;opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-note-thumb:hover .hud-note-thumb-remove,.hud-note-thumb:has(:focus-visible) .hud-note-thumb-remove{opacity:1;visibility:visible}@media(hover:none){.hud-note-thumb-remove{opacity:1;visibility:visible}}.hud-note-thumb-remove .hud-icon{color:#fff}.hud-note-lightbox{position:fixed;inset:0;z-index:2147483007;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:24px;cursor:zoom-out}.hud-note-lightbox img{max-width:92vw;max-height:88vh;border-radius:10px;box-shadow:0 18px 50px rgba(0,0,0,.5)}.hud-note-lightbox-close{position:absolute;top:16px;right:16px;border:1px solid rgba(255,255,255,.5);background:rgba(0,0,0,.4);color:#fff;border-radius:999px;padding:4px 12px;font-size:12px;line-height:18px;cursor:pointer}`;
				// v0.20.0：「HUD 面板样式 → 边栏样式」——不再用圆角卡片与页面区分：
				//   面板透明、无圆角、无外描边，通高贴边；仅在朝向会话正文的一侧画 1px 官方边框色分隔线；
				//   面板内部各模块之间的分隔线改为左右各缩进 14px 的浅色细线（模块内容与样式不变）。
				// v0.20.0：Git commit 弹窗内的「AI 生成提示词」区域（可折叠、可编辑、可恢复默认）。
				tag.textContent += `.hud-commit-modal-body{overflow-y:auto;overscroll-behavior:contain}.hud-commit-prompt{display:flex;flex-direction:column;gap:6px;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:6px 8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent)}.hud-commit-prompt-head{display:flex;align-items:center;gap:6px;width:100%;min-width:0;border:0;background:0 0;padding:2px 0;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:18px;cursor:pointer;text-align:left}.hud-commit-prompt-title{flex:none;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-commit-prompt-badge{flex:none;border-radius:999px;padding:0 7px;font-size:10.5px;line-height:16px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-secondary)}.hud-commit-prompt-chevron{margin-left:auto;flex:none;color:var(--dsw-alias-label-secondary);transition:transform .15s var(--ds-ease-in-out,ease)}.hud-commit-prompt[data-open=true] .hud-commit-prompt-chevron{transform:rotate(180deg)}.hud-commit-prompt-body{display:flex;flex-direction:column;gap:5px}.hud-commit-prompt-hint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}.hud-commit-prompt-placeholders{font-size:10.5px;line-height:15px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}.hud-commit-prompt-input{width:100%;box-sizing:border-box;min-height:110px;max-height:200px;resize:vertical;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary);padding:7px 9px;font-family:inherit;font-size:12px;line-height:18px}.hud-commit-prompt-input:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-commit-prompt-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap}.hud-commit-prompt-note{flex:1 1 auto;min-width:0;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}.hud-commit-prompt-note[data-kind=error]{color:var(--dsw-alias-state-error-primary)}.hud-commit-prompt-note[data-kind=warn]{color:var(--dsw-alias-state-warn-primary)}`;
				// v0.20.0：便笺多便笺列表视图 / 编辑视图 / 数字步进器样式。
				tag.textContent += `.hud-note-list-view{display:flex;flex-direction:column;gap:6px}.hud-note-list{display:flex;flex-direction:column;gap:6px}.hud-note-list[data-settling=true] .hud-note-bar{transition:none}.hud-note-bar{position:relative;display:flex;align-items:center;gap:6px;box-sizing:border-box;min-height:34px;padding:4px 8px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);border-radius:10px;--hud-note-bar-bg:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--hud-surface-bg));background:var(--hud-note-bar-bg);transition:transform .16s var(--ds-ease-in-out,ease),border-color .12s var(--ds-ease-in-out,ease)}.hud-note-bar:hover{border-color:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);--hud-note-bar-bg:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--hud-surface-bg))}.hud-note-bar[data-dragging=true]{opacity:.55;position:relative;z-index:2;border-style:dashed;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 55%,transparent);box-shadow:0 6px 18px rgba(0,0,0,.25)}.hud-note-grip{flex:none;width:18px;height:22px;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-tertiary);cursor:grab;display:inline-flex;align-items:center;justify-content:center;padding:0}.hud-note-grip:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-secondary)}.hud-note-grip:active{cursor:grabbing}.hud-note-bar-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:19px;color:var(--dsw-alias-label-primary);cursor:pointer}.hud-note-bar[data-confirming=true] .hud-note-bar-actions{opacity:1;visibility:visible}.hud-note-bar-actions{position:absolute;top:0;bottom:0;right:6px;display:inline-flex;align-items:center;gap:2px;background:var(--hud-note-bar-bg);opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-note-bar-actions::before{content:'';position:absolute;top:0;bottom:0;right:100%;width:16px;pointer-events:none;background:linear-gradient(90deg,transparent 0,var(--hud-note-bar-bg) 16px)}.hud-note-bar:hover .hud-note-bar-actions,.hud-note-bar:has(:focus-visible) .hud-note-bar-actions,.hud-note-bar-actions:focus-within{opacity:1;visibility:visible}.hud-note-bar[data-dragging=true] .hud-note-bar-actions{opacity:0;visibility:hidden}.hud-note-empty{padding:10px 2px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}.hud-note-list-actions{display:flex;gap:6px;min-width:0}.hud-note-list-actions .hud-btn-small{flex:1 1 0;min-width:0;justify-content:center}.hud-note-delete-all{width:100%;box-sizing:border-box;justify-content:center}.hud-note-editor{display:flex;flex-direction:column;gap:6px}.hud-note-editor-head{display:flex;align-items:center;gap:6px;min-width:0}.hud-note-back{flex:none;width:24px;height:24px;border:1px solid transparent;border-radius:6px;background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;font-size:11px;line-height:18px}.hud-note-back:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}.hud-note-back:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.hud-note-title-input{box-sizing:border-box;flex:1 1 auto;min-width:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);padding:4px 9px;font:inherit;font-weight:500;font-size:13px;line-height:19px}.hud-note-title-input:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-note-title-input::placeholder{color:var(--dsw-alias-label-tertiary)}.hud-note-thumb{cursor:grab;touch-action:none;transition:transform .16s var(--ds-ease-in-out,ease)}.hud-note-thumb:active{cursor:grabbing}.hud-note-thumb[data-dragging=true]{z-index:2;box-shadow:0 6px 18px rgba(0,0,0,.28);opacity:.85}.hud-note-images[data-settling=true] .hud-note-thumb{transition:none}@media(hover:none){.hud-note-bar-title{padding-right:92px}.hud-note-bar-actions{opacity:1;visibility:visible}}.hud-number-stepper{display:inline-flex;align-items:center;gap:2px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);padding:1px;box-sizing:border-box}.hud-number-step{flex:none;width:22px;height:22px;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-primary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;font-size:13px;line-height:1}.hud-number-step:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent)}.hud-number-step:disabled{opacity:.4;cursor:not-allowed}.hud-number-input{width:34px;border:0;background:0 0;color:var(--dsw-alias-label-primary);text-align:center;font:inherit;font-size:12.5px;line-height:18px;padding:0;-moz-appearance:textfield}.hud-number-input:focus-visible{outline:none}.hud-number-input::-webkit-outer-spin-button,.hud-number-input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}@media(prefers-reduced-motion:reduce){.hud-note-bar,.hud-note-thumb,.hud-note-bar-actions{transition:none}}`;
				// v0.20.0：变更文件行改为「文件名 + 灰色相对目录」（与「产物」模块一致），保留状态徽章与加减行数。
				// v0.22.0：文件名与目录都可收缩省略，给右侧 +/- 留固定列，避免统计溢出到面板外。
				tag.textContent += `.hud-change-name{flex:0 1 auto;max-width:45%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;color:var(--dsw-alias-label-primary)}.hud-change-dir{flex:1 1 0;min-width:0;padding-right:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;line-height:18px;color:var(--dsw-alias-label-secondary)}`;
				// v0.20.0：「产物」文件行向右缩进（与模块标题文字对齐）；悬停提示复用 git 的 .hud-file-tip 样式。
				tag.textContent += `.hud-output-section .hud-output-row,.hud-output-section .hud-list-more{padding-left:24px}`;
				// v0.22.0：「产物」设置——块级设置行 + 监控文件格式标签输入框。
				tag.textContent += `.hud-setting-row[data-block=true]{flex-direction:column;align-items:stretch;gap:6px}.hud-setting-row[data-block=true] .hud-setting-control{flex:1 1 auto;display:block;width:100%;min-height:0}.hud-tag-input{display:flex;flex-direction:column;gap:6px;width:100%;min-width:0}.hud-tag-row{display:flex;gap:6px;align-items:center;min-width:0}.hud-tag-reset{flex:none;white-space:nowrap;margin-right:0;border:1px solid var(--dsw-alias-border-l2);background:0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;padding:3px 12px;border-radius:6px;cursor:pointer}.hud-tag-reset:hover{background:var(--dsw-alias-bg-layer,rgba(0,0,0,.04));color:var(--dsw-alias-label-primary)}.hud-tag-reset:disabled{opacity:.45;cursor:default}.hud-tag-list{display:flex;flex-wrap:wrap;gap:4px;min-width:0}.hud-tag{display:inline-flex;align-items:center;gap:2px;box-sizing:border-box;max-width:100%;padding:1px 2px 1px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--dsw-alias-label-primary);font-size:11.5px;line-height:18px}.hud-tag-remove{flex:none;width:16px;height:16px;border:0;border-radius:999px;background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;font-size:12px;line-height:1}.hud-tag-remove:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);color:var(--dsw-alias-label-primary)}.hud-tag-remove:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.hud-tag-field{box-sizing:border-box;flex:1 1 auto;min-width:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);padding:4px 9px;font:inherit;font-size:12.5px;line-height:18px}.hud-tag-field:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}`;

				// v0.23.0：「产物」模块手动添加文件——标题按钮、输入行与空态。
				tag.textContent += `.hud-module-add{flex:none;display:inline-flex;align-items:center;gap:5px;height:auto;padding:4px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease)}.hud-module-add:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-module-add:disabled{opacity:.55;cursor:not-allowed}.hud-module-add:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.hud-output-add{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--hud-surface-bg)}.hud-output-add-field{box-sizing:border-box;width:100%;height:28px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:26px;outline:0}.hud-output-add-field:focus{border-color:var(--dsw-alias-state-business-primary)}.hud-output-add-field::placeholder{color:var(--dsw-alias-label-tertiary)}.hud-output-add-error{display:flex;align-items:flex-start;gap:5px;font-size:11px;line-height:15px;color:var(--dsw-alias-state-error-primary,#f25a5a);overflow-wrap:anywhere}.hud-output-add-error[data-code=outside]{padding:4px 7px;border-radius:6px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#f25a5a) 10%,transparent)}.hud-output-add-error-dot{flex:none;width:6px;height:6px;margin-top:4px;border-radius:50%;background:var(--dsw-alias-state-error-primary,#f25a5a)}.hud-output-add-actions{display:flex;justify-content:flex-end;gap:6px}.hud-output-add-actions button{height:24px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:22px;cursor:pointer}.hud-output-add-actions button:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-output-add-actions button:disabled{opacity:.55;cursor:not-allowed}.hud-output-add-confirm{border-color:var(--dsw-alias-state-business-primary)!important;background:var(--dsw-alias-state-business-primary)!important;color:#fff!important}.hud-output-add-confirm:hover:not(:disabled){filter:brightness(1.06)}.hud-output-empty{padding:2px 0 0;font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary)}.hud-output-item[data-confirming=true] .hud-output-actions{opacity:1;visibility:visible}`;
				// v0.22.0：便笺图片预览操作栏与缩放、Git 分支删除、变更行 +/- 右对齐。
				tag.textContent += `.hud-note-lightbox{overflow:hidden}.hud-note-lightbox-frame{position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:100%;overflow:hidden;touch-action:none}.hud-note-lightbox img{max-width:92vw;max-height:88vh;border-radius:10px;cursor:grab;user-select:none;transform-origin:center center;will-change:transform}.hud-note-lightbox-frame[data-dragging=true],.hud-note-lightbox-frame[data-dragging=true] img{cursor:grabbing}.hud-note-lightbox-bar{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);display:flex;align-items:center;gap:2px;padding:3px 6px;border-radius:999px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.18);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);z-index:2}.hud-note-zoom-btn{flex:none;min-width:28px;height:28px;padding:0 6px;border:0;border-radius:999px;background:transparent;color:#fff;font:inherit;font-size:15px;line-height:28px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.hud-note-zoom-btn:hover{background:rgba(255,255,255,.16)}.hud-note-zoom-btn:disabled{opacity:.45;cursor:default}.hud-note-zoom-index{flex:none;min-width:44px;text-align:center;color:#fff;font-size:12px;line-height:28px;font-variant-numeric:tabular-nums}.hud-note-zoom-percent{min-width:56px;font-size:12px;font-variant-numeric:tabular-nums}.hud-git-file-row{max-width:100%;overflow:hidden}.hud-file-diff{flex:none;min-width:3.2em;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.hud-branch-item{position:relative;display:flex;align-items:center;width:100%;min-width:0;border-radius:7px}.hud-branch-item>.hud-git-menu-item{flex:1 1 auto;min-width:0}.hud-branch-actions{position:absolute;top:0;bottom:0;right:3px;display:flex;align-items:center;gap:2px;padding-left:14px;background:linear-gradient(90deg,transparent 0,var(--hud-surface-bg) 14px);opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-branch-item:hover .hud-branch-actions,.hud-branch-item:has(:focus-visible) .hud-branch-actions,.hud-branch-actions:focus-within{opacity:1;visibility:visible}@media(hover:none){.hud-branch-actions{opacity:1;visibility:visible}}.hud-branch-delete{flex:none;width:22px;height:22px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}.hud-branch-delete:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-error-primary)}`;
				tag.textContent += `.hud-panel[data-style=sidebar]{border:0;border-radius:0;background:transparent;max-height:none;box-shadow:none}.hud-panel[data-overlay=true]{border:0.5px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--hud-surface-bg,var(--dsw-static-neutral-bluish-00));box-shadow:var(--hud-panel-shadow)}.hud-panel[data-style=sidebar][data-overlay=true]{border:0;border-left:0.5px solid var(--dsw-alias-border-l2);border-radius:0;box-shadow:none}.hud-panel[data-style=sidebar][data-side=right]{border-left:1px solid var(--dsw-alias-border-l2)}.hud-panel[data-style=sidebar][data-side=left]{border-right:1px solid var(--dsw-alias-border-l2)}.hud-panel[data-style=sidebar] .hud-panel-body,.hud-panel[data-style=sidebar] .hud-panel-pin,.hud-panel[data-style=sidebar] .hud-panel-body>.hud-section{border-top:0;background-image:linear-gradient(to right,transparent 14px,color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent) 14px,color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent) calc(100% - 14px),transparent calc(100% - 14px));background-repeat:no-repeat;background-size:100% 1px;background-position:left top}.hud-panel[data-style=sidebar] .hud-panel-body>.hud-section:first-child{background-image:none}`;
				// v0.21.0：官方样式下拉菜单（触发器与列表尺寸/材质对齐 DSH 语言选择器）+ 便笺编辑弹窗。
				tag.textContent += `.hud-select{display:inline-flex;min-width:0;max-width:100%}.hud-select-trigger{box-sizing:border-box;display:inline-flex;align-items:center;gap:12px;height:36px;min-width:0;max-width:220px;padding:0 14px;border:0;border-radius:var(--dsw-radius-md,12px);background:var(--dsw-alias-bg-module-platform,var(--hud-surface-bg));color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:22px;cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease)}.hud-select-trigger:hover{background:var(--dsw-alias-interactive-bg-hover)}.hud-select-trigger:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}.hud-select-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}.hud-select-chevron{flex:none;color:currentColor;opacity:.85}.hud-select-menu{position:fixed;z-index:2147483005;box-sizing:border-box;padding:4px;display:flex;flex-direction:column;gap:0;border:0;border-radius:var(--dsw-radius-lg,16px);background:var(--dsw-menu-surface-fill,var(--hud-surface-bg));-webkit-backdrop-filter:blur(40px) saturate(150%);backdrop-filter:blur(40px) saturate(150%);box-shadow:var(--dsw-elevation-prominent,0 10px 34px rgba(0,0,0,.22));max-height:calc(100vh - 16px);overflow-y:auto;overscroll-behavior:contain}.hud-select-item{display:flex;align-items:center;gap:6px;width:100%;min-height:34px;padding:6px 8px;border:0;border-radius:var(--dsw-radius-md,12px);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer}.hud-select-item:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.hud-select-item:focus-visible{background:var(--dsw-alias-interactive-bg-hover);outline:none}.hud-select-item:disabled{color:var(--dsw-alias-label-tertiary);cursor:not-allowed;opacity:.7}.hud-select-item-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-select-check{flex:none;color:var(--dsw-alias-label-primary)}.hud-note-editor-card{width:min(560px,calc(100vw - 40px))}.hud-note-editor-body{gap:6px}.hud-note-area-fixed{height:240px;max-height:50vh}@media(prefers-reduced-motion:reduce){.hud-select-trigger{transition:none}}`;
				// v0.21.0：Git 悬浮操作、文件树、产物后缀标签与面板标题吸附。
				tag.textContent += `.hud-git-file-row{position:relative;min-width:0}.hud-git-file-row>.hud-git-file-btn{width:100%}.hud-git-file-actions{position:absolute;top:0;bottom:0;right:0;z-index:1;display:flex;align-items:center;gap:2px;padding-left:18px;background:linear-gradient(90deg,transparent 0,var(--hud-surface-bg) 18px);opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-git-file-row:hover .hud-git-file-actions,.hud-git-dir-row:hover .hud-git-file-actions,.hud-git-file-row:has(:focus-visible) .hud-git-file-actions,.hud-git-dir-row:has(:focus-visible) .hud-git-file-actions,.hud-git-file-actions:focus-within{opacity:1;visibility:visible}.hud-git-file-action{flex:none;width:22px;height:22px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}.hud-git-file-action:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}.hud-git-file-action:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-git-dir-row{position:relative;display:flex;align-items:center;gap:2px;min-width:0;height:26px;border-radius:6px;color:var(--dsw-alias-label-primary)}.hud-git-dir-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}.hud-git-dir-btn{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:4px;border:0;background:transparent;color:inherit;font:inherit;font-size:13px;line-height:24px;padding:2px 4px;cursor:pointer;text-align:left;border-radius:6px}.hud-git-dir-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-git-tree-caret{flex:none;width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;font-size:13px;line-height:1;color:var(--dsw-alias-label-secondary);transition:transform .15s var(--ds-ease-in-out,ease)}.hud-git-tree-caret[data-collapsed=true]{transform:rotate(-90deg)}.hud-git-dir-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}@media(hover:none){.hud-git-file-actions{opacity:1;visibility:visible}}.hud-output-section .hud-output-row,.hud-output-section .hud-list-more{padding-left:4px}.hud-output-row{align-items:center}.hud-output-ext{flex:none;box-sizing:border-box;width:26px;height:20px;display:inline-flex;align-items:center;justify-content:center;border-radius:6px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-business-primary) 30%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,transparent);color:var(--dsw-alias-state-business-primary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:700;line-height:18px;overflow:hidden;text-transform:lowercase}.hud-output-ext[data-len='1'],.hud-output-ext[data-len='2']{font-size:11px}.hud-output-ext[data-len='3']{font-size:9.5px}.hud-output-ext[data-len='4']{font-size:8.5px}.hud-output-ext[data-len='5']{font-size:7.5px}.hud-output-ext[data-len='6']{font-size:7px}.hud-output-ext[data-len='7']{font-size:6.5px}.hud-output-ext{letter-spacing:0}.hud-changelog-date{margin-left:auto;flex:none;font-weight:400;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}.hud-guide-toc-date{margin-left:auto;flex:none;font-size:10.5px;line-height:16px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}.hud-guide-toc-item .hud-guide-toc-label{flex:1 1 auto;min-width:0}.hud-guide-toc-main{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:6px}.hud-guide-toc-main>.hud-guide-toc-label{flex:0 1 auto;min-width:0}.hud-guide-toc-badge{margin-left:0}.hud-guide-toc-item[data-active=true] .hud-guide-toc-badge{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 22%,transparent)}.hud-panel-body>.hud-section>.hud-module-head,.hud-panel-pin>.hud-section>.hud-module-head{position:sticky;top:0;z-index:1}.hud-panel-body>.hud-section>.hud-module-head[data-stuck=true],.hud-panel-pin>.hud-section>.hud-module-head[data-stuck=true]{background:var(--hud-surface-bg)}.hud-panel-body>.hud-section:not(:first-child)>.hud-module-head[data-stuck=true]::before,.hud-panel-pin>.hud-section:not(:first-child)>.hud-module-head[data-stuck=true]::before{content:'';position:absolute;left:0;right:0;top:0;height:1px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}.hud-panel[data-style=sidebar] .hud-panel-body>.hud-section>.hud-module-head::before,.hud-panel[data-style=sidebar] .hud-panel-pin>.hud-section>.hud-module-head::before{background:linear-gradient(to right,transparent 14px,color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent) 14px,color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent) calc(100% - 14px),transparent calc(100% - 14px))}@media(prefers-reduced-motion:reduce){.hud-git-file-actions,.hud-git-tree-caret{transition:none}}`;
				// v0.21.2：Git 模块的加载态（快照未到时先占位，标题行不摆按钮）。
				tag.textContent += `.hud-git-loading{display:flex;align-items:center;gap:7px;padding:2px 14px 8px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}.hud-git-loading::before{content:"";flex:none;width:6px;height:6px;border-radius:50%;background:currentColor;animation:hud-git-loading-pulse 1.2s ease-in-out infinite}@keyframes hud-git-loading-pulse{0%,100%{opacity:.25}50%{opacity:1}}@media(prefers-reduced-motion:reduce){.hud-git-loading::before{animation:none;opacity:.6}}`;
				// v0.21.7（issue #3）：git 错误终态样式——标题用错误色，正文用次要色，重试按钮单独一行
				tag.textContent += `.hud-git-error{display:flex;flex-direction:column;gap:4px;padding:2px 14px 8px}.hud-git-error-title{font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-state-error-primary)}.hud-git-error-detail{font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}.hud-git-error .hud-btn-small{align-self:flex-start;margin-top:2px}`;
				// v0.21.2：设置左栏的置顶按钮，以及「压缩 / 交接」拆分按钮。
				tag.textContent += `.hud-settings-pin{flex:none;width:18px;height:22px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease),opacity .12s var(--ds-ease-in-out,ease)}.hud-settings-pin .hud-icon,.hud-settings-pin .hud-official-icon{color:inherit}.hud-settings-pin:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-settings-pin:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-settings-pin:disabled{opacity:.35;cursor:not-allowed}.hud-settings-pin[data-pinned=true]{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)}.hud-settings-pin[data-pinned=true]:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent)}.hud-settings-card[data-pinned=true] .hud-settings-grip{opacity:.4;cursor:default}.hud-settings-card[data-pinned=true] .hud-settings-card-label{cursor:pointer}`;
				// v0.21.2：「压缩」与下拉图标合成一个拆分按钮（文字区 │ 下拉区），菜单用官方圆角菜单样式。
				tag.textContent += `.hud-split{flex:none;display:inline-flex;align-items:stretch;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--hud-surface-bg);overflow:hidden}.hud-split-main{box-sizing:border-box;flex:1 1 auto;min-width:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);padding:4px 8px;font-family:inherit;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hud-split-toggle{box-sizing:border-box;flex:none;width:22px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font-size:9px;line-height:1}.hud-split-divider{flex:none;width:1px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 14%,transparent)}.hud-split-main:hover:not(:disabled),.hud-split-toggle:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-split-main:focus-visible,.hud-split-toggle:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-split-main:disabled,.hud-split-toggle:disabled{opacity:.5;cursor:not-allowed}.hud-split-toggle[data-open=true]{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}`;
				// v0.22.0：悬浮按钮语义色（绿=新增/确认，红=删除/撤销）、便笺编辑视图的切换按钮与「清空」分裂按钮、计划清单行的悬浮操作区。
				tag.textContent += `.hud-icon{color:var(--dsw-alias-label-primary)}.hud-ic-btn[data-tone=info] .hud-icon,.hud-git-file-action[data-tone=info] .hud-icon{color:inherit}.hud-ic-btn[data-tone=success] .hud-icon,.hud-git-file-action[data-tone=success] .hud-icon{color:inherit}.hud-ic-btn[data-tone=danger] .hud-icon,.hud-git-file-action[data-tone=danger] .hud-icon{color:inherit}.hud-ic-btn[data-tone=info]{color:var(--dsw-alias-state-business-primary)}.hud-ic-btn[data-tone=success]{color:var(--dsw-alias-state-success-primary)}.hud-ic-btn[data-tone=info]:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-business-primary)}.hud-ic-btn[data-tone=success]:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-success-primary)}.hud-ic-btn[data-tone=danger]{color:var(--dsw-alias-state-error-primary)}.hud-ic-btn[data-tone=danger]:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-error-primary)}.hud-git-file-action[data-tone=info]{color:var(--dsw-alias-state-business-primary)}.hud-git-file-action[data-tone=success]{color:var(--dsw-alias-state-success-primary)}.hud-git-file-action[data-tone=info]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-business-primary)}.hud-git-file-action[data-tone=success]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-success-primary)}.hud-git-file-action[data-tone=danger]{color:var(--dsw-alias-state-error-primary)}.hud-git-file-action[data-tone=danger]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-error-primary)}.hud-note-clear-group{display:inline-flex;align-items:center;gap:6px;min-width:0;box-sizing:border-box}.hud-note-buttons[data-stacked] .hud-note-clear-group{order:-1;flex:1 0 100%}.hud-note-buttons[data-stacked] .hud-note-clear-group>.hud-btn-small{flex:1 1 0;min-width:0}.hud-note-clear-cancel,.hud-note-clear-confirm{box-sizing:border-box;white-space:nowrap}.hud-note-clear-confirm{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}.hud-note-clear-confirm:hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:var(--dsw-alias-state-error-primary)}.hud-note-buttons[data-stacked] .hud-note-clear-confirm,.hud-note-buttons[data-stacked] .hud-note-clear-cancel{flex:1 1 0;min-width:0;justify-content:center}.hud-note-switch{display:inline-flex;align-items:center;gap:2px;flex:none}.hud-note-switch-btn{width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:0 0;color:var(--dsw-alias-label-secondary);font:inherit;font-size:14px;line-height:1;cursor:pointer}.hud-note-switch-btn:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent)}.hud-note-switch-btn:disabled{opacity:.4;cursor:default}.hud-plan-item{position:relative;min-width:0}/* v0.22.0：计划名称与状态标签占满整行；悬浮操作栏覆盖在状态标签之上。 */
.hud-plan-item>.hud-plan-row{padding-right:0}.hud-plan-actions{position:absolute;top:0;bottom:0;right:0;display:inline-flex;align-items:center;gap:2px;padding-left:20px;background:linear-gradient(90deg,transparent 0,var(--hud-surface-bg) 16px,var(--hud-surface-bg) 100%);opacity:0;visibility:hidden;transition:opacity .1s var(--ds-ease-in-out,ease)}.hud-plan-item:hover .hud-plan-actions,.hud-plan-item:has(:focus-visible) .hud-plan-actions,
.hud-plan-item:hover .hud-plan-actions,.hud-plan-item:has(:focus-visible) .hud-plan-actions{opacity:1;visibility:visible}
.hud-plan-item:hover .hud-chip,.hud-plan-item:has(:focus-visible) .hud-chip,.hud-git-file-row:hover .hud-file-diff,.hud-git-dir-row:hover .hud-file-diff,.hud-git-file-row:has(:focus-visible) .hud-file-diff,.hud-git-dir-row:has(:focus-visible) .hud-file-diff{visibility:hidden}`;
				// v0.22.3：上下文折叠保留进度条、产物行悬浮操作栏、Git graph 定位到 Head 的样式。
				tag.textContent += `.hud-context-row-folded{padding-bottom:10px}.hud-output-item{position:relative;min-width:0}.hud-output-item>.hud-output-row{width:100%}.hud-output-actions{position:absolute;top:0;bottom:0;right:0;z-index:1;display:flex;align-items:center;gap:2px;padding-left:18px;background:linear-gradient(90deg,transparent 0,var(--hud-surface-bg) 18px);opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-output-item:hover .hud-output-actions,.hud-output-item:has(:focus-visible) .hud-output-actions,.hud-output-actions:focus-within{opacity:1;visibility:visible}.hud-output-actions .hud-ic-btn{width:22px;height:22px}.hud-output-actions .hud-menu-app-icon{width:14px;height:14px;border-radius:3px;display:block}@media(hover:none){.hud-output-actions{opacity:1;visibility:visible}}.hud-git-item[data-locate=true]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent);outline:1px solid color-mix(in srgb,var(--dsw-alias-state-business-primary) 40%,transparent);outline-offset:-1px}.hud-graph-locate{margin-right:2px}@media(prefers-reduced-motion:reduce){.hud-output-actions{transition:none}}`;
				// v0.24.x：便笺菜单对齐官方输入框，并为便笺输入框加 token 高亮镜像层。
				tag.textContent += `
.hud-note-menu{width:min(440px,calc(100vw - 16px));max-height:var(--hud-note-menu-max,400px);padding:6px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2);background:var(--hud-surface-bg,var(--dsw-static-neutral-bluish-00));box-shadow:0 14px 34px rgba(0,0,0,.18)}
.hud-note-menu-group{padding:6px 8px 2px;font-size:11px;font-weight:500;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.hud-note-menu-item{display:flex;align-items:center;gap:8px;min-height:34px;padding:6px 8px;border-radius:8px;font-size:13px;line-height:20px}
.hud-note-menu-icon{flex:none;width:14px;height:14px;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-menu-icon,var(--dsw-alias-label-secondary))}
.hud-note-menu-svg{width:14px;height:14px;display:block}
.hud-note-menu-name{flex:none;max-width:none;white-space:nowrap}
.hud-note-menu-desc{flex:1 1 0;min-width:0;margin-left:auto;text-align:right;font-size:12px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hud-note-menu-drill{flex:none;display:none;align-items:center;gap:4px;color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:16px}
.hud-note-menu-item[data-active=true] .hud-note-menu-drill,.hud-note-menu-item:hover .hud-note-menu-drill{display:inline-flex}
.hud-note-menu-kbd{font:inherit;padding:0 4px;border-radius:4px;background:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent));font-size:10px;line-height:16px}
.hud-note-menu-chevron{font-size:12px;line-height:16px}
.hud-note-editorbox{position:relative;display:block;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent)}
.hud-note-editorbox>.hud-note-area{display:block;position:relative;z-index:1;color:transparent;background:transparent;caret-color:var(--dsw-alias-label-primary);overflow-y:auto;overflow-x:hidden;scrollbar-width:none;-ms-overflow-style:none}.hud-note-editorbox[data-composing=true]>.hud-note-mirror{visibility:hidden}.hud-note-editorbox[data-composing=true]>.hud-note-area{color:var(--dsw-alias-label-primary)}.hud-note-editorbox>.hud-note-area::-webkit-scrollbar{width:0;height:0;display:none}
.hud-note-editorbox>.hud-note-area::placeholder{color:var(--dsw-alias-label-tertiary)}
.hud-note-editorbox>.hud-note-area::selection{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 30%,transparent)}
.hud-note-mirror{position:absolute;inset:0;z-index:0;overflow:hidden;box-sizing:border-box;padding:8px 10px;border:1px solid transparent;border-radius:8px;font-size:13px;line-height:19px;font-family:inherit;white-space:pre-wrap;overflow-wrap:break-word;color:var(--dsw-alias-label-primary);pointer-events:none}
.hud-note-token{color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent);border-radius:4px;box-decoration-break:clone;-webkit-box-decoration-break:clone}
`;
				// v0.24.3：名称区「···」入口、悬停框内容与文件行更多按钮。
				// 名称区外层给 flex 尺寸，内层才是真正的横排：官方 HoverCard 会在锚点外再包一层
				// display:block 的 span，这层包裹由本文件自己提供，布局就不受官方内部样式影响。
				tag.textContent += `.hud-name-hover{flex:1 1 auto;min-width:0;display:block}.hud-name-row{display:flex;align-items:center;gap:2px;min-width:0;width:100%;box-sizing:border-box;padding:2px 6px;margin:-2px -6px;border-radius:6px;cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease)}.hud-name-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-name-row .hud-more-btn{margin-left:auto}.hud-name-row>.hud-workspace-name,.hud-name-row>.hud-session-name{padding:0;margin:0;border-radius:0;cursor:pointer}.hud-name-row>.hud-module-title,.hud-name-row>.hud-session-name{flex:0 1 auto;min-width:0}.hud-more-btn{flex:none;width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-tertiary);cursor:pointer}.hud-name-row .hud-more-btn{opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-name-row:hover .hud-more-btn,.hud-name-row:focus-within .hud-more-btn,.hud-name-row .hud-more-btn:focus-visible{opacity:1;visibility:visible}.hud-more-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}.hud-more-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-more-btn .hud-icon{color:inherit}.hud-hovercard{display:flex;flex-direction:column;gap:8px}.hud-hovercard-title{font-size:14px;line-height:20px;color:var(--dsw-alias-label-primary);overflow-wrap:break-word}.hud-hovercard-path{font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary);word-break:break-all}.hud-hovercard-time{font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary)}.hud-hovercard-status{display:flex;align-items:center;gap:8px;font-size:12px;line-height:20px;color:var(--dsw-alias-label-tertiary)}@media(hover:none){.hud-more-btn{opacity:1;visibility:visible}}`;
				// 本轮：分页区上方的「查看全部」入口（灰色居中文字按钮，视觉族与待办「展开已完成待办」一致）、
				// MCP 全量弹窗的滚动容器，以及可禁用数字步进器的置灰样式。
				tag.textContent += `.hud-list-more-center{text-align:center}.hud-mcp-popup-body{overflow-y:auto;overscroll-behavior:contain;max-height:min(60vh,560px);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}.hud-number-stepper[data-disabled=true]{opacity:.55}.hud-number-stepper[data-disabled=true] .hud-number-input{cursor:not-allowed}.hud-number-input:disabled{opacity:.5;cursor:not-allowed}.hud-mcp-icon{flex:none;width:28px;height:28px;border-radius:8px;object-fit:contain;box-sizing:border-box}.hud-mcp-icon[data-empty=true]{display:inline-flex;align-items:center;justify-content:center}.hud-mcp-name{display:flex;align-items:center;gap:6px;min-width:0}.hud-mcp-name-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-mcp-failed{flex:none;border-radius:999px;padding:0 7px;font-size:11px;line-height:17px;font-weight:400;color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent)}.hud-mcp-gear{margin-left:0;color:var(--dsw-alias-label-secondary)}.hud-mcp-gear:hover:not(:disabled){color:var(--dsw-alias-label-primary)}`;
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
				return react.createElement("div", { className: "hud-toasts", "aria-live": "polite" },
					state.toasts.map((item) => react.createElement("div", { className: "hud-toast", "data-kind": item.kind, key: item.id }, item.message)));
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
				const headProps = { className: "hud-module-head", "data-fold": foldable ? fold : false };
				if (foldable && props.onToggle) headProps.onClick = () => props.onToggle();
				return react.createElement("div", headProps,
					react.createElement(Icon, { name: props.icon }),
					react.createElement("span", { className: "hud-module-title" }, props.title),
					props.extra === undefined ? null : props.extra,
					// v0.23.3：countPending 为 true 时计数标签用黄色（插件模块有待更新插件时）。
					props.countText === undefined || props.countText === null ? null : react.createElement("span", {
						className: props.pill === false ? "hud-module-count" : "hud-module-count hud-module-pill",
						"data-pending": props.countPending === true ? "true" : undefined,
					}, props.countText),
					foldable ? react.createElement("button", {
						type: "button",
						className: "hud-module-fold",
						"data-fold": fold,
						"aria-label": t(fold ? "expandModule" : "collapseModule"),
						onClick: (event) => { event.stopPropagation(); props.onToggle?.(); },
					}, react.createElement(FoldChevron)) : null);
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
				// v0.22.0：「产物」模块设置（最大展示数量 + 监控格式）；旧宿主没有该段时保持默认。
				const [outputsSettings, setOutputsSettings] = react.useState(() => (seed === null || seed.outputs === undefined ? defaultOutputSettings() : normalizeOutputSettings(seed.outputs)));
				// v0.23.1：「插件」模块设置（列表分页展示）；旧宿主没有该段时保持默认。
				const [pluginsSettings, setPluginsSettings] = react.useState(() => (seed === null || seed.plugins === undefined ? defaultPluginsSettings() : normalizePluginsSettings(seed.plugins)));
				// v0.23.3：「MCP」模块设置（列表分页展示）；旧宿主没有该段时保持默认。
				const [mcpSettings, setMcpSettings] = react.useState(() => (seed === null || seed.mcp === undefined ? defaultMcpSettings() : normalizeMcpSettings(seed.mcp)));
				const latestRef = react.useRef(seedModules);
				const usageRef = react.useRef(seedUsage);
				const contextRef = react.useRef(seed === null ? null : normalizeContextSettings(seed.context));
				const orderRef = react.useRef(seed === null ? null : normalizeModuleOrder(seed.order));
				const pinnedRef = react.useRef(seed === null ? "" : pinnedOfSettings(seed));
				const panelRef = react.useRef({ ...panelPrefs });
				const noteRef = react.useRef(noteSettings);
				const gitRef = react.useRef(gitSettings);
				const outputsRef = react.useRef(outputsSettings);
				const pluginsRef = react.useRef(pluginsSettings);
				const mcpRef = react.useRef(mcpSettings);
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
						// v0.22.0：「产物」设置——同样只在宿主返回该段时更新。
						if (body.outputs !== undefined && body.outputs !== null) {
							const nextOutputs = normalizeOutputSettings(body.outputs);
							outputsRef.current = nextOutputs;
							setOutputsSettings(nextOutputs);
						}
						// v0.23.1：「插件」设置——同样只在宿主返回该段时更新。
						if (body.plugins !== undefined && body.plugins !== null) {
							const nextPlugins = normalizePluginsSettings(body.plugins);
							pluginsRef.current = nextPlugins;
							setPluginsSettings(nextPlugins);
						}
						// v0.23.3：「MCP」设置——同样只在宿主返回该段时更新。
						if (body.mcp !== undefined && body.mcp !== null) {
							const nextMcp = normalizeMcpSettings(body.mcp);
							mcpRef.current = nextMcp;
							setMcpSettings(nextMcp);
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
				const save = react.useCallback((nextModules, nextUsage, nextOrder, nextContext, nextPanel, nextNote, nextGit, nextPinned, nextOutputs, nextPlugins, nextMcp) => {
					// 设置按确认顺序串行写入，避免连续确认时旧请求后完成并覆盖新值。
					const operation = saveQueueRef.current
						.catch(() => undefined)
						.then(() => call("settings", { modules: nextModules, usage: nextUsage, context: nextContext, order: nextOrder, panel: nextPanel, note: nextNote, git: nextGit, pinned: nextPinned, outputs: nextOutputs, plugins: nextPlugins, mcp: nextMcp }));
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
				const updateSettings = react.useCallback((modulesPatch, usagePatch, orderPatch, contextPatch, panelPatch, notePatch, gitPatch, pinnedPatch, outputsPatch, pluginsPatch, mcpPatch) => {
					const nextModules = { ...(latestRef.current ?? defaultModules()), ...modulesPatch };
					const nextUsage = acceptUsageDisplay({ ...(usageRef.current ?? defaultUsageDisplay()), ...usagePatch }) ?? defaultUsageDisplay();
					const nextOrder = orderPatch === undefined ? (orderRef.current ?? defaultModuleOrder()) : normalizeModuleOrder(orderPatch);
					const nextContext = contextPatch === undefined ? (contextRef.current ?? defaultContextSettings()) : normalizeContextSettings(contextPatch);
					const nextPanel = normalizePanelSettings(panelPatch === undefined ? panelRef.current : { ...panelRef.current, ...panelPatch });
					const nextNote = normalizeNoteSettings(notePatch === undefined ? noteRef.current : { ...noteRef.current, ...notePatch });
					const nextGit = normalizeGitSettings(gitPatch === undefined ? gitRef.current : { ...gitRef.current, ...gitPatch });
					// v0.22.0：「产物」设置整包收敛（maxCount + extensions 必须同时合法）。
					const nextOutputs = normalizeOutputSettings(outputsPatch === undefined ? outputsRef.current : outputsPatch);
					// v0.23.1：「插件」设置整包收敛（paged 布尔）。
					const nextPlugins = normalizePluginsSettings(pluginsPatch === undefined ? pluginsRef.current : pluginsPatch);
					// v0.23.3：「MCP」设置整包收敛（paged 布尔）。
					const nextMcp = normalizeMcpSettings(mcpPatch === undefined ? mcpRef.current : mcpPatch);
					const nextPinned = pinnedPatch === undefined ? pinnedRef.current : normalizePinned(pinnedPatch);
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
					outputsRef.current = nextOutputs;
					pluginsRef.current = nextPlugins;
					mcpRef.current = nextMcp;
					pinnedRef.current = nextPinned;
					setModules(nextModules);
					setUsageDisp(nextUsage);
					setContextSettings(nextContext);
					setOrder(nextOrder);
					setPanelSettings(nextPanel);
					setNoteSettings(nextNote);
					setGitSettings(nextGit);
					setOutputsSettings(nextOutputs);
					setPluginsSettings(nextPlugins);
					setMcpSettings(nextMcp);
					setPinned(nextPinned);
					const operation = save(nextModules, nextUsage, nextOrder, nextContext, nextPanel, nextNote, nextGit, nextPinned, nextOutputs, nextPlugins, nextMcp);
					// 旧宿主不认识 panel：提示一次「重启后生效」，其余设置照常保存。
					operation.then((body) => {
						// 写入成功：刷新「最近一次成功快照」，面板重挂时首帧即为最新值。
						rememberSettingsBody(body);
						// v0.21.0：旧宿主同样不认识 note.popupEdit；一并提示「重启后生效」。
						// v0.22.0：产物上限/格式改动后立即重拉一次产物列表，不必等下一轮 5s 轮询。
						if (body !== null && body !== undefined && body.ok === true) notifyOutputsChanged();
						const hostOutdated = body !== null && body !== undefined && body.ok === true
							&& (body.panel === undefined || body.note?.popupEdit === undefined || body.git?.view === undefined || body.outputs === undefined || body.mcp === undefined);
						if (hostOutdated) toast(t("settingsHostOutdated"), "warn");
					}).catch(() => undefined);
					return operation;
				}, [save]);
				// v0.21.2：第九项是置顶模块键（空字符串 = 未置顶）。
				// v0.23.3：第十二项是「MCP」模块设置。
				return [modules, usageDisp, updateSettings, order, contextSettings, panelSettings, noteSettings, gitSettings, pinned, outputsSettings, pluginsSettings, mcpSettings];
			}

			// —— 会话模块（不可折叠；右上角设置按钮）——
			const MODULE_LABELS = {
				context: () => t("contextModule"),
				git: () => t("gitModule"),
				outputs: () => t("outputsModule"),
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

			// —— v0.18.2：设置项控件 ——
			// 右栏的启停项改用 DSH 官方 Switch（36×20 轨道 + 16px 圆点，开=brand-primary /
			// 关=border-l3），「左侧/右侧」用官方 SegmentedControl；两者都来自客户端 seed 模块
			// @deepseek-ai/dsh-client-ui-primitives，缺失时回退到同几何、同 token 的本地实现。
			function officialControl(name) {
				if (primitives === null || primitives === undefined) return null;
				const component = primitives[name];
				return component === null || component === undefined ? null : component;
			}

			// —— v0.24.3：复用官方的悬停气泡（Tooltip）与名称悬停框（HoverCard） ——
			// 两者都来自 seed 模块 @deepseek-ai/dsh-client-ui-primitives；旧版本没有这两个组件时
			// 直接渲染锚点本身，交互退回系统原生 title，不额外造一套外观。
			/**
			 * 官方悬停气泡封装。
			 * @param props.children 单个锚点元素（官方组件会 cloneElement 注入指针事件与 ref）。
			 * @param props.label 气泡文案；为空时不渲染气泡。
			 * @param props.delayMs 悬停停留多久后出现，默认 200ms（与需求一致，官方左边栏用 500~800ms）。
			 */
			function HudTooltip(props) {
				const child = props.children ?? null;
				const Official = officialControl("Tooltip");
				const label = props.label === null || props.label === undefined ? "" : String(props.label);
				if (Official === null || child === null || label === "") return child;
				return react.createElement(Official, {
					label,
					side: props.side ?? "bottom",
					align: props.align ?? "end",
					delayMs: Number.isFinite(props.delayMs) ? props.delayMs : 200,
					// 面板在浮层里，气泡必须 portal 到 body 才不会被裁剪。
					portal: true,
					disabled: props.disabled === true,
				}, child);
			}
			/**
			 * 官方名称悬停框封装。
			 * @param props.anchor 悬停锚点（官方会在外面包一层 span，定位用 CSS 锚点定位）。
			 * @param props.content 悬停框内容。
			 * @param props.openDelayMs 停留多久后出现，默认 200ms（需求指定）。
			 */
			function HudHoverCard(props) {
				const anchor = props.anchor ?? null;
				const Official = officialControl("HoverCard");
				if (Official === null || anchor === null) return anchor;
				// v0.24.3：气泡固定落在面板外侧——面板停右时出现在面板左边，停左时出现在面板右边。
				// gap 由 useHoverCardLayout 实测「名称区到面板外沿」的距离，保证气泡不压在面板边框上。
				const side = props.side === "start" || props.side === "end"
					? props.side
					: (getPanelSide() === "left" ? "end" : "start");
				return react.createElement(Official, {
					anchor,
					content: props.content,
					openDelayMs: Number.isFinite(props.openDelayMs) ? props.openDelayMs : 200,
					disabled: props.disabled === true,
					// v0.25.1：使用主题表面，浅色主题下为白底黑字；旧宿主不认此参数时仍走官方深色默认。
					surface: "theme",
					// 菜单打开时让位，避免菜单与悬停框叠在一起。
					grouped: false,
					side,
					gap: Number.isFinite(props.gap) ? props.gap : HUD_HOVERCARD_GAP,
				});
			}
			/**
			 * 计算官方名称悬停框的展开方向与横向间距（纯函数）。
			 * 面板停右时卡片向左（start），面板停左时卡片向右（end）；gap 从名称区边缘跨到面板外沿，
			 * 因此卡片始终停在面板外侧，而不是压在面板内容上。
			 * @param {"left"|"right"} panelSide HUD 面板所在侧。
			 * @param {{left:number,right:number}} areaRect 名称区矩形。
			 * @param {{left:number,right:number}} panelRect HUD 面板矩形。
			 * @returns {{side:"start"|"end", gap:number}} 传给官方 HoverCard 的定位参数。
			 */
			function hudHoverCardLayout(panelSide, areaRect, panelRect) {
				const distance = panelSide === "left" ? panelRect.right - areaRect.right : areaRect.left - panelRect.left;
				return {
					side: panelSide === "left" ? "end" : "start",
					gap: Math.max(HUD_HOVERCARD_GAP, Math.round(distance) + HUD_HOVERCARD_GAP),
				};
			}
			/**
			 * v0.24.3 / v0.25.1：实测名称区到面板外沿的距离与当前面板侧位。
			 * 面板切换到左侧时也必须立即换方向并重算 gap，因此监听面板设置、HUD 状态、侧栏与窗口尺寸；
			 * 同时用 ResizeObserver 跟随面板自身宽度变化。
			 * @param ref 名称区外层容器的 ref。
			 * @returns {{side:"start"|"end", gap:number}} 给官方 HoverCard 的定位参数。
			 */
			function useHoverCardLayout(ref) {
				const [layout, setLayout] = react.useState(() => ({
					side: getPanelSide() === "left" ? "end" : "start",
					gap: HUD_HOVERCARD_GAP,
				}));
				useLayoutEffect(() => {
					let panelNode = null;
					let observer = null;
					const measure = () => {
						const el = ref.current;
						if (el === null || el === undefined || typeof el.getBoundingClientRect !== "function") return;
						if (typeof document === "undefined" || typeof document.querySelector !== "function") return;
						const panel = document.querySelector(".hud-panel");
						if (panel === null || panel === undefined || typeof panel.getBoundingClientRect !== "function") return;
						panelNode = panel;
						const next = hudHoverCardLayout(getPanelSide(), el.getBoundingClientRect(), panel.getBoundingClientRect());
						if (!Number.isFinite(next.gap)) return;
						setLayout((prev) => (prev.side === next.side && prev.gap === next.gap ? prev : next));
					};
					measure();
					// 面板位置/宽度变化（侧位切换、侧栏开合、窗口缩放、浮层切换）后重新测量。
					const stopHud = subscribeHud(() => { measure(); });
					const stopSidebar = subscribeSidebar(() => { measure(); });
					const stopPanelPrefs = subscribePanelPrefs(() => { measure(); });
					if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("resize", measure);
					if (typeof ResizeObserver !== "undefined") {
						const currentPanel = ref.current?.closest?.(".hud-panel") ?? panelNode;
						if (currentPanel !== null && currentPanel !== undefined) {
							observer = new ResizeObserver(() => { measure(); });
							observer.observe(currentPanel);
						}
					}
					return () => {
						stopHud();
						stopSidebar();
						stopPanelPrefs();
						observer?.disconnect();
						if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("resize", measure);
					};
				}, []);
				return layout;
			}
			/**
			 * v0.25.1：计划、产物、变更文件与文件夹共用的悬停信息卡内容。
			 * 标题、绝对路径、时间、状态分块渲染为独立行（行数由传入信息决定）。
			 * @param {{title:string,path?:string,timeText?:string,statuses?:Array<{label:string,kind:string}>}} info
			 * @returns 使用名称悬停框同一套 .hud-hovercard 排版的内容节点。
			 */
			function hudHoverCardContent(info) {
				const title = info?.title ?? "";
				const path = typeof info?.path === "string" ? info.path : "";
				const timeText = typeof info?.timeText === "string" ? info.timeText : "";
				const statuses = Array.isArray(info?.statuses) ? info.statuses : [];
				return react.createElement("div", { className: "hud-hovercard" },
					react.createElement("div", { className: "hud-hovercard-title" }, title),
					path === "" ? null : react.createElement("div", { className: "hud-hovercard-path" }, path),
					timeText === "" ? null : react.createElement("div", { className: "hud-hovercard-time" }, timeText),
					statuses.length === 0 ? null : react.createElement("div", { className: "hud-hovercard-status" },
						statuses.map((status) => react.createElement("span", {
							key: `${status.kind}:${status.label}`,
							className: "hud-chip",
							"data-kind": status.kind,
						}, status.label))));
			}
			/**
			 * 官方相对时间分桶（刚刚 / N 分钟 / N 小时 / N 天 / N 个月 / N 年）。
			 * primitive 缺失时用同规则的本地实现，保证旧宿主上的文案一致。
			 */
			function hudRelativeTime(at, now) {
				const shared = officialControl("relativeTime");
				if (typeof shared === "function") return shared(at, now);
				const stamp = Number(at);
				if (!Number.isFinite(stamp)) return { unit: "now", n: 0 };
				const MINUTE = 60000;
				const HOUR = 3600000;
				const DAY = 86400000;
				const diff = Math.max(0, Number(now) - stamp);
				if (diff < MINUTE) return { unit: "now", n: 0 };
				if (diff < HOUR) return { unit: "minutes", n: Math.floor(diff / MINUTE) };
				if (diff < DAY) return { unit: "hours", n: Math.floor(diff / HOUR) };
				if (diff < 30 * DAY) return { unit: "days", n: Math.floor(diff / DAY) };
				if (diff < 365 * DAY) return { unit: "months", n: Math.floor(diff / (30 * DAY)) };
				return { unit: "years", n: Math.floor(diff / (365 * DAY)) };
			}
			/** v0.24.3：时间戳解析（毫秒数或 ISO 字符串）；取不到返回 null，调用方据此省略整行。 */
			function hudStampValue(stamp) {
				if (typeof stamp === "number") return Number.isFinite(stamp) ? stamp : null;
				if (typeof stamp === "string" && stamp !== "") {
					const parsed = Date.parse(stamp);
					return Number.isFinite(parsed) ? parsed : null;
				}
				return null;
			}

			/** 悬停框的相对时间文案：「刚刚」不带前缀，其余走「{time}前」。 */
			function hudAgoLabel(stamp) {
				// 先拦掉 null / 空串：Number(null) 是 0，会算成 1970 年的假相对时间。
				const value = hudStampValue(stamp);
				if (value === null) return null;
				const bucket = hudRelativeTime(value, Date.now());
				if (bucket.unit === "now") return t("timeNow");
				const map = {
					minutes: "timeMinutes",
					hours: "timeHours",
					days: "timeDays",
					months: "timeMonths",
					years: "timeYears",
				};
				const key = map[bucket.unit];
				if (key === undefined) return null;
				return interpolate(t("hoverTimeAgo"), { time: interpolate(t(key), { n: bucket.n }) });
			}
			/** 工作区创建时间文案（官方同款：2026年9月10日 20:20）。 */
			function hudCreatedLabel(stamp) {
				// 同上：null / undefined / 空串一律视为「没有创建时间」，交给调用方省略该行。
				const value = hudStampValue(stamp);
				if (value === null) return null;
				const date = new Date(value);
				if (Number.isNaN(date.getTime())) return null;
				const pad2 = (n) => String(n).padStart(2, "0");
				const ymd = interpolate(t("dateYmd"), { y: date.getFullYear(), m: date.getMonth() + 1, d: date.getDate() });
				return interpolate(t("hoverCreatedAt"), { time: `${ymd} ${pad2(date.getHours())}:${pad2(date.getMinutes())}` });
			}
			/** 官方状态点；缺失时回退成同色 8px 圆点。 */
			function HudStateDot(props) {
				const Official = officialControl("StateDot");
				if (Official !== null) return react.createElement(Official, { state: props.state });
				const tones = {
					done: "var(--dsw-alias-state-success-primary)",
					warning: "var(--dsw-alias-state-warn-primary)",
					ongoing: "var(--dsw-alias-state-business-primary)",
					error: "var(--dsw-alias-state-error-primary)",
					idle: "var(--dsw-alias-label-tertiary)",
				};
				return react.createElement("span", {
					"aria-hidden": "true",
					style: {
						flex: "none",
						width: "8px",
						height: "8px",
						borderRadius: "50%",
						background: tones[props.state] ?? tones.idle,
					},
				});
			}
			/** 官方「更多」图标；缺失时退回「···」文本。 */
			function moreIcon(size) {
				const Official = officialIcon("IconEllipsisOutlineRegular");
				if (Official !== null) return react.createElement(Official, { size: size ?? 14 });
				return react.createElement("span", { "aria-hidden": "true", style: { fontSize: "13px", lineHeight: 1 } }, "\u00b7\u00b7\u00b7");
			}
			/** 「···」按钮的菜单锚点：把点击事件换算成菜单坐标（优先按钮自身矩形）。 */
			function anchorEventFrom(element, original) {
				if (original !== null && original !== undefined) {
					original.preventDefault?.();
					original.stopPropagation?.();
				}
				return {
					currentTarget: element ?? null,
					preventDefault() {},
					stopPropagation() {},
				};
			}

			/** 启停开关：官方 Switch 的受控封装（disabled 时不触发 onChange）。 */
			function HudSwitch(props) {
				const Official = officialControl("Switch");
				const disabled = props.disabled === true;
				// 官方组件的回调只给新值；这里统一拦掉禁用态的误触，并把 Promise 透传出去供调用方等待。
				const change = (next) => { if (!disabled) return props.onChange(next === true); };
				if (Official !== null) {
					return react.createElement(Official, {
						checked: props.checked === true,
						disabled,
						label: props.label,
						title: props.title,
						onChange: change,
					});
				}
				const own = {
					role: "switch",
					"aria-checked": props.checked === true,
					"aria-label": props.label,
					disabled,
					className: "hud-official-switch",
					onClick: () => change(props.checked !== true),
				};
				if (props.title !== undefined) own.title = props.title;
				return react.createElement("button", own,
					react.createElement("span", { className: "hud-official-switch-thumb" }));
			}
			/**
			 * 数字步进器（v0.20.0）：「− / 数值 / +」，范围可配；数字可直接键盘输入，
			 * 失焦或回车时收敛到区间内。用于 HUD 设置的「便笺条数上限」。
			 */
			function HudNumberStepper(props) {
				const min = typeof props.min === "number" ? props.min : 1;
				const max = typeof props.max === "number" ? props.max : 99;
				const value = Math.min(max, Math.max(min, Math.round(Number(props.value) || min)));
				const [draft, setDraft] = react.useState(String(value));
				react.useEffect(() => { setDraft(String(value)); }, [value]);
				// 本轮：支持整体禁用（例如未开启分页时「每页最大展示数量」不生效）。
				const disabled = props.disabled === true;
				const commit = (raw) => {
					if (disabled) return;
					const parsed = Math.round(Number(raw));
					const next = Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : value;
					setDraft(String(next));
					props.onChange?.(next);
				};
				const step = (delta) => {
					if (disabled) return;
					const next = Math.min(max, Math.max(min, value + delta));
					setDraft(String(next));
					props.onChange?.(next);
				};
				return react.createElement("div", { className: "hud-number-stepper", "data-disabled": disabled },
					react.createElement("button", {
						type: "button",
						className: "hud-number-step",
						disabled: disabled || value <= min,
						"aria-label": props.label === undefined ? undefined : `${props.label} -`,
						onClick: () => step(-1),
					}, "\u2212"),
					react.createElement("input", {
						...IME_INPUT_PROPS,
						className: "hud-number-input",
						type: "number",
						min,
						max,
						step: 1,
						value: draft,
						"aria-label": props.label,
						disabled,
						onChange: (event) => { if (disabled) return; setDraft(event.target.value); },
						onBlur: (event) => commit(event.target.value),
						onKeyDown: (event) => {
							if (isImeComposing(event)) return;
							if (event.key !== "Enter") return;
							event.preventDefault();
							commit(event.currentTarget.value);
						},
					}),
					react.createElement("button", {
						type: "button",
						className: "hud-number-step",
						disabled: disabled || value >= max,
						"aria-label": props.label === undefined ? undefined : `${props.label} +`,
						onClick: () => step(1),
					}, "+"));
			}

			/**
			 * 标签输入框（v0.22.0）：「产物」模块的监控文件格式。
			 * 输入文本在回车 / 逗号 / 失焦时提交：去空白、去前导点、转小写；
			 * 支持粘贴「PNG, jpg」一次生成多个标签。重复、超限、含非法字符时只 toast 提示、不写入。
			 */
			function HudTagInput(props) {
				const value = Array.isArray(props.value) ? props.value : [];
				const max = typeof props.max === "number" ? props.max : OUTPUT_EXT_MAX_TAGS;
				const maxLength = typeof props.maxLength === "number" ? props.maxLength : OUTPUT_EXT_MAX_LENGTH;
				const [text, setText] = react.useState("");
				/** 提交当前输入框内容；返回是否有新增标签。 */
				const commit = (raw) => {
					const pieces = String(raw ?? "").split(/[,，]/u).map((piece) => piece.trim()).filter((piece) => piece !== "");
					setText("");
					if (pieces.length === 0) return;
					const next = [...value];
					let invalid = false;
					let overflow = false;
					for (const piece of pieces) {
						const extension = normalizeOutputExtension(piece);
						if (extension === "") { invalid = true; continue; }
						if (next.includes(extension)) {
							// 单个输入重复提示「已在列表中」；批量粘贴时静默去重更不打扰。
							if (pieces.length === 1) toast(interpolate(t("settingsOutputsExtDuplicated"), { ext: extension }));
							continue;
						}
						if (next.length >= max) { overflow = true; break; }
						next.push(extension);
					}
					if (invalid) toast(interpolate(t("settingsOutputsExtInvalid"), { max: maxLength }), "warn");
					if (overflow) toast(interpolate(t("settingsOutputsExtMaxReached"), { max }), "warn");
					if (next.length !== value.length) props.onChange?.(next);
				};
				/** 删除指定标签。 */
				const remove = (extension) => {
					props.onChange?.(value.filter((item) => item !== extension));
				};
				return react.createElement("div", { className: "hud-tag-input" },
					react.createElement("div", { className: "hud-tag-list" },
						value.map((extension) => react.createElement("span", { key: extension, className: "hud-tag" },
							extension,
							react.createElement("button", {
								type: "button",
								className: "hud-tag-remove",
								"aria-label": interpolate(t("settingsOutputsExtRemove"), { ext: extension }),
								title: interpolate(t("settingsOutputsExtRemove"), { ext: extension }),
								onClick: () => remove(extension),
							}, "\u00D7")))),
					react.createElement("div", { className: "hud-tag-row" },
						react.createElement("input", {
							...IME_INPUT_PROPS,
							className: "hud-tag-field",
							type: "text",
							value: text,
							placeholder: t("settingsOutputsExtPlaceholder"),
							"aria-label": props.label,
							onChange: (event) => setText(event.target.value),
							onBlur: (event) => commit(event.target.value),
							onKeyDown: (event) => {
								if (isImeComposing(event)) return;
								// 回车或逗号提交；逗号提前拦下，避免真的落进输入框。
								if (event.key !== "Enter" && event.key !== "," && event.key !== "，") return;
								event.preventDefault();
								commit(event.currentTarget.value);
							},
						}),
						react.createElement("button", {
							type: "button",
							className: "hud-tag-reset",
							disabled: props.resetDisabled === true,
							title: t("settingsOutputsExtReset"),
							"aria-label": t("settingsOutputsExtReset"),
							onClick: () => {
								setText("");
								props.onReset?.();
							},
						}, t("settingsReset"))));
			}

			/** 二选一分段控件：官方 SegmentedControl（左侧/右侧），缺失时回退到等价的本地实现。 */
			function HudSegmented(props) {
				const Official = officialControl("SegmentedControl");
				if (Official !== null) {
					return react.createElement(Official, {
						id: props.id,
						label: props.label,
						value: props.value,
						options: props.options,
						onChange: props.onChange,
					});
				}
				return react.createElement("div", { className: "hud-seg", role: "group", "aria-label": props.label },
					props.options.map((option) => react.createElement("button", {
						key: option.value,
						type: "button",
						role: "radio",
						"aria-checked": option.value === props.value,
						"data-on": option.value === props.value,
						className: "hud-seg-item",
						disabled: option.disabled === true,
						onClick: () => { if (option.value !== props.value) props.onChange(option.value); },
					}, option.label)));
			}
			// —— v0.21.0：设置项下拉菜单（「用量模块折叠后展示信息」） ——
			// 尺寸估算与 DSH 官方 Menu 的实测值一致：列表内边距 4px、条目 34px、宽度 180–320px。
			const HUD_SELECT_WIDTH_MIN = 180;
			const HUD_SELECT_WIDTH_MAX = 320;
			const HUD_SELECT_ITEM_HEIGHT = 34;
			const HUD_SELECT_PADDING = 4;
			// 官方 IconChevronDownOutline14 / IconCheckOutline14 的路径；
			// 官方原语缺失（旧 DSH 或测试环境）时内联渲染同一图形。
			const HUD_CHEVRON_PATH = "M11.8486 5.5L11.4238 5.92383L8.69727 8.65137C8.44157 8.90706 8.21562 9.13382 8.01172 9.29785C7.79912 9.46883 7.55595 9.61756 7.25 9.66602C7.08435 9.69222 6.91565 9.69222 6.75 9.66602C6.44405 9.61756 6.20088 9.46883 5.98828 9.29785C5.78438 9.13382 5.55843 8.90706 5.30273 8.65137L2.57617 5.92383L2.15137 5.5L3 4.65137L3.42383 5.07617L6.15137 7.80273C6.42595 8.07732 6.59876 8.24849 6.74023 8.3623C6.87291 8.46904 6.92272 8.47813 6.9375 8.48047C6.97895 8.48703 7.02105 8.48703 7.0625 8.48047C7.07728 8.47813 7.12709 8.46904 7.25977 8.3623C7.40124 8.24849 7.57405 8.07732 7.84863 7.80273L10.5762 5.07617L11 4.65137L11.8486 5.5Z";
			const HUD_CHECK_PATH = "M11.5635 4.58984L7.61426 9.07715C7.35154 9.37561 7.11346 9.64812 6.89453 9.84668C6.66593 10.054 6.38519 10.2506 6.01465 10.3164C5.82079 10.3508 5.62207 10.3529 5.42773 10.3213C5.0561 10.2609 4.77266 10.0674 4.54102 9.86328C4.31926 9.66791 4.07752 9.39911 3.81055 9.10449L2.44531 7.59863L3.55664 6.59082L4.92188 8.09766C5.21256 8.41844 5.38878 8.61191 5.53223 8.73828C5.61022 8.80699 5.65253 8.83192 5.66895 8.83984C5.69648 8.84429 5.72449 8.84467 5.75195 8.83984C5.72657 8.84451 5.75564 8.85422 5.88672 8.73535C6.02833 8.60692 6.20225 8.41088 6.48828 8.08594L10.4385 3.59961L11.5635 4.58984Z";

			/** 菜单宽度：至少 180px，随触发器宽度增长并封顶 320px（官方 Menu 的 min/max 规则）。 */
			function hudSelectMenuWidth(triggerWidth) {
				const width = Number(triggerWidth) || 0;
				const target = width > 0 ? width : HUD_SELECT_WIDTH_MIN;
				return Math.max(HUD_SELECT_WIDTH_MIN, Math.min(HUD_SELECT_WIDTH_MAX, Math.round(target)));
			}

			/**
			 * 下拉菜单落点：与触发器右缘对齐（官方 align="end"）、下方 4px；
			 * 底部放不下时翻到触发器上方，四周留 8px 并夹取到视口内。
			 * 纯函数，便于在无 DOM 的测试环境断言。
			 * @param rect 触发器矩形（可为 null）。
			 * @param optionCount 选项数量（用于估算高度）。
			 * @param menuWidth 菜单宽度。
			 * @returns {{ left: number, top: number, width: number, height: number }}
			 */
			function selectMenuPlacement(rect, optionCount, menuWidth) {
				const { width: viewportWidth, height: viewportHeight } = viewportSize();
				const width = Number.isFinite(menuWidth) && menuWidth > 0 ? menuWidth : HUD_SELECT_WIDTH_MIN;
				const height = HUD_SELECT_PADDING * 2 + Math.max(1, Number(optionCount) || 0) * HUD_SELECT_ITEM_HEIGHT;
				const anchor = rect !== null && rect !== undefined ? rect : null;
				let left = anchor === null ? HUD_MENU_MARGIN : Number(anchor.right) - width;
				let top = anchor === null ? HUD_MENU_MARGIN : Number(anchor.bottom) + 4;
				if (anchor !== null && viewportHeight > 0 && top + height > viewportHeight - HUD_MENU_MARGIN) {
					top = Math.max(HUD_MENU_MARGIN, Number(anchor.top) - height - 4);
				}
				if (viewportWidth > 0) left = Math.max(HUD_MENU_MARGIN, Math.min(left, viewportWidth - width - HUD_MENU_MARGIN));
				if (viewportHeight > 0) top = Math.max(HUD_MENU_MARGIN, Math.min(top, viewportHeight - height - HUD_MENU_MARGIN));
				return { left, top, width, height };
			}

			/** 下拉菜单图标：优先官方图标（与语言选择器完全一致），缺失时内联同路径 SVG。 */
			function HudSelectGlyph(props) {
				const size = Number(props.size) || 14;
				const official = officialIcon(props.kind === "check" ? "IconCheckOutline14" : "IconChevronDownOutline14");
				if (official !== null) return react.createElement(official, { size, className: props.className });
				return react.createElement("svg", {
					width: size,
					height: size,
					viewBox: "0 0 14 14",
					fill: "none",
					xmlns: "http://www.w3.org/2000/svg",
					className: props.className,
					"aria-hidden": "true",
				}, react.createElement("path", { d: props.kind === "check" ? HUD_CHECK_PATH : HUD_CHEVRON_PATH, fill: "currentColor" }));
			}

			/**
			 * v0.21.0：官方样式的设置项下拉菜单（纯本地实现）。
			 * 不用 DSH 官方 Menu：它的 portal 浮层 z-index 只有 1100，会被 HUD 设置弹窗
			 * （z-index 2147483001）遮住，表现为点击没反应；这里用同几何、同 token 的本地浮层，
			 * 层级、外部点击、键盘导航与选中对勾全部由本插件控制。
			 * @param props value / options（[{ value, label, disabled }]）/ onChange / label。
			 */
			function HudSelect(props) {
				const options = (Array.isArray(props.options) ? props.options : []).map((option) => ({
					value: String(option.value),
					label: String(option.label ?? option.value),
					disabled: option.disabled === true,
				}));
				const current = options.find((option) => option.value === props.value) ?? null;
				const currentLabel = current === null ? "" : current.label;
				const [open, setOpen] = react.useState(false);
				const [anchorRect, setAnchorRect] = react.useState(null);
				const rootRef = react.useRef(null);
				const triggerRef = react.useRef(null);
				const menuRef = react.useRef(null);
				const itemRefs = react.useRef([]);
				const choose = (next) => {
					setOpen(false);
					if (next !== props.value) props.onChange?.(next);
				};
				/** 打开菜单：记录触发器矩形用于右对齐定位；已打开时再次点击为收起。 */
				const openMenu = (event) => {
					if (open) { setOpen(false); return; }
					const node = triggerRef.current ?? event?.currentTarget ?? null;
					const box = node !== null && node !== undefined && typeof node.getBoundingClientRect === "function" ? node.getBoundingClientRect() : null;
					setAnchorRect(box === null ? null : { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width });
					setOpen(true);
				};
				// Esc 在 document 捕获阶段关闭下拉并阻止冒泡：设置弹窗的 Esc 只用于关闭弹窗，不能连带触发。
				react.useEffect(() => {
					if (!open) return undefined;
					const onKeyDown = (event) => {
						if (isImeComposing(event)) return;
						if (event.key !== "Escape") return;
						event.preventDefault?.();
						event.stopPropagation?.();
						setOpen(false);
					};
					globalThis.addEventListener?.("keydown", onKeyDown, true);
					return () => globalThis.removeEventListener?.("keydown", onKeyDown, true);
				}, [open]);
				// v0.21.0 修复：下拉菜单始终走本地实现（官方 Menu 的 portal 浮层 z-index 为 1100，
				// 会被 z-index 2147483001 的 HUD 设置弹窗遮住）；点击外侧、窗口滚动/缩放时收起。
				react.useEffect(() => {
					if (!open) return undefined;
					const onPointerDown = (event) => {
						const target = event?.target;
						if (rootRef.current?.contains?.(target) === true) return;
						if (menuRef.current?.contains?.(target) === true) return;
						setOpen(false);
					};
					const onScroll = (event) => {
						if (menuRef.current?.contains?.(event?.target) === true) return;
						setOpen(false);
					};
					const onResize = () => setOpen(false);
					document.addEventListener("pointerdown", onPointerDown, true);
					globalThis.addEventListener?.("scroll", onScroll, true);
					globalThis.addEventListener?.("resize", onResize);
					return () => {
						document.removeEventListener("pointerdown", onPointerDown, true);
						globalThis.removeEventListener?.("scroll", onScroll, true);
						globalThis.removeEventListener?.("resize", onResize);
					};
				}, [open]);
				// 打开后焦点落在当前选中项（不可用则第一个可用项），键盘可直接操作。
				react.useEffect(() => {
					if (!open) return;
					const items = Array.isArray(itemRefs.current) ? itemRefs.current : [];
					const selectedIndex = options.findIndex((option) => option.value === props.value && option.disabled !== true);
					const firstEnabled = options.findIndex((option) => option.disabled !== true);
					const target = selectedIndex >= 0 ? selectedIndex : firstEnabled;
					if (target >= 0) items[target]?.focus?.();
				}, [open]);
				const trigger = react.createElement("button", {
					ref: triggerRef,
					type: "button",
					className: "hud-select-trigger",
					"aria-haspopup": "menu",
					"aria-expanded": open,
					"aria-label": props.label,
					title: currentLabel,
					onClick: (event) => { event.preventDefault?.(); openMenu(event); },
					onKeyDown: (event) => {
						if (isImeComposing(event)) return;
						if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
						event.preventDefault?.();
						if (!open) openMenu(event);
					},
				},
					react.createElement("span", { className: "hud-select-label" }, currentLabel),
					react.createElement(HudSelectGlyph, { kind: "chevron", size: 14, className: "hud-select-chevron" }));
				const placement = selectMenuPlacement(anchorRect, options.length, hudSelectMenuWidth(anchorRect === null ? 0 : anchorRect.width));
				const moveFocus = (event) => {
					if (isImeComposing(event)) return;
					// Tab 把焦点交给下一个控件，同时收起菜单（不拦截默认的 Tab 行为）。
					if (event.key === "Tab") { setOpen(false); return; }
					const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
					if (!keys.includes(event.key)) return;
					const items = Array.isArray(itemRefs.current) ? itemRefs.current.filter((node) => node !== null && node !== undefined && node.disabled !== true) : [];
					if (items.length === 0) return;
					event.preventDefault?.();
					const focused = typeof document !== "undefined" ? document.activeElement : null;
					const index = items.indexOf(focused);
					let next = 0;
					if (event.key === "End") next = items.length - 1;
					else if (event.key === "ArrowDown") next = index < 0 ? 0 : (index + 1) % items.length;
					else if (event.key === "ArrowUp") next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
					items[next]?.focus?.();
				};
				const menu = open ? react.createElement("div", {
					ref: menuRef,
					className: "hud-select-menu",
					role: "menu",
					"aria-label": props.label,
					style: { left: placement.left, top: placement.top, width: placement.width },
					onKeyDown: moveFocus,
				}, options.map((option, index) => react.createElement("button", {
					key: option.value,
					ref: (node) => { itemRefs.current[index] = node ?? null; },
					type: "button",
					role: "menuitemradio",
					"aria-checked": option.value === props.value,
					"data-selected": option.value === props.value,
					className: "hud-select-item",
					disabled: option.disabled,
					onClick: () => { if (!option.disabled) choose(option.value); },
				},
					react.createElement("span", { className: "hud-select-item-label" }, option.label),
					option.value === props.value ? react.createElement(HudSelectGlyph, { kind: "check", size: 14, className: "hud-select-check" }) : null))) : null;
				return react.createElement("span", { ref: rootRef, className: "hud-select" },
					trigger,
					menu === null ? null : react_dom.createPortal(menu, document.body));
			}

			/**
			 * 右栏设置行：左侧「名称 + 说明」，右侧控件；说明文字同时是置灰原因。
			 * @param props 行配置：label / hint / icon / disabled / children（控件）。
			 */
			function SettingRow(props) {
				const hint = props.hint;
				return react.createElement("div", {
					className: "hud-setting-row",
					"data-disabled": props.disabled === true,
					// v0.22.0：block 模式下控件独占整行（标签输入框需要横向空间）。
					"data-block": props.block === true,
				},
					react.createElement("div", { className: "hud-setting-text" },
						react.createElement("span", { className: "hud-setting-name" },
							props.icon === undefined ? null : react.createElement(Icon, { name: props.icon }),
							props.label),
						hint === undefined || hint === null ? null : react.createElement("span", { className: "hud-setting-hint" }, hint)),
					react.createElement("div", { className: "hud-setting-control" }, props.children));
			}

			// —— v0.18.5：设置弹窗「使用说明」页 ——
			/**
			 * 目录高亮判定：取最后一个「已滚过顶部阈值」的小节键。
			 * offsets 与 keys 一一对应（各节相对内容区顶部的偏移），scrollTop 为内容区滚动位置。
			 * 纯函数便于单测；偏移越界与负滚动位置都收敛到首节/末节。
			 */
			function guideActiveKey(keys, offsets, scrollTop, threshold = 16) {
				if (keys.length === 0) return "";
				let active = keys[0];
				for (let index = 0; index < keys.length; index += 1) {
					if ((offsets[index] ?? 0) - threshold <= scrollTop) active = keys[index];
				}
				return active;
			}

			/**
			 * 说明页大纲（固定顺序；v0.21.2 起改为「小标题 + 每条一行 名称：说明」）：
			 * 每节 1–3 个小标题，小标题下每个条目是一句「功能项/展示项：内容说明」。
			 * title 与 group.title、items 全是 i18n 键（中英成对维护）。
			 */
			const GUIDE_SECTIONS = [
				{ key: "panel", title: "guidePanelTitle", groups: [
					// v0.21.2：面板本体 / 启停按钮 / 设置页三个小标题。
					{ key: "panel", title: "guidePanelGroupPanel", items: ["guidePanelSide", "guidePanelStyle", "guidePanelMemory", "guidePanelSidebar", "guidePanelChatTab", "guidePanelOverlay", "guidePanelMore", "guidePanelHover", "guideOfficialPanel", "guidePanelNewSession", "guidePanelFold", "guidePanelPin"] },
					{ key: "toggle", title: "guidePanelGroupToggle", items: ["guidePanelEntry", "guidePanelEntryNew"] },
					{ key: "settings", title: "guidePanelGroupSettings", items: ["guidePanelSettingsEntry", "guidePanelSettingsLayout", "guidePanelSettingsPin", "guidePanelSettingsCards", "guidePanelSettingsSave", "guidePanelSettingsLocked", "guidePanelSettingsChangelog", "guidePanelSettingsDisabled", "guidePanelNoSelect"] },
				] },
				{ key: "session", title: "guideSessionTitle", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideSessionShowNames", "guideSessionShowModel", "guideSessionShowTeam", "guideSessionWorkspaceMenu", "guideSessionSessionMenu", "guideSessionRename", "guideSessionNewPage"] },
				] },
				{ key: "context", title: "guideContextTitle", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideContextShowBar", "guideContextShowRatio", "guideContextShowLines", "guideContextHoverBar", "guideContextHoverLines", "guideContextHoverPanel", "guideContextCompress", "guideContextHandoff", "guideContextFoldedBar"] },
				] },
				{ key: "usage", title: "guideUsageTitle", groups: [
					// 末两行是固定附录：两个关联插件的仓库地址（点击打开）。
					{ key: "module", title: "guideGroupModule", links: "usage", items: ["guideUsageShowDeepseek", "guideUsageShowOpencode", "guideUsageShowCodex", "guideUsageClick", "guideUsageFolded", "guideUsagePlugins"] },
				] },
				{ key: "outputs", title: "guideOutputsTitle", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideOutputsShowList", "guideOutputsShowOrder", "guideOutputsManualAdd", "guideOutputsManualRules", "guideOutputsManualError", "guideOutputsRemove", "guideOutputsHover", "guideOutputsOpen", "guideOutputsHoverActions", "guideOutputsScope", "guideOutputsMenu", "guideOutputsAddToChat"] },
				] },
				{ key: "git", title: "guideGitTitle", groups: [
					// v0.21.1：未跟踪文件状态字母 U、右键加入 .gitignore、无暂存也能打开 commit 弹窗。
					{ key: "module", title: "guideGroupModule", items: ["guideGitShowBranch", "guideGitBranch", "guideGitBranchDelete", "guideGitInit", "guideGitShowFiles", "guideGitHoverChat", "guideGitIgnore", "guideGitDiff", "guideGitRevert"] },
					{ key: "graph", title: "guideGitGroupGraph", items: ["guideGitGraph", "guideGitGraphMenu", "guideGitGraphMore", "guideGitGraphLocate"] },
					{ key: "commit", title: "guideGitGroupCommit", items: ["guideGitCommit", "guideGitCommitEmpty", "guideGitPrompt"] },
				] },
				{ key: "tasks", title: "guideTasksTitle", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideTasksShowList", "guideTasksShowCount", "guideTasksDone", "guideTasksLive", "guideTasksOnly"] },
				] },
				{ key: "subagents", title: "guideSubagentsTitle", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideSubagentsShowList", "guideSubagentsShowState", "guideSubagentsOpen", "guideSubagentsAddToInput", "guideSubagentsOnly"] },
				] },
				{ key: "plans", title: "guidePlansTitle", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guidePlansShowList", "guidePlansShowCount", "guidePlansFold", "guidePlansOnly", "guidePlansHover"] },
					{ key: "page", title: "guidePlansGroupPage", items: ["guidePlansOpen", "guidePlansMarkdown", "guidePlansQuote"] },
				] },
				{ key: "note", title: "guideNoteTitle", groups: [
					// v0.20.0：多便笺列表 + 编辑视图；上限与弹窗编辑两个设置项分别落在对应小标题。
					{ key: "module", title: "guideGroupModule", items: ["guideNoteShowShared", "guideNoteShowCount", "guideNoteLimit", "guideNoteList", "guideNoteDrag", "guideNoteCreateFromChat", "guideNoteAdd", "guideNoteQuote", "guideNoteDeleteAll", "guideNoteImportEnabled"] },
					{ key: "edit", title: "guideNoteGroupEdit", items: ["guideNoteEdit", "guideNoteTitleLabel", "guideNoteImages", "guideNoteImage", "guideNoteResize", "guideNoteImport", "guideNoteSend", "guideNoteSwitch", "guideNoteClear", "guideNotePopup"] },
				] },
				{ key: "todo", title: "guideTodoTitle", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideTodoShowShared", "guideTodoShowCount", "guideTodoCheck", "guideTodoEdit", "guideTodoDrag", "guideTodoClear"] },
				] },
				{ key: "mcp", title: "guideMcpTitle", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideMcpShowList", "guideMcpToggle", "guideMcpScope", "guideMcpPaged", "guideMcpPageSize", "guideMcpViewAll", "guideMcpConnectors"] },
				] },
				{ key: "plugins", title: "guidePluginsTitle", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guidePluginsShowList", "guidePluginsIcon", "guidePluginsState", "guidePluginsOrder", "guidePluginsPending", "guidePluginsToggle", "guidePluginsOpen", "guidePluginsSelf", "guidePluginsUpdate", "guidePluginsPaged", "guidePluginsViewAll", "guidePluginsScope"] },
				] },
			];

			// v0.21.2：「用量」模块末尾固定附上两个关联插件的仓库地址（外部地址，不参与翻译）。
			const GUIDE_LINKS = {
				usage: [
					{ name: "dsh-account-usage", href: "https://github.com/Ycet/dsh-account-usage" },
					{ name: "dsh-codex-subscription", href: "https://github.com/WSL043/dsh-codex-subscription" },
				],
			};

			/**
			 * 说明页条目统一写成「名称：说明」。按第一个冒号切成名称与说明两段，
			 * 名称单独用次要色显示；没有冒号时整条当说明（保持排版不塌）。
			 */
			function splitGuideLine(text) {
				const cjk = text.indexOf("：");
				if (cjk > 0) return { name: text.slice(0, cjk), text: text.slice(cjk + 1) };
				const latin = text.indexOf(": ");
				if (latin > 0) return { name: text.slice(0, latin), text: text.slice(latin + 2) };
				return { name: "", text };
			}

			/**
			 * v0.20.1：「更新日志」页的数据（倒序：最新在前）。
			 * 每个版本 = 若干分组，分组标题与要点都是 i18n 键（中英成对维护），
			 * 文案按 ASD-STE100 口径撰写（一句一要点、无分号与括号，由 test/changelog-ste.test.mjs 把关）。
			 * 维护约定：每次升版在本数组顶部追加一条，并删除第 21 条及更旧的记录；
			 * 首条版本号必须等于 package.json 的 version，条数上限由 CHANGELOG_MAX_VERSIONS 把关。
			 *
			 * v0.24.2 起的撰写规范（旧版本保持原样，不再回改）：
			 *   ① 固定五类分组，顺序固定，只写非空分类：
			 *      changelogGroupFeature（新增功能）→ changelogGroupExperience（体验优化）
			 *      → changelogGroupChange（功能变更）→ changelogGroupFix（问题修复）→ changelogGroupOther（其他调整）；
			 *   ② 每条要点写清「改了什么、影响谁」，不过度精简也不冗长：
			 *      中文每句 ≤40 字、英文每句 ≤30 词，单条最多 2 句，仍以句号收尾；
			 *   ③ 仍禁用分号与括号、禁用英文 should/may/might/could/would 与中文「建议」，不写实现细节。
			 * 以上三条由 test/changelog-ste.test.mjs 分别校验。
			 */
			// v0.21.10：产物模块扩展名白名单调整；首条为当前版本。
			// v0.22.1：Git 性能修复与轮询静默。
			// v0.25.0：把原 v0.24.3 未发布的条目与本次 MCP 连接器改动合并为同一个版本（首条必须紧跟数组起点）。
			const CHANGELOG_ENTRIES = [
				{ version: "v0.25.1", date: "2026-12-15", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0251StatusElapsed"] },
					{ title: "changelogGroupExperience", items: ["changelog0251HoverSurface", "changelog0251HoverInfo", "changelog0251HoverOutside", "changelog0251HoverDismiss"] },
				] },
				{ version: "v0.25.0", date: "2026-12-15", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0243DotsSession", "changelog0243DotsRows", "changelog0243PageSize", "changelog0243ViewAll", "changelog0250Connectors", "changelog0250Gear"] },
					{ title: "changelogGroupExperience", items: ["changelog0243HoverCards", "changelog0243HoverCardRows", "changelog0243Tooltip", "changelog0250RowStyle"] },
					{ title: "changelogGroupChange", items: ["changelog0243NoPopup"] },
					{ title: "changelogGroupFix", items: ["changelog0243NoteSpace", "changelog0243Compacting", "changelog0250ManagerRows"] },
				] },
				{ version: "v0.24.2", date: "2026-12-14", groups: [
					{ title: "changelogGroupExperience", items: ["changelog0242SidebarUx"] },
					{ title: "changelogGroupChange", items: ["changelog0242ChatTabOnly"] },
					{ title: "changelogGroupFix", items: ["changelog0242ResetDefaults"] },
				] },
				{ version: "v0.24.1", date: "2026-12-14", groups: [
					{ title: "changelog0241GroupPanel", items: ["changelog0241OfficialOrder", "changelog0241OfficialRetry", "changelog0241OfficialDock", "changelog0241HudSwitch", "changelog0241OfficialPress", "changelog0241HudRestore", "changelog0241OfficialYield", "changelog0241SidebarRestore", "changelog0241DesktopFiles"] },
					{ title: "changelog0241GroupLook", items: ["changelog0241SmoothReset", "changelog0241NarrowOverlay"] },
					{ title: "changelog0241GroupNote", items: ["changelog0241NoteAlign", "changelog0241NoteCompose"] },
				] },
				{ version: "v0.24.0", date: "2026-12-13", groups: [
					{ title: "changelog0240GroupPanel", items: ["changelog0240OfficialPriority", "changelog0240OfficialRestore", "changelog0240OfficialJudge", "changelog0240OfficialDegrade"] },
				] },
				{ version: "v0.23.3", date: "2026-12-12", groups: [
					{ title: "changelog0233GroupPlugins", items: ["changelog0233PendingBadge", "changelog0233PendingFirst"] },
					{ title: "changelog0233GroupNote", items: ["changelog0233NoteAt", "changelog0233NoteSlash", "changelog0233NoteFilter", "changelog0233NoteStyle"] },
					{ title: "changelog0233GroupTodo", items: ["changelog0233TodoCopy"] },
				] },
				{ version: "v0.23.2", date: "2026-12-10", groups: [
					{ title: "changelog0232GroupSession", items: ["changelog0232FailedSession", "changelog0232RenameHide"] },
					{ title: "changelog0232GroupSubagents", items: ["changelog0232FailedLabel", "changelog0232History"] },
					{ title: "changelog0232GroupSubagentMention", items: ["changelog0232SubagentMention"] },
					{ title: "changelog0232GroupOutputs", items: ["changelog0232EmptyHide"] },
					{ title: "changelog0232GroupPluginsPopup", items: ["changelog0232PluginsPopup", "changelog0232PluginsPagedDisabled"] },
					{ title: "changelog0232GroupMcp", items: ["changelog0232McpPaged"] },
					{ title: "changelog0232GroupLook", items: ["changelog0232IconSparkle", "changelog0232NoSelect"] },
				] },
				{ version: "v0.23.1", date: "2026-12-10", groups: [
					{ title: "changelog0231GroupPlan", items: ["changelog0231PlanActions"] },
					{ title: "changelog0231GroupOutputs", items: ["changelog0231ForkInherit"] },
					{ title: "changelog0231GroupPlugins", items: ["changelog0231PluginsPaged"] },
					{ title: "changelog0231GroupWeb", items: ["changelog0231WebDetail", "changelog0231WebOutputs"] },
				] },
				{ version: "v0.23.0", date: "2026-12-09", groups: [
					{ title: "changelog0230GroupOutputs", items: ["changelog0230ManualAdd", "changelog0230Setting", "changelog0230Path", "changelog0230Error", "changelog0230Outside", "changelog0230ManualLimit", "changelog0230NoFormat", "changelog0230Instant", "changelog0230Empty", "changelog0230Remove", "changelog0230HideScope", "changelog0230GitAdd"] },
					{ title: "changelog0230GroupContext", items: ["changelog0230Percent"] },
					{ title: "changelog0230GroupCompat", items: ["changelog0230Archives"] },
					{ title: "changelog0230GroupPlugins", items: ["changelog0230PluginModule", "changelog0230PluginIcon", "changelog0230PluginOrder", "changelog0230PluginToggle", "changelog0230PluginOpen", "changelog0230PluginSelf", "changelog0230PluginCheck", "changelog0230PluginTag", "changelog0230PluginRefresh", "changelog0230PluginScope"] },
					{ title: "changelog0230GroupPlan", items: ["changelog0230PlanNoDelete"] },
				] },
				{ version: "v0.22.3", date: "2026-12-08", groups: [
					{ title: "changelog0223GroupContext", items: ["changelog0223KeepBar", "changelog0223HideCompact"] },
					{ title: "changelog0223GroupOutputs", items: ["changelog0223OutputActions"] },
					{ title: "changelog0223GroupGit", items: ["changelog0223GitChat", "changelog0223GraphLocate"] },
					{ title: "changelog0223GroupPlansMenu", items: ["changelog0223PlanStyle", "changelog0223RevealLabel"] },
					{ title: "changelog0223GroupCaret", items: ["changelog0223CaretStyle"] },
				] },
				{ version: "v0.22.2", date: "2026-12-07", groups: [
					{ title: "changelog0222GroupRefresh", items: ["changelog0222RefreshNow", "changelog0222BranchMenu"] },
					{ title: "changelog0222GroupFold", items: ["changelog0222FoldFix"] },
					{ title: "changelog0222GroupCache", items: ["changelog0222CacheRace"] },
				] },
				{ version: "v0.22.1", date: "2026-12-07", groups: [
					{ title: "changelog0221GroupGit", items: ["changelog0221GitParallel", "changelog0221Untracked", "changelog0221Cache", "changelog0221WriteBusy"] },
					{ title: "changelog0221GroupSession", items: ["changelog0221WorkspaceReveal", "changelog0221NameClick", "changelog0221MenuMeasured", "changelog0221ConfirmOrder", "changelog0221BranchColor"] },
					{ title: "changelog0221GroupContext", items: ["changelog0221Breakdown"] },
					{ title: "changelog0221GroupHud", items: ["changelog0221PollQuiet"] },
				] },
				{ version: "v0.22.0", date: "2026-12-06", groups: [
					{ title: "changelog0220GroupNotes", items: ["changelog0220NoteQuote", "changelog0220NoteQuoteImage", "changelog0220NoteCopy", "changelog0220NoteSwitch", "changelog0220NoteClearSplit", "changelog0220NoteZoom"] },
					{ title: "changelog0220GroupPlan", items: ["changelog0220PlanActions"] },
					{ title: "changelog0220GroupOutputs", items: ["changelog0220OutputFloat", "changelog0220OutputApp", "changelog0220OutputMax", "changelog0220OutputExt"] },
					{ title: "changelog0220GroupGit", items: ["changelog0220GitMenuFloat", "changelog0220GitMenuApp", "changelog0220BranchDelete", "changelog0220DiffAlign"] },
					{ title: "changelog0220GroupLook", items: ["changelog0220ButtonTone", "changelog0220SettingsHead"] },
					{ title: "changelog0220GroupFix", items: ["changelog0220RevealDir"] },
				] },
				{ version: "v0.21.10", date: "2026-11-30", groups: [
					{ title: "changelog0210GroupOutputs", items: ["changelog0210Formats"] },
				] },
				{ version: "v0.21.9", date: "2026-11-27", groups: [
					{ title: "changelog0219GroupSession", items: ["changelog0219AgentTeam", "changelog0219TeamWrap", "changelog0219OutputsHint"] },
					{ title: "changelog0219GroupPanel", items: ["changelog0219PanelShadow"] },
					{ title: "changelog0219GroupNotes", items: ["changelog0219NoteActions"] },
				] },
				{ version: "v0.21.8", date: "2026-11-26", groups: [
					{ title: "changelog0218GroupSession", items: ["changelog0218Workspace", "changelog0218Bounded"] },
					{ title: "changelog0218GroupCompact", items: ["changelog0218GraphMore", "changelog0218BiliCompact", "changelog0218CompactKind"] },
				] },
				{ version: "v0.21.7", date: "2026-11-23", groups: [
					{ title: "changelog0217GroupContext", items: ["changelog0217Cache", "changelog0217Reasoning", "changelog0217Official"] },
					{ title: "changelog0217GroupGit", items: ["changelog0217GitTrust", "changelog0217GitError", "changelog0217GitSession"] },
					{ title: "changelog0217GroupPin", items: ["changelog0217PinDrag", "changelog0217PinFix"] },
				] },
				{ version: "v0.21.6", date: "2026-11-21", groups: [
					{ title: "changelog0216GroupMenu", items: ["changelog0216MenuAdd", "changelog0216MenuTop", "changelog0216MenuBoth", "changelog0216MenuFolder", "changelog0216MenuFolderRef", "changelog0216MenuDisabled", "changelog0216MenuFit"] },
					{ title: "changelog0216GroupIconPath", items: ["changelog0216IconBundled", "changelog0216IconRevert", "changelog0216TreeCaret", "changelog0216MenuSubdir"] },
					{ title: "changelog0216GroupContext", items: ["changelog0216ContextBar", "changelog0216ContextScale"] },
				] },
				{ version: "v0.21.5", date: "2026-11-19", groups: [
					{ title: "changelog0215GroupOutputs", items: ["changelog0215Present", "changelog0215Outside"] },
				] },
				{ version: "v0.21.4", date: "2026-11-18", groups: [
					{ title: "changelog0214GroupMcp", items: ["changelog0214Switch", "changelog0214OldStyle"] },
					{ title: "changelog0214GroupGit", items: ["changelog0214ReviewFallback", "changelog0214SameName", "changelog0214Preview"] },
					{ title: "changelog0214GroupOutputs", items: ["changelog0214OwnOnly", "changelog0214NoForeign"] },
				] },
			];

			/**
			 * v0.21.0：更新日志页最多展示最新 CHANGELOG_MAX_VERSIONS 个版本。
			 * 数据源按约定只保留最新 20 条；渲染前再截取一次，避免未来漏删时把历史全量塞进页面。
			 * @param entries 版本记录（已按最新在前排列）。
			 * @returns 最多 20 条的新数组。
			 */
			function changelogEntriesForPage(entries) {
				if (!Array.isArray(entries)) return [];
				return entries.slice(0, CHANGELOG_MAX_VERSIONS);
			}

			/**
			 * 版本卡片的锚点 id：`v0.20.1` → `hud-changelog-section-v0-20-1`。
			 * 冒号与点号换成连字符，保证是合法的 HTML id，也便于测试与深链接定位。
			 */
			function changelogSectionId(version) {
				return `hud-changelog-section-${String(version).replace(/[^0-9A-Za-z]+/g, "-").replace(/^-+|-+$/g, "")}`;
			}

			/**
			 * v0.21.1：点遮罩关闭弹窗的安全版本。
			 * 只有在「pointerdown 落在遮罩本身」并且「pointerup / click 的目标仍是遮罩」时才关闭。
			 * 旧实现直接比较 click 的 target 与 currentTarget：在输入框里按下拖动选中文字、
			 * 指针移到弹窗外再松开时，浏览器把 click 派发到两者的共同祖先（即遮罩），于是误关弹窗。
			 * @param onClose 关闭回调。
			 * @returns 直接展开到遮罩 div 上的指针/点击处理属性。
			 */
			function useOverlayDismiss(onClose) {
				const armedRef = react.useRef(false);
				return {
					onPointerDown: (event) => {
						armedRef.current = event !== null && event !== undefined && event.target === event.currentTarget;
					},
					// 在弹窗卡片内松开（拖选文字后回到卡片/其它元素）时撤销这次关闭
					onPointerUp: (event) => {
						if (event === null || event === undefined) return;
						if (event.target !== event.currentTarget) armedRef.current = false;
					},
					onClick: (event) => {
						if (event === null || event === undefined || event.target !== event.currentTarget) return;
						if (!armedRef.current) return;
						armedRef.current = false;
						onClose?.();
					},
				};
			}

			/**
			 * HUD 设置弹窗（v0.17.0）：由「会话」模块右上角齿轮打开。
			 * 选项与旧设置菜单一致（模块显隐 + 排列顺序 + 用量模块内容），但改为弹窗呈现：
			 * 每个模块一张卡片，卡片之间用间距与描边区分；「用量模块内容」单独一张卡片；
			 * 底部固定「恢复默认 / 取消 / 确认」。弹窗 portal 到 body，不受面板滚动容器裁剪。
			 */
			function SettingsDialog(props) {
				// v0.21.1：遮罩关闭改用安全判定，输入框里拖选文字后移出弹窗松手不会再误关。
				const overlayDismiss = useOverlayDismiss(props.onClose);
				const [draft, setDraft] = react.useState(() => ({ ...(props.modules ?? defaultModules()) }));
				const [usageDraft, setUsageDraft] = react.useState(() => ({ ...(props.usage ?? defaultUsageDisplay()) }));
				const [contextDraft, setContextDraft] = react.useState(() => normalizeContextSettings(props.context));
				// v0.16.0：模块展示顺序（全局生效），未提供时回落到默认顺序。
				const [orderDraft, setOrderDraft] = react.useState(() => normalizeModuleOrder(props.order));
				// v0.18.2：「HUD 面板设置」草稿（侧位 + 两处默认开合）。
				const [panelDraft, setPanelDraft] = react.useState(() => normalizePanelSettings(props.panel));
				// v0.20.0：「便笺」模块设置草稿（条数上限）。
				const [noteDraft, setNoteDraft] = react.useState(() => normalizeNoteSettings(props.note));
				// v0.21.0：「git变更」模块设置草稿（列表/文件树）。
				const [gitDraft, setGitDraft] = react.useState(() => normalizeGitSettings(props.git));
				// v0.22.0：「产物」模块设置草稿（最大展示数量 + 监控文件格式）。
				const [outputsDraft, setOutputsDraft] = react.useState(() => normalizeOutputSettings(props.outputs));
				// v0.23.1：「插件」模块设置草稿（列表分页展示）。
				const [pluginsDraft, setPluginsDraft] = react.useState(() => normalizePluginsSettings(props.plugins));
				// v0.23.3：「MCP」模块设置草稿（列表分页展示）。
				const [mcpDraft, setMcpDraft] = react.useState(() => normalizeMcpSettings(props.mcp));
				// v0.21.2：置顶模块草稿（空字符串 = 未置顶；同时只允许一个）。
				const [pinnedDraft, setPinnedDraft] = react.useState(() => normalizePinned(props.pinned));
				// 置顶前的下标：只在「本次打开后置顶」时有值——取消置顶时据此把卡片放回原位；
				// 已保存过的置顶没有基线，取消后停在首位（随后可自由拖动）。
				const pinBaselineRef = react.useRef(null);
				// v0.18.5：弹窗顶部两个标签——「HUD 设置」与「使用说明」；每次打开都从设置页开始。
				const [tab, setTab] = react.useState("settings");
				// v0.21.0：「恢复默认设置」三项菜单的锚点（null = 菜单关闭）；坐标取自鼠标位置。
				const [resetMenu, setResetMenu] = react.useState(null);
				// v0.20.0：记录本次打开设置页时的草稿；「保存设置」仅在本次打开后确实改过东西时可点。
				const initialRef = react.useRef({
					modules: { ...draft },
					usage: { ...usageDraft },
					order: [...orderDraft],
					context: { ...contextDraft },
					panel: { ...panelDraft },
					note: { ...noteDraft },
					git: { ...gitDraft },
					// v0.22.0：「产物」上限与格式也要参与「本次是否改过草稿」；v0.23.0：手动添加开关。
					outputs: normalizeOutputSettings(outputsDraft),
					// v0.23.1：「插件」分页开关也参与「本次是否改过草稿」。
					plugins: normalizePluginsSettings(pluginsDraft),
					// v0.23.3：「MCP」分页开关同样参与。
					mcp: normalizeMcpSettings(mcpDraft),
					pinned: normalizePinned(pinnedDraft),
				});
				// 拖动排序的实时预览：只给卡片加 transform 位移，不改变 DOM 顺序；
				// 松手后才把预览顺序写入 orderDraft，避免拖动过程中移动拖动源导致拖拽中断。
				const [dragPreview, setDragPreview] = react.useState(null);
				// 落盘的那一帧要临时关闭 transform 过渡：DOM 重排 + 清空 transform 同时发生，
				// 若仍保留过渡，卡片会按「新布局位置 + 旧位移」再滑一次，出现回跳。
				const [dragSettling, setDragSettling] = react.useState(false);
				const settleTimerRef = react.useRef(null);
				const dragRef = react.useRef(null);
				const listRef = react.useRef(null);
				const cardRef = react.useRef(null);
				// v0.18.7：本次拖动是否已经被 drop 提交过（用于 dragend 兜底，避免重复提交）。
				const droppedRef = react.useRef(false);
				const keys = MODULE_KEYS.filter((key) => key !== "balance" || props.balanceAvailable === true);
				// v0.18.3：当前页面不渲染的模块（如新建会话页的上下文/子代理/任务/计划清单）——
				// 左栏仍按真实状态展示，但置灰且不可点击，避免「本页看不到」被误改成「全局关闭」。
				const lockedModules = new Set(Array.isArray(props.lockedModules) ? props.lockedModules : []);
				// 排序列表：只展示当前可用（含 balance 可用性）的模块，保持 orderDraft 的相对顺序。
				const orderedKeys = orderDraft.filter((key) => keys.includes(key));
				// 补齐 orderDraft 中缺失的可用键（例如历史上没写过的键），保证每一项都能出现且只出现一次。
				for (const key of keys) if (!orderedKeys.includes(key)) orderedKeys.push(key);
				// v0.18.2：三项用量数据恒列出；不可用者置灰（未安装或未配置/未登录），并给出行内原因。
				const usageAvailability = props.usageAvailability ?? { deepseek: true, opencode: false, codex: false };
				const usageReasons = props.usageReasons ?? {};
				const usageKeys = ["deepseek", "opencode", "codex"];
				const usageLabel = (key) => key === "deepseek" ? t("settingsUsageDeepseek") : key === "opencode" ? t("settingsUsageOpencode") : t("settingsUsageCodex");
				// v0.20.0：用量三行的简短说明（可用时展示；不可用时改展示置灰原因）。
				const usageHintKey = (key) => key === "deepseek" ? "settingsUsageDeepseekHint" : key === "opencode" ? "settingsUsageOpencodeHint" : "settingsUsageCodexHint";
				// v0.20.1：「用量模块折叠后展示信息」下拉选项；对应数据不可用时选项置灰。
				const foldedOptions = [
					{ value: "none", label: t("settingsUsageFoldedNone") },
					{ value: "deepseek", label: t("settingsUsageFoldedDeepseek") },
					{ value: "oc-5h", label: t("settingsUsageFoldedOc5h"), disabled: usageAvailability.opencode !== true },
					{ value: "oc-1w", label: t("settingsUsageFoldedOc1w"), disabled: usageAvailability.opencode !== true },
					{ value: "oc-1m", label: t("settingsUsageFoldedOc1m"), disabled: usageAvailability.opencode !== true },
					{ value: "codex-5h", label: t("settingsUsageFoldedCodex5h"), disabled: usageAvailability.codex !== true },
					{ value: "codex-1w", label: t("settingsUsageFoldedCodex1w"), disabled: usageAvailability.codex !== true },
				];
				const usageIcon = (key) => key === "deepseek" ? "deepseek" : key === "opencode" ? "icon-opencode" : "ChatGPT";
				// v0.21.0：左右两栏各自是否已是默认，用于「恢复默认设置」按钮与三项菜单的置灰。
				// v0.21.2：置顶属于左栏，一并纳入「左栏是否已是默认」。
				const modulesDefault = isDefaultModulesSettings(draft, orderDraft, keys) && pinnedDraft === "";
				const featuresDefault = isDefaultFeatureSettings(usageDraft, contextDraft, panelDraft, noteDraft, gitDraft, outputsDraft, pluginsDraft, mcpDraft);
				// 「恢复默认设置」仅在左右两栏全部与默认一致时置灰（合成判定与旧行为等价）。
				const dirty = !isDefaultDraft(draft, usageDraft, orderDraft, contextDraft, panelDraft, noteDraft, gitDraft, outputsDraft, pluginsDraft, mcpDraft, keys) || pinnedDraft !== "";
				// 「保存设置」仅在本次打开后改过草稿时激活（与「恢复默认」的默认值判定不同）。
				const edited = !sameSettingsDraft(initialRef.current, {
					modules: draft, usage: usageDraft, order: orderDraft, context: contextDraft, panel: panelDraft, note: noteDraft, git: gitDraft, outputs: outputsDraft, plugins: pluginsDraft, mcp: mcpDraft, pinned: pinnedDraft,
				});
				/**
				 * v0.20.0：保存设置前校验便笺上限——扫描全部工作区，任一工作区条数超过新上限就
				 * 中止本次保存并用 toast 指出具体工作区（最多列 3 个）。
				 * @returns 是否允许保存。
				 */
				const confirmSettings = () => {
					if (!edited) return;
					// v0.20.1：允许把便笺上限调到低于某些工作区现有条数——保存照常生效，
					// 超限的工作区只是无法再新建便笺（面板里已有便笺条保持不变）。
					// v0.21.2 修复（issue：置顶恒在首位）：落盘前把置顶键提升到顺序最前，
					// 任何路径（拖动/历史配置）写入的顺序都不会把置顶模块压到下面。
					const pinnedKey = normalizePinned(pinnedDraft);
					const savedOrder = pinnedKey !== "" ? [pinnedKey, ...orderDraft.filter((key) => key !== pinnedKey)] : orderDraft;
					props.onConfirm(draft, usageDraft, savedOrder, contextDraft, panelDraft, noteDraft, gitDraft, pinnedKey, normalizeOutputSettings(outputsDraft), normalizePluginsSettings(pluginsDraft), normalizeMcpSettings(mcpDraft));
				};
				/** 清空拖动状态（恢复默认等「放弃当前拖动」场景用，不提交预览）。 */
				const cancelDrag = () => {
					dragRef.current = null;
					droppedRef.current = false;
					setDragPreview(null);
				};
				/**
				 * v0.21.2：置顶 / 取消置顶（只改草稿，仍需点「保存设置」落盘）。
				 * 置顶同时把该模块移到顺序首位；取消置顶时：
				 *  - 本次打开后才置顶的（有基线）→ 插回置顶前的下标；
				 *  - 上次已保存的置顶（无基线）→ 停在首位，随后可自由拖动。
				 * @param key 模块键
				 */
				const togglePin = (key) => {
					if (pinnedDraft === key) {
						const baseline = pinBaselineRef.current;
						setPinnedDraft("");
						if (baseline !== null && baseline.key === key) {
							setOrderDraft((prev) => restoreKeyAt(prev, key, baseline.index));
							pinBaselineRef.current = null;
						}
						return;
					}
					if (pinnedDraft !== "") return; // 同时只允许一个模块置顶
					if (!keys.includes(key)) return;
					const index = orderDraft.indexOf(key);
					pinBaselineRef.current = { key, index: index < 0 ? 0 : index };
					setPinnedDraft(key);
					setOrderDraft((prev) => moveKeyToFront(prev, key));
					cancelDrag();
				};
				/**
				 * 拖动开始：记录每张卡片的原始槽位与行距。
				 * 拖动期间不重排 DOM，只按槽位计算落点并位移卡片。
				 */
				const startDrag = (event, key) => {
					droppedRef.current = false;
					event.dataTransfer?.setData?.("text/plain", key);
					// 拖动表现为「移动」，光标提示与最终落点行为一致。
					if (event.dataTransfer !== null && event.dataTransfer !== undefined) event.dataTransfer.effectAllowed = "move";
					const list = listRef.current;
					let tops = [];
					let step = 0;
					if (list !== null) {
						const listRect = list.getBoundingClientRect();
						const cards = Array.from(list.children);
						tops = cards.map((node) => node.getBoundingClientRect().top - listRect.top);
						if (tops.length > 1) step = tops[1] - tops[0];
						else if (cards.length === 1) step = cards[0].getBoundingClientRect().height + 8;
					}
					step = Math.max(step, 1);
					const order = orderedKeys.slice();
					dragRef.current = { key, step, tops, order };
					setDragPreview({ key, step, order });
					// 原生拖拽幽灵会跟随鼠标，与列表内的虚线占位重复；隐藏它，只保留占位预览。
					suppressNativeDragImage(event);
				};
				/**
				 * 拖动经过：用指针所在的**原始槽位**计算目标下标（不受卡片位移影响，避免来回抖动），
				 * 再生成预览顺序；其他卡片据此 transform 让位，形成排斥效果。
				 * v0.18.7：relY 允许超出列表范围（指针移到列表外/弹窗外），moduleDropIndex 会钳制到
				 * 首位或末位——这样「拖到第一位就把指针甩到列表上方再松手」也能落在首位。
				 */
				const dragOverAt = (event) => {
					const state = dragRef.current;
					const list = listRef.current;
					if (state === null || list === null || state.tops.length === 0) return;
					event.preventDefault();
					if (event.dataTransfer !== null && event.dataTransfer !== undefined) event.dataTransfer.dropEffect = "move";
					const relY = event.clientY - list.getBoundingClientRect().top;
					const overIndex = moduleDropIndex(state.tops, state.step, relY);
					if (overIndex === -1) return;
					// v0.21.2 修复（issue：置顶恒在首位）：置顶模块占据首位时，其它卡片最小只能落到下标 1。
					const floorIndex = pinnedDraft !== "" ? 1 : 0;
					const next = previewModuleOrder(state.order, state.key, overIndex, floorIndex);
					// 同步到拖动状态，drop 时即使 React 尚未提交最新预览也能拿到正确顺序。
					state.order = next;
					// dragover 触发频率很高：顺序没变时不 setState。
					setDragPreview((prev) => {
						if (prev !== null && prev.order.length === next.length && prev.order.every((value, index) => value === next[index])) return prev;
						return { key: state.key, step: state.step, order: next };
					});
				};
				/** 列表自身的 dragover（保留原有接线；document 上的捕获监听是它的超集）。 */
				const dragOverList = (event) => { dragOverAt(event); };
				/** 落点提交：把预览顺序写入草稿，再清空拖动预览。 */
				const commitDragOrder = () => {
					const state = dragRef.current;
					const previewOrder = state?.order ?? dragPreview?.order ?? null;
					// 预览只覆盖可见键，写回时合并回完整顺序，避免丢失被过滤模块的位置；
					// v0.21.2 修复：合并时把置顶键提升到最前，拖动无法再把置顶模块压下去。
					if (previewOrder !== null) {
						setDragSettling(true);
						setOrderDraft(mergePreviewOrder(orderDraft, orderedKeys, previewOrder, normalizePinned(pinnedDraft)));
						// 等新布局完成一次绘制后再恢复过渡，避免落盘瞬间二次位移。
						if (typeof window !== "undefined") {
							window.clearTimeout(settleTimerRef.current);
							settleTimerRef.current = window.setTimeout(() => setDragSettling(false), 0);
						}
					}
					dragRef.current = null;
					setDragPreview(null);
				};
				/** 列表自身的 drop（保留原有接线）。 */
				const dropList = (event) => {
					event.preventDefault();
					droppedRef.current = true;
					commitDragOrder();
				};
				/**
				 * 结束拖动：正常 drop 已在 dropList/文档监听里提交；若松手点落在列表外
				 * （甚至落在弹窗或窗口外，列表收不到 drop），这里用最后一次预览兜底提交，
				 * 避免「拖到首位/末位却弹回原位」。
				 */
				const endDrag = (event) => {
					// v0.20.1：Esc / 系统取消（dropEffect === "none"）恢复原顺序；其余情况兜底提交最后预览。
					if (!droppedRef.current && event?.dataTransfer?.dropEffect !== "none") commitDragOrder();
					droppedRef.current = false;
					dragRef.current = null;
					setDragPreview(null);
				};
				// v0.18.7：拖动期间在 document 的捕获阶段接管 dragover/drop ——
				// 指针离开列表或弹窗时仍能更新落点并在松手处提交（原先只有列表自身能收到 drop）。
				react.useEffect(() => {
					if (dragPreview === null) return undefined;
					if (typeof document === "undefined" || typeof document.addEventListener !== "function") return undefined;
					const onOver = (event) => { dragOverAt(event); };
					const onDrop = (event) => {
						event.preventDefault();
						droppedRef.current = true;
						commitDragOrder();
					};
					document.addEventListener("dragover", onOver, true);
					document.addEventListener("drop", onDrop, true);
					return () => {
						document.removeEventListener("dragover", onOver, true);
						document.removeEventListener("drop", onDrop, true);
					};
				}, [dragPreview !== null]);
				/**
				 * v0.21.0：「恢复默认设置」改为三项菜单（只在鼠标位置弹出，仍只改草稿）。
				 * 打开时记录锚点；点击菜单外或 Esc 关闭由 HudMenu 负责。
				 */
				const openResetMenu = (event) => {
					event?.preventDefault?.();
					event?.stopPropagation?.();
					const anchor = menuAnchorFrom(event);
					setResetMenu({ x: anchor.x, y: anchor.y });
				};
				/** 恢复所有设置：左右两栏全部回到默认值（仍需点「保存设置」落盘）。 */
				const resetAllSettings = () => {
					setDraft({ ...defaultModules() });
					setUsageDraft({ ...defaultUsageDisplay() });
					setContextDraft(defaultContextSettings());
					setOrderDraft(normalizeModuleOrder(null));
					// v0.18.2：面板设置（侧位 / 两处默认开合）一并回到默认值，仍需点「确认」才落盘。
					setPanelDraft(defaultPanelSettings());
					setNoteDraft(defaultNoteSettings());
					setGitDraft(defaultGitSettings());
					// v0.22.0：「产物」上限与监控格式同样回到默认。
					setOutputsDraft(defaultOutputSettings());
					// v0.24.2 修复：右栏的「MCP」与「插件」设置此前漏复位，导致按钮亮着却点了没反应。
					setPluginsDraft(defaultPluginsSettings());
					setMcpDraft(defaultMcpSettings());
					// v0.21.2：置顶一并清空（置顶状态属于左栏）。
					setPinnedDraft("");
					pinBaselineRef.current = null;
					cancelDrag();
				};
				/** 恢复左栏设置：模块启用状态 + 排序 + 置顶。 */
				const resetModulesSettings = () => {
					setDraft({ ...defaultModules() });
					setOrderDraft(normalizeModuleOrder(null));
					// v0.21.2：恢复默认 = 没有置顶，顺序回到出厂顺序。
					setPinnedDraft("");
					pinBaselineRef.current = null;
					cancelDrag();
				};
				/**
				 * 恢复右栏设置：HUD 面板通用设置 + 各模块功能设置（含便笺弹窗编辑）。
				 * v0.24.2 修复：右栏的「MCP」与「插件」设置同样属于本范围，必须一起复位。
				 */
				const resetFeatureSettings = () => {
					setUsageDraft({ ...defaultUsageDisplay() });
					setContextDraft(defaultContextSettings());
					setPanelDraft(defaultPanelSettings());
					setNoteDraft(defaultNoteSettings());
					setGitDraft(defaultGitSettings());
					// v0.22.0：右栏范围包含「产物」设置。
					setOutputsDraft(defaultOutputSettings());
					// v0.24.2：右栏范围同样包含「MCP」分页与「插件」分页/弹窗两项。
					setPluginsDraft(defaultPluginsSettings());
					setMcpDraft(defaultMcpSettings());
				};
				// 三项菜单：范围已是默认时置灰并说明原因（按钮整体在全部默认时才置灰）。
				const resetMenuItems = [
					{ key: "all", label: t("settingsResetAll"), disabled: modulesDefault && featuresDefault, reason: t("settingsResetAlreadyDefault"), run: resetAllSettings },
					{ key: "modules", label: t("settingsResetModules"), disabled: modulesDefault, reason: t("settingsResetAlreadyDefault"), run: resetModulesSettings },
					{ key: "features", label: t("settingsResetModuleSettings"), disabled: featuresDefault, reason: t("settingsResetAlreadyDefault"), run: resetFeatureSettings },
				];
				/** v0.18.5：顶部标签的 WAI-ARIA 键盘约定——左右方向键循环、Home/End 跳首末。 */
				const onTabsKeyDown = (event) => {
					if (isImeComposing(event)) return;
					const tabs = ["settings", "guide", "changelog"];
					const index = tabs.indexOf(tab);
					let next = null;
					if (event.key === "ArrowLeft") next = tabs[(index - 1 + tabs.length) % tabs.length];
					else if (event.key === "ArrowRight") next = tabs[(index + 1) % tabs.length];
					else if (event.key === "Home") next = tabs[0];
					else if (event.key === "End") next = tabs[tabs.length - 1];
					if (next === null) return;
					event.preventDefault();
					setTab(next);
					// 焦点跟随到刚激活的标签；测试环境没有 getElementById 时安全跳过。
					const node = typeof document === "undefined" ? undefined : document.getElementById?.(`hud-settings-tab-${next}`);
					node?.focus?.();
				};
				// 打开时把焦点移入弹窗（Tab/Esc 立即可用），关闭时还原到打开前的元素（通常是齿轮按钮）。
				react.useEffect(() => {
					const previous = typeof document !== "undefined" ? document.activeElement : null;
					cardRef.current?.focus?.();
					return () => {
						previous?.focus?.();
						if (typeof window !== "undefined") window.clearTimeout(settleTimerRef.current);
					};
				}, []);
				// Esc 关闭；Tab 在弹窗内循环，避免焦点跑回被遮罩的 HUD 面板。
				react.useEffect(() => {
					const onKeyDown = (event) => {
						if (isImeComposing(event)) return;
						if (event.key === "Escape") { event.preventDefault(); props.onClose(); return; }
						if (event.key !== "Tab") return;
						// v0.18.5：排除 roving tabindex 的未激活标签（tabindex=-1），Tab 只在当前标签上停靠。
						const nodes = cardRef.current?.querySelectorAll?.('button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
						// v0.18.5：说明页打开时设置页只是 visibility:hidden 隐藏（仍占布局以锁定高度），聚焦循环要跳过它。
						const isVisible = (node) => node.offsetParent !== null && (typeof window === "undefined" || window.getComputedStyle?.(node)?.visibility !== "hidden");
						const list = nodes === undefined || nodes === null ? [] : Array.from(nodes).filter(isVisible);
						if (list.length === 0) return;
						const first = list[0];
						const last = list[list.length - 1];
						const active = document.activeElement;
						// 初始焦点在弹窗卡片本身：Shift+Tab 也应回绕到最后一项，而不是跑到遮罩后。
						if (event.shiftKey && (active === first || active === cardRef.current)) { event.preventDefault(); last.focus(); }
						else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
					};
					const doc = typeof document !== "undefined" ? document : null;
					doc?.addEventListener?.("keydown", onKeyDown, true);
					return () => doc?.removeEventListener?.("keydown", onKeyDown, true);
				}, [props.onClose]);
				const dialog = react.createElement("div", {
					className: "hud-modal hud-settings-modal",
					role: "dialog",
					"aria-modal": "true",
					// v0.18.5：标题文字被标签行取代，弹窗可达名改由 aria-label 提供。
					"aria-label": t("settingsTitle"),
					// v0.21.1：只有「在遮罩上按下并在遮罩上松开」才关闭（拖选文字不会误关）。
					...overlayDismiss,
				},
					react.createElement("div", {
						className: "hud-modal-card hud-settings-modal-card",
						ref: cardRef,
						tabIndex: -1,
						onClick: (event) => event.stopPropagation(),
					},
						// v0.18.5：头部改为「HUD 设置 / 使用说明」两个标签（选中项品牌色下划线），不再单独渲染标题。
						// v0.20.1：追加第三个标签「更新日志」（图标走 assets/icons/changelog.svg，404 时内联兜底）。
						react.createElement("div", { className: "hud-modal-head hud-settings-head" },
							react.createElement("div", { className: "hud-settings-tabs", role: "tablist", "aria-label": t("settingsTitle"), onKeyDown: onTabsKeyDown },
								react.createElement("button", {
									type: "button",
									role: "tab",
									id: "hud-settings-tab-settings",
									className: "hud-settings-tab",
									"aria-selected": tab === "settings",
									"aria-controls": "hud-settings-panel-settings",
									"data-active": tab === "settings",
									tabIndex: tab === "settings" ? 0 : -1,
									onClick: () => setTab("settings"),
								},
									react.createElement(Icon, { name: "settings-outline", size: 14, color: "inherit" }),
									react.createElement("span", null, t("settingsTitle"))),
								react.createElement("button", {
									type: "button",
									role: "tab",
									id: "hud-settings-tab-guide",
									className: "hud-settings-tab",
									"aria-selected": tab === "guide",
									"aria-controls": "hud-settings-panel-guide",
									"data-active": tab === "guide",
									tabIndex: tab === "guide" ? 0 : -1,
									onClick: () => setTab("guide"),
								},
									react.createElement(Icon, { name: "hint", size: 14, color: "inherit" }),
									react.createElement("span", null, t("settingsGuideTab"))),
								react.createElement("button", {
									type: "button",
									role: "tab",
									id: "hud-settings-tab-changelog",
									className: "hud-settings-tab",
									"aria-selected": tab === "changelog",
									"aria-controls": "hud-settings-panel-changelog",
									"data-active": tab === "changelog",
									tabIndex: tab === "changelog" ? 0 : -1,
									onClick: () => setTab("changelog"),
								},
									react.createElement(Icon, { name: "changelog", size: 14, color: "inherit" }),
									react.createElement("span", null, t("settingsChangelogTab")))),
							react.createElement("button", { type: "button", className: "hud-modal-close", onClick: props.onClose }, t("closeModal"))),
						// v0.18.5：两个标签共享同一高度——设置页分栏始终保持挂载（说明页时仅隐藏），
						// 说明页绝对定位覆盖在同一区域上，因此切换标签不会改变弹窗高度，窗口缩放时也与设置页同步。
						react.createElement("div", { className: "hud-settings-body" },
							react.createElement("div", { role: "tabpanel", id: "hud-settings-panel-settings", "aria-labelledby": "hud-settings-tab-settings", "data-hidden": tab !== "settings", "aria-hidden": tab !== "settings", className: "hud-settings-panes" },
							// —— 左栏：模块启停 + 拖动排序（列宽固定，不跟随右栏滚动）——
							react.createElement("div", { className: "hud-settings-pane hud-settings-pane-modules" },
								react.createElement("div", { className: "hud-settings-section-head" },
									react.createElement("span", { className: "hud-settings-section-title" }, t("settingsModules")),
									react.createElement("span", { className: "hud-settings-section-hint" }, t("settingsDragHint"))),
								react.createElement("div", {
									className: "hud-settings-list",
									ref: listRef,
									"data-settling": dragSettling,
									onDragOver: dragOverList,
									onDrop: dropList,
								},
									orderedKeys.map((key, index) => {
										// 预览下标与原始下标的差值 → 位移距离；拖动时其他卡片据此实时让位。
										const previewIndex = dragPreview === null ? -1 : dragPreview.order.indexOf(key);
										const offset = previewIndex === -1 || previewIndex === index ? 0 : (previewIndex - index) * dragPreview.step;
										const locked = lockedModules.has(key);
										// v0.21.2：置顶状态与按钮可用性（本页锁定 / 已有其它模块置顶时置灰）。
										const pinned = pinnedDraft === key;
										const pinState = pinButtonState(pinnedDraft, key, locked, draft[key] !== false);
										const pinTitle = pinState.allowed
											? t(pinned ? "settingsUnpinModule" : "settingsPinModule")
											: t(pinState.reason === "locked" ? "settingsPinLocked" : pinState.reason === "disabled" ? "settingsPinDisabled" : "settingsPinOccupied");
										const checkboxId = `hud-settings-module-${key}`;
										// 图钉用 DSH 官方的「置顶 / 取消置顶」图标（与会话置顶菜单同一套）；
										// 极老版本 primitives 没有这两个图标时回退到内置 pin 资产。
										// 颜色统一交给按钮的 CSS（.hud-settings-pin 与 [data-pinned=true]）：
										// 未置顶＝次级灰，已置顶＝主文本色（与模块名一致的黑/白），不额外染品牌蓝。
										const pinIconName = pinned ? "IconPinFillRegular" : "IconPinOutlineRegular";
										return react.createElement("div", {
											className: "hud-settings-card",
											key,
											"data-off": draft[key] === false,
											"data-locked": locked,
											"data-pinned": pinned,
											"data-dragging": dragPreview !== null && dragPreview.key === key,
											style: offset === 0 ? undefined : { transform: `translateY(${offset}px)` },
										},
											// 拖动排序手柄：仅此按钮可拖；置顶卡锁定首位，手柄置灰不可拖。
											react.createElement("button", {
												type: "button",
												className: "hud-settings-grip",
												"aria-label": t("settingsDrag"),
												title: pinned ? t("settingsDragPinned") : t("settingsDrag"),
												draggable: !pinned,
												onDragStart: pinned ? undefined : (event) => startDrag(event, key),
												onDragEnd: endDrag,
											}, react.createElement(Icon, { name: "drag", size: 14 })),
											// 图标 + 名称放在 label 里（htmlFor 关联右侧复选框）：点击名称仍可切换显隐。
											react.createElement("label", {
												className: "hud-settings-card-label",
												htmlFor: checkboxId,
												title: locked ? t("settingsModuleLocked") : undefined,
											},
												react.createElement(Icon, { name: key, color: "var(--dsw-alias-label-primary)" }),
												react.createElement("span", { className: "hud-settings-card-name" }, MODULE_LABELS[key]())),
											// v0.21.2：置顶按钮——名称与复选框之间；同时只允许一个模块置顶。
											react.createElement("button", {
												type: "button",
												className: "hud-settings-pin",
												"data-pinned": pinned,
												disabled: !pinState.allowed,
												"aria-pressed": pinned ? "true" : "false",
												"aria-label": pinTitle,
												title: pinTitle,
												onClick: (event) => {
													event.preventDefault();
													event.stopPropagation();
													if (pinState.allowed) togglePin(key);
												},
											}, officialIcon(pinIconName) === null
												? react.createElement(Icon, { name: "pin", size: 14, color: "inherit" })
												: react.createElement(OfficialIcon, { name: pinIconName, size: 14, color: "inherit" })),
											react.createElement("input", {
												id: checkboxId,
												type: "checkbox",
												checked: draft[key] !== false,
												// 锁定项禁用：原生 disabled 同时挡掉点击 label 的切换。
												disabled: locked,
												onChange: (event) => {
													const next = event.target.checked;
													setDraft((prev) => ({ ...prev, [key]: next }));
													// v0.21.2：隐藏被置顶的模块时自动取消置顶（顺序留在当前位置）。
													if (!next && pinnedDraft === key) {
														setPinnedDraft("");
														pinBaselineRef.current = null;
													}
												},
											}));
									}))),
							// —— 右栏：模块具体设置（内容过多时只滚动这一栏）——
							react.createElement("div", { className: "hud-settings-pane hud-settings-pane-detail" },
								// 1. HUD 面板设置
								react.createElement("div", { className: "hud-settings-section hud-settings-section-card" },
									react.createElement("div", { className: "hud-settings-section-title" }, t("settingsPanelTitle")),
									// v0.20.0：「HUD 面板样式」在「HUD 面板展开位置」上方（卡片 / 边栏，默认卡片）。
									react.createElement(SettingRow, { label: t("settingsPanelStyle"), hint: t("settingsPanelStyleHint") },
										react.createElement(HudSegmented, {
											id: "hud-settings-panel-style",
											label: t("settingsPanelStyle"),
											value: panelDraft.style,
											options: [
												{ value: "card", label: t("settingsPanelStyleCard") },
												{ value: "sidebar", label: t("settingsPanelStyleSidebar") },
											],
											onChange: (next) => setPanelDraft((prev) => ({ ...prev, style: next === "sidebar" ? "sidebar" : "card" })),
										})),
									react.createElement(SettingRow, { label: t("settingsPanelSide"), hint: t("settingsPanelSideHint") },
										react.createElement(HudSegmented, {
											id: "hud-settings-panel-side",
											label: t("settingsPanelSide"),
											value: panelDraft.side,
											options: [
												{ value: "left", label: t("settingsPanelSideLeft") },
												{ value: "right", label: t("settingsPanelSideRight") },
											],
											onChange: (next) => setPanelDraft((prev) => ({ ...prev, side: next === "left" ? "left" : "right" })),
										})),
									react.createElement(SettingRow, { label: t("settingsPanelNewSessionOpen"), hint: t("settingsPanelNewSessionOpenHint") },
										react.createElement(HudSwitch, {
											checked: panelDraft.newSessionOpen === true,
											label: t("settingsPanelNewSessionOpen"),
											onChange: (next) => setPanelDraft((prev) => ({ ...prev, newSessionOpen: next })),
										})),
									react.createElement(SettingRow, { label: t("settingsPanelChatOpen"), hint: t("settingsPanelChatOpenHint") },
										react.createElement(HudSwitch, {
											checked: panelDraft.chatOpen !== false,
											label: t("settingsPanelChatOpen"),
											onChange: (next) => setPanelDraft((prev) => ({ ...prev, chatOpen: next })),
										}))),
								// 2. 「上下文」设置
								react.createElement("div", { className: "hud-settings-section hud-settings-section-card" },
									react.createElement("div", { className: "hud-settings-section-title" }, t("settingsContextTitle")),
									react.createElement(SettingRow, { label: t("settingsContextStats"), hint: t("settingsContextStatsHint") },
										react.createElement(HudSwitch, {
											checked: contextDraft.showStats !== false,
											label: t("settingsContextStats"),
											onChange: (next) => setContextDraft((prev) => ({ ...prev, showStats: next })),
										})),
									react.createElement(SettingRow, { label: t("settingsContextUsage"), hint: t("settingsContextUsageHint") },
										react.createElement(HudSwitch, {
											checked: contextDraft.showUsage !== false,
											label: t("settingsContextUsage"),
											onChange: (next) => setContextDraft((prev) => ({ ...prev, showUsage: next })),
										})),
									// v0.21.2：「上下文模块位置固定」已移除——任一模块的置顶改到左栏卡片的图钉按钮。
									react.createElement(SettingRow, { label: t("settingsContextBarStyle"), hint: t("settingsContextBarStyleHint") },
										react.createElement(HudSwitch, {
											checked: contextDraft.barStyle === "segmented",
											label: t("settingsContextBarStyle"),
											onChange: (next) => setContextDraft((prev) => ({ ...prev, barStyle: next ? "segmented" : "default" })),
										})),
									// v0.22.1：进度条下方常驻展示七类占用明细（默认关闭）。
									react.createElement(SettingRow, { label: t("settingsContextBreakdown"), hint: t("settingsContextBreakdownHint") },
										react.createElement(HudSwitch, {
											checked: contextDraft.showBreakdown === true,
											label: t("settingsContextBreakdown"),
											onChange: (next) => setContextDraft((prev) => ({ ...prev, showBreakdown: next })),
										})),
									// v0.22.3：折叠上下文模块时保留进度条（默认开启）。
									react.createElement(SettingRow, { label: t("settingsContextKeepBar"), hint: t("settingsContextKeepBarHint") },
										react.createElement(HudSwitch, {
											checked: contextDraft.keepBarFolded !== false,
											label: t("settingsContextKeepBar"),
											onChange: (next) => setContextDraft((prev) => ({ ...prev, keepBarFolded: next })),
										}))),
								// 3. 「用量」设置：三行数据恒列出（不可用者置灰），末行为「跳转」按钮开关
								react.createElement("div", { className: "hud-settings-section hud-settings-section-card" },
									react.createElement("div", { className: "hud-settings-section-title" }, t("settingsUsageTitle")),
									usageKeys.map((key) => {
										const disabled = usageAvailability[key] !== true;
										const reason = disabled ? usageReasons[key] : undefined;
										return react.createElement(SettingRow, {
											key: `usage-${key}`,
											label: usageLabel(key),
											icon: usageIcon(key),
											// 可用时给简短说明；不可用时优先展示置灰原因。
											hint: reason ?? t(usageHintKey(key)),
											disabled,
										},
											react.createElement(HudSwitch, {
												checked: usageDraft[key] !== false,
												disabled,
												label: usageLabel(key),
												title: reason,
												onChange: (next) => setUsageDraft((prev) => ({ ...prev, [key]: next })),
											}));
									}),
									// v0.21.0：折叠后展示信息改用与 DSH 官方一致的下拉菜单。
									react.createElement(SettingRow, { label: t("settingsUsageFolded"), hint: t("settingsUsageFoldedHint") },
										react.createElement(HudSelect, {
											value: normalizeUsageFolded(usageDraft.folded),
											options: foldedOptions,
											label: t("settingsUsageFolded"),
											onChange: (next) => setUsageDraft((prev) => ({ ...prev, folded: normalizeUsageFolded(next) })),
										}))),
		// v0.22.0：「产物」设置——最大展示数量 + 监控文件格式。
		react.createElement("div", { className: "hud-settings-section hud-settings-section-card" },
			react.createElement("div", { className: "hud-settings-section-title" }, t("settingsOutputsTitle")),
			react.createElement(SettingRow, { label: t("settingsOutputsMax"), hint: t("settingsOutputsMaxHint") },
				react.createElement(HudNumberStepper, {
					value: outputsDraft.maxCount,
					min: OUTPUT_COUNT_MIN,
					max: OUTPUT_COUNT_MAX,
					label: t("settingsOutputsMax"),
					onChange: (next) => setOutputsDraft((prev) => ({ ...prev, maxCount: normalizeOutputMaxCount(next) })),
				})),
			// v0.23.0：允许把产物模块标题旁的「+」手动添加文件（默认关闭）。
			react.createElement(SettingRow, { label: t("settingsOutputsManualAdd"), hint: t("settingsOutputsManualAddHint") },
				react.createElement(HudSwitch, {
					checked: outputsDraft.manualAdd === true,
					label: t("settingsOutputsManualAdd"),
					onChange: (next) => setOutputsDraft((prev) => ({ ...prev, manualAdd: next === true })),
				})),
			react.createElement(SettingRow, { label: t("settingsOutputsExt"), hint: t("settingsOutputsExtHint"), block: true },
				react.createElement(HudTagInput, {
					value: outputsDraft.extensions,
					max: OUTPUT_EXT_MAX_TAGS,
					maxLength: OUTPUT_EXT_MAX_LENGTH,
					label: t("settingsOutputsExt"),
					onChange: (next) => setOutputsDraft((prev) => ({ ...prev, extensions: next })),
					// v0.22.0：「恢复默认」只把监控格式清单还原为默认，最大展示数量保持不动。
					resetDisabled: sameOutputExtensions(outputsDraft.extensions),
					onReset: () => setOutputsDraft((prev) => ({ ...prev, extensions: [...DEFAULT_OUTPUT_EXTENSIONS] })),
				}))),
								// 4. 「git变更」设置（v0.21.0）：变更文件查看方式（列表 / 文件树）。
								react.createElement("div", { className: "hud-settings-section hud-settings-section-card" },
									react.createElement("div", { className: "hud-settings-section-title" }, t("settingsGitTitle")),
									react.createElement(SettingRow, { label: t("settingsGitView"), hint: t("settingsGitViewHint") },
										react.createElement(HudSegmented, {
											id: "hud-settings-git-view",
											label: t("settingsGitView"),
											value: gitDraft.view,
											options: [
												{ value: "list", label: t("settingsGitViewList") },
												{ value: "tree", label: t("settingsGitViewTree") },
											],
											onChange: (next) => setGitDraft({ view: normalizeGitView(next) }),
										}))),
								// 5. 「便笺」设置（v0.20.0）：条数上限；v0.21.0：弹窗编辑开关。
								react.createElement("div", { className: "hud-settings-section hud-settings-section-card" },
									react.createElement("div", { className: "hud-settings-section-title" }, t("settingsNoteTitle")),
									react.createElement(SettingRow, { label: t("settingsNoteMax"), hint: t("settingsNoteMaxHint") },
										react.createElement(HudNumberStepper, {
											value: noteDraft.maxCount,
											min: NOTE_COUNT_MIN,
											max: NOTE_COUNT_MAX,
											label: t("settingsNoteMax"),
											onChange: (next) => setNoteDraft((prev) => ({ ...prev, maxCount: normalizeNoteMaxCount(next) })),
										})),
									react.createElement(SettingRow, { label: t("settingsNotePopup"), hint: t("settingsNotePopupHint") },
										react.createElement(HudSwitch, {
											checked: noteDraft.popupEdit === true,
											label: t("settingsNotePopup"),
											onChange: (next) => setNoteDraft((prev) => ({ ...prev, popupEdit: next === true })),
										}))),
								// 6. 「MCP」设置：分页开关 + 每页最大展示MCP数（未开启分页时数量置灰、不生效）。
								react.createElement("div", { className: "hud-settings-section hud-settings-section-card" },
									react.createElement("div", { className: "hud-settings-section-title" }, t("settingsMcpTitle")),
									react.createElement(SettingRow, { label: t("settingsMcpPaged"), hint: t("settingsMcpPagedHint") },
										react.createElement(HudSwitch, {
											checked: mcpDraft.paged === true,
											label: t("settingsMcpPaged"),
											onChange: (next) => setMcpDraft((prev) => ({ ...prev, paged: next === true })),
										})),
									react.createElement(SettingRow, {
										label: t("settingsMcpPageSize"),
										hint: mcpDraft.paged === true ? t("settingsMcpPageSizeHint") : t("settingsMcpPageSizeHintDisabled"),
									},
										react.createElement(HudNumberStepper, {
											value: normalizeMcpPageSize(mcpDraft.pageSize),
											min: MCP_PAGE_SIZE_MIN,
											max: MCP_PAGE_SIZE_MAX,
											label: t("settingsMcpPageSize"),
											disabled: mcpDraft.paged !== true,
											onChange: (next) => setMcpDraft((prev) => ({ ...prev, pageSize: normalizeMcpPageSize(next) })),
										}))),
								// 7. 「插件」设置：分页开关 + 每页最大展示插件数（本轮删除「通过弹窗展示插件列表」）。
								react.createElement("div", { className: "hud-settings-section hud-settings-section-card" },
									react.createElement("div", { className: "hud-settings-section-title" }, t("settingsPluginsTitle")),
									react.createElement(SettingRow, { label: t("settingsPluginsPaged"), hint: t("settingsPluginsPagedHint") },
										react.createElement(HudSwitch, {
											checked: pluginsDraft.paged === true,
											label: t("settingsPluginsPaged"),
											onChange: (next) => setPluginsDraft((prev) => ({ ...prev, paged: next === true })),
										})),
									react.createElement(SettingRow, {
										label: t("settingsPluginsPageSize"),
										hint: pluginsDraft.paged === true ? t("settingsPluginsPageSizeHint") : t("settingsPluginsPageSizeHintDisabled"),
									},
										react.createElement(HudNumberStepper, {
											value: normalizePluginsPageSize(pluginsDraft.pageSize),
											min: PLUGINS_PAGE_SIZE_MIN,
											max: PLUGINS_PAGE_SIZE_MAX,
											label: t("settingsPluginsPageSize"),
											disabled: pluginsDraft.paged !== true,
											onChange: (next) => setPluginsDraft((prev) => ({ ...prev, pageSize: normalizePluginsPageSize(next) })),
										}))))), tab === "guide" ? react.createElement(SettingsGuide, { panelId: "hud-settings-panel-guide", labelledBy: "hud-settings-tab-guide" }) : null, tab === "changelog" ? react.createElement(SettingsChangelog, { panelId: "hud-settings-panel-changelog", labelledBy: "hud-settings-tab-changelog" }) : null),
						react.createElement("div", { className: "hud-settings-footer" },
								// 左下角「恢复默认设置」：点击在鼠标位置弹出三项菜单（仅在全部为默认时置灰）。
							react.createElement("button", {
								type: "button",
								className: "hud-settings-btn",
								"data-kind": "reset",
								disabled: !dirty,
								"aria-haspopup": "menu",
								"aria-expanded": resetMenu !== null,
								onClick: openResetMenu,
							}, t("settingsReset")),
							react.createElement("button", {
								type: "button",
								className: "hud-settings-btn",
								"data-kind": "confirm",
								disabled: !edited,
								onClick: confirmSettings,
							}, t("settingsConfirm")),
							resetMenu === null ? null : react.createElement(HudMenu, {
								items: resetMenuItems,
								x: resetMenu.x,
								y: resetMenu.y,
								width: RESET_MENU_WIDTH,
								label: t("settingsResetMenu"),
								onClose: () => setResetMenu(null),
							}))));
				return react_dom.createPortal(dialog, document.body);
			}

			/**
			 * v0.18.5：「使用说明」标签页（与设置页同一弹窗）。
			 * 左侧 240px 目录（与设置页左栏同宽，切标签时分割线不跳位）+ 右侧分节卡片：
			 * 目录点击滚动到对应小节，内容区滚动时高亮当前小节；纯展示，不发任何请求。
			 */
			function SettingsGuide(props) {
				const [active, setActive] = react.useState(() => GUIDE_SECTIONS[0]?.key ?? "");
				const contentRef = react.useRef(null);
				const sectionRefs = react.useRef({});
				const keys = GUIDE_SECTIONS.map((section) => section.key);
				/**
				 * 读取各节相对内容区顶部的偏移；任一节 DOM 尚未就绪时返回 null。
				 * 首帧与测试环境（没有真实 DOM）走这条降级路径，不会因为算不出高亮而报错。
				 */
				const collectOffsets = () => {
					const content = contentRef.current;
					if (content === null || content === undefined) return null;
					const offsets = [];
					for (const section of GUIDE_SECTIONS) {
						const node = sectionRefs.current[section.key];
						if (node === null || node === undefined) return null;
						offsets.push((Number(node.offsetTop) || 0) - (Number(content.offsetTop) || 0));
					}
					return offsets;
				};
				/** 滚动时同步目录高亮：只在目标小节变化时才写 state。 */
				const syncActive = () => {
					const content = contentRef.current;
					const offsets = collectOffsets();
					if (content === null || content === undefined || offsets === null) return;
					const next = guideActiveKey(keys, offsets, Number(content.scrollTop) || 0, 16);
					if (next !== "") setActive(next);
				};
				/** 目录点击：先高亮（即便无法滚动也保留反馈），再平滑滚动到小节标题。 */
				const jumpTo = (key) => {
					setActive(key);
					const node = sectionRefs.current[key];
					if (node !== undefined && node !== null && typeof node.scrollIntoView === "function") node.scrollIntoView({ block: "start", behavior: "smooth" });
				};
				return react.createElement("div", {
					role: "tabpanel",
					id: props.panelId,
					"aria-labelledby": props.labelledBy,
					className: "hud-settings-guide",
				},
					// —— 左栏：小节目录（独立滚动，不跟随内容区）——
					react.createElement("nav", { className: "hud-guide-toc", "aria-label": t("settingsGuideTab") },
						GUIDE_SECTIONS.map((section) => react.createElement("button", {
							type: "button",
							key: `toc-${section.key}`,
							className: "hud-guide-toc-item",
							"data-active": active === section.key,
							"aria-current": active === section.key ? "true" : undefined,
							onClick: () => jumpTo(section.key),
						},
							react.createElement("span", { className: "hud-guide-toc-label" }, t(section.title))))),
					// —— 右栏：分节卡片（图标 + 标题 + 2~4 条要点）——
					react.createElement("div", { className: "hud-guide-content", ref: contentRef, onScroll: syncActive },
						GUIDE_SECTIONS.map((section) => react.createElement("section", {
							key: section.key,
							id: `hud-guide-section-${section.key}`,
							className: "hud-guide-section",
							ref: (node) => {
								if (node === null || node === undefined) delete sectionRefs.current[section.key];
								else sectionRefs.current[section.key] = node;
							},
						},
							react.createElement("h2", { className: "hud-guide-section-title" },
								react.createElement("span", null, t(section.title))),
							section.groups.map((group) => react.createElement("div", {
								key: `${section.key}-${group.key}`,
								className: "hud-guide-group",
							},
								// v0.21.2：小标题（如「模块说明」「graph 页面」）替代原来的展示 / 功能 / 设置三分法。
								react.createElement("h3", { className: "hud-guide-group-title" }, t(group.title)),
								react.createElement("ul", { className: "hud-guide-list" },
									group.items.map((item) => {
										const line = splitGuideLine(t(item));
										return react.createElement("li", { key: item, className: "hud-guide-item" },
											// 名称只取第一段，说明紧随其后，保持「名称：说明」一行读下来。
											line.name === "" ? null : react.createElement("span", { className: "hud-guide-item-name" }, `${line.name}：`),
											react.createElement("span", { className: "hud-guide-item-text" }, line.text));
									}),
									// v0.21.2：关联插件仓库地址（用量模块）——名称 + 可点击地址。
									(GUIDE_LINKS[group.links] ?? []).map((link) => react.createElement("li", { key: link.href, className: "hud-guide-item", "data-link": "true" },
										react.createElement("span", { className: "hud-guide-item-name" }, `${link.name}：`),
										react.createElement("a", {
											className: "hud-guide-link",
											href: link.href,
											target: "_blank",
											rel: "noreferrer noopener",
										}, link.href))))))))));
			}

			/**
			 * v0.20.1：「更新日志」标签页（与设置页、说明页同一弹窗）。
			 * 布局与说明页一致：左侧 240px 版本号目录 + 右侧版本卡片（分组小标题 + 要点列表）；
			 * 目录点击跳到对应版本，内容区滚动时目录自动高亮；纯展示，不发任何请求。
			 */
			function SettingsChangelog(props) {
				// v0.21.0：页面最多展示最新 20 个版本（更旧记录已从数据源删除，这里再兜底截取一次）。
				const entries = changelogEntriesForPage(CHANGELOG_ENTRIES);
				const [active, setActive] = react.useState(() => entries[0]?.version ?? "");
				const contentRef = react.useRef(null);
				const sectionRefs = react.useRef({});
				const versions = entries.map((entry) => entry.version);
				/** 读取各版本卡片相对内容区顶部的偏移；任一节点尚未就绪时返回 null（首帧与测试环境走降级路径）。 */
				const collectOffsets = () => {
					const content = contentRef.current;
					if (content === null || content === undefined) return null;
					const offsets = [];
					for (const entry of entries) {
						const node = sectionRefs.current[entry.version];
						if (node === null || node === undefined) return null;
						offsets.push((Number(node.offsetTop) || 0) - (Number(content.offsetTop) || 0));
					}
					return offsets;
				};
				const syncActive = () => {
					const content = contentRef.current;
					const offsets = collectOffsets();
					if (content === null || content === undefined || offsets === null) return;
					const next = guideActiveKey(versions, offsets, Number(content.scrollTop) || 0, 16);
					if (next !== "") setActive(next);
				};
				const jumpTo = (version) => {
					setActive(version);
					const node = sectionRefs.current[version];
					if (node !== undefined && node !== null && typeof node.scrollIntoView === "function") node.scrollIntoView({ block: "start", behavior: "smooth" });
				};
				return react.createElement("div", {
					role: "tabpanel",
					id: props.panelId,
					"aria-labelledby": props.labelledBy,
					className: "hud-settings-changelog",
				},
					// —— 左栏：版本号目录（最新在前，独立滚动）——
					react.createElement("nav", { className: "hud-guide-toc", "aria-label": t("settingsChangelogTab") },
						entries.map((entry, index) => react.createElement("button", {
							type: "button",
							key: `toc-${entry.version}`,
							className: "hud-guide-toc-item",
							"data-active": active === entry.version,
							"aria-current": active === entry.version ? "true" : undefined,
							onClick: () => jumpTo(entry.version),
						},
							// v0.21.3：版本号与「最新」徽标同组，徽标紧贴版本号右侧而不是被日期推走。
							react.createElement("span", { className: "hud-guide-toc-main" },
								react.createElement("span", { className: "hud-guide-toc-label" }, entry.version),
								index === 0 ? react.createElement("span", { className: "hud-changelog-badge hud-guide-toc-badge" }, t("changelogLatest")) : null),
							react.createElement("span", { className: "hud-guide-toc-date", title: t("changelogUpdatedAt") }, entry.date)))),
					// —— 右栏：每个版本一张卡片，卡片内按主题分组列要点 ——
					react.createElement("div", { className: "hud-guide-content", ref: contentRef, onScroll: syncActive },
						entries.map((entry, index) => react.createElement("section", {
							key: entry.version,
							id: changelogSectionId(entry.version),
							className: "hud-guide-section hud-changelog-version",
							"data-version": entry.version,
							ref: (node) => {
								if (node === null || node === undefined) delete sectionRefs.current[entry.version];
								else sectionRefs.current[entry.version] = node;
							},
						},
							react.createElement("h2", { className: "hud-guide-section-title" },
								react.createElement("span", null, entry.version),
								// 首条即当前版本，标题右侧给一个小徽标，避免误以为是最旧的记录。
								index === 0 ? react.createElement("span", { className: "hud-changelog-badge" }, t("changelogLatest")) : null,
								react.createElement("span", { className: "hud-changelog-date", title: t("changelogUpdatedAt") }, entry.date)),
							entry.groups.map((group) => react.createElement("div", {
								key: `${entry.version}-${group.title}`,
								className: "hud-changelog-group",
							},
								react.createElement("span", { className: "hud-changelog-group-title" }, t(group.title)),
								react.createElement("ul", { className: "hud-guide-list" },
									group.items.map((item) => react.createElement("li", { key: item, className: "hud-guide-item" }, t(item))))))))));
			}

			/**
			 * v0.16.0：比较「草稿设置」与默认设置，用于「恢复默认」按钮的激活态。
			 * 只比较当前实际展示的键（例如未安装 dsh-account-usage 时不存在 usage 行），
			 * 避免因为「界面上看不到的项」让按钮一直亮着。
			 * v0.18.2：纳入「HUD 面板设置」（侧位 + 两处默认开合）与「跳转」按钮开关。
			 */
			/**
			 * v0.20.0：判断「本次打开设置页后是否改过草稿」。
			 * 与 isDefaultDraft 不同：这里比较的是打开时的快照，而不是默认值。
			 */
			function sameSettingsDraft(initial, current) {
				if (initial === null || initial === undefined || current === null || current === undefined) return false;
				for (const key of Object.keys(current.modules ?? {})) {
					if ((initial.modules?.[key] !== false) !== (current.modules[key] !== false)) return false;
				}
				for (const key of USAGE_SETTING_KEYS) {
					if ((initial.usage?.[key] !== false) !== (current.usage?.[key] !== false)) return false;
				}
				if (normalizeUsageFolded(initial.usage?.folded) !== normalizeUsageFolded(current.usage?.folded)) return false;
				if (!sameOrder(normalizeModuleOrder(initial.order), normalizeModuleOrder(current.order))) return false;
				const leftContext = normalizeContextSettings(initial.context);
				const rightContext = normalizeContextSettings(current.context);
				for (const key of Object.keys(rightContext)) if (leftContext[key] !== rightContext[key]) return false;
				const leftPanel = normalizePanelSettings(initial.panel);
				const rightPanel = normalizePanelSettings(current.panel);
				for (const key of Object.keys(rightPanel)) if (leftPanel[key] !== rightPanel[key]) return false;
				const leftNote = normalizeNoteSettings(initial.note);
				const rightNote = normalizeNoteSettings(current.note);
				if (leftNote.maxCount !== rightNote.maxCount || leftNote.popupEdit !== rightNote.popupEdit) return false;
				// v0.21.0：「git变更」查看方式也参与「本次是否改过草稿」。
				if (normalizeGitSettings(initial.git).view !== normalizeGitSettings(current.git).view) return false;
				// v0.22.0：「产物」上限与格式列表（含顺序）都要比较。
				const leftOutputs = normalizeOutputSettings(initial.outputs);
				const rightOutputs = normalizeOutputSettings(current.outputs);
				if (leftOutputs.maxCount !== rightOutputs.maxCount) return false;
				// v0.23.0：手动添加开关也参与「本次是否改过草稿」。
				if (leftOutputs.manualAdd !== rightOutputs.manualAdd) return false;
				if (leftOutputs.extensions.length !== rightOutputs.extensions.length) return false;
				if (!leftOutputs.extensions.every((ext, index) => ext === rightOutputs.extensions[index])) return false;
				// v0.23.1：「插件」分页开关同样参与「本次是否改过草稿」。
				// v0.24.3：插件「每页最大展示数」也要参与（否则只改数量时「保存设置」不激活）。
				// 旧的弹窗展示开关已删除，normalizePluginsSettings 不再返回 popup，故该比较一并移除。
				const leftPlugins = normalizePluginsSettings(initial.plugins);
				const rightPlugins = normalizePluginsSettings(current.plugins);
				if (leftPlugins.paged !== rightPlugins.paged) return false;
				if (leftPlugins.pageSize !== rightPlugins.pageSize) return false;
				// v0.23.3：「MCP」分页开关同样参与；v0.24.3：每页最大展示数一并参与。
				const leftMcp = normalizeMcpSettings(initial.mcp);
				const rightMcp = normalizeMcpSettings(current.mcp);
				if (leftMcp.paged !== rightMcp.paged) return false;
				if (leftMcp.pageSize !== rightMcp.pageSize) return false;
				// v0.21.2：置顶模块同样参与（否则只改置顶时「保存设置」不会激活）。
				return normalizePinned(initial.pinned) === normalizePinned(current.pinned);
			}

			/**
			 * v0.21.0：左栏范围（模块启用状态 + 排序）是否与默认一致。
			 * 只比较当前页面实际展示的模块键（与旧判定口径一致）。
			 */
			function isDefaultModulesSettings(draft, orderDraft, visibleModuleKeys) {
				const modules = defaultModules();
				for (const key of visibleModuleKeys) if ((draft[key] !== false) !== modules[key]) return false;
				const defaultOrder = normalizeModuleOrder(null).filter((key) => visibleModuleKeys.includes(key));
				const currentOrder = orderDraft.filter((key) => visibleModuleKeys.includes(key));
				if (currentOrder.length !== defaultOrder.length) return false;
				return currentOrder.every((key, index) => key === defaultOrder[index]);
			}

			/**
			 * v0.21.0：右栏范围（用量 / 上下文 / HUD 面板 / 便笺）是否与默认一致。
			 * 相比旧的整体判定补上「面板样式」与「便笺弹窗编辑」两个字段。
			 */
			function isDefaultFeatureSettings(usageDraft, contextDraft, panelDraft, noteDraft, gitDraft, outputsDraft, pluginsDraft, mcpDraft) {
				const usage = defaultUsageDisplay();
				// 三行用量数据恒展示；不可用项虽然置灰，草稿值仍算数。
				for (const key of USAGE_SETTING_KEYS) if ((usageDraft[key] !== false) !== usage[key]) return false;
				// v0.20.1：折叠后展示信息同样参与「恢复默认」。
				if (normalizeUsageFolded(usageDraft.folded) !== usage.folded) return false;
				const defaultContext = defaultContextSettings();
				const context = normalizeContextSettings(contextDraft);
				// v0.21.2：置顶与顺序同样参与「恢复默认」的激活判定（置顶单独在 dirty 里判定）。
				if (context.barStyle !== defaultContext.barStyle || context.showStats !== defaultContext.showStats
					|| context.showUsage !== defaultContext.showUsage || context.showBreakdown !== defaultContext.showBreakdown
					|| context.pinned !== defaultContext.pinned) return false;
				const defaultPanel = defaultPanelSettings();
				const panel = normalizePanelSettings(panelDraft);
				if (panel.style !== defaultPanel.style || panel.side !== defaultPanel.side
					|| panel.newSessionOpen !== defaultPanel.newSessionOpen || panel.chatOpen !== defaultPanel.chatOpen) return false;
				// v0.20.0：「便笺」条数上限；v0.21.0：弹窗编辑开关。
				const note = normalizeNoteSettings(noteDraft);
				const defaultNote = defaultNoteSettings();
				if (note.maxCount !== defaultNote.maxCount || note.popupEdit !== defaultNote.popupEdit) return false;
				// v0.21.0：「git变更」查看方式。
				if (normalizeGitSettings(gitDraft).view !== GIT_VIEW_DEFAULT) return false;
				// v0.22.0：「产物」最大展示数量与监控格式；v0.23.0：手动添加开关。
				if (!sameOutputSettings(normalizeOutputSettings(outputsDraft))) return false;
				// v0.23.1：「插件」列表分页开关；v0.23.3：弹窗展示开关。
				if (!samePluginsSettings(normalizePluginsSettings(pluginsDraft))) return false;
				// v0.23.3：「MCP」列表分页开关。
				return sameMcpSettings(normalizeMcpSettings(mcpDraft));
			}

			/** v0.16.0：合成判定（左右两栏都等于默认才彻底复位），保留给旧测试与调用方。 */
			function isDefaultDraft(draft, usageDraft, orderDraft, contextDraft, panelDraft, noteDraft, gitDraft, outputsDraft, pluginsDraft, mcpDraft, visibleModuleKeys) {
				return isDefaultModulesSettings(draft, orderDraft, visibleModuleKeys)
					&& isDefaultFeatureSettings(usageDraft, contextDraft, panelDraft, noteDraft, gitDraft, outputsDraft, pluginsDraft, mcpDraft);
			}

			function SessionModule(props) {
				// v0.17.0：齿轮不再打开设置菜单，而是打开设置弹窗（选项一致，按模块分卡片）。
				const [settingsOpen, setSettingsOpen] = react.useState(false);
				const closeSettings = react.useCallback(() => { setSettingsOpen(false); }, []);
				const settingsDialog = settingsOpen ? react.createElement(SettingsDialog, {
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
					// v0.22.0：「产物」模块设置（最大展示数量 + 监控文件格式）。
					outputs: props.outputs,
					// v0.23.1：「插件」模块设置（列表分页展示）。
					plugins: props.plugins,
					// v0.23.3：「MCP」模块设置（列表分页展示）。
					mcp: props.mcp,
					// v0.21.2：置顶模块键（空字符串 = 未置顶）。
					pinned: props.pinnedModule,
					// v0.18.3：本页不展示的模块在左栏置灰只读（保留真实开关状态）。
					lockedModules: props.lockedModules,
					balanceAvailable: props.balanceAvailable,
					usageAvailability: props.usageAvailability,
					usageReasons: props.usageReasons,
					onClose: closeSettings,
					onConfirm: (draft, usageDraft, orderDraft, contextDraft, panelDraft, noteDraft, gitDraft, pinnedDraft, outputsDraft, pluginsDraft, mcpDraft) => {
						props.onSettingsChange(draft, usageDraft, orderDraft, contextDraft, panelDraft, noteDraft, gitDraft, pinnedDraft, outputsDraft, pluginsDraft, mcpDraft);
						closeSettings();
					},
				}) : null;
				return react.createElement("div", { className: "hud-section" },
					react.createElement("div", { className: "hud-module-head" },
						react.createElement(Icon, { name: "session" }),
						react.createElement(WorkspaceTitle, {
							workspaceTitle: props.workspaceTitle,
							workspacePath: props.workspacePath,
							// v0.24.3：名称悬停框展示「创建于 …」。
							workspaceCreatedAt: props.workspaceCreatedAt,
							canRename: props.canRenameWorkspace,
							renameReason: props.workspaceRenameReason,
							desktopAvailable: props.desktopAvailable,
							fileManager: props.fileManager,
							onRename: props.onRenameWorkspace,
							onReveal: props.onRevealWorkspace,
							onCopyPath: props.onCopyWorkspacePath,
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
							onClick: () => { props.onUsageRefresh?.(); setSettingsOpen(true); },
						}, react.createElement(Icon, { name: "settings", color: "var(--dsw-alias-label-primary)" })),
						settingsDialog),
					react.createElement("div", { className: "hud-session-meta" },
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
								// v0.24.3：名称悬停框展示会话路径与相对时间。
								sessionPath: props.sessionPath,
								sessionUpdatedAt: props.sessionUpdatedAt,
							})),
						props.providerLabel === null ? null : react.createElement("div", { className: "hud-model-row" },
							react.createElement("span", { className: "hud-model-dot" }),
							react.createElement("span", null, props.providerLabel ?? ""),
							react.createElement("span", { className: "hud-model-note" }, "")),
						props.modelBadge === null && props.agentTeamEnabled !== true ? null : react.createElement("div", { className: "hud-model-chips" },
							props.modelBadge === null ? null : react.createElement("span", {
								className: "hud-model-chip",
								"data-level": props.modelBadge.level,
								title: props.modelBadge.text,
							}, props.modelBadge.text),
							// v0.21.9：官方「智能体团队协作」开启时，在模型标签右侧追加紫色 Agent Team 标签（纯展示）。
							props.agentTeamEnabled === true ? react.createElement("span", {
								className: "hud-model-chip",
								"data-team": "true",
								title: t("sessionTeamTitle"),
							}, t("sessionTeamBadge")) : null)));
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
						}),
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
					}, moreIcon(14)));
				const hoverPath = typeof props.workspacePath === "string" ? props.workspacePath : "";
				const hoverCreated = hudCreatedLabel(props.workspaceCreatedAt);
				const hoverContent = react.createElement("div", { className: "hud-hovercard" },
					react.createElement("div", { className: "hud-hovercard-title" }, title),
					hoverPath === "" ? null : react.createElement("div", { className: "hud-hovercard-path" }, hoverPath),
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
				// v0.25.1：实时状态文字只在本组件内计算，每秒时钟不触发整个 HUD 重渲染。
				const statusLabelText = useSessionStatusLabel(props.statusKey, props.statusText, props.sessionId ?? "", props.sessionActivity ?? null, t);
				// v0.24.3：名称区容器（测距用）与官方悬停框的横向 gap。
				const nameAreaRef = react.useRef(null);
				const hoverLayout = useHoverCardLayout(nameAreaRef);
				// v0.25.1：状态标签宽度超过 HUD 面板宽度一半时换到名称下一行。
				const statusChipRef = react.useRef(null);
				const [statusWrap, setStatusWrap] = react.useState(false);
				const [statusNextLine, setStatusNextLine] = react.useState(false);
				useLayoutEffect(() => {
					if (editing) return undefined;
					const chip = statusChipRef.current;
					if (chip === null || chip === undefined || typeof chip.getBoundingClientRect !== "function") return undefined;
					let observer = null;
					const measure = () => {
						const el = statusChipRef.current;
						if (el === null || el === undefined || typeof el.getBoundingClientRect !== "function") return;
						const panel = typeof el.closest === "function" ? el.closest(".hud-panel") : null;
						if (panel === null || panel === undefined || typeof panel.getBoundingClientRect !== "function") return;
						const chipRect = el.getBoundingClientRect();
						const chipWidth = chipRect.width;
						const panelWidth = panel.getBoundingClientRect().width;
						if (!Number.isFinite(chipWidth) || !Number.isFinite(panelWidth) || panelWidth <= 0) return;
						const next = sessionStatusShouldWrap(chipWidth, panelWidth);
						setStatusWrap((prev) => (prev === next ? prev : next));
						const nameRect = nameAreaRef.current?.getBoundingClientRect?.();
						const wrapped = sessionStatusOnNextLine(chipRect, nameRect);
						setStatusNextLine((prev) => (prev === wrapped ? prev : wrapped));
					};
					measure();
					if (typeof ResizeObserver !== "undefined") {
						const panel = typeof chip.closest === "function" ? chip.closest(".hud-panel") : null;
						observer = new ResizeObserver(measure);
						observer.observe(chip);
						if (panel !== null && panel !== undefined) observer.observe(panel);
					}
					if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("resize", measure);
					const stopPanelPrefs = subscribePanelPrefs(measure);
					const stopHud = subscribeHud(measure);
					const stopSidebar = subscribeSidebar(measure);
					return () => {
						observer?.disconnect();
						if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("resize", measure);
						stopPanelPrefs();
						stopHud();
						stopSidebar();
					};
				}, [statusLabelText, props.statusKind, editing, title, props.pinned]);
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
						ref: statusChipRef,
					}, statusLabelText);
				const statusSlot = statusChip === null ? null : react.createElement("span", {
					className: "hud-status-slot",
					"data-wrap": statusWrap ? "true" : "false",
					"data-align-left": statusWrap || statusNextLine ? "true" : "false",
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
					}, moreIcon(14)));
				const hoverPath = typeof props.sessionPath === "string" ? props.sessionPath : "";
				const hoverTime = hudAgoLabel(props.sessionUpdatedAt);
				const statusState = statusDotState(props.statusKind);
				const hoverContent = react.createElement("div", { className: "hud-hovercard" },
					react.createElement("div", { className: "hud-hovercard-title" }, title),
					hoverPath === "" ? null : react.createElement("div", { className: "hud-hovercard-path" }, hoverPath),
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
			// 前两类沿用 DSH 官方 breakdown；后五类由宿主扫描当前会话的 surface 估算，
			// 再按官方 messageTokens 等比缩放，保证七段之和等于官方总量。
			const CONTEXT_CATEGORY_ROWS = [
				{ key: "system", labelKey: "contextCatSystem", color: "var(--dsw-alias-chart-system, #8b95a5)" },
				{ key: "tools", labelKey: "contextCatTools", color: "var(--dsw-alias-chart-tools, #a78bfa)" },
				{ key: "user", labelKey: "contextCatUser", color: "#22c55e" },
				{ key: "inject", labelKey: "contextCatInject", color: "#a855f7" },
				{ key: "skill", labelKey: "contextCatSkill", color: "#f97316" },
				{ key: "assistant", labelKey: "contextCatAssistant", color: "#3b82f6" },
				{ key: "tool", labelKey: "contextCatTool", color: "#14b8a6" },
			];
			// 归入「消息」的五类：官方 messageTokens 只统计它们，不含系统提示词。
			const CONTEXT_MESSAGE_KEYS = ["user", "inject", "skill", "assistant", "tool"];
			// 宿主不可用时的三行回退（与 v0.21.5 及更早版本一致）。
			const CONTEXT_PART_ROWS = [
				{ key: "systemTokens", labelKey: "contextCatSystem", color: "var(--dsw-alias-chart-system, #8b95a5)" },
				{ key: "toolsTokens", labelKey: "contextCatTools", color: "var(--dsw-alias-chart-tools, #a78bfa)" },
				{ key: "messagesTokens", labelKey: "contextCatAssistant", color: "var(--dsw-alias-chart-messages, #4d8dff)" },
			];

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
			 * 类型异常或关闭态一律按未开启处理，调用方据此静默隐藏标签。
			 */
			function isAgentTeamEnabled(projectionValues) {
				if (projectionValues === null || typeof projectionValues !== "object") return false;
				const team = projectionValues.agentTeam;
				return team !== null && typeof team === "object" && team.enabled === true;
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

			/** breakdown（可带宿主明细）→ 有颜色的分段；总量为 0 时不展示分段。 */
			function contextBreakdownParts(breakdown, detail = null) {
				if (breakdown === null || typeof breakdown !== "object") return [];
				const systemTokens = contextNumber(breakdown.systemTokens);
				const toolsTokens = contextNumber(breakdown.toolsTokens);
				const messageTokens = contextNumber(breakdown.messageTokens);
				const raw = detail !== null && typeof detail === "object" && detail.available === true ? detail.tokens : null;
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

			function ContextModule(props) {
				const pressure = props.pressure;
				const cacheHit = cacheHitPercent(props.usage);
				const settings = normalizeContextSettings(props.settings);
				// v0.21.6：七类明细由宿主扫描当前 surface 得出；拉不到时退回三段视图。
				const [detail, setDetail] = react.useState(null);
				// 本轮：宿主判定的「当前会话正在压缩」状态，随明细的 4 秒轮询一起下发。
				// 按会话 id 键控：切到别的会话时不会被上一个会话的压缩态牵连。
				const [remoteCompactingMap, setRemoteCompactingMap] = react.useState({});
				react.useEffect(() => {
					const sessionId = typeof props.sessionId === "string" ? props.sessionId : "";
					if (sessionId === "") { setDetail(null); return undefined; }
					let cancelled = false;
					const load = async () => {
						try {
							const body = await call("context/breakdown", { sessionId });
							if (cancelled) return;
							setDetail(body ?? null);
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
				const [barHover, setBarHover] = react.useState(false);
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
				// 「压缩 / 下拉」拆分按钮容器：菜单宽度与它对齐。
				const splitRef = react.useRef(null);
				const [handoffBusy, setHandoffBusy] = react.useState(false);
				// 两个半边共用禁用态：压缩中、会话运行中（与「压缩」口径一致）、交接请求进行中。
				const disabled = compacting || props.running || handoffBusy;
				const projected = contextNumber(pressure?.projectedTokens);
				const windowSize = contextNumber(pressure?.contextWindow);
				const ratio = pressure === null || projected <= 0 || windowSize <= 0 ? null : Math.min(100, (projected / windowSize) * 100);
				const usedText = pressure !== null && projected > 0 ? formatCompactTokens(projected) : "—";
				const limitText = pressure !== null && windowSize > 0 ? formatCompactTokens(windowSize) : "—";
				const countText = ratio === null ? "—" : interpolate(t("contextOccupancy"), { used: usedText, limit: limitText, percent: ratio.toFixed(1) });
				const barColor = ratio === null ? "color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)"
					: ratio <= 40 ? "var(--dsw-alias-state-success-primary)"
						: ratio <= 90 ? "var(--dsw-alias-state-warn-primary)"
							: "var(--dsw-alias-state-error-primary)";
				const segmented = (settings.barStyle === "segmented" || barHover) && parts.length > 0;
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
					// 量拆分按钮整体宽度（含下拉区），拿不到时退回下拉按钮自身的宽度。
					const splitRect = splitRef.current !== null && splitRef.current !== undefined
						&& typeof splitRef.current.getBoundingClientRect === "function"
						? splitRef.current.getBoundingClientRect()
						: null;
					const rect = splitRect ?? (typeof event?.currentTarget?.getBoundingClientRect === "function"
						? event.currentTarget.getBoundingClientRect()
						: null);
					if (rect === null) { setHandoffMenu({ x: 8, y: 8, width: 96 }); return; }
					const width = Math.max(72, Math.round(rect.width));
					setHandoffMenu({
						x: Math.max(8, Math.round(rect.right - width)),
						y: Math.round(rect.bottom + 4),
						width,
					});
				};
				/**
				 * v0.21.2：在当前会话下启动 fork 子代理生成交接文档。
				 * 子代理写完后不回传主会话（宿主侧 delivery=caller），这里只负责发起与失败提示。
				 */
				const startHandoff = async () => {
					if (disabled) return;
					const targetSession = typeof props.sessionId === "string" ? props.sessionId : "";
					if (targetSession === "") {
						toast(interpolate(t("handoffFailed"), { detail: t("contextUnavailable") }), "error");
						return;
					}
					setHandoffBusy(true);
					try {
						await call("handoff", { sessionId: targetSession, label: t("handoffLabel") });
						toast(t("handoffStarted"), "success");
					} catch (error) {
						// 宿主错误码映射成本地化文案（其余错误原样展示宿主信息）。
						const code = error?.code;
						if (code === "missing") toast(t("handoffNoAgent"), "error");
						else if (code === "unsupported") toast(t("handoffUnsupported"), "error");
						else toast(interpolate(t("handoffFailed"), { detail: error?.message ?? String(error) }), "error");
					} finally {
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
				const scheduleHideTip = () => {
					if (tip === null) { hideTip(); return; }
					armHoverTipClose(tipCloseTimerRef, globalThis, () => setTip(null));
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
				let tipNode = null;
				if (tip !== null) {
					let body = null;
					if (tip.kind === "breakdown" && parts.length > 0) {
						// v0.21.6：七类明细带占比，与 dsh-context 的图例一致。
						body = tipRows(parts.map((part) => ({
							label: part.label,
							color: part.color,
							value: `~${formatCompactTokens(part.tokens)}`,
							percent: `${part.percent.toFixed(1)}%`,
						})));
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
					}
					if (body !== null) {
						tipNode = react_dom.createPortal(react.createElement("div", {
							className: "hud-context-tip",
							role: "tooltip",
							style: tip.style,
							onMouseEnter: cancelTipClose,
							onMouseLeave: scheduleHideTip,
						}, body), document.body);
					}
				}
				const statsLineNode = statsLine === null ? null : react.createElement("div", {
					className: "hud-context-stat",
					onMouseEnter: (event) => { if (statsRows.length > 0) showTip(event, "stats"); },
					onMouseLeave: scheduleHideTip,
				},
					react.createElement(Icon, { name: "gauge", size: 14 }),
					react.createElement("span", { className: "hud-context-stat-text" }, statsLine));
				const usageLineNode = usageLine === null ? null : react.createElement("div", {
					className: "hud-context-stat",
					onMouseEnter: (event) => { if (usageRows.length > 0) showTip(event, "usage"); },
					onMouseLeave: scheduleHideTip,
				},
					react.createElement(Icon, { name: "database", size: 14 }),
					react.createElement("span", { className: "hud-context-stat-text" }, usageLine));
				/** v0.22.3：进度条节点（展开态与「折叠时保留进度条」共用同一份渲染）。 */
				const contextBarNode = react.createElement("div", {
					className: "hud-bar",
					role: "img",
					"aria-label": countText,
					onMouseEnter: (event) => { setBarHover(true); if (parts.length > 0) showTip(event, "breakdown"); },
					onMouseLeave: () => { setBarHover(false); scheduleHideTip(); },
				},
					react.createElement("div", { className: "hud-bar-track" },
						segmented
							? react.createElement("div", { className: "hud-context-segments", style: { width: `${ratio ?? 0}%` } },
								parts.filter((part) => part.tokens > 0).map((part) => react.createElement("div", {
									key: part.key,
									className: "hud-context-segment",
									style: { width: `${part.percent}%`, background: part.color },
								})))
							: react.createElement("div", { className: "hud-bar-fill", style: { width: `${ratio ?? 0}%`, background: barColor } })));
				/** v0.22.3：折叠时是否保留进度条（默认开启；开启时压缩 / 交接按钮一并隐藏）。 */
				const foldedBarVisible = props.fold === true && settings.keepBarFolded !== false;
				return react.createElement(react.Fragment, null,
					react.createElement("div", { className: "hud-section" },
						react.createElement("div", {
							className: "hud-module-head",
							"data-fold": props.fold === true,
							// 与其它模块一致：点标题行任意处都能折叠/展开。
							onClick: () => props.onFoldChange?.(props.fold !== true),
						},
							react.createElement(Icon, { name: "context" }),
							react.createElement("span", { className: "hud-module-title" }, t("contextModule")),
							react.createElement("span", { className: "hud-module-count hud-context-count", title: ratio === null ? undefined : `${formatExactTokens(projected)} / ${formatExactTokens(windowSize)}` }, countText),
							// v0.19.2：上下文模块可折叠，折叠后只保留标题行（占用率仍在标题里）。
							react.createElement("button", {
								type: "button",
								className: "hud-module-fold",
								"data-fold": props.fold === true,
								"aria-label": t(props.fold === true ? "expandModule" : "collapseModule"),
								onClick: (event) => { event.stopPropagation(); props.onFoldChange?.(props.fold !== true); },
							}, react.createElement(FoldChevron))),
						props.fold === true && !foldedBarVisible ? null : react.createElement("div", {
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
						props.fold === true || (statsLineNode === null && usageLineNode === null) ? null : react.createElement("div", { className: "hud-context-stats" },
							statsLineNode,
							usageLineNode)),
					// v0.21.2：「交接」下拉菜单（portal 到 body，不受面板 overflow 裁切）。
					handoffMenu === null ? null : react.createElement(HudMenu, {
						items: [{ key: "handoff", label: t("contextHandoff"), run: startHandoff }],
						x: handoffMenu.x,
						y: handoffMenu.y,
						// 与「压缩」按钮同宽（打开时实测写入）
						width: handoffMenu.width,
						label: t("contextHandoffMenu"),
						onClose: () => setHandoffMenu(null),
					}),
					tipNode);
			}

			// —— git 模块 ——
			/** git 文件类型徽章：按扩展名给出文本与配色 kind。 */
			function fileBadgeOf(path) {
				const base = String(path ?? "").split("/").pop() ?? "";
				const dot = base.lastIndexOf(".");
				const ext = dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
				const label = {
					js: "JS", mjs: "JS", cjs: "JS", jsx: "JS", ts: "TS", tsx: "TS", json: "{}",
					md: "MD", yml: "YML", yaml: "YML", svg: "SVG", css: "CSS", scss: "CSS", less: "CSS",
					png: "IMG", jpg: "IMG", jpeg: "IMG", gif: "IMG", webp: "IMG", ico: "IMG", lock: "LOCK",
				}[ext] ?? (ext === "" ? "FILE" : ext.toUpperCase().slice(0, 4));
				const kind = { js: "js", mjs: "js", cjs: "js", jsx: "js", ts: "ts", tsx: "ts", svg: "svg" }[ext] ?? "other";
				return { label, kind };
			}

			/** 分支引用药丸内的小图标（与 host 资产 git-branch-line.svg 同源，内联避免二次请求）。 */
			function BranchIcon(props) {
				const size = props.size ?? 12;
				return react.createElement("svg", {
					width: size, height: size, viewBox: "0 0 1024 1024", "aria-hidden": "true",
					fill: "currentColor", style: { display: "block", flex: "none" },
				}, react.createElement("path", { d: "M303.146667 648.96A128.042667 128.042667 0 1 1 213.333333 647.253333V376.746667a128.042667 128.042667 0 1 1 85.333334 0V512c35.669333-26.794667 79.957333-42.666667 128-42.666667h170.666666a128.042667 128.042667 0 0 0 123.52-94.293333 128.042667 128.042667 0 1 1 86.698667 2.730667A213.418667 213.418667 0 0 1 597.333333 554.666667h-170.666666a128.042667 128.042667 0 0 0-123.52 94.293333zM256 725.333333a42.666667 42.666667 0 1 0 0 85.333334 42.666667 42.666667 0 0 0 0-85.333334zM256 213.333333a42.666667 42.666667 0 1 0 0 85.333334 42.666667 42.666667 0 0 0 0-85.333334z m512 0a42.666667 42.666667 0 1 0 0 85.333334 42.666667 42.666667 0 0 0 0-85.333334z" }));
			}

			/** 读取按会话分键的 localStorage 对象存储（缺失/损坏 → null）。 */
			function loadJsonStorage(key) {
				try {
					const raw = globalThis.localStorage?.getItem(key);
					if (typeof raw !== "string" || raw === "") return null;
					const value = JSON.parse(raw);
					return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
				} catch { return null; }
			}
			/** 写入按会话分键的对象存储：map[sessionId] = value（仅用于无 cwd 的会话级降级路径）。 */
			function persistSessionField(key, sessionId, value) {
				try {
					const map = loadJsonStorage(key) ?? {};
					map[sessionId] = value;
					globalThis.localStorage?.setItem(key, JSON.stringify(map));
				} catch { /* 存储不可用仅内存 */ }
			}

			// —— v0.23.0：「产物」模块的手动条目 / 本会话删除记录（按会话存 localStorage）——
			/** 读取某会话在产物存储里的记录（manual 或 hidden）；缺失/损坏一律按空对象。 */
			function outputScopeRecord(storageKey, sessionId) {
				if (typeof sessionId !== "string" || sessionId === "") return {};
				const store = loadJsonStorage(storageKey) ?? {};
				const entry = store[sessionId];
				return isStorageRecord(entry) ? entry : {};
			}
			/** 写入某会话的产物记录；记录为空时删掉会话键，避免空对象长期堆积。 */
			function writeOutputScopeRecord(storageKey, sessionId, value) {
				if (typeof sessionId !== "string" || sessionId === "") return;
				const store = loadJsonStorage(storageKey) ?? {};
				if (isStorageRecord(value) && Object.keys(value).length > 0) store[sessionId] = value;
				else delete store[sessionId];
				commitStorage(storageKey, store);
			}

			/**
			 * v0.23.1：分支会话首次拉取产物时，把来源会话的手动添加/删除记录复制到当前会话。
			 * 记录只存在浏览器 localStorage、按会话分键；宿主只回报分支来源 id，复制在客户端完成。
			 * 用独立标记保证只继承一次：之后当前会话里「重现」的条目不会被父会话的隐藏记录再次挡住。
			 * @returns {boolean} 是否复制到新记录（调用方应立刻用新记录重拉一次）
			 */
			function inheritOutputScope(parentId, sessionId) {
				if (typeof parentId !== "string" || parentId === "" || parentId === sessionId) return false;
				const marker = outputScopeRecord(OUTPUT_FORK_KEY, sessionId);
				if (marker.inheritedFrom === parentId) return false;
				let seeded = false;
				for (const storageKey of [OUTPUT_MANUAL_KEY, OUTPUT_HIDDEN_KEY]) {
					const current = outputScopeRecord(storageKey, sessionId);
					if (Object.keys(current).length > 0) continue;
					const parent = outputScopeRecord(storageKey, parentId);
					if (Object.keys(parent).length === 0) continue;
					writeOutputScopeRecord(storageKey, sessionId, parent);
					seeded = true;
				}
				writeOutputScopeRecord(OUTPUT_FORK_KEY, sessionId, { inheritedFrom: parentId, at: Date.now() });
				return seeded;
			}

			/**
			 * v0.23.0：把工作区相对路径加入当前会话的产物模块（产物输入行之外的入口，如 Git 变更文件菜单）。
			 * 先查产物列表与本会话手动记录去重，再让宿主复核（outputs/resolve：realpath + 工作区围栏）；
			 * 成功后写手动记录、清隐藏记录并触发产物模块立即重拉。
			 * @returns {Promise<"ok"|"listed"|"outside"|"limit">} ok=已加入；listed=已在列表中；outside=工作区外；limit=手动条目已到上限
			 */
			async function addPathToOutputsModule(sessionId, cwd, path) {
				const record = outputScopeRecord(OUTPUT_MANUAL_KEY, sessionId);
				try {
					const body = await call("outputs", { sessionId, cwd });
					const listed = Array.isArray(body?.files) && body.files.some((file) => file?.path === path);
					if (listed || record[path] !== undefined) return "listed";
				} catch { /* 列表查询失败不阻止添加：下面 outputs/resolve 仍会校验路径 */ }
				if (Object.keys(record).length >= OUTPUT_MANUAL_MAX) return "limit";
				let resolved = null;
				try {
					resolved = await call("outputs/resolve", { sessionId, cwd, path });
				} catch (error) {
					// 旧宿主没有 outputs/resolve：不能假装成功写记录——旧宿主 `outputs` 不认 manual，
					// 写了也永远列不出来。返回 unsupported 让调用方提示重启 DSH。
					if (/unknown method/i.test(String(error?.message ?? error))) return "unsupported";
					throw error;
				}
				if (resolved?.ok !== true) {
					if (resolved?.code === "outside") return "outside";
					throw Object.assign(new Error(resolved?.message ?? ""), { code: resolved?.code ?? "failed" });
				}
				const normalized = typeof resolved.path === "string" && resolved.path !== "" ? resolved.path : path;
				writeOutputScopeRecord(OUTPUT_MANUAL_KEY, sessionId, { ...record, [normalized]: Date.now() });
				// 之前删除过的文件再次加入：清掉本会话隐藏记录，避免被隐藏表挡住。
				const hidden = outputScopeRecord(OUTPUT_HIDDEN_KEY, sessionId);
				if (hidden[normalized] !== undefined) {
					const nextHidden = { ...hidden };
					delete nextHidden[normalized];
					writeOutputScopeRecord(OUTPUT_HIDDEN_KEY, sessionId, nextHidden);
				}
				// v0.23.0：先乐观插入再重拉，点完立即在产物模块里看到该文件。
				notifyOutputsChanged(optimisticOutputEntry(resolved, normalized));
				return "ok";
			}

			// —— 工作区级键解析与读写（便笺/待办自 v0.12.0 起按工作区共享）——
			/** 合法的 localStorage 存储对象（非 null 的非数组对象）。 */
			function isStorageRecord(value) {
				return value !== null && typeof value === "object" && !Array.isArray(value);
			}
			/** 读取存储内某个键的原始记录（不校验结构，缺失/损坏 → null）。 */
			function readStorageEntry(storage, key) {
				return isStorageRecord(storage) ? (storage[key] ?? null) : null;
			}
			/** 写入存储内某个键（包含空值，用于标记「此工作区无内容」），返回同一对象。 */
			function writeStorageEntry(storage, key, value) {
				if (isStorageRecord(storage)) storage[key] = value;
				return storage;
			}
			/** 提交存储对象到 localStorage（写失败仅内存）。 */
			function commitStorage(storageKey, storage) {
				try {
					globalThis.localStorage?.setItem(storageKey, JSON.stringify(storage ?? {}));
				} catch { /* 存储不可用仅内存 */ }
			}
			/** 合并待办列表：本地条目优先且顺序不变，只补充对方独有的新增项（按 id 去重）。 */
			function mergeTodoLists(localList, remoteList) {
				const local = Array.isArray(localList) ? localList.filter((item) => item !== null && typeof item === "object" && typeof item.id === "string") : [];
				const seen = new Set(local.map((item) => item.id));
				const merged = local.slice();
				for (const item of Array.isArray(remoteList) ? remoteList : []) {
					if (item === null || typeof item !== "object" || typeof item.id !== "string" || seen.has(item.id)) continue;
					seen.add(item.id);
					merged.push(item);
				}
				return merged;
			}
			/** 待办列表结构校验（与 TodoModule 首次读取同一口径）。 */
			function normalizeTodoList(value) {
				return Array.isArray(value) ? value.filter((item) => item !== null && typeof item === "object" && typeof item.text === "string") : [];
			}
			/**
			 * 首次访问某工作区键时的一次性迁移：把候选会话的旧会话级数据按工作区归并。
			 * 便笺取 updatedAt 最新的一份；待办按条目 id 去重合并（本地优先）。
			 */
			function migrateWorkspaceScope(storage, workspaceKey, candidates) {
				if (!isStorageRecord(storage) || typeof workspaceKey !== "string" || workspaceKey.trim() === "") return { migrated: false };
				const list = Array.isArray(candidates) ? candidates.filter((id) => typeof id === "string" && id !== "") : [];
				const marks = isStorageRecord(storage[WORKSPACE_MIGRATED_KEY]) ? storage[WORKSPACE_MIGRATED_KEY] : {};
				if (marks[workspaceKey] === WORKSPACE_MIGRATED_VERSION) return { migrated: false };
				const notesById = isStorageRecord(storage[NOTES_STORAGE_KEY]) ? storage[NOTES_STORAGE_KEY] : {};
				const todosById = isStorageRecord(storage[TODOS_STORAGE_KEY]) ? storage[TODOS_STORAGE_KEY] : {};
				const stampOf = (entry) => Number.isFinite(entry.updatedAt) ? entry.updatedAt : 0;
				let best = null;
				for (const id of list) {
					const entry = notesById[id];
					if (!isStorageRecord(entry)) continue;
					// 历史便笺未写 updatedAt：给 0 兜底戳，保证「有戳的记录」优先
					const stamp = stampOf(entry);
					const explicit = Number.isFinite(entry.updatedAt);
					const bestExplicit = best !== null && Number.isFinite(best.entry.updatedAt);
					if (best === null || stamp > best.stamp || (stamp === best.stamp && explicit && !bestExplicit)) {
						best = { stamp, entry };
					}
				}
				let todos = [];
				for (const id of list) {
					const entry = todosById[id];
					if (Array.isArray(entry)) todos = mergeTodoLists(todos, entry);
				}
				const noteValue = best === null ? null : best.entry;
				const mergedNotes = { ...notesById };
				const mergedTodos = { ...todosById };
				if (noteValue !== null) mergedNotes[workspaceKey] = noteValue;
				if (todos.length > 0) mergedTodos[workspaceKey] = todos;
				const next = { ...storage };
				if (noteValue !== null) next[NOTES_STORAGE_KEY] = mergedNotes;
				if (todos.length > 0) next[TODOS_STORAGE_KEY] = mergedTodos;
				next[WORKSPACE_MIGRATED_KEY] = { ...marks, [workspaceKey]: WORKSPACE_MIGRATED_VERSION };
				return { migrated: true, storage: next, note: noteValue, todos };
			}
			/**
			 * 工作区级待办写入（差量语义，避免删除被归并复活）：
			 * 写入前重读最新存储，先按 id 移除本次删除的条目（removed / cleared），
			 * 再按 id 归并本次新增的条目 —— 因此同工作区其它会话/标签页新增的条目
			 * 不会因本会话的旧快照被覆盖，而本会话的删除也不会被存储里的旧内容复活。
			 * @param nextList 本次操作后的列表（调用方内存态）
			 * @param removedIds 本次显式删除的条目 id 集合
			 * @param options.cleared 本次是否为「清空」操作：即使 nextList 为空也要落盘，
			 *        删除存储里的旧条目（否则空列表会被当成未操作而保留旧数据）
			 * @returns 实际落盘的列表（调用方用它同步内存态）
			 */
			function persistWorkspaceTodos(storageKey, workspaceKey, nextList, removedIds, options = {}) {
				if (typeof workspaceKey !== "string" || workspaceKey === "") return nextList;
				const list = Array.isArray(nextList) ? nextList : [];
				const removed = removedIds instanceof Set ? removedIds : new Set(Array.isArray(removedIds) ? removedIds : []);
				if (list.length === 0 && removed.size === 0 && options.cleared !== true) return list;
				const storage = loadJsonStorage(storageKey) ?? {};
				const stored = readStorageEntry(storage, workspaceKey);
				const remote = (Array.isArray(stored) ? stored : []).filter((item) => item !== null && typeof item === "object" && !removed.has(item.id));
				const merged = mergeTodoLists(list, remote);
				writeStorageEntry(storage, workspaceKey, merged);
				commitStorage(storageKey, storage);
				return merged;
			}
			/**
			 * 会话/工作区快照 → 工作区级存储键。
			 * 会话自身 cwd 优先（与宿主 sidebar 的分组口径一致），其次工作区实体 path；
			 * 两者都不可用 → null，调用方降级为会话级隔离（不跨项目共享）。
			 */
			function resolveWorkspaceKey(cwd, workspaceItems) {
				if (typeof cwd === "string" && cwd !== "") return cwd;
				const items = Array.isArray(workspaceItems) ? workspaceItems : [];
				let fallback = null;
				for (const item of items) {
					if (item === null || typeof item !== "object" || typeof item.path !== "string" || item.path === "") continue;
					if (item.path === cwd) return item.path;
					if (fallback === null) fallback = item.path;
				}
				return fallback;
			}
			/** 工作区中存活的会话 id（排除已归档），按最近更新倒序。 */
			function liveSessionsOf(snapshot, workspace, archived) {
				const ids = Array.isArray(workspace?.sessionIds) ? workspace.sessionIds : [];
				const rows = [];
				for (const id of ids) {
					if (typeof id !== "string" || id === "" || archived.has(id)) continue;
					const row = snapshot?.byId?.[id];
					if (row === undefined || row === null) continue;
					rows.push({ id, updatedAt: Number.isFinite(row.updatedAt) ? row.updatedAt : 0 });
				}
				rows.sort((left, right) => right.updatedAt - left.updatedAt);
				return rows.map((row) => row.id);
			}
			/**
			 * v0.24.3：工作区创建时间戳。宿主条目里的 createdAt 可能是 ISO 字符串或毫秒数，
			 * 取不到时返回 null，悬停框据此省略「创建于」这一行（与官方的省略规则一致）。
			 */
			function workspaceCreationStamp(item) {
				const raw = item === null || item === undefined ? undefined : item.createdAt;
				if (typeof raw === "number" && Number.isFinite(raw)) return raw;
				if (typeof raw === "string" && raw !== "") {
					const parsed = Date.parse(raw);
					return Number.isFinite(parsed) ? parsed : null;
				}
				return null;
			}

			/**
			 * 解析「目标工作区」：工作区级存储键 + git 模块与便笺「发送到对话」的代理会话。
			 * current 存在时用其 cwd；新建会话页用最近更新的非空工作区。
			 */
			function resolveTargetWorkspace(snapshot, workspaceItems, current) {
				if (arguments.length < 3) current = snapshot?.current;
				// v0.18.1：额外回传 workspaceId / workspacePath，供工作区标题菜单做重命名与定位。
				// v0.24.3：额外回传 workspaceCreatedAt，供名称悬停框展示「创建于 …」。
				const empty = { path: null, candidates: [], gitSessionId: null, sendSessionId: null, workspaceTitle: null, workspaceId: null, workspacePath: null, workspaceCreatedAt: null };
				const items = Array.isArray(workspaceItems) ? workspaceItems : [];
				const row = current === undefined || current === null ? null : (snapshot?.byId?.[current] ?? null);
				const archived = new Set(Array.isArray(snapshot?.archivedSessionIds) ? snapshot.archivedSessionIds : []);
				if (row !== null && typeof row.cwd === "string" && row.cwd !== "") {
					const owner = items.find((item) => item !== null && typeof item === "object" && item.path === row.cwd) ?? null;
					return {
						path: row.cwd,
						candidates: [current, ...liveSessionsOf(snapshot, owner, archived).filter((id) => id !== current)],
						gitSessionId: current,
						sendSessionId: current,
						workspaceTitle: typeof owner?.title === "string" && owner.title !== "" ? owner.title : null,
						workspaceId: typeof owner?.workspaceId === "string" && owner.workspaceId !== "" ? owner.workspaceId : null,
						workspacePath: typeof owner?.path === "string" && owner.path !== "" ? owner.path : null,
						workspaceCreatedAt: workspaceCreationStamp(owner),
					};
				}
				const ordered = items
					.filter((item) => item !== null && typeof item === "object" && typeof item.path === "string" && item.path !== "")
					.map((item) => ({ item, ids: liveSessionsOf(snapshot, item, archived) }))
					.filter((entry) => entry.ids.length > 0)
					.sort((left, right) => {
						const leftStamp = Number.isFinite(left.item.updatedAt) ? left.item.updatedAt : 0;
						const rightStamp = Number.isFinite(right.item.updatedAt) ? right.item.updatedAt : 0;
						return rightStamp - leftStamp;
					});
				const chosen = ordered[0];
				if (chosen === undefined) return empty;
				return {
					path: chosen.item.path,
					candidates: chosen.ids,
					gitSessionId: chosen.ids[0],
					sendSessionId: chosen.ids[0],
					workspaceTitle: typeof chosen.item.title === "string" && chosen.item.title !== "" ? chosen.item.title : null,
					workspaceId: typeof chosen.item.workspaceId === "string" && chosen.item.workspaceId !== "" ? chosen.item.workspaceId : null,
					workspacePath: typeof chosen.item.path === "string" && chosen.item.path !== "" ? chosen.item.path : null,
					workspaceCreatedAt: workspaceCreationStamp(chosen.item),
				};
			}

			// —— 标题菜单项（v0.18.1）——
			// 纯函数构建菜单项：组件只负责定位与渲染，测试可直接断言可用性与回调。
			/**
			 * v0.22.3：文件管理器定位文案（工作区、产物、Git 三个菜单共用）：
			 * macOS 用 Finder，Windows 用资源管理器，识别不到时退回「文件夹」。
			 */
			function revealFolderLabel(t, fileManager) {
				return fileManager === "finder" ? t("workspaceMenuRevealFinder")
					: fileManager === "explorer" ? t("workspaceMenuRevealExplorer")
						: t("workspaceMenuRevealFolder");
			}
			/** 工作区菜单项：重命名 / 在文件管理器中显示 / 复制路径。 */
			function workspaceMenuItems(props) {
				const t = props.t;
				const revealLabel = revealFolderLabel(t, props.fileManager);
				const hasPath = typeof props.workspacePath === "string" && props.workspacePath !== "";
				const renameReason = props.canRename === true ? undefined : (props.renameReason ?? t("workspaceRenameServiceDown"));
				const revealReason = props.desktopAvailable !== true ? t("revealUnavailable") : (hasPath ? undefined : t("workspacePathMissing"));
				return [
					{
						key: "rename",
						label: t("workspaceMenuRename"),
						icon: { official: "IconEditOutlineRegular", asset: "rename" },
						disabled: props.canRename !== true,
						reason: renameReason,
						run: () => { props.onRename?.(); },
					},
					{
						key: "reveal",
						label: revealLabel,
						icon: { asset: "folder" },
						disabled: revealReason !== undefined,
						reason: revealReason,
						run: () => { props.onReveal?.(); },
					},
					{
						key: "copy-path",
						label: t("workspaceMenuCopyPath"),
						icon: { asset: "copy" },
						// v0.18.7：与「重命名 / 在文件管理器中显示」分组，复制类操作前加分割线。
						separatorBefore: true,
						disabled: !hasPath,
						reason: hasPath ? undefined : t("workspacePathMissing"),
						run: () => { props.onCopyPath?.(); },
					},
				];
			}

			/** 会话菜单项：置顶/取消置顶、重命名、分支会话、复制会话 ID、复制会话名称。 */
			function sessionMenuItems(props) {
				const t = props.t;
				const pinned = props.pinned === true;
				const pinReason = props.canPin === true ? undefined : (props.pinReason ?? t("sessionPinUnavailable"));
				return [
					{
						key: "pin",
						label: pinned ? t("sessionMenuUnpin") : t("sessionMenuPin"),
						icon: pinned ? { official: "IconPinFillRegular" } : { official: "IconPinOutlineRegular" },
						disabled: props.canPin !== true,
						reason: pinReason,
						run: () => { props.onTogglePin?.(!pinned); },
					},
					{
						key: "rename",
						label: t("sessionMenuRename"),
						icon: { official: "IconEditOutlineRegular", asset: "rename" },
						disabled: props.canRename !== true,
						reason: props.canRename === true ? undefined : t("sessionRenameUnavailable"),
						run: () => { props.onRename?.(); },
					},
					{
						key: "fork",
						label: t("sessionMenuFork"),
						icon: { official: "IconBranchOutlineRegular", asset: "git-branch" },
						disabled: props.canFork !== true,
						reason: props.canFork === true ? undefined : t("sessionForkUnavailable"),
						run: () => { props.onFork?.(); },
					},
					{
						key: "copy-id",
						label: t("sessionMenuCopyId"),
						icon: { asset: "copy" },
						separatorBefore: true,
						disabled: props.canCopy !== true,
						run: () => { props.onCopyId?.(); },
					},
					{
						key: "copy-name",
						label: t("sessionMenuCopyName"),
						icon: { asset: "copy" },
						disabled: props.canCopy !== true,
						run: () => { props.onCopyName?.(); },
					},
					{
						// v0.19.2：最下方新增「归档会话」，与复制类操作之间用分割线分组。
						key: "archive",
						label: t("sessionMenuArchive"),
						icon: { official: "IconArchiveOutlineRegular" },
						separatorBefore: true,
						disabled: props.canArchive !== true,
						reason: props.canArchive === true ? undefined : t(props.archived === true ? "sessionArchiveArchived" : "sessionArchiveUnavailable"),
						run: () => { props.onArchive?.(); },
					},
				];
			}

			/** 新建会话页的面板模块筛选：与用户模块设置取交集，并剔除该页无数据源的模块。
			 *  git 不再按「工作区是否仓库」隐藏：无仓库时模块内提供「初始化仓库」（见 GitModule）。 */
			function panelVisibleModules(settings, newSession) {
				const normalized = settings !== null && typeof settings === "object" ? settings : null;
				const flagOf = (key) => normalized === null ? true : normalized[key] !== false;
				const modules = {};
				for (const key of MODULE_KEYS) {
					modules[key] = newSession
						? flagOf(key) && NEW_SESSION_MODULE_KEYS.includes(key)
						: flagOf(key);
				}
				return modules;
			}

			/** 复制文本：优先 Clipboard API，失败回退 execCommand。 */
			async function writeClipboard(text) {
				try {
					if (typeof navigator !== "undefined" && navigator.clipboard !== undefined) {
						await navigator.clipboard.writeText(text);
						return true;
					}
				} catch { /* 尝试回退 */ }
				try {
					if (typeof document === "undefined") return false;
					const area = document.createElement("textarea");
					area.value = text;
					area.setAttribute("readonly", "");
					area.style.position = "fixed";
					area.style.left = "-9999px";
					document.body.appendChild(area);
					area.select();
					const ok = document.execCommand("copy");
					area.remove();
					return ok === true;
				} catch { return false; }
			}

			/** 复制指定文本并按类型给出成功/失败提示（v0.18.1 菜单复制项共用）。 */
			async function copyWithToast(text, doneLabel) {
				if (typeof text !== "string" || text === "") {
					toast(interpolate(t("copyFailed"), { detail: t("workspacePathMissing") }), "error");
					return false;
				}
				const ok = await writeClipboard(text);
				if (ok) toast(doneLabel, "success");
				else toast(interpolate(t("copyFailed"), { detail: "clipboard unavailable" }), "error");
				return ok;
			}

			// 拖拽时浏览器默认会生成一张跟随鼠标的元素快照；列表内部已有虚线占位与让位动画，
			// 再叠加原生快照就会出现两个重叠的拖动项。用 1x1 透明图替换快照。
			const TRANSPARENT_DRAG_IMAGE = (() => {
				try {
					if (typeof globalThis.Image !== "function") return null;
					const image = new globalThis.Image();
					image.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
					return image;
				} catch { return null; }
			})();
			/** 隐藏原生拖拽幽灵图；不支持 setDragImage 的环境保持浏览器默认行为。 */
			function suppressNativeDragImage(event) {
				const transfer = event?.dataTransfer;
				if (transfer === null || transfer === undefined || typeof transfer.setDragImage !== "function") return false;
				if (TRANSPARENT_DRAG_IMAGE === null) return false;
				try {
					transfer.setDragImage(TRANSPARENT_DRAG_IMAGE, 0, 0);
					return true;
				} catch { return false; }
			}

			/** 图形化 git 提交图：左侧泳道（CSS/SVG 混排）+ 右侧提交行。
			 *  行点击展开文件抽屉（参考 UI），右键打开复制菜单。 */
			const GIT_FILE_H = 26;
			const GIT_DRAWER_PAD = 12;
			const GIT_DRAWER_MAX = 240;
			// AI 生成提交信息的二次确认窗口（3 秒），交互与便笺「清空 → 确认?」一致。
			const GIT_AI_CONFIRM_MS = 3000;
			/** 提交的可见引用（排除 HEAD 符号引用）：本地/远程分支与标签。 */
			function visibleCommitRefs(commit) {
				return Array.isArray(commit?.refs) ? commit.refs.filter((ref) => ref.kind !== "head") : [];
			}
			function GitGraphView(props) {
				const commits = Array.isArray(props.commits) ? props.commits : [];
				const hasMore = props.hasMore === true;
				const loadingMore = props.loadingMore === true;
				const loadError = props.loadError ?? "";
				const onLoadMore = typeof props.onLoadMore === "function" ? props.onLoadMore : null;
				const onMergeCommit = typeof props.onMergeCommit === "function" ? props.onMergeCommit : null;
				const mergeBusy = props.mergeBusy === true;
				const onResetCommit = typeof props.onResetCommit === "function" ? props.onResetCommit : null;
				const onResetStatus = typeof props.onResetStatus === "function" ? props.onResetStatus : null;
				const resetBusy = props.resetBusy === true;
				const onCreateBranch = typeof props.onCreateBranch === "function" ? props.onCreateBranch : null;
				const branchCreateBusy = props.branchCreateBusy === true;
				const currentBranch = typeof props.currentBranch === "string" ? props.currentBranch : null;
				// 「加载更多」按钮的显隐走迟滞判定：按钮位于滚动容器内，挂载后会把
				// scrollHeight 抬高约 32–44px，用单一阈值会在挂载/卸载之间反复抖动。
				const [moreVisible, setMoreVisible] = react.useState(false);
				const graphRef = react.useRef(null);
				const colW = 16;
				const headH = 40;
				const dotY = headH / 2;
				const layout = mirrorLayoutGraph(commits);
				const width = layout.cols * colW;
				const [expanded, setExpanded] = react.useState(null);
				const [menu, setMenu] = react.useState(null);
				/**
				 * 归一化「从此处创建分支」输入行状态：菜单初始态或历史状态可能不含 branchCreate 字段，
				 * 统一收敛为 null，杜绝把 undefined 当成「已展开」而读取 .text 抛错。
				 */
				const branchCreate = menu !== null && menu.branchCreate !== null && menu.branchCreate !== undefined ? menu.branchCreate : null;
				const [tip, setTip] = react.useState(null);
				const tipTimer = react.useRef(null);
				const tipCloseTimer = react.useRef(null);
				// v0.25.1：提交展开后的变更文件行也使用 0.2s 外侧路径提示，不再依赖原生 title。
				const [fileTip, setFileTip] = react.useState(null);
				const fileTipTimer = react.useRef(null);
				const fileTipCloseTimer = react.useRef(null);
				const menuRef = react.useRef(null);
				const menuItemRefs = react.useRef([]);
				const headRefs = react.useRef({});
				// v0.22.3：「定位到 Head」的闪烁高亮与已处理序号（同一按钮点击只定位一次）。
				const [flashHash, setFlashHash] = react.useState(null);
				const locateHandledRef = react.useRef(0);
				/** 输入行是否展开：菜单级 Escape 处理器在捕获阶段最先执行，需用 ref 读取最新值而非过期闭包。 */
				const branchCreateOpenRef = react.useRef(false);

				const laneOf = (index) => `var(--hud-lane-${index % 6})`;
				const colX = (lane) => lane * colW + colW / 2;

				const closeMenu = (refocus) => {
					const owner = menu === null ? null : menu.commit;
					setMenu(null);
					if (refocus === true && owner !== null) headRefs.current[owner.hash]?.focus();
				};

				// 菜单打开期间：外部点击 / Escape（捕获阶段阻断，防误关弹窗）/ 窗口变化 → 关闭
				react.useEffect(() => {
					if (menu === null) return undefined;
					const onDown = (event) => {
						if (menuRef.current !== null && menuRef.current.contains(event.target)) return;
						closeMenu(false);
					};
					const onKey = (event) => {
						if (isImeComposing(event)) return;
						if (event.key !== "Escape") return;
						event.stopPropagation();
						// 输入行展开时 Escape 先取消输入行（等价「取消」按钮），再按一次才关闭整个菜单
						if (branchCreateOpenRef.current === true) { cancelBranchCreate(); return; }
						closeMenu(true);
					};
					const onViewport = () => closeMenu(false);
					document.addEventListener("mousedown", onDown);
					document.addEventListener("keydown", onKey, true);
					globalThis.window?.addEventListener("resize", onViewport);
					globalThis.window?.addEventListener("blur", onViewport);
					menuItemRefs.current[0]?.focus();
					return () => {
						document.removeEventListener("mousedown", onDown);
						document.removeEventListener("keydown", onKey, true);
						globalThis.window?.removeEventListener("resize", onViewport);
						globalThis.window?.removeEventListener("blur", onViewport);
					};
				}, [menu === null ? null : menu.commit.hash]);

				const clearTip = () => {
					if (tipTimer.current !== null) {
						globalThis.clearTimeout(tipTimer.current);
						tipTimer.current = null;
					}
					cancelHoverTipClose(tipCloseTimer, globalThis);
					setTip(null);
					if (fileTipTimer.current !== null) {
						globalThis.clearTimeout(fileTipTimer.current);
						fileTipTimer.current = null;
					}
					cancelHoverTipClose(fileTipCloseTimer, globalThis);
					setFileTip(null);
				};
				const cancelTipClose = () => cancelHoverTipClose(tipCloseTimer, globalThis);
				/** 离开提交行或提交摘要：已展示的延迟收起；尚未打开的立即取消。 */
				const scheduleTipClose = () => {
					if (tip === null) {
						if (tipTimer.current !== null) {
							globalThis.clearTimeout(tipTimer.current);
							tipTimer.current = null;
						}
						return;
					}
					armHoverTipClose(tipCloseTimer, globalThis, () => setTip(null));
				};
				const cancelFileTipClose = () => cancelHoverTipClose(fileTipCloseTimer, globalThis);
				/** 离开提交抽屉文件行或路径提示：已展示的延迟收起；尚未打开的立即取消。 */
				const scheduleFileTipClose = () => {
					if (fileTip === null) {
						if (fileTipTimer.current !== null) {
							globalThis.clearTimeout(fileTipTimer.current);
							fileTipTimer.current = null;
						}
						return;
					}
					armHoverTipClose(fileTipCloseTimer, globalThis, () => setFileTip(null));
				};

				// 卸载时清掉悬停定时器，避免泄漏
				react.useEffect(() => () => {
					if (tipTimer.current !== null) globalThis.clearTimeout(tipTimer.current);
					if (fileTipTimer.current !== null) globalThis.clearTimeout(fileTipTimer.current);
					cancelHoverTipClose(tipCloseTimer, globalThis);
					cancelHoverTipClose(fileTipCloseTimer, globalThis);
				}, []);
				react.useEffect(() => {
					if (tip === null && fileTip === null) return undefined;
					const stopPanelPrefs = subscribePanelPrefs(clearTip);
					const stopHud = subscribeHud(clearTip);
					const stopSidebar = subscribeSidebar(clearTip);
					return () => {
						stopPanelPrefs();
						stopHud();
						stopSidebar();
					};
				}, [tip, fileTip]);

				/**
				 * v0.22.3：「定位到 Head」——按 HEAD 引用（回退当前分支引用）找到提交并滚到视口中间，
				 * 同时短暂高亮该行。目标尚未加载时继续「加载更多」，加载完仍没有就结束本次定位。
				 */
				react.useEffect(() => {
					const nonce = props.locateHeadNonce ?? 0;
					if (nonce <= 0 || locateHandledRef.current === nonce) return undefined;
					const headCommit = commits.find((commit) => Array.isArray(commit.refs) && commit.refs.some((ref) => ref.kind === "head"))
						?? (currentBranch === null
							? undefined
							: commits.find((commit) => Array.isArray(commit.refs) && commit.refs.some((ref) => ref.kind === "branch" && ref.text === currentBranch)));
					if (headCommit === undefined) {
						// 下一页加载失败后不再自动重试，避免「失败→重试」死循环；用户可再点一次按钮。
						if (hasMore && loadingMore !== true && loadError === "" && onLoadMore !== null) onLoadMore();
						else locateHandledRef.current = nonce;
						return undefined;
					}
					locateHandledRef.current = nonce;
					const target = headRefs.current[headCommit.hash];
					if (target !== null && target !== undefined && typeof target.scrollIntoView === "function") {
						target.scrollIntoView({ block: "center", behavior: "smooth" });
					}
					setFlashHash(headCommit.hash);
					const timer = globalThis.setTimeout(() => {
						setFlashHash((prev) => (prev === headCommit.hash ? null : prev));
					}, 1500);
					return () => globalThis.clearTimeout(timer);
				}, [props.locateHeadNonce, commits, hasMore, loadingMore, loadError, currentBranch]);

				/** 悬停 500ms 后显示完整提交信息提示；离开后延迟收起，点击/滚动立即取消。 */
				const hoverTip = (event, commit) => {
					cancelTipClose();
					if (tip !== null && tip.commit?.hash === commit.hash) return;
					clearTip();
					const anchorEl = event?.currentTarget ?? null;
					tipTimer.current = globalThis.setTimeout(() => {
						tipTimer.current = null;
						const style = hudOutsideTipStyle(anchorEl, 460);
						if (style === null) return;
						setTip({ style, commit });
					}, 500);
				};
				/** 提交抽屉里的变更文件行：悬停 0.2s 后把完整路径贴到面板外侧。 */
				const hoverFileTip = (event, file) => {
					cancelFileTipClose();
					const text = file.oldPath === null || file.oldPath === undefined ? file.path : `${file.oldPath} → ${file.path}`;
					if (fileTip !== null && fileTip.text === text) return;
					clearTip();
					const anchorEl = event?.currentTarget ?? null;
					fileTipTimer.current = globalThis.setTimeout(() => {
						fileTipTimer.current = null;
						if (anchorEl?.isConnected === false) return;
						const style = hudOutsideTipStyle(anchorEl, 520);
						if (style === null) return;
						setFileTip({ text, style });
					}, FILE_TIP_DELAY_MS);
				};
				const openMenu = (event, commit) => {
					event.preventDefault();
					clearTip();
					const margin = 8;
					const menuW = 238;
					const menuH = 9 * 31 + 48; // 3 项复制 + 合并 + 创建分支 + 3 项 reset + 2 条分隔线
					const x = Math.max(margin, Math.min(event.clientX, globalThis.innerWidth - menuW - margin));
					const y = Math.max(margin, Math.min(event.clientY, globalThis.innerHeight - menuH - margin));
					menuItemRefs.current = [];
					setMenu({ x, y, commit, reset: { allowed: null, code: "checking" }, confirmMode: null, branchCreate: null });
					if (onResetStatus !== null) {
						onResetStatus(commit).then((status) => {
							setMenu((prev) => prev !== null && prev.commit.hash === commit.hash
								? { ...prev, reset: { allowed: status?.allowed === true, code: status?.code ?? null } }
								: prev);
						}).catch(() => {
							setMenu((prev) => prev !== null && prev.commit.hash === commit.hash
								? { ...prev, reset: { allowed: false, code: "check-failed" } }
								: prev);
						});
					}
				};

				const runCopy = async (kind) => {
					if (menu === null) return;
					const commit = menu.commit;
					const text = kind === "short" ? commit.hash.slice(0, 7) : kind === "full" ? commit.hash : commit.subject;
					const ok = await writeClipboard(text);
					closeMenu(false);
					if (ok) toast(kind === "short" ? t("copiedShortHash") : kind === "full" ? t("copiedFullHash") : t("copiedMessage"), "success");
					else toast(interpolate(t("copyFailed"), { detail: "clipboard unavailable" }));
				};

				/** 单行泳道 SVG：贯穿线、入线、直行线、合并弯线、圆点（viewBox 与像素一致，无拉伸）。 */
				const renderLane = (row, rowH, open) => {
					const shapes = [];
					for (const k of row.passThrough) {
						shapes.push(react.createElement("line", {
							key: `p${k}`, x1: colX(k), y1: 0, x2: colX(k), y2: rowH,
							stroke: laneOf(k), strokeWidth: 2,
						}));
					}
					if (row.continued) {
						shapes.push(react.createElement("line", { key: "in", x1: colX(row.col), y1: 0, x2: colX(row.col), y2: dotY, stroke: laneOf(row.lane), strokeWidth: 2 }));
					}
					if (row.straight) {
						shapes.push(react.createElement("line", { key: "out", x1: colX(row.col), y1: dotY, x2: colX(row.col), y2: rowH, stroke: laneOf(row.lane), strokeWidth: 2 }));
					}
					for (const edge of row.edges) {
						const px = colX(edge.to);
						shapes.push(react.createElement("path", {
							key: `e${edge.to}`, d: `M ${colX(row.col)} ${dotY} C ${colX(row.col)} ${dotY + 14}, ${px} ${dotY + 14}, ${px} ${rowH}`,
							fill: "none", stroke: laneOf(row.lane), strokeWidth: 2,
						}));
					}
					const isHead = Array.isArray(row.commit?.refs) && row.commit.refs.some((ref) => ref.kind === "head");
					const r = isHead ? (open ? 7.5 : 6.5) : (open ? 6 : 4.5);
					shapes.push(react.createElement("circle", {
						key: "dot", cx: colX(row.col), cy: dotY, r,
						fill: isHead ? "#fff" : laneOf(row.lane),
						stroke: isHead ? laneOf(row.lane) : (open ? "var(--hud-surface-bg)" : "none"),
						strokeWidth: isHead ? 2.5 : (open ? 2.5 : 0),
					}));
					return react.createElement("svg", { className: "hud-git-lane-svg", width, height: rowH, viewBox: `0 0 ${width} ${rowH}`, "aria-hidden": "true" }, ...shapes);
				};

				/** 文件抽屉行：类型徽章 + 文件名 + 目录 + 状态字母。 */
				const renderFiles = (commit) => {
					const files = Array.isArray(commit.files) ? commit.files : [];
					if (files.length === 0) {
						return react.createElement("div", { className: "hud-git-file-empty" }, t("graphFilesNone"));
					}
					return files.map((file) => {
						const badge = fileBadgeOf(file.path);
						const slash = file.path.lastIndexOf("/");
						const name = slash >= 0 ? file.path.slice(slash + 1) : file.path;
						const dir = slash >= 0 ? file.path.slice(0, slash + 1) : "";
						return react.createElement("div", {
							className: "hud-git-file",
							key: `${file.status}:${file.path}`,
							onMouseEnter: (event) => hoverFileTip(event, file),
							onMouseLeave: scheduleFileTipClose,
						},
							react.createElement("span", { className: "hud-git-file-badge", "data-kind": badge.kind }, badge.label),
							react.createElement("span", { className: "hud-git-file-name" }, name),
							react.createElement("span", { className: "hud-git-file-dir" }, dir),
							react.createElement("span", { className: "hud-git-file-status", "data-kind": file.status }, file.status));
					});
				};

				const resetAvailabilityText = (status) => {
					switch (status?.code) {
						case "current-head": return t("gitResetCurrentHead");
						case "not-current-ancestor": return t("gitResetNotCurrentAncestor");
						case "detached-head": return t("gitResetDetachedHead");
						case "operation-in-progress": return t("gitResetOperationInProgress");
						case "check-failed": return t("gitResetCheckFailed");
						default: return t("gitResetChecking");
					}
				};
				const cancelMenuConfirmation = () => setMenu((prev) => prev === null ? prev : { ...prev, confirmMode: null });
				const renderMenuConfirmation = (kind, onConfirm, disabled, title) => react.createElement("div", {
					className: kind === "merge" ? "hud-git-menu-merge-confirm" : "hud-git-menu-reset-confirm",
					key: kind,
				},
					// v0.22.1：二次确认改为「取消在左、确认在右」，与系统对话框按钮顺序一致。
					react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-cancel", disabled,
						onClick: cancelMenuConfirmation,
					}, t("gitResetCancel")),
					react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-confirm", disabled, title,
						onClick: onConfirm,
					}, t("gitResetConfirm")));
				const executeMerge = () => {
					if (menu === null || menu.confirmMode !== "merge" || mergeBusy || resetBusy || onMergeCommit === null) return;
					const target = menu.commit;
					closeMenu(false);
					if (target !== null && target !== undefined && typeof target.hash === "string" && target.hash !== "") onMergeCommit(target);
				};
				const renderMergeItem = () => {
					if (menu === null) return null;
					if (menu.confirmMode === "merge") return renderMenuConfirmation("merge", executeMerge, mergeBusy || resetBusy);
					const disabled = mergeBusy || resetBusy || menu.confirmMode !== null || branchCreate !== null || onMergeCommit === null;
					return react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-item",
						ref: (el) => { menuItemRefs.current[3] = el; }, disabled,
						onClick: () => setMenu((prev) => prev === null ? prev : { ...prev, confirmMode: "merge" }),
					}, react.createElement(Icon, { name: "git-merge", size: 13 }), react.createElement("span", null, t("gitMergeToCurrent")));
				};
				/** 「从此处创建分支」：收起态为普通菜单项，展开态在原位替换为 输入框 + 取消/确认图标按钮。 */
				const cancelBranchCreate = () => {
					setMenu((prev) => prev === null ? prev : { ...prev, branchCreate: null });
					menuItemRefs.current[4]?.focus();
				};
				branchCreateOpenRef.current = branchCreate !== null;
				const createBranchHere = async () => {
					if (menu === null || branchCreate === null || branchCreateBusy || onCreateBranch === null) return;
					const name = branchCreate.text.trim();
					if (name === "") return;
					// 失败时不关闭菜单：输入行保持展开且文本保留，便于改名后重试
					const succeeded = await onCreateBranch(menu.commit, name);
					if (succeeded === true) closeMenu(false);
				};
				const renderBranchCreateItem = () => {
					if (menu === null) return null;
					// 守卫复用菜单打开时已有的 reset-status 预检：Git 续作进行中，或首次检查未返回时置灰
					const blocked = menu.reset?.code === "operation-in-progress" || (onResetStatus !== null && menu.reset?.allowed === null);
					if (branchCreate !== null) {
						const text = branchCreate.text;
						return react.createElement("div", { className: "hud-git-menu-branch-create", key: "branch-create" },
							react.createElement("input", {
								...IME_INPUT_PROPS,
								type: "text",
								className: "hud-branch-add-input",
								value: text,
								autoFocus: true,
								disabled: branchCreateBusy,
								placeholder: t("gitBranchAddPlaceholder"),
								"aria-label": t("gitBranchCreateHere"),
								onChange: (event) => setMenu((prev) => prev === null || prev.branchCreate === null || prev.branchCreate === undefined ? prev : { ...prev, branchCreate: { text: event.target.value } }),
								onKeyDown: (event) => {
									if (isImeComposing(event)) return;
									// Enter 不触发创建（按需求仅由「确认」按钮提交）；Escape 交给菜单级处理器取消输入行
									if (event.key === "Enter") event.preventDefault();
								},
							}),
							react.createElement("button", {
								type: "button", className: "hud-ic-btn", disabled: branchCreateBusy,
								title: t("gitCancel"), "aria-label": t("gitCancel"), onClick: cancelBranchCreate,
							}, react.createElement(Icon, { name: "close", size: 14 })),
							react.createElement("button", {
								type: "button", className: "hud-ic-btn", "data-kind": "confirm",
								title: t("gitBranchAddConfirm"), "aria-label": t("gitBranchAddConfirm"),
								disabled: text.trim() === "" || branchCreateBusy,
								onClick: createBranchHere,
							}, react.createElement(Icon, { name: "check", size: 14 })));
					}
					const disabled = mergeBusy || resetBusy || branchCreateBusy || menu.confirmMode !== null || onCreateBranch === null || blocked;
					return react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-item",
						ref: (el) => { menuItemRefs.current[4] = el; }, disabled,
						title: blocked ? t("gitBranchCreateBlocked") : undefined,
						onClick: () => setMenu((prev) => prev === null ? prev : { ...prev, branchCreate: { text: "" } }),
					}, react.createElement(Icon, { name: "git-branch", size: 13 }), react.createElement("span", null, t("gitBranchCreateHere")));
				};
				const executeReset = async (mode) => {
					if (menu === null || menu.reset?.allowed !== true || menu.confirmMode !== mode || resetBusy || mergeBusy || onResetCommit === null) return;
					const succeeded = await onResetCommit(menu.commit, mode);
					if (succeeded === true) closeMenu(false);
				};
				const renderResetItem = (mode, labelKey) => {
					if (menu === null) return null;
					if (menu.confirmMode === mode) {
						return renderMenuConfirmation(mode, () => executeReset(mode), resetBusy || mergeBusy, mode === "hard" ? t("gitResetHardWarning") : undefined);
					}
					const disabled = resetBusy || mergeBusy || menu.reset?.allowed !== true || menu.confirmMode !== null || branchCreate !== null || onResetCommit === null;
					const title = menu.reset?.allowed === true ? undefined : resetAvailabilityText(menu.reset);
					return react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-item", key: mode, disabled, title,
						onClick: () => setMenu((prev) => prev === null ? prev : { ...prev, confirmMode: mode }),
					}, react.createElement(Icon, { name: "revert", size: 13 }), react.createElement("span", null, t(labelKey)));
				};

				const menuOverlay = menu === null ? null : react.createElement("div", { className: "hud-git-menu hud-git-graph-menu", role: "menu", ref: menuRef, style: { left: menu.x, top: menu.y } },
					react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-item",
						ref: (el) => { menuItemRefs.current[0] = el; }, onClick: () => runCopy("short"),
					}, react.createElement(Icon, { name: "copy" }), react.createElement("span", null, t("copyShortHash"))),
					react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-item",
						ref: (el) => { menuItemRefs.current[1] = el; }, onClick: () => runCopy("full"),
					}, react.createElement(Icon, { name: "copy" }), react.createElement("span", null, t("copyFullHash"))),
					react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-item",
						ref: (el) => { menuItemRefs.current[2] = el; }, onClick: () => runCopy("subject"),
					}, react.createElement(Icon, { name: "copy" }), react.createElement("span", null, t("copyMessage"))),
					react.createElement("div", { className: "hud-git-menu-divider" }),
					renderMergeItem(),
					renderBranchCreateItem(),
					react.createElement("div", { className: "hud-git-menu-divider" }),
					renderResetItem("soft", "gitResetSoft"),
					renderResetItem("mixed", "gitResetMixed"),
					renderResetItem("hard", "gitResetHard"));

				/**
				 * 距底距离与显隐判定（镜像 lib/graph.js 的 nextLoadMoreVisible，两处必须同步修改）。
				 * 迟滞逻辑：距底 ≤24px 显示，>120px 才隐藏，中间区间维持原状态。
				 */
				// 元素可能已卸载（弹层关闭、列表清空），此时返回 NaN，由 nextLoadMoreVisible 维持原状态。
				const graphDistance = (el) => (el === null || el === undefined
					? Number.NaN
					: el.scrollHeight - el.scrollTop - el.clientHeight);
				const nextLoadMoreVisible = (prevVisible, distancePx) => {
					const previous = prevVisible === true;
					if (typeof distancePx !== "number" || !Number.isFinite(distancePx)) return previous;
					if (distancePx <= GRAPH_MORE_SHOW_PX) return true;
					if (distancePx > GRAPH_MORE_HIDE_PX) return false;
					return previous;
				};
				// 数据追加/加载态变化后重估显隐（首屏不足一屏时距底为 0，直接显示按钮）。
				react.useEffect(() => {
					const el = graphRef.current;
					if (el === null || el === undefined) return;
					setMoreVisible((prev) => nextLoadMoreVisible(prev, graphDistance(el)));
				}, [commits.length, loadingMore, loadError]);
				// 底部区四态：加载更多（滑到底且还有下一页）/ 加载中（禁用）/ 错误+重试 / 已显示全部。
				const bottomArea = commits.length === 0
					? null
					: loadingMore
						? react.createElement("div", { className: "hud-git-more hud-git-more-loading" },
							react.createElement("span", { className: "hud-spinner", "aria-hidden": "true" }),
							react.createElement("span", null, t("graphLoadingMore")))
						: loadError !== ""
							? react.createElement("div", { className: "hud-git-more hud-git-more-error" },
								react.createElement("span", null, loadError),
								onLoadMore === null ? null : react.createElement("button", {
									type: "button", className: "hud-git-more-btn", onClick: onLoadMore,
								}, t("graphRetry")))
							: !hasMore
								? react.createElement("div", { className: "hud-git-more hud-git-more-end" }, t("graphAllLoaded"))
								: moreVisible
									? react.createElement("div", { className: "hud-git-more" },
										react.createElement("button", { type: "button", className: "hud-git-more-btn", onClick: onLoadMore }, t("graphLoadMore")))
									: null;
				// 悬停提示里的分支/标签行：与提交行上的引用标签同一套数据与配色。
				const tipRefs = tip === null ? [] : visibleCommitRefs(tip.commit);
				return react.createElement(react.Fragment, null,
					react.createElement("div", {
						className: "hud-git-graph",
						ref: graphRef,
						// currentTarget 只在事件同步阶段有效（React 在派发结束后会把它置空），
						// 因此在调用 setState 前先算出距离，避免在 updater 里访问已失效的事件对象。
						onScroll: (event) => { closeMenu(false); clearTip(); const distance = graphDistance(event?.currentTarget ?? graphRef.current); setMoreVisible((prev) => nextLoadMoreVisible(prev, distance)); },
					},
						react.createElement("div", { className: "hud-git-rows" },
							layout.rows.map((row) => {
								const commit = row.commit;
								const open = commit.hash === expanded;
								const files = Array.isArray(commit.files) ? commit.files : [];
								const drawerH = open ? Math.min((files.length === 0 ? 1 : files.length) * GIT_FILE_H + GIT_DRAWER_PAD, GIT_DRAWER_MAX) : 0;
								const rowH = headH + drawerH;
								const refs = visibleCommitRefs(commit);
								// aria-label 也带上分支/标签，读屏与悬停提示信息一致。
								const tipText = `${commit.subject}${refs.length === 0 ? "" : ` — ${refs.map((ref) => ref.text).join(" · ")}`}（${commit.hash.slice(0, 7)} · ${commit.date}）`;
								return react.createElement("div", { className: "hud-git-item", "data-open": open, "data-locate": flashHash === commit.hash ? "true" : undefined, style: { height: rowH }, key: commit.hash },
									react.createElement("div", { className: "hud-git-lane", style: { width } }, renderLane(row, rowH, open)),
									react.createElement("div", { className: "hud-git-content" },
										react.createElement("button", {
											type: "button",
											className: "hud-git-head",
											"data-open": open,
											ref: (el) => { headRefs.current[commit.hash] = el; },
											"aria-expanded": open,
											"aria-label": tipText,
											onClick: () => { clearTip(); setExpanded(open ? null : commit.hash); },
											onMouseEnter: (event) => hoverTip(event, commit),
											onMouseLeave: scheduleTipClose,
											onContextMenu: (event) => openMenu(event, commit),
											onKeyDown: (event) => {
												if (isImeComposing(event)) return;
												if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
													event.preventDefault();
													const rect = event.currentTarget.getBoundingClientRect();
													openMenu({ preventDefault: () => {}, clientX: rect.left + 8, clientY: rect.bottom + 4 }, commit);
												}
											},
										},
											react.createElement("span", { className: "hud-git-subject", "data-open": open }, commit.subject),
											refs.length === 0 ? null : react.createElement("span", { className: "hud-git-refs" },
											refs.map((ref) => react.createElement("span", {
													className: "hud-git-ref",
													"data-kind": ref.kind,
													"data-current": ref.kind === "branch" && ref.text === currentBranch,
													key: `${ref.kind}:${ref.text}`,
													title: ref.text,
												},
													ref.kind === "branch" ? react.createElement(BranchIcon, { size: 11 }) : null,
													ref.text))),
											react.createElement("span", { className: "hud-git-date" }, commit.date)),
										open ? react.createElement("div", { className: "hud-git-drawer", style: { height: drawerH } }, renderFiles(commit)) : null));
							}))),
						bottomArea,
					menuOverlay,
					tip === null ? null : react_dom.createPortal(react.createElement("div", {
						className: "hud-git-tip",
						style: tip.style,
						role: "tooltip",
						onMouseEnter: cancelTipClose,
						onMouseLeave: scheduleTipClose,
					},
						react.createElement("div", { className: "hud-git-tip-subject" }, tip.commit.subject),
						tipRefs.length === 0 ? null : react.createElement("div", { className: "hud-git-tip-refs" },
							tipRefs.map((ref) => react.createElement("span", {
								className: "hud-git-ref hud-git-tip-ref",
								"data-kind": ref.kind,
								key: `${ref.kind}:${ref.text}`,
							},
								ref.kind === "branch" ? react.createElement(BranchIcon, { size: 11 }) : null,
								react.createElement("span", { className: "hud-git-tip-ref-text" }, ref.text)))),
						react.createElement("div", { className: "hud-git-tip-meta" },
							`${tip.commit.hash} · ${tip.commit.date}`)), document.body),
					fileTip === null ? null : react_dom.createPortal(react.createElement("div", {
						className: "hud-file-tip",
						role: "tooltip",
						style: fileTip.style,
						onMouseEnter: cancelFileTipClose,
						onMouseLeave: scheduleFileTipClose,
					}, fileTip.text), document.body));
			}

			/**
			 * v0.17.0：由 git 变更行构造 better-sidebar 的 diff tab seed。
			 *
			 * 左右分栏的 diff 由 better-sidebar 的 `diff` tab 提供，它接受
			 * `{ kind: "worktree", path, staged, untracked? }`。id 必须与
			 * better-sidebar 自己 `diffTabOf()` 的规则一致，否则同一个文件会在
			 * 右侧栏重复开 tab；staged 侧与未暂存侧也分别用 s/u 区分。
			 * @param file 变更文件（HUD git 快照中的一项）。
			 * @param group 所在分组：staged / changes。
			 * @returns betterSidebar.openTab() 的 seed。
			 */
			function buildGitDiffTab(file, group) {
				const staged = group === "staged";
				const name = String(file.path).split("/").pop() || String(file.path);
				return {
					type: "diff",
					id: `diff:w::${staged ? "s" : "u"}:${file.path}`,
					title: name,
					diff: {
						kind: "worktree",
						path: file.path,
						staged,
						...(file.status === "?" || file.intentToAdd === true ? { untracked: true } : {}),
					},
				};
			}
			/**
			 * 在 DSH 右侧栏打开一个文件 diff（better-sidebar 的 diff tab）。
			 * 未安装/未启用 better-sidebar 时返回 false，由调用方给出可读提示；
			 * openTab 自身的异常继续向上抛，由调用方转成 toast。
			 * @param sessionId 变更所属会话（better-sidebar 用它解析 cwd）。
			 * @param file 变更文件。
			 * @param group staged / changes。
			 * @returns 是否已交给 better-sidebar。
			 */
			function openGitFileDiff(sessionId, file, group) {
				const sidebar = ctx.get?.("betterSidebar");
				if (sidebar === null || sidebar === undefined || typeof sidebar.openTab !== "function") return false;
				// 用户在 better-sidebar 侧栏设置里关掉 diff 时 openTab 会静默返回，
				// 这里先探测，避免点击后毫无反馈。
				if (typeof sidebar.isTabEnabled === "function" && !sidebar.isTabEnabled("diff")) return false;
				// 带 cwd 让未跟踪文件的全文件新增兜底能按会话工作区读取；
				// 取不到时省略，better-sidebar 会退回会话头部的 cwd。
				let cwd;
				try {
					const summary = ctx.get?.("sessions")?.list?.getSnapshot?.()?.byId?.[sessionId];
					if (typeof summary?.cwd === "string" && summary.cwd !== "") cwd = summary.cwd;
				} catch { cwd = undefined; }
				sidebar.openTab(buildGitDiffTab(file, group), { sessionId, ...(cwd === undefined ? {} : { cwd }) });
				return true;
			}
			/**
			 * v0.25.1：把所有模块的悬停信息框放到 HUD 面板外侧、贴近面板外沿（纯函数）。
			 * 横向只按「面板外沿 + 10px」定位，不再跟随鼠标；面板在左时框在右，面板在右时框在左。
			 * 纵向优先与触发行的上半/下半对齐，并限制在视口 8px 安全边距内。
			 * @param {"left"|"right"} panelSide 面板所在侧。
			 * @param {{left:number,right:number}} panelRect 面板矩形。
			 * @param {{top:number,bottom:number}} anchorRect 触发元素矩形。
			 * @param {number} viewportWidth 视口宽度。
			 * @param {number} viewportHeight 视口高度。
			 * @param {number} maxWidth 提示框期望最大宽度。
			 * @returns {{left?:number,right?:number,top?:number,bottom?:number,maxWidth:number,maxHeight:number}|null}
			 */
			function hudOutsideTipPlacement(panelSide, panelRect, anchorRect, viewportWidth, viewportHeight, maxWidth) {
				const margin = HUD_HOVERCARD_MARGIN;
				const gap = HUD_HOVERCARD_GAP;
				if (![panelRect?.left, panelRect?.right, anchorRect?.top, anchorRect?.bottom, viewportWidth, viewportHeight, maxWidth].every((value) => Number.isFinite(value))) return null;
				const outsideRight = panelSide === "left";
				const available = outsideRight
					? viewportWidth - panelRect.right - gap - margin
					: panelRect.left - gap - margin;
				// 面板外侧连最小可读宽度都没有时宁可不显示，也不让提示压回面板或越出视口。
				if (!Number.isFinite(available) || available < 80) return null;
				const resolvedMaxWidth = Math.max(80, Math.floor(Math.min(maxWidth, available)));
				const horizontal = outsideRight
					? { left: Math.round(panelRect.right + gap) }
					: { right: Math.round(viewportWidth - panelRect.left + gap) };
				// 触发元素在上半屏时框从行的顶部向下展开；在下半屏时把框底对齐到行的底部向上展开。
				// 用 top / bottom 二选一代替测量后的 transform，内容再长也不会越出视口或用错方向。
				if (anchorRect.top <= viewportHeight / 2) {
					const top = Math.max(margin, Math.round(anchorRect.top));
					return {
						...horizontal,
						top,
						maxWidth: resolvedMaxWidth,
						maxHeight: Math.max(80, Math.floor(viewportHeight - top - margin)),
					};
				}
				const bottom = Math.max(margin, Math.round(viewportHeight - anchorRect.bottom));
				return {
					...horizontal,
					bottom,
					maxWidth: resolvedMaxWidth,
					maxHeight: Math.max(80, Math.floor(viewportHeight - bottom - margin)),
				};
			}
			/**
			 * v0.25.1：从真实 DOM 读取触发元素与其所在 HUD 面板的矩形，生成外侧悬停框的内联样式。
			 * 触发元素、面板矩形、视口或侧位不可用时返回 null（调用方据此不显示提示）。
			 * @param {Element|null|undefined} anchorEl 触发元素。
			 * @param {number} maxWidth 提示框期望最大宽度。
			 * @returns {object|null} 固定定位样式片段。
			 */
			function hudOutsideTipStyle(anchorEl, maxWidth) {
				if (anchorEl === null || anchorEl === undefined || typeof anchorEl.getBoundingClientRect !== "function") return null;
				const panel = typeof anchorEl.closest === "function" ? anchorEl.closest(".hud-panel") : null;
				if (panel === null || panel === undefined || typeof panel.getBoundingClientRect !== "function") return null;
				const viewportWidth = globalThis.innerWidth ?? globalThis.window?.innerWidth;
				const viewportHeight = globalThis.innerHeight ?? globalThis.window?.innerHeight;
				if (!Number.isFinite(viewportWidth) || !Number.isFinite(viewportHeight)) return null;
				return hudOutsideTipPlacement(
					getPanelSide(),
					panel.getBoundingClientRect(),
					anchorEl.getBoundingClientRect(),
					viewportWidth,
					viewportHeight,
					maxWidth,
				);
			}

			/**
			 * v0.20.0：把工作区相对路径拆成「文件名 + 相对目录」，用于变更文件行与「产物」模块一致的两段式展示
			 * （文件名在前，目录作为右侧灰字）。git 输出统一使用 `/`，这里同时兼容 `\\`。
			 * @param path 相对路径（例如 dsh-awesome-hud/lib/client.js）。
			 * @returns {{ name: string, dir: string }} 无目录（文件在工作区根目录）时 dir 为空字符串。
			 */
			function splitRelativePath(path) {
				const text = typeof path === "string" ? path.replace(/[\\/]+$/, "") : "";
				const slash = Math.max(text.lastIndexOf("/"), text.lastIndexOf("\\"));
				if (slash < 0) return { name: text, dir: "" };
				return { name: text.slice(slash + 1), dir: text.slice(0, slash) };
			}

			/**
			 * v0.21.6：把仓库根相对的变更路径换算成会话工作区相对路径。
			 * HUD 的 git 路径恒相对仓库根（porcelain 口径），而官方 @ 引用相对会话 cwd；
			 * cwd 在仓库子目录时，前缀之外的路径不在工作区内，返回 null。
			 * @param path 变更文件的仓库根相对路径
			 * @param prefix 仓库根 → cwd 的前缀（仓库根处为空串，见宿主快照的 prefix 字段）
			 * @returns {string | null} 工作区相对路径；无法引用时返回 null
			 */
			function gitChatPath(path, prefix) {
				if (typeof path !== "string" || path === "") return null;
				const root = typeof prefix === "string" ? prefix : "";
				if (root === "") return path;
				if (!path.startsWith(root)) return null;
				const rest = path.slice(root.length);
				return rest === "" ? null : rest;
			}

			/**
			 * v0.20.0：Git commit 弹窗顶部的「AI 生成提示词」区域（默认折叠）。
			 * 展开后可在输入框中编辑「generate」使用的提示词并保存（写入 profile 设置）；
			 * 「恢复默认」清空自定义内容，重新使用内置默认模板。保存后立即影响下一次 generate。
			 */
			function CommitPromptSection() {
				const [open, setOpen] = react.useState(false);
				const [info, setInfo] = react.useState(null); // { default, custom, persistent }
				const [draft, setDraft] = react.useState("");
				const [saving, setSaving] = react.useState(false);
				const [note, setNote] = react.useState(null); // { kind: "ok" | "error", text }
				react.useEffect(() => {
					let alive = true;
					call("git/prompt", {}).then((body) => {
						if (!alive) return;
						const defaultPrompt = typeof body?.default === "string" ? body.default : "";
						const custom = typeof body?.custom === "string" ? body.custom : "";
						setInfo({ default: defaultPrompt, custom, persistent: body?.persistent !== false });
						setDraft(custom === "" ? defaultPrompt : custom);
					}).catch((error) => {
						if (!alive) return;
						setNote({ kind: "error", text: interpolate(t("gitPromptLoadFailed"), { detail: error?.message ?? String(error) }) });
					});
					return () => { alive = false; };
				}, []);
				const defaultPrompt = info === null ? "" : info.default;
				const savedPrompt = info === null || info.custom === "" ? defaultPrompt : info.custom;
				const dirty = info !== null && draft !== savedPrompt;
				const saveDisabled = saving || info === null || draft.trim() === "" || !dirty;
				/**
				 * 保存提示词：value 为 "" 表示恢复默认；内容与默认模板一致（仅空白差异）时同样按「默认」保存，
				 * 避免留下一条与内置模板等价的自定义提示词。
				 */
				const save = async (value) => {
					if (saving) return;
					const payload = value.trim() === defaultPrompt.trim() ? "" : value.trim();
					setSaving(true);
					setNote(null);
					try {
						const body = await call("git/prompt", { prompt: payload });
						const custom = typeof body?.custom === "string" ? body.custom : "";
						const nextDefault = typeof body?.default === "string" ? body.default : defaultPrompt;
						setInfo({ default: nextDefault, custom, persistent: body?.persistent !== false });
						setDraft(custom === "" ? nextDefault : custom);
						const savedText = payload === "" ? t("gitPromptRestored") : t("gitPromptSaved");
						setNote({ kind: "ok", text: savedText });
						// 额外弹一条 toast：保存结果不只在小字里可见（与 git 其它操作一致）。
						toast(savedText);
					} catch (error) {
						setNote({ kind: "error", text: interpolate(t("gitPromptSaveFailed"), { detail: error?.message ?? String(error) }) });
					} finally {
						setSaving(false);
					}
				};
				return react.createElement("div", { className: "hud-commit-prompt", "data-open": open },
					react.createElement("button", {
						type: "button",
						className: "hud-commit-prompt-head",
						"aria-expanded": open,
						title: t("gitPromptTitle"),
						onClick: () => setOpen((prev) => !prev),
					},
						react.createElement(Icon, { name: "ai-generate", size: 14 }),
						react.createElement("span", { className: "hud-commit-prompt-title" }, t("gitPromptTitle")),
						info !== null && info.custom !== "" ? react.createElement("span", { className: "hud-commit-prompt-badge" }, t("gitPromptCustom")) : null,
						react.createElement("span", { className: "hud-commit-prompt-chevron", "aria-hidden": "true" }, react.createElement(FoldChevron))),
					open ? react.createElement("div", { className: "hud-commit-prompt-body" },
						react.createElement("span", { className: "hud-commit-prompt-hint" }, t("gitPromptHint")),
						react.createElement("span", { className: "hud-commit-prompt-placeholders" }, t("gitPromptPlaceholders")),
						react.createElement("textarea", {
							...IME_INPUT_PROPS,
							className: "hud-commit-prompt-input",
							rows: 6,
							value: draft,
							disabled: info === null,
							"aria-label": t("gitPromptTitle"),
							onChange: (event) => setDraft(event.target.value),
						}),
						react.createElement("div", { className: "hud-commit-prompt-actions" },
							note === null ? null : react.createElement("span", { className: "hud-commit-prompt-note", "data-kind": note.kind }, note.text),
							info !== null && info.persistent === false
								? react.createElement("span", { className: "hud-commit-prompt-note", "data-kind": "warn" }, t("gitPromptNotPersistent"))
								: null,
							react.createElement("button", {
								type: "button",
								className: "hud-btn-small",
								disabled: saving || info === null || info.custom === "",
								onClick: () => void save(""),
							}, t("gitPromptRestore")),
							react.createElement("button", {
								type: "button",
								className: "hud-btn-ai",
								disabled: saveDisabled,
								onClick: () => void save(draft),
							}, t("gitPromptSave")))) : null);
			}

			/**
			 * v0.21.0：把一组 git 变更文件构造成文件夹树（纯函数，便于单测）。
			 * 目录在前、文件在后，同层按名称排序；路径以 `/` 结尾的目录条目按叶子文件保留。
			 * @param files 变更文件数组（file.path 为工作区相对 POSIX 路径）。
			 * @returns 顶层节点数组：{ type:"dir", name, path, children } 或 { type:"file", name, file }。
			 */
			function gitChangeTree(files) {
				const root = { type: "dir", name: "", path: "", children: [] };
				for (const file of Array.isArray(files) ? files : []) {
					const raw = typeof file?.path === "string" ? file.path : "";
					if (raw === "") continue;
					const path = raw.replace(/\/+$/u, "");
					const segments = path.split("/").filter((segment) => segment !== "");
					if (segments.length === 0) continue;
					let node = root;
					for (let index = 0; index < segments.length - 1; index += 1) {
						const name = segments[index];
						let child = node.children.find((item) => item.type === "dir" && item.name === name);
						if (child === undefined) {
							child = { type: "dir", name, path: segments.slice(0, index + 1).join("/"), children: [] };
							node.children.push(child);
						}
						node = child;
					}
					node.children.push({ type: "file", name: segments[segments.length - 1], file });
				}
				const sortNode = (node) => {
					node.children.sort((left, right) => {
						if (left.type !== right.type) return left.type === "dir" ? -1 : 1;
						return left.name < right.name ? -1 : left.name > right.name ? 1 : 0;
					});
					for (const child of node.children) if (child.type === "dir") sortNode(child);
				};
				sortNode(root);
				return root.children;
			}

			/** 收集文件树节点下的全部文件（用于文件夹批量操作）。 */
			function gitTreeFiles(node, out = []) {
				if (node.type === "file") out.push(node.file);
				else for (const child of node.children) gitTreeFiles(child, out);
				return out;
			}

			/**
			 * v0.21.0：文件树折叠状态（模块级缓存）。
			 * GitModule 按会话拼 key 重挂，折叠集合若只放组件 state 会在切会话/重开面板后丢失；
			 * 这里按「会话 + 分组 + 目录」记住，本次运行内一直有效，不写设置。
			 */
			/**
			 * v0.22.1：git 快照的内容指纹（刻意不含 at 时间戳）。
			 * 5s 轮询下内容大多不变，指纹相同就跳过 setState，避免整个 HUD 面板跟着重渲染。
			 */
			function gitSnapshotKeyOf(snapshot) {
				if (snapshot === null || snapshot === undefined) return "null";
				const files = Array.isArray(snapshot.files) ? snapshot.files : [];
				return JSON.stringify({
					repo: snapshot.isRepo === true,
					branch: snapshot.branch ?? null,
					root: snapshot.root ?? "",
					prefix: snapshot.prefix ?? "",
					changed: snapshot.changedCount ?? files.length,
					counts: snapshot.counts ?? null,
					revertable: snapshot.revertable ?? 0,
					files: files.map((file) => [file?.path, file?.status, file?.staged === true, file?.unstaged === true,
						file?.intentToAdd === true, file?.added ?? null, file?.deleted ?? null, file?.untrackedCounted === true,
						file?.mtime ?? 0]),
				});
			}

			const GIT_COLLAPSED_DIRS = new Set();

			function GitModule(props) {
				// v0.21.2：快照还没到手（null）视为「加载中」——模块照常占位展示，
				// 标题行不出分支/初始化按钮，正文给一行加载提示，避免切会话时模块整块迟到。
				// v0.21.7（issue #3）：有终态错误（props.gitError）时改为错误提示 + 重试，不再永远转圈。
				const loading = (props.git === null || props.git === undefined) && props.gitError == null;
				const erroring = (props.git === null || props.git === undefined) && props.gitError != null;
				// 非仓库工作区：模块仍展示（标题栏提供「初始化仓库」），但没有分支与变更数据
				const isRepo = loading !== true && erroring !== true && props.git.isRepo === true;
				// v0.22.1：快照引用不变就不重新过滤/建树（内容去重后 5s 轮询下引用稳定）。
				const gitFiles = react.useMemo(() => (isRepo && Array.isArray(props.git.files) ? props.git.files : []), [isRepo, props.git]);
				const [initBusy, setInitBusy] = react.useState(false);
				// v0.22.1：写操作进行中（全局忙碌态）。ref 兜住同一事件循环内的重复点击，state 负责置灰 UI。
				const [writing, setWriting] = react.useState(null);
				const writingRef = react.useRef(false);
				const [graphOpen, setGraphOpen] = react.useState(false);
				// undefined 表示旧 host 尚未提供 currentBranch，此时回退 HUD 快照；null 则是 host 明确的分离 HEAD。
				const [graphState, setGraphState] = react.useState({ commits: null, currentBranch: undefined, error: "", hasMore: false, loadingMore: false, loadError: "" });
				// v0.22.3：「定位到 Head」按钮的点击序号，递增后由 GitGraphView 滚动到当前 HEAD。
				const [headLocateNonce, setHeadLocateNonce] = react.useState(0);
				const [mergeBusy, setMergeBusy] = react.useState(false);
				const [resetBusy, setResetBusy] = react.useState(false);
				const [branchCreateBusy, setBranchCreateBusy] = react.useState(false);
				const openBtnRef = react.useRef(null);
				const closeBtnRef = react.useRef(null);
				/** 分支切换：下拉菜单位置（null=关闭）/ 分支列表（null=加载中）/ 错误 / 切换中的分支名 */
				const [branchMenu, setBranchMenu] = react.useState(null);
				const [branchList, setBranchList] = react.useState(null);
				const [branchError, setBranchError] = react.useState("");
				const [branchBusy, setBranchBusy] = react.useState(null);
				const branchBtnRef = react.useRef(null);
				const branchMenuRef = react.useRef(null);
				const branchAddInputRef = react.useRef(null);
				/** 添加分支：输入框展开 / 输入文本 / 提交中 */
				const [branchAddOpen, setBranchAddOpen] = react.useState(false);
				const [branchAddText, setBranchAddText] = react.useState("");
				const [branchAddBusy, setBranchAddBusy] = react.useState(false);
				/** v0.22.0：分支删除的行内二次确认（记录待删分支名）。 */
				const [branchDeleteConfirm, setBranchDeleteConfirm] = react.useState(null);
				const openBranchMenu = (event) => {
					event.stopPropagation(); // 避免触发模块折叠
					// 打开即 hidden（ready=false）：位置由修正 effect 在列表加载完成后一次性算定再显示，杜绝闪现
					const rect = event.currentTarget.getBoundingClientRect();
					setBranchMenu({ top: rect.bottom + 4, left: rect.left, ready: false });
					setBranchList(null);
					setBranchError("");
					call("git/branches", { sessionId: props.sessionId, cwd: props.cwd })
						.then((body) => setBranchList(Array.isArray(body?.branches) ? body.branches : []))
						.catch((error) => { setBranchError(error?.message ?? String(error)); setBranchList([]); });
				};
				const toggleBranchMenu = (event) => {
					event.stopPropagation(); // 避免触发模块折叠
					if (branchMenu !== null) { closeBranchMenu(); return; }
					openBranchMenu(event);
				};
				const closeBranchMenu = () => { setBranchMenu(null); setBranchList(null); setBranchError(""); setBranchDeleteConfirm(null); };
				const resetBranchAdd = () => { setBranchAddOpen(false); setBranchAddText(""); setBranchAddBusy(false); };
				const cancelBranchAdd = (event) => { event?.stopPropagation?.(); resetBranchAdd(); };
				const createBranch = async () => {
					const name = branchAddText.trim();
					if (name === "" || branchAddBusy) return;
					setBranchAddBusy(true);
					try {
						const snapshot = await call("git/create-branch", { sessionId: props.sessionId, cwd: props.cwd, branch: name });
						props.onGit?.(snapshot);
						toast(interpolate(t("gitBranchCreated"), { branch: name }), "success");
						closeBranchMenu();
						resetBranchAdd();
					} catch (error) {
						toast(interpolate(t("gitBranchCreateFailed"), { detail: error?.message ?? String(error) }), "error");
						setBranchAddBusy(false);
					}
				};
				const switchBranch = async (name) => {
					if (branchBusy !== null) return;
					// 已在该分支：不发请求，但给出明确反馈（此前是静默关闭菜单，容易被当成切换失败）
					if (name === (props.git?.branch ?? null)) {
						toast(interpolate(t("gitBranchAlreadyOn"), { branch: name }));
						closeBranchMenu();
						return;
					}
					setBranchBusy(name);
					try {
						const snapshot = await call("git/checkout", { sessionId: props.sessionId, cwd: props.cwd, branch: name });
						props.onGit?.(snapshot);
						toast(interpolate(t("gitBranchSwitched"), { branch: name }), "success");
					} catch (error) {
						if (error?.code === "local-changes-conflict") {
							const files = Array.isArray(error.files) ? error.files.join("、") : "";
							toast(interpolate(t("gitBranchConflict"), { files }), "warn");
						} else {
							toast(interpolate(t("gitBranchFailed"), { detail: error?.message ?? String(error) }), "error");
						}
					} finally {
						setBranchBusy(null);
						closeBranchMenu();
					}
				};
				/**
				 * v0.22.0：删除本地分支（宿主只做「git branch -d」安全删除，未合并时 Git 会拒绝）。
				 * 成功后用宿主回传的快照刷新模块，并从当前分支列表里移除；失败保留菜单并提示原因。
				 */
				const deleteBranch = async (name) => {
					if (branchBusy !== null) return;
					setBranchBusy(name);
					try {
						const snapshot = await call("git/delete-branch", { sessionId: props.sessionId, cwd: props.cwd, branch: name });
						props.onGit?.(snapshot);
						toast(interpolate(t("gitBranchDeleted"), { branch: name }), "success");
						setBranchDeleteConfirm(null);
						setBranchList((prev) => (Array.isArray(prev) ? prev.filter((item) => item !== name) : prev));
					} catch (error) {
						toast(interpolate(t("gitBranchDeleteFailed"), { detail: error?.message ?? String(error) }), "error");
					} finally {
						setBranchBusy(null);
					}
				};
				/** v0.21.7（issue #3）：错误终态下的「重试」——立即重拉一次 git 快照，成功经 onGit 写回并清错误。 */
				const [retryBusy, setRetryBusy] = react.useState(false);
				const retryGit = async (event) => {
					event?.stopPropagation?.(); // 避免触发模块折叠
					if (retryBusy) return;
					setRetryBusy(true);
					try {
						const snapshot = await call("git", { sessionId: props.sessionId, cwd: props.cwd });
						props.onGit?.(snapshot);
					} catch { /* 失败保持错误态，等待下一轮 5s 轮询；不重复弹提示 */ }
					finally { setRetryBusy(false); }
				};
				/** 「初始化仓库」：在当前工作区执行 git init；成功后用返回快照切到仓库态（按钮消失）。 */
				const initRepo = async (event) => {
					event?.stopPropagation?.(); // 避免触发模块折叠
					if (initBusy) return;
					setInitBusy(true);
					try {
						const snapshot = await call("git/init", { sessionId: props.sessionId, cwd: props.cwd });
						props.onGit?.(snapshot);
						// v0.21.2：建仓同时创建或补全 .gitignore——按宿主回报的 mode 给不同提示；
						// 写盘失败时仍提示建仓成功，再补一条失败原因（不改变建仓结果）。
						const ignore = snapshot?.gitignore;
						const mode = ignore?.mode;
						toast(t(mode === "created" ? "gitInitIgnoreCreated" : mode === "merged" ? "gitInitIgnoreMerged" : "gitInitDone"), "success");
						if (mode === "failed") toast(interpolate(t("gitIgnoreFailed"), { detail: ignore?.error ?? "" }), "error");
					} catch (error) {
						toast(interpolate(t("gitInitFailed"), { detail: error?.message ?? String(error) }), "error");
					} finally {
						setInitBusy(false);
					}
				};
				// 菜单打开期间：点击外部 / Escape 关闭
				react.useEffect(() => {
					if (branchMenu === null) return undefined;
					const onDown = (event) => {
						const target = event.target;
						if (target instanceof Element && target.closest(".hud-branch-menu,.hud-branch-switch") !== null) return;
						closeBranchMenu();
					};
					const onKey = (event) => { if (isImeComposing(event)) return; if (event.key === "Escape") closeBranchMenu(); };
					document.addEventListener("mousedown", onDown);
					document.addEventListener("keydown", onKey);
					return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
				}, [branchMenu]);
				// 菜单位置按视口边界修正：优先按钮下方；底部溢出翻转到按钮上方；水平方向钳制在视口内
				react.useEffect(() => {
					if (branchMenu === null) return undefined;
					const menu = branchMenuRef.current;
					const btn = branchBtnRef.current;
					const viewportW = window.innerWidth;
					const viewportH = window.innerHeight;
					if (menu === null || btn === null || viewportW <= 0) return undefined;
					const m = menu.getBoundingClientRect();
					const b = btn.getBoundingClientRect();
					let top = b.bottom + 4;
					if (top + m.height > viewportH - 8) top = Math.max(8, b.top - m.height - 4);
					const left = Math.min(Math.max(8, b.left), Math.max(8, viewportW - m.width - 8));
					const ready = branchList !== null || branchError !== "";
					setBranchMenu((prev) => {
						if (prev !== null && prev.top === top && prev.left === left && prev.ready === ready) return prev;
						return prev === null ? prev : { ...prev, top, left, ready };
					});
					return undefined;
				}, [branchMenu, branchList, branchError]);
				/** 按 offset 拉取一页（host 每页最多 80 条并返回 hasMore）。 */
				const fetchGraphPage = async (offset) => {
					const body = await call("git/graph", { sessionId: props.sessionId, cwd: props.cwd, offset });
					if (!Array.isArray(body.commits)) throw new Error(body.error ?? t("gitGraphFailed"));
					return body;
				};
				const graphBranchOf = (page) => Object.prototype.hasOwnProperty.call(page ?? {}, "currentBranch")
					? (typeof page.currentBranch === "string" ? page.currentBranch : null)
					: undefined;
				const openGraph = async () => {
					setGraphOpen(true);
					// v0.22.3 修复：每次打开都回到最新提交（顶部）。定位序号必须归零，
					// 否则上一次点击的「定位到 Head」会在重开时被当成新请求，默认滚到 HEAD。
					setHeadLocateNonce(0);
					setGraphState({ commits: null, currentBranch: undefined, error: "", hasMore: false, loadingMore: false, loadError: "" });
					try {
						const body = await fetchGraphPage(0);
						setGraphState({ commits: body.commits, currentBranch: graphBranchOf(body), error: "", hasMore: body.hasMore === true, loadingMore: false, loadError: "" });
					} catch (error) {
						setGraphState({ commits: null, currentBranch: undefined, error: error?.message ?? String(error), hasMore: false, loadingMore: false, loadError: "" });
					}
				};
				/** 追加下一页：以当前已加载条数为 offset；加载中忽略重复点击；失败就地记录 loadError。 */
				const loadMore = async () => {
					if (graphState.commits === null || graphState.loadingMore) return;
					const offset = graphState.commits.length;
					setGraphState((prev) => ({ ...prev, loadingMore: true, loadError: "" }));
					try {
						const body = await fetchGraphPage(offset);
						const branch = graphBranchOf(body);
						setGraphState((prev) => ({
							...prev,
							currentBranch: branch === undefined ? prev.currentBranch : branch,
							commits: [...(Array.isArray(prev.commits) ? prev.commits : []), ...body.commits],
							hasMore: body.hasMore === true,
							loadingMore: false,
							loadError: "",
						}));
					} catch (error) {
						setGraphState((prev) => ({ ...prev, loadingMore: false, loadError: error?.message ?? String(error) }));
					}
				};
				const closeGraph = () => setGraphOpen(false);
				// v0.21.1：git graph 弹窗同样改用安全遮罩关闭（拖选提交信息不会误关）。
				const graphOverlayDismiss = useOverlayDismiss(closeGraph);
				/** 合并指定提交到当前分支：成功后刷新 git 快照与 graph 首页；冲突/本地修改等 host 结构化错误转友好 toast。 */
				const doMergeCommit = async (commit) => {
					if (mergeBusy) return;
					const hash = commit?.hash ?? "";
					if (hash === "") return;
					setMergeBusy(true);
					try {
						const body = await call("git/merge-commit", { sessionId: props.sessionId, cwd: props.cwd, commit: hash });
						props.onGit?.(body);
						if (body.upToDate === true) {
							toast(interpolate(t("gitMergeUpToDate"), { commit: hash.slice(0, 7) }), "warn");
						} else {
							toast(interpolate(t("gitMergeDone"), { commit: hash.slice(0, 7) }), "success");
						}
						// 合并改变了历史：重置 graph 到首页（追加页基于旧 offset 已失效）
						try {
							const page = await fetchGraphPage(0);
							setGraphState({ commits: page.commits, currentBranch: graphBranchOf(page), error: "", hasMore: page.hasMore === true, loadingMore: false, loadError: "" });
						} catch { /* 列表刷新失败不阻断成功提示 */ }
					} catch (error) {
						if (error?.code === "local-changes-conflict") {
							const files = Array.isArray(error.files) ? error.files.join("、") : "";
							toast(interpolate(t("gitMergeLocalChanges"), { files }), "warn");
						} else if (error?.code === "merge-conflict") {
							const files = Array.isArray(error.files) ? error.files.join("、") : "";
							toast(interpolate(t("gitMergeConflict"), { files: files === "" ? "（无法列出冲突文件）" : files }), "warn");
						} else {
							toast(interpolate(t("gitMergeFailed"), { detail: error?.message ?? String(error) }), "error");
						}
					} finally {
						setMergeBusy(false);
					}
				};
				/** 基于所选提交创建分支并切换：成功后刷新 git 快照与 graph 首页；失败返回 false，由右键菜单保持输入行展开。 */
				const doCreateBranchHere = async (commit, name) => {
					if (branchCreateBusy) return false;
					const hash = commit?.hash ?? "";
					if (hash === "" || name === "") return false;
					setBranchCreateBusy(true);
					try {
						const body = await call("git/create-branch", { sessionId: props.sessionId, cwd: props.cwd, branch: name, commit: hash });
						props.onGit?.(body);
						toast(interpolate(t("gitBranchCreatedHere"), { branch: name, commit: hash.slice(0, 7) }), "success");
						// 已切到新分支：旧分页偏移失效，图回到首页以显示新的当前分支标签
						try {
							const page = await fetchGraphPage(0);
							setGraphState({ commits: page.commits, currentBranch: graphBranchOf(page), error: "", hasMore: page.hasMore === true, loadingMore: false, loadError: "" });
						} catch { /* 图刷新失败不阻断已完成的创建提示 */ }
						return true;
					} catch (error) {
						if (error?.code === "local-changes-conflict") {
							const files = Array.isArray(error.files) ? error.files.join("、") : "";
							toast(interpolate(t("gitBranchConflict"), { files }), "warn");
						} else {
							toast(interpolate(t("gitBranchCreateFailed"), { detail: error?.message ?? String(error) }), "error");
						}
						return false;
					} finally {
						setBranchCreateBusy(false);
					}
				};
				/** 重置当前本地分支到所选祖先提交；host 在执行前重新校验分支、Git 操作状态和祖先关系。 */
				const doResetCommit = async (commit, mode) => {
					if (resetBusy) return false;
					const hash = commit?.hash ?? "";
					if (hash === "" || !["soft", "mixed", "hard"].includes(mode)) return false;
					setResetBusy(true);
					try {
						const body = await call("git/reset", { sessionId: props.sessionId, cwd: props.cwd, commit: hash, mode });
						props.onGit?.(body);
						const notice = mode === "soft" ? t("gitResetSoftDone") : mode === "mixed" ? t("gitResetMixedDone") : t("gitResetHardDone");
						toast(interpolate(notice, { commit: hash.slice(0, 7) }), "success");
						// reset 改写了当前分支历史，旧分页偏移不可复用，统一回到图首页。
						try {
							const page = await fetchGraphPage(0);
							setGraphState({ commits: page.commits, currentBranch: graphBranchOf(page), error: "", hasMore: page.hasMore === true, loadingMore: false, loadError: "" });
						} catch { /* 图刷新失败不阻断已完成的 reset 提示 */ }
						return true;
					} catch (error) {
						toast(interpolate(t("gitResetFailed"), { detail: error?.message ?? String(error) }), "error");
						return false;
					} finally {
						setResetBusy(false);
					}
				};
				// 键盘可达性：打开时聚焦关闭按钮，关闭后焦点归还触发按钮。
				react.useEffect(() => {
					if (!graphOpen) return undefined;
					closeBtnRef.current?.focus();
					return () => { openBtnRef.current?.focus(); };
				}, [graphOpen]);
				let modal = null;
				if (graphOpen) {
					modal = react.createElement("div", {
						className: "hud-modal",
						role: "dialog",
						"aria-modal": "true",
						"aria-label": t("gitGraph"),
						// v0.21.1：只在遮罩上按下并在遮罩上松开才关闭
						...graphOverlayDismiss,
						onKeyDown: (event) => { if (isImeComposing(event)) return; if (event.key === "Escape") closeGraph(); },
					},
						react.createElement("div", { className: "hud-modal-card", onClick: (event) => event.stopPropagation() },
							react.createElement("div", { className: "hud-modal-head" },
								react.createElement(Icon, { name: "git-graph" }),
								react.createElement("span", { className: "hud-modal-title" }, t("gitGraph")),
								// v0.22.3：关闭按钮左侧的「定位到 Head」——滚动到当前分支的 HEAD 并高亮该行。
								react.createElement("button", {
									type: "button",
									className: "hud-modal-close hud-graph-locate",
									title: t("gitGraphLocateHead"),
									"aria-label": t("gitGraphLocateHead"),
									disabled: graphState.commits === null || (Array.isArray(graphState.commits) && graphState.commits.length === 0),
									onClick: () => setHeadLocateNonce((prev) => prev + 1),
								}, t("gitGraphLocateHead")),
								react.createElement("button", {
									type: "button",
									ref: closeBtnRef,
									className: "hud-modal-close",
									onClick: closeGraph,
								}, t("closeModal"))),
							react.createElement("div", { className: "hud-modal-body" },
								graphState.error !== ""
									? react.createElement("div", { className: "hud-graph-error" }, graphState.error)
									: graphState.commits === null
										? react.createElement("div", { className: "hud-graph-loading" },
											react.createElement("span", { className: "hud-spinner", "aria-hidden": "true" }),
											t("graphLoading"))
										: graphState.commits.length === 0
											// 仓库还没有任何提交（刚初始化）：空态而非 git log 的原始报错
											? react.createElement("div", { className: "hud-graph-empty" }, t("graphEmpty"))
											: react.createElement(GitGraphView, {
										commits: graphState.commits,
										currentBranch: graphState.currentBranch === undefined ? props.git?.branch ?? null : graphState.currentBranch,
										hasMore: graphState.hasMore,
										loadingMore: graphState.loadingMore,
										loadError: graphState.loadError,
										onLoadMore: () => loadMore(),
										onMergeCommit: (commit) => doMergeCommit(commit),
										mergeBusy,
										onResetStatus: (commit) => call("git/reset-status", { sessionId: props.sessionId, cwd: props.cwd, commit: commit.hash }),
										onResetCommit: (commit, mode) => doResetCommit(commit, mode),
										resetBusy,
										onCreateBranch: (commit, name) => doCreateBranchHere(commit, name),
										branchCreateBusy,
										locateHeadNonce: headLocateNonce,
									}))));
				}
				const counts = { modified: 0, added: 0, deleted: 0, untracked: 0 };
				for (const file of gitFiles) {
					if (file.status === "?") counts.untracked += 1;
					else if (file.status === "A") counts.added += 1;
					else if (file.status === "D") counts.deleted += 1;
					else counts.modified += 1;
				}
				const summaryText = interpolate(t("gitSummary"), { modified: counts.modified, added: counts.added, deleted: counts.deleted, untracked: counts.untracked });
				// 分组：staged / changes（组名固定英文；无文件的分组不展示）
				const stagedFiles = react.useMemo(() => gitFiles.filter((file) => file.staged === true), [gitFiles]);
				const changesFiles = react.useMemo(() => gitFiles.filter((file) => file.unstaged === true), [gitFiles]);
				const stagedCount = props.git?.counts?.staged ?? stagedFiles.length;
				// revert 置灰条件：存在任何未暂存变更（含未跟踪新建文件——revert 全部会一并删除它们）
				const revertableCount = props.git?.counts?.unstaged ?? changesFiles.length;
				// v0.21.0：变更文件查看方式（list 列表 / tree 文件树）与折叠目录集合。
				const gitView = props.gitView === "tree" ? "tree" : "list";
				// v0.22.1：文件树只在分组或展示方式变化时重建，避免每次渲染重复建树。
				const stagedTree = react.useMemo(() => (gitView === "tree" ? gitChangeTree(stagedFiles) : null), [gitView, stagedFiles]);
				const changesTree = react.useMemo(() => (gitView === "tree" ? gitChangeTree(changesFiles) : null), [gitView, changesFiles]);
				const [collapsedDirs, setCollapsedDirs] = react.useState(() => new Set(GIT_COLLAPSED_DIRS));
				const toggleDir = (key) => {
					const next = new Set(GIT_COLLAPSED_DIRS);
					if (next.has(key)) next.delete(key); else next.add(key);
					GIT_COLLAPSED_DIRS.clear();
					for (const item of next) GIT_COLLAPSED_DIRS.add(item);
					setCollapsedDirs(next);
				};
				// 文件行菜单 / 撤销确认弹窗 / commit 弹窗
				const [menu, setMenu] = react.useState(null);
				const [confirm, setConfirm] = react.useState(null);
				const [commitOpen, setCommitOpen] = react.useState(false);
				const [commitMessage, setCommitMessage] = react.useState("");
				const [aiBusy, setAiBusy] = react.useState(false);
				const [aiConfirming, setAiConfirming] = react.useState(false);
				const aiConfirmTimerRef = react.useRef(null);
				const aiButtonRef = react.useRef(null);
				const commitInputRef = react.useRef(null);
				const cancelAiConfirmation = react.useCallback(() => {
					if (aiConfirmTimerRef.current !== null) {
						globalThis.clearTimeout?.(aiConfirmTimerRef.current);
						aiConfirmTimerRef.current = null;
					}
					setAiConfirming(false);
				}, []);
				// v0.17.0：文件行悬停路径提示（不依赖原生 title 的不可控延时，
				// 也不会被 5s 一次的 git 轮询重渲染打断）；v0.25.1 起 0.2s 后贴在面板外侧。
				const [fileTip, setFileTip] = react.useState(null);
				const fileTipTimerRef = react.useRef(null);
				const fileTipCloseTimerRef = react.useRef(null);
				react.useEffect(() => {
					if (!commitOpen) {
						cancelAiConfirmation();
						return undefined;
					}
					commitInputRef.current?.focus();
					return undefined;
				}, [commitOpen, cancelAiConfirmation]);
				// 首次点击 generate 只展开说明并进入「确认？」；点击别处或按 Escape 取消，
				// 3 秒内不确认则自动复位（取消方式与便笺「清空 → 确认?」一致）。
				react.useEffect(() => {
					if (!aiConfirming) return undefined;
					const onPointerDown = (event) => {
						if (!aiButtonRef.current?.contains?.(event.target)) cancelAiConfirmation();
					};
					const onKeyDown = (event) => {
						if (isImeComposing(event)) return;
						if (event.key !== "Escape") return;
						event.preventDefault();
						event.stopPropagation();
						cancelAiConfirmation();
					};
					globalThis.addEventListener?.("pointerdown", onPointerDown, true);
					globalThis.addEventListener?.("keydown", onKeyDown, true);
					return () => {
						globalThis.removeEventListener?.("pointerdown", onPointerDown, true);
						globalThis.removeEventListener?.("keydown", onKeyDown, true);
					};
				}, [aiConfirming, cancelAiConfirmation]);
				react.useEffect(() => () => cancelAiConfirmation(), [cancelAiConfirmation]);
				react.useEffect(() => () => {
					if (fileTipTimerRef.current !== null) window.clearTimeout(fileTipTimerRef.current);
					cancelHoverTipClose(fileTipCloseTimerRef, window);
				}, []);
				/** 立即取消悬停提示（滚动、右键、点击时调用）；指针离开热区改走 scheduleFileTipClose。 */
				const cancelFileTip = () => {
					if (fileTipTimerRef.current !== null) {
						window.clearTimeout(fileTipTimerRef.current);
						fileTipTimerRef.current = null;
					}
					cancelHoverTipClose(fileTipCloseTimerRef, window);
					setFileTip(null);
				};
				const cancelFileTipClose = () => cancelHoverTipClose(fileTipCloseTimerRef, window);
				/** 指针离开热区或提示框：已展示的延迟收起，尚未展示的直接取消打开。 */
				const scheduleFileTipClose = () => {
					if (fileTip === null) { cancelFileTip(); return; }
					armHoverTipClose(fileTipCloseTimerRef, window, () => setFileTip(null));
				};
				/** 鼠标进入变更文件或文件夹行后 0.2s 显示信息卡；位置贴在 HUD 面板外侧、与行纵向对齐。 */
				const scheduleFileTip = (event, target, group, kind) => {
					const anchorEl = event?.currentTarget ?? null;
					cancelFileTipClose();
					// 延迟收起期间回到同一文件/文件夹行（或从提示框移回热区）保持原卡片。
					if (fileTip !== null && fileTip.kind === kind && fileTip.group === group && fileTip.target?.path === target?.path) return;
					if (fileTipTimerRef.current !== null) window.clearTimeout(fileTipTimerRef.current);
					if (fileTip !== null) setFileTip(null);
					fileTipTimerRef.current = window.setTimeout(() => {
						fileTipTimerRef.current = null;
						if (anchorEl?.isConnected === false) return;
						const style = hudOutsideTipStyle(anchorEl, 340);
						if (style === null) return;
						// 定位与「产物」文件行共用同一套外侧算法；文件/文件夹内容由下方统一组装。
						setFileTip({ target, group, kind, style });
					}, FILE_TIP_DELAY_MS);
				};
				react.useEffect(() => {
					if (fileTip === null) return undefined;
					const hide = () => cancelFileTip();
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
				}, [fileTip]);
				const runWrite = async (method, extra, onOk) => {
					// v0.22.1：写操作串行化——进行中再次触发直接忽略，避免重复请求与快照互相覆盖。
					if (writingRef.current) return;
					writingRef.current = true;
					setWriting(method);
					try {
						const body = await call(method, { sessionId: props.sessionId, cwd: props.cwd, ...extra });
						props.onGit(body);
						if (onOk !== undefined) onOk(body);
					} catch (error) {
						toast(interpolate(t("gitOperationFailed"), { detail: error?.message ?? String(error) }));
					} finally {
						writingRef.current = false;
						setWriting(null);
					}
				};
				/**
				 * v0.21.1：右键菜单定位（文件行与文件夹行共用）。
				 * 跟随鼠标；键盘/程序触发的 contextmenu 没有坐标时回退到行位置；
				 * 按条目数与分割线数把菜单夹在视口内，避免条目较多的菜单在窗口底部被裁掉。
				 */
				const gitMenuPlacement = (event, itemCount, dividerCount = 0, menuWidth = GIT_MENU_WIDTH) => {
					const rect = event.currentTarget.getBoundingClientRect();
					const pointerX = Number.isFinite(event.clientX) && event.clientX > 0 ? event.clientX : rect.left;
					const pointerY = Number.isFinite(event.clientY) && event.clientY > 0 ? event.clientY : rect.bottom;
					return { ...clampMenuPosition(pointerX, pointerY + 4, itemCount, dividerCount, menuWidth), width: menuWidth };
				};
				/** v0.22.0：浮窗能力（与产物模块同一判定）；缺 openResource 的旧版 DSH 不展示该项。 */
				const gitCanOpenFloat = typeof ctx.get?.("sidebarRight")?.openResource === "function";
				/** 变更文件默认关联应用的只读缓存（按「仓库根 + 扩展名」，与产物模块同一策略）。 */
				const gitApplicationCacheRef = react.useRef(new Map());
				const gitApplicationKeyOf = (file) => {
					const name = splitRelativePath(file.path).name;
					const dot = name.lastIndexOf(".");
					return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
				};
				/** 查询变更文件的默认关联应用；失败或宿主不支持时返回 null（菜单保留通用文案）。 */
				const gitApplicationOf = async (file) => {
					const absolute = gitAbsolutePath(file);
					if (absolute === "") return null;
					const key = `${String(props.git?.root ?? "")}|${gitApplicationKeyOf(file)}`;
					const cache = gitApplicationCacheRef.current;
					if (cache.has(key)) return cache.get(key);
					// v0.24.4：统一走兼容层（官方 0.3.0 起是 remote.desktopFiles.applications）。
					const applications = await officialApplicationsOf(ctx, absolute);
					if (applications === null) return null;
					const application = applications.find((item) => item?.default === true) ?? null;
					cache.set(key, application);
					return application;
				};
				/**
				 * v0.22.0：在浮窗中打开变更文件。
				 * 地址由宿主 `git/file-preview` 拼好（与左键预览同一份资源），
				 * 与产物模块一致：只指定 destination，不展开右侧栏。
				 */
				const openGitFileInFloat = async (file) => {
					const sidebar = ctx.get?.("sidebarRight");
					if (typeof sidebar?.openResource !== "function") { toast(t("outputsOpenFloatFailed"), "error"); return; }
					try {
						const body = await call("git/file-preview", { sessionId: props.sessionId, cwd: props.cwd, path: file.path });
						const address = typeof body?.address === "string" ? body.address : "";
						if (address !== "") { sidebar.openResource(address, { destination: "float" }); return; }
					} catch { /* 落到下面的提示 */ }
					toast(t("outputsOpenFloatFailed"), "error");
				};
				/**
				 * v0.22.0：用默认（或指定）应用打开变更文件。
				 * 工作区内文件走插件宿主 `workspace/open-file`（自研启动链，应用未启动也能拉起）；
				 * 工作区外文件退回官方 openWorkspacePath（官方会校验应用注册关系）。
				 */
				const openGitFileWithApplication = (file, applicationId) => {
					const relative = gitWorkspacePath(file);
					const absolute = gitAbsolutePath(file);
					const application = typeof applicationId === "string" && applicationId !== "" ? applicationId : undefined;
					if (relative !== null) {
						void requestOpenWithApplication({
							call, toast, t, interpolate, ctx,
							sessionId: props.sessionId,
							cwd: props.cwd,
							timeoutMs: GIT_OPEN_TIMEOUT_MS,
						}, { path: relative, absolutePath: absolute }, application);
						return;
					}
					// v0.24.4：官方接口走兼容层（0.3.0 起是 remote.desktopFiles.open）。
					if (absolute === "") { toast(t("outputsOpenAppUnavailable"), "error"); return; }
					void officialRequestPathAction(ctx, absolute, { application })
						.then((result) => { if (result?.ok === false) toast(t("outputsOpenAppUnavailable"), "error"); }, (error) => {
							toast(interpolate(t("outputsOpenAppFailed"), { detail: error?.message ?? String(error) }), "error");
						});
				};
				const openFileMenu = (event, file, group) => {
					cancelFileTip();
					// v0.21.6：文件行 = git 动作（staged 1 项 / changes 3 项）+ 产物同款动作与 2 条分割线
					// v0.22.0：文件菜单新增「在浮窗中打开」与「在默认应用中打开」（文件夹菜单不提供），
					// 因此文件菜单为 staged 8 项 / changes 10 项，文件夹菜单仍是 6 / 8 项。
					// v0.23.0：文件菜单再新增「添加至产物模块」，staged 9 项 / changes 11 项。
					const items = group === "staged" ? 9 : 11;
					setMenu({ kind: "file", file, group, application: null, ...gitMenuPlacement(event, items, 2) });
					// 默认应用名是异步答案：先按通用文案出菜单，答案回来再补标签（换菜单/换文件时自然丢弃）。
					void gitApplicationOf(file).then((application) => {
						setMenu((prev) => (prev !== null && prev.kind === "file" && prev.file === file && prev.application !== application
							? { ...prev, application }
							: prev));
					});
				};
				/**
				 * v0.21.6：把变更文件以官方 @ 引用加入聊天输入框（与产物模块同一套行为）。
				 * 变更路径相对仓库根，@ 引用相对会话 cwd，因此先换算再插入；
				 * 换算失败说明文件在会话工作区之外，直接提示而不写入引用。
				 */
				/** v0.21.6：文件与文件夹共用，把仓库根相对路径换算成会话工作区相对路径后写入 @ 引用。 */
				const addGitTargetToChat = async (target, folder = false) => {
					const path = gitChatPath(target.path, props.git?.prefix);
					if (path === null) { toast(t("chatAddOutside")); return; }
					const status = await addPathToChat(props.sendSessionId, path, splitRelativePath(target.path).name, folder);
					if (status === "ok") toast(t("chatAddDone"), "success");
					else toast(t(chatAddToastKey(status)));
				};
				/** v0.21.6：变更文件的会话工作区相对路径；文件在工作区之外时返回 null。 */
				const gitWorkspacePath = (file) => gitChatPath(file.path, props.git?.prefix);
				/** v0.21.6：变更文件的绝对路径（仓库根 + 仓库根相对路径）；拿不到仓库根时返回空串。 */
				const gitAbsolutePath = (file) => {
					const root = typeof props.git?.root === "string" ? props.git.root.replace(/[\\/]+$/u, "") : "";
					return root === "" ? "" : `${root}/${file.path}`;
				};
				/**
				 * v0.23.0：把变更文件加入产物模块（仅文件行；文件夹不提供该动作）。
				 * 仓库根相对路径先换算成会话工作区相对路径，工作区外直接提示；
				 * 加入成功后触发产物模块立即重拉（之前被删除的隐藏记录会一并清掉）。
				 */
				const addGitFileToOutputs = async (file) => {
					const path = gitWorkspacePath(file);
					if (path === null) { toast(t("chatAddOutside")); return; }
					try {
						const status = await addPathToOutputsModule(props.sessionId, props.cwd, path);
						if (status === "ok") toast(t("chatAddToOutputsDone"), "success");
						else if (status === "listed") toast(t("chatAddAlreadyOutputs"));
						else if (status === "limit") toast(interpolate(t("outputsAddLimit"), { count: String(OUTPUT_MANUAL_MAX) }));
						else if (status === "outside") toast(t("chatAddOutside"));
						else if (status === "unsupported") toast(t("outputsAddUnsupported"), "warn");
					} catch (error) {
						toast(interpolate(t("outputsAddFailed"), { detail: error?.message ?? String(error) }));
					}
				};
				/**
				 * v0.21.6：在 Finder / 资源管理器中选中该变更文件或文件夹。
				 * 文件走产物模块同一个接口（工作区相对路径，会选中文件本身）；
				 * v0.22.0：文件夹改用 `workspace/reveal-dir`（会话 + 工作根相对路径），
				 * 可定位工作区内的任意子目录，不再受「只允许注册工作区根」限制。
				 */
				const revealGitFile = async (target, isDirectory = false) => {
					const failure = (error) => toast(interpolate(t("outputsRevealFailed"), { detail: error?.message ?? String(error) }), "error");
					if (isDirectory) {
						const absolute = gitAbsolutePath(target);
						const path = gitWorkspacePath(target);
						// v0.22.0：优先走 DSH 官方默认应用/文件管理器接口（任意工作区内的子目录都能定位），
						// 不再依赖宿主新增的路由，因此宿主进程尚未重启也能定位文件夹。
						// v0.24.4：官方接口走兼容层（0.3.0 起是 remote.desktopFiles.open({ action: "reveal" })）。
						if (absolute !== "") {
							try {
								const result = await officialRequestPathAction(ctx, absolute, { action: "reveal" });
								if (result === undefined || result?.ok !== false) return;
							} catch { /* 官方失败时继续走下面的宿主路由 */ }
						}
						if (path !== null) {
							try {
								await call("workspace/reveal-dir", { sessionId: props.sessionId, cwd: props.cwd, path });
								return;
							} catch (error) {
								// 旧宿主（进程里还是 v0.22.0 之前的宿主半边）没有这条路由：
								// 退到既有接口定位，仍失败再给出可读提示，避免直接把 unknown method 抛给用户。
								if (!/unknown method/i.test(String(error?.message ?? error))) { failure(error); return; }
							}
						}
						if (absolute !== "") {
							try { await call("workspace/reveal", { path: absolute }); return; } catch { /* 落到下面的提示 */ }
						}
						toast(interpolate(t("outputsRevealFailed"), { detail: t("revealDirNeedsRestart") }), "error");
						return;
					}
					const path = gitWorkspacePath(target);
					if (path === null) { toast(t("chatAddOutside")); return; }
					try {
						await call("workspace/reveal-file", { sessionId: props.sessionId, cwd: props.cwd, path });
					} catch (error) { failure(error); }
				};
				/**
				 * v0.21.1：文件夹行右键菜单（与文件行同构）。
				 * 文件树里的文件夹是由变更文件路径合成的，没有独立条目，
				 * 因此把该文件夹下当前分组的文件一并带上，批量操作与悬停按钮一致。
				 */
				const openDirMenu = (event, node, files, group) => {
					cancelFileTip();
					if (files.length === 0) return;
					// v0.21.6：文件夹菜单同样带「产物」同款动作（6 / 8 项、2 条分割线）。
					const items = group === "staged" ? 6 : 8;
					setMenu({ kind: "dir", path: node.path, name: node.name, files, group, ...gitMenuPlacement(event, items, 2) });
				};
				/**
				 * 左键：在右侧栏打开该文件的 diff；右键才弹「add to stage / revert」菜单。
				 *
				 * 顺序（v0.21.4）：官方「第 N 轮改动」review tab（与交付物卡片同一页面，
				 * 逐轮回退查找）→ better-sidebar 的工作树 diff tab（装了才用）→
				 * 官方文件预览（官方没有工作树 diff 页面，至少打开点击的文件）。
				 */
				const openFilePreview = async (file) => {
					try {
						const body = await call("git/file-preview", { sessionId: props.sessionId, cwd: props.cwd, path: file.path });
						const sidebarRight = ctx.get?.("sidebarRight");
						if (typeof body?.address === "string" && typeof sidebarRight?.openResource === "function") {
							sidebarRight.openResource(body.address);
							return true;
						}
					} catch { /* 预览也不可用：交给调用方提示 */ }
					return false;
				};
				const openFileDiff = async (file, group) => {
					cancelFileTip();
					try {
						const review = await call("git/changes-review", { sessionId: props.sessionId, cwd: props.cwd, path: file.path });
						const sidebarRight = ctx.get?.("sidebarRight");
						if (review !== null && typeof review?.address === "string" && typeof sidebarRight?.openResource === "function") {
							sidebarRight.openResource(review.address, { params: { index: review.index } });
							return;
						}
					} catch { /* 本会话任何一轮都没有该文件：继续回退 */ }
					try {
						if (openGitFileDiff(props.sessionId, file, group)) return;
					} catch (error) {
						toast(interpolate(t("gitDiffOpenFailed"), { detail: error?.message ?? String(error) }));
						return;
					}
					if (await openFilePreview(file)) return;
					toast(t("gitDiffUnavailable"));
				};
				const doStage = (file) => {
					setMenu(null);
					runWrite("git/stage", { path: file.path }, () => toast(interpolate(t("gitStageDone"), { path: file.path }), "success"));
				};
				const doUnstage = (file) => {
					setMenu(null);
					runWrite("git/unstage", { path: file.path }, () => toast(interpolate(t("gitUnstageDone"), { path: file.path }), "success"));
				};
				const openRevertFileConfirm = (file) => { setMenu(null); setConfirm({ kind: "revert-file", file }); };
				// v0.21.0：文件树文件夹批量操作（一次请求传 paths，Host 校验后分批执行）。
				const doStagePaths = (paths) => {
					if (paths.length === 0) return;
					runWrite("git/stage", { paths }, () => toast(interpolate(t("gitStageFolderDone"), { count: paths.length }), "success"));
				};
				const doUnstagePaths = (paths) => {
					if (paths.length === 0) return;
					runWrite("git/unstage", { paths }, () => toast(interpolate(t("gitUnstageFolderDone"), { count: paths.length }), "success"));
				};
				const openRevertPathsConfirm = (files) => {
					if (files.length === 0) return;
					setConfirm({ kind: "revert-paths", files });
				};
				/**
				 * v0.21.1：把文件/文件夹加入仓库根的 .gitignore（host 只追加规则、不取消跟踪）。
				 * 结果分四种提示：新建 .gitignore / 已加入 / 已在其中 / 已加入但该文件仍被跟踪。
				 */
				const doIgnore = (path, kind) => {
					setMenu(null);
					runWrite("git/ignore", { path, kind }, (body) => {
						const info = body?.ignore ?? null;
						const shown = typeof info?.path === "string" && info.path !== "" ? info.path : path;
						if (info?.duplicate === true) {
							toast(interpolate(t("gitIgnoreExisting"), { path: shown }));
						} else if (info?.created === true) {
							toast(interpolate(t("gitIgnoreCreated"), { path: shown }), "success");
						} else {
							toast(interpolate(t("gitIgnoreDone"), { path: shown }), "success");
						}
						// 已被跟踪的条目只写规则不会立刻生效，必须明确提示用户手动取消跟踪
						if (info?.tracked === true) toast(interpolate(t("gitIgnoreTrackedHint"), { path: shown }), "warn");
					});
				};
				const doStageAll = () => {
					const count = changesFiles.length;
					if (count === 0) return;
					runWrite("git/stage-all", {}, () => toast(interpolate(t("gitStageAllDone"), { count }), "success"));
				};
				const doUnstageAll = () => {
					const count = stagedFiles.length;
					if (count === 0) return;
					runWrite("git/unstage-all", {}, () => toast(interpolate(t("gitUnstageAllDone"), { count }), "success"));
				};
				const openRevertAllConfirm = () => {
					// revert 全部覆盖未暂存区全部文件：已跟踪还原内容、未跟踪（新建）文件删除；
					// 同时记录暂存区数量，确认框与结果提示会明确「暂存区文件不会被撤销」
					const files = (props.git?.files ?? []).filter((item) => item.unstaged === true);
					if (files.length === 0) return;
					setConfirm({ kind: "revert-all", files, stagedCount: props.git?.counts?.staged ?? stagedFiles.length });
				};
				const cancelConfirm = () => setConfirm(null);
				const confirmRevert = () => {
					const current = confirm;
					if (current === null) return;
					setConfirm(null);
					if (current.kind === "revert-paths") {
						const count = current.files.length;
						runWrite("git/revert-file", { paths: current.files.map((file) => file.path) }, (body) => {
							const skipped = Array.isArray(body?.skippedRevert) ? body.skippedRevert : [];
							const paths = skipped.slice(0, 3).join("、") + (skipped.length > 3 ? "…" : "");
							if (skipped.length > 0 && skipped.length >= count) {
								toast(interpolate(t("gitRevertSkipped"), { count: skipped.length, paths }), "warn");
								return;
							}
							toast(interpolate(t("gitRevertFolderDone"), { count: count - skipped.length }), "success");
							if (skipped.length > 0) toast(interpolate(t("gitRevertSkipped"), { count: skipped.length, paths }), "warn");
						});
					} else if (current.kind === "revert-all") {
						const stagedCount = current.stagedCount ?? 0;
						runWrite("git/revert-all", {}, (body) => {
							const doneKey = stagedCount > 0 ? "gitRevertAllDoneWithStaged" : "gitRevertAllDone";
							toast(interpolate(t(doneKey), { count: current.files.length, staged: stagedCount }), "success");
							// host 会跳过无法删除的条目（如嵌套仓库/子模块目录）并回传清单：明确警告而不是静默
							const skipped = Array.isArray(body?.skippedRevert) ? body.skippedRevert : [];
							if (skipped.length > 0) {
								const paths = skipped.slice(0, 3).join("、") + (skipped.length > 3 ? "…" : "");
								toast(interpolate(t("gitRevertSkipped"), { count: skipped.length, paths }), "warn");
							}
						});
					} else {
						runWrite("git/revert-file", { path: current.file.path }, () => toast(interpolate(t("gitRevertDone"), { path: current.file.path }), "success"));
					}
				};
				const openCommit = () => { setCommitMessage(""); setCommitOpen(true); };
				const closeCommit = () => setCommitOpen(false);
				// v0.21.1：commit 弹窗也支持点遮罩关闭——与其它弹窗同一套安全判定，
				// 只有在遮罩上按下并在遮罩上松开才关闭；在输入框里拖选文字后移出弹窗松手不会误关。
				const commitOverlayDismiss = useOverlayDismiss(closeCommit);
				const doCommit = async () => {
					const text = commitMessage.trim();
					// v0.21.1：没有暂存变更时按钮已置灰，这里再兜一层（回车/程序化触发也不会提交）
					if (stagedCount === 0) { toast(t("gitCommitEmptyStaged")); return; }
					if (text === "") { toast(t("gitCommitEmpty")); return; }
					try {
						const body = await call("git/commit", { sessionId: props.sessionId, cwd: props.cwd, message: text });
						props.onGit(body);
						setCommitOpen(false);
						setCommitMessage("");
						toast(t("gitCommitDone"), "success");
					} catch (error) {
						toast(interpolate(t("gitOperationFailed"), { detail: error?.message ?? String(error) }));
					}
				};
				const doAiGenerate = async () => {
					// v0.21.1：无暂存变更时不浪费一次模型调用
					if (stagedCount === 0) { toast(t("gitCommitEmptyStaged")); return; }
					setAiBusy(true);
					try {
						// 固定由 host 使用 DeepSeek 官方 Flash（effort low），客户端不再传当前会话模型。
						const body = await call("git/commit-ai", { sessionId: props.sessionId, cwd: props.cwd });
						// v0.21.1：默认路径在宿主侧已把版本号校正为项目当前版本，不再有「版本未递增」告警。
						setCommitMessage((body.message ?? "").trim());
					} catch (error) {
						toast(interpolate(t("gitAiFailed"), { detail: error?.message ?? String(error) }));
					} finally {
						setAiBusy(false);
					}
				};
				const onAiGenerateClick = () => {
					if (aiBusy) return;
					if (aiConfirming) {
						cancelAiConfirmation();
						void doAiGenerate();
						return;
					}
					aiConfirmTimerRef.current = globalThis.setTimeout(() => {
						aiConfirmTimerRef.current = null;
						setAiConfirming(false);
					}, GIT_AI_CONFIRM_MS);
					setAiConfirming(true);
				};
				// 文件行（左键打开右侧 diff；右键弹选项菜单。菜单选项按所在分组决定——staged 组 remove，changes 组 add/revert）
				// v0.20.0：展示方式与「产物」模块一致——状态徽章 + 文件名（主）+ 灰色相对目录 + 加减行数；
				// 目录为空（文件在工作区根目录）时只留一个弹性占位，保证加减行数仍然靠右。
				/**
			 * v0.21.1：变更文件状态徽章的展示值。
			 * 未跟踪文件不再显示裸「?」（CSS 属性选择器无法匹配未加引号的 `?`，既没有边框也没有底色），
			 * 改为与其它状态一致的「U」胶囊；`data-kind` 同时换成合法的 U，保证样式规则能命中。
			 * @param status porcelain 的变更状态字母（? / M / A / D / R / C）。
			 * @returns {{ label: string, kind: string }}
			 */
			function fileStatusBadge(status) {
				const raw = typeof status === "string" && status !== "" ? status : "?";
				if (raw === "?") return { label: "U", kind: "U" };
				return { label: raw, kind: raw };
			}
			/**
			 * v0.21.0：行右侧图标按钮（悬浮显示；点击不触发打开 diff，右键不弹菜单）。
			 * v0.22.3：options 支持单独禁用与禁用原因（@ 按钮没有聊天输入框/文件已删除时置灰）。
			 */
				const renderRowAction = (kind, icon, label, run, options = {}) => react.createElement("button", {
					key: kind,
					type: "button",
					className: "hud-git-file-action",
					// v0.22.1：写操作进行中禁用行内按钮（与 runWrite 的守卫双保险）。
					disabled: writing !== null || options.disabled === true,
					"aria-disabled": writing !== null || options.disabled === true ? "true" : undefined,
					// v0.22.0：暂存/移出用成功色，撤销用危险色；v0.22.3：@ 用信息色（与便笺列表一致）。
					"data-tone": icon === "revert" ? "danger" : (icon === "plus" || icon === "minus" || icon === "at" ? "info" : undefined),
					title: options.title ?? label,
					"aria-label": label,
					onClick: (event) => { event.preventDefault(); event.stopPropagation(); if (options.disabled !== true) run(); },
					onContextMenu: (event) => { event.preventDefault(); event.stopPropagation(); },
				}, react.createElement(Icon, { name: icon, size: 13 }));

				/** v0.24.3：悬浮操作栏最右侧的「···」，点击在按钮位置打开同一个右键菜单。 */
				const renderMoreAction = (open) => react.createElement("button", {
					type: "button",
					className: "hud-git-file-action hud-more-btn",
					"data-hud-more": "git",
					title: t("moreActions"),
					"aria-label": t("moreActions"),
					"aria-haspopup": "menu",
					onClick: (event) => {
						event.preventDefault();
						event.stopPropagation();
						open(event.currentTarget, event);
					},
					onContextMenu: (event) => { event.preventDefault(); event.stopPropagation(); },
				}, moreIcon(13));

				/** v0.22.3：聊天输入框不可用时 @ 按钮置灰（与右键菜单同一判断）。 */
				const chatTargetMissing = props.sendSessionId === "" || props.sendSessionId === null || props.sendSessionId === undefined;

				/** v0.21.0：文件行操作按钮（v0.22.3：最左新增 @，其余为 暂存区：移出 / 变更区：撤销 + 暂存）。 */
				const renderFileActions = (file, group) => react.createElement("div", { className: "hud-git-file-actions" },
					renderRowAction("chat", "at", t("chatAddToChat"), () => { void addGitTargetToChat(file); }, {
						disabled: chatTargetMissing || file.status === "D",
						title: chatTargetMissing ? t("chatAddNoTarget") : file.status === "D" ? t("gitChatDeleted") : undefined,
					}),
					group === "staged"
						? renderRowAction("unstage", "minus", t("gitRemoveFromStage"), () => doUnstage(file))
						: [
							renderRowAction("stage", "plus", t("gitAddToStage"), () => doStage(file)),
							renderRowAction("revert", "revert", t("gitRevertOption"), () => openRevertFileConfirm(file)),
						],
					// v0.24.3：最右侧的「···」打开该文件的右键菜单。
					renderMoreAction((element, event) => openFileMenu(anchorEventFrom(element, event), file, group)));

				/** v0.21.0：文件夹行操作按钮（v0.22.3：最左同样新增 @，批量动作作用于该文件夹当前分组的全部文件）。 */
				const renderFolderActions = (files, group, node) => react.createElement("div", { className: "hud-git-file-actions hud-git-folder-actions" },
					renderRowAction("chat-folder", "at", t("chatAddToChat"), () => { void addGitTargetToChat({ path: node.path }, true); }, {
						disabled: chatTargetMissing,
						title: chatTargetMissing ? t("chatAddNoTarget") : undefined,
					}),
					group === "staged"
						? renderRowAction("unstage-folder", "minus", t("gitRemoveFromStage"), () => doUnstagePaths(files.map((file) => file.path)))
						: [
							renderRowAction("stage-folder", "plus", t("gitAddToStage"), () => doStagePaths(files.map((file) => file.path))),
							renderRowAction("revert-folder", "revert", t("gitRevertOption"), () => openRevertPathsConfirm(files)),
						],
					// v0.24.3：最右侧的「···」打开该文件夹的右键菜单。
					renderMoreAction((element, event) => openDirMenu(anchorEventFrom(element, event), node, files, group)));

				const renderFileRow = (file, group, depth = 0) => {
					const parts = splitRelativePath(file.path);
					return react.createElement("div", {
						className: "hud-git-file-row",
						key: `${group}:${file.path}`,
						style: depth === 0 ? undefined : { paddingLeft: depth * GIT_TREE_INDENT },
					},
						react.createElement("button", {
							type: "button",
							className: "hud-git-file-btn",
							"aria-label": file.path,
							onClick: () => openFileDiff(file, group),
							onContextMenu: (event) => {
								event.preventDefault();
								event.stopPropagation();
								openFileMenu(event, file, group);
							},
							onMouseEnter: (event) => scheduleFileTip(event, file, group, "file"),
							onMouseLeave: scheduleFileTipClose,
							onPointerDown: cancelFileTip,
							// 键盘可达性：Shift+F10 / 菜单键等价于右键，保留原来的文件操作入口。
							onKeyDown: (event) => {
								if (isImeComposing(event)) return;
								if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
								event.preventDefault();
								event.stopPropagation();
								openFileMenu(event, file, group);
							},
						},
							react.createElement("span", { className: "hud-file-status", "data-kind": fileStatusBadge(file.status).kind }, fileStatusBadge(file.status).label),
							react.createElement("span", { className: "hud-change-name" }, parts.name),
							react.createElement("span", { className: "hud-change-dir" }, parts.dir),
							react.createElement("span", { className: "hud-file-diff" },
								react.createElement("span", { className: "hud-diff-add" }, `+${file.added ?? "?"}`),
								" ",
								react.createElement("span", { className: "hud-diff-del" }, `-${file.deleted ?? 0}`))),
						renderFileActions(file, group));
				};

				/** v0.21.0：文件树节点渲染（目录行 + 递归子节点）。 */
				const renderTreeNodes = (nodes, group, depth = 0) => nodes.flatMap((node) => {
					if (node.type === "file") return [renderFileRow(node.file, group, depth)];
					const key = `${props.sessionId}:${group}:${node.path}`;
					const collapsed = collapsedDirs.has(key);
					const files = gitTreeFiles(node);
					return [
						react.createElement("div", {
							key: `dir:${key}`,
							className: "hud-git-dir-row",
							style: depth === 0 ? undefined : { paddingLeft: depth * GIT_TREE_INDENT },
							onMouseEnter: (event) => scheduleFileTip(event, node, group, "folder"),
							onMouseLeave: scheduleFileTipClose,
							onPointerDown: cancelFileTip,
							// v0.21.1：文件夹行右键菜单（与文件行同构：暂存 / 移出暂存 / 撤销 / 加入 .gitignore）
							onContextMenu: (event) => {
								event.preventDefault();
								event.stopPropagation();
								openDirMenu(event, node, files, group);
							},
							// 键盘可达性：Shift+F10 / 菜单键等价于右键
							onKeyDown: (event) => {
								if (isImeComposing(event)) return;
								if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
								event.preventDefault();
								event.stopPropagation();
								openDirMenu(event, node, files, group);
							},
						},
							react.createElement("button", {
								type: "button",
								className: "hud-git-dir-btn",
								"aria-expanded": !collapsed,
								onClick: () => toggleDir(key),
							},
								react.createElement("span", { className: "hud-git-tree-caret", "data-collapsed": collapsed, "aria-hidden": "true" }, react.createElement(FoldChevron)),
								react.createElement("span", { className: "hud-git-dir-name" }, node.name)),
							renderFolderActions(files, group, node)),
						...(collapsed ? [] : renderTreeNodes(node.children, group, depth + 1)),
					];
				});
				// 文件行选项弹窗（v0.21.1：文件夹行复用同一渲染，changes 分组追加「添加至 .gitignore」）
				let fileMenu = null;
				if (menu !== null) {
					const isDirMenu = menu.kind === "dir";
					const dirFiles = Array.isArray(menu.files) ? menu.files : [];
					/**
					 * 菜单项：图标 + 文案 + 动作（点击后先关菜单再执行）；options 可置灰并给原生提示。
					 * v0.21.6：图标统一走 MenuIcon（与产物右键菜单同一个组件），
					 * 传字符串时当作资产名，传对象时可用 { official, asset } 优先取官方图标。
					 */
					const menuItem = (key, icon, label, run, options = {}) => react.createElement("button", {
						key,
						type: "button",
						role: "menuitem",
						className: "hud-git-menu-item",
						disabled: options.disabled === true,
						title: options.title,
						onClick: (event) => { event.stopPropagation(); setMenu(null); run(); },
					},
						react.createElement(MenuIcon, typeof icon === "string" ? { asset: icon } : icon ?? {}),
						react.createElement("span", null, label));
					/**
					 * v0.21.6：文件与文件夹行在 git 动作之后追加「产物」同款的动作——
					 * 添加至聊天、在文件管理器中显示、复制名称 / 相对路径 / 绝对路径。
					 * 文件夹不是可 @ 引用的文件，因此「添加至聊天」置灰并给出原因；
					 * 其余三项对文件夹同样适用（相对 / 绝对路径取自仓库根相对路径）。
					 */
					const target = isDirMenu ? { path: menu.path } : menu.file;
					const noTarget = props.sendSessionId === "" || props.sendSessionId === null || props.sendSessionId === undefined;
					const deleted = !isDirMenu && menu.file.status === "D";
					const outside = gitWorkspacePath(target) === null;
					const absolutePath = gitAbsolutePath(target);
					const application = menu.application ?? null;
					const extraActions = [
						react.createElement("div", { key: "file-divider", className: "hud-git-menu-divider" }),
						menuItem("add-to-chat", { asset: "at" }, t("chatAddToChat"), () => { void addGitTargetToChat(target, isDirMenu); }, {
							disabled: noTarget || deleted,
							title: noTarget ? t("chatAddNoTarget") : deleted ? t("gitChatDeleted") : undefined,
						}),
						// v0.23.0：仅文件行提供「添加至产物模块」（文件夹不加入产物列表）；删除的文件置灰。
						!isDirMenu
							// v0.23.0：图标用产物模块自身的模块图标（assets/icons/outputs.svg），与模块标题一致。
							? menuItem("add-to-outputs", { asset: "outputs" }, t("chatAddToOutputs"), () => { void addGitFileToOutputs(menu.file); }, {
								disabled: deleted || outside,
								title: deleted ? t("gitChatDeleted") : outside ? t("chatAddOutside") : undefined,
							})
							: null,
						// v0.22.0：仅文件行提供「在浮窗中打开」（文件夹没有单文件预览资源）。
						!isDirMenu && gitCanOpenFloat
							? menuItem("float", { official: "IconRightUpOutlineRegular" }, t("outputsOpenInFloat"), () => { void openGitFileInFloat(menu.file); })
							: null,
						// v0.22.3：文案与会话模块工作区菜单一致（Finder / 资源管理器 / 文件夹）。
						menuItem("reveal", { asset: "folder" }, revealFolderLabel(t, props.fileManager), () => { void revealGitFile(target, isDirMenu); }, {
							disabled: isDirMenu ? absolutePath === "" : deleted || outside,
							title: isDirMenu ? (absolutePath === "" ? t("gitRootUnavailable") : undefined) : deleted ? t("gitChatDeleted") : outside ? t("chatAddOutside") : undefined,
						}),
						// v0.22.0：仅文件行提供「在默认应用中打开」（文件夹交给系统文件管理器更合理）。
						!isDirMenu
							? menuItem("open-app",
								application === null ? { official: "IconRightUpOutlineRegular" } : { src: application.icon },
								application === null ? t("outputsOpenDefaultApp") : interpolate(t("outputsOpenWithApp"), { app: application.name }),
								() => openGitFileWithApplication(menu.file, application?.id),
								{
									disabled: deleted || absolutePath === "",
									title: deleted ? t("gitChatDeleted") : absolutePath === "" ? t("gitRootUnavailable") : undefined,
								})
							: null,
						react.createElement("div", { key: "copy-divider", className: "hud-git-menu-divider" }),
						menuItem("copy-name", { asset: "copy" }, t("outputsCopyName"), () => {
							// 复制动作沿用产物模块的 toast 文案（copyWithToast 自带成功提示）
							void copyWithToast(splitRelativePath(target.path).name, t("copiedOutputName"));
						}),
						menuItem("copy-relative", { asset: "copy" }, t("outputsCopyRelativePath"), () => {
							void copyWithToast(gitWorkspacePath(target) ?? target.path, t("copiedOutputRelativePath"));
						}),
						menuItem("copy-absolute", { asset: "copy" }, t("outputsCopyAbsolutePath"), () => {
							void copyWithToast(absolutePath, t("copiedOutputAbsolutePath"));
						}, {
							disabled: absolutePath === "",
							title: absolutePath === "" ? t("gitRootUnavailable") : undefined,
						}),
					].filter((item) => item !== null);
					// 文件夹菜单的批量动作复用文件树的 paths 接口（与悬停按钮一致）
					const items = menu.group === "staged"
						? [
							menuItem("unstage", "minus", t("gitRemoveFromStage"), () => {
								if (isDirMenu) doUnstagePaths(dirFiles.map((file) => file.path));
								else doUnstage(menu.file);
							}),
							...extraActions,
						]
						: [
							menuItem("stage", "plus", t("gitAddToStage"), () => {
								if (isDirMenu) doStagePaths(dirFiles.map((file) => file.path));
								else doStage(menu.file);
							}),
							menuItem("revert", "revert", t("gitRevertOption"), () => {
								if (isDirMenu) openRevertPathsConfirm(dirFiles);
								else openRevertFileConfirm(menu.file);
							}),
							menuItem("ignore", "ignore", t("gitAddToGitignore"), () => {
								if (isDirMenu) doIgnore(menu.path, "dir");
								else doIgnore(menu.file.path, "file");
							}),
							...extraActions,
						];
					fileMenu = react.createElement(react.Fragment, null,
						react.createElement("div", { style: { position: "fixed", inset: 0, zIndex: 2147483004, background: "transparent" }, onClick: () => setMenu(null), onContextMenu: (event) => { event.preventDefault(); setMenu(null); } }),
						react.createElement(GitMenu, { left: menu.left, top: menu.top, width: menu.width ?? GIT_MENU_WIDTH }, items));
				}
				// 撤销二次确认弹窗（含受影响文件清单）
				let confirmModal = null;
				if (confirm !== null) {
					const isAll = confirm.kind === "revert-all";
					// v0.21.0：文件树文件夹撤销——file 为 undefined，改用 files 列表。
					const isPaths = confirm.kind === "revert-paths";
					const files = isAll || isPaths ? confirm.files : [confirm.file];
					// 需要「删除文件」的条目：未跟踪（?）与预登记（intent-to-add）；其余为还原内容
					const deletesFile = (item) => item.status === "?" || item.intentToAdd === true;
					const hasUntracked = isAll || isPaths ? files.some(deletesFile) : deletesFile(confirm.file);
					const note = isAll
						? interpolate(t("gitRevertAllConfirm"), { count: files.length })
						: isPaths
							? interpolate(t("gitRevertFolderConfirm"), { count: files.length })
							: confirm.file.intentToAdd === true
								? interpolate(t("gitRevertFileIntentToAdd"), { path: confirm.file.path })
								: confirm.file.status === "?"
									? interpolate(t("gitRevertFileUntracked"), { path: confirm.file.path })
									: interpolate(t("gitRevertFileTracked"), { path: confirm.file.path });
					const title = isAll ? t("gitRevertAllTitle") : isPaths ? t("gitRevertFolderTitle") : t("gitRevertFileTitle");
					// 补充说明：明确暂存区文件不在撤销范围（避免「撤销后文件还在」的误解）
					const extraNotes = [];
					if (isAll && (confirm.stagedCount ?? 0) > 0) extraNotes.push(interpolate(t("gitRevertAllStagedNote"), { count: confirm.stagedCount }));
					if (!isAll && !isPaths && confirm.file.staged === true && confirm.file.status !== "?" && confirm.file.intentToAdd !== true) extraNotes.push(t("gitRevertFileStagedPartial"));
					confirmModal = react.createElement("div", {
						className: "hud-modal",
						role: "dialog",
						"aria-modal": "true",
						"aria-label": title,
						onClick: cancelConfirm,
						onKeyDown: (event) => { if (isImeComposing(event)) return; if (event.key === "Escape") cancelConfirm(); },
					},
						react.createElement("div", { className: "hud-modal-card", onClick: (event) => event.stopPropagation() },
							react.createElement("div", { className: "hud-modal-head" },
								react.createElement(Icon, { name: "revert", size: 13 }),
								react.createElement("span", { className: "hud-modal-title" }, title),
								react.createElement("button", { type: "button", className: "hud-modal-close", onClick: cancelConfirm }, t("closeModal"))),
							react.createElement("div", { className: "hud-modal-body" },
								react.createElement("div", { className: "hud-confirm-body" },
									react.createElement("div", { className: hasUntracked ? "hud-confirm-note hud-confirm-note-danger" : "hud-confirm-note" }, note),
									extraNotes.map((text) => react.createElement("div", { className: "hud-confirm-note", key: text }, text)),
									react.createElement("div", { className: "hud-git-group" },
										react.createElement("span", null, t("gitAffectedFiles")),
										react.createElement("span", { className: "hud-git-group-count" }, String(files.length))),
									react.createElement("div", { className: "hud-confirm-list" },
										files.map((file) => react.createElement("div", { key: file.path },
											deletesFile(file) ? `? ${file.path}` : file.path))),
									react.createElement("div", { className: "hud-confirm-actions" },
										react.createElement("button", { type: "button", className: "hud-settings-btn", "data-kind": "cancel", onClick: cancelConfirm }, t("gitCancel")),
										react.createElement("button", {
											type: "button",
											className: "hud-btn-danger",
											onClick: confirmRevert,
										}, isAll || isPaths ? t("gitConfirmDanger") : deletesFile(confirm.file) ? t("gitConfirmDelete") : t("gitConfirmDanger")))))));
				}
				// commit 弹窗（输入框 + AI 生成 + 提交）
				let commitModal = null;
				if (commitOpen) {
					commitModal = react.createElement("div", {
						className: "hud-modal",
						role: "dialog",
						"aria-modal": "true",
						"aria-label": t("gitCommitTitle"),
						// v0.21.1：点遮罩关闭（安全判定：按下与松开都必须在遮罩上）；
						// 关闭按钮、commit 按钮与 Escape 同样可关闭。
						...commitOverlayDismiss,
						onKeyDown: (event) => { if (isImeComposing(event)) return; if (event.key === "Escape") closeCommit(); },
					},
						react.createElement("div", { className: "hud-modal-card", onClick: (event) => event.stopPropagation() },
							react.createElement("div", { className: "hud-modal-head" },
								react.createElement(Icon, { name: "commit" }),
								react.createElement("span", { className: "hud-modal-title" }, t("gitCommitTitle")),
								react.createElement("button", { type: "button", className: "hud-modal-close", onClick: closeCommit }, t("closeModal"))),
							react.createElement("div", { className: "hud-modal-body hud-commit-modal-body" },
								react.createElement("div", { className: "hud-confirm-body" },
									// v0.20.0：AI 生成提示词区域（默认折叠），位于暂存数量与提交信息输入框上方。
									react.createElement(CommitPromptSection, null),
									react.createElement("div", { className: "hud-commit-note" },
										// v0.21.1：无暂存变更时给出明确空态，避免用户把置灰按钮当成故障
										stagedCount === 0
											? t("gitCommitEmptyStaged")
											: interpolate(t("gitCommitSummary"), { count: stagedCount })),
									react.createElement("textarea", {
										...IME_INPUT_PROPS,
										ref: commitInputRef,
										className: "hud-commit-input",
										rows: 3,
										placeholder: t("gitCommitPlaceholder"),
										value: commitMessage,
										onChange: (event) => setCommitMessage(event.target.value),
									}),
									react.createElement("div", { className: "hud-commit-actions" },
										aiConfirming ? react.createElement("span", { className: "hud-commit-ai-hint" }, t("gitAiConfirmHint")) : null,
										react.createElement("button", {
											ref: aiButtonRef,
											type: "button",
											className: aiConfirming ? "hud-btn-ai hud-btn-ai-confirm" : "hud-btn-ai",
											// v0.21.1：没有暂存变更时弹窗仍可打开（用于查看/修改提示词），
											// 但 AI generate 与 commit 置灰不可点。
											disabled: aiBusy || stagedCount === 0,
											title: stagedCount === 0 ? t("gitCommitEmptyStaged") : aiConfirming ? t("gitAiConfirm") : t("gitAiGenerate"),
											"aria-label": aiConfirming ? t("gitAiConfirm") : t("gitAiGenerate"),
											onClick: onAiGenerateClick,
										},
											react.createElement(Icon, { name: "ai-generate-sparkle", color: "inherit" }),
											aiBusy ? t("gitAiGenerating") : aiConfirming ? t("gitAiConfirm") : t("gitAiGenerate")),
										react.createElement("button", {
											type: "button",
											className: "hud-btn-small",
											disabled: commitMessage.trim() === "" || aiBusy || stagedCount === 0,
											title: stagedCount === 0 ? t("gitCommitEmptyStaged") : undefined,
											onClick: doCommit,
										},
											react.createElement(Icon, { name: "commit" }),
											t("gitConfirmCommit")))))));
				}
				return react.createElement(react.Fragment, null,
					react.createElement("div", { className: "hud-section" },
						react.createElement(ModuleHead, {
							icon: "git",
							// 标题固定为 git；当前分支名 / 「初始化仓库」移至右侧按钮展示
							title: "git",
							// v0.22.1：写操作进行中标题行显示进度文案，替代变更计数。
							countText: writing !== null ? t("gitBusy") : isRepo && props.git.changedCount > 0 ? interpolate(t("gitChangedCount"), { count: props.git.changedCount }) : null,
							fold: props.fold,
							onToggle: () => props.onFoldChange(!props.fold),
						// v0.21.7（issue #3）：仓库态右侧显示分支/计数；错误态右侧为「重试」按钮；
						// 非仓库：右侧为「初始化仓库」（与分支按钮同位置）；
						// 加载中：右侧留空（还不知道是不是仓库，不能先摆错按钮）。
						extra: erroring
							? react.createElement("button", {
								type: "button",
								className: "hud-btn-small hud-git-btn",
								title: t("gitRetry"),
								disabled: retryBusy,
								onClick: retryGit,
							},
								react.createElement(Icon, { name: "refresh" }),
								t("gitRetry"))
							: loading
								? null
								: isRepo
								? (props.git.branch === null || props.git.branch === undefined || props.git.branch === ""
									? null
									: react.createElement("button", {
										type: "button",
										ref: branchBtnRef,
										className: "hud-btn-small hud-git-btn hud-branch-switch",
										title: t("gitBranchSwitch"),
										disabled: writing !== null,
										"aria-label": t("gitBranchSwitch"),
										onClick: toggleBranchMenu,
									},
										react.createElement(Icon, { name: "git-branch", size: 13 }),
										react.createElement("span", null, props.git.branch)))
								: react.createElement("button", {
									type: "button",
									className: "hud-btn-small hud-git-btn",
									title: t("gitInitRepoTitle"),
									"aria-label": t("gitInitRepoTitle"),
									disabled: initBusy || writing !== null,
									onClick: initRepo,
								},
									react.createElement(Icon, { name: "plus", size: 13 }),
									t("gitInitRepo")),
						}),
						props.fold ? null : react.createElement("div", { className: "hud-module-body" },
							// v0.21.7（issue #3）：错误终态——标题 + 原因（403 给出可行动指引）+ 重试按钮；
							// 不再让持续失败停留在「正在加载」。
							erroring
								? react.createElement("div", { className: "hud-git-error", role: "alert" },
									react.createElement("div", { className: "hud-git-error-title" }, t("gitErrorTitle")),
									react.createElement("div", { className: "hud-git-error-detail" },
										props.gitError?.code === "missing-session" || props.gitError?.code === "unregistered-path"
											? t("gitErrorNoSession")
											: props.gitError?.code === "forbidden" || Number(props.gitError?.status) === 403 || props.gitError?.message === "forbidden"
											? t("gitErrorForbidden")
											: interpolate(t("gitErrorGeneric"), { detail: props.gitError?.message ?? String(props.gitError ?? "") })),
									react.createElement("button", {
										type: "button",
										className: "hud-btn-small hud-git-btn",
										disabled: retryBusy,
										onClick: retryGit,
									}, react.createElement(Icon, { name: "refresh", size: 13 }), t("gitRetry")))
							: loading
								? react.createElement("div", { className: "hud-git-loading", role: "status", "aria-live": "polite" }, t("gitLoading"))
								: isRepo
								? react.createElement("div", { className: "hud-git-actions" },
									react.createElement("button", {
										type: "button",
										ref: openBtnRef,
										className: "hud-btn-small hud-git-btn",
										title: t("gitGraph"),
										onClick: openGraph,
									}, react.createElement(Icon, { name: "git-graph" }), t("gitGraph")),
									react.createElement("button", {
										type: "button",
										className: "hud-btn-small hud-git-btn",
										// v0.21.1：无变更文件时也允许打开 commit 弹窗（弹窗内再按暂存状态置灰
										// AI generate / commit），用户仍可查看并修改 AI 生成提示词。
										title: t("gitCommitTitle"),
										onClick: openCommit,
									}, react.createElement(Icon, { name: "commit" }), "commit"),
									react.createElement("button", {
										type: "button",
										className: "hud-btn-small hud-git-btn",
										disabled: revertableCount === 0 || writing !== null,
										title: t("gitRevertAllTitle"),
										onClick: openRevertAllConfirm,
									}, react.createElement(Icon, { name: "revert", size: 13 }), "revert"))
								: react.createElement("div", { className: "hud-git-summary" }, t("gitNoRepo")),
							stagedFiles.length === 0 ? null : react.createElement(react.Fragment, null,
								// 组名固定英文（需求指定 staged）；右侧「-」批量取消暂存
								react.createElement("div", { className: "hud-git-group" },
									react.createElement("span", null, "staged"),
									react.createElement("span", { className: "hud-git-group-count" }, String(stagedFiles.length)),
									react.createElement("button", {
										type: "button",
										className: "hud-git-group-btn",
										disabled: writing !== null,
										title: t("gitUnstageAllTitle"),
										"aria-label": t("gitUnstageAllTitle"),
										onClick: doUnstageAll,
									}, "-")),
								gitView === "tree" ? renderTreeNodes(stagedTree, "staged") : stagedFiles.map((file) => renderFileRow(file, "staged"))),
							changesFiles.length === 0 ? null : react.createElement(react.Fragment, null,
								// 组名固定英文（需求指定 changes）；右侧「+」批量暂存全部
								react.createElement("div", { className: "hud-git-group" },
									react.createElement("span", null, "changes"),
									react.createElement("span", { className: "hud-git-group-count" }, String(changesFiles.length)),
									react.createElement("button", {
										type: "button",
										className: "hud-git-group-btn",
										disabled: writing !== null,
										title: t("gitStageAllTitle"),
										"aria-label": t("gitStageAllTitle"),
										onClick: doStageAll,
									}, "+")),
								gitView === "tree" ? renderTreeNodes(changesTree, "changes") : changesFiles.map((file) => renderFileRow(file, "changes"))),
							isRepo ? react.createElement("div", { className: "hud-git-summary" }, summaryText) : null)),
					modal,
					// v0.21.6：文件菜单条目变多，portal 到 body——面板内的 overflow/transform 会裁剪固定定位的菜单
					fileMenu === null ? null : react_dom.createPortal(fileMenu, document.body),
					confirmModal,
					commitModal,
					// 文件全名提示：portal 到 body，固定定位在 HUD 面板外侧、与文件行对齐。
					fileTip === null ? null : react_dom.createPortal(
						react.createElement("div", {
							className: "hud-info-tip",
							role: "tooltip",
							style: fileTip.style,
							onMouseEnter: cancelFileTipClose,
							onMouseLeave: scheduleFileTipClose,
						}, hudHoverCardContent(gitChangeHoverInfo(fileTip, props.git?.root, t))),
						document.body),
					branchMenu === null ? null : react.createElement("div", {
						ref: branchMenuRef,
						className: "hud-branch-menu",
						role: "menu",
						// v0.19.0：分支菜单同样属于「打开期间保持悬停面板展开」的浮层。
						// position/zIndex 内联兜底：任何情况下菜单都是浮层，不占文档流（避免破坏 .hud-section 相邻分隔线）；
						// ready 前隐藏：定位/列表加载完成前不显示，杜绝闪现
						style: { position: "fixed", zIndex: 2147483005, top: branchMenu.top, left: branchMenu.left, visibility: branchMenu.ready ? "visible" : "hidden" },
					},
						// 顶层「添加分支」：点击原地展开输入框（输入 + 取消 + 添加）
						react.createElement("div", { className: "hud-branch-add" },
							branchAddOpen
								? react.createElement(react.Fragment, null,
									react.createElement("input", {
										...IME_INPUT_PROPS,
										ref: branchAddInputRef,
										className: "hud-branch-add-input",
										value: branchAddText,
										autoFocus: true,
										placeholder: t("gitBranchAddPlaceholder"),
										onChange: (event) => setBranchAddText(event.target.value),
										onKeyDown: (event) => {
											if (isImeComposing(event)) return;
											if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); createBranch(); }
											else if (event.key === "Escape") { event.stopPropagation(); cancelBranchAdd(); }
										},
									}),
									react.createElement("button", {
										type: "button",
										className: "hud-ic-btn",
										"aria-label": t("gitCancel"),
										title: t("gitCancel"),
										onClick: cancelBranchAdd,
									}, react.createElement(Icon, { name: "close", size: 14 })),
									react.createElement("button", {
										type: "button",
										className: "hud-ic-btn",
										"data-kind": "confirm",
										"aria-label": t("gitBranchAddConfirm"),
										title: t("gitBranchAddConfirm"),
										disabled: branchAddText.trim() === "" || branchAddBusy,
										onClick: createBranch,
									}, react.createElement(Icon, { name: "plus", size: 14 })))
								: react.createElement("button", {
									type: "button",
									className: "hud-git-menu-item hud-branch-add-btn",
									onClick: (event) => { event.stopPropagation(); setBranchAddOpen(true); },
								},
									react.createElement(Icon, { name: "plus", size: 13 }),
									react.createElement("span", { className: "hud-branch-name" }, t("gitBranchAdd")))),
						react.createElement("div", { className: "hud-branch-divider" }),
						react.createElement("div", { className: "hud-branch-scroll" },
							branchList === null
								? react.createElement("div", { className: "hud-branch-note" }, t("gitBranchLoading"))
								: branchError !== ""
									? react.createElement("div", { className: "hud-branch-note hud-branch-note-error" }, interpolate(t("gitBranchListFailed"), { detail: branchError }))
									: branchList.length === 0
										? react.createElement("div", { className: "hud-branch-note" }, t("gitBranchEmpty"))
										: branchList.map((name) => {
											const current = name === (props.git?.branch ?? null);
											const confirming = branchDeleteConfirm === name;
											return react.createElement("div", {
												key: name,
												className: "hud-branch-item",
												"data-current": current,
											},
												react.createElement("button", {
													type: "button",
													role: "menuitem",
													className: "hud-git-menu-item",
													"data-current": current,
													onClick: (event) => { event.stopPropagation(); switchBranch(name); },
													onKeyDown: (event) => {
														if (isImeComposing(event)) return;
														if (event.key !== "Enter" && event.key !== " ") return;
														event.preventDefault();
														event.stopPropagation();
														switchBranch(name);
													},
												},
													react.createElement("span", { className: "hud-branch-check" }, current ? "\u2713" : ""),
													react.createElement("span", { className: "hud-branch-name" }, name)),
												// v0.22.0：当前分支不显示删除按钮；悬停显示「删除」，点击后换成「取消 + 确认」。
												current ? null : react.createElement("span", {
													className: "hud-branch-actions",
													onClick: (event) => event.stopPropagation(),
													onContextMenu: (event) => { event.preventDefault(); event.stopPropagation(); },
												},
													confirming
														? react.createElement(react.Fragment, null,
															react.createElement("button", {
																type: "button",
																className: "hud-branch-delete",
																"aria-label": t("settingsCancel"),
																title: t("settingsCancel"),
																onClick: (event) => { event.stopPropagation(); setBranchDeleteConfirm(null); },
															}, react.createElement(Icon, { name: "close", size: 12 })),
															react.createElement("button", {
																type: "button",
																className: "hud-branch-delete",
																"aria-label": t("gitBranchDeleteConfirm"),
																title: t("gitBranchDeleteConfirm"),
																onClick: (event) => { event.stopPropagation(); void deleteBranch(name); },
															}, react.createElement(Icon, { name: "check", size: 12, color: "var(--dsw-alias-state-error-primary)" })))
														: react.createElement("button", {
															type: "button",
															className: "hud-branch-delete",
															"aria-label": t("gitBranchDelete"),
															title: t("gitBranchDelete"),
															onClick: (event) => { event.stopPropagation(); setBranchDeleteConfirm(name); },
														}, react.createElement(Icon, { name: "trash-outline", size: 12, color: "var(--dsw-alias-state-error-primary)" }))));
										}))),
				);
			}

			// —— 子代理模块 ——
			/**
			 * v0.22.1：Git 模块按快照引用做浅比较 memo——其它模块更新或轮询内容不变时不再整块重渲染。
			 */
			const MemoGitModule = react.memo(GitModule);

			function SubagentsModule(props) {
				// v0.19.2：子代理超过 3 个时默认只展示 3 个，与「产物」模块同一套折叠交互。
				const [expanded, setExpanded] = react.useState(false);
				const view = previewListRows(props.entries, expanded);
				return react.createElement("div", { className: "hud-section" },
					react.createElement(ModuleHead, {
						icon: "subagents",
						title: t("subagentsModule"),
						countText: String(props.entries.length),
						fold: props.fold,
						onToggle: () => props.onFoldChange(!props.fold),
					}),
					props.fold ? null : react.createElement("div", { className: "hud-module-body" },
						view.rows.map((entry) => {
							const row = props.byId[entry.id];
							const label = entry.label ?? row?.title ?? row?.displayTitle ?? entry.id;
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
							return react.createElement("div", {
								className: "hud-subagent-item",
								key: entry.id,
								style: { paddingLeft: (entry.depth - 1) * 14 },
							},
								react.createElement("button", {
									type: "button",
									className: "hud-subagent-row",
									onClick: () => { props.onOpen(entry); },
								},
									react.createElement("span", { className: "hud-subagent-name", title: label }, label),
									react.createElement("span", {
										className: "hud-chip hud-subagent-status",
										"data-kind": entry.activity === "running" ? "pending" : entry.status === "failed" ? "failed" : "done",
									}, entry.activity === "running" ? t("subagentRunning") : entry.status === "failed" ? t("subagentFailed") : t("subagentDone")),
									react.createElement("span", { className: "hud-subagent-arrow" }, "\u2197")),
								react.createElement("span", { className: "hud-subagent-actions" },
									react.createElement("button", {
										type: "button",
										className: "hud-ic-btn",
										"data-tone": "info",
										"aria-label": t("subagentAddToInput"),
										title: t("subagentAddToInput"),
										onClick: mention,
									}, react.createElement(Icon, { name: "at", size: 13 }))));
						}),
						listMoreButton({
							expanded: view.expanded,
							remaining: view.remaining,
							expandText: interpolate(t("subagentsExpandRest"), { count: String(view.remaining) }),
							onToggle: setExpanded,
						})));
			}

			// —— 任务模块 ——
			// 执行中任务图标：DeepSeek 官方 TodoPanel 的 ProgressGlyph 复刻（渐变圆环 + 1s 线性旋转动画）。
			function TaskProgressIcon() {
				const gradientId = react.useId();
				return react.createElement("svg", {
					viewBox: "0 0 14 14",
					width: 16,
					height: 16,
					fill: "none",
					className: "hud-task-progress",
					"aria-hidden": "true",
				},
					react.createElement("defs", null,
						react.createElement("linearGradient", {
							id: gradientId,
							x1: "2.5",
							y1: "12",
							x2: "10.5",
							y2: "3.5",
							gradientUnits: "userSpaceOnUse",
						},
							react.createElement("stop", { stopColor: "currentColor" }),
							react.createElement("stop", { offset: "1", stopColor: "currentColor", stopOpacity: "0" }))),
					react.createElement("circle", { cx: "7", cy: "7", r: "6.4", stroke: `url(#${gradientId})`, strokeWidth: "1.2" }));
			}
			function TasksModule(props) {
				// v0.19.2：已完成任务整组移到列表最下方并默认折叠，组内保持原有先后（先完成的在上面）。
				const [doneExpanded, setDoneExpanded] = react.useState(false);
				const view = splitCompleted(props.todos, (item) => item.status === "completed");
				const done = view.completed.length;
				const active = props.todos.filter((item) => item.status === "in_progress").length;
				const pending = props.todos.length - done - active;
				const renderTask = (item, index) => {
					const isDone = item.status === "completed";
					const isProgress = item.status === "in_progress";
					const icon = isDone
						? react.createElement(Icon, { name: "tasks-done", keepColors: true })
						: isProgress
							? react.createElement(TaskProgressIcon, null)
							: react.createElement(Icon, { name: "tasks-todo" });
					return react.createElement("div", { className: "hud-task-row", "data-done": isDone, key: `${item.content}-${index}` },
						react.createElement("span", { className: "hud-task-icon" }, icon),
						react.createElement("span", { className: "hud-task-name" }, item.content));
				};
				const doneToggle = listMoreButton({
					expanded: doneExpanded,
					remaining: view.completed.length,
					expandText: t("tasksExpandDone"),
					onToggle: setDoneExpanded,
				});
				return react.createElement("div", { className: "hud-section" },
					react.createElement(ModuleHead, {
						icon: "tasks",
						title: t("tasksModule"),
						countText: `${done}/${props.todos.length}`,
						fold: props.fold,
						onToggle: () => props.onFoldChange(!props.fold),
					}),
					props.fold ? null : react.createElement("div", { className: "hud-module-body" },
						view.open.map(renderTask),
						doneExpanded ? view.completed.map(renderTask) : null,
						doneToggle,
						react.createElement("div", { className: "hud-git-summary" },
							interpolate(t("tasksSummary"), { done, active, pending }))));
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
			const NOTE_CLEAR_CONFIRM_MS = 2000;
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
			/** 技能过滤：名称子串匹配、前缀命中优先、截断上限；空查询按原顺序。 */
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
			function noteFilterSkills(items, query, max = NOTE_TRIGGER_MAX_ITEMS) {
				const needle = typeof query === "string" ? query.toLowerCase() : "";
				const list = (Array.isArray(items) ? items : []).filter((item) => typeof item?.name === "string" && item.name !== "");
				if (needle === "") return list.slice(0, max);
				const prefix = [];
				const other = [];
				for (const item of list) {
					const name = item.name.toLowerCase();
					if (name.startsWith(needle)) prefix.push(item);
					else if (name.includes(needle)) other.push(item);
				}
				return [...prefix, ...other].slice(0, max);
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
			function noteRemoteApi(name) {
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
				const skills = noteRemoteApi("skills");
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
			/** 便笺 token 切分：行首/空白后的 /技能 与 @文件、@"含空格文件"，用于高亮层着色。 */
			/**
			 * 把 textarea 的实际排版参数同步给镜像层，保证光标与渲染文字逐字对齐。
			 * 关键点是「滚动条槽宽」：系统强制显示滚动条时 textarea 的可用宽度会比镜像层窄，
			 * 换行位置一旦不同，光标就会和文字错位，因此按实测槽宽补到镜像层的右内边距上。
			 */
			function syncNoteMirror(area) {
				if (area === null || area === undefined || typeof area.parentNode?.querySelector !== "function") return;
				const mirror = area.parentNode.querySelector(".hud-note-mirror");
				if (mirror === null || mirror === undefined) return;
				const style = typeof globalThis.getComputedStyle === "function" ? globalThis.getComputedStyle(area) : null;
				if (style === null || style === undefined) return;
				for (const prop of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing", "lineHeight", "textTransform", "wordSpacing", "textIndent", "paddingTop", "paddingBottom", "paddingLeft", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "boxSizing", "textAlign", "whiteSpace", "overflowWrap", "wordBreak"]) {
					const value = style[prop];
					if (typeof value === "string" && value !== "") mirror.style[prop] = value;
				}
				const paddingRight = Number.parseFloat(style.paddingRight) || 0;
				const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
				const borderRight = Number.parseFloat(style.borderRightWidth) || 0;
				const gutter = Math.max(0, (area.offsetWidth || 0) - (area.clientWidth || 0) - borderLeft - borderRight);
				mirror.style.paddingRight = `${paddingRight + gutter}px`;
				mirror.scrollTop = area.scrollTop;
				mirror.scrollLeft = area.scrollLeft;
			}
			/**
			 * 组合输入期间把文字交还给输入框自身显示：镜像层只渲染已提交的 note.text，
			 * 组合文字只存在于 textarea 内，若不切换就会「看不见字、只剩输入法下划线」。
			 * @param area 便笺正文输入框。
			 * @param composing 是否进入组合态。
			 */
			function setComposingMark(area, composing) {
				const box = area?.parentElement ?? null;
				if (box === null || typeof box.setAttribute !== "function" || typeof box.removeAttribute !== "function") return;
				if (composing === true) box.setAttribute("data-composing", "true");
				else box.removeAttribute("data-composing");
			}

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
					segments.push({ text: token, token: true });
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
				const filesApi = noteRemoteApi("fileReferences");
				const sessionsApi = noteRemoteApi("sessionReferenceResolver");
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
					const mention = noteFileMention(path, kind, false);
					if (mention === undefined) continue;
					const trimmed = path.replace(/[\\/]+$/, "");
					const basename = trimmed.split(/[\\/]/).pop() || trimmed;
					groups.files.push({ group: "files", key: `file:${path}`, fileKind: kind, path, mention, name: kind === "directory" ? `${basename}/` : basename, description: noteFolderOf(path), icon: kind === "directory" ? "folder" : "file" });
				}
				const appendSession = (target, label, updatedAt, group) => {
					if (target === "" || target === sessionId || seenSessions.has(target)) return;
					const mention = noteSessionMention(label, target);
					if (mention === "") return;
					seenSessions.add(target);
					groups[group].push({ group, key: `session:${target}`, sessionId: target, mention, name: label, description: noteRelativeAge(updatedAt), icon: "session" });
				};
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
			/**
			 * 便笺 `/` `@` 补全菜单：portal 到 body 的浮层，避免被面板或弹窗的滚动容器裁剪。
			 * 键盘事件由便笺 textarea 自己处理，这里只负责渲染与鼠标选中。
			 */
			function NoteTriggerMenu(props) {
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

			/** 便笺持久化作用域：工作区路径可用 → 工作区键；否则降级会话级（不跨项目共享）。 */
			function noteScope(props) {
				return props.workspaceKey === null || props.workspaceKey === undefined || props.workspaceKey === ""
					? { key: props.sessionId, workspace: false }
					: { key: props.workspaceKey, workspace: true };
			}

			/** 默认标题：按当前界面语言生成「便笺n」或「Note n」。 */
			function defaultNoteTitle(number) {
				return interpolate(t("noteDefaultTitle"), { count: String(number) });
			}

			/**
			 * 解析自动标题里的编号（「便笺n」/「Note n」），返回最大编号 + 1。
			 * 自定义标题不参与编号，避免把「会议 2024」这类标题误算成序号。
			 */
			function nextNoteNumber(notes, excludeId = null) {
				const pattern = /^(?:便笺|Note)\s*(\d+)$/i;
				let max = 0;
				for (const note of Array.isArray(notes) ? notes : []) {
					if (note === null || note === undefined || note.id === excludeId) continue;
					const match = pattern.exec(String(note.title ?? "").trim());
					if (match !== null) max = Math.max(max, Number(match[1]));
				}
				return max + 1;
			}

			function newNoteId() {
				return `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
			}

			/**
			 * 收敛便笺文档：
			 *   v4 { notes: [{ id, title, text, updatedAt }], height }；
			 *   v3 单便笺 { text, height, updatedAt } → 迁移为一条「便笺1」。
			 * @returns {{ notes: Array, height: number, legacy: boolean } | null} legacy=true 表示需要写回 v4。
			 */
			function normalizeNoteDocument(raw) {
				if (raw === null || raw === undefined || typeof raw !== "object" || Array.isArray(raw)) return null;
				const height = typeof raw.height === "number" && raw.height >= 56 && raw.height <= 600 ? raw.height : NOTE_DEFAULT_HEIGHT;
				if (Array.isArray(raw.notes)) {
					const notes = [];
					for (const entry of raw.notes) {
						if (entry === null || entry === undefined || typeof entry !== "object" || Array.isArray(entry)) continue;
						notes.push({
							id: typeof entry.id === "string" && entry.id !== "" ? entry.id : newNoteId(),
							title: typeof entry.title === "string" ? entry.title : "",
							text: typeof entry.text === "string" ? entry.text : "",
							updatedAt: Number.isFinite(entry.updatedAt) ? entry.updatedAt : 0,
						});
					}
					// 标题编号只增不复用：nextNumber 存在旧值就沿用，否则取现有最大编号 + 1。
					const highest = notes.length === 0 ? 0 : nextNoteNumber(notes) - 1;
					const stored = Number.isFinite(raw.nextNumber) && raw.nextNumber >= 1 ? Math.floor(raw.nextNumber) : 0;
					return { notes, height, legacy: false, nextNumber: Math.max(stored, highest + 1, 1) };
				}
				if (typeof raw.text === "string" || Number.isFinite(raw.updatedAt)) {
					return {
						notes: [{
							id: newNoteId(),
							title: defaultNoteTitle(1),
							text: typeof raw.text === "string" ? raw.text : "",
							updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
						}],
						height,
						legacy: true,
						nextNumber: 2,
					};
				}
				return null;
			}

			/** 读取便笺文档（缺失 → null）。 */
			function readNoteDocument(key) {
				if (typeof key !== "string" || key === "") return null;
				return normalizeNoteDocument(loadJsonStorage(NOTES_STORAGE_KEY)?.[key]);
			}

			/**
			 * 便笺初始化：工作区作用域首次访问时先按候选会话做一次性归并迁移
			 * （旧会话级便笺按 updatedAt 取最新一份），再读取；缺失回空文档。
			 */
			function initialNoteDocument(props) {
				const scope = noteScope(props);
				const empty = { notes: [], height: NOTE_DEFAULT_HEIGHT, legacy: false, nextNumber: 1 };
				if (!scope.workspace) {
					const doc = readNoteDocument(scope.key);
					if (doc === null) return empty;
					if (doc.legacy) persistNoteDocument(scope, doc);
					return doc;
				}
				const storage = loadJsonStorage(NOTES_STORAGE_KEY) ?? {};
				migrateWorkspaceScope(storage, scope.key, props.workspaceCandidates);
				const doc = readNoteDocument(scope.key);
				if (doc === null) return empty;
				// v3 单便笺：首帧即写回 v4（幂等），避免面板在 effect 未执行时仍停留旧结构。
				if (doc.legacy) persistNoteDocument(scope, doc);
				return doc;
			}

			/** 写入便笺文档（v4）；返回 { persisted } 供调用方提示。 */
			function persistNoteDocument(scope, doc) {
				const payload = {
					v: NOTE_STORAGE_VERSION,
					height: typeof doc.height === "number" ? doc.height : NOTE_DEFAULT_HEIGHT,
					notes: Array.isArray(doc.notes) ? doc.notes : [],
					nextNumber: Number.isFinite(doc.nextNumber) && doc.nextNumber >= 1 ? Math.floor(doc.nextNumber) : 1,
				};
				try {
					const storage = globalThis.localStorage;
					if (storage === undefined || storage === null || typeof storage.setItem !== "function") return { persisted: false };
					const map = loadJsonStorage(NOTES_STORAGE_KEY) ?? {};
					map[scope.key] = payload;
					storage.setItem(NOTES_STORAGE_KEY, JSON.stringify(map));
					return { persisted: true };
				} catch { return { persisted: false }; }
			}

			function publishNoteChange(key) {
				if (typeof globalThis.dispatchEvent !== "function" || typeof globalThis.CustomEvent !== "function") return;
				try {
					globalThis.dispatchEvent(new globalThis.CustomEvent(NOTE_CHANGE_EVENT, { detail: { key } }));
				} catch { /* 事件通知不可用不影响当前便笺 */ }
			}

			/**
			 * 清空按钮的三态（纯函数）：
			 *   noop    → 文字与图片都为空（按钮置灰）
			 *   confirm → 第一次点击，进入「确认?」
			 *   clear   → 第二次点击，执行清空
			 * v0.19.0：只有图片也算有内容，此时同样可清空。
			 */
			function noteClearAction(text, confirming, hasImages = false) {
				const hasText = typeof text === "string" && text !== "";
				if (!hasText && hasImages !== true) return "noop";
				return confirming ? "clear" : "confirm";
			}

			/** 图片是否可作为便笺附件（只收图片类型；字节上限交给宿主上传校验）。 */
			function noteImageAcceptable(file) {
				return file !== null && file !== undefined && typeof file.type === "string" && file.type.startsWith("image/");
			}

			/** 从粘贴板 items 里取出图片文件（保持来源顺序）；非图片与目录一律忽略。 */
			function notePasteImageFiles(items) {
				const files = [];
				if (items === null || items === undefined) return files;
				for (const item of Array.from(items)) {
					if (item === null || item === undefined) continue;
					if (item.kind !== "file") continue;
					if (typeof item.type !== "string" || !item.type.startsWith("image/")) continue;
					let file = null;
					try { file = typeof item.getAsFile === "function" ? item.getAsFile() : null; } catch { file = null; }
					if (noteImageAcceptable(file)) files.push(file);
				}
				return files;
			}

			/** 合并图片并截断到上限：返回可加入的图片与被拒绝的数量。 */
			function noteMergeImages(existingCount, incomingCount, max = NOTE_MAX_IMAGES) {
				const room = Math.max(0, max - Math.max(0, existingCount));
				const accepted = Math.min(room, Math.max(0, incomingCount));
				return { accepted, rejected: Math.max(0, incomingCount) - accepted };
			}

			// —— 便笺图片存储（IndexedDB 原图；不可用时降级内存）——
			function openNoteImageDb() {
				if (noteImageDbPromise !== null) return noteImageDbPromise;
				noteImageDbPromise = new Promise((resolve) => {
					try {
						const factory = globalThis.indexedDB;
						if (factory === undefined || factory === null || typeof factory.open !== "function") { resolve(null); return; }
						const request = factory.open(NOTE_IMAGE_DB, 1);
						request.onupgradeneeded = () => {
							try {
								const db = request.result;
								if (typeof db.createObjectStore === "function" && !db.objectStoreNames?.contains?.(NOTE_IMAGE_STORE)) {
									db.createObjectStore(NOTE_IMAGE_STORE, { keyPath: "key" });
								}
							} catch { /* 已存在或不可建 */ }
						};
						request.onsuccess = () => resolve(request.result ?? null);
						request.onerror = () => resolve(null);
						request.onblocked = () => resolve(null);
					} catch { resolve(null); }
				});
				return noteImageDbPromise;
			}
			/** 在一个事务里完成一次读写；任何异常都当作「存储不可用」。 */
			function noteImageRequest(mode, run) {
				return openNoteImageDb().then((db) => new Promise((resolve) => {
					if (db === null) { resolve(null); return; }
					try {
						const tx = db.transaction(NOTE_IMAGE_STORE, mode);
						const store = tx.objectStore(NOTE_IMAGE_STORE);
						const request = run(store);
						request.onsuccess = () => resolve(request.result ?? null);
						request.onerror = () => resolve(null);
						tx.onabort = () => resolve(null);
					} catch { resolve(null); }
				}));
			}
			/**
			 * 读某作用域的图片值：v4 为「便笺 id → 记录数组」的映射；
			 * 旧版为数组（调用方按便笺1 迁移）。缺失/失败 → null。
			 */
			async function readNoteImageValue(key) {
				if (typeof key !== "string" || key === "") return null;
				const record = await noteImageRequest("readonly", (store) => store.get(key));
				if (record === null || record === undefined) return noteImageMemory.get(key) ?? null;
				return record.images ?? noteImageMemory.get(key) ?? null;
			}
			/** 写某作用域的图片映射：IndexedDB 与内存降级同时写，返回是否已持久化。 */
			async function writeNoteImageMap(key, images) {
				if (typeof key !== "string" || key === "") return false;
				const record = { key, updatedAt: Date.now(), images };
				noteImageMemory.set(key, images);
				const written = await noteImageRequest("readwrite", (store) => store.put(record));
				return written !== null;
			}
			/** 删除某作用域的图片记录（清空便笺时调用）。 */
			async function deleteNoteImages(key) {
				if (typeof key !== "string" || key === "") return false;
				noteImageMemory.delete(key);
				const result = await noteImageRequest("readwrite", (store) => store.delete(key));
				return result !== null;
			}

			/** 把 IndexedDB 里的 Blob 记录转成可渲染的内存图片（含 objectURL）。 */
			function hydrateNoteImages(records) {
				if (!Array.isArray(records)) return [];
				const out = [];
				for (const record of records.slice(0, NOTE_MAX_IMAGES)) {
					if (record === null || typeof record !== "object") continue;
					if (record.blob === undefined || record.blob === null) continue;
					let url = "";
					try { url = globalThis.URL?.createObjectURL?.(record.blob) ?? ""; } catch { url = ""; }
					out.push({
						id: typeof record.id === "string" && record.id !== "" ? record.id : `note-image-${out.length}`,
						type: typeof record.type === "string" ? record.type : "image/png",
						name: typeof record.name === "string" && record.name !== "" ? record.name : "image",
						blob: record.blob,
						url,
					});
				}
				return out;
			}
			/** 内存图片 → 可持久化记录（去掉 objectURL）。 */
			function dehydrateNoteImages(images) {
				return (Array.isArray(images) ? images : []).slice(0, NOTE_MAX_IMAGES).map((image) => ({
					id: image.id,
					type: image.type,
					name: image.name,
					blob: image.blob,
				}));
			}
			function releaseNoteImage(image) {
				if (image === null || image === undefined || typeof image.url !== "string" || image.url === "") return;
				try { globalThis.URL?.revokeObjectURL?.(image.url); } catch { /* 释放失败不影响功能 */ }
			}

			/**
 * v0.22.0：一条消息的图片上限。
 * DSH 输入框按宿主 projection 的 maxImagesPerMessage 限制（当前为 20 张）；
 * 插件走 input.addAttachments 不受该检查，因此 @ 引用时自行裁剪并提示。
 */
const COMPOSER_IMAGE_LIMIT = 20;

/** 便笺图片 → 会话输入框可用的 File（宿主 createDrafts 只接受 File）。 */
			function noteImageFile(image) {
				if (typeof globalThis.File !== "function") return null;
				try { return new globalThis.File([image.blob], image.name, { type: image.type }); } catch { return null; }
			}

			/**
			 * 解析「便笺 ↔ 会话输入框」的目标会话：与「添加至对话」同一套解析规则，
			 * 未绑定时先打开该会话并等待绑定（新建页选出的最近会话可能尚未绑定）。
			 */
			async function resolveComposerTarget(sessionId) {
				if (typeof sessionId !== "string" || sessionId === "") return null;
				try {
					const sessions = ctx.get("sessions");
					let actx = sessions?.scope?.(sessionId);
					if (actx === undefined && typeof ctx.get("uiWorkspace")?.openSession === "function") {
						await ctx.get("uiWorkspace").openSession(sessionId);
						for (let attempt = 0; attempt < 30 && actx === undefined; attempt += 1) {
							actx = sessions?.scope?.(sessionId);
							if (actx === undefined) await new Promise(resolve => globalThis.setTimeout(resolve, 100));
						}
					}
					if (actx === undefined) return null;
					const conversation = ctx.get("conversation");
					if (conversation === undefined || conversation === null) return null;
					const input = conversation.input?.for?.(actx);
					if (input === undefined || input === null || input.state === undefined) return null;
					return { sessionId, sessions, conversation, input, snapshot: input.state.getSnapshot() };
				} catch { return null; }
			}

			/** 提交进行中的阶段：此时编辑草稿会被宿主拒绝，便笺侧提前判断并提示。 */
			function composerBusyPhase(phase) {
				return phase === "adjudicating" || phase === "submitting" || phase === "sending";
			}

			/**
			 * 只读解析某会话的输入框（**不打开会话**，也不会跳页）：用于订阅草稿是否有内容。
			 * 会话尚未绑定 scope 时返回 null，由调用方重试。
			 */
			function readComposerInput(sessionId) {
				if (typeof sessionId !== "string" || sessionId === "") return null;
				try {
					const actx = ctx.get("sessions")?.scope?.(sessionId);
					if (actx === undefined || actx === null) return null;
					const conversation = ctx.get("conversation");
					if (conversation === undefined || conversation === null) return null;
					return conversation.input?.for?.(actx) ?? null;
				} catch { return null; }
			}

			/** 输入框快照里是否有文字或图片——「从聊天导入」的可用条件（纯函数）。 */
			function composerDraftHasContent(snapshot) {
				if (snapshot === null || snapshot === undefined || typeof snapshot !== "object") return false;
				if (String(snapshot.draft ?? "") !== "") return true;
				return Array.isArray(snapshot.attachmentIds) && snapshot.attachmentIds.length > 0;
			}

			/**
			 * 订阅会话输入框「有内容」状态（文字或图片），供「从聊天导入」按钮置灰。
			 * 首帧同步读取（已绑定会话不会先闪一下置灰），之后跟随 input.state 变化；
			 * 尚未绑定 scope 时按 150ms 重试（最多约 6 秒），全程不打开会话、不改变当前页面。
			 */
			function useComposerHasContent(sessionId) {
				const [hasContent, setHasContent] = react.useState(() => composerDraftHasContent(readComposerInput(sessionId)?.state?.getSnapshot?.()));
				react.useEffect(() => {
					let alive = true;
					let timer = null;
					let unsubscribe = null;
					let attempts = 0;
					const read = (store) => {
						if (!alive) return;
						setHasContent(composerDraftHasContent(store.getSnapshot()));
					};
					const attach = () => {
						timer = null;
						if (!alive) return;
						const store = readComposerInput(sessionId)?.state;
						if (store === undefined || store === null || typeof store.getSnapshot !== "function") {
							attempts += 1;
							// 约 6 秒仍拿不到绑定就放弃：会话可能已归档或被回收，按钮保持置灰。
							if (attempts <= 40) timer = globalThis.setTimeout?.(attach, 150) ?? null;
							return;
						}
						read(store);
						if (typeof store.subscribe === "function") unsubscribe = store.subscribe(() => read(store));
					};
					attach();
					return () => {
						alive = false;
						if (timer !== null) globalThis.clearTimeout?.(timer);
						if (typeof unsubscribe === "function") unsubscribe();
					};
				}, [sessionId]);
				return hasContent;
			}

			/**
			 * 清空会话输入框（v0.19.0 修复：写入前必须先清空目标，而不是直接覆盖）。
			 * 顺序：setDraft("") 清掉文字与行内引用 chip → 重新读实时快照拿到当前全部附件 id →
			 * 逐个移除并释放草稿附件（宿主释放时会撤销图片预览 URL 并 abort 上传）。
			 * @param target resolveComposerTarget 的结果。
			 * @returns {{ ok: boolean, hadContent: boolean }}
			 */
			function clearComposerDraft(target) {
				const { conversation, input } = target;
				const before = input.state.getSnapshot();
				const hadText = String(before.draft ?? "") !== "";
				try { input.setDraft(""); } catch { return { ok: false, hadContent: hadText }; }
				// 清文字后重新取一次快照：附件列表与 setDraft 无关，但实时读取可避免用到过期快照。
				const snapshot = input.state.getSnapshot();
				const previousIds = Array.isArray(snapshot.attachmentIds) ? [...snapshot.attachmentIds] : [];
				// 先解析旧草稿对象再释放：resolve 之后 controller 里才有对象可释放（避免 blob URL 泄漏）。
				const previousDrafts = previousIds.length > 0 && typeof conversation.resolveDraftAttachments === "function"
					? conversation.resolveDraftAttachments(previousIds)
					: [];
				for (const id of previousIds) {
					try { input.removeAttachment?.(id); } catch { /* 单个移除失败不影响后续 */ }
				}
				if (previousDrafts.length > 0 && typeof conversation.releaseDraftAttachments === "function") {
					try { conversation.releaseDraftAttachments(previousDrafts); } catch { /* 释放失败仅内存 */ }
				}
				return { ok: true, hadContent: hadText || previousIds.length > 0 };
			}

			/**
			 * v0.22.0：便笺图片在输入框附件里的展示名。
			 * 便笺图片的原文件名通常都是 image.png，多条便笺一起引用时无法区分，
			 * 因此按「便笺标题-图N.扩展名」重命名；标题里的路径/控制字符替换成下划线。
			 */
			function noteQuoteImageName(title, index, image) {
				const safe = String(title ?? "").replace(/[\\/:*?"<>|\s]+/gu, "_").slice(0, 40) || "便笺";
				const type = typeof image?.type === "string" ? image.type : "";
				const ext = type.startsWith("image/") ? type.slice("image/".length).replace(/^jpeg$/u, "jpg") : "png";
				return `${safe}-图${index}.${ext}`;
			}

			/**
			 * 把便笺图片**追加**为会话草稿附件（不清空输入框，v0.22.0 便笺 @ 引用专用）。
			 * 与 writeComposerDraft 的图片段同源：blob → File → createDrafts → addAttachments；
			 * 附件被拒时尽力释放已创建的草稿，避免图片预览 URL 泄漏。
			 * @param nameOf 可选：把图片重命名成可区分的文件名（如「便笺标题-图1.png」）。
			 *   不传时保持便笺原始文件名，与「添加至聊天」的既有行为一致。
			 * @returns {{ images: number, reason?: string }}
			 *   reason：images-unsupported（宿主不支持图片通道）/ attachments-rejected（附件被拒）
			 */
			function appendDraftAttachments(target, images, nameOf) {
				const list = Array.isArray(images) ? images : [];
				if (list.length === 0) return { images: 0 };
				const { conversation, input, sessionId } = target;
				const files = list.map((image, index) => {
					const file = noteImageFile(image);
					if (file === null || typeof nameOf !== "function") return file;
					// 重命名只在 File 通道可用时生效；失败退回原文件，不影响附件本身。
					try {
						return new globalThis.File([image.blob], nameOf(image, index), { type: image.type });
					} catch { return file; }
				}).filter((file) => file !== null);
				if (files.length === 0 || typeof conversation.createDrafts !== "function" || typeof input.addAttachments !== "function") {
					return { images: 0, reason: "images-unsupported" };
				}
				const binding = (() => { try { return target.sessions?.binding?.(sessionId); } catch { return undefined; } })();
				let ordinary = false;
				try { ordinary = binding?.session?.getSnapshot?.()?.subagent === null; } catch { ordinary = false; }
				let drafts = [];
				try { drafts = conversation.createDrafts(sessionId, files, ordinary); } catch { drafts = []; }
				const ids = Array.isArray(drafts) ? drafts.map((draft) => draft.id) : [];
				let added = false;
				try { added = input.addAttachments(ids) === true; } catch { added = false; }
				if (!added) {
					if (Array.isArray(drafts) && drafts.length > 0 && typeof conversation.releaseDraftAttachments === "function") {
						try { conversation.releaseDraftAttachments(drafts); } catch { /* 释放失败仅内存 */ }
					}
					return { images: 0, reason: "attachments-rejected" };
				}
				return { images: ids.length };
			}

			/**
			 * 把文字与便笺图片写入会话输入框（清空之后的第二阶段）。
			 * @returns {{ images: number, reason?: string }}
			 *   reason：write-failed（写字失败）/ images-unsupported（宿主不支持图片通道）/ attachments-rejected（附件被拒）
			 */
			function writeComposerDraft(target, text, images) {
				try { target.input.setDraft(typeof text === "string" ? text : ""); } catch { return { images: 0, reason: "write-failed" }; }
				return appendDraftAttachments(target, images);
			}

			/**
			 * 用便笺内容覆盖会话输入框：**先清空**（文字 + 全部旧图片并释放），**再写入**便笺文字与图片。
			 * 清空后写入失败不回滚（已确认的降级语义）：输入框保持已清空 + 已写入的部分并提示。
			 * @param sessionId 目标会话。
			 * @param text 便笺文字。
			 * @param images 便笺图片（内存对象，含 blob）。
			 * @returns {{ ok: boolean, reason?: string, images: number }}
			 */
			async function replaceComposerWithNote(sessionId, text, images) {
				const target = await resolveComposerTarget(sessionId);
				if (target === null) return { ok: false, reason: "no-target", images: 0 };
				if (composerBusyPhase(target.input.state.getSnapshot().phase)) return { ok: false, reason: "busy", images: 0 };
				const cleared = clearComposerDraft(target);
				if (!cleared.ok) return { ok: false, reason: "clear-failed", images: 0 };
				const written = writeComposerDraft(target, text, images);
				try { target.input.focus?.(); } catch { /* 聚焦失败不影响结果 */ }
				if (written.reason === "write-failed") return { ok: false, reason: "write-failed", images: 0 };
				return written.reason === undefined
					? { ok: true, images: written.images }
					: { ok: true, reason: written.reason, images: written.images };
			}

			/**
			 * 把一条便笺**追加引用**到会话输入框（v0.22.0 便笺条「@」按钮）。
			 * 文字走官方 `input.insertQuote`：发送后是 Markdown 引用块，输入框里只显示 summary.label；
			 * 图片走草稿附件；正文末尾追加「附图N：原文件名」清单，便于模型把正文里的「图一/图二」与附件对上。
			 * 不清空输入框里已有的文字、引用与附件（与「添加至聊天」的覆盖语义区分）。
			 * @param sessionId 目标会话。
			 * @param note 便笺对象（含 text、title）。
			 * @param images 便笺图片（内存对象，含 blob）。
			 * @param labels 文案工厂：chipLabel(title) / imageDetail(count) / imageLine(index, name)。
			 * @returns {{ ok: boolean, reason?: string, images?: number }}
			 *   reason：no-target / busy / unsupported / empty / insert-failed / images-failed
			 */
			async function appendNoteQuoteToComposer(sessionId, note, images, labels) {
				const target = await resolveComposerTarget(sessionId);
				if (target === null) return { ok: false, reason: "no-target" };
				if (composerBusyPhase(target.input.state.getSnapshot().phase)) return { ok: false, reason: "busy" };
				// 老版本 DSH 没有 insertQuote：直接按「不支持」提示，不退回覆盖写入。
				if (typeof target.input.insertQuote !== "function") return { ok: false, reason: "unsupported" };
				const factories = typeof labels === "object" && labels !== null ? labels : {};
				const chipOf = typeof factories.chipLabel === "function" ? factories.chipLabel : (value) => `便笺：${value}`;
				const detailOf = typeof factories.imageDetail === "function" ? factories.imageDetail : (count) => `${count} 张图`;
				const lineOf = typeof factories.imageLine === "function" ? factories.imageLine : (index, name) => `附图${index}：${name}`;
				const rawText = typeof note?.text === "string" ? note.text : "";
				const title = String(note?.title ?? "");
				// 纯图便笺用标题当引用文本，保证引用块非空（insertQuote 会拒绝空文本）。
				const body = rawText.trim() !== "" ? rawText : title;
				if (body.trim() === "") return { ok: false, reason: "empty" };
				const list = Array.isArray(images) ? images : [];
				// v0.22.0：输入框最多 20 张图，超出部分不附上（引用照常），由调用方提示用户。
				const snapshot = target.input.state.getSnapshot();
				const used = Array.isArray(snapshot.attachmentIds) ? snapshot.attachmentIds.length : 0;
				const room = Math.max(0, COMPOSER_IMAGE_LIMIT - used);
				const attachable = list.slice(0, room);
				const limited = attachable.length < list.length
					? { attached: attachable.length, total: list.length, used, limit: COMPOSER_IMAGE_LIMIT }
					: null;
				// 附图清单与附件共用同一套文件名：便笺标题 + 序号，多条便笺混引时也能对上。
				// 只列真正附上的图片，避免正文里出现对不上的「附图N」。
				const names = attachable.map((image, index) => noteQuoteImageName(title, index + 1, image));
				const manifest = attachable.map((image, index) => lineOf(index + 1, names[index]));
				// v0.22.0：正文非空时把便笺标题放在引用块开头（纯图便笺已在正文位用过标题，不重复）。
				const heading = rawText.trim() !== "" && title.trim() !== "" ? `**${title}**` : "";
				const chunks = [heading, body, manifest.length === 0 ? "" : manifest.join("\n")].filter((chunk) => chunk !== "");
				const quoteText = chunks.join("\n\n");
				const chip = chipOf(title);
				// summary.body 留空：正文已在引用块里，chip 只显示 label，浮层看 title / detail。
				const summary = { label: chip, title: chip, body: "" };
				if (attachable.length > 0) summary.detail = detailOf(attachable.length);
				let inserted = false;
				try { inserted = target.input.insertQuote(quoteText, summary) === true; } catch { inserted = false; }
				if (!inserted) return { ok: false, reason: "insert-failed" };
				const attached = appendDraftAttachments(target, attachable, (image, index) => noteQuoteImageName(title, index + 1, image));
				try { target.input.focus?.(); } catch { /* 聚焦失败不影响结果 */ }
				// 超限被裁剪：引用与已附图片都保留，另回传 limited 供界面提示。
				if (limited !== null) return { ok: true, reason: "images-limited", images: attached.images, limited };
				// 有图片却一张也没加进去（如 createDrafts 抛错后返回 0）同样按图片失败提示。
				if (attached.reason !== undefined || (attachable.length > 0 && attached.images === 0)) {
					return { ok: true, reason: "images-failed", images: 0 };
				}
				return { ok: true, images: attached.images };
			}

			/**
			 * 便笺覆盖写入（v0.19.0 修复）：先清空便笺（写空文字 → 释放旧图片 → 删除 IndexedDB 记录），
			 * 再写入新内容（文字 → 图片）。写入阶段失败不回滚，调用方按「已清空」同步界面。
			 * @param io { persistText(text) → { persisted, payload }, releaseImages(images), dropImages(), saveImages(images) }
			 * @param current { images } 当前便笺图片（用于释放 objectURL）。
			 * @param next { text, images } 新内容。
			 * @returns {{ ok: boolean, reason?: string, cleared?: boolean, payload?: object, images?: Array }}
			 */
			function overwriteNoteContent(io, current, next) {
				// 1) 先清空：空文字落盘失败就中止，旧内容（含图片）原样保留。
				const emptied = io.persistText("");
				if (emptied === null || emptied === undefined || emptied.persisted !== true) return { ok: false, reason: "storage" };
				io.releaseImages(Array.isArray(current?.images) ? current.images : []);
				io.dropImages();
				// 2) 再写入：文字落盘失败时便笺已被清空（不回滚），返回空文字的 payload 供界面同步。
				const written = io.persistText(typeof next?.text === "string" ? next.text : "");
				if (written === null || written === undefined || written.persisted !== true) {
					return { ok: false, reason: "storage", cleared: true, payload: emptied.payload };
				}
				const images = Array.isArray(next?.images) ? next.images : [];
				io.saveImages(images);
				return { ok: true, payload: written.payload, images };
			}

			/**
			 * 读取会话输入框的文字与图片（「从聊天导入」用）。
			 * @returns null（无目标/服务缺失）或 { text, files, skippedFiles }。
			 */
			async function readComposerForNote(sessionId) {
				const target = await resolveComposerTarget(sessionId);
				if (target === null) return null;
				const { conversation, input } = target;
				const snapshot = input.state.getSnapshot();
				const ids = Array.isArray(snapshot.attachmentIds) ? snapshot.attachmentIds : [];
				const drafts = ids.length > 0 && typeof conversation.resolveDraftAttachments === "function"
					? conversation.resolveDraftAttachments(ids)
					: [];
				const files = [];
				let skippedFiles = 0;
				for (const draft of drafts) {
					if (draft?.kind === "image" && draft.file !== undefined && draft.file !== null) files.push(draft.file);
					else skippedFiles += 1;
				}
				return { text: String(snapshot.draft ?? ""), files, skippedFiles };
			}

			/** 便笺确认弹窗（覆盖输入框 / 覆盖便笺都走它，portal 到 body）。 */
			function NoteConfirmDialog(props) {
				// v0.21.1：遮罩关闭改用安全判定（与便笺编辑弹窗、设置弹窗一致）
				const overlayDismiss = useOverlayDismiss(props.onClose);
				const modal = react.createElement("div", {
					className: "hud-modal hud-settings-modal",
					role: "dialog",
					"aria-modal": "true",
					"aria-label": props.title,
					...overlayDismiss,
					onKeyDown: (event) => { if (isImeComposing(event)) return; if (event.key === "Escape") props.onClose(); },
				},
					react.createElement("div", { className: "hud-modal-card hud-modal-card-sm", onClick: (event) => event.stopPropagation() },
						react.createElement("div", { className: "hud-modal-head" },
							react.createElement(Icon, { name: "note", size: 13 }),
							react.createElement("span", { className: "hud-modal-title" }, props.title),
							react.createElement("button", { type: "button", className: "hud-modal-close", onClick: props.onClose }, t("closeModal"))),
						react.createElement("div", { className: "hud-modal-body" },
							react.createElement("div", { className: "hud-confirm-body" },
								react.createElement("div", { className: "hud-confirm-note" }, props.note)),
							react.createElement("div", { className: "hud-confirm-actions" },
								react.createElement("button", { type: "button", className: "hud-settings-btn", "data-kind": "cancel", onClick: props.onClose }, t("settingsCancel")),
								props.danger === true
								? react.createElement("button", { type: "button", className: "hud-btn-danger", onClick: props.onConfirm }, props.confirmLabel)
								: react.createElement("button", { type: "button", className: "hud-settings-btn", "data-kind": "confirm", onClick: props.onConfirm }, props.confirmLabel)))));
				return react_dom.createPortal(modal, document.body);
			}

			// —— v0.22.0：便笺图片放大预览 ——
			/** 缩放上下限（25%–400%）。 */
			const NOTE_ZOOM_MIN = 0.25;
			const NOTE_ZOOM_MAX = 4;
			/** 把任意缩放值夹到允许区间；非有限值按 100% 处理。 */
			function clampNoteZoom(value) {
				return Number.isFinite(value) ? Math.min(NOTE_ZOOM_MAX, Math.max(NOTE_ZOOM_MIN, value)) : 1;
			}
			/**
			 * 以指针为锚点缩放时的平移量：锚点下的像素在缩放前后保持不动。
			 * @param zoom 当前缩放；nextZoom 目标缩放；pan 当前平移（像素）
			 * @param pointer 指针相对预览区的位置；center 预览区中心（像素）
			 */
			function noteZoomPanForAnchor(zoom, nextZoom, pan, pointer, center) {
				const ratio = nextZoom / zoom;
				return {
					x: pan.x + (pointer.x - center.x - pan.x) * (1 - ratio),
					y: pan.y + (pointer.y - center.y - pan.y) * (1 - ratio),
				};
			}
			/**
			 * 便笺图片大图预览（portal 到 body）。
			 * 支持：Esc / 遮罩 / 关闭按钮退出；←/→ 或操作栏切换；滚轮与触控板捏合缩放；放大后按住拖拽平移。
			 */
			function NoteImageLightbox(props) {
				const images = Array.isArray(props.images) ? props.images : [];
				const index = Number.isSafeInteger(props.index) && props.index >= 0 && props.index < images.length ? props.index : 0;
				const image = images[index] ?? null;
				const [zoom, setZoom] = react.useState(1);
				const [pan, setPan] = react.useState({ x: 0, y: 0 });
				const [dragging, setDragging] = react.useState(false);
				const dragRef = react.useRef(null);
				const suppressClickRef = react.useRef(false);
				const frameRef = react.useRef(null);
				// 切图时复位缩放与平移，避免带着上一张的缩放看下一张。
				react.useEffect(() => {
					setZoom(1);
					setPan({ x: 0, y: 0 });
					setDragging(false);
				}, [props.index]);
				const resetZoom = () => { setZoom(1); setPan({ x: 0, y: 0 }); };
				const canNavigate = images.length > 1;
				const step = (delta) => {
					if (!canNavigate) return;
					props.onIndexChange?.((index + delta + images.length) % images.length);
				};
				const onWheel = (event) => {
					event.preventDefault();
					const frame = frameRef.current;
					if (frame === null) return;
					const rect = frame.getBoundingClientRect();
					const pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
					// 触控板捏合会带 ctrlKey：给更大的灵敏度；滚轮按指数缩放，100%→400% 手感连续。
					const sensitivity = event.ctrlKey ? 0.01 : 0.0015;
					const nextZoom = clampNoteZoom(zoom * Math.exp(-event.deltaY * sensitivity));
					setPan(noteZoomPanForAnchor(zoom, nextZoom, pan, pointer, { x: rect.width / 2, y: rect.height / 2 }));
					setZoom(nextZoom);
				};
				const onPointerDown = (event) => {
					if (event.button !== 0) return;
					const inBar = event.target?.closest?.(".hud-note-lightbox-bar, .hud-note-lightbox-close") ?? null;
					if (inBar !== null) return;
					suppressClickRef.current = false;
					dragRef.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, panX: pan.x, panY: pan.y, moved: false };
					event.currentTarget.setPointerCapture?.(event.pointerId);
					setDragging(true);
				};
				const onPointerMove = (event) => {
					const drag = dragRef.current;
					if (drag === null || drag.id !== event.pointerId) return;
					const dx = event.clientX - drag.startX;
					const dy = event.clientY - drag.startY;
					if (!drag.moved && Math.hypot(dx, dy) > 4) drag.moved = true;
					if (drag.moved) setPan({ x: drag.panX + dx, y: drag.panY + dy });
				};
				const onPointerUp = (event) => {
					const drag = dragRef.current;
					if (drag === null || drag.id !== event.pointerId) return;
					dragRef.current = null;
					event.currentTarget.releasePointerCapture?.(event.pointerId);
					setDragging(false);
					// 真的拖动过：吞掉紧随其后的 click，避免松手时被当成点遮罩而关闭预览。
					if (drag.moved) suppressClickRef.current = true;
				};
				react.useEffect(() => {
					const onKeyDown = (event) => {
						if (isImeComposing(event)) return;
						if (event.key === "Escape") { event.preventDefault(); props.onClose(); return; }
						if (event.key === "ArrowLeft") { event.preventDefault(); step(-1); return; }
						if (event.key === "ArrowRight") { event.preventDefault(); step(1); }
					};
					globalThis.addEventListener?.("keydown", onKeyDown, true);
					return () => globalThis.removeEventListener?.("keydown", onKeyDown, true);
				}, [props, images.length]);
				if (image === null) return null;
				const percent = Math.round(zoom * 100) + "%";
				const lightbox = react.createElement("div", {
					className: "hud-note-lightbox",
					role: "dialog",
					"aria-modal": "true",
					"aria-label": image.name,
					onClick: () => {
						if (suppressClickRef.current) { suppressClickRef.current = false; return; }
						props.onClose();
					},
				},
					react.createElement("button", {
						type: "button",
						className: "hud-note-lightbox-close",
						onClick: (event) => { event.stopPropagation(); props.onClose(); },
					}, t("closeModal")),
					react.createElement("div", {
						className: "hud-note-lightbox-frame",
						ref: frameRef,
						onWheel,
						onPointerDown,
						onPointerMove,
						onPointerUp,
						onPointerCancel: onPointerUp,
						onDoubleClick: resetZoom,
						"data-dragging": dragging,
					},
						react.createElement("img", {
							src: image.url,
							alt: image.name,
							draggable: false,
							style: { transform: "translate(" + pan.x + "px," + pan.y + "px) scale(" + zoom + ")" },
							onClick: (event) => event.stopPropagation(),
						})),
					react.createElement("div", {
						className: "hud-note-lightbox-bar",
						onClick: (event) => event.stopPropagation(),
						onPointerDown: (event) => event.stopPropagation(),
					},
						react.createElement("button", {
							type: "button",
							className: "hud-note-zoom-btn",
							disabled: !canNavigate,
							"aria-label": t("noteImagePrevious"),
							title: t("noteImagePrevious"),
							onClick: () => step(-1),
						}, "\u2039"),
						react.createElement("span", { className: "hud-note-zoom-index" }, (index + 1) + "/" + images.length),
						react.createElement("button", {
							type: "button",
							className: "hud-note-zoom-btn",
							disabled: !canNavigate,
							"aria-label": t("noteImageNext"),
							title: t("noteImageNext"),
							onClick: () => step(1),
						}, "\u203A"),
						// v0.22.0：缩放百分比排在「下一张」右侧（页码之后先切换、再显示缩放）。
						react.createElement("button", {
							type: "button",
							className: "hud-note-zoom-btn hud-note-zoom-percent",
							"aria-label": t("noteImageZoomReset"),
							title: t("noteImageZoomReset"),
							onClick: resetZoom,
						}, percent)));
				return react_dom.createPortal(lightbox, document.body);
			}

			/**
			 * v0.21.0：便笺内容编辑弹窗外壳。
			 * 只负责遮罩、头部标题与关闭按钮、焦点进入/还原；正文由便笺模块渲染，
			 * 以保证与面板内联编辑视图使用同一套字段与处理函数。
			 * 关闭方式：右上角关闭按钮、点击弹窗外侧（不绑定 Esc）。
			 */
			function NoteEditorDialog(props) {
				const cardRef = react.useRef(null);
				// v0.21.1：在标题/正文输入框里按下拖动选中文字、指针移到弹窗外再松开时，
				// 浏览器会把 click 派发到遮罩上；改用安全判定后不再误关弹窗。
				const overlayDismiss = useOverlayDismiss(props.onClose);
				react.useEffect(() => {
					const previous = typeof document !== "undefined" ? document.activeElement : null;
					cardRef.current?.focus?.();
					return () => { previous?.focus?.(); };
				}, []);
				const dialog = react.createElement("div", {
					className: "hud-modal hud-note-editor-modal",
					role: "dialog",
					"aria-modal": "true",
					"aria-labelledby": "hud-note-editor-title",
					...overlayDismiss,
				},
					react.createElement("div", {
						className: "hud-modal-card hud-note-editor-card",
						ref: cardRef,
						tabIndex: -1,
						onClick: (event) => event.stopPropagation(),
					},
						react.createElement("div", { className: "hud-modal-head" },
							react.createElement(Icon, { name: "note", size: 13 }),
							react.createElement("span", { className: "hud-modal-title", id: "hud-note-editor-title" }, props.title),
							react.createElement("button", {
								type: "button",
								className: "hud-modal-close",
								onClick: props.onClose,
							}, t("closeModal"))),
						react.createElement("div", { className: "hud-modal-body hud-note-editor-body" }, props.children)));
				return react_dom.createPortal(dialog, document.body);
			}

			function NoteModule(props) {
				const scope = react.useMemo(() => noteScope(props), [props.workspaceKey, props.sessionId]);
				const maxCount = normalizeNoteMaxCount(props.noteMaxCount ?? NOTE_COUNT_DEFAULT);
				// v0.21.0：开启后点击便笺条在弹窗中编辑，模块保持列表视图。
				const popupEdit = props.notePopupEdit === true;
				const [doc, setDoc] = react.useState(() => initialNoteDocument(props));
				// null = 便笺条列表；{ noteId } = 便笺内容编辑视图（弹窗关闭时使用）
				const [view, setView] = react.useState(null);
				// v0.21.0：弹窗编辑中的便笺 id（null = 未打开弹窗）。
				const [popupNoteId, setPopupNoteId] = react.useState(null);
				const [images, setImages] = react.useState([]);
				const [preview, setPreview] = react.useState(null);
				// null | { kind: "add"|"import"|"delete"|"deleteAll", noteId? }
				const [confirm, setConfirm] = react.useState(null);
				const [clearConfirming, setClearConfirming] = react.useState(false);
				// v0.20.1：便笺条删除改为行内二次确认（不再弹窗）。
				const [deleteConfirmId, setDeleteConfirmId] = react.useState(null);
				const [barDrag, setBarDrag] = react.useState(null);
				const [barSettling, setBarSettling] = react.useState(false);
				const [imageDrag, setImageDrag] = react.useState(null);
				// v0.21.1：图片拖动落位的那一帧临时关闭 transform 过渡，避免「清空 transform + DOM 重排」
				// 同拍发生时每张缩略图按新旧基准位差再滑一遍（表现为松手后左右抽动）。
				const [imageSettling, setImageSettling] = react.useState(false);
				const areaRef = react.useRef(null);
				const clearButtonRef = react.useRef(null);
				const clearTimerRef = react.useRef(null);
				const barListRef = react.useRef(null);
				const barDragRef = react.useRef(null);
				const barDropRef = react.useRef(false);
				const barSettleTimerRef = react.useRef(null);
				const imageStripRef = react.useRef(null);
				const imageDragRef = react.useRef(null);
				const imageDragCleanupRef = react.useRef(null);
				const imageSettleTimerRef = react.useRef(null);
				// 拖动结束后浏览器仍可能补发一次 click：记录本次是否真的移动过，用来抑制「拖动即放大」。
				const imageDragMovedRef = react.useRef(false);
				const imageDragSuppressClickRef = react.useRef(false);
				const imageWriteQueueRef = react.useRef(Promise.resolve());
				const storageWarnRef = react.useRef(false);
				const docRef = react.useRef(doc);
				docRef.current = doc;
				const viewRef = react.useRef(view);
				viewRef.current = view;
				const popupNoteIdRef = react.useRef(popupNoteId);
				popupNoteIdRef.current = popupNoteId;
				const imagesRef = react.useRef(images);
				imagesRef.current = images;
				// v0.21.0 修复：新建便笺时把内存图片交接给图片加载 effect，避免异步写入完成前
				// 从 IndexedDB 读到旧记录而把刚导入的图片清空。
				const pendingImagesRef = react.useRef(null);
				const targetSessionId = props.sendSessionId === null || props.sendSessionId === undefined ? "" : props.sendSessionId;
				const composerHasContent = useComposerHasContent(targetSessionId);
				const openNote = view === null ? null : doc.notes.find((note) => note.id === view.noteId) ?? null;
				const popupNote = popupNoteId === null ? null : doc.notes.find((note) => note.id === popupNoteId) ?? null;
				// 当前正在编辑的便笺（弹窗优先）；所有编辑类操作都以它为准。
				const activeNote = popupNote ?? openNote;
				// 当前正在编辑的便笺 id（内联视图或弹窗），用于图片加载与跨窗口同步。
				const editNoteId = popupNoteId ?? (view === null ? "" : view.noteId);
				const editNoteIdRef = react.useRef(editNoteId);
				editNoteIdRef.current = editNoteId;
				const cancelClearConfirmation = react.useCallback(() => {
					if (clearTimerRef.current !== null) {
						globalThis.clearTimeout?.(clearTimerRef.current);
						clearTimerRef.current = null;
					}
					setClearConfirming(false);
				}, []);
				/** 本地存储不可用时只提示一次，避免每次按键都弹 toast。 */
				const warnStorageOnce = () => {
					if (storageWarnRef.current) return;
					storageWarnRef.current = true;
					toast(t("noteStorageUnavailable"), "warn");
				};
				const persistDoc = (next) => {
					const result = persistNoteDocument(scope, next);
					if (!result.persisted) warnStorageOnce();
					setDoc(next);
					return result;
				};
				const withNotePatch = (noteId, patch) => ({
					...docRef.current,
					notes: docRef.current.notes.map((note) => (note.id === noteId ? { ...note, ...patch, updatedAt: Date.now() } : note)),
				});
				const updateNote = (noteId, patch) => {
					if (!docRef.current.notes.some((note) => note.id === noteId)) return;
					persistDoc(withNotePatch(noteId, patch));
				};
				// —— v0.23.3：便笺 `/` 技能菜单与 `@` 文件/会话菜单 ——
				// 菜单状态：{ noteId, token:{trigger,start,end,query,quoted}, kind, items, active, loading, style }
				const [triggerMenu, setTriggerMenu] = react.useState(null);
				const triggerSeqRef = react.useRef(0);
				const triggerTimerRef = react.useRef(null);
				const triggerAbortRef = react.useRef(null);
				// 本轮：Tab 下钻目录会在文本里留下 @"dir/ 这样的残缺引用，若随后直接收起菜单（Esc / 失焦），
				// 需要在原位置补一个空格。这里记住下钻后的插入位置与当时的全文，收尾时校验文本未变才动。
				const drillPendingRef = react.useRef(null);
				/** 关闭菜单并让在途请求失效（递增序号），同时清理去抖定时器与 AbortController。 */
				/** 结算「下钻后未补空格」的残留：仅在文本未被继续编辑时补空格，避免把光标位置算错。 */
				const settleDrillPending = () => {
					const pending = drillPendingRef.current;
					if (pending === null || pending === undefined) return;
					drillPendingRef.current = null;
					const note = docRef.current.notes.find((entry) => entry.id === pending.noteId);
					if (note === undefined) return;
					// 下钻后若又键入了字符，插入位置已经不可信，此时不补，交给下一次正常插入。
					if (note.text !== pending.before) return;
					const settled = noteSpaceAfterInsert(note.text, pending.caret);
					if (settled.text !== note.text) updateNote(pending.noteId, { text: settled.text });
				};
				const closeTriggerMenu = () => {
					settleDrillPending();
					triggerSeqRef.current += 1;
					if (triggerTimerRef.current !== null) {
						globalThis.clearTimeout?.(triggerTimerRef.current);
						triggerTimerRef.current = null;
					}
					triggerAbortRef.current?.abort?.();
					triggerAbortRef.current = null;
					setTriggerMenu(null);
				};
				/** 拉取候选：`/` 取技能，`@` 取文件/文件夹 + 会话；seq 不一致说明期间有新输入，丢弃结果。 */
				const fetchTriggerItems = async (sessionId, token, seq) => {
					let items = [];
					try {
					if (token.trigger === "/") {
						const skills = await loadNoteSkills(sessionId);
						items = noteSkillItemsFrom(skills ?? [], token.query);
					} else {
						triggerAbortRef.current?.abort?.();
						const controller = typeof AbortController === "function" ? new AbortController() : null;
						triggerAbortRef.current = controller;
						items = await loadNoteReferenceItems(sessionId, token, controller?.signal);
					}
					} catch {
						items = [];
					}
					if (Array.isArray(items) === false) items = [];
					if (seq !== triggerSeqRef.current) return;
					setTriggerMenu((prev) => (prev === null ? null : { ...prev, items, loading: false, active: 0 }));
				};
				/**
				 * 根据输入框当前文本/光标决定是否打开菜单：无 token、无会话或光标不在 token 内时关闭。
				 * 打开时先显示加载态，去抖 120ms 后再请求候选，避免每个按键都打宿主。
				 */
				const syncTriggerMenu = (noteId, text, caret, textarea) => {
			if (typeof HTMLTextAreaElement !== "undefined" && textarea instanceof HTMLTextAreaElement && composingInputs.has(textarea)) return;
					// 单测的 vm 沙箱只抽取部分函数；缺依赖时静默降级（真实运行时依赖始终在作用域内）。
					if (typeof noteTriggerAt !== "function" || typeof noteCaretPoint !== "function") return;
					const token = noteTriggerAt(text, caret);
					if (token === null || targetSessionId === "") {
						if (triggerMenu !== null) closeTriggerMenu();
						return;
					}
					const point = noteCaretPoint(textarea) ?? { left: 0, top: 0, bottom: 0, height: 0 };
					const seq = ++triggerSeqRef.current;
					if (triggerTimerRef.current !== null) globalThis.clearTimeout?.(triggerTimerRef.current);
					// 技能列表已缓存在本地：直接按残缺指令即时过滤，避免宿主往返期间菜单还停在旧结果。
					const cachedSkills = token.trigger === "/" && typeof noteSkillCache === "object" && noteSkillCache !== null && noteSkillCache.sessionId === targetSessionId && Array.isArray(noteSkillCache.items) ? noteSkillCache.items : null;
					const instantItems = cachedSkills === null ? [] : noteSkillItemsFrom(cachedSkills, token.query);
					setTriggerMenu({
						noteId,
						token: { trigger: token.trigger, start: token.start, end: token.end, query: token.query, quoted: token.quoted },
						kind: token.trigger,
						items: instantItems,
						active: 0,
						loading: instantItems.length === 0,
						style: noteMenuPlacement(point),
					});
					triggerTimerRef.current = globalThis.setTimeout?.(() => {
						triggerTimerRef.current = null;
						void fetchTriggerItems(targetSessionId, token, seq);
					}, NOTE_TRIGGER_DEBOUNCE_MS) ?? null;
				};
				/** 插入候选后把光标放回插入文本末尾（受控 textarea 需等 React 提交后再设置）。 */
				const restoreNoteCaret = (caret) => {
					globalThis.setTimeout?.(() => {
						const area = areaRef.current;
						if (area === null || area === undefined) return;
						area.focus?.();
						if (typeof area.setSelectionRange === "function") area.setSelectionRange(caret, caret);
					}, 0);
				};
				/**
				 * 选中候选：`settle` 替换 token 并关闭菜单；`drill` 仅用于目录，插入 `@"dir/` 后继续查询子项。
				 */
				const pickTriggerItem = (item, action) => {
					const menu = triggerMenu;
					if (menu === null || item === null || item === undefined) return;
					const note = docRef.current.notes.find((entry) => entry.id === menu.noteId);
					if (note === undefined) return;
					const inserted = noteInsertToken(note.text, menu.token, item.mention);
					if (action === "drill" && item.fileKind === "directory") {
						updateNote(menu.noteId, { text: inserted.text });
						// 本轮：下钻时先不补空格（否则 token 会被断开、无法继续检索子项），
						// 记下插入位置与当时的全文，等菜单收起时由 settleDrillPending 统一结算。
						drillPendingRef.current = { noteId: menu.noteId, caret: inserted.caret, before: inserted.text };
						const nextToken = noteTriggerAt(inserted.text, inserted.caret);
						if (nextToken !== null) {
							const seq = ++triggerSeqRef.current;
							if (triggerTimerRef.current !== null) globalThis.clearTimeout?.(triggerTimerRef.current);
							setTriggerMenu({
								noteId: menu.noteId,
								token: { trigger: nextToken.trigger, start: nextToken.start, end: nextToken.end, query: nextToken.query, quoted: nextToken.quoted },
								kind: nextToken.trigger,
								items: [],
								active: 0,
								loading: true,
								style: menu.style,
							});
							triggerTimerRef.current = globalThis.setTimeout?.(() => {
								triggerTimerRef.current = null;
								void fetchTriggerItems(targetSessionId, nextToken, seq);
							}, NOTE_TRIGGER_DEBOUNCE_MS) ?? null;
						}
						restoreNoteCaret(inserted.caret);
						return;
					}
					// 本轮：正常插入后按「只要后面不是空格就补」的规则补空格（含换行与行尾）。
					const settled = noteSpaceAfterInsert(inserted.text, inserted.caret);
					updateNote(menu.noteId, { text: settled.text });
					closeTriggerMenu();
					restoreNoteCaret(settled.caret);
				};
				/** 菜单打开时的键盘操作：↑↓ 移动、Enter 插入、Tab 对目录下钻、Esc 关闭。 */
				const onNoteTextareaKeyDown = (event) => {
					if (isImeComposing(event)) return;
					const menu = triggerMenu;
					if (menu === null) return;
					if (event.key === "Escape") {
						event.preventDefault();
						closeTriggerMenu();
						return;
					}
					const items = menu.items;
					if (items.length === 0) return;
					if (event.key === "ArrowDown" || event.key === "ArrowUp") {
						event.preventDefault();
						const step = event.key === "ArrowDown" ? 1 : -1;
						setTriggerMenu((prev) => (prev === null ? null : { ...prev, active: (prev.active + step + items.length) % items.length }));
						return;
					}
					if (event.key === "Enter") {
						event.preventDefault();
						pickTriggerItem(items[Math.min(menu.active, items.length - 1)], "settle");
						return;
					}
					if (event.key === "Tab" && items[menu.active]?.fileKind === "directory") {
						event.preventDefault();
						pickTriggerItem(items[menu.active], "drill");
					}
				};
				/** 空标题自动补「便笺n」：nextNumber 只增不减，删除便笺后编号也不复用。 */
				const assignAutoTitle = (noteId) => {
					const current = docRef.current;
					// v0.20.1：按「当前列表中便笺n / Note n 的最大 n + 1」生成，删除最大编号后会复用该编号。
					const nextNumber = nextNoteNumber(current.notes, noteId);
					persistDoc({
						...current,
						notes: current.notes.map((note) => (
							note.id === noteId ? { ...note, title: defaultNoteTitle(nextNumber), updatedAt: Date.now() } : note
						)),
					});
				};
				// —— 图片：按便笺 id 分桶写入 IndexedDB ——
				const persistImagesFor = async (noteId, nextImages) => {
					const value = await readNoteImageValue(scope.key);
					const map = value !== null && value !== undefined && !Array.isArray(value) ? { ...value } : {};
					// 旧版数组记录归属便笺1；正常迁移后不会走到这里。
					if (Array.isArray(value)) {
						const firstNoteId = docRef.current.notes[0]?.id;
						if (firstNoteId !== undefined) map[firstNoteId] = value;
					}
					if (nextImages.length === 0) delete map[noteId];
					else map[noteId] = dehydrateNoteImages(nextImages);
					const written = await writeNoteImageMap(scope.key, map);
					if (!written) toast(t("noteImageStorageUnavailable"), "warn");
					return written;
				};
				const queueImageWrite = (noteId, nextImages) => {
					imageWriteQueueRef.current = imageWriteQueueRef.current
						.catch(() => undefined)
						.then(() => persistImagesFor(noteId, nextImages));
				};
				const removeNoteImageEntry = async (noteId) => {
					const value = await readNoteImageValue(scope.key);
					if (value === null || value === undefined || Array.isArray(value) || !(noteId in value)) return;
					const map = { ...value };
					delete map[noteId];
					await writeNoteImageMap(scope.key, map);
				};
				const makeImages = (files) => {
					const stamp = Date.now().toString(36);
					return (Array.isArray(files) ? files : []).slice(0, NOTE_MAX_IMAGES).map((file, index) => {
						let url = "";
						try { url = globalThis.URL?.createObjectURL?.(file) ?? ""; } catch { url = ""; }
						return {
							id: `note-image-${stamp}-${index}-${Math.random().toString(36).slice(2, 8)}`,
							type: file.type,
							name: typeof file.name === "string" && file.name !== "" ? file.name : "image",
							blob: file,
							url,
						};
					});
				};
				const releaseImages = (list) => { for (const image of Array.isArray(list) ? list : []) releaseNoteImage(image); };
				// —— 视图切换 ——
				/** 进入编辑：开启弹窗编辑时打开弹窗并保持列表视图，否则切到模块内的编辑视图。 */
				const openNoteEditor = (noteId) => {
					setConfirm(null);
					setDeleteConfirmId(null);
					setPreview(null);
					setClearConfirming(false);
					if (popupEdit) {
						setView(null);
						setPopupNoteId(noteId);
						return;
					}
					setPopupNoteId(null);
					setView({ noteId });
				};
				const closeEditor = () => {
					const note = openNote;
					if (note !== null && String(note.title ?? "").trim() === "") assignAutoTitle(note.id);
					setView(null);
					setPreview(null);
					setClearConfirming(false);
				};
				/**
				 * v0.22.0：编辑视图标题行右侧的「上一条 / 下一条」循环切换。
				 * 顺序就是便笺列表当前的展示顺序（doc.notes 的顺序，拖动排序后同步变化）。
				 * 离开当前便笺前先给空标题补名，避免切换后留下空标题。
				 * @param delta -1 上一条；1 下一条。
				 */
				const switchNote = (delta) => {
					const list = docRef.current.notes;
					if (list.length < 2) return;
					const currentId = editNoteIdRef.current;
					const index = list.findIndex((item) => item.id === currentId);
					if (index < 0) return;
					const leaving = list[index];
					if (leaving !== undefined && String(leaving.title ?? "").trim() === "") assignAutoTitle(leaving.id);
					const target = list[(index + delta + list.length) % list.length];
					if (target === undefined || target.id === currentId) return;
					openNoteEditor(target.id);
				};
				/** 关闭便笺编辑弹窗：空标题同样自动补名（与内联编辑关闭一致）。 */
				const closePopup = () => {
					const note = popupNoteIdRef.current === null ? null : docRef.current.notes.find((item) => item.id === popupNoteIdRef.current) ?? null;
					if (note !== null && String(note.title ?? "").trim() === "") assignAutoTitle(note.id);
					setPopupNoteId(null);
					setPreview(null);
					setClearConfirming(false);
				};
				/** 新建便笺（标题自动生成）并进入编辑；达到上限时只提示不创建。 */
				const createNote = (text, incomingImages) => {
					const current = docRef.current;
					if (current.notes.length >= maxCount) {
						toast(interpolate(t("noteLimitReached"), { count: String(maxCount) }), "warn");
						return null;
					}
					// v0.20.1：新便笺标题 = 当前列表里「便笺n / Note n」的最大 n + 1（删除最大编号后会复用）。
					const note = {
						id: newNoteId(),
						title: defaultNoteTitle(nextNoteNumber(current.notes)),
						text: typeof text === "string" ? text : "",
						updatedAt: Date.now(),
					};
					persistDoc({ ...current, notes: [...current.notes, note] });
					const fresh = Array.isArray(incomingImages) ? incomingImages : [];
					setImages(fresh);
					if (fresh.length > 0) {
						// 先登记再打开编辑视图：图片加载 effect 会直接采用这批内存图片并跳过 IndexedDB 读取，
						// 异步写入完成后再打开同一条便笺时，仍可正常从 IndexedDB 读回。
						pendingImagesRef.current = { noteId: note.id, images: fresh };
						queueImageWrite(note.id, fresh);
					}
					openNoteEditor(note.id);
					publishNoteChange(scope.key);
					return note;
				};
				/** 「从聊天创建」：只复制输入框内容，不清空输入框；成功后直接进入编辑视图。 */
				const onCreateFromChat = async () => {
					if (targetSessionId === "") { toast(t("noteSendTargetMissing")); return; }
					if (docRef.current.notes.length >= maxCount) {
						toast(interpolate(t("noteLimitReached"), { count: String(maxCount) }), "warn");
						return;
					}
					const content = await readComposerForNote(targetSessionId);
					if (content === null) { toast(t("noteSendFailed")); return; }
					const files = content.files.filter(noteImageAcceptable).slice(0, NOTE_MAX_IMAGES);
					if (content.text === "" && files.length === 0) { toast(t("noteImportEmpty")); return; }
					const incoming = makeImages(files);
					const note = createNote(content.text, incoming);
					if (note === null) { releaseImages(incoming); return; }
					if (content.skippedFiles > 0) toast(interpolate(t("noteImportSkippedFiles"), { count: content.skippedFiles }), "warn");
				};
				// —— 删除（单条 / 全部）——
				const deleteNote = (noteId) => {
					const next = { ...docRef.current, notes: docRef.current.notes.filter((note) => note.id !== noteId) };
					persistDoc(next);
					void removeNoteImageEntry(noteId);
					// v0.21.0：弹窗编辑中的便笺被删除时同样关闭弹窗并释放图片。
					const editingThisNote = (viewRef.current !== null && viewRef.current.noteId === noteId)
						|| (popupNoteIdRef.current !== null && popupNoteIdRef.current === noteId);
					if (editingThisNote) {
						setView(null);
						setPopupNoteId(null);
						setPreview(null);
						releaseImages(imagesRef.current);
						setImages([]);
					}
					publishNoteChange(scope.key);
				};
				/**
				 * v0.22.0：复制便笺——副本插在原便笺下方，标题追加本地化后缀，文字与图片一并复制；
				 * 达到条数上限时只提示不创建（与新建共用上限）。
				 */
				const duplicateNote = (noteId) => {
					const current = docRef.current;
					const source = current.notes.find((note) => note.id === noteId);
					if (source === undefined) return;
					if (current.notes.length >= maxCount) {
						toast(interpolate(t("noteCopyLimitReached"), { count: String(maxCount) }), "warn");
						return;
					}
					const copy = {
						id: newNoteId(),
						title: String(source.title ?? "") + t("noteCopySuffix"),
						text: source.text ?? "",
						updatedAt: Date.now(),
					};
					const index = current.notes.findIndex((note) => note.id === noteId);
					const notes = [...current.notes];
					notes.splice(index + 1, 0, copy);
					persistDoc({ ...current, notes });
					// 图片按 noteId 分桶：把源便笺的图片记录原样复制到新 id，读图时再统一脱水/水合。
					void (async () => {
						const value = await readNoteImageValue(scope.key);
						if (value === null || value === undefined || Array.isArray(value)) return;
						const sourceImages = Array.isArray(value[noteId]) ? value[noteId] : [];
						if (sourceImages.length === 0) return;
						const map = { ...value };
						map[copy.id] = sourceImages.map((entry) => ({ ...entry }));
						await writeNoteImageMap(scope.key, map);
					})();
					publishNoteChange(scope.key);
				};
				/**
				 * v0.22.0：便笺条「@」——把该便笺追加引用到会话输入框。
				 * 正在编辑的那条直接用内存图片（刚粘贴的可能尚未落盘），其余从图片表水合；
				 * 水合出的 objectURL 用完立即释放，避免每次点击都泄漏一份。
				 */
				const onQuoteToChat = async (note) => {
					if (targetSessionId === "") { toast(t("noteSendTargetMissing")); return; }
					const editing = editNoteId === note.id;
					let noteImages = [];
					if (editing) {
						noteImages = imagesRef.current;
					} else {
						const value = await readNoteImageValue(scope.key);
						const records = value !== null && typeof value === "object" && !Array.isArray(value) ? value[note.id] : null;
						noteImages = hydrateNoteImages(Array.isArray(records) ? records : []);
					}
					const result = await appendNoteQuoteToComposer(targetSessionId, note, noteImages, {
						chipLabel: (title) => interpolate(t("noteQuoteChipLabel"), { title: String(title ?? "").trim() !== "" ? title : t("noteUntitled") }),
						imageDetail: (count) => interpolate(t("noteQuoteImageDetail"), { count: String(count) }),
						imageLine: (index, name) => interpolate(t("noteQuoteImageLine"), { index: String(index), name }),
					});
					if (!editing) noteImages.forEach(releaseNoteImage);
					if (result.ok === true) {
						if (result.reason === "images-failed") toast(t("noteQuoteImagesFailed"), "warn");
						else if (result.reason === "images-limited" && result.limited !== undefined && result.limited !== null) {
							const { attached, total, used } = result.limited;
							toast(attached > 0
								? interpolate(t("noteQuoteImagesLimitedAttached"), { attached: String(attached), total: String(total) })
								: interpolate(t("noteQuoteImagesLimitedNone"), { used: String(used) }), "warn");
						}
						return;
					}
					if (result.reason === "no-target") toast(t("noteSendTargetMissing"));
					else if (result.reason === "busy") toast(t("noteQuoteBusy"));
					else if (result.reason === "unsupported") toast(t("noteQuoteUnsupported"));
					else if (result.reason === "empty") toast(t("noteQuoteEmpty"));
					else toast(t("noteQuoteFailed"));
				};
				const deleteAllNotes = () => {
					persistDoc({ ...docRef.current, notes: [] });
					void deleteNoteImages(scope.key);
					setView(null);
					setPopupNoteId(null);
					setPreview(null);
					setClearConfirming(false);
					releaseImages(imagesRef.current);
					setImages([]);
					publishNoteChange(scope.key);
				};
				// —— 图片：粘贴 / 移除 / 拖动排序 ——
				const addImageFiles = (files) => {
					if (activeNote === null) return;
					const accepted = Array.isArray(files) ? files.filter(noteImageAcceptable) : [];
					if (accepted.length === 0) return;
					const added = makeImages(accepted);
					// 同步算出合并结果（不能依赖 setImages 的 updater：它在下次渲染才执行，
					// 会把「超出 20 张」的提示漏掉）。
					const room = noteMergeImages(imagesRef.current.length, added.length);
					if (room.accepted === 0) {
						toast(interpolate(t("noteImageLimit"), { count: NOTE_MAX_IMAGES }), "warn");
						return;
					}
					releaseImages(added.slice(room.accepted));
					const next = [...imagesRef.current, ...added.slice(0, room.accepted)];
					setImages(next);
					queueImageWrite(activeNote.id, next);
					if (room.rejected > 0) toast(interpolate(t("noteImageLimit"), { count: NOTE_MAX_IMAGES }), "warn");
					publishNoteChange(scope.key);
				};
				const onPaste = (event) => {
					const files = notePasteImageFiles(event?.clipboardData?.items);
					if (files.length === 0) return;
					// 有图片就接管这次粘贴，避免图片被当成文件粘贴路径写进文本。
					event.preventDefault?.();
					addImageFiles(files);
				};
				const removeImage = (id) => {
					const note = activeNote;
					if (note === null) return;
					const prev = imagesRef.current;
					const target = prev.find((image) => image.id === id) ?? null;
					if (target === null) return;
					releaseNoteImage(target);
					const next = prev.filter((image) => image.id !== id);
					setImages(next);
					queueImageWrite(note.id, next);
					setPreview((value) => (value === id ? null : value));
					publishNoteChange(scope.key);
				};
				const replaceImages = (next) => {
					if (activeNote === null) return;
					setImages(next);
					queueImageWrite(activeNote.id, next);
					publishNoteChange(scope.key);
				};
				const startImageDrag = (event, imageId) => {
					if (event === null || event === undefined || event.button !== 0) return;
					// 缩略图右上角的移除按钮不参与拖动排序。
					const removeButton = event.target?.closest?.(".hud-note-thumb-remove");
					if (removeButton !== null && removeButton !== undefined) return;
					const strip = imageStripRef.current;
					if (strip === null) return;
					event.preventDefault?.();
					const startX = Number.isFinite(event.clientX) ? event.clientX : 0;
					imageDragMovedRef.current = false;
					imageDragSuppressClickRef.current = false;
					const rects = Array.from(strip.children).map((node) => node.getBoundingClientRect());
					const stripRect = strip.getBoundingClientRect();
					const order = imagesRef.current.map((image) => image.id);
					const lefts = rects.map((rect) => rect.left - stripRect.left + (strip.scrollLeft ?? 0));
					const widths = rects.map((rect) => rect.width);
					const gap = rects.length > 1 ? Math.max(0, rects[1].left - (rects[0].left + rects[0].width)) : 6;
					imageDragRef.current = { id: imageId, baseOrder: order, order, lefts, widths, gap };
					setImageDrag({ id: imageId, baseOrder: order, order, lefts, widths, gap });
					const onMove = (moveEvent) => {
						if (Number.isFinite(moveEvent.clientX) && Math.abs(moveEvent.clientX - startX) > 3) imageDragMovedRef.current = true;
						const state = imageDragRef.current;
						if (state === null || state.lefts.length === 0) return;
						const relX = moveEvent.clientX - stripRect.left + (strip.scrollLeft ?? 0);
						const overIndex = dropIndexAt(state.lefts, state.widths, relX);
						if (overIndex === -1) return;
						const next = previewModuleOrder(state.order, state.id, overIndex);
						state.order = next;
						setImageDrag((prev) => (prev === null || sameOrder(prev.order, next) ? prev : { ...prev, order: next }));
					};
					const cleanup = () => {
						globalThis.removeEventListener?.("pointermove", onMove);
						globalThis.removeEventListener?.("pointerup", onUp);
						globalThis.removeEventListener?.("pointercancel", onUp);
						imageDragCleanupRef.current = null;
					};
					const onUp = () => {
						cleanup();
						// 只要手指/鼠标移动过，就吃掉拖动后补发的 click，避免自动打开大图。
						imageDragSuppressClickRef.current = imageDragMovedRef.current;
						const state = imageDragRef.current;
						imageDragRef.current = null;
						const changed = state !== null && !sameOrder(state.baseOrder, state.order);
						// v0.21.1：落位那一帧禁用过渡（data-settling），让「清空 transform + DOM 重排」
						// 在同一批提交里完成——视觉上图片就停在拖动预览的位置，不再左右抽动；
						// 下一拍恢复过渡，之后的交互照常带滑动动画。
						if (changed) {
							setImageSettling(true);
							if (imageSettleTimerRef.current !== null) globalThis.clearTimeout?.(imageSettleTimerRef.current);
							imageSettleTimerRef.current = globalThis.setTimeout?.(() => {
								imageSettleTimerRef.current = null;
								setImageSettling(false);
							}, 0) ?? null;
						}
						setImageDrag(null);
						if (!changed) return;
						const byId = new Map(imagesRef.current.map((image) => [image.id, image]));
						const next = state.order.map((id) => byId.get(id)).filter((image) => image !== undefined);
						if (next.length !== imagesRef.current.length) return;
						replaceImages(next);
					};
					imageDragCleanupRef.current = cleanup;
					globalThis.addEventListener?.("pointermove", onMove);
					globalThis.addEventListener?.("pointerup", onUp);
					globalThis.addEventListener?.("pointercancel", onUp);
				};
				// —— 便笺条竖直拖动排序（复用待办的落点/让位引擎）——
				const startBarDrag = (event, noteId) => {
					if (event === null || event === undefined) return;
					event.stopPropagation?.();
					event.dataTransfer?.setData?.("text/plain", noteId);
					if (event.dataTransfer !== null && event.dataTransfer !== undefined) event.dataTransfer.effectAllowed = "move";
					const list = barListRef.current;
					let tops = [];
					let heights = [];
					let gap = 6;
					if (list !== null) {
						const listRect = list.getBoundingClientRect();
						const rects = Array.from(list.children).map((node) => node.getBoundingClientRect());
						tops = rects.map((rect) => rect.top - listRect.top);
						heights = rects.map((rect) => rect.height);
						if (rects.length > 1) gap = Math.max(0, rects[1].top - (rects[0].top + rects[0].height));
					}
					const order = docRef.current.notes.map((note) => note.id);
					barDragRef.current = { id: noteId, baseOrder: order, order, tops, heights, gap };
					setBarDrag({ id: noteId, baseOrder: order, order, tops, heights, gap });
					suppressNativeDragImage(event);
				};
				const dragOverBarList = (event) => {
					const state = barDragRef.current;
					if (state === null || state.tops.length === 0) return;
					event.preventDefault?.();
					if (event.dataTransfer !== null && event.dataTransfer !== undefined) event.dataTransfer.dropEffect = "move";
					const list = barListRef.current;
					if (list === null) return;
					const overIndex = dropIndexAt(state.tops, state.heights, event.clientY - list.getBoundingClientRect().top);
					if (overIndex === -1) return;
					const next = previewModuleOrder(state.order, state.id, overIndex);
					state.order = next;
					setBarDrag((prev) => (prev === null || sameOrder(prev.order, next) ? prev : { ...prev, order: next }));
				};
				const commitBarDrag = () => {
					const state = barDragRef.current;
					const order = state?.order ?? null;
					if (order !== null && state !== null && !sameOrder(state.baseOrder, order)) {
						const byId = new Map(docRef.current.notes.map((note) => [note.id, note]));
						const next = order.map((id) => byId.get(id)).filter((note) => note !== undefined);
						if (next.length === docRef.current.notes.length) {
							setBarSettling(true);
							persistDoc({ ...docRef.current, notes: next });
							if (typeof window !== "undefined") {
								window.clearTimeout(barSettleTimerRef.current);
								barSettleTimerRef.current = window.setTimeout(() => setBarSettling(false), 0);
							}
							publishNoteChange(scope.key);
						}
					}
					barDragRef.current = null;
					setBarDrag(null);
				};
				const dropBarList = (event) => {
					event.preventDefault?.();
					barDropRef.current = true;
					commitBarDrag();
				};
				const endBarDrag = (event) => {
					// v0.20.1：Esc / 系统取消时不提交；松手在列表外则兜底提交最后预览。
					if (!barDropRef.current && event?.dataTransfer?.dropEffect !== "none") commitBarDrag();
					barDropRef.current = false;
					barDragRef.current = null;
					setBarDrag(null);
				};
				// —— 从聊天导入 / 添加至聊天（沿用原有覆盖与确认语义）——
				const runAddToChat = async () => {
					const note = activeNote;
					if (note === null) return;
					if (targetSessionId === "") { toast(t("noteSendTargetMissing")); return; }
					const result = await replaceComposerWithNote(targetSessionId, note.text, images);
					if (!result.ok) {
						toast(result.reason === "busy" ? t("noteSendBusy") : t("noteSendFailed"));
						return;
					}
					if (result.reason === "images-unsupported" || result.reason === "attachments-rejected") toast(t("noteImageUnavailable"), "warn");
				};
				const onAddToChat = async () => {
					const note = activeNote;
					if (note === null) return;
					if (note.text === "" && images.length === 0) return;
					if (targetSessionId === "") { toast(t("noteSendTargetMissing")); return; }
					const target = await resolveComposerTarget(targetSessionId);
					const snapshot = target?.input?.state?.getSnapshot?.() ?? null;
					const busy = snapshot !== null && (String(snapshot.draft ?? "") !== "" || (Array.isArray(snapshot.attachmentIds) && snapshot.attachmentIds.length > 0));
					if (busy) { setConfirm({ kind: "add", noteId: note.id }); return; }
					await runAddToChat();
				};
				const runImportFromChat = async () => {
					const note = activeNote;
					if (note === null) return;
					if (targetSessionId === "") { toast(t("noteSendTargetMissing")); return; }
					const content = await readComposerForNote(targetSessionId);
					if (content === null) { toast(t("noteSendFailed")); return; }
					const files = content.files.filter(noteImageAcceptable).slice(0, NOTE_MAX_IMAGES);
					if (content.text === "" && files.length === 0) { toast(t("noteImportEmpty")); return; }
					const incoming = makeImages(files);
					// 先清空便笺（文字 + 图片），再写入输入框内容；清空失败则中止且保留旧内容。
					releaseImages(imagesRef.current);
					const emptied = persistDoc(withNotePatch(note.id, { text: "" }));
					setImages([]);
					setPreview(null);
					queueImageWrite(note.id, []);
					if (!emptied.persisted) {
						releaseImages(incoming);
						toast(t("noteClearFailed"));
						return;
					}
					const written = persistDoc(withNotePatch(note.id, { text: content.text }));
					if (!written.persisted) {
						releaseImages(incoming);
						toast(t("noteClearFailed"));
						return;
					}
					setImages(incoming);
					queueImageWrite(note.id, incoming);
					if (content.skippedFiles > 0) toast(interpolate(t("noteImportSkippedFiles"), { count: content.skippedFiles }), "warn");
					publishNoteChange(scope.key);
				};
				const onImportFromChat = async () => {
					const note = activeNote;
					if (note === null) return;
					if (targetSessionId === "") { toast(t("noteSendTargetMissing")); return; }
					if (note.text !== "" || images.length > 0) { setConfirm({ kind: "import", noteId: note.id }); return; }
					await runImportFromChat();
				};
				// —— 清空（文字 + 图片）——
				const onClear = () => {
					const note = activeNote;
					if (note === null) return;
					const action = noteClearAction(note.text, clearConfirming, images.length > 0);
					if (action === "noop") return;
					if (action === "confirm") {
						clearTimerRef.current = globalThis.setTimeout(() => {
							clearTimerRef.current = null;
							setClearConfirming(false);
						}, NOTE_CLEAR_CONFIRM_MS);
						setClearConfirming(true);
						return;
					}
					releaseImages(imagesRef.current);
					const result = persistDoc(withNotePatch(note.id, { text: "" }));
					setImages([]);
					setPreview(null);
					queueImageWrite(note.id, []);
					cancelClearConfirmation();
					areaRef.current?.focus?.();
					if (!result.persisted) toast(t("noteClearFailed"));
					publishNoteChange(scope.key);
				};
				// 默认高度 = 180px；拖动底部手柄实时写入「所有便笺共用」的高度。
				const startResize = (event) => {
					event.preventDefault();
					const el = areaRef.current;
					if (el === null) return;
					const startY = event.clientY;
					const startH = el.offsetHeight;
					const onMove = (moveEvent) => {
						const next = Math.max(56, Math.min(600, startH + (moveEvent.clientY - startY)));
						if (docRef.current.height === next) return;
						persistDoc({ ...docRef.current, height: next });
					};
					const onUp = () => {
						window.removeEventListener("mousemove", onMove);
						window.removeEventListener("mouseup", onUp);
					};
					window.addEventListener("mousemove", onMove);
					window.addEventListener("mouseup", onUp);
				};
				// —— 挂载：v3 → v4 文档迁移 + 旧图片数组迁移到便笺1 ——
				react.useEffect(() => {
					let alive = true;
					const current = readNoteDocument(scope.key);
					const migrate = async () => {
						if (current !== null && current.legacy === true) {
							persistNoteDocument(scope, current);
							if (alive) setDoc(current);
						}
						const value = await readNoteImageValue(scope.key);
						if (!alive || !Array.isArray(value)) return;
						const noteId = (current ?? docRef.current).notes[0]?.id ?? "";
						if (noteId === "") return;
						await writeNoteImageMap(scope.key, { [noteId]: value });
					};
					void migrate();
					return () => { alive = false; };
				}, [scope.key]);
				// —— 编辑视图 / 编辑弹窗：加载当前便笺的图片（v0.21.0：两者共用同一目标） ——
				react.useEffect(() => {
					const noteId = editNoteId;
					if (noteId === "") {
						// 关闭编辑视图时清掉尚未消费的交接图片，避免 objectURL 悬挂。
						const stale = pendingImagesRef.current;
						if (stale !== null) {
							if (stale.images !== imagesRef.current) releaseImages(stale.images);
							pendingImagesRef.current = null;
						}
						setImages((prev) => { releaseImages(prev); return []; });
						return undefined;
					}
					// 新建便笺的第一帧：直接使用内存图片（与 setImages(fresh) 是同一数组时不重复释放）。
					const pending = pendingImagesRef.current;
					if (pending !== null && pending.noteId === noteId) {
						pendingImagesRef.current = null;
						setImages((prev) => {
							if (prev !== pending.images) releaseImages(prev);
							return pending.images;
						});
						return undefined;
					}
					let alive = true;
					void readNoteImageValue(scope.key).then((value) => {
						if (!alive) return;
						const map = Array.isArray(value) ? { [noteId]: value } : (value ?? {});
						const records = Array.isArray(map[noteId]) ? map[noteId] : [];
						setImages((prev) => { releaseImages(prev); return hydrateNoteImages(records); });
					});
					return () => { alive = false; };
				}, [scope.key, editNoteId]);
				// 卸载时释放 objectURL 与拖动监听。
				react.useEffect(() => () => {
					const pending = pendingImagesRef.current;
					if (pending !== null && pending.images !== imagesRef.current) releaseImages(pending.images);
					pendingImagesRef.current = null;
					releaseImages(imagesRef.current);
					if (imageDragCleanupRef.current !== null) {
						imageDragCleanupRef.current();
						imageDragCleanupRef.current = null;
					}
					if (typeof window !== "undefined") window.clearTimeout(barSettleTimerRef.current);
					if (imageSettleTimerRef.current !== null) globalThis.clearTimeout?.(imageSettleTimerRef.current);
					if (clearTimerRef.current !== null) globalThis.clearTimeout?.(clearTimerRef.current);
				}, []);
				// 其它标签页/窗口写入时同步文档；storage 事件同时刷新当前便笺的图片。
				react.useEffect(() => {
					const syncDoc = () => {
						const next = readNoteDocument(scope.key);
						if (next === null) return;
						setDoc(next);
						const currentView = viewRef.current;
						if (currentView !== null && !next.notes.some((note) => note.id === currentView.noteId)) setView(null);
						// v0.21.0：弹窗中的便笺被其它窗口删除时同样关闭弹窗。
						if (popupNoteIdRef.current !== null && !next.notes.some((note) => note.id === popupNoteIdRef.current)) setPopupNoteId(null);
					};
					const syncImages = () => {
						const noteId = editNoteIdRef.current;
						if (noteId === "") return;
						void readNoteImageValue(scope.key).then((value) => {
							const map = Array.isArray(value) ? {} : (value ?? {});
							const records = Array.isArray(map[noteId]) ? map[noteId] : [];
							setImages((prev) => { releaseImages(prev); return hydrateNoteImages(records); });
						});
					};
					const onNoteChange = (event) => { if (event?.detail?.key === scope.key) syncDoc(); };
					const onStorage = (event) => {
						if (event?.key !== NOTES_STORAGE_KEY && event?.key !== null) return;
						syncDoc();
						syncImages();
					};
					globalThis.addEventListener?.(NOTE_CHANGE_EVENT, onNoteChange);
					globalThis.addEventListener?.("storage", onStorage);
					return () => {
						globalThis.removeEventListener?.(NOTE_CHANGE_EVENT, onNoteChange);
						globalThis.removeEventListener?.("storage", onStorage);
					};
				}, [scope.key]);
				// 编辑中的便笺被别处删掉时回到列表；弹窗中的便笺消失时关闭弹窗。
				react.useEffect(() => {
					if (view !== null && !doc.notes.some((note) => note.id === view.noteId)) setView(null);
					if (popupNoteId !== null && !doc.notes.some((note) => note.id === popupNoteId)) setPopupNoteId(null);
				}, [doc, view, popupNoteId]);
				// v0.21.0：弹窗开关被关掉时收起已打开的弹窗，回到列表视图。
				react.useEffect(() => {
					if (popupEdit || popupNoteId === null) return;
					const note = doc.notes.find((item) => item.id === popupNoteId) ?? null;
					if (note !== null && String(note.title ?? "").trim() === "") assignAutoTitle(note.id);
					setPopupNoteId(null);
					setPreview(null);
					setClearConfirming(false);
				}, [popupEdit, popupNoteId, doc]);
				// v0.20.1：便笺条删除二次确认——点击行外或按 Esc 取消。
				react.useEffect(() => {
					if (deleteConfirmId === null) return undefined;
					if (typeof document === "undefined" || typeof document.addEventListener !== "function") return undefined;
					const onPointerDown = (event) => {
						const actions = event?.target?.closest?.(".hud-note-bar-actions");
						if (actions !== null && actions !== undefined) return;
						setDeleteConfirmId(null);
					};
					const onKeyDown = (event) => {
						if (isImeComposing(event)) return;
						if (event.key !== "Escape") return;
						event.preventDefault();
						setDeleteConfirmId(null);
					};
					document.addEventListener("pointerdown", onPointerDown, true);
					document.addEventListener("keydown", onKeyDown, true);
					return () => {
						document.removeEventListener("pointerdown", onPointerDown, true);
						document.removeEventListener("keydown", onKeyDown, true);
					};
				}, [deleteConfirmId]);
				// 清空确认：点击外部或 Escape 取消。
				react.useEffect(() => {
					if (!clearConfirming) return undefined;
					const onPointerDown = (event) => {
						if (!clearButtonRef.current?.contains?.(event.target)) cancelClearConfirmation();
					};
					const onKeyDown = (event) => {
						if (isImeComposing(event)) return;
						if (event.key !== "Escape") return;
						event.preventDefault();
						cancelClearConfirmation();
					};
					globalThis.addEventListener?.("pointerdown", onPointerDown, true);
					globalThis.addEventListener?.("keydown", onKeyDown, true);
					return () => {
						globalThis.removeEventListener?.("pointerdown", onPointerDown, true);
						globalThis.removeEventListener?.("keydown", onKeyDown, true);
					};
				}, [clearConfirming, cancelClearConfirmation]);
				// 便笺为空（无文字无图片）时取消「清空」确认态。
				react.useEffect(() => {
					if ((activeNote === null || activeNote.text === "") && images.length === 0) cancelClearConfirmation();
				}, [activeNote, images.length, cancelClearConfirmation]);
				// 便笺条拖动期间在 document 捕获阶段接管落点（指针移出列表也能提交）。
				react.useEffect(() => {
					if (barDrag === null) return undefined;
					if (typeof document === "undefined" || typeof document.addEventListener !== "function") return undefined;
					const onOver = (event) => { dragOverBarList(event); };
					const onDrop = (event) => { event.preventDefault(); barDropRef.current = true; commitBarDrag(); };
					document.addEventListener("dragover", onOver, true);
					document.addEventListener("drop", onDrop, true);
					return () => {
						document.removeEventListener("dragover", onOver, true);
						document.removeEventListener("drop", onDrop, true);
					};
				}, [barDrag !== null]);
				// —— 渲染 ——
				const barOffsets = barDrag === null ? null : previewOffsets(barDrag.baseOrder, barDrag.order, barDrag.tops, barDrag.heights, barDrag.gap);
				const imageOffsets = imageDrag === null ? null : previewOffsets(imageDrag.baseOrder, imageDrag.order, imageDrag.lefts, imageDrag.widths, imageDrag.gap);
				const renderBar = (note) => {
					const dragging = barDrag !== null && barDrag.id === note.id;
					// 被拖动项也按预览顺序位移到落点：列表里展示「站位」的便笺条，而不是留出空档。
					const offset = barOffsets === null ? 0 : (barOffsets[note.id] ?? 0);
					const title = String(note.title ?? "").trim() === "" ? t("noteUntitled") : note.title;
					return react.createElement("div", {
						key: note.id,
						className: "hud-note-bar",
						"data-dragging": dragging,
						// 确认态下让操作区保持可见，不因移开鼠标而藏起取消/确认按钮。
						"data-confirming": note.id === deleteConfirmId || undefined,
						style: offset === 0 ? undefined : { transform: `translateY(${offset}px)` },
						// v0.21.0：整条便笺可点。拖动条、操作按钮与拖动过程中不触发。
						onClick: (event) => {
							if (barDrag !== null || barSettling) return;
							const target = event?.target;
							const grip = target?.closest?.(".hud-note-grip") ?? null;
							const actions = target?.closest?.(".hud-note-bar-actions") ?? null;
							if (grip !== null || actions !== null) return;
							openNoteEditor(note.id);
						},
					},
						react.createElement("span", {
							className: "hud-note-grip",
							draggable: true,
							role: "button",
							tabIndex: 0,
							"aria-label": t("noteDrag"),
							title: t("noteDrag"),
							onDragStart: (event) => startBarDrag(event, note.id),
							onDragEnd: endBarDrag,
						}, react.createElement(Icon, { name: "drag", size: 13 })),
						// v0.20.1：移除编辑按钮，点击标题即可进入编辑视图。
						// v0.21.0：整条便笺可点（拖动条、删除/确认按钮与拖动过程中除外）。
						react.createElement("span", {
							className: "hud-note-bar-title",
							role: "button",
							tabIndex: 0,
							title,
							// 点击由便笺条容器统一处理，这里只阻止冒泡避免重复打开。
							onClick: (event) => { event?.stopPropagation?.(); openNoteEditor(note.id); },
							onKeyDown: (event) => {
								if (isImeComposing(event)) return;
								if (event.key !== "Enter" && event.key !== " ") return;
								event.preventDefault();
								openNoteEditor(note.id);
							},
						}, title),
						react.createElement("span", { className: "hud-note-bar-actions" },
							note.id === deleteConfirmId
								? react.createElement(react.Fragment, null,
									react.createElement("button", {
										type: "button",
										className: "hud-ic-btn",
										"aria-label": t("settingsCancel"),
										title: t("settingsCancel"),
										onClick: () => setDeleteConfirmId(null),
									}, react.createElement(Icon, { name: "close", size: 13 })),
									react.createElement("button", {
										type: "button",
										className: "hud-ic-btn",
										"data-tone": "danger",
										"aria-label": t("noteDelete"),
										title: t("noteDelete"),
										onClick: () => { setDeleteConfirmId(null); deleteNote(note.id); },
									}, react.createElement(Icon, { name: "check", size: 13, color: "var(--dsw-alias-state-error-primary)" })))
								: react.createElement(react.Fragment, null,
									// v0.22.0：@ 按钮把便笺引用到输入框，固定在复制按钮左侧。
									react.createElement("button", {
										type: "button",
										className: "hud-ic-btn",
										"data-tone": "info",
										"aria-label": t("noteAddToInput"),
										title: t("noteAddToInput"),
										onClick: (event) => { event?.stopPropagation?.(); void onQuoteToChat(note); },
									}, react.createElement(Icon, { name: "at", size: 13 })),
									// v0.22.0：复制按钮固定在删除按钮左侧。
									react.createElement("button", {
										type: "button",
										className: "hud-ic-btn",
										"data-tone": "info",
										"aria-label": t("noteCopy"),
										title: t("noteCopy"),
										onClick: () => duplicateNote(note.id),
									}, react.createElement(Icon, { name: "copy", size: 13 })),
									react.createElement("button", {
										type: "button",
										className: "hud-ic-btn",
										"data-tone": "danger",
										"aria-label": t("noteDelete"),
										title: t("noteDelete"),
										onClick: () => setDeleteConfirmId(note.id),
									}, react.createElement(Icon, { name: "trash-outline", size: 13 })))));
				};
				const renderList = () => react.createElement("div", { className: "hud-note-list-view" },
					doc.notes.length === 0
						? react.createElement("div", { className: "hud-note-empty" }, t("noteEmpty"))
						: react.createElement("div", {
							className: "hud-note-list",
							ref: barListRef,
							"data-settling": barSettling,
							onDragOver: dragOverBarList,
							onDrop: dropBarList,
						}, doc.notes.map(renderBar)),
					react.createElement("div", { className: "hud-note-list-actions" },
						react.createElement("button", {
							type: "button",
							className: "hud-btn-small",
							disabled: targetSessionId === "" || composerHasContent !== true,
							onClick: () => { void onCreateFromChat(); },
						}, t("noteCreateFromChat")),
						react.createElement("button", {
							type: "button",
							className: "hud-btn-small",
							onClick: () => { createNote("", []); },
						}, t("noteAdd"))),
					react.createElement("button", {
						type: "button",
						className: "hud-btn-small hud-note-delete-all",
						disabled: doc.notes.length === 0,
						onClick: () => setConfirm({ kind: "deleteAll" }),
					}, t("noteDeleteAll")));
				/** 便笺标题输入框（内联编辑视图与弹窗共用，含空标题自动补名）。 */
				const renderNoteTitleInput = (note) => react.createElement("input", {
					...IME_INPUT_PROPS,
					className: "hud-note-title-input",
					value: note.title,
					placeholder: t("noteTitlePlaceholder"),
					"aria-label": t("noteTitlePlaceholder"),
					onChange: (event) => updateNote(note.id, { title: event.target.value }),
					// 标题留空时（失焦/回车）自动补一个「便笺n」，编号取现有最大编号 + 1。
					onBlur: () => {
						const title = String(docRef.current.notes.find((item) => item.id === note.id)?.title ?? "").trim();
						if (title !== "") return;
						assignAutoTitle(note.id);
					},
					onKeyDown: (event) => {
						if (isImeComposing(event)) return;
						if (event.key !== "Enter") return;
						event.preventDefault();
						event.currentTarget.blur();
					},
				});
				/**
				 * v0.22.0：上一条 / 下一条按钮（按便笺列表当前展示顺序循环）。
				 * 内联编辑视图与编辑弹窗共用，少于两条时禁用。
				 */
				const renderNoteSwitch = () => react.createElement("div", { className: "hud-note-switch" },
					react.createElement("button", {
						type: "button",
						className: "hud-note-switch-btn",
						disabled: doc.notes.length < 2,
						"aria-label": t("noteSwitchPrev"),
						title: t("noteSwitchPrev"),
						onClick: () => switchNote(-1),
					}, "‹"),
					react.createElement("button", {
						type: "button",
						className: "hud-note-switch-btn",
						disabled: doc.notes.length < 2,
						"aria-label": t("noteSwitchNext"),
						title: t("noteSwitchNext"),
						onClick: () => switchNote(1),
					}, "›"));
				/** 图片缩略图区（无图片时不渲染；拖动排序与大图预览沿用同一套状态）。 */
				const renderNoteImageStrip = () => images.length === 0 ? null : react.createElement("div", { className: "hud-note-images", role: "list", ref: imageStripRef, "data-settling": imageSettling },
					images.map((image) => {
						const dragging = imageDrag !== null && imageDrag.id === image.id;
						const offset = imageOffsets === null ? 0 : (imageOffsets[image.id] ?? 0);
						return react.createElement("div", {
							key: image.id,
							role: "listitem",
							className: "hud-note-thumb",
							"data-dragging": dragging,
							// 被拖动的缩略图同样移动到落点，展示「站位」的图片。
							style: offset === 0 ? undefined : { transform: `translateX(${offset}px)` },
							onPointerDown: (event) => startImageDrag(event, image.id),
							// 拖动排序刚结束时浏览器会补发 click；仅真正的点击才打开大图。
							onClick: () => {
								if (imageDragSuppressClickRef.current) { imageDragSuppressClickRef.current = false; return; }
								setPreview(image.id);
							},
						},
							react.createElement("img", {
								src: image.url,
								alt: image.name,
								draggable: false,
							}),
							react.createElement("button", {
								type: "button",
								className: "hud-note-thumb-remove",
								"aria-label": t("noteImageRemove"),
								title: t("noteImageRemove"),
								onPointerDown: (event) => event.stopPropagation(),
								onClick: (event) => { event.stopPropagation(); removeImage(image.id); },
							}, react.createElement(Icon, { name: "close", size: 12 })));
					}));
				/** 便笺正文输入框：内联视图按共用高度并带拖动手柄，弹窗固定高度且不可拖动。 */
				const renderNoteTextarea = (note, inDialog) => react.createElement("div", { className: "hud-note-wrap" },
					react.createElement("div", { className: "hud-note-editorbox" },
						react.createElement("div", { className: "hud-note-mirror", "aria-hidden": "true" },
							noteTokenSegments(note.text).map((segment, index) => segment.token
								? react.createElement("span", { key: index, className: "hud-note-token" }, segment.text)
								: segment.text),
							note.text.endsWith("\n") ? "\n" : null),
						react.createElement("textarea", {
							...IME_INPUT_PROPS,
							// 组合输入期间改由输入框显示文字，输入法的下划线与光标才和可见文字同框。
							onCompositionStart: (event) => {
								composingInputs.add(event.currentTarget);
								setComposingMark(event.currentTarget, true);
							},
							// 中文输入法组合期间不刷新菜单（避免拼音候选与补全互相打断）；组合结束后立即按已提交文本重算。
							onCompositionEnd: (event) => {
								composingInputs.delete(event.currentTarget);
								const area = event.currentTarget;
								// compositionend 早于随后那次 input 触发的提交渲染：延后一帧交还镜像层，避免末字闪一下。
								globalThis.setTimeout?.(() => setComposingMark(area, false), 0);
								syncTriggerMenu(note.id, area.value, area.selectionStart, area);
							},
							// 每次提交后重新对齐镜像层的字体/内边距/滚动条槽宽，避免换行差异导致光标错位。
							ref: (area) => { areaRef.current = area; if (area !== null && area !== undefined) syncNoteMirror(area); },
							className: inDialog ? "hud-note-area hud-note-area-fixed" : "hud-note-area",
							style: inDialog ? { height: `${NOTE_DIALOG_AREA_HEIGHT}px` } : (doc.height === null ? undefined : { height: `${doc.height}px` }),
							placeholder: t("notePlaceholder"),
							value: note.text,
							onChange: (event) => updateNote(note.id, { text: event.target.value }),
							onInput: (event) => {
								syncNoteMirror(event.target);
								syncTriggerMenu(note.id, event.target.value, event.target.selectionStart, event.target);
							},
							onClick: (event) => syncTriggerMenu(note.id, event.target.value, event.target.selectionStart, event.target),
							onKeyDown: onNoteTextareaKeyDown,
							// 点击面板其它位置（含其它便笺按钮）时收起；菜单自身用 mousedown preventDefault 保住焦点。
							// 保留 IME_INPUT_PROPS 的 blur 清理，避免失焦后 composingInputs 残留。
							onBlur: (event) => {
								composingInputs.delete(event.currentTarget);
								setComposingMark(event.currentTarget, false);
								globalThis.setTimeout?.(() => closeTriggerMenu(), 0);
							},
							onScroll: (event) => {
								const area = event.currentTarget;
								syncNoteMirror(area);
							},
							onPaste,
						})),
				triggerMenu !== null && triggerMenu.noteId === note.id ? react.createElement(NoteTriggerMenu, {
						kind: triggerMenu.kind,
						items: triggerMenu.items,
						active: triggerMenu.active,
						loading: triggerMenu.loading,
						style: triggerMenu.style,
						onHover: (index) => setTriggerMenu((prev) => (prev === null ? null : { ...prev, active: index })),
						onPick: pickTriggerItem,
						onClose: closeTriggerMenu,
					}) : null,
					inDialog ? null : react.createElement("div", { className: "hud-note-resize", "aria-hidden": "true", onMouseDown: startResize }));
				/** 便笺动作按钮：清空（二次确认时分裂为取消 / 确认删除）/ 从聊天导入 / 添加至聊天（两行布局）。 */
				const renderNoteButtons = (note) => react.createElement("div", { className: "hud-note-actions" },
					react.createElement("div", { className: "hud-note-buttons", "data-stacked": "" },
						// v0.22.0：清空改为「点一次分裂成取消 + 确认删除」，不再让同一个按钮反复变文案。
						clearConfirming
							? react.createElement("span", { ref: clearButtonRef, className: "hud-note-clear-group" },
								react.createElement("button", {
									type: "button",
									className: "hud-btn-small hud-note-clear-cancel",
									"aria-label": t("noteClearCancel"),
									onClick: cancelClearConfirmation,
								}, t("noteClearCancel")),
								react.createElement("button", {
									type: "button",
									className: "hud-btn-small hud-note-clear-confirm",
									"aria-label": t("noteClearConfirm"),
									onClick: onClear,
								}, t("noteClearConfirm")))
							: react.createElement("button", {
								ref: clearButtonRef,
								type: "button",
								className: "hud-btn-small hud-note-clear",
								disabled: note.text === "" && images.length === 0,
								"aria-label": t("noteClear"),
								onClick: onClear,
							}, t("noteClear")),
						react.createElement("button", {
							type: "button",
							className: "hud-btn-small hud-note-import",
							disabled: targetSessionId === "" || composerHasContent !== true,
							onClick: () => { void onImportFromChat(); },
						}, t("noteImportFromChat")),
						react.createElement("button", {
							type: "button",
							className: "hud-btn-small hud-note-send",
							disabled: note.text === "" && images.length === 0,
							onClick: () => { void onAddToChat(); },
						}, t("noteSendToChat"))));
				/** 面板内联编辑视图：返回按钮 + 标题 + 图片 + 正文（共用高度）+ 动作按钮。 */
				const renderEditor = (note) => react.createElement("div", { className: "hud-note-editor" },
					react.createElement("div", { className: "hud-note-editor-head" },
						react.createElement("button", {
							type: "button",
							className: "hud-note-back",
							"aria-label": t("noteBack"),
							title: t("noteBack"),
							onClick: closeEditor,
						}, "◀"),
						renderNoteTitleInput(note),
						renderNoteSwitch()),
					renderNoteImageStrip(),
					renderNoteTextarea(note, false),
					renderNoteButtons(note));
				/** v0.21.0：便笺编辑弹窗正文（与内联编辑视图同一套字段，去掉返回按钮与拖动柄）。 */
				const renderPopupEditor = (note) => react.createElement(NoteEditorDialog, {
					title: t("noteEditDialogTitle"),
					onClose: closePopup,
				},
					// v0.22.0：弹窗标题行同样提供上一条 / 下一条（与内联编辑视图一致）。
					react.createElement("div", { className: "hud-note-editor-head" },
						renderNoteTitleInput(note),
						renderNoteSwitch()),
					renderNoteImageStrip(),
					renderNoteTextarea(note, true),
					renderNoteButtons(note));
				const previewIndex = preview === null ? -1 : images.findIndex((image) => image.id === preview);
				const previewImage = previewIndex < 0 ? null : images[previewIndex] ?? null;
				const confirmTitle = confirm === null ? ""
					: confirm.kind === "deleteAll" ? t("noteDeleteAllTitle")
						: confirm.kind === "add" ? t("noteSendToChat") : t("noteImportFromChat");
				const confirmNote = confirm === null ? ""
					: confirm.kind === "deleteAll" ? interpolate(t("noteDeleteAllNote"), { count: String(doc.notes.length) })
						: confirm.kind === "add" ? t("noteAddOverwriteConfirm") : t("noteImportConfirm");
				const confirmNode = confirm === null ? null : react.createElement(NoteConfirmDialog, {
					title: confirmTitle,
					note: confirmNote,
					confirmLabel: confirm.kind === "deleteAll" ? t("noteDeleteAllConfirm") : t("noteConfirmOverwrite"),
					// 「添加至聊天 / 从聊天导入」会清空对侧内容，确认按钮同样用红色危险样式。
					danger: true,
					onConfirm: () => {
						const current = confirm;
						setConfirm(null);
						if (current.kind === "deleteAll") deleteAllNotes();
						else if (current.kind === "add") void runAddToChat();
						else void runImportFromChat();
					},
					onClose: () => setConfirm(null),
				});
				return react.createElement("div", { className: "hud-section" },
					react.createElement(ModuleHead, {
						icon: "note",
						title: t("noteModule"),
						// v0.20.1：标题右侧展示「当前条数/上限」（如 3/5）；空列表不显示计数。
						countText: doc.notes.length === 0 ? undefined : `${doc.notes.length}/${maxCount}`,
						fold: props.fold,
						onToggle: () => props.onFoldChange(!props.fold),
					}),
					props.fold ? null : react.createElement("div", { className: "hud-module-body" },
						// v0.21.0：弹窗编辑时模块始终停在列表视图（内联编辑视图只在弹窗关闭时使用）。
						openNote === null ? renderList() : renderEditor(openNote),
						// 弹窗先渲染、确认弹窗后渲染：两者同为 modal 层时确认弹窗盖在编辑弹窗之上。
						popupNote === null ? null : renderPopupEditor(popupNote),
						confirmNode,
						previewImage === null ? null : react.createElement(NoteImageLightbox, {
							images,
							index: previewIndex,
							onIndexChange: (next) => {
								const target = images[next];
								if (target !== undefined) setPreview(target.id);
							},
							onClose: () => setPreview(null),
						})));
			}

			// —— 「待办」模块：按工作区共享（无 cwd 时降级会话级）+ localStorage 持久化；
			//     添加（按钮/Enter）/ 勾选完成移底+删除线 / 取消勾选移顶 /
			//     行内编辑（Enter 保存）/ 删除直接生效（无二次确认）/ 整列表拖拽排序 ——
			function newTodoId() {
				return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
			}

			/** 待办持久化作用域：工作区路径可用 → 工作区键；否则降级会话级。 */
			function todoScope(props) {
				return props.workspaceKey === null || props.workspaceKey === undefined || props.workspaceKey === ""
					? { key: props.sessionId, workspace: false }
					: { key: props.workspaceKey, workspace: true };
			}
			/**
			 * 待办初始化：工作区作用域首次访问时先按候选会话做一次性归并迁移
			 * （旧会话级待办按条目 id 去重合并），再读取结果。
			 */
			function initialTodoList(props) {
				const scope = todoScope(props);
				if (!scope.workspace) {
					const list = loadJsonStorage(TODOS_STORAGE_KEY)?.[scope.key];
					return normalizeTodoList(list);
				}
				const storage = loadJsonStorage(TODOS_STORAGE_KEY) ?? {};
				migrateWorkspaceScope(storage, scope.key, props.workspaceCandidates);
				return normalizeTodoList(storage[scope.key]);
			}

			function TodoModule(props) {
				const sessionId = props.sessionId;
				const scope = react.useMemo(() => todoScope(props), [props.workspaceKey, props.sessionId]);
				const [draft, setDraft] = react.useState("");
				const [todos, setTodos] = react.useState(() => initialTodoList(props));
				const [editingId, setEditingId] = react.useState(null);
				const [editingText, setEditingText] = react.useState("");
				// v0.20.1：删除二次确认——行内把删除按钮换成「取消 + 确认」，不再直接删除。
				const [deleteConfirmId, setDeleteConfirmId] = react.useState(null);
				// 拖动排序实时预览：待办行高随文本换行变化，按每行真实高度重排让位。
				const [dragPreview, setDragPreview] = react.useState(null);
				const [dragSettling, setDragSettling] = react.useState(false);
				const settleTimerRef = react.useRef(null);
				const dragRef = react.useRef(null);
				const listRef = react.useRef(null);
				// v0.20.1：是否已由 drop 提交过（dragend 兜底提交时避免重复落盘）。
				const droppedRef = react.useRef(false);
				const [clearOpen, setClearOpen] = react.useState(false);
				// v0.19.2：已完成的待办整组移到最下方并默认折叠。
				const [doneExpanded, setDoneExpanded] = react.useState(false);
				/**
				 * @param next 本次操作后的列表
				 * @param removedIds 本次显式删除的条目 id（差量语义，见 persistWorkspaceTodos）
				 * @param cleared 本次是否为「清空已完成」操作
				 */
				const persist = (next, removedIds, cleared) => {
					if (!scope.workspace) {
						setTodos(next);
						persistSessionField(TODOS_STORAGE_KEY, scope.key, next);
						return;
					}
					// 工作区作用域：写入前重读最新存储做差量归并 —— 其它会话/标签页新增的
					// 条目不会丢，本会话删除/清空的条目也不会被存储里的旧内容复活
					setTodos(persistWorkspaceTodos(TODOS_STORAGE_KEY, scope.key, next, removedIds, { cleared: cleared === true }));
				};
				const addTodo = () => {
					const text = draft.trim();
					if (text === "") return;
					// 新添加的待办置顶
					persist([{ id: newTodoId(), text, done: false }, ...todos]);
					setDraft("");
				};
				// v0.24.1：复制待办——内容复制到列表最上方，复制的未完成/已完成项都视为新的未完成待办。
				const duplicateTodo = (id) => {
					const item = todos.find((value) => value.id === id);
					if (item === undefined) return;
					persist([{ id: newTodoId(), text: item.text, done: false }, ...todos]);
				};
				const toggleTodo = (id) => {
					const item = todos.find((value) => value.id === id);
					if (item === undefined) return;
					const rest = todos.filter((value) => value.id !== id);
					// 完成 → 移至列表最下方；取消完成 → 移至列表最上方
					persist(item.done ? [{ ...item, done: false }, ...rest] : [...rest, { ...item, done: true }]);
				};
				// 删除直接生效（无二次确认弹窗）
				const removeTodo = (id) => persist(todos.filter((value) => value.id !== id), new Set([id]));
				// 清空所有已完成待办（弹窗内点击确认后执行）
				const clearDone = () => {
					persist(todos.filter((value) => !value.done), new Set(todos.filter((value) => value.done).map((value) => value.id)), true);
					setClearOpen(false);
				};
				const startEdit = (item) => { setDeleteConfirmId(null); setEditingId(item.id); setEditingText(item.text); };
				const commitEdit = () => {
					const text = editingText.trim();
					if (editingId !== null && text !== "") persist(todos.map((value) => (value.id === editingId ? { ...value, text } : value)));
					setEditingId(null);
				};
				/**
				 * 提交预览：把最后预览顺序写回未完成区段（已完成组固定在末尾）。
				 * 幂等：列表 drop 与 dragend 兜底都会调用，dragRef 清空后不会重复落盘。
				 */
				const commitDrag = () => {
					const state = dragRef.current;
					const order = state?.order ?? dragPreview?.order ?? null;
					if (order !== null) {
						const byId = new Map(todos.map((item) => [item.id, item]));
						const next = order.map((id) => byId.get(id)).filter((item) => item !== undefined);
						const merged = next.length === activeTodos.length ? next.concat(doneTodos) : [];
						const changed = state !== null && order.some((id, index) => id !== state.baseOrder[index]);
						if (changed && merged.length === todos.length) {
							setDragSettling(true);
							persist(merged);
							if (typeof window !== "undefined") {
								window.clearTimeout(settleTimerRef.current);
								settleTimerRef.current = window.setTimeout(() => setDragSettling(false), 0);
							}
						}
					}
					dragRef.current = null;
					setDragPreview(null);
				};
				/** 取消拖动：丢弃预览，顺序不变（Esc / 系统取消拖拽）。 */
				const cancelDrag = () => { dragRef.current = null; setDragPreview(null); };
				/**
				 * 结束拖动：正常 drop 已在 dropTodo 里提交；若松手点落在列表外（drop 未触发），
				 * 用最后一次预览兜底提交；Esc / 系统取消（dropEffect === "none"）则恢复原位。
				 */
				const endDrag = (event) => {
					if (!droppedRef.current) {
						if (event?.dataTransfer?.dropEffect === "none") cancelDrag();
						else commitDrag();
					}
					droppedRef.current = false;
					dragRef.current = null;
					setDragPreview(null);
				};
				/** 拖动开始：记录每行的原始 top/高度与行距（待办行可能因换行而高度不同）。 */
				const startDrag = (event, item) => {
					droppedRef.current = false;
					event.dataTransfer?.setData?.("text/plain", item.id);
					if (event.dataTransfer !== null && event.dataTransfer !== undefined) event.dataTransfer.effectAllowed = "move";
					const list = listRef.current;
					let tops = [];
					let heights = [];
					let gap = 6;
					if (list !== null) {
						const listRect = list.getBoundingClientRect();
						// 只统计未完成行：已完成行固定在末尾，不参与拖动落点计算。
						const rects = Array.from(list.children)
							.filter((node) => node.getAttribute?.("data-done") === "false")
							.map((node) => node.getBoundingClientRect());
						tops = rects.map((rect) => rect.top - listRect.top);
						heights = rects.map((rect) => rect.height);
						if (rects.length > 1) gap = Math.max(0, rects[1].top - (rects[0].top + rects[0].height));
					}
					const order = activeTodos.map((value) => value.id);
					dragRef.current = { id: item.id, baseOrder: order, order, tops, heights, gap };
					setDragPreview({ id: item.id, baseOrder: order, order, tops, heights, gap });
					// 原生拖拽幽灵会跟随鼠标，与列表内的虚线占位重复；隐藏它，只保留占位预览。
					suppressNativeDragImage(event);
				};
				/**
				 * v0.20.1：按指针纵坐标更新落点，指针在列表外时夹到首/末位。
				 * 列表自身的 dragover 与 document 捕获监听共用这一入口。
				 */
				const dragOverAt = (clientY) => {
					const state = dragRef.current;
					if (state === null || state.tops.length === 0) return;
					const list = listRef.current;
					if (list === null) return;
					const relY = clientY - list.getBoundingClientRect().top;
					const overIndex = dragIndexForPointer(state.tops, state.heights, relY, state.order.length);
					if (overIndex === -1) return;
					const next = previewModuleOrder(state.order, state.id, overIndex);
					state.order = next;
					setDragPreview((prev) => {
						if (prev !== null && prev.order.length === next.length && prev.order.every((value, index) => value === next[index])) return prev;
						return { id: state.id, baseOrder: state.baseOrder, order: next, tops: state.tops, heights: state.heights, gap: state.gap };
					});
				};
				/** 拖动经过列表：按指针在原始条目中的位置算落点，其他条目实时让位。 */
				const dragOverList = (event) => {
					const state = dragRef.current;
					if (state === null || state.tops.length === 0) return;
					event.preventDefault();
					if (event.dataTransfer !== null && event.dataTransfer !== undefined) event.dataTransfer.dropEffect = "move";
					dragOverAt(event.clientY);
				};
				/** 列表自身的 drop：标记已提交，再写回预览顺序。 */
				const dropTodo = (event) => {
					event.preventDefault();
					droppedRef.current = true;
					commitDrag();
				};
				// 卸载时清掉落盘后的过渡恢复计时器。
				react.useEffect(() => () => {
					if (typeof window !== "undefined") window.clearTimeout(settleTimerRef.current);
				}, []);
				// v0.20.1：删除二次确认——点击行外或按 Esc 取消，避免长期停留在确认态。
				react.useEffect(() => {
					if (deleteConfirmId === null) return undefined;
					if (typeof document === "undefined" || typeof document.addEventListener !== "function") return undefined;
					const onPointerDown = (event) => {
						if (event?.target?.closest?.(".hud-todo-actions") !== null && event?.target?.closest?.(".hud-todo-actions") !== undefined) return;
						setDeleteConfirmId(null);
					};
					const onKeyDown = (event) => {
						if (isImeComposing(event)) return;
						if (event.key !== "Escape") return;
						event.preventDefault();
						setDeleteConfirmId(null);
					};
					document.addEventListener("pointerdown", onPointerDown, true);
					document.addEventListener("keydown", onKeyDown, true);
					return () => {
						document.removeEventListener("pointerdown", onPointerDown, true);
						document.removeEventListener("keydown", onKeyDown, true);
					};
				}, [deleteConfirmId]);
				// v0.20.1：拖动期间在 document 捕获阶段接管 dragover/drop —— 指针离开待办列表
				// （甚至移到聊天正文）时仍能更新落点，松手在任意位置都提交最后预览。
				react.useEffect(() => {
					if (dragPreview === null) return undefined;
					if (typeof document === "undefined" || typeof document.addEventListener !== "function") return undefined;
					const onOver = (event) => { event.preventDefault?.(); dragOverAt(event.clientY); };
					const onDropEvent = (event) => { event.preventDefault(); droppedRef.current = true; commitDrag(); };
					document.addEventListener("dragover", onOver, true);
					document.addEventListener("drop", onDropEvent, true);
					return () => {
						document.removeEventListener("dragover", onOver, true);
						document.removeEventListener("drop", onDropEvent, true);
					};
				}, [dragPreview !== null]);
				// 有待办 → 标题右侧（折叠按钮左侧）展示 已完成/总数
				const doneCount = todos.filter((item) => item.done).length;
				const countText = todos.length === 0 ? undefined : `${doneCount}/${todos.length}`;
				// 清空已完成 → 二次确认弹窗
				let clearModal = null;
				if (clearOpen) {
					clearModal = react.createElement("div", {
						className: "hud-modal",
						role: "dialog",
						"aria-modal": "true",
						"aria-label": t("todoClearTitle"),
						onClick: () => setClearOpen(false),
						onKeyDown: (event) => { if (isImeComposing(event)) return; if (event.key === "Escape") setClearOpen(false); },
					},
						react.createElement("div", { className: "hud-modal-card hud-modal-card-sm", onClick: (event) => event.stopPropagation() },
							react.createElement("div", { className: "hud-modal-head" },
								react.createElement(Icon, { name: "trash-outline", size: 13 }),
								react.createElement("span", { className: "hud-modal-title" }, t("todoClearTitle")),
								react.createElement("button", { type: "button", className: "hud-modal-close", onClick: () => setClearOpen(false) }, t("closeModal"))),
							react.createElement("div", { className: "hud-modal-body" },
								react.createElement("div", { className: "hud-confirm-body" },
									react.createElement("div", { className: "hud-confirm-note" }, t("todoClearNote")),
									react.createElement("div", { className: "hud-confirm-actions" },
										react.createElement("button", { type: "button", className: "hud-settings-btn", "data-kind": "cancel", onClick: () => setClearOpen(false) }, t("todoCancel")),
										react.createElement("button", { type: "button", className: "hud-btn-danger", onClick: clearDone }, t("todoClearConfirm")))))));
				}
				// 拖动预览位移：按预览顺序与每行真实高度计算，松手前即可看到最终顺序。
				const dragOffsets = dragPreview === null ? null : previewOffsets(dragPreview.baseOrder, dragPreview.order, dragPreview.tops, dragPreview.heights, dragPreview.gap);
				// v0.19.2：已完成的待办统一后置并默认折叠；拖动只在「未完成」区段内重排。
				const doneView = splitCompleted(todos, (item) => item.done);
				const activeTodos = doneView.open;
				const doneTodos = doneView.completed;
				const renderTodos = doneExpanded ? activeTodos.concat(doneTodos) : activeTodos;
				const doneToggle = listMoreButton({
					expanded: doneExpanded,
					remaining: doneTodos.length,
					expandText: t("todoExpandDone"),
					onToggle: setDoneExpanded,
				});
				return react.createElement("div", { className: "hud-section" },
					react.createElement(ModuleHead, {
						icon: "todo",
						title: t("todoModule"),
						countText,
						fold: props.fold,
						onToggle: () => props.onFoldChange(!props.fold),
					}),
					props.fold ? null : react.createElement("div", { className: "hud-module-body" },
						react.createElement("div", { className: "hud-todo-input-row" },
							react.createElement("input", {
								...IME_INPUT_PROPS,
								className: "hud-todo-input",
								value: draft,
								placeholder: t("todoPlaceholder"),
								onChange: (event) => setDraft(event.target.value),
								onKeyDown: (event) => { if (isImeComposing(event)) return; if (event.key === "Enter") { event.preventDefault(); addTodo(); } },
							}),
							react.createElement("button", {
								type: "button",
								className: "hud-ic-btn",
								"data-kind": "confirm",
								"aria-label": t("todoConfirm"),
								title: t("todoConfirm"),
								disabled: draft.trim() === "",
								onClick: addTodo,
							}, react.createElement(Icon, { name: "plus", size: 14 })),
							react.createElement("button", {
								type: "button",
								className: "hud-ic-btn",
								"aria-label": t("todoClear"),
								title: t("todoClear"),
								disabled: doneCount === 0,
								onClick: () => setClearOpen(true),
							}, react.createElement(Icon, { name: "trash-outline", size: 14 }))),
						react.createElement("div", {
							className: "hud-todo-list",
							ref: listRef,
							"data-settling": dragSettling,
							onDragOver: dragOverList,
							onDrop: dropTodo,
						},
							renderTodos.map((item) => {
								if (item.id === editingId) {
									return react.createElement("div", {
										className: "hud-todo-item",
										key: item.id,
										style: dragOffsets === null || (dragOffsets[item.id] ?? 0) === 0 ? undefined : { transform: `translateY(${dragOffsets[item.id]}px)` },
									},
										react.createElement("input", {
											...IME_INPUT_PROPS,
											className: "hud-todo-edit",
											value: editingText,
											autoFocus: true,
											placeholder: t("todoPlaceholder"),
											onChange: (event) => setEditingText(event.target.value),
											onKeyDown: (event) => { if (isImeComposing(event)) return; if (event.key === "Enter") { event.preventDefault(); commitEdit(); } },
										}),
										react.createElement("button", {
											type: "button",
											className: "hud-ic-btn",
											"data-kind": "cancel",
											"aria-label": t("todoCancel"),
											title: t("todoCancel"),
											onClick: () => setEditingId(null),
										}, react.createElement(Icon, { name: "close", size: 14 })),
										react.createElement("button", {
											type: "button",
											className: "hud-ic-btn",
											"data-kind": "confirm",
											"aria-label": t("todoConfirm"),
											title: t("todoConfirm"),
											onClick: commitEdit,
										}, react.createElement(Icon, { name: "check", size: 14 })));
								}
								return react.createElement("div", {
									className: "hud-todo-item",
									key: item.id,
									"data-done": item.done,
									"data-dragging": dragPreview !== null && dragPreview.id === item.id,
									"data-confirming": item.id === deleteConfirmId || undefined,
									style: dragOffsets === null || (dragOffsets[item.id] ?? 0) === 0 ? undefined : { transform: `translateY(${dragOffsets[item.id]}px)` },
								},
									// 已完成的待办位于折叠区，不提供拖动手柄。
									item.done ? null : react.createElement("button", {
										type: "button",
										className: "hud-todo-grip",
										"aria-label": t("todoDrag"),
										title: t("todoDrag"),
										draggable: true,
										onDragStart: (event) => startDrag(event, item),
										onDragEnd: endDrag,
									}, react.createElement(Icon, { name: "drag", size: 14 })),
									react.createElement("button", {
										type: "button",
										className: "hud-todo-check",
										"aria-label": t(item.done ? "todoMarkPending" : "todoMarkDone"),
										title: t(item.done ? "todoMarkPending" : "todoMarkDone"),
										onClick: () => toggleTodo(item.id),
									}, react.createElement(Icon, { name: item.done ? "check-lig" : "check-nor", size: 16 })),
									// v0.20.1：移除编辑按钮，点击文字即可重新编辑。
									react.createElement("span", {
										className: "hud-todo-text",
										role: "button",
										tabIndex: 0,
										title: t("todoEdit"),
										"aria-label": t("todoEdit"),
										onClick: () => startEdit(item),
										onKeyDown: (event) => {
											if (isImeComposing(event)) return;
											if (event.key !== "Enter" && event.key !== " ") return;
											event.preventDefault();
											startEdit(item);
										},
									}, item.text),
									// v0.20.1：编辑按钮移除（点击文字编辑）；删除改为行内二次确认。
									react.createElement("span", { className: "hud-todo-actions" },
										item.id === deleteConfirmId
											? react.createElement(react.Fragment, null,
												react.createElement("button", {
													type: "button",
													className: "hud-ic-btn",
													"aria-label": t("todoCancel"),
													title: t("todoCancel"),
													onClick: () => setDeleteConfirmId(null),
												}, react.createElement(Icon, { name: "close", size: 14 })),
												react.createElement("button", {
													type: "button",
													className: "hud-ic-btn hud-todo-delete-confirm",
													"data-tone": "danger",
													"aria-label": t("todoDeleteConfirm"),
													title: t("todoDeleteConfirm"),
													onClick: () => { setDeleteConfirmId(null); removeTodo(item.id); },
												}, react.createElement(Icon, { name: "check", size: 14, color: "var(--dsw-alias-state-error-primary)" })))
											: react.createElement(react.Fragment, null,
												react.createElement("button", {
													type: "button",
													className: "hud-ic-btn",
													"data-tone": "info",
													"aria-label": t("todoCopy"),
													title: t("todoCopy"),
													onClick: () => duplicateTodo(item.id),
												}, react.createElement(Icon, { name: "copy", size: 14 })),
												react.createElement("button", {
													type: "button",
													className: "hud-ic-btn",
													"data-tone": "danger",
													"aria-label": t("todoDelete"),
													title: t("todoDelete"),
													onClick: () => setDeleteConfirmId(item.id),
												}, react.createElement(Icon, { name: "trash", size: 14 })))));
							}),
							doneToggle)),
						clearModal);
			}

			// —— 轻量 markdown 渲染（计划弹窗正文：标题/粗体/斜体/行内代码/代码块/列表/链接/引用/分隔线，其余按文本）——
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
				if (status === "approved") return { kind: "done", label: t("plansApproved") };
				if (status === "discarded") return { kind: "warn", label: t("plansDiscarded") };
				return { kind: "pending", label: t("plansPending") };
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
				if (tip.kind === "folder") {
					const staged = tip.group === "staged";
					return {
						title: tip.target.name,
						path: absoluteOf(tip.target.path),
						statuses: [{ label: t(staged ? "hoverStaged" : "hoverUnstaged"), kind: staged ? "done" : "pending" }],
					};
				}
				const file = tip.target;
				const statuses = [];
				if (file.staged === true) statuses.push({ label: t("hoverStaged"), kind: "done" });
				if (file.unstaged === true) statuses.push({ label: t("hoverUnstaged"), kind: "pending" });
				if (statuses.length === 0) {
					if (tip.group === "staged") statuses.push({ label: t("hoverStaged"), kind: "done" });
					else if (tip.group === "changes") statuses.push({ label: t("hoverUnstaged"), kind: "pending" });
				}
				const time = formatHoverDateTime(file.mtime);
				return {
					title: splitRelativePath(file.path).name || file.path,
					path: absoluteOf(file.path),
					timeText: time === "" ? t("hoverEditedAtUnknown") : interpolate(t("hoverEditedAt"), { time }),
					statuses,
				};
			}
			function PlansModule(props) {
				const sessionId = typeof props.sessionId === "string" ? props.sessionId : "";
				const [openId, setOpenId] = react.useState(null);
				// v0.25.1：计划清单行悬停 0.2s 后在 HUD 面板外侧展示名称、创建时间与状态。
				const [hoverTip, setHoverTip] = react.useState(null);
				const hoverTimerRef = react.useRef(null);
				const hoverCloseTimerRef = react.useRef(null);
				// v0.19.2：计划超过 3 条时默认只展示 3 条，与「产物」模块同一套折叠交互。
				const [expanded, setExpanded] = react.useState(false);
				// v0.23.0：计划清单不再提供删除/隐藏，只保留「引用到输入框」。
				const visiblePlans = props.plans;
				const planView = previewListRows(visiblePlans, expanded);
				const closeBtnRef = react.useRef(null);
				const plan = openId === null ? null : visiblePlans.find((item) => item.id === openId) ?? null;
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
				react.useEffect(() => {
					if (openId === null) return undefined;
					closeBtnRef.current?.focus();
					return () => { closeBtnRef.current?.focus(); };
				}, [openId]);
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
				let modal = null;
				if (plan !== null) {
					const meta = planStatusMeta(plan.status);
					const title = plan.title ?? t("plansUntitled");
					modal = react.createElement("div", {
						className: "hud-modal",
						role: "dialog",
						"aria-modal": "true",
						"aria-label": title,
						onClick: () => setOpenId(null),
						onKeyDown: (event) => { if (isImeComposing(event)) return; if (event.key === "Escape") setOpenId(null); },
					},
						react.createElement("div", { className: "hud-modal-card", onClick: (event) => event.stopPropagation() },
							react.createElement("div", { className: "hud-modal-head" },
								react.createElement(Icon, { name: "plans" }),
								react.createElement("span", { className: "hud-modal-title", title }, title),
								react.createElement("button", {
									type: "button",
									ref: closeBtnRef,
									className: "hud-modal-close",
									onClick: () => setOpenId(null),
								}, t("closeModal"))),
							react.createElement("div", { className: "hud-modal-body" },
								react.createElement("div", { className: "hud-plan-meta" },
									react.createElement("span", { className: "hud-chip", "data-kind": meta.kind }, meta.label),
									plan.time === null ? null : react.createElement("span", null, interpolate(t("plansCreatedAt"), { time: formatPlanTime(plan.time) }))),
								react.createElement("div", { className: "hud-plan-body" }, renderMarkdown(plan.plan)))));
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
						props.fold ? null : react.createElement("div", { className: "hud-module-body" },
							planView.rows.map((item) => {
								const meta = planStatusMeta(item.status);
								const label = item.title ?? item.excerpt ?? t("plansUntitled");
								// v0.23.0：整行可点开详情；悬浮操作区只保留「引用到输入框」。
								return react.createElement("div", {
									key: item.id,
									className: "hud-plan-item",
									onMouseEnter: (event) => schedulePlanHover(event, item),
									onMouseLeave: schedulePlanHoverClose,
									onPointerDown: cancelPlanHover,
								},
									react.createElement("button", {
										type: "button",
										className: "hud-plan-row",
										"data-state": item.status,
										onClick: () => { cancelPlanHover(); setOpenId(item.id); },
									},
										react.createElement("span", { className: "hud-plan-name" }, label),
										react.createElement("span", { className: "hud-chip", "data-kind": meta.kind }, meta.label)),
									react.createElement("span", { className: "hud-plan-actions" },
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
							}),
							react.createElement("div", { className: "hud-git-summary" },
								interpolate(t("plansSummary"), {
									approved: visiblePlans.filter((item) => item.status === "approved").length,
									pending: visiblePlans.filter((item) => item.status === "pending").length,
									discarded: visiblePlans.filter((item) => item.status === "discarded").length,
								})))),
					modal,
					hoverNode);
			}

			// —— 「产物」模块（v0.19.1）：本会话所有轮次里、工作区内、指定格式的改动文件，
			//    按最后改动排序最多 10 个、默认先显示 3 个；点击在官方右侧栏打开文件内容 ——
						/** v0.19.2：产物 / 计划清单 / 子代理任务共用的折叠规则——默认先展示 3 条。 */
			const LIST_PREVIEW_COUNT = 3;

			/**
			 * 折叠列表的可见切片（纯函数，便于回归测试）。
			 * @param items 全部条目。
			 * @param expanded 是否已展开全部。
			 * @returns {{ rows: Array, remaining: number, expanded: boolean, total: number }}
			 */
			function previewListRows(items, expanded) {
				const list = Array.isArray(items) ? items : [];
				const remaining = Math.max(list.length - LIST_PREVIEW_COUNT, 0);
				const open = expanded === true || remaining === 0;
				return {
					rows: open ? list : list.slice(0, LIST_PREVIEW_COUNT),
					remaining,
					expanded: open,
					total: list.length,
				};
			}

			/**
			 * 按「已完成」拆分列表：未完成的保持原顺序在前，已完成的整组后置，
			 * 组内同样保持原顺序（先完成的排在前面，后完成的排在后面）。
			 * @param items 全部条目。
			 * @param isDone 判定条目是否已完成。
			 * @returns {{ open: Array, completed: Array, total: number }}
			 */
			function splitCompleted(items, isDone) {
				const list = Array.isArray(items) ? items : [];
				const open = [];
				const completed = [];
				for (const item of list) {
					if (isDone(item)) completed.push(item);
					else open.push(item);
				}
				return { open, completed, total: list.length };
			}

			/**
			 * 折叠列表的「展开其余 n 个 / 收起」按钮；没有隐藏条目时返回 null。
			 * @param options.expanded 当前是否展开。
			 * @param options.remaining 折叠时被隐藏的条数。
			 * @param options.expandText 展开文案（已带入计数）。
			 * @param options.onToggle 点击回调，参数是目标展开态。
			 */
			function listMoreButton(options) {
				if (options.remaining <= 0) return null;
				return react.createElement("button", {
					type: "button",
					className: "hud-list-more",
					onClick: () => options.onToggle(options.expanded === false),
				}, options.expanded ? t("listCollapse") : options.expandText);
			}

			// v0.22.0：右键菜单等文件关联答案的最长时间（与 DSH 官方的 FIRST_ANSWER_WAIT_MS 一致）。
			// 菜单不等待即弹出，答案在窗口内到达则把「默认应用」标签原地换成应用名。
			const OUTPUT_APP_WAIT_MS = 300;

			// v0.22.0：调用宿主 open-file 的看门狗超时。
			// 宿主最坏耗时 = 启动链 12 秒 + 官方兜底 6 秒，这里给 25 秒留出余量；
			// 超过即提示超时，不再让用户面对「点了没反应」。
			const OUTPUT_OPEN_TIMEOUT_MS = 25000;

			/** v0.21.0：取产物文件的后缀名（最后一个 `.` 之后；无后缀返回空串）。 */
			function outputExtensionOf(name) {
				const text = typeof name === "string" ? name : "";
				const dot = text.lastIndexOf(".");
				if (dot <= 0 || dot === text.length - 1) return "";
				return text.slice(dot + 1);
			}

			/** v0.21.0：按官方 @ 引用格式生成 mention（含空格用引号，控制字符/引号不支持）。 */
			// 目录引用与官方一致：路径带尾斜杠（`@dir/`），文件则不带。
			function outputFileMention(path, folder = false) {
				if (typeof path !== "string" || path === "") return null;
				const target = folder ? `${path}/` : path;
				if (/[\u0000-\u001f\u007f-\u009f"]/u.test(target)) return null;
				return /\s/u.test(target) ? `@"${target}"` : `@${target}`;
			}

			/** v0.21.6：把「添加至聊天」的结果码映射为提示文案键（成功由调用方单独提示）。 */
			function chatAddToastKey(status) {
				if (status === "no-target") return "chatAddNoTarget";
				if (status === "unsupported") return "chatAddUnsupported";
				if (status === "outside") return "chatAddOutside";
				return "chatAddFailed";
			}

			/**
			 * v0.21.6：把工作区相对路径以官方 @ 引用放进聊天输入框（产物与 git 变更共用）。
			 * @param {string} sessionId 接收引用的会话（发送目标，不是当前展示的会话）
			 * @param {string} path 相对会话工作区的路径
			 * @param {string} label 引用芯片上展示的名称
			 * @returns {Promise<"ok" | "no-target" | "unsupported" | "failed">} 结果码，调用方据此提示
			 */
			async function addPathToChat(sessionId, path, label, folder = false) {
				if (sessionId === "" || sessionId === null || sessionId === undefined) return "no-target";
				const mention = outputFileMention(path, folder);
				if (mention === null) return "unsupported";
				const target = await resolveComposerTarget(sessionId);
				if (target === null) return "no-target";
				if (typeof target.input?.addFiles !== "function") return "failed";
				// 与官方 @ 引用同一形状：文件夹用 appearance "folder"，标签带尾斜杠。
				const baseLabel = typeof label === "string" && label !== "" ? label : path;
				const reference = {
					source: "reference",
					ref: mention,
					label: folder ? `${baseLabel}/` : baseLabel,
					appearance: folder ? "folder" : "file",
					clipboardText: mention,
				};
				let added = false;
				try { added = target.input.addFiles([reference], []) === true; } catch { added = false; }
				if (!added) return "failed";
				try { target.input.focus?.(); } catch { /* 聚焦失败不影响已插入的引用 */ }
				return "ok";
			}

			function OutputsModule(props) {
				// hooks 必须在条件返回之前调用：文件数在 0 与非 0 之间来回切换时 hooks 数量不能变。
				const [expanded, setExpanded] = react.useState(false);
				// v0.21.0：右键菜单（文件 + 鼠标位置）。
				const [menu, setMenu] = react.useState(null);
				// v0.20.0：文件行悬停路径提示（替代原生 title、不被模块重渲染打断）；v0.25.1 起 0.2s 后贴在面板外侧。
				const [tip, setTip] = react.useState(null);
				const tipTimerRef = react.useRef(null);
				const tipCloseTimerRef = react.useRef(null);
				// v0.22.0：右键菜单打开时发起的关联查询，用序号丢弃过期答案（菜单已关闭或换了文件）。
				const appSeqRef = react.useRef(0);
				// v0.22.3：悬浮操作栏的「用默认应用打开」按钮要显示关联应用图标——进入产物行时预热查询。
				const [appIcons, setAppIcons] = react.useState({});
				const appIconRequestsRef = react.useRef(new Set());
				const appIconSeqRef = react.useRef(0);
				// v0.23.0：手动条目 / 本会话隐藏记录（localStorage 按会话），以及添加输入行与删除二次确认状态。
				const [manualPaths, setManualPaths] = react.useState(() => outputScopeRecord(OUTPUT_MANUAL_KEY, props.sessionId));
				const [hiddenPaths, setHiddenPaths] = react.useState(() => outputScopeRecord(OUTPUT_HIDDEN_KEY, props.sessionId));
				const [addOpen, setAddOpen] = react.useState(false);
				const [addValue, setAddValue] = react.useState("");
				const [addError, setAddError] = react.useState(null);
				const [addBusy, setAddBusy] = react.useState(false);
				const [deleteConfirmPath, setDeleteConfirmPath] = react.useState(null);
				const addInputRef = react.useRef(null);
				// 切换会话：重新读取该会话的手动条目/隐藏记录，并收起输入行与确认态。
				react.useEffect(() => {
					setManualPaths(outputScopeRecord(OUTPUT_MANUAL_KEY, props.sessionId));
					setHiddenPaths(outputScopeRecord(OUTPUT_HIDDEN_KEY, props.sessionId));
					setAddOpen(false);
					setAddValue("");
					setAddError(null);
					setDeleteConfirmPath(null);
				}, [props.sessionId]);
				react.useEffect(() => () => {
					if (tipTimerRef.current !== null) window.clearTimeout(tipTimerRef.current);
					cancelHoverTipClose(tipCloseTimerRef, window);
					// 卸载时让在途的关联查询失效，避免对已卸载组件 setState。
					appSeqRef.current += 1;
					appIconSeqRef.current += 1;
				}, []);
				react.useEffect(() => {
					if (tip === null) return undefined;
					// 滚动 / 窗口尺寸 / 面板布局变化时收起：提示贴在当前面板外侧，下一次悬停按新布局重算。
					const hide = () => {
						if (tipTimerRef.current !== null) {
							window.clearTimeout(tipTimerRef.current);
							tipTimerRef.current = null;
						}
						cancelHoverTipClose(tipCloseTimerRef, window);
						setTip(null);
					};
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
				}, [tip]);
				const files = Array.isArray(props.files) ? props.files : [];
				const manualAdd = props.manualAdd === true;
				// 设置里关掉手动添加时，任何已打开的输入行都要收起。
				react.useEffect(() => {
					if (manualAdd) return;
					setAddOpen(false);
					setAddValue("");
					setAddError(null);
				}, [manualAdd]);
				// v0.23.0：删除二次确认态——点行外或按 Esc 取消（与便笺条同一范式）。
				react.useEffect(() => {
					if (deleteConfirmPath === null) return undefined;
					if (typeof document === "undefined" || typeof document.addEventListener !== "function") return undefined;
					const onPointerDown = (event) => {
						const actions = event?.target?.closest?.(".hud-output-actions");
						if (actions !== null && actions !== undefined) return;
						setDeleteConfirmPath(null);
					};
					const onKeyDown = (event) => {
						if (isImeComposing(event)) return;
						if (event.key !== "Escape") return;
						event.preventDefault();
						setDeleteConfirmPath(null);
					};
					document.addEventListener("pointerdown", onPointerDown, true);
					document.addEventListener("keydown", onKeyDown, true);
					return () => {
						document.removeEventListener("pointerdown", onPointerDown, true);
						document.removeEventListener("keydown", onKeyDown, true);
					};
				}, [deleteConfirmPath]);
				/** 收起输入行（取消 / 添加成功 / 开关被关掉）。 */
				const closeAddRow = () => {
					setAddOpen(false);
					setAddValue("");
					setAddError(null);
				};
				/** 立即收起悬停提示并取消打开/延迟收起计时器（点击、滚动、菜单打开时调用）。 */
				const cancelTip = () => {
					if (tipTimerRef.current !== null) {
						window.clearTimeout(tipTimerRef.current);
						tipTimerRef.current = null;
					}
					cancelHoverTipClose(tipCloseTimerRef, window);
					setTip(null);
				};
				const cancelTipClose = () => cancelHoverTipClose(tipCloseTimerRef, window);
				/** 指针离开热区或提示框：已展示的延迟收起，尚未展示的直接取消打开。 */
				const scheduleTipClose = () => {
					if (tip === null) { cancelTip(); return; }
					armHoverTipClose(tipCloseTimerRef, window, () => setTip(null));
				};
				/** 鼠标进入文件行：0.2s 后读取当前行与面板的矩形，把完整路径提示贴到 HUD 面板外侧。 */
				const scheduleTip = (event, file) => {
					const anchorEl = event?.currentTarget ?? null;
					// 延迟收起期间回到同一行（或从提示框移回热区）保持原卡片，不重新等待打开。
					cancelTipClose();
					if (tip !== null && tip.file?.path === file.path) return;
					if (tipTimerRef.current !== null) window.clearTimeout(tipTimerRef.current);
					if (tip !== null) setTip(null);
					tipTimerRef.current = window.setTimeout(() => {
						tipTimerRef.current = null;
						if (anchorEl?.isConnected === false) return;
						const style = hudOutsideTipStyle(anchorEl, 340);
						if (style === null) return;
						setTip({ file, style });
					}, FILE_TIP_DELAY_MS);
				};
				/**
				 * v0.22.3：悬浮操作栏的默认应用图标预热：进入产物行时查一次关联应用（按路径缓存），
				 * 拿到图标后按钮即时换成应用图标；查询失败或能力缺失时保持通用「外部打开」图标。
				 */
				const prefetchOutputApplication = (file) => {
					if (props.canOpenNative !== true || typeof props.applicationsOf !== "function") return;
					const key = file.path;
					if (appIconRequestsRef.current.has(key)) return;
					const cached = props.cachedApplicationOf?.(file) ?? null;
					if (cached !== null) return;
					appIconRequestsRef.current.add(key);
					const seq = appIconSeqRef.current;
					Promise.resolve()
						.then(() => props.applicationsOf(file))
						.then((application) => {
							if (appIconSeqRef.current !== seq) return;
							setAppIcons((prev) => ({ ...prev, [key]: application ?? null }));
						}, () => { /* 关联查询失败时保留通用图标，不打扰用户 */ });
				};
				/** v0.21.0：把产物文件以官方 @ 引用方式加入聊天输入框（v0.21.6 起与 git 共用实现）。 */
				const addOutputToChat = async (file) => {
					const status = await addPathToChat(props.sendSessionId, file.path, file.name ?? file.path);
					if (status === "ok") toast(t("chatAddDone"), "success");
					else toast(t(chatAddToastKey(status)));
				};
				/** v0.21.0：在 Finder / 资源管理器中选中该文件。 */
				const revealOutput = async (file) => {
					try {
						await call("workspace/reveal-file", { sessionId: props.sessionId, path: file.path });
					} catch (error) {
						toast(interpolate(t("outputsRevealFailed"), { detail: error?.message ?? String(error) }), "error");
					}
				};
				const copyOutputText = (text, doneKey) => { void copyWithToast(text, t(doneKey)); };
				/**
				 * v0.23.0：把手动添加的路径写入本会话记录并触发重拉。
				 * @param path 宿主解析后的工作区相对路径（POSIX 分隔符）。
				 * @param resolved 宿主 `outputs/resolve` 的返回，用于乐观插入列表顶部。
				 */
				const rememberManualOutput = (path, resolved = null) => {
					// v0.23.1：写前重读记录，组件状态可能滞后（Git 菜单入口用模块级 helper 写记录）。
					const next = { ...outputScopeRecord(OUTPUT_MANUAL_KEY, props.sessionId), [path]: Date.now() };
					writeOutputScopeRecord(OUTPUT_MANUAL_KEY, props.sessionId, next);
					setManualPaths(next);
					// 之前被删除过的文件再次手动添加：清掉隐藏记录，避免下一次轮询前被隐藏表挡住。
					const hiddenRecord = outputScopeRecord(OUTPUT_HIDDEN_KEY, props.sessionId);
					if (hiddenRecord[path] !== undefined) {
						const nextHidden = { ...hiddenRecord };
						delete nextHidden[path];
						writeOutputScopeRecord(OUTPUT_HIDDEN_KEY, props.sessionId, nextHidden);
						setHiddenPaths(nextHidden);
					}
					notifyOutputsChanged(optimisticOutputEntry(resolved, path));
				};
				/**
				 * v0.23.0：提交手动添加。
				 * 先查重（当前列表 + 本会话手动记录）再请求宿主校验路径（realpath + 工作区围栏），
				 * 成功后写记录并重拉；失败按宿主返回的 code 在输入框下方行内提示，保留输入便于修正。
				 */
				const submitManualAdd = async () => {
					if (addBusy) return;
					const raw = addValue.trim();
					if (raw === "") return;
					// v0.23.1：上限与查重都读 localStorage 权威记录，避免组件状态滞后（如 Git 菜单刚加入的文件）误判。
					const manualRecord = outputScopeRecord(OUTPUT_MANUAL_KEY, props.sessionId);
					if (Object.keys(manualRecord).length >= OUTPUT_MANUAL_MAX) {
						setAddError({ code: "limit", text: interpolate(t("outputsAddLimit"), { count: String(OUTPUT_MANUAL_MAX) }) });
						return;
					}
					setAddBusy(true);
					try {
						const body = await call("outputs/resolve", { sessionId: props.sessionId, path: raw });
						const path = typeof body?.path === "string" ? body.path : "";
						if (path === "") throw Object.assign(new Error("invalid"), { code: "invalid" });
						// 已在列表（自动产物或手动条目）里：提示后不重复添加。
						if (files.some((file) => file.path === path) || manualRecord[path] !== undefined) {
							setAddError({ code: "duplicate", text: t("outputsAddDuplicate") });
							return;
						}
						rememberManualOutput(path, body);
						closeAddRow();
						toast(interpolate(t("outputsAddDone"), { path }), "success");
					} catch (error) {
						const code = typeof error?.code === "string" ? error.code : "";
						const text = code === "outside" ? t("outputsAddOutside")
							: code === "unsupported" ? t("outputsAddUnsupported")
							: code === "directory" ? t("outputsAddDirectory")
							: code === "missing" ? t("outputsAddMissing")
							: code === "invalid" ? t("outputsAddInvalid")
							: interpolate(t("outputsAddFailed"), { detail: error?.message ?? String(error) });
						setAddError({ code, text });
					} finally {
						setAddBusy(false);
					}
				};
				/**
				 * v0.23.0：从本会话移除一行（自动产物与手动条目同一套交互）。
				 * 写法：写入隐藏记录 hiddenAt=Date.now()；手动条目同时删除手动记录。
				 * 之后该文件被工具再次写入（证据时间更新）时由宿主判定重现。
				 */
				const hideOutput = (file) => {
					const path = typeof file?.path === "string" ? file.path : "";
					if (path === "") return;
					// v0.23.1：隐藏表与手动记录都先重读 localStorage 再写回，只增删目标路径；
					// 若基于组件状态写回，会把其它入口（Git 菜单 / 另一视图）刚加入的条目一起覆盖掉。
					const nextHidden = { ...outputScopeRecord(OUTPUT_HIDDEN_KEY, props.sessionId), [path]: Date.now() };
					writeOutputScopeRecord(OUTPUT_HIDDEN_KEY, props.sessionId, nextHidden);
					setHiddenPaths(nextHidden);
					const manualRecord = outputScopeRecord(OUTPUT_MANUAL_KEY, props.sessionId);
					if (manualRecord[path] !== undefined) {
						const nextManual = { ...manualRecord };
						delete nextManual[path];
						writeOutputScopeRecord(OUTPUT_MANUAL_KEY, props.sessionId, nextManual);
						setManualPaths(nextManual);
					}
					setDeleteConfirmPath(null);
					notifyOutputsChanged();
				};
				/**
				 * v0.22.0：打开产物右键菜单。
				 * 与 DSH 官方文件菜单一致：菜单立即弹出，同时在后台查询该文件类型的关联应用；
				 * 答案在 OUTPUT_APP_WAIT_MS 内到达才回填标签，之后到达的答案不再改动已打开的菜单。
				 * 过期答案用序号丢弃，因此快速换文件或关闭菜单都不会串标签。
				 * @param file 产物文件（含 path / absolutePath / address）。
				 * @param x 鼠标横坐标。
				 * @param y 鼠标纵坐标。
				 */
				const openOutputMenu = (file, x, y) => {
					const seq = appSeqRef.current + 1;
					appSeqRef.current = seq;
					// 先用缓存里的答案开局（同一扩展名第二次打开时无需等待），再按需刷新。
					const cached = props.cachedApplicationOf?.(file) ?? null;
					setMenu({ file, x, y, application: cached });
					if (props.canOpenNative !== true || typeof props.applicationsOf !== "function") return;
					// 只等一个窗口：超时即定稿为当前标签，迟到答案靠序号丢弃。
					const timer = window.setTimeout(() => { appSeqRef.current += 1; }, OUTPUT_APP_WAIT_MS);
					Promise.resolve()
						.then(() => props.applicationsOf(file))
						.then((application) => {
							window.clearTimeout(timer);
							// 过期答案（菜单已关、已换文件、已超时）直接丢弃；同值答案也不触发重渲染。
							if (appSeqRef.current !== seq) return;
							appSeqRef.current += 1;
							setMenu((prev) => {
								if (prev === null) return prev;
								if (String(prev.application?.id) === String(application?.id ?? "")) return prev;
								return { ...prev, application: application ?? null };
							});
						}, () => { window.clearTimeout(timer); });
				};
				/**
				 * v0.22.0：产物右键菜单。浮窗 / 默认应用两项按环境能力动态生成：
				 * 缺 `sidebarRight.openResource` 时不出现浮窗项，缺官方 remote 会话或绝对路径时不出现应用项，
				 * 因此旧版 DSH 与 Web 端菜单不会出现点不动的死项。
				 *
				 * 菜单顺序对齐官方文件菜单：浮窗在「在文件管理器中显示」之前，默认应用在其后。
				 */
				const outputMenuItems = (file, application) => [
					{
						key: "add-to-chat",
						label: t("chatAddToChat"),
						icon: { asset: "at" },
						disabled: props.sendSessionId === "" || props.sendSessionId === null || props.sendSessionId === undefined,
						reason: t("chatAddNoTarget"),
						run: () => { void addOutputToChat(file); },
					},
					props.canOpenFloat === true
						? {
							key: "float",
							label: t("outputsOpenInFloat"),
							icon: { official: "IconRightUpOutlineRegular" },
							run: () => { props.onOpenFloat?.(file); },
						}
						: null,
					{
						key: "reveal",
						// v0.22.3：文案与会话模块工作区菜单一致（Finder / 资源管理器 / 文件夹）。
						label: revealFolderLabel(t, props.fileManager),
						icon: { asset: "folder" },
						run: () => { void revealOutput(file); },
					},
					props.canOpenNative === true
						? {
							key: "open-app",
							// 官方同款标签：有关联应用时写应用名，答案未到或无默认应用时用通用文案。
							label: application === null || application === undefined
								? t("outputsOpenDefaultApp")
								: interpolate(t("outputsOpenWithApp"), { app: application.name }),
							// 有应用图标时用应用图标，否则回退官方「外部打开」图标（与官方菜单一致）。
							icon: application === null || application === undefined
								? { official: "IconRightUpOutlineRegular" }
								: { src: application.icon },
							run: () => { props.onOpenWithApplication?.(file, application?.id); },
						}
						: null,
					{
						key: "copy-name",
						label: t("outputsCopyName"),
						icon: { asset: "copy" },
						separatorBefore: true,
						run: () => copyOutputText(file.name ?? file.path, "copiedOutputName"),
					},
					{
						key: "copy-relative",
						label: t("outputsCopyRelativePath"),
						icon: { asset: "copy" },
						run: () => copyOutputText(file.path, "copiedOutputRelativePath"),
					},
					{
						key: "copy-absolute",
						label: t("outputsCopyAbsolutePath"),
						icon: { asset: "copy" },
						disabled: typeof file.absolutePath !== "string" || file.absolutePath === "",
						reason: t("outputsAbsolutePathUnavailable"),
						run: () => copyOutputText(file.absolutePath, "copiedOutputAbsolutePath"),
					},
				].filter((item) => item !== null);
				const view = previewListRows(files, expanded);
				// v0.22.3：悬浮操作栏的 @ 按钮在没有聊天输入框时置灰（与右键菜单同一判断）。
				const noChatTarget = props.sendSessionId === "" || props.sendSessionId === null || props.sendSessionId === undefined;
				const rows = view.rows.map((file) => {
					const label = file.display ?? file.path;
					const ext = outputExtensionOf(file.name ?? file.path);
					const dir = typeof file.dir === "string" ? file.dir : "";
					// v0.22.3：悬浮操作栏的默认应用按钮——图标复用右键菜单同一套逻辑（应用图标 → 官方外部打开图标）。
					const application = appIcons[file.path] ?? props.cachedApplicationOf?.(file) ?? null;
					const appIcon = application === null || application === undefined || application.icon === undefined
						? { official: "IconRightUpOutlineRegular" }
						: { src: application.icon };
					const appTitle = application === null || application === undefined
						? t("outputsOpenDefaultApp")
						: interpolate(t("outputsOpenWithApp"), { app: application.name });
					const confirming = deleteConfirmPath === file.path;
					return react.createElement("div", {
						className: "hud-output-item",
						key: file.path,
						// 确认态下让操作区保持可见，不因移开鼠标而藏起取消/确认按钮。
						"data-confirming": confirming || undefined,
						// 预热关联应用图标，悬浮操作栏的默认应用按钮随即显示应用图标。
						onMouseEnter: () => prefetchOutputApplication(file),
					},
						react.createElement("button", {
							type: "button",
							className: "hud-output-row",
							"aria-label": label,
							onMouseEnter: (event) => scheduleTip(event, file),
							onMouseLeave: scheduleTipClose,
							onPointerDown: cancelTip,
							onContextMenu: (event) => {
								event.preventDefault();
								event.stopPropagation();
								cancelTip();
								openOutputMenu(file, event.clientX, event.clientY);
							},
							onClick: () => { cancelTip(); props.onOpen?.(file); },
						},
							ext === "" ? null : react.createElement("span", {
								className: "hud-output-ext",
								"data-len": String(Math.min(ext.length, 7)),
								title: interpolate(t("outputsExtLabel"), { ext }),
								"aria-label": interpolate(t("outputsExtLabel"), { ext }),
							}, ext),
							react.createElement("span", { className: "hud-output-name" }, file.name ?? file.path),
							dir === "" ? null : react.createElement("span", { className: "hud-output-dir" }, dir)),
						// v0.22.3：悬浮操作栏——最左是 @（同便笺列表的操作），其后是用默认应用打开；
						// v0.23.0：最右侧是移除按钮，点击切换为「✕ 取消 / ✓ 红色确认」两段式确认。
						react.createElement("span", { className: "hud-output-actions" },
							confirming
								? react.createElement(react.Fragment, null,
									react.createElement("button", {
										type: "button",
										onMouseDown: (event) => event.preventDefault(),
										className: "hud-ic-btn",
										"aria-label": t("settingsCancel"),
										title: t("settingsCancel"),
										onClick: (event) => {
											event.stopPropagation();
											setDeleteConfirmPath(null);
											// v0.23.1：取消后让焦点离开操作栏，避免 :focus-within 使操作栏在移开鼠标后常驻。
											try {
												const active = globalThis.document?.activeElement;
												if (active !== null && active !== undefined && typeof active.blur === "function") active.blur();
											} catch { /* 忽略 */ }
										},
									}, react.createElement(Icon, { name: "close", size: 13 })),
									react.createElement("button", {
										type: "button",
										onMouseDown: (event) => event.preventDefault(),
										className: "hud-ic-btn",
										"data-tone": "danger",
										"aria-label": t("outputsRemoveConfirm"),
										title: t("outputsRemoveConfirm"),
										onClick: (event) => { event.stopPropagation(); cancelTip(); hideOutput(file); },
									}, react.createElement(Icon, { name: "check", size: 13, color: "var(--dsw-alias-state-error-primary)" })))
								: react.createElement(react.Fragment, null,
									react.createElement("button", {
										type: "button",
										onMouseDown: (event) => event.preventDefault(),
										className: "hud-ic-btn",
										"data-tone": "info",
										disabled: noChatTarget,
										title: noChatTarget ? t("chatAddNoTarget") : t("chatAddToChat"),
										"aria-label": t("chatAddToChat"),
										onClick: (event) => { event.stopPropagation(); cancelTip(); void addOutputToChat(file); },
									}, react.createElement(Icon, { name: "at", size: 13 })),
									props.canOpenNative === true
										? react.createElement("button", {
											type: "button",
											onMouseDown: (event) => event.preventDefault(),
											className: "hud-ic-btn",
											title: appTitle,
											"aria-label": appTitle,
											onClick: (event) => {
												event.stopPropagation();
												cancelTip();
												props.onOpenWithApplication?.(file, application?.id);
											},
										}, react.createElement(MenuIcon, appIcon))
										: null,
									react.createElement("button", {
										type: "button",
										onMouseDown: (event) => event.preventDefault(),
										className: "hud-ic-btn",
										"data-tone": "danger",
										title: t("outputsRemove"),
										"aria-label": t("outputsRemove"),
										onClick: (event) => { event.stopPropagation(); cancelTip(); setDeleteConfirmPath(file.path); },
								}, react.createElement(Icon, { name: "trash-outline", size: 13 })),
								// v0.24.3：操作栏最右侧的「···」，点击在按钮位置打开同一个右键菜单。
								react.createElement("button", {
									type: "button",
									onMouseDown: (event) => event.preventDefault(),
									className: "hud-ic-btn hud-more-btn",
									"data-hud-more": "output",
									title: t("moreActions"),
									"aria-label": t("moreActions"),
									"aria-haspopup": "menu",
									onClick: (event) => {
										event.preventDefault();
										event.stopPropagation();
										cancelTip();
										const el = event.currentTarget;
										const rect = el !== null && el !== undefined && typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : null;
										openOutputMenu(file, rect === null ? HUD_MENU_MARGIN : rect.left, rect === null ? HUD_MENU_MARGIN : rect.bottom + 4);
									},
								}, moreIcon(13)))));
				});
				// 折叠态：第 3 个文件下方给「展开其余 n 个文件」；展开态：最后一个文件下方给「收起」。
				const toggle = listMoreButton({
					expanded: view.expanded,
					remaining: view.remaining,
					expandText: interpolate(t("outputsExpandRest"), { count: String(view.remaining) }),
					onToggle: setExpanded,
				});
				// v0.23.0：模块标题右侧「添加文件」按钮（在数量标签左侧），点击在标题下方展开输入行。
				// v0.23.1：输入行展开期间隐藏入口，取消/确定收起后再恢复。
				const addButton = manualAdd && !addOpen ? react.createElement("button", {
					type: "button",
					// v0.23.0：与 Git 模块的分支按钮同款视觉（hud-btn-small）。
					className: "hud-btn-small hud-module-add",
					disabled: addBusy,
					title: t("outputsAddFile"),
					"aria-label": t("outputsAddFile"),
					onClick: (event) => {
						event.stopPropagation();
						// 折叠时先展开再打开输入行，否则输入行被折叠状态挡住。
						if (props.fold) props.onFoldChange?.(false);
						setAddOpen(true);
						setAddError(null);
					},
				}, react.createElement(Icon, { name: "plus", size: 12 }), react.createElement("span", null, t("outputsAddFile"))) : undefined;
				// v0.23.0：标题下方的添加输入行（输入框 + 取消/确定，回车确定、Esc 取消，错误行内提示）。
				const addRow = addOpen ? react.createElement("div", { className: "hud-output-add" },
					react.createElement("input", {
						ref: addInputRef,
						className: "hud-output-add-field",
						type: "text",
						value: addValue,
						placeholder: t("outputsAddPlaceholder"),
						"aria-label": t("outputsAddPlaceholder"),
						autoFocus: true,
						disabled: addBusy,
						// 与本插件其它文本控件一致的 composition 生命周期（选词时 Enter/Esc 不误触）。
						...IME_INPUT_PROPS,
						onChange: (event) => {
							setAddValue(event.target.value);
							if (addError !== null) setAddError(null);
						},
						onKeyDown: (event) => {
							if (isImeComposing(event)) return;
							if (event.key === "Enter") {
								event.preventDefault();
								void submitManualAdd();
							} else if (event.key === "Escape") {
								event.preventDefault();
								closeAddRow();
							}
						},
					}),
					addError === null ? null : react.createElement("div", {
						className: "hud-output-add-error",
						// 工作区外错误：红色小圆点 + 浅红背景（需求原文），其它错误只显示红字。
						"data-code": addError.code === "outside" ? "outside" : undefined,
						role: "alert",
					},
						addError.code === "outside" ? react.createElement("span", { className: "hud-output-add-error-dot", "aria-hidden": "true" }) : null,
						addError.text),
					react.createElement("div", { className: "hud-output-add-actions" },
						react.createElement("button", {
							type: "button",
							className: "hud-output-add-cancel",
							disabled: addBusy,
							onClick: (event) => { event.stopPropagation(); closeAddRow(); },
						}, t("outputsAddCancel")),
						react.createElement("button", {
							type: "button",
							className: "hud-output-add-confirm",
							disabled: addBusy || addValue.trim() === "",
							onClick: (event) => { event.stopPropagation(); void submitManualAdd(); },
						}, t("outputsAddConfirm")))) : null;
				// 空会话（开关开启）展示空态提示，保证手动添加入口有落点。
				const emptyHint = files.length === 0 ? react.createElement("div", { className: "hud-output-empty" }, t("outputsEmpty")) : null;
				// 悬停提示：与 git 变更文件行同一个提示框样式（.hud-file-tip），只显示完整相对路径；
				// portal 到 body，固定定位在 HUD 面板外侧，不受面板 overflow 裁剪。
				const outputMenu = menu === null ? null : react.createElement(HudMenu, {
					x: menu.x,
					y: menu.y,
					label: t("outputsMenuLabel"),
					width: 220,
					items: outputMenuItems(menu.file, menu.application),
					onClose: () => {
						// 关闭即让在途的关联答案失效，避免关掉的菜单被迟到的答案重新点亮标签。
						appSeqRef.current += 1;
						setMenu(null);
					},
				});
				const tipTime = tip === null ? "" : formatHoverDateTime(Number.isFinite(tip.file?.mtime) && tip.file.mtime > 0 ? tip.file.mtime : tip.file?.time);
				const tipPath = tip === null ? "" : (
					typeof tip.file.absolutePath === "string" && tip.file.absolutePath !== ""
						? tip.file.absolutePath
						: (typeof props.cwd === "string" && props.cwd !== "" && typeof tip.file.path === "string" && tip.file.path !== ""
							? `${props.cwd.replace(/[\\/]+$/u, "")}/${tip.file.path.replace(/^[\\/]+/u, "")}`
							: String(tip.file.path ?? ""))
				);
				const tipInfo = tip === null ? null : {
					title: tip.file.name ?? String(tip.file.path ?? "").split(/[\\/]/u).pop() ?? tip.file.path,
					path: tipPath,
					timeText: tipTime === "" ? t("hoverEditedAtUnknown") : interpolate(t("hoverEditedAt"), { time: tipTime }),
				};
				const tipNode = tip === null ? null : react_dom.createPortal(
						react.createElement("div", {
							className: "hud-info-tip",
							role: "tooltip",
							style: tip.style,
							onMouseEnter: cancelTipClose,
							onMouseLeave: scheduleTipClose,
						}, hudHoverCardContent(tipInfo)),
					document.body);
				return react.createElement("div", { className: "hud-section hud-output-section" },
					react.createElement(ModuleHead, {
						icon: "outputs",
						title: t("outputsModule"),
						extra: addButton,
						// v0.23.0：空态不显示数量药丸（0 没有信息量）。
						countText: files.length === 0 ? null : String(files.length),
						fold: props.fold,
						onToggle: () => props.onFoldChange(!props.fold),
					}),
					props.fold ? null : react.createElement("div", { className: "hud-module-body" },
						addRow,
						emptyHint,
						rows,
						toggle),
					tipNode,
					outputMenu);
			}


			// —— MCP 模块（v0.25.0：官方连接器 + 自定义 MCP 同源展示，图标 + 名称 + 失败标签 + 齿轮 + 开关） ——
			/** 官方连接器页签在「插件」页里的注册 id。 */
			const MCP_CONNECTOR_TAB_ID = "connectors";
			/** 官方连接器页签的标签文案（DOM 兜底点击时按文案匹配；中英两套）。 */
			const MCP_CONNECTOR_TAB_LABELS = Object.freeze(["连接器", "Connectors"]);
			/**
			 * 读取官方「插件」页注册时声明的导航 store。
			 * 官方没有暴露跨插件切子页面的公开服务，只能从 slots 的 main/plugins 注册项上取；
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
			 * 跳转到某个 MCP 在官方「插件 → 连接器」里的页面。
			 * 三级降级：精确子页 → 仅切到「连接器」标签页 → 打开插件页并 toast 提示手动打开。
			 * 任何一步失败都不抛出，也不影响 HUD 面板自身状态。
			 * @param row MCP 行（connector 或 server）。
			 * @returns 是否已成功切到官方页面。
			 */
			function openMcpConnectorPage(row) {
				const page = row?.kind === "connector" ? `connector:${row.id ?? ""}` : `server:${row.id ?? ""}`;
				try {
					const layout = ctx.get?.("layout");
					if (layout !== undefined && layout !== null && typeof layout.selectPanel === "function") layout.selectPanel("plugins");
				} catch { /* 面板切换失败不影响后面的标签/子页尝试 */ }
				const actions = pluginPageNavigationStore()?.actions;
				// L1：精确子页（自定义 MCP → server:<行id>；官方连接器 → connector:<id>）。
				if (actions !== undefined && actions !== null && typeof actions.setTab === "function" && typeof actions.setView === "function") {
					try {
						actions.setTab(MCP_CONNECTOR_TAB_ID);
						actions.setView({ kind: "tabPage", tab: MCP_CONNECTOR_TAB_ID, page });
						return true;
					} catch { /* 落到 L2 */ }
				}
				// L2：只切到「连接器」标签页（列表）。
				if (actions !== undefined && actions !== null && typeof actions.setTab === "function") {
					try {
						actions.setTab(MCP_CONNECTOR_TAB_ID);
						if (typeof actions.setView === "function") actions.setView({ kind: "list" });
						return true;
					} catch { /* 落到 DOM 兜底 */ }
				}
				if (clickConnectorTabInDom()) return true;
				// L3：打开插件页（若可用）并提示手动路径。
				try {
					const navigation = ctx.get?.("pluginNavigation");
					if (typeof navigation?.openList === "function") navigation.openList();
				} catch { /* 提示本身已足够 */ }
				toast(t("mcpOpenSettingsManual"), "info");
				return false;
			}
			function McpModule(props) {
				const [toggling, setToggling] = react.useState(null);
				// 可选分页展示：每页数量取设置里的「每页最大展示MCP数」，页码只在分页开启时生效。
				const [page, setPage] = react.useState(0);
				// v0.24.3：「查看全部MCP」全量弹窗（与「已安装插件」弹窗同构，弹窗内不分页）。
				const [popupOpen, setPopupOpen] = react.useState(false);
				const servers = Array.isArray(props.servers) ? props.servers : [];
				const paged = props.paged === true;
				const mcpPageSize = normalizeMcpPageSize(props.pageSize);
				const pageCount = paged ? Math.max(1, Math.ceil(servers.length / mcpPageSize)) : 1;
				const currentPage = Math.min(page, pageCount - 1);
				const visibleServers = paged ? servers.slice(currentPage * mcpPageSize, currentPage * mcpPageSize + mcpPageSize) : servers;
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
				/** 渲染单行 MCP：图标 + 名称（失败时追加红标签）+ 齿轮 + 开关（模块内与全量弹窗共用同一行）。 */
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
							onClick: () => openMcpConnectorPage(row),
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
				const rows = visibleServers.map(renderRow);
				// v0.24.3：分页开启且 MCP 非空时，翻页按钮上方给「查看全部MCP」入口
				// （灰色居中文字按钮，视觉族与待办模块「展开已完成待办」一致）。
				const viewAll = paged && servers.length > 0
					? react.createElement("button", {
						type: "button",
						className: "hud-list-more hud-list-more-center",
						onClick: () => setPopupOpen(true),
					}, t("mcpViewAll"))
					: null;
				// 分页开启且 MCP 非空时，模块底部展示翻页按钮与页码信息。
				const pager = paged && servers.length > 0 ? react.createElement("div", { className: "hud-plugin-pager" },
					react.createElement("button", {
						type: "button",
						className: "hud-plugin-page-btn",
						"aria-label": t("pluginsPrevPage"),
						title: t("pluginsPrevPage"),
						disabled: currentPage <= 0,
						onClick: () => setPage(Math.max(0, currentPage - 1)),
					}, "\u2039"),
					react.createElement("span", { className: "hud-plugin-page-info" }, `${currentPage + 1}/${pageCount}`),
					react.createElement("button", {
						type: "button",
						className: "hud-plugin-page-btn",
						"aria-label": t("pluginsNextPage"),
						title: t("pluginsNextPage"),
						disabled: currentPage >= pageCount - 1,
						onClick: () => setPage(Math.min(pageCount - 1, currentPage + 1)),
					}, "\u203a")) : null;
				// v0.24.3：全量弹窗（只在点「查看全部MCP」时渲染；空列表给空态文案）。
				const popupModal = popupOpen
					? (() => {
						const modal = react.createElement("div", {
							className: "hud-modal",
							role: "dialog",
							"aria-modal": "true",
							"aria-label": t("mcpPopupTitle"),
							onClick: () => setPopupOpen(false),
						},
							react.createElement("div", { className: "hud-modal-card hud-plugin-popup-card", onClick: (event) => event.stopPropagation() },
								react.createElement("div", { className: "hud-modal-head" },
									react.createElement(Icon, { name: "mcp" }),
									react.createElement("span", { className: "hud-modal-title" }, t("mcpPopupTitle")),
									react.createElement("button", { type: "button", className: "hud-modal-close", onClick: () => setPopupOpen(false) }, t("closeModal"))),
								react.createElement("div", { className: "hud-modal-body hud-mcp-popup-body" },
									servers.length === 0
										? react.createElement("div", { className: "hud-row hud-usage-row" }, react.createElement("span", { className: "hud-row-label" }, t("mcpNone")))
										: servers.map(renderRow))));
						if (react_dom !== undefined && typeof react_dom.createPortal === "function" && typeof document !== "undefined") {
							return react_dom.createPortal(modal, document.body);
						}
						return modal;
					})()
					: null;
				return react.createElement(react.Fragment, null,
					react.createElement("div", { className: "hud-section" },
						react.createElement(ModuleHead, {
							icon: "mcp",
							title: t("mcpModule"),
							countText: `${props.enabled ?? 0}/${props.total ?? 0}`,
							fold: props.fold,
							onToggle: () => props.onFoldChange(!props.fold),
						}),
						props.fold ? null : react.createElement("div", { className: "hud-module-body" },
							servers.length === 0
								? react.createElement("div", { className: "hud-row hud-usage-row" }, react.createElement("span", { className: "hud-row-label" }, t("mcpNone")))
								: rows,
							viewAll,
							pager)),
					popupModal);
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
			// —— 插件模块（v0.23.0：第三方已安装插件；点击名称区跳插件管理页，开关热启停）——
			function PluginsModule(props) {
				const [toggling, setToggling] = react.useState(null);
				// 本轮：「查看全部插件」全量弹窗（原「通过弹窗展示插件列表」的弹窗，改由分页区上方入口触发）。
				const [popupOpen, setPopupOpen] = react.useState(false);
				const list = Array.isArray(props.plugins) ? props.plugins : [];
				// 每页数量取设置里的「每页最大展示插件数」，页码只在分页开启时生效。
				const [page, setPage] = react.useState(0);
				const paged = props.paged === true;
				const pluginPageSize = normalizePluginsPageSize(props.pageSize);
				// v0.23.3：待更新插件（版本号后追加黄色「待更新」标签）。
				const pendingOf = (row) => typeof row?.pendingVersion === "string" && row.pendingVersion !== "";
				const pendingPlugins = list.filter(pendingOf);
				// v0.23.3：把待更新插件排到本插件（dsh-awesome-hud）后面，其余保持原顺序；
				// 更新完成后 pendingVersion 消失，排列自动回到原来的位置。
				const orderedPlugins = (() => {
					if (pendingPlugins.length === 0) return list;
					const pendingOthers = pendingPlugins.filter((row) => row.self !== true);
					const selfIndex = list.findIndex((row) => row.self === true);
					if (selfIndex < 0) return [...pendingOthers, ...list.filter((row) => pendingOf(row) !== true)];
					const selfRow = list[selfIndex];
					return [selfRow, ...pendingOthers, ...list.filter((row) => row !== selfRow && pendingOf(row) !== true)];
				})();
				const pageCount = paged ? Math.max(1, Math.ceil(orderedPlugins.length / pluginPageSize)) : 1;
				const currentPage = Math.min(page, pageCount - 1);
				const visiblePlugins = paged ? orderedPlugins.slice(currentPage * pluginPageSize, currentPage * pluginPageSize + pluginPageSize) : orderedPlugins;
				const languageOf = () => {
					let language = "en";
					try { language = ctx.locale?.getSnapshot?.().active ?? language; } catch { /* 语言服务不可用时用英文 */ }
					return language;
				};
				const openPlugin = (name) => {
					const navigation = ctx.get?.("pluginNavigation");
					if (navigation !== undefined && navigation !== null && typeof navigation.openBundle === "function") {
						try { navigation.openBundle(name); return; } catch { /* 落到下面的失败提示 */ }
					}
					toast(t("pluginsOpenManual"), "info");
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
				/** 渲染单行插件：图标 + 名称 + 版本标签（待更新时在版本号后追加「待更新」）+ 启停开关。 */
				const renderRow = (row) => {
					const pendingVersion = typeof row.pendingVersion === "string" && row.pendingVersion !== "" ? row.pendingVersion : "";
					const pending = pendingVersion !== "";
					const versionLabel = typeof row.version === "string" && row.version !== "" ? `v${row.version}` : "";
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
							// v0.23.3：版本号标签保持原样；「待更新」紧随其后（同一行放不下时才换行）。
							react.createElement("span", { className: "hud-plugin-chips" },
								versionLabel === "" ? null : react.createElement("span", { className: "hud-plugin-version" }, versionLabel),
								pending ? react.createElement("span", {
									className: "hud-plugin-version",
									"data-update": "true",
									title: interpolate(t("pluginsUpdateTitle"), { version: pendingVersion }),
								}, t("pluginsPendingUpdate")) : null)),
						react.createElement(HudSwitch, {
							checked: row.enabled === true,
							disabled: row.self === true || toggling === row.name,
							label: row.title === "" ? row.name : row.title,
							title: row.self === true ? t("pluginsSelfLocked") : row.title,
							onChange: (next) => { void toggle(row, next); },
						}));
				};
				const rows = visiblePlugins.map(renderRow);
				// 本轮：分页开启且插件非空时，翻页按钮上方给「查看全部插件」入口
				// （灰色居中文字按钮，视觉族与待办模块「展开已完成待办」一致）。
				const viewAll = paged && orderedPlugins.length > 0
					? react.createElement("button", {
						type: "button",
						className: "hud-list-more hud-list-more-center",
						onClick: () => setPopupOpen(true),
					}, t("pluginsViewAll"))
					: null;
				// 分页开启且在插件非空时，模块底部展示翻页按钮与页码信息。
				const pager = paged && orderedPlugins.length > 0 ? react.createElement("div", { className: "hud-plugin-pager" },
					react.createElement("button", {
						type: "button",
						className: "hud-plugin-page-btn",
						"aria-label": t("pluginsPrevPage"),
						title: t("pluginsPrevPage"),
						disabled: currentPage <= 0,
						onClick: () => setPage(Math.max(0, currentPage - 1)),
					}, "\u2039"),
					react.createElement("span", { className: "hud-plugin-page-info" }, `${currentPage + 1}/${pageCount}`),
					react.createElement("button", {
						type: "button",
						className: "hud-plugin-page-btn",
						"aria-label": t("pluginsNextPage"),
						title: t("pluginsNextPage"),
						disabled: currentPage >= pageCount - 1,
						onClick: () => setPage(Math.min(pageCount - 1, currentPage + 1)),
					}, "\u203a")) : null;
				// 本轮：插件全量弹窗（只在点「查看全部插件」时渲染；不参与分页）。
				const popupModal = popupOpen
					? (() => {
						const modal = react.createElement("div", {
							className: "hud-modal",
							role: "dialog",
							"aria-modal": "true",
							"aria-label": t("pluginsPopupTitle"),
							onClick: () => setPopupOpen(false),
						},
							react.createElement("div", { className: "hud-modal-card hud-plugin-popup-card", onClick: (event) => event.stopPropagation() },
								react.createElement("div", { className: "hud-modal-head" },
									react.createElement(Icon, { name: "plugins" }),
									react.createElement("span", { className: "hud-modal-title" }, t("pluginsPopupTitle")),
									react.createElement("button", { type: "button", className: "hud-modal-close", onClick: () => setPopupOpen(false) }, t("closeModal"))),
								react.createElement("div", { className: "hud-modal-body hud-plugin-popup-body" },
									list.length === 0
										? react.createElement("div", { className: "hud-row hud-usage-row" }, react.createElement("span", { className: "hud-row-label" }, t("pluginsEmpty")))
										: list.map(renderRow))));
						if (react_dom !== undefined && typeof react_dom.createPortal === "function" && typeof document !== "undefined") {
							return react_dom.createPortal(modal, document.body);
						}
						return modal;
					})()
					: null;
				return react.createElement(react.Fragment, null,
					react.createElement("div", { className: "hud-section" },
						react.createElement(ModuleHead, {
							icon: "plugins",
							title: t("pluginsModule"),
							countText: `${props.enabled ?? 0}/${props.total ?? 0}`,
							// v0.23.3：有待更新插件时计数标签恒为黄色（不再提供设置项）。
							countPending: pendingPlugins.length > 0,
							fold: props.fold,
							onToggle: () => props.onFoldChange(!props.fold),
						}),
						props.fold ? null : react.createElement("div", { className: "hud-module-body" },
							rows.length === 0
								? react.createElement("div", { className: "hud-row hud-usage-row" }, react.createElement("span", { className: "hud-row-label" }, t("pluginsEmpty")))
								: rows,
							viewAll,
							pager)),
					popupModal);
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
			 * 默认展开：上下文、任务、子代理任务、计划清单、产物。
			 * 默认折叠：用量、Git、便笺、待办、MCP。
			 */
			function defaultFoldMap() {
				return { context: false, tasks: false, subagents: false, plans: false, outputs: false, usage: true, git: true, note: true, todo: true, mcp: true, plugins: true };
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
			function HudPanel({ useSessionPendingInteraction = useNoPendingInteraction, closing = false, overlayMode = false }) {
				const sessionsService = ctx.get("sessions");
				const sessionsStore = sessionsService?.list;
				const state = useSnapshot(sessionsStore, (s) => s, null);				const binding = useSnapshot(ctx.uiSession?.adapter?.current, (s) => s, null);
				const workspacesStore = ctx.get("workspaces")?.list;
				const workspaceItems = useSnapshot(workspacesStore, (s) => s.items, []);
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
				const pending = useSessionPendingInteraction((snapshot) =>
					current === undefined ? undefined : snapshot?.get?.(current)
				);
				const [modules, usageDisp, updateSettings, moduleOrder, contextSettings, panelSettings, noteSettings, gitSettings, pinnedModule, outputsSettings, pluginsSettings, mcpSettings] = useHudModules();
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
				const gitKey = `git:${summary?.cwd ?? target.path ?? moduleSessionId}`;
				const [git, setGit] = useModuleSnapshot(gitKey, null);
				const gitRevision = react.useRef(0);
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
				// v0.23.2：会话失败状态（宿主读最近一次 turn/end 的 error 原因；与 subagents 同 5s 轮询）。
				const [sessionFailure, setSessionFailure] = useModuleSnapshot(`sessionFailure:${current ?? ""}`, null);
				const [mcp, setMcp] = useModuleSnapshot("mcp", null);
				// v0.23.0：「插件」模块快照（profile 全局数据，与 MCP 同口径）。
				const pluginsMutation = react.useRef(0);
				// v0.25.1：活动状态出现时立即刷新一次计时快照，不等 5s 轮询。
				const sessionActivityRefreshRef = react.useRef(null);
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
					node.animate(
						[{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(8px)" }],
						{ duration: HUD_PANEL_ANIM_MS, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" },
					);
					return undefined;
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
					const reservePx = panelStyle === "sidebar" ? PANEL_WIDTH + 40 : PANEL_WIDTH + HUD_PANEL_GAP + 40;
					const reserveValue = `${reservePx}px`;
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
						if (useReserve) applyReserve(conversationBody, scrollEl);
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
								if (useReserve) applyReserve(conversationBody, scrollEl);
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
					const sessionHost = document.querySelector('[data-slot="conversation.session"]');
					const sessionRoot = sessionHost?.closest("[data-phase]") ?? null;
					const conversationRoot = sessionRoot ?? scrollEl?.closest("[data-phase]") ?? null;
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
						if (useReserve) applyReserve(conversationBody, scrollEl);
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
				// v0.23.0：插件状态与 MCP 一样是 profile 全局数据：面板打开时立即拉取，之后 5s 轮询。
				// 首次拉取会触发 host 的「当天第一次更新检查」；检查未结束时 1.5s 后再取一次，
				// 让「待更新」标签尽快出现，而不是等满 5s。
				react.useEffect(() => {
					let alive = true;
					let timer = null;
					const schedule = (delay) => {
						if (!alive) return;
						if (timer !== null) window.clearTimeout(timer);
						timer = window.setTimeout(() => { timer = null; refreshPlugins(); }, delay);
					};
					const refreshPlugins = singleFlight(async () => {
						const revision = pluginsMutation.current;
						let language = "en";
						try { language = ctx.locale?.getSnapshot?.().active ?? language; } catch { /* 语言服务不可用时用英文 */ }
						try {
							const body = await call("plugins", { language });
							if (!alive || revision !== pluginsMutation.current) return;
							setPluginsState(body);
							if (body.checking === true) schedule(1500);
						} catch { /* 保留上次成功数据 */ }
					});
					refreshPlugins();
					schedule(5000);
					return () => { alive = false; if (timer !== null) window.clearTimeout(timer); };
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
					if (newSessionPage) {
						setSubagents([]);
						setPlans([]);
						setOutputs(null);
						if (moduleSessionId === "") { setGit(null); gitSnapshotKeyRef.current = ""; return undefined; }
						let alive = true;
						const pollGit = singleFlight(async () => {
							const revision = gitRevision.current;
							try {
								const body = await call("git", { sessionId: moduleSessionId, cwd: target.path ?? "" });
								// v0.22.1：内容未变不写状态——5s 轮询下大多数轮次快照完全相同。
								const snapshotKey = gitSnapshotKeyOf(body);
								if (alive && revision === gitRevision.current && snapshotKey !== gitSnapshotKeyRef.current) {
									gitSnapshotKeyRef.current = snapshotKey;
									setGit(body);
								}
								// v0.21.7（issue #3）：成功即清终态错误与失败计数
								gitSnapshotRef.current = true;
								gitFailuresRef.current = 0;
								if (alive) setGitError(null);
							} catch (error) {
								if (!alive || revision !== gitRevision.current) return;
								// v0.21.7：会话缺失（宿主重启后快照滞后/会话刚归档/代理会话未拉起）是
								// 预期内暂态——不算失败也不落错误，模块停在加载态等轮询自愈。
								// 旧宿主不带 code：按消息文本兜底识别同类暂态。
								// v0.21.8：会话缺失同样计数——宿主已用工作区路径兜底，仍缺失说明该路径不是已注册工作区。
								const missing = error?.code === "missing-session" || /找不到会话|not a live session/i.test(String(error?.message ?? ""));
								gitFailuresRef.current += 1;
								const limit = missing ? 3 : 2;
								if (gitFailuresRef.current >= limit && gitSnapshotRef.current !== true) setGitError(error);
							}
						});
						pollGit();
						const timer = window.setInterval(pollGit, 5000);
						return () => { alive = false; window.clearInterval(timer); };
					}
					if (sessionId === "") { setGit(null); gitSnapshotKeyRef.current = ""; setSubagents([]); setPlans([]); return undefined; }
					let alive = true;
					// v0.22.2：慢 git 时 5s 定时器会叠加发起请求。旧的单次请求晚到会覆盖新快照，
					// 这里与新建会话页、MCP 轮询保持一致，用 singleFlight 丢弃并发调用。
					const refreshGit = singleFlight(async () => {
						const revision = gitRevision.current;
						try {
							const body = await call("git", { sessionId, cwd: summary?.cwd ?? target.path ?? "" });
							// v0.22.1：内容未变不写状态——5s 轮询下大多数轮次快照完全相同。
							const snapshotKey = gitSnapshotKeyOf(body);
							if (alive && revision === gitRevision.current && snapshotKey !== gitSnapshotKeyRef.current) {
								gitSnapshotKeyRef.current = snapshotKey;
								setGit(body);
							}
							// v0.21.7（issue #3）：成功即清终态错误与失败计数
							gitSnapshotRef.current = true;
							gitFailuresRef.current = 0;
							if (alive) setGitError(null);
						} catch (error) {
							if (!alive || revision !== gitRevision.current) return;
							// v0.21.7：会话缺失是预期内暂态（宿主重启后快照滞后/会话刚归档），不落错误等自愈。
							// 旧宿主不带 code：按消息文本兜底识别同类暂态。
							// v0.21.8：会话缺失同样计数——宿主已用工作区路径兜底，仍缺失说明该路径不是已注册工作区。
							const missing = error?.code === "missing-session" || /找不到会话|not a live session/i.test(String(error?.message ?? ""));
							gitFailuresRef.current += 1;
							const limit = missing ? 3 : 2;
							if (gitFailuresRef.current >= limit && gitSnapshotRef.current !== true) setGitError(error);
						}
					});
					const refreshSubagents = async () => {
						try {
							const body = await call("subagents", { sessionId });
							if (alive) setSubagents(body.entries ?? []);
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
								const next = { ...manualRecord };
								let dirty = false;
								for (const path of body.missing) {
									if (typeof path !== "string" || next[path] === undefined) continue;
									delete next[path];
									dirty = true;
								}
								if (dirty) writeOutputScopeRecord(OUTPUT_MANUAL_KEY, sessionId, next);
							}
							// v0.23.0：文件在本会话被删除后又出现——清掉旧隐藏记录，之后按正常条目展示。
							if (Array.isArray(body.revived) && body.revived.length > 0) {
								const next = { ...hidden };
								let dirty = false;
								for (const path of body.revived) {
									if (typeof path !== "string" || next[path] === undefined) continue;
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
						try {
							const body = await call("session/failure", { sessionId });
							if (alive) setSessionFailure(sessionActivitySnapshotOf(body, Date.now()));
						} catch { /* 旧宿主没有该接口：保持空状态，不显示失败标签。 */ }
					});
					const polls = [refreshGit, refreshSubagents, refreshPlans, refreshSessionFailure];
					sessionActivityRefreshRef.current = refreshSessionFailure;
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
					};
				}, [sessionId, gitKey, moduleSessionId, newSessionPage]);

				// 切换会话：若面板滚动区已滚动过（不在顶层），复位滚动到顶部
				react.useEffect(() => {
					const el = bodyRef.current;
					if (el !== null && el.scrollTop > 0) el.scrollTop = 0;
				}, [sessionId]);

				/**
				 * v0.21.0：模块标题吸附态检测。
				 * 标题本身用 position:sticky 固定在滚动区顶部（会话/上下文固定区下方）；
				 * 只有真正被固定区遮住时（scrollTop > 0 且标题顶到滚动区上沿、所属 section 尚未
				 * 完全滑出）才写 data-stuck=true 并铺不透明底色，避免边栏样式下标题常驻色带。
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


				const workspaceTitle = target.workspaceTitle ?? resolveWorkspaceTitle(summary?.cwd ?? target.path, workspaceItems);
				// 当前会话的投影值（contextPressure / contextBreakdown / sessionStats / todos …）：
				// 统一取会话列表快照（客户端 sessions 服务没有 projectionValues(sessionId) 方法）。
				const projection = projectionValuesOf(summary);
				const todos = Array.isArray(projection.todos) ? projection.todos.filter((item) => item && typeof item === "object" && typeof item.content === "string") : [];
				const pressure = projection.contextPressure ?? null;
				const breakdown = projection.contextBreakdown ?? null;
				const stats = projection.sessionStats ?? null;
				const subagentActive = subagents.some((entry) => entry.activity === "running");
				const statusKey = deriveSessionStatus({
					running: summary?.running ?? false,
					pendingInteraction: pending?.kind,
					subagentActive,
					// v0.23.2：失败只在空闲时兜底展示；running/等待类状态优先级更高。
					failed: sessionFailure?.failed === true,
				});
				const statusView = sessionStatusView(statusKey);
				const statusKind = statusView.kind;
				const statusText = t(statusView.textKey);
				const sessionStatusActive = sessionStatusHasElapsed(statusKey);
				// v0.25.1：从空闲或失败进入活动状态时立即取一次回合起点；活动状态之间切换无需重复请求。
				react.useEffect(() => {
					if (!sessionStatusActive) return undefined;
					void sessionActivityRefreshRef.current?.();
					return undefined;
				}, [current, sessionStatusActive]);

				// 订阅模型目录快照，模型/推理等级切换后立即更新，无需等待会话列表或轮询。
				let modelStore;
				try { modelStore = ctx.get("modelDirectories")?.directoryFor?.(sessionId)?.store; } catch { /* 未绑定的会话无模型目录 */ }
				const modelValue = useSnapshot(modelStore, s => s, null);
				const modelSnapshot = modelStore === undefined ? null : modelValue;
				const selection = modelSnapshot?.current;
				const modelMeta = selection === null || selection === undefined ? { providerLabel: null, modelBadge: null } : {
					providerLabel: resolveProviderLabel(selection, modelSnapshot.groups ?? []) ?? selection.provider,
					modelBadge: resolveModelBadge(selection, modelSnapshot.groups ?? [], t),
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
				// 便笺/待办作用域：工作区路径优先，无 cwd 时降级为会话级隔离
				const workspaceKey = target.path ?? resolveWorkspaceKey(summary?.cwd, workspaceItems);
				const scopeProps = {
					sessionId: moduleSessionId,
					workspaceKey,
					workspaceCandidates: target.candidates,
					sendSessionId: current ?? target.sendSessionId ?? null,
				};
				const scopeKey = workspaceKey ?? moduleSessionId;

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
					const base = typeof props.cwd === "string" ? props.cwd : "";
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

				/** v0.18.7：上下文模块节点（滚动区与固定区共用同一份 props，避免两处走样）。 */
				const contextNode = () => react.createElement(ContextModule, {
					sessionId,
					pressure,
					breakdown,
					stats,
					usage: projection.tokenUsage ?? null,
					settings: contextSettings,
					running: summary?.running ?? false,
					// v0.19.2：上下文模块支持折叠（与其它模块同一份 localStorage 折叠状态）。
					fold: folds.context,
					onFoldChange: (value) => setFoldValue("context", value),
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
				const gitOnSnapshot = react.useCallback((snapshot) => {
					gitRevision.current += 1;
					gitSnapshotKeyRef.current = gitSnapshotKeyOf(snapshot);
					setGit(snapshot);
				}, [setGit]);
				const MODULE_RENDERERS = {
					// v0.21.2：context 的节点构造函数抽出，供「滚动区」与「固定区」共用；
					// 置顶时的去重由 renderOrderedModules 过滤 pinnedKey 完成（渲染器本身不判断置顶，
					// 否则固定区从同一个渲染器取节点也会拿到 null）。
					context: () => activeModules.context === false ? null : contextNode(),
					balance: () => activeModules.balance === false
						? null
						: react.createElement(BalanceModule, { balance, opencode, codex, display: usageDisp, fold: folds.usage, onFoldChange: (value) => setFoldValue("usage", value) }),
					// v0.21.2：一进会话页就渲染 Git 模块（不等快照）——快照未到时模块内展示加载态，
					// 标题行不摆分支/初始化按钮，正文说明正在加载，避免模块整块迟到。
					// 例外：没有可探测的会话（例如刚打开的空工作区新建页）时保持隐藏，避免永远转圈。
					git: () => activeModules.git === false || (git === null && moduleSessionId === "") ? null : react.createElement(MemoGitModule, {
						key: `${moduleSessionId}-${target.path ?? ""}`,
						sessionId: moduleSessionId,
						// v0.21.8：工作区路径——会话不在宿主 live 表时，宿主用它兜底解析目标工作区。
						cwd: target.path ?? summary?.cwd ?? "",
						git: git ?? null,
						// v0.21.7（issue #3）：轮询终态错误传给 GitModule，加载态让位给错误提示 + 重试
						gitError: git === null ? (gitError ?? null) : null,
						// v0.21.0：变更文件查看方式（list 列表 / tree 文件树）。
						gitView: gitSettings?.view === "tree" ? "tree" : "list",
						// v0.21.6：右键「添加至聊天」的目标输入框（与产物模块同一个来源）。
						sendSessionId: scopeProps.sendSessionId,
						fold: folds.git,
						onFoldChange: gitFoldChange,
						onGit: gitOnSnapshot,
						// v0.22.3：右键「显示」文案跟随宿主文件管理器（与工作区菜单同口径）。
						fileManager: hostDesktop.fileManager,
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
							files: outputFiles,
							limit: outputs?.limit ?? outputsSettings?.maxCount ?? 10,
							truncated: outputs?.truncated === true,
							// v0.21.0：右键「添加至聊天」的目标输入框 / 「在文件管理器中显示」的会话身份。
							sessionId,
							sendSessionId: scopeProps.sendSessionId,
							onOpen: openOutputFile,
							// v0.23.0：手动添加入口与手动条数（v0.23.2：宿主暂不可用时按设置展示入口）。
							manualAdd: manualAddOn,
							manualCount: Number.isSafeInteger(outputs?.manualCount) ? outputs.manualCount : 0,
							// v0.22.0：浮窗 / 默认应用两项按环境能力注入；能力缺失时对应菜单项不生成。
							canOpenFloat: outputsCanOpenFloat,
							canOpenNative: outputsDesktop,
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
						entries: subagents,
						byId: state?.byId ?? {},
						onOpen: openSubagent,
						// v0.23.3：悬停 @ 把子代理会话引用到当前输入框（需要目标会话 id）。
						sessionId,
						fold: folds.subagents,
						onFoldChange: (value) => setFoldValue("subagents", value),
					}),
					tasks: () => activeModules.tasks === false || todos.length === 0 ? null : react.createElement(TasksModule, {
						todos,
						fold: folds.tasks,
						onFoldChange: (value) => setFoldValue("tasks", value),
					}),
					plans: () => activeModules.plans === false || plans.length === 0 ? null : react.createElement(PlansModule, {
						sessionId,
						plans: [...plans].reverse(),
						fold: folds.plans,
						onFoldChange: (value) => setFoldValue("plans", value),
					}),
					mcp: () => activeModules.mcp === false || mcp === null ? null : react.createElement(McpModule, {
						sessionId,
						servers: mcp.servers,
						enabled: mcp.enabled,
						total: mcp.total,
						// 设置页「MCP 列表分页展示」开关与「每页最大展示MCP数」。
						paged: mcpSettings?.paged === true,
						pageSize: normalizeMcpPageSize(mcpSettings?.pageSize),
						fold: folds.mcp,
						onState: (body) => setMcp(body),
						onMutate: () => { mcpMutation.current += 1; },
						onFoldChange: (value) => setFoldValue("mcp", value),
					}),
					// v0.23.0：第三方插件模块（默认折叠，位于所有模块最下方）。
					plugins: () => activeModules.plugins === false || pluginsState === null ? null : react.createElement(PluginsModule, {
						plugins: Array.isArray(pluginsState.plugins) ? pluginsState.plugins : [],
						enabled: pluginsState.enabled,
						total: pluginsState.total,
						fold: folds.plugins,
						// 设置页「插件列表分页展示」开关与「每页最大展示插件数」。
						paged: pluginsSettings?.paged === true,
						pageSize: normalizePluginsPageSize(pluginsSettings?.pageSize),
						onState: (body) => setPluginsState(body),
						onMutate: () => { pluginsMutation.current += 1; },
						onFoldChange: (value) => setFoldValue("plugins", value),
					}),
					// 便笺/待办：key 唯一（模块间不得重复——同级重复 key 会使
					// React diff 错乱、每次重渲染累积重复模块）；key 按「工作区键」派生，
					// 同工作区切会话不重挂载（内容共享），跨工作区必重挂载（避免编辑态串数据）。
					// v0.16.0 起这两个模块可被排序，因此 key 前缀保证与其它模块不冲突。
					note: () => activeModules.note === false ? null : react.createElement(NoteModule, {
						key: `note-${scopeKey}`,
						...scopeProps,
						noteMaxCount: normalizeNoteSettings(noteSettings).maxCount,
						// v0.21.0：便笺弹窗编辑（默认关闭）。
						notePopupEdit: normalizeNoteSettings(noteSettings).popupEdit,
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
				 * 返回 null 的项（隐藏 / 无数据）直接过滤，保持既有「按需展示」语义。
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
				/** 在 Finder / 资源管理器中显示工作区目录：原生操作在宿主侧执行。 */
				const doRevealWorkspace = async () => {
					if (workspacePath === null) { toast(t("workspacePathMissing"), "error"); return; }
					try { await call("workspace/reveal", { path: workspacePath }); }
					catch (error) { toast(interpolate(t("revealFailed"), { detail: error?.message ?? String(error) }), "error"); }
				};
				const doCopyWorkspacePath = async () => { await copyWithToast(workspacePath, t("copiedWorkspacePath")); };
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
						sessionPath: summary?.cwd ?? target.path ?? null,
						sessionUpdatedAt: Number(summary?.updatedAt) || null,
						onRename: hasSessionNow ? doRenameSession : undefined,
						providerLabel: modelMeta.providerLabel,
						modelBadge: modelMeta.modelBadge,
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
						// v0.22.0：「产物」模块设置（设置弹窗草稿来源）。
						outputs: outputsSettings,
						// v0.23.1：「插件」模块设置（列表分页展示）。
						plugins: pluginsSettings,
						// v0.23.3：「MCP」模块设置（列表分页展示）。
						mcp: mcpSettings,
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

			function resolveWorkspaceTitle(cwd, items) {
				if (typeof cwd !== "string" || cwd === "" || !Array.isArray(items)) return t("workspaceFallback");
				for (const item of items) {
					if (item !== null && typeof item === "object" && typeof item.path === "string" && item.path === cwd && typeof item.title === "string" && item.title.length > 0) {
						return item.title;
					}
				}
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

			// —— 会话区水平锚点（固定面板左侧定位用）——
			/**
			 * 会话页 / 新建会话页的会话根节点：左侧面板的水平锚点基准。
			 * 与固定面板同一套选择器链；取 `[data-phase]` 根节点而不是正文容器——它不会被「让位」改写。
			 */
			function resolveConversationRoot() {
				if (typeof document === "undefined") return null;
				const sessionHost = document.querySelector('[data-slot="conversation.session"]');
				const sessionRoot = sessionHost?.closest?.("[data-phase]") ?? null;
				if (sessionRoot !== null) return sessionRoot;
				const scrollEl = document.querySelector("[data-conversation-scroll]");
				return scrollEl?.closest?.("[data-phase]") ?? null;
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
			ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "awesome-hud",
				order: 70,
				label: () => t("hudLabel"),
				locale: NS,
			}, function HudPanelRoot({ useSessionPendingInteraction, usePanelInfo }) {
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
						setOverlay(hudOverlayOpen);
						setVisible(isHudVisible());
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
					const target = typeof document === "undefined" ? null : document.querySelector("[data-phase]");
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
				}, []);
				// 浮层（窄窗口或右侧栏展开）：点击面板与入口按钮以外区域直接关闭，对齐官方会话面板。
				react.useEffect(() => {
					// v0.24.2：hudOverlayOpen 只可能在浮层资格成立时为真，因此这里只看 overlay。
					if (!overlay || typeof document === "undefined") return undefined;
					const onPointerDown = (event) => {
						const target = event.target;
						if (target instanceof Element && (target.closest(".hud-panel") !== null || target.closest(".hud-btn-float") !== null || target.closest("[data-hud-toggle]") !== null)) return;
						// v0.24.3：官方开关不在这里关浮层——让位统一交给「官方确认渲染」的观察器，
						// 否则官方没打开时 HUD 先消失，用户会两头都空。
						if (target instanceof Element && target.closest("[data-session-panel-toggle]") !== null) return;
						// 设置弹窗、便笺菜单等由 HUD 自己 portal 到 body：点它们不算「面板以外」，避免误关浮层。
						if (target instanceof Element && target.closest("[class*='hud-']") !== null) return;
						setHudOverlayOpen(false);
					};
					document.addEventListener("pointerdown", onPointerDown, true);
					return () => document.removeEventListener("pointerdown", onPointerDown, true);
				}, [overlay]);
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
