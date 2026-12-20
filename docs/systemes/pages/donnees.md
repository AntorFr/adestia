# Pages — the data: page, collection, project summary, folder, brief, and their files

Part of `docs/systemes/pages.md`. What the pages hold on disk, what the server adds to the page
index, and the rules of the routes that write a page, a folder, a rename. `S` is a store's
directory, `W` the workspace root (`docs/systemes/socle/donnees.md` for the rest of the files).
Needs: B-23 to B-41, B-nouvelle-page-1, B-synthese-1 to B-synthese-5. Decisions: AD-36 to AD-44,
AD-etat-projet-2, AD-etat-projet-3, AD-synthese-1 to AD-synthese-5.

## Page

A **page** is a markdown file with an optional YAML frontmatter (the first thing in the file,
between `---` lines), in a store. It is typed by its `type:` field; the core fields are `title`,
`type`, `ico`, `id`, `couleur`, `status`, `domaine`, `cat`, `tags`, `date` (`CORE_FIELDS`,
`packages/content`). Its body holds blocks of the closed vocabulary
(`docs/systemes/pages/grammaire.md`) and references `[[<type>#<id>]]` or paths. A page is addressed
by its logical path (`#/page/<path without .md>`, with `?store=<id>` when two stores hold the
name).

- The user edits it in E-4 through `PUT /api/pages/*`: validated, canonicalised by the content
  pipeline, refused on a vocabulary error or a stale `revision`. The agent edits it with its own
  file tools, unvalidated. A plugin writes through `PagesService.write`. No route deletes a page.
- A page written before containers existed opens, reads and saves unchanged (B-31); a page
  without containers is written back as it was.
- **One fence reader.** `packages/content` owns the frontmatter fence (`splitFrontmatter`): it
  accepts `\r\n` line endings and spaces after the closing `---`. The server's
  `frontmatter.ts` (`parseFrontmatter`, `frontmatterOf`) calls it, so the index, the instructions,
  the catalogues, the shell tools and the schedule read a CRLF page as they read an LF one;
  `stampField` writes back in the line ending the note already uses. Scalars are read as they
  are: the shallow reader and `content`'s YAML reader differ on quoting.
- A page's own `template:` key does not exist: a created page carries no trace of its seed.

## Page index

`GET /api/pages/index` answers `{ entries, stores?, writableFolders, folders, folderSettings }`.
Each entry carries the page's frontmatter fields, `finished`, a boolean for whether it has a body,
and the bounded `blocks` digest of its `:::content` blocks (`docs/systemes/pages/grammaire.md`).

- `writableFolders: string[]` — the logical folders (`''` for the root) held by a store where
  `fs.access(dir, W_OK)` passes, computed by the same handler at each call, always present, `[]`
  when none. A folder is a directory of a store; a folder that is only the logical parent of a
  mount `at`, or that belongs to an app that absorbs it, is left out. It is a hint: the write
  itself, atomic like every page write, is the verdict. A default store whose directory does not
  exist yet counts as writable when its nearest existing ancestor is a directory the server may
  write in; the root is then listed and the first folder created makes the store directory. A
  read-only ancestor, or a store that is not the default, keeps refusing (403). `useInstance.ts`
  keeps it with the entries (AD-etat-projet-3).
- `folders: string[]` — the logical folders that exist as directories, empty ones included, in
  every store, read-only ones too (`allFolders` in `writable-folders.ts`), always present
  (AD-38).
- `folderSettings: Record<string, {title?, ico?, couleur?, app?, attachments?, page?, revision}>`
  keyed by logical folder, always present, `{}` when none (below, AD-40).

The reader's `children` depth lists a folder's own pages: no sub-folder index is added to them.

## Collection

A page with `type: collection` and `of:` (the `type` it gathers), optionally `groupBy`, `labels`,
`into`. The shell draws it as a grid (E-7); nothing else is stored.

## Project summary

A page with `type: project-summary` (AD-synthese-1). Frontmatter:

- `scope` — `children` (default: the pages filed directly in the page's folder), `subtree` (any
  depth below that folder) or `space` (every project of the space, whichever store holds it).
  Any other word reads as `children` and is named in a line above the table.
- `columns` — a list of lines, one per column, `field | Name | type | edit` (AD-synthese-2),
  where `type` is `text`, `number`, `date` or `list: A, B, C` and the last part is `edit` or
  absent. `- budget | Budget | number | edit` and `- phase | Phase | list: Étude, Réalisation,
  Recette | edit` are two columns. `packages/content` owns `parseColumns` / `formatColumns`; a
  line that does not read is kept, named, and the column it would make is not drawn; `|` is
  forbidden in names and values.
- The default fields are `project-status` (shown as **Status**, a `text` column whose values are
  by convention `Green`, `Amber`, `Red`), `start` and `due` (dates). With no `columns` the table
  is Name plus these three, none editable. The **Name** column (the title, a link to the page) is
  always first and is not defined.

A *project* is a page typed `project-management` (AD-synthese-3); the `projet` of a task is a
field of the `todo` plugin, not a page. The summary page itself is never a row. A value is
written in the **project's own page** under the column's field name — a number as a YAML number,
a date and a word as a string — and nowhere else (AD-synthese-4). Sort and filter are not stored
(AD-synthese-5): the index already carries every project's frontmatter, so nothing else is
cached.

## Section and folder

Any folder holding pages is a section (`#/section/<folder>`); homonymous folders of two stores
merge. A folder can exist with no page (AD-38). `INDEX.md`, `index.md` and `<folder>/<folder>.md`
are ordinary pages: listed, counted, searchable, opened like any page, dressing nothing and
owning nothing (`paths.ts`, `sections.ts`, `owners.ts` and `Home.tsx` know no index). A folder
address (`[[folder]]`, `#/section/<folder>`) resolves to the folder route, never to a page.

### Folder settings (AD-40)

A folder has one optional file, `<folder>/.folder.md`, **front matter only**:

| Key | Meaning |
|---|---|
| `title` | The name shown; empty or absent shows the folder's own name |
| `ico` | A shell icon name such as `file-text`, drawn as that pictogram on the folder's tile (E-3) and on its card on the home; any other value is a glyph, drawn as text |
| `couleur` | One of the twelve named hues |
| `app` | A plugin id that owns the folder |
| `attachments` | `false` hides the Attachments brick; absent or `true` shows it |
| `page` | The file name, relative to the folder, of its replacement page |

Unknown keys are kept on disk, ignored, and left alone by every write. The file never holds
content: a write with a body is refused (400), a body found on disk is ignored. It is not a page,
not a file, not an attachment, and is created by the first settings write, never by creating a
folder. Where several stores hold the folder, the file read is the one of the first store holding
it that has one, and a write goes to that same store when a file exists (403 if it cannot be
written, so the revision returned is always the one of the file read), otherwise to the first
store that holds the folder and can be written.

**What reads and writes it.** `packages/server/src/folder-settings.ts` is the only module that
names the file and the single, narrow exception to the refusal of dotted names (`stores.ts`
listing, `files.ts`, `watch.ts`, uploads and the page routes refuse every other dotted segment;
the page routes refuse `.folder.md` explicitly through `isFolderSettingsPath`; `GET /api/files/*`
never serves it). It reads every folder's file once, cached by the watch like the index, and
`revision` is the hash of the bytes read (`""` for a folder with no file: the value the screen
sends back).

`PUT /api/folders/settings` `{path, settings, revision?}` → 200 `{settings, revision}`, 400 (bad
key or value, a body, a `page` that is not a page of the folder, any other top-level key, any key
of `settings` outside the six), 403 (folder not writable), 404 (no such folder), 409 (`revision`
given and different from the file's current one). The six keys are written as a whole (a known key not given is
removed); other keys are kept from the disk; the rewrite is atomic. The same route serves the
screen (E-39) and the agent, whose shell tool `folder_settings` (`get`, `set` as a merge: only
the keys passed change, an empty string removes a key) goes through the same
`writeFolderSettings` (AD-43). Types: `FolderSettings`, `FolderSettingsEntry`,
`FolderSettingsRequest/Response` in `packages/schemas`.

### Attachments (AD-41)

`GET /api/files?folder=<f>` → `{files}`: the files that are direct children of the folder and
those of its `assets/`, in the stores the user may read (the rule of `?page=`), `.md` pages
excluded, each shaped as `attachmentsOf` returns a page's, minus every file matching a **data
file** pattern a plugin declares in its manifest as `dataFiles`: paths relative to the folder,
`*` standing for any run of characters inside one segment (`assets/voyage.json`,
`assets/workbook.json`, `*.parcours.json`, `assets/*.parcours.json`; the whole path must match, so
`voyage.json` at the root of the folder is an attachment). Validated in `packages/schemas`, read
from the manifests of the enabled plugins. `.folder.md` is excluded by name.

### Replacement page and opening order (AD-42)

`page` names a `.md` file of the folder itself. A folder opens by `folderRoute` in this order: (1)
the screen of the active plugin that owns the folder (`routeForPath`, `app:`, `absorbs`), (2) the
replacement page when `page` is set and the file exists, (3) the classic E-3. A `page` naming a
missing file is ignored and E-39 lists it as « *name* (missing) ». `?classic` forces (3).

### Migration (AD-44)

The skill `skills/folders-migration/SKILL.md` is a text an instance's agent follows once, not
code; no format of the old settings is read anywhere.

## Curated brief

`home/brief.json` in the memory (logical path, default store wins), written by the agent when
asked: `{generatedAt, items: [{ico, title|titre, reason|raison, target|cible: {type, path,
id}}]}`; invalid JSON reads as absent. Read by E-2 (`/api/home/brief`).

## Templates and block specs

A **template** (AD-36) is a page seed shipped with the core or a plugin: a file copied at
creation, not stored data. A seed carries a `template:` key (`name`, `image`, `description`)
read by the template sheet only; `name` and `description` are a string or an `{en, fr}` pair, and
`image` is a path relative to the template file, served by the shell like the plugin's other static
assets. It is dropped when the page is created.

**Declarations read by E-34, E-35, E-36.** Each block spec (the core's table, and a plugin's
block in its extension contract, `packages/schemas`) declares beside its attributes a `name`, a
one-line `line`, an `image` (a small picture, one per `view` value), a `group` (`Text`, `Data`,
`Layout`, `Project`, or the plugin's name) and its `fields` and `view` set. Labels and lines are
localised in `en` and `fr`; a plugin that gives none shows its identifier.

**How the shell receives them.** The block specs and templates travel by the plugin manifest like
every other facet: `adestia-plugin.json` has a `gallery` record (keyed by block name: `name`,
`line`, `image`, `group`, then optionally `fields` and `view`; `blocks` stays the path of the
rendering module, `vocabulary` keeps the grammar specs, and the entry's `fields` is the block's
form, distinct from the top-level `fields` of page types) and a `templates` list of paths under
the plugin's folder (`templates/*.md`), validated in `packages/schemas/src/plugin.ts` with the
rest of the manifest. The core's own are the same shapes in a table of the web package
(`CORE_TEMPLATES`: « Project summary », then the seed « New page », `core/page`). The shell reads a
template file through the plugin's static assets route; no route is added.

**Rights.** Whoever may write the page may use the gallery, the forms and the containers: **Add
block** (E-34) and **Edit data** (E-35) are shown with the **Edit** control, hidden with it. Creating
a page needs the right to write in the folder.

**Page name at creation (E-36).** The title typed is the page's `title`; the file name is that
title lowercased, accents removed, runs of anything but letters and digits turned into one `-`,
plus `.md`, in the open folder. The page is written in the first store that holds the open folder
and lets the user write in it, tried in this order: the default store, then the others as declared
in `workspace.stores`. A store holds a folder when it exists as a directory in it, and lets the
user write when `fs.access` with `W_OK` passes. **Collision** is judged on the logical path across
the union of stores: if the file exists in any, "name already taken" is said under the field and
nothing is written (no numbering, no overwrite). A title that leaves an empty slug is refused in
the same place. The write is `PUT /api/pages/*` without a revision, `?store=` naming the store
(AD-etat-projet-3); a file that exists answers 409.

## Project blocks

Declared by `project-management` (`gallery` entry, group `Project`; `vocabulary` for the grammar):

| Block | Body | Attributes | Form (E-35) | Reads |
|---|---|---|---|---|
| `progress` | none (`content: empty`) | `depth=children\|subtree` (default `children`), `view=tiles\|bar` (default `tiles`) | none: only the settings (E-6) | `finished` of every page `under` the block's folder, **not** the page carrying the block |
| `milestones` | one line per milestone | `view=list\|cards` (default `list`) | rows of *Milestone*, *Date*, *Done* | its own lines |
| `risks` | one line per risk | `view=table\|cards` (default `table`) | rows of *Risk*, *Level*, *Owner* (optional) | its own lines |

`progress` shows **Progress** (finished ÷ all pages in scope, rounded down, "5 of 8 sub-pages
done"), **Late** (open pages whose `due` has passed, by `classify` of E-31) and **Next due** (the
open page with the nearest `due` from today on); with no page in scope it says so in one sentence.
A milestone is *done* when its line says so; one not done whose date has passed is *late*; among
the others not done the first is *next*, the rest *planned*. A risk level outside the three, a
milestone date that is not a date, a line without its colon: the line is kept, named under the
block and shown in **Raw**, never guessed. `timeline` has `view=bars|list` (default `bars`); the
written file is the same bytes whichever view is chosen.

**The shipped template** `plugins/project-management/templates/project-status.md` with its
picture `project-status.svg`: frontmatter `template: {name: {en: Project status, fr: État du
projet}, image: ./project-status.svg, description: {en, fr}}`, `type: project-management`,
`project-status: Green`. Body, in order: a `:::section{title="Summary"}` holding one line of
prose; a `:::::columns` of two `::::col`, the first holding `:::progress` then `:::milestones`,
the second `:::risks`, each written block starting with a single `-` line (an empty flow is
refused); then `:::timeline{depth=children source=children}`. No dated placeholder: the derived
blocks fill from the folder.

## Creations (AD-37)

A creation is a declaration, not stored data: `{id, label, line, icon?, where?, action}`. `label`
and `line` use the text shape of `gallery` (`string | {en, fr?}`); `where` is `home`, `folder` or
both (default); `action` is exactly `{template: "templates/<file>.md"}` (a template the same plugin
ships). The core's table alone has two more: `{folder: true}` (a name sheet, then `POST
/api/folders`), which `parsePluginManifest` refuses in a manifest, and **New page** (B-nouvelle-page-1):
`page`, whose `action` is a `template` naming the core seed `core/page` (frontmatter `template:` with a
name and a line in `en` and `fr`, no image, no `type`, empty body); a manifest cannot declare that form,
and `page` carries a core-only flag `writableFolderOnly`, so it is offered only where the folder can be
written and never on the home. The core's are a table of the web package like `CORE_TEMPLATES`.
`adestia-plugin.json` has a `creations` list, validated in `packages/schemas/src/validate.ts`,
copied by `packages/server/src/extensions.ts` and `packages/web/src/plugins/loader.ts` like
`templates`; a malformed list refuses the plugin (E-19). A plugin shipping only `creations` stays
loaded. A `template` creation names a file of the plugin's `templates/` folder and need not be
listed in its `templates` key (that key puts the template in E-36's own gallery, the creation
puts a button on the **+**); a plugin may do both. The manifest also declares `dataFiles` (AD-41).

**Creations of the official plugins (B-34).** A plugin gets one only if a person can usefully
make its page by hand from a template.

| Plugin | Creation | Why |
|---|---|---|
| `project-management` | **Project status** (`templates/project-status.md`) | Shipped for E-36; the **+** shows it from the home too |
| `journal` | **Journal** (`templates/journal.md`, `type: journal`, the cover page of a journal) | The cover page `<folder>/<slug>.md` sits *beside* the folder `<folder>/<slug>`, which the plugin reads as the journal (`journalFolder`); no folder is made at creation, the first entry creates it |
| `todo` | **Task list** / « Liste de tâches » (`templates/task-list.md`, a page whose body holds the `:::checklist` block, no `type: tache`) | The page carries the tasks of the folder where it is created, through the block |
| `meals` | none | A period whose frontmatter fixes dates, sections and a data file: not written by hand |
| `voyages` | none | A trip is a `voyage.json` in a page's assets |
| `parcours` | none | A route is a `.parcours.json` assembled from a GPX |
| `atelier` | none | Pieces and cuts come from a `workbook.json` |
| `listening-post` | none | Its queue is fed by followed sources and dropped links |
| `planif` | none | A schedule note is made when the agent sets a turn to run on its own |
| `scan` | none | A reader in the composer: it makes no page |
| `web` | none | A headless-browser tool for the agent: it makes no page |

Both new templates and their 160×72 pictures (`journal.svg`, `task-list.svg`) sit in the plugin's
`templates/` folder, and each manifest lists them in `templates` and `creations`.

## Creating and renaming a folder

**Create (AD-38).** `POST /api/folders` `{path}` → 201, 409 (taken, in any store), 403 (refused,
including a folder under an active app's `absorbs`), 400 (bad name). The directory is made in the
first store that holds its parent and lets the user write there (E-36's rule), named with E-36's
slug rule; the client sends the path already reduced to slugs. Whoever may write in the store may
create a folder, as for a page.

**Rename (AD-39, B-35).** `POST /api/folders/rename` `{path, name}` → 200 `{path, unrewritten}`
(the new logical path; the count of pages whose link could not be mended), 404 (no such folder),
409 (taken), 403 (refused), 400 (bad name), 422 (not renamable, with a reason). `name` is the new
last segment under E-36's slug rule: the parent does not change. The folder must be held by
exactly one store, which lets the user write (the folder and its parent both in `writableFolders`);
a folder held by several stores, a mount `at`, a folder an active app absorbs or owns (`absorbs`,
`folderRoute`), and a folder a configuration key names (`workspace.*`, e.g. `planif/`) are
refused with 422, since renaming them would break what points at them by name.

Order of work: (1) judge; (2) one directory `rename` (atomic on one volume); (3) rewrite, in every
writable store, each page whose body holds a **path link into the old folder**, one atomic write
per page, keeping its frontmatter bytes. A page that cannot be written (read-only store) keeps
its old link and is **counted** in `unrewritten`; the rename is not undone. References `type#id`
and block references carry no path and are unchanged; the shell's tabs (`adestia.tabs`) hold
conversation ids, never page paths, so nothing in them is rewritten. Pages and sub-folders move
with the directory, relative links among them and `assets/` stay valid. The index and the watch
see a delete and a create; the client reads the index again. Addresses kept outside the
workspace (browser bookmarks) are not tracked.

**Which links are rewritten.** The body is read with the content package's own parser and each
match is replaced **at its source position**, so nothing else moves by a byte: the frontmatter,
code spans, fenced code and `:::` block bodies' code are never touched. A match is a link whose
path part is the old folder path or begins with it followed by `/`, compared segment by segment,
case-sensitively (`old` never matches `older/`). Forms: `[[old/page]]`, `[[old/page:label]]` (the
label kept), `[[old/page#anchor]]`; markdown `[text](old/page.md)` and `![alt](old/img.png)` with
an optional `#fragment` or `?query` kept; a leading `/` kept; a relative destination
(`../old/page.md`) is rewritten when it resolves into the old folder from the page that holds it,
replacing the one segment so the `../` prefix stays. Only the old prefix is replaced; the tail,
the suffix and the quoting are copied. A link with a scheme, a `type#id` reference and a bare
`#anchor` are never matched. A page counts once in `unrewritten` however many links it holds, and
a page with no match is neither read twice nor written (its modification time does not change).
The pass covers the pages of every store the user may write, the renamed folder's own pages
included.

## Files

| Path | Format | Writer | Readers |
|---|---|---|---|
| `S/**/*.md` (default `W/pages`) | page: markdown, frontmatter optional | pages route (canonical serialisation), `PagesService.write`, the agent | pages routes, `find_pages`, plugins, the watcher |
| `S/**/.folder.md` | folder settings: front matter only, never a body | `PUT /api/folders/settings`, the `folder_settings` tool | `folder-settings.ts` |
| `S/**/<other files>` | any (images, PDF…); served read-only by `/api/files` | the agent, plugins | files routes |
| `S/home/brief.json` | `{generatedAt, items:[…]}`; invalid JSON reads as absent | the agent | `/api/home/brief` |
