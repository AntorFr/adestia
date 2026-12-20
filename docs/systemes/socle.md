# Socle — the product as a whole

Adestia is a self-hosted web product that pairs a **chat with an AI agent** and **Apps**: visual modules the agent can act on and the user can see and manipulate. The agent runtime is a **coding-agent CLI** (Claude Code, GitHub Copilot CLI, Codex CLI): Adestia builds everything on top of a CLI so that a **monthly subscription** powers the whole product, never per-token API billing. One instance is **one agent, one workspace, one subscription** (the deployer's); the humans who talk to that agent share its capacity.

This page holds what belongs to no single subsystem: who the product is for, its principles and stack, its scope, the needs and journey of the whole, the navigation, the format and inventory of every screen, roles × screens, the states every screen shares, the shared decisions and their index. Stable identifiers, never renumbered: `B-n` needs, `P-n` journeys, `E-n` screens, `AD-n` decisions. The look is `docs/charte.md`; the map and invariants are `ARCHITECTURE.md`.

## Index

| Page | Holds |
|---|---|
| `docs/systemes/socle/donnees.md` | where data lives, every file on disk, rules of access, robustness, the skin entity |
| `docs/systemes/socle/qualite.md` | the register of refactoring targets R-1 to R-15, with their present state |
| `docs/charte.md` | the visual charter: direction, tokens, usages, components, thresholds, skins |
| `docs/systemes/chat.md`, `pages.md`, `plugins.md`, `instance.md`, `outillage.md` | the five other subsystems; each screen of the inventory below names its page |

| ADR | Decision |
|---|---|
| `docs/adr/0001-docs-by-subsystem.md` | AD-regime-1: the documentation is one page per subsystem, in the present tense, every decision an ADR |
| `docs/adr/0002-ad-1-no-behaviour-change.md` | AD-1 (retired): a refactoring keeps routes, shapes, keys, formats and MCP tools |
| `docs/adr/0003-ad-4-charter-extends-the-inherited-livery.md` | AD-4: the charter extends the inherited palette; shared components are CSS classes first |
| `docs/adr/0004-ad-5-every-word-through-the-locale.md` | AD-5: every word goes through the locale, skins included |
| `docs/adr/0005-ad-6-documentation-layout.md` | AD-6 (retired): the earlier documentation layout, replaced by AD-regime-1 |
| `docs/adr/0006-ad-7-behaviour-changes-kept-apart.md` | AD-7 (retired): behaviour changes found in a refactoring are kept out of it |
| `docs/adr/0007-ad-9-lucide-as-an-inline-sprite.md` | AD-9: Lucide icons as an inline sprite, vendored |
| `docs/adr/0008-ad-10-dark-palette-written-once.md` | AD-10: the dark palette is written once, with `light-dark()` |
| `docs/adr/0009-ad-11-one-request-helper-for-the-web.md` | AD-11: one request helper for the web (`requestJson`, `requestRaw`) |
| `docs/adr/0010-ad-15-a-correction-makes-the-behaviour-right.md` | AD-15 (retired): a correction makes the behaviour right, it does not invent one |
| `docs/adr/0011-ad-16-reproduce-first-then-fix-then-pin.md` | AD-16 (retired): reproduce first, then fix, then pin |
| `docs/adr/0012-ad-17-the-register-every-defect-has-a-home.md` | AD-17 (retired): every defect has a home, or a written reason |
| `docs/adr/0013-ad-18-what-stays-out-functions-not-defects.md` | AD-18 (retired): an absent function is not a defect |
| `docs/adr/0014-ad-20-proof-four-skins-two-languages-both-themes-both-widths.md` | AD-20: proof on four skins, two languages, both themes, both widths |
| `docs/adr/0015-ad-24-shell-repairs-and-their-shape.md` | AD-24 (shell): the shell's repairs and the shape of each |
| `docs/adr/0016-ad-26-debt-removals-held-by-guards.md` | AD-26 (retired): debt removals, each held by a guard |
| `docs/adr/0017-ad-27-the-server-is-gone-when-it-does-not-answer.md` | AD-27: the server is gone when it does not answer, not when the browser says offline |
| `docs/adr/0018-ad-29-retry-and-loading-are-two-shared-parts.md` | AD-29: retry and loading are two shared parts |
| `docs/adr/0019-ad-31-confirm-remove-in-the-shared-sheet.md` | AD-31: confirm Remove in the shared sheet, no `confirm()` |

Decisions of other subsystems that bind the whole product are indexed in their own page: `AD-2` and `AD-3` (the bench launcher and captures without docker) in `docs/systemes/outillage.md`, `AD-8` in `docs/systemes/plugins.md`, `AD-12` and `AD-23` in `docs/systemes/chat.md`, `AD-13` and `AD-25` in `docs/systemes/pages.md`, `AD-14` and the plugins' `AD-24` in `docs/systemes/plugins.md`, `AD-22` and `AD-30` in `docs/systemes/instance.md`.

## Who it is for

| Role | Who, when, where | Device |
|---|---|---|
| **Owner** | Installs and runs an instance: writes `adestia.config.yaml`, arms the agent's credential, chooses plugins and skin, edits settings from the browser. It is Monsieur, for three instances (Skippy, Alfred, Nestor) deployed from `k8s-home-lab`. | computer |
| **User** | Talks to the agent and works in its pages: at a desk on a computer, or on a phone from the sofa or on the move (PWA). Under OIDC several people share one instance; each has their own conversations. No route distinguishes an owner from a user: every signed-in identity can do everything. | computer and phone |
| **Agent** | The engine behind the instance: answers turns, edits the same pages with its own file tools, uses the shell tools (`rename_conversation`, `new_id`, `find_pages`), runs scheduled turns unattended. | — |
| **Calling agent** | Another agent (often another instance) delegating work through inbound MCP (`ask_<name>`), optionally called back when done. | — |
| **Developer** | A person or a night agent changing Adestia's code: builds, tests, launches it locally, captures its screens. A night agent has no docker and only a Claude token. | computer, pod |

## Principles

1. **Files are the source of truth.** Pages, notes, planif entries, app data: markdown
   (+ frontmatter) and JSON sidecars on the filesystem. The agent reads and writes them
   with its **native file tools** — no MCP indirection for its own memory. Git/ZFS/DR
   come free. No SQLite in the content path.
2. **Both hands write.** The user edits pages in a Notion-like block editor; the agent
   edits the same files. Both are constrained by the **same closed block vocabulary**
   (schema-validated). Visual uniqueness is guaranteed because *nobody* can touch the
   pixel.
3. **The CLI is a replaceable engine.** Adestia defines its own **driver interface**;
   each CLI gets an adapter. Anything a CLI may or may not offer (auth arming, usage
   metrics, MCP injection, permission events) is a **declared capability**: the UI
   renders what the driver declares, degrades honestly otherwise — never a lying zero.
4. **Extensible at runtime.** Plugins and skins are dropped into mounted directories
   and discovered at startup. **No image rebuild** to extend an instance. Presence is
   not activation: config decides what is active.
5. **Auth is a mode, not a feature.** `none` (local, single implicit user, binds to
   localhost by default), `oidc` (generic issuer, roles from a groups claim),
   `proxy` (trusted Remote-User header). Multi-user means per-user conversations and
   roles; the workspace/content remains the agent's shared space.
6. **Declarative instance config.** One config file (YAML) drives the instance:
   driver, auth mode, enabled plugins, skin, planif, limits. Env vars override
   secrets and deploy-specific values only.
7. **What the agent may do is bounded by walls, not prompts — and asking is a
   posture, not a policy.** The
   container bounds what exists, MCP servers carry their own authorization
   where an act lands, and the person's instructions say what to check in chat
   first — a good-faith convention, honest about being one. On top of that,
   `permissions.mode` chooses between `open` (nothing is asked) and `ask`,
   where the ENGINE's own judgement decides what needs a person and Adestia only
   carries the question. Adestia never judges: no lists, no rules, no gates.
8. **Extension schemas are designed first.** The plugin/skin manifests and every
   contribution point are formal, versioned JSON Schemas (`schemaVersion`) from day
   one. One source of truth, three consumers: the loader validates with it, the
   authoring skills teach with it, the public docs are generated from it. The schemas
   will churn early — that is them learning — but they are always *written down*.
9. **The agent authors its own extensions.** v1 ships authoring contracts
   (`plugin-author`, `skin-author` skills) so the instance's agent can scaffold a
   conformant plugin or skin. Dogfooding as design validation: if the skill cannot
   describe how to build a plugin cleanly, the data model is wrong.

Shape: turn events stream over SSE with a light event bus (file watcher → live refresh) and actions are plain POSTs, proxy-friendly with no WebSocket. There is one CLI session per conversation; turns run concurrently across conversations behind a configurable global cap (`maxConcurrentTurns`), because subscription limits are real. Conversations are rich JSONL transcripts under `data/` with a per-user index, so replay is faithful, not text-only. Every agent turn goes through a single spawn path that applies the driver env contract.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript everywhere (Node ≥ 22, **npm workspaces** monorepo) | one language for core, front and third-party plugins; Claude Agent SDK is first-class TS; Copilot CLI is itself npm. npm workspaces rather than pnpm: it ships with Node, so contributors and CI need nothing installed — the extra tool earned nothing here |
| Server | Fastify | TS-native, fast, encapsulated plugin system that maps well to Adestia's plugin host |
| Frontend | React 18+ + Vite | the block-editor ecosystem and the plugin-author audience are there |
| Block editor | **Milkdown** (ProseMirror + remark) — decided by spike 1, see `spikes/editor/VERDICT.md` | byte-identical round-trip proven; same remark grammar as the renderer (one grammar, two consumers — drift eliminated structurally); wrapped behind a Adestia editor interface, Tiptap spike kept as proven fallback |
| Content pipeline | unified/remark + directives (`:::block`) + wikilinks, schema-validated at the mdast level (shared by renderer, editor and agent skill); DOMPurify in depth | ONE parser both sides — two parsers means drift |
| Drivers | `claude-code` (Agent SDK TS), `copilot-cli` (pinned binary, JSONL), `codex-cli` | the engines the product drives, each behind the driver contract (`docs/systemes/chat/moteurs.md`); Copilot's `--acp` (Agent Client Protocol) stays an alternative transport |
| Testing | **Unit tests from the first package** (Vitest) + spike harnesses promoted to permanent suites: content-engine round-trip conformance, driver fake-binary suites (BYOK mock provider for Copilot), plugin DOM-mount tests | tests are scaffolding laid with the foundation, not retrofitted; every markdown/editor/driver dependency bump re-runs the conformance gates |
| Packaging | Docker image + compose; `npx` for bare-metal local | the two self-hosting front doors; Helm stays in the deployer's own charts (out of the product) |
| License / repo | MIT, public from day one (github.com/AntorFr/adestia), docs in English | early adopters follow from the first commit; npm scope `@antorfr` |

## Scope

The product is the chat (streamed, multi-conversation, per user) with its engine contract, the content engine and block editor, runtime plugin and skin loading with schema-first contracts, the authoring skills, driver auth arming and refresh, usage and quota surfaces per driver capability, model switching, the live turn counter as a capability-gated bonus, scheduled agent turns from notes, inbound MCP (`ask_<agent>` async jobs), attachments, the auth modes `none`, `oidc` and `proxy`, and a responsive PWA.

Out of scope, never built or kept for later by the owner:

- a desktop app; per-user CLI credentials; real-time collaborative editing (single writer per page, with conflict surfacing, is enough); a Helm chart in the product (the deployer's own charts); static bearer authentication; porting every predecessor plugin;
- an offline screen and a cache of pages for offline reading (the banner of E-32 says the server is gone, `B-19`); toasts; the empty states of E-4 and E-7;
- deleting a conversation (`deleteConversation` has no screen; the archive serves to audit), the engine's permission UI (the `ask` posture), a cost view (the token counter per conversation suffices), `adestia init`, and the half-built items of `.agent/status.md` (usage and quota display, Copilot permission plumbing, the editor embedded in plugins without attachments);
- running the Copilot and Codex engines for real in the tests: their real runs stay manual;
- deployment: the product's repository does not own `k8s-home-lab`.

## Needs

Each need names the journeys it serves.

- **B-1** — The product's stable surface is held: routes, API shapes, configuration keys, file formats (`docs/systemes/socle/donnees.md`), MCP tools and the words a user reads change only through a need that says so (`AD-1`, retired, held a refactoring to this). The one contract change that touches skins is additive and only for words: the shell hands a skin's module the instance's locale as an extra, optional input (`AD-5`); a skin that ignores it works unchanged, including skins from `extensions.skinsDir` or `extensions.sources`. *(all journeys)*
- **B-13** — Every defect of the register is either repaired with a test that failed before, or leaves the register as *not reproduced*, or is kept as a known defect with its reason; none disappears unwritten (`AD-16`, `AD-17`, both retired). The defects still open are lines of `.agent/status.md`. *(all journeys)*
- **B-15** — A changed behaviour is written in `CHANGELOG.md`, and in the journey or screen that states it, in the same task. *(all journeys)*
- **B-16** — A repaired screen shows right under the four skins, in `en` and `fr`, in both themes, at desk and phone width (`AD-20`); a word the user reads is in their language, except data the author wrote and the sentences the server builds for a schedule note's problem or a listening-post line (P-12 step 6, kept as known defects). *(all screens)*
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
  is removed and no navigation target changes (`B-1`): no two backs lead to the
  same place.
  *(P-11)*
- **B-10** — Each skin keeps its identity — palette, fonts, hero, crest, scheme, and its
  persona's voice and register in its own words — and every
  screen is legible and unbroken under each of the four skins. *(all journeys with a screen)*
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

## Journey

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

## Navigation, format and inventory of the screens

The screens are drawn by one React shell. The components, classes and routes are named so they can be searched; a screen is checked against this page and its subsystem page.

### Format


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

### Navigation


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
| `#/page/<path>[?store=<id>]` | E-4 Page (an address naming a folder and no page opens the folder route instead: no page stands for its folder) (E-7 when `type: collection`, E-29 when `type: meals`, a plugin layout for other claimed types); E-8 when the server refuses |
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

### Inventory

Every screen has one line; its component files, its states and its details are in the page named in the last column.

| E-n | Name | Route or where it opens | Page |
|---|---|---|---|
| E-1 | Gates | instead of the shell, before `/api/instance` answers or when it refuses | `docs/systemes/instance.md` |
| E-2 | Home | `#/` | this page |
| E-3 | Section | `#/section/<folder>` | `docs/systemes/pages/ecrans.md` |
| E-4 | Page (reader and editor) | `#/page/<path>` | `docs/systemes/pages/ecrans.md` |
| E-5 | Page properties popover | `settings` on the frontmatter strip in the editor | `docs/systemes/pages/ecrans.md` |
| E-6 | Block settings popover | `settings` on a block bar in the editor | `docs/systemes/pages/ecrans.md` |
| E-7 | Collection page | a page with `type: collection` | `docs/systemes/pages/ecrans.md` |
| E-8 | Missing page | `#/page/<path>` refused (404, 401/403, other) | `docs/systemes/pages/ecrans.md` |
| E-9 | Settings mosaic | `#/settings` | `docs/systemes/instance.md` |
| E-10 | MCP servers | `#/settings/mcp[/<name>]` | `docs/systemes/instance.md` |
| E-11 | Instructions, redone (`adestia-bibliotheque`) | `#/settings/instructions[/<path>]` | `docs/systemes/instance.md`, `docs/systemes/instance/bibliotheque-ecrans.md` |
| E-12 | Catalogue pop-in, removed (`adestia-bibliotheque-plugin`) | `Catalogues` button in E-11 | `docs/systemes/instance.md` |
| E-40 | Component page | `#/settings/components/<catalogue>/<kind>/<name>` | `docs/systemes/instance/bibliotheque-ecrans.md` |
| E-41 | Import sheet | **Importer** on E-11 | `docs/systemes/instance/bibliotheque-ecrans.md` |
| E-42 | Catalogues window | **Gérer les catalogues…** in the **⋯** menu of E-11 | `docs/systemes/instance/bibliotheque-ecrans.md` |
| E-13 | Delegations | `#/settings/delegations[/<id>]` | `docs/systemes/instance.md` |
| E-14 | Configuration and restart | `#/settings/config` | `docs/systemes/instance.md` |
| E-15 | Cog menu | ⚙ in the canvas header, any screen | `docs/systemes/instance.md` |
| E-16 | Chat rail | always (left; full screen on a phone) | `docs/systemes/chat.md` |
| E-17 | Permission question | above the composer while a turn waits on a permission | `docs/systemes/chat.md` |
| E-18 | Signature sheet | a signature card in the thread, opened | `docs/systemes/chat.md` |
| E-19 | Problems band | top of the canvas body, any screen | `docs/systemes/socle.md` |
| E-20 | Inactive app | a plugin route whose plugin has no view | `docs/systemes/plugins/ecrans.md` |
| E-21 | Offline screen | the cached shell opened without network | `docs/systemes/socle.md` |
| E-22 | Todo (and task sheet) | `#/todo`, folders `todo`, `taches` | `docs/systemes/plugins/ecrans.md` |
| E-23 | Planif | `#/planif` | `docs/systemes/plugins/ecrans.md` |
| E-24 | Journal | `#/journal…`, folder `journal` | `docs/systemes/plugins/ecrans.md` |
| E-25 | Atelier | `#/atelier…` (no tile; reached from a folder) | `docs/systemes/plugins/ecrans.md` |
| E-26 | Voyages | `#/voyages…`, folder `voyages` | `docs/systemes/plugins/ecrans.md` |
| E-27 | Listening post | `#/listening-post…`, folder `veille` | `docs/systemes/plugins/ecrans.md` |
| E-28 | Parcours map | `#/parcours/<path>`, and the `:::parcours` block | `docs/systemes/plugins/ecrans.md` |
| E-29 | Meals page layout | a page with `type: meals` | `docs/systemes/plugins/ecrans.md` |
| E-30 | Scan overlay | composer button "Scan barcodes" | `docs/systemes/plugins/ecrans.md` |
| E-31 | Project-management blocks | `:::timeline` and `:::subproject` blocks in a page | `docs/systemes/plugins/ecrans.md` |
| E-34 | Block gallery | **Add block** in the editor bar, or "Browse" at the foot of the `/` menu | `docs/systemes/pages/ecrans.md` |
| E-35 | Block data form | **Edit data** in E-6, or after an insertion from E-34 | `docs/systemes/pages/ecrans.md` |
| E-38 | Create (buttons and sheet) | the **+** button beside Ask on E-2 and in the header of E-3; the entries as buttons in the empty states | `docs/systemes/pages/ecrans.md` |
| E-36 | New from template | **New from template** in the header of E-3; also from the **+** of E-38 | `docs/systemes/pages/ecrans.md` |
| E-37 | Plugins | `#/settings/plugins`; tile on E-9 | `docs/systemes/plugins/ecrans.md` |
| E-39 | Folder settings | **Folder settings** in the header of E-3 (reached from the **Folder** link of E-4 on a replacement page, or of the shell on a plugin's screen that owns the folder) | `docs/systemes/pages/ecrans.md` |
| E-synthese-1 | Project summary | a page with `type: project-summary` | `docs/systemes/pages/ecrans.md` |
| E-synthese-2 | Table settings | **Table settings** in the header of E-synthese-1 (shown where the page can be written) | `docs/systemes/pages/ecrans.md` |
| E-32 | Offline banner | above the open screen, whichever it is, while the server does not answer (it pushes the screen down, it does not cover it) | `docs/systemes/socle.md` |
| E-33 | Remove-server confirmation | **Remove** on E-10 | `docs/systemes/instance.md` |

### Roles × screens × actions

No route distinguishes an owner from a user: `packages/server/src/auth.ts` resolves an
identity (`none`, `proxy`, `oidc`) and, under OIDC, only checks `allowedGroups` to **admit**
it; there is no role. Any signed-in identity can do everything. So the Owner and User
columns are the same except where the instance's configuration decides what exists.

The rows of the screens of the other subsystems are in their pages; the socle's are:

| Screen | Owner | User | Agent (what it touches that shows here) | Calling agent |
|---|---|---|---|---|
| E-2 | open tiles, arrange, ask; **+** (E-38) drawn whenever its list is not empty | same | writes the brief, the pages behind tiles | — |
| E-19 | read | same | background trouble from its scheduled turns | — |
| E-21 | sees the fatal gate (E-1) when the shell is opened from the cache with no network | same | — | — |
| E-32 | sees it; nothing to do | same | — | — |

### States

The states every screen shares come from the shared parts (`Loading`, `Failure`, `EmptyState`, `Sheet`, `Button`; `AD-29`): a loading row while a fetch is in flight, a failure block with **Retry** where retrying can help, a shared empty state, the offline banner above every screen once the shell is open. A screen's own states are in its subsystem's page; the socle's are:

| E-n | Has | Lacks |
|---|---|---|
| E-2 | loading (`.adestia-loading`, spinner and translated Loading…), normal, shared empty state (after ready; with the entry buttons (New folder…) and the line of E-38 (c), or unchanged on a read-only root), with/without brief, **+** beside Ask (E-38), with/without hero, Arrange mode | — |
| E-19 | background trouble, refused, degraded, an icon per kind; absent when nothing | — |
| E-21 | the fatal gate drawn, with a wifi-off icon when the failure is a thrown fetch, and the browser's network error | an offline screen (never built: B-19 is a banner, E-32) |
| E-32 | absent (the server answers: nothing drawn, no reserved height), shown (the server does not answer), gone (the first probe or call that is answered); empty, loading and error do not apply: it is the error display itself | — |

## Screens of the socle

E-2 is the home, E-19 the problems band above every screen, E-21 the shell opened from the cache with no network, E-32 the offline banner. The home composes the greeting (or the skin's `hero` slot), the ask bar, the agent's brief, the Domains mosaic and the **+** of the creations (`docs/systemes/pages/ecrans.md`, E-38); the journey is P-4. The problems band lists background reading interrupted, extensions refused, running with something missing, and a stray `app:`. E-21 is not built as a screen: the service worker serves the cached shell, which fails its first call and shows the fatal gate of E-1 with a `wifi-off` icon and the browser's network error.

### E-32 — the offline banner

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
offline as today; opened with no network, the cached shell fails its first call and shows E-1 fatal (wifi-off): the banner exists only once the shell has passed the gates, so E-32 and E-21 never show together.

### Loading and failure, shared by the shell and the plugins

One loading row: `.adestia-loading` (`role="status"`, a spinning `loader-circle`, "Loading…").
One failure block: `.adestia-empty.adestia-empty--state` with `.adestia-empty__icon`
(`circle-alert`), `.adestia-empty__text` (the message) and, in `.adestia-empty__action`, a
`.adestia-btn` **Retry**. A plugin screen writes those classes itself (AD-8: it imports nothing
from the shell). The plugins reuse it.

Any Retry (E-4, E-8, E-10, E-11, E-13, E-16, and the plugins' E-25, E-28) behaves alike: the failure block gives way to the loading row for exactly what it replaced (E-16: the list or the thread, whichever failed), never two at once, and the button cannot be pressed twice. This paragraph is the single rule; no row restates it. Page to page (E-4): the first page stays on screen exactly as it is (an editor keeps its text), and nothing signals the wait but the address; a later click supersedes the earlier one; the second page replaces the first when it answers; if the second fails, the failure block (E-8) replaces it. A 5xx on E-3 or E-9 is not said in this tranche: the loading row of E-3 keeps turning and E-9's tile has no count; the offline banner says only a cut server (P-16 (3) names E-32 for that alone).

Words: the loading row says "Loading…" (`fr` "Chargement…"); **Retry** is `fr` "Réessayer". The failure sentence is the server's own `error` when it sent one, else "Request failed (%n)" (`fr` "La requête a échoué (%n)"; status 0: "The server is not responding" / "Le serveur ne répond pas", the same words as E-32's banner), never a raw `fetch failed`. A 404 or 401/403 on E-11 or E-13 shows the server's own sentence when it sent one, else the generic "Request failed (%n)"; a server sentence stays as the server wrote it (it may be in English on a `fr` instance: the server's words are not translated here). A very long page address in E-8 wraps the same way.

The plugins' failure sentences are their own, listed below (`docs/systemes/plugins/ecrans.md`); the server's `error` is not shown by a plugin, and the rule above about Retry and the loading row applies to them unchanged.

## Quality and data

The register of refactoring targets is `docs/systemes/socle/qualite.md`; where the data lives and what each file is, `docs/systemes/socle/donnees.md`; the look, `docs/charte.md`.
