/* global magpie */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const ROLE_IDS = ["fast", "reasoning", "implementation", "review", "research", "general"];
  const ROLE_COLORS = {
    fast: "#d97757",
    reasoning: "#7c6ae6",
    implementation: "#2f9e83",
    review: "#c86478",
    research: "#3b88c3",
    general: "#6c8c5e",
  };
  const PROVIDER_COLORS = {
    GROUP: "#7c6ae6",
    AUTO: "#2f9e83",
    ANTHROPIC: "#d97757",
    OPENAI: "#2f8f7b",
    GOOGLE: "#4285f4",
    GEMINI: "#4285f4",
    DEEPSEEK: "#4b6bfb",
    QWEN: "#8b5cf6",
    XAI: "#64748b",
  };

  const I18N = {
    en: {
      title: "Claude Subagent Router",
      eyebrowBadge: "POOL ROUTER",
      subtitle: "Curate a multi-model delegation pool for Claude Code. Prompts and hooks enforce pool-only dispatch and block direct haiku/opus/sonnet calls.",
      active: "Pool active",
      configured: "Draft ready",
      inactive: "Pool inactive",
      issues: "Attention needed",
      previewPrompt: "Prompt preview",
      refresh: "Refresh",
      selected: "Models in pool",
      agents: "Synced subagents",
      catalog: "Catalog models",
      coverage: "Roles covered",
      routingModeKicker: "ROUTING MODE",
      routingMode: "Delegation enforcement",
      strictBtn: "Strict · Pool only",
      preferBtn: "Prefer · Default only",
      strictHelp: "Every Agent/Task call must use a generated router-* pool subagent. Blocks omitted types, general-purpose, Explore/Plan, OMC specialists, and any haiku/opus/sonnet override.",
      preferHelp: "Untyped Agent/Task calls must pick a router-* pool subagent. Explicit custom agents are preserved, while direct haiku/opus/sonnet or non-pool model overrides are still blocked.",
      reinforceKicker: "PROMPT LOCK",
      reinforceLabel: "Per-turn prompt reinforcement",
      reinforceHelp: "Injects a compact UserPromptSubmit reminder alongside SessionStart so long conversations never drift back to haiku, opus, or sonnet.",
      poolKicker: "MODEL ECOSYSTEM",
      poolTitle: "Delegation model pool",
      autoTag: "Auto-suggest roles",
      modelsUnit: "models",
      allProviders: "All providers",
      searchLabel: "Search models",
      search: "Search models, providers, or IDs…",
      all: "All",
      selectedOnly: "In pool",
      clear: "Clear pool",
      reset: "Discard",
      apply: "Apply configuration",
      applying: "Applying…",
      saved: "Configuration applied — open a new Claude Code session to load updates.",
      unsaved: "Unsaved changes",
      saveError: "Could not apply",
      help: "Zero network requests. Agent files and Claude Code hooks update atomically on Apply.",
      empty: "No matching models",
      emptyText: "Try clearing your search or switching provider/role filters.",
      resetFilters: "Reset filters",
      noModels: "Model catalog is empty",
      noModelsText: "Configure Claude Code's model picker in Magpie, apply agent settings, then refresh.",
      coverageTitle: "Responsibility matrix",
      coverageHelp: "Click any role to filter models. Each model can cover multiple roles.",
      covered: "models",
      guardrailsTitle: "Active guardrails",
      guardActive: "Enforced",
      guardIdle: "Standby",
      guardPoolOnly: "Only configured router-* pool subagents may be dispatched",
      guardNoBuiltin: "Prompt + PreToolUse block haiku, opus, sonnet & non-pool models",
      guardSession: "SessionStart hook injects <subagent-pool-policy> rules",
      guardTurnOn: "UserPromptSubmit reinforces pool-only policy every turn",
      guardTurnOff: "Per-turn reminder off (SessionStart + PreToolUse active)",
      workflowKicker: "NATIVE CLAUDE CODE",
      workflowTitle: "One pool. Parallel execution.",
      workflow: [
        "SessionStart & per-turn prompts constrain Claude to your pool.",
        "Claude picks the best router-* model(s) and runs independent work in parallel.",
        "PreToolUse blocks accidental haiku/opus/sonnet calls and guides retries.",
      ],
      catalogError: "Model catalog is unavailable. Existing generated subagents are preserved.",
      hookError: "Could not update Claude Code hooks in settings.json. Check file permissions or JSON validity.",
      conflict: "Same-name user file conflict; excluded from pool",
      modified: "Manually edited by user; preserved and excluded from pool",
      stale: "Not in current Magpie catalog; file preserved until deselected",
      errors: "Some pool entries need attention. Only conflict-free, unmodified subagents enter active routing.",
      add: "Include in pool",
      rolesLabel: "Responsibilities",
      optionalRoles: "Optional · multi-select",
      notePlaceholder: "Optional routing hint (e.g. Best for long-context analysis or UI work)…",
      fast: "Fast execution",
      reasoning: "Complex reasoning",
      implementation: "Code implementation",
      review: "Code review",
      research: "Exploration & research",
      general: "General tasks",
      modalTitle: "Injected Prompt & Policy Preview",
      modalKicker: "CLAUDE CODE HOOK OUTPUT",
      tabSession: "SessionStart",
      tabTurn: "Per-Turn Reminder",
      tabDenial: "PreToolUse Block",
      tabSessionDesc: "Injected once at session start and after compaction via SessionStart additionalContext.",
      tabTurnDesc: "Compact reminder injected via UserPromptSubmit so long sessions never revert to haiku/opus/sonnet.",
      tabDenialDesc: "Example feedback returned to Claude if it tries to call Agent/Task with model: \"haiku\".",
      emptyPromptNotice: "Select at least one model in the pool to preview the injected prompts. Empty pools inject nothing and fail open.",
      turnDisabledNotice: "Per-turn prompt reinforcement is currently toggled off. Enable it above to inject a compact UserPromptSubmit reminder.",
      copy: "Copy prompt",
      copied: "Copied",
      charsUnit: "chars",
      language: "中文",
    },
    zh: {
      title: "Claude 子代理路由",
      eyebrowBadge: "多模型池路由",
      subtitle: "为 Claude Code 构建全局多模型子代理池。通过提示词注入与 Hook 双重约束，禁止派遣 haiku / opus / sonnet，仅派遣池内模型。",
      active: "路由已生效",
      configured: "待应用更改",
      inactive: "池未启用",
      issues: "需要检查",
      previewPrompt: "预览提示词",
      refresh: "刷新目录",
      selected: "池内模型",
      agents: "已同步代理",
      catalog: "目录模型",
      coverage: "职责覆盖",
      routingModeKicker: "路由模式",
      routingMode: "委派拦截策略",
      strictBtn: "严格 · 仅限池内",
      preferBtn: "宽松 · 仅默认委派",
      strictHelp: "所有 Agent/Task 委派必须使用生成的 router-* 池内代理；拦截省略类型、general-purpose、Explore/Plan、OMC 专家及任何 haiku/opus/sonnet 参数。",
      preferHelp: "未指定类型的默认委派必须选择 router-* 池内代理；保留显式自定义代理，但依然强拦截 haiku/opus/sonnet 及池外模型参数。",
      reinforceKicker: "提示词锁定",
      reinforceLabel: "每轮提示词强化注入",
      reinforceHelp: "除 SessionStart 外，每轮通过 UserPromptSubmit 注入极简约束，防止长对话遗忘规则而回退派遣 haiku、opus 或 sonnet。",
      poolKicker: "模型生态池",
      poolTitle: "委派模型池",
      autoTag: "智能推荐职责",
      modelsUnit: "个模型",
      allProviders: "全部来源",
      searchLabel: "搜索模型",
      search: "搜索模型名称、提供商或模型 ID…",
      all: "全部",
      selectedOnly: "池内已选",
      clear: "清空模型池",
      reset: "放弃更改",
      apply: "应用配置",
      applying: "正在应用…",
      saved: "配置已应用 — 请开启新的 Claude Code 会话以加载最新代理与 Hook。",
      unsaved: "有未保存的更改",
      saveError: "应用失败",
      help: "零网络请求。点击应用后原子更新子代理文件与 Claude Code Hook。",
      empty: "没有匹配的模型",
      emptyText: "请尝试清空搜索词，或切换来源与职责筛选条件。",
      resetFilters: "重置筛选条件",
      noModels: "模型目录为空",
      noModelsText: "请先在 Magpie 中配置 Claude Code 模型选择器并应用 Agent 设置，然后点击刷新。",
      coverageTitle: "职责覆盖矩阵",
      coverageHelp: "点击任意职责可快速筛选对应模型；每个模型可承担多种职责。",
      covered: "个模型",
      guardrailsTitle: "当前路由约束",
      guardActive: "强制生效",
      guardIdle: "待命状态",
      guardPoolOnly: "仅允许派遣模型池内生成的 router-* 子代理",
      guardNoBuiltin: "提示词 + PreToolUse 双重禁止 haiku / opus / sonnet 及池外模型",
      guardSession: "SessionStart 自动注入 <subagent-pool-policy> 规则",
      guardTurnOn: "UserPromptSubmit 每轮强化池内模型约束",
      guardTurnOff: "已关闭每轮强化（仅启用 SessionStart + PreToolUse）",
      workflowKicker: "原生 CLAUDE CODE",
      workflowTitle: "一个模型池，多模型并行协作。",
      workflow: [
        "会话启动与每轮注入明确提示词，限制仅派遣子代理池内模型。",
        "父级 Claude 按职责择优挑选 router-* 模型，支持多代理并行执行。",
        "PreToolUse 兜底拦截 haiku/opus/sonnet 调用并反馈候选列表。",
      ],
      catalogError: "模型目录暂时不可用，已有的子代理定义会被安全保留。",
      hookError: "无法更新 Claude Code 的 settings.json Hook，请检查文件权限或 JSON 格式。",
      conflict: "存在同名用户文件冲突，未加入路由池",
      modified: "文件已被手动编辑，已保留且不参与自动更新",
      stale: "暂不在当前 Magpie 目录中，定义已保留直至取消勾选",
      errors: "部分模型存在冲突或手动修改。仅无冲突且未修改的代理会进入活跃路由池。",
      add: "加入模型池",
      rolesLabel: "职责标签",
      optionalRoles: "可多选 · 可留空",
      notePlaceholder: "可选路由提示（如：适合超长上下文分析 / 擅长前端样式重构）…",
      fast: "快速执行",
      reasoning: "复杂推理",
      implementation: "代码实现",
      review: "代码审查",
      research: "探索研究",
      general: "通用任务",
      modalTitle: "注入提示词与拦截策略预览",
      modalKicker: "CLAUDE CODE HOOK 输出预览",
      tabSession: "SessionStart 注入",
      tabTurn: "每轮强化提示",
      tabDenial: "PreToolUse 拦截示例",
      tabSessionDesc: "新会话启动及上下文压缩后通过 SessionStart additionalContext 注入给主 Claude。",
      tabTurnDesc: "每轮提交前通过 UserPromptSubmit 注入极简提醒，防止长对话飘回 haiku/opus/sonnet。",
      tabDenialDesc: "当模型尝试传入 model: \"haiku\" 派遣子代理时，PreToolUse 返回的拦截反馈示例。",
      emptyPromptNotice: "请先在模型池中勾选至少一个模型以预览注入提示词。空池时不会注入任何内容。",
      turnDisabledNotice: "当前已关闭“每轮提示词强化注入”。在上方开启后将每轮注入紧凑约束。",
      copy: "复制提示词",
      copied: "已复制",
      charsUnit: "字符",
      language: "EN",
    },
  };

  let lang = "zh";
  let saved = { models: [], mode: "strict", promptReinforcement: true };
  let draft = new Map();
  let mode = "strict";
  let promptReinforcement = true;
  let catalog = [];
  let status = null;
  let lastRevision = 0;
  let selectedOnly = false;
  let providerFilter = "ALL";
  let roleFilter = "";
  let activeModalTab = "session";
  let busy = false;
  let lastError = "";
  let justSaved = false;

  const t = (key) => I18N[lang][key] ?? key;
  const setText = (id, text) => {
    const node = $(id);
    if (node) node.textContent = text;
  };
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function providerKey(model) {
    const raw = String(model || "").split("/")[0].toUpperCase();
    if (!raw) return "OTHER";
    if (raw === "GROUP") return "GROUP";
    if (raw === "AUTO") return "AUTO";
    return raw.slice(0, 16);
  }

  function providerDisplay(key) {
    if (key === "GROUP") return lang === "zh" ? "路由组" : "ROUTING GROUP";
    if (key === "AUTO") return lang === "zh" ? "自动路由" : "AUTO ROUTE";
    return key;
  }

  function modelLabel(row) {
    const info = catalog.find((item) => item.model === row.model);
    return info?.label || row.model;
  }

  function stableSlugPreview(model) {
    const slug = String(model || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 26)
      .replace(/-+$/g, "") || "model";
    return `router-${slug}-…`;
  }

  function suggestRolesForModel(model, label) {
    const hay = `${model} ${label}`.toLowerCase();
    const picked = new Set();
    if (/mini|flash|lite|nano|fast|small|haiku|instant|turbo|8b|7b|4b/.test(hay)) picked.add("fast");
    if (/o1|o3|o4|r1|reason|think|pro|opus|max|deep|2\.5-pro|ultra/.test(hay)) picked.add("reasoning");
    if (/code|codex|coder|sonnet|dev|swe|qwen3-coder|deepseek-v3/.test(hay)) picked.add("implementation");
    if (/opus|pro|o3|sonnet|claude|gpt-5|gpt-4/.test(hay)) picked.add("review");
    if (/1m|long|gemini|flash|search|perplexity|sonar|research/.test(hay)) picked.add("research");
    if (!picked.size) picked.add("general");
    return ROLE_IDS.filter((id) => picked.has(id)).slice(0, 3);
  }

  function serializeDraftModels() {
    return [...draft.values()]
      .filter((row) => row.selected)
      .map((row) => {
        const entry = { model: row.model, roles: ROLE_IDS.filter((id) => row.roles.includes(id)) };
        const cleanNote = String(row.note || "").replace(/\s+/g, " ").trim().slice(0, 160);
        if (cleanNote) entry.note = cleanNote;
        return entry;
      });
  }

  function dirty() {
    const current = serializeDraftModels();
    return mode !== saved.mode
      || promptReinforcement !== saved.promptReinforcement
      || JSON.stringify(current) !== JSON.stringify(saved.models);
  }

  function rowIssue(row) {
    if (!row.selected || !saved.models.some((item) => item.model === row.model)) return "";
    if (!status?.sync || !Array.isArray(status.issues)) return "";
    return status.issues.find((item) => item.model === row.model)?.kind || "";
  }

  function buildPreviewText(tab) {
    const pool = serializeDraftModels();
    if (!pool.length) return t("emptyPromptNotice");

    const agentRows = pool.map((row) => {
      const synced = status?.sync?.agents?.find((item) => item.model === row.model);
      return {
        name: synced?.name || stableSlugPreview(row.model),
        model: row.model,
        roles: row.roles,
        note: row.note || "",
      };
    });

    const formatLine = (agent) => {
      const roles = agent.roles.length
        ? agent.roles.map((id) => `${I18N.en[id]} (${I18N.zh[id]})`).join(", ")
        : "General / Any task";
      const note = agent.note ? ` | Note: ${agent.note}` : "";
      return `- ${agent.name} -> model: ${agent.model} | Roles: ${roles}${note}`;
    };

    if (tab === "turn") {
      if (!promptReinforcement) return t("turnDisabledNotice");
      const summary = agentRows
        .map((a) => `${a.name} (${a.model}: ${a.roles.length ? a.roles.join("/") : "any"})`)
        .join("; ");
      const strictSuffix = mode === "strict"
        ? " Do NOT use general-purpose, Explore, Plan, or non-pool named agents."
        : "";
      return `[Subagent Pool Policy] When calling Agent/Task, ONLY dispatch subagents from the active pool: ${summary}. NEVER dispatch or set model to "haiku", "opus", "sonnet", "fable", or any non-pool model — always omit the model parameter.${strictSuffix}`;
    }

    if (tab === "denial") {
      return [
        `Blocked non-pool model "haiku".`,
        `Claude Subagent Router forbids dispatching "haiku", "opus", "sonnet", "fable", or any model outside the configured subagent pool.`,
        `Remove the "model" parameter completely and retry using an explicit "subagent_type" from the active pool below (each router-* agent supplies its own pool model).`,
        "",
        "Available Magpie pool subagents:",
        ...agentRows.map(formatLine),
      ].join("\n");
    }

    const modeRule = mode === "strict"
      ? "4. STRICT POOL-ONLY MODE: NEVER omit `subagent_type`, and NEVER invoke `general-purpose`, `Explore`, `Plan`, or third-party named specialists (such as OMC agents) directly — their definitions may pin `haiku`/`opus`/`sonnet`/`fable` or bypass the pool. Instead, pick the best-matching `router-*` subagent below and describe the specialist role inside its `prompt`."
      : "4. PREFER POOL MODE: NEVER omit `subagent_type`; all default delegation MUST pick a `router-*` subagent below. Even when explicitly invoking `general-purpose` or a custom named agent, NEVER pass `model: \"haiku\"`, `\"opus\"`, `\"sonnet\"`, `\"fable\"`, or any model outside the pool.";

    return [
      `<subagent-pool-policy mode="${mode}" count="${agentRows.length}">`,
      "MANDATORY SUBAGENT DELEGATION RULES (Magpie Multi-Model Subagent Pool):",
      "1. POOL-ONLY DISPATCH: When delegating via `Agent` or `Task`, you MUST ONLY dispatch subagents from the active Magpie pool listed below (`subagent_type: \"router-...\"`).",
      "2. NO BUILT-IN OR NON-POOL MODELS: NEVER dispatch or specify `haiku`, `opus`, `sonnet`, `fable`, `claude-haiku*`, `claude-opus*`, `claude-sonnet*`, `claude-fable*`, or ANY model outside the configured subagent pool.",
      "3. OMIT `model` PARAMETER: ALWAYS omit the `model` field in `Agent`/`Task` tool calls — every `router-*` subagent already pins its exact Magpie pool model in its agent definition.",
      modeRule,
      "5. ORCHESTRATION: Select the subagent whose roles/notes best fit the task. Run independent subagents in parallel when useful, and review/synthesize all results yourself. Do not delegate trivial work.",
      "",
      "硬性约束：调用 Agent/Task 委派子任务时，禁止派遣 haiku、opus、sonnet、fable 或任何池外模型，且不要传递 model 参数；只能从下方子代理池中选择对应的 router-* 子代理。",
      "",
      `Active Magpie subagent pool (${agentRows.length}):`,
      ...agentRows.map(formatLine),
      "</subagent-pool-policy>",
    ].join("\n");
  }

  function renderModal() {
    const modal = $("prompt-modal");
    if (!modal || modal.hidden) return;
    setText("modal-kicker", t("modalKicker"));
    setText("modal-title", t("modalTitle"));
    setText("tab-session", t("tabSession"));
    setText("tab-turn", t("tabTurn"));
    setText("tab-denial", t("tabDenial"));

    for (const [id, tabKey] of [["tab-session", "session"], ["tab-turn", "turn"], ["tab-denial", "denial"]]) {
      const btn = $(id);
      if (!btn) continue;
      const active = activeModalTab === tabKey;
      btn.className = `tab-btn${active ? " active" : ""}`;
      btn.setAttribute("aria-selected", String(active));
    }

    const descKey = activeModalTab === "session"
      ? "tabSessionDesc"
      : activeModalTab === "turn"
        ? "tabTurnDesc"
        : "tabDenialDesc";
    setText("modal-desc", t(descKey));

    const text = buildPreviewText(activeModalTab);
    setText("modal-code", text);
    setText("modal-meta", `${text.length} ${t("charsUnit")}`);
    setText("modal-copy", t("copy"));
  }

  function renderModelCard(row) {
    const selected = row.selected;
    const issue = rowIssue(row);
    const pKey = providerKey(row.model);
    const pColor = PROVIDER_COLORS[pKey] || "#64748b";
    const labelText = modelLabel(row);

    const card = el("article", `model${selected ? " selected" : ""}`);
    const top = el("div", "model-top");

    const avatar = el("span", "model-avatar", labelText.replace(/[·[\]()].*$/, "").trim().slice(0, 2).toUpperCase() || "M");
    avatar.style.setProperty("--provider-color", pColor);
    top.append(avatar);

    const content = el("div", "model-content");
    const heading = el("label", "model-heading");
    heading.append(el("h3", "model-label", labelText));

    const check = el("input", "model-check");
    check.type = "checkbox";
    check.checked = selected;
    check.disabled = busy;
    check.setAttribute("aria-label", `${t("add")}: ${labelText}`);
    check.addEventListener("change", () => {
      if (check.checked) {
        draft.set(row.model, { model: row.model, roles: [], note: "", selected: true });
      } else {
        draft.delete(row.model);
      }
      justSaved = false;
      lastError = "";
      translate();
    });
    heading.append(check);

    const meta = el("div", "model-meta");
    const provBadge = el("span", "model-provider", providerDisplay(pKey));
    provBadge.style.setProperty("--provider-color", pColor);
    meta.append(provBadge);

    content.append(heading, meta, el("code", "model-id", row.model));

    if (selected) {
      const synced = status?.sync?.agents?.find((item) => item.model === row.model);
      content.append(el("span", "model-agent-pill", synced?.name || stableSlugPreview(row.model)));
    }

    top.append(content);
    card.append(top);

    if (selected) {
      const rolesBox = el("div", "roles-section");
      const roleHeading = el("div", "roles-heading");
      roleHeading.append(
        el("span", "roles-label", t("rolesLabel")),
        el("span", "roles-hint", t("optionalRoles")),
      );
      rolesBox.append(roleHeading);

      const list = el("div", "roles");
      for (const id of ROLE_IDS) {
        const role = el("label", `role role-${id}`);
        role.style.setProperty("--role-color", ROLE_COLORS[id]);
        const input = el("input");
        input.type = "checkbox";
        input.checked = row.roles.includes(id);
        input.disabled = busy;
        input.setAttribute("aria-label", t(id));
        input.addEventListener("change", () => {
          if (input.checked) row.roles.push(id);
          else row.roles = row.roles.filter((v) => v !== id);
          row.roles = ROLE_IDS.filter((v) => row.roles.includes(v));
          justSaved = false;
          lastError = "";
          translate();
        });
        role.append(input, el("span", "", t(id)));
        list.append(role);
      }
      rolesBox.append(list);

      const noteWrap = el("div", "note-wrap");
      const noteInput = el("input", "model-note");
      noteInput.type = "text";
      noteInput.value = row.note || "";
      noteInput.placeholder = t("notePlaceholder");
      noteInput.disabled = busy;
      noteInput.setAttribute("maxlength", "160");
      noteInput.setAttribute("aria-label", t("notePlaceholder"));
      noteInput.addEventListener("input", () => {
        row.note = noteInput.value.slice(0, 160);
        justSaved = false;
        lastError = "";
        updateFooterState();
      });
      noteWrap.append(noteInput);
      rolesBox.append(noteWrap);

      card.append(rolesBox);
    }

    if (issue) {
      card.append(el("div", "model-warning", t(issue)));
    }
    return card;
  }

  function updateFooterState() {
    const isDirty = dirty();
    if ($("apply")) $("apply").disabled = busy;
    if ($("reset")) $("reset").disabled = busy || !isDirty;
    if ($("clear")) $("clear").disabled = busy || draft.size === 0;
    const statusText = lastError || (busy ? t("applying") : justSaved ? t("saved") : isDirty ? t("unsaved") : "");
    setText("save-status", statusText);
    if ($("save-status")) {
      $("save-status").className = `save-status${lastError ? " error" : justSaved ? " success" : isDirty ? " dirty" : ""}`;
    }
  }

  function renderProviderChips(allRows) {
    const container = $("provider-chips");
    if (!container) return;
    const counts = new Map();
    for (const row of allRows) {
      const key = providerKey(row.model);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    if (counts.size <= 1) {
      providerFilter = "ALL";
      container.hidden = true;
      container.replaceChildren();
      return;
    }
    if (providerFilter !== "ALL" && !counts.has(providerFilter)) {
      providerFilter = "ALL";
    }
    container.hidden = false;
    container.replaceChildren();

    const makeChip = (key, label) => {
      const btn = el("button", `provider-chip${providerFilter === key ? " active" : ""}`, label);
      btn.type = "button";
      btn.addEventListener("click", () => {
        providerFilter = key;
        render();
      });
      return btn;
    };

    container.append(makeChip("ALL", `${t("allProviders")} (${allRows.length})`));
    for (const [key, count] of counts.entries()) {
      container.append(makeChip(key, `${providerDisplay(key)} · ${count}`));
    }
  }

  function renderGuardrails(poolCount) {
    const list = $("guardrails-list");
    if (!list) return;
    setText("guardrails-title", t("guardrailsTitle"));
    setText("guardrails-badge", t(poolCount > 0 ? "guardActive" : "guardIdle"));
    list.replaceChildren();
    const items = [
      { ok: poolCount > 0, text: t("guardPoolOnly") },
      { ok: poolCount > 0, text: t("guardNoBuiltin") },
      { ok: poolCount > 0, text: t("guardSession") },
      { ok: poolCount > 0 && promptReinforcement, text: t(promptReinforcement ? "guardTurnOn" : "guardTurnOff") },
    ];
    for (const item of items) {
      const li = el("li");
      li.append(
        el("span", `guard-check${item.ok ? "" : " off"}`, item.ok ? "✓" : "·"),
        el("span", "", item.text),
      );
      list.append(li);
    }
  }

  function render() {
    const allRows = [
      ...catalog.map((item) => draft.get(item.model) || { model: item.model, roles: [], note: "", selected: false }),
      ...[...draft.values()].filter((row) => !catalog.some((item) => item.model === row.model)),
    ];
    renderProviderChips(allRows);

    const query = ($("search")?.value || "").trim().toLowerCase();
    const visible = allRows.filter((row) => {
      if (selectedOnly && !row.selected) return false;
      if (providerFilter !== "ALL" && providerKey(row.model) !== providerFilter) return false;
      if (roleFilter && (!row.selected || !row.roles.includes(roleFilter))) return false;
      if (!query) return true;
      return row.model.toLowerCase().includes(query)
        || modelLabel(row).toLowerCase().includes(query)
        || (row.note || "").toLowerCase().includes(query);
    });

    const pool = [...draft.values()].filter((row) => row.selected);
    const coveredCount = ROLE_IDS.filter((id) => pool.some((row) => row.roles.includes(id))).length;

    setText("selected-count", String(pool.length));
    setText("agent-count", String(status?.sync?.agents?.length ?? saved.models.length));
    setText("catalog-count", String(catalog.length));
    setText("coverage-count", String(coveredCount));
    if ($("coverage-bar")) {
      $("coverage-bar").style.setProperty("width", `${Math.round((coveredCount / ROLE_IDS.length) * 100)}%`);
    }
    setText("pool-count", `${visible.length} / ${allRows.length} ${t("modelsUnit")}`);
    setText("coverage-fraction", `${coveredCount} / 6`);
    setText("filter-selected", `${t("selectedOnly")} · ${pool.length}`);

    const untaggedSelected = pool.filter((row) => row.roles.length === 0).length;
    if ($("auto-tag-btn")) {
      $("auto-tag-btn").textContent = t("autoTag");
      $("auto-tag-btn").hidden = untaggedSelected === 0;
      $("auto-tag-btn").disabled = busy;
    }

    const routingIssue = (status && !status.catalog?.ok)
      || (status && !status.hook?.ok)
      || Boolean(status?.sync?.conflicts?.length || status?.sync?.modified?.length);
    const statusKey = routingIssue
      ? "issues"
      : status?.sync?.agents?.length
        ? "active"
        : draft.size
          ? "configured"
          : "inactive";
    setText("router-status-text", t(statusKey));
    if ($("router-status")) {
      $("router-status").className = `router-status${routingIssue ? " warning" : status?.sync?.agents?.length || draft.size ? " active" : ""}`;
    }

    $("models").replaceChildren(...visible.map(renderModelCard));
    $("models").hidden = visible.length === 0;
    $("empty").hidden = visible.length !== 0;
    setText("empty-title", t(catalog.length ? "empty" : "noModels"));
    setText("empty-text", t(catalog.length ? "emptyText" : "noModelsText"));
    const hasActiveFilters = Boolean(query || selectedOnly || providerFilter !== "ALL" || roleFilter);
    if ($("empty-reset")) {
      $("empty-reset").textContent = t("resetFilters");
      $("empty-reset").hidden = !catalog.length || !hasActiveFilters;
    }

    const messages = [];
    if (lastError) messages.push(lastError);
    else if (status && !status.catalog?.ok) messages.push(t("catalogError"));
    if (status && !status.hook?.ok) messages.push(t("hookError"));
    if (status?.sync?.conflicts?.length || status?.sync?.modified?.length) messages.push(t("errors"));
    $("notice").hidden = messages.length === 0;
    $("notice").textContent = messages.join(" ");

    // Sync routing mode controls
    if ($("routing-mode")) {
      $("routing-mode").disabled = busy;
      $("routing-mode").value = mode;
    }
    if ($("mode-strict")) {
      $("mode-strict").disabled = busy;
      $("mode-strict").className = `mode-btn${mode === "strict" ? " active" : ""}`;
      $("mode-strict").setAttribute("aria-pressed", String(mode === "strict"));
    }
    if ($("mode-prefer")) {
      $("mode-prefer").disabled = busy;
      $("mode-prefer").className = `mode-btn${mode === "prefer" ? " active" : ""}`;
      $("mode-prefer").setAttribute("aria-pressed", String(mode === "prefer"));
    }
    setText("routing-mode-help", t(mode === "strict" ? "strictHelp" : "preferHelp"));

    if ($("prompt-reinforcement")) {
      $("prompt-reinforcement").checked = promptReinforcement;
      $("prompt-reinforcement").disabled = busy;
    }

    renderGuardrails(pool.length);
    updateFooterState();
    renderModal();
  }

  function translate() {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    document.title = t("title");

    const map = {
      title: "title",
      "eyebrow-badge": "eyebrowBadge",
      subtitle: "subtitle",
      "preview-prompt-btn": "previewPrompt",
      "refresh-btn": "refresh",
      "lang-toggle": "language",
      "selected-label": "selected",
      "agent-label": "agents",
      "catalog-label": "catalog",
      "coverage-label": "coverage",
      "routing-mode-kicker": "routingModeKicker",
      "routing-mode-label": "routingMode",
      "mode-strict": "strictBtn",
      "mode-prefer": "preferBtn",
      "reinforce-kicker": "reinforceKicker",
      "reinforce-label": "reinforceLabel",
      "reinforce-help": "reinforceHelp",
      "pool-kicker": "poolKicker",
      "pool-title": "poolTitle",
      "search-label": "searchLabel",
      "filter-all": "all",
      clear: "clear",
      reset: "reset",
      help: "help",
      "coverage-title": "coverageTitle",
      "coverage-help": "coverageHelp",
      "workflow-kicker": "workflowKicker",
      "workflow-title": "workflowTitle",
    };

    for (const [id, key] of Object.entries(map)) {
      setText(id, t(key));
    }

    $("search").placeholder = t("search");
    $("search").setAttribute("aria-label", t("searchLabel"));

    const select = $("routing-mode");
    if (select) {
      for (const option of select.children) {
        option.textContent = t(option.value === "strict" ? "strictBtn" : "preferBtn");
      }
    }

    $("filter-all").setAttribute("aria-pressed", String(!selectedOnly));
    $("filter-selected").setAttribute("aria-pressed", String(selectedOnly));
    $("filter-all").className = selectedOnly ? "" : "active";
    $("filter-selected").className = selectedOnly ? "active" : "";
    $("apply").textContent = busy ? t("applying") : t("apply");

    $("coverage-list").replaceChildren();
    ROLE_IDS.forEach((id, index) => {
      const count = [...draft.values()].filter((row) => row.selected && row.roles.includes(id)).length;
      const rowBtn = el(
        "button",
        `coverage-row${count ? " covered-role" : ""}${roleFilter === id ? " active-role-filter" : ""}`,
      );
      rowBtn.type = "button";
      rowBtn.style.setProperty("--role-color", ROLE_COLORS[id]);
      rowBtn.addEventListener("click", () => {
        roleFilter = roleFilter === id ? "" : id;
        translate();
      });
      const name = el("div", "coverage-name");
      name.append(el("span", "role-dot", String(index + 1).padStart(2, "0")), el("span", "", t(id)));
      rowBtn.append(name, el("span", "coverage-number", count ? `${count} ${t("covered")}` : "—"));
      $("coverage-list").append(rowBtn);
    });

    $("workflow-list").replaceChildren();
    t("workflow").forEach((text, index) => {
      const item = el("li");
      item.append(el("span", "workflow-number", `0${index + 1}`), el("span", "", text));
      $("workflow-list").append(item);
    });

    render();
  }

  function readStatus() {
    status = globalThis.__CLAUDE_SUBAGENT_ROUTER_STATUS__ || null;
    if (status && typeof status.revision === "number" && status.revision > lastRevision) {
      lastRevision = status.revision;
    }
    render();
  }

  function refreshSnapshot(name) {
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = `${name}.js?revision=${Date.now()}`;
      script.onload = () => { script.remove(); resolve(true); };
      script.onerror = () => { script.remove(); resolve(false); };
      document.head.append(script);
    });
  }

  async function refreshAllSnapshots() {
    if (busy) return;
    await refreshSnapshot("status");
    await refreshSnapshot("catalog");
    catalog = globalThis.__CLAUDE_SUBAGENT_ROUTER_CATALOG__?.models || [];
    readStatus();
  }

  async function apply() {
    if (busy) return;
    busy = true;
    lastError = "";
    justSaved = false;
    translate();
    const before = lastRevision;

    try {
      const models = serializeDraftModels();
      const payload = { version: 1, mode, promptReinforcement, models };
      await magpie.options.set(payload);
      saved = {
        models: models.map((row) => ({ ...row, roles: [...row.roles] })),
        mode,
        promptReinforcement,
      };
      draft = new Map(saved.models.map((row) => [row.model, { ...row, roles: [...row.roles], note: row.note || "", selected: true }]));

      const deadline = Date.now() + 25000;
      while (Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        await refreshSnapshot("status");
        readStatus();
        await refreshSnapshot("catalog");
        catalog = globalThis.__CLAUDE_SUBAGENT_ROUTER_CATALOG__?.models || [];
        if (lastRevision > before) break;
      }
      if (lastRevision <= before) {
        throw new Error("Magpie did not finish reloading the plugin");
      }
      justSaved = true;
    } catch (error) {
      lastError = `${t("saveError")}: ${error?.message || error}`;
    } finally {
      busy = false;
      translate();
    }
  }

  function setRoutingMode(nextMode) {
    mode = nextMode === "prefer" ? "prefer" : "strict";
    justSaved = false;
    lastError = "";
    render();
  }

  function openModal() {
    const modal = $("prompt-modal");
    if (!modal) return;
    modal.hidden = false;
    renderModal();
  }

  function closeModal() {
    const modal = $("prompt-modal");
    if (modal) modal.hidden = true;
  }

  async function init() {
    await magpie.ready;
    lang = String(magpie.theme?.lang || "zh").toLowerCase().startsWith("en") ? "en" : "zh";
    magpie.onTheme((theme) => {
      const next = String(theme?.lang || "en").toLowerCase().startsWith("zh") ? "zh" : "en";
      if (next !== lang) {
        lang = next;
        translate();
      }
    });

    const options = await magpie.options.get();
    const loadedModels = Array.isArray(options?.models)
      ? options.models
        .filter((row) => row && typeof row.model === "string")
        .map((row) => {
          const entry = {
            model: row.model,
            roles: Array.isArray(row.roles) ? ROLE_IDS.filter((id) => row.roles.includes(id)) : [],
          };
          const cleanNote = typeof row.note === "string" ? row.note.replace(/\s+/g, " ").trim().slice(0, 160) : "";
          if (cleanNote) entry.note = cleanNote;
          return entry;
        })
      : [];

    saved = {
      models: loadedModels,
      mode: options?.mode === "prefer" ? "prefer" : "strict",
      promptReinforcement: typeof options?.promptReinforcement === "boolean" ? options.promptReinforcement : true,
    };
    mode = saved.mode;
    promptReinforcement = saved.promptReinforcement;
    draft = new Map(saved.models.map((row) => [row.model, { ...row, roles: [...row.roles], note: row.note || "", selected: true }]));
    catalog = globalThis.__CLAUDE_SUBAGENT_ROUTER_CATALOG__?.models || [];

    $("search").addEventListener("input", render);
    $("routing-mode").addEventListener("change", () => setRoutingMode($("routing-mode").value));
    $("mode-strict")?.addEventListener("click", () => setRoutingMode("strict"));
    $("mode-prefer")?.addEventListener("click", () => setRoutingMode("prefer"));
    $("prompt-reinforcement")?.addEventListener("change", () => {
      promptReinforcement = Boolean($("prompt-reinforcement").checked);
      justSaved = false;
      lastError = "";
      render();
    });

    $("filter-all").addEventListener("click", () => { selectedOnly = false; translate(); });
    $("filter-selected").addEventListener("click", () => { selectedOnly = true; translate(); });
    $("empty-reset")?.addEventListener("click", () => {
      if ($("search")) $("search").value = "";
      selectedOnly = false;
      providerFilter = "ALL";
      roleFilter = "";
      translate();
    });
    $("auto-tag-btn")?.addEventListener("click", () => {
      let changed = false;
      for (const row of draft.values()) {
        if (row.selected && row.roles.length === 0) {
          row.roles = suggestRolesForModel(row.model, modelLabel(row));
          changed = true;
        }
      }
      if (changed) {
        justSaved = false;
        lastError = "";
        translate();
      }
    });

    $("clear").addEventListener("click", () => {
      draft.clear();
      selectedOnly = false;
      roleFilter = "";
      justSaved = false;
      lastError = "";
      translate();
    });
    $("reset").addEventListener("click", () => {
      mode = saved.mode;
      promptReinforcement = saved.promptReinforcement;
      draft = new Map(saved.models.map((row) => [row.model, { ...row, roles: [...row.roles], note: row.note || "", selected: true }]));
      roleFilter = "";
      justSaved = false;
      lastError = "";
      translate();
    });
    $("apply").addEventListener("click", apply);

    $("lang-toggle")?.addEventListener("click", () => {
      lang = lang === "zh" ? "en" : "zh";
      translate();
    });
    $("refresh-btn")?.addEventListener("click", refreshAllSnapshots);
    $("preview-prompt-btn")?.addEventListener("click", openModal);
    $("modal-close")?.addEventListener("click", closeModal);
    $("prompt-modal")?.addEventListener("click", (event) => {
      if (event.target === $("prompt-modal")) closeModal();
    });
    $("tab-session")?.addEventListener("click", () => { activeModalTab = "session"; renderModal(); });
    $("tab-turn")?.addEventListener("click", () => { activeModalTab = "turn"; renderModal(); });
    $("tab-denial")?.addEventListener("click", () => { activeModalTab = "denial"; renderModal(); });
    $("modal-copy")?.addEventListener("click", async () => {
      const text = $("modal-code")?.textContent || "";
      try {
        if (globalThis.navigator?.clipboard?.writeText) {
          await globalThis.navigator.clipboard.writeText(text);
          setText("modal-copy", t("copied"));
          setTimeout(() => setText("modal-copy", t("copy")), 1500);
        }
      } catch {
        // Ignore clipboard denial inside sandboxed iframes.
      }
    });

    if (typeof document.addEventListener === "function") {
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeModal();
        if (event.key === "/" && document.activeElement?.tagName !== "INPUT") {
          event.preventDefault?.();
          $("search")?.focus?.();
        }
      });
    }

    translate();
    readStatus();

    magpie.onVisibility((visible) => {
      if (!visible || busy) return;
      refreshAllSnapshots();
    });
  }

  init().catch((error) => {
    if ($("notice")) {
      $("notice").hidden = false;
      $("notice").textContent = String(error?.message || error);
    }
    if ($("apply")) $("apply").disabled = true;
  });
})();
