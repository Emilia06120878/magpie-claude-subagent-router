# Claude Subagent Router

[中文](README.md)

A global multi-model subagent pool and policy router for **Claude Code** in **Magpie**. Turn any provider models and routing groups exposed by Magpie into named `router-*` subagents, with **prompt injection + runtime hook enforcement** that explicitly forbids dispatching built-in models like `haiku`, `opus`, or `sonnet` and ensures Claude dispatches exclusively from your configured subagent pool.

Built strictly for Claude Code, with zero npm dependencies and zero network requests.

---

## Key Features

- **Triple-Layer Pool-Only Enforcement (No `haiku` / `opus` / `sonnet` / `fable`)**
  - **`SessionStart` Policy Injection**: Injects a structured `<subagent-pool-policy>` directive at session startup and after compaction, prohibiting `haiku`, `opus`, `sonnet`, `fable`, `claude-haiku*`, `claude-opus*`, `claude-sonnet*`, `claude-fable*`, and any non-pool model, requiring Claude to omit `model` and dispatch only pool `router-*` subagents.
  - **`UserPromptSubmit` Per-Turn Reinforcement (Toggleable)**: Injects a compact ~40–80 token reminder on each prompt so long conversations never drift back to `haiku`, `opus`, `sonnet`, or `fable`. Automatically unregistered when disabled or when the pool is empty (zero overhead).
  - **`PreToolUse` Runtime Guardrail**: Intercepts `Agent`/`Task` calls attempting to pass `model: "haiku"`, `"opus"`, `"sonnet"`, `"fable"`, `"inherit"`, or any non-pool model. In strict mode, also blocks `general-purpose`, `Explore`, `Plan`, and third-party specialists (e.g. OMC) while returning role-ranked `[Recommended]` pool candidates.
- **Automatic Claude Desktop 3P & CLI Compatibility**
  - When Magpie is active in Claude Desktop 3P (`Claude-3p/configLibrary`), each generated subagent's frontmatter `model` automatically resolves to the exact Magpie 3P allowlist alias (e.g. `mythos-magpie-*[1m]`), preventing Claude Desktop's `availableModelsMatch: "exact"` guard from silently dropping `group/*` models and falling back to the parent session model—while keeping canonical human-readable model IDs in agent names, descriptions, and UI. Falls back cleanly to canonical model IDs in CLI-only environments.
- **Expressive Pool Curation**
  - Select models across any providers and routing groups from Magpie's catalog.
  - Assign any combination of 6 responsibilities: **Fast execution, Complex reasoning, Code implementation, Code review, Exploration & research, General tasks**.
  - Attach an optional per-model **Routing Hint** (e.g. *"Best for 1M-context repo audits"* or *"Strongest CSS/UI refactors"*), automatically embedded into both agent definitions and injected prompts.
  - One-click **Auto-suggest roles** helper for untagged pool models.
- **Redesigned Magpie-Native UI**
  - Native Light and Dark theme support via `--magpie-*` CSS variables and `color-mix()` surfaces.
  - Filter by provider chips, clickable responsibility matrix rows, pool membership, and instant search (`/` shortcut).
  - Built-in **Prompt Inspector Modal**: inspect and copy the exact `SessionStart`, `UserPromptSubmit`, and sample `PreToolUse` prompts generated from your current draft before applying.
- **File Safety & Portability**
  - Tracks generated files via SHA-256 hashes in `agents/.claude-subagent-router.json`; never overwrites same-name user files and permanently preserves manually edited definitions.
  - Atomic writes (`fsync` + sibling temp file + retry-safe rename on Windows) and fail-open hooks on missing/corrupt state.
  - Hooks are identified via `--magpie-subagent-router` (plus legacy v0.2.x upgrade support), so installation, updates, and cleanup work reliably regardless of directory name.

---

## How It Works

```text
Magpie Plugin Page (page/index.html)
  │  Click "Apply configuration" → saves plugin options → Magpie reloads host
  ▼
Plugin Host (index.js)
  ├─ 1. Reads modelPicker.options from ~/.claude/settings.json (projects model + label only)
  ├─ 2. Atomically syncs ~/.claude/agents/router-*.md & .claude-subagent-router-route.json
  └─ 3. Maintains 3 lightweight hooks in ~/.claude/settings.json:
         ├─ SessionStart      → injects <subagent-pool-policy> (forbids haiku/opus/sonnet)
         ├─ UserPromptSubmit  → injects compact per-turn reminder (optional, removed when off/empty)
         └─ PreToolUse        → guards Agent|Task calls and ranks [Recommended] pool candidates
```

---

## Routing Modes

| Delegation Scenario | Strict (`strict`, default) | Prefer (`prefer`) |
| --- | --- | --- |
| Pool `router-*` subagent (no `model` override) | Allowed | Allowed |
| Any call with `model: "haiku" / "opus" / "sonnet"` or non-pool model | **Blocked** | **Blocked** |
| Pool `router-*` with conflicting `model` or `inherit` | **Blocked** | **Blocked** |
| Omitted `subagent_type` | **Blocked** with pool list | **Blocked** with pool list |
| Explicit `general-purpose` | **Blocked** with pool list | Allowed (no forbidden `model`) |
| `Explore` / `Plan` / OMC or custom named specialists | **Blocked** with `[Recommended]` matches | Allowed (no forbidden `model`) |
| Empty pool or missing route state | Fail-open (no intervention) | Fail-open (no intervention) |

---

## Installation & Usage

### Requirements

- **Node.js 20+** available on `PATH`
- **Magpie** with Claude Code providers/routing groups configured and applied
- **Claude Code** with subagent `model` frontmatter and `SessionStart` / `UserPromptSubmit` / `PreToolUse` hook support

### From GitHub

```powershell
magpie plugin add github:Emilia06120878/magpie-claude-subagent-router
```

### Local Development

```powershell
git clone https://github.com/Emilia06120878/magpie-claude-subagent-router.git
magpie plugin add .\magpie-claude-subagent-router
```

### Quick Start

1. Configure your providers, routing groups, and Claude Code in Magpie, then apply Agent settings.
2. Open **Claude Subagent Router** from Magpie's sidebar or the Claude Code menu on the Agents page.
3. Select the models for your pool, assign roles, and optionally add per-model routing hints.
4. Keep **Strict · Pool only** and **Per-turn prompt reinforcement** enabled (or adjust to preference).
5. Use **Prompt preview** in the top bar to inspect the exact injected prompt policy.
6. Click **Apply configuration**, then **start a new Claude Code session**.

To restore native single-model behavior, click **Clear pool** → **Apply configuration**, and restart Claude Code.

---

## Uninstall & Complete Cleanup

### Recommended

1. Click **Clear pool** → **Apply configuration** in the plugin page.
2. Run `magpie plugin rm magpie-claude-subagent-router`.

### Full Cleanup (Removes Hooks, Route State & Untouched Generated Agents)

Run before removing the plugin (never touches user-edited or unrelated agent files):

```powershell
node "<installed-plugin-directory>\uninstall-hook.js"
magpie plugin rm magpie-claude-subagent-router
```

---

## Privacy & Security

- **Zero dependencies & zero network traffic**: the page consumes local static snapshots (`catalog.js`, `status.js`) compatible with Magpie's `connect-src 'none'` CSP.
- **Strict field isolation**: only `model` and `label` cross from `settings.json` into page snapshots; `env`, credentials, account identifiers, and `description` are never exported.
- **No logging**: hooks inspect stdin JSON in memory and exit cleanly without writing logs or storing prompts.

---

## Development & Testing

No installation required—just Node.js 20+:

```powershell
npm test
npm run test:coverage
```

All tests run in isolated temporary directories without touching your real `~/.claude` folder.

---

## License

[MIT](LICENSE)
