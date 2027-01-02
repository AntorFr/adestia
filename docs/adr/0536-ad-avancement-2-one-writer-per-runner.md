---
status: accepted
date: 2027-01-01
decision-makers: mandataire (adestia-avancement-tests)
---

# AD-avancement-2 — vitest reports through a reporter, `node --test` plays one process per file

## Context and problem

Four kinds of files are played by two tools: vitest (`packages/`), and `node --test` for the plugins,
the web browser tests and the bench guards. Measured on Node 22.24 and vitest 3.2.7: in one
`node --test` process over several files, the results of a file that has ended are held until every
file before it has ended, so a kill loses them; vitest says when each module is queued and ends, in
real time, but sends no end for a module that fails to load.

## Decision

`scripts/avancement.mjs` holds the writer and the pool; `scripts/avancement-vitest.mjs` is a
vitest reporter, loaded by `--reporter=./scripts/avancement-vitest.mjs` beside `--reporter=junit`.

- **vitest** stays one run. « en jeu » is written when the module is queued, before its import, so a
  file that hangs while loading is named. The block is written when the module ends, or when it is
  collected in the state `failed` (dead at load), or at the end of the run for a module in a final
  state still without a block (an empty file). Its cases come from vitest's own `JUnitReporter` applied to that one module:
  the names are those of `resultats.xml` by construction. Errors no test carries reach vitest's state with
  the path of their file (`VITEST_TEST_PATH`), in practice before that file ends: its block is then not
  written. At the end of the run, the blocks already written that the run's errors contradict
  (AD-avancement-1) are taken out by rewriting the report beside itself and renaming it over, so a kill
  leaves the old report or the new one.
- **`node --test`** runs one process per file: `node scripts/avancement.mjs jouer --rapport <xml>
  --concurrence <n> [--faits <list>] <files…>`. « en jeu » is written before the process starts, the
  block when it has ended, from the JUnit report Node wrote for that file; a process that ends in
  error without a failing case gets one, named after the file. The cases are gathered, in the order of
  the files, into the `<xml>` the step wrote before, so `scripts/suite-rapport.mjs` is unchanged; the
  command exits non-zero when one process did. `<n>` is the granted CPUs less one (at least 1), what
  Node chose until now; 1 for the web browser tests.

## Considered options

- One `node --test` with a reporter — rejected: the order above.
- One vitest per file — rejected: hundreds of startups.

## Consequences

- Good: names and `resultats.xml` are unchanged; a file is known finished when it is.
- Bad: one more Node start per plugin file, tens of milliseconds each.

## More information

AD-avancement-1; AD-rapport-etapes-1 (a tool step is no case).
