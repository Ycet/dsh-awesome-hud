			// —— 「产物」模块（v0.19.1）：本会话所有轮次里、工作区内、指定格式的改动文件，
			//    按最后改动排序，默认收录 10 个、先显示 5 个；点击在官方右侧栏打开文件内容 ——
			/** 子代理任务与计划清单共用的折叠规则——默认先展示 3 条。 */
			const LIST_PREVIEW_COUNT = 3;

			/**
			 * 折叠列表的可见切片（纯函数，便于回归测试）。
			 * @param items 全部条目。
			 * @param expanded 是否已展开全部。
			 * @param previewCount 折叠时展示的条数；缺省沿用计划/子代理共用的 3 条。
			 * @returns {{ rows: Array, remaining: number, expanded: boolean, total: number }}
			 */
			function previewListRows(items, expanded, previewCount = LIST_PREVIEW_COUNT) {
				const list = Array.isArray(items) ? items : [];
				const limit = Number.isFinite(previewCount) ? Math.max(0, Math.trunc(previewCount)) : LIST_PREVIEW_COUNT;
				const remaining = Math.max(list.length - limit, 0);
				const open = expanded === true || remaining === 0;
				return {
					rows: open ? list : list.slice(0, limit),
					remaining,
					expanded: open,
					total: list.length,
					limit,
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
				// 修改折叠数量后直接展示新设置的行数，文件轮询时保留手动展开状态。
				const previewCount = props.previewCount ?? OUTPUTS_PREVIEW_COUNT;
				react.useEffect(() => { setExpanded(false); }, [previewCount]);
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
						await call("workspace/reveal-file", { sessionId: props.sessionId, cwd: props.cwd, path: file.path });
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
						const body = await call("outputs/resolve", { sessionId: props.sessionId, cwd: props.cwd, path: raw });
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
				const openWithDefaultApp = (file, application) => {
					// Windows 交给系统选择当前关联，避免使用菜单缓存的旧应用 ID。
					props.onOpenWithApplication?.(file, props.fileManager === "explorer" ? undefined : application?.id);
				};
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
							run: () => openWithDefaultApp(file, application),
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
					// v0.27.11：右键菜单最下方增加「移除产物文件」，与悬浮操作栏删除同效但无需二次确认。
					{
						key: "remove-output",
						label: t("outputsRemoveMenu"),
						icon: { asset: "trash-outline" },
						separatorBefore: true,
						run: () => { hideOutput(file); },
					},
				].filter((item) => item !== null);
				const view = previewListRows(files, expanded, previewCount);
				// v0.22.3：悬浮操作栏的 @ 按钮在没有聊天输入框时置灰（与右键菜单同一判断）。
				const noChatTarget = props.sendSessionId === "" || props.sendSessionId === null || props.sendSessionId === undefined;
				const rows = view.rows.map((file) => {
					// 与 Git 变更文件同一套路径拆分：优先从相对路径算「文件名 + 相对目录」，
					// 宿主未带 dir 时也能显示目录，工作区根目录用 "." 表示。
					const filePath = typeof file.path === "string" ? file.path : "";
					const parts = splitRelativePath(filePath);
					const name = typeof file.name === "string" && file.name !== "" ? file.name : parts.name;
					const dir = parts.dir || (typeof file.dir === "string" ? file.dir : "") || ".";
					const label = file.display ?? (filePath !== "" ? filePath : name);
					const ext = outputExtensionOf(name);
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
							react.createElement("span", { className: "hud-output-name" }, name),
							react.createElement("span", { className: "hud-output-dir" }, dir)),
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
												openWithDefaultApp(file, application);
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
								}, moreIcon()))));
				});
				// 仅在列表超过折叠数量时提供展开和收起按钮。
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
