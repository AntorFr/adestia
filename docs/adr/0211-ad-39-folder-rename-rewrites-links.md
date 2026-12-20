---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-39 — A folder is renamed by one route that moves the directory and rewrites the path links

## Context and problem

A typo in a folder's name must be correctable without breaking the pages, sub-folders and links
that lead into it (B-35).

## Decision

`POST /api/folders/rename` (`routes/pages.ts`, links in `folder-links.ts`) renames the last
segment of a folder held by one writable store, then rewrites, page by page, the path links that
led into it (`docs/systemes/pages/donnees.md`, Renaming a folder). The shell's control is
`app/RenameFolder.tsx` with the notice `ui/Notice.tsx`. A partial rewrite is told
(`unrewritten`), never hidden; the directory rename is not undone, since a link left behind is
a text the user can mend and a half-restored tree is not. Rights are those of AD-38, no role:
whoever may write in the folder and in its parent, both read from `writableFolders`.

## Considered options

- A redirect file or a stored alias under the old name — rejected: state nobody asked for, hiding a stale link instead of mending it.
- Resolving a dead path by searching for a folder of the same content — rejected: a guess, wrong on two similar folders.
- Renaming only in the client — rejected: lost on reload.

## More information

Decision `AD-39`. Need B-35, journey P-21, screen E-38.
