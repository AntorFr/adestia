---
status: accepted
date: 2026-12-17
decision-makers: mandataire (adestia-docs-regime)
---

# AD-12 — The chat's code: one message conversion, one request path, three hooks

## Context and problem

The chat (`packages/web/src/chat/`) must stay one readable unit: a stored message is turned
into a drawn one in one place, every request leaves through one helper, and no component or
hook is cut by line count alone. A change in any of these three must not alter a behaviour.

## Decision

1. `toMessage` lives once, in `chat/messages.ts`, as `toMessage(stored, { signatures })`, with
   `signatures` defaulting to `true` (the chat's behaviour). The delegations screen
   (`Delegations.tsx`, E-13) imports it and passes `{ signatures: false }`: a delegated
   conversation draws no signature card (see AD-23).
2. Every `fetchImpl(` of `chat/` goes through `app/request.ts` (AD-11). Six sites use
   `requestRaw(fetchImpl, path, init?, t?)` instead of `requestJson`: two stream (the turn POST
   and the attach GET hand the caller a `Response` to read as it comes), four read only a status
   or a single body and need any HTTP status back whole (the upload, the stop, the archive, the
   delete). `requestRaw` returns `{ ok: true, response } | { ok: false, error }` and never throws;
   any HTTP status is a `response`. Given `t`, a thrown network failure becomes the translated
   `request failed (%n)` fallback with status 0; without `t` it keeps the network message
   (`live.ts` uses that form without displaying the error). `requestJson` keeps a non-empty
   network `Error.message` even with `t`. The upload keeps the server's `error` and the joined
   list of refused files; an answer with no readable sentence reads the translated
   `upload failed`, never a parser's message.
3. The three large units are cut by lifetime: `useConversations` into the store of open
   conversations (`useOpenConversations`: state, load, reconcile), the live turn (`useTurn`:
   send, stop, hold, attach, cadence) and the tab and list actions (`useTabActions`: open, shut,
   archive, reorder, drafts), behind the one object `useConversations` returns (the three are
   local to `useConversations.ts`). `Chat` is cut into `Chat` (state and wiring), `ChatHeader`,
   `TabStrip`, `ConversationList` and `Thread`; `Composer` into `Composer`, `useUploads` (local
   to `Composer.tsx`), `ComposerFold` and `AttachmentTray`. Exports that tests import keep their
   names and paths.

## Considered options

- A state library or a reducer rewrite — rejected: a new abstraction and a risk to the live turn.
- Extending `requestJson` to streams — rejected: its result type is JSON by contract.
- Leaving `stream.ts` on bare `fetchImpl` — rejected: the rule is one request path.

## Consequences

- Good: `Chat` and its tests see one `useConversations` object; a request failure reads the
  same everywhere.
- Reversed if: a hook cannot be cut without moving state that two of them write; that state then
  stays in the first and the register's R-12 reads "kept: reason" for that hook.

## More information

Index line: `docs/systemes/chat.md` § Index. Related: AD-11 (the request helper), AD-23.
