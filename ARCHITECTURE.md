# Adestia — architecture

> Product documentation. On a feature branch of `adestia-pages` (AD-32 to AD-36) it adds that tranche on top of `epic/adestia-pages`; only what a tranche built is built (tranche 1: AD-34 and AD-36 for the page root, and the gallery; tranche 2: AD-33 and AD-35, block variants, settings and data forms; tranche 3: sections and columns, AD-32, and the move into, out of and between them, AD-structure-1). "Gallery" means the block gallery sheet (E-34) and the `gallery` key of a plugin manifest, never the `:::gallery` image block. On `epic/adestia-qualite` (the epic's integration branch, where its tranches merge), it describes the epic's target; on
> `main`, exactly what is built. On a feature branch of `adestia-correctifs` (e.g. the chat tranche, AD-23) it adds that tranche on top of `epic/adestia-correctifs`; nothing is in `main` until the epic merges. An epic is a group of features delivered together; a tranche is one of them. Stable identifiers, never renumbered: `B-n` (needs), `P-n`
> (journeys, `docs/parcours.md`), `E-n` (screens, `docs/ecrans.md`), `AD-n` (decisions,
> this file), `R-n` (refactoring targets, this file).
>
> Written by the epic `adestia-qualite` (2026-10-15), a quality pass that changes **no
> behaviour**. Decisions taken BEFORE this epic live in `DESIGN.md` › Decision log, which is
> not renumbered; `AD-n` starts at `AD-1` with this epic. The epic `adestia-correctifs` (AD-15 onward) then repairs the defects this pass listed and does change behaviour, each repair named in the CHANGELOG; `AD-21` is taken by the epic `adestia-ajouts`, and sits further down the file, after AD-22. The map below is the code as first
> documented at the git tag `v0.88.0` (the packages' `version` fields stay `0.0.0`), updated for the completed charter, pages, chat, plugins, tests and server tranches; the repository's later tags (`git tag`) mark releases, not this map.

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
  `page-author`, `persona-author`, `schedule-author`, `collections`, `copy-block`), delivered to the agent.
- `bench/` — screenshot bench: `run.sh` builds the image and drives Chromium in docker,
  `bench.mjs` and `scenarios/`; `live-codex.sh` boots a real Codex engine. Without docker:
  `launch.mjs` (fake or real engine), `fake-engine.mjs`, `seed/`, `oidc-stub.mjs`, `sweep.mjs` and its
  `lib/capture.mjs` (see the AD-2 and AD-3 detail below).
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
  (declare, `autoUpdate`, remove a catalogue; the item routes are gone).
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
  `find_pages`, `folder_settings`, unix socket plus bridge script).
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
`refreshCataloguesAtBoot` → `findWebRoot` → `UserTokens` → `buildApp` → `listen` → `Clock`.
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
  Since this epic, the shell's tokens and a small documented set of component classes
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
  is `docs/donnees.md`. Manifests alone carry `schemaVersion`.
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
  same auth hook, and hands it only the secrets its manifest declares (`secretsFor`). Likewise `mcpAccess` (manifest, names only, distinct from `mcpServers`): the core's `mcpAccess(request, server)` is swapped for one closed on the plugin's names (`routes/plugin-host.ts`), and answers `{url, token}` from the caller's own sign-in (`McpSignIn.tokensFor`), per request, or `undefined`; a declaration the instance cannot honour is a `degraded` problem (`missing-mcp-server`, `mcp-server-not-oauth`). Why: DESIGN.md, « MCP access is declared by NAME too ».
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

## Decisions of adestia-qualite

### AD-1 — No behaviour change
*(Applied to `adestia-qualite` only; `adestia-correctifs` lifts it for the register of AD-17, and nothing else.)*
Every refactoring keeps routes, API shapes, configuration keys, file formats
(`docs/donnees.md`) and MCP tools. The existing suite is the witness; a refactoring with no
test around it gets a characterization test first. A defect found on the way is written in
the "Known defects" section of this file, not fixed. (`.agent/status.md` keeps no register of its own: it points here and lists only the defects still visible in the code.)
*Why*: a quality pass is reviewable only if its diff means "same thing, written better".
*Rejected*: "fix while we're there" — it mixes a behaviour change into a diff nobody reviews
as one. *Reversed if*: a defect blocks a refactoring outright; it then becomes its own feature.

### AD-2 — A launcher on the fake engine, outside the product
One term: **the fake engine**, a scripted fake driver handed to the server through
`start({ driverFactory })`. Built (B-2): a script under `bench/` (`bench/launch.mjs`) starts the server on the fake engine
with a seeded workspace and data directory; the real-Claude mode is the plain binary with
`CLAUDE_CODE_OAUTH_TOKEN` in the environment.
*Rejected*: a `fake` driver id in the configuration (a product surface added for tests);
the docker bench only (night agents have no docker). *Reversed if*: `start()` stops
accepting `driverFactory`.

### AD-3 — Captures without docker
The bench's Playwright is resolved from the environment (the runner image ships Playwright
1.63 and Chromium under `/opt/ms-playwright`, global npm root), against the local launcher;
`bench/run.sh` with docker stays for machines that have it.
*Rejected*: Playwright as a devDependency — its browser revision would not match the one
installed, and it downloads browsers on every dev machine. *Reversed if*: the runner image
stops shipping Playwright.

#### Detail of AD-2 and AD-3 — the bench launcher (tranche `adestia-qualite-banc`)

- **Launcher.** `node bench/launch.mjs [--engine fake|claude] [--skin <id>] [--locale en|fr]
  [--seed <name>] [--port <n>] [--data <dir>]`. It needs a built server (`npm run build`) and
  prints `listening on <url>` once `/api/health` answers `ok`; it runs until SIGTERM and removes
  its throwaway workspace and data directory (under `os.tmpdir()`, unless `--data` is given).
  `--engine fake` calls `start({ configPath, cwd, driverFactory })` with the fake engine;
  `--engine claude` starts the plain binary (`packages/server/bin/adestia.js`) with
  `CLAUDE_CODE_OAUTH_TOKEN` taken from the environment, and refuses to start without it. It also
  deletes the placeholder credential the seed stored (`secrets/claude-code.token`): the Claude
  driver prefers a stored credential to the environment.
  The `oidc` seed requires the fake engine: the launcher refuses it with real Claude before
  loading the seed, whose local identity provider disables TLS certificate verification.
  Nothing is added to the product: no configuration key, no driver id (AD-1, AD-2).
- **Fake engine.** `bench/fake-engine.mjs` is a `Driver` (`packages/drivers/src/contract.ts`)
  whose `runTurn` answers by script: the last user message is matched against an ordered list
  of `{ when, events }`, the events being `TurnEvent`s (text deltas, tool use and result,
  permission request, error); no match echoes the message. Deterministic: no clock, no random
  id, no delay unless a script asks for one. The scripts that seed the chat states of
  `docs/ecrans.md` live beside the seeds.
- **Seeds.** `bench/seed/<name>.mjs` default-exports `async ({ workspace, dataDir, base, port, onClose }) => config`:
  it writes pages, thread files, plugin data and `.mcp` entries the way the product itself
  stores them (`docs/donnees.md`), and returns the YAML of the instance configuration. Seeds are
  data written to disk, never a route added or a mock of a module. One seed per instance
  configuration the screens need (`docs/ecrans.md`, "Seeded data for captures"): `base`,
  `empty`, `config-writable`, `config-readonly`, `oidc` (with a stub identity provider,
  `bench/oidc-stub.mjs`, so E-1's sign-in and refused gates are real), and `plugins`.
  A seed may also export `scripts` (fake-engine answers, `bench/seed/_scripts.mjs`), `engine`
  (MCP health and credential state the fake engine reports), `config` (`file: writable |
  readonly | none` — `none` is answered 404 on `/api/settings` by the launcher, since `start()`
  always has a `configPath`) and `ready({ url })` (the turns that must be running). The seeds
  are checked by `bench/seed/check.mjs`, which names each measure in default.
- **Sweep.** `node bench/sweep.mjs [--skin <id>] [--locale en|fr] [--out <dir>] [--only E-n]`
  starts, for each seed it needs, the launcher as a child process, and drives Chromium from the
  environment: Playwright is imported from the global npm root (`npm root -g`), never from the
  repository (AD-3). It captures each screen at 1440×900 and at a 390×844 touch viewport, in
  `light` and `dark`, to `<out>/<skin>/<E-n>-<name>-<theme>-<viewport>.png` (default `<out>` is
  `bench/shots-sweep`, ignored by git). A screen table in the script lists, per `E-n`, the
  route, the gesture that opens it and the **selector that proves it is that screen**; a capture
  whose selector is absent, or that shows `.adestia-gate__card--fatal` or a loading state, fails the sweep
  and names the screen. The capture of one screen lives in `bench/lib/capture.mjs` (a module of its own, because `bench/sweep.mjs` runs its sweep as soon as it is imported): every wait for the chat shell, the phone's shell screen or the screen's proof selector lasts `APPEAR_MS` (60 s) — and, under `--skin` on a screen that has the shell, so do the waits for `html[data-skin]` and for the skin's stylesheets (`skinWorn`; then up to 5 s for the module's brand, never a failure) — and a capture whose wait ran out is retried once in a fresh context, so a busy pod does not fail a sweep by itself. Only that timeout is retried: a loading or fatal screen, a capture file under 500 bytes, or a timeout in a gesture's own wait (editor, composer, click, service-worker cache, `page.goto`) fails at once. After a second timeout the screen's remaining captures are not tried and are counted as failures (`FAIL … not tried`). The sweep exits non-zero on any failure and prints a count.
- **docker.** `bench/run.sh` and `bench/bench.mjs` are untouched except that the Playwright
  import falls back from `/usr/lib/node_modules` to the global root. Scenarios keep working.

### AD-4 — The charter extends the inherited livery
The base palette is the one inherited in `tokens.css` (decision of 2026-08-24). Failing
contrasts are fixed by lightness only, or by a `*-text` twin token; the dark palette is
written once; one type scale, one radius set; icons are Lucide, bundled; shared components
are first CSS classes of the shell (so vanilla-JS plugins can use them), with thin React
wrappers in the shell. The tokens and a small documented set of these classes (button,
sheet, empty state, field) become part of the plugin contract, additive and versionless like
the tokens already are; a plugin still imports no shell code. The `plugin-author` skill
(`skills/plugin-author`) documents these classes — tranche charte.
*Rejected*: a new palette (two products under one name); CSS-in-JS or a third-party
component library (a new dependency for what classes do). *Reversed if*: a measured
contrast cannot reach AA by lightness or a twin token.

### AD-5 — Every word through the locale, skins included
The skin owns its words in both languages and the shell hands it the locale: an additional,
optional input to the skin module, the one contract change of this epic, and only for words
(`B-1`). It is additive: a skin that ignores it works unchanged, including skins from
`extensions.skinsDir` or `extensions.sources`. The skin keeps its persona's register and voice
(`B-8`, `B-10`). The shell hands a skin its locale (`SkinFactoryContext.locale`,
`packages/web/src/app/skin.ts`) and the bundled skins use it (`skins/nestor/skin.js`), by `B-8`.
*Rejected*: leaving skin words out of i18n — an `en` instance greets in French
(`skins/nestor/skin.js`, `skins/dobby/skin.js`). *Reversed if*: skins stop drawing text.

### AD-6 — Documentation layout
`docs/` for the product (`parcours.md`, `ecrans.md`, `donnees.md`, `charte.md`);
`ARCHITECTURE.md` for the map and `AD-n`; `DESIGN.md` kept as the record of principles and
the pre-epic decision log (ordered chronologically, its "what is built / not built" parts
replaced by pointers); `CHANGELOG.md` for the history of versions; `.agent/status.md` for
the state only; `.agent` mission and questions files of closed work removed (git keeps them).
*Rejected*: rewriting `DESIGN.md` into ADR files — 3000 lines of reasons for no reader
gain. *Reversed if*: `DESIGN.md` stops being read as a whole.

#### Detail of the documentation tranche (AD-6, B-4, B-5)

The tranche changes no code: it only writes and deletes Markdown, plus the dead comments
nobody else owns (none: R-7 belongs to serveur and plugins). It runs last, on the final
screens, and carries four things.

**1. `.agent/status.md` says the state, and nothing else.** Under 150 lines, in this order:
the current version and what it is (tag, deployed or not, per body); *Known defects* (the
section of this file is the source; status points at it and adds only what is not yet
there); *Half-built* (functions that exist and are reached by no screen, written as one
line each); *Traps still true* (each in two lines: the symptom, the cause); *Where to
look* (pointers to the docs above, to `CHANGELOG.md`, to `bench/README.md`). A version
paragraph leaves status.md for `CHANGELOG.md` whole, its "Reste / pièges encore vrais" tail
too when the trap is gone; a trap still true (checked against the code, not recopied) is
rewritten short in *Traps*. status.md stays in French (`.agent` is French).

**2. `CHANGELOG.md` is the history.** English, one `## vX.Y.Z — date` per version from the
oldest the status file knows (v0.61.0) to the current one (the latest git tag: no `package.json`
carries a version), oldest first; what status.md names from before v0.61.0 sits in an
"Earlier than v0.61.0" section at the top; each entry keeps
the paragraph's first sentence (what changed for the user) and the *why* it carried, and
drops the recipe and the deployment chatter. Versions with no entry (tagged by mistake, e.g.
v0.87.3) get a line saying so. The paragraphs are moved, not re-derived: a version whose date
or content is not in status.md is not invented. The epic's own changes enter as one
`## Unreleased — adestia-qualite` entry, written from the merged tranches' commit messages.

**3. `DESIGN.md` is ranged, not rewritten.** (a) *Decision log*: entries in one order,
oldest first, by the date each opens with; entries with no date keep their place after the
dated entry they follow. Reordering moves blocks whole. (b) *What is built, and what is
not*, *Spikes* and the header line "implemented unless marked not built yet" are replaced
by a short pointer to `docs/parcours.md`, `docs/ecrans.md`, `ARCHITECTURE.md` and
`CHANGELOG.md`, each *not built yet* item that is built now deleted and each that is not
moved to *Half-built* in status.md. Reasons stay: nothing in the principles and the
per-subject sections is cut (AD-6, rejected: ADR files).

**4. The rest is read against the code.** README (what it is, launch, test, launch on the
fake engine, capture screens: the commands the banc tranche documented), CLAUDE.md (package
map and commands, as built), this file (map, every R-n *Outcome* filled, defects), the four
`docs/` files (every Q-n `closed` or `kept: reason`), `plugins/README.md`, `spikes/README.md`
(the pointer to the list of open spikes goes: DESIGN.md's *Spikes* is a record, not a list of open
work), `packages/*/README.md`, `packages/schemas/CHANGELOG.md`. Closed work leaves
`.agent`: a `mission-*.md` and its `questions-*.md` go when the work shipped (the chantier
is in status.md or CHANGELOG), `migrate-frame.mjs` stays only if the migration it did is
still undone (`questions-migration-contenu.md` says), else goes with them. Git keeps them.

**What counts as a contradiction** (the bar of the fresh-context documentation pass, made by a `relecteur-depot` agent that reads the code): a command that does not run, a
file or symbol the text names and the repository lacks, a number (count of skins, of
plugins, of tests) the code contradicts, a "not built" the code builds, a decision and its
reversal both standing. Style is not one.

**Verification, by search:** a search for the stale phrases about the number of skins and about open spikes, over every `*.md`, empty;
`git grep -n "not built" -- DESIGN.md` empty outside quoted history. The committed
regression test `bench/tests/doc-besoin.test.mjs` checks relative Markdown link targets
(excluding package tests, nested spike documents and skills) and collects `var(--x` uses in CSS
under `packages/web/src` and `plugins/*/web`, subtracts definitions in CSS, skins and
scripts, and reports any remainder. Run it with
`node --test bench/tests/doc-besoin.test.mjs` to check B-4 and B-5 (B-5: after a stable tag the last CHANGELOG title is that tag or its next version; after a series pre-release `vX.Y.Z-serie.K` it is `vX.Y.Z-serie.J` with `J <= K+1` (it may lag, one ahead at most) or `vX.Y.Z`; `status.md` cites that title, and no existing *stable* tag lacks its entry (a pre-release owes none: its entry races the merge that lays the tag) — only tags merged into HEAD (`git tag --list 'v*' --merged HEAD`) count, so the tags of an epic not yet merged do not turn `main` red; the rule is the pure `checkVersions` of `bench/tests/lib/doc-version.mjs`, pinned by `doc-version.test.mjs`, and `scripts/suite-attestee.sh` fetches tags when the clean checkout has none). Skin declarations
and JS/TSX inline parameters count as definitions outside those stylesheets;
this does not mean the CSS-only difference is empty.

### AD-7 — Out of this epic, because they change behaviour
*Reopened for one point by `adestia-correctifs` (AD-15, AD-17 pages): the CRLF divergence below is repaired there, `pages.ts` and `schedule.ts` aligned on `content`, with a test written first and a CHANGELOG line. The rest of this decision stands.*

Unifying the frontmatter parsers (`content/src/frontmatter.ts` accepts CRLF; `pages.ts`
› `splitFrontmatter`, its `parseScalar`, and `schedule.ts` › `frontmatterOf` /
`stampField` do not, and read scalars differently); unifying `copyMarkedTree` with
`skills.ts` › `readSkillAssets` / `deliverSkills` and the other directory walkers
(symlinks, dotfiles, modes, stale files — the catalogue security defects are the
arbitration of `homelab-sdlc-maj-consignes`); wiring `deleteConversation` into the UI.
Written as known defects. *Rejected*: doing them here under AD-1's cover. *Reversed if*:
the owner (Monsieur, the repository's owner) schedules them into this epic.

### AD-8 — Plugin helpers stay copied
`address.js` (journal, voyages, atelier) and the per-plugin word tables (`WORDS` / `FR`)
stay copies. *Why*: a plugin is self-contained and loads from its own folder or another
repository; a shared helper would be a second contract. *Rejected*: a shared plugin helper
module. AD-8 is about JS helpers: the shell's tokens and component classes (AD-4) are CSS
the plugin reads by name, not code it imports. *Reversed if*: the plugin contract grows a
helper surface in `PluginApi`.

### AD-9 — Lucide as an inline sprite, vendored
The icons are Lucide (ISC), the subset the screens use, vendored in
`packages/web/src/app/icons.ts` as path data and mounted once at boot as a hidden `<svg>`
sprite; any markup of the page — the shell's React or a plugin's vanilla JS — draws one with
`<svg class="adestia-icon"><use href="#adestia-i-<name>"/></svg>`. No runtime dependency, no
file to fetch (the instance may be offline, or behind a strict CSP; the service worker
needs nothing more), no base-path trap. The data is copied from the `lucide-static` package
at build-of-the-task time, with its licence in the header of the file.
*Rejected*: `lucide-react` (React only; plugins are not React); an external `icons.svg`
(`<use>` of an external file is subject to the base path and the cache, and fails offline
the first time); a CDN. *Reversed if*: the subset grows past a hundred icons (then a
build-time sprite from `lucide-static`).

### AD-10 — The dark palette is written once, with `light-dark()`
Each colour token of the base palette is one declaration, `light-dark(<light>, <dark>)`,
and `color-scheme` (`light dark`, or forced by `data-theme`) picks. This removes the
duplicate dark block (Q-19) without JavaScript: the media query and the attribute cannot
share one selector list, but a function of the scheme can. *Rejected*: a script that
always writes `data-theme` (a first paint in the wrong theme, a behaviour change); a CSS
preprocessor (a build step for one file). *Reversed if*: the supported browsers (the
service worker's audience: current evergreen) lose `light-dark()`.

### AD-11 — One request helper for the web
`packages/web/src/app/request.ts` exports `requestJson<T>(fetchImpl, path, init?, t?)` →
`{ ok: true, status, data: T } | { ok: false, status, error, data? }` and `jsonInit(method,
body)`. It never throws (a network error is `{ ok: false, status: 0 }`); `error` is the
server's `error` field or a **translated** fallback (`request failed (404)` in the locale when `t` is passed, Q-4; the key is `request.ts`'s `FALLBACK_KEY`, distinct from the capitalised sentence `useRequest` shows). A network error carries the exception's own message; `useRequest` replaces it by "The server is not responding".
It is what every `fetchImpl(` call site of the web becomes; a call site keeps its own
meaning for failure (silent, inline message), only the plumbing moves. `fetchImpl` stays
the injected dependency (tests). The 14 live guards stay in each effect (they belong to the
component's lifetime); a `useRequest`-style hook is *not* introduced (a new abstraction,
none of the sites share a shape; *reversed by AD-29*, which introduces `useRequest` for the loading/failure shape).
*Rejected*: a hook layer over every fetch (a new abstraction); a client class. *Reversed
if*: the charte tranche finds a third of the sites sharing one loading/error shape.

### AD-12 — The chat's code: one message conversion, one request path, three hooks
Three decisions of the chat tranche, none changing a behaviour.
(a) `toMessage` lives once, in `chat/messages.ts`, as `toMessage(stored, { signatures })`
with `signatures` defaulting to `true` (the chat's behaviour). `Delegations.tsx` imports it
and passes `{ signatures: false }`, which keeps today's drift as a written defect (AD-7:
whether a delegated conversation should show signature cards is a behaviour).
(b) Every `fetchImpl(` of `chat/` goes through `app/request.ts` (AD-11). Six sites do not
use `requestJson` and take `requestRaw`: two stream (the turn POST and the attach GET hand
the caller a `Response` to read as it comes), four do not (the upload, the stop, the
archive and the delete read only the status or a single body, and need any HTTP status
back whole). `request.ts` gains one additive function, `requestRaw(fetchImpl, path, init?, t?)` →
`{ ok: true, response } | { ok: false, error }` (never throws; any HTTP status is a
`response`). The upload keeps the server's `error` and the joined list of refused
files; an HTTP refusal without an `error` first used the translated
`request failed (%n)` fallback with the response status (Q-4); the chat slice then
replaced it, for the upload, by the translated `upload failed` (see Known defects). A thrown network
failure becomes that fallback with status 0 when `t` is supplied to `requestRaw`,
replacing the raw `Error.message`. Without `t`, `requestRaw` keeps the network
message; `live.ts` uses this form without displaying its error. `requestJson`
keeps a non-empty network `Error.message` even with `t`, using its translated
fallback only when that message is absent. An upload whose answer cannot be parsed
no longer shows the parser's message: it reads `upload failed` (`Composer.tsx` › `useUploads`).
(c) The three giants split by lifetime, not by line count: `useConversations` into the
store of open conversations (`useOpenConversations`: state, load, reconcile), the live turn
(`useTurn`: send, stop, hold, attach, cadence) and the tab/list actions (`useTabActions`:
open, shut, archive, reorder, drafts) behind the same returned object (the three are local to `useConversations.ts`, only `useConversations` is exported), so `Chat` and the
tests see no change; `Chat` into `Chat` (state and wiring), `ChatHeader`, `TabStrip`,
`ConversationList`, `Thread`; `Composer` into `Composer`, `useUploads` (local to `Composer.tsx`) and the existing
`ComposerFold` and `AttachmentTray`. Exports that tests import keep their names and paths.
*Rejected*: a state library or a reducer rewrite (a new abstraction, a risk to the live
turn); extending `requestJson` to streams (its result type is JSON by contract); leaving
`stream.ts` on bare `fetchImpl` (the criterion says one path). *Reversed if*: a hook cannot
be cut without moving state that two of them write, then that state stays in the first and
the target R-12 reads "kept: reason" for that hook.

### AD-13 — The pages' code: one paths module, one ready signal, cuts by lifetime
Four decisions of the pages tranche; none changes a behaviour.
(a) `app/paths.ts` holds `prettify` and `folderOf` once (the three `prettify` bodies and the
two `folderOf` are identical, checked). The two index rules the pages tranche first named,
`isIndexFile` and `isIndexPath`, **no longer exist**: AD-40 made `INDEX.md`, `index.md` and
`x/x.md` ordinary pages, and a folder's title, icon, colour and owner come from its
`.folder.md` (`folderSettings` of the index, read by `sections.ts` and `owners.ts`). No path
stands for its folder; an address naming a folder and no page opens the folder route
(`useRoute`).
(b) Home's loading state needs a signal the shell does not give: `useInstance` returns
`ready`, false until the plugins are loaded **and** the first index request has answered
(answer or failure — a failed index is "ready, empty", as today). It is additive; nothing else
of the hook changes. E-2 draws the shared spinner row in place of the mosaic and the empty
state while `ready` is false; the greeting, the hero and the ask bar do not wait.
(c) The giants split by lifetime, as the chat tranche does for its own giants. `App` into `App` (gates, state,
wiring), `CanvasHeader` (the phone's back to the chat, the breadcrumb, the driver label, the
cog slot) and `Canvas` (the dispatch order of `docs/ecrans.md` › Navigation, kept readable as
one function and tested as one). `Home` into `Home` (composition), `Brief` (the brief, its
age and its refresh) and `Domains` (the mosaic and Arrange). `Editor` into `Editor` (wiring),
`useAutosave` (the 1.6 s cadence, the revision, the 409 conflict, the refusal) and the
status line. `Reader` is not one giant function (its longest is 114 lines) but a 1153-line
file: its blocks leave for `editor/reader/` by kind (list and file list, table, figures,
written and contributed rows), `Reader.tsx` keeping the page frame. Exports that tests import
keep their names and paths (re-exported from the old file when the code moves).
*Rejected*: a reducer or a state library for the editor (a new abstraction on the save path);
cutting by line count. *Reversed if*: a hook cannot be cut without moving state two of them
write — then that state stays in the first and the target R-12 reads "kept: reason".
(d) Three additions to the charter, additive and written here because the pages are their
first user: a **chip** (`.adestia-chip`, a toggle button with `aria-pressed`, pill radius,
for the facet pills of E-3 and E-7), an **inline empty state** (`.adestia-empty--inline`: the
empty state's icon at 16 px beside its sentence, for a note inside a block of a page), and
the icon names the screens need beyond `docs/charte.md` § 2 (`grip-vertical`, `eye`, `code`,
`file-question`, `folder-open`, `search-x`). The editor's block bars are built
by Milkdown as DOM, not React: `editor/dom-icon.ts` draws a sprite icon from its name (the
AD-9 markup) so the bars use the same set. *Rejected*: restyling the facet pills as
`.adestia-btn` (a pressed state the button does not have); a chip owned by the charter tranche
(it is already built — AD-13 adds, never edits, its files).
(e) A word is moved, never invented, by `B-8`: where today's string is French the French
table keeps it **byte for byte** and the English key is a literal translation; where it is
English the English stays and the French is a literal translation. The one string sent to the
agent (`Rafraîchis ma une`) keeps its French form on a French instance. *Reversed if*: the owner (Monsieur)
wants the voice of the agent prompts changed — that is a behaviour of the conversation.

### AD-14 — The plugins' tranche: tokens by name, a copied sheet, tables per plugin, a lint and a CSS test
(a) **No second vocabulary.** A plugin stylesheet reads the shell's tokens by name; an alias is a
custom property whose whole value is `var(--<shell token>)` and none survives. A parameter that
carries a meaning (a type colour, a hue, a derived mix) is defined once in the sheet that uses it,
from tokens or hues, never from a literal. `plugins/test/css.test.js` (node:test, run by
`npm run test:plugins`) holds the rules of the plugins' tokens section of `docs/ecrans.md` (its rules are written in the header of `css.test.js` and, screen by screen, in the rows of E-22 to E-31 and « The plugins' screens, as built » of `docs/ecrans.md`; `docs/charte.md` is not touched by it). A second test in the same file compares its `CHECKED` list to the `plugins/*/web/` folders, so a plugin added without its name fails:
an undefined token, an alias, a literal colour outside a `var()` fallback, `999px`, an
`outline: none` without a ring. It reads the token list from `tokens.css`, so a token removed
there fails here. *Rejected*: a lint plugin for CSS (a dependency for six rules a test states).
(b) **The sheet is a copy, by classes.** The shared dialog reaches plugins as CSS classes and a
three-line contract (AD-4); each plugin that opens a sheet carries its own ~30 lines of behaviour
(`web/sheet.js`; an effect in meals' React view) — AD-8's rule, applied: a plugin loads from its own
folder or another repository and imports no shell code. *Rejected*: a `data-adestia-sheet` helper
shipped by the shell (a second contract, AD-8; the charter tranche also declines it). The two
full-screen modes (atelier's step mode, the scan camera) are not sheets: they keep their full
screen and take the sheet's behaviour contract and z-index family.
(c) **Words: one table per plugin, English keys.** Atelier gets the table it lacked
(`web/words.js`), `t` injected into its engine like `crumbs` and `href`; its `fr` values are
today's French, so a French instance reads the same words (B-1). Parcours and project-management
get the same. Messages of `regles.js` / `convert.js` go to the CLI and MCP tools, not to the
screen, and stay French; the agent prompts stay as written. The class test `plugins/test/words.test.js` (it already
reads the tables the way the shell does, the atelier's included once it has one) gains the *tu* rule; its correction list is empty, with no pending exception.
(d) **Lint.** `eslint.config.js` (the serveur tranche's file, extended here) drops `plugins/**` from
`ignores` and gains a block for `plugins/**/web/**/*.js` (browser globals; the `react-hooks` rules apply, since
journal, todo, listening-post and meals call hooks through `createElement`) and one for the
plugins' other `.mjs`/`.js` (node globals); the vendored `plugins/scan/web/decoder.js` (448 KB, third-party) joins the ignores with
the reason. `npm run lint` covers `plugins`. A finding is fixed, or turned off for the rule with
its reason written beside it (the file's own convention); no `eslint-disable` without a reason.
(e) **Superseded by AD-24 a.** The native `confirm()` of the atelier (resetting a layout) and the `window.alert` of
voyages (a refused gesture) stayed at the styling tranche (Q-20, *the flow would change*); the plugins tranche replaced
them with each plugin's own sheet, so neither dialog exists any more. In plugin sheets only `820px` is a breakpoint; 520, 560, 640, 720 and 900 px are kept
(*kept: moving a width changes the layout between phone and desktop, a redesign the mandate does
not ask for*). Plugin buttons, fields and empty states do not adopt the charter's classes, except
backs, exits and the sheet's close button.
*Rejected*: moving the aids copied on purpose (`address.js`, word tables) into a shared module —
AD-8. *Reversed if*: the plugin contract grows a helper surface in `PluginApi`.


## Decisions of adestia-correctifs

The second pass. `adestia-qualite` was not allowed to change behaviour (AD-1) and wrote what it
found under *Known defects*; this epic repairs those, behaviour included. Its needs are
`B-13` to `B-16` in `docs/parcours.md`; its work is the register below.

### AD-15 — A correction makes the behaviour right, it does not invent one
The right behaviour is read in `docs/parcours.md` and `docs/ecrans.md`; where they are silent,
in what the product already does elsewhere. Every changed behaviour gets a `CHANGELOG.md`
entry and, where a journey or a screen states it, its text is corrected in the same task.
*Rejected*: choosing the richer behaviour when the docs are silent — that is a new function, and
goes to the closing recommendations. *Reversed if*: a defect has no right answer in the docs and
none elsewhere in the product; it is then kept under Known defects with that reason.

### AD-16 — Reproduce first, then fix, then pin
Each defect of the register starts with a test (or a bench scenario for a screen) that fails on
the defect, written before the fix. A defect that cannot be reproduced is not "fixed": it
leaves the register as *not reproduced*, with the attempt written in Known defects. A fixed
defect leaves Known defects and `.agent/status.md` in the same commit, and the tranche's task names it.
*Rejected*: fixing from the description — several entries say "seen in the code; behaviour not
yet reproduced" (frontmatter CRLF) or "whether it predates the epic is unknown" (MCP counts).

### AD-17 — The register: every defect has a tranche, or a written reason
| Tranche | Defects (Known defects, kept parts of `docs/ecrans.md`, non-blockers) |
|---|---|
| chat | built by AD-23: the refused turn (429) is explained, the sent message draws `paperclip` and names instead of `📎`, the three CSS leftovers are guarded (already repaired in `e00156a`), as is the `upload failed` fallback, which the slice then extends to an upload answered with no readable sentence (B-16, see Known defects), the composer fold is pinned, the chat race is in the CHANGELOG (AD-19). Kept, with their reason under Known defects: the native model select and the delegations' missing signature cards |
| pages | built by AD-25: the root page breadcrumb no longer invents a folder, the page diagnostic follows the locale, frontmatter CRLF is read as the editor does (`pages.ts`, `schedule.ts`, planif against `content`); proof in `bench/pages-proof.md`. Kept, with its reason under Known defects: the open page is not refreshed after an agent write (P-5 step 7) |
| shell | built by AD-24: Nestor’s arrow is SVG, MCP counts agree, Skippy’s phone band stays on one line, E-14’s switch stays beside its title, E-19/plugin manifest headings follow the locale, the spin rule is single and `CataloguePopin.refresh()` shows thrown errors. Token `autoComplete`: not reproduced, already `off` since `64dee0f`. Kept under Known defects: English validator field lines (a new keyed table would be needed). Nine dispositions and eight complete visual passes: `bench/shell-proof.md` |
| server | none left: the configuration file mode, the `user-tokens.json` comment and the `register*` re-exports were repaired by AD-22 |
| plugins | built by AD-24 a/b/c/d: the atelier reset and voyages refusal use their shared sheet (Q-20, asynchronous, no narrowing); piece counts and composed phrases follow the locale; the walking map fills its box; the scanner returns focus to the phone composer; plugin chrome uses the sprite or its visible word; Amber is the owner’s assessment and inferred delay is dashed; `:::content` dates follow the instance locale. Proof: `bench/plugins-correctifs-proof.md`. Kept under Known defects: E-23/E-27 server sentences, E-25 workbook words, E-26 item types and raw gesture errors (data, no translation table) |
| debt | R-2 one-line aliases of the drivers and R-6 exports kept only for tests (removed, tests import the module that owns the symbol); bench duplicates (`launch(seed)`, `loadPlaywright`); fake-engine options with no caller; `doc-besoin.test.mjs` into CI; the two duplicate guards on `DESIGN.md`; typed lint rules switched on if the repo passes them; `.agent/migrate-frame.mjs` lint errors — closed: `no-misused-promises` (3 findings) and `await-thenable` (1) are on for `packages/**` and `plugins/**` and their findings fixed; `no-floating-promises` stays off (644 findings, under Known defects); `.agent/migrate-frame.mjs` no longer exists (9960469), its errors are not reproduced |

Kept on purpose, with their reason, and still under Known defects: the workbook's, the cards' and the server's
own words that are author or engine data (E-25 piece names, E-26 card types, E-23 and E-27 sentences
built by the server unless a table keyed by them already exists).

A row may be narrowed — a risky correction kept for later, written under Known defects with its
reason — never dropped without a line.
*Rejected*: one tranche per defect (36 tranches, each paying the same full-suite cost); one tranche
per Known defects bullet order (it mixes areas that review differently).

### AD-18 — What stays out: functions, not defects
The "Lacks" cells that name an absent function are not repaired: loading states of E-3, E-4, E-9,
E-10, E-11, E-13, E-16; an offline screen (E-21; the banner is built, *superseded: AD-27*); a retry for E-8
(*superseded for E-3, E-4, E-8, E-9, E-11 and E-13, built by `adestia-ajouts-chargements`: AD-29*; *for E-10, built by `adestia-ajouts-mcp`*; *and for E-25 and E-28, built by `adestia-ajouts-plugins-chargements`*); a
confirmation before Remove (E-10) (*superseded: E-33, built by `adestia-ajouts-mcp`, AD-31*); the empty states of E-4 and E-7; a delete command for
conversations (`deleteConversation` has no screen); the half-built items of `.agent/status.md`
(`ask` posture, usage view, Copilot permission feedback, `adestia init`). They go to the closing
recommendations, posted in this epic's discussion at the end of the framing.
*Reversed if*: Monsieur retains one; it comes back as a new idea.

### AD-19 — The chat race is already in `main`; it is written as a change
Before v0.95.0 `send` held a second message only while `turning` was set, which happens after the
POST; the Stop button reads `live.running`, up from the keystroke. A message sent in that gap
left as a fresh turn and was never drawn as held (`main` of 2026-10-16, `useConversations.ts`).
Commit `c549a5d` (v0.95.0) holds it. The chat tranche writes it in the `CHANGELOG.md` as an
assumed behaviour change and pins it with the browser test that already exists.

### AD-20 — Proof: four skins, two languages, both themes, both widths
A screen change is judged on bench captures under the four skins, `en` and `fr`, light and dark,
desk and phone (`node bench/sweep.mjs --skin <id>`, run with `BENCH_LOCALE`/`--locale`). The
previous pass swept the default skin in English only. A task that touches no screen says so.
Real engines: Claude by the pod's token; Copilot and Codex by their fakes, their real trial is
Monsieur's before deployment.

### AD-26 — Debt tranche: what is removed, how each removal is held, no screen
`adestia-correctifs-dette` changes no behaviour and touches no screen (B-13 is held by suite guards
written first, red until the removal, then green). Inventory taken on `epic/adestia-correctifs`
(re-take it with the commands given; the code may have moved):

- **Drivers' one-line aliases (R-2).** An alias is a binding of one identifier to another, or a
  wrapper whose only job is to pass a module's table to a shared helper: `export const usageOf =
  codexUsage` (`codex-cli/events.ts`), `const usageOf = copilotUsage` (`copilot-cli/events.ts`), and the
  `classifyAuthError` / `explainAuthProblem` wrappers of `codex-cli/auth.ts` and `copilot-cli/auth.ts`.
  Removed when no production file needs the short name; a wrapper a production file calls with its own
  table stays (it is a binding, not an alias) and is not counted. Tests import `engine-aids.ts` and pass
  the table. The guard: a suite test lists `packages/drivers/src/**/*.ts` and fails on a line
  `^(export )?const \w+ = [\w.]+$` that is not a literal constant (first written, red on `usageOf`).
- **Exports kept for their tests (R-6).** The table "Internal exports kept for their tests" (under "How the server tranche meets its targets" below) is
  emptied row by row. Per row, the rule: (1) the behaviour is reachable through a function the module
  exposes to production (`exchangeCode` through the OAuth flow, `quotaReportOf` through `describe`/`usage`)
  — the test goes through it and the export goes; (2) it is not reachable (a pure unit with no public
  entry, a package-index symbol the web or server tests need) — the export stays and the row keeps one
  line saying why. A row never stays without its reason. `node scripts/unused-exports.mjs` falls from 178 (the design-time list; the tool's raw count then was 292, see the baseline below) to 150;
  the new count is written beside the old one. The guard: a suite test reads the table and fails if a row
  has no reason or names an export that is absent from the module (rows cannot rot).
- **Bench duplicates.** `loadPlaywright` is written ten times (`bench.mjs`, `sweep.mjs`, `scenarios/plugins-matrix.mjs`
  and seven tests) and `launch(seed)` twice (`sweep.mjs`, `seed/check.mjs`; the scenarios' own `launch(locale)` and `launch(skin, locale)` are other functions and stay). Each goes
  to one module under `bench/lib/` that every caller imports; the two `launch(seed)` copies are compared
  first — where they differ, the difference becomes a parameter and is written down, as R-2 did.
  The guard: `bench/tests/bench-once.test.mjs` fails on a second definition (`git grep`).
- **Fake-engine options with no caller.** `createFakeEngine` takes `capabilities`, `mcp`, `auth`,
  `models`, `zones`. No seed sets `capabilities` or `zones`; they become module constants. The same test
  fails when an option is destructured that no seed in `bench/seed/` and no scenario passes. (The bench is
  `.mjs`, outside the typecheck: the criterion's "typecheck fails" is held by this test instead, same
  strength, which also covers the case of an option read by nothing.)
- **`doc-besoin.test.mjs` in the suite.** (Originally a `ci.yml` step, now played by `scripts/suite-attestee.sh`, AD-preuve-2.) The suite plays `node --test bench/tests/doc-besoin.test.mjs
  bench/tests/bench-once.test.mjs` (neither needs a browser). The two tests that guard `DESIGN.md` twice
  (`design-doc.test.ts` and `doc-besoin.test.mjs`) keep the `doc-besoin` pair, which also checks headings;
  `design-doc.test.ts` goes if nothing else is in it. A vitest test (`packages/server/test/ci-workflow.test.ts`, run by `npm test`, so not by the step it guards) reads
  the workflow file and fails if the step is absent. (Since AD-preuve-2 the step is a line of `scripts/suite-attestee.sh`, which that test reads.)
- **Typed lint.** `eslint.config.js` adds `no-floating-promises`, `no-misused-promises` and `await-thenable`
  for `packages/**` and `plugins/**` through the project service, and its header comment ("No rule uses type
  information") is rewritten. The threshold, per rule: if it reports 15 findings or fewer, they are fixed
  (without changing a behaviour) and the rule stays on; if it reports more, the rule stays off and is named
  under Known defects with its count. `.agent/migrate-frame.mjs` no longer exists (removed by 9960469;
  `doc-besoin.test.mjs` requires its absence): its lint errors are "not reproduced". The debt row of the
  AD-17 register above gets its outcome appended in the row's own text (`— closed: …`), as R-6's row does.
  The R-6 outcome carries the recounted figure (150); `packages/server/test/dette-exports-besoin.test.ts` pins it.
*Rejected*: dropping the exports and the tests together (tests are the contract of pure units); typing the
bench (it is scripts, not product). *Reversed if*: a removal changes a built file under `dist/`
(then it is a behaviour and goes through B-13's red-first rule).

### AD-24 — Plugins tranche (shares its number with the shell tranche below; "AD-24 a/b/c/d" always means this one): one flow change, two small repairs of words, three of drawing, one of marks
Written from the code as it stands, not from the register's wording; each repair is reproduced by a
test or a capture **before** it is fixed (AD-16), and a defect that does not reproduce leaves the register as
`not reproduced` with its reason (B-14).

(a) **Q-20 — the two native dialogs become the plugin's own copy of the shared sheet.** The atelier
(`wbreset`, "Drop your layout and go back to Alfred's?") and the voyages (`vgesture`: "Gesture refused" and
"Gesture impossible") each already carry `web/sheet.js` (AD-14 b: `makeSheet(t)`, `role="dialog"`, scrim, Escape,
Tab kept inside, focus returned). Both gain a *message* form of that sheet, no new component and no new
contract. **Atelier**: a question, two buttons: *Cancel* (focused first, since the gesture destroys the
layout; Escape and the scrim also cancel) and *Discard my layout* / *Abandonner ma mise en plan* (accent, destructive wording; the question keeps its table entry); confirming does what the
`if (confirm(...))` branch did, cancelling does nothing — the same two outcomes as today. **Voyages**: the refusal or the
failure is the sheet's body, one button *Close* (Escape and the scrim too); the card stays where it was and
`paintVoyage()` runs when the sheet is closed, not before (the native alert blocked the repaint; the sheet must not
let a half-updated board show under it). This is the epic's one deliberate flow change: the answer is now asynchronous, so
the gesture's code continues in the button's handler. It is written in `CHANGELOG.md`, in `docs/ecrans.md` (E-25, E-26, Q-20
and the "kept" cell of both rows), in P-11 and in the atelier/voyages lines of the journeys. *Narrowing*: if the atelier's
bench mode (`.atelier-full`, one z-index above the sheet) hides the sheet, the sheet takes the higher z-index
inside that mode only; if that cannot be done without touching the drawing, the task stops and says so (it does not choose); the narrowing — the atelier gesture kept native, written under Known
defects with the reason, the voyages one still landing — is then a decision taken and traced outside the task. *Rejected*: a shell helper in `PluginApi` (`api.confirm`) — a new
contract surface, AD-8; a toast for the voyages (it would vanish before being read).

(b) **Words the plugins compose themselves.** The planif and listening-post ("veille") screens, and every other plugin's `t()` call, are read
by `plugins/test/words.test.js` (it already fails on a missing French entry; its `TU_A_CORRIGER` list is **already empty**, so
that part of the register is closed — the task writes that down and does not invent an exception). What the task does is
reproduce what the sentence list *cannot* see: a phrase built by string concatenation or a template with an English word
around a `t()` (`${t('Gesture refused: ')}…`, `"⚠ %distance m from the route"`, `until %when`, the planif "clock off" line), under
`fr` on the bench, and give each one an entry, or a `%`-parameter, so the whole sentence is in the table. The
sentences built by the server (E-23, E-27) are not touched (AD-17 keeps them).
"1 pièces" (E-25): the table gets a singular entry (`'%n piece': '%n pièce'`, keeping `'%n pieces'` plural) and the
callers choose with the count the way `Cut the column (%n piece)` already does; zero reads "0 pièce", as the French does. The date of
`:::content{on=…}` (`editor/reader/ContentBlock.tsx`) is drawn through the shell's locale (`Intl.DateTimeFormat`, the
format the reader's other dates use); a value that is not a date is drawn as written, as today.

(c) **Drawing.** *E-28*: `carte.js` `taille()` reads the box's current client height when the walking mode is on
(`pc-full` / the class the walk sets) instead of the 0.62 ratio capped at 420 px, and redraws on the mode change and on
resize; outside the walk it returns what it returns today. *E-30*: when the scanner closes and its `opener` is no longer connected
(the composer folded its buttons), the focus goes to the composer's field; the plugin does it in `scanner.js` with
`document.querySelector` on the shell's composer field role, and the chat tranche's fold is what makes that element
stable for the browser test (hence the dependency, an ordering one: the fix itself reads only "the opener is gone"). *Amber*: the colour `--warning` means one thing in project-management: the owner's `Amber`
assessment (`.pm-timeline__span--amber`, `.pm-subproject__ico--amber`, the Amber chips). **Inferred lateness**
(`.pm-timeline__span--late`, the late milestone rules) leaves `--warning` and is drawn by shape — a dashed outline in `--text-muted` over the
same raised surface, plus the existing hover word — so a skin that flattens hues still tells the two apart, and the
colour keeps the owner's word only. `plugins/test/css.test.js` gains the rule: in `pm.css`, `--warning` appears only in selectors that name
`amber`. *Rejected*: moving lateness to `--danger` (it would read as the owner's `Red`).

(d) **The emojis kept in plugins.** The charter kept them under B-1 ("replacing adds icons to the contract"); B-1 is lifted for
the register, and no icon is added: the sprite's closed list is enough. Two kinds, kept apart. *Content marks* are the
author's or the engine's data and stay: `journal.ico`, an item's `ico`, the trip item types of `voyages`, a manifest tile `ic:`,
the `⛰` of a route card. *Chrome companions* — an emoji the plugin itself puts beside a word or on a control — go: `🖐` in
the voyages hints and the tray foot and `🧭 Follow`, `🥾 Walking mode` lose their emoji (the word carries the meaning); `📄 page`
chip → `file-text`; `📝`/`📎` marks of the todo rows → `pen-line`/`paperclip` with their title kept; `🗄 n` of the journal →
`archive`; `⚠ …` of listening-post and parcours → `triangle-alert`; `Done 🎉` of the atelier loses the emoji; the `🎧`/`🎬` fallback glyph of
listening-post is content (the media type) and stays. The `✦` of "extract" / "what's new?" and the `✓` of ticks are typographic glyphs of the plugins'
own vocabulary, not emoji: kept, and written as such in `docs/ecrans.md`. Each replaced mark keeps a text name (`title` or visible word); an
icon never stands alone (charter, backs). A test in `plugins/test/` lists the chrome companions it forbids in `web/*.js` string
literals (an allow-list of the content marks above, by file) — written first, red on `main`.

(e) **Order of the tests.** For (a) a node:test on each plugin's sheet (cancel / confirm / Escape, focus back) and on `vgesture`
with a fake `call`; for (b) a `words` test per concatenated sentence; for (c) a jsdom test of `taille()` in walk mode, the scanner
close test, and `css.test.js`; for (d) the emoji test. The bench scenario (`bench/scenarios/plugins-*.mjs`) takes the screens of
E-23 to E-31 touched here, **before and after** for E-28, under the four skins × `en`/`fr` × light/dark × desk/phone (AD-20).

*Reversed if*: the atelier's sheet cannot sit over its bench mode (see the narrowing above).

### AD-22 — Server tranche: four repairs, no screen
Read on `epic/adestia-correctifs` before any code. No screen is touched (the tranche says so, AD-20).
Built: the four repairs below are in the code, each with its test; the text keeps the design's wording ("Repair:", "today it boots") for the reason behind each.
- **Conformance at boot.** `start()` builds the driver (`buildDriver` or `options.driverFactory`)
  and then trusts `driver.describe()`. Repair: right after the driver is built, before
  `checkPermissions`, `start()` calls `assertConformance(driver, driver.describe())` (exported
  by `@antorfr/adestia-drivers`), so a bad driver stops the boot with the message that function
  already writes — `Driver "<id>" is not conformant:` and one line per `ConformanceIssue`. It
  applies to the driver the instance arms, whether built or injected by `driverFactory`; the
  stage order stays pinned by `start-order.test.ts`. Reproduced by a test that starts with a
  `driverFactory` whose descriptor declares a capability it lacks the method of: today it boots.
  The test doubles of the suite (`ScriptedDriver` and others) must pass the check; one that does
  not is a real finding, repaired in the double and written in the tranche's report, never by
  skipping the check. Behaviour changed: an instance that booted with a lying driver now refuses
  to boot — a CHANGELOG line.
- **Configuration file mode.** `replaceContents` (`settings-file.ts`) writes a sibling and renames
  it over the target; the sibling is created with the umask's mode, so a 0600 file comes back
  0644. Repair: read the target's mode before writing and apply it to the sibling before the
  rename (`chmod` on the temporary file, not `writeFile`'s `mode`, which the umask masks). The
  in-place fallback already keeps the mode (it truncates the same inode); a test pins both
  paths. A target that does not exist yet keeps the default. Written in the CHANGELOG.
- **`user-tokens.json` comment.** The module comment says "refresh tokens only". The `Entry`
  carries `accessToken` and `expiresAt` too, and `store` is written whole (`user-tokens.ts:87`).
  The content is the truth, so only the comment changes: it names the access token and its
  expiry (kept so a second turn within the hour does not call the provider again), still 0600,
  still never in a cookie or in the agent's workspace. A guard test reads the comment and
  fails if it again claims "refresh tokens only" while `Entry` has `accessToken`. No behaviour
  changes, so no CHANGELOG line.
- **`register*` re-exports.** Six old files re-export what `routes/` owns: `callback.ts`,
  `files.ts`, `pages.ts`, `static.ts`, `watch.ts` (named `register*` and their option types) and
  `mcp-routes.ts` (a pure `export *`). Repair: the re-exports go; `app.ts` already imports from
  `routes/`. The tests that import `register*` from the old files import `routes/...`
  (`pages-stores`, `pages`, `callback`, `mcp`, `files`, `static`, `watch`). `index.ts` stays the
  package's public type surface and keeps exporting those types (`StaticOptions`, `PagesOptions`,
  `FilesOptions`, `DelegationPort`, `McpDependencies`), but its `export type … from` lines point
  at `./routes/…`, where they are owned, not at the six old files. `mcp-routes.ts` is deleted if nothing else imports it. The
  pages tranche depends on this one precisely because `pages.ts` stops re-exporting. The
  guard is a suite test with two parts. Over the six old files (`callback.ts`, `files.ts`,
  `pages.ts`, `static.ts`, `watch.ts`, `mcp-routes.ts` if it still exists): none re-exports
  from `routes/` (`export { register… } from './routes/…'`, `export * from './routes/…'`, or a
  type re-export). Over `index.ts`: no `export … from` line names one of those six files for a
  symbol `routes/` owns; its lines to `./routes/…` are the public surface and are allowed. The
  helper re-exports of `buildVersion` and `sseFrame` in `app.ts`, and `mountPluginApis`
  in `plugin-host.ts`, are removed by the dette tranche; `SkinPayload` stays in `app.ts` for the
  public package index. The guard does not cover them; it targets
  re-exports, not definitions — `registerPluginVocabulary` in `extensions.ts` is defined there and stays. The rows of the "exports kept only for
  tests" table that name these re-exports leave in the same commit; `R-3`'s outcome says "a
  re-export" and is corrected to say the files keep only their helpers.
- **Known defects and the register.** Each of the four repairs leaves *Known defects* and
  `.agent/status.md` in the commit that makes it (AD-16); the CHANGELOG section
  "adestia-correctifs (unreleased)" is created by whichever tranche lands first.
- **P-10 and P-14.** P-10 (edit the configuration) gains one sentence — the file keeps its mode.
  P-14 (install) is touched only for the boot refusing a non-conformant driver, in the step that
  describes boot. Nothing else in either journey changes.

### AD-25 — Pages tranche: four repairs, the shape of each, and the order tests are written in
Reproduction comes first (AD-16); each repair below says what is expected to be found and what
is written if it is not.

**a. The root page's breadcrumb (`app/trail.ts`).** `trailOf` derives the folder a page sits in
with `path.slice(0, path.lastIndexOf('/'))`; for `INDEX.md` (no slash) `lastIndexOf` is -1 and
the slice drops the last character, so `deepest` is `INDEX.m` instead of the empty parent. The
fake folder reaches the screen only when something accepts it: the section being open
under that name, or an app owning a folder of that name (`holdsPages` compares `folderOf`, so
no page index entry can). The repair is one line: the parent is `folderOf(path)`
of `app/paths.ts`, the function the rest of the shell already uses (R-11), so a root page's trail
is its title alone. The test is a `trailOf` call on a root page (`notes.md`) with the section or the owner
arranged so that the invented name is accepted — red on `main`. The slice is wrong in itself, so
the repair is made whatever the screens reach; if no real route reaches it, the entry is written
*repaired, latent* (no visible effect found) and not claimed as a screen fix.
Same task, E-8: `MissingPage.tsx` draws its folder link only when `folder` is not empty, so a
refused page at the root shows none. The link then goes Home (`#/`), as `docs/ecrans.md` E-8 says; a
component test on a root address, written before, is red on `main`.

**b. E-6 and the banner at 1440 px (`app/ui/Popover.tsx`).** The popover is `position: fixed`,
placed once at open from the anchor's rectangle (`useLayoutEffect` on `[open, anchor]`). It is
not placed again when the canvas scrolls under it or the window is resized, and nothing keeps it
out of the canvas's sticky header (`canvas.css`, `z-index: 5`, under the popover's 101) or the
band above the page (problems band E-19, skin console). The right behaviour, read in E-5/E-6
of `docs/ecrans.md` ("stay inside the viewport"): the panel never covers the header or the bands
above the page; it keeps clear of them by taking the *bottom edge of the canvas header* as its
top limit, and follows its anchor on scroll and resize (`scroll` captured, `resize`), closing
nothing. The canvas bands are read again at each placement, and the canvas is watched for
added or removed children, so a band mounted after the panel opened is avoided too. The cause is **confirmed by a bench scenario at 1440×900 before the fix** (a page with a
block near the top, E-19 band present, the popover opened): if the overlap is another one
(the console band, the read-only banner), the same rule — the panel stays below every element the
canvas draws above the page — covers it, and the cause found is written in the task. If nothing
overlaps in any of the four skins, the defect leaves Known defects as *not reproduced* with the
scenario named. The popover is shared with E-5 and the chat's model list, so the rule is tested on
the component (a `Popover` test with an anchor under a header rectangle) and the bench judges the
three users.

**c. The page diagnostic in one language (`content`, `Editor.tsx`, `SaveStatus.tsx`).** The
sentence is built in English by `validateDocument` and drawn as received. The wire keeps its
English `message` (the 422 body and the agent read it); a `Diagnostic`
gains two additive fields, `code` (`unknown-block`, `no-content`, `no-content-disputed`,
`needs-content`, `needs-content-disputed`, `attribute-required`, `attribute-value`,
`attribute-unknown`) and `args` (the block name, key, value, accepted values, all author data and
therefore never translated). The shell draws `t(<English template with %block, %key, %value,
%accepted>)` filled from `args`; a diagnostic with no known `code` (a plugin's, an older server)
is drawn as received. The `Not saved: %reason` status uses the same function for the first
diagnostic. In English the sentence is byte for byte the server's (a test pins that), so only
`fr` changes. *Rejected*: translating on the server by `Accept-Language` (the server has no
per-request locale for pages, and the agent must keep English); translating by matching the
message text (breaks at the first reworded sentence).

**d. Frontmatter CRLF (`server/src/frontmatter.ts`, `schedule.ts`).** The editor reads fields from
a `\r\n` page (`content`'s `BLOCK` takes `\r?\n`), the index and the schedule do not. The repair
makes `content` the one fence reader: the server's `splitFrontmatter` calls
`@antorfr/adestia-content`'s (exported from its index if it is not), `parseFrontmatter` and
`frontmatterOf` split the head on `/\r?\n/`, and `stampField` finds the block with the same
fence and writes back **in the line ending the note already uses**, so stamping `expired:` on a
CRLF note does not turn it into a mixed file. Scalars keep being read as they are (AD-7: the
shallow reader and `content`'s YAML reader still differ on quoting; only the fence is aligned).
The fence of `content` also takes spaces after the closing `---`, which the server's did not: that
widening is the editor's rule and is written with the change. Every reader of
`server/src/frontmatter.ts` (pages index, instructions, catalogues, shell tools, schedule) gains
CRLF; the CHANGELOG says so. The test is written first on a page and a scheduled note whose
fences and lines end `\r\n`: the index returns the fields the editor shows, the note reads its
`at`/`expired`, and `stampField` keeps CRLF. If the first test passes on `main` (the Known defect says "behaviour not yet
reproduced"), the CRLF defect is written *not reproduced* with the attempt, and the CRLF line-ending
work is not built; the closing fence widened to trailing spaces has its own test, red on `main`,
and is built either way.

Not in this tranche: refreshing the open page when the agent writes (kept then, P-5 step 7; built
by `adestia-ajouts`, AD-21), loading and retry states (AD-18; built by `adestia-ajouts`, AD-29), E-8's retry. E-8's text and the Known defect entries leave with their
repair, in the same commit (AD-16).
*Reversed if*: the reproduction of (b) finds the overlap is the sheet or popover of another
screen: the rule stays, the file changes, and the task says which.
### AD-23 — Chat tranche: what the reproduction found, and the shape of each repair
Built: each repair below is in the code with its test; the text keeps the reasoning.
Read on `epic/adestia-correctifs` before any code, so the tranche builds the true list.
- **Refused turn (P-2 step 4).** Reproduced by reading: `consume` clears `live` when `reread`
  succeeds, and a refusal has nothing stored behind it. Repair: a state that ends with an
  `error` and no part (a refusal, or an unreachable server) survives the reread as an
  error-only `live`, and is cleared by the next send or by leaving the conversation. The 429
  is carried as data (`TurnState.refusal = { status, max? }`, filled by `refusalMessage` from the
  server's `max`); `Thread` says it through `t()` ("Turn limit reached (%n at a time) — try again in
  a moment."), in both languages, because the server's `error` is English. Any other refusal
  keeps the server's text. No server change.
- **`📎` in `stamped()`.** The optimistic bubble must draw what the held bubble draws: a
  `paperclip` icon and the names. `stamped()` stops appending the emoji; the user message
  carries its attachment names as data, and the bubble draws them as the held bubble does.
- **Native model select.** The option goes through `t()` already; what is left to read is the
  native `<select>` and its `Auto` entry. Repair: keep the `<select>` (a custom listbox is a new
  component, AD-18), pin that the option text is the `t()` value and the control carries
  `.adestia-select`. The defect stays in Known defects, rewritten *kept — native control, a custom listbox is a new
  component (AD-18)*. The fiche's `## Livre` is narrowed on this, on the delegation signatures and on the
  composer fold (a pinned test, not a repair); the letter's principle 3 allows it with the reason written.
- **Already repaired before the epic** (`e00156a`, in `main`): the `upload failed` fallback
  through `t()`, `adestia-composer--busy` without a rule, the unused `.adestia-sheet__close`, the
  double `.adestia-sheet__origin`. The tranche takes them out of Known defects as *not
  reproduced — repaired in e00156a*, and adds one suite guard so none comes back. The upload fallback was extended afterwards, to answers with no readable sentence (see Known defects).
- **Delegations and signatures: narrowed, with its reason.** A delegation transcript can carry
  signatures (same JSONL), but `SignatureCards` draws nothing without a `signing` handler, and
  E-13 is read-only with no composer (P-13 step 7): the ceremony belongs to the delegating
  caller. Showing passive cards would be a new function (AD-18). `{ signatures: false }` stays;
  its reason is written in the code and in Known defects, and a test pins that a transcript
  carrying signatures draws no card.
- **Composer fold.** `onFill` already focuses the textarea (`4e6f16f`). The tranche writes the
  composer test first: folded, an empty fill leaves the focus in the field and the draft
  untouched. Green on arrival means *not reproduced* for the composer; the phone focus defect
  (E-30) is the plugins tranche's.
- **Chat race.** `c549a5d` is in `main`; the tranche adds the CHANGELOG entry (AD-19). The
  CHANGELOG gets one section, "adestia-correctifs (unreleased)", created by whichever tranche
  lands first and appended by the others, one bullet per changed behaviour.

### AD-24 — Shell tranche: what the reproduction found, and the shape of each repair
Built: repairs and guards are in the code; the eight skin/locale sweeps and the
nine original dispositions are recorded in `bench/shell-proof.md`.
Read on `epic/adestia-correctifs` before any code, so the tranche builds the true list.
- **MCP counts (E-9 against E-10).** Reproduced by reading: the Settings tile says its count twice
  from two sources, the chip from `/api/mcp/servers` (the servers the screen lists) and the lede
  (`mcpLede`) from `/api/mcp/status` (everything the driver reports, which can include a server
  the screen does not list). The screen E-10 is the truth the tile points to. Repair: the tile
  counts the listed servers once; the driver's health only says how many of *those* need
  attention (a health entry whose name is not listed is not counted). Test first, with two payloads that
  disagree (6 listed, 7 reported). If it is green on arrival (the sources never disagree), the defect leaves Known defects as
  *not reproduced* with the attempt, and the test stays as the guard.
- **Token field without `autoComplete`: not reproduced.** `CataloguePopin.tsx` already has
  `type="password"` and `autoComplete="off"` (since `64dee0f`). It leaves Known defects as
  *not reproduced*; a test pins the attribute. `"new-password"` is not chosen: it is what a
  password manager reads as an invitation to generate one.
- **E-19 and "Invalid plugin manifest".** One cause: a refused extension's reason with no `code`
  is drawn as the server wrote it (`Invalid plugin manifest:\n  - field: message`, from
  `ManifestError`). Repair in the shell only (the API answer is unchanged, AD-17): `say()`
  recognises the lead `Invalid plugin manifest` / `Invalid skin manifest` and says it through `t()`
  (a key in `en` and `fr`), keeping the field lines as the author's data, as the other prose.
  The lines of `ManifestError` themselves (`field: message`, English) stay and are written under
  Known defects: translating them is a table keyed by validator sentences.
- **`CataloguePopin` `refresh()`.** `removeCatalogue` catches a throw and shows it; `refresh`
  has `try/finally` only, so anything thrown after the request (`loadItems`, `onChanged`) escapes
  and the popin shows nothing. Repair: `refresh` catches and shows, as `removeCatalogue` does. Test first
  with `onChanged` that throws.
- **`.adestia-icon--spin`** is declared twice in `app/styles/icons.css` (same rule, plus one `@keyframes`
  duplicate); the second block goes. A CSS test counts one rule and one `@keyframes`.
- **Nestor's `↑`.** It is a text glyph in `skins/nestor/skin.js` (`.nst-invite i`), drawn by whatever
  font the phone has. Repair: an inline SVG arrow in `currentColor` (the `arrow-up` shape the sprite
  uses), in the same 32 px disc. Skins stay declarations: no structure added.
- **Skippy's console band on the phone.** `.console` wraps its cells onto two lines under ~400 px.
  Repair in `skins/skippy/skin.css`: at phone width the band keeps one line (the cells that can go
  are hidden by the skin, the mark and the first status remain). Judged on captures.
- **E-14 switch.** The row (`.adestia-config__head`) wraps between title and switch on the phone.
  Repair: the switch stays on the title's line (no wrap on the head, the label shrinks).
- **E-20** is read under B-16 with the rest: a capture under four skins and two languages; if it
  shows no defect it is written *relu, rien à corriger*. Read on the bench (four skins, `en`/`fr`,
  light/dark, 1440 and 360 px): *relu, rien à corriger* — the one English word under `fr` is the
  fixture plugin's own breadcrumb title.
- **Tasks cut by lifetime.** Behaviour with a failing test first (`shell-textes`: counts, manifest
  words, refresh, spin, autoComplete pin); what is only seen (`shell-habillage`: Nestor, Skippy,
  E-14, E-20); the proof and the register last (`shell-preuve`).

## Decisions of adestia-ajouts

Six kept functions (`docs/parcours.md` › B-17 to B-22). `B-1` of the earlier epics does not bind
them; AD-18's list is what they take from.

### AD-21 — The open page follows the change feed it already receives
`useInstance.ts` already gets `pages-changed` from `GET /api/events` (`app/live.ts`) and refetches
the index. The open page subscribes to the same event: if its path is in the batch, reading mode
refetches the page; editing mode reads the page's `revision` (the event carries only `paths`, no
revision) and raises the "The page changed." banner when it differs from the revision the editor
holds (the one it opened with or its last save returned); it loads nothing into the editor until
**Reload**. The editor's text is never replaced by the refresh. A change caused by the user's own
save carries the revision the editor already holds and raises nothing. The feed is `workspace.watch`: when it is
off (404), nothing refreshes and the save-time 409 stays the only guard, as today. The browser
bench stops being forbidden to require the refresh (the "Known defects" entry is removed).
*Rejected*: polling the page (a second channel beside the one that exists); refreshing in editing
mode with a merge (loses typed text, or needs a design nobody asked for).
A page deleted or moved by the agent while open: reading mode shows the missing-page state (E-8);
editing mode raises the same banner, and Reload leads to E-8. A page of a second store is named by
its path plus its `store` id like any page route; the refresh matches both. *Reversed if*: the
feed cannot name the changed path for a page in a second store (then only the first store
refreshes, and the rest stays as today). The decision stops here; **Detail built** below is what the code does and prevails (the revision compared is the editor's own, from `useAutosave`).

**Detail built by `adestia-ajouts-page-suivie`.**
- One subscription, not two. `useInstance` already holds the stream (`followChanges`); besides
  refetching the index it publishes the last batch as `pageChanges: { seq, paths }` (`seq` grows on
  every batch, so two batches naming the same path are two signals). `App` hands it to `usePage`.
  `usePage` opens no `EventSource` of its own.
- The event names the LOGICAL path (`routes/watch.ts`: "never which circle it changed in"), so the
  condition of "Reversed if" holds: a page of a second store is matched on its path alone, and the
  refetch carries the page's own `?store=` as the first load does. A batch that names the path
  while the open page lives in another store than the one that changed costs one extra read of the
  same page (same revision: nothing shown); it is never wrong.
- Reading: a match refetches the page silently (no `Loading`, the screen stays) and replaces
  `page`; a failed refetch other than 404 changes nothing on screen (the next batch retries).
  404 on the refetch is the deletion: `pageProblem` becomes `{ path, status: 404 }` and E-8 shows
  (the page is no longer followed: `pagePath` still routes it, but the next fetch is the user's).
- Editing: `Editor` tells `App` it is editing (`onEditing`, already there); `usePage` then does
  not replace `page`. On a match it reads the whole page into a side slot, `incoming: { page } |
  { gone: true }` (the latest batch wins: an older answer arriving late is dropped, so a long page
  or repeated agent writes cost reads, never a wrong banner), and the editor compares
  `incoming.page.revision` with the revision it holds now —
  `useAutosave`'s own `revision` (the one it opened with or its last save returned), which the
  hook exposes; `page.revision` alone does not move after a save and would raise the banner on the
  user's own save. Equal: nothing. Different or gone: the banner. `reload()` (the banner's
  button) moves `incoming` into `page` (or, when gone, into `pageProblem` 404, so E-8 shows) and
  the editor's existing reset-on-revision effect loads it; it holds the page already, so Reload
  has no loading state and cannot fail. Nothing else writes the editor's text. Leaving the
  editor (`onEditing(false)`, Done, which saves first) with `incoming` pending applies it the same
  way: the page is followed again as in reading, so the reader never shows a version older than
  the disk. A side read that fails with anything but 404 (offline included) changes nothing: the offline
  banner (E-32) owns that case, and the next batch retries. A 404 on the side read is the only
  source of `incoming: { gone: true }`. Serving again after an outage catches nothing up by itself
  (AD-27 rejects polling): the page stays as it was until the next batch or until it is reopened.
- A save the user's own makes is silent for free: the feed reports it, the side read returns the
  revision the save returned, equal to the editor's. The save-time 409 line ("The agent changed
  this page. Reload to see its version.", `SaveStatus`) is unchanged and may show with the banner.
- Watch off (`/api/events` 404): `followChanges` already stops asking, `pageChanges` stays at
  `seq: 0`, nothing refreshes, as today.
*Rejected for the detail*: the editor fetching the page itself (a second path to the same read,
and the editor also embeds in plugins that have no feed); comparing the markdown text instead of
the revision (the editor's text differs from the disk's after tidying).

### AD-27 — The server is gone when it does not answer, not when the browser says offline
The offline banner (E-32) reads the outcome of the shell's own requests (failed fetch of any
`/api/` call, the event stream dropping) and, while shown, probes `GET /api/health` until it
answers. `navigator.onLine` is not used: with a VPN down the browser is "online" and the server
is unreachable, which is the case that matters. No service-worker change (`/api/` is never
touched by it). No offline screen, no page cache. The first-load failure keeps the fatal gate
(E-1).
*Rejected*: `online`/`offline` events (wrong signal); an offline screen and cached pages (not
kept by Monsieur).
*Reversed if*: a request failure cannot be told from a deliberate abort in the fetch layer.

**Detail built by `adestia-ajouts-hors-ligne`.** One observing layer, one hook, one banner.
- `observeFetch(fetchImpl, report)` (`app/serverReach.ts`) returns a `fetch` that forwards every call
  unchanged and reports its outcome to `report` — for same-origin `/api/` calls other than
  `/api/health` only. A **down signal** is a thrown fetch that is not an `AbortError` (a deliberate
  abort — navigation, a stopped turn, an unsubscribed feed — is never offline, AD-27's reversal
  condition) or an HTTP 502/503/504 (a proxy in front of a server that is gone). Any other answer, 4xx
  and 5xx included, is an **up signal**: the server answered. The wrapper never swallows or rewrites
  the failure; the call site handles it as before.
- `useServerReach(fetchImpl, { probeMs = 3000, probeTimeoutMs = 5000 })` → `{ fetchImpl: observed,
  reachable }`. `App` builds it once, above the gates, and hands the observed `fetch` to every child that
  takes `fetchImpl` today (`useInstance`, `usePage`, `Chat`, `CanvasHeader`, `Canvas`…), so the plugin
  loader and the plugins it lends `fetchImpl` to are observed too; their contract (AD-8) is unchanged.
- **A down signal does not light the banner by itself.** It starts a probe: `GET /api/health` through the
  *unobserved* `fetch`, aborted after `probeTimeoutMs` (a dropped VPN often hangs rather than refuses).
  The banner shows when a probe fails; while shown the probe repeats every `probeMs`; the first probe
  that answers `ok`, or any up signal from a real call, clears it. One failed request in an otherwise
  healthy session therefore never flashes the banner, and a hanging connection still ends in it.
- `followChanges` (`app/live.ts`) gains one option, `onLink(up: boolean)`: `false` when the feed cannot
  connect or the stream ends or errors without the shell having aborted it, `true` when it connects. A
  `false` is a down signal (it starts the probe); the 404 "feed not offered" exit reports nothing.
- `Offline` (`app/Offline.tsx`) is a pure component of `t`: `role="status"`, `wifi-off`, "The server is
  not responding" (`fr`: « Le serveur ne répond pas »). `App` draws it in exactly one of two places (see
  `docs/ecrans.md`, "E-32 in `adestia-ajouts-hors-ligne`"). The first-load failure is untouched: the gates
  return before the shell is drawn, so the banner never sits on a gate.
- No `navigator.onLine`, no `online`/`offline` listener, no service-worker change, no persisted state: a
  reload starts "reachable" and the first failure or the stream finds the truth again.
*Rejected here*: lighting on the first failed call without a probe (one blip flashes the banner);
probing on a timer while healthy (traffic for nothing); a second `AbortController` to tell aborts apart
(the error name already does).

### AD-28 — Context loss: Claude can still lose it; Copilot and Codex cannot
Verified in code. Copilot (`COPILOT_HOME`) and Codex (`CODEX_HOME`) keep sessions under
`<dataDir>/copilot-home` and `<dataDir>/codex-home`: a restart of the server, or recreation of
the container with `/data` kept, loses nothing. Claude keeps its sessions in the process's
default home (`~/.claude`), which is not a volume (`Dockerfile`, `docker-compose.yml`): a
`docker restart` survives, a recreated container does not. The loss therefore **can still
happen**, for Claude only, and the mark (B-22) is built. A real Claude test showed what the SDK
does when `resume` names a session that is gone: it refuses, so the server reruns the turn fresh,
once, on the same conversation and writes the mark (details below; P-16 step 7 is what the user sees).
Pointing Claude's home under `dataDir` would remove the cause but is a behaviour change of the
engine environment and, in the deployment, Monsieur's: not built, written under Out of scope.
*Rejected*: marking for every engine (two cannot lose it; a mark that cannot fire is dead code).

**Detail built by `adestia-ajouts-chat`.**
- *The real test* (`packages/drivers/test/claude-lost-session.real.test.ts`, skipped without
  `CLAUDE_CODE_OAUTH_TOKEN`: a green `npm test` without the token does not prove it, and it is the only way
  to replay the observation below): a Claude turn with `resume` naming a session id that does not exist.
  Outcomes it can tell apart: **(a)** a new session starts silently, **(b)** the SDK refuses before any
  text, **(c)** it answers without a signal.
- *Outcome of the real test* (played with that token on 2026-10-31): outcome **(b)**. With `resume`
  naming a session that does not exist, `sdk.query` refuses before any text, throwing "Claude Code
  returned an error result: No conversation found with session ID: <id>" after about 1.5 s; the driver
  does not turn it into an `error` event, the exception leaves `runTurn` (the SDK may first yield a
  `result` with `stopped`, no text). A turn without `sessionId` on the same driver succeeds and returns a
  new id. The server does not heal by itself: `routes/turns.ts` reads the stored session at each dispatch
  and `recordOutcome` replaces it only when the outcome carries a session id, so a refused resume leaves
  the dead id and the next turn resumes it again. Delivery is therefore **(b) with rerun**: `TurnDesk`
  (`turns.ts`, `recoverSession`, Claude chat turns only) holds a terminal `result` while the driver
  drains, and on that exact refusal, before any text, tool, question or signature, reruns once without
  `sessionId` under the same job and stop signal; any other error is not rerun.
- *Checked again on 2026-12-02* with SDK 0.3.334 and the stream input of AD-outils-1, without a
  token (the refusal comes before any request to the API): the same outcome (b), the same text, the
  `result` with `stopped` first.
- *Where the mark is decided* (`routes/turns.ts`, in `finish`, and nowhere else): the session the turn
  resumed (`conversations.read(…).sessionId` read just before `recordOutcome`) is compared with
  `outcome.sessionId`; both defined and different, on the Claude engine, → `recordOutcome` puts
  `contextLost: true` on the first agent message it writes. The rerun's session differs from the carried
  one, so the mark is written. A conversation with no earlier session (first turn) never gets it.
- *Only Claude*: the check is behind the engine id the turn ran on; Copilot and Codex fakes in
  `packages/drivers/test` change session id between turns in a test and the stored message still has no
  `contextLost`.
- *Client*: `StoredMessage`/`Message` gain `contextLost?: boolean`; `Thread` draws the line
  (`docs/ecrans.md`, "E-16 in `adestia-ajouts-chat`") before such a message.

### AD-29 — Retry and loading are two shared parts, not nine local ones
A loading row (the one E-14 draws) and a failure block with **Retry** (the shared empty state of
E-8 with a button) are shared components in `app/ui/`; each listed screen of the shell uses them. Plugins (E-25, E-28) do not import them: they reach the same look through the shell's CSS classes (`.adestia-loading`, `.adestia-empty*`, `.adestia-btn` for the Retry button, `.adestia-sheet*`), so AD-8 is untouched. Fetch hooks
expose `status: loading | ready | failed` and a `retry()`. No screen invents its own spinner.

**Detail built by `adestia-ajouts-chargements`.** Three parts in `app/ui/` (`Loading`, `Failure`, `ReadFailure`), one hook beside them, and `MissingPage` (in `app/`) using `Failure`.
- `Loading` — the row of E-2/E-14 (`.adestia-loading`, `role="status"`, `loader-circle`, translated
  "Loading…"); E-2 (`Home`) and E-14 (`Configuration`, which drew its own
  `.adestia-config__loading`, now gone) use it, so the shell has one spinner row, not three.
- `Failure` — `EmptyState` (icon `circle-alert`, one sentence) with a `Button` **Retry** as its
  `action`; the classes a plugin reuses are `.adestia-empty--state`, `.adestia-empty__text`,
  `.adestia-empty__action` and `.adestia-btn` (named in `docs/ecrans.md`, § "Loading and failure").
  The sentence is the server's own `error` when it sent one, else the locale's
  `request failed (%n)` (`request.ts`): said in the locale, never a raw `fetch failed`.
- `ReadFailure` — `Failure` for a failed read where Retry can help (every status but 404 and
  401/403); on those three it draws a plain `EmptyState` with the message and no button. E-11 and E-13 use it for
  their list and open item.
- `MissingPage` (E-8) draws `Failure` for the "server could not" case only; 404 and 401/403 keep
  their sentence and have no Retry (retrying cannot change them).
- `useRequest(fetchImpl, url, { enabled, t })` (`app/useRequest.ts`) → `{ status: 'loading' |
  'ready' | 'failed', data, error, httpStatus, retry }`, over `requestJson`. `retry()` goes back
  to `loading`, then refetches; a result that arrives after the url changed or the screen
  unmounted is dropped (the `live` guard every hand-rolled copy has). It replaces the hand-rolled
  fetch of E-13's list and open conversation and E-9's counts. E-11's list and open file stay on
  `requestJson` inside `useInstructions` (they also *write*, and `reload` follows an import), with
  the same loading/failed states and Retry.
- E-4 keeps the screen it leaves until the page arrives (the rejection above): `usePage` exposes
  `loading` and `retry`, and `Canvas` draws `Loading` only when no page is held (opening a page
  from the home, a section or a setting); going from page to page keeps the first until the
  second answers, so no flash. `pageProblem` with a status that is neither 404 nor 401/403 (a
  network failure is status 0) is the E-8 case that gets Retry.
- E-3 and E-9 draw `Loading` and no failure: E-3 while the shell's index has not answered
  (`ready && indexed` is false; `ready` turns true even when the index fails, so a failed index
  leaves the row turning, with no button, as docs/ecrans.md says); E-9 above its tiles until its four reads have *settled* (answered or failed), the tiles
  staying drawn because they work without counts. A failed count stays absent, as today.
- The plugins (E-25 hub and workbook, E-28 map) do not import these parts (AD-8, `PluginApi` unchanged):
  they write the same markup with the same classes (`.adestia-loading`, `.adestia-empty*`,
  `.adestia-btn`), `plugins/atelier/web/app.js` (`loadingHTML`, `showFailure`) and
  `plugins/parcours/web/carte.js` (`charger`, `echec`). Their failure sentence is their own
  (« The Workshop is unavailable. », « Unreadable workbook. », « Unreadable route. »), not the
  server's `error`; Retry returns to the loading row then refetches, and E-28 paints nothing
  after unmount. Retry is absent on a 404 or a refusal in E-28.
*Rejected for the detail*: a global "something is loading" bar (the screens differ in what they
keep, as above); a minimum display time or a delay before the row (a fast answer simply never
shows it, and a delay is a number to tune).
*Rejected*: one wrapper around the router (screens differ in what stays on screen while loading:
E-4 keeps the previous screen until the page arrives).

### AD-30 — `maxConcurrentTurns` is a restart setting
It joins `SETTING_GROUPS` (`packages/schemas/src/settings.ts`) as a `number` field, min 1, max 16,
fallback 3, `applies: 'restart'`: the limiter is built once in `buildDesk`. The config validation
(`config.ts`, integer >= 1) stays; the settings route validates through `spec`. The max of 16
follows the memory sizing in `README.md` (~300 MB a turn) and is a guard, not a measure.
The field's path is `['maxConcurrentTurns']` (top level of the config file, where `config.ts` already
reads it). It sits in a group of its own, `id: 'turns'`, label "Turns", lede "How many conversations
the agent may work on at once. Each running turn holds an engine process, roughly 300 MB.", the
field labelled "Simultaneous turns", help "Past this number a new turn is refused with a 429 and the
chat says why. Raise it only if the instance has the memory.", unit "turns", `min: 1`, `max: 16`,
`fallback: 3`. The label, lede, help and unit get their `fr` lines in `app/i18n.ts` beside the
"Live refresh" ones. `settings-file.ts` already refuses a non-integer, below `min` or above `max`
with "<key> must be a whole number / at least 1 / at most 16": that message is the one the screen
shows for 0 and 17. `config.ts` keeps its own check, so a hand-edited file stays guarded.
*Rejected*: applying live by resizing `TurnLimiter` (a second code path for one field).

### AD-31 — Confirm Remove in the shared sheet; no `confirm()`
E-33 is a `Sheet` with `NamePrompt`'s footer shape, opened by `ServerDetail`'s **Remove**. The
declaration is removed only on **Remove**. No generic `useConfirm` is created for one use.
*Reversed if*: a second confirmation is kept later; then it is extracted.

**Detail built by `adestia-ajouts-mcp`.**
- `app/mcp/ConfirmRemove.tsx` is a `Sheet` with `NamePrompt`'s footer shape; `ServerDetail` holds a
  `confirming` flag and its **Remove** only sets it. On confirm the flag drops *before* `onRemove` runs, so
  one press sends one `DELETE`. `useDeclaration.remove` is unchanged (a failure still lands in `save`).
- The initial focus goes to Cancel through one small, opt-in rule in the shared scope (`ui/focus.ts`): on
  open, focus the first element marked `data-autofocus` inside the container, else the first focusable as
  before. `Button` already forwards `data-*`. Nothing else in the scope changes (trap, Escape, return of
  focus), and no other sheet is marked, so none moves.
- Loading and failure of E-10 come from `useDeclaration`'s `views` fetch only, through the shared hook shape
  and parts of AD-29 (`status`, `retry()`); the first answer ends loading, a later refetch never returns to
  it. `useMcpServers` (health) is not touched.
*Rejected here*: a `window.confirm` (AD-31); focusing Cancel with an effect in the footer (the scope's own
effect runs after it and takes the ✕); making Remove wait on the `DELETE` inside the open sheet (a second
state for one use).

## Decisions of adestia-pages

### AD-32 — Containers: `section`, `columns` and `col`, nested by fence length
The vocabulary (`packages/content/src/vocabulary.ts`) gains a `container` content kind: `section{title, ico, closed=fold}`
holds blocks; `columns` holds 2 or 3 `col`, each holding blocks. A container is written with a longer
fence than its children (`::::columns` around `:::col`), as the directive grammar allows. Depth is bounded:
a section holds blocks and columns; a column holds blocks (and no section or columns); a section does not hold a
section. `w` and `row` keep their rules at the page level and inside a section (a section is a flow of bands like the page); inside a `col` the blocks are stacked at the column's full width and `w` is ignored (kept in the file, not rewritten). `closed=fold` is the saved initial state; the reader's fold toggle is local to the screen, writes nothing and works on a read-only page. The reader renders
containers recursively; the editor drops into them (AD-34). A page without containers parses and serialises
byte-for-byte as before (B-31), checked by round-trip tests over the pages of the repository and the seeds.
The grammar fork `micromark-extension-directive` accepts this nesting (verified, `packages/content/test/containers.test.ts`): the
serialiser writes each container's fence from its own depth, so a column holding only a paragraph closes with `:::`, and one holding
blocks with `::::` — canonical and deterministic. The validator (`validate.ts`) judges by the parent chain and keeps the text of
what it refuses, with four codes: `container-depth` (a section in a section or a column, columns in a column), `columns-count`
(a band of other than 2 or 3 `col`), `columns-content` (anything but `col` in a band) and `col-outside-columns`. The tranche's
non-regression corpus (`packages/content/test/fixtures/corpus/`: the pages the bench seeds write and hand-written edge cases) pins
what `main` writes back, byte for byte: the source itself when the page is already canonical, otherwise the `.out` file beside it
(CRLF, unquoted attributes, a trailing blank line and a few other normalisations of `main` — B-31 promises that a page without
containers is written back as `main` wrote it, not that sources are normalised), with the DOM of the reader as a `.html` snapshot.
*Rejected*: a markdown table or raw HTML for layout (the editor cannot move blocks in it); a free grid with
coordinates (not the page of a document, outside the scope); a layout stored in the frontmatter (a block would
live in two places). *Reversed if*: the fork cannot nest directives without a change that breaks the existing pages.

### AD-33 — Block forms are lenses over the existing lines
`figures`, `timeline`, `list` and `table` keep the line formats they have (`- Label: 62 % — caption`,
`- Phase: 2026-01-15 → 2026-03-01`). A form is derived from the block's spec (a `fields` declaration next to its
attributes, read by core and plugin blocks alike, like `BlockSettings` today) and writes those lines; reading the
lines back gives the same rows (round-trip tested). A line the form cannot read is kept and shown in **Raw**.
*Rejected*: a new structured format (YAML/JSON) in the body (a migration and a second truth). *Reversed if*: a
block needs a datum the line form cannot hold.

### AD-34 — One move operation under pointer, keyboard, buttons and touch
Moving is one operation on the document tree — `moveBlock(doc, from, toParent, toIndex)` — checked against AD-32's depth rule.
Pointer drag (`blockview.tsx startDrag`), keyboard, the buttons and touch all call it; the gallery inserts through
the same position model. The drop line and the live region are drawn from its result. *Rejected*: a second path
for the keyboard (two behaviours to keep equal); Crepe's own handle (limited to prose, DESIGN.md).

### AD-35 — Variants are `view` values
A block's alternative presentations of the same data are values of `view`, and only `view` (no new attribute for a variant; another need is a setting of its own) (`list` already has `rows|cards|chips`;
DESIGN.md: `frame` is the box, `view` the inside); the set is closed per block in its spec; the settings show them as pictures.
A new `:::` name is kept for a different thing (a different data shape), per the doctrine of DESIGN.md.

### AD-36 — Templates are shipped page seeds
A template is a markdown file in the core's or a plugin's `templates/`, with a `template:` frontmatter key holding `name`, `image` and `description` (declared in `docs/donnees.md`); "New from template" (E-36) copies the body and the page's own frontmatter (`type`, `title` from the user's name) and drops the `template:` key, so a created page carries no trace of it. No template entity, no user templates (out of scope). The core's and plugins' templates and block specs reach the shell through the plugin manifest (`gallery`, `templates`, `packages/schemas`; `blocks` stays the rendering module's path), not a new route (`docs/donnees.md`). `project-management`
ships "Project status".

### AD-deplacer-1 — `moveBlock` is a pure function of the page tree, and every entry point reads its result
`packages/web/src/editor/moveBlock.ts` exports `moveBlock(doc, from, toParent, toIndex)` returning `{ok: true, from, to, total}`
or `{ok: false, reason}` (tranche 3 adds `depth` and `none-next`, and takes paths through the tree — AD-structure-1; `range` is a position past either end, `parent` a place that holds no blocks).
`blockview.tsx startDrag`, the **Move up / Move down** buttons, `Alt+↑/↓` and the touch long-press all call it and nothing else; the
drop line, the live region ("Moved to position 3 of 7", localised) and the refusal line are drawn from the result. Tranche 1 only ever
passed the page root as `toParent`; tranche 3 passes sections and columns too. Touch: a 400 ms press on the grip starts the same drag as the pointer; the buttons stay the
non-drag path on a phone. *Rejected*: a keyboard-only path (AD-34 already rejects it). *Reversed if* the long press collides with the
phone's text selection on the bench — then the buttons are the touch path and the press is dropped, which does not touch B-23's promise.

### AD-deplacer-2 — The gallery lists a table, not the editor's menu
`editor/gallery.ts` merges the core table (name, line, image, group per block, in `en`/`fr`) with the `gallery` records of the manifests
of **enabled** plugins only (the loader already reads only those: a disabled plugin has no record to list). The `/` menu
(`slash.ts`) keeps its list and gains "Browse" as its last item; both insert through the one position model: after the focused block, end of
the page when none, end of the container when the focus is a container (tranche 3). `packages/schemas/src/plugin.ts` validates `gallery`
(`name`, `line`, `image`, `group`; `fields` and `view` optional, read by the shell as AD-forms-1 and AD-35 say), and a plugin block with no record shows its identifier.
The gallery is a sheet (`.adestia-sheet*`, bottom sheet on a phone) like the other sheets of the shell; no new component family.
*Rejected*: deriving the cards from the `/` menu labels (no image, no line, no group).

*Reversed if* (AD-34 to AD-36): AD-34 and AD-35 not expected; AD-36 only if Monsieur's choice on the mockup `etat-projet` (blocks A, B, C, B-29) needs a seed shape the frontmatter cannot carry — settled in the design of tranche 4.

### AD-37 — Creations are declared, by the core and by each plugin's manifest
What the user can create is a list of declarations (`docs/donnees.md`): the core's in a table of the web package, each plugin's in a `creations` key of its manifest, validated in `packages/schemas`, read by the shell from the manifests of **enabled** plugins only, as `templates` and `gallery` are (AD-36, AD-deplacer-2). `app/creations.ts` merges and scopes them; E-38 draws them from that one list: behind the always-present **+** button of the home and of a folder (the main way to discover, Monsieur 2026-11-19) and as buttons in the empty states, so a plugin appears everywhere by declaring once and the core changes nowhere. A button creates the page itself, never by a sentence for the agent (Monsieur, 2026-11-19): it can only open E-36 on a template or (core) make a folder; no plugin code runs at the click, and a plugin lists only what it knows how to create. The official plugins of the repository are reviewed one by one (B-34): a plugin with no useful template adds nothing; plugins carried elsewhere, the cockpit included, are not touched.
*Built*: `adestia-decouverte-creer-dossier` — the core's side: `app/creations.ts` merges and scopes by place and `writableFolders`, `app/CreateEntry.tsx` draws the **+** and the empty-state buttons, `app/ui/NameSheet.tsx` is the shared name sheet. `adestia-decouverte-plugins` — the plugin side: the `creations` key of the manifest is validated by `parsePluginManifest` (a malformed list, or `{folder: true}`, refuses the plugin), copied by `packages/server/src/extensions.ts` and `packages/web/src/plugins/loader.ts` for enabled plugins only, and the `template` action opens E-36 on the creation's own template (from the home with the **Folder** field). `project-management`, `journal` and `todo` declare theirs; the eight other plugins declare none (`docs/donnees.md`).
*Rejected*: a hard-coded list in the home (a plugin would need a core change); a plugin-supplied component per button (runtime code on the home, no design-system check); an action that fills the composer with a sentence for the agent (Monsieur removed it: a line creates, it does not ask); deriving the buttons from `gallery` alone.
*Reversed if* a plugin has a creation that neither a folder nor a template can make: then a new action is added by its own tranche, not here.

### AD-39 — A folder is renamed by one route that moves the directory and rewrites the path links
*Built* (`adestia-decouverte-renommer`): the route (`routes/pages.ts`, links in `folder-links.ts`) and the **Rename** control (`app/RenameFolder.tsx`, notice `ui/Notice.tsx`).
`POST /api/folders/rename` renames the last segment of a folder held by one writable store, then rewrites, page by page, the path links that led into it (`docs/donnees.md`, Renaming a folder). *Rejected*: leaving a redirect file or a stored alias under the old name (state the user did not ask for, which hides a stale link instead of mending it); resolving a dead path by searching for a folder of the same content (a guess, and wrong on two similar folders); renaming only in the client (lost on reload). A partial rewrite is told (`unrewritten`), never hidden; the directory rename is not undone, since a link left behind is a text the user can mend and a half-restored tree is not. Rights as AD-38, no role: whoever may write in the folder and in its parent (the name lives in the parent), both read from `writableFolders`.

### AD-38 — A folder is created by a route and listed with the page index
`POST /api/folders` makes the directory (E-36's store choice and write check, atomic `mkdir`, 409 on a taken path judged across the union of stores); the page index gains `folders` so an empty folder is a section. *Built*: `POST /api/folders` (the client sends the path already reduced to slugs; the server only refuses a last segment that is not one, 400) and `folders` in `GET /api/pages/index` (every directory of every store, read-only ones too, `allFolders` in `writable-folders.ts`). A folder under an active app's `absorbs` gets 403.
*Rejected*: writing a placeholder page (a file the user did not ask for, to hide); creating the folder only in the client until its first page (lost on reload). Who may create: anyone who may write in the store, as for a page (E-36); there is no other role. Checked against the code: no store code removes an empty directory, and `sections.ts` derives sections from pages only (« a folder holding pages IS a section »), so it cannot take a folder without a page. *Decided*: E-2 adds a tile for each entry of `folders` that no section covers, and E-3 opens on it as an empty folder; B-33 holds either way.
*Reversed if* the tranche finds a store whose mount cannot hold an empty directory (object storage): then that store is skipped like a read-only one.

### AD-structure-1 — How a block moves into, out of and between containers
Tranche 3 extends `moveBlock(from, toParent, toIndex)` (AD-34) with container parents; no second path. `from` is a path of
indices through the page tree (page → section → column, each index counting the movable children of its level) or a page-level
index; `toParent` is the page, a section or a column. The depth rule of AD-32 is checked inside `moveBlock` (`mayHold` in
`containers.ts`), which answers `{ok:false, reason}` where `reason` is `depth` (a section into a section or a column, columns into a
column, a container into itself), `range` (past either end — the `bounds` of the first design, named `range` in the code since tranche 1),
`parent` (a place that holds no blocks, or a lone `col`) or `none-next`; the UI shows the translated reason in the live region and
next to the drop line, and a refused move writes nothing. `stepBlock` turns a keyboard or button step into the same call:
`Alt+←` (**Move out of the container**) moves the block out, to just after its container in the container's parent (from a column:
after the `columns` block); `Alt+→` (**Move into the next container**) moves it into the container that immediately follows it
(the first column of a `columns`, the start of a section); when nothing follows, or the next container would break the depth rule,
it refuses with its reason. **Move up / Move down** at the edge of a column pass to the neighbouring column of the band, which is
the touch path between columns (no drag needed). The settings' "Leave the parent block" is hidden inside a section or column in
favour of Move out. Moving a container moves its content. A column emptied stays (a `columns` always keeps 2 or 3 `col`); an empty
`col` is drawn with its "Drop here" lane in editing and nothing in reading. The gallery inserts **Section** and **Columns** (two
columns by default; `col` has no card) at the tranche-1 insertion point; when the focus is a container the block goes at its end.
The count is set in the block's settings (E-6, in its own Columns group above the redrawn groups of tranche 2): 2 → 3 adds an empty column, 3 → 2
removes the last one only when it is empty, and is otherwise refused with the reason shown — no data is deleted.
The fold toggle (`reader/Containers.tsx`) is a React state of the reader, keyed by the section's position, initialised from
`closed=fold`; it is never written, and is available when the page is read-only. Below 820 px the columns stack in source order.
*Rejected*: a second keyboard path; persisting the fold per user (a stored datum the epic does not have); letting an
emptied `col` disappear (it would change a `columns` from 3 to 2 silently).
*Reversed if*: the fork cannot nest directives (AD-32); it can, so the tranche was built whole.

### AD-forms-1 — A `fields` entry is a list of typed columns plus a line codec
*(tranche `adestia-pages-blocs-formulaires`, refines AD-33.)* The `fields` of a block's `gallery` entry (core table or plugin manifest) is `{ "columns": [{ "key", "kind": "text|number|date|link", "label", "required"? }], "line": "label-value-caption | label-range | label-value | table" }`. The contract accepts `link`, but no block declares it and the form draws it as a plain text field. `line` names one of four codecs written once in the shell (`editor/blockform/`), one per line format that exists today; it is not a free template, so no plugin can invent a line format the reader does not parse. `label` is a string or an `{en, fr}` pair, as in the template declarations. A plugin that declares a `fields` without a known `line` has it ignored (no **Edit data**), never an error. *Rejected*: a per-block form component (a plugin block gets no form); a format string (a second grammar). *Reversed if*: a block needs a column kind the four cannot say.

### AD-forms-2 — The form edits rows; lines it cannot read ride along
A codec reads the block's lines into `rows` and `kept` (a line it cannot read, with its index). Writing returns the lines with each kept line at its index and the rows around it, so a round trip of an unedited block is byte-identical and a hand-written line is never dropped. **Raw** edits the same lines directly, with the page's own bullet (`-`: the editor's serializer spells `*`), and an empty **Raw** is written as one empty bullet, since the server refuses a block with no body. The round trip (`lines → rows → lines`) is tested per codec against fixtures written by hand in the format of before the epic.

### AD-forms-3 — Apply is one document change
**Apply** and each variant or width choice in E-6 go through `blockview.tsx` (`write` for E-6, `applyLines` for the form): one transaction, one undo step, written by the editor's normal save. The form holds its state in the sheet until Apply; E-6 writes at once. No server route is added.

### AD-etat-projet-1 — The project blocks belong to `project-management`
`progress`, `milestones` and `risks` (B-29's A, B, C) are blocks of the `project-management` plugin, not of the core: they are
declared in its manifest (`vocabulary` for the grammar, `gallery` for name, line, image, group `Project`, `fields` and `view`),
drawn in `web/blocks.js` and read through the pure `web/model.js`, like `timeline` and `subproject`. They share one walk with
them (`under`, the same pages as `:::list{source=children}`), so a progress figure, a planning and a list of sub-projects
never disagree about what is "below"; the page that carries the block is never counted among its own sub-pages. The core
learns nothing about projects. *Rejected*: core blocks (a plugin that is off would leave bare `:::` names in pages); a percent
written by hand (a second truth that drifts from the sub-pages). *Reversed if*: a second plugin needs the same blocks.

### AD-etat-projet-2 — Milestones and risks are list lines; progress has no data
`milestones` and `risks` keep AD-33's posture: a line per row, a form over the lines, **Raw** for what the form cannot read.
`milestones`: `- Label: 2026-11-20` or `- Label: 2026-11-20 — done` (the date reads as the `timeline`'s written milestone,
so one block can later be pasted into the other). `risks`: `- Label: High — Marc`, level `High|Medium|Low` (read whatever the case,
written capitalised), owner optional after ` — `. Both are drawn in the order written; nothing sorts the author's list.
`progress` has no body: it is read from the sub-pages (`finished` of each), so it has attributes (`depth`, `view`) and no
**Edit data**. *Rejected*: a status column per milestone (derived from date and `done`: next = the first undone, late = undone and past);
sorting risks by level (a second order the author cannot change). *Reversed if*: Monsieur wants a risk score or a date on a risk.

### AD-etat-projet-3 — Creating a page from a template is a page write, nothing more
E-36 builds the page text in the shell from the seed (AD-36) and saves it with the existing `PUT /api/pages/*`, **without a
revision** and with `?store=` naming the store E-3's rule picked: a file that already exists then answers `409`, which is
"name already taken" when the shell's own check (the index) was stale; nothing is overwritten and no route is added. The server
adds one field to the index it already serves (`writableFolders`, `docs/donnees.md`). The seed's `template:` key is dropped, its
other frontmatter and its body are kept, `title` is the user's. *Rejected*: a create route (a second write path with its own
validation); numbering a taken name (the user named it).

## Decisions of adestia-preuve-tests

The proof that a commit is green is its attestation (rule R15 of the SDLC chain): the commit
status `tests-complets`, set by `attester --publier` after playing the whole suite this
repository declares. GitHub Actions plays no suite. This section records how Adestia declares
it; behaviour of the product does not change.

### AD-preuve-1 — The suite is one script, declared in `.sdlc.yaml`

`.sdlc.yaml` gains `tests:` (`commande: scripts/suite-attestee.sh`, `rapport: resultats.xml`,
`format: junit`, `delai: 100m`, raised from a first guess of 45m once the first attested runs measured the
full suite). The script is what `ci.yml` used to play, from a clean checkout with its own
`HOME` and no secret: `npm ci`, typecheck, lint, the server and web builds (before the tests: the browser suites
drive the built server and shell, whereas `ci.yml` built last), `npm test` (vitest, then the
plugins' `node --test`), `node --test bench/tests/doc-besoin.test.mjs bench/tests/bench-once.test.mjs`,
and a boot of the built server answered by `/api/health`. It writes
ONE JUnit report: every vitest and `node --test` case under its own name, and the install,
typecheck, lint, build and boot steps as cases of their own (the pattern WebPoule's
`scripts/suite-attestee.sh` already uses), so a skipped or red step is named. Playwright is
part of the pod image: the catalogue screens suite must run, not skip, because `attester` turns
a skipped test red. A red already in the suite is named in the report, not fixed here.
*Rejected:* a `tests:attestes` npm script (the boot step needs a background process and a
merged report, which is a script, not a one-liner); keeping `ci.yml` as a second definition of
the suite (two truths of green, which the contract forbids).

### AD-preuve-2 — `ci.yml` is removed, and the guards that read it follow the script

Removed, not reduced to `workflow_dispatch`: a manual workflow would be a second copy of the
suite. Its `image` job (a `docker build` on every PR) goes too; the image is built, and its
Dockerfile proven, on the tag (AD-preuve-3). Four tests read `ci.yml` to prove the gate is
there; they keep what they guard and point at `scripts/suite-attestee.sh`:
`packages/server/test/ci-workflow.test.ts` (documentation and bench-once guards are played;
the version guard reads tags; whether `attester`'s clean extraction carries them is not
assumed: the first `attester` run settles it, and if they are absent the script fetches them
(`git fetch --tags`) before the suite — the guard is not touched),
`garde-fous.test.ts` and `qualite-serveur-besoin.test.ts` (lint is played),
`bench/tests/dette-ensemble.test.mjs` (the documentation guard is played). This changes what
four assertions read, not what they guard: a regex that matched `run: npm run lint` or a
`node --test` line of the workflow matches the script's command line instead, and the one on
the checkout's `fetch-depth: 0` goes with the checkout (the script's tag fetch above takes its
place, with no new assertion); any other edit to a test is out.
*Rejected:* leaving them and keeping a stub `ci.yml` only to satisfy them.

### AD-preuve-3 — The image is built on a `v*` tag only, after the attestation is checked

`docker-publish.yml` loses `push: branches: [main]` and `pull_request`, and the
`type=ref,event=branch` tag (`:main`). It keeps `tags: ['v*']` and `workflow_dispatch`. A first
job `attestation` (`permissions: statuses: read`, checkout with `fetch-depth: 2`) runs the
contract's loop: `tests-complets` `success` on the tagged commit or on a parent of the same
tree, else it fails naming `attester --publier`; `build` needs it. Nothing pulls an image from
`main`: the chain deploys by tag, and `k8s-home-lab` pins `0.95.0` for alfred, dobby, nestor and
skippy (checked on its `main`); `docker-compose.yml` names `:latest` only in a comment. The
`sha-` tag stays (a tag build is by definition on a commit). `ecart:` is not declared: Adestia
refuses nothing on a stable tag today.

### AD-preuve-4 — `main` requires `tests-complets`; `CLAUDE.md` says the rule

The repository is public, so a ruleset on `main` requires the check `tests-complets`. Setting a
repository ruleset is an act on the forge, done once the first attestation of `main`'s head
exists (otherwise the ruleset blocks its own proof): once the declaring task is in `main`, the
ruleset task plays `attester --publier` on `origin/main`'s head, and only then sets the rule;
its report names that commit and the ruleset id, and if the token cannot, it is a `Constat` for Monsieur, not a workaround. `CLAUDE.md`
(Code and commands) states that no workflow plays the suite, that green is `attester --publier`
on a pushed head that contains `origin/main`, and replaces its mentions of CI; `docs/parcours.md`
P-15 step 2 and the Tests line of *Cross-cutting* follow.

### AD-preuve-5 — A local level and a single-test replay, declared beside the whole suite

`.sdlc.yaml` also declares `tests.local` (`scripts/suite-locale.sh`) and `tests.rejouer`
(`scripts/rejouer.sh {tests}`), under the unchanged `commande:`. The local level plays install,
typecheck, lint, vitest without the test files that drive a browser or `bench/launch.mjs`
(found by `node scripts/niveaux.mjs --fichiers-ecran`, the rule `estTestDEcran` that also picks the screen tests of the levels: a test file citing
`playwright|chromium|launch.mjs`, or importing `./charte-browser` and using `launch`, `open` or `newBrowser`;
a new browser test leaves the level by itself) and the plugins' tests; no build, guards or boot. It writes the same
`resultats.xml` through `scripts/suite-rapport.mjs`, so a test keeps its name in both levels (the
`build` and `boot` cases are dropped from its report, not reported red). Measured in the same pod:
local ~10 min (2846 tests), whole suite ~35 min (3491 tests). `rejouer.sh` takes JUnit names as
arguments (space-separated, quoted when they contain spaces, with or without the `classname`
prefix; `etape > typecheck` or `etape > lint` replays a step), plays only those tests (vitest by
file and `-t`, `node --test` by name pattern for plugins), and exits non-zero on a name that matches
no test, never a green at zero test. The local level proves nothing for a commit: only the attested
suite does (AD-preuve-1). `scripts/suite-attestee.sh` is unchanged.
*Rejected:* a hand-kept list of excluded files (it rots as browser tests are added); a second report
format for the local level (names would drift from the attested suite).

## Decisions of adestia-tests-hors-ecran

### AD-ecran-1 — A screen test checks display; an effect is checked through its door

A screen test is any test file that names `chromium` or `playwright`. Each one is classified in
`docs/tests-ecran/<cluster>.md` (seven clusters, one table line per test, rule and format in
`docs/tests-ecran/README.md`): `affichage` (stays on screen, whole), `effet` or `scindé` (what the
server or a module does is proved by a named test without a browser; the screen test is then lightened or removed, which is done after the inventories, not by them: they say `gardé` until it is), `sans-porte` (no route, API or module exposes the effect: it stays on screen,
with the reason). No display assertion is removed, and the product does not change. The out-of-screen
tests are the `*-hors-ecran.test.*` files under `packages/server/test`, `packages/web/test` and
`plugins/*/test`, plus `packages/web/test/besoin-pages-code.test.ts` and `plugins/planif/test/api-crlf-notes.test.js`, played by the local
level. `scripts/tests-ecran.mjs`, played by `packages/server/test/tests-ecran-garde.test.ts`, fails on a
screen file in no cluster, an effect that cites a missing test, a `sans-porte` without a reason, and a
test of `docs/tests-ecran/existants.txt` that lost its line. A new screen test file must join a cluster. `sans-porte` has two senses, both said in the Reason column: an effect with no door (it stays on screen), or a test that drives no browser and is already out of screen (nothing to carry over; common in the `serveur` cluster).
*Rejected:* deleting the slow screen tests (their display assertions are the only proof of what the
user sees); a list of tests kept apart from the code (the guard reads the files instead).

## Decisions of adestia-niveau-fiche

Since rule R27 of the SDLC chain, a pod's work plays the local level plus the screen tests of the
screens it touches, a feature's proof plays the *fiche* level (the suite minus the screen tests of
untouched screens), and only an epic's end plays everything. Without the declarations below the
chain plays the whole suite as proof and only the local level at work. Nothing in the product
changes. A *screen test* is a test that drives a browser (the files `scripts/niveaux.mjs`'s
`estTestDEcran` finds under `packages/*/test`, which `scripts/suite-locale.sh` asks for: they cite
`playwright|chromium|launch.mjs`, or reach the browser through the shared `charte-browser` helper); every other test
is off-screen, whether it starts the server or not. There are two rules, for two jobs: `estTestDEcran` decides what
the levels play and exclude; the inventory guard `scripts/tests-ecran.mjs` keeps its narrower `MOTIF_ECRAN`
(`chromium|playwright`), so a helper-only browser test such as `besoin-etat-projet-browser.test.ts` is a screen test for the
levels but not yet seen by the guard (it is listed under « Hors inventaire » of `docs/tests-ecran/README.md` until its cluster is classified).

### AD-niveaux-1 — One script computes the levels; `.sdlc.yaml` declares three more keys

*Amended by AD-ecrans-sans-local-1 and -2: `ecrans` no longer plays the local level (it plays the screen tests alone, `scripts/suite-ecrans.sh`), and `ecrans:` and `rejouer:` no longer start with `npm ci &&` (`tests.installation` plays it once). The text below is the original decision.*

`.sdlc.yaml` `tests:` gains `ecrans: npm ci && node scripts/niveaux.mjs ecrans {base}`,
`fiche: npm ci && node scripts/niveaux.mjs fiche {base}` and
`rejouer: npm ci && scripts/rejouer.sh {tests}` (replacing `scripts/rejouer.sh {tests}`). `commande:`
and `local:` are unchanged. `scripts/niveaux.mjs` (imports only `node:*`; its own import
scanner replaces TypeScript, so it needs no `node_modules`) has four modes: `ecrans <base>` and
`fiche <base>` play, `--lister` instead prints what they would play (touched screens, played and
left-out screen-test files) and plays nothing, and `--liste ecrans <base>` prints only the
screen-test files `ecrans` would play, one per line: the tests and the README read that. Both write the same `resultats.xml` through
`scripts/suite-rapport.mjs`, under the suite's test names. `ecrans` plays what `local:` plays
plus the chosen screen tests (after the server and web builds, which the browser suites need);
`fiche` is `scripts/suite-attestee.sh` with the left-out files excluded from the vitest step
(`ADESTIA_EXCLURE_ECRANS`, a space-separated list the script reads; unset, the script is unchanged).
A file that is not chosen is not run: it is excluded from the command line, never skipped,
because a skipped test turns the level red.

### AD-niveaux-2 — A file touches the screens whose entry imports it, transitively

`scripts/ecrans.json` maps each screen to its entries: `"E-10": { "entrees": ["packages/web/src/app/McpServers.tsx"] }`
for the screens of `docs/ecrans.md` (E-1 to E-21, E-32, E-33) and, for the plugin screens (E-22
to E-31, loaded at runtime and imported by nothing), `"dossiers": ["plugins/todo/web/"]`. The
tool resolves imports statically (the script's own import scanner on `.ts`, `.tsx`, `.js`, no TypeScript needed; relative
specifiers with the `.js`→`.ts[x]` mapping; `@antorfr/*` mapped to the sources of
`packages/*/src`, as `tsconfig.base.json` does; CSS imports; dynamic `import()` with a literal)
and, from the changed files of `{base}..HEAD` (`git diff --name-only`, deleted files included,
renamed files by both names), keeps the screens whose entry reaches one of them, or whose
`dossiers` contains one. Rules, all in `scripts/niveaux.mjs` (that is the
"règle du produit" the chain asks to be inside the command); a file reached by an entry or a
`dossiers` (rule 2) touches those screens even if rule 1 would call it off-screen, then the
vitest setup, then rules 1 and 3:
1. **Declared off-screen**, touching no screen: `packages/server/src/**`, `packages/drivers/**`,
   `docs/**`, `*.md` at the root, `plugins/*/*.md`, `plugins/README.md`, `.agent/**`, `CHANGELOG.md`, `CLAUDE.md`, and any
   `**/test/**` file that is not a screen test (an off-screen test cannot change a screen), plus the
   places of AD-ecrans-places-2 (`plugins/web/**`, `Dockerfile`, `bench/**/*.md`, bench scenarios, tests and `*.sh`). Files under
   `packages/web/src`, `packages/content` and `packages/schemas` are never listed here: the import
   graph (rule 2) decides.
2. **Imported by an entry**: touches exactly those screens.
3. **Anything else**, including `packages/web/test/setup.ts` (the vitest setup, run before every test),
   `packages/web/src/app/main.tsx`, and every file `App.tsx` imports directly that is not itself a
   screen entry (`useRoute.ts`, the theme: the shell mounts every screen, though only `App.tsx`,
   the entry of E-32, reaches them in the graph), the skins, `bench/**`, `vite.config.ts`,
   `package.json` and the lockfile, the scripts, and a file the resolver cannot place: touches
   **every** screen. In doubt, play. The paths that fell here only for lack of a place
   (`components.css`, `i18n.ts`, `plugins/web/**`, `Dockerfile`, `package.json`, `bench/**`,
   `scripts/ecrans.json`, `plugins/README.md`) are placed before the graph step by
   AD-ecrans-places-1 to 6; the bench runtime and any unknown path still touch every screen.
A changed screen-test file counts as touching the screens it declares (AD-niveaux-3).
*Rejected:* a hand-kept list of file→screen (it rots); declaring screens in a header of each test
file (the sibling feature `adestia-tests-hors-ecran` rewrites those files); treating the server
as touching the screens it feeds (the chain's criterion is explicit: a server-only change touches
none; the suite of the epic's end still plays everything).

### AD-niveaux-3 — Each screen test declares its screens in the map; an undeclared one always plays

`scripts/ecrans.json` also lists, under `"tests"`, each screen-test file with the screens it
drives (`"packages/web/test/besoin-mcp-browser.test.ts": ["E-10", "E-33"]`), or `"toujours"` for a
file that drives the whole shell (the sweep, the launcher, offline). A screen-test file found by
the locale grep and absent from the map is played at both levels (in doubt, play), and
`node scripts/niveaux.mjs --verifier` (and `bench/tests/niveaux-besoin.test.mjs`, run by hand with
`node --test`, in no suite) fails naming it, so the map is completed when a browser test is added.
A path in the map that does not exist fails the same check. `ecrans` plays the files whose screens meet the touched
set plus the `toujours` ones **only when at least one screen is touched**; `fiche` leaves out
the files whose screens are all untouched (a `toujours` file is never left out of `fiche`). Where
a file drives screens through a shared harness (`charte-browser.ts`), the harness is not a test:
it follows the graph like any file, imported by the tests, which are declared.

### AD-niveaux-4 — `rejouer:` is self-contained, and replays a whole file

*Amended by AD-ecrans-sans-local-2: the install moved to `tests.installation`; `rejouer:` is now `scripts/rejouer.sh {tests}` and assumes it is done.*

`rejouer: npm ci && scripts/rejouer.sh {tests}` installs in a fresh extraction. Two changes to
`scripts/rejouer.sh` and `scripts/rejouer-plan.mjs`: (1) a named test is replayed **with its whole
file** (no `-t` filter; the report keeps only the named cases), so the neighbour that leaves a
state behind is played too; a `node --test` plugin test likewise runs its file; (2) **no state
kept in an ignored file between two passes**: the pass removes what it wrote (`.suite-attestee/rejouer`)
and, when a named test is in a screen-test file, builds the server and web shell itself rather than
relying on a `dist/` an earlier pass left. A name that matches no test still fails (never a green
at zero test). `etape > typecheck|lint` still replays a step.

### AD-niveaux-5 — The tag's check requires a description that begins with « niveau »

Adestia sets no `tests-complets` status itself; it checks one at the tag. `docker-publish.yml`'s
`attestation` job now accepts only `success niveau …` (the chain's loop), and its message names
the missing level. `packages/server/test/preuve-attestee-ensemble.test.ts` marks its statuses
`niveau suite · vert` instead of `vert`, and gains a case: a `success` whose description does not
begin with « niveau » fails. `CLAUDE.md` (Code and commands) lists the four levels and
`scripts/niveaux.mjs --lister`; the README of the repository states, beside the suite's duration,
the duration of `ecrans` and `fiche` measured on three real `{base}`: a screen file (e.g.
`McpServers.tsx`), a shared file (e.g. `useRoute.ts`), a server-only change.

## Decisions of adestia-ecrans-liste

The chain's `jouer-ecrans` tool (rule R28) replays the product's own selection between the head of
the last screen run and the new head, to know whether a new run is due. Without a declared list, any
commit after a run makes one due, a doc-only commit included. `ecrans:` plays; this feature adds a
key that only *names*.

### AD-ecrans-liste-1 — `tests.ecrans_liste` prints the screen-test files `ecrans:` would play, one per line

`.sdlc.yaml` `tests:` gains `ecrans_liste: node scripts/niveaux.mjs --liste ecrans {base}` (no
`npm ci` in front of it: the command runs in an extraction without `node_modules`). The new mode
`--liste` of `scripts/niveaux.mjs` prints, on stdout, exactly the repository-relative paths of the
files `ecrans <base>` would hand to `ADESTIA_JOUER_ECRANS` (`niveau('ecrans', …).joues`), sorted, one
per line, and nothing else: no header, no counts, no blank line, and an empty output (exit 0) when
no screen test is due, as for a doc-only change. Warnings go to stderr, never stdout. `--lister`
keeps its human report. The files are chosen by the same functions as `ecrans` (`changes`,
`calcul`, `niveau`), so the two cannot drift: `ecrans` reads its list from the same code path.

The one dependency of those functions was TypeScript (`ts.preProcessFile`, to read import
specifiers). It is replaced, **for both modes**, by a scanner of the repository's own
(`import … from`, `export … from`, bare `import 'x'`, `import('x')` and `require('x')` with a
literal, comments skipped), so a single graph serves the play and the list; a scanner used only by
the list would let the two disagree. `bench/tests/niveaux-besoin.test.mjs` gains a case that runs
`--liste` and `ecrans` on the same real `{base}` (a screen file, a shared file, a server-only change,
a doc-only change) and compares them, and a case that runs `--liste` with `node_modules` absent.
`node scripts/niveaux.mjs --lister` no longer needs `npm ci`; the README says so, and states the
duration of `ecrans_liste` beside those of `ecrans` and `fiche`. The command needs the git history
of `{base}` (`git diff <base> HEAD`), as `ecrans` does.
"Empty for a doc-only change" holds only if every screen-test file is on the map: a test file that
`scripts/ecrans.json` omits is played at every level, so it would appear in every list.
`packages/web/test/verify-etat-projet-browser.test.ts` is such a file (it came with `main`);
the task declares it in `scripts/ecrans.json` (one entry; the selection rule is unchanged) so that
`--verifier` is green and a doc-only diff lists nothing.
*Rejected:* keeping TypeScript and asking the chain to install (the Livre forbids the install, and
the point is a cheap question after every commit); a scanner for the list only (drift); declaring the
list by hand in `.sdlc.yaml` (it rots, the reason `ecrans.json` is read by the graph).

## Decisions of adestia-ecrans-places

Today a changed file that the import graph cannot place, and that no off-screen rule names, plays
every screen (AD-niveaux-2 rule 3). Eight such paths cost the most in the chain's measure (sets of
131 to 425 min against about 23 min for one « all »). This feature places each of them, in
`scripts/niveaux.mjs` and `scripts/ecrans.json` only; it adds no screen and no screen test.

### AD-ecrans-places-1 — Placed paths are decided before the import graph, and what is not understood plays all

`calcul` (scripts/niveaux.mjs) tries, for a changed file, a **place** before the graph step of
AD-niveaux-2. A place answers a set of screens (possibly empty) or `null` (not mine). A place that
cannot read what it needs (a file absent at `<base>`, a parse that fails, a change outside the
shapes below) answers **every screen**: in doubt, play. A path with no place behaves as today.
Places that read the previous version of a file get it through an injected reader
(`contexte.ancien(path)`, default `git show <base>:<path>`), so tests give both versions without git.

### AD-ecrans-places-2 — Off-screen paths: no screen is touched

Added to the off-screen rules (AD-niveaux-2 rule 1): `plugins/README.md`; `bench/**/*.md`;
`bench/scenarios/**`, `bench/tests/**`, `bench/*.sh` (run by hand or by their own guard, cited by no
screen test); `plugins/web/**` (a tool plugin with no web screen: `relais.mjs`, `adestia-plugin.json`,
`package.json`, `package-lock.json`, its tests and skills; no screen test reads it, checked by grep
at design); `Dockerfile` (the image is proved by server tests, not by a screen). The bench runtime
(`bench/launch.mjs`, `fake-engine.mjs`, `oidc-stub.mjs`, `sweep.mjs`, `bench.mjs`, `bench/seed/**`,
`bench/lib/**`) is cited by the harness of the screen tests: it **keeps playing every screen**, now
by an explicit place and not by default. *Rejected:* deducing the screens from the tests that cite a
bench file (cited through `join(root,'bench','launch.mjs')` as well as by literal: a scan would miss
some, and a miss is a screen not played).

### AD-ecrans-places-3 — `package.json` touches E-15 for its version, nothing for its metadata, every screen for the rest

The root `package.json` is compared with its `<base>` version, field by field. Only `version` changed:
**E-15** (the settings menu shows the version; the root `package.json` has no `version` field today, the menu reads `ADESTIA_VERSION` or the last `CHANGELOG.md` heading, so this rule is a guard for the day the field exists). Only
`scripts`, `description`, `repository`, `license`, `keywords`, `author`, `homepage`, `bugs`
changed: none. Any other field (`dependencies`, `devDependencies`, `workspaces`, `overrides`,
`engines`, `type`, `main`…) or a field unknown: every screen. A mix is the union.

### AD-ecrans-places-4 — `scripts/ecrans.json` touches the screens whose entries or tests it changes

The map is compared with its `<base>` version: a screen whose `entrees` or `dossiers` differ, an added
or removed screen, a screen-test line whose screens differ (the union of the old and the new list),
a test added or removed (its screens; `toujours` → every screen), and `_` ignored. An unparsable map,
either side: every screen.

### AD-ecrans-places-5 — `components.css` touches the screens whose sources cite a changed class block

Both versions are stripped of comments and split into rules (`selector { body }`, `@media` and
`@supports` one level deep, keyed by their condition). Identical after that: no screen. For every
rule added, removed or whose body changed, the class names of its selector give **blocks** (`adestia-btn--danger`
and `adestia-btn__icon` both give `adestia-btn`). A screen is touched when the text of any file its
entries reach (the files of `closure`, plus the files under its `dossiers`) contains a block name.
Plain text, not parsed: a class built as `` `adestia-btn--${kind}` `` still carries `adestia-btn`.
A changed rule with no class in its selector (`:root`, `*`, an element), an `@font-face`, `@keyframes`
or any other at-rule, or a rule that does not split: every screen. A block cited by no screen: every
screen (a skin or a plugin may use it).

### AD-ecrans-places-6 — `i18n.ts` touches the screens that cite a changed sentence

`packages/web/src/app/i18n.ts` is compared with its `<base>` version as a table: the entries of `FR`
(and of the `en` table) read by a new reader written on the `tokens` scanner of `niveaux.mjs` (`key: value` pairs of string tokens, a value possibly on the next line, the `FR` and `en` tables); the
rest of the file (code, comments aside) must be identical. An entry added, removed or whose value changed
makes its **key** changed. A screen is touched when a file its entries (or dossiers) reach contains the key as a
string literal (either quote, escapes read). A key no screen cites (a server or content message, a
plugin sentence): every screen. A change outside the entries: every screen. Only comments changed: none.
*Rejected:* touching by locale (every screen test plays both locales through the harness).

### AD-ecrans-places-7 — The proof: one test per path, in the suite

`packages/server/test/ecrans-places-besoin.test.ts` (a plain vitest, like `tests-ecran-besoin.test.ts`,
off-screen) calls `calcul` with a `contexte` of two versions per case. One case at least for each of:
`components.css` (a rule of one block → its screens only; a comment → none; `:root` → all; unknown block → all),
`i18n.ts` (a key of one screen; a key cited nowhere → all; a code change → all), `plugins/web/` (each of
`relais.mjs`, `adestia-plugin.json`, `package-lock.json`), `plugins/README.md`, `bench/README.md`,
a bench scenario, `bench/tests/*` and a `bench/*.sh` (none), `bench/launch.mjs` and `scripts/suite-ecrans.sh` (all), `scripts/ecrans.json`, `Dockerfile`, `package.json`
(version → E-15; `dependencies` → all); and an unknown path (`unknown/x.bin` → all). The test files are `packages/server/test/ecrans-places-besoin.test.ts` and `ecrans-places-i18n-besoin.test.ts`.

## Decisions of adestia-acces-refuse

An OIDC account that is in no allowed group used to meet a bare JSON 403 at `/auth/callback`, and
signing out left the identity provider's SSO cookie alive. Two decisions fix both; the server
stays stateless (two signed cookies, no session table).

### AD-acces-refuse-1 — A refused login leaves a short signed `adestia_refused` cookie, and the shell asks who it was

`/auth/callback`, when `isAllowed` fails, no longer answers `403 {"error": …}` to a browser. It
sets `adestia_refused` (signed like the session cookie, `path: /`, `httpOnly`, `sameSite: lax`,
`secure` as for the session, ten-minute ceiling) carrying `displayName`, `userId` and the `id_token`
(the logout hint), clears the login cookie, sets no session, and redirects to `/`. The shell then
gets 401 from `/api/instance` as for any anonymous caller; on a 401 it asks the new
`GET /auth/refused`, which answers `{ displayName }` from that cookie (200) or 401 without it.
With an answer, E-1 shows the refused gate naming the account; without, the sign-in gate as
today. Other callback failures (no sign-in in progress, provider down, expired login) keep their
JSON answers: they are not a refused account. A cookie that is forged, expired or absent is just
absent. *Rejected:* a server-rendered HTML page (outside the charte and the `t()` locales);
a session for the refused account that `/api/instance` answers 403 on (a refused account would
hold a session cookie the whole instance must then remember to distrust). *Reversed if:* the id
token pushes the cookie past 4000 characters (`COOKIE_LIMIT`, under the 4 KB a browser keeps); then the hint is dropped and logout falls
back as AD-acces-refuse-2 describes.

### AD-acces-refuse-2 — `POST /auth/logout` also ends the provider's session

`POST /auth/logout` clears `adestia_session` and `adestia_refused`. For a document request
(`Accept: text/html`) under OIDC it then asks the discovered provider for its
`end_session_endpoint` and redirects there (RP-initiated logout), with `client_id`,
`id_token_hint` when the refused cookie carries one, and `post_logout_redirect_uri`
(`auth.oidc.postLogoutRedirectUri`, default `<origin of redirectUri>/`; the empty string sends
none). The session cookie does not keep the id token (it is already near the size limit with
groups), so a signed-in sign-out sends `client_id` alone. Back at `/`, a visitor with no session
meets the sign-in gate, and **Sign in** reaches the provider's login screen. When the provider
advertises no `end_session_endpoint`, or discovery fails, the redirect goes to `/auth/login?switch=1`,
which adds `prompt=login` to the authorization request so the provider asks for credentials even
with its SSO cookie; the fetch form (`Accept` other) still answers `{signedOut: true}`. The route
is the one the cog menu's **Sign out** (E-15) already posts to, so an authorised account signs out
of the provider too: the same mechanism, not a second one. `OidcClient` gains
`endSessionUrl(hint?)` next to `beginLogin`. *Needs from the deployment, not from this repo:* the
provider's client lists the post-logout redirect URI; this tranche changes no provider
configuration. *Rejected:* clearing the session only and relying on `prompt=login` always (a
provider that ignores `prompt` reconnects the same account silently).

## Decisions of adestia-ecrans-sans-local

Since rule R30 of the chain, the runner checks, at the end of dev, review and assembly, that the
screens a branch touches were played by `jouer-ecrans` (which runs `tests.ecrans`) and that each
red is told apart by `rejouer:` (three replays on the head, then on the target). Before this feature `ecrans:`
also played the local level, so an « empty » screen run (no screen touched) skipped that local level,
and a registry failure inside `npm ci` was a counted send-back. The local level stays the agent's
(`tests.local`); `ecrans:` must play screens and nothing else. Nothing in the product changes.

### AD-ecrans-sans-local-1 — `ecrans` plays the touched screen tests alone, from a script of its own

`scripts/niveaux.mjs ecrans <base>` no longer runs `scripts/suite-locale.sh`. It runs a new
`scripts/suite-ecrans.sh`, which takes the files in `ADESTIA_JOUER_ECRANS` and plays, in this order:
the server and web builds (the browser suites drive them), then one vitest run on exactly those
files, with the flags `suite-locale.sh` gives vitest (`ADESTIA_PATIENCE=4`, `--testTimeout=30000`,
`--hookTimeout=60000`, the same excludes). No install, typecheck, lint or plugins step. It writes
`resultats.xml` through `scripts/suite-rapport.mjs` under the suite's test names (the build is the
step `etape > build`; the steps it does not play are not reported red, as `suite-locale.sh` already
does for build and boot). **An empty selection** (`ADESTIA_JOUER_ECRANS` empty: nothing touched, or a
doc-only or server-only change) installs, builds and plays nothing: it writes a report with zero
test cases and exits 0, the « vide » run of the chain (`1..0` in TAP; an undeclared screen test is always selected, so the run is empty only while `--verifier` is green). `suite-locale.sh` loses
`ADESTIA_JOUER_ECRANS` and `ADESTIA_ECRANS_AVEC_BUILD`: it is the local level only, as `tests.local`
declares it, and its screen-file exclusion becomes unconditional. `fiche` is unchanged
(`ADESTIA_EXCLURE_ECRANS`). The selection stays computed by the same functions (`--liste`,
`ecrans_liste:` unchanged): `ecrans_liste` and `ecrans` still cannot drift.
*Rejected:* a flag on `suite-locale.sh` (it would keep the local level one variable away from every
screen run, and the « empty skips the local » defect with it); making `niveaux.mjs` run vitest itself
(the shell script keeps the report and the steps in the form `suite-attestee.sh` and `suite-locale.sh`
already share).

### AD-ecrans-sans-local-2 — The install is declared, once per extraction

`.sdlc.yaml` `tests:` gains `installation: npm ci`; `ecrans:` becomes
`node scripts/niveaux.mjs ecrans {base}` and `rejouer:` becomes `scripts/rejouer.sh {tests}`, without
`npm ci &&` in front: the chain plays `installation:` once, before them, and a registry failure there
is a transient failure it retries, not a send-back. `fiche:`, `commande:` and `local:` keep what they
have (`fiche:` and the suite install themselves; `ecrans_liste:` still needs no install). `rejouer.sh`
still needs `node_modules` and says so in its header: it is self-contained *after* `installation:`.
`CLAUDE.md` (the levels table and the paragraph under it) and the README say the same.
*Rejected:* `fichiers:` (not asked: `jouer-ecrans` already replays the whole jeu when it cannot tell
the file of a red; a later feature may add it).

### AD-ecrans-sans-local-3 — The selection tooling is declared, read from `origin/main`

`.sdlc.yaml` `tests:` gains `outillage: [scripts/niveaux.mjs, scripts/ecrans.json,
scripts/suite-ecrans.sh, scripts/suite-locale.sh, scripts/suite-attestee.sh, scripts/suite-rapport.mjs,
scripts/rejouer.sh, scripts/rejouer-plan.mjs]`: what decides which screens a branch touches and plays
them. The chain takes those paths from `origin/main` before it selects and plays, so a branch cannot
lighten its own level (note: the feature that changes them is itself judged by the previous `main`'s
tooling; it is proved by `attester` on the whole `fiche` level and by the bench tests below).

### Proof

- `bench/tests/niveaux-besoin.test.mjs`, `niveau-local-besoin.test.mjs` and `niveaux-ensemble.test.mjs`
  (hand-run `node --test` files; the last one's « rejouer autonome » case now demands that `rejouer:`
  and `ecrans:` carry no `npm ci`) move with the contract: `ecrans` calls `suite-ecrans.sh` with exactly the joués files and
  never `suite-locale.sh`; with nothing touched `suite-ecrans.sh` plays no step, writes a zero-case
  report, exits 0, and touches no `node_modules` (run in a clone without it); `suite-locale.sh`
  excludes every screen-test file whatever the environment; `.sdlc.yaml` declares `installation`,
  `outillage` (every path exists) and `ecrans:` / `rejouer:` without `npm ci`.
- The README gives the new durations of `ecrans` beside those of `fiche`, measured on the three
  `{base}` of its table (a screen file, a shared file, a server-only change: that last one is now
  seconds, not 2m52s), and `ecrans_liste` unchanged.
- Looking at it: nothing is drawn; the report says so.

## Decisions of adestia-bloc-a-copier

### AD-copie-1 — The agent marks a copy box with a fenced block whose info string is `copy`

A reply is Markdown (`Bubble` renders it through `Prose`). The agent sets a copyable text in a
fenced code block, ```` ```copy ````; when the text itself holds a fence it opens with a longer one
(four backticks, or `~~~`), which CommonMark already allows. `render.tsx`'s `code` case, in the
prose context only (`ctx.prose`) and for a settled reply, draws a `CopyBox` (`chat/CopyBox.tsx`)
when `node.lang === 'copy'`; every other block, and a `copy` block on a page, stays the `<pre>`.
The text copied is `node.value`. A reply being streamed (`LiveProse`) passes `live`, and the box has no
button until the turn ends: an unclosed fence parses as a block to the end of the text, and a
half-written email must not be copyable as if it were whole. The grammar (`packages/content`) is
untouched. The agent learns the convention from a new core skill, `copy-block`
(`skills/copy-block/SKILL.md`, delivered like `page-author` by `deliverSkills`): its description
says when it applies (a text the user will paste elsewhere: an email, a message, a reply to a
third party; not code, not commands, not the whole answer), its body says how, with one worked
example, and that the text outside the box carries the commentary. Both the surrounding words and the
box are the agent's to write; the box holds only the text to paste.
*Rejected:* a plain code block for every piece of text to copy (the agent cannot tell code from an
email by looking at the fence, the monospace font suits a command and not an email, and a copy
button on every code block would be a feature nobody asked for); a `:::copy` directive
(the shared grammar would grow a block that the server, the editor and every other driver's
transcript meet; a client without the directive draws `\:::`, and a longer text containing `:::`
needs escaping the agent gets wrong), an HTML tag in the reply (the pipeline drops raw HTML).
A `copy` fence degrades by itself: any other Markdown reader shows a code block, with the text
intact. *Reversed if:* the agent engines prove unable to hold the convention (the bench's real-engine run
shows the fence missing on a reworded email), then the skill's wording changes, not the marker.
**Dimensions.** *Data:* none; nothing stored, the fence is part of the message text, so a
reopened conversation draws its boxes again. *Security:* the text is drawn as text (React), never
as HTML. *Accessibility:* a named button, state in its name and `aria-live`. *i18n:* `Copy`,
`Copied`, `Copy failed` through `t()`, with French in `app/i18n.ts`. *Tests:* a unit test on
`Prose` (lang `copy` gives one button, the block's value is what `writeText` receives, other
fences and a page render give none, a longer fence round-trips a text that holds ```), a component
test of the four states with the clipboard stubbed (and its absence falling back), a skill
test (the file exists with a `name` and `description`, and `deliverSkills` ships it), a bench
scenario `bench/scenarios/copy-block.mjs` for the pictures.

## Security review of the existing code (adestia-revue-securite)

Nine reading passes over `packages/server`, the web shell and the production dependencies, rearranged
here as eight surfaces. For each: what was read, the threat considered, the verdict — *sound*, or
*fixed* by the named task. Each fix was written test first: the test fails on the `main` it was
written against. Findings that no task fixed are not described in this repository (it is public);
they are kept in Adestia's security list, outside it.

### Surface 1 — identity gate and public routes

*Read:* `auth.ts`, `oidc.ts`, `routes/oidc.ts`; the public-route list, the `onRequest` guard in
`app.ts`, `mcp-in.ts`, `routes/mcp.ts`, `callback.ts`, `routes/callback.ts`, `routes/static.ts`,
`static.ts`.

| Threat | Verdict |
|---|---|
| Open redirect through `returnTo` (`/\evil.example`, read by browsers as `//`) | **Fixed** by `adestia-revue-securite-redirection`: `safeReturnTo` refuses backslash and control characters; fallback `/`. |
| A route public by accident (prefix, case, trailing slash, query) | Sound: the list is matched exactly on the path without its query; `/mcp/x` stays behind the gate. |
| Session key missing or short | Sound: a random key is drawn, as documented. |
| Error output of `/auth/callback` rendered as a page | Sound: JSON only. |
| `/mcp` token guessed | Sound: `timingSafeEqual` after a length check; no configured token means refusal. |
| Forged `/callback` | Sound: `from` is bounded by the grammar and must name a declared MCP server, `job_id` is bounded, the wake-up requires the peer to confirm, the wake-up prompt is a local template. |
| `/callback` made mute or heavy by a forged or replayed `job_id`, or by a flood of new ones | **Fixed** by `adestia-revue-securite-rappel`: the dedupe table is keyed by `(from, job_id)` and capped at 1000 entries. |
| A signed cookie of another kind (a refused-login or login cookie) presented as `adestia_session`, throwing in the identity read | **Fixed** by `adestia-erreurs-500-cookies`: `verifyPayload` takes the kind the caller reads and refuses the others as an absent cookie; cookies carry `kind`, a session cookie without one stays valid. |
| A malformed `%` escape in a public path (`/plugins/*`, `/skin/*`, shell) throwing in `safeJoin` | **Fixed** by `adestia-erreurs-500-chemin-public`: `safeJoin` returns `undefined`, the routes answer their 403. |
| Public static files (manifest, `sw.js`, icons) | Sound: they carry only the instance's name and colour. |

### Surface 2 — HTML produced by the server

*Read:* every `text/html`, `<script`, `reply.type(` and string `send` in `packages/server/src`;
`app.ts` (document redirect), `routes/oidc.ts`, `routes/mcp-servers.ts`, `routes/files.ts`,
`routes/mcp.ts`, `routes/static.ts`.

| Threat | Verdict |
|---|---|
| Entry reflected into a page | Sound: errors and refusals are JSON or redirects; a method name echoed by an MCP error travels as `application/json`. |
| Document redirect to `/auth/login?returnTo=<url>` | Sound: the value is encoded then filtered by `safeReturnTo` (with the surface 1 fix). |
| Files of the workspace served inline | Sound: a closed list of inert types, the rest `octet-stream` + `attachment`; `nosniff` and `CSP default-src 'none'; sandbox`; file name escaped. |
| Shell files | Sound: build output, no input. |

The end-of-sign-in page of the MCP flow is outside this review: it is carried by
`adestia-connexion-mcp-surete`.

### Surface 3 — actions triggered from another site

*Read:* every `app.get|post|put|patch|delete` under `routes/`, the cookies and the
`application/x-www-form-urlencoded` parser of `routes/oidc.ts`, `routes/restart.ts`,
`routes/upload.ts`, `routes/arming.ts`, `routes/instruction-catalogues.ts`.

| Threat | Verdict |
|---|---|
| A GET that acts | Sound: the GET routes only read; `/auth/login` starts a flow and changes nothing. |
| Cross-site write with the session cookie (`oidc`) | Sound for another site: `SameSite=Lax`, `httpOnly`; JSON writes need a CORS preflight that is never granted. |
| Cross-site "simple" request (form post) to a write route in `none` or `proxy` mode — `POST /api/restart`, `/api/conversations`, `/api/upload`, `/auth/logout`… | **Fixed** by `adestia-revue-securite-origine`: a root guard answers 403 to any non-GET/HEAD request whose `Origin` (else `Sec-Fetch-Site`) names another site than the served host (`X-Forwarded-Host` when a proxy sets it, else `Host`; `Sec-Fetch-Site` refuses only `cross-site`). A reverse proxy that rewrites `Host` without forwarding the original makes every write answer 403: pass `X-Forwarded-Host` or keep `Host`. Requests without those headers (tools, `/mcp`, peer `/callback`) pass as before. |

### Surface 4 — separation between people of one instance

*Read:* `conversations.ts` and its routes, `routes/turns.ts`, `attachments.ts`, `routes/upload.ts`,
`user-tokens.ts`, `mcp-signin.ts`, `shell-tools.ts`, `routes/watch.ts`, `routes/schedule.ts`,
`routes/identity.ts`.

| Threat | Verdict |
|---|---|
| Reading, renaming, archiving or deleting another person's conversation by a forged id | Sound: `isSafeId` guards every access; the folder derives from the identity, never from the request. |
| Attaching to or stopping another person's turn | Sound: the turn key `<userId>/c:<conversation>` is composed server-side. |
| Attachments of another person | Sound: `resolve` is rooted in the caller's box; `\0` and absolute paths refused. |
| Tokens and keys | Sound: Microsoft 365 tokens in a 0600 file keyed by subject; MCP keys by person fingerprint; the turn token is bound to (person, conversation) and dies with the turn; the socket is 0600. |
| Pages, folders, schedules, `/api/events` | Sound against the model: one workspace per instance, shared by design; the event stream carries page paths only. |
| Fallback to the `local` identity | Sound: not reachable in `oidc` without bypassing the identity hook; public routes do not use it. |

### Surface 5 — files and content written by the agent

*Read:* `files.ts`, `routes/files.ts`, `stores.ts` (`fileIn`, `inside`, `candidatesOf`),
`attachments.ts`, `routes/upload.ts`; in the web shell `editor/reader/render.tsx`,
`editor/links.ts`, the four `dangerouslySetInnerHTML` uses, `Signatures.tsx`.

| Threat | Verdict |
|---|---|
| Reading outside the workspace through a symbolic link (files, page routes, listing; also bypassing the hidden-folder rule) | **Fixed** by `adestia-revue-securite-liens-symboliques`: `fileIn` resolves by `realpath` and refuses (404) any target outside the real path of the store; a link inside the store is still served. |
| Served types | Sound: no HTML, SVG, XML or JS is ever served inline. |
| Hidden folders (`.git`, `.claude`) | Sound: any segment starting with `.` refused; NUL refused. |
| Attachment writes | Sound: name cleaned, length bounded, box + batch UUID, size and count bounded; the bytes are never served back by a route. |
| Raw HTML or script in a markdown page | Sound: the reader is a node-by-node React render; an unknown node (`html`) is shown as text; no `rehype-raw`. |
| `dangerouslySetInnerHTML` fed by an input | Sound: the four uses receive closed shell sets (send icon, crest, glyphs, sprite), never a manifest or a page. |
| Signature iframe | Sound: the URL comes from a server event, not from page content. |

### Surface 6 — plugins and the MCP layer written from the screen

*Read:* `plugin-host.ts`, `routes/plugin-host.ts`, `routes/static.ts`, `static.ts`,
`routes/plugins.ts`, `secrets.ts`, `mcp-store.ts`, `routes/mcp-servers.ts`.

| Threat | Verdict |
|---|---|
| Inactive or unknown plugin served; escape from a plugin folder | Sound: only active plugins are in the table, identical 404 for unknown and inactive, `..` refused after decoding, `\0` refused. |
| A plugin reading a secret it did not declare | Sound: `secretsFor` hands over only declared keys. |
| `setup` run at boot | Sound: active plugins only, script of the plugin's folder, bounded delay and buffer, manifest validated against traversal. |
| MCP secrets shown back (`env`, `headers`, `clientSecret`, `refreshToken`) | Sound: masked on output, restored on input; a mask with no value behind it is refused. |
| Credentials or keys in the `url` of an MCP server, listed to any signed-in person | **Fixed** by `adestia-revue-securite-url-mcp`: userinfo and query-parameter values are masked on output, restored when returned unchanged; a URL without secret is rendered as is. |

### Surface 7 — inbound delegation and peer return

*Read:* `mcp-in.ts`, `routes/mcp.ts`, `callback.ts`, `routes/callback.ts`, `delegations.ts`,
`conversations.ts` (`read`, `isSafeId`).

| Threat | Verdict |
|---|---|
| `/mcp` token: comparison, absence, path spelling | Sound: `timingSafeEqual`, refusal at mount without a token, `/mcp/anything` not served, GET answers 405. |
| `x-adestia-caller` injected into a path or into the callback check | Sound: closed grammar `AGENT_NAME`, fallback `agent`, `isSafeId` on `task_id` before any disk access. |
| A forged `/callback` triggering a turn or content read by the model | Sound: contentless ping, `from` must name a configured outgoing server, check by the peer's status, local wake-up template, validated `job_id`; the peer's JSON-RPC errors never count as settled. |
| Dedupe table of `/callback` (mute callback, unbounded memory) | **Fixed** by `adestia-revue-securite-rappel` (see surface 1). |

### Surface 8 — dependencies

*Read:* `npm audit --omit=dev` of 2026-12-10 against `package-lock.json`, each package matched with
what the code does with it.

| Threat | Verdict |
|---|---|
| `fastify` advisories (malformed-URL authentication bypass, body replacement, validation bypasses, HTTP/2 denial of service) | **Fixed** by `adestia-revue-securite-dependances`: `fastify` ≥ 5.12.5. |
| `zod` memory exhaustion on large constrained collections, schemas validating request bodies | **Fixed** by the same task: `zod` ≥ 4.6.6, no longer pinned to the vulnerable version. |
| `prosemirror-view` XSS on paste (editor, via milkdown) | **Fixed** by the same task: `prosemirror-view` ≥ 1.42.3. |
| Other advisories of the audit | Matched against the code: none reaches an Adestia input path. |

A test reads `package-lock.json` and requires the minimum version of each of the three packages.

## Refactoring targets

Each target: what, where, why it costs, the tranche that owns it, and its outcome
(`closed`, or `kept: reason`), filled by that tranche.

| R | What and where | Why it costs | Tranche | Outcome |
|---|---|---|---|---|
| R-1 | MCP `Authorization: Bearer` header selection copied in `claude-code/driver.ts`, `copilot-cli/driver.ts`, `codex-cli/driver.ts` | three copies of a security-relevant rule | serveur | closed: `drivers/src/mcp-headers.ts`, pinned by a test written first |
| R-2 | Driver helpers duplicated: device-code `beginAuth`/`completeAuth`/`cancelAuth` (codex, copilot), `truncate` ×3 (`*/events.ts`), `health` ×2, `usageOf` ×3, `classifyAuthError`/`explainAuthProblem` ×2 (`*/auth.ts`) | drift between engines | serveur | closed: `engine-aids.ts` and `device-code.ts`; the engines pass their own tables; one-line usage aliases removed and guarded by `no-aliases.test.ts`; auth wrappers remain because the production drivers call them |
| R-3 | `start()` (464 lines) and `buildApp` (287 lines) mix concerns; `TurnLimiter`, `runUnattended`, inline `/api/delegations` routes and the `adestiaRunTurn` monkey-patch live in `app.ts`; routes registered both from `routes/` and top-level files (`pages.ts`, `mcp-routes.ts`, `static.ts`, `files.ts`, `watch.ts`, `callback.ts`) | no single place says what is mounted | serveur | closed: every route is registered from `routes/`; the top-level files keep only their helpers (`mcp-routes.ts` is gone); `app.ts` mounts, `turn-limiter.ts` and `unattended.ts` hold the rest; `start()` is named stages, order pinned by `start-order.test.ts` |
| R-4 | `field()` duplicated in `instruction-catalogues.ts` and `instructions.ts`; `routes/instruction-catalogues.ts` `sourceOf` / `fetchClone` / `cacheDir` duplicate `catalogueSource` / `fetchCatalogueClone` / `catalogueClone` of `instruction-catalogues-refresh.ts` | pure extraction, behaviour kept | serveur | closed: `field()` once in `frontmatter.ts`; the catalogue route calls the refresh module |
| R-5 | `pages.ts` doubles as a frontmatter library for `instructions.ts`, `instruction-catalogues.ts`, `schedule.ts`, `shell-tools.ts` | a route module as a dependency; move without changing the parser (AD-7) | serveur | closed: `server/src/frontmatter.ts`, bodies untouched; the CRLF divergence stays (AD-7) |
| R-6 | Dead interface removed; test-only helpers removed from production indexes; remaining public types, test imports and boot entry points named below | surface limited to its consumers | serveur | closed: `node scripts/unused-exports.mjs` recounted at 157 entries (from 178 at design time: the Codex usage alias, the splitFrontmatter move and the rows whose behaviour a public function reaches, now tested through it, being the difference), all named below; every remaining internal-export row carries its reason |
| R-7 | Comments pointing to absent documents: `technique.md` (server sources and tests), `ATELIER-3.md` (`plugins/atelier/web`), `PARCOURS.md` and "D44 côté cerveau" (`plugins/parcours/web`) | dead references | serveur (server), plugins (plugins) | server: closed; plugins: closed — no comment under `plugins/` names `ATELIER-3.md`, `PARCOURS.md` or "D44 côté cerveau" any more (`git grep` finds none) |
| R-8 | `eslint.config.js` claims floating promises and thrown-away errors are caught, which its rules cannot do (no type-aware rule, `caughtErrors: 'none'`); `plugins/` not linted; lint not in CI | a claim the gate does not keep | serveur (CI, claim), plugins (plugins lint) | server: closed — claim rewritten, `npm run lint` in CI; plugins: closed — `npm run lint` (`eslint packages plugins`) covers `plugins/` and is clean |
| R-9 | Test support rewritten per file: the fake `Driver` in 10 test files, `git()` in 5, `mkdtemp` in 39 | each new test copies one | tests | closed: `packages/server/test/support/` holds the three, and every file that rewrote them imports them |
| R-10 | `web/test/page-editor.test.tsx` "tells the plugin when it takes the file…" reported flaky; turn-counting waits (`setImmediate`) in `callback.test.ts`, `mcp.test.ts`, `restart.test.ts`; fixed sleeps in `watch`, `pages`, `shell-tools`, `background` tests | races dressed as delays (CLAUDE.md) | tests | closed: no `setImmediate` is left in `callback`, `mcp`, `restart` tests (a wake or a call is a deferred the fake resolves; a negative case is proved by a sentinel that does wake, or by `app.close()`), and the sleeps of `watch` (chokidar's own `ready`, through the test's watcher factory), `pages` (`utimes`), `shell-tools` and `background` (a faked `Date`) are gone. Page-editor flake: its waits (`findBy*`, `waitFor`) spend a one-second wall-clock budget on a chain of promises the test resolves itself, and a loaded machine runs it out; reproduced under `yes` load on the neighbour test "saves with the revision…" (`[data-mounted]` not there in time). The file now drains the chain with an async `act`, no budget left |
| R-11 | Web: about 40 `fetchImpl(` call sites and 14 hand-rolled live guards, `failure()` (`CataloguePopin.tsx`) and `json()` (`chat/conversations.ts`) local to one file; `toMessage` duplicated in `useConversations.ts` and `Delegations.tsx`, drifted (the second drops `signatures`, kept as defect); `prettify` ×3, `folderOf` ×2, `isIndexPage` ×2 with different rules (`app/sections.ts`, `app/collections.ts`, `editor/nodes.ts`, `editor/listing.ts`; both rules deleted by AD-40) | one idea, several answers | charte (the shared request helper), pages, chat for `chat/` | closed for the charter's part: `packages/web/src/app/request.ts` (`requestJson`, `jsonInit`) is the one way the shell's settings and entry code talks to the server (it never throws, the fallback message is said in the locale, `fetchImpl` stays injected); `failure()` of `CataloguePopin.tsx` is absorbed, and `Gates`/`signin.ts`/`useInstance.ts`, `Settings`, `Preferences`, `McpServers`, `Instructions`, `CataloguePopin`, `Configuration` and `Delegations` call it, the restart included (a refusal keeps its parsed body in `data`: how many turns run). No raw `fetchImpl(` is left in those files. closed for the pages' part: `app/paths.ts` holds `prettify` and `folderOf` once (AD-13 a; the two index rules went with AD-40), and `Home`, `usePage`, `live` (`requestRaw`), `PageEditor`, `Attachments`, `Editor` and the reader's file list go through `requestJson`/`requestRaw`. closed for the chat: every network call uses `requestJson` or `requestRaw` (including streams, stop and upload); `json()` is absorbed. `messages.ts` defines `toMessage` once; Delegations passes `{ signatures: false }`, preserving the written defect (AD-12). |
| R-12 | Giant components: `App` 571 lines, `useConversations` 456; files `Reader.tsx` 1153, `Editor.tsx` 703, `Instructions.tsx` 591, `Home.tsx` 546, `Chat.tsx` 542, `Configuration.tsx` 456 | unreadable, untestable in parts | pages (App, Reader, Editor, Home); chat (Chat, useConversations, Composer); charte (Instructions, Configuration, McpServers) | closed for the charter's part: `Instructions.tsx` (591 → 146 lines), `Configuration.tsx` (456 → 160) and `McpServers.tsx` are each a short screen over parts in `app/instructions/`, `app/configuration/` and `app/mcp/` (list, editor, name sheet, model and hook for the first; fields, restart bar and hooks for the second; list, detail, health and declaration hook for the third), none over 190 lines, and the exports the tests import are kept. closed for the pages: `App` wires gates/state into `CanvasHeader`, `Canvas` and `ScreenEdges`; `Home` composes `Brief` and `Domains`; `Editor` wires `useAutosave`, `useEditorSurface`, `usePageDrop` and `SaveStatus`; `Reader.tsx` keeps the frame and exports over `reader/` renderers by kind. No function in App, Home, Editor or Reader exceeds 250 lines. closed for the chat: `Chat` delegates to `ChatHeader`, `TabStrip`, `ConversationList` and `Thread`; `useConversations` wraps `useOpenConversations`, `useTurn`, `useTabActions`; `Composer` extracts `useUploads`. No function in `chat/` exceeds 250 lines (`node bench/long-functions.mjs packages/web/src/chat`), with no kept exception; existing exports and behaviours remain (AD-12). |
| R-13 | `copilot-cli/driver.ts` › `SHELL_TOOL_CLI_SOURCE`, a whole JS program in a template string | untyped, unlinted | serveur (real file read at build, behaviour kept) | closed: `copilot-cli/shell-tool.mjs`, copied under `dist/` by the drivers `build`, bytes pinned by a test |
| R-14 | `server/test/catalogues-ui-ensemble.test.ts` skips itself without Playwright or a built web shell, so it never runs in a plain `npm test` | a suite that looks green and never ran | tests | closed: the suite runs in `npm test` (the shell is built in its `beforeAll` when `dist-web` is absent; without Playwright it skips and says `no playwright` in its title and in a `console.warn`); its first case, stale since Catalogues moved into the Instructions page (E-11/E-12), was corrected by the tester |
| R-15 | `zod` imported dynamically by `server/src/drivers.ts` but declared in no `package.json` | works only by hoisting | serveur | closed: `zod` declared in `packages/server/package.json` |

### How the server tranche meets its targets (R-1 to R-8, R-13, R-15)

Written before the code, so that each task of `adestia-qualite-serveur` is held to the same
rules. The server outcomes above are filled.

- **Same bytes, one home.** A shared helper takes the strictest copy's behaviour only if the
  copies are identical; where two copies differ (R-2's `truncate` ×3, `usageOf` ×3, `health` ×2
  are suspects), the helper takes the difference as a parameter and each engine passes its own.
  A difference found is written in the "Known defects" section of this file, never harmonised (AD-1).
- **A characterization test before a move, when none exists.** R-1 (the Bearer rule: which
  servers get the user's token, which get the instance's, which get none) and R-3 (the boot
  order that `start.ts` comments carry) have thin cover today: each gets a test that pins
  today's behaviour first, run green before the move and unchanged after it.
- **R-3, what "mounted" means.** Every route is registered from a module under `routes/`;
  `buildApp` only calls them, in today's order. `buildApp` keeps its signature (the tests call
  it). `adestiaRunTurn` stops being an untyped property: a typed decoration the boot reads, the
  same behaviour. `TurnLimiter` and `runUnattended` (now `makeRunUnattended`) move to their own modules; `start()` becomes
  a sequence of named steps whose order is the order of today's code, and no step function
  exceeds 150 lines.
- **R-2, one definition, the differences as parameters.** `drivers/src/engine-aids.ts` holds
  `truncate`, `health`, `usageOf` and `classifyAuthError`/`explainAuthProblem`; `device-code.ts`
  holds the `beginAuth`/`completeAuth`/`cancelAuth` run. The copies agreed except where an engine
  speaks its own language, and that stays the engine's: Codex's startup words (`ready`, `starting`)
  versus Copilot's pass-through status words are two tables given to `health`; each engine's
  counters, error fragments and sentences are its own tables; Copilot's consent text and token
  check, Codex's pasted-credential path, are hooks of the flow. No difference was a defect.
  `codexUsage` and `copilotUsage` are called directly, without a `usageOf` alias. The
  authentication wrappers bind each engine's tables for its production driver (AD-26).
- **R-5, a move, not a merge.** `splitFrontmatter` and `parseFrontmatter` move out of `pages.ts`
  into their own module with their bodies untouched; `instructions.ts`, `instruction-catalogues.ts`,
  `schedule.ts` and `shell-tools.ts` import from it. The CRLF divergence stays (AD-7; repaired later by `adestia-correctifs`, see the note under AD-7).
- **R-6, how exports are counted.** `scripts/unused-exports.mjs` lists every named export of
  `packages/*/src` except `packages/web` (the web exports belong to the screen tranches) that no other file under those sources imports, re-exports through an
  index, or names; it prints `file:name`. A name used only by `test/` counts as unused by
  production. Remaining hits are package public-contract types, internal exports kept
  for their tests under the R-6 arbitration, or runtime entry points outside the graph;
  each is named below. Every other hit is un-exported or deleted.
  Run `node scripts/unused-exports.mjs`: sorted entries go to stdout, the count to stderr.
  The baseline before export removal is **292** entries. The TypeScript module graph uses
  `tsconfig.base.json` source aliases and counts type imports, aliases and re-exports
  (including `export *`). Each barrel has its own entries; its re-export consumes the
  original module's export. All package sources, including web, supply importers; web
  exports are omitted from the report. Namespace imports and literal dynamic imports or
  `require` calls conservatively consume the target's whole surface; import types with a
  qualifier consume its first name. Tests, `bin/`, bench scripts, plugins and computed
  module paths are outside the graph: check their runtime uses before removing a hit.

  The final inventory is **157** entries: public contract types below,
  test-only exports retained under the R-6 arbitration, and the boot entry points.
  `content`'s `splitFrontmatter` now has a production importer through its index
  (AD-25 d); the Codex usage alias is removed (AD-26). No measurement rule or test was changed.

  Public contract types (each row names the package index):

  | Index | Types without another production importer |
  |---|---|
  | `packages/content/src/index.ts` | `AttributeSpec`, `BlockClaim`, `BlockContent`, `BlockContext`, `ColumnEntry`, `ColumnType`, `DiagnosticSeverity`, `FieldGroup`, `FieldKind`, `FrontmatterRead`, `Reference`, `Resolution` |
  | `packages/drivers/src/index.ts` | `ArmedToken`, `ArmingFlow`, `AuthMode`, `AuthPrompt`, `AuthSource`, `AuthState`, `AuthStatus`, `Capability`, `ClaudeCodeOptions`, `CodexDriverOptions`, `ConformanceIssue`, `ContentBlock`, `CopilotDriverOptions`, `ExchangeOptions`, `McpOAuth`, `McpServerConfig`, `McpServerHealth`, `ModelInfo`, `ModelUsageEntry`, `OAuthFlowOptions`, `PendingAsk`, `Pkce`, `QueryFn`, `QueryHandle`, `QueryParams`, `QuotaReport`, `QuotaWindow`, `RawMessage`, `SdkMessage`, `ShellToolParam`, `SignatureRequest` |
  | `packages/schemas/src/index.ts` | `LibraryLastChange`, `PluginBlockAttribute`, `PluginKind`, `PluginMcpServer`, `PluginTile`, `SettingGroup`, `SettingKind`, `SettingSource`, `ValidationIssue` |
  | `packages/server/src/index.ts` | `ActivationConfig`, `AdestiaConfig`, `AgentFile`, `AppDependencies`, `ArmingFlow`, `AttachmentLimits`, `AttachmentOwner`, `AttachmentsConfig`, `AuthConfig`, `AuthMode`, `AuthOutcome`, `ClockOptions`, `Conversation`, `ConversationMeta`, `DelegationPort`, `DiscoveredPlugin`, `DiscoveredSkin`, `DiscoveryProblem`, `DriverConfig`, `ExtensionSource`, `ExtensionsConfig`, `FileKind`, `FilesOptions`, `HostProblem`, `Identity`, `Job`, `JobSeed`, `JobState`, `JsonRpcRequest`, `LoginState`, `McpConfig`, `McpDependencies`, `McpInConfig`, `McpServer`, `McpServerConfig`, `McpServerView`, `McpSource`, `McpTool`, `MissionPaths`, `OidcConfig`, `PageContent`, `PageInfo`, `PagesOptions`, `PermissionsConfig`, `PluginApiContext`, `PluginDiscovery`, `PluginPayload`, `ProxyAuthConfig`, `RequestLike`, `ScheduleConfig`, `ScheduleState`, `ScheduledNote`, `ScreenView`, `SessionPayload`, `SignaturesConfig`, `SkillAsset`, `SkillFile`, `SkinPayload`, `StartOptions`, `StartedInstance`, `StaticOptions`, `StoredAttachment`, `StoredMessage`, `StoredSecret`, `WatchConfig`, `WorkspaceConfig`, `WorkspaceFile` |

  Internal exports kept for their tests, one reason per row (the index export of `isKnownBlock` is also
  retained because those tests import the package index; web rows record the import paths kept
  under R-12 and are excluded from the inventory count):

  | Module | Exports | Importing tests | Reason |
  |---|---|---|---|
  | `packages/content/src/index.ts` | `isKnownBlock` | `packages/server/test/extensions.test.ts`, `packages/web/test/loader.test.ts` | package-index symbol that server and web tests import; no other public entry |
  | `packages/content/src/reference.ts` | `formatReference`, `isValidId` | `packages/content/test/reference.test.ts` | pure id/reference units with no public entry; the grammar calls them only inside the module |
  | `packages/content/src/validate.ts` | `frontmatterOf` | `packages/content/test/roundtrip.test.ts` | pure unit; the round-trip test needs the frontmatter it reads, which no public function returns alone |
  | `packages/content/src/validate.ts` | `isEditable` | `packages/content/test/validate.test.ts` | pure predicate with no public entry; tested on cases `validate` does not surface alone |
  | `packages/drivers/src/codex-cli/login.ts` | `readPrompt`, `saidSuccess`, `stripAnsi` | `packages/drivers/test/codex.test.ts` | pure parsers of the CLI output, pinned on raw strings; the login process itself is spawned |
  | `packages/drivers/src/codex-cli/protocol.ts` | `SpawnedProcess` | `packages/drivers/test/codex.test.ts` | type of the spawn seam that tests fake; no production importer outside the module |
  | `packages/drivers/src/conformance.ts` | `checkConformance` | `packages/drivers/test/claude-code.test.ts`, `packages/drivers/test/codex.test.ts`, `packages/drivers/test/conformance.test.ts`, `packages/drivers/test/copilot.test.ts` | the check itself, returning issues; `assertConformance` only throws, and the tests assert on the issue list |
  | `packages/drivers/src/contract.ts` | `CAPABILITIES` | `packages/drivers/test/conformance.test.ts` | the capability list the conformance test compares the descriptors against |
  | `packages/drivers/src/copilot-cli/login.ts` | `harvestToken`, `ptyLogin` | `packages/drivers/test/copilot.test.ts` | platform-dependent command and token harvest, pinned on their inputs; the PTY login is spawned |
  | `packages/drivers/src/signatures.ts` | `signatureRequest` | `packages/drivers/test/signatures.test.ts` | single-text parser under `signatureRequests`; pinned on a text, not on a result tree |
  | `packages/server/src/clock.ts` | `readState`, `writeState` | `packages/server/test/schedule.test.ts` | state file read/write the schedule test seeds and inspects directly |
  | `packages/server/src/config.ts` | `DEFAULT_SESSION_TTL_MS` | `packages/server/test/auth.test.ts`, `packages/server/test/oidc-routes.test.ts`, `packages/server/test/oidc.test.ts` | default value the auth and OIDC tests compare cookie lifetimes against |
  | `packages/server/src/introduction.ts` | `CONTRACT_NAME` | `packages/server/test/introduction.test.ts` | contract name the test compares the generated text against |
  | `packages/server/src/io.ts` | `inFlight` | `packages/server/test/io.test.ts` | in-flight write counter the test observes directly |
  | `packages/server/src/instruction-catalogues.ts` | `CatalogueItem`, `materializeItem`, `scanCatalogue`, `withdrawItem` | `packages/server/test/instruction-catalogue-materialize.test.ts`, `packages/server/test/instruction-catalogue-materialize-links.test.ts`, `packages/server/test/instruction-catalogue-materialize-review.test.ts`, `packages/server/test/instruction-catalogues.test.ts`, `packages/server/test/catalogues-ensemble.test.ts` | the copy and scan primitives the library lands on (`library-land.ts` imports `materializeItem`); the routes no longer reach the others, and their tests pin the copy rules on a folder |
  | `packages/server/src/library-store.ts` | `LibrarySchemaError` | `packages/server/test/library-store.test.ts` | the error a store at an unknown schema throws; the test asserts the class |
  | `packages/server/src/mcp-store.ts` | `MCP_MASK` | `packages/server/test/mcp-servers.test.ts` | mask value the test compares stored and listed secrets against |
  | `packages/server/src/oidc.ts` | `identityFrom`, `isAllowed` | `packages/server/test/oidc.test.ts` | pure claim-to-identity and allow-list rules pinned on claims; the flow needs a live provider |
  | `packages/server/src/routes/watch.ts` | `EventsOptions` | `packages/server/test/watch.test.ts` | type of the options the watch test builds |
  | `packages/server/src/schedule.ts` | `GRACE_MINUTES`, `MIN_PERIOD_MINUTES`, `parseAt`, `parseEvery`, `parseNote` | `packages/server/test/schedule.test.ts` | pure parsers and bounds pinned on strings; reached otherwise only through files on disk |
  | `packages/server/src/secrets.ts` | `ARMING_TTL_MS` | `packages/server/test/secrets.test.ts` | arming lifetime the test advances a fake clock by |
  | `packages/server/src/settings-file.ts` | `coerce`, `replaceContents` | `packages/server/test/settings-file.test.ts` | pure coercion and rewrite units pinned on documents; no public entry returns them alone |
  | `packages/server/src/shell-tools.ts` | `ulid` | `packages/server/test/shell-tools.test.ts` | id generator the test checks for shape and order |
  | `packages/web/src/app/App.tsx` | `appTrail`, `screenView` | `packages/web/test/app.test.tsx` | retained at their original test import path after the shell split, as decided for the web exports (R-12) |
  | `packages/web/src/app/Instructions.tsx` | `matches` | `packages/web/test/instructions.test.tsx` | retained at its original test import path after the charter split, as decided for the web exports (R-12) |
  | `packages/web/src/editor/Editor.tsx` | `SaveStatus`, `savePage` | `packages/web/test/editor.test.tsx` | retained at their original test import path after the editor split, as decided for the web exports (R-12; AD-12 preserves test export paths) |

  Runtime entry points outside the graph: `packages/server/src/start.ts` exports
  `start` for `bench/launch.mjs` (a computed dynamic import of the built module),
  and `start` / `loadConfigFile` for `packages/server/bin/adestia.js`. Both are
  also imported by the server boot tests. Plugins use their own modules and
  the host HTTP protocol, not the removed package re-exports; web source imports
  are already included in the measurement.
- **R-8, a claim the gate keeps.** `eslint.config.js` is rewritten to say what its rules do
  (`caughtErrors: 'none'`, so an ignored caught error is allowed). Two type-aware rules
  have since been turned on, `no-misused-promises` and `await-thenable`; `no-floating-promises`
  stays off because it fires on deliberate fire-and-forget calls (644 sites), and is named
  under Known defects. `npm run lint` joins the attested suite (`scripts/suite-attestee.sh`) beside `typecheck` and `test`.
- **R-13, a real file.** The Copilot shell-tool CLI becomes a real `.mjs` file beside the driver;
  the driver writes the same bytes it writes today, found whether it runs from `src/` (tests) or
  from `dist/` (the image). The program is linted with the rest.
- **R-15.** `zod` is declared in `packages/server/package.json` at the version the lockfile
  already resolves, and the lockfile is edited to match; no other package moves.

## Detail of R-9, R-10 and R-14 (tests tranche)

The tranche changes no production file (B-1): everything below lives in `packages/*/test`.

**Shared support (R-9).** One directory, `packages/server/test/support/`, never matched by
vitest's `include` (no `.test.` in the names), imported by relative path:

| Module | Exports | Replaces |
|---|---|---|
| `support/driver.ts` | `ScriptedDriver` (events, then `{ capabilities, hold, instructionPaths }` as constructor options; `describe()` and `runTurn()` as the existing `ScriptedDriver` of `app.test.ts`), `RESULT`, `driverWith(overrides)` returning a `Driver` from a partial one, and `scriptedDriver(script)` (a driver that records its `requests`; the `delegations` helper) | the fake `Driver` of `app`, `oidc-routes`, `start` (and its `SkilledDriver` / `AgentDriver` subclasses), `instruction-catalogue-materialize`, `instruction-catalogue-materialize-review`, `mcp-servers`, `settings-route`, `restart`, `delegations` (its `scriptedDriver()`) and `turns` (its inline `{ runTurn }` objects) tests; the grep of the tranche's exit is the list |
| `support/git.ts` | `git(cwd, ...args)` with the fixed author and committer (`T <t@example.org>`), and `gitRepo(dir, files)`: `git init -b main`, write the files, one commit, return the HEAD sha | the `git()` of `catalogues-ensemble`, `catalogues-ui-ensemble`, `instruction-catalogues-api`, `instruction-catalogues`, `sources` tests, and their repository set-up |
| `support/tmp.ts` | `tmpDir(prefix)`: `mkdtemp` under `os.tmpdir()`, remembered; `cleanTmp()`: removes everything remembered (`rm -rf`, force); each file registers `afterEach(cleanTmp)` (`afterAll` when the tree is built once in a `beforeAll`: `extensions`, `static`, `mono-store-witness`) | the 37 test files that call `mkdtemp` and each their own `rm` |

A test that needs a fake behaviour the module lacks extends the module (an option), never
re-declares a driver. `packages/drivers/test` keeps its own fakes: R-9 aims at the server.
A file whose fake is genuinely not a `Driver` stays as it is and is named in this table's
outcome (`kept: reason`) if its name matched the grep of the tranche's exit.

**Signals, not delays (R-10).** The rule is `CLAUDE.md`'s « A handshake waits for a SIGNAL »,
applied file by file:

- `callback.test.ts`: `runTurn` is a `vi.fn` owned by the test; it resolves a deferred
  (`woke`) on its first call, and the test awaits `woke` instead of `settle()`. An assertion
  that the wake did **not** happen awaits the last step the handler takes before that branch
  (the `fetchImpl` stub resolving its own deferred), then asserts.
- `mcp.test.ts`: the fake channel resolves a deferred when it is pulled (`runTurn`), the test
  awaits it. Same rule for the negative cases.
- `restart.test.ts`: the `restart` stub resolves a deferred; the guard's refusal (409) has no
  later step to signal, so the negative cases assert on the response and then on
  `await app.close()` having completed, which flushes what the app scheduled.
- A case where no signal can exist without touching production is not turned into a longer
  delay: it keeps its wait, and R-10's outcome says `kept: <file>, <why>`.
- Clock waits become a clock the test owns: `background.test.ts` (5 ms), `shell-tools.test.ts`
  (10 ms, `tokenTtlMs: 1`) use `vi.useFakeTimers()` and `vi.setSystemTime` /
  `vi.advanceTimersByTime`; `pages.test.ts` (10 ms, so the revision differs) sets the file's
  mtime explicitly with `utimes`; `watch.test.ts` (`wait(500)`) waits on the stream's own
  frames, and a "nothing arrives" case writes a sentinel after and asserts the sentinel is
  the next frame. The `deadline` timer of `nextBatch` bounds a wait, it is not a wait, and
  stays.
- `web/test/page-editor.test.tsx` › "tells the plugin when it takes the file…": the cause of
  the flake is found first (run the test file under CPU load, thirty times; the suspect is
  `waitFor`'s default one-second budget on an editor that mounts lazily). The fix waits on the
  cause (`[data-mounted]`, as its neighbour test does), not on a longer budget; the cause is
  written in R-10's outcome.

**The catalogue screens suite (R-14).** `catalogues-ui-ensemble.test.ts` keeps its two
conditions and gains a way to meet them:

- Playwright is found by a plain `require` (the packages' `node_modules`, `NODE_PATH`), then
  through `npm root -g` (the pod keeps it in `/usr/lib/node_modules`); the hard-coded
  `/usr/lib` and `/usr/local/lib` are gone, so a `PATH` and `NODE_PATH` that hide it do hide it.
  The bench (`bench/bench.mjs`, `bench/sweep.mjs`) resolves it the same way (`/usr/lib/node_modules`, then `npm root -g`)
  in its own code, and the two stay separate copies: the bench is
  `.mjs` outside the packages.
- A missing built shell is no longer a reason to skip when Playwright is there: a `beforeAll`
  runs `npm run build:web --workspace @antorfr/adestia-web` once (generous timeout) when
  `packages/web/dist-web/index.html` is absent. *Rejected*: building in the `test` script
  (every run pays, including those that never reach this suite) and a vitest `globalSetup`
  (hides the cost from the file that needs it). The build child gets `NODE_ENV=production`:
  under vitest it would inherit `test`, vite would emit `react/jsx-dev-runtime`, which the
  shell does not keep external, and the page would die on a CJS `require("react")`. *Reversed if*: the build exceeds a minute in
  the pod, then a `pretest` is the honest place.
- Without Playwright the suite still skips, and now says it twice: in the title, as today,
  and with one `console.warn` line at collection naming the missing piece. A skipped run is
  not a seen screen.
- `catalogues-ensemble.test.ts` has no such condition and is unchanged but for the support
  imports.

**Five greens.** `npm test` runs five times in a row in the pod (a shell loop, output kept
outside the tree); a red names the flake, which is fixed by signal, never retried.

## Known defects (found, not fixed by this epic)

The catalogue token field is **not reproduced** — already `autoComplete="off"`
since `64dee0f`; it remains so. The missing-attribute report is closed.

- **The shared loading row sits about 24 px right of the content edge** (`.adestia-loading`,
  `padding: var(--space-5)`), seen at the bench on every screen that shows it. It dates from the
  class of E-2 and E-14, not from `adestia-ajouts-chargements`; not repaired.
- **E-25: « Abandonner ma mise en plan » does not empty the layout (older than AD-24 a).**
  The sheet sends `{ reset: true }` (`atelier/web/app.js`); `atelier/api.mjs` merges only `poses`
  and `bandes` and ignores `reset`, so `workbook-layout.json` keeps its bands, contrary to P-11
  step 3 and E-25. The sheet itself works; the server half is missing. A red test
  (`bench/tests/plugins-ensemble.test.mjs`, « atelier reset ») stays until the API handles it.
- **`no-floating-promises` stays off (AD-26, threshold 15).** Typed over `packages/**` and
  `plugins/**` it reports 644 sites: 22 in production code (`plugins/atelier/web/app.js`,
  `plugins/voyages/web/app.js`, `plugins/parcours/web/carte.js`) and 622 in tests, mostly node:test
  `test()` / `describe()` calls. `no-misused-promises` (3) and `await-thenable` (1) were fixed and are on.
- **E-31, French desk timeline: « auj. » touches the « nov. » marker.** Cosmetic, seen, not repaired
  (`bench/plugins-correctifs-proof.md`).
- **Block data forms are not built.** Editing shows the block's render, then its raw lines on click;
  the settings are not those forms.
- **`.agent/migrate-frame.mjs`: not reproduced.** The file was removed by 9960469, so its lint errors
  no longer exist.
- **Claude's MCP health never leaves `unknown`.** The init message carries `mcp_servers` (the
  `sdk.d.ts` of SDK 0.3.237 and 0.3.334, and a real init message of CLI 2.1.334); `ClaudeCodeDriver`
  reads `mcpServers` (`claude-code/sdk-types.ts`), so `readHealth` is never fed and every declared
  server stays `unknown`. The driver's tests feed `mcpServers`, which is why they pass. Seen on
  2026-12-02, not repaired.
- **The stdio bridge leaves when its stdin ends** (`BRIDGE_SOURCE`, `packages/server/src/shell-tools.ts`):
  `process.stdin.on('end', () => process.exit(0))` loses a socket answer still in flight, with exit 0
  and no output. Reproduced in Alfred's pod on 2026-12-01 with a false token. It reaches only the
  engines that spawn the bridge (Codex, Copilot, Claude without `toolsHost`), which no instance runs
  today. Not repaired.
- **Contrôle v0.101.0 — sécurité** (relecture de `git diff v0.100.0 v0.101.0`, 2026-12-02, chaque point revalidé contre le code). *Aucun constat de sécurité n'est confirmé qui demande un changement de code.* Vérifié et sans défaut : le flux d'entrée ne porte que le message de l'utilisateur, dans un seul bloc `text` (même contenu que la chaîne d'avant, aucun champ venu d'ailleurs) ; l'entrée se ferme dans le `finally` quel que soit le chemin de sortie, et avant la remise du `result` ; les réponses de permission (`canUseTool`) et d'outils voyagent sur le même flux qu'avant, la posture `ask`/`open` et `unattended` (refus immédiat) sont inchangées ; `env` et `options` transmis à la CLI sont identiques à v0.100.0 (aucune variable ni option ajoutée par le diff) ; le verrou ne change que les versions et les empreintes des neuf paquets `@anthropic-ai/claude-agent-sdk*` déjà présents, sans dépendance ajoutée ni script d'installation, toutes résolues sur `registry.npmjs.org`. **Gardé — l'attente n'a plus de plafond côté pilote** : tant qu'une tâche de fond non `ambient` est vivante après un `result`, l'entrée reste ouverte, et le SDK ne la ferme plus au bout de dix minutes (`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`). Un tour sans signal d'arrêt (note planifiée, délégation entrante, `unattended`) dont la CLI ne dirait plus rien tiendrait donc son créneau jusqu'à la fin du processus. Raison : la CLI attendait déjà ses tâches de fond avant de sortir (mesuré, AD-outils-1), le tour ne dure pas plus qu'avec elle ; le plafond du SDK était précisément la perte des réponses que le correctif supprime ; un plafond du pilote serait un nouveau comportement, hors de l'AD. À rouvrir si une CLI est vue muette avec une tâche déclarée vivante. L'arrêt de l'utilisateur ferme l'entrée dans tous les cas.
- **Contrôle v0.101.0 — qualité** (relecture de `git diff v0.100.0 v0.101.0`, 2026-12-02, chaque point revalidé contre le code). *Aucun défaut de comportement n'est confirmé.* Vérifié et sans défaut : `result`, `background_tasks_changed`, arrêt et `finally` — l'entrée se ferme à un `result` sans tâche non `ambient` vivante, ou si `stopping` ; un arrêt avant le premier résultat est clos par le résultat de l'interruption, un arrêt après lui ferme tout de suite ; le `finally` ferme dans tous les autres cas ; la liste des tâches est lue en remplacement, comme le SDK la donne ; `turns.ts` continue de lire après un premier `result` (le dernier fixe `stopped`, la session et l'usage), donc deux `result` dans un tour ne coupent rien. Types : `tasks` et `SdkUserInput` suivent le `sdk.d.ts` de 0.3.334 ; `mcpServers` reste fautif (défaut connu plus haut). Doc : AD-outils-1, CHANGELOG et status.md décrivent ce que fait le code. **Corrigé** (`2bcacd55`) : le commentaire du cas `system` du pilote et celui du type `system` de `sdk-types.ts` disaient lire « deux champs » / « un seul champ » ; ils en lisent désormais trois (version, santé MCP, tâches de fond). Commentaire seul, sans changement de comportement, donc sans test. **Tests livrés — complétés** : `claude-code.test.ts` ne couvrait pas un arrêt *avant* le premier résultat avec une tâche vivante (l'entrée close par le résultat d'interruption), ni une liste mêlant tâche `ambient` et tâche de travail ; ces deux cas y sont désormais (`a8626922`), et `claude-entree-besoin.test.ts` (écrit depuis le besoin) et `claude-entree-flux.test.ts` (fin de l'entrée sur un flux en échec) les tiennent aussi. Non corrigé, non bloquant : deux faux SDK de ces fichiers doublent ceux de `claude-code.test.ts` (réemploi de test).
- **The chat's model select stays native (`chat/ModelPicker.tsx`)** — kept — native control, a custom listbox is a new component (AD-18). Its empty option is the `t()` value and the control carries `.adestia-select`.

- **Delegation signature cards — kept, read-only view (AD-23).** A delegation
  transcript can carry signatures, but E-13 has no composer or signing handler
  (P-13 step 7). `app/Delegations.tsx` therefore passes `{ signatures: false }` to
  `chat/messages.ts` › `toMessage`; `SignatureCards` also draws nothing without a
  signing handler. The calling agent's user holds the ceremony. Passive cards
  would be a new function (AD-18), outside this tranche.
- **`deleteConversation`** exists in `chat/conversations.ts` and is reached by no screen.
- **ManifestError field lines (`field: message`)**: kept — English validator sentences,
  a table keyed by them is new (AD-17). E-19 translates the plugin/skin manifest heading;
  the field lines remain as the server writes them.
- **E-23 (planif) says the server's sentences in English.** A note's problem (`carries both
  \`every\` and \`at\``, `the note is empty — its body is the prompt`, `below the 15-minute floor`…) is
  built by `plugins/planif/api.mjs` and `schedule.ts` and drawn as received; no table holds it, and
  `words.test.js` cannot see a sentence that comes from data. Same for E-27's failure reason of a
  source (`muet: fetch failed`, the fetch's own text). Translating them is a change to what the API
  answers or a table keyed by those sentences: left.
- **E-25's piece sheet shows the workbook's own words under `en`**: edge names such as `about-droit`
  and piece references come from the workbook data, which the plugin does not translate.
- **E-26's card sheet names the item's type with the data's own word** (`trajet`, `resto`) under `en`:
  the type is an identifier of `voyage.json`, drawn as it is written. A gesture refusal or failure
  likewise carries the server’s raw error in the sheet; translating that data needs a keyed API
  contract or a table of server sentences, outside AD-24 (the sheet’s heading and controls are translated).

### Chat checks closed (AD-23); one behaviour changed, below

- **Not reproduced — repaired in `e00156a`:** the literal `upload failed`
  fallback, `adestia-composer--busy` without a rule, unused `.adestia-sheet__close`,
  and the duplicate `.adestia-sheet__origin` rule. Source inspection finds the
  upload refusal using `t('upload failed')`, neither obsolete class, and one base
  origin rule with its use in `Signatures.tsx`. `chat-repaired-defects.test.ts`
  guards these sources; these four reports are no longer open defects.
  Behaviour changed in the chat slice's resumption, after `e00156a` (B-16, "a word the user reads is in their language"): an upload
  the server answers with no readable sentence — empty, unreadable or non-JSON body,
  refused or not — reads the translated `t('upload failed')`, never a parser's English
  `error.message`; the server's own `error` still shows first, and the `refused` list of a successful answer is shown as before. A connection that fails
  before any answer is a different path and keeps `request failed (0)`, translated.
- **Composer fold — not reproduced.** In Chromium at phone width, opening the
  fold and invoking a plugin's empty fill returns focus to the textarea, closes
  the menu, preserves the exact draft (including surrounding spaces) and sends
  nothing. A whitespace-only fill does the same. `Composer.tsx` already focuses
  before ignoring an empty fill (`4e6f16f`). E-30 is repaired separately by AD-24 c:
  `scan/web/scanner.js` focuses the composer field when its opener has disappeared or was the body.

### AD-40 — A folder's settings live in one dotted file that is never content
`<folder>/.folder.md`, front matter only (`docs/donnees.md`, What `adestia-dossiers` changes), read by one server module, `folder-settings.ts`, and put in the page index as `folderSettings`; written by one route, `PUT /api/folders/settings`. The dotted-name refusal (`stores.ts`, `files.ts`, `watch.ts`, uploads, skills) stays everywhere: this module is the only exception, narrow by its single exact name and by its two doors (read for the index, write by the route); it is never served as a file and never a page. Monsieur raised no objection to this exception (brief, 2026-11-20). `.folder.md` is a markdown file so a human or an agent with plain file tools can still read and edit it, and git diffs stay readable.
*Rejected*: settings kept in the index page (the current model, which hides the text and the attachments of an index and keeps an invisible special page); a `folders.json` per store or per workspace (one file to merge across stores, and a rename or a move of a folder would have to rewrite it; here it moves with the directory, AD-39 unchanged); a non-dotted name such as `_folder.md` (listed everywhere, so the exclusion would have to be taught to every reader, which is exactly what failed with `INDEX.md`); a general rule that lets any dotted file through (`.git/config`).
*Built* (`adestia-dossiers-fichier-reglages-serveur`): `packages/server/src/folder-settings.ts` is the only file that spells `.folder.md`. `folderSettingsOf` reads it for every folder of the index (one read per folder, cached on mtime and size; the revision is a hash of the bytes read; a value that does not fit its key is dropped, a body is ignored); `writeFolderSettings` holds every rule of the write (a request is `{path, settings, revision?}` and nothing else; the six keys written as a whole, other keys kept from the disk through a YAML document edit; `page` must be a `.md` of the folder; atomic rewrite beside the file; the store that already holds the file, else the first writable holder) and returns a status the route (`PUT /api/folders/settings` in `routes/pages.ts`) and the agent's tool (AD-43) both pass on. `GET /api/pages/index` carries `folderSettings`; the page routes refuse `.folder.md` through `isFolderSettingsPath`; the listing walk, `GET /api/files` and `GET /api/files/*` already refuse dotted names and are unchanged. Types: `FolderSettings`, `FolderSettingsEntry`, `FolderSettingsRequest/Response` in `packages/schemas`.
*Reversed if* a store is found where a dotted file cannot be written (a mount that strips them): then that store's folders cannot be set, as a read-only folder.

### AD-41 — The attachments of a folder are computed by the server, minus what plugins declare as data
The convention lives in `GET /api/files?folder=`, next to `?page=` (the route's own comment says the convention lives there, not in the shell): direct files and `assets/`, markdown excluded, `.folder.md` by name, the plugins' data files by the `dataFiles` of their manifests (`packages/schemas`, validated with the rest, a malformed list refuses the plugin like any other key). The brick reuses the attachment rows of E-4. The patterns of the plugins that exist (`assets/voyage.json`, `assets/workbook.json`, `*.parcours.json`, `assets/*.parcours.json`) now live in the manifests of `voyages`, `atelier`, `parcours` (`dataFiles`). A disabled plugin's data files appear as attachments: its manifest is not read (the same rule as AD-37, enabled only).
*Rejected*: hard-coding the names in the server (the next plugin would need a core change, the same flaw AD-37 rejected); hiding every `.json` (a person's own JSON attachment is an attachment); a `hidden:` list in `.folder.md` (settings per file, hors périmètre).
*Reversed if* two plugins want the same file name for different meanings: then patterns gain a folder scope.

### AD-42 — The replacement page is a setting and a step of the existing opening order
`folderRoute` (`owners.ts`) gains one step between the plugin's screen and the list: the page named by `page` in `.folder.md`. The order Monsieur fixed is kept; the plugin's existing single-page face stays inside the plugin step. The classic view is always reachable (`?classic`, the **Folder** link of E-4), so a replacement page can never lock the user out of E-39. A folder owned by a plugin's screen gets the same **Folder** link, drawn by the shell on that screen, so its settings are reachable too. *Rejected*: a `replaces:` field on the page (the page would have to be read to know the route, and two pages could claim the same folder); the homonymous page as an implicit replacement (that is the special page this epic removes).
*Reversed if* Monsieur wants the replacement page above the plugin's screen: one step swapped in `folderRoute`.

### AD-43 — The agent writes folder settings through the same route, as a shell tool
The agent has no page route to put settings in: it gets a shell tool `folder_settings` (`get`/`set`) beside `find_pages` — `get` answers the settings and their `revision`; `set` is a merge, not the route's whole-body write: only the keys passed change, the others stay, a key given as an empty string is removed, and the result goes through the same `writeFolderSettings` as the route, so the rules of AD-40 (no body, valid keys, a `page` that exists) are enforced by one code path for the screen and the agent. The skills say to use it; page-author no longer shows an index. *Rejected*: telling the agent to write `.folder.md` with its file tools (validation skipped, the revision rule bypassed, and it works only where the agent shares the disk, not through the inbound MCP). A shell tool is an in-process handler that receives the user of the turn (`ShellToolContext`, as `rename_conversation` already writes), so it calls the settings module directly and the inbound MCP carries it like the other tools (checked in `shell-tools.ts`). The description of `find_pages`, which still names the memory's INDEX, is rewritten in the tranche. *Reversed if* an instance's agent cannot reach the tools: AD-44's fallback applies.

### AD-44 — Migration is a shipped skill that each instance's agent follows, not code
The product ships `skills/folders-migration/SKILL.md`: find every `INDEX.md` (any case) and every `x/x.md`; for each, copy `title`, `ico`, `couleur`, `app` into `.folder.md` with the tool of AD-43, remove `couleur` and `app` from the page's front matter but **keep its `title` and `ico`** (once the page is ordinary they are its own name and its card's icon: nothing visible is lost) and leave its text and its other fields; leave a page that has none of them alone; never delete a page; list what was moved; run it twice without harm (idempotent). Decided by Monsieur (brief, 2026-11-20): done once the version is in production, by the instance's agent, no boot migration, no support of the old formats afterwards. A folder between the deploy and the migration loses its icon and colour and, if declared by an index, its `app:` (the folder then follows the plugin's `absorbs`): known and accepted, said in the CHANGELOG.
*Rejected*: a boot-time migration (decided against); keeping a fallback read of index settings (excluded by the brief).
*Reversed if* an instance's agent cannot write through the tool: then the owner runs the same steps by hand from the skill's text.

**Hors-périmètre as decided at framing**: see `docs/parcours.md`, Out of scope. **Known side effect**: `ARCHITECTURE.md` §(a) of the pages tranche (`isIndexFile`, `isIndexPath`) is superseded by AD-40: both are deleted with their tests (built by `adestia-dossiers-fichier-reglages-ecran`: `INDEX_FILE` and `isHomonymous` too; the reader's `children` depth now lists the folder's own pages, there being no sub-folder index to add).
**Built so far**: AD-40 and AD-43, and the tiles and header of E-2/E-3 (`adestia-dossiers-fichier-reglages`); AD-41 and the Attachments brick of E-3 (`adestia-dossiers-pieces-jointes`: `dataFiles` in the manifest, `GET /api/files?folder=`, `app/FolderAttachments.tsx`); AD-44, the skill `skills/folders-migration/SKILL.md` replayed at the bench (`bench/scenarios/folders-migration.mjs`), and the page-author rule « a folder with its attachments » (`adestia-dossiers-migration-agent`). The folder settings sheet E-39 (`app/FolderSettings.tsx`, writing `PUT /api/folders/settings`), the `folderRoute` step for the replacement page and the shell's **Folder** link (`adestia-dossiers-reglages-ecran`). **Not built yet**: nothing of this epic's screens is left; `app:` is shown on E-39, never edited there.
## Decisions of adestia-version-hors-image

### AD-version-1 — An installation from the sources reads its version from the last release heading of `CHANGELOG.md`

**Invariant.** The number shown on the last line of E-15 is the published one, the number of the
git tag without its `v` (the image tag), whatever the installation; the one exception is the
dev image, whose tag is `main` and which therefore shows `main`. `GET /api/instance` carries
it as `version`, or omits it; the shell is unchanged.

**Decision.** `buildVersion` in `routes/instance.ts` takes, in this order: (1) `ADESTIA_VERSION`
when set and not blank (the image: unchanged, so the image shows what it showed); (2) the last
`## vX.Y.Z` (or `## vX.Y.Z-serie.K`) heading of `CHANGELOG.md` at the repository root, found from
the module's own location by walking up the parents until one holds a `CHANGELOG.md` (the
source is four levels under the root, the compiled `dist/src/routes` five: no fixed relative path
serves both), read once at boot; (3) nothing. Any read or parse failure is (3), silently.

**Why this source.** `CHANGELOG.md` is already written at every release by the integrate step
(`Version vX.Y.Z`), and `bench/tests/doc-version.test.mjs` already guarantees that its last title is
the latest tag or the one the merge is about to lay: it cannot drift, and no new step is added to
a release. No second place holds the number.

**Rejected.**
- *`version` in the root `package.json`, bumped at release.* A second number to keep in step, a step
  the release does not have today, and a new guard to write; the five workspace manifests would
  stay at `0.0.0` beside it.
- *`git describe` at boot or build.* Needs `.git` and the tags, absent from a tarball or a shallow
  clone; and it would give `v0.98.6-12-gabc` for a branch, a string that is no published number.
- *A build-time stamp file.* More machinery (a build step, a file in `dist`) for what a read at boot
  gives; it would also be missing for `tsx`/dev runs.
- *`ADESTIA_VERSION` set by hand for source installs.* Is today's behaviour; it is what the
  request reports.

**A build that does not start from a published version.** A checkout on a branch shows the last
release heading of its own `CHANGELOG.md`: the version it was cut from (or, in the window
between the integrate step and the tag, the one about to be laid). No suffix, no `-dev`, no hash:
nothing is invented, and it is the number a reader can look up. If the file is absent (an image
built without `ADESTIA_VERSION`, which does not copy it), the line says "Adestia" alone, as today.

**Dimensions.** Security: no input, a file of the repository read once, the string is matched by
`^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$` before it is served. Cost: one read of ~65 KB at boot.
Observability: the line of E-15 is the check. No data, no migration, no new setting.

## Decisions of adestia-plugins-reglages

### AD-plugins-1 — Plugins have their own route and writer; the settings catalogue stays scalar

**Invariant.** The browser can change exactly one thing about extensions: whether a plugin the instance
*already found* is named in the list of its kind. It cannot name a plugin the instance did not
discover, add a source, or write any other key. `extensions.sources`, `driver.command` and the
secrets keep their frontier (the file, edited from the machine), as `settings.ts` states.

**Decision.** `GET /api/plugins` and `PUT /api/plugins/:id` (`routes/plugins.ts`), not a new
`SETTINGS` entry (the catalogue is scalar keys: a list is not one, and adding it would let a "write
any list" path in). The body is `{ active: boolean, revision?: string }`. The route looks `:id` up in
the discovered plugins (`404` otherwise; `409` for `core`, always on), takes the list from its
manifest kind (`apps`, `features`, `tools`) and calls a new `setActivation(file, list, id, active,
revision)` in `settings-file.ts`: the same `readDocument` / revision / safe-write / `writability`
round trip as `applyChanges` (comments, layout and file mode kept; `409 stale` on a changed revision;
`503` read-only; `400` when `active` is not a boolean, `revision` not a string, or `extensions.<list>` is not a list), adding or removing that one entry of that one sequence (creating `extensions.<list>` when absent, and
leaving the key as an empty list rather than deleting it when the last entry goes). Alternatives
rejected: a catalogue `list` kind (opens generic list writes); a second state file for overrides
(a second source of truth: `adestia.config.yaml` stays the only one, as for E-14's settings, see the E-14 section above).

**Why this is not widening the frontier.** Turning on a plugin runs code the owner already put on the
instance (image, plugins folder, or a source already in the file); installing stays out. An instance
with `auth.mode: none` already lets any visitor rewrite settings and restart (E-14, `/api/restart`);
this route has the same reach and the same absence of role (P-1 "Who it is for"), and is mounted only
when the server has a `configPath`, like `registerSettings`.

**Accepted risk (decided by the owner).** `PUT /api/plugins/:id` is open to whoever reaches the port
(`auth.mode: none`) or to any OIDC account: no administrator role gates it, and the route is kept as
is. Two reasons. Without authentication, anyone who reaches the machine can already get code run,
directly or through the agent, so enabling a found plugin opens nothing more. With OIDC, Adestia has no
notion of administrator at this stage, which amounts to assuming all its users are trusted. Reopen this if
an administrator role arrives, or if an instance becomes reachable beyond people the owner trusts.

### AD-plugins-2 — The payload says what is found, what is loaded and what the file wants

**Decision.** `GET /api/plugins` returns `{ plugins: [...], refused: [...], file, writable,
readOnlyReason?, revision, pluginsDir }`. Per found plugin: `id`, `kind`, `description`, `version?`,
`origin` (`{ kind: 'folder' }` or `{ kind: 'source', name }`), `loaded` (the `active` of discovery, i.e. the
boot-time answer), `wanted` (from the file: the id is in the list of its kind; `core` always true),
`problems` (the degraded `DiscoveryProblem`s of that id). `refused`: every `DiscoveryProblem` with no
`severity` or `refused` — id, reason, `code`/`params` — including the loser of a duplicate id, whose
row is the problem, not a plugin. `DiscoveredPlugin` gains `origin` (set by `discoverPlugins` from the
root it came from; `extensionFolders` already knows the root). The frontend payload of
`/api/instance` (`frontendPayload`) is unchanged: it lists only active plugins, which is why a
separate route exists. `wanted` is read from the file, not the loaded config, for the reason `routes/settings.ts`
gives; a file that does not parse gives `wanted = loaded` and the read-only reason. Types in `packages/schemas`
(`PluginsPayload`), the web reads them with the existing `request` helper.

### AD-plugins-3 — Applying is the restart that exists

**Decision.** Plugins are discovered, set up and mounted at boot (`start.ts`: `discoverExtensions`,
`runSetups`, `mountPluginApis`, the manifest merge), and a plugin's vocabulary, MCP servers and skills
are all registered there; no in-place reload exists and none is built (it would touch six
modules for a rare action). A change therefore always *applies after a restart*, through
`POST /api/restart` and the E-14 components (`RestartBar`, `useRestart`) reused unchanged: refused
while turns run, `force`, "Coming back…". The criterion "after application the app appears" is proved
through a real restart of a booted instance (the launcher loop), not a mocked one.

**Dimensions.** Security: AD-plugins-1; `id` is matched against the discovered set, never interpolated;
YAML written through the document API only. Failure: a plugin that fails at the next boot is refused and
listed on E-19 and E-37, the instance still boots (existing behaviour); the owner switches it off from E-37.
Concurrency: revision check; two tabs get `409 stale`. Observability: the page is the check; the restart
log line of the launcher. Data: no migration, no new store. i18n: new strings in `i18n.ts`, English and French.

## Decisions of adestia-web

The `web` plugin (kind `tool`, `extensions.tools: [web]`) lets the agent read a page that plain fetching
is refused: a headless Chrome launched on demand in the agent's pod, driven through `@playwright/mcp`.
No screen, no page, no route, no stored data: the plugin is an MCP server, a skill and an image layer.
Out of scope, and staying out: a search engine, signing in to accounts, persistent cookies, a browser
shared across the cluster, enabling it in the agents' configurations (`k8s-home-lab`, a later step).

### AD-web-1 — The plugin ships a filtering relay in front of `@playwright/mcp`, and removes three tools there

**Invariant.** With the plugin on, the agent sees the browser tools minus `browser_run_code_unsafe`,
`browser_evaluate` and `browser_file_upload`; with it off, no `web` tool exists at all (the existing
rule: a plugin's MCP server is read only while active, `mcpServersFor`).

**Decision.** The manifest's one `mcpServers` entry is `node ./mcp/relais.mjs`, not `playwright-mcp`
itself. `relais.mjs` (one file, no dependency) spawns `@playwright/mcp` over stdio and forwards
the newline-delimited JSON-RPC both ways, with exactly two edits: the `tools/list` result drops the
withheld names, and a `tools/call` naming one is answered with a JSON-RPC error that says the tool is
withheld by this instance (never forwarded). The list of withheld names is a constant of the relay, one
line each with its reason: arbitrary code in the page or the server (`browser_run_code_unsafe`,
`browser_evaluate`) and reading a local file into a page (`browser_file_upload`). The three work on any
engine, because the relay sits below the driver.

**Rejected.** *A refusal in Adestia's drivers*: three drivers (claude, codex, copilot) each name MCP tools
their own way, and the day a fourth arrives the guard is silently missing. *The engine's own deny flag*:
engine-specific and set in the operator's file, so a mis-typed name leaves the tool open without a word.
*`--caps`*: it only adds capabilities (`vision`, `pdf`, `devtools`); the three tools are core, it cannot
withhold them. *Letting the tools through*: `browser_evaluate` on a page the agent does not control is
code the page's author can steer through prompt injection, and the first need (read a page) never wants
it. The relay is the smallest thing that holds on every engine; it is a **denylist pinned to one version**
of `@playwright/mcp`, which is why AD-web-2 pins it and a test (task 3) fails when the pinned package
lists a tool the relay's table has never seen, so a bump is a decision rather than an accident.

### AD-web-2 — Dependencies are pinned in the plugin and installed by the image, not by the server

**Decision.** `plugins/web/package.json` declares `@playwright/mcp` at one exact version (`0.0.86` at
design time; every release of the package depends on an alpha `playwright-core`, there is no stable pair
to choose) with its own `package-lock.json`. The image's build stage runs `npm ci --omit=dev
--ignore-scripts` in that folder and the runtime stage copies the resulting `node_modules` beside the
plugin. The server's own production tree is untouched. No plugin installed npm dependencies before; this
is the first, and `plugins/README.md` says what it costs (19 MB, pure JavaScript).

**Constraint kept.** The build stage is pinned to the builder's architecture because the runtime tree is
pure JavaScript (see the head of the `Dockerfile`). `@playwright/mcp` and `playwright-core` are; the
browser is not and is installed in the runtime stage (AD-web-3). A task test fails if a `.node` binary
appears in `plugins/web/node_modules`, so the day that stops being true the build says so.

**Rejected.** Adding it to `packages/server` (it would load into every instance, active or not, and widen
the server's audited tree); `npx` at run time (a network fetch at the first tool call, unpinned in effect).

### AD-web-3 — The image carries the browser Playwright itself would install, on both architectures

**Decision.** In the runtime stage, after `yt-dlp`, one `RUN` installs `chromium-headless-shell` with the
`playwright-core` CLI that `plugins/web/node_modules` holds, into `PLAYWRIGHT_BROWSERS_PATH=/opt/browsers`
(readable by the `node` user), then `install-deps chromium-headless-shell` for its system libraries,
then clears the apt lists. Playwright publishes the amd64 and arm64 builds and records the exact revision
in its own `browsers.json`, so the Chrome is aligned with `playwright-core` **by construction**, not by a
number copied here. Chosen over downloading Chrome for Testing by URL: it has no linux-arm64 build.
Build argument `WEB_BROWSER` (default `on`; `none` skips both the dependencies of AD-web-2 and the
browser, as `YT_DLP_RELEASE=none` does for yt-dlp): an image built without it is the image of today,
and the plugin, if named in `extensions.tools`, mounts and says it has no browser (AD-web-5). The size
cost per architecture is measured at build and written in `CHANGELOG.md`.

### AD-web-4 — Identity: one header, derived at boot, nothing else

**Decision.** The relay runs `<executable> --version` once at startup (`Chrome Headless Shell
159.0.8154.6`) and passes `--user-agent` built from it: the standard desktop Chrome string for that
version, with `Chrome/<major>.0.0.0`, on Linux `X11; Linux x86_64`, without `HeadlessChrome`. The version is
never written in the repository, so an image rebuilt on a newer Playwright keeps a truthful header. If
the version cannot be read the relay does not start (AD-web-5): an invented header is a worse failure than
none. Nothing more is done to look like a person: no stealth scripts, no captcha solving, no proxy, no
fingerprint patching. A site that still refuses is reported as refused (the skill tells the agent to say
so, and to say which page, rather than retry in other ways).

**Arguments passed to `@playwright/mcp`**, all by the relay and none by the operator's config:
`--headless`, `--isolated` (in-memory profile: no account, no cookie survives the process),
`--executable-path <chrome-headless-shell>`, `--user-agent <derived>`, `--output-dir <dir>`,
`--output-max-size 20971520`, `--idle-timeout 60000`, and `--no-sandbox` only under AD-web-6.
`--allow-unrestricted-file-access` and `--init-script` are never passed.

### AD-web-5 — Lifecycle: the browser belongs to the turn that asked for it

**Decision.** The driver starts the MCP server for a turn and ends it with the turn; the relay exits when
its stdin closes and kills its child's process group on exit, on `SIGTERM` and on `SIGINT`. `--idle-timeout`
is 60 s: a browser left open between two reads of a long turn is closed and the next call relaunches it
(cheap, and nothing is held while the agent thinks). Chrome is therefore absent at rest and after a turn;
task 3's test counts the processes before and after a call, and after killing the relay's parent. A relay
that cannot start (no executable, no readable version, no `node_modules`) exits non-zero with one line
saying which, which the existing MCP health shows on the plugin (E-10); the agent then has no `web` tool and
does not guess. Concurrency: each turn has its own relay and its own in-memory browser; the cap on
concurrent turns (`maxConcurrentTurns`) already bounds how many Chromes exist, and the sizing note in the
`Dockerfile` gains one figure (measured, task 2).

### AD-zombies-1 — The container's PID 1 is an init that reaps orphans

**Problem.** The image's PID 1 is `node packages/server/bin/adestia.js`, and node does not `wait()` on
adopted children. AD-web-5's relay kills Chrome's process group, but the killed `chrome-headless-shell`
processes whose parent already died are re-parented to PID 1 and stay zombies (state `Z`, ppid 1): 3 to 4
table entries per web read, against a per-pod limit of 38 166, reset only by a restart.

**Decision.** The `Dockerfile` installs Debian's `tini` (same `apt-get` layer as `git`, no pinned version)
and the entrypoint becomes `["tini", "--", "node", "packages/server/bin/adestia.js"]`. tini forwards
`SIGTERM`/`SIGINT` to the server, which keeps its own graceful shutdown and restart loop unchanged, exits
with the server's exit code, and reaps every orphan. No change in the relay or the driver (AD-web-5 stays
as is: it prevents live Chromes, the init collects the dead ones).

**Rejected.** `docker run --init` / compose `init: true` (depends on every operator's runtime and on the
pods' manifests, which this repository does not own); reaping in node (a `waitpid` loop is not available
without a native addon); `--subreaper` flags (tini is already PID 1, nothing to adopt in between).

**Proof.** (1) A test reads the `Dockerfile` as `image-web-navigateur.test.ts` does: `tini` installed,
entrypoint starts with it and still ends with the server script. (2) A test with real processes, no Docker: it runs `tini -s -- <node script>` (`-s` makes tini adopt the orphans of the tree it runs, which is only the harness' way of standing in for PID 1; the entrypoint itself carries no flag). The script spawns children, kills them with their parent already gone, and the test checks that no `Z` entry remains in `/proc`; the same test sends `SIGTERM` to tini and checks the script's handler ran and the exit code is the script's own (the graceful stop holds under tini). The test fails, not skips, if `tini` is absent from the environment. What is false before the work is (1): the Dockerfile has no init. (2) proves that the chosen init does the reaping and forwards the signal, which no existing test covered. Hors: Chrome's memory, pod limits, image size, AD-web-6's "not measured" wording.

### AD-web-6 — `--no-sandbox` only if measured necessary, and then written down

**Decision.** The relay does not pass `--no-sandbox` by default. Task 2 starts the image's browser as the
`node` user with the sandbox on. If it launches, nothing more is done. If it does not (no user namespaces
in the container's runtime), the relay passes `--no-sandbox` **and this section is amended in the same
commit** with the measurement (command, error) and the reason it is acceptable: the container is the
isolation boundary (non-root user, no profile, no cookie, the agent already runs arbitrary shell commands in
this pod, `--isolated`, the tools of AD-web-1 withheld). The flag is a relay constant, not a setting.

**Measurement.** Not measured — to be measured on the image of the delivery tag. No Docker in the
pods (decision of the owner, 2026-11-20), so the sandbox was never started as the `node` user and nothing
is claimed either way. `SANS_SANDBOX` stays `false` in `plugins/web/mcp/relais.mjs`; if the measurement
on the tag's image shows the sandbox cannot start, the flag is set and this section amended with the
command, the error and the reason, in the same commit.

### AD-web-7 — Output goes to a dotted folder of the workspace, bounded

**Decision.** `--output-dir` is `<workspace>/.adestia-web/` (workspace: `ADESTIA_WORKSPACE`, else the
relay's working directory). A segment starting with a dot is outside the workspace's content by rule
(`files.ts`, `watch.ts`, `stores.ts`), so the pages screen, the file API and the watcher never list
it, while the agent's own file tools read it. The folder is created by the relay, `--output-max-size`
(20 MiB) evicts the oldest files, and the skill tells the agent to read the saved page file rather than ask
for another snapshot. Rejected: a folder of the data directory (the agent's file tools do not reach it
without extra grants); an undotted folder (it would show on the pages screen, E-3, as pages that are not
pages).

### AD-web-8 — The skill says when, not how

**Decision.** `plugins/web/skills/web/SKILL.md`, delivered by the existing `deliverSkills`: use the
browser when the ordinary read fails (403, a challenge page, a page built in JavaScript, something to
click), not otherwise; read the file of the page rather than ask again; say plainly when a site refuses
anyway, and stop; never try to bypass a challenge. It names no tool the relay withholds.

**Dimensions.** *Security*: AD-web-1, -4 and -6; the agent can reach any URL its pod can, as it can with
`curl` today; no secret is passed to the plugin. *Failure*: AD-web-5. *Observability*: MCP health on E-10,
the relay's one-line start error, the withheld-tool error naming the tool. *Data*: the output folder only
(AD-web-7); no migration. *i18n*: none, no screen. *Cost*: the image, measured per architecture.

## Decisions of adestia-synthese-projets

### AD-synthese-1 — A core page type, not a view of the collection
A page typed `project-summary`, drawn by the core (`SyntheseLayout`, registered beside `CollectionLayout` in `useContributions.ts`, so a plugin claiming the type would win as for `collection`). The collection (`type: collection`, `of:`) is a grid of cards over one `type` with one facet; a typed, sortable, editable table shares neither its drawing nor its query nor its writes, and grafting it on would give `collection` a second meaning. *Rejected*: a `view: table` of the collection (two meanings for one type); a plugin (the table needs nothing a plugin brings, and the core already reads the index and writes pages). Reversible: the type is new, nothing existing reads it.

### AD-synthese-2 — Columns are flat lines in the page's frontmatter
The frontmatter writer (`writeFrontmatter`) handles scalars and flat lists of scalars and leaves nested maps untouched. A column is therefore one line of a `columns:` list, `field | Name | type | edit`, with `type` = `text`, `number`, `date` or `list: A, B, C`, like the line formats of the blocks (AD-33) and `labels:` of the collection. `packages/content` owns `parseColumns` / `formatColumns` (pure, tested with the grammar); a line that does not read is returned with its reason, never dropped, and never rewritten by a save that did not touch it. `|` is forbidden in names and values (refused in the sheet). *Rejected*: nested YAML objects (would need the writer to learn maps, a change to every page form); a JSON string (unreadable by the agent and by hand).

### AD-synthese-3 — A project is a page typed `project-management`
The only page type that carries `project-status`, `start`, `due` and is what `:::subproject`, `progress` and `timeline` read. The `projet` of `todo` is a field of a task naming a project, not a page. Members are the index entries of that type (`entry.fields`, already in the shell: no server route, no index change). Scope: `children` and `subtree` use `under()` of `editor/listing.ts` on the summary page's folder, as the `progress` block does; `space` takes all of them; the summary page is never a row. *Reversible*: a second type is one more `==` in the filter.

### AD-synthese-4 — The shell writes a cell as it writes any page; the column is the validator
A cell edit reads the project's page (`GET /api/pages/<path>`, its `revision`), applies `writeFrontmatter(markdown, {field: value})` and sends `PUT` with that revision, through `requestJson`: the vocabulary validation, atomicity and revision conflict are E-4's, unchanged; no route is added. The type of the column validates **before** the write (`validateCell`, pure, in `synthese.ts`): `number` finite (a comma decimal is accepted and written with a point), `date` `YYYY-MM-DD` and a real day, `list` a member of the values, `text` trimmed. A refusal writes nothing. The same function marks a stored value that does not fit (outside the list). The server does not know the columns, so an agent writing the file by hand is unvalidated, as everywhere in this product (`docs/donnees.md`). *Rejected*: a server route that validates against the summary page (a new contract for a guarantee no other page has); declaring the fields in the project page (out of scope: the project's form stays as today).

### AD-synthese-5 — Sort and filter are view state
Not stored in the page (the summary page would be rewritten by every click, and by people who may only read it): kept in memory per summary page path for the session, so open-and-back returns to the same view (a module-level map in `synthese.ts`, lost on reload). Saving them is an extension, not a rewrite: two more frontmatter keys. *Reversible*.

**Dimensions.** *Security*: rights are those of pages (who may write a project's page edits its cell; a refused write shows in the cell); no secret. *Failure*: refusal, conflict, offline, unreadable column line, all in E-synthese-1. *Observability*: the cell's reason is the message; nothing logged. *Data*: no migration; a value is written only in the project's page; no deletion. *i18n*: every word in `en` and `fr`; dates in the reader's language. *Cost*: no request beyond the existing index and one `GET`+`PUT` per edit; a table of a few hundred rows is drawn whole (no virtualisation; decided: up to 500 rows must scroll and sort without a visible stall on the bench, measured by the `tableau` task; beyond that, virtualisation is a new feature).

## Decisions of adestia-outils-apres-resultat

### AD-outils-1 — A Claude turn's input stays open until the CLI's background work is done

**Decision.** `ClaudeCodeDriver.runTurn` hands `query()` a stream of one user message, never a
string, and ends it at a `result` while no background task is live — the SDK's
`background_tasks_changed`, a level read with REPLACE semantics, `ambient` tasks left out — or as
soon as a stopped turn has had a result; its `finally` ends it in every other case.

**Why.** Measured on 2026-12-02. In Alfred's transcripts of 2026-11-30 and 2026-12-01, every
`mcp__adestia__*` call made by a sub-agent the CLI ran in the background, and by the main agent
once woken by that sub-agent's end, read "(mcp__adestia__… completed with no output)"; the calls
made before the main result answered. Handed a string, SDK 0.3.237 closes the CLI's stdin at the
first `result` and drops every later write without a word ("Dropping write to ended stdin
stream"), and the in-process tools' answers, like the permission answers, travel on that stdin.
SDK 0.3.334 waits for the CLI to report itself idle, but only up to a ceiling
(`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`, ten minutes by default), past which the same loss comes
back. A turn does not last longer for it: the CLI already waited for its background tasks before
exiting (measured with a background shell command).

*Rejected:* the SDK's own wait alone (its ceiling); `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS` (gives up
the parallel work, and its effect on the CLI's own asynchronous agent launches was not verified);
the CLI's `session_state_changed: idle` as the signal (CLI 2.1.237 sends it at the first result,
while the sub-agent still runs). *Reversed if:* the SDK keeps the CLI's stdin open for as long as
the CLI runs, with no ceiling; the prompt can then go back to a string.

**Dimensions.** *Failure:* a CLI that never reports background tasks has its input ended at the
first result, as before. A background task that ends starts a turn that ends with a result
(measured: the task notification, then a result); a CLI that stopped doing so would hold the turn
open until the user stops it, and a stop after a result ends the input. *Tests:*
`packages/drivers/test/claude-cli-background.test.ts` runs the real CLI through the real SDK and
this driver against a scripted Messages API on localhost, with the SDK's ceiling brought down to
1 ms so the driver alone holds the input (about 3 s, no account, no network; it fails on the
driver of v0.100.0 with the CLI's own empty answer); the driver's fake-SDK tests (`the input —
open until the CLI is done`) pin when the input ends. *Data, security, i18n:* none; nothing on
screen changes.

## Decisions of adestia-tests-par-impact

Since rule R37 of the SDLC chain, a product that declares its *socle* (`tests.socle_liste`) and how to
play a list (`tests.jouer`) lets the chain play only the test files a change can affect, instead of the
whole suite at every step. Both are declared together (`TestSuite.Check`: `{base}` in the first,
`{fichiers}` in the second). Nothing in the product changes. The *socle* of `{base}..HEAD` is the list of
test files whose outcome that change may alter; a file missing from it is a file the change cannot turn
red. The rule is **in doubt, in**: what the script cannot follow is in the socle, never out of it.

### AD-socle-1 — `node scripts/niveaux.mjs --socle <base>` prints the socle; it reuses the level script

`tests.socle_liste: node scripts/niveaux.mjs --socle {base}` prints test files, one repository path per
line, sorted, nothing else on stdout, no line outside the repository, nothing installed (the script's own
import scanner, as `--liste ecrans`), run in an extraction of HEAD with the history of `{base}`, within
10 minutes (it reads files, it plays nothing). A test file is one **the suite plays**, so that `jouer` can
play every line: `packages/*/test/**/*.test.{ts,tsx}` except `*.real.test.ts` (vitest), `plugins/*/test/*.test.js` and
`plugins/test/*.test.js` (`npm run test:plugins`), `plugins/web/test-navigateur/*.test.js`
(`test:web-navigateur`), and `bench/tests/doc-besoin.test.mjs` and `bench/tests/bench-once.test.mjs` (the
guards). Other `bench/tests` files are not played by the suite and are never listed. Screen tests
(`estTestDEcran`) are decided by rule 2, the others by rule 1.

*Rule 1 — an off-screen test is in the socle when the change can alter it:* (a) the test file itself changed;
(b) it reaches a changed file: the closure of its imports (`import type` and type-only specifiers are not
followed; `importsOf` of `niveaux.mjs` today follows them, the socle drops them), through sources, not stopping at
`test/`; (c) it **reads** a changed file: a string literal of the test (or of a test file it imports in
`test/`) equals a changed path, a folder holding it, or its base name — which covers `readFileSync`
of `docs/*.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `scripts/*`, `.sdlc.yaml`, `package.json`; (d) it **launches or
serves** one: a literal naming `bin/adestia.js`, `dist`, `dist-web`, `bench/launch.mjs` or a script, a spawned
`node`/`sh`, reaches every file the built server and shell are made of (`packages/*/src`, `bench/launch.mjs` and its
imports) or the named script; (e) what **prepares** it changed: `vitest.config.ts`, `packages/web/test/setup.ts`,
`tsconfig*.json`, `package.json`, `package-lock.json`, `scripts/suite-*.sh`, `.sdlc.yaml`, any non-test
file under `packages/<p>/test/` (harness, fixtures, corpus, snapshots, support) for the tests of
`<p>`, any file under `plugins/<p>/test/` (and `plugins/test/`) for `<p>`'s tests: all tests of the
affected set. A changed file nothing places (not a doc, not read by any test, not an import) is in
rule 1(e): all off-screen tests. Documentation changes (`docs/`, `*.md`) reach only the tests that read them.

*Rule 2 — screen tests are the ones `--liste ecrans <base>` already gives* (`calcul` and `scripts/ecrans.json`):
the screens touched, a shared-frame file (`COQUE`, `setup.ts`, a `toujours` file) reaches every screen, an
undeclared screen test is always in. The socle takes that list as it is, through the same function, so the
two cannot diverge.

*Rejected:* a second import scanner (the one of `niveaux.mjs` is the tested one); listing by package
(`packages/server/**` for any server change: that is the whole suite); following dynamic paths by
evaluation (a literal it cannot match is a reason to include, not to skip: rule 1(e) covers the unplaced
file); selecting tests by name (`rejouer:` replays whole files for the same reason).

### AD-socle-2 — `tests.jouer` is `scripts/jouer.sh {fichiers}`: a list in, one report out

`tests.jouer: scripts/jouer.sh {fichiers}`; `{fichiers}` is the path of a file holding one test file per
line. The install is done (`tests.installation`), as for `rejouer:` and `ecrans:`. A **non-empty** list: it
types (`npm run typecheck`, a step `etape > typecheck`), builds (the server and web builds of
`suite-ecrans.sh`, a step `etape > build`; the browser files and the served ones drive the build), then
plays the files **seuls**: vitest files in one `vitest run` (same options as the suite: workers of the
cgroup, `--testTimeout=30000 --hookTimeout=60000`, `ADESTIA_PATIENCE=4`, `--exclude '**/*.real.test.ts'`),
`plugins/**` and `bench/tests/**` files in `node --test`, `plugins/web/test-navigateur` files with the
browser of the run as `suite-attestee.sh` sets it. The report `resultats.xml` (JUnit, same test names as the suite) holds the
steps played and the cases of those files, nothing else (a step not played is not reported red, as
`suite-ecrans.sh`). An **empty** list (no non-blank line): a report with zero test, `1..0`, exit 0, nothing
typed, built or played, `node_modules` untouched. A line that is not an existing playable file is an
error (exit 2), never a green at zero test. Lint is not played: the socle is about tests, and lint of the changed files
stays with the local level.

*Rejected:* extending `rejouer.sh` (it takes test names and replays a tests-by-name plan: another input); extending
`suite-ecrans.sh` (screens only).

### AD-socle-3 — The tooling is declared; the proof is on `main`

`tests.outillage` gains every script that decides or plays the socle (`scripts/jouer.sh` and the helper it
uses; `scripts/niveaux.mjs` is already there), so a branch cannot lighten what plays its own proof. The
`.sdlc.yaml` change is made last, once `--socle` and `jouer.sh` exist on the branch, in one commit.

## Decisions of adestia-bibliotheque

Framing of 2026-12-17, revised the same day after the owner's review session (every `Q` below is closed; his message in the epic's discussion is the reference list). It lives in `docs/parcours.md` B-42 to B-53, P-25 to P-29; `docs/ecrans.md` E-11 (redone), E-40 to E-42; `docs/donnees.md` › What `adestia-bibliotheque` changes; the mockup `docs/maquettes/bibliotheque.html` (redrawn in session, it replaces the first one; the sketch of three forms is withdrawn). It supersedes the DESIGN.md entry « Instruction catalogues: items copied from a git repository, never linked » on three points: the unit is a component, a restart no longer re-copies the head of the ref, and an upstream update shows before it lands (or lands by the catalogue's own setting); and it qualifies « a copy identical to its origin » — the two mechanical differences kept are the rewritten links (AD-46) and the `paths:`→`applyTo` key of a rule (AD-49); translating an agent's format is not among them (AD-53). **Words.** On screen: *catalogue*, *component*, *plugin*, *skill*, *agent*; never « package ». « Plugin » keeps its two meanings (an Adestia extension, E-37; a plugin imported from a catalogue, E-11). In this document « component » is the unit, of kind `plugin`, `skill` or `agent`; the code may say `Component`. Facts measured in this repository: the scan knows three kinds (`skill`, `agent` = `<name>.agent.md` with `name` and `description`, root `instruction`) (`instruction-catalogues.ts`); `codex-cli` declares `.codex/skills` (measured on 0.154.0) and `.agents/skills`, no agent zone; `copilot-cli` reads `.github/agents` as a zone without `agentsPath`; no driver declares rules, hooks, plugins or MCP files; `authorityPaths()` is described in DESIGN.md and does not exist in code. Facts read in the engines' documentation on 2026-12-17: Codex reads skills from `.agents/skills` only and project agents from `.codex/agents/<name>.toml`; Claude plugin `dependencies` resolve semver ranges over tags `<plugin>--v<semver>`; Copilot CLI reads Agent Plugins 1.0 and 1.1 manifests, `.github/plugin/` and `.claude-plugin/`; no Claude page says it reads a root Agent Plugins `plugin.json` — without object here: Adestia unpacks and copies, so no engine ever reads a plugin manifest (owner, 2026-12-18: no real run, no engine credential in a pod). Catalogues are named generically: this repository is public.

### AD-45 — The component is the unit of import, read from manifests first
A scan yields **components** of four kinds: `plugin` (with its member skills, agents and rules), `agent` (with the companion files its body reaches), `skill`, and `instruction` (a lone instruction or rule, as the scan already knows it). Readers, in order: marketplaces (`.claude-plugin/marketplace.json`, `.github/plugin/marketplace.json`, `.agents/plugins/marketplace.json`: their entries with a relative source); plugin manifests (Agent Plugins `plugin.json` with its `$schema`, `.claude-plugin/plugin.json`, `.github/plugin/plugin.json` and the legacy `plugin.json`, `.codex-plugin/plugin.json`); then, for files no manifest claimed, file shape (a `SKILL.md` folder; an agent — `<name>.agent.md`, or a `.md` with `name` and `description` under an `agents/` folder). A lone root `CLAUDE.md`/`AGENTS.md` or a lone rule stays a component of kind `instruction` (owner, 22:09: « plugins, skills and agents seuls » meant *isolated*, not *only*): it lands as today (a single-file zone only if absent, a rule in the rule zone where the engine has one), under Imported, with the same rules as the others — name held (AD-54), pin, update, removal — and no dependency; a plugin's own rules land as its members (AD-49). An agent's companions are the files its body reaches by relative markdown links (transitively, inside the repository, never through a link file). Two manifests naming the same plugin in one repository are **forms** of one component (the packaged trees an outillage generates and the canonical one): the form landed is the one of the active engine, else the canonical sources. A member's identity is `(kind, name)`; the component's identity is `(catalogue, kind, name)` (a canonical agent and the plugin of the same name are two components). Two components that would land the same member `(kind, name)` **share** it when the bytes are the same (each reaches it: removing one keeps it); with different bytes the second is refused like a name held by an owner's file (AD-54, state Conflit; the sheet says « Y apporte déjà n, dans une autre version : retirez Y d'abord »). The landed file belongs to the first component that landed it, which re-lands and repairs it at boot; the other only reaches it. An update that would change a shared member's bytes while another component holds it is blocked like AD-54 (« X partage n avec Y »), an automatic one waits. (Forms of one plugin are one component: their differing bytes never meet.)
*Rejected*: items as the unit with a « select all » (nothing to update, count or remove as one); reading only one manifest format (each catalogue publishes the one of its engine); folder conventions without manifests (rejected already, DESIGN.md).
*Reversed if* a catalogue's two forms of one plugin differ in members, not only in syntax.
*Decision (owner, 2026-12-17, 22:09)*: a lone instruction or rule is imported as today (kind `instruction` of `instruction-catalogues.ts`), ranged under « Importés » with the rules of the other components. The first reading of his list (« seuls » = « only ») is withdrawn.

### AD-46 — Components are unpacked into the engine's zones; companions live outside every zone
**Unpack**, not mount (owner, Q1). Adestia copies the files itself: skills, agents and a plugin's rules land in the zones the active driver declares, stamped with `MANAGED_MARKER`; an agent's companions land in `<workspace>/.adestia/library/<catalogue>/<component>/<origin path>` (a folder no driver declares; Copilot takes any front-mattered `.md` under `.github/agents/` at any depth for an agent, measured by the brief on 1.0.118), and every link of a landed member is **rewritten** to reach them, **including links to a plugin's shared files** (`${CLAUDE_PLUGIN_ROOT}/scripts/x.sh` becomes the path of the landed copy). Provenance stays out of the copy (joined from the store); a rewritten link is the one deliberate difference from the origin, recorded per file in the lock (AD-47).
*Rejected*: mounting the plugin through the engine (`--plugin-dir`, a Codex local marketplace plus `[plugins."name@mkt"]`): three mechanisms, invisible to E-11, and Codex has no documented install outside the interactive `/plugins`.
*Reversed if* an owner's instance shows that a twenty-skill plugin collides with existing names so often that the engine's namespace is needed, or that an unpacked agent does not reach its rewritten companions on one engine. *Decision (owner, 2026-12-18)*: no real run per engine in the tranches, and no engine credential in a pod — Adestia only copies files; the proof is on the files: each file lands where the engine's documentation says the engine reads it (the page cited in the driver, with the date it was read), and each rewritten link leads to a file that exists. A check by hand on an instance after delivery stays possible if the owner wants it.

### AD-47 — Each import is pinned; boot re-lands the pin; Adestia looks for updates itself and installs only where the catalogue says so
The store keeps, per import, the commit it was landed from and a **lock**: each landed file with its sha-256 (after rewriting) and its origin path. Boot re-lands from the pinned commit (the pass of AD-48 then settles dependencies; apart from it and from an automatic update, nothing moves) (fetched by SHA if the clone lacks it; a repository that does not answer leaves yesterday's files, 20 s ceiling kept) and repairs a drifted file. **Looking** (owner, Q3): Adestia fetches every catalogue's ref **at boot and once a day** (a server timer), compares with the lock, keeps an **update candidate** and marks the component « Mise à jour disponible »; the menu still has **Check for updates** for a look on demand. Each catalogue has the setting **Install updates automatically** (`autoUpdate`), **off by default**, set when the catalogue is added and changed in the Catalogues window. With it off nothing moves unseen. *Differs from the brief* (« an update shows before it applies »): with it on, the update shows after, as « Mis à jour » and what changed (the owner's Q3). With it on, the candidate is applied by the **same pass** as a gesture (AD-48): the component shows the pill « Mis à jour » until its page is opened, and the page says what changed (`lastChange`, kept until seen). An update announces **« + arrives / − leaves »** for members and for dependencies before it applies (example drawn: a new version of a style plugin brings a git-conventions plugin). **Apply** re-lands at the new commit and moves the pin, as one store write after the files (a failure leaves the old pin and re-lands it).
*Rejected*: following only by hand (the owner chose the daily look); applying by default (the brief: an update shows before it applies).
*Reversed if* the daily look proves too costly on a catalogue that does not answer (then its timer backs off; nothing else changes).

### AD-48 — Dependencies are read from the landed files and settled by a pass, like a package manager
**Per import the store keeps** only the catalogue, the name, the pinned commit, the lock (file fingerprints) and a **mark**: `requested` (the owner asked) or `auto` (brought as a dependency). **Links are never stored**: they are read, on every pass, from the files on disk — a plugin's `dependencies` (`name` or `name@marketplace`; the version range is shown, never resolved), an agent's `skills:`, a skill's `agent:` — and from the owner's own files. **Only these three declared links count**, never prose, never a relative link in a body.
*A link whose member is not landed* (an agent on Codex: its `skills:`; a plugin whose manifest the engine does not land: its `dependencies`) is read in the **clone at the pinned commit**, not on the disk of the workspace; the tree and the pass therefore see the same links whatever the engine lands.
*Differs from the epic's brief* (« dependencies proposed at import »): by the owner's decision of 2026-12-17 they are installed by the import, the tree shown beforehand on E-41. `[Constat (mandat): to be said at the acceptance]`.
**The pass** runs after every gesture (import, apply, removal, authorisation) and at boot:
1. Roots: the imports marked `requested`. Follow the links from them (and through the `auto` ones reached).
2. What is missing and a declared catalogue offers (same repository first, then the other catalogues, by name) is installed, marked `auto`.
3. A name held by one of the owner's files is **not landed**; the dependency shows the state **Conflict** and the import goes on (AD-54).
4. An `auto` import that no root and no owner's file reaches any more is removed (an owner's file that names it keeps it: it is a retention root, never an installing one).
5. The owner's files **protect from removal** (a link from one to an imported component keeps it) but **never install** anything.
6. A dependency that becomes findable between two passes (a name that appears in a catalogue, an « Introuvable » that resolves) is installed by the next pass, at the head of the offering catalogue's declared ref **as the clone holds it**, pinned there, `auto`; it is the promise of the E-11 line « Au démarrage, Adestia remet ce qui manque ». The graph is read **on the disk, never on the network**: a silent catalogue removes nothing, and what it should bring waits for the next pass.
There are **no counters** (they break on cycles); reachability from the roots is a set. Importing something already there as `auto` turns its mark to `requested` (« imported on purpose stays »). **Removal** (B-45): *with its N dependencies* removes the component, the pass drops what no root reaches; *keep its dependencies* first sets the `auto` imports that only it reached to `requested`, then removes it; removing a dependency alone is **refused** while a parent that reaches it is still there (the pass would put it back). **Who protects**: a component — a requested one included — cannot be removed (409) while a declared link of another component, or of one of the owner's files, names it, *or names one of its members* (an agent's `skills: S` where `S` is a skill of an imported plugin: a link resolves by name first to an installed member, then to a component a declared catalogue offers); the screen says « X s'en sert : retirez-le d'abord ». The check looks only at links from what **stays**: the set that leaves together (the removed component and the dependencies the chosen answer removes) is ignored, so an agent and the skills that name each other (`skills:` / `agent:`) can leave together, and a component whose only name-giver leaves with it is not blocked. The removal sheet offers its two choices only for what nobody outside that set names. Codex `dependencies.tools` is a program (AD-50).
*Rejected*: the first framing's stored `namedMembers`, `adoptedFrom`, counts and `asDependencyOf` (state that disagrees with the files; counts break on cycles); installing from the owner's links (the owner's file would decide what arrives); a semver resolver.
*Reversed if* a catalogue relies on version ranges that pick different components for two dependents: then a resolver over tags (out of scope today).

### AD-49 — The drivers declare every zone the three engines read, by kind
`instructionZones()` gains the kind `rule` and agent zones: `claude-code` — skills `.claude/skills`, agents `.claude/agents/<n>.md`, rules `.claude/rules/<n>.md` (`paths:`); `copilot-cli` — skills `.github/skills`, agents `.github/agents/<n>.agent.md` (and `agentsPath`), rules `.github/instructions/<n>.instructions.md` (`applyTo`); `codex-cli` — skills `.agents/skills` (`.codex/skills` kept readable for what exists, no longer written; Codex documents `.agents/skills` as its repository skill location, https://developers.openai.com/codex/skills), **no agent zone for a Markdown agent** (AD-53). A plugin's rule landed on Copilot gets `applyTo` from `paths:` and back (a mechanical key rename, recorded in the lock); Codex has no targeted rule: the member is shown with its reason and not landed.
*Rejected*: concatenating rules into `AGENTS.md` for Codex.
**Each zone a driver writes cites its source in the driver**, beside its declaration: the engine's documentation page and the date it was read — the page's version: the image pins no engine (an operator adds his CLI), so no binary version is cited, and no binary is run. Only the zones a driver **writes** cite (`.codex/skills`, read and no longer written, does not). The three new places follow these pages: Codex skills `.agents/skills` (https://developers.openai.com/codex/skills), Claude rules `.claude/rules/<n>.md` with `paths:` (https://code.claude.com/docs/en/memory), Copilot CLI rules `.github/instructions/<n>.instructions.md` with `applyTo` (https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions); skills and agents on Claude and Copilot are the places Adestia already writes, cited the same way: Claude skills `.claude/skills` (https://code.claude.com/docs/en/skills), Claude agents `.claude/agents` (https://code.claude.com/docs/en/sub-agents), Copilot CLI skills `.github/skills` (https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills), Copilot CLI agents `.github/agents` (https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/invoke-custom-agents).
*Reversed if* an engine's documentation moves a zone: the driver follows the page, with its new date and version.

### AD-50 — The power of a component: scripts come with it, programs wait for consent, hooks are not installed
(Owner, Q4.) A skill's **scripts arrive with it, with no question** (they are files of the skill; the lock fingerprints them). A **program** (an MCP server: `mcp.json`, `.mcp.json`, a plugin's `mcpServers`, Codex `dependencies.tools`) stays **off** until someone — the owner on the component's page or the agent through its tool (AD-56) — authorises it; authorising writes the server into the MCP list of E-10 (`mcp-store.ts`) with `fromComponent`, and the import keeps `{server, sha256 of its declaration}`. The **import sheet** asks too (« Avant d'importer », a switch **off by default**, the mockup the owner validated): on, the import authorises that program in the same gesture (the person, or the agent through the import tool, AD-56); off or unanswered, the plugin lands without it and the page keeps **Autoriser**. Only the program concerned moves: a program an update **adds** arrives off; a program whose **command changes** is switched off again (its entry leaves E-10, the page asks again), even in an update installed automatically; an authorised program that is unchanged stays on. **Hooks are not installed**; the page lists each « non installé » (a hook switch is a feature for later, out of scope). Removing the component removes its authorised programs. Text drawn: « Lancer le programme suivi-tickets ? Le plugin l'apporte pour que l'agent s'en serve comme d'un outil… ».
*Differs from the epic's brief* (« power never arrives without a human »), by the owner's own decision of 2026-12-17: scripts arrive with their skill, a program may be authorised at the import (his mockup), and the agent may authorise one through its tools under the posture `open` (AD-56: no gesture is reserved to the person). `[Constat (mandat): to be said again at the acceptance]`.
*Rejected*: consenting hooks (no gate for them in Adestia); excluding everything (the owner keeps programs behind a consent).
*Reversed if* the owner wants no program from a catalogue at all.

### AD-51 — Adestia extensions and the library stay two doors
(Owner, Q5.) An `adestia-plugin.json` stays an extension (`extensions.tools`, its skills and agents delivered as `<plugin>-<name>`); the library **never reads `adestia-plugin.json`** and never runs code. E-11 shows an extension's files in « Fournies par Adestia », E-37 lists the plugins; E-37 gains one line: « Les plugins importés d'un catalogue sont dans Instructions » (written here although the mockup does not draw it).

### AD-52 — A marketplace entry in another repository is offered as a catalogue to add
(Owner, Q6.) Only relative sources are followed. An entry that lives in another repository is listed in the import sheet **greyed « dans un autre dépôt »** with **Add this repository as a catalogue**, the declaration prefilled; the owner confirms (same gate as any catalogue). Not drawn in the mockup; written in E-41.

### AD-53 — No translation of an agent for Codex
(Owner, Q2; it replaces the translation proposed in the first framing.) Instructions stay a copy identical to their origin, but for the two recorded mechanical differences (DESIGN.md as qualified above). On `codex-cli` an agent is marked **« non compatible avec Codex »** and not landed, **and its skills arrive anyway**; converting is a feature for later, out of scope. The epic's criterion « on each of the three engines, an agent with companions » is amended for Codex: there, the agent is shown as not compatible and its skills work `[Constat (mandat): the criterion text lives in the epic's brief; to be amended with pilote amender at validation, the owner's decision being this line]`.

### AD-54 — A person's file is never overwritten; a name already taken blocks the import
(Owner; replaces « Import as `<catalogue>-<name>` / Leave out ».) Landing checks the managed marker at every target. A component whose name (or a member's name) is held by one of the owner's files **is not imported**: the import sheet says « renommez le vôtre pour importer », **Import** is disabled, and the sheet **« Renommer votre agent/skill »** shows the owner's files that name it (`CLAUDE.md`…) and **never rewrites them**. The sheet exists for the three things an owner can hold under a name: an agent, a skill (a folder: renaming moves the folder) and a rule (**Renommer votre règle**); a companion can never collide (it lives under the component's own folder in `.adestia/library`). The imported component is **never renamed**. A *dependency* in the same situation does not block its parent: state **Conflict** (AD-48), the parent is imported. An **update** that brings a member whose name an owner's file holds is not applied either: **Mettre à jour** is disabled with the same advice, and an automatic update waits (pill *Mise à jour disponible*, the reason on the page) until the owner renames his file. The current silent prefixing stays only where nothing was asked (boot re-landing keeps the landed name of the lock).
*Rejected*: overwriting; prefixing by the library (the imported name is the component's identity).

### AD-55 — Where the library lives in the code and the routes
**Built by `adestia-bibliotheque-plugin`**: `library.ts`, `library-land.ts`, `library-store.ts`, `library-catalogues.ts`, `library-service.ts` (boot re-landing, `relandAtBoot`) and `routes/library.ts` with `GET /api/library`, `GET …/catalogues/:id/components`, `GET …/components/:name`, `PUT` and `DELETE …/components/:catalogue/:kind/:name`; the rest of the paragraph below — `library-pass.ts`, `library-watch.ts`, `check`, `apply`, `programs`, `seen`, the owner's rename route — belongs to the later tranches (`mises-a-jour`, `dependances`, `programmes`, `agent-compagnons`) and does not exist yet.

Framed: `library.ts` (scan by manifests, components, members, declared links), `library-land.ts` (landing, rewriting, lock), `library-pass.ts` (the pass, AD-48), `library-store.ts` (the store), `library-watch.ts` (boot and daily look), routes `routes/library.ts`: `GET /api/library` (imports, states, dependency trees, conflicts, catalogues), `GET /api/library/catalogues/:id/components`, `GET …/components/:name` (members, forms, landing plan on this engine, tree: Arrive / Déjà là / Conflit / À vous / Introuvable, programs, hooks), `PUT /api/library/components/:catalogue/:kind/:name` (import), `DELETE …/:catalogue/:kind/:name?dependencies=remove|keep` (409 for a dependency alone), `POST /api/library/check` and `POST …/:name/check`, `POST …/:name/apply`, `PUT …/:name/programs` (authorise or withdraw), `PUT …/:name/seen` (the page was opened); the owner's own rename (E-41 sheet) is `POST /api/instructions/<path>/rename` `{name}` (the file name — for a skill, its folder — and the `name` of the front matter when the file has one, a rule having none; 409 if the new name is taken; no other file is rewritten). `DELETE …/:catalogue/:kind/:name` serves the `instruction` components like the others. `POST/PUT/DELETE /api/mcp/servers` (E-10) call `library-store.ts` to drop the `programs` entry of a server that carries `fromComponent` (edit or removal, `docs/donnees.md`). Catalogue declaration keeps `POST/DELETE /api/instruction-catalogues` (same validation, option-like refusal) and gains `PATCH` for `autoUpdate`. The old item routes (`PUT/DELETE …/items/*`, `POST …/refresh`) are removed with E-12; the store migrates at boot (`docs/donnees.md`). Web: `app/instructions/` (E-11 redone) and `app/library/` (E-40 to E-42). Schemas: `Library*` types in `packages/schemas`.
*Reversed if* the tranche finds the old routes used by an outside caller: they stay as a thin layer over components of one member.

### AD-56 — The agent has a tool for every button
(Owner's new need.) `shell-tools.ts` (the MCP server `adestia`, `ShellToolsService`) gains, over the same services as the routes: list the catalogues and their components; import; look for updates; apply; remove with or without dependencies; read the dependency tree and the conflicts; authorise or withdraw a program; add or remove a catalogue and set its `autoUpdate`. (The owner's own renames use the route above, which the agent's tools carry too.) **No gesture is reserved to the person**: the tools follow the posture `open`/`ask` like every other (principle 7 of DESIGN.md); catalogue declaration (adding a repository, a token) is the same gate as the screen's, and the owner's posture decides whether it asks. This replaces the first framing's « the agent is given no tool ».

### Tranche `adestia-bibliotheque-plugin` — AD-plugin-1 to AD-plugin-9

The first tranche builds P-25 without dependencies or programs (AD-45, AD-46, AD-47 pin/lock/boot, AD-49 without rules, AD-51, AD-53, AD-55 its routes, AD-56 its tools). What it decides beyond the framing:

#### AD-plugin-1 — Which form lands, per engine
A component with several forms lands **one**: on `claude-code` the `.claude-plugin/plugin.json` form, else Agent Plugins `plugin.json`; on `copilot-cli` the `.github/plugin/` form (a marketplace entry with `pluginRoot`, or `.github/plugin/plugin.json`), else Agent Plugins, else `.claude-plugin`, else legacy `plugin.json`; on `codex-cli` the `.codex-plugin/plugin.json` form, else Agent Plugins, else `.claude-plugin`. Missing the preferred one, the first in the scan order of AD-45 (marketplaces, then manifests in the order written there). The chosen form is stored (`form` = the manifest path, catalogue-relative). Two manifests are forms of one component when they declare the same plugin `name` in one catalogue; the members listed are those of the form that lands (AD-45 *Reversed if*: forms whose members differ are logged by the scan, the landing form still wins).
*Rejected*: always landing the canonical sources (the packaged tree a catalogue generates for an engine is what that engine was tested on).

#### AD-plugin-2 — What a plugin's members and shared files are
Members of a plugin form: the skills (`skills/<n>/SKILL.md` or the paths the manifest's `skills` lists), the agents (`agents/*.md` or the manifest's `agents`), the rules (listed, not landed: until the tranche `regles` no driver declares a rule zone, so a rule never lands here: reason `codex-no-targeted-rule` on `codex-cli` (text « Codex n'a pas de règle ciblée »), `no-rule-zone` on the others (« Pas de zone de règles sur ce moteur »), which the tranche `regles` replaces by landing them; the server gives the code, the web holds the texts in its locale files). A skill lands **as its whole folder** (scripts and sub-files included: they are files of the skill, AD-50). **Shared files** are the files of the plugin's root that no member owns and that a landed member reaches — a relative markdown link leaving its member, or a `${CLAUDE_PLUGIN_ROOT}/<path>` written anywhere in a member's text files; a path naming a folder copies the folder. Reached transitively (a shared `.md` that links on), never through a symlink, never outside the catalogue. They land in `<workspace>/.adestia/library/<catalogue>/<component>/<origin path relative to the plugin root>`, unmarked (no zone reads that folder; the lock owns them). Files nobody reaches are not copied.
*Rejected*: copying the whole plugin root (manifests, hooks, CI files would sit in the workspace for nothing).

#### AD-plugin-3 — How links are rewritten
In every landed text file (`.md`, `.txt`, `.sh`, `.py`, `.js`, `.json`, `.toml`, `.yaml`/`.yml`): (a) a relative markdown link (`[t](../x.md)`, `](./x#a)`) whose target is outside the member's landed folder is rewritten to the relative path, from the landed file, of the landed copy of its target; a link inside the member's own folder is left as is; (b) `${CLAUDE_PLUGIN_ROOT}/<path>` (and `$CLAUDE_PLUGIN_ROOT/<path>`) is replaced by the **workspace-relative** path of the landed copy (`.adestia/library/<catalogue>/<component>/<path>`), because the engines run commands from the workspace root. A link whose target does not exist in the catalogue at the pin is left untouched and listed by the import's answer (`brokenLinks`), never invented. The lock entry says `rewritten: true` when the bytes differ from the origin. The existing rewriting of `materializeItem` (`instruction-catalogue-materialize-links`) is the base and its tests keep passing for a one-member import.

#### AD-plugin-4 — The pin, the lock and boot
Import: the scan and the landing read the clone **at a commit** (`git rev-parse HEAD` of the clone right after its fetch), stored as `commit` (40 hex). Every landed file — members, skill sub-files, shared files — gets a lock entry `{file (workspace-relative), member, kind, originPath, landedAt, sha256 (after rewriting and marking), rewritten}`. Landing is all or nothing: files are written to their targets only after every target was checked (marker, AD-54); a failure mid-write removes what this import wrote and leaves the store untouched. Boot (`start.ts`, replacing `refreshCataloguesAtBoot`): for each import with a commit, if the clone lacks it, `git fetch --depth 1 origin <sha>`; then `git worktree`-free reading by `git archive`/`git show <sha>:<path>` into memory (the clone's working tree is not moved); each lock file missing, or whose sha256 differs, is rewritten from the pin — a member file in a zone only if it still carries `MANAGED_MARKER` (a file whose marker was removed by hand is left, logged `library: <file> is no longer managed`, the import keeps its entry); a shared file always. The whole boot pass keeps the **20 s ceiling** of today; what is not done by then is left as it is and retried at the next boot. Nothing at boot ever reads the ref's head. An import **without a commit** (*Pin inconnu*, a migrated one without clone) is left as it is at boot: its files are neither re-landed nor repaired (there is no pin to read them from); it is pinned by the first look of the tranche `mises-a-jour` (B-46), and can be removed meanwhile.
*Rejected*: resetting the clone's working tree to the pin (several imports of one catalogue may hold different pins after an update).

#### AD-plugin-5 — The store at schema 2, and its migration
`library-store.ts` replaces `instruction-catalogues-store.ts` (the class name may stay as an alias while callers move, it is gone at the end of the tranche). It reads and writes the file of `docs/donnees.md` › What `adestia-bibliotheque` changes, `candidates` written as `{}` (filled by the tranche `mises-a-jour`). Writes are serialised (one promise chain) and atomic (tmp + rename, mode 0600). **Migration** at the first read of a file without `schema`: for each old `imports[]` entry → an import `{catalogue, name: basename of itemPath (without .agent.md / .md), kind, commit: HEAD of D/catalogues/<id> or "", importedAt: file mtime, form: "", mark: "requested", lock, description: "", programs: [], upstream: "present"}`, the lock built from the files under `landedAt` as they are (one entry per file of a skill folder; sha256 of the bytes on disk; `rewritten: false`); a `landedAt` that no longer exists gives an import with an empty lock (its row reads *À jour*, zero files, and can be removed). Every catalogue gets `autoUpdate: false`. The migrated file is written back once at schema 2; the old file is kept beside it as `instruction-catalogues.json.schema1` (one copy, never read again). A file whose `schema` is greater than 2 is refused at boot with a clear log line and left untouched.
*Rejected*: migrating lazily on each read (two shapes alive in the code).

#### AD-plugin-6 — Codex writes its skills in `.agents/skills`
`CodexCliDriver.skillsPath()` returns `.agents/skills`; `instructionPaths()` keeps both zones (`.codex/skills` readable, listed under « Les vôtres » if the owner has files there). Adestia's own delivered skills move with it: at boot the sweep removes the managed copies left in `.codex/skills` (marker present) and writes them in `.agents/skills`. `CopilotCliDriver` gains `agentsPath()` → `.github/agents` (its zone already exists). The zone follows Codex's documentation (AD-49, cited in the driver; AD-plugin-9).

#### AD-plugin-7 — The routes' answers and refusals
Types `LibraryCatalogue`, `LibraryComponent`, `LibraryMember`, `LibraryImport`, `LibraryView` in `packages/schemas`. `GET /api/library` → `{catalogues: [{id, repo, ref, autoUpdate, hasToken, components: n, reachable, reason?}], imports: [LibraryImport + state]}` (no token ever; `reachable` is false when this run's last fetch of the catalogue failed, held in memory, never stored). `GET /api/library/catalogues/:id/components` → `{commit, components: [{name, kind, description, version?, counts, members: [{kind, name, originPath, landing: {path} | {reason}}], imported: bool, nameTaken: [{kind, name, path}]}]}` (fetches the clone like today's item listing, same errors). `GET …/components/:catalogue/:kind/:name` → one component with its import (lock files grouped by member) or 404 when not imported. `PUT …/components/:catalogue/:kind/:name` → 201 `{import, brokenLinks}`; **409** `{error: "name-taken", members: [{kind, name, path}]}` when an owner's file holds a member's name, nothing written; 409 `{error: "already-imported"}`; 404 unknown component. `DELETE …` → 204, every lock file removed (a member file only if still marked), empty folders under `.adestia/library/<catalogue>/<component>` removed; `?dependencies=` is accepted and ignored until the tranche `dependances`. `DELETE /api/instruction-catalogues/:id` → **409** `{error: "in-use", components: [...]}` while an import comes from it. `PATCH /api/instruction-catalogues/:id` `{autoUpdate: bool}` → 200, stored only. Removed (404): `GET/PUT/DELETE …/:id/items/*`, `POST …/:id/refresh`.
A member without landing on this engine (an agent on `codex-cli`: reason `codex-incompatible`, text « non compatible avec Codex »; a rule: `codex-no-targeted-rule` or `no-rule-zone` as in AD-plugin-2; a name held by an owner's file: `name-taken`) is part of the answer and of the component, never of the lock; a component all of whose members have no landing can still be imported (nothing lands; its row reads *Partiel sur ce moteur*).

#### AD-plugin-8 — The agent's tools of this tranche
`shell-tools.ts` gains, under the posture `open`/`ask` like the others: `library_catalogues` (list, with `autoUpdate`), `library_components` (`catalogue`), `library_import` (`catalogue`, `kind`, `name`), `library_remove` (`catalogue`, `kind`, `name`), `library_catalogue_add` (`repo`, `ref`, `token?`, `autoUpdate?`), `library_catalogue_remove` (`id`), `library_catalogue_set` (`id`, `autoUpdate`). Each calls the same service as its route and returns its JSON answer or refusal as the tool's text. The later tranches add theirs (tree, check, apply, programs, rename).

#### AD-plugin-9 — The proof on the files, per engine
No engine runs (owner, 2026-12-18: no real run, no engine credential in a pod). The proof is on the files, for each of `claude-code`, `copilot-cli` and `codex-cli`: a test imports the test catalogue (below) through the route with that driver active and checks that every landed file sits in the zone the driver declares for its kind, and that each zone the drivers write is the one the cited documentation names (AD-49: the page and the date read, written beside the zone's declaration in the driver; a test fails on a written zone without its citation); that every rewritten relative link of a landed file leads to a file that exists, outside every declared zone; on `codex-cli`, that the agent is not landed and carries `codex-incompatible` and the skills are under `.agents/skills`. The route tests of the tranche already prove `claude-code` and `codex-cli` on the disk; this proof adds `copilot-cli` and the citation test. The former measure « does Claude read a root Agent Plugins `plugin.json` » has no object (no engine reads a plugin: Adestia copies). Collisions with the engine's own names are not measured; AD-46 *Reversed if* stays for an owner's instance.
**The test catalogue** lives in `packages/server/test/fixtures/library/plugin-catalogue/` and is made a git repository by the tests (`git init`, commit; a second commit to advance the ref): one plugin `revue-code` of 20 skills (`skills/revue-01` … `revue-20`, one with a `scripts/check.sh`, one whose `SKILL.md` links `../../shared/guide.md` and runs `${CLAUDE_PLUGIN_ROOT}/scripts/lint.sh`) and one agent `relecteur` (`agents/relecteur.md`), published under two forms — `.claude-plugin/plugin.json` at the plugin root and `.github/plugin/marketplace.json` whose entry has `pluginRoot` pointing to a generated copy — plus a root `CLAUDE.md` (a lone instruction) and a lone rule `rules/style.md` with `paths:`. Skill names are generic and prefixed (`revue-`).
## Decisions of adestia-desarchiver-conversation

### AD-desarchiver-1 — The archived list is one query parameter on the existing list route; unarchive is the existing archive route

`GET /api/conversations?archived=only` answers `{ conversations }` with the caller's archived
conversations only, each with `archived: true`, most recent activity first, in the same shape as
the live list (including the per-request `turn`). Without the parameter, or with any other value,
the route answers the live list exactly as today. The store gains no method:
`ConversationStore.list(userId, true)` already reads archived ones, and the route keeps those whose
`archived` is true. Unarchiving is `POST /api/conversations/:id/archive` with
`{ "archived": false }`, which exists (404 on an id that is not the caller's) and writes the meta
line `{"type":"meta","id","archived":false}` that `read` already honours (last word wins); the web
gets `fetchArchivedConversations` and `unarchiveConversation` (`archiveConversation(fetch, id, false)`) in `chat/conversations.ts`; the helper `unarchiveConversation` is kept and tested, but `ArchivedView.tsx` posts through `requestRaw` — it needs the route's error message, which the helper's boolean drops. The route is the same either way (`archiveConversation` already takes
the flag). `docs/parcours.md` step 9 said `PATCH … archived: false`; the PATCH route only renames,
and the text is corrected. *Rejected:* `includeArchived=true` returning live and archived mixed (the
view would filter on the client a list that can be long, and two lists would carry archived rows
that the live view must then hide); a new route `/api/conversations/archived` (a second listing
path with its own identity and `turn` code to keep in step); accepting `archived:false` on the
PATCH route (two routes for one meta line). *Reversed if:* the archive grows large enough that
reading every file per request hurts (then the store indexes, the route does not change).
**Dimensions.** *Data:* none new (`docs/donnees.md` already lists the archived meta line).
*Security:* the folder comes from the identity, as for every conversation route; the parameter
selects, it never widens to another user. *Tests:* a route test — archive one of two, the default
list has one, `?archived=only` has the other with `archived: true`; unarchive then `?archived=only`
is empty and the default list has both; another user's `?archived=only` is empty.

### AD-desarchiver-2 — Two shell tools, the conversation named by the id the first one returned

The agent gets `find_archived_conversations` and `unarchive_conversation`, two entries of the
`ShellToolsService` registry (the doctrine of DESIGN.md, « Shell tools »: one registry, every
surface generated, the introduction's tool table included). Both act on `ctx.userId`, the user of
the turn, never on a parameter.

- `find_archived_conversations`, one optional parameter `what`: words looked for in the titles,
  case- and accent-insensitive, every word must appear. It reads `list(ctx.userId, true)`, keeps
  the archived ones, most recent activity first, and answers at most 30 lines
  `<id> — "<title>" — last activity <YYYY-MM-DD>`, then `… and N more` when it cut. With nothing
  archived: « You have no archived conversation. » With `what` matching none: « No archived
  conversation's title matches "<what>"; N are archived — call again without `what` to see
  them. »
- `unarchive_conversation`, one parameter `id`. An id that is not a safe id or reads as nothing in
  the user's folder: `ShellToolError` « no conversation of yours has the id "<id>" ». A conversation
  not archived: the answer (not an error) « Conversation "<title>" is not archived; it is already
  in the list. » Otherwise `archive(ctx.userId, id, false)` and « Conversation "<title>" is back in
  the list. » The conversation of the turn itself is a target like any other.

The descriptions say what the tools are for (« the user archived a conversation by mistake and
asks to have it back »), and that `unarchive_conversation` takes an id returned by
`find_archived_conversations`. The web needs nothing new for the agent's gesture: the turn's end
already rereads the list (`pump` → `refreshConversations`), and the archived view, when shown,
rereads too (E-16, « E-16 — the archived conversations »).

This is the doctrine's first tool whose target is not the turn's conversation. The doctrine keeps
its point — the model never handles an ADDRESS: the user stays implicit, the folder is derived on
this side, and an id only resolves inside the user's own folder, so an id from elsewhere (another
user's, invented) is « no conversation of yours ». The id is meaning here, the way a folder path is
for `folder_settings`. DESIGN.md's paragraph « The target is implicit » gets one sentence saying
so. *Rejected:* `unarchive_conversation(title)` (titles are not unique — every untitled
conversation is « Conversation » — so the tool would have to guess or answer a list anyway; two
calls with the id are explicit); one tool `conversations(action, …)` (one entry doing three
things, against the registry's one-name-one-gesture); letting the agent edit the JSONL with its
file tools (the conversations live outside the workspace, and a hand edit is exactly what the
feature removes). *Reversed if:* an engine proves unable to chain the two calls on the bench's
real-engine run, then the first tool's answer is reworded, not the pair.
**Dimensions.** *Security:* per-user by construction (`ctx.userId`), checked by a test with two
users; ids pass `isSafeId` before any path is built. *Data:* the same meta line as the screen;
no compaction needed (one line). *i18n:* the tools answer the agent in English, like the other
shell tools; the agent speaks to the user in their language. *Tests:* `shell-tools.test.ts` — the
two specs are registered; find lists only archived ones, filters on `what` (accent-insensitive),
cuts at 30 with « and N more », says the two empty answers; unarchive brings one back (the store
reads it un-archived with its messages), answers « not archived » and the unknown-id error; a
second user's id is unknown to the first user's context; `introduction.test.ts` lists both tools.

## Decisions of adestia-chat-arret-attente

Three display defects of the chat, seen by Monsieur on 2026-12-17 on v0.107.1: nothing is lost on the
server (the desk keeps the held message and dispatches it as the next turn), the screen says the wrong
thing. Each decision below is the repair of one cause; the server's queue and the stop itself are
unchanged.

### AD-arret-1 — A turn stream says it is open before its first event

**Decision.** `streamJob` (`packages/server/src/routes/turns.ts`), shared by `POST /api/turn` and
`GET /api/turn/attach`, writes an SSE comment frame (`: open\n\n`) right after `writeHead`, before
replaying the job's log. The frame is not an event: it is not in `job.log`, the browser's `SseParser`
already drops a frame without `data:`, and the reducer never sees it.

**Why.** Measured: Node keeps the response head in memory until the first body write, so a job that has
emitted nothing yet answers `fetch` only at its first event. The chat lifts its working indicator when the
attach is answered (`consume` / `adopt`, `packages/web/src/chat/useConversations.ts`), so a chained turn
(the held message dispatched after the running one settled) and a conversation reopened on a turn that
has said nothing drew no indicator until the agent's first word or tool. Writing a body byte sends the
head and the byte at once, through a proxy too (`x-accel-buffering: no` is already set).

*Rejected:* `reply.raw.flushHeaders()` alone (sends the head without a body byte; a buffering proxy or a
compression layer may still hold it — a comment frame is what SSE servers send for exactly this);
lifting the indicator in the browser before the attach answers (it cannot know whether a turn follows:
the 204 "nothing running" answer is the same wait). *Reversed if:* the stream moves off SSE.

### AD-arret-2 — After a stopped result, an engine's error is the stop, not a failure

**Decision.** In the desk's turn loop (`TurnDesk` in `packages/server/src/turns.ts`, the loop over
`#events` that builds the `TurnOutcome`), once the driver has yielded a `result` whose `stopped` is
true, a later `error` event or a later throw from the driver is the engine winding down from the stop:
it is not emitted to the job (so neither the live stream nor a re-attach replays it) and it does not
become the outcome's `failure` (so the filed message carries `stopped` and no `error`). Before such a
result, and after a result that is not `stopped`, an error is handled exactly as today.

**Why.** Measured with the real Claude CLI against a fake API: stopped, the engine yields its result
(`error_during_execution`, `stopped: true`) and then the SDK throws « Claude Code returned an error
result… ». The desk filed that text as the turn's error (shown under « Turn interrupted. », defect 3), and
emitted it as a fatal `error` event; the browser then held a turn with an error, not running and with no
part — `isErrorOnly`, its sign of a refused message — and put back the messages from before the reread,
losing the held message and the interruption mark (defect 2). Repaired at the desk, it holds for every
engine and for a test driver that throws after its stopped result, which is how the tests reproduce it.

*Rejected:* swallowing the throw in `ClaudeCodeDriver` only (the next engine to do the same repeats the
defect, and a desk-level test cannot hold it); hiding the error under « Turn interrupted. » in the
browser only (the conversation file would keep a false error, and every later read of it — a
reload, another device — would show it). *Reversed if:* an engine reports, after a stopped result, an
error the user must see (none known: the stop was asked, and its result is already there).

### AD-arret-3 — A stopped turn is never taken for a refused message

**Decision.** `isErrorOnly` (`useConversations.ts`) is false for a turn whose state is `stopped`: a turn
the server reported as stopped has been filed, so `settleTurn` takes the reread conversation as it is —
the held message that became an ordinary message, the stopped answer with its mark. The refused-message
path (optimistic bubble kept, error line under it) is unchanged for every turn that was not stopped.

**Why.** Belt to AD-arret-2's braces, on the browser's side: the rule « an error and nothing written means
refused » was right only for turns that never reached the engine; a stop is the user's own act and its
result is always filed (`recordOutcome` writes a line even for an empty turn). A stream that still
carries an engine error after a stopped result (a server not yet repaired, a re-attach) must not erase
the thread. *Reversed if:* a refused turn could ever carry `stopped` (it cannot: a refusal is an HTTP
answer, before any engine event).

**Dimensions (AD-arret-1 to 3).** *Data:* no migration; a conversation filed before this repair keeps the
engine error it stored under its interruption mark (history is not rewritten). *Failure:* an engine error
before any result, or after a normal result, is still filed and shown as today; a stream lost before its
result is still `lost`. *Observability:* the dropped post-stop error is not shown; the server's own
logging of a turn is unchanged. *Security, i18n:* none; no new word (« Turn interrupted. » and the working
indicator already exist in `en` and `fr`). *Engines:* Codex and Copilot are not changed; AD-arret-2 applies
to them too if they ever error after a stopped result. *Tests:* a test driver that yields its stopped
result then throws (and one that yields an `error` event instead), held on a signal, never a count of
ticks; an attach answered before the job's first event.

### Tranche `adestia-bibliotheque-agent-compagnons` — AD-compagnons-1 to AD-compagnons-5

The second tranche builds P-26: an agent with its companions, the owner's rename when a name is taken, and members shared by two components (AD-45, AD-46, AD-54, AD-55 the rename route, AD-56 its tool). It stands on the first tranche's scan, landing, rewriting and lock (`adestia-bibliotheque-plugin`, AD-plugin-2 to AD-plugin-4) and changes none of them.

#### AD-compagnons-1 — Which files are an agent's companions
From the agent's file, the scan follows every **relative markdown link** (`[t](path)`, `[t](path#anchor)`, `![i](path)`; anchors and queries dropped; `http:`, `mailto:`, absolute and `${…}` paths ignored), resolved from the linking file's folder, **inside the catalogue**, never through a symlink (`lstat` on each step; a symlink is neither followed nor copied, it is a broken link). A reached `.md` is followed in turn (transitively, each file once); any other reached file is copied and not read; a link to a **folder** copies the folder (its files, recursively, symlinks excepted) and follows the `.md` files in it. A target that does not exist at the pin is a broken link (`brokenLinks`, AD-plugin-7), never invented. A component's companions are capped at **1 000 files and 50 MB**: beyond, the scan marks the component `too-large` and the import is refused (422 `{error: "too-large", files, bytes}`; E-41: « Ce composant atteint trop de fichiers (plus de 1 000 ou plus de 50 Mo) : il n'est pas importable. ») — a link to the repository root would otherwise copy the catalogue. An agent inside a plugin is served by the same walk: its companions are the plugin's shared files of AD-plugin-2.
*Rejected*: following links named in prose (« see steps/ »): only declared markdown links count, as for dependencies (AD-48).

#### AD-compagnons-2 — Where companions land, and which links are rewritten
Companions land at `<workspace>/.adestia/library/<catalogue>/<component>/<path relative to the catalogue root>`: the relative layout of the origin is kept, so a link **between two companions** stays valid untouched; AD-plugin-3 applies to every landed file as written there, which here means: the links of the agent file (landed in the agent zone) are rewritten, and a companion's link to the agent file itself (or to any member landed in a zone) is rewritten to that member's landed path; links between companions keep their text. On `copilot-cli` nothing lands under `.github/agents/` but the agent file itself (`<name>.agent.md`), so no companion is ever taken for an agent; on `claude-code` the agent is `.claude/agents/<name>.md`. On `codex-cli` the agent does not land (AD-53) and none of its companions is copied. Every companion has its lock entry (`member` = the agent, `kind: companion`).
**The proof is on the files** (owner, 2026-12-18: no real run, no engine credential in a pod): on `claude-code` and `copilot-cli`, every rewritten link of `guide` and of its companions leads to a file or folder that exists — under `.adestia/library/<catalogue>/guide/` for a companion (`steps/` included), the landed agent file for a companion's link to the agent —, the agent file sits in the agent zone the driver declares (its documentation cited in the driver, AD-49), and no companion is under an agent zone; on `codex-cli`, with `guide` and the plugin `outils-equipe` imported, the agent is not landed and its answer carries `codex-incompatible` (the screen's text « non compatible avec Codex »), none of its companions is copied, and the skill `resumer` lands under `.agents/skills`. Whether an engine then reads each step through the rewritten link is not run (AD-46 *Reversed if* stays for an owner's instance).

#### AD-compagnons-3 — The owner's rename
`POST /api/instructions/<path>/rename` `{name}` renames **one of the owner's files** (refused 409 `delivered` on a marked file, 404 on a missing one): an agent file keeps its zone and suffix (`<name>.md` on Claude, `<name>.agent.md` on Copilot) and its front-matter `name` is set to the new name when the file has one; a skill's **folder** is renamed and the `name` of its `SKILL.md` set likewise. The new name follows the rule of the creation sheet (`NamePrompt`, a slug); 409 `name-taken` when any file or folder already holds it, marked or not; nothing else is touched. Answer: `{path}` (the new path). `GET /api/instructions/<path>/mentions` lists the owner's own files (unmarked files of every instruction zone, `CLAUDE.md`/`AGENTS.md` included) that contain the name as a whole word, case-sensitive: `{mentions: [{path, line, excerpt}], total}` — one entry per **file** (its first line holding the name), the first 20 files by path, `total` the number of files — for the rename sheet to quote. They are **never rewritten**. A rule's rename (« Renommer votre règle ») comes with `adestia-bibliotheque-regles`.

#### AD-compagnons-4 — Members shared by two components
When an import would land a member `(kind, name)` that another import already landed, the **origin bytes** of the member's files are compared (before rewriting: the rewritten links differ by component folder). Equal: the import succeeds and does not write the member; its lock entries for it carry `heldBy: "<catalogue>/<kind>/<name>"` of the first (the **holder** of the landed file: in this section « holder » always means that component, never the person). Different: the import is refused, 409 `member-conflict` `{member: {kind, name}, holder}`, nothing written; E-41 shows « <holder> apporte déjà <n>, dans une autre version : retirez <holder> d'abord. » with **Importer** disabled. Removing the holder while another import still reaches the member does not delete the member's files: the oldest other import that already reaches it (by `importedAt`) becomes the holder and **re-lands the member from its own pin** in the same gesture (its links then lead to its own companions), and its lock entries lose `heldBy`; every other import's `heldBy` that named the removed holder is set to the new holder in the same store write. Removing a non-holder leaves the member untouched. Boot repairs a shared member from its holder's pin only.
Known **before** the import: `GET /api/library/catalogues/:id/components` gives each component, beside `nameTaken` (AD-plugin-7), `blocked` (type `LibraryBlocked` in `packages/schemas`): `{reason: "too-large"}` or `{reason: "member-conflict", member, holder}`, so E-41 shows the notice and disables **Importer** from the listing; the 409/422 of `PUT` is the same answer when the state changed in between.
*Rejected*: comparing landed bytes (two copies of one skill from two plugins would never be equal once rewritten).

#### AD-compagnons-5 — The agent's rename tool
`shell-tools.ts` gains `instruction_rename` (`path`, `name`) over the same service as the route; its answer carries the `mentions` so the agent can say which of the owner's files still name the old one. Under the posture `open`/`ask` like the others.

**The test catalogue** `packages/server/test/fixtures/library/agent-catalogue/`: `agents/guide.agent.md` (11 lines, `name: guide`, links to `../docs/guide-complet.md`, `../steps/`, `../templates/rapport.md`), `docs/guide-complet.md` linking `../tools/verifier.sh` and `../steps/01-lire.md`, `steps/01-lire.md` … `steps/04-rendre.md` each linking the next, `steps/04-rendre.md` also linking back to `../agents/guide.agent.md` (the companion's link to the agent, rewritten to the landed agent), `templates/rapport.md`, `tools/verifier.sh`; a second plugin `outils-communs` that carries a skill `resumer` byte-identical to the skill `resumer` of a plugin `outils-equipe`, a third `outils-encore` whose `resumer` is byte-identical too, and a fourth `outils-autres` whose `resumer` differs.
