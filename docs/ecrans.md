# Adestia — screens

> Product documentation. On `epic/adestia-qualite`, the inventory the epic's tranches work
> from: the screens as they are at v0.88.0, their states, and the incoherences the epic
> removes. On `main`, exactly what is built. Stable identifiers, never renumbered: `E-n`
> (screens), `Q-n` (incoherences; a closed one stays listed as closed), `P-n` and `B-n`
> (journeys and needs, `docs/parcours.md`).
>
> The night agents who make screens coherent and the visual reviewers check each screen
> against this file. Components, classes and routes are named so they can be searched.
>
> Where this file says an earlier epic (`adestia-qualite`, `adestia-correctifs`) "builds no new state" or keeps a state "a recommendation" (loading, error, offline), `adestia-ajouts` builds it: "Target states of `adestia-ajouts`" below is the rule, and the tranche that builds each state moves its row into the "as built" tables and empties the "Lacks" cell.
> The "Lacks" column of States is an observation, not a target. For `adestia-qualite`, the
> epic builds no new
> state, except a loading state where a screen shows a wrong state while it loads today
> (E-2, E-14) — coherence, not behaviour (`B-1`). Every `Q-n` is either closed by its tranche
> or written "kept: <reason>". Charter, pages, chat and plugins are built:
> the inventory and outcome paragraphs below describe their current screens.
> The plugins' rows of the "Lacks" column (E-23, E-25, E-26, E-28, E-30, E-31) state the behaviour the
> `adestia-correctifs-plugins` feature delivers; until it is built, the tester reads them as the target.
> The numbered audit descriptions at the end are historical input, not open work.

## Format

- **Web, desktop.** One React shell (`App.tsx`): the chat rail on the left, a resizable
  gutter (`useSplit.ts`, width kept in the browser), the canvas on the right.
- **Phone.** At `--breakpoint-mobile` (820px, `tokens.css`, read by `useMobile.ts`) and
  below, the shell folds into a track of two full-width screens, **chat** and **canvas**
  (`mobile.css`, `.adestia-shell[data-screen]`). The reader moves between them by a swipe
  that follows the finger (`useSwipe.ts`), by the header buttons (`panel-right-open` icon, "Open apps", in the
  chat header, `Chat` in the canvas header), or by the edge handles (`.adestia-edge`,
  `data-side="right"` from the chat, `"left"` from the canvas). On a phone the tab strip is
  not drawn; the conversation list is the navigation. Touch screens get a 16px floor on
  fields (`tokens.css`, `pointer: coarse`) so iOS does not zoom.
- **PWA.** A web manifest per skin (`skins/*/web.manifest`) and a service worker
  (`sw/sw.ts`, rule in `sw/policy.ts`): network-first for the document and mutable files,
  cache-first for content-addressed `/assets/*`, `/api/`, `/auth/` and `/mcp` never
  touched. Offline, the cached shell opens; there is no offline screen of its own (E-21); once the shell is open, the offline banner (E-32) says when the server does not answer.
- **Themes and skins.** Light, dark, or system (`useTheme.ts`, chosen in E-15); four skins
  (`skins/alfred`, `dobby`, `nestor`, `skippy`) redefine tokens and may fill slots
  (hero, console band, crest, send icon, busy indicator, placeholder) through `SkinSlot.tsx`.

## Navigation

**Layout.** `.adestia-shell` = `.adestia-chat` (E-16) + `.adestia-gutter` +
`.adestia-canvas`. The canvas has an optional skin console band (`.adestia-console-host`),
a header (`.adestia-canvas__header`: on a phone `Chat`; the breadcrumb; the driver label
`.adestia-canvas__driver`, hidden on a phone; the cog E-15), and a body
(`.adestia-canvas__body`) that starts with the problems band (E-19) and then shows one
screen.

**Breadcrumb.** `nav.adestia-crumbs`: `Home`, then the trail computed by `trail.ts`
(`trailOf`) from settings, the open app and what its view published through `api.trail`,
the page or the section. A page at the root of the workspace has no folder crumb: Home, then its title (a missing or very long title is unchanged by this repair). Every crumb but the last is a button; a folder crumb resolves
through `folderRoute` (a folder an app absorbs opens that app). The same trail is sent with
each message as "where the reader is" (`screenView`).

**Hash routes** (`useRoute.ts`; the URL is the whole navigation state):

| Route | Screen |
|---|---|
| `#/` or empty | E-2 Home |
| `#/section/<folder>` | E-3 Section; replaced by the owning app's route when a plugin absorbs the folder or the folder declares `app:`, else by the replacement page (E-4) when `.folder.md` sets `page` and the file exists |
| `#/section/<folder>?classic` | E-3 Section whatever the setting: the target of the **Folder** link (E-39) |
| `#/page/<path>[?store=<id>]` | E-4 Page (an address naming a folder and no page opens the folder route instead: no page stands for its folder, `adestia-dossiers`) (E-7 when `type: collection`, E-29 when `type: meals`, a plugin layout for other claimed types); E-8 when the server refuses |
| `#/settings` | E-9 Settings mosaic |
| `#/settings/mcp[/<server>]` | E-10 MCP servers |
| `#/settings/instructions[/<path>]` | E-11 Instructions, sorted by origin (E-12 is removed) |
| `#/settings/components/<catalogue>/<kind>/<name>` | E-40 Component page (E-41 Import and E-42 Catalogues open over E-11) (`adestia-bibliotheque`) |
| `#/settings/delegations[/<conversation>]` | E-13 Delegations |
| `#/settings/config` | E-14 Configuration |
| `#/settings/plugins` | E-37 Plugins |
| `#/settings/<anything else>` | replaced by `#/settings` |
| `#/instructions` (old) | replaced by `#/settings/instructions` |
| `#/todo…` | E-22 Todo (no declared route: answers on `/<id>`) |
| `#/planif` | E-23 Planif (same) |
| `#/journal…` | E-24 Journal |
| `#/atelier…` | E-25 Atelier |
| `#/voyages…` | E-26 Voyages |
| `#/listening-post…` | E-27 Listening post |
| `#/parcours/<path>` | E-28 Parcours map |
| any other route matching an inactive plugin | E-20 Inactive app (only when a plugin is loaded without a view; an unknown route falls through to Home) |

**Dispatch order** (`App.tsx` gates, then `Canvas.tsx`), first match wins: gates (E-1: refused, sign-in, fatal,
loading) → plugin app (`openApp`, longest route first) → settings (`settingsPage`) → page
(`page`) → missing page (`pageProblem`) → section → home.

**Plugin apps.** A plugin of kind `app` (or a feature with a `view`) declares a component
and a route; the shell mounts it inside `PluginBoundary` (a throw takes down the panel, not
the shell) and hands it `pages` and `stores`. Above the view the shell draws a `Home`
(`.adestia-switch`) that always goes **home** (`closeApp = goHome`), not one step up.
Settings draws its own back, which goes **one level up** (item → page → mosaic → home) and
is labelled with the destination. Plugins with sub-screens add their own back (E-22, E-24).

## Inventory

| E-n | Name | Route or where it opens | Component file(s) | What it is for | Journeys |
|---|---|---|---|---|---|
| E-1 | Gates | instead of the shell, before `/api/instance` answers or when it refuses | `app/Gates.tsx` (`RefusedGate`, `SignInGate`, `FatalGate`, `LoadingGate`), `useInstance.ts` | Say why the shell is not there: loading, sign in (OIDC 401), not allowed (an OIDC account in no allowed group, shown with its name), could not start | P-1 |
| E-2 | Home | `#/` | `app/Home.tsx`, `CreateEntry.tsx`, `Brief.tsx`, `Domains.tsx`, `Tile.tsx`, `useReorder.ts`, `SkinSlot.tsx` (hero), `styles/home.css`, `tiles.css` | Greeting and "ask" button (focuses the composer), the agent's brief (« À la une »), the Domains mosaic (plugin tiles, folder tiles dressed by the `folderSettings` of the index (`adestia-dossiers`), the Settings tile), Arrange mode | P-4, P-11 |
| E-3 | Section | `#/section/<folder>` | `app/Section.tsx`, `CreateEntry.tsx`, `sections.ts`, `styles/home.css` | A folder: header (with **Folder settings**, E-39), stores, sub-rooms (`Inside`), searchable and facetable page cards, the **Attachments** brick (B-38; `app/FolderAttachments.tsx`, reusing `Attachments.tsx`), `Finished` archive; opens a replacement page instead when the folder's settings name one (B-40); the header's wrapping and folding rule is `B-entete-1` (below) | P-4, P-22, P-23 |
| E-4 | Page (reader and editor) | `#/page/<path>` | `editor/Editor.tsx`, `useAutosave.ts`, `SaveStatus.tsx`, `Reader.tsx`, `reader/`, `milkdown.ts`, `toolbar.ts`, `slash.ts`, `blockview.tsx`, `frontmatterview.tsx`, `Attachments.tsx`, `usePage.ts`, `styles/editor.css`, `reader.css`, `crepe.css` | Read a page (rendered blocks, wikilinks, attachments strip); a **Folder** link to the classic E-3 when the page is its folder's replacement page (`adestia-dossiers`, B-40); the `pencil` control opens the Milkdown editor with toolbar, slash menu, block bars; autosave; `Done` | P-5, P-6, P-23 |
| E-5 | Page properties popover | `settings` on the frontmatter strip in the editor | `editor/PageSettings.tsx`, `pageform.ts`, `frontmatterview.tsx` | Edit frontmatter as a form drawn from declared fields | P-6 |
| E-6 | Block settings popover | `settings` on a block bar in the editor | `editor/BlockSettings.tsx`, `blockview.tsx` | Edit a `:::block`'s attributes, title, icon, frame, width; remove stray attributes | P-6 |
| E-7 | Collection page | a page with `type: collection` | `app/Collection.tsx` (`CollectionLayout`, `CollectionShell`), `collections.ts`, `styles/collection.css` | A page listing its members as cards with facets, an `Ask for a new page` button, `Everything here is finished.` | P-5 |
| E-8 | Missing page | `#/page/<path>` refused (404, 401/403, other) | `app/MissingPage.tsx`, `styles/missing-page.css` | Name the address, say which refusal, link to the folder above (to Home for a page at the root, which has none) | P-5 |
| E-9 | Settings mosaic | `#/settings` | `app/Preferences.tsx`, `Tile.tsx` | Four tiles: MCP servers, Instructions, Configuration, Delegations, with counts; a fifth, Plugins, with "N active of M found" (`adestia-plugins-reglages`); the Instructions tile counts imported components and updates (`adestia-bibliotheque`) | P-8, P-9, P-10, P-13, P-plugins-1, P-25 |
| E-10 | MCP servers (a server authorised from a component carries « from <component> » linking to E-40, `adestia-bibliotheque`) | `#/settings/mcp[/<name>]` | `app/McpServers.tsx`, `Settings.tsx` (`useMcpServers`), `styles/settings.css` | List servers with health; open one: state, per-person OAuth connect, JSON declaration editor, Save, Remove (opens E-33), add; loading and fetch-failed with Retry (`adestia-ajouts-mcp`) | P-8 |
| E-11 | Instructions | `#/settings/instructions[/<path>]` | `app/Instructions.tsx`, `app/instructions/`, `styles/tiles.css` | Redone by `adestia-bibliotheque`: **Les vôtres**, **Importés** (components with state pills and dependency trees), **Fournies par Adestia**; **Importer**, the **⋯** menu; open one of yours in a textarea, Save | P-9, P-25 to P-28 |
| E-12 | Catalogue pop-in | `Catalogues` button in E-11 | `app/CataloguePopin.tsx` (`.adestia-sheet`) | Add a git repository of instructions, list its items, import, Refresh; **removed** (`adestia-bibliotheque-plugin`), replaced by E-11 (redone), E-41 and E-42 | P-9 |
| E-13 | Delegations | `#/settings/delegations[/<id>]` | `app/Delegations.tsx` | Tasks other agents delegated, grouped by caller, with state chips; open one | P-13 |
| E-14 | Configuration and restart | `#/settings/config` | `app/Configuration.tsx`, `styles/settings-pages.css` | Form of `adestia.config.yaml` from the settings catalogue; read-only notice; Save/Discard; restart bar once a restart-bound value is written | P-10 |
| E-15 | Cog menu | ⚙ in the canvas header, any screen | `app/SettingsMenu.tsx`, `Settings.tsx` (credential panel), `styles/settings.css` | Agent token state and arming flow, theme (System/Light/Dark), sign out (OIDC), build version | P-1, P-7 |
| E-16 | Chat rail | always (left; full screen on a phone) | `chat/Chat.tsx`, `ChatHeader.tsx`, `TabStrip.tsx`, `ConversationList.tsx`, `Thread.tsx`, `StatusDot.tsx`, `Composer.tsx`, `paste-table.ts`, `CopyBox.tsx`, `ModelPicker.tsx`, `ContextPill.tsx`, `Bubble.tsx`, `tabs.ts`, `useConversations.ts`, `styles/chat.css`, `conversations.css`, `attachments.css` | Header (crest, brand, model picker, context pill, `list` conversations, `plus` new, `panel-right-open` apps), tab strip (desktop), conversation list, thread of bubbles with live turn, MCP connect prompts, composer (attach, plugin buttons in the `More` fold, send/stop) | P-2, P-3, P-14 |
| E-17 | Permission question | above the composer while a turn waits on a permission | `chat/AskPrompt.tsx` (`.adestia-ask`) | `triangle-alert` question; neutral Refuse / Just this once, accent Always only when the engine offers a lasting rule | P-2 |
| E-18 | Signature sheet | a signature card in the thread, opened | `chat/Signatures.tsx` (`SignatureCards`, `SignatureSheet`), `app/ui/Sheet.tsx`, `styles/components.css` | State cards with icons and text; sign a held action or a standing grant in the shared sheet (or in a tab) | P-3 |
| E-19 | Problems band | top of the canvas body, any screen | `app/Problems.tsx` (`.adestia-problems--refused`, `--degraded`) | Background reading interrupted; extensions refused; running with something missing; stray `app:` | P-11, P-14 |
| E-20 | Inactive app | a plugin route whose plugin has no view | `app/Canvas.tsx`, `BackButton.tsx` (`EmptyState`, `plug`) | Say the app is not active, `Home` | P-11 |
| E-21 | Offline screen | the cached shell opened without network | `sw/sw.ts`, then `FatalGate` | Today: "Adestia could not start" with the browser's network error | P-1 |
| E-22 | Todo (and task sheet) | `#/todo`, folders `todo`, `taches` | `plugins/todo/web/app.js`, `rows.js`, `sheet.js`, `blocks.js`, `app.css` | Lists and tasks, capture field, assignees; the task sheet (`.todo-sheet`) with its own `‹`; `:::todo` blocks | P-11 |
| E-23 | Planif | `#/planif` | `plugins/planif/web/app.js`, `app.css` | Scheduled notes, clock state, last/next run | P-11, P-12 |
| E-24 | Journal | `#/journal…`, folder `journal` | `plugins/journal/web/app.js`, `model.js`, `app.css` | Journals, entries, add entry, edit with the lent editor; `‹ Journals` back link | P-11 |
| E-25 | Atelier | `#/atelier…` (no tile; reached from a folder) | `plugins/atelier/web/view.js`, `app.js` (innerHTML engine), `atelier.css` | Workbooks: cut lists, blueprints, full-screen bench mode (`.atelier-full`), piece modal (`.atelier-modal`) | P-11 |
| E-26 | Voyages | `#/voyages…`, folder `voyages` | `plugins/voyages/web/view.js`, `app.js`, `voyages.css` | Trips: day plan, suggestion tray, drag to confirm, card detail (`.vmodal`) | P-11 |
| E-27 | Listening post | `#/listening-post…`, folder `veille` | `plugins/listening-post/web/app.js`, `app.css` | Watchlist: sources, passages, dismiss | P-11 |
| E-28 | Parcours map | `#/parcours/<path>`, and the `:::parcours` block | `plugins/parcours/web/view.js`, `carte.js`, `blocks.js`, `parcours.css` | A walk as a map, markers, elevation profile, walking mode (HUD), GPX | P-11 |
| E-29 | Meals page layout | a page with `type: meals` | `plugins/meals/web/layouts.js`, `frise.js`, `meals.css` | Meal timeline (frise), drag to reorder, dish detail (`.meals-modal`) | P-5, P-11 |
| E-30 | Scan overlay | composer button "Scan barcodes" | `plugins/scan/web/chrome.js`, `scanner.js`, `scan.css` | Full-screen camera, decoded codes list, “Add to message” into the composer | P-11 |
| E-31 | Project-management blocks | `:::timeline` and `:::subproject` blocks in a page | `plugins/project-management/web/blocks.js`, `model.js`, `pm.css` | Timeline of dated sub-pages, project status pills | P-11 |
| E-34 | Block gallery | **Add block** in the editor bar, or "Browse" at the foot of the `/` menu | `editor/BlockGallery.tsx` | Browse the blocks, see each, insert one at a chosen place | P-17, P-19, P-20 |
| E-35 | Block data form | **Edit data** in E-6, or after an insertion from E-34 | `editor/BlockForm.tsx` | Fill the figures, phases, items, rows of a block in fields | P-18, P-20 |
| E-38 | Create (buttons and sheet) | the **+** button, drawn beside the Ask button of the home (with tiles or without) and in the header of E-3 whenever its list is not empty, i.e. not on a read-only root or folder (Places); the entries of that list as buttons in the empty states of E-2 and E-3 (a complement); the list (a sheet titled « Create ») opens from the **+** | `app/CreateEntry.tsx` (the + or the buttons, the name sheet, the call to `POST /api/folders`; the typed name goes through `slugOf` and a name it reduces to nothing leaves Create disabled), `app/Creations.tsx` (the declared list, the buttons, the sheet for a folder name), `app/creations.ts` (core table, merge with enabled plugins, scoping; the core `page` entry is gated on the folder being writable), reuses `app/ui/EmptyState.tsx`, the shared sheet and E-36 | Show what can be created here and create it: a new folder (name sheet), a template (opens E-36), **New page** (B-nouvelle-page-1: in a writable folder only, the core seed `core/page`, an empty standard page, through E-36 on that single seed: title only, no Folder field, the card names the page and carries no picture); **Rename** (B-35): the control in the E-3 header and the same name sheet in rename mode, with the notice « n pages still point to the old name » | P-21 |
| E-36 | New from template | **New from template** button in the header of E-3, shown only where the folder can be written; also opened from the **+** of E-38, on the home or in a folder (a page can also be created by asking the agent; « New page » of E-38 writes an empty one directly) | `app/NewFromTemplate.tsx` (the sheet, with E-3's button), `app/templates.ts` (seed sources, file name, store order), `styles/components.css` (image card), in the shared sheet | Choose a shipped template, name the page, create it in the folder and open it in editing | P-20, P-21 |
| E-37 | Plugins | `#/settings/plugins`; tile on E-9 | `app/Plugins.tsx` (page), `app/plugins/` (rows, `usePlugins`), the E-14 restart bar reused, `styles/settings-pages.css` | Every plugin found, by state; switch on/off; restart bar | P-plugins-1 |
| E-39 | Folder settings | **Folder settings** in the header of E-3 (reached from the **Folder** link of E-4 on a replacement page, or of the shell on a plugin's screen that owns the folder) | `app/FolderSettings.tsx` (reads the folder's entry of the index, passed by `Canvas.tsx`; writes to `PUT /api/folders/settings`), the shared sheet | Set the name shown, the icon, the colour, whether the Attachments brick is shown, and the replacement page of a folder; nothing is edited as a file (`adestia-dossiers`, B-39, B-40) | P-23 |
| E-synthese-1 | Project summary | a page with `type: project-summary` | `app/Synthese.tsx` (`SyntheseLayout`), `synthese.ts`, `styles/synthese.css` | The table of projects: sortable headers, filters, name link to the project, editable cells | P-synthese-1 |
| E-synthese-2 | Table settings | **Table settings** in the header of E-synthese-1 (shown where the page can be written) | `app/SyntheseSettings.tsx` | Scope and column definitions, in a sheet | P-synthese-1 |
| E-32 | Offline banner | above the open screen, whichever it is, while the server does not answer (it pushes the screen down, it does not cover it) | `app/Offline.tsx`, `app/App.tsx` | Say "The server is not responding"; goes away by itself when it answers (`adestia-ajouts`, B-19) | P-16 |
| E-33 | Remove-server confirmation (for a server « from <component> » it adds one line: « Le composant X l'avait autorisé ; il reste importé, sans ce programme. ») | **Remove** on E-10 | `app/mcp/ConfirmRemove.tsx`, `app/mcp/ServerDetail.tsx`, `app/ui/Sheet.tsx` | Name the server and ask; **Cancel** / **Remove** (`adestia-ajouts`, B-20) | P-16 |
| E-40 | Component page | `#/settings/components/<catalogue>/<kind>/<name>`; a row of E-11 | `app/library/Component.tsx` (`adestia-bibliotheque`) | What the component brings, dependencies, access (programs, hooks), text, update, **Retirer** with its sheet | P-25, P-27, P-28, P-29 |
| E-41 | Import sheet | **Importer** on E-11 | `app/library/ImportSheet.tsx`, the shared sheet (`adestia-bibliotheque`) | Browse components, detail, name taken (notice, **Importer** disabled; the rename sheet, dependency tree and program consent text come with later tranches), **Importer** | P-25, P-26 |
| E-42 | Catalogues window | **Gérer les catalogues…** in the **⋯** menu of E-11; **Ajouter ce dépôt comme catalogue** in E-41 | `app/library/Catalogues.tsx`, the shared sheet (`adestia-bibliotheque`) | Add, remove, the automatic-update setting | P-25 |


### E-3 header: the title keeps its width (`B-entete-1`, `AD-entete-1`)

Rule, read on the header itself and never on the window: the header of E-3 is a flex row (plate, title block, controls) that wraps. The title block asks for at least `14rem` (`flex: 1 1 14rem`, a few words), so when plate, title block and controls no longer fit on one line the controls (Folder settings, New from template, **+**, Rename; same order, same accessible names) drop under the title block, right-aligned, instead of shrinking it. The title breaks only between words (`overflow-wrap: break-word`, not `anywhere`): a word is cut only when longer than the line. Below `40rem` of header width (a container query: the header is the container, `container-type: inline-size`, so the rule reads the header's own width and applies only to what it holds; not the 820 px media query) the controls fold to icons only, as `adestia-btn--fold` already does on a phone; above it they keep their words. A side panel open or not, a phone or a desk: only the header's width counts, so on `.adestia-chead--actions` the header's rule replaces the global 820 px fold of `adestia-btn--fold` (the words stay above 40rem of header even in a window under 820 px; the global rule keeps governing every other screen). States: a folder the user cannot write has no controls, so the header is the title block alone, with no empty line under it; the controls appear once `writableFolders` has answered, in the same row, and may move the page by one line (accepted, nothing to reserve: the title block never changes width); fewer controls (three without Rename, none without write access) follow the same rule, a single control under the title stays right-aligned; a long subtitle wraps between words under the title and never narrows it; empty, error and offline are the screen's own (E-3 empty state, E-32 banner; a 500 on the index leaves E-3's loading line, an existing gap that is not this rule's) and never touch the header; the controls keep their accessible names when folded (fr « Réglages du dossier », « Nouveau depuis un modèle », « Renommer »; **+** as the existing « Nouveau… » name, `New…` in English); the **Details** line of B-35 stays below the header, under the controls when they wrap; « folder » and « section » name the same page here. Scope: the modifier `adestia-chead--actions`, set by `Section` only when `headerAction` is given; every other screen that shares `adestia-chead` (configuration, plugins, settings, delegations, the instruction list and editor, the MCP server list and detail) has no controls, take no modifier and are drawn as today. No new component, no token: existing `Button`, `adestia-btn--fold`.

**AD-entete-1 — the header's own width decides.** Decision: the wrap and the icon fold of the E-3 header are read from the header's width (container query, `flex-wrap`, `flex: 1 1 14rem` on the title block), scoped by `adestia-chead--actions`. Rejected: (a) widen the existing 820 px window media query — it ignores the side panel and still leaves the title the remainder; (b) a fixed `max-width` on the buttons — the title still shrinks; (c) hide the buttons in a menu — a new component and a change of gesture, out of scope. Cost to undo: one modifier class and a handful of rules in `home.css`.

## Roles × screens × actions

No route distinguishes an owner from a user: `packages/server/src/auth.ts` resolves an
identity (`none`, `proxy`, `oidc`) and, under OIDC, only checks `allowedGroups` to **admit**
it; there is no role. Any signed-in identity can do everything. So the Owner and User
columns are the same except where the instance's configuration decides what exists.

| Screen | Owner | User | Agent (what it touches that shows here) | Calling agent |
|---|---|---|---|---|
| E-1 | sees gates | sees gates | — | — |
| E-2 | open tiles, arrange, ask; **+** (E-38) drawn whenever its list is not empty | same | writes the brief, the pages behind tiles | — |
| E-3 | browse, search, facet; open an attachment; **Folder settings** where the folder can be written (E-39); **New from template** where the folder can be written (hidden otherwise, E-36); **+** drawn unless its list is empty, i.e. unless the folder cannot be written (E-38, Places); the **Attachments** brick shown to every reader, files opened or downloaded, read-only folders included (B-38) | same | creates/moves pages (cards appear live) | — |
| E-38 (Rename) | **Rename** in the E-3 header only where the folder AND its parent can be written (the name lives in the parent) and no active app owns it: hidden otherwise. Drawn but refused with the reason (422, under the field) for a folder named in the configuration, held by several stores or mounted `at` | same | — | n/a: the agent has no rename action (B-35 is a button of the interface); a page edited by the agent keeps its links as written |
| E-38 | **+** drawn on the home and in a folder only when its list is not empty, i.e. when at least one entry can be offered where the root or folder can be written (see Places); each entry writes, so each is hidden where the write right is missing; a template from the home carries the **Folder** field over `writableFolders`, root first when `''` is writable | same | — | — |
| E-4, E-5, E-6 | read, edit, save (E-6: hidden in read-only mode, as the edit button) | same | edits the same files; a concurrent edit gives the conflict state; an agent write refreshes the reading page and raises the banner in editing (`adestia-ajouts`, B-17) | — |
| E-34, E-35 | use, wherever the page can be written (hidden otherwise, as the edit button) | same | an agent write raises the same banner (B-17) | — |
| E-4 (Folder link) | the **Folder** link on a replacement page and on a plugin's screen that owns the folder, shown to everybody, read-only folders included (it navigates only) | same | — | — |
| E-36 | use where the folder can be written; the button is not shown otherwise; from the **+** of E-38 on the home, with its **Folder** field over `writableFolders` | same | creates the file the agent would otherwise create | — |
| E-synthese-1 | read by whoever reads the page (401/403: the shell's own refusal, as E-8); a project the reader cannot read is not listed, whatever the scope; a cell is editable where the column is editable AND the project's page can be written, otherwise read-only with no affordance (hidden, not refused) | same | edits cells: writes the project's page only | — |
| E-synthese-2 | **Table settings** drawn only where the summary page can be written (hidden otherwise); a right lost while the sheet is open shows « write refused » at Save | same | writes `scope` and `columns` in the summary page | — |
| E-39 | change name shown, icon, colour, attachments shown, replacement page, where the folder can be written (the control is hidden otherwise, as **+**); the declared `app:` is shown, not editable | same | writes the same `.folder.md` through the same route (B-41) | — |
| E-7 | add a member, open | same | writes members | — |
| E-8 | follow the folder link (Home for a root page; this link is never hidden) | same; a 401/403 shows the screen with the lock, the page itself is refused | a mistyped address it gave lands here; so does a page the agent deleted or moved while open (`adestia-ajouts`) | — |
| E-9 | open tiles | same | — | its delegations are counted |
| E-10 | add/edit/remove servers, connect | same (connect is per person) | uses the servers; health reported after a turn | — |
| E-11 (redone, `adestia-bibliotheque`) | write their own files, **Importer** (opens E-41), **Gérer les catalogues…** (opens E-42) | same | may write instruction files; imports by its tools | — |
| E-40 | read, **Retirer** (later tranches add apply, authorise, and the refusal when something needs it) | same | removes by its tool | — |
| E-41 | browse, **Importer** — disabled with its reason when a name is taken | same | lists and imports by its tools | — |
| E-42 | add, remove (refused with the list while a component comes from it), set the automatic-update setting | same | adds, removes, sets by its tools | — |
| (all four, offline) | buttons that write are disabled, the E-32 banner says why; reading stays | same | — | — |
| (all four, 401/403) | **refused**, not hidden: the read shows its message without Retry | same | — | — |
| E-13 | read | same | runs the delegated turns | creates the rows through inbound MCP `ask_<name>` |
| E-14 | edit, save, restart — only when the server got a `configPath`; else "does not expose its configuration" (the tile is still shown) | same | — | — |
| E-15 | arm the token, theme, sign out | same (token is the instance's) | — | — |
| E-16 | talk, create, archive and unarchive conversations (the archived view, `adestia-desarchiver-conversation`); **Retry** a failed list or thread; read the context-lost line (not dismissable) | same, own conversations under OIDC (another owner's: denied as today) | answers, renames conversations (`rename_conversation`), finds and unarchives the user's archived conversations (`find_archived_conversations`, `unarchive_conversation`) | — (its threads are not in this list; they show on E-13 only, `DelegationChannel`; it has no shell tools, so the archived conversations are hidden from it); a refused turn (too many running) is explained to the Owner and the User alike |
| E-17, E-18 | answer, sign | same | asks permission, holds actions | may hold actions for signature |
| E-19 | read | same | background trouble from its scheduled turns | — |
| E-20 | use | same | — | — |
| E-22 | use (reads, ticks, edits, adds) | same | writes the tasks' files | — |
| E-23 | use (reads, flips a note's `enabled:` switch) | same | writes the schedule notes (the screen writes only `enabled:`) | — |
| E-24 | use (reads, adds, edits) | same | writes the entries | — |
| E-25 | use (reads, ticks, moves a band, resets the layout after the sheet's question) | same | writes `workbook-state.json`, `workbook-layout.json` | — |
| E-26 | use (reads, confirms, moves, dismisses; reads a refusal in the sheet) | same | writes `voyage-state.json` | — |
| E-27 | use (reads, drops a link, dismisses, restores) | same | writes `queue.json` | — |
| E-28 | use (reads) | same | — | — |
| E-29 | use (reads, reorders, sets aside) | same | writes the meals page, guarded by a revision | — |
| E-30 | use (camera; camera refusal is *shown* in the composer) | same | — | — |
| E-31 | use (reads); the empty `milestones`/`risks` sentence omits **Edit data** where it is hidden | same | — | — |
| E-32 | sees it; nothing to do | same | — | — |
| E-33 | confirms or cancels a removal | same | — | — |

## States

| E-n | Has today | Lacks |
|---|---|---|
| E-1 | loading (`LoadingGate`: spinner and "Loading…"), sign-in, refused (names the account; without a name from `/auth/refused` it keeps the older sentence « You are signed in, but your account is not in a group this instance admits » — named form: « Connecté en tant que <name> — ce compte n'a pas accès à cette instance », button **Sign out** / « Se déconnecter »), fatal; four cards with an icon each, every string through `t()`; no new component (`Gate`, `Button`), no new token, both themes, desk and phone | — |
| E-2 | loading (`.adestia-loading`, spinner and translated Loading…), normal, shared empty state (after ready; with the entry buttons (New folder…) and the line of E-38 (c), or unchanged on a read-only root), with/without brief, **+** beside Ask (E-38), with/without hero, Arrange mode | — |
| E-3 | normal, shared empty/no-match states ("This section holds nothing yet." with the entry buttons of the folder (New folder…), E-38 (d), or alone in a read-only folder / "Nothing matches."), a folder just created (empty, with its **+** and buttons), **+** in the header (E-38), facet chips, finished archive, multi-store marks, loading (the shared row while the shell's index has not answered, no Retry) | — |
| E-4 | reading, editing, saving/saved/"tidied", conflict (`.adestia-save--warn`), rejected, failed, read-only (`.adestia-editor__readonly` + raw source), diagnostics, drop zone, lost/ambiguous wikilink, unknown block, missing `from=`, loading while the page is fetched (`Loading` only when no page is held, page to page keeps the first on screen), fetch-failed shows E-8 with Retry, reading refreshed in place when the agent rewrites the file, E-8 when it deletes or moves it, editing: the banner "The page changed." with **Reload** (the typed text is never replaced; the user's own save raises none; a watch that is off moves nothing) | an empty-page state |
| E-5 | shared popover/fields, normal, broken frontmatter (nothing editable), unknown fields, kept-as-written | — |
| E-6 | shared popover/fields, normal, required attributes missing (a star and the text alternative), stray attributes (a named `trash-2` control each), bounded below the canvas header and the bands (anchor scrolled under the header: the panel stays at the header's edge; anchor out at the bottom or soft keyboard on a phone: the panel stays inside the viewport and scrolls internally; on a desktop an anchor out at the bottom keeps the panel inside the viewport the same way; it follows its anchor on scroll and resize) | no loading, error or offline state: it opens on a block already in the editor, so none applies; read-only mode has no settings control, so the popover cannot open. Redrawn (tranche 2): see "States of E-6, E-34 and E-35" below |
| E-7 | normal, shared all-finished state inside a facet, count chips | empty collection state distinct from "all finished" |
| E-8 | shared empty state: 404 (`file-question`, "There is no page at this address." / « Il n’y a aucune page à cette adresse. »), 401/403 (`lock`, "This page is out of reach — the session may have expired." / « Cette page est hors de portée — la session a peut-être expiré. »), other (`circle-alert`, "The server could not serve this page." / « Le serveur n’a pas pu servir cette page. »); the "server could not" case (0 included, the shell unable to reach the server) is the shared failure block with **Retry**, which fetches the page again; folder link "Open the folder above" / « Ouvrir le dossier au-dessus », or "Home" / « Accueil » for a page at the root; a very long address wraps; no loading state of its own (the screen is drawn once the server has answered; E-4 keeps the previous screen while fetching); offline after startup is unchanged (Limits kept), E-21 covers startup failure | — |
| E-9 | normal, tiles with Lucide icons; counts absent when unreadable; loading (the shared row above the tiles until its four reads have answered or failed, tiles drawn throughout, no Retry; the Plugins tile's count read is not waited for: the tile is drawn at once and its figure arrives later) | — |
| E-10 | list, empty ("None wired yet…", shared empty state), health tones each with an icon, needs-auth, connected/not, shadowed, read-only declaration, saving/saved/failed; loading (the shared row under the heading, no tiles, no "None wired yet", no "Add a server"); fetch-failed with **Retry** (first fetch only; a refetch after Save or Remove never shows loading and fails silently; health, `/api/mcp/status`, has neither); **Remove** opens E-33 | — |
| E-11 | list, empty, no match, file open, delivered (read-only, lock icon), saving/saved/failed, the name sheet for a new skill or agent; loading and fetch-failed with **Retry** for the list and for the open file (404 on the list stays "this engine has no such folder"; 404 and 401/403 on a file have the message, no Retry) | — |
| E-12 | no catalogue, reading the repository, nothing importable, error, items; in the shared sheet (Escape, focus kept and returned, bottom sheet on a phone) (removed by `adestia-bibliotheque`; states of the new screens in « The library ») | — |
| E-13 | list by caller, empty (shared empty state), state chips with an icon, open conversation (read-only text, no signature card); loading and fetch-failed with **Retry** for the list and for the open conversation (404 and 401/403 on a conversation have the message, no Retry) | — |
| E-14 | loading (a spinner row), read error, not exposed (404), read-only, edited/default badges, saving/saved/failed, stale file, restart pending/asking/waiting/blocked/failed, each restart state with an icon; the "Simultaneous turns" field (number, min 1, max 16) in a group of its own, with the "restart needed" mark (same row shape as "Scan period"; the offline banner E-32 and the restart-needed state are independent, both may show) | — |
| E-15 | token states (stored, none, refused, arming flow, failed) with an icon, theme chosen (three-icon switch), signed in, version | — |
| E-16 | empty thread, live turn (spinner or skin busy slot, counters — drawn from the start of a chained turn and of a reopened turn that has said nothing yet, AD-arret-1 in `ARCHITECTURE.md`; offline or a reopened turn that stops answering: unchanged, the E-32 banner, and under the fragment the error line the chat already draws for a stream that ended before its result, « the turn ended unexpectedly »), interrupted (the note « Turn interrupted. » / « Tour interrompu. », never with the engine's error text under it, nor taken for a refusal: every held message stays — several, or a long one, alike — and becomes an ordinary message when its turn starts, AD-arret-2/3 in `ARCHITECTURE.md`; the same for the Owner and the User), error, held message, refused turn (its line now said in `en` and `fr`, kept until the next send or another conversation), tabs/list with labelled state shapes, translated shared empty list ("No conversation yet."), MCP connect prompt, composer busy/stopping/blocked, attachments and upload error | an offline state of its own (the banner E-32 covers it; see "E-16 in `adestia-ajouts-chat`") |
| E-17 | translated question with `triangle-alert`, with/without lasting rule (Always absent without one) | — |
| E-18 | pending (`pen-line`), signed (`check`), denied (`x`), expired (`clock`), open in a tab; each with text; shared sheet with Escape, focus trap and return, bottom sheet on a phone | — |
| E-19 | background trouble, refused, degraded, an icon per kind; absent when nothing | — |
| E-20 | shared empty state, `plug`, translated Home action | — |
| E-21 | the fatal gate drawn, with a wifi-off icon when the failure is a thrown fetch, and the browser's network error | an offline screen (never built: B-19 is a banner, E-32) |
| E-22 | loading, empty, error, conflict, sheet (a view with a named back: « Todo ») | Escape on the task sheet does nothing (kept: it is a view, not a dialog) |
| E-23 | loading, empty, error, clock off | the notes' problem sentences (`carries both …`, `the note is empty …`) reach the screen in English on every instance (kept, Known defects); the other sentences the plugin composes around a word (`until …`, the clock-off line) are whole table entries and read in French under `fr` |
| E-24 | loading, no journal, empty journal, conflict, editing; back « Journals » / « Journaux » | — |
| E-25 | hub, empty (in both languages), per-section empties, piece sheet (the plugin's sheet), full-screen bench mode with an exit that names where it leads, loading row and failure block with **Retry** on the hub and on a workbook (built: `adestia-ajouts-plugins-chargements`) | the layout reset asks in a sheet (Q-20): the question is today's, « Drop your layout and go back to Alfred's? » / « Abandonner votre mise en plan et reprendre celle d'Alfred ? », two buttons, *Cancel* / *Annuler* (focused first) and *Discard my layout* / *Abandonner ma mise en plan*; Escape and the scrim cancel; the focus returns to the reset button; a bottom sheet on a phone; it opens above the bench mode; if the request fails after the answer, the sheet is closed and the screen shows today's error state; a count of one reads « 1 piece » / « 1 pièce »; « Done » carries no emoji; the other emoji the plugin drew beside a word are gone (the content marks stay: the journal's `ico`, the trip item types, a tile's `ic:`, `⛰`, `🎧`/`🎬`; `✦` and `✓` are typographic glyphs, kept) (the server does not persist this reset yet: see Known defects in `ARCHITECTURE.md`, E-25) |
| E-26 | loading, no trip, empty tray, card sheet (the plugin's sheet), dismissed list | a refused or impossible gesture is said in the plugin's sheet, the sheet shows the server's own text (English on every instance, like E-27's failure reasons: data, kept), titled *Gesture refused* / *Geste refusé* or *Gesture impossible* / *Geste impossible*, with one *Close* / *Fermer*; Escape and the scrim close it, the focus returns to the card, a bottom sheet on a phone; the board repaints when it closes |
| E-27 | loading, empty, no sources, error, conflict | a source's failure reason is the server's raw text (`fetch failed`), in English on every instance (kept, Known defects) |
| E-28 | map, no route in the address, no points, walking HUD with an exit that names where it leads, loading row and failure block with **Retry** (absent on a 404 or a refusal) in the page, the `:::parcours` block and the link view (built: `adestia-ajouts-plugins-chargements`) | in the walking mode the map fills the screen and redraws on a mode change or a resize |
| E-29 | loading, empty, conflict, dish sheet (the plugin's sheet) | — |
| E-30 | camera live, codes listed; camera failure said in the composer | in-overlay error state (kept: a refusal never reaches the overlay); on a phone, where the composer's fold has removed the scan button, closing the overlay puts the focus in the composer's field |
| E-31 | gains these three blocks — progress, milestones, risks: empty, one row, many, unreadable line, loading, index unreadable, offline (sentences in « E-3 button, E-31 and E-36 » below); timeline, status, no dated page, no sub-project; amber means one thing, the owner's *Amber* status; a phase or milestone found late is drawn by a dashed outline in `--text-muted`, never by amber, and carries the word « late » / « en retard » as its title and accessible name (on a phone, where nothing hovers, the dashed outline is what is seen); the `:::content{on=…}` block of any page (not an E-31 control; drawn by the shell, `ContentBlock.tsx`) writes its date in the instance's language, e.g. `2026-03-14` reads « March 14, 2026 » under `en` and « 14 mars 2026 » under `fr`, and a value that is not a date is written as it is | — |

## Target states of `adestia-ajouts`

Written before the build; each tranche moves its rows into the States table above and empties
the matching "Lacks" cell. Same shared parts everywhere: the loading row of E-14 (spinner and
translated "Loading…"), the shared empty state of E-8 with its icon, `Button`, `Sheet`; no new
vocabulary of looks (`docs/charte.md`).

**Built so far:** loading for E-3, E-4, E-8, E-9, E-11 and E-13 (Retry on all but E-3 and E-9)
(`adestia-ajouts-chargements`), for E-10 with the E-33 confirmation (`adestia-ajouts-mcp`), and the refresh and banner of E-4 (`adestia-ajouts-page-suivie`,
described under "E-4 — the page that follows the agent" below, and in the States table above), and the offline banner E-32 (`adestia-ajouts-hors-ligne`), and loading and Retry for the plugins' E-25 and E-28 (`adestia-ajouts-plugins-chargements`), and for E-16 (the list, the thread, and the context-lost line of B-22; `adestia-ajouts-chat`,
seen at the bench with `bench/scenarios/chat-ajouts.mjs`, four skins, `en` and `fr`, light and dark, desk and phone). The Retry rule of "Loading and failure" holds for each of them.

| E-n | Adds | Notes |
|---|---|---|
| E-3, E-9 | loading | index-driven: E-3 draws the loading row (instead of its empty state) while the shell's index has not answered; E-9 draws it above its tiles until its four reads (the reads behind its tiles: servers, instructions, delegations, and the MCP servers' status, `/api/mcp/status`) have answered or failed, the tiles staying drawn. No Retry. Server cut: when the server does not answer, E-32 (`adestia-ajouts-hors-ligne`) says it above the screen and the row of E-3 stays under it; a 500 on the index leaves E-3 on its loading row (nothing in this tranche says it; the index is the shell's own read and its failure is not a screen of the epic); in E-9 a failed read leaves its tile without a count, no message |
| E-8 | **Retry** on the "server could not" case (status 0 included: the shell could not reach the server) | 404 and 401/403 have no Retry; Retry fetches the page again and the screen becomes the page, or stays E-8 |
| E-11, E-13 | loading; fetch-failed with **Retry** | for the list and for what is open (a file, a conversation): a failed list shows the failure block in place of the list, a failed open item shows it in place of the item, the list reachable by the back control as today. E-11: 404 on the list is still "this engine has no such folder" (no Retry, no failure). Status 0 (the server did not answer) and 5xx have Retry; 401/403 and a 404 on an open item (E-11 file, E-13 conversation) have the message and no Retry, as in E-8 (retrying cannot change them); E-13 has no 404 on its list |
| E-14 | field "Simultaneous turns" (number, min 1, max 16) in a group of its own, "restart needed" mark | same row shape as "Scan period"; the offline banner (E-32) and the restart-needed state of E-14 are independent: both may show. While the screen waits for the restart ("Coming back…", P-10), the server does not answer, so E-32 shows above it; when the instance answers both go |
| E-16 | loading for the list and the thread; fetch-failed with **Retry**; a context-lost marker in the thread (B-22) — built | the marker is a line in the thread, not a toast; text says the engine no longer remembers the earlier messages. Detail below, "E-16 in `adestia-ajouts-chat`" |
| E-25, E-28 | loading; fetch-failed with **Retry** | plugins reach the look through the shell's CSS classes (`.adestia-loading`, the empty-state classes, `.adestia-sheet*`), as they already do for sheets; the plugin contract (AD-8) gains nothing. the native `confirm()` of E-25 and `alert()` of E-26 are not touched by `adestia-ajouts`: `adestia-correctifs` replaces them by the shared sheet (AD-17, Q-20). The words « kept » about them in Q-20 and `ARCHITECTURE.md` (Known defects, AD-7 (e)) are the base branch's and are rewritten by that epic; if it narrows the change, whatever it leaves stays as it leaves it, and `adestia-ajouts` neither adds nor removes anything there |
| E-32 | banner at the top of the canvas body, above `Problems` (on a phone with the chat shown: above the rail's header), role `status`, a `wifi-off` icon; absent when the server answers | takes its own height and moves the screen down; it covers nothing, the screen stays usable; in the canvas it is sticky under the canvas header (`top: var(--canvas-header-h)`), so on a screen scrolled to its foot (E-14's restart band) it is still on screen |
| E-33 | `Sheet` (bottom sheet on a phone), title "Remove server?", the server's name, **Cancel**, **Remove** (danger) | focus on Cancel; Escape = Cancel; modelled on `NamePrompt` |

### E-4 — the page that follows the agent (`adestia-ajouts-page-suivie`)

Reading: no visible state of its own — the text is replaced in place when the file changes; the
scroll position is left to the browser's own anchoring (no restore is built); if the blocks above change height the view may shift.
Editing: the banner sits **above the editor surface, below the title row**, full width of the
page column, in the family of `.adestia-save--warn` (icon `triangle-alert`, one line on a desk, wrapping under 820 px with **Reload** below the sentence, the **Reload**
button at its end, an `.adestia-btn`):

```
  <title>
[ ⚠ The page changed.                                   [ Reload ] ]
  <text the user is typing — untouched>
```

| State | Shown |
|---|---|
| reading, file changed | new text, nothing else |
| reading, file deleted or moved | E-8 (404), path named |
| editing, file changed by the agent | banner "The page changed." + **Reload**; text kept |
| editing, own save | no banner; "Saved" as today |
| editing, banner up, user saves | save accepted: "Saved" as today, the banner stays (the agent's version is still unread); save refused (409): the existing "The agent changed this page…" line (`en`/`fr` as today), the editor stays open with the typed text, the banner stays |
| editing, banner up, Reload | editor shows the agent's version; banner gone; unsaved typing is replaced (the user chose it) |
| editing, file deleted or moved | the same banner; **Reload** leads to E-8 |
| editing, user presses Done with the banner up | Done behaves as today, including when the save is refused (409 line; the editor stays open, as today, with the typed text and the banner); once the editor has closed, the page is followed again as in reading: the agent's version (or E-8) shows |
| editing, Reload leads to E-8 | the unsaved text goes with it (the user chose Reload; no copy is kept) |
| reading, permission denied (read-only editor state) | `.adestia-editor__readonly` is not touched by the feed; the page refreshes as in reading |
| long title | wraps in the title row; the banner is a separate row below and keeps the column width |
| Reload | immediate (the page was read when the banner rose): no loading, no failure |
| the side read fails (server down, 401/403, 5xx) | nothing on screen; offline is E-32's; the next change retries; nothing is caught up when the server returns, until the next change or a reopen |
| the side read answers 404 | the page is gone: the banner, then E-8 at Reload |
| agent writes repeatedly, or the page is long | one read per batch, the latest answer wins; the banner stays one banner |
| the agent empties the page | shown as any empty page (E-4's empty state is out of scope) |
| watch off | nothing |

The banner and the save-time line ("The agent changed this page. Reload to see its version.") are two messages that may show together: the first is the push, the second the refusal of a save. The banner has `role="status"`, is reached by Tab before the editor text, and keeps the width of
the page column on the phone (the button wraps under the sentence below 820 px). `en`: "The page
changed." / "Reload"; `fr`: "La page a changé." / "Recharger". Proof under the four skins, light
and dark, desk and phone, `en` and `fr`.

### E-32 in `adestia-ajouts-hors-ligne`

**Look.** One line of text on a tinted strip, full width of its place: a `wifi-off` icon (the shell's
icon set, `currentColor`) then "The server is not responding" (`fr`: « Le serveur ne répond pas »).
The family of `.adestia-save--warn` (warning tint over the surface, `--warning-text`), so it reads in
the four skins and both themes without a colour of its own; class `.adestia-offline`, in a new
`styles/offline.css`. One line, no button, no close, no timer text: it states a fact and leaves by
itself. The `fr` text may wrap onto two lines in a narrow place; it never truncates.

```
desk                                          phone, chat shown
┌ canvas header ─────────────────────┐        ┌────────────────────────┐
│ ▸ Home                          ⚙  │        │ ⌁ The server is not    │
├────────────────────────────────────┤        │   responding           │
│ ⌁ The server is not responding     │        ├ rail header ───────────┤
│ (Problems band, if any, below it)  │        │ Adestia   list  +  ▸   │
│ the open screen, still usable      │        │ thread …               │
└────────────────────────────────────┘        └────────────────────────┘
```

**Sticky in the canvas.** In the canvas body the banner is `position: sticky` under the sticky canvas header (`top: var(--canvas-header-h)`, the very variable the header takes as its `min-height`, so the two cannot drift apart under any of the four skins and no gap lets scrolled text show between them): a screen scrolled down — E-14 at its restart band, where the user is when the server goes — still shows it, and the bench checks that on each skin. It has an opaque background and no z-index: scrolled text passes behind it, as behind any sticky header — an accepted overlap, it never covers the screen at rest. Above the rail it is not sticky: the rail's own header and thread are laid out under it.

**Two places, one at a time.** On desk, and on a phone while the canvas is shown, the banner is the
first child of `.adestia-canvas__body`, above `Problems`. On a phone while the chat is shown (the
rail is the whole screen) it is drawn above the rail's header, through a `banner` slot of `Chat`
(rendered above `ChatHeader`, empty when unused). Never both: `App` picks by `mobile && screen`.

**What lights it, and when.** A call to `/api/` that throws (not an abort) or answers 502/503/504, or
the event feed dropping, starts a probe `GET /api/health`. The banner appears when a probe fails: at
once if the link refuses, within 5 s if it hangs. While shown, the probe repeats every 3 s; the banner
leaves within 3 s of the server answering (or at once on any real call that is answered). A single failed
call with a healthy probe never shows it. To see it in the bench, stop the server and wait ≤ 6 s.

**States.** Empty, loading, error: not applicable: it is the error display itself, draws nothing when
the server answers, has no data to wait for. Extreme content: the `fr` text on a 320 px phone wraps onto
two lines; with `Problems` also present, the banner sits above it. Absent (the server answers; nothing is drawn, no reserved height — the screen below does
not jump when it leaves except by the banner's own height). Shown (server not answering, whichever
screen is open; the screen stays usable and its own failures show their own Failure and Retry beneath).
Gone (the first probe or call that is answered). Not a state: "reconnecting" — no spinner, no count.
While E-14 waits for the restart ("Coming back…") the server does not answer, so the probe fails and the banner shows: both go when the instance answers. A restart shorter than a probe never lights it; one of a few seconds may show it for a moment, then take it away: that flash is accepted, it is the same fact stated twice.
Under the gates (E-1 fatal, sign-in, refused) it is never drawn.

**Other cases.** "Permission refused" is not a state of this banner: under OIDC an answer of 401/403 is an answer: the server is there, the banner stays
away and the shell's sign-in handling applies. A long chat turn streaming when the link drops: the turn
shows its own interruption (E-16); the banner is the explanation of why nothing answers. A deliberate
abort (stopping a turn, leaving a page mid-fetch) never lights it. The service worker serves the shell
offline as today; opened with no network, the cached shell fails its first call and shows E-1 fatal (wifi-off), as today: the banner exists only once the shell has passed the gates, so E-32 and E-21 never show together.

### Loading and failure (shared by the shell and the plugins)

One loading row: `.adestia-loading` (`role="status"`, a spinning `loader-circle`, "Loading…").
One failure block: `.adestia-empty.adestia-empty--state` with `.adestia-empty__icon`
(`circle-alert`), `.adestia-empty__text` (the message) and, in `.adestia-empty__action`, a
`.adestia-btn` **Retry**. A plugin screen writes those classes itself (AD-8: it imports nothing
from the shell). Filled in by `adestia-ajouts-chargements`; the plugin tranche reuses it.

Any Retry (E-4, E-8, E-10, E-11, E-13, E-16, and the plugins' E-25, E-28) behaves alike: the failure block gives way to the loading row for exactly what it replaced (E-16: the list or the thread, whichever failed), never two at once, and the button cannot be pressed twice. This paragraph is the single rule; no row restates it. Page to page (E-4): the first page stays on screen exactly as it is (an editor keeps its text), and nothing signals the wait but the address; a later click supersedes the earlier one; the second page replaces the first when it answers; if the second fails, the failure block (E-8) replaces it. A 5xx on E-3 or E-9 is not said in this tranche: the loading row of E-3 keeps turning and E-9's tile has no count; `adestia-ajouts-hors-ligne` says only a cut server (P-16 (3) names E-32 for that alone).

Words: the loading row says "Loading…" (`fr` "Chargement…"); **Retry** is `fr` "Réessayer". The failure sentence is the server's own `error` when it sent one, else "Request failed (%n)" (`fr` "La requête a échoué (%n)"; status 0: "The server is not responding" / "Le serveur ne répond pas", the same words as E-32's banner), never a raw `fetch failed`. A 404 or 401/403 on E-11 or E-13 shows the server's own sentence when it sent one, else the generic "Request failed (%n)"; a server sentence stays as the server wrote it (it may be in English on a `fr` instance: the server's words are not translated here). A very long page address in E-8 wraps the same way.

The plugins' failure sentences are their own, listed below (the detail of `adestia-ajouts-plugins-chargements`); the server's `error` is not shown by a plugin, and the rule above about Retry and the loading row applies to them unchanged.



### E-16 in `adestia-ajouts-chat`

**List (the `list` view and the desktop tab strip's source).** While `GET /api/conversations` has
not answered, the list view draws `Loading` where its rows go; the header, `plus` and the
composer stay. If it fails, the list view draws `Failure` (the server's `error`, else the
locale's request-failed sentence) with **Retry**, which asks again. A list that answered empty is
the existing "No conversation yet." and nothing else: loading and empty never show together.
Open tabs and the thread do not depend on the list and stay as they are.

**Thread.** A tab being adopted (`loaded` false, the stored transcript being read) draws
`Loading` in the thread area, not the empty-thread welcome. If `GET /api/conversations/:id`
fails with anything but 404/401/403, the thread draws `Failure` with **Retry**, which reads the
conversation again; the composer stays usable only when the conversation could be read (a failed
read leaves it disabled, since a message sent now would be filed on a thread the user cannot
see). 404 keeps what the tab does today (it closes). A reread that fails after the thread was
shown (`reread`, a phone waking up) changes nothing, as today: no banner, no Failure.

**Context-lost marker (B-22).** One line in the thread, directly above the first agent message
the turn wrote, when that message carries `contextLost`. `role="note"`, class
`.adestia-thread__mark`, the `rotate-ccw` icon, muted text and a hairline each side: it is a
line of the thread, not a bubble; it takes the skin's tokens only. Text: `en` "The engine no
longer remembers the earlier messages." / `fr` "Le moteur ne se souvient plus des messages
précédents." It is stored with the message, so a reload, another tab or another device draws
it too; it is not dismissable. After a live turn, the stream's end rereads the conversation
(as it does today) and the line appears then. Copilot and Codex conversations never carry it.

**Words.** Loading: shared `Loading` line, `en` "Loading…" / `fr` "Chargement…". Failure: the server's
`error`, else the locale's `request failed (%n)` sentence (`fr` "la requête a échoué (%n)"); button
**Retry** / `fr` **Réessayer**. While Retry runs, the Failure is replaced by `Loading` and comes
back if the new attempt fails too. The disabled composer is the existing blocked look (greyed,
send inert); it carries no extra text, the Failure above it is the explanation.

**Other cases.** 401/403 on the list or the thread (session expired, another owner's
conversation under OIDC): the shell's existing sign-in/denied handling applies as today and the
chat adds no state of its own; the Failure and Retry are for network and 5xx failures only.
Offline (server not answering): the banner E-32 is drawn at the top of the canvas body on desk;
on a phone, where the rail is the whole screen and the canvas is not visible, the same banner is
drawn above the rail's header (same component, same `status` role). E-32 and its two places belong
to `adestia-ajouts-hors-ligne`; the chat slice builds none of it. A list or thread
fetch that fails meanwhile shows its Failure beneath it, and Retry works once the server is back.
Extreme content: several marks in one thread each draw their line; `fr` text wraps onto two
lines in a narrow rail (the hairlines shrink, the text never truncates); a long list keeps its
rows only after it answered, and a Retry never shows old rows beside `Loading`.
**Loud failure of B-22.** If AD-28's real test finds that the SDK refuses a missing session,
the failed turn shows as today (the thread's `error` state with the server's message) and no
marker is drawn; if the next turn then succeeds on its own that is the end, otherwise the rerun
carries the marker (AD-28). The tester expects the error state, not the line.


### E-25 and E-28: loading and Retry, in detail (`adestia-ajouts-plugins-chargements`)

The plugins stay what they are (AD-8): no import from the shell, no new field in `PluginApi`. They draw
with the classes `adestia-ajouts-chargements` names above (`.adestia-loading`, the empty-state
classes, `.adestia-btn`); that tranche is the single source of their markup, and a plugin copies it
verbatim. The plugins' Retry is the plain `.adestia-btn` with its label and no `rotate-ccw` icon (the shell's `Failure` adds it; a plugin copies the classes, not the component). No new CSS rule in a plugin sheet unless the placement needs one, and then in the shell's
tokens only (`plugins/test/css.test.js`).

| Plugin screen | Fetch | Loading | Failure (network error, or a non-2xx answer) |
|---|---|---|---|
| E-25 hub (`renderAtelierHub`) | `/workbooks` | loading row replaces today's bare « loading… » | message « The Workshop is unavailable. » + **Retry**, which runs the hub again. The hub today never reads `response.ok`: a 500 must count as a failure |
| E-25 workbook (`renderWorkbook`) | `/workbook`, `/state`, `/layout` | same row | message « Unreadable workbook. » + **Retry**, which runs the workbook again; the raw error text (`%err`) is no longer shown. `/layout` failing alone stays tolerated, as today |
| E-28 map, page and `:::parcours` block (`mountParcours`) | the `.parcours.json` | loading row in the host before the answer | message « Unreadable route. » + **Retry**, which fetches again into the same host. The `vivant` guard still applies: a Retry answered after unmount paints nothing |

Not touched: the walking mode, the no-points state, the link view (`vue: 'lien'` shows the
same loading and failure, in one line); the native `confirm()` of E-25 (`adestia-correctifs`, AD-17).
Words are added in each plugin's `words.js` (`Loading…`, `Retry`, the two messages), `en` and `fr`.

*Texts.* `en` → `fr`: « Loading… » → « Chargement… »; « Retry » → « Réessayer »; E-25 hub « The Workshop is
unavailable. » → « Atelier indisponible. » (the sentence the screen already says: « Workshop » is the
existing English name of the Atelier, `words.js`, and stays); « Unreadable workbook. » → « Workbook
illisible. »; E-28 « Unreadable route. » → « Parcours illisible. » (the link view shows the same sentence,
Retry beside it, on its one line).

*States.* Loading and fetch-failed are the only states added; the empty states (no workbook, no points)
and the content states are unchanged. While Retry fetches, the screen returns to the loading row (the
Retry button is gone, so it cannot be pressed twice). When `/workbook` answers but `/state` fails, the
whole workbook counts as failed (state is what the ticks show). When the server is unreachable, E-32's
banner sits above the canvas and the plugin's failure block fills the body: both show, they are
independent. No role sees anything different: the owner and the user get the same blocks; on the Parcours route a 404 and a refusal
(401/403) show the message without Retry (the Atelier offers Retry on any non-2xx). The screen is reached from P-11 (E-25 from a
project folder, E-28 from a page's link); its slow-link and failed-fetch steps are P-16 step 3.

*Long content.* On a phone, in `fr`, the failure sentence wraps on as many lines as it needs and is never
truncated; **Retry** sits under it, full width of the block, not beside it. The wording and the trigger
of E-32's banner belong to its own tranche, and the P-16 step 3 text is the epic's: this section adds
neither (reviewed and declined, so the next reading does not raise them again). The « as built »
remarks further down describe the base branch before `adestia-ajouts` and are left as they are, as
E-25/E-28's notes above say.
The tile information call (`tileInfo`) is not a screen and stays silent on failure.

Roles: **Retry** is open to everyone who can open the screen, and the Atelier's two screens offer it on any non-2xx answer, 404 included; the Parcours screen leaves it out on 404 and on a refusal (401/403), as said above. No route tells an owner from a user (matrix above): E-32 and E-33 are the same for both,

the agent touches neither, and no calling agent sees them. There is no new role. States are drawn in the four skins, `en` and `fr`, light and dark, desk
and phone (AD-20).

### E-10 and E-33 in `adestia-ajouts-mcp`

**E-33, the confirmation.** The owner presses **Remove** in the action bar of an opened server (E-10;
the button exists only for an editable, saved server, as today). A `Sheet` opens, modelled on
`NamePrompt`'s footer (Cancel on the left, the action on the right); on a phone it is the bottom sheet.

```
desk / phone (bottom sheet)
┌ Remove server?                         ✕ ┐
│                                          │
│ “github” will no longer be wired.        │
│ Its declaration is deleted from this     │
│ instance.                                │
│                                          │
│                  [ Cancel ]  [ Remove ]  │   Cancel neutral, focused; Remove danger
└──────────────────────────────────────────┘
```

- Texts (`fr` in brackets): title "Remove server?" (« Supprimer le serveur ? »); body "“%name” will no
  longer be wired. Its declaration is deleted from this instance." (« « %name » ne sera plus branché.
  Sa déclaration est supprimée de cette instance. »), the name set in the body's strong text and
  never truncated (it wraps); buttons "Cancel" / "Remove" (existing keys, « Annuler » / « Supprimer »).
- **Cancel, the ✕, a click on the scrim and Escape all keep the server**: nothing is sent, the declaration
  and the draft are as they were, and focus returns to **Remove** (the shared focus scope's return).
- **Initial focus is on Cancel**, not on the ✕ that the scope would pick first: an element marked
  `data-autofocus` inside a scope takes the initial focus (`ui/focus.ts`, AD-31); Tab stays trapped as in
  every sheet. Enter on the focused Cancel cancels; **Remove** is never the default.
- **Remove**: the sheet closes at once (a second press is impossible), then the existing `DELETE
  /api/mcp/servers/<name>` runs. Until the server answers, E-10's own **Remove** button is disabled
  (busy, as Save is while saving), so E-33 cannot open again over a request in flight. Success: `useDeclaration.remove` leaves the opened server (`onOpen(undefined)`, back to the list) and refetches. Focus does not return to **Remove** after a confirmed removal (the button is disabled while the request runs; on failure it is enabled again but focus is not restored to it). Failure: the
  sheet stays closed and the error shows in the action bar of E-10 as a failed save does today
  (`role="alert"`); the owner may press Remove again, which asks again.
- Failure text: the message of the request helper (the strings Adestia writes are translated, Q-4), in the same alert a failed Save uses.
  With an answer from the server: its `error`, else `en` "request failed (%n)", `fr` « la requête a échoué (%n) »
  with the HTTP status. With **no answer at all** (server down, VPN cut) there is no status: the alert shows
  the browser's own network message (for example "Failed to fetch": it comes from the browser, in its language, and is not a defect), and
  « la requête a échoué (0) » / "request failed (0)" when the browser gives none. No new string.
- Vocabulary: the `fr` title and button both say « Supprimer » (« Supprimer le serveur ? » / « Supprimer »),
  the word of E-10's existing Remove label, so the sheet answers the button that opened it; « Annuler » for
  Cancel. B-20 is written in English, where one word, "Remove", serves both.
- E-33 states: it has no loading, empty or offline state of its own (the sheet holds a name already on
  screen, and the choice sends nothing until Remove). If the server is down when Remove is pressed, the
  DELETE fails: the alert above, and the offline banner (E-32) shows too, independently. Permission: the
  sheet opens only from a Remove button that exists, so there is no denied state. Long name: wraps.
- The sheet is local state of `ServerDetail`, not in the address: a reload cancels it. Same for owner and
  user (no route tells them apart); the agent never sees it.

**E-10, loading and failure.** The list's data is `GET /api/mcp/servers` (the declarations); the health
of each server (`GET /api/mcp/status`) stays what it is, a decoration that is silent when it fails ("no
report, no panel"): it has no loading state and no Retry.

| Situation | E-10 shows |
|---|---|
| declarations not answered yet (list, or an opened `#/settings/mcp/<name>`) | the heading stays; under it the shared loading row ("Loading…"); no tiles, no "None wired yet", no "Add a server" |
| declarations failed (first fetch) | the heading stays; the shared failure block: the message the request helper gives and **Retry**; no tiles; Retry shows the loading row again and fetches again |
| declarations answered | as today |
| a refetch after Save or Remove | the screen keeps what it shows (no loading row); a failed refetch is silent, as today |

Texts: `en` "Loading…" / `fr` « Chargement… » (existing key); the failure block shows the request helper's
message (an `error` from the server as sent; otherwise `en` "request failed (%n)" / `fr` « la requête a échoué (%n) »;
with no answer, the browser's network message) and the button `en` "Retry" / `fr` « Réessayer » (the key
`adestia-ajouts-chargements` adds, AD-29; E-10 adds none).

Also: if the first fetch fails because the server is down, the failure block and the E-32 banner show
together (independent, as E-14). An opened `#/settings/mcp/<name>` whose name is not among the answered
declarations (removed from another tab) shows the list as today, no new state. A read-only or shadowed
declaration has no Remove button (hidden, not refused). Many or long-named servers wrap in the tiles as today.

States of E-10 after the tranche: list, empty, health tones, needs-auth, connected/not, shadowed,
read-only, saving/saved/failed, loading, fetch-failed with Retry, and the E-33 confirmation. Nothing
else changes; the shared parts are those of `adestia-ajouts-chargements` (AD-29).

## Target states of `adestia-pages`

Written at the framing; each tranche moves its rows into the States table above. The look is
that of the charter (`docs/charte.md`: paper-cold shell, the skin is the persona, Linear/Notion/Raycast
for density, icon on every action, one dialogue sheet); the **mockups** in `docs/maquettes/`
show it and are what Monsieur judges: `blocs-avant-apres` (each block before/after with its variants),
`reglages-formulaires` (E-6 and E-35), `galerie-deplacement` (E-34, the move controls, the drop line),
`sections-colonnes` (a page with sections and columns, desk and phone), `etat-projet` (the full
status page from the template, with the candidate project blocks). Light and dark, 1440 and 390 wide.

| E-n | Adds | Notes |
|---|---|---|
| E-4 (editing) | **Move up / Move down** on the block bar, keyboard move (focus on the bar, `Alt+↑/↓`), touch move, a live region "Moved to position 3 of 7", the drop line; `Alt+←/→` (in/out of a container), the drop line inside containers and the refusal of a drop (built, tranche 3) | The grip and its pointer drag stay; at page level no drop is refused, only a drop inside a container can be (see the "Drop refused" and "Containers" states below). The block bar reads, in order: grip (`Move`), **Move up**, **Move down**, **Move out of the container** and **Move into the next container** (arrows, shown only when they apply), `trash-2`, settings (the existing "Leave the parent block" button, hidden at the page level, sits before `trash-2`). States in "E-4 move and E-34, states" below |
| E-4 (reading and editing) | `section` (title, fold control, optional icon) and `columns` (2 or 3, stacking under 820 px) | built (tranche 3): reading draws a section (a heading button with a chevron and the optional icon; folded when the file says `closed=fold`, unfolded or folded again by a click that is local to the screen and writes nothing, also on a read-only page) and a band of columns side by side; the editing view draws them with dotted edges, "COL n" labels and a "Drop here" lane in an empty column, the settings of a band choose 2 or 3 columns (going back to 2 is refused while the third holds blocks). A page without containers is drawn as today (B-31) |
| E-6 | redrawn: grouped fields, labels in the user's language (closes Q-3 for blocks), variants as small pictures, live effect, **Edit data** | tranche 2; same popover, bounded as now |
| E-34 | gallery sheet titled **Add block** (bottom sheet on a phone): search field, blocks in groups (Text, Data, Layout, Project, plugins' own group), a card each with a picture and one line; keyboard: arrows, Enter inserts; a block with variants shows them as small pictures on its card and the chosen one is inserted (the same pictures as E-6). Opened by **Add block** in the editor bar or by "Browse" in the `/` menu (a row of E-4's slash menu, whose last item it is) | tranche 1 lists the blocks that exist; later tranches add theirs. States in "E-4 move and E-34, states" below |
| E-35 | form in the shared sheet: one row per figure/phase/item, add, remove (named `trash-2`), reorder with the same move controls, fields typed (text, number, date, link; no status column, see "E-35 as built"); validation said under the field; **Raw** switches to the lines | tranche 2 |
| E-36 | sheet opened from E-3: the shipped templates as cards (picture, name, one line), a title field, **Create**; the page is written in the open folder by the same write path as an edit, then opened in E-4; states: empty (no template shipped: the button is hidden), name already taken (said under the field), write refused (the shared error line) | tranche 4. No "blank page" card in this tranche; the core seed « New page » (B-nouvelle-page-1) was added later, see « No template » below |
| E-31 | redrawn blocks and the added project blocks, chosen on `etat-projet` | tranche 4; the amber/late rules of E-31 stay |


### E-4 move and E-34, states (`adestia-pages-deplacer`)

Texts are in `en` and `fr` like the rest of the shell.

| State | E-4, moving | E-34, gallery |
|---|---|---|
| Normal | the block moves one place; the live region says "Moved to position 3 of 7" (a note shown for a few seconds, no toast) | cards as described above; the card under focus is marked, Enter or a click on a card inserts at the insertion point and closes the sheet (no separate confirm button); **x** and `Escape` close it without inserting; the search field reads "Search a block…"; each card shows its name and one line, e.g. "Pages of one kind, listed where you put it." for Content |
| Empty | a page of one block: the move controls are disabled (a disabled button, not hidden); a page of zero blocks has nothing to move, and **Add block** opens the gallery, which inserts at the end of the page | search with no match: `search` icon, "No block called "gantt"", "Try "timeline", or clear the search to browse everything." No "nothing to list" case: the core blocks always exist |
| First / last block | **Move up** disabled on the first, **Move down** on the last; `Alt+↑/↓` does nothing and the live region says "Already first" / "Already last" | — |
| Loading | none: the move is local | none: the list is local; a card's picture is drawn with it |
| Image absent | — | a plugin without `image` gets a neutral card picture (generic bars); the name and the line still show |
| Error | a failed save after a move is E-4's `failed` state: the save status says "Not saved" with E-4's existing **Retry**; the moved order stays on screen until Retry succeeds or the page is reloaded, which shows the order the file holds | an insertion refused because the page was written elsewhere says "The page changed." with **Reload** (the existing banner); the sheet closes at the moment of the insertion attempt, not before (a write by the agent while the sheet is open changes nothing until then); nothing is inserted |
| Offline | the move is an edit: it follows the offline banner (E-32) and E-4's save states unchanged | same: the sheet opens, the insertion is an edit; the banner says "The server is not responding" (E-32) |
| Read-only | no move controls, no grip, no shortcut: the page has no **Edit** (E-4, read-only) | **Add block** is absent and so is "Browse" in the `/` menu (E-4 not in editing) |
| Extreme content | a long block title is truncated on the bar, never pushed off | names and lines are truncated to one line each (`text-overflow`), the full name in the card's accessible name; dozens of cards scroll in the sheet; the search ignores case and accents |
| Phone | move controls on each bar stay reachable (44 px); a long press (400 ms) on the grip lifts the block (the dragging style, no haptic), a drag then moves it, moving away before 400 ms or releasing without moving cancels | bottom sheet, 80 % of the height, the search field on top, closing with the soft keyboard open first closes the keyboard |
| Drop refused | a drop that breaks the depth rule (a section into a section or a column, columns into a column) keeps the drop line, drawn in the danger colour with the reason beside it — "Too deep: a section or columns cannot go inside a column, nor a section inside a section" — and says it in the live region; nothing is written. `Alt+→` with nothing after the block that can take it says "Nothing after it can take the block"; `Alt+←` at the page level says "Already at the page level" (the Layout group of the gallery holds Section, Columns, Line break and Image gallery) | — |
| Containers | `Alt+→` takes the block into the section or the first column of the band that follows it, `Alt+←` out to just after its container; **Move out of the container** and **Move into the next container** do the same on the bar (the first only inside a container, the second only when a container follows); **Move up / Move down** at the edge of a column cross to the neighbouring column of the band, which is how a phone moves a block between columns without a drag; the drop line goes inside the section or column under the pointer, an empty one taking it at its top. Moving a container moves its content | — |

Card names as written, core: Content, Callout, Figures, List, Table, Section, Columns (the `columns` container; no card for its `col`),
Line break (the existing `:::row`, called Columns before the container took that word; `fr`: Saut de ligne), Image gallery; with `project-management` enabled: Timeline, Sub-projects (the `subproject` block); a
plugin block with no record shows its identifier as name, the plugin's id as group and no line. The picture is the block's `image`.

## The plugins' screens, as built

Screens E-22 to E-31, after `adestia-qualite-plugins` (which follows the charter tranche:
tokens, `.adestia-sheet*`, `.adestia-icon`, `--z-sheet` and `--on-accent` of `docs/charte.md`
§§ 2 and 4 exist). **B-1 bound the tranche**: what a plugin does, its routes, its API, its
manifests, the prompts its ✦ buttons send to the agent and the files it writes did not change.
What changed is what is seen: the colours and sizes it reads, the form of its dialogs, the
name of its backs, and the language of its words. No state, control or screen was added or
removed; no screen was redrawn (there is no mock-up: each screen keeps its layout, and the bench
captures of § "Captures" are the reference). Where `docs/charte.md` says otherwise, this
section wins for plugin screens. The rules below are the ones the screens keep now: the token
rules live on in the header of `plugins/test/css.test.js`, which `npm run test:plugins` runs
over every plugin that ships a `web/` folder (a test compares its `CHECKED` list to those
folders), and the words in `plugins/test/words.test.js`.

### Tokens (B-9, Q-17, Q-16, Q-18)

A plugin stylesheet reads the shell's tokens by their names and defines **no** custom property
that merely renames or copies one. The vocabularies to remove, with the shell name they take:

| Plugin name (where) | Becomes |
|---|---|
| `--ink`, `--ink-soft`, `--ink-faint` (atelier, parcours) | `--text`, `--text-muted`, `--text-faint` |
| `--line` | `--border` |
| `--bg`, `--surface2`, `--sink` | `--surface`, `--surface-soft`, `--surface-sunken` (atelier's `--surface2` was `--surface-sunken`: it takes that one) |
| `--f-body`, `--f-title`, `--f-mono` | `--font`, `--font-title`, `--font-mono` |
| `--r`, `--r-s`, `--r-m`, `--r-sm`, `--r-xs`, `--r-ctl`, `--r-lg`, `--r-micro` | `--radius`, `--radius`, `--radius-lg`, `--radius-sm`, `--radius-sm`, `--radius-ctl`, `--radius-lg`, `--radius-micro` |
| `--accent-lo`, `--on-solid`, `--good`, `--crit`, `--warn`, `--proj`, `--agenda`, `--shop` | `--accent-quiet`, `--on-accent`, `--success`, `--danger`, `--warning`; `--proj` and `--agenda` were `--accent`; `--shop` was `--text-muted` |
| `--shadow-lg: var(--shadow)` (atelier) | the shell's own `--shadow-lg` |
| `--scrim`, `--on-solid: #fff` (atelier) | the shell's `--scrim` and `--on-accent` |

*Text on a tone* uses the charter's `*-text` twins (`--danger-text`, `--success-text`,
`--warning-text`, `--accent-text`) wherever a plugin sets a tone as a text colour (Q-13); a
fill keeps the bare token. A plugin's component parameter that carries a *meaning* rather than a
copy stays and is defined once in its own sheet: voyages' type colours (`--v-*`, `--tile-color`,
`--ic`), meals' `--meals-hue`, todo's `--who-color`, atelier's domain palette if it differs from
a shell token after the rename (they are derived from the accent on purpose; the colour *means*
something on a cutting diagram), parcours' `--proj` "you are here" hue (`--adestia-hue-indigo`,
kept). Such a definition names a hue or a derived mix of tokens (`color-mix(in srgb,
var(--accent) …, var(--surface))`), never a literal colour.

Rules the stylesheets of `plugins/*/web/*.css` keep afterwards (they are the exit's greps, and a
test, `plugins/test/css.test.js`, holds them):
1. every `var(--x)` without a fallback names a token that `tokens.css` defines or a parameter the
   same stylesheet defines (so `--on-accent`, `--text-xs`, `--radius-md`, `--lc` can no longer be
   used undefined);
2. no custom property whose whole value is `var(--<semantic shell token>)` (an alias); a hue renamed by its meaning (`--v-maison: var(--adestia-hue-ambre, …)`) is a parameter, not an alias;
3. no `#hex`, `rgb(`, `rgba(`, `hsl(` outside a `var(--x, <fallback>)`; `color-mix(…, #000 …)`
   is a colour in the dark too: `color-mix(in srgb, var(--text) 45%, transparent)` instead; text on
   a filled tone is `var(--on-accent)` (todo's four `#fff`);
4. no `999px`: `var(--radius-pill)`;
5. every `outline: none` sits in a rule that also paints a ring (`box-shadow: 0 0 0 2px …`), or
   goes: the global `:focus-visible` rule of the charter then shows (todo's three, E-22);
6. font sizes are the charter's steps (`--text-2xs` … `--text-2xl`), a literal size moving to the
   nearest step (at most 1 px visible, as in the shell); the sizes inside a drawing made in
   JavaScript (atelier's SVG `font-size="11.5"`, the map's canvas) are drawing units, not CSS, and
   stay;
7. `@media` widths: `820px` (`--breakpoint-mobile`, which a media query cannot read) is the
   only phone breakpoint; the 520, 560, 640, 720 and 900 px queries of plugin sheets are **kept**
   (written in AD-14 as kept, with this reason): moving them changes the layout at in-between
   widths, a visible redesign the mandate does not ask for.

Reading the tokens in the overlays: atelier's and voyages' dialogs are attached to
`document.body` (outside `.atelier` / the page), where nothing inherits; tokens live on `:root`, so
they resolve there too, and the bridge that "armed" the overlays disappears with the aliases.

### Dialogs (B-9, Q-10, Q-11)

*Sheets.* The three modals — E-25's piece (`.atelier-modal`), E-26's card (`.vmodal`), E-29's dish
(`.meals-modal`) — become the shared sheet: markup `.adestia-sheet` (scrim) > `.adestia-sheet__panel`
> `__head` (title, then a close icon button `x`), `__body`, `__foot`; the content inside is each
plugin's own, unchanged. Behaviour is the charter's: `role="dialog"`, `aria-modal`,
`aria-labelledby` the title; Escape and a click on the scrim close; focus goes to the first
control, Tab wraps, focus returns to the opener. Because a plugin imports no shell code (AD-4,
AD-8), each plugin that opens a sheet carries its own copy (« the plugin's sheet » in this document) of the ~30 lines doing so
(`web/sheet.js` in atelier and voyages, the same few lines in an effect in meals' React view),
written to the three-line contract of `skills/plugin-author`. The close button is the icon `x` with
`aria-label` « Close » (translated, one word the three plugins already say: voyages' « Close »
button is the footer's, which stays). The sheet's phone form (bottom sheet from 820 px down) comes
with the classes: the plugins add no breakpoint for it. The close button of the sheet's head is
the one control the shared form brings (the atelier's piece and meals' dish sheets had none; Escape
and the scrim already closed them): it is the sheet, not a new function, and it is shown to
Monsieur as such.

*Full-screen modes are not sheets, and are kept so* (reason: a bench-mode view and a camera need the
whole screen; a 520 px panel would defeat them): E-25's bench mode (`.atelier-full`) and E-30's camera
(`.scan-overlay`). They take the same behaviour contract — `role="dialog"`, `aria-modal`, Escape,
focus returned to the opener — a surface from the tokens (`--surface`; the camera's letterbox
`--surface-sunken`, no `#000`), `z-index: calc(var(--z-sheet) + 1)` (they stay above a sheet, as 60
sat above 50 today), and a close control that names where it leads (§ Backs). E-28's walking HUD is
not a dialog: it is a mode of the map, left as a layer on the map.

*Close glyph (Q-11).* `✕` and `×` in plugin controls give way to the `x` icon (`<svg
class="adestia-icon"><use href="#adestia-i-x"/></svg>`, from the shell's sprite, which is on the
page; a plugin may use any icon of the charter's closed list and none outside it). Decorative
emoji in plugin chrome give way to the same closed sprite list or to their visible word
(AD-24 d): page links use `file-text`, todo notes and attachments use `pen-line` and `paperclip`,
journal archives use `archive`, and warnings use `triangle-alert`. Each keeps its visible name
or `title`. Follow, walking mode, trip hints and Done keep their words without an emoji.
Content marks stay: an author's or engine's `ico`, trip item and travel/weather types, journal
and media-type fallbacks, and `⛰` on a route card. `✦` and `✓` are typographic glyphs of the
plugins' vocabulary, not emoji. A **tile icon** declared in a manifest stays.

### Backs (B-9, Q-12)

A *back* is a control that leaves a level of the plugin or a mode. Every one names where it leads;
none is removed; no target changes. At v0.88.0 these are all of them in E-22 to E-31:

| Screen | Control (today) | Leads to | Becomes |
|---|---|---|---|
| all plugin views | the shell's `‹ Back` | Home | `‹ Home` above plugins and E-20, translated (`t('Home')`) |
| E-22 | `todo-back` « ‹ » (`aria-label` « Back ») in the task sheet's header | the todo list it was opened from | the icon `chevron-left` then the visible word of the list screen: « Todo » (`t('Todo')`, as the list's title says it); `aria-label` is the same words |
| E-24 | `journal-back` « ‹ Journals » | the journals list (`#/journal`) | unchanged in words (it already names its destination); its `‹` glyph becomes the `chevron-left` icon, like its sibling |
| E-25 | `#atelier-close` « ✕ » of the bench mode | the bench it was opened from | `x` icon + « Leave the bench mode » / « Quitter le mode atelier » |
| E-25 | the shell breadcrumb the atelier publishes (`crumbs`) | each level | unchanged (names already) |
| E-28 | HUD `✕`, titled « Quitter le mode balade » | the map | `x` icon + visible word « Leave walking mode » / « Quitter le mode balade » (the title's words, now the label) |
| E-30 | the camera's « cancel » and `×` per code (`.scan-cancel`) | the composer / the basket | the cancel keeps its word; it gains `aria-label` where it has none; the per-code `×` keeps today's `aria-label` « Remove <code> », not a back |
| E-26, E-29, E-25 piece | the sheet's close button | the page beneath | `aria-label` « Close »; voyages' footer « Close » stays |
| E-23, E-27, E-31 | none | — | none (E-27's `✕ dismiss` dismisses a candidate and keeps its word, `lp-quiet ✕` clears a search and gets `aria-label` « Clear »: actions, not backs) |

Drawn like the shell's back (pages tranche: a ghost small `.adestia-btn`, `chevron-left`, the
destination's name): a plugin's back is `<button|a class="adestia-btn adestia-btn--ghost
adestia-btn--sm">` with the icon and the word, so the product has one shape for a back. (This is
the one place a plugin takes the button classes; see Kept.) A back with an icon and a word never relies on the icon alone (colour or glyph alone is not a name).
`‹` characters leave plugin controls. Nothing is added as a *control* (but the sheet's close button); a word is added only where
a control had none (the todo back, the two full-screen exits).

**Names used for the screens** (one name each, for docs and for the tester): E-23 *Planif* (its tile
says « Schedules » / « Planifications »); E-27 *Listening post* (folder `veille`, « poste d'écoute »);
E-30 *Scan overlay* (the composer button says « Scan barcodes » / « Scanner un code-barres »;
« lecteur de codes » in the plan); E-29 *Meals page layout* (« frise », the day-by-day strip); E-31 the
`:::timeline` block and the `:::subproject` block (its status pills are `project-status`).

**Exact words of the names given to backs and exits** (the words the tester reads; `en` / `fr`; the
`fr` is *vous*, and a skin does not touch a plugin's words):

| Control | `en` | `fr` |
|---|---|---|
| E-22 task sheet back | « Todo » | « Todo » (the table's word for the list's title, today) |
| E-24 journal back | « Journals » | « Journaux » |
| E-25 bench mode exit | « Leave the bench mode » | « Quitter le mode atelier » |
| E-28 walking HUD exit | « Leave walking mode » | « Quitter le mode balade » |
| every sheet's close button (`aria-label`) | « Close » | « Fermer » |
| E-27 search clear (`aria-label`; the candidate's `✕ dismiss` keeps its visible word « dismiss » / « écarter » and gets only the icon) | « Clear » | « Effacer » |
| E-30 per-code removal (`aria-label`, as today's `Remove <code>`) | « Remove <code> » | « Retirer <code> » |
| E-30 overlay buttons | « Cancel » / « Add to message » (« Add 3 to message ») | « Annuler » / « Ajouter au message » (« Ajouter 3 au message ») |

The two E-30 buttons say English today on every instance (`scanner.js` has no table; the « Add N to message » sentence keeps its `%n`); the table
fixes it, and the French above is the only new French of the tranche beside the atelier's (which is
today's).

**Sheets and modes — how each opens and closes** (the sub-states of E-22, E-25, E-26, E-28, E-29,
E-30; the tester presses Escape on each):

| Sub-state | Of | Opened by | Closes by | Focus returns to |
|---|---|---|---|---|
| Task sheet | E-22 | opening a task | its back; it is a view, not a dialog (Escape does nothing, as today) | the task row |
| Piece sheet | E-25 | a piece's name in a cut list | Escape, scrim, `x` | the piece's name |
| Bench mode (full screen) | E-25 | the bench-mode button | Escape, its exit button | the bench-mode button |
| Card sheet | E-26 | a card (click) | Escape, scrim, `x`, footer « Close » | the card |
| Walking HUD | E-28 | the walk button of the map | its exit button (Escape also, as a mode of the map) | the walk button |
| Dish sheet | E-29 | a dish card | Escape, scrim, `x` | the dish card |
| Camera overlay (full screen) | E-30 | the composer's scan button | Escape, « Cancel » | the composer's scan button; on a phone, where the fold has removed it, the composer's field |
| Reset question | E-25 | the layout reset button | Escape, scrim, *Cancel*; *Discard my layout* confirms | the reset button |
| Refusal sheet | E-26 | a refused or impossible gesture | Escape, scrim, *Close* | the card |

**States.** Loading, empty, error and conflict are today's, redrawn by tokens (the list per screen is
in § States above). *Offline*: no plugin has an offline state and none is added (an open shell that
loses the network shows each plugin's error state or the stale view, as today; the offline banner E-32 is
the shell's and needs nothing from the plugin: it is drawn above the canvas, and the plugins' `fetchImpl` is observed). *Permission refused*: no plugin screen checks a role, so there is none; the one refusal
a plugin screen shows is E-30's camera permission, said in the composer (`scanner unavailable` /
« scanner indisponible »), as today. *Extreme content*: a very long task, trip, piece or dish name
truncates with an ellipsis and a `title`, never pushes a control out of its row, in the plugin's
sheet as in the shell's; a list of a hundred rows or a sheet body taller than the screen scrolls its own region
(the sheet's body), not the page, and a sheet's head and close button stay in view. Absent states
(E-25's and E-28's loading and error, E-26's, E-30's in-overlay error and E-31's, per the "Lacks" column;
E-30's overlay is only built once the camera is granted, so a refusal never reaches it and is said in the
composer) stay absent, each for that reason: B-1 allows a new loading state only where `docs/parcours.md`
names it (E-2, E-14); they are recommendations. *The text of a state* is today's string in the plugin's table
(`en` key, `fr` value) and the reference for the tester is that table and the bench captures, not a copy of
them here: copying them would make a second table to keep in step. The English words of the atelier are
written by its task, one English sentence per current French one, short, in the register of the
shell's own English; they are reviewed on the captures.

### Language (B-8, Q-8)

Every word a plugin draws goes through its `t()` in the instance's locale, in `en` **and** `fr`;
the plugin's French table says *vous* (Q-6's register rule), never *tu*. What the audit found, to be
closed by the tranche, each by the plugin's own word table (AD-8: tables stay copies, one per plugin):

- **atelier** (E-25): the only plugin with no locale at all — about 200 lines of French literals in
  `app.js` (hub, tabs, cut lists, blueprints, bench mode, errors, legends, the modal), `view.js`'s
  tile text and the SVG captions. A new `web/words.js` holds an English table keyed by the English
  sentence with the exact current French as its `fr` values (so a French instance reads the same
  words as today, B-1), `view.js` builds `t(key, vars)` from `api.locale` and hands it to the
  engine (`createAtelierApp({ …, t })`), and every literal passes through it, including the
  `title=`s, the `placeholder`s, the SVG `<text>` and the legends; `esc()` stays on user content.
  What reaches the screen from `regles.js`/`convert.js` is none: the view imports `normalise` and
  the rule helpers, not `valide`, whose messages go to the CLI and MCP tools (kept French: they are
  not a screen; the tranche checks the import list by `git grep` and writes it down).
- **parcours** (E-28): `carte.js` (29 strings: HUD, « 🧭 Suivi », profile captions, errors) is French
  only; `blocks.js` and `view.js` choose between two literals by `api.locale === 'fr'`. The
  strings go through one table (`web/words.js`) — the existing `table(locale)` of `blocks.js`
  grows into it.
- **project-management** (E-31): `blocks.js` (26 strings, empty-state sentences included) and
  `model.js` carry French literals with no `t()`; a table is added. The status words *Green, Amber,
  Red* are the owner's domain words (`model.js`) and stay as written (B-1).
- **voyages** (E-26): 108 multi-word literals, 47 through `t()`; those outside are moved in
  (the `🖐` legend, `📄 See the page`, the tray's foot, error sentences).
- **todo, journal, listening-post, meals, planif, scan** (E-22, E-24, E-27, E-29, E-23, E-30):
  already pass through a table; the tranche audits each file for a literal beside it (an `aria-label`,
  a `title`, a placeholder, a toast-like inline message) and moves it in.
- **Register** (Q-6): two *tu* lines are in French tables today and become *vous*: listening-post
  `'in your sources': 'Dans tes flux'` → « Dans vos flux », meals `… pendant que tu la lisais …` →
  « … pendant que vous la lisiez … ». The prompts the ✦ buttons send to the agent (`briefPrompt`,
  `extractPrompt`, planif's `api.ask`) are not words of the screen: they are the agent's input, in
  code and not in a table, and they stay as they are (B-1; one says *tu* to the agent — recorded
  as a recommendation, not changed here). A test (`plugins/test/words.test.js`) reads every
  plugin's French table (read as the shell reads it, through the manifest's facet modules — the test already does) and fails on a *tu*, *te*, *ton*, *ta*, *tes*, *toi* or apostrophe-elided *t'* (`t’`)
  outside a quotation, and on a sentence a plugin says with no French entry, or an entry nobody says (the English text is the
  key, so `en` needs no table); the test already covers both for the plugins that have a table, the atelier joining
  it with its table; the *tu* rule is in it too, and its list of exceptions (`TU_A_CORRIGER`) is empty.
- **Format sentences** that join a value and a word (`%n late`, `from %n`) keep their `%` placeholders:
  the table is the only place a sentence's word order is decided.

### Per screen

- **E-22 Todo.** States as today: loading, empty (no list, no task), error, conflict, task sheet.
  Tokens: `app.css` has no alias but four `#fff` (checked box, assignee chip, `hot` rail button) →
  `--on-accent`; three `outline: none` (`.todo-new__title`, the rail's input, `.todo-block__add
  input`) → the global ring; the `:::todo` block (`blocks.js`) is the same sheet's classes. The task
  sheet is not a modal (it replaces the list inside the plugin): it keeps its place and gains the
  named back. Roles: any signed-in person; ticking a task writes `done:`.
- **E-23 Planif.** Loading, empty, error, clock off; per note, the **switch** (`input.adestia-toggle`,
  `type=checkbox role=switch`, charte § 4 Field, laid out as a Setting row: title left, switch right, 44 px
  minimum, the badges and the cadence staying in `planif__row`). It is named by the note's title
  (`aria-labelledby`), reached and flipped by keyboard (Tab, Space), and on in the note's active
  state. The word « suspendue / suspended » stays beside it: state is never carried by position and
  colour alone. States of the switch: *rest*; *saving* (`disabled`, `aria-busy=true`, a second click ignored
  until the answer; no spinner); *refused or failed* (the switch returns to its previous position, a line
  under the row says why in `--danger-text` with the `circle-alert` icon, linked by `aria-describedby`;
  « note gone » and « changed since you read it » each have their sentence, and the list is read again).
  A note with no frontmatter keeps its switch; the core refuses it (422, no head is ever created) and the refusal line says the note has no header to change. A closed note (`done:`/`expired:`) has no switch, as it had no button: its badges say its state. An invalid
  note keeps its switch and its problem sentence. When the clock is off the switch still writes, and the head
  line « clock off — nothing will run » stays. The « ask to suspend / resume » buttons are gone (the switch
  replaces them); « ＋ Ask for a new scheduled turn » stays and keeps its prompt. Desk and phone, light and
  dark, `fr` and `en`: the switch is seen on every row; after a reload its position is read from the file.
  No new component, no new token (gardien: `existant`; one line « busy » is added to the charte's toggle).
  Words through the table: the new sentences (switch name, saving, the two refusals, generic failure) in both languages.
- **E-24 Journal.** Loading, no journal, empty journal, conflict, editing (the lent editor);
  `‹ Journals` as above; the add button's `+`/`×` toggle (`journal-add__plus`) become the icons `plus`
  and `x`, keeping its `aria-expanded` meaning.
- **E-25 Atelier.** Hub, empty (« Aucun workbook… » → in both languages), per-section empties, bench
  mode, piece sheet. The engine's style bridge goes (the aliases of the table above, 38 uses); the
  piece modal becomes a sheet; the bench mode takes the contract above. Inline `style=` attributes
  in the engine's markup that hold a colour (`app.js` 487, 499, 513, 649, 1012: `background:none`,
  `var(--shop)`, `var(--warn)`) move to classes of `atelier.css` using tokens or the domain
  parameters; no literal colour remains in `app.js` either (`git grep` on `app.js` for `#hex` and
  `rgb(` is zero outside SVG attributes that read `var()`).
- **E-26 Voyages.** Loading, no trip, empty tray, card sheet, dismissed list; the sheet replaces
  `.vmodal` (scrim `rgb(8 11 18 / 55%)` + blur goes: one scrim); drag-to-confirm and the buttons'
  words unchanged; ten literal colours → type-colour parameters from hues.
- **E-27 Listening post.** Loading, empty, no sources, error, conflict; `✕ dismiss` keeps its word and
  loses the glyph for the icon; the search's clear control gets its `aria-label`.
- **E-28 Parcours map.** Map, no route in the address, no points, walking HUD; `parcours.css`'s
  second vocabulary (37 uses) removed; the map's tiles are third-party images and stay unthemed (as
  the stylesheet says); the empty marker « Parcours… » / « Route… » comes from the table. The
  page's `.parcours-dans` back-link line (`parcours-page`) names its destination: it already reads
  « in <folder> » and stays.
- **E-29 Meals.** Loading, empty, conflict, dish sheet; two literals (`#000` in the scrim, the
  shadow's `rgb(0 0 0 / 25%)` fallback) go; the dish sheet gets its close button (Escape and the
  scrim already close it today; the button is part of the shared sheet's head, see Dialogs).
- **E-30 Scan.** Camera live, codes listed, camera failure said in the composer; full-screen
  overlay as above; `999px` and `#000` go.
- **E-31 Project-management blocks.** Timeline and status pills; `999px` pill → `--radius-pill`; the
  `#fff` the stylesheet's own comment explains is replaced by the tone's text twin.

**Roles, per screen.** Owner and user see the same. Reads / writes: E-22 reads and writes (ticks
`done:`, edits the task fields, adds a task); E-23 reads and writes `enabled:` (P-12; its « new » button asks the agent, which
writes the rest); E-24 reads and writes (adds and edits entries); E-25 reads and writes (`workbook-state.json`,
`workbook-layout.json`); E-26 reads and writes (`voyage-state.json`); E-27 reads and writes (drops a
link, dismisses, restores); E-28 reads; E-29 reads and writes (reorders, sets aside, guarded by a
revision); E-30 reads the camera and writes nothing but the composer's text; E-31 reads. No control is
*hidden* by role and none is *refused* by role: the product has no role check on these screens (E-30's camera
refusal is *shown*, in the composer; E-23's clock-off state is *shown*, as a sentence, and the screen writes nothing but a note's `enabled:` line). The
agent writes through each plugin's API or MCP server and sees none of them as a page; the calling
agent and the developer have no plugin screen of their own (the developer sees them through the
bench captures).

### Captures (the exit's proof)

`bench/scenarios/plugins-matrix.mjs` (`npm run build`, then `node bench/scenarios/plugins-matrix.mjs`;
`BENCH_OUT` names the folder, `BENCH_SKINS` narrows the skins, `BENCH_URL` plays one skin and language
on an instance already running; it starts its own otherwise) plays the bench's `plugins` seed: for each
of the four skins × `en` and `fr` × light and dark × desktop (1440×900) and phone (390×844), one
capture per plugin screen, plus each state the screen lists that the seed can show (the task sheet,
an open sheet of voyages, meals and atelier, the atelier bench mode, the walking HUD, the scan overlay
with the faked camera stream), and a keyboard check per dialog: press Escape, assert it is closed and
that focus is back on the opener. The language check is a scan in the same module: on an `en`
instance, no text node of a plugin screen contains an accented letter or one of a short list of
French stop-words (« le », « la », « des », « pour », « avec ») outside the seeded user content; on
`fr`, none of the English counterparts of the plugin tables. What the seed wrote (and the examples a
plugin ships) is content, never read as an interface word. It exits 1 naming each failing state.
The pictures are then LOOKED at, and what they showed is under « What the captures found » below.

**What the captures found** (the matrix takes 608 pictures, 19 states on each of 32 variants; every screen
and state was looked at, in light and dark, on desk and phone, across the four skins and both languages):

- *Fixed, in the plugin's own sheet.* E-26's card sheet came out half off the screen on a phone: the
  shell folds its panes with a `translateX(-50%)`, and a fixed element inside one is fixed to that pane,
  so `voyages/web/sheet.js` now carries its scrim to the body while it is open and puts it back on
  closing (the view closes it when it unmounts), and its panel keeps the `voyages` class its rules
  are scoped under (a document link in the sheet had come out in the browser's blue). E-30's panel
  with « Cancel » and « Add to message » was pushed below the screen by a tall camera image
  (`scan.css`: the video takes the space left and may shrink). E-29's dish sheet filled the shell's
  fixed 720 px for three lines (`meals.css`: the height follows the content, as the atelier's and
  voyages' do).
- *Seen and kept*, written under Known defects of `ARCHITECTURE.md`: the shell's `‹ Back` in English on
  a French instance; the English sentences planif and the listening post show from the server;
  the workbook's own words under `en`. (The pre-walk map size and the lost scan focus were kept then and are
  repaired in `adestia-correctifs-plugins`, E-28 and E-30.)

### Kept, written here (B-1, mandate principle 3)

Plugin buttons, fields and empty states do **not** adopt `.adestia-btn`, `.adestia-field`,
`.adestia-empty` in this tranche, except the backs and exits of Backs and the sheet's close button (B-9 asks for the tokens and the shared dialog; the charter's
classes are available to plugin authors, not imposed on the ten screens: a visible redesign of every
button is a recommendation); the five stylesheet breakpoints other than 820 px; the prompts sent to
the agent; `skills/` of the plugins (they describe the agent's world, not a screen).

## The charter's screens, as built

Screens E-1, E-9 to E-15, E-19, E-21, after `adestia-qualite-charte`. Every screen: the
components of `docs/charte.md` § 4, icons of its § 2, words through `t()` in the instance's
locale, a visible focus ring, both themes, the four skins. **B-1 bound the tranche**: the
words of today stay (a label is renamed only by `B-8`'s language rule), no state was added
except the loading state of E-14 (Q-23; E-2's is the pages tranche's), no control was added
or removed (the E-11 name sheet takes over the prompt's two buttons). Screens whose
today-state is richer than this section (E-4 …) are not here.

**States, for every screen of the tranche.** Loading, empty, error, offline and
extreme content are *today's*, redrawn: a state the screen has is drawn with the
shared components (spinner, empty state, alert icon, `--tile-color`); a state it lacks
(E-9 counts loading, E-10/E-11/E-13 loading, E-13 error, E-15 token loading) stays
absent and is listed in the epic's improvement recommendations. Long content (a very long
server name, instruction path, caller name) truncates with an ellipsis and a `title`,
never wraps a control out of its row. Offline: the first start is E-21; an open shell that
loses the server shows the banner E-32.

**E-1 Gates.** One centred card (`--surface-raised`, `--shadow`, 420 px max, 24 px
padding): an icon above the title, the sentence, the actions that exist today.
- *Loading* (exists): spinner icon + "Loading…" (translated).
- *Sign in (OIDC 401)*: lock icon, today's sentence, today's sign-in link drawn as an
  accent button, strings translated.
- *Refused (403)*: alert icon, the server's reason, today's "Sign out" as a ghost button,
  strings translated.
- *Fatal*: alert icon, "Adestia could not start", the error text in `--text-muted`.
Roles: the same for everyone. Phone: the card is full width with 16 px margin. No retry
control exists.

**E-21 Offline.** The cached shell opened with no network reaches the Fatal gate with the
browser's network error; it is drawn as that gate, with a wifi-off icon when the failure
is a network failure (a thrown fetch, not an HTTP status). Same words. A dedicated offline
screen is not built (the banner E-32 is the answer once the shell is open).

**E-9 Settings mosaic.** The four tiles keep their order, labels and counts; tile emoji
became Lucide icons (plug, book-open, sliders-horizontal, handshake) on the tile plate.
Counts absent when unreadable. The MCP chip and subtitle both count the servers listed
by `/api/mcp/servers`; health from `/api/mcp/status` adds attention only for those names.
The Configuration tile stays (Q-21).

**E-10 MCP servers.** Buttons are `.adestia-btn`, labels unchanged: "Save" (accent),
"Remove" (danger), connect (neutral), "Add a server" (icon `plus` beside its label); Remove
now opens the E-33 confirmation (`adestia-ajouts-mcp`, B-20) in place of "no confirmation step". The JSON declaration is a `.adestia-textarea`, monospace.
Empty state shared (today's sentence). Health tones keep colour **and** gain an icon
(check, circle-alert, loader-circle, wifi-off). Fallback errors translated (Q-4).
Roles: any signed-in person; "connect" is per person, as today.

**E-11 Instructions.** Group headers with an icon each; search is a `.adestia-input` with
a `search` icon; the three `+` create buttons keep their labels and gain a `plus` icon;
the name asked for a new skill or agent is asked in a small sheet with a field instead of
`window.prompt` (Q-20): same question, same answer rule — Enter confirms, Escape or an
empty/slug-less name does nothing, as a cancelled prompt does today; no new validation
state. The editor textarea is `.adestia-textarea`; "Save" accent; delivered files keep
their read-only mark and gain a lock icon.

**E-12 Catalogue pop-in — removed by `adestia-bibliotheque-plugin`** (`CataloguePopin.tsx` is gone; E-41 and E-42 replace it). What follows is its history. `<Sheet>` (Escape, focus trap and return, bottom sheet on a
phone); the repository field is a `.adestia-field`; "Import" and "Refresh" are buttons;
error in the field's error slot, translated.

**E-13 Delegations.** Grouped by caller as today; state chips keep their words and
colours and gain an icon; empty state shared. Nothing else is added.

**E-14 Configuration.** Wrapped like its siblings (`--tile-color` on loading, error and
empty renders, Q-21). A loading state (a spinner row inside `.adestia-prefs__page`) before
the form (Q-23) — the one state the tranche added. "Save" accent / "Discard" ghost /
"Restart now" danger. The restart bar keeps its states (pending, asking, waiting, blocked,
failed) and each gets an icon. Fields are `.adestia-field`s; badges keep their text.

**E-15 Cog menu.** `<Popover>` anchored to a `settings` icon button (aria-label as the
cog's today). Content top to bottom, as today: the agent credential block (today's state
lines with an icon; "Arm a token" / "Renew the token" flow; the `Armed` state), the theme
switch (three icons; accessible names System / Light / Dark as the text buttons had), "Sign
out" (ghost, `log-out`, only under OIDC; hidden otherwise as today), the build version.

**E-19 Problems band.** Icon per kind (circle-alert refused, triangle-alert degraded), text
in the `*-text` tokens, band background a 4 % tint to keep the composed contrast at AA;
present only when there is a problem. Reasons without a code translate the
"Invalid plugin manifest" / "Invalid skin manifest" heading (including a named folder);
the server's `field: message` lines remain intact, in English (AD-24).

**Roles.** Owner and user see the same on these screens (no role check exists); the agent
(a peer) sees none of them as a page — its work shows on E-13 and E-19; E-13 is
read-only for everyone.

**State strings and icons.** Every text of a loading, empty, refused or error state is
today's, through `t()`; only its drawing changes. Icons by state: ok / connected / done /
saved = `check`; working / connecting / waiting / asking / pending = `loader-circle`;
failed / refused / blocked = `circle-alert`; restart pending (E-14) = `rotate-ccw`; no token (E-15) = `key-round`; needs auth / degraded = `triangle-alert`;
unreachable / offline = `wifi-off`; delivered / read-only = `lock`. Refusals keep today's
visibility: E-14 without `configPath` shows its tile and says it does not expose its
configuration; E-10 not connected shows the needs-auth tone; E-11 delivered files are shown
read-only; "Sign out" is hidden outside OIDC. An open shell that loses the network keeps
today's behaviour (no banner). "The recommendations" are the list the epic's mandate
writes at its end (discussion of `adestia-qualite`), where the absent states and controls
above are proposed.

**E-11 name sheet.** The prompt's text is the sheet's title (today's string), its field
starts empty, and the prompt's native OK / Cancel become the sheet's two buttons (same
meaning, not a new control). Confirm with an empty name (or one the existing `slug()` reduces to nothing) closes
the sheet without creating anything, as OK on an empty prompt does today; Escape and Cancel close it; a name that
exists is handled by what `start()` does today.

**E-21** is seen by everyone, before any sign-in. The theme switch's three icons carry
today's words as accessible name and tooltip (System / Light / Dark). The agent's effects
visible on these screens are those of the matrix above (E-10, E-11 files it writes, E-13,
E-19).

**Developer** (runs the bench): no screen of its own here; it sees these through the bench
captures.

**B-9** (back labels) belongs to the pages and plugins tranches, which own the backs;
E-17 and E-18 to the chat tranche.

## The chat’s screens, as built

Screens E-16, E-17, E-18 (and the thread of E-13 where it shares `Bubble`), after
`adestia-qualite-chat`. The tranche uses what `adestia-qualite-charte` built: the
components of `docs/charte.md` § 4, the icons of § 2, the request helper (AD-11) and
the type scale. **B-1 binds this section**: words of today stay (a string is changed only by B-14 for the refused turn, and
by `B-8`'s language rule), no state, control or gesture is added or removed, the
conversation gestures stay the five of P-2 step 9 (create, archive, open, reorder, close) —
six since `adestia-desarchiver-conversation`, which adds unarchive (« E-16 — the archived conversations »).
Where `docs/charte.md` says otherwise, this line wins.

**Icons** (`docs/charte.md` § 2). Header: `list`, `plus`, `panel-right-open`;
tab/list archive: `archive`; every close/remove: `x`; attach and held bubble:
`paperclip`; tool trace: `chevron-right` / `chevron-down`; stop: `square`.
Signature states use `pen-line`, `check`, `x`, `clock`; the sheet origin uses `lock`,
its tab link `external-link`. Send uses the skin's `sendIcon` slot, or `arrow-up`
by default. Icon-only controls take their accessible names and tooltips through `t()`.

**Buttons and fields.** Every `adestia-ib` icon button, the tab tools, `adestia-connect__go`,
the signature actions and the three answers of E-17 are `.adestia-btn` (icon-only for the
tools, neutral for "Refuse" and "Just this once", accent for "Always" which keeps its place
and its absence when the engine offered no rule); the composer's textarea keeps its
auto-grow and takes the field's border and focus ring. Skins keep restyling these through
tokens; a skin that restyles `.adestia-ib` (it exists today) keeps working because the
class stays on the icon buttons beside `.adestia-btn--icon`.

**Dialog.** E-18 uses `<Sheet>` (scrim `--scrim`, Escape, focus trap and return, bottom
sheet below `--breakpoint-mobile`): the signature ceremony iframe is its body, the origin
(`lock` + host) and "Open in a tab" its head. The close control is the sheet's. All `.adestia-sheet*` rules, including the signature-specific `__frame`, `__hint`,
origin and tab link, live in `styles/components.css`; `chat.css` contains none.

**States, as built.** E-16: the empty list says "No conversation yet." through `t()`
in an `<EmptyState>`; the empty thread keeps its blank; the working indicator is the skin's
`busy` slot or the shared spinner icon with the counters; the interrupted note, the error
line (a turn the server refuses because too many turns already run keeps its line, under the message that was refused, which stays in the thread; the line says "Turn limit reached (N at a time) — try again in a moment." in English and "Limite de tours atteinte (N à la fois) — réessayez dans un instant." in French, N being the server's limit, for the Owner and the User alike; it stays when the conversation is read again, and goes at the next send or when the user opens another conversation; a turn that fails with no answer from the server keeps the error line the chat already draws for it, with the same words as today, under the sent message, and keeps it after the reread as long as the refusal's line stays; other HTTP refusals keep the server's text), the held bubble (`paperclip` + names when the message is attachments only), the
unread/running/idle dots (colour and a shape, not colour alone), the MCP connect prompt, the
composer busy/stopping/blocked and the upload error keep their places; the lines whose words change are the refused turn's and, in the upload error, the fallback an answer with no readable server sentence reads (the translated `upload failed`, where an empty or unreadable body once showed the parser's English message); the server's own sentence and the refused-files list keep their words. The list
and an adopted tab's thread show the shared loading row, then the failure block with **Retry**
(built by `adestia-ajouts-chat`, "E-16 in `adestia-ajouts-chat`" above); the offline banner is
E-32's. E-17: the question card keeps its three answers and
the "No lasting rule" line; it takes `triangle-alert`. E-18: pending, signed, denied,
expired, open-in-a-tab keep their words; each gets its icon above. E-13: a delegated conversation is read-only and has no composer (P-13 step 7), so its conversation reads as text only: a signature request in the transcript is not drawn as a card and nothing replaces it; the ceremony belongs to the calling agent's user. The refusal for too many turns is a capacity refusal, not a permission one: no "extreme content" or "permission denied" state applies to it.

**Strings.** Every visible string, `aria-label`, `title` and `alt` under `chat/` goes
through `t()`: "New conversation", "Open apps", "Working", `Remove <name>`, the context
pill's title, "tool call(s)" in the trace summary (plural by the locale's table, one key
per form), "until", "Open in a tab", "No conversation yet.". The two *tu* lines of the
signature words are the charte tranche's (Q-6). A skin's words are the charte tranche's.

**Roles.** Same as E-16 to E-18 in § Roles: nothing changes.

**Phone.** The header keeps one row (brand, model picker, context pill, three icon
buttons); the brand and context count keep their width while the model picker yields first.
At 390 and 360 px the model picker truncates with an ellipsis and a `title`;
the context count stays fully readable without pushing the buttons out.
The conversation list is full width; every target is at least 24 × 24 px
(`docs/charte.md` § 5).

## Seeded data for captures

What a capture sweep (target of B-3) needs so every state above shows; what to seed, not how.

- **Instance configs**: one with `auth: none`; one with OIDC (signed in, signed out, refused
  group) for E-1 and sign-out in E-15; one started with a `configPath` on a writable file,
  one read-only, one without `configPath` (E-14); `locale: en` and `fr`; each of the four
  skins; an instance with no plugin and no page (empty E-2).
- **Workspace pages**: a section with sub-folders, page cards with tags/roles/status,
  finished pages, two stores carrying the same name (store marks); a page using every core
  block (lists, `:::list`, file listing, cards, tables, quotes, images, a lost and an
  ambiguous wikilink, an unknown block, a `from=` naming an absent plugin); a page whose
  vocabulary is broken (read-only + diagnostics); a page with attachments; a page with
  frontmatter of each field kind and an unparseable frontmatter; a collection page with
  members, and one with every member finished; a missing page address (404) and an
  out-of-reach one (403); a folder with a stray `app:`.
- **Brief**: a brief file with four items of different target types, and none.
- **MCP**: servers in each health state (connected, failed, needs-auth, pending,
  disabled), one OAuth server per person (connected and not), one declared in the config
  file (read-only), one shadowed; and no server at all.
- **Instructions**: instruction, skill and agent files, a delivered (plugin) file, an
  imported file with a source; a catalogue with importable items, one with none, one
  unreachable; and an empty instance.
- **Delegations**: tasks from two callers in running, done and failed states; and none.
- **Credential**: token stored, none, refused upstream.
- **Conversations**: none; several with each state dot (running, unread, idle), open tabs,
  archived ones; a thread with tool outcomes, an interrupted turn, an error, a held
  message, a pending permission question, signature cards in each state, an MCP connect
  prompt; a long context for the context pill's warn and hot levels; several models.
- **Problems**: a refused plugin, a degraded one (missing secret, stale source),
  background trouble.
- **Plugins**: todo lists with tasks (assignees, done, a task with a body); planif notes
  (valid, invalid, clock off); journals with entries and an empty journal; an atelier
  workbook; a trip with confirmed, suggested and dismissed items; listening-post sources
  and passages; a `.parcours.json` referenced by a page; a `type: meals` page; dated
  sub-pages for the timeline and status blocks; a scan feature enabled with a fake camera
  stream; a route of a plugin that is loaded without a view (E-20).
- **Network**: the shell cached by the service worker, then the network cut (E-21).

## The pages' screens, as built

E-2 to E-8 and E-20 use the components of `docs/charte.md` § 4, the Lucide
sprite (§ 2), translated shell words and the token scales (AD-13). Author text,
frontmatter values, block names and `ico` remain data, in the author's words.
The shell passes `t` and the instance locale into the editor and the reader;
`editor/dom-icon.ts` gives Milkdown's DOM bars the same sprite as React.

**Shell chrome (B-9).** `BackButton.tsx` draws `chevron-left` and a destination,
with `.adestia-switch.adestia-btn--ghost.adestia-btn--sm`. Above a plugin and
in E-20 it says `Home` (`Accueil` in French) and goes home. In `CanvasHeader`
on a phone it says `Chat`, with the translated accessible name `Back to the chat`.
Settings goes one level up, labelled `Home`, `Settings` or the settings page's title.
`Breadcrumb` is translated too. Plugins' own backs remain their tranche's.

**E-2 Home.** `Home` composes the greeting or skin hero, ask bar, `Brief` and
`Domains`. The ask bar uses `search` and labels its shortcut `Ctrl K` off Apple
platforms, `⌘K` on Mac/iPhone/iPad; either Ctrl+K or Meta+K focuses the composer.
While `useInstance.ready` is false, the brief and mosaic are replaced by
`.adestia-loading` (`role="status"`, `loader-circle`, `Loading…` / `Chargement…`).
The greeting/hero stays visible. Ready means plugins loaded and the first index
request settled, including failure; there is no timeout. Once ready, Settings is
always drawn; with no app tile or section, `EmptyState` adds `folder-open`, an
empty sentence and the configuration/page hint. `Brief` says `Highlights` in
English, `À la une` in French; its `rotate-ccw` button sends `Refresh my highlights`
or `Rafraîchis ma une`. Arrange/Done use shared buttons; tiles keep their focus ring.

**E-3 Section.** Stores and sub-rooms precede cards. Past five pages the search
has a `search` icon and `.adestia-input` with a visible focus ring. Facet buttons
are `.adestia-chip` with `aria-pressed`. Finished pages fold under a chevron
summary. Empty and no-match use `EmptyState` with `folder-open` and `search-x`.

**E-4 reading.** The edit control is `pencil` (`Edit` accessible name and tooltip).
Metadata, block frames and attachments keep their content; attachments have file
icons and names with tooltips. `reader/Note.tsx` draws translated block notes as
`.adestia-empty--inline`, retaining `.adestia-block-note` as a layout/skin hook.
Lost references, absent files, unknown blocks and missing providers use this form.
Read-only pages show `lock`, raw source and diagnostics; each diagnostic sentence is translated by its `code` into the instance's language, with the block name, attribute and values left as the author wrote them (a diagnostic with no known code is drawn as received).

**E-4 editing.** Toolbar, slash menu and DOM block bars use translated words and
sprite icons: `grip-vertical`, `code`/`eye`, `settings`, `trash-2`. Milkdown's surface
uses tokens in `crepe.css`; the title has a focus ring and Done is accent.
`SaveStatus` shows `loader-circle` while saving, `check` when saved or tidied,
`triangle-alert` on conflict and `circle-alert` on rejection/failure. A conflict
keeps the editor and text open and stops saves; the words and drop-zone prompt
follow the instance locale.

**E-5 and E-6.** Page properties and block settings are shared `Popover`s anchored
to their settings controls. Escape or an outside click closes them and returns
focus to the anchor. Fields use `.adestia-field` and shared controls; Close uses
`x`. Required attributes have a textual alternative to the star; stray attributes
have named `trash-2` controls. Both forms speak the instance locale. Icon examples
in placeholders remain author data. At 360 px the block bar and toolbar wrap;
popovers stay inside the viewport with `--space-2` (8 px) margins and scroll internally. The block settings window also keeps off its own block, so a choice is seen where it lands: below the block, else above, else beside it (over the chat rail if need be); on a phone with no room for the whole window it takes the larger gap and scrolls inside. At any width a popover also stays below the canvas header and the bands above the page (problems band E-19, skin console): it never covers them, and it follows its anchor when the page scrolls or the window is resized. When the anchor scrolls up under the header, the panel stays at the header's lower edge and closes nothing; with no band present it takes the header's edge alone.

A very long diagnostic wraps in the save status instead of being cut. A save the vocabulary refuses shows, in the save status of E-4 (`Not saved: …`; in French `Non enregistré : …`), the first diagnostic in the instance's language, the editor staying open with its text. A diagnostic with no known code is drawn as received, in the save status as in read-only mode. Each sentence of `content`'s validation has its French twin, with the block name, key and values as the author wrote them; for example `Block ":::note" needs content.` reads `Le bloc « :::note » a besoin de contenu.` and `":::note" has no attribute "x"; it will be ignored.` reads `« :::note » n'a pas d'attribut « x » ; il sera ignoré.`

A page whose frontmatter lines end in `\r\n` shows the same fields as one ending in `\n`: the cards and facets of E-3 and E-7 (`status`, `role`, `cat`) and the notes list of E-23 read them as the editor does. The bench scenarios of this repair (`bench/scenarios/`, files named for the root breadcrumb, E-6 at 1440 px, the translated diagnostic and a CRLF page) are in the repository next to the screens they judge.

**E-7.** Members follow the collection text. Facet cards carry shared count chips;
Ask for a new page uses a small button with `plus` when `of:`, `into:` and the
agent callback are present. Inside a facet, all finished uses
`EmptyState` with `check`. An empty collection has no additional distinct state.

**E-8.** `EmptyState` names the path, with `file-question` for 404, `lock` for
401/403 and `circle-alert` otherwise. Its ghost folder link uses `folder-open` and goes to the folder above the address; for a page at the root of the workspace, which has none, it goes Home.
The "server could not" case (0 and 5xx) draws the shared failure block with **Retry**
(`MissingPage`, `Failure`); 404 and 401/403 have no retry control.

**E-20.** `Canvas` shows `EmptyState` with `plug`, `That app is not active on this
instance.` and the Home action when a matched, loaded plugin has no view (for
example, its view module failed to import). An unknown or disabled plugin route
falls through to Home; E-19 reports browser module refusals.

**Limits kept (B-1).** E-3 draws the shared loading row until the shell's index answers
(`adestia-ajouts-chargements`); E-4 keeps the previous screen
while fetching and has no special empty-page state. E-7 has no distinct empty
collection state. Offline after startup is the banner E-32
(`adestia-ajouts-hors-ligne`); E-21 covers startup failure. These remain end-of-epic recommendations.
Roles are unchanged: every admitted person can read/edit/save; the agent writes
the same files and may cause the conflict state. There is no screen for a calling agent.

**Capture tools.** `bench/scenarios/pages-matrix.mjs` runs the four skins × en/fr ×
light/dark × desk/phone. `pages-states.mjs` includes held-index loading, section,
collection, missing-page cases and E-20; `pages-editor.mjs` includes blocks,
attachments, read-only diagnostics, conflict and E-5/E-6.
`pages-editor-narrow.mjs` separately checks the default skin at 360×740, en/fr.

## Known incoherences (historical input; outcomes below each item)

The descriptions record the state before the epic. **closed** marks the resolved
portion; **kept: reason** names what B-1 deliberately leaves.

1. **Q-1 — Native unstyled buttons.** Save/Discard/`Restart now` in `Configuration.tsx`
   (`.adestia-config__bar`, `.adestia-config__restart-bar` style the bars, not the
   buttons), Save in `Instructions.tsx` (`.adestia-instructions__bar`) and in
   `McpServers.tsx` (`.adestia-mcp__bar`) are browser-default buttons. `.adestia-mcp__drop`
   sets only border, background and colour (no padding, radius, font, cursor). E-10, E-11,
   E-14.
   **closed** by `adestia-qualite-charte`: the Save, Discard, `Restart now`, Remove and connect buttons of E-10, E-11 and E-14 are `.adestia-btn`s, and `.adestia-mcp__drop` is gone with the native drop-zone look; no browser-default button is left on those screens.
2. **Q-2 — No shared button.** About 35 distinct classes on `<button>` in the shell's TSX
   alone (plus descendant rules such as `.adestia-settings__actions button`,
   `.adestia-instructions__tools button`), and three looks for "Save":
   `.adestia-editor__save` (E-4), `.adestia-settings__actions` last child (E-15), native
   (Q-1). All screens.
   **closed** for the shared piece: `.adestia-btn` and `<Button>` exist (`docs/charte.md` § 4) and every button of E-1, E-9 to E-15 is one, with one "Save" look there. **closed** for the pages: editor and home actions use shared buttons. **closed** for the chat: rail, composer, permission and signature actions use the shared button family; the skin send slot remains its own.
3. **Q-3 — Languages mixed in the editor.** Hard-coded French: `BlockSettings.tsx` (whole
   form, `Fermer`), `blockview.tsx` (`Déplacer le bloc`, `Réglages du bloc`, `Supprimer le
   bloc`, `Aperçu`/`Modifier`), `toolbar.ts` (`Blocs de texte`, `Liste à puces`…),
   `Reader.tsx` notes (`Aucun fichier ici.`, `Rien sous cette page.`, `rien ne porte ce nom
   ici`). Hard-coded English in the same screen: `Editor.tsx` `SaveStatus` and the
   read-only notice, `Reader.tsx` (`this page was not found`, `this block does not render
   yet`). E-4, E-6.
    **closed**: the editor chrome, settings forms, save status, attachments and reader notes use the instance translator; author data stays untouched (AD-13 e).
4. **Q-4 — Untranslated shell strings.** `Gates.tsx` (`LoadingGate` "Loading…" though the
   key exists, `SignInGate` entirely, `RefusedGate` paragraph and "Sign out"); `App.tsx`
   `‹ Back`, `‹ Chat`, `aria-label="Breadcrumb"`; `Chat.tsx` "No conversation yet." (an FR
   entry exists, `t()` is not called), "New conversation"/"Open apps" aria-labels,
   "Working"; `ContextPill.tsx` title; `Composer.tsx` `Remove <name>`; `Settings.tsx`,
   `McpServers.tsx`, `CataloguePopin.tsx` fallback errors (`refused (404)`, `request
   failed`); `SettingsMenu.tsx` "Adestia" build line is fine (a name). E-1, E-10, E-12,
   E-15, E-16, E-20.
   **closed** for the charter's files: `Gates.tsx` (all four gates), `Settings.tsx`, `McpServers.tsx` and `CataloguePopin.tsx` say every string through `t()`, and their fallback errors come from `requestJson` with a translated fallback (`request failed (%n)`). **closed** for the shell chrome: `Canvas` and `CanvasHeader` translate Home, Chat and Breadcrumb. **closed** for the chat: `Chat.tsx`, `ChatHeader.tsx`, `ConversationList.tsx`, `Thread.tsx`, `Bubble.tsx`, `ContextPill.tsx`, `Composer.tsx` and `Signatures.tsx` use `t()` for shell words, accessible names and tooltips, including upload network fallbacks from the request helper.
5. **Q-5 — Hard-coded French in the shell.** `Home.tsx` brief heading « À la une » and the
   refresh prompt `Rafraîchis ma une`, shown on an `en` instance. E-2.
    **closed**: Brief uses Highlights / À la une and translates the refresh prompt.
6. **Q-6 — Two registers.** `i18n.ts` speaks *vous* everywhere except the signature lines
   (`Une action attend ta signature.`); skin words use *toi* (skippy) and *vous* (dobby).
   The rule (`B-8`, `B-10`): the shell's and plugins' words say *vous*, so the signature
   lines change; a skin keeps its persona's register, so skippy's *toi* stays. E-18, E-2.
   **closed**: `i18n.ts` has no *tu* form left (the signature lines say *vous*) and skippy keeps its own *toi*, as its persona does.
7. **Q-7 — Skins carry words.** All four `skins/*/skin.js` hard-code French (placeholder,
   greetings, busy label), against `i18n.ts`'s own rule that a skin never translates. E-2,
   E-16.
   **closed**: the shell hands each `skin.js` `{ locale }` and the four skins carry their words in `en` and `fr`, each in its persona's voice; a skin that ignores the locale still loads, in French.
8. **Q-8 — Plugins with no or ad-hoc locale.** Atelier is French-only (no `api.locale`, no
   table) and uses `confirm()`; parcours and project-management switch with inline
   `fr ? … : …`; others use a `WORDS` table — three patterns. E-25, E-28, E-31.
   **closed** for the plugins' screens: every plugin says its words through a table keyed by the English sentence (the atelier has its own `web/words.js`; parcours and project-management read one table each), the French is *vous*, and the matrix finds no French on an `en` instance and no table word in English on a `fr` one. **kept: what is not a word of the screen** — the atelier's rule messages (`regles.js` › `valide`, which go to the CLI and the MCP tools), the prompts sent to the agent, the owner's status words *Green, Amber, Red*; and the sentences the server hands the screen as data (E-23's problems, E-27's failure reasons), under Known defects.
9. **Q-9 — Undefined tokens.** `--text-xs` (`chat.css`, three uses, no fallback),
   `--radius-md` (`conversations.css`, fallback 8px), `--on-accent` (`voyages.css`, fallback
   `#fff`). `atelier.css` reads `--lc` that nothing sets (rule `.lcard .bar i`, also unused
   markup). E-16, E-26, E-25.
   **closed** for the shell's tokens: `--text-xs` and `--on-accent` are defined in `tokens.css`, so the `--text-xs` uses of `chat.css` and the `--on-accent` of `voyages.css` resolve. **closed** for the chat: `chat.css` and `conversations.css` use defined tokens; the undefined `--radius-md` use is replaced by `--radius-sm`. **closed** for the plugins: no plugin sheet reads `--lc` any more.
10. **Q-10 — Seven dialog implementations.** `.adestia-sheet` (E-12, E-18; scrim
    `rgb(0 0 0 / 0.45)`, z 100), `.adestia-blockset` (E-5, E-6; popover), `.adestia-cog__panel`
    (E-15; z 40), `.meals-modal` (E-29; `color-mix(#000 45%)`, z 40), `.atelier-modal`
    (E-25; `var(--scrim)`, z 50) and `.atelier-full` (z 60), `.vmodal` (E-26; `rgb(8 11 18 /
    55%)` + blur, z 60), `.scan-overlay` (E-30; `#000`, z 100). Escape is handled by the cog,
    the signature sheet and the block bar; **not** by `CataloguePopin.tsx`. Only one scrim
    uses `--scrim`.
    **closed** for E-12: `CataloguePopin.tsx` is the shared `<Sheet>` (one scrim `--scrim`, one z-index, Escape, focus trapped and returned, a bottom sheet under 820 px), and the cog menu (E-15) is a `<Popover>`. **closed** for E-18: `SignatureSheet` uses `<Sheet>` with the same scrim, Escape, focus trap and return, and phone layout; its iframe and hint rules also live in `components.css`. **closed** for E-5 and E-6: shared Popover, Escape/outside close and focus return to the settings anchor. **closed** for the plugins: the piece (E-25), card (E-26) and dish (E-29) dialogs are the shared sheet (`.adestia-sheet`, one scrim, `--z-sheet`, a close button, Escape, focus returned), each carrying its own copy of the contract (AD-14 b); `.meals-modal`, `.atelier-modal` and `.vmodal` are gone. **kept: E-25's bench mode (`.atelier-full`) and E-30's camera (`.scan-overlay`)** as full-screen modes, one z-index above the sheet, with the same contract (dialog, Escape, focus returned) and an exit that names where it leads.
11. **Q-11 — Close glyph.** `✕` (`Chat.tsx` connect hide, `Signatures.tsx`,
    `CataloguePopin.tsx`, `blockview.tsx`, listening-post, meals, atelier, parcours, voyages)
    vs `×` (`Chat.tsx` tab close, `Composer.tsx`, `PageSettings.tsx`, `BlockSettings.tsx`,
    scan, journal).
    **closed** for the plugins: no control of E-22 to E-31 draws `✕` or `×`; the close controls are the `x` icon (the `×` left in the atelier's and the fiches' text is a dimension sign).
    **closed** for the charter's screens: the close controls there are the `x` icon, and the new/edit/restart glyphs are icons too. **closed** for the chat: tab close, MCP dismiss, attachment remove and signature sheet close all use `x`. **closed** for the pages: block removal is `trash-2`, popover close is `x`.
12. **Q-12 — Two ways back.** The shell's `‹ Back` above every plugin view goes home, and
    plugins add their own: `journal-back` `‹ Journals` (E-24), `todo-back` `‹` in the task
    sheet (E-22). The shell's back goes home while settings' back goes one level up.
    `‹ Back` is untranslated (Q-4). No two backs lead to the same place. The rule (`B-9`): each
    back is labelled by its destination (the shell's says home); none is removed; no target
    changes.
    **closed** for the plugins: every back of E-22 to E-31 names where it leads (« Todo », « Journals », « Leave the bench mode », « Leave walking mode », see Backs) and the sheets' close button says « Close ». **closed for the shell**: BackButton labels Home above plugins/E-20, Chat on a phone, and the destination in settings.
13. **Q-13 — Contrast.** `--text-faint` is used as text colour about 100 times and reaches
    2.3–2.6:1 in light, 2.6–3.1:1 in dark. In light, `--accent` (3.4–3.8:1), `--success`
    (3.0–3.4:1), `--warning` (3.3–3.8:1) and `--danger` (3.9–4.4:1) used as text are under
    4.5:1; `--accent-text` on `--accent` (user bubble, send button) is 4.3:1. All screens.
    **closed** for the base palette and the four skins: `--text-faint` is corrected in both themes, the `*-text` twins carry the text uses of the fills, and `contrast.test.ts` prints every pair in `docs/charte.md` § 5 — all at their threshold, no departure in § 6. The settings, entry and pages sheets and `shell.css` use the twins. **closed** for chat and plugins: text uses of the semantic fills use their `*-text` twins; filled controls keep the fill and `--on-accent`.
14. **Q-14 — No icon set.** Emoji on tiles and headers (`🔌 📓 🎛 🤝 ⚙`), Unicode glyphs
    in controls (the chat was `▤ ＋ ▥ ■ ↑`), and `⚙ ✎ ↺ ‹` elsewhere; `glyphs.ts` with two SVGs, inline SVG in `Home.tsx`. `⌘K` is printed on the home ask button on
    every platform though Ctrl+K is what works off a Mac; Ctrl+K already works everywhere
    (`Home.tsx` accepts `metaKey` or `ctrlKey`), so showing Ctrl+K off a Mac is a label, not a
    behaviour. E-2, E-9, E-16.
    **closed** for the charter screens (E-1, E-9 to E-15, E-19) and **closed for E-2 and the pages**: sprite icons replace product glyphs; the ask bar prints Ctrl K off Apple platforms and ⌘K on them. **closed** for E-16 to E-18: the rail, composer, permission and signature controls use `<Icon>`; `ArchiveGlyph` is gone, and the skin send slot stays.
15. **Q-15 — Five empty-state styles in the shell.** `.adestia-empty` (E-2, E-3, E-7,
    E-20), `.adestia-instructions__empty` (E-11, E-10, E-12, and E-14's error),
    `.adestia-deleg__empty` (E-13), `.adestia-conversations__empty` (E-16),
    `.adestia-block-note` (E-4); each plugin adds its own (`.pc-vide`, voyages `.empty`…).
    **closed** for the settings screens and **closed for E-2, E-3, E-7, E-8 and E-20**: shared EmptyState; E-4 notes use the inline variant, keeping adestia-block-note only as a hook. **closed** for the chat's empty conversation list: `ConversationList.tsx` uses `<EmptyState>` with translated text; and `.adestia-block-note` stays only a hook in E-4. **kept: E-12's reading status (`.adestia-instructions__empty`) and the plugins' own empties preserve their existing layouts under B-1.**
16. **Q-16 — Scales bypassed.** About 60 literal px font sizes, 17 distinct values, in the
    shell's stylesheets beside `--text-sm/base/lg`; pill radius `999px` (6 rules) beside
    `--radius-pill: 20px`; six breakpoints across shell and plugins (520, 560, 640, 720,
    820, 900px), only 820 being `--breakpoint-mobile`.
    **closed** for the four sheets of the charter (`tokens.css`, `settings.css`, `settings-pages.css`, `tiles.css`): the seven-step type scale and the radius set are the only sizes and radii they use, and `--radius-pill` is 999 px. **closed** for the chat: `chat.css`, `conversations.css` (Delegations rules included) and `attachments.css` use tokens for font sizes, radii and colours. **closed** for the pages sheets (`home`, `mobile`, `missing-page`, `collection`, `reader`, `editor`, `crepe`): tokens supply type, radius and colours (Crepe keeps its base font variable). **closed** for plugin type sizes and radii (`plugins/test/css.test.js`). **kept: the six breakpoints preserve existing layouts under B-1; only 820 px is a token.**
17. **Q-17 — Plugins restyle everything.** No plugin uses a shell class (only the
    `--adestia-hue-*` tokens); `parcours.css` (18) and `atelier.css` (27) define a second
    vocabulary (`--ink`, `--line`, `--f-mono`, `--r-xs`…), voyages a few more; raw colours
    in plugin CSS (voyages 10, meals 6, todo 4 incl. `#fff`, pm 3) and in `chat.css` (sheet
    scrim). E-22–E-31.
    **closed**: no plugin stylesheet defines a second vocabulary, a literal colour outside a `var()` fallback, `999px` or a literal font size; `plugins/test/css.test.js` holds it for every plugin that ships a `web/` folder, and a test compares its `CHECKED` list to those folders. **kept: the plugins' own buttons and fields** do not adopt `.adestia-btn` / `.adestia-field` (a redesign), except the backs, the exits and the sheets' close button, and the five breakpoints other than 820 px (see Kept).
18. **Q-18 — No global keyboard focus.** No `:focus-visible` rule in `tokens.css`; about a
    dozen local ones. `outline: none` in `home.css` (`.adestia-search input`, E-3),
    `editor.css` (`.adestia-editor__title:focus`, E-4), `todo/app.css` (three rules, E-22),
    `skins/dobby/skin.css`.
    **closed** for the rule: `tokens.css` carries one global `:focus-visible` ring. **closed** for E-3 search and E-4 title: visible replacement rings. **closed** for the plugins: `todo/app.css` has no `outline: none` left, and `css.test.js` refuses one without a 2px ring; Dobby's skin no longer has one.
19. **Q-19 — Dark palette written twice.** `tokens.css` repeats the whole dark palette in
    the `prefers-color-scheme: dark` block and in `:root[data-theme='dark']`.
    **closed**: the dark palette is written once, as `light-dark()`; the `prefers-color-scheme` and `[data-theme='dark']` blocks of `tokens.css` redeclare only the geometry of `--shadow` and `--shadow-lg`.
20. **Q-20 — Native dialogs.** `window.prompt` names a new skill or agent in
    `Instructions.tsx` (E-11); `confirm()` in atelier (E-25).
    **closed** for E-11: the name of a new skill or agent is asked in a small sheet with a field (`instructions/NamePrompt.tsx`), same answer rule as the prompt's; `window.prompt` is gone from the web sources. **closed** by `adestia-correctifs-plugins`: `confirm()` in atelier (E-25) and `window.alert` in voyages (E-26) are each plugin's own copy of the shared sheet; the answer is asynchronous, the one deliberate flow change of the epic (B-15), and the CHANGELOG says so.
21. **Q-21 — Configuration offered where it cannot open.** The Configuration tile in E-9 is
    always drawn; without `configPath` it leads to "This instance does not expose its
    configuration." Hiding the tile would change what the screen offers: **kept: behaviour**
    (`B-1`). E-14 also has no loading state and, unlike its siblings, no `--tile-color`
    wrapper on its error and empty renders; those two are coherence and stay in the epic.
    **kept: behaviour** — the Configuration tile stays drawn without `configPath` (`B-1`). **closed** for the coherence part: E-14 now wraps its loading, error and empty renders in `--tile-color`, like its siblings.
22. **Q-22 — Bench gaps.** `bench/scenarios` has no scenario for the gates (E-1), the
    permission question (E-17), the model picker or the composer's `More` fold (E-16), the
    inactive app (E-20), the parcours map (E-28), the scan overlay (E-30), the offline
    start (E-21), nor any run under the nestor or skippy skins (only default, alfred,
    dobby).
    **closed** for E-20 and the pages matrix under all four skins and both locales. **closed** for the chat: `chat-rail.mjs` covers the model picker, context pill, rail states and keyboard focus (also at 360 px); `chat-compositeur.mjs` covers the More fold, tray, upload error, long input and busy/blocked states; `chat-permission.mjs` covers permission with/without a lasting rule, signature states and the sheet. `chat-matrix.mjs` runs each across four skins × en/fr, with light/dark and desktop/phone inside each scenario. `chat-permission-live.mjs` compares a real Claude reply in the thread against its stored text. **kept: real Copilot/Codex permission checks** — these scenarios use stand-ins; the overall acceptance owns the real engines. **closed** for the remaining seeded screens: `bench/sweep.mjs` dispatches E-1, E-17, E-20, E-21, E-28 and E-30 with per-screen proof selectors; the plugin matrix covers E-22 to E-31.
23. **Q-23 — Home looks empty while it loads.** Until the plugins and the page index arrive,
    E-2 shows its empty state (`.adestia-empty` "Nothing to show yet.") instead of a loading
    state; E-14 Configuration has no loading state either (Q-21). Closed by a loading state in
    the charter's form (the one exception of `B-1`): E-2 by `adestia-qualite-pages`, E-14 by
    `adestia-qualite-charte`.
    **closed**: E-2 uses the ready-gated spinner row and E-14 its configuration loading row; neither shows an empty state while waiting.

## Block settings and data forms, in detail (`adestia-pages-blocs-formulaires`)

Tranche 2 of `adestia-pages` builds E-6 and E-35 as the mock-ups `reglages-formulaires` and `blocs-avant-apres` (`docs/maquettes/*.html`) show them; the "as built" paragraphs below, then this section's text, govern where a mock-up differs. What it adds to the framing's rows above:

**Blocks redrawn (B-25), core only.** `figures`, `list`, `table`, `callout`, `content` and `gallery` are redrawn on the charter's tokens; `timeline` and `subproject` (E-31) are tranche 4's: this tranche gives `timeline` its form (E-35) and its gallery entry, not its redraw or its `view` variants. Variants are `view` values (AD-35) and only these two blocks have more than one: `figures` = `tiles` (default, a tile per figure with its caption) | `inline` (one line of figures); `list` = `rows` (default) | `cards` | `chips` (already in the spec: it gets pictures and a redraw). The mock-up's "meter" is not a variant: a tile whose figure is a percentage draws its bar, nothing is written for it. The other four blocks have one redraw and no `view`.

**Blocks redrawn, as built (`adestia-pages-blocs-formulaires-blocs`).** `figures`: `view=tiles` (default; also what an unknown value reads as) draws a tile per figure, label and caption under the value; a tile whose value starts with a percentage (`62 %`) adds a bar under the value, a `role="meter"` with `aria-valuemin=0`, `aria-valuemax=100`, `aria-valuenow`, named by the figure's label (the value text is its `aria-valuetext`); no attribute is written for it. `view=inline` draws one wrapping line of "value label" pairs, no bar. `list` keeps `rows` | `cards` | `chips`, over pages or written rows. The page file is never rewritten by reading: only the reader's drawing changed. Tokens are the existing ones; both themes and the phone width wrap rather than scroll.

**E-6 as built.** Same popover, same bounds. Groups, in order: *Look* (the variant pictures, when the block has more than one `view`), *Content* (the block's own attributes), *Layout* (`w` as four words ⅓ ½ ⅔ Full in a text-labelled segmented control, then `frame` as Yes/No "Show a box"), *Title and icon*. Labels and one-line help come from the block spec's localised text (`en`, `fr`); an attribute with none shows its identifier, as a plugin block does. Choosing a variant or a width rewrites the block at once (the block behind redraws; no Apply button). A value equal to the default is written only if the user chose it (as today). The stray-attribute list stays at the bottom, under "Other attributes", never in the default view of a block that has none. **Edit data** (a button alone at the foot of the popover) is shown only for a block that declares `fields`, and only where **Edit** is shown (the right to write the page; the popover itself is absent in read-only mode).

**E-6, as built (`adestia-pages-blocs-formulaires-reglages`).** Groups *Look*, *Content*, *Layout*, *Title and icon*, then *Other attributes* only when the page carries an attribute the block does not declare (a block with none shows no such heading). *Look* is a `Segmented` radiogroup of small drawings (`kind="image"`, one tab stop, arrows move and choose), present when the block's `view` has more than one value (`figures`: tiles, inline; `list`: rows, cards, chips). *Layout* holds `w` as a text `Segmented` (⅓ ½ ⅔ Full; arrows choose) and `frame` as Yes/No « Show a box » (Yes writes `frame=card`, No removes it). Choosing a variant or a width calls the same write as any other field: one document change, one undo step, no Apply; clicking the choice already in force writes nothing, so a default is written only when the user picks it from another value. Labels and a one-line help of the core's attributes are keys of the shell's table (`en`, `fr`); an attribute without text (a plugin block's) shows its identifier. `Segmented` gained the `text` and `image` kinds (`app/ui/Segmented.tsx`; `ThemeSwitch` keeps its icon markup). Seen at the bench with `bench/scenarios/reglages-blocs.mjs` (seed `saisie`).

**E-35 as built.** In the shared `<Sheet>` (a bottom sheet on a phone), titled "<Block> — data", with a **Raw** toggle at the head. One row per entry; each row has one control per declared column (kinds: `text`, `number`, `date`, `link`), the move controls of E-4 (`Move up`, `Move down`, same names, `Alt+↑/↓` on a focused row) and `trash-2` "Remove row"; **Add** appends an empty row and focuses its first field. A line under the form shows the line that will be written (`Writes: - Late: 3`) for the focused row. Footer: **Cancel**, **Apply**. States: *normal*; *empty* (no row yet: one sentence and **Add**); *invalid* (the message sits under the field, in the user's language, **Apply** stays disabled while any field is invalid, the field is named in the live region); *unreadable lines* (a line the form cannot read is kept verbatim, listed as "kept as written", reachable in **Raw**, and written back where it was); *Raw* (a text area with the block's lines; switching back parses them; if a line cannot be read it is shown under "kept as written", nothing is lost); no loading, error or offline state: the form opens on a block already in the editor. **Apply** writes the lines in one document change (one undo step); **Cancel**, ✕, Escape and the scrim discard.

**E-35, as built (`adestia-pages-blocs-formulaires-saisie`).** `editor/BlockForm.tsx` in the shared `<Sheet>`, opened from `blockview.tsx` by **Edit data** at the foot of E-6 (the popover closes as the form opens); the block's `fields` come from the gallery table (`env.forms`). It works on a copy: the block is read through the editor's serializer, the form edits rows through the codec of its `line` format (`editor/blockform/`), and **Apply** parses the written lines back and replaces the block's body in one transaction (one undo step), then asks the editor to report the page at once, so a **Done** pressed right after **Apply** still saves the change (the usual report waits 200 ms). A row nobody touched is written as it stood and is not judged; a line the codec cannot read stays in "Kept as written" and goes back at its index (for `table`, the delimiter line is not listed). **Raw** shows the lines the form would write; switching back re-reads them, and **Apply** from **Raw** writes the text as it stands. A `table` has one text field per cell, **Add column** and a named remove-column control per column; a typed `|` is written `\|`. While the form is open the block is compared with the lines it opened on: if it changed, the sheet says « This block changed — reopen it » and **Apply** stays disabled. Seen at the bench with `bench/scenarios/saisie-formulaire.mjs` (seed `saisie`), without Docker, through `bench/launch.mjs`.

**States of E-6, E-34 and E-35 (tranche 2).** These rows replace the E-6 row above for the redrawn popover and add E-34 and E-35 to the states table.

| Screen | Normal and extreme content | Failure and absence |
|---|---|---|
| E-6 | normal; a block with one `view` shows no *Look* group (no empty heading); a long title wraps in its field; a long help text wraps under its label (`fr` is longer than `en`: nothing is cut); a plugin block with many attributes scrolls inside the panel (bounded as now); an attribute or block with no label or picture shows its identifier / the text variant | a change applied at once (variant, width) that cannot be written leaves the block as it was and raises the editor's save-failed state (E-4), not a message in the popover; no loading or offline state of its own |
| E-34 | normal; empty search: « No block called "<text>" » with the clear-search action (`fr`: « Aucun bloc ne s’appelle "<texte>" »); many plugin blocks: groups scroll, a long plugin or group name wraps to two lines then is cut with a title; a plugin block with no picture shows its name's first letter on the card's picture area | permission refused: the **Add block** button and the `/` "Browse" entry are not shown; no loading state (the list is local) |
| E-35 | normal; empty: « Nothing here yet. » with **Add** (`fr`: « Rien ici pour l’instant. »); dozens of rows: the rows scroll inside the sheet, the head and footer stay; a long label or value stays in one line field, wide enough to read most of it (the sheet is up to 52 rem wide on a desk and the caption column has twice the share of the others); the field scrolls sideways for the rest; an empty **Raw** is valid and is written as an empty bullet (the server refuses a block with no body), which draws no row; a `table` wider than the sheet scrolls sideways inside the sheet; a required field left empty: « Fill this in » (`fr`: « À remplir »), under the field; a due before the start: « Due is before start » (`fr`: « L’échéance précède le début ») under the due field; a number: « Write a number, with its unit if any » (`fr`: « Écris un nombre, avec son unité s’il y en a une ») | the page is written by an agent, or saved with a conflict, while the form is open: the banner (B-17) shows above the sheet; **Apply** then writes the form's lines over the block **as the document has it now**, found by its position when it still reads as the same block, and when the block changed or went, the sheet says « This block changed — reopen it » (`fr`: « Ce bloc a changé — rouvre-le ») and **Apply** is disabled, nothing is written; a failed save after **Apply** is the editor's save-failed state; no loading or offline state of its own |

Texts (`en` / `fr`) of the new strings: **Edit data** / « Modifier les données »; **Raw** / « Brut »; "Remove row" / « Retirer la ligne »; **Apply** / « Appliquer »; **Cancel** / « Annuler »; **Add** / « Ajouter »; "Writes:" / « Écrit : »; "Kept as written" / « Gardé tel quel »; live region « <Field>: <message> » (the field's name then its message). `Move up` / `Move down` keep the names of E-4. The mock-ups' longer button labels ("Add a figure", "Add a phase") are not built: the button is **Add**, and the sheet's title names the block.

**Mock-ups against this text.** Where `reglages-formulaires`, `blocs-avant-apres` and `galerie-deplacement` differ from this section, this section governs and the mock-ups are corrected: no Status control, no Meter picture, **Add** (not "Add a figure"), the move controls (`Move up`/`Move down`, not a handle alone), a timeline row as one row of columns (label / start / due), the groups of E-6 in order *Look*, *Content*, *Layout*, *Title and icon* with their headings, the width as four pictures, **Edit data** only at the foot of E-6 (not on the block bar), the error text above, the gallery card showing its variant pictures and Enter alone inserting (no "Insert" button). In this section "gallery" alone means the block gallery E-34; the core block `gallery` (images) is written `gallery` in code type.

**Columns, per block (AD-forms-1).** `figures`: label (text, required), value (kind `number`, which accepts a unit — `62 %` or `14 of 37`; the line keeps the text as typed), caption (text, optional). The mock-up's "three is not a number — write 3" is therefore the rule of a **numeric value**: a value that starts with letters and has no digit is refused ("Write a number, with its unit if any", `en`/`fr`). `timeline`: label (text, required), start (date, optional), due (date, required); a due before the start is refused under the due field; the `Status` control drawn in the mock-up is **not** built for the timeline, because the line format `- Phase: 2026-01-15 → 2026-03-01` carries no status and B-27 promises the same file (the state shown on a bar stays derived from the dates, E-31). `list` (written rows): label (text, required), value (text). `table`: header cells and body cells (text), with add/remove for rows and for columns; the written table is the pipe table as before. Cards are `list` rows in `view=cards`: the same form.

**Gallery cards (E-34).** A card of a block with variants shows the same pictures as E-6; the one chosen is inserted with `view=<value>`, written only if it is not the default. After inserting `figures`, `list` (written), `table` or, on a `project-management` page, `timeline`, the gallery closes and E-35 opens on the new block with one empty row.

## E-3 button, E-31 and E-36 — detail of `adestia-pages-etat-projet`

Mock-ups: `docs/maquettes/nouveau-modele.html` (E-36, its states; it predates the **Folder** field and the opening on a creation, and its « exists here » is the E-3 wording: the sheet opened from the home is judged on the bench captures of `adestia-decouverte-plugins`, no new mock-up) and `etat-projet-page.html` (the created page); the candidates sheet `etat-projet.html` stays as the record of Monsieur's choice (A, B, C; D out of scope).

**E-3 — New from template.** (Presence rule, one only: the folder is in `writableFolders` — which already leaves out a folder an app absorbs — and a template is shipped. While the index has not answered, E-3 shows its loading row and no button; if the index failed, no button.) A button in the header of E-3, drawn only when the open folder is in the index's `writableFolders` **and** at least one template is shipped by the core or an enabled plugin; otherwise nothing is drawn (no disabled button). It opens E-36. It is the only change to E-3.

**E-36 — the sheet** (shared sheet, as E-6/E-35). Content, top to bottom: the templates as cards (picture, name, one line; one card is selected, the first by default; arrow keys move, a click selects), a **Title** field (focused on open), **Cancel** and **Create**. States:

| State | What is drawn | Notes |
|---|---|---|
| Loading | the shared loading row in place of the cards, **Create** inert | while the templates' files are read (the index is the shell's own: E-3 draws the button only once it has answered, so the field never waits on it) |
| Template unreadable | the shared error line in the sheet, naming the template, with **Retry**; the other cards stay usable | a template file that does not read does not hide the others |
| Ready | one card selected, empty title | **Create** is inert with an empty slug and says why under the field: « Give the page a title with at least one letter or digit. » (`fr`: « Donnez à la page un titre d'au moins une lettre ou un chiffre. ») |
| Name taken | « A page named "<slug>" already exists here. Choose another title. » (`fr`: « Une page nommée "<slug>" existe déjà ici. Choisissez un autre titre. ») under the field, straight quotes as written; field in the error colour; when E-36 is opened from the **+** of the home the folder is named: « A page named "<slug>" already exists in <folder>. Choose another title. » (`fr`: « Une page nommée "<slug>" existe déjà dans <folder>. Choisissez un autre titre. ») | judged on the logical path across the union of stores (index) and, if the index was stale, on the `409` of the write; nothing written, focus back on the field; **Create** stays available (the user may retype) |
| Writing | **Create** inert with the shared busy mark | one write at a time |
| Write refused | the line « The page could not be written. Try again. » (`fr`: « La page n'a pas pu être écrite. Réessayez. »; with the Folder field: « The page could not be written in <folder>. Try again. » / « La page n'a pas pu être écrite dans <folder>. Réessayez. ») in the sheet, title kept, **Create** available again | any other failure of the `PUT`, offline included: when the server does not answer (E-32 is shown above) the write fails and says the same line |
| Done | the sheet closes and E-4 opens the new page | the page is read-write: the user lands where B-27's forms are |
| No template | the button of E-3 is not drawn | the sheet is never reachable empty; the core ships « Project summary » and the seed « New page » (`CORE_TEMPLATES`, in that order: « Project summary » stays the first card, so the card selected by default when E-36 opens from E-3 is the one of today and « New page » comes second, after it), so in practice the sheet always has a card where the folder can be written. The gallery opened by « New from template » (E-3) lists every core seed, « New page » included (same card, same texts as above): it is the same empty page, reached by another path, and the gallery is not filtered for it |
| One seed only (opened by **New page** of E-38) | the single card is drawn selected, with its name and line (the same texts as the entry: « New page » / « An empty page, with just a title. », fr « Nouvelle page » / « Une page vide, avec seulement un titre. »); no picture, so the card is the image card without its picture block: name and line fill it, no empty space, no neutral fill; no Folder field; Create writes `<folder>/<slug>.md`; Name taken reads as in a folder, the line without the folder name (« already exists here ») | decided (mandat): the card stays, it is not a name-only sheet. Loading and Template unreadable do not apply: the seed `core/page` is carried by the core, not read from a file, so the card is there at once and Create is available as soon as the title has a letter or digit |

Keyboard: `Esc` closes (focus returns to the button), `Enter` in the field creates. Phone: the shared bottom sheet; the cards stack in one column, and so does a long list of templates (the sheet scrolls; a long name or line wraps, a long title scrolls in its field, the file name is cut at 80 characters). Texts are `en` and `fr` (« Nouveau depuis un modèle », « Titre », « Créer », « Annuler », plus the lines above). Rights: the matrix roles (Owner, User, Agent) all write where the folder can be written, so none of them is held back as such; the button is hidden only where the folder cannot be written (a read-only store, a folder an app absorbs) or no template is shipped, and that rule is E-3's, written once above.

**E-31 — redrawn.** Existing blocks: `timeline` gains `view=bars|list` (bars: today's drawing, kept; list: the dated entries as rows with the same state words; under a 640 px viewport the bars fold into this list whatever `view` says, a drawing only, since a bar cannot carry its label there), its settings show the two as pictures; `subproject` keeps `rows|cards` and is redrawn on the shared card, pill and spacing of the charter. Both keep every rule of E-31: amber means only the owner's *Amber*; a late phase or milestone is a dashed outline in `--text-muted` with the word « late » / « en retard » as its name; same entries from the same walk. New blocks, from `etat-projet-page.html`: **progress** (three tiles, the Progress one carrying a meter, or one bar; empty: « No page below this page yet. »), **milestones** (done / next / late / planned; empty: a sentence naming **Edit data**), **risks** (table or cards; level as a word pill: *High* danger, *Medium* neutral, *Low* plain; never amber). The three appear in the gallery (E-34) under the group **Project** with their picture and line; `milestones` and `risks` open their E-35 form after an insertion; `progress` opens E-6. The states of the three new blocks: **empty** (`progress`: the sentence above; `milestones`: « No milestone yet. Use Edit data to add one. » / `fr` « Aucun jalon pour l'instant. Utilisez Modifier les données pour en ajouter un. »; `risks`: « No risk recorded. Use Edit data to add one. » / « Aucun risque noté. Utilisez Modifier les données pour en ajouter un. »; on a page that is not editable (E-4 read-only, a reader) the same sentence without the second part, since **Edit data** is hidden there); **one row**; **many rows** (the list scrolls inside the page, nothing is truncated; long labels wrap; `depth=subtree` on a large folder draws the same three figures, only counted); **an unreadable line**, named under the block as « Line not understood: <the line> » (`fr` « Ligne non comprise : <la ligne> »), kept and shown in **Raw**; **loading** while the index loads (the shared loading row); **index unreadable** (the shared error line with **Retry**); **offline** (the last index read stays drawn, E-32 speaks). Light and dark, desk and phone, are drawn by the bench. The state table's E-31 row gains these three blocks with the lines above.

**Components.** The cards, pills, meters, table, sheet and field are the charter's existing ones: `Button`, `Sheet`, `Field` with `adestia-input` (an alert icon in error; **Create** is the accent button, not ghost), `tableblock`, `timeline` (`view=list`), `Section`. The design-system verdict (`gardien-design-system`, reported without change) adds the variant `adestia-card--static` (the card without hover or press, for a card that is not a control) and four components, all in `components.css`, each with its entry in `docs/charte.md` §4:

- **Image card** (E-36): a card with its picture above name and line, one of a `radiogroup`; arrows move the choice, the chosen card shows the accent outline and `aria-checked`.
- **State pill**: a word *and* an icon, never the tint alone (done, next, late, planned; High, Medium, Low); late is the dashed `--text-muted` outline, High the danger tone, Medium neutral, Low plain; never amber.
- **Figure tile**: a big number over a label; the three tiles of **progress** fold to one column by a container query, not a viewport one.
- **Meter**: a bar with `role=progressbar` and its value in words; a danger variant is not delivered.

An error of the write is a line inside the sheet, never a toast.

## The copy box in E-16 (`adestia-bloc-a-copier`)

**B-copie-1** adds one element to the thread of E-16 (and wherever `Bubble`/`Prose` draw an
agent's reply): the **copy box**, drawn from a code block whose info string is `copy` and only
there. It is not a new screen, a state of the list or a new gesture of the conversation: the
five of P-2 step 9 stay (six since `adestia-desarchiver-conversation`, which adds unarchive).

**Anatomy.** A frame (`.adestia-copybox`) inside the reply: border `--border`, background
`--surface-sunken` (the same sink as a code block, so it reads as "set apart" in light and dark
and in every skin), radius `--radius-sm`. The text sits in the page's reading font
(`--font`, not `--font-code`), `white-space: pre-wrap`, wrapping at the bubble's width, no
horizontal scroll: an email is read, not parsed. The button is at the top-right corner,
overlaid on the first line's right padding (the box reserves that padding), an icon-only
`<Button icon="copy">` (`.adestia-btn--icon`, the design system's button, not a bare span as in the mockup), 44 px target on a phone: the rule of the composer's icons is repeated for `.adestia-copybox .adestia-btn--icon`. Spacing and radius come from tokens (`--space-1`, `--radius-sm`); the mockup's 4 px and 8 px, and its 32 px button, are drawings: the built target is 44 px on a phone. The frame is listed in `docs/charte.md` § 4 (Copy box).

**States.**

| State | Draws |
|---|---|
| streaming (reply still arriving) | frame and text, **no button** |
| ready | icon `copy`, accessible name and tooltip `t('Copy')` |
| copied | icon `check`, name `t('Copied')`, two seconds, then ready; `aria-live="polite"` announces it |
| failed | icon `x`, name `t('Copy failed')`, until the next press or three seconds; the text stays selectable |
| empty text (a `copy` block with nothing in it) | drawn as an empty frame without button |
| settled reply, fence never closed (turn interrupted, errored, or reloaded from history) | the text after the opening fence is the box, **with** its button: only a reply still streaming hides it, since a settled message cannot say whether the fence was closed |

Texts. `t()` keys, with their French value: `Copy` → « Copier », `Copied` → « Copié »,
`Copy failed` → « Échec de la copie ». Accessible name and tooltip are the same string in each
state (ready, copied, failed).

Given a settled reply with a `copy` block, When the reader presses the icon, Then the clipboard
holds the block's text and the icon turns to `check` for two seconds. Given the copy is refused,
Then the icon turns to `x` and the text stays selectable. Given the reply is still streaming,
Then the box has no button. Given a `copy` block with nothing in it, Then an empty frame is drawn
and has no button. Given a settled reply whose `copy` fence was never closed, Then the text after
the opening fence is in the box and the button is there. Given two `copy` blocks in one reply, When
the reader presses the second icon, Then the clipboard holds the second block's text only. Given a
long word without spaces, Then the box wraps it and shows no horizontal scroll. Given an Owner or a
User, Then both see the same box and the same button.

Exact text. Given a block whose value is three lines with a blank line between two of them
(`Bonjour Anne,`, an empty line, `Je confirme jeudi.`), When the reader presses the icon, Then the
clipboard holds those exact characters, line breaks and blank line kept, with no fence line, no
final newline and no markup, and pasting it in a mail client shows the same three lines.

Extreme content. A long text (three pages): the frame grows with it, the button stays at the
top-right corner of the frame and scrolls with it. A word without spaces (a long URL) wraps
(`overflow-wrap: anywhere`). A one-line text: the frame is as tall as the button. Several `copy`
blocks in one reply: each has its own frame and its own button, each copies its own text.

Offline, permission refused: not applicable. The copy is local to the browser; the offline banner
(E-32) changes nothing about it, and no server call is made. Roles: Owner and User see the same
box and the same button, nothing is hidden or refused, including in a conversation read under
OIDC. The agent's only action here is writing the fence (skill `copy-block`). E-13: its delegated
threads share `Bubble`, so a `copy` fence in a delegated reply draws the same box with the same
button (the copy needs no right the reader lacks); this is rendering shared, not a new gesture of E-13.

Colour is never the only signal: the copied and failed states change the icon and the
accessible name. The label is not drawn as visible text (an icon-only control, as the header's).
No toast: the feedback is in the control (charte § 6, no toast system).

**Copy.** What goes to the clipboard is the code block's value, character for character (the
Markdown fence and its closing line are not part of it; neither is the final newline), as
`text/plain`. `navigator.clipboard.writeText` where it exists; where it does not (an instance
served over plain `http` on a LAN has no secure context), a hidden textarea selected and
`document.execCommand('copy')`; if both fail, the failed state.

**Mockup.** `docs/maquettes/copybox-e16.html`: the thread with a reworded email (French sample text, to paste
and compare, line breaks kept) in a box among two paragraphs, desk and phone, light and dark; it
draws four states (ready, copied, failed, streaming); the empty and unclosed-fence states are
specified above and not drawn.

**Not built here.** Copying a whole reply, the box in a page (E-5 keeps drawing a `copy` fence as
code), a download, a "send" button. A skin can restyle `.adestia-copybox` through tokens.

## E-38 Create — states and places (`adestia-decouverte`)

**Places.** The main one is the **+** button (Monsieur, 2026-11-19): (a) E-2, whether it has tiles or not, one **+** beside the « Ask » button opens the list; (b) E-3 header: **+**, beside **New from template** which stays and is the template shortcut. The complement: (c) E-2 with no tile but Settings (Monsieur, 2026-11-19 20:44): « Nothing to show yet. » stays; the current hint (« Turn a plugin on in adestia.config.yaml, or write a page — a folder holding one becomes a section ») is replaced by the entry buttons (at least **New folder**) and one line, « or turn a plugin on in Settings » (fr « ou activez un plugin dans les Réglages »; « Nothing to show yet. » fr « Rien à afficher pour l'instant. »); the word « Settings » links to the Plugins page (E-37); « no tile » means no tile and no section, so a folder created from here ends this state; the entry buttons are hidden while the list of the **+** is open; (d) E-3 empty (« This section holds nothing yet »): the entries of the folder as buttons. The **+** is drawn whenever the list for the place is not empty; the list is empty only on a read-only root or folder, and then nothing is drawn (every entry creates a page or a folder, so each needs the write right). **New page is not drawn on the home** (a), whatever the roots: the + of the home keeps its list without it (Monsieur, 2026-12-09); in a folder (b, d) it is drawn only where the folder can be written. **List.** A sheet (bottom sheet on a phone) of the buttons below, one per line; choosing one closes it and does what the button does. The buttons are the same list everywhere, filtered by where they are valid (`home`, `folder`; default both) and, in a folder, by `writableFolders` (E-36): a read-only folder offers none and its empty state is the one of today, unchanged (« This section holds nothing yet. », no button). On a read-only root, E-2 with no tile keeps « Nothing to show yet. » and the current hint to edit the configuration (nothing to create, so nothing replaces it). In this document « folder » is the word of the user for what E-2 draws as a tile and E-3 calls a section in its existing empty-state text; that text is not changed here. On the home the same rule reads on the root: **New folder** is drawn only when `''` is in `writableFolders`, and a `template` button only when at least one folder is; otherwise nothing is drawn. The **+** of (a) belongs to the home itself, beside Ask, not to the hero, so a skin that replaces the hero does not remove it.

**Components (gardien, `adestia-decouverte-creer-dossier`).** The **+** is `Button` ghost with the `plus` icon and the `aria-label` « New… » (fr « Nouveau… »), while the title of the list is « Create » (fr « Créer »), beside Ask outside the hero; the list is a `Sheet` (centred on desk, bottom sheet on a phone) of **Action rows** (new charter entry, `.adestia-action-row`, `app/Creations.tsx`), the same rows being the buttons of the empty states, which keep `EmptyState` and its text line; the folder-name sheet is `Sheet` + `Field` (error with its alert icon) + two `Button`s as `NamePrompt`, generalised into `ui/` with a `submitLabel` prop so that Rename reuses it; a folder created is an ordinary `Tile`; icon `folder-plus` joins the closed sprite list.

**Button.** Icon, label, one line (`line`). Core: **New folder** (fr « Nouveau dossier »; `folder-plus`, valid on home and in a folder; in a folder it makes a sub-folder). Core: **New page** (fr « Nouvelle page »; `file-text`, the default creation icon; valid in a folder only, and only where the folder can be written; line « An empty page, with just a title. », fr « Une page vide, avec seulement un titre. »; B-nouvelle-page-1). Plugin buttons come from enabled plugins only and carry the plugin's name as a caption when two buttons share a label.

**Rename (B-35).** In the E-3 header of a folder, a **Rename** control beside **+**, drawn only where New folder would be and the parent of the folder can be written too (both in `writableFolders`, the root being `''`; the server asks for both, so the button is never shown to meet a 403); never on a folder an active app owns. It opens the folder-name sheet above preset to the current name, button **Rename**, same states as creation: empty, unchanged (Rename disabled), name taken (under the field), not renamable (the server's reason under the field), write refused. Done: the sheet closes and E-3 reopens at the new address; if `unrewritten` is above zero a line says « n pages still point to the old name » (under a **Details** button, one **Close**: see « Rename, in detail » below). Light and dark, desk and phone, as the creation sheet.

*Rename, in detail (`adestia-decouverte-renommer`).* **Control.** A text button with the `pencil` icon and the label **Rename**, in the E-3 header on the same line as **+** and **New from template**, after them; on a phone it keeps its icon and its accessible name and drops the visible word when the line would wrap (the title never truncates for it). Drawn from `writableFolders` alone, so it is absent on a read-only folder or one whose parent is read-only, and also absent when the answer to `GET /api/pages/index` carries no `folders` entry for it (an address typed by hand for a folder that does not exist shows E-3's usual empty state, no control). **Sheet.** The folder-name sheet, title « Rename folder », the field preset to the last segment only (the parent path is shown above the field as plain text, not editable, so the user sees that the folder stays where it is), text selected on open, button **Rename**, **Cancel**. Rename is disabled while the field is empty or equals the current name, or while the request runs (button shows the busy state, the field is read-only). Enter confirms, Escape closes; focus returns to the Rename control on close. **Errors, under the field, the sheet stays:** 409 « name already taken » (also for a name taken in another store), 400 the slug rule's message (as E-36), 422 the server's reason in words (« this folder is named in the configuration », « several stores hold this folder »), 403 « this folder cannot be written », 404 « this folder no longer exists » with **Close** (the sheet cannot succeed), any other failure the generic error line « Something went wrong. Try again. » / « Une erreur est survenue. Réessayez. » with **Retry**. **Offline:** if the server does not answer on confirm, the same generic line shows (the E-32 banner says the server is down above the sheet), the typed name is kept, nothing is written, and Retry sends again once it answers. The sheet is never closed by a failure. **After.** The sheet closes, the shell opens E-3 at the new path (the tab, if the folder was open in one, is rewritten, and every tab of a page inside it too), the index is read again. If `unrewritten` is above zero, a notice under the E-3 header, one line « 2 pages still point to the old name » (French « 2 pages pointent encore vers l'ancien nom ») with a **Details** button (neutral `--sm` Button, `aria-expanded` and `aria-controls`; not a raw `<details>`) that unfolds a column of links to the pages (each target at least 24 × 24 px, wrapping, never truncated) and **Close**; it stays until closed or until the user leaves E-3, and is not a toast (charte § 6). `unrewritten` of zero draws nothing: the rename is silent when nothing was left behind. **Roles.** Owner and User alike; under OIDC the same rule. **Extreme.** A very long name wraps in the field and is cut by the slug rule's length limit; a folder of thousands of pages shows the busy state until the answer, and a refusal never leaves the sheet half-applied. **Mockup.** `docs/maquettes/rename-e37.html`: the E-3 header with the control, the sheet (preset, name taken, not renamable) and the notice line with its `--warning` tint and icon, desk and phone, light and dark; the unfolded Details, the busy state, the 400/403/404 errors and the icon-only control on a phone are specified here and shown by the bench captures of the screens task. **Not built here.** Moving a folder, a redirect from the old name, an undo, renaming from E-2's tile.

*Rename, as built (`adestia-decouverte-renommer-ecrans`).* `app/RenameFolder.tsx` (the control, the sheet call to `POST /api/folders/rename`, the notice), `app/ui/Notice.tsx`, `ui/NameSheet` with `context`, `selectOnOpen` and a refusal that carries its words (`then: 'retry' | 'close'`). The control is drawn by `canRename`: the folder and its parent in `writableFolders`, the folder in `folders`, `ownerOf` empty. On a phone the word is hidden (CSS, `.adestia-btn__word`) and the `aria-label` stays. The sheet sends the **slug** of the typed name, as creation does; unchanged means the slug equals the current last segment. After success the notice state is kept outside the screen (it must outlive the sheet and the move to the new path) and goes when the user leaves the folder or presses Close. **Details**: the route answers a count, not a list, so the shell finds the pages by reading the pages the index lists (eight at a time, the first 400 at most, stopping at the count) for a path link into the old folder; the list can therefore be shorter than the count (a page whose write failed and that is out of the first 400), and says so when it finds none. The shell's tabs (`adestia.tabs`) hold conversation ids, never page paths, so there is nothing in them to rewrite; the route is the only place that mends paths. The notice sentence is `--text` on the tint, since `--warning-text` measures 4.31 there in light (charte § 4, Reference notice).

*Design system (gardien verdict, `adestia-decouverte-renommer`).* Existing: Button (neutral `--sm`, `pencil`; on a phone `.adestia-btn--icon` with `aria-label`), Sheet (the folder-name sheet of `adestia-decouverte-creer-dossier` in a rename mode: title, preset value, button label; no second sheet), Field with `.adestia-field__error`, Failure (Retry, or Close on 404), Button `busy`, and the parent path as plain `--text-muted` `--text-sm` text. The sheet's initial focus goes to the field with its text selected (`data-autofocus`; to add to the charte's Sheet line). **New: Reference notice** (`.adestia-notice` with `__text`, `__list`, `__actions`; future `packages/web/src/app/ui/Notice.tsx`, CSS in `styles/components.css`), starting from the page banner `.adestia-editor__changed` and the offline banner's `--warning` 12 % fill: `role="status"`, flex `space-between`, gap `--space-3`, padding `--space-2` `--space-3`, radius `--radius-sm`, text `--warning-text` on `--warning` at 12 % over `--surface`, `triangle-alert` icon that does not shrink (state said by icon, word and tint), buttons under the sentence below 820 px, no animation; its pairs are measured in both themes before it enters charte § 5, and it is added to charte § 4 with the Sheet autofocus line. No new token. The mockup draws **Details** as a button (neutral `--sm`), as built.

**States of the list and of the sheets (plugins tranche).** Loading: until `writableFolders` has answered the **+** is not drawn (no grey placeholder), as E-3's New from template; an index in error leaves it absent, with the shell's own error line. Offline: the list opens (it is local data); choosing New folder or a template and writing fails with the existing « write refused » line, the sheet staying open (E-32 for the connection banner). Extreme content: the list scrolls inside the sheet, a label or `line` longer than the row wraps (no truncation), two identical labels each carry their plugin's name; « sans objet »: no limit on the number of entries. Folder-name sheet and Rename: while writing, the button shows busy and is inert, the field is read-only; a name the slug rule refuses shows « this name cannot be used » under the field; a long name wraps in the field. **E-36 opened on a creation** shows the same sheet as from the button: one card (the creation's template, selected), the **Title** field, and, from the home, **Folder**; if the template file the creation names is missing or unreadable the card is replaced by « This template cannot be read » and Create is inert (the gallery's « other cards stay usable » does not apply). **Folder field**: absent while the index has not answered (Create inert); when only one folder is writable the field is still drawn, with that single option; options wrap on a phone; « Name taken » reads the sentence of the States table, the chosen folder named; « write refused » also names the folder. **First state of a Journal creation**: the cover page opens in E-4 beside a folder that does not exist yet; the Journal screen shows nothing new until the first entry creates the folder (nothing is created for it, AD-37).

**What a button does** (`action`): `folder` (core only); `New page` is a `template` button on the core seed `core/page`, opened without the Folder field (a folder is always open when it is drawn); `template` (opens E-36 on that template, in the open folder or, from the home, E-36 opened with one added field, **Folder**, a choice among `writableFolders` (the root first when `''` is writable, as New folder is drawn only then), preset to the first; E-36 opens directly on that creation's template, listed in the plugin's `templates` key or not, without the gallery; E-36 opened from E-3 does not show it); nothing else: a line never fills the composer or asks the agent (Monsieur, 2026-11-19).
**Wording.** en: « New folder », « Folder name », « Create », « Cancel », « Rename », « Root », « Task list », « Journal », « New page »; fr: « Nouveau dossier », « Nom du dossier », « Créer », « Annuler », « Renommer », « Racine », « Liste de tâches », « Journal », « Nouvelle page ». « Section » in E-3's empty state names the same folder (the shared sentence is not changed here).

**Plugin buttons, tranche `adestia-decouverte-plugins` (gardien: existing components only, no token).** A plugin button is the same Action row as the core's; its `icon` is a name of the closed icon set, and a name outside it (or none) falls back to the set's plain page icon (decided here: a manifest is data, an unknown name must not leave a hole). The plugin's name caption shows only when two enabled creations share a label in the list being drawn. In the **Folder** field of E-36 (a native `select` in a `Field`, `.adestia-select`) the root is the first option when `''` is writable, labelled « Root » (`fr`: « Racine »), otherwise the list opens on the first writable folder; then the other `writableFolders` in path order; the field is absent when E-36 opens from E-3 (the open folder is the place). Folder choice is kept only for that opening. The cards of the two new templates (Journal, Liste de tâches / Task list) bring a 160×72 SVG each like `project-status.svg`, checked light and dark in the bench at the card's 72 px.

## E-37 Plugins (`adestia-plugins-reglages`)

**What it is.** A settings page like E-14 and E-10, not a new kind of screen: heading and back to E-9,
then three groups of rows, then the restart bar of E-14 (reused as is: `RestartBar`, `useRestart`).

**Rows.** One per plugin, grouped by the page (`Plugins.tsx` filters `loaded`: Active, then Found-not-active, then Refused);
inside a group, in the order `GET /api/plugins` returns, which is discovery order (the server sorts nothing itself; folders are read sorted by path in `extensions.ts`). A row: the plugin's id as its name, a **kind chip**
(`app`, `feature`, `tool`, `core` — new variant `.adestia-state--kind` of `.adestia-state`: pill, mono `--text-xs`, `--border`, `--text-muted`; `core` in `--accent-text` on `--accent-quiet`; not interactive, the word carries the meaning), the manifest's one-line description, a
muted "found in the plugins folder" / "found in source `<name>`", and on the right a **switch**
(the shared toggle of E-14's boolean fields) labelled with the plugin's name. A degraded plugin
(`severity: degraded`) keeps its place in Active with a `triangle-alert` line under it carrying the
problem. A **refused** row has no switch, a `circle-alert` and its reason (the translated one when it
has a code, the English line otherwise, as E-19); a refused row never carries a kind chip: it shows only its id and the reason
could be read. Core plugins: chip `core`, a disabled switch that is on, "always on" as its accessible
description.

**Pending.** A row whose wanted state (the file) differs from its loaded state (the running instance)
shows a chip "Active after restart" or "Off after restart" with the `rotate-ccw` icon of E-14, and
sits in the group of its *loaded* state until the restart. The restart bar shows while any row is pending.

**Where the toggle's state comes from.** The switch shows the *wanted* state; the group shows the
*loaded* one; both from one `GET /api/plugins`.

**Roles.** As E-14: no role check, every signed-in identity; the agent sees no page.
**Phone.** One column; the switch stays at the right edge, 44 px target; kind chip and origin wrap under
the description; the restart bar as E-14.

### States of E-37

| State | What shows |
|---|---|
| loading | the shared loading row under the heading; no groups |
| read failed | the shared error line with **Retry**; no groups |
| normal | the three groups (an empty group is not drawn); a count line "N active of M found" |
| nothing found | the lede "Nothing is installed here yet.", then "No plugin found." and where the instance looks (the plugins folder path from the payload) |
| config not exposed (instance started without a config file: `GET /api/plugins` answers 404) | no rows; the line E-14 shows for this case; the E-9 tile stays drawn, without a count |
| file read-only / unreadable / invalid | rows read-only, switches inert, the file's reason, as E-14 |
| flipping | the switch is busy until the write answers; others stay usable |
| flipped | the row's pending chip, the restart bar |
| write refused | the shared error line under the heading with the server's reason; the switch returns to its state |
| stale (the file changed since the page read it) | "The file changed since this page loaded" with **Reload**, as E-14's stale file |
| restart pending / asking / waiting / blocked / failed | exactly E-14's states and sentences; "Coming back…" lasts until the instance answers, the E-32 banner shows above it meanwhile |
| after the restart | rows in their new groups, no pending chip, no bar |

Dark and light, desk and phone: the rows use the E-14 tokens and the chip and toggle components that
already exist, except the kind chip above. Design-system verdict (`gardien-design-system`, conception): 11 existing (`Tile`, `BackButton`, `.adestia-config__group`/`__lede`/`__field`/`__locked`/`__restart` with a `rotate-ccw` icon variant, `.adestia-toggle` incl. a busy variant, `.adestia-save--warn`/`--error`, `RestartBar`, `Loading`, `Failure`, `EmptyState`), 1 new (the kind chip). Not yet in `docs/charte.md` (the repository declares no design system; to be entered with the code): the icon variant of `__restart`, the busy toggle, `.adestia-state--kind`, the plugin row, `RestartBar`, `.adestia-save--error`. The 44 px phone target is held by the row's hit area or an `@media` rule for the row.

*The official creations, as built (`adestia-decouverte-plugins-officiels`).* Three plugins declare a creation in `adestia-plugin.json` (`creations` + `templates`), nothing in the core: **Project status** (`project-management`, `templates/project-status.md`), **Journal** (`journal`, `templates/journal.md`, `type: journal`, the cover page beside the folder the plugin reads as the journal) and **Liste de tâches** / *Task list* (`todo`, `templates/task-list.md`, a page with the `:::checklist` block, no `type`). Icons `chart-column`, `book-open`, `check` (the closed set); cards are 160 × 72 SVG. Turning a plugin off removes its line from the **+** and its card from E-36. The eight other plugins add no line (`docs/donnees.md`).

## E-39 Folder settings and the E-3 changes (`adestia-dossiers`)

**The Folder link** (the one gesture back to the classic view, B-39/B-40): drawn by the shell, not by the plugin, one component with the `folder-open` icon, in its own row at the top of the body (the folder's name on the left, the link on the right, as `docs/maquettes/dossier-reglages.html`), when the page shown on E-4 is a folder's replacement page and on the screen of a plugin that owns the folder, never floating alone; label **Folder** / `fr` **Dossier**, target `#/section/<folder>?classic`; absent on any other page or screen. It is shown to everybody, including in a read-only folder (it only navigates). States on E-4: the link carries the folder's displayed name as tooltip; if the replacement page cannot be read (refused or missing), E-4 shows E-8 and the **Folder** link is drawn there too. **A replacement page that points at a missing file** opens the classic E-3 at `#/section/<folder>` with no error screen and no message. P-23 step 3 uses it.

**Places.** **Folder settings** (icon `sliders-horizontal`, not the gear of the app's settings; fr « Réglages du dossier ») in the E-3 header, in the action row (below), drawn only where the folder can be written (it is in `writableFolders`; the settings file lives in the folder). When E-3 opens a replacement page (B-40) E-4 shows a **Folder** link in that row (the shell draws the same link on the screen of a plugin that owns the folder) to `#/section/<folder>?classic`, which opens the classic E-3 whatever the setting; E-3 reached that way offers **Folder settings**, so the choice can always be undone from the interface.

**The header action row** (E-3, new component *action row*): the header of E-3 draws its actions as one row of buttons, right-aligned after the title: **Folder settings** (icon `sliders-horizontal`, not the gear of the app's settings; fr « Réglages du dossier »), **New from template**, **+**, **Rename**, each only where its own rule allows (matrix below). The labelled buttons fold into their icon alone below `40rem` of header width (the rule of « E-3 header » above, not the 820 px window; on a phone the header is narrower than that, so the fold holds there too): **Folder settings**, **New from template** and **Rename** keep their label as accessible name and tooltip; **+** has no label. Same order, same Tab order, at every width.

**The sheet** (bottom sheet on a phone, as the other sheets). Fields, top to bottom, with their exact labels (`fr` between brackets):
- **Name shown** [Nom affiché]: a text field preset to the current display name; empty = the folder's own name. Help: « Empty shows the folder's own name. » [« Vide : le nom du dossier. »]
- **Icon** [Icône]: a new radiogroup with a first choice **None** [Aucune] and the six folder pictograms of the mockup (`FOLDER_ICONS` of `IconPicker.tsx`: `sliders-horizontal`, `file-text`, `image`, `list`, `plus`, `pen-line`), not the whole icon set of the shell; a single Tab stop, arrows choose. The stored name is drawn as that pictogram on the folder tile (E-3 header, home card), never as its raw text.
- **Colour** [Couleur]: a new radiogroup of the twelve `--adestia-hue-*` tokens plus **None** [Aucune], each swatch named by its hue (accessible name, never a hex).
- **Show attachments** [Afficher les pièces jointes]: a switch, on by default.
- **Replacement page** [Page de remplacement]: a choice among the folder's own pages and **None — the classic view** [Aucune — la vue classique]. Help: « Opening the folder shows this page. The classic view stays one link away. » [« Ouvrir le dossier montre cette page. La vue classique reste à un lien. »]
- If the folder declares a plugin `app:`, a read-only line « Opens as the *journal* screen » [« S'ouvre comme l'écran *journal* »], *journal* being the plugin's id as `app:` declares it and the help of the replacement choice adds « It is behind that screen. » [« Elle passe après cet écran. »]
- **Cancel** [Annuler], **Save** [Enregistrer]. Escape and Cancel change nothing.

States of the sheet, by the grid:
- *Normal*: as above. *Empty* (a folder with no setting yet): name = the folder's own name, icon None, colour None, attachments on, replacement None; Save is enabled (writing the defaults changes nothing visible).
- *Loading*: the button exists only once the shell's index has answered (E-3 shows its own loading row before), so the sheet opens with its data.
- *Saving*: Save reads « Saving… » [« Enregistrement… »] and is disabled; Cancel stays.
- *Write refused* (the server answers an error): an error line under the fields, « The settings could not be written. Try again. » [« Les réglages n'ont pas pu être écrits. Réessayez. »]; the sheet stays, the entries are kept.
- *Permission refused* (401/403 at Save, the right was withdrawn since opening): the same sheet and error line with the text « You can no longer change this folder. » [« Vous ne pouvez plus modifier ce dossier. »], Save disabled.
- *Revision conflict*: « The folder settings changed. Reload » [« Les réglages du dossier ont changé. Recharger »]; the button re-reads the file into the fields.
- *Offline* (E-32 shows its banner): the sheet stays open and keeps the entries; Save is disabled, with the line « You are offline. » [« Vous avez perdu la connexion. »], and returns to enabled when the connection does.
- *The folder has no page*: the replacement choice is disabled and says « This folder holds no page yet. » [« Ce dossier ne contient encore aucune page. »].
- *The saved replacement page is missing* (deleted, moved): the choice opens on a first entry « *name* (missing) » [« *nom* (introuvable) »], selected, so Save does not silently clear it; choosing **None** or another page replaces it.
- *Extreme content*: a long name, a long page title and a folder of dozens of pages never widen the sheet: texts truncate on one line with the full text in the tooltip; the page choice scrolls inside its own list.
Light and dark, desk and phone. Mockup: `docs/maquettes/dossier-reglages.html`.
**Components, from the design-system verdict.** Three new ones, each entered in the charte inventory (§ 4) and styled in `components.css`: the **setting row** (`SettingRow.tsx`: label, optional help, control), the **icon picker** (`IconPicker.tsx`) and the **colour picker** (`HuePicker.tsx`), the two radiogroups above, all under `packages/web/src/app/ui/`; the Cancel/Save row at the foot of the sheet reuses the existing sheet foot (`.adestia-sheet__foot`) and adds no component. Two changes to existing ones, both on E-3: the empty-folder `EmptyState` already takes an `action` slot (E-2 and E-3 put the creation buttons there), so it needs no new variant, only more content: **+**, **New from template** and **Folder settings** together where each is allowed; and the header buttons fold to their icon alone at 820 px and below (`--breakpoint-mobile`), the label kept as the accessible name.

**E-3, the Attachments brick.** After the pages, a block **Attachments** (count in its heading): one row per file, name, type icon, size, as the attachments strip of E-4 draws them, opened in the same viewer or downloaded; at most twelve rows, then « Show all n ». Absent (not an empty brick) when the folder holds no listable file or when `attachments: false`. The counters and the `Inside` tiles never count a file or `.folder.md`. The old exclusion of the index page from the cards is gone: `INDEX.md` and the homonymous page are cards like any other. States: loading (the shell's row, « Loading attachments… » [« Chargement des pièces jointes… »]); none (brick absent); error (the file list fails: the brick shows « The attachments could not be read. » [« Les pièces jointes n'ont pas pu être lues. »] with **Retry** [**Réessayer**], the pages stay); offline (the brick keeps the last list it held, as the cards do); read-only folder or reader: the brick is shown and every file opens or downloads, nothing in it writes; extreme: a long file name truncates on one line with the full name in the tooltip, and the twelve-row limit holds.


## `adestia-synthese-projets` — the project summary (E-synthese-1, E-synthese-2)

Drawn by the core like E-7 (layout registered for `project-summary` in `useContributions.ts`, before the plugins'). Light and dark, desk and phone. Mock-up: `docs/maquettes/synthese-projets.html` (drawn).

**E-synthese-1.** The page's own text first, then a toolbar, then the table. Toolbar: the count (« 7 projects », « 3 of 7 projects » when a filter hides some), **Filter** (opens a row of filter chips; each chip is one column, its condition and a remove `×`), and **Table settings** (icon `sliders-horizontal`, right of the page title in the toolbar line, only where the page can be written). Header cells are buttons: a click cycles ascending → descending → none (`aria-sort` says it; the arrow icon says it); one column sorts at a time; empty values go last whichever the direction. Text sorts by locale, number numerically, date by its ISO text, list by the order of its values. Filters: text *contains*; number *from … to …*; date *from … to …*; list *one or more values* plus *Other* (values outside the list) and *Empty*. The **Name** cell is a link to `#/page/<path>` (with `?store=` when two stores hold it); the browser's back returns with sort and filter as left (kept in memory per summary page for the session; the scroll position is the browser's own, no restore is built, as E-3). On a phone the table scrolls sideways under a frozen Name column; nothing wraps into a card.

Cells: the **Status** column draws the `adestia-stat` tone chip (`toneOf`), never a bare word; a date reads in the reader's language; a number is right-aligned. An editable cell shows its control on hover or focus and always on a phone: a text/number/date input (confirmed by Enter or blur, cancelled by Escape) or, for a list, the shared select with the list's values. **Saving** shows the cell's own spinner and disables it; **refused** keeps the control open with the reason under it (« Not a number », « Not a date (YYYY-MM-DD) », « Not in the list ») and writes nothing; **write refused** (« Write refused » [Écriture refusée]) and **revision conflict** (« This page changed. Reload ») say so in the cell and leave the old value; **offline** (E-32) makes every cell read-only with the banner as the explanation. A value outside the list is shown as written with a small « outside the list » mark and its cell opens on the list.

States: *loading* (the index is not there yet: the shared loader line « Loading… », no table); *empty scope* (« No project here. » naming the scope; with scope `space`, « No project in this space. »); *filtered to nothing* (« No project matches. » with **Clear filters**); *normal*; *unreadable column line* (a reference notice (warning icon and words) above the table naming the line, the column absent); *no column defined* (Name, which is never defined, plus the three default columns `project-status`, `start`, `due`). *Index failed or not answering after loading*: the shared error line « Something went wrong. Try again. » with **Retry**, no table. *Offline* after a first load: the last list is kept, every cell read-only, the E-32 banner above. *Permission refused* to read the page: the shell's refusal (E-8), no table. *Extreme*: a Name longer than the column wraps on at most two lines, the full title in the tooltip; a long value truncates on one line with the full text in the tooltip; many columns scroll sideways under the frozen Name; 500 rows are drawn whole (decided: no virtualisation). Between a save and the index refresh the cell keeps the saved value. Roles: whoever reads the page sees the table; whoever may write a project's page edits its cells; whoever may write the summary page sees **Table settings**.

**E-synthese-2.** The shared sheet (bottom sheet on a phone), titled **Table settings**. **Scope**: a radiogroup *Direct children* / *Whole depth* / *Whole space*, each with a one-line help. **Columns**: one row per column — **Field** (text; suggests the keys found on the projects of the scope; the three defaults are offered by their names), **Name**, **Type** (select: Text, Number, Date, List), **Values** (only for List: a token entry, one value per token; an empty list is refused), **Editable** (switch), move up/down, remove; **Add column** at the end. Refused in the row: an empty field or name, two columns on one field, a `|` in a name or value. **Cancel** / **Save**; Escape and Cancel change nothing. Saving writes `scope` and `columns` in the summary page's frontmatter (AD-synthese-2, -4); *saving*, *write refused*, *revision conflict* and *offline* as the folder-settings sheet (E-39). *Extreme content*: long names truncate on one line with the full text in the tooltip; thirty columns scroll inside the sheet.

Texts of the sheet (the exact ones; French in brackets): **Scope** [Portée] with the helps « Only the projects directly under this page » [Seulement les projets directement sous cette page], « Every project under this page, at any depth » [Tous les projets sous cette page, à toute profondeur], « Every project of the space » [Tous les projets de l'espace]; choices [Enfants directs] [Toute profondeur] [Tout l'espace]; **Add column** [Ajouter une colonne]. Row refusals, under the row: « Two columns on one field » [Deux colonnes sur un même champ], « A name is needed » [Il faut un nom], « A field is needed » [Il faut un champ], « Add at least one value » [Ajoutez au moins une valeur], « « | » cannot be used here » [« | » est interdit ici]. **Nothing is applied before Save** (no live preview). *Loading*: none, the page is already read. *No column defined*: the sheet shows the three default columns as rows (`project-status` named Status, `start`, `due`), none editable. A row has a grip to drag on a desk and the move up / down buttons on every row (the mock-up shows the buttons on one row as an example); **Editable** is a switch, **Type** a select, **Values** the token entry. *Save errors*: « Write refused » [Écriture refusée] and « This page changed. Reload » [Cette page a changé. Rechargez] under the footer; the sheet stays open with its edits.

Texts of E-synthese-1 (French in brackets): count « 7 projects » [7 projets], « 1 project » [1 projet], « 3 of 7 projects » [3 projets sur 7]; **Filter** [Filtrer]; **Table settings** [Réglages du tableau]; **Clear filters** [Effacer les filtres]; « No project here. » [Aucun projet ici.] for `children` and `subtree` (the empty state names the scope itself on a second line: « Direct children » / « Whole depth » [Enfants directs / Toute profondeur]), « No project in this space. » [Aucun projet dans cet espace.]; « No project matches. » [Aucun projet ne correspond.]; cell reasons « Not a number » [Pas un nombre], « Not a date (YYYY-MM-DD) » [Pas une date (AAAA-MM-JJ)], « Not in the list » [Hors de la liste]; the mark « outside the list » [hors liste]; the error line « Something went wrong. Try again. » [Une erreur est survenue. Réessayez.] with **Retry** [Réessayer]. *Unreadable column line*: one line above the table, « Column line n is unreadable and is left out: <the line as written> » [La ligne de colonne n est illisible et laissée de côté : …], the column absent. *Unknown scope*: the page reads as `children` and says so in the same place, « Unknown scope « x »: showing direct children » [Portée « x » inconnue : enfants directs affichés].

**At rest** (desk), an editable cell is drawn as a plain value with a dotted underline that tells it can be changed; a read-only cell has neither underline nor affordance; the control opens on hover or focus, always on a phone. The header line is one toolbar line: the page title on the left, **Table settings** on its right, then (below, same band) the count, **Filter** and the chips; the page's own text, if any, comes first above it.

**Components (verdict of `gardien-design-system`, design stage).** Existing: Button, Loading/EmptyState/Failure/Notice, `.adestia-stat` (to be entered in the charter inventory), Sheet, Segmented/Field/SettingRow. New, five, each specified here from the verdict and the mock-up, all in `styles/synthese.css` (the token entry in `ui/TokenEntry.tsx`), no new token:
- **Summary table** (`Synthese.tsx`): the charter's `tableblock` look (`--surface`, `--border`, `--text-sm`), one row per project, sticky header, first column (Name) frozen on a phone; numbers right-aligned; no zebra; row height `--space-8`; drawn whole.
- **Sortable header button**: a `<button>` filling the header cell, label plus an arrow icon (`arrow-up`, turned half a turn when descending, none) only when sorted, `aria-sort` on the cell, focus ring `--focus`; hover `--surface-hover`.
- **Filter chip**: a pill (`--radius-full`, `--surface-2`) naming column and condition with a remove `×` button (`aria-label` « Remove filter »); states: rest, hover, focus, editing (opens its condition control in a popover).
- **Inline editable cell**: states *rest* (the value), *editing* (the control: input or select), *saving* (cell spinner, disabled), *refused* (`--danger` border, alert icon and reason under it), *conflict / write refused* (message in the cell, old value kept), *read-only* (no affordance). The control shows on hover or focus on a desk, always on a phone.
- **Token entry** (values of a list column, in E-synthese-2): an input that turns Enter or a comma into a removable token; Backspace on an empty input removes the last; duplicates and `|` refused with a reason under the field; tokens wrap, none truncated below 20 characters.
No new token. The five new ones are entered in `docs/charte.md` §4 at assembly.

**Model Project summary (E-36).** A card in the gallery, shipped by the core: picture 160×72 as the others, name « Project summary », one line « A table of the projects of a folder ». It creates a page with `type: project-summary`, no `columns` (so the defaults), `scope: children`, and a line of text; the title is the name typed in the creation sheet, as for every model. It adds no row of its own to E-36's states.

## The library (`adestia-bibliotheque`) — E-11 redone, E-40, E-41, E-42

Framing of 2026-12-17, **form decided by the owner in session** (his list in the epic's discussion). Drawn in `docs/maquettes/bibliotheque.html` (desk and phone, light and dark; it replaces the first mockup, the sketch of three forms is withdrawn). The form: **no Library page under Settings**. **E-11 Instructions** sorts everything by origin; a component opens its **page** (E-40); **Importer** is a short sheet (E-41); the **catalogues** live in a window of their own (E-42), never mixed with components (« two notions that have nothing to do with each other »). Rejected: the pop-in, a page under Settings, catalogues and components on one page. E-12 disappears. Direction, components and tokens: the shared sheet, rows, state pill and kind chip of E-37; anything new (a text difference, a dependency tree) goes to the design-system keeper at the tranche — the framing names no token. **Words**: catalogue, component, plugin, skill, agent; never « package ».

**E-11 Instructions (redone).** Heading « Instructions » (« Ce que l'agent sait, et d'où ça vient. »), search field, **Importer** button, a **⋯** menu (**Vérifier les mises à jour** with « Vérifié il y a 2 h », **Gérer les catalogues…**). Three groups: **Les vôtres** — the files written by hand or by the agent, with **+ Skill** and **+ Agent**, cards open the text (Save, as today); **Importés** — « Venus d'un catalogue, avec ce dont ils ont besoin. Au démarrage, Adestia remet ce qui manque. »: one row per imported component (name, one line, counts « 1 agent · 5 skills », kind and catalogue, a **state pill**: *Mise à jour disponible* (accent), *Mis à jour* (until its page is opened), *Disparu en amont* (warning: the landed files stay), *Partiel sur ce moteur* (muted; « non compatible avec Codex »), *Conflit*; for one with dependencies a line « N dépendances · K conflits » that unfolds a tree of rows (each opens its page); a dependency that came with another reads « venu avec X » and is listed under it unless searched); **Fournies par Adestia** — « Livrées avec Adestia et ses plugins. En lecture seule. »: Todo, Planif, Journal… folded behind « N fichiers que l'agent lit, sans rien à régler — Afficher », read-only, **without the word « plugin »**. A lone instruction or rule imported from a catalogue is a row of kind « Instruction » or « Règle », like the others (state, update, **Retirer**; its page shows its text, read-only). Empty Importés: « Aucun composant importé. « Importer » montre ce que proposent vos catalogues. ». Loading and fetch-failed keep E-11's states.
**E-40 Component page** (`#/settings/components/<catalogue>/<kind>/<name>`, back to E-11). Heading = name, kind (« Plugin », « Skill », « Agent », « Instruction », « Règle ») · catalogue · version · imported on a date · « avec X » when it came as a dependency; the description. Sections: **Mis à jour d'office** (card, when an automatic update was installed: « <catalogue> installe ses mises à jour sans attendre », the changed lines, **Voir les changements**; opening the page marks it seen); **the update** (a card — **Mettre à jour** is disabled « renommez le vôtre pour mettre à jour » when a member it adds has a name an owner's file holds; the automatic one waits; « Nouvelle version dans <catalogue> » with the lines **+ arrive / − part / ~ modifiée** — dependencies included, e.g. « + conventions-git : nouvelle dépendance, arrive avec la mise à jour » — **Voir les changements** (text difference inline), **Mettre à jour**; « Mis à jour à l'instant » afterwards); **Ce qu'il apporte à l'agent** (a plugin: its members by kind, each opening its read-only file; a skill or an agent: **Son texte**, read-only « il change avec ses mises à jour »); **Dépendances** (the tree; *Déjà là* opens that component's page, *À vous* and *Conflit* open the owner's file that holds the name, *Arrive* and *Introuvable* are not links: they only exist on E-41 before the import); **Accès** — each program (« Programme suivi-tickets — Pas autorisé : il n'est pas lancé, le plugin est là sans lui » / « Autorisé : il tourne sur cette machine et l'agent s'en sert comme d'un outil », **Voir la commande**, **Autoriser** opening the sheet « Lancer le programme suivi-tickets ? » (the text of E-41, **Voir la commande**, **Autoriser** / **Pas maintenant**) / **Retirer l'autorisation**) and each hook « non installé »; **Retirer X** at the foot, with the line of why it is refused when a component or a file of the owner needs it (« X s'en sert : retirez-le d'abord », **Ouvrir X**). **Removal sheet** « Retirer X ? »: each dependency « Part avec lui » or « Reste : <who needs it> » (« était là avant », « votre skill Y s'en sert »); buttons **Retirer avec ses N dépendances**, **Retirer X, garder ses dépendances** (they become « demandé »), **Annuler**; a component with no dependency: « L'agent perd 1 agent · 4 skills… Vos propres instructions restent telles quelles. », **Annuler** / **Retirer**. A member of a plugin opens a read-only file page « Vient de <component>. En lecture seule : il change avec sa mise à jour. ». A file provided by Adestia reads « Fourni par Adestia. En lecture seule. ».
**E-41 Import sheet** (the shared sheet; full screen on a phone). Title « Importer »; search; catalogue chips (**Tous les catalogues** or one); components grouped by catalogue, each row: icon, name, line, « Plugin · 1 agent · 4 skills » or the kind, **Importer** or « Importé ». Opening one: kind · catalogue · version, description, **Ses dépendances** (tree, each Arrive / Déjà là / Conflit / À vous / Introuvable, with « ces noms sont pris par vos fichiers : ils n'arriveront pas ; l'import se fait, marqué « conflit » »), **Ce qu'il apporte** (members; a member without landing muted with its reason: « non compatible avec Codex », « Codex n'a pas de règle ciblée »), **Avant d'importer** (the program: « Lancer le programme suivi-tickets ? Le plugin l'apporte pour que l'agent s'en serve comme d'un outil. Il tournerait sur cette machine, avec vos droits. Sans votre accord, il n'est pas lancé et le reste du plugin est importé sans lui. », a switch **off by default** — on, the import authorises it —, **Voir la commande**; hooks « non installé »), the **name-taken** notice (« Vous avez déjà un agent nommé X, et ce plugin en apporte un du même nom. Deux agents ne peuvent pas porter le même nom : renommez le vôtre pour importer. », **Importer** disabled, **Renommer le vôtre…** opening the sheet « Renommer votre agent X » (« votre skill », « votre règle » likewise): a field, the owner's files that name it quoted with « Après le renommage, ce texte désignera l'agent importé. Changez-y le nom si c'est le vôtre que vous visez », never rewritten, **Annuler** / **Renommer**); **Retour** / **Importer**. A marketplace entry in another repository is greyed « dans un autre dépôt » with **Ajouter ce dépôt comme catalogue** (prefilled; not drawn in the mockup, written here).
**E-42 Catalogues window** (the shared sheet, from the **⋯** menu and from E-41). « Catalogues — Les dépôts où chercher des composants à importer. » One row per catalogue: address, « N composants importés en viennent », its setting line (« Mises à jour installées d'office » / « Mises à jour signalées, installées quand vous voulez »), **Retirer** (refused with the list while a component imported from it is there); **Ajouter un catalogue**: address, access token (optional), branch, **Installer les mises à jour d'office** (switch, off), **Annuler** / **Ajouter**; the setting is changed on a row. **Fermer**.
**E-37 Plugins** gains the line « Les plugins importés d'un catalogue sont dans Instructions » (a link to E-11), not drawn in the mockup.

### Roles × actions
As E-37: every signed-in identity may do everything (no owner/user distinction exists). The agent has a tool for every button (AD-56) and receives the landed files; none of its gestures is reserved to the person.

### States
| Screen | State | What shows |
|---|---|---|
| E-11 | no catalogue | Importés: « Aucun composant importé. » and **Importer** opens E-41 on « Aucun catalogue — Ajouter un catalogue » (E-42) |
| E-11 | checking | menu item « Vérification… » with a spinner; pills unchanged until each answers |
| E-11 | a catalogue does not answer | its components keep their pill; E-42 shows « Impossible de joindre le dépôt » (the reason) on its row |
| E-40 | no update / update / just updated / updated by itself | none; the update card; « Mis à jour à l'instant »; the automatic card until seen |
| E-40 | applying | **Mettre à jour** disabled « … »; on failure the reason, the old pin kept |
| E-40 | removal refused | the line « X s'en sert : retirez-le d'abord » and **Ouvrir X**; no Retirer |
| E-40 | gone | « Ce composant n'est plus importé. » and a link back to E-11 |
| E-41 | reading the repository / nothing found / clone failed | « Lecture du dépôt… » / « Aucun composant ne correspond. » / the reason and Retry |
| E-10 | a program authorised from a component | shows « from <component> » (E-40 link) beside the server; **Remove** (E-33) or an edit there releases it: the library's authorisation reads « Pas autorisé » (`docs/donnees.md`) |
| E-41 | name taken / dependency in conflict | Importer disabled with the rename sheet / the dependency marked Conflit, import allowed |
| E-41 | importing | **Importer** disabled; on failure the reason, nothing landed (all or nothing) |
| E-42 | adding / address refused | the form with the error of the old pop-in |
| all | offline | E-32 banner; buttons that write are disabled |

**Phone.** One column; rows wrap kind, source and pill under the name; E-41 and E-42 are full screen (the shared sheet's phone form); a text difference scrolls horizontally inside its block, never the page.

### The tranche `adestia-bibliotheque-plugin` — what it builds of these screens, and with what

It builds E-11 (redone: the three groups, **Importer**, the **⋯** menu with **Gérer les catalogues…**; **Vérifier les mises à jour** is not in its menu, the tranche `adestia-bibliotheque-mises-a-jour` adds it), E-41 (browse, chips, search, detail, « Ce qu'il apporte », the name-taken notice with **Importer** disabled — **Renommer le vôtre…** comes with `adestia-bibliotheque-agent-compagnons` —, **Importer**), E-40 (heading, « Ce qu'il apporte à l'agent », « Son texte », member file page, **Retirer** with the sheet without dependency, « Ce composant n'est plus importé. »), E-42 (add with the switch off, remove, the setting on the row, « Impossible de joindre le dépôt »), the Instructions tile of E-9 (« N composants importés » as its count line) and the line of E-37. Sections that later tranches fill are **absent**, not empty: no « Dépendances », no « Accès », no update card.

**Components** (verdict of the design-system keeper, 2026-12-17; inventory `docs/charte.md` § 4). Existing: `.adestia-chead` (headings), Field (search, form), Button (every action), `.adestia-igroup` (group headings), `.adestia-filecard` (a row of « Les vôtres », an imported component's row with a pill slot and counts, a plugin member on E-40), State pill `.adestia-state` and its kind variant `.adestia-state--kind` (Plugin, Skill, Agent, Instruction, Règle), Loading / ReadFailure / EmptyState, Popover (the **⋯** panel), BackButton, Sheet (E-41, E-42, removal sheet; on a phone it is the charter's bottom sheet `min(88vh, 720px)`, which is what « the shared sheet's phone form » above means), Remove confirmation's foot (Cancel neutral left, Retirer danger right, focus on Cancel), `InstructionEditor` read-only (member and text pages), Segmented (catalogue chips: one choice among « Tous les catalogues » and each catalogue — not Facet chip, a toggle), `.adestia-toggle` in a Setting row (E-42 add form), Notice (name taken, catalogue removal refused; the info variant of the mockup is not used by this tranche), Tile (E-9). New, specified in `docs/charte.md` § 4: **Action menu**, **Disclosure row**, **Pick row**, **Catalogue row**. **Pills of this tranche**: *À jour* = `--done`, *Partiel sur ce moteur* = `--low`, *Pin inconnu* = `--late` (dashed outline); each with its word and an icon (`check`, `circle-slash`, `circle-help`). **Tokens**: the mockup's `--bleu`, `--indigo`, `--emeraude`, `--ardoise` are not written; the component icon tile uses `Tile`'s `--tile-color` with the existing `--adestia-hue-*` (`ardoise` exists among the twelve hues of the Hue picker). **Icons** added to the closed list (`icons.ts`, charter § 2): `package` (a plugin), `bot` (an agent, replacing `users` on these screens), `download` (Importer), `ellipsis` (the menu), `git-branch` (a catalogue's branch).

**What this tranche leaves out of the screens, said so the tester does not look for it.** Absent here: the dependency tree and « N dépendances · K conflits », the removal sheet with three answers, **Renommer le vôtre…**, the section Accès and the program question, the update card, **Voir les changements**, **Vérifier les mises à jour** and « Vérifié il y a … » in the menu, the pills *Mise à jour disponible*, *Mis à jour*, *Disparu en amont*, *Conflit*, and the greyed « dans un autre dépôt » entry of B-53 (tranche `dependances`). The mockup draws them; the captures of this tranche are compared with it **on the parts it builds** (layout of E-11's three groups, the rows, E-41's list and detail, E-40's heading, « Ce qu'il apporte à l'agent », « Son texte », the removal sheet without dependency, E-42), and the states the mockup does not draw (*À jour*, *Pin inconnu*, *Partiel sur ce moteur*, « non compatible avec Codex », « Impossible de joindre le dépôt ») are judged against the texts below.

**Pills of this tranche, and when.** A row of « Importés » carries exactly one pill: *Pin inconnu* when the import has no commit (a migrated import without clone); else *Partiel sur ce moteur* when one of its members has no landing on this engine; else *À jour*. *À jour* says only « landed at its pin, every member in place »; it does not say the catalogue was looked at — the look comes with `adestia-bibliotheque-mises-a-jour`, which adds the other pills and their precedence. The full list of E-11 (B-50) is the union over the tranches.

**Texts and states of this tranche** (French as shown; English beside it in the locale files):
- E-11 search with no match, in each group: « Rien ne correspond à « <texte> ». » (the mockup's sentence). Group « Fournies par Adestia »: the sentence « Livrées avec Adestia et ses plugins. En lecture seule. » is the owner's drawn text and stays; « without the word plugin » applies to the **rows** (« Todo », never « Plugin Todo ») — the fold reads « N fichiers que l'agent lit, sans rien à régler » with **Afficher** / **Masquer**. The kind « Instruction » (a chip on a row) and the screen « Instructions » (heading) are two words on purpose: the chip is always beside a name. The list's loading, read failure with **Réessayer**, and the open file's states are E-11's rows of the States table above, unchanged; the new groups load with the list (one read, `GET /api/instructions` and `GET /api/library` together: one loading row until both answer; one failing shows its group's failure with **Réessayer**, the other group drawn).
- Long contents: every name, line, address or path wraps (`overflow-wrap: anywhere`), never truncated; « Ce qu'il apporte » lists all members grouped by kind with the count in the group heading (« Skills · 20 »), no inner scroll — the page scrolls; E-41's list is grouped by catalogue and filtered by the search, no paging; « Importés » shows every row.
- E-40 loading: the shared loading row under the back button; read failure: ReadFailure with **Réessayer** (404 → « Ce composant n'est plus importé. » with the link « Retour aux instructions »; 401/403 → the message without Retry, as E-11's open file). Removal: **Retirer** opens the sheet « Retirer <nom> ? » — « L'agent perd 1 agent · 20 skills. Vos propres instructions restent telles quelles. Vous pourrez le réimporter depuis <catalogue>. », **Annuler** / **Retirer**; while removing, **Retirer** is busy and the sheet stays; on failure the sheet stays open with the reason in a `--danger-text` line (« Le retrait a échoué : <raison>. ») and nothing is said removed; on success the page shows « Ce composant n'est plus importé. ».
- E-41: a catalogue whose clone holds nothing importable: « Aucun composant trouvé dans ce dépôt. » with **Gérer les catalogues…**; a search with no result: « Aucun composant ne correspond. »; no catalogue at all: « Aucun catalogue » and **Ajouter un catalogue** (opens E-42); one catalogue failing among several: its group shows its reason and **Réessayer**, the others are listed; importing: **Importer** busy « Import… », on failure the reason under the button (« L'import a échoué : <raison>. Rien n'a été posé. »); after success the row reads « Importé » and the sheet stays open. Name taken (409, or known from the listing's `nameTaken`): the Notice of E-41's text above (« Vous avez déjà un agent nommé X, et ce plugin en apporte un du même nom. Deux agents ne peuvent pas porter le même nom : renommez le vôtre pour importer. », « une skill nommée X … Deux skills … » for a skill), the single wording of the three — the mockup's variant is not used; **Importer** disabled. In this tranche the notice has no button: **Renommer le vôtre…** comes with `adestia-bibliotheque-agent-compagnons`; meanwhile the owner renames his file outside the sheet (asking the agent, or on disk), and the sheet, reopened, offers **Importer**.
- E-42: loading: the shared loading row in the sheet; read failure: Failure with **Réessayer**; no catalogue: « Aucun catalogue déclaré. » and the form open; the form's labels: « Adresse du dépôt », « Jeton d'accès » (« Facultatif. »), « Branche » (default `main`), switch « Installer les mises à jour d'office » (« Sinon Adestia les signale, et vous choisissez quand les installer. »), **Annuler** / **Ajouter**; a malformed address: « Il faut l'adresse d'un dépôt, par exemple github.com/equipe/catalogue. » under the field; a refusal of the server (option-like value, duplicate) shows its message under the form, the form kept; adding does not fetch the repository (as today, `POST /api/instruction-catalogues` validates the declaration only), so an unreachable repository is accepted and its row is marked at its first failed fetch; removal refused (409): a Notice under the row « Des composants importés en viennent : <liste>. Retirez-les d'abord. »; removal of a catalogue with none: immediate, no sheet (nothing landed comes from it).
- Offline (all four): E-32 banner; the lists already read stay as they are, not marked stale; every button that writes (Importer, Retirer, Ajouter, the switch, + Skill, + Agent) is disabled, the E-32 banner being the reason (visible on touch as on desk); opening a page or a file not yet read shows its read failure.
- The agent's gestures (B-52) have no screen of their own: in a conversation they show as tool calls like the other tools of `adestia`, and under the posture `ask` the existing confirmation card (E-17) asks before each one; what they changed shows on E-11 at the next read.
- The pin (B-46) is not shown on screen in this tranche except as *Pin inconnu*; it is proved by the routes.
- Read refusals (401/403) on E-41, E-42 and either group of E-11: the read's message without Retry, as E-11's open file; the rest of the screen stays.
- Empty groups of E-11: « Les vôtres » — « Vous n'avez encore écrit aucune instruction. » with **+ Skill** and **+ Agent**; « Importés » — always « Aucun composant importé. « Importer » montre ce que proposent vos catalogues. » (with or without a catalogue; with none, E-41 opens on « Aucun catalogue »).
- E-40 « Ce qu'il apporte à l'agent » is never empty: a skill, agent or instruction shows « Son texte »; a plugin whose form lists no member readable here shows « Ce plugin n'apporte rien que ce moteur sache lire. » and each member with its reason.
- *Pin inconnu* on E-40: the line under the heading « Importé avant le suivi des versions : Adestia ne sait pas encore de quel état du dépôt il vient. Ses fichiers restent tels quels. ». *Partiel sur ce moteur*: the pill is the same on every engine; the reason is on each member, on E-40 and E-41: « non compatible avec Codex » (an agent on `codex-cli`), « Codex n'a pas de règle ciblée » (a rule on `codex-cli`), « Pas de zone de règles sur ce moteur » (a rule on `claude-code` or `copilot-cli` until `adestia-bibliotheque-regles`).
- « Impossible de joindre le dépôt » on an E-42 row: shown when the **last fetch** of that catalogue in this server's run failed (listing its components in E-41; adding does not fetch) — `GET /api/library` gives `reachable: false` and the reason per catalogue, held in memory, not stored; a later successful fetch clears it. The row keeps **Retirer**.
- E-9 Instructions tile, its count line: « Aucun composant importé » / « 1 composant importé » / « N composants importés ».
- « Fournies par Adestia » is never empty on an instance (Adestia always delivers its own skills); were it empty, the group is not drawn. With a search active, an empty group reads « Rien ne correspond à « <texte> ». », never its empty text.
- Name taken by a lone instruction: « Vous avez déjà votre propre <CLAUDE.md>, et ce catalogue en apporte un. Renommez ou retirez le vôtre pour importer. », **Importer** disabled. A rule never collides in this tranche (it does not land).
- The member reason codes the server gives (`codex-incompatible`, `codex-no-targeted-rule`, `no-rule-zone`, `name-taken`) are turned into the texts above by the web, never shown raw.
- E-40 « Ce qu'il apporte à l'agent » keeps the mockup's count line under the heading (« 1 agent · 20 skills ») **and** groups the members by kind with their count (« Skills · 20 »).
## E-16 — the archived conversations (`adestia-desarchiver-conversation`)

Mockup: `docs/maquettes/archivees-e16.html` (desk and phone, light and dark, and the states).
Parcours: P-2 step 9 and steps 9a–9b (`docs/parcours.md`). This section adds to E-16 one
**view** of its conversation list and one **gesture**, unarchive (**B-desarchiver-1**,
**B-desarchiver-2**): the conversation gestures become six (create, archive, unarchive, open,
reorder, close). Where "The chat's screens, as built" and "The copy box in E-16" say « the five of
P-2 step 9 », they describe E-16 before this tranche: from it on, the gestures are these six. Nothing else of E-16 changes: the header,
its `list` icon, the tab strip, the thread and the composer stay as they are.

**Entry.** The conversation list (`ConversationList`, opened by the header's `list` icon; the
whole navigation on a phone) ends with one more element, below its rows **and** below its empty
state (« No conversation yet. » / « Aucune conversation. », unchanged): a ghost button, icon `archive`, label `t('Archived conversations')`, in a footer separated
from the rows by a hairline (`--border`). It is drawn only when the list has answered (`ready`):
not beside `Loading`, not beside the list's `Failure`. It carries no count: knowing whether
anything is archived would cost a read the list does not need.

**The archived view.** Pressing it replaces the list's content, in the same panel, by:

1. a return row: the shared `BackButton` labelled `t('Conversations')`, then the view's name
   `t('Archived conversations')` as a muted heading (`<h2>` level of the rail, the size of the
   list's text, `--text-muted`);
2. the user's archived conversations, from `GET /api/conversations?archived=only`
   (AD-desarchiver-1), most recent activity first (the order of the live list). A row is the
   conversation's title on one line (ellipsis when too long, the full title in its `title`
   attribute), its last activity below in `--text-muted`, small text, formatted by
   `Intl.DateTimeFormat(locale, { dateStyle: 'medium' })` — the date tells two « Conversation »
   apart — and, at the row's end, an **Unarchive** button: `.adestia-btn` neutral, small, icon
   `archive-restore` and the visible label `t('Unarchive')` (an action this view exists for is
   named in words, not left to an icon). Its accessible name is
   `` `${t('Unarchive')} — ${title}` ``, like the list's archive button. A row is not a link: the
   thread of an archived conversation is not read from here; it is read once it is back.

The return row (or Escape while focus is in the view) goes back to the live list, which is
read again on the way (`refreshConversations`), so a conversation just unarchived is there. The
view is not remembered: closing the list and opening it again shows the live list.

**Components** (verdict of the design-system guardian, 2026-12-17: 6 existing, 2 new). The foot
button is `Button` ghost with icon `archive`; the return is `BackButton`; the Unarchive button is
`Button` neutral `--sm` with icon and label; empty, loading and failure are `EmptyState`,
`Loading` and `Failure` (with its `circle-alert`, as the mockup draws it); the alert line under a row is the Field's error line `.adestia-field__error`
with `circle-alert` (as `adestia-attachments__error` in `Composer.tsx`) — no view-specific
error class, and never colour alone. **New:** the archived row, a variant of the list's row in
`conversations.css` (« Archived row », `docs/charte.md` § 4), and the icon `archive-restore`, added
to `icons.ts` and to the closed list of `docs/charte.md` § 2. No new token.

**Unarchive.** Pressing the button sends `POST /api/conversations/:id/archive` with
`{ "archived": false }` (the route exists, AD-desarchiver-1). While it runs, that button is inert
(`aria-disabled`, dimmed) and the others stay usable. Answered 2xx: the row leaves the view, and
the live list is read again in the background, so the conversation is in it with its title, its
dot and its messages when the user returns; its tab is not opened and the active tab does not
change. Answered otherwise or not at all: the row stays, the button is usable again, and one line
under the row, `role="alert"`, `--danger-text`, says the server's `error`, else the locale's
`request failed (%n)` sentence (a cut server: the offline banner E-32 explains, as everywhere); the
line goes at the next press of that button or when the view is left. 404 (archived from another
device and deleted since, or another owner's id): the row leaves too, without a line — there is
nothing left to bring back.

**States.**

| State | Draws |
|---|---|
| loading (the archived list has not answered) | the shared `Loading` row under the return row; no rows beside it |
| failed (network or 5xx) | the shared `Failure` (`circle-alert`, then the server's `error`, else `request failed (%n)` / « la requête a échoué (%n) », then **Retry** / **Réessayer** with `rotate-ccw`); Retry draws `Loading` and reads the archived list again (the Retry rule of § Target states). The component is the reference, not the mockup's vignette |
| offline (server not answering) when the view opens | `Loading`, then the `Failure` above when the request fails — no timer of its own, the same request helper and the same sentence as the live list's Failure when the server is cut (AD-29); the banner E-32 says why (it is E-32's, drawn above the rail on a phone); Retry works once the server is back |
| offline after the view was shown | the rows stay as they were, not marked stale (the rule of the live list: a reread that fails after the list was shown changes nothing); E-32 says the server is cut; an Unarchive pressed then fails with its alert line |
| denied (401/403) | nothing of its own: the shell's sign-in/denied handling, as for the list |
| empty | the shared `EmptyState`, icon `archive`, text `t('No archived conversation.')` |
| normal | the rows, as above |
| reread while rows are shown (back to the list; a turn's end with the view open) | no `Loading`, no blank: the rows on screen stay until the answer, then are replaced by it at once (the live list on the way back, the archived rows at a turn's end); a failed reread changes nothing |
| extreme: a title of 200 characters | one line, ellipsis, full title in the `title` attribute; the button never shrinks |
| extreme: an untitled conversation | the store's default title « Conversation », as the live list shows it; the date tells several apart |
| extreme: a hundred archived conversations | the view scrolls inside the rail like the list; no paging |
| unarchiving | that row's button inert and dimmed |
| unarchive failed | the row, its button usable again, the alert line under it |
| agent turn ending while the view is shown | the archived list is read again (as the live list is at every turn end), so a conversation the agent brought back leaves the view |

**Roles.** The Owner and the User see the same view; each sees only their own archived
conversations. Another person's archived conversations are **hidden**, not refused: they are not
in the view, and nothing says they exist (the server derives the folder from the identity, as for
every conversation route). An Unarchive on an id that is not the caller's (forged, or deleted
since) answers 404, and the row leaves without a line, as above. A **calling agent** (E-13) has
no shell tools: a delegated turn is built without them (`delegations.ts`), so it can neither list
nor unarchive anyone's conversations, and a scheduled turn (no conversation) has none either. The agent does not draw anything here: its two tools
(P-2 step 9b) write the same meta line, and the turn's end refreshes what is shown.

**Words** (`t()` keys, French value): `Archived conversations` → « Conversations archivées »,
`Unarchive` → « Désarchiver », `No archived conversation.` → « Aucune conversation archivée. ».
`Conversations`, `Loading…`, `Retry` and `request failed (%n)` exist.

**Phone.** Same panel, full width; the return row and the rows keep 44 px targets (the rule of
the list's buttons on a phone); the Unarchive label stays visible — at 390 px the title takes the
remaining width and truncates before the button does. **Desk.** The rail's width; same layout.

**Extreme content** is in the table above. A
conversation archived while its turn runs: it is listed like the others (the dot is not drawn in
this view; the turn finishes on the server as today).

Given a conversation archived from the list, When the user opens **Archived conversations**,
Then it is listed with its title and date. When the user presses **Unarchive** on it, Then the
row leaves the view, and back on the list the conversation is there, and opening it shows its
messages. Given no archived conversation, Then the view says « No archived conversation. ». Given
the archived list fails, Then Failure and Retry are drawn and Retry reads it again. Given the
unarchive answers 500, Then the row stays with the alert line and the button works again. Given
the agent unarchives a conversation while the view is open, Then at the turn's end the row
leaves the view. Given two users, Then neither sees the other's archived conversations.

### The tranche `adestia-bibliotheque-agent-compagnons` — E-41's name taken, the rename sheet, a member held elsewhere

It adds to E-41 (built by `adestia-bibliotheque-plugin`), as the mockup's « Renommer votre agent » view draws it: the button **Renommer le vôtre…** in the name-taken notice, and beside the disabled **Importer** the hint « Renommez d'abord votre agent <nom>. » (« votre skill »). The sheet **« Renommer votre agent <nom> »** / **« Renommer votre skill <nom> »** — the shared NameSheet in rename mode (`ui/NameSheet.tsx`, keeper's verdict of 2026-12-17: existing): the field « Nouveau nom », empty, placeholder « par exemple : <nom>-pages », focused; the typed text is turned into a name as the creation sheet does (lower case, any run of other characters → « - », ends trimmed), and the button sends that. Under the field, from `…/mentions`: a Notice « <fichier>, <fichier> le nomment : « <the first line of the first file that holds the name> » Après le renommage, ce texte désignera l'agent importé. Changez-y le nom si c'est le vôtre que vous visez. » (one file: « le nomme »; skill: « la skill importée »; beyond 20 files the first 20 names then « et N autres », N = `total` − 20); none: the plain line « Aucun de vos autres fichiers ne le nomme. »; while the mentions load, the shared loading row in that place; their read failing (any error, 401/403 included): « Impossible de lire vos fichiers. », the field kept. **Annuler** / **Renommer**. Refusals under the field: empty → « Il faut un nom. »; the same name or a name taken (409) → « Ce nom est déjà pris. »; another failure → its reason. Renaming: **Renommer** busy. Success: the sheet returns to the component's detail with the line « Le vôtre s'appelle maintenant <nouveau nom>. » (check icon), the notice gone and **Importer** enabled. A long name or path wraps, never truncated. (A rule's rename, « Renommer votre règle », comes with `adestia-bibliotheque-regles`; P-26 and B-51 name it for the epic.)
The member held elsewhere: a Notice « <holder> apporte déjà <n>, dans une autre version : retirez <holder> d'abord. » with **Importer** disabled and the link **Ouvrir <holder>** (its E-40) — a link in the Notice's actions in the style of `Notice __list` links (`docs/charte.md` § 4, Reference notice, extended here). The **Renommer le vôtre…** button sits in the Notice's actions (neutral `--sm` Button), at the end of the line, under the sentence below 820 px (the Notice's spec, not the mockup's placement under the text). Both notices are known from the listing (`blocked`, AD-compagnons-4). A component too large: the Notice « Ce composant atteint trop de fichiers (plus de 1 000 ou plus de 50 Mo) : il n'est pas importable. », **Importer** disabled. A holder removed since the listing: **Ouvrir <holder>** leads to its E-40, which reads « Ce composant n'est plus importé. »; reopening E-41 relists without the notice. E-40 of an agent: « Ce qu'il apporte à l'agent » shows « Son texte » and « Fichiers compagnons · N » (the Disclosure row of `docs/charte.md` § 4, specified by `adestia-bibliotheque-plugin`, closed; each child a `.adestia-filecard` row showing the path and opening its read-only page « Fichier compagnon de <agent>. En lecture seule : il change avec sa mise à jour. »; the line is absent when N is 0; up to 1 000 rows, all listed, no paging; it is read with the component (no loading or failure of its own); on `codex-cli` the agent's line « non compatible avec Codex » and no companion). A member landed by another component (shared, AD-compagnons-4) shows on its row of « Ce qu'il apporte à l'agent » the words « partagé avec <holder> » (a link to its E-40). Offline: **Renommer le vôtre…** and **Renommer** disabled; 401/403 on the mentions: the sheet shows the field without quotes and the message « Impossible de lire vos fichiers. ». Matrix: the E-41 row gains **Renommer le vôtre…** (every signed-in identity; refused, not hidden, offline; the agent renames by `instruction_rename`). Captures of E-41 (notice, sheet, held-elsewhere notice) light/dark, desk/phone; the mockup's « Renommer votre agent » view is the reference.

**More states of this tranche** (they complete the paragraph above; the mockup draws the rename sheet with its field, its Notice and « Renommez d'abord… », and **not** the mentions loading or failing, « Le vôtre s'appelle maintenant … », the held-elsewhere and too-large notices, « Fichiers compagnons · N » or « partagé avec »: those are judged against this text).

| Screen | Given / when | Then |
|---|---|---|
| E-41 | a component is blocked for several reasons | one notice, the first of: too large, member held elsewhere, name taken; **Importer** disabled |
| E-41 | the mentions answer 401/403 or fail | « Impossible de lire vos fichiers. »; **Renommer** stays allowed |
| E-41 | offline | **Renommer le vôtre…** and **Renommer** disabled, the E-32 banner being the reason |
| E-40 | a companion row is opened | E-40's read-only file page (the member file page of `adestia-bibliotheque-plugin`) with « Fichier compagnon de <agent>. En lecture seule : il change avec sa mise à jour. »; its states are that page's: loading row, read failure with **Réessayer**, 401/403 message, a file gone « Ce fichier n'est plus là. »; a long path wraps |
| E-40 | offline, or 401/403 on the component | « Fichiers compagnons · N » is read with the component: E-40's own offline and refusal states, no state of its own |
| E-40 | the holder of a shared member is removed | « partagé avec » names the new holder (or disappears when no other import holds the member) |

Matrix, the column « Calling agent » for E-41's rename: it renames by `instruction_rename` and is told which of the owner's files still name the old name; for E-40's companion page: it reads the companions as files, through the rewritten links.

| Screen | Given / when | Then |
|---|---|---|
| E-40 | a companion's file page loads, is refused, or offline | the shared loading row « Chargement… »; 401/403 « Vous n'avez pas accès à ce fichier. » without Retry (refused, not hidden: the row stays listed); offline and not yet read: the read failure « Le serveur ne répond pas. » with **Réessayer**, disabled until E-32 goes |
| E-41 | the rename sheet offline | the mentions already read stay; not yet read: « Impossible de lire vos fichiers. »; **Renommer** disabled |
| E-41 | a name is taken **and** another block shows first | only the first notice; **Renommer le vôtre…** and « Renommez d'abord… » are not shown until that block is gone (removing the holder, or nothing for too large) |
| (agent) | the agent renames (P-26 step 7, no screen: the conversation E-16) | B-52's « a tool for every button » covers **Renommer** (AD-56); a name taken comes back as the 409's text, which the agent says; an empty name is refused by the tool; under `ask` the confirmation card (E-17) asks first |

Matrix row for the companion file page (E-40): every signed-in identity reads it; 401/403 is **refused** (message, row kept), never hidden; the calling agent reads the file directly.
