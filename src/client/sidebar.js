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
		let hudNarrowTimer = null;
		/** 通过会话插槽或滚动区定位外层会话框，避免命中编辑器自己的 data-phase。 */
		function resolveConversationRoot() {
			if (typeof document === "undefined" || typeof document.querySelector !== "function") return null;
			const sessionHost = document.querySelector('[data-slot="conversation.session"]');
			const sessionRoot = sessionHost?.closest?.("[data-phase]") ?? null;
			if (sessionRoot !== null) return sessionRoot;
			return document.querySelector("[data-conversation-scroll]")?.closest?.("[data-phase]") ?? null;
		}
		/**
		 * 窄窗口判定：用会话区（[data-phase]）宽度，取不到时退回窗口宽度；变化时广播重算可见性。
		 * v0.24.5：由宽变窄要经过一次确认再采信——右侧栏开合是 160ms 挤压/位移动画，
		 * 收起那一帧读到的仍是动画中间值（实测 888 < 1040），直接采信会让 HUD 卡在窄窗态，
		 * 侧栏关闭后即使会话区已经变宽也不再重算，表现为「HUD 不自动恢复」。
		 * 恢复方向（窄→宽）立即生效，避免多等一帧。
		 */
		function refreshHudNarrow(confirmed = false) {
			if (typeof window === "undefined") return;
			const measured = resolveConversationRoot()?.getBoundingClientRect?.()?.width;
			const width = measured > 0 ? measured : window.innerWidth;
			const next = width > 0 && width < HUD_NARROW_MAX;
			if (next === hudNarrow) {
				// 与当前状态一致：撤销待确认的窄窗（说明刚才那次只是动画中间的瞬时宽度）。
				cancelHudNarrowCheck();
				return;
			}
			if (next) {
				// 流式输出和时间线更新都会触发测量，只有计时器到期的读数可以确认进入窄窗。
				if (confirmed || typeof window.setTimeout !== "function") {
					applyHudNarrow(true);
				} else if (hudNarrowTimer === null) {
					hudNarrowTimer = window.setTimeout(() => {
						hudNarrowTimer = null;
						refreshHudNarrow(true);
					}, HUD_NARROW_CONFIRM_MS);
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
					if (hudOverlayEligible()) setHudOverlayOpen(true);
					else setHudOpen(true);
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
				if (!getOfficialPanelOpen()) {
					if (hudOverlayEligible()) setHudOverlayOpen(true);
					else setHudOpen(true);
				}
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
				if (!pendingHudOpen || !getOfficialPanelOpen()) return;
				// 第二次仍关不掉就补一次 Esc：官方浮层支持键盘退场。
				if (attempt >= 1 && typeof document !== "undefined" && typeof KeyboardEvent === "function") {
					// 重新留出完整的退场窗口，等待官方动画结束后再接管。
					schedulePendingHudOpen();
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
				// 官方浮层可能已因 pointerdown 开始退场，此时再点开关会把它重新打开。
				if (getOfficialPanelOpen()) {
					if (pendingHudOpen) return;
					schedulePendingHudOpen();
					const panel = visibleOfficialSessionPanel();
					if (panel && panel.getAttribute("data-session-panel-motion") !== "exit") closeOfficialPanel();
					retryOfficialClose();
					return;
				}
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
				pendingHudOpen = false;
				if (pendingHudOpenTimer !== null) window.clearTimeout(pendingHudOpenTimer);
				pendingHudOpenTimer = null;
				document.removeEventListener("click", onClickCapture, true);
				cancelOfficialOpenCheck();
				if (syncTimer !== null) { window.clearTimeout(syncTimer); syncTimer = null; }
				if (settleTimer !== null) { window.clearTimeout(settleTimer); settleTimer = null; }
				if (verifyTimer !== null) { window.clearTimeout(verifyTimer); verifyTimer = null; }
			};
		}
