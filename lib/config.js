export const ROLE_IDS = Object.freeze([
  "fast",
  "reasoning",
  "implementation",
  "review",
  "research",
  "general",
]);

export const ROLES = Object.freeze({
  fast: Object.freeze({
    id: "fast",
    en: "Fast execution",
    zh: "快速执行",
    shortEn: "Fast",
    shortZh: "快速",
    descriptionEn: "Focused, low-latency tasks, quick edits, and straightforward lookups.",
    descriptionZh: "范围明确、注重速度、低延迟执行与快速定位。",
  }),
  reasoning: Object.freeze({
    id: "reasoning",
    en: "Complex reasoning",
    zh: "复杂推理",
    shortEn: "Reasoning",
    shortZh: "推理",
    descriptionEn: "Deep analysis, architecture planning, root-cause debugging, and multi-step logic.",
    descriptionZh: "复杂分析、架构规划、根因调试与多步推理。",
  }),
  implementation: Object.freeze({
    id: "implementation",
    en: "Code implementation",
    zh: "代码实现",
    shortEn: "Coding",
    shortZh: "实现",
    descriptionEn: "Writing and refactoring production code, tests, and technical artifacts.",
    descriptionZh: "编写和重构业务代码、测试用例与工程实现。",
  }),
  review: Object.freeze({
    id: "review",
    en: "Code review",
    zh: "代码审查",
    shortEn: "Review",
    shortZh: "审查",
    descriptionEn: "Auditing correctness, regressions, edge cases, security, and maintainability.",
    descriptionZh: "审查正确性、回归风险、边界条件、安全性与可维护性。",
  }),
  research: Object.freeze({
    id: "research",
    en: "Exploration & research",
    zh: "探索研究",
    shortEn: "Research",
    shortZh: "探索",
    descriptionEn: "Exploring unfamiliar codebases, gathering evidence, and comparing trade-offs.",
    descriptionZh: "探索陌生代码库、收集证据并对比技术方案。",
  }),
  general: Object.freeze({
    id: "general",
    en: "General tasks",
    zh: "通用任务",
    shortEn: "General",
    shortZh: "通用",
    descriptionEn: "Broad general-purpose delegation without a narrow domain restriction.",
    descriptionZh: "适用于无特定专业限定的通用委派任务。",
  }),
});

export const MAX_MODELS = 200;
export const MAX_NOTE_LENGTH = 160;
export const DEFAULT_MODE = "strict";
export const DEFAULT_PROMPT_REINFORCEMENT = true;
export const ROUTING_MODES = Object.freeze(["strict", "prefer"]);
export const CONFIG_VERSION = 1;

export function validModelId(value) {
  return typeof value === "string"
    && value.length > 0
    && value.length <= 200
    && value === value.trim()
    && !/[\u0000-\u001f\u007f]/.test(value);
}

export function sanitizeNote(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NOTE_LENGTH);
}

export function normalizeOptions(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const input = Array.isArray(source.models) ? source.models : [];
  const models = [];
  const seen = new Set();

  for (const item of input) {
    if (models.length >= MAX_MODELS) break;
    const model = typeof item === "string" ? item : item?.model;
    if (!validModelId(model) || seen.has(model)) continue;
    seen.add(model);
    const wanted = new Set(Array.isArray(item?.roles) ? item.roles : []);
    const roles = ROLE_IDS.filter((role) => wanted.has(role));
    const note = typeof item === "object" && item !== null ? sanitizeNote(item.note) : "";
    const entry = { model, roles };
    if (note) entry.note = note;
    models.push(entry);
  }

  return {
    version: CONFIG_VERSION,
    mode: ROUTING_MODES.includes(source.mode) ? source.mode : DEFAULT_MODE,
    promptReinforcement: typeof source.promptReinforcement === "boolean"
      ? source.promptReinforcement
      : DEFAULT_PROMPT_REINFORCEMENT,
    models,
  };
}
