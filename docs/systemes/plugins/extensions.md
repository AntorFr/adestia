# Plugins — the extension system contract

What a plugin or a skin may declare, how the shell loads it, and the rules the core keeps toward
it. The page of the subsystem is `docs/systemes/plugins.md`; the grammar of the blocks a plugin
contributes is `docs/systemes/pages/grammaire.md`. Everything a plugin contributes is **declared
in its manifest** and loaded at runtime; nothing is scanned by filename convention at build time.

## Manifest and loading

- **Manifest facets** (`adestia-plugin.json`): `view`, `blocks`, `layouts` (whole-page renderings
  for the frontmatter `types` the manifest claims), `chrome` (composer buttons, settings entries
  and modals as declarative data the shell renders), `styles: [...]`, lazy entry points, server
  `api`, agent contract (`skills`), `mcpServers`, `bin`, `setup`, `types`, `secrets`, `mcpAccess`,
  `absorbs`, `creations`, `templates`, `gallery`, `dataFiles`. The manifest and every facet
  validate against the versioned JSON Schemas of `packages/schemas`; a plugin declares
  `contract: N` and the shell refuses loudly what it cannot honour.
- **Factory pattern.** A module exports `(api) => contribution`, with the API injected. The API is
  complete and versioned; the contract requires a **DOM-mount test** per plugin, because a
  runtime-loaded plugin gets no build error to save it.
- **ESM at runtime.** The shell `import()`s only ACTIVE plugins from `/plugins/<id>/web/*`, served
  under session auth by default (public is opt-in). Shared dependencies (React, the design system,
  the sanitizer, the content engine primitives) are published through an **import map**;
  everything else is vendored by the plugin. A heavy optional chunk (the scan decoder, about
  450 kB) is pre-bundled ESM inside the plugin folder, loaded by `import(new URL('./x.js',
  import.meta.url))`: no hard-coded build entry, no `window.*` delivery channel.
- **CSS.** Stylesheets are listed in the manifest and injected and removed by the shell, never
  imported from a module. The design tokens are a published, linted API (AD-14).
- **Three bundle targets, resolved at boot.** Views and chrome load into the launcher, block
  modules into the content engine (which waits for the active plugins' blocks before its first
  render), and layout modules into the page screen, which matches a page's frontmatter `type`
  against the claims.
- **Kinds.** `app` (a domain, usually with a tile and a route), `feature` (everywhere, no domain),
  `tool` (no interface: it contributes no vocabulary, only MCP servers and skills), and `core`
  (always on). A block that must work everywhere ships as a `feature`, not as an `app`: `parcours`
  is one, "a route has no domain and no tile".
- **Helpers stay copied** (AD-8): a plugin imports no shell code; it reads the shell's tokens and
  component classes by name (AD-14).

## Skins

A skin has the same discovery as a plugin, with one active (`extensions.skin`, a value, not a
list). A skin is tokens, narrow hooks and assets (the favicon and the web manifest, served before
boot). A skin never changes a plugin's words.

## Authoring skills

`plugin-author` and `skin-author` ship with the product; the instance's agent scaffolds and
validates extensions against the same schemas the loader enforces. `schedule-author` carries the
authoring contract of scheduled notes (P-12).

## Delivered skills have one name

A plugin writes its skill under a bare name. Delivery namespaces the folder as
`<plugin-id>-<skill>`, so two plugins may both ship an `author`, and the core rewrites the
frontmatter `name` to match that folder. The namespaced folder wins with no exception, including
when the plugin id and the skill name coincide: an exception would make the name unpredictable
exactly where it must be written down.

## Secrets are declared by name

A manifest lists the names its server side needs; the value lives in the instance's configuration
and the core hands each API exactly what it declared and the instance holds. Two plugins needing
the same key declare the same name and it is rotated in one place. A declared secret the instance
lacks is ABSENT, not empty, and the plugin still mounts, reported as **degraded**. A refusal
means the extension is off; a degradation means it runs with something missing. A plugin runs
inside the server and already receives `dataDir`, so the declaration protects against a mistake,
not against a malicious plugin.

## MCP access is declared by name, handed per request

A plugin whose server side must act on an MCP server AS THE PERSON who calls it lists that
server's name in `mcpAccess`, on the model of `secrets`. The core gives its `api` module a
function `mcpAccess(request, server)` that answers `{ url, token }` for a declared server the
caller has connected to, and `undefined` otherwise (a server never declared, or one this person
never connected to; the plugin cannot tell the two apart and need not). The access is the
CALLER's, read from the request at each call (`mcp-signin` keys, minted on demand), so two people
get two tokens and a plugin asks per request rather than keep what it got. A server that is
declared but absent from the instance, or not `signIn: oauth`, makes a degraded plugin named at
boot (`missing-mcp-server`, `mcp-server-not-oauth`); the plugin mounts and `mcpAccess` answers
`undefined` for it. The field is `mcpAccess`, not `mcpServers`, which already means the servers a
plugin BRINGS (objects with a command or a URL).

- No core route ever returns the token to the browser; a plugin's `web/` reads its own endpoint.
- The function returns `{ url, token }`, not headers: the scheme is the plugin's to write.
- What a plugin does WITH the access (a consent step, a vendor header, an error code) is
  site-specific and lives in a site plugin, never in the core.
- Two small surfaces serve a plugin that sends a person to connect: `/api/mcp/signin/<server>?then=/path`
  goes on to that path of the same site once connected (never after a failure, never anywhere
  else: a single relative path, no scheme, no `//`, no backslash, no whitespace), and the page
  that ends the sign-in announces `{ server, ok, problem? }` on the `BroadcastChannel` named
  `adestia.mcp-signin`, success or failure, so open pages update an indicator without polling.

## Owning a folder

- **`absorbs` is a NAME, not a path.** A plugin declares the folder its tile already stands for, so
  the same content is not offered twice. It matches wherever that run of segments sits, covers
  everything beneath it, matches segment boundaries only, and only while the plugin is ACTIVE.
- **`holds`.** A plugin may implement `holds(folder)`: matching a name anywhere claims namesakes
  too, and the plugin's own listing can tell a namesake from the real thing. Silence means yes.
  `holds` is not read on a folder declared by `app:`.
- **Ownership is a routing rule.** The shell resolves ownership in one place (`app/owners.ts`): it
  knows WHICH plugin owns a folder, and the plugin's optional `routeFor(folder)` says WHERE it keeps
  it. The rule applies to the links the shell draws AND to the `/section/` route, which hands over
  to its owner. A plugin that answers nothing gets the generic section; an answer outside the
  plugin's own route is dropped. **Answering IS claiming**, which lets an app with no folder name
  own paths (the atelier answers from its listing, because a folder is a workbench when a workbook
  is filed in it). Declared beats known: a plugin volunteering never takes a folder another one
  claimed. The home's brief follows the same resolution.
- **A folder can DECLARE its app** (`app: <id>`, in the frontmatter of its index page). It is read
  on a TOP-LEVEL folder only and is hereditary. Written deeper, or naming a plugin this instance
  does not run, it is reported (`strayApp`) and never obeyed. The ladder on opening a folder:
  declared by `app:`, else claimed by a plugin's `absorbs` (the most specific claim wins), else the
  folder's single page of a type the owner claims, else the shelf.

## One breadcrumb

A view PUBLISHES where it is (`api.trail`) and the shell draws it in the one place a breadcrumb
belongs, dropping the crumbs that repeat Home or the app's own root. The trail is cleared on every
navigation: a screen that says nothing gets the app's name alone.

## Addresses

An address is READ by people, so it says as little as it can. The short form is a NAME the
plugin's own listing resolves (`#/voyages/baden-2026`), never an id somebody has to allocate, and
it is used only where the listing PROVES it unambiguous: a name taken twice falls back to the
path. The shell's own routes encode segments and leave slashes alone. Every shape ever written
keeps being read: a bookmark, a link the agent put in a page. What changes is what is written, not
what is understood.

## Extension sources

An instance declares where else to look:

```yaml
extensions:
  sources:
    - repo: https://github.com/AntorFr/adestia-plugin-truc
      ref: v1.0.0
    - dir: /mnt/plugins-perso
```

A git source is fetched into `<dataDir>/extensions/<name>`; a `dir` source is a mounted folder.
Either way what comes out is a DIRECTORY handed to discovery beside the bundled one, so serving,
APIs, skills, vocabulary and activation cannot tell where a plugin came from.

- **Not a marketplace.** No index, no search, no install verb, no name resolution: a source is an
  address the operator wrote.
- **Not an auto-updater.** `ref` is required and has no default; a branch is a legitimate ref but
  has to be typed. Fetching a repository is running its code in this process.
- **Not a boot dependency on the network.** The checkout lives in `dataDir`. A forge that is down
  costs the refresh: the instance starts on the copy it has and reports it as degraded, naming the
  commit. Only a FIRST fetch can fail outright, and it is refused by name.
- **Not a way to replace what the image ships.** The bundled directory is read first and the first
  root to provide an id keeps it; the loser is named at startup.
- **A root that IS one plugin** (its manifest at the top) is named BY that manifest; the id stays
  checkable, because it is the word written in `apps:`, and two roots claiming it are reported. In a
  directory of plugins the folder name wins over a manifest id. A repository whose root is not a
  plugin has its `bin/`, `cmd/` and `internal/` passed over in silence, and may carry several
  plugins, of which `apps:` decides which is on.

## A page type can be drawn by its plugin

A manifest pairs `types` with a `layouts` module, and a page carrying a claimed type opens as what
it is rather than as the prose of a file. Two halves that never restate each other: the claim is
data because the server reads it and cannot execute a browser module; the drawing is code because
a manifest cannot hold a component. Discovery reports two plugins claiming one `type` at boot.

- **A layout owns the READING posture, never the document.** The pencil opens the markdown, so a
  wrong date in frontmatter is corrected on the page itself, in the editor every other page uses.
- **A layout composes with the body**: it is handed the rendered page as `children`.
- A type nobody claims, or one whose plugin is off, falls through to the ordinary reader.

Which plugin draws a whole PAGE of a given type keeps its own ranking: app, then feature, then core.

## Block resolution and the page authoring contract

- A block name that several plugins claim resolves per page, by `from=` then by domain, features
  and core: `docs/systemes/pages/grammaire.md` (« Resolving a block name across plugins »). The
  core PROVIDES the generic vocabulary and a plugin OVERRIDES it inside its domain only; no
  agreement between plugins is required, a body is always carried even where it is not drawn, and
  a mismatch is a warning and a visible notice on the block, never a locked page.
- A block that writes data (a checkbox that writes `done:` in ANOTHER page) is a block of its own,
  belonging to whoever owns the data; reading is a `list`. A contributed block leaves with its
  plugin: a page that carries one opens read-only, with a diagnostic, where the plugin is off.
- The **page-authoring contract** is shared across plugins: the `page-author` core skill names
  three ways a plugin finds its own pages (`type:` dispatch, a reserved workspace folder, a
  sibling asset found by convention), and manifests declare the `type` values their code
  dispatches on (`types: [...]`). `title` and `ico` stay documented rather than schema'd: the core
  reads `title` mechanically, `ico` is a convention, and a schema would fix a vocabulary this
  system leaves open.

## Portability

The architecture hosts content-only contracts, API-only tools, full apps and heavy chrome
capabilities (barcode scan with a camera and a lazy decoder) without a rebuild. Porting every
predecessor plugin is not a goal; being able to is.

## Enabling and refusing

Being present is not being active: a plugin is named in `extensions.apps`, `extensions.features` or
`extensions.tools`. A plugin refused at boot (an invalid manifest, a duplicate id) or in the
browser (a module that would not import) is listed on E-19 under "Extensions refused"; a refused
skin is only logged. The owner turns plugins on or off from E-37 (AD-plugins-1 to AD-plugins-3),
and a restart applies the change.
