---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-ecrans-places-7 — The proof: one test per path, in the suite

## Decision

`packages/server/test/ecrans-places-besoin.test.ts` and `ecrans-places-i18n-besoin.test.ts` (plain
vitest files, off-screen, like `tests-ecran-besoin.test.ts`) call `calcul` with a `contexte` of two
versions per case. One case at least for each of:

- `components.css`: a rule of one block gives its screens only; a comment gives none; `:root` gives
  all; an unknown block gives all;
- `i18n.ts`: a key of one screen; a key cited nowhere gives all; a code change gives all;
- `plugins/web/`: each of its relay script, manifest and `package-lock.json`; `plugins/README.md`;
  `bench/README.md`; a bench scenario; `bench/tests/*` and a `bench/*.sh` (none);
- `bench/launch.mjs` and `scripts/suite-ecrans.sh` (all); `scripts/ecrans.json`; `Dockerfile`;
  `package.json` (version gives E-15; `dependencies` gives all);
- an unknown path (`unknown/x.bin` gives all).
