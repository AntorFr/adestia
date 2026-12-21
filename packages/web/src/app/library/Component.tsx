/**
 * E-40, the page of an imported component (`#/settings/components/<catalogue>/<kind>/<name>`):
 * what it is, what it brings to the agent, its text, and **Retirer**.
 *
 * Its dependency tree and the foot with its removal sheet are here; no access section, no update
 * card — they are absent, not empty. A member of a plugin opens a read-only file page (`…/<file>`):
 * what the library landed is rewritten by the library, never by the owner.
 */

import { useState } from 'react'

import { Icon } from '../Icon.js'
import { InstructionEditor } from '../instructions/InstructionEditor.js'
import { fileUrl } from '../instructions/model.js'
import { EmptyState, Loading } from '../ui/index.js'
import { ReadFailure } from '../ui/ReadFailure.js'
import { useRequest } from '../useRequest.js'
import {
  KIND_HUE,
  KIND_ICON,
  componentAddress,
  componentUrl,
  countsLine,
  distinctNodes,
  fileAddress,
  landedCounts,
  parseItem,
  pillOf,
  reasonText,
  removalUrl,
  shortDate,
  type ComponentDetail,
  type Ref,
  type Removal,
} from './model.js'
import { MemberList } from './MemberList.js'
import { KindChip, Pill } from './Pill.js'
import { RemovalFoot, RemovalSheet } from './Removal.js'
import { Tree } from './TreeRow.js'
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

export function Component({ item, fetchImpl = fetch, t = (key) => key, locale, offline = false, onOpenFile }: ComponentProps) {
  const address = parseItem(item)
  const url = address ? componentUrl(address.catalogue, address.kind, address.name) : ''
  const read = useRequest<ComponentDetail>(fetchImpl, url, { enabled: address !== undefined, t })
  const overview = useOverview(fetchImpl, t)
  const removal = useRequest<Removal>(fetchImpl, address ? removalUrl(address.catalogue, address.kind, address.name) : '', { enabled: address !== undefined, t })
  const [asking, setAsking] = useState(false)
  const [gone, setGone] = useState(false)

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
  const counts = detail.kind === 'instruction' ? '' : countsLine(detail.kind === 'skill' || detail.kind === 'agent' ? { [detail.kind]: 1 } : landedCounts(row.lock), t)
  const members = detail.members.filter((member) => member.kind === 'skill' || member.kind === 'agent' || member.kind === 'rule')
  const readable = members.length + detail.notLanded.length
  const text = mainFile(detail.members.flatMap((member) => (detail.kind === 'plugin' ? [] : member.files)))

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
      style={{ '--tile-color': `var(--adestia-hue-${KIND_HUE[detail.kind] ?? 'ardoise'}, var(--accent))` } as Record<string, string>}
    >
      <header className="adestia-chead">
        <span className="adestia-chead__icon" aria-hidden="true">
          <Icon name={KIND_ICON[detail.kind] ?? 'package'} />
        </span>
        <div>
          <h1 className="adestia-chead__title">{detail.name}</h1>
          <p className="adestia-chead__lede adestia-component__meta">
            <KindChip kind={detail.kind} t={t} />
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
                              </button>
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
            <h3 className="adestia-component__sub">{t('Its text')}</h3>
            <p className="adestia-component__note">{t('It changes with its updates.')}</p>
            {text !== undefined ? <Text file={text} fetchImpl={fetchImpl} t={t} /> : <p className="adestia-component__nothing">{t('Nothing landed on this engine.')}</p>}
            {detail.notLanded.length > 0 && (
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
        loses={counts}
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
  const read = useRequest<{ markdown?: string }>(fetchImpl, fileUrl(file), { t })
  if (read.status === 'loading') return <Loading t={t} />
  if (read.status === 'failed') return <ReadFailure message={read.error ?? ''} httpStatus={read.httpStatus} onRetry={read.retry} t={t} />
  const member = detail.members.find((entry) => entry.files.some((candidate) => candidate.file === file))
  return (
    <InstructionEditor
      open={file}
      shown={{ path: file, modified: '', bytes: 0, managed: true, ...(member ? { name: member.name, kind: member.kind === 'agent' ? 'agent' : member.kind === 'skill' ? 'skill' : 'instruction' } : {}) }}
      text={read.data?.markdown ?? ''}
      dirty={false}
      save={{ kind: 'idle' }}
      onEdit={() => undefined}
      onSave={() => undefined}
      landedNote={t('Comes from %c. Read-only: it changes with its update.').replace('%c', detail.name)}
      t={t}
    />
  )
}
