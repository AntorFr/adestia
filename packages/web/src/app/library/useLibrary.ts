/** The library's reads. `reload` is silent once something is held: a gesture must not blank the screen it came from. */

import { useCallback, useEffect, useRef, useState } from 'react'

import { FALLBACK_KEY, requestJson } from '../request.js'
import type { Read } from '../instructions/useInstructions.js'
import type { Elsewhere, Offer, Overview } from './model.js'

const LOADING: Read = { status: 'loading', error: undefined, httpStatus: undefined }
const READY: Read = { status: 'ready', error: undefined, httpStatus: undefined }

/** `GET /api/library`: what is declared and what is imported. */
export function useOverview(fetchImpl: typeof fetch, t: (key: string) => string, enabled = true) {
  const say = useRef(t)
  say.current = t
  const [data, setData] = useState<Overview | undefined>()
  const [read, setRead] = useState<Read>(LOADING)
  const latest = useRef(0)
  const held = useRef(false)

  const reload = useCallback(async () => {
    const mine = ++latest.current
    const result = await requestJson<Partial<Overview>>(fetchImpl, '/api/library', undefined, (key) =>
      say.current(key === FALLBACK_KEY ? 'Request failed (%n)' : key),
    )
    if (latest.current !== mine) return
    if (!result.ok) {
      setRead((current) =>
        current.status === 'ready' && held.current
          ? current
          : {
              status: 'failed',
              error: result.status === 0 ? say.current('The server is not responding') : result.error,
              httpStatus: result.status,
            },
      )
      return
    }
    held.current = true
    setData({
      catalogues: result.data.catalogues ?? [],
      imports: result.data.imports ?? [],
      checkedAt: result.data.checkedAt ?? null,
      unreachable: result.data.unreachable ?? 0,
    })
    setRead(READY)
  }, [fetchImpl])

  const retry = useCallback(() => {
    setRead(LOADING)
    void reload()
  }, [reload])

  useEffect(() => {
    if (!enabled) return
    // A first read shows the wait; a reopening refreshes what is held without blanking it.
    if (!held.current) setRead(LOADING)
    void reload()
  }, [enabled, reload])

  return { data, read, reload, retry }
}

/** What one catalogue's listing is: the wait, the components, or the reason it failed. */
export type Listing =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly offers: readonly Offer[]; readonly elsewhere: readonly Elsewhere[] }
  | { readonly status: 'failed'; readonly error: string; readonly httpStatus: number }

/**
 * `GET /api/library/catalogues/:id/components` for each catalogue, read together; a
 * catalogue that fails says so alone and the others are listed. `reload(id)` re-reads one
 * without blanking it (an import changes `imported` and `nameTaken`).
 */
export function useListings(fetchImpl: typeof fetch, t: (key: string) => string, ids: readonly string[], enabled: boolean) {
  const say = useRef(t)
  say.current = t
  const [listings, setListings] = useState<Readonly<Record<string, Listing>>>({})
  const key = ids.join('\0')

  const load = useCallback(
    async (id: string, silent: boolean) => {
      if (!silent) setListings((current) => ({ ...current, [id]: { status: 'loading' } }))
      const result = await requestJson<{ components?: readonly Offer[]; elsewhere?: readonly Elsewhere[] }>(
        fetchImpl,
        `/api/library/catalogues/${encodeURIComponent(id)}/components`,
        undefined,
        (word) => say.current(word === FALLBACK_KEY ? 'Request failed (%n)' : word),
      )
      setListings((current) => ({
        ...current,
        [id]: result.ok
          ? { status: 'ready', offers: result.data.components ?? [], elsewhere: result.data.elsewhere ?? [] }
          : {
              status: 'failed',
              error: result.status === 0 ? say.current('The server is not responding') : result.error,
              httpStatus: result.status,
            },
      }))
    },
    [fetchImpl],
  )

  useEffect(() => {
    if (!enabled) return
    for (const id of key === '' ? [] : key.split('\0')) void load(id, false)
  }, [enabled, key, load])

  return { listings, retry: (id: string) => void load(id, false), reload: (id: string) => void load(id, true) }
}

/** The look the owner asks for (`POST /api/library/check`): running, or failed until the next read. */
export type Look = 'idle' | 'running' | 'failed'

export function useLook(fetchImpl: typeof fetch, t: (key: string) => string, onDone: () => Promise<void> | void) {
  const say = useRef(t)
  say.current = t
  const [look, setLook] = useState<Look>('idle')
  const running = useRef(false)
  const run = useCallback(async () => {
    if (running.current) return
    running.current = true
    setLook('running')
    const result = await requestJson<unknown>(fetchImpl, '/api/library/check', { method: 'POST' }, (key) => say.current(key))
    // The list is read again either way: pills move only once the look is over.
    if (result.ok) await onDone()
    running.current = false
    setLook(result.ok ? 'idle' : 'failed')
  }, [fetchImpl, onDone])
  /** « La vérification a échoué. » lasts until the next read. */
  const settle = useCallback(() => setLook((current) => (current === 'failed' ? 'idle' : current)), [])
  return { look, run, settle }
}
