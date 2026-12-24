# Adestia — architecture

> The code map and what holds everywhere. Product documentation is by subsystem, in
> `docs/systemes/`; the reasons of each decision are in `docs/adr/`. Stable identifiers, never
> renumbered: `B-n` (needs), `P-n` (journeys), `E-n` (screens), `AD-n` (decisions), `R-n`
> (refactoring targets), each in the page of the subsystem it belongs to (index at the end).
> The map describes the code as it is; the packages' `version` fields stay `0.0.0`, releases are
> the repository's tags. "Gallery" means the block gallery sheet (E-34) and the `gallery` key of
> a plugin manifest, never the `:::gallery` image block.

## Overview

Adestia is a self-hosted web shell around a coding-agent CLI (Claude Code, Copilot CLI,
Codex CLI). The subscription pays for the agent; the shell gives it a chat, a workspace of
markdown pages it shares with its people, plugins and skins dropped into folders, scheduled
turns, and an inbound MCP door for other agents. One Node process serves one instance: a
Fastify server, a React shell built by Vite, and one driver spawning the CLI per turn.

## Map

### Packages

npm workspaces under `packages/`, each `@antorfr/adestia-<name>`.

| Package | Single responsibility | Imports |
|---|---|---|
| `content` | The markdown grammar: unified/remark pipeline, `:::` directives, block vocabulary, frontmatter read/write, field and reference syntax, validation | nothing of ours (leaf) |
| `drivers` | The driver contract (`contract.ts`) and the three adapters `claude-code/`, `copilot-cli/`, `codex-cli/`; `AskDesk`, signatures, MCP OAuth helpers | nothing of ours (leaf) |
| `schemas` | Plugin and skin manifests (`parsePluginManifest`, `parseSkinManifest`), wire types (`protocol.ts`), the settings catalogue (`settings.ts`) | nothing of ours (leaf) |
| `server` | The instance: boot, HTTP API, turns, auth, extensions, MCP in and out, schedule | `content`, `drivers`, `schemas` |
| `web` | The shell: SPA/PWA, chat, block editor, plugin loader | `content`; `schemas` and `drivers` as types only |

The server never imports `web`: `start.ts` › `findWebRoot` looks for
`packages/web/dist-web/index.html` on disk, and without it serves the API only.

Outside `packages/`:

- `plugins/` — the bundled plugins (todo, journal, planif, atelier, parcours, meals,
  voyages, scan, listening-post, project-management, web), plain ESM with an
  `adestia-plugin.json` manifest; tests under `plugins/*/test` and `plugins/test`.
- `skins/` — four bodies (alfred, dobby, nestor, skippy): `adestia-skin.json`, `skin.css`,
  an optional `skin.js` module, icon, web manifest fragment.
- `skills/` — the product's authoring contracts (`plugin-author`, `skin-author`,
  `page-author`, `persona-author`, `schedule-author`, `collections`, `copy-block`, `folders-migration`), delivered to the agent.
- `bench/` — screenshot bench: `run.sh` builds the image and drives Chromium in docker,
  `bench.mjs` and `scenarios/`; `live-codex.sh` boots a real Codex engine. Without docker:
  `launch.mjs` (fake or real engine), `fake-engine.mjs`, `seed/`, `oidc-stub.mjs`, `sweep.mjs` and its
  `lib/capture.mjs` (AD-2 and AD-3: `docs/adr/0501-*` and `0502-*`, indexed by `docs/systemes/outillage.md`).
- `spikes/` — validation record (editor, concurrency, copilot-cli, codex-cli, esm-runtime,
  shell-tools-transport); not linted, not shipped.

### Server modules, by concern

`packages/server/src`, flat, with `routes/` and `config/` subfolders. Entry: `bin/adestia.js`
(owns the restart loop), `index.ts` (re-exports), `start.ts` › `start`, `app.ts` › `buildApp`.

- **Auth / OIDC** — `auth.ts` (`resolveIdentity`, `isPublicRoute`, modes `none|oidc|proxy`),
  `oidc.ts`, `routes/oidc.ts` (`registerOidc`, session cookie hook), `user-tokens.ts`
  (`UserTokens`, per-user rebound tokens), `routes/identity.ts` (`identityOf`).
- **Conversations and turns** — `turns.ts` (`TurnDesk`: admission, chaining, the single
  spawn site), `routes/turns.ts` (`registerTurns`, SSE, `sseFrame`), `conversations.ts`
  (`ConversationStore`, JSONL transcripts), `desk.ts` (`buildDesk`: the `TurnLimiter` and the `TurnDesk`), `turn-limiter.ts`, `unattended.ts`, `routes/conversations.ts`, `introduction.ts`
  (`frameShell`, the preamble), `screen.ts`.
- **Drivers and arming** — `drivers.ts` (`buildDriver`, `AVAILABLE_DRIVERS`), `secrets.ts`
  (`SecretStore`, `ArmingFlows`), `routes/arming.ts`.
- **MCP inbound and delegations** — `mcp-in.ts`, `routes/mcp.ts` (`registerMcp`, `/mcp`),
  `delegations.ts` (`DelegationChannel`), `routes/delegations.ts` (`/api/delegations`),
  `callback.ts` (`wakePrompt`, `verifySettled`), `routes/callback.ts` (`registerCallback`, `/callback`).
- **MCP outbound** — `config/mcp.ts`, `mcp-store.ts` (`McpStore`, the shell-written layer),
  `mcp-signin.ts` (`McpSignIn`), `mcp-refresh.ts` (`FileRefreshStore`), `background.ts`
  (`BackgroundReach`), `routes/mcp-servers.ts` (`outboundServersOf`).
- **Schedule** — `schedule.ts` (`parseNote`, `isDue`, `stampField`), `clock.ts` (`Clock`).
  *AD-planif-1 — the E-23 switch writes through the core.* `POST /api/schedule/notes/:id/enabled`
  `{enabled: boolean, revision: string}` (in `routes/schedule.ts`, the note read and written by the core, never by the plugin). `revision` is the sha-256 of the note's bytes as `GET /api/plugin/planif/notes` served them. Judge, in order: id is a plain `[A-Za-z0-9._-]+` stem (400, no traversal); the note exists (404 `gone`); its bytes still hash to `revision` (409 `changed`, answer carries the current note); it has a frontmatter and is not closed by `done:`/`expired:` (422, no head is ever created). Then `stampField(source, 'enabled', 'true'|'false')` — only that line changes, the line added at the head's end when missing, the note's newline kept — written by temp file and rename in the same folder; 200 `{enabled, revision}` (the new one). Re-reading just before the rename narrows the race to that window; it is not closed (single instance, one writer in practice). Same gate as the other write routes: any signed-in person. The clock already reads `enabled` on every tick (`isDue`), so a suspended note is not started.
- **Plugin host and extensions** — `extensions.ts` (`discoverPlugins`, `discoverSkins`,
  `registerPluginVocabulary`, `mcpServersFor`), `sources.ts` (`fetchSources`, git clones),
  `plugin-host.ts` (`runSetups`), `routes/plugin-host.ts` (`mountPluginApis`), `static.ts` (`mimeFor`,
  `safeJoin`), `routes/static.ts` (`registerStatic`, the catch-all, mounted last).
- **Frontmatter** — `frontmatter.ts` (`splitFrontmatter` delegates fences to `content`; `parseFrontmatter` and `field` keep the server's shallow scalar reader, AD-7, AD-25 d).
- **Instructions and skills** — `skills.ts` (`collectSkills`, `deliverSkills`,
  `deliverAgents`, `MANAGED_MARKER`, `stamped`), `instructions.ts`,
  `routes/instructions.ts`, `instruction-catalogues.ts` (scan helpers),
  and the library (`adestia-bibliotheque-plugin`, AD-plugin-1 to 9): `library.ts` (scan by
  manifests then by shape, components, members), `library-land.ts` (landing, link rewriting,
  lock), `library-store.ts` (`instruction-catalogues.json` at schema 2, migration),
  `library-catalogues.ts` (clones, fetch at a commit), `library-service.ts` (import, remove,
  boot re-landing), `routes/library.ts` (`/api/library…`), `routes/instruction-catalogues.ts`
  (declare, `autoUpdate`, remove a catalogue; the item routes are gone). The rules tranche (`adestia-bibliotheque-regles`, AD-regles-1 to 5) adds the `rule` kind, the drivers' rule zones and `library-rules.ts` (the `paths:` ↔ `applyTo` rewrite and the lock's `transform`). The companions tranche (`adestia-bibliotheque-agent-compagnons`, AD-compagnons-1 to 5, in `docs/systemes/instance/bibliotheque-decisions.md`) adds the companions walk and shared members to `library-land.ts` and `library-service.ts`, and `instruction-rename.ts` (the owner's rename and `…/mentions`, served by `routes/instructions.ts`). The dependencies tranche (`adestia-bibliotheque-dependances`, AD-dependances-1 to 7, same file) adds `library-links.ts` (the three declared links, read from disk) and `library-pass.ts` (resolution, the pass after each gesture and at boot, the removal simulation, `GET …/removal`), and the elsewhere entries of the scan. The updates tranche (`adestia-bibliotheque-mises-a-jour`, AD-maj-1 to 8, same file) adds `library-watch.ts` (the look after boot and every 24 h through an injected clock, the candidate kept per import, the automatic update of a catalogue with `autoUpdate`) and `library-update.ts` (the simulated landing at the head and the text difference); `library-service.ts` gains `check`, `apply` and `seen`, served by `POST /api/library/check`, `POST …/:name/check`, `GET …/:name/update`, `POST …/:name/apply` and `PUT …/:name/seen`.
- **Pages, files, stores, watch** — `stores.ts` (`resolveStores`, `pagesService`,
  `foreignRoots`), `pages.ts` (`titleOf`, `revisionOf`, `safePagePath`), `routes/pages.ts` (`registerPages`),
  `files.ts` (`kindOf`, `attachmentsOf`), `routes/files.ts` (`registerFiles`), `watch.ts`
  (`ChangeFeed`), `routes/watch.ts` (`registerEvents`, `/api/events`),
  `io.ts`.
- **Config and settings** — `config.ts` (`parseConfig`, `ConfigError`, env overrides),
  `config/types.ts`, `config/values.ts`, `settings-file.ts`, `routes/settings.ts`,
  `routes/restart.ts`, `routes/instance.ts` (`/api/instance`, `buildVersion`).
- **Attachments** — `attachments.ts` (`AttachmentInbox`, `inboxDir`), `routes/upload.ts`.
- **Shell tools** — `shell-tools.ts` (`ShellToolsService`: `rename_conversation`, `find_archived_conversations`, `unarchive_conversation`, `new_id`,
  `find_pages`, `folder_settings`, the library tools `library_catalogues`, `library_components`, `library_import`, `library_program_set`, `library_remove`, `library_tree`, `library_removal`, `library_check`, `library_update`, `library_apply`, `library_catalogue_add`, `library_catalogue_remove`, `library_catalogue_set`, and `instruction_rename`; unix socket plus bridge script).
- **PWA** — `webmanifest.ts` (`baseManifest`, `mergeSkinManifest`, `withInstanceName`),
  served by `static.ts`.

### Web areas

`packages/web/src`:

- `app/` — the shell: `App.tsx`, routing (`useRoute.ts`), home, sections, settings screens
  (`Settings`, `Configuration`, `Instructions`, `McpServers`, `Delegations`, `Preferences`),
  `Canvas.tsx` (screen dispatch), `CanvasHeader.tsx` (breadcrumbs and phone return),
  `ScreenEdges.tsx` (phone handles), `BackButton.tsx`; `Home` composes `Brief` and `Domains`.
  `paths.ts` holds path naming/index rules, `request.ts` the injected request helpers;
  `Problems.tsx`, skin slot (`skin.ts`, `SkinSlot.tsx`), `i18n.ts`, `tokens.css`, `shell.css`.
- `chat/` — `Chat.tsx` wires `ChatHeader.tsx`, `TabStrip.tsx`, `ConversationList.tsx` (and its archived view `ArchivedView.tsx`) and
  `Thread.tsx` (`Bubble.tsx`, `CopyBox.tsx` the copy box of a `copy` fence, `StatusDot.tsx`); `ModelPicker.tsx`, `ContextPill.tsx`,
  `Composer.tsx` (uploads and fold; `paste-table.ts` turns pasted spreadsheet cells into a Markdown table), `AskPrompt.tsx`, `Signatures.tsx` (shared sheet).
  `useConversations.ts` holds the open-store, turn and tab-action hooks; `conversations.ts`
  is the HTTP store client, `messages.ts` the shared `toMessage`, `stream.ts` the SSE client
  (`events.ts`), `useCadence.ts` the live display cadence, `tabs.ts` browser persistence.
- `editor/` — Milkdown editor (`Editor.tsx`, `milkdown.ts`, `blockview.tsx`), `Reader.tsx`,
  page settings and listing helpers. `Reader.tsx` keeps the page and prose frames;
  `reader/` holds the recursive walk, directive dispatch and block renderers by kind.
  `useAutosave.ts` owns the document baseline and save cadence, `useEditorSurface.ts`
  the mounted writing surface, `usePageDrop.ts` the reading drop target; `SaveStatus.tsx`
  draws the save result. `moveBlock.ts` judges a move and `moveui.ts` draws its live region and drop line (AD-deplacer-1);
  `containers.ts` says what a section, a band of columns and a column may hold and how a fresh one is built (AD-32);
  `reader/Containers.tsx` draws them in reading (AD-structure-1);
  `BlockGallery.tsx` is the gallery sheet, `gallery.ts` merges `galleryTable.ts` (core cards) with the enabled plugins'
  `gallery` records, `galleryBridge.ts` links the editor to the sheet and `insertionPoint.ts` says where a block lands (AD-deplacer-2).
- `plugins/` — `contract.ts` (the plugin front-end contract, `PluginApi`), `loader.ts`,
  `words.ts` (plugin word tables), `Boundary.tsx`, `PageEditor.tsx`.
- `sw/` — the service worker (`sw.ts`, `policy.ts`, `register.ts`).

### Boot sequence

`start()`, in order: `loadConfigFile` → umask → workspace created if missing →
`resolveStores` → `fetchSources` → `discoverPlugins` / `discoverSkins` →
`registerPluginVocabulary`, `claimedTypeCollisions` → web manifest merge → `McpStore` primed,
`mcpServersFor` → `AskDesk` (ask posture) → `buildDriver` (or `driverFactory`) →
`assertConformance` → `ShellToolsService.start` → `interactivePermissions` check → stored credential loaded →
`runSetups` → if `skillsPath`: `collectSkills`, `deliverSkills`, `deliverAgents`,
`library.relandAtBoot` → `findWebRoot` → `UserTokens` → `buildApp` → `listen` → `Clock`.
Every problem before `listen` is either a boot-log line or a `ConfigError` that refuses to start.

### Driver contract

`packages/drivers/src/contract.ts`: `Driver` (`describe`, `env`, `runTurn`, and optional
`skillsPath`, `agentsPath`, `acceptsRoots`, `instructionPaths`), `TurnRequest`, `TurnEvent`.
Optional features are declared in `DriverDescriptor.capabilities` from `CAPABILITIES`;
`CAPABILITY_METHODS` names the interface each obliges (`AuthManagement`, `ModelSelection`,
`McpStatus`) and `CAPABILITY_REQUIRES` their dependencies.
`conformance.ts` › `checkConformance` checks a driver against its descriptor;
`assertConformance` refuses a non-conformant driver at boot, before tools and permissions.
`managed-credential.ts` › `ManagedCredential` holds the armed secret the same way in
all three drivers. One instance runs ONE driver: `config.driver.id` picks it in `buildDriver`,
and every turn — chat, scheduled, delegated, callback wake — goes through the one `TurnDesk`.

## Invariants

- **One instance = one agent, one workspace, one subscription.** One `driver.id`, one
  `workspace.root`, one stored credential per driver id.
- **The agent and the people edit the same markdown.** Pages are files under the stores;
  the agent uses its own file tools, the shell uses `/api/pages`; no database, no MCP
  indirection for the agent's own memory.
- **A skin is a declaration of tokens, never structural rules on the shell** (header of
  `tokens.css`). Structural rules in a skin's `skin.css` apply only to markup its own
  module draws (hero, crest, console band). Stated, not enforced by code.
- **A plugin is self-contained.** It receives the shell through `PluginApi` and imports
  nothing of the shell; its helpers (`address.js`, word tables) are copied on purpose (AD-8).
  The shell's tokens and a small documented set of component classes
  (button, sheet, empty state, field) are part of the plugin contract, additive and
  versionless like the tokens already are (AD-4); a plugin uses them by class name, still
  without importing shell code.
- **No route distinguishes owner from user.** No role check exists in the server: every
  identity the auth hook resolves may call every `/api` route.
- **The config file is the single source of truth.** The settings screen writes it in
  place through `settings-file.ts` (yaml document API, comments kept), only keys declared by
  `SETTING_GROUPS`; environment variables override secrets and deployment values.
- **Delivered skills are stamped and rewritten at every boot.** `stamped` adds
  `MANAGED_MARKER`; `deliverSkills` removes only marked files no longer delivered, and
  spares catalogue imports.
- **No schema version or migration exists for data files** (conversations, `mcp-servers.json`,
  secrets, schedule state, catalogue state), so their formats are byte-stable; the reference
  is `docs/systemes/socle/donnees.md`. Manifests alone carry `schemaVersion`.
- **Nothing durable outside `dataDir`, the workspace and the config file** that the product
  writes. Copilot and Codex homes live under `dataDir`; the claude-code engine inherits the
  process environment and keeps its own session files in its default home. The shell-tools
  socket may fall back to the OS temp directory (not durable).
- **One spawn site.** Every turn goes through `TurnDesk`, under one `TurnLimiter` cap (`turn-limiter.ts`; the clock's and the callback's headless turn is `unattended.ts` › `makeRunUnattended`).

## Boundaries

- **Server / web** — HTTP JSON and SSE (`/api/events`, turn streams) only; the web bundle
  is static files. Shared shapes are `schemas` types, imported type-only by the web.
- **Core / driver** — the `Driver` contract. The core owns secrets and writes skill files;
  a driver only names paths (`skillsPath`, `agentsPath`) and how to hand secrets over (`env`).
- **Shell / plugin** — `web/src/plugins/contract.ts` on the front; on the server
  `plugin-host.ts` mounts each plugin's `api.mjs` under `/api/plugin/<id>/`, behind the
  same auth hook, and hands it only the secrets its manifest declares (`secretsFor`). Likewise `mcpAccess` (manifest, names only, distinct from `mcpServers`): the core's `mcpAccess(request, server)` is swapped for one closed on the plugin's names (`routes/plugin-host.ts`), and answers `{url, token}` from the caller's own sign-in (`McpSignIn.tokensFor`), per request, or `undefined`; a declaration the instance cannot honour is a `degraded` problem (`missing-mcp-server`, `mcp-server-not-oauth`). Why: `docs/systemes/plugins/extensions.md`, MCP access.
- **Shell / skin** — CSS custom properties on `:root[data-skin=<id>]`, plus an optional
  module mounted in `SkinSlot`. The shell also hands that module the instance's locale
  (`SkinFactoryContext.locale`, AD-5), an optional input; a skin that ignores it works unchanged.
- **Instance / calling agent** — `/mcp`, mounted only when `mcp.enabled` and `mcp.token` are
  set, gated by that bearer; delegations run in their own `DelegationChannel`, never in a
  person's conversations. `/callback` grants nothing and verifies with the peer.

## Cross-cutting

- **Errors** — at boot, `ConfigError` refuses to start; extension refusals are
  `DiscoveryProblem`s (with an optional `code` and `params`), logged and reported by
  `/api/instance`, and drawn in the shell's Problems band (`app/Problems.tsx`, one sentence
  per code). A route answers `{ error }` with an HTTP status.
- **Logging** — one `log(message)` function from `start()` (default `console.log`), threaded
  into modules; Fastify's own logger is off.
- **Configuration** — `config.ts` › `parseConfig` (YAML, `${VAR}` substitution, `ADESTIA_*`
  env overrides, unknown keys refused); the editable subset is `schemas/src/settings.ts`
  › `SETTING_GROUPS`.
- **i18n** — `app/i18n.ts` (`Locale` `en|fr`, `translator`, `resolveLocale`); plugins ship
  their own word tables, resolved by `plugins/words.ts`, and `plugins/test/words.test.js`
  checks every bundled plugin's French entries. Skins have no words through the locale today.
- **Tests** — `vitest.config.ts` runs `packages/*/test`, aliasing every `@antorfr/*` to its
  `src/index.ts`; `npm run test:plugins` runs `node --test` over the plugins; `bench/` is the
  visual check (`bench/run.sh` with docker; `bench/launch.mjs` and `bench/sweep.mjs` without). No workflow plays the suite: `scripts/suite-attestee.sh` (typecheck, lint, tests, the build and a start of the built server), declared by `tests:` in `.sdlc.yaml`, is played by `attester --publier`, which sets the `tests-complets` status (AD-preuve-1). The waits of `bench/sweep.mjs` (but for the one 700 ms settling pause of `bench/lib/capture.mjs`) and of eight browser suites (`recette-formulaires-browser`, `besoin-charte-comportement`, `besoin-chat-browser`, `besoin-pages-ensemble-browser`, `besoin-mcp-browser`, `besoin-hors-ligne-bords`, `besoin-hors-ligne-browser`, `besoin-tours`) are scaled by one factor, `ADESTIA_PATIENCE` (an integer, 1 by default; `scripts/suite-attestee.sh` sets 4 on the vitest step): in those suites a Playwright delay goes through `patience()` of `packages/web/test/patience.ts`, never a literal, and a `waitForTimeout` that remains is a pause (it is scaled too, `waitForTimeout(patience(250))`) with a `// pause fixe : <reason>` comment above it, saying it is not a wait for a signal (two older `waitForTimeout(500)` of `besoin-chat-browser`, at the end of `visit()` and after the sign button of E-18, are not yet scaled). A value that is not an integer of at least 1 reads as 1. The other browser suites and helpers (among them `besoin-pages-browser`, `ensemble-hors-ligne-browser`, `besoin-charte-browser`, `besoin-chat-narrow-browser`, `besoin-chargements-browser`, `besoin-hors-ligne-flux`; the list is not exhaustive) still use literal delays; the helper `charte-browser.ts` waits for the chat shell in `open()` through `awaitShell()` (the instance answers, then `.adestia-chat` within 60 s, and on expiry an error naming the URL, the route and the start of the page text, or the missing `packages/web/dist-web`; it never builds the shell; this 60 s ceiling is fixed on purpose and is not scaled by `ADESTIA_PATIENCE`); the form helper `fill()` of `besoin-etat-projet-browser.test.ts` waits for the PUT whose body carries the typed label and for the sheet to close before it reads the band; a new browser test follows the rule. A test that is red in the full suite and green alone measures the load, not the product.

## Index

### Subsystem pages

| Page | Holds |
|---|---|
| `docs/systemes/socle.md` | the product as a whole: who it is for, principles, stack, scope, navigation, the inventory of all screens, roles, shared states |
| `docs/systemes/socle/donnees.md` | where data lives, files on disk, rules of access, robustness |
| `docs/systemes/socle/qualite.md` | the refactoring targets `R-1` to `R-15` and the internal exports |
| `docs/systemes/chat.md` | conversations and turns, the chat screens E-16 to E-18 |
| `docs/systemes/chat/moteurs.md` | the driver contract and the three engines |
| `docs/systemes/chat/archivees.md` | the archived conversations of E-16 |
| `docs/systemes/pages.md` | pages, blocks, folders, templates, collections, the project summary |
| `docs/systemes/pages/ecrans.md` | the pages' screens, states and details |
| `docs/systemes/pages/grammaire.md` | the markdown grammar, the `:::` directives, the block vocabulary |
| `docs/systemes/pages/donnees.md` | page, collection, summary, folder, brief and their files |
| `docs/systemes/plugins.md` | the extension system: plugins, skins, the plugins' settings, the web plugin |
| `docs/systemes/plugins/extensions.md` | the extension contract: manifest, loading, secrets, MCP access, folder ownership |
| `docs/systemes/plugins/ecrans.md` | the plugins' screens |
| `docs/systemes/instance.md` | running an instance: login, configuration, delegations, version, restart |
| `docs/systemes/instance/mcp.md` | the MCP servers, inbound and outbound |
| `docs/systemes/instance/instructions.md` | the instructions the agent is given |
| `docs/systemes/outillage.md` | proof and tooling: the suite, the levels, the bench, the screen tests |
| `docs/systemes/outillage/tests-ecran/` | the screen-test inventory, one file per group |
| `docs/charte.md` | the visual charter |

### Decisions

`docs/adr/` holds one file per decision, `NNNN-<title>.md`, the identifier `AD-n` in its title;
each is indexed by one line of the page of its subsystem, by number range: `0001`–`0099`
`socle.md`, `0100`–`0199` `chat.md`, `0200`–`0299` `pages.md`, `0300`–`0399` `plugins.md`,
`0400`–`0499` `instance.md`, `0500`–`0599` `outillage.md`. `0001-docs-by-subsystem.md` states the
rule. Mockups are in `docs/maquettes/`.
