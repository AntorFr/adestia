---
status: retired
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-18 — What stays out: functions, not defects

## Context and problem

An absent function is not a defect: repairing it adds behaviour.

## Decision

The cells that name an absent function were not repaired as defects: the loading, retry and offline states (since built, AD-29 and AD-27, and the removal confirmation, AD-31), the empty states of E-4 and E-7, a delete command for conversations (`deleteConversation` has no screen), the half-built items of `.agent/status.md` (the `ask` posture, usage view, Copilot permission feedback, `adestia init`). A function the owner keeps comes back as a new need.

## Considered options

- Treating the absent function as a defect — rejected: a new function goes through its own need.

## Consequences

Retired: the pass is finished. B-18 to B-20 carry what was built; the rest is in `docs/systemes/socle.md` under the out-of-scope list.

## More information

Decision `AD-18`. Page: `docs/systemes/socle.md`.
