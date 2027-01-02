---
status: accepted
date: 2027-01-01
decision-makers: mandataire (adestia-avancement-tests)
---

# AD-avancement-1 — The suite and `tests.jouer` write a progress report, one whole block per test file

## Context and problem

`resultats.xml` is written once, at the end, and its plugin cases name no file. A proof cut by its
deadline keeps nothing, and the assembly cannot tell which files are green, so it replays everything.

## Decision

`.sdlc.yaml` declares `tests.avancement: resultats-avancement.xml` (git-ignored, never the file of
`rapport:`; the constant `AVANCEMENT` of `scripts/avancement.mjs` holds the same path).
`scripts/suite-attestee.sh` (so the level `fiche` too) and `scripts/jouer.sh` remove it when they
start, then append to it, with no root element:

- when a file starts, the line `<!-- en jeu : <file> -->`;
- when it ends, in **one** append, its block `<testsuite name="<file>" time="<seconds>">…</testsuite>`.

`<file>` is the path relative to the root, as `tests.socle_liste` prints it. A block holds the
`<testcase>` of the file, flat, with the `classname` and `name` `resultats.xml` gives them, and their
`<failure>` or `<skipped>`; no console output, and nothing XML forbids, neither a control character nor
a raw `]]>` in text (written `]]&gt;`): one of them stops the reader, and every later file is lost. Comments hold nothing but
the « en jeu » line.

A file is green only by a closed block without failure. A file that dies while loading gets a block
with a failing case named after the file, the one `resultats.xml` holds. A file whose process was
killed with the tool keeps its « en jeu » line and no block: it was not finished.

A vitest file whose process raised an error **no test carries** (an unhandled rejection, a `throw` in a
timer) keeps its « en jeu » line and no block either, although all its tests passed: the run is red
because of it, and only replaying the file can say it is green. When such an error names no file of the
run, no vitest file of the run keeps a block. `resultats.xml` still does not name the error
(AD-rapport-etapes-1); the reporter says it on stderr, with the file.

A **step** (`install`, `typecheck`, `lint`, `build`, `boot`) is not a test file and is never in this
report. An empty list of `jouer.sh` writes no progress report.

## Considered options

- Deriving the progress from the tools' own reports — rejected: they are written at the end.
- Closing, as red, the files the death of a tool left « en jeu » — rejected: a neighbour of the file
  that killed the tool would be reported red, and kept so by the next attempt.
- For an error no test carries, a second, red block after the green one — rejected: the chain keeps the
  first block of a file.
- For the same error, a failing case in the block — rejected: a test name `resultats.xml` does not hold
  and `tests.rejouer` cannot replay.

## Consequences

- Good: a kill leaves finished files and the names of those running, never half a block.
- Bad: an error that names no file costs the replay of every vitest file of the run.
- Bad: an error vitest receives after the file's block was written is taken back at the end of the run
  only; a run killed in between leaves that block green.
- Bad: a failing `after` hook inside a `node:test` `describe` reads green: Node exits 0, and neither the
  exit status nor `resultats.xml` says it.

## More information

AD-avancement-2, AD-avancement-3; `docs/systemes/outillage.md` (the progress report).
