/**
 * E-40's foot and the sheet « Retirer X ? » (P-28): what leaves with a component, what
 * stays and why, and the three answers. The server decides (`GET …/removal`, then
 * `DELETE …?dependencies=`); this only says it. A removal never starts from Enter: the
 * focus is on **Annuler**.
 */

import { useState } from 'react'

import { Icon } from '../Icon.js'
import { jsonInit, requestJson } from '../request.js'
import { Button, Loading, Sheet } from '../ui/index.js'
import { ReadFailure } from '../ui/ReadFailure.js'
import type { RequestState } from '../useRequest.js'
import { KIND_ICON, componentUrl, refKey, type NeededBy, type Ref, type Removal } from './model.js'
import { blockerLine } from './TreeRow.js'

export type RemovalRead = RequestState<Removal> & { readonly retry: () => void }

interface Subject {
  readonly catalogue: string
  readonly kind: string
  readonly name: string
}

/** Rows of the sheet: what leaves besides the component, and what stays with its reason. */
function rowsOf(removal: Removal, subject: Subject) {
  const leaving = removal.remove.leaving.filter((ref) => refKey(ref) !== refKey({ ...subject } as Ref))
  return { leaving, staying: removal.remove.staying }
}

const plural = (n: number, one: string, many: string, t: (key: string) => string) => t(n === 1 ? one : many).replace('%n', String(n))

/** Whether the removal has dependencies to speak of (some came with it, or stay though it goes). */
export function hasDependencies(removal: Removal | undefined, subject: Subject): boolean {
  if (!removal) return false
  const { leaving, staying } = rowsOf(removal, subject)
  return leaving.length + staying.length > 0
}

export interface FootProps {
  readonly subject: Subject
  readonly read: RemovalRead
  readonly cameWith: Ref | null | undefined
  readonly offline: boolean
  readonly onAsk: () => void
  readonly onOpenComponent: (ref: Ref) => void
  readonly onOpenFile: (path: string) => void
  readonly t: (key: string) => string
}

/** The opening of a blocker: its page, or its file; none for what leaves with the component. */
function OpenBlocker({ blocker, cameWith, onOpenComponent, onOpenFile, t }: { readonly blocker: NeededBy } & Pick<FootProps, 'cameWith' | 'onOpenComponent' | 'onOpenFile' | 't'>) {
  if ('file' in blocker) {
    const { path, name } = blocker.file
    return <Button small onClick={() => onOpenFile(path)}>{t('Open %y').replace('%y', name)}</Button>
  }
  if (cameWith && refKey(cameWith) === refKey(blocker.component)) return null
  const ref = blocker.component
  return <Button small onClick={() => onOpenComponent(ref)}>{t('Open %y').replace('%y', ref.name)}</Button>
}

/** The foot of E-40: one of three sentences, and **Retirer**. */
export function RemovalFoot({ subject, read, cameWith, offline, onAsk, onOpenComponent, onOpenFile, t }: FootProps) {
  const removal = read.status === 'ready' ? read.data : undefined
  const blocked = removal?.blockedBy ?? []
  const first = blocked[0]
  const others = removal ? rowsOf(removal, subject).leaving.length : 0
  return (
    <footer className="adestia-component__foot">
      {first !== undefined ? (
        <>
          <p className="adestia-component__refusal" role="status">
            <Icon name="lock" />
            <span>
              {blockerLine(first, subject, cameWith, t)}
              {blocked.length > 1 && ` ${plural(blocked.length - 1, 'and %n other', 'and %n others', t)}`}
            </span>
          </p>
          <div className="adestia-component__actions">
            <Button variant="danger" icon="trash-2" disabled>{t('Remove %n').replace('%n', subject.name)}</Button>
            <OpenBlocker blocker={first} cameWith={cameWith} onOpenComponent={onOpenComponent} onOpenFile={onOpenFile} t={t} />
          </div>
        </>
      ) : (
        <>
          <p className="adestia-component__refusal adestia-component__refusal--plain">
            {others > 0
              ? plural(others, 'Removing %x takes it away from the agent, with the %n component that came with it. Your files are not touched.', 'Removing %x takes it away from the agent, with the %n components that came with it. Your files are not touched.', t).replace('%x', subject.name)
              : t('Removing %x takes it away from the agent. Your files are not touched.').replace('%x', subject.name)}
          </p>
          <div className="adestia-component__actions">
            <Button variant="danger" icon="trash-2" disabled={offline} onClick={onAsk}>{t('Remove %n').replace('%n', subject.name)}</Button>
          </div>
        </>
      )}
    </footer>
  )
}

export interface SheetProps {
  readonly open: boolean
  readonly subject: Subject
  readonly read: RemovalRead
  readonly cameWith: Ref | null | undefined
  /** What the agent loses, as the page counts it (« 1 agent · 20 skills »). */
  readonly loses: string
  readonly offline: boolean
  readonly fetchImpl: typeof fetch
  readonly onClose: () => void
  /** The component is gone. */
  readonly onRemoved: () => void
  readonly t: (key: string) => string
}

function StayLine({ because, t }: { readonly because: Removal['remove']['staying'][number]['because']; readonly t: (key: string) => string }) {
  if (because === 'was-there') return <>{t('stays: it was there before')}</>
  if ('file' in because) {
    return <>{t(because.file.kind === 'agent' ? 'stays: your agent %y uses it' : 'stays: your skill %y uses it').replace('%y', because.file.name)}</>
  }
  return <>{t('stays: %y uses it').replace('%y', because.component.name)}</>
}

export function RemovalSheet({ open, subject, read, cameWith, loses, offline, fetchImpl, onClose, onRemoved, t }: SheetProps) {
  const [busy, setBusy] = useState<'keep' | 'remove' | undefined>()
  const [failure, setFailure] = useState<string | undefined>()
  const [refusal, setRefusal] = useState<NeededBy | undefined>()
  const removal = read.status === 'ready' ? read.data : undefined
  const { leaving, staying } = removal ? rowsOf(removal, subject) : { leaving: [], staying: [] }
  const withRows = leaving.length + staying.length > 0
  const title = t('Remove %n?').replace('%n', subject.name)

  async function go(how: 'keep' | 'remove') {
    setBusy(how)
    setFailure(undefined)
    setRefusal(undefined)
    const result = await requestJson<{ by?: readonly NeededBy[] }>(
      fetchImpl,
      `${componentUrl(subject.catalogue, subject.kind, subject.name)}?dependencies=${how}`,
      jsonInit('DELETE'),
      t,
    )
    setBusy(undefined)
    if (result.ok) {
      onRemoved()
      return
    }
    const by = (result.data as { by?: readonly NeededBy[] } | undefined)?.by
    if (result.status === 409 && by && by[0] !== undefined) {
      // Something changed meanwhile: the sheet stays, says why, and reads the answer again.
      setRefusal(by[0])
      read.retry()
      return
    }
    setFailure(result.status === 0 ? t('The server is not responding') : result.error)
  }

  const close = () => {
    if (busy === undefined) onClose()
  }

  const foot =
    removal === undefined ? (
      <div className="adestia-confirm__foot adestia-confirm__foot--stacked">
        <Button data-autofocus onClick={close}>{t('Cancel')}</Button>
      </div>
    ) : (
      <div className="adestia-confirm__foot adestia-confirm__foot--stacked">
        <Button data-autofocus disabled={busy !== undefined} onClick={close}>{t('Cancel')}</Button>
        {leaving.length > 0 ? (
          <>
            <Button busy={busy === 'keep'} disabled={busy !== undefined || offline} onClick={() => void go('keep')}>
              {t('Remove %n, keep its dependencies').replace('%n', subject.name)}
            </Button>
            <Button variant="danger" busy={busy === 'remove'} disabled={busy !== undefined || offline} onClick={() => void go('remove')}>
              {leaving.length === 1 ? t('Remove with its dependency') : t('Remove with its %n dependencies').replace('%n', String(leaving.length))}
            </Button>
          </>
        ) : (
          <Button variant="danger" busy={busy === 'keep'} disabled={busy !== undefined || offline} onClick={() => void go('keep')}>
            {withRows ? t('Remove %n').replace('%n', subject.name) : t('Take out')}
          </Button>
        )}
      </div>
    )

  return (
    <Sheet open={open} title={title} onClose={close} className="adestia-confirm adestia-confirm--removal" footer={foot} t={t}>
      {read.status === 'loading' && <Loading t={t} />}
      {read.status === 'failed' && <ReadFailure message={read.error ?? ''} httpStatus={read.httpStatus} onRetry={read.retry} t={t} />}
      {removal !== undefined && !withRows && (
        <p className="adestia-confirm__body">
          {t('The agent loses %c. Your own instructions stay as they are. You can import it again from %k.')
            .replace('%c', loses !== '' ? loses : subject.name)
            .replace('%k', subject.catalogue)}
        </p>
      )}
      {removal !== undefined && withRows && (
        <>
          <p className="adestia-confirm__body">
            {plural(leaving.length + staying.length, '%n component came with it.', '%n components came with it.', t)}{' '}
            {t('They leave with it, except those another still uses. Kept, they become yours, as if you had imported them.')}
          </p>
          <ul className="adestia-tree adestia-confirm__rows">
            {leaving.map((ref) => (
              <li key={refKey(ref)} className="adestia-tree__item">
                <div className="adestia-tree__row" style={{ '--depth': 1 } as Record<string, number>}>
                  <span className="adestia-tree__icon" aria-hidden="true"><Icon name={KIND_ICON[ref.kind] ?? 'package'} /></span>
                  <span className="adestia-tree__text"><span className="adestia-tree__name">{ref.name}</span></span>
                  <span className="adestia-state adestia-state--next">{t('Leaves with it')}</span>
                </div>
              </li>
            ))}
            {staying.map(({ ref, because }) => (
              <li key={refKey(ref)} className="adestia-tree__item">
                <div className="adestia-tree__row" style={{ '--depth': 1 } as Record<string, number>}>
                  <span className="adestia-tree__icon" aria-hidden="true"><Icon name={KIND_ICON[ref.kind] ?? 'package'} /></span>
                  <span className="adestia-tree__text">
                    <span className="adestia-tree__name">{ref.name}</span>
                    <span className="adestia-tree__line"><StayLine because={because} t={t} /></span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {refusal !== undefined && (
        <p className="adestia-confirm__failure" role="alert">{blockerLine(refusal, subject, cameWith, t)}</p>
      )}
      {failure !== undefined && <p className="adestia-confirm__failure" role="alert">{t('The removal failed: %r.').replace('%r', failure)}</p>}
    </Sheet>
  )
}
