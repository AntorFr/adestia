---
status: accepted
date: 2027-01-01
decision-makers: mandataire (adestia-tests-ecrans-communs)
---

# AD-ecrans-communs-2 — The map declares the shared files, their tests and one witness per screen; a guard holds it

## Decision

`scripts/ecrans.json` holds two more keys, beside `ecrans` and `tests`:

```json
"communs": {
  "coque": { "fichiers": ["packages/web/src/app/owners.ts", "…"], "tests": ["packages/server/test/bench-ensemble.test.ts", "…"] }
},
"temoins": { "E-1": "packages/web/test/besoin-charte-comportement.test.ts" }
```

- `communs.<group>.fichiers`: repository paths; one ending with `/` is a folder. `tests`: the screen-test
  files whose subject the group is.
- `temoins.<E-n>`: one screen-test file that declares this screen. One file may be the witness of
  several screens. It is chosen for opening the screen on its nominal case, then for serving several
  screens, so that few files cover them all.

`node scripts/niveaux.mjs --verifier` fails, naming the screen or the file, when: **a screen has tests
and no witness**; a witness names an unknown screen, or a file that is not a screen test declaring that
screen; `communs` names a file or a folder that does not exist, or a test that is not a screen test. A
screen « has tests » when an entry of `tests` lists it; a `toujours` file counts for none. A screen
without any test is not a fault: whoever adds the screen does not write its tests. Whoever declares the
first test of a screen adds its witness in the same change.

`packages/server/test/` holds a vitest guard that plays these checks on the map `HEAD` commits (not the
working tree), so every level that plays all the off-screen tests (`local`, `fiche`, the suite) sees
them; the socle plays it only when its rules select it (a change of `scripts/ecrans.json` does). It does not hold the older checks (a screen test absent from
the map is played everywhere, which is safe).

A change of `communs` or `temoins` alone touches no screen (AD-ecrans-places-4 reads `ecrans` and
`tests`).

## Considered options

- A witness computed by the script (the smallest cover) — rejected: it would change with each new test,
  and nobody would have chosen it.
- A `temoin` field on each screen's line — rejected: every branch that edits the map would conflict.
- Failing on a screen without any test — rejected by Monsieur.

## More information

`docs/systemes/outillage.md` (the witnesses); AD-ecrans-communs-1, AD-niveaux-3.
