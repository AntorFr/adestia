/**
 * What the library screens are made of: the shapes `GET /api/library…` sends, and the
 * small pure functions that turn a code into a sentence (the server gives codes, the web
 * holds the words — AD-plugin-7).
 */

import type {
  LibraryBlocked,
  LibraryComponentKind,
  LibraryImport,
  LibraryLockEntry,
  LibraryMember,
  LibraryNeededBy,
  LibraryRef,
  LibraryRemoval,
  LibraryTreeNode,
} from '@antorfr/adestia-schemas'
import type { IconName } from '../icons.js'

export type ComponentKind = LibraryComponentKind

/** A landed file, as the wire sends it (the hashes stay on the server's side of the reading). */
export type LockEntry = Pick<LibraryLockEntry, 'file' | 'member' | 'kind' | 'originPath' | 'landedAt' | 'heldBy' | 'transform'>

/** A row of « Importés »: what a catalogue's component brought in. */
export type ImportRow = Pick<LibraryImport, 'catalogue' | 'name' | 'kind' | 'commit' | 'importedAt' | 'description'> & {
  readonly lock: readonly LockEntry[]
  /** `pin-unknown` when the import has no commit. */
  readonly state?: 'current' | 'pin-unknown'
  /** A member has no landing on this engine. */
  readonly partial?: boolean
  /** `auto`: it came with another import and is not the owner's own request. */
  readonly mark?: 'requested' | 'auto'
  /** Distinct nodes of its tree, and those the agent does not get from the catalogue. */
  readonly dependencies?: { readonly count: number; readonly conflicts: number }
  /** The import it came with, for an `auto` one. */
  readonly cameWith?: LibraryRef | null
}

export interface CatalogueData {
  readonly id: string
  readonly repo: string
  readonly ref: string
  readonly hasToken: boolean
  readonly autoUpdate: boolean
  readonly components?: number
  /** Absent reads as reachable: nothing failed in this server's run. */
  readonly reachable?: boolean
  readonly reason?: string
}

export interface Overview {
  readonly catalogues: readonly CatalogueData[]
  readonly imports: readonly ImportRow[]
}

/** A member of a component; the origin path may be absent on a reading. */
export type Member = Omit<LibraryMember, 'originPath'> & { readonly originPath?: string }

/** A program a component declares, as the wire shows it (never its `env` or `headers`). */
export interface Program {
  readonly server: string
  readonly transport: 'stdio' | 'http'
  readonly command?: string
  readonly args?: readonly string[]
  readonly url?: string
  readonly authorised?: boolean
  /** The reason the declaration cannot be read; such a program can never be authorised. */
  readonly invalid?: string
}

/** A hook a component declares: said, never installed. */
export interface Hook {
  readonly event: string
  readonly matcher?: string
  readonly command: string
}

/** A component of a catalogue, as E-41 lists it. */
export interface Offer {
  readonly name: string
  readonly kind: ComponentKind
  readonly description: string
  readonly version?: string
  readonly counts: Readonly<Record<string, number>>
  readonly members: readonly Member[]
  readonly imported: boolean
  readonly programs?: readonly Program[]
  readonly hooks?: readonly Hook[]
  readonly nameTaken: readonly { readonly kind: string; readonly name: string; readonly path: string }[]
  /** Why it cannot be imported, known before the gesture (AD-compagnons-4). */
  readonly blocked?: LibraryBlocked
}

/** A marketplace entry that lives in another repository: offered as a catalogue to add (B-53). */
export interface Elsewhere {
  readonly name: string
  readonly description: string
  readonly address: string
  readonly ref?: string
}

/** The same reduction the server applies to an address: no scheme, credentials, `.git` or trailing slash. */
export function normalizeAddress(raw: string): string {
  let value = raw.trim()
  const scp = /^[\w.-]+@([^:/\s]+):(.+)$/.exec(value)
  if (scp) value = `${scp[1]}/${scp[2]}`
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^[^/@\s]+@/, '')
  return value.replace(/\/+$/, '').replace(/\.git$/i, '').replace(/\/+$/, '')
}

/** The one block E-41 says: too large, else a member held elsewhere, else a name taken. */
type Block = 'too-large' | 'member-conflict' | 'name-taken'
export function firstBlock(offer: Offer): Block | undefined {
  if (offer.blocked?.reason === 'too-large') return 'too-large'
  if (offer.blocked?.reason === 'member-conflict') return 'member-conflict'
  return offer.nameTaken.length > 0 ? 'name-taken' : undefined
}

/** `<catalogue>/<kind>/<name>` as the address of its E-40, and its name. */
export function holderOf(id: string): { readonly name: string; readonly href: string } {
  const [catalogue = '', kind = '', ...rest] = id.split('/')
  const name = rest.join('/')
  return { name, href: `#${componentAddress(catalogue, kind, name)}` }
}

/**
 * What a component is called on screen. A lone rule is a component of kind `instruction`
 * whose one member is a rule (AD-regles-2): the owner reads « Règle », not « Instruction ».
 * A root `CLAUDE.md` / `AGENTS.md` is also a rule member of an instruction, and stays one.
 */
export function shownKind(kind: string, members: readonly { readonly kind: string; readonly originPath?: string | undefined }[]): string {
  if (kind !== 'instruction' || members.length === 0) return kind
  const lone = members.every((member) => member.kind === 'rule' && !/(^|\/)(CLAUDE|AGENTS)\.md$/i.test(member.originPath ?? ''))
  return lone ? 'rule' : kind
}

/** Why a lone rule does not land on this engine (Codex has no rule zone), as the reason code; else none. */
export function loneRuleReason(offer: Pick<Offer, 'kind' | 'members'>): string | undefined {
  if (shownKind(offer.kind, offer.members) !== 'rule') return undefined
  const landing = offer.members[0]?.landing
  return landing !== undefined && 'reason' in landing ? landing.reason : undefined
}

/** The path the rename route takes: a skill is named by its `SKILL.md`. */
export const renamePath = (taken: { readonly kind: string; readonly path: string }): string =>
  taken.kind === 'skill' && !/(^|\/)SKILL\.md$/i.test(taken.path) ? `${taken.path.replace(/\/$/, '')}/SKILL.md` : taken.path

/** An imported component, as E-40 reads it. */
export interface ComponentDetail {
  readonly catalogue: string
  readonly kind: ComponentKind
  readonly name: string
  readonly description: string
  readonly version?: string
  readonly import: ImportRow
  readonly state: 'current' | 'pin-unknown'
  readonly members: readonly { readonly kind: string; readonly name: string; readonly files: readonly LockEntry[] }[]
  readonly notLanded: readonly Member[]
  readonly tree?: readonly LibraryTreeNode[]
  readonly neededBy?: readonly LibraryNeededBy[]
  readonly programs?: readonly Program[]
  readonly hooks?: readonly Hook[]
}

export type TreeNode = LibraryTreeNode
export type NeededBy = LibraryNeededBy
export type Removal = LibraryRemoval
export type Ref = LibraryRef

/** An import's identity as one key. */
export const refKey = (ref: Ref): string => `${ref.catalogue}/${ref.kind}/${ref.name}`

/** The distinct nodes of a tree (a name reached twice counts once), as the server counts them. */
export function distinctNodes(nodes: readonly TreeNode[]): TreeNode[] {
  const seen = new Map<string, TreeNode>()
  const visit = (list: readonly TreeNode[]) => {
    for (const node of list) {
      const key = `${node.kind}\0${node.name}`
      if (!seen.has(key)) seen.set(key, node)
      visit(node.children)
    }
  }
  visit(nodes)
  return [...seen.values()]
}

/** A node that is not a satisfied need: counted in « K conflits » (never one left waiting). */
export const unmet = (node: TreeNode): boolean => node.state === 'conflict' || (node.state === 'missing' && node.reason !== 'deferred')

/** `#/settings/instructions/<path>`: an owner's file, opened in E-11. */
export const fileAddress = (path: string): string => `/settings/instructions/${path.split('/').map(encodeURIComponent).join('/')}`

export const removalUrl = (catalogue: string, kind: string, name: string): string => `${componentUrl(catalogue, kind, name)}/removal`

export const previewUrl = (catalogue: string, kind: string, name: string): string =>
  `/api/library/catalogues/${encodeURIComponent(catalogue)}/components/${encodeURIComponent(kind)}/${encodeURIComponent(name)}`

export const KIND_ICON: Readonly<Record<string, IconName>> = {
  plugin: 'package',
  skill: 'sparkles',
  agent: 'bot',
  instruction: 'file-text',
  rule: 'list-checks',
}

/** The kind as a word: always beside a name. */
export const KIND_WORD: Readonly<Record<string, string>> = {
  plugin: 'Plugin',
  skill: 'Skill',
  agent: 'Agent',
  instruction: 'Instruction',
  rule: 'Rule',
}

/** The twelve hues' names the tile of a component may wear. */
export const KIND_HUE: Readonly<Record<string, string>> = {
  plugin: 'indigo',
  skill: 'emeraude',
  agent: 'violet',
  instruction: 'bleu',
  rule: 'ardoise',
}

const MEMBER_ORDER = ['agent', 'skill', 'rule'] as const

const ONE: Readonly<Record<string, string>> = { agent: '%n agent', skill: '%n skill', rule: '%n rule' }
const MANY: Readonly<Record<string, string>> = { agent: '%n agents', skill: '%n skills', rule: '%n rules' }

/** « 1 agent · 5 skills », members in a settled order. */
export function countsLine(counts: Readonly<Record<string, number>>, t: (key: string) => string): string {
  return MEMBER_ORDER.flatMap((kind) => {
    const n = counts[kind] ?? 0
    return n === 0 ? [] : [t(n === 1 ? ONE[kind]! : MANY[kind]!).replace('%n', String(n))]
  }).join(' · ')
}

/** What an imported component brought, counted from what landed (shared files are not members). */
export function landedCounts(lock: readonly LockEntry[]): Record<string, number> {
  const seen = new Set<string>()
  const counts: Record<string, number> = {}
  for (const entry of lock) {
    if (entry.kind !== 'skill' && entry.kind !== 'agent' && entry.kind !== 'rule') continue
    const key = `${entry.kind}\0${entry.member}`
    if (seen.has(key)) continue
    seen.add(key)
    counts[entry.kind] = (counts[entry.kind] ?? 0) + 1
  }
  return counts
}

/** The counts of a plain skill, agent or instruction are its own kind. */
export function rowCounts(row: ImportRow): Record<string, number> {
  // A lone instruction is a file, not a bundle: its kind says all there is.
  if (row.kind === 'instruction') return {}
  const counts = landedCounts(row.lock)
  if (row.kind === 'skill' || row.kind === 'agent') return { [row.kind]: 1 }
  return counts
}

export type Pill = 'current' | 'partial' | 'unknown'

/** One pill, by precedence: no pin, else a member without landing, else *À jour*. */
export function pillOf(row: Pick<ImportRow, 'state' | 'partial' | 'commit'>): Pill {
  if (row.state === 'pin-unknown' || (row.state === undefined && row.commit === '')) return 'unknown'
  return row.partial === true ? 'partial' : 'current'
}

export const PILL: Readonly<Record<Pill, { readonly word: string; readonly icon: IconName; readonly tone: string }>> = {
  current: { word: 'Up to date', icon: 'check', tone: 'done' },
  partial: { word: 'Partial on this engine', icon: 'circle-slash', tone: 'low' },
  unknown: { word: 'Unknown pin', icon: 'circle-help', tone: 'late' },
}

/** The reason codes of the server, as the texts the owner reads (never shown raw). */
export const REASONS: Readonly<Record<string, string>> = {
  'codex-incompatible': 'not compatible with Codex',
  'codex-no-targeted-rule': 'Codex has no targeted rule',
  'no-rule-zone': 'No rules zone on this engine',
  'name-taken': 'a file of yours has this name',
}

export const reasonText = (code: string, t: (key: string) => string): string => t(REASONS[code] ?? code)

/** `#/settings/components/<catalogue>/<kind>/<name>` */
export const componentAddress = (catalogue: string, kind: string, name: string): string =>
  `/settings/components/${[catalogue, kind, name].map(encodeURIComponent).join('/')}`

export const componentUrl = (catalogue: string, kind: string, name: string): string =>
  `/api/library/components/${[catalogue, kind, name].map(encodeURIComponent).join('/')}`

/** What the address names: the component, and a member's file when there is one. */
export function parseItem(item: string): { catalogue: string; kind: string; name: string; file?: string } | undefined {
  const [catalogue, kind, name, ...rest] = item.split('/')
  if (!catalogue || !kind || !name) return undefined
  return { catalogue, kind, name, ...(rest.length > 0 ? { file: rest.join('/') } : {}) }
}

/** « 1 composant importé » and its kin, the count line of E-9's tile. */
export function importedLine(n: number, t: (key: string) => string): string {
  if (n === 0) return t('No component imported')
  return n === 1 ? t('1 component imported') : t('%n components imported').replace('%n', String(n))
}

/** A short date of the import, in the reader's locale. */
export const shortDate = (iso: string, locale: string | undefined): string => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale)
}

/** Accent- and case-folded, so `dietetique` finds `diététique`. */
export const fold = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

/** What a program runs, as one line: the command and its arguments, or the address. */
export const commandLine = (program: Program): string =>
  program.transport === 'http' ? (program.url ?? '') : [program.command ?? '', ...(program.args ?? [])].filter((part) => part !== '').join(' ')

/** « <chemin> », and « · applyTo écrit depuis paths » when the key was renamed for this engine. */
export function landingNote(entry: { readonly transform?: 'paths-to-applyTo' | 'applyTo-to-paths' | undefined }, t: (key: string) => string): string {
  if (entry.transform === 'paths-to-applyTo') return t('applyTo written from paths')
  if (entry.transform === 'applyTo-to-paths') return t('paths written from applyTo')
  return ''
}
