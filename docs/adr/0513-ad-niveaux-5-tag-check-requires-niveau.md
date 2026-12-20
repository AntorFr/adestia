---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-niveaux-5 — The tag's check requires a description that begins with « niveau »

## Context and problem

Adestia sets no `tests-complets` status itself; it checks one at the tag. A bare `success` does not
say which level was played.

## Decision

The `attestation` job of `docker-publish.yml` accepts only `success niveau …` (the chain's loop),
and its message names the missing level. `packages/server/test/preuve-attestee-ensemble.test.ts`
marks its statuses `niveau suite · vert`, and holds a case: a `success` whose description does not
begin with « niveau » fails. `CLAUDE.md` (Code and commands) lists the four levels and
`scripts/niveaux.mjs --lister`; the repository README states, beside the suite's duration, the
duration of `ecrans` and `fiche` measured on three real `{base}`: a screen file, a shared file, a
server-only change.

## More information

`docs/systemes/outillage.md` (the attested suite); AD-preuve-3.
