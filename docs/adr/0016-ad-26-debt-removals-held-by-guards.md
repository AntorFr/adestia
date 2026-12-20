---
status: retired
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-26 — Debt removals, each held by a guard

## Context and problem

Duplicated helpers, aliases and exports kept only for tests cost reading time. Removing them changes no behaviour and touches no screen (B-13).

## Decision

Each removal is held by a suite guard. The drivers' one-line aliases (`export const usageOf = codexUsage`) are removed, and a test lists `packages/drivers/src/**/*.ts` and fails on a line `^(export )?const \w+ = [\w.]+$` that is not a literal constant. Each row of the table of exports kept for their tests (`docs/systemes/socle/qualite.md`) carries its reason and names an export that exists. `loadPlaywright` and `launch(seed)` of the bench live once under `bench/lib/`, `bench/tests/bench-once.test.mjs` fails on a second definition. The fake engine takes no option no seed or scenario passes. `doc-besoin.test.mjs` and `bench-once.test.mjs` play in the attested suite. Typed lint rules (`no-misused-promises`, `await-thenable`) are on for `packages/**` and `plugins/**`; `no-floating-promises` stays off (644 sites of deliberate fire-and-forget).

## Considered options

- Dropping the exports and their tests together — rejected: the tests are the contract of pure units.
- Typing the bench — rejected: it is scripts, not product.

## Consequences

Retired: the removals are done and their guards remain. Reversed if a removal changes a built file under `dist/`: then it is a behaviour and goes through B-13's test-first rule.

## More information

Decision `AD-26`. Page: `docs/systemes/socle.md`; register: `docs/systemes/socle/qualite.md`.
