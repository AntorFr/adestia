---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-planif-1 — The E-23 switch writes through the core

## Context and problem

E-23 flips a schedule note's `enabled:` line. A plugin API must not write the note itself.

## Decision

`POST /api/schedule/notes/:id/enabled` `{enabled: boolean, revision: string}` (in `routes/schedule.ts`): the
core reads and writes the note, never the plugin. `revision` is the sha-256 of the note's bytes as
`GET /api/plugin/planif/notes` served them. The route judges, in order: the id is a plain `[A-Za-z0-9._-]+` stem
(400, no traversal); the note exists (404 `gone`); its bytes still hash to `revision` (409 `changed`, the answer
carries the current note); it has a frontmatter and is not closed by `done:` or `expired:` (422, no head is ever
created). Then `stampField(source, 'enabled', 'true'|'false')` changes only that line, added at the head's end when
missing, the note's newline kept, written by temp file and rename in the same folder; the answer is 200
`{enabled, revision}` with the new revision. Re-reading just before the rename narrows the race to that window; it
is not closed (single instance, one writer in practice). The gate is the other write routes': any signed-in person.
The clock reads `enabled` on every tick (`isDue`), so a suspended note is not started.

## More information

Decision `AD-planif-1`. Screen E-23, journey P-12. The plugin reads `<workspace>/planif` as a fixed folder while
this route and the clock read `workspace.planif`: a changed key splits them (`.agent/status.md`).
