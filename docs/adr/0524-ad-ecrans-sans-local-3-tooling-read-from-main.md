---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-ecrans-sans-local-3 — The selection tooling is declared, read from `origin/main`

## Decision

`.sdlc.yaml` `tests:` declares `outillage:`, the list of paths that decide which screens a branch
touches and play them: `scripts/niveaux.mjs`, `scripts/ecrans.json`, `scripts/suite-ecrans.sh`,
`scripts/suite-locale.sh`, `scripts/suite-attestee.sh`, `scripts/suite-rapport.mjs`,
`scripts/rejouer.sh`, `scripts/rejouer-plan.mjs`, and the scripts that play the socle (AD-socle-3).
The chain takes those paths from `origin/main` before it selects and plays, so a branch cannot
lighten its own level. A feature that changes them is itself judged by the previous `main`'s tooling:
it is proved by `attester` on the whole `fiche` level and by the bench tests.

## Proof

- `bench/tests/niveaux-besoin.test.mjs`, `niveau-local-besoin.test.mjs` and
  `niveaux-ensemble.test.mjs` (hand-run `node --test` files): `ecrans` calls `suite-ecrans.sh` with
  exactly the selected files and never `suite-locale.sh`; with nothing touched `suite-ecrans.sh`
  plays no step, writes a zero-case report, exits 0 and touches no `node_modules` (run in a clone
  without it); `suite-locale.sh` excludes every screen-test file whatever the environment;
  `.sdlc.yaml` declares `installation`, `outillage` (every path exists) and `ecrans:` / `rejouer:`
  without `npm ci`.
- The README gives the durations of `ecrans` beside those of `fiche`, measured on three `{base}` (a
  screen file, a shared file, a server-only change), and of `ecrans_liste`.

## More information

`docs/systemes/outillage.md` (levels).
