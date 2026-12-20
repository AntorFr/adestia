---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-29 — Retry and loading are two shared parts, not nine local ones

## Context and problem

Nine screens fetch and each drew its own spinner and its own failure.

## Decision

A loading row and a failure block with **Retry** are shared parts in `app/ui/`; fetch hooks expose `status: loading | ready | failed` and `retry()`. No screen invents its own spinner.

- `Loading` — the row of E-2 and E-14 (`.adestia-loading`, `role="status"`, `loader-circle`, translated "Loading…").
- `Failure` — `EmptyState` (icon `circle-alert`, one sentence) with a `Button` **Retry** as its `action`. The sentence is the server's own `error` when it sent one, else the locale's `request failed (%n)`; never a raw `fetch failed`.
- `ReadFailure` — `Failure` for a failed read where Retry can help (every status but 404 and 401/403; on those three a plain `EmptyState` with the message and no button). E-11 and E-13 use it for their list and open item.
- `MissingPage` (E-8) draws `Failure` for the "server could not" case only; 404 and 401/403 have no Retry.
- `useRequest(fetchImpl, url, { enabled, t })` (`app/useRequest.ts`) → `{ status, data, error, httpStatus, retry }`, over `requestJson` (AD-11). `retry()` goes back to `loading`, then refetches; a result that arrives after the url changed or the screen unmounted is dropped. It serves E-13's list and open conversation and E-9's counts. E-11 stays on `requestJson` inside `useInstructions`: it also writes, and `reload` follows an import.
- E-4 keeps the screen it leaves until the page arrives: `usePage` exposes `loading` and `retry`, and `Canvas` draws `Loading` only when no page is held. A `pageProblem` that is neither 404 nor 401/403 (a network failure is status 0) is the E-8 case that gets Retry.
- E-3 and E-9 draw `Loading` and no failure: E-3 while the shell's index has not answered (a failed index leaves the row turning, no button); E-9 above its tiles until its four reads have settled, the tiles staying drawn.
- Plugins (E-25 hub and workbook, E-28 map) import none of these parts: they write the same markup with the same classes (`.adestia-loading`, `.adestia-empty*`, `.adestia-btn`) in `plugins/atelier/web/app.js` and `plugins/parcours/web/carte.js` (AD-8). Their failure sentences are their own; Retry is absent on a 404 or a refusal in E-28.

## Considered options

- One wrapper around the router — rejected: screens differ in what stays on screen while loading.
- A global "something is loading" bar — rejected for the same reason.
- A minimum display time or a delay before the row — rejected: a fast answer simply never shows it, and a delay is a number to tune.

## Consequences

The rule is written once in `docs/systemes/socle.md` (Loading and failure). It reverses the earlier choice of no fetch hook (AD-11).

## More information

Decision `AD-29`. Page: `docs/systemes/socle.md`.
