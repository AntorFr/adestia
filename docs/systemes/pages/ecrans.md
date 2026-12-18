# Pages — the screens: folder, page, editor, settings popovers, gallery and block form

Part of `docs/systemes/pages.md`. Screens: E-3 Section, E-4 Page (reader and editor), E-5 Page
properties, E-6 Block settings, E-7 Collection page, E-8 Missing page, E-34 Block gallery, E-35
Block data form. The screens that create and set up folders (E-36, E-38, E-39) are in
`docs/systemes/pages/ecrans-creation.md`, the project summary (E-synthese-1, E-synthese-2) in
`docs/systemes/pages/ecrans-synthese.md`. Journeys: P-4 to P-6, P-16 to P-20, P-22, P-23. Needs:
B-17, B-23 to B-31, B-36 to B-40, B-entete-1. The shell's format, navigation, roles and shared
states are in `docs/systemes/socle.md`.

E-3 to E-8 and E-34, E-35 use the components of `docs/charte.md` § 4, the Lucide sprite (§ 2),
translated shell words and the token scales. Author text, frontmatter values, block names and
`ico` remain data, in the author's words. The shell passes `t` and the instance locale into the
editor and the reader; `editor/dom-icon.ts` gives Milkdown's DOM bars the same sprite as React.
Every text exists in `en` and `fr`; a button is a shared `Button`, a dialog is the shared
`Sheet` or `Popover`, an empty state is `EmptyState`, an error is a line in the screen, never a
toast. Both themes, desk and phone, are drawn by the bench (`bench/scenarios/pages-matrix.mjs`:
four skins × `en`/`fr` × light/dark × desk/phone; `pages-states.mjs`, `pages-editor.mjs`,
`pages-editor-narrow.mjs` at 360×740).

## Routes

| Address | Screen |
|---|---|
| `#/section/<folder>` | E-3; replaced by the owning app's route when a plugin absorbs the folder or `.folder.md` declares `app:`, else by the replacement page (E-4) when `.folder.md` sets `page` and the file exists |
| `#/section/<folder>?classic` | E-3 whatever the setting: the target of the **Folder** link |
| `#/page/<path>[?store=<id>]` | E-4; E-7 when `type: collection`; E-synthese-1 when `type: project-summary`; a plugin's layout for a type it claims; E-8 when the server refuses. An address naming a folder and no page opens the folder route |

## E-3 — Section

`app/Section.tsx`, `CreateEntry.tsx`, `FolderAttachments.tsx`, `sections.ts`, `styles/home.css`.
A folder: header, stores, sub-rooms (`Inside`), searchable and facetable page cards, the
**Attachments** brick, the `Finished` archive. Stores and sub-rooms precede the cards. Past five
pages the search has a `search` icon and `.adestia-input` with a visible focus ring; facet buttons
are `.adestia-chip` with `aria-pressed`; finished pages fold under a chevron summary. The header's
tile reads `folderSettings`: icon, colour, name shown. Every page is a card, `INDEX.md` and the
homonymous page included.

**Header actions** (the `adestia-chead--actions` modifier, set by `Section` only when
`headerAction` is given), in this order, each only where its own rule allows: **Folder settings**
(E-39), **New from template** (E-36), **+** (E-38), **Rename** (E-38). **New from template** is drawn
only when the folder is in `writableFolders` **and** at least one template is shipped by the core or
an enabled plugin, never disabled; while the index has not answered, or if it failed, no button.

### Header: the title keeps its width (B-entete-1, AD-entete-1)

The rule is read on the header itself, never on the window. The header is a flex row (plate,
title block, controls) that wraps. The title block asks for at least `14rem` (`flex: 1 1 14rem`,
a few words); when plate, title block and controls do not fit on one line the controls drop
under the title block, right-aligned, instead of shrinking it. The title breaks only between words
(`overflow-wrap: break-word`, not `anywhere`): a word is cut only when longer than the line. Below
`40rem` of header width (a container query, the header being `container-type: inline-size`, not
the 820 px media query) the controls fold to icons only, keeping their accessible names (fr
« Réglages du dossier », « Nouveau depuis un modèle », « Renommer »; **+** is « Nouveau… », `New…`
in English) and tooltips; above it they keep their words, even in a window under 820 px. Side
panel open or not, phone or desk: only the header's width counts. States: a folder the user cannot
write has no controls, so the header is the title block alone, with no empty line under it; the
controls appear once `writableFolders` has answered, in the same row, and may move the page by one
line; fewer controls follow the same rule, a single control under the title stays right-aligned; a
long subtitle wraps between words under the title and never narrows it; empty, error and offline
are the screen's own and never touch the header. The **Details** line of a rename (E-38) stays below
the header, under the controls when they wrap. Every other screen that shares `adestia-chead`
(configuration, plugins, settings, delegations, instructions, MCP servers) has no controls and
takes no modifier.

### The Attachments brick (B-38)

After the pages, a block **Attachments** (count in its heading): one row per file, name, type
icon, size, as the attachments strip of E-4 draws them, opened in the same viewer or downloaded;
at most twelve rows, then « Show all n ». Absent (not an empty brick) when the folder holds no
listable file or when `attachments: false`. The counters and the `Inside` tiles never count a file
or `.folder.md`. States: loading (the shell's row, « Loading attachments… » / « Chargement des
pièces jointes… »); none (brick absent); error (« The attachments could not be read. » with
**Retry**, the pages stay); offline (the brick keeps the last list it held, as the cards do);
read-only folder or reader: the brick is shown and every file opens or downloads, nothing in it
writes; extreme: a long file name truncates on one line with the full name in the tooltip.

### States

Normal; shared empty (« This section holds nothing yet. » with the entry buttons of the folder
(E-38), or alone in a read-only folder) and no-match (« Nothing matches. », `search-x`);
`folder-open` for empty; a folder just created (empty, with its **+** and buttons); facet chips;
finished archive; multi-store marks; loading (the shared row while the shell's index has not
answered, no Retry). A 500 on the index leaves E-3 on its loading row; when the server does not
answer, E-32 says it above the screen. The scroll position is the browser's own (no restore is
built).

## E-4 — Page (reader and editor)

`editor/Editor.tsx`, `useAutosave.ts`, `SaveStatus.tsx`, `Reader.tsx`, `reader/`, `milkdown.ts`,
`toolbar.ts`, `slash.ts`, `blockview.tsx`, `frontmatterview.tsx`, `Attachments.tsx`, `usePage.ts`,
`styles/editor.css`, `reader.css`, `crepe.css`.

**Reading.** The edit control is `pencil` (`Edit` as accessible name and tooltip). Metadata, block
frames and the attachments strip keep their content; attachments have file icons and names with
tooltips. `reader/Note.tsx` draws translated block notes as `.adestia-empty--inline` (keeping
`.adestia-block-note` as a layout and skin hook); lost references, absent files, unknown blocks
and missing providers use this form. Read-only pages show `lock`, the raw source and the
diagnostics, each sentence translated by its `code` into the instance's language, block names,
attributes and values left as the author wrote them; a diagnostic with no known code is drawn as
received. A **Folder** link (E-39) is drawn at the top when the page is its folder's replacement
page. Sections draw a heading button with a chevron and the optional icon, folded when the file
says `closed=fold`, toggled by a click that is local to the screen and writes nothing, also on a
read-only page; columns sit side by side and stack under 820 px. A page without containers is
drawn as before.

**Editing.** Toolbar, slash menu and DOM block bars use translated words and sprite icons
(`grip-vertical`, `code`/`eye`, `settings`, `trash-2`). Milkdown's surface uses tokens in
`crepe.css`; the title has a focus ring and **Done** is accent. `SaveStatus` shows `loader-circle`
while saving, `check` when saved or tidied, `triangle-alert` on conflict and `circle-alert` on
rejection or failure; a conflict keeps the editor and text open and stops saves; a very long
diagnostic wraps. A save the vocabulary refuses shows `Not saved: …` (fr `Non enregistré : …`)
with the first diagnostic in the instance's language, the editor staying open. A page whose
frontmatter lines end in `\r\n` shows the same fields as one ending in `\n`. Autosave is 1.6 s
after typing stops, and again on **Done**. Files dropped on the page go to the chat inbox and the
composer is filled with « File the attached files with the page … ».

**The block bar** reads, in order: grip (`Move`), **Move up**, **Move down**, **Move out of the
container** and **Move into the next container** (arrows, shown only when they apply), `trash-2`,
settings. The existing "Leave the parent block" button is hidden at page level and inside a
section or column (Move out replaces it). An editing page without containers draws as before; with
them, the editing view draws dotted edges, "COL n" labels and a "Drop here" lane in an empty
column.

**States.** Reading; editing; saving, saved, "tidied"; conflict (`.adestia-save--warn`); rejected;
failed; read-only (`.adestia-editor__readonly` with the raw source); diagnostics; drop zone; lost
or ambiguous wikilink; unknown block; missing `from=`; loading while the page is fetched (shown
only when no page is held; page to page keeps the first on screen); a fetch that fails shows E-8
with Retry. E-4 has no state of its own for an empty page.

### The page that follows the agent (B-17, AD-21)

Reading has no visible state of its own: the text is replaced in place when the file changes; the
scroll position is left to the browser's anchoring, so a change of height above may shift the
view. Editing raises a banner **above the editor surface, below the title row**, full width of the
page column, in the family of `.adestia-save--warn`: icon `triangle-alert`, the sentence « The page
changed. » (fr « La page a changé. »), a **Reload** button (fr « Recharger ») at its end, `role="status"`,
reached by Tab before the editor text; on a phone, under 820 px, **Reload** wraps below the sentence.

| State | Shown |
|---|---|
| reading, file changed | new text, nothing else |
| reading, file deleted or moved | E-8 (404), path named |
| editing, file changed by the agent | banner + **Reload**; text kept |
| editing, own save | no banner; "Saved" |
| editing, banner up, user saves | save accepted: "Saved", banner stays (the agent's version is unread); save refused (409): « The agent changed this page. Reload to see its version. », editor open with the typed text, banner stays |
| editing, banner up, Reload | editor shows the agent's version; banner gone; unsaved typing is replaced (the user chose it) |
| editing, file deleted or moved | the same banner; **Reload** leads to E-8, the unsaved text goes with it (no copy is kept) |
| editing, **Done** with the banner up | behaves as usual, including when the save is refused; once the editor has closed the page is followed again as in reading |
| read-only editor state | not touched by the feed; the page refreshes as in reading |
| long title | wraps in the title row; the banner is a separate row and keeps the column width |
| Reload | immediate (the page was read when the banner rose): no loading, no failure |
| the side read fails (server down, 401/403, 5xx) | nothing on screen; offline is E-32's; the next change retries; nothing is caught up when the server returns |
| the side read answers 404 | the banner, then E-8 at Reload |
| agent writes repeatedly, or the page is long | one read per batch, the latest answer wins; one banner |
| the agent empties the page | shown as any empty page |
| watch off | nothing |

The banner and the save-time 409 line are two messages that may show together: the first is the
push, the second the refusal of a save.

### Moving blocks and the gallery, states (B-23, B-24, AD-34)

| State | E-4, moving | E-34, gallery |
|---|---|---|
| Normal | the block moves one place; the live region says "Moved to position 3 of 7" (a note shown for a few seconds, no toast) | the card under focus is marked; Enter or a click inserts at the insertion point and closes the sheet (no confirm button); **x** and `Escape` close without inserting; the search reads "Search a block…" |
| Empty | a page of one block: move controls disabled (not hidden); a page of zero blocks has nothing to move and **Add block** inserts at the end | no match: `search` icon, "No block called "gantt"", "Try "timeline", or clear the search to browse everything." (fr « Aucun bloc ne s'appelle "<texte>" »); the core blocks always exist, so no "nothing to list" |
| First / last | **Move up** disabled on the first, **Move down** on the last; `Alt+↑/↓` does nothing and the live region says "Already first" / "Already last" | — |
| Loading | none: the move is local | none: the list is local |
| Image absent | — | a neutral card picture (generic bars) or the name's first letter; name and line still show |
| Error | a failed save after a move is E-4's `failed` state ("Not saved", **Retry**); the moved order stays on screen until Retry succeeds or the page is reloaded | an insertion refused because the page was written elsewhere says "The page changed." with **Reload**; the sheet closes at the moment of the insertion attempt; nothing is inserted |
| Offline | a move is an edit: it follows E-32 and E-4's save states | the sheet opens; the insertion is an edit; E-32 says "The server is not responding" |
| Read-only | no move controls, no grip, no shortcut (the page has no **Edit**) | **Add block** and "Browse" are absent |
| Extreme | a long block title is truncated on the bar | names and lines truncated to one line each, the full name in the card's accessible name; dozens of cards scroll; the search ignores case and accents; a long group name wraps to two lines then is cut with a title |
| Phone | move controls reachable (44 px); a long press (400 ms) on the grip lifts the block, a drag then moves it, moving away before 400 ms or releasing without moving cancels | bottom sheet, 80 % of the height, search on top, closing with the soft keyboard open closes the keyboard first |
| Drop refused | a drop breaking the depth rule keeps the drop line, drawn in the danger colour with the reason — "Too deep: a section or columns cannot go inside a column, nor a section inside a section" — also in the live region; nothing is written. `Alt+→` with nothing after that can take the block says "Nothing after it can take the block"; `Alt+←` at the page level says "Already at the page level" | — |
| Containers | `Alt+→` takes the block into the section or first column of the band that follows it, `Alt+←` out to just after its container; the two bar buttons do the same; **Move up / Move down** at the edge of a column cross to the neighbouring column (how a phone moves a block between columns); the drop line goes inside the section or column under the pointer, an empty one taking it at its top; moving a container moves its content | — |

## E-5 and E-6 — page properties and block settings

**E-5** (`editor/PageSettings.tsx`, `pageform.ts`, `frontmatterview.tsx`): the **Page properties**
button (`settings`) on the frontmatter strip opens a form over the frontmatter, drawn from declared
fields, including those plugins declare for the page's `type`. YAML lines it cannot handle are kept
unchanged. States: shared popover and fields, normal, broken frontmatter (nothing editable),
unknown fields, kept-as-written.

**E-6** (`editor/BlockSettings.tsx`, `blockview.tsx`): the `settings` control on a block bar.
Both are shared `Popover`s anchored to their controls: Escape or an outside click closes them and
returns focus to the anchor; fields use `.adestia-field`; Close uses `x`; required attributes have
a textual alternative to the star; stray attributes have named `trash-2` controls; both speak the
instance locale. At 360 px the bar and toolbar wrap; popovers stay inside the viewport with 8 px
margins and scroll internally. The block settings window also keeps off its own block, so a choice
is seen where it lands: below the block, else above, else beside it (over the chat rail if need
be); on a phone with no room it takes the larger gap and scrolls inside. At any width a popover
stays below the canvas header and the bands above the page (problems band E-19, skin console):
the popover's top limit is the header's lower edge (with no band, the header's edge alone), it
follows its anchor on scroll and resize, and when the anchor scrolls up under the header the
panel stays at the header's edge and closes nothing. The canvas bands are read again at each
placement and the canvas is watched for added or removed children.

**E-6 groups**, in order: *Look* (a `Segmented` radiogroup of small drawings, `kind="image"`, one
tab stop, arrows move and choose; present when the block's `view` has more than one value —
`figures`: tiles, inline; `list`: rows, cards, chips), *Content* (the block's own attributes),
*Layout* (`w` as a text `Segmented` ⅓ ½ ⅔ Full; `frame` as Yes/No « Show a box », Yes writing
`frame=card` and No removing it), *Title and icon*, then *Other attributes* only when the page
carries an attribute the block does not declare. A **Columns** group, above the others, sets a
`columns` band's count (2 or 3); going back to 2 is refused while the third column holds blocks,
with the reason shown. Labels and one-line help come from the block spec's localised text; an
attribute with none shows its identifier. Choosing a variant or a width writes at once (the block
behind redraws, no Apply): one document change, one undo step (AD-forms-3); clicking the choice
already in force writes nothing, so a default is written only when the user picks it from another
value. **Edit data** is a button alone at the foot of the popover, shown only for a block that
declares `fields` and only where **Edit** is shown. `Segmented` has the `text` and `image` kinds
(`app/ui/Segmented.tsx`).

| Screen | Normal and extreme | Failure and absence |
|---|---|---|
| E-6 | a block with one `view` shows no *Look* group; a long title wraps in its field; `fr` help is longer than `en` and nothing is cut; a plugin block with many attributes scrolls inside the panel; an attribute or block with no label or picture shows its identifier / the text variant | a change that cannot be written leaves the block as it was and raises E-4's save-failed state, not a message in the popover; no loading or offline state of its own; read-only mode has no settings control |

## E-7 — Collection page

`app/Collection.tsx` (`CollectionLayout`, `CollectionShell`), `collections.ts`,
`styles/collection.css`. A page with `type: collection`: its own text, then its members as facet
cards when grouped, otherwise as pages, the finished ones folded. Facet cards carry shared count
chips; the **Ask for a new page** button, a small button with `plus`, shows when `of:`, `into:`
and the agent callback are present and asks the agent to create a member. Inside a facet whose
members are all finished the shared `EmptyState` uses `check` (« Everything here is finished. »).
An empty collection has no state distinct from "all finished". Normal, all-finished state, count
chips.

## E-8 — Missing page

`app/MissingPage.tsx`, `styles/missing-page.css`. `EmptyState` names the path, with three cases:
404 (`file-question`, "There is no page at this address." / « Il n'y a aucune page à cette
adresse. »), 401/403 (`lock`, "This page is out of reach — the session may have expired." /
« Cette page est hors de portée — la session a peut-être expiré. »), and other (`circle-alert`,
"The server could not serve this page." / « Le serveur n'a pas pu servir cette page. »). Its ghost
folder link, `folder-open`, "Open the folder above" / « Ouvrir le dossier au-dessus », goes to the
folder above the address; for a page at the root of the workspace, which has none, it goes Home
("Home" / « Accueil »): the breadcrumb of a root page is Home, then its title, never an invented
folder. The "server could not" case (status 0, the shell unable to reach the server, and 5xx) is
the shared failure block with **Retry**, which fetches the page again: the screen becomes the page
or stays E-8; 404 and 401/403 have no Retry. A very long address wraps. E-8 has no loading state of
its own (E-4 keeps the previous screen while fetching); offline after startup is E-32, startup
failure is E-21.

## E-34 — Block gallery

`editor/BlockGallery.tsx`, `editor/gallery.ts` (AD-deplacer-2). A sheet titled **Add block**
(bottom sheet on a phone) opened by **Add block** in the editor bar or by "Browse", the last item of
the `/` menu. A search field; blocks in groups (Text, Data, Layout, Project, the plugin's own
group); a card each with a picture and one line; keyboard: arrows, Enter inserts. A block with
variants shows them as small pictures on its card (the same as E-6) and the chosen one is inserted
as `view=<value>`, written only if not the default. Insertion point: after the block that has focus
or selection, at the end of the page when none, at the end of the container when the focus is a
container. After inserting `figures`, `list` (written), `table` or, on a `project-management` page,
`timeline`, the gallery closes and E-35 opens on the new block with one empty row; any other block
opens nothing (`progress` opens E-6). Card names, core: Content, Callout, Figures, List, Table,
Section, Columns (no card for `col`), Line break (`:::row`; fr « Saut de ligne »), Image gallery;
with `project-management` enabled: Timeline, Sub-projects, Progress, Milestones, Risks (group
**Project**). A plugin block with no record shows its identifier as name, the plugin's id as group
and no line. The Layout group holds Section, Columns, Line break and Image gallery. Permission
refused: the **Add block** button and "Browse" are not shown.

## E-35 — Block data form

`editor/BlockForm.tsx`, `editor/blockform/`. Opened from E-6 by **Edit data** (the popover closes as
the form opens) or after an insertion from E-34, in the shared `<Sheet>` (a bottom sheet on a
phone, up to 52 rem wide on a desk), titled "<Block> — data", with a **Raw** toggle at the head.
It works on a copy: the block is read through the editor's serializer, the form edits rows through
the codec of its `line` format (AD-forms-1, AD-forms-2). One row per entry; one control per
declared column (kinds `text`, `number`, `date`, `link`), the move controls of E-4 (`Move up`,
`Move down`, `Alt+↑/↓` on a focused row) and `trash-2` "Remove row"; **Add** appends an empty row and
focuses its first field; a `table` has one text field per cell, **Add column** and a named
remove-column control per column. A line under the form shows what will be written for the focused
row (`Writes: - Late: 3`). Footer: **Cancel**, **Apply**. **Apply** parses the written lines back
and replaces the block's body in one transaction (one undo step), then asks the editor to report
the page at once, so a **Done** pressed right after still saves; **Cancel**, `x`, Escape and the
scrim discard.

Columns per block: `figures` label (required), value (kind `number`, accepts a unit — `62 %` or
`14 of 37`), caption (optional); `timeline` label (required), start (optional), due (required), no
status column (the line format has none; the state shown on a bar stays derived from the dates); a
due before the start is refused under the due field; written `list` label (required), value;
`milestones` *Milestone*, *Date*, *Done*; `risks` *Risk*, *Level* (`High`, `Medium`, `Low`),
*Owner*.

| Screen | Normal and extreme | Failure and absence |
|---|---|---|
| E-35 | normal; empty: « Nothing here yet. » with **Add** (fr « Rien ici pour l'instant. »); dozens of rows scroll inside the sheet, head and footer stay; a long label stays in a one-line field wide enough to read most of it (the caption column has twice the share), scrolling sideways for the rest; an empty **Raw** is valid and is written as an empty bullet, which draws no row; a `table` wider than the sheet scrolls sideways; a required field left empty: « Fill this in » (fr « À remplir ») under the field; a due before the start: « Due is before start » (fr « L'échéance précède le début »); a number: « Write a number, with its unit if any » (fr « Écris un nombre, avec son unité s'il y en a une »); a value starting with letters and no digit is refused as a number | the page is written by an agent or saved with a conflict while the form is open: the banner (B-17) shows above the sheet, and **Apply** writes the form's lines over the block as the document has it now, found by its position when it still reads as the same block; when the block changed or went, the sheet says « This block changed — reopen it » (fr « Ce bloc a changé — rouvre-le ») and **Apply** is disabled, nothing is written; a failed save after **Apply** is the editor's save-failed state; no loading or offline state of its own |

States: *normal*; *empty*; *invalid* (message under the field, in the user's language, **Apply**
disabled while any field is invalid, the field named in a live region « <Field>: <message> »);
*unreadable lines* (kept verbatim, listed under "Kept as written" / « Gardé tel quel », reachable in
**Raw**, written back where they were; for a `table` the delimiter line is not listed); *Raw* (a
text area with the block's lines; switching back parses them and **Apply** from **Raw** writes the
text as it stands). While the form is open the block is compared with the lines it opened on: if it
changed, **Apply** stays disabled. Texts: **Edit data** / « Modifier les données », **Raw** /
« Brut », "Remove row" / « Retirer la ligne », **Apply** / « Appliquer », **Cancel** / « Annuler »,
**Add** / « Ajouter », "Writes:" / « Écrit : ». In this text "gallery" alone means E-34; the core
block `gallery` (images) is written `gallery` in code type.

## Redrawn core blocks (B-25)

`figures`, `list`, `table`, `callout`, `content` and `gallery` are drawn on the charter's tokens;
both themes and the phone width wrap rather than scroll. `figures` `view=tiles` (also what an
unknown value reads as) draws a tile per figure, label and caption under the value, with a
`role="meter"` bar (`aria-valuemin=0`, `aria-valuemax=100`, `aria-valuenow`, `aria-valuetext` the
value text) under a value that starts with a percentage; `view=inline` draws one wrapping line of
"value label" pairs, no bar. `list` has `rows` | `cards` | `chips` over pages or written rows. The
other four blocks have one drawing and no `view`. Reading never rewrites the page file.

## Components of the screens

The cards, pills, meters, table, sheet and field are the charter's: `Button`, `Sheet`, `Field`
with `adestia-input`, `Segmented` (`text` and `image` kinds), `tableblock`. The **image card** (E-36)
is a card with its picture above name and line, one of a `radiogroup`; the **state pill** says a
word *and* an icon, never the tint alone (done, next, late, planned; High, Medium, Low; late is the
dashed `--text-muted` outline, High the danger tone, Medium neutral, Low plain, never amber); the
**figure tile** is a big number over a label, the three tiles of `progress` folding to one column
by a container query; the **meter** is a bar with `role=progressbar` and its value in words.
`adestia-card--static` is the card without hover or press. Chip and inline empty state are AD-13's.
