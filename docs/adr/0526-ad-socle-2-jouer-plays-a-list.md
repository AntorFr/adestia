---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-socle-2 — `tests.jouer` is `scripts/jouer.sh {fichiers}`: a list in, one report out

## Decision

`tests.jouer: scripts/jouer.sh {fichiers}`; `{fichiers}` is the path of a file holding one test file
per line. The install is done (`tests.installation`), as for `rejouer:` and `ecrans:`.

A **non-empty** list: the script types (`npm run typecheck`, a step `etape > typecheck`), builds (the
server and web builds of `suite-ecrans.sh`, a step `etape > build`; the browser files and the served
ones drive the build), then plays the files **alone**: vitest files in one `vitest run` (same options
as the suite: workers of the cgroup, `--testTimeout=30000 --hookTimeout=60000`,
`ADESTIA_PATIENCE=4`, `--exclude '**/*.real.test.ts'`), `plugins/**` and `bench/tests/**` files in
`node --test`, `plugins/web/test-navigateur` files with the browser of the run as
`suite-attestee.sh` sets it. The report `resultats.xml` (JUnit, same test names as the suite) holds
the steps played and the cases of those files, nothing else (a step not played is not reported red).

An **empty** list (no non-blank line): a report with zero test, `1..0`, exit 0, nothing typed, built
or played, `node_modules` untouched. A line that is not an existing playable file is an error
(exit 2), never a green at zero test. Lint is not played: the socle is about tests, and lint of the
changed files stays with the local level.

## Considered options

- Extending `rejouer.sh` — rejected: it takes test names and replays a tests-by-name plan, another
  input.
- Extending `suite-ecrans.sh` — rejected: it plays screens only.

## More information

`docs/systemes/outillage.md` (the socle); AD-socle-1.
