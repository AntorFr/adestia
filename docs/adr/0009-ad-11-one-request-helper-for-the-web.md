---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-11 — One request helper for the web

## Context and problem

About forty `fetchImpl(` call sites of the web each handled failure on their own.

## Decision

`packages/web/src/app/request.ts` exports `requestJson<T>(fetchImpl, path, init?, t?)` → `{ ok: true, status, data } | { ok: false, status, error, data? }` and `jsonInit(method, body)`. It never throws: a network error is `{ ok: false, status: 0 }` and keeps the exception's own message. `error` is the server's `error` field or a translated fallback (`request failed (%n)` in the locale when `t` is passed). `requestRaw(fetchImpl, path, init?, t?)` → `{ ok: true, response } | { ok: false, error }` serves the sites that stream or need any HTTP status whole (the turn POST, the attach GET, the upload, the stop, the archive, the delete); it never throws either. `fetchImpl` stays the injected dependency. A call site keeps its own meaning for failure (silent, inline message); only the plumbing moves. `useRequest` (AD-29) is the hook for the loading/failure shape.

## Considered options

- A hook over every fetch — rejected at the time: the sites shared no shape; AD-29 adds one hook for the shape that is shared.
- A client class — rejected.

## Consequences

The live guards stay in each effect: they belong to the component's lifetime.

## More information

Decision `AD-11`. Page: `docs/systemes/socle.md`.
