---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-27 — The server is gone when it does not answer, not when the browser says offline

## Context and problem

Away from home, Adestia sits behind a VPN; with the VPN down the browser is "online" and the server is unreachable. That is the case that matters (B-19).

## Decision

The offline banner (E-32) reads the outcome of the shell's own requests and, while shown, probes `GET /api/health` until it answers. `navigator.onLine` and the `online`/`offline` events are not used. No service-worker change (`/api/` is never touched by it), no offline screen, no page cache. A first-load failure keeps the fatal gate (E-1).

- `observeFetch(fetchImpl, report)` (`app/serverReach.ts`) forwards every call unchanged and reports its outcome for same-origin `/api/` calls other than `/api/health`. A **down signal** is a thrown fetch that is not an `AbortError` (a deliberate abort is never offline) or an HTTP 502, 503 or 504. Any other answer, 4xx and 5xx included, is an **up signal**. The failure is never swallowed or rewritten.
- `useServerReach(fetchImpl, { probeMs = 3000, probeTimeoutMs = 5000 })` → `{ fetchImpl: observed, reachable }`. `App` builds it once above the gates and hands the observed `fetch` to every child that takes `fetchImpl`, so the plugin loader and the plugins it lends it to are observed too; their contract is unchanged.
- A down signal does not light the banner by itself: it starts a probe through the unobserved `fetch`, aborted after `probeTimeoutMs`. The banner shows when a probe fails; while shown the probe repeats every `probeMs`; the first probe that answers `ok`, or any up signal from a real call, clears it.
- `followChanges` (`app/live.ts`) takes `onLink(up)`: `false` when the feed cannot connect or the stream ends without the shell having aborted it, `true` when it connects; the 404 "feed not offered" exit reports nothing.
- `Offline` (`app/Offline.tsx`) is a pure component of `t`: `role="status"`, `wifi-off`, "The server is not responding" (`fr`: « Le serveur ne répond pas »). Nothing is persisted: a reload starts "reachable".

## Considered options

- `online`/`offline` events — rejected: the wrong signal.
- An offline screen and cached pages — rejected: not kept by the owner.
- Lighting on the first failed call without a probe — rejected: one blip flashes the banner.
- Probing on a timer while healthy — rejected: traffic for nothing.
- A second `AbortController` to tell aborts apart — rejected: the error name already does.

## Consequences

Reversed if a request failure cannot be told from a deliberate abort in the fetch layer. The screen is E-32 in `docs/systemes/socle.md`.

## More information

Decision `AD-27`. Page: `docs/systemes/socle.md`.
