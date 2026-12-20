---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-41 — The attachments of a folder are computed by the server, minus what plugins declare as data

## Context and problem

A folder's files — an invoice, photos — must be visible in E-3 (B-38), without listing the data
files that plugins read for their own screens.

## Decision

The convention lives in `GET /api/files?folder=`, next to `?page=`: the direct files of the
folder and those of its `assets/`, markdown excluded, `.folder.md` by name, and every file
matching a `dataFiles` pattern declared in the manifest of an **enabled** plugin
(`packages/schemas`, validated with the rest; a malformed list refuses the plugin). The patterns
of the plugins that declare them are `assets/voyage.json`, `assets/workbook.json`,
`*.parcours.json` and `assets/*.parcours.json`, in the manifests of `voyages`, `atelier` and
`parcours`. A disabled plugin's data files appear as attachments: its manifest is not read. The
brick reuses the attachment rows of E-4.

## Considered options

- Hard-coding the names in the server — rejected: the next plugin would need a core change.
- Hiding every `.json` — rejected: a person's own JSON file is an attachment.
- A `hidden:` list in `.folder.md` — rejected: settings per file are outside the need.

## Consequences

- Two plugins wanting one file name for different meanings would give patterns a folder scope.

## More information

Decision `AD-41`. Need B-38, journey P-22, screen E-3.
