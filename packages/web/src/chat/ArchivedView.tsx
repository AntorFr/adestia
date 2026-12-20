/**
 * The archived conversations, in the list's own panel (E-16, B-desarchiver-1).
 *
 * Not remembered: the list unmounts this view when it closes, so opening the
 * list again shows the live one. Rows are not links — a thread is read once it
 * is back, which is what the button on each row does.
 */

import { useEffect, useRef, useState } from 'react'

import { BackButton } from '../app/BackButton.js'
import { Icon } from '../app/Icon.js'
import { requestRaw, jsonInit, FALLBACK_KEY } from '../app/request.js'
import { Button, EmptyState, Failure, Loading } from '../app/ui/index.js'

import { fetchArchivedConversations, type ConversationMeta } from './conversations.js'

type ViewState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly rows: readonly ConversationMeta[] }
  | { readonly status: 'failed'; readonly error: string }

export interface ArchivedViewProps {
  readonly fetchImpl: typeof fetch
  readonly locale?: string | undefined
  /** The way back; the live list is read again on the way. */
  readonly back: () => void
  /** Reads the live list again, so a conversation just unarchived is in it. */
  readonly refreshList: () => Promise<void>
  /** Changes when a turn ends: the agent may have brought one back. */
  readonly turnEnds: number
  readonly t: (key: string) => string
}

export function ArchivedView({ fetchImpl, locale, back, refreshList, turnEnds, t }: ArchivedViewProps) {
  const [state, setState] = useState<ViewState>({ status: 'loading' })
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set())
  const [problems, setProblems] = useState<ReadonlyMap<string, string>>(() => new Map())
  /** Only the latest read may speak. */
  const read = useRef(0)
  const alive = useRef(true)

  function load(): void {
    const mine = ++read.current
    void fetchArchivedConversations(fetchImpl, t).then((result) => {
      if (!alive.current || mine !== read.current) return
      if (result.ok) {
        setState({ status: 'ready', rows: result.data?.conversations ?? [] })
      } else {
        // A reread that fails after the rows were shown changes nothing.
        setState((now) => (now.status === 'ready' ? now : { status: 'failed', error: result.error }))
      }
    })
  }

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // The first read, and a read at every turn's end.
  useEffect(load, [turnEnds]) // eslint-disable-line react-hooks/exhaustive-deps

  function retry(): void {
    setState({ status: 'loading' })
    load()
  }

  function leave(): void {
    back()
    void refreshList()
  }

  async function unarchive(meta: ConversationMeta): Promise<void> {
    setPending((now) => new Set(now).add(meta.id))
    setProblems((now) => {
      const next = new Map(now)
      next.delete(meta.id)
      return next
    })
    const result = await requestRaw(
      fetchImpl,
      `/api/conversations/${encodeURIComponent(meta.id)}/archive`,
      jsonInit('POST', { archived: false }),
      t,
    )
    let problem: string | undefined
    let gone = false
    if (!result.ok) problem = result.error
    else if (result.response.ok) gone = true
    else if (result.response.status === 404) gone = true
    else {
      const body: unknown = await result.response.json().catch(() => undefined)
      const said = (body as { error?: unknown } | null | undefined)?.error
      problem =
        typeof said === 'string' && said !== ''
          ? said
          : t(FALLBACK_KEY).replace('%n', String(result.response.status))
    }
    if (!alive.current) return
    setPending((now) => {
      const next = new Set(now)
      next.delete(meta.id)
      return next
    })
    if (problem !== undefined) {
      const line = problem
      setProblems((now) => new Map(now).set(meta.id, line))
      return
    }
    if (gone) {
      setState((now) =>
        now.status === 'ready' ? { status: 'ready', rows: now.rows.filter((row) => row.id !== meta.id) } : now,
      )
      void refreshList()
    }
  }

  const format = (at: string): string => {
    const date = new Date(at)
    return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date)
  }

  return (
    <div
      className="adestia-conversations adestia-conversations--archived"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          leave()
        }
      }}
    >
      <div className="adestia-conversations__back">
        <BackButton label={t('Conversations')} onClick={leave} />
        <h2 className="adestia-conversations__view">{t('Archived conversations')}</h2>
      </div>
      {state.status === 'loading' && <Loading t={t} />}
      {state.status === 'failed' && <Failure message={state.error} onRetry={retry} t={t} />}
      {state.status === 'ready' && state.rows.length === 0 && (
        <EmptyState icon="archive" text={t('No archived conversation.')} />
      )}
      {state.status === 'ready' && state.rows.length > 0 && (
        <ul className="adestia-conversations__rows">
          {state.rows.map((meta) => {
            const problem = problems.get(meta.id)
            return (
              <li key={meta.id} className="adestia-conversations__arow">
                <span className="adestia-conversations__ar">
                  <span className="adestia-conversations__ar-title" title={meta.title}>{meta.title}</span>
                  <span className="adestia-conversations__ar-date">{format(meta.updatedAt)}</span>
                </span>
                <Button
                  small
                  icon="archive-restore"
                  aria-label={`${t('Unarchive')} — ${meta.title}`}
                  aria-disabled={pending.has(meta.id) ? true : undefined}
                  onClick={() => {
                    if (!pending.has(meta.id)) void unarchive(meta)
                  }}
                >
                  {t('Unarchive')}
                </Button>
                {problem !== undefined && (
                  <p className="adestia-field__error adestia-conversations__ar-error" role="alert">
                    <Icon name="circle-alert" />
                    {problem}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
