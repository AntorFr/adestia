---
status: accepted
date: 2026-12-17
decision-makers: mandataire (adestia-docs-regime)
---

# AD-23 — The chat's repairs: what each one is, and what is kept as it is

## Context and problem

A pass over the chat found defects, each repaired with a test that failed first, or kept with a
reason. The shape of each repair is the rule the chat follows.

## Decision

- **Refused turn (P-2 step 4, B-14).** A state that ends with an `error` and no part (a
  refusal, or an unreachable server) survives the reread of the conversation as an error-only
  `live`, and is cleared by the next send or by leaving the conversation. The 429 is carried as
  data (`TurnState.refusal = { status, max? }`, filled by `refusalMessage` from the server's
  `max`); `Thread` says it through `t()` ("Turn limit reached (%n at a time) — try again in a
  moment."), in both languages, because the server's `error` is English. Any other refusal
  keeps the server's text. The server does not change.
- **Attachment names.** The optimistic user bubble draws what the held bubble draws: a
  `paperclip` icon and the names, never the `📎` character. The user message carries its
  attachment names as data.
- **Native model select.** The model picker stays a native `<select>` carrying
  `.adestia-select`; its empty option is the `t()` value. A custom listbox is a new component
  (AD-18), outside the chat's scope.
- **Delegations and signatures.** A delegation transcript can carry signatures (same JSONL), but
  E-13 is read-only with no composer (P-13 step 7): the ceremony belongs to the delegating
  caller. `{ signatures: false }` stays (AD-12), `SignatureCards` draws nothing without a
  `signing` handler, and a test pins that a transcript carrying signatures draws no card.
- **Composer fold.** An empty fill from a plugin leaves the focus in the textarea and the draft
  untouched (`onFill` focuses before ignoring an empty fill); a composer test pins it.
- **Upload fallback.** An upload answered with no readable sentence (empty, unreadable or
  non-JSON body) reads the translated `upload failed`; the server's own `error` shows first, and
  the `refused` list of a successful answer is shown. A connection that fails before any answer
  keeps `request failed (0)`, translated. `chat-repaired-defects.test.ts` guards the sources
  against the four leftovers (the literal fallback, `adestia-composer--busy` without a rule, an
  unused `.adestia-sheet__close`, a duplicate `.adestia-sheet__origin`).

## Considered options

- A custom model listbox — rejected (AD-18: a new component).
- Passive signature cards in E-13 — rejected: a new function, and no one there can sign.

## Consequences

- `deleteConversation` exists in `chat/conversations.ts` and is reached by no screen.
- The chat race is AD-19.

## More information

Index line: `docs/systemes/chat.md` § Index. Screens: E-16, E-17, E-18.
