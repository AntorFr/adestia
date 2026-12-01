import { describe, expect, it } from 'vitest'
import {
  DEFAULT_COLUMNS,
  formatColumns,
  isUnreadable,
  parseColumns,
  type Column,
} from '../src/index.js'

const EXAMPLE = [
  'budget | Budget | number | edit',
  'phase | Phase | list: Étude, Réalisation, Recette | edit',
]

describe('summary page columns (AD-synthese-2)', () => {
  it('reads the example as two typed, editable columns and writes it back identically', () => {
    const entries = parseColumns(EXAMPLE)
    expect(entries).toEqual([
      { field: 'budget', name: 'Budget', type: 'number', editable: true },
      { field: 'phase', name: 'Phase', type: 'list', values: ['Étude', 'Réalisation', 'Recette'], editable: true },
    ])
    expect(formatColumns(entries)).toEqual(EXAMPLE)
  })

  it('reads text and date types, and a line without edit is not editable', () => {
    const entries = parseColumns(['owner | Owner | text', 'end | End | date | edit'])
    expect(entries).toEqual([
      { field: 'owner', name: 'Owner', type: 'text', editable: false },
      { field: 'end', name: 'End', type: 'date', editable: true },
    ])
    expect(formatColumns(entries)).toEqual(['owner | Owner | text', 'end | End | date | edit'])
  })

  it.each([
    ['no type', 'budget | Budget'],
    ['an empty type', 'budget | Budget |  | edit'],
    ['an unknown type', 'budget | Budget | money | edit'],
    ['a bare list', 'budget | Budget | list | edit'],
    ['an unknown flag', 'budget | Budget | number | write'],
    ['five parts', 'a | B | text | edit | more'],
    ['an empty field', ' | Budget | number'],
    ['an empty name', 'budget |  | number'],
    ['a free sentence', 'not a column at all'],
  ])('keeps a line with %s, with a reason, as written', (_label, line) => {
    const [entry, ...rest] = parseColumns([line])
    expect(rest).toEqual([])
    expect(entry && isUnreadable(entry)).toBe(true)
    if (!entry || !isUnreadable(entry)) return
    expect(entry.line).toBe(line)
    expect(entry.reason.length).toBeGreaterThan(0)
    expect(formatColumns([entry])).toEqual([line])
  })

  it('keeps an unreadable line between readable ones, in place, without touching its spacing', () => {
    const odd = '  weird|  line  '
    const input = [EXAMPLE[0]!, odd, EXAMPLE[1]!]
    const entries = parseColumns(input)
    expect(entries).toHaveLength(3)
    expect(isUnreadable(entries[1]!)).toBe(true)
    expect(formatColumns(entries)).toEqual(input)
  })

  it.each(['list:', 'list: ', 'list: , ,'])('refuses an empty list (%j)', (type) => {
    const [entry] = parseColumns([`phase | Phase | ${type} | edit`])
    expect(entry && isUnreadable(entry)).toBe(true)
  })

  it('refuses a | in a name, a field or a list value when writing', () => {
    const base: Column = { field: 'budget', name: 'Budget', type: 'number', editable: true }
    expect(() => formatColumns([{ ...base, name: 'A|B' }])).toThrow()
    expect(() => formatColumns([{ ...base, field: 'a|b' }])).toThrow()
    expect(() =>
      formatColumns([{ ...base, type: 'list', values: ['x', 'y|z'] }]),
    ).toThrow()
  })

  it('refuses an empty list when writing', () => {
    const base: Column = { field: 'phase', name: 'Phase', type: 'list', values: [], editable: true }
    expect(() => formatColumns([base])).toThrow()
    expect(() => formatColumns([{ ...base, values: [' '] }])).toThrow()
  })

  it('gives the three default columns when nothing is defined, none editable', () => {
    for (const none of [undefined, [], [''], ['  ']]) {
      const entries = parseColumns(none)
      expect(entries.map((e) => (isUnreadable(e) ? null : e.field))).toEqual(['project-status', 'start', 'due'])
      expect(entries.every((e) => !isUnreadable(e) && !e.editable)).toBe(true)
      expect((entries[0] as Column).name).toBe('Status')
    }
    expect(DEFAULT_COLUMNS).toHaveLength(3)
  })

  it('writes the default Status column under its frontmatter key project-status', () => {
    const [line] = formatColumns([parseColumns(undefined)[0]!])
    expect(line!.startsWith('project-status |')).toBe(true)
    expect(line).toContain('Status')
  })

  it('does not hand out a defaults list that a caller can corrupt', () => {
    const first = parseColumns(undefined)
    first.pop()
    expect(parseColumns(undefined)).toHaveLength(3)
  })

  it('never makes Name a defined column by default', () => {
    expect(parseColumns(undefined).some((e) => !isUnreadable(e) && e.name.toLowerCase() === 'name')).toBe(false)
  })
})
