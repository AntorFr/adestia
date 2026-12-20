---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-42 — The replacement page is a setting and a step of the opening order

## Context and problem

A folder can show one of its pages as its face (B-40) without locking the user out of the
folder's settings.

## Decision

`folderRoute` (`owners.ts`) has three steps, in this order: (1) the screen of the active plugin
that owns the folder (`routeForPath`, with its single-page face), (2) the page named by `page` in
`.folder.md` when the file exists, (3) the classic E-3. The classic view is always reachable
(`?classic`, the **Folder** link of E-4), so a replacement page never locks the user out of E-39;
a folder owned by a plugin's screen gets the same **Folder** link, drawn by the shell on that
screen.

## Considered options

- A `replaces:` field on the page — rejected: the page would have to be read to know the route, and two pages could claim one folder.
- The homonymous page as an implicit replacement — rejected: that is the special page AD-40 removes.

## Consequences

- Putting the replacement page above the plugin's screen is one step swapped in `folderRoute`.

## More information

Decision `AD-42`. Need B-40, journey P-23, screens E-3, E-4, E-39.
