---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-33 — Block forms are lenses over the existing lines

## Context and problem

The data of a block (figures, phases, items, rows) is entered in a form (B-27) while the file
stays the markdown the agent and the author already write.

## Decision

`figures`, `timeline`, `list` and `table` keep their line formats (`- Label: 62 % — caption`,
`- Phase: 2026-01-15 → 2026-03-01`). A form is derived from the block's spec — a `fields`
declaration beside its attributes, read by core and plugin blocks alike — and writes those lines;
reading them back gives the same rows (round-trip tested). A line the form cannot read is kept
and shown in **Raw**.

## Considered options

- A structured format (YAML or JSON) in the body — rejected: a migration and a second truth.

## Consequences

- Reversed if a block needs a datum the line form cannot hold.

## More information

Decision `AD-33`. Need B-27, screen E-35; see AD-forms-1 to AD-forms-3.
