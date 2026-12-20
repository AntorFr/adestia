---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-niveaux-3 — Each screen test declares its screens in the map; an undeclared one always plays

## Context and problem

The levels must know which screens each screen-test file drives to choose the files to play.

## Decision

`scripts/ecrans.json` lists, under `"tests"`, each screen-test file with the screens it drives
(`"packages/web/test/besoin-mcp-browser.test.ts": ["E-10", "E-33"]`), or `"toujours"` for a file
that drives the whole shell (the sweep, the launcher, offline). A screen-test file found by the
`estTestDEcran` rule and absent from the map is played at both levels (in doubt, play), and
`node scripts/niveaux.mjs --verifier` (and `bench/tests/niveaux-besoin.test.mjs`, run by hand with
`node --test`, in no suite) fails naming it, so the map is completed when a browser test is added.
A path in the map that does not exist fails the same check.

`ecrans` plays the files whose screens meet the touched set, plus the `toujours` ones **only when at
least one screen is touched**; `fiche` leaves out the files whose screens are all untouched (a
`toujours` file is never left out of `fiche`). Where a file drives screens through a shared harness
(`charte-browser.ts`), the harness is not a test: it follows the graph like any file, imported by
the tests, which are declared.

## More information

`docs/systemes/outillage.md` (screen map); AD-niveaux-2.
