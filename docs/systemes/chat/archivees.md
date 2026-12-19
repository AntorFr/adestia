# Chat — the archived conversations (E-16)

The chat's needs, journeys and screens are in `../chat.md`; this page holds the one view of E-16 that unarchives.

## E-16 — the archived conversations (B-desarchiver-1, B-desarchiver-2)

Mockup: `docs/maquettes/archivees-e16.html` (desk and phone, light and dark, and the states).
Journey: P-2 steps 9a and 9b. E-16's conversation list has one **view** more and the conversation
one gesture more, unarchive: the gestures are six (create, archive, unarchive, open, reorder,
close). The header, its `list` icon, the tab strip, the thread and the composer are as before.

**Entry.** The conversation list (`ConversationList`, opened by the header's `list` icon; the
whole navigation on a phone) ends with a ghost button, icon `archive`, label
`t('Archived conversations')`, in a footer separated from the rows by a hairline (`--border`),
below its rows and below its empty state. It is drawn only when the list has answered: not beside
`Loading`, not beside the list's `Failure`. It carries no count.

**The archived view** (`chat/ArchivedView.tsx`) replaces the list's content in the same panel:

1. a return row: the shared `BackButton` labelled `t('Conversations')`, then the view's name
   `t('Archived conversations')` as a muted heading;
2. the user's archived conversations, from `GET /api/conversations?archived=only`
   (AD-desarchiver-1), most recent activity first. A row is the title on one line (ellipsis, the
   full title in its `title` attribute), the last activity below in `--text-muted` formatted by
   `Intl.DateTimeFormat(locale, { dateStyle: 'medium' })`, and at the row's end an **Unarchive**
   button: `.adestia-btn` neutral, small, icon `archive-restore` and the visible label
   `t('Unarchive')`; its accessible name is `` `${t('Unarchive')} — ${title}` ``. A row is not a
   link: the thread of an archived conversation is read once it is back.

The return row (or Escape while focus is in the view) goes back to the live list, read again on
the way (`refreshConversations`). The view is not remembered: closing the list and opening it
again shows the live list. Components: `Button` ghost and neutral `--sm`, `BackButton`,
`EmptyState`, `Loading`, `Failure`, the Field's error line `.adestia-field__error` with
`circle-alert`; the archived row is a variant of the list's row in `conversations.css`, and
`archive-restore` is in `icons.ts` and in the closed list of `docs/charte.md` § 2. No new token.

**Unarchive.** The button sends `POST /api/conversations/:id/archive` with `{ "archived": false }`.
While it runs that button is inert (`aria-disabled`, dimmed) and the others stay usable. Answered
2xx: the row leaves the view and the live list is read again in the background; no tab opens and
the active tab does not change. Answered otherwise: the row stays, the button is usable again, and
one line under the row, `role="alert"`, `--danger-text`, says the server's `error`, else the
`request failed (%n)` sentence; it goes at the next press or when the view is left. 404 (deleted
since, or another owner's id): the row leaves without a line.

| State | Draws |
|---|---|
| loading | the shared `Loading` row under the return row |
| failed (network or 5xx) | the shared `Failure` with **Retry**, which draws `Loading` and reads again |
| offline when the view opens | `Loading`, then the `Failure` when the request fails; E-32 says why; Retry works once the server is back |
| offline after the view was shown | the rows stay, not marked stale; an Unarchive pressed then fails with its alert line |
| denied (401/403) | nothing of its own: the shell's sign-in or denied handling |
| empty | `EmptyState`, icon `archive`, `t('No archived conversation.')` |
| reread while rows are shown (back to the list; a turn's end with the view open) | no `Loading`, no blank: the rows stay until the answer replaces them; a failed reread changes nothing |
| extreme: a 200-character title; an untitled conversation | one line, ellipsis, the button never shrinks; the store's default « Conversation », the date tells several apart |
| extreme: a hundred archived conversations | the view scrolls inside the rail; no paging |
| unarchiving; unarchive failed | that row's button inert and dimmed; the row, its button usable again, the alert line |
| agent turn ending while the view is shown | the archived list is read again, so a conversation the agent brought back leaves the view |

**Roles.** The Owner and the User see the same view, each their own archived conversations;
another person's are hidden, not refused (the server derives the folder from the identity). A
calling agent (E-13) and a scheduled turn have no shell tools, so they can neither list nor
unarchive. The agent draws nothing here: its two tools write the same meta line, and the turn's
end refreshes what is shown.

**Words** (key → French): `Archived conversations` → « Conversations archivées », `Unarchive` →
« Désarchiver », `No archived conversation.` → « Aucune conversation archivée. ». **Phone:** same
panel, full width, 44 px targets, the Unarchive label stays visible and the title truncates before
the button.

Given a conversation archived from the list, When the user opens **Archived conversations**, Then
it is listed with its title and date; When the user presses **Unarchive**, Then the row leaves the
view and, back on the list, the conversation is there with its messages. Given no archived
conversation, Then the view says « No archived conversation. ». Given the unarchive answers 500,
Then the row stays with the alert line and the button works again. Given two users, Then neither
sees the other's archived conversations.

