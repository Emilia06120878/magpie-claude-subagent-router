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

/**
 * Resolve the Claude Desktop 3P data directory used by Magpie's Claude Desktop
 * integration (`configLibrary/`). Respects `CLAUDE_3P_CONFIG_DIR` when set.
 */
export function claude3pConfigDir(env = process.env, home = os.homedir(), platform = process.platform) {
  const configured = typeof env?.CLAUDE_3P_CONFIG_DIR === "string"
    ? env.CLAUDE_3P_CONFIG_DIR.trim()
    : "";
  if (configured) return path.resolve(configured);
  if (platform === "win32") {
    const localAppData = typeof env?.LOCALAPPDATA === "string" && env.LOCALAPPDATA.trim()
      ? env.LOCALAPPDATA.trim()
      : path.join(home, "AppData", "Local");
    return path.resolve(localAppData, "Claude-3p");
  }
  if (platform === "darwin") {
    return path.resolve(home, "Library", "Application Support", "Claude-3p");
  }
  const xdgConfig = typeof env?.XDG_CONFIG_HOME === "string" && env.XDG_CONFIG_HOME.trim()
    ? env.XDG_CONFIG_HOME.trim()
    : path.join(home, ".config");
  return path.resolve(xdgConfig, "Claude-3p");
}
