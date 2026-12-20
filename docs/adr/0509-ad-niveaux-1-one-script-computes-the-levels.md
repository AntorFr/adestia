---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-niveaux-1 — One script computes the levels; `.sdlc.yaml` declares more keys

## Context and problem

A pod's work plays the local level plus the screen tests of the screens it touches, a feature's
proof plays the *fiche* level (the suite minus the screen tests of untouched screens), and only an
epic's end plays everything (rule R27 of the chain). Without declarations the chain plays the whole
suite as proof and only the local level at work.

## Decision

A *screen test* is a test that drives a browser (the files `estTestDEcran` of `scripts/niveaux.mjs`
finds under `packages/*/test`, which `scripts/suite-locale.sh` asks for: they cite
`playwright|chromium|launch.mjs`, or reach the browser through the shared `charte-browser`
helper); every other test is off-screen, whether it starts the server or not. Two rules serve two
jobs: `estTestDEcran` decides what the levels play and exclude; the inventory guard
`scripts/tests-ecran.mjs` keeps its narrower `MOTIF_ECRAN` (`chromium|playwright`), so a
helper-only browser test such as `besoin-etat-projet-browser.test.ts` is a screen test for the
levels and is listed under « Hors inventaire » of the inventory's README until its cluster is
classified.

`.sdlc.yaml` `tests:` declares `ecrans: node scripts/niveaux.mjs ecrans {base}`,
`fiche: npm ci && node scripts/niveaux.mjs fiche {base}` and `rejouer: scripts/rejouer.sh {tests}`,
beside `commande:` and `local:`. `scripts/niveaux.mjs` imports only `node:*`; its own import scanner
reads sources, so it needs no `node_modules`. Its modes: `ecrans <base>` and `fiche <base>` play;
`--lister` prints what they would play (touched screens, played and left-out screen-test files) and
plays nothing; `--liste ecrans <base>` prints only the screen-test files `ecrans` would play (AD-ecrans-liste-1).
Both levels write the same `resultats.xml` through `scripts/suite-rapport.mjs`, under the suite's
test names. `ecrans` plays the chosen screen tests alone (AD-ecrans-sans-local-1); `fiche` is
`scripts/suite-attestee.sh` with the left-out files excluded from the vitest step
(`ADESTIA_EXCLURE_ECRANS`, a space-separated list the script reads; unset, the script plays all).
A file that is not chosen is not run: it is excluded from the command line, never skipped, because
a skipped test turns the level red.

## More information

`docs/systemes/outillage.md` (levels); AD-niveaux-2 and AD-niveaux-3 for the selection.
