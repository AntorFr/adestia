---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-preuve-2 — There is no `ci.yml`; the guards that read it read the script

## Context and problem

A manual workflow kept beside the script would be a second copy of the suite. Four tests prove
that the gate exists by reading a workflow; they must read what plays the suite.

## Decision

The repository has no `ci.yml`, not even reduced to `workflow_dispatch`; no job builds the image on
a pull request. The image is built, and its Dockerfile proven, on the tag (AD-preuve-3). The four
tests that once read the workflow read `scripts/suite-attestee.sh`:
`packages/server/test/ci-workflow.test.ts` (the documentation and bench-once guards are played;
the version guard reads tags, and the script fetches them with `git fetch --tags` when the clean
extraction has none), `garde-fous.test.ts` and `qualite-serveur-besoin.test.ts` (lint is played),
`bench/tests/dette-ensemble.test.mjs` (the documentation guard is played). A regex that matches a
step of a workflow matches the script's command line instead; any other edit to those tests is out.

## Considered options

- Keeping a stub `ci.yml` only to satisfy the guards — rejected.

## Consequences

- Good: the guards keep what they guard, against the one definition of the suite.

## More information

`docs/systemes/outillage.md`; AD-preuve-1.
