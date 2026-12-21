import os from "node:os";
import path from "node:path";

/**
 * Resolve the Claude Code configuration directory.
 * Respects `CLAUDE_CONFIG_DIR` when set; otherwise defaults to `~/.claude`.
 */
export function claudeConfigDir(env = process.env, home = os.homedir()) {
  const configured = typeof env?.CLAUDE_CONFIG_DIR === "string"
    ? env.CLAUDE_CONFIG_DIR.trim()
    : "";
  return path.resolve(configured || path.join(home, ".claude"));
}
