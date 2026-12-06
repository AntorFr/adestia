/**
 * The project summary's logic, pure (AD-synthese-1, -3, -5).
 *
 * Which pages are the rows (a scope over the index), how a column sorts and
 * filters, and the view state kept for the session. Nothing here draws and
 * nothing here writes: the layout (`Synthese.tsx`) reads it.
 */

import {
  DEFAULT_COLUMNS,
  formatColumns,
  isUnreadable,
  parseColumns,
  readFrontmatter,
  type Column,
  type UnreadableColumn,
} from '@antorfr/adestia-content'

import { under } from '../editor/listing.js'
import type { IndexEntry } from './sections.js'

/** The type of a page that is a project (AD-synthese-3). */
export const PROJECT_TYPE = 'project-management'

export type Scope = 'children' | 'subtree' | 'space'

export interface ScopeReading {
  readonly scope: Scope
  /** The word written when it is not one of the three: the page reads as `children` and says so. */
  readonly unknown?: string
}

export function readScope(raw: unknown): ScopeReading {
  if (raw === undefined || raw === null || raw === '') return { scope: 'children' }
  const word = String(raw).trim()
  if (word === 'children' || word === 'subtree' || word === 'space') return { scope: word }
  return { scope: 'children', unknown: word }
}

function folderOfPath(path: string): string {
  const cut = path.lastIndexOf('/')
  return cut < 0 ? '' : path.slice(0, cut)
}

/**
 * The projects a summary page lists: the index entries typed
 * `project-management` that the scope reaches, never the page itself.
 */
export function projectsOf(
  entries: readonly IndexEntry[],
  self: { readonly path: string; readonly store?: string | undefined },
  scope: Scope,
): IndexEntry[] {
  const base = folderOfPath(self.path)
  return entries.filter((entry) => {
    if (entry.fields['type'] !== PROJECT_TYPE) return false
    if (entry.path === self.path && (entry.store ?? undefined) === (self.store ?? undefined)) return false
    if (scope === 'space') return true
    return under(entry.path, base, scope)
  })
}

export interface ColumnsReading {
  readonly columns: readonly Column[]
  /** One per line that did not read, with its 1-based position. */
  readonly unreadable: readonly { readonly index: number; readonly entry: UnreadableColumn }[]
  /** The columns are the defaults (nothing defined): their names are the shell's to translate. */
  readonly defaults: boolean
}

/**
 * The `columns:` lines of a summary page, from the page's own YAML.
 *
 * Neither the index's shallow reader (a block list is an empty string; a flow list splits a
 * `list: A, B` value at its commas) nor YAML itself (an unquoted `phase | Phase | list: A, B`
 * is a one-pair map, not a string) gives the lines of a column list written as the documents
 * show it. So a list the YAML does not read as strings is read line by line as written.
 */
export function columnsOf(markdown: string, indexed: unknown): unknown {
  const read = readFrontmatter(markdown)
  const fields = read.fields['columns']
  if (fields !== undefined) return fields
  const opaque = read.opaque.find((entry) => entry.key === 'columns')
  if (!opaque) return typeof indexed === 'string' && indexed === '' ? undefined : indexed
  return opaque.text
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.replace(/^\s*-\s?/, '').trim().replace(/^(["'])(.*)\1$/, '$2'))
    .filter((line) => line !== '')
}

export function readColumns(raw: unknown): ColumnsReading {
  const lines =
    Array.isArray(raw) ? (raw as (string | number)[]) : typeof raw === 'string' ? raw : undefined
  const entries = parseColumns(lines)
  const columns: Column[] = []
  const unreadable: { index: number; entry: UnreadableColumn }[] = []
  entries.forEach((entry, index) => {
    if (isUnreadable(entry)) unreadable.push({ index: index + 1, entry })
    else columns.push(entry)
  })
  return { columns, unreadable, defaults: columns.length > 0 && columns.every((c) => DEFAULT_COLUMNS.includes(c)) }
}

// ---- values ---------------------------------------------------------------

export function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '')
}

/** A number as a person may have typed it: a comma decimal reads. */
export function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value !== 'string') return undefined
  const text = value.trim().replace(/\s/g, '').replace(',', '.')
  if (text === '') return undefined
  const n = Number(text)
  return Number.isFinite(n) ? n : undefined
}

/** The day of a date value as `YYYY-MM-DD`, when it is one. */
export function isoDay(value: unknown): string | undefined {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : value.toISOString().slice(0, 10)
  if (typeof value !== 'string') return undefined
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  return match ? `${match[1]}-${match[2]}-${match[3]}` : undefined
}

export function textOf(value: unknown): string {
  if (isEmpty(value)) return ''
  if (value instanceof Date) return isoDay(value) ?? ''
  if (Array.isArray(value)) return value.map(String).join(', ')
  return String(value).trim()
}

/** A list column's stored value that is not one of its values (it is shown as written, and marked). */
export function outsideList(column: Column, value: unknown): boolean {
  if (column.type !== 'list' || isEmpty(value)) return false
  return !(column.values ?? []).includes(textOf(value))
}

// ---- editing a cell (AD-synthese-4) -------------------------------------------

/** The words a refusal is said in: keys of the translator, never a sentence of their own. */
export type CellReason = 'Not a number' | 'Not a date (YYYY-MM-DD)' | 'Not in the list'

export type CellCheck =
  /** `value` is what is written; `undefined` clears the field (an empty cell). */
  | { readonly ok: true; readonly value: string | number | undefined }
  | { readonly ok: false; readonly reason: CellReason }

const NUMBER_TEXT = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/

function realDay(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!match) return false
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const at = new Date(Date.UTC(y, m - 1, d))
  return at.getUTCFullYear() === y && at.getUTCMonth() === m - 1 && at.getUTCDate() === d
}

/**
 * Whether what was typed fits the column, and what to write if it does. Pure:
 * the type of the column is the only validator there is, the server does not
 * know the columns. A comma decimal reads and is written with a point; an
 * empty entry clears the field.
 */
export function validateCell(column: Column, raw: string): CellCheck {
  const text = raw.trim()
  if (text === '') return { ok: true, value: undefined }
  if (column.type === 'number') {
    const compact = text.replace(/\s/g, '')
    const n = NUMBER_TEXT.test(compact) ? Number(compact.replace(',', '.')) : Number.NaN
    return Number.isFinite(n) ? { ok: true, value: n } : { ok: false, reason: 'Not a number' }
  }
  if (column.type === 'date') {
    return realDay(text) ? { ok: true, value: text } : { ok: false, reason: 'Not a date (YYYY-MM-DD)' }
  }
  if (column.type === 'list') {
    return (column.values ?? []).includes(text) ? { ok: true, value: text } : { ok: false, reason: 'Not in the list' }
  }
  return { ok: true, value: text }
}

/** What a cell's control starts from: the stored value as text, a date as its day. */
export function draftOf(column: Column, value: unknown): string {
  if (column.type === 'date') return isoDay(value) ?? textOf(value)
  return textOf(value)
}

// ---- sort -----------------------------------------------------------------

export type Direction = 'asc' | 'desc'
export interface Sort {
  readonly field: string
  readonly direction: Direction
}

/** The click on a header: ascending → descending → none; another column starts ascending. */
export function nextSort(current: Sort | undefined, field: string): Sort | undefined {
  if (current?.field !== field) return { field, direction: 'asc' }
  return current.direction === 'asc' ? { field, direction: 'desc' } : undefined
}

/** Order of two non-empty values of a column, ascending. */
function compareValues(column: Column, a: unknown, b: unknown): number {
  if (column.type === 'number') {
    const x = toNumber(a)
    const y = toNumber(b)
    if (x !== undefined && y !== undefined) return x - y
    if (x !== undefined) return -1
    if (y !== undefined) return 1
  }
  if (column.type === 'date') return (isoDay(a) ?? textOf(a)).localeCompare(isoDay(b) ?? textOf(b))
  if (column.type === 'list') {
    const values = column.values ?? []
    const x = values.indexOf(textOf(a))
    const y = values.indexOf(textOf(b))
    if (x >= 0 && y >= 0) return x - y
    if (x >= 0) return -1
    if (y >= 0) return 1
  }
  return textOf(a).localeCompare(textOf(b))
}

/** Rows ordered by one column; empty values go last whichever the direction. Stable. */
export function sortRows<T extends { readonly fields: Readonly<Record<string, unknown>> }>(
  rows: readonly T[],
  columns: readonly Column[],
  sort: Sort | undefined,
): T[] {
  const column = sort && columns.find((c) => c.field === sort.field)
  if (!sort || !column) return [...rows]
  const sign = sort.direction === 'asc' ? 1 : -1
  return rows
    .map((row, position) => ({ row, position }))
    .sort((p, q) => {
      const a = p.row.fields[column.field]
      const b = q.row.fields[column.field]
      const x = isEmpty(a)
      const y = isEmpty(b)
      if (x || y) return x === y ? p.position - q.position : x ? 1 : -1
      return sign * compareValues(column, a, b) || p.position - q.position
    })
    .map((p) => p.row)
}

// ---- filters --------------------------------------------------------------

export type Filter =
  | { readonly kind: 'text'; readonly query: string }
  | { readonly kind: 'range'; readonly from: string; readonly to: string }
  | { readonly kind: 'list'; readonly values: readonly string[]; readonly other: boolean; readonly empty: boolean }

/** The condition a column starts with when its chip is added. */
export function emptyFilter(column: Column): Filter {
  if (column.type === 'number' || column.type === 'date') return { kind: 'range', from: '', to: '' }
  if (column.type === 'list') return { kind: 'list', values: [], other: false, empty: false }
  return { kind: 'text', query: '' }
}

/** A chip with no condition filters nothing. */
export function filterActive(filter: Filter): boolean {
  if (filter.kind === 'text') return filter.query.trim() !== ''
  if (filter.kind === 'range') return filter.from.trim() !== '' || filter.to.trim() !== ''
  return filter.values.length > 0 || filter.other || filter.empty
}

function matches(column: Column, filter: Filter, value: unknown): boolean {
  if (filter.kind === 'text') {
    return textOf(value).toLocaleLowerCase().includes(filter.query.trim().toLocaleLowerCase())
  }
  if (filter.kind === 'range') {
    if (isEmpty(value)) return false
    if (column.type === 'number') {
      const n = toNumber(value)
      if (n === undefined) return false
      const from = toNumber(filter.from)
      const to = toNumber(filter.to)
      return (from === undefined || n >= from) && (to === undefined || n <= to)
    }
    const day = isoDay(value)
    if (day === undefined) return false
    return (filter.from === '' || day >= filter.from) && (filter.to === '' || day <= filter.to)
  }
  if (isEmpty(value)) return filter.empty
  const word = textOf(value)
  if (filter.values.includes(word)) return true
  return filter.other && outsideList(column, value)
}

/** Every active filter must hold (they accumulate). */
export function filterRows<T extends { readonly fields: Readonly<Record<string, unknown>> }>(
  rows: readonly T[],
  columns: readonly Column[],
  filters: Readonly<Record<string, Filter>>,
): T[] {
  const active = columns.filter((c) => filters[c.field] && filterActive(filters[c.field]!))
  if (active.length === 0) return [...rows]
  return rows.filter((row) => active.every((c) => matches(c, filters[c.field]!, row.fields[c.field])))
}

// ---- view state (AD-synthese-5) --------------------------------------------

export interface ViewState {
  readonly sort?: Sort | undefined
  readonly filters: Readonly<Record<string, Filter>>
}

const views = new Map<string, ViewState>()

function viewKey(path: string, store?: string): string {
  return `${store ?? ''}\u0000${path}`
}

/** The sort and filter left on this summary page earlier in the session. */
export function viewOf(path: string, store?: string): ViewState {
  return views.get(viewKey(path, store)) ?? { filters: {} }
}

export function keepView(path: string, store: string | undefined, view: ViewState): void {
  views.set(viewKey(path, store), view)
}

/** Forgets every kept view (a reload loses them; so do the tests). */
export function forgetViews(): void {
  views.clear()
}

// ---- the settings sheet (E-synthese-2, AD-synthese-2) ------------------------------

/** A column as the sheet edits it: every part a string or a flag, the values an array. */
export interface ColumnDraft {
  /** Stable across moves and edits, so a row keeps its focus and its error. */
  readonly id: number
  readonly field: string
  readonly name: string
  readonly type: Column['type']
  readonly values: readonly string[]
  readonly editable: boolean
}

/** The words a row refusal is said in: keys of the translator. */
export type RowReason =
  | 'A field is needed'
  | 'A name is needed'
  | '« | » cannot be used here'
  | 'Two columns on one field'
  | 'Add at least one value'

export function rowOf(id: number, column: Column): ColumnDraft {
  return {
    id,
    field: column.field,
    name: column.name,
    type: column.type,
    values: column.values ?? [],
    editable: column.editable,
  }
}

/** The first reason each row cannot be written; a row that can has no entry. */
export function rowReasons(rows: readonly ColumnDraft[]): ReadonlyMap<number, RowReason> {
  const reasons = new Map<number, RowReason>()
  const seen = new Set<string>()
  for (const row of rows) {
    const field = row.field.trim()
    const name = row.name.trim()
    const texts = [row.field, row.name, ...(row.type === 'list' ? row.values : [])]
    let reason: RowReason | undefined
    if (field === '') reason = 'A field is needed'
    else if (name === '') reason = 'A name is needed'
    else if (texts.some((text) => text.includes('|'))) reason = '« | » cannot be used here'
    else if (seen.has(field)) reason = 'Two columns on one field'
    else if (row.type === 'list' && row.values.every((value) => value.trim() === '')) reason = 'Add at least one value'
    if (field !== '') seen.add(field)
    if (reason) reasons.set(row.id, reason)
  }
  return reasons
}

/** The rows as columns, ready for `formatColumns`; only valid rows (see `rowReasons`). */
export function columnsOfRows(rows: readonly ColumnDraft[]): Column[] {
  return rows.map((row) => ({
    field: row.field.trim(),
    name: row.name.trim(),
    type: row.type,
    ...(row.type === 'list' ? { values: row.values.map((value) => value.trim()).filter((value) => value !== '') } : {}),
    editable: row.editable,
  }))
}

/**
 * The lines to write: the sheet's columns, then the lines that did not read, as written
 * (the sheet shows no row for them and must not lose them).
 */
export function columnLines(rows: readonly ColumnDraft[], unreadable: readonly UnreadableColumn[]): string[] {
  return formatColumns([...columnsOfRows(rows), ...unreadable])
}

/** The keys the projects of a scope carry, for the field's suggestions; the defaults are always offered. */
export function suggestedFields(projects: readonly IndexEntry[]): string[] {
  const skip = new Set(['type', 'title', 'template', 'scope', 'columns'])
  const keys = new Set<string>(DEFAULT_COLUMNS.map((column) => column.field))
  for (const project of projects) {
    for (const key of Object.keys(project.fields)) if (!skip.has(key)) keys.add(key)
  }
  return [...keys].sort((a, b) => a.localeCompare(b))
}
