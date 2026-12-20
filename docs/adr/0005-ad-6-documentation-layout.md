---
status: retired
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-6 — Documentation layout

## Context and problem

A newcomer, person or agent, must find what the product does, its screens, its data, its map and its decisions (B-4), and `.agent/status.md` must say the state only (B-5).

## Decision

The product documentation is one page per subsystem under `docs/systemes/`, its decisions are files of `docs/adr/` (AD-regime-1, `0001-docs-by-subsystem.md`). `ARCHITECTURE.md` holds the map and the invariants; `CHANGELOG.md` the history of versions; `.agent/status.md` the state, in under 150 lines, in French. A regression test (`bench/tests/doc-besoin.test.mjs`) checks relative Markdown links and the CSS custom properties that are used and never defined.

## Considered options

- Rewriting a single design file into ADR files — rejected at the time, adopted since by AD-regime-1.

## Consequences

Retired: the layout it set is replaced by AD-regime-1. What counts as a contradiction in a documentation pass stays: a command that does not run, a file or symbol the text names and the repository lacks, a number the code contradicts, a "not built" the code builds, a decision and its reversal both standing. Style is not one.

## More information

Decision `AD-6`. Page: `docs/systemes/socle.md`.
