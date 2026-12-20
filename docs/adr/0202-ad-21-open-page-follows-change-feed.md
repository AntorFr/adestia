---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-21 — The open page follows the change feed it already receives

## Context and problem

The agent writes the page the user has open. The shell must show it (B-17) without a second
channel and without ever replacing text being typed.

## Decision

`useInstance` holds the stream `GET /api/events` (`followChanges`, `pages-changed`) and, besides
refetching the index, publishes the last batch as `pageChanges: { seq, paths }` (`seq` grows on
every batch, so two batches naming one path are two signals). `App` hands it to `usePage`, which
opens no `EventSource` of its own. The event names the LOGICAL path, never the store: a page of
a second store is matched on its path alone and refetched with its own `?store=`.

- **Reading.** A match refetches the page silently (no `Loading`) and replaces it; a failed
  refetch other than 404 changes nothing (the next batch retries). 404 is the deletion:
  `pageProblem` becomes `{ path, status: 404 }` and E-8 shows.
- **Editing.** `usePage` does not replace the page. On a match it reads the whole page into a
  side slot `incoming: { page } | { gone: true }` (the latest answer wins). The editor compares
  `incoming.page.revision` with the revision it holds now — `useAutosave`'s own, the one it
  opened with or its last save returned — and raises the banner "The page changed." when they
  differ, or when the page is gone. Nothing else writes the editor's text: **Reload** moves
  `incoming` into `page` (or into `pageProblem` 404 when gone, so E-8 shows); it holds the page
  already, so it has no loading and cannot fail. Leaving the editor (Done saves first) with
  `incoming` pending applies it as in reading.
- The user's own save is silent: the feed reports it and the side read returns the revision the
  save returned, equal to the editor's. The save-time 409 line ("The agent changed this page.
  Reload to see its version.") may show with the banner.
- With `workspace.watch` off (`/api/events` 404) `pageChanges` stays at `seq: 0` and nothing
  refreshes; the save-time 409 is the only guard. A side read that fails otherwise changes
  nothing: the offline banner (E-32) owns that case; nothing is caught up when the server
  returns, until the next change or a reopen.

## Considered options

- Polling the page — rejected: a second channel beside the one that exists (AD-27).
- Refreshing in editing mode with a merge — rejected: loses typed text, or needs a design nobody asked for.
- The editor fetching the page itself — rejected: a second path to one read, and the editor also embeds in plugins with no feed.
- Comparing the markdown text instead of the revision — rejected: the editor's text differs from the disk's after tidying.

## Consequences

- A batch naming the path while the open page lives in another store than the one that changed
  costs one extra read of the same page (same revision: nothing shown); it is never wrong.

## More information

Decision `AD-21`. Need B-17, journeys P-5, P-6; screens E-4, E-8, states in `docs/systemes/pages/ecrans.md`.
