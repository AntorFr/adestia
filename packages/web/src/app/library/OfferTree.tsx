/** E-41's « Ses dépendances »: the tree of an offer, read with its detail, and the two Notices it earns. */

import { Icon } from '../Icon.js'
import { Notice } from '../ui/index.js'
import { ReadFailure } from '../ui/ReadFailure.js'
import { useRequest } from '../useRequest.js'
import { distinctNodes, previewUrl, type ImportRow, type TreeNode } from './model.js'
import { Tree } from './TreeRow.js'

export interface OfferTreeProps {
  readonly catalogue: string
  readonly kind: string
  readonly name: string
  readonly imports: readonly ImportRow[]
  readonly fetchImpl: typeof fetch
  readonly t: (key: string) => string
}

const names = (nodes: readonly TreeNode[]) => nodes.map((node) => node.name).join(', ')

export function OfferTree({ catalogue, kind, name, imports, fetchImpl, t }: OfferTreeProps) {
  const read = useRequest<{ tree?: readonly TreeNode[] }>(fetchImpl, previewUrl(catalogue, kind, name), { t })
  if (read.status === 'loading') {
    return (
      <p className="adestia-import__reading" role="status">
        <Icon name="loader-circle" className="adestia-icon--spin" />
        {t('Reading the repository…')}
      </p>
    )
  }
  if (read.status === 'failed') return <ReadFailure message={read.error ?? ''} httpStatus={read.httpStatus} onRetry={read.retry} t={t} />
  const tree = read.data?.tree ?? []
  if (tree.length === 0) return null
  const nodes = distinctNodes(tree)
  const conflicts = nodes.filter((node) => node.state === 'conflict')
  const missing = nodes.filter((node) => node.state === 'missing' && node.reason !== 'deferred')
  return (
    <section className="adestia-import__section" aria-labelledby="offer-deps">
      <h4 id="offer-deps" className="adestia-igroup__title">
        {t('Its dependencies')} <span className="adestia-chip">{nodes.length}</span>
      </h4>
      {conflicts.length > 0 && (
        <Notice
          text={t(
            conflicts.length === 1
              ? '%n: a name already taken by your files. It will not arrive; the import goes through, marked “conflict”, and is settled by renaming yours.'
              : '%n: names already taken by your files. They will not arrive; the import goes through, marked “conflict”, and is settled by renaming yours.',
          ).replace('%n', names(conflicts))}
        />
      )}
      {missing.length > 0 && (
        <Notice
          text={t(
            missing.length === 1
              ? '%n: not found in your catalogues. The import goes through without it.'
              : '%n: not found in your catalogues. The import goes through without them.',
          ).replace('%n', names(missing))}
        />
      )}
      <Tree nodes={tree} imports={imports} parent={name} t={t} />
    </section>
  )
}
