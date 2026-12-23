---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-deplacer-2 — The gallery lists a table, not the editor's menu

## Context and problem

The user browses every block the instance offers, each with its name, a picture and one line
(B-24).

## Decision

`editor/gallery.ts` merges the core table (name, line, image, group per block, in `en` and `fr`)
with the `gallery` records of the manifests of **enabled** plugins only. The `/` menu (`slash.ts`)
keeps its list and has "Browse" as its last item; both insert through the one position model:
after the focused block, at the end of the page when none, at the end of the container when the
focus is a container. `packages/schemas/src/plugin.ts` validates `gallery` (`name`, `line`,
`image`, `group`; `fields` and `view` optional, read as AD-forms-1 and AD-35 say); a plugin block
with no record shows its identifier. The gallery is a sheet (`.adestia-sheet*`, a bottom sheet on
a phone) like the other sheets.

## Considered options

- Deriving the cards from the `/` menu labels — rejected: no image, no line, no group.

## More information

Decision `AD-deplacer-2`. Need B-24, screen E-34.
