// @vitest-environment jsdom
/**
 * Task `adestia-nouvelle-page-entree` (B-nouvelle-page-1, P-21 step 4b, E-36, E-38): « New page » in the + of a
 * writable folder. Expectations come from the exit criterion, in en and fr.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CreateEntry } from '../src/app/CreateEntry.js'
import { creationsFor } from '../src/app/creations.js'
import { translator } from '../src/app/i18n.js'
import { CORE_TEMPLATES } from '../src/app/templates.js'

afterEach(cleanup)

const labels = (place: Parameters<typeof creationsFor>[0], writable: string[]) =>
  creationsFor(place, writable).map((c) => c.label)

describe('E-38: where « New page » is offered', () => {
  it('is in a writable folder', () => {
    expect(labels({ at: 'folder', folder: 'Notes' }, ['Notes'])).toContain('New page')
  })
  it('is never on the home, root writable or not', () => {
    expect(labels({ at: 'home' }, [''])).toEqual(['New folder'])
    expect(labels({ at: 'home' }, ['', 'Notes'])).toEqual(['New folder'])
  })
  it('is absent from a folder that is not writable, even when others are', () => {
    expect(labels({ at: 'folder', folder: 'Lore' }, ['', 'Notes'])).toEqual([])
    expect(labels({ at: 'folder', folder: 'Lore' }, [])).toEqual([])
  })
  it('a writable sub-folder does not make its parent offer it', () => {
    expect(labels({ at: 'folder', folder: 'Notes' }, ['Notes/sub'])).toEqual([])
  })
  it('a plugin template keeps its own rule: offered from a folder with nothing writable', () => {
    const p = [{ plugin: 'p', declaration: { id: 'x', label: 'X', line: 'l', action: { template: 'x' } } }]
    expect(creationsFor({ at: 'folder', folder: 'Lore' }, [], p).map((c) => c.label)).toEqual(['X'])
  })
  it('the core seed has no picture, no type and an empty body', () => {
    const seed = CORE_TEMPLATES.find((s) => s.id === 'core/page')!
    expect(seed.text).toContain('template:')
    expect(seed.text).not.toMatch(/image|type:/)
    expect(seed.text!.split('---').pop()!.trim()).toBe('')
  })
})

type Call = { url: string; method: string; body?: string }
function mount(opts: { locale?: 'en' | 'fr'; writable?: string[]; pages?: any[]; put?: () => Response; variant?: 'plus' | 'buttons'; folder?: string } = {}) {
  const calls: Call[] = []
  const fetchImpl = vi.fn(async (url: any, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({ url: String(url), method, ...(init?.body ? { body: String(init.body) } : {}) })
    return opts.put ? opts.put() : new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch
  const openPage = vi.fn()
  const locale = opts.locale ?? 'en'
  const folder = opts.folder ?? 'proj'
  render(
    <CreateEntry
      place={{ at: 'folder', folder }}
      writableFolders={opts.writable ?? [folder]}
      variant={opts.variant ?? 'plus'}
      fetchImpl={fetchImpl}
      onCreated={() => undefined}
      plugins={[]}
      pages={opts.pages ?? []}
      stores={[]}
      locale={locale}
      openPage={openPage}
      t={translator(locale)}
    />,
  )
  return { calls, openPage }
}
const puts = (calls: Call[]) => calls.filter((c) => c.method === 'PUT')

describe.each([
  ['en', 'New…', 'New page', 'Title', 'Create', 'Folder'],
  ['fr', 'Nouveau…', 'Nouvelle page', 'Titre', 'Créer', 'Dossier'],
] as const)('E-36 on core/page, %s', (locale, plus, entry, titleLabel, create, folderLabel) => {
  const start = async (over: Parameters<typeof mount>[0] = {}) => {
    const m = mount({ locale, ...over })
    fireEvent.click(screen.getByRole('button', { name: plus }))
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(entry) }))
    await screen.findByRole('radio', { name: new RegExp(entry) })
    return m
  }
  it('asks only for a title, writes <folder>/<slug>.md with a title, no type, no body, and opens it', async () => {
    const { calls, openPage } = await start({ folder: 'proj' })
    expect(screen.queryByLabelText(folderLabel)).toBeNull()
    expect(screen.getAllByRole('radio')).toHaveLength(1)
    fireEvent.change(screen.getByLabelText(titleLabel), { target: { value: 'Mon Idée' } })
    fireEvent.click(screen.getByRole('button', { name: create }))
    await waitFor(() => expect(openPage).toHaveBeenCalled())
    expect(openPage.mock.calls[0]![0]).toBe('proj/mon-idee.md')
    expect(calls.filter((c) => c.method === 'GET')).toEqual([])
    expect(puts(calls)).toHaveLength(1)
    const put = puts(calls)[0]!
    expect(put.url).toBe('/api/pages/proj/mon-idee.md')
    const text = JSON.parse(put.body!).markdown as string
    expect(text).toContain('title: Mon Idée')
    expect(text).not.toMatch(/type:|template:|image/)
    expect(text.split('---').pop()!.trim()).toBe('')
  })
  it('refuses a title already taken under the field, and writes nothing', async () => {
    const { calls, openPage } = await start({ pages: [{ path: 'proj/idee.md', title: 'x', fields: {} }] })
    fireEvent.change(screen.getByLabelText(titleLabel), { target: { value: 'Idée' } })
    fireEvent.click(screen.getByRole('button', { name: create }))
    await waitFor(() => expect(document.body.textContent).toMatch(locale === 'en' ? /already exists/ : /existe déjà/))
    expect(puts(calls)).toHaveLength(0)
    expect(openPage).not.toHaveBeenCalled()
  })
  it('an empty title writes nothing', async () => {
    const { calls } = await start()
    fireEvent.click(screen.getByRole('button', { name: create }))
    expect(puts(calls)).toHaveLength(0)
  })
})

describe('E-38: the empty-state buttons of a writable folder', () => {
  it('offer New page and write the page', async () => {
    const { calls, openPage } = mount({ variant: 'buttons' })
    fireEvent.click(await screen.findByRole('button', { name: /New page/ }))
    await screen.findByRole('radio', { name: /New page/ })
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Hello' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(openPage).toHaveBeenCalled())
    expect(openPage.mock.calls[0]![0]).toBe('proj/hello.md')
    expect(puts(calls)[0]!.url).toBe('/api/pages/proj/hello.md')
  })
})
