import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildRuntimeModelMap, MAGPIE_3P_ID, publicCatalog, readCatalog, readDesktopModelAliases } from "../lib/catalog.js";
import { claude3pConfigDir, claudeConfigDir } from "../lib/paths.js";

function temporary(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "claude-router-catalog-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("catalog projects only model and label, never credentials or descriptions", () => {
  const result = publicCatalog({
    env: { ANTHROPIC_AUTH_TOKEN: "secret-token" },
    modelPicker: {
      options: [
        { model: "group/a[1m]", label: "Model A", description: "private-account@example.com via magpie", token: "secret-token" },
        { model: "provider/b", label: "Model B", description: "another-account via magpie" },
      ],
    },
  });
  assert.deepEqual(result, {
    ok: true,
    reason: "",
    models: [
      { model: "group/a[1m]", label: "Model A" },
      { model: "provider/b", label: "Model B" },
    ],
  });
  const serialized = JSON.stringify(result);
  assert.doesNotMatch(serialized, /secret-token|private-account|another-account|description|env/);
});

test("malformed, missing, or empty model picker is reported without data loss", (t) => {
  assert.equal(publicCatalog({}).reason, "picker-missing");
  assert.deepEqual(publicCatalog({ modelPicker: { options: [] } }), { ok: true, models: [], reason: "picker-empty" });
  const dir = temporary(t);
  assert.equal(readCatalog(dir).reason, "settings-missing");
  fs.writeFileSync(path.join(dir, "settings.json"), "{broken", "utf8");
  assert.equal(readCatalog(dir).reason, "settings-invalid");
  fs.writeFileSync(path.join(dir, "settings.json"), "null", "utf8");
  assert.equal(readCatalog(dir).reason, "settings-invalid");
});

test("custom model pickers are not treated as Magpie's catalog", (t) => {
  const dir = temporary(t);
  fs.writeFileSync(
    path.join(dir, "settings.json"),
    JSON.stringify({
      modelPicker: {
        options: [{ model: "custom/model", label: "Custom", description: "user-owned" }],
      },
    }),
  );
  assert.deepEqual(readCatalog(dir), { ok: false, models: [], reason: "picker-unmanaged" });
});

test("invalid and duplicate picker entries cannot create duplicate agents", () => {
  const result = publicCatalog({
    modelPicker: {
      options: [
        { model: "a/b", label: "First" },
        { model: "a/b", label: "Duplicate", description: "ignored" },
        { model: " padded " },
        { model: "line\nbreak" },
        { model: 42 },
        null,
        { model: "fallback" },
      ],
    },
  });
  assert.deepEqual(result.models, [
    { model: "a/b", label: "First" },
    { model: "fallback", label: "fallback" },
  ]);
});

test("CLAUDE_CONFIG_DIR takes precedence and Windows paths are resolved", (t) => {
  assert.equal(
    claudeConfigDir({ CLAUDE_CONFIG_DIR: "D:\\Claude Config" }, "C:\\Users\\Example"),
    path.win32.resolve("D:\\Claude Config"),
  );
  assert.equal(
    claudeConfigDir({}, "C:\\Users\\Example"),
    path.win32.resolve("C:\\Users\\Example", ".claude"),
  );
  const dir = temporary(t);
  const home = path.join(dir, "home");
  assert.equal(claudeConfigDir({}, home), path.join(home, ".claude"));
  assert.equal(
    claude3pConfigDir({ CLAUDE_3P_CONFIG_DIR: path.join(dir, "c3p") }, home, "win32"),
    path.resolve(path.join(dir, "c3p")),
  );
  assert.equal(
    claude3pConfigDir({ LOCALAPPDATA: "C:\\Users\\Example\\AppData\\Local" }, "C:\\Users\\Example", "win32"),
    path.resolve("C:\\Users\\Example\\AppData\\Local", "Claude-3p"),
  );
});

test("Claude Desktop 3P Magpie aliases map picker models cleanly without leaking gateway credentials", (t) => {
  const dir = temporary(t);
  const libDir = path.join(dir, "configLibrary");
  fs.mkdirSync(libDir, { recursive: true });
  fs.writeFileSync(
    path.join(libDir, "_meta.json"),
    JSON.stringify({
      appliedId: MAGPIE_3P_ID,
      entries: [{ id: MAGPIE_3P_ID, name: "magpie" }],
    }),
  );
  fs.writeFileSync(
    path.join(libDir, `${MAGPIE_3P_ID}.json`),
    JSON.stringify({
      inferenceGatewayApiKey: "super-secret-3p-key",
      inferenceGatewayBaseUrl: "http://127.0.0.1:9999",
      inferenceModels: [
        { labelOverride: "gp-deepseek-flagship · routing group", name: "mythos-magpie-5088251738", supports1m: true },
        { labelOverride: "gp-hy4 · routing group", name: "mythos-magpie-8508683550", supports1m: true },
        { labelOverride: "Duplicate Label", name: "mythos-magpie-1111111111", supports1m: true },
        { labelOverride: "Duplicate Label", name: "mythos-magpie-2222222222", supports1m: true },
      ],
    }),
  );

  const aliases = readDesktopModelAliases(dir);
  assert.equal(aliases.size, 2);
  assert.deepEqual(aliases.get("gp-deepseek-flagship · routing group"), {
    name: "mythos-magpie-5088251738",
    supports1m: true,
  });
  assert.equal(aliases.has("Duplicate Label"), false);

  const runtimeMap = buildRuntimeModelMap(
    [
      { model: "group/gp-deepseek-flagship[1m]", label: "gp-deepseek-flagship · routing group" },
      { model: "group/gp-hy4", label: "gp-hy4 · routing group" },
      { model: "provider/unmapped", label: "Unmapped" },
    ],
    aliases,
  );
  assert.equal(runtimeMap.get("group/gp-deepseek-flagship[1m]"), "mythos-magpie-5088251738[1m]");
  assert.equal(runtimeMap.get("group/gp-hy4"), "mythos-magpie-8508683550");
  assert.equal(runtimeMap.has("provider/unmapped"), false);

  // Switching appliedId away from Magpie disables 3P alias mapping cleanly
  fs.writeFileSync(
    path.join(libDir, "_meta.json"),
    JSON.stringify({
      appliedId: "00000000-0000-4000-8000-000000157210",
      entries: [{ id: "00000000-0000-4000-8000-000000157210", name: "CC Switch" }],
    }),
  );
  assert.equal(readDesktopModelAliases(dir).size, 0);
});
