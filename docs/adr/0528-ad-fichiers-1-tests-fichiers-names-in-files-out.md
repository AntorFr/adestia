---
status: accepted
date: 2026-12-19
decision-makers: mandataire (adestia-docs-regime)
---

# AD-fichiers-1 — `tests.fichiers` is `node scripts/tests-fichiers.mjs {tests}`: names in, `name<TAB>file` out

## Decision

A review plays from the head a developer handed over and is told the red tests by their **names**, as
`resultats.xml` carries them; what it can play is **files** (`tests.jouer`). `.sdlc.yaml` `tests:`
declares `fichiers: node scripts/tests-fichiers.mjs {tests}` as the bridge. `{tests}` is the same
as for `rejouer:`: names as the report carries them, one argument each, either
`<classname> > <name>` or the bare `<name>`. For every name that comes down to test files of the
repository the script prints one line per file, `<name as received><TAB><repository-relative path>`,
in the order of the arguments and, within one name, sorted by path; a name that comes down to no file
prints nothing. Nothing else is on stdout. Exit 0 whatever was found, zero arguments included;
non-zero only on a fault of the script itself. It installs nothing and imports nothing from
`node_modules` (only `node:` modules and `scripts/niveaux.mjs`), so it runs in an extraction without
`node_modules`; it needs no git history and plays nothing.

A **test file** is one the suite plays, exactly the set `socle_liste` can print (AD-socle-1:
`fichiersJoues()` of `niveaux.mjs`, exported for this, not copied): `packages/*/test/**/*.test.{ts,tsx}`
except `*.real.test.ts`, `plugins/*/test/*.test.js`, `plugins/test/*.test.js`,
`plugins/web/test-navigateur/*.test.js`, `bench/tests/doc-besoin.test.mjs` and
`bench/tests/bench-once.test.mjs`. Every printed line is therefore a line `jouer` accepts.

## More information

`docs/systemes/outillage.md` (the socle); AD-fichiers-2, AD-fichiers-3.
