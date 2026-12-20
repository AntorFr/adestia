---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-niveaux-4 — `rejouer:` is self-contained after the install, and replays a whole file

## Context and problem

A red must be told apart from an unstable test by replaying it, in a fresh extraction, with the
state its neighbours leave behind.

## Decision

`rejouer: scripts/rejouer.sh {tests}` assumes `tests.installation` is done (AD-ecrans-sans-local-2),
and its header says so. `scripts/rejouer.sh` and `scripts/rejouer-plan.mjs` hold two rules:

1. A named test is replayed **with its whole file** (no `-t` filter; the report keeps only the
   named cases), so the neighbour that leaves a state behind is played too; a `node --test` plugin
   test likewise runs its file.
2. **No state is kept in an ignored file between two passes**: a pass removes what it wrote
   (`.suite-attestee/rejouer`) and, when a named test is in a screen-test file, builds the server
   and web shell itself rather than relying on a `dist/` an earlier pass left.

A name that matches no test fails: never a green at zero test. `etape > typecheck|lint` replays a
step.

## More information

`docs/systemes/outillage.md` (replay); AD-preuve-5.
