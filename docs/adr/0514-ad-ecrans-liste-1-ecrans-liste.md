---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-ecrans-liste-1 — `tests.ecrans_liste` prints the screen-test files `ecrans:` would play, one per line

## Context and problem

The chain's `jouer-ecrans` tool (rule R28) replays the product's own selection between the head of
the last screen run and the new head, to know whether a new run is due. Without a declared list,
any commit after a run makes one due, a doc-only commit included. `ecrans:` plays; this key only
*names*.

## Decision

`.sdlc.yaml` `tests:` declares `ecrans_liste: node scripts/niveaux.mjs --liste ecrans {base}`, with
no `npm ci` in front: the command runs in an extraction without `node_modules` and needs the git
history of `{base}` (`git diff <base> HEAD`). The mode `--liste` prints on stdout exactly the
repository-relative paths of the files `ecrans <base>` hands to `ADESTIA_JOUER_ECRANS`
(`niveau('ecrans', …).joues`), sorted, one per line, and nothing else: no header, no count, no blank
line, and an empty output (exit 0) when no screen test is due, as for a doc-only change. Warnings go
to stderr. `--lister` keeps its human report. The files are chosen by the same functions as `ecrans`
(`changes`, `calcul`, `niveau`), so the two cannot drift.

The import scanner of `scripts/niveaux.mjs` (`import … from`, `export … from`, bare `import 'x'`,
`import('x')` and `require('x')` with a literal, comments skipped) serves both modes, so a single
graph serves the play and the list. `bench/tests/niveaux-besoin.test.mjs` runs `--liste` and
`ecrans` on the same real `{base}` (a screen file, a shared file, a server-only change, a doc-only
change) and compares them, and runs `--liste` with `node_modules` absent.

"Empty for a doc-only change" holds only if every screen-test file is on the map: a test file that
`scripts/ecrans.json` omits is played at every level, so it appears in every list.

## Considered options

- Keeping TypeScript and asking the chain to install — rejected: the point is a cheap question after
  every commit.
- A scanner for the list only — rejected: the two would drift.
- Declaring the list by hand in `.sdlc.yaml` — rejected: it rots, the reason `ecrans.json` is read by
  the graph.

## More information

`docs/systemes/outillage.md` (levels); AD-niveaux-2.
