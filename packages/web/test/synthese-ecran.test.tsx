// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { CollectionShell } from '../src/app/Collection.js'
import type { IndexEntry } from '../src/app/sections.js'
import { SyntheseLayout } from '../src/app/Synthese.js'
import { forgetViews } from '../src/app/synthese.js'

const e = (path: string, title: string, fields: Record<string, unknown>, store?: string): IndexEntry => ({
  path, title, fields, ...(store ? { store } : {}),
})
const P = 'project-management'
const ENTRIES: IndexEntry[] = [
  e('p/a.md', 'Alpha', { type: P, 'project-status': 'Green', due: '2027-05-01', phase: 'B' }),
  e('p/b.md', 'Bravo', { type: P, 'project-status': 'Red', due: '2027-01-01', phase: 'Livraison' }),
  e('p/c.md', 'Charlie', { type: P, 'project-status': 'Red' }),
  e('p/task.md', 'Une tâche', { type: 'todo' }),
]
const COLUMNS = ['due | Due | date', 'phase | Phase | list: A, B', 'project-status | Status | text']

function draw(over: { entries?: IndexEntry[]; fields?: Record<string, unknown>; indexed?: boolean; store?: string } = {}) {
  const fields = { type: 'project-summary', columns: COLUMNS, ...over.fields }
  return render(
    <CollectionShell.Provider value={{ entries: over.entries ?? ENTRIES, t: (k) => k, indexed: over.indexed ?? true }}>
      <SyntheseLayout path="p/synthese.md" fields={fields} title="Projets" markdown="" revision="r" openPage={() => {}} {...(over.store ? { store: over.store } : {})}>
        <p>Les projets.</p>
      </SyntheseLayout>
    </CollectionShell.Provider>,
  )
}
const names = () => screen.getAllByRole('link').map((a) => a.textContent)

beforeEach(forgetViews)
afterEach(cleanup)

describe('the project summary screen', () => {
  it('draws the page words, the count, the rows with the Name as a link to the page', () => {
    draw()
    expect(screen.getByText('Les projets.')).toBeTruthy()
    expect(screen.getByText('%n projects'.replace('%n', '3'))).toBeTruthy()
    expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie'])
    expect(screen.getByRole('link', { name: 'Alpha' }).getAttribute('href')).toMatch(/^#\/page\/p\/a/)
    expect(screen.queryByText('Une tâche')).toBeNull()
  })

  it('sorts by a header: ascending, descending, none; empty values stay last', () => {
    draw()
    const due = screen.getByRole('button', { name: 'Due' })
    fireEvent.click(due)
    expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie'])
    expect(due.closest('th')!.getAttribute('aria-sort')).toBe('ascending')
    fireEvent.click(due)
    expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie'])
    expect(due.closest('th')!.getAttribute('aria-sort')).toBe('descending')
    fireEvent.click(due)
    expect(due.closest('th')!.getAttribute('aria-sort')).toBe('none')
  })

  it('filters Status = Red and the count says so; clearing brings the rest back', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter on a column' }), { target: { value: 'project-status' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Status: contains' }), { target: { value: 'Red' } })
    expect(names()).toEqual(['Bravo', 'Charlie'])
    expect(screen.getByText('%n of %m projects'.replace('%n', '2').replace('%m', '3'))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(names()).toHaveLength(3)
  })

  it('a filter with no match says so and offers to clear', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter on a column' }), { target: { value: 'project-status' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Status: contains' }), { target: { value: 'zzz' } })
    expect(screen.getByText('No project matches.')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!)
    expect(names()).toHaveLength(3)
  })

  it('open a project and come back: the same sort and filter (a remount of the page)', () => {
    const first = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Due' }))
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter on a column' }), { target: { value: 'project-status' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Status: contains' }), { target: { value: 'Red' } })
    first.unmount()
    draw()
    expect(names()).toEqual(['Bravo', 'Charlie'])
    expect(screen.getByRole('button', { name: 'Due' }).closest('th')!.getAttribute('aria-sort')).toBe('ascending')
    expect((screen.getByRole('textbox', { name: 'Status: contains' }) as HTMLInputElement).value).toBe('Red')
  })

  it('another summary page does not inherit the view', () => {
    const first = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Due' }))
    first.unmount()
    render(
      <CollectionShell.Provider value={{ entries: ENTRIES, t: (k) => k }}>
        <SyntheseLayout path="p/autre.md" fields={{ columns: COLUMNS }} title="x" markdown="" revision="r" openPage={() => {}}>{null}</SyntheseLayout>
      </CollectionShell.Provider>,
    )
    expect(screen.getByRole('button', { name: 'Due' }).closest('th')!.getAttribute('aria-sort')).toBe('none')
  })

  it('a value outside the list is shown as written, with its mark', () => {
    draw()
    const row = screen.getByRole('link', { name: 'Bravo' }).closest('tr')!
    expect(within(row).getByText(/Livraison/)).toBeTruthy()
    expect(within(row).getByText('outside the list')).toBeTruthy()
    const ok = screen.getByRole('link', { name: 'Alpha' }).closest('tr')!
    expect(within(ok).queryByText('outside the list')).toBeNull()
  })

  it('says the scope is empty, the space is empty, and while the index loads', () => {
    draw({ entries: [] })
    expect(screen.getByText('No project here.')).toBeTruthy()
    cleanup()
    draw({ entries: [], fields: { scope: 'space' } })
    expect(screen.getByText('No project in this space.')).toBeTruthy()
    cleanup()
    draw({ entries: [], indexed: false })
    expect(screen.getByText('Loading…')).toBeTruthy()
    expect(screen.queryByText('No project here.')).toBeNull()
  })

  it('an unreadable column line and an unknown scope are said; the readable columns stay', () => {
    draw({ fields: { scope: 'monde', columns: ['due | Due | date', 'oops'] } })
    expect(screen.getByText(/Unknown scope « monde »/)).toBeTruthy()
    expect(screen.getByText(/Column line 2 is unreadable.*oops/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Due' })).toBeTruthy()
  })

  it('the same path in two stores links with the store', () => {
    const twins = [e('p/a.md', 'Alpha', { type: P }, 's1'), e('p/a.md', 'Alpha', { type: P }, 's2')]
    draw({ entries: twins })
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs[0]).not.toBe(hrefs[1])
    expect(hrefs.join()).toContain('s1')
  })

  it('one project reads « 1 project »', () => {
    draw({ entries: [ENTRIES[0]!] })
    expect(screen.getByText('1 project')).toBeTruthy()
  })
})
