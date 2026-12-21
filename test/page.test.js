import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { makePage } from "./dom.js";

const ids = [
  "title", "eyebrow-badge", "subtitle", "router-status", "router-status-text",
  "preview-prompt-btn", "refresh-btn", "lang-toggle",
  "selected-count", "selected-label", "agent-count", "agent-label",
  "catalog-count", "catalog-label", "coverage-count", "coverage-label", "coverage-bar",
  "routing-mode-kicker", "routing-mode", "routing-mode-label", "routing-mode-help",
  "mode-strict", "mode-prefer",
  "reinforce-kicker", "reinforce-label", "reinforce-help", "prompt-reinforcement",
  "pool-kicker", "pool-title", "pool-count", "auto-tag-btn",
  "search-label", "search", "filter-all", "filter-selected", "provider-chips",
  "notice", "models", "empty", "empty-title", "empty-text", "empty-reset",
  "coverage-title", "coverage-help", "coverage-fraction", "coverage-list",
  "guardrails-title", "guardrails-badge", "guardrails-list",
  "workflow-kicker", "workflow-title", "workflow-list",
  "help", "save-status", "clear", "reset", "apply",
  "prompt-modal", "modal-kicker", "modal-title", "modal-close",
  "tab-session", "tab-turn", "tab-denial", "modal-desc", "modal-code", "modal-meta", "modal-copy",
];
const source = fs.readFileSync(new URL("../page/app.js", import.meta.url), "utf8");

async function setup(t, lang = "zh", initialStatus = null, initialOptions = null) {
  const { document, elements } = makePage(ids);
  let currentStatus = initialStatus || {
    revision: 1,
    catalog: { ok: true },
    hook: { ok: true },
    sync: { ok: true, agents: [] },
  };
  const writes = [];
  const themes = [];

  const context = {
    document,
    console,
    setTimeout,
    clearTimeout,
    __CLAUDE_SUBAGENT_ROUTER_CATALOG__: {
      models: [
        { model: "openai/gpt-5-mini", label: "GPT-5 Mini" },
        { model: "group/deepseek-r1[1m]", label: "DeepSeek R1 1M" },
        { model: "google/gemini-2.5-pro", label: "Gemini 2.5 Pro" },
      ],
    },
    get __CLAUDE_SUBAGENT_ROUTER_STATUS__() {
      return currentStatus;
    },
    get globalThis() {
      return this;
    },
    magpie: {
      ready: Promise.resolve(),
      theme: { lang },
      onTheme: (fn) => themes.push(fn),
      onAction: () => {},
      onVisibility: () => {},
      options: {
        get: async () => initialOptions || ({ version: 1, mode: "strict", promptReinforcement: true, models: [] }),
        set: async (options) => {
          writes.push(options);
          currentStatus = {
            revision: currentStatus.revision + 1,
            catalog: { ok: true },
            hook: { ok: true },
            sync: {
              ok: true,
              agents: options.models.map((row) => ({ name: `router-mock-${row.model.length}`, ...row })),
            },
          };
          return options;
        },
      },
    },
  };

  const originalAppend = document.head.append.bind(document.head);
  document.head.append = (...children) => {
    originalAppend(...children);
    for (const child of children) {
      if (child.tagName === "SCRIPT") setTimeout(() => child.onload?.(), 0);
    }
  };

  const globals = { ...context };
  Object.defineProperty(globals, "__CLAUDE_SUBAGENT_ROUTER_STATUS__", { get: () => currentStatus });
  const vmContext = vm.createContext(globals);
  vm.runInContext(source, vmContext, { filename: "page/app.js" });
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(elements.get("notice").hidden, true, elements.get("notice").textContent);
  t.after(() => {});
  return { context, elements, writes, themes };
}

const modelChecks = (elements) => elements.get("models").queryAll((el) => el.className === "model-check");
const roleChecks = (elements) => elements.get("models").queryAll((el) => el.tagName === "INPUT" && !el.className);
const noteInputs = (elements) => elements.get("models").queryAll((el) => el.className === "model-note");

async function waitApplyDone(elements) {
  await new Promise((resolve) => {
    const poll = () => (elements.get("apply").disabled ? setTimeout(poll, 20) : resolve());
    poll();
  });
}

test("Chinese UI supports multi-model selection, roles, custom notes, and apply", async (t) => {
  const { elements, writes } = await setup(t);
  assert.equal(elements.get("title").textContent, "Claude 子代理路由");

  modelChecks(elements)[0].checked = true;
  modelChecks(elements)[0].dispatch("change");

  modelChecks(elements)[1].checked = true;
  modelChecks(elements)[1].dispatch("change");

  roleChecks(elements)[0].checked = true;
  roleChecks(elements)[0].dispatch("change");
  roleChecks(elements)[2].checked = true;
  roleChecks(elements)[2].dispatch("change");

  noteInputs(elements)[0].value = "Best for quick edits";
  noteInputs(elements)[0].dispatch("input");

  assert.equal(elements.get("selected-count").textContent, "2");
  elements.get("apply").click();
  await waitApplyDone(elements);

  assert.deepEqual(JSON.parse(JSON.stringify(writes)), [
    {
      version: 1,
      mode: "strict",
      promptReinforcement: true,
      models: [
        { model: "openai/gpt-5-mini", roles: ["fast", "implementation"], note: "Best for quick edits" },
        { model: "group/deepseek-r1[1m]", roles: [] },
      ],
    },
  ]);
  assert.match(elements.get("save-status").textContent, /配置已应用/);
  assert.equal(elements.get("coverage-count").textContent, "2");
  assert.equal(elements.get("agent-count").textContent, "2");
});

test("prompt preview modal renders SessionStart, Per-Turn, and Denial forbidding haiku/opus/sonnet", async (t) => {
  const { elements } = await setup(t);
  modelChecks(elements)[0].checked = true;
  modelChecks(elements)[0].dispatch("change");

  elements.get("preview-prompt-btn").click();
  assert.equal(elements.get("prompt-modal").hidden, false);
  const sessionText = elements.get("modal-code").textContent;
  assert.match(sessionText, /<subagent-pool-policy mode="strict"/);
  assert.match(sessionText, /haiku/);
  assert.match(sessionText, /opus/);
  assert.match(sessionText, /openai\/gpt-5-mini/);

  elements.get("tab-turn").click();
  assert.match(elements.get("modal-code").textContent, /\[Subagent Pool Policy\]/);

  elements.get("tab-denial").click();
  assert.match(elements.get("modal-code").textContent, /Blocked non-pool model "haiku"/);

  elements.get("modal-close").click();
  assert.equal(elements.get("prompt-modal").hidden, true);
});

test("auto-suggest roles tags selected untagged models intelligently", async (t) => {
  const { elements } = await setup(t);
  modelChecks(elements)[0].checked = true;
  modelChecks(elements)[0].dispatch("change");
  assert.equal(elements.get("auto-tag-btn").hidden, false);
  elements.get("auto-tag-btn").click();
  assert.equal(elements.get("auto-tag-btn").hidden, true);
  assert.ok(Number(elements.get("coverage-count").textContent) >= 1);
});

test("routing mode segmented switch and promptReinforcement toggle save and discard cleanly", async (t) => {
  const { elements, writes } = await setup(t);
  elements.get("mode-prefer").click();
  elements.get("prompt-reinforcement").checked = false;
  elements.get("prompt-reinforcement").dispatch("change");
  assert.equal(elements.get("save-status").textContent, "有未保存的更改");

  elements.get("reset").click();
  assert.equal(elements.get("routing-mode").value, "strict");
  assert.equal(elements.get("prompt-reinforcement").checked, true);

  elements.get("mode-prefer").click();
  elements.get("prompt-reinforcement").checked = false;
  elements.get("prompt-reinforcement").dispatch("change");
  elements.get("apply").click();
  await waitApplyDone(elements);

  const written = JSON.parse(JSON.stringify(writes.at(-1)));
  assert.equal(written.mode, "prefer");
  assert.equal(written.promptReinforcement, false);
});

test("language toggle and Magpie theme changes preserve draft selections", async (t) => {
  const { elements, themes } = await setup(t);
  modelChecks(elements)[0].checked = true;
  modelChecks(elements)[0].dispatch("change");

  elements.get("lang-toggle").click();
  assert.equal(elements.get("title").textContent, "Claude Subagent Router");
  assert.equal(modelChecks(elements)[0].checked, true);

  themes[0]({ lang: "zh" });
  assert.equal(elements.get("title").textContent, "Claude 子代理路由");
  assert.equal(elements.get("selected-count").textContent, "1");
});

test("clearing and applying saves an empty pool for fallback", async (t) => {
  const { elements, writes } = await setup(t);
  modelChecks(elements)[0].checked = true;
  modelChecks(elements)[0].dispatch("change");
  elements.get("clear").click();
  assert.equal(elements.get("selected-count").textContent, "0");
  elements.get("apply").click();
  await waitApplyDone(elements);
  assert.deepEqual(JSON.parse(JSON.stringify(writes.at(-1))).models, []);
});

test("stale issue warning clears cleanly when deselected and replaced", async (t) => {
  const { elements, writes } = await setup(
    t,
    "zh",
    {
      revision: 1,
      catalog: { ok: true },
      hook: { ok: true },
      sync: { ok: true, agents: [] },
      issues: [{ model: "openai/gpt-5-mini", kind: "stale" }],
    },
    { version: 1, mode: "strict", promptReinforcement: true, models: [{ model: "openai/gpt-5-mini", roles: [] }] },
  );

  assert.equal(elements.get("models").queryAll((el) => el.className === "model-warning").length, 1);
  modelChecks(elements)[0].checked = false;
  modelChecks(elements)[0].dispatch("change");
  assert.equal(elements.get("models").queryAll((el) => el.className === "model-warning").length, 0);

  modelChecks(elements)[1].checked = true;
  modelChecks(elements)[1].dispatch("change");
  elements.get("apply").click();
  await waitApplyDone(elements);
  assert.equal(writes.length, 1);
  assert.equal(elements.get("agent-count").textContent, "1");
});
