import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { runPlugin } from "../index.js";
import { HOOK_FLAG } from "../lib/hook-config.js";
import { MAGPIE_3P_ID } from "../lib/catalog.js";
import { agentName } from "../lib/agents.js";

function sandbox(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "claude-router-plugin-"));
  const claude = path.join(root, "claude");
  const page = path.join(root, "page");
  fs.mkdirSync(claude, { recursive: true });
  fs.mkdirSync(page, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return { root, claude, page };
}

function snapshot(page, name) {
  const content = fs.readFileSync(path.join(page, `${name}.js`), "utf8");
  return JSON.parse(content.slice(content.indexOf("= ") + 2, content.lastIndexOf(";")));
}

test("host end-to-end sync uses CLAUDE_CONFIG_DIR, emits safe snapshots, and toggles UserPromptSubmit", async (t) => {
  const { claude, page } = sandbox(t);
  fs.writeFileSync(
    path.join(claude, "settings.json"),
    JSON.stringify({
      env: { TOKEN: "unit-test-only-credential" },
      modelPicker: {
        options: [
          { model: "provider/a", label: "A", description: "private-account via magpie" },
          { model: "provider/b", label: "B", description: "another-account via magpie" },
        ],
      },
    }),
  );

  await runPlugin(
    {},
    {
      mode: "strict",
      promptReinforcement: true,
      models: [
        { model: "provider/a", roles: ["fast"], note: "Fast edits" },
        { model: "provider/b", roles: ["reasoning", "review"] },
      ],
    },
    { CLAUDE_CONFIG_DIR: claude },
    page,
  );

  const status = snapshot(page, "status");
  assert.equal(status.hook.ok, true);
  assert.deepEqual(status.hook.events.sort(), ["PreToolUse", "SessionStart", "UserPromptSubmit"]);
  assert.deepEqual(snapshot(page, "catalog"), {
    models: [
      { model: "provider/a", label: "A" },
      { model: "provider/b", label: "B" },
    ],
  });
  assert.equal(status.sync.agents.length, 2);
  assert.equal(fs.readdirSync(path.join(claude, "agents")).filter((name) => name.endsWith(".md")).length, 2);

  for (const name of ["catalog.js", "status.js"]) {
    const content = fs.readFileSync(path.join(page, name), "utf8");
    assert.doesNotMatch(content, /unit-test-only-credential|private-account|another-account|"env"/);
  }

  // Clearing the pool removes generated agents and disables UserPromptSubmit overhead
  await runPlugin({}, { models: [] }, { CLAUDE_CONFIG_DIR: claude }, page);
  assert.equal(fs.readdirSync(path.join(claude, "agents")).filter((name) => name.endsWith(".md")).length, 0);
  const emptyStatus = snapshot(page, "status");
  assert.deepEqual(emptyStatus.hook.events.sort(), ["PreToolUse", "SessionStart"]);
});

test("a clean source copy installed in an arbitrary folder registers all hooks cleanly", async (t) => {
  const { root, claude } = sandbox(t);
  const source = fileURLToPath(new URL("..", import.meta.url));
  const installed = path.join(root, "custom-install-folder");
  fs.mkdirSync(installed, { recursive: true });
  fs.cpSync(source, installed, {
    recursive: true,
    filter: (file) =>
      !file.includes(`${path.sep}.git${path.sep}`)
      && !file.includes(`${path.sep}test${path.sep}`)
      && !file.endsWith(`${path.sep}page${path.sep}catalog.js`)
      && !file.endsWith(`${path.sep}page${path.sep}status.js`),
  });
  fs.writeFileSync(
    path.join(claude, "settings.json"),
    JSON.stringify({
      modelPicker: { options: [{ model: "provider/fresh", label: "Fresh", description: "via magpie" }] },
    }),
  );

  const { runPlugin: installPlugin } = await import(new URL("index.js", pathToFileURL(installed + path.sep)));
  await installPlugin(
    {},
    { mode: "strict", promptReinforcement: true, models: [{ model: "provider/fresh", roles: ["general"] }] },
    { CLAUDE_CONFIG_DIR: claude },
    path.join(installed, "page"),
  );

  const settings = JSON.parse(fs.readFileSync(path.join(claude, "settings.json"), "utf8"));
  for (const event of ["PreToolUse", "SessionStart", "UserPromptSubmit"]) {
    assert.equal(settings.hooks[event].length, 1);
    assert.equal(
      settings.hooks[event][0].hooks[0].command,
      `node "${path.join(installed, "hook.js")}" ${HOOK_FLAG}`,
    );
  }
  assert.equal(fs.readdirSync(path.join(claude, "agents")).filter((name) => name.endsWith(".md")).length, 1);
});

test("the npm release archive contains all required runtime files", async (t) => {
  const { root } = sandbox(t);
  const source = fileURLToPath(new URL("..", import.meta.url));
  const npmCache = path.join(root, "npm-cache");
  const npmArgs = ["pack", "--silent", "--cache", npmCache, "--pack-destination", root];
  const archive = (process.platform === "win32"
    ? execFileSync("cmd.exe", ["/d", "/s", "/c", "npm", ...npmArgs], { cwd: source, encoding: "utf8" })
    : execFileSync("npm", npmArgs, { cwd: source, encoding: "utf8" })
  ).trim();
  execFileSync("tar", ["-xzf", archive, "-C", "."], { cwd: root });
  const { runPlugin: installPlugin } = await import(pathToFileURL(path.join(root, "package", "index.js")));
  assert.equal(typeof installPlugin, "function");
  for (const file of ["hook.js", "uninstall-hook.js", "page/index.html", "lib/sync.js", "lib/prompts.js"]) {
    assert.equal(fs.existsSync(path.join(root, "package", file)), true, file);
  }
});

test("a hook installation failure is reported without discarding agent sync", async (t) => {
  const { claude, page } = sandbox(t);
  fs.writeFileSync(
    path.join(claude, "settings.json"),
    JSON.stringify({
      modelPicker: { options: [{ model: "a/b", label: "A", description: "via magpie" }] },
      hooks: { PreToolUse: "invalid" },
    }),
  );
  await runPlugin({}, { models: [{ model: "a/b", roles: [] }] }, { CLAUDE_CONFIG_DIR: claude }, page);
  const status = snapshot(page, "status");
  assert.equal(status.hook.ok, false);
  assert.equal(status.hook.reason, "settings-unwritable");
  assert.equal(status.sync.agents.length, 1);
});

test("unavailable catalog preserves configured agents; empty pool still cleans up", async (t) => {
  const { claude, page } = sandbox(t);
  fs.writeFileSync(
    path.join(claude, "settings.json"),
    JSON.stringify({ modelPicker: { options: [{ model: "a/b", label: "A", description: "via magpie" }] } }),
  );
  await runPlugin({}, { models: [{ model: "a/b", roles: [] }] }, { CLAUDE_CONFIG_DIR: claude }, page);
  const before = fs.readdirSync(path.join(claude, "agents")).filter((name) => name.endsWith(".md"));

  fs.writeFileSync(path.join(claude, "settings.json"), "{broken");
  await runPlugin({}, { models: [{ model: "a/b", roles: [] }] }, { CLAUDE_CONFIG_DIR: claude }, page);
  assert.equal(snapshot(page, "status").catalog.ok, false);
  assert.deepEqual(fs.readdirSync(path.join(claude, "agents")).filter((name) => name.endsWith(".md")), before);

  await runPlugin({}, { models: [] }, { CLAUDE_CONFIG_DIR: claude, CLAUDE_3P_CONFIG_DIR: path.join(claude, "none") }, page);
  assert.equal(fs.readdirSync(path.join(claude, "agents")).filter((name) => name.endsWith(".md")).length, 0);
});

test("host maps Claude Desktop 3P Magpie aliases into agent frontmatter without leaking 3P secrets", async (t) => {
  const { root, claude, page } = sandbox(t);
  const c3p = path.join(root, "claude-3p");
  const libDir = path.join(c3p, "configLibrary");
  fs.mkdirSync(libDir, { recursive: true });
  fs.writeFileSync(
    path.join(libDir, "_meta.json"),
    JSON.stringify({ appliedId: MAGPIE_3P_ID, entries: [{ id: MAGPIE_3P_ID, name: "magpie" }] }),
  );
  fs.writeFileSync(
    path.join(libDir, `${MAGPIE_3P_ID}.json`),
    JSON.stringify({
      inferenceGatewayApiKey: "secret-3p-token-never-export",
      inferenceModels: [
        { labelOverride: "gp-deepseek-flagship · routing group", name: "mythos-magpie-5088251738", supports1m: true },
      ],
    }),
  );
  fs.writeFileSync(
    path.join(claude, "settings.json"),
    JSON.stringify({
      modelPicker: {
        options: [
          {
            model: "group/gp-deepseek-flagship[1m]",
            label: "gp-deepseek-flagship · routing group",
            description: "via magpie",
          },
        ],
      },
    }),
  );

  await runPlugin(
    {},
    { mode: "strict", models: [{ model: "group/gp-deepseek-flagship[1m]", roles: ["fast"] }] },
    { CLAUDE_CONFIG_DIR: claude, CLAUDE_3P_CONFIG_DIR: c3p },
    page,
  );

  const md = fs.readFileSync(
    path.join(claude, "agents", `${agentName("group/gp-deepseek-flagship[1m]")}.md`),
    "utf8",
  );
  assert.match(md, /model: "mythos-magpie-5088251738\[1m\]"/);
  assert.match(md, /group\/gp-deepseek-flagship\[1m\]/);

  const status = snapshot(page, "status");
  assert.equal(status.desktop3p.active, true);
  assert.equal(status.desktop3p.mapped, 1);
  for (const name of ["catalog.js", "status.js"]) {
    const raw = fs.readFileSync(path.join(page, name), "utf8");
    assert.doesNotMatch(raw, /secret-3p-token-never-export/);
  }
});
