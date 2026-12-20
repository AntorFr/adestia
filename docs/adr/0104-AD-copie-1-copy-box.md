---
status: accepted
date: 2026-12-17
decision-makers: mandataire (adestia-docs-regime)
---

# AD-copie-1 — The agent marks a copy box with a fenced block whose info string is `copy`

## Context and problem

The agent sometimes writes a text the user takes away and pastes elsewhere (a reworded email, a
message). The user needs to copy exactly that text, without the reply around it. A reply is
Markdown (`Bubble` renders it through `Prose`).

## Decision

The agent sets the text in a fenced code block, ```` ```copy ````; when the text itself holds a
fence it opens with a longer one (four backticks, or `~~~`), which CommonMark allows.
`render.tsx`'s `code` case, in the prose context only (`ctx.prose`) and for a settled reply,
draws a `CopyBox` (`chat/CopyBox.tsx`) when `node.lang === 'copy'`; every other block, and a
`copy` block on a page, stays the `<pre>`. The text copied is `node.value`. A reply being
streamed (`LiveProse`) passes `live`, and the box has no button until the turn ends: an unclosed
fence parses as a block to the end of the text, and a half-written email is not copyable as if
it were whole. The grammar (`packages/content`) is untouched.

The agent learns the convention from the core skill `copy-block` (`skills/copy-block/SKILL.md`,
delivered like `page-author` by `deliverSkills`): its description says when it applies (a text
the user will paste elsewhere; not code, not commands, not the whole answer), its body says how,
with one worked example, and that the text outside the box carries the commentary.

## Considered options

- A plain code block for every text to copy — rejected: the agent cannot tell code from an email
  by the fence, the monospace font suits a command and not an email, and a copy button on every
  code block is a feature nobody asked for.
- A `:::copy` directive — rejected: the shared grammar would grow a block that the server, the
  editor and every other driver's transcript meet; a client without the directive draws `\:::`,
  and a text containing `:::` needs escaping the agent gets wrong.
- An HTML tag in the reply — rejected: the pipeline drops raw HTML.

A `copy` fence degrades by itself: any other Markdown reader shows a code block, with the text
intact.

## Consequences

- Data: none; nothing is stored, the fence is part of the message text, so a reopened
  conversation draws its boxes again.
- Security: the text is drawn as text (React), never as HTML.
- Accessibility: a named button, the state in its name, `aria-live`. i18n: `Copy`, `Copied`,
  `Copy failed` through `t()`, French in `app/i18n.ts`.
- Reversed if the agent engines prove unable to hold the convention (the bench's real-engine run
  shows the fence missing on a reworded email): then the skill's wording changes, not the marker.
- Tests: a unit test on `Prose`, a component test of the states with the clipboard stubbed, a
  skill test, and the bench scenario `bench/scenarios/copy-block.mjs`.

## More information

Index line: `docs/systemes/chat.md` § Index. Need: B-copie-1. Screen: E-16 (copy box).
