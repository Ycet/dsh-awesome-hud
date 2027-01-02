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
/* @include workspace-storage */
			/**
			 * 未提供工作区 ID 的旧版宿主按目录读取历史记录。
			 * 会话自身 cwd 优先，其次取归属工作区的 path；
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
					rows.push({ id, updatedAt: workspaceTimestamp(row.updatedAt) ?? 0 });
				}
				rows.sort((left, right) => right.updatedAt - left.updatedAt);
				return rows.map((row) => row.id);
			}
			/**
			 * v0.24.3：工作区创建时间戳。宿主条目里的 createdAt 可能是 ISO 字符串或毫秒数，
			 * 取不到时返回 null，悬停框据此省略「创建于」这一行（与官方的省略规则一致）。
			 */
			function workspaceTimestamp(raw) {
				if (typeof raw === "number" && Number.isFinite(raw)) return raw;
				if (typeof raw === "string" && raw !== "") {
					const parsed = Date.parse(raw);
					return Number.isFinite(parsed) ? parsed : null;
				}
				return null;
			}

			function workspaceCreationStamp(item) {
				return workspaceTimestamp(item?.createdAt);
			}

			/**
			 * v0.27.11：会话实际工作目录。工作树会话的 header.cwd 仍是原项目目录，
			 * 客户端会话列表快照的 projectionValues.workingDirectory 才是当前工作树路径；
			 * 缺失时回退 header.cwd，保证旧宿主与普通会话行为不变。
			 */
			function sessionWorkingDirectoryOfClient(summary) {
				const current = summary?.projectionValues?.workingDirectory;
				if (typeof current === "string" && current !== "") return current;
				const cwd = summary?.cwd;
				return typeof cwd === "string" && cwd !== "" ? cwd : null;
			}
			/**
			 * v0.27.11：把本地分支按当前检出位置分组，供分支菜单区分主目录与各工作树目录。
			 * 分支仍来自共享的 refs/heads；未被任何工作树检出的分支归入「未检出」。
			 * 旧宿主不返回 worktrees 时退回单组平铺，保持原分支菜单。
			 * @param {string[]} branches 本地分支名。
			 * @param {*} worktrees 宿主 git/branches 返回的工作树元数据。
			 * @returns {Array<{key:string, kind:string, path:string, name:string, branches:string[]}>}
			 */
			function gitBranchGroups(branches, worktrees) {
				const list = Array.isArray(branches) ? branches.filter((name) => typeof name === "string" && name !== "") : [];
				const entries = Array.isArray(worktrees)
					? worktrees.filter((item) => item !== null && typeof item === "object" && typeof item.path === "string" && item.path !== "")
					: [];
				if (entries.length === 0) return [{ key: "all", kind: "all", path: "", name: "", current: false, branches: list }];
				const mainEntry = entries.find((item) => item.main === true) ?? entries[0];
				const currentEntry = entries.find((item) => item.current === true) ?? null;
				const ordered = [mainEntry];
				if (currentEntry !== null && currentEntry !== mainEntry) ordered.push(currentEntry);
				for (const item of entries) {
					if (item !== mainEntry && item !== currentEntry) ordered.push(item);
				}
				const assigned = new Set();
				const groups = [];
				const directoryName = (item) => {
					if (typeof item.name === "string" && item.name !== "") return item.name;
					const parts = item.path.split(/[\\/]/u).filter(Boolean);
					return parts.length === 0 ? item.path : parts[parts.length - 1];
				};
				for (const item of ordered) {
					const members = [];
					for (const name of list) {
						if (!assigned.has(name) && item.branch === name) {
							assigned.add(name);
							members.push(name);
						}
					}
					if (members.length === 0) continue;
					groups.push({
						key: `worktree:${item.path}`,
						kind: item === mainEntry ? "main" : "worktree",
						path: item.path,
						name: directoryName(item),
						current: item === currentEntry,
						branches: members,
					});
				}
				const others = list.filter((name) => !assigned.has(name));
				if (others.length > 0) groups.push({ key: "other", kind: "other", path: "", name: "", current: false, branches: others });
				return groups;
			}
			/** 当前检出所属工作树是否被宿主元数据明确标记；没有元数据时不推断禁用态。 */
			function gitHasCurrentWorktree(worktrees) {
				return Array.isArray(worktrees) && worktrees.some((item) => item !== null && typeof item === "object" && item.current === true);
			}
			/** 分支菜单里位于其他工作树分组的分支行需要置灰；旧宿主无工作树元数据时保持全部可用。 */
			function gitBranchDisabled(group, hasCurrent) {
				return hasCurrent === true && group !== null && typeof group === "object"
					&& (group.kind === "main" || group.kind === "worktree") && group.current !== true;
			}
			/** 折叠标题、展开分支行共用的分支文本；游离 HEAD 用“未在分支上 · 短提交号”。 */
			function gitHeadTextOf(git, translate) {
				const branch = typeof git?.branch === "string" && git.branch.trim() !== "" ? git.branch : null;
				if (branch !== null) return branch;
				const head = typeof git?.head === "string" && git.head !== "" ? git.head.slice(0, 7) : "";
				const detached = translate("gitDetachedHead");
				return head === "" ? detached : `${detached} · ${head}`;
			}
			/**
			 * 当前检出类型与显示文案。
			 * 主工作树→项目目录；链接工作树→工作树（有 DSH 来源基点时追加“基于 xxx”）。
			 * 工作树元数据缺失时退回会话投影的 isWorktree，避免外部链接工作树被误标为主目录。
			 */
			function gitCheckoutKindOf(props, worktrees, translate) {
				const current = Array.isArray(worktrees)
					? worktrees.find((item) => item !== null && typeof item === "object" && item.current === true)
					: null;
				const isWorktree = current !== null && current !== undefined ? current.main !== true : props?.isWorktree === true;
				if (!isWorktree) return { kind: "project", key: "gitDirProject", base: "", label: translate("gitDirProject") };
				const base = typeof props?.worktreeBase === "string" ? props.worktreeBase.trim() : "";
				if (base === "") return { kind: "worktree", key: "gitBranchGroupWorktree", base: "", label: translate("gitBranchGroupWorktree") };
				return { kind: "worktree", key: "sessionWorktreeFrom", base, label: interpolate(translate("sessionWorktreeFrom"), { base }) };
			}
			/**
			 * 悬停框分支标签的检出说明：仅已检出的本地分支显示。
			 * 主目录检出→项目目录；工作树检出→工作树 · 基于基点；基点缺失时退化为工作树。
			 */
			function gitBranchCheckoutLabel(ref, worktreeBases, translate) {
				if (ref?.kind !== "branch" || ref.worktree === null || typeof ref.worktree !== "object") return "";
				if (ref.worktree.main === true) return translate("gitDirProject");
				const base = worktreeBases !== null && typeof worktreeBases === "object" && typeof worktreeBases[ref.text] === "string" ? worktreeBases[ref.text].trim() : "";
				return base === "" ? translate("gitBranchGroupWorktree") : interpolate(translate("sessionWorktreeFrom"), { base });
			}
			/** 分支合并目标不可用 / 执行失败时，宿主状态码到中英文案键的映射。 */
			const GIT_MERGE_REASON_KEYS = {
				"current-branch": "gitMergeReasonCurrent",
				"main-current": "gitMergeReasonCurrent",
				"detached-head": "gitMergeDetached",
				"operation-in-progress": "gitMergeOperationInProgress",
				"same-branch": "gitMergeSameBranch",
				"target-dirty": "gitMergeTargetDirty",
				"target-operation": "gitMergeTargetOperation",
				"target-unavailable": "gitMergeTargetUnavailable",
				"target-check-failed": "gitMergeTargetCheckFailed",
				"target-changed": "gitMergeTargetChanged",
				"branch-missing": "gitMergeBranchMissing",
				"main-dirty": "gitMergeMainDirty",
				"main-operation": "gitMergeMainOperation",
				"main-unavailable": "gitMergeMainUnavailable",
				"main-check-failed": "gitMergeMainCheckFailed",
				"main-detached": "gitMergeMainDetached",
			};
			function gitMergeReasonText(code, translate) {
				const key = typeof code === "string" ? GIT_MERGE_REASON_KEYS[code] : undefined;
				return key ? translate(key) : translate("gitMergeTargetUnavailable");
			}
			function gitMergeErrorText(error, translate) {
				const code = error?.code;
				const files = Array.isArray(error?.files) ? error.files.join("、") : "";
				if (code === "merge-conflict") return interpolate(translate("gitMergeConflict"), { files: files === "" ? translate("gitMergeNoConflictFiles") : files });
				if (code === "local-changes-conflict") return interpolate(translate("gitMergeLocalChanges"), { files });
				if (code === "merge-abort-failed") return error?.message ?? interpolate(translate("gitMergeFailed"), { detail: String(error) });
				if (code === "target-dirty" && files !== "") return interpolate(translate("gitMergeTargetDirtyFiles"), { files });
				if (code === "main-dirty" && files !== "") return interpolate(translate("gitMergeMainDirtyFiles"), { files });
				if (typeof code === "string" && GIT_MERGE_REASON_KEYS[code] !== undefined) return translate(GIT_MERGE_REASON_KEYS[code]);
				return interpolate(translate("gitMergeFailed"), { detail: error?.message ?? String(error) });
			}
			/**
			 * v0.29.0：合并 / cherry pick 冲突弹窗填入当前会话输入框的恢复提示词。
			 * 冲突已由宿主自动回滚，提示词要求模型重新执行操作、按原有意图解决冲突并完成提交。
			 * 只拼接分支名、路径和冲突文件列表，不读取文件正文。
			 */
			function mergeConflictPromptText(conflict, translate) {
				const files = Array.isArray(conflict?.files) && conflict.files.length > 0
					? conflict.files.join("、")
					: translate("gitMergeNoConflictFiles");
				if (conflict?.kind === "cherry-pick") {
					return interpolate(translate("gitConflictPromptCherryPick"), {
						commit: typeof conflict.commit === "string" ? conflict.commit : "",
						files,
					});
				}
				if (conflict?.kind === "commit") {
					return interpolate(translate("gitConflictPromptCommit"), {
						commit: typeof conflict.commit === "string" ? conflict.commit : "",
						files,
					});
				}
				const location = [];
				if (typeof conflict?.targetPath === "string" && conflict.targetPath !== "") {
					location.push(interpolate(translate("gitConflictPromptLocation"), { path: conflict.targetPath }));
				}
				if (conflict?.targetTemporary === true) location.push(translate("gitConflictPromptTemporary"));
				return interpolate(translate("gitConflictPromptBranch"), {
					source: typeof conflict?.sourceBranch === "string" ? conflict.sourceBranch : "",
					target: typeof conflict?.targetBranch === "string" ? conflict.targetBranch : "",
					files,
					location: location.join(""),
				});
			}
			/** v0.29.0：Git graph cherry pick / revert 失败时的结构化错误转中英文案。 */
			function gitCommitActionErrorText(error, translate, action) {
				const code = error?.code;
				const rawFiles = Array.isArray(error?.files) ? error.files.join("、") : "";
				const files = rawFiles === "" ? translate("gitMergeNoConflictFiles") : rawFiles;
				if (code === "cherry-pick-conflict") return interpolate(translate("gitCherryPickConflict"), { files });
				if (code === "revert-conflict") return interpolate(translate("gitRevertCommitConflict"), { files });
				if (code === "local-changes-conflict") return interpolate(translate("gitOperationLocalChanges"), { files });
				if (code === "operation-in-progress") return translate("gitOperationInProgress");
				if (code === "detached-head") return translate("gitCurrentBranchRequired");
				if (code === "merge-commit") return translate("gitMergeCommitUnsupported");
				if (code === "commit-missing") return translate("gitCommitMissing");
				if (code === "cherry-pick-abort-failed" || code === "revert-abort-failed") return translate("gitOperationAbortFailed");
				return interpolate(translate(action === "cherry-pick" ? "gitCherryPickFailed" : "gitRevertCommitFailed"), { detail: error?.message ?? String(error) });
			}
			/**
			 * v0.28.0：Git 目录信息悬停卡片内容。
			 * 与官方一致的两行式分支信息：分支图标 + 分支名，下方显示项目目录或工作树基点说明。
			 * 路径行继续使用共享的文件夹图标路径行。
			 * @param {{branch:string,kindLabel:string,path:string}} tip 悬停信息。
			 * @returns {object} 使用 .hud-hovercard 排版的内容节点。
			 */
			function gitCheckoutHoverContent(tip) {
				const branch = typeof tip?.branch === "string" ? tip.branch : "";
				const kindLabel = typeof tip?.kindLabel === "string" ? tip.kindLabel : "";
				const path = typeof tip?.path === "string" ? tip.path : "";
				const branchIcon = officialIcon("IconGitBranchOutlineRegular") === null
					? react.createElement(Icon, { name: "git-branch", size: 12, color: "currentColor" })
					: react.createElement(OfficialIcon, { name: "IconGitBranchOutlineRegular", size: 12, color: "currentColor" });
				return react.createElement("div", { className: "hud-hovercard" },
					react.createElement("div", { className: "hud-hovercard-worktree" },
						react.createElement("span", { className: "hud-hovercard-worktree-icon", "aria-hidden": "true" }, branchIcon),
						react.createElement("span", { className: "hud-hovercard-worktree-body" },
							react.createElement("span", { className: "hud-hovercard-worktree-branch" }, branch),
							kindLabel === "" ? null : react.createElement("span", { className: "hud-hovercard-worktree-note" }, kindLabel))),
					path === "" ? null : hudHoverCardPath(path));
			}
			/** 工作区归属按会话 ID 识别。Git 目录与工作区主目录在 0.4 起允许不同。 */
			function resolveTargetWorkspace(snapshot, workspaceItems, current) {
				if (arguments.length < 3) current = snapshot?.current;
				const items = Array.isArray(workspaceItems) ? workspaceItems : [];
				const archived = new Set(Array.isArray(snapshot?.archivedSessionIds) ? snapshot.archivedSessionIds : []);
				const bound = current !== undefined && current !== null;
				const sessionPath = bound ? sessionWorkingDirectoryOfClient(snapshot?.byId?.[current]) : null;
				let owner, candidates;
				if (bound) {
					owner = items.find(item => Array.isArray(item?.sessionIds) && item.sessionIds.includes(current));
					// 旧版工作区没有环境，列表同步期间仍可通过唯一目录识别。
					if (!owner && sessionPath) {
						const matches = items.filter(item => item?.path === sessionPath && !item.defaultEnvironmentId);
						if (matches.length === 1) owner = matches[0];
					}
					candidates = [current, ...liveSessionsOf(snapshot, owner, archived).filter(id => id !== current)];
				} else {
					const chosen = items.filter(item => typeof item?.path === "string" && item.path !== "")
						.map(item => ({ item, ids: liveSessionsOf(snapshot, item, archived), time: workspaceTimestamp(item.updatedAt) ?? 0 }))
						.filter(entry => entry.ids.length > 0)
						.sort((left, right) => right.time - left.time)[0];
					owner = chosen?.item;
					candidates = chosen?.ids ?? [];
				}
				const workspacePath = typeof owner?.path === "string" && owner.path !== "" ? owner.path : null;
				const workspaceId = typeof owner?.workspaceId === "string" && owner.workspaceId !== "" ? owner.workspaceId : null;
				// 旧数据按目录保存。多个项目共用目录时不能推断归属，保留原记录，避免跨项目复制。
				const legacyPaths = new Set();
				if (workspaceId) {
					if (workspacePath) legacyPaths.add(workspacePath);
					for (const id of owner.sessionIds ?? candidates) {
						const path = sessionWorkingDirectoryOfClient(snapshot?.byId?.[id]);
						if (typeof path === "string" && path !== "") legacyPaths.add(path);
					}
					for (const item of items) {
						if (!item || item === owner) continue;
						legacyPaths.delete(item.path);
						for (const id of item.sessionIds ?? []) {
							const path = sessionWorkingDirectoryOfClient(snapshot?.byId?.[id]);
							if (path !== null) legacyPaths.delete(path);
						}
					}
				}
				// 未绑定会话的新建页只借用同目录会话，旧目录的会话不能代理新目录的操作。
				const proxy = bound ? current : candidates.find(id => sessionWorkingDirectoryOfClient(snapshot.byId[id]) === workspacePath) ?? null;
				return {
					path: bound ? sessionPath : workspacePath,
					candidates,
					gitSessionId: proxy,
					sendSessionId: proxy,
					workspaceTitle: typeof owner?.title === "string" && owner.title !== "" ? owner.title : null,
					workspaceId,
					workspaceKey: workspaceId ? `workspace:${workspaceId}` : resolveWorkspaceKey(sessionPath, owner ? [owner] : []),
					legacyPaths: [...legacyPaths],
					workspacePath,
					workspaceCreatedAt: workspaceCreationStamp(owner),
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
			/** 名称菜单只操作工作区实体，文件夹菜单单独绑定右键命中的路径。 */
			function workspaceMenuItems(props) {
				const { t, canRename, onEdit } = props;
				return [
					{ key: "rename", label: t("workspaceMenuRename"), icon: { official: "IconEditOutlineRegular", asset: "rename" },
						disabled: !canRename, reason: canRename ? undefined : props.renameReason ?? t("workspaceRenameServiceDown"), run: props.onRename },
					{ key: "edit", label: t("workspaceMenuEdit"), icon: { official: "IconSettingsOutlineRegular", asset: "settings" },
						disabled: !onEdit, reason: onEdit ? undefined : t("workspaceEditUnavailable"), run: onEdit },
					{ key: "copy-name", label: t("workspaceMenuCopyName"), icon: { asset: "copy" }, separatorBefore: true,
						disabled: !props.workspaceTitle || !props.onCopyName, run: props.onCopyName },
				];
			}

			function folderMenuItems(props, path) {
				const { t } = props;
				return [
					{ key: "reveal", label: t(props.fileManager === "finder" ? "workspaceMenuRevealFinder" : "folderMenuReveal"),
						icon: { asset: "folder" }, disabled: !props.desktopAvailable,
						reason: props.desktopAvailable ? undefined : t("revealUnavailable"), run: () => props.onRevealWorkspace(path) },
					{ key: "copy-path", label: t("workspaceMenuCopyPath"), icon: { asset: "copy" },
						run: () => props.onCopyWorkspacePath(path) },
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
				const onCherryPick = typeof props.onCherryPick === "function" ? props.onCherryPick : null;
				const cherryPickBusy = props.cherryPickBusy === true;
				const onRevertCommit = typeof props.onRevertCommit === "function" ? props.onRevertCommit : null;
				const revertBusy = props.revertBusy === true;
				const onCreateBranch = typeof props.onCreateBranch === "function" ? props.onCreateBranch : null;
				const branchCreateBusy = props.branchCreateBusy === true;
				const currentBranch = typeof props.currentBranch === "string" ? props.currentBranch : null;
				const mergePickerOpen = props.mergePickerOpen === true;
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
						const target = event.target;
						// v0.29.0：输入行展开时，点击输入行外的菜单区域先取消输入行并保持菜单打开。
						if (branchCreateOpenRef.current === true) {
							const inInput = target?.closest?.(".hud-git-menu-branch-create") !== null && target?.closest?.(".hud-git-menu-branch-create") !== undefined;
							if (!inInput && menuRef.current !== null && menuRef.current.contains(target)) {
								cancelBranchCreate();
								return;
							}
						}
						if (menuRef.current !== null && menuRef.current.contains(target)) return;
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
				react.useEffect(() => {
					if (menu?.confirmMode) menuRef.current?.querySelector?.(".hud-git-menu-cancel")?.focus();
				}, [menu?.confirmMode]);
				// 页面级合并选择器打开时收起提交右键菜单，避免两个菜单叠加。
				react.useEffect(() => {
					if (mergePickerOpen) closeMenu(false);
				}, [mergePickerOpen]);
				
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
						// 还有下一页且未失败时继续加载；加载中保持等待，不能提前记为已处理。
						if (hasMore && loadError === "" && onLoadMore !== null) {
							if (loadingMore !== true) onLoadMore();
							return undefined;
						}
						locateHandledRef.current = nonce;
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

				/**
				 * v0.28.1：悬停 200ms 后显示完整提交信息提示；离开后延迟收起，点击/滚动立即取消。
				 * v0.27.3：git graph 页面保持原来的上下定位，提示框贴在对应提交行上方或下方。
				 */
				const hoverTip = (event, commit) => {
					cancelTipClose();
					if (tip !== null && tip.commit?.hash === commit.hash) return;
					clearTip();
					const anchorEl = event?.currentTarget ?? null;
					tipTimer.current = globalThis.setTimeout(() => {
						tipTimer.current = null;
						if (anchorEl?.isConnected === false) return;
						const placed = gitGraphTipStyle(anchorEl, 460);
						if (placed === null) return;
						const { placement, ...style } = placed;
						setTip({ style, placement, commit });
					}, FILE_TIP_DELAY_MS);
				};
				/** 提交抽屉里的变更文件行：悬停 0.2s 后把完整路径贴在对应行上方或下方（与 git graph 提交悬停框同一套上下定位）。 */
				const hoverFileTip = (event, file) => {
					cancelFileTipClose();
					const text = file.oldPath === null || file.oldPath === undefined ? file.path : `${file.oldPath} → ${file.path}`;
					if (fileTip !== null && fileTip.text === text) return;
					clearTip();
					const anchorEl = event?.currentTarget ?? null;
					fileTipTimer.current = globalThis.setTimeout(() => {
						fileTipTimer.current = null;
						if (anchorEl?.isConnected === false) return;
						const placed = gitGraphTipStyle(anchorEl, 520);
						if (placed === null) return;
						const { placement, ...style } = placed;
						setFileTip({ text, style });
					}, FILE_TIP_DELAY_MS);
				};
				const openMenu = (event, commit) => {
					event.preventDefault();
					clearTip();
					const margin = 8;
					const menuW = 238;
					const menuH = 11 * 31 + 70; // 3 项复制 + 合并 + cherry pick + 创建分支（含切换选项）+ git revert + 3 项 reset + 2 条分隔线
					const x = Math.max(margin, Math.min(event.clientX, globalThis.innerWidth - menuW - margin));
					const y = Math.max(margin, Math.min(event.clientY, globalThis.innerHeight - menuH - margin));
					menuItemRefs.current = [];
					const checking = { allowed: null, code: "checking" };
					setMenu({ x, y, commit, reset: checking, confirmMode: null, branchCreate: null });
					if (onResetStatus !== null) {
						onResetStatus(commit).then((status) => {
							// 同一提交连续打开菜单时，旧预检结果不能覆盖新菜单的确认信息。
							const head = commits.find((item) => item.refs?.some((ref) => ref.kind === "head"));
							const stale = status?.allowed && (status.branch !== currentBranch || (head && status.head !== head.hash));
							const reset = stale ? { allowed: false, code: "reset-snapshot-changed" }
								: { allowed: status?.allowed === true && typeof status.resetRevision === "string",
									code: status?.code ?? (status?.resetRevision ? null : "check-failed"), revision: status?.resetRevision };
							setMenu((prev) => prev?.reset === checking ? { ...prev, reset } : prev);
						}).catch(() => {
							setMenu((prev) => prev?.reset === checking
								? { ...prev, reset: { allowed: false, code: "check-failed" } }
								: prev);
						});
					}
				};

				const runCopy = async (kind) => {
					if (menu === null) return;
					const commit = menu.commit;
					// 「复制提交信息」复制完整提交消息（标题 + 正文，对应 git log 的 %B）；宿主未提供 message 字段时回退到标题 subject。
					const message = typeof commit.message === "string" && commit.message !== "" ? commit.message : commit.subject;
					const text = kind === "short" ? commit.hash.slice(0, 7) : kind === "full" ? commit.hash : message;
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
						case "reset-snapshot-changed": return t("gitResetChanged");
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
						"aria-label": title ? `${t("gitResetConfirm")} — ${title}` : undefined,
						onClick: onConfirm,
					}, t("gitResetConfirm")));
				const executeMerge = () => {
					if (menu === null || menu.confirmMode !== "merge" || mergeBusy || resetBusy || branchCreateBusy || cherryPickBusy || revertBusy || onMergeCommit === null) return;
					const target = menu.commit;
					closeMenu(false);
					if (target !== null && target !== undefined && typeof target.hash === "string" && target.hash !== "") onMergeCommit(target);
				};
				const mergeLabel = currentBranch === null
					? t("gitMergeToCurrent")
					: interpolate(t("gitMergeInto"), { branch: currentBranch });
				const renderMergeItem = () => {
					if (menu === null) return null;
					if (menu.confirmMode === "merge") return renderMenuConfirmation("merge", executeMerge, mergeBusy || resetBusy);
					const disabled = mergeBusy || resetBusy || branchCreateBusy || cherryPickBusy || revertBusy || menu.confirmMode !== null || branchCreate !== null || onMergeCommit === null;
					return react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-item",
						ref: (el) => { menuItemRefs.current[3] = el; }, disabled,
						onClick: () => setMenu((prev) => prev === null ? prev : { ...prev, confirmMode: "merge" }),
					}, react.createElement(Icon, { name: "git-merge", size: 13 }), react.createElement("span", null, mergeLabel));
				};
				/**
				 * v0.29.0：cherry pick / git revert 菜单项。
				 * 操作进行中、预检未完成或游离 HEAD 时置灰；git revert 遇到合并提交时也置灰并说明原因。
				 */
				const renderCommitActionItem = (key, labelKey, iconName, handler) => {
					if (menu === null) return null;
					const preflightBlocked = menu.reset?.code === "operation-in-progress" || menu.reset?.code === "detached-head" || (onResetStatus !== null && menu.reset?.allowed === null);
					const mergeBlocked = key === "revert" && Array.isArray(menu.commit?.parents) && menu.commit.parents.length > 1;
					const disabled = mergeBusy || resetBusy || branchCreateBusy || cherryPickBusy || revertBusy || menu.confirmMode !== null || branchCreate !== null || handler === null || preflightBlocked || mergeBlocked;
					const blockedTitle = menu.reset?.code === "operation-in-progress" ? t("gitOperationInProgress") : menu.reset?.code === "detached-head" ? t("gitCurrentBranchRequired") : mergeBlocked ? t("gitMergeCommitUnsupported") : undefined;
					return react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-item", key, disabled,
						title: blockedTitle,
						onClick: () => {
							if (disabled) return;
							const target = menu.commit;
							closeMenu(false);
							if (target !== null && target !== undefined && typeof target.hash === "string" && target.hash !== "") handler(target);
						},
					}, react.createElement(Icon, { name: iconName, size: 13 }), react.createElement("span", null, t(labelKey)));
				};
				/** 「从此处创建分支」：收起态为普通菜单项，展开态在原位替换为 输入框 + 取消/确认图标按钮。 */
				const cancelBranchCreate = () => {
					setMenu((prev) => prev === null ? prev : { ...prev, branchCreate: null });
					menuItemRefs.current[5]?.focus();
				};
				branchCreateOpenRef.current = branchCreate !== null;
				const createBranchHere = async () => {
					if (menu === null || branchCreate === null || branchCreateBusy || onCreateBranch === null) return;
					const name = branchCreate.text.trim();
					if (name === "") return;
					// 失败时不关闭菜单：输入行保持展开且文本保留，便于改名后重试
					const succeeded = await onCreateBranch(menu.commit, name, branchCreate.switchToNew === true);
					if (succeeded === true) closeMenu(false);
				};
				const renderBranchCreateItem = () => {
					if (menu === null) return null;
					// 守卫复用菜单打开时已有的 reset-status 预检：Git 续作进行中，或首次检查未返回时置灰
					const blocked = menu.reset?.code === "operation-in-progress" || (onResetStatus !== null && menu.reset?.allowed === null);
					if (branchCreate !== null) {
						const text = branchCreate.text;
						return react.createElement("div", { className: "hud-git-menu-branch-create", key: "branch-create" },
							react.createElement("div", { className: "hud-git-menu-branch-create-row" },
								react.createElement("input", {
									...IME_INPUT_PROPS,
									type: "text",
									className: "hud-branch-add-input",
									value: text,
									autoFocus: true,
									disabled: branchCreateBusy,
									placeholder: t("gitBranchAddPlaceholder"),
									"aria-label": t("gitBranchCreateHere"),
									onChange: (event) => setMenu((prev) => prev === null || prev.branchCreate === null || prev.branchCreate === undefined ? prev : { ...prev, branchCreate: { ...prev.branchCreate, text: event.target.value } }),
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
								}, react.createElement(Icon, { name: "check", size: 14 }))),
							react.createElement("label", { className: "hud-branch-switch-option hud-git-menu-branch-switch" },
								react.createElement("input", {
									type: "checkbox",
									className: "hud-branch-switch-checkbox",
									checked: branchCreate.switchToNew === true,
									disabled: branchCreateBusy,
									onChange: (event) => setMenu((prev) => prev === null || prev.branchCreate === null || prev.branchCreate === undefined ? prev : { ...prev, branchCreate: { ...prev.branchCreate, switchToNew: event.target.checked === true } }),
								}),
								react.createElement("span", { className: "hud-branch-switch-label" }, t("gitBranchSwitchToNew"))));
					}
					const disabled = mergeBusy || resetBusy || branchCreateBusy || cherryPickBusy || revertBusy || menu.confirmMode !== null || onCreateBranch === null || blocked;
					return react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-item",
						ref: (el) => { menuItemRefs.current[5] = el; }, disabled,
						title: blocked ? t("gitBranchCreateBlocked") : undefined,
						onClick: () => setMenu((prev) => prev === null ? prev : { ...prev, branchCreate: { text: "", switchToNew: false } }),
					}, react.createElement(Icon, { name: "git-branch", size: 13 }), react.createElement("span", null, t("gitBranchCreateHere")));
				};
				const executeReset = async (mode) => {
					if (menu === null || menu.reset?.allowed !== true || menu.confirmMode !== mode || resetBusy || mergeBusy || branchCreateBusy || cherryPickBusy || revertBusy || onResetCommit === null) return;
					const result = await onResetCommit(menu.commit, mode, menu.reset.revision);
					if (result === true || result === "stale") closeMenu(false);
				};
				const renderResetItem = (mode, labelKey) => {
					if (menu === null) return null;
					if (menu.confirmMode === mode) {
						return renderMenuConfirmation(mode, () => executeReset(mode), resetBusy || mergeBusy || branchCreateBusy || cherryPickBusy || revertBusy, mode === "hard" ? t("gitResetHardWarning") : undefined);
					}
					const disabled = resetBusy || mergeBusy || branchCreateBusy || cherryPickBusy || revertBusy || menu.reset?.allowed !== true || menu.confirmMode !== null || branchCreate !== null || onResetCommit === null;
					const title = menu.reset?.allowed === true ? undefined : resetAvailabilityText(menu.reset);
					return react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-item", key: mode, disabled, title,
						onClick: () => setMenu((prev) => prev === null ? prev : { ...prev, confirmMode: mode }),
					}, react.createElement(Icon, { name: "revert", size: 13 }), react.createElement("span", null, t(labelKey)));
				};

				const menuOverlay = menu === null || mergePickerOpen ? null : react.createElement("div", { className: "hud-git-menu hud-git-graph-menu", role: "menu", onKeyDown: focusMenuItem, ref: menuRef, style: { left: menu.x, top: menu.y } },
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
					renderCommitActionItem("cherry-pick", "gitCherryPick", "cherry-pick", onCherryPick),
					renderBranchCreateItem(),
					react.createElement("div", { className: "hud-git-menu-divider" }),
					renderCommitActionItem("revert", "gitRevertCommit", "revert", onRevertCommit),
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
				// 沿用 HUD 的本地时间格式，旧宿主未提供时间时省略整行。
				const tipCreatedAt = hudCreatedLabel(tip?.commit.committedAt);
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
						"data-placement": tip.placement ?? "below",
						role: "tooltip",
						onMouseEnter: cancelTipClose,
						onMouseLeave: scheduleTipClose,
					},
						react.createElement("div", { className: "hud-git-tip-subject" }, tip.commit.message || tip.commit.subject),
						tipRefs.length === 0 ? null : react.createElement("div", { className: "hud-git-tip-refs" },
								tipRefs.map((ref) => {
									const checkoutLabel = gitBranchCheckoutLabel(ref, props.worktreeBases, t);
									return react.createElement("span", {
										className: "hud-git-ref hud-git-tip-ref",
										"data-kind": ref.kind,
										key: `${ref.kind}:${ref.text}`,
									},
										ref.kind === "branch" ? react.createElement(BranchIcon, { size: 11 }) : null,
										react.createElement("span", { className: "hud-git-tip-ref-text" }, ref.text),
										checkoutLabel === "" ? null : react.createElement("span", { className: "hud-git-tip-ref-checkout" }, `(${checkoutLabel})`));
								})),
						react.createElement("div", { className: "hud-git-tip-meta" },
							`${tip.commit.hash} · ${tip.commit.date}`),
						tipCreatedAt === null ? null : react.createElement("time", {
							className: "hud-git-tip-meta", dateTime: tip.commit.committedAt,
						}, tipCreatedAt)), document.body),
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
			 * v0.25.3：git graph 悬停框只放在对应提交行的上方或下方（纯函数）。
			 * 优先放在下方；下方空间不足预计高度时翻到上方，两侧都不足预计高度则选更宽敞的一侧。
			 * 水平方向以提交行左边为基准并限制在视口安全边距内，纵向绝不覆盖提交行本身。
			 * @param {{left:number,right:number,top:number,bottom:number}} anchorRect 提交行矩形。
			 * @param {number} viewportWidth 视口宽度。
			 * @param {number} viewportHeight 视口高度。
			 * @param {number} maxWidth 提示框期望最大宽度。
			 * @param {number} estimatedHeight 预计内容高度，默认 96px。
			 * @returns {{left:number,top?:number,bottom?:number,maxWidth:number,maxHeight:number,placement:"above"|"below"}|null}
			 */
			function gitGraphTipPlacement(anchorRect, viewportWidth, viewportHeight, maxWidth, estimatedHeight = 96) {
				const margin = HUD_HOVERCARD_MARGIN;
				const gap = HUD_HOVERCARD_GAP;
				const values = [anchorRect?.left, anchorRect?.right, anchorRect?.top, anchorRect?.bottom, viewportWidth, viewportHeight, maxWidth];
				if (!values.every((value) => Number.isFinite(value))) return null;
				if (viewportWidth <= 0 || viewportHeight <= 0 || maxWidth <= 0) return null;
				if (anchorRect.right < anchorRect.left || anchorRect.bottom < anchorRect.top) return null;
				const width = Math.floor(Math.min(maxWidth, viewportWidth - margin * 2));
				if (width < 80) return null;
				const left = Math.max(margin, Math.min(Math.round(anchorRect.left), Math.round(viewportWidth - margin - width)));
				const spaceBelow = Math.floor(viewportHeight - anchorRect.bottom - gap - margin);
				const spaceAbove = Math.floor(anchorRect.top - gap - margin);
				if (spaceBelow < 40 && spaceAbove < 40) return null;
				const estimated = Number.isFinite(estimatedHeight) && estimatedHeight > 0 ? Math.max(40, estimatedHeight) : 96;
				// 下方够放则优先下方；否则上方够放就翻到上方；两侧都不够时选空间更大的一侧。
				const placeBelow = spaceBelow >= estimated || (spaceAbove < estimated && spaceBelow >= spaceAbove);
				if (placeBelow) {
					return {
						placement: "below",
						left,
						top: Math.round(anchorRect.bottom + gap),
						maxWidth: width,
						maxHeight: Math.max(40, spaceBelow),
					};
				}
				return {
					placement: "above",
					left,
					bottom: Math.round(viewportHeight - anchorRect.top + gap),
					maxWidth: width,
					maxHeight: Math.max(40, spaceAbove),
				};
			}

			/**
			 * 从 git graph 提交行或抽屉文件行读取实际位置并生成上方/下方悬停框样式。
			 * 行矩形、视口或入参不可用时返回 null，由调用方省略提示框。
			 */
			function gitGraphTipStyle(anchorEl, maxWidth) {
				if (anchorEl === null || anchorEl === undefined || typeof anchorEl.getBoundingClientRect !== "function") return null;
				const viewportWidth = globalThis.innerWidth ?? globalThis.window?.innerWidth;
				const viewportHeight = globalThis.innerHeight ?? globalThis.window?.innerHeight;
				if (!Number.isFinite(viewportWidth) || !Number.isFinite(viewportHeight)) return null;
				return gitGraphTipPlacement(anchorEl.getBoundingClientRect(), viewportWidth, viewportHeight, maxWidth);
			}

			/**
			 * v0.27.3：浮窗 / 侧边栏页面的悬停框改为在鼠标位置左右两侧展开（纯函数）。
			 * 优先放在鼠标右侧；右侧放不下首选可读宽度时换到左侧；两侧都不足时选空间更大的一侧。
			 * 横向按所选一侧的可用空间收敛最大宽度；纵向以鼠标高度为上沿并在视口内夹取，
			 * 同时给出最大高度，配合 overflow-y:auto 保证内容不越出提示框或被页面截断。
			 * @param {number} pointerX 鼠标视口横坐标。
			 * @param {number} pointerY 鼠标视口纵坐标。
			 * @param {number} viewportWidth 视口宽度。
			 * @param {number} viewportHeight 视口高度。
			 * @param {number} maxWidth 提示框期望最大宽度。
			 * @param {number} estimatedHeight 预计内容高度，默认 180px。
			 * @returns {{placement:"left"|"right",left?:number,right?:number,top:number,maxWidth:number,maxHeight:number}|null}
			 */
			function hudPointerTipPlacement(pointerX, pointerY, viewportWidth, viewportHeight, maxWidth, estimatedHeight = 180) {
				const margin = HUD_HOVERCARD_MARGIN;
				const gap = HUD_HOVERCARD_GAP;
				const values = [pointerX, pointerY, viewportWidth, viewportHeight, maxWidth];
				if (!values.every((value) => Number.isFinite(value))) return null;
				if (viewportWidth <= 0 || viewportHeight <= 0 || maxWidth <= 0) return null;
				const widthLimit = Math.floor(Math.min(maxWidth, viewportWidth - margin * 2));
				if (widthLimit < 80) return null;
				const x = Math.min(Math.max(pointerX, margin), Math.max(margin, viewportWidth - margin));
				const y = Math.min(Math.max(pointerY, margin), Math.max(margin, viewportHeight - margin));
				const spaceRight = Math.floor(viewportWidth - x - gap - margin);
				const spaceLeft = Math.floor(x - gap - margin);
				// 优先选能放下完整卡片的一侧，窄窗口取较宽的一边。
				const side = spaceRight >= widthLimit || spaceRight >= spaceLeft ? "right" : "left";
				const available = side === "right" ? spaceRight : spaceLeft;
				if (available < 80) return null;
				const width = Math.max(80, Math.min(widthLimit, available));
				const verticalRoom = Math.max(80, viewportHeight - margin * 2);
				const estimated = Number.isFinite(estimatedHeight) && estimatedHeight > 0
					? Math.max(80, Math.min(estimatedHeight, verticalRoom))
					: Math.min(180, verticalRoom);
				const top = Math.max(margin, Math.min(Math.round(y - gap), Math.round(viewportHeight - margin - estimated)));
				const horizontal = side === "right"
					? { left: Math.round(x + gap) }
					: { right: Math.round(viewportWidth - x + gap) };
				return {
					placement: side,
					...horizontal,
					top,
					maxWidth: width,
					maxHeight: Math.max(80, Math.floor(viewportHeight - top - margin)),
				};
			}

			/**
			 * 读取鼠标事件的视口坐标；事件缺少坐标（键盘或测试触发）时退回触发元素中心。
			 * @param {MouseEvent|null|undefined} event 鼠标事件。
			 * @param {Element|null|undefined} anchorEl 触发元素。
			 * @returns {{x:number,y:number}|null}
			 */
			function hudPointerOf(event, anchorEl) {
				if (Number.isFinite(event?.clientX) && Number.isFinite(event?.clientY)) return { x: event.clientX, y: event.clientY };
				if (anchorEl === null || anchorEl === undefined || typeof anchorEl.getBoundingClientRect !== "function") return null;
				const rect = anchorEl.getBoundingClientRect();
				if (![rect?.left, rect?.top].every((value) => Number.isFinite(value))) return null;
				const right = Number.isFinite(rect.right) ? rect.right : rect.left;
				const bottom = Number.isFinite(rect.bottom) ? rect.bottom : rect.top;
				return { x: (rect.left + right) / 2, y: (rect.top + bottom) / 2 };
			}

			/**
			 * v0.27.3：以鼠标位置为锚点生成左右侧悬停框样式（浮窗 / 侧边栏）。
			 * 坐标或视口不可用时返回 null，由调用方省略提示框。
			 * @param {{x:number,y:number}|null|undefined} pointer 鼠标视口坐标。
			 * @param {number} maxWidth 提示框期望最大宽度。
			 * @param {number} estimatedHeight 预计内容高度。
			 * @returns {object|null} 固定定位样式片段（含 placement）。
			 */
			function hudPointerTipStyle(pointer, maxWidth, estimatedHeight = 180) {
				if (pointer === null || pointer === undefined) return null;
				const viewportWidth = globalThis.innerWidth ?? globalThis.window?.innerWidth;
				const viewportHeight = globalThis.innerHeight ?? globalThis.window?.innerHeight;
				if (!Number.isFinite(viewportWidth) || !Number.isFinite(viewportHeight)) return null;
				return hudPointerTipPlacement(pointer.x, pointer.y, viewportWidth, viewportHeight, maxWidth, estimatedHeight);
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
						toast(savedText, "success");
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
					head: snapshot.head ?? null,
					root: snapshot.root ?? "",
					prefix: snapshot.prefix ?? "",
					changed: snapshot.changedCount ?? files.length,
					counts: snapshot.counts ?? null,
					revertable: snapshot.revertable ?? 0,
					revertRevision: snapshot.revertRevision ?? null,
					files: files.map((file) => [file?.path, file?.status, file?.staged === true, file?.unstaged === true,
						file?.intentToAdd === true, file?.added ?? null, file?.deleted ?? null, file?.untrackedCounted === true,
						file?.mtime ?? 0, file?.stagedStats, file?.unstagedStats, snapshot.revertRevision ? null : file?.revertRevision]),
				});
			}

			const GIT_COLLAPSED_DIRS = new Set();
			const SESSION_ENVIRONMENT_ROWS = "conversation.session.panel.environment.row";

			function readSessionEnvironmentRows(slots) {
				return slots?.entriesOfSlot?.(SESSION_ENVIRONMENT_ROWS) ?? slots?.entries?.(SESSION_ENVIRONMENT_ROWS);
			}

			/** 官方打开参数只接收路径。用官方标签页的 Store 切到点击文件所属的暂存范围。 */
			function setOfficialGitDiffScope(sidebar, sessionId, address, group) {
				const slots = ctx.get?.("slots") ?? ctx.slots;
				const entries = slots?.entriesOfSlot?.("sidebar.right.pane.tab") ?? slots?.entries?.("sidebar.right.pane.tab");
				const entry = entries?.find((row) => row.options?.key === "@deepseek-ai/dsh-experimental-client-ui-forge/changes");
				const tab = sidebar?.tabsIn?.(sessionId)?.find((row) => row.kind === "forge-changes" && row.contentId === address);
				if (!entry || !tab) return;
				const host = slots?.hostFace?.();
				const binding = host?.scope?.("session")?.current?.getSnapshot?.();
				if (binding?.key !== sessionId) return;
				const store = host.storeOf?.(entry, binding);
				const actions = store?.actions;
				if (typeof actions?.scoped !== "function" || typeof actions.navigated !== "function") return;
				const choices = store.getSnapshot()?.byTab?.[tab.id];
				// 新标签尚未渲染。先创建其选项，保留真实的导航版本给官方组件定位文件。
				if (!choices) actions.navigated(tab.id, -1);
				if (choices?.head != null) actions.headed?.(tab.id, null);
				const scope = group === "staged" ? "staged" : "unstaged";
				if (choices?.scope !== scope) actions.scoped(tab.id, scope);
				// 用户此前选择的分类、过滤条件或隐藏测试文件可能遮住本次指定的文件。
				if (choices?.lens && choices.lens !== "all") actions.lensed?.(tab.id, "all");
				if (choices?.filterLens != null) actions.filtered?.(tab.id, null);
				if (choices?.hideTests) actions.toggledTests?.(tab.id);
			}

			function openOfficialGitFileDiff(sessionId, path, group) {
				if (!sessionId || typeof path !== "string" || path === "") return false;
				try {
					const forge = ctx.get?.("forgeChanges");
					if (typeof forge?.open !== "function" || typeof forge.address !== "function") return false;
					const target = { sessionId, source: { kind: "local" } };
					const address = forge.address(target);
					// Git 快照与 Forge diff 都使用仓库根相对路径，直接传递未经编码的文件名。
					forge.open(target, { path });
					try {
						setOfficialGitDiffScope(ctx.get?.("sidebarRight"), sessionId, address, group);
					} catch { /* 旧版渲染器无法切换范围时仍使用官方的文件导航。 */ }
					return true;
				} catch { return false; }
			}

			/** 读取官方会话面板的行样式作用域，CSS Modules 的类名随 DSH 打包变化。 */
			function officialSessionRowScope(doc) {
				for (const sheet of [...(doc?.styleSheets ?? []), ...(doc?.adoptedStyleSheets ?? [])]) {
					let rules;
					try { rules = sheet.cssRules; } catch { continue; }
					for (const rule of rules ?? []) {
						const match = rule.selectorText?.match(/(?:^|,)\s*\.([\w-]+)\s+:where\(\[data-session-panel-row\]\)(?:\s*,|$)/u);
						if (match) return match[1];
					}
				}
				return null;
			}

			function readOfficialLocalChanges(entries, sessionId, locale, doc) {
				const row = entries?.find((entry) => entry?.options?.id === "forge.local");
				if (typeof row?.component !== "function" || typeof row.inject !== "function" || !row.locale) return null;
				const styleScope = officialSessionRowScope(doc);
				if (styleScope === null) return null;
				try {
					const face = row.inject(sessionId);
					const panel = face?.hooks?.panel;
					if (typeof panel?.getSnapshot !== "function" || typeof panel.subscribe !== "function"
						|| typeof face.viewLocalChanges !== "function" || typeof face.createChangeRequest !== "function") return null;
					// 官方签出行负责首次刷新；这里沿用同一会话的刷新入口与节流。
					const checkout = entries.find((entry) => entry?.options?.id === "forge.checkout");
					return {
						Component: row.component,
						styleScope,
						panel,
						t: locale.bind(row.locale),
						viewLocalChanges: face.viewLocalChanges,
						createChangeRequest: face.createChangeRequest,
						refresh: checkout?.inject?.(sessionId)?.refreshIfStale,
					};
				} catch { return null; }
			}

			/**
			 * 官方「本地变更」插件是否已启用：启用后会向会话环境行槽位注册 forge.local 行。
			 * 供设置页判断「本地变更」按钮设置项是否可配置（未启用时置灰）。
			 */
			function officialLocalChangesAvailable(slots) {
				const entries = readSessionEnvironmentRows(slots);
				const row = entries?.find((entry) => entry?.options?.id === "forge.local");
				return typeof row?.component === "function" && typeof row?.inject === "function";
			}

			function OfficialLocalChanges({ sessionId, git }) {
				const slots = ctx.get?.("slots") ?? ctx.slots;
				const [native, setNative] = react.useState(null);
				react.useEffect(() => {
					const sync = () => {
						const entries = readSessionEnvironmentRows(slots);
						setNative(readOfficialLocalChanges(entries, sessionId, ctx.locale, globalThis.document));
					};
					const stop = slots?.subscribe?.(SESSION_ENVIRONMENT_ROWS, sync);
					sync();
					return () => stop?.();
				}, [sessionId, slots]);
				const panel = native?.panel;
				const subscribe = react.useCallback((listener) => panel?.subscribe(listener) ?? (() => {}), [panel]);
				const read = react.useCallback(() => panel?.getSnapshot() ?? null, [panel]);
				const snapshot = typeof react.useSyncExternalStore === "function"
					? react.useSyncExternalStore(subscribe, read, read)
					: read();
				const refresh = native?.refresh;
				react.useEffect(() => {
					if (typeof refresh !== "function") return undefined;
					const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
					window.addEventListener("focus", refresh);
					document.addEventListener("visibilitychange", onVisible);
					return () => {
						window.removeEventListener("focus", refresh);
						document.removeEventListener("visibilitychange", onVisible);
					};
				}, [refresh]);
				// HUD 的暂存、撤销等操作改变快照后，让官方行刷新自己的统计。
				react.useEffect(() => { if (typeof refresh === "function") refresh(); }, [git, refresh]);
				if (native === null || snapshot === null) return null;
				return react.createElement("div", {
					className: native.styleScope,
					style: { display: "contents" },
					"data-hud-local-changes": "",
				}, react.createElement(native.Component, {
					sessionId,
					usePanel: (select) => select(snapshot),
					t: native.t,
					viewLocalChanges: native.viewLocalChanges,
					createChangeRequest: native.createChangeRequest,
					dismissOverlay: () => setHudOverlayOpen(false),
				}));
			}

			function hudContentSidebar(kind) {
				const sidebar = ctx.get?.("sidebarRight");
				const tabs = ctx.get?.("sidebarRightTabs");
				return typeof sidebar?.openContent === "function" && typeof sidebar.screen === "function"
					&& tabs?.get?.(kind) ? sidebar : null;
			}

			function openHudContentTab(kind, sessionId, content, options) {
				const sidebar = hudContentSidebar(kind);
				try {
					// 点击时检查宿主的当前会话，避免切页期间把内容打开到另一个会话。
					if (!sessionId || sidebar === null || sidebar.screen()?.sessionId !== sessionId) return false;
					sidebar.openContent(kind, content, options);
					return true;
				} catch { return false; }
			}

			function openGitFilesPanel(props) {
				const { sessionId, localChangesSessionId, cwd, gitView, sendSessionId, fileManager } = props;
				const content = { sessionId, localChangesSessionId, cwd, gitView, sendSessionId, fileManager };
				// 浮窗与侧栏共用一个标签键，切换展示位置时由宿主移动现有标签。
				const opened = openHudContentTab(GIT_FILES_TAB, localChangesSessionId, content, {
					destination: props.destination === "sidebar" ? "sidebar" : "float",
					key: JSON.stringify([sessionId, cwd]),
				});
				if (!opened) toast(t("gitFilesPanelUnavailable"), "info");
			}

			function GitFilesPanelTab({ useTabInfo }) {
				const { tab } = useTabInfo();
				const target = tab.navigation?.params;
				if (typeof target?.sessionId !== "string" || target.sessionId === "") return null;
				return react.createElement(GitFilesPanelContent, {
					key: JSON.stringify([target.sessionId, target.cwd]),
					target,
					visible: tab.visible,
					signal: tab.signal,
				});
			}

			function GitFilesPanelContent({ target, visible, signal }) {
				const { sessionId, cwd } = target;
				const [git, setGit] = react.useState(() => moduleSnapshots.get(`git:${cwd || sessionId}`) ?? null);
				const [gitError, setGitError] = react.useState(null);
				const [gitView, setGitView] = react.useState(() => normalizeGitView(target.gitView));
				// v0.26.1：面板头部的刷新按钮复用同一套轮询函数，并单独显示读取中的忙碌态。
				const [refreshing, setRefreshing] = react.useState(false);
				const revision = react.useRef(0);
				const refreshRef = react.useRef(null);
				const aliveRef = react.useRef(true);
				const accept = react.useCallback((snapshot) => {
					setGit((previous) => gitSnapshotKeyOf(previous) === gitSnapshotKeyOf(snapshot) ? previous : snapshot);
					setGitError(null);
				}, []);
				react.useEffect(() => {
					aliveRef.current = true;
					return () => { aliveRef.current = false; };
				}, []);
				react.useEffect(() => {
					if (!visible) return undefined;
					let active = true;
					const refresh = singleFlight(async () => {
						const request = revision.current;
						try {
							const snapshot = await call("git", { sessionId, cwd });
							if (active && !signal?.aborted && request === revision.current) accept(snapshot);
						} catch (error) {
							if (active && !signal?.aborted && request === revision.current) setGitError(error);
						}
					});
					refreshRef.current = refresh;
					void refresh();
					const timer = window.setInterval(refresh, 5000);
					return () => {
						active = false;
						if (refreshRef.current === refresh) refreshRef.current = null;
						window.clearInterval(timer);
					};
				}, [sessionId, cwd, visible, signal, accept]);
				const manualRefresh = react.useCallback(() => {
					const run = refreshRef.current;
					if (typeof run !== "function") return;
					setRefreshing(true);
					Promise.resolve(run()).catch(() => {}).finally(() => {
						if (aliveRef.current) setRefreshing(false);
					});
				}, []);
				react.useEffect(() => {
					setGitView(normalizeGitView(target.gitView));
					gitFilesViewListeners.add(setGitView);
					return () => gitFilesViewListeners.delete(setGitView);
				}, [target.gitView]);

				const onGit = react.useCallback((result) => {
					// 写入完成后拒收旧轮询结果，避免暂存或撤销操作被在途快照覆盖。
					const request = ++revision.current;
					const current = () => !signal?.aborted && request === revision.current;
					if (!current()) return;
					if (result?.refreshRequired !== true) {
						accept(result);
						return;
					}
					void call("git", { sessionId, cwd }).then((snapshot) => {
						if (current()) accept(snapshot);
					}, (error) => {
						if (current()) toast(interpolate(t("gitWriteRefreshFailed"), { detail: error?.message ?? String(error) }), "warn");
					});
				}, [sessionId, cwd, signal, accept]);
				// 订阅其它 Git 视图的写入广播：HUD 内提交或暂存后，浮窗 / 侧栏立刻刷新而不等 5s 轮询。
				react.useEffect(() => subscribeGitSnapshot({
					handler: onGit,
					sessionId: sessionId ?? "",
					cwd: cwd ?? "",
				}), [onGit, sessionId, cwd]);
				return react.createElement(GitModule, { ...target, filesOnly: true, git, gitError: git === null ? gitError : null, gitView, onGit, onRefresh: manualRefresh, refreshing });
			}

			function GitFilesPanelTrigger(props) {
				const scope = react.useMemo(() => officialSessionRowScope(globalThis.document), []);
				return react.createElement("div", { className: scope ?? "hud-git-files-row-fallback", style: { display: "contents" } },
					react.createElement("div", { className: "hud-git-files-row", "data-session-panel-row": "" },
						react.createElement("button", {
							type: "button",
							"data-row-part": "body",
							onClick: props.onClick,
						},
							react.createElement("span", { "data-row-part": "icon" }, react.createElement(Icon, { name: "git-adjustment", size: 16 })),
							react.createElement("span", { "data-row-part": "content" }, t("gitFilesOpenPanel"))),
						react.createElement("span", { "data-row-part": "trailing", "aria-hidden": "true" },
							activityTrailingIcon("IconRightUpOutlineRegular", "\u2197"))));
			}

			// v0.28.1：分支菜单改成贴在 HUD 面板外侧的浮层，宽度与悬停卡片一致，高度受限后可滚动。
			const BRANCH_MENU_WIDTH = 260;
			const BRANCH_MENU_MAX_HEIGHT = 320;

			function GitModule(props) {
				// 所有 Git 请求与面板轮询共用相同的目标，包括没有代理会话的新主目录。
				const gitTarget = { sessionId: props.sessionId, cwd: props.cwd,
					...(props.workspaceId ? { workspaceId: props.workspaceId } : {}) };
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
				// v0.28.0：graph 首屏预取缓存与加载序号，复开时先展示上次列表并后台刷新，切会话/目录后失效。
				const graphScopeKey = `${props.sessionId ?? ""}\u0000${props.cwd ?? ""}\u0000${props.workspaceId ?? ""}`;
				const graphScopeKeyRef = react.useRef(graphScopeKey);
				const graphPrefetchRef = react.useRef({ key: "", at: 0, promise: null });
				const graphLoadSeqRef = react.useRef(0);
				react.useEffect(() => {
					if (graphScopeKeyRef.current === graphScopeKey) return;
					graphScopeKeyRef.current = graphScopeKey;
					graphPrefetchRef.current = { key: "", at: 0, promise: null };
					graphLoadSeqRef.current += 1;
					setGraphOpen(false);
					setBranchMenu(null);
					setGraphState({ commits: null, currentBranch: undefined, error: "", hasMore: false, loadingMore: false, loadError: "" });
					setMergeConflict(null);
					mergeConflictFillingRef.current = false;
				}, [graphScopeKey]);
				/** 页面级合并目标选择器：与提交右键菜单分离，按钮固定在 graph 顶栏下方。 */
				const [graphMergePicker, setGraphMergePicker] = react.useState(null);
				const graphMergePickerReq = react.useRef(0);
				const graphMergePickerRef = react.useRef(null);
				const graphMergeBtnRef = react.useRef(null);
				// v0.22.3：「定位到 Head」按钮的点击序号，递增后由 GitGraphView 滚动到当前 HEAD。
				const [headLocateNonce, setHeadLocateNonce] = react.useState(0);
				const [mergeBusy, setMergeBusy] = react.useState(false);
				const [mergeBranchConfirm, setMergeBranchConfirm] = react.useState(null);
				const [mergeBranchBusy, setMergeBranchBusy] = react.useState(false);
				/** v0.29.0：合并冲突弹窗数据（null=关闭）与解决提示词填入中的忙碌态。 */
				const [mergeConflict, setMergeConflict] = react.useState(null);
				const [mergeConflictBusy, setMergeConflictBusy] = react.useState(false);
				const mergeConflictFillingRef = react.useRef(false);
				const [resetBusy, setResetBusy] = react.useState(false);
				const [cherryPickBusy, setCherryPickBusy] = react.useState(false);
				const [revertBusy, setRevertBusy] = react.useState(false);
				const [branchCreateBusy, setBranchCreateBusy] = react.useState(false);
				const openBtnRef = react.useRef(null);
				const closeBtnRef = react.useRef(null);
				/** 分支切换：下拉菜单位置（null=关闭）/ 分支列表（null=加载中）/ 错误 / 切换中的分支名 */
				const [branchMenu, setBranchMenu] = react.useState(null);
				const [branchList, setBranchList] = react.useState(null);
				/** v0.27.11：分支菜单的工作树检出元数据（旧宿主为空数组时平铺）。 */
				const [branchWorktrees, setBranchWorktrees] = react.useState([]);
				/** 分支菜单底部「合并到主目录当前分支」所需的可用性；null=加载中，error 字段表示读取失败。 */
				const [branchMergeOptions, setBranchMergeOptions] = react.useState(null);
				const branchMergeReq = react.useRef(0);
				const [branchError, setBranchError] = react.useState("");
				const [branchBusy, setBranchBusy] = react.useState(null);
				const branchBtnRef = react.useRef(null);
				const branchMenuRef = react.useRef(null);
				/** v0.29.0：本次打开分支菜单的触发按钮；支持从 Git 图谱工具栏打开并相对该按钮定位。 */
				const branchMenuAnchorRef = react.useRef(null);
				const branchAddInputRef = react.useRef(null);
				/** 添加分支：输入框展开 / 输入文本 / 提交中 */
				const [branchAddOpen, setBranchAddOpen] = react.useState(false);
				const [branchAddText, setBranchAddText] = react.useState("");
				const [branchAddBusy, setBranchAddBusy] = react.useState(false);
				/** v0.29.0：创建分支时可勾选创建后切换；默认不切换，保持当前分支。 */
				const [branchAddSwitch, setBranchAddSwitch] = react.useState(false);
				/** v0.29.0：分支行内重命名（原分支名 + 当前输入文本）与提交中状态。 */
				const [branchRename, setBranchRename] = react.useState(null);
				const [branchRenameBusy, setBranchRenameBusy] = react.useState(false);
				/** v0.22.0：分支删除的行内二次确认（记录待删分支名）。 */
				const [branchDeleteConfirm, setBranchDeleteConfirm] = react.useState(null);
				/** v0.28.0：仓库态标题/分支行的目录信息悬停卡片；与变更文件悬停框共用交互规则。 */
				const [checkoutTip, setCheckoutTip] = react.useState(null);
				/** v0.28.1：分支行右侧「...」菜单（查看分支、定位目录、复制路径）。 */
				const [branchMoreMenu, setBranchMoreMenu] = react.useState(null);
				const checkoutTipTimer = react.useRef(null);
				const checkoutTipCloseTimer = react.useRef(null);
				const checkoutKind = isRepo ? gitCheckoutKindOf(props, branchWorktrees, t) : null;
				const checkoutPath = isRepo && typeof props.git?.root === "string" ? props.git.root : "";
				const checkoutHeadText = isRepo ? gitHeadTextOf(props.git, t) : "";
				const clearCheckoutTipNow = () => {
					if (checkoutTipTimer.current !== null) {
						globalThis.clearTimeout(checkoutTipTimer.current);
						checkoutTipTimer.current = null;
					}
					cancelHoverTipClose(checkoutTipCloseTimer, globalThis);
					setCheckoutTip(null);
				};
				const cancelCheckoutTipClose = () => cancelHoverTipClose(checkoutTipCloseTimer, globalThis);
				/** 离开热区/卡片：已展示的延迟收起，尚未显示的立即取消。 */
				const scheduleCheckoutTipClose = () => {
					if (checkoutTip === null) {
						if (checkoutTipTimer.current !== null) {
							globalThis.clearTimeout(checkoutTipTimer.current);
							checkoutTipTimer.current = null;
						}
						return;
					}
					armHoverTipClose(checkoutTipCloseTimer, globalThis, () => setCheckoutTip(null));
				};
				/** 悬停 200ms 后显示双行卡片；卡片移入由自身事件取消延迟收起。 */
				const showCheckoutTip = (event) => {
					if (!isRepo || checkoutKind === null) return;
					if (branchMenu !== null || branchMoreMenu !== null) return;
					cancelCheckoutTipClose();
					if (checkoutTip !== null) return;
					const anchorEl = event?.currentTarget ?? null;
					if (checkoutTipTimer.current !== null) globalThis.clearTimeout(checkoutTipTimer.current);
					checkoutTipTimer.current = globalThis.setTimeout(() => {
						checkoutTipTimer.current = null;
						if (anchorEl?.isConnected === false) return;
						// 与名称/待办等模块悬停框一致：贴 HUD 面板外侧展示，宽度与排版对齐官方 HoverCard。
						const style = hudOutsideTipStyle(anchorEl, 244);
						if (style === null) return;
						setCheckoutTip({ style, branch: checkoutHeadText, kindLabel: checkoutKind.label, path: checkoutPath });
					}, FILE_TIP_DELAY_MS);
				};
				/**
				 * Git 写操作完成后的统一出口：本视图刷新自己的快照，同时广播给其它 Git 视图。
				 * 修复 HUD 内提交后变更文件浮窗 / 侧栏仍显示提交前列表、等 5s 轮询才刷新的问题。
				 */
				const emitGitResult = (result) => {
					if (typeof props.onGit === "function") props.onGit(result);
					publishGitSnapshot(result, {
						handler: props.onGit,
						sessionId: props.sessionId ?? "",
						cwd: props.cwd ?? "",
					});
				};

				const closeMergeBranchConfirm = () => { if (mergeBranchBusy) return; setMergeBranchConfirm(null); };
				/** v0.29.0：合并冲突弹窗关闭与打开；填入提示词期间禁止关闭。 */
				const closeMergeConflict = () => { if (mergeConflictFillingRef.current) return; setMergeConflict(null); };
				const openMergeConflict = (conflict) => {
					if (mergeConflictFillingRef.current) return;
					setMergeBranchConfirm(null);
					setMergeConflict(conflict);
				};
				const requestMergeBranch = (target, options, toMain) => {
					if (target === null || target === undefined || target.available !== true) return;
					if (options?.sourceAvailable === false) return;
					const current = options?.current ?? {};
					const worktree = target.worktree ?? (toMain === true ? { path: options?.main?.path ?? "", main: true } : null);
					setMergeBranchConfirm({
						sourceBranch: typeof current.branch === "string" && current.branch !== "" ? current.branch : props.git?.branch ?? "",
						targetBranch: typeof target.name === "string" && target.name !== "" ? target.name : options?.main?.branch ?? "",
						targetPath: typeof worktree?.path === "string" ? worktree.path : "",
						targetMain: toMain === true || worktree?.main === true,
						targetTemporary: toMain !== true && worktree === null,
						toMain: toMain === true,
						sourceDirty: current.dirty === true,
					});
				};
				const confirmMergeBranch = async () => {
					if (mergeBranchConfirm === null || mergeBranchBusy) return;
					const current = mergeBranchConfirm;
					setMergeBranchBusy(true);
					try {
						const body = await call("git/merge-branch", { ...gitTarget, deferSnapshot: true, branch: current.targetBranch, ...(current.toMain ? { toMain: true } : {}) });
						emitGitResult(body);
						if (body.upToDate === true) toast(interpolate(t("gitMergeBranchUpToDate"), { source: current.sourceBranch, target: current.targetBranch }), "warn");
						else toast(interpolate(t("gitMergeBranchDone"), { source: current.sourceBranch, target: current.targetBranch }), "success");
						if (typeof body.cleanupWarning === "string" && body.cleanupWarning !== "") toast(interpolate(t("gitMergeCleanupWarning"), { detail: body.cleanupWarning }), "warn");
						setMergeBranchConfirm(null);
						if (graphOpen) {
							try {
								const page = await fetchGraphPage(0);
								setGraphState({ commits: page.commits, currentBranch: graphBranchOf(page), error: "", hasMore: page.hasMore === true, loadingMore: false, loadError: "" });
							} catch { /* 列表刷新失败不阻断成功提示 */ }
						}
					} catch (error) {
						if (error?.code === "merge-conflict") {
							// v0.29.0：冲突已自动回滚，改用弹窗列出文件并提供恢复提示词入口。
							openMergeConflict({
								kind: "branch",
								files: Array.isArray(error.files) ? error.files : [],
								sourceBranch: current.sourceBranch,
								targetBranch: current.targetBranch,
								targetPath: current.targetPath,
								targetMain: current.targetMain,
								targetTemporary: current.targetTemporary,
							});
						} else {
							const warnCodes = ["local-changes-conflict", "target-dirty", "main-dirty", "target-operation", "main-operation", "operation-in-progress", "detached-head"];
							toast(gitMergeErrorText(error, t), warnCodes.includes(error?.code) ? "warn" : "error");
						}
					} finally {
						setMergeBranchBusy(false);
					}
				};
				const openBranchMenu = (event, anchorOverride) => {
					event?.stopPropagation?.(); // 避免触发模块折叠
					clearCheckoutTipNow();
					const anchorEl = anchorOverride ?? event?.currentTarget ?? branchBtnRef.current ?? null;
					branchMenuAnchorRef.current = anchorEl;
					// v0.28.1：与会话等悬停框一致，优先贴在 HUD 面板外侧；没有外侧空间时回退到旧的下方浮层。
					const outside = hudOutsideTipStyle(anchorEl, BRANCH_MENU_WIDTH);
					if (outside !== null) {
						setBranchMenu({ ...outside, outside: true, ready: true });
					} else {
						const rect = typeof anchorEl?.getBoundingClientRect === "function" ? anchorEl.getBoundingClientRect() : null;
						const top = Number.isFinite(rect?.bottom) ? rect.bottom + 4 : 8;
						const left = Number.isFinite(rect?.left) ? rect.left : 8;
						// 打开即 hidden（ready=false）：位置由修正 effect 在列表加载完成后一次性算定再显示，杜绝闪现
						setBranchMenu({ top, left, outside: false, ready: false });
					}
					setBranchMoreMenu(null);
					setBranchList(null);
					setBranchError("");
					setBranchAddOpen(false);
					setBranchAddText("");
					setBranchAddBusy(false);
					setBranchAddSwitch(false);
					setBranchRename(null);
					setBranchRenameBusy(false);
					const mergeRequest = ++branchMergeReq.current;
					setBranchMergeOptions(null);
					call("git/merge-options", gitTarget)
						.then((body) => { if (branchMergeReq.current === mergeRequest) setBranchMergeOptions(body); })
						.catch((error) => { if (branchMergeReq.current === mergeRequest) setBranchMergeOptions({ error: error?.message ?? String(error) }); });
					call("git/branches", gitTarget)
						.then((body) => {
							setBranchList(Array.isArray(body?.branches) ? body.branches : []);
							setBranchWorktrees(Array.isArray(body?.worktrees) ? body.worktrees : []);
						})
						.catch((error) => { setBranchError(error?.message ?? String(error)); setBranchList([]); });
				};
				const toggleBranchMenu = (event) => {
					event.stopPropagation(); // 避免触发模块折叠
					if (branchMenu !== null) { closeBranchMenu(); return; }
					openBranchMenu(event);
				};
				const closeBranchMenu = () => { branchMenuAnchorRef.current = null; branchMergeReq.current += 1; setBranchMenu(null); setBranchList(null); setBranchError(""); setBranchDeleteConfirm(null); setBranchMergeOptions(null); setBranchAddOpen(false); setBranchAddText(""); setBranchAddBusy(false); setBranchAddSwitch(false); setBranchRename(null); setBranchRenameBusy(false); };
				/** v0.28.1：展开分支行右侧「...」菜单，含查看分支与官方目录操作。 */
				const openBranchMoreMenu = (event) => {
					event?.preventDefault?.();
					event?.stopPropagation?.();
					clearCheckoutTipNow();
					closeBranchMenu();
					const anchor = menuAnchorFrom(event);
					setBranchMoreMenu({ x: anchor.x, y: anchor.y });
				};
				/** v0.28.1：在文件管理器中定位当前仓库目录（与会话面板目录菜单同一能力）。 */
				const revealCheckoutRoot = async () => {
					if (checkoutPath === "") return;
					const failure = (error) => toast(interpolate(t("outputsRevealFailed"), { detail: error?.message ?? String(error) }), "error");
					try {
						const result = await officialRequestPathAction(ctx, checkoutPath, { action: "reveal" });
						if (result === undefined || result?.ok !== false) return;
					} catch { /* 官方失败时继续走下面的宿主路由 */ }
					if (props.git?.prefix === undefined || props.git.prefix === "") {
						try {
							await call("workspace/reveal-dir", { ...gitTarget, path: "." });
							return;
						} catch (error) {
							if (!/unknown method/i.test(String(error?.message ?? error))) { failure(error); return; }
						}
					}
					try { await call("workspace/reveal", { path: checkoutPath }); return; } catch (error) { failure(error); }
				};
				const resetBranchAdd = () => { setBranchAddOpen(false); setBranchAddText(""); setBranchAddBusy(false); setBranchAddSwitch(false); };
				const cancelBranchAdd = (event) => { event?.stopPropagation?.(); resetBranchAdd(); };
				const startBranchAdd = (event) => {
					event?.stopPropagation?.();
					if (branchBusy !== null) return;
					setBranchRename(null);
					setBranchDeleteConfirm(null);
					setBranchAddOpen(true);
				};
				const cancelBranchRename = (event) => {
					event?.stopPropagation?.();
					if (branchRenameBusy) return;
					setBranchRename(null);
				};
				const startBranchRename = (name) => {
					if (branchBusy !== null || branchRenameBusy) return;
					resetBranchAdd();
					setBranchDeleteConfirm(null);
					setBranchRename({ name, text: name });
				};
				const createBranch = async () => {
					const name = branchAddText.trim();
					if (name === "" || branchAddBusy) return;
					const shouldSwitch = branchAddSwitch === true;
					setBranchAddBusy(true);
					try {
						const snapshot = await call("git/create-branch", { ...gitTarget, deferSnapshot: true, branch: name, switch: shouldSwitch });
						emitGitResult(snapshot);
						toast(interpolate(t(shouldSwitch ? "gitBranchCreated" : "gitBranchCreatedKept"), { branch: name }), "success");
						if (graphOpen) await refreshGraphHome();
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
						const snapshot = await call("git/checkout", { ...gitTarget, deferSnapshot: true, branch: name });
						emitGitResult(snapshot);
						toast(interpolate(t("gitBranchSwitched"), { branch: name }), "success");
						if (graphOpen) await refreshGraphHome();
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
						const snapshot = await call("git/delete-branch", { ...gitTarget, deferSnapshot: true, branch: name });
						emitGitResult(snapshot);
						toast(interpolate(t("gitBranchDeleted"), { branch: name }), "success");
						setBranchDeleteConfirm(null);
						setBranchList((prev) => (Array.isArray(prev) ? prev.filter((item) => item !== name) : prev));
						if (graphOpen) await refreshGraphHome();
					} catch (error) {
						toast(interpolate(t("gitBranchDeleteFailed"), { detail: error?.message ?? String(error) }), "error");
					} finally {
						setBranchBusy(null);
					}
				};
				/** v0.29.0：分支行内重命名。成功后保留菜单并刷新分组与当前分支标记，失败保留输入便于重试。 */
				const renameBranch = async () => {
					if (branchRename === null || branchRenameBusy || branchBusy !== null) return;
					const from = branchRename.name;
					const to = branchRename.text.trim();
					if (to === from) { setBranchRename(null); return; }
					if (to === "") return;
					setBranchBusy(from);
					setBranchRenameBusy(true);
					try {
						const snapshot = await call("git/rename-branch", { ...gitTarget, deferSnapshot: true, branch: from, nextBranch: to });
						emitGitResult(snapshot);
						toast(interpolate(t("gitBranchRenamed"), { from, to }), "success");
						setBranchRename(null);
						setBranchList((prev) => (Array.isArray(prev) ? prev.map((item) => (item === from ? to : item)).sort() : prev));
						// 工作树分组与当前分支标记以宿主为准；刷新失败时保留本地更名结果。
						try {
							const body = await call("git/branches", gitTarget);
							if (Array.isArray(body?.branches)) setBranchList(body.branches);
							if (Array.isArray(body?.worktrees)) setBranchWorktrees(body.worktrees);
						} catch { /* 下次打开菜单会重新读取 */ }
						if (graphOpen) await refreshGraphHome();
					} catch (error) {
						toast(interpolate(t("gitBranchRenameFailed"), { detail: error?.message ?? String(error) }), "error");
					} finally {
						setBranchRenameBusy(false);
						setBranchBusy(null);
					}
				};
				const openMergeToMain = () => {
					if (branchMergeOptions === null || branchMergeOptions.error !== undefined) return;
					const options = branchMergeOptions;
					const main = options.main;
					if (options.current?.isMain !== false || main?.available !== true) return;
					closeBranchMenu();
					requestMergeBranch({ name: main.branch, available: true, worktree: { path: main.path, main: true } }, options, true);
				};
				/** v0.21.7（issue #3）：错误终态下的「重试」——立即重拉一次 git 快照，成功经 onGit 写回并清错误。 */
				const [retryBusy, setRetryBusy] = react.useState(false);
				const retryGit = async (event) => {
					event?.stopPropagation?.(); // 避免触发模块折叠
					if (retryBusy) return;
					setRetryBusy(true);
					try {
						const snapshot = await call("git", gitTarget);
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
						const snapshot = await call("git/init", { ...gitTarget, deferSnapshot: true });
						emitGitResult(snapshot);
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
				// 仓库确认后拉一次工作树元数据，供折叠/展开标题判定“项目目录 / 工作树”；失败不打断主界面。
				react.useEffect(() => {
					if (!isRepo) return undefined;
					let alive = true;
					call("git/branches", gitTarget).then((body) => {
						if (!alive) return;
						if (Array.isArray(body?.worktrees)) setBranchWorktrees(body.worktrees);
					}).catch(() => { /* 目录类型退回会话投影 / 项目目录 */ });
					return () => { alive = false; };
				}, [isRepo, props.git?.root, props.sessionId, props.cwd, props.workspaceId]);
				// 折叠态切换、菜单开合、仓库或根目录变化时收起目录悬停卡片，避免浮层残留。
				react.useEffect(() => {
					if (checkoutTipTimer.current !== null) {
						globalThis.clearTimeout(checkoutTipTimer.current);
						checkoutTipTimer.current = null;
					}
					cancelHoverTipClose(checkoutTipCloseTimer, globalThis);
					setCheckoutTip(null);
				}, [props.fold, branchMenu === null, isRepo, checkoutHeadText, checkoutKind?.label ?? "", checkoutPath]);
				// 折叠或退化为非仓库时关闭仍展开的分支菜单，避免菜单锚点消失后悬空。
				react.useEffect(() => {
					if (!props.fold && isRepo) return undefined;
					setBranchMenu(null);
					setBranchMoreMenu(null);
					setBranchList(null);
					setBranchError("");
					setBranchDeleteConfirm(null);
					setBranchAddOpen(false);
					setBranchAddText("");
					setBranchAddBusy(false);
					setBranchAddSwitch(false);
					setBranchRename(null);
					setBranchRenameBusy(false);
					branchMergeReq.current += 1;
					setBranchMergeOptions(null);
					return undefined;
				}, [props.fold, isRepo]);
				// 卸载时清理悬停定时器，避免跨会话残留提示。
				react.useEffect(() => () => {
					if (checkoutTipTimer.current !== null) globalThis.clearTimeout(checkoutTipTimer.current);
					cancelHoverTipClose(checkoutTipCloseTimer, globalThis);
				}, []);
				// 菜单打开期间：点击外部 / Escape 关闭
				react.useEffect(() => {
					if (branchMenu === null) return undefined;
				const onDown = (event) => {
					const target = event.target;
					if (target instanceof Element && target.closest(".hud-branch-menu,.hud-branch-switch,.hud-git-branch-row,.hud-git-branch-more,.hud-graph-branch-btn") !== null) {
						// v0.29.0：输入框展开时，点击输入框与取消/确认按钮以外的菜单区域退出编辑态。
						if (branchAddOpen === true && target.closest(".hud-branch-add") === null) resetBranchAdd();
						if (branchRename !== null && target.closest(".hud-branch-rename") === null) cancelBranchRename();
						return;
					}
					closeBranchMenu();
				};
					const onKey = (event) => {
						if (isImeComposing(event)) return;
						if (event.key !== "Escape") return;
						if (branchRename !== null) { cancelBranchRename(); return; }
						closeBranchMenu();
					};
					document.addEventListener("mousedown", onDown);
					document.addEventListener("keydown", onKey);
					return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
				}, [branchMenu, branchAddOpen, branchRename, branchRenameBusy]);
				// 菜单位置按视口边界修正：优先按钮下方；底部溢出翻转到按钮上方；水平方向钳制在视口内
				react.useEffect(() => {
					if (branchMenu === null) return undefined;
					if (branchMenu.outside === true) return undefined;
					const menu = branchMenuRef.current;
					const btn = branchMenuAnchorRef.current ?? branchBtnRef.current;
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
						if (prev !== null && prev.outside === true) return prev;
						if (prev !== null && prev.top === top && prev.left === left && prev.ready === ready) return prev;
						return prev === null ? prev : { ...prev, top, left, ready };
					});
					return undefined;
				}, [branchMenu, branchList, branchError]);
				/** 按 offset 拉取一页（host 每页最多 80 条并返回 hasMore）。 */
				const fetchGraphPage = async (offset) => {
					const body = await call("git/graph", { ...gitTarget, offset });
					if (!Array.isArray(body.commits)) throw new Error(body.error ?? t("gitGraphFailed"));
					return body;
				};
				const graphBranchOf = (page) => Object.prototype.hasOwnProperty.call(page ?? {}, "currentBranch")
					? (typeof page.currentBranch === "string" ? page.currentBranch : null)
					: undefined;
				const graphErrorText = (error) => error?.status === 401 || error?.status === 403 || error?.code === "forbidden"
					? t("gitErrorForbidden") : error?.message ?? String(error);
				const graphCurrentBranch = graphState.currentBranch === undefined ? (props.git?.branch ?? null) : graphState.currentBranch;
				const graphBranchLabel = typeof graphCurrentBranch === "string" && graphCurrentBranch !== ""
					? graphCurrentBranch
					: checkoutHeadText;
				const closeGraphMergePicker = (refocus) => {
					graphMergePickerReq.current += 1;
					setGraphMergePicker(null);
					if (refocus === true) graphMergeBtnRef.current?.focus?.();
				};
				/** 打开页面级目标选择器；它不依赖任何提交，只合并当前分支。 */
				const openGraphMergePicker = (event) => {
					if (graphCurrentBranch === null || graphState.commits === null || (Array.isArray(graphState.commits) && graphState.commits.length === 0) || mergeBusy || resetBusy || branchCreateBusy) return;
					const rect = event?.currentTarget?.getBoundingClientRect?.();
					const margin = 8;
					const menuW = 260;
					const viewportW = Number.isFinite(globalThis.innerWidth) ? globalThis.innerWidth : 1024;
					const viewportH = Number.isFinite(globalThis.innerHeight) ? globalThis.innerHeight : 768;
					const rawLeft = typeof rect?.right === "number" ? rect.right - menuW : (rect?.left ?? margin);
					const left = Math.max(margin, Math.min(rawLeft, viewportW - menuW - margin));
					const top = Math.max(margin, Math.min((rect?.bottom ?? margin) + 4, viewportH - 328 - margin));
					const request = ++graphMergePickerReq.current;
					setGraphMergePicker({ left, top, loading: true, error: "", options: null });
					Promise.resolve().then(() => call("git/merge-options", gitTarget)).then((options) => {
						if (graphMergePickerReq.current !== request) return;
						setGraphMergePicker((prev) => prev === null ? prev : { ...prev, loading: false, error: "", options });
					}).catch((error) => {
						if (graphMergePickerReq.current !== request) return;
						setGraphMergePicker((prev) => prev === null ? prev : { ...prev, loading: false, error: error?.message ?? String(error), options: null });
					});
				};
				const chooseGraphMergeTarget = (target, options) => {
					if (target === null || target === undefined || target.available !== true || options?.sourceAvailable === false) return;
					closeGraphMergePicker(false);
					requestMergeBranch(target, options, false);
				};
				// 页面级目标选择器打开期间：外部点击 / Escape（捕获阶段阻断，防误关 graph）/ 窗口变化 → 关闭。
				react.useEffect(() => {
					if (graphMergePicker === null) return undefined;
					const onDown = (event) => {
						if (graphMergePickerRef.current !== null && graphMergePickerRef.current.contains(event.target)) return;
						if (graphMergeBtnRef.current !== null && graphMergeBtnRef.current.contains(event.target)) return;
						closeGraphMergePicker(false);
					};
					const onKey = (event) => {
						if (isImeComposing(event)) return;
						if (event.key !== "Escape") return;
						event.stopPropagation();
						closeGraphMergePicker(true);
					};
					const onViewport = () => closeGraphMergePicker(false);
					document.addEventListener("mousedown", onDown);
					document.addEventListener("keydown", onKey, true);
					globalThis.window?.addEventListener("resize", onViewport);
					globalThis.window?.addEventListener("blur", onViewport);
					return () => {
						document.removeEventListener("mousedown", onDown);
						document.removeEventListener("keydown", onKey, true);
						globalThis.window?.removeEventListener("resize", onViewport);
						globalThis.window?.removeEventListener("blur", onViewport);
					};
				}, [graphMergePicker === null]);
				react.useEffect(() => {
					if (graphMergePicker === null || graphMergePicker.loading === true) return;
					const firstTarget = graphMergePickerRef.current?.querySelector?.(".hud-git-merge-target:not(:disabled)") ?? graphMergePickerRef.current?.querySelector?.(".hud-git-merge-back");
					firstTarget?.focus?.();
				}, [graphMergePicker === null ? null : graphMergePicker.loading, graphMergePicker === null ? null : graphMergePicker.options]);
				const renderGraphMergePicker = () => {
					if (graphMergePicker === null) return null;
					const options = graphMergePicker.options;
					const sourceName = options?.current?.branch ?? graphCurrentBranch ?? "";
					const sourceAvailable = options?.sourceAvailable !== false;
					const children = [
						react.createElement("div", { className: "hud-git-merge-picker-title", key: "title" },
							sourceName === "" ? t("gitMergeChooseTarget") : interpolate(t("gitMergeCurrentToTitle"), { branch: sourceName })),
					];
					if (graphMergePicker.loading === true) {
						children.push(react.createElement("div", { className: "hud-branch-note", key: "loading" }, t("gitMergeTargetsLoading")));
					} else if (graphMergePicker.error !== "") {
						children.push(react.createElement("div", { className: "hud-branch-note hud-branch-note-error", key: "error" },
							interpolate(t("gitMergeTargetsFailed"), { detail: graphMergePicker.error })));
					} else if (options !== null && options !== undefined) {
						if (!sourceAvailable && options.sourceReason) {
							children.push(react.createElement("div", { className: "hud-branch-note hud-branch-note-error", key: "source-reason" }, gitMergeReasonText(options.sourceReason, t)));
						}
						const targets = Array.isArray(options.targets) ? options.targets : [];
						if (targets.length === 0) {
							children.push(react.createElement("div", { className: "hud-branch-note", key: "empty" }, t("gitMergeNoTargets")));
						} else {
							children.push(react.createElement("div", { className: "hud-git-merge-targets", key: "targets" },
								targets.map((target) => {
									const available = sourceAvailable && target.available === true;
									const reason = !sourceAvailable ? options.sourceReason : target.reason;
									const title = available
										? target.worktree === null || target.worktree === undefined ? t("gitMergeTemporaryTarget")
											: interpolate(t("gitMergeTargetAt"), { path: target.worktree.path })
										: gitMergeReasonText(reason, t);
									return react.createElement("button", {
										type: "button", role: "menuitem", className: "hud-git-menu-item hud-git-merge-target",
										key: target.name, disabled: !available, title,
										"aria-label": available ? undefined : `${target.name} — ${title}`,
										onClick: () => chooseGraphMergeTarget(target, options),
									},
										react.createElement(BranchIcon, { size: 12 }),
										react.createElement("span", { className: "hud-branch-name" }, target.name),
										target.worktree === null || target.worktree === undefined
											? react.createElement("span", { className: "hud-git-merge-target-meta" }, t("gitMergeUncheckedTarget"))
											: react.createElement("span", { className: "hud-git-merge-target-meta" }, target.worktree.main === true ? t("gitBranchGroupMain") : t("gitBranchGroupWorktree")));
								})));
						}
					}
					children.push(react.createElement("div", { className: "hud-git-menu-divider", key: "divider" }));
					children.push(react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-item hud-git-merge-back", key: "back", onClick: () => closeGraphMergePicker(true),
					}, react.createElement(Icon, { name: "close", size: 13 }), react.createElement("span", null, t("gitMergeBack"))));
					return react_dom.createPortal(react.createElement(react.Fragment, null,
						react.createElement("div", { style: { position: "fixed", inset: 0, zIndex: 2147483004, background: "transparent" }, onMouseDown: () => closeGraphMergePicker(false), onContextMenu: (event) => { event.preventDefault(); closeGraphMergePicker(false); } }),
						react.createElement("div", { className: "hud-git-menu hud-git-graph-menu hud-git-merge-picker", role: "menu", onKeyDown: focusMenuItem, ref: graphMergePickerRef, style: { left: graphMergePicker.left, top: graphMergePicker.top } }, ...children)
					), document.body);
				};
				/** 悬停/聚焦 git graph 按钮时预取首屏，点击后可直接复用这次请求。 */
				const prefetchGraph = () => {
					if (!isRepo) return;
					const now = Date.now();
					const current = graphPrefetchRef.current;
					if (current.key === graphScopeKey && current.promise !== null && now - current.at < 5000) return;
					const promise = fetchGraphPage(0);
					promise.catch(() => {});
					graphPrefetchRef.current = { key: graphScopeKey, at: now, promise };
				};
				const openGraph = async () => {
					closeBranchMenu();
					closeGraphMergePicker(false);
					setGraphOpen(true);
					// v0.22.3 修复：每次打开都回到最新提交（顶部）。定位序号必须归零，
					// 否则上一次点击的「定位到 Head」会在重开时被当成新请求，默认滚到 HEAD。
					setHeadLocateNonce(0);
					const seq = ++graphLoadSeqRef.current;
					if (Array.isArray(graphState.commits)) {
						// 复开时保留上次列表，后台拿到新数据后再替换，避免每次打开都闪过加载态。
						setGraphState((prev) => ({ ...prev, error: "", loadError: "", loadingMore: false }));
					} else {
						setGraphState({ commits: null, currentBranch: undefined, error: "", hasMore: false, loadingMore: false, loadError: "" });
					}
					const prefetched = graphPrefetchRef.current;
					const reuse = prefetched.key === graphScopeKey && prefetched.promise !== null && Date.now() - prefetched.at < 5000;
					const request = reuse ? prefetched.promise : fetchGraphPage(0);
					if (reuse) graphPrefetchRef.current = { key: graphScopeKey, at: Date.now(), promise: null };
					try {
						const body = await request;
						if (seq !== graphLoadSeqRef.current) return;
						setGraphState({ commits: body.commits, currentBranch: graphBranchOf(body), error: "", hasMore: body.hasMore === true, loadingMore: false, loadError: "" });
					} catch (error) {
						if (seq !== graphLoadSeqRef.current) return;
						setGraphState({ commits: null, currentBranch: undefined, error: graphErrorText(error), hasMore: false, loadingMore: false, loadError: "" });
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
						setGraphState((prev) => ({ ...prev, loadingMore: false, loadError: graphErrorText(error) }));
					}
				};
				const closeGraph = () => { closeBranchMenu(); closeGraphMergePicker(false); setGraphOpen(false); };
				// v0.21.1：git graph 弹窗同样改用安全遮罩关闭（拖选提交信息不会误关）。
				const graphOverlayDismiss = useOverlayDismiss(closeGraph);
				const mergeBranchDismiss = useOverlayDismiss(closeMergeBranchConfirm, mergeBranchConfirm !== null);
				const mergeConflictDismiss = useOverlayDismiss(closeMergeConflict, mergeConflict !== null);
				/** v0.29.0：把解决冲突提示词以草稿形式填入当前会话输入框，不自动发送。 */
				const resolveMergeConflict = async () => {
					if (mergeConflict === null || mergeConflictFillingRef.current) return;
					const conflict = mergeConflict;
					const targetSession = typeof props.sendSessionId === "string" && props.sendSessionId !== "" ? props.sendSessionId : props.sessionId;
					const prompt = mergeConflictPromptText(conflict, t);
					mergeConflictFillingRef.current = true;
					setMergeConflictBusy(true);
					try {
						const inserted = await appendToComposer(targetSession, prompt);
						if (!inserted) {
							toast(t("gitConflictPromptFailed"), "error");
							return;
						}
						// 解决提示词填入后收起所有 Git 弹窗，直接露出当前或新建会话的输入框。
						setMergeConflict(null);
						setMergeBranchConfirm(null);
						setBranchMoreMenu(null);
						setMenu(null);
						setConfirm(null);
						setCommitMenu(null);
						setCommitOpen(false);
						closeGraph();
						toast(t("gitConflictPromptSent"), "success");
					} finally {
						mergeConflictFillingRef.current = false;
						setMergeConflictBusy(false);
					}
				};
				/** 合并指定提交到当前分支：成功后刷新 git 快照与 graph 首页；冲突打开恢复弹窗，本地修改等 host 结构化错误转友好 toast。 */
				const doMergeCommit = async (commit) => {
					if (mergeBusy) return;
					const hash = commit?.hash ?? "";
					if (hash === "") return;
					setMergeBusy(true);
					try {
						const body = await call("git/merge-commit", { ...gitTarget, deferSnapshot: true, commit: hash });
						emitGitResult(body);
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
							openMergeConflict({
								kind: "commit",
								files: Array.isArray(error.files) ? error.files : [],
								commit: hash,
								branch: typeof props.git?.branch === "string" ? props.git.branch : "",
							});
						} else {
							toast(interpolate(t("gitMergeFailed"), { detail: error?.message ?? String(error) }), "error");
						}
					} finally {
						setMergeBusy(false);
					}
				};
				/** v0.29.0：Cherry pick / revert 后回到图谱首页，失败不阻断已完成的操作提示。 */
				const refreshGraphHome = async () => {
					try {
						const page = await fetchGraphPage(0);
						setGraphState({ commits: page.commits, currentBranch: graphBranchOf(page), error: "", hasMore: page.hasMore === true, loadingMore: false, loadError: "" });
					} catch { /* 图刷新失败不阻断已完成的提示 */ }
				};
				const graphCommitActionWarnCodes = ["revert-conflict", "local-changes-conflict", "operation-in-progress", "detached-head", "merge-commit", "commit-missing"];
				/** v0.29.0：将所选提交 cherry pick 到当前分支；冲突、空改动与本地修改由 host 结构化回传。 */
				const doCherryPickCommit = async (commit) => {
					if (cherryPickBusy || mergeBusy || resetBusy || branchCreateBusy || revertBusy) return;
					const hash = commit?.hash ?? "";
					if (hash === "") return;
					setCherryPickBusy(true);
					try {
						const body = await call("git/cherry-pick", { ...gitTarget, deferSnapshot: true, commit: hash });
						emitGitResult(body);
						if (body.empty === true) toast(interpolate(t("gitCherryPickEmpty"), { commit: hash.slice(0, 7) }), "warn");
						else toast(interpolate(t("gitCherryPickDone"), { commit: hash.slice(0, 7) }), "success");
						await refreshGraphHome();
					} catch (error) {
						if (error?.code === "cherry-pick-conflict") {
							// v0.29.0：冲突已自动回滚，打开与合并冲突一致的恢复弹窗。
							openMergeConflict({
								kind: "cherry-pick",
								files: Array.isArray(error.files) ? error.files : [],
								commit: hash,
								branch: typeof props.git?.branch === "string" ? props.git.branch : "",
							});
						} else {
							toast(gitCommitActionErrorText(error, t, "cherry-pick"), graphCommitActionWarnCodes.includes(error?.code) ? "warn" : "error");
						}
					} finally {
						setCherryPickBusy(false);
					}
				};
				/** v0.29.0：对所选提交执行 git revert；成功后刷新 git 快照与图谱首页。 */
				const doRevertCommit = async (commit) => {
					if (revertBusy || mergeBusy || resetBusy || branchCreateBusy || cherryPickBusy) return;
					const hash = commit?.hash ?? "";
					if (hash === "") return;
					setRevertBusy(true);
					try {
						const body = await call("git/revert", { ...gitTarget, deferSnapshot: true, commit: hash });
						emitGitResult(body);
						if (body.empty === true) toast(interpolate(t("gitRevertCommitEmpty"), { commit: hash.slice(0, 7) }), "warn");
						else toast(interpolate(t("gitRevertCommitDone"), { commit: hash.slice(0, 7) }), "success");
						await refreshGraphHome();
					} catch (error) {
						if (error?.code === "commit-missing") {
							toast(gitCommitActionErrorText(error, t, "revert"), "warn");
							// 所选提交已不存在：提示后刷新图谱，移除过期提交行。
							await refreshGraphHome();
						} else {
							toast(gitCommitActionErrorText(error, t, "revert"), graphCommitActionWarnCodes.includes(error?.code) ? "warn" : "error");
						}
					} finally {
						setRevertBusy(false);
					}
				};
				/** 基于所选提交创建分支：默认不切换，勾选后切换；成功后刷新 git 快照与 graph 首页，失败返回 false 保持输入行展开。 */
				const doCreateBranchHere = async (commit, name, shouldSwitch = false) => {
					if (branchCreateBusy) return false;
					const hash = commit?.hash ?? "";
					if (hash === "" || name === "") return false;
					const switchToNew = shouldSwitch === true;
					setBranchCreateBusy(true);
					try {
						const body = await call("git/create-branch", { ...gitTarget, deferSnapshot: true, branch: name, commit: hash, switch: switchToNew });
						emitGitResult(body);
						toast(interpolate(t(switchToNew ? "gitBranchCreatedHere" : "gitBranchCreatedHereKept"), { branch: name, commit: hash.slice(0, 7) }), "success");
						// 刷新图首页以显示新分支标签；未切换时当前分支保持不变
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
				const doResetCommit = async (commit, mode, resetRevision) => {
					if (resetBusy) return false;
					const hash = commit?.hash ?? "";
					if (hash === "" || !["soft", "mixed", "hard"].includes(mode)) return false;
					setResetBusy(true);
					try {
						const body = await call("git/reset", { ...gitTarget, deferSnapshot: true, commit: hash, mode, resetRevision });
						emitGitResult(body);
						const notice = mode === "soft" ? t("gitResetSoftDone") : mode === "mixed" ? t("gitResetMixedDone") : t("gitResetHardDone");
						toast(interpolate(notice, { commit: hash.slice(0, 7) }), "success");
						// reset 改写了当前分支历史，旧分页偏移不可复用，统一回到图首页。
						try {
							const page = await fetchGraphPage(0);
							setGraphState({ commits: page.commits, currentBranch: graphBranchOf(page), error: "", hasMore: page.hasMore === true, loadingMore: false, loadError: "" });
						} catch { /* 图刷新失败不阻断已完成的 reset 提示 */ }
						return true;
					} catch (error) {
						if (error?.code === "reset-snapshot-changed") {
							emitGitResult({ refreshRequired: true });
							toast(t("gitResetChanged"), "warn");
							return "stale";
						}
						if (error?.code === "reset-untracked-conflict" && error.files?.length) {
							toast(interpolate(t("gitResetUntrackedConflict"), { files: error.files.join("、") }), "warn");
						} else if (error?.code === "reset-check-failed") {
							toast(t("gitResetCheckFailed"), "warn");
						} else {
							toast(interpolate(t("gitResetFailed"), { detail: error?.message ?? String(error) }), "error");
						}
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
				const graphCommitsReady = Array.isArray(graphState.commits) && graphState.commits.length > 0;
				const graphMergeLabel = graphCurrentBranch === null
					? t("gitMergeCurrentIntoEmpty")
					: interpolate(t("gitMergeCurrentInto"), { branch: graphCurrentBranch });
				const graphMergeDisabled = graphCurrentBranch === null || !graphCommitsReady || mergeBusy || resetBusy || branchCreateBusy || cherryPickBusy || revertBusy;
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
						react.createElement("div", { className: "hud-modal-card hud-git-graph-card", "data-hud-dialog": "graph", onClick: (event) => event.stopPropagation() },
							react.createElement("div", { className: "hud-modal-head hud-git-graph-head" },
								react.createElement(Icon, { name: "git-graph" }),
								react.createElement("span", { className: "hud-modal-title" }, t("gitGraph")),
								react.createElement("button", {
									type: "button",
									ref: closeBtnRef,
									className: "hud-modal-close",
									onClick: closeGraph,
								}, t("closeModal"))),
							// 标题栏下方一行：依次为「定位到 Head」、「分支」和「将当前分支合并到…」。
							react.createElement("div", { className: "hud-git-graph-toolbar" },
								react.createElement("button", {
									type: "button",
									className: "hud-btn-small hud-graph-locate",
									title: t("gitGraphLocateHead"),
									"aria-label": t("gitGraphLocateHead"),
									disabled: !graphCommitsReady,
									onClick: () => setHeadLocateNonce((prev) => prev + 1),
								}, t("gitGraphLocateHead")),
								react.createElement("button", {
									type: "button",
									className: "hud-btn-small hud-graph-branch-btn",
									title: t("gitBranchSwitch"),
									"aria-haspopup": "menu",
									"aria-expanded": branchMenu !== null,
									disabled: writing !== null,
									onClick: toggleBranchMenu,
								}, react.createElement(Icon, { name: "git-branch", size: 13 }),
									react.createElement("span", { className: "hud-graph-branch-label" }, graphBranchLabel)),
								react.createElement("button", {
									type: "button", ref: graphMergeBtnRef, className: "hud-btn-small hud-git-merge-current-btn",
									title: graphCurrentBranch === null ? t("gitMergeDetached") : graphMergeLabel,
									"aria-haspopup": "menu", "aria-expanded": graphMergePicker !== null,
									disabled: graphMergeDisabled, onClick: openGraphMergePicker,
								}, react.createElement(Icon, { name: "git-merge", size: 13 }),
									react.createElement("span", { className: "hud-git-merge-current-label" }, graphMergeLabel))),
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
										currentBranch: graphCurrentBranch,
										worktreeBases: props.worktreeBases,
										hasMore: graphState.hasMore,
										loadingMore: graphState.loadingMore,
										loadError: graphState.loadError,
										onLoadMore: () => loadMore(),
										onMergeCommit: (commit) => doMergeCommit(commit),
										mergeBusy,
										onCherryPick: (commit) => doCherryPickCommit(commit),
										cherryPickBusy,
										onRevertCommit: (commit) => doRevertCommit(commit),
										revertBusy,
										onResetStatus: (commit) => call("git/reset-status", { ...gitTarget, commit: commit.hash }),
										onResetCommit: doResetCommit,
										resetBusy,
										onCreateBranch: (commit, name, shouldSwitch) => doCreateBranchHere(commit, name, shouldSwitch),
										branchCreateBusy,
										locateHeadNonce: headLocateNonce,
										mergePickerOpen: graphMergePicker !== null,
									}))));
				}
				// 分组：staged / changes（组名固定英文；无文件的分组不展示）
				const stagedFiles = react.useMemo(() => gitFiles.filter((file) => file.staged === true), [gitFiles]);
				const changesFiles = react.useMemo(() => gitFiles.filter((file) => file.unstaged === true), [gitFiles]);
				const stagedCount = props.git?.counts?.staged ?? stagedFiles.length;
				// 修订上次提交必须存在 HEAD；快照缺失 head 时按不可修订处理，由宿主再次校验。
				const hasHead = typeof props.git?.head === "string" && props.git.head !== "";
				const changedTotal = Number.isFinite(props.git?.changedCount) ? props.git.changedCount : gitFiles.length;
				// 变更区文件数：同一文件同时存在暂存与未暂存改动时仍计入，标签必须为黄色。
				const unstagedCount = Number.isFinite(props.git?.counts?.unstaged) ? props.git.counts.unstaged : changesFiles.length;
				// v0.25.3：标题只显示当前变更文件数量；变更区有文件标黄，全部已完整暂存才标绿。
				const gitCount = gitCountBadge(changedTotal, unstagedCount);
				// revert 置灰条件：存在任何未暂存变更（含未跟踪新建文件——revert 全部会一并删除它们）
				const revertableCount = props.git?.counts?.unstaged ?? changesFiles.length;
				// v0.21.0：变更文件查看方式（list 列表 / tree 文件树）与折叠目录集合。
				const gitView = props.gitView === "tree" ? "tree" : "list";
				const filesOnly = props.filesOnly === true;
				const showFiles = filesOnly || props.showFiles !== false || !props.localChangesSessionId || hudContentSidebar(GIT_FILES_TAB) === null;
				// v0.22.1：文件树只在分组或展示方式变化时重建，避免每次渲染重复建树。
				const stagedTree = react.useMemo(() => (showFiles && gitView === "tree" ? gitChangeTree(stagedFiles) : null), [showFiles, gitView, stagedFiles]);
				const changesTree = react.useMemo(() => (showFiles && gitView === "tree" ? gitChangeTree(changesFiles) : null), [showFiles, gitView, changesFiles]);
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
				const [commitChecking, setCommitChecking] = react.useState(false);
				const commitCheckRevision = react.useRef(0);
				const [aiBusy, setAiBusy] = react.useState(false);
				const aiRequestRef = react.useRef(null);
				const cancelAiRequest = react.useCallback(() => {
					const request = aiRequestRef.current;
					if (!request) return;
					aiRequestRef.current = null;
					request.abort();
					setAiBusy(false);
				}, []);
				// 切换会话或工作区后，上一份暂存差异的结果不应写入当前弹窗。
				useLayoutEffect(() => cancelAiRequest, [cancelAiRequest, props.sessionId, props.cwd, props.workspaceId]);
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
				// 提交拆分按钮右侧的下拉菜单（null = 关闭）与定位用的容器引用。
				const [commitMenu, setCommitMenu] = react.useState(null);
				const commitSplitRef = react.useRef(null);
				// v0.17.0：文件行悬停路径提示（不依赖原生 title 的不可控延时，
				// 也不会被 5s 一次的 git 轮询重渲染打断）；v0.25.1 起 0.2s 后贴在面板外侧。
				const [fileTip, setFileTip] = react.useState(null);
				const fileTipTimerRef = react.useRef(null);
				const filePointerRef = react.useRef(null);
				const fileTipNode = react.useRef(null);
				// 直接移动已挂载的提示框，避免每次移动都重绘整个文件树。
				const positionFileTip = (node) => {
					const pointer = filePointerRef.current;
					if (!node || !pointer) return;
					const placed = hudPointerTipStyle(pointer, 340, 80);
					if (!placed) { node.style.visibility = "hidden"; return; }
					node.style.visibility = "";
					node.style.left = placed.left == null ? "" : placed.left + "px";
					node.style.right = placed.right == null ? "" : placed.right + "px";
					node.style.maxWidth = placed.maxWidth + "px";
					// 宽度变化会引起长路径换行。解除预估高度限制，按实际高度向上避让。
					node.style.maxHeight = "calc(100vh - 16px)";
					const height = node.getBoundingClientRect().height;
					node.style.top = Math.max(HUD_HOVERCARD_MARGIN,
						Math.min(placed.top, window.innerHeight - height - HUD_HOVERCARD_MARGIN)) + "px";
				};
				const moveFileTip = (event) => {
					filePointerRef.current = hudPointerOf(event, event.currentTarget);
					positionFileTip(fileTipNode.current);
				};
				const fileTipCloseTimerRef = react.useRef(null);
				react.useEffect(() => {
					if (!commitOpen) {
						cancelAiConfirmation();
						setCommitMenu(null);
						return undefined;
					}
					commitInputRef.current?.focus();
					return undefined;
				}, [commitOpen, cancelAiConfirmation]);
				// 首次点击 generate 只展开说明并进入「确认？」；点击别处或按 Escape 取消，
				// 3 秒内不确认则自动复位（取消方式与便笺「清空 → 确认?」一致）。
				react.useEffect(() => {
					if (!aiConfirming) return undefined;
					commitInputRef.current?.scrollTo?.(0, 0);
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
				/** 内联列表支持移入提示框，浮窗与侧栏在离开行时立即收起。 */
				const scheduleFileTipClose = () => {
					if (filesOnly || fileTip === null) { cancelFileTip(); return; }
					armHoverTipClose(fileTipCloseTimerRef, window, () => setFileTip(null));
				};
				/** 鼠标进入变更文件或文件夹行后 0.2s 显示信息卡；内联列表贴在 HUD 面板外侧，浮窗与侧栏在鼠标左右两侧展开。 */
				const scheduleFileTip = (event, target, group, kind) => {
					const anchorEl = event?.currentTarget ?? null;
					filePointerRef.current = hudPointerOf(event, anchorEl);
					cancelFileTipClose();
					// 延迟收起期间回到同一文件/文件夹行（或从提示框移回热区）保持原卡片。
					if (fileTip !== null && fileTip.kind === kind && fileTip.group === group && fileTip.target?.path === target?.path) return;
					if (fileTipTimerRef.current !== null) window.clearTimeout(fileTipTimerRef.current);
					if (fileTip !== null) setFileTip(null);
					fileTipTimerRef.current = window.setTimeout(() => {
						fileTipTimerRef.current = null;
						if (anchorEl?.isConnected === false) return;
						// 延迟期间也可能移到行的另一端，首次展示取最新坐标。
						const pointer = filePointerRef.current;
						const placed = filesOnly ? hudPointerTipStyle(pointer, 340, 220) : hudOutsideTipStyle(anchorEl, 340);
						if (placed === null) return;
						// 浮窗 / 侧栏的鼠标侧定位带 placement 字段，去掉后再作为内联样式传入。
						const style = { ...placed };
						delete style.placement;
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
						const body = await call(method, { ...gitTarget, ...extra, deferSnapshot: true });
						emitGitResult(body);
						if (onOk !== undefined) onOk(body);
					} catch (error) {
						if (error?.code === "revert-snapshot-changed") {
							emitGitResult({ refreshRequired: true });
							toast(t("gitRevertSnapshotChanged"), "warn");
						} else if (error?.code === "revert-path-conflict" && error.files?.length) {
							toast(interpolate(t("gitRevertPathConflict"), { path: error.files[0] }), "warn");
						} else if (error?.code === "revert-confirmation-required") {
							toast(t("gitRevertRefreshRequired"), "warn");
						} else if (error?.code === "amend-no-head") {
							toast(t("gitAmendNoHead"), "warn");
						} else if (error?.code === "amend-empty-staged") {
							toast(t("gitCommitEmptyStaged"));
						} else {
							toast(interpolate(t("gitOperationFailed"), { detail: error?.message ?? String(error) }));
						}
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
						const body = await call("git/file-preview", { ...gitTarget, path: file.path });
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
							...gitTarget,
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
								await call("workspace/reveal-dir", { ...gitTarget, path });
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
						await call("workspace/reveal-file", { ...gitTarget, path });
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
				 * 优先打开 Forge 官方本地变更。服务不可用时沿用会话改动、工作树 diff 和文件预览。
				 */
				const openFilePreview = async (file) => {
					try {
						const body = await call("git/file-preview", { ...gitTarget, path: file.path });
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
					// 预览和差异地址绑定会话，不能让侧栏自行回退到旧目录的会话。
					if (props.sessionId === "") { toast(t("gitNeedsFolderSession"), "info"); return; }
					if (openOfficialGitFileDiff(props.localChangesSessionId, file.path, group)) {
						setHudOverlayOpen(false);
						return;
					}
					try {
						const review = await call("git/changes-review", { ...gitTarget, path: file.path });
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
						if (info?.conflict === "nested-negation") {
							toast(interpolate(t("gitIgnoreConflict"), { path: shown }), "warn");
							return;
						}
						if (info?.verified === false) {
							toast(interpolate(t("gitIgnoreUnverified"), { path: shown }), "warn");
						} else if (info?.duplicate === true) {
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
					setConfirm({
						kind: "revert-all", files, revertRevision: props.git?.revertRevision,
						stagedCount: props.git?.counts?.staged ?? stagedFiles.length,
					});
				};
				const cancelConfirm = () => setConfirm(null);
				const confirmRevert = () => {
					const current = confirm;
					if (current === null) return;
					setConfirm(null);
					if (current.kind === "revert-paths") {
						const count = current.files.length;
						runWrite("git/revert-file", {
							paths: current.files.map((file) => file.path),
							revertRevisions: current.files.map((file) => file.revertRevision),
						}, (body) => {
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
						if (typeof current.revertRevision !== "string") {
							toast(t("gitRevertRefreshRequired"), "warn");
							return;
						}
						const stagedCount = current.stagedCount ?? 0;
						runWrite("git/revert-all", { revertRevision: current.revertRevision }, (body) => {
							const doneKey = stagedCount > 0 ? "gitRevertAllDoneWithStaged" : "gitRevertAllDone";
							// host 会跳过无法删除的条目（如嵌套仓库/子模块目录）并回传清单：明确警告而不是静默
							const skipped = Array.isArray(body?.skippedRevert) ? body.skippedRevert : [];
							toast(interpolate(t(doneKey), { count: current.files.length - skipped.length, staged: stagedCount }), "success");
							if (skipped.length > 0) {
								const paths = skipped.slice(0, 3).join("、") + (skipped.length > 3 ? "…" : "");
								toast(interpolate(t("gitRevertSkipped"), { count: skipped.length, paths }), "warn");
							}
						});
					} else {
						runWrite("git/revert-file", { path: current.file.path, revertRevision: current.file.revertRevision },
							() => toast(interpolate(t("gitRevertDone"), { path: current.file.path }), "success"));
					}
				};
				const openCommit = async () => {
					const revision = ++commitCheckRevision.current;
					setCommitMessage("");
					setCommitChecking(true);
					setCommitOpen(true);
					try {
						// 暂存也可能从终端或官方变更页完成，打开时主动校准快照。
						await props.onGit({ refreshRequired: true, fresh: true });
					} finally {
						if (revision === commitCheckRevision.current) setCommitChecking(false);
					}
				};
				const closeCommit = () => {
					cancelAiRequest();
					setCommitOpen(false);
				};
				// v0.21.1：commit 弹窗也支持点遮罩关闭——与其它弹窗同一套安全判定，
				// 只有在遮罩上按下并在遮罩上松开才关闭；在输入框里拖选文字后移出弹窗松手不会误关。
				const commitOverlayDismiss = useOverlayDismiss(closeCommit);
				const doCommit = async () => {
					const text = commitMessage.trim();
					// v0.21.1：没有暂存变更时按钮已置灰，这里再兜一层（回车/程序化触发也不会提交）
					if (stagedCount === 0) { toast(t("gitCommitEmptyStaged")); return; }
					if (text === "") { toast(t("gitCommitEmpty")); return; }
					await runWrite("git/commit", { message: text }, () => {
						setCommitOpen(false);
						setCommitMessage("");
						toast(t("gitCommitDone"), "success");
					});
				};
				const doAmendCommit = async () => {
					if (stagedCount === 0) { toast(t("gitCommitEmptyStaged")); return; }
					if (!hasHead) { toast(t("gitAmendNoHead"), "warn"); return; }
					await runWrite("git/amend-commit", {}, () => {
						setCommitOpen(false);
						setCommitMessage("");
						toast(t("gitAmendDone"), "success");
					});
				};
				/**
				 * 打开/关闭提交拆分按钮右侧的下拉菜单。
				 * 菜单与拆分按钮同宽、右侧对齐、贴按钮下沿 4px，交互与上下文模块「压缩」菜单一致。
				 */
				const toggleCommitMenu = (event) => {
					event?.stopPropagation?.();
					if (commitChecking || aiBusy || writing !== null || stagedCount === 0 || !hasHead) return;
					if (commitMenu !== null) { setCommitMenu(null); return; }
					const splitRect = commitSplitRef.current !== null && commitSplitRef.current !== undefined
						&& typeof commitSplitRef.current.getBoundingClientRect === "function"
						? commitSplitRef.current.getBoundingClientRect()
						: null;
					const rect = splitRect ?? (typeof event?.currentTarget?.getBoundingClientRect === "function"
						? event.currentTarget.getBoundingClientRect()
						: null);
					const width = t("gitAmendCommit").length <= 8 ? 132 : 172;
					if (rect === null) { setCommitMenu({ x: 8, y: 8, width }); return; }
					setCommitMenu({
						x: Math.max(8, Math.round(rect.right - width)),
						y: Math.round(rect.bottom + 4),
						width,
					});
				};
				const doAiGenerate = async () => {
					// v0.21.1：无暂存变更时不浪费一次模型调用
					if (stagedCount === 0) { toast(t("gitCommitEmptyStaged")); return; }
					if (aiRequestRef.current) return;
					const request = new AbortController();
					aiRequestRef.current = request;
					setAiBusy(true);
					try {
						// v0.28.1：生成等待时间不设上限，用户可随时取消；桌面转发层不响应 abort 时也立即结束等待。
						const canceled = new Promise((_, reject) => {
							request.signal.addEventListener("abort", () => reject(Object.assign(new Error(t("gitAiCanceled")), { code: "commit-ai-canceled" })), { once: true });
						});   
						const body = await Promise.race([call("git/commit-ai", gitTarget, request.signal), canceled]);
						if (aiRequestRef.current === request) setCommitMessage((body.message ?? "").trim());
					} catch (error) {
						if (aiRequestRef.current !== request) return;
						toast(interpolate(t("gitAiFailed"), { detail: error?.message ?? String(error) }), "error");
					} finally {
						if (aiRequestRef.current === request) {
							aiRequestRef.current = null;
							setAiBusy(false);
						}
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
				}, moreIcon());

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
							renderRowAction("stage-folder", "plus", t("gitAddFolderToStage"), () => doStagePaths(files.map((file) => file.path))),
							renderRowAction("revert-folder", "revert", t("gitRevertOption"), () => openRevertPathsConfirm(files)),
						],
					// v0.24.3：最右侧的「···」打开该文件夹的右键菜单。
					renderMoreAction((element, event) => openDirMenu(anchorEventFrom(element, event), node, files, group)));

				const renderFileRow = (file, group, depth = 0) => {
					const parts = splitRelativePath(file.path);
					const groupStats = group === "staged" ? file.stagedStats : file.unstagedStats;
					// 旧宿主没有分组字段；null 表示新版宿主确认未取得该组的行数。
					const stats = groupStats === undefined ? file : groupStats;
					const deleted = file.status === "?" ? 0 : stats?.deleted;
					const counted = Number.isFinite(stats?.added) && Number.isFinite(deleted);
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
							onMouseMove: filesOnly ? moveFileTip : undefined,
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
							react.createElement("span", { className: "hud-file-diff", title: counted ? undefined : t("gitDiffStatsUnknown") },
								counted ? [
									react.createElement("span", { className: "hud-diff-add", key: "added" }, `+${stats.added}`),
									" ",
									react.createElement("span", { className: "hud-diff-del", key: "deleted" }, `-${deleted}`),
								] : "—")),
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
							onMouseMove: filesOnly ? moveFileTip : undefined,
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
					const needsSession = props.sessionId === "";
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
								disabled: deleted || outside || needsSession,
								title: deleted ? t("gitChatDeleted") : outside ? t("chatAddOutside") : needsSession ? t("gitNeedsFolderSession") : undefined,
							})
							: null,
						// v0.22.0：仅文件行提供「在浮窗中打开」（文件夹没有单文件预览资源）。
						!isDirMenu && gitCanOpenFloat
							? menuItem("float", { official: "IconRightUpOutlineRegular" }, t("outputsOpenInFloat"), () => { void openGitFileInFloat(menu.file); }, {
								disabled: needsSession, title: needsSession ? t("gitNeedsFolderSession") : undefined,
							})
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
								// Windows 的默认应用在打开时由系统查询，菜单中的应用信息只作展示。
								() => openGitFileWithApplication(menu.file, props.fileManager === "explorer" ? undefined : application?.id),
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
							menuItem("stage", "plus", isDirMenu ? t("gitAddFolderToStage") : t("gitAddToStage"), () => {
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
				const revertDismiss = useOverlayDismiss(cancelConfirm, confirm !== null);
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
						...revertDismiss,
					},
						react.createElement("div", { className: "hud-modal-card", "data-hud-dialog": isAll ? "revert" : "revert-selection", onClick: (event) => event.stopPropagation() },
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
				// 提交拆分按钮右侧的下拉菜单：只包含「修订上次提交」，挂在弹窗卡片内 portal 到 body。
				const commitMenuNode = commitMenu === null ? null : react.createElement(HudMenu, {
					items: [
						{
							key: "amend",
							label: t("gitAmendCommit"),
							icon: { asset: "commit" },
							disabled: stagedCount === 0 || !hasHead,
							reason: stagedCount === 0 ? t("gitCommitEmptyStaged") : t("gitAmendNoHead"),
							title: t("gitAmendHint"),
							run: () => { void doAmendCommit(); },
						},
					],
					x: commitMenu.x,
					y: commitMenu.y,
					width: commitMenu.width,
					label: t("gitCommitMenu"),
					onClose: () => setCommitMenu(null),
				});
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
						react.createElement("div", { className: "hud-modal-card", "data-hud-dialog": "commit", onClick: (event) => event.stopPropagation() },
							react.createElement("div", { className: "hud-modal-head" },
								react.createElement(Icon, { name: "commit" }),
								react.createElement("span", { className: "hud-modal-title" }, t("gitCommitTitle")),
								react.createElement("button", { type: "button", className: "hud-modal-close", onClick: closeCommit }, t("closeModal"))),
							react.createElement("div", { className: "hud-modal-body hud-commit-modal-body" },
								react.createElement("div", { className: "hud-confirm-body" },
									// v0.20.0：AI 生成提示词区域（默认折叠），位于暂存数量与提交信息输入框上方。
									react.createElement("div", { className: "hud-commit-note" },
										// v0.21.1：无暂存变更时给出明确空态，避免用户把置灰按钮当成故障
										commitChecking ? t("gitLoading") : stagedCount === 0
											? t("gitCommitEmptyStaged")
											: interpolate(t("gitCommitSummary"), { count: stagedCount })),
									react.createElement("textarea", {
										...IME_INPUT_PROPS,
										ref: commitInputRef,
										className: "hud-commit-input",
										rows: 3,
										placeholder: t("gitCommitPlaceholder"),
										// 确认时复用原输入框展示说明，草稿仍留在 commitMessage 中。
										"data-ai-confirming": aiConfirming,
										readOnly: aiConfirming,
										value: aiConfirming ? t("gitAiConfirmHint") : commitMessage,
										onFocus: cancelAiConfirmation,
										onChange: (event) => {
											if (aiConfirming) return;
											// 用户开始手写后，迟到的 AI 消息不能覆盖草稿。
											cancelAiRequest();
											setCommitMessage(event.target.value);
										},
									}),
									react.createElement("div", { className: "hud-commit-actions" },
										// v0.28.1：生成中按钮切换为可点击的取消生成，等待时间不设上限。
										aiBusy
											? react.createElement("button", {
												ref: aiButtonRef,
												type: "button",
												className: "hud-btn-small hud-commit-ai-cancel",
												title: t("gitAiCancel"),
												"aria-label": t("gitAiCancel"),
												onClick: cancelAiRequest,
											}, react.createElement(Icon, { name: "close", size: 13 }), t("gitAiCancel"))
											: react.createElement("button", {
												ref: aiButtonRef,
												type: "button",
												className: aiConfirming ? "hud-btn-ai hud-btn-ai-confirm" : "hud-btn-ai",
												// v0.21.1：没有暂存变更时弹窗仍可打开（用于查看/修改提示词），
												// 但 AI generate 与 commit 置灰不可点。
												disabled: commitChecking || aiBusy || stagedCount === 0,
												title: commitChecking ? t("gitLoading") : stagedCount === 0 ? t("gitCommitEmptyStaged") : aiConfirming ? t("gitAiConfirm") : t("gitAiGenerate"),
												"aria-label": aiConfirming ? t("gitAiConfirm") : t("gitAiGenerate"),
												onClick: onAiGenerateClick,
											},
												react.createElement(Icon, { name: "ai-generate-sparkle", color: "inherit" }),
												aiConfirming ? t("gitAiConfirm") : t("gitAiGenerate")),
										react.createElement("div", { className: "hud-split hud-commit-split", ref: commitSplitRef },
											react.createElement("button", {
												type: "button",
												className: "hud-split-main",
												disabled: commitChecking || commitMessage.trim() === "" || aiBusy || writing !== null || stagedCount === 0,
												title: commitChecking ? t("gitLoading") : stagedCount === 0 ? t("gitCommitEmptyStaged") : undefined,
												onClick: doCommit,
											},
												react.createElement(Icon, { name: "commit" }),
												t("gitConfirmCommit")),
											react.createElement("span", { className: "hud-split-divider", "aria-hidden": "true" }),
											react.createElement("button", {
												type: "button",
												className: "hud-split-toggle",
												disabled: commitChecking || aiBusy || writing !== null || stagedCount === 0 || !hasHead,
												"data-open": commitMenu !== null,
												"aria-haspopup": "menu",
												"aria-expanded": commitMenu !== null,
												"aria-label": t("gitCommitMenu"),
												title: commitChecking ? t("gitLoading") : stagedCount === 0 ? t("gitCommitEmptyStaged") : !hasHead ? t("gitAmendNoHead") : t("gitCommitMenu"),
												onClick: toggleCommitMenu,
											}, react.createElement(FoldChevron, { size: 12 })))))),
							commitMenuNode));
				}
				// 内联列表与官方浮窗复用分组、列表/文件树和文件操作；v0.26.1 起两处同步使用带文字的批量操作按钮与分割线。
				/**
				 * 分组标题行。组名保持固定英文 staged / changes；
				 * 右侧只保留图标加文字的动作按钮，不再显示分组数字标签。
				 */
				const renderGitGroupHead = (group, actionTitleKey, actionLabelKey, onAction) => react.createElement("div", { className: "hud-git-group", "data-group": group },
					react.createElement("span", null, group),
					react.createElement("button", {
						type: "button",
						className: "hud-git-group-btn",
						disabled: writing !== null,
						title: t(actionTitleKey),
						"aria-label": t(actionTitleKey),
						onClick: onAction,
					}, react.createElement(Icon, { key: "icon", name: group === "staged" ? "minus" : "plus", size: 13, color: "inherit" }),
					react.createElement("span", { key: "label", className: "hud-git-group-btn-label" }, t(actionLabelKey))));
				const renderFileGroups = () => react.createElement(react.Fragment, null,
					stagedFiles.length === 0 ? null : react.createElement(react.Fragment, null,
						renderGitGroupHead("staged", "gitUnstageAllTitle", "gitFilesUnstageAllAction", doUnstageAll),
						gitView === "tree" ? renderTreeNodes(stagedTree, "staged") : stagedFiles.map((file) => renderFileRow(file, "staged"))),
					// v0.26.1：两组同时存在时，用细分割线隔开「已暂存」与「未暂存」。
					stagedFiles.length > 0 && changesFiles.length > 0
						? react.createElement("div", { className: "hud-git-files-divider", role: "separator", "aria-orientation": "horizontal" })
						: null,
					changesFiles.length === 0 ? null : react.createElement(react.Fragment, null,
						renderGitGroupHead("changes", "gitStageAllTitle", "gitFilesStageAllAction", doStageAll),
						gitView === "tree" ? renderTreeNodes(changesTree, "changes") : changesFiles.map((file) => renderFileRow(file, "changes"))));
				const status = erroring
						? react.createElement("div", { className: "hud-git-error", role: "alert" },
							react.createElement("div", { className: "hud-git-error-title" }, t("gitErrorTitle")),
							react.createElement("div", { className: "hud-git-error-detail" },
								props.gitError?.code === "missing-session" || props.gitError?.code === "unregistered-path"
									? t("gitErrorNoSession")
									: props.gitError?.code === "forbidden" || [401, 403].includes(Number(props.gitError?.status)) || props.gitError?.message === "forbidden"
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
					: !isRepo ? react.createElement("div", { className: "hud-git-summary" }, t("gitNoRepo")) : null;

				/**
				 * v0.26.1：官方浮窗 / 侧栏中的变更文件面板。
				 * 结构与 HUD 300px 内联模块不同：固定的摘要头部（分支、文件总数、暂存进度轨、
				 * 已暂存 / 未暂存计数与增删合计）、独立的可滚动列表，以及完整的空态 / 加载 / 错误态。
				 */
				// v0.26.1：审阅概览（暂存进度轨 + 双色图例 + 增删合计）供浮窗 / 侧栏头部和内联模块共用。
				const clean = stagedFiles.length === 0 && changesFiles.length === 0;
				const branchName = typeof props.git?.branch === "string" ? props.git.branch : "";
				const diffTotals = gitFileDiffTotals(gitFiles);
				const rail = clean ? null : react.createElement("div", { className: "hud-git-files-rail", "aria-hidden": "true" },
					stagedFiles.length === 0 ? null : react.createElement("span", { className: "hud-git-files-rail-seg", "data-kind": "staged", style: { flexGrow: stagedFiles.length } }),
					changesFiles.length === 0 ? null : react.createElement("span", { className: "hud-git-files-rail-seg", "data-kind": "changes", style: { flexGrow: changesFiles.length } }));
				const legend = clean ? null : react.createElement("div", { className: "hud-git-files-legend" },
					react.createElement("span", { className: "hud-git-files-legend-item", "data-kind": "staged", "data-zero": stagedFiles.length === 0 ? "true" : undefined },
						t("gitFilesStagedLabel"), react.createElement("strong", null, String(stagedFiles.length))),
					react.createElement("span", { className: "hud-git-files-legend-item", "data-kind": "changes", "data-zero": changesFiles.length === 0 ? "true" : undefined },
						t("gitFilesUnstagedLabel"), react.createElement("strong", null, String(changesFiles.length))),
					diffTotals === null ? null : react.createElement("span", { className: "hud-git-files-balance" },
						react.createElement("span", { className: "hud-diff-add" }, `+${diffTotals.added}`),
						react.createElement("span", { className: "hud-diff-del" }, `-${diffTotals.deleted}`)));
				const renderGitFilesPanel = () => {
					const refreshButton = typeof props.onRefresh !== "function" ? null : react.createElement("button", {
						type: "button",
						className: "hud-git-files-refresh",
						"data-busy": props.refreshing === true ? "true" : undefined,
						title: t("gitFilesRefresh"),
						"aria-label": t("gitFilesRefresh"),
						disabled: writing !== null || props.refreshing === true,
						onClick: () => { if (props.refreshing !== true && writing === null) props.onRefresh(); },
					}, react.createElement(Icon, { name: "refresh", size: 14 }));
					if (erroring) {
						const detail = props.gitError?.code === "missing-session" || props.gitError?.code === "unregistered-path"
							? t("gitErrorNoSession")
							: props.gitError?.code === "forbidden" || [401, 403].includes(Number(props.gitError?.status)) || props.gitError?.message === "forbidden"
								? t("gitErrorForbidden")
								: interpolate(t("gitErrorGeneric"), { detail: props.gitError?.message ?? String(props.gitError ?? "") });
						return react.createElement("div", { className: "hud-git-files-panel hud-git-review", "data-state": "error" },
							react.createElement("div", { className: "hud-git-files-state", "data-kind": "error", role: "alert" },
								react.createElement("div", { className: "hud-git-files-state-inner" },
									react.createElement("div", { className: "hud-git-files-art", "data-tone": "danger", "aria-hidden": "true" },
										react.createElement("span", { className: "hud-git-files-art-ring" },
											react.createElement("svg", { width: 22, height: 22, viewBox: "0 0 20 20", fill: "none" },
												react.createElement("path", { d: "M10 5.2v5.6", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" }),
												react.createElement("circle", { cx: 10, cy: 14.2, r: 1.05, fill: "currentColor" })))),
									react.createElement("div", { className: "hud-git-files-empty-title" }, t("gitErrorTitle")),
									react.createElement("div", { className: "hud-git-files-error-detail" }, detail),
									react.createElement("button", {
										type: "button",
										className: "hud-git-files-retry",
										disabled: retryBusy,
										onClick: retryGit,
									}, react.createElement(Icon, { name: "refresh", size: 14 }), t("gitRetry")))));
					}
					if (loading) {
						return react.createElement("div", { className: "hud-git-files-panel hud-git-review", "data-state": "loading" },
							react.createElement("div", { className: "hud-git-files-state", "data-kind": "loading", role: "status", "aria-live": "polite" },
								react.createElement("div", { className: "hud-git-files-state-inner" },
									react.createElement("span", { className: "hud-git-files-spinner", "aria-hidden": "true" }),
									react.createElement("span", { className: "hud-git-files-state-text" }, t("gitLoading")))));
					}
					if (!isRepo) {
						return react.createElement("div", { className: "hud-git-files-panel hud-git-review", "data-state": "no-repo" },
							react.createElement("div", { className: "hud-git-files-state", "data-kind": "no-repo" },
								react.createElement("div", { className: "hud-git-files-state-inner" },
									react.createElement("div", { className: "hud-git-files-art", "data-tone": "neutral", "aria-hidden": "true" },
										react.createElement("span", { className: "hud-git-files-art-ring" }, react.createElement(Icon, { name: "git", size: 24 }))),
									react.createElement("div", { className: "hud-git-files-empty-title" }, t("gitNoRepo")))));
					}
					const head = react.createElement("header", { className: "hud-git-files-head" },
						react.createElement("div", { className: "hud-git-files-headline" },
							react.createElement("span", { className: "hud-git-files-branch", title: branchName || undefined },
								react.createElement(Icon, { name: "git-branch", size: 14 }),
								react.createElement("span", { className: "hud-git-files-branch-name" }, branchName || t("gitFilesDetached"))),
							react.createElement("span", { className: "hud-git-files-head-actions" },
								clean
									? react.createElement("span", { className: "hud-git-files-clean" }, t("gitFilesClean"))
									: react.createElement("span", { className: "hud-git-files-total" }, interpolate(t("gitFilesTotal"), { count: Number.isFinite(changedTotal) ? changedTotal : gitFiles.length })),
								refreshButton)),
						rail, legend);
					const body = clean
						? react.createElement("div", { className: "hud-git-files-state", "data-kind": "clean" },
							react.createElement("div", { className: "hud-git-files-state-inner" },
								react.createElement("div", { className: "hud-git-files-art", "aria-hidden": "true" },
									react.createElement("span", { className: "hud-git-files-art-ring" }, react.createElement(Icon, { name: "git-branch", size: 24 })),
									react.createElement("span", { className: "hud-git-files-art-badge" }, react.createElement(Icon, { name: "check", size: 12 }))),
								react.createElement("div", { className: "hud-git-files-empty-title" }, t("gitFilesEmpty")),
								react.createElement("div", { className: "hud-git-files-empty-hint" }, t("gitFilesEmptyHint"))))
						: react.createElement("div", { className: "hud-git-files-scroll" }, renderFileGroups());
					return react.createElement("div", { className: "hud-git-files-panel hud-git-review", "data-state": clean ? "clean" : "changes" }, head, body);
				};

				const branchGroups = branchList === null ? [] : gitBranchGroups(branchList, branchWorktrees);
				const hasCurrentWorktree = gitHasCurrentWorktree(branchWorktrees);
				const currentWorktreeMeta = branchWorktrees.find((item) => item !== null && typeof item === "object" && item.current === true) ?? null;
				const isWorktreeSession = (currentWorktreeMeta !== null && currentWorktreeMeta.main !== true) || branchMergeOptions?.current?.isMain === false;
				const mainMerge = branchMergeOptions?.main ?? null;
				const mainMergeReady = branchMergeOptions !== null && branchMergeOptions.error === undefined && branchMergeOptions.sourceAvailable !== false && mainMerge !== null && mainMerge.available === true && branchMergeOptions.current?.isMain === false;
				const mainMergeTitle = branchMergeOptions === null ? t("gitMergeTargetsLoading")
					: branchMergeOptions.error !== undefined ? interpolate(t("gitMergeTargetsFailed"), { detail: branchMergeOptions.error })
						: branchMergeOptions.sourceAvailable === false ? gitMergeReasonText(branchMergeOptions.sourceReason, t)
							: mainMerge === null ? t("gitMergeMainUnavailable")
								: mainMerge.available !== true ? gitMergeReasonText(mainMerge.reason, t)
									: interpolate(t("gitMergeToMainTitle"), { source: branchMergeOptions.current?.branch ?? "", target: mainMerge.branch ?? "" });
				const branchMergeFooter = isWorktreeSession ? react.createElement(react.Fragment, null,
					react.createElement("div", { className: "hud-branch-divider" }),
					react.createElement("button", {
						type: "button", role: "menuitem", className: "hud-git-menu-item hud-branch-merge-main",
						disabled: !mainMergeReady, title: mainMergeTitle,
						onClick: (event) => { event.stopPropagation(); openMergeToMain(); },
					}, react.createElement(Icon, { name: "git-merge", size: 13 }), react.createElement("span", { className: "hud-branch-name" }, t("gitMergeToMainBranch")))) : null;
				const mergeBranchModal = mergeBranchConfirm === null ? null : react.createElement("div", {
					className: "hud-modal",
					role: "dialog",
					"aria-modal": "true",
					"aria-label": t("gitMergeBranchTitle"),
					...mergeBranchDismiss,
					onKeyDown: (event) => { if (isImeComposing(event)) return; if (event.key === "Escape") closeMergeBranchConfirm(); },
				},
					react.createElement("div", { className: "hud-modal-card hud-modal-card-sm hud-git-merge-modal", "data-hud-dialog": "merge-branch", onClick: (event) => event.stopPropagation() },
						react.createElement("div", { className: "hud-modal-head" },
							react.createElement(Icon, { name: "git-merge", size: 13 }),
							react.createElement("span", { className: "hud-modal-title" }, t("gitMergeBranchTitle")),
							react.createElement("button", { type: "button", className: "hud-modal-close", onClick: closeMergeBranchConfirm, disabled: mergeBranchBusy }, t("closeModal"))),
						react.createElement("div", { className: "hud-modal-body" },
							react.createElement("div", { className: "hud-confirm-body" },
								react.createElement("div", { className: "hud-git-merge-route" },
									react.createElement("span", { className: "hud-git-merge-branch" }, mergeBranchConfirm.sourceBranch),
									react.createElement("span", { className: "hud-git-merge-arrow", "aria-hidden": "true" }, "→"),
									react.createElement("span", { className: "hud-git-merge-branch" }, mergeBranchConfirm.targetBranch)),
								mergeBranchConfirm.targetPath === "" ? null : react.createElement("div", { className: "hud-git-merge-path" },
									react.createElement("span", { className: "hud-git-merge-path-label" }, mergeBranchConfirm.targetMain ? t("gitMergePathMain") : t("gitMergePathTarget")),
									react.createElement("span", { className: "hud-git-merge-path-value" }, mergeBranchConfirm.targetPath)),
								mergeBranchConfirm.targetTemporary ? react.createElement("div", { className: "hud-confirm-note" }, t("gitMergeTemporaryNote")) : null,
								react.createElement("div", { className: "hud-confirm-note" }, t("gitMergeOnlyCommitted")),
								mergeBranchConfirm.sourceDirty ? react.createElement("div", { className: "hud-confirm-note" }, t("gitMergeSourceDirtyNote")) : null,
								react.createElement("div", { className: "hud-confirm-actions" },
									react.createElement("button", { type: "button", className: "hud-btn-small", onClick: closeMergeBranchConfirm, disabled: mergeBranchBusy }, t("gitCancel")),
									react.createElement("button", { type: "button", className: "hud-btn-small hud-git-merge-submit", onClick: () => { void confirmMergeBranch(); }, disabled: mergeBranchBusy }, mergeBranchBusy ? t("gitBusy") : t("gitMergeConfirm")))))));
				const conflictFiles = mergeConflict === null || !Array.isArray(mergeConflict.files) ? [] : mergeConflict.files;
				const conflictIsCherryPick = mergeConflict?.kind === "cherry-pick";
				const conflictIsCommitBased = mergeConflict !== null && (mergeConflict.kind === "commit" || mergeConflict.kind === "cherry-pick");
				const conflictTitle = t(conflictIsCherryPick ? "gitCherryPickConflictTitle" : "gitConflictTitle");
				const conflictNotice = t(conflictIsCherryPick ? "gitCherryPickConflictNotice" : "gitConflictNotice");
				const conflictAbandonLabel = t(conflictIsCherryPick ? "gitCherryPickAbandon" : "gitConflictAbandon");
				const mergeConflictModal = mergeConflict === null ? null : react.createElement("div", {
					className: "hud-modal",
					role: "dialog",
					"aria-modal": "true",
					"aria-label": conflictTitle,
					...mergeConflictDismiss,
				},
					react.createElement("div", { className: "hud-modal-card hud-modal-card-sm hud-git-merge-modal hud-git-conflict-modal", "data-hud-dialog": "merge-conflict", onClick: (event) => event.stopPropagation() },
						react.createElement("div", { className: "hud-modal-head" },
							react.createElement(Icon, { name: conflictIsCherryPick ? "cherry-pick" : "git-merge", size: 13 }),
							react.createElement("span", { className: "hud-modal-title" }, conflictTitle),
							react.createElement("button", { type: "button", className: "hud-modal-close", onClick: closeMergeConflict, disabled: mergeConflictBusy }, t("closeModal"))),
						react.createElement("div", { className: "hud-modal-body" },
							react.createElement("div", { className: "hud-confirm-body" },
								react.createElement("div", { className: "hud-git-merge-route" },
									react.createElement("span", { className: "hud-git-merge-branch" }, conflictIsCommitBased ? String(mergeConflict.commit ?? "").slice(0, 7) : mergeConflict.sourceBranch),
									react.createElement("span", { className: "hud-git-merge-arrow", "aria-hidden": "true" }, "→"),
									react.createElement("span", { className: "hud-git-merge-branch" }, conflictIsCommitBased ? (mergeConflict.branch || t("gitMergeReasonCurrent")) : mergeConflict.targetBranch)),
								mergeConflict.kind !== "branch" || mergeConflict.targetPath === "" ? null : react.createElement("div", { className: "hud-git-merge-path" },
									react.createElement("span", { className: "hud-git-merge-path-label" }, mergeConflict.targetMain ? t("gitMergePathMain") : t("gitMergePathTarget")),
									react.createElement("span", { className: "hud-git-merge-path-value" }, mergeConflict.targetPath)),
								mergeConflict.kind === "branch" && mergeConflict.targetTemporary ? react.createElement("div", { className: "hud-confirm-note" }, t("gitMergeTemporaryNote")) : null,
								react.createElement("div", { className: "hud-confirm-note" }, conflictNotice),
								react.createElement("div", { className: "hud-git-group" },
									react.createElement("span", null, t("gitConflictFiles")),
									react.createElement("span", { className: "hud-git-group-count" }, String(conflictFiles.length))),
								react.createElement("div", { className: "hud-confirm-list" }, conflictFiles.length === 0
									? react.createElement("span", null, t("gitMergeNoConflictFiles"))
									: conflictFiles.map((file) => react.createElement("span", { key: file, className: "hud-git-conflict-file" }, file))),
								react.createElement("div", { className: "hud-confirm-actions" },
									react.createElement("button", { type: "button", className: "hud-btn-small", "data-kind": "cancel", onClick: closeMergeConflict, disabled: mergeConflictBusy }, conflictAbandonLabel),
									react.createElement("button", { type: "button", className: "hud-btn-small hud-git-merge-submit", onClick: () => { void resolveMergeConflict(); }, disabled: mergeConflictBusy }, mergeConflictBusy ? t("gitConflictInserting") : t("gitConflictResolve")))))));

				// v0.28.1：展开态分支行外包一层热区，悬停时右侧出现「...」按钮；按钮与行按钮互不嵌套。
				const repoBranchRow = isRepo ? react.createElement("div", {
					className: "hud-git-branch-row-wrap",
					onContextMenu: (event) => { event.preventDefault(); event.stopPropagation(); openBranchMoreMenu(event); },
				},
					react.createElement("button", {
						type: "button",
						ref: branchBtnRef,
						className: "hud-git-branch-row",
						title: t("gitBranchSwitch"),
						"aria-haspopup": "menu",
						"aria-expanded": branchMenu !== null,
						disabled: writing !== null,
						onClick: toggleBranchMenu,
						onMouseEnter: showCheckoutTip,
						onMouseLeave: scheduleCheckoutTipClose,
					},
						// v0.28.0：与下方官方入口行保持一致，使用 16px 图标列与 8px 间距。
						react.createElement(Icon, { name: "git-branch", size: 16 }),
						react.createElement("span", { className: "hud-git-branch-row-name" }, checkoutHeadText),
						react.createElement("span", { className: "hud-git-branch-row-kind" }, checkoutKind?.label ?? "")),
					react.createElement("button", {
						type: "button",
						className: "hud-git-branch-more hud-more-btn",
						"aria-label": t("gitBranchMore"),
						"aria-haspopup": "menu",
						"aria-expanded": branchMoreMenu !== null,
						title: t("gitBranchMore"),
						disabled: writing !== null,
						onClick: openBranchMoreMenu,
					}, react.createElement(Icon, { name: "more" }))) : null;
				// v0.28.1：分支行右侧菜单；查看分支置顶，其后是官方目录菜单同款定位与复制路径。
				const branchMoreMenuNode = branchMoreMenu === null ? null : react.createElement(HudMenu, {
					items: [
						{ key: "view-branches", label: t("gitBranchView"), icon: { asset: "git-branch" },
							run: () => { openBranchMenu(null, branchBtnRef.current); } },
						{ key: "reveal-root", label: revealFolderLabel(t, props.fileManager), icon: { asset: "folder" }, separatorBefore: true,
							disabled: checkoutPath === "", run: () => { void revealCheckoutRoot(); } },
						{ key: "copy-root", label: t("workspaceMenuCopyPath"), icon: { asset: "copy" },
							disabled: checkoutPath === "", run: () => { void copyWithToast(checkoutPath, t("copiedWorkspacePath")); } },
					],
					x: branchMoreMenu.x, y: branchMoreMenu.y, label: t("gitBranchMore"),
					onClose: () => setBranchMoreMenu(null),
				});
				// v0.28.1：分支菜单贴面板外侧展示；外部空间不足时回退到旧的下方浮层。
				const branchMenuViewportHeight = Number.isFinite(globalThis.innerHeight) ? globalThis.innerHeight : 800;
				const branchMenuViewportWidth = Number.isFinite(globalThis.innerWidth) ? globalThis.innerWidth : 1280;
				const branchMenuHeightCap = Math.max(120, Math.min(BRANCH_MENU_MAX_HEIGHT, Math.floor(branchMenuViewportHeight * 0.5)));
				const branchMenuStyle = branchMenu === null ? null : branchMenu.outside === true ? {
					position: "fixed", zIndex: 2147483005,
					left: branchMenu.left, right: branchMenu.right, top: branchMenu.top, bottom: branchMenu.bottom,
					width: Math.min(BRANCH_MENU_WIDTH, branchMenu.maxWidth), minWidth: 0, maxWidth: branchMenu.maxWidth,
					maxHeight: Math.min(branchMenu.maxHeight, branchMenuHeightCap), boxSizing: "border-box",
					visibility: branchMenu.ready ? "visible" : "hidden",
				} : {
					position: "fixed", zIndex: 2147483005, left: branchMenu.left, top: branchMenu.top,
					width: Math.min(BRANCH_MENU_WIDTH, Math.max(160, branchMenuViewportWidth - 16)), minWidth: 0,
					maxHeight: branchMenuHeightCap, boxSizing: "border-box",
					visibility: branchMenu.ready ? "visible" : "hidden",
				};
				return react.createElement(react.Fragment, null,
					filesOnly ? renderGitFilesPanel()
					: react.createElement("div", { className: "hud-section" },
						react.createElement(ModuleHead, {
							icon: "git",
							// v0.28.0：仓库态折叠标题显示分支名 + 目录类型，展开态恢复 Git 文字。
							title: isRepo && props.fold
								? react.createElement(react.Fragment, null,
									react.createElement("span", { className: "hud-git-head-branch" }, checkoutHeadText),
									react.createElement("span", { className: "hud-git-head-kind" }, checkoutKind?.label ?? ""))
								: "Git",
							titleClassName: isRepo && props.fold ? "hud-git-head-title" : undefined,
							// v0.22.1：写操作进行中标题行显示进度文案，替代变更计数。
							// v0.28.0：仓库态只在折叠标题显示变更数量；展开后的 git 标题行不再展示数字标签。
							countText: writing !== null ? t("gitBusy") : isRepo && gitCount !== null ? gitCount.text : null,
						// 折叠态计数放标题行右侧、箭头左侧；写操作进度沿用旧位置。
							countBesideTitle: writing === null && (!isRepo || !props.fold),
							countTone: writing !== null || !isRepo ? undefined : gitCount?.tone,
							fold: props.fold,
							onToggle: () => props.onFoldChange(!props.fold),
							// 折叠态标题行整行可触发目录悬停卡片；展开态仅分支行触发。
							headProps: isRepo && props.fold ? { onMouseEnter: showCheckoutTip, onMouseLeave: scheduleCheckoutTipClose } : undefined,
						// 错误态右侧为「重试」按钮；仓库态的旧分支按钮已移除（分支入口移到展开后的分支行）；
						// 非仓库：右侧为「初始化仓库」；加载中右侧留空，避免先摆错按钮。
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
							: loading || isRepo
								? null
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
							status ?? react.createElement("div", { className: "hud-git-actions" },
								react.createElement("button", {
									type: "button",
									ref: openBtnRef,
									className: "hud-btn-small hud-git-btn",
									title: t("gitGraph"),
									onMouseEnter: prefetchGraph,
									onFocus: prefetchGraph,
									onClick: openGraph,
								}, react.createElement(Icon, { name: "git-graph" }), t("gitGraph")),
								react.createElement("button", {
									type: "button",
									className: "hud-btn-small hud-git-btn",
									// v0.21.1：无变更文件时也允许打开 commit 弹窗（弹窗内再按暂存状态置灰
									// AI generate / commit），用户仍可查看并修改 AI 生成提示词。
							title: t("gitCommitTitle"),
							onClick: openCommit,
						}, react.createElement(Icon, { name: "commit" }), t("gitCommitTitle")),
						react.createElement("button", {
									type: "button",
									className: "hud-btn-small hud-git-btn",
									disabled: revertableCount === 0 || writing !== null,
							title: t("gitRevertAllTitle"),
							onClick: openRevertAllConfirm,
						}, react.createElement(Icon, { name: "revert", size: 13 }), t("gitRevertOption"))),
						// v0.28.0：分支行位于三个操作按钮下方。
							repoBranchRow,
							isRepo && props.localChangesSessionId && props.showLocalChanges === true ? react.createElement(OfficialLocalChanges, {
								key: props.localChangesSessionId,
								sessionId: props.localChangesSessionId,
								git: props.git,
							}) : null,
							isRepo && !showFiles ? react.createElement(GitFilesPanelTrigger, { onClick: () => openGitFilesPanel(props) }) : null,
							// v0.26.1：内联模块与浮窗 / 侧栏共用新的审阅样式（暂存概览、分组文字操作、分割线与宽松行距）。
							// 没有变更、或文件改为在浮窗 / 侧栏展示时不渲染内联文件区（原底部的修改 / 新增 / 删除 / 未跟踪统计行已移除）。
							isRepo && showFiles && !clean ? react.createElement("div", { className: "hud-git-files-inline hud-git-review", "data-state": "changes" },
								react.createElement("div", { className: "hud-git-files-overview" }, rail, legend),
								renderFileGroups()) : null)),
					// 挂到 body，避免 HUD 的层叠上下文让弹窗落在 DSH 浮窗下方。
					modal === null && confirmModal === null && commitModal === null && mergeBranchModal === null && mergeConflictModal === null ? null : react_dom.createPortal(
						react.createElement(react.Fragment, null, modal, confirmModal, commitModal, mergeBranchModal, mergeConflictModal), document.body),
					renderGraphMergePicker(),
					// 面板内的 overflow/transform 会裁剪固定定位的菜单。
					fileMenu === null ? null : react_dom.createPortal(fileMenu, document.body),
					branchMoreMenuNode,
					// 文件全名提示：portal 到 body，固定定位在 HUD 面板外侧、与文件行对齐。
					fileTip === null ? null : react_dom.createPortal(
						react.createElement("div", {
							className: "hud-info-tip",
							role: "tooltip",
							ref: filesOnly ? (node) => { fileTipNode.current = node; positionFileTip(node); } : undefined,
							style: filesOnly ? { ...fileTip.style, pointerEvents: "none" } : fileTip.style,
							onMouseEnter: cancelFileTipClose,
							onMouseLeave: scheduleFileTipClose,
						}, hudHoverCardContent(gitChangeHoverInfo(fileTip, props.git?.root, t))),
						document.body),
					// v0.28.0：目录信息悬停卡片；与变更文件悬停框一致，可移入并选中复制路径。
					checkoutTip === null ? null : react_dom.createPortal(
						react.createElement("div", {
							className: "hud-info-tip hud-session-tip",
							role: "tooltip",
							style: checkoutTip.style,
							onMouseEnter: cancelCheckoutTipClose,
							onMouseLeave: scheduleCheckoutTipClose,
						}, gitCheckoutHoverContent(checkoutTip)),
						document.body),
					branchMenu === null ? null : react_dom.createPortal(react.createElement("div", {
						ref: branchMenuRef,
						className: "hud-branch-menu",
						role: "menu",
						// v0.19.0：分支菜单同样属于「打开期间保持悬停面板展开」的浮层。
						// position/zIndex 内联兜底：任何情况下菜单都是浮层，不占文档流（避免破坏 .hud-section 相邻分隔线）；
						// ready 前隐藏：定位/列表加载完成前不显示，杜绝闪现
						style: branchMenuStyle,
					},
						// 顶层「添加分支」：点击原地展开输入框（输入 + 取消 + 添加）
						react.createElement("div", { className: "hud-branch-add" },
							branchAddOpen
								? react.createElement(react.Fragment, null,
									react.createElement("div", { className: "hud-branch-add-row" },
										react.createElement("input", {
											...IME_INPUT_PROPS,
											ref: branchAddInputRef,
											className: "hud-branch-add-input",
											value: branchAddText,
											autoFocus: true,
											disabled: branchAddBusy,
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
										}, react.createElement(Icon, { name: "plus", size: 14 }))),
									react.createElement("label", { className: "hud-branch-switch-option" },
										react.createElement("input", {
											type: "checkbox",
											className: "hud-branch-switch-checkbox",
											checked: branchAddSwitch,
											disabled: branchAddBusy,
											onChange: (event) => setBranchAddSwitch(event.target.checked === true),
										}),
										react.createElement("span", { className: "hud-branch-switch-label" }, t("gitBranchSwitchToNew"))))
								: react.createElement("button", {
									type: "button",
									className: "hud-git-menu-item hud-branch-add-btn",
									onClick: startBranchAdd,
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
										: branchGroups.map((group, groupIndex) => react.createElement(react.Fragment, { key: group.key },
											groupIndex > 0 ? react.createElement("div", { className: "hud-branch-divider" }) : null,
											group.kind === "all" ? null : react.createElement("div", {
												className: "hud-branch-group-title",
												title: group.path === "" ? undefined : group.path,
											},
												react.createElement("span", { className: "hud-branch-group-kind" },
													group.kind === "main" ? t("gitBranchGroupMain") : group.kind === "worktree" ? t("gitBranchGroupWorktree") : t("gitBranchGroupOther")),
												group.name === "" ? null : react.createElement("span", { className: "hud-branch-group-dir" }, group.name)),
											group.branches.map((name) => {
												const current = name === (props.git?.branch ?? null);
												const disabled = gitBranchDisabled(group, hasCurrentWorktree);
												const canDelete = !current && !disabled;
												const confirming = canDelete && branchDeleteConfirm === name;
												const renaming = branchRename !== null && branchRename.name === name;
												const itemProps = {
													key: name,
													className: "hud-branch-item",
													"data-current": current,
													"data-disabled": disabled ? "true" : undefined,
													"data-renaming": renaming ? "true" : undefined,
												};
												// v0.29.0：分支行编辑态参考待办模块：输入框 + 取消 + 确认，取消或点击其他区域退出。
												if (renaming) {
													return react.createElement("div", itemProps,
														react.createElement("div", { className: "hud-branch-rename" },
															react.createElement("input", {
																...IME_INPUT_PROPS,
																className: "hud-branch-rename-input",
																"data-branch-rename-control": "input",
																value: branchRename.text,
																autoFocus: true,
																disabled: branchRenameBusy,
																"aria-label": t("gitBranchRenameInput"),
																onChange: (event) => setBranchRename((prev) => prev === null || prev.name !== name ? prev : { ...prev, text: event.target.value }),
																onKeyDown: (event) => {
																	if (isImeComposing(event)) return;
																	if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); void renameBranch(); }
																	else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); cancelBranchRename(); }
																},
															}),
															react.createElement("button", {
																type: "button",
																className: "hud-ic-btn",
																"data-branch-rename-control": "cancel",
																"data-kind": "cancel",
																"aria-label": t("gitCancel"),
																title: t("gitCancel"),
																disabled: branchRenameBusy,
																onClick: cancelBranchRename,
															}, react.createElement(Icon, { name: "close", size: 14 })),
															react.createElement("button", {
																type: "button",
																className: "hud-ic-btn",
																"data-branch-rename-control": "confirm",
																"data-kind": "confirm",
																"aria-label": t("gitBranchRenameConfirm"),
																title: t("gitBranchRenameConfirm"),
																disabled: branchRenameBusy || branchRename.text.trim() === "" || branchRename.text.trim() === name,
																onClick: () => { void renameBranch(); },
															}, react.createElement(Icon, { name: "check", size: 14 }))));
												}
												const row = disabled
													? react.createElement("div", {
														role: "menuitem",
														className: "hud-git-menu-item hud-branch-disabled",
														"aria-disabled": "true",
														title: t("gitBranchOccupied"),
														"data-disabled": "true",
													},
														react.createElement("span", { className: "hud-branch-check" }, current ? "\u2713" : ""),
														react.createElement("span", { className: "hud-branch-name" }, name))
													: react.createElement("button", {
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
														react.createElement("span", { className: "hud-branch-name" }, name));
												// v0.29.0：所有分支都提供重命名；当前分支与其他工作树占用的分支不可删除，只显示重命名。
												const renameIcon = officialIcon("IconEditOutlineRegular") === null
													? react.createElement(Icon, { name: "rename", size: 12 })
													: react.createElement(OfficialIcon, { name: "IconEditOutlineRegular", size: 12, color: "currentColor" });
												const renameButton = react.createElement("button", {
													type: "button",
													className: "hud-branch-rename-btn",
													"aria-label": t("gitBranchRename"),
													title: t("gitBranchRename"),
													onClick: (event) => { event.stopPropagation(); startBranchRename(name); },
												}, renameIcon);
												const deleteButton = canDelete ? react.createElement("button", {
													type: "button",
													className: "hud-branch-delete",
													"aria-label": t("gitBranchDelete"),
													title: t("gitBranchDelete"),
													onClick: (event) => { event.stopPropagation(); setBranchDeleteConfirm(name); },
												}, react.createElement(Icon, { name: "trash-outline", size: 12, color: "var(--dsw-alias-state-error-primary)" })) : null;
												const actions = confirming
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
													: react.createElement(react.Fragment, null, renameButton, deleteButton);
												return react.createElement("div", itemProps, row,
													react.createElement("span", {
														className: "hud-branch-actions",
														"data-confirming": confirming,
														onClick: (event) => event.stopPropagation(),
														onContextMenu: (event) => { event.preventDefault(); event.stopPropagation(); },
													}, actions));
											})))),
						branchMergeFooter), document.body),
				);
			}
