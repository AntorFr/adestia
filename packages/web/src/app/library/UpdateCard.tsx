/**
 * E-40's update cards: « Nouvelle version dans <catalogue> » (an update waits) and « Mis à jour
 * d'office <quand> » (Adestia installed it by itself). Their lines are Change lines; their
 * difference is a Diff block, read when it is asked for (AD-maj-6) — loading and failure are
 * the shared rows. Specified in `docs/charte.md` § 4: Update card, Change line, Diff block.
 */

import { useState } from 'react'

import { Icon } from '../Icon.js'
import { jsonInit, requestJson } from '../request.js'
import { Button, Loading } from '../ui/index.js'
import { ReadFailure } from '../ui/ReadFailure.js'
import { useRequest } from '../useRequest.js'
import { componentUrl, holderOf, renamePath, type ChangeEntry, type UpdateBlock } from './model.js'
import { RenameSheet } from './RenameSheet.js'

/** One file of `GET …/update`. */
interface FileChange {
  readonly path: string
  readonly change: 'added' | 'changed' | 'removed'
  readonly binary?: true
  readonly diff?: string
}

/** A `<li>`: its sign in bold before the text — the sign carries the meaning, the colour never alone. */
export function ChangeLine({ entry }: { readonly entry: ChangeEntry }) {
  return (
    <li className="adestia-change">
      <b className="adestia-change__sign" aria-hidden="true">{entry.sign}</b>
      <span>{entry.text}</span>
    </li>
  )
}

type Row = { readonly kind: 'ctx' | 'add' | 'del' | 'hunk' | 'more'; readonly text: string }

/** The unified text as rows: the two header lines go (the path is the block's), signs are kept. */
function rowsOf(diff: string): Row[] {
  return diff
    .split('\n')
    .filter((line, at) => !(at < 2 && (line.startsWith('--- ') || line.startsWith('+++ '))))
    .map((line): Row => {
      if (line.startsWith('@@')) return { kind: 'hunk', text: line }
      if (line.startsWith('… ')) return { kind: 'more', text: line }
      if (line.startsWith('+')) return { kind: 'add', text: `+ ${line.slice(1)}` }
      if (line.startsWith('-')) return { kind: 'del', text: `− ${line.slice(1)}` }
      return { kind: 'ctx', text: `  ${line.slice(1)}` }
    })
}

/** Mono, a header per file, tinted lines with their sign, scrolling inside its block. */
export function DiffBlock({ files, t }: { readonly files: readonly FileChange[]; readonly t: (key: string) => string }) {
  return (
    <div className="adestia-diff" role="group" aria-label={t('Changes')}>
      {files.map((file) => (
        <div key={file.path} className="adestia-diff__file">
          <div className="adestia-diff__path">{file.path}</div>
          <div className="adestia-diff__lines">
            {file.binary === true && file.change === 'changed' && <div className="adestia-diff__note">{t('Binary file changed')}</div>}
            {file.binary === true && file.change === 'added' && <div className="adestia-diff__note">{t('Binary file added')}</div>}
            {file.binary !== true && file.change === 'added' && <div className="adestia-diff__note">{t('File added')}</div>}
            {file.change === 'removed' && <div className="adestia-diff__note">{t('File removed')}</div>}
            {file.diff !== undefined &&
              rowsOf(file.diff).map((row, at) => (
                <div key={at} className={`adestia-diff__line adestia-diff__line--${row.kind}`}>
                  {row.kind === 'more' ? t('… and %n more lines').replace('%n', /\d+/.exec(row.text)?.[0] ?? '') : row.text}
                </div>
              ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** The difference, read when asked for. */
function Difference({ url, fetchImpl, t }: { readonly url: string; readonly fetchImpl: typeof fetch; readonly t: (key: string) => string }) {
  const read = useRequest<{ files?: readonly FileChange[] }>(fetchImpl, url, { t })
  if (read.status === 'loading') return <Loading t={t} />
  if (read.status === 'failed') return <ReadFailure message={read.error ?? ''} httpStatus={read.httpStatus} onRetry={read.retry} t={t} />
  return <DiffBlock files={read.data?.files ?? []} t={t} />
}

export interface UpdateCardProps {
  readonly subject: { readonly catalogue: string; readonly kind: string; readonly name: string }
  readonly variant: 'update' | 'office'
  readonly title: string
  /** « <catalogue> installe ses mises à jour sans attendre. » */
  readonly lede?: string
  readonly entries: readonly ChangeEntry[]
  /** Where the difference is read. */
  readonly diffUrl: string
  readonly offline: boolean
  readonly fetchImpl: typeof fetch
  readonly t: (key: string) => string
  /** The update card only: what stops it, its action, its outcome. */
  readonly blocks?: readonly UpdateBlock[]
  readonly autoWaits?: boolean
  readonly onApplied?: () => void
  /** The owner's file was renamed: the look is made again for this component. */
  readonly onRenamed?: () => void
  /** The apply route was refused at the gesture: the page reads the candidate again. */
  readonly onRefused?: () => void
}

const reasonOf = (error: string, t: (key: string) => string): string => (error === 'fetch-failed' ? t('the repository does not answer') : t('writing failed'))

export function UpdateCard(props: UpdateCardProps) {
  const { subject, variant, title, lede, entries, diffUrl, offline, fetchImpl, t, blocks = [], autoWaits = false } = props
  const [open, setOpen] = useState(false)
  const [applying, setApplying] = useState(false)
  const [failure, setFailure] = useState<string | undefined>()
  const [renaming, setRenaming] = useState<{ readonly kind: 'agent' | 'skill' | 'rule'; readonly name: string; readonly path: string } | undefined>()
  const office = variant === 'office'
  const block = blocks[0]
  const taken = blocks.flatMap((conflict) => (conflict.reason === 'name-taken' ? [conflict] : []))

  async function apply() {
    setApplying(true)
    setFailure(undefined)
    const result = await requestJson<unknown>(fetchImpl, `${componentUrl(subject.catalogue, subject.kind, subject.name)}/apply`, jsonInit('POST'), t)
    setApplying(false)
    if (result.ok) {
      props.onApplied?.()
      return
    }
    if (result.status === 409) {
      props.onRefused?.()
      return
    }
    setFailure(
      t('The update failed: %r. The old version stays in place.').replace(
        '%r',
        result.status === 0 ? t('the server does not answer') : reasonOf(result.error, t),
      ),
    )
  }

  const blockText = (): string | undefined => {
    if (block === undefined) return undefined
    if (block.reason === 'name-taken') {
      return t(block.kind === 'agent' ? 'You already have an agent named %n: rename yours to update.' : block.kind === 'rule' ? 'You already have a rule named %n: rename yours to update.' : 'You already have a skill named %n: rename yours to update.').replace('%n', block.member)
    }
    return t('%x shares %m with this component, in another version: remove %x first, or wait for its update.').replace(/%x/g, block.holder).replace('%m', block.member)
  }
  const said = blockText()
  const holder = block?.reason === 'shared-member' ? holderOf(block.holderRef) : undefined

  return (
    <section className={`adestia-update${office ? ' adestia-update--done' : ''}`} aria-labelledby={`update-${variant}`}>
      <div className="adestia-update__top">
        <Icon name={office ? 'check' : 'refresh-cw'} />
        <div className="adestia-update__body">
          <h3 id={`update-${variant}`} className="adestia-update__title">{title}</h3>
          {lede !== undefined && <p className="adestia-update__lede">{lede}</p>}
          {entries.length > 0 && (
            <ul className="adestia-update__lines">
              {entries.map((entry, at) => (
                <ChangeLine key={at} entry={entry} />
              ))}
            </ul>
          )}
        </div>
      </div>
      {open && <Difference url={diffUrl} fetchImpl={fetchImpl} t={t} />}
      {said !== undefined && (
        <p className="adestia-update__blocked" role="note">
          {said}
          {autoWaits && ` ${t('The automatic update waits for this to be settled.')}`}
        </p>
      )}
      {failure !== undefined && <p className="adestia-update__failure" role="alert">{failure}</p>}
      <div className="adestia-update__actions">
        {taken[0] !== undefined && (
          <Button
            small
            disabled={offline || applying}
            onClick={() => setRenaming({ kind: taken[0]!.kind === 'agent' ? 'agent' : taken[0]!.kind === 'rule' ? 'rule' : 'skill', name: taken[0]!.member, path: renamePath({ kind: taken[0]!.kind, path: taken[0]!.path }) })}
          >
            {t(taken[0].kind === 'rule' ? 'Rename yours (a rule)…' : 'Rename yours…')}
          </Button>
        )}
        {holder !== undefined && (
          <a className="adestia-btn adestia-btn--sm" href={holder.href}>
            {t('Open %n').replace('%n', holder.name)}
          </a>
        )}
        <Button variant="ghost" small disabled={applying || (offline && !open)} aria-expanded={open} onClick={() => setOpen(!open)}>
          {t(open ? 'Hide the changes' : 'See the changes')}
        </Button>
        {!office && (
          <Button variant="accent" small busy={applying} disabled={offline || applying || block !== undefined} onClick={() => void apply()}>
            {applying ? t('Updating…') : t('Update')}
          </Button>
        )}
      </div>
      {renaming !== undefined && (
        <RenameSheet
          kind={renaming.kind}
          name={renaming.name}
          path={renaming.path}
          fetchImpl={fetchImpl}
          offline={offline}
          t={t}
          onCancel={() => setRenaming(undefined)}
          onRenamed={() => {
            setRenaming(undefined)
            props.onRenamed?.()
          }}
        />
      )}
    </section>
  )
}

/** « Mis à jour à l'instant. » — the card's place after the gesture, until the page is left. */
export function JustUpdated({ t }: { readonly t: (key: string) => string }) {
  return (
    <p className="adestia-update-done" role="status">
      <Icon name="check" />
      {t('Updated just now.')}
    </p>
  )
}

