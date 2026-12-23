---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-34 — One move operation under pointer, keyboard, buttons and touch

## Context and problem

A block moves with a pointer drag, the keyboard, buttons and touch (B-23); two paths would
hold two behaviours to keep equal.

## Decision

Moving is one operation on the document tree, `moveBlock(doc, from, toParent, toIndex)`, checked
against the depth rule of AD-32. The pointer drag (`blockview.tsx startDrag`), the keyboard, the
buttons and touch all call it, and the gallery inserts through the same position model. The
drop line and the live region are drawn from its result (AD-deplacer-1).

## Considered options

- A second path for the keyboard — rejected: two behaviours to keep equal.
- Crepe's own block handle — rejected: it is limited to prose.

## More information

Decision `AD-34`. Need B-23, journey P-17, screen E-4.
