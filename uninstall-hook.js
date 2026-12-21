import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { removeHook } from "./lib/hook-config.js";
import { claudeConfigDir } from "./lib/paths.js";
import { routePath } from "./lib/routing.js";
import { syncAgents } from "./lib/sync.js";

// Standalone safe cleanup script for removing owned hooks, route state, and
// untouched generated subagent files without touching user-edited files.
if (!fs.existsSync(fileURLToPath(new URL("./lib/sync.js", import.meta.url)))) {
  throw new Error("Cleanup must run from the complete plugin installation directory.");
}

const claudeDir = claudeConfigDir();
const cleaned = syncAgents(
  claudeDir,
  { mode: "strict", promptReinforcement: false, models: [] },
  { models: [] },
);
const removed = removeHook(claudeDir);
fs.rmSync(routePath(claudeDir), { force: true });
console.log(JSON.stringify({
  removed,
  routeCleared: true,
  agentsRemoved: cleaned.removed,
}));
