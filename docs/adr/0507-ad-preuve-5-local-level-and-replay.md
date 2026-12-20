---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-preuve-5 — A local level and a single-test replay, declared beside the whole suite

## Context and problem

An agent at work needs a level shorter than the whole suite, with the same test names, and a way
to replay one red.

## Decision

`.sdlc.yaml` declares `tests.local` (`scripts/suite-locale.sh`) and `tests.rejouer`
(`scripts/rejouer.sh {tests}`) beside the unchanged `commande:`.

- The local level plays install, typecheck, lint, vitest without the test files that drive a
  browser or `bench/launch.mjs`, and the plugins' tests; no build, guards or boot. Those files are
  found by `node scripts/niveaux.mjs --fichiers-ecran`, the rule `estTestDEcran` that also picks the
  screen tests of the levels: a test file citing `playwright|chromium|launch.mjs`, or importing
  `./charte-browser` and using `launch`, `open` or `newBrowser`; a new browser test leaves the level
  by itself.
- It writes the same `resultats.xml` through `scripts/suite-rapport.mjs`, so a test keeps its name
  at every level; the `build` and `boot` cases are dropped from its report, not reported red.
  Measured in one pod: local about 10 minutes (2846 tests), whole suite about 35 minutes (3491).
- `rejouer.sh` takes JUnit names as arguments (space-separated, quoted when they contain spaces,
  with or without the `classname` prefix; `etape > typecheck` or `etape > lint` replays a step),
  plays only those tests, and exits non-zero on a name that matches no test: never a green at zero
  test.
- The local level proves nothing for a commit: only the attested suite does (AD-preuve-1).

## Considered options

- A hand-kept list of excluded files — rejected: it rots as browser tests are added.
- A second report format for the local level — rejected: names would drift from the attested suite.

## More information

`docs/systemes/outillage.md` (levels); AD-niveaux-4 (how a replay plays).
