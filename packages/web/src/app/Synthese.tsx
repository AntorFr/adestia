/**
 * A page typed `project-summary`, drawn by the core (E-synthese-1, AD-synthese-1).
 *
 * The page's own words first, then a toolbar (the count, the filters), then the
 * table: one row per project, the Name a link to its page, the columns the page
 * defines. Sort and filter are view state, kept per page for the session so the
 * browser's back from a project returns to the same view (AD-synthese-5).
 */

import { useContext, useMemo, useState } from 'react'

import { DEFAULT_COLUMNS, toneOf, type Column } from '@antorfr/adestia-content'

import type { LayoutProps } from '../plugins/contract.js'
import { CollectionShell } from './Collection.js'
import { Icon } from './Icon.js'
import { pageRoute } from './owners.js'
import { SyntheseCell, type SyntheseCellProps } from './SyntheseCell.js'
import { SyntheseSettings } from './SyntheseSettings.js'
import {
  emptyFilter,
  filterActive,
  filterRows,
  columnsOf,
  isEmpty,
  isoDay,
  keepView,
  nextSort,
  outsideList,
  projectsOf,
  readColumns,
  readScope,
  sortRows,
  textOf,
  toNumber,
  viewOf,
  type Filter,
  type Scope,
  type ViewState,
} from './synthese.js'
import { EmptyState } from './ui/EmptyState.js'
import { Failure } from './ui/Failure.js'
import { Notice } from './ui/Notice.js'

const SCOPE_WORDS: Record<Scope, string> = {
  children: 'Direct children',
  subtree: 'Whole depth',
  space: 'Whole space',
}

/** The names of the default columns are the shell's to say, in the reader's language. */
function nameOf(column: Column, defaults: boolean, t: (key: string) => string): string {
  if (defaults && DEFAULT_COLUMNS.includes(column)) {
    return t(column.name.charAt(0).toUpperCase() + column.name.slice(1))
  }
  return column.name
}

function dayText(value: unknown, locale: string | undefined): string {
  const day = isoDay(value)
  if (day === undefined) return textOf(value)
  const at = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(at.getTime())) return day
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(at)
}

function numberText(value: unknown, locale: string | undefined): string {
  const n = toNumber(value)
  return n === undefined ? textOf(value) : new Intl.NumberFormat(locale).format(n)
}

function CellValue({ column, value, locale, t }: {
  readonly column: Column
  readonly value: unknown
  readonly locale: string | undefined
  readonly t: (key: string) => string
}) {
  if (isEmpty(value)) return null
  const text = textOf(value)
  if (column.type === 'number') return <>{numberText(value, locale)}</>
  if (column.type === 'date') return <>{dayText(value, locale)}</>
  if (column.field === 'project-status') {
    return <span className={`adestia-stat adestia-stat--${toneOf(text)}`}>{text}</span>
  }
  return (
    <>
      {text}
      {outsideList(column, value) && <span className="adestia-synthese__mark">{t('outside the list')}</span>}
    </>
  )
}

function Cell({ column, value, locale, t, edit }: {
  readonly column: Column
  readonly value: unknown
  readonly locale: string | undefined
  readonly t: (key: string) => string
  /** Present where the cell may be changed: the column is editable and the project's page can be written. */
  readonly edit?: Omit<SyntheseCellProps, 'column' | 'value' | 'children' | 'numeric' | 't'>
}) {
  const numeric = column.type === 'number'
  const shown = <CellValue column={column} value={value} locale={locale} t={t} />
  if (edit) {
    return <SyntheseCell {...edit} column={column} value={value} numeric={numeric} t={t}>{shown}</SyntheseCell>
  }
  return <td className={numeric ? 'adestia-synthese__num' : undefined}>{shown}</td>
}

function ChipEditor({ column, filter, change, t }: {
  readonly column: Column
  readonly filter: Filter
  readonly change: (next: Filter) => void
  readonly t: (key: string) => string
}) {
  const label = column.name
  if (filter.kind === 'text') {
    return (
      <input
        className="adestia-input adestia-synthese__in"
        type="text"
        aria-label={`${label}: ${t('contains')}`}
        placeholder={t('contains')}
        value={filter.query}
        onChange={(e) => change({ kind: 'text', query: e.target.value })}
      />
    )
  }
  if (filter.kind === 'range') {
    const kind = column.type === 'date' ? 'date' : 'text'
    return (
      <>
        <input
          className="adestia-input adestia-synthese__in"
          type={kind}
          {...(kind === 'text' ? { inputMode: 'decimal' as const } : {})}
          aria-label={`${label}: ${t('from')}`}
          placeholder={t('from')}
          value={filter.from}
          onChange={(e) => change({ ...filter, from: e.target.value })}
        />
        <input
          className="adestia-input adestia-synthese__in"
          type={kind}
          {...(kind === 'text' ? { inputMode: 'decimal' as const } : {})}
          aria-label={`${label}: ${t('to')}`}
          placeholder={t('to')}
          value={filter.to}
          onChange={(e) => change({ ...filter, to: e.target.value })}
        />
      </>
    )
  }
  const toggle = (value: string) =>
    change({
      ...filter,
      values: filter.values.includes(value) ? filter.values.filter((v) => v !== value) : [...filter.values, value],
    })
  return (
    <span className="adestia-synthese__picks" role="group" aria-label={label}>
      {(column.values ?? []).map((value) => (
        <label key={value} className="adestia-synthese__pick">
          <input type="checkbox" checked={filter.values.includes(value)} onChange={() => toggle(value)} />
          {value}
        </label>
      ))}
      <label className="adestia-synthese__pick">
        <input type="checkbox" checked={filter.other} onChange={() => change({ ...filter, other: !filter.other })} />
        {t('Other')}
      </label>
      <label className="adestia-synthese__pick">
        <input type="checkbox" checked={filter.empty} onChange={() => change({ ...filter, empty: !filter.empty })} />
        {t('Empty')}
      </label>
    </span>
  )
}

export function SyntheseLayout({ path, store, fields, markdown, title, children }: LayoutProps) {
  const { entries, t, indexed, indexFailed, locale, fetchImpl, offline, writableFolders, refreshIndex } = useContext(CollectionShell)
  // What a save left, kept until the index shows it (AD-synthese-4: the cell keeps the saved value).
  const [kept, setKept] = useState<{ entries: typeof entries; values: Readonly<Record<string, unknown>> }>({ entries, values: {} })
  const savedValues = kept.entries === entries ? kept.values : {}
  const [view, setView] = useState<ViewState>(() => viewOf(path, store))
  const [adding, setAdding] = useState(false)

  const update = (next: ViewState) => {
    setView(next)
    keepView(path, store, next)
  }

  // What a settings save left, kept until the page the shell hands us is the one it wrote.
  const [applied, setApplied] = useState<{ from: string; markdown: string; scope: Scope }>()
  const mine = applied !== undefined && applied.from === markdown ? applied : undefined
  const pageText = mine ? mine.markdown : markdown
  const scope = mine ? { scope: mine.scope } : readScope(fields['scope'])
  const reading = useMemo(
    () => readColumns(columnsOf(pageText, mine ? undefined : fields['columns'])),
    [pageText, fields, mine],
  )
  const folderOfPage = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
  const settable = fetchImpl !== undefined && (writableFolders ?? []).includes(folderOfPage)
  const columns = reading.columns

  const projects = useMemo(
    () => projectsOf(entries, { path, ...(store ? { store } : {}) }, scope.scope),
    [entries, path, store, scope.scope],
  )
  const shown = useMemo(
    () => sortRows(filterRows(projects, columns, view.filters), columns, view.sort),
    [projects, columns, view],
  )
  const hasFilter = columns.some((c) => view.filters[c.field] && filterActive(view.filters[c.field]!))
  const failed = indexed === false && indexFailed === true
  const loading = indexed === false && !failed

  const count = (n: number) => (n === 1 ? t('1 project') : t('%n projects').replace('%n', String(n)))
  const countText =
    projects.length > shown.length
      ? t('%n of %m projects').replace('%n', String(shown.length)).replace('%m', String(projects.length))
      : count(projects.length)

  // The same path in two stores is two rows with one name: the link says which.
  const route = (entry: { path: string; store?: string | undefined }) => {
    const twin = entries.some((e) => e.path === entry.path && e.store !== entry.store)
    return `#${pageRoute(entry.path, twin ? entry.store : undefined)}`
  }

  const chips = columns.filter((c) => view.filters[c.field])
  const addable = columns.filter((c) => !view.filters[c.field])
  const clear = () => update({ ...view, filters: {} })

  const notices = [
    ...(scope.unknown !== undefined
      ? [t('Unknown scope « %s »: showing direct children').replace('%s', scope.unknown)]
      : []),
    ...reading.unreadable.map(({ index, entry }) =>
      t('Column line %n is unreadable and is left out: %line')
        .replace('%n', String(index))
        .replace('%line', entry.line),
    ),
  ]

  const body = () => {
    if (failed) {
      return <Failure message={t('Something went wrong. Try again.')} onRetry={() => void refreshIndex?.()} t={t} />
    }
    if (loading) return <EmptyState icon="loader-circle" text={t('Loading…')} />
    if (projects.length === 0) {
      return (
        <EmptyState
          icon="folder-open"
          text={scope.scope === 'space' ? t('No project in this space.') : t('No project here.')}
          action={scope.scope === 'space' ? undefined : <span>{t(SCOPE_WORDS[scope.scope])}</span>}
        />
      )
    }
    if (shown.length === 0) {
      return (
        <EmptyState
          icon="search-x"
          text={t('No project matches.')}
          action={
            <button type="button" className="adestia-btn adestia-btn--ghost adestia-btn--sm" onClick={clear}>
              {t('Clear filters')}
            </button>
          }
        />
      )
    }
    return (
      <div className="adestia-synthese__wrap">
        <table className="adestia-synthese__table">
          <thead>
            <tr>
              <th scope="col" aria-sort="none" className="adestia-synthese__name">{t('Name')}</th>
              {columns.map((column) => {
                const sorted = view.sort?.field === column.field ? view.sort.direction : undefined
                return (
                  <th
                    key={column.field}
                    scope="col"
                    aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
                    className={column.type === 'number' ? 'adestia-synthese__num' : undefined}
                  >
                    <button
                      type="button"
                      className="adestia-synthese__sort"
                      onClick={() => update({ ...view, sort: nextSort(view.sort, column.field) })}
                    >
                      <span className="adestia-synthese__label" title={nameOf(column, reading.defaults, t)}>
                        {nameOf(column, reading.defaults, t)}
                      </span>
                      {sorted && (
                        sorted === 'desc'
                          ? <Icon name="arrow-up" className="adestia-synthese__down" />
                          : <Icon name="arrow-up" />
                      )}
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((entry) => (
              <tr key={`${entry.store ?? ''}:${entry.path}`}>
                <td className="adestia-synthese__name">
                  <a href={route(entry)} className="adestia-synthese__link" title={entry.title}>{entry.title}</a>
                </td>
                {columns.map((column) => {
                  const key = `${entry.store ?? ''}\u0000${entry.path}\u0000${column.field}`
                  const value = key in savedValues ? savedValues[key] : entry.fields[column.field]
                  const folder = entry.path.includes('/') ? entry.path.slice(0, entry.path.lastIndexOf('/')) : ''
                  const editable =
                    column.editable && fetchImpl !== undefined && offline !== true && (writableFolders ?? []).includes(folder)
                  return (
                    <Cell
                      key={column.field}
                      column={column}
                      value={value}
                      locale={locale}
                      t={t}
                      {...(editable
                        ? {
                            edit: {
                              fetchImpl,
                              target: { path: entry.path, store: entry.store },
                              saved: (next: string | number | undefined) => {
                                setKept({ entries, values: { ...savedValues, [key]: next } })
                                void refreshIndex?.()
                              },
                            },
                          }
                        : {})}
                    />
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className="adestia-synthese">
      {children}
      {notices.map((notice) => <Notice key={notice} text={notice} />)}
      <div className="adestia-synthese__head">
        <h1 className="adestia-synthese__title" title={title}>{title}</h1>
        {settable && (
          <span className="adestia-synthese__settings">
            <SyntheseSettings
              path={path}
              store={store}
              scope={scope.scope}
              columns={columns}
              unreadable={reading.unreadable.map(({ entry }) => entry)}
              entries={entries}
              offline={offline}
              fetchImpl={fetchImpl}
              t={t}
              reload={refreshIndex}
              saved={(written) => {
                setApplied({ from: markdown, markdown: written.markdown, scope: written.scope })
                void refreshIndex?.()
              }}
            />
          </span>
        )}
      </div>
      <div className="adestia-synthese__bar">
        <span className="adestia-synthese__count" aria-live="polite">{loading || failed ? '' : countText}</span>
        {!loading && projects.length > 0 && (
          <button
            type="button"
            className="adestia-btn"
            aria-expanded={adding}
            onClick={() => setAdding(!adding)}
          >
            <Icon name="search" />{t('Filter')}
          </button>
        )}
        {hasFilter && (
          <button type="button" className="adestia-btn adestia-btn--ghost adestia-btn--sm" onClick={clear}>
            {t('Clear filters')}
          </button>
        )}
      </div>
      {!loading && projects.length > 0 && (adding || chips.length > 0) && (
        <div className="adestia-synthese__chips">
          {chips.map((column) => (
            <span key={column.field} className="adestia-synthese__chip">
              <span className="adestia-synthese__chipname">{nameOf(column, reading.defaults, t)}</span>
              <ChipEditor
                column={column}
                filter={view.filters[column.field]!}
                t={t}
                change={(next) => update({ ...view, filters: { ...view.filters, [column.field]: next } })}
              />
              <button
                type="button"
                className="adestia-synthese__remove"
                aria-label={t('Remove filter') + ': ' + nameOf(column, reading.defaults, t)}
                onClick={() => {
                  const { [column.field]: _gone, ...rest } = view.filters
                  update({ ...view, filters: rest })
                }}
              >
                <Icon name="x" />
              </button>
            </span>
          ))}
          {adding && addable.length > 0 && (
            <select
              className="adestia-select adestia-synthese__add"
              aria-label={t('Filter on a column')}
              value=""
              onChange={(e) => {
                const column = columns.find((c) => c.field === e.target.value)
                if (column) update({ ...view, filters: { ...view.filters, [column.field]: emptyFilter(column) } })
              }}
            >
              <option value="">{t('Filter on a column')}</option>
              {addable.map((column) => (
                <option key={column.field} value={column.field}>{nameOf(column, reading.defaults, t)}</option>
              ))}
            </select>
          )}
        </div>
      )}
      {body()}
    </div>
  )
}
