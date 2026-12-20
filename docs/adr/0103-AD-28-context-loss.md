---
status: accepted
date: 2026-10-31
decision-makers: mandataire (adestia-docs-regime)
---

# AD-28 — Context loss: Claude can still lose it; Copilot and Codex cannot

## Context and problem

A conversation resumes an engine session. When the session is gone, the engine does not remember
the earlier messages, and the user must be told (B-22).

Copilot (`COPILOT_HOME`) and Codex (`CODEX_HOME`) keep sessions under `<dataDir>/copilot-home`
and `<dataDir>/codex-home`: a restart of the server, or a recreated container with `/data` kept,
loses nothing. Claude keeps its sessions in the process's default home (`~/.claude`), which is
not a volume (`Dockerfile`, `docker-compose.yml`): a `docker restart` survives, a recreated
container does not.

## Decision

- Only Claude can lose a session; only a Claude turn is marked. The check is behind the engine
  id the turn ran on: Copilot and Codex conversations never carry `contextLost`.
- When `resume` names a session that is gone, `sdk.query` refuses before any text ("Claude Code
  returned an error result: No conversation found with session ID: <id>", after about 1.5 s) and
  the exception leaves `runTurn`; the SDK may first yield a `result` with `stopped` and no text.
  The server does not heal by itself: `routes/turns.ts` reads the stored session at each
  dispatch and `recordOutcome` replaces it only when the outcome carries a session id.
  `TurnDesk` (`turns.ts`, `recoverSession`, Claude chat turns only) therefore holds a terminal
  `result` while the driver drains, and on that exact refusal, before any text, tool, question
  or signature, reruns once without `sessionId` under the same job and stop signal. Any other
  error is not rerun.
- The mark is decided in `routes/turns.ts`, in `finish`, and nowhere else: the session the turn
  resumed (`conversations.read(…).sessionId`, read just before `recordOutcome`) is compared with
  `outcome.sessionId`; both defined and different, on the Claude engine, `recordOutcome` puts
  `contextLost: true` on the first agent message it writes. A first turn never gets it.
- The client reads `contextLost?: boolean` on `StoredMessage` and `Message`; `Thread` draws the
  line above that message (E-16, context-lost line).
- The proof is `packages/drivers/test/claude-lost-session.real.test.ts`, skipped without
  `CLAUDE_CODE_OAUTH_TOKEN`: a green `npm test` without the token does not prove it. It tells
  apart three outcomes: (a) a new session starts silently, (b) the SDK refuses before any text,
  (c) it answers without a signal. The observed outcome, with SDK 0.3.237 and again with 0.3.334,
  is (b). If a later SDK turns (b) into a loud failure, the failed turn shows as an error with
  the server's message and no line; a next turn that succeeds ends it, otherwise the rerun
  carries the mark.

## Considered options

- Marking every engine — rejected: two cannot lose a session, and a mark that cannot fire is
  dead code.
- Pointing Claude's home under `dataDir` — removes the cause, but changes the engine's
  environment, which is the deployment's to decide; not built.

## Consequences

- The mark is stored with the message, so a reload, another tab or another device draws it.

## More information

Index line: `docs/systemes/chat.md` § Index. Needs: B-22. Journey: P-16 step 7.
