---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-2 — A launcher on the fake engine, outside the product

## Context and problem

A developer or a night agent has no docker and needs to start a running Adestia, with a
deterministic engine, to look at a change (B-2).

## Decision

One term: **the fake engine**, a scripted fake driver handed to the server through
`start({ driverFactory })`. `bench/launch.mjs` starts the server on it with a seeded workspace
and data directory; the real-Claude mode is the plain binary with `CLAUDE_CODE_OAUTH_TOKEN` in the
environment. Nothing is added to the product: no configuration key, no driver id.

- `node bench/launch.mjs [--engine fake|claude] [--skin <id>] [--locale en|fr] [--seed <name>]
  [--port <n>] [--data <dir>]` needs a built server (`npm run build`), prints `listening on <url>`
  once `/api/health` answers `ok`, runs until SIGTERM and removes its throwaway workspace and data
  directory (under `os.tmpdir()`, unless `--data` is given).
- `--engine fake` calls `start({ configPath, cwd, driverFactory })`. `--engine claude` starts
  `packages/server/bin/adestia.js` with the token taken from the environment, refuses to start
  without it, and deletes the placeholder credential the seed stored (`secrets/claude-code.token`),
  since the Claude driver prefers a stored credential to the environment.
- The `oidc` seed requires the fake engine: the launcher refuses it with real Claude before loading
  the seed, whose local identity provider disables TLS certificate verification.
- `bench/fake-engine.mjs` is a `Driver` (`packages/drivers/src/contract.ts`) whose `runTurn`
  answers by script: the last user message is matched against an ordered list of `{ when, events }`,
  the events being `TurnEvent`s (text deltas, tool use and result, permission request, error); no
  match echoes the message. It is deterministic: no clock, no random id, no delay unless a script
  asks for one.

## Considered options

- A `fake` driver id in the configuration — rejected: a product surface added for tests.
- The docker bench only — rejected: night agents have no docker.

## Consequences

- Good: a change is seen on a running instance with nothing installed beyond the build.
- Bad: reversed if `start()` stops accepting `driverFactory`.

## More information

Seeds, sweep and the docker bench: `docs/systemes/outillage.md`. Needs B-2 and B-3.
