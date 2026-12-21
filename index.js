import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeOptions } from "./lib/config.js";
import { claude3pConfigDir, claudeConfigDir } from "./lib/paths.js";
import { buildRuntimeModelMap, readCatalog, readDesktopModelAliases } from "./lib/catalog.js";
import { writePageSnapshot } from "./lib/atomic.js";
import { syncAgents } from "./lib/sync.js";
import { agentName } from "./lib/agents.js";
import { syncHook } from "./lib/hook-config.js";

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PAGE_DIR = path.join(ROOT_DIR, "page");
const HOOK_SCRIPT = path.join(ROOT_DIR, "hook.js");

export async function runPlugin(input, options, env = process.env, pageDir = PAGE_DIR) {
  const configuration = normalizeOptions(options);
  const claudeDir = claudeConfigDir(env);
  const catalog = readCatalog(claudeDir);
  const desktopAliases = catalog.ok ? readDesktopModelAliases(claude3pConfigDir(env)) : new Map();
  const runtimeModelMap = catalog.ok ? buildRuntimeModelMap(catalog.models, desktopAliases) : new Map();

  let sync = {
    ok: false,
    reason: "catalog-unavailable",
    written: 0,
    updated: 0,
    removed: 0,
    unchanged: 0,
    agents: [],
    stale: [],
    conflicts: [],
    modified: [],
  };

  if (catalog.ok || configuration.models.length === 0) {
    // Clearing the pool works even when the catalog is unavailable because
    // SHA-256 ownership records ensure only untouched generated files are removed.
    sync = syncAgents(claudeDir, configuration, catalog.ok ? catalog : { models: [] }, runtimeModelMap);
  }

  const hook = { ok: false, reason: "not-installed", events: [] };
  try {
    const installed = syncHook(claudeDir, HOOK_SCRIPT, {
      promptReinforcement: configuration.promptReinforcement && configuration.models.length > 0,
    });
    Object.assign(hook, installed, { ok: true, reason: "" });
  } catch (error) {
    hook.reason = "settings-unwritable";
    hook.message = error.message;
  }

  const syncedModels = new Set(sync.agents.map((agent) => agent.model));
  const issues = configuration.models
    .filter((row) => !syncedModels.has(row.model))
    .map((row) => {
      const filename = `${agentName(row.model)}.md`;
      const kind = sync.conflicts.includes(filename)
        ? "conflict"
        : sync.modified.includes(filename)
          ? "modified"
          : "stale";
      return { model: row.model, kind };
    });

  const status = {
    catalog: { ok: catalog.ok, reason: catalog.reason, count: catalog.models.length },
    desktop3p: { active: desktopAliases.size > 0, mapped: runtimeModelMap.size },
    sync,
    issues,
    hook,
    config: {
      mode: configuration.mode,
      promptReinforcement: configuration.promptReinforcement,
    },
    revision: Date.now(),
  };

  writePageSnapshot(pageDir, "catalog", { models: catalog.models });
  writePageSnapshot(pageDir, "status", status);
  return {};
}

export default {
  id: "claude-subagent-router",
  server: runPlugin,
};
