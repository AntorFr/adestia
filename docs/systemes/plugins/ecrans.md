# Plugins — the screens

The screens of the plugins: E-20 (inactive app), E-22 to E-31 (the views, layouts and blocks of
the official plugins) and E-37 (the Plugins settings page). The page of the subsystem is
`docs/systemes/plugins.md`; the contract is `docs/systemes/plugins/extensions.md`. The inventory
of every screen is on `docs/systemes/socle.md`. Plugin screens have no mock-up: the bench captures
(`bench/scenarios/plugins-matrix.mjs`) are the reference.

## Inventory

| E-n | Screen | Reached by | Code | Shows | Journeys |
|---|---|---|---|---|---|
| E-20 | Inactive app | a plugin route whose plugin has no view | `app/Canvas.tsx`, `BackButton.tsx` (`EmptyState`, `plug`) | Says the app is not active, with **Home** | P-11 |
| E-22 | Todo (and task sheet) | `#/todo`, folders `todo`, `taches` | `plugins/todo/web/app.js`, `rows.js`, `sheet.js`, `blocks.js`, `app.css` | Lists and tasks, capture field, assignees; the task sheet (`.todo-sheet`) with its own back; `:::checklist` blocks | P-11 |
| E-23 | Planif | `#/planif` (tile "Schedules") | `plugins/planif/web/app.js`, `app.css` | Scheduled notes, clock state, last and next run, a switch per open note | P-11, P-12 |
| E-24 | Journal | `#/journal…`, folder `journal` | `plugins/journal/web/app.js`, `model.js`, `app.css` | Journals, entries, add entry, edit with the lent editor; « ‹ Journals » back | P-11 |
| E-25 | Atelier | `#/atelier…` (no tile; reached from a folder) | `plugins/atelier/web/view.js`, `app.js` (innerHTML engine), `atelier.css` | Workbooks: cut lists, blueprints, full-screen bench mode (`.atelier-full`), piece sheet (`.atelier-modal`) | P-11 |
| E-26 | Voyages | `#/voyages…`, folder `voyages` | `plugins/voyages/web/view.js`, `app.js`, `voyages.css` | Trips: day plan, suggestion tray, drag to confirm, card sheet (`.vmodal`) | P-11 |
| E-27 | Listening post | `#/listening-post…`, folder `veille` | `plugins/listening-post/web/app.js`, `app.css` | Watchlist: sources, passages, dismiss | P-11 |
| E-28 | Parcours map | `#/parcours/<path>`, and the `:::parcours` block | `plugins/parcours/web/view.js`, `carte.js`, `blocks.js`, `parcours.css` | A walk as a map, markers, elevation profile, walking mode (HUD), GPX | P-11 |
| E-29 | Meals page layout | a page with `type: meals` | `plugins/meals/web/layouts.js`, `frise.js`, `meals.css` | Meal timeline (frise), drag to reorder, dish sheet (`.meals-modal`) | P-5, P-11 |
| E-30 | Scan overlay | composer button "Scan barcodes" | `plugins/scan/web/chrome.js`, `scanner.js`, `scan.css` | Full-screen camera, decoded codes list, "Add to message" into the composer | P-11 |
| E-31 | Project-management blocks | `:::timeline`, `:::subproject`, `:::progress`, `:::milestones`, `:::risks` in a page | `plugins/project-management/web/blocks.js`, `model.js`, `pm.css` | Timeline of dated sub-pages, project status pills, progress figures, milestones, risks | P-11, P-20 |
| E-37 | Plugins | `#/settings/plugins`; a tile on E-9 | `app/Plugins.tsx` (page), `app/plugins/` (rows, `usePlugins`), the E-14 restart bar, `styles/settings-pages.css` | Every plugin found, by state; switch on or off; restart bar | P-plugins-1 |

Names used for the screens (one name each, for docs and for the tester): E-23 *Planif* (its tile
says « Schedules » / « Planifications »); E-27 *Listening post* (folder `veille`, « poste
d'écoute »); E-30 *Scan overlay* (the composer button says « Scan barcodes » / « Scanner un
code-barres »); E-29 *Meals page layout* (« frise », the day-by-day strip); E-31 the `:::timeline`
and `:::subproject` blocks (their status pills are `project-status`) and the three project blocks.

## Roles

Owner and user see the same on every plugin screen; the product has no role check on them and none
of their controls is hidden or refused by role. The agent writes through each plugin's API or MCP
server and sees none of them as a page; the calling agent and the developer have no plugin screen
of their own (the developer sees them through the bench captures).

| Screen | Reads and writes |
|---|---|
| E-20 | uses; writes nothing |
| E-22 | reads, ticks `done:`, edits the task fields, adds a task; writes the tasks' files |
| E-23 | reads; flips a note's `enabled:` switch and writes nothing else (AD-planif-1) |
| E-24 | reads, adds and edits entries |
| E-25 | reads, ticks a step, moves a band, resets the layout after the sheet's question; writes `workbook-state.json`, `workbook-layout.json` |
| E-26 | reads, confirms, moves, dismisses, reads a refusal in the sheet; writes `voyage-state.json` |
| E-27 | reads, drops a link, dismisses, restores; writes `queue.json` |
| E-28 | reads |
| E-29 | reads, reorders, sets aside; writes the meals page, guarded by a revision |
| E-30 | reads the camera and writes nothing but the composer's text; a camera refusal is *shown* in the composer |
| E-31 | reads; the empty `milestones` and `risks` sentence omits **Edit data** where it is hidden |
| E-37 | as E-14: no role check, every signed-in identity |

## States

| E-n | States drawn | Notes |
|---|---|---|
| E-20 | shared empty state, `plug`, translated Home action | |
| E-22 | loading, empty, error, conflict, task sheet (a view with a named back: « Todo ») | Escape on the task sheet does nothing: it is a view, not a dialog |
| E-23 | loading, empty, error, clock off | the notes' problem sentences (`carries both …`, `the note is empty …`) reach the screen in English on every instance; the other sentences the plugin composes around a word (`until …`, the clock-off line) are whole table entries and read in French under `fr` |
| E-24 | loading, no journal, empty journal, conflict, editing; back « Journals » / « Journaux » | |
| E-25 | hub, empty (both languages), per-section empties, piece sheet, full-screen bench mode with an exit that names where it leads, loading row and failure block with **Retry** on the hub and on a workbook, the layout reset question | the reset question is « Drop your layout and go back to Alfred's? » / « Abandonner votre mise en plan et reprendre celle d'Alfred ? », two buttons, *Cancel* / *Annuler* (focused first) and *Discard my layout* / *Abandonner ma mise en plan*; Escape and the scrim cancel; focus returns to the reset button; it opens above the bench mode; a count of one reads « 1 piece » / « 1 pièce »; the server does not persist this reset (`.agent/status.md`) |
| E-26 | loading, no trip, empty tray, card sheet, dismissed list | a refused or impossible gesture is said in the plugin's sheet, titled *Gesture refused* / *Geste refusé* or *Gesture impossible* / *Geste impossible*, with the server's own text (English on every instance: data) and one *Close* / *Fermer*; Escape and the scrim close it, focus returns to the card, the board repaints when it closes |
| E-27 | loading, empty, no sources, error, conflict | a source's failure reason is the server's raw text (`fetch failed`), in English on every instance |
| E-28 | map, no route in the address, no points, walking HUD with an exit that names where it leads, loading row and failure block with **Retry** (absent on a 404 or a refusal) in the page, the `:::parcours` block and the link view | in walking mode the map fills the screen and redraws on a mode change or a resize |
| E-29 | loading, empty, conflict, dish sheet | |
| E-30 | camera live, codes listed; camera failure said in the composer | no in-overlay error state: the overlay is built only once the camera is granted, so a refusal never reaches it; on a phone, where the composer's fold has removed the scan button, closing the overlay puts the focus in the composer's field |
| E-31 | timeline, status, no dated page, no sub-project; the project blocks (below) | amber means one thing, the owner's *Amber* status; a phase or milestone found late is drawn by a dashed outline in `--text-muted`, never by amber, and carries « late » / « en retard » as its title and accessible name |
| E-37 | loading, read failed, normal, nothing found, config not exposed, file read-only, flipping, flipped, write refused, stale, restart states, after the restart (below) | |

The `:::content{on=…}` block of any page (drawn by the shell, `ContentBlock.tsx`) writes its date
in the instance's language: `2026-03-14` reads « March 14, 2026 » under `en` and « 14 mars 2026 »
under `fr`; a value that is not a date is written as it is.

## Loading and failure in plugins

A plugin screen writes the shell's classes itself (AD-8: it imports nothing from the shell): one
loading row `.adestia-loading` (`role="status"`, a spinning `loader-circle`, "Loading…" / `fr`
« Chargement… ») and one failure block `.adestia-empty.adestia-empty--state` with
`.adestia-empty__icon` (`circle-alert`), `.adestia-empty__text` and, in `.adestia-empty__action`, a
plain `.adestia-btn` **Retry** (`fr` « Réessayer »), without the `rotate-ccw` icon the shell adds.
Retry gives way to the loading row for exactly what it replaced, never two at once, and the button
cannot be pressed twice. A plugin's failure sentence is its own; the server's `error` is not shown.

| Screen | Fetch | Failure (network error, or a non-2xx answer) |
|---|---|---|
| E-25 hub (`renderAtelierHub`) | `/workbooks` | « The Workshop is unavailable. » / « Atelier indisponible. » + **Retry**, which runs the hub again; a 500 counts as a failure |
| E-25 workbook (`renderWorkbook`) | `/workbook`, `/state`, `/layout` | « Unreadable workbook. » / « Workbook illisible. » + **Retry**; the raw error text is not shown; `/layout` failing alone is tolerated; when `/workbook` answers but `/state` fails, the whole workbook counts as failed |
| E-28 map, page and `:::parcours` block (`mountParcours`) | the `.parcours.json` | « Unreadable route. » / « Parcours illisible. » + **Retry**, which fetches again into the same host; a 404 and a refusal (401/403) show the message without Retry; a Retry answered after unmount paints nothing |

The walking mode, the no-points state and the link view (`vue: 'lien'`, the same loading and failure
on one line) are unchanged. The tile information call (`tileInfo`) is not a screen and stays
silent on failure. When the server is unreachable the E-32 banner sits above the canvas and the
plugin's failure block fills the body: both show. On a phone, in `fr`, the failure sentence wraps
on as many lines as it needs and **Retry** sits under it, full width of the block.

## Shared rules of the plugin screens

### Tokens

A plugin stylesheet reads the shell's tokens by their names and defines no custom property that
renames or copies one: `--text`, `--text-muted`, `--text-faint`; `--border`; `--surface`,
`--surface-soft`, `--surface-sunken`; `--font`, `--font-title`, `--font-mono`; `--radius`,
`--radius-lg`, `--radius-sm`, `--radius-ctl`, `--radius-micro`; `--accent-quiet`, `--on-accent`,
`--success`, `--danger`, `--warning`; the shell's `--shadow-lg` and `--scrim`. Text on a tone uses
the charter's `*-text` twins (`--danger-text`, `--success-text`, `--warning-text`, `--accent-text`);
a fill keeps the bare token. A parameter that carries a *meaning* stays, defined once in its own
sheet from hues or tokens: voyages' type colours (`--v-*`, `--tile-color`, `--ic`), meals'
`--meals-hue`, todo's `--who-color`, the atelier's domain palette (derived from the accent: the
colour means something on a cutting diagram), parcours' "you are here" hue.

Rules the stylesheets of `plugins/*/web/*.css` keep, held by `plugins/test/css.test.js`:

1. every `var(--x)` without a fallback names a token `tokens.css` defines or a parameter the same
   stylesheet defines;
2. no custom property whose whole value is `var(--<semantic shell token>)` (an alias); a hue
   renamed by its meaning is a parameter, not an alias;
3. no `#hex`, `rgb(`, `rgba(`, `hsl(` outside a `var(--x, <fallback>)`; `color-mix(…, #000 …)`
   counts as a colour; text on a filled tone is `var(--on-accent)`;
4. no `999px`: `var(--radius-pill)`;
5. every `outline: none` sits in a rule that also paints a ring, or the global `:focus-visible`
   rule of the charter shows;
6. font sizes are the charter's steps (`--text-2xs` to `--text-2xl`); sizes inside a drawing made in
   JavaScript (the atelier's SVG, the map's canvas) are drawing units and stay;
7. `820px` (`--breakpoint-mobile`) is the only phone breakpoint; the 520, 560, 640, 720 and 900 px
   queries of plugin sheets stay (AD-14).

Overlays attached to `document.body` (the atelier's and voyages' dialogs) read tokens from `:root`.

### Dialogs

The three modals, E-25's piece (`.atelier-modal`), E-26's card (`.vmodal`) and E-29's dish
(`.meals-modal`), are the shared sheet: `.adestia-sheet` (scrim) > `.adestia-sheet__panel` >
`__head` (title, then a close icon button `x`, `aria-label` « Close » / « Fermer »), `__body`,
`__foot`; the content inside is the plugin's own. Behaviour is the charter's: `role="dialog"`,
`aria-modal`, `aria-labelledby` the title; Escape and a click on the scrim close; focus goes to the
first control, Tab wraps, focus returns to the opener. Each plugin that opens a sheet carries its
own copy of that behaviour (« the plugin's sheet »): `web/sheet.js` in the atelier and voyages, an
effect in meals' React view (AD-14, AD-24). On a phone the sheet is a bottom sheet from 820 px down.
The voyages' sheet carries its scrim to the body while open, because the shell folds its panes with
a `translateX(-50%)` and a fixed element inside one is fixed to that pane; its panel keeps the
`voyages` class its rules are scoped under.

**Full-screen modes are not sheets**: E-25's bench mode (`.atelier-full`) and E-30's camera
(`.scan-overlay`) need the whole screen. They take the same behaviour contract (`role="dialog"`,
`aria-modal`, Escape, focus returned to the opener), a surface from the tokens (`--surface`; the
camera's letterbox `--surface-sunken`), `z-index: calc(var(--z-sheet) + 1)`, and a close control
that names where it leads. E-28's walking HUD is a mode of the map, not a dialog.

| Sub-state | Of | Opened by | Closes by | Focus returns to |
|---|---|---|---|---|
| Task sheet | E-22 | opening a task | its back (a view: Escape does nothing) | the task row |
| Piece sheet | E-25 | a piece's name in a cut list | Escape, scrim, `x` | the piece's name |
| Bench mode (full screen) | E-25 | the bench-mode button | Escape, its exit button | the bench-mode button |
| Card sheet | E-26 | a card (click) | Escape, scrim, `x`, footer « Close » | the card |
| Walking HUD | E-28 | the walk button of the map | its exit button, Escape | the walk button |
| Dish sheet | E-29 | a dish card | Escape, scrim, `x` | the dish card |
| Camera overlay (full screen) | E-30 | the composer's scan button | Escape, « Cancel » | the scan button; on a phone, the composer's field |
| Reset question | E-25 | the layout reset button | Escape, scrim, *Cancel*; *Discard my layout* confirms | the reset button |
| Refusal sheet | E-26 | a refused or impossible gesture | Escape, scrim, *Close* | the card |

Close glyphs `✕` and `×` in plugin controls are the `x` icon of the shell's sprite (`<svg
class="adestia-icon"><use href="#adestia-i-x"/></svg>`); a plugin may use any icon of the charter's
closed list and none outside it. Chrome companions are icons or words (AD-24 d); content marks
stay. A tile icon declared in a manifest stays.

### Backs

A *back* leaves a level of the plugin or a mode, and names where it leads. It is a ghost small
`.adestia-btn` with the `chevron-left` icon and the destination's word: the one shape of a back in
the product, and one place a plugin takes the button classes. An icon never stands alone.

| Screen | Control | Leads to |
|---|---|---|
| all plugin views | the shell's `‹ Home` (translated, `t('Home')`), above plugins and E-20 | Home |
| E-22 | the task sheet's header back, the icon then « Todo », `aria-label` the same words | the todo list it was opened from |
| E-24 | `journal-back` « ‹ Journals » | the journals list (`#/journal`) |
| E-25 | the bench mode's `x` icon + « Leave the bench mode » / « Quitter le mode atelier » | the bench it was opened from |
| E-28 | the HUD's `x` icon + « Leave walking mode » / « Quitter le mode balade » | the map |
| E-30 | the camera's « Cancel » keeps its word and has an `aria-label`; the per-code `×` keeps `aria-label` « Remove <code> » | the composer, the basket |
| E-26, E-29, E-25 piece | the sheet's close button, `aria-label` « Close » (voyages' footer « Close » stays) | the page beneath |
| E-23, E-27, E-31 | none | |

E-27's `✕ dismiss` dismisses a candidate and keeps its visible word « dismiss » / « écarter »;
its search clear control has `aria-label` « Clear » / « Effacer »: actions, not backs. The E-30
overlay buttons say « Cancel » / « Add to message » (« Add 3 to message ») in English and
« Annuler » / « Ajouter au message » (« Ajouter 3 au message ») in French; E-30's per-code removal
says « Retirer <code> » in French.

### Language

Every word a plugin draws goes through its `t()` in the instance's locale, in `en` and `fr`; the
French table says *vous*. One table per plugin, keyed by the English sentence (AD-8, AD-14):

- **atelier** (E-25): `web/words.js` holds the English table with the French values; `view.js`
  builds `t(key, vars)` from `api.locale` and hands it to the engine; `esc()` stays on user
  content. What `regles.js` and `convert.js` say goes to the CLI and MCP tools and stays in French;
  the view imports `normalise` and the rule helpers, not `valide`.
- **parcours** (E-28): `web/words.js` serves `carte.js`, `blocks.js` and `view.js`.
- **project-management** (E-31): a table serves `blocks.js` and `model.js`. The status words
  *Green, Amber, Red* are the owner's domain words and stay as written.
- **voyages** (E-26), **todo, journal, listening-post, meals, planif, scan** (E-22, E-24, E-27,
  E-29, E-23, E-30): every literal beside `t()` (an `aria-label`, a `title`, a placeholder) moves
  into the table.
- Sentences that join a value and a word (`%n late`, `from %n`) keep their `%` placeholders: the
  table alone decides a sentence's word order.
- The prompts the ✦ buttons send to the agent (`briefPrompt`, `extractPrompt`, planif's
  `api.ask`) are the agent's input, in code, not words of the screen.

`plugins/test/words.test.js` reads every plugin's French table the way the shell does and fails
on a *tu*, *te*, *ton*, *ta*, *tes*, *toi* or *t'* outside a quotation, on a sentence a plugin says
without a French entry, and on an entry nobody says.

### Extreme content and offline

A very long task, trip, piece or dish name truncates with an ellipsis and a `title`, never pushes a
control out of its row. A list of a hundred rows or a sheet body taller than the screen scrolls its
own region, not the page; a sheet's head and close button stay in view. No plugin has an offline
state: an open shell that loses the network shows each plugin's error state or the stale view, and
the E-32 banner is the shell's. E-30's camera permission is the one refusal a plugin screen shows,
in the composer (`scanner unavailable` / « scanner indisponible »).

### What stays as it is

Plugin buttons, fields and empty states do not adopt `.adestia-btn`, `.adestia-field`,
`.adestia-empty` beyond the backs, the exits and the sheet's close button; the prompts sent to the
agent and the plugins' `skills/` (they describe the agent's world, not a screen) are the plugin's.

## Screens in detail

- **E-22 Todo.** Tasks are pages (`type: tache`); lists are curated (`liste`) or dynamic. Ticking
  writes `done:`. The task sheet replaces the list inside the plugin (not a modal) and has its
  named back. `app.css` has no alias; the `:::checklist` block (`blocks.js`) uses the same sheet's
  classes.
- **E-23 Planif.** Per note, a **switch** (`input.adestia-toggle`, `type=checkbox role=switch`,
  laid out as a Setting row: title left, switch right, 44 px minimum; the badges and the cadence
  stay in `planif__row`), named by the note's title (`aria-labelledby`), reached and flipped by
  keyboard (Tab, Space), on in the note's active state. The word « suspendue » / « suspended »
  stays beside it: state is never carried by position and colour alone. The switch states are
  *rest*; *saving* (`disabled`, `aria-busy=true`, a second click ignored until the answer, no
  spinner); *refused or failed* (the switch returns to its previous position and a line under the row
  says why in `--danger-text` with the `circle-alert` icon, linked by `aria-describedby`; « note
  gone » and « changed since you read it » each have their sentence, and the list is read again).
  A note with no frontmatter keeps its switch; the core refuses it (422) and the line says the note
  has no header to change. A closed note (`done:`, `expired:`) has no switch: its badges say its
  state. An invalid note keeps its switch and its problem sentence. When the clock is off the
  switch still writes and the head line « clock off — nothing will run » stays. « ＋ Ask for a new
  scheduled turn » keeps its prompt. After a reload the position is read from the file.
- **E-24 Journal.** The add button's `+` and `×` toggle are the icons `plus` and `x`, keeping the
  `aria-expanded` meaning.
- **E-25 Atelier.** The engine's inline `style=` attributes that hold a colour are classes of
  `atelier.css` using tokens or the domain parameters; no literal colour remains in `app.js`
  outside SVG attributes that read `var()`.
- **E-26 Voyages.** The card sheet is the shared sheet (one scrim); drag-to-confirm and the
  buttons' words are the plugin's; type colours are parameters from hues.
- **E-27 Listening post.** `✕ dismiss` keeps its word and takes the icon; the search's clear
  control has its `aria-label`.
- **E-28 Parcours map.** The map's tiles are third-party images and stay unthemed. The page's
  `.parcours-dans` back-link line reads « in <folder> ». The walking mode's `taille()` reads the
  box's current client height.
- **E-29 Meals.** The dish sheet's height follows its content; its close button is the sheet
  head's.
- **E-30 Scan.** The panel with « Cancel » and « Add to message » stays on screen under a tall
  camera image (`scan.css`: the video takes the space left and may shrink).
- **E-31 Project-management blocks.** `timeline` has `view=bars|list` (bars: the drawing; list: the
  dated entries as rows with the same state words; under a 640 px viewport the bars fold into the
  list whatever `view` says, because a bar cannot carry its label there). `subproject` has
  `rows|cards`. Three more blocks (AD-etat-projet-1), in the gallery E-34 under the group **Project**:
  **progress** (three tiles, the Progress one carrying a meter, or one bar; empty: « No page below
  this page yet. »), **milestones** (done, next, late, planned; empty: « No milestone yet. Use Edit
  data to add one. » / « Aucun jalon pour l'instant. Utilisez Modifier les données pour en ajouter
  un. ») and **risks** (table or cards; the level is a word pill, *High* danger, *Medium* neutral,
  *Low* plain, never amber; empty: « No risk recorded. Use Edit data to add one. » / « Aucun risque
  noté. Utilisez Modifier les données pour en ajouter un. »). `milestones` and `risks` open their E-35
  form after an insertion; `progress` opens E-6. On a page that is not editable the empty sentence
  drops its second part. States of the three: empty, one row, many rows (the list scrolls inside the
  page, long labels wrap, `depth=subtree` on a large folder draws the same three figures), an
  unreadable line (named under the block as « Line not understood: <the line> » / « Ligne non
  comprise : <la ligne> », kept and shown in **Raw**), loading while the index loads (the shared
  loading row), index unreadable (the shared error line with **Retry**), offline (the last index read
  stays drawn, E-32 speaks). The cards, pills, meters and figure tiles are the charter's components
  (`adestia-card--static`, state pill, figure tile, meter), each in `docs/charte.md` §4.

## E-37 Plugins

A settings page like E-14 and E-10: a heading and a back to E-9, three groups of rows, then the
restart bar of E-14 (`RestartBar`, `useRestart`, reused as they are).

**Rows.** One per plugin, grouped by `Plugins.tsx` on `loaded`: **Active**, then **Found, not
active**, then **Refused**; inside a group in the order `GET /api/plugins` returns, which is the
discovery order. A row carries the plugin's id as its name, a **kind chip** (`app`, `feature`,
`tool`, `core`: the variant `.adestia-state--kind` of `.adestia-state`, a pill in mono
`--text-xs`, `--border`, `--text-muted`; `core` in `--accent-text` on `--accent-quiet`; not
interactive), the manifest's one-line description, a muted "found in the plugins folder" / "found
in source `<name>`", and on the right a **switch** (the shared toggle of E-14's boolean fields)
labelled with the plugin's name. A degraded plugin keeps its place in Active with a
`triangle-alert` line under it carrying the problem. A **refused** row has no switch and no kind
chip: its id, a `circle-alert` and its reason (the translated one when it has a code, the English
line otherwise, as E-19). A core plugin shows the chip `core` and a disabled switch that is on,
"always on" as its accessible description.

**Pending.** A row whose wanted state (the file) differs from its loaded state (the running
instance) shows a chip "Active after restart" or "Off after restart" with the `rotate-ccw` icon of
E-14, and sits in the group of its *loaded* state until the restart. The restart bar shows while
any row is pending. The switch shows the *wanted* state, the group the *loaded* one, both from one
`GET /api/plugins` (AD-plugins-2). Writes of the page are chained so each carries the revision of
the previous one.

**Phone.** One column; the switch stays at the right edge with a 44 px target; the kind chip and
the origin wrap under the description; the restart bar is E-14's.

| State | What shows |
|---|---|
| loading | the shared loading row under the heading; no groups |
| read failed | the shared error line with **Retry**; no groups |
| normal | the three groups (an empty group is not drawn); a count line "N active of M found" |
| nothing found | the lede "Nothing is installed here yet.", then "No plugin found." and the plugins folder path from the payload |
| config not exposed (`GET /api/plugins` answers 404) | no rows; the line E-14 shows for this case; the E-9 tile stays drawn, without a count |
| file read-only, unreadable or invalid | rows read-only, switches inert, the file's reason, as E-14 |
| flipping | the switch is busy until the write answers; the others stay usable |
| flipped | the row's pending chip, the restart bar |
| write refused | the shared error line under the heading with the server's reason; the switch returns to its state |
| stale (the file changed after the page read it) | "The file changed since this page loaded" with **Reload**, as E-14 |
| restart pending, asking, waiting, blocked, failed | exactly E-14's states and sentences; "Coming back…" lasts until the instance answers, with the E-32 banner above it |
| after the restart | rows in their new groups, no pending chip, no bar |

The rows use E-14's tokens and the existing chip and toggle components, except the kind chip. The
Plugins tile of E-9 says how many plugins are active among those found; its count is read apart and
the tile is drawn at once. Components E-37 holds that `docs/charte.md` does not yet list: the icon
variant of `__restart`, the busy toggle, `.adestia-state--kind`, the plugin row, `RestartBar`,
`.adestia-save--error`.

## Proof

`bench/scenarios/plugins-matrix.mjs` (after `npm run build`; `BENCH_OUT` names the folder,
`BENCH_SKINS` narrows the skins, `BENCH_URL` plays one skin and language on a running instance)
plays the bench's `plugins` seed: for each of the four skins, `en` and `fr`, light and dark, desk
(1440×900) and phone (390×844), one capture per plugin screen and per state the seed can show (the
task sheet, an open sheet of voyages, meals and atelier, the atelier bench mode, the walking HUD,
the scan overlay with a faked camera stream), and a keyboard check per dialog: Escape closes it and
focus is back on the opener. The language check scans an `en` instance for an accented letter or a
French stop-word (« le », « la », « des », « pour », « avec ») in any plugin text node outside the
seeded content, and an `fr` instance for the English counterparts of the plugin tables. It exits
1 naming each failing state.
