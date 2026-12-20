---
status: accepted
date: 2026-12-20
decision-makers: mandataire (rouge-adestia-31)
---

# AD-rouge-31-1 — every runner that plays screen tests in vitest sets the suite's environment, `BENCH_FULL_SWEEP=1` included

## Context

The criterion test of B-3 (`packages/server/test/bench-besoin.test.ts`, the full capture sweep of
both skins) is skipped unless `BENCH_FULL_SWEEP=1`. `scripts/suite-attestee.sh` sets it on its
vitest step; the three partial runners — `scripts/jouer.sh` (socle, AD-socle-2),
`scripts/rejouer.sh` (replay, AD-niveaux-4) and `scripts/suite-ecrans.sh` (`ecrans`,
AD-ecrans-sans-local-1) — set only `ADESTIA_PATIENCE=4`. `bench-besoin.test.ts` is `toujours` in
`scripts/ecrans.json`, so every touched screen and every socle that reaches the bench brings it in,
and the chain refuses a level with a skipped test (« une suite partielle n'est pas la suite »): the
merge of `adestia-bibliotheque-plugin` was refused on exactly these two skips. AD-socle-2 already
asked for « the same options as the suite »; the variable was forgotten, not decided away.

## Decision

`jouer.sh`, `rejouer.sh` and `suite-ecrans.sh` run vitest with the environment of the suite's
vitest step: `BENCH_FULL_SWEEP=1 ADESTIA_PATIENCE=4`. `scripts/niveaux.mjs fiche` already plays
`suite-attestee.sh`, unchanged. `scripts/suite-locale.sh` is left out on purpose: it excludes every
screen-test file (`--fichiers-ecran`), `bench-besoin.test.ts` among them, so the variable would
change nothing there, and the local level stays a level without browser. A guard test (a vitest file of `packages/server/test/`, so played by `npm test`, the local level
and the suite, like `rapport-etapes-besoin.test.ts` which reads the same scripts) reads the four scripts and fails when a vitest command of
one of the three partial runners above lacks a variable that the suite's vitest step sets, naming the script and the
variable: the next variable added to the suite cannot be forgotten in silence.

The guard `it.skipIf(process.env.BENCH_FULL_SWEEP !== '1')` stays in the test: a developer's
`npx vitest run` and `npm test` keep the two-minute-a-skin sweep opt-in.

## Considered options

- **Remove the `skipIf`** — rejected: every `npm test` and every one-file `npx vitest run` of a
  developer would play the 2 × 124/132-picture sweep and need Playwright, for a test the levels
  already play once the runners set the variable.
- **Take `bench-besoin.test.ts` out of the socle and of `ecrans`** — rejected: the sweep is the
  proof of B-3 and of every screen; a level that touches a screen without it proves less, and
  `ecrans.json` marks it `toujours` on purpose.
- **Set the variable in `.sdlc.yaml` commands** (`jouer: BENCH_FULL_SWEEP=1 …`) — rejected: three
  declarations to keep in step with one script, and `rejouer.sh` run by hand would still skip.

## More information

`docs/systemes/outillage.md` (the socle, Replay, Waits); AD-socle-2; AD-niveaux-4;
AD-ecrans-sans-local-1; correction `rouge-adestia-31`.
