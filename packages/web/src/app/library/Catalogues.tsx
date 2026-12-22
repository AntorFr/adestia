/**
 * E-42, the catalogues window: the repositories to look in, never mixed with components.
 *
 * Adding validates the declaration only (the server does not fetch), so an address that
 * answers nothing is accepted and its row says so at the first failed listing. A catalogue
 * is removed immediately when nothing imported comes from it, and refused with the list
 * otherwise.
 */

import { useEffect, useState } from 'react'

import { jsonInit, requestJson } from '../request.js'
import { Button, EmptyState, Field, Loading, SettingRow, Sheet } from '../ui/index.js'
import { ReadFailure } from '../ui/ReadFailure.js'
import { CatalogueRow } from './CatalogueRow.js'
import { useOverview } from './useLibrary.js'

export interface CataloguesProps {
  readonly open: boolean
  readonly onClose: () => void
  /** A catalogue was added, set or removed: the screen under the window reads again. */
  readonly onChanged: () => void
  readonly fetchImpl?: typeof fetch
  readonly offline?: boolean
  /** From an entry in another repository (E-41): the form opens with these values; Annuler returns to E-41. */
  readonly prefill?: { readonly repo: string; readonly ref: string } | undefined
  /** Annuler of a prefilled form, or the window closed: back to E-41. */
  readonly onCancelPrefill?: () => void
  readonly t?: (key: string) => string
}

/** An address is one word with a path in it: `github.com/team/catalogue`, a URL, a local path. */
export const looksLikeRepo = (value: string): boolean => /^[^\s-]\S*[/:]\S+$/.test(value.trim())

export function Catalogues({ open, onClose, onChanged, fetchImpl = fetch, offline = false, prefill, onCancelPrefill, t = (key) => key }: CataloguesProps) {
  const overview = useOverview(fetchImpl, t, open)
  const [adding, setAdding] = useState(false)
  const [repo, setRepo] = useState('')
  const [token, setToken] = useState('')
  const [ref, setRef] = useState('main')
  const [auto, setAuto] = useState(false)
  const [addressError, setAddressError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)
  const [working, setWorking] = useState<string | undefined>()
  const [refused, setRefused] = useState<Readonly<Record<string, readonly string[]>>>({})
  const [problem, setProblem] = useState<string | undefined>()

  // A prefilled opening starts the form with the entry's address and branch.
  useEffect(() => {
    if (!open || prefill === undefined) return
    setAdding(true)
    setRepo(prefill.repo)
    setRef(prefill.ref)
  }, [open, prefill])

  const catalogues = overview.data?.catalogues ?? []
  const imports = overview.data?.imports ?? []
  // No catalogue: the form is open, there is nothing else to do.
  const formOpen = adding || (overview.read.status === 'ready' && catalogues.length === 0)

  const reset = () => {
    setAdding(false)
    setRepo('')
    setToken('')
    setRef('main')
    setAuto(false)
    setAddressError(undefined)
    setFormError(undefined)
  }

  async function add() {
    setFormError(undefined)
    if (!looksLikeRepo(repo)) {
      setAddressError(t('A repository address is needed, for example github.com/team/catalogue.'))
      return
    }
    setAddressError(undefined)
    setSaving(true)
    const result = await requestJson<unknown>(
      fetchImpl,
      '/api/instruction-catalogues',
      jsonInit('POST', {
        repo: repo.trim(),
        ref: ref.trim() === '' ? 'main' : ref.trim(),
        ...(token.trim() !== '' ? { token: token.trim() } : {}),
        autoUpdate: auto,
      }),
      t,
    )
    setSaving(false)
    if (!result.ok) {
      setFormError(result.status === 0 ? t('The server is not responding') : result.error)
      return
    }
    const returning = prefill !== undefined
    reset()
    onChanged()
    void overview.reload()
    // Back in E-41: the new catalogue's components are listed there.
    if (returning) onCancelPrefill?.()
  }

  async function setAutoUpdate(id: string, on: boolean) {
    setWorking(id)
    setProblem(undefined)
    const result = await requestJson<unknown>(fetchImpl, `/api/instruction-catalogues/${encodeURIComponent(id)}`, jsonInit('PATCH', { autoUpdate: on }), t)
    setWorking(undefined)
    if (!result.ok) setProblem(result.status === 0 ? t('The server is not responding') : result.error)
    else {
      onChanged()
      await overview.reload()
    }
  }

  async function remove(id: string) {
    setWorking(id)
    setProblem(undefined)
    const result = await requestJson<{ components?: readonly { name: string }[] }>(
      fetchImpl,
      `/api/instruction-catalogues/${encodeURIComponent(id)}`,
      jsonInit('DELETE'),
      t,
    )
    setWorking(undefined)
    if (result.ok) {
      setRefused(({ [id]: _gone, ...rest }) => rest)
      onChanged()
      await overview.reload()
      return
    }
    const components = (result.data as { components?: readonly { name: string }[] } | undefined)?.components
    if (result.status === 409 && components) setRefused((current) => ({ ...current, [id]: components.map((entry) => entry.name) }))
    else setProblem(result.status === 0 ? t('The server is not responding') : result.error)
  }

  return (
    <Sheet
      open={open}
      title={t('Catalogues')}
      onClose={() => {
        if (prefill !== undefined) reset()
        onClose()
      }}
      className="adestia-catalogues-sheet"
      footer={<Button onClick={onClose}>{t('Close')}</Button>}
      t={t}
    >
      <p className="adestia-catalogues__lede">{t('The repositories to look in for components to import.')}</p>
      {overview.read.status === 'loading' && <Loading t={t} />}
      {overview.read.status === 'failed' && (
        <ReadFailure message={overview.read.error ?? ''} httpStatus={overview.read.httpStatus} onRetry={overview.retry} t={t} />
      )}
      {overview.read.status === 'ready' && (
        <>
          {catalogues.length === 0 && <EmptyState icon="git-branch" text={t('No catalogue declared.')} />}
          {catalogues.length > 0 && (
            <ul className="adestia-catrows">
              {catalogues.map((catalogue) => (
                <CatalogueRow
                  key={catalogue.id}
                  catalogue={catalogue}
                  used={imports.filter((row) => row.catalogue === catalogue.id).map((row) => row.name)}
                  offline={offline}
                  busy={working === catalogue.id}
                  refusal={refused[catalogue.id]}
                  onAutoUpdate={(on) => void setAutoUpdate(catalogue.id, on)}
                  onRemove={() => void remove(catalogue.id)}
                  t={t}
                />
              ))}
            </ul>
          )}
          {problem !== undefined && <p className="adestia-catalogues__error" role="alert">{problem}</p>}

          {!formOpen && (
            <Button icon="plus" disabled={offline} onClick={() => setAdding(true)}>
              {t('Add a catalogue')}
            </Button>
          )}
          {formOpen && (
            <form
              className="adestia-catalogues__form"
              onSubmit={(event) => {
                event.preventDefault()
                void add()
              }}
            >
              <h3 className="adestia-igroup__title">{t('Add a catalogue')}</h3>
              <Field label={t('Repository address')} {...(addressError ? { error: addressError } : {})}>
                <input className="adestia-input" value={repo} placeholder="github.com/team/catalogue" onChange={(event) => setRepo(event.target.value)} />
              </Field>
              <Field label={t('Access token')} help={t('Optional.')}>
                <input className="adestia-input" type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} />
              </Field>
              <Field label={t('Branch')}>
                <input className="adestia-input" value={ref} onChange={(event) => setRef(event.target.value)} />
              </Field>
              <SettingRow label={t('Install updates by themselves')} help={t('Otherwise Adestia flags them, and you choose when to install them.')}>
                {({ labelId, helpId }) => (
                  <input
                    type="checkbox"
                    role="switch"
                    className="adestia-toggle"
                    checked={auto}
                    aria-labelledby={labelId}
                    {...(helpId ? { 'aria-describedby': helpId } : {})}
                    onChange={(event) => setAuto(event.target.checked)}
                  />
                )}
              </SettingRow>
              {formError !== undefined && <p className="adestia-catalogues__error" role="alert">{formError}</p>}
              <div className="adestia-catalogues__formfoot">
                {(catalogues.length > 0 || prefill !== undefined) && (
                  <Button
                    onClick={() => {
                      reset()
                      if (prefill !== undefined) onCancelPrefill?.()
                    }}
                  >
                    {t('Cancel')}
                  </Button>
                )}
                <Button type="submit" variant="accent" busy={saving} disabled={offline || saving}>
                  {t('Add')}
                </Button>
              </div>
            </form>
          )}
        </>
      )}
    </Sheet>
  )
}
