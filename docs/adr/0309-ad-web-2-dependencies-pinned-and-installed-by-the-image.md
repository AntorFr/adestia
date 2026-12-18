---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-web-2 — Dependencies are pinned in the plugin and installed by the image, not by the server

## Decision

`plugins/web/package.json` declares `@playwright/mcp` at one exact version (`0.0.86`; every release depends on an
alpha `playwright-core`, so there is no stable pair to choose) with its own `package-lock.json`. The image's
build stage runs `npm ci --omit=dev --ignore-scripts` in that folder and the runtime stage copies the resulting
`node_modules` beside the plugin. The server's own production tree is untouched. `web` is the one plugin that
installs npm dependencies; `plugins/README.md` says what it costs (19 MB, pure JavaScript).

**Constraint.** The build stage is pinned to the builder's architecture because the runtime tree is pure
JavaScript (see the head of the `Dockerfile`). `@playwright/mcp` and `playwright-core` are; the browser is not
and is installed in the runtime stage (AD-web-3). A test fails if a `.node` binary appears in
`plugins/web/node_modules`.

## Considered options

- Adding it to `packages/server` — rejected: it would load into every instance, active or not, and widen the
  server's audited tree.
- `npx` at run time — rejected: a network fetch at the first tool call, unpinned in effect.

## More information

Decision `AD-web-2`.
