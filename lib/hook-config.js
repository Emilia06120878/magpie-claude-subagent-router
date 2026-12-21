import fs from "node:fs";
import path from "node:path";
import { atomicWrite } from "./atomic.js";

export const HOOK_MARKER = "magpie-claude-subagent-router";
export const HOOK_FLAG = "--magpie-subagent-router";
const ALL_EVENTS = ["PreToolUse", "SessionStart", "UserPromptSubmit"];

export function hookEntry(script, event = "PreToolUse") {
  const command = `node "${script}" ${HOOK_FLAG}`;
  const hook = { type: "command", command, timeout: 5 };
  if (event === "PreToolUse") {
    return { matcher: "Agent|Task", hooks: [hook] };
  }
  if (event === "SessionStart") {
    return { matcher: "*", hooks: [hook] };
  }
  // UserPromptSubmit does not require a matcher in Claude Code.
  return { hooks: [hook] };
}

function isOwnedCommand(command) {
  if (typeof command !== "string") return false;
  if (command.includes(HOOK_FLAG)) return true;
  // Backward compatibility with v0.2.x installations that used directory-name matching.
  return command.includes(HOOK_MARKER)
    && (command.endsWith(`${path.join(HOOK_MARKER, "hook.js")}"`)
      || command.endsWith(`${path.posix.join(HOOK_MARKER, "hook.js")}"`));
}

function ownedGroup(group) {
  return group
    && typeof group === "object"
    && !Array.isArray(group)
    && Array.isArray(group.hooks)
    && group.hooks.some((hook) => isOwnedCommand(hook?.command));
}

function readSettings(filename) {
  const settings = JSON.parse(fs.readFileSync(filename, "utf8"));
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    throw new Error("Claude Code settings.json is not a JSON object; the routing hook was not changed.");
  }
  if (
    settings.hooks !== undefined
    && (!settings.hooks || typeof settings.hooks !== "object" || Array.isArray(settings.hooks))
  ) {
    throw new Error("Claude Code settings.hooks is invalid; the routing hook was not changed.");
  }
  const before = {};
  for (const event of ALL_EVENTS) {
    before[event] = settings.hooks?.[event] ?? [];
    if (!Array.isArray(before[event])) {
      throw new Error(`Claude Code ${event} hooks are invalid; the routing hook was not changed.`);
    }
  }
  return { settings, before };
}

function writeSettings(filename, settings, retained, activeEvents, script) {
  const next = { ...settings, hooks: { ...settings.hooks } };
  for (const event of ALL_EVENTS) {
    const shouldInstall = Boolean(script) && activeEvents.has(event);
    next.hooks[event] = shouldInstall
      ? [...retained[event], hookEntry(script, event)]
      : retained[event];
    if (!next.hooks[event].length) delete next.hooks[event];
  }
  if (!Object.keys(next.hooks).length) delete next.hooks;
  atomicWrite(filename, `${JSON.stringify(next, null, 2)}\n`);
}

/**
 * Synchronize Claude Code hooks in `settings.json`.
 * Registers `PreToolUse` + `SessionStart`, and conditionally registers
 * `UserPromptSubmit` when `promptReinforcement` is enabled.
 */
export function syncHook(claudeDir, script, options = {}) {
  const { promptReinforcement = true } = options;
  const activeEvents = new Set(["PreToolUse", "SessionStart"]);
  if (promptReinforcement) activeEvents.add("UserPromptSubmit");

  const filename = path.join(claudeDir, "settings.json");
  const { settings, before } = fs.existsSync(filename)
    ? readSettings(filename)
    : { settings: {}, before: Object.fromEntries(ALL_EVENTS.map((event) => [event, []])) };

  const retained = Object.fromEntries(
    ALL_EVENTS.map((event) => [event, before[event].filter((group) => !ownedGroup(group))]),
  );

  const unchanged = ALL_EVENTS.every((event) => {
    if (activeEvents.has(event)) {
      return retained[event].length + 1 === before[event].length
        && JSON.stringify(before[event].at(-1)) === JSON.stringify(hookEntry(script, event));
    }
    return retained[event].length === before[event].length;
  });

  const preserved = ALL_EVENTS.reduce((sum, event) => sum + retained[event].length, 0);
  if (unchanged) {
    return { installed: true, changed: false, preserved, events: [...activeEvents] };
  }

  writeSettings(filename, settings, retained, activeEvents, script);
  return { installed: true, changed: true, preserved, events: [...activeEvents] };
}

export function removeHook(claudeDir) {
  const filename = path.join(claudeDir, "settings.json");
  if (!fs.existsSync(filename)) return false;
  const { settings, before } = readSettings(filename);
  const retained = Object.fromEntries(
    ALL_EVENTS.map((event) => [event, before[event].filter((group) => !ownedGroup(group))]),
  );
  if (ALL_EVENTS.every((event) => retained[event].length === before[event].length)) {
    return false;
  }
  writeSettings(filename, settings, retained, new Set(), null);
  return true;
}
