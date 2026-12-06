// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { CollectionShell } from '../src/app/Collection.js'
import type { IndexEntry } from '../src/app/sections.js'
import { SyntheseLayout } from '../src/app/Synthese.js'
import { forgetViews } from '../src/app/synthese.js'

const P = 'project-management'
const e = (path: string, title: string, fields: Record<string, unknown>): IndexEntry => ({ path, title, fields })
const ENTRIES = [
  e('p/a.md', 'Alpha', { type: P, phase: 'A', budget: 100 }),
  e('p/b.md', 'Bravo', { type: P, phase: 'A', budget: 200 }),
]
const COLUMNS = ['phase | Phase | list: A, Recette | edit', 'budget | Budget | number | edit', 'note | Note | text']
const PAGE = (name: string) => `---\ntype: ${P}\nphase: A\nbudget: 100\n---\n\n# ${name}\n`

interface Call { url: string; method: string; body?: { markdown: string; revision?: string } }
function server(over: { put?: number; get?: number; editable?: boolean } = {}) {
  const calls: Call[] = []
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({ url, method, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) })
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
    if (method === 'GET') {
      if (over.get) return reply(over.get, { error: 'no' })
      return reply(200, { markdown: PAGE(url.includes('a.md') ? 'Alpha' : 'Bravo'), revision: 'r1', editable: over.editable ?? true })
    }
    return reply(over.put ?? 200, over.put && over.put >= 400 ? { error: 'x' } : { revision: 'r2' })
  }) as unknown as typeof fetch
  return { calls, fetchImpl }
}
const puts = (calls: Call[]) => calls.filter((c) => c.method === 'PUT')

function draw(s: ReturnType<typeof server>, over: { offline?: boolean; folders?: string[]; columns?: string[] } = {}) {
  return render(
    <CollectionShell.Provider
      value={{
        entries: ENTRIES, t: (k) => k, indexed: true, fetchImpl: s.fetchImpl, offline: over.offline ?? false,
        writableFolders: over.folders ?? ['p'], refreshIndex: async () => {},
      }}
    >
      <SyntheseLayout path="p/synthese.md" fields={{ type: 'project-summary', columns: over.columns ?? COLUMNS }} title="P" markdown="" revision="r" openPage={() => {}}>
        {null}
      </SyntheseLayout>
    </CollectionShell.Provider>,
  )
}
const row = (name: string) => screen.getByRole('link', { name }).closest('tr')!
const open = (name: string, col: string) => fireEvent.click(within(row(name)).getByRole('button', { name: `${col}: Edit` }))

beforeEach(forgetViews)
afterEach(cleanup)

describe('editing a summary cell in place', () => {
  it('phase → Recette and budget → 12000 write both into that project\'s page only, with its revision', async () => {
    const s = server()
    draw(s)
    open('Alpha', 'Phase')
    fireEvent.change(screen.getByRole('combobox', { name: 'Phase' }), { target: { value: 'Recette' } })
    await waitFor(() => expect(puts(s.calls)).toHaveLength(1))
    await waitFor(() => expect(within(row('Alpha')).getByText('Recette')).toBeTruthy())
    open('Alpha', 'Budget')
    const input = screen.getByRole('textbox', { name: 'Budget' })
    fireEvent.change(input, { target: { value: '12000' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(puts(s.calls)).toHaveLength(2))
    expect(puts(s.calls).every((c) => c.url === '/api/pages/p/a.md')).toBe(true)
    expect(puts(s.calls)[0]!.body!.revision).toBe('r1')
    expect(puts(s.calls)[0]!.body!.markdown).toMatch(/phase: Recette/)
    expect(puts(s.calls)[1]!.body!.markdown).toMatch(/budget: 12000\n/)
    expect(s.calls.some((c) => c.url.includes('b.md'))).toBe(false)
    await waitFor(() => expect(within(row('Alpha')).getByText(/12.?000/)).toBeTruthy())
    expect(within(row('Bravo')).getByText('A')).toBeTruthy()
  })

  it('a comma decimal is written with a point', async () => {
    const s = server()
    draw(s)
    open('Bravo', 'Budget')
    const input = screen.getByRole('textbox', { name: 'Budget' })
    fireEvent.change(input, { target: { value: '12000,5' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(puts(s.calls)).toHaveLength(1))
    expect(puts(s.calls)[0]!.body!.markdown).toMatch(/budget: 12000\.5\n/)
  })

  it('a budget « douze » is refused in the cell, control kept, no request at all', async () => {
    const s = server()
    draw(s)
    open('Alpha', 'Budget')
    const input = screen.getByRole('textbox', { name: 'Budget' })
    fireEvent.change(input, { target: { value: 'douze' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.blur(input)
    await waitFor(() => expect(within(row('Alpha')).getByRole('alert').textContent).toMatch(/Not a number/))
    expect(screen.getByRole('textbox', { name: 'Budget' })).toBeTruthy()
    expect(s.calls).toEqual([])
  })

  it('Escape cancels without writing', () => {
    const s = server()
    draw(s)
    open('Alpha', 'Budget')
    const input = screen.getByRole('textbox', { name: 'Budget' })
    fireEvent.change(input, { target: { value: '5' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('textbox', { name: 'Budget' })).toBeNull()
    expect(s.calls).toEqual([])
  })

  it('an unchanged value writes nothing', async () => {
    const s = server()
    draw(s)
    open('Alpha', 'Budget')
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Budget' }), { key: 'Enter' })
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Budget' })).toBeNull())
    expect(s.calls).toEqual([])
  })

  it('a revision conflict keeps the old value and says so', async () => {
    const s = server({ put: 409 })
    draw(s)
    open('Alpha', 'Budget')
    const input = screen.getByRole('textbox', { name: 'Budget' })
    fireEvent.change(input, { target: { value: '7' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(within(row('Alpha')).getByRole('alert').textContent).toMatch(/This page changed/))
    expect(within(row('Alpha')).queryByText('7')).toBeNull()
    expect(within(row('Alpha')).getByText('100')).toBeTruthy()
  })

  it('a refused write says so and keeps the old value', async () => {
    const s = server({ put: 403 })
    draw(s)
    open('Alpha', 'Phase')
    fireEvent.change(screen.getByRole('combobox', { name: 'Phase' }), { target: { value: 'Recette' } })
    await waitFor(() => expect(within(row('Alpha')).getByRole('alert').textContent).toMatch(/Write refused/))
    expect(within(row('Alpha')).queryByText('Recette')).toBeNull()
  })

  it('a page the server says is not editable is not written', async () => {
    const s = server({ editable: false })
    draw(s)
    open('Alpha', 'Budget')
    const input = screen.getByRole('textbox', { name: 'Budget' })
    fireEvent.change(input, { target: { value: '7' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(within(row('Alpha')).getByRole('alert')).toBeTruthy())
    expect(puts(s.calls)).toEqual([])
  })

  it('a non-editable column offers no control', () => {
    draw(server())
    expect(within(row('Alpha')).queryByRole('button', { name: /Note/ })).toBeNull()
    expect(within(row('Alpha')).getAllByRole('button')).toHaveLength(2)
  })

  it('offline: no control at all, the values stay', () => {
    draw(server(), { offline: true })
    expect(within(row('Alpha')).queryAllByRole('button')).toHaveLength(0)
    expect(within(row('Alpha')).getByText('100')).toBeTruthy()
  })

  it('a page the user cannot write: read only', () => {
    draw(server(), { folders: [] })
    expect(within(row('Alpha')).queryAllByRole('button')).toHaveLength(0)
    cleanup()
    draw(server(), { folders: ['autre'] })
    expect(within(row('Bravo')).queryAllByRole('button')).toHaveLength(0)
  })

  it('a value outside the list opens on the list, empty selection', () => {
    const s = server()
    render(
      <CollectionShell.Provider value={{ entries: [e('p/c.md', 'Charlie', { type: P, phase: 'Livraison' })], t: (k) => k, indexed: true, fetchImpl: s.fetchImpl, writableFolders: ['p'] }}>
        <SyntheseLayout path="p/synthese.md" fields={{ columns: COLUMNS }} title="P" markdown="" revision="r" openPage={() => {}}>{null}</SyntheseLayout>
      </CollectionShell.Provider>,
    )
    open('Charlie', 'Phase')
    expect((screen.getByRole('combobox', { name: 'Phase' }) as HTMLSelectElement).value).toBe('')
    expect(s.calls).toEqual([])
  })
})
