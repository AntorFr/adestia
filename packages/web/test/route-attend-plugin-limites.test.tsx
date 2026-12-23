// @vitest-environment jsdom
/** Edges of the held redirect: a `ready()` that rejects, and a plugin without one. */

import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { useRoute } from '../src/app/useRoute.js'
import type { IndexEntry } from '../src/app/sections.js'
import type { LoadedPlugin } from '../src/plugins/loader.js'

const component = (() => null) as never
const pages = [{ path: 'voyage/note.md', fields: {} }] as unknown as IndexEntry[]
const settings = { voyage: { revision: 'r1', app: 'voyages', page: 'note.md' } }

const plugin = (ready?: () => Promise<unknown>): LoadedPlugin =>
  ({
    id: 'voyages',
    kind: 'app',
    base: '/plugins/voyages/',
    absorbs: ['voyages'],
    view: { component, route: '/voyages', routeFor: () => undefined, ...(ready ? { ready } : {}) },
  }) as LoadedPlugin

function open(loaded: LoadedPlugin[]) {
  location.hash = '#/section/voyage'
  return renderHook(() =>
    useRoute({ loaded, pages, folders: ['voyage'], folderSettings: settings, onChange: () => {} }),
  )
}

afterEach(() => {
  cleanup()
  location.hash = ''
})

describe('the held redirect edges', () => {
  it('a ready() that rejects still lets the chosen page apply', async () => {
    let fail!: () => void
    const listing = new Promise<void>((_, reject) => {
      fail = () => reject(new Error('listing down'))
    })
    const hook = open([plugin(() => listing)])
    expect(location.hash).toBe('#/section/voyage')
    await act(async () => {
      fail()
      await listing.catch(() => {})
    })
    await waitFor(() => expect(hook.result.current.route).toBe('/page/voyage/note'))
  })

  it('a ready() that throws synchronously still lets the chosen page apply', async () => {
    const hook = open([
      plugin(() => {
        throw new Error('boom')
      }),
    ])
    await waitFor(() => expect(hook.result.current.route).toBe('/page/voyage/note'))
  })

  it('a plugin without ready() redirects at once, as before', async () => {
    const hook = open([plugin()])
    await waitFor(() => expect(hook.result.current.route).toBe('/page/voyage/note'))
  })
})
