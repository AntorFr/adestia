---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-preuve-4 — `main` requires `tests-complets`; `CLAUDE.md` says the rule

## Context and problem

The status only means something if `main` demands it, and a reader of the repository must be told
that green is an attestation, not a workflow.

## Decision

The repository is public, so a ruleset on `main` requires the check `tests-complets`. Setting a
repository ruleset is an act on the forge, done once the first attestation of `main`'s head exists
(otherwise the ruleset blocks its own proof): `attester --publier` plays on `origin/main`'s head,
and only then is the rule set. If the token cannot set it, that is a finding for the owner, not a
workaround. `CLAUDE.md` (Code and commands) states that no workflow plays the suite, that green is
`attester --publier` on a pushed head that contains `origin/main`, and the journey P-15 step 2 says
the same.

## Consequences

- Good: a commit on `main` carries its proof.

## More information

`docs/systemes/outillage.md`; AD-preuve-1.
