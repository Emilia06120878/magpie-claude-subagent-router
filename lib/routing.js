import fs from "node:fs";
import path from "node:path";
import { ROLE_IDS, ROUTING_MODES, sanitizeNote } from "./config.js";
import {
  buildDefaultDelegationDenial,
  buildModelOverrideDenial,
  buildNonPoolAgentDenial,
  buildSessionPrompt,
  buildTurnReminderPrompt,
} from "./prompts.js";

export const ROUTE_VERSION = 1;
export const ROUTE_FILE = ".claude-subagent-router-route.json";

/**
 * Patterns matching built-in Claude model tiers/aliases that must NEVER be
 * dispatched directly via the `model` parameter.
 */
const BUILTIN_CLAUDE_MODEL_PATTERN = /^(haiku|opus|sonnet|fable|claude-(?:haiku|opus|sonnet|fable|3|4|5)(?:[._:-].*)?|default|fast)$/i;

const EXACT_ROLE_HINTS = Object.freeze({
  planner: ["reasoning"],
  plan: ["reasoning", "research"],
  analyst: ["reasoning"],
  architect: ["reasoning", "review"],
  critic: ["review", "reasoning"],
  executor: ["implementation"],
  "code-reviewer": ["review"],
  "code-simplifier": ["implementation", "review"],
  debugger: ["reasoning", "implementation"],
  designer: ["implementation"],
  "document-specialist": ["research", "fast"],
  explore: ["research", "fast"],
  "git-master": ["implementation"],
  "qa-tester": ["implementation", "review"],
  scientist: ["research", "reasoning"],
  "security-reviewer": ["review", "reasoning"],
  "test-engineer": ["implementation", "review"],
  tracer: ["reasoning", "research"],
  verifier: ["review"],
  writer: ["general"],
  "claude-code-guide": ["research", "fast"],
});

const KEYWORD_ROLE_HINTS = [
  [/review|audit|security|verify|critic|check/i, ["review", "reasoning"]],
  [/plan|architect|reason|debug|analy|trace|math|think/i, ["reasoning"]],
  [/exec|implement|code|build|dev|fix|refactor|frontend|backend|ui|design|test|git/i, ["implementation"]],
  [/explor|research|search|doc|guide|find|inspect|read/i, ["research", "fast"]],
  [/fast|quick|mini|lite|brief|summary/i, ["fast"]],
];

export function routePath(claudeDir) {
  return path.join(claudeDir, "agents", ROUTE_FILE);
}

export function readRoute(claudeDir) {
  try {
    const value = JSON.parse(fs.readFileSync(routePath(claudeDir), "utf8"));
    if (
      value?.version !== ROUTE_VERSION
      || !Array.isArray(value.agents)
      || !ROUTING_MODES.includes(value.mode)
    ) {
      return null;
    }
    const agents = value.agents.filter((row) =>
      typeof row?.name === "string"
      && /^router-[a-z0-9-]+$/.test(row.name)
      && typeof row?.model === "string"
      && row.model.length > 0
      && typeof row?.description === "string"
      && row.description.length > 0
      && (!Array.isArray(row?.roles) || row.roles.every((role) => ROLE_IDS.includes(role))),
    ).map((row) => ({
      name: row.name,
      model: row.model,
      roles: Array.isArray(row.roles) ? row.roles : [],
      description: row.description,
      ...(typeof row.runtimeModel === "string" && row.runtimeModel.trim() ? { runtimeModel: row.runtimeModel.trim() } : {}),
      ...(typeof row.note === "string" && sanitizeNote(row.note) ? { note: sanitizeNote(row.note) } : {}),
    }));
    if (agents.length !== value.agents.length) return null;
    return {
      version: ROUTE_VERSION,
      mode: value.mode,
      promptReinforcement: typeof value.promptReinforcement === "boolean"
        ? value.promptReinforcement
        : true,
      agents,
    };
  } catch {
    // Fail open: missing, partial, or corrupt route state never blocks native tools.
    return null;
  }
}

export function isBuiltinClaudeAlias(model) {
  return typeof model === "string" && BUILTIN_CLAUDE_MODEL_PATTERN.test(model.trim());
}

export function isPoolModel(model, route) {
  return typeof model === "string"
    && Array.isArray(route?.agents)
    && route.agents.some((row) => row.model === model || (row.runtimeModel && row.runtimeModel === model));
}

export function inferWantedRoles(subagentType) {
  if (typeof subagentType !== "string" || !subagentType.trim()) return [];
  const leaf = subagentType.split(":").at(-1).trim().toLowerCase();
  if (EXACT_ROLE_HINTS[leaf]) return EXACT_ROLE_HINTS[leaf];
  const inferred = new Set();
  for (const [pattern, roles] of KEYWORD_ROLE_HINTS) {
    if (pattern.test(leaf)) {
      for (const role of roles) inferred.add(role);
    }
  }
  return [...inferred];
}

export function findMatchingAgentNames(subagentType, agents) {
  const wanted = inferWantedRoles(subagentType);
  if (!wanted.length) return new Set();
  return new Set(
    agents
      .filter((row) => row.roles?.some((role) => wanted.includes(role)))
      .map((row) => row.name),
  );
}

export function sessionGuidance(route) {
  const additionalContext = buildSessionPrompt(route);
  if (!additionalContext) return null;
  return {
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext,
    },
  };
}

export function turnReminder(route) {
  const additionalContext = buildTurnReminderPrompt(route);
  if (!additionalContext) return null;
  return {
    hookSpecificOutput: {
      hookEventName: "UserPromptSubmit",
      additionalContext,
    },
  };
}

function deny(reason) {
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason,
    },
  };
}

export function routingDecision(input, route) {
  if (!route?.agents?.length) return null;

  const rawType = typeof input?.subagent_type === "string" ? input.subagent_type.trim() : "";
  const type = rawType || undefined;
  const rawModel = typeof input?.model === "string" ? input.model.trim() : input?.model;
  const model = rawModel === "" ? undefined : rawModel;

  const generated = type ? route.agents.find((row) => row.name === type) : undefined;

  // 1. Calling a valid pool `router-*` agent:
  //    Allow only when `model` is omitted or explicitly matches this exact agent's pool model.
  //    Reject `haiku`, `opus`, `sonnet`, `inherit`, or any conflicting/non-pool model override.
  if (generated) {
    const matchesGenerated = model === generated.model
      || (generated.runtimeModel && model === generated.runtimeModel);
    if (model !== undefined && !matchesGenerated) {
      return deny(buildModelOverrideDenial({ type, model, agent: generated, route }));
    }
    return null;
  }

  // 2. Strict mode: ANY non-pool named agent (Explore, Plan, OMC specialists, custom agents)
  //    is blocked so pinned built-in models (haiku/opus/sonnet) can never sneak through.
  if (route.mode === "strict" && type && type !== "general-purpose") {
    const matchingNames = findMatchingAgentNames(type, route.agents);
    return deny(buildNonPoolAgentDenial({ type, model, route, matchingNames }));
  }

  // 3. Explicit `model` parameter on omitted type, `general-purpose`, or prefer-mode custom agent:
  //    ALWAYS reject built-in Claude aliases (haiku/opus/sonnet/claude-*) and any non-pool model.
  if (model !== undefined) {
    if (isBuiltinClaudeAlias(model) || !isPoolModel(model, route)) {
      return deny(buildModelOverrideDenial({ type, model, agent: null, route }));
    }
    // Even if `model` matches a pool model ID, in strict mode (or omitted type)
    // require dispatching the named `router-*` agent instead.
    if (!type || (type === "general-purpose" && route.mode === "strict")) {
      return deny(buildDefaultDelegationDenial({ type, route }));
    }
    return null;
  }

  // 4. Prefer mode allows explicit `general-purpose` and explicit custom named agents
  //    (when no forbidden `model` parameter was supplied).
  if (route.mode === "prefer" && type) {
    return null;
  }

  // 5. Omitted `subagent_type` (both modes) or `general-purpose` (strict mode):
  //    Require choosing a `router-*` subagent from the active pool.
  return deny(buildDefaultDelegationDenial({ type, route }));
}
