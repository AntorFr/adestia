---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-20 — Proof: four skins, two languages, both themes, both widths

## Context and problem

A default skin swept in English only hides the breakage the other skins and `fr` show.

## Decision

A screen change is judged on bench captures under the four skins, `en` and `fr`, light and dark, desk and phone (`node bench/sweep.mjs --skin <id>`, with `--locale` or `BENCH_LOCALE`). A task that touches no screen says so. Real engines: Claude by the pod's token; Copilot and Codex by their fakes, their real trial is the owner's before deployment.

## Considered options

- The default skin in English — rejected: it left defects in the three others.

## Consequences

The bench is described in `docs/systemes/outillage.md`.

## More information

Decision `AD-20`. Page: `docs/systemes/socle.md`.
