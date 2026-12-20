---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-ecran-1 — A screen test checks display; an effect is checked through its door

## Context and problem

Browser tests are the slowest of the suite, and many of them also prove what the server or a
module does, which a test without a browser proves faster.

## Decision

A screen test is any test file that names `chromium` or `playwright`. Each one is classified in
`docs/systemes/outillage/tests-ecran/<cluster>.md` (seven clusters, one table line per test; the
rule and the format are in `docs/systemes/outillage/tests-ecran/README.md`):

- `affichage`: stays on screen, whole;
- `effet` or `scindé`: what the server or a module does is proved by a named test without a
  browser; the screen test is then lightened or removed, which is done after the inventories, not
  by them: they say `gardé` until it is;
- `sans-porte`: no route, API or module exposes the effect, so it stays on screen, with the reason.
  The Reason column also says it of a test that drives no browser and is already out of screen
  (nothing to carry over; common in the `serveur` cluster).

No display assertion is removed, and the product does not change. The out-of-screen tests are the
`*-hors-ecran.test.*` files under `packages/server/test`, `packages/web/test` and `plugins/*/test`,
plus `packages/web/test/besoin-pages-code.test.ts` and `plugins/planif/test/api-crlf-notes.test.js`,
played by the local level.

`scripts/tests-ecran.mjs`, played by `packages/server/test/tests-ecran-garde.test.ts`, fails on a
screen file in no cluster, an effect that cites a missing test, a `sans-porte` without a reason, and
a test of `docs/systemes/outillage/tests-ecran/existants.txt` that lost its line. A new screen test
file joins a cluster.

## Considered options

- Deleting the slow screen tests — rejected: their display assertions are the only proof of what
  the user sees.
- A list of tests kept apart from the code — rejected: the guard reads the files instead.

## More information

`docs/systemes/outillage.md` (screen tests); AD-niveaux-1 for the narrower rule of the guard.
