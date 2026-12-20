---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-etat-projet-3 — Creating a page from a template is a page write, nothing more

## Context and problem

E-36 creates a page from a seed (AD-36); it needs no route of its own.

## Decision

E-36 builds the page text in the shell from the seed and saves it with the existing
`PUT /api/pages/*`, **without a revision** and with `?store=` naming the store E-3's rule picked:
a file that already exists answers `409`, which is "name already taken" when the shell's own
check (the index) was stale; nothing is overwritten. The seed's `template:` key is dropped, its
other frontmatter and its body are kept, `title` is the user's. The only server addition is the
index field `writableFolders` (`docs/systemes/pages/donnees.md`, Page index).

## Considered options

- A create route — rejected: a second write path with its own validation.
- Numbering a taken name — rejected: the user named it.

## More information

Decision `AD-etat-projet-3`. Needs B-30, B-nouvelle-page-1, screen E-36.
