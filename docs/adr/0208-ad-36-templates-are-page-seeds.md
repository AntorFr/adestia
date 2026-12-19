---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-36 — Templates are shipped page seeds

## Context and problem

A person creates a structured page (B-30) from a ready-made one, without any template to store
or administer.

## Decision

A template is a markdown file in the core's or a plugin's `templates/` folder, with a `template:`
frontmatter key holding `name`, `image` and `description`. "New from template" (E-36) copies the
body and the page's own frontmatter (`type`, and `title` from the user's name) and drops the
`template:` key, so the created page carries no trace of it. There is no template entity and no
user template. The core's and the plugins' templates and block specs reach the shell through the
plugin manifest (`gallery`, `templates`, validated in `packages/schemas`; `blocks` stays the path
of the rendering module), not a route. `project-management` ships "Project status".

## More information

Decision `AD-36`. Need B-30, journey P-20, screen E-36; data in `docs/systemes/pages/donnees.md`.
