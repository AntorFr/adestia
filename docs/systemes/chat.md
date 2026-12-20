# Chat — conversations, turns and the chat screens

The chat is the rail on the left of the shell (E-16): the user talks to the agent beside
whatever the canvas shows. This page holds the chat's needs, journeys, screens, entities and
experience, and the index of its decisions. The driver contract and the engines are in
`chat/moteurs.md`. The product as a whole (navigation, roles, the states every screen shares,
the inventory of all screens) is `socle.md`; the code map is `ARCHITECTURE.md`.

## Index

| Where | What |
|---|---|
| `chat/moteurs.md` | the driver contract (core, capabilities, instruction delivery) and the three engines |
| `chat/archivees.md` | E-16's archived conversations: the view, Unarchive, its states, roles and words (B-desarchiver-1) |
| `docs/adr/0100-AD-12-chat-code-shape.md` | AD-12 — one message conversion, one request path, three hooks (accepted) |
| `docs/adr/0101-AD-19-chat-race-held-message.md` | AD-19 — the chat race: a message sent before the turn is posted is held (retired) |
| `docs/adr/0102-AD-23-chat-repairs.md` | AD-23 — the chat's repairs, and what is kept as it is (accepted) |
| `docs/adr/0103-AD-28-context-loss.md` | AD-28 — context loss: Claude can still lose it; Copilot and Codex cannot (accepted) |
| `docs/adr/0104-AD-copie-1-copy-box.md` | AD-copie-1 — the copy box is a fenced block whose info string is `copy` (accepted) |
| `docs/adr/0105-AD-outils-1-claude-input-open.md` | AD-outils-1 — a Claude turn's input stays open until the CLI's background work is done (accepted) |
| `docs/adr/0106-AD-desarchiver-1-archived-list-one-parameter.md` | AD-desarchiver-1 — the archived list is one query parameter on the list route; unarchive is the archive route (accepted) |
| `docs/adr/0107-AD-desarchiver-2-two-shell-tools.md` | AD-desarchiver-2 — two shell tools, the conversation named by the id the first returned (accepted) |
| `docs/adr/0108-AD-arret-1-stream-says-it-is-open.md` | AD-arret-1 — a turn stream says it is open before its first event (accepted) |
| `docs/adr/0109-AD-arret-2-error-after-stop-is-the-stop.md` | AD-arret-2 — after a stopped result, an engine's error is the stop, not a failure (accepted) |
| `docs/adr/0110-AD-arret-3-stopped-turn-not-a-refusal.md` | AD-arret-3 — a stopped turn is never taken for a refused message (accepted) |

Decisions that bind the chat and are indexed elsewhere: AD-11 (the request helper), AD-18 (no
new component without a need) and AD-17 (the register of defects), all in `socle.md`; AD-13 and
AD-8 in `pages.md` and `plugins.md`.

## Needs

Each need names the journey it serves. B-1, B-6, B-7, B-8, B-10, B-13, B-15 and B-16 hold for
every journey and are in `socle.md`, `outillage.md`.

- **B-14** — Where a journey states a behaviour, the product does what the journey says. For the
  chat: P-2 step 4, a refused turn is explained to the user. *(P-2)*
- **B-22** — When a conversation continues on a fresh engine session because the one it carried
  cannot be resumed (a recreated container), the chat marks it where it happened: the turn runs
  fresh, on the same conversation, and the user learns that the engine does not remember the
  earlier messages. Only the engines that can still lose a session get the mark (AD-28): Claude
  refuses to resume a session that is gone, and the server reruns the turn once without it, on the
  same conversation; the mark sits above the first reply of that turn. *(P-16)*
- **B-paste-1** — A paste into the composer whose clipboard carries text or HTML beside an image
  (what a spreadsheet puts there) attaches nothing and inserts the text at the cursor; a table
  (HTML `<table>`, or tab-separated text on at least two lines) goes in as a Markdown table whose
  first row is the header. A table of one row or one column, and any other text, goes in as
  typed. A cell keeps its value only (`|` escaped, a line break as `<br>`, no colour or formula).
  An image alone is attached as usual; a paste with no image is left to the browser. *(P-2)*
- **B-copie-1** — In the chat, the agent can set part of its reply (a reworded email, a text to
  reuse elsewhere) in a **copy box**: a frame apart from the rest of the message, with a **Copy**
  icon button that puts exactly the box's text on the clipboard and says so in place. The text
  copied is what the box shows, nothing of the reply around it and no markup, ready to paste in a
  mail client. The agent knows when to use a box (text the user will take away and paste) and
  how (AD-copie-1). Out of scope: copying a whole reply, exporting to a file, sending the email.
  *(P-2 step 11)*
- **B-desarchiver-1** — A user who archived a conversation by mistake brings it back from the
  screen: the conversation list ends with an archived view, each row has **Unarchive**, and the
  conversation is back in the list with its messages. *(P-2 step 9a)*
- **B-desarchiver-2** — The same user can ask the agent instead: the agent finds the user's
  archived conversations and unarchives the one meant, and the list on screen shows it at the
  turn's end. Only the user's own conversations are reachable (AD-desarchiver-2). *(P-2 step 9b)*

## Journeys

### P-2 — Chat with the agent

A user talks to the agent in the chat rail, beside whatever the canvas shows (on a phone, the
chat and the canvas are two screens with a swipe between them).

1. The user types in the composer on E-16 and presses **Send**. Without an open conversation, the
   first message creates one (`POST /api/conversations`). The turn is posted to `POST /api/turn`
   and streamed from `GET /api/turn/attach`.
2. The agent's reply streams in as one bubble per part, with a collapsible tool trace
   (`ToolTrace`), a working indicator (or the skin's `busy` slot) and a live output-token counter.
   The reply is rendered as markdown by the page renderer, so a workspace path it names opens that
   page.
3. The user picks a model in the header (`ModelPicker`, stored in this browser as
   `adestia.model`). The picker is hidden when `driver.models` is empty; on `codex-cli` the engine
   lists its own models (`/api/models`). The context pill (`ContextPill`) shows how much of the
   model's window the conversation fills, from the first token on.
4. While a turn runs, the send button becomes **Stop** (`POST /api/turn/stop`). Messages sent
   meanwhile show as held bubbles: the server queues them and sends them as one merged turn when
   the running one ends. When that turn starts, the working indicator is on screen at once, before
   its first word or tool, and the same when a conversation is reopened on a turn that has not said
   anything yet (AD-arret-1). Stopping a turn while a message is held keeps that message in the
   thread, as an ordinary message once its turn starts; the stopped answer carries « Turn
   interrupted. » (« Tour interrompu. » in French) and no engine error text, whether the stop came
   before its first word or in the middle of it (AD-arret-2, AD-arret-3). Test (Owner or User, real
   Claude engine, or the bench seed `chat-arret-attente`, whose scripted engine throws after its
   stopped result as the real one does — `npm run build`, then `node bench/launch.mjs --engine fake
   --seed chat-arret-attente`): send a message — `stop-silent` for an answer that says nothing until
   it is stopped, `stop-speaking` for one that writes a few words and then waits —, send a second
   (its text starts with `second` on the bench seed) while the answer runs, press **Stop**; the
   second message stays visible, the stopped answer shows « Turn interrupted. » with no error line,
   and the working indicator shows as soon as the second message's turn starts. Past
   `maxConcurrentTurns`, a new turn is refused (HTTP 429) and the chat
   says why, with the server's limit in the user's language, under the message that was refused,
   which stays in the thread; the explanation stays until the user sends again or opens another
   conversation, and the user may send again at once. Test (Owner or User): set
   `maxConcurrentTurns` to 1, start a turn in one conversation, then send from a second one; the
   second shows the explanation under its message, which stays in the thread, and the composer is
   free to send again.
5. Under `permissions: ask` (claude-code or codex-cli only), the engine's question appears above
   the composer on E-17 (`AskPrompt`). The user answers **Refuse**, **Just this once** or
   **Always** (`POST /api/permission`); the composer stays blocked until they do. "Always" lets
   the engine write its own rule into `<workspace>/.claude/settings.local.json`. This posture is
   marked unfinished in `adestia.config.example.yaml`.
6. On a desktop (or on a phone with the canvas showing), each message carries the open route and
   its breadcrumb as a hint (`screenView` in `trail.ts`, `frameView` in `screen.ts`). It is never
   sent from the home screen, and never what the page shows.
7. The user drops or picks files in the composer (**More** › **Attach files**, or drag and drop):
   `POST /api/upload`. The files go to an inbox under `dataDir`, outside the workspace, in a box
   per person (not per conversation), and are cleared after `attachments.ttlMs`. The prompt tells
   the agent that their contents are data, and the agent reads them with its own tools.
   **Pasting** follows the clipboard's content, not the mere presence of a file
   (`chat/paste-table.ts`, B-paste-1). An image alone (a screenshot) is attached as above. When
   the clipboard carries text or HTML *beside* an image, nothing is attached and the text is
   inserted at the cursor. If the HTML holds a `<table>` of at least two rows and two columns, or
   the plain text is tab-separated on at least two lines of at least two cells, it is inserted as
   a Markdown table, the first row as the header, so the agent reads the cell values; any other
   text goes in as typed (a table of one row or one column too; HTML with no table gives its text,
   or the plain text when there is one). Cells keep their values only: a `|` is escaped, a line
   break in a cell becomes `<br>`, colours and formulas are dropped. A paste with no image is left
   to the browser, unchanged.
8. The agent names the conversation with its `rename_conversation` tool (it also has `new_id`,
   `find_pages`, `folder_settings`, and `find_archived_conversations` and
   `unarchive_conversation` of step 9b). The new title shows on the tab and in the list.
9. The user manages conversations from E-16. Tabs are desktop only; the browser remembers which
   are open (`adestia.tabs`) and which have been read (`adestia.read`). The user drags tabs to
   reorder them, closes one with the `x` icon or archives it with the `archive` icon, on the tab
   or on its list entry (`POST /api/conversations/:id/archive`). The `list` icon opens the
   conversation list, which is the only navigation on a phone, and the `plus` icon starts a new
   draft. From the screen the user creates, archives and unarchives (9a), nothing more: renaming is
   the agent's (step 8), and the server's rename (`PATCH /api/conversations/:id`) and delete
   (`DELETE /api/conversations/:id`) are reached by no screen. An archived conversation leaves the
   list; the live list never asks for archived ones. The six gestures of the conversation are
   create, archive, unarchive, open, reorder and close.
   **9a — the user brings an archived conversation back** (B-desarchiver-1). Protagonist: a User
   (or the Owner, alike) who, tidying the list on a phone, pressed the archive icon on the wrong
   row and saw the conversation vanish; the moment that counts is the return to the list, where
   the conversation is back with its messages. The conversation list ends with **Archived
   conversations** (also under its empty state). It switches the panel to the archived view (E-16,
   `chat/archivees.md`): the user's archived conversations, most recent activity
   first, each with its title, its last activity date and **Unarchive**
   (`GET /api/conversations?archived=only`, AD-desarchiver-1). **Unarchive** sends
   `POST /api/conversations/:id/archive` with `{ "archived": false }`; the row leaves the view,
   and back on the list (the `Conversations` return) the conversation is there, where its last
   activity places it, and opening it shows its messages. Nothing on disk is touched by hand: the
   store appends one meta line. When it goes wrong: nothing archived, the view says « No archived
   conversation. »; the archived list cannot be read, it shows the failure with **Retry**; the
   unarchive fails, the row stays with the reason under it and **Unarchive** can be pressed again.
   Test (Owner or User): archive a conversation from the list, open **Archived conversations**,
   press **Unarchive**, return: it is in the list, and its thread shows the messages it had.
   **9b — the agent brings it back when asked** (B-desarchiver-2). Protagonist: the same user, who
   would rather ask than look; the moment that counts is the agent's answer naming the conversation
   it brought back, then the list showing it at the turn's end. In any conversation, the user asks
   (« j'ai archivé par erreur la conversation X, remets-la »). The agent calls
   `find_archived_conversations` (optional `what`: words looked for in the titles), which answers
   the user's archived conversations — id, title, last activity — most recent first; it picks the
   one meant (asking the user when two fit), then calls `unarchive_conversation` with that id
   (AD-desarchiver-2). The tool answers « Conversation "X" is back in the list. »; at the turn's
   end the list on screen is read again (as after a rename) and the conversation is in it. When it
   cannot, the agent says why in the words the tools give it: no archived conversation at all, none
   whose title matches (with how many are archived), an id that is none of this user's
   conversations, or a conversation that is not archived. Both tools see only the conversations of
   the user whose turn it is: the user is never a parameter, it comes from the turn; a turn without
   a conversation (a scheduled one) and a delegated turn (E-13) have no shell tools. Test: archive
   a conversation, then in another one ask the agent to put it back; it names it, unarchives it,
   and at the turn's end it is in the list with its messages; asked for a conversation that only
   another user has, it says it finds none.
10. When a reply arrives while the user is reading something else, the dot on the tab or list
    entry marks the conversation as unread.
11. The agent sets a text meant to be taken away (a reworded email, a message to send, a snippet
    of prose) in a **copy box** (E-16, AD-copie-1): it writes it as a fenced block whose info
    string is `copy`, and the `copy-block` skill tells it when. The box draws in the thread as a
    frame apart from the reply, the text in the reading font with its line breaks; while the reply
    streams it has no button; a `copy` block with nothing in it draws an empty frame without
    button, and a settled reply whose fence was never closed (interrupted turn, history) still
    shows the button. The user presses the `copy` icon at the box's corner: the whole text of the
    box, exactly, goes to the clipboard as plain text, and the icon becomes `check` with the word
    "Copied" for two seconds, then returns. Where the browser refuses the clipboard, the button
    says "Copy failed" and the text stays selectable by hand. A `copy` block in a page, or any
    other code block in the chat, draws as a code block.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16, B-14, B-copie-1, B-paste-1

### P-3 — Sign a ceremony

The agent calls a tool held at a Tessera façade, and the user has to sign before the call goes
through.

1. The owner lists the façade in `signatures.origins` in `adestia.config.yaml`, and optionally
   sets `signatures.embed: true`.
2. The agent makes a tool call. The driver finds the ceremony in the tool result
   (`signatureRequest` in `packages/drivers/src/signatures.ts`: `CONSENT PENDING` for an
   immediate consent, `REQUEST OPENED` for a grant given ahead of time). Only origins listed in
   the configuration are kept.
3. On E-16, a signature card (`SignatureCards`) appears under the message that asked, whatever the
   agent says in its text, showing the façade's host and, while pending, the deadline.
4. The user presses **Sign**. With `embed`, the ceremony opens in a sheet over the chat on E-18
   (`SignatureSheet`), with **Open in a tab** as an alternative; without it, the ceremony opens in
   a new tab and the card then offers **I signed it**.
5. The sheet listens for the ceremony's messages: `assertion_ok` marks the card signed and closes
   the sheet, `denied` marks it denied, `assertion_err` (or no answer in time) suggests signing in
   a tab.
6. For a consent that was signed, the chat itself sends ``Signed — resume the held call with
   {"_consent": "<id>"}``, so the agent calls the tool again. A grant needs nothing more.
7. The card shows signed (`check` icon), denied (`x`) or expired (`clock`, past its deadline),
   each with a text label. What this browser saw is kept in `localStorage` under
   `adestia.signatures`.

Needs: B-1, B-6, B-7, B-8, B-10, B-13, B-15, B-16

### P-16 — Follow the agent, and know when the server is gone

The user works with a page open and the agent writes in it; the owner is away from home. Steps 1,
2 and 4 to 6 touch screens of other subsystems (E-4, E-32, E-10, E-33, E-14); they are written
here because the journey is one, and the chat is where the agent is asked.

1. The user reads a page (E-4) while the agent, asked in the chat (E-16), rewrites it. The page
   redraws by itself (B-17).
2. The user is editing the same page when the agent writes it. A banner "The page changed."
   appears over the editor (E-4) with **Reload**; what was typed stays until the user reloads or
   saves (B-17). The save-time conflict of the revision check is unchanged. If the agent deletes
   or moves the open page, the screen shows E-8 (not found) in reading; in editing the banner
   shows first, the text stays, and E-8 shows when the user chooses **Reload** (B-17; the unsaved
   text is then gone with the page). When the workspace watch is off, nothing refreshes.
3. The user opens a screen listed in B-18 (E-3, E-4, E-8, E-9, E-10, E-11, E-13, E-16, E-25, E-28)
   on a slow link: a loading state shows. If the fetch of E-4, E-10, E-11, E-13, E-16, E-25 or
   E-28 fails, a message and **Retry** replace it, and Retry fetches again; E-4's failure is E-8
   with its Retry. E-3 and E-9 have no Retry: their failure is the banner of step 4.
4. The VPN drops. A banner "The server is not responding" shows above whatever screen is open and
   moves it down (E-32). The user waits, or reconnects the VPN; the banner goes away by itself
   when the server answers. Léa, on her phone with the chat full screen, sees it above the rail's
   header; the owner, who had just pressed **Restart now** on E-14, sees it above "Coming back…"
   as soon as a probe fails (a restart shorter than a probe lights nothing, a short one may flash
   it), until the instance answers. A 401/403 under OIDC is an answer: no banner, the sign-in
   handling applies.
5. The owner opens the MCP servers (E-10) and presses **Remove** on one. A sheet (E-33) names the
   server and asks; **Remove** confirms, **Cancel** or Escape keeps it (B-20). If the removal
   fails (server unreachable or refusing), the sheet stays closed and the action bar of E-10 shows
   the error; the declaration is unchanged and **Remove** can be pressed again.
6. The owner opens the settings (E-14) and changes "Simultaneous turns"; the field says a restart
   is needed, like the others (B-21).
7. After the container was recreated, the user writes in an old Claude conversation. The turn runs
   on a fresh engine session and the thread shows a marker at that point (B-22). The conversation
   itself and its messages are untouched.

Needs: B-17, B-18, B-19, B-20, B-21, B-22

## Screens

The inventory of all screens, with navigation, roles and the states every screen shares, is in
`socle.md`. The chat's three screens:

| E-n | Screen | Where | Files (`packages/web/src/`) | Draws | Journeys |
|---|---|---|---|---|---|
| E-16 | Chat rail | always (left; full screen on a phone) | `chat/Chat.tsx`, `ChatHeader.tsx`, `TabStrip.tsx`, `ConversationList.tsx`, `ArchivedView.tsx`, `Thread.tsx`, `StatusDot.tsx`, `Composer.tsx`, `paste-table.ts`, `CopyBox.tsx`, `ModelPicker.tsx`, `ContextPill.tsx`, `Bubble.tsx`, `tabs.ts`, `useConversations.ts`, `styles/chat.css`, `conversations.css`, `attachments.css` | header (crest, brand, model picker, context pill, `list` conversations, `plus` new, `panel-right-open` apps), tab strip (desktop), conversation list, thread of bubbles with live turn, MCP connect prompts, composer (attach, plugin buttons in the `More` fold, send/stop) | P-2, P-3, P-14 |
| E-17 | Permission question | above the composer while a turn waits on a permission | `chat/AskPrompt.tsx` (`.adestia-ask`) | `triangle-alert` question; neutral Refuse / Just this once, accent Always only when the engine offers a lasting rule | P-2 |
| E-18 | Signature sheet | a signature card in the thread, opened | `chat/Signatures.tsx` (`SignatureCards`, `SignatureSheet`), `app/ui/Sheet.tsx`, `styles/components.css` | state cards with icons and text; sign a held action or a standing grant in the shared sheet (or in a tab) | P-3 |

### Roles

| Screen | User does | Under OIDC | Agent side |
|---|---|---|---|
| E-16 | talks, creates, archives and unarchives conversations (the archived view); **Retry** a failed list or thread; reads the context-lost line (not dismissable) | the same, own conversations only (another owner's: denied) | answers, renames conversations (`rename_conversation`), finds and unarchives the user's archived conversations (`find_archived_conversations`, `unarchive_conversation`) |
| E-17, E-18 | answers, signs | the same | asks permission, holds actions; may hold actions for signature |

Owner and User see the same chat. E-13's delegated threads are not in the chat's list; they show
on E-13 only (`DelegationChannel`). A refused turn (too many running) is explained to the Owner
and the User alike; it is a capacity refusal, not a permission one, so no "extreme content" or
"permission denied" state applies to it.

### States

| Screen | States drawn | Not drawn |
|---|---|---|
| E-16 | empty thread; live turn (spinner or skin busy slot, counters — drawn from the start of a chained turn and of a reopened turn that has said nothing yet, AD-arret-1); interrupted (the note « Turn interrupted. » / « Tour interrompu. », never with the engine's error text under it, nor taken for a refusal: every held message stays and becomes an ordinary message when its turn starts, AD-arret-2 and AD-arret-3); error; held message; refused turn (said in `en` and `fr`, kept until the next send or another conversation); tabs and list with labelled state shapes; shared empty list ("No conversation yet."); MCP connect prompt; composer busy, stopping, blocked; attachments and upload error; loading for the list and the thread; fetch-failed with **Retry**; context-lost line in the thread (B-22) | an offline state of its own: the banner E-32 covers it |
| E-17 | translated question with `triangle-alert`, with or without a lasting rule ("Always" is absent without one) | — |
| E-18 | pending (`pen-line`), signed (`check`), denied (`x`), expired (`clock`), open in a tab; each with text; shared sheet with Escape, focus trap and return, bottom sheet on a phone | — |

Any Retry (E-4, E-8, E-10, E-11, E-13, E-16 and the plugins' E-25, E-28) behaves alike: the
failure block gives way to the loading row while the new attempt runs.

### E-16 — list, thread and the context-lost line

**List** (the `list` view, and the source of the desktop tab strip). While
`GET /api/conversations` has not answered, the list view draws `Loading` where its rows go; the
header, `plus` and the composer stay. If it fails, the list view draws `Failure` (the server's
`error`, else the locale's request-failed sentence) with **Retry**, which asks again. A list that
answered empty is the existing "No conversation yet." and nothing else: loading and empty never
show together. Open tabs and the thread do not depend on the list. A Retry never shows old rows
beside `Loading`.

**Thread.** A tab being adopted (`loaded` false, the stored transcript being read) draws
`Loading` in the thread area, not the empty-thread welcome. If `GET /api/conversations/:id` fails
with anything but 404/401/403, the thread draws `Failure` with **Retry**, which reads the
conversation again; the composer is usable only when the conversation could be read (a failed
read leaves it disabled, since a message sent now would be filed on a thread the user cannot
see). A 404 closes the tab. A reread that fails after the thread was shown (`reread`, a phone
waking up) changes nothing: no banner, no Failure.

**Context-lost line (B-22).** One line in the thread, directly above the first agent message the
turn wrote, when that message carries `contextLost`. `role="note"`, class `.adestia-thread__mark`,
the `rotate-ccw` icon, muted text and a hairline each side: a line of the thread, not a bubble; it
takes the skin's tokens only. Text: `en` "The engine no longer remembers the earlier messages." /
`fr` "Le moteur ne se souvient plus des messages précédents." It is stored with the message, so a
reload, another tab or another device draws it; it is not dismissable. After a live turn, the
stream's end rereads the conversation and the line appears then. Copilot and Codex conversations
never carry it. Several marks in one thread each draw their line; the `fr` text wraps onto two
lines in a narrow rail (the hairlines shrink, the text never truncates). If the SDK refuses a
missing session loudly (AD-28), the failed turn shows as the thread's `error` state with the
server's message and no line is drawn; a next turn that succeeds ends it, otherwise the rerun
carries the line.

**Words.** Loading: the shared `Loading` line, `en` "Loading…" / `fr` "Chargement…". Failure: the
server's `error`, else the locale's `request failed (%n)` sentence (`fr` "la requête a échoué
(%n)"); button **Retry** / `fr` **Réessayer**. While Retry runs, the Failure is replaced by
`Loading` and comes back if the new attempt fails too. The disabled composer is the blocked look
(greyed, send inert) with no extra text: the Failure above it is the explanation.

**Other cases.** 401/403 on the list or the thread (session expired, another owner's conversation
under OIDC): the shell's sign-in or denied handling applies and the chat adds no state of its
own; Failure and Retry are for network and 5xx failures only. Offline (the server not answering):
the banner E-32 is drawn at the top of the canvas body on desk; on a phone, where the rail is the
whole screen, the same banner is drawn above the rail's header (same component, same `status`
role). A list or thread fetch that fails meanwhile shows its Failure beneath it, and Retry works
once the server is back.

### E-16, E-17, E-18 — look

**Icons** (`docs/charte.md` § 2). Header: `list`, `plus`, `panel-right-open`; tab and list
archive: `archive`; every close or remove: `x`; attach and held bubble: `paperclip`; tool trace:
`chevron-right` / `chevron-down`; stop: `square`. Signature states use `pen-line`, `check`, `x`,
`clock`; the sheet origin uses `lock`, its tab link `external-link`. Send uses the skin's
`sendIcon` slot, or `arrow-up` by default. Icon-only controls take their accessible names and
tooltips through `t()`.

**Buttons and fields.** Every `adestia-ib` icon button, the tab tools, `adestia-connect__go`, the
signature actions and the three answers of E-17 are `.adestia-btn` (icon-only for the tools,
neutral for "Refuse" and "Just this once", accent for "Always", which is absent when the engine
offered no rule). The composer's textarea auto-grows and takes the field's border and focus ring.
Skins restyle these through tokens; a skin that restyles `.adestia-ib` keeps working because the
class stays on the icon buttons beside `.adestia-btn--icon`.

**Dialog.** E-18 uses `<Sheet>` (scrim `--scrim`, Escape, focus trap and return, bottom sheet
below `--breakpoint-mobile`): the signature ceremony iframe is its body, the origin (`lock` +
host) and "Open in a tab" its head. The close control is the sheet's. All `.adestia-sheet*` rules,
including the signature-specific `__frame`, `__hint`, origin and tab link, live in
`styles/components.css`; `chat.css` contains none.

**States as drawn.** The empty list says "No conversation yet." through `t()` in an
`<EmptyState>`; the empty thread keeps its blank; the working indicator is the skin's `busy` slot
or the shared spinner icon with the counters. The refused turn keeps its line under the message
that was refused, which stays in the thread: "Turn limit reached (N at a time) — try again in a
moment." in English and "Limite de tours atteinte (N à la fois) — réessayez dans un instant." in
French, N being the server's limit, for the Owner and the User alike; it stays when the
conversation is read again, and goes at the next send or when the user opens another
conversation. A turn that fails with no answer from the server keeps the error line the chat
draws for it, under the sent message, and keeps it after the reread as long as the refusal's line
stays; other HTTP refusals keep the server's text. The held bubble shows `paperclip` and the
names when the message is attachments only. The unread, running and idle dots carry a colour and
a shape. The upload error reads the server's sentence and the refused-files list as written, or
the translated `upload failed` when the answer has no readable sentence. E-17: the question card
keeps its three answers and the "No lasting rule" line, and takes `triangle-alert`. E-18:
pending, signed, denied, expired and open-in-a-tab each have their icon and their words. E-13: a
delegated conversation is read-only and has no composer (P-13 step 7), so a signature request in
its transcript is not drawn as a card and nothing replaces it: the ceremony belongs to the
calling agent's user.

**Strings.** Every visible string, `aria-label`, `title` and `alt` under `chat/` goes through
`t()`: "New conversation", "Open apps", "Working", `Remove <name>`, the context pill's title,
"tool call(s)" in the trace summary (plural by the locale's table, one key per form), "until",
"Open in a tab", "No conversation yet.". A skin's words are the charter's (`docs/charte.md`).

**Phone.** The header keeps one row (brand, model picker, context pill, three icon buttons); the
brand and the context count keep their width while the model picker yields first. At 390 and 360
px the model picker truncates with an ellipsis and a `title`; the context count stays fully
readable without pushing the buttons out. The conversation list is full width; every target is at
least 24 × 24 px (`docs/charte.md` § 5).

### E-16 — the copy box (B-copie-1, AD-copie-1)

The copy box is one element of the thread of E-16, and of any place `Bubble` and `Prose` draw an
agent's reply; it is drawn from a code block whose info string is `copy` and only there. It is not
a new screen, a state of the list or a new gesture.

**Anatomy.** A frame (`.adestia-copybox`) inside the reply: border `--border`, background
`--surface-sunken` (the sink of a code block, so it reads as set apart in light and dark and in
every skin), radius `--radius-sm`. The text sits in the page's reading font (`--font`, not
`--font-code`), `white-space: pre-wrap`, wrapping at the bubble's width, no horizontal scroll: an
email is read, not parsed. The button is at the top-right corner, overlaid on the first line's
right padding (the box reserves it), an icon-only `<Button icon="copy">` (`.adestia-btn--icon`),
44 px target on a phone (the composer's rule repeated for `.adestia-copybox .adestia-btn--icon`).
Spacing and radius come from tokens (`--space-1`, `--radius-sm`). The frame is listed in
`docs/charte.md` § 4 (Copy box). A skin restyles `.adestia-copybox` through tokens.

| State | Draws |
|---|---|
| streaming (reply still arriving) | frame and text, **no button** |
| ready | icon `copy`, accessible name and tooltip `t('Copy')` |
| copied | icon `check`, name `t('Copied')`, two seconds, then ready; `aria-live="polite"` announces it |
| failed | icon `x`, name `t('Copy failed')`, until the next press or three seconds; the text stays selectable |
| empty text (a `copy` block with nothing in it) | an empty frame without button |
| settled reply, fence never closed (turn interrupted, errored, or reloaded from history) | the text after the opening fence is the box, **with** its button: only a reply still streaming hides it, since a settled message cannot say whether the fence was closed |

`t()` keys, with their French value: `Copy` → « Copier », `Copied` → « Copié », `Copy failed` →
« Échec de la copie ». Accessible name and tooltip are the same string in each state.

Given a settled reply with a `copy` block, When the reader presses the icon, Then the clipboard
holds the block's text and the icon turns to `check` for two seconds. Given the copy is refused,
Then the icon turns to `x` and the text stays selectable. Given the reply is still streaming, Then
the box has no button. Given a settled reply whose `copy` fence was never closed, Then the text
after the opening fence is in the box and the button is there. Given two `copy` blocks in one
reply, When the reader presses the second icon, Then the clipboard holds the second block's text
only. Given a long word without spaces, Then the box wraps it and shows no horizontal scroll.
Given a block of three lines with a blank line between two of them, When the reader presses the
icon, Then the clipboard holds those exact characters, line breaks and blank line kept, with no
fence line, no final newline and no markup.

**Extreme content.** A long text (three pages): the frame grows with it, the button stays at the
top-right corner of the frame and scrolls with it. A word without spaces (a long URL) wraps
(`overflow-wrap: anywhere`). A one-line text: the frame is as tall as the button. Several `copy`
blocks in one reply: each has its own frame and button and copies its own text.

**Offline, roles.** The copy is local to the browser: no server call is made, and the offline
banner (E-32) changes nothing about it. Owner and User see the same box and the same button, also
in a conversation read under OIDC. E-13's delegated threads share `Bubble`, so a `copy` fence in a
delegated reply draws the same box (rendering shared, not a gesture of E-13). E-5 draws a `copy`
fence in a page as code. Colour is never the only signal: the copied and failed states change the
icon and the accessible name. No toast: the feedback is in the control.

**What is copied.** The code block's value, character for character (the fence and its closing
line are not part of it; neither is the final newline), as `text/plain`, with
`navigator.clipboard.writeText` where it exists; where it does not (an instance served over plain
`http` on a LAN has no secure context), a hidden textarea selected and `document.execCommand('copy')`;
if both fail, the failed state. Mockup: `docs/maquettes/copybox-e16.html` (a reworded email in a
box among two paragraphs, desk and phone, light and dark; four states drawn).

## Entities

Who acts: the **user** through a screen, the **agent** through its file tools and the shell tools
(`rename_conversation`, `new_id`, `find_pages`, `find_archived_conversations`,
`unarchive_conversation`, …), a **calling agent** through inbound MCP
(`instance/mcp.md`).

- **Conversation** — a chat thread of one user. Stored as one JSONL file per conversation under
  that user's hashed directory (`ConversationStore`). From E-16 the user creates it (first
  message, or `plus`), archives it and unarchives it (9a), nothing more; the agent renames it with
  `rename_conversation`, finds the user's archived ones with `find_archived_conversations` and
  unarchives one with `unarchive_conversation` (AD-desarchiver-2); a turn appends to it. The
  server also answers a rename (`PATCH /api/conversations/:id`) and a delete
  (`DELETE /api/conversations/:id`), which no screen reaches (`deleteConversation` in
  `chat/conversations.ts`); an archived conversation is not in the live list, and is listed by
  `GET /api/conversations?archived=only` (AD-desarchiver-1). It carries the engine session
  it resumes (`session` line). It belongs to exactly one user: the workspace is shared,
  conversations are not.
- **Context-lost mark** — not an entity: one optional boolean `contextLost` on the **first**
  agent message the turn writes (the turn writes one per part), when the turn ran on a fresh
  engine session while the conversation carried an earlier one. Written by the server at the end
  of that turn (AD-28); read by E-16 to draw the line. Absent everywhere else.
- **Message / turn** — a message is one line of a conversation, `role` `user` or `agent`. A turn
  is one engine run started by a user message; it writes one agent message per part it said
  (`recordOutcome`), the last carrying `stopped`, `error`, `usage`. A message posted while a turn
  runs is filed at once with `after: <turn id>` and read back after that turn's answer
  (`inTurnOrder`). Turns started by the clock or a callback wake run in no conversation and write
  nothing to one.
- **Attachment** — a file a user drops in the composer or on a page. Stored outside the workspace
  in that user's inbox box (`AttachmentInbox`), one folder per upload batch; the message keeps
  only the text the user typed, and the agent is told the paths in the prompt frame
  (`frameAttachments`). The agent reads it and may file a copy into the pages; the inbox copy is
  swept after `attachments.ttlMs`.

### Files on disk

| Path (`D` = `dataDir`) | Format | Writer | Written when |
|---|---|---|---|
| `D/conversations/<userhash>/<uuid>.jsonl` | JSONL, append-only. Lines: `{"type":"meta","id","title","updatedAt"}` at creation and on rename; `{"type":"meta","id","archived":bool}` on (un)archive; `{"type":"session","sessionId","at"}`; `{"type":"message","id","role":"user"\|"agent","text","at",…}` with optional `tools:[{name,target?,ok?}]`, `signatures:[{id,kind:"consent"\|"grant",url,expiresAt?}]`, `stopped`, `error`, `usage:{contextTokens?,outputTokens?}`, `turn`, `after`, `contextLost:true`. Later meta lines win field by field. After `compact`: one meta line (with `updatedAt` of the last message, `archived`, `sessionId` if any), one session line without `at`, then messages in reading order | `ConversationStore` (chat routes, turns, `rename_conversation`, `unarchive_conversation`) | each message, turn end, rename, archive; rewritten whole by `compact` at the end of a turn that called `rename_conversation`; removed by delete |
| `D/inbox/<userhash>/<batch uuid>/<safe name>` | the uploaded bytes; the name goes through `safeName` | `AttachmentInbox.store` | upload; the agent reads it (the box is declared as a root) |
| `D/inbox/<userhash>/owner.txt` | two lines: display name (or id), then user id | `AttachmentInbox.store` | every upload batch that stored a file |
| (sweep) | a batch older than `attachments.ttlMs` (default 24 h, `0` never) by its own mtime is deleted; top-level folders not named like a box are deleted whole when old; an empty box and its `owner.txt` stay | `AttachmentInbox.sweep` | at each upload, before storing |

Conversations are per user: the hashed directory is the only partition, applied by every chat
route through `identityOf`; attachments are partitioned the same way. `ConversationStore.read`
skips a line that does not parse (a crash mid-append). Conversation appends, inbox files and
`owner.txt` are not atomic writes; `compact` writes a temporary file and renames it. The data as a
whole, the rights and the robustness rules are in `socle/donnees.md`.

## Chat experience

The chat holds the bar of the PWA it descends from, and exceeds it.

**The bar.**

- **Bubbles.** User right on accent, agent left on a bordered surface, all colours through design
  tokens; sanitised markdown (agent side only); code and table overflow handling; dotted
  ephemeral bubbles; a centred error bubble.
- **Tool trace.** Grouped under the part of the turn it belongs to: name and a short target (at
  most 78 characters, never the full input), opt-in per instance. A turn is not one answer: an
  agent that speaks, goes back to its tools and speaks again said two things, and the conversation
  draws and stores two. A tool called after a word opens the next message, so a trace always
  hangs above the answer it produced.
- **Activity.** A busy indicator with a skin hook, up for as long as the turn runs, under whatever
  has been said so far rather than instead of it, so an agent still working behind its first
  answer never looks finished; a pulsing status dot; a single send/stop button; message queueing
  during a turn; turn adoption after reload. Queueing and adoption are server-owned (the turn
  desk, `server/src/turns.ts`): a turn runs detached from its HTTP request and an SSE response is
  a subscriber, so a closed tab kills a subscription, never a turn. A message posted mid-turn is
  answered `202 held`, written into the conversation on acceptance, and dispatched as one merged
  turn when the running one settles. `GET /api/turn/attach` replays the running turn's coalesced
  event log then follows live, through the same reducer, so an adopted turn is indistinguishable
  from one never left. The engine session a conversation resumes is the conversation's: the desk
  reads it from the conversation's file when it dispatches the turn, and a session the browser
  names is ignored. A stream that ends before its turn's result is never filed as the turn: the
  shell reads the conversation back from the store, which holds whatever finished, and the
  fragment stands with its error only when the store cannot be reached either. A queue is not
  re-dispatched across a server restart: the texts are already in the conversation, and a reboot
  firing old prompts unprompted would be worse than the gap.
- **Tabs.** Parallel conversations as a browser-like tab strip on desktop, each tab with its own
  state (conversation, live turn, held bubbles, context weight), so a running turn's dots and
  tool trace belong to one tab. A status dot carries one vocabulary everywhere (`dotFor`):
  waiting on a person > working > finished-unread > idle. Closing a tab never touches the
  conversation (the list keeps it; archiving is the other, separate exit); the strip is persisted
  like a browser's (order, membership, active tab) and restored on refresh, tabs re-attaching to
  their running turns via the desk. Drag to reorder. On a phone there is no strip: the
  conversation list is the navigation and wears the same dots (client sessions where this browser
  watches, the list's server-computed `turn` field and stored read-marks for everything else), and
  a reload reopens only the last active conversation.
- **Composer.** Attachments (picker, paste, drag and drop; thumbnails before and after sending),
  ephemeral mode, Enter and Shift+Enter, the mobile fold under "+". The model selector is in the
  chat header where the brand is, since which engine answers belongs to the conversation; the
  composer keeps its width for the field.
- **Split view.** Chat rail | gutter | canvas, user-resizable and persisted.
- **Mobile and PWA.** A responsive breakpoint; the two panes folded onto a track two screens wide
  that is dragged under the finger (touch only, direction locked after 8 px and then claimed with
  `preventDefault`, committed past 28% of the screen and snapped back below it, refused inside a
  field or anything scrollable sideways), announced by an edge handle (6 px of the pane you cannot
  see, one at a time) and a button in its own right: the gesture is advertised, has a visible
  fallback, and is never the only route to a screen. Installable PWA, skin-merged manifest (N
  instances, N discernible installs), service worker with a network-first shell (opens offline,
  never serves stale JS).

**Beyond it.**

1. True token streaming into a live bubble.
2. Rich transcript replay: tool trace, attachment thumbnails and interruption markers survive a
   reload.
3. Interruptions materialised in the conversation (the `stopped` flag).
4. Concurrent conversations instead of a refuse-and-retry single one.
5. Incremental conversation rendering (no full re-render on resync; virtualised long transcripts)
   and per-message actions (copy, re-ask).
6. Split-view drag on Pointer Events, with keyboard access and double-click reset.
7. Live cost on the busy bubble (capability-gated): while the agent works, the busy bubble shows
   the climbing token count fed by `liveTurnUsage` deltas; drivers that cannot feed it fall back
   to the plain busy indicator.

**Screen context.** On a desktop the canvas sits beside the chat, so "this" in a sentence usually
means the page in front of the reader. Each message carries `view: {route, title}`, and the server
prefixes the prompt with one line naming it: the route and its breadcrumb only, never what the
page renders, since a page shows content the agent did not write and pouring it in would strip
the "untrusted" label the attachment framing keeps. It is a hint and says so: the question comes
first. Nothing is sent from the landing canvas or from a folded shell showing the chat. The note
is applied server-side, so the conversation stores the prompt as typed and a reload replays what
the person wrote, never the framing.

**Skins.** The theme contract holds: a skin is a declaration of tokens, never a structural rule
scoped by agent, enforced by a build lint; skin hooks are narrow (brand, crest, busy node, home).
