import { parseColumns, isUnreadable, type Column } from '@antorfr/adestia-content'
import { beforeEach, describe, expect, it } from 'vitest'

import type { IndexEntry } from '../src/app/sections.js'
import {
  columnsOf, filterRows, forgetViews, keepView, nextSort, projectsOf, readColumns, readScope, sortRows, validateCell, viewOf,
  type Filter,
} from '../src/app/synthese.js'

const e = (path: string, fields: Record<string, unknown>, store?: string): IndexEntry => ({
  path, title: path, fields, ...(store ? { store } : {}),
})

// P owns a folder with a sub-project S (and a deeper one), V is a neighbour, plus a task and a note.
const SPACE: IndexEntry[] = [
  e('p.md', { type: 'project-management', 'project-status': 'Green' }),
  e('p/s.md', { type: 'project-management', 'project-status': 'Red', due: '2027-03-01' }),
  e('p/s/deep.md', { type: 'project-management', 'project-status': 'Amber' }),
  e('p/task.md', { type: 'todo' }),
  e('p/note.md', { type: 'note' }),
  e('p/synthese.md', { type: 'project-summary' }),
  e('v/v.md', { type: 'project-management', 'project-status': 'Red' }),
]
const SELF = { path: 'p/synthese.md' }
const paths = (rows: readonly IndexEntry[]) => rows.map((r) => r.path).sort()

describe('the rows of a summary (AD-synthese-3)', () => {
  it('children: the projects filed directly in the folder, never the summary nor a task', () => {
    expect(paths(projectsOf(SPACE, SELF, 'children'))).toEqual(['p/s.md'])
  })
  it('subtree: the folder and everything under it', () => {
    expect(paths(projectsOf(SPACE, SELF, 'subtree'))).toEqual(['p/s.md', 'p/s/deep.md'])
  })
  it('space: every project, still not itself', () => {
    expect(paths(projectsOf(SPACE, SELF, 'space'))).toEqual(['p.md', 'p/s.md', 'p/s/deep.md', 'v/v.md'])
  })
  it('never lists itself even if the index typed it a project', () => {
    const odd = [...SPACE, e('p/odd.md', { type: 'project-management' })]
    expect(paths(projectsOf(odd, { path: 'p/odd.md' }, 'space'))).not.toContain('p/odd.md')
  })
  it('a summary at the root: subtree is everything, children only the root files', () => {
    expect(paths(projectsOf(SPACE, { path: 'top.md' }, 'subtree'))).toHaveLength(4)
    expect(paths(projectsOf(SPACE, { path: 'top.md' }, 'children'))).toEqual(['p.md'])
  })
  it('a folder name that only shares a prefix is not under it', () => {
    const near = [e('pp/x.md', { type: 'project-management' })]
    expect(projectsOf(near, SELF, 'subtree')).toEqual([])
  })
  it('the same path in another store is not the page itself', () => {
    const twin = [e('p/synthese.md', { type: 'project-management' }, 'b')]
    expect(projectsOf(twin, { path: 'p/synthese.md', store: 'a' }, 'children')).toHaveLength(1)
  })
  it('reads the scope; a word it does not know reads as children and is said', () => {
    expect(readScope(undefined)).toEqual({ scope: 'children' })
    expect(readScope('space')).toEqual({ scope: 'space' })
    expect(readScope('monde')).toEqual({ scope: 'children', unknown: 'monde' })
  })
})

const COLS = readColumns(['due | Due | date', 'budget | Budget | number', 'phase | Phase | list: B, A, C', 'project-status | Status | text']).columns as Column[]
const col = (f: string) => COLS.filter((c) => c.field === f)
const row = (name: string, fields: Record<string, unknown>) => e(name, fields)

describe('sort', () => {
  const rows = [row('a', { due: '2027-05-01' }), row('b', {}), row('c', { due: '2027-01-01' }), row('d', { due: '  ' })]
  it('dates order ascending, empty values last', () => {
    expect(sortRows(rows, COLS, { field: 'due', direction: 'asc' }).map((r) => r.path)).toEqual(['c', 'a', 'b', 'd'])
  })
  it('descending keeps the empty values last', () => {
    expect(sortRows(rows, COLS, { field: 'due', direction: 'desc' }).map((r) => r.path)).toEqual(['a', 'c', 'b', 'd'])
  })
  it('numbers sort numerically, a comma decimal reads, not by text', () => {
    const r = [row('x', { budget: 10 }), row('y', { budget: '9,5' }), row('z', { budget: 100 })]
    expect(sortRows(r, COLS, { field: 'budget', direction: 'asc' }).map((q) => q.path)).toEqual(['y', 'x', 'z'])
  })
  it('a list sorts in the order of its values, outside values after', () => {
    const r = [row('x', { phase: 'C' }), row('y', { phase: 'Zzz' }), row('z', { phase: 'B' }), row('w', { phase: 'A' })]
    expect(sortRows(r, COLS, { field: 'phase', direction: 'asc' }).map((q) => q.path)).toEqual(['z', 'w', 'x', 'y'])
  })
  it('no sort, or an unknown column, keeps the order and does not mutate', () => {
    expect(sortRows(rows, COLS, undefined)).toEqual(rows)
    expect(sortRows(rows, COLS, { field: 'nope', direction: 'asc' }).map((r) => r.path)).toEqual(['a', 'b', 'c', 'd'])
  })
  it('a date value that is a Date object sorts too', () => {
    const r = [row('x', { due: new Date('2027-05-01T00:00:00Z') }), row('y', { due: new Date('2027-02-01T00:00:00Z') })]
    expect(sortRows(r, COLS, { field: 'due', direction: 'asc' }).map((q) => q.path)).toEqual(['y', 'x'])
  })
  it('the header cycles asc → desc → none, another column starts ascending', () => {
    const a = nextSort(undefined, 'due')
    expect(a).toEqual({ field: 'due', direction: 'asc' })
    const d = nextSort(a, 'due')
    expect(d).toEqual({ field: 'due', direction: 'desc' })
    expect(nextSort(d, 'due')).toBeUndefined()
    expect(nextSort(d, 'budget')).toEqual({ field: 'budget', direction: 'asc' })
  })
})

describe('filters', () => {
  const rows = [
    row('s', { 'project-status': 'Red', budget: 5000, phase: 'A', due: '2027-03-01' }),
    row('v', { 'project-status': 'Red', budget: 100, phase: 'Livraison', due: '2027-09-01' }),
    row('p', { 'project-status': 'Green', budget: 12000, phase: 'B' }),
    row('q', { 'project-status': 'Amber' }),
  ]
  const text = (query: string): Filter => ({ kind: 'text', query })
  it('Status = Red keeps the red projects only, case-insensitively', () => {
    expect(filterRows(rows, COLS, { 'project-status': text('red') }).map((r) => r.path)).toEqual(['s', 'v'])
  })
  it('an empty chip filters nothing', () => {
    expect(filterRows(rows, COLS, { 'project-status': text('  ') })).toHaveLength(4)
  })
  it('filters accumulate', () => {
    const f = { 'project-status': text('red'), budget: { kind: 'range', from: '1000', to: '' } as Filter }
    expect(filterRows(rows, COLS, f).map((r) => r.path)).toEqual(['s'])
  })
  it('a range on numbers drops empty values, bounds inclusive', () => {
    const f = { budget: { kind: 'range', from: '100', to: '5000' } as Filter }
    expect(filterRows(rows, COLS, f).map((r) => r.path)).toEqual(['s', 'v'])
  })
  it('a range on dates compares the ISO day', () => {
    const f = { due: { kind: 'range', from: '2027-03-01', to: '2027-03-01' } as Filter }
    expect(filterRows(rows, COLS, f).map((r) => r.path)).toEqual(['s'])
  })
  it('a list filter: chosen values, Other for values outside the list, Empty', () => {
    const only = (extra: Partial<Extract<Filter, { kind: 'list' }>>): Record<string, Filter> => ({
      phase: { kind: 'list', values: [], other: false, empty: false, ...extra },
    })
    expect(filterRows(rows, COLS, only({ values: ['A'] })).map((r) => r.path)).toEqual(['s'])
    expect(filterRows(rows, COLS, only({ other: true })).map((r) => r.path)).toEqual(['v'])
    expect(filterRows(rows, COLS, only({ empty: true })).map((r) => r.path)).toEqual(['q'])
    expect(filterRows(rows, COLS, only({ values: ['B'], empty: true })).map((r) => r.path)).toEqual(['p', 'q'])
  })
  it('a filter on a column that is gone is ignored', () => {
    expect(filterRows(rows, col('due'), { gone: text('zzz') })).toHaveLength(4)
  })
})

describe('the view kept per page (AD-synthese-5)', () => {
  beforeEach(forgetViews)
  it('returns what was left, per page and per store', () => {
    keepView('p/s.md', undefined, { sort: { field: 'due', direction: 'desc' }, filters: { x: { kind: 'text', query: 'r' } } })
    expect(viewOf('p/s.md').sort).toEqual({ field: 'due', direction: 'desc' })
    expect(viewOf('p/other.md')).toEqual({ filters: {} })
    expect(viewOf('p/s.md', 'b')).toEqual({ filters: {} })
  })
})

describe('the column lines of the page', () => {
  it('a block list that YAML reads as maps is read as written (list: A, B)', () => {
    const md = '---\ntype: project-summary\ncolumns:\n  - budget | Budget | number\n  - phase | Phase | list: A, B | edit\n---\n\nx\n'
    const read = readColumns(columnsOf(md, ''))
    expect(read.columns.map((c) => c.field)).toEqual(['budget', 'phase'])
    expect(read.columns[1]!.values).toEqual(['A', 'B'])
  })
  it('an unreadable line is reported with its position and the others stay', () => {
    const read = readColumns(['budget | Budget | number', 'oops', 'due | Due | date'])
    expect(read.columns.map((c) => c.field)).toEqual(['budget', 'due'])
    expect(read.unreadable.map((u) => u.index)).toEqual([2])
    expect(parseColumns(['oops']).every(isUnreadable)).toBe(true)
  })
  it('nothing defined reads as the defaults', () => {
    const read = readColumns(columnsOf('---\ntype: project-summary\n---\n', undefined))
    expect(read.defaults).toBe(true)
    expect(read.columns.length).toBeGreaterThan(0)
  })
})

describe('validateCell: the column is the validator', () => {
  const col = (type: string, extra = '') => readColumns([`f | F | ${type}${extra} | edit`]).columns[0]!
  it('number: finite, comma accepted and written with a point', () => {
    expect(validateCell(col('number'), '12000')).toEqual({ ok: true, value: 12000 })
    expect(validateCell(col('number'), ' 12000,5 ')).toEqual({ ok: true, value: 12000.5 })
    for (const bad of ['douze', '1e999', 'Infinity', 'NaN', '1,2,3', '12 abc']) {
      expect(validateCell(col('number'), bad)).toEqual({ ok: false, reason: 'Not a number' })
    }
  })
  it('date: a real AAAA-MM-JJ only', () => {
    expect(validateCell(col('date'), '2027-02-28')).toEqual({ ok: true, value: '2027-02-28' })
    for (const bad of ['2027-02-30', '2027-13-01', '27-01-01', '2027/01/01', 'demain']) {
      expect(validateCell(col('date'), bad)).toEqual({ ok: false, reason: 'Not a date (YYYY-MM-DD)' })
    }
    expect(validateCell(col('date'), '2028-02-29').ok).toBe(true)
  })
  it('list: a member only; text is trimmed; empty clears', () => {
    const list = col('list: A, Recette')
    expect(validateCell(list, 'Recette')).toEqual({ ok: true, value: 'Recette' })
    expect(validateCell(list, 'Livraison')).toEqual({ ok: false, reason: 'Not in the list' })
    expect(validateCell(col('text'), '  hello ')).toEqual({ ok: true, value: 'hello' })
    expect(validateCell(list, '  ')).toEqual({ ok: true, value: undefined })
  })
})
