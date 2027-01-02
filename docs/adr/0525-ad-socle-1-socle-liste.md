---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-socle-1 — `node scripts/niveaux.mjs --socle <base>` prints the socle; it reuses the level script

## Context and problem

Under rule R37 of the chain, a product that declares its *socle* (`tests.socle_liste`) and how to
play a list (`tests.jouer`) lets the chain play only the test files a change can affect, instead of
the whole suite at every step. Both are declared together. The *socle* of `{base}..HEAD` is the list
of test files whose outcome that change may alter; a file missing from it is a file the change cannot
turn red, apart from the screen tests a shared file leaves out (rule 2). The rule is **in doubt, in**: what the script cannot follow is in the socle.

## Decision

`tests.socle_liste: node scripts/niveaux.mjs --socle {base}` prints test files, one repository path
per line, sorted, nothing else on stdout, no line outside the repository, nothing installed (the
script's own import scanner), run in an extraction of HEAD with the history of `{base}`, within 10
minutes (it reads files, it plays nothing). A test file is one **the suite plays**, so that `jouer`
can play every line: `packages/*/test/**/*.test.{ts,tsx}` except `*.real.test.ts` (vitest),
`plugins/*/test/*.test.js` and `plugins/test/*.test.js` (`npm run test:plugins`),
`plugins/web/test-navigateur/*.test.js` (`test:web-navigateur`), and
`bench/tests/doc-besoin.test.mjs` and `bench/tests/bench-once.test.mjs` (the guards). Other
`bench/tests` files are never listed. Screen tests (`estTestDEcran`) are decided by rule 2, the
others by rule 1.

**Rule 1 — an off-screen test is in the socle when the change can alter it:**

- (a) the test file itself changed;
- (b) it reaches a changed file: the closure of its imports (`import type` and type-only specifiers
  are not followed), through sources, not stopping at `test/`;
- (c) it **reads** a changed file: a string literal of the test (or of a test file it imports in
  `test/`) equals a changed path, a folder holding it, or its base name — which covers
  `readFileSync` of `docs/**/*.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `scripts/*`, `.sdlc.yaml`,
  `package.json`;
- (d) it **launches or serves** one: a literal naming `bin/adestia.js`, `dist`, `dist-web`,
  `bench/launch.mjs` or a script, a spawned `node`/`sh`, reaches every file the built server and
  shell are made of (`packages/*/src`, `bench/launch.mjs` and its imports) or the named script;
- (e) what **prepares** it changed: `vitest.config.ts`, `packages/web/test/setup.ts`,
  `tsconfig*.json`, `package.json`, `package-lock.json`, `scripts/suite-*.sh`, `.sdlc.yaml`, any
  non-test file under `packages/<p>/test/` (harness, fixtures, corpus, snapshots, support) for the
  tests of `<p>`, any file under `plugins/<p>/test/` (and `plugins/test/`) for `<p>`'s tests: all
  tests of the affected set.

A changed file nothing places (not a doc, not read by any test, not an import) is in rule 1(e): all
off-screen tests. Documentation changes (`docs/`, `*.md`) reach only the tests that read them.

**Rule 2 — screen tests are the ones `--liste ecrans <base>` gives** (`calcul` and
`scripts/ecrans.json`): the screens touched, a shared-frame file (three kinds: a file `App.tsx` imports
directly that is no screen's entry; `setup.ts`; a `toujours` file) reaches every screen, an undeclared screen test is always in. The socle takes that list through
the same function, so the two cannot diverge. One exception, decided since: a file the map
declares shared plays its own tests and one witness per screen (AD-ecrans-communs-1).

## Considered options

- A second import scanner — rejected: the one of `niveaux.mjs` is the tested one.
- Listing by package (`packages/server/**` for any server change) — rejected: that is the whole suite.
- Following dynamic paths by evaluation — rejected: a literal it cannot match is a reason to include,
  not to skip; rule 1(e) covers the unplaced file.
- Selecting tests by name — rejected: `rejouer:` replays whole files for the same reason.

## More information

`docs/systemes/outillage.md` (the socle); AD-niveaux-2.
