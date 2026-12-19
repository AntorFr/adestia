/**
 * The chat's conversations: which are open as tabs, what each remembers, and
 * the pump that follows a turn to its end.
 *
 * Everything here used to sit inside the Chat component, above its markup.
 * It is one web of mutual calls — adoption is recursive by nature, a turn's
 * end looks for the next — written as plain functions in reading order, and
 * that is kept: the hook returns fresh functions on every render, exactly as
 * the component declared them, so nothing about closure lifetimes changed.
 */

import { useEffect, useReducer, useRef, useState } from 'react'

import {
  archiveConversation,
  createConversation,
  fetchConversation,
  fetchConversations,
  readConversation,
  titleFrom,
  type Conversation,
  type ConversationMeta,
  type StoredMessage,
} from './conversations.js'
import { jsonInit, requestRaw } from '../app/request.js'
import type { Message } from './Bubble.js'
import { toMessage } from './messages.js'
import type { PendingAttachment } from './Composer.js'
import {
  INITIAL_TURN,
  attachTurn,
  startTurn,
  type ScreenView,
  type TurnState,
} from './stream.js'
import {
  activateTab,
  closeTab,
  dotFor,
  isUnread,
  loadTabs,
  markRead,
  moveTab,
  openTab,
  saveTabs,
  type TabsState,
} from './tabs.js'

/**
 * A message sent while a turn was still running.
 *
 * The SERVER holds the real queue — each of these was POSTed at once, written
 * into the conversation on acceptance, and will leave as one merged turn when the
 * running one settles. What lives here is only the display: the bubbles shown
 * waiting, promoted to ordinary messages when their turn begins. A reload
 * loses this list and nothing else — the conversation already has the texts.
 */
interface HeldMessage {
  readonly text: string
  readonly attachments: readonly PendingAttachment[]
}

/**
 * A conversation as the store has it — everything it REMEMBERS.
 *
 * Held bubbles go: the server writes a held message into the conversation the moment
 * it accepts it, so the stored transcript already carries them as the
 * ordinary messages they became. Except while the turn they wait behind is
 * still running: its answer is not filed yet, so they would sit ABOVE it —
 * they stay held, below the live turn, until that answer lands.
 */
function fromStore(stored: Conversation): Partial<OpenConversation> {
  const answered = new Set(stored.messages.map((message) => message.turn))
  const waiting = (message: StoredMessage): boolean =>
    stored.turn !== undefined && message.after !== undefined && !answered.has(message.after)
  return {
    messages: stored.messages.filter((message) => !waiting(message)).map((message) => toMessage(message)),
    held: stored.messages.filter(waiting).map((message) => ({ text: message.text, attachments: [] })),
    contextTokens: stored.messages.at(-1)?.usage?.contextTokens ?? 0,
    loaded: true,
    title: stored.title,
  }
}

/**
 * The tab that is not a conversation yet.
 *
 * A fresh tab has nothing to address until its first message creates the
 * conversation; this sentinel is its name until then. It never reaches the server —
 * the moment a conversation exists the tab is renamed to its real id, in
 * place, so the tab keeps its position and its history of being "the one I
 * just opened".
 */
export const DRAFT = 'draft'

/**
 * Everything ONE open conversation carries while its tab lives.
 *
 * The chat used to hold exactly one of these, spread over half a dozen
 * useStates; tabs make it a value, keyed by conversation id. They live in
 * a REF with an explicit redraw, because the pump loops that write them
 * outlive any render's closure — the same reason the old code kept `turning`
 * and `held` in refs.
 */
export interface OpenConversation {
  readonly messages: readonly Message[]
  readonly live?: TurnState | undefined
  readonly held: readonly HeldMessage[]
  readonly contextTokens: number
  /** An answer landed while the reader was elsewhere. */
  readonly unread: boolean
  /** The stored transcript has been read into `messages`. */
  readonly loaded: boolean
  /** A pump is consuming this conversation's turn right now. */
  readonly turning: boolean
  /**
   * Stop was pressed on the turn running now, and the engine has not landed
   * yet. Drawn as a spent button: a press that leaves no trace is a press the
   * user repeats, and this one takes a moment to bite.
   */
  readonly stopping: boolean
  /**
   * The stored transcript could not be read (network, 5xx): the sentence to
   * show with Retry. Cleared by a Retry, which shows Loading meanwhile.
   */
  readonly failed?: string | undefined
  /** 401/403 on the read: the shell's own handling applies, the chat draws nothing. */
  readonly denied?: boolean | undefined
  readonly title?: string | undefined
}

const EMPTY_CONVERSATION: OpenConversation = {
  messages: [],
  held: [],
  contextTokens: 0,
  unread: false,
  loaded: false,
  turning: false,
  stopping: false,
}

export type ListState =
  | { readonly status: 'loading' | 'ready' | 'denied' }
  | { readonly status: 'failed'; readonly error: string }

/**
 * Nothing was filed for a refusal or a connection that failed before any answer.
 * A stopped turn is never one: the server filed it (its marker, and the message
 * that was held behind it), so the stored thread is taken as it is (AD-arret-3).
 */
function isErrorOnly(live: TurnState | undefined): boolean {
  return !!live?.error && !live.running && !live.stopped && live.parts.length === 0
}

export interface ConversationsOptions {
  readonly fetchImpl?: typeof fetch | undefined
  /** The shell's translator, for the one sentence this hook says itself. */
  readonly t: (key: string) => string
  /** A phone: the tab strip is a desktop surface, and a restore reopens one tab. */
  readonly narrow: boolean
  /** The chosen model, `''` for the CLI's own default. */
  readonly model: string
  /** The screen open beside the chat, when one is being watched. */
  readonly view?: ScreenView | undefined
}

/**
 * The user's half, as the conversation shows it: the text, and the attachment
 * names as data — the bubble draws the `paperclip` icon, as the held one does.
 */
export function stamped(id: string, text: string, attachments: readonly PendingAttachment[]): Message {
  return {
    id,
    role: 'user',
    text,
    ...(attachments.length > 0 ? { attachments: attachments.map((a) => a.name) } : {}),
  }
}

function turnOptions(
  { model, view }: Pick<ConversationsOptions, 'model' | 'view'>,
  text: string,
  attachments: readonly PendingAttachment[],
  id: string,
) {
  return {
    prompt: text,
    ...(model ? { model } : {}),
    conversationId: id,
    ...(attachments.length > 0 ? { attachments: attachments.map((a) => a.id) } : {}),
    ...(view ? { view } : {}),
  }
}

/**
 * What the conversations REMEMBER while the page lives: the tabs, what each open
 * conversation carries, the list, the answered questions. Every other piece
 * reads and writes these through the object this returns; none of them owns a
 * second copy.
 */
function useOpenConversations({ fetchImpl, narrow, t }: ConversationsOptions) {
  /**
   * Which conversations are open as tabs, their order, and the active one —
   * persisted like a browser's tab strip, so a refresh reopens what was open.
   */
  const [tabs, setTabs] = useState<TabsState>(() => loadTabs())
  /**
   * What each open conversation carries (see OpenConversation). A ref plus an explicit redraw
   * rather than a state map: the pump loops writing these outlive any
   * render's closure, and a stale map snapshot would drop their updates.
   */
  const openRef = useRef(new Map<string, OpenConversation>())
  const [, redraw] = useReducer((count: number) => count + 1, 0)
  /**
   * Questions already answered, by id.
   *
   * Kept HERE rather than cleared out of the turn state, and that is the whole
   * fix: the stream's generator carries its own accumulated state, so clearing
   * `live.ask` in the component lasted exactly until the next event re-yielded
   * it — the prompt vanished on click and came straight back, over and over,
   * until the turn ended (reported from the real interface, 2026-08-26).
   *
   * The answer is a fact the INTERFACE owns: the server was told, and no
   * event will ever say so. So the interface remembers it.
   */
  const [answered, setAnswered] = useState<ReadonlySet<string>>(() => new Set())
  const [conversations, setConversations] = useState<readonly ConversationMeta[]>([])
  /** The list's own read: rows are drawn only once it answered (AD-29). */
  const [listState, setListState] = useState<ListState>({ status: 'loading' })
  /** Only the latest read of the list may speak. */
  const listRead = useRef(0)
  const [listOpen, setListOpen] = useState(false)
  /** Counts the turns that ended, so a view of the list that is open can read again. */
  const [turnEnds, setTurnEnds] = useState(0)
  /** The tab everything composes into; DRAFT when none is open yet. */
  const activeId = tabs.active ?? DRAFT
  /** Mirror for the pump loops, which outlive any render's `tabs` closure. */
  const activeRef = useRef(activeId)

  useEffect(() => {
    void refreshConversations()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- plain function, stable per fetchImpl
  }, [fetchImpl])

  useEffect(() => {
    // Persisted like a browser's tab strip — order, membership, activation —
    // so a refresh reopens what was open. The ref keeps the pump loops honest
    // about which tab the reader is looking at.
    const next = tabs.active ?? DRAFT
    if (activeRef.current !== next && isErrorOnly(conversation(activeRef.current).live)) {
      patchConversation(activeRef.current, { live: undefined })
    }
    activeRef.current = next
    saveTabs(tabs)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helpers read the stable conversation ref
  }, [tabs])

  // Declared as FUNCTIONS, not useCallback: the machinery is a web of mutual
  // calls (adoption is recursive by nature — a turn's end looks for the next),
  // and hoisting lets the cycle be written in reading order.

  function conversation(id: string): OpenConversation {
    return openRef.current.get(id) ?? EMPTY_CONVERSATION
  }

  /**
   * Refetches the conversation list AND pushes fresh titles into the open tabs.
   *
   * The second half is the point: a tab renders `conversation(id).title` first,
   * a copy taken at adoption — so a title the AGENT changed mid-turn (its
   * `rename_conversation` tool) would stay masked by the stale copy for as
   * long as the tab lives. The list is the server's truth; the copies follow.
   */
  function refreshConversations(): Promise<void> {
    const mine = ++listRead.current
    return fetchConversations(fetchImpl, t).then((result) => {
      if (mine !== listRead.current) return
      if (!result.ok) {
        // A refresh that fails after the list was shown changes nothing; the
        // first read (or a Retry) is the one that says it failed.
        setListState((state) =>
          state.status === 'ready'
            ? state
            : result.status === 401 || result.status === 403
              ? { status: 'denied' }
              : { status: 'failed', error: result.error },
        )
        return
      }
      const fresh = result.data?.conversations ?? []
      setConversations(fresh)
      setListState({ status: 'ready' })
      for (const meta of fresh) {
        const open = openRef.current.get(meta.id)
        if (open && open.title !== meta.title) patchConversation(meta.id, { title: meta.title })
      }
    })
  }

  /** Retry of the list: Loading replaces the Failure, and rows never sit beside it. */
  function retryList(): void {
    setListState({ status: 'loading' })
    setConversations([])
    void refreshConversations()
  }

  function patchConversation(
    id: string,
    patch: Partial<OpenConversation> | ((current: OpenConversation) => Partial<OpenConversation>),
  ): void {
    const previous = conversation(id)
    const delta = typeof patch === 'function' ? patch(previous) : patch
    openRef.current.set(id, { ...previous, ...delta })
    redraw()
  }

  /** The draft tab becomes the conversation's tab — a rename, not a swap. */
  function rekeyConversation(from: string, to: string): void {
    const moving = openRef.current.get(from)
    if (!moving) return
    openRef.current.delete(from)
    openRef.current.set(to, moving)
    redraw()
  }

  /** Records that the reader has SEEN this conversation, for the unread dots. */
  function read(id: string): void {
    if (id === DRAFT) return
    markRead(id, new Date().toISOString())
    if (conversation(id).unread) patchConversation(id, { unread: false })
  }

  /**
   * Puts what the store holds in place of what a tab drew, for a tab whose
   * live view lost track of its turn.
   *
   * Not `adopt`, for two reasons. It is called from inside the pump, where
   * `adopt` declines because a pump is turning. And a store that does not
   * answer changes NOTHING here — false, and the tab keeps what it drew —
   * where `adopt` closes the tab: a phone waking from sleep may reach the
   * server a moment after it needs to, and that is no reason to lose the tab.
   */
  async function reread(id: string): Promise<boolean> {
    const record = await readConversation(id, fetchImpl)
    if (!record || !Array.isArray(record.messages)) return false
    patchConversation(id, fromStore(record))
    return true
  }

  /**
   * One dot vocabulary for the tab strip and the conversation list. What this
   * browser carries is the authority when it is watching the conversation; the
   * list's server-computed `turn` field answers for everything else, and the
   * stored read-marks answer "seen?" for conversations it carries nothing of.
   */
  function dotOf(id: string, meta?: ConversationMeta) {
    const s = openRef.current.get(id)
    return dotFor({
      waiting:
        (s?.live?.ask !== undefined && !answered.has(s.live.ask.id)) || meta?.turn === 'waiting',
      working: (s?.live?.running ?? false) || meta?.turn === 'running',
      unread: s?.unread || (meta ? isUnread(meta) : false),
    })
  }

  return {
    narrow,
    tabs,
    setTabs,
    conversations,
    setConversations,
    listState,
    retryList,
    listOpen,
    setListOpen,
    turnEnds,
    setTurnEnds,
    activeId,
    activeRef,
    /** What the visible conversation renders — everything below reads through this. */
    active: conversation(activeId),
    answered,
    setAnswered,
    conversation,
    refreshConversations,
    patchConversation,
    rekeyConversation,
    read,
    reread,
    dotOf,
  }
}

type Open = ReturnType<typeof useOpenConversations>

/** Reconcile a finished stream with the store without losing an unfiled refusal. */
async function settleTurn(open: Open, tabId: string, last: TurnState | undefined): Promise<void> {
  const { conversation, reread, patchConversation, activeRef, read } = open
  // A refused message is never filed by the server. Keep its optimistic
  // bubble too: rereading the transcript must not swallow what was refused.
  const errorOnly = isErrorOnly(last)
  const messages = conversation(tabId).messages
  const filed = tabId !== DRAFT && (await reread(tabId))
  patchConversation(tabId, {
    ...(errorOnly ? { messages } : {}),
    live: errorOnly
      // Leaving may have cleared this error while reread was in flight,
      // even if the reader has already come back. Do not revive it.
      ? tabId === activeRef.current && conversation(tabId).live === last ? last : undefined
      : filed || !last ? undefined : { ...last, running: false },
    stopping: false,
    // The dot that says "finished, and you have not seen it": only when
    // the answer landed in a tab the reader was not looking at.
    unread: tabId !== activeRef.current,
  })
  if (tabId === activeRef.current) read(tabId)
}

/**
 * Reads a conversation from the store into its slot. False when the tab must
 * not go on to attach: it closed (404, or a body that is no conversation), or
 * the read failed (the tab stays with its Failure and a Retry) or was denied
 * (401/403 belong to the shell).
 */
async function loadConversation(
  id: string,
  { fetchImpl, t }: Pick<ConversationsOptions, 'fetchImpl' | 't'>,
  { setTabs, patchConversation }: Pick<Open, 'setTabs' | 'patchConversation'>,
): Promise<boolean> {
  const result = await fetchConversation(id, fetchImpl, t)
  if (!result.ok) {
    if (result.status === 404) setTabs((state) => closeTab(state, id))
    else if (result.status === 401 || result.status === 403) patchConversation(id, { denied: true })
    else patchConversation(id, { failed: result.error })
    return false
  }
  const record = result.data
  // Answering with something that is not a conversation — an error body
  // has no transcript to replay — closes the tab as it always did.
  if (!record || !Array.isArray(record.messages)) {
    setTabs((state) => closeTab(state, id))
    return false
  }
  // Replayed FAITHFULLY: tool trace, interruptions and all. The stored
  // transcript is what the UI drew, so replaying it needs no second path.
  patchConversation(id, { ...fromStore(record), failed: undefined, denied: false })
  return true
}

/**
 * The turn: adopting a conversation from the store, sending into it, following
 * it to its end, stopping it. Writes what `useOpenConversations` keeps — through
 * its object, never a copy — and owns only the in-flight creation of a conversation.
 */
function useTurn({ fetchImpl, model, view, t }: ConversationsOptions, open: Open) {
  const {
    tabs,
    setTabs,
    setConversations,
    activeRef,
    conversation,
    refreshConversations,
    setTurnEnds,
    patchConversation,
    rekeyConversation,
  } = open
  /** In-flight conversation creation, so two rapid sends share ONE conversation. */
  const load = (id: string) => loadConversation(id, { fetchImpl, t }, open)
  const creation = useRef<Promise<string | undefined> | undefined>(undefined)
  /** The last message sent into an idle tab: its conversation id once its POST has left. */
  const leaving = useRef<Promise<string | undefined> | undefined>(undefined)

  /**
   * Loads a conversation from the store if needed, then re-attaches to its
   * running turn if the desk has one — a reload, a phone that slept, a tab
   * restored at mount. A tab pointing at a conversation that no longer
   * answers closes itself rather than sitting there blank.
   */
  async function adopt(id: string): Promise<void> {
    const current = conversation(id)
    // A pump already consumes this conversation: attaching a second stream
    // would apply every event twice.
    if (current.turning) return
    if (!current.loaded && !(await load(id))) return
    const running = await attachTurn(id, fetchImpl ?? fetch)
    if (running) {
      patchConversation(id, { live: INITIAL_TURN })
      void pump(id, running)
    }
  }

  useEffect(() => {
    // Restore what the last visit left open: every tab on a desktop, only
    // the last active one on a phone — the tab strip is a desktop surface,
    // and a phone reopening everything would pay N fetches for one screen.
    const restore = (open.narrow ? [tabs.active] : tabs.open).filter(
      (id): id is string => typeof id === 'string' && id !== DRAFT,
    )
    for (const id of restore) void adopt(id)
    // Run once, with the state the page loaded with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /**
   * A conversation is created on the first message rather than on arrival: an
   * instance nobody has spoken to should not accumulate empty conversations. The
   * creation is SHARED — a second send arriving before the first answer must
   * join the same conversation, not open its own. The draft tab is renamed
   * to the new id IN PLACE: same position, same activation, what it carries —
   * user bubble included — moving with it.
   */
  async function ensureConversation(tabId: string, title: string): Promise<string | undefined> {
    if (tabId !== DRAFT) return tabId
    creation.current ??= createConversation(fetchImpl, title)
      .then((created) => {
        if (!created) return undefined
        setConversations((current) => [{ ...created, title }, ...current])
        rekeyConversation(DRAFT, created.id)
        patchConversation(created.id, { title, loaded: true })
        setTabs((state) =>
          state.open.includes(DRAFT)
            ? {
                open: state.open.map((id) => (id === DRAFT ? created.id : id)),
                ...(state.active !== undefined
                  ? { active: state.active === DRAFT ? created.id : state.active }
                  : {}),
              }
            : openTab(state, created.id),
        )
        return created.id
      })
      .finally(() => {
        creation.current = undefined
      })
    return creation.current
  }

  /**
   * Follows one turn to its end, reads the conversation back, then looks for the
   * next.
   *
   * The store is the truth about how a turn ended: the desk writes the
   * outcome BEFORE it announces the end, whoever was watching. So whether the
   * stream closed on its result or died under a sleeping phone, the same
   * thing happens next — the conversation is read back and what was drawn live is
   * replaced by what was filed. This used to refile the live parts as
   * messages itself, a second copy of the server's own rule that drifted
   * from it; only when the store cannot be reached does the fragment stand,
   * still, with the end it saw drawn on it, until the next read.
   *
   * The follow-up attach is the other half of the server's queue: when the
   * desk dispatches what was held as a merged turn, it is installed BEFORE
   * the old stream announces its end, so this attach finds it. A turn that
   * settles with nothing behind it answers 204 and the loop rests.
   */
  async function consume(tabId: string, states: AsyncGenerator<TurnState>): Promise<void> {
    let last: TurnState | undefined
    try {
      for await (const state of states) {
        last = state
        patchConversation(tabId, { live: state })
      }
    } catch (error) {
      // A fetch that REJECTS — network down, server gone — must land as the
      // error it is, not leave the dots pulsing forever.
      last = { ...(last ?? INITIAL_TURN), running: false, lost: true, error: (error as Error).message }
      patchConversation(tabId, { live: last })
    }

    await settleTurn(open, tabId, last)

    if (tabId === DRAFT) return
    const follow = await attachTurn(tabId, fetchImpl ?? fetch)
    if (follow) {
      // A stop applies to the turn it was pressed on. The message waiting
      // behind it is the next instruction, and stopping THAT one is another
      // press — so the button comes back.
      patchConversation(tabId, { live: INITIAL_TURN, stopping: false })
      return consume(tabId, follow)
    }
  }

  /** One consumer per tab — its `turning` is what `send` reads to hold back. */
  async function pump(tabId: string, states: AsyncGenerator<TurnState>): Promise<void> {
    patchConversation(tabId, { turning: true })
    try {
      await consume(tabId, states)
    } finally {
      patchConversation(tabId, { turning: false })
      // The turn may have changed what the LIST says — the agent renames its
      // own conversation now — and nothing else redraws it mid-turn.
      void refreshConversations()
      setTurnEnds((count) => count + 1)
    }
  }

  async function send(text: string, attachments: readonly PendingAttachment[] = []): Promise<void> {
    // Into the tab the reader is looking at, read at send time: tabs can
    // switch while a reply is being typed, and the words go where the eyes
    // were.
    const tabId = activeRef.current
    const current = conversation(tabId)

    // Sent DURING that tab's turn: the SERVER holds it — POSTed at once,
    // persisted on acceptance, dispatched as one merged turn when the
    // running one settles. What is kept here is only the waiting bubble.
    // `live.running` is what the Stop button reads, and it is up from the
    // moment the first message is typed — before its POST has left. A message
    // sent in that gap is held too, once the first one has gone.
    if (current.turning || current.live?.running) {
      const bubble = { text, attachments }
      patchConversation(tabId, { held: [...current.held, bubble] })
      const controller = new AbortController()
      // A draft has no conversation until the first message makes it: wait for that
      // message to have left, and take the id it was made with.
      const id = tabId === DRAFT ? await leaving.current : tabId
      if (!id) {
        patchConversation(tabId, { held: current.held })
        return
      }
      const start = await startTurn(
        { ...turnOptions({ model, view }, text, attachments, id), signal: controller.signal },
        fetchImpl,
      )
      if (start.kind === 'stream' && !conversation(id).turning) {
        // The running turn settled in the instant this left AND its consumer
        // has already finished (its follow-up attach answered 204): nobody is
        // left to adopt the fresh stream, and the bubble would wait for ever.
        // This message IS that turn now — follow it here.
        patchConversation(id, (previous) => ({
          held: previous.held.filter((entry) => entry !== bubble),
          live: INITIAL_TURN,
        }))
        void pump(id, start.states)
        return
      }
      if (start.kind === 'stream') {
        // The running turn settled in the instant this left, so the desk
        // answered with a fresh stream instead of holding. Drop this
        // duplicate subscription: the consumer's follow-up attach adopts the
        // same job, replay included.
        controller.abort()
        void start.states.return?.(undefined)
      }
      return
    }

    patchConversation(tabId, (previous) => ({
      messages: [
        ...previous.messages,
        stamped(`u${previous.messages.length}`, text, attachments),
      ],
      // The dots go up BEFORE the server is asked anything: between here and
      // the driver's first event stand a conversation write, the POST and a
      // CLI spawn — seconds, sometimes, during which a silent screen reads
      // as a swallowed message. The stream's first state replaces this one.
      live: INITIAL_TURN,
    }))

    // Named from the first message, at creation: a title set in a second
    // call is a title lost whenever that call is.
    let departed!: (id: string | undefined) => void
    leaving.current = new Promise((resolve) => {
      departed = resolve
    })
    const id = await ensureConversation(tabId, titleFrom(text))
    if (!id) {
      departed(undefined)
      // No id, no turn. The message stays drawn with the refusal under
      // it, and the next send tries the creation again. It used to leave
      // anyway — keyed by nothing, carrying the browser's own idea of the
      // engine session — as a turn nothing could read back, adopt or stop.
      patchConversation(tabId, {
        live: { ...INITIAL_TURN, running: false, error: t('The conversation could not be created.') },
      })
      return
    }
    const start = await startTurn(turnOptions({ model, view }, text, attachments, id), fetchImpl).finally(() =>
      departed(id),
    )

    if (start.kind === 'held') {
      // Another browser tab is running this conversation's turn: adopt it,
      // and this message rides the follow-up like any held one.
      if (!conversation(id).turning) {
        const running = await attachTurn(id, fetchImpl ?? fetch)
        if (running) {
          void pump(id, running)
          return
        }
      }
      patchConversation(id, { live: undefined })
      return
    }

    void pump(id, start.states)
  }

  return { adopt, send }
}

/**
 * What the reader does to the tabs: open, activate, close, archive, reorder, and
 * stop the turn of the one in front of them.
 * Each is a change to the tabs and the list; opening and activating also
 * adopt, which the turn piece hands in.
 */
function useTabActions(
  { fetchImpl }: ConversationsOptions,
  open: Open,
  adopt: (id: string) => Promise<void>,
) {
  const { setTabs, setConversations, setListOpen, activeRef, conversation, patchConversation, read } =
    open

  /** From the list: opening a conversation opens it AS a tab, active. */
  function openConversation(id: string): void {
    setTabs((state) => openTab(state, id))
    setListOpen(false)
    read(id)
    void adopt(id)
  }

  function activate(id: string): void {
    setTabs((state) => activateTab(state, id))
    read(id)
    if (!conversation(id).loaded && id !== DRAFT) void adopt(id)
  }

  /** Retry of a thread: Loading takes the Failure's place, then the read runs again. */
  function retry(id: string): void {
    patchConversation(id, { failed: undefined, denied: false })
    void adopt(id)
  }

  /**
   * Closes the TAB — never the conversation. The conversation stays in the list,
   * what it carries stays warm (a running pump keeps feeding it, and its dot
   * keeps meaning something if the tab is reopened).
   */
  function shut(id: string): void {
    setTabs((state) => closeTab(state, id))
  }

  /** Put away, not deleted — and its tab goes with it. */
  async function archive(id: string): Promise<void> {
    if (!(await archiveConversation(fetchImpl ?? fetch, id))) return
    setConversations((current) => current.filter((entry) => entry.id !== id))
    shut(id)
  }

  /**
   * Stops the ACTIVE tab's turn — the one whose square icon the user can see.
   *
   * Named by the CONVERSATION, the same address the re-attach uses. The
   * engine's session id, which this used to send, only comes back when the
   * turn is OVER: on a conversation's first turn the browser had none, the function
   * returned here, and the button posted nothing at all.
   *
   * A tab with no conversation yet has nothing running either — the conversation is
   * created before the turn is posted — so there is nothing to stop.
   */
  function stop(): void {
    const tabId = activeRef.current
    if (tabId === DRAFT) return
    patchConversation(tabId, { stopping: true })
    void requestRaw(fetchImpl ?? fetch, '/api/turn/stop', jsonInit('POST', { conversation: tabId }))
      .then((result) => result.ok && result.response.ok)
      .then((taken) => {
        // Refused or never sent: give the button back. A turn that settled
        // first clears this on its own, one line below in `consume`.
        if (!taken) patchConversation(tabId, { stopping: false })
      })
  }

  /** The plus icon of the strip and the header: a fresh tab, conversation-less
      until its first message names one. Only ever one draft — reopening it
      just activates it. */
  function newDraft(): void {
    setTabs((state) => openTab(state, DRAFT))
    setListOpen(false)
  }

  return {
    openConversation,
    activate,
    shut,
    archive,
    retry,
    newDraft,
    stop,
    moveTab: (from: number, to: number) => setTabs((state) => moveTab(state, from, to)),
  }
}

export function useConversations(options: ConversationsOptions) {
  const open = useOpenConversations(options)
  const { adopt, send } = useTurn(options, open)
  const actions = useTabActions(options, open, adopt)
  return {
    tabs: open.tabs,
    setTabs: open.setTabs,
    conversations: open.conversations,
    listState: open.listState,
    retryList: open.retryList,
    listOpen: open.listOpen,
    setListOpen: open.setListOpen,
    turnEnds: open.turnEnds,
    activeId: open.activeId,
    active: open.active,
    answered: open.answered,
    setAnswered: open.setAnswered,
    conversation: open.conversation,
    refreshConversations: open.refreshConversations,
    openConversation: actions.openConversation,
    activate: actions.activate,
    shut: actions.shut,
    archive: actions.archive,
    retry: actions.retry,
    dotOf: open.dotOf,
    newDraft: actions.newDraft,
    send,
    stop: actions.stop,
    moveTab: actions.moveTab,
  }
}
