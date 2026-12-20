---
status: retired
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-7 — Behaviour changes are kept out of a refactoring

## Context and problem

Some defects found during a refactoring change behaviour when repaired: unifying the frontmatter parsers (`content/src/frontmatter.ts` accepts CRLF, `pages.ts` and `schedule.ts` did not), unifying `copyMarkedTree` with the skill-delivery walkers, wiring `deleteConversation` into the UI.

## Decision

They are written down as known defects and repaired as their own work, never under the cover of a refactoring (AD-1). The CRLF divergence is repaired: `pages.ts` and `schedule.ts` read frontmatter as `content` does.

## Considered options

- Doing them inside the refactoring — rejected: a behaviour change nobody reviews as one.

## Consequences

Retired: the decision bound one pass. A change of behaviour is a line of `CHANGELOG.md`.

## More information

Decision `AD-7`. Page: `docs/systemes/socle.md`.
