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
					if (!globalThis.localStorage) return false;
					globalThis.localStorage.setItem(storageKey, JSON.stringify(storage ?? {}));
					return true;
				} catch { return false; }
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
			function migrateWorkspaceScope(storage, workspaceKey, candidates, paths = []) {
				if (!isStorageRecord(storage) || typeof workspaceKey !== "string" || workspaceKey.trim() === "") return { migrated: false };
				const list = Array.isArray(candidates) ? candidates.filter((id) => typeof id === "string" && id !== "") : [];
				const marks = isStorageRecord(storage[WORKSPACE_MIGRATED_KEY]) ? storage[WORKSPACE_MIGRATED_KEY] : {};
				if (marks[workspaceKey] === WORKSPACE_MIGRATED_VERSION) return { migrated: false };
				const notesById = isStorageRecord(storage[NOTES_STORAGE_KEY]) ? storage[NOTES_STORAGE_KEY] : {};
				const todosById = isStorageRecord(storage[TODOS_STORAGE_KEY]) ? storage[TODOS_STORAGE_KEY] : {};
				const stampOf = entry => (Array.isArray(entry.notes) ? entry.notes : [entry])
					.reduce((stamp, note) => Math.max(stamp, Number(note?.updatedAt) || 0), 0);
				let best = null;
				for (const id of list) {
					const entry = notesById[id];
					if (!isStorageRecord(entry)) continue;
					// 历史便笺未写 updatedAt：给 0 兜底戳，保证「有戳的记录」优先
					const stamp = stampOf(entry);
					const explicit = Number.isFinite(entry.updatedAt);
					const bestExplicit = best !== null && Number.isFinite(best.entry.updatedAt);
					if (best === null || stamp > best.stamp || (stamp === best.stamp && explicit && !bestExplicit)) {
						best = { stamp, entry, id };
					}
				}
				let todos = [];
				for (const id of list) {
					const entry = todosById[id];
					if (Array.isArray(entry)) todos = mergeTodoLists(todos, entry);
				}
				// 目录级数据优先于更早的会话级备份。已清空的列表也是有效记录。
				const sources = paths.filter(path => !marks[`owner:${path}`] || marks[`owner:${path}`] === workspaceKey);
				const documents = sources.flatMap(path => {
					const doc = normalizeNoteDocument(notesById[path]);
					return doc ? [{ path, doc }] : [];
				});
				const lists = sources.filter(path => Array.isArray(todosById[path]));
				if (lists.length) todos = lists.reduce((all, path) => mergeTodoLists(all, todosById[path]), []);
				let noteValue = best === null ? null : { ...best.entry, imageSource: best.id };
				if (documents.length) {
					const notes = new Map();
					const imageSources = [];
					for (const { path, doc } of documents) {
						for (const note of doc.notes) {
							if (!notes.has(note.id) || notes.get(note.id).updatedAt < note.updatedAt) notes.set(note.id, note);
						}
						// 不移动 IndexedDB 原件。首次写入新键前，按来源读取旧图片与更早的会话备份。
						imageSources.push({ path, fallback: doc.imageSource, keys: doc.notes.map(note => note.imageKey ?? note.id) });
					}
					noteValue = { v: NOTE_STORAGE_VERSION, height: documents[0].doc.height, notes: [...notes.values()],
						nextNumber: Math.max(...documents.map(item => item.doc.nextNumber)), imageSources };
				}
				const mergedNotes = { ...notesById };
				const mergedTodos = { ...todosById };
				if (noteValue !== null && !Object.hasOwn(mergedNotes, workspaceKey)) mergedNotes[workspaceKey] = noteValue;
				if ((lists.length || todos.length) && !Object.hasOwn(mergedTodos, workspaceKey)) mergedTodos[workspaceKey] = todos;
				const next = { ...storage };
				if (noteValue !== null) next[NOTES_STORAGE_KEY] = mergedNotes;
				if (lists.length || todos.length) next[TODOS_STORAGE_KEY] = mergedTodos;
				next[WORKSPACE_MIGRATED_KEY] = { ...marks, [workspaceKey]: WORKSPACE_MIGRATED_VERSION };
				for (const path of sources) {
					if (Object.hasOwn(notesById, path) || Object.hasOwn(todosById, path)) next[WORKSPACE_MIGRATED_KEY][`owner:${path}`] = workspaceKey;
				}
				return { migrated: true, storage: next, note: noteValue, todos };
			}
			/** 写入两个存储表后再标记迁移完成；候选晚到或写入失败时可安全重试。 */
			function migrateWorkspaceStorage(workspaceKey, candidates, paths) {
				if (!candidates?.length && !paths?.length) return;
				const keys = [NOTES_STORAGE_KEY, TODOS_STORAGE_KEY, WORKSPACE_MIGRATED_KEY];
				const snapshot = Object.fromEntries(keys.map(key => [key, loadJsonStorage(key) ?? {}]));
				const result = migrateWorkspaceScope(snapshot, workspaceKey, candidates, paths);
				if (!result.migrated || (result.note === null && result.storage[TODOS_STORAGE_KEY] === snapshot[TODOS_STORAGE_KEY])) return;
				for (const key of keys) {
					if (result.storage[key] !== snapshot[key] && !commitStorage(key, result.storage[key])) return;
				}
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
				const previous = new Map(Array.isArray(stored) ? options.previous?.map(item => [item.id, item]) : undefined);
				const latest = new Map(remote.map(item => [item.id, item]));
				const updates = list.flatMap(item => {
					const before = previous.get(item.id);
					if (before === undefined) return [item];
					const current = latest.get(item.id);
					if (current === undefined) return [];
					return [{
						...current,
						text: before.text === item.text ? current.text : item.text,
						done: before.done === item.done ? current.done : item.done,
					}];
				});
				const merged = mergeTodoLists(updates, remote);
				const ordered = [...merged.filter(item => !item.done), ...merged.filter(item => item.done)];
				writeStorageEntry(storage, workspaceKey, ordered);
				commitStorage(storageKey, storage);
				return ordered;
			}
