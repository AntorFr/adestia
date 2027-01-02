# Working on Adestia

Conventions for anyone — person or agent — writing code in this repository.
`docs/systemes/` records what the product is and why it is shaped so, subsystem by subsystem
(`docs/adr/` holds the decisions); this file records how work gets done to it.

## Code and commands

npm workspaces: `packages/content` owns the markdown grammar; `packages/drivers`
owns the engine contract and adapters; `packages/schemas` owns extension and wire
contracts; `packages/server` owns boot, HTTP and turns; `packages/web` owns the
React shell, editor and runtime plugin loader. `ARCHITECTURE.md` is the module
map; the pages of `docs/systemes/` describe the built journeys and screens.
Current defects and unfinished work live in `.agent/status.md`; release history
lives in `CHANGELOG.md`, design reasons in `docs/adr/`.

After `npm ci`, from the repository root:

```sh
npm test             # vitest run, then node --test for plugins; allow 7+ minutes
npm run typecheck    # workspace tsc builds, then web --noEmit
npm run lint         # eslint packages plugins; part of the attested suite
npm run build        # server/dependencies, then the web shell and its vendor/SW files
```

Four levels, same test names, one `resultats.xml` format:

| Level | Command | Plays | Duration |
|---|---|---|---|
| `local` | `scripts/suite-locale.sh` | install, typecheck, lint, vitest without browser files, plugins; no build, guards or boot | ~10 min |
| `ecrans` | `node scripts/niveaux.mjs ecrans <base>` | only the screen tests of the screens the work touches (`scripts/suite-ecrans.sh`: the builds, then one vitest); none touched: nothing is installed, built or played, `1..0` | see README |
| `fiche` | `node scripts/niveaux.mjs fiche <base>` | the whole suite minus the screen tests of untouched screens | see README |
| suite | `scripts/suite-attestee.sh` | everything: build, guards, boot | ~35 min |

`<base>` is a commit, the feature's fork point from `main` (`git merge-base origin/main HEAD`); the chain passes it as `{base}`. `ecrans` is what a pod plays for its screens (the local level is played apart: `scripts/suite-locale.sh`), `fiche` is the proof of a feature, the suite is the epic's end; the changed files are `git diff <base> HEAD`,
read against the map `scripts/ecrans.json`. `node scripts/niveaux.mjs --lister ecrans|fiche <base>` prints what
a level would play and plays nothing (no `npm ci` needed: the script reads imports with its own scanner); `node scripts/niveaux.mjs --liste ecrans <base>` prints only the screen-test files `ecrans` would play, one per line; `--fichiers-ecran` prints every screen-test file (the rule `suite-locale.sh` uses: a file citing `playwright`, `chromium` or `launch.mjs`, or using `launch`/`open`/`newBrowser` from `./charte-browser`); `--verifier` checks the map; `--socle <base>` prints every test file the change can reach (`socle_liste`; a shared file that would take nearly all screen tests keeps only its own and one witness per screen, docs/systemes/outillage.md), which `scripts/jouer.sh <list>` (`jouer`) plays alone: typecheck, build, those files, `1..0` on an empty list. `node scripts/tests-fichiers.mjs "<name>"…` prints `name<TAB>file` for each test file holding a named test (`fichiers`; no install); `scripts/rejouer.sh "<name>"…` replays only
named tests (JUnit names, quoted if spaced), each with its whole file, and fails on a name that matches no test.
`.sdlc.yaml` declares the install once (`tests.installation: npm ci`, played by the chain before `ecrans:` and `rejouer:`, which no longer start with it; `rejouer.sh` assumes it is done) and the selection tooling (`tests.outillage`, read from `origin/main`).
The tag's check accepts only a `tests-complets` status whose description begins with « niveau » (`success niveau suite · …`); a bare `success` is refused.

One test file: `npx vitest run packages/web/test/<file>.test.tsx` from the root.

`npm test` does not run `bench/tests/*.test.mjs`: those are `node --test bench/tests/<file>`,
and the attested suite plays two of them (`doc-besoin.test.mjs`, `bench-once.test.mjs`).

## A commit is green when it is attested

GitHub Actions plays no suite (rule R15 of the SDLC chain this repository is built by, `homelab-sdlc-core`: a commit is proved by a suite played once, off the forge, whose result is the `tests-complets` commit status). `attester` is that chain's tool, present in its night pods; without it, run `scripts/suite-attestee.sh` yourself for the same suite and report (`resultats.xml`), and leave the status to the chain. The suite is declared in `.sdlc.yaml`
(`tests:`) and played by `scripts/suite-attestee.sh` — install, typecheck, lint,
builds, tests, guards, boot — which writes one JUnit report. Push the branch, make sure it contains
`origin/main`, then `attester --cible main --publier`: it plays the suite on a clean extraction
of `HEAD` and, only if green, sets the `tests-complets` status on the commit. Never set that
status by hand. A skipped test turns it red, so Playwright must be present. A commit pushed
afterwards needs a new attestation. The image is built on a `v*` tag only, after a job that
checks the status.

The catalogue browser suite builds a missing shell when Playwright is available.
Without Playwright it explicitly skips; a green run then does not prove those
screens. It only builds a *missing* shell: after changing
`packages/web`, run `npm run build` first, or a stale shell fails those tests. For Vite hot reload, use `npm run dev --workspace @antorfr/adestia-web`
with the server running on port 8730. For a seeded instance, use the launcher below.

## A fresh worktree needs its install checked, not assumed

The grammar comes from a git dependency — a fork of
`micromark-extension-directive`, pinned by commit — and a first `npm install`
in a new worktree has twice announced "added 525 packages" while leaving that
one out.

The symptom does not look like a missing package. A content test fails on
`\:::`, colons escaped, because the grammar that parses `:::` is absent and a
grammar that does not know a construct neutralises it. It reads exactly like a
serialiser bug, and it is not one. So before believing a red in
`packages/content`:

```sh
ls node_modules/micromark-extension-directive || npm ci
```

`npm ci`, never `npm install`: an install resolves the git dependency afresh
and has replaced the fork with the registry's package without a word — the
same symptom, a `\:::` in a content test, from the opposite cause.

The same shared `node_modules` hides a second trap: its `@antorfr/*` links
point at the PRIMARY checkout, so a resolver that follows them reads another
branch's packages. None of the three resolvers here does any more — the
typecheck (`tsconfig.base.json`), the tests (`vitest.config.ts`) and the web
build (`packages/web/vite.config.ts`) each map every workspace package to the
sources beside it. Anything else that resolves `@antorfr/*` from a worktree
(a script run by hand, a new tool) reads `main` unless it is told the same.

## If it draws something, look at it

A change to the interface is not finished because the tests pass. Tests render
components; they do not say where a thing SITS, whether it survives the dark,
or whether a new strip eats the panel below it. This repository has shipped a
tab strip that turned the thread into three empty columns and a title that
truncated to "Plan d…", both green, both obvious in one screenshot.

**So when Docker is available and the change touches the shell, run the bench
before merging:**

```sh
bench/run.sh bench/scenarios/<your-change>.mjs
```

It builds the image by explicit path, boots it with a throwaway data
directory, drives headless Chromium against it in a container, and removes
everything it made. Write a scenario per change — a dozen lines: seed the
thread, script the events the server would have sent, take a picture at each
state worth a look. `bench/scenarios/turn-parts.mjs` is the worked example,
and `bench/README.md` holds the traps (an attached turn never lets the network
go idle; the container has no bold font; the engine is faked unless
`BENCH_REAL_ENGINE=1`, and `bench/live-codex.sh` boots a real one).

Nothing installs on the machine: the browser lives in its own image. When
Docker is NOT available, say so in the report rather than passing green off as
seen — "the suite is green" and "I looked at it" are different claims.

**Without Docker** (a pod, a plain host), the same instance runs on the host after
`npm run build`:

```sh
node bench/launch.mjs --engine fake                          # scripted engine, deterministic
CLAUDE_CODE_OAUTH_TOKEN=… node bench/launch.mjs --engine claude   # the plain binary, a real turn
```

Each prints `listening on <url>` and runs until SIGTERM, which removes its
throwaway data. `--engine claude` refuses to start without the token. Flags
(`--skin`, `--locale`, `--seed`, `--port`, `--data`) and the format of a seed are
in `bench/README.md`. This is how you LOOK at a change without Docker; say which
you used.

To see EVERY screen — light and dark, desk and phone — in one go:

```sh
node bench/sweep.mjs [--skin <id>] [--only E-4,E-9]   # 124 PNGs (31 screens x 2 themes x desk/phone) in bench/shots-sweep/<skin>/ (`default` without `--skin`)
```

It needs the build and Playwright from the environment (`npm root -g`), nothing
else; it exits non-zero naming each screen whose proof selector is missing or that
shows a loading or error screen. Pictures are for LOOKING at: open the few that
your change touches.

## A handshake waits for a SIGNAL, never for a number of turns

Two tests waited for a turn to be running by spinning the event loop — one a
bare `setImmediate`, one a two-hundred-iteration loop — and both were green on
every machine that was not busy. A GitHub runner is always busy: one of them
took `main` red, on an assertion (`expect(channel.busy(…)).toBe(true)`) that
names the queue and says nothing about the wait that had actually run out.

The signal exists in every case here, because the fake driver belongs to the
test. The desk registers a chain synchronously inside `admit`, BEFORE it pulls
the driver, so a driver that resolves a promise on its first `runTurn` says
"the chain is at the counter" and cannot say it too early:

```ts
let pulled!: () => void
const running = new Promise<void>((resolve) => { pulled = resolve })
const driver = { async *runTurn() { pulled(); await held; /* … */ } }

const first = channel.run(caller, threadId, 'lent')
await running // never `await new Promise(setImmediate)`
expect(channel.busy(caller, threadId)).toBe(true)
```

Counting turns is a race dressed as a delay, and it fails where it is hardest
to read: on someone else's machine, in a run nobody can reproduce.

## Committing

- **Stage by explicit path, and commit by explicit path.** `git add -- <paths>`
  then `git commit -m … -- <paths>`. Never `git add -A`, never a bare
  `git commit`. Worktrees make a shared index much less likely; explicit paths
  are what make it not matter.
- **Run `git status` before the first write** of a session, and re-read
  `git show --stat` after committing. Never commit what you did not write.
- Commit messages are in English, in the imperative, and say **why** — the
  what is already in the diff.
