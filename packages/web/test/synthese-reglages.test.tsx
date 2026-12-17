// @vitest-environment jsdom
/**
 * Task `adestia-synthese-projets-reglages` (E-synthese-2, B-synthese-3, AD-synthese-2), from its
 * exit criterion: the Table settings sheet writes `scope` and `columns` into the summary page,
 * refuses what cannot be written without a request, and the core template creates the page.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { parseColumns, readFrontmatter } from '@antorfr/adestia-content'

import { CollectionShell } from '../src/app/Collection.js'
import type { IndexEntry } from '../src/app/sections.js'
import { SyntheseLayout } from '../src/app/Synthese.js'
import { forgetViews } from '../src/app/synthese.js'
import { CORE_TEMPLATES, pageFrom, templateSources } from '../src/app/templates.js'

const P = 'project-management'
const e = (path: string, title: string, fields: Record<string, unknown>): IndexEntry => ({ path, title, fields })
const ENTRIES = [
  e('p/a.md', 'Alpha', { type: P, budget: 100 }),
  e('p/sub/c.md', 'Deep', { type: P }),
  e('q/z.md', 'Other', { type: P }),
]
const SUMMARY = (extra = '') => `---\ntype: project-summary\n${extra}---\n\nBody\n`

interface Call { url: string; method: string; body?: { markdown: string; revision?: string } }
function server(over: { page?: string; put?: number; editable?: boolean } = {}) {
  const calls: Call[] = []
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({ url, method, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) })
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
    if (method === 'GET') return reply(200, { markdown: over.page ?? SUMMARY(), revision: 'r1', editable: over.editable ?? true })
    return reply(over.put ?? 200, over.put && over.put >= 400 ? { error: 'x' } : { revision: 'r2' })
  }) as unknown as typeof fetch
  return { calls, fetchImpl }
}
const puts = (calls: Call[]) => calls.filter((c) => c.method === 'PUT')

function draw(s: ReturnType<typeof server>, over: { folders?: string[]; offline?: boolean; fields?: Record<string, unknown> } = {}) {
  return render(
    <CollectionShell.Provider
      value={{
        entries: ENTRIES, t: (k) => k, indexed: true, fetchImpl: s.fetchImpl, offline: over.offline ?? false,
        writableFolders: over.folders ?? ['p'], refreshIndex: async () => {},
      }}
    >
      <SyntheseLayout path="p/synthese.md" fields={{ type: 'project-summary', ...over.fields }} title="P" markdown="" revision="r" openPage={() => {}}>
        {null}
      </SyntheseLayout>
    </CollectionShell.Provider>,
  )
}
const openSheet = () => fireEvent.click(screen.getByRole('button', { name: 'Table settings' }))
const addRow = (field: string, name: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Add column' }))
  const fields = screen.getAllByRole('combobox', { name: 'Field' })
  const names = screen.getAllByRole('textbox', { name: 'Name' })
  fireEvent.change(fields[fields.length - 1]!, { target: { value: field } })
  fireEvent.change(names[names.length - 1]!, { target: { value: name } })
}
const lastType = (type: string) => {
  const types = screen.getAllByRole('combobox', { name: 'Type' })
  fireEvent.change(types[types.length - 1]!, { target: { value: type } })
}
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }))
const written = (call: Call) => readFrontmatter(call.body!.markdown).fields

beforeEach(forgetViews)
afterEach(cleanup)

describe('Table settings: where it is offered', () => {
  it('a writable folder offers the button', () => {
    draw(server())
    expect(screen.getByRole('button', { name: 'Table settings' })).toBeTruthy()
  })
  it('a page that is not writable has no button, and no request is made', () => {
    const s = server()
    draw(s, { folders: ['other'] })
    expect(screen.queryByRole('button', { name: 'Table settings' })).toBeNull()
    expect(s.calls).toEqual([])
  })
  it('no writable folder at all: no button', () => {
    draw(server(), { folders: [] })
    expect(screen.queryByRole('button', { name: 'Table settings' })).toBeNull()
  })
})

describe('Table settings: scope', () => {
  it('Whole depth then Whole space write scope: subtree then scope: space, and the table follows', async () => {
    const s = server()
    draw(s)
    expect(screen.queryByText('Deep')).toBeNull()
    openSheet()
    fireEvent.click(screen.getByRole('radio', { name: 'Whole depth' }))
    save()
    await waitFor(() => expect(puts(s.calls)).toHaveLength(1))
    expect(written(puts(s.calls)[0]!)['scope']).toBe('subtree')
    expect(puts(s.calls)[0]!.url).toBe('/api/pages/p/synthese.md')
    expect(puts(s.calls)[0]!.body!.revision).toBe('r1')
    await waitFor(() => expect(screen.getByText('Deep')).toBeTruthy())
    expect(screen.queryByText('Other')).toBeNull()

    openSheet()
    fireEvent.click(screen.getByRole('radio', { name: 'Whole space' }))
    save()
    await waitFor(() => expect(puts(s.calls)).toHaveLength(2))
    expect(written(puts(s.calls)[1]!)['scope']).toBe('space')
    await waitFor(() => expect(screen.getByText('Other')).toBeTruthy())
  })

  it('Cancel changes nothing: no request, the scope stays', () => {
    const s = server()
    draw(s)
    openSheet()
    fireEvent.click(screen.getByRole('radio', { name: 'Whole space' }))
    addRow('x', 'X')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(s.calls).toEqual([])
    expect(screen.queryByText('Other')).toBeNull()
    openSheet()
    expect(screen.getByRole('radio', { name: 'Direct children' }).getAttribute('aria-checked')).toBe('true')
  })
})

describe('Table settings: columns', () => {
  it('a number budget and a list phase, both editable, are written as two lines parseColumns reads back identically', async () => {
    const s = server({ page: SUMMARY('columns:\n  - "title | Project | text"\n') })
    draw(s, { fields: { columns: ['title | Project | text'] } })
    openSheet()
    addRow('budget', 'Budget')
    lastType('number')
    const switches = screen.getAllByRole('switch', { name: 'Editable' })
    fireEvent.click(switches[switches.length - 1]!)
    addRow('phase', 'Phase')
    lastType('list')
    const values = screen.getByRole('textbox', { name: 'Values' })
    for (const word of ['Étude', 'Réalisation', 'Recette']) {
      fireEvent.change(values, { target: { value: word } })
      fireEvent.keyDown(values, { key: 'Enter' })
    }
    const sw = screen.getAllByRole('switch', { name: 'Editable' })
    fireEvent.click(sw[sw.length - 1]!)
    save()
    await waitFor(() => expect(puts(s.calls)).toHaveLength(1))
    const lines = written(puts(s.calls)[0]!)['columns'] as string[]
    expect(lines).toEqual([
      'title | Project | text',
      'budget | Budget | number | edit',
      'phase | Phase | list: Étude, Réalisation, Recette | edit',
    ])
    const back = parseColumns(lines)
    expect(back.slice(1)).toEqual([
      { field: 'budget', name: 'Budget', type: 'number', editable: true },
      { field: 'phase', name: 'Phase', type: 'list', values: ['Étude', 'Réalisation', 'Recette'], editable: true },
    ])
  })

  it('rename, type change (list → number), move one step, remove, and make not editable: each is written and read back', async () => {
    const start = ['a | A | list: x, y | edit', 'b | B | text | edit', 'c | C | text', 'd | D | date']
    const s = server({ page: SUMMARY(`columns:\n${start.map((l) => `  - "${l}"`).join('\n')}\n`) })
    draw(s, { fields: { columns: start } })
    openSheet()
    // rename a → "Alpha col"
    fireEvent.change(screen.getAllByRole('textbox', { name: 'Name' })[0]!, { target: { value: 'Alpha col' } })
    // a: list → number
    fireEvent.change(screen.getAllByRole('combobox', { name: 'Type' })[0]!, { target: { value: 'number' } })
    // b not editable
    fireEvent.click(screen.getAllByRole('switch', { name: 'Editable' })[1]!)
    // move d up one step (above c)
    fireEvent.click(within(screen.getByRole('group', { name: 'D' })).getByRole('button', { name: 'Move up' }))
    // remove c
    fireEvent.click(within(screen.getByRole('group', { name: 'C' })).getByRole('button', { name: 'Remove column' }))
    save()
    await waitFor(() => expect(puts(s.calls)).toHaveLength(1))
    const lines = written(puts(s.calls)[0]!)['columns'] as string[]
    expect(lines).toEqual(['a | Alpha col | number | edit', 'b | B | text', 'd | D | date'])
    expect(parseColumns(lines).map((c) => ('field' in c ? c.field : '?'))).toEqual(['a', 'b', 'd'])
  })

  it('first row has no Move up, last has no Move down', () => {
    draw(server(), { fields: { columns: ['a | A | text', 'b | B | text'] } })
    openSheet()
    expect((within(screen.getByRole('group', { name: 'A' })).getByRole('button', { name: 'Move up' }) as HTMLButtonElement).disabled).toBe(true)
    expect((within(screen.getByRole('group', { name: 'B' })).getByRole('button', { name: 'Move down' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('a column line that does not read is kept as written', async () => {
    const odd = 'zz | Z | weird'
    const s = server({ page: SUMMARY(`columns:\n  - "a | A | text"\n  - "${odd}"\n`) })
    draw(s, { fields: { columns: ['a | A | text', odd] } })
    openSheet()
    fireEvent.change(screen.getAllByRole('textbox', { name: 'Name' })[0]!, { target: { value: 'AA' } })
    save()
    await waitFor(() => expect(puts(s.calls)).toHaveLength(1))
    expect(written(puts(s.calls)[0]!)['columns']).toEqual(['a | AA | text', odd])
  })
})

describe('Table settings: refusals, in the row, without a request', () => {
  const refuse = async (prepare: () => void, reason: RegExp) => {
    const s = server()
    draw(s, { fields: { columns: ['a | A | text'] } })
    openSheet()
    prepare()
    save()
    await waitFor(() => expect(reason.test(document.body.textContent ?? '')).toBe(true))
    expect(s.calls).toEqual([])
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
  }
  it('an empty field', () => refuse(() => addRow('', 'N'), /A field is needed/))
  it('an empty name', () => refuse(() => addRow('f', '  '), /A name is needed/))
  it('two columns on one field', () => refuse(() => addRow('a', 'Again'), /Two columns on one field/))
  it('a « | » in the name', () => refuse(() => addRow('f', 'a|b'), /cannot be used here/))
  it('a « | » in the field', () => refuse(() => addRow('f|g', 'N'), /cannot be used here/))
  it('a list without values', () => refuse(() => { addRow('f', 'F'); lastType('list') }, /Add at least one value/))
  it('a « | » typed as a value is refused by the token field and no token is made', () => {
    draw(server(), { fields: { columns: ['a | A | list: x'] } })
    openSheet()
    const values = screen.getByRole('textbox', { name: 'Values' })
    fireEvent.change(values, { target: { value: 'p|q' } })
    fireEvent.keyDown(values, { key: 'Enter' })
    expect(screen.queryByText('p|q')).toBeNull()
    expect(document.body.textContent).toMatch(/cannot be used here/)
  })
})

describe('Table settings: states', () => {
  it('a 409 says the page changed and offers Reload', async () => {
    const s = server({ put: 409 })
    draw(s)
    openSheet()
    fireEvent.click(screen.getByRole('radio', { name: 'Whole space' }))
    save()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/This page changed/))
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
    expect(screen.queryByText('Other')).toBeNull()
  })
  it('a 403 says Write refused and the table does not follow', async () => {
    const s = server({ put: 403 })
    draw(s)
    openSheet()
    fireEvent.click(screen.getByRole('radio', { name: 'Whole space' }))
    save()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Write refused/))
    expect(screen.queryByText('Other')).toBeNull()
  })
  it('offline: Save is disabled, the sheet says so, nothing is sent', () => {
    const s = server()
    draw(s, { offline: true })
    openSheet()
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    expect(document.body.textContent).toMatch(/You are offline/)
    expect(s.calls).toEqual([])
  })
  it('a page the server says is not editable is refused, no PUT', async () => {
    const s = server({ editable: false })
    draw(s)
    openSheet()
    fireEvent.click(screen.getByRole('radio', { name: 'Whole space' }))
    save()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Write refused/))
    expect(puts(s.calls)).toEqual([])
  })
})

describe('the Project summary template (E-36)', () => {
  it('is a core template and creates, in a folder, a page of type project-summary without a trace of the model', () => {
    expect(CORE_TEMPLATES.map((c) => c.id)).toContain('core/project-summary')
    expect(templateSources([]).map((c) => c.id)).toContain('core/project-summary')
    const seed = CORE_TEMPLATES.find((c) => c.id === 'core/project-summary')!.text ?? ''
    const page = pageFrom(seed, 'Portfolio')
    const fields = readFrontmatter(page).fields
    expect(fields['type']).toBe('project-summary')
    expect(fields['title']).toBe('Portfolio')
    expect(fields['template']).toBeUndefined()
    expect(page).not.toMatch(/Project summary|Synthèse des projets/)
  })
})
