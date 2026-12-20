---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-44 — Migration is a shipped skill that each instance's agent follows, not code

## Context and problem

An instance whose folders keep their settings in index pages must be brought to `.folder.md`
(B-41, P-24) once, with no support of the old format afterwards.

## Decision

The product ships `skills/folders-migration/SKILL.md`: find every `INDEX.md` (any case) and every
`x/x.md`; for each, copy `title`, `ico`, `couleur`, `app` into `.folder.md` with the tool of
AD-43; remove `couleur` and `app` from the page's front matter but keep its `title` and `ico`,
its text and its other fields; leave a page with none of them alone; never delete a page; list
what was moved; run twice without harm (idempotent). It is a text, not code: the instance's
agent follows it once, after the deploy. The server never migrates by itself and reads the old
formats nowhere. Between the deploy and the migration a folder shows no icon or colour and,
if an index declared its `app:`, follows the plugin's `absorbs`.

## Considered options

- A boot-time migration — rejected.
- A fallback read of index settings — rejected: excluded by the need.

## Consequences

- An instance whose agent cannot write through the tool has its owner run the same steps by hand from the skill's text.

## More information

Decision `AD-44`. Needs B-36, B-37, B-41, journey P-24.
