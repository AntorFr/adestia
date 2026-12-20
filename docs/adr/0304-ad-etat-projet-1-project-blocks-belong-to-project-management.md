---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-etat-projet-1 — The project blocks belong to `project-management`

## Context and problem

`progress`, `milestones` and `risks` (B-29's A, B, C) are blocks about projects. A plugin that is off
must not leave bare `:::` names in pages.

## Decision

The three are blocks of the `project-management` plugin, not of the core: declared in its manifest
(`vocabulary` for the grammar, `gallery` for name, line, image, group `Project`, `fields` and `view`),
drawn in `web/blocks.js` and read through the pure `web/model.js`, like `timeline` and `subproject`. They
share one walk with them (`under`, the same pages as `:::list{source=children}`), so a progress figure, a
planning and a list of sub-projects never disagree about what is "below"; the page that carries the block
is never counted among its own sub-pages. The core learns nothing about projects.

## Considered options

- Core blocks — rejected: a plugin that is off leaves bare `:::` names in pages.
- A percent written by hand — rejected: a second truth that drifts from the sub-pages.

## More information

Decision `AD-etat-projet-1`. Reversed if a second plugin needs the same blocks. Screen E-31:
`docs/systemes/plugins/ecrans.md`; grammar: `docs/systemes/pages/grammaire.md`.
