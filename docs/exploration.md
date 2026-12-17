# Exploration — `adestia-bibliotheque`

The form that carries this epic is twofold: **how a package reaches the engine** (the delivery model) and **where the owner sees packages** (the screen). Monsieur asked for the delivery question to come back with its options (brief, 2026-12-17); the screen form is a look-and-feel orientation he keeps. Catalogues are named generically: this repository is public.

## Starting data — what today's form takes for granted

| Taken for granted today | Confronted with the journeys |
|---|---|
| The unit is an **item** (one skill folder, one agent file) | P-25 and P-26 need twenty skills and an agent's companions in one gesture: the item is too small. |
| An agent is its `.agent.md` file | The team catalogue's agents are eleven lines pointing at companions (brief): the file alone breaks every link. |
| A catalogue is read by **file shape** only | The company catalogue declares plugins in two manifest formats; shape reading finds 173 items with 51 duplicate names (brief, v0.107.0). |
| A refresh re-copies the **head of the ref**, at boot too | B-46/B-47: an upstream change must show before it lands; today it lands unseen at the next restart. |
| Catalogues are seen in a **pop-in** opened from E-11, catalogue by catalogue | P-27 and P-28 look across catalogues (an update, who needs whom): no place shows every import together. |
| Kinds and zones are those of the active driver; Codex has no agent zone, nobody has rules | B-48: Codex agents (`.codex/agents/*.toml`) and targeted rules (Claude, Copilot) exist in the engines' docs. |
| An import lands every file it copies, scripts included, as plain files | B-49: power (hooks, MCP, executables) needs a human. |

## The engines and the managers, by what they do (no screen captured)

No image of a competitor's screen was opened for this framing; what follows is from documentation, read 2026-12-17, and says what they do, without concluding.
- **Claude Code**: plugins installed from marketplaces (`claude plugin install`, `/plugin`), loaded from `--plugin-dir`; skills namespaced `plugin:skill`; plugin `dependencies` with semver ranges over tags; a third-party marketplace is not auto-updated.
- **Copilot CLI**: `copilot plugin install`, `/plugin install`, `enabledPlugins` in settings; reads Agent Plugins 1.0/1.1, `.github/plugin/`, `.claude-plugin/`; dedupes by name, plugins last.
- **Codex**: `codex plugin marketplace add`, then `/plugins`; activation in `.codex/config.toml`; reviews plugin hooks by fingerprint before running them.
- **APM** (`apm.lock.yaml`) and **Vercel skills** (`skills-lock.json`): lock the resolved commit and each landed file's hash, say « update available » and « modified locally »; APM translates agents per engine and asks `approve` for hooks.

## Approaches for the screen (sketches: `docs/maquettes/esquisses/bibliotheque-formes.html`)

They differ on one starting datum: **where imported packages are seen**.
- **A — the current form kept**: the Catalogue pop-in (E-12) grows packages, per catalogue. Cheapest; but no place lists every import, dependencies across catalogues or updates together (P-27, P-28 read across catalogues).
- **B — a Library page under Settings** (E-40, E-41, E-42), a tile on E-9 and a button on E-11; catalogues declared on the same page. One place for state, updates and dependencies; consistent with E-37 Plugins (same page shape). Costs a page and a route.
- **C — fused into Instructions (E-11)**: file cards grouped under package headers. Files and packages in one list, but package state, update and dependencies have no room except group headers, and E-11 is about editing text.

**Recommended: B** — it is the only form where P-27 (updates across catalogues) and P-28 (who needs whom) are read in one place, and it reuses E-37's shape (principle 2). `[À TRANCHER]` — the form is Monsieur's (look and feel). A is set aside because it hides the cross-catalogue view; C because it mixes editing and package management.

## Approaches for delivery

Three, differing on **who places the files**: Adestia unpacks into the engine's zones (today), the engine mounts the plugin itself, or each driver chooses. Compared in `ARCHITECTURE.md` › AD-46 (Q1), with the recommendation (unpack, companions outside every zone) and the fact that would reverse it (a run per engine at the first tranche).
