---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-deplacer-1 — `moveBlock` is a pure function of the page tree, and every entry point reads its result

## Context and problem

Pointer, keyboard, buttons and touch must move a block the same way (AD-34).

## Decision

`packages/web/src/editor/moveBlock.ts` exports `moveBlock(doc, from, toParent, toIndex)` returning
`{ok: true, from, to, total}` or `{ok: false, reason}`; it takes paths through the tree
(AD-structure-1). `reason` is `range` (a position past either end), `parent` (a place that holds
no blocks), `depth` or `none-next`. `blockview.tsx startDrag`, the **Move up / Move down**
buttons, `Alt+↑/↓` and the touch long press all call it and nothing else; the drop line, the
live region ("Moved to position 3 of 7", localised) and the refusal line are drawn from the
result. Touch: a 400 ms press on the grip starts the same drag as the pointer; the buttons stay
the non-drag path on a phone.

## Considered options

- A keyboard-only path — rejected (AD-34).

## Consequences

- Reversed if the long press collides with the phone's text selection: the buttons are the touch path and the press is dropped, which does not touch B-23's promise.

## More information

Decision `AD-deplacer-1`. Need B-23, journey P-17, screen E-4.
