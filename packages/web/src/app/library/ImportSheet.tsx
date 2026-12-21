/**
 * E-41, the import sheet: what the catalogues offer, one component's detail, **Importer**.
 *
 * A short sheet (full screen on a phone) over E-11. It reads the catalogues, then each
 * catalogue's components together; one that fails says so alone, the others are listed.
 * The server answers, the sheet only says: a name taken by a file of the owner's makes
 * **Importer** inert with the reason, and nothing is written before the server has refused or
 * accepted the whole.
 */

import { useEffect, useMemo, useState } from 'react'

import { Icon } from '../Icon.js'
import { jsonInit, requestJson } from '../request.js'
import { Button, EmptyState, Loading, Notice, Segmented, Sheet } from '../ui/index.js'
import { ReadFailure } from '../ui/ReadFailure.js'
import { MemberList } from './MemberList.js'
import { KIND_ICON, KIND_WORD, componentUrl, countsLine, fold, type Offer } from './model.js'
import { PickRow } from './PickRow.js'
import { BeforeImport } from './Programs.js'
import { useListings, useOverview } from './useLibrary.js'

export interface ImportSheetProps {
  readonly open: boolean
  readonly onClose: () => void
  /** Something was imported: the screen under the sheet reads again. */
  readonly onChanged: () => void
  /** « Ajouter un catalogue » and « Gérer les catalogues… » open E-42. */
  readonly onManage: () => void
  readonly fetchImpl?: typeof fetch
  readonly offline?: boolean
  readonly t?: (key: string) => string
}

interface Opened {
  readonly catalogue: string
  readonly offer: Offer
}

const ALL = '*'

/** « Vous avez déjà un agent nommé X, … » — one wording for the three kinds. */
export function takenNotice(offer: Offer, t: (key: string) => string): string {
  const taken = offer.nameTaken[0]
  if (taken === undefined) return ''
  if (offer.kind === 'instruction' || (taken.kind !== 'skill' && taken.kind !== 'agent' && taken.kind !== 'rule')) {
    const file = taken.path.split('/').at(-1) ?? taken.path
    return t('You already have your own %f, and this catalogue brings one. Rename or remove yours to import.').replace('%f', file)
  }
  const sentence =
    taken.kind === 'agent'
      ? 'You already have an agent named %n, and this %k brings one of the same name. Two agents cannot share a name: rename yours to import.'
      : taken.kind === 'skill'
        ? 'You already have a skill named %n, and this %k brings one of the same name. Two skills cannot share a name: rename yours to import.'
        : 'You already have a rule named %n, and this %k brings one of the same name. Two rules cannot share a name: rename yours to import.'
  return t(sentence)
    .replace('%n', taken.name)
    .replace('%k', t(offer.kind === 'plugin' ? 'plugin' : 'component'))
}

export function ImportSheet({ open, onClose, onChanged, onManage, fetchImpl = fetch, offline = false, t = (key) => key }: ImportSheetProps) {
  const overview = useOverview(fetchImpl, t, open)
  const catalogues = useMemo(() => overview.data?.catalogues ?? [], [overview.data])
  const ids = useMemo(() => catalogues.map((catalogue) => catalogue.id), [catalogues])
  const { listings, retry, reload } = useListings(fetchImpl, t, ids, open && overview.read.status === 'ready')

  const [chip, setChip] = useState(ALL)
  const [query, setQuery] = useState('')
  const [opened, setOpened] = useState<Opened | undefined>()
  const [busy, setBusy] = useState<string | undefined>()
  const [failed, setFailed] = useState<{ readonly key: string; readonly reason: string } | undefined>()
  // The switches of « Avant d'importer » (off by default), and the programs the server refused after an import.
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  const [refused, setRefused] = useState<readonly string[]>([])

  // A sheet reopened starts at its list, not where it was left.
  useEffect(() => {
    if (open) return
    setOpened(undefined)
    setQuery('')
    setChip(ALL)
    setFailed(undefined)
    setChosen(new Set())
    setRefused([])
  }, [open])

  const keyOf = (catalogue: string, offer: Offer) => `${catalogue}/${offer.kind}/${offer.name}`

  async function doImport(catalogue: string, offer: Offer) {
    const key = keyOf(catalogue, offer)
    setBusy(key)
    setFailed(undefined)
    // Only the opened offer has switches: a row imported from the list asks nothing.
    const programs = opened && opened.catalogue === catalogue && opened.offer.name === offer.name && opened.offer.kind === offer.kind ? [...chosen] : []
    const result = await requestJson<{ programs?: readonly { readonly server: string; readonly refusal?: string }[] }>(
      fetchImpl,
      componentUrl(catalogue, offer.kind, offer.name),
      programs.length > 0 ? jsonInit('PUT', { programs }) : jsonInit('PUT'),
      t,
    )
    setBusy(undefined)
    if (result.ok) {
      setRefused((result.data.programs ?? []).filter((entry) => entry.refusal !== undefined).map((entry) => entry.server))
      reload(catalogue)
      onChanged()
      return
    }
    // A taken name is shown by the notice once the listing says so; any other refusal says its reason.
    if (result.status === 409 && result.error === 'name-taken') {
      reload(catalogue)
      return
    }
    setFailed({ key, reason: result.status === 0 ? t('The server is not responding') : result.error })
  }

  const wanted = fold(query.trim())
  const shown = catalogues.filter((catalogue) => chip === ALL || catalogue.id === chip)
  const matching = (offer: Offer) =>
    wanted === '' || fold(`${offer.name} ${offer.description} ${offer.kind}`).includes(wanted)

  // The opened offer, as the latest listing has it (an import flips `imported`).
  const current = opened
    ? (() => {
        const listing = listings[opened.catalogue]
        const found = listing?.status === 'ready' ? listing.offers.find((offer) => offer.kind === opened.offer.kind && offer.name === opened.offer.name) : undefined
        return found ?? opened.offer
      })()
    : undefined

  const body = () => {
    if (overview.read.status === 'loading') return <Loading t={t} />
    if (overview.read.status === 'failed') {
      return <ReadFailure message={overview.read.error ?? ''} httpStatus={overview.read.httpStatus} onRetry={overview.retry} t={t} />
    }
    if (catalogues.length === 0) {
      return (
        <EmptyState
          icon="git-branch"
          text={t('No catalogue')}
          action={<Button variant="accent" onClick={onManage}>{t('Add a catalogue')}</Button>}
        />
      )
    }
    if (opened && current) return detail(opened.catalogue, current)

    const everyReady = shown.every((catalogue) => listings[catalogue.id]?.status === 'ready')
    const total = shown.reduce((sum, catalogue) => {
      const listing = listings[catalogue.id]
      return sum + (listing?.status === 'ready' ? listing.offers.filter(matching).length : 0)
    }, 0)
    return (
      <>
        <div className="adestia-import__tools">
          <div className="adestia-instructions__searchbox">
            <Icon name="search" />
            <input
              type="search"
              className="adestia-input adestia-instructions__search"
              value={query}
              placeholder={t('Search components')}
              aria-label={t('Search components')}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <Segmented
            label={t('Catalogue')}
            value={chip}
            onChange={setChip}
            choices={[{ value: ALL, label: t('All catalogues') }, ...catalogues.map((catalogue) => ({ value: catalogue.id, label: catalogue.id }))]}
          />
        </div>
        {shown.map((catalogue) => {
          const listing = listings[catalogue.id] ?? { status: 'loading' as const }
          return (
            <section key={catalogue.id} className="adestia-import__group" aria-label={catalogue.id}>
              <h3 className="adestia-igroup__title">{catalogue.id}</h3>
              {listing.status === 'loading' && <p className="adestia-import__reading" role="status"><Icon name="loader-circle" className="adestia-icon--spin" />{t('Reading the repository…')}</p>}
              {listing.status === 'failed' && (
                <ReadFailure message={listing.error} httpStatus={listing.httpStatus} onRetry={() => retry(catalogue.id)} t={t} />
              )}
              {listing.status === 'ready' && listing.offers.length === 0 && (
                <EmptyState
                  icon="package"
                  text={t('No component found in this repository.')}
                  action={<Button onClick={onManage}>{t('Manage catalogues…')}</Button>}
                />
              )}
              {listing.status === 'ready' && listing.offers.length > 0 && (
                <ul className="adestia-import__list">
                  {listing.offers.filter(matching).map((offer) => {
                    const key = keyOf(catalogue.id, offer)
                    return (
                      <PickRow
                        key={key}
                        offer={offer}
                        busy={busy === key}
                        offline={offline}
                        onOpen={() => setOpened({ catalogue: catalogue.id, offer })}
                        onImport={() => void doImport(catalogue.id, offer)}
                        t={t}
                      >
                        {failed?.key === key && <p className="adestia-import__failed" role="alert">{failedText(failed.reason)}</p>}
                      </PickRow>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
        {everyReady && total === 0 && shown.some((catalogue) => (listings[catalogue.id] as { offers: readonly Offer[] }).offers.length > 0) && (
          <EmptyState icon="search" text={t('No component matches.')} />
        )}
      </>
    )
  }

  const failedText = (reason: string) => t('The import failed: %r. Nothing was put down.').replace('%r', reason)

  function detail(catalogue: string, offer: Offer) {
    const key = keyOf(catalogue, offer)
    const taken = offer.nameTaken.length > 0
    const counts = offer.kind === 'instruction' ? '' : countsLine(offer.counts, t)
    return (
      <div className="adestia-import__detail">
        <header className="adestia-import__dhead">
          <Icon name={KIND_ICON[offer.kind] ?? 'package'} />
          <div>
            <h3 className="adestia-import__dname">{offer.name}</h3>
            <p className="adestia-import__dmeta">
              {[t(KIND_WORD[offer.kind] ?? offer.kind), catalogue, offer.version ? `v${offer.version}` : ''].filter(Boolean).join(' · ')}
            </p>
          </div>
        </header>
        {offer.description !== '' && <p className="adestia-import__about">{offer.description}</p>}
        {taken && <Notice text={takenNotice(offer, t)} />}
        {offer.kind !== 'instruction' && offer.members.length > 0 && (
          <section className="adestia-import__section">
            <h4 className="adestia-igroup__title">{t('What it brings')}</h4>
            {counts !== '' && <p className="adestia-import__counts">{counts}</p>}
            <MemberList members={offer.members} t={t} />
          </section>
        )}
        {!offer.imported && (
          <BeforeImport
            kind={offer.kind}
            programs={offer.programs ?? []}
            hooks={offer.hooks ?? []}
            chosen={chosen}
            onChoose={(server, on) =>
              setChosen((held) => {
                const next = new Set(held)
                if (on) next.add(server)
                else next.delete(server)
                return next
              })
            }
            disabled={offline || busy !== undefined}
            t={t}
          />
        )}
        {failed?.key === key && <p className="adestia-import__failed" role="alert">{failedText(failed.reason)}</p>}
        {refused.map((server) => (
          <p key={server} className="adestia-import__failed" role="alert">
            {t('Imported without the program %s: a server of that name already exists among your MCP servers.').replace('%s', server)}
          </p>
        ))}
      </div>
    )
  }

  const footer =
    opened && current ? (
      <div className="adestia-import__foot">
        <Button onClick={() => setOpened(undefined)}>{t('Back')}</Button>
        {current.imported ? (
          <span className="adestia-pick__done">
            <Icon name="check" />
            {t('Imported')}
          </span>
        ) : (
          <Button
            variant="accent"
            icon="download"
            busy={busy === keyOf(opened.catalogue, current)}
            disabled={offline || busy !== undefined || current.nameTaken.length > 0}
            onClick={() => void doImport(opened.catalogue, current)}
          >
            {busy === keyOf(opened.catalogue, current) ? t('Importing…') : t('Import')}
          </Button>
        )}
      </div>
    ) : undefined

  return (
    <Sheet open={open} title={t('Import')} onClose={onClose} className="adestia-import" footer={footer} t={t}>
      {body()}
    </Sheet>
  )
}
