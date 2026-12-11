/**
 * One section, opened.
 *
 * What it replaced: a bare heading over a flat list of links — the landing
 * canvas's old failing, one level down. A section screen has the same job as
 * the home: say where you are, then let you scan rather than read.
 *
 * So it wears the same clothes: a header carrying the section's own livery,
 * mosaics of cards rather than rows, and a meta line under each title that
 * says something TRUE about the page — its status if it declares one, its
 * category, its role. Pages that declare nothing get a card with a title,
 * which is honest; inventing a subtitle would be worse than the flat list.
 *
 * Rooms come before pages, and finished things fold away at the bottom: what
 * leads somewhere else, then what is live, then what is done.
 */

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'

import { isFinished, toneOf } from '@antorfr/adestia-content'

import type { IndexEntry, SectionTile, StoreInfo } from './sections.js'
import { Icon } from './Icon.js'
import { knownIcon } from './icons.js'
import { EmptyState } from './ui/EmptyState.js'
import { FolderAttachments } from './FolderAttachments.js'
import { Loading } from './ui/Loading.js'
import { pagesIn, subsectionsOf, type FolderSettingsMap } from './sections.js'

export interface SectionProps {
  readonly path: string
  readonly title: string
  /** The section's own icon and hue, from its index page. */
  readonly tile?: SectionTile
  readonly entries: readonly IndexEntry[]
  /** The stores this instance composes. Empty when there is only one. */
  readonly stores?: readonly StoreInfo[]
  readonly openSection: (path: string) => void
  readonly openPage: (path: string, store?: string, editing?: boolean) => void
  /** False until the shell's index has answered: the empty state waits for it. */
  readonly ready?: boolean
  /** The shell's translator; identity in English. */
  readonly t?: (key: string) => string
  /** A control for the header's right edge (E-3's New from template); drawn only when given. */
  readonly headerAction?: ReactNode
  /** A line under the header (B-35: pages that still point to the old name). */
  readonly notice?: ReactNode
  /** Every folder the stores hold, empty ones included. */
  readonly folders?: readonly string[]
  readonly folderSettings?: FolderSettingsMap
  /** What fills an empty folder: the creation entries as buttons. */
  readonly emptyAction?: ReactNode
  /** The shell's fetch, for the Attachments brick. */
  readonly fetchImpl?: typeof fetch
  readonly locale?: string
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined
}

function statusOf(entry: IndexEntry): string | undefined {
  return text(entry.fields['status']) ?? text(entry.fields['statut'])
}

function tagsOf(entry: IndexEntry): readonly string[] {
  const raw = entry.fields['tags']
  return Array.isArray(raw) ? raw.map(String).filter(Boolean) : []
}

/**
 * The facet a section is filtered by.
 *
 * Whichever of status / role / cat its pages actually declare, in that order:
 * a section of contacts filters by role, one of projects by status. Chosen
 * from the CONTENT rather than configured, so a new kind of section needs no
 * entry anywhere.
 */
function facetKeyOf(pages: readonly IndexEntry[]): string | undefined {
  for (const key of ['status', 'role', 'cat']) {
    if (pages.some((entry) => text(entry.fields[key]))) return key
  }
  return undefined
}

function hueVar(hue: string | undefined): Record<string, string> {
  return hue ? { '--tile-color': `var(--adestia-hue-${hue}, var(--accent))` } : {}
}

/**
 * A page, as a card.
 *
 * The foot is where a page says what it is without being opened: its status
 * as a coloured pill (the dot carries the colour, so the meaning survives for
 * anyone who cannot rely on hue alone — the word is always written out), its
 * role, and up to three tags. Three, because a card with nine chips is a card
 * nobody scans; the rest are still on the page itself.
 */
function PageCard({
  entry,
  store,
  suffixed,
  onOpen,
}: {
  readonly entry: IndexEntry
  /** The store this copy comes from — absent when nothing needs marking. */
  readonly store?: StoreInfo
  /** True when another store carries the same name, so the title must say which. */
  readonly suffixed?: boolean
  readonly onOpen: () => void
}) {
  const status = statusOf(entry)
  const role = text(entry.fields['role'])
  const tags = tagsOf(entry).slice(0, 3)
  const hasFoot = status !== undefined || role !== undefined || tags.length > 0

  return (
    <li>
      <button
        type="button"
        className={`adestia-card${store ? ' adestia-card--store' : ''}`}
        onClick={onOpen}
        {...(store
          ? { style: { '--store-color': `var(--adestia-hue-${store.hue ?? 'gris'})` } as CSSProperties }
          : {})}
      >
        {/* Provenance is drawn ON the card, never in its foot: the foot
            belongs to status and tags, and a chip filed among them stops
            being distinguishable the moment a card carries three. Two letters
            rather than a coloured dot — the dot is the status vocabulary, and
            a hue alone is not a label. */}
        {store && <span className="adestia-card__store">{store.label.slice(0, 2)}</span>}
        <span className="adestia-card__title">
          {entry.title}
          {suffixed && store ? ` (${store.label})` : ''}
        </span>
        {hasFoot && (
          <span className="adestia-card__foot">
            {status && (
              <span className={`adestia-stat adestia-stat--${toneOf(status)}`}>{status}</span>
            )}
            {role && <span className="adestia-tag">{role}</span>}
            {tags.map((tag) => (
              <span key={tag} className="adestia-tag">
                #{tag}
              </span>
            ))}
          </span>
        )}
      </button>
    </li>
  )
}

function RoomCard({
  room,
  stores,
  onOpen,
  t,
}: {
  readonly room: SectionTile
  /** To turn the room's store id into the mark a card would wear. */
  readonly stores: readonly StoreInfo[]
  readonly onOpen: () => void
  readonly t: (key: string) => string
}) {
  // A room is a folder, and folders are where a trip or a project lives — so
  // it wears provenance for the same reason a card does. The default store's
  // rooms wear nothing: absence is its mark.
  const from = stores.find((store) => store.id === room.store)
  return (
    <li>
      <button type="button" className="adestia-tile" style={hueVar(room.hue)} onClick={onOpen}>
        <span className="adestia-tile__icon" aria-hidden="true">
          {knownIcon(room.icon) ? <Icon name={knownIcon(room.icon)!} /> : room.icon || <Icon name="folder" />}
        </span>
        {from && !from.default && (
          <span
            className="adestia-tile__store"
            style={{ '--store-color': `var(--adestia-hue-${from.hue ?? 'gris'})` } as CSSProperties}
            title={from.label}
          >
            {from.label.slice(0, 2)}
          </span>
        )}
        {room.mixed && (
          <span
            className="adestia-tile__store adestia-tile__store--mixed"
            title={t('Split across several stores')}
          >
            ◐
          </span>
        )}
        <span className="adestia-tile__label">{room.title}</span>
        <span className="adestia-tile__foot">
          <span className="adestia-chip">
            {room.count} {room.count === 1 ? t('page') : t('pages')}
          </span>
        </span>
      </button>
    </li>
  )
}

export function Section({
  path,
  title,
  tile,
  entries,
  stores = [],
  openSection,
  openPage,
  ready = true,
  t = (key) => key,
  headerAction,
  notice,
  folders = [],
  folderSettings = {},
  emptyAction,
  fetchImpl,
  locale,
}: SectionProps) {
  const rooms = subsectionsOf(entries, path, folders, folderSettings)
  const all = pagesIn(entries, path)
  const live = all.filter((entry) => !isFinished(entry.fields))
  const finished = all.filter((entry) => isFinished(entry.fields))

  /**
   * Which store to mark a card with, and when the title has to say it.
   *
   * The default store carries NO mark: absence means "mine", which is the same
   * grammar as the title suffix — it appears only when something else claims
   * the same name. Marking every card would put a coloured rim on all of them,
   * and a rim everywhere is not a signal.
   */
  const markOf = useMemo(() => {
    const byId = new Map(stores.map((store) => [store.id, store]))
    return (entry: IndexEntry) => {
      const store = entry.store ? byId.get(entry.store) : undefined
      return store && !store.default ? store : undefined
    }
  }, [stores])

  /** The names two stores both carry — the only place a suffix is earned. */
  const duplicated = useMemo(() => {
    const seen = new Set<string>()
    const twice = new Set<string>()
    for (const entry of all) {
      if (seen.has(entry.path)) twice.add(entry.path)
      seen.add(entry.path)
    }
    return twice
  }, [all])

  /**
   * The legend: only the stores this folder actually shows, plus mine.
   *
   * It is the one place that can say what the ABSENCE of a mark means, which
   * no card can say about itself. Naming stores that put nothing here would be
   * noise, so a folder entirely of my own draws no legend at all.
   */
  const legend = useMemo(() => {
    const here = stores.filter(
      (store) => store.default || all.some((entry) => entry.store === store.id),
    )
    return here.length > 1 ? here : []
  }, [stores, all])

  const [query, setQuery] = useState('')
  const [facet, setFacet] = useState<string | undefined>(undefined)

  const facetKey = facetKeyOf(live)
  const facetValues = useMemo(() => {
    if (!facetKey) return []
    return [...new Set(live.map((entry) => text(entry.fields[facetKey])).filter(Boolean))].sort() as string[]
  }, [live, facetKey])

  /**
   * Search covers what a card SHOWS — title, status, role, tags — plus the
   * path. Searching hidden fields would make results appear for a reason
   * nobody can see on screen.
   */
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return live.filter((entry) => {
      if (facet && facetKey && text(entry.fields[facetKey]) !== facet) return false
      if (needle === '') return true
      const haystack = [entry.title, entry.path, statusOf(entry), text(entry.fields['role']), ...tagsOf(entry)]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(needle)
    })
  }, [live, query, facet, facetKey])

  const lede = rooms.length > 0 ? t('Rooms lead to pages.') : t('Cards open a page.')

  return (
    <div className="adestia-home" style={hueVar(tile?.hue)}>
      {/* No back button: the breadcrumb in the top bar already says
          "Home / Maison" and its first crumb is the way back. Two controls
          for one move is one too many. */}
      {/* The section's own livery, worn where you land — the same plate the
          tile you came from was wearing, so the move reads as a descent
          rather than a jump to somewhere unrelated. */}
      <header className={headerAction ? 'adestia-chead adestia-chead--actions' : 'adestia-chead'}>
        <span className="adestia-chead__icon" aria-hidden="true">
          {knownIcon(tile?.icon) ? <Icon name={knownIcon(tile?.icon)!} /> : tile?.icon ? tile.icon : <Icon name="folder" />}
        </span>
        <div>
          <h1 className="adestia-chead__title">{title}</h1>
          <p className="adestia-chead__lede">{lede}</p>
          {legend.length > 0 && (
            <ul className="adestia-stores">
              {legend.map((store) => (
                <li key={store.id}>
                  <span
                    className={`adestia-stores__key${store.default ? ' adestia-stores__key--none' : ''}`}
                    style={
                      store.default
                        ? undefined
                        : ({ '--store-color': `var(--adestia-hue-${store.hue ?? 'gris'})` } as CSSProperties)
                    }
                  >
                    {store.label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {headerAction ? <div className="adestia-chead__actions">{headerAction}</div> : null}
      </header>
      {notice}

      {rooms.length > 0 && (
        <>
          <h2 className="adestia-section">{t('Inside')}</h2>
          <ul className="adestia-tiles">
            {rooms.map((room) => (
              <RoomCard
                key={room.path}
                room={room}
                stores={stores}
                t={t}
                onOpen={() => openSection(room.path)}
              />
            ))}
          </ul>
        </>
      )}

      {live.length > 0 && (
        <>
          <h2 className="adestia-section">{t('Pages')}</h2>

          {/* The toolbar appears only where it earns its place: a handful of
              cards is faster to read than to filter, and facet pills for a
              single value would be a control with one setting. */}
          {(live.length > 5 || facetValues.length > 1) && (
            <div className="adestia-toolbar">
              <label className="adestia-search">
                <Icon name="search" />
                <input className="adestia-input"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('Search…')}
                  aria-label={t('Search this section')}
                />
              </label>
              {facetValues.length > 1 && (
                <div className="adestia-facets">
                  <button
                    type="button"
                    className="adestia-chip"
                    aria-pressed={facet === undefined}
                    onClick={() => setFacet(undefined)}
                  >
                    {t('All')}
                  </button>
                  {facetValues.map((value) => (
                    <button
                      key={value}
                      type="button"
                      className="adestia-chip"
                      aria-pressed={facet === value}
                      onClick={() => setFacet(facet === value ? undefined : value)}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {shown.length > 0 ? (
            <ul className="adestia-cards">
              {shown.map((entry) => (
                <PageCard
                  key={`${entry.path} ${entry.store ?? ''}`}
                  entry={entry}
                  {...(markOf(entry) ? { store: markOf(entry)! } : {})}
                  suffixed={duplicated.has(entry.path)}
                  onOpen={() => openPage(entry.path, entry.store)}
                />
              ))}
            </ul>
          ) : (
            <EmptyState icon="search-x" text={t('Nothing matches.')} />
          )}
        </>
      )}

      {/* Finished things leave the grid of living ones rather than the
          section: folded away, counted, one click from being read again. */}
      {finished.length > 0 && (
        <details className="adestia-archive">
          <summary className="adestia-btn adestia-btn--ghost"><Icon name="chevron-right" />
            {t('Finished')} <span className="adestia-archive__count">{finished.length}</span>
          </summary>
          <ul className="adestia-cards">
            {finished.map((entry) => (
              <PageCard
                key={`${entry.path} ${entry.store ?? ''}`}
                entry={entry}
                {...(markOf(entry) ? { store: markOf(entry)! } : {})}
                suffixed={duplicated.has(entry.path)}
                onOpen={() => openPage(entry.path, entry.store)}
              />
            ))}
          </ul>
        </details>
      )}

      {ready && folderSettings[path]?.attachments !== false && (
        <FolderAttachments
          folder={path}
          t={t}
          announce={rooms.length > 0 || all.length > 0}
          {...(fetchImpl ? { fetchImpl } : {})}
          {...(locale ? { locale } : {})}
        />
      )}

      {!ready && rooms.length === 0 && all.length === 0 && <Loading t={t} />}

      {ready && rooms.length === 0 && all.length === 0 && (
        <EmptyState icon="folder-open" text={t('This section holds nothing yet.')} action={emptyAction} />
      )}
    </div>
  )
}
