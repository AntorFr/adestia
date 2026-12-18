---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-forms-2 — The form edits rows; lines it cannot read ride along

## Context and problem

A hand-written line must never be dropped by a form (B-27).

## Decision

A codec reads the block's lines into `rows` and `kept` (a line it cannot read, with its index).
Writing returns the lines with each kept line at its index and the rows around it, so the round
trip of an unedited block is byte-identical. **Raw** edits the same lines directly, with the
page's own bullet (`-`: the editor's serializer spells `*`); an empty **Raw** is written as one
empty bullet, since the server refuses a block with no body. The round trip `lines → rows →
lines` is tested per codec against fixtures written by hand in the line formats.

## More information

Decision `AD-forms-2`. Need B-27, screen E-35.
