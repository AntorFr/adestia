---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-13 — The pages' code: one paths module, one ready signal, cuts by lifetime

## Context and problem

The pages' screens (E-2 to E-8) were written in a few giant files, with the same path helpers
copied three times and a Home that could not say when it had finished loading.

## Decision

- `app/paths.ts` holds `prettify` and `folderOf` once. No path stands for its folder: `INDEX.md`,
  `index.md` and `x/x.md` are ordinary pages (AD-40), a folder's title, icon, colour and owner
  come from its `.folder.md` (`folderSettings` of the index, read by `sections.ts` and
  `owners.ts`), and an address naming a folder and no page opens the folder route (`useRoute`).
- `useInstance` returns `ready`: false until the plugins are loaded **and** the first index
  request has answered (answer or failure: a failed index is "ready, empty"). E-2 draws the
  shared spinner row in place of the mosaic and the empty state while `ready` is false; the
  greeting, the hero and the ask bar do not wait.
- The giants are cut by lifetime. `App` into `App` (gates, state, wiring), `CanvasHeader` (the
  phone's back to the chat, the breadcrumb, the driver label, the cog slot) and `Canvas` (the
  dispatch order of the navigation, one function tested as one). `Home` into `Home`
  (composition), `Brief` and `Domains` (the mosaic and Arrange). `Editor` into `Editor`
  (wiring), `useAutosave` (the 1.6 s cadence, the revision, the 409 conflict, the refusal) and
  the status line. `Reader` keeps the page frame and its blocks live in `editor/reader/` by kind
  (list and file list, table, figures, written and contributed rows). Exports that tests import
  keep their names and paths.
- Three charter parts exist because the pages were their first user: a **chip**
  (`.adestia-chip`, a toggle button with `aria-pressed`, for the facet pills of E-3 and E-7),
  an **inline empty state** (`.adestia-empty--inline`, the icon at 16 px beside its sentence,
  for a note inside a block) and the icon names the screens need (`grip-vertical`, `eye`,
  `code`, `file-question`, `folder-open`, `search-x`). The editor's block bars are Milkdown DOM,
  not React: `editor/dom-icon.ts` draws a sprite icon from its name so the bars use the same set.
- A word is moved, never invented: where a string is French the French table keeps it byte for
  byte and the English key is a literal translation; where it is English the French is a literal
  translation. The one string sent to the agent (`Rafraîchis ma une`) keeps its French form on a
  French instance.

## Considered options

- A reducer or a state library for the editor — rejected: a new abstraction on the save path.
- Cutting by line count — rejected.
- Restyling the facet pills as `.adestia-btn` — rejected: the button has no pressed state.

## Consequences

- Reversed if a hook cannot be cut without moving state two of them write: that state stays in
  the first and the register target R-12 reads "kept: reason".
- Reversed if the owner wants the voice of the agent prompts changed: that is a behaviour of the
  conversation.

## More information

Decision `AD-13`. Screens E-2 to E-8; page `docs/systemes/pages.md`.
