// @vitest-environment jsdom
/**
 * A folder of a plugin opens on the plugin's screen, whichever answer lands first.
 *
 * `routeFor` is synchronous and a plugin's listing is not: the page index can
 * answer before the plugin's list does. The redirect must then wait for the
 * plugin (`ready`) rather than settle on the folder's chosen page (AD-42).
 */

import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { useRoute } from '../src/app/useRoute.js'
import type { LoadedPlugin } from '../src/plugins/loader.js'
import type { IndexEntry } from '../src/app/sections.js'

const component = (() => null) as never

function voyages(listing: Promise<void>, answers: boolean): LoadedPlugin {
  const trips = new Map<string, string>()
  const ready = listing.then(() => {
    if (answers) trips.set('voyage', 'voyage/voyage.json')
  })
  return {
    id: 'voyages',
    kind: 'app',
    base: '/plugins/voyages/',
    absorbs: ['voyages'],
    view: {
      component,
      route: '/voyages',
      routeFor: (folder: string) => (trips.has(folder) ? '/voyages/voyage' : undefined),
      ready: () => ready,
    },
  } as LoadedPlugin
}

const pages = [{ path: 'voyage/note.md', fields: {} }] as unknown as IndexEntry[]
const settings = { voyage: { revision: 'r1', app: 'voyages', page: 'note.md' } }

function open(loaded: LoadedPlugin[]) {
  const seen: string[] = []
  const listen = () => seen.push(location.hash)
  window.addEventListener('hashchange', listen)
  location.hash = '#/section/voyage'
  const hook = renderHook(() =>
    useRoute({ loaded, pages, folders: ['voyage'], folderSettings: settings, onChange: () => {} }),
  )
  return { hook, seen, stop: () => window.removeEventListener('hashchange', listen) }
}

afterEach(() => {
  cleanup()
  location.hash = ''
})

describe('a plugin folder waits for its plugin', () => {
  it('opens the plugin screen when the list answers after the page index', async () => {
    let release!: () => void
    const listing = new Promise<void>((resolve) => {
      release = resolve
    })
    const { hook, seen, stop } = open([voyages(listing, true)])
    // The index has answered (pages are there); the plugin has not.
    expect(location.hash).toBe('#/section/voyage')
    await act(async () => {
      release()
      await listing
    })
    await waitFor(() => expect(hook.result.current.route).toBe('/voyages/voyage'))
    expect(location.hash).toBe('#/voyages/voyage')
    expect(seen.some((hash) => hash.includes('/page/'))).toBe(false)
    stop()
  })

  it('falls back to the chosen page when the list fails', async () => {
    let release!: () => void
    const listing = new Promise<void>((resolve) => {
      release = resolve
    })
    const { hook, stop } = open([voyages(listing, false)])
    expect(location.hash).toBe('#/section/voyage')
    await act(async () => {
      release()
      await listing
    })
    await waitFor(() => expect(hook.result.current.route).toBe('/page/voyage/note'))
    stop()
  })
})
