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
			 * 便笺图片引用：正文保留用户输入的中英文图号。元数据记录图片 id、
			 * 字符范围和可选的删除状态。没有 `imageRefs` 的旧便笺按空数组处理。
			 */
			function noteImageRefLabel(index) {
				return interpolate(t("noteImageRefText"), { index: String(index + 1) });
			}

			/** 丢弃越界、重叠、坏类型或不再符合图号格式的引用元数据（正文不变）。 */
			function normalizeNoteImageRefs(refs, text, imageIds, appendedFrom = Infinity) {
				const source = typeof text === "string" ? text : "";
				const out = [];
				for (const entry of Array.isArray(refs) ? refs : []) {
					if (entry === null || typeof entry !== "object") continue;
					const imageId = typeof entry.imageId === "string" ? entry.imageId : "";
					const start = Number(entry.start);
					const length = Number(entry.length);
					if (imageId === "" || !Number.isInteger(start) || !Number.isInteger(length) || length <= 0) continue;
					const end = start + length;
					if (start < 0 || end > source.length) continue;
					if (!/^(?:图|[Ii]mage )[1-9]\d*$/u.test(source.slice(start, end))) continue;
					const ref = { imageId, start, length };
					if (entry.deleted === true) ref.deleted = true;
					out.push(ref);
				}
				out.sort((left, right) => left.start - right.start || left.length - right.length);
				const nonOverlapping = [];
				let cursor = 0;
				for (const ref of out) {
					if (ref.start < cursor) continue;
					nonOverlapping.push(ref);
					cursor = ref.start + ref.length;
				}
				if (!Array.isArray(imageIds)) return nonOverlapping;
				// 完整匹配数字串，避免输入“图10”时把前缀“图1”误绑到第一张。
				// 已绑定的编号始终跟随原图片，只有新增附件补齐原编号时才恢复删除标记。
				const existing = new Map(nonOverlapping.map(ref => [ref.start, ref]));
				const matched = [];
				for (const match of source.matchAll(/(?:图|[Ii]mage )([1-9]\d*)/gu)) {
					const start = match.index;
					const length = match[0].length;
					const ref = existing.get(start);
					const index = Number(match[1]) - 1;
					if (ref?.deleted && index >= appendedFrom && imageIds[index]) {
						matched.push({ imageId: imageIds[index], start, length });
					} else if (ref?.length === length) matched.push(ref);
					else {
						// 手输时跳过 preimage、@image 和 /image 等片段，显式插入的引用仍可紧邻文字。
						if (match[0][0] !== "图" && /[A-Za-z_@/]/u.test(source[start - 1] ?? "")) continue;
						const imageId = imageIds[index];
						if (imageId) matched.push({ imageId, start, length });
					}
				}
				return matched;
			}

			/**
			 * 用一次连续区间替换正文并同步移动/裁剪引用范围。
			 * 插入纯文本时 `imageId` 为空；插入图片引用时把新范围登记到同一结果里。
			 */
			function noteReplaceImageRefRange(text, refs, start, end, insertText, imageId) {
				const source = typeof text === "string" ? text : "";
				const clamp = (value) => Math.max(0, Math.min(Number.isFinite(value) ? Math.trunc(value) : 0, source.length));
				const from = clamp(start);
				const to = Math.max(from, clamp(end));
				const inserted = typeof insertText === "string" ? insertText : "";
				const delta = inserted.length - (to - from);
				const moved = [];
				for (const ref of normalizeNoteImageRefs(refs, source)) {
					const refEnd = ref.start + ref.length;
					if (refEnd <= from) {
						moved.push(ref);
					} else if (ref.start >= to) {
						// 恰好插在引用之前时整段后移；插在引用末尾时保留原范围。
						moved.push({ ...ref, start: ref.start + delta });
					}
				}
				if (typeof imageId === "string" && imageId !== "" && inserted !== "") {
					moved.push({ imageId, start: from, length: inserted.length });
				}
				const nextText = source.slice(0, from) + inserted + source.slice(to);
				return {
					text: nextText,
					refs: normalizeNoteImageRefs(moved, nextText),
					caret: from + inserted.length,
				};
			}

			/** 普通输入、粘贴或补全改了文字后，以单段差异对齐既有引用。 */
			function noteTextEdit(oldText, newText) {
				const before = typeof oldText === "string" ? oldText : "";
				const after = typeof newText === "string" ? newText : "";
				let prefix = 0;
				const limit = Math.min(before.length, after.length);
				while (prefix < limit && before[prefix] === after[prefix]) prefix += 1;
				let suffix = 0;
				while (suffix < limit - prefix
					&& before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix += 1;
				return { start: prefix, end: before.length - suffix, inserted: after.slice(prefix, after.length - suffix) };
			}
			function reconcileNoteImageRefs(oldText, refs, newText) {
				const { start, end, inserted } = noteTextEdit(oldText, newText);
				return noteReplaceImageRefRange(oldText, refs, start, end, inserted, null).refs;
			}
			/** 按字面查找，忽略大小写，保留原正文的字符位置。 */
			function noteFindMatches(text, query) {
				if (query === "") return [];
				const pattern = new RegExp(query.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"), "giu");
				return Array.from(text.matchAll(pattern), (match) => ({ start: match.index, end: match.index + match[0].length }));
			}
			/** 一次完成替换，平移未被覆盖的图片引用和 @ 引用。 */
			function replaceNoteMatches(note, matches, replacement) {
				const edits = matches.filter(({ start, end }) => note.text.slice(start, end) !== replacement);
				let cursor = 0;
				const chunks = edits.map(({ start, end }) => {
					const chunk = note.text.slice(cursor, start) + replacement;
					cursor = end;
					return chunk;
				});
				const move = (ranges, lengthOf) => {
					let index = 0, delta = 0;
					return ranges.flatMap((range) => {
						while (index < edits.length && edits[index].end <= range.start) {
							const edit = edits[index++];
							delta += replacement.length - (edit.end - edit.start);
						}
						if (index < edits.length && edits[index].start < range.start + lengthOf(range)) return [];
						return [{ ...range, start: range.start + delta }];
					});
				};
				return {
					text: chunks.join("") + note.text.slice(cursor),
					imageRefs: move(normalizeNoteImageRefs(note.imageRefs, note.text), (ref) => ref.length),
					mentionKinds: move(normalizeNoteMentionKinds(note.mentionKinds, note.text).sort((a, b) => a.start - b.start), (ref) => ref.token.length),
				};
			}
			function markNoteFindMatch(segments, match) {
				if (match === null) return segments;
				let cursor = 0;
				return segments.flatMap((segment) => {
					const start = cursor;
					cursor += segment.text.length;
					if (match.end <= start || match.start >= cursor) return [segment];
					const from = Math.max(0, match.start - start);
					const to = Math.min(segment.text.length, match.end - start);
					return [
						{ ...segment, text: segment.text.slice(0, from) },
						{ ...segment, text: segment.text.slice(from, to), findMatch: true },
						{ ...segment, text: segment.text.slice(to) },
					].filter((part) => part.text !== "");
				});
			}
			function normalizeNoteMentionKinds(ranges, text) {
				const source = typeof text === "string" ? text : "";
				return (Array.isArray(ranges) ? ranges : []).filter((range) =>
					Number.isInteger(range?.start) && range.start >= 0 && typeof range.token === "string" && /^@./u.test(range.token)
					&& ["file", "folder", "session"].includes(range.kind)
					&& source.slice(range.start, range.start + range.token.length) === range.token);
			}
			function moveNoteMentionKinds(ranges, { start, end, inserted }) {
				const delta = inserted.length - (end - start);
				return ranges.flatMap((range) => {
					if (range.start + range.token.length <= start) return [range];
					if (range.start >= end) return [{ ...range, start: range.start + delta }];
					return [];
				});
			}

			/** 图片重排或删除后，仅更新有效引用的数字，保留原文的语言和大小写。 */
			function renumberNoteImageRefs(text, refs, orderedIds, caret = null, mentionKinds) {
				const source = typeof text === "string" ? text : "";
				const ids = Array.isArray(orderedIds) ? orderedIds : [];
				let nextCaret = Number.isFinite(caret) ? Math.max(0, Math.min(Math.trunc(caret), source.length)) : null;
				// 逐个引用调整光标时必须始终与修改前的光标比较；nextCaret 会累加前面引用造成的位移。
				const caretBase = nextCaret;
				let nextText = "";
				let cursor = 0;
				const nextRefs = [];
				const edits = [];
				for (const ref of normalizeNoteImageRefs(refs, source)) {
					if (ref.start < cursor) continue;
					nextText += source.slice(cursor, ref.start);
					const index = ids.indexOf(ref.imageId);
					const oldEnd = ref.start + ref.length;
					const start = nextText.length;
					if (index < 0) {
						// 保留被删图片的原编号与范围，其他图片仍按现有顺序改号。
						nextText += source.slice(ref.start, oldEnd);
						nextRefs.push({ ...ref, start, deleted: true });
					} else {
						const previous = source.slice(ref.start, oldEnd);
						const label = previous.replace(/\d+$/u, String(index + 1));
						nextText += label;
						if (previous !== label) edits.push({ start: ref.start, end: oldEnd, inserted: label });
						nextRefs.push({ imageId: ref.imageId, start, length: label.length });
						if (nextCaret !== null && caretBase !== null) {
							if (oldEnd <= caretBase) nextCaret += label.length - ref.length;
							else if (ref.start < caretBase && caretBase < oldEnd) nextCaret = start + (caretBase - ref.start);
						}
					}
					cursor = oldEnd;
				}
				nextText += source.slice(cursor);
				return {
					text: nextText,
					refs: nextRefs,
					caret: nextCaret === null ? null : Math.max(0, Math.min(nextCaret, nextText.length)),
					...(mentionKinds?.length ? { mentionKinds: edits.reduceRight((rows, edit) => moveNoteMentionKinds(rows, edit), mentionKinds) } : {}),
				};
			}

			/** 镜像层切分：引用范围优先着色，其余文字仍沿用 / 与 @ 的 token 样式。 */
			function noteMirrorSegments(text, refs, imageIds) {
				const source = typeof text === "string" ? text : "";
				const known = new Set(Array.isArray(imageIds) ? imageIds : []);
				const ranges = normalizeNoteImageRefs(refs, source, imageIds).filter((ref) => ref.deleted === true || known.has(ref.imageId));
				if (ranges.length === 0) return noteTokenSegments(source);
				const segments = [];
				let cursor = 0;
				let refIndex = 0;
				// 英文图号的空格可能跨越 @ 或 / 标记的边界，下一段要跳过已绘制的部分。
				let pos = 0;
				for (const segment of noteTokenSegments(source)) {
					const start = cursor;
					const end = start + segment.text.length;
					cursor = end;
					pos = Math.max(pos, start);
					while (refIndex < ranges.length && ranges[refIndex].start + ranges[refIndex].length <= start) refIndex += 1;
					while (refIndex < ranges.length && ranges[refIndex].start < end) {
						const ref = ranges[refIndex];
						if (ref.start < pos) { refIndex += 1; continue; }
						if (ref.start > pos) segments.push({ ...segment, text: source.slice(pos, ref.start) });
						segments.push({ text: source.slice(ref.start, ref.start + ref.length), ref: true, start: ref.start, deleted: ref.deleted === true });
						pos = ref.start + ref.length;
						refIndex += 1;
					}
					if (pos < end) segments.push({ ...segment, text: source.slice(pos, end) });
				}
				return segments;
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
							...(typeof entry.imageKey === "string" ? { imageKey: entry.imageKey } : {}),
							title: typeof entry.title === "string" ? entry.title : "",
							text: typeof entry.text === "string" ? entry.text : "",
							imageRefs: Array.isArray(entry.imageRefs) ? entry.imageRefs : [],
							...(Array.isArray(entry.mentionKinds) ? { mentionKinds: normalizeNoteMentionKinds(entry.mentionKinds, entry.text ?? "") } : {}),
							updatedAt: Number.isFinite(entry.updatedAt) ? entry.updatedAt : 0,
						});
					}
					// 标题编号只增不复用：nextNumber 存在旧值就沿用，否则取现有最大编号 + 1。
					const highest = notes.length === 0 ? 0 : nextNoteNumber(notes) - 1;
					const stored = Number.isFinite(raw.nextNumber) && raw.nextNumber >= 1 ? Math.floor(raw.nextNumber) : 0;
					return { notes, height, legacy: false, imageSource: raw.imageSource,
						...(Array.isArray(raw.imageSources) ? { imageSources: raw.imageSources } : {}),
						nextNumber: Math.max(stored, highest + 1, 1) };
				}
				if (typeof raw.text === "string" || Number.isFinite(raw.updatedAt)) {
					return {
						notes: [{
							id: newNoteId(),
							title: defaultNoteTitle(1),
							text: typeof raw.text === "string" ? raw.text : "",
							imageRefs: [],
							updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
						}],
						height,
						imageSource: raw.imageSource,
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
				migrateWorkspaceStorage(scope.key, props.workspaceCandidates, props.workspacePaths);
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
					...(typeof doc.imageSource === "string" ? { imageSource: doc.imageSource } : {}),
					...(Array.isArray(doc.imageSources) ? { imageSources: doc.imageSources } : {}),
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
						tx.oncomplete = () => resolve(request.result ?? (mode === "readonly" ? null : true));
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
				return noteImageMemory.get(key) ?? record.images ?? null;
			}
			/** 写某作用域的图片映射：IndexedDB 与内存降级同时写，返回是否已持久化。 */
			async function writeNoteImageMap(key, images) {
				if (typeof key !== "string" || key === "") return false;
				const record = { key, updatedAt: Date.now(), images };
				const written = await noteImageRequest("readwrite", (store) => store.put(record));
				if (written !== null) noteImageMemory.delete(key);
				else noteImageMemory.set(key, images);
				return written !== null;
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

			async function noteClipboardPng(blob) {
				if (blob.type === "image/png") return blob;
				const url = URL.createObjectURL(blob);
				try {
					const image = new Image();
					image.src = url;
					await image.decode();
					const canvas = document.createElement("canvas");
					canvas.width = image.naturalWidth;
					canvas.height = image.naturalHeight;
					const context = canvas.getContext("2d");
					if (context === null) throw new Error("Image conversion unavailable");
					context.drawImage(image, 0, 0);
					return await new Promise((resolve, reject) => {
						canvas.toBlob((png) => png ? resolve(png) : reject(new Error("Image conversion failed")), "image/png");
					});
				} finally {
					URL.revokeObjectURL(url);
				}
			}

			async function copyNoteImage(image) {
				if (!image?.blob) return false;
				try {
					const files = ctx.get?.("fileActions");
					if (typeof files?.copyImage === "function") {
						await files.copyImage({
							url: image.url,
							name: image.name,
							mediaType: image.type,
							read: async () => image.blob,
						});
					} else {
						const clipboard = globalThis.navigator?.clipboard;
						const ClipboardItem = globalThis.ClipboardItem;
						if (typeof clipboard?.write !== "function" || typeof ClipboardItem !== "function") return false;
						// 先发起剪贴板写入，再异步解码，保留这次点击的用户激活。
						const png = noteClipboardPng(image.blob);
						void png.catch(() => {});
						await clipboard.write([new ClipboardItem({ "image/png": png })]);
					}
					return true;
				} catch { return false; }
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
				const overlayDismiss = useOverlayDismiss(props.onClose, true);
				const dialogStyle = props.clearAll ? "clear" : props.overwriteContent ? "overwrite-chat" : undefined;
				const modal = react.createElement("div", {
					className: "hud-modal hud-settings-modal",
					role: "dialog",
					"aria-modal": "true",
					"aria-label": props.title,
					...overlayDismiss,
				},
					react.createElement("div", { className: "hud-modal-card hud-modal-card-sm", "data-hud-dialog": dialogStyle, onClick: (event) => event.stopPropagation() },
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
				const [copyFeedback, setCopyFeedback] = react.useState(null);
				const dragRef = react.useRef(null);
				const suppressClickRef = react.useRef(false);
				const frameRef = react.useRef(null);
				// 切图时复位缩放与平移，避免带着上一张的缩放看下一张。
				react.useEffect(() => {
					setZoom(1);
					setPan({ x: 0, y: 0 });
					setDragging(false);
					setCopyFeedback(null);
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
						}, percent),
						react.createElement("button", {
							type: "button",
							className: "hud-note-zoom-btn hud-note-zoom-copy",
							disabled: copyFeedback?.imageId === image.id && copyFeedback.state === "pending",
							title: t("noteImageCopy"),
							onClick: () => {
								const request = { imageId: image.id, state: "pending" };
								setCopyFeedback(request);
								void copyNoteImage(image).then((ok) => {
									setCopyFeedback((current) => current === request ? { ...request, state: ok ? "done" : "failed" } : current);
								});
							},
						}, react.createElement("span", { "aria-live": "polite" },
							t(copyFeedback?.imageId !== image.id || copyFeedback.state === "pending" ? "noteImageCopy"
								: copyFeedback.state === "done" ? "noteImageCopied" : "noteImageCopyFailed")))));
				return react_dom.createPortal(lightbox, document.body);
			}

			function openNoteFloat(props, noteId) {
				const { sessionId, workspaceKey, workspaceCandidates, workspacePaths, sendSessionId, noteMaxCount } = props;
				const targetSessionId = sendSessionId ?? sessionId;
				// 列表按设置打开。编辑器内切换便笺时沿用标签页当前所在的位置。
				const destination = (props.editorPlacement ?? props.noteDestination) === "sidebar" ? "sidebar" : "float";
				return openHudContentTab(NOTE_EDITOR_TAB, targetSessionId,
					{ sessionId, workspaceKey, workspaceCandidates, workspacePaths, sendSessionId, noteMaxCount, noteId },
					{ destination, key: targetSessionId });
			}

			function NoteFloatTab({ useTabInfo }) {
				const { panel, tab } = useTabInfo();
				const target = tab.navigation?.params;
				if (typeof target?.noteId !== "string" || tab.signal?.aborted) return null;
				const docked = panel?.isFloating === false;
				return react.createElement(NoteModule, {
					...target,
					key: JSON.stringify([target.sessionId, target.workspaceKey, target.noteId]),
					editorNoteId: target.noteId,
					editorPlacement: docked ? "sidebar" : "float",
					onCloseEditor: tab.actions?.close,
				});
			}

			/**
			 * v0.28.0：便笺悬停预览内容（只读）。
			 * 标题、图片缩略图与正文依次排列；缩略图不绑定点击放大，正文用静态文本保留换行。
			 * @param {{title:string,text?:string,images?:Array<{id?:string,url?:string}>}} tip 悬停信息。
			 * @returns 使用 .hud-hovercard 排版的内容节点。
			 */
			function noteHoverCardContent(tip) {
				const title = typeof tip?.title === "string" ? tip.title : "";
				const text = typeof tip?.text === "string" ? tip.text : "";
				const images = Array.isArray(tip?.images) ? tip.images : [];
				return react.createElement("div", { className: "hud-hovercard hud-note-hovercard" },
					react.createElement("div", { className: "hud-hovercard-title hud-hovercard-title-row" },
						react.createElement("span", { className: "hud-hovercard-leading-icon", "aria-hidden": "true" },
							react.createElement(Icon, { name: "note", size: 16 })),
						react.createElement("span", { className: "hud-hovercard-title-text" }, title)),
					images.length === 0 ? null : react.createElement("div", { className: "hud-note-tip-images" },
						images.map((image, index) => react.createElement("span", {
							key: image?.id ?? `image-${index}`,
							className: "hud-note-tip-image",
						}, react.createElement("img", {
							src: typeof image?.url === "string" ? image.url : "",
							alt: "",
							draggable: false,
						})))),
					text === "" ? null : react.createElement("div", { className: "hud-note-tip-text" }, text));
			}
			// 列表和浮窗共用图片写入队列，避免切换便笺时读到尚未提交的旧图片。
			const noteImageWriteQueues = new Map();

			function NoteModule(props) {
				const scope = react.useMemo(() => noteScope(props), [props.workspaceKey, props.sessionId]);
				const maxCount = normalizeNoteMaxCount(props.noteMaxCount ?? NOTE_COUNT_DEFAULT);
				const inPane = typeof props.editorNoteId === "string";
				const [doc, setDoc] = react.useState(() => initialNoteDocument(props));
				// 没有可用的会话浮窗时（如空白新建页），保留模块内编辑入口。
				const [view, setView] = react.useState(null);
				const [images, setImages] = react.useState([]);
				const [preview, setPreview] = react.useState(null);
				// null | { kind: "add"|"import"|"delete"|"deleteAll", noteId? }
				const [confirm, setConfirm] = react.useState(null);
				// v0.20.1：便笺条删除改为行内二次确认（不再弹窗）。
				const [deleteConfirmId, setDeleteConfirmId] = react.useState(null);
				const [barDrag, setBarDrag] = react.useState(null);
				const [barSettling, setBarSettling] = react.useState(false);
				const [imageDrag, setImageDrag] = react.useState(null);
				// v0.21.1：图片拖动落位的那一帧临时关闭 transform 过渡，避免「清空 transform + DOM 重排」
				// 同拍发生时每张缩略图按新旧基准位差再滑一遍（表现为松手后左右抽动）。
				const [imageSettling, setImageSettling] = react.useState(false);
				const areaRef = react.useRef(null);
				const pendingImageScroll = react.useRef(null);
				const [compositionDraft, setCompositionDraft] = react.useState(null);
				const [find, setFind] = react.useState(null);
				const findInputRef = react.useRef(null);
				const noteHistoryRef = react.useRef({ noteId: "", undo: [], redo: [], typing: null });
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
				// 最近一次在正文输入框中的有效选区（按便笺 id 记）；点缩略图「引用」前
				// 先 preventDefault 保焦点，键盘激活时也能把引用插回原来的光标位置。
				const selectionRef = react.useRef({ noteId: "", start: 0, end: 0 });
				// 供输入框快捷按钮的请求监听器始终调用最新一次渲染的「从聊天创建」。
				const createFromChatRef = react.useRef(null);
				const storageWarnRef = react.useRef(false);
				const docRef = react.useRef(doc);
				docRef.current = doc;
				react.useEffect(() => {
					if (!scope.workspace || !props.workspaceCandidates?.length) return;
					migrateWorkspaceStorage(scope.key, props.workspaceCandidates, props.workspacePaths);
					const next = readNoteDocument(scope.key);
					if (next === null) return;
					if (next.legacy) persistNoteDocument(scope, next);
					setDoc(next);
				}, [scope.key, props.workspaceCandidates?.join("\0"), props.workspacePaths?.join("\0")]);
				const viewRef = react.useRef(view);
				viewRef.current = view;
				const imagesRef = react.useRef(images);
				imagesRef.current = images;
				// v0.21.0 修复：新建便笺时把内存图片交接给图片加载 effect，避免异步写入完成前
				// 从 IndexedDB 读到旧记录而把刚导入的图片清空。
				const pendingImagesRef = react.useRef(null);
				const targetSessionId = props.sendSessionId === null || props.sendSessionId === undefined ? "" : props.sendSessionId;
				const composerHasContent = useComposerHasContent(targetSessionId);
				const editNoteId = props.editorNoteId ?? view?.noteId ?? "";
				const activeNote = editNoteId === "" ? null : doc.notes.find((note) => note.id === editNoteId) ?? null;
				const editNoteIdRef = react.useRef(editNoteId);
				editNoteIdRef.current = editNoteId;
				const findOpen = find?.noteId === editNoteId;
				const query = findOpen ? find.query : "";
				const matches = react.useMemo(() => noteFindMatches(activeNote?.text ?? "", query), [activeNote?.text, query]);
				const matchIndex = Math.min(find?.index ?? 0, matches.length - 1);
				const activeMatch = matches[matchIndex] ?? null;
				react.useEffect(() => {
					setFind((current) => current?.noteId === editNoteId ? current : null);
				}, [editNoteId]);
				react.useEffect(() => {
					if (activeMatch !== null && areaRef.current !== null) revealNoteTextRange(areaRef.current, "[data-note-find-match]");
				}, [activeMatch, query]);
				/** 本地存储不可用时只提示一次，避免每次按键都弹 toast。 */
				const warnStorageOnce = () => {
					if (storageWarnRef.current) return;
					storageWarnRef.current = true;
					toast(t("noteStorageUnavailable"), "warn");
				};
				const persistDoc = (next, requireStorage = false) => {
					const result = persistNoteDocument(scope, next);
					if (!result.persisted) {
						warnStorageOnce();
						if (requireStorage) return result;
					}
					docRef.current = next;
					setDoc(next);
					if (result.persisted) publishNoteChange(scope.key);
					return result;
				};
				const withNotePatch = (noteId, patch) => ({
					...docRef.current,
					notes: docRef.current.notes.map((note) => (note.id === noteId ? { ...note, ...patch, updatedAt: Date.now() } : note)),
				});
				const snapshotNoteContent = (note) => ({
					text: note.text,
					imageRefs: note.imageRefs ?? [],
					mentionKinds: note.mentionKinds ?? [],
					images: dehydrateNoteImages(imagesRef.current),
				});
				const rememberNoteEdit = (note, inputType) => {
					let history = noteHistoryRef.current;
					if (history.noteId !== note.id) {
						history = { noteId: note.id, undo: [], redo: [], typing: null };
						noteHistoryRef.current = history;
					}
					const now = Date.now();
					const typing = inputType === "insertText" || inputType === "deleteContentBackward" || inputType === "deleteContentForward";
					const grouped = typing && history.typing?.inputType === inputType && now - history.typing.at < 750;
					if (!grouped) {
						history.undo.push(snapshotNoteContent(note));
						// 快照共享原图 Blob，不保留已撤销的 objectURL，并限制历史在当前编辑会话的内存用量。
						if (history.undo.length > 20) history.undo.shift();
					}
					history.redo.length = 0;
					history.typing = typing ? { inputType, at: now } : null;
				};
				const updateNote = (noteId, patch, { nextImages, inputType, replay = false } = {}) => {
					const current = docRef.current.notes.find((note) => note.id === noteId);
					if (current === undefined) return;
					let nextPatch = patch;
					// 普通文字修改（输入、粘贴、@ / 菜单补全）必须同步平移/裁剪已有引用范围；
					// 调用方显式带入 imageRefs 时视为已完成范围计算，不再二次推断。
					if (Object.prototype.hasOwnProperty.call(patch, "text") && !Object.prototype.hasOwnProperty.call(patch, "imageRefs")) {
						const oldText = typeof current.text === "string" ? current.text : "";
						const nextText = typeof patch.text === "string" ? patch.text : "";
						nextPatch = {
							...patch,
							imageRefs: reconcileNoteImageRefs(oldText, current.imageRefs, nextText),
						};
					}
					if (typeof patch.text === "string" && current.mentionKinds?.length && patch.mentionKinds === undefined) {
						nextPatch = {
							...nextPatch,
							mentionKinds: normalizeNoteMentionKinds(moveNoteMentionKinds(current.mentionKinds, noteTextEdit(current.text, patch.text)), patch.text),
						};
					}
					// 文字和图片任一变化都重新识别，覆盖先输入后贴图、查找替换和撤销。
					if (noteId === editNoteIdRef.current && (nextPatch.text !== undefined || nextImages !== undefined)) {
						const ids = (nextImages ?? imagesRef.current).map(image => image.id);
						nextPatch = { ...nextPatch, imageRefs: normalizeNoteImageRefs(
							nextPatch.imageRefs ?? current.imageRefs, nextPatch.text ?? current.text, ids,
							// 撤销直接还原快照，删除和排序不会把前移的旧图误认成补图。
							!replay && nextImages?.length > imagesRef.current.length ? imagesRef.current.length : Infinity,
						) };
					}
					const bodyChanged = (nextPatch.text !== undefined && nextPatch.text !== current.text)
						|| (nextPatch.imageRefs !== undefined && JSON.stringify(nextPatch.imageRefs) !== JSON.stringify(current.imageRefs ?? []))
						|| (nextPatch.mentionKinds !== undefined && JSON.stringify(nextPatch.mentionKinds) !== JSON.stringify(current.mentionKinds ?? []));
					if (!replay && noteId === editNoteIdRef.current && (nextImages !== undefined || bodyChanged)) {
						rememberNoteEdit(current, inputType);
					}
					const result = persistDoc(withNotePatch(noteId, nextPatch));
					if (nextImages !== undefined) {
						const kept = new Set(nextImages);
						releaseImages(imagesRef.current.filter((image) => !kept.has(image)));
						imagesRef.current = nextImages;
						setImages(nextImages);
						setPreview((id) => nextImages.some((image) => image.id === id) ? id : null);
						if (result.persisted || !bodyChanged) queueImageWrite(noteId, nextImages);
					}
					return result;
				};
				const replayNoteEdit = (redo = false) => {
					const history = noteHistoryRef.current;
					const note = docRef.current.notes.find((item) => item.id === editNoteIdRef.current);
					if (note === undefined || history.noteId !== note.id) return;
					const from = redo ? history.redo : history.undo;
					const next = from.pop();
					if (next === undefined) return;
					drillPendingRef.current = null;
					closeTriggerMenu();
					const current = snapshotNoteContent(note);
					(redo ? history.undo : history.redo).push(current);
					history.typing = null;
					const imagesChanged = !sameOrder(current.images.map((image) => image.id), next.images.map((image) => image.id));
					updateNote(note.id, { text: next.text, imageRefs: next.imageRefs, mentionKinds: next.mentionKinds }, {
						nextImages: imagesChanged ? hydrateNoteImages(next.images) : undefined,
						replay: true,
					});
					areaRef.current?.focus?.({ preventScroll: true });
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
					if (textarea != null && composingInputs.has(textarea)) return;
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
						drilled: triggerMenu?.noteId === noteId && triggerMenu.token.start === token.start && triggerMenu.drilled === true,
						style: noteMenuPlacement(point),
					});
					triggerTimerRef.current = globalThis.setTimeout?.(() => {
						triggerTimerRef.current = null;
						void fetchTriggerItems(targetSessionId, token, seq);
					}, NOTE_TRIGGER_DEBOUNCE_MS) ?? null;
				};
				/** 插入候选后把光标放回插入文本末尾（受控 textarea 需等 React 提交后再设置）。 */
				const restoreNoteCaret = (caret, imageRefStart = null) => {
					const noteId = editNoteIdRef.current;
					selectionRef.current = {
						noteId,
						start: caret,
						end: caret,
					};
					globalThis.setTimeout?.(() => {
						const area = areaRef.current;
						if (area === null || area === undefined || editNoteIdRef.current !== noteId) return;
						area.focus?.(imageRefStart === null ? undefined : { preventScroll: true });
						if (typeof area.setSelectionRange === "function") area.setSelectionRange(caret, caret);
						if (imageRefStart !== null) revealNoteTextRange(area, `.hud-note-ref[data-start="${imageRefStart}"]`);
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
					const inserted = noteInsertToken(note.text, menu.token, action === "drill" ? item.drillMention ?? item.mention : item.mention);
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
								drilled: true,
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
					const kind = item.fileKind === "directory" ? "folder" : item.fileKind ?? (item.sessionId ? "session" : null);
					let mentionKinds;
					if (kind !== null) {
						const edit = {
							start: menu.token.start, end: menu.token.end,
							inserted: settled.text.slice(menu.token.start, settled.text.length - (note.text.length - menu.token.end)),
						};
						mentionKinds = moveNoteMentionKinds(note.mentionKinds ?? [], edit);
						mentionKinds.push({ start: menu.token.start, token: item.mention, kind });
					}
					// v0.25.2 修复：选中候选即已结束本次下钻；先清掉残留，避免随后关闭菜单时
					// settleDrillPending 仍用 docRef 里的旧文件夹文本补空格，覆盖刚插入的文件路径。
					drillPendingRef.current = null;
					updateNote(menu.noteId, mentionKinds ? { text: settled.text, mentionKinds } : { text: settled.text });
					closeTriggerMenu();
					restoreNoteCaret(settled.caret);
				};
				const openFind = () => {
					closeTriggerMenu();
					if (findOpen) findInputRef.current?.focus();
					else setFind({ noteId: editNoteId, query: "", replacement: "", index: 0 });
				};
				const closeFind = () => {
					setFind(null);
					areaRef.current?.focus?.({ preventScroll: true });
				};
				const onEditorKeyDown = (event) => {
					if (isImeComposing(event)) return;
					if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "f") {
						event.preventDefault();
						event.stopPropagation();
						openFind();
					} else if (event.key === "Escape" && findOpen) {
						event.preventDefault();
						event.stopPropagation();
						closeFind();
					}
				};
				const stepFind = (delta) => {
					if (matches.length === 0) return;
					setFind({ ...find, index: (matchIndex + delta + matches.length) % matches.length });
				};
				const replaceFound = (all) => {
					const note = docRef.current.notes.find((item) => item.id === editNoteId);
					if (activeMatch === null || note === undefined || note.text !== activeNote?.text) return;
					const next = replaceNoteMatches(note, all ? matches : [activeMatch], find.replacement);
					if (next.text !== note.text) updateNote(note.id, next);
					const nextIndex = all ? 0 : noteFindMatches(next.text, query).findIndex(({ start }) => start >= activeMatch.start + find.replacement.length);
					setFind({ ...find, index: Math.max(0, nextIndex) });
				};
				/** 菜单打开时的键盘操作：↑↓ 移动、Enter 插入、Tab 对目录下钻、Esc 关闭。 */
				const onNoteTextareaKeyDown = (event) => {
					if (isImeComposing(event)) return;
					const key = event.key.toLowerCase();
					if ((event.metaKey || event.ctrlKey) && !event.altKey && (key === "z" || key === "y")) {
						event.preventDefault();
						event.stopPropagation();
						replayNoteEdit(key === "y" || event.shiftKey);
						return;
					}
					const menu = triggerMenu;
					if (menu === null) return;
					if (event.key === "Escape" || (event.key === "Tab" && event.shiftKey)) {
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
					if (event.key === "Enter" || event.key === "Tab") {
						event.preventDefault();
						const item = items[Math.min(menu.active, items.length - 1)];
						pickTriggerItem(item, event.key === "Tab" && item.fileKind === "directory" ? "drill" : "settle");
					}
				};
				/** 空标题自动补「便笺n」：nextNumber 只增不减，删除便笺后编号也不复用。 */
				const assignAutoTitle = (noteId) => {
					const current = docRef.current;
					if (!current.notes.some((note) => note.id === noteId)) return;
					// v0.20.1：按「当前列表中便笺n / Note n 的最大 n + 1」生成，删除最大编号后会复用该编号。
					const nextNumber = nextNoteNumber(current.notes, noteId);
					persistDoc({
						...current,
						notes: current.notes.map((note) => (
							note.id === noteId ? { ...note, title: defaultNoteTitle(nextNumber), updatedAt: Date.now() } : note
						)),
					});
				};
				// 迁入的旧图片首次读取时继承。空映射也会覆盖继承值。
				const readScopeImages = async () => {
					const own = await readNoteImageValue(scope.key);
					if (own !== null) return own;
					if (Array.isArray(docRef.current.imageSources)) {
						const map = Object.create(null);
						for (const source of docRef.current.imageSources) {
							if (!Array.isArray(source?.keys) || !source.keys.length) continue;
							const images = await readNoteImageValue(source.path) ?? await readNoteImageValue(source.fallback);
							// v3 的数组只属于首条便笺，v4 的映射按便笺图片键读取。
							if (Array.isArray(images)) map[source.keys[0]] ??= images;
							else for (const key of source.keys) {
								if (Array.isArray(images?.[key])) map[key] ??= images[key];
							}
						}
						return map;
					}
					const source = docRef.current.imageSource;
					if (typeof source !== "string" || source === scope.key) return null;
					return readNoteImageValue(source);
				};
				const imageKeyFor = noteId => docRef.current.notes.find(note => note.id === noteId)?.imageKey ?? noteId;
				const readImageMap = async (document = docRef.current) => {
					const value = await readScopeImages();
					if (!Array.isArray(value)) return { ...value };
					const first = document.notes[0];
					return first === undefined ? {} : { [first.imageKey ?? first.id]: value };
				};
				const enqueueImageMutation = (write) => {
					const queue = (noteImageWriteQueues.get(scope.key) ?? Promise.resolve()).catch(() => undefined).then(() => {
						const locks = globalThis.navigator?.locks;
						return locks?.request ? locks.request(`dsh-awesome-hud:note-images:${scope.key}`, write) : write();
					});
					noteImageWriteQueues.set(scope.key, queue);
					const releaseQueue = () => {
						if (noteImageWriteQueues.get(scope.key) === queue) noteImageWriteQueues.delete(scope.key);
					};
					void queue.then(releaseQueue, releaseQueue);
					return queue;
				};
				const queueImageWrite = (noteId, nextImages) => {
					const key = imageKeyFor(noteId);
					return enqueueImageMutation(async () => {
						const map = await readImageMap();
						if (nextImages.length === 0) delete map[key];
						else map[key] = dehydrateNoteImages(nextImages);
						if (!await writeNoteImageMap(scope.key, map)) toast(t("noteImageStorageUnavailable"), "warn");
					});
				};
				const removeNoteImageEntry = async (key, document) => {
					const map = await readImageMap(document);
					if (!Object.hasOwn(map, key)) return;
					delete map[key];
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
				const openNoteEditor = (noteId, persisted = true) => {
					closeNoteHoverNow();
					if ((inPane || persisted) && openNoteFloat(props, noteId)) {
						if (!inPane) { setView(null); setDeleteConfirmId(null); }
						return true;
					}
					if (inPane) return false;
					setConfirm(null);
					setDeleteConfirmId(null);
					setPreview(null);
					if (noteId !== editNoteIdRef.current && pendingImagesRef.current?.noteId !== noteId) {
						releaseImages(imagesRef.current);
						imagesRef.current = [];
						setImages([]);
					}
					if (noteHistoryRef.current.noteId !== noteId) {
						noteHistoryRef.current = { noteId, undo: [], redo: [], typing: null };
					}
					const target = docRef.current.notes.find((note) => note.id === noteId);
					if (target !== undefined) {
						const end = typeof target.text === "string" ? target.text.length : 0;
						selectionRef.current = { noteId, start: end, end };
					}
					setView({ noteId });
					return false;
				};
				const closeEditor = () => {
					if (activeNote !== null && String(activeNote.title ?? "").trim() === "") assignAutoTitle(activeNote.id);
					if (inPane) props.onCloseEditor?.();
					else setView(null);
					setPreview(null);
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
						imageRefs: [],
						updatedAt: Date.now(),
					};
					const { persisted } = persistDoc({ ...current, notes: [...current.notes, note] });
					const fresh = Array.isArray(incomingImages) ? incomingImages : [];
					if (fresh.length > 0) queueImageWrite(note.id, fresh);
					if (openNoteEditor(note.id, persisted)) releaseImages(fresh);
					else if (fresh.length > 0) {
						pendingImagesRef.current = { noteId: note.id, images: fresh };
						setImages(fresh);
					}
					return note;
				};
				/** 「从聊天创建」：只复制输入框内容，不清空输入框；成功后直接进入编辑视图。 */
				const onCreateFromChat = async () => {
					if (targetSessionId === "") { toast(t("noteSendTargetMissing")); return; }
					if (docRef.current.notes.length >= maxCount) {
						toast(interpolate(t("noteLimitReached"), { count: String(maxCount) }), "warn");
						return null;
					}
					const content = await readComposerForNote(targetSessionId);
					if (content === null) { toast(t("noteSendFailed")); return null; }
					const files = content.files.filter(noteImageAcceptable).slice(0, NOTE_MAX_IMAGES);
					if (content.text === "" && files.length === 0) { toast(t("noteImportEmpty")); return null; }
					const incoming = makeImages(files);
					const note = createNote(content.text, incoming);
					if (note === null) { releaseImages(incoming); return null; }
					if (content.skippedFiles > 0) toast(interpolate(t("noteImportSkippedFiles"), { count: content.skippedFiles }), "warn");
					return note;
				};
				createFromChatRef.current = onCreateFromChat;
				// 输入框快捷按钮只登记请求；已挂载的便笺模块取走与当前会话/工作区
				// 匹配的请求，展开模块并复用上面的完整「从聊天创建」流程。
				react.useEffect(() => {
					if (inPane) return undefined;
					const consume = () => {
						for (let index = 0; index < composerNoteRequests.length; index += 1) {
							const request = composerNoteRequests[index];
							const sameSession = targetSessionId !== "" && request.sessionId === targetSessionId;
							const sameWorkspace = request.workspaceKey !== null && request.workspaceKey === scope.key;
							if (!sameSession && !sameWorkspace) continue;
							composerNoteRequests.splice(index, 1);
							if (props.fold === true) props.onFoldChange?.(false);
							void createFromChatRef.current?.();
							break;
						}
					};
					composerNoteRequestListeners.add(consume);
					consume();
					return () => { composerNoteRequestListeners.delete(consume); };
				}, [scope.key, targetSessionId, props.fold, props.onFoldChange, inPane]);
				// —— 删除（单条 / 全部）——
				const deleteNote = (noteId) => {
					if (hoverTipRef.current?.noteId === noteId) closeNoteHoverNow();
					const latest = readNoteDocument(scope.key) ?? docRef.current;
					const next = { ...latest, notes: latest.notes.filter(note => note.id !== noteId) };
					const key = imageKeyFor(noteId);
					if (!persistDoc(next, true).persisted) return;
					enqueueImageMutation(() => removeNoteImageEntry(key, latest));
					if (viewRef.current?.noteId === noteId) closeEditor();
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
						imageRefs: normalizeNoteImageRefs(source.imageRefs, source.text ?? ""),
						...(source.mentionKinds?.length ? { mentionKinds: normalizeNoteMentionKinds(source.mentionKinds, source.text) } : {}),
						updatedAt: Date.now(),
					};
					const index = current.notes.findIndex((note) => note.id === noteId);
					const notes = [...current.notes];
					notes.splice(index + 1, 0, copy);
					persistDoc({ ...current, notes });
					// 图片按 noteId 分桶：把源便笺的图片记录原样复制到新 id，读图时再统一脱水/水合。
					enqueueImageMutation(async () => {
						const map = await readImageMap();
						const sourceImages = map[imageKeyFor(noteId)];
						if (!Array.isArray(sourceImages) || sourceImages.length === 0) return;
						map[copy.id] = sourceImages.map((entry) => ({ ...entry }));
						await writeNoteImageMap(scope.key, map);
					});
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
						await noteImageWriteQueues.get(scope.key)?.catch(() => undefined);
						const map = await readImageMap();
						noteImages = hydrateNoteImages(map[imageKeyFor(note.id)]);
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
					closeNoteHoverNow();
					const current = readNoteDocument(scope.key) ?? docRef.current;
					const keys = current.notes.map(note => note.imageKey ?? note.id);
					if (!persistDoc({ ...current, notes: [] }, true).persisted) return;
					enqueueImageMutation(async () => {
						const map = await readImageMap(current);
						for (const key of keys) delete map[key];
						await writeNoteImageMap(scope.key, map);
					});
					setView(null);
					setPreview(null);
					releaseImages(imagesRef.current);
					setImages([]);
				};
				// —— 图片：粘贴 / 拖入 / 移除 / 拖动排序 ——
				const addImageFiles = (files) => {
					if (activeNote === null) return;
					const accepted = Array.isArray(files) ? files.filter(noteImageAcceptable) : [];
					if (accepted.length === 0) return;
					// 按原始数量计算上限，避免一次拖入超过 20 张时静默截断或创建多余的预览链接。
					const room = noteMergeImages(imagesRef.current.length, accepted.length);
					if (room.accepted > 0) {
						const next = [...imagesRef.current, ...makeImages(accepted.slice(0, room.accepted))];
						updateNote(activeNote.id, {}, { nextImages: next });
					}
					if (room.rejected > 0) toast(interpolate(t("noteImageLimit"), { count: NOTE_MAX_IMAGES }), "warn");
				};
				// 浮窗与侧栏共用整个编辑区。拦住文件事件，避免 DSH 文档级监听器同时给聊天添加附件。
				const [imageDropActive, setImageDropActive] = react.useState(false);
				// v0.28.0：便笺条悬停预览状态、延迟计时器与图片加载序号。
				const [hoverTip, setHoverTip] = react.useState(null);
				const hoverTipRef = react.useRef(null);
				const hoverTimerRef = react.useRef(null);
				const hoverCloseTimerRef = react.useRef(null);
				const hoverImagesRef = react.useRef([]);
				const hoverSeqRef = react.useRef(0);
				const noteTipNodeRef = react.useRef(null);
				const cancelNoteHoverClose = () => {
					if (typeof cancelHoverTipClose === "function") {
						cancelHoverTipClose(hoverCloseTimerRef, globalThis);
						return;
					}
					if (hoverCloseTimerRef.current !== null) {
						globalThis.clearTimeout?.(hoverCloseTimerRef.current);
						hoverCloseTimerRef.current = null;
					}
				};
				const armNoteHoverClose = (close) => {
					if (typeof armHoverTipClose === "function") {
						armHoverTipClose(hoverCloseTimerRef, globalThis, close);
						return;
					}
					cancelNoteHoverClose();
					hoverCloseTimerRef.current = globalThis.setTimeout(close, 200);
				};
				const clearNoteHoverImages = () => {
					releaseImages(hoverImagesRef.current);
					hoverImagesRef.current = [];
				};
				const closeNoteHoverNow = () => {
					if (hoverTimerRef.current !== null) {
						globalThis.clearTimeout?.(hoverTimerRef.current);
						hoverTimerRef.current = null;
					}
					cancelNoteHoverClose();
					hoverSeqRef.current += 1;
					hoverTipRef.current = null;
					clearNoteHoverImages();
					setHoverTip(null);
				};
				/** 离开便笺条或悬停框：已展示的延迟收起，未展示的立即取消。 */
				const scheduleNoteHoverClose = () => {
					if (hoverTipRef.current === null) {
						closeNoteHoverNow();
						return;
					}
					armNoteHoverClose(() => {
						hoverSeqRef.current += 1;
						hoverTipRef.current = null;
						clearNoteHoverImages();
						setHoverTip(null);
					});
				};
				/** 为悬停中的便笺读取图片；序号变化或已切换到其它便笺时丢弃结果并释放 URL。 */
				const loadNoteHoverImages = async (noteId, seq) => {
					try {
						await (noteImageWriteQueues.get(scope.key) ?? Promise.resolve()).catch(() => undefined);
						const map = await readImageMap();
						if (seq !== hoverSeqRef.current) return;
						const loaded = hydrateNoteImages(map[imageKeyFor(noteId)]);
						if (seq !== hoverSeqRef.current || hoverTipRef.current?.noteId !== noteId) {
							releaseImages(loaded);
							return;
						}
						releaseImages(hoverImagesRef.current);
						hoverImagesRef.current = loaded;
						setHoverTip((prev) => (prev !== null && prev.noteId === noteId ? { ...prev, images: loaded } : prev));
					} catch {
						// 图片读取失败不影响标题与正文预览。
					}
				};
				/** 鼠标进入便笺条：0.2 秒后按面板外侧定位展示只读预览，拖动中不显示。 */
				const scheduleNoteHover = (event, note) => {
					const anchorEl = event?.currentTarget ?? null;
					cancelNoteHoverClose();
					if (barDragRef.current !== null) return;
					if (hoverTipRef.current !== null && hoverTipRef.current.noteId === note.id) return;
					if (hoverTipRef.current !== null) closeNoteHoverNow();
					if (hoverTimerRef.current !== null) {
						globalThis.clearTimeout?.(hoverTimerRef.current);
						hoverTimerRef.current = null;
					}
					hoverSeqRef.current += 1;
					const seq = hoverSeqRef.current;
					hoverTimerRef.current = globalThis.setTimeout(() => {
						hoverTimerRef.current = null;
						if (anchorEl?.isConnected === false) return;
						if (barDragRef.current !== null || seq !== hoverSeqRef.current) return;
						const current = docRef.current.notes.find((item) => item.id === note.id);
						if (current === undefined) return;
						const style = hudOutsideTipStyle(anchorEl, 244);
						if (style === null) return;
						const title = String(current.title ?? "").trim() === "" ? t("noteUntitled") : current.title;
						const tip = {
							noteId: current.id,
							title,
							text: typeof current.text === "string" ? current.text : "",
							images: [],
							style: { ...style, maxHeight: Math.min(style.maxHeight, 320) },
						};
						hoverTipRef.current = tip;
						hoverSeqRef.current += 1;
						setHoverTip(tip);
						void loadNoteHoverImages(current.id, hoverSeqRef.current);
					}, FILE_TIP_DELAY_MS);
				};
				// v0.28.0：悬停框打开时监听外部滚动/布局变化；卡片内部正文滚动不触发收起。
				react.useEffect(() => {
					if (hoverTip === null) return undefined;
					const onScroll = (event) => {
						const tipNode = noteTipNodeRef.current;
						if (tipNode !== null && tipNode !== undefined && typeof tipNode.contains === "function" && event?.target !== undefined && tipNode.contains(event.target)) return;
						closeNoteHoverNow();
					};
					const hide = () => closeNoteHoverNow();
					globalThis.addEventListener?.("scroll", onScroll, true);
					globalThis.addEventListener?.("resize", hide);
					const stopPanelPrefs = typeof subscribePanelPrefs === "function" ? subscribePanelPrefs(hide) : null;
					const stopHud = typeof subscribeHud === "function" ? subscribeHud(hide) : null;
					const stopSidebar = typeof subscribeSidebar === "function" ? subscribeSidebar(hide) : null;
					return () => {
						globalThis.removeEventListener?.("scroll", onScroll, true);
						globalThis.removeEventListener?.("resize", hide);
						stopPanelPrefs?.();
						stopHud?.();
						stopSidebar?.();
					};
				}, [hoverTip !== null]);
				// 展开编辑、折叠模块、切换到侧栏编辑器或删除当前便笺时收起预览。
				react.useEffect(() => {
					if (props.fold || inPane || activeNote !== null) closeNoteHoverNow();
				}, [props.fold, inPane, activeNote?.id]);
				const onPaneFileDrag = (event) => {
					const transfer = event.dataTransfer;
					if (!transfer) return;
					const internal = transfer.types?.includes("application/x-dsh-file");
					const items = Array.from(transfer.items ?? []).filter(item => item.kind === "file");
					// 拖动期间文件列表可能受保护，松手后再读取文件内容。普通文本仍按浏览器方式拖放。
					if (!internal && !transfer.types?.includes("Files") && !items.length && !transfer.files?.length) return;
					event.preventDefault();
					event.stopPropagation();
					if (event.type === "dragleave") {
						if (!event.currentTarget.contains(event.relatedTarget)) setImageDropActive(false);
						return;
					}
					if (event.type !== "drop") {
						const allowed = internal || !items.length || items.some(item => !item.type || item.type === "application/octet-stream" || noteImageAcceptable(item));
						transfer.dropEffect = allowed ? "copy" : "none";
						setImageDropActive(allowed);
						return;
					}
					setImageDropActive(false);
					// DSH 网页端以令牌传递聊天图片，桌面和系统文件拖放通常直接提供 FileList。
					const file = internal ? ctx.get?.("fileDrag")?.read?.(transfer) : undefined;
					if (file) addImageFiles([file]);
					else addImageFiles(transfer.files?.length ? Array.from(transfer.files) : notePasteImageFiles(items));
				};
				const onPaste = (event) => {
					const files = notePasteImageFiles(event?.clipboardData?.items);
					if (files.length === 0) return;
					// 有图片就接管这次粘贴，避免图片被当成文件粘贴路径写进文本。
					event.preventDefault?.();
					addImageFiles(files);
				};
				const removeImage = (id) => {
					const prev = imagesRef.current;
					const next = prev.filter((image) => image.id !== id);
					if (next.length === prev.length) return;
					replaceImages(next);
					areaRef.current?.focus?.({ preventScroll: true });
				};
				/**
				 * 把当前便笺正文中的「图N」同步到新的图片顺序：
				 * 仍存在的图片按新下标改号，被删图片保留带标记的引用。
				 */
				const replaceImages = (nextImages) => {
					const note = docRef.current.notes.find((item) => item.id === editNoteId);
					if (note === undefined || editNoteIdRef.current !== note.id) return;
					// 旧便笺和刚加载的附件也要按操作前的顺序绑定，再改号。
					const refs = normalizeNoteImageRefs(note.imageRefs, note.text, imagesRef.current.map(image => image.id));
					const saved = selectionRef.current.noteId === note.id ? selectionRef.current : null;
					const next = renumberNoteImageRefs(
						note.text,
						refs,
						nextImages.map((image) => image.id),
						saved === null ? null : saved.end,
						note.mentionKinds,
					);
					const area = areaRef.current;
					if (area !== null && next.text !== note.text) {
						// 受控 textarea 写入新编号时可能滚到光标处。提交后恢复视口，且不抢回拖拽前的焦点。
						pendingImageScroll.current = { noteId: note.id, text: next.text, top: area.scrollTop, left: area.scrollLeft, caret: next.caret };
					}
					if (saved !== null) {
						selectionRef.current = { noteId: note.id, start: next.caret ?? saved.start, end: next.caret ?? saved.end };
					}
					return updateNote(note.id, { text: next.text, imageRefs: next.refs, mentionKinds: next.mentionKinds }, { nextImages });
				};
				/** 记住 textarea 的当前选区，供引用按钮在当前光标/选区处插入。 */
				const rememberNoteSelection = (noteId, area) => {
					if (area === null || area === undefined) return;
					const start = Number.isFinite(area.selectionStart) ? area.selectionStart : 0;
					const end = Number.isFinite(area.selectionEnd) ? area.selectionEnd : start;
					selectionRef.current = { noteId, start, end: Math.max(start, end) };
				};
				/**
				 * 点击某张缩略图的「引用」：按界面语言和当前图片顺序生成图号，
				 * 替换当前选区（无选区则插入光标处），并登记图片 id 以便后续自动改号。
				 */
				const insertImageReference = (imageId) => {
					const note = activeNote;
					if (note === null) return;
					const order = imagesRef.current.map((image) => image.id);
					const index = order.indexOf(imageId);
					if (index < 0) return;
					const text = typeof note.text === "string" ? note.text : "";
					const saved = selectionRef.current.noteId === note.id ? selectionRef.current : null;
					const start = saved === null ? text.length : Math.max(0, Math.min(saved.start, text.length));
					const end = saved === null ? text.length : Math.max(start, Math.min(saved.end, text.length));
					const label = noteImageRefLabel(index);
					const next = noteReplaceImageRefRange(text, note.imageRefs, start, end, label, imageId);
					selectionRef.current = { noteId: note.id, start: next.caret, end: next.caret };
					updateNote(note.id, { text: next.text, imageRefs: next.refs });
					restoreNoteCaret(next.caret, start);
				};
				const startImageDrag = (event, imageId) => {
					if (event === null || event === undefined || event.button !== 0) return;
					// 缩略图右上角的移除 / 引用按钮不参与拖动排序。
					const actionButton = event.target?.closest?.(".hud-note-thumb-remove, .hud-note-thumb-ref");
					if (actionButton !== null && actionButton !== undefined) return;
					const strip = imageStripRef.current;
					if (strip === null) return;
					// 先只记录按压起点；真正越过阈值前不进入拖动，也不拦截普通点击。
					const pointerId = event.pointerId;
					const startX = Number.isFinite(event.clientX) ? event.clientX : 0;
					const startY = Number.isFinite(event.clientY) ? event.clientY : 0;
					if (imageDragCleanupRef.current !== null) imageDragCleanupRef.current();
					imageDragRef.current = null;
					setImageDrag(null);
					imageDragMovedRef.current = false;
					imageDragSuppressClickRef.current = false;
					const rects = Array.from(strip.children).map((node) => node.getBoundingClientRect());
					const stripRect = strip.getBoundingClientRect();
					const order = imagesRef.current.map((image) => image.id);
					const draggedIndex = order.indexOf(imageId);
					if (draggedIndex < 0 || rects.length === 0) return;
					const lefts = rects.map((rect) => rect.left - stripRect.left + (strip.scrollLeft ?? 0));
					const widths = rects.map((rect) => rect.width);
					const gap = rects.length > 1 ? Math.max(0, rects[1].left - (rects[0].left + rects[0].width)) : 6;
					const draggedCenterAtStart = lefts[draggedIndex] + (widths[draggedIndex] ?? 0) / 2;
					let activeDrag = false;
					const onMove = (moveEvent) => {
						if (pointerId !== undefined && moveEvent.pointerId !== undefined && moveEvent.pointerId !== pointerId) return;
						const currentX = Number.isFinite(moveEvent.clientX) ? moveEvent.clientX : startX;
						const currentY = Number.isFinite(moveEvent.clientY) ? moveEvent.clientY : startY;
						if (!activeDrag) {
							if (!noteImageDragReached(startX, startY, currentX, currentY)) return;
							activeDrag = true;
							imageDragMovedRef.current = true;
							const snapshot = { id: imageId, baseOrder: order, order, lefts, widths, gap };
							imageDragRef.current = snapshot;
							setImageDrag({ ...snapshot, order: [...order] });
						}
						moveEvent.preventDefault?.();
						const state = imageDragRef.current;
						if (state === null || state.lefts.length === 0) return;
						// 以被拖图片中心的位移求槽位，避免按在缩略图边缘时第一下轻微移动就立刻换位。
						const overIndex = noteImageDropIndex(state.lefts, state.widths, draggedCenterAtStart + (currentX - startX));
						if (overIndex === -1) return;
						const next = previewModuleOrder(state.order, state.id, overIndex);
						state.order = next;
						setImageDrag((prev) => (prev === null || sameOrder(prev.order, next) ? prev : { ...prev, order: next }));
					};
					const cleanup = () => {
						globalThis.removeEventListener?.("pointermove", onMove);
						globalThis.removeEventListener?.("pointerup", onUp);
						globalThis.removeEventListener?.("pointercancel", onCancel);
						imageDragCleanupRef.current = null;
					};
					const finishDrag = (cancelled) => {
						cleanup();
						// 仅在真正进入拖动后吃掉随后补发的 click，避免拖动松手误开大图。
						imageDragSuppressClickRef.current = activeDrag && !cancelled;
						const state = imageDragRef.current;
						imageDragRef.current = null;
						activeDrag = false;
						// pointercancel 放弃预览并恢复原位，不写库也不触发落位动画。
						if (cancelled) {
							if (state !== null) setImageDrag(null);
							return;
						}
						if (state === null) return;
						const changed = !sameOrder(state.baseOrder, state.order);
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
					const onUp = (upEvent) => {
						if (pointerId !== undefined && upEvent?.pointerId !== undefined && upEvent.pointerId !== pointerId) return;
						finishDrag(false);
					};
					const onCancel = (cancelEvent) => {
						if (pointerId !== undefined && cancelEvent?.pointerId !== undefined && cancelEvent.pointerId !== pointerId) return;
						finishDrag(true);
					};
					imageDragCleanupRef.current = cleanup;
					globalThis.addEventListener?.("pointermove", onMove);
					globalThis.addEventListener?.("pointerup", onUp);
					globalThis.addEventListener?.("pointercancel", onCancel);
				};
				// —— 便笺条竖直拖动排序（复用待办的落点/让位引擎）——
				const startBarDrag = (event, noteId) => {
					if (event === null || event === undefined) return;
					closeNoteHoverNow();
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
					if (note === null || editNoteIdRef.current !== note.id) return;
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
					if (note === null || editNoteIdRef.current !== note.id) return;
					if (note.text === "" && images.length === 0) return;
					if (targetSessionId === "") { toast(t("noteSendTargetMissing")); return; }
					const target = await resolveComposerTarget(targetSessionId);
					if (editNoteIdRef.current !== note.id) return;
					const snapshot = target?.input?.state?.getSnapshot?.() ?? null;
					const busy = snapshot !== null && (String(snapshot.draft ?? "") !== "" || (Array.isArray(snapshot.attachmentIds) && snapshot.attachmentIds.length > 0));
					if (busy) { setConfirm({ kind: "add", noteId: note.id }); return; }
					await runAddToChat();
				};
				const runImportFromChat = async () => {
					const note = activeNote;
					if (note === null || editNoteIdRef.current !== note.id) return;
					if (targetSessionId === "") { toast(t("noteSendTargetMissing")); return; }
					const content = await readComposerForNote(targetSessionId);
					if (content === null) { toast(t("noteSendFailed")); return; }
					const files = content.files.filter(noteImageAcceptable).slice(0, NOTE_MAX_IMAGES);
					if (content.text === "" && files.length === 0) { toast(t("noteImportEmpty")); return; }
					const incoming = makeImages(files);
					if (editNoteIdRef.current !== note.id) { releaseImages(incoming); return; }
					const imported = await enqueueImageMutation(async () => {
						const current = readNoteDocument(scope.key) ?? docRef.current;
						const before = current.notes.find(item => item.id === note.id);
						if (before === undefined || editNoteIdRef.current !== note.id) return false;
						const oldKey = before.imageKey ?? note.id;
						const newKey = newNoteId();
						// 新图片先写到独立键。正文提交失败时，原记录仍指向原图。
						const map = await readImageMap();
						if (incoming.length > 0 && !await writeNoteImageMap(scope.key, { ...map, [newKey]: dehydrateNoteImages(incoming) })) {
							if (before.text !== "" || (map[oldKey]?.length ?? 0) > 0) {
								await writeNoteImageMap(scope.key, map);
								return false;
							}
							toast(t("noteImageStorageUnavailable"), "warn");
						}
						const latest = readNoteDocument(scope.key) ?? docRef.current;
						const unchanged = JSON.stringify(latest.notes.find(item => item.id === note.id)) === JSON.stringify(before);
						if (editNoteIdRef.current === note.id && unchanged) {
							rememberNoteEdit(before);
							const next = { ...latest, notes: latest.notes.map(item => item.id === note.id
								? { ...item, text: content.text, imageRefs: [], mentionKinds: [], imageKey: newKey, updatedAt: Date.now() }
								: item) };
							if (persistDoc(next, true).persisted) {
								await removeNoteImageEntry(oldKey);
								return true;
							}
						}
						if (incoming.length > 0) await removeNoteImageEntry(newKey);
						return false;
					}).catch(() => false);
					if (!imported) {
						releaseImages(incoming);
						toast(t("noteClearFailed"));
						return;
					}
					if (editNoteIdRef.current === note.id) {
						releaseImages(imagesRef.current);
						setPreview(null);
						setImages(incoming);
					} else releaseImages(incoming);
					if (content.skippedFiles > 0) toast(interpolate(t("noteImportSkippedFiles"), { count: content.skippedFiles }), "warn");
				};
				const onImportFromChat = async () => {
					const note = activeNote;
					if (note === null || editNoteIdRef.current !== note.id) return;
					if (targetSessionId === "") { toast(t("noteSendTargetMissing")); return; }
					if (note.text !== "" || images.length > 0) { setConfirm({ kind: "import", noteId: note.id }); return; }
					await runImportFromChat();
				};
				const onClear = (noteId, kind) => {
					if (noteId !== editNoteIdRef.current) return;
					const note = docRef.current.notes.find((item) => item.id === noteId);
					if (note === undefined) return;
					const clearText = kind === "text" || kind === "all";
					const nextImages = (kind === "images" || kind === "all") && imagesRef.current.length > 0 ? [] : undefined;
					if (nextImages === undefined && (!clearText || note.text === "")) return;
					closeTriggerMenu();
					const result = clearText ? updateNote(note.id, { text: "", imageRefs: [] }, { nextImages }) : replaceImages(nextImages);
					areaRef.current?.focus?.({ preventScroll: true });
					if (result?.persisted === false) toast(t("noteClearFailed"));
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
					const current = readNoteDocument(scope.key);
					if (current !== null && current.legacy === true) {
						persistNoteDocument(scope, current);
						setDoc(current);
					}
					const noteId = (current ?? docRef.current).notes[0]?.id ?? "";
					enqueueImageMutation(async () => {
						const value = await readScopeImages();
						if (Array.isArray(value) && noteId !== "") await writeNoteImageMap(scope.key, { [imageKeyFor(noteId)]: value });
					});
				}, [scope.key]);
				// —— 加载当前便笺的图片 ——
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
					const initialImages = imagesRef.current;
					void (noteImageWriteQueues.get(scope.key) ?? Promise.resolve()).catch(() => undefined).then(() => readImageMap()).then((map) => {
						if (!alive || editNoteIdRef.current !== noteId || imagesRef.current !== initialImages) return;
						setImages((prev) => { releaseImages(prev); return hydrateNoteImages(map[imageKeyFor(noteId)]); });
					});
					return () => { alive = false; };
				}, [scope.key, editNoteId]);
				// 卸载时释放 objectURL 与拖动监听，并使正在等待的编辑操作失效。
				react.useEffect(() => {
					if (inPane) editNoteIdRef.current = props.editorNoteId;
					return () => {
						if (inPane) editNoteIdRef.current = "";
						const pending = pendingImagesRef.current;
						if (pending !== null && pending.images !== imagesRef.current) releaseImages(pending.images);
						pendingImagesRef.current = null;
						releaseImages(imagesRef.current);
						if (imageDragCleanupRef.current !== null) {
							imageDragCleanupRef.current();
							imageDragCleanupRef.current = null;
						}
						if (hoverTimerRef.current !== null) {
							globalThis.clearTimeout?.(hoverTimerRef.current);
							hoverTimerRef.current = null;
						}
						if (hoverCloseTimerRef.current !== null) {
							globalThis.clearTimeout?.(hoverCloseTimerRef.current);
							hoverCloseTimerRef.current = null;
						}
						hoverSeqRef.current += 1;
						hoverTipRef.current = null;
						releaseImages(hoverImagesRef.current);
						hoverImagesRef.current = [];
						if (typeof window !== "undefined") window.clearTimeout(barSettleTimerRef.current);
						if (imageSettleTimerRef.current !== null) globalThis.clearTimeout?.(imageSettleTimerRef.current);
					};
				}, [inPane, props.editorNoteId]);
				// 其它标签页/窗口写入时同步文档；storage 事件同时刷新当前便笺的图片。
				react.useEffect(() => {
					const syncDoc = () => {
						const next = readNoteDocument(scope.key);
						if (next === null) return;
						docRef.current = next;
						setDoc(next);
					};
					const syncImages = () => {
						const noteId = editNoteIdRef.current;
						if (noteId === "") return;
						const imageKey = imageKeyFor(noteId);
						void readImageMap().then((map) => {
							if (editNoteIdRef.current !== noteId || imageKeyFor(noteId) !== imageKey) return;
							setImages((prev) => { releaseImages(prev); return hydrateNoteImages(map[imageKey]); });
						});
					};
					const onNoteChange = (event) => { if (event?.detail?.key === scope.key) syncDoc(); };
					const onStorage = (event) => {
						if (event?.key !== NOTES_STORAGE_KEY && event?.key !== null) return;
						// 外部窗口修改了当前便笺时，旧快照不应覆盖新的正文或图片。
						const id = editNoteIdRef.current;
						const external = readNoteDocument(scope.key)?.notes.find((note) => note.id === id);
						const current = docRef.current.notes.find((note) => note.id === id);
						if (JSON.stringify(external) !== JSON.stringify(current)) {
							noteHistoryRef.current = { noteId: id, undo: [], redo: [], typing: null };
						}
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
				// 列表删除当前便笺时同步关闭浮窗。
				react.useEffect(() => {
					if (editNoteId === "" || activeNote !== null) return;
					if (inPane) props.onCloseEditor?.();
					else setView(null);
				}, [editNoteId, activeNote, inPane, props.onCloseEditor]);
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
						onMouseEnter: (event) => scheduleNoteHover(event, note),
						onMouseLeave: scheduleNoteHoverClose,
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
						// v0.26.1：便笺条只显示标题，保持单行紧凑高度。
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
										key: "cancel",
										type: "button",
										className: "hud-ic-btn",
										"aria-label": t("settingsCancel"),
										title: t("settingsCancel"),
										// v0.25.3：取消时释放操作区焦点，并用不同 key 避免取消按钮被复用为 @ 按钮。
										onClick: (event) => {
											event?.currentTarget?.blur?.();
											setDeleteConfirmId(null);
										},
									}, react.createElement(Icon, { name: "close", size: 13 })),
									react.createElement("button", {
										key: "confirm",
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
										key: "at",
										type: "button",
										className: "hud-ic-btn",
										"data-tone": "info",
										"aria-label": t("noteAddToInput"),
										title: t("noteAddToInput"),
										onClick: (event) => { event?.stopPropagation?.(); void onQuoteToChat(note); },
									}, react.createElement(Icon, { name: "at", size: 13 })),
									// v0.22.0：复制按钮固定在删除按钮左侧。
									react.createElement("button", {
										key: "copy",
										type: "button",
										className: "hud-ic-btn",
										"data-tone": "info",
										"aria-label": t("noteCopy"),
										title: t("noteCopy"),
										onClick: () => duplicateNote(note.id),
									}, react.createElement(Icon, { name: "copy", size: 13 })),
									react.createElement("button", {
										key: "delete",
										type: "button",
										className: "hud-ic-btn",
										"data-tone": "danger",
										"aria-label": t("noteDelete"),
										title: t("noteDelete"),
										onClick: () => setDeleteConfirmId(note.id),
									}, react.createElement(Icon, { name: "trash-outline", size: 13 })))));
				};
				/**
				 * v0.26.1：空态插画——两张叠放的纸笺，后一张微微倾斜、蓝色描边，
				 * 前一张带三条书写横线。纯装饰，对读屏隐藏；颜色全部来自便笺模块的 CSS 变量。
				 */
				const renderEmptyState = () => react.createElement("div", { className: "hud-note-empty" },
					react.createElement("span", { className: "hud-note-empty-art", "aria-hidden": "true" },
						react.createElement("svg", { width: 46, height: 42, viewBox: "0 0 46 42", fill: "none", xmlns: "http://www.w3.org/2000/svg" },
							react.createElement("rect", { className: "hud-note-art-back", x: 14, y: 4, width: 24, height: 29, rx: 6, transform: "rotate(8 26 18)" }),
							react.createElement("rect", { className: "hud-note-art-front", x: 8.5, y: 7.5, width: 27, height: 30, rx: 6.5 }),
							react.createElement("path", { className: "hud-note-art-accent", d: "M15 16.5h14" }),
							react.createElement("path", { className: "hud-note-art-text", d: "M15 22.5h15M15 28h10" }))),
					react.createElement("span", { className: "hud-note-empty-title" }, t("noteEmptyTitle")),
					react.createElement("span", { className: "hud-note-empty-hint" }, t("noteEmpty")));
				const renderList = () => react.createElement("div", { className: "hud-note-list-view" },
					doc.notes.length === 0
						? renderEmptyState()
						: react.createElement("div", {
							className: "hud-note-list",
							ref: barListRef,
							"data-settling": barSettling,
							onDragOver: dragOverBarList,
							onDrop: dropBarList,
						}, doc.notes.map(renderBar)),
					// v0.26.1：两个列表按钮统一为浅底次级样式，不再突出实心主按钮；顺序保持先创建后添加。
					react.createElement("div", { className: "hud-note-list-actions" },
						react.createElement("button", {
							type: "button",
							className: "hud-btn-small hud-note-from-chat",
							disabled: targetSessionId === "" || composerHasContent !== true,
							onClick: () => { void onCreateFromChat(); },
						}, t("noteCreateFromChat")),
						react.createElement("button", {
							type: "button",
							className: "hud-btn-small hud-note-add",
							onClick: () => { createNote("", []); },
						}, t("noteAdd"))));
				/** 便笺标题输入框（空标题自动补名）。 */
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
				 * 少于两条时禁用。
				 * v0.26.1：改用内联 SVG 折线箭头，避免「‹ ›」字符在不同系统字体下大小、基线不一致。
				 */
				const renderNoteSwitchGlyph = (direction) => react.createElement("svg", {
					width: 14,
					height: 14,
					viewBox: "0 0 14 14",
					fill: "none",
					"aria-hidden": "true",
				}, react.createElement("path", {
					d: direction < 0 ? "M8.5 3.25 4.75 7l3.75 3.75" : "M5.5 3.25 9.25 7 5.5 10.75",
					stroke: "currentColor",
					strokeWidth: 1.4,
					strokeLinecap: "round",
					strokeLinejoin: "round",
				}));
				const renderNoteSwitch = () => react.createElement("div", { className: "hud-note-switch" },
					react.createElement("button", {
						type: "button",
						className: "hud-note-switch-btn",
						disabled: doc.notes.length < 2,
						"aria-label": t("noteSwitchPrev"),
						title: t("noteSwitchPrev"),
						onClick: () => switchNote(-1),
					}, renderNoteSwitchGlyph(-1)),
					react.createElement("button", {
						type: "button",
						className: "hud-note-switch-btn",
						disabled: doc.notes.length < 2,
						"aria-label": t("noteSwitchNext"),
						title: t("noteSwitchNext"),
						onClick: () => switchNote(1),
					}, renderNoteSwitchGlyph(1)));
				/** 图片缩略图区（无图片时不渲染；拖动排序与大图预览沿用同一套状态）。 */
				const renderNoteImageStrip = () => images.length === 0 ? null : react.createElement("div", { className: "hud-note-images", role: "list", ref: imageStripRef, "data-settling": imageSettling },
					images.map((image, imageIndex) => {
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
							react.createElement("span", {
								className: "hud-note-thumb-index",
								"aria-hidden": "true",
							}, String(imageIndex + 1)),
							react.createElement("button", {
								type: "button",
								className: "hud-note-thumb-remove",
								"aria-label": t("noteImageRemove"),
								title: t("noteImageRemove"),
								onPointerDown: (event) => event.stopPropagation(),
								onClick: (event) => { event.stopPropagation(); removeImage(image.id); },
							}, react.createElement(Icon, { name: "close", size: 12 })),
							react.createElement("button", {
								type: "button",
								className: "hud-note-thumb-ref",
								"aria-label": t("noteImageReference"),
								title: t("noteImageReference"),
								// 保焦点按鼠标时保留 textarea 选区；键盘触发则使用上次记录的光标。
								onPointerDown: (event) => event.stopPropagation(),
								onMouseDown: (event) => { event.preventDefault(); event.stopPropagation(); },
								onClick: (event) => {
									event.stopPropagation();
									insertImageReference(image.id);
								},
							}, react.createElement(Icon, { name: "plus", size: 12 })),
							react.createElement("button", {
								type: "button",
								className: "hud-note-thumb-copy",
								"aria-label": t("noteImageCopy"),
								title: t("noteImageCopy"),
								onPointerDown: (event) => event.stopPropagation(),
								onMouseDown: (event) => event.preventDefault(),
								onClick: (event) => {
									event.stopPropagation();
									void copyNoteImage(image).then((ok) => {
										toast(t(ok ? "noteImageCopied" : "noteImageCopyFailed"), ok ? "success" : "error");
									});
								},
							}, react.createElement(Icon, { name: "copy", size: 12 })));
					}));
				/** 内联正文沿用共用高度，浮窗正文随浮窗大小调整。 */
				const renderNoteTextarea = (note, inPane) => {
					const composing = compositionDraft?.noteId === note.id;
					const text = composing ? compositionDraft.text : note.text;
					// 候选字也从镜像层绘制，组合期间按临时文本平移引用，选词后才保存正文和引用。
					const refs = composing ? reconcileNoteImageRefs(note.text, note.imageRefs, text) : note.imageRefs;
					const segments = markNoteFindMatch(noteMirrorSegments(text, refs, images.map((image) => image.id)), composing ? null : activeMatch);
					const highlighted = segments.some((segment) => segment.ref || segment.token || segment.findMatch);
					const nativeScroll = highlighted && NOTE_NATIVE_SCROLL;
					const syncMirror = highlighted && !nativeScroll;
					const finishComposition = (area) => {
						composingInputs.delete(area);
						setCompositionDraft(null);
						if (area.value !== note.text) updateNote(note.id, { text: area.value });
					};
					return react.createElement("div", { className: "hud-note-wrap" },
						react.createElement("div", { className: "hud-note-editorbox", "data-highlighted": highlighted, "data-native-scroll": nativeScroll },
							highlighted ? react.createElement("div", { className: "hud-note-mirror", "aria-hidden": "true" },
								react.createElement("div", { className: "hud-note-mirror-text" },
									segments.map((segment, index) => segment.ref
										? react.createElement("span", { key: index, className: "hud-note-ref", "data-start": segment.start, "data-deleted": segment.deleted || undefined, "data-note-find-match": segment.findMatch }, segment.text)
										: segment.token || segment.findMatch ? react.createElement("span", {
											key: index,
											className: segment.token ? "hud-note-token" : undefined,
											"data-note-find-match": segment.findMatch,
										}, segment.text)
										: segment.text),
									text.endsWith("\n") ? "\n" : null)) : null,
							react.createElement("textarea", {
								...IME_INPUT_PROPS,
								onCompositionStart: (event) => {
									composingInputs.add(event.currentTarget);
									setCompositionDraft({ noteId: note.id, text: event.currentTarget.value });
								},
								// 中文输入法组合期间不刷新菜单（避免拼音候选与补全互相打断）；组合结束后立即按已提交文本重算。
								onCompositionEnd: (event) => {
									const area = event.currentTarget;
									finishComposition(area);
									syncTriggerMenu(note.id, area.value, area.selectionStart, area);
								},
								ref: (area) => {
									areaRef.current = area;
									if (area === null || area === undefined) return;
									const pending = pendingImageScroll.current;
									if (pending !== null && pending.noteId === note.id && pending.text === note.text) {
										pendingImageScroll.current = null;
										if (pending.caret !== null) area.setSelectionRange?.(pending.caret, pending.caret);
										area.scrollTop = pending.top;
										area.scrollLeft = pending.left;
									}
									if (syncMirror) positionNoteMirror(area);
								},
								className: inPane ? "hud-note-area hud-note-area-fixed" : "hud-note-area",
								style: inPane || doc.height === null ? undefined : { height: `${doc.height}px` },
								placeholder: t("notePlaceholder"),
								value: text,
								onChange: (event) => {
									const area = event.target;
									const inputType = event.nativeEvent?.inputType;
									if (inputType === "historyUndo" || inputType === "historyRedo") return;
									if (composingInputs.has(area)) setCompositionDraft({ noteId: note.id, text: area.value });
									else if (area.value !== note.text) updateNote(note.id, { text: area.value }, { inputType });
								},
								onInput: (event) => {
									const inputType = event.nativeEvent?.inputType;
									if (inputType === "historyUndo" || inputType === "historyRedo") {
										replayNoteEdit(inputType === "historyRedo");
										return;
									}
									rememberNoteSelection(note.id, event.target);
									syncTriggerMenu(note.id, event.target.value, event.target.selectionStart, event.target);
								},
								onSelect: (event) => rememberNoteSelection(note.id, event.target),
								onKeyUp: (event) => rememberNoteSelection(note.id, event.target),
								onMouseUp: (event) => rememberNoteSelection(note.id, event.target),
								onFocus: (event) => rememberNoteSelection(note.id, event.target),
								onClick: (event) => {
									const area = event.currentTarget;
									rememberNoteSelection(note.id, area);
									syncTriggerMenu(note.id, area.value, area.selectionStart, area);
								},
								onKeyDown: onNoteTextareaKeyDown,
								// 点击面板其它位置（含其它便笺按钮）时收起；菜单自身用 mousedown preventDefault 保住焦点。
								// 保留 IME_INPUT_PROPS 的 blur 清理，避免失焦后 composingInputs 残留。
								onBlur: (event) => {
									if (composingInputs.has(event.currentTarget)) finishComposition(event.currentTarget);
									globalThis.setTimeout?.(() => closeTriggerMenu(), 0);
								},
								onScroll: syncMirror ? (event) => positionNoteMirror(event.currentTarget) : undefined,
								onPaste,
							})),
						triggerMenu !== null && triggerMenu.noteId === note.id ? react.createElement(NoteTriggerMenu, {
							kind: triggerMenu.kind,
							token: triggerMenu.token,
							drilled: triggerMenu.drilled,
							items: triggerMenu.items,
							active: triggerMenu.active,
							loading: triggerMenu.loading,
							style: triggerMenu.style,
							onHover: (index) => setTriggerMenu((prev) => (prev === null || index < 0 ? prev : { ...prev, active: index })),
							onPick: pickTriggerItem,
							onClose: closeTriggerMenu,
						}) : null,
						inPane ? null : react.createElement("div", { className: "hud-note-resize", "aria-hidden": "true", onMouseDown: startResize }));
				};
				const renderFind = () => {
					if (!findOpen) return null;
					const status = query === "" ? "" : matches.length === 0 ? t("noteFindEmpty")
						: interpolate(t("noteFindCount"), { index: matchIndex + 1, count: matches.length });
					const icon = (name, fallback) => {
						const Component = officialIcon(name);
						return Component === null ? fallback : react.createElement(Component, { size: 14, "aria-hidden": "true" });
					};
					const findButton = (key, name, fallback, onClick, disabled = false) => react.createElement("button", {
						type: "button", className: "hud-note-find-icon", "aria-label": t(key), title: t(key), onClick, disabled,
					}, icon(name, fallback));
					return react.createElement("div", { className: "hud-note-find", role: "search", "aria-label": t("noteFindReplace") },
						react.createElement("div", { className: "hud-note-find-row" },
							react.createElement("input", {
								...IME_INPUT_PROPS, ref: findInputRef, className: "hud-note-find-input", autoFocus: true,
								value: query, placeholder: t("noteFindQuery"), "aria-label": t("noteFindQuery"),
								onChange: (event) => setFind({ ...find, query: event.target.value, index: 0 }),
								onKeyDown: (event) => {
									if (event.key !== "Enter" || isImeComposing(event)) return;
									event.preventDefault();
									stepFind(event.shiftKey ? -1 : 1);
								},
							}),
							react.createElement("span", { className: "hud-note-find-count", role: "status" }, status),
							findButton("noteFindPrevious", "IconChevronUpOutlineRegular", "↑", () => stepFind(-1), matches.length < 2),
							findButton("noteFindNext", "IconChevronDownOutlineRegular", "↓", () => stepFind(1), matches.length < 2),
							findButton("noteFindClose", "IconCloseOutlineRegular", "×", closeFind)),
						react.createElement("div", { className: "hud-note-find-row" },
							react.createElement("input", {
								...IME_INPUT_PROPS, className: "hud-note-find-input", value: find.replacement,
								placeholder: t("noteFindReplacement"), "aria-label": t("noteFindReplacement"),
								onChange: (event) => setFind({ ...find, replacement: event.target.value }),
							}),
							react.createElement("button", { type: "button", className: "hud-btn-small", onClick: () => replaceFound(false), disabled: activeMatch === null }, t("noteFindReplaceOne")),
							react.createElement("button", { type: "button", className: "hud-btn-small", onClick: () => replaceFound(true), disabled: activeMatch === null }, t("noteFindReplaceAll"))));
				};
				const renderNoteTools = (note) => {
					const SearchIcon = officialIcon("IconSearchOutlineRegular");
					const UndoIcon = officialIcon("IconUndoOutlineRegular");
					return react.createElement("span", { className: "hud-note-switch" },
						react.createElement("button", {
							type: "button", className: "hud-note-switch-btn hud-note-find-toggle",
							"aria-label": t("noteFindReplace"), "aria-expanded": findOpen, title: t("noteFindReplace"),
							onClick: findOpen ? closeFind : openFind,
						}, SearchIcon === null ? "⌕" : react.createElement(SearchIcon, { size: 14, "aria-hidden": "true" })),
						react.createElement("button", {
							type: "button",
							className: "hud-note-switch-btn hud-note-undo",
							"aria-label": t("noteUndo"),
							title: t("noteUndo"),
							disabled: noteHistoryRef.current.noteId !== note.id || noteHistoryRef.current.undo.length === 0,
							onClick: () => replayNoteEdit(),
						}, UndoIcon === null
							? react.createElement(Icon, { name: "revert", size: 14, color: "currentColor" })
							: react.createElement(UndoIcon, { size: 14, "aria-hidden": "true" })));
				};
				/** 便笺编辑操作。 */
				const renderNoteButtons = (note) => react.createElement("div", { className: "hud-note-actions" },
					react.createElement("div", { className: "hud-note-buttons" },
						react.createElement(HudSelect, {
							key: note.id,
							className: "hud-note-clear",
							label: t("noteClear"),
							disabled: note.text === "" && images.length === 0,
							options: [
								{ value: "images", label: t("noteClearImages"), disabled: images.length === 0 },
								{ value: "text", label: t("noteClearText"), disabled: note.text === "" },
								{ value: "all", label: t("noteClearAll"), disabled: note.text === "" && images.length === 0 },
							],
							onAction: (kind) => onClear(note.id, kind),
						}),
						react.createElement("div", { className: "hud-note-transfer" },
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
							}, t("noteSendToChat")))));
				/** 面板内联编辑视图：返回按钮 + 标题 + 图片 + 正文（共用高度）+ 动作按钮。 */
				const renderEditor = (note) => react.createElement("div", { className: "hud-note-editor", onKeyDownCapture: onEditorKeyDown },
					react.createElement("div", { className: "hud-note-editor-head" },
						react.createElement("button", {
							type: "button",
							className: "hud-note-back",
							"aria-label": t("noteBack"),
							title: t("noteBack"),
							onClick: closeEditor,
						}, react.createElement("svg", {
							width: 15,
							height: 15,
							viewBox: "0 0 16 16",
							fill: "none",
							"aria-hidden": "true",
						}, react.createElement("path", {
							d: "M9.75 3.5 5.25 8l4.5 4.5",
							stroke: "currentColor",
							strokeWidth: 1.5,
							strokeLinecap: "round",
							strokeLinejoin: "round",
						}))),
						renderNoteTitleInput(note),
						renderNoteTools(note),
						renderNoteSwitch()),
					renderNoteImageStrip(),
					renderFind(),
					renderNoteTextarea(note, false),
					renderNoteButtons(note));
				const renderPaneEditor = (note) => react.createElement("div", {
					className: "hud-note-pane",
					"data-placement": props.editorPlacement,
					"data-image-drop": imageDropActive,
					onKeyDownCapture: onEditorKeyDown,
					onDragEnter: onPaneFileDrag,
					onDragOver: onPaneFileDrag,
					onDragLeave: onPaneFileDrag,
					onDrop: onPaneFileDrag,
				},
					react.createElement("div", { className: "hud-note-editor-head" },
						renderNoteTitleInput(note),
						renderNoteTools(note),
						renderNoteSwitch()),
					react.createElement("div", { className: "hud-note-editor-content" },
						renderNoteImageStrip(),
							renderFind(),
						renderNoteTextarea(note, true)),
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
					clearAll: confirm.kind === "deleteAll",
					overwriteContent: confirm.kind === "add" || confirm.kind === "import",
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
				const previewNode = previewImage === null ? null : react.createElement(NoteImageLightbox, {
					images,
					index: previewIndex,
					onIndexChange: (next) => {
						const target = images[next];
						if (target !== undefined) setPreview(target.id);
					},
					onClose: () => setPreview(null),
				});
				// v0.28.0：便笺条悬停预览卡片（portal 到 body，贴 HUD 面板外侧）。
				const hoverTipNode = hoverTip === null || activeNote !== null || inPane ? null : react_dom.createPortal(react.createElement("div", {
					className: "hud-info-tip hud-session-tip hud-note-tip",
					role: "tooltip",
					"data-hud-tip": "note",
					ref: noteTipNodeRef,
					style: hoverTip.style,
					onMouseEnter: cancelNoteHoverClose,
					onMouseLeave: scheduleNoteHoverClose,
				}, noteHoverCardContent(hoverTip)), document.body);
				if (inPane) {
					return activeNote === null ? null : react.createElement(react.Fragment, null,
						renderPaneEditor(activeNote), confirmNode, previewNode);
				}
				const noteCount = noteCountBadge(doc.notes.length, maxCount);
				return react.createElement("div", { className: "hud-section" },
					react.createElement(ModuleHead, {
						icon: "note",
						title: t("noteModule"),
						countText: noteCount?.text,
						countTone: noteCount?.tone,
						extra: props.fold || activeNote !== null || doc.notes.length === 0 ? null : react.createElement("button", {
							type: "button",
							className: "hud-btn-small hud-note-delete-all",
							"aria-label": t("noteDeleteAll"),
							title: t("noteDeleteAll"),
							"aria-haspopup": "dialog",
							onClick: (event) => { event.stopPropagation(); setConfirm({ kind: "deleteAll" }); },
						}, react.createElement(Icon, { name: "trash-outline", size: 14 })),
						fold: props.fold,
						onToggle: () => props.onFoldChange(!props.fold),
					}),
					props.fold ? null : react.createElement("div", { className: "hud-module-body" },
						activeNote === null ? renderList() : renderEditor(activeNote), confirmNode, previewNode, hoverTipNode));
			}
