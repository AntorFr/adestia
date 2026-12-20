---
status: retired
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-15 — A correction makes the behaviour right, it does not invent one

## Context and problem

A pass that repairs defects may be tempted to add functions.

## Decision

The right behaviour is read in the journeys and screens of the documentation; where they are silent, in what the product already does elsewhere. Every changed behaviour gets a `CHANGELOG.md` entry and, where a journey or a screen states it, its text is corrected in the same task. A defect with no right answer anywhere stays a known defect with that reason.

## Considered options

- Choosing the richer behaviour when the documents are silent — rejected: that is a new function.

## Consequences

Retired: the method of a finished pass. The need B-15 keeps its content: a changed behaviour is written in `CHANGELOG.md` and in the journey or screen that states it.

## More information

Decision `AD-15`. Page: `docs/systemes/socle.md`.
