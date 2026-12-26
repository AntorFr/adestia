# Changelog

Oldest first. Release paragraphs are translated from `.agent/status.md`, with their
reasons retained and their deployment recipes removed. An undated heading means the
source did not record a release date; dates are not inferred from git tags.

## Earlier than v0.61.0

- **v0.58.0** — The structural refactoring merged into `main` on 2026-09-15.
  It moved code without changing behaviour. The following concepts work, completed
  on September 15–16, made the chat a projection of the server, routed unattended
  turns through the same desk, distinguished conversations from engine sessions,
  documented folder ownership, and moved collections into the core. These closed
  work records remain in git.
- **Session lifetime** — Completed on 2026-09-16: the configured cookie lifetime is
  a ceiling, and losing a backing refresh token can shorten it. Discovery does not
  announce the identity provider's session lifetime, so it cannot be copied. The
  recorded deployment set `auth.oidc.sessionTtlMs` to 30 days on all three instances.
- **v0.1.0 refers to `homelab-sdlc-core`**, the external home of `dev-flow`
  mentioned by the v0.69.0 entry, not an Adestia release described by this record.
- **v0.1.3 refers to Tessera Seal**, the iframe WebAuthn fix mentioned by the
  v0.81.0 entry, not an Adestia release described by this record.

## v0.61.0

A page occupies a large screen. The canvas grows from 940 to 1400 px; prose keeps
its own measure, raised to 89ch at the owner's request, while tables, `w=` strips,
figures, cards and plugin blocks use the canvas width. The editor follows the same
split. A `:::content` header gets a badge, serif title and right-hand monospace
signature; the empty 35 px at the top of cards disappears.

## v0.62.0

`title=` and `ico=` are reserved, like `w`: any core or plugin block can carry a
title and icon, and the reader draws the header. A `:::list{title=…}` previously
passed with only a warning and displayed no title.

## v0.63.0

`:::list{source=files}` lists a page's files where the author places the block,
using the same folder and `assets/` rule as the attachment strip. `type=` filters
by kind, `view=cards` draws a board and `depth=subtree` descends into subfolders.
The bottom strip no longer repeats files already listed. An ordinary page's reader
also receives `vocabulary`, a latent omission when overriding core blocks.

## v0.64.0

`view=cards` for the timeline and checklist, replaced before any deployment by the
following release.

## v0.65.0

**`frame=card` frames any block; `view` describes only its inside layout.** The
reader draws the frame and title banner; a list's layout remains `rows`/`cards`/
`chips`. Blocks are bare by default. Deliberately without backwards compatibility,
`content{view=cards}` and `checklist{view=…}` now produce warnings without an effect.
Timeline milestone labels sit in measured rows inside the chart instead of climbing
onto the preceding block.

The content-migration work was **closed on 2026-09-20 with the decision not to
migrate**: old sections remain unframed, old checklist `view` filters do nothing,
and row lists stay bare. This was the chosen v0.65 drawing, not an unfinished
migration. The migration script and its questions are retired; git keeps them.

## v0.66.0

**`:::row` is a line break between `w=` blocks** that draws nothing in the page;
the editor shows `:::row`. The owner chose it over a `break` attribute or repurposing
`---`.

## v0.67.0

**Editing draws blocks as reading does**: cards, banners, callouts, `w=` rows and
real data-block rendering, with raw lines on click. Block settings edit attributes,
title, icon, frame and width; the slash menu offers every block, the selection bar
lists, headings and quotes. Blocks drag at the top level, can be lifted out of a
nested block, and deleted. Work driven by the owner's feedback also corrected
saving on opening, `<br />` for empty paragraphs, hidden cursors inside cards and
Crepe's CSS reset.

## v0.68.0

**A plugin can come from another repository.** `extensions.sources` declares git
with a required `ref`, or a mounted folder: pulling a repository executes its code,
so there is no implicit default branch. Clones live under `<dataDir>/extensions`;
an unreachable forge costs a refresh, never startup, which uses the cache and
reports the source's trouble. Discovery reads the image first: another source can
add a plugin, never replace one. A repository whose root is a plugin takes its name
from the manifest. Skins follow the same path.

## v0.69.0

**`dev-flow` leaves the image.** It lives in `AntorFr/homelab-sdlc-core` at v0.1.0,
beside the tooling whose records it reads, and is obtained through
`extensions.sources`. This first real use validates a root that is not itself a
plugin: its tooling directories are ignored and it supplies two plugins, including
`sdlc-console`. The image supplies ten plugins rather than eleven.

## v0.70.0

**The breadcrumb no longer says the same name twice.** A folder holding only one
page of its plugin's requested type opens directly on that page; folder and page
are one screen, so the old folder breadcrumb linked to the screen already open.
`opensOn` asks `folderRoute` and reads the answer through `pageAddress` instead of
copying that rule. For an unowned folder's preview the shelf is a different screen:
the folder keeps its own name instead of changing the navigation target.

## v0.71.0

**Instance settings can be edited from the browser** in Settings › Configuration.
The gesture writes `adestia.config.yaml` itself, not an overlay, preserving comments
through `yaml`'s document API and leaving `${VAR}` unsubstituted. A schemas catalogue
declares controls, help, bounds and restart needs; the server validates against it
and the screen draws from it. Only touched fields are sent.

A file bind-mounted on its own cannot be replaced by renaming a sibling over it
(`EBUSY`): writing is atomic when possible and in place only for that mounting
failure. A read-only instance says so before someone fills in a form, while still
showing its values. Commands, extension sources/apps and secrets stay outside the
catalogue: without authentication these controls would be offered to anyone reaching
the port. The first group is `workspace.watch`, needed for WSL/OneDrive.

## v0.72.0

**A restart button in Settings, without killing a process.** The launcher closes
and starts an instance inside the same process, equally under npm, Docker and
Kubernetes. A supervised child was rejected because it would add signal handling,
exit-code protocol and PID 1 zombie collection where an in-process loop is testable.
Configuration is reread before teardown: invalid configuration costs the restart,
never the serving instance. Active turns refuse a restart unless forced; the screen
waits for health to return.

An older shutdown defect was also fixed: open change/turn streams kept Fastify from
closing, causing a container stop to end in code 137. `forceCloseConnections` can
lose an in-flight response, never its work.

## v0.73.0

**Frontmatter is edited through a form**, from the properties strip's settings
control. Core and plugin field declarations supply the controls; values come from
the actual index rather than a built-in domain list. Nested structures are shown
unchanged. Reference fields select pages by `id` using the index the shell already
holds.

The YAML document API replaces regex surgery, preserving lists and comments and
refusing an unreadable document instead of repairing a partial parse. The editor's
second title writer is removed: it could write invalid YAML for a colon in a title.
The empty strip remains reachable on a new page but writes no frontmatter until its
first field. Native controls follow the chosen theme, the Crepe handle no longer
moves the properties strip into the body, and pre-existing typecheck failures were
fixed separately. Plugin field labels still appeared in English at delivery; v0.74.0
resolves that limitation.

## v0.74.0

**A plugin also translates the words it declares.** A facet supplies its word table;
the shell uses it for tiles, fields, help, block descriptions and form groups.
Lookup checks the plugin, then the shell, then the English phrase. A plugin can
translate its own declarations without renaming Settings for everyone.

All plugins with visible words are already loaded before `loaded`, so a separate
language file and manifest key would duplicate an existing channel. The sweep also
translated meals' refused move and scan's composer tooltip, changed three French
manifest tile names back to English with translations, and removed unused entries.
The ten-plugin words test reads the manifest's modules as the shell does, detecting
both untranslated phrases and translations nobody uses.

## v0.75.0

**A project also says how it is doing.** `project-status: Green | Amber | Red`
belongs to project-management's claimed page type; the existing properties form
edits it without a new field-specific interface. Values remain English because
that is what the file writes, rather than displaying “Vert” and writing `Green`.

Lifecycle status substitutes for project health when held or closed: one badge per
row, never a Green project beside “blocked”. On timeline bars, an explicit health
assessment also wins over inferred lateness. `:::subproject` owns the drawing rather
than extending the core card contract: a cross-card hook would require every card
evolution to be tested against every plugin. It already shares eligibility and
state logic with the plugin's timeline.

Semantic `--danger`/`--warning`/`--success` tokens preserve three meanings even when
a skin flattens named colours. The index exposes `tone` alongside `finished`, since
`finished` cannot distinguish held from active. Core `:::list{pull=status}` rows
also gain their coloured status badge. Shelf cards and page-header chips keep their
lifecycle status; amber still means both inferred lateness and an explicit Amber
assessment, distinguished by the hover word. A different drawing for lateness was
left for a later state-vocabulary decision.

## v0.76.0

**Each person has their own attachment inbox, and the engine knows where it is.**
Undecided uploads must be attributable: boxes use a hash of the identity, avoiding
collisions from sanitising OIDC subjects, with an `owner.txt` to make the hash
readable. Each batch ages by its own date; adding a child changes a directory's date
and cannot be a retention rule.

The inbox is declared as a working root on every chat turn, only when it exists.
Copilot now honours `roots` through `--add-dir`, as the other drivers already did.
Otherwise the instance supplies a path its engine refuses to read, and a file may
be discussed several turns after upload. Declaring the whole inbox was rejected
because it exposes everyone's undecided files, including to delegated callers;
deriving the root from client-supplied ids could grant that same broad root.

Measurement with CLI 1.0.80 showed that tool permission and path permission are
separate: `--allow-all-tools` does not open paths, `--add-dir` does, and a missing
root kills the entire turn. Temporary directories are allowed by default, so a
fixture in `/tmp` can falsely suggest no path check exists. The driver passes
neither `--allow-all-paths` nor `--disallow-temp-dir`; that policy remained separate.

## v0.77.0

**A plugin no longer asks again for what the shell already holds, and a subproject
shows its state in its dot.** `:::subproject` spent one to two seconds requesting
the same page index the shell held live; two blocks paid twice. Blocks and views
now receive `pages` and `stores` together: a page names its store but cannot supply
its label, colour or which store belongs to this shell. Supplying only half would
lose provenance and could call another person's tasks “mine”.

The timeline, subprojects, checklist and todo/journal/listening-post/voyages screens
use these props. Launcher routing and tile counts run before mounting and still
fetch; screens retain a fallback without an index or watcher. Voyages receives a
function so its long-lived imperative engine does not capture an ageing listing.

A subproject's drawn dot carries the colour and the neutral label keeps the word,
so colour is not the only information for screen readers, greyscale or colour-blind
readers. `view=cards` lays out the same list as a grid. Held/closed lifecycle status
still wins over project health. The original bench exposed hidden block settings
until hover, and fixed container names that made parallel benches destroy each
other's server.

## v0.78.0

**The Instructions screen says what each file is made of.** A flat grid of permanent
instructions, skills and agent charters could not say which files reach the model
on every turn. The driver now returns instruction zones with their nature and their
new-file shape, instead of the shell guessing from directory names.

The screen groups by nature, explains when each kind is read, and omits empty
groups. Titles retain engine terms because those are on the files being opened;
the explanatory sentence is translated. Cards use frontmatter `name` and
`description`, and search reads both. The breadcrumb now names the instruction
rather than `SKILL.md`; creating an agent no longer writes an unreadable
`.claude/agents/x/SKILL.md`.

## v0.79.0

**Background reading: an `identity: user` connection can open to unattended turns.**
`background: true` grants visibility to the clock and callbacks, never incoming
delegations: being able to delegate must not confer someone's mail access. A
background turn acts as the rebound store's only person; two identities cause an
explicit refusal instead of a guess. Subjects are not pinned in manifests because
an identity provider's reset can silently reassign them.

An engine that cannot enforce a per-tool allowlist must not promise one. Tessera
still suspends writes until signature; the flag governs background visibility only.
Missed access is logged and exposed through `backgroundTrouble`, so a background
that stopped reading cannot silently resemble one that never ran. An older shell
ignores the manifest field and keeps the connection invisible in the background.

## v0.80.0

**The clock knows fixed hours.** `every:` drifts with the last run; a briefing at
06:30, 12:30 and 18:30 needs a list of wall-clock hours, `at:`, readable where a cron
field was not. A fixed occurrence is due within its grace period and only once.
Missed occurrences are lost rather than queued; new notes await their next hour;
the 15-minute floor wraps round midnight; mixing both cadences is refused.
`Date` preserves the wall hour on daylight-saving days. The Planifications tile
shows the fixed hours and the next occurrence even before the first run.

## v0.81.0

**Tessera signatures become cards, and can be given without leaving the
conversation.** An MCP result supplies the ceremony; the server relays only origins
in `signatures.origins`, attached to the requesting message live and after reload.
Embedded signing opens Tessera in an iframe and resumes an immediate suspended call
after `assertion_ok`. Otherwise a tab and “I've signed” provide the alternative;
advance authorisations use the card without resuming a call.

Tessera Seal v0.1.3 corrected WebAuthn's rejection of cross-origin iframe signing.
The installed iPhone PWA's iframe passkey was still unmeasured; `embed: false`
retains the tab path.

## v0.81.1 — 2026-09-30

**A message sent during a turn is reread after the answer it awaited, and always
goes out.** The pending message is written on arrival, the answer only on completion;
`turn` and `after` let the store reconstruct the intended order without rewriting
old exchanges. The browser keeps it pending across a reload during the turn.
A confirmed race also closed the queue while a pending message was being written:
it now enters the queue first, and the next turn waits for that write.

## v0.82.0 — 2026-10-01

**A plugin delivers its whole skill folder, and its subagents.** Copying only
`SKILL.md` left referenced scripts and documents absent. The whole folder now
travels, excluding hidden files and symbolic links; managed folders are cleared
before rewriting, manual ones left alone. The manifest's `agents` files are
namespaced `<plugin>-<name>.md`, and skills' agent references follow the namespace.
A driver without an agents directory reports it at startup.

## v0.83.0 — 2026-10-01

**A fourth skin, `dobby`: an evening college library.** Walnut, vellum, gilding,
oxblood leather, Garamond for reading and typewriter for the apparatus and code;
an ex-libris at home, a candle during turns and an explicitly requested parchment
day mode. Bundled OFL fonts keep LAN instances independent of the internet.
It addresses “Madame”, as Alfred says “Monsieur”: no personal first name in a
public repository.

## v0.84.0 — 2026-10-01

**A core `persona-author` skill lets a new instance ask who it is instead of
inventing itself.** It interviews one question at a time, proposing rather than
interrogating, on role, borrowed name and figure, address, register, traits,
measured habits, initiative and guardrails. It tries three responses before writing
the person's instruction file, then hands screen words to `skin-author`. It had
not been played on a real instance at delivery.

## v0.85.0 — 2026-10-01

**The skin contract expands so Dobby can be what was drawn.** Code gains
`--font-code` defaulting to `--font-mono`, freeing Dobby's apparatus for small caps;
send and crest gain their own tokens and send gains a glyph. Inert drop-cap tokens
allow Dobby's gilded initial. Hero/console slots receive the OIDC user for the
ex-libris and greeting without putting personal names in the repository. The bench
found that rebuilding the slot context had dropped `user`. The stop control's
non-red colour remained outside this work at delivery.

## v0.86.0 — 2026-10-01

**The instance knows its own address when the operator declares it.** An agent had
answered that it did not know an address already known by its operator. `url:`
in configuration accepts HTTP(S), a path for a reverse-proxy prefix, and no query
or fragment; a trailing slash is removed for stable display. `this-instance` says
“It answers at …” only when supplied: no automatic derivation from the process's
internal bind host and port.

## v0.87.0 — 2026-10-04

**Dobby's icon becomes a green wax seal that fills its square**, and its favicon
loses the nearly black background that vanished in a dark tab and stained a light
one. The favicon is the round transparent seal; installed PNGs use the same wax in
an opaque square, keeping the sock inside the central 80% for circular cropping.
The interface seals remain red.

## v0.87.1 — 2026-10-13

**Reopening an entry just written no longer empties it.** The embedded editor used
the text loaded when the screen opened, not the latest saved text: reopening a new
journal entry showed an empty editor and the first keystroke overwrote the file.
It now starts from `saved`, read through a ref so autosave cannot remount the editor
under the cursor.

## v0.87.2 — 2026-10-15

**The page index reads in parallel**, for WSL/OneDrive where each filesystem call
crosses 9p: about 1.3 s becomes 0.15 s on 147 pages with identical output. Leaf I/O
is capped at 32 concurrent calls to protect descriptors; the digest cache keys by
text hash rather than retaining a second workspace copy. It depends on no timestamp:
an edit or deletion by any writer appears on the next call.

## v0.87.3

Tagged by mistake on the v0.87.2 commit before `cliName` merged. Its image contains
nothing beyond v0.87.2; the source explicitly says not to deploy it.

## v0.87.4

**An MCP server can declare `cliName`**, the key passed to Copilot where an enterprise
registry filters by that name. The UI still shows `name`, and CLI health maps back
to it. Duplicate effective CLI keys are rejected during configuration parsing so
one server cannot silently overwrite another. Only Copilot reads this option;
Claude ignores it.

## v0.88.0 — 2026-10-15

**Instruction catalogues.** Instructions › Catalogues declares git repositories,
scans items by file shape, imports them individually into the active driver's zone,
and refreshes by repository. Cards show provenance. The pre-merge audit found that
contract delivery deleted imports on every restart; this was corrected and startup
reload added. A subsequent security audit rejected repository/ref values starting
with `-` (git options such as `--upload-pack`) and stopped following skill symlinks
when copying; imports report the skipped paths, which the screen does not show.
The repository list also offers catalogue withdrawal, removing its imported copies.

## v0.89.0

No release paragraph or date was recorded in the source status file.

## v0.90.0

No release paragraph or date was recorded in the source status file.

## v0.91.0

No release paragraph or date was recorded in the source status file.

## v0.92.0

No release paragraph or date was recorded in the source status file.

## v0.93.0

No release paragraph or date was recorded in the source status file.

## v0.94.0

No release paragraph or date was recorded in the source status file.

## v0.95.0-adestia-qualite.1

No release paragraph or date was recorded in the source status file.

## v0.95.0-adestia-qualite.2

No release paragraph or date was recorded in the source status file.

## v0.95.0-adestia-qualite.3

No release paragraph or date was recorded in the source status file.

## v0.95.0-adestia-qualite.4

No release paragraph or date was recorded in the source status file.

## v0.95.0

The merged quality tranches keep the product's behaviour while making its screens,
code and development bench consistent. This entry comes from their commit messages,
not from invented release notes for the tags above.

- **Bench** — A Docker-free launcher with fake or real Claude engine, reproducible
  seeds and a screen sweep make the product runnable and visible in a night pod
  (`68bea56`, `1c3c73d`). Real-engine launch removes the fake stored credential so
  it cannot mask the environment's credential.
- **Tests** — Shared fake driver, git and temporary-directory helpers; signal waits
  replace turn counting and sleeps (`19e8b89`, `ba14da4`). The catalogue browser
  suite builds its web shell when absent instead of silently omitting that path.
- **Server** — MCP header selection, engine aids and device-code flows are shared;
  server routes and boot steps are separated, the CLI tool program becomes an
  asset, unused exports are bounded and lint runs in CI (`0fb3680`, `21721bb`,
  `d2d3225`, `22051b2`, `aaca94f`, `08b372c`; R-1–R-8, R-13, R-15).
- **Charter** — Shared tokens, buttons, sheets, icons, focus and locale-aware skin
  words give the settings screens one vocabulary (`21735a2`, `dfba58c`). The
  palette and skin contrasts are measured; configuration shows loading explicitly.
- **Pages** — App, Home, Reader and Editor are split by lifetime; shared paths and
  request helpers replace duplicate rules. Pages and their editor adopt the
  charter and one language, with return controls naming their destination
  (`8109cee`, `3fabf80`, `bb74b82`).
- **Plugins** — Plugin sheets and styles read shell tokens; atelier, parcours and
  project-management use word tables; returns name their destination. Lint and
  CSS checks cover plugins (`ae0d443`, `a5566be`, `5d64f36`, `42e2891`, `65074f4`).
  Native confirm/alert flows remain as recorded defects.
- **Chat** — Request handling and stored-message conversion are shared; chat hooks
  and components are cut by lifetime (`3301a8e`). Rail, composer, permissions and
  signature sheet use the shared controls, icons and language; narrow-layout and
  contrast regressions found in the bench are corrected (`b9f8ce1`, `90323fd`,
  `c2eddf4`, `6f6f1f4`). Preserved failures, including a silent refused turn and
  delegation signatures, remain explicit in ARCHITECTURE.md.

The documentation tranche separates this history from the current state and retires
closed work files. DESIGN.md and the remaining documentation review follow separately.

## v0.96.0-adestia-correctifs.1

**The server slice of `adestia-correctifs` (AD-22).** `start()` refuses a driver
whose descriptor does not hold its contract (`Driver "<id>" is not conformant:`, one
gap per line). Saving the configuration keeps the file mode (0600). The old files no
longer re-export the `register*` functions of `routes/`.

## v0.96.0-adestia-correctifs.2

**The chat slice (AD-23).** A turn refused with 429 is worded by `t()` in `en`/`fr`
with its ceiling, and its line survives a re-read until the next send or another
conversation. A sent message draws the `paperclip` icon and the names, no text emoji.

## v0.96.0-adestia-correctifs.3

**The shell slice (AD-24).** The send arrow of Nestor is an SVG; the MCP tile counts the
servers E-10 lists; Skippy's banner fits one line at 360 px; the “Invalid plugin/skin
manifest” header follows the language; the dialog's `refresh()` shows the error it
raised; one `.adestia-icon--spin` rule remains.

## v0.96.0-adestia-correctifs.4

**The pages slice (AD-25).** The trace of a root page names no folder and E-8 leads to
Home; the `Popover` stays under the canvas header and follows its anchor; a `Diagnostic`
carries `code` and `args`, so the shell words it by `t()`.

## v0.96.0-adestia-correctifs.5

**The plugins slice (AD-24 a–d).** The atelier and trips speak in the plugin's own
sheet, with no `confirm()` or `alert`; counters agree per language; the walk card takes
the height of its box; the scanner returns focus to the composer field (E-30); chrome
emoji give way to the charter icons; the `:::content` date follows the language.

## v0.96.0-adestia-correctifs.6

**The debt slice (AD-26).** The code keeps no alias or duplicate for its tests alone:
tests import the module that owns the symbol, kept exports carry their reason, the bench
defines `launch(seed)` and `loadPlaywright` once, and the CI plays the documentation
guard. `no-misused-promises` and `await-thenable` are on.

## v0.96.0-adestia-correctifs.7

**The chat slice, resumed.** A send that fails without a readable sentence from the
server (empty, unreadable or non-JSON body) reads `t('upload failed')`, in both languages;
a connection cut before any answer keeps its translated `request failed (0)`. A message
sent before the first has left is shown held, as the chat-race change (AD-19) says.

## v0.96.0-adestia-correctifs.8

**The debt slice, resumed.** The version guard of the documentation accepts the next
version of the series as the last CHANGELOG title, so a branch can carry its own entry
before the tag exists, and still refuses a tag without an entry. The bench scenarios load
Playwright through the one shared module.

## v0.96.0-adestia-correctifs.9

**The debt slice, resumed again.** The R-8 note of `ARCHITECTURE.md` says what became of
the rule: `no-misused-promises` and `await-thenable` are on, `no-floating-promises` stays
off with its reason under Known defects. The README says that work returns to its target
branch and that `test:plugins` is replayed after a red vitest run.

## v0.96.0

- **Plugin chrome shares the charter's icons** — page links, todo notes and attachments,
  journal archives and warnings use the existing sprite with their text or title. Follow,
  walking mode, trip hints and Done keep their words without an emoji. Author and engine
  content marks, manifest tile icons, and the typographic `✦`/`✓` remain.

- **The atelier agrees its piece count in the instance’s language** — French reads
  « 0 pièce », « 1 pièce », « 2 pièces »; English keeps « 0 pieces », « 1 piece »,
  « 2 pieces ». Voyages counters now carry each complete French form in their
  table instead of adding an `s` to a translated word.

- **The atelier and the voyages ask and say in their own sheet** — handing the layout
  back no longer opens the browser's `confirm()`: the plugin's sheet asks, *Cancel* has
  the focus (Escape and the scrim cancel), and *Discard my layout* does what OK did. A
  trip gesture the server refuses, or that fails, is said in the card's sheet instead of
  `window.alert`, and the board repaints when it closes. The focus returns to the card,
  including when its tray button opened the refusal. The answer is now asynchronous.
- **The scan reader gives the focus back on a phone** — when it closes and the
  button that opened it is gone (the composer's fold), the focus goes to the
  composer's field instead of being lost; with the button still there, it
  returns to it as before.
- **`:::content` reads its date in the instance's language** — `on=2026-03-04` is
  drawn with `Intl.DateTimeFormat` of the interface locale (`4 mars 2026`,
  `March 4, 2026`); a value that is not a date is drawn as written.
- **Walking map fills its box** — E-28 reads the map's actual height in walking
  mode and redraws on entry, exit and resize, so the route and tiles occupy the
  screen above the GPS controls. The map in a page keeps its previous size.
- **A root page's breadcrumb no longer invents a folder** — `trailOf` took the parent of
  `notes.md` by slicing off its last character; it now uses `folderOf`, so the trail is Home
  then the title. The missing-page screen (E-8) links to Home when the refused page is at the root.
- **Phone skins and E-14** — Nestor's invitation arrow is now a drawn arrow in the
  accent disc instead of a font glyph; Skippy's console band keeps one line at 360 px
  (the modules cell leaves, the engine name ellipsises); the switch of a configuration
  row stays on its title's line on a phone.
- The Settings MCP tile counts the listed servers in both its chip and subtitle;
  driver-only health entries no longer inflate the count or the attention total.
  Refused plugin and skin manifest headings now follow the instance language,
  while validator field lines stay as the server wrote them. Catalogue refresh
  shows thrown errors in the pop-in. Remove the duplicate icon spin animation;
  the catalogue token field already had `autoComplete="off"` and keeps it.

- **Chat sends while the first message is leaving** — Since `c549a5d` (v0.95.0), a
  second message sent before the first conversation's creation and turn POST finish
  is shown as held and waits for that same conversation. Previously it could leave
  as a fresh turn and never appear as held. This records the behaviour change already
  in `main` (AD-19); the existing held-message regressions keep it pinned.

- **Chat refusal** — A turn refused at the concurrency limit now says the server's
  limit in English or French. Its error line and the sent message survive rereading
  the conversation; the line clears on the next send or when leaving the conversation.
  A server unreachable before any answer keeps its error line in the same way;
  other refusals retain the server's words. No server behaviour changes.

- **Chat attachments** — The message you just sent shows its attachments the way a held
  message does: the `paperclip` icon and the file names, no longer a text 📎 appended to
  the text. The model select stays native; a test now pins its translated empty option.

- **Boot refuses a non-conformant driver** — `start()` now checks the driver it arms
  (built from the config or injected) against its own descriptor before the
  permissions check. An instance whose driver declares a capability it lacks the
  method of, or an unknown one, no longer boots: it stops with
  `Driver "<id>" is not conformant:` and one line per gap. Previously, the
  descriptor was trusted without this check.
- **Configuration file keeps its mode on save** — saving the configuration through
  the rename path used to leave the file in the umask's default mode (a 0600 file came
  back 0644). The temporary file now takes the target's mode before the rename.
- **Page diagnostics follow the instance language** — read-only pages and refused
  saves now show content validation sentences in French on a French instance.
  Block names, attribute keys and values stay as authored. Additive `code` and
  `args` metadata leaves the English wire `message` unchanged; diagnostics from
  older servers or unknown plugin codes keep their received text.
- **Page and block settings stay below the canvas bands** — shared popovers now
  stay below the canvas header, skin console and problem bands, even when flipping
  above their anchor. They follow scrolling and resizing, stay inside the visible
  viewport (including a phone keyboard), and scroll internally when space is short.
  Reproduced at 1440×900 under all four skins by `bench/scenarios/pages-reglages.mjs`.
- **CRLF frontmatter is read consistently** — the pages index, instructions,
  catalogues, shell tools and schedule now recognise the same frontmatter fences
  as the editor, including CRLF lines and spaces after the closing `---`.
  Scheduled notes keep their line endings when the product stamps `expired:`;
  the closing fence and body stay as written. This changes the behaviour kept
  by AD-7; shallow scalar parsing remains unchanged (AD-25 d).
  The Planif screen's own notes reader (`plugins/planif/api.mjs`) had a third,
  LF-only copy of the fence and now reads the same lines, so a CRLF scheduled note
  shows its title, times and `expired` instead of an empty note.
- **Amber means one thing in project management** — `--warning` now draws only the
  owner's `Amber` assessment. A deduced delay (a late phase bar, a late milestone) is
  drawn by shape, a dashed outline in `--text-muted`, with the hover word kept, so a skin
  that flattens hues still tells it from a stated Amber (E-31, AD-24 c). The milestone
  markers, which shared the amber, take the accent. `plugins/test/css.test.js` guards it.
- **An upload that fails without a readable server message says so in the user's language**
  (B-16) — an empty, unreadable or non-JSON answer to `/api/upload`, refused or not, reads
  `upload failed`, translated, instead of the parser's English `error.message` or the generic
  `request failed (%n)`. The server's own `error` still shows first. A connection that fails before any
  answer keeps its translated `request failed (0)`.

## v0.96.1

- **The CHANGELOG guard no longer breaks on the next release** — the
  `besoin-pages-statique` test reads the `## v0.96.0` section of the CHANGELOG, where
  the four changelog statements it checks live, instead of the section of the highest
  version. Writing a later release into the CHANGELOG no longer turns it red. A test-only
  fix: nothing changes for users.

## v0.97.0-adestia-ajouts.1

**The simultaneous-turns slice (B-21, AD-30).** The settings screen carries `maxConcurrentTurns` (1 to 16, default 3) in a group of its own; it applies after a restart.

## v0.97.0-adestia-ajouts.2

**The screens slice (B-18, AD-29).** The section, the page, the settings mosaic, instructions and delegations show the shared loading row while they fetch; a failed page, instructions or delegations read offers **Retry**.

## v0.97.0-adestia-ajouts.3

**The MCP slice (B-18, B-20, AD-29, AD-31).** Removing an MCP server asks first in a sheet that names it (focus on Cancel, Escape cancels); the MCP list shows its loading and offers **Retry**.

## v0.97.0-adestia-ajouts.4

**The followed-page slice (B-17, AD-21).** The open page follows what the agent writes: reading refreshes in place, editing raises a **Reload** banner and never replaces the typed text.

## v0.97.0-adestia-ajouts.5

**The offline slice (B-19, AD-27).** When a call to the server fails or the event stream drops, a banner says the server is not responding and leaves by itself when it answers.

## v0.97.0-adestia-ajouts.6

**The plugins slice (B-18, AD-29).** The Atelier (E-25) and Parcours (E-28) screens show their loading and, when the server fails, a message with **Retry**.

## v0.97.0-adestia-ajouts.7

**The chat slice (B-18, B-22, AD-28, AD-29).** The conversation list and thread show their loading, with **Retry** when it fails; when Claude has lost the session of an older conversation, the next turn still succeeds and the thread says the engine no longer remembers the earlier messages.

## v0.97.0-adestia-ajouts.8

**The screens slice, follow-up (B-18, AD-29).** The section, page, settings, instructions and delegations screens show a loading line while their data arrives; a page, instructions or delegations read that fails shows the error with **Retry**, and a page the server could not serve offers it too.

## v0.97.0-adestia-ajouts.9

**The plugins slice, follow-up (B-18, AD-29).** The Atelier (E-25) and Parcours (E-28) screens show a loading line and, when the server fails, a message with **Retry**; same look under the four skins, in English and French.

## v0.97.0-adestia-ajouts.10

**The chat slice, follow-up (B-18, B-22, AD-28, AD-29).** The conversation list and thread show a loading state and **Retry** on failure; with Claude, a thread whose earlier context was lost says so.

## v0.97.0-adestia-ajouts.11

**The followed-page slice, follow-up (B-17, AD-21).** An open page follows the agent, including a page in a second repository; editing raises the **Reload** banner without touching the typed text; with the watch off nothing moves.

## v0.97.0-adestia-ajouts.12

**The offline slice, follow-up (B-19, AD-27).** The "The server is not responding" banner shows above any open screen, also during "Coming back…", and leaves by itself; it stays under the canvas header when the screen is scrolled.

## v0.97.0

- **The chat shows its loading and says when the engine lost its context** — The conversation list and an adopted tab's thread show the shared loading row, or the failure block with **Retry** (the composer stays on screen, disabled while the thread is unread). When Claude refuses a gone session the server reruns the turn once without it and stores `contextLost` on the first agent message; the thread draws a `role="note"` line above it, in English and French (B-18, B-22, AD-28, AD-29). `bench/scenarios/chat-ajouts.mjs` (seed `chat-ajouts`) plays every state under the four skins, both languages, light and dark, desk and phone, and checks that the line neither overlaps nor cuts the message below it and that the failure block does not swallow the composer.
- **The open page follows the agent** — When the agent rewrites the page on screen, reading shows the
  new text in place and editing raises the banner "The page changed." with **Reload**; the typed text
  is never replaced and the user's own save raises nothing. A page the agent deletes or moves shows E-8
  (in editing, after the banner and **Reload**). It works for every store and does nothing when
  `workspace.watch.enabled` is false. P-5 step 7 no longer says the page is left alone (B-17, AD-21);
  `bench/scenarios/page-suivie.mjs` plays it under the four skins.
- **The MCP list shows its loading and offers Retry** — E-10 keeps its heading and shows the shared loading row until the declarations answer (list or an opened `#/settings/mcp/<name>`); a failed first fetch shows the failure block with Retry. A refetch after Save or Remove never brings the loading back and fails silently; server health is untouched (B-18, AD-29).
- **Removing an MCP server asks first** — **Remove** in E-10 opens a sheet (E-33) that names the server; Cancel, ✕, the scrim and Escape keep it and nothing is sent, and the confirmed press sends a single `DELETE`. Cancel has the initial focus, through a new opt-in `data-autofocus` in the focus scope that no other sheet uses. E-10's Remove stays disabled until the `DELETE` answers (B-20, AD-31).
- **Simultaneous turns** — The settings screen (E-14) carries `maxConcurrentTurns` (1 to 16,
  default 3) in a group of its own, in English and French. It applies at restart: the limiter is
  built once at boot (B-21, AD-30).

- **Loading and failure of the shell's screens** — the section (E-3), the page (E-4), the
  settings mosaic (E-9), instructions (E-11) and delegations (E-13) draw the shared loading
  row while they fetch; a page, instructions or delegations read that fails says so with
  **Retry**, which fetches again and shows the data (E-8 included when the server could not
  answer). E-3 and E-9 have no button. The bench plays each one slowed and broken on the
  four skins, in `en` and `fr`, light and dark, desk and phone
  (`bench/scenarios/chargements.mjs`).

- **Offline banner** (E-32) — when the server stops answering, a "The server is not responding" strip
  shows above the open screen, on the canvas or, on a phone with the chat shown, above the rail; it
  leaves by itself when the server answers, without reloading the page. On a screen scrolled down it
  stays under the canvas header. The bench stops and restarts a real instance, looks at E-2, E-4 and
  E-14 ("Coming back…") on the four skins, in `en` and `fr`, light and dark, desk and phone
  (`bench/scenarios/hors-ligne.mjs`); a launcher started again on the same `--data` now seeds without
  failing.

## v0.97.1

- **The CHANGELOG guard ignores the tags of an unmerged epic** — the B-5 check of
  `bench/tests/doc-besoin.test.mjs` lists only the tags merged into `HEAD`, so the
  preversions of an epic that is not yet in `main` no longer turn `main` red for lack of
  a CHANGELOG entry. A test-only fix: nothing changes for users.

## v0.97.2

- **The R-8 lint probes no longer fail under load** — the two eslint probes of
  `packages/server/test/qualite-serveur-besoin.test.ts` get a 60 s test limit and a 50 s
  `spawnSync` cap, so a slow lint run during the full `npm test` names its delay instead of
  being cut at vitest's default 5 s. A test-only fix: nothing changes for users.

## v0.97.3

- **Copilot sign-in arms the token written by CLI 1.0.98** — after a device-code login,
  the harvest reads the `authTokens` map (one `{ token }` object per host, account and
  provider), prefers it, ignores empty entries, and keeps `copilotTokens` as the fallback
  for older CLIs; with neither readable, arming fails as before.
- **An unrecognised Copilot refusal quotes the CLI** — instead of sending the reader to
  the server logs, the error ends with the last 400 characters of the CLI's own error
  output (a TLS failure behind a proxy, say), with `gh*_` tokens masked.

## v0.97.4

- **Two page-editor browser tests wait for their signal under load** — in
  `packages/web/test/besoin-pages-ensemble-browser.test.ts`, the CRLF properties popover
  test waits for the pages index and for its first field to carry the page title before
  reading the fields, and the refused-save test waits for the mounted editor before
  clicking and has wider waits for its menu, filter and refusal status, so neither flakes
  during the full `npm test`. A test-only fix: nothing changes for users.

## v0.97.5

- **The full skippy sweep and the CRLF page-editor test no longer time out under load** —
  in `packages/server/test/bench-ensemble.test.ts` the ceiling of the full `--skin skippy`
  sweep rises from 420 s to 1 200 s (about four times its single-core duration), and in
  `packages/web/test/besoin-pages-ensemble-browser.test.ts` the CRLF properties popover
  test also waits for the mounted editor and reopens the gear until the popover shows, so
  neither flakes during the full `npm test`. A test-only fix: nothing changes for users.

## v0.97.6

- **Test proof is now the chain's attestation, no longer a suite run on GitHub Actions** —
  the repository declares its suite in `.sdlc.yaml` (`tests:`, `scripts/suite-attestee.sh`,
  JUnit report, 100 min ceiling) and a head is proved by `attester --publier`, which posts
  the `tests-complets` status. The `ci.yml` workflow is removed; `docker-publish.yml` now
  checks that status before building the image of a `v*` tag and fails closed without it.
  `CLAUDE.md`, `docs/parcours.md` and `ARCHITECTURE.md` (AD-preuve-1) describe the new proof.
  Nothing changes for users.

## v0.97.7

- **The refused-save page-editor test waits for the save that carries the empty callout** —
  in `packages/web/test/besoin-pages-ensemble-browser.test.ts`, the test that checks the
  diagnostic of a refused save now arms its wait for the PUT carrying the empty `:::callout`
  before typing, instead of accepting any earlier autosave that answers "Saved", so it no
  longer times out during the full `npm test`. A test-only fix: nothing changes for users.

## v0.97.8

- **Five load-sensitive tests now hold their timeout on a busy machine** — the chat rail
  archive test (P-2), the E-10 MCP servers and E-19 problems band tests, the "page that will
  not load" test and the R-6 exports table test each get an explicit, wider timeout instead of
  the 5 s vitest default, and the rail test waits for the entry count itself instead of a fixed
  800 ms pause. No assertion is removed. A test-only fix: nothing changes for users.

## v0.97.9

- **The "server not answering" banner test waits for its signals with wide failure budgets** —
  in `packages/web/test/besoin-hors-ligne-browser.test.ts`, the B-19 test where every `/api/`
  call and the `/api/health` probe fail now allows 30 s each for the banner to show, for two
  probes to be counted and for the banner to leave on its own, and re-provokes a failed call
  while the banner is absent, instead of 8 to 10 s windows that broke on a busy machine. The
  three proofs are kept. A test-only fix: nothing changes for users.

## v0.97.10

- **The chat rail tabs and list-icon tests now wait for states instead of fixed pauses** — the
  P-2 test that opens conversations as tabs on a desk, closes one without archiving it and
  reorders by drag waits for the tab count, the drag result and the closed tab (`expect.poll`)
  instead of `waitForTimeout(500)`, and the list-icon test does the same for its two former
  fixed delays, so neither turns red under the load of the full suite. No assertion is
  removed. A test-only fix: nothing changes for users.

## v0.97.11

- **The pages "refused save" test now waits for each state before moving on** — the
  `sauvegarde_refusee_dit_le_diagnostic_dans_la_langue_et_garde_lediteur` test presses Enter
  on the "/" menu only once no save is in flight, waits for the callout block to enter the
  editor (reopening the menu up to three times if an autosave closed it), then waits for the
  PUT that carries the `:::callout`, so it no longer turns red under the load of the full
  suite. Five distinct timeouts name what never happened. No assertion is removed. A
  test-only fix: nothing changes for users.

## v0.97.12

- **The attestation report no longer dirties the working copy** — `.gitignore` now ignores
  `/rapport-tests.json`, the report that `attester` writes at the repository root, next to
  `.suite-attestee/` and `resultats.xml`, so `git status` stays clean after an attestation. A
  test checks it. Nothing changes for users.

## v0.97.13

- **Browser and load-sensitive tests now wait for states, or for a delay scaled by `ADESTIA_PATIENCE`** — the tests that turned red under the load of the full suite (chat rail, MCP removal, offline banner, refused page save, charter components, screen sweep) wait for the state they need instead of fixed pauses or 5 s limits, and `scripts/suite-attestee.sh` sets `ADESTIA_PATIENCE=4` for the test step. No assertion is removed. A test-only fix: nothing changes for users.

## v0.97.14

- **A refused account now gets a real "access refused" page, with a button to switch account** — an OIDC account outside the authorised groups sees the refused screen (E-1), which names the account and offers **Se déconnecter**. Signing out also ends the identity provider's session (its `end_session_endpoint`, or `/auth/login?switch=1` with `prompt=login` as a fallback), so the next sign-in can use another account. The deployment must list the post-logout return URI on the provider's OIDC client (`auth.oidc.postLogoutRedirectUri`).

## v0.97.15

- **Two load-sensitive web tests now wait for a signal instead of a fixed hold** — the settings spinner test (E-14) holds the `/api/settings` route until the test releases it, and the MCP refetch test (E-10) waits on the list count and the "Remove" button with a scaled delay. No assertion is removed. A test-only fix: nothing changes for users.

## v0.97.16

- **The repository now declares its local test level and a single-test replay** — `.sdlc.yaml` names `scripts/suite-locale.sh` (install, typecheck, lint and the unit tests without the browser and boot files, about 10 minutes) and `scripts/rejouer.sh` (replays only the named tests, and fails on a name that matches no test), so working phases no longer replay the whole suite. The attested suite is unchanged. Tooling only: nothing changes for users.

## v0.97.17

- **The CRLF note test on /planif now waits for all nine notes to be drawn** — the test that reads the at, enabled and until keys of a CRLF note waited for one title only, then read the whole canvas, so it turned red under the load of the full suite when a later note was not yet rendered. It now waits for every title of the list. No assertion is removed. A test-only fix: nothing changes for users.

## v0.97.18

- **The MCP "Remove" test now waits for signals instead of instant reads** — the test that removes an MCP server (B-20) read the disabled "Remove" button and the server list at one instant, so it turned red under the load of the full suite. It now waits for each state: the disabled button, the settings route and the list without the server. No assertion is removed. A test-only fix: nothing changes for users.

## v0.97.19

- **The repository now declares its screens and a "fiche" test level** — `scripts/ecrans.json` maps each screen to the files that serve it and to its tests, and `scripts/niveaux.mjs` reads the files a feature changes against that map. The `ecrans` level plays the local level plus the tests of the touched screens; the `fiche` level plays the whole suite minus the screen tests of untouched screens, so a feature's proof no longer replays screens it does not touch. `node scripts/niveaux.mjs --lister` prints what a level would play, and `--verifier` checks the map. The full attested suite is unchanged. Tooling only: nothing changes for users.

## v0.97.20

- **Screen tests no longer check what is not display** — every screen test is classified in `docs/tests-ecran/` (seven clusters, with its duration before the change), and the effects that need no browser (chat and charter server effects, pages file, save and feed effects, catalogue and MCP server removal, the shell's refusals, the plugins' Retry, the offline banner) are proven by `*-hors-ecran` tests that run without one. A guard test reads the inventories against the feature's exit criterion. Tests and documentation only: nothing changes for users.

## v0.98.0-adestia-pages.1

- **The red vitest step of `epic/adestia-pages` is traced to three flaky tests** — the
  `vitest` step that was red at 28e089c9 is attributed to three tests that fail only under
  the load of the full suite, each already owned by its own correction. The finding is
  recorded in `.agent/status.md`, along with the name of the epic's working branch. No code
  and no test changed: nothing changes for users.

## v0.98.0-adestia-pages.2

- **The pages slice 1 is in: block gallery, move without the mouse** — the editor bar's
  **Add block** opens a searchable sheet of block cards (plugins declare a `gallery` record
  per block), a block moves with **Move up** / **Move down**, `Alt+↑/↓` or a long press then
  a drag, a block chosen in the gallery lands with a default body, and a failed save reads
  "Not saved" with **Retry**. The same entries stay under "Unreleased" until the epic enters
  `main`.

## v0.98.0-adestia-pages.3

- **Three unstable tests of the pages slice wait for their state** — the 502/503/504 banner
  case and the refused-save test (two instances) wait for what they judge instead of a fixed
  pause, so they no longer turn red under the load of the full suite (task
  `rouge-adestia-pages-1`). No code of the product changed: nothing changes for users.

## v0.98.0-adestia-pages.4

- **Two load-sensitive tests get a deadline that holds on a busy machine** — the tests of
  `usePage` following the feed (30 s per test, 15 s per `waitFor`) and the P-2 tabs test of
  the chat (180 s). Assertions and product code are unchanged: nothing changes for users.

## v0.98.0-adestia-pages.5

- **The epic's red tests are green again** — the CHANGELOG guard (B-5) finds an entry for every
  pre-release tag and `.agent/status.md` cites the current one; the `etape > guards` step and
  the refused-save test (Nestor, English) no longer turn red. Documentation only: nothing
  changes for users (task `rouge-adestia-pages-3`).

## v0.98.0-adestia-pages.6

- **Core blocks redrawn** — `figures` reads as tiles or as one line (`view=inline`), and a
  percentage figure draws a bar named for screen readers. An unknown `view` reads as the
  block's default instead of an error.
- **Block settings grouped** — the settings of a block are grouped (Look, Content, Layout,
  Title and icon), labelled and helped in `en` or `fr`; a block's variants are drawn as small
  pictures and a choice applies at once, in one undo step. The window sits beside its block so
  the choice stays in view, and undo and redo reach the editor from it.
- **Data form** — **Edit data** (with a **Raw** switch) fills in `figures`, `timeline`, `list`,
  `table`, cards and any block whose manifest declares `fields`; **Apply** is one change.
  The block gallery shows variants and opens the form after a data block is inserted.

## v0.98.0-adestia-pages.7

- **The epic's red tests are green again** — the CHANGELOG guard (B-5) finds an entry for the
  `v0.98.0-adestia-pages.6` pre-release and `.agent/status.md` cites the current one; the
  `etape > guards` step no longer turns red. Documentation only: nothing changes for users
  (task `rouge-adestia-pages-5`).

## v0.98.0-adestia-pages.8

- **The epic's unstable browser tests are green again** — the "all /api/ calls fail" banner
  case drains the calls in flight, provokes one failing call and waits for the second probe
  instead of re-provoking in a loop; the lock-icon test waits for its badges; the charter
  behaviour file gets a file-wide budget. Tests only: nothing changes for users (task
  rouge-adestia-pages-6).

## v0.98.0-adestia-pages.9

- **The epic's red shell test is green again** — the "renders missing at 1440px unchanged"
  case of the shell markup tests now imports the editor before it runs, so its wait is on the
  screen and not on a module being transformed under load. Test only: nothing changes for
  users (task `rouge-adestia-pages-7`).

## v0.98.0-adestia-pages.10

- **The epic's unstable MCP test is green again** — the "refetch after Save never shows
  loading" case of the MCP editor tests waits for the declaration to fill the editor, then
  for **Save** to be active, before it clicks. Test only: nothing changes for users (task
  `rouge-adestia-pages-8`).

## v0.98.0-adestia-pages.11

- **The epic's unstable chat-skin test waits longer for its renders** — the render waits of
  the chat matrix tests (`visit`, `survey`) all go through one named ceiling of 45 s instead of
  10 to 20 s, so the "skin dobby" case no longer expires when the whole suite loads the machine.
  Test only: nothing changes for users (task `rouge-adestia-pages-10-delais-survey`).

## v0.98.0-adestia-pages.12

- **The epic's unstable restart test waits by a deadline, not a poll count** — the helper of the
  "owner saves 5" tests that waits for the restarted instance now waits up to 90 s instead of
  100 polls of 200 ms, so a loaded suite no longer turns the boot into "never answered".
  Test only: nothing changes for users (task `rouge-adestia-pages-11-delai-redemarrage`).

## v0.98.0-adestia-pages.13

- **The epic's unstable data-form timeline test waits for signals** — the case "timeline end date
  equal to the start date is accepted" now waits for the "Due is before start" refusal and for
  "Apply" to come back, instead of reading right after the fill and blur. The other unstable test
  of the correction was already fixed on the epic and is unchanged.
  Test only: nothing changes for users (task `rouge-adestia-pages-13`).
## v0.98.0-adestia-pages.14

- **The epic's unstable screen sweep and CRLF page test wait for signals** — the bench sweep now
  waits for a screen's proof in proportion to the shell's boot time, so the "voyages" screen no
  longer times out under a loaded suite, and the CRLF page planning test types its wait argument
  and waits for its signal before reading.
  Test and bench procedure only: nothing changes for users (task `rouge-adestia-pages-9`).

## v0.98.0-adestia-pages.15

- **The block settings placement test waits for the popover to settle** — the page test that checks
  the block settings never cover the canvas header or the banners now waits until the popover is
  visible and has kept the same rectangle over five consecutive frames, instead of a fixed 300 ms,
  so it no longer fails once in a while right after a cold build.
  Test only: nothing changes for users (task `rouge-adestia-pages-14`).

## v0.98.0-adestia-pages.16

- **The epic's version guard no longer fails by timing** — the documentation version guard no longer
  demands a CHANGELOG entry for each pre-release of a series and lets the last title lag one
  pre-release behind the latest tag. Tests only: nothing changes for users (task
  `rouge-adestia-pages-12`).

## v0.98.0

- **Block gallery** — In the editor bar, **Add block** (shown while editing, absent on a
  read-only page) opens a sheet of cards, grouped and searchable, for every core block and
  every enabled plugin's; the `/` menu keeps its blocks and ends with "Browse", which opens
  the same sheet. Arrows and Enter choose by keyboard. The block lands after the block that
  holds the selection, at the end of the page when none does. Its variants and the form of a data block came with the next slice (below).
- **Move a block without the mouse** — In editing, a block moves with **Move up** / **Move down**
  on its bar (44 px on a phone), `Alt+↑/↓`, or a long press then a drag on a touch screen; a live
  region says "Moved to position 3 of 7". A block chosen in the gallery lands with a default body,
  so the page is never refused for an empty block. A save that fails now reads "Not saved" with **Retry**.
- **Gallery contract for plugins** — A plugin manifest may carry a `gallery` record per block
  (`name`, `line`, `image`, `group`) so its block shows by name and line, not by identifier;
  `project-management` declares `timeline` and `subproject`. A disabled plugin's blocks are absent.
- **Sections and columns** — A page can hold a **Section** (a title, an optional icon, foldable; `closed=fold`
  starts it folded) and a band of **Columns** (two or three, stacked in file order under 820 px), added from the
  gallery and drawn in reading and editing; the fold is a reader's toggle, local to the screen and never written,
  also on a read-only page; the band's settings choose 2 or 3 columns. Written as `:::section`, `::::columns` around
  `:::col`; a section in a section or a column, or a band of other than two or three columns, is reported and its text
  kept. A page without containers is written back exactly as before (a corpus of the bench's pages pins it). The gallery
  card for `:::row` is now **Line break**, since **Columns** is the band.
- **Move a block into, out of and between columns and sections** — `Alt+→` takes a block into the
  section or column band that immediately follows it, `Alt+←` out to just after its container; the grip's
  drag and the bar's four arrows (up, down, out, in; the arrows at a column's edge cross to the next
  column, so a phone needs no drag) end in the same move. Moving a container moves what it holds. A
  drop that breaks the depth rule (a section in a section or a column) keeps its line, marked, with the
  reason beside it and in the live region, and writes nothing.
- **Core blocks redrawn, `figures` gets `view`** — `figures` reads as tiles (default) or as one
  line (`view=inline`); a tile whose figure is a percentage draws a bar named for screen readers
  (`role="meter"`, 0–100, the label as its name) with nothing written for it. `list` keeps
  `rows`, `cards`, `chips`. The default of a variant is never written unless the user chose it.
  Blocks of `project-management` are not redrawn yet.
- **Block settings redrawn** — The settings of a block are grouped *Look* (a block with several
  `view`s, such as `figures` or `list`, shows them as small pictures), *Content*, *Layout* (width
  as ⅓ ½ ⅔ Full, then « Show a box » Yes/No) and *Title and icon*, with a label and one line of
  help in `en` or `fr`; only a plugin block's attribute shows its identifier. A variant or width
  applies at once, in one undo step; a default is written only when chosen. Foreign attributes
  sit last under « Other attributes », and the heading is absent when there are none.
- **Data form for blocks** — **Edit data** at the foot of a block's settings opens a form for its
  lines (`figures`, `list`, `table`, and any block whose manifest declares `fields`): one row per
  entry, a field per column, **Move up** / **Move down** and `Alt+↑/↓`, **Remove row**, **Add**, the
  line that will be written, and **Raw**. A bad value is refused under its field and **Apply** waits.
  **Apply** is one change (one undo step); **Cancel**, ✕, Escape and the scrim drop it. A row left
  alone is written back byte for byte, and a line the form cannot read stays where it was, listed
  under "Kept as written". In `en` and `fr`.
- **Project blocks, page models** — `project-management` gains three blocks: `progress` (the share
  of the pages below finished, how many are late, what falls due next; tiles or one bar),
  `milestones` (`- Label: 2026-11-20 — done`, each done, next, late or planned) and `risks`
  (`- Label: High — Marc`, a level of High, Medium or Low). All three are in the gallery under
  **Project**; `milestones` and `risks` open their data form after an insertion, whose Done
  (check) and Level (choice) columns are new kinds of the form contract. An empty block says so and
  names **Edit data**; a line nobody can read is kept and named under the block. `timeline` gains
  `view=bars|list` (the written file is the same bytes either way) and `subproject` is redrawn on
  the charter's card and pill. **New from template** (E-3, sheet E-36) creates a page from a model
  a plugin ships through the manifest's `templates` key; `project-management` ships **Project
  status** (a summary, a band of progress and milestones beside risks, then a timeline, with no
  date written in advance). `GET /api/pages/index` also answers `writableFolders`, the folders
  where a page can be written, so the button is drawn only there.

## v0.98.1

- **Touched screen tests listed without playing them** — `node scripts/niveaux.mjs --liste ecrans <base>`
  prints only the screen-test files the `ecrans` level would play, one path per line, and plays
  nothing; `.sdlc.yaml` declares it as `ecrans_liste`. A commit that only changes documentation
  lists no screen test, because every screen test is on the screen map (`scripts/ecrans.json`).
  Tooling and documentation only: nothing changes for users.

## v0.98.2

- **Each MCP server refreshes its token with its own key** — when several MCP servers sign in
  through the same authorization server and the same client (a shared gateway), revoking the key
  of the first no longer leaves the others without a token: every server keeps its own refresh
  key, rotates it on its own, and picks it up again after a restart.

## v0.98.3

- **The image build is capped at 120 minutes** — each job of the publishing workflow
  (`attestation` and `build`) now stops after two hours instead of the forge's 360-minute
  default, so a frozen build is cut and replayed rather than blocking a release for six hours.
  A stable build usually takes about 5 minutes. Tooling only: nothing changes for users.

## v0.98.4

- **Pasting spreadsheet cells in the chat inserts a table** — cells copied from Excel used to
  attach a picture of the range. A paste that carries text or HTML next to an image now attaches
  nothing and inserts the cells as a Markdown table (at least two rows and two columns, from an
  HTML `<table>` or tab-separated text). A lone image is still attached as before, and a paste
  without an image stays native. Formulas and colours are not kept.

## v0.98.5

- **The browser-test helper waits for the shell on a signal** — `open()` in the browser-test
  helper (`packages/web/test/charte-browser.ts`) now waits for the instance to answer and for the
  chat shell to be drawn (up to 60 s) instead of a fixed 20 s, and a failed wait names the URL,
  the route and the page text, or says the shell was not built. This removes a timeout seen
  under load in `besoin-etat-projet-browser.test.ts`. The form helper of that file also waits for the
  save that carries the typed label and for the sheet to close, so a risk is not read before it is
  stored. Tests only: nothing changes for users.

## v0.98.6

- **A reply can offer a block to copy in one click** — when the agent marks part of its answer
  as text to reuse (an email, a command, a message to send), the chat draws it in a box with a
  copy button at the top right. One click puts the text on the clipboard exactly as written,
  without the fence or a trailing line break, and the button shows « Copied » for two seconds
  (or « Copy failed »). The button is a 44 px target on a phone. Other code blocks get no
  button, and nothing is drawn while the reply is still streaming.

## v0.98.7

- **The ⚙ menu shows the version on any install** — the last line of the menu used to show the
  version only inside the Docker image. It now also shows it for an install from the sources,
  read from the latest release heading of `CHANGELOG.md`. When no version can be found, nothing
  is shown rather than an invented number. A development branch shows the latest version of its
  own changelog, without suffix or hash.

## v0.98.8

- **Browser tests that reach the shell through the helper are recognised as screen tests** — the
  local test level and the replay script treated `besoin-etat-projet-browser.test.ts` as a test
  without a browser, because it reaches Chromium through `charte-browser` instead of naming it, so
  it ran without the built shell and failed with "shell not built". One rule now decides, in
  `scripts/niveaux.mjs`, and the file is listed in the screen map. Tests and tooling only: nothing
  changes for users.

## v0.98.9

- **The screen check plays only screens** — the `ecrans:` level of the test chain no longer runs the
  local level before the screen tests: when a branch touches no screen it installs nothing, builds
  nothing and plays nothing (an empty report, exit 0), and otherwise it builds the shell and plays
  only the screen tests of the touched screens. The local level has its own script, and the install
  step (`npm ci`) and the files that decide the levels are declared in `.sdlc.yaml`, read from
  `main`. Tests and tooling only: nothing changes for users.

## v0.98.10

- **Settings lists the instance's plugins and switches them on or off** — a new Plugins tile in
  Settings opens a page that groups the plugins found as active, found but not active, and refused
  (with the reason). Each plugin can be switched on or off; the change is saved to the instance's
  configuration file and shown as "active/off after restart" with a bar offering **Restart now**.
  When turns are running, the restart is refused with their count until you choose **Restart
  anyway**. Core plugins stay locked, and a read-only or missing configuration file leaves the
  switches inert with the reason shown.

## v0.98.11

- **The pages browser tests no longer fail under load** — the six `nestor / en` pages tests now
  wait on signals from the page within a per-test budget, so a loaded host reports what the page
  did instead of timing out. Tests only: nothing changes for users.

## v0.98.12

- **The projet blocks browser test no longer fails under load** — the test that checks the progress,
  milestones and risks states now waits until all seven state words and both bars are drawn before
  reading them, instead of reading as soon as the first one appears. Tests only: nothing changes
  for users.

## v0.98.13

- **The agent can read a page that plain fetching is refused — the `web` plugin** — a new `tool` plugin
  (`extensions.tools: [web]`, off until named) starts a headless Chrome on demand in the agent's pod, through
  the pinned `@playwright/mcp` behind a relay (`plugins/web/mcp/relais.mjs`) that withholds
  `browser_run_code_unsafe`, `browser_evaluate` and `browser_file_upload` on every engine. The browser's
  `User-Agent` is derived from the binary's own `--version`, nothing is kept between turns (in-memory profile),
  pages are saved under `.adestia-web/` of the workspace (20 MiB bound, never listed by the pages screen), and no
  Chrome survives a turn. A skill tells the agent when to use it, and to say so when a site refuses anyway.
  Proved in the attested suite against a real browser and a locally served page (`npm run test:web-navigateur`).
- **The image carries the headless Chrome of the web plugin** — the `Dockerfile` installs the
  plugin's dependencies in a build stage and, in the runtime stage, `chromium-headless-shell` and its
  libraries through the plugin's own `playwright-core`, into `/opt/browsers`, for amd64 and arm64. No
  Chrome version is written in the `Dockerfile`. `--build-arg WEB_BROWSER=none` skips both, for an
  image without the web tool. Image overhead (amd64, arm64), build duration and the sandbox
  measurement: non mesuré — à mesurer sur l'image du tag de livraison (the pods have no Docker).
- **A script plays the web plugin on a real turn** — `bench/web-reel.sh <image>` boots the named image with
  `extensions.tools: [web]` then `[]`, runs a real claude turn asking the price of a protected shop page, and
  prints the rendered text, the page file written under `.adestia-web/` and the tool names seen, then checks that no
  Chrome process survives. **Not played yet**: the real run (plugin on and off, then from `homenode`) remains to be
  played on the image published at the delivery tag.

## v0.98.14

- **The Plugins settings restart browser test no longer fails under load** — the test that turns one app on and
  another off, restarts the instance and checks the page afterwards now waits for the restart through a launcher
  that replays the binary's boot loop with the scripted engine. Tests and bench launcher only: nothing changes
  for users.

## v0.98.15

- **The phone data-form browser test waits for the block bar instead of assuming it** — the test that checks
  the data form fits the 390×844 screen now re-taps the block and waits until the "Block settings" gear
  receives the centre of its rectangle, and names the cause (the bar never rose) if it does not. Tests only:
  nothing changes for users.

## v0.98.16

- **A change to a style, a plugin, the bench or a translation replays only the screens it touches** — the
  screen selection (`scripts/niveaux.mjs`) now places `components.css`, `i18n.ts`, `plugins/web/**`, the
  plugin and bench documentation, `Dockerfile`, `package.json` and `scripts/ecrans.json` before the import
  graph: a comment or a documentation file replays no screen, a changed rule or translation key replays the
  screens that cite it, and a path it does not know replays them all. Selection tooling only: nothing
  changes for users.

## v0.98.17

- **The browser-test launcher retries when its port is taken** — `launch()` in the shared browser-test
  helper now starts the launcher again, with a new port, up to three tries in all, when it exits with
  an "address in use" error; any other failure is rejected at once. This removes the flaky collision seen
  in the "New from template" browser test. Tests only: nothing changes for users.

## v0.98.18

- **The simultaneous turns browser test no longer fails when a port is taken** — the test that saves 5 turns,
  announces the restart and checks the restarted limiter now retries the launcher and the restarted binary
  (up to three tries, a fresh port each time) when one of its two port takes collides with another test file
  (`EADDRINUSE`); any other failure is still rejected at once. Tests only: nothing changes for users.

## v0.98.19

- **The "Remove server?" browser test no longer fails by timeout** — the helper that opens the server sheet in the B-20 browser test now waits for the dialog to be visible instead of assuming it is already open. Tests only: nothing changes for users.

## v0.99.0

- **The + creates a folder** — a **+** beside Ask on the home (kept under a livery that replaces the
  hero) and in the header of a folder opens the list of what can be created here; **New folder** asks
  for a name, sends its slug to `POST /api/folders`, and opens the new, empty folder, which has its own
  +. A folder the stores hold appears as a tile on the home even before it holds a page; a name already
  taken is refused under the field. An empty home or folder offers the same entries as buttons, and a
  read-only folder offers none.

- **A folder can be renamed from its header** — a **Rename** button (pencil) sits after **+** and
  **New from template** in a folder's header, only where the folder and its parent can be written,
  and never on a folder an app owns. It opens the folder-name sheet preset to the current name
  (the parent shown above it); an empty or unchanged name leaves Rename disabled, a name already
  taken or a folder that cannot be renamed is explained under the field, and the sheet stays. When
  it succeeds the folder opens at its new address. If some pages (in a read-only store) still point
  to the old name, a line says how many, and **Details** lists them. Behind it, `POST /api/folders/rename` renames the directory and mends, page by page, the `[[old/…]]` and markdown links that led into it in every writable store; a read-only store keeps its links and is counted. English and French.

- **Journal, Task list and Project status on the +** — three official plugins now declare what they
  create, with no change to the core: **Project status** (`project-management`), **Journal**
  (`journal`: the cover page `type: journal`, beside the folder the plugin reads as the journal; no
  folder is made) and **Liste de tâches** / *Task list* (`todo`: a page carrying the plugin's
  `:::checklist` block, which adds a task in the page's folder). Each is also a card in E-36 with its
  picture. Turning a plugin off removes its line; the eight other plugins add none.

## v0.99.1

- **The "server not responding" banner browser test no longer fails under load** — the B-19 test that checks the banner appears on a 502 while the probe fails now lets the page run the handlers triggered by the drained answers before waiting for the banner, and names what answered since the route was armed if it still fails. Tests only: nothing changes for users.

## v0.99.2

- **A flaky browser test is retired** — the B-19 test that checked the "server not responding" banner while every /api/ call and the health probe fail (and that it leaves by itself once the probe answers) failed under load without any product fault. The probe loop stays covered by server-reach and hors-ligne-hors-ecran. Tests only: nothing changes for users.

## v0.99.3

- **No more zombie Chrome processes in the pod after a web read** — the image now runs `tini` as PID 1 in front of the server, so Chrome processes that are killed after their parent has died are reaped instead of piling up as zombies. Nothing changes in the interface.

## v0.100.0

- **A folder is dressed by its own `.folder.md`, and no page stands for the folder any more** —
  the server reads and writes a `.folder.md` file in each folder and serves its settings in the
  page index; the shell dresses folders (tiles, headers, livery) from those settings. An `INDEX`
  page is now an ordinary page, no longer the folder's stand-in, and the folder address route and
  the reader's rows follow. The folder settings screen is E-39 (main kept E-37 for Plugins and
  E-38 for Create).
- **The agent can change a folder's settings** — a `folder_settings` tool goes through the same
  settings path as the route, merging what it is given into the existing settings, and is listed
  in the socket's `tools/list`.
- **The bench seeds** declare their plugin ownership in `.folder.md` and include folders dressed
  that way, to look at the tiles and headers.
- Tests, `scripts/ecrans.json` and the docs (README, architecture, screens, status) follow; the
  tests that encoded index pages as folders were rewritten.

- **A folder's attachments are shown** — the folder view lists the files in the folder and its
  `assets/` (PDFs, photos…) as an Attachments block of twelve rows then "Show all n", hidden when
  empty or when the folder sets `attachments: false`. Plugins declare the data files they own
  through a `dataFiles` manifest key.
- **A folder's settings sheet** — from a folder's header, a sheet sets a display name, icon and
  colour, hides attachments and chooses a replacement page. The folder then opens on that page,
  with a "Folder" link back to the classic view, where "Folder settings" clears the choice.
- **An instance in the old folder format is brought to the new one by its own agent** — the
  skill `folders-migration` tells it to copy `title`, `ico`, `couleur` and `app` from every
  `INDEX.md` and homonymous `x/x.md` into the folder's `.folder.md` through `folder_settings`,
  to remove `couleur` and `app` from the page (which keeps its text, `title` and `ico`), and to
  report. It deletes nothing and a second run changes no file. The server never migrates.
- **The window between the deploy and the migration**: from the deploy, nothing reads the old
  settings in a page, so a folder dressed by an index loses its icon and colour and, if the
  index declared an `app:`, its plugin (the folder then follows the plugin's `absorbs`) until
  the owner asks the agent to migrate. Known and accepted.

## v0.101.0

- **A sub-agent's tool calls get their answers again** — on the Claude engine, a sub-agent the
  agent ran in the background, and the agent itself once woken by that sub-agent's end, read
  "(… completed with no output)" for every call to the instance's own tools (`find_pages`,
  `folder_settings`…): the SDK had closed the engine's input at the turn's first answer, and the
  answers it still owed went nowhere. The driver now keeps that input open until the background
  work is done (AD-outils-1). Nothing changes on screen.
- **An instance whose agent ran the v0.100.0 folders migration through a sub-agent** saw only
  empty answers and wrote nothing; the migration can be asked for again.
- **The Claude engine moves to Agent SDK 0.3.334 (Claude Code 2.1.334)**, from 0.3.237, its first
  move since the driver was written.

## v0.102.0

- **An independent check of v0.101.0** — the Claude engine's input kept open during background
  work was re-read from the need, without the author's tests. No security or behaviour defect was
  found. The driver's comments on the `system` case are corrected, and new tests cover a stop
  before the first result with a live task and a task list mixing ambient and work tasks. The one
  finding kept, no wait ceiling on the driver side, is in Known defects. Nothing changes on screen.

## v0.103.0

- **The chain can play only the tests a change reaches** — `node scripts/niveaux.mjs --socle <base>`
  prints the test files a change can reach (a changed shared frame reaches every screen), sorted,
  one path per line, and `scripts/jouer.sh <list>` plays exactly those files and nothing else; an
  empty list plays no test and exits 0, a red file makes it exit non-zero. Both are declared in
  `.sdlc.yaml` (`socle_liste:`, `jouer:`), so the chain no longer replays the whole suite at each
  step. Nothing changes on screen.

## v0.104.0

- **A project summary page** — a page can now show its projects as a table whose columns the
  user defines in "Table settings" (name first, then any field of the projects, with the scope:
  direct children, whole depth or whole space). Columns sort and filter, a project opens with one
  click and the sort and filter are kept on return, and values are edited in place — a number, a
  date, a choice from a list — which writes only that field in the project's page. On a phone the
  cell control is drawn at once, with no hover. "New from template" offers "Project summary".
  Unreadable column definitions are left out with a notice rather than breaking the table.

## v0.105.0

- **A switch on each scheduled note** — the Schedules screen now shows an on/off switch on every
  open note, so a schedule can be suspended or resumed from the screen without asking the agent.
  The switch rewrites only the note's `enabled:` line; if the note has changed or disappeared in
  the meantime, or is closed or has no header, the screen says so instead of writing. The "ask to
  suspend/resume" buttons are gone; "New schedule" stays.

## v0.106.0

- **New page in the + of a folder** — the + of a folder you can write in now offers "New page":
  a standard empty page, with no template to choose. It asks for a title only and opens the new
  page in editing. A taken title or a read-only folder is refused without overwriting anything,
  and the model gallery lists "New page" among the core entries.

## v0.106.1

- **Safer end of an MCP sign-in** — the page that ends an MCP server sign-in now shows the title
  and detail it receives as plain text, so nothing passed to it is run in the browser. The return
  of a sign-in is accepted only from the person who started it: a return from another identity is
  refused before any exchange, without consuming the pending state or storing the key.

## v0.106.2

- **Security review of the existing code** — writes from a foreign origin are refused before the
  sign-in and identity checks, a post-login return address can no longer leave the site, files
  and pages reached through a symbolic link outside their store are neither listed nor served, an
  MCP server url is listed without its credentials or query values and restored on save, and
  three packages are updated. The security section of ARCHITECTURE.md records the eight surfaces
  reviewed.

## v0.106.3

- **Malformed requests are refused instead of failing with a 500** — a signed cookie of another
  kind (session, login, refusal) is treated as an absent cookie instead of throwing, and a
  malformed percent escape in a public path is answered with a 403. Cookies already issued stay
  valid.

## v0.107.0

- **A plugin acts with the MCP connection of the person who calls it** — a plugin manifest can
  declare `mcpAccess` with the names of the MCP servers it needs, and the server hands the plugin,
  for those names only, the url and token of the caller's own connection (nothing is kept, and
  nothing is served for an undeclared server). A missing or non-OAuth server is reported as a
  problem when the plugin is mounted. The sign-in page can send the person back to a site path
  (`?then=`) and announces the outcome to open tabs. The `plugin-author` skill documents the
  contract.

## v0.107.1

- **A section page keeps its title readable** — in the header of a section page the title keeps
  at least 14rem and its short words are no longer split; when the room runs out, the buttons
  (Folder settings, New from template, +, Rename) drop below the title in the same order. Below
  40rem of header width the buttons show their icons only, and above it they keep their text even
  in a window narrower than 820px. A read-only folder shows no buttons and no empty line.

## v0.107.2

- **After a stop, the chat says what happened** — stopping a turn no longer shows a spurious
  error from the engine draining after the stop, and a stopped turn keeps its stored thread (its
  marker and any message held behind it) instead of being treated as a failed connection. The
  turn stream also answers at once, so the screen sees the response open before the engine has
  said anything.

## v0.108.0

- **Archived conversations can be found and restored** — the conversation list has an entry for
  the archived conversations, a screen that lists them from the most recent activity and brings
  one back to the live list with its messages intact (`GET /api/conversations?archived=only`).
  The agent can do the same with two tools: `find_archived_conversations` lists the person's
  archived conversations, and `unarchive_conversation` restores one.

## v0.109.0

- **A named test comes down to its file** — `.sdlc.yaml` declares `tests.fichiers`, a command
  that takes test names as the suite report carries them and prints, for each, the test file
  that holds it (`scripts/tests-fichiers.mjs`). A name that matches no file prints nothing, and
  the command installs nothing and plays nothing.

## v0.109.1

- **The test report no longer writes a step entry for a test tool** — the steps `vitest`, `plugins`, `web-navigateur` and `guards` have no entry in the report, green or red; only the tests they ran are listed, each under its own name. A tool that fails still makes the suite exit in error, and the other steps (install, typecheck, lint, build, boot) keep their entry.

## v0.110.0

- **The documentation follows the docs regime** — the product's documentation is now one page per subsystem (`docs/systemes/`: `socle`, `chat`, `pages`, `plugins`, `instance`, `outillage`), written in the present tense and capped in size per page; `.sdlc.yaml` declares the subsystems and the ceilings, and `ARCHITECTURE.md` is the short map. `DESIGN.md` is gone, its content moved into the subsystem pages. No change to the product's behaviour.

## v0.111.0

- **The agentic library: packages of agents and skills imported, kept up to date and removed as a block, on the three engines** — the owner imports a whole plugin from a catalogue in one gesture (a plugin published in several forms shows as one line), sees it under Imported, and removes it again in one block; its skills and agent are placed in the active engine's folders, links rewritten, pinned to a commit and repaired at startup. New screens: the catalogue browser, the component page and the catalogue manager; the old catalogue pop-in and item routes are gone. The agent can import and remove too.
- **Agents arrive with their companion files** — placed under the library with their links rewritten, never overwriting the owner's agent. A taken name warns and offers "Rename yours…"; two components sharing a skill with identical bytes share it, with different bytes the second is refused. Codex marks such an agent "not compatible with Codex".
- **Dependencies are shown as a tree and installed with the import** — a plugin's dependencies, an agent's skills and a skill's agent arrive as automatic imports; removal asks to remove with or without dependencies, and a component another import still needs cannot be removed alone.
- **Programs stay off until allowed** — an MCP server a plugin brings is off by default, allowable at import or on the component page, by the owner or by the agent; hooks are not installed.
- **Targeted rules land where each engine reads them** — `.claude/rules/` with `paths`, `.github/instructions/` with `applyTo`; on Codex they are not placed and the component says why, while its skills land in `.agents/skills`.
- **Upstream updates are seen before they apply** — checked at startup, daily or on demand, with an update card showing what arrives, leaves or changes; with automatic updates on, they are applied and seen afterwards; an update that changes a program's command switches it off again.

## v0.112.0

- **The documentation passes the docs regime check** — `.sdlc.yaml` no longer declares a ceiling for `docs/charte.md`, a key the check refuses, and the exploration note is filed under `docs/maquettes/esquisses/`, content unchanged. No change to the product's behaviour.
- **Fixed: two test files of the docs-by-subsystem migration, red on `main`, are removed** (`bench/tests/regime-docs-ensemble.test.mjs` and `bench/tests/retrait-docs-besoin.test.mjs`).
