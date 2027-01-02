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
				migrateWorkspaceStorage(scope.key, props.workspaceCandidates, props.workspacePaths);
				return normalizeTodoList(loadJsonStorage(TODOS_STORAGE_KEY)?.[scope.key]);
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
				// v0.27.11：待办项悬停 0.2s 后展示完整文字悬停框（文字最多两行，超出省略）。
				const [hoverTip, setHoverTip] = react.useState(null);
				const hoverTimerRef = react.useRef(null);
				const hoverCloseTimerRef = react.useRef(null);
				// v0.19.2：已完成的待办整组移到最下方并默认折叠。
				const [doneExpanded, setDoneExpanded] = react.useState(false);
				react.useEffect(() => {
					const sync = (event) => {
						if (event.key === TODOS_STORAGE_KEY || event.key === null) {
							setTodos(normalizeTodoList(loadJsonStorage(TODOS_STORAGE_KEY)?.[scope.key]));
						}
					};
					globalThis.addEventListener?.("storage", sync);
					return () => globalThis.removeEventListener?.("storage", sync);
				}, [scope.key]);
				react.useEffect(() => {
					if (!scope.workspace || !props.workspaceCandidates?.length) return;
					migrateWorkspaceStorage(scope.key, props.workspaceCandidates, props.workspacePaths);
					setTodos(normalizeTodoList(loadJsonStorage(TODOS_STORAGE_KEY)?.[scope.key]));
				}, [scope.key, props.workspaceCandidates?.join("\0"), props.workspacePaths?.join("\0")]);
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
					setTodos(persistWorkspaceTodos(TODOS_STORAGE_KEY, scope.key, next, removedIds, { cleared: cleared === true, previous: todos }));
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
				// 卸载时清掉落盘后的过渡恢复计时器与悬停提示计时器。
				react.useEffect(() => () => {
					if (typeof window !== "undefined") window.clearTimeout(settleTimerRef.current);
					if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
					cancelHoverTipClose(hoverCloseTimerRef, window);
				}, []);
				/** 立即收起待办悬停框并取消打开/延迟收起计时器。 */
				const cancelTodoHover = () => {
					if (hoverTimerRef.current !== null) {
						window.clearTimeout(hoverTimerRef.current);
						hoverTimerRef.current = null;
					}
					cancelHoverTipClose(hoverCloseTimerRef, window);
					setHoverTip(null);
				};
				const cancelTodoHoverClose = () => cancelHoverTipClose(hoverCloseTimerRef, window);
				/** 指针离开待办项或悬停框：已展示的延迟收起，尚未展示的直接取消。 */
				const scheduleTodoHoverClose = () => {
					if (hoverTip === null) { cancelTodoHover(); return; }
					armHoverTipClose(hoverCloseTimerRef, window, () => setHoverTip(null));
				};
				/** 鼠标进入待办项：0.2s 后在 HUD 面板外侧展示完整待办文字；拖动中不展示。 */
				const scheduleTodoHover = (event, item) => {
					const anchorEl = event?.currentTarget ?? null;
					cancelTodoHoverClose();
					if (hoverTip !== null && hoverTip.id === item.id) return;
					if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
					if (hoverTip !== null) setHoverTip(null);
					hoverTimerRef.current = window.setTimeout(() => {
						hoverTimerRef.current = null;
						if (anchorEl?.isConnected === false) return;
						if (dragRef.current !== null) return;
						const style = hudOutsideTipStyle(anchorEl, 244);
						if (style === null) return;
						setHoverTip({ id: item.id, text: item.text, style });
					}, FILE_TIP_DELAY_MS);
				};
				// 悬停框展示期间：滚动、窗口缩放或面板布局变化时收起。
				react.useEffect(() => {
					if (hoverTip === null) return undefined;
					const hide = () => cancelTodoHover();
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
				// v0.29.0：编辑输入框展开时，点击输入框或取消/确认按钮以外的区域退出编辑态。
				react.useEffect(() => {
					if (editingId === null) return undefined;
					if (typeof document === "undefined" || typeof document.addEventListener !== "function") return undefined;
					const onPointerDown = (event) => {
						const control = event?.target?.closest?.("[data-todo-edit-control]");
						if (control !== null && control !== undefined) return;
						setEditingId(null);
					};
					document.addEventListener("pointerdown", onPointerDown, true);
					return () => document.removeEventListener("pointerdown", onPointerDown, true);
				}, [editingId]);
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
				const clearOverlay = useOverlayDismiss(() => setClearOpen(false), clearOpen);
				let clearModal = null;
				if (clearOpen) {
					clearModal = react.createElement("div", {
						className: "hud-modal",
						role: "dialog",
						"aria-modal": "true",
						"aria-label": t("todoClearTitle"),
						...clearOverlay,
					},
						react.createElement("div", { className: "hud-modal-card hud-modal-card-sm", "data-hud-dialog": "clear", onClick: (event) => event.stopPropagation() },
							react.createElement("div", { className: "hud-modal-head" },
								react.createElement(Icon, { name: "trash-outline", size: 13 }),
								react.createElement("span", { className: "hud-modal-title" }, t("todoClearTitle")),
								react.createElement("button", { type: "button", className: "hud-modal-close", onClick: () => setClearOpen(false) }, t("closeModal"))),
							react.createElement("div", { className: "hud-modal-body" },
								react.createElement("div", { className: "hud-confirm-body" },
									react.createElement("div", { className: "hud-confirm-note" }, interpolate(t("todoClearNote"), { count: String(doneCount) })),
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
				/** 单条待办行（编辑态或展示态）。 */
				const renderTodoRow = (item) => {
					if (item.id === editingId) {
						return react.createElement("div", {
							className: "hud-todo-item",
							key: item.id,
							style: dragOffsets === null || (dragOffsets[item.id] ?? 0) === 0 ? undefined : { transform: `translateY(${dragOffsets[item.id]}px)` },
						},
							react.createElement("input", {
								...IME_INPUT_PROPS,
								className: "hud-todo-edit",
								"data-todo-edit-control": "input",
								value: editingText,
								autoFocus: true,
								placeholder: t("todoPlaceholder"),
								onChange: (event) => setEditingText(event.target.value),
								onKeyDown: (event) => { if (isImeComposing(event)) return; if (event.key === "Enter") { event.preventDefault(); commitEdit(); } },
							}),
							react.createElement("button", {
								type: "button",
								className: "hud-ic-btn",
								"data-todo-edit-control": "cancel",
								"data-kind": "cancel",
								"aria-label": t("todoCancel"),
								title: t("todoCancel"),
								onClick: () => setEditingId(null),
							}, react.createElement(Icon, { name: "close", size: 14 })),
							react.createElement("button", {
								type: "button",
								className: "hud-ic-btn",
								"data-todo-edit-control": "confirm",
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
						// v0.27.11：悬停整个待办项 0.2s 后展示完整文字；拖动或点击行内操作时收起。
						onMouseEnter: (event) => scheduleTodoHover(event, item),
						onMouseLeave: scheduleTodoHoverClose,
						onPointerDown: cancelTodoHover,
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
							// v0.27.11：移除原生 title，避免与完整文字悬停框重叠。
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
				};
				/** v0.26.1：空态——三行清单插画加一句提示；输入区仍在最上方。 */
				const renderTodoEmpty = () => react.createElement("div", { className: "hud-todo-empty" },
					react.createElement("span", { className: "hud-todo-empty-art", "aria-hidden": "true" },
						react.createElement("svg", { width: 44, height: 34, viewBox: "0 0 44 34", fill: "none", xmlns: "http://www.w3.org/2000/svg" },
							react.createElement("circle", { className: "hud-todo-art-ring", cx: 7, cy: 7, r: 3.4 }),
							react.createElement("path", { className: "hud-todo-art-tick", d: "M5.4 7.1l1.2 1.2 2-2.3" }),
							react.createElement("rect", { className: "hud-todo-art-line", x: 15, y: 6, width: 22, height: 2, rx: 1 }),
							react.createElement("circle", { className: "hud-todo-art-ring", cx: 7, cy: 17, r: 3.4 }),
							react.createElement("path", { className: "hud-todo-art-tick", d: "M5.4 17.1l1.2 1.2 2-2.3" }),
							react.createElement("rect", { className: "hud-todo-art-line", x: 15, y: 16, width: 16, height: 2, rx: 1 }),
							react.createElement("circle", { className: "hud-todo-art-ring hud-todo-art-ring-soft", cx: 7, cy: 27, r: 3.4 }),
							react.createElement("rect", { className: "hud-todo-art-line hud-todo-art-line-soft", x: 15, y: 26, width: 19, height: 2, rx: 1 }))),
					react.createElement("span", { className: "hud-todo-empty-text" }, t("todoEmpty")));
				/** v0.26.1：已完成分组栏——左侧折叠/展开按钮（箭头 + 计数），右侧清空已完成。 */
				const doneBar = doneTodos.length === 0 ? null : react.createElement("div", { className: "hud-todo-done-bar" },
					react.createElement("button", {
						type: "button",
						className: "hud-todo-done-toggle",
						"aria-expanded": doneExpanded,
						title: t(doneExpanded ? "listCollapse" : "todoExpandDone"),
						onClick: () => setDoneExpanded(!doneExpanded),
					},
						react.createElement("span", { className: "hud-todo-done-chevron", "data-expanded": doneExpanded, "aria-hidden": "true" },
							react.createElement(HudSelectGlyph, { kind: "chevron", size: 14 })),
						react.createElement("span", { className: "hud-todo-done-label" }, interpolate(t("todoDoneGroup"), { count: String(doneTodos.length) }))),
					react.createElement("button", {
						type: "button",
						className: "hud-ic-btn hud-todo-clear-done",
						"aria-label": t("todoClear"),
						title: t("todoClear"),
						onClick: () => setClearOpen(true),
					}, react.createElement(Icon, { name: "trash-outline", size: 14 })));
				// v0.27.11：待办完整文字悬停框（portal 到 body，贴在面板外侧）。
				const hoverTipNode = hoverTip === null ? null : react_dom.createPortal(react.createElement("div", {
					className: "hud-info-tip hud-session-tip",
					role: "tooltip",
					"data-hud-tip": "todo",
					style: hoverTip.style,
					onMouseEnter: cancelTodoHoverClose,
					onMouseLeave: scheduleTodoHoverClose,
				}, hudHoverCardContent({ title: hoverTip.text, icon: "todo" })), document.body);
				return react.createElement("div", { className: "hud-section" },
					react.createElement(ModuleHead, {
						icon: "todo",
						title: t("todoModule"),
						countText,
						fold: props.fold,
						onToggle: () => props.onFoldChange(!props.fold),
					}),
					props.fold ? null : react.createElement("div", { className: "hud-module-body" },
						react.createElement("div", { className: "hud-todo-view" },
							react.createElement("div", { className: "hud-todo-input-row" },
								react.createElement("input", {
									...IME_INPUT_PROPS,
									className: "hud-todo-input",
									value: draft,
									placeholder: t("todoPlaceholder"),
									onChange: (event) => setDraft(event.target.value),
									onKeyDown: (event) => { if (isImeComposing(event)) return; if (event.key === "Enter") { event.preventDefault(); addTodo(); } },
								}),
								// v0.26.1：添加按钮留在输入框右侧；有草稿时变为蓝色，空草稿时置灰。
								react.createElement("button", {
									type: "button",
									className: "hud-ic-btn hud-todo-add",
									"data-kind": "confirm",
									"aria-label": t("todoConfirm"),
									title: t("todoConfirm"),
									disabled: draft.trim() === "",
									onClick: addTodo,
								}, react.createElement(Icon, { name: "plus", size: 14 }))),
							todos.length === 0
								? renderTodoEmpty()
								: react.createElement("div", {
									className: "hud-todo-list",
									ref: listRef,
									"data-settling": dragSettling,
									onDragOver: dragOverList,
									onDrop: dropTodo,
								},
									activeTodos.map(renderTodoRow),
									doneBar,
									doneExpanded ? doneTodos.map(renderTodoRow) : null))),
						// 脱离 HUD 的层叠上下文，避免被宿主浮窗遮住。
						clearModal === null ? null : react_dom.createPortal(clearModal, document.body),
						hoverTipNode);
			}
