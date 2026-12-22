/** A row of « Importés »: one per imported component, a filecard with its pill and counts, and its tree under it. */

import { useState } from 'react'

import { Icon } from '../Icon.js'
import { Disclosure, Loading } from '../ui/index.js'
import { ReadFailure } from '../ui/ReadFailure.js'
import { useRequest } from '../useRequest.js'
import { KIND_ICON, componentUrl, countsLine, pillOf, rowCounts, shownKind, type ImportRow, type Ref, type TreeNode } from './model.js'
import { KindChip, Pill } from './Pill.js'
import { Tree } from './TreeRow.js'

export interface ImportedRowProps {
  readonly row: ImportRow
  readonly onOpen: (row: ImportRow) => void
  /** With a tree to unfold (no search active): what the imports say, the reads, the openings. */
  readonly tree?: {
    readonly imports: readonly ImportRow[]
    readonly fetchImpl: typeof fetch
    readonly onOpenRef: (ref: Ref) => void
    readonly onOpenFile: (path: string) => void
  }
  readonly t: (key: string) => string
}

/** The tree, read when it is unfolded (the list itself carries only the counts). */
function Unfolded({ row, tree, t }: { readonly row: ImportRow; readonly tree: NonNullable<ImportedRowProps['tree']>; readonly t: (key: string) => string }) {
  const read = useRequest<{ tree?: readonly TreeNode[] }>(tree.fetchImpl, componentUrl(row.catalogue, row.kind, row.name), { t })
  if (read.status === 'loading') return <Loading t={t} />
  if (read.status === 'failed') return <ReadFailure message={read.error ?? ''} httpStatus={read.httpStatus} onRetry={read.retry} t={t} />
  return <Tree nodes={read.data?.tree ?? []} imports={tree.imports} parent={row.name} onOpenComponent={tree.onOpenRef} onOpenFile={tree.onOpenFile} t={t} />
}

export function ImportedRow({ row, onOpen, tree, t }: ImportedRowProps) {
  const [unfolded, setUnfolded] = useState(false)
  const counts = countsLine(rowCounts(row), t)
  const kind = shownKind(row.kind, row.lock)
  const deps = row.dependencies
  const about = [row.description, row.mark === 'auto' && row.cameWith ? t('came with %x').replace('%x', row.cameWith.name) : '']
    .filter((part) => part !== '')
    .join(' · ')
  return (
    <li className="adestia-filecards__imported">
      <button type="button" className="adestia-filecard adestia-filecard--imported" onClick={() => onOpen(row)}>
        <span className="adestia-filecard__head">
          <Icon name={KIND_ICON[kind] ?? 'package'} />
          <span className="adestia-filecard__name">{row.name}</span>
          <Pill pill={pillOf(row)} t={t} />
        </span>
        {about !== '' && <span className="adestia-filecard__about">{about}</span>}
        {counts !== '' && <span className="adestia-filecard__counts">{counts}</span>}
        <span className="adestia-filecard__foot">
          <KindChip kind={kind} t={t} />
          <span className="adestia-filecard__source">{row.catalogue}</span>
        </span>
      </button>
      {tree !== undefined && deps !== undefined && deps.count > 0 && (
        <Disclosure
          summary={(deps.count === 1 ? t('1 dependency') : t('%n dependencies').replace('%n', String(deps.count)))}
          badge={
            deps.conflicts > 0 ? (
              <span className="adestia-state adestia-state--warn">
                <Icon name="triangle-alert" />
                {deps.conflicts === 1 ? t('1 conflict') : t('%n conflicts').replace('%n', String(deps.conflicts))}
              </span>
            ) : undefined
          }
          open={unfolded}
          onToggle={() => setUnfolded(!unfolded)}
        >
          <Unfolded row={row} tree={tree} t={t} />
        </Disclosure>
      )}
    </li>
  )
}
