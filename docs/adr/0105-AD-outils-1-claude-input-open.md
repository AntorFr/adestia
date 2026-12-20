---
status: accepted
date: 2026-12-02
decision-makers: mandataire (adestia-docs-regime)
---

# AD-outils-1 — A Claude turn's input stays open until the CLI's background work is done

## Context and problem

Every `mcp__adestia__*` call made by a sub-agent the CLI ran in the background, and by the main
agent once woken by that sub-agent's end, read "(mcp__adestia__… completed with no output)"; the
calls made before the main result answered. Handed a string, SDK 0.3.237 closes the CLI's stdin
at the first `result` and drops every later write ("Dropping write to ended stdin stream"), and
the in-process tools' answers, like the permission answers, travel on that stdin. SDK 0.3.334
waits for the CLI to report itself idle, but only up to a ceiling
(`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`, ten minutes by default), past which the same loss
returns. A turn does not last longer for the wait: the CLI already waits for its background
tasks before exiting.

## Decision

`ClaudeCodeDriver.runTurn` hands `query()` a stream of one user message, never a string, and
ends it at a `result` while no background task is live (the SDK's `background_tasks_changed`, a
level read with REPLACE semantics, `ambient` tasks left out), or as soon as a stopped turn has
had a result; its `finally` ends it in every other case.

## Considered options

- The SDK's own wait alone — rejected: its ceiling.
- `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS` — rejected: gives up the parallel work, and its effect
  on the CLI's asynchronous agent launches is not verified.
- The CLI's `session_state_changed: idle` as the signal — rejected: CLI 2.1.237 sends it at the
  first result, while the sub-agent still runs.

## Consequences

- A CLI that never reports background tasks has its input ended at the first result.
- A background task that ends starts a turn that ends with a result; a CLI that stopped doing so
  would hold the turn open until the user stops it, and a stop after a result ends the input.
- Reversed if the SDK keeps the CLI's stdin open for as long as the CLI runs, with no ceiling:
  the prompt can then go back to a string.
- Tests: `packages/drivers/test/claude-cli-background.test.ts` runs the real CLI through the
  real SDK and this driver against a scripted Messages API on localhost, with the SDK's ceiling
  brought down to 1 ms (about 3 s, no account, no network); the driver's fake-SDK tests (`the
  input — open until the CLI is done`) pin when the input ends. Nothing on screen changes; no
  data, security or i18n effect.

## More information

Index line: `docs/systemes/chat.md` § Index. The engine: `docs/systemes/chat/moteurs.md`.
