			// —— v0.18.2：设置项控件 ——
			// 右栏的启停项改用 DSH 官方 Switch（36×20 轨道 + 16px 圆点，开=brand-primary /
			// 关=border-l3），「左侧/右侧」用官方 SegmentedControl；两者都来自客户端 seed 模块
			// @deepseek-ai/dsh-client-ui-primitives，缺失时回退到同几何、同 token 的本地实现。
			function officialControl(name) {
				return officialIcon(name);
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
					key: props.key, anchor,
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
			function useHoverCardLayout(ref, folded) {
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
						const panel = el.closest?.(".hud-panel") ?? document.querySelector(".hud-panel");
						if (panel === null || panel === undefined || typeof panel.getBoundingClientRect !== "function") return;
						panelNode = panel;
						// 子智能体列表左右有内边距，官方悬停锚点是行外层的 span。
						const anchor = el.classList?.contains("hud-activity-list") ? el.firstElementChild : el;
						if (!anchor) return;
						const next = hudHoverCardLayout(getPanelSide(), anchor.getBoundingClientRect(), panel.getBoundingClientRect());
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
				}, [folded]);
				return layout;
			}
			/**
			 * v0.28.0：悬停框中带文件夹图标的路径行（会话、产物、变更等模块共用）。
			 * 文件夹图标固定 16px 并与首行路径文字对齐；长路径在文字列内折行，不跑到图标下方。
			 * @param {string} path 要展示的路径文本。
			 * @returns 使用 .hud-hovercard-path-row 的路径行节点。
			 */
			function hudHoverCardPath(path) {
				return react.createElement("div", { className: "hud-hovercard-path-row" },
					react.createElement("span", { className: "hud-hovercard-leading-icon", "aria-hidden": "true" }, folderIcon()),
					react.createElement("span", { className: "hud-hovercard-path" }, path));
			}
			/**
			 * v0.25.1：计划、产物、变更文件与文件夹共用的悬停信息卡内容。
			 * 标题、绝对路径、时间、状态分块渲染为独立行（行数由传入信息决定）。
			 * v0.28.0：path 左侧统一带官方文件夹图标；传入 icon 时为标题加上模块图标（如待办）。
			 * @param {{title:string,path?:string,timeText?:string,statuses?:Array<{label:string,kind:string}>,icon?:string}} info
			 * @returns 使用名称悬停框同一套 .hud-hovercard 排版的内容节点。
			 */
			function hudHoverCardContent(info) {
				const title = info?.title ?? "";
				const path = typeof info?.path === "string" ? info.path : "";
				const timeText = typeof info?.timeText === "string" ? info.timeText : "";
				const statuses = Array.isArray(info?.statuses) ? info.statuses : [];
				const iconName = typeof info?.icon === "string" && info.icon !== "" ? info.icon : null;
				return react.createElement("div", { className: "hud-hovercard" },
					iconName === null
						? react.createElement("div", { className: "hud-hovercard-title" }, title)
						: react.createElement("div", { className: "hud-hovercard-title hud-hovercard-title-row" },
							react.createElement("span", { className: "hud-hovercard-leading-icon", "aria-hidden": "true" },
								react.createElement(Icon, { name: iconName, size: 16 })),
							react.createElement("span", { className: "hud-hovercard-title-text" }, title)),
					path === "" ? null : hudHoverCardPath(path),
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
			/** 所有更多按钮共用官方的 16px SVG。 */
			function moreIcon() {
				return react.createElement(Icon, { name: "more" });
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

			/**
			 * 菜单宽度：至少 180px，随触发器宽度与最长选项文字增长并封顶 320px（官方 Menu 的 min/max 规则）。
			 * labelWidth 为按触发器字体实测的最长选项文字宽度；为 0 时只按触发器宽度计算。
			 */
			function hudSelectMenuWidth(triggerWidth, labelWidth) {
				const width = Number(triggerWidth) || 0;
				const target = width > 0 ? width : HUD_SELECT_WIDTH_MIN;
				// 按最长选项文字撑开菜单，避免英文等较长文案被省略号截断；
				// 预留：菜单左右内边距 4×2 + 条目左右内边距 8×2 + 标签与对勾间距 6 + 对勾 14 + 2px 取整余量。
				const measured = Number(labelWidth) || 0;
				const needed = measured > 0 ? Math.ceil(measured) + HUD_SELECT_PADDING * 2 + 8 * 2 + 6 + 14 + 2 : 0;
				return Math.max(HUD_SELECT_WIDTH_MIN, Math.min(HUD_SELECT_WIDTH_MAX, Math.round(Math.max(target, needed))));
			}

			/**
			 * 按触发器实际字体测量下拉选项文字的最大宽度，用于把菜单撑到完整展示最长选项。
			 * 无 DOM / Canvas 环境（旧宿主或测试）返回 0，退回只按触发器宽度计算。
			 * @param labels 选项文字数组。
			 * @param node 触发器节点，用于读取计算后的字体。
			 * @returns 最长选项文字的像素宽度；无法测量时返回 0。
			 */
			function measureSelectLabelWidth(labels, node) {
				try {
					if (typeof document === "undefined" || typeof document.createElement !== "function") return 0;
					const canvas = document.createElement("canvas");
					const ctx = canvas !== null && canvas !== undefined && typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
					if (ctx === null || ctx === undefined) return 0;
					let font = "";
					const view = globalThis;
					if (typeof view.getComputedStyle === "function" && node !== null && node !== undefined) {
						const style = view.getComputedStyle(node);
						if (style) font = `${style.fontStyle || "normal"} ${style.fontWeight || "400"} ${style.fontSize || "13px"} ${style.fontFamily || "sans-serif"}`;
					}
					ctx.font = font || "13px sans-serif";
					let max = 0;
					for (const label of Array.isArray(labels) ? labels : []) {
						const width = ctx.measureText(String(label ?? "")).width;
						if (Number.isFinite(width) && width > max) max = width;
					}
					return max;
				} catch {
					return 0;
				}
			}

			/**
			 * 下拉菜单沿触发器边缘对齐，间距 4px；
			 * 底部放不下时翻到触发器上方，四周留 8px 并夹取到视口内。
			 * 纯函数，便于在无 DOM 的测试环境断言。
			 * @param rect 触发器矩形（可为 null）。
			 * @param optionCount 选项数量（用于估算高度）。
			 * @param menuWidth 菜单宽度。
			 * @param align 菜单与触发器对齐的边缘。
			 * @returns {{ left: number, top: number, width: number, height: number }}
			 */
			function selectMenuPlacement(rect, optionCount, menuWidth, align = "end") {
				const { width: viewportWidth, height: viewportHeight } = viewportSize();
				const width = Number.isFinite(menuWidth) && menuWidth > 0 ? menuWidth : HUD_SELECT_WIDTH_MIN;
				const height = HUD_SELECT_PADDING * 2 + Math.max(1, Number(optionCount) || 0) * HUD_SELECT_ITEM_HEIGHT;
				const anchor = rect !== null && rect !== undefined ? rect : null;
				let left = anchor === null ? HUD_MENU_MARGIN : align === "start" ? anchor.left : anchor.right - width;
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
			 * @param props options / label，按用途传入 value 与 onChange，或传入 onAction。
			 */
			function HudSelect(props) {
				const options = (Array.isArray(props.options) ? props.options : []).map((option) => ({
					value: String(option.value),
					label: String(option.label ?? option.value),
					disabled: option.disabled === true,
				}));
				// 操作菜单沿用「恢复默认」样式，每次选中即执行。
				const actionMenu = typeof props.onAction === "function";
				const current = actionMenu ? null : options.find((option) => option.value === props.value) ?? null;
				const currentLabel = actionMenu ? props.label : current?.label ?? "";
				const [open, setOpen] = react.useState(false);
				const [anchorRect, setAnchorRect] = react.useState(null);
				// 按选项文字实测的宽度，用于把菜单撑开完整展示最长选项（未测到时为 0）。
				const [labelWidth, setLabelWidth] = react.useState(0);
				const rootRef = react.useRef(null);
				const triggerRef = react.useRef(null);
				const menuRef = react.useRef(null);
				const itemRefs = react.useRef([]);
				const choose = (next) => {
					setOpen(false);
					triggerRef.current?.focus?.();
					if (actionMenu) props.onAction(next);
					else if (next !== props.value) props.onChange?.(next);
				};
				/** 打开菜单：记录触发器矩形用于右对齐定位；已打开时再次点击为收起。 */
				const openMenu = (event) => {
					if (open || props.disabled === true) { setOpen(false); return; }
					const node = triggerRef.current ?? event?.currentTarget ?? null;
					const box = node !== null && node !== undefined && typeof node.getBoundingClientRect === "function" ? node.getBoundingClientRect() : null;
					setAnchorRect(box === null ? null : { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width });
					// 打开时按触发器实际字体测量最长选项文字，让菜单宽度足以完整展示。
					if (!actionMenu) setLabelWidth(measureSelectLabelWidth(options.map((option) => option.label), node));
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
						triggerRef.current?.focus?.();
					};
					globalThis.addEventListener?.("keydown", onKeyDown, true);
					return () => globalThis.removeEventListener?.("keydown", onKeyDown, true);
				}, [open, actionMenu]);
				// 菜单打开期间，内容可能被同工作区的其他编辑器清空。
				react.useEffect(() => {
					if (open && props.disabled === true) setOpen(false);
				}, [open, props.disabled]);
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
					const onResize = () => {
						if (menuRef.current?.contains?.(document.activeElement)) triggerRef.current?.focus?.();
						setOpen(false);
					};
					const onScroll = (event) => {
						if (menuRef.current?.contains?.(event?.target) === true) return;
						onResize();
					};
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
					const selectedIndex = options.findIndex((option) => option.value === current?.value && option.disabled !== true);
					const firstEnabled = options.findIndex((option) => option.disabled !== true);
					const target = selectedIndex >= 0 ? selectedIndex : firstEnabled;
					if (target >= 0) items[target]?.focus?.();
				}, [open]);
				const trigger = react.createElement("button", {
					ref: triggerRef,
					type: "button",
					className: actionMenu ? "hud-settings-btn" : "hud-select-trigger",
					"data-kind": actionMenu ? "reset" : undefined,
					disabled: props.disabled === true,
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
				}, actionMenu ? currentLabel : react.createElement(react.Fragment, null,
					react.createElement("span", { className: "hud-select-label" }, currentLabel),
					react.createElement(HudSelectGlyph, { kind: "chevron", size: 14, className: "hud-select-chevron" })));
				const menuWidth = actionMenu ? RESET_MENU_WIDTH : hudSelectMenuWidth(anchorRect?.width ?? 0, labelWidth);
				const placement = selectMenuPlacement(anchorRect, options.length, menuWidth, actionMenu ? "start" : "end");
				const moveFocus = (event) => {
					if (isImeComposing(event)) return;
					// Tab 把焦点交给下一个控件，同时收起菜单（不拦截默认的 Tab 行为）。
					if (event.key === "Tab") { triggerRef.current?.focus?.(); setOpen(false); return; }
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
					className: actionMenu ? "hud-git-menu hud-context-menu" : "hud-select-menu",
					role: "menu",
					"aria-label": props.label,
					style: { left: placement.left, top: placement.top, width: placement.width, maxWidth: "calc(100vw - 16px)" },
					onKeyDown: moveFocus,
				}, options.map((option, index) => react.createElement("button", {
					key: option.value,
					ref: (node) => { itemRefs.current[index] = node ?? null; },
					type: "button",
					role: actionMenu ? "menuitem" : "menuitemradio",
					"aria-checked": actionMenu ? undefined : option.value === current?.value,
					"data-selected": option.value === current?.value,
					className: actionMenu ? "hud-git-menu-item" : "hud-select-item",
					disabled: option.disabled,
					// 极端窄屏下仍被省略号截断时，悬停可查看完整文案。
					title: option.label,
					onClick: () => { if (!option.disabled && props.disabled !== true) choose(option.value); },
				},
					react.createElement("span", { className: actionMenu ? "hud-menu-label" : "hud-select-item-label" }, option.label),
					option.value === current?.value ? react.createElement(HudSelectGlyph, { kind: "check", size: 14, className: "hud-select-check" }) : null))) : null;
				return react.createElement("span", { ref: rootRef, className: props.className ? `hud-select ${props.className}` : "hud-select" },
					trigger,
					menu === null ? null : react_dom.createPortal(menu, document.body));
			}

			/**
			 * 右栏设置行：左侧「名称 + 说明」，右侧控件；说明文字同时是置灰原因。
			 * @param props 行配置：label / hint / icon / disabled / wrap / children（控件）。
			 */
			function SettingRow(props) {
				const hint = props.hint;
				return react.createElement("div", {
					className: "hud-setting-row",
					"data-disabled": props.disabled === true,
					"data-control-flow": props.wrap === true ? "wrap" : undefined,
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
				{ key: "panel", title: "guidePanelTitle", summary: "guidePanelSummary", groups: [
					// v0.21.2：面板本体 / 启停按钮 / 设置页三个小标题。
					{ key: "panel", title: "guidePanelGroupPanel", items: ["guidePanelSide", "guidePanelStyle", "guidePanelMemory", "guidePanelSidebar", "guidePanelChatTab", "guidePanelOverlay", "guidePanelMore", "guidePanelHover", "guideOfficialPanel", "guidePanelNewSession", "guidePanelFold", "guidePanelPin"] },
					{ key: "toggle", title: "guidePanelGroupToggle", items: ["guidePanelEntry", "guidePanelEntryNew"] },
					{ key: "settings", title: "guidePanelGroupSettings", items: ["guidePanelSettingsEntry", "guidePanelSettingsLayout", "guidePanelSettingsPin", "guidePanelSettingsCards", "guidePanelSettingsSave", "guidePanelSettingsLocked", "guidePanelSettingsChangelog", "guidePanelSettingsDisabled", "guidePanelNoSelect"] },
				] },
				{ key: "session", title: "guideSessionTitle", summary: "guideSessionSummary", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideSessionShowNames", "guideSessionShowModel", "guideSessionShowTeam", "guideSessionWorktree", "guideSessionWorkspaceMenu", "guideSessionPaths", "guideSessionSessionMenu", "guideSessionRename", "guideSessionNewPage"] },
				] },
				{ key: "context", title: "guideContextTitle", summary: "guideContextSummary", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideContextShowBar", "guideContextShowRatio", "guideContextShowLines", "guideContextBreakdown", "guideContextActivity", "guideContextHoverBar", "guideContextHoverLines", "guideContextHoverPanel", "guideContextCompress", "guideContextFoldedBar"] },
					{ key: "handoff", title: "guideGroupHandoff", items: ["guideContextHandoff", "guideContextHandoffGuide", "guideContextReadHandoff", "guideContextHandoffList", "guideContextHandoffDraft", "guideContextHandoffPrompt"] },
				] },
				{ key: "usage", title: "guideUsageTitle", summary: "guideUsageSummary", groups: [
					// 末两行是固定附录：两个关联插件的仓库地址（点击打开）。
					{ key: "module", title: "guideGroupModule", links: "usage", items: ["guideUsageShowDeepseek", "guideUsageShowOpencode", "guideUsageShowCodex", "guideUsageClick", "guideUsageFolded", "guideUsagePlugins"] },
				] },
				{ key: "outputs", title: "guideOutputsTitle", summary: "guideOutputsSummary", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideOutputsShowList", "guideOutputsShowOrder", "guideOutputsManualAdd", "guideOutputsManualRules", "guideOutputsManualError", "guideOutputsRemove", "guideOutputsHover", "guideOutputsOpen", "guideOutputsHoverActions", "guideOutputsScope", "guideOutputsMenu", "guideOutputsAddToChat"] },
				] },
				{ key: "git", title: "guideGitTitle", summary: "guideGitSummary", groups: [
					// v0.21.1：未跟踪文件状态字母 U、右键加入 .gitignore、无暂存也能打开 commit 弹窗。
					{ key: "module", title: "guideGroupModule", items: ["guideGitShowBranch", "guideGitBranch", "guideGitBranchDelete", "guideGitWorktreeMerge", "guideGitInit", "guideGitShowFiles", "guideGitLocalChanges", "guideGitLocalChangesPlugin", "guideGitHoverChat", "guideGitIgnore", "guideGitDiff", "guideGitRevert"] },
					{ key: "graph", title: "guideGitGroupGraph", items: ["guideGitGraph", "guideGitGraphMenu", "guideGitMergeBranch", "guideGitMergeConflict", "guideGitGraphMore", "guideGitGraphLocate"] },
					{ key: "commit", title: "guideGitGroupCommit", items: ["guideGitCommit", "guideGitCommitEmpty", "guideGitPrompt"] },
				] },
				{ key: "tasks", title: "guideTasksTitle", summary: "guideTasksSummary", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideTasksSource", "guideTasksProgress", "guideTasksShowList", "guideTasksShowCount", "guideTasksDone", "guideTasksLive", "guideTasksOnly"] },
				] },
				{ key: "sidechat", title: "guideSidechatTitle", summary: "guideSidechatSummary", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideSidechatShowList", "guideSidechatShowState", "guideSidechatHover", "guideSidechatOpen", "guideSidechatOnly"] },
				] },
				{ key: "subagents", title: "guideSubagentsTitle", summary: "guideSubagentsSummary", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideSubagentsShowList", "guideSubagentsShowState", "guideSubagentsHover", "guideSubagentsOpen", "guideSubagentsAddToInput", "guideSubagentsOnly"] },
				] },
				{ key: "plans", title: "guidePlansTitle", summary: "guidePlansSummary", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guidePlansShowList", "guidePlansFold", "guidePlansOnly", "guidePlansHover"] },
					{ key: "page", title: "guidePlansGroupPage", items: ["guidePlansOpen", "guidePlansDestination", "guidePlansMarkdown", "guidePlansQuote"] },
				] },
				{ key: "note", title: "guideNoteTitle", summary: "guideNoteSummary", groups: [
					// 便笺列表与编辑操作分别放在对应小标题下。
					{ key: "module", title: "guideGroupModule", items: ["guideNoteShowShared", "guideNoteShowCount", "guideNoteLimit", "guideNoteList", "guideNoteDrag", "guideNoteCreateFromChat", "guideNoteAdd", "guideNoteQuote", "guideNoteDeleteAll", "guideNoteImportEnabled"] },
					{ key: "edit", title: "guideNoteGroupEdit", items: ["guideNoteEdit", "guideNoteTitleLabel", "guideNoteFindReplace", "guideNoteImages", "guideNoteImage", "guideNoteResize", "guideNoteImport", "guideNoteSend", "guideNoteSwitch", "guideNoteClear"] },
				] },
				{ key: "todo", title: "guideTodoTitle", summary: "guideTodoSummary", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideTodoShowShared", "guideTodoShowCount", "guideTodoCheck", "guideTodoEdit", "guideTodoHover", "guideTodoDrag", "guideTodoClear"] },
				] },
				{ key: "mcp", title: "guideMcpTitle", summary: "guideMcpSummary", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guideMcpShowList", "guideMcpToggle", "guideMcpScope", "guideMcpConnectors", "guideMcpBack"] },
				] },
				{ key: "plugins", title: "guidePluginsTitle", summary: "guidePluginsSummary", groups: [
					{ key: "module", title: "guideGroupModule", items: ["guidePluginsShowList", "guidePluginsIcon", "guidePluginsState", "guidePluginsOrder", "guidePluginsUpdate", "guidePluginsPending", "guidePluginsAbnormal", "guidePluginsToggle", "guidePluginsOpen", "guidePluginsScope"] },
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
			 *   ① 固定分组，顺序固定，只写非空分类：
			 *      changelogGroupFeature（新增功能）→ changelogGroupExperience（体验优化）
			 *      → changelogGroupUi（UI调整）→ changelogGroupChange（功能变更）
			 *      → changelogGroupFix（问题修复）→ changelogGroupOther（其他调整）；
			 *   ② 每条要点写清「改了什么、影响谁」，不过度精简也不冗长：
			 *      中文每句 ≤40 字、英文每句 ≤30 词，单条最多 2 句，仍以句号收尾；
			 *   ③ 仍禁用分号与括号、禁用英文 should/may/might/could/would 与中文「建议」，不写实现细节；
			 *   ④ 当前版本的内容必须基于「本版本整体功能」与「上一个版本整体功能」的对比来写，只展示
			 *      本版本相对上一个版本新增、调整、移除或修复的最终功能；同一功能在本版本内的多次改动
			 *      合并为最终状态描述，已撤销或被覆盖的中间状态不保留。
			 * 前三条由 test/changelog-ste.test.mjs 分别校验，第④条在文案评审时把关。
			 */
			// v0.21.10：产物模块扩展名白名单调整；首条为当前版本。
			// v0.22.1：Git 性能修复与轮询静默。
			// v0.25.0：把原 v0.24.3 未发布的条目与本次 MCP 连接器改动合并为同一个版本（首条必须紧跟数组起点）。
/* @include changelog */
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
			function useOverlayDismiss(onClose, manageFocus = false) {
				const dialogRef = react.useRef(null);
				react.useEffect?.(() => {
					const dialog = dialogRef.current;
					if (!manageFocus || !dialog) return;
					const previous = document.activeElement;
					(dialog.querySelector('[data-autofocus]:not(:disabled)') ?? dialog.querySelector('[data-kind="cancel"]:not(:disabled)') ?? dialog).focus();
					return () => { if (previous?.isConnected) previous.focus(); };
				}, [manageFocus]);
				const armedRef = react.useRef(false);
				return {
					...(manageFocus ? {
						ref: dialogRef,
						tabIndex: -1,
						onKeyDown: event => {
							if (isImeComposing(event)) return;
							if (event.key === "Escape") {
								event.stopPropagation();
								onClose?.();
							} else if (event.key === "Tab") {
								const buttons = Array.from(dialogRef.current?.querySelectorAll("button:not(:disabled), textarea:not(:disabled), input:not(:disabled), select:not(:disabled)") ?? []);
								const index = buttons.indexOf(document.activeElement);
								if (index < 0 || (event.shiftKey ? index === 0 : index === buttons.length - 1)) {
									event.preventDefault();
									buttons.at(event.shiftKey ? -1 : 0)?.focus();
								}
							}
						},
					} : {}),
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
			 * v0.27.11：提示词配置二级页面（在当前 HUD 设置弹窗内覆盖显示）。
			 * 左上角返回按钮回到 HUD 设置页；支持恢复默认与保存，独立于设置页的恢复默认 / 保存设置。
			 */
			function promptPageLanguage() {
				try {
					const active = ctx.locale?.getSnapshot?.().active;
					return typeof active === "string" && active !== "" ? active : "zh-CN";
				} catch { return "zh-CN"; }
			}
			function PromptEditorPage(props) {
				const target = props.target === "read" ? "read" : props.target === "commit" ? "commit" : "handoff";
				const [loaded, setLoaded] = react.useState(null);
				const [draft, setDraft] = react.useState("");
				const [saving, setSaving] = react.useState(false);
				const [error, setError] = react.useState(null);
				const titleKey = target === "handoff" ? "promptHandoffTitle" : target === "commit" ? "gitPromptTitle" : "promptReadHandoffTitle";
				const hintKey = target === "handoff" ? "promptHandoffHint" : target === "commit" ? "gitPromptHint" : "promptReadHandoffHint";
				const customOf = (body) => normalizePromptSetting(target === "commit" ? body?.custom : target === "handoff" ? body?.handoffPrompt : body?.handoffReadPrompt);
				// v0.28.1：提示词入口从 commit 弹窗迁到 HUD 设置 Git 卡片，commit 目标读写 git/prompt。
				react.useEffect(() => {
					let alive = true;
					const request = target === "commit" ? call("git/prompt", {}) : call("handoff/prompt", { language: promptPageLanguage() });
					request.then((body) => {
						if (!alive) return;
						const fallbackDefault = target === "read" ? t("handoffReadPrompt") : (typeof body?.default === "string" ? body.default : "");
						const custom = customOf(body);
						setLoaded({
							defaultPrompt: fallbackDefault,
							custom,
							handoffPrompt: normalizePromptSetting(body?.handoffPrompt),
							handoffReadPrompt: normalizePromptSetting(body?.handoffReadPrompt),
							persistent: body?.persistent !== false,
						});
						setDraft(custom === "" ? fallbackDefault : custom);
					}).catch((loadError) => {
						if (alive) setError(interpolate(t("promptLoadFailed"), { detail: loadError?.message ?? String(loadError) }));
					});
					return () => { alive = false; };
				}, [target]);
				/** 保存提示词或恢复默认；空内容按默认处理。exit 为 true 时成功后执行 afterExit 或返回设置页。 */
				const persistPrompt = async (value, exit, afterExit = null) => {
					if (saving || loaded === null) return;
					const normalized = normalizePromptSetting(value);
					const defaultNormalized = normalizePromptSetting(loaded.defaultPrompt);
					const next = normalized === "" || normalized === defaultNormalized ? "" : normalized;
					setSaving(true);
					setError(null);
					try {
						const body = await (target === "commit"
							? call("git/prompt", { prompt: next })
							: call("handoff/prompt", { target, prompt: next, language: promptPageLanguage() }));
						if (target === "commit") {
							const custom = normalizePromptSetting(body?.custom);
							const nextDefault = typeof body?.default === "string" ? body.default : loaded.defaultPrompt;
							setLoaded({ defaultPrompt: nextDefault, custom, handoffPrompt: "", handoffReadPrompt: "", persistent: body?.persistent !== false });
							setDraft(custom === "" ? nextDefault : custom);
						} else {
							if (typeof applyHandoffPromptSettings === "function") applyHandoffPromptSettings(body);
							const handoffPrompt = normalizePromptSetting(body?.handoffPrompt);
							const handoffReadPrompt = normalizePromptSetting(body?.handoffReadPrompt);
							const nextDefault = target === "handoff" && typeof body?.default === "string" ? body.default : loaded.defaultPrompt;
							const nextCustom = target === "handoff" ? handoffPrompt : handoffReadPrompt;
							setLoaded({ defaultPrompt: nextDefault, custom: nextCustom, handoffPrompt, handoffReadPrompt, persistent: body?.persistent !== false });
							setDraft(nextCustom === "" ? nextDefault : nextCustom);
						}
						toast(next === "" ? t("promptRestored") : t("promptSaved"), "success");
						if (exit) (afterExit ?? props.onBack)?.();
					} catch (saveError) {
						setError(interpolate(t("promptSaveFailed"), { detail: saveError?.message ?? String(saveError) }));
					} finally {
						setSaving(false);
					}
				};
				/** 返回或关闭二级页面；输入框为空时恢复默认提示词后再退出。 */
				const handleExit = (afterExit) => {
					if (saving) return;
					if (loaded !== null && normalizePromptSetting(draft) === "") {
						void persistPrompt("", true, afterExit);
						return;
					}
					afterExit?.();
				};
				const handleBack = () => { handleExit(() => props.onBack?.()); };
				react.useEffect(() => {
					if (typeof document === "undefined" || typeof document.addEventListener !== "function") return undefined;
					const onKeyDown = (event) => {
						if (isImeComposing(event)) return;
						if (event.key !== "Escape") return;
						event.preventDefault();
						handleBack();
					};
					document.addEventListener("keydown", onKeyDown, true);
					return () => document.removeEventListener("keydown", onKeyDown, true);
				}, [draft, loaded, saving]);
				const backIcon = react.createElement("svg", { width: 15, height: 15, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
					react.createElement("path", { d: "M9.75 3.5 5.25 8l4.5 4.5", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" }));
				return react.createElement("div", { className: "hud-settings-prompt-page", role: "tabpanel", "data-prompt-target": target },
					react.createElement("div", { className: "hud-modal-head hud-settings-prompt-head" },
						react.createElement("button", {
							type: "button",
							className: "hud-settings-prompt-back",
							"aria-label": t("promptBack"),
							title: t("promptBack"),
							onClick: handleBack,
						}, backIcon),
						react.createElement("div", { className: "hud-settings-prompt-heading" },
							react.createElement("span", { className: "hud-settings-prompt-title" }, t(titleKey)),
							// v0.29.0：当前已保存的提示词为自定义内容时，在标题旁显示「已自定义」。
							loaded !== null && loaded.custom !== "" ? react.createElement("span", { className: "hud-settings-prompt-badge", "data-kind": "custom" }, t("gitPromptCustom")) : null),
						react.createElement("button", { type: "button", className: "hud-modal-close", onClick: () => handleExit(() => props.onClose?.()) }, t("closeModal"))),
					react.createElement("div", { className: "hud-settings-prompt-body" },
						react.createElement("p", { className: "hud-settings-prompt-hint" }, t(hintKey)),
						loaded !== null && loaded.persistent === false ? react.createElement("div", { className: "hud-settings-prompt-note", "data-kind": "warn" }, t("promptNotPersistent")) : null,
						error === null ? null : react.createElement("div", { className: "hud-settings-prompt-note", "data-kind": "error", role: "alert" }, error),
						react.createElement("textarea", {
							...IME_INPUT_PROPS,
							className: "hud-settings-prompt-input",
							rows: 16,
							value: draft,
							disabled: loaded === null || saving,
							placeholder: loaded === null ? t("promptLoading") : "",
							"aria-label": t(titleKey),
							onChange: (event) => setDraft(event.target.value),
						})),
					react.createElement("div", { className: "hud-settings-footer hud-settings-prompt-footer" },
						react.createElement("button", {
							type: "button",
							className: "hud-settings-btn",
							"data-kind": "reset",
							disabled: loaded === null || saving || loaded.custom === "",
							onClick: () => { void persistPrompt("", false); },
						}, t("promptRestore")),
						react.createElement("button", {
							type: "button",
							className: "hud-settings-btn",
							"data-kind": "confirm",
							disabled: loaded === null || saving,
							onClick: () => { void persistPrompt(draft, true); },
						}, t("promptSave"))));
			}

			/** v0.28.1：把模型目录快照拍平成提交信息生成可选的模型与思考等级选项。 */
			function commitAiModelChoices(snapshot) {
				const groups = Array.isArray(snapshot?.groups) ? snapshot.groups : [];
				const choices = [];
				const seen = new Set();
				for (const group of groups) {
					if (group === null || typeof group !== "object" || typeof group.id !== "string" || group.id === "" || !Array.isArray(group.models)) continue;
					const providerName = typeof group.name === "string" && group.name !== "" ? group.name : group.id;
					for (const model of group.models) {
						if (model === null || typeof model !== "object" || typeof model.id !== "string" || model.id === "") continue;
						const value = JSON.stringify([group.id, model.id]);
						if (seen.has(value)) continue;
						seen.add(value);
						const modelName = typeof model.name === "string" && model.name !== "" ? model.name : model.id;
						const efforts = Array.isArray(model.reasoning?.efforts)
							? model.reasoning.efforts.filter((effort) => effort !== null && typeof effort === "object" && typeof effort.id === "string" && effort.id !== "")
								.map((effort) => ({ value: effort.id, label: typeof effort.name === "string" && effort.name !== "" ? effort.name : effort.id }))
							: [];
						choices.push({ value, label: modelName + " · " + providerName, provider: group.id, model: model.id, efforts });
					}
				}
				return choices;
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
				// 「计划清单」模块设置草稿（点击计划清单时的默认展示位置）。
				const [plansDraft, setPlansDraft] = react.useState(() => normalizePlansSettings(props.plans));
				// v0.22.0：「产物」模块设置草稿（最大展示数量 + 监控文件格式）。
				const [outputsDraft, setOutputsDraft] = react.useState(() => normalizeOutputSettings(props.outputs));
				// v0.21.2：置顶模块草稿（空字符串 = 未置顶；同时只允许一个）。
				const [pinnedDraft, setPinnedDraft] = react.useState(() => normalizePinned(props.pinned));
				// 置顶前的下标：只在「本次打开后置顶」时有值——取消置顶时据此把卡片放回原位；
				// 已保存过的置顶没有基线，取消后停在首位（随后可自由拖动）。
				const pinBaselineRef = react.useRef(null);
				// v0.18.5：弹窗顶部两个标签——「HUD 设置」与「使用说明」；每次打开都从设置页开始。
				const [tab, setTab] = react.useState("settings");
				// v0.21.0：「恢复默认设置」三项菜单的锚点（null = 菜单关闭）；坐标取自鼠标位置。
				const [resetMenu, setResetMenu] = react.useState(null);
				// v0.27.11：提示词配置二级页面（"handoff" / "read" / "commit" / null）；打开时覆盖显示在同一弹窗内。
				const [promptEditor, setPromptEditor] = react.useState(null);
				// v0.29.0：Git 卡片内的提交信息生成模型与思考等级改为设置页草稿，随「保存设置」落盘。
				let commitModelStore;
				try { commitModelStore = ctx.get("modelDirectories")?.directoryFor?.(props.sessionId || "")?.store; } catch { commitModelStore = undefined; }
				const commitModelSnapshot = useSnapshot(commitModelStore, (value) => value, null);
				const [commitAiDraft, setCommitAiDraft] = react.useState(() => normalizeCommitAiSettings(props.commitAi));
				// v0.20.0：记录本次打开设置页时的草稿；「保存设置」仅在本次打开后确实改过东西时可点。
				const initialRef = react.useRef({
					modules: { ...draft },
					usage: { ...usageDraft },
					order: [...orderDraft],
					context: { ...contextDraft },
					panel: { ...panelDraft },
					note: { ...noteDraft },
					git: { ...gitDraft },
					// 「计划清单」打开方式也参与「本次是否改过草稿」。
					plans: normalizePlansSettings(plansDraft),
					// v0.22.0：「产物」上限与格式也要参与「本次是否改过草稿」；v0.23.0：手动添加开关。
					outputs: normalizeOutputSettings(outputsDraft),
					// v0.29.0：提交信息生成模型与思考等级同样以打开时快照判断草稿是否改动。
					commitAi: normalizeCommitAiSettings(commitAiDraft),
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
				const featuresDefault = isDefaultFeatureSettings(usageDraft, contextDraft, panelDraft, noteDraft, gitDraft, outputsDraft, plansDraft, commitAiDraft);
				// 「恢复默认设置」仅在左右两栏全部与默认一致时置灰（合成判定与旧行为等价）。
				const dirty = !isDefaultDraft(draft, usageDraft, orderDraft, contextDraft, panelDraft, noteDraft, gitDraft, outputsDraft, keys, plansDraft, commitAiDraft) || pinnedDraft !== "";
				// 「保存设置」仅在本次打开后改过草稿时激活（与「恢复默认」的默认值判定不同）。
				const edited = !sameSettingsDraft(initialRef.current, {
					modules: draft, usage: usageDraft, order: orderDraft, context: contextDraft, panel: panelDraft, note: noteDraft, git: gitDraft, outputs: outputsDraft, pinned: pinnedDraft,
					plans: plansDraft, commitAi: commitAiDraft,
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
					props.onConfirm(draft, usageDraft, savedOrder, contextDraft, panelDraft, noteDraft, gitDraft, pinnedKey, normalizeOutputSettings(outputsDraft), normalizePlansSettings(plansDraft), normalizeCommitAiSettings(commitAiDraft));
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
					// 「计划清单」打开方式回到默认浮窗。
					setPlansDraft(defaultPlansSettings());
					// v0.22.0：「产物」上限与监控格式同样回到默认。
					setOutputsDraft(defaultOutputSettings());
					// v0.29.0：提交信息生成模型与思考等级回到默认 DeepSeek API / V4.1 Flash / low。
					setCommitAiDraft(defaultCommitAiSettings());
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
				 * 恢复右栏设置：HUD 面板通用设置 + 各模块功能设置。
				 */
				const resetFeatureSettings = () => {
					setUsageDraft({ ...defaultUsageDisplay() });
					setContextDraft(defaultContextSettings());
					setPanelDraft(defaultPanelSettings());
					setNoteDraft(defaultNoteSettings());
					setGitDraft(defaultGitSettings());
					// 「计划清单」打开方式回到默认浮窗。
					setPlansDraft(defaultPlansSettings());
					// v0.22.0：右栏范围包含「产物」设置。
					setOutputsDraft(defaultOutputSettings());
					// v0.29.0：右栏范围包含提交信息生成模型与思考等级。
					setCommitAiDraft(defaultCommitAiSettings());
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
						if (event.key === "Escape") {
							// v0.27.11：提示词二级页面由自身处理 Esc 返回设置页，不关闭整个弹窗。
							if (typeof promptEditor === "string" && promptEditor !== "") return;
							event.preventDefault(); props.onClose(); return;
						}
						if (event.key !== "Tab") return;
						// v0.18.5：排除 roving tabindex 的未激活标签（tabindex=-1），Tab 只在当前标签上停靠。
						const nodes = cardRef.current?.querySelectorAll?.('button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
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
				}, [props.onClose, promptEditor]);
				// v0.29.0：生成模型与思考等级只修改设置页草稿，选项文案统一为「模型名 · 提供商」。
				const commitAiSelection = normalizeCommitAiSettings(commitAiDraft);
				const commitAiChoices = commitAiModelChoices(commitModelSnapshot);
				const commitAiChoice = commitAiChoices.find((choice) => choice.provider === commitAiSelection.provider && choice.model === commitAiSelection.model) ?? null;
				const commitAiModelOptions = commitAiChoices.map((choice) => ({ value: choice.value, label: choice.label }));
				const commitAiModelValue = commitAiChoice !== null ? commitAiChoice.value : JSON.stringify([commitAiSelection.provider, commitAiSelection.model]);
				if (!commitAiModelOptions.some((option) => option.value === commitAiModelValue)) {
					commitAiModelOptions.unshift({ value: commitAiModelValue, label: commitAiSelection.model + " · " + commitAiSelection.provider });
				}
				const commitAiEfforts = commitAiChoice?.efforts ?? [];
				const commitAiEffortOptions = commitAiEfforts.map((effort) => ({ value: effort.value, label: effort.label }));
				if (commitAiEfforts.length > 0 && !commitAiEffortOptions.some((option) => option.value === commitAiSelection.reasoningEffort)) {
					commitAiEffortOptions.unshift({ value: commitAiSelection.reasoningEffort, label: commitAiSelection.reasoningEffort === "" ? t("gitAiReasoningDefault") : commitAiSelection.reasoningEffort });
				} else if (commitAiEffortOptions.length === 0) {
					commitAiEffortOptions.push({ value: commitAiSelection.reasoningEffort, label: commitAiSelection.reasoningEffort === "" ? t("gitAiReasoningNone") : commitAiSelection.reasoningEffort });
				}
				const commitAiControlsDisabled = commitAiChoices.length === 0;
				const chooseCommitAiModel = (value) => {
					if (commitAiControlsDisabled) return;
					const choice = commitAiChoices.find((item) => item.value === value);
					if (choice === undefined) return;
					const keepEffort = choice.efforts.some((effort) => effort.value === commitAiSelection.reasoningEffort);
					const nextEffort = keepEffort ? commitAiSelection.reasoningEffort : (choice.efforts[0]?.value ?? "");
					setCommitAiDraft(normalizeCommitAiSettings({ provider: choice.provider, model: choice.model, reasoningEffort: nextEffort }));
				};
				const chooseCommitAiEffort = (value) => {
					if (commitAiControlsDisabled || commitAiEfforts.length === 0) return;
					if (value === commitAiSelection.reasoningEffort) return;
					setCommitAiDraft(normalizeCommitAiSettings({ provider: commitAiSelection.provider, model: commitAiSelection.model, reasoningEffort: value }));
				};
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
						// v0.27.11：提示词二级页面打开时隐藏底层设置页，保留弹窗尺寸。
						"data-prompt-editor": promptEditor === null ? undefined : promptEditor,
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
									react.createElement(SettingRow, { label: t("settingsContextActivity"), hint: t("settingsContextActivityHint") },
										react.createElement(HudSwitch, {
											checked: contextDraft.showActivity !== false,
											label: t("settingsContextActivity"),
											onChange: (next) => setContextDraft((prev) => ({ ...prev, showActivity: next })),
										})),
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
									// v0.27.11：两个提示词自定义入口（右侧按钮打开二级页面，不替换设置页控件）。
									react.createElement(SettingRow, { label: t("settingsHandoffPrompt"), hint: t("settingsHandoffPromptHint") },
										react.createElement("button", {
											type: "button",
											className: "hud-btn-small hud-prompt-entry",
											"data-prompt-target": "handoff",
											"aria-haspopup": "dialog",
											onClick: () => setPromptEditor("handoff"),
										}, t("settingsPromptConfigure"))),
									react.createElement(SettingRow, { label: t("settingsReadHandoffPrompt"), hint: t("settingsReadHandoffPromptHint") },
										react.createElement("button", {
											type: "button",
											className: "hud-btn-small hud-prompt-entry",
											"data-prompt-target": "read",
											"aria-haspopup": "dialog",
											onClick: () => setPromptEditor("read"),
										}, t("settingsPromptConfigure")))),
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
			react.createElement(SettingRow, { label: t("settingsOutputsPreview"), hint: t("settingsOutputsPreviewHint") },
				react.createElement(HudNumberStepper, {
					value: outputsDraft.previewCount,
					min: 1,
					max: OUTPUT_COUNT_MAX,
					label: t("settingsOutputsPreview"),
					onChange: (next) => setOutputsDraft((prev) => ({ ...prev, previewCount: next })),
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
								// 4. Git 设置：选择展示位置，以及列表或文件树视图。
								react.createElement("div", { className: "hud-settings-section hud-settings-section-card" },
									react.createElement("div", { className: "hud-settings-section-title" }, t("settingsGitTitle")),
									react.createElement(SettingRow, { label: t("settingsGitDisplay"), hint: t("settingsGitDisplayHint"), wrap: true },
										react.createElement(HudSelect, {
											label: t("settingsGitDisplay"),
											value: gitDraft.showFiles ? "inline" : gitDraft.destination,
											options: [
												{ value: "inline", label: t("settingsGitDisplayInline") },
												{ value: "float", label: t("settingsGitDisplayFloat") },
												{ value: "sidebar", label: t("settingsGitDisplaySidebar") },
											],
											onChange: (next) => setGitDraft((prev) => ({ ...prev, showFiles: next === "inline", destination: next === "sidebar" ? "sidebar" : "float" })),
										})),
									react.createElement(SettingRow, { label: t("settingsGitView"), hint: t("settingsGitViewHint") },
										react.createElement(HudSegmented, {
											id: "hud-settings-git-view",
											label: t("settingsGitView"),
											value: gitDraft.view,
											options: [
												{ value: "list", label: t("settingsGitViewList") },
												{ value: "tree", label: t("settingsGitViewTree") },
											],
											onChange: (next) => setGitDraft((prev) => ({ ...prev, view: normalizeGitView(next) })),
										})),
									// 「本地变更」按钮显隐：默认隐藏；官方「变更请求与工作树」插件未启用时置灰不可改。
									react.createElement(SettingRow, {
										label: t("settingsGitLocalChanges"),
										hint: props.localChangesAvailable === true ? t("settingsGitLocalChangesHint") : t("settingsGitLocalChangesUnavailable"),
										disabled: props.localChangesAvailable !== true,
									},
										react.createElement(HudSwitch, {
											checked: gitDraft.showLocalChanges === true,
											disabled: props.localChangesAvailable !== true,
											label: t("settingsGitLocalChanges"),
											title: props.localChangesAvailable === true ? undefined : t("settingsGitLocalChangesUnavailable"),
											onChange: (next) => setGitDraft((prev) => ({ ...prev, showLocalChanges: next === true })),
										})),
									// v0.28.1：模型与思考等级采用官方同款双下拉内联选择。
									react.createElement(SettingRow, { label: t("settingsGitAiModel"), hint: t("settingsGitAiModelHint"), wrap: true },
										react.createElement("div", { className: "hud-commit-ai-inline" },
											react.createElement(HudSelect, {
												className: "hud-commit-ai-model-inline",
												label: t("settingsGitAiModel"),
												options: commitAiModelOptions,
												value: commitAiModelValue,
												disabled: commitAiControlsDisabled,
												onChange: chooseCommitAiModel,
											}),
											react.createElement(HudSelect, {
												className: "hud-commit-ai-effort-inline",
												label: t("gitAiReasoningLabel"),
												options: commitAiEffortOptions,
												value: commitAiSelection.reasoningEffort,
												disabled: commitAiControlsDisabled || commitAiEfforts.length === 0,
												onChange: chooseCommitAiEffort,
											}))),
									// v0.28.1：提示词入口样式与交互参考上下文模块提示词配置。
									react.createElement(SettingRow, { label: t("settingsGitAiPrompt"), hint: t("settingsGitAiPromptHint") },
										react.createElement("button", {
											type: "button",
											className: "hud-btn-small hud-prompt-entry",
											"data-prompt-target": "commit",
											"aria-haspopup": "dialog",
											onClick: () => setPromptEditor("commit"),
										}, t("settingsPromptConfigure"))),
								),
								// 5. 「计划清单」设置：点击计划清单时的默认展示位置（浮窗 / 侧栏）。
								react.createElement("div", { className: "hud-settings-section hud-settings-section-card" },
									react.createElement("div", { className: "hud-settings-section-title" }, t("settingsPlansTitle")),
									react.createElement(SettingRow, { label: t("settingsPlansOpenMode"), hint: t("settingsPlansOpenModeHint"), wrap: true },
										react.createElement(HudSelect, {
											label: t("settingsPlansOpenMode"),
											value: plansDraft.destination,
											options: [
												{ value: "float", label: t("settingsPlansOpenFloat") },
												{ value: "sidebar", label: t("settingsPlansOpenSidebar") },
											],
											onChange: (next) => setPlansDraft((prev) => ({ ...prev, destination: next === "sidebar" ? "sidebar" : "float" })),
										}))),
								// 6. 「便笺」设置：条数上限、编辑器打开位置和输入框按钮。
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
									react.createElement(SettingRow, { label: t("settingsNoteOpenMode"), hint: t("settingsNoteOpenModeHint"), wrap: true },
										react.createElement(HudSelect, {
											label: t("settingsNoteOpenMode"),
											value: noteDraft.destination,
											options: [
												{ value: "float", label: t("settingsNoteOpenFloat") },
												{ value: "sidebar", label: t("settingsNoteOpenSidebar") },
											],
											onChange: (next) => setNoteDraft((prev) => ({ ...prev, destination: next === "sidebar" ? "sidebar" : "float" })),
										})),
									react.createElement(SettingRow, { label: t("settingsNoteComposerButton"), hint: t("settingsNoteComposerButtonHint") },
										react.createElement(HudSwitch, {
											checked: noteDraft.composerButton,
											label: t("settingsNoteComposerButton"),
											onChange: (next) => setNoteDraft((prev) => ({ ...prev, composerButton: next === true })),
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
							})),
						// v0.27.11：提示词配置二级页面覆盖在设置页上方，返回时恢复设置页。
						promptEditor === null ? null : react.createElement(PromptEditorPage, {
							target: promptEditor,
							onBack: () => setPromptEditor(null),
							onClose: props.onClose,
						})));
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
							// 小节简介：先用一句话说明该模块的用途，帮助新用户快速定位。
							react.createElement("p", { className: "hud-guide-section-summary" }, t(section.summary)),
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
				for (const key of Object.keys(rightNote)) if (leftNote[key] !== rightNote[key]) return false;
				const leftGit = normalizeGitSettings(initial.git);
				const rightGit = normalizeGitSettings(current.git);
				for (const key of Object.keys(rightGit)) if (leftGit[key] !== rightGit[key]) return false;
				// v0.22.0：「产物」上限与格式列表（含顺序）都要比较。
				const leftOutputs = normalizeOutputSettings(initial.outputs);
				const rightOutputs = normalizeOutputSettings(current.outputs);
				if (leftOutputs.maxCount !== rightOutputs.maxCount || leftOutputs.previewCount !== rightOutputs.previewCount) return false;
				// v0.23.0：手动添加开关也参与「本次是否改过草稿」。
				if (leftOutputs.manualAdd !== rightOutputs.manualAdd) return false;
				if (leftOutputs.extensions.length !== rightOutputs.extensions.length) return false;
				if (!leftOutputs.extensions.every((ext, index) => ext === rightOutputs.extensions[index])) return false;
				// 「计划清单」打开方式同样参与「本次是否改过草稿」。
				if (normalizePlansSettings(initial.plans).destination !== normalizePlansSettings(current.plans).destination) return false;
				// v0.29.0：提交信息生成模型与思考等级同样参与。
				const leftCommitAi = normalizeCommitAiSettings(initial.commitAi);
				const rightCommitAi = normalizeCommitAiSettings(current.commitAi);
				if (leftCommitAi.provider !== rightCommitAi.provider || leftCommitAi.model !== rightCommitAi.model || leftCommitAi.reasoningEffort !== rightCommitAi.reasoningEffort) return false;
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
			 * 相比旧的整体判定补上「面板样式」字段。
			 */
			function isDefaultFeatureSettings(usageDraft, contextDraft, panelDraft, noteDraft, gitDraft, outputsDraft, plansDraft, commitAiDraft) {
				const usage = defaultUsageDisplay();
				// 三行用量数据恒展示；不可用项虽然置灰，草稿值仍算数。
				for (const key of USAGE_SETTING_KEYS) if ((usageDraft[key] !== false) !== usage[key]) return false;
				// v0.20.1：折叠后展示信息同样参与「恢复默认」。
				if (normalizeUsageFolded(usageDraft.folded) !== usage.folded) return false;
				const defaultContext = defaultContextSettings();
				const context = normalizeContextSettings(contextDraft);
				// v0.21.2：置顶与顺序同样参与「恢复默认」的激活判定（置顶单独在 dirty 里判定）。
				if (context.barStyle !== defaultContext.barStyle || context.showActivity !== defaultContext.showActivity
					|| context.showStats !== defaultContext.showStats
					|| context.showUsage !== defaultContext.showUsage || context.showBreakdown !== defaultContext.showBreakdown
					|| context.pinned !== defaultContext.pinned) return false;
				const defaultPanel = defaultPanelSettings();
				const panel = normalizePanelSettings(panelDraft);
				if (panel.style !== defaultPanel.style || panel.side !== defaultPanel.side
					|| panel.newSessionOpen !== defaultPanel.newSessionOpen || panel.chatOpen !== defaultPanel.chatOpen) return false;
				// v0.20.0：「便笺」条数上限。
				const note = normalizeNoteSettings(noteDraft);
				const defaultNote = defaultNoteSettings();
				for (const key of Object.keys(defaultNote)) if (note[key] !== defaultNote[key]) return false;
				const git = normalizeGitSettings(gitDraft);
				const defaultGit = defaultGitSettings();
				for (const key of Object.keys(defaultGit)) if (git[key] !== defaultGit[key]) return false;
				// 「计划清单」打开方式（默认浮窗）也参与「恢复默认」判定。
				if (normalizePlansSettings(plansDraft).destination !== defaultPlansSettings().destination) return false;
				// v0.29.0：提交信息生成模型与思考等级也参与「恢复模块」判定。
				const commitAi = normalizeCommitAiSettings(commitAiDraft);
				const defaultCommitAi = defaultCommitAiSettings();
				if (commitAi.provider !== defaultCommitAi.provider || commitAi.model !== defaultCommitAi.model || commitAi.reasoningEffort !== defaultCommitAi.reasoningEffort) return false;
				// v0.22.0：「产物」最大展示数量与监控格式；v0.23.0：手动添加开关。
				return sameOutputSettings(normalizeOutputSettings(outputsDraft));
			}

			/** v0.16.0：合成判定（左右两栏都等于默认才彻底复位），保留给旧测试与调用方。 */
			function isDefaultDraft(draft, usageDraft, orderDraft, contextDraft, panelDraft, noteDraft, gitDraft, outputsDraft, visibleModuleKeys, plansDraft, commitAiDraft) {
				return isDefaultModulesSettings(draft, orderDraft, visibleModuleKeys)
					&& isDefaultFeatureSettings(usageDraft, contextDraft, panelDraft, noteDraft, gitDraft, outputsDraft, plansDraft, commitAiDraft);
			}
