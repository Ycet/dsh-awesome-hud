// DSH 客户端加载器需要单一、自包含的入口。按原有作用域与顺序组装源码，保留样式注入顺序。
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GRAPH_MORE_HIDE_PX, GRAPH_MORE_SHOW_PX, layoutGraph } from "../lib/graph.js";
import { DEFAULT_MODULE_ORDER, USAGE_DISPLAY_KEYS } from "../lib/settings-values.js";

const directory = new URL("../src/client/", import.meta.url);
const output = new URL("../lib/client.js", import.meta.url);
const read = path => readFileSync(path, "utf8").replace(/\r\n/gu, "\n");

export function buildClient({ check = false } = {}) {
	const graph = [
		`const GRAPH_MORE_SHOW_PX = ${GRAPH_MORE_SHOW_PX};`,
		`const GRAPH_MORE_HIDE_PX = ${GRAPH_MORE_HIDE_PX};`,
		layoutGraph.toString().replace(/^function layoutGraph/u, "function mirrorLayoutGraph"),
	].join("\n").split("\n").map(line => `\t\t${line}`).join("\n");
	const assemble = name => {
		if (name === "settings-values") {
			const values = read(new URL("../lib/settings-values.js", import.meta.url)).trimEnd();
			return values.replace(/^export /gmu, "").replace(/^(?=\S|\t)/gmu, "\t\t") + "\n";
		}
		if (name === "settings-keys") {
			// 客户端模块按展示顺序迭代；宿主的 MODULE_KEYS 仍保持已有遍历顺序。
			return [
				`\t\tconst MODULE_KEYS = [${DEFAULT_MODULE_ORDER.map(value => JSON.stringify(value)).join(", ")}];`,
				`\t\tconst USAGE_SETTING_KEYS = [${USAGE_DISPLAY_KEYS.map(value => JSON.stringify(value)).join(", ")}];`,
			].join("\n") + "\n";
		}
		if (name === "graph-layout") return `${graph}\n`;
		if (name === "base-styles") {
			// 源码按规则分行，产物保留原来的样式字符串和注入顺序。
			const css = read(new URL("base-styles.css", directory)).replace(/\n/gu, "");
			return `\t\tconst css = ${JSON.stringify(css)};\n`;
		}
		return read(new URL(`${name}.js`, directory)).replace(/^\/\* @include ([a-z-]+) \*\/\n/gmu,
			(_, part) => assemble(part));
	};
	const source = assemble("entry");
	const generated = "// 由 npm run build:client 生成。源码位于 src/client/。\n" + source;
	if (check) {
		if (read(output) !== generated) throw new Error("客户端产物已过期，请运行 npm run build:client");
	} else writeFileSync(output, generated, "utf8");
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
	buildClient({ check: process.argv.includes("--check") });
}
