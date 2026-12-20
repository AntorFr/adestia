---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-ecrans-places-2 — Off-screen paths: no screen is touched

## Decision

Added to the off-screen rules (AD-niveaux-2 rule 1): `plugins/README.md`; `bench/**/*.md`;
`bench/scenarios/**`, `bench/tests/**` and `bench/*.sh` (run by hand or by their own guard, cited by
no screen test); `plugins/web/**` (a tool plugin with no web screen: its relay script, its manifest,
`package.json`, `package-lock.json`, its tests and skills; no screen test reads it); `Dockerfile`
(the image is proved by server tests, not by a screen).

The bench runtime (`bench/launch.mjs`, `fake-engine.mjs`, `oidc-stub.mjs`, `sweep.mjs`,
`bench.mjs`, `bench/seed/**`, `bench/lib/**`) is cited by the harness of the screen tests: it
**plays every screen**, by an explicit place and not by default.

## Considered options

- Deducing the screens from the tests that cite a bench file — rejected: a file is cited through
  `join(root,'bench','launch.mjs')` as well as by literal, a scan would miss some, and a miss is a
  screen not played.
