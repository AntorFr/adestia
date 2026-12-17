// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { CollectionShell } from '../src/app/Collection.js'
import type { IndexEntry } from '../src/app/sections.js'
import { SyntheseLayout } from '../src/app/Synthese.js'
import { forgetViews } from '../src/app/synthese.js'

// On a phone there is no hover: the editable controls are drawn from the start (E-synthese-1).
const P = 'project-management'
const e = (path: string, title: string, fields: Record<string, unknown>): IndexEntry => ({ path, title, fields })
const ENTRIES = [
  e('p/a.md', 'Alpha', { type: P, phase: 'A', budget: 100 }),
  e('p/b.md', 'Bravo', { type: P, phase: 'Livraison', budget: 200 }),
]
const COLUMNS = ['phase | Phase | list: A, Recette | edit', 'budget | Budget | number | edit', 'note | Note | text']
const PAGE = (name: string) => `---\ntype: ${P}\nphase: A\nbudget: 100\n---\n\n# ${name}\n`

interface Call { url: string; method: string; body?: { markdown: string; revision?: string } }
function server(put = 200) {
  const calls: Call[] = []
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({ url, method, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) })
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
    if (method === 'GET') return reply(200, { markdown: PAGE(url.includes('a.md') ? 'Alpha' : 'Bravo'), revision: 'r1', editable: true })
    return reply(put, put >= 400 ? { error: 'x' } : { revision: 'r2' })
  }) as unknown as typeof fetch
  return { calls, fetchImpl }
}
const puts = (calls: Call[]) => calls.filter((c) => c.method === 'PUT')

function draw(s: ReturnType<typeof server>, over: { offline?: boolean; folders?: string[] } = {}) {
  return render(
    <CollectionShell.Provider
      value={{
        entries: ENTRIES, t: (k) => k, indexed: true, fetchImpl: s.fetchImpl, offline: over.offline ?? false,
        writableFolders: over.folders ?? ['p'], refreshIndex: async () => {},
      }}
    >
      <SyntheseLayout path="p/synthese.md" fields={{ type: 'project-summary', columns: COLUMNS }} title="P" markdown="" revision="r" openPage={() => {}}>
        {null}
      </SyntheseLayout>
    </CollectionShell.Provider>,
  )
}
const row = (name: string) => screen.getByRole('link', { name }).closest('tr')!

const width = window.innerWidth
beforeEach(() => { forgetViews(); window.innerWidth = 390 })
afterEach(() => { cleanup(); window.innerWidth = width })

describe('summary cells on a phone', () => {
  it('draws the input and the list of editable columns at once, none for a plain column', () => {
    draw(server())
    const r = within(row('Alpha'))
    expect((r.getByRole('textbox', { name: 'Budget' }) as HTMLInputElement).value).toBe('100')
    expect((r.getByRole('combobox', { name: 'Phase' }) as HTMLSelectElement).value).toBe('A')
    expect(r.queryByRole('textbox', { name: 'Note' })).toBeNull()
    expect(r.queryAllByRole('button')).toHaveLength(0)
  })

  it('a value outside the list shows an empty selection', () => {
    draw(server())
    expect((within(row('Bravo')).getByRole('combobox', { name: 'Phase' }) as HTMLSelectElement).value).toBe('')
  })

  it('phase → Recette then budget 12000 write that page only', async () => {
    const s = server()
    draw(s)
    const r = within(row('Alpha'))
    fireEvent.change(r.getByRole('combobox', { name: 'Phase' }), { target: { value: 'Recette' } })
    await waitFor(() => expect(puts(s.calls)).toHaveLength(1))
    await waitFor(() => expect((r.getByRole('combobox', { name: 'Phase' }) as HTMLSelectElement).value).toBe('Recette'))
    const input = r.getByRole('textbox', { name: 'Budget' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '12000' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(puts(s.calls)).toHaveLength(2))
    expect(puts(s.calls).every((c) => c.url.includes('p/a.md') && c.body?.revision === 'r1')).toBe(true)
    expect(puts(s.calls)[0]!.body!.markdown).toMatch(/phase: Recette/)
    expect(puts(s.calls)[1]!.body!.markdown).toMatch(/budget: 12000/)
    await waitFor(() => expect((r.getByRole('textbox', { name: 'Budget' }) as HTMLInputElement).value).toBe('12000'))
  })

  it('a budget « douze » is refused under the cell with no request', async () => {
    const s = server()
    draw(s)
    const input = within(row('Alpha')).getByRole('textbox', { name: 'Budget' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'douze' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(within(row('Alpha')).getByRole('alert').textContent).toMatch(/Not a number/))
    expect(s.calls).toEqual([])
  })

  it('a revision conflict says so and the old value comes back in the control', async () => {
    const s = server(409)
    draw(s)
    const input = within(row('Alpha')).getByRole('textbox', { name: 'Budget' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '7' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(within(row('Alpha')).getByRole('alert').textContent).toMatch(/This page changed/))
    expect((within(row('Alpha')).getByRole('textbox', { name: 'Budget' }) as HTMLInputElement).value).toBe('100')
  })

  it('a refused write says so', async () => {
    const s = server(403)
    draw(s)
    const input = within(row('Alpha')).getByRole('textbox', { name: 'Budget' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '7' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(within(row('Alpha')).getByRole('alert').textContent).toMatch(/Write refused/))
    expect((within(row('Alpha')).getByRole('textbox', { name: 'Budget' }) as HTMLInputElement).value).toBe('100')
  })

  it('merely focusing and leaving writes nothing', async () => {
    const s = server()
    draw(s)
    const input = within(row('Alpha')).getByRole('textbox', { name: 'Budget' })
    fireEvent.focus(input)
    fireEvent.blur(input)
    await new Promise((r) => setTimeout(r, 30))
    expect(s.calls).toEqual([])
  })

  it('offline and non-writable folder: no control at all, values stay', () => {
    draw(server(), { offline: true })
    expect(within(row('Alpha')).queryAllByRole('textbox')).toHaveLength(0)
    expect(within(row('Alpha')).queryAllByRole('combobox')).toHaveLength(0)
    expect(within(row('Alpha')).getByText('100')).toBeTruthy()
    cleanup()
    draw(server(), { folders: [] })
    expect(within(row('Alpha')).queryAllByRole('textbox')).toHaveLength(0)
    expect(within(row('Alpha')).queryAllByRole('combobox')).toHaveLength(0)
  })
})
