// dsh-awesome-hud — 「更新日志」页文案规范回归。
//
// 两套口径并存（v0.24.2 起换新规范，旧版本保持原样、不回改）：
//
// A. 旧口径（version < v0.24.2）——按 ASD-STE100 的一句话要点：
//    1) 每条要点一句话：英文 ≤20 词、中文 ≤24 字（汉字按字计，连续拉丁字母/数字词元按 1 计）
//    2) 分组标题为名词短语（不带句号）：英文 ≤8 词、中文 ≤16 字
//
// B. 新口径（version ≥ v0.24.2）——按固定分组，条目写清「改了什么、影响谁」：
//    1) 固定分组、顺序固定、只写非空分类：
//       新增功能 → 体验优化 → UI调整 → 功能变更 → 问题修复 → 其他调整
//    2) 当前版本的内容必须基于「本版本整体功能」与「上一个版本整体功能」的对比来写，
//       只展示本版本相对上一个版本新增、调整、移除或修复的最终功能；同一功能的内部迭代合并为最终描述，
//       不保留已被后续改动覆盖的中间状态条目。
//    3) 每条要点不过度精简也不冗长：中文每句 ≤40 字、英文每句 ≤30 词，单条最多 2 句
//
// 两套口径共用的硬约束：
//    3) 禁用词：英文 should / may / might / could / would；中文「建议」
//    4) 标点：正文禁分号与括号；每条要点以句号收尾；标题不带句号
//    5) 不写实现细节（profile / HMR / IndexedDB / localStorage / 测试基线）
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { hudClient, extractConst } from "./helpers/client-harness.mjs";

const entries = vm.runInNewContext(`${extractConst("CHANGELOG_ENTRIES")}\nCHANGELOG_ENTRIES;`);
const { zh, en } = hudClient().dictionaries[0];

const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
const LATIN_TOKEN = /[A-Za-z0-9][A-Za-z0-9._%+/-]*/g;
const FORBIDDEN_EN = /\b(should|may|might|could|would)\b/i;
const FORBIDDEN_ZH = /建议/;
const FORBIDDEN_PUNCT = /[;；()（）]/;
const INTERNALS = ["profile", "热重载", "HMR", "IndexedDB", "localStorage", "测试基线", "test/"];

/** v0.24.2 起改用固定分组；v0.25.3 在体验优化后加入 UI调整。 */
const NEW_STYLE_FLOOR = "v0.24.2";
/** 新规范的固定分类与展示顺序（只展示非空分类，但相对顺序不变）。 */
const CATEGORY_ORDER = [
  "changelogGroupFeature",
  "changelogGroupExperience",
  "changelogGroupUi",
  "changelogGroupChange",
  "changelogGroupFix",
  "changelogGroupOther",
];
/** 旧口径：一句话，中文 ≤24 字、英文 ≤20 词。 */
const LEGACY_LIMITS = { zh: 24, en: 20, sentences: 1 };
/** 新口径：说清楚但别冗长，中文 ≤40 字、英文 ≤30 词，最多 2 句。 */
const NEW_LIMITS = { zh: 40, en: 30, sentences: 2 };

/** 英文按句号/问号/感叹号断句（文案里不使用 e.g. / i.e. 这类缩写，避免误判）。 */
const enSentences = (text) => text.split(/(?<=[.!?])\s+/).filter(Boolean);
/** 中文按句号断句，保留句号便于统一处理。 */
const zhSentences = (text) => text.split("。").filter(Boolean).map((part) => `${part}。`);
const enWords = (sentence) => sentence.split(/\s+/).filter(Boolean).length;

function zhUnits(sentence) {
  const cjk = (sentence.match(CJK) ?? []).length;
  const latin = (sentence.replace(CJK, " ").match(LATIN_TOKEN) ?? []).length;
  return cjk + latin;
}

/** 版本号比较：a >= floor 时返回 true（v0.24.2 形态，三段数字）。 */
function versionAtLeast(version, floor) {
  const parse = (value) => value.replace(/^v/, "").split(".").map(Number);
  const [aMaj, aMin, aPat] = parse(version);
  const [bMaj, bMin, bPat] = parse(floor);
  return aMaj * 1e6 + aMin * 1e3 + aPat >= bMaj * 1e6 + bMin * 1e3 + bPat;
}

/** 每个条目带上它所属版本，便于按口径分组校验。 */
const items = [];
for (const entry of entries) {
  for (const group of entry.groups) {
    for (const key of group.items) items.push({ key, version: entry.version, title: group.title });
  }
}
const titleKeys = entries.flatMap((entry) => entry.groups.map((group) => group.title));

test("更新日志要点：句长、句数、标点与禁用词符合当前口径", () => {
  const problems = [];
  for (const { key, version } of items) {
    const zhText = zh[key];
    const enText = en[key];
    if (typeof zhText !== "string" || typeof enText !== "string") {
      problems.push(`${key}：缺少中英文案`);
      continue;
    }
    const limits = versionAtLeast(version, NEW_STYLE_FLOOR) ? NEW_LIMITS : LEGACY_LIMITS;
    const cases = [
      ["zh", zhText, zhSentences, zhUnits, "。"],
      ["en", enText, enSentences, enWords, "."],
    ];
    for (const [lang, text, toSentences, toLength, period] of cases) {
      const limit = limits[lang];
      if (!text.endsWith(period)) problems.push(`${key}/${lang}：未以「${period}」结尾 → ${text}`);
      if (FORBIDDEN_PUNCT.test(text)) problems.push(`${key}/${lang}：含分号或括号 → ${text}`);
      if (lang === "en" && FORBIDDEN_EN.test(text)) problems.push(`${key}/${lang}：含 STE 禁用情态动词 → ${text}`);
      if (lang === "zh" && FORBIDDEN_ZH.test(text)) problems.push(`${key}/${lang}：含「建议」→ ${text}`);
      const sentences = toSentences(text);
      if (sentences.length > limits.sentences) {
        problems.push(`${key}/${lang}：${sentences.length} 句，上限 ${limits.sentences} 句 → ${text}`);
      }
      for (const sentence of sentences) {
        const size = toLength(sentence);
        if (size > limit) problems.push(`${key}/${lang}：${size} > ${limit} → ${sentence}`);
      }
    }
  }
  assert.deepEqual(problems, [], `共 ${problems.length} 处不符合文案口径`);
});

test("更新日志分组标题：名词短语、无句号、句长克制", () => {
  const problems = [];
  for (const key of titleKeys) {
    const cases = [
      ["zh", zh[key], zhUnits, 16],
      ["en", en[key], enWords, 8],
    ];
    for (const [lang, text, toLength, limit] of cases) {
      if (typeof text !== "string" || text === "") {
        problems.push(`${key}/${lang}：缺少文案`);
        continue;
      }
      // 标题是名词短语，不以句号收尾。
      if (/[.。]$/.test(text)) problems.push(`${key}/${lang}：标题不应带句号 → ${text}`);
      if (FORBIDDEN_PUNCT.test(text)) problems.push(`${key}/${lang}：含分号或括号 → ${text}`);
      const size = toLength(text);
      if (size > limit) problems.push(`${key}/${lang}：${size} > ${limit} → ${text}`);
    }
  }
  assert.deepEqual(problems, [], `共 ${problems.length} 处不符合标题口径`);
});

test("v0.24.2 起：按固定分组、顺序固定、只出现非空分类", () => {
  const modern = entries.filter((entry) => versionAtLeast(entry.version, NEW_STYLE_FLOOR));
  assert.ok(modern.length >= 1, "至少应有一个版本采用新规范");
  for (const entry of modern) {
    const titles = entry.groups.map((group) => group.title);
    for (const title of titles) {
      assert.ok(CATEGORY_ORDER.includes(title), `${entry.version} 的分组「${title}」不在固定分类内`);
    }
    assert.equal(new Set(titles).size, titles.length, `${entry.version} 的分组不能重复`);
    const positions = titles.map((title) => CATEGORY_ORDER.indexOf(title));
    for (let index = 1; index < positions.length; index += 1) {
      assert.ok(positions[index - 1] < positions[index],
        `${entry.version} 的分组顺序必须是 新增功能 → 体验优化 → 功能变更 → 问题修复 → 其他调整`);
    }
    // 只写非空分类：空分组不允许出现。
    for (const group of entry.groups) assert.ok(group.items.length >= 1, `${entry.version}/${group.title} 不能是空分组`);
  }
});

test("更新日志文案：不写实现细节，键集合中英一致", () => {
  const keysOf = (dict) => Object.keys(dict).filter((key) => key.startsWith("changelog") || key === "settingsChangelogTab").sort();
  assert.deepEqual(keysOf(zh), keysOf(en), "中英 changelog 键必须一一对应");
  for (const [lang, dict] of [["zh", zh], ["en", en]]) {
    const text = [...items.map((item) => item.key), ...titleKeys, "settingsChangelogTab", "changelogLatest"].map((key) => dict[key] ?? "").join("\n");
    for (const word of INTERNALS) assert.equal(text.includes(word), false, `${lang} 文案不应出现实现细节「${word}」`);
  }
});
