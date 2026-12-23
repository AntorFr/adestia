---
status: accepted
date: 2026-12-19
decision-makers: mandataire (adestia-docs-regime)
---

# AD-desarchiver-2 — Two shell tools, the conversation named by the id the first one returned

The agent gets `find_archived_conversations` and `unarchive_conversation`, two entries of the
`ShellToolsService` registry (one registry, every surface generated, the introduction's tool table included). Both act on `ctx.userId`, the user of
the turn, never on a parameter.

- `find_archived_conversations`, one optional parameter `what`: words looked for in the titles,
  case- and accent-insensitive, every word must appear. It reads `list(ctx.userId, true)`, keeps
  the archived ones, most recent activity first, and answers at most 30 lines
  `<id> — "<title>" — last activity <YYYY-MM-DD>`, then `… and N more` when it cut. With nothing
  archived: « You have no archived conversation. » With `what` matching none: « No archived
  conversation's title matches "<what>"; N are archived — call again without `what` to see
  them. »
- `unarchive_conversation`, one parameter `id`. An id that is not a safe id or reads as nothing in
  the user's folder: `ShellToolError` « no conversation of yours has the id "<id>" ». A conversation
  not archived: the answer (not an error) « Conversation "<title>" is not archived; it is already
  in the list. » Otherwise `archive(ctx.userId, id, false)` and « Conversation "<title>" is back in
  the list. » The conversation of the turn itself is a target like any other.

The descriptions say what the tools are for (« the user archived a conversation by mistake and
asks to have it back »), and that `unarchive_conversation` takes an id returned by
`find_archived_conversations`. The web needs nothing new for the agent's gesture: the turn's end
already rereads the list (`pump` → `refreshConversations`), and the archived view, when shown,
rereads too (E-16, `systemes/chat/archivees.md`).

This is the doctrine's first tool whose target is not the turn's conversation. The doctrine keeps
its point — the model never handles an ADDRESS: the user stays implicit, the folder is derived on
this side, and an id only resolves inside the user's own folder, so an id from elsewhere (another
user's, invented) is « no conversation of yours ». The id is meaning here, the way a folder path is
for `folder_settings`. *Rejected:* `unarchive_conversation(title)` (titles are not unique — every untitled
conversation is « Conversation » — so the tool would have to guess or answer a list anyway; two
calls with the id are explicit); one tool `conversations(action, …)` (one entry doing three
things, against the registry's one-name-one-gesture); letting the agent edit the JSONL with its
file tools (the conversations live outside the workspace, and a hand edit is exactly what the
feature removes). *Reversed if:* an engine proves unable to chain the two calls on the bench's
real-engine run, then the first tool's answer is reworded, not the pair.
**Dimensions.** *Security:* per-user by construction (`ctx.userId`), checked by a test with two
users; ids pass `isSafeId` before any path is built. *Data:* the same meta line as the screen;
no compaction needed (one line). *i18n:* the tools answer the agent in English, like the other
shell tools; the agent speaks to the user in their language. *Tests:* `shell-tools.test.ts` — the
two specs are registered; find lists only archived ones, filters on `what` (accent-insensitive),
cuts at 30 with « and N more », says the two empty answers; unarchive brings one back (the store
reads it un-archived with its messages), answers « not archived » and the unknown-id error; a
second user's id is unknown to the first user's context; `introduction.test.ts` lists both tools.
