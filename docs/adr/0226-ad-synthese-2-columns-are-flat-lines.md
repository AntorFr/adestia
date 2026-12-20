---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-synthese-2 — Columns are flat lines in the page's frontmatter

## Context and problem

The page carries the definition of its columns (B-synthese-2) in a frontmatter that the writer
reads as scalars and flat lists.

## Decision

A column is one line of a `columns:` list, `field | Name | type | edit`, with `type` = `text`,
`number`, `date` or `list: A, B, C`, like the line formats of the blocks (AD-33) and `labels:`
of the collection. `packages/content` owns `parseColumns` / `formatColumns` (pure, tested with
the grammar); a line that does not read is returned with its reason, never dropped, and never
rewritten by a save that did not touch it. `|` is forbidden in names and values (refused in the
sheet).

## Considered options

- Nested YAML objects — rejected: the writer (`writeFrontmatter`) handles scalars and flat lists and leaves maps untouched; teaching it maps changes every page form.
- A JSON string — rejected: unreadable by the agent and by hand.

## More information

Decision `AD-synthese-2`. Needs B-synthese-2, B-synthese-3, screen E-synthese-2.
