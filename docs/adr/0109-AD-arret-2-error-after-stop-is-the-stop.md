---
status: accepted
date: 2026-12-19
decision-makers: mandataire (adestia-docs-regime)
---

# AD-arret-2 — After a stopped result, an engine's error is the stop, not a failure

**Decision.** In the desk's turn loop (`TurnDesk` in `packages/server/src/turns.ts`, the loop over
`#events` that builds the `TurnOutcome`), once the driver has yielded a `result` whose `stopped` is
true, a later `error` event or a later throw from the driver is the engine winding down from the stop:
it is not emitted to the job (so neither the live stream nor a re-attach replays it) and it does not
become the outcome's `failure` (so the filed message carries `stopped` and no `error`). Before such a
result, and after a result that is not `stopped`, an error is handled exactly as today.

**Why.** Measured with the real Claude CLI against a fake API: stopped, the engine yields its result
(`error_during_execution`, `stopped: true`) and then the SDK throws « Claude Code returned an error
result… ». The desk filed that text as the turn's error (shown under « Turn interrupted. »), and
emitted it as a fatal `error` event; the browser then held a turn with an error, not running and with no
part — `isErrorOnly`, its sign of a refused message — and put back the messages from before the reread,
losing the held message and the interruption mark. Repaired at the desk, it holds for every
engine and for a test driver that throws after its stopped result, which is how the tests reproduce it.

*Rejected:* swallowing the throw in `ClaudeCodeDriver` only (the next engine to do the same repeats the
defect, and a desk-level test cannot hold it); hiding the error under « Turn interrupted. » in the
browser only (the conversation file would keep a false error, and every later read of it — a
reload, another device — would show it). *Reversed if:* an engine reports, after a stopped result, an
error the user must see (none known: the stop was asked, and its result is already there).
