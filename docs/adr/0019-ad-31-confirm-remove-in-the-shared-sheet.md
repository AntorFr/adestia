---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-31 — Confirm Remove in the shared sheet, no confirm()

## Context and problem

Removing an MCP server declaration was one click (B-20).

## Decision

E-33 is a `Sheet` with `NamePrompt`'s footer shape (`app/mcp/ConfirmRemove.tsx`), opened by `ServerDetail`'s **Remove**, which only sets a `confirming` flag. The declaration is removed only on the sheet's **Remove**; the flag drops before `onRemove` runs, so one press sends one `DELETE`. Initial focus goes to Cancel through one opt-in rule of the shared scope (`ui/focus.ts`): on open, focus the first element marked `data-autofocus`, else the first focusable. No other sheet is marked. E-10's loading and failure come from `useDeclaration`'s `views` fetch only, through AD-29's parts; a later refetch never returns to loading.

## Considered options

- `window.confirm` — rejected.
- A generic `useConfirm` for one use — rejected; extracted if a second confirmation is kept.
- Focusing Cancel by an effect in the footer — rejected: the scope's own effect runs after it and takes the ✕.
- Making Remove wait on the `DELETE` inside the open sheet — rejected: a second state for one use.

## Consequences

Reversed if a second confirmation is kept: it is then extracted.

## More information

Decision `AD-31`. Page: `docs/systemes/socle.md`; the screen E-33: `docs/systemes/instance.md`.
