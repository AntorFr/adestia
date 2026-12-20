---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-forms-3 — Apply is one document change

## Context and problem

A form edit and a settings choice must be one undo step and use the editor's normal save.

## Decision

**Apply** and each variant or width choice in E-6 go through `blockview.tsx` (`write` for E-6,
`applyLines` for the form): one transaction, one undo step, written by the editor's normal save.
The form holds its state in the sheet until Apply; E-6 writes at once. No server route exists
for it.

## More information

Decision `AD-forms-3`. Needs B-26, B-27, screens E-6, E-35.
