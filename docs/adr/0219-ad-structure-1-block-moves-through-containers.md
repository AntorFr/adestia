---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-structure-1 — How a block moves into, out of and between containers

## Context and problem

Containers (AD-32) make the page a tree; moving a block across them must stay one operation
(AD-34) and refuse what the depth rule forbids.

## Decision

`moveBlock(from, toParent, toIndex)` takes `from` as a path of indices through the tree (page →
section → column, each index counting the movable children of its level) or a page-level index,
and `toParent` as the page, a section or a column. The depth rule is checked inside it
(`mayHold` in `containers.ts`); the UI shows the translated reason in the live region and next
to the drop line, and a refused move writes nothing. `stepBlock` turns a keyboard or button step
into the same call:

- `Alt+←` (**Move out of the container**) moves the block to just after its container in the
  container's parent (from a column: after the `columns` block).
- `Alt+→` (**Move into the next container**) moves it into the container that immediately
  follows it (the first column of a `columns`, the start of a section); with none, or when the
  rule forbids it, it refuses with its reason.
- **Move up / Move down** at the edge of a column pass to the neighbouring column: the touch
  path between columns, no drag needed.
- The settings' "Leave the parent block" is hidden inside a section or column in favour of Move out.
- Moving a container moves its content. A column emptied stays (a `columns` always keeps two or
  three `col`); an empty `col` shows its "Drop here" lane in editing and nothing in reading.
- The gallery inserts **Section** and **Columns** (two columns by default; `col` has no card);
  when the focus is a container the block goes at its end.
- The column count is set in the block's settings (E-6): 2 → 3 adds an empty column, 3 → 2
  removes the last one only when it is empty, and is otherwise refused with the reason shown. No
  data is deleted.
- The fold toggle (`reader/Containers.tsx`) is a React state of the reader keyed by the
  section's position, initialised from `closed=fold`, never written, available on a read-only
  page. Below 820 px the columns stack in source order.

## Considered options

- A second keyboard path — rejected (AD-34).
- Persisting the fold per user — rejected: a stored datum nobody asked for.
- Letting an emptied `col` disappear — rejected: it would change a `columns` from 3 to 2 silently.

## More information

Decision `AD-structure-1`. Need B-28, journey P-19, screen E-4.
