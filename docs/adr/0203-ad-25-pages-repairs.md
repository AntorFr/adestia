---
status: retired
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-25 — Pages repairs: root breadcrumb, popover bounds, translated diagnostics, CRLF frontmatter

## Context and problem

Four defects of the pages' screens were repaired with one decision each. The repairs are made;
what they fixed is a rule of the product, kept in the pages' documents.

## Decision

The decision no longer binds as a task; its four rules stand and are written where they are read.

- A page at the root has no folder crumb: `trailOf` derives the folder with `folderOf`, so its trail is Home, then its title; E-8 links a root address to Home (`docs/systemes/pages/ecrans.md`, E-8).
- The E-5/E-6 popover (`app/ui/Popover.tsx`, shared with the chat's model list) takes the bottom edge of the canvas header as its top limit, follows its anchor on scroll and resize, and never covers the problems band or the skin console (`docs/systemes/pages/ecrans.md`, E-5 and E-6).
- A `Diagnostic` carries `code` and `args` beside its English `message`; the shell translates by code and a diagnostic with no known code is drawn as received (`docs/systemes/pages/grammaire.md`, Diagnostics).
- One fence reader serves every frontmatter reader: `content`'s `splitFrontmatter`, which accepts `\r\n` and spaces after the closing `---`; `stampField` writes back in the line ending the note already uses (`docs/systemes/pages/donnees.md`, Page).

## Considered options

- Translating on the server by `Accept-Language` — rejected: the server has no per-request locale for pages, and the agent must keep English.
- Translating by matching the message text — rejected: it breaks at the first reworded sentence.

## More information

Decision `AD-25`, retired. Journeys P-5, P-6; screens E-4 to E-8.
