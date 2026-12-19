# Pages — the screens: folder, page, editor, settings popovers, gallery and block form

Part of `docs/systemes/pages.md`. Screens: E-3 Section, E-4 Page (reader and editor), E-5 Page
properties, E-6 Block settings, E-7 Collection page, E-8 Missing page, E-34 Block gallery, E-35
Block data form, E-36 New from template, E-38 Create, E-39 Folder settings, E-synthese-1 and
E-synthese-2 (the project summary). Journeys: P-4 to P-6, P-16 to P-20, P-22, P-23. Needs:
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
| Reload | immediate (the page was read when the banner rose): no loading, no failure |
| the side read fails (server down, 401/403, 5xx) | nothing on screen; offline is E-32's; the next change retries; nothing is caught up when the server returns |
| the side read answers 404 | the banner, then E-8 at Reload |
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

# Creating and setting up folders and pages

Screens E-36, E-38, E-39 and the **Folder** link. Journeys P-20, P-21, P-23; mock-ups `docs/maquettes/nouveau-modele.html`, `etat-projet-page.html`, `rename-e37.html`, `dossier-reglages.html`.

## E-36 — New from template

`app/NewFromTemplate.tsx` (the sheet, with E-3's button), `app/templates.ts` (seed sources, file
name, store order), `styles/components.css` (image card), in the shared sheet. Choose a shipped
template, name the page, create it in the folder and open it in editing (E-4). A page can also be
created by asking the agent. Opened from the **New from template** button of E-3 (shown by E-3's
rule: the folder in `writableFolders` and a template shipped), or from the **+** of E-38 on a
creation's template.

Content, top to bottom: the templates as cards (picture, name, one line; the first selected by
default; arrow keys move, a click selects), a **Title** field (focused on open), **Cancel** and
**Create** (the accent button). From the home the sheet has one more field, **Folder** (a native
`select` in a `Field`, `.adestia-select`): the root first, labelled « Root » (fr « Racine »), when
`''` is writable, otherwise the list opens on the first writable folder, then the other
`writableFolders` in path order; the choice is kept only for that opening; the field is absent
while the index has not answered (Create inert) and absent when opened from E-3 (the open folder
is the place); with one writable folder it is still drawn, with that option. A creation opens
directly on its template, listed in the plugin's `templates` key or not, without the gallery; the
gallery opened from E-3 lists every core seed, **New page** included.

| State | What is drawn | Notes |
|---|---|---|
| Loading | the shared loading row in place of the cards, **Create** inert | while the templates' files are read |
| Template unreadable | the shared error line naming the template, with **Retry**; the other cards stay usable | from a creation: the card is replaced by « This template cannot be read » and Create is inert |
| Ready | one card selected, empty title | **Create** is inert with an empty slug and says why under the field: « Give the page a title with at least one letter or digit. » (fr « Donnez à la page un titre d'au moins une lettre ou un chiffre. ») |
| Name taken | « A page named "<slug>" already exists here. Choose another title. » (fr « Une page nommée "<slug>" existe déjà ici. Choisissez un autre titre. ») under the field, field in the error colour; from the home the folder is named: « … already exists in <folder>. … » (fr « … existe déjà dans <folder>. … ») | judged on the logical path across the union of stores (index) and on the `409` of the write; nothing written, focus back on the field; **Create** stays available |
| Writing | **Create** inert with the shared busy mark | one write at a time |
| Write refused | « The page could not be written. Try again. » (fr « La page n'a pas pu être écrite. Réessayez. »; with the Folder field: « … written in <folder>. … ») in the sheet, title kept, Create available again | any other failure of the `PUT`, offline included (E-32 shows above) |
| Done | the sheet closes and E-4 opens the new page, read-write | the user lands where the forms (E-35) are |
| No template | the E-3 button is not drawn | the core ships « Project summary » then « New page », so where the folder can be written the sheet always has a card |
| One seed only (opened by **New page**) | the single card selected, with its name and line (« New page » / « An empty page, with just a title. »; fr « Nouvelle page » / « Une page vide, avec seulement un titre. »); no picture, no empty space; no Folder field; Create writes `<folder>/<slug>.md`; Name taken reads « already exists here » | the card is carried by the core, not read from a file, so Loading and Template unreadable do not apply |

Keyboard: `Esc` closes (focus returns to the button), `Enter` in the field creates. Phone: the
shared bottom sheet, cards in one column, a long name or line wraps, a long title scrolls in its
field, the file name is cut at 80 characters. Texts in `en` and `fr` (« Nouveau depuis un modèle »,
« Titre », « Créer », « Annuler »). Rights: Owner, User and Agent all write where the folder can be
written; the button is hidden only where the folder cannot be written (a read-only store, a folder
an app absorbs) or no template is shipped. A write is the page's write (AD-etat-projet-3); an
error is a line inside the sheet, never a toast.

**Model « Project summary »** is a core card (picture 160×72, name « Project summary », one line
« A table of the projects of a folder ») that creates a page with `type: project-summary`, no
`columns` (so the defaults), `scope: children` and a line of text; the title is the name typed.
**« Project status »** (`project-management`) opens E-4 on a page with a summary section, a
two-column band (progress and milestones, risks) and the timeline; the two written blocks start
empty with a sentence that names **Edit data**.

## E-38 — Create

`app/CreateEntry.tsx` (the **+** or the buttons, the name sheet, the call to `POST /api/folders`;
the typed name goes through `slugOf` and a name it reduces to nothing leaves Create disabled),
`app/Creations.tsx` (the declared list, the buttons), `app/creations.ts` (core table, merge with
enabled plugins, scoping), `app/RenameFolder.tsx`, reusing `EmptyState`, the shared sheet and E-36.

**Places.** The main one is the **+** (B-32): (a) on E-2, with tiles or without, beside the « Ask »
button, outside the hero (a skin that replaces the hero does not remove it); (b) in the E-3 header,
beside **New from template**, which stays as the template shortcut. The complement: (c) E-2 with no
tile and no section but Settings keeps « Nothing to show yet. » (fr « Rien à afficher pour
l'instant. ») and shows the entry buttons (at least **New folder**) and one line « or turn a plugin
on in Settings » (fr « ou activez un plugin dans les Réglages »), where « Settings » links to the
Plugins page (E-37); a folder created from here ends this state, and the buttons are hidden while
the list is open; (d) E-3 empty (« This section holds nothing yet »): the entries of the folder as
buttons. The **+** is drawn whenever the list for the place is not empty; the list is empty only on
a read-only root or folder, where nothing is drawn (every entry creates a page or a folder, so
each needs the write right). On the home, **New folder** is drawn only when `''` is in
`writableFolders`, a `template` button only when at least one folder is; on a read-only root E-2
keeps « Nothing to show yet. » and the hint to edit the configuration.

**List.** A sheet titled « Create » (fr « Créer »; centred on a desk, a bottom sheet on a phone) of
**Action rows** (`.adestia-action-row`, `app/Creations.tsx`), one per line; choosing one closes the
list and does what the button does. The buttons are the same list everywhere, filtered by where
they are valid (`home`, `folder`) and, in a folder, by `writableFolders`; the same rows are the
buttons of the empty states, which keep `EmptyState` and its text line. The **+** is a ghost
`Button` with the `plus` icon and the `aria-label` « New… » (fr « Nouveau… »).

**Buttons.** Icon, label, one line. Core: **New folder** (fr « Nouveau dossier », `folder-plus`,
valid on the home and in a folder, where it makes a sub-folder) and **New page** (B-nouvelle-page-1;
fr « Nouvelle page », `file-text`, the default creation icon; line « An empty page, with just a
title. »; valid in a folder only, and only where the folder can be written, never on the home).
Plugin buttons come from enabled plugins only and carry the plugin's name as a caption when two
buttons in the list being drawn share a label; a plugin's `icon` is a name of the closed icon set,
a name outside it (or none) falling back to the plain page icon. Wording: en « New folder », « Folder
name », « Create », « Cancel », « Rename », « Root », « Task list », « Journal », « New page »; fr
« Nouveau dossier », « Nom du dossier », « Créer », « Annuler », « Renommer », « Racine », « Liste de
tâches », « Journal », « Nouvelle page ».

**What a button does.** `folder` (core only): the folder-name sheet. `template`: opens E-36 on that
template, in the open folder or, from the home, with the **Folder** field. **New page** is a
`template` button on the core seed `core/page`, opened without the Folder field. A line never
fills the composer or asks the agent.

**Folder-name sheet** (`ui/NameSheet` with a `submitLabel`): `Sheet` + `Field` (error with its alert
icon) + two `Button`s. Entering a name that the slug rule refuses shows « this name cannot be
used » under the field; a name taken, in any store, is refused under the field and nothing is
written. While writing the button is busy and inert, the field read-only. A write refused leaves
the sheet open with the existing « write refused » line.

**States of the list.** Until `writableFolders` has answered the **+** is not drawn; an index in error leaves it absent. Offline: the list opens (local data); writing fails with « write refused », the sheet staying open. Extreme: the list scrolls inside the sheet, long labels wrap, two identical labels each carry their plugin's name. A Journal creation opens its cover page beside a folder that does not exist yet; the first entry creates the folder.

### Rename (B-35)

**Control.** A text button with the `pencil` icon and the label **Rename** in the E-3 header, after
**+** and **New from template**; on a phone it keeps its icon and its accessible name and drops the
visible word (`.adestia-btn__word` hidden). It is drawn by `canRename`: the folder and its parent in
`writableFolders`, the folder in `folders` (an address typed for a folder that does not exist shows
the usual empty state, no control), and `ownerOf` empty (never on a folder an active app owns), so
it is never shown to meet a 403.

**Sheet.** The folder-name sheet in rename mode, title « Rename folder », the field preset to the
last segment only (the parent path above it as plain `--text-muted` text, not editable), text
selected on open (`data-autofocus`), buttons **Rename** and **Cancel**. Rename is disabled while
the field is empty or its slug equals the current last segment, or while the request runs. Enter
confirms, Escape closes; focus returns to the Rename control. The sheet sends the **slug** of the
typed name. Errors, under the field, the sheet staying open: 409 « name already taken » (also for a
name taken in another store), 400 the slug rule's message, 422 the server's reason in words
(« this folder is named in the configuration », « several stores hold this folder »), 403 « this
folder cannot be written », 404 « this folder no longer exists » with **Close**, any other failure
« Something went wrong. Try again. » (fr « Une erreur est survenue. Réessayez. ») with **Retry**.
Offline: the same generic line (E-32 shows the banner), the typed name kept, nothing written.

**After.** The sheet closes, the shell opens E-3 at the new path (the tab, if the folder was open
in one, is rewritten, and every tab of a page inside it too) and reads the index again. If
`unrewritten` is above zero, a notice under the E-3 header, `.adestia-notice` (`ui/Notice.tsx`:
`role="status"`, the `triangle-alert` icon, `--text` on the `--warning` tint, buttons under the
sentence below 820 px, no animation), says « 2 pages still point to the old name » (fr « 2 pages
pointent encore vers l'ancien nom ») with a **Details** button (neutral `--sm`, `aria-expanded`,
`aria-controls`) that unfolds a column of links to the pages (each target at least 24×24 px,
wrapping) and **Close**; it stays until closed or until the user leaves E-3, and is not a toast.
The route answers a count, not a list, so the shell finds the pages by reading the pages the index
lists (eight at a time, the first 400 at most, stopping at the count) for a path link into the old
folder; the list can be shorter than the count and says so when it finds none. `unrewritten` of
zero draws nothing. Roles: Owner and User alike. Extreme: a long name wraps in the field and is cut
by the slug rule's length limit; a folder of thousands of pages shows the busy state until the
answer, and a refusal never leaves the sheet half-applied.

## E-39 — Folder settings

`app/FolderSettings.tsx` (reads the folder's entry of the index, passed by `Canvas.tsx`; writes to
`PUT /api/folders/settings`), the shared sheet, and three components under `app/ui/`: the **setting
row** (`SettingRow.tsx`: label, optional help, control), the **icon picker** (`IconPicker.tsx`) and
the **colour picker** (`HuePicker.tsx`), each entered in `docs/charte.md` § 4 and styled in
`components.css`; the Cancel / Save row reuses `.adestia-sheet__foot`.

**Places.** **Folder settings** (icon `sliders-horizontal`, not the gear of the app's settings; fr
« Réglages du dossier ») sits in the E-3 header action row, drawn only where the folder is in
`writableFolders` (the settings file lives in the folder). E-3 reached by `?classic` offers it too,
so the choice can always be undone from the interface.

**The Folder link** (B-39, B-40): drawn by the shell, not by a plugin, one component with the
`folder-open` icon in its own row at the top of the body (the folder's name on the left, the link on
the right), when the page shown on E-4 is a folder's replacement page and on the screen of a plugin
that owns the folder, never floating alone. Label **Folder** / fr **Dossier**, target
`#/section/<folder>?classic`; absent on any other page or screen; shown to everybody, including in a
read-only folder (it only navigates). On E-4 it carries the folder's displayed name as tooltip; if
the replacement page cannot be read (refused or missing), E-4 shows E-8 and the link is drawn there
too. A replacement page that points at a missing file opens the classic E-3 with no error screen and
no message.

**The sheet** (a bottom sheet on a phone). Fields, top to bottom, with their exact labels (fr in
brackets):

- **Name shown** [Nom affiché]: a text field preset to the current display name; empty = the
  folder's own name. Help « Empty shows the folder's own name. » [« Vide : le nom du dossier. »]
- **Icon** [Icône]: a radiogroup with a first choice **None** [Aucune] and the six folder
  pictograms of `FOLDER_ICONS` (`sliders-horizontal`, `file-text`, `image`, `list`, `plus`,
  `pen-line`), not the whole icon set; a single Tab stop, arrows choose. The stored name is drawn
  as that pictogram, never as its raw text.
- **Colour** [Couleur]: a radiogroup of the twelve `--adestia-hue-*` tokens plus **None** [Aucune],
  each swatch named by its hue (never a hex).
- **Show attachments** [Afficher les pièces jointes]: a switch, on by default.
- **Replacement page** [Page de remplacement]: a choice among the folder's own pages and
  **None — the classic view** [Aucune — la vue classique]. Help « Opening the folder shows this page.
  The classic view stays one link away. » [« Ouvrir le dossier montre cette page. La vue classique
  reste à un lien. »]
- If the folder declares a plugin `app:`, a read-only line « Opens as the *journal* screen »
  [« S'ouvre comme l'écran *journal* »] and the help adds « It is behind that screen. » [« Elle
  passe après cet écran. »]; `app:` is shown, never edited, there.
- **Cancel** [Annuler], **Save** [Enregistrer]. Escape and Cancel change nothing.

States: *normal*; *empty* (a folder with no setting yet: name = the folder's own name, icon None,
colour None, attachments on, replacement None; Save is enabled); *loading* (the button exists only
once the index has answered, so the sheet opens with its data); *saving* (« Saving… » [«
Enregistrement… »], Save disabled, Cancel stays); *write refused* (error line « The settings could
not be written. Try again. » [« Les réglages n'ont pas pu être écrits. Réessayez. »], the sheet
stays with its entries); *permission refused* (401/403 at Save: « You can no longer change this
folder. » [« Vous ne pouvez plus modifier ce dossier. »], Save disabled); *revision conflict* (« The
folder settings changed. Reload » [« Les réglages du dossier ont changé. Recharger »]; the button
re-reads the file into the fields); *offline* (the sheet stays open and keeps the entries, Save
disabled with « You are offline. » [« Vous avez perdu la connexion. »], enabled again when the
connection returns); *the folder has no page* (the replacement choice is disabled and says « This
folder holds no page yet. » [« Ce dossier ne contient encore aucune page. »]); *the saved
replacement page is missing* (the choice opens on a first entry « *name* (missing) » [« *nom*
(introuvable) »], selected, so Save does not clear it silently; choosing **None** or another page
replaces it); *extreme* (a long name, a long page title and a folder of dozens of pages never widen
the sheet: texts truncate on one line with the full text in the tooltip, the page choice scrolls
inside its own list). Light and dark, desk and phone.


# The project summary

Screens E-synthese-1 and E-synthese-2; journey P-synthese-1; mock-up `docs/maquettes/synthese-projets.html`.

Both are drawn by the core like E-7: the layout registered for `project-summary` in
`useContributions.ts`, before the plugins', in `app/Synthese.tsx` (`SyntheseLayout`),
`synthese.ts`, `app/SyntheseSettings.tsx`, `styles/synthese.css`. Light and dark, desk and phone.

## E-synthese-1 — Project summary

The page's own text first, then a toolbar, then the table. The toolbar is one line: the page
title on the left, **Table settings** (icon `sliders-horizontal`, only where the page can be
written) on its right, then in the same band the count (« 7 projects », « 1 project », « 3 of 7
projects » when a filter hides some), **Filter** (opens a row of filter chips; each chip is one
column, its condition and a remove `×`) and the chips.

**Sort.** Header cells are buttons: a click cycles ascending → descending → none (`aria-sort` and
an arrow icon, `arrow-up` turned half a turn when descending, say it); one column sorts at a time;
empty values go last whichever the direction. Text sorts by locale, number numerically, date by
its ISO text, list by the order of its values. **Filters**: text *contains*; number *from … to …*;
date *from … to …*; list *one or more values* plus *Other* (values outside the list) and *Empty*;
all filters apply together. Sort and filter are view state (AD-synthese-5): kept in memory per
summary page for the session, so opening a project and pressing the browser's back returns to
the same view; the scroll position is the browser's own. A reload loses them.

**Cells.** The **Name** cell is a link to `#/page/<path>` (with `?store=` when two stores hold it),
always first, never defined. The **Status** column draws the `adestia-stat` tone chip (`toneOf`),
never a bare word; a date reads in the reader's language; a number is right-aligned. On a phone
the table scrolls sideways under a frozen Name column; nothing wraps into a card. The table is
the charter's `tableblock` look (`--surface`, `--border`, `--text-sm`): one row per project,
sticky header, row height `--space-8`, no zebra, drawn whole (500 rows scroll and sort without a
visible stall; no virtualisation).

**Editable cells** (B-synthese-5). At rest a desk cell is a plain value with a dotted underline
that tells it can be changed; a read-only cell has neither underline nor affordance. The control
opens on hover or focus, always on a phone: a text, number or date input (confirmed by Enter or
blur, cancelled by Escape) or, for a list, the shared select with the list's values. States of
a cell: *rest*; *editing*; *saving* (the cell's own spinner, disabled); *refused* (the control
stays open, `--danger` border, alert icon and the reason under it: « Not a number » [Pas un
nombre], « Not a date (YYYY-MM-DD) » [Pas une date (AAAA-MM-JJ)], « Not in the list » [Hors de la
liste]); *write refused* (« Write refused » [Écriture refusée]) and *revision conflict* (« This
page changed. Reload ») say so in the cell and leave the old value; *read-only* (a column not
editable, a page the user may not write, the offline state with E-32 as the explanation). A value
already on a page outside the list is shown as written with a small « outside the list » [hors
liste] mark and its cell opens on the list. Between a save and the index refresh the cell keeps
the saved value; if the write is then refused the old value returns with the reason.

**States of the screen.** *loading* (the index is not there yet: the shared line « Loading… », no
table); *empty scope* (« No project here. » [Aucun projet ici.] with the scope named on a second
line, « Direct children » / « Whole depth » [Enfants directs / Toute profondeur]; with scope
`space`, « No project in this space. » [Aucun projet dans cet espace.]); *filtered to nothing* (« No
project matches. » [Aucun projet ne correspond.] with **Clear filters** [Effacer les filtres]);
*normal*; *unreadable column line* (a reference notice, warning icon and words, above the table:
« Column line n is unreadable and is left out: <the line as written> » [La ligne de colonne n est
illisible et laissée de côté : …], the column absent); *unknown scope* (the page reads as
`children` and says « Unknown scope « x »: showing direct children » [Portée « x » inconnue :
enfants directs affichés] in the same place); *no column defined* (Name plus `project-status`,
`start`, `due`); *index failed or not answering after loading* (« Something went wrong. Try
again. » [Une erreur est survenue. Réessayez.] with **Retry** [Réessayer], no table); *offline*
after a first load (the last list is kept, every cell read-only, E-32 above); *permission
refused* to read the page (E-8, no table); *extreme* (a Name longer than the column wraps on at
most two lines, the full title in the tooltip; a long value truncates on one line with the full
text in the tooltip; many columns scroll sideways under the frozen Name). Roles: whoever reads the
page sees the table; whoever may write a project's page edits its cells; whoever may write the
summary page sees **Table settings**.

## E-synthese-2 — Table settings

The shared sheet (a bottom sheet on a phone), titled **Table settings** [Réglages du tableau].
**Scope** [Portée]: a radiogroup *Direct children* [Enfants directs] / *Whole depth* [Toute
profondeur] / *Whole space* [Tout l'espace], each with a one-line help (« Only the projects
directly under this page » [Seulement les projets directement sous cette page], « Every project
under this page, at any depth » [Tous les projets sous cette page, à toute profondeur], « Every
project of the space » [Tous les projets de l'espace]). **Columns**: one row per column —
**Field** (text; suggests the keys found on the projects of the scope; the three defaults are
offered by their names), **Name**, **Type** (select: Text, Number, Date, List), **Values** (only for
List: the token entry, one value per token, an empty list refused), **Editable** (a switch), move
up / down (and a grip to drag on a desk), remove; **Add column** [Ajouter une colonne] at the end.
Refusals under the row: « Two columns on one field » [Deux colonnes sur un même champ], « A name is
needed » [Il faut un nom], « A field is needed » [Il faut un champ], « Add at least one value »
[Ajoutez au moins une valeur], « « | » cannot be used here » [« | » est interdit ici].
**Cancel** / **Save**; Escape and Cancel change nothing, and **nothing is applied before Save** (no
live preview). Saving writes `scope` and `columns` in the summary page's frontmatter
(AD-synthese-2, AD-synthese-4); *saving*, *write refused* (« Write refused »), *revision conflict*
(« This page changed. Reload » [Cette page a changé. Rechargez]) and *offline* behave as the
folder-settings sheet (E-39), the errors under the
footer, the sheet staying open with its edits. With no column defined the sheet shows the three
default columns as rows (`project-status` named Status, `start`, `due`), none editable. No loading
state: the page is already read. Extreme: long names truncate on one line with the full text in the
tooltip; thirty columns scroll inside the sheet.
