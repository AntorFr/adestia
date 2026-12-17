/**
 * The inline editable cell of the project summary (E-synthese-1, AD-synthese-4).
 *
 * At rest it is the value; a click opens its control (an input, or the column's
 * list). Enter or blur confirms, Escape cancels. The column validates before
 * anything leaves: a refusal keeps the control open with its reason under it and
 * sends nothing. A save reads the project's page, patches its frontmatter and
 * writes it back with the revision it read — through `requestJson`, like any page.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react'

import { writeFrontmatter, type Column } from '@antorfr/adestia-content'

import { Icon } from './Icon.js'
import { useMobile } from './useMobile.js'
import { jsonInit, requestJson } from './request.js'
import { draftOf, validateCell } from './synthese.js'

export interface CellTarget {
  readonly path: string
  readonly store?: string | undefined
}

type Failure = 'refused' | 'conflict' | 'failed'

export interface SyntheseCellProps {
  readonly column: Column
  readonly target: CellTarget
  /** The stored value, as the index holds it. */
  readonly value: unknown
  /** The cell at rest: what the reader sees. */
  readonly children: ReactNode
  readonly numeric?: boolean
  readonly fetchImpl: typeof fetch
  readonly t: (key: string) => string
  /** Said once the page is written, with the value now stored; the layout keeps it until the index catches up. */
  readonly saved: (value: string | number | undefined) => void
}

export function SyntheseCell({ column, target, value, children, numeric, fetchImpl, t, saved }: SyntheseCellProps) {
  const mobile = useMobile()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [reason, setReason] = useState<string>()
  const [failure, setFailure] = useState<Failure>()
  const [saving, setSaving] = useState(false)
  const control = useRef<HTMLInputElement & HTMLSelectElement>(null)
  const settled = useRef(false)

  useEffect(() => {
    if (editing) control.current?.focus()
  }, [editing])

  const open = () => {
    if (saving) return
    settled.current = false
    setDraft(draftOf(column, value))
    setReason(undefined)
    setFailure(undefined)
    setEditing(true)
  }

  const close = () => {
    settled.current = true
    setEditing(false)
    setReason(undefined)
  }

  const commit = async (raw: string) => {
    if (saving || settled.current) return
    const check = validateCell(column, raw)
    if (!check.ok) {
      setReason(t(check.reason))
      return
    }
    setReason(undefined)
    const unchanged =
      check.value === undefined ? draftOf(column, value) === '' : draftOf(column, value) === String(check.value)
    if (unchanged) {
      close()
      return
    }
    setSaving(true)
    setFailure(undefined)
    const qualifier = target.store ? `?store=${encodeURIComponent(target.store)}` : ''
    const url = `/api/pages/${target.path}${qualifier}`
    const fail = (kind: Failure) => {
      setSaving(false)
      setFailure(kind)
      setEditing(false)
    }
    const read = await requestJson<{ markdown?: string; revision?: string; editable?: boolean }>(fetchImpl, url, undefined, t)
    if (!read.ok) return fail(read.status === 401 || read.status === 403 ? 'refused' : 'failed')
    const { markdown, revision } = read.data
    if (typeof markdown !== 'string' || read.data.editable === false) return fail('refused')
    const next = writeFrontmatter(markdown, { [column.field]: check.value })
    // A block that does not parse is handed back untouched: nothing was written, say so.
    if (next === markdown && check.value !== undefined) return fail('refused')
    const write = await requestJson(
      fetchImpl,
      url,
      jsonInit('PUT', { markdown: next, ...(revision ? { revision } : {}) }),
      t,
    )
    if (!write.ok) {
      return fail(write.status === 409 ? 'conflict' : write.status === 401 || write.status === 403 || write.status === 422 ? 'refused' : 'failed')
    }
    setSaving(false)
    close()
    saved(check.value)
  }

  const message =
    failure === 'conflict' ? t('This page changed. Reload')
    : failure === 'refused' ? t('Write refused')
    : failure === 'failed' ? t('Something went wrong. Try again.')
    : undefined

  const label = column.name
  // On a phone there is no hover: the control is always drawn, and takes the focus as a click would.
  const live = editing || mobile
  const shownDraft = editing ? draft : draftOf(column, value)
  const onFocus = () => { if (!editing) open() }
  const common = {
    ref: control,
    'aria-label': label,
    'aria-invalid': reason !== undefined ? true : undefined,
    disabled: saving,
  }

  return (
    <td className={`adestia-synthese__cell${numeric ? ' adestia-synthese__num' : ''}${reason ? ' adestia-synthese__cell--refused' : ''}`}>
      {live ? (
        <>
          {column.type === 'list' ? (
            <select
              {...common}
              className="adestia-input adestia-synthese__control"
              value={(column.values ?? []).includes(shownDraft) ? shownDraft : ''}
              onFocus={onFocus}
              onChange={(e) => {
                setDraft(e.target.value)
                void commit(e.target.value)
              }}
              onBlur={() => close()}
              onKeyDown={(e) => { if (e.key === 'Escape') close() }}
            >
              <option value="">{''}</option>
              {(column.values ?? []).map((one) => <option key={one} value={one}>{one}</option>)}
            </select>
          ) : (
            <input
              {...common}
              className="adestia-input adestia-synthese__control"
              type="text"
              inputMode={column.type === 'number' ? 'decimal' : undefined}
              placeholder={column.type === 'date' ? t('YYYY-MM-DD') : undefined}
              value={shownDraft}
              onFocus={onFocus}
              onChange={(e) => { setDraft(e.target.value); setReason(undefined) }}
              onBlur={(e) => { if (reason === undefined) void commit(e.target.value) }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); void commit(e.currentTarget.value) }
                if (e.key === 'Escape') close()
              }}
            />
          )}
          {saving && <Icon name="loader-circle" className="adestia-synthese__spin" />}
          {reason && (
            <span className="adestia-synthese__reason" role="alert">
              <Icon name="circle-alert" />{reason}
            </span>
          )}
          {!editing && message && (
            <span className="adestia-synthese__reason" role="alert">
              <Icon name="circle-alert" />{message}
            </span>
          )}
        </>
      ) : (
        <>
          <button
            type="button"
            className="adestia-synthese__edit"
            aria-label={`${label}: ${t('Edit')}`}
            onClick={open}
          >
            {children}
          </button>
          {message && (
            <span className="adestia-synthese__reason" role="alert">
              <Icon name="circle-alert" />{message}
            </span>
          )}
        </>
      )}
    </td>
  )
}
