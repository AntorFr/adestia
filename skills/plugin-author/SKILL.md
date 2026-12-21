---
name: plugin-author
description: Write a Adestia plugin — an app, a shell capability, an agent tool or a content contract. Use when asked to create, extend or debug an extension of this instance.
---

# Writing a Adestia plugin

A plugin is a folder with a manifest. Adestia discovers it by reading that
manifest, never by knowing its name — which is what lets a plugin ship from
anywhere and load with no rebuild.

Read this whole file before writing anything. The schema below is version 1
and is enforced: a manifest that does not match is refused at startup, loudly,
with the field named.

## The shape

```
plugins/<id>/
  adestia-plugin.json     REQUIRED — this file is what makes the folder a plugin
  web/app.js            a launcher view
  web/blocks.js         content blocks for the editor and renderer
  web/layouts.js        whole-page layouts, for the page types you claim
  web/chrome.js         composer buttons, settings entries
  web/app.css           styles, LISTED in the manifest (never imported)
  api.js                a Fastify plugin, mounted at startup
  setup                 an idempotent executable, run at startup
  skills/<name>/SKILL.md  what the agent is told this plugin offers
  skills/<name>/…        its references and scripts, delivered with it
  agents/<name>.md      a subagent a skill names with `agent:`, LISTED in the manifest
```

`<id>` is the FOLDER NAME, and the folder wins. A manifest claiming a
different `id` is refused rather than silently re-mapped: the thing enabled in
config must be the thing that loaded.

**A plugin may live in its own repository**, and then the folder is the clone's
— named after the repository, which nobody promised would match the id. There,
and only there, the manifest names itself: put `adestia-plugin.json` at the
REPOSITORY ROOT (the rest of the layout below unchanged, `web/` and all) and
call the repo whatever you like. An instance pulls it by address:

```yaml
extensions:
  sources:
    - repo: https://github.com/<owner>/<repo>
      ref: v1.0.0          # required: a tag, a branch or a commit
  apps: [<id>]             # still the id from your manifest
```

Everything else in this contract applies identically — the id is what the
operator activates, so it is still the name that has to be right.

### Naming it

**An id is English, SPEAKING and DISCRIMINATING.** It is not a label — it is
what an operator types in a config file, what a route is built from, what a
CSS prefix repeats and what somebody greps for two years from now. It outlives
every screen it draws.

Three tests, and a name has to pass all three:

- **English.** Not the instance's language: the id is written in config files
  and read by whoever maintains the deployment, while the words a reader sees
  are the tile's `label` and the plugin's own translations. The two are
  separate fields precisely so an id never has to choose a language for a
  screen.
- **Speaking** — it says what the plugin does to somebody who has not read its
  folder. A plugin named after the DATA it happens to read (`lots`, because it
  parses `.agent/lots/`) makes every reader translate before they can think.
- **Discriminating** — it could not equally name a different tool. This is the
  test most names fail, and it fails quietly: `chantiers` reads perfectly and
  would suit a builder's job tracker just as well; `tracking` would suit a
  parcel, a bug, a habit. Ask what ELSE the name would fit. If the answer is
  "quite a lot", it names a category rather than this thing.

⚠️ The plugins this repository ships predate the rule and several break it
(`atelier`, `voyages`, `journal`, `parcours`, `planif`): French, and named for
a domain rather than for a job. They are NOT renamed — an id lives in people's
config files and in their bookmarks, and churning that to satisfy a rule
written afterwards costs more than the inconsistency. The rule governs what
comes next.

## The manifest

```json
{
  "schemaVersion": 1,
  "id": "workbench",
  "kind": "app",
  "description": "A woodworking workbook: cut lists, offcuts, progress.",
  "version": "1.0.0",
  "contract": 1,

  "view": "./web/app.js",
  "blocks": "./web/blocks.js",
  "vocabulary": {
    "cutlist": {
      "content": "empty",
      "description": "A cut list, read from the workbook beside the page.",
      "attributes": { "project": { "required": true } }
    }
  },
  "chrome": "./web/chrome.js",
  "layouts": "./web/layouts.js",
  "types": ["workbook"],
  "styles": ["./web/app.css"],
  "tile": { "label": "Workbench", "icon": "🪚" },

  "api": "./api.js",
  "setup": "./setup",
  "skills": ["./skills/workbench/SKILL.md"],
  "agents": ["./agents/relecteur.md"],
  "mcpServers": [{ "name": "cutlist", "command": "node", "args": ["./bin/cutlist.js"] }]
}
```

Every field beyond `schemaVersion`, `id`, `kind` and `description` is
optional. Declare only what the plugin actually ships — a facet named but
absent is a load failure the user sees.

#### Paths: write them relative, they are anchored for you

A plugin does not know where it was mounted — `extensions.pluginsDir` is the
operator's choice — and the agent does not run from inside it: its working
directory is the WORKSPACE. So a path that is true inside the plugin is false
everywhere it gets used, and the failure is a module-not-found that nobody
traces back to a manifest.

- In `mcpServers`, write `command` and `args` entries relative to the plugin
  (`"./bin/cutlist.js"`); the server resolves them against the plugin folder
  when it wires the server up. Bare words (`node`, `python3`) are left alone —
  they are PATH lookups, not files.
- In a **skill**, write `{{plugin_dir}}` and it is replaced, at delivery, by
  the absolute folder this instance put the plugin in:
  `node {{plugin_dir}}/tools/atelier.mjs valide <fichier>`.

This is not a convenience. Atelier told the agent to run
`node plugins/atelier/tools/atelier.mjs`; from the workspace that resolves to
nothing, so the agent concluded the validator was "out of reach in this
environment" and wrote that conclusion into two project fiches, which then
carried a warning to re-validate against a tool that had been installed and
working all along. A wrong path does not fail loudly — it teaches the agent
something false, and the agent writes it down.

#### A skill is its whole folder

Everything under the folder holding a skill's `SKILL.md` is delivered with it
(hidden files and symbolic links excepted), so a body may say "read
`references/grille.md` when…" or run `scripts/check.py` relative to itself.
Only `SKILL.md` is rewritten on the way — its `name`, `{{plugin_dir}}` and the
managed marker; the other files are copied as they are. The delivered folder
is emptied and rewritten at every boot: a file dropped from the plugin is gone
from the agent's side too.

#### A skill that runs in a fresh context names its agent

`context: fork` with `agent: relecteur` runs the skill inside a subagent, and
that subagent is a file the plugin ships: list it under `"agents"`
(`./agents/relecteur.md`, the engine's own agent format — frontmatter `name`,
`description`, `tools`…, then the brief). It is delivered beside the skills
(`.claude/agents/` on Claude Code) as `<id>-relecteur.md`, its `name` rewritten
to match, and every skill of YOUR plugin saying `agent: relecteur` is delivered
saying `agent: <id>-relecteur`. Write the bare name; the prefix is what keeps
two plugins' `relecteur` apart and a hand-written one untouched. A name you do
not ship (`Explore`) is left alone. A driver with no agents folder gets none,
and the boot log says so.

### `kind` decides when the plugin is active

| `kind` | Active when | For |
|---|---|---|
| `core` | always | what every agent must have: a writing contract, a body capability |
| `app` | its id is in `extensions.apps` | a launcher module: a tile, a route |
| `feature` | its id is in `extensions.features` | a shell capability: a composer control, a settings entry |
| `tool` | its id is in `extensions.tools` | an agent capability with no interface at all |

**Presence is not activation.** A folder someone mounted ships no code to any
browser until the config names it, on the axis matching its kind. An unknown
`kind` is refused rather than defaulted: a plugin whose activation rule nobody
knows is a plugin nobody can reason about.

### Paths are relative and stay inside the folder

`"../../etc/passwd"`, `"/etc/passwd"` and `"https://cdn.example/x.js"` are all
refused. The server dereferences these paths and serves them to browsers.

## Writing a view

```js
// web/app.js — default-exports a factory
import { createElement, useState } from 'react'

export default function view(api) {
  return function Workbench() {
    const [items, setItems] = useState([])
    return createElement('div', { className: 'workbench' }, /* … */)
  }
}
```

**Bare specifiers you may import** are exactly what the shell's import map
publishes: `react`, `react-dom/client`, `react/jsx-runtime`. Anything else must
be vendored into your plugin folder and imported relatively. A bare import
outside the map fails at load time, in the browser, with an error you will
never see while writing the plugin — declare `"contract": 1` so the shell
refuses a mismatch instead.

**Heavy dependencies load on demand:**

```js
const decoder = await import(new URL('./heavy.js', import.meta.url))
```

Pre-bundle that chunk into your folder. Relative imports inside it keep
working; bare ones still resolve through the page's import map.

**Never `import './app.css'`.** The shell owns stylesheets: list them under
`styles` and it injects and removes them. A CSS import only works under a
bundler, and a runtime-loaded plugin has none.

### Saying where your view is

The shell draws the breadcrumb — **never draw your own**. It can name your app
and nothing under it (`#/voyages/baden-2026` is a trip whose title lives in a
file it does not read), so a view with screens of its own publishes them:

```js
api.trail([{ label: 'Baden 2026', route: '/voyages/baden-2026' }])
```

Crumbs are the ones BELOW your tile — the shell already drew Home and your
app's name, and drops any crumb repeating them, so a ported view that says the
whole trail from the top still lands right. `route` is a hash route without the
`#`, and may be absent for a step that leads nowhere (a screen still loading).
Call it on every move, `[]` included: the trail is cleared on each navigation,
so a screen that says nothing shows your app's name alone rather than the
previous screen's words.

### Owning a folder of the workspace

An app whose content lives in pages says so in the manifest, and the folder
stops being offered twice:

```json
"absorbs": ["voyages"]
```

A **name, not a path**: it matches wherever that run of segments sits
(`voyages`, `domaines/voyages`), covers everything beneath it, and only while
the plugin is active. The tile now stands for that folder — so the shell stops
drawing a section tile for it.

That claim also decides **where every link into the folder goes** — the
breadcrumb above one of its pages, a bookmark, a `cible` the agent wrote. The
shell knows the folder is yours and cannot know how you address it, so it
asks:

**`absorbs` is not required to answer.** It is a name, and some apps have no
name to give: the atelier's benches sit in whatever project folders exist, so
it claims a path by KNOWING it — asked, it looks the path up in its own
listing. Which is the more honest test anyway: a folder is a workbench because
a workbook is filed in it, not because of what it is called. Declare `absorbs`
when your tile stands for a folder (it also retrenches the section tile);
implement `routeFor` when you can say which paths are yours. A folder somebody
DECLARED is never taken from them by a plugin that merely volunteers.

```js
return {
  component: Voyages,
  route: '/voyages',
  // A workspace folder in, one of YOUR routes out.
  routeFor: (folder) => {
    const trip = trips.get(folder)          // known trips, primed from your own API
    return trip ? `/voyages/${encodeURIComponent(trip)}` : undefined
  },
}
```

```js
return {
  component: Journal,
  route: '/journal',
  routeFor,
  // Whether you stand by a folder your NAME matched. See below.
  holds: (folder) =>
    known.some((held) => held === folder || held.startsWith(`${folder}/`)),
}
```

Three rules, each of which has a failure behind it:

- **Synchronous.** It is called while a link is being drawn. Anything that
  needs a fetch to answer must be primed beforehand — keep a map, refresh it
  when your view mounts.
- **Answer `undefined` when you have no screen for that folder**, and the
  reader gets the generic section — the screen they had before your plugin
  existed. Deriving a path you have not verified sends them to your own error
  state from a folder that was never yours (a notes folder filed under
  `voyages/`), which is worse than the generic answer.
- **Stay inside your own `route`.** An answer outside it is dropped: owning a
  folder is not owning the shell's navigation.

Nothing to implement for the folder ITSELF — the shell already sends it to
your `route`, since that is what the tile means.

### `holds` — and why a name is not enough

`absorbs` is a name, and it matches wherever that run of segments sits. That is
deliberate — an operator may file trips under `domaines/voyages` without
telling anybody — and it has a cost nobody had paid until somebody did: a
folder that merely SHARES the word is claimed just as hard.

A period of meals was filed in `sante/dietetique/journal`. The journal app
absorbs `journal`, so that folder became the app's: the section tile went away,
every link into it led to the journal's shelf, and the shelf had never heard of
the page. It was reachable by its direct `#/page/…` address and by nothing
else — and nothing on any screen said why.

The shell cannot tell a namesake from the real thing; your listing can. So
answer `holds(folder)`: true when the folder is one you hold, or when one of
yours sits underneath it. **Saying no gives the folder back to the shell's
generic section**, which is the honest screen — better than one that will not
show what is filed there.

Optional, and its absence means yes: a plugin that never implements it keeps
being believed on the strength of its name, exactly as before.

**A listing that arrives late: `ready()`.** `routeFor` is synchronous, so a plugin
that fills its map from a fetch answers nothing until it lands — and a folder
address read before then would settle on the folder's chosen page. Return
`ready: () => firstListing` (a promise resolved once that listing is back,
failed or not) and the shell holds the redirect for the folder you own until it
settles, then reads the route again. Optional: without it, nothing changes.

**Say as little as an address can.** `routeFor` is where your URL scheme is
decided, so decide it for a reader: a NAME your own listing resolves
(`#/voyages/baden-2026`), not the path of the file that happens to hold the
data (`#/voyages/domaines%2Fvoyages%2Fbaden-2026%2Fassets%2Fvoyage.json`).
Three rules make that safe, and `plugins/voyages/web/address.js` is the worked
example:

- **Only when it is unambiguous.** A name your listing shows twice falls back
  to the full path. A pretty link that opens the wrong thing is worse than an
  ugly one.
- **Escape segments, not slashes.** `/` is legal in a fragment; encoding the
  whole path is what makes an address unreadable for no gain.
- **Keep reading every shape you ever wrote.** Bookmarks and links the agent
  put in pages months ago must still resolve. Recognising an old shape costs a
  branch; breaking a link costs trust.

## Editing a page from your own screen

`api.PageEditor` is the shell's OWN page editor, handed to you as a component.
Not an import-map entry, and the difference is the loading model: the map
publishes third-party dependencies, while the shell's capabilities travel
through `api` — a plugin importing the shell would be a cycle.

```js
h(api.PageEditor, { path: 'journal/atelier/2026-08-25.md', onSaved: reload })
```

| Prop | What it does |
|---|---|
| `path` | the page to edit, as `/api/pages/…` spells it. It fetches it itself. |
| `attachments` | draw the page's attachment strip underneath. **Off by default** here — a strip of documents under every item is furniture, and one more request per item. |
| `onSaved` | called after a save the server accepted: the moment to reload the list you drew from the index. |

It behaves exactly as it does on `#/page/…`: **reading posture until its own ✎
is pressed**, its own revision against an agent writing the same file, a 409
surfaced rather than an overwrite, and a page breaking the vocabulary opened
read-only with its diagnostics.

Which is why a screen made of several of them needs no code to do the obvious
thing: render one per item and clicking one pencil puts THAT item into edit
mode while the rest stay readable. `journal` is the whole app built this way.

⚠️ **Do not restyle `.adestia-editor`.** It is the shell's, and a plugin that
repaints it makes the same page look like two products depending on where it
was opened.

## Drawing a whole page

A plugin can draw a page whose frontmatter `type` it claims — the reading
posture of `#/page/…`, in place of the prose. That is what makes a KIND of
page rather than a screen next to one: a period of meals, a workbook, a route
is then an ordinary page of the memory — indexed, searchable, titled, filed in
whatever folder its subject lives in — and it opens as the thing it is.

Declared in two halves that never restate each other, the same split as the
blocks. **The manifest claims the type**, because the server reads that claim
to refuse two plugins over one word and cannot execute a browser module to
find out:

```json
{ "types": ["meals"], "layouts": "./web/layouts.js" }
```

**The module says what it looks like**, keyed by the same names:

```js
// web/layouts.js
export default function layouts(api) {
  function MealsPage({ path, fields, children }) {
    return h('div', null, [children, h(Frise, { api, page: path })])
  }
  return { types: { meals: MealsPage } }
}
```

| | |
|---|---|
| `path` | the page's logical path, as `/api/pages/…` spells it |
| `store` | which store carries it, when the instance composes several |
| `fields` | the page's frontmatter, parsed by the server that served it |
| `title` | what the page's title resolves to |
| `markdown` | the document itself |
| `revision` | what a write would send back to prove it read this copy |
| `children` | **the page's own body, already rendered** |

Two rules, and each has a failure behind it.

**Render `children` unless you mean not to.** A page opens with a sentence or
two saying what it is; a layout that dropped them leaves content on the page
nobody can see without pressing the pencil. Compose with the document rather
than replacing it.

**The reading posture is yours; the document is not.** The ✎ still opens the
markdown, and that is deliberate: a period whose dates live in frontmatter is
corrected on its own page, in the editor every other page uses. A plugin
cannot strand a document behind a screen of its own.

A layout for a type the manifest does not claim never draws — the shell
matches on the CLAIM — and that is reported at load rather than left as a page
that keeps opening as prose for a reason nobody can see.

## Saying what your pages carry

A type you claim is a type whose FRONTMATTER you read. `fields` says what
those keys mean, so the page editor can draw a guided form for them instead
of leaving a person to type YAML into a file your code parses:

```json
{
  "types": ["tache"],
  "fields": {
    "tache": {
      "due": { "kind": "date", "label": "Due", "help": "Drives Late / Today / Next 7 days." },
      "pri": { "kind": "number", "label": "Priority", "help": "Lower is more urgent." },
      "assignee": { "kind": "choice", "label": "Carried by" },
      "projet": { "kind": "reference", "label": "Project", "of": "projet" }
    }
  }
}
```

| `kind` | what the person gets |
|---|---|
| `text` | a line of prose |
| `choice` | a list — what you declare in `values`, then **what the workspace already writes**, then a free word |
| `tags` | a flat list of words, as pills |
| `date` | a date picker, written `YYYY-MM-DD` |
| `number` | a number |
| `icon` | one glyph |
| `reference` | the instance's pages of type `of`, written by their `id` |

`label` is required; `help` is one sentence, shown under the control. `closed`
refuses anything outside `values` — only for a vocabulary your own CODE
resolves, never to keep somebody's word out of their own workspace.

**You declare the field, never the values.** `dom: atelier` is a fact about
one workspace and not about your plugin: the form reads the instance's own
index for what to offer, most used first, and takes a word it has never seen.
A `values` list is a starting point on an empty instance, not a gate.

**Only for a type you claim.** Describing a type you merely read is claiming
it, and the claim is what lets discovery catch two plugins reaching for one
word — so a `fields` entry whose type is missing from `types` is refused by
name, at load, rather than quietly merged.

What you do NOT declare here is what your code needs to be given: this is a
contract with the person editing the page, and the fields a person never sets
(a cache, a computed id) have no business in a form.

## Writing content blocks

Blocks extend the CLOSED vocabulary — the reason pages look like one product
whoever wrote them. A block is a `:::name{attrs}` directive that becomes a
first-class node, never text that happens to look like markup.

**A core name may be claimed — that is OVERRIDING, and it is bounded.** Since
2026-09-09 a plugin declaring `table` is not refused: its version applies on
the pages of the domain it owns (an `app`), or where a page asks for it with
`from=<your id>` (a `feature`), and the core keeps answering everywhere else.
Two rules decide which to do. *Reading is a `list`, WRITING is a block of your
own* — a checkbox that edits another page is a contract, not a drawing. And
*bound a redefinition, never a definition*: your own name (`checklist`) carries
across the whole instance, your version of a core name never leaves your
domain.

**And state your plugin id in your own skill**, as the value a page writes in
`from=` to ask for you. The skill's NAME is not it — `parcours-json` documents
the plugin whose id is `parcours` — and an author who has to guess the id will
write the file name and get a dead-`from=` notice for a plugin that is running.

A block is declared in **two halves that never restate each other**.

**The manifest says what the block IS** — data, under `vocabulary`:

```json
"vocabulary": {
  "cutlist": {
    "content": "empty",
    "description": "A cut list, read from the workbook beside the page.",
    "attributes": {
      "project": { "required": true },
      "vue": { "values": ["table", "compact"], "default": "table" }
    }
  }
}
```

`content` is `flow` (the block holds markdown — a callout, a gallery) or
`empty` (its attributes are its whole meaning). An attribute with `values` is
a closed set; anything else is a diagnostic, not a silently-accepted typo.

Why in the manifest and not in the module: **the server validates pages**. It
decides `editable` on every read and refuses a save that breaks the
vocabulary, and it cannot execute a module written for a browser to find out
what is legal. Declared data is the only form both sides can read.

**The module says what the block LOOKS LIKE** — components, keyed by the same
names:

```js
// web/blocks.js
import { createElement as h } from 'react'

export default function blocks(api) {
  function CutList({ attributes, resolve, locate, children }) {
    // `attributes` was validated against the manifest before this ran.
    return h('div', { className: 'cutlist' }, attributes.project)
  }
  return { tags: { cutlist: CutList } }
}
```

A block component is handed these beyond its own plugin's `api`:

| | |
|---|---|
| `attributes` | already validated against the spec above |
| `path` | the page carrying the block, as its LOGICAL path — the name memory spells, composed from every store, never saying which one holds the file |
| `store` | which store carries that page. Present only where the instance composes more than one, and a QUALIFIER — never join it to `path` to build an address |
| `fields` | that page's frontmatter, as the server parsed it |
| `pages` | **the instance's page index, already in memory** — every page's `path`, `title`, `fields`, `finished` and `tone`. Query from THIS, never from a fetch of your own: the shell asks `/api/pages/index` once at boot and keeps it live, and a block that asks again pays a round trip AND a server-side re-read of every file in the instance, one to two seconds on a real corpus, on a page that was already drawn |
| `stores` | the stores that listing composes — `id`, `label`, `hue`, and which one is `default`. It travels with the LISTING and not with its entries: an entry says WHICH store carries it, never what that store is called. Take both halves or neither |
| `resolve(path)` | a path written in the page → a URL to fetch. `source="assets/x.json"` means "next to the page", the way it reads on disk — nothing in a document should know files are served under `/api/files` |
| `locate(path)` | the same path as the WORKSPACE spells it — what you name to your own API |
| `children` | the block's body, already rendered. Only for a `flow` block |
| `items` | the body's list items as plain text, one string per item. Only for a `flow` block, beside `children` — for a block that treats its body as DATA (a timeline reading phase lines). A block that consumes `items` simply does not draw its `children` |

`path`, `store`, `fields` and `pages` are absent when prose is rendered
outside any page — a chat bubble — which is the same answer relative links
already give there. A block that queries says so, or falls back to asking;
what it must not do is draw an empty list as though the answer were "nothing".

**A SCREEN gets the same two.** A view's component used to take no props at
all, so every app fetched that listing for itself at mount; it now receives
`pages` and `stores` like a block, and for the same reason. Two shapes to know
about a screen, both learned the hard way:

- it is **live**. The shell refetches on the server's file watcher, so the
  array arrives again — after the agent writes, and after your own writes too.
  Derive from it on each render rather than copying it into state at mount, or
  your screen shows the corpus as it was when it opened.
- it arrives **after the first render**, and code that runs outside React
  never sees it at all. A `routeFor` drawing a link on the launcher, a
  `tileInfo` counting for a tile: both run before any mount, so they keep
  their own fetch. Refresh whatever they read from `pages` too, so a page
  created since boot is addressable in its short form.

And keep a fetch as the fallback, in two cases that are real: a mounting that
hands no index, and an instance whose watcher is off — an operator's choice,
on a mount that cannot carry native events — where nothing would tell your
screen that its own write landed.

**`finished` and `tone` are the content engine's verdict, not a reading of
`status`.** A view can read `status` itself; what it cannot do is know that
`réalisé` closes a page and `acheté` closes only a purchase. Copying that
table into a plugin is how the predecessor ended up archiving a trip in one
view and not in the next.

**Do not derive the page from `locate('.')`.** It looks equivalent and is not:
a page sitting at the ROOT has an empty folder, so that call answers `.`, and a
block scoped by it filters on a folder nobody has. The wrong answer arrives
silently, with nothing to notice. And a folder is not the page anyway — `fields`
is what lets a block say "the things belonging to THIS page" rather than "the
things filed near it", which matters the moment a page is pointed at by
frontmatter instead of by location.

**Do not declare `id`, `w`, `from`, `title`, `ico` or `frame`.** They are
RESERVED — accepted on every block without any spec listing them, because
none is an attribute OF a rendering: `id` is the block's identity, `w` how
much of a line it takes, `from` which plugin draws it, `title` and `ico` its
heading, `frame` whether it sits in a card. Declaring them per block would be
one idea copied as many times as there are renderers, and the copy somebody
forgets makes a legitimate page warn on every load.

None of them needs anything from you, and that is the point. The shell
gathers consecutive narrow blocks onto a shared line itself — a component
draws itself and never sees its neighbour, so it could only ever implement
half of `w`, and the half it could do (narrowing) is the half that looks
wrong alone. It draws the heading, and the card, AROUND what you draw.

So **draw no box and no heading of your own.** Your component is the inside
of the block: no outer border, no panel background, no "My block" label on
top. A page that wants a frame writes `frame=card` and gets the same card
every other block gets; one you drew yourself would sit inside it as a box in
a box. Nor draw OUTSIDE your own box — a label positioned above your top edge
lands on the paragraph above, or on the band of the card around you. Your
attributes still reach you: read `title` if a label of yours would repeat it,
never to draw it yourself. And `view`, if you declare it, lays out your
INSIDE — never whether the block is boxed.

Declare both halves or neither: a component with no manifest entry never
renders (the parser leaves the name as prose), and a manifest entry with no
component draws the "does not render yet" placeholder. Both are reported at
load rather than left to be discovered by staring at a page.

**The core wins a name collision.** A plugin declaring `callout` is refused
and named at startup — `callout` quietly meaning something else on one
instance is exactly what a closed vocabulary exists to prevent.

**Only while the plugin is ACTIVE.** Turning it off takes the words back out,
and a page written `:::yourblock` then opens read-only with a diagnostic
naming it — the honest answer, not a blank where a map used to be. A page
written in the predecessor's `{% %}` spelling instead shows the tag as text:
an unknown legacy tag is left verbatim, because a store two products share
must not have its pages refused over one instance's plugin list.

Extending the vocabulary is a deliberate act: a manifest entry, a coded
component, and a line in the skill that teaches it. It is never something a
document can do by itself.

## Needing a key

A plugin's server side sometimes needs a credential — an API key, a token.
It **declares** the name and the core hands it over at mount time:

```json
{ "secrets": ["GOOGLE_MAPS_API_KEY"] }
```

```js
// api.mjs — `opts.secrets` holds exactly what you declared, nothing else.
export default async function api(app, opts) {
  const key = opts.secrets.GOOGLE_MAPS_API_KEY
  app.get('/nearby', async () => fetchSomething(key))
}
```

The instance provides it once, wherever the value really lives:

```yaml
secrets:
  GOOGLE_MAPS_API_KEY: ${MAPS_KEY}   # the file holds the wiring, not the key
```

Three things follow from naming rather than owning, and each is the point:

- **Two plugins that need the same key declare the same name and get the same
  value.** One key, one place to rotate it, however many consumers.
- **You receive only what you declared.** The narrowing is done per plugin, so
  the declaration is a boundary rather than a comment — without it, one
  careless log would leak keys your plugin was never meant to know existed.
- **A declared secret the instance lacks is ABSENT, and said out loud at
  boot.** Never an empty string: a plugin handed `''` fails later, inside a
  request, with an error blaming the API it called.

⚠️ **Server side only.** Your `web/` code runs in a browser, where a secret is
a secret no longer. Nothing declared here ever reaches it — if your view needs
the result of a keyed call, put the call in your API and let the view ask
YOUR endpoint.

## Acting as the caller on an MCP server

A plugin's server side sometimes needs to call an MCP server the instance
already has — as the PERSON who is calling it, not as the instance. It
**declares** the server's name, on the model of `secrets`:

```json
{ "mcpAccess": ["notes"] }
```

Not `mcpServers`: that field is the servers your plugin BRINGS. `mcpAccess`
only names servers the instance already has, and it is the boundary — a server
you did not list is never reachable from your plugin.

```js
// api.mjs — `opts.mcpAccess(request, server)` answers for THIS caller.
export default async function api(app, opts) {
  app.get('/mine', async (request, reply) => {
    const access = await opts.mcpAccess(request, 'notes')
    if (!access) return reply.code(401).send({ error: 'not connected' })
    // present it as `Authorization: Bearer <token>` — the only scheme served
    return callServer(access.url, access.token) // { url, token }
  })
}
```

What follows from that, and each is the point:

- **Ask on every request, and do not keep the token.** It is minted from the
  caller's own sign-in at the moment you ask. Held in a variable at mount, in a
  cache or in a log line, it becomes one person's access served to another.
- **A plugin that declares no name receives no `opts.mcpAccess` at all**
  (calling it throws): declare the name first.
- **`undefined` means "not connected" OR "not declared"** — you cannot tell
  them apart, on purpose. Answer the first with a way to connect (below); an
  undeclared name is a bug in your manifest, not a state to handle.
- **The server must be `signIn: oauth`.** Without that there is no per-person
  token to hand over.
- **A declaration the instance cannot honour degrades the plugin, and says so
  at boot.** The plugin still mounts. A server the instance lacks is reported
  as `missing-mcp-server`, one that is not `signIn: oauth` as
  `mcp-server-not-oauth`, each with the `name` — in the startup problems, next
  to `missing-secret`. The list of servers is read at each call, so one added
  while the instance runs is found without a restart.

⚠️ **Server side only, and the same level as secrets.** Your `web/` code never
receives a token and no route of the core returns one. A plugin is trusted code
running in the server: once it declares a server it can act on it as whoever
calls it, so declare only what you use, and let your view ask YOUR endpoint.

**Sending a person to connect.** Open `/api/mcp/signin/<server>` in a window;
add `?then=/some/path` and, after a SUCCESSFUL connection, the window carries
on to that path of this site — say `/api/plugin/yours/connect` to finish what
they started. Only a path of this site is followed: one leading `/`, no `//`,
no `\`, no space, no scheme. Anything else is ignored and the window closes as
before; so does a failure. A server name the instance does not have, or that is
not `signIn: oauth`, answers 404 `{"error":"no such sign-in server"}`.

**Hearing the outcome.** The return page announces it, success or failure,
on a `BroadcastChannel` named `adestia.mcp-signin`, before it follows `then` or
closes. A plugin view that opened the window listens, and asks your endpoint
again rather than guessing:

```js
const channel = new BroadcastChannel('adestia.mcp-signin')
channel.onmessage = ({ data }) => {
  // { server, ok, problem? } — `server` is absent on a failure only when the
  // flow is unknown, expired, or began as another person
  if (data.server === 'notes' && data.ok) reload()
}
// and channel.close() when the view goes away
```

## The two core APIs a view can read

Before writing an API of your own, check whether the core already answers the
question. Two endpoints carry most of what an app needs, and using them is
what keeps every screen of this instance agreeing about the same pages.

**`GET /api/pages/index`** — every page's frontmatter, in one query:

```json
{ "entries": [
  { "path": "diy/garage.md", "title": "Le garage",
    "fields": { "type": "projet", "cat": "menuiserie", "status": "clos" },
    "finished": true }
] }
```

`finished` is the CONTENT ENGINE's verdict on whether the page's life is over
— it knows that `réalisé` closes a page while `acheté` closes only a purchase.
**Read it; never re-derive it.** A table of statuses copied into a plugin is
the one thing guaranteed to drift, and the predecessor proved it: a trip its
own app had archived was still listed as live by the screen next door. Fold
finished pages into a collapsed section rather than dropping them — what is
done is what somebody looks for when they want to know how the last one went.

**`GET /api/files`** — the workspace's non-markdown files:

- `?page=diy/garage.md` — what that page carries (its folder's files and its
  `assets/`), each with `{ path, name, bytes, modified, kind }`;
- `?under=diy` — everything below a folder, recursively;
- `GET /api/files/<path>` serves the bytes, `?download=1` forces a download.

Read-only, by design: a browser does not file things into the workspace, the
agent does. See `page-author` for the convention and for what displays in
place versus what downloads.

## Speaking the reader's language

A plugin ships its OWN words. The shell translates the shell — it cannot know
a sentence it has never seen — and what it hands you is `api.locale` (`fr`,
`en`…), already resolved from the instance's config or the browser.

```js
const WORDS = { fr: { 'to do': 'à faire', late: 'en retard' } }
const words = (locale) => {
  const table = WORDS[String(locale ?? '').slice(0, 2)] ?? {}
  return (key) => table[key] ?? key
}

export default function view(api) {
  const t = words(api.locale)
  // …and `api.locale` is also the right argument for toLocaleDateString,
  // so your dates match the shell's rather than the browser's.
}
```

Key by the ENGLISH SENTENCE, not by an identifier: the call site then reads
as what it renders, and a missing translation degrades to correct English
instead of `todo.list.empty` on screen.

### The words you never get to say

Some of your words are not on your screen at all. A field's `label` and
`help`, your tile's name, a block's `description`: those are declared in your
**manifest**, and the SHELL draws them — in the page's properties form, on the
launcher, in the editor's block settings. It reads that manifest before a line
of your code runs, so those sentences cannot be written in the reader's
language, and no amount of care inside your screens will translate them.

So hand your table over. Any facet's factory may return it, beside what it
already returns:

```js
export function table(locale) {
  return WORDS[String(locale ?? '').slice(0, 2)] ?? {}
}

export default function view(api) {
  return { component: Screen, words: table(api.locale) }
}
```

A TABLE, not the translator you built from it: the shell has to tell a
sentence you do not translate from one you translate to itself, and only an
object can be asked whether it holds a key. Return it from as many facets as
you like — they are merged.

Then write the manifest in English and translate it like everything else:

```json
{ "tile": { "label": "Schedules" },
  "fields": { "tache": { "due": { "kind": "date", "label": "Due" } } } }
```

```js
const WORDS = { fr: { Schedules: 'Planifications', Due: 'Échéance' } }
```

Three tables answer, in order: yours, then the shell's — so a field you call
`Title` or a button you call `Save` inherits a translation you never wrote —
then the English sentence. Yours applies to YOUR declarations only: a plugin
does not get to rename `Settings` for everybody.

Two that follow from this, and both have shipped wrong here:

- **a French label in a manifest is the same bug, mirrored.** A tile reading
  `"label": "Veille"` shows French to an English reader and cannot be fixed
  from the plugin's own screens either.
- **your plugin's `id` is what heads your group in the properties form.** Give
  it an entry (`todo: 'Tâches'`) unless you want a legend that reads `todo`.

**A SKIN never translates.** A livery is a look, not a language — words there
would mean the interface changed language when somebody changed its colours.

## Writing an API

```js
// api.js — a Fastify plugin
export default async function api(app, options) {
  app.get('/api/workbench/:id', async (request) => loadWorkbook(request.params.id))
}
```

An inactive plugin mounts nothing. An API that fails to import is reported and
skipped: a broken plugin costs its own view, never the server.

**Finding files: ask `options.pages`, and never touch the filesystem.** An
instance's memory may be composed of SEVERAL stores — a personal one, a shared
circle — and which they are, in what order they take precedence and where the
traversal guard applies is the core's business, not yours. You are handed a
service over LOGICAL paths, and every answer says which store it came from:

```js
export default async function api(app, { pages }) {
  // Every store, precedence order. `keep` filters on the file's own name.
  const found = await pages.list({ keep: (name) => name === 'workbook.json' })
  //  → [{ path: 'projets/garage/assets/workbook.json', store: 'perso' }, …]

  const text = await pages.read(found[0].path)     // undefined if nobody has it
  const there = await pages.exists('x/assets/y.json')
  const bytes = await pages.stream('voyages/corse/billet.pdf')  // for what is
                                                    // too big to read whole
  await pages.write('x/assets/state.json', body)   // atomic; the core picks
                                                   // the store, and REFUSES
                                                   // when several could hold it
}
```

A path is never joined, resolved or walked by a plugin. Three shipped plugins
each carried their own copy of a recursive walk and two carried their own
traversal guard; every one of them would have gone silently blind on a shared
store — showing an empty list on screen, with no error to find. What you cannot
address, you cannot go blind to.

The host also hands you `workspaceRoot`, `dataDir`, `pluginDir`, `pluginId` and
`scheduleEnabled` — nothing that reaches the driver, the secret store, or
another plugin's data.

**A tool you ship runs OUTSIDE the server**, so it gets no service: give it the
store directories on its command line and build one over them, the way
`listening-post`'s `pagesOverDirs` does. Do not re-derive a walk.

## Shell components

The shell ships its own controls as classes, drawn from tokens, so a plugin's screen looks
like the shell's in every skin and in both themes. Use the classes; do not restyle them.
Variants are modifiers, sizes are `--sm` or the default.

### Icons

The shell mounts its Lucide sprite once at boot. Use it directly from your markup;
no shell import, icon package or network request is needed:

```html
<button type="button" class="adestia-btn adestia-btn--icon" aria-label="Add">
  <svg class="adestia-icon" aria-hidden="true" focusable="false">
    <use href="#adestia-i-plus"></use>
  </svg>
</button>
```

For vanilla JS, create the `svg` and `use` with
`document.createElementNS('http://www.w3.org/2000/svg', …)` and set the use's `href`
to `#adestia-i-<name>`. The icon is decorative: put the translated accessible name
on its control (or visible text beside it), as with `aria-label` above.
`.adestia-icon` draws at `1em`, with a `currentColor` stroke of width 2;
`.adestia-icon--sm` uses a finer stroke of width 1.75. Add
`.adestia-icon--spin` for a spinner.

Available names (the closed subset in `packages/web/src/app/icons.ts`, also listed
in `docs/charte.md` under Icons):

```text
plus, x, chevron-left, chevron-right, settings, pencil, rotate-ccw, save,
trash-2, search, folder, file-text, sparkles, plug, book-open,
sliders-horizontal, handshake, monitor, sun, moon, log-out, key-round, lock,
users, check, circle-alert, triangle-alert, info, wifi-off, refresh-cw, copy,
external-link, loader-circle
```

Use these exact kebab-case names after `adestia-i-`; other Lucide names are not
in the sprite. A plugin's declared tile icon remains its own choice.

### Controls

- **Button** — `.adestia-btn`; variants `.adestia-btn--accent`, `--danger`, `--ghost`;
  `.adestia-btn--icon` (square, **needs an `aria-label`**); size `.adestia-btn--sm`.
  Busy: put a `loader-circle` icon with `.adestia-icon--spin` in place of the icon and set
  `aria-busy="true"`. Disabled uses the `disabled` attribute.
- **Sheet** — `.adestia-sheet` (the scrim), `.adestia-sheet__panel`, `__head`, `__title`,
  `__body`, `__foot`. A centred panel; a bottom sheet under 820 px (`--breakpoint-mobile`).
- **Popover** — `.adestia-popover`: a raised panel, positioned by you (`position: fixed`,
  8 px from the anchor).
- **Empty state** — `.adestia-empty.adestia-empty--state` with `__icon`, `__text`, `__action`.
- **Loading and failure** — while a fetch runs, a `div.adestia-loading` (`role="status"`, a spinning `loader-circle` icon, then "Loading…"); on failure, an empty state with `circle-alert`, a wrapping message and a `.adestia-btn` Retry in `__action` that runs the fetch again (see the atelier and parcours plugins).
- **Field** — `.adestia-field` with `__label`, `__help`, `__error`; controls
  `.adestia-input`, `.adestia-select`, `.adestia-textarea`, and `.adestia-toggle` (a real
  `<input type="checkbox" role="switch">`). Bind help and error with `aria-describedby`,
  set `aria-invalid="true"` on the control, and put an alert icon in the error: colour is never alone.
- **Segmented control** — `.adestia-segmented` with `.adestia-segmented__item`
  (`role="radiogroup"` / `role="radio"`, `aria-checked`, `aria-label` and `title`).

**The sheet contract, for JS without React** (three lines — there is no helper, AD-8):

1. Mount `.adestia-sheet` on `document.body` (not inside your view: the shell's panes are
   transformed on a phone) with `role="dialog"`, `aria-modal="true"` and `aria-labelledby`
   on the panel.
2. On open move focus to the first focusable inside, wrap Tab within the panel; Escape and a
   click on the scrim close it.
3. On close remove the node and give focus back to the element that opened it.

## Before you finish

1. `adestia-plugin.json` parses and matches the schema above.
2. Every path it names exists.
3. The view mounts — write a DOM test. A runtime-loaded plugin gets no build
   error to save it, so a typo in an import is found by a user otherwise.
4. A `type` you draw a layout for is also listed in `types` — the shell
   matches on the claim, so a layout the manifest never claimed silently never
   draws.
5. The id in the manifest equals the folder name.
6. The plugin's id is added to the right list in `adestia.config.yaml`, or
   nothing will happen and nothing will say why.
