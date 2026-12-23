---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-version-1 — An installation from the sources reads its version from the last release heading of `CHANGELOG.md`

## Context and problem

The last line of E-15 shows the published version, the git tag without its `v` (the image tag);
the dev image's tag is `main`, which it shows. `GET /api/instance` carries it as `version`, or
omits it. An installation from the sources has no image tag.

## Decision

`buildVersion` in `routes/instance.ts` takes, in this order: (1) `ADESTIA_VERSION` when set and
not blank (the image); (2) the last `## vX.Y.Z` (or `## vX.Y.Z-serie.K`) heading of
`CHANGELOG.md` at the repository root, found from the module's own location by walking up the
parents until one holds a `CHANGELOG.md` (source and compiled `dist` sit at different depths),
read once at boot; (3) nothing. Any read or parse failure is (3), silently, and the line says
"Adestia" alone. The string is matched by `^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$` before it is
served. A checkout on a branch shows the last release heading of its own `CHANGELOG.md`; no
suffix, no hash, nothing invented. `CHANGELOG.md` is written at every release and
`bench/tests/doc-version.test.mjs` guarantees its last title is the latest tag or the one about
to be laid, so no second place holds the number.

## Considered options

- `version` in the root `package.json` — rejected: a second number to keep in step.
- `git describe` — rejected: needs `.git` and the tags; a branch gives a string no release has.
- A build-time stamp file — rejected: more machinery, and missing for `tsx` runs.
- `ADESTIA_VERSION` set by hand for source installs — rejected: it is the behaviour to improve.

## More information

Decision `AD-version-1`. Journey P-7, screen E-15; page `docs/systemes/instance.md`. Security:
no input; cost: one read of the changelog at boot; no data, no migration, no setting.
