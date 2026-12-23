---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-synthese-5 — Sort and filter are view state

## Context and problem

Sorting and filtering the summary (B-synthese-4) must not rewrite a page that people who may
only read it open.

## Decision

Sort and filter are not stored in the page. They are kept in memory per summary page path for the
session, so opening a project and coming back returns to the same view (a module-level map in
`synthese.ts`, lost on reload).

## Consequences

- Reversible: saving them is two more frontmatter keys, an extension and not a rewrite.

## More information

Decision `AD-synthese-5`. Need B-synthese-4, screen E-synthese-1.
