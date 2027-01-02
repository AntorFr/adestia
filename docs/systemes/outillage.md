# Outillage — test levels, the attested suite, screen tests, bench, seeds and sweep

The tooling is what proves a change and lets a developer, a person or a night agent, look at it:
the four test levels and the suite that attests a commit, the screen tests and the inventory that
classifies them, the launcher on a scripted engine, the capture sweep and the data it seeds.
Stable identifiers: `B-n` needs, `P-n` journeys, `E-n` screens, `AD-n` decisions.

## Index

| Page | Holds |
|---|---|
| `docs/systemes/outillage/tests-ecran/README.md` | the inventory's rule, the format of a line, the guard, the clusters and the files kept out of the inventory |
| `docs/systemes/outillage/tests-ecran/existants.txt` | the screen tests as they were before any lightening, `<file> > <JUnit name>`, one per line |
| `docs/systemes/outillage/tests-ecran/avant.md` | the duration of each screen-test file before any lightening, and how it was measured |
| `docs/systemes/outillage/tests-ecran/web-chat-charte.md` | cluster: the chat and the charter, through a browser |
| `docs/systemes/outillage/tests-ecran/web-hors-ligne-acces.md` | cluster: the offline band (B-19) and the access-refused page |
| `docs/systemes/outillage/tests-ecran/web-mcp-pages.md` | cluster: the MCP screens and the pages, through a browser |
| `docs/systemes/outillage/tests-ecran/bench-chat.md` | cluster: the bench tests of the chat |
| `docs/systemes/outillage/tests-ecran/bench-pages.md` | cluster: the bench tests of the pages |
| `docs/systemes/outillage/tests-ecran/bench-plugins-shell.md` | cluster: the bench tests of the plugins and the shell |
| `docs/systemes/outillage/tests-ecran/serveur.md` | cluster: the server tests that name the browser |

| ADR | Decision |
|---|---|
| `docs/adr/0501-ad-2-launcher-on-the-fake-engine.md` | AD-2: a launcher on the fake engine, outside the product |
| `docs/adr/0502-ad-3-captures-without-docker.md` | AD-3: captures without docker, Playwright from the environment |
| `docs/adr/0503-ad-preuve-1-suite-is-one-script.md` | AD-preuve-1: the suite is one script, declared in `.sdlc.yaml` |
| `docs/adr/0504-ad-preuve-2-no-ci-workflow.md` | AD-preuve-2: there is no `ci.yml`; the guards that read it read the script |
| `docs/adr/0505-ad-preuve-3-image-on-tag-after-attestation.md` | AD-preuve-3: the image is built on a `v*` tag only, after the attestation is checked |
| `docs/adr/0506-ad-preuve-4-main-requires-tests-complets.md` | AD-preuve-4: `main` requires `tests-complets` |
| `docs/adr/0507-ad-preuve-5-local-level-and-replay.md` | AD-preuve-5: a local level and a single-test replay |
| `docs/adr/0508-ad-ecran-1-screen-test-checks-display.md` | AD-ecran-1: a screen test checks display; an effect is checked through its door |
| `docs/adr/0509-ad-niveaux-1-one-script-computes-the-levels.md` | AD-niveaux-1: one script computes the levels |
| `docs/adr/0510-ad-niveaux-2-file-touches-screens-by-import.md` | AD-niveaux-2: a file touches the screens whose entry imports it |
| `docs/adr/0511-ad-niveaux-3-tests-declare-their-screens.md` | AD-niveaux-3: each screen test declares its screens in the map |
| `docs/adr/0512-ad-niveaux-4-replay-whole-file.md` | AD-niveaux-4: `rejouer:` replays a whole file |
| `docs/adr/0513-ad-niveaux-5-tag-check-requires-niveau.md` | AD-niveaux-5: the tag's check requires a description that begins with « niveau » |
| `docs/adr/0514-ad-ecrans-liste-1-ecrans-liste.md` | AD-ecrans-liste-1: `tests.ecrans_liste` prints the screen-test files `ecrans:` would play |
| `docs/adr/0515-ad-ecrans-places-1-places-before-the-graph.md` | AD-ecrans-places-1: placed paths are decided before the import graph |
| `docs/adr/0516-ad-ecrans-places-2-off-screen-paths.md` | AD-ecrans-places-2: off-screen paths touch no screen |
| `docs/adr/0517-ad-ecrans-places-3-package-json.md` | AD-ecrans-places-3: `package.json` touches E-15 for its version only |
| `docs/adr/0518-ad-ecrans-places-4-ecrans-json.md` | AD-ecrans-places-4: `scripts/ecrans.json` touches the screens it changes |
| `docs/adr/0519-ad-ecrans-places-5-components-css.md` | AD-ecrans-places-5: `components.css` touches the screens that cite a changed class block |
| `docs/adr/0520-ad-ecrans-places-6-i18n.md` | AD-ecrans-places-6: `i18n.ts` touches the screens that cite a changed sentence |
| `docs/adr/0521-ad-ecrans-places-7-one-test-per-path.md` | AD-ecrans-places-7: one test per placed path |
| `docs/adr/0522-ad-ecrans-sans-local-1-ecrans-plays-screens-alone.md` | AD-ecrans-sans-local-1: `ecrans` plays the touched screen tests alone |
| `docs/adr/0523-ad-ecrans-sans-local-2-install-declared-once.md` | AD-ecrans-sans-local-2: the install is declared, once per extraction |
| `docs/adr/0524-ad-ecrans-sans-local-3-tooling-read-from-main.md` | AD-ecrans-sans-local-3: the selection tooling is read from `origin/main` |
| `docs/adr/0525-ad-socle-1-socle-liste.md` | AD-socle-1: `--socle <base>` prints the test files a change can reach |
| `docs/adr/0526-ad-socle-2-jouer-plays-a-list.md` | AD-socle-2: `tests.jouer` plays a list of test files |
| `docs/adr/0527-ad-socle-3-tooling-declared.md` | AD-socle-3: the socle tooling is declared |
| `docs/adr/0528-ad-fichiers-1-tests-fichiers-names-in-files-out.md` | AD-fichiers-1: `tests.fichiers` brings test names to files |
| `docs/adr/0529-ad-fichiers-2-name-to-file-runner-by-runner.md` | AD-fichiers-2: how a name comes down to its file, runner by runner |
| `docs/adr/0530-ad-fichiers-3-declared-with-its-tooling.md` | AD-fichiers-3: `tests.fichiers` is declared with its tooling |
| `docs/adr/0531-ad-rapport-etapes-1-tool-step-is-no-case.md` | AD-rapport-etapes-1: a test tool's step is no case of the report |
| `docs/adr/0532-ad-rouge-31-1-every-runner-plays-the-full-sweep.md` | AD-rouge-31-1: every runner that plays screen tests in vitest sets the suite's environment, `BENCH_FULL_SWEEP=1` included |
| `docs/adr/0533-ad-ecrans-communs-1-shared-file-plays-subjects-and-witnesses.md` | AD-ecrans-communs-1: in the socle, a shared file plays its own tests and one witness per screen |
| `docs/adr/0534-ad-ecrans-communs-2-witnesses-and-subjects-in-the-map.md` | AD-ecrans-communs-2: the map declares shared files, their tests and the witnesses, held by a guard |

## Needs

- **B-2** — A developer launches Adestia locally with one documented command and no docker,
  either on the **fake engine** (a scripted fake driver, deterministic turns; AD-2) or on the
  **real Claude engine** with only `CLAUDE_CODE_OAUTH_TOKEN`; the Copilot and Codex engines keep
  their fakes in the tests, and their real runs stay manual. *(P-15)*
- **B-3** — A developer captures every screen in light and dark, at desk and phone width, for a
  chosen skin, with one documented command that needs no docker (Playwright and Chromium from the
  environment), on seeded data that exercises the screen's states. *(P-15)*
- **B-4** — A newcomer, person or agent, finds in the repository what the product does, its
  screens, its data, its map, invariants and decisions (the subsystem pages of `docs/systemes/`,
  `docs/adr/`, `ARCHITECTURE.md`), its look (`docs/charte.md`), how to build, test and launch it
  (`README.md`, `CLAUDE.md`); what these say is true of the code. *(P-15)*
- **B-5** — `.agent/status.md` says the state — current version, what is known broken or half
  built, the traps still true — in under 150 lines; the history of versions lives in
  `CHANGELOG.md`, in version order. *(P-15)*
- **B-11** — The code carries each idea once: no duplicated helper, no second implementation of a
  module that exists, no dead export or file, no comment pointing to a document absent from the
  repository; `app.ts` mounts routes and holds no business logic; the test stub driver is shared.
  The targets are the refactoring register (`docs/systemes/socle/qualite.md`), and each target is
  closed or written down as kept, with its reason. *(P-15)*
- **B-12** — Typecheck, lint and the whole test suite are green on every tranche, proved by
  `attester --publier` on the pushed head; lint is part of that suite. *(P-15)*
- **B-13** — Every defect of the register (AD-17) is either repaired with a test that failed
  before, or leaves the register as *not reproduced*, or is kept under Known defects with its
  reason. None disappears unwritten. *(all journeys)*
- **B-15** — A changed behaviour is written in `CHANGELOG.md`, and in the journey or screen that
  states it, in the same task. *(all)*
- **B-16** — A repaired screen shows right under the four skins, in `en` and `fr`, in both themes,
  at desk and phone width (AD-20); a word the user reads is in their language, except data the
  author wrote and the sentences the server builds for a schedule note's problem or a listening-post
  line (P-12 step 6, kept under Known defects, AD-17). *(all screens)*

## P-15 — Develop Adestia

A developer, a person or a night agent without docker, changes Adestia's code, checks it and looks
at it.

1. Install and check the install: `npm ci` (never `npm install`), then
   `ls node_modules/micromark-extension-directive` (`CLAUDE.md`).
2. Build, typecheck, lint and test: `npm run build`, `npm run typecheck`, `npm run lint`
   (`eslint packages plugins`), and `npm test` (vitest, then `npm run test:plugins` with
   `node --test`). No workflow plays them: `attester --publier` plays `scripts/suite-attestee.sh` on
   a clean checkout of the pushed commit and sets the `tests-complets` status, which a `v*` tag
   build checks before publishing the image (B-12). The server tests share one support module
   (`packages/server/test/support/`: fake driver, git repository, temp dirs; R-9), wait on signals
   the test owns rather than on turns or fixed delays (R-10), and `npm test` runs the catalogue
   screens suite when Playwright is there, building the shell it needs, and says `no playwright`
   when it is not (R-14).
3. Run from source on the real engine: build, then `node packages/server/bin/adestia.js`, with
   `CLAUDE_CODE_OAUTH_TOKEN` in the environment for claude-code. For the shell's hot reload,
   `npm run dev --workspace @antorfr/adestia-web` (Vite, which proxies `/api`, `/plugins` and
   `/manifest.webmanifest` to `127.0.0.1:8730`).
4. (B-2) Launch locally, `node bench/launch.mjs --engine fake|claude`, with one documented command
   and no docker, either on the fake engine (AD-2) or on real Claude with only
   `CLAUDE_CODE_OAUTH_TOKEN`. The fake engine is a bench tool (`bench/fake-engine.mjs`), not a product
   mode. The Copilot and Codex engines keep their fakes in the tests.
5. Docker only: look at a change with `bench/run.sh bench/scenarios/<change>.mjs`, which builds the
   image, fakes the engine (unless `BENCH_REAL_ENGINE=1`), drives headless Chromium in a container
   and drops screenshots in `bench/shots/`; `bench/live-codex.sh` runs a real codex engine.
6. (B-3) Capture every screen, `node bench/sweep.mjs [--skin <id>] [--locale en|fr] [--out <dir>]
   [--only E-n]` (AD-3), in light and dark, at desk and phone width, for a chosen skin, on seeded
   data and with no docker: 124 captures in `bench/shots-sweep/<skin>/`, and a non-zero exit naming
   each screen that did not show.
7. (B-4, B-5) Find what the product does in the subsystem pages and their ADRs, and the current
   state in `.agent/status.md` (under 150 lines) with the history in `CHANGELOG.md`.
8. (B-11) Work on code that carries each idea once, following the refactoring register.
9. Commit by explicit path in a worktree; the work comes back to `main` before it is tagged
   (`CLAUDE.md`).

Needs: B-2, B-3, B-4, B-5, B-11, B-12, B-13, B-15, B-16

## The test levels

Four levels play the same test names and write one JUnit report, `resultats.xml`, through
`scripts/suite-rapport.mjs`.

| Level | Command | Plays |
|---|---|---|
| `local` | `scripts/suite-locale.sh` | install, typecheck, lint, vitest without the browser files, the plugins' tests; no build, guards or boot |
| `ecrans` | `node scripts/niveaux.mjs ecrans <base>` | only the screen tests of the screens the work touches (`scripts/suite-ecrans.sh`: the builds, then one vitest); none touched: nothing is installed, built or played, `1..0` |
| `fiche` | `node scripts/niveaux.mjs fiche <base>` | the whole suite minus the screen tests of untouched screens (`ADESTIA_EXCLURE_ECRANS`) |
| suite | `scripts/suite-attestee.sh` | everything: build, guards, boot |

- **Rule R27 of the chain.** A pod's work plays the local level plus the screen tests of the
  screens it touches; a feature's proof plays `fiche`; only an epic's end plays the suite (AD-niveaux-1).
- **`<base>`** is the feature's fork point from `main` (`git merge-base origin/main HEAD`); the
  changed files are `git diff <base> HEAD`, read against `scripts/ecrans.json`.
- **What a level plays.** `scripts/niveaux.mjs` has no dependency (its own import scanner, no
  `node_modules`): `--lister ecrans|fiche <base>` prints what a level would play and plays nothing;
  `--liste ecrans <base>` prints only the screen-test files `ecrans` would play, one per line
  (`tests.ecrans_liste`, AD-ecrans-liste-1); `--fichiers-ecran` prints every screen-test file;
  `--verifier` checks the map; `--socle <base>` prints the socle (below).
- **The screen map** (`scripts/ecrans.json`, AD-niveaux-2, AD-niveaux-3). `entrees` and `dossiers`
  give, per screen, the files whose change touches it; `tests` gives, per screen-test file, the
  screens it drives, or `toujours`. A screen-test file absent from the map is always played and
  `--verifier` fails naming it. Paths with a place are decided before the import graph
  (AD-ecrans-places-1 to 7); what no rule places touches every screen: in doubt, play.
- **Screen tests, in the levels.** `estTestDEcran`: a test file citing `playwright`, `chromium` or
  `launch.mjs`, or using `launch`, `open` or `newBrowser` from `./charte-browser`. It is a wider rule
  than the inventory guard's (below).
- **Replay.** `scripts/rejouer.sh "<name>"…` replays only named tests, each with its whole file,
  and fails on a name that matches no test; `etape > typecheck` and `etape > lint` replay a step
  (AD-niveaux-4, AD-preuve-5). It assumes `tests.installation` (`npm ci`) is done.
- **One environment for vitest.** Every runner that plays screen tests in vitest — `suite-attestee.sh`,
  `jouer.sh`, `rejouer.sh`, `suite-ecrans.sh` — sets the suite's variables on it, `BENCH_FULL_SWEEP=1
  ADESTIA_PATIENCE=4`: the full capture sweep of B-3 is played, never skipped, at every level that
  reaches `bench-besoin.test.ts`; a vitest guard of `packages/server/test/` names the runner and the variable it
  lacks (AD-rouge-31-1). `suite-locale.sh`, which plays no screen-test file, sets only `ADESTIA_PATIENCE`,
  and a developer's `npx vitest run` leaves the sweep out.
- **The declaration.** `.sdlc.yaml` `tests:` holds `commande`, `rapport`, `format`, `delai`,
  `local`, `installation`, `outillage`, `rejouer`, `ecrans`, `ecrans_liste`, `fiche`, `fichiers`, `socle_liste`
  and `jouer`. `outillage` lists the scripts that decide and play a level; the chain reads them from
  `origin/main`, so a branch cannot lighten its own level (AD-ecrans-sans-local-3).
- **Durations.** Local about 10 minutes (2846 tests), the suite about 35 minutes (3491 tests); the
  README states `ecrans`, `fiche` and `ecrans_liste` on three real `{base}`: a screen file, a shared
  file, a server-only change.

### The socle

The socle of `<base>..HEAD` is the list of test files whose outcome the change may alter, less the screen
tests a shared file leaves to `fiche` and the suite (rule R37 of the chain): `tests.socle_liste` (`node scripts/niveaux.mjs --socle {base}`) prints it, `tests.jouer`
(`scripts/jouer.sh {fichiers}`) plays a list of files alone. The rule is **in doubt, in** (AD-socle-1):
an off-screen test is in the socle when it changed, imports a changed file, reads a changed path,
launches or serves one, or when what prepares it changed; screen tests are the ones `--liste ecrans`
gives, except for a shared file (below). `jouer.sh` types, builds, plays the files alone, writes one report with the same test names,
and plays nothing on an empty list (`1..0`, exit 0); a line that is not a playable test file is an
error (AD-socle-2). Its scripts are in `tests.outillage` (AD-socle-3).
A red test is known by its *name* and played by its *file*: `tests.fichiers`
(`node scripts/tests-fichiers.mjs {tests}`) prints `name<TAB>path` for each test file of the suite that
holds a name, nothing for a name that comes down to no file (`etape > vitest`); it needs no install and
plays nothing (AD-fichiers-1 to AD-fichiers-3).

### Shared files and witnesses

A file shared by nearly all screens does not replay them all in the socle: it plays the tests whose
subject it is, and one **witness** per screen it touches (AD-ecrans-communs-1). `communs` and `temoins` of
`scripts/ecrans.json` declare them (AD-ecrans-communs-2). The choice is made changed file by changed file,
then united. A file keeps its whole choice when that choice holds less than 80 % of the screen tests, when
the change cannot be read or attributed, or when the file is deleted; a file `communs` names that no rule
places (`tokens.css`, `frame.css`) counts as attributed, so it can be reduced. A touched screen keeps all its tests
when it has no valid witness or names the file among its `entrees`; a screen test absent from the map is
always played; a `toujours` test is kept only as a subject of the group. A screen regression that only an unplayed test sees shows at level `fiche` or in the suite
(at the end of the epic for a slice).

Test names below are files `<name>.test.ts` of `packages/web/test/`, except `bench-ensemble`, in
`packages/server/test/`.

| Group | Files | Tests whose subject it is |
|---|---|---|
| `coque` | in `packages/web/src/`: `main.tsx`, `plugins/loader.ts`, `plugins/words.ts`; in its `app/`: `CanvasHeader.tsx`, `ScreenEdges.tsx`, `SkinSlot.tsx`, `owners.ts`, `paths.ts`, `request.ts`, `sections.ts`, `serverReach.ts`, `skin.ts`, `trail.ts`, `useContributions.ts`, `useMobile.ts`, `usePage.ts`, `useRoute.ts`, `useSplit.ts`, `useSwipe.ts`, `useTheme.ts` | `bench-ensemble` (the sweep of every screen), `besoin-charte-browser`, `besoin-hors-ligne-browser`, `besoin-chargements-browser` |
| `styles` | in `packages/web/src/app/`: `tokens.css`, `shell.css`, and `canvas.css`, `frame.css`, `icons.css`, `mobile.css`, `offline.css`, `components.css` of `styles/` | `bench-ensemble`, `besoin-charte-browser`, `besoin-charte-comportement`, `besoin-chat-narrow-browser` |
| `composants` | in `packages/web/src/app/`: `ui/`, `Icon.tsx`, `icons.ts` | `besoin-charte-browser`, `besoin-charte-comportement`, `besoin-chargements-browser`, `besoin-popover-bandeau-tardif-browser`, `besoin-rouge-23-spinner-config`, `besoin-rouge-25-menu-rouage-browser` |
| `textes` | `packages/web/src/app/i18n.ts` | `besoin-charte-browser` |

| Witness (`packages/web/test/`) | Screens |
|---|---|
| `besoin-charte-comportement` | E-1, E-9, E-10, E-11, E-13, E-14, E-15, E-19 |
| `besoin-charte-browser` | E-21 |
| `besoin-pages-browser` | E-2, E-3, E-4, E-7, E-8 |
| `besoin-pages-ensemble-browser` | E-5, E-6, E-23 |
| `besoin-chat-browser` | E-16, E-17, E-18 |
| `besoin-etat-projet-browser` | E-31, E-36 |
| `ensemble-hors-ligne-browser` | E-32 |
| `besoin-programmes-ecrans-ensemble` | E-33, E-40, E-41 |
| `besoin-bibliotheque-browser` | E-37, E-42 |
| `besoin-dossiers-reglages-ecran-browser` | E-39 |
| `besoin-synthese-browser` | E-synthese-1, E-synthese-2 |

E-20, E-22 and E-24 to E-30 have no test of their own, hence no witness.

Screen tests chosen for a one-file change, out of 70 screen-test files, without and with the reduction:

| Changed file | Without (`--liste ecrans`) | With (`--socle`) | Level `fiche` |
|---|---|---|---|
| `app/owners.ts` (`coque`) | 70 | 14 | 70 |
| `app/styles/frame.css` (`styles`) | 70 | 13 | 70 |
| `app/ui/Loading.tsx` (`composants`) | 70 | 15 | 70 |
| `app/ui/Button.tsx` (`composants`) | 64 | 15 | 64 |
| `bench/launch.mjs`, or a file neither `communs` nor any rule places (`packages/web/vite.config.ts`) | 70 | 70 | 70 |

**Adding a screen test**: declare it in `tests`; if it is the first of its screen, add the screen to
`temoins` in the same change, or the guard (`packages/server/test/ecrans-temoins-garde.test.ts`, which reads the map
`HEAD` commits, not the working tree) fails naming the screen. **Adding a shared file**: until
`communs` names it, nothing is reduced for it.

## The attested suite

- **Green is an attestation.** GitHub Actions plays no suite (rule R15 of the chain): a commit is
  proved by the suite played once, off the forge, whose result is the `tests-complets` commit status.
  `attester` is the chain's tool; without it, `scripts/suite-attestee.sh` plays the same suite and
  writes `resultats.xml`, and the status is left to the chain. Never set the status by hand; a commit
  pushed afterwards needs a new attestation.
- **The suite** (AD-preuve-1): install, typecheck, lint, the server and web builds (before the tests:
  the browser suites drive the built server and shell), `npm test`, the guards
  `bench/tests/doc-besoin.test.mjs` and `bench/tests/bench-once.test.mjs`, and a boot of the built
  server answered by `/api/health`. A skipped test turns the status red, so Playwright is part of the
  pod image. A step that runs a test tool (vitest, plugins, web-navigateur, guards) is no case of
  `resultats.xml`: its tests report themselves, and a failed tool shows by the exit status
  (AD-rapport-etapes-1).
- **The gate.** A ruleset on `main` requires `tests-complets` (AD-preuve-4). The image is built on a
  `v*` tag only, after a job that accepts only a `success` status whose description begins with
  « niveau » (`success niveau suite · …`; AD-preuve-3, AD-niveaux-5); no `ci.yml` exists (AD-preuve-2).
- **Documentation guards.** `bench/tests/doc-besoin.test.mjs` checks the relative Markdown link
  targets (excluding package tests, nested spike documents and skills), the `var(--x` uses in the
  stylesheets against their definitions, and the version rule of B-5: after a stable tag the last
  `CHANGELOG.md` title is that tag or its next version; after a series pre-release `vX.Y.Z-serie.K`
  it is `vX.Y.Z-serie.J` with `J <= K+1` or `vX.Y.Z`; `.agent/status.md` cites that title, and no
  existing stable tag lacks its entry. Only tags merged into HEAD count; the rule is the pure
  `checkVersions` of `bench/tests/lib/doc-version.mjs`, pinned by `doc-version.test.mjs`, and
  `scripts/suite-attestee.sh` fetches tags when the clean extraction has none.
- **Waits.** A handshake waits for a signal the test owns, never for a number of turns. The waits of
  `bench/sweep.mjs` (but for one 700 ms settling pause of `bench/lib/capture.mjs`) and of the browser
  suites that adopt it are scaled by one factor, `ADESTIA_PATIENCE` (an integer, 1 by default;
  `scripts/suite-attestee.sh` sets 4 on the vitest step; a value that is not an integer of at least 1
  reads as 1). In those suites a Playwright delay goes through `patience()` of
  `packages/web/test/patience.ts`, never a literal, and a `waitForTimeout` that remains is a pause
  scaled too, with a `// pause fixe : <reason>` comment above it. The helper `charte-browser.ts`
  waits for the chat shell in `open()` through `awaitShell()` (the instance answers, then
  `.adestia-chat` within 60 s, and on expiry an error naming the URL, the route and the start of the
  page text, or the missing `packages/web/dist-web`; it never builds the shell; this ceiling is fixed
  on purpose and not scaled). A test that is red in the full suite and green alone measures the load,
  not the product.

## Screen tests and their inventory

- **The rule** (AD-ecran-1). A screen test checks display: where a thing sits, what it shows, its
  visual state. What the server or a module does (delete then read back, refuse, persist) is proved
  by its door, a route, an API or a module, without a browser. Every screen-test file is classified
  in a cluster of `docs/systemes/outillage/tests-ecran/`, one table line per test: `affichage`,
  `effet`, `scindé` or `sans-porte`, with the out-of-screen test that carries an effect and the
  reason when there is no door. No display assertion is removed.
- **The guard.** `node scripts/tests-ecran.mjs` (played by `packages/server/test/tests-ecran-garde.test.ts`)
  fails on a screen file in no cluster, an effect that cites a missing test, a `sans-porte` without a
  reason, and a test of `existants.txt` that lost its line. It reads files that cite `chromium` or
  `playwright` (`MOTIF_ECRAN`); a helper-only browser test is a screen test for the levels and stays
  under « Hors inventaire » of the inventory's README until its cluster is classified.
- **Out-of-screen tests.** The `*-hors-ecran.test.*` files under `packages/server/test`,
  `packages/web/test` and `plugins/*/test`, plus `packages/web/test/besoin-pages-code.test.ts` and
  `plugins/planif/test/api-crlf-notes.test.js`, are played by the local level.
- **Durations.** `scripts/mesurer-tests-ecran.mjs` measures each screen-test file alone, with the
  attested suite's options; `avant.md` holds the measure before any lightening and the README states
  the measure after, per cluster and in total.
- **A new browser test** is declared in `scripts/ecrans.json`, joins a cluster, and reaches the
  browser through `charte-browser.ts` or names `playwright` or `chromium` in its text.

## The bench, the seeds and the sweep

- **Launcher** (AD-2). `node bench/launch.mjs [--engine fake|claude] [--skin <id>] [--locale en|fr]
  [--seed <name>] [--port <n>] [--data <dir>]` prints `listening on <url>` and runs until SIGTERM,
  which removes its throwaway data. `--engine claude` refuses to start without the token.
  `bench/fake-engine.mjs` is the scripted `Driver`: the last user message is matched against an
  ordered list of `{ when, events }`; no match echoes the message; no clock, no random id.
- **Docker bench.** `bench/run.sh bench/scenarios/<change>.mjs` builds the image by explicit path,
  boots it with a throwaway data directory, drives headless Chromium in a container and removes what
  it made. A scenario is a dozen lines: seed the thread, script the events the server would send,
  take a picture at each state worth a look (`bench/scenarios/turn-parts.mjs` is the worked example;
  `bench/README.md` holds the traps). Without docker, the same instance runs on the host with
  `node bench/launch.mjs --engine fake`.
- **Seeds.** `bench/seed/<name>.mjs` default-exports
  `async ({ workspace, dataDir, base, port, onClose }) => config`: it writes pages, thread files,
  plugin data and `.mcp` entries the way the product stores them and returns the YAML of the
  instance configuration. Seeds are data written to disk, never a route added or a mock of a module.
  One seed per instance configuration the screens need: `base`, `empty`, `config-writable`,
  `config-readonly`, `oidc` (with a stub identity provider, `bench/oidc-stub.mjs`, so the sign-in
  and refused gates of E-1 are real), and `plugins`. A seed may export `scripts` (fake-engine
  answers, `bench/seed/_scripts.mjs`), `engine` (MCP health and credential state the fake engine
  reports), `config` (`file: writable | readonly | none`; `none` is answered 404 on `/api/settings`
  by the launcher, since `start()` always has a `configPath`) and `ready({ url })` (the turns that
  must be running). `bench/seed/check.mjs` checks the seeds and names each measure in default.
- **Sweep** (AD-3). `node bench/sweep.mjs [--skin <id>] [--locale en|fr] [--out <dir>] [--only E-4,E-9]`
  captures every screen at 1440×900 and at a 390×844 touch viewport, in `light` and `dark`, to
  `<out>/<skin>/<E-n>-<name>-<theme>-<viewport>.png`: 124 pictures (31 screens × 2 themes × desk and
  phone). It needs the build and Playwright from the environment (`npm root -g`). A screen table
  lists the route, the gesture and the selector that proves the screen; the sweep exits non-zero
  naming each screen whose selector is missing or that shows a loading or error screen.
- **Looking.** A change to the interface is looked at, not only tested: tests render components, they
  do not say where a thing sits or whether it survives the dark. The report says which of the
  docker bench or the host launcher was used, or that neither was available.

## Seeded data for captures

What the sweep (B-3) needs so every state shows; what to seed, not how.

- **Instance configs**: one with `auth: none`; one with OIDC (signed in, signed out, refused group)
  for E-1 and sign-out in E-15; one started with a `configPath` on a writable file, one read-only,
  one without `configPath` (E-14); `locale: en` and `fr`; each of the four skins; an instance with no
  plugin and no page (empty E-2).
- **Workspace pages**: a section with sub-folders, page cards with tags, roles and status, finished
  pages, two stores carrying the same name (store marks); a page using every core block (lists,
  `:::list`, file listing, cards, tables, quotes, images, a lost and an ambiguous wikilink, an
  unknown block, a `from=` naming an absent plugin); a page whose vocabulary is broken (read-only and
  diagnostics); a page with attachments; a page with frontmatter of each field kind and an
  unparseable frontmatter; a collection page with members, and one with every member finished; a
  missing page address (404) and an out-of-reach one (403); a folder with a stray `app:`.
- **Brief**: a brief file with four items of different target types, and none.
- **MCP**: servers in each health state (connected, failed, needs-auth, pending, disabled), one OAuth
  server per person (connected and not), one declared in the config file (read-only), one shadowed;
  and no server at all.
- **Instructions**: instruction, skill and agent files, a delivered (plugin) file, an imported file
  with a source; a catalogue with importable items, one with none, one unreachable; and an empty
  instance.
- **Delegations**: tasks from two callers in running, done and failed states; and none.
- **Credential**: token stored, none, refused upstream.
- **Conversations**: none; several with each state dot (running, unread, idle), open tabs, archived
  ones; a thread with tool outcomes, an interrupted turn, an error, a held message, a pending
  permission question, signature cards in each state, an MCP connect prompt; a long context for the
  context pill's warn and hot levels; several models.
- **Problems**: a refused plugin, a degraded one (missing secret, stale source), background trouble.
- **Plugins**: todo lists with tasks (assignees, done, a task with a body); planif notes (valid,
  invalid, clock off); journals with entries and an empty journal; an atelier workbook; a trip with
  confirmed, suggested and dismissed items; listening-post sources and passages; a `.parcours.json`
  referenced by a page; a `type: meals` page; dated sub-pages for the timeline and status blocks; a
  scan feature enabled with a fake camera stream; a route of a plugin that is loaded without a view
  (E-20).
- **Network**: the shell cached by the service worker, then the network cut (E-21).
