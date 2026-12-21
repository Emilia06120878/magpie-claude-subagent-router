import fs from "node:fs";
import path from "node:path";
import { MAX_MODELS, validModelId } from "./config.js";

const MAX_SETTINGS_BYTES = 4 * 1024 * 1024;
export const MAGPIE_3P_ID = "00000000-0000-4000-8000-6d6167706965";

/**
 * Extract only safe public catalog fields (`model`, `label`) from Claude Code's
 * `modelPicker.options`. Sensitive fields such as `description` (which can hold
 * account identifiers) and `env` are strictly excluded.
 */
export function publicCatalog(settings) {
  const rows = settings?.modelPicker?.options;
  if (!Array.isArray(rows)) {
    return { ok: false, models: [], reason: "picker-missing" };
  }
  const models = [];
  const seen = new Set();
  for (const row of rows) {
    if (models.length >= MAX_MODELS) break;
    if (!row || typeof row !== "object" || !validModelId(row.model) || seen.has(row.model)) {
      continue;
    }
    seen.add(row.model);
    const label = typeof row.label === "string" && row.label.trim()
      ? row.label.trim().slice(0, 200)
      : row.model;
    models.push({ model: row.model, label });
  }
  return { ok: true, models, reason: models.length ? "" : "picker-empty" };
}

function isMagpiePicker(settings) {
  const rows = settings?.modelPicker?.options;
  return Array.isArray(rows)
    && rows.length > 0
    && rows.every((row) =>
      typeof row?.model === "string"
      && row.model.length > 0
      && typeof row?.description === "string"
      && row.description.trim().toLowerCase().endsWith("via magpie"));
}

export function readCatalog(claudeDir) {
  const filename = path.join(claudeDir, "settings.json");
  try {
    const stat = fs.statSync(filename);
    if (!stat.isFile() || stat.size > MAX_SETTINGS_BYTES) {
      return { ok: false, models: [], reason: "settings-unreadable" };
    }
    const settings = JSON.parse(fs.readFileSync(filename, "utf8"));
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
      return { ok: false, models: [], reason: "settings-invalid" };
    }
    if (settings?.modelPicker?.options?.length > 0 && !isMagpiePicker(settings)) {
      return { ok: false, models: [], reason: "picker-unmanaged" };
    }
    return publicCatalog(settings);
  } catch (error) {
    return {
      ok: false,
      models: [],
      reason: error?.code === "ENOENT" ? "settings-missing" : "settings-invalid",
    };
  }
}

/**
 * Read Claude Desktop 3P's active Magpie `inferenceModels` alias map
 * (`labelOverride` -> `{ name, supports1m }`).
 *
 * When Claude Desktop 3P runs in Magpie mode, it launches `claude.exe` with
 * `--managed-settings {"availableModels": ["mythos-magpie-..."], "availableModelsMatch": "exact"}`.
 * Subagent frontmatter `model` values outside `availableModels` are silently
 * dropped by Claude Code and fall back to inheriting the parent session model.
 * Resolving each selected picker model to its active Magpie 3P alias ensures
 * subagent routing works in both Claude Desktop 3P and Claude Code CLI.
 *
 * Only `labelOverride`, `name`, and `supports1m` are projected; gateway API keys
 * and URLs in the config library file are never read or returned.
 */
export function readDesktopModelAliases(claude3pDir) {
  const empty = new Map();
  if (!claude3pDir || typeof claude3pDir !== "string") return empty;
  const libraryDir = path.join(claude3pDir, "configLibrary");
  try {
    let targetId = MAGPIE_3P_ID;
    const metaPath = path.join(libraryDir, "_meta.json");
    if (fs.existsSync(metaPath)) {
      const metaStat = fs.statSync(metaPath);
      if (!metaStat.isFile() || metaStat.size > MAX_SETTINGS_BYTES) return empty;
      const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
      const appliedId = typeof meta?.appliedId === "string" ? meta.appliedId.trim() : "";
      if (!appliedId) return empty;
      const entry = Array.isArray(meta?.entries)
        ? meta.entries.find((item) => item?.id === appliedId)
        : null;
      const isMagpie = appliedId === MAGPIE_3P_ID
        || (typeof entry?.name === "string" && entry.name.trim().toLowerCase() === "magpie");
      if (!isMagpie) return empty;
      targetId = appliedId;
    }

    if (!/^[a-z0-9-]+$/i.test(targetId)) return empty;
    const configPath = path.join(libraryDir, `${targetId}.json`);
    if (!fs.existsSync(configPath)) return empty;
    const stat = fs.statSync(configPath);
    if (!stat.isFile() || stat.size > MAX_SETTINGS_BYTES) return empty;

    const data = JSON.parse(fs.readFileSync(configPath, "utf8"));
    const rows = data?.inferenceModels;
    if (!Array.isArray(rows) || !rows.length) return empty;

    const counts = new Map();
    const candidates = [];
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const label = typeof row.labelOverride === "string" ? row.labelOverride.trim() : "";
      const name = typeof row.name === "string" ? row.name.trim() : "";
      if (!label || !validModelId(name)) continue;
      counts.set(label, (counts.get(label) || 0) + 1);
      candidates.push({ label, name, supports1m: row.supports1m === true });
    }

    const aliases = new Map();
    for (const item of candidates) {
      if (counts.get(item.label) !== 1) continue;
      aliases.set(item.label, { name: item.name, supports1m: item.supports1m });
    }
    return aliases;
  } catch {
    return empty;
  }
}

/**
 * Build a `canonicalModel -> runtimeModel` map from the public Magpie catalog
 * and Claude Desktop 3P's alias table. Duplicate picker labels are skipped safely.
 */
export function buildRuntimeModelMap(catalogModels, desktopAliases) {
  const result = new Map();
  if (!Array.isArray(catalogModels) || !(desktopAliases instanceof Map) || !desktopAliases.size) {
    return result;
  }
  const labelCounts = new Map();
  for (const row of catalogModels) {
    if (typeof row?.label === "string") {
      labelCounts.set(row.label, (labelCounts.get(row.label) || 0) + 1);
    }
  }
  for (const row of catalogModels) {
    if (!row || typeof row.model !== "string" || typeof row.label !== "string") continue;
    if (labelCounts.get(row.label) !== 1) continue;
    const alias = desktopAliases.get(row.label);
    if (!alias) continue;
    const wants1m = row.model.endsWith("[1m]") && alias.supports1m;
    const runtimeModel = wants1m && !alias.name.endsWith("[1m]")
      ? `${alias.name}[1m]`
      : alias.name;
    if (runtimeModel !== row.model) {
      result.set(row.model, runtimeModel);
    }
  }
  return result;
}
