import test from "node:test";
import assert from "node:assert/strict";
import { agentDescription, agentDocument, agentName } from "../lib/agents.js";
import { MAX_NOTE_LENGTH, normalizeOptions, ROLE_IDS } from "../lib/config.js";

const namePattern = /^[a-z0-9][a-z0-9-]{0,48}[a-z0-9]$/;

test("configuration normalizes models, roles, notes, routing mode, and promptReinforcement", () => {
  const options = normalizeOptions({
    mode: "strict",
    promptReinforcement: false,
    models: [
      { model: "group/reasoning", roles: ["review", "reasoning", "review", "unknown"], note: "  Deep\n\tanalysis  " },
      { model: "vendor/model[1m]", roles: ["fast"], note: "   " },
    ],
  });
  assert.deepEqual(options, {
    version: 1,
    mode: "strict",
    promptReinforcement: false,
    models: [
      { model: "group/reasoning", roles: ["reasoning", "review"], note: "Deep analysis" },
      { model: "vendor/model[1m]", roles: ["fast"] },
    ],
  });
  assert.equal(ROLE_IDS.length, 6);
});

test("no roles means no responsibility preference and generated body forbids haiku/opus/sonnet", () => {
  const document = agentDocument("provider/model", []);
  assert.match(document, /No fixed responsibility preference/);
  assert.match(document, /model: "provider\/model"/);
  assert.match(document, /haiku/);
  assert.match(document, /opus/);
  assert.match(document, /sonnet/);
});

test("custom note is included in description and body, and clamped safely", () => {
  const longNote = "x".repeat(MAX_NOTE_LENGTH + 40);
  const options = normalizeOptions({ models: [{ model: "provider/a", roles: ["fast"], note: longNote }] });
  assert.equal(options.models[0].note.length, MAX_NOTE_LENGTH);

  const document = agentDocument("provider/a", ["fast"], "Best for frontend CSS");
  assert.match(document, /Best for frontend CSS/);
});

test("model IDs retain suffixes and YAML scalars are safely quoted", () => {
  const id = 'provider/a:b[1m]:high # "quoted"';
  const document = agentDocument(id, ["implementation"]);
  assert.match(document, new RegExp(`model: ${JSON.stringify(id).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  assert.ok(document.startsWith("---\n"));
  assert.equal(document.split("\n---\n").length, 2);
});

test("agent names are stable, legal, collision-resistant, and path safe", () => {
  const first = agentName("Group/Model[1m]");
  const second = agentName("group-model-1m");
  assert.match(first, namePattern);
  assert.match(second, namePattern);
  assert.equal(first, agentName("Group/Model[1m]"));
  assert.notEqual(first, second);
  assert.ok(agentName("x".repeat(200)).length <= 50);
  assert.ok(agentName("模型").startsWith("router-model-"));
  assert.doesNotMatch(first, /[\\/]/);
});

test("bilingual descriptions expose model and every selected role", () => {
  const description = agentDescription("provider/model", ["fast", "review"], "Quick audits");
  assert.match(description, /provider\/model/);
  assert.match(description, /Fast execution, Code review/);
  assert.match(description, /快速执行、代码审查/);
  assert.match(description, /Quick audits/);
  assert.match(description, /并行/);
});

test("bilingual descriptions stay within the 1000 character compatibility limit", () => {
  const description = agentDescription("x".repeat(200), ROLE_IDS, "n".repeat(MAX_NOTE_LENGTH));
  assert.ok(description.length <= 1000, String(description.length));
  for (const label of [
    "Fast execution",
    "Complex reasoning",
    "Code implementation",
    "Code review",
    "Exploration & research",
    "General tasks",
  ]) {
    assert.match(description, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
});

test("invalid configuration is normalized safely without throwing", () => {
  assert.deepEqual(normalizeOptions(null), {
    version: 1,
    mode: "strict",
    promptReinforcement: true,
    models: [],
  });
  assert.deepEqual(
    normalizeOptions({
      mode: "prefer",
      promptReinforcement: "yes",
      models: [null, "", " padded ", { model: "ok", roles: "fast" }],
    }),
    {
      version: 1,
      mode: "prefer",
      promptReinforcement: true,
      models: [{ model: "ok", roles: [] }],
    },
  );
  assert.equal(normalizeOptions({ mode: "invalid" }).mode, "strict");
});
