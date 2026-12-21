import { ROLES } from "./config.js";

function formatRoles(roles = []) {
  const valid = roles.map((id) => ROLES[id]).filter(Boolean);
  if (!valid.length) return "General / Any task";
  return valid.map((role) => `${role.en} (${role.zh})`).join(", ");
}

function formatCompactRoles(roles = []) {
  const valid = roles.map((id) => ROLES[id]).filter(Boolean);
  if (!valid.length) return "any";
  return valid.map((role) => role.shortEn.toLowerCase()).join("/");
}

export function formatAgentLine(agent, recommended = false) {
  const badge = recommended ? "[Recommended] " : "";
  const roles = formatRoles(agent.roles);
  const note = agent.note ? ` | Note: ${agent.note}` : "";
  return `- ${badge}${agent.name} -> model: ${agent.model} | Roles: ${roles}${note}`;
}

export function formatPoolList(agents, recommendedNames = new Set()) {
  const sorted = [
    ...agents.filter((a) => recommendedNames.has(a.name)),
    ...agents.filter((a) => !recommendedNames.has(a.name)),
  ];
  return sorted.map((agent) => formatAgentLine(agent, recommendedNames.has(agent.name))).join("\n");
}

/**
 * Build the SessionStart additionalContext prompt injected into Claude Code.
 * Explicitly prohibits dispatching built-in Claude tiers (`haiku`, `opus`, `sonnet`,
 * etc.) or non-pool models, and instructs Claude to dispatch exclusively from
 * the configured Magpie subagent pool.
 */
export function buildSessionPrompt(route) {
  if (!route?.agents?.length) return "";
  const strict = route.mode === "strict";
  const poolLines = formatPoolList(route.agents);

  const modeRule = strict
    ? "4. STRICT POOL-ONLY MODE: NEVER omit `subagent_type`, and NEVER invoke `general-purpose`, `Explore`, `Plan`, or third-party named specialists (such as OMC agents) directly — their definitions may pin `haiku`/`opus`/`sonnet`/`fable` or bypass the pool. Instead, pick the best-matching `router-*` subagent below and describe the specialist role inside its `prompt`."
    : "4. PREFER POOL MODE: NEVER omit `subagent_type`; all default delegation MUST pick a `router-*` subagent below. Even when explicitly invoking `general-purpose` or a custom named agent, NEVER pass `model: \"haiku\"`, `\"opus\"`, `\"sonnet\"`, `\"fable\"`, or any model outside the pool.";

  return [
    `<subagent-pool-policy mode="${route.mode}" count="${route.agents.length}">`,
    "MANDATORY SUBAGENT DELEGATION RULES (Magpie Multi-Model Subagent Pool):",
    "1. POOL-ONLY DISPATCH: When delegating via `Agent` or `Task`, you MUST ONLY dispatch subagents from the active Magpie pool listed below (`subagent_type: \"router-...\"`).",
    "2. NO BUILT-IN OR NON-POOL MODELS: NEVER dispatch or specify `haiku`, `opus`, `sonnet`, `fable`, `claude-haiku*`, `claude-opus*`, `claude-sonnet*`, `claude-fable*`, or ANY model outside the configured subagent pool.",
    "3. OMIT `model` PARAMETER: ALWAYS omit the `model` field in `Agent`/`Task` tool calls — every `router-*` subagent already pins its exact Magpie pool model in its agent definition.",
    modeRule,
    "5. ORCHESTRATION: Select the subagent whose roles/notes best fit the task. Run independent subagents in parallel when useful, and review/synthesize all results yourself. Do not delegate trivial work.",
    "",
    "硬性约束：调用 Agent/Task 委派子任务时，禁止派遣 haiku、opus、sonnet、fable 或任何池外模型，且不要传递 model 参数；只能从下方子代理池中选择对应的 router-* 子代理。",
    "",
    `Active Magpie subagent pool (${route.agents.length}):`,
    poolLines,
    "</subagent-pool-policy>",
  ].join("\n");
}

/**
 * Build a concise per-turn UserPromptSubmit reinforcement reminder (~40-80 tokens)
 * so long conversations never drift back to `haiku`/`opus`/`sonnet`.
 */
export function buildTurnReminderPrompt(route) {
  if (!route?.agents?.length || route.promptReinforcement === false) return "";
  const summary = route.agents
    .map((agent) => `${agent.name} (${agent.model}: ${formatCompactRoles(agent.roles)})`)
    .join("; ");
  const strictSuffix = route.mode === "strict"
    ? " Do NOT use general-purpose, Explore, Plan, or non-pool named agents."
    : "";
  return `[Subagent Pool Policy] When calling Agent/Task, ONLY dispatch subagents from the active pool: ${summary}. NEVER dispatch or set model to "haiku", "opus", "sonnet", "fable", or any non-pool model — always omit the model parameter.${strictSuffix}`;
}

export function buildModelOverrideDenial({ type, model, agent, route }) {
  const poolList = formatPoolList(route.agents);
  if (agent) {
    return [
      `Blocked model parameter ${JSON.stringify(model)} on pool subagent ${JSON.stringify(type)}.`,
      `This subagent already routes to pool model ${JSON.stringify(agent.model)}.`,
      `NEVER pass "haiku", "opus", "sonnet", "fable", "inherit", or any model override in Agent/Task calls — omit the "model" parameter completely and retry with subagent_type ${JSON.stringify(type)} (or pick another pool subagent below).`,
      "",
      "Available Magpie pool subagents:",
      poolList,
    ].join("\n");
  }
  return [
    `Blocked non-pool model ${JSON.stringify(model)}.`,
    `Claude Subagent Router forbids dispatching "haiku", "opus", "sonnet", "fable", or any model outside the configured subagent pool.`,
    `Remove the "model" parameter completely and retry using an explicit "subagent_type" from the active pool below (each router-* agent supplies its own pool model).`,
    "",
    "Available Magpie pool subagents:",
    poolList,
  ].join("\n");
}

export function buildNonPoolAgentDenial({ type, model, route, matchingNames }) {
  const poolList = formatPoolList(route.agents, matchingNames);
  const modelClause = model
    ? ` Also remove model ${JSON.stringify(model)} — never pass haiku, opus, sonnet, or non-pool models.`
    : "";
  const hintLine = matchingNames.size
    ? "Recommended pool subagents matching this role are marked [Recommended] below:"
    : "Available Magpie pool subagents:";

  return [
    `Strict pool-only mode blocked non-pool subagent ${JSON.stringify(type)}.`,
    `Only generated "router-*" subagents from the configured Magpie pool may be dispatched — external or built-in agents (such as Explore, Plan, general-purpose, or OMC specialists) may pin haiku/opus/sonnet or bypass the pool.${modelClause}`,
    `Retry by selecting a "router-*" subagent below, omitting the "model" parameter, and placing any specialist instructions directly inside the task "prompt".`,
    "",
    hintLine,
    poolList,
  ].join("\n");
}

export function buildDefaultDelegationDenial({ type, route }) {
  const poolList = formatPoolList(route.agents);
  const reasonLead = type === "general-purpose"
    ? `Strict pool-only mode blocked "general-purpose" delegation.`
    : `Omitted "subagent_type" is not allowed while Claude Subagent Router is active (${route.mode} mode).`;

  return [
    reasonLead,
    `You MUST ONLY dispatch subagents from the active Magpie pool below. NEVER dispatch or specify "haiku", "opus", "sonnet", or any non-pool model, and always omit the "model" parameter.`,
    `Retry the same task with an explicit "subagent_type" from the pool (you may launch multiple matching agents in parallel):`,
    "",
    poolList,
  ].join("\n");
}
