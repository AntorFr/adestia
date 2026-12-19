---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-preuve-1 — The suite is one script, declared in `.sdlc.yaml`

## Context and problem

The proof that a commit is green is its attestation (rule R15 of the chain): the commit status
`tests-complets`, set by `attester --publier` after playing the whole suite the repository
declares. GitHub Actions plays no suite. The product's behaviour is not concerned.

## Decision

`.sdlc.yaml` declares `tests:` with `commande: scripts/suite-attestee.sh`, `rapport: resultats.xml`,
`format: junit` and `delai: 100m` (the full suite was measured before the bound was fixed). The
script plays, from a clean checkout with its own `HOME` and no secret: `npm ci`, typecheck, lint,
the server and web builds (before the tests, since the browser suites drive the built server and
shell), `npm test` (vitest, then the plugins' `node --test`),
`node --test bench/tests/doc-besoin.test.mjs bench/tests/bench-once.test.mjs`, and a boot of the
built server answered by `/api/health`.

It writes ONE JUnit report: every vitest and `node --test` case under its own name, and the
install, typecheck, lint, build and boot steps as cases of their own, so a skipped or red step is
named; a step that runs a test tool is no case (AD-rapport-etapes-1), and a failed tool shows by the
exit status. Playwright is part of the pod image: the catalogue screens suite runs, never skips, since
`attester` turns a skipped test red. A red already in the suite is named in the report.

## Considered options

- A `tests:attestes` npm script — rejected: the boot step needs a background process and a merged
  report, which is a script, not a one-liner.
- A workflow file as a second definition of the suite — rejected: two truths of green, which the
  contract forbids.

## Consequences

- Good: one definition of green, one report.
- Bad: the suite takes about 35 minutes.

## More information

`docs/systemes/outillage.md` (the attested suite).
