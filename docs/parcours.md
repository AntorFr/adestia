# Adestia — who it is for, needs, journeys

> Product documentation. On `epic/adestia-qualite`, the target of the epic's framing; on
> `main`, exactly what is built. Stable identifiers, never renumbered: `B-n` (needs), `P-n`
> (journeys), `E-n` (screens, `docs/ecrans.md`), `AD-n` (decisions, `ARCHITECTURE.md`).
>
> This file was written by the epic `adestia-qualite` (2026-10-15), a quality pass that
> changed **no behaviour** (B-1; `adestia-correctifs` then repairs the defects it wrote down, B-13 to B-16): the journeys below are the product as it is at v0.88.0; the needs
> `B-1` to `B-12` are what the epic adds — documentation, a test bench without docker, a
> visual charter, coherent screens, cleaner code.

Adestia is a self-hosted web shell around a coding-agent CLI (Claude Code, Copilot CLI,
Codex CLI): the subscription pays for the agent, the shell gives it a chat, a workspace of
markdown pages it shares with its people, plugins, schedules and a door for other agents.
One instance is one agent, one workspace, one subscription.

## Who it is for

| Role | Who, when, where | Device |
|---|---|---|
| **Owner** | Installs and runs an instance: writes `adestia.config.yaml`, arms the agent's credential, chooses plugins and skin, edits settings from the browser. Today it is Monsieur, for three instances (Skippy, Alfred, Nestor) deployed from `k8s-home-lab`. | computer |
| **User** | Talks to the agent and works in its pages: at a desk on a computer, or on a phone from the sofa or on the move (PWA). Under OIDC several people share one instance; each has their own conversations. No route distinguishes an owner from a user: every signed-in identity can do everything. | computer and phone |
| **Agent** | The engine behind the instance: answers turns, edits the same pages with its own file tools, uses the shell tools (`rename_conversation`, `new_id`, `find_pages`, `find_archived_conversations`, `unarchive_conversation`, …), runs scheduled turns unattended. | — |
| **Calling agent** | Another agent (often another instance) delegating work through inbound MCP (`ask_<name>`), optionally called back when done. | — |
| **Developer** | A person or a night agent changing Adestia's code: builds, tests, launches it locally, captures its screens. Since this epic, a night agent has no docker and only a Claude token. | computer, pod |

## Needs

Form of the `exigences` skill; each need names the journeys it serves.

### Unchanged behaviour
- **B-1** *(`adestia-qualite`; `adestia-correctifs` lifts it for its register, B-13; `adestia-ajouts` lifts it for B-17 to B-22 only; `adestia-pages` lifts it for B-23 to B-31 only; `adestia-coller-tableau` lifts it for B-paste-1 only; `adestia-plugins-reglages` lifts it for B-plugins-1 to B-plugins-4 and the P-14 step 3 sentence on restarts only)* — Every journey `P-1` to `P-14` behaves after the epic as it did at v0.88.0: same
  routes, same API, same configuration keys, same files on disk and their formats, same MCP
  tools, same words where a word is not corrected by `B-8` or `B-9`. A visible change is limited to
  the look (`B-6`, `B-7`, `B-9`), to the language of a string (`B-8`), to the labels of back
  controls, which name their destination (`B-9`), and to the loading states below. The one contract change the epic allows is additive and only for words: the shell
  hands a skin's module the instance's locale as an extra, optional input (AD-5); a skin that
  ignores it works unchanged, including skins from `extensions.skinsDir` or
  `extensions.sources`. The "Lacks" column of `docs/ecrans.md` › States is an observation, not
  a target: the epic builds no new state, except a loading state where a screen shows a wrong
  state while it loaded before this epic (E-2 and E-14 now show spinner rows) — that is
  coherence, not behaviour. Every `Q-n` of `docs/ecrans.md` is either closed by its tranche or
  written "kept: <reason>". *(all)*

### Corrections (adestia-correctifs)

- **B-13** — Every defect of the register (`ARCHITECTURE.md` › AD-17) is either repaired with a
  test that failed before, or leaves the register as *not reproduced*, or is kept under Known
  defects with its reason. None disappears unwritten. *(all journeys)*
- **B-paste-1** *(`adestia-coller-tableau`)* — A paste into the composer whose clipboard carries text or HTML beside an image (what a spreadsheet puts there) attaches nothing and inserts the text at the cursor; a table (HTML `<table>`, or tab-separated text on at least two lines) goes in as a Markdown table whose first row is the header. A table of one row or one column, and any other text, goes in as typed. A cell keeps its value only (`|` escaped, a line break as `<br>`, no colour or formula). An image alone is attached as before; a paste with no image is left to the browser. *(P-2)*
- **B-14** — Where a journey states a behaviour the product did not keep — P-2 step 4 (a refused
  turn is explained to the user) — the product does what the journey says. P-5 step 7 said the
  open page is not reloaded: that stayed through `adestia-correctifs`, and `adestia-ajouts` changed it on purpose (B-17); step 7 now says the new behaviour. *(P-2)*
- **B-15** — A changed behaviour is written in `CHANGELOG.md`, and in the journey or screen that
  states it, in the same task. *(all)*
- **B-16** — A repaired screen shows right under the four skins, in `en` and `fr`, in both themes,
  at desk and phone width (AD-20); a word the user reads is in their language, except data the
  author wrote and the sentences the server builds for a schedule note's problem or a listening-post
  line (P-12 step 6, kept under Known defects, AD-17). *(all screens)*

### The developer's journey
- **B-2** — A developer launches Adestia locally with one documented command and no docker,
  either on the **fake engine** (a scripted fake driver, deterministic turns; AD-2) or on the **real Claude engine**
  with only `CLAUDE_CODE_OAUTH_TOKEN`; the Copilot and Codex engines keep their existing fakes
  in the tests, and their real runs stay manual. *(P-15)*
- **B-3** — A developer captures every screen of `docs/ecrans.md` in light and dark, at desk
  and phone width, for a chosen skin, with one documented command that needs no docker
  (Playwright and Chromium from the environment), on seeded data that exercises the screen's
  states. *(P-15)*
- **B-4** — A newcomer, person or agent, finds in the repository what the product does
  (`docs/parcours.md`), its screens (`docs/ecrans.md`), its data (`docs/donnees.md`), its
  map, invariants and decisions (`ARCHITECTURE.md`), its look (`docs/charte.md`), how to
  build, test and launch it (`README.md`, `CLAUDE.md`); what these say is true of the code
  (the `relire-doc` pass is the fresh-context `relecteur-depot` review, using
  ARCHITECTURE.md's "What counts as a contradiction" bar). *(P-15)*
- **B-5** — `.agent/status.md` says the state — current version, what is known broken or half
  built, the traps still true — in under 150 lines; the history of versions lives in
  `CHANGELOG.md`, in version order. *(P-15)*

### The look
- **B-6** — The visual charter (`docs/charte.md`) is written and the shell follows it: one
  token source (`packages/web/src/app/tokens.css`) that every shell and plugin stylesheet
  reads; no token used and never defined; no colour written outside the token and skin
  files; one type scale and one radius set actually used; every text and non-text pair of
  the base palette and of each skin's palette at WCAG 2.2 AA in both themes, measured and
  listed (`docs/charte.md` § 5). *(all journeys with a screen)*
- **B-7** — The shell's controls are drawn by shared components: one button family
  (neutral, accent, danger, ghost, icon), one dialog/sheet with one scrim, Escape and focus
  return, one empty state, one icon set served by the product next to every navigation item
  and action, a visible keyboard focus everywhere; no native unstyled control where a drawn
  one is expected. *(all journeys with a screen)*
- **B-8** — Every string of the interface goes through the locale, in the shell, in the
  editor, in the plugins and in the skins' words: an `en` instance shows no French and an
  `fr` instance no English, outside the user's own content. The shell's and the plugins'
  French speaks with one register (*vous*); a skin keeps its persona's own register and
  voice (`B-10`) — Skippy may say *tu*. *(all journeys with a screen)*
- **B-9** — A plugin screen looks like the shell: it reads the shell's tokens (no second
  vocabulary) and uses the shared dialog. Every back control is labelled by its destination —
  the shell's `Home` above a plugin goes home and says so; a plugin's own back (one level up
  inside the plugin, `‹ Journals`, the task sheet's `‹`) stays and names where it leads. No back
  is removed and no navigation target changes (`B-1`): at v0.88.0 no two backs lead to the
  same place.
  *(P-11)*
- **B-10** — Each skin keeps its identity — palette, fonts, hero, crest, scheme, and its
  persona's voice and register in its own words — and every
  screen is legible and unbroken under each of the four skins. *(all journeys with a screen)*

### The code
- **B-11** — The code carries each idea once: no duplicated helper, no second implementation
  of a module that exists, no dead export or file, no comment pointing to a document absent
  from the repository; `app.ts` mounts routes and holds no business logic; the test stub
  driver is shared. The list of targets is `ARCHITECTURE.md` › Refactoring targets, and each
  target is closed or written down as kept, with its reason. *(P-15)*
- **B-12** — Typecheck, lint and the whole test suite are green on every tranche, proved
  by `attester --publier` on the pushed head; lint is part of that suite. *(P-15)*

### What `adestia-ajouts` adds
Six functions, kept by Monsieur on 2026-10-25 from the recommendations of `adestia-correctifs`
(AD-18 there). Each one is a new behaviour, so `B-1` (no functional change) does not bind them;
nothing else is added (see Out of scope).

- **B-17** — The page that is open follows what the agent writes. In reading mode (E-4) it
  refreshes by itself when its file changes on disk (when the workspace watch is off, nothing refreshes, as today). If the agent deletes or moves the open page, reading mode shows E-8; In editing mode a banner "The page
  changed." offers **Reload** (also when the page is deleted or moved, and then **Reload** leads to E-8); nothing is replaced under the cursor, and the text being
  typed is never lost to the refresh itself (only the user's own **Reload** replaces it). *(P-16)*
- **B-18** — Every screen whose "Lacks" names a loading state shows one while it fetches
  (E-3, E-4, E-9, E-10, E-11, E-13, E-16, E-25, E-28), and every one of those that fetches its
  own data says so in a message with a **Retry** when the fetch fails (E-4, E-8, E-10, E-11,
  E-13, E-16, E-25, E-28). E-3 and E-9 draw from the instance index: they get the loading
  state only, when the server does not answer, the offline banner (B-19) says it; a 500 with a healthy server leaves them on their loading row. The empty states of E-4 and E-7 are
  not part of this need. *(P-16)*
- **B-19** — When the server does not answer, a banner over the open shell says so ("The
  server is not responding"), and it goes away by itself when the server answers again. There
  is no offline screen and no cache of pages. The reason: away from home, Adestia sits behind
  a VPN, and a dropped VPN must not look like a broken product. *(P-16)*
- **B-20** — "Remove" on an MCP server (E-10) asks first, in the shared sheet: the server's
  name, **Cancel** and **Remove**. Escape and Cancel keep the server. *(P-16)*
- **B-21** — The owner sets the number of simultaneous turns (`maxConcurrentTurns`) from the
  settings screen (E-14), like the other fields of `SETTING_GROUPS`, with the same "restart
  needed" mark. *(P-16)*
- **B-22** — When a conversation continues on a fresh engine session because the one it
  carried cannot be resumed (after a restart), the chat marks it where it happened — the turn runs fresh, on the same conversation: the user
  learns that the engine no longer remembers the earlier messages. Only the engines that can
  still lose it get the mark (checked in AD-28). *(P-16)*
  Claude refuses to resume a session that is gone (checked in AD-28): the server reruns the turn once
  without it, on the same conversation, and the mark sits above the first reply of that turn.


### What `adestia-pages` adds
`adestia-pages` (Monsieur's orientation of 2026-11-11: four ordered tranches) is a functional epic:
it adds the behaviours below, so `B-1` (no functional change) does not bind it. Existing pages
keep opening as they did (B-31).

- **B-23** — A block moves without a mouse: from the keyboard, from **Move up / Move down** controls on its bar, and by touch (a long press then drag, or the same controls). The move works at the page level today; the same controls move it across containers once B-28 exists. *(P-17)*
- **B-24** — The user browses all the blocks the instance offers (core and enabled plugins) in a **block gallery**: each with its name, a picture of how it looks, one line saying what it is for; choosing one inserts it at the **insertion point** (after the block that has focus or selection; at the end of the page when none; at the end of the container when the focus is a container), and opens its form (B-27) when it needs data. The `/` menu stays. *(P-17)*
- **B-25** — Every block is redrawn to look finished (the blocks of the core in tranche 2; those of `project-management`, `timeline` included, in tranche 4), and where one data can read in several ways the block offers display variants (`view`), chosen from the settings (B-26) or the gallery. *(P-18)*
- **B-26** — The block settings (E-6) are redrawn: labels in the user's language, fields grouped and explained, the variants shown as small pictures rather than words, the effect visible while the user changes it. No raw attribute is shown by default. *(P-18)*
- **B-27** — The data of a block is entered in a form, not as raw markdown lines: the figures of `figures`, the phases and milestones of `timeline`, the items of `list` and `table`, the cards. The raw lines stay one click away; what the form writes is the same file as before (AD-33). *(P-18)*
- **B-28** — A page has **sections** (a titled group of blocks that may be folded) and **columns** (two or three side by side that stack on a phone); a block is dropped into, out of, and between them, with the pointer, the keyboard and the buttons of B-23. Nesting is bounded (AD-32). *(P-19)*
- **B-29** — The blocks of `project-management` are redesigned in this frame, and the project blocks that the status page needs (a candidate list is in the mockup `etat-projet`: derived progress, milestones, risks, workload…) are three, chosen by Monsieur on that picture (11/11): **A** progress derived from the sub-pages, **B** milestones, **C** risks. Workload per person (candidate D) is out of scope. The fields each reads are fixed by the design of tranche 4. *(P-20)*
- **B-30** — A page **"Project status"** is created from a template (a page seed with its sections, columns and blocks already placed) and finished by editing its blocks through forms. This is the exit criterion of the epic: someone composes a readable, structured status page without touching markdown or raw configuration. *(P-20)*
- **B-31** — Every page written before this epic opens, reads and saves unchanged: no migration, and a page without containers is written back byte-for-byte as before its edit (AD-32). *(P-19)*
- **B-copie-1** — In the chat, the agent can set part of its reply (a reworded email, a text to reuse elsewhere) in a **copy box**: a frame apart from the rest of the message, with a **Copy** icon button that puts exactly the box's text on the clipboard and says so in place. The text copied is what the box shows, nothing of the reply around it and no markup, ready to paste in a mail client. The agent knows when to use a box (text the user will take away and paste) and how. Out of scope: copying a whole reply, exporting to a file, sending the email. *(P-2 step 11)*
- **B-32** *(`adestia-decouverte`)* — On the home (E-2, with tiles or without) and in an open folder (E-3), a **+ button is always there** (absent only where nothing at all can be offered, E-38); it opens the list of what can be created here, each entry with a one-line description. This is the main way to discover (Monsieur, 2026-11-19): most instances never show an empty home, since the active plugins put their tiles there. The empty screens also show the entries as buttons, as a complement: an empty folder shows those of the folder; a home with no tile but Settings keeps « Nothing to show yet », and in place of the hint to edit the configuration shows the Create list (at least New folder) and one line, « or turn a plugin on in Settings ». A new instance with only the core's functions offers **New folder** there, and no documentation is needed to find it. *(P-21)*
- **B-33** *(`adestia-decouverte`)* — The user creates a folder by naming it; it exists at once, empty, appears as a tile on the home and opens as an empty folder (E-3) that offers its own Create buttons. A name already taken is refused where it is typed, nothing is written. *(P-21)*
- **B-35** *(`adestia-decouverte`)* — The user renames a folder from its header (E-3), by giving a new name in the folder-name sheet (E-38), the same sheet as B-33 (same rule, no new role, applied to the folder and to its parent, since the folder's name lives in the parent: no button if either is read-only). Only the folder's own name changes, it does not move to another parent. After the rename nothing breaks (Monsieur, 2026-11-20): the folder's pages, its sub-folders and their pages are all there under the new path; every link written in a page of the workspace that led into the folder (`[[old/page]]`, a path link) now leads to the new path; `type#id` references carry no path and never needed a change. A name already taken is refused where it is typed, and a folder that cannot be renamed safely (it belongs to an active app, or it is held by several stores or named by a configuration key) is refused with the reason, nothing written. A page that cannot be rewritten (read-only store) is not a refusal: the rename is done, the link stays as it was and the number of such pages is told, never hidden. Deleting a folder stays out. *(P-21)*
- **B-nouvelle-page-1** *(`adestia-nouvelle-page`)* — In a folder the user can write, the **+** list (and the buttons of the folder's empty state) also offers **New page** (« Nouvelle page »), with the line « An empty page, with just a title. »: the user gives a title and nothing else; a standard page is written in that folder (its title in the frontmatter, no `type`, no body, the file name made from the title as for every creation, E-36), listed in the folder and in the index, and opened in editing (E-4). A title already used in the folder is refused under the field and nothing is written. The entry is not offered on the home (the + there keeps its list, Monsieur 2026-12-09), nor in a folder or on a root the user cannot write. It is a core entry, present with or without plugins; New folder, Project status, Journal and Task list are unchanged. It never asks the agent. *(P-21)*
- **B-entete-1** *(`adestia-entete-section`)* — On a section page (`#/section/<folder>`), the title and the subtitle stay readable at any width of the content area, side panel open or not, with a long title: the title is cut between words only (a word longer than the line is the one exception) and keeps room for a few words (at least 14rem); when the header cannot hold title and buttons side by side, the buttons (Folder settings, New from template, **+**, Rename: same order, same accessible names) go under the title instead of narrowing it, and below 40rem of header width they show icons only. The rule reads the header's own width, not the window's. The other screens that share this header (configuration, plugins, settings, delegations, instructions, MCP servers) are unchanged. *(P-21)*
- **B-34** *(`adestia-decouverte`)* — The core and every enabled plugin **declare** what they let the user create, the plugin in its manifest like its templates (AD-36); an enabled plugin's creations appear in the same places without any change to the core, and a disabled plugin offers none. A line creates the page itself (a folder or a page from a template), never a request to the agent (Monsieur, 2026-11-19). Each official plugin of the repository was reviewed and declares a creation only where a person can usefully create the page by hand: `project-management` (Project status, which it already ships), `journal` (a journal) and `todo` (a task list: a page carrying the `:::checklist` block) do; `meals`, `voyages`, `parcours`, `atelier`, `listening-post`, `planif`, `scan` and `test` add nothing, each with its reason in `docs/donnees.md` (Creations of the official plugins). A plugin with no useful template adds nothing to the list. *(P-21)*
- **B-plugins-1** — The owner opens a **Plugins** page in the settings and sees every plugin the instance found, wherever it lives (the plugins folder, which holds those the image ships, or a source repository of `extensions.sources`): its name, its kind (app, feature, tool, or core), its one-line description, where it was found, whether it is **active**, and — for a plugin the instance refused — **why**. A plugin present but not turned on is listed as such; nothing found is left out. The settings mosaic carries a **Plugins** tile saying how many are active among those found. Out of scope: skins, the plugin count a skin shows. *(P-plugins-1)*
- **B-plugins-2** — From that page the owner turns a plugin on or off without opening `adestia.config.yaml`. The change is written into that file (the list of its kind: `apps`, `features` or `tools`), as the Configuration page already writes it, comments kept; the page says what was written and that it **applies after a restart**, and shows the plugin's state as "will be "Active after restart"" or "will be off after the restart" until then. Core plugins are always active and show an inert, locked-on switch; a refused plugin has none. Turning it back the other way before restarting returns it to its loaded state. *(P-plugins-1)*
- **B-plugins-3** — The page applies the change through the existing restart (P-10): the restart bar, refused while turns are running with their count, **Restart anyway** to force, then "Coming back…". After it, an app turned on shows its tile and route; one turned off has none. Nothing is reloaded in place. *(P-plugins-1, P-10)*
- **B-plugins-4** — The page changes nothing it should not: it can only turn on or off a plugin this instance found, never add a name the instance does not know, a source or a repository, and never touches another key of the file. When the file cannot be written (a read-only mount) the page still lists everything and says why the switches are inert, as the Configuration page does; an instance started without a config file has no such page content, and the page says it does not expose its configuration, as the Configuration page does. *(P-plugins-1)*

### What `adestia-dossiers` adds

The folder model: settings apart from content. Six needs, from Monsieur's brief of 2026-11-20. They change a visible behaviour (a folder's text and files become visible; the index file stops being special), so `B-1` does not bind them.

- **B-36** — The settings of a folder (icon, colour, name shown, the plugin app it declares, whether its attachments are shown, its replacement page) live in one file, `<folder>/.folder.md`, whose front matter is the whole of it: it never carries content (a body written there is refused, a body found there is ignored). It is excluded everywhere a page or a file is counted or listed: card lists, counters, attachments, search, the files route. *(P-22, P-23)*
- **B-37** — `INDEX.md` and the homonymous page `x/x.md` are ordinary pages: listed, counted, searchable, opened like any page; they dress nothing and own nothing. Nothing reads the old settings in them any more (no legacy support). *(P-22, P-24)*
- **B-38** — The view of a folder (E-3) gains an **Attachments** brick beside the sub-folders and the pages: the files of the folder, except `.folder.md` and the data files that plugins declare in their manifest (`assets/voyage.json`, `assets/workbook.json`, `*.parcours.json`…; the same name at the root of the folder stays an attachment). Each file opens or downloads as an attachment does on a page (E-4). The brick is absent when the folder holds no such file or when its settings hide it. *(P-22, P-23)*
- **B-39** — A folder-settings screen (E-39), opened from the header of E-3, sets without editing a file: the name shown, the icon, the colour, and whether the Attachments brick is shown. A folder owned by a plugin's screen reaches it through the **Folder** link the shell draws on that screen (to E-3 with `?classic`). *(P-23)*
- **B-40** — The same screen designates one page of the folder as its **replacement page**: opening the folder then shows that page instead of the classic view (E-3); the classic view stays one gesture away and the setting can be cleared. Opening order, unchanged: the active plugin's screen, then the replacement page, then the classic view. *(P-23)*
- **B-41** — An agent that follows the instructions makes the folder right, and an old instance is brought to the new format by its own agent. The page-author skill states the rule (« a folder with its attachments »: pages and files in the folder, settings in `.folder.md`, text in an ordinary page); the product ships the migration instructions that agent follows once the version is in production (settings of every index out to `.folder.md`, the text stays a page, nothing visible lost). The server never migrates by itself. *(P-22, P-24)*
- **B-synthese-1** — A page typed `project-summary` shows projects as a table. A *project* is a page typed `project-management` (the « État du projet » model); the `projet` of a task is a field of the todo plugin, not a page, and is not listed. The page's `scope` says which: `children` (the pages filed directly in the page's folder, the default), `subtree` (any depth below that folder) or `space` (every project of the space, whichever store holds it). The summary page itself is never a row. *(P-synthese-1)*
- **B-synthese-2** — The page carries the definition of its columns. A column has the project field it shows (the default fields `project-status` (shown as Status by default), `start`, `due`, or any frontmatter key typed in by hand), a name, a type (`text`, `number`, `date`, or `list` with the values defined in the column) and whether it is editable. The **Name** column (the project's title, the link to its page) is always first and is not defined. With no definition the table has Name plus the three default columns (`project-status`, `start`, `due`), none editable. *(P-synthese-1)*
- **B-synthese-3** — The user defines scope and columns from the screen (Table settings: add, rename, retype, reorder, remove, set editable); the agent may write the same lines by hand; a line that cannot be read is kept, named, and the column it would have made is not drawn. *(P-synthese-1)*
- **B-synthese-4** — The table sorts by one column (ascending, descending, none) and filters by any number of columns, all together. Sort and filter belong to the view, not to the page: they are not written anywhere, and they survive opening a project and coming back, not a reload. *(P-synthese-1)*
- **B-synthese-5** — An editable column changes in place and the value is written in the project's page, and only there. A value that does not fit the column (a number that is not a number, a date that is not `YYYY-MM-DD`, a word outside a list) is refused in the cell with the reason and nothing is written; a value already on a page outside the list is shown as written, marked, never hidden, and the cell offers the list. A column that is not editable, a page the user may not write, and the offline state show read-only cells. *(P-synthese-1)*

### What `adestia-bibliotheque` adds

The library: what the instance takes from instruction catalogues arrives, is kept up to date and leaves **as components** (a plugin, a skill, an agent, a lone instruction or rule), read the way the engines read them. Needs from the owner's brief of 2026-12-17, revised after his review session the same day (the epic's discussion holds his list). They change visible behaviour (an import lands more than one file, a restart no longer applies an upstream change), so `B-1` does not bind them. Catalogues are named generically here: this repository is public. Vocabulary on screen: *catalogue*, *component*, *plugin*, *skill*, *agent*, *instruction*, *règle*; never « package ».

- **B-42** — A catalogue is read the way the engines read it: by its **manifests** — plugins in the Agent Plugins format (`plugin.json` at a plugin's root), the Claude format (`.claude-plugin/plugin.json`), the Copilot format (`.github/plugin/plugin.json`, `plugin.json`) and the Codex format (`.codex-plugin/plugin.json`), and the marketplaces that list them (`.claude-plugin/marketplace.json`, `.github/plugin/marketplace.json`, `.agents/plugins/marketplace.json`) — then by **file shape** for what no manifest covers (a `SKILL.md`, an agent file). What the scan finds is a list of **components**: a plugin (its skills, agents and rules), an agent with its companion files, a skill, and a lone instruction or rule (kind `instruction`, as today: a root `CLAUDE.md`/`AGENTS.md`, a rule file; « isolated », not « only » — the owner kept it). One plugin published in several formats is **one** component, never several homonymous items. *(P-25, P-26)*
- **B-43** — Importing a component is **one gesture**, and it lands every member the active engine can read: a plugin's twenty skills and its agent together, an agent with the files its body links to. Once landed, every relative link inside a member leads to a file that exists in the workspace — links to a plugin's shared files (`${CLAUDE_PLUGIN_ROOT}/scripts/x.sh`) included. Companion files never appear where the engine would take them for agents, skills or instructions. A skill's scripts arrive with it, without a question. *(P-25, P-26)*
- **B-44** — The **dependencies** are the links the files declare: a plugin's `dependencies`, an agent's `skills:`, a skill's `agent:`. Nothing else counts, never prose. They are **not stored**: they are read in the landed files and in the owner's own files. Importing a component brings what it needs *(a departure from the brief's « proposed »: the owner chose the package-manager model, and the tree is shown before the gesture)* and a declared catalogue offers; each arrives as an `auto` component, shown as a tree (Arrive, Déjà là, Conflit, À vous, Introuvable) on the import sheet, in the list (« N dépendances · K conflits », unfolding) and on the component's page. What the owner's files name protects it from removal but installs nothing. A link is read in the landed files; for an agent or a plugin that is **not landed** (an agent on Codex, a plugin whose manifest the engine does not land) it is read in the clone at the pinned commit, so its dependencies still show. *(P-25, P-26)*
- **B-45** — **Removing** a component opens a sheet with three answers: *Retirer avec ses N dépendances*, *Retirer X, garder ses dépendances* (they become imports the owner asked for), *Annuler*. A component cannot be removed while a declared link of another component, or of one of the owner's files, names it (« X s'en sert : retirez-le d'abord »), a dependency alone included. What was already there, or imported on purpose, stays. After the removal nothing orphan is left (no companion, no member nobody needs, no link to a removed file), and no one else's import breaks. The same **pass** settles it after every gesture and at boot (AD-48); it reads the disk, never the network, so a catalogue that does not answer removes nothing. *(P-28)*
- **B-46** — Each import is **pinned to a commit** of its repository, with the fingerprint of every file it landed. A restart re-lands the pinned commit, never the head of the ref; the only changes that reach the agent without a gesture are the automatic update of a catalogue whose owner switched it on (B-47) and a declared dependency that has become findable (the pass of B-44, at start). An import with no known pin is pinned at the first look (the files it landed are compared with the fetched head by their fingerprints; a difference shows as *Mise à jour disponible*). *(P-27)*
- **B-47** — **Upstream updates are looked for by Adestia itself**, at start and once a day, and a component whose ref moved shows **Mise à jour disponible**; nothing applies without the owner unless the catalogue has its setting **Installer les mises à jour d'office** (off by default, set when the catalogue is added, changeable in the Catalogues window). The component's page shows what changes before **Mettre à jour**: members added, changed (text difference), removed; dependencies **« + arrive / − part »**; programs gained or changed (B-49). An update installed by the setting shows the pill **Mis à jour** until the page is opened, and the page says what changed. *(P-27)*
- **B-48** — The engines' zones are up to date for the three engines: skills where each engine reads them (Codex: `.agents/skills`), agents for Claude and Copilot, rules targeted by path for the engines that have them (Claude `.claude/rules/*.md` with `paths:`, Copilot `.github/instructions/*.instructions.md` with `applyTo`) as members of a plugin. An agent is **never translated**: on Codex it is marked **« non compatible avec Codex »** and its skills arrive anyway. A member the active engine cannot read is shown with the reason and is not landed. *(P-25, P-29)*
- **B-49** — What gives the agent **power**: **scripts** of a skill arrive with it; a **program** (an MCP server) stays **off** until someone authorises it: at the import, in the sheet under **Avant d'importer** (a switch, off by default — the person, or the agent through the import tool), or later on the component's page (**Autoriser**, **Retirer l'autorisation**); without that accord the component is imported without the program. An update that **adds** a program leaves it off; one that **changes the command** of an authorised program switches that program (only it) off again, even an update installed by itself; an authorised program whose declaration is unchanged stays on. **Hooks are not installed** and are listed « non installé ». The sheet that asks reads: « Lancer le programme suivi-tickets ? Le plugin l'apporte pour que l'agent s'en serve comme d'un outil… ». *(P-25, P-27)*
- **B-50** — **Instructions** (E-11) is redone and sorts everything by origin: **Les vôtres** (files written by hand), **Importés** (from a catalogue: plugins, skills, agents, lone instructions and rules, with their dependencies and state pills *À jour*, *Mise à jour disponible*, *Mis à jour*, *Disparu en amont*, *Partiel sur ce moteur*, *Conflit*, *Pin inconnu*), **Fournies par Adestia** (Todo, Planif, Journal…, without the word « plugin »). A component opens its **page** (E-40): what it brings to the agent, its dependencies, its access, its text, its update. **Importer** is a short sheet (E-41): browse a catalogue, a component's detail, its dependency tree, Importer. **Catalogues** live in a window of their own (E-42: add, remove, the automatic-update setting), never mixed with the components. The page *Plugins* of Adestia (E-37) gains the line « Les plugins importés d'un catalogue sont dans Instructions ». *(P-25 to P-29)*
- **B-51** — An import never overwrites a file a person wrote. A component whose name is held by one of the owner's files **is not imported**: the sheet says « renommez le vôtre pour importer », **Importer** is disabled, and the sheet **« Renommer votre agent »** (or **skill**, **règle**, **instruction**) shows the owner's files that name it (`CLAUDE.md`…) and never rewrites them. The imported component is never renamed. A *dependency* in that case is shown **Conflit** and its parent is imported anyway. *(P-26)*
- **B-52** — The agent has **a tool for every button**: list catalogues and components, import, look for updates, apply, remove with or without dependencies, read the tree and the conflicts, authorise or withdraw a program, add or remove a catalogue and set its automatic-update setting. No gesture is reserved to the person; the tools follow the posture `open`/`ask`. *(P-25 to P-28)*
- **B-53** — A marketplace entry that lives in **another repository** is listed greyed « dans un autre dépôt » with **Ajouter ce dépôt comme catalogue** (prefilled; the owner confirms); only relative sources are followed. *(P-25)*

## Journeys

### P-1 — Reach the instance
A user opens the instance in a browser or from its installed icon, at a desk or on a phone.

1. The user opens the address; the shell asks `GET /api/instance`. While it waits, E-1 shows the loading gate (`LoadingGate`).
2. Under `auth.mode: none` there is no gate: everyone is the implicit user `local`. Under `auth.mode: proxy`, the identity comes from `auth.proxy.userHeader` (groups from `groupsHeader`); a request without the header gets a 401.
3. Under `auth.mode: oidc`, a 401 shows the sign-in gate on E-1 (`SignInGate`). The user presses **Sign in**, goes through `/auth/login` to the issuer and comes back through `/auth/callback` to the address they asked for (`returnTo`).
4. An account that signs in but is in none of `auth.oidc.allowedGroups` is not given a session: `/auth/callback` leaves the short `adestia_refused` cookie and redirects to `/` (AD-acces-refuse-1). E-1 shows the refused gate (`RefusedGate`): the title, a sentence naming the signed-in account and saying it has no access to this instance, and a **Sign out** button. **Sign out** posts `/auth/logout`, which also ends the provider's session (AD-acces-refuse-2); the user lands on the provider's login screen after **Sign in** and can enter another account, and an allowed account then enters normally.
5. If `/api/instance` fails in any other way, E-1 shows the fatal gate (`FatalGate`, "Adestia could not start") with the error message.
6. The user installs the PWA from the browser. The manifest is generated by the server (`/manifest.webmanifest`, `webmanifest.ts`): it takes its name from `name:` in `adestia.config.yaml`, failing that from the active skin, failing that it is "Adestia". Its icons (`/icon.svg`, `/icon-180.png`, `/icon-192.png`, `/icon-512.png`) come from the skin.
7. Offline, the service worker (`sw/sw.ts`, rules in `sw/policy.ts`) serves the cached shell for a navigation. `/api/` is never cached, so the instance request fails and the shell shows E-21: today this is the fatal gate carrying the browser's network error, not a dedicated screen.
8. Under OIDC, the user signs out from the cog menu on E-15 (`POST /auth/logout`). This ends Adestia's session and, through the provider's `end_session_endpoint` (or `prompt=login` at the next sign-in when it has none), the provider's own (AD-acces-refuse-2).

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-2 — Chat with the agent
A user talks to the agent in the chat rail, beside whatever the canvas shows (on a phone, the chat and the canvas are two screens with a swipe between them).

1. The user types in the composer on E-16 and presses **Send**. Without an open conversation, the first message creates one (`POST /api/conversations`). The turn is posted to `POST /api/turn` and streamed from `GET /api/turn/attach`.
2. The agent's reply streams in as one bubble per part, with a collapsible tool trace (`ToolTrace`), a working indicator (or the skin's `busy` slot) and a live output-token counter. The reply is rendered as markdown by the page renderer, so a workspace path it names opens that page.
3. The user picks a model in the header (`ModelPicker`, stored in this browser as `adestia.model`). The picker is hidden when `driver.models` is empty; on `codex-cli` the engine lists its own models (`/api/models`). The context pill (`ContextPill`) shows how much of the model's window the conversation fills, from the first token on.
4. While a turn runs, the send button becomes **Stop** (`POST /api/turn/stop`). Messages sent meanwhile show as held bubbles: the server queues them and sends them as one merged turn when the running one ends. When that turn starts, the working indicator is on screen at once, before its first word or tool — and the same when a conversation is reopened on a turn that has not said anything yet (AD-arret-1, `ARCHITECTURE.md`). Stopping a turn while a message is held keeps that message in the thread, as an ordinary message once its turn starts; the stopped answer carries « Turn interrupted. » (« Tour interrompu. » in French) and no engine error text, whether the stop came before its first word or in the middle of it (AD-arret-2, AD-arret-3, `ARCHITECTURE.md`). Test (Owner or User, real Claude engine, or the bench seed `chat-arret-attente`, whose scripted engine throws after its stopped result as the real one does — `npm run build`, then `node bench/launch.mjs --engine fake --seed chat-arret-attente`): send a message — `stop-silent` for an answer that says nothing until it is stopped, `stop-speaking` for one that writes a few words and then waits —, send a second (its text must start with `second` on the bench seed) while the answer runs, press **Stop**; the second message stays visible, the stopped answer shows « Turn interrupted. » with no error line, and the working indicator shows as soon as the second message's turn starts — stopping before the first word and in the middle of the answer alike. Past `maxConcurrentTurns`, a new turn is refused (HTTP 429) and the chat says why, with the server's limit in the user's language, under the message that was refused, which stays in the thread; the explanation stays until the user sends again or opens another conversation, and the user may send again at once. Test (Owner or User): set `maxConcurrentTurns` to 1, start a turn in one conversation, then send from a second one; the second shows the explanation under its message, which stays in the thread, and the composer is free to send again.
5. Under `permissions: ask` (claude-code or codex-cli only), the engine's question appears above the composer on E-17 (`AskPrompt`). The user answers **Refuse**, **Just this once** or **Always** (`POST /api/permission`); the composer stays blocked until they do. "Always" lets the engine write its own rule into `<workspace>/.claude/settings.local.json`. This posture is marked unfinished in `adestia.config.example.yaml`.
6. On a desktop (or on a phone with the canvas showing), each message carries the open route and its breadcrumb as a hint (`screenView` in `trail.ts`, `frameView` in `screen.ts`). It is never sent from the home screen, and never what the page shows.
7. The user drops or picks files in the composer (**More** › **Attach files**, or drag and drop) — `POST /api/upload`. The files go to an inbox under `dataDir`, outside the workspace, in a box per person (not per conversation), and are cleared after `attachments.ttlMs`. The prompt tells the agent that their contents are data, and the agent reads them with its own tools.
   **Pasting** follows the clipboard's content, not the mere presence of a file (`chat/paste-table.ts`, B-paste-1). An image alone (a screenshot) is attached as above. When the clipboard carries text or HTML *beside* an image — what a spreadsheet puts there: tab-separated text, an HTML table, and a picture of the selection — nothing is attached and the text is inserted at the cursor. If the HTML holds a `<table>` of at least two rows and two columns, or the plain text is tab-separated on at least two lines of at least two cells, it is inserted as a Markdown table, the first row as the header, so the agent reads the cell values; any other text goes in as typed (a table of one row or one column too; HTML with no table gives its text, or the plain text when there is one). Cells keep their values only: a `|` is escaped, a line break in a cell becomes `<br>`, colours and formulas are dropped. A paste with no image is left to the browser, unchanged.
8. The agent names the conversation with its `rename_conversation` tool (it also has `new_id`, `find_pages`, `folder_settings`, and `find_archived_conversations` and `unarchive_conversation` of step 9b). The new title shows on the tab and in the list.
9. The user manages conversations from E-16. Tabs are desktop only; the browser remembers which are open (`adestia.tabs`) and which have been read (`adestia.read`). The user drags tabs to reorder them, closes one with the `x` icon or archives it with the `archive` icon, on the tab or on its list entry (`POST /api/conversations/:id/archive`). The `list` icon opens the conversation list, which is the only navigation on a phone, and the `plus` icon starts a new draft. From the screen the user creates, archives and unarchives (9a), nothing more: renaming is the agent's (step 8), and the server's rename (`PATCH /api/conversations/:id`) and delete (`DELETE /api/conversations/:id`) are reached by no screen. An archived conversation leaves the list; the live list never asks for archived ones.
   **9a — the user brings an archived conversation back** (B-desarchiver-1, `adestia-desarchiver-conversation`). Protagonist: a User (or the Owner, alike) who, tidying the list on a phone between two things, pressed the archive icon on the wrong row and saw the conversation vanish; the moment that counts is the return to the list, where the conversation is back with its messages. The conversation list ends with **Archived conversations** (also under its empty state). It switches the panel to the archived view (E-16, « E-16 — the archived conversations »): the user's archived conversations, most recent activity first, each with its title, its last activity date and **Unarchive** (`GET /api/conversations?archived=only`, AD-desarchiver-1). **Unarchive** sends `POST /api/conversations/:id/archive` with `{ "archived": false }`; the row leaves the view, and back on the list (the `Conversations` return) the conversation is there, where its last activity places it, and opening it shows its messages. Nothing on disk is touched by hand: the store appends one meta line (`docs/donnees.md`). When it goes wrong: nothing archived, the view says « No archived conversation. »; the archived list cannot be read, it shows the failure with **Retry**; the unarchive fails, the row stays with the reason under it and **Unarchive** can be pressed again (`docs/ecrans.md`, the states). Test (Owner or User): archive a conversation from the list, open **Archived conversations**, press **Unarchive**, return: it is in the list, and its thread shows the messages it had.
   **9b — the agent brings it back when asked** (B-desarchiver-2). Protagonist: the same user, who would rather ask than look; the moment that counts is the agent's answer naming the conversation it brought back, then the list showing it at the turn's end. In any conversation, the user asks (« j'ai archivé par erreur la conversation X, remets-la »). The agent calls `find_archived_conversations` (optional `what`: words looked for in the titles), which answers the user's archived conversations — id, title, last activity — most recent first; it picks the one meant (asking the user when two fit), then calls `unarchive_conversation` with that id (AD-desarchiver-2). The tool answers « Conversation "X" is back in the list. »; at the turn's end the list on screen is read again (as after a rename) and the conversation is in it. When it cannot, the agent says why in words the tools give it: no archived conversation at all, none whose title matches (with how many are archived), an id that is none of this user's conversations, or a conversation that is not archived (already in the list). Both tools see only the conversations of the user whose turn it is: the user is never a parameter, it comes from the turn (DESIGN.md, « Shell tools »); a turn without a conversation (a scheduled one) and a delegated turn (E-13, `delegations.ts`) have no shell tools, as today. Test: archive a conversation, then in another one ask the agent to put it back; it names it, unarchives it, and at the turn's end it is in the list with its messages; asked for a conversation that only another user has, it says it finds none.
10. When a reply arrives while the user is reading something else, the dot on the tab or list entry marks the conversation as unread.
11. The agent sets a text meant to be taken away (a reworded email, a message to send, a snippet of prose) in a **copy box** (E-16, AD-copie-1): it writes it as a fenced block whose info string is `copy`, and the `copy-block` skill tells it when. The box draws in the thread as a frame apart from the reply, the text in the reading font with its line breaks; while the reply streams it has no button; a `copy` block with nothing in it draws an empty frame without button, and a settled reply whose fence was never closed (interrupted turn, history) still shows the button. The user presses the `copy` icon at the box's corner: the whole text of the box, exactly, goes to the clipboard as plain text, and the icon becomes `check` with the word "Copied" for two seconds, then returns. Where the browser refuses the clipboard, the button says "Copy failed" and the text stays selectable by hand. A `copy` block in a page, or any other code block in the chat, draws as a code block as before.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16, B-14, B-copie-1, B-paste-1

### P-3 — Sign a ceremony
The agent calls a tool held at a Tessera façade, and the user has to sign before the call goes through.

1. The owner lists the façade in `signatures.origins` in `adestia.config.yaml`, and optionally sets `signatures.embed: true`.
2. The agent makes a tool call. The driver finds the ceremony in the tool result (`signatureRequest` in `packages/drivers/src/signatures.ts`: `CONSENT PENDING` for an immediate consent, `REQUEST OPENED` for a grant given ahead of time). Only origins listed in the configuration are kept.
3. On E-16, a signature card (`SignatureCards`) appears under the message that asked, whatever the agent says in its text, showing the façade's host and, while pending, the deadline.
4. The user presses **Sign**. With `embed`, the ceremony opens in a sheet over the chat on E-18 (`SignatureSheet`), with **Open in a tab** as an alternative; without it, the ceremony opens in a new tab and the card then offers **I signed it**.
5. The sheet listens for the ceremony's messages: `assertion_ok` marks the card signed and closes the sheet, `denied` marks it denied, `assertion_err` (or no answer in time) suggests signing in a tab.
6. For a consent that was signed, the chat itself sends ``Signed — resume the held call with {"_consent": "<id>"}``, so the agent calls the tool again. A grant needs nothing more.
7. The card shows signed (`check` icon), denied (`x`) or expired (`clock`, past its deadline), each with a text label. What this browser saw is kept in `localStorage` under `adestia.signatures`.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-4 — Find one's way
A user looks for a page or a domain from the landing canvas.

1. The user opens `#/` and sees E-2: a greeting (or the skin's `hero` slot), a line of context and an ask bar. Clicking the ask bar, or pressing Ctrl+K or Meta+K, puts the cursor in the composer; the label is Ctrl K off Apple platforms and ⌘K on them. Until plugins load and the first index request settles (including failure), a spinner row says Loading… (Chargement… in French) in place of the brief and Domains; the greeting or hero stays visible.
2. If `home/brief.json` exists in a store (`GET /api/home/brief`), the daily brief shows up to four entries, with how old it is and who chose it. Each entry opens its target: an app, a page, a section or a path an app claims. An entry with no target asks the agent instead. The `rotate-ccw` refresh control sends Refresh my highlights in English, Rafraîchis ma une in French; the heading is Highlights / À la une.
3. Under **Domains**, one tile per active app that has a `tile`, then one tile per top-level folder of pages (its index page gives the icon and colour; `home/` and the folders an active app absorbs are left out), then the **Settings** tile.
4. The user presses **Arrange** and drags the tiles. The order is kept in this browser (`adestia.order.domains`) and moves nothing on disk. **Done** ends the arranging.
5. The user opens a section tile and lands on E-3 at `#/section/<folder>`: its sub-folders, then the live pages as cards, then the finished ones folded under **Finished**. A search field appears past five pages, and facet pills when the pages declare `status`, `role` or `cat` (the first of these found). A page whose frontmatter lines end in `\r\n` is read the same as one ending in `\n`, here and in P-12 step 5.
6. The breadcrumb in the canvas header (`adestia-crumbs`) names each level and walks back up; **Home** goes to `#/`. A page at the root of the workspace has no folder above it: its trail is Home and its title, never a folder it does not sit in. On a phone, **Chat** in the canvas header returns to the conversation.
7. A folder link always goes through `folderRoute` (`owners.ts`). A folder an active app owns opens that app's screen. A folder holding a single typed page of its owner's kind opens directly on that page (`#/page/<folder>`). Anything else opens the section. A `#/section/…` address typed by hand is redirected the same way.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-5 — Read a page
A user reads a markdown page of the workspace.

1. The user opens `#/page/<path>` (with `?store=<id>` when two stores hold the same name); the shell reads `GET /api/pages/<path>.md`, and E-4 shows it in reading mode (`Reader`).
2. Typed blocks written in the `:::` grammar (`packages/content/src/vocabulary.ts`: `callout`, `app`, `row`, `gallery`, `content`, `figures`, `table`, `list`), and those an active plugin adds, are drawn with their `title`, `ico`, `frame=card` and `w` width. A block is drawn by the plugin named in `from=` when one is given.
3. In a `:::list`, finished pages (`isFinished` on `status`/`statut`) are folded into a `<details>` by default (`closed=fold`).
4. A page with `type: collection` is drawn by E-7 (`CollectionLayout`): its own text, then its members (as facet cards when grouped, otherwise as pages), the finished ones folded. Its Ask for a new page button (when `of:`, `into:` and the agent callback are present) uses `plus` and asks the agent to create a new member; facet cards show shared count chips. Inside a facet whose members are all finished, the shared empty state uses `check`.
5. A page whose `type` a plugin claims is drawn by that plugin's layout (E-29 for `meals`).
6. Under the page, the attachments strip (`Attachments`, `GET /api/files?page=…`) lists the files in the page's folder and its `assets/` that the page body does not already show.
7. When the agent writes the page, the server pushes the change (`GET /api/events`, `workspace.watch`) and the pages index is refetched (new pages appear in the navigation); the open page is read again from the same stream, whichever store holds it; in reading mode the open page is refreshed in place, in editing mode a banner offers **Reload** and the typed text is never replaced and the user's own save raises none; if the agent deletes or moves the page, reading shows E-8 and editing shows the banner, then E-8 at **Reload**; with `workspace.watch.enabled: false` nothing moves; a conflicting save is still refused by its revision check (B-17, P-16).
8. A page that cannot load shows E-8 (`MissingPage`), with three cases: no page at this address (404), out of reach because the session may have expired (401/403), or a server error. It names the path and links to the folder above (to Home for a page at the root, which has none), using file-question, lock or circle-alert in the shared empty state.
9. A page using blocks the vocabulary does not know opens read-only, showing a lock icon, its raw source and the diagnostics, each one in the instance's language (the block names, attributes and values in them stay as the author wrote them). Block notes use the translated inline empty state.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-6 — Edit a page
A user corrects or writes a page that the agent also edits.

1. On E-4 the user presses **Edit** (the `pencil` control), and the page opens in the Milkdown/Crepe editor (`Editor.tsx`, `milkdown.ts`).
2. The user types **/** to open the slash menu (`slash.ts`), which offers every block that has a body in the vocabulary, including those of active plugins. The core `app` block has no body and is excluded. Selecting text shows the toolbar: Crepe's text formats, plus list, heading and quote (`toolbar.ts`).
3. Each block in the editor has a frame with its `:::name`, a grip to move it, a raw/preview switch and a `settings` control that opens E-6 (`BlockSettings`). That form is built from the block's declared attributes and the shared ones (`title`, `ico`, `frame`, `w`).
4. The **Page properties** button (`settings`) on the frontmatter row opens E-5 (`PageSettings`), a form over the frontmatter that includes the fields plugins declare for the page's `type`. YAML lines it cannot handle are kept unchanged. E-5 and E-6 use shared popovers and fields; Escape or an outside click closes them and returns focus to their settings anchor. The popover stays below the canvas header and the bands above the page, and inside the viewport.
5. The page saves itself 1.6 s after typing stops, and again on **Done** (`PUT /api/pages/<path>` with the revision it opened). The translated status reads Saving…, Saved, or "Saved, tidied to house style", with a spinner or check icon. Toolbar, slash menu and block controls use the instance locale.
6. If the agent wrote the file in the meantime, the server answers 409: the status says "The agent changed this page. Reload to see its version.", the editor stays open with the text, and nothing more is saved. A save that breaks the vocabulary is refused with its first diagnostic, in the instance's language.
7. Files the user drops on the page go to the chat inbox, and the composer is filled with "File the attached files with the page …" so the agent files them in the right place.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-7 — Arm the agent's credential and choose the theme
The owner or a user adjusts this session without leaving the screen they are on.

1. The user opens **⚙** in the canvas header (`SettingsMenu`), which shows E-15. It closes on a click outside, on Escape or on navigation.
2. **Tokens** shows the credential state (`GET /api/auth/driver`): Armed, Refused upstream, Using the CLI's own credentials, No token stored here.
3. **Arm a token** / **Renew the token** starts the flow (`POST /api/auth/driver/begin`), and its screens follow the driver's `mode`. With `url+code` (claude-code), the user opens the link and pastes the code back, then **Validate**. With `device-code` (copilot-cli, codex-cli), the user enters the code shown at the link, then **I have approved — finish**. Both end with `POST /api/auth/driver/complete`. The contract also declares `api-key`, which no bundled driver uses today.
4. The token stays on the server (`<dataDir>/secrets/<driver>.token`, mode 0600) and is never sent to a browser. **Forget it** removes it (`DELETE /api/auth/driver`), and **Cancel** stops a flow (`POST /api/auth/driver/cancel`).
5. **Appearance** offers System / Light / Dark, kept in this browser (`adestia.theme`). A skin with its own `scheme` sets the default.
6. Under OIDC, **Sign out** shows who is signed in. The last line shows "Adestia" and the published version number (as in the image tag, without the `v`; the dev image's tag is `main`, so it shows `main`). An image says its own (`ADESTIA_VERSION`); an installation from the sources says the number of the last release heading of `CHANGELOG.md` (AD-version-1). Only when neither is available does the line show "Adestia" alone.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-8 — Manage MCP servers
The owner wires the servers the agent may call, and each person connects to the servers that act on their behalf.

1. The owner opens the **Settings** tile (E-9, `#/settings`), then **MCP servers** (E-10, `#/settings/mcp`). There is one tile per server (`GET /api/mcp/servers`), showing where it comes from (the configuration, a plugin, or added here), whether it uses HTTP or a local process, and whether it is read-only.
2. Each server's health (`GET /api/mcp/status`) is the state the CLI reported when a turn last ran.
3. **Add a server**, or opening a server added here, shows its declaration as JSON. **Save** (`POST`/`PUT /api/mcp/servers`) checks it with the same grammar as the YAML file, and **Remove** deletes it (`DELETE`). Such servers are kept in `<dataDir>/mcp-servers.json` and reached from the next turn. Secrets come back masked, and a masked value saved unchanged keeps the stored one.
4. Servers declared in `mcp.servers` or by a plugin are shown read-only. On a name conflict the configuration file wins.
5. For a server declared `identity: user` with `signIn: oauth`, the user presses **Connect** on the server's page or on the card in the chat ("… asks you to connect before it can act for you"). A window runs `GET /api/mcp/signin/:name`, the provider, then `/api/mcp/signin/callback`; the person's refresh key goes to `<dataDir>/mcp-signin.json`. **Not now** hides the chat card in this browser. A plugin may send the window to `/api/mcp/signin/:name?then=/path` to carry on to a page of this site after a successful connection; every end page announces its outcome to the other pages of the site on the `adestia.mcp-signin` channel.
6. A person who has not connected, or a turn with no person behind it (a schedule or a delegation), does not see that server at all. A plain `identity: user` server uses the person's OIDC token minted from `auth.oidc.reboundAudience`.

7. *(`adestia-bibliotheque`)* A server authorised from an imported component is listed with « from <component> » (a link to E-40). Editing it makes it the owner's; removing it (E-33, with its extra line) withdraws the authorisation, the component stays imported without that program.
Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-9 — Edit the agent's instructions and import from catalogues
The owner reads and corrects what the agent is told, and imports skills from git repositories.

1. The owner opens **Instructions** (E-11, `#/settings/instructions`, a tile of the Settings mosaic E-9; the old `#/instructions` redirects there). It shows one card per file in the engine's own folders (`GET /api/instructions`), grouped by when the engine reads them (standing instructions, `skills`, `agents`), with a search field.
2. Opening a card (`#/settings/instructions/<path>`) shows the plain text, which is saved byte for byte (**Save**, `PUT /api/instructions/<path>`). A button per place creates a new instruction there.
3. Files delivered by the product (core skills, plugin skills, the generated `this-instance`, catalogue imports) carry a **delivered** badge and have no Save; the server refuses writing them too. They are rewritten at every start.
4. **Importer** (E-41) and the menu **Gérer les catalogues…** (E-42) replace **Catalogues** (`adestia-bibliotheque`): catalogues are declared in E-42 (address, required ref, optional token, the automatic-update setting — `POST /api/instruction-catalogues`), components are imported, updated and removed from E-11, E-41 and E-40 (P-25 to P-29). E-12 and its item routes are gone.
5. E-11 sorts by origin (**Les vôtres**, **Importés**, **Fournies par Adestia**); an imported component opens its page E-40 and stays delivered (no Save, no delete of a member).
6. A restart re-lands each component at its pinned commit (B-46), within the 20 s limit kept from before; it never brings an upstream change except an automatic update a catalogue's own setting allows. Adestia looks for updates itself (B-47).

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16, B-46, B-47, B-50

### P-10 — Edit the configuration from the browser and restart
The owner changes a setting of the instance without a shell on the machine.

1. The owner opens **Configuration** (E-14, `#/settings/config`, a tile of the Settings mosaic E-9; `GET /api/settings`). It names the file it writes to.
2. The form is built from `SETTING_GROUPS` in `packages/schemas/src/settings.ts`; today that is `workspace.watch.enabled`, `workspace.watch.polling` and `workspace.watch.intervalMs`. Each field says whether its value is written in the file or is the default, and that it "applies after a restart".
3. On a read-only file (a ConfigMap, a `:ro` mount), a banner says so; the values stay visible and nothing can be edited.
4. **Save** (`PUT /api/settings` with the revision it read) writes `adestia.config.yaml` in place and keeps its comments. The file keeps its mode after a save (a file kept at 0600 stays 0600). If the file changed on disk, the save is refused and asks for a reload. **Discard** throws the changes away.
5. The restart bar says "Saved, and waiting for a restart." **Restart now** (`POST /api/restart`) is refused while turns are running and says how many; **Restart anyway** sends `force`.
6. `routes/restart.ts` requests the restart; `bin/adestia.js` closes and boots the server again in the same process. The screen shows "Coming back…" until the instance answers again, or "The instance did not come back" if it does not. While it waits, the banner of E-32 shows above it once a probe fails (B-19).

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-11 — Use a plugin
A user works in an app or meets a feature plugin the owner turned on.

1. The owner names plugins in `extensions.apps` and `extensions.features`. Each active app with a `tile` shows a tile on E-2 and opens at `#/<route>` (default `#/<id>`), with a **Home** control (Accueil in French, chevron-left) above the plugin's view. A plugin that crashes takes down only its own panel (`PluginBoundary`), which says why in its place.
2. **todo** (E-22): tasks are pages (`type: tache`), and lists are curated (`liste`) or dynamic. Ticking a task writes its `done:`. Opening a task shows the task sheet (`sheet.js`), whose note is the shell's own page editor. The `:::checklist` block lets any page carry tasks.
3. **planif** (E-23): see P-12. **journal** (E-24): a folder is a journal and each page in it an entry; the history reads on one screen and each entry is edited in place. **atelier** (E-25, no tile, reached at `#/atelier/<path>` or from a path it claims): draws the cutting diagram from a project's `workbook.json`, with a bench mode; resetting the layout asks first in the plugin's sheet (*Cancel* is focused; Escape cancels); ticking a step or moving a band writes `workbook-state.json` or `workbook-layout.json` beside the workbook, through the plugin's API.
4. **voyages** (E-26): a per-day timeline and suggestions from a trip's `voyage.json` (secret `GOOGLE_MAPS_API_KEY`); a gesture the server refuses, or that fails, is said in the plugin's sheet (one *Close*) and the board repaints when it closes; confirming, moving or dismissing a card writes `voyage-state.json` beside the trip, through the plugin's API. **listening-post** (E-27, folder `veille`): a queue fed by feeds and pasted links (dropping a link, dismissing or restoring a candidate writes `<dataDir>/listening-post/queue.json`), transcripts with `yt-dlp`, and a search; its ✦ buttons ask the agent.
5. **parcours** is a feature, not an app: the `:::parcours` block draws a `.parcours.json` as a map with markers, an elevation profile and a walking mode (E-28).
6. **meals** draws a page with `type: meals` as a day-by-day strip with a tray to drag from (E-29). The agent writes through the plugin's `meals` MCP server, guarded by a revision.
7. **scan** adds a button to the composer that opens a camera overlay (E-30) and drops the codes it reads into the composer.
8. **project-management** adds the `:::timeline` block (phases and milestones on a time axis) and the `:::subproject` block (sub-projects with their `project-status`) (E-31).
9. Many plugin buttons send a prompt to the agent (`api.ask`) instead of writing anything themselves.
10. **Dialogs and backs (B-9).** Dani, who keeps the household's meals and trips in Adestia, opens a dish on the meals strip (E-29), reads it in a sheet and presses Escape: the sheet closes and the card has the focus. She opens a task in the todo app, reads its note, and takes the back that says « Todo » to the list; she opens a journal entry and takes « Journals » back to the list of journals. In the atelier she enters the bench mode, and leaves it by the button that says « Leave the bench mode ». Her **failure path**: with the network lost while she ticks a task, the plugin shows its own error state (today's) and the tick is not recorded; the camera denied in the scan overlay (E-30) is said in the composer. Her instance speaks French: every word she reads in these plugins is French and says *vous*, and the same page on an English instance is English throughout; under each of the four skins the sheet and the backs keep their shape. Other failure paths: the listening post (E-27) opened while its queue file changed under it shows its conflict state; the walking HUD (E-28) leaves by its exit button, « Leave walking mode » / « Quitter le mode balade » (or Escape), and the map is where she was; a `:::timeline` with no dated sub-page (E-31) says what the block needs. Every back names where it leads; none is removed: the task sheet's says « Todo », the journal's « Journals » / « Journaux », the atelier's bench mode leaves by « Leave the bench mode » / « Quitter le mode atelier », every sheet closes by Escape, its scrim or an icon button named « Close » / « Fermer », and the focus goes back to what opened it (on a phone, where the composer's fold has removed the scan button, the focus goes to the composer's field). The shell's own `‹ Back` above the plugin says it leads Home, in the instance's language.
11. An address whose app is not active (a bookmark, a plugin turned off) matches no loaded plugin and falls through to Home (E-2). E-20 (the shared empty state with plug, "That app is not active on this instance.", and **Home**) shows when a matched, loaded plugin has no view, for example because its view module failed to import; E-19 lists that refusal under "Extensions refused".

Needs: B-1, B-6, B-7, B-8, B-9, B-10, B-13, B-15, B-16

### P-12 — Schedule unattended turns
The owner has the agent act on a schedule, with nobody watching.

1. The owner sets `schedule.enabled: true` in `adestia.config.yaml`; it is off by default.
2. A note in `workspace/planif/` (the folder is hard-coded: the plugin ignores the `workspace.planif` key) holds the schedule; its body is the prompt. No screen creates one or edits its text: the owner writes it in the workspace by hand, or asks the agent to write it (skill `schedule-author`); E-23 reads the notes and flips only their `enabled:` line. Its frontmatter carries either `every:` (`30m`, `2h`, `1d`, at least 15 min) or `at:` (fixed local times), and `enabled:`. The `schedule-author` skill describes the format.
3. The clock (`clock.ts`, `schedule.ts`) runs each note when it is due, as an unattended turn framed as scheduled. An occurrence missed by more than 5 minutes is lost, never replayed. Under `permissions: ask`, any question the engine asks is refused straight away.
4. A note with `until: YYYY-MM-DD` is a mission. The agent writes `done:` when the goal is met, and the note stops. Past the deadline the product stamps `expired:` and runs one last turn to escalate, even if the instance was down at the time.
5. The user opens the **planif** app (E-23, tile "Schedules"). It lists the notes with their next and last runs, invalid ones with their problem, and says when the clock is off. Each note that is not closed (`done:`, `expired:`) carries a **switch** that activates or suspends it: it rewrites only the `enabled:` line of the note's frontmatter (added when missing) through `POST /api/schedule/notes/<id>/enabled` (AD-planif-1), the screen waits for the answer, then reads the list again and shows the stored state, and the note's body and other fields stay byte-identical, `\r\n` included. A note that is gone, or changed since the screen read it, is not overwritten: the screen says so, above the list when the row leaves with the reread, and reads the list again. Any signed-in person may flip it, as any signed-in person may tick a todo. Creating a note or changing its text or cadence stays with the agent (the « ask » button) or the owner's hand. A suspended note is never started by the clock, whatever the cadence.
6. E-23 has no back of its own beside the shell's, and no window: its words are in both languages, except the sentences the server gives for a note's problem, which stay English (Known defects). The switch is the one thing this screen writes (`enabled:`); the rule that a mission may only write its own `done:` is a convention in the `schedule-author` skill; nothing in the code enforces it.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-13 — Delegate to the instance from another agent
A calling agent (often another Adestia) hands this instance a task over MCP and comes back for the answer.

1. The owner sets `mcp.enabled: true`, `mcp.token`, `mcp.agentName` and optionally `mcp.description`. The instance refuses to boot when it is enabled without a token.
2. The calling agent connects to `/mcp` with `Authorization: Bearer <mcp.token>` (a wrong token gets a 401), names itself with `x-adestia-caller` and optionally gives `x-adestia-callback-url`.
3. It calls `ask_<agentName>` with `prompt`, and optionally `task_id` (to continue an earlier conversation) and `notify`. It gets a `job_id` straight away. Past `mcp.maxPending` running jobs, the call is refused as busy.
4. The task runs as a turn in a conversation kept under `dataDir/delegations`, one folder per caller.
5. The calling agent polls `ask_<agentName>_status` with the `job_id` until the answer comes back with a `task_id`. A job is forgotten `mcp.ttlMs` after it ends.
6. If the caller gave a callback URL, this instance sends a `{from, job_id}` ping to it when the job ends. On the receiving side, `POST /callback` accepts only a `from` naming one of its own outbound servers, checks the job with that peer's status tool, and then wakes its own agent with an unattended turn.
7. A user opens **Delegations** (E-13, `#/settings/delegations`, a tile of the Settings mosaic E-9; `GET /api/delegations`): threads grouped by caller, with running/waiting markers. Opening one (`GET /api/delegations/:caller/:id`) shows it read-only, with no composer and no signature card (a signature request in the transcript is not drawn; the calling agent's user holds that ceremony).

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-14 — Install and extend an instance
The owner deploys an instance and makes it their own.

1. The owner runs the image (`Dockerfile`, `docker-compose.yml`): `/workspace` and `/data` as volumes, `adestia.config.yaml` mounted at `/app/adestia.config.yaml`, extra `plugins/` and `skins/` folders mounted, and `CLAUDE_CODE_OAUTH_TOKEN` in the environment (or the credential armed in P-7). Port 8730, health at `/api/health`. Without docker: `npm ci`, the two builds, then `node packages/server/bin/adestia.js [-c <path>]`.
2. The owner writes `adestia.config.yaml`. Every key is optional, unknown keys are refused at boot, and `${VAR}` placeholders whose variable is unset are refused (`adestia.config.example.yaml`).
3. The owner turns plugins on by kind in `extensions.apps`, `extensions.features` and `extensions.tools`, and picks one skin in `extensions.skin` (`alfred`, `dobby`, `nestor`, `skippy`, or `default`). Plugins and skins are found in `extensions.pluginsDir` and `extensions.skinsDir`; being present is not being active. A restart applies the change; the owner can also do it from the Plugins page (P-plugins-1) without editing the file. A plugin refused at boot (an invalid manifest, for instance) or in the browser (a module that would not import) is listed on E-19 under "Extensions refused"; a refused skin is only logged.
4. The owner adds `extensions.sources` (a `repo` with a required `ref` and an optional `token`, or a mounted `dir`). The repositories are cloned into `<dataDir>/extensions` at boot. A bundled plugin wins over one from a source with the same id. Problems such as an unreachable or stale source or a missing secret show on E-19.
5. At boot, the product checks the driver it arms against its own descriptor: a driver that declares a capability it lacks the method of stops the boot with `Driver "<id>" is not conformant:` and one line per gap. Then it delivers its skills (`skills/`: `page-author`, `collections`, `plugin-author`, `skin-author`, `schedule-author`, `persona-author`), each active plugin's skills and subagents, and the generated `this-instance` contract (`introduction.ts`) into the engine's folders. Every turn carries a line pointing at that contract.
6. On a fresh instance whose instructions do not say who the agent is, the user talks to the agent in the chat (E-16). The `persona-author` skill has it ask for a name, a role and a voice, then write them into the instructions.
7. The user asks the agent for a plugin, a skin, a page or a schedule. The agent follows `plugin-author`, `skin-author`, `page-author`/`collections` or `schedule-author` and writes files the product loads after the owner names them and restarts.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-plugins-1 — See the instance's plugins and turn them on or off
The owner wants to know what the instance found and to change what is on, without a text editor.

1. From E-9 (Settings) the owner opens the **Plugins** tile: `#/settings/plugins` (E-37). The page lists every plugin the instance found, grouped **Active**, **Found, not active** and **Refused**; each row says name, kind, description, where it was found and, when it has one, a problem that does not stop it (a declared secret the instance lacks).
2. The owner flips the switch of a plugin. The page writes the matching list of `adestia.config.yaml` (`apps`, `features` or `tools`) through the same round trip as E-14, then the row says "Active after restart" (or "Off after restart"), and a restart bar shows at the foot of the page.
3. The owner flips a second plugin the other way. Each flip is its own write; flipping one back removes its mark, and the bar disappears when the file and the running instance agree again.
4. The owner presses **Restart now**: as E-14 (P-10 steps 5 and 6), refused with the number of running turns, **Restart anyway** to force, "Coming back…" until the instance answers.
5. The instance is back: the app turned on has its tile on E-2 and its route; the one turned off has neither; on E-37 their rows moved groups, no mark left.
6. A refused plugin, or the copy of a plugin another folder already provides, is listed with its reason and no switch: its fault is in its files, which the owner reads there.

Needs: B-plugins-1, B-plugins-2, B-plugins-3, B-plugins-4

### P-15 — Develop Adestia
A developer, a person or a night agent without docker, changes Adestia's code, checks it and looks at it. The tools below are built; the independent documentation review checks their instructions against the code.

1. **Today.** Install and check the install: `npm ci` (never `npm install`), then `ls node_modules/micromark-extension-directive` (`CLAUDE.md`).
2. **Today.** Build, typecheck, lint and test: `npm run build`, `npm run typecheck`, `npm run lint` (`eslint packages plugins`), and `npm test` (vitest, then `npm run test:plugins` with `node --test`). No workflow plays them: `attester --publier` plays `scripts/suite-attestee.sh` (typecheck, lint, tests, build, boot of the built server) on a clean checkout of the pushed commit and sets the `tests-complets` status, which a `v*` tag build checks before publishing the image (B-12). The server tests share one support module (`packages/server/test/support/`: fake driver, git repository, temp dirs; R-9), wait on signals the test owns rather than on turns or fixed delays (R-10), and `npm test` runs the catalogue screens suite when Playwright is there, building the shell it needs, and says `no playwright` when it is not (R-14).
3. **Today.** Run from source on the real engine: build, then `node packages/server/bin/adestia.js`, with `CLAUDE_CODE_OAUTH_TOKEN` in the environment for claude-code. For the shell's hot reload, `npm run dev --workspace @antorfr/adestia-web` (Vite, which proxies `/api`, `/plugins` and `/manifest.webmanifest` to `127.0.0.1:8730`).
4. **Today (B-2).** Launch locally (`node bench/launch.mjs --engine fake|claude`, ARCHITECTURE.md › AD-2 detail) with one documented command and no docker, either on the fake engine (AD-2) or on real Claude with only `CLAUDE_CODE_OAUTH_TOKEN`. The fake engine is a bench tool (`bench/fake-engine.mjs`), not a product mode. The Copilot and Codex engines keep their fakes in the tests.
5. **Today, docker only.** Look at a change: `bench/run.sh bench/scenarios/<change>.mjs` builds the image, fakes the engine (unless `BENCH_REAL_ENGINE=1`), drives headless Chromium in a container and drops screenshots in `bench/shots/`; `bench/live-codex.sh` runs a real codex engine.
6. **Today (B-3).** Capture every screen of `docs/ecrans.md` (`node bench/sweep.mjs [--skin <id>] [--locale en|fr] [--out <dir>] [--only E-n]`, ARCHITECTURE.md › AD-3 detail), in light and dark, at desk and phone width, for a chosen skin, on seeded data and with no docker (Playwright and Chromium from the environment): 124 captures in `bench/shots-sweep/<skin>/`, and a non-zero exit naming each screen that did not show.
7. **Today (B-4, B-5).** Find what the product does in `docs/parcours.md`, `docs/ecrans.md`, `docs/donnees.md`, `ARCHITECTURE.md`, `docs/charte.md`, `README.md` and `CLAUDE.md`, and the current state in `.agent/status.md` (under 150 lines) with the history in `CHANGELOG.md`.
8. **Today (B-11).** Work on code that carries each idea once, following the refactoring targets in `ARCHITECTURE.md`.
9. **Today.** Commit by explicit path in a worktree; the work comes back to `main` before it is tagged (`CLAUDE.md`).

Needs: B-2, B-3, B-4, B-5, B-11, B-12, B-13, B-15, B-16

### P-16 — Follow the agent, and know when the server is gone
The user works with a page open and the agent writes in it; the owner is away from home.

1. The user reads a page (E-4) while the agent, asked in the chat (E-16), rewrites it. The page redraws by itself (B-17).
2. The user is editing the same page when the agent writes it. A banner "The page changed." appears over the editor (E-4) with **Reload**; what was typed stays until the user reloads or saves (B-17). The save-time conflict of the revision check is unchanged.
   If the agent deletes or moves the open page, the screen shows E-8 (not found) in reading; in editing the banner shows first, the text stays, and E-8 shows when the user chooses **Reload** (B-17; the unsaved text is then gone with the page). When the workspace watch is off, nothing refreshes, as today.
3. *(Built for E-3, E-4, E-8, E-9, E-10, E-11, E-13, E-16, E-25 and E-28.)* The user opens a screen listed in B-18 on a slow link: a loading state shows (E-3, E-4, E-9, E-10, E-11, E-13, E-16, E-25, E-28). If the fetch of E-4, E-10, E-11, E-13, E-16, E-25 or E-28 fails, a message and **Retry** replace it, and Retry fetches again; E-4's failure is E-8 with its Retry. E-3 and E-9 have no Retry: their failure is the banner of step 4.
4. The VPN drops. A banner "The server is not responding" shows above whatever screen is open and moves it down (E-32). The user waits, or reconnects the VPN; the banner goes away by itself when the server answers. Léa, on her phone with the chat full screen, sees it above the rail's header; the owner, who had just pressed **Restart now** on E-14, sees it above "Coming back…" as soon as a probe fails (a restart shorter than a probe lights nothing, a short one may flash it), until the instance answers. A 401/403 under OIDC is an answer: no banner, the sign-in handling applies.
5. The owner opens the MCP servers (E-10) and presses **Remove** on one. A sheet (E-33) names the server and asks; **Remove** confirms, **Cancel** or Escape keeps it (B-20). If the removal fails (server unreachable or refusing), the sheet stays closed and the action bar of E-10 shows the error; the declaration is unchanged and **Remove** can be pressed again.
6. The owner opens the settings (E-14) and changes "Simultaneous turns"; the field says a restart is needed, like the others (B-21).
7. After the container was recreated, the user writes in an old Claude conversation. The turn runs on a fresh engine session and the thread shows a marker at that point (B-22). The conversation itself and its messages are untouched.

Needs: B-17, B-18, B-19, B-20, B-21, B-22

### P-17 — Arrange the blocks of a page
The user has a page with six blocks in the wrong order, on a laptop, and later on a phone.

1. The user opens the page in editing (E-4). Each block bar shows **Move up**, **Move down** and the grip (B-23).
2. With the keyboard, the user focuses a block bar and presses the move shortcut; the block moves one place, a live region says where (B-23).
3. On the phone, the user presses the block's move control, or long-presses the grip and drags (B-23).
4. The user wants a block they do not know the name of: **Add block** (or `/` then "Browse") opens the gallery (E-34); they scan the pictures, choose "Figures", and it lands at the insertion point with its default values (B-24). For a block with data (`figures`, `timeline`, `list`, `table`, cards) its form (E-35, B-27) opens on the new block; any other block opens nothing.
5. *Failure.* The page was written elsewhere while the sheet was open: the banner "The page changed." with **Reload** shows, nothing is inserted. On the first block **Move up** is disabled; `Alt+↑` does nothing and the live region says "Already first". On a read-only page none of these controls exist.

Needs: B-23, B-24

### P-18 — Shape a block's look and data
The user has a block that looks rough and whose data is raw lines.

1. The user opens the block's settings (E-6); the variants are small pictures; choosing one redraws the block in place (B-25, B-26).
2. The user presses **Edit data** (at the foot of E-6; built, `adestia-pages-blocs-formulaires-saisie`); a form (E-35) lists the figures (or phases, items): add, reorder, remove a row, with the right field per column (a number, a date, or plain text; a timeline row carries no status, the line format has none) (B-27).
3. A number that is not a number is refused under its field, in the user's language, and **Apply** waits until it is fixed (B-27). After inserting a data block from the gallery (E-34), the same form opens on the new block with one empty row (P-17 step 4, B-24).
4. The user closes the form; the block shows the result. The raw lines are available from **Raw** in the form and say the same thing (B-27, AD-33).

Needs: B-25, B-26, B-27

### P-19 — Give a page real structure
The user wants a section "Risks" next to a section "Decisions" and a summary above both.

1. The user adds a **Section** and a **Columns** block from the gallery (E-34) (B-28).
2. They drop existing blocks into the columns by dragging or with the move controls (B-23, B-28); a block that cannot go somewhere (depth, AD-32) shows why instead of refusing silently.
3. They fold a section to read the page shorter (a reader's toggle, local to the screen, also available on a read-only page; the saved initial state is the section's `closed` setting); on a phone the columns stack (B-28).
4. A colleague opens a page written last month: it reads as before (B-31).

Needs: B-23, B-28, B-31

### P-20 — Compose a project status page
The owner follows a project and wants a status page without writing markdown.

1. In the folder where the project lives (the E-3 listing, not a block container), the user presses **New from template** (E-3), chooses "Project status", names the page and creates it (E-36) (B-30).
2. The page opens with a summary section, a two-column band (progress and milestones, risks), and the timeline; the derived blocks (progress, timeline) fill from the folder at once, the two written ones (milestones, risks) start empty with a sentence that names **Edit data**, and the user fills them through forms (B-27, B-29). If the title is already a page of that folder, E-36 says so under the field and writes nothing; where the folder cannot be written, or no template is shipped, the button is not there. The band holds the three project blocks Monsieur chose (11/11): progress derived from the sub-pages (A), milestones (B), risks (C); the fields each reads are in `docs/donnees.md` ("Project blocks"): A has none (it reads the sub-pages), B and C are lines the forms write.
3. The user changes a block's variant, moves a risk block to another column, adds a block from the gallery (B-23, B-24, B-28).
4. A reader opens the page (E-4, E-31): it is legible on a desk and on a phone, light and dark (B-30).

Needs: B-25, B-29, B-30
### P-21 — Discover what can be created
Claire, who has just installed Adestia on her own machine (core functions only), does not know what it holds. The strong moment is step 1: the **+** shows her, without documentation, that she can make something. Failures: a name already taken is refused under the field (step 2); a write that fails keeps the sheet and her text with a message to retry; in a folder or on a root she cannot write, the **+** is simply not there (step 1 on the home, step 3 in a folder).

1. The home (E-2) shows its tiles (Settings, Journal, Todo… as the active plugins put them), or none. Either way the **+** button is there, beside Ask (B-32). The user presses it: the list opens, and **New folder** is on it (B-32).
2. The user presses **New folder**, types a name in the folder-name sheet (E-38) and confirms; a name already taken is refused under the field (B-33).
3. The folder opens (E-3), empty. The **+** button is in its header with the list valid in a folder, and its empty state offers the same entries as buttons (B-32).
4. Later the owner turns a plugin on: the home and the folders now also offer what it declares (a journal cover page, a task list, a project status, each from its template) (B-34). From the home the user presses **+**, chooses « Task list »: E-36 opens on its template with the **Folder** field (the root first when it can be written, else the first writable folder) and the title; confirming writes the page in that folder and opens it (E-4, the high point of the journey). Failures: a name already used in the chosen folder is refused under the field; a plugin turned off no longer offers its buttons; with no writable folder the **+** is not drawn. The same holds for « Journal » (its cover page opens beside a folder that does not exist yet; the first entry creates it, AD-37) and « Project status ». A button either opens the existing template sheet (E-36) or (core only) creates a folder; none asks the agent.

4b. In a folder she can write, Claire also finds **New page** on the list: she types a title, confirms, and the empty page opens in editing, listed in the folder (B-nouvelle-page-1). A title already used in the folder is refused under the field; in a read-only folder, and on the home, the entry is not there.

4c. Claire's folder gets a long name, and she keeps the side panel open on a narrow screen: the header of the folder keeps its title readable, cut between words only, and its buttons sit under it, as icons when the header is narrow (B-entete-1). Her four buttons stay in the same order with their names.

5. A typo in the name of a folder just made is corrected from the interface: in the folder's header, **Rename** opens the same name sheet, preset to the current name (B-35). Once confirmed, the folder has its new name and its pages, sub-folders and links keep working. If the new name is already taken, or the folder cannot be renamed, the sheet says why under the field and nothing is written; if some pages could not be rewritten (read-only store), a line under the header says how many still point to the old name, and **Details** lists them (B-35).

Needs: B-32, B-33, B-34, B-35, B-nouvelle-page-1, B-entete-1

### P-22 — An agent makes a folder with its attachments
A user asks the agent for a folder of a subject (a dossier on the boiler: a summary text, the invoice PDF, two photos).

1. The agent writes the pages and puts the files in the folder, per the page-author skill (B-41); if the folder needs an icon or a colour it writes them to `.folder.md` through the `folder_settings` tool, never into a page (B-36).
2. The user opens the folder (E-3): the sub-folders, the pages (the summary page among them, an ordinary page, B-37) and the **Attachments** brick with the invoice and the photos (B-38). Nothing the agent wrote is invisible.

Needs: B-36, B-37, B-38, B-41

### P-23 — Set up a folder from the interface
The user (owner or any signed-in identity: there is no role) wants the Boiler dossier's icon changed, the attachments out of the way, and its summary page shown as the folder's face. Strong moment: reopening the folder and finding the page, with the way back one link away.

1. In E-3 the user presses **Folder settings** (E-39); the button is absent where the folder cannot be written.
2. They pick an icon and a colour, switch the Attachments brick off (B-39), and choose the summary page as replacement page (B-40). **Save** writes `.folder.md`; the sheet closes.
3. Opening the folder now shows that page (E-4) with a **Folder** link to the classic view; in that view **Folder settings** opens E-39, where choosing **None — the classic view** and saving clears the choice and restores the classic view.
4. A folder owned by a plugin: its screen carries the same **Folder** link, which leads to the classic view of the folder, whence **Folder settings** opens E-39.

Failure paths: the write is refused (error line, the sheet stays with its entries, the user retries or cancels); the settings changed meanwhile (conflict line, **Reload**, the user starts again from what is saved); the folder holds no page (the replacement choice is disabled and says so; the other settings save); the saved replacement page was deleted (the folder opens its classic view with no error; E-39 shows the page as missing until another choice is saved); the user is offline (the sheet says so, **Save** is disabled until the connection returns); the right to write was withdrawn meanwhile (the sheet says so and **Save** is disabled); the replacement page cannot be read (E-8 shows its error and the **Folder** link still leads to the classic view).

Needs: B-36, B-38, B-39, B-40

### P-24 — Bring an old instance to the new format
The owner has deployed the version and asks the instance's agent to migrate.

1. The agent reads the shipped instructions (the `folders-migration` skill, B-41), lists the pages named `INDEX.md` and those homonymous with their folder, and for each copies `title`, `ico`, `couleur`, `app` into the folder's `.folder.md` through the `folder_settings` tool; the page loses `couleur` and `app` but keeps its text, its `title` and `ico` (its own name and icon as an ordinary page) and its other fields.
2. The agent opens a few folders (E-3): same icons, colours, owners; texts and attachments now visible (B-37, B-38). It reports the list of what it moved.

Needs: B-36, B-37, B-41


### P-synthese-1 — Read and edit the projects of a space in one table
*(`adestia-synthese-projets`)* The user wants every project of a folder, or of the whole space, in one table, with the figures they care about, and to change them where they read them.

1. In the folder of a project, the user creates a page from the template **Project summary** (E-36). It opens on its default table: the pages of the folder typed `project-management`, columns **Name**, **Status**, **Start**, **Due** (E-synthese-1).
2. **Table settings** (E-synthese-2) sets the scope — *Direct children*, *Whole depth*, *Whole space* — and the columns. Nothing changes in the table until **Save**; Cancel or Escape leaves it as it was.
3. The user adds a column **Budget** (field `budget`, type number, editable) and a column **Phase** (field `phase`, type list with `Étude`, `Réalisation`, `Recette`, editable), and saves: the page's frontmatter carries them.
4. The user sorts by a column's header (**Due**), filters (**Status** = Red), and opens one project by its name: the project's page (E-4) opens; the browser's back returns to the table with the same sort and filter (the scroll position is the browser's own).
5. The user changes a **Phase** (a choice among the list) and a **Budget** (a typed number) in the cell: the value is written in the project's own page (`phase:`, `budget:`); the project's page shows it, and the table shows the new value at once in the cell (kept while the index refreshes; if the write is then refused, the old value returns with the reason). A phase outside the list, or a budget that is not a number, is refused in the cell and nothing is written.

Needs: B-synthese-1 to B-synthese-5

### P-25 — Import a plugin from a company catalogue
*(`adestia-bibliotheque`)* The owner wants the agent to have a company's code-review plugin — an agent and its skills — as the company publishes it.

1. From **Instructions** (E-11, a tile of E-9), the owner presses **Importer** (E-41). A catalogue is already declared, or **Gérer les catalogues…** opens E-42 (**Ajouter un catalogue**: address, branch, optional token, **Installer les mises à jour d'office**, off).
2. E-41 lists the components of the catalogue(s), read from manifests (B-42), each plugin once; a search field; one catalogue or all. A marketplace entry that lives in another repository is greyed « dans un autre dépôt » with **Ajouter ce dépôt comme catalogue** (B-53): the owner confirms, E-42 opens prefilled, and the entry's components then list like any other.
3. The owner opens the plugin: what it brings (1 agent, 4 skills), its dependencies as a tree (**Arrive** / **Déjà là** / **Conflit** / **À vous** / **Introuvable**, B-44), what the engine cannot land and why (B-48), and, **Avant d'importer**, the program it carries (« Lancer le programme suivi-tickets ? … », B-49): a switch, off; the owner can authorise it here.
4. **Importer** lands the component and what it brings, in one go; E-11 lists it under **Importés** with its dependencies unfolding (« 1 dépendance »). The owner asks the agent to review a change: it opens its skills without a broken link (B-43).
5. If the switch stayed off, the plugin is imported without the program: on the component's page (E-40), **Accès** shows it **Pas autorisé** and **Autoriser**, which opens the same question (**Autoriser** / **Pas maintenant**). If it was on, **Accès** shows it **Autorisé** with **Retirer l'autorisation**. The owner (or the agent, B-52, at the import or later) authorises it: the server appears on E-10 as « from <component> ». Declining leaves the plugin working without it.

6. Everything above can be asked of the agent in a conversation (B-52): it lists the catalogues and their components, imports, authorises the program, with the posture `open`/`ask` deciding whether it asks first.

Needs: B-42, B-43, B-44, B-46, B-48, B-49, B-50, B-52, B-53

**What the tranche `adestia-bibliotheque-plugin` plays of these journeys.** P-25 steps 1, 2 (without the « autre dépôt » entry) and 4 (without dependencies), step 6 for its gestures; P-9 as rewritten; P-29 step 2 for skills and agents. Steps that name **Renommer le vôtre…** (P-26 step 2), dependencies, programs or updates are not played by it. Its own steps, numbered so a tester can follow them:

1. On E-11, **⋯** › **Gérer les catalogues…** opens E-42; **Ajouter un catalogue** with an address, a branch, the switch off; the row reads « Mises à jour signalées, installées quand vous voulez ». *Failure*: an address refused shows its sentence under the field; a repository that does not answer marks the row « Impossible de joindre le dépôt » — the owner corrects or removes it.
2. **Importer** opens E-41: the catalogue's components, each plugin once; opening one shows « Ce qu'il apporte » with members that do not land greyed and their reason. *Failure*: a clone that fails shows its reason and **Réessayer**.
3. **Importer** in the detail: the row reads « Importé »; closing the sheet, E-11 lists it under « Importés » with its pill. *Failure*: an import that fails says why, nothing landed; a name taken shows the notice and **Importer** stays disabled.
4. Opening the row: E-40 shows its heading, « Ce qu'il apporte à l'agent » (each member opens its read-only file page) or « Son texte ». *Failure*: a read that fails shows its reason and **Réessayer**; a refused read (401/403) its message; a component removed meanwhile, « Ce composant n'est plus importé. ».
5. **Retirer** › « Retirer <nom> ? » › **Retirer**: the page reads « Ce composant n'est plus importé. »; back on E-11 the row is gone and its files are no longer in the engine's zones. *Failure*: the sheet stays open with « Le retrait a échoué : <raison>. » and the component stays.
6. From E-37 (Plugins), the line « Les plugins importés d'un catalogue sont dans Instructions » leads to E-11; E-9's Instructions tile counts the imported components.

### P-26 — Import an agent and its companions from a team catalogue
*(`adestia-bibliotheque`)* The team's agents are eleven-line files pointing at a long definition and `steps/`, `templates/`, `tools/` folders.

1. In E-41, the team catalogue lists each agent as a component of kind agent.
2. The owner already wrote an agent of the same name: the detail says « Vous avez déjà un agent nommé … Renommez le vôtre pour importer », **Importer** is disabled, **Renommer le vôtre…** opens the sheet showing the owner's files that name it (`CLAUDE.md`…); the owner renames his agent (its file name and its `name`; for a skill its folder, for a rule its file), and the sheet never rewrites the other files that name it (B-51).
3. **Importer**: the agent lands in the engine's agent zone, its companions in `.adestia/library` outside every zone, its links rewritten (B-43). The owner's agent is untouched.
4. The owner asks for a task that walks the agent's `steps/`: it reads each one. On Copilot the companions do not appear in the list of agents.

Needs: B-42, B-43, B-44, B-50, B-51

**What the tranche `adestia-bibliotheque-agent-compagnons` plays.** P-26 whole, numbered as above, the rename of an agent or a skill (a rule's comes with `adestia-bibliotheque-regles`), and three steps more: 5. from E-11 the owner opens the imported agent's page (E-40), unfolds « Fichiers compagnons · N » and opens one, which shows read-only « Fichier compagnon de <agent> »; 6. on a skill another component brought in another version, E-41's notice offers **Ouvrir <holder>**, whose page the owner reads (and may remove it, then import); 7. the owner may instead ask the agent to rename his own agent (B-52, `instruction_rename`): it does so and says which of his files still name the old name. Needs: B-43, B-51, B-52. *Failures*: a rename to a name already taken (« Ce nom est déjà pris. », the owner chooses another); a component too large (not importable, said); a skill another component already brought in another version (the notice names it, **Ouvrir <holder>** leads to its page where the owner may remove it, then imports). Two plugins bringing the same skill at the same bytes both import, and removing one leaves the skill for the other.

### P-27 — See an upstream update, then apply it
*(`adestia-bibliotheque`)* The catalogue has published a new version of a style plugin.

1. At start and once a day Adestia looks; E-11 shows **Mise à jour disponible** on the component. A restart changed nothing: the agent still reads the pinned commit (B-46).
2. On its page (E-40) the update lists **+ arrive / − part**: a skill changed (text difference on demand), another leaves, a new dependency (« + conventions-git arrive ») with its tree, a program gained (off until authorised, B-49).
3. **Mettre à jour**: the pin moves, the pass settles the dependencies (B-45), the page says **Mis à jour à l'instant**; the pill reads **À jour**.
4. The agent can look, read the update and apply it by its tools (B-52).
5. For a catalogue with **Installer les mises à jour d'office**, the same happens without the owner: E-11 shows **Mis à jour** until the page is opened, and the page says what changed. A program the update added is off; one whose command changed is off again; the others stay as they were.

Needs: B-44, B-45, B-46, B-47, B-49, B-50, B-52

### P-28 — Remove a component without breaking another
*(`adestia-bibliotheque`)* The owner no longer wants a plugin that brought two dependencies.

1. On its page, **Retirer** opens the sheet « Retirer X ? »: each dependency with « Part avec lui » or « Reste : <who needs it> » (a component, or one of the owner's files that names it), and three buttons: **Retirer avec ses 2 dépendances**, **Retirer X, garder ses dépendances**, **Annuler**.
2. Keeping them: they now stand as imports the owner asked for. Removing with them: those another component or an owner's file still names stay.
3. On a dependency's own page, **Retirer** is refused while its parent — or a skill or agent of the owner that names it in its header — is there (« X s'en sert : retirez-le d'abord », **Ouvrir X**). A skill of a plugin that another component names (an agent's `skills:`) protects its plugin the same way.
4. Nothing orphan is left, no other component broke (B-45); the program the component had authorised leaves E-10 with it.
5. The agent can read the tree and remove with or without dependencies by its tools (B-52).

Needs: B-44, B-45, B-50, B-52

### P-29 — The same library on each engine
*(`adestia-bibliotheque`)* The owner runs three instances, one per engine, from the same catalogues.

1. On `claude-code`: `.claude/skills`, `.claude/agents`, `.claude/rules` with `paths:`. On `copilot-cli`: `.github/skills`, `.github/agents`, `.github/instructions/*.instructions.md` with `applyTo`.
2. On `codex-cli`: skills in `.agents/skills`; an agent is shown **« non compatible avec Codex »** and not landed, its skills arrive; a path-targeted rule is shown « Codex n'a pas de règle ciblée ».
3. In each case the component's page says where each member landed or why not; the epic's criterion is played on each driver, on the files, with no engine running (owner, 2026-12-18): a plugin of about twenty skills and an agent with companions land where each engine's documentation says it reads them (on Codex, the agent marked not compatible and its skills landed), every rewritten link leads to a file that exists, then one update and one removal.

Needs: B-48, B-50

## Out of scope

- **`adestia-bibliotheque` does not build**: a public registry or index of components; running a component's code on the server (Adestia extensions stay the door for code); publishing to a catalogue; Gemini CLI, Cursor; a semver resolver over tags; **converting an agent for Codex** (a feature for later); **a switch for hooks** (a feature for later); prompt files or commands as a kind of their own; editing a landed member from the interface (it is delivered, as today).

- **`adestia-synthese-projets` does not build**: a summary of other page types; declaring fields anywhere but in the summary page (the project page keeps its form as today); creating or deleting a project from the table; a column computed from other columns; sort and filter saved with the page; several sort keys; renaming a project in the table.
- **`adestia-dossiers` does not build**: any support of the old formats (`INDEX.md` and the homonymous page are never read as settings again, not even as a fallback); deleting a folder; editing the declared `app:` from the screen (E-39 shows it, the agent or the owner changes it in `.folder.md`); a server-side migration at boot; per-file settings of an attachment; sorting or filtering the Attachments brick; a body or free text in `.folder.md`.
- **A guided tour, a tutorial, a checklist of first steps** (`adestia-decouverte`): discovery is the + button of B-32 and the buttons of the empty screens only. Plugins carried elsewhere than this repository, the cockpit included (visible by default once enabled), may follow the manifest contract later (B-34). Creating a chat, a project entity, user-defined creations, deleting a folder.
- **Any functional change, except the six of `adestia-ajouts` (B-17 to B-22), the nine of `adestia-pages` (B-23 to B-31) B-paste-1 of `adestia-coller-tableau`, and B-32 to B-35 of `adestia-decouverte`, and B-36 to B-41 of `adestia-dossiers`** (B-copie-1, from `adestia-qualite`, is added the same way) (from `adestia-qualite`; `adestia-correctifs` repairs defects but adds no function, AD-18): a new feature, a removed feature, a renamed configuration key,
  route or file, a changed data format, a changed MCP tool. A defect found on the way is
  written down (`ARCHITECTURE.md` › Known defects) and left for its own feature.
- **Catalogue security corrections** belonged to the separate catalogue work, not
  this quality pass. They are now integrated: `sources.ts` refuses option-like
  repository/ref values, and `copyMarkedTree` skips links and special files.
- The half-built features listed in `.agent/status.md` (the `ask` posture, usage and quota
  display, Copilot permission plumbing, the editor embedded in plugins without attachments,
  `adestia init`): written down, not built.
- Running the Copilot and Codex engines for real: done with Monsieur at the end of the epic,
  before it reaches `main`.
- **Kept for later by Monsieur (2026-10-25), not built by `adestia-ajouts`**: deleting a
  conversation (the archive serves to audit), the engine's permissions, a cost view (the
  token counter per conversation suffices). **Refused**: `adestia init` and the ephemeral
  question. Also not built: an offline screen, a cache of pages for offline reading (the offline banner is built: B-19, P-16), toasts,
  the empty states of E-4 and E-7, and
  a volume for the Claude home in the deployment (`k8s-home-lab` is Monsieur's).
- Deployment: nothing here changes `k8s-home-lab`; the epic reaches `main` and is tagged,
  the bodies are bumped by Monsieur.

- **`adestia-pages` does not build** (to be kept for later, one line each): free positioning (pixels, overlapping blocks); a page template authored by the user (only shipped templates); drag of a block between two pages; a task manager, a Gantt chart or a sync with an outside tool (the project blocks read Adestia pages only); live collaboration; a new skin or a change of the palette (the charter holds, `docs/charte.md`); a table of contents block; undo history across sessions.
