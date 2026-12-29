// dsh-awesome-hud — git 提交图数据与泳道布局纯解析（host 与单测共用）
// git log --name-status -z 以 NUL 分隔字段，提交头包含哈希、父提交、引用、主题、相对时间、提交时间和完整消息。
// 布局算法为经典泳道（lane）模型：每个提交占据一行，列 = 泳道；
// 首父沿原泳道直行，合并边在当行弯入目标泳道，之后沿目标泳道下行。
import { sanitizeGitCommit } from "./git.js";

/** 解析 %D（如 "HEAD -> dev, tag: v1.2.3, origin/dev"）为引用数组。 */
export function parseRefs(raw) {
	const out = [];
	for (const part of String(raw ?? "").split(", ")) {
		const text = part.trim();
		if (text === "") continue;
		if (text.startsWith("tag: ")) {
			out.push({ text: text.slice(5).trim(), kind: "tag" });
		} else if (text.includes(" -> ")) {
			// 形态：HEAD -> dev（符号引用）
			const [head, target] = text.split(" -> ");
			if (head.trim() !== "") out.push({ text: head.trim(), kind: "head" });
			if (target.trim() !== "") out.push({ text: target.trim(), kind: "branch" });
		} else {
			out.push({ text, kind: "branch" });
		}
	}
	return out;
}

/** 解析 NUL 分隔的提交头和文件状态。每个提交头以空字段开始，正文内的换行不参与分割。 */
export function parseGitLogOutput(text) {
	const commits = [];
	const fields = String(text ?? "").split("\0");
	const headerSize = 8;
	for (let index = 0; index + headerSize < fields.length;) {
		if (fields[index] !== "" || sanitizeGitCommit(fields[index + 1]) === null) {
			index += 1;
			continue;
		}
		const [, hash, parents, refs, subject, date, committedAt, message] = fields.slice(index, index + headerSize);
		index += headerSize;
		const files = [];
		while (index < fields.length) {
			// Git 在第一个文件状态前加换行；文件名本身可以含换行或制表符。
			const status = fields[index].replace(/^\n/, "");
			if (!/^[AMDRCTUXB][0-9]{0,3}$/.test(status)) break;
			const moved = status[0] === "R" || status[0] === "C";
			const oldPath = moved ? fields[index + 1] : null;
			const path = fields[index + (moved ? 2 : 1)];
			if (!path || (moved && !oldPath)) break;
			files.push({ status: status[0], path, oldPath });
			index += moved ? 3 : 2;
		}
		commits.push({
			hash,
			parents: parents === "" ? [] : parents.split(" "),
			refs: parseRefs(refs),
			subject,
			date,
			committedAt,
			message: message.replace(/\r\n?/g, "\n").replace(/\n$/, ""),
			files,
		});
	}
	return commits;
}

/**
 * 泳道布局：commits 需按 git topo 顺序（子前父后）。
 * 返回 { cols, rows: [{ commit, col, continued, edges:[{to}], passThrough:[], lane }] }：
 *  - col：本提交所在泳道（新分支取首个空泳道，否则追加）
 *  - continued：该泳道来自上方（有入线）
 *  - edges：除首父外的合并边目标泳道（首父直行不产生边）
 *  - passThrough：本行贯穿（上方激活、非本提交列）的泳道
 *  - lane：泳道着色下标（col % 6）
 */
export function layoutGraph(commits) {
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
			// 首父：若已存在于其他泳道（两泳道合流），弯线接入并关闭本泳道；否则沿本泳道直行。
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

/**
 * 分页切片：git log 每页多取 1 条探测是否还有下一页。
 * 返回 { commits, hasMore }：超过 pageSize 条时截断为前 pageSize 条并标记 hasMore。
 */
export function slicePage(commits, pageSize = 80) {
	const list = Array.isArray(commits) ? commits : [];
	const hasMore = list.length > pageSize;
	return { commits: hasMore ? list.slice(0, pageSize) : list, hasMore };
}

/**
 * 「加载更多」按钮的显隐阈值（迟滞/Hysteresis）。
 *
 * 为什么需要迟滞：按钮本身位于滚动容器内部，挂载后会抬高 scrollHeight 约 32–44px。
 * 若用单一阈值（如 <16px 才算到底），按钮一出现距离就立刻超标，下一次滚动事件又把
 * 它卸载，形成抖动，用户必须反复滑动才碰巧看到按钮。这里改为：
 *   - 距底 ≤ 24px 立即显示；
 *   - 距底 > 120px 才隐藏；
 *   - 中间区间维持原状态，避免边界抖动。
 */
export const GRAPH_MORE_SHOW_PX = 24;
export const GRAPH_MORE_HIDE_PX = 120;

/**
 * 依据当前距底距离推算「加载更多」按钮的下一个可见状态。
 * @param {boolean} prevVisible 上一次的可见状态
 * @param {number} distancePx 距底距离（scrollHeight - scrollTop - clientHeight）
 * @returns {boolean} 下一次是否显示
 */
export function nextLoadMoreVisible(prevVisible, distancePx) {
	const previous = prevVisible === true;
	if (typeof distancePx !== "number" || !Number.isFinite(distancePx)) return previous;
	if (distancePx <= GRAPH_MORE_SHOW_PX) return true;
	if (distancePx > GRAPH_MORE_HIDE_PX) return false;
	return previous;
}
