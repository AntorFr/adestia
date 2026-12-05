/**
 * Table settings (E-synthese-2, B-synthese-3, AD-synthese-2): the sheet that sets a
 * project summary's scope and columns, and writes them into the page's frontmatter.
 *
 * Nothing is applied before Save. Save reads the page (its revision), patches `scope` and
 * `columns` with `writeFrontmatter`, and writes it back through `requestJson`, as a cell does
 * (AD-synthese-4). A column that cannot be written is refused in its row and nothing is sent.
 */

import { useId, useRef, useState } from 'react'

import { readFrontmatter, writeFrontmatter, type Column, type UnreadableColumn } from '@antorfr/adestia-content'

import { Icon } from './Icon.js'
import { jsonInit, requestJson } from './request.js'
import type { IndexEntry } from './sections.js'
import {
  columnLines,
  projectsOf,
  rowOf,
  rowReasons,
  suggestedFields,
  type ColumnDraft,
  type Scope,
} from './synthese.js'
import { Button, Segmented, Sheet, TokenEntry } from './ui/index.js'

const SCOPES: readonly { readonly value: Scope; readonly label: string; readonly help: string }[] = [
  { value: 'children', label: 'Direct children', help: 'Only the projects directly under this page' },
  { value: 'subtree', label: 'Whole depth', help: 'Every project under this page, at any depth' },
  { value: 'space', label: 'Whole space', help: 'Every project of the space' },
]

const TYPES: readonly { readonly value: Column['type']; readonly label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'list', label: 'List' },
]

export interface SyntheseSettingsProps {
  readonly path: string
  readonly store?: string | undefined
  readonly scope: Scope
  /** The columns now in force (the defaults when the page defines none). */
  readonly columns: readonly Column[]
  /** The column lines that do not read: kept as written, no row of their own. */
  readonly unreadable: readonly UnreadableColumn[]
  readonly entries: readonly IndexEntry[]
  readonly offline?: boolean | undefined
  readonly fetchImpl: typeof fetch
  /** Said once the page is written: what it now holds. */
  readonly saved: (written: { readonly markdown: string; readonly scope: Scope }) => void
  /** Read the index and the page again; the sheet then starts afresh from them. */
  readonly reload?: (() => Promise<void> | void) | undefined
  readonly t: (key: string) => string
}

/** The button of the toolbar and the sheet it opens. */
export function SyntheseSettings(props: SyntheseSettingsProps) {
  const [open, setOpen] = useState(false)
  const { t } = props
  return (
    <>
      <Button
        icon="sliders-horizontal"
        className="adestia-btn--fold"
        aria-label={t('Table settings')}
        title={t('Table settings')}
        onClick={() => setOpen(true)}
      >
        <span className="adestia-btn__word">{t('Table settings')}</span>
      </Button>
      {open ? <SettingsSheet {...props} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

type Failure = 'refused' | 'conflict' | 'failed' | undefined

function SettingsSheet({ onClose, reload, ...props }: SyntheseSettingsProps & { readonly onClose: () => void }) {
  // Keyed by the reloads: after a conflict the form mounts afresh from what the page now says.
  const [reloads, setReloads] = useState(0)
  return (
    <Form
      key={reloads}
      {...props}
      onClose={onClose}
      onReload={() => {
        void Promise.resolve(reload?.()).then(() => setReloads((n) => n + 1))
      }}
    />
  )
}

function Form({
  path, store, scope: scopeNow, columns, unreadable, entries, offline, fetchImpl, saved, t, onClose, onReload,
}: Omit<SyntheseSettingsProps, 'reload'> & { readonly onClose: () => void; readonly onReload: () => void }) {
  const ids = useRef(0)
  const [scope, setScope] = useState<Scope>(scopeNow)
  const [rows, setRows] = useState<readonly ColumnDraft[]>(() => columns.map((column) => rowOf(ids.current++, column)))
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<Failure>()
  const [dragged, setDragged] = useState<number>()
  const listId = useId()

  const reasons = rowReasons(rows)
  const suggestions = suggestedFields(projectsOf(entries, { path, ...(store ? { store } : {}) }, scope))
  const sendable = !saving && !offline && failure !== 'refused' && failure !== 'conflict'

  const change = (id: number, patch: Partial<ColumnDraft>) =>
    setRows((all) => all.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  const move = (from: number, to: number) =>
    setRows((all) => {
      if (to < 0 || to >= all.length || from === to) return all
      const next = [...all]
      next.splice(to, 0, next.splice(from, 1)[0]!)
      return next
    })

  const save = async () => {
    if (!sendable) return
    setTried(true)
    if (reasons.size > 0) return
    setSaving(true)
    setFailure(undefined)
    const url = `/api/pages/${path}${store ? `?store=${encodeURIComponent(store)}` : ''}`
    const fail = (kind: Failure) => {
      setSaving(false)
      setFailure(kind)
    }
    const read = await requestJson<{ markdown?: string; revision?: string; editable?: boolean }>(fetchImpl, url, undefined, t)
    if (!read.ok) return fail(read.status === 401 || read.status === 403 ? 'refused' : 'failed')
    const { markdown, revision } = read.data
    if (typeof markdown !== 'string' || read.data.editable === false) return fail('refused')
    const next = writeFrontmatter(markdown, { scope, columns: columnLines(rows, unreadable) })
    if (next === markdown) {
      // Nothing to change, or a block that does not parse (handed back untouched): only the first is a save.
      if (readFrontmatter(markdown).fields['scope'] !== scope) return fail('refused')
      setSaving(false)
      saved({ markdown, scope })
      onClose()
      return
    }
    const write = await requestJson(fetchImpl, url, jsonInit('PUT', { markdown: next, ...(revision ? { revision } : {}) }), t)
    if (!write.ok) {
      return fail(write.status === 409 ? 'conflict' : write.status === 401 || write.status === 403 || write.status === 422 ? 'refused' : 'failed')
    }
    setSaving(false)
    saved({ markdown: next, scope })
    onClose()
  }

  const message =
    failure === 'conflict' ? null
    : failure === 'refused' ? t('Write refused')
    : failure === 'failed' ? t('Something went wrong. Try again.')
    : offline ? t('You are offline.')
    : null

  const chosen = SCOPES.find((one) => one.value === scope)!
  return (
    <Sheet
      open
      title={t('Table settings')}
      onClose={onClose}
      t={t}
      className="adestia-synthese-settings"
      footer={
        <>
          <Button onClick={onClose}>{t('Cancel')}</Button>
          <Button variant="accent" icon="check" disabled={!sendable} onClick={() => void save()}>
            {saving ? t('Saving…') : t('Save')}
          </Button>
        </>
      }
    >
      <form className="adestia-synthese-settings__form" onSubmit={(event) => { event.preventDefault(); void save() }}>
        <div className="adestia-field">
          <span className="adestia-field__label">{t('Scope')}</span>
          <Segmented
            label={t('Scope')}
            value={scope}
            onChange={(value) => setScope(value as Scope)}
            choices={SCOPES.map((one) => ({ value: one.value, label: t(one.label) }))}
          />
          <p className="adestia-field__help">{t(chosen.help)}</p>
        </div>
        <div className="adestia-field">
          <span className="adestia-field__label">{t('Columns')}</span>
          <datalist id={listId}>
            {suggestions.map((key) => <option key={key} value={key} />)}
          </datalist>
          <ol className="adestia-synthese-settings__rows">
            {rows.map((row, index) => {
              const reason = tried ? reasons.get(row.id) : undefined
              const label = row.name.trim() || row.field.trim() || `${t('Column')} ${index + 1}`
              return (
                <li
                  key={row.id}
                  className={`adestia-synthese-settings__row${reason ? ' adestia-synthese-settings__row--refused' : ''}`}
                  role="group"
                  aria-label={label}
                  onDragOver={(event) => { if (dragged !== undefined) event.preventDefault() }}
                  onDrop={(event) => {
                    event.preventDefault()
                    if (dragged !== undefined) move(rows.findIndex((one) => one.id === dragged), index)
                    setDragged(undefined)
                  }}
                >
                  <span
                    className="adestia-synthese-settings__grip"
                    draggable
                    aria-hidden="true"
                    onDragStart={(event) => { event.dataTransfer.effectAllowed = 'move'; setDragged(row.id) }}
                    onDragEnd={() => setDragged(undefined)}
                  >
                    <Icon name="grip-vertical" />
                  </span>
                  <input
                    className="adestia-input adestia-synthese-settings__field"
                    type="text"
                    list={listId}
                    aria-label={t('Field')}
                    title={row.field}
                    value={row.field}
                    disabled={saving}
                    onChange={(event) => change(row.id, { field: event.currentTarget.value })}
                  />
                  <input
                    className="adestia-input adestia-synthese-settings__name"
                    type="text"
                    aria-label={t('Name')}
                    title={row.name}
                    value={row.name}
                    disabled={saving}
                    onChange={(event) => change(row.id, { name: event.currentTarget.value })}
                  />
                  <select
                    className="adestia-select adestia-synthese-settings__type"
                    aria-label={t('Type')}
                    value={row.type}
                    disabled={saving}
                    onChange={(event) => change(row.id, { type: event.currentTarget.value as Column['type'] })}
                  >
                    {TYPES.map((one) => <option key={one.value} value={one.value}>{t(one.label)}</option>)}
                  </select>
                  <label className="adestia-synthese-settings__edit">
                    <input
                      type="checkbox"
                      role="switch"
                      className="adestia-toggle"
                      checked={row.editable}
                      disabled={saving}
                      onChange={(event) => change(row.id, { editable: event.currentTarget.checked })}
                    />
                    {t('Editable')}
                  </label>
                  <span className="adestia-synthese-settings__moves">
                    <Button small variant="ghost" icon="arrow-up" aria-label={t('Move up')} disabled={saving || index === 0} onClick={() => move(index, index - 1)} />
                    <Button small variant="ghost" icon="chevron-down" aria-label={t('Move down')} disabled={saving || index === rows.length - 1} onClick={() => move(index, index + 1)} />
                    <Button small variant="ghost" icon="trash-2" aria-label={t('Remove column')} disabled={saving} onClick={() => setRows((all) => all.filter((one) => one.id !== row.id))} />
                  </span>
                  {row.type === 'list' ? (
                    <div className="adestia-synthese-settings__values">
                      <TokenEntry
                        values={row.values}
                        label={t('Values')}
                        t={t}
                        disabled={saving}
                        error={reason === 'Add at least one value' ? t(reason) : undefined}
                        onChange={(values) => change(row.id, { values })}
                      />
                    </div>
                  ) : null}
                  {reason && reason !== 'Add at least one value' ? (
                    <p className="adestia-field__error adestia-synthese-settings__reason" role="alert">
                      <Icon name="circle-alert" />{t(reason)}
                    </p>
                  ) : null}
                </li>
              )
            })}
          </ol>
          <Button
            small
            icon="plus"
            disabled={saving}
            onClick={() => setRows((all) => [...all, { id: ids.current++, field: '', name: '', type: 'text', values: [], editable: false }])}
          >
            {t('Add column')}
          </Button>
        </div>
        {failure === 'conflict' ? (
          <p className="adestia-folder-settings__error" role="alert">
            {t('This page changed. Reload')}{' '}
            <Button small onClick={onReload}>{t('Reload')}</Button>
          </p>
        ) : message ? (
          <p className="adestia-folder-settings__error" role="alert">{message}</p>
        ) : null}
      </form>
    </Sheet>
  )
}
