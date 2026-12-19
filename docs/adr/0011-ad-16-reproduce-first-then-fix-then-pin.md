---
status: retired
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-16 — Reproduce first, then fix, then pin

## Context and problem

A defect described but never reproduced is fixed blind.

## Decision

A defect starts with a test (or a bench scenario for a screen) that fails on it, written before the fix. A defect that cannot be reproduced is not "fixed": it is written as not reproduced, with the attempt. A fixed defect leaves the known defects and `.agent/status.md` in the same commit.

## Considered options

- Fixing from the description — rejected: several entries said "seen in the code; behaviour not yet reproduced".

## Consequences

Retired: the method of a finished pass. B-13 and the rule that a test fails before the fix are in `CLAUDE.md` and the test chain.

## More information

Decision `AD-16`. Page: `docs/systemes/socle.md`.
