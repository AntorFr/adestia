/**
 * The dependency tree (docs/charte.md § 4, Tree row): one row per node, indented one step
 * per depth (three at most on a phone), the icon of its kind, its name, one line and its
 * state. The same rows on E-41 (nothing imported yet: not links), E-11 and E-40 (a row opens
 * its page, or the owner's file). The server gives states and codes; the words are here.
 */

import { Icon } from '../Icon.js'
import { KIND_ICON, refKey, type ImportRow, type NeededBy, type Ref, type TreeNode } from './model.js'

export interface TreeProps {
  readonly nodes: readonly TreeNode[]
  /** What the imports say about a node (description, `auto`): the tree itself carries neither. */
  readonly imports?: readonly ImportRow[]
  /** The name the first level hangs from, for « <parent> se sert de la vôtre ». */
  readonly parent: string
  /** Absent on E-41: the rows are not buttons. */
  readonly onOpenComponent?: (ref: Ref) => void
  readonly onOpenFile?: (path: string) => void
  readonly t: (key: string) => string
}

type Tone = 'next' | 'warn' | undefined

interface Said {
  readonly word?: string
  readonly tone?: Tone
  readonly line: string
}

const CONFLICT: Readonly<Record<string, string>> = {
  skill: 'You already have a skill of this name: %p uses yours.',
  agent: 'You already have an agent of this name: %p uses yours.',
  plugin: 'You already have a plugin of this name: %p uses yours.',
}

function say(node: TreeNode, parent: string, imports: readonly ImportRow[], t: (key: string) => string): Said {
  const held = node.component ? imports.find((row) => refKey(row) === refKey(node.component!)) : undefined
  switch (node.state) {
    case 'arrive':
      return { word: t('Arriving'), tone: 'next', line: node.inPlugin ? t('in %p').replace('%p', node.inPlugin) : '' }
    case 'present':
      return {
        // What came with its parent says nothing more: the row under the parent is the word.
        ...(held?.mark === 'auto' ? {} : { word: t('Already there') }),
        line: [held?.description ?? '', node.inPlugin ? t('in %p').replace('%p', node.inPlugin) : ''].filter(Boolean).join(' · '),
      }
    case 'yours':
      return { word: t('Your own'), line: node.file?.path ?? '' }
    case 'conflict':
      return { word: t('Conflict'), tone: 'warn', line: t(CONFLICT[node.kind] ?? CONFLICT.skill!).replace('%p', parent) }
    default:
      if (node.reason === 'deferred') return { word: t('Waiting'), line: t('Not put down yet: at the next start.') }
      return {
        word: t('Not found'),
        tone: 'warn',
        line:
          node.reason === undefined || node.reason === 'not-offered'
            ? t('In none of your catalogues.')
            : t("Could not be put down: %r.").replace('%r', node.reason === 'name-taken' ? t('a file of yours has this name') : node.reason),
      }
  }
}

/** The row a node opens, if any: its page (`present`) or the owner's file (`yours`, `conflict`). */
function opening(node: TreeNode, props: TreeProps): (() => void) | undefined {
  if ((node.state === 'present' || node.state === 'arrive') && node.component) {
    const target = node.component
    return node.state === 'present' && props.onOpenComponent ? () => props.onOpenComponent!(target) : undefined
  }
  if ((node.state === 'yours' || node.state === 'conflict') && node.file) {
    const path = node.file.path
    return props.onOpenFile ? () => props.onOpenFile!(path) : undefined
  }
  return undefined
}

function Row({ node, depth, parent, props }: { readonly node: TreeNode; readonly depth: number; readonly parent: string; readonly props: TreeProps }) {
  const { imports = [], t } = props
  const said = say(node, parent, imports, t)
  const open = opening(node, props)
  const body = (
    <>
      <span className="adestia-tree__icon" aria-hidden="true">
        <Icon name={KIND_ICON[node.kind] ?? 'package'} />
      </span>
      <span className="adestia-tree__text">
        <span className="adestia-tree__name">
          {node.name}
          {node.version !== undefined && <span className="adestia-tree__version"> {t('version %v').replace('%v', node.version)}</span>}
        </span>
        {said.line !== '' && <span className="adestia-tree__line">{said.line}</span>}
      </span>
      {said.word !== undefined &&
        (said.tone === undefined ? (
          <span className="adestia-tree__state">{said.word}</span>
        ) : (
          <span className={`adestia-state adestia-state--${said.tone}`}>
            {said.tone === 'warn' && <Icon name="triangle-alert" />}
            {said.word}
          </span>
        ))}
    </>
  )
  return (
    <li className="adestia-tree__item">
      {open ? (
        <button type="button" className="adestia-tree__row adestia-tree__row--link" style={{ '--depth': Math.min(depth, 3) } as Record<string, number>} onClick={open}>
          {body}
        </button>
      ) : (
        <div className="adestia-tree__row" style={{ '--depth': Math.min(depth, 3) } as Record<string, number>}>
          {body}
        </div>
      )}
      {node.children.length > 0 && <Level nodes={node.children} depth={depth + 1} parent={node.name} props={props} />}
    </li>
  )
}

function Level({ nodes, depth, parent, props }: { readonly nodes: readonly TreeNode[]; readonly depth: number; readonly parent: string; readonly props: TreeProps }) {
  return (
    <ul className="adestia-tree">
      {nodes.map((node) => (
        <Row key={`${node.kind}/${node.name}/${node.via}`} node={node} depth={depth} parent={parent} props={props} />
      ))}
    </ul>
  )
}

export function Tree(props: TreeProps) {
  return <Level nodes={props.nodes} depth={0} parent={props.parent} props={props} />
}

/** What stands in the way of a removal, in the owner's words (French has the gender of the removed kind). */
export function blockerLine(
  blocker: NeededBy,
  removed: { readonly kind: string; readonly name: string },
  cameWith: Ref | null | undefined,
  t: (key: string) => string,
): string {
  const skill = removed.kind === 'skill'
  if ('file' in blocker) {
    const head = t(blocker.file.kind === 'agent' ? 'Your agent %y uses it' : 'Your skill %y uses it').replace('%y', blocker.file.name)
    const tail = t(skill ? 'its header names this skill: remove it from its header first.' : 'its header names this component: remove it from its header first.')
    return `${head} : ${tail}`
  }
  const by = blocker.component
  if (cameWith && refKey(cameWith) === refKey(by)) {
    return t(skill ? 'Came with %x, which uses it: this skill leaves with it.' : 'Came with %x, which uses it: it leaves with it.').replace('%x', by.name)
  }
  return t('%x uses it: remove it first.').replace('%x', by.name)
}
