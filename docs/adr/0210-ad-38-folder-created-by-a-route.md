---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-38 — A folder is created by a route and listed with the page index

## Context and problem

A section exists because a page is written in it; a new, empty folder must exist at once and
show as a tile (B-33).

## Decision

`POST /api/folders` `{path}` makes the directory (E-36's store choice and write check, atomic
`mkdir`, 409 on a path taken in any store); the client sends the path already reduced to slugs
and the server only refuses a last segment that is not one (400). `GET /api/pages/index` carries
`folders`: every directory of every store, read-only ones too (`allFolders` in
`writable-folders.ts`), so an empty folder is a section. A folder under an active app's
`absorbs` gets 403. E-2 adds a tile for each entry of `folders` that no section covers, and E-3
opens on it as an empty folder. Who may create: anyone who may write in the store, as for a page.

## Considered options

- Writing a placeholder page — rejected: a file nobody asked for, to hide.
- Creating the folder only in the client until its first page — rejected: lost on reload.

## Consequences

- No store code removes an empty directory, and `sections.ts` derives sections from pages only,
  so the index field is what lets an empty folder show.
- A store whose mount cannot hold an empty directory is skipped like a read-only one.

## More information

Decision `AD-38`. Need B-33, journey P-21, screens E-2, E-3, E-38.
