# The graphical bench

What a browser tells you and a unit test cannot: where a thing SITS, whether
it survives the dark, whether a new strip eats the panel below it. Two defects
of the tab strip were found here and by no other means — `CLAUDE.md` asks for
a run whenever a change touches what the shell draws, and Docker is available.

```sh
bench/run.sh                                   # the worked example
bench/run.sh bench/scenarios/my-change.mjs     # yours
```

It builds the image from an explicit path, boots it with a throwaway data
directory, drives headless Chromium in a container against it, and removes
everything it made. Screenshots land in `bench/shots/` (git-ignored).

## Without Docker: `bench/launch.mjs`

```sh
npm run build
node bench/launch.mjs --engine fake                               # the scripted engine
CLAUDE_CODE_OAUTH_TOKEN=… node bench/launch.mjs --engine claude   # a real Claude turn
```

Options: `--restart` (with `--engine fake`: the binary's boot loop replayed with the scripted engine, so `/api/restart` is mounted), `--skin <id>`, `--locale en|fr`, `--seed <name>` (default `base`),
`--no-end-session` (the `oidc` seed's provider announces no `end_session_endpoint`, so sign-out takes the `/auth/login?switch=1` fallback), `--port <n>` (default: a free one), `--data <dir>` (default: a throwaway
directory under `os.tmpdir()`; a directory you name is kept). It prints
`listening on <url>` once `/api/health` answers `ok`, and runs until SIGTERM,
which stops it and removes its data. Browse the URL, or drive it by API
(`POST /api/conversations`, then `POST /api/turn`).

- **`--engine fake`** calls `start({ driverFactory })` with `bench/fake-engine.mjs`,
  a `Driver` that answers by script: the last message is matched against an
  ordered list of `{ when, events }` (events are `TurnEvent`s); no match echoes
  the message, `ping` answers `pong`. Same message, same events, every time.
  It is a bench tool only — the product has no fake mode and no config key for it.
- **`--engine claude`** starts the plain `packages/server/bin/adestia.js` with the
  token from the environment and refuses without `CLAUDE_CODE_OAUTH_TOKEN`.
- **Seeds**: `bench/seed/<name>.mjs` default-exports
  `async ({ workspace, dataDir, base, port, onClose }) => configYaml`. It writes
  pages, threads and plugin data the way the product stores them
  (`docs/systemes/socle/donnees.md`) and returns the instance configuration as YAML; the
  launcher sets port, directories, locale and skin over it. Optional exports:
  `scripts` (fake-engine answers), `engine` (what the fake engine reports: MCP
  health, the credential `armed|absent|invalid`), `config` (`{ file:
  'writable'|'readonly'|'none' }`, below) and `ready({ url })` (runs once it
  answers, to start the turns that must be *running*). A file starting with `_`
  is shared code, not a seed.

The fake engine accepts `scripts`, `mcp`, `auth` and `models`; seeds supply each
of these. Its capabilities and instruction zones are fixed in `fake-engine.mjs`.

`bench/lib/instance.mjs` owns `launch(seed, { skin, locale, ErrorClass } = {})`,
returning `{ url, stop }`: `url` resolves at the launcher's `listening on` line,
and `stop()` sends SIGTERM and waits for exit. The two original copies differed
only in the sweep's optional `skin`/`locale` arguments and the seed checker's
`Failure` error class. The sweep passes its options; the checker passes
`{ ErrorClass: Failure }`. The default class is `Error`. Scenario launchers with
other signatures keep their own setup.

`bench/lib/playwright.mjs` owns `loadPlaywright()`, shared by the bench tools.
After `npm ci`, `node --test bench/tests/bench-once.test.mjs` checks the tracked
bench sources for duplicate definitions and fake-engine options without a seed
or scenario caller. It uses the repository's TypeScript parser, without a browser.

| `--seed` | What it shows |
|---|---|
| `synthese` | The project summary (E-synthese-1): a project P with a sub-project S, a neighbour V, a task and a note, and summary pages in `children`, `subtree` and `space` scope, one with an unknown scope; `SYNTHESE_N=500` adds that many projects for the load measure. |
| `base` | The populated instance: 20+ pages in two stores (every core block, a lost and an ambiguous wikilink, a vocabulary the product refuses to save, an unreadable frontmatter, a stray `app:`, files, two collections), conversations (running, unread, idle, archived, long, medium, a thread with every bubble state), six MCP servers in every health, instructions and three catalogues (importable, empty, unreachable), four delegations from two callers, a brief, a stored credential, a refused plugin and a plugin delivering a skill. No settings route: E-14 says it does not expose its configuration. |
| `chat-arret-attente` | A stop with a held message (E-16, AD-arret-1 to 3): the scripted engine throws after its stopped result, as the real one does. Send `stop-silent` (says nothing until stopped) or `stop-speaking` (a few words, then waits), then a second message **starting with `tenu`** (a held turn: silent until released, so the working indicator can be looked at), then press Stop. Send `libere` by `POST /api/turn` in a conversation of its own to release ONE held turn (kept if it comes first; a turn never released ends alone after 180 s). A message starting with `second` stays silent for 6 s, for the door test. For `scenarios/chat-arret-attente.mjs`. The script option `afterStop: 'throw'` of `fake-engine.mjs` is what makes the engine throw. |
| `saisie` | `base` plus the reference pages of the data form E-35 and the settings E-6 (`figures`, `list`, `table`, `timeline`, each with a line nobody can read), for `scenarios/saisie-formulaire.mjs` and `scenarios/reglages-blocs.mjs`. |
| `chat-ajouts` | E-16 loading, failure and the context-lost line: the base instance plus a conversation with two `contextLost` agent messages, a plain one and 20 more rows. |
| `chat-permission` | E-17/E-18: isolated desk/phone threads, pending/signed/denied/expired signatures, questions with and without a lasting rule; `permissions.mode: ask` also supports the real-Claude proof. |
| `besoin-copie` | E-16 copy box (AD-copie-1): settled replies with `copy` fences (an email, a short line, an empty and an unclosed block, a `sh` block that gets no button) and one turn that streams a fence; `scenarios/copy-block.mjs` takes the pictures (docker); without docker open the threads by hand. |
| `config-writable` | `base`, with the configuration file the screen reads and writes. |
| `plugins-reglages` | `config-writable` plus two apps in the plugins folder — `bench-actif` (named in `extensions.apps`) and `bench-inactif` (found, not named) — beside the plugins `base` refuses, for the Plugins page (E-37, `scenarios/plugins-reglages.mjs`). With `--restart` the launcher runs the binary's boot loop with the scripted engine (`bench/restart-loop.mjs`, held turns stay held): `/api/restart` really restarts the instance. |
| `config-readonly` | `base`, with the file read-only and the credential refused upstream. A process running as root can write a `0444` file: the screen then shows it writable. |
| `oidc` | `base` behind a sign-in; the provider is `bench/oidc-stub.mjs`. |
| `empty` | Nothing: no plugin, page, conversation, server, catalogue or credential. |
| `page-suivie` | The `base` instance plus `suivi/` pages (four in the main store, one in the second) for `scenarios/page-suivie.mjs`, which rewrites and deletes them on disk as the agent would; `BENCH_WATCH=off` in the environment turns `workspace.watch` off. |
| `plugins` | The ten bundled plugins active, each with data in its own format (`bench/seed/_plugins.mjs`): tasks and lists (late, today, later, closed, unassigned), planif notes (valid, disabled, invalid, with a last run; the clock stays off), journals (with entries, empty), a derived atelier workbook, trips (confirmed, suggested, dismissed, an idea without dates, a closed one), a watchlist (sources, a local feed the seed serves, a source that fails, kept items with transcripts, a pasted link, a dismissed one), a route with its trace, meals periods (with and without dates), a project planning (dated sub-pages, statuses, an unreadable date, an undated folder) and a page for the scan feature. `bench-noview` is an app with a tile and no view: `#/bench-noview` is E-20. The camera of E-30 is the browser's: launch Chromium with `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`. No MCP server and no refused plugin, so no band sits over a screen; the trips' map key is a placeholder. |

The permission/signature matrix runs with
`node bench/scenarios/chat-matrix.mjs bench/scenarios/chat-permission.mjs` after the build.
It checks the sheet's Escape/focus return, the absence of Always without a rule, and
captures the ceremony and its fallback hint. For the real engine, start
`node bench/launch.mjs --engine claude --seed chat-permission --locale fr`, then run
`BENCH_URL=<printed-url> node bench/scenarios/chat-permission-live.mjs`. The latter sends
the file-creation prompt from the composer, answers any questions, compares the UTF-8
stream text to the stored transcript exactly, and compares live/stored prose after reload.
Its JSON report records the number of real questions; no question is also a valid outcome.

The chat states are asked for by typing their word (`bench/seed/_scripts.mjs`):
`fini`, `outil`, `erreur`, `permission` (waits), `signature`, `en cours`
(waits), `long contexte`, `contexte moyen`. A waiting turn ends when you stop it
(`POST /api/turn/stop`). `base` starts two of them itself: the conversation
« Conversation en cours » and a delegation from `courrier`.

`--engine claude` always has a configuration file (the binary reads one), so
`base` exposes `/api/settings` there. Seeds, not engines, decide the credential:
with `--engine claude` the real token is the one in the environment: the launcher
deletes the placeholder credential a seed stored (the Claude driver prefers a stored
credential to the environment, so it would answer `401 Invalid bearer token`).

**`oidc`** requires `--engine fake`; the launcher refuses `--engine claude --seed oidc`
before loading the seed, so the real Claude CLI cannot inherit disabled TLS verification.
The sign-in is real: `/auth/login` goes to the stub, which signs `alice` (group
`famille`, allowed) in; `GET <issuer>/__as?user=visiteur` makes the next
sign-in the visitor's, whom `allowedGroups` refuses. The product only talks to
an issuer over HTTPS, so the stub serves a self-signed certificate made by
`openssl` and the stub sets `NODE_TLS_REJECT_UNAUTHORIZED=0` (a browser
following the redirect must ignore certificate errors). The session secret is
fixed in the seed so a session of a refused group can be forged to reach the
« refused » gate.

**Checking the seeds**: `node bench/seed/check.mjs [--seed base,empty,…]` starts
each seed (for `plugins`, one measure per plugin — `plugins › voyages: …` — reading what its API answers), reads the screens' data through the API, sends every trigger message
and exits non-zero naming each measure that failed (`check: base › mcp: …`).

`bench/lib/playwright.mjs` (`loadPlaywright`) finds Playwright under `/usr/lib/node_modules`, or else under
`npm root -g`; the scenarios import it rather than searching themselves.

## The plugins' screens, four skins × two languages: `bench/scenarios/plugins-matrix.mjs`

`npm run build`, then `node bench/scenarios/plugins-matrix.mjs` (Playwright from the environment, no
Docker). It launches `node bench/launch.mjs --engine fake --seed plugins --skin <s> --locale <l>` per
skin and language, takes E-22 to E-31 and each state the seed shows (19 per variant, light and dark,
desk and phone: 608 pictures in `bench/shots-plugins/` or `BENCH_OUT`), presses Escape on every window and
checks the focus, and reads each screen's text for the other language. `BENCH_SKINS=alfred,dobby` narrows
it; `BENCH_URL` (with `BENCH_SKIN`, `BENCH_LOCALE`) plays an instance already running. A full run takes
about 25 minutes when the four skins run side by side (one process each, `BENCH_SKINS=<skin>`). Exit 1
names each failing state.

## Plugin repairs (AD-24): `plugins-correctifs.mjs`

After `npm run build`, without Docker:

```sh
node bench/scenarios/chat-matrix.mjs bench/scenarios/plugins-correctifs.mjs --out bench/shots-plugins-correctifs
```

The runner starts one fake-engine instance per skin/language. The scenario runs the
existing `plugins-mots` and `plugins-marques` proofs unchanged in `words/` and `marks/`,
then captures the two message sheets, E-27's transcript, the map before/after walking,
E-29, Amber beside an overdue milestone, the localised `:::content` date, the scanner
and its returned focus, and a planif request to the agent retained after reload.
Each pair gets light/dark × desk/phone and `correctifs-report.json`. The
`plugins-correctifs` seed adds a hand layout, one dated page and an Amber phase to
the normal plugins seed. Only the voyages POST refusal and the words/marks GET
fixtures are intercepted. The nominal agent reply is scripted, not a real Claude call.
Unlike the older `plugins-matrix` focus waiver, this scenario requires the phone's
textarea to have focus after the scanner closes. See `plugins-correctifs-proof.md`
for observations and evidence paths; screenshots still need visual inspection.

## The offline banner, a real server cut: `bench/scenarios/hors-ligne.mjs`

`npm run build`, then `node bench/scenarios/hors-ligne.mjs` (Playwright from the environment, no Docker).
Per skin and language it starts the launcher on a fixed `--port` and `--data` (seed `config-writable`),
opens E-2, E-4 and E-14 (edited, saved, restart band showing), stops the process (SIGTERM), waits for the
banner on each, presses **Restart** on E-14 (only `POST /api/restart` is scripted, 202) and looks at
"Coming back…" with the banner, then starts the process again on the same port and data and waits for every
banner to leave with no reload. On the phone, E-2 is also seen with the chat shown. Pictures:
`bench/shots-hors-ligne/<skin>/<locale>/<theme>-<desk|phone>/` (or `BENCH_OUT`); `BENCH_SKINS`,
`BENCH_LOCALES` narrow it. About 12 minutes for the 32 variants; exit 1 names each failed expectation.

## Every screen, both themes, both sizes: `bench/sweep.mjs`

```sh
npm run build
node bench/sweep.mjs [--skin <id>] [--locale en|fr] [--out <dir>] [--only E-4,E-9]
```

One command, no docker: Playwright and its Chromium come from the environment
(`npm root -g`, never from the repository). For each seed the screens need
(`base`, `config-writable`, `oidc`, `plugins`) it starts the launcher on the
scripted engine, then captures each screen of `docs/systemes/plugins/ecrans.md` (E-1 to E-31) in
`light` and `dark`, at 1440×900 and at a 390×844 touch viewport:
31 × 2 × 2 = 124 files in `<out>/<skin>/<E-n>-<name>-<theme>-<desk|phone>.png`
(`<skin>` is `default` without `--skin`; `--out` defaults to `bench/shots-sweep`,
ignored by git). Two to four minutes, depending on the machine (about three times that on a loaded core). Every wait for the chat shell, the phone's shell screen or the proof selector lasts `APPEAR_MS` = 60 s (`bench/lib/capture.mjs`). With `--skin`, a screen that has the shell (not `shell: 'none'`) also waits, 60 s each, for `html[data-skin]` and the skin's stylesheets (same retry; errors "the skin attribute never appeared" / "the skin … stylesheet never loaded"), then up to 5 s for the skin's own brand, which is never a failure; a `shell: 'none'` screen does not wait for the skin. A capture whose wait ran out is taken once more in a fresh context; only that timeout is retried (a loading or fatal screen, a capture file under 500 bytes or a timeout inside a gesture or in `page.goto` fails at once). A second timeout fails it: the error names the selector that never appeared, adds the first 100 characters of what the page showed and says it was the second attempt; the screen's remaining captures are then printed `FAIL … not tried (proof missing earlier)` (also when it was the chat shell or the phone's shell screen that never appeared, not a proof selector) and counted as failures, so a broken screen costs up to 2 × 60 s and up to four failures. The sweep needs the build (`npm run build`, so `packages/server/dist` exists).

The table at the top of the script is the one place that knows a screen: its
seed, route, the gesture that opens it and the **selector that proves it is that
screen**. A capture whose selector never shows, or that shows `.adestia-gate__card--loading`
or `.adestia-gate__card--fatal` where the screen is not one (E-21 is: offline, the cached
shell opens on the fatal gate), is a failure: the sweep goes on, prints
`FAIL E-n name theme size: why`, and exits 1 naming each. A new screen is a new
row; a screen whose markup changes is a selector to update.

How the states that have no file to live in are reached: E-1 is the sign-in gate
of a shell whose session has ended (a fresh visit is bounced to the provider, which
signs Alice straight back in), so the shell is loaded signed in and its one
`/api/instance` request is answered with what the server answers without a session;
E-17 types `permission` and stops the turn afterwards; E-21 waits for the service
worker to cache the shell, then cuts the network and reloads; E-30 runs Chromium on a
fake camera (`--use-fake-device-for-media-stream`).

## What is real and what is not

Everything is the real product — the image, the server, the shell, its
reducer, its components — except the **engine**. The image ships no agent CLI
on purpose (an operator adds one), so a turn cannot really run. A proxy in
front of the app answers the turn endpoints with an SSE stream the scenario
paces by hand: exactly the events the server would have relayed. A scenario
must therefore never be trusted about what the DRIVER does; it is trustworthy
about everything the browser does with what a driver sends.

**Unless you ask for the real engine.** `BENCH_REAL_ENGINE=1` stops the proxy
from answering `/api/turn/attach` and lets it through, so the turn runs on
whatever engine the server actually has; `emit` and `endTurn` then refuse
rather than quietly doing nothing, and `bench.real` tells a scenario which
world it is in. What that needs — a real CLI, a real credential — is what the
image deliberately lacks, so the server is booted on the HOST instead and only
the browser stays in its container:

```sh
bench/live-codex.sh [scenario] [out]   # the codex driver, watched in a browser
bench/live-codex-api.sh                # the same instance, driven through the API
```

Both build a throwaway instance in a temp directory and copy the credential
into it, 0600, reading the spike's own home and never writing back to it. The
first removes everything on the way out; the second deliberately KEEPS its
directory so the log survives the run, which also leaves that copy of the
credential on disk — `WORK=… bench/live-codex-api.sh` if you want to know
where. Use the first to look at a turn, the second when the question is "what
did the driver do?" rather than "what does it look like?". A change to a driver
is not looked at until somebody has watched a real turn arrive.

State the store owns — a finished turn, a thread as it comes back after a
reload — is seeded by writing the conversation JSONL into the mounted data
directory, which is the same thing the server would have written.

## The web plugin on a real turn: `bench/web-reel.sh`

```sh
CLAUDE_CODE_OAUTH_TOKEN=… bench/web-reel.sh <image> [page-url]
```

Plays a real agent turn (the claude driver, the pod's token) against an image you
name — the one published at the delivery tag; nothing is built — first with
`extensions.tools: [web]`, then with `[]`. The turn asks for the price of a
protected shop page (the default `page-url`, or yours). For each run it prints the
rendered text, the tools the agent called and the ones it says it has, the page
file written under `.adestia-web/` of the workspace, and the Chrome processes
left after the turn. It needs Docker and the token, nothing else, so it runs as
it is from `homenode`, whose outgoing address is the one the site judges.

It codes no price and no Chrome version: the price is the page's on the day, and a
refusal by the site is a result to read, not a failure. It exits 1 when a Chrome
survives the turn (`WEB_REEL_WAIT`, 30 s by default, is how long one may take to
go), when the active run called no browser tool or one of the three withheld ones,
or when the inactive run sees any web tool. The instance is reached with
`docker exec` and the image's own node: no port is published. The agent's list of
its own tools is the agent's word; the called tools come from the stream.

Pods have no Docker: this is played by hand after the tag, not by the suite.

## The traps, each paid for once

- **`waitUntil: 'networkidle'` never resolves.** An attached turn holds its SSE
  connection open for the whole turn. Wait for a selector instead.
- **`docker build .` from the primary checkout builds `main`.** Worktrees are
  where changes live; build by explicit path (`run.sh` does).
- **Two runs at once destroy each other.** Everything is named
  `adestia-bench-*`, fixed — so the second run's container clashes with the
  first's, and whichever exits first takes the other's container down with it
  on the way out. It does not fail cleanly: the survivor's scenario keeps
  going against a dead server and photographs empty blocks. One run at a time,
  including two skins of the same scenario.
- **No bold, no italic, in the screenshots?** The container has no font with
  those faces. Check `getComputedStyle` before believing your eyes: a
  `<strong>` at `font-weight: 700` is correct and will look right on a Mac.
- **`/api/models` and `/api/home/brief` answer 404.** Both are correct here:
  no CLI means no model catalogue, and no mounted plugins means no brief. The
  proxy prints every upstream 4xx/5xx by name so a REAL missing asset cannot
  hide behind the browser's "Failed to load resource".
- **`fullPage: true` photographs the fold and nothing below it.** The shell's
  canvas scrolls inside ITSELF, so the document is never taller than the
  viewport and playwright has nothing extra to capture. Open a tall viewport
  (`bench.open({ height: 2400 })`) when the point of the shot is what sits
  below the fold.
- **The answer vanishes at settle.** The shell reads the thread back from the
  store the moment a turn ends, and keeps only what the store holds — on a
  real server the desk has filed the turn by then. The bench's engine is a
  proxy in front of the server, so nothing files anything: a scenario that
  ends its turn without appending the agent's lines to the thread file
  photographs a bare question. Append them first, exactly as
  `recordOutcome` would (`sommeil-du-telephone.mjs` shows the lines).
- **A block's bar is invisible until its block is hovered.** `⚙`, `✕` and the
  grip live on a bar at `opacity: 0; pointer-events: none` until
  `:hover`/`:focus-within`. A bare `click` on the gear times out on an element
  playwright reads as invisible, and the error says nothing about hovering:
  `hover` the `.adestia-edblock` first.
- **A permanent stream loops.** `/api/turn/attach` is answered once and then
  `204`, because the shell re-attaches after every turn it finishes.

### Chat tranche scenarios

For the E-16 repairs (AD-23), after the build:

```sh
node bench/scenarios/chat-matrix.mjs bench/scenarios/chat-correctifs.mjs --out bench/shots-correctifs-chat
# Include the native popup itself when Xvfb, Python 3 and libX11 are available:
xvfb-run -a -s '-screen 0 1600x1100x24' env BENCH_NATIVE_PICKER=1 node bench/scenarios/chat-matrix.mjs bench/scenarios/chat-correctifs.mjs --out bench/shots-correctifs-chat
```

This host run uses the fake engine and the real server's single concurrency seat:
it uploads and sends a file, reads the translated HTTP 429 explanation after the
conversation is reread, opens the native model select, then frees the seat and
sends `ping`. It checks that `pong` survives reload. Each skin/language has twelve
E-16 rail captures (three states × two themes × desk/phone), plus
`correctifs-report.json` with the observations and composed text contrasts.
This is a scripted nominal turn, not proof of a real Claude call. Other screens
are outside this scenario. Captures must still be opened and inspected.
Chromium's page screenshots omit native select popups: the default capture shows
the focused picker, while the Xvfb command captures the actual list in a 520×360
crop of the display (including the browser chrome). The JSON records which was used.
Without `xauth`, start `Xvfb :97 -screen 0 1600x1100x24 -ac -nolisten tcp`,
run the matrix with `DISPLAY=:97 BENCH_NATIVE_PICKER=1`, then stop that Xvfb process.

After `npm run build`, run the rail's state captures on the host:

```sh
node bench/scenarios/chat-matrix.mjs bench/scenarios/chat-rail.mjs
```

The runner starts and stops one fake-engine instance per skin and locale, and
passes `BENCH_URL`, `BENCH_OUT` and `BENCH_LOCALE` to the scenario. Optional
`--skin alfred`, `--locale fr` and `--out bench/shots-chat` narrow a replay or
choose its output directory. A subsequent chat scenario can export its own
`seed` name; otherwise the runner uses `base`.

`chat-rail.mjs` captures finished, interrupted and failed turns, expanded tool
traces, MCP connection prompts, an empty and a long list, keyboard focus, a live
turn and an attachments-only held message. Each locale gets light and dark at
1440, 390 and 360 px. Its header lists the rail strings to inspect; seeded
conversation titles, model names, tool names/targets and message/error content
are deliberately left in their original language. `rail-report.json` records the
header controls' measured bounds, the brand's visible/content widths, the full context
count's text bounds and minimum 24 × 24 px target, and the current
conversation's text contrast on its composed background. A current-list capture
keeps the selected row visible before scrolling the long list. The running/held states go through the fake
engine and the real composer and upload route. `bench/run.sh
bench/scenarios/chat-rail.mjs` also runs one locale/skin through the Docker
bench with a scenario-local scripted stream; it replays the model catalogue and
disconnected MCP identity in the browser because that instance has no engine CLI
or sign-in server configured. Docker is optional; the host matrix uses the real
seeded server and its fake driver.

## The open page follows the agent: `bench/scenarios/page-suivie.mjs`

`npm run build`, then `node bench/scenarios/page-suivie.mjs` (Playwright from the environment, no
Docker). Pictures land in `bench/shots-page-suivie/` (`BENCH_OUT` moves them). Per skin × language it
launches `node bench/launch.mjs --engine fake --seed page-suivie --data <dir> …` and plays the agent
itself: it writes and deletes the page files on the instance's disk, as a real turn would. Reading:
the rewrite shows with no action, the deletion shows E-8; a page of the second store (`?store=famille`)
does the same. Editing: the banner rises, the typed text stays, the user's own save lifts nothing and
raises nothing, **Reload** loads the agent's version, and a deletion gives the banner then E-8 at
**Reload**. With the watch off (`BENCH_WATCH=off` in the seed) neither mode moves. Light and dark,
desk and phone. `BENCH_SKINS`, `BENCH_LOCALES` and `BENCH_SIZES=desk` narrow the run (about 20 s per
variant). The bench no longer assumes the open page stays put: the refresh is the product's.

## Loading and failure of the shell's screens: `bench/scenarios/chargements.mjs`

`npm run build`, then `node bench/scenarios/chargements.mjs` (Playwright from the environment, no
Docker). Pictures land in `bench/shots-chargements/` (`BENCH_OUT` moves them). It launches `node bench/launch.mjs --engine fake --seed base --skin <s> --locale <l>` per
skin and language and, with `page.route`, holds the one read a screen waits for (E-3, E-4, E-9, E-11,
E-13: the loading row must show before the data), then answers it 500 (E-4/E-8, E-11, E-13: message and
Retry, and Retry brings the data; E-3 and E-9: no button). Light and dark, desk and phone. A line per
failed check; success is none. `BENCH_SKINS=alfred,dobby` and `BENCH_LOCALES=fr` narrow the run (about 40 s per skin × language); `BENCH_URL` (with `BENCH_SKIN`, `BENCH_LOCALE`) plays an instance already running.

## The chat's loading and context-lost line: `bench/scenarios/chat-ajouts.mjs`

`npm run build`, then `node bench/scenarios/chat-ajouts.mjs` (Playwright from the environment, no
Docker, no engine, no token). It launches `--engine fake --seed chat-ajouts` per skin and language; that
seed adds a conversation whose agent messages carry `contextLost: true`, a plain one and a long list.
With `page.route` it holds, then fails (500), the list read and the thread read: `Loading` before the
rows or bubbles, message and Retry after a failure, Retry bringing the data, the composer never pushed
off screen nor covered by the failure block. It then checks the two `.adestia-thread__mark` lines (text, `role="note"`, above a
bubble, no overlap, no truncation, inside the viewport) and that the plain conversation has none.
Pictures in `bench/shots-chat-ajouts/` (`BENCH_OUT`): `<skin>/<locale>/<theme>-<viewport>/{liste,fil}-{chargement,echec,reessai}.png`, `marque.png`, `marque-2.png`. `BENCH_SKINS`, `BENCH_LOCALES` narrow it.

**Plugins page, without docker.** `npm run build && node bench/scenarios/plugins-reglages.mjs` starts two launchers (the scripted engine for the four pictures, `--restart` for the real restart), checks the page's groups, both flips and the pending marks, the refusal of a restart with a running turn then the forced one, and the tile and route after the restart. Pictures in `BENCH_OUT` (default `bench/shots-plugins-reglages`): `<light|dark>-<desk|phone>.png`, each checked for console errors.
