---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-web-5 — Lifecycle: the browser belongs to the turn that asked for it

## Decision

The driver starts the MCP server for a turn and ends it with the turn; the relay exits when its stdin closes and
kills its child's process group on exit, on `SIGTERM` and on `SIGINT`. `--idle-timeout` is 60 s: a browser left
open between two reads of a long turn is closed and the next call relaunches it, so nothing is held while the
agent thinks. Chrome is absent at rest and after a turn; a test counts the processes before and after a call, and
after killing the relay's parent. A relay that cannot start (no executable, no readable version, no
`node_modules`) exits non-zero with one line saying which, which the MCP health shows on the plugin (E-10); the
agent then has no `web` tool and does not guess. Each turn has its own relay and its own in-memory browser; the
cap on concurrent turns (`maxConcurrentTurns`) bounds how many Chromes exist, and the sizing note in the
`Dockerfile` carries one figure for it.

The container's PID 1 reaps the Chromes whose parent died: `docs/adr/0406-ad-zombies-1-init-as-pid-1.md`.

## More information

Decision `AD-web-5`.
