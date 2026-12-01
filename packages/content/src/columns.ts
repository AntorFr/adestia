// The `columns:` lines of a project-summary page (AD-synthese-2):
// `field | Name | type | edit`, type = text | number | date | list: A, B, C.
// Pure: a line that does not read is returned with its reason, never dropped,
// and formatColumns writes it back as it came.

export type ColumnType = 'text' | 'number' | 'date' | 'list'

export interface Column {
  readonly field: string
  readonly name: string
  readonly type: ColumnType
  /** The allowed values of a `list` column, never empty. */
  readonly values?: readonly string[]
  readonly editable: boolean
}

export interface UnreadableColumn {
  readonly unreadable: true
  readonly line: string
  readonly reason: string
}

export type ColumnEntry = Column | UnreadableColumn

export const DEFAULT_COLUMNS: readonly Column[] = [
  { field: 'project-status', name: 'Status', type: 'text', editable: false },
  { field: 'start', name: 'start', type: 'date', editable: false },
  { field: 'due', name: 'due', type: 'date', editable: false },
]

export function isUnreadable(entry: ColumnEntry): entry is UnreadableColumn {
  return 'unreadable' in entry
}

function unreadable(line: string, reason: string): UnreadableColumn {
  return { unreadable: true, line, reason }
}

function readLine(line: string): ColumnEntry {
  const parts = line.split('|').map((part) => part.trim())
  if (parts.length < 3 || parts.length > 4) {
    return unreadable(line, 'expected « field | Name | type | edit »')
  }
  const [field, name, rawType, flag] = parts as [string, string, string, string | undefined]
  if (field === '') return unreadable(line, 'the field is empty')
  if (name === '') return unreadable(line, 'the name is empty')
  if (flag !== undefined && flag !== 'edit' && flag !== '') {
    return unreadable(line, `unknown flag « ${flag} »`)
  }
  const editable = flag === 'edit'
  if (rawType === 'text' || rawType === 'number' || rawType === 'date') {
    return { field, name, type: rawType, editable }
  }
  const list = /^list\s*:(.*)$/.exec(rawType)
  if (list) {
    const values = list[1]!.split(',').map((value) => value.trim()).filter((v) => v !== '')
    if (values.length === 0) return unreadable(line, 'a list needs at least one value')
    return { field, name, type: 'list', values, editable }
  }
  return unreadable(line, `unknown type « ${rawType} »`)
}

/** Reads the `columns:` value; no definition at all gives the default columns. */
export function parseColumns(lines: readonly (string | number)[] | string | undefined): ColumnEntry[] {
  if (lines === undefined) return [...DEFAULT_COLUMNS]
  const list = typeof lines === 'string' ? [lines] : lines.map(String)
  const kept = list.filter((line) => line.trim() !== '')
  if (kept.length === 0) return [...DEFAULT_COLUMNS]
  return kept.map(readLine)
}

/** The first reason a column cannot be written, or undefined when it can. */
export function columnRefusal(column: Column): string | undefined {
  const texts = [column.field, column.name, ...(column.values ?? [])]
  if (texts.some((text) => text.includes('|'))) return 'a « | » cannot be used here'
  if (column.field.trim() === '') return 'the field is empty'
  if (column.name.trim() === '') return 'the name is empty'
  if (column.type === 'list' && (column.values ?? []).every((v) => v.trim() === '')) {
    return 'a list needs at least one value'
  }
  return undefined
}

/** One line per entry; an unreadable line comes back as it was written. */
export function formatColumns(entries: readonly ColumnEntry[]): string[] {
  return entries.map((entry) => {
    if (isUnreadable(entry)) return entry.line
    const refusal = columnRefusal(entry)
    if (refusal) throw new Error(`Column « ${entry.name} »: ${refusal}`)
    const type = entry.type === 'list' ? `list: ${(entry.values ?? []).join(', ')}` : entry.type
    const parts = [entry.field, entry.name, type]
    if (entry.editable) parts.push('edit')
    return parts.join(' | ')
  })
}
