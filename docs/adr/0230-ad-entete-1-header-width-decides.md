---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-entete-1 — The header's own width decides

## Context and problem

The title of a folder (E-3) must stay readable at any width of the content area, side panel open
or not (B-entete-1).

## Decision

The wrap and the icon fold of the E-3 header are read from the header's own width: a container
query (`container-type: inline-size`), `flex-wrap`, and `flex: 1 1 14rem` on the title block,
scoped by the modifier `adestia-chead--actions` (set by `Section` only when `headerAction` is
given). The rule is written in `home.css`; the screens that share `adestia-chead` take no modifier.

## Considered options

- Widening the 820 px window media query — rejected: it ignores the side panel and leaves the title the remainder.
- A fixed `max-width` on the buttons — rejected: the title still shrinks.
- Hiding the buttons in a menu — rejected: a new component and a change of gesture.

## Consequences

- Undoing it is one modifier class and a handful of rules.

## More information

Decision `AD-entete-1`. Need B-entete-1, screen E-3; the rule in `docs/systemes/pages/ecrans.md`.
