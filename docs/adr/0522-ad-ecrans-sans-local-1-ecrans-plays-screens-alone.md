---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-ecrans-sans-local-1 — `ecrans` plays the touched screen tests alone, from a script of its own

## Context and problem

The runner checks, at the end of dev, review and assembly (rule R30 of the chain), that the screens a
branch touches were played by `jouer-ecrans` (which runs `tests.ecrans`) and that each red is told
apart by `rejouer:` (three replays on the head, then on the target). If `ecrans:` also played the
local level, an « empty » screen run (no screen touched) skipped that local level, and a registry
failure inside `npm ci` was a counted send-back. The local level is the agent's (`tests.local`);
`ecrans:` plays screens and nothing else.

## Decision

`scripts/niveaux.mjs ecrans <base>` runs `scripts/suite-ecrans.sh`, which takes the files in
`ADESTIA_JOUER_ECRANS` and plays, in this order: the server and web builds (the browser suites drive
them), then one vitest run on exactly those files, with the flags `suite-locale.sh` gives vitest
(`ADESTIA_PATIENCE=4`, `--testTimeout=30000`, `--hookTimeout=60000`, the same excludes). No install,
typecheck, lint or plugins step. It writes `resultats.xml` through `scripts/suite-rapport.mjs` under
the suite's test names (the build is the step `etape > build`; the steps it does not play are not
reported red).

**An empty selection** (`ADESTIA_JOUER_ECRANS` empty: nothing touched, or a doc-only or server-only
change) installs, builds and plays nothing: it writes a report with zero test cases and exits 0, the
« vide » run of the chain (`1..0` in TAP). An undeclared screen test is always selected, so the run
is empty only while `--verifier` is green.

`suite-locale.sh` is the local level only, as `tests.local` declares it, and its screen-file
exclusion is unconditional. `fiche` uses `ADESTIA_EXCLURE_ECRANS`. The selection is computed by the
same functions (`--liste`, `ecrans_liste`), so `ecrans_liste` and `ecrans` cannot drift.

## Considered options

- A flag on `suite-locale.sh` — rejected: it would keep the local level one variable away from every
  screen run, and the « empty skips the local » defect with it.
- Making `niveaux.mjs` run vitest itself — rejected: the shell script keeps the report and the steps
  in the form `suite-attestee.sh` and `suite-locale.sh` share.

## More information

`docs/systemes/outillage.md` (levels); AD-niveaux-1.
