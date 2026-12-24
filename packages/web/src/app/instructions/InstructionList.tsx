/**
 * E-11: everything the agent reads, sorted by where it comes from (B-50).
 *
 *   Les vôtres            what was written by hand or by the agent — opened, edited, saved
 *   Importés              what a catalogue brought, one row per component, with its pill
 *   Fournies par Adestia  what the product delivers: read-only, folded, no "plugin" in sight
 */

import { useMemo, useState, type ReactNode } from 'react'

import { Icon } from '../Icon.js'
import type { IconName } from '../icons.js'
import { ImportedRow } from '../library/ImportedRow.js'
import { checkedLine, fold as foldText, updatesLine, waiting, type ImportRow, type Ref } from '../library/model.js'
import type { Look } from '../library/useLibrary.js'
import { ActionMenu, Button, Disclosure, EmptyState } from '../ui/index.js'
import {
  KINDS,
  creatable,
  NEW,
  kindOf,
  matches,
  size,
  title,
  type InstructionFile,
  type InstructionPath,
  type Kind,
} from './model.js'

const KIND_ICON: Readonly<Record<Kind, IconName>> = {
  instruction: 'file-text',
  skill: 'sparkles',
  agent: 'bot',
  rule: 'list-checks',
}

export interface InstructionListProps {
  readonly files: readonly InstructionFile[] | undefined
  /** Absent while the library has not answered or has failed (`importsFailure` then says so). */
  readonly imports: readonly ImportRow[] | undefined
  /** In place of a group whose read failed: the failure with its Retry. */
  readonly filesFailure?: ReactNode
  readonly importsFailure?: ReactNode
  readonly places: readonly InstructionPath[]
  readonly locale: string | undefined
  /** The E-32 banner says why; the buttons that write are disabled. */
  readonly offline?: boolean
  readonly onOpen: (path: string) => void
  readonly onOpenComponent: (row: ImportRow) => void
  /** For the trees under the rows (E-11): where a node's file is read. */
  readonly fetchImpl?: typeof fetch
  /** A named file is created as itself. */
  readonly onStart: (path: string, kind: Kind) => void
  /** A folder takes a name first: the caller asks for it. */
  readonly onCreate: (place: InstructionPath, kind: Kind) => void
  readonly onImport: () => void
  readonly onCatalogues: () => void
  /** When a catalogue last answered (null before any), how many did not, and the look the owner asked for. */
  readonly checkedAt?: string | null | undefined
  readonly unreachable?: number
  readonly look?: Look
  readonly onLook?: () => void
  readonly t: (key: string) => string
}

function Card({ file, locale, onOpen, t }: Pick<InstructionListProps, 'locale' | 'onOpen' | 't'> & { file: InstructionFile }) {
  return (
    <li>
      <button type="button" className="adestia-filecard" onClick={() => onOpen(file.path)}>
        <span className="adestia-filecard__head">
          <Icon name={KIND_ICON[kindOf(file)]} />
          <span className="adestia-filecard__name">{title(file)}</span>
          {file.managed && (
            <span className="adestia-filecard__badge">
              <Icon name="lock" />
              {t('delivered')}
            </span>
          )}
        </span>
        {/* What it is FOR — the sentence its author wrote, and for a skill the
            very one the engine matches a task against. It is what tells two
            SKILL.md files apart before either is opened. */}
        {file.description && <span className="adestia-filecard__about">{file.description}</span>}
        {/* Only when it adds something: for a file at the workspace root the
            path IS the name, and printing both is noise. */}
        {file.path !== title(file) && <span className="adestia-filecard__path">{file.path}</span>}
        {/* Where an imported item came from. A plugin's file has no source. */}
        {file.source && (
          <span className="adestia-filecard__source" title={file.source.repo}>
            {file.source.catalogue} @ {file.source.ref}
          </span>
        )}
        <span className="adestia-filecard__foot">
          <span>{size(file.bytes)}</span>
          <span>{new Date(file.modified).toLocaleDateString(locale)}</span>
        </span>
      </button>
    </li>
  )
}

function Tools({ places, offline, onStart, onCreate, t }: Pick<InstructionListProps, 'places' | 'offline' | 'onStart' | 'onCreate' | 't'>) {
  /**
   * Folders, in the order the groups are drawn in — not the driver's
   * declaration order, which put `+ Agent` before `+ Skill` under a screen
   * listing skills before agents.
   */
  const folders = places
    .filter((place) => place.kind === 'folder' && creatable(place.holds ?? 'instruction'))
    .slice()
    .sort((a, b) => KINDS.indexOf(a.holds ?? 'instruction') - KINDS.indexOf(b.holds ?? 'instruction'))
  return (
    <div className="adestia-instructions__tools">
      {/* Where a first instruction can be written. Without this the screen was
          a dead end on a fresh instance. The places come from the driver. */}
      {places
        .filter((place) => place.kind === 'file' && !place.exists)
        .map((place) => (
          <Button key={place.path} icon="file-text" disabled={offline} onClick={() => onStart(place.path, place.holds ?? 'instruction')}>
            + {place.path}
          </Button>
        ))}
      {folders.map((place) => {
        const holds = place.holds ?? 'instruction'
        if (!creatable(holds)) return null
        // Codex declares TWO skill folders: the path joins the label when, and
        // only when, it is what tells them apart. In ONE string rather than a
        // styled span beside it: a name split across elements is read back
        // without the space between them.
        const ambiguous = folders.filter((other) => (other.holds ?? 'instruction') === holds)
        return (
          <Button key={place.path} icon={KIND_ICON[holds]} disabled={offline} onClick={() => onCreate(place, holds)}>
            {ambiguous.length > 1 ? `+ ${t(NEW[holds].label)} · ${place.path}` : `+ ${t(NEW[holds].label)}`}
          </Button>
        )
      })}
    </div>
  )
}

/** The sentence of a search that found nothing in a group. */
const nothing = (query: string, t: (key: string) => string) => t('Nothing matches “%q”.').replace('%q', query.trim())

function Group({
  id,
  title: heading,
  lede,
  note,
  count,
  actions,
  children,
}: {
  readonly id: string
  readonly title: string
  readonly lede: string
  /** After the lede, in the accent text: « 1 mise à jour disponible. » */
  readonly note?: string
  readonly count?: number
  /** At the right of the heading, as the mockup draws them. */
  readonly actions?: ReactNode
  readonly children: ReactNode
}) {
  return (
    <section className="adestia-igroup" aria-labelledby={`${id}-title`}>
      <header className="adestia-igroup__head adestia-igroup__bar">
        <div className="adestia-igroup__text">
          <h2 id={`${id}-title`} className="adestia-igroup__title">
            {heading}
            {count !== undefined && <span className="adestia-igroup__count">{count}</span>}
          </h2>
          <p className="adestia-igroup__lede">
            {lede}
            {note !== undefined && note !== '' && <span className="adestia-igroup__note"> {note}</span>}
          </p>
        </div>
        {actions ? <div className="adestia-igroup__actions">{actions}</div> : null}
      </header>
      {children}
    </section>
  )
}

export function InstructionList(props: InstructionListProps) {
  const { files, imports, filesFailure, importsFailure, locale, onOpen, onOpenComponent, onImport, onCatalogues, t } = props
  const look = props.look ?? 'idle'
  const unreachable = props.unreachable ?? 0
  const statusLine =
    look === 'running'
      ? t('Checking…')
      : look === 'failed'
        ? t('The check failed.')
        : checkedLine(props.checkedAt, Date.now(), locale, t) +
          (unreachable > 0 ? ` · ${unreachable === 1 ? t('1 catalogue unreachable') : t('%n catalogues unreachable').replace('%n', String(unreachable))}` : '')
  const [query, setQuery] = useState('')
  const [folded, setFolded] = useState(true)
  const searching = query.trim() !== ''

  const { mine, delivered } = useMemo(() => {
    const found = (files ?? []).filter((file) => matches(file, query))
    return {
      // An imported file is its component's, never « yours »: a row of Importés carries it.
      mine: KINDS.flatMap((kind) => found.filter((file) => file.managed !== true && file.source === undefined && kindOf(file) === kind)),
      delivered: found.filter((file) => file.managed === true && file.source === undefined),
    }
  }, [files, query])
  const everyDelivered = (files ?? []).filter((file) => file.managed === true && file.source === undefined).length
  const rows = useMemo(() => {
    const wanted = foldText(query.trim())
    return (imports ?? []).filter(
      (row) => wanted === '' || foldText(`${row.name} ${row.description} ${row.catalogue} ${row.kind}`).includes(wanted),
    )
  }, [imports, query])
  // An `auto` import is listed under its parent's tree, never as a row of its own, unless a search finds it.
  const shownRows = useMemo(() => (searching ? rows : rows.filter((row) => !(row.mark === 'auto' && row.cameWith))), [rows, searching])
  const openRef = (ref: Ref) => {
    const found = (imports ?? []).find((row) => row.catalogue === ref.catalogue && row.kind === ref.kind && row.name === ref.name)
    if (found) onOpenComponent(found)
  }

  return (
    <div className="adestia-instructions">
      <header
        className="adestia-chead"
        style={{ '--tile-color': 'var(--adestia-hue-bleu, var(--accent))' } as Record<string, string>}
      >
        <span className="adestia-chead__icon" aria-hidden="true">
          <Icon name="book-open" />
        </span>
        <div>
          <h1 className="adestia-chead__title">{t('Instructions')}</h1>
          <p className="adestia-chead__lede">{t('What the agent knows, and where it comes from.')}</p>
        </div>
      </header>

      <div className="adestia-instructions__tools">
        {/* Drawn from two files up: a field that appears at some threshold is a
            field nobody knows is there below it. */}
        <div className="adestia-instructions__searchbox">
          <Icon name="search" />
          <input
            type="search"
            className="adestia-input adestia-instructions__search"
            value={query}
            placeholder={t('Search instructions')}
            aria-label={t('Search instructions')}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      <Group
        id="yours"
        title={t('Yours')}
        lede={t('Written by hand or by the agent. Saved exactly as typed.')}
        {...(files !== undefined && !filesFailure ? { count: mine.length } : {})}
        actions={<Tools {...props} />}
      >
        {filesFailure ?? (
          <>
            {files !== undefined && mine.length === 0 && !searching && (
              <EmptyState icon="book-open" text={t('You have not written any instruction yet.')} />
            )}
            {mine.length === 0 && searching && <EmptyState icon="search" text={nothing(query, t)} />}
            {mine.length > 0 && (
              <ul className="adestia-filecards">
                {mine.map((file) => (
                  <Card key={file.path} file={file} locale={locale} onOpen={onOpen} t={t} />
                ))}
              </ul>
            )}
          </>
        )}
      </Group>

      <Group
        id="imported"
        title={t('Imported components')}
        lede={t('Came from a catalogue, with what they need. At start, Adestia puts back what is missing.')}
        note={imports !== undefined && !importsFailure ? updatesLine(waiting(imports), t) + (waiting(imports) > 0 ? '.' : '') : ''}
        {...(imports !== undefined && !importsFailure ? { count: shownRows.length } : {})}
        actions={
          <>
            <Button variant="accent" icon="download" onClick={onImport}>
              {t('Import')}
            </Button>
            <ActionMenu
              label={t('More')}
              items={[
                {
                  key: 'check',
                  label: t('Check for updates'),
                  icon: look === 'running' ? 'loader-circle' : 'refresh-cw',
                  disabled: look === 'running' || props.offline === true,
                  keepOpen: true,
                  onSelect: () => props.onLook?.(),
                },
                { key: 'checked', status: statusLine },
                { key: 'sep', separator: true },
                { key: 'catalogues', label: t('Manage catalogues…'), icon: 'git-branch', onSelect: onCatalogues },
              ]}
            />
          </>
        }
      >
        {importsFailure ?? (
          <>
            {shownRows.length === 0 && !searching && (
              <EmptyState icon="package" text={t('No component imported. “Import” shows what your catalogues offer.')} />
            )}
            {rows.length === 0 && searching && <EmptyState icon="search" text={nothing(query, t)} />}
            {shownRows.length > 0 && (
              <ul className="adestia-filecards">
                {shownRows.map((row) => (
                  <ImportedRow
                    key={`${row.catalogue}/${row.kind}/${row.name}`}
                    row={row}
                    onOpen={onOpenComponent}
                    {...(!searching && props.fetchImpl
                      ? { tree: { imports: imports ?? [], fetchImpl: props.fetchImpl, onOpenRef: openRef, onOpenFile: onOpen } }
                      : {})}
                    t={t}
                  />
                ))}
              </ul>
            )}
          </>
        )}
      </Group>

      {/* Never empty on an instance (Adestia always delivers its own); were it, it is not drawn. */}
      {!filesFailure && everyDelivered > 0 && (
        <Group id="delivered" title={t('Provided by Adestia')} lede={t('Delivered with Adestia and its plugins. Read-only.')}>
          {searching && delivered.length === 0 ? (
            <EmptyState icon="search" text={nothing(query, t)} />
          ) : (
            <Disclosure
              summary={t('%n files the agent reads, nothing to set').replace('%n', String(searching ? delivered.length : everyDelivered))}
              action={t(folded ? 'Show' : 'Hide')}
              open={!folded}
              onToggle={() => setFolded(!folded)}
            >
              <ul className="adestia-filecards">
                {delivered.map((file) => (
                  <Card key={file.path} file={file} locale={locale} onOpen={onOpen} t={t} />
                ))}
              </ul>
            </Disclosure>
          )}
        </Group>
      )}
    </div>
  )
}
