---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-ecrans-places-1 — Placed paths are decided before the import graph, and what is not understood plays all

## Context and problem

A changed file that the import graph cannot place, and that no off-screen rule names, plays every
screen (AD-niveaux-2 rule 3), which costs the most in the chain's measure: sets of 131 to 425
minutes against about 23 minutes for one « all ». Some paths are known not to concern every screen.

## Decision

`calcul` (`scripts/niveaux.mjs`) tries, for a changed file, a **place** before the graph step. A
place answers a set of screens (possibly empty) or `null` (not mine). A place that cannot read what
it needs (a file absent at `<base>`, a parse that fails, a change outside the shapes it knows)
answers **every screen**: in doubt, play. A path with no place goes to the graph. A place that reads
the previous version of a file gets it through an injected reader (`contexte.ancien(path)`, default
`git show <base>:<path>`), so tests give both versions without git. Places live in
`scripts/niveaux.mjs` and `scripts/ecrans.json` only; they add no screen and no screen test.

## More information

AD-ecrans-places-2 to 7 are the places and their proof.
