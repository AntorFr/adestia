/**
 * E-40, the page of an imported component (`#/settings/components/<catalogue>/<kind>/<name>`):
 * what it is, what it brings to the agent, its text, and **Retirer**.
 *
 * Its dependency tree, its access, the update cards and the foot with its removal sheet are here;
 * a section with nothing to say is absent, not empty. A member of a plugin opens a read-only file page (`…/<file>`):
 * what the library landed is rewritten by the library, never by the owner.
 */

import { Fragment, useEffect, useState } from 'react'

import { Icon } from '../Icon.js'
import { InstructionEditor } from '../instructions/InstructionEditor.js'
import { fileUrl } from '../instructions/model.js'
import { Disclosure, EmptyState, Loading } from '../ui/index.js'
import { ReadFailure } from '../ui/ReadFailure.js'
import { jsonInit, requestJson } from '../request.js'
import { useRequest } from '../useRequest.js'
import {
  KIND_HUE,
  KIND_ICON,
  changeEntries,
  componentAddress,
  componentUrl,
  countsLine,
  distinctNodes,
  fileAddress,
  holderOf,
  landedCounts,
  landingNote,
  parseItem,
  pillOf,
  reasonText,
  removalUrl,
  shortDate,
  shownKind,
  type ComponentDetail,
  whenLine,
  type Program,
  type Ref,
  type Removal,
} from './model.js'
import { MemberList } from './MemberList.js'
import { KindChip, Pill } from './Pill.js'
import { Access } from './Programs.js'
import { RemovalFoot, RemovalSheet } from './Removal.js'
import { Tree } from './TreeRow.js'
import { JustUpdated, UpdateCard } from './UpdateCard.js'
import { useOverview } from './useLibrary.js'

export interface ComponentProps {
  /** `<catalogue>/<kind>/<name>`, and `/<file>` for a member's page. */
  readonly item: string
  readonly fetchImpl?: typeof fetch
  readonly t?: (key: string) => string
  readonly locale?: string | undefined
  readonly offline?: boolean
  /** Opens a member's file page; by default the address changes. */
  readonly onOpenFile?: (file: string) => void
}

const BACK = '#/settings/instructions'

/** « Ce composant n'est plus importé. » with the way back. */
function Gone({ t }: { readonly t: (key: string) => string }) {
  return (
    <EmptyState
      icon="package"
      text={t('This component is no longer imported.')}
      action={<a className="adestia-btn" href={BACK}>{t('Back to instructions')}</a>}
    />
  )
}

/** « partagé avec <détenteur> »: the member was landed by another import, which holds it (AD-compagnons-4). */
function SharedWith({ files, t }: { readonly files: readonly { readonly heldBy?: string | undefined }[]; readonly t: (key: string) => string }) {
  const holder = files.find((entry) => entry.heldBy !== undefined)?.heldBy
  if (holder === undefined) return null
  const { name, href } = holderOf(holder)
  return (
    <span className="adestia-shared">
      {t('shared with')} <a href={href}>{name}</a>
    </span>
  )
}

/** Where a member landed: its path in mono, and « · applyTo écrit depuis paths » when the key was renamed. */
function LandingLine({ files, t }: { readonly files: readonly { readonly file: string; readonly transform?: 'paths-to-applyTo' | 'applyTo-to-paths' | undefined }[]; readonly t: (key: string) => string }) {
  const first = files[0]
  if (first === undefined) return null
  const note = landingNote(first, t)
  return (
    <span className="adestia-landing">
      <span className="adestia-landing__path">
        {first.file.split(/(?<=[/.])/).map((part, at) => (
          <Fragment key={at}>
            {at > 0 && <wbr />}
            {part}
          </Fragment>
        ))}
      </span>
      {note !== '' && <span className="adestia-landing__note">{` · ${note}`}</span>}
    </span>
  )
}

/** The text of a file the library landed, read-only. */
function Text({ file, fetchImpl, t }: { readonly file: string; readonly fetchImpl: typeof fetch; readonly t: (key: string) => string }) {
  const read = useRequest<{ markdown?: string }>(fetchImpl, fileUrl(file), { t })
  if (read.status === 'loading') return <Loading t={t} />
  if (read.status === 'failed') return <ReadFailure message={read.error ?? ''} httpStatus={read.httpStatus} onRetry={read.retry} t={t} />
  return <textarea className="adestia-textarea adestia-instructions__text" readOnly spellCheck={false} aria-label={file} value={read.data?.markdown ?? ''} />
}

/** The file that stands for a member: the skill's `SKILL.md`, else the first it landed. */
const mainFile = (files: readonly { readonly file: string }[]): string | undefined =>
  files.find((entry) => /(^|\/)SKILL\.md$/i.test(entry.file))?.file ?? files[0]?.file

/** One page per component: its own state (just updated, office card, seen) starts over when the item changes. */
export function Component(props: ComponentProps) {
  return <ComponentPage key={props.item} {...props} />
}
function ComponentPage({ item, fetchImpl = fetch, t = (key) => key, locale, offline = false, onOpenFile }: ComponentProps) {
  const address = parseItem(item)
  const url = address ? componentUrl(address.catalogue, address.kind, address.name) : ''
  const read = useRequest<ComponentDetail>(fetchImpl, url, { enabled: address !== undefined, t })
  const overview = useOverview(fetchImpl, t)
  const removal = useRequest<Removal>(fetchImpl, address ? removalUrl(address.catalogue, address.kind, address.name) : '', { enabled: address !== undefined, t })
  const [asking, setAsking] = useState(false)
  const [gone, setGone] = useState(false)
  // The programs as the last authorisation left them; the read's own until one happens.
  const [held, setHeld] = useState<readonly Program[] | undefined>()
  const [companionsOpen, setCompanionsOpen] = useState(false)
  // « Mis à jour à l'instant. » after the gesture, and the automatic update's card, both kept until the page is left.
  const [justUpdated, setJustUpdated] = useState(false)
  const [officeLast, setOfficeLast] = useState<NonNullable<ComponentDetail['import']['lastChange']> | undefined>()
  const [sent, setSent] = useState(false)
  const loaded = read.status === 'ready' ? read.data : undefined
  useEffect(() => {
    // Opening the page is seeing what was installed since: the card stays drawn, the pill reads its next state at the next read.
    if (sent || !loaded || !address) return
    const last = loaded.import.lastChange
    if (last === undefined || last.at <= (loaded.import.seenAt ?? '')) return
    setSent(true)
    setOfficeLast(last)
    void requestJson<unknown>(fetchImpl, `${componentUrl(address.catalogue, address.kind, address.name)}/seen`, jsonInit('PUT'), t)
  }, [sent, loaded, address, fetchImpl, t])

  if (!address || gone) return <Gone t={t} />
  if (read.status === 'loading') return <Loading t={t} />
  if (read.status === 'failed') {
    if (read.httpStatus === 404) return <Gone t={t} />
    return <ReadFailure message={read.error ?? ''} httpStatus={read.httpStatus} onRetry={read.retry} t={t} />
  }
  const detail = read.data
  if (!detail) return <Gone t={t} />

  const open = (file: string) => {
    if (onOpenFile) onOpenFile(file)
    else location.hash = `/settings/components/${[address.catalogue, address.kind, address.name].map(encodeURIComponent).join('/')}/${file.split('/').map(encodeURIComponent).join('/')}`
  }

  // A member's page: its text, read-only, and where it comes from.
  if (address.file !== undefined) {
    return (
      <FilePage detail={detail} file={address.file} fetchImpl={fetchImpl} t={t} />
    )
  }

  const row = detail.import
  const memberLike: { kind: string; originPath?: string | undefined }[] = detail.members.flatMap((member) => member.files.slice(0, 1).map((entry) => ({ kind: member.kind, originPath: entry.originPath })))
  const kind = shownKind(detail.kind, [...memberLike, ...detail.notLanded])
  const counts = detail.kind === 'instruction' ? '' : countsLine(detail.kind === 'skill' || detail.kind === 'agent' ? { [detail.kind]: 1 } : kind === 'rule' ? {} : landedCounts(row.lock), t)
  const members = detail.members.filter((member) => member.kind === 'skill' || member.kind === 'agent' || member.kind === 'rule')
  const companions = row.lock.filter((entry) => entry.kind === 'companion')
  const readable = members.length + detail.notLanded.length
  const text = mainFile(detail.members.flatMap((member) => (detail.kind === 'plugin' || member.kind === 'companion' ? [] : member.files)))

  // « , et l'accès à suivi-tickets »: what the removal also takes, said before it happens.
  const authorised = (held ?? detail.programs ?? []).filter((program) => program.authorised === true).map((program) => program.server)
  const accessWords = authorised.length > 0 ? t(', and access to %s').replace('%s', authorised.join(', ')) : ''

  const imports = overview.data?.imports ?? []
  const self = imports.find((entry) => entry.catalogue === address.catalogue && entry.kind === address.kind && entry.name === address.name)
  const cameWith: Ref | null | undefined = self?.mark === 'auto' || row.mark === 'auto' ? self?.cameWith : null
  const openComponent = (ref: Ref) => {
    location.hash = componentAddress(ref.catalogue, ref.kind, ref.name)
  }
  const openFile = (path: string) => {
    location.hash = fileAddress(path)
  }
  const tree = detail.tree ?? []

  return (
    <section
      className="adestia-instructions adestia-component"
      style={{ '--tile-color': `var(--adestia-hue-${KIND_HUE[kind] ?? 'ardoise'}, var(--accent))` } as Record<string, string>}
    >
      <header className="adestia-chead">
        <span className="adestia-chead__icon" aria-hidden="true">
          <Icon name={KIND_ICON[kind] ?? 'package'} />
        </span>
        <div>
          <h1 className="adestia-chead__title">{detail.name}</h1>
          <p className="adestia-chead__lede adestia-component__meta">
            <KindChip kind={kind} t={t} />
            <span>{detail.catalogue}</span>
            {detail.version ? <span>v{detail.version}</span> : null}
            {row.importedAt !== '' && <span>{t('Imported on %d').replace('%d', shortDate(row.importedAt, locale))}</span>}
            {cameWith ? (
              <span>
                {'· '}
                {t('with')}{' '}
                <a href={`#${componentAddress(cameWith.catalogue, cameWith.kind, cameWith.name)}`}>{cameWith.name}</a>
              </span>
            ) : null}
            <Pill pill={pillOf({ state: detail.state, commit: row.commit, partial: row.partial === true || detail.notLanded.length > 0 })} t={t} />
          </p>
        </div>
      </header>

      {detail.description !== '' && <p className="adestia-component__about">{detail.description}</p>}
      {detail.state === 'pin-unknown' && (
        <p className="adestia-component__pin" role="note">
          <Icon name="circle-help" />
          {t('Imported before versions were tracked: Adestia does not yet know which state of the repository it comes from. Its files stay as they are.')}
        </p>
      )}
      {detail.state === 'pin-unknown' && detail.candidate === undefined && (
        <p className="adestia-component__pin" role="note">{t('Followed version unknown: the next look will settle it.')}</p>
      )}
      {detail.state === 'missing' && (
        <p className="adestia-component__pin" role="note">
          <Icon name="triangle-alert" />
          {t('The catalogue no longer offers it. Its files stay as they are; you may remove it.')}
        </p>
      )}
      {justUpdated && <JustUpdated t={t} />}
      {detail.candidate !== undefined && (
        <UpdateCard
          subject={address}
          variant="update"
          title={
            t('New version in %c').replace('%c', detail.catalogue) +
            (detail.version !== undefined && detail.candidateVersion !== undefined ? ` : ${detail.version} → ${detail.candidateVersion}` : '')
          }
          {...(row.commit === '' ? { lede: t('First version followed: %c').replace('%c', detail.catalogue) } : {})}
          entries={changeEntries(detail.candidate, false, t)}
          diffUrl={`${componentUrl(address.catalogue, address.kind, address.name)}/update`}
          blocks={detail.candidate.conflicts}
          autoWaits={detail.candidate.conflicts.length > 0 && overview.data?.catalogues.find((entry) => entry.id === address.catalogue)?.autoUpdate === true}
          offline={offline}
          fetchImpl={fetchImpl}
          t={t}
          onApplied={() => {
            setJustUpdated(true)
            read.retry()
            void overview.reload()
          }}
          onRefused={() => read.retry()}
          onRenamed={() => {
            void requestJson<unknown>(fetchImpl, `${componentUrl(address.catalogue, address.kind, address.name)}/check`, jsonInit('POST'), t).then(() => read.retry())
          }}
        />
      )}
      {officeLast !== undefined && (
        <UpdateCard
          subject={address}
          variant="office"
          title={t('Updated by itself %w').replace('%w', whenLine(officeLast.at, Date.now(), locale, t))}
          lede={t('%c installs its updates without waiting.').replace('%c', detail.catalogue)}
          entries={changeEntries(officeLast, true, t)}
          diffUrl={`${componentUrl(address.catalogue, address.kind, address.name)}/update?of=last`}
          offline={offline}
          fetchImpl={fetchImpl}
          t={t}
        />
      )}

      <section className="adestia-component__section" aria-labelledby="component-brings">
        <h2 id="component-brings" className="adestia-igroup__title">{t('What it brings to the agent')}</h2>
        {counts !== '' && <p className="adestia-import__counts">{counts}</p>}
        {detail.kind === 'plugin' ? (
          <>
            {readable === 0 && <p className="adestia-component__nothing">{t('This plugin brings nothing this engine can read.')}</p>}
            {members.length > 0 && (
              <div className="adestia-members">
                {(['agent', 'skill', 'rule'] as const).map((kind) => {
                  const group = members.filter((member) => member.kind === kind)
                  if (group.length === 0) return null
                  return (
                    <section key={kind} className="adestia-members__group">
                      <h4 className="adestia-members__title">{`${t(kind === 'agent' ? 'Agents' : kind === 'skill' ? 'Skills' : 'Rules')} · ${group.length}`}</h4>
                      <ul className="adestia-filecards">
                        {group.map((member) => {
                          const file = mainFile(member.files)
                          return (
                            <li key={`${member.kind}/${member.name}`}>
                              <button type="button" className="adestia-filecard" disabled={file === undefined} onClick={() => file && open(file)}>
                                <span className="adestia-filecard__head">
                                  <Icon name={KIND_ICON[member.kind] ?? 'file-text'} />
                                  <span className="adestia-filecard__name">{member.name}</span>
                                </span>
                                <LandingLine files={member.files} t={t} />
                              </button>
                              <SharedWith files={member.files} t={t} />
                            </li>
                          )
                        })}
                      </ul>
                    </section>
                  )
                })}
              </div>
            )}
            {detail.notLanded.length > 0 && <MemberList members={detail.notLanded.map((member) => ({ ...member, landing: member.landing ?? { reason: 'name-taken' } }))} t={t} />}
          </>
        ) : (
          <>
            {kind === 'rule' && text !== undefined && <LandingLine files={detail.members.flatMap((member) => member.files)} t={t} />}
            {kind === 'rule' && text === undefined && detail.notLanded.length > 0 ? (
              <p className="adestia-member adestia-member--muted">
                <Icon name="circle-slash" />
                {t('Codex has no targeted rule: this rule is not put down.')}
              </p>
            ) : (
              <>
                <h3 className="adestia-component__sub">{t('Its text')}</h3>
                <p className="adestia-component__note">{t('It changes with its updates.')}</p>
              </>
            )}
            {text !== undefined ? <Text file={text} fetchImpl={fetchImpl} t={t} /> : kind === 'rule' && detail.notLanded.length > 0 ? null : <p className="adestia-component__nothing">{t('Nothing landed on this engine.')}</p>}
            {detail.kind === 'agent' && companions.length > 0 && (
              <Disclosure
                summary={`${t('Companion files')} · ${companions.length}`}
                action={t(companionsOpen ? 'Hide' : 'Show')}
                open={companionsOpen}
                onToggle={() => setCompanionsOpen(!companionsOpen)}
              >
                <ul className="adestia-filecards">
                  {companions.map((entry) => (
                    <li key={entry.file}>
                      <button type="button" className="adestia-filecard" onClick={() => open(entry.file)}>
                        <span className="adestia-filecard__head">
                          <Icon name="file-text" />
                          <span className="adestia-filecard__name adestia-filecard__name--path">{entry.file.replace(`.adestia/library/${detail.catalogue}/${detail.name}/`, '')}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Disclosure>
            )}
            {detail.notLanded.length > 0 && !(kind === 'rule' && text === undefined) && (
              <ul className="adestia-members__list">
                {detail.notLanded.map((member) => (
                  <li key={`${member.kind}/${member.name}`} className="adestia-member adestia-member--muted">
                    <span className="adestia-member__name">{member.name}</span>
                    <span className="adestia-member__reason">{member.landing && 'reason' in member.landing ? reasonText(member.landing.reason, t) : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      {tree.length > 0 && (
        <section className="adestia-component__section" aria-labelledby="component-deps">
          <h2 id="component-deps" className="adestia-igroup__title">
            {t('Dependencies')} <span className="adestia-chip">{distinctNodes(tree).length}</span>
          </h2>
          <Tree nodes={tree} imports={imports} parent={detail.name} onOpenComponent={openComponent} onOpenFile={openFile} t={t} />
        </section>
      )}

      <Access detail={detail} programs={held ?? detail.programs ?? []} onPrograms={setHeld} fetchImpl={fetchImpl} offline={offline} t={t} />

      <RemovalFoot
        subject={address}
        read={removal}
        cameWith={cameWith}
        offline={offline}
        onAsk={() => setAsking(true)}
        onOpenComponent={openComponent}
        onOpenFile={openFile}
        t={t}
      />

      <RemovalSheet
        open={asking}
        subject={address}
        read={removal}
        cameWith={cameWith}
        loses={counts + accessWords}
        offline={offline}
        fetchImpl={fetchImpl}
        onClose={() => setAsking(false)}
        onRemoved={() => {
          setAsking(false)
          setGone(true)
        }}
        t={t}
      />
    </section>
  )
}

/** A member's file, read-only: « Vient de X. En lecture seule : il change avec sa mise à jour. » */
function FilePage({ detail, file, fetchImpl, t }: { readonly detail: ComponentDetail; readonly file: string; readonly fetchImpl: typeof fetch; readonly t: (key: string) => string }) {
  // A companion lives outside the instruction zones: the component's own route reads it.
  const companion = detail.members.some((entry) => entry.kind === 'companion' && entry.files.some((candidate) => candidate.file === file))
  const read = useRequest<{ markdown?: string }>(
    fetchImpl,
    companion ? `${componentUrl(detail.catalogue, detail.kind, detail.name)}?companion=${encodeURIComponent(file)}` : fileUrl(file),
    { t },
  )
  if (read.status === 'loading') return <Loading t={t} />
  if (read.status === 'failed') return <ReadFailure message={read.error ?? ''} httpStatus={read.httpStatus} onRetry={read.retry} t={t} />
  const member = detail.members.find((entry) => entry.files.some((candidate) => candidate.file === file))
  return (
    <InstructionEditor
      open={file}
      shown={{ path: file, modified: '', bytes: 0, managed: true, ...(member && member.kind !== 'companion' ? { name: member.name, kind: member.kind === 'agent' ? 'agent' : member.kind === 'skill' ? 'skill' : 'instruction' } : {}) }}
      text={read.data?.markdown ?? ''}
      dirty={false}
      save={{ kind: 'idle' }}
      onEdit={() => undefined}
      onSave={() => undefined}
      landedNote={
        detail.members.some((entry) => entry.kind === 'companion' && entry.files.some((candidate) => candidate.file === file))
          ? t('Companion file of %c. Read-only: it changes with its update.').replace('%c', detail.name)
          : t('Comes from %c. Read-only: it changes with its update.').replace('%c', detail.name)
      }
      t={t}
    />
  )
}
