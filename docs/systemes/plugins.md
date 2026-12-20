# Plugins — the extensions an instance runs, its catalogue and its skins

A plugin is a folder with an `adestia-plugin.json` that adds a screen, a block, a page layout, a
composer button, a server API, an MCP server or a skill; a skin is a folder with an
`adestia-skin.json` that dresses the shell. This page holds the plugins the product ships, the
catalogue of what an instance found, the Plugins settings page, skins as files, the `web` plugin
and the plugin entities. Stable identifiers: `B-n` needs, `P-n` journeys, `E-n` screens, `AD-n`
decisions.

## Index

| Page | Holds |
|---|---|
| `docs/systemes/plugins/extensions.md` | the extension system contract: manifest, loading, secrets, MCP access, folder ownership, sources, page types, skins |
| `docs/systemes/plugins/ecrans.md` | E-20, E-22 to E-31 and E-37: inventory, roles, states, the rules the plugin screens share, E-37 in detail |

| ADR | Decision |
|---|---|
| `docs/adr/0301-ad-8-plugin-helpers-stay-copied.md` | AD-8: a plugin's JavaScript helpers stay copies; the shell is read by CSS class and token name |
| `docs/adr/0302-ad-14-plugin-tokens-sheet-words-lint.md` | AD-14: tokens by name, a copied sheet, one word table per plugin, a lint and a CSS test |
| `docs/adr/0303-ad-24-plugins-sheets-words-drawing-marks.md` | AD-24 (plugins): message sheets, whole-sentence words, drawing rules and chrome marks |
| `docs/adr/0304-ad-etat-projet-1-project-blocks-belong-to-project-management.md` | AD-etat-projet-1: `progress`, `milestones` and `risks` belong to `project-management` |
| `docs/adr/0305-ad-plugins-1-own-route-and-writer.md` | AD-plugins-1: plugins have their own route and writer; the settings catalogue stays scalar |
| `docs/adr/0306-ad-plugins-2-payload-found-loaded-wanted.md` | AD-plugins-2: the payload says what is found, loaded and wanted |
| `docs/adr/0307-ad-plugins-3-applying-is-the-restart-that-exists.md` | AD-plugins-3: applying is the restart that exists |
| `docs/adr/0308-ad-web-1-filtering-relay-in-front-of-playwright-mcp.md` | AD-web-1: a filtering relay in front of `@playwright/mcp` withholds three tools |
| `docs/adr/0309-ad-web-2-dependencies-pinned-and-installed-by-the-image.md` | AD-web-2: dependencies pinned in the plugin, installed by the image |
| `docs/adr/0310-ad-web-3-image-carries-the-browser.md` | AD-web-3: the image carries the browser, on both architectures |
| `docs/adr/0311-ad-web-4-identity-one-header-derived-at-boot.md` | AD-web-4: one header, derived at boot, nothing else |
| `docs/adr/0312-ad-web-5-browser-belongs-to-the-turn.md` | AD-web-5: the browser belongs to the turn that asked for it |
| `docs/adr/0313-ad-web-6-no-sandbox-only-if-measured.md` | AD-web-6: `--no-sandbox` only if measured necessary |
| `docs/adr/0314-ad-web-7-output-goes-to-a-dotted-folder.md` | AD-web-7: output goes to a dotted, bounded folder of the workspace |
| `docs/adr/0315-ad-web-8-skill-says-when-not-how.md` | AD-web-8: the skill says when, not how |
| `docs/adr/0316-ad-planif-1-switch-writes-through-the-core.md` | AD-planif-1: the E-23 switch writes through the core |

The decision AD-zombies-1 (the container's init that reaps the browser's orphans) is indexed in
`docs/systemes/instance.md`.

## Needs

- **B-34** — The core and every enabled plugin **declare** what they let the user create, the
  plugin in its manifest like its templates (AD-36); an enabled plugin's creations appear in the
  same places without any change to the core, and a disabled plugin offers none. A line creates the
  page itself (a folder or a page from a template), never a request to the agent. A plugin with no
  useful template adds nothing to the list (the table of creations below). *(P-21)*
- **B-plugins-1** — The owner opens a **Plugins** page in the settings and sees every plugin the
  instance found, wherever it lives (the plugins folder, which holds those the image ships, or a
  source repository of `extensions.sources`): its name, its kind (app, feature, tool, or core), its
  one-line description, where it was found, whether it is **active**, and, for a plugin the instance
  refused, **why**. A plugin present but not turned on is listed as such; nothing found is left out.
  The settings mosaic carries a **Plugins** tile saying how many are active among those found. Skins
  and the plugin count a skin shows are out of scope. *(P-plugins-1)*
- **B-plugins-2** — From that page the owner turns a plugin on or off without opening
  `adestia.config.yaml`. The change is written into that file (the list of its kind: `apps`,
  `features` or `tools`), as the Configuration page writes it, comments kept; the page says what
  was written and that it **applies after a restart**, and shows the plugin's state as "Active after
  restart" or "Off after restart" until then. Core plugins are always active and show an inert,
  locked-on switch; a refused plugin has none. Turning it back before restarting returns it to its
  loaded state. *(P-plugins-1)*
- **B-plugins-3** — The page applies the change through the existing restart (P-10): the restart
  bar, refused while turns are running with their count, **Restart anyway** to force, then "Coming
  back…". After it, an app turned on shows its tile and route; one turned off has none. Nothing is
  reloaded in place. *(P-plugins-1, P-10)*
- **B-plugins-4** — The page changes nothing it should not: it can only turn on or off a plugin
  this instance found, never add a name the instance does not know, a source or a repository, and
  never touches another key of the file. When the file cannot be written (a read-only mount) the
  page still lists everything and says why the switches are inert, as the Configuration page does;
  an instance started without a config file has no such page content, and the page says it does
  not expose its configuration. *(P-plugins-1)*

The needs the whole product holds (B-1, B-6 to B-10, B-13, B-15, B-16) bind every journey below.
B-9 gives the plugin screens the shell's tokens, the shared sheet and named backs; B-8 gives them
`en` and `fr`: `docs/systemes/plugins/ecrans.md`.

## The plugins the product ships

| Plugin | Kind | What it adds | Screen |
|---|---|---|---|
| `todo` | app | tasks as pages (`type: tache`, `liste`, `todo-config`); the `:::checklist` block; a *Task list* creation | E-22 |
| `planif` | app | the scheduled notes, their clock state, a switch per note; tile "Schedules" | E-23 |
| `journal` | app | a folder as a journal, each page an entry (`type: journal`, `entree`); a *Journal* creation | E-24 |
| `atelier` | app | cutting diagrams, piece views and a bench mode from a `workbook.json`; no tile | E-25 |
| `voyages` | app | a per-day timeline and a tray of suggestions from a `voyage.json`; secret `GOOGLE_MAPS_API_KEY` | E-26 |
| `listening-post` | app | a queue fed by followed sources and dropped links, transcripts with `yt-dlp`, a search (`type: ecoute`) | E-27 |
| `parcours` | feature | the `:::parcours` block: a `.parcours.json` as a map with markers, an elevation profile and a walking mode; builds its GPX on demand | E-28 |
| `meals` | feature | a page `type: meals` drawn as a day-by-day strip with a tray; the agent writes through the plugin's `meals` MCP server, guarded by a revision | E-29 |
| `scan` | feature | a composer button that opens a camera overlay and drops the codes it reads into the composer | E-30 |
| `project-management` | feature | `:::timeline`, `:::subproject`, `:::progress`, `:::milestones`, `:::risks`; the *Project status* template | E-31 |
| `web` | tool | a headless browser on demand for the agent (below) | none |

`plugins/test` is a fixture for the plugin tests, not a shipped plugin. Many plugin buttons send a
prompt to the agent (`api.ask`) instead of writing anything themselves.

## Journeys

### P-11 — Use a plugin

A user works in an app or meets a feature plugin the owner turned on.

1. The owner names plugins in `extensions.apps` and `extensions.features`. Each active app with a
   `tile` shows a tile on E-2 and opens at `#/<route>` (default `#/<id>`), with a **Home** control
   (Accueil in French, chevron-left) above the plugin's view. A plugin that crashes takes down only
   its own panel (`PluginBoundary`), which says why in its place.
2. **todo** (E-22): tasks are pages (`type: tache`), and lists are curated (`liste`) or dynamic.
   Ticking a task writes its `done:`. Opening a task shows the task sheet (`sheet.js`), whose note
   is the shell's own page editor. The `:::checklist` block lets any page carry tasks.
3. **planif** (E-23): see P-12. **journal** (E-24): a folder is a journal and each page in it an
   entry; the history reads on one screen and each entry is edited in place. **atelier** (E-25, no
   tile, reached at `#/atelier/<path>` or from a path it claims): draws the cutting diagram from a
   project's `workbook.json`, with a bench mode; resetting the layout asks first in the plugin's
   sheet (*Cancel* is focused; Escape cancels); ticking a step or moving a band writes
   `workbook-state.json` or `workbook-layout.json` beside the workbook, through the plugin's API.
4. **voyages** (E-26): a per-day timeline and suggestions from a trip's `voyage.json`; a gesture the
   server refuses, or that fails, is said in the plugin's sheet (one *Close*) and the board repaints
   when it closes; confirming, moving or dismissing a card writes `voyage-state.json` beside the
   trip, through the plugin's API. **listening-post** (E-27, folder `veille`): a queue fed by feeds
   and pasted links (dropping a link, dismissing or restoring a candidate writes
   `<dataDir>/listening-post/queue.json`), transcripts with `yt-dlp`, and a search; its ✦ buttons
   ask the agent.
5. **parcours** is a feature, not an app: the `:::parcours` block draws a `.parcours.json` as a map
   with markers, an elevation profile and a walking mode (E-28).
6. **meals** draws a page with `type: meals` as a day-by-day strip with a tray to drag from (E-29).
   The agent writes through the plugin's `meals` MCP server, guarded by a revision.
7. **scan** adds a button to the composer that opens a camera overlay (E-30) and drops the codes it
   reads into the composer.
8. **project-management** adds the `:::timeline` block (phases and milestones on a time axis) and
   the `:::subproject` block (sub-projects with their `project-status`), then `:::progress`,
   `:::milestones` and `:::risks` (E-31).
9. Dani keeps the household's meals and trips in Adestia. She opens a dish on the meals strip
   (E-29), reads it in a sheet and presses Escape: the sheet closes and the card has the focus. She
   opens a task in the todo app, reads its note, and takes the back that says « Todo » to the list;
   in the atelier she enters the bench mode and leaves it by « Leave the bench mode ». Her instance
   speaks French: every word she reads in these plugins is French and says *vous*, and the same page
   on an English instance is English throughout; under each of the four skins the sheet and the
   backs keep their shape. Every back names where it leads, every sheet closes by Escape, its scrim
   or an icon button named « Close » / « Fermer », and the focus goes back to what opened it (on a
   phone, where the composer's fold has removed the scan button, to the composer's field). The
   shell's own `‹ Back` above the plugin says it leads Home, in the instance's language.
   **Failure paths.** With the network lost while she ticks a task, the plugin shows its own error
   state and the tick is not recorded; the camera denied in the scan overlay (E-30) is said in the
   composer; the listening post (E-27) opened while its queue file changed under it shows its
   conflict state; the walking HUD (E-28) leaves by its exit button, « Leave walking mode » /
   « Quitter le mode balade » (or Escape), and the map is where she was; a `:::timeline` with no
   dated sub-page (E-31) says what the block needs; a slow link or failed fetch on the atelier or the
   parcours map shows the loading row, then the failure block with **Retry** (P-16 step 3).
10. An address whose app is not active (a bookmark, a plugin turned off) matches no loaded plugin
    and falls through to Home (E-2). E-20 (the shared empty state with plug, "That app is not
    active on this instance.", and **Home**) shows when a matched, loaded plugin has no view, for
    example because its view module failed to import; E-19 lists that refusal under "Extensions
    refused".

Needs: B-1, B-6, B-7, B-8, B-9, B-10, B-13, B-15, B-16

### P-12 — Schedule unattended turns

The owner has the agent act on a schedule, with nobody watching.

1. The owner sets `schedule.enabled: true` in `adestia.config.yaml`; it is off by default.
2. A note in `workspace/planif/` (the folder is hard-coded: the plugin ignores the `workspace.planif`
   key) holds the schedule; its body is the prompt. No screen creates one or edits its text: the
   owner writes it in the workspace by hand, or asks the agent to write it (skill `schedule-author`);
   E-23 reads the notes and flips only their `enabled:` line. Its frontmatter carries either
   `every:` (`30m`, `2h`, `1d`, at least 15 min) or `at:` (fixed local times), and `enabled:`.
3. The clock (`clock.ts`, `schedule.ts`) runs each note when it is due, as an unattended turn framed
   as scheduled. An occurrence missed by more than 5 minutes is lost, never replayed. Under
   `permissions: ask`, any question the engine asks is refused straight away.
4. A note with `until: YYYY-MM-DD` is a mission. The agent writes `done:` when the goal is met, and
   the note stops. Past the deadline the product stamps `expired:` and runs one last turn to
   escalate, even if the instance was down at the time.
5. The user opens the **planif** app (E-23, tile "Schedules"). It lists the notes with their next
   and last runs, invalid ones with their problem, and says when the clock is off. Each note that is
   not closed (`done:`, `expired:`) carries a **switch** that activates or suspends it: it rewrites
   only the `enabled:` line of the note's frontmatter (added when missing) through
   `POST /api/schedule/notes/<id>/enabled` (AD-planif-1), the screen waits for the answer, then
   reads the list again and shows the stored state, and the note's body and other fields stay
   byte-identical, `\r\n` included. A note that is gone, or changed after the screen read it, is not
   overwritten: the screen says so, above the list when the row leaves with the reread, and reads the
   list again. Any signed-in person may flip it, as any signed-in person may tick a todo. Creating a
   note or changing its text or cadence stays with the agent (the « ask » button) or the owner's
   hand. A suspended note is never started by the clock, whatever the cadence.
6. E-23 has no back of its own beside the shell's, and no window: its words are in both languages,
   except the sentences the server gives for a note's problem, which stay English. The switch is
   the one thing this screen writes; the rule that a mission may only write its own `done:` is a
   convention of the `schedule-author` skill that no code enforces.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-plugins-1 — See the instance's plugins and turn them on or off

The owner wants to know what the instance found and to change what is on, without a text editor.

1. From E-9 (Settings) the owner opens the **Plugins** tile: `#/settings/plugins` (E-37). The page
   lists every plugin the instance found, grouped **Active**, **Found, not active** and
   **Refused**; each row says name, kind, description, where it was found and, when it has one, a
   problem that does not stop it (a declared secret the instance lacks).
2. The owner flips the switch of a plugin. The page writes the matching list of
   `adestia.config.yaml` (`apps`, `features` or `tools`) through the same round trip as E-14, then
   the row says "Active after restart" (or "Off after restart"), and a restart bar shows at the foot
   of the page.
3. The owner flips a second plugin the other way. Each flip is its own write; flipping one back
   removes its mark, and the bar disappears when the file and the running instance agree again.
4. The owner presses **Restart now**: as E-14 (P-10 steps 5 and 6), refused with the number of
   running turns, **Restart anyway** to force, "Coming back…" until the instance answers.
5. The instance is back: the app turned on has its tile on E-2 and its route; the one turned off
   has neither; on E-37 their rows moved groups, no mark left.
6. A refused plugin, or the copy of a plugin another folder already provides, is listed with its
   reason and no switch: its fault is in its files, which the owner reads there.

Needs: B-plugins-1, B-plugins-2, B-plugins-3, B-plugins-4

## The catalogue and the plugin settings

The catalogue is what discovery finds: the plugins root (`extensions.pluginsDir`, default
`./plugins`, `ADESTIA_PLUGINS_DIR`; the image ships `/app/plugins`) and each source of
`extensions.sources`. `GET /api/plugins` serves it with `loaded` (what runs), `wanted` (what the
file names) and `problems` (AD-plugins-2); `PUT /api/plugins/:id` changes one entry of one list
(AD-plugins-1). The browser changes nothing else about extensions: `extensions.sources`,
`driver.command` and the secrets are edited from the machine. A change applies after a restart
(AD-plugins-3). E-37 draws it: `docs/systemes/plugins/ecrans.md`.

Plugin problems show on E-19: a plugin or skin refused, an unreachable source, a missing secret
(degraded), a stray `app:`.

## Skins as files

A skin is a folder with `adestia-skin.json` (styles, module, icon, scheme, web manifest fragment) in
a skins root (`extensions.skinsDir`, default `./skins`, `ADESTIA_SKINS_DIR`; the image ships
`/app/skins`): `alfred`, `dobby`, `nestor`, `skippy`, and `default` when none is chosen. One skin is
active, named by `extensions.skin`. A skin is read-only to the product and never changes a plugin's
words. A refused skin is logged, not shown. The contract is in `docs/systemes/plugins/extensions.md`.

## The `web` plugin

`web` (kind `tool`, `extensions.tools: [web]`) lets the agent read a page that plain fetching is
refused: a headless Chrome launched on demand in the agent's pod, driven through a pinned
`@playwright/mcp`. It has no screen, no page, no route and no stored data: it is an MCP server
(`mcp/relais.mjs`), a skill (`skills/web/SKILL.md`) and an image layer.

- A filtering relay withholds `browser_run_code_unsafe`, `browser_evaluate` and
  `browser_file_upload` on every engine (AD-web-1).
- The dependencies are pinned in the plugin and installed by the image; the image carries the
  browser, built or not by `WEB_BROWSER` (AD-web-2, AD-web-3).
- One derived user-agent header; no stealth, no proxy, no captcha solving (AD-web-4).
- A browser belongs to the turn that asked for it and closes after 60 s idle (AD-web-5); the
  sandbox is on unless a measurement says it cannot start (AD-web-6, not yet measured).
- Output goes to `<workspace>/.adestia-web/`, bounded to 20 MiB (AD-web-7); the skill says when to
  use the browser (AD-web-8). A relay that cannot start shows on the plugin's MCP health on E-10.
- Out of scope: a search engine, signing in to accounts, persistent cookies, a browser shared
  across the cluster.

## Entities and files

- **Plugin and its data** — a folder with `adestia-plugin.json` in a plugins root or a source;
  active per `extensions.apps|features|tools`. Its API is mounted under `/api/plugin/<id>/` and
  receives `workspaceRoot`, `dataDir`, `pages` (a `PagesService`), `scheduleEnabled`, only the
  secrets it declared and, if it declares `mcpAccess` names, a `mcpAccess(request, server)` closed
  on those names. It runs in the server process and also sees the absolute `dataDir` and
  `workspaceRoot`: declaring a secret or an MCP server protects against a mistake, not a malicious
  plugin. Its data lives in pages (most plugins, through `PagesService`) or in
  `<dataDir>/<plugin id>/` (`listening-post`: `queue.json`); atelier and voyages keep the state of
  their screens' gestures beside the file they draw.
- **Skin** — see Skins as files. Read-only.
- **Schedule note and mission** — a markdown file in `<workspace>/planif/` whose body is the prompt
  of an unattended turn; frontmatter `every:` or `at:`, `enabled:`, `until:`, and the closing
  `done:` or `expired:`. Read by the clock (`schedule.enabled`) and the planif plugin (E-23). The
  product writes only `expired: YYYY-MM-DD` and, from E-23's switch, `enabled: true|false`
  (`stampField`, guarded by the note's revision). The plugin reads `<workspace>/planif` as a fixed
  folder, while the switch's route and the clock read `workspace.planif`.

| File | Format | Written by | Read by | When |
|---|---|---|---|---|
| `D/extensions/<sourceName(repo)>/` | shallow git clone at `ref`; name derived from the whole URL | `fetchSources` | plugin and skin discovery | every boot; a failed fetch keeps the cached copy |
| `D/<plugin id>/…` | plugin-owned; among the bundled plugins only `listening-post/queue.json` = `{"version":1,"dropped":{},"dismissed":{}}`, 1-space, no final newline, atomic | the plugin's API (`lib/store.mjs`) | the plugin | a link dropped, a candidate dismissed or restored on E-27 |
| `D/schedule-state.json` | `{"lastRun":{"<note id>": <epoch ms>}}`, 2-space, no final newline | `writeState` (`Clock`) | `Clock`, planif plugin (E-23) | when a note is first seen, runs, or is reported missed |
| `W/planif/<id>.md` | schedule note, frontmatter read line by line as strings | the owner by hand, the agent; the product writes `expired:` and `enabled:` only | `Clock`, planif plugin | the expiry stamp before the final turn; the switch on a click |
| `S/**/assets/workbook.json` | atelier workbook (contract: plugin skill `workbook-json`); found under any `assets/` | the agent (its file tools, or the atelier MCP server `mcp/serveur.mjs`); never the screen | atelier API, E-25 | when the agent is asked |
| `S/**/assets/workbook-state.json`, `workbook-layout.json` | `{"fait":{"<step key>":"<ISO time>"}}` and `{"poses":{…},"bandes":{…}}`; 2-space indent, no final newline | atelier API (`POST /state`, `POST /layout`, through `PagesService.write`) | atelier API, E-25 | a step ticked or a band moved |
| `S/**/assets/voyage.json` | trip, JSON (contract: plugin skill `voyage-json`) | the agent; the plugin never writes it | voyages API, E-26 | when the agent is asked |
| `S/**/assets/voyage-state.json` | `{"items":{"<item id>":{…gesture, "ts":"<ISO time>"}}}`; 1-space indent, no final newline | voyages API (`POST /state`, through `PagesService.write`) | voyages API, E-26 | a card confirmed, moved or dismissed |
| `S/**/assets/<name>.parcours.json` | walk, JSON (contract: plugin skill `parcours-json`): `reperes[]` written by the agent, the `trace` block by a router the agent runs; the GPX is built on each download by `GET /api/plugin/parcours/gpx` | the agent | parcours API, E-28 | when the agent is asked |
| `S/**/assets/veille.json`, `veille/assets/<slug>.transcript.txt` | listening-post sources (JSON, contract: plugin skill `veille-json`); transcripts, one `[hh:mm:ss] text` per line | the agent (sources by hand; transcripts through `tools/listening-post.mjs transcris`) | listening-post API, E-27 | when the agent is asked |
| `W/.adestia-web/` | the `web` plugin's output, at most 20 MiB, oldest evicted | the relay | the agent's file tools | a browser call |

`D` is the data directory, `W` the workspace, `S` a pages store.

### Creations of the official plugins (B-34)

A plugin gets a creation only if a person can usefully make its page by hand from a template; the
template is a file of its `templates/` folder, listed in the manifest's `templates` and, with
`creations`, shown by the **+** button (E-38) and by E-36. Each ships with a picture (`image`, a
160 × 72 SVG) and an icon of the closed list. Turning a plugin off removes its line from the **+**
and its card from E-36.

| Plugin | Creation | Why |
|---|---|---|
| `project-management` | **Project status** (`templates/project-status.md`, icon `chart-column`) | shown by the **+** button from the home too |
| `journal` | **Journal** (`templates/journal.md`, `type: journal`, icon `book-open`) | created in the chosen folder (E-36's Folder field), the cover page `<folder>/<slug>.md` is the page *beside* the folder `<folder>/<slug>`, which the plugin reads as that folder's journal (`journalFolder`, `plugins/journal/web/model.js`); no folder is made at creation, the first entry made in the journal's screen creates it |
| `todo` | **Liste de tâches** / *Task list* (`templates/task-list.md`, icon `check`; no `type`) | a page whose body holds the plugin's `:::checklist` block, which files a new task in the folder of the page that carries it |
| `meals` | none | a `meals` page is a period whose frontmatter fixes dates, sections and a data file: not written by hand |
| `voyages` | none | a trip is a `voyage.json` in a page's assets, read by the plugin |
| `parcours` | none | a route is a `.parcours.json` assembled from a GPX, made by a tool |
| `atelier` | none | pieces and cuts come from a `workbook.json` of the workshop |
| `listening-post` | none | its queue is fed by followed sources and dropped links |
| `planif` | none | a schedule note is made when the agent sets a turn to run on its own |
| `scan` | none | a reader in the composer: it makes no page |
| `web` | none | a headless-browser tool for the agent: it makes no page |

Related pages: the templates and creations contract (AD-36, AD-37) is in
`docs/systemes/pages.md`; the instance side of installing plugins and sources is in
`docs/systemes/instance.md`.
