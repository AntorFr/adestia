---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-35 — Variants are `view` values

## Context and problem

One data can read in several ways (B-25); the way must be a setting, not a new block.

## Decision

A block's alternative presentations of the same data are values of `view`, and only `view`: no
new attribute for a variant, another need being a setting of its own. `frame` is the box, `view`
the inside. The set is closed per block in its spec, a value outside it reads as the block's
default without a diagnostic (`fallback`), and the settings (E-6) show the values as small
pictures. A new `:::` name is kept for a different data shape.

## Considered options

- A per-variant attribute — rejected: the settings would grow one control per block.

## More information

Decision `AD-35`. Needs B-25, B-26; screen E-6; vocabulary in `docs/systemes/pages/grammaire.md`.
