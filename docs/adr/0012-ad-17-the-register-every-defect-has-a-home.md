---
status: retired
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-17 — The register: every defect has a home, or a written reason

## Context and problem

The defects written by the quality pass had to be repaired by area, or kept with a reason.

## Decision

Each defect of the register was repaired by the pass of its area (chat, pages, shell, server, plugins, debt) or kept with its reason. A row could be narrowed, never dropped without a line. What is kept on purpose, because it is author or engine data rather than interface words: the plugins' workbook piece names (E-25), card types (E-26) and the sentences the server builds (E-23, E-27), and the English validator lines of a refused manifest.

## Considered options

- One pass per defect — rejected: thirty-six passes each paying the same full-suite cost.
- Grouping by the order of the list — rejected: it mixes areas that review differently.

## Consequences

Retired: the register is closed; the defects still open are in `.agent/status.md`. The kept words stay data, not translation gaps.

## More information

Decision `AD-17`. Page: `docs/systemes/socle.md`; plugin screens: `docs/systemes/plugins/ecrans.md`.
