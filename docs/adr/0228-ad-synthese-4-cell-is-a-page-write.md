---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-synthese-4 — The shell writes a cell as it writes any page; the column is the validator

## Context and problem

An editable cell (B-synthese-5) writes into the project's own page and must refuse what does not
fit its column.

## Decision

A cell edit reads the project's page (`GET /api/pages/<path>`, its `revision`), applies
`writeFrontmatter(markdown, {field: value})` and sends `PUT` with that revision through
`requestJson`: the vocabulary validation, the atomicity and the revision conflict are E-4's. No
route exists for it. The column's type validates before the write (`validateCell`, pure, in
`synthese.ts`): `number` finite (a comma decimal is accepted and written with a point), `date`
`YYYY-MM-DD` and a real day, `list` a member of the values, `text` trimmed. A refusal writes
nothing. The same function marks a stored value that does not fit (outside the list). The server
does not know the columns, so an agent writing the file by hand is unvalidated, as everywhere in
the product.

## Considered options

- A server route validating against the summary page — rejected: a new contract for a guarantee no other page has.
- Declaring the fields in the project page — rejected: the project's form is not part of the need.

## More information

Decision `AD-synthese-4`. Need B-synthese-5, screen E-synthese-1.
