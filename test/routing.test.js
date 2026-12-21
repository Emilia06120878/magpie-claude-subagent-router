import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readRoute, routePath, routingDecision, sessionGuidance, turnReminder } from "../lib/routing.js";
import { syncAgents } from "../lib/sync.js";
import { agentName } from "../lib/agents.js";
import { syncHook, removeHook, hookEntry, HOOK_MARKER } from "../lib/hook-config.js";
import { normalizeOptions } from "../lib/config.js";

function sandbox(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "claude-router-routing-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function activeRoute(t, overrides = {}) {
  const dir = sandbox(t);
  const config = normalizeOptions({
    mode: "strict",
    promptReinforcement: true,
    models: [
      { model: "provider/fast", roles: ["fast"], note: "Low-latency helper" },
      { model: "group/reasoning[1m]", roles: ["reasoning", "review"] },
    ],
    ...overrides,
  });
  syncAgents(dir, config, { models: config.models });
  return { dir, config, route: readRoute(dir) };
}

test("SessionStart and UserPromptSubmit prompts explicitly forbid haiku/opus/sonnet and enforce pool-only dispatch", (t) => {
  const { route } = activeRoute(t);

  const session = sessionGuidance(route);
  assert.equal(session.hookSpecificOutput.hookEventName, "SessionStart");
  const ctx = session.hookSpecificOutput.additionalContext;
  assert.match(ctx, /<subagent-pool-policy mode="strict"/);
  assert.match(ctx, /POOL-ONLY DISPATCH/);
  assert.match(ctx, /haiku/i);
  assert.match(ctx, /opus/i);
  assert.match(ctx, /sonnet/i);
  assert.match(ctx, /禁止派遣 haiku、opus、sonnet/);
  assert.match(ctx, /Low-latency helper/);
  assert.ok(ctx.includes(agentName("provider/fast")));
  assert.ok(ctx.includes(agentName("group/reasoning[1m]")));

  const turn = turnReminder(route);
  assert.equal(turn.hookSpecificOutput.hookEventName, "UserPromptSubmit");
  assert.match(turn.hookSpecificOutput.additionalContext, /ONLY dispatch subagents from the active pool/);
  assert.match(turn.hookSpecificOutput.additionalContext, /haiku/);
  assert.match(turn.hookSpecificOutput.additionalContext, /opus/);
  assert.match(turn.hookSpecificOutput.additionalContext, /sonnet/);

  assert.equal(turnReminder({ ...route, promptReinforcement: false }), null);
  assert.equal(turnReminder({ ...route, agents: [] }), null);
  assert.equal(sessionGuidance({ ...route, agents: [] }), null);
});

test("strict routing intercepts omitted, general-purpose, and non-pool named agents with recommended matches", (t) => {
  const { route } = activeRoute(t);

  for (const toolInput of [{ prompt: "work" }, { prompt: "work", subagent_type: "general-purpose" }]) {
    const result = routingDecision(toolInput, route);
    assert.equal(result.hookSpecificOutput.permissionDecision, "deny");
    assert.match(result.hookSpecificOutput.permissionDecisionReason, /provider\/fast/);
    assert.match(result.hookSpecificOutput.permissionDecisionReason, /group\/reasoning\[1m\]/);
    assert.match(result.hookSpecificOutput.permissionDecisionReason, /haiku.*opus.*sonnet/i);
  }

  for (const name of ["Explore", "Plan", "oh-my-claudecode:planner", "oh-my-claudecode:code-reviewer", "security-auditor"]) {
    const result = routingDecision({ subagent_type: name }, route);
    assert.equal(result.hookSpecificOutput.permissionDecision, "deny", name);
    assert.match(result.hookSpecificOutput.permissionDecisionReason, /Strict pool-only mode/);
    assert.match(result.hookSpecificOutput.permissionDecisionReason, /\[Recommended\]/);
  }

  // Valid pool subagent without model override is allowed
  assert.equal(routingDecision({ subagent_type: agentName("provider/fast") }, route), null);
  // Valid pool subagent with exact matching model is allowed
  assert.equal(routingDecision({ subagent_type: agentName("provider/fast"), model: "provider/fast" }, route), null);
});

test("haiku, opus, sonnet, and non-pool model parameters are ALWAYS blocked in both strict and prefer modes", (t) => {
  const { route } = activeRoute(t);
  const prefer = { ...route, mode: "prefer" };
  const poolAgent = agentName("provider/fast");

  const forbiddenModels = [
    "haiku",
    "opus",
    "sonnet",
    "fable",
    "claude-haiku",
    "claude-opus",
    "claude-sonnet",
    "claude-fable",
    "claude-haiku-4-5",
    "claude-opus-4-6",
    "claude-sonnet-4-6",
    "claude-fable-5-2",
    "claude-3-5-haiku-latest",
    "default",
    "fast",
    "unlisted/other-model",
  ];

  for (const model of forbiddenModels) {
    for (const toolInput of [
      { model },
      { subagent_type: "general-purpose", model },
      { subagent_type: poolAgent, model },
      { subagent_type: "custom-agent", model },
    ]) {
      const strictRes = routingDecision(toolInput, route);
      assert.equal(strictRes?.hookSpecificOutput?.permissionDecision, "deny", `strict ${JSON.stringify(toolInput)}`);

      const preferRes = routingDecision(toolInput, prefer);
      assert.equal(preferRes?.hookSpecificOutput?.permissionDecision, "deny", `prefer ${JSON.stringify(toolInput)}`);
    }
  }

  // Passing `inherit` or a different pool model onto a `router-*` agent is also blocked
  assert.equal(routingDecision({ subagent_type: poolAgent, model: "inherit" }, route).hookSpecificOutput.permissionDecision, "deny");
  assert.equal(routingDecision({ subagent_type: poolAgent, model: "group/reasoning[1m]" }, route).hookSpecificOutput.permissionDecision, "deny");
});

test("prefer mode allows explicit general-purpose and custom agents without forbidden model; invalid state fails open", (t) => {
  const { dir, route } = activeRoute(t);
  const prefer = { ...route, mode: "prefer" };

  assert.equal(routingDecision({ subagent_type: "general-purpose" }, prefer), null);
  assert.equal(routingDecision({ subagent_type: "custom-agent" }, prefer), null);
  assert.equal(routingDecision({ subagent_type: "oh-my-claudecode:executor" }, prefer), null);
  assert.equal(routingDecision({}, prefer).hookSpecificOutput.permissionDecision, "deny");

  assert.equal(routingDecision({}, { ...route, agents: [] }), null);
  assert.equal(routingDecision({}, null), null);

  fs.writeFileSync(routePath(dir), "broken");
  assert.equal(readRoute(dir), null);
  fs.writeFileSync(routePath(dir), JSON.stringify({ version: 1, mode: "strict", agents: [{ name: "../bad" }] }));
  assert.equal(readRoute(dir), null);
});

test("route contains only successfully generated agents", (t) => {
  const { dir, config } = activeRoute(t);
  const filename = path.join(dir, "agents", `${agentName("provider/fast")}.md`);
  fs.appendFileSync(filename, "user edit\n");
  syncAgents(dir, config, { models: config.models });
  assert.deepEqual(readRoute(dir).agents.map((row) => row.model), ["group/reasoning[1m]"]);
  syncAgents(dir, normalizeOptions({ models: [] }), { models: [] });
  assert.deepEqual(readRoute(dir).agents, []);
});

test("hook management works from ANY install folder, upgrades legacy hooks, and toggles UserPromptSubmit", (t) => {
  const dir = sandbox(t);
  const settings = path.join(dir, "settings.json");
  const original = {
    model: "unchanged",
    modelPicker: { options: [] },
    hooks: {
      PreToolUse: [
        { matcher: "Bash", hooks: [{ type: "command", command: "user-hook" }] },
        // Legacy v0.2.x hook format should be replaced cleanly
        { matcher: "Agent|Task", hooks: [{ type: "command", command: `node "C:\\old\\${HOOK_MARKER}\\hook.js"`, timeout: 5 }] },
      ],
      SessionStart: [{ hooks: [{ type: "command", command: "keep-session" }] }],
    },
  };
  fs.writeFileSync(settings, JSON.stringify(original));

  // Arbitrary directory name WITHOUT `magpie-claude-subagent-router` in path!
  const script = path.join(dir, "custom dir", "my-router-copy", "hook.js");
  assert.equal(syncHook(dir, script, { promptReinforcement: true }).changed, true);
  assert.equal(syncHook(dir, script, { promptReinforcement: true }).changed, false);

  let installed = JSON.parse(fs.readFileSync(settings, "utf8"));
  assert.equal(installed.model, "unchanged");
  assert.equal(installed.hooks.PreToolUse.length, 2);
  assert.equal(installed.hooks.SessionStart.length, 2);
  assert.equal(installed.hooks.UserPromptSubmit.length, 1);
  assert.deepEqual(installed.hooks.PreToolUse[1], hookEntry(script, "PreToolUse"));
  assert.deepEqual(installed.hooks.SessionStart[1], hookEntry(script, "SessionStart"));
  assert.deepEqual(installed.hooks.UserPromptSubmit[0], hookEntry(script, "UserPromptSubmit"));

  // Disabling promptReinforcement removes UserPromptSubmit cleanly
  assert.equal(syncHook(dir, script, { promptReinforcement: false }).changed, true);
  installed = JSON.parse(fs.readFileSync(settings, "utf8"));
  assert.equal(installed.hooks.UserPromptSubmit, undefined);
  assert.equal(installed.hooks.PreToolUse.length, 2);

  // Full removal restores user-only hooks
  assert.equal(removeHook(dir), true);
  assert.equal(removeHook(dir), false);
  const afterRemove = JSON.parse(fs.readFileSync(settings, "utf8"));
  assert.equal(afterRemove.hooks.PreToolUse.length, 1);
  assert.equal(afterRemove.hooks.PreToolUse[0].matcher, "Bash");
  assert.equal(afterRemove.hooks.SessionStart.length, 1);
  assert.equal(afterRemove.hooks.UserPromptSubmit, undefined);
});

test("invalid settings are never replaced during hook installation or removal", (t) => {
  const dir = sandbox(t);
  const filename = path.join(dir, "settings.json");
  fs.writeFileSync(filename, "broken");
  assert.throws(() => syncHook(dir, path.join(dir, "hook.js")));
  assert.throws(() => removeHook(dir));
  assert.equal(fs.readFileSync(filename, "utf8"), "broken");
  fs.writeFileSync(filename, JSON.stringify({ hooks: { PreToolUse: "invalid" } }));
  assert.throws(() => syncHook(dir, path.join(dir, "hook.js")));
});

test("manual cleanup removes owned hooks and untouched agents while preserving user files", (t) => {
  const { dir } = activeRoute(t);
  const settings = path.join(dir, "settings.json");
  const script = path.join(dir, "arbitrary-folder", "hook.js");
  fs.writeFileSync(
    settings,
    JSON.stringify({
      model: "unchanged",
      hooks: {
        PreToolUse: [
          hookEntry(script, "PreToolUse"),
          { matcher: "Bash", hooks: [{ type: "command", command: "user-hook" }] },
        ],
        SessionStart: [hookEntry(script, "SessionStart")],
        UserPromptSubmit: [hookEntry(script, "UserPromptSubmit")],
      },
    }),
  );

  const agents = path.join(dir, "agents");
  const generated = fs.readdirSync(agents).filter((name) => name.endsWith(".md"));
  fs.appendFileSync(path.join(agents, generated[0]), "\nUser notes.\n");
  fs.writeFileSync(path.join(agents, "personal.md"), "unrelated agent");

  const cleanup = spawnSync(process.execPath, [fileURLToPath(new URL("../uninstall-hook.js", import.meta.url))], {
    encoding: "utf8",
    env: { ...process.env, CLAUDE_CONFIG_DIR: dir },
  });
  assert.equal(cleanup.status, 0, cleanup.stderr);
  const result = JSON.parse(cleanup.stdout);
  assert.equal(result.removed, true);
  assert.equal(result.routeCleared, true);
  assert.equal(result.agentsRemoved, 1);
  assert.equal(fs.existsSync(routePath(dir)), false);
  assert.equal(fs.existsSync(path.join(agents, generated[0])), true);
  assert.equal(fs.readFileSync(path.join(agents, "personal.md"), "utf8"), "unrelated agent");

  const remaining = JSON.parse(fs.readFileSync(settings, "utf8"));
  assert.equal(remaining.hooks.PreToolUse.length, 1);
  assert.equal(remaining.hooks.SessionStart, undefined);
  assert.equal(remaining.hooks.UserPromptSubmit, undefined);
});

test("real Node hook process handles SessionStart, UserPromptSubmit, PreToolUse, and fails open", (t) => {
  const { dir, route } = activeRoute(t);
  const hook = fileURLToPath(new URL("../hook.js", import.meta.url));
  const run = (input) =>
    spawnSync(process.execPath, [hook, "--magpie-subagent-router"], {
      input: JSON.stringify(input),
      encoding: "utf8",
      env: { ...process.env, CLAUDE_CONFIG_DIR: dir },
    });

  // SessionStart
  const startup = run({ hook_event_name: "SessionStart" });
  assert.equal(startup.status, 0, startup.stderr);
  const guidance = JSON.parse(startup.stdout).hookSpecificOutput;
  assert.equal(guidance.hookEventName, "SessionStart");
  assert.match(guidance.additionalContext, /haiku/);
  assert.match(guidance.additionalContext, /opus/);

  // UserPromptSubmit
  const promptTurn = run({ hook_event_name: "UserPromptSubmit" });
  assert.equal(promptTurn.status, 0, promptTurn.stderr);
  const reminder = JSON.parse(promptTurn.stdout).hookSpecificOutput;
  assert.equal(reminder.hookEventName, "UserPromptSubmit");
  assert.match(reminder.additionalContext, /ONLY dispatch subagents from the active pool/);

  // PreToolUse blocks haiku/opus and non-pool agents
  for (const tool_name of ["Agent", "Task"]) {
    const res = run({ tool_name, tool_input: { prompt: "x", model: "haiku" } });
    assert.equal(res.status, 0, res.stderr);
    assert.equal(JSON.parse(res.stdout).hookSpecificOutput.permissionDecision, "deny");
  }

  // Unrelated tools pass through
  assert.equal(run({ tool_name: "Bash", tool_input: {} }).stdout, "");

  // Empty pool fails open across all events
  fs.writeFileSync(routePath(dir), JSON.stringify({ ...route, agents: [] }));
  assert.equal(run({ hook_event_name: "SessionStart" }).stdout, "");
  assert.equal(run({ hook_event_name: "UserPromptSubmit" }).stdout, "");
  assert.equal(run({ tool_name: "Agent", tool_input: { model: "haiku" } }).stdout, "");

  // Corrupt route fails open
  fs.writeFileSync(routePath(dir), "broken");
  assert.equal(run({ hook_event_name: "SessionStart" }).stdout, "");
  assert.equal(run({ tool_name: "Agent", tool_input: {} }).stdout, "");
});
