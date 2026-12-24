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
| Kinds and zones are those of the active driver; Codex has no agent zone, nobody has rules | B-48: targeted rules (Claude, Copilot) exist in the engines' docs. |
| An import lands every file it copies, scripts included, as plain files | B-49: scripts come with their skill; a program stays off until authorised (at the import or on the page); hooks are not installed. |

## The engines and the managers, by what they do (no screen captured)

No image of a competitor's screen was opened for this framing; what follows is from documentation, read 2026-12-17, and says what they do, without concluding.
- **Claude Code**: plugins installed from marketplaces (`claude plugin install`, `/plugin`), loaded from `--plugin-dir`; skills namespaced `plugin:skill`; plugin `dependencies` with semver ranges over tags; a third-party marketplace is not auto-updated.
- **Copilot CLI**: `copilot plugin install`, `/plugin install`, `enabledPlugins` in settings; reads Agent Plugins 1.0/1.1, `.github/plugin/`, `.claude-plugin/`; dedupes by name, plugins last.
- **Codex**: `codex plugin marketplace add`, then `/plugins`; activation in `.codex/config.toml`; reviews plugin hooks by fingerprint before running them.
- **APM** (`apm.lock.yaml`) and **Vercel skills** (`skills-lock.json`): lock the resolved commit and each landed file's hash, say « update available » and « modified locally »; APM translates agents per engine and asks `approve` for hooks.

## Approaches for the screen — decided by the owner, 2026-12-17

Three forms were compared in the first framing, differing on one starting datum — **where imported components are seen**: **A** the pop-in kept and grown (cheapest; no place lists every import, its updates or its dependencies across catalogues); **B** a Library page under Settings (one place for state, updates and dependencies; costs a page and a route); **C** components folded into Instructions (files and components in one list; editing and component management share a screen). The owner's review in session chose **none of the three**: **E-11 Instructions is redone** and sorts everything by origin (*Les vôtres*, *Importés*, *Fournies par Adestia*); a component opens its own page; **Importer** is a short sheet; the **catalogues** live in a window of their own, because components and catalogues are « two notions that have nothing to do with each other ». The page under Settings and the mixed page are set aside by that decision; the sketch of the three forms is withdrawn. The mockup `docs/maquettes/bibliotheque.html` is the one redrawn in session.

## Approaches for delivery — decided

Unpack into the engine's zones, companions outside every zone, links rewritten (AD-46, the owner's Q1); the real run per engine first planned is withdrawn (owner, 2026-12-18): the proof is on the files, each landed where the engine's documentation says it reads it. The translation of an agent for Codex was offered and **declined** (AD-53): an agent is marked « non compatible avec Codex » there and its skills arrive.
