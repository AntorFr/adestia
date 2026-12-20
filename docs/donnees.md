# Adestia — data

> Product documentation. On `epic/adestia-qualite`, the target of the epic's framing; on
> `main`, exactly what is built. Stable identifiers, never renumbered: `B-n` (needs), `P-n`
> (journeys), `E-n` (screens, `docs/ecrans.md`), `AD-n` (decisions, `ARCHITECTURE.md`).
>
> Written by the epic `adestia-qualite` (2026-10-15) from the server code at v0.88.0. `B-1`
> says every file on disk and its format stays unchanged: this document is the reference a
> refactoring tranche is checked against.

## Where data lives

Three roots, plus the extension folders. Nothing is held in a database.

- **The config file** — `adestia.config.yaml` in the working directory, or the path given by
  `adestia --config`. Read at boot by `loadConfigFile` / `parseConfig`; a missing file is a
  first run on defaults. `${VAR}` in a value is replaced from the environment; unknown keys
  refuse the boot. E-14 Configuration edits it in place through `settings-file.ts`,
  which writes only keys the catalogue `SETTING_GROUPS` declares (today four:
  `workspace.watch.enabled`, `workspace.watch.polling`, `workspace.watch.intervalMs` and `maxConcurrentTurns`, B-21) and
  keeps comments and layout through `yaml`'s document API. A read-only file (ConfigMap,
  `:ro` mount) is reported by `writability`, not written.
- **The data directory** — `dataDir`, default `./data`, overridden by `ADESTIA_DATA_DIR`
  (`/data` in the image, a declared volume). Everything the product writes for itself:
  conversations, credentials, its own state files, fetched clones. Never the agent's
  working directory.
- **The workspace** — `workspace.root`, default `./workspace`, overridden by
  `ADESTIA_WORKSPACE` (`/workspace` in the image, a declared volume); created at boot if
  missing. The agent's working directory. Inside it, by default: `pages/`
  (`workspace.pages`, the memory), `memory/` (`workspace.memory`), `planif/`
  (`workspace.planif`), and the engine's own instruction folders (`.claude/`, `.github/`,
  `.codex/`, `CLAUDE.md`, `AGENTS.md`).
  - **Memory stores** (`stores.ts`). The memory is the union of the stores declared in
    `workspace.stores` (`id`, `path`, `at`, `label`, `hue`, `default`); absent, one store
    `perso` at `workspace.pages`. A store's `path` is absolute or relative to the workspace;
    `at` mounts it under a logical folder; the default store is the root. A logical path
    never names its store. Stores outside the workspace (`foreignRoots`) are declared to
    the engine on every turn as extra roots (`additionalDirectories` for Claude Code,
    `--add-dir` for Copilot, `writableRoots` for Codex).
  - `workspace.umask`, when set, is applied to the process before the first `mkdir`, and
    is inherited by the engine and everything it spawns.
- **Plugins and skins** — `extensions.pluginsDir` (default `./plugins`, env
  `ADESTIA_PLUGINS_DIR`) and `extensions.skinsDir` (default `./skins`, env
  `ADESTIA_SKINS_DIR`), read-only to the product; the image ships `/app/plugins`,
  `/app/skins` and `/app/skills`. `extensions.sources` adds roots: a `dir` is read where it
  is, a `repo` is cloned into `<dataDir>/extensions/`.
- **Outside the three roots**, not chosen by Adestia: the engine CLI's own state under the
  process `HOME` for Claude Code (sessions, its own settings — the driver sets no home);
  the shell-tools socket in the OS temp directory when `<dataDir>/shell-tools.sock` would
  exceed 100 bytes; and the browser's `localStorage` (`adestia.theme`, `adestia.model`,
  `adestia.tabs`, `adestia.read`, `adestia.rail`, `adestia.order.domains`,
  `adestia.signatures`, `adestia.connect.hidden`), per browser, never sent to the server.

## Entities

Who acts: the **user** through a screen, the **agent** through its file tools and the shell
tools (`rename_conversation`, `new_id`, `find_pages`, `find_archived_conversations`, `unarchive_conversation`, …), the **owner** through the config file
and the environment, a **calling agent** through inbound MCP. No route tells the owner from
a user (see Rules of access).

- **Conversation** — a chat thread of one user. Stored as one JSONL file per conversation
  under that user's hashed directory (`ConversationStore`). From E-16 Chat rail the user
  creates it (first message, or **＋**), archives it and unarchives it from the archived view
  (`adestia-desarchiver-conversation`), nothing more; the agent renames it with
  `rename_conversation`, finds the user's archived ones with `find_archived_conversations` and
  unarchives one with `unarchive_conversation` (AD-desarchiver-2); a turn appends to it. The server
  also answers a rename (`PATCH /api/conversations/:id`) and a delete
  (`DELETE /api/conversations/:id`), which no screen reaches (`ARCHITECTURE.md` › Known
  defects, `deleteConversation`); an archived conversation is not in the live list, and is listed
  by `GET /api/conversations?archived=only` (AD-desarchiver-1). Carries the engine session it resumes
  (`session` line). Belongs to exactly one user; the workspace is shared, conversations are
  not.
- **Context-lost mark** (`adestia-ajouts`, B-22) — not an entity: one optional boolean
  `contextLost` on the **first** agent message the turn writes (the turn writes one per part), when the turn ran on a fresh engine session while the
  conversation carried an earlier one. Written by the server at the end of that turn; read by
  E-16 to draw the marker. Absent everywhere else.
- **Message / turn** — a message is one line of a conversation, `role` `user` or `agent`. A
  turn is one engine run started by a user message; it writes one agent message per part it
  said (`recordOutcome`), the last carrying `stopped`, `error`, `usage`. A message posted
  while a turn runs is filed at once with `after: <turn id>` and read back after that
  turn's answer (`inTurnOrder`). Turns started by the clock or a callback wake run in no
  conversation and write nothing to one.
- **Attachment** — a file a user drops in the composer or on a page. Stored outside the
  workspace in that user's inbox box (`AttachmentInbox`), one folder per upload batch; the
  message keeps only the text the user typed, the agent is told the paths in the prompt
  frame (`frameAttachments`). The agent reads it and may file a copy into the pages; the
  inbox copy is swept after `attachments.ttlMs`.
- **Page** — a markdown file with an optional YAML frontmatter (the first thing in the
  file, between `---` lines), in a store. Typed by its `type:` field; core fields `title`,
  `type`, `ico`, `id`, `couleur`, `status`, `domaine`, `cat`, `tags`, `date`
  (`CORE_FIELDS`, `packages/content`). Its body may hold blocks from the closed vocabulary
  (`:::callout`, `:::app`, `:::row`, `:::gallery`, `:::content`, `:::figures`, `:::table`,
  `:::list`, plus blocks an active plugin teaches; reserved attributes `id`, `w`, `from`,
  `title`, `ico`), and references `[[<type>#<id>]]` or paths. The user edits it in E-4 Page
  (`PUT /api/pages/*`, validated, canonicalised by the content pipeline, refused on
  a vocabulary error or a stale `revision`); the agent edits it with its own file tools,
  unvalidated; a plugin writes through `PagesService.write`. No route deletes a page.
  Addressed by its logical path (`#/page/<path without .md>`).
- **Collection** — a page with `type: collection` and `of:` (the `type` it gathers),
  optionally `groupBy`, `labels`, `into`. The shell draws it as a grid; nothing else is
  stored.
- **Project summary** (`adestia-synthese-projets`) — a page with `type: project-summary`. Frontmatter: `scope` (`children` default, `subtree`, `space`; any other word reads as `children` and is named in a line above the table) and `columns`, a list of lines, one per column, `field | Name | type | edit`, where `type` is `text`, `number`, `date` or `list: A, B, C` and the last part is `edit` or absent. Example: `- budget | Budget | number | edit` and `- phase | Phase | list: Étude, Réalisation, Recette | edit`. The default fields are `project-status` (shown as **Status**; a `text` column, whose values are by convention `Green`, `Amber`, `Red`), `start` and `due` (dates). The values written live in the **project's own page** under the column's field name: a number as a YAML number, a date and a word as a string. Nothing else is stored: no sort, no filter, no cache; the index already carries every project's frontmatter. No migration: the type is new and no existing page carries it.
- **Section / folder** — any folder holding pages is a section (`#/section/<folder>`);
  dressed optionally by its `.folder.md` (`adestia-dossiers`; `INDEX.md` and `<folder>/<folder>.md` are ordinary pages). Homonymous folders of two
  stores merge.
- **Curated brief** — `home/brief.json` in the memory (logical path, default store wins),
  written by the agent when asked; shape `{generatedAt, items: [{ico, title|titre,
  reason|raison, target|cible: {type, path, id}}]}`; read by E-2 Home.
- **Instruction file** — prose the engine reads: the authority file (`CLAUDE.md`,
  `AGENTS.md`, `.github/copilot-instructions.md`), skills (`<zone>/<name>/SKILL.md` and
  their assets), subagents (`.claude/agents/<name>.md`, `.github/agents/<name>.agent.md`).
  The zones are declared by the active driver (`instructionPaths`). The user reads and
  edits them on E-11 Instructions; a file carrying `MANAGED_MARKER` is refused for
  edit (409). The core rewrites its own and every active plugin's skills and subagents at
  each boot (`deliverSkills`, `deliverAgents`); the agent may edit any of them with its
  tools.
- **Instruction catalogue and library import** — a git repository declared from E-42
  (`id`, `repo`, `ref`, optional `token`, `autoUpdate`) and the components imported from it
  (`adestia-bibliotheque-plugin`). Stored at schema 2 in `instruction-catalogues.json`
  (§ What `adestia-bibliotheque` changes); the clone in `<dataDir>/catalogues/<id>/`; each
  import is pinned to a commit, lands its members as stamped files in the driver's zones, and
  holds a lock entry per landed file. Re-landed at the pin at every boot (20 s ceiling) and
  a drifted file repaired; withdrawn by the owner (E-40) — which removes every landed file —
  and a catalogue is refused removal (409) while a component comes from it. `copyMarkedTree` copies regular files and
  directories only: symbolic links and special entries are skipped. A repository
  or ref beginning with `-` (after leading whitespace) is refused by `sources.ts`.
- **MCP server (outbound)** — a server the agent may call. Four origins merged per turn:
  the config's `mcp.servers`, an active plugin's manifest, the screen's own file
  `mcp-servers.json` (only these are editable, from E-10 MCP servers; a name already
  held elsewhere is refused), and the CLI's own config (untouched). Secrets are masked
  (`MCP_MASK`) before reaching the browser.
- **Per-person MCP sign-in** — for a server with `signIn: oauth`: one dynamic client
  registration per server for the instance, one rotating refresh key per (server, person),
  in `mcp-signin.json`; each (server, person) mints from its own key, even when several servers share
  one `tokenUrl|clientId` behind a common gateway. The user connects from the connect card in E-16 Chat rail or from E-10 MCP servers. Per-person
  OIDC refresh tokens for `reboundAudience` live in `user-tokens.json`.
  The return from the authorization server (`/api/mcp/signin/callback`) is accepted only from the identity that began the
  sign-in (`McpSignIn.complete` compares it to the pending flow before any code exchange; a refusal writes no key and leaves
  the pending flow intact), and its end page escapes every received text.
  A plugin whose manifest lists a server in `mcpAccess` (names only, distinct from `mcpServers`, the servers it brings) gets `mcpAccess(request, server)`:
  `{url, token}` minted at each call from the CALLER's own key, `undefined` for a name not declared, a server not `signIn: oauth`, or a person not connected.
  At mount, a declared server the instance lacks is a `degraded` problem `missing-mcp-server`, a non-oauth one `mcp-server-not-oauth`. No route returns a token.
  `GET /api/mcp/signin/:name?then=/path` keeps a same-site path (one leading `/`, no `//`, no `\`, no space) in the pending flow, never in `state`; after a SUCCESSFUL connection the end page goes there. The end page, success or failure, first posts `{server?, ok, problem?}` on the `BroadcastChannel` `adestia.mcp-signin`.
- **Delegation thread** — a conversation opened by a calling agent through `ask_<name>`
  (`DelegationChannel`). Stored like a conversation, under the caller's plain name;
  `task_id` is the conversation id. The calling agent creates and continues it; the
  E-13 Delegations reads it, read-only. In-flight jobs live in memory only.
- **Schedule note and mission** — a markdown file in `planif/` whose body is the prompt of
  an unattended turn; frontmatter `title`, `every` (`30m`, `2h`, `1d`, floor 15 min) or
  `at` (`06:30, 12:30`), `enabled`; a mission adds `until: YYYY-MM-DD`, closed by the agent
  writing `done:` or by the product stamping `expired:`. Written by the owner by hand in the
  workspace or by the agent (skill `schedule-author`; no screen writes one, no write gate
  today); read by the clock (`schedule.enabled`) and the planif plugin (E-23 Planif).
  A mission's log is `memory/missions/<note id>.md`, written by the agent. Run times are
  in `schedule-state.json`.
- **Agent credential** — the engine's token or document, armed from E-15 Cog menu
  (`/api/auth/driver`), stored in `secrets/<driver id>.token`, loaded at boot and handed to
  the CLI by environment variable (`CLAUDE_CODE_OAUTH_TOKEN`, `COPILOT_GITHUB_TOKEN`) or,
  for Codex, written to `codex-home/auth.json`. The browser only sees a state and a date.
- **Skin** — a folder with `adestia-skin.json` (styles, module, icon, scheme, web manifest
  fragment) in a skins root; chosen by `extensions.skin`. Read-only.
- **Plugin and its data** — a folder with `adestia-plugin.json` in a plugins root or a
  source; active per `extensions.apps|features|tools`. Its API is mounted under
  `/api/plugin/<id>/` and receives `workspaceRoot`, `dataDir`, `pages` (a `PagesService`),
  `scheduleEnabled`, only the secrets it declared, and — if it declares `mcpAccess` names — a `mcpAccess(request, server)` closed on those names (see Per-person MCP sign-in). Its data lives in pages (most
  plugins, through `PagesService`) or in `<dataDir>/<plugin id>/` (`listening-post`:
  `queue.json`), and atelier and voyages keep the state of their screens' gestures beside the
  file they draw (`workbook-state.json`, `workbook-layout.json`, `voyage-state.json`); the bundled plugins' files are listed in Files on disk. The planif plugin (E-23 Planif) reads `<workspace>/planif` (hard-coded, not
  `workspace.planif`) and `schedule-state.json`.

## Files on disk

`D` = data directory, `W` = workspace root, `S` = a store's directory. "default" mode means
created under the process umask. `userhash` = `sha256(userId)` hex, first 16 characters
(`userDirectory`); `userId` is `local` in `none` mode, the proxy header value, or the OIDC
subject.

| Path | Format | Mode | Writer | Readers | Written when |
|---|---|---|---|---|---|
| `D/conversations/<userhash>/<uuid>.jsonl` | JSONL, append-only. Lines: `{"type":"meta","id","title","updatedAt"}` at creation and on rename; `{"type":"meta","id","archived":bool}` on (un)archive; `{"type":"session","sessionId","at"}`; `{"type":"message","id","role":"user"\|"agent","text","at",…}` with optional `tools:[{name,target?,ok?}]`, `signatures:[{id,kind:"consent"\|"grant",url,expiresAt?}]`, `stopped`, `error`, `usage:{contextTokens?,outputTokens?}`, `turn`, `after`, `contextLost:true`. Later meta lines win field by field. After `compact`: one meta line (with `updatedAt` of the last message, `archived`, `sessionId` if any), one session line without `at`, then messages in reading order | default | `ConversationStore` (chat routes, turns, `rename_conversation`, `unarchive_conversation`) | `ConversationStore`, `ShellToolsService` | each message, turn end, rename, archive, unarchive (screen or agent); rewritten whole by `compact` at the end of a turn that called `rename_conversation`; removed by delete |
| `D/delegations/conversations/<caller>/<uuid>.jsonl` | same JSONL; `<caller>` is the `x-adestia-caller` header if it matches `^[a-z][a-z0-9_-]{0,31}$`, else `agent`; title = first line of the request, cut at 60 characters | default | `DelegationChannel` | `DelegationChannel` (`ask_*`, E-13 Delegations) | each ask and its answer |
| `D/inbox/<userhash>/<batch uuid>/<safe name>` | the uploaded bytes; name via `safeName` | default | `AttachmentInbox.store` | the agent (box declared as a root) | upload |
| `D/inbox/<userhash>/owner.txt` | two lines: display name (or id), then user id | default | `AttachmentInbox.store` | a person tidying | every upload batch that stored a file |
| (sweep) | a batch older than `attachments.ttlMs` (default 24 h, `0` never) by its own mtime is deleted; top-level folders not named like a box are deleted whole when old; an empty box and its `owner.txt` stay | — | `AttachmentInbox.sweep` | — | at each upload, before storing |
| `D/secrets/<driver id>.token` | the credential, trimmed, one line + `\n`; `savedAt` is the file's mtime | 0600 | `SecretStore.write` (arming; Codex refresh via `onCredentialRefreshed`) | `SecretStore.read` at boot | arming, re-store; deleted on disarm |
| `D/secrets/mcp-refresh.json` | `{"<tokenUrl>\|<clientId>": "<refresh token>"}`, 2-space indent + `\n` | 0600 | `FileRefreshStore` | `FileRefreshStore`, drivers' `McpTokens` | each rotation of a config/plugin server's refresh token |
| `D/secrets/mcp-refresh.json.broken` | the previous file, set aside | as it was | `FileRefreshStore` | a person | when the file parsed to something not a map |
| `D/mcp-servers.json` | `{"servers":[McpServerConfig…]}` — `name`, `cliName?`, `identity?`, `signIn?`, `background?`, `command?`, `args?`, `url?`, `env?`, `headers?`, `auth?{tokenUrl,clientId,clientSecret?,refreshToken?,scope?,audience?}`, secrets in clear; 2-space indent + `\n` | 0600 | `McpStore.save` | `McpStore.list` (boot, routes, each turn via cache) | add / edit / delete on E-10 MCP servers |
| `D/mcp-signin.json` | `{"registrations":{"<server>":{clientId,clientSecret?,authorizationEndpoint,tokenEndpoint,redirectUri}},"keys":{"user\|<server>\|<userhash>":"<refresh token>"}}`, 2-space + `\n` | 0600 | `McpSignIn` | `McpSignIn` | first sign-in to a server, each completed sign-in, each rotation |
| `D/user-tokens.json` | `{"<subject>":{"refreshToken","accessToken?","expiresAt?"}}` (`expiresAt` epoch ms, already early by 60 s), 1-space indent, no final newline. Access tokens are written too, and the module note says so | 0600 (temp created 0600) | `UserTokens` | `UserTokens` | login (`remember`), each refresh, drop on a refused refresh. Only in `oidc` mode with `reboundAudience` |
| `D/mcp-servers.json` (existing, E-10's) | one more writer: `library-pass.ts`, through `mcp-store.ts` | as today | `mcp-store.ts` | E-10 and the engine | authorise, withdraw, update that changes a program, removal |
| `D/catalogues/<id>/` | shallow git clone at `ref` (`git init`, `fetch --depth 1`, `reset --hard FETCH_HEAD`) | default | `fetchSources` | `scanCatalogue`, `materializeItem` | first listing of items, Refresh, boot. Not removed when the catalogue is deleted |
| `D/extensions/<sourceName(repo)>/` | shallow git clone at `ref`; name derived from the whole URL | default | `fetchSources` | plugin and skin discovery | every boot; a failed fetch keeps the cached copy |
| `D/schedule-state.json` | `{"lastRun":{"<note id>": <epoch ms>}}`, 2-space, no final newline | default | `writeState` (`Clock`) | `Clock`, planif plugin (E-23) | when a note is first seen, runs, or is reported missed |
| `D/shell-tools.sock` | unix socket, newline-delimited JSON-RPC (MCP subset) behind a `bridge/hello` token | 0600 (chmod after listen) | `ShellToolsService.start` | engines through the bridge | boot; unlinked at close and before listening. Falls back to `<tmpdir>/adestia-<sha256(dataDir)[:8]>.sock` past 100 bytes |
| `D/shell-tools-bridge.mjs` | fixed JS source (`BRIDGE_SOURCE`), no secret | default | `ShellToolsService.start` | engines (stdio MCP server) | every boot |
| `D/copilot-home/` | Copilot CLI home (`COPILOT_HOME`): its config, sessions, SQLite; plus `adestia-mcp.json` `{"mcpServers":…}` with tokens (0600) and `adestia-tool.mjs` (shell transport) | CLI's / 0600 / default | Copilot CLI, `CopilotDriver` | Copilot CLI | per turn |
| `D/codex-home/` | Codex CLI home (`CODEX_HOME`): `auth.json` (0600, from the stored credential), sessions, state | CLI's / 0600 | Codex CLI, `materialize` | Codex CLI | arming, boot, per turn |
| `D/<plugin id>/…` | plugin-owned; among the bundled plugins only `listening-post/queue.json` = `{"version":1,"dropped":{},"dismissed":{}}`, 1-space, no final newline, atomic | default | the plugin's API (`lib/store.mjs`) | the plugin | a link dropped, a candidate dismissed or restored on E-27 Listening post |
| `S/**/*.md` (default `W/pages`) | page: markdown, frontmatter optional | default | pages route (canonical serialisation), `PagesService.write`, the agent | pages routes, `find_pages`, plugins, the watcher | save; agent and plugin writes |
| `S/**/<other files>` | any (images, PDF…); served read-only by `/api/files` | default | the agent, plugins | files routes | outside the product's routes |
| `S/**/assets/workbook.json` | atelier workbook, JSON (contract: plugin skill `workbook-json`); found under any `assets/` | default | the agent — its file tools, or the atelier MCP server (`mcp/serveur.mjs`, 1-space indent + `\n`); never the screen | atelier API, E-25 Atelier | when the agent is asked |
| `S/**/assets/workbook-state.json`, `workbook-layout.json` | beside a workbook: `{"fait":{"<step key>":"<ISO time>"}}` and `{"poses":{…},"bandes":{…}}`; 2-space indent, no final newline | default | atelier API (`POST /state`, `POST /layout`, through `PagesService.write`) | atelier API, E-25 Atelier | a step ticked or a band moved on E-25 Atelier |
| `S/**/assets/voyage.json` | trip, JSON (contract: plugin skill `voyage-json`) | default | the agent; the plugin never writes it | voyages API, E-26 Voyages | when the agent is asked |
| `S/**/assets/voyage-state.json` | beside a trip: `{"items":{"<item id>":{…gesture, "ts":"<ISO time>"}}}`; 1-space indent, no final newline | default | voyages API (`POST /state`, through `PagesService.write`) | voyages API, E-26 Voyages | a card confirmed, moved or dismissed on E-26 Voyages |
| `S/**/assets/<name>.parcours.json` | walk, JSON (contract: plugin skill `parcours-json`): `reperes[]` written by the agent, the `trace` block by a router the agent runs. The GPX is not stored: `GET /api/plugin/parcours/gpx` builds it on each download | default | the agent | parcours API, E-28 Parcours map | when the agent is asked |
| `S/**/assets/veille.json`, `veille/assets/<slug>.transcript.txt` | listening-post sources (JSON, contract: plugin skill `veille-json`); transcripts, one `[hh:mm:ss] text` per line | default | the agent (sources by hand; transcripts through the plugin's `tools/listening-post.mjs transcris`) | listening-post API, E-27 Listening post | when the agent is asked |
| `S/home/brief.json` | `{generatedAt, items:[…]}` (see Entities); invalid JSON reads as absent | default | the agent | `/api/home/brief` | when the agent is asked |
| `W/planif/<id>.md` | schedule note, frontmatter read line by line as strings | default | the owner by hand, the agent; the product writes only `expired: YYYY-MM-DD` and, from E-23's switch, `enabled: true\|false` (`stampField`, guarded by the note's revision) | `Clock`, planif plugin (E-23) | expiry stamp is written before the final turn; the switch writes on a click |
| `W/.claude/settings.local.json` | Claude Code's own settings JSON; "Always" adds the engine's suggested rule (`destination: 'localSettings'`) to its permissions | the CLI's | the Claude Code CLI, from its own suggestion that Adestia hands back untouched (`claude-code/driver.ts`, `updatedPermissions`); Adestia never writes it. Codex writes its own `.rules` file instead | the Claude Code CLI, every turn | "Always" on E-17 Permission question, under `permissions: ask` |
| `W/memory/missions/<note id>.md` | markdown log, free form | default | the agent | the agent | each mission run |
| `W/<skills zone>/<name>/SKILL.md` + assets | `.claude/skills` (Claude Code), `.github/skills` (Copilot), `.codex/skills` (Codex). `MANAGED_MARKER` inserted after the frontmatter by `stamped`. Names: core skills as shipped (`collections`, `copy-block`, `page-author`, `persona-author`, `plugin-author`, `schedule-author`, `skin-author`), `this-instance`, `memory-stores` (several stores only), `<plugin id>-<name>` | default; assets keep their source mode | `deliverSkills` | the engine, E-11 Instructions | every boot: managed folders not wanted any more are removed, wanted ones emptied and rewritten; hand-written folders untouched |
| `W/.claude/agents/<plugin id>-<name>.md` | subagent markdown, stamped | default | `deliverAgents` (Claude Code only; other drivers declare no `agentsPath`) | the engine, E-11 Instructions | every boot; a hand-written file of the same name is kept and logged |
| catalogue imports in a zone | stamped copy of each member (skill: whole folder, `SKILL.md` stamped, other files byte for byte, links rewritten); single-file zone (`CLAUDE.md`, `AGENTS.md`) only if absent; shared files of a plugin in `.adestia/library/<catalogue>/<name>/`, outside any zone | default | `library-land.ts` | the engine, E-11 Instructions | import, boot (re-landing at the pin); spared by the boot sweep via the lock |
| `W/<instruction zone files>` | prose; `CLAUDE.md` / `AGENTS.md` / `.github/copilot-instructions.md`, plus agent and skill files not managed | default | the user (`writeInstruction`), the agent | the engine | E-11 Instructions save |
| `adestia.config.yaml` | YAML; the product writes only catalogue keys | as the file is, but a rename replaces it with a default-mode file | `applyChanges` / `replaceContents` | `loadConfigFile` | E-14 Configuration save; boot and restart read it |

## Rules of access

- `auth.mode: none` — every request is the fixed user `local`; `host` defaults to
  `127.0.0.1`, and a non-loopback bind logs a warning.
- `auth.mode: proxy` — the identity is the `proxy.userHeader` header (default `remote-user`),
  groups from `proxy.groupsHeader`; a missing or doubled header is 401. The product trusts
  whatever reaches it.
- `auth.mode: oidc` — identity in the HMAC-signed cookie `adestia_session` (lifetime
  `sessionTtlMs`, default 12 h; secret `sessionSecret`, else random per process, so a
  restart signs everyone out); `allowedGroups`, when set, refuses the others: `/auth/callback`
  gives them no session, only the short signed cookie `adestia_refused` (`displayName`,
  `userId`, the `id_token` as logout hint; ten minutes, `httpOnly`, `sameSite: lax`), which
  `GET /auth/refused` reads and `POST /auth/logout` clears. `auth.oidc.postLogoutRedirectUri`
  (default: origin of `redirectUri` plus `/`; `""` sends none) is where the provider returns
  the browser after ending its session.
  Each signed cookie (`adestia_session`, the login cookie, `adestia_refused`) carries a `kind`
  (`session`, `login`, `refused`); a cookie of another kind than the one read is treated as absent
  (no session, never a 500). A session cookie signed before `kind` existed has none and stays valid.
- Every signed-in identity can use every route: there is no owner/user distinction and no
  group check beyond `allowedGroups` — arming the credential, editing MCP servers, settings,
  catalogues, instructions, restarting, reading every delegation.
- Conversations are per user: the hashed directory is the only partition, applied by every
  chat route through `identityOf`; attachments are partitioned the same way.
- `/mcp` (and `/mcp/`) is outside the session gate and gated by its own bearer `mcp.token`
  (constant-time compare); `mcp.enabled` without a token refuses the boot. The caller name
  that separates delegation threads is self-declared by a header, so it separates threads,
  it does not authenticate callers.
- `/callback` is public and grants nothing: a content-free `{from, job_id}` that only wakes
  the agent after the named outbound server confirms the job.
- A plugin API receives only the secrets its manifest declares, but also the absolute
  `dataDir` and `workspaceRoot`, and runs in the server process. Declaring a name in `mcpAccess` lets it act on that MCP server as whoever calls it: the same trust level as secrets.
- In `permissions.mode: open` (the default) the engine runs unasked — Claude Code with
  `bypassPermissions`, Copilot with `--allow-all-tools`, Codex with `danger-full-access` —
  in the workspace, as the same OS user as the server, with `process.env` plus its
  credential. As a fact of that process model it can read whatever that user can read:
  every file of the data directory (0600 does not stop the same user), the config file, and
  every environment variable, including values the config pulls in with `${VAR}`. *To be
  verified*: whether any engine applies a sandbox of its own in this posture, and what a
  given deployment (container, mounts, network policy) leaves reachable.
- The engine is handed only short-lived tokens per turn (`callerToken`, `serverTokens`);
  delegated turns get none.

## Robustness and evolution

- **Readers that tolerate damage.** `ConversationStore.read` skips a line that does not
  parse (a crash mid-append). `McpStore.list` and `LibraryStore.list` read an
  unreadable or corrupt file as empty and drop entries that do not validate — the next save
  writes back only what parsed. `McpSignIn` and `UserTokens` read absent or corrupt as
  empty, and their next write replaces the file. `readState` (schedule) reads corrupt as no
  runs, so every note is re-dated rather than run. `FileRefreshStore` tells three cases
  apart: absent (empty), corrupt (moved to `.broken`), unreadable (refuses to write).
  `SecretStore.read` reads an error or an empty file as no credential. `readSchedule` skips
  an unreadable note and disables one it cannot parse, with its `problem`. The brief reads
  invalid JSON as absent. The config file is the exception: invalid YAML or values refuse
  the boot, and E-14 Configuration refuses to write a file that no longer parses.
- **Atomic writes (temporary file then `rename`).** `SecretStore.write`, `McpStore.save`,
  `FileRefreshStore.save`, `McpSignIn`, `UserTokens`, `LibraryStore`,
  `writeState`, `ConversationStore.compact`, the pages route and `PagesService.write`
  (temporary `.<name>.<uuid>.tmp` beside the target, same store), `replaceContents` for the
  config (falls back to an in-place write on `EBUSY`/`EXDEV`, a single-file mount), and
  `listening-post`'s queue. Not atomic: conversation appends (by design), inbox files and
  `owner.txt`, the `expired` stamp, delivered skills and agents, catalogue imports,
  instruction saves, the bridge, Codex's `auth.json`, Copilot's `adestia-mcp.json`.
- **No schema version, no migration.** No file the server writes carries a version, and no
  code migrates a stored format. Versions exist only outside the server's data:
  `schemaVersion` in plugin and skin manifests (validated at discovery) and `version: 1` in
  `listening-post`'s `queue.json` (written, never read). Formats have changed by being
  read leniently (later meta lines win, the brief accepts `titre`/`raison`/`cible`), not
  by migration.
- **The rule for this epic.** A refactoring keeps every path, file name, key, line type,
  indentation, final newline and file mode above byte-compatible, and keeps each reader's
  tolerance as it is — defects included, written down rather than fixed.

## What `adestia-pages` changes

No entity is added. A Page stays one markdown file. Three things change in its **body grammar**,
none in the frontmatter:

- **Containers** (AD-32): `section` and `columns`/`col` join the closed vocabulary; they hold blocks and
  nest by fence length (a container's fence is longer than its children's). The validator keeps their text and reports `container-depth`, `columns-count`, `columns-content` and `col-outside-columns`. `closed=fold` is the section's only attribute of its own; the reader's fold toggle is never written. A page without them is identical to today's.
- **Display variants** (AD-35): a new value of `view` on existing blocks, and only that; an
  unknown value falls back to the block's default view, never to an error.
- **Block data** keeps its line formats (AD-33); the forms read and write them.

Templates (AD-36) are page seeds shipped with the core or a plugin: files copied at creation, not stored data. A seed carries a `template:` frontmatter key (`name`, `image`, `description`) read by the template sheet only; it is dropped when the page is created and is not a page property.
**Declarations read by E-34, E-35, E-36.** Each block spec (the core's table, and a plugin's block in its extension contract, `packages/schemas`) declares, beside its attributes: a `name`, a one-line `line`, an `image` (a small picture of the block, one per `view` value), a `group` (`Text`, `Data`, `Layout`, `Project`, or the plugin's name) and its `fields` (AD-33) and `view` set (AD-35). Labels and lines are localised in `en` and `fr` like the rest of the shell; a plugin that gives none shows its identifier. A template's `name` and `description` are a string or an `{en, fr}` pair; its `image` is a path relative to the template file, served by the shell like the plugin's other static assets.
**Page name at creation (E-36).** The title typed by the user is the page's `title`; the file name is that title lowercased, accents removed, runs of anything but letters and digits turned into one `-`, plus `.md`, written in the open folder. **Which store**: E-3's route (`#/section/<folder>`) names no store, so E-36 takes none from it and offers no store choice: the page is written in the first store that holds the open folder and lets the user write in it, tried in this order: the default store, then the others as declared in `workspace.stores`. A store **holds** a folder when that folder exists as a directory in it (a folder that is only the logical parent of a mount `at` is held by no one, and a folder that belongs to an app that absorbs it is left out of `writableFolders`); it **lets the user write** when the server's write-access check on that directory passes (`fs.access` with `W_OK`: an unwritable mount or a read-only ConfigMap fails it). Pages have no such check today — a page save simply fails at the file system, hence E-36's "write refused" — so this one is new and belongs to the server, not the shell: the shell's page index, the read E-3 already draws from (E-3 has no read of its own), gains one field, `writableFolders`: the folders where that check passes in some store, computed by the server whenever it builds the index, so refreshed with it and not by any other read; E-3 shows **New from template** for the open folder only if it is listed. The index changes shape by that one field and no route is added (AD-36). It is a hint only, and the write itself, atomic like every page write, is the verdict (a refusal after the hint gives "write refused"). That same store gives the right to write, and **New from template** is shown only if one exists; a folder held only by read-only stores hides the button (E-3). The default store is never given a folder it does not hold. One exception, for a fresh instance: a default store whose directory does not exist yet counts as writable when its nearest existing ancestor is a directory the server may write in; the root is then in `writableFolders`, and the first folder created makes the store directory. A read-only ancestor, or a store that is not the default, keeps refusing (403). **Collision** is judged on the logical path across the union of stores, since a logical path never names its store: if that file exists in any store, **name already taken** is said under the field and nothing is written: no numbering, no overwrite. A title that leaves an empty slug is refused in the same place.
**How the shell receives the declarations (AD-36).** The block specs and templates travel by the plugin manifest, as every other facet: `adestia-plugin.json` gains a `gallery` record (the declarations above, keyed by block name: `name`, `line`, `image`, `group`, then optionally `fields` and `view`; the existing `blocks` key stays the path of the rendering module and `vocabulary` keeps the grammar specs, so nothing is renamed, and the entry's `fields` is the block's form, distinct from the top-level `fields` of page types) and a `templates` list of paths under the plugin's folder (`templates/*.md`), validated in `packages/schemas/src/plugin.ts` with the rest of the manifest; the core's own are the same shapes in a table of the web package. The shell lists them from the manifests it already loads, and reads a template file through the plugin's static assets route; no new route.
Rights are those of pages: whoever may write the page may use the gallery, the forms and the containers. **Who may write a page** is what E-4 already says: a page may be written exactly when E-4 opens it for editing, that is, when the page is editable (E-4's read-only state, which today is a page with a block Adestia does not know); the store is not asked, since pages have no write check (above) and a save refused by the file system already gives E-4's failed state. So **Add block** (E-34) and **Edit data** (E-35) are shown with the **Edit** control, hidden with it, and nowhere else. **Creating** a page from a template needs the right to write in that folder: where the store is read-only, or the folder belongs to an app that absorbs it, **New from template** is not shown (E-3), and a write refused after the fact still gives E-36's "write refused" state.
**Project blocks (B-29, AD-etat-projet-1 to 3)**, declared by `project-management` (`gallery` entry: group `Project`; `vocabulary` for the grammar):

| Block | Body | Attributes | Form (E-35) | Reads |
|---|---|---|---|---|
| `progress` (A) | none (`content: empty`) | `depth=children\|subtree` (default `children`), `view=tiles\|bar` (default `tiles`) | none: only the settings (E-6) | `finished` of every page `under` the block's folder, **not** the page carrying the block |
| `milestones` (B) | one line per milestone: `- Label: 2026-11-20` or `- Label: 2026-11-20 — done` | `view=list\|cards` (default `list`) | rows of *Milestone*, *Date*, *Done* | its own lines |
| `risks` (C) | one line per risk: `- Label: High — Marc` | `view=table\|cards` (default `table`) | rows of *Risk*, *Level* (`High`, `Medium`, `Low`), *Owner* (optional) | its own lines |

`progress` shows three figures: **Progress** (finished ÷ all pages in scope, rounded down, with "5 of 8 sub-pages done"), **Late** (open pages whose `due` has passed, by the `classify` of E-31) and **Next due** (the open page with the nearest `due` from today on, by name and distance); with no page in scope it says so in one sentence. The tiles carry the first as a meter under its figure; `view=bar` draws it as one meter line with its caption. The distance is written in the reader's language (« in 20 days »). A milestone is *done* when its line says so; one not done whose date has passed is *late* (E-31's dashed outline and the word, never amber; late wins over next); among the others not done, the first is *next*; the rest are *planned*. A risk level outside the three, a milestone date that is not a date, a line without its colon: the line is kept, named under the block and shown in **Raw**, never guessed. Empty `milestones` and `risks` show one sentence that names **Edit data**. The `timeline` gains `view=bars|list` (default `bars`, today's drawing); its other attributes and lines do not change, and the written file is the same bytes whichever view is chosen.
**Page index field (AD-etat-projet-3).** `GET /api/pages/index` answers `{ entries, stores? }` today; it gains `writableFolders: string[]`, the logical folders (`''` for the root) held by a store where `fs.access(dir, W_OK)` passes, computed in the same handler on each call (a folder is a directory of a store, as in E-36's rule above), always present, `[]` when none. `useInstance.ts` keeps it with the entries. Nothing else about the index changes, except `folders` of `adestia-decouverte` (below).
**The shipped template.** `plugins/project-management/templates/project-status.md` and its picture `project-status.svg`. Frontmatter: `template: {name: {en: Project status, fr: État du projet}, image: ./project-status.svg, description: {en: …, fr: …}}`, `type: project-management`, `project-status: Green`. Body, in this order: a `:::section{title="Summary"}` holding one line of prose; a `:::::columns` of two `::::col` (a container's fence is longer than its children's, AD-32), the first holding `:::progress` then `:::milestones`, the second `:::risks`, each of the two written blocks starting with a single `-` line (an empty flow is refused); then `:::timeline{depth=children source=children}`. No dated placeholder: the derived blocks fill from the folder, the two written ones start empty with their sentence, so a page created today does not carry stale dates.

## What `adestia-decouverte` changes

**Creations (AD-37).** A creation is a declaration, not stored data: `{id, label, line, icon?, where?, action}`. `label` and `line` use the text shape of `gallery` (`string | {en, fr?}`); `where` is `home`, `folder` or both (default); `action` is exactly `{template: "templates/<file>.md"}` (a template the same plugin ships); the core's table alone also has `{folder: true}` (a name sheet, then `POST /api/folders`), which a manifest cannot declare and `parsePluginManifest` refuses. The core's own are a table of the web package like `CORE_TEMPLATES`: `folder`, and `page` (B-nouvelle-page-1), whose `action` is a `template` naming a core seed (`core/page` in `CORE_TEMPLATES`: frontmatter `template:` with a name and a line (en and fr), no image, no `type`, empty body) instead of a plugin file; a manifest cannot declare that form, and `page` is offered only where the folder can be written (a core-only flag `writableFolderOnly` on its declaration, which a manifest cannot carry either; never on the home). The plugin manifest `adestia-plugin.json` gains a `creations` list, validated in `packages/schemas/src/validate.ts` (`parsePluginManifest`) with the rest and copied by `packages/server/src/extensions.ts` and `packages/web/src/plugins/loader.ts` like `templates`; a malformed list refuses the plugin (E-19), as for every other key. A plugin shipping only `creations` stays loaded. A `template` creation names a file of the plugin's `templates/` folder; it need not also be listed in the manifest's `templates` key (that key puts the template in E-36's own gallery, the creation puts a button on the **+**), and a plugin may do both.

**Folders (AD-38).** Today a folder exists only because a page is written in it. A new folder is a directory made in the first store that holds its parent and lets the user write there (E-36's rule), named by the user with E-36's slug rule; a name already taken, in any store, is refused. `GET /api/pages/index` gains `folders: string[]` (always present, `[]` when none), the logical folders that exist as directories including empty ones, so the home and E-3 show a folder that holds no page yet. Whoever may write in the store may create a folder, as for a page; 403 is that store check failing. One new route, `POST /api/folders` `{path}` → 201, 409 (taken), 403 (refused), 400 (bad name).

**Renaming a folder (AD-39, B-35).** *Built: the route, and the Rename control that calls it (E-3, E-38).* `POST /api/folders/rename` `{path, name}` → 200 `{path, unrewritten}` (the new logical path; the count of pages whose link could not be mended), 404 (no such folder), 409 (taken), 403 (refused), 400 (bad name), 422 (not renamable, with a reason). `name` is the new last segment, under E-36's slug rule: the parent does not change. The folder must be held by exactly one store, which lets the user write (E-36's rule, on the folder and its parent: the client draws the button only when both are in `writableFolders`); a folder held by several stores, a mount `at`, a folder an active app absorbs or owns (`absorbs`, `folderRoute`), and a folder a configuration key names (`workspace.*`, e.g. the hard-coded `planif/`) are refused with 422, since renaming them would break what points at them by name. Order of work, one directory `rename` (atomic on one volume) then the links: (1) judge, (2) rename the directory, (3) rewrite, in every writable store, each page whose body holds a **path link into the old folder** — `[[old/…]]` wikilinks (`[[old/page:label]]` keeps its label) and markdown links to `old/…` — to the new path, one atomic write per page, keeping its frontmatter bytes; a page that cannot be written (read-only store) keeps its old link and is **counted in the answer** (`unrewritten: n`), the rename itself is not undone. References `type#id` and block references are unchanged: they carry no path. Pages and sub-folders inside the folder move with the directory, relative links among them and `assets/` stay valid. The index and the watch (`watch.ts`) see the change as a delete and a create: the client reads the index again. Not tracked: addresses the user keeps outside the workspace (browser bookmarks); the tabs the shell holds (`adestia.tabs`) are conversation ids, never page paths, so nothing in them needs rewriting. *Places holding a page path by name, decided now*: the shell's tabs (conversation ids only, nothing to rewrite); the links in page bodies (rewritten, above); conversation attachments name a path only in the prompt of a past turn and are not rewritten; favourites and `config` keys that name a renamed folder are refused upstream (a configured folder is 422). A further place the tranche finds is rewritten with the others, not dropped; the cost on a large workspace is one pass over the page bodies, measured by the tranche's test, not a decision.

**Which links are rewritten, exactly (`adestia-decouverte-renommer`).** A page's *body* is read with the content package's own parser, and each match is replaced **at its source position**, so nothing else in the file moves by a byte: the frontmatter (not read, not rewritten; a path held in a frontmatter field is outside this tranche), code spans, fenced code and `:::` block bodies' code are never touched, and a link written inside them stays as the example it is. A match is a link whose path part is the old folder path or begins with it followed by `/`, compared segment by segment and case-sensitively (`old` never matches `older/`). Forms: `[[old/page]]`, `[[old/page:label]]` (the label is kept as written), `[[old/page#anchor]]`; markdown `[text](old/page.md)`, `![alt](old/img.png)` with an optional `#fragment` or `?query` kept; a leading `/` kept; a relative destination (`../old/page.md`) is rewritten when it resolves into the old folder from the page that holds it, by replacing the one segment, so the `../` prefix is kept. Only the old prefix is replaced by the new one; the tail, the suffix and the quoting are copied. A link with a scheme (`https:`), a `type#id` reference and a bare `#anchor` are never matched. A page counts once in `unrewritten` however many links it holds: it is counted when a matching link sits in a page of a read-only store, or when the write of a page fails (the failure is logged, the pass goes on). A page with no match is not read twice nor rewritten (no write, so no change of its modification time). The rewrite pass covers the pages of every store the user may write, the renamed folder's own pages included (their links to a sibling of theirs are not matched; a link from inside the folder to itself by its old absolute path is).


**Creations of the official plugins (B-34, reviewed 2026-11-19, validated by Monsieur 2026-11-20).** A plugin gets a creation only if a person can usefully make its page by hand from a template; the template is a file of its `templates/` folder.

| Plugin | Creation | Why |
|---|---|---|
| `project-management` | **Project status**, its existing `templates/project-status.md` | It already ships it for E-36; the + button shows it from the home too |
| `journal` | **Journal** (`templates/journal.md`, `type: journal`, the cover page of a journal) | Created in the chosen folder (E-36's Folder field), the cover page `<folder>/<slug>.md` is the page *beside* the folder `<folder>/<slug>`, which the plugin already reads as that folder's journal (`journalFolder`, `plugins/journal/web/model.js`); no folder is made at creation, the first entry made in the journal's own screen creates it. A person can write the cover by hand |
| `todo` | **Liste de tâches** / *Task list* (`templates/task-list.md`, a page whose body holds the plugin's `:::checklist` block; no `type: tache`) | The page carries the tasks of the folder where it is created, added from the page itself through the block (a task is already created from the Todo screen); Monsieur chose this over a single-task template (2026-11-20) |
| `meals` | none | A `meals` page is a period whose frontmatter fixes dates, sections and a data file: not written by hand |
| `voyages` | none | A trip is a `voyage.json` in a page's assets, read by the plugin; no page to write by hand |
| `parcours` | none | A route is a `.parcours.json` file, assembled from a GPX; made by a tool, not by a template |
| `atelier` | none | Pieces and cuts come from a `workbook.json` of the workshop; a woodwork page is not created by hand |
| `listening-post` | none | Its queue is fed by followed sources and dropped links; it has no page a person starts blank |
| `planif` | none | A schedule note is made when the agent sets a turn to run on its own (E-23), not from a blank page |
| `scan` | none | A reader in the composer: it makes no page |
| `web` | none | A headless-browser tool for the agent: it makes no page |

The two new templates (`journal.md`, `task-list.md`) are built by the tranche of the plugins, with the picture E-36 asks of each (`image`), like `project-status`. Both shipped files and their pictures sit in the plugin's `templates/` folder (`plugins/journal/templates/journal.md` + `journal.svg`, `plugins/todo/templates/task-list.md` + `task-list.svg`); the todo template needs no plugin code beyond the `checklist` block it already contributes, which files a new task in the folder of the page that carries it (checked in `plugins/todo/web/blocks.js`, 2026-11-20), so Monsieur's choice stands. As each plugin's manifest also lists them in `templates`, they show in E-36's own gallery too (decided: one declaration each, `creations` + `templates`). If the review of a template shows that it cannot be written without the plugin's code, the plugin drops out of the list; B-34 holds either way.

## What `adestia-dossiers` changes

**The folder settings file (AD-40).** A folder gains one optional file, `<folder>/.folder.md`, **front matter only**: `title` (name shown), `ico` (a shell icon name such as `file-text`, drawn as that pictogram on the folder's tile in E-3 and on its card on the home; any other value is a glyph, drawn as text) (one of the twelve named hues), `app` (a plugin id, as before), `attachments` (`false` hides the brick; absent or `true` shows it), `page` (the file name, relative to the folder, of its replacement page). Unknown keys are kept on disk, ignored, and left alone by every write. It never holds content: a write with a body is refused (400), a body found on disk is ignored; it is not a page, not a file, not an attachment. It is created by the first settings write, never by creating a folder (AD-38 unchanged). Where a folder is held by several stores, the file read is the one of the first store holding it that has one; a write goes to **that same store** when a file already exists (403 if that store cannot be written, so the revision returned is always the one of the file read), and otherwise to the first store that holds the folder and can be written (E-36's rule).

**What reads and writes it.** One module of the server, `folder-settings.ts`, reads `.folder.md` of every folder (one read per folder, cached by the watch like the page index) and is the only place that names the file; it is the single, narrow exception to the refusal of dotted names (`stores.ts` listing, `files.ts`, `watch.ts`, uploads and the page routes keep refusing every dotted segment; the page routes now refuse `.folder.md` explicitly, since `safePagePath` did not test dots). `GET /api/pages/index` gains `folderSettings: Record<string, {title?, ico?, couleur?, app?, attachments?, page?, revision}>`, keyed by logical folder (`revision` is the hash of the file's bytes as read, `""` for a folder with no file: the value the screen sends back), always present, `{}` when none; `folders` (AD-38) is unchanged. Writing: `PUT /api/folders/settings` `{path, settings, revision?}` → 200 `{settings, revision}`, 400 (bad key or value, a body, a `page` that is not a page of the folder), 403 (folder not writable), 404 (no such folder), 409 (revision). The six known keys are written as a whole (a known key not given is removed); keys outside the six are never touched by the route: it keeps them from the disk, so the screen and the agent cannot erase them. A request carries `path`, `settings` and `revision` only (any other top-level key, a body above all, is 400), and `settings` carries only the six keys (another key is 400, never written). 409 when `revision` is given and is no longer the file's. The route rewrites the file atomically. The same route serves the screen (E-39) and the agent (AD-43). `.folder.md` is never served by `GET /api/files/*`.

**What stops being special.** `INDEX.md`, `index.md` and `<folder>/<folder>.md`: `paths.ts` (`INDEX_FILE`, `isHomonymous`, `isIndexFile`, `isIndexPath`), `sections.ts` (`indexOf`, `tileFor`, `pagesIn`, the counters), `owners.ts` (`declaredApp`, the folder address resolution) and `Home.tsx` no longer know an index: a folder's tile and header read `folderSettings`; every page is a card and is counted. A folder address (`[[folder]]`, `#/section/<folder>`) resolves to the folder route, never to a page.

**Attachments of a folder (AD-41).** `GET /api/files?folder=<f>` → `{files}`: the files that are direct children of the folder and those of its `assets/` folder, in the stores the user may read (the rule of `?page=`), `.md` pages excluded, each shaped as `attachmentsOf` returns a page's, minus every file matching a **data file** pattern declared by a plugin. A plugin declares `dataFiles` in its manifest: a list of paths relative to the folder, `*` standing for any run of characters inside one segment (`assets/voyage.json`, `assets/workbook.json`, `*.parcours.json`, `assets/*.parcours.json`: the whole path must match, so `voyage.json` at the root is an attachment); validated in `packages/schemas`, read from the manifests of the loaded plugins. The folder settings file is not matched by a pattern, it is excluded by name.

**Replacement page (AD-42).** `page` names a `.md` file of the folder itself. The opening order of a folder (`folderRoute`) is: (1) the screen of the active plugin that owns the folder (`routeForPath`, with its existing single-page face, unchanged), (2) the replacement page if `page` is set and the file exists, (3) the classic E-3. A `page` naming a missing file is ignored (the classic view shows) and the E-39 sheet lists it as « *name* (missing) » so Save does not clear it silently; it is never an error screen. `?classic` forces (3).

**Migration (AD-44).** Shipped as the skill `skills/folders-migration/SKILL.md` of the product, with the other agent skills. It is a text, not code: an agent follows it per instance, once, after the deploy. The old formats are read nowhere afterwards.

## What `adestia-bibliotheque` changes

Entities (AD-45 to AD-56); revised after the owner's review of 2026-12-17 (the first framing's `namedMembers`, `adoptedFrom`, counts and `asDependencyOf` are gone: the links are read from the files, AD-48).

- **Catalogue** (stored; one field added) — a declared repository: `id`, `repo`, `ref`, optional `token`, **`autoUpdate`** (bool, default `false`: install updates by itself, AD-47). Declared in the Catalogues window (E-42) with the setting asked at the addition; deleted there. Deleting a catalogue is refused (409) while a component imported from it is there, listing them (was: withdraws every copy).
- **Component** (computed, not stored) — what a scan finds in a catalogue at a commit: `name`, `kind` (`plugin` | `skill` | `agent` | `instruction`), `forms`, `version` (as its manifest says, shown only), `description`, `members`, `requires` (declared links: `dependencies`, `skills:`, `agent:`), `programs`, `hooks`. Id `<catalogue>/<kind>/<name>`.
- **Member** (computed) — `kind` (`skill`, `agent`, `rule`, `companion`), `name`, `originPath` and, on this engine, `landing` (the path, or the reason it has none: no zone (« non compatible avec Codex »), no targeted rule, conflict).
- **Import** (stored) — `catalogue`, `name`, `kind` (`plugin` | `skill` | `agent` | `instruction`; a lone instruction or rule imports like the others — marker, name held by an owner's file, pin, update, removal — and has no dependency), `commit` (the pin, 40 hex), `importedAt`, `form`, `mark` (`requested` | `auto`), `lock` (`[{file, member, kind, originPath, landedAt, sha256, rewritten: bool, heldBy?: "<catalogue>/<kind>/<name>" (a member another import landed with the same origin bytes, AD-compagnons-4)}]`, **one entry per landed file**), `description` (copied at landing so the list draws without a clone), `programs` (`[{server, sha256}]` authorised), `checkedAt`, `upstream` (`present` | `missing`), `lastChange` (what the last update changed, `{commit, added, changed, removed, dependenciesGained, dependenciesLost, at}`, kept until `seenAt` is set by opening the page), `seenAt`. **Nothing about links, counts or who needs whom is stored.** Derived from the disk by the pass: the dependency tree of a component and « needed by », and the state: *Mise à jour disponible* when a candidate exists; *Mis à jour* when `lastChange` exists and `seenAt` is older; *Disparu en amont* when `upstream` is `missing`; *Conflit* for a dependency whose name an owner's file holds; *Partiel sur ce moteur* / *non compatible avec Codex* when a member has no landing; *Pin inconnu* when `commit` is empty; else *À jour*.
- **Update candidate** (stored beside the import, replaced at each look, cleared by Apply) — `commit`, `checkedAt`, members `added`/`changed`/`removed`, dependencies `arrive`/`leave` (the « + arrives / − leaves » of AD-47), programs gained or changed, and `conflicts` (a name held by an owner's file).

Files:

| Path | Content | Mode | Written by | Read by | When |
|---|---|---|---|---|---|
| `D/instruction-catalogues.json` | `{"schema":2,"catalogues":[{"id","repo","ref","token?","autoUpdate"}],"imports":[Import…],"candidates":{"<catalogue>/<kind>/<name>":Candidate}}`, 2-space + `\n`; `token` in clear | 0600 | `library-store.ts` (atomic tmp + rename, serialised updates) | the library routes and the tools; `start.ts` (boot re-landing and the pass; the sweep spares every `landedAt`) | declare, import, look, apply, remove, authorise |
| `D/catalogues/<id>/` | git clone; shallow at `ref`, plus pinned commits fetched by SHA | default | `fetchSources` | the scan, landing | listing, look, boot |
| `<workspace>/.adestia/library/<catalogue>/<component>/<origin path>` | companion files, bytes of the origin except rewritten links | default | `library-land.ts` | the agent, through rewritten links | import, apply, boot |

**Migration at boot (schema 1 → 2).** A store without `schema` is version 1: each old import becomes an import of a one-member component (`kind` of the old item, `landedAt` kept, mark `requested`, `autoUpdate` `false` for every catalogue), its lock built from the files **as they stand on disk** (sha-256 of each file; `originPath` from the old item; `rewritten` false), pinned to the commit the clone holds (`git rev-parse HEAD`; a missing clone leaves it unpinned, « Pin inconnu »). An old import of kind `instruction` is an ordinary one-member import of that kind (AD-45). No file in the workspace moves. Read tolerantly as today.

**Programs authorised.** Authorising writes the server's declaration into the MCP list of E-10 (`mcp-store.ts`) with `fromComponent`; the import's `programs` holds its fingerprint. The import sheet may authorise at once: the same write, `programs` set by the import itself. An update that **adds** a program leaves it off (nothing written); an update that **changes the command** of an authorised program drops that program's entry and fingerprint (« off again », even if installed automatically); a program already authorised and unchanged keeps both. Removing the component removes the entries that still carry `fromComponent`; an edit on E-10 drops `fromComponent` **and** the import's `programs` entry (the server is then the owner's; E-40 reads « Pas autorisé »); a removal on E-10 drops the `programs` entry too (E-40 reads « Pas autorisé » again).

**Rules of access.** Unchanged: every signed-in identity may do everything; the token never leaves the server. A landed member is delivered: `PUT /api/instructions/*` refuses it (409, marker). The agent's tools (AD-56) follow the posture `open`/`ask`.
