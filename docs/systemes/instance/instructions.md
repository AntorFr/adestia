# Instance — instructions, workspace and memory stores

Part of `docs/systemes/instance.md`. What the agent is told (instructions, skills, subagents),
who may edit it, where it comes from (the workspace, a catalogue), and how the memory is
composed of several places. Screens: E-11, E-12 (removed by `adestia-bibliotheque`; E-40 to E-42 replace it, in `docs/systemes/instance/bibliotheque-ecrans.md`); journey P-9; the pages themselves belong to
`docs/systemes/pages.md`.

## Instructions and workspace

A git repository mounted as the agent's workspace carries instructions, guard hooks and planif
notes, co-edited by the human and the agent.

- **Workspace convention and scaffold.** `adestia init` generates a documented layout; every
  path is repointable in config. The convention covers the Adestia-owned zones (pages, memory,
  planif, data); the instruction zone follows the chosen CLI's own conventions, scaffolded per
  driver. Three natures of content have different lifecycles: **identity/persona** (one shared
  source of truth, referenced, not copied), **instructions** (versioned, two authors), **memory**
  (single writer, no sync; snapshots are the net).
- **Two axes decide what a workspace file is.** What it does: prose is a document — a bad one
  produces bad work, which is recoverable — while a permission list, a hook or MCP wiring decides
  what the agent is able to do. Who wrote it: the core delivers plugin contracts into the same
  folders and rewrites them at every start, so a file's owner is not derivable from its
  location. Ownership is read from a `MANAGED_MARKER` the core stamps on what it delivers; it
  makes withdrawal safe and decides what may be edited.
- **Two zones, not a ladder of levels.** The driver declares `instructionPaths()` (prose it
  reads) and `authorityPaths()` (files that decide its authority), as it declares `skillsPath()`;
  the product hardcodes neither. Prose a person wrote is listed and editable from E-11; a
  delivered file is listed too, flagged **delivered**, drawn without a Save, and its write is
  refused at the route (409): an edit that disappears at the next restart is refused twice.
  Authority is refused a write from a turn without a human saying so. A configurable
  three-level taxonomy was dropped: a flat refusal is understood and testable.
- **The gate is enforcement, not instruction.** A rule asking the model to seek confirmation
  lives in the prompt and can be argued out of it. The authority rule is a content rule on
  proposed file edits, consulted before `autoAllow`, so an instance trusts its file tools
  everywhere else and still stops here. Unattended, the policy answers deny.
- **Its one hole.** The gate inspects file edits. A shell command rewriting the same file is not
  one, so it follows the name-based policy alone: auto-allowing a shell tool reopens what this
  closes and no content rule can shut it again. The real wall is an agent running as another
  user against a store it cannot reach, a feature in its own right.
- **Instructions are saved byte for byte**, as plain text, never through the page grammar: an
  instruction is read by a CLI, and its frontmatter, fences and whitespace mean things the
  product does not own.
- **One content exception: a mission ticking its own `done:`.** A scheduled note carrying
  `until:` must be able to end itself. The permission layer replays the proposed edit against
  what is on disk and allows it only when the sole difference is a date-valued `done` line in
  the frontmatter; the body, which is the prompt, must be byte-identical; everything else in the
  zone requires a human (unattended, denied).
- **Git is optional and first-class.** Without git: plain files, everything works. With git:
  every UI or agent edit is committed cleanly (explicit paths only, never `add -A`, meaningful
  messages). Remote sync is a later optional module.
- **Enforcement lives in the product layer first.** Harness-specific guards (Claude hooks) do not
  port: interactive permissions are driver events surfaced by Adestia, the execution channel is
  env set at the single spawn site, and a CLI-native guard is a declared reinforcement, its
  coverage stated per driver, never the wall itself.
- **Generated layer and workspace layer.** Plugin agent contracts ship with the code that reads
  them and sit under workspace instructions with a defined precedence: the product provides the
  generic, the workspace owns the specific.

### Instruction catalogues

*On the epic `adestia-bibliotheque` this section is redone by the library: components, pinned imports, locks, updates and dependencies. Screens, journeys, entities and decisions are in `docs/systemes/instance/bibliotheque-ecrans.md`, `bibliotheque-parcours.md`, `bibliotheque-donnees.md` and `bibliotheque-decisions.md`; what follows is the earlier text, kept until the epic is delivered.*

Items copied from a git repository, never linked. **Catalogues** on E-11 opens E-12, which
declares repositories (address, ref, optional token never sent back to the browser) and lists
what a scan finds in each.

- The scan goes by **file shape**: any `SKILL.md` is a skill whose folder is the unit, not by
  folder convention (a repository may keep skills outside `.claude/`, `.codex/` and `.github/`).
- An import copies into the zone the **active driver** declares for the item's kind, stamped with
  `MANAGED_MARKER`; a kind with no zone (an agent on `codex-cli`) is shown, greyed, and refused
  with 422. A skill copies whole, `SKILL.md` stamped and other files byte for byte; a single-file
  zone (`CLAUDE.md`, `AGENTS.md`) takes an import only if absent.
- State lives in `<dataDir>/instruction-catalogues.json` (0600, atomic), keyed by item with
  `landedAt`, because the catalogue name and the landed name can differ (`<catalogue>-<slug>` on
  a collision). Provenance is joined to the listing from that store, never written into the copy
  (it would break bit-for-bit identity with the origin).
- Refresh is per catalogue and leaves in place an import the repository stops offering,
  reporting it. Clones sit in `<dataDir>/catalogues/<id>/`, apart from plugin sources: a
  catalogue is files, never a manifest, setup script or server code.
- At boot every catalogue with imports is reloaded by the same gesture as the button, one after
  the other, within a 20 s ceiling (`refreshCataloguesAtBoot`): a repository that does not
  answer leaves the copies and a log line, never a held-up boot. The boot sweep of delivered
  contracts spares the paths an import landed at.
- **A third party's repository is hostile input.** A repo or ref beginning with `-` would reach
  git as an option (`--upload-pack=<cmd>` runs a command): the route answers 400, `fetchSources`
  refuses it without calling git (a declaration saved earlier included), and every positional git
  argument follows `--`, for `extensions.sources` too. A link or special file inside a skill is
  never followed or copied (`copyMarkedTree` copies regular files and directories only); the
  import answer lists what was `skipped`, and a link as the item itself is refused.
- Rejected: a catalogue as `extensions.sources`; folder-convention scanning; provenance in the
  frontmatter; the state in `adestia.config.yaml` (it changes at every import and the file may
  be mounted read-only).

## Memory stores — one memory composed of several places

A domain has shared parts and private ones. On disk that is two trees; on screen it is one tile,
with a mark saying where each card comes from. Stores are declared in `workspace.stores`
(`id`, `path`, `at`, `label`, `hue`, `default`); absent, one store `perso` at `workspace.pages`.

- **A store is a place; a domain composes by union of what each store carries.** The union of a
  one-element set is the identity: the single-store case serializes byte for byte as a memory
  without stores.
- **The logical path never contains the store.** `domaines/cadeaux/idee-x` is a name; the store
  is a fact of location. Moving a card from one circle to another breaks no wikilink, favourite
  or reference.
- **Nor does it contain the filesystem.** A store declares where its bytes are (`path`, absolute
  or relative to the workspace) and where it appears in the tree (`at`, the mount point, default
  the root). Mounting at the root fuses two stores into one folder; mounting deeper segregates
  them into a visible sub-tree.
- **The default store mounts at level 0** and may not declare `at`. `default:` names it, falling
  back to the only store, then to the first declared.
- **Precedence is the default store, then the rest.** The default store is the one this shell
  writes to. Between two shared circles no such claim exists, so deciding would be guessing;
  declaration order is display order only.
- **A collision is never resolved in silence.** Reading: when several non-default stores carry a
  path and the default does not, the bare address is undecidable and the shell navigates to the
  parent folder. Display: both cards are shown, the losing one suffixed with its store's label.
  Two homonymous folders are not a collision: they merge.
- **`?store=` is a qualifier, never a name.** The bare URL is the canonical address and resolves
  by precedence. The qualifier is produced in one place, the folder view's link to a card the
  bare URL does not designate, and falls back to the bare resolution when the named store no
  longer carries the path. The suffix is presentation, only while the conflict lasts, and never
  reaches an address.
- **A URL carries no file extension.** `#/page/domaines/voyages/italie` resolves to `italie.md`
  through the same translator; the `.md` stays on disk and in the API, whose markdown-only rule
  is a security boundary.
- **Writing deduces, or asks.** An existing card goes to its own store. A new one in a folder
  carried by a single store goes to that store. A new one in a folder carried by several is
  refused, with the candidates named, and the question is put to the person.
- **Every store is writable.** What must be handled is the disk refusing (a dataset in `2770` with
  the wrong supplemental group): a 403 naming the store, never an EACCES surfacing as a 500.
- **What executes is not composed.** A scheduled note's body is the prompt of a turn. It belongs
  to the instance, lives beside `root` (`<workspace>/planif`), and is never loaded from another
  store, composed or watched there. `root` is not a store: the agent's instructions, skills,
  planif and cwd sit there. What runs here never comes from a place where a peer writes.
- **A plugin never touches the filesystem.** The core serves logical paths carrying their store.
- **The agent keeps its native file tools, and the stores are declared to them.** Each store's
  directory becomes an additional working root through a declared driver capability
  (`additionalDirectories` for Claude Code, `--add-dir` for Copilot, `writableRoots` for Codex —
  `foreignRoots` are the stores outside the workspace); a driver that cannot do it requires the
  stores under `root` and says so at boot. A filesystem API of the product's own was refused: it
  would cost the agent `Grep` (searching its memory by content) and `Edit`.
- **It is told the mapping.** Its delivered contract (`memory-stores` skill) is generated,
  listing each store's id, label, disk path and mount point, plus the write rule above, only
  when there is more than one store. The rule is carried by the contract, not enforced by the
  tool surface; if the ambiguous case ever needs enforcing it takes one tool ("where do I file
  this?"), never a filesystem API.
- **Provenance is drawn on the card, never in its foot.** A rim in the store's hue around the card
  (45% of the hue mixed into the border) plus a square tab pinned in the top-right corner
  carrying the store's first two letters. The round dot is the status vocabulary
  (`.adestia-stat::before`); the tab is square and lettered so a provenance mark never reads as
  state, and two letters survive being read without colour. A legend under the folder title
  teaches the mapping once, each tab cut to the tab's own shape at the card's own radius, and
  states what the absence of a mark means: the default store carries none.
- **`store` appears in a response only when there is more than one.**

## The agent's name

The agent bears one name, and it appears in three places that agree: the persona written into the
instructions (the `persona-author` skill has the agent ask for a name, a role and a voice and
write them there), `mcp.agentName` (the `ask_<agentName>` and `ask_<agentName>_status` tools
other agents call), and the `x-adestia-caller` header of a calling agent. The grammar of an agent
name is `AGENT_NAME`, `^[a-z][a-z0-9_-]{0,31}$` (lowercase letters, digits, underscore and
hyphen, 32 characters at most, a letter first); `mcp.agentName` is validated at config load as
lowercase letters, digits and underscores, default `agent`. A caller name outside the grammar is
read as `agent`.

## Entities and files

- **Instruction file** — prose the engine reads: the authority file (`CLAUDE.md`, `AGENTS.md`,
  `.github/copilot-instructions.md`), skills (`<zone>/<name>/SKILL.md` and their assets),
  subagents (`.claude/agents/<name>.md`, `.github/agents/<name>.agent.md`). The zones are
  declared by the active driver (`instructionPaths`). The user reads and edits them on E-11; a
  file carrying `MANAGED_MARKER` is refused for edit (409). The core rewrites its own and every
  active plugin's skills and subagents at each boot (`deliverSkills`, `deliverAgents`); the
  agent may edit any of them with its tools.
- **Instruction catalogue and library import** — a git repository declared from E-42 (`id`, `repo`,
  `ref`, optional `token`, `autoUpdate`) and the components imported from it
  (`adestia-bibliotheque-plugin`); stored at schema 2 in `instruction-catalogues.json`
  (`docs/systemes/instance/bibliotheque-donnees.md`). Each import is pinned to a commit, lands its
  members as stamped files in the driver's zones and holds a lock entry per landed file;
  re-landed at the pin at every boot (20 s ceiling), a drifted file repaired; withdrawn by the
  owner (E-40), which removes every landed file; a catalogue is refused removal (409) while a
  component comes from it.
- **Agent name** — see above.

| File | Format | Mode | Written by | When |
|---|---|---|---|---|
| `D/instruction-catalogues.json` | `{"catalogues":[{"id","repo","ref","token?","imports":[{"itemPath","kind":"instruction"\|"skill"\|"agent","landedAt"}]}]}`, 2-space + `\n`; `token` in clear | 0600 | `InstructionCataloguesStore` | declare, import, remove, refresh |
| `D/catalogues/<id>/` | shallow git clone at `ref` (`git init`, `fetch --depth 1`, `reset --hard FETCH_HEAD`) | default | `fetchSources` | first listing of items, Refresh, boot; not removed when the catalogue is deleted |
| `W/<skills zone>/<name>/SKILL.md` + assets | `.claude/skills` (Claude Code), `.github/skills` (Copilot), `.codex/skills` (Codex); `MANAGED_MARKER` inserted after the frontmatter by `stamped`; core skills (`collections`, `copy-block`, `page-author`, `persona-author`, `plugin-author`, `schedule-author`, `skin-author`), `this-instance`, `memory-stores` (several stores only), `<plugin id>-<name>` | default; assets keep their source mode | `deliverSkills` | every boot: managed folders not wanted are removed, wanted ones rewritten |
| `W/.claude/agents/<plugin id>-<name>.md` | subagent markdown, stamped | default | `deliverAgents` (Claude Code only; other drivers declare no `agentsPath`) | every boot; a hand-written file of the same name is kept and logged |
| catalogue imports in a zone | stamped copy of the item | default | `materializeItem` | import, Refresh, boot; spared by the boot sweep via `instruction-catalogues.json` |
| `W/<instruction zone files>` | prose; `CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`, plus agent and skill files not managed | default | the user (`writeInstruction`), the agent | E-11 save |

`D` is `dataDir`, `W` the workspace. A corrupt `instruction-catalogues.json` reads as absent for
what did not parse and writes back only what parsed (`InstructionCataloguesStore.list`).
