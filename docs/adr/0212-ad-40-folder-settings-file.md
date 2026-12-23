---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-40 — A folder's settings live in one dotted file that is never content

## Context and problem

A folder's icon, colour, name shown, plugin app, attachments switch and replacement page were
carried by a special index page that hid its own text and its files. Settings and content
must be apart (B-36, B-37).

## Decision

`<folder>/.folder.md`, front matter only (`docs/systemes/pages/donnees.md`, Folder settings),
is read by one server module, `packages/server/src/folder-settings.ts`, the only file that
spells the name, and put in the page index as `folderSettings`; it is written by one route,
`PUT /api/folders/settings`. The dotted-name refusal (`stores.ts`, `files.ts`, `watch.ts`,
uploads, skills) holds everywhere else: this module is the single exception, narrow by its exact
name and its two doors (read for the index, write by the route). The file is never served and
never a page; the page routes refuse it through `isFolderSettingsPath`.

`folderSettingsOf` reads it for every folder of the index (one read per folder, cached on mtime
and size; the revision is a hash of the bytes read; a value that does not fit its key is
dropped, a body ignored). `writeFolderSettings` holds every rule of the write: a request is
`{path, settings, revision?}` and nothing else, the six keys are written as a whole, other keys
are kept from the disk through a YAML document edit, `page` must be a `.md` of the folder, the
rewrite is atomic beside the file, in the store that already holds the file or else the first
writable holder. Types `FolderSettings`, `FolderSettingsEntry`, `FolderSettingsRequest/Response`
live in `packages/schemas`. It is a markdown file so a human or an agent with plain file tools
can read it and git diffs stay readable.

## Considered options

- Settings kept in the index page — rejected: hides the text and the attachments of an index and keeps an invisible special page.
- A `folders.json` per store or workspace — rejected: one file to merge across stores, rewritten by every rename or move; the dotted file moves with the directory.
- A non-dotted name such as `_folder.md` — rejected: listed everywhere, so every reader would be taught the exclusion.
- A general rule letting any dotted file through — rejected (`.git/config`).

## Consequences

- A store where a dotted file cannot be written (a mount that strips them) leaves its folders unsettable, as a read-only folder.

## More information

Decision `AD-40`. Needs B-36, B-37, journeys P-22, P-23; screen E-39.
