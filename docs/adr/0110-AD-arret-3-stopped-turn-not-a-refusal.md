---
status: accepted
date: 2026-12-19
decision-makers: mandataire (adestia-docs-regime)
---

# AD-arret-3 — A stopped turn is never taken for a refused message

**Decision.** `isErrorOnly` (`useConversations.ts`) is false for a turn whose state is `stopped`: a turn
the server reported as stopped has been filed, so `settleTurn` takes the reread conversation as it is —
the held message that became an ordinary message, the stopped answer with its mark. The refused-message
path (optimistic bubble kept, error line under it) is unchanged for every turn that was not stopped.

**Why.** Belt to AD-arret-2's braces, on the browser's side: the rule « an error and nothing written means
refused » was right only for turns that never reached the engine; a stop is the user's own act and its
result is always filed (`recordOutcome` writes a line even for an empty turn). A stream that still
carries an engine error after a stopped result (a server not yet repaired, a re-attach) must not erase
the thread. *Reversed if:* a refused turn could ever carry `stopped` (it cannot: a refusal is an HTTP
answer, before any engine event).

**Dimensions (AD-arret-1 to 3).** *Data:* no migration; a conversation filed before this repair keeps the
engine error it stored under its interruption mark (history is not rewritten). *Failure:* an engine error
before any result, or after a normal result, is still filed and shown as today; a stream lost before its
result is still `lost`. *Observability:* the dropped post-stop error is not shown; the server's own
logging of a turn is unchanged. *Security, i18n:* none; no new word (« Turn interrupted. » and the working
indicator already exist in `en` and `fr`). *Engines:* Codex and Copilot are not changed; AD-arret-2 applies
to them too if they ever error after a stopped result. *Tests:* a test driver that yields its stopped
result then throws (and one that yields an `error` event instead), held on a signal, never a count of
ticks; an attach answered before the job's first event.
