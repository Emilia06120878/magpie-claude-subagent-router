import fs from "node:fs";
import { claudeConfigDir } from "./lib/paths.js";
import { readRoute, routingDecision, sessionGuidance, turnReminder } from "./lib/routing.js";

// Lightweight, zero-network Claude Code hook entrypoint.
// Fails open (exit 0 with empty stdout) on any malformed input or missing state.
try {
  const raw = fs.readFileSync(0, "utf8");
  if (raw.trim()) {
    const input = JSON.parse(raw);
    const event = input?.hook_event_name;
    const claudeDir = claudeConfigDir();

    if (event === "SessionStart") {
      const guidance = sessionGuidance(readRoute(claudeDir));
      if (guidance) process.stdout.write(JSON.stringify(guidance));
    } else if (event === "UserPromptSubmit") {
      const reminder = turnReminder(readRoute(claudeDir));
      if (reminder) process.stdout.write(JSON.stringify(reminder));
    } else if (["Agent", "Task"].includes(input?.tool_name)) {
      const decision = routingDecision(input.tool_input, readRoute(claudeDir));
      if (decision) process.stdout.write(JSON.stringify(decision));
    }
  }
} catch {
  // Fail open: native Claude Code behavior is safer than blocking on bad state.
}
