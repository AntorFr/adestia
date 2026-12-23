---
status: accepted
date: 2026-12-19
decision-makers: mandataire (adestia-docs-regime)
---

# AD-rapport-etapes-1 — A test tool's step is no case of the report; a failed tool fails the run by its exit status

## Context and problem

`resultats.xml` named a red test twice: under its own name, and inside the step that ran its tool
(`etape > vitest`, `etape > plugins`, `etape > web-navigateur`, `etape > guards`), red because the tool
exits non-zero when one of its tests is red. That step is neither a test a correction can carry nor
one `scripts/rejouer.sh` can replay (AD-niveaux-4 replays `etape > typecheck|lint` only), so it kept
a level red after the test itself was repaired.

## Decision

`scripts/suite-rapport.mjs` writes **no** `etape` case for a step that runs a test tool (`vitest`,
`plugins`, `web-navigateur`, `guards`), whatever its status in `steps.tsv` and whatever its report
holds. The tool's report is merged, every `<testcase>` kept under its own name, so a red test appears
alone. Every step that runs no tests (`install`, `install-web`, `typecheck`, `lint`, `build`, `boot`,
any other name) keeps its case, green when it passed, red with the tail of its log when it failed;
the « not run » cases and the `tests`/`failures`/`skipped` counts are unchanged.

A failed tool with no red test named (a hook, an error outside any test, a file that does not load, an
absent or empty report) shows by the exit status: each level that goes through `suite-rapport.mjs`
(`scripts/suite-attestee.sh`, `suite-locale.sh`, `suite-ecrans.sh`, `scripts/jouer.sh`) sets
`failed=1` in `step()` when any step fails and ends with `exit "$failed"`. A run whose report holds
no test is never green because a tool failed; the empty list of `jouer.sh` and `suite-ecrans.sh`
(`1..0`, exit 0) is a run that played nothing, not a failed one. The head of `scripts/jouer.sh` says
that tool steps have no case.

## Rejected

Keeping the red step when the tool's report names no red test; keeping it red when the tool also
failed for another reason (the exit status holds for every product); making `etape > vitest`
replayable on its own. Reversed if a level is found that exits zero when one of its steps failed.

## More information

AD-preuve-1 (amended by this decision); `docs/systemes/outillage.md`.
