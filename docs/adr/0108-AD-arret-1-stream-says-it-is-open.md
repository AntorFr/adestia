---
status: accepted
date: 2026-12-19
decision-makers: mandataire (adestia-docs-regime)
---

# AD-arret-1 — A turn stream says it is open before its first event

**Decision.** `streamJob` (`packages/server/src/routes/turns.ts`), shared by `POST /api/turn` and
`GET /api/turn/attach`, writes an SSE comment frame (`: open\n\n`) right after `writeHead`, before
replaying the job's log. The frame is not an event: it is not in `job.log`, the browser's `SseParser`
already drops a frame without `data:`, and the reducer never sees it.

**Why.** Measured: Node keeps the response head in memory until the first body write, so a job that has
emitted nothing yet answers `fetch` only at its first event. The chat lifts its working indicator when the
attach is answered (`consume` / `adopt`, `packages/web/src/chat/useConversations.ts`), so a chained turn
(the held message dispatched after the running one settled) and a conversation reopened on a turn that
has said nothing drew no indicator until the agent's first word or tool. Writing a body byte sends the
head and the byte at once, through a proxy too (`x-accel-buffering: no` is already set).

*Rejected:* `reply.raw.flushHeaders()` alone (sends the head without a body byte; a buffering proxy or a
compression layer may still hold it — a comment frame is what SSE servers send for exactly this);
lifting the indicator in the browser before the attach answers (it cannot know whether a turn follows:
the 204 "nothing running" answer is the same wait). *Reversed if:* the stream moves off SSE.
