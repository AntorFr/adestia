# Pages — pages, blocks, folders, templates, collections, the project summary

A page is a markdown file in the shared workspace that people and the agent both write. This
page holds what a person does with pages: read, edit, arrange blocks, give a page structure,
create pages and folders, set up a folder, read the projects of a space in one table. Stable
identifiers: `B-n` needs, `P-n` journeys, `E-n` screens, `AD-n` decisions. The product's
navigation, roles and shared states are in `docs/systemes/socle.md`; the extension contract that
plugins use to add blocks, layouts and creations is in `docs/systemes/plugins/extensions.md`.

## Index

| Page | Holds |
|---|---|
| `docs/systemes/pages/ecrans.md` | E-3 Section, E-4 Page (reader, editor, follow the agent, move), E-5, E-6, E-7, E-8, E-34 gallery, E-35 block form |
| `docs/systemes/pages/ecrans-creation.md` | E-36 New from template, E-38 Create and Rename, E-39 Folder settings and the Folder link |
| `docs/systemes/pages/ecrans-synthese.md` | E-synthese-1 Project summary, E-synthese-2 Table settings |
| `docs/systemes/pages/grammaire.md` | the markdown grammar, `:::` directives, the block vocabulary, reserved attributes, diagnostics |
| `docs/systemes/pages/donnees.md` | page, page index, collection, project summary, folder settings, templates, creations, brief, folder routes and their files |

| ADR | Decision |
|---|---|
| `docs/adr/0201-ad-13-pages-code-cuts.md` | AD-13: one paths module, one ready signal, the giants cut by lifetime |
| `docs/adr/0202-ad-21-open-page-follows-change-feed.md` | AD-21: the open page follows the change feed it already receives |
| `docs/adr/0203-ad-25-pages-repairs.md` | AD-25 (retired): root breadcrumb, popover bounds, translated diagnostics, CRLF frontmatter |
| `docs/adr/0204-ad-32-containers.md` | AD-32: `section`, `columns` and `col`, nested by fence length |
| `docs/adr/0205-ad-33-block-forms-are-lenses.md` | AD-33: block forms are lenses over the existing lines |
| `docs/adr/0206-ad-34-one-move-operation.md` | AD-34: one move operation under pointer, keyboard, buttons and touch |
| `docs/adr/0207-ad-35-variants-are-view-values.md` | AD-35: variants are `view` values |
| `docs/adr/0208-ad-36-templates-are-page-seeds.md` | AD-36: templates are shipped page seeds |
| `docs/adr/0209-ad-37-creations-are-declared.md` | AD-37: creations are declared by the core and by plugin manifests |
| `docs/adr/0210-ad-38-folder-created-by-a-route.md` | AD-38: a folder is created by a route and listed with the page index |
| `docs/adr/0211-ad-39-folder-rename-rewrites-links.md` | AD-39: a folder is renamed by one route that rewrites the path links |
| `docs/adr/0212-ad-40-folder-settings-file.md` | AD-40: a folder's settings live in one dotted file that is never content |
| `docs/adr/0213-ad-41-attachments-computed-by-server.md` | AD-41: the attachments of a folder are computed by the server |
| `docs/adr/0214-ad-42-replacement-page-step.md` | AD-42: the replacement page is a step of the opening order |
| `docs/adr/0215-ad-43-agent-writes-folder-settings.md` | AD-43: the agent writes folder settings as a shell tool |
| `docs/adr/0216-ad-44-migration-is-a-skill.md` | AD-44: migration is a shipped skill the agent follows |
| `docs/adr/0217-ad-deplacer-1-move-block-pure-function.md` | AD-deplacer-1: `moveBlock` is a pure function of the page tree |
| `docs/adr/0218-ad-deplacer-2-gallery-lists-a-table.md` | AD-deplacer-2: the gallery lists a table, not the editor's menu |
| `docs/adr/0219-ad-structure-1-block-moves-through-containers.md` | AD-structure-1: how a block moves into, out of and between containers |
| `docs/adr/0220-ad-forms-1-fields-entry.md` | AD-forms-1: a `fields` entry is typed columns plus a line codec |
| `docs/adr/0221-ad-forms-2-rows-and-kept-lines.md` | AD-forms-2: the form edits rows; unreadable lines ride along |
| `docs/adr/0222-ad-forms-3-apply-is-one-change.md` | AD-forms-3: Apply is one document change |
| `docs/adr/0223-ad-etat-projet-2-milestones-and-risks-lines.md` | AD-etat-projet-2: milestones and risks are list lines; progress has no data |
| `docs/adr/0224-ad-etat-projet-3-template-creation-is-a-page-write.md` | AD-etat-projet-3: creating from a template is a page write |
| `docs/adr/0225-ad-synthese-1-core-page-type.md` | AD-synthese-1: a core page type, not a view of the collection |
| `docs/adr/0226-ad-synthese-2-columns-are-flat-lines.md` | AD-synthese-2: columns are flat lines in the frontmatter |
| `docs/adr/0227-ad-synthese-3-project-is-a-project-management-page.md` | AD-synthese-3: a project is a page typed `project-management` |
| `docs/adr/0228-ad-synthese-4-cell-is-a-page-write.md` | AD-synthese-4: a cell is written as any page; the column validates |
| `docs/adr/0229-ad-synthese-5-sort-and-filter-are-view-state.md` | AD-synthese-5: sort and filter are view state |
| `docs/adr/0230-ad-entete-1-header-width-decides.md` | AD-entete-1: the E-3 header's own width decides |

AD-etat-projet-1 (the project blocks belong to `project-management`) is indexed in
`docs/systemes/plugins.md`; AD-27 (offline) and AD-29 (loading and Retry) in `docs/systemes/socle.md`.

## Concepts

- **Page** — markdown with an optional frontmatter, typed by `type:`, holding typed blocks from a
  closed vocabulary (`pages/grammaire.md`). The agent and the user both write it; a save checks
  a revision and the vocabulary.
- **Block** — a `:::` directive: a rendering with attributes. A page can also hold containers
  (sections, columns) that hold blocks.
- **Folder / section** — any folder holding pages, shown as E-3, dressed by `.folder.md`,
  optionally showing one of its pages instead of the classic view.
- **Template** — a shipped page seed copied at creation. **Creation** — a declared entry of the
  **+** list.
- **Collection** (`type: collection`) — a grid of pages of one type. **Project summary**
  (`type: project-summary`) — a table of the projects of a space.

## Needs

- **B-17** — The page that is open follows what the agent writes. In reading mode (E-4) it
  refreshes by itself when its file changes on disk (with the workspace watch off, nothing
  refreshes). If the agent deletes or moves the open page, reading mode shows E-8. In editing
  mode a banner "The page changed." offers **Reload** (also when the page is deleted or moved,
  and then **Reload** leads to E-8); nothing is replaced under the cursor, and the text being
  typed is never lost to the refresh (only the user's own **Reload** replaces it). *(P-16)*
- **B-23** — A block moves without a mouse: from the keyboard, from **Move up / Move down**
  controls on its bar, and by touch (a long press then drag, or the same controls); the same
  controls move it across containers (B-28). *(P-17)*
- **B-24** — The user browses all the blocks the instance offers (core and enabled plugins) in a
  **block gallery**: each with its name, a picture, one line saying what it is for; choosing one
  inserts it at the **insertion point** (after the block that has focus or selection; at the end
  of the page when none; at the end of the container when the focus is a container) and opens its
  form (B-27) when it needs data. The `/` menu stays. *(P-17)*
- **B-25** — Every block is drawn to look finished, and where one data can read in several ways
  the block offers display variants (`view`), chosen from the settings (B-26) or the gallery.
  *(P-18)*
- **B-26** — The block settings (E-6): labels in the user's language, fields grouped and
  explained, the variants shown as small pictures rather than words, the effect visible while the
  user changes it. No raw attribute is shown by default. *(P-18)*
- **B-27** — The data of a block is entered in a form, not as raw markdown lines: the figures of
  `figures`, the phases of `timeline`, the items of `list` and `table`, the cards, the milestones
  and risks. The raw lines stay one click away; what the form writes is the same file (AD-33).
  *(P-18)*
- **B-28** — A page has **sections** (a titled group of blocks that may be folded) and
  **columns** (two or three side by side that stack on a phone); a block is dropped into, out of
  and between them with the pointer, the keyboard and the buttons of B-23. Nesting is bounded
  (AD-32). *(P-19)*
- **B-29** — The blocks of `project-management` are drawn in this frame, with three project
  blocks the status page needs: **A** progress derived from the sub-pages, **B** milestones,
  **C** risks. Workload per person is out of scope. *(P-20)*
- **B-30** — A page **"Project status"** is created from a template (a page seed with its
  sections, columns and blocks already placed) and finished by editing its blocks through forms:
  someone composes a readable, structured status page without touching markdown or raw
  configuration. *(P-20)*
- **B-31** — Every page written before containers existed opens, reads and saves unchanged: no
  migration, and a page without containers is written back as it was (AD-32). *(P-19)*
- **B-32** — On the home (E-2, with tiles or without) and in an open folder (E-3), a **+ button is
  always there** (absent only where nothing at all can be offered, E-38); it opens the list of
  what can be created here, each entry with a one-line description. The empty screens also show
  the entries as buttons: an empty folder shows those of the folder; a home with no tile but
  Settings keeps « Nothing to show yet » and shows the Create list (at least New folder) and one
  line, « or turn a plugin on in Settings ». A new instance with only the core's functions offers
  **New folder** there, and no documentation is needed to find it. *(P-21)*
- **B-33** — The user creates a folder by naming it; it exists at once, empty, appears as a tile
  on the home and opens as an empty folder (E-3) that offers its own Create buttons. A name
  already taken is refused where it is typed, nothing is written. *(P-21)*
- **B-35** — The user renames a folder from its header (E-3) by giving a new name in the
  folder-name sheet (E-38), the same sheet as B-33 (applied to the folder and to its parent, since
  the name lives in the parent: no button if either is read-only). Only the folder's own name
  changes. Nothing breaks: the folder's pages, sub-folders and their pages are there under the new
  path; every link written in a page of the workspace that led into the folder (`[[old/page]]`, a
  path link) leads to the new path; `type#id` references carry no path. A name already taken is
  refused where it is typed, and a folder that cannot be renamed safely (it belongs to an active
  app, is held by several stores, or is named by a configuration key) is refused with the reason,
  nothing written. A page that cannot be rewritten (read-only store) is not a refusal: the rename
  is done, the link stays and the number of such pages is told. Deleting a folder is not
  offered. *(P-21)*
- **B-nouvelle-page-1** — In a folder the user can write, the **+** list (and the buttons of the
  folder's empty state) offers **New page** (« Nouvelle page »), with the line « An empty page,
  with just a title. »: the user gives a title and nothing else; a standard page is written in that
  folder (its title in the frontmatter, no `type`, no body, the file name made from the title as for
  every creation, E-36), listed in the folder and in the index, and opened in editing (E-4). A title
  already used in the folder is refused under the field and nothing is written. The entry is not
  offered on the home, nor in a folder or on a root the user cannot write. It is a core entry,
  present with or without plugins, and never asks the agent. *(P-21)*
- **B-entete-1** — On a section page (`#/section/<folder>`) the title and the subtitle stay
  readable at any width of the content area, side panel open or not, with a long title: the title is
  cut between words only (a word longer than the line is the one exception) and keeps room for a few
  words (at least 14rem); when the header cannot hold title and buttons side by side, the buttons
  (Folder settings, New from template, **+**, Rename: same order, same accessible names) go under
  the title instead of narrowing it, and below 40rem of header width they show icons only. The rule
  reads the header's own width, not the window's (AD-entete-1). *(P-21)*
- **B-36** — The settings of a folder (icon, colour, name shown, the plugin app it declares,
  whether its attachments are shown, its replacement page) live in one file, `<folder>/.folder.md`,
  whose front matter is the whole of it: it never carries content (a body written there is
  refused, a body found there is ignored). It is excluded everywhere a page or a file is counted or
  listed: card lists, counters, attachments, search, the files route (AD-40). *(P-22, P-23)*
- **B-37** — `INDEX.md` and the homonymous page `x/x.md` are ordinary pages: listed, counted,
  searchable, opened like any page; they dress nothing and own nothing. *(P-22, P-24)*
- **B-38** — The view of a folder (E-3) has an **Attachments** brick beside the sub-folders and
  the pages: the files of the folder, except `.folder.md` and the data files that plugins declare
  in their manifest (`assets/voyage.json`, `assets/workbook.json`, `*.parcours.json`…; the same name
  at the root of the folder stays an attachment). Each file opens or downloads as an attachment
  does on a page (E-4). The brick is absent when the folder holds no such file or when its settings
  hide it (AD-41). *(P-22, P-23)*
- **B-39** — A folder-settings screen (E-39), opened from the header of E-3, sets without editing
  a file: the name shown, the icon, the colour, and whether the Attachments brick is shown. A folder
  owned by a plugin's screen reaches it through the **Folder** link the shell draws on that screen
  (to E-3 with `?classic`). *(P-23)*
- **B-40** — The same screen designates one page of the folder as its **replacement page**:
  opening the folder then shows that page instead of the classic view (E-3); the classic view stays
  one gesture away and the setting can be cleared. Opening order: the active plugin's screen, then
  the replacement page, then the classic view (AD-42). *(P-23)*
- **B-41** — An agent that follows the instructions makes the folder right, and an old instance is
  brought to the folder format by its own agent. The page-author skill states the rule (« a folder
  with its attachments »: pages and files in the folder, settings in `.folder.md`, text in an
  ordinary page); the product ships the migration instructions that agent follows once (settings of
  every index out to `.folder.md`, the text stays a page, nothing visible lost). The server never
  migrates by itself (AD-44). *(P-22, P-24)*
- **B-synthese-1** — A page typed `project-summary` shows projects as a table. A *project* is a
  page typed `project-management`; the `projet` of a task is a field of the todo plugin, not a
  page, and is not listed. The page's `scope` says which: `children` (the pages filed directly in
  the page's folder, the default), `subtree` (any depth below that folder) or `space` (every
  project of the space, whichever store holds it). The summary page itself is never a row.
  *(P-synthese-1)*
- **B-synthese-2** — The page carries the definition of its columns. A column has the project field
  it shows (`project-status` shown as Status by default, `start`, `due`, or any frontmatter key typed
  in by hand), a name, a type (`text`, `number`, `date`, or `list` with the values defined in the
  column) and whether it is editable. The **Name** column (the title, the link to the page) is always
  first and is not defined. With no definition the table has Name plus the three default columns,
  none editable. *(P-synthese-1)*
- **B-synthese-3** — The user defines scope and columns from the screen (Table settings: add,
  rename, retype, reorder, remove, set editable); the agent may write the same lines by hand; a
  line that cannot be read is kept, named, and the column it would make is not drawn.
  *(P-synthese-1)*
- **B-synthese-4** — The table sorts by one column (ascending, descending, none) and filters by any
  number of columns, all together. Sort and filter belong to the view, not to the page: they are not
  written anywhere, and they survive opening a project and coming back, not a reload.
  *(P-synthese-1)*
- **B-synthese-5** — An editable column changes in place and the value is written in the project's
  page, and only there. A value that does not fit the column (a number that is not a number, a date
  that is not `YYYY-MM-DD`, a word outside a list) is refused in the cell with the reason and
  nothing is written; a value already on a page outside the list is shown as written, marked, never
  hidden, and the cell offers the list. A column that is not editable, a page the user may not
  write, and the offline state show read-only cells. *(P-synthese-1)*

The needs the whole product holds (B-1, B-6 to B-10, B-13, B-15, B-16) bind every journey below.
B-34 (plugins declare what they let the user create) is in `docs/systemes/plugins.md`.

## Journeys

### P-5 — Read a page

A user reads a markdown page of the workspace.

1. The user opens `#/page/<path>` (with `?store=<id>` when two stores hold the same name); the
   shell reads `GET /api/pages/<path>.md`, and E-4 shows it in reading mode (`Reader`).
2. Typed blocks written in the `:::` grammar (`callout`, `app`, `row`, `gallery`, `content`,
   `figures`, `table`, `list`, the containers), and those an active plugin adds, are drawn with
   their `title`, `ico`, `frame=card` and `w` width. A block is drawn by the plugin named in
   `from=` when one is given.
3. In a `:::list`, finished pages (`isFinished` on `status`/`statut`) are folded into a
   `<details>` by default (`closed=fold`).
4. A page with `type: collection` is drawn by E-7: its own text, then its members (as facet cards
   when grouped, otherwise as pages), the finished ones folded. Its Ask-for-a-new-page button
   (when `of:`, `into:` and the agent callback are present) asks the agent to create a member.
5. A page whose `type` a plugin claims is drawn by that plugin's layout (E-29 for `meals`); a
   `project-summary` by E-synthese-1.
6. Under the page, the attachments strip (`GET /api/files?page=…`) lists the files in the page's
   folder and its `assets/` that the body does not already show.
7. When the agent writes the page, the server pushes the change (`GET /api/events`,
   `workspace.watch`) and the pages index is refetched; the open page is read again from the same
   stream, whichever store holds it: in reading mode it is refreshed in place, in editing mode a
   banner offers **Reload** and the typed text is never replaced; the user's own save raises none;
   if the agent deletes or moves the page, reading shows E-8 and editing shows the banner, then E-8
   at **Reload**; with `workspace.watch.enabled: false` nothing moves; a conflicting save is
   refused by its revision check (B-17, P-16).
8. A page that cannot load shows E-8 with three cases: no page at this address (404), out of reach
   because the session may have expired (401/403), or a server error. It names the path and links
   to the folder above (to Home for a page at the root).
9. A page using blocks the vocabulary does not know opens read-only, showing a lock icon, its raw
   source and the diagnostics in the instance's language.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16, B-17

### P-6 — Edit a page

A user corrects or writes a page that the agent also edits.

1. On E-4 the user presses **Edit** (the `pencil` control), and the page opens in the
   Milkdown/Crepe editor (`Editor.tsx`, `milkdown.ts`).
2. The user types **/** to open the slash menu (`slash.ts`), which offers every block that has a
   body in the vocabulary, including those of active plugins, and "Browse" (E-34). Selecting text
   shows the toolbar: Crepe's text formats, plus list, heading and quote (`toolbar.ts`).
3. Each block has a frame with its `:::name`, a grip to move it, a raw/preview switch and a
   `settings` control that opens E-6, built from the block's declared attributes and the shared
   ones (`title`, `ico`, `frame`, `w`).
4. The **Page properties** button (`settings`) on the frontmatter row opens E-5, a form over the
   frontmatter that includes the fields plugins declare for the page's `type`. YAML lines it cannot
   handle are kept. E-5 and E-6 use shared popovers; Escape or an outside click closes them and
   returns focus to their settings anchor; the popover stays below the canvas header and the bands
   above the page, and inside the viewport.
5. The page saves itself 1.6 s after typing stops, and again on **Done** (`PUT /api/pages/<path>`
   with the revision it opened). The status reads Saving…, Saved, or "Saved, tidied to house style".
6. If the agent wrote the file in the meantime, the server answers 409: "The agent changed this
   page. Reload to see its version.", the editor stays open with the text, and nothing more is
   saved. A save that breaks the vocabulary is refused with its first diagnostic, in the
   instance's language.
7. Files the user drops on the page go to the chat inbox, and the composer is filled with "File
   the attached files with the page …" so the agent files them in the right place.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-17 — Arrange the blocks of a page

The user has a page with six blocks in the wrong order, on a laptop, and later on a phone.

1. The user opens the page in editing (E-4). Each block bar shows **Move up**, **Move down** and
   the grip (B-23).
2. With the keyboard, the user focuses a block bar and presses the move shortcut; the block moves
   one place, a live region says where (B-23).
3. On the phone, the user presses the block's move control, or long-presses the grip and drags.
4. The user wants a block they do not know the name of: **Add block** (or `/` then "Browse") opens
   the gallery (E-34); they scan the pictures, choose "Figures", and it lands at the insertion point
   with its default values (B-24). For a block with data (`figures`, `timeline`, `list`, `table`,
   cards) its form (E-35, B-27) opens on the new block; any other block opens nothing.
5. *Failure.* The page was written elsewhere while the sheet was open: the banner "The page
   changed." with **Reload** shows, nothing is inserted. On the first block **Move up** is disabled;
   `Alt+↑` does nothing and the live region says "Already first". On a read-only page none of these
   controls exist.

Needs: B-23, B-24

### P-18 — Shape a block's look and data

The user has a block that looks rough and whose data is raw lines.

1. The user opens the block's settings (E-6); the variants are small pictures; choosing one redraws
   the block in place (B-25, B-26).
2. The user presses **Edit data** (at the foot of E-6); a form (E-35) lists the figures (or phases,
   items): add, reorder, remove a row, with the right field per column (a number, a date, or plain
   text; a timeline row carries no status) (B-27).
3. A number that is not a number is refused under its field, in the user's language, and **Apply**
   waits until it is fixed. After inserting a data block from the gallery (E-34), the same form
   opens on the new block with one empty row.
4. The user closes the form; the block shows the result. The raw lines are available from **Raw**
   in the form and say the same thing (B-27, AD-33).

Needs: B-25, B-26, B-27

### P-19 — Give a page real structure

The user wants a section "Risks" next to a section "Decisions" and a summary above both.

1. The user adds a **Section** and a **Columns** block from the gallery (E-34) (B-28).
2. They drop existing blocks into the columns by dragging or with the move controls (B-23, B-28); a
   block that cannot go somewhere (depth, AD-32) shows why instead of refusing silently.
3. They fold a section to read the page shorter (a reader's toggle, local to the screen, also
   available on a read-only page; the saved initial state is the section's `closed` setting); on a
   phone the columns stack (B-28).
4. A colleague opens a page written last month: it reads as before (B-31).

Needs: B-23, B-28, B-31

### P-20 — Compose a project status page

The owner follows a project and wants a status page without writing markdown.

1. In the folder where the project lives (the E-3 listing, not a block container), the user presses
   **New from template** (E-3), chooses "Project status", names the page and creates it (E-36)
   (B-30).
2. The page opens with a summary section, a two-column band (progress and milestones, risks), and
   the timeline; the derived blocks (progress, timeline) fill from the folder at once, the two
   written ones (milestones, risks) start empty with a sentence that names **Edit data**, and the
   user fills them through forms (B-27, B-29). If the title is already a page of that folder, E-36
   says so under the field and writes nothing; where the folder cannot be written, or no template is
   shipped, the button is not there. The fields each project block reads are in
   `docs/systemes/pages/donnees.md` (Project blocks).
3. The user changes a block's variant, moves a risk block to another column, adds a block from the
   gallery (B-23, B-24, B-28).
4. A reader opens the page (E-4, E-31): it is legible on a desk and on a phone, light and dark
   (B-30).

Needs: B-25, B-29, B-30

### P-21 — Discover what can be created

Claire, who has just installed Adestia on her own machine (core functions only), does not know what
it holds. The strong moment is step 1: the **+** shows her, without documentation, that she can
make something. Failures: a name already taken is refused under the field (step 2); a write that
fails keeps the sheet and her text with a message to retry; in a folder or on a root she cannot
write, the **+** is simply not there.

1. The home (E-2) shows its tiles or none. Either way the **+** button is there, beside Ask (B-32).
   She presses it: the list opens, and **New folder** is on it.
2. She presses **New folder**, types a name in the folder-name sheet (E-38) and confirms; a name
   already taken is refused under the field (B-33).
3. The folder opens (E-3), empty. The **+** is in its header with the list valid in a folder, and
   its empty state offers the same entries as buttons (B-32).
4. Later the owner turns a plugin on: the home and the folders also offer what it declares (a
   journal cover page, a task list, a project status, each from its template) (B-34). From the home
   she presses **+**, chooses « Task list »: E-36 opens on its template with the **Folder** field
   (the root first when it can be written, else the first writable folder) and the title;
   confirming writes the page in that folder and opens it (E-4). Failures: a name already used in
   the chosen folder is refused under the field; a plugin turned off offers no buttons; with no
   writable folder the **+** is not drawn. « Journal » writes its cover page beside a folder that
   does not exist yet; the first entry creates it. A button either opens the template sheet (E-36)
   or (core only) creates a folder; none asks the agent.
4b. In a folder she can write, Claire also finds **New page**: she types a title, confirms, and the
   empty page opens in editing, listed in the folder (B-nouvelle-page-1). A title already used is
   refused under the field; in a read-only folder, and on the home, the entry is not there.
4c. Her folder gets a long name, and she keeps the side panel open on a narrow screen: the header
   keeps its title readable, cut between words only, and its buttons sit under it, as icons when the
   header is narrow (B-entete-1), in the same order with their names.
5. A typo in the name of a folder is corrected from the interface: in the folder's header,
   **Rename** opens the same name sheet, preset to the current name (B-35). Once confirmed, the
   folder has its new name and its pages, sub-folders and links keep working. If the new name is
   already taken, or the folder cannot be renamed, the sheet says why under the field and nothing is
   written; if some pages could not be rewritten (read-only store), a line under the header says how
   many still point to the old name, and **Details** lists them.

Needs: B-32, B-33, B-34, B-35, B-nouvelle-page-1, B-entete-1

### P-22 — An agent makes a folder with its attachments

A user asks the agent for a folder of a subject (a dossier on the boiler: a summary text, the
invoice PDF, two photos).

1. The agent writes the pages and puts the files in the folder, per the page-author skill (B-41); if
   the folder needs an icon or a colour it writes them to `.folder.md` through the `folder_settings`
   tool, never into a page (B-36).
2. The user opens the folder (E-3): the sub-folders, the pages (the summary page among them, an
   ordinary page, B-37) and the **Attachments** brick with the invoice and the photos (B-38).
   Nothing the agent wrote is invisible.

Needs: B-36, B-37, B-38, B-41

### P-23 — Set up a folder from the interface

The user (owner or any signed-in identity: there is no role) wants the Boiler dossier's icon
changed, the attachments out of the way, and its summary page shown as the folder's face. Strong
moment: reopening the folder and finding the page, with the way back one link away.

1. In E-3 the user presses **Folder settings** (E-39); the button is absent where the folder cannot
   be written.
2. They pick an icon and a colour, switch the Attachments brick off (B-39), and choose the summary
   page as replacement page (B-40). **Save** writes `.folder.md`; the sheet closes.
3. Opening the folder shows that page (E-4) with a **Folder** link to the classic view; in that view
   **Folder settings** opens E-39, where choosing **None — the classic view** and saving clears the
   choice.
4. A folder owned by a plugin: its screen carries the same **Folder** link, which leads to the
   classic view of the folder, whence **Folder settings** opens E-39.

Failure paths: the write is refused (error line, the sheet stays with its entries); the settings
changed meanwhile (conflict line, **Reload**); the folder holds no page (the replacement choice is
disabled and says so); the saved replacement page was deleted (the folder opens its classic view
with no error; E-39 shows the page as missing); the user is offline (**Save** is disabled); the
right to write was withdrawn (the sheet says so, **Save** disabled); the replacement page cannot be
read (E-8, and the **Folder** link still leads to the classic view).

Needs: B-36, B-38, B-39, B-40

### P-24 — Bring an old instance to the folder format

The owner has deployed the version and asks the instance's agent to migrate.

1. The agent reads the shipped instructions (the `folders-migration` skill, B-41), lists the pages
   named `INDEX.md` and those homonymous with their folder, and for each copies `title`, `ico`,
   `couleur`, `app` into the folder's `.folder.md` through the `folder_settings` tool; the page
   loses `couleur` and `app` but keeps its text, its `title` and `ico` and its other fields.
2. The agent opens a few folders (E-3): same icons, colours, owners; texts and attachments are
   visible (B-37, B-38). It reports the list of what it moved.

Needs: B-36, B-37, B-41

### P-synthese-1 — Read and edit the projects of a space in one table

The user wants every project of a folder, or of the whole space, in one table, with the figures
they care about, and to change them where they read them.

1. In the folder of a project, the user creates a page from the template **Project summary**
   (E-36). It opens on its default table: the pages of the folder typed `project-management`,
   columns **Name**, **Status**, **Start**, **Due** (E-synthese-1).
2. **Table settings** (E-synthese-2) sets the scope — *Direct children*, *Whole depth*, *Whole
   space* — and the columns. Nothing changes in the table until **Save**; Cancel or Escape leaves it
   as it was.
3. The user adds a column **Budget** (field `budget`, type number, editable) and a column **Phase**
   (field `phase`, type list with `Étude`, `Réalisation`, `Recette`, editable), and saves: the
   page's frontmatter carries them.
4. The user sorts by a column's header (**Due**), filters (**Status** = Red), and opens one project
   by its name: the project's page (E-4) opens; the browser's back returns to the table with the
   same sort and filter.
5. The user changes a **Phase** (a choice among the list) and a **Budget** (a typed number) in the
   cell: the value is written in the project's own page (`phase:`, `budget:`); the project's page
   shows it, and the table shows the new value at once. A phase outside the list, or a budget that
   is not a number, is refused in the cell and nothing is written.

Needs: B-synthese-1 to B-synthese-5
