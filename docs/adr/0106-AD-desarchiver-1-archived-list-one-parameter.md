---
status: accepted
date: 2026-12-19
decision-makers: mandataire (adestia-docs-regime)
---

# AD-desarchiver-1 — The archived list is one query parameter on the existing list route; unarchive is the existing archive route

`GET /api/conversations?archived=only` answers `{ conversations }` with the caller's archived
conversations only, each with `archived: true`, most recent activity first, in the same shape as
the live list (including the per-request `turn`). Without the parameter, or with any other value,
the route answers the live list exactly as today. The store gains no method:
`ConversationStore.list(userId, true)` already reads archived ones, and the route keeps those whose
`archived` is true. Unarchiving is `POST /api/conversations/:id/archive` with
`{ "archived": false }`, which exists (404 on an id that is not the caller's) and writes the meta
line `{"type":"meta","id","archived":false}` that `read` already honours (last word wins); the web
gets `fetchArchivedConversations` and `unarchiveConversation` (`archiveConversation(fetch, id, false)`) in `chat/conversations.ts`; the helper `unarchiveConversation` is kept and tested, but `ArchivedView.tsx` posts through `requestRaw` — it needs the route's error message, which the helper's boolean drops. The route is the same either way (`archiveConversation` already takes
the flag). The PATCH route only renames. *Rejected:* `includeArchived=true` returning live and archived mixed (the
view would filter on the client a list that can be long, and two lists would carry archived rows
that the live view must then hide); a new route `/api/conversations/archived` (a second listing
path with its own identity and `turn` code to keep in step); accepting `archived:false` on the
PATCH route (two routes for one meta line). *Reversed if:* the archive grows large enough that
reading every file per request hurts (then the store indexes, the route does not change).
**Dimensions.** *Data:* none new (the archived meta line is in `systemes/chat.md`).
*Security:* the folder comes from the identity, as for every conversation route; the parameter
selects, it never widens to another user. *Tests:* a route test — archive one of two, the default
list has one, `?archived=only` has the other with `archived: true`; unarchive then `?archived=only`
is empty and the default list has both; another user's `?archived=only` is empty.
