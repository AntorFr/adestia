---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-socle-3 — The tooling is declared; the proof is on `main`

## Decision

`tests.outillage` lists every script that decides or plays the socle: `scripts/jouer.sh` and the
helper it uses (`scripts/jouer-plan.mjs`) beside `scripts/niveaux.mjs` and the scripts of
AD-ecrans-sans-local-3, so a branch cannot lighten what plays its own proof. A change that adds a
script of the socle declares it in the same commit as the script, once `--socle` and `jouer.sh`
exist on the branch.

## More information

`docs/systemes/outillage.md` (the socle); AD-ecrans-sans-local-3.
