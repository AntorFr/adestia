---
status: retired
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-1 — A refactoring changes no behaviour

## Context and problem

A quality pass is reviewable only if its diff means "same thing, written better".

## Decision

A refactoring keeps routes, API shapes, configuration keys, file formats (`docs/systemes/socle/donnees.md`) and MCP tools. The existing suite is the witness; code with no test around it gets a characterization test first. A defect found on the way is written down, not fixed in the same diff.

## Considered options

- "Fix while we are there" — rejected: it mixes a behaviour change into a diff nobody reviews as one.

## Consequences

Retired: the rule bound the quality pass alone and no longer binds the repository. A correction that does change behaviour follows AD-15; every changed behaviour is a line of `CHANGELOG.md`.

## More information

Decision `AD-1`. Page: `docs/systemes/socle.md`; register of the refactoring targets: `docs/systemes/socle/qualite.md`.
