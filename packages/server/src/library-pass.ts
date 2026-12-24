/**
 * Dependencies of the library: how a link resolves, the tree it makes, and the
 * pass that settles the store after a gesture (AD-48, AD-dependances-1 to 3).
 *
 * Reading is never fetching: a link is read in the landed file, or in the clone
 * at the import's pin; an offer is read at the head the clone already holds on
 * disk. A catalogue whose clone is absent offers nothing.
 */

import { execFile } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { posix, resolve } from 'node:path'
import { promisify } from 'node:util'

import type {
  LibraryComponentKind,
  LibraryImport,
  LibraryNeededBy,
  LibraryOwnerFile,
  LibraryPass,
  LibraryRef,
  LibraryRemoval,
  LibraryStayReason,
  LibraryStoreFile,
  LibraryTreeNode,
} from '@antorfr/adestia-schemas'

import { field, parseFrontmatter } from './frontmatter.js'
import { type CatalogueTree, type Engine, findComponent, type LibraryScan, openTree, type ResolvedComponent, scanLibrary } from './library.js'
import { landComponent, LibraryNameTaken, removeImport, takenMembers } from './library-land.js'
import { type DeclaredLink, memberLinks, pluginLinks } from './library-links.js'
import { MANAGED_MARKER } from './skills.js'

const exec = promisify(execFile)
const GIT_TIMEOUT_MS = 60_000
const FULL_SHA = /^[0-9a-f]{40}$/
/** AD-dependances-3: what one pass installs at most; the rest waits for the next. */
const MAX_INSTALLS = 50

export interface PassEnv {
  readonly workspaceRoot: string
  readonly engine: () => Engine
  readonly cloneDir: (catalogue: string) => string
  readonly log: (message: string) => void
}

interface PassTransaction {
  read(): Promise<LibraryStoreFile>
  write(store: LibraryStoreFile): Promise<void>
}

interface Offered {
  readonly commit: string
  readonly tree: CatalogueTree
  readonly scan: LibraryScan
}

const keyOf = (ref: LibraryRef): string => `${ref.catalogue}/${ref.kind}/${ref.name}`
const refOf = (entry: LibraryImport): LibraryRef => ({ catalogue: entry.catalogue, kind: entry.kind, name: entry.name })

/** What a read of a clone costs once: scans per (catalogue, engine, commit), warnings once per file. */
export class LinkReader {
  readonly #env: PassEnv
  readonly #scans = new Map<string, Promise<Offered | undefined>>()
  readonly #warned = new Set<string>()
  readonly #heads = new Map<string, Promise<string | undefined>>()

  constructor(env: PassEnv) {
    this.#env = env
  }

  get env(): PassEnv {
    return this.#env
  }

  warn(path: string, fieldName: string): void {
    const message = `library: ${path}: unreadable ${fieldName}`
    if (this.#warned.has(message)) return
    this.#warned.add(message)
    this.#env.log(message)
  }

  /** The head the clone holds on disk; never fetched. */
  head(catalogue: string): Promise<string | undefined> {
    const known = this.#heads.get(catalogue)
    if (known) return known
    const made = this.#readHead(catalogue)
    this.#heads.set(catalogue, made)
    return made
  }

  async #readHead(catalogue: string): Promise<string | undefined> {
    try {
      const { stdout } = await exec('git', ['-C', this.#env.cloneDir(catalogue), 'rev-parse', 'HEAD'], { timeout: GIT_TIMEOUT_MS })
      const sha = stdout.trim()
      return FULL_SHA.test(sha) ? sha : undefined
    } catch {
      return undefined
    }
  }

  /** The catalogue at a commit the clone holds; `undefined` when it does not, or cannot be read. */
  scanAt(catalogue: string, commit: string): Promise<Offered | undefined> {
    const engine = this.#env.engine()
    const key = `${catalogue}\0${engine.id}\0${commit}`
    const known = this.#scans.get(key)
    if (known) return known
    const made = (async (): Promise<Offered | undefined> => {
      if (!FULL_SHA.test(commit)) return undefined
      const dir = this.#env.cloneDir(catalogue)
      try {
        await exec('git', ['-C', dir, 'cat-file', '-e', `${commit}^{commit}`], { timeout: GIT_TIMEOUT_MS })
        const tree = await openTree(dir, commit)
        return { commit, tree, scan: await scanLibrary({ tree, catalogue, engine }) }
      } catch {
        return undefined
      }
    })()
    this.#scans.set(key, made)
    return made
  }

  async offered(catalogue: string): Promise<Offered | undefined> {
    const head = await this.head(catalogue)
    return head === undefined ? undefined : this.scanAt(catalogue, head)
  }
}

interface OwnerEntry {
  readonly file: LibraryOwnerFile
  readonly text: string
}

/** A component whose links are read: an import, or what a catalogue offers. */
type Subject =
  | { readonly source: 'import'; readonly ref: LibraryRef; readonly entry: LibraryImport }
  | { readonly source: 'offer'; readonly ref: LibraryRef; readonly resolved: ResolvedComponent; readonly tree: CatalogueTree; readonly commit: string }

type Resolution =
  | { readonly state: 'present'; readonly ref: LibraryRef; readonly inPlugin?: string }
  | { readonly state: 'yours' | 'conflict'; readonly file: LibraryOwnerFile }
  | { readonly state: 'arrive'; readonly ref: LibraryRef; readonly subject: Extract<Subject, { source: 'offer' }>; readonly inPlugin?: string }
  | { readonly state: 'missing'; readonly reason: string }

interface Links {
  readonly links: readonly DeclaredLink[]
  /** False when something that may link could not be read: nothing may then be removed for it. */
  readonly complete: boolean
}

const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The state of the library at one moment, read lazily and once. */
export class World {
  readonly store: LibraryStoreFile
  readonly #reader: LinkReader
  readonly #unplaced: ReadonlyMap<string, string>
  readonly #links = new Map<string, Promise<Links>>()
  readonly #resolutions = new Map<string, Promise<Resolution>>()
  #owner: Promise<OwnerEntry[]> | undefined

  constructor(reader: LinkReader, store: LibraryStoreFile, unplaced: ReadonlyMap<string, string>) {
    this.#reader = reader
    this.store = store
    this.#unplaced = unplaced
  }

  get reader(): LinkReader {
    return this.#reader
  }

  subjectOfImport(entry: LibraryImport): Subject {
    return { source: 'import', ref: refOf(entry), entry }
  }

  async subjectOfOffer(catalogue: string, commit: string, kind: LibraryComponentKind, name: string): Promise<Subject | undefined> {
    const at = await this.#reader.scanAt(catalogue, commit)
    const resolved = at ? findComponent(at.scan, kind, name) : undefined
    if (!at || !resolved) return undefined
    return { source: 'offer', ref: { catalogue, kind, name }, resolved, tree: at.tree, commit }
  }

  // ── the owner's files ────────────────────────────────────────────────────

  /** The unmarked files of the zones the active engine reads (skills, agents); read on every world. */
  owner(): Promise<OwnerEntry[]> {
    this.#owner ??= this.#readOwner()
    return this.#owner
  }

  async #readOwner(): Promise<OwnerEntry[]> {
    const { workspaceRoot, engine } = this.#reader.env
    const root = resolve(workspaceRoot)
    const found: OwnerEntry[] = []
    const seen = new Set<string>()
    const add = (path: string, kind: 'skill' | 'agent', fallback: string, text: string): void => {
      if (text.includes(MANAGED_MARKER) || seen.has(path)) return
      seen.add(path)
      const name = field(parseFrontmatter(text), 'name') ?? fallback
      found.push({ file: { path, name, kind }, text })
    }
    for (const zone of engine().zones) {
      if ((zone.kind !== 'skill' && zone.kind !== 'agent') || zone.entry === undefined) continue
      const folder = resolve(root, zone.path)
      const children = await readdir(folder, { withFileTypes: true }).catch(() => [])
      if (zone.kind === 'skill' && zone.entry.includes('/')) {
        for (const child of children) {
          if (!child.isDirectory()) continue
          const path = posix.join(zone.path, child.name, 'SKILL.md')
          const text = await readFile(resolve(root, path), 'utf8').catch(() => undefined)
          if (text !== undefined) add(path, 'skill', child.name, text)
        }
      } else if (zone.kind === 'agent' && !zone.entry.includes('/')) {
        const shape = new RegExp(`^${escapeRegex(zone.entry).replace('<name>', '(.+)')}$`)
        for (const child of children) {
          const match = child.isFile() ? shape.exec(child.name) : null
          if (!match) continue
          const path = posix.join(zone.path, child.name)
          const text = await readFile(resolve(root, path), 'utf8').catch(() => undefined)
          if (text !== undefined) add(path, 'agent', match[1] as string, text)
        }
      }
    }
    return found.sort((a, b) => a.file.path.localeCompare(b.file.path))
  }

  async ownerLinks(entry: OwnerEntry): Promise<readonly DeclaredLink[]> {
    return memberLinks(entry.file.kind, entry.text, (fieldName) => this.#reader.warn(entry.file.path, fieldName))
  }

  // ── what a component links to ────────────────────────────────────────────

  linksOf(subject: Subject): Promise<Links> {
    // An offer is read at a commit: the same component at two commits has two sets of links.
    const key = `${subject.source}\0${keyOf(subject.ref)}${subject.source === 'offer' ? `\0${subject.commit}` : ''}`
    const known = this.#links.get(key)
    if (known) return known
    const made = this.#readLinks(subject)
    this.#links.set(key, made)
    return made
  }

  async #readLinks(subject: Subject): Promise<Links> {
    const warn = (path: string) => (fieldName: string) => this.#reader.warn(`${subject.ref.catalogue}:${path}`, fieldName)
    const links: DeclaredLink[] = []
    let complete = true
    const own = new Set<string>([`${subject.ref.kind}\0${subject.ref.name}`])

    if (subject.source === 'offer') {
      const { resolved, tree } = subject
      if (subject.ref.kind === 'plugin') links.push(...pluginLinks(resolved.dependencies, warn(resolved.form)))
      for (const member of resolved.members) {
        if (member.kind !== 'skill' && member.kind !== 'agent') continue
        own.add(`${member.kind}\0${member.name}`)
        const path = member.kind === 'skill' ? posix.join(member.originPath, 'SKILL.md') : member.originPath
        const text = tree.has(path) ? (await tree.read(path)).toString('utf8') : ''
        links.push(...memberLinks(member.kind, text, warn(path)))
      }
    } else {
      const { entry } = subject
      const root = resolve(this.#reader.env.workspaceRoot)
      const at = entry.commit === '' ? undefined : await this.#reader.scanAt(entry.catalogue, entry.commit)
      const resolved = at ? findComponent(at.scan, entry.kind, entry.name) : undefined
      if (entry.commit !== '' && !resolved) complete = false
      if (entry.kind === 'plugin' && resolved) links.push(...pluginLinks(resolved.dependencies, warn(resolved.form)))

      // Members: what the lock landed, and (read at the pin) what this engine did not land.
      const members: { kind: 'skill' | 'agent'; name: string; landed: string | undefined; origin: string | undefined }[] = []
      for (const lock of entry.lock) {
        const isEntry = lock.kind === 'agent' || (lock.kind === 'skill' && posix.basename(lock.file) === 'SKILL.md')
        if (!isEntry || (lock.kind !== 'skill' && lock.kind !== 'agent')) continue
        members.push({ kind: lock.kind, name: lock.member, landed: lock.file, origin: lock.originPath })
      }
      for (const member of resolved?.members ?? []) {
        if (member.kind !== 'skill' && member.kind !== 'agent') continue
        if (members.some((candidate) => candidate.kind === member.kind && candidate.name === member.name)) continue
        members.push({
          kind: member.kind,
          name: member.name,
          landed: undefined,
          origin: member.kind === 'skill' ? posix.join(member.originPath, 'SKILL.md') : member.originPath,
        })
      }
      for (const member of members) {
        own.add(`${member.kind}\0${member.name}`)
        let text: string | undefined
        if (member.landed !== undefined) text = await readFile(resolve(root, member.landed), 'utf8').catch(() => undefined)
        if (text === undefined && at && member.origin !== undefined && at.tree.has(member.origin)) {
          text = (await at.tree.read(member.origin)).toString('utf8')
        }
        if (text === undefined) {
          complete = false
          continue
        }
        links.push(...memberLinks(member.kind, text, warn(member.landed ?? member.origin ?? member.name)))
      }
    }
    // A link to the component itself, or to a member of its own, links nothing.
    return { links: links.filter((link) => !own.has(`${link.kind}\0${link.name}`)), complete }
  }

  // ── how a link resolves ──────────────────────────────────────────────────

  resolve(link: DeclaredLink, from: string | undefined): Promise<Resolution> {
    const key = `${link.kind}\0${link.name}\0${link.marketplace ?? ''}\0${from ?? ''}`
    const known = this.#resolutions.get(key)
    if (known) return known
    const made = this.#resolveNow(link, from)
    this.#resolutions.set(key, made)
    return made
  }

  async #resolveNow(link: DeclaredLink, from: string | undefined): Promise<Resolution> {
    // 1. Déjà là: an import holds it, or one of its members does.
    const imports = this.store.imports
    const direct = imports.find((entry) => entry.kind === link.kind && entry.name === link.name)
    if (direct) return { state: 'present', ref: refOf(direct) }
    if (link.kind !== 'plugin') {
      const holder = imports.find((entry) =>
        entry.lock.some(
          (lock) => lock.kind === link.kind && lock.member === link.name && (lock.kind !== 'skill' || posix.basename(lock.file) === 'SKILL.md'),
        ),
      )
      if (holder) return { state: 'present', ref: refOf(holder), ...(holder.kind === 'plugin' ? { inPlugin: holder.name } : {}) }
    }

    // 2. An owner's file holds the name: Conflit when a catalogue offers it too, else À vous.
    if (link.kind !== 'plugin') {
      const mine = (await this.owner()).find((entry) => entry.file.kind === link.kind && entry.file.name === link.name)
      if (mine) {
        const offered = await this.#offer(link, from)
        return { state: offered ? 'conflict' : 'yours', file: mine.file }
      }
    }

    // 3. Arrive: a declared catalogue offers it.
    const offered = await this.#offer(link, from)
    if (!offered) return { state: 'missing', reason: 'not-offered' }
    const failure = this.#unplaced.get(keyOf(offered.subject.ref))
    if (failure !== undefined) return { state: 'missing', reason: failure }
    // 4. Introuvable when the landing itself would refuse it.
    const taken = await takenMembers(this.#reader.env.workspaceRoot, offered.subject.resolved.members)
    if (taken.length > 0) return { state: 'missing', reason: 'name-taken' }
    return {
      state: 'arrive',
      ref: offered.subject.ref,
      subject: offered.subject,
      ...(offered.inPlugin !== undefined ? { inPlugin: offered.inPlugin } : {}),
    }
  }

  async #offer(
    link: DeclaredLink,
    from: string | undefined,
  ): Promise<{ subject: Extract<Subject, { source: 'offer' }>; inPlugin?: string } | undefined> {
    const declared = this.store.catalogues.map((catalogue) => catalogue.id)
    const order: string[] = []
    const push = (id: string | undefined): void => {
      if (id !== undefined && declared.includes(id) && !order.includes(id)) order.push(id)
    }
    push(from)
    if (link.marketplace !== undefined) {
      for (const id of declared) {
        if (id === link.marketplace || (await this.#reader.offered(id))?.scan.marketplaces.includes(link.marketplace)) {
          push(id)
          break
        }
      }
    }
    for (const id of declared) push(id)

    for (const id of order) {
      const at = await this.#reader.offered(id)
      if (!at) continue
      const exact = at.scan.components.find((entry) => entry.component.kind === link.kind && entry.component.name === link.name)
      const hosted =
        exact ??
        (link.kind === 'plugin'
          ? undefined
          : at.scan.components.find(
              (entry) =>
                entry.component.kind === 'plugin' &&
                entry.members.some((member) => member.kind === link.kind && member.name === link.name),
            ))
      if (!hosted) continue
      const subject = await this.subjectOfOffer(id, at.commit, hosted.component.kind, hosted.component.name)
      if (subject?.source !== 'offer') continue
      return { subject, ...(exact === undefined ? { inPlugin: hosted.component.name } : {}) }
    }
    return undefined
  }
}

// ── the tree ──────────────────────────────────────────────────────────────────

/** The links of a component as nodes, each carrying what it resolved to; a node already on the path ends there. */
export async function treeOf(world: World, subject: Subject): Promise<LibraryTreeNode[]> {
  return branch(world, subject, new Set([keyOf(subject.ref)]))
}

async function branch(world: World, subject: Subject, path: ReadonlySet<string>): Promise<LibraryTreeNode[]> {
  const { links } = await world.linksOf(subject)
  const nodes: LibraryTreeNode[] = []
  for (const link of links) {
    const resolution = await world.resolve(link, subject.ref.catalogue)
    const base = {
      kind: link.kind,
      name: link.name,
      via: link.via,
      ...(link.version !== undefined ? { version: link.version } : {}),
    }
    if (resolution.state === 'present' || resolution.state === 'arrive') {
      const key = keyOf(resolution.ref)
      if (key === keyOf(subject.ref)) continue
      let children: LibraryTreeNode[] = []
      const cycle = path.has(key)
      if (!cycle) {
        const next =
          resolution.state === 'arrive'
            ? resolution.subject
            : (() => {
                const held = world.store.imports.find((entry) => keyOf(refOf(entry)) === key)
                return held ? world.subjectOfImport(held) : undefined
              })()
        if (next) children = await branch(world, next, new Set([...path, key]))
      }
      nodes.push({
        ...base,
        state: resolution.state,
        component: resolution.ref,
        ...(resolution.inPlugin !== undefined ? { inPlugin: resolution.inPlugin } : {}),
        ...(cycle ? { cycle: true } : {}),
        children,
      })
    } else if (resolution.state === 'missing') {
      nodes.push({ ...base, state: 'missing', reason: resolution.reason, children: [] })
    } else {
      nodes.push({ ...base, state: resolution.state, file: resolution.file, children: [] })
    }
  }
  return nodes
}

/** `dependencies` of an import's row: distinct nodes, and those that are not satisfied (`deferred` is only waiting). */
export function countTree(nodes: readonly LibraryTreeNode[]): { count: number; conflicts: number } {
  const seen = new Map<string, LibraryTreeNode>()
  const visit = (list: readonly LibraryTreeNode[]): void => {
    for (const node of list) {
      const key = `${node.kind}\0${node.name}`
      if (!seen.has(key)) seen.set(key, node)
      visit(node.children)
    }
  }
  visit(nodes)
  let conflicts = 0
  for (const node of seen.values()) {
    if (node.state === 'conflict' || (node.state === 'missing' && node.reason !== 'deferred')) conflicts += 1
  }
  return { count: seen.size, conflicts }
}

// ── who reaches what ──────────────────────────────────────────────────────────

type Arrival = { readonly key: string; readonly subject: Extract<Subject, { source: 'offer' }> }
type PassLink = { kind: 'plugin' | 'skill' | 'agent'; name: string; from: LibraryRef }

interface Reach {
  readonly reached: ReadonlySet<string>
  readonly arrivals: readonly Arrival[]
  readonly conflicts: readonly PassLink[]
  readonly missing: readonly (PassLink & { reason: string })[]
  /** Every link that matters could be read. */
  readonly complete: boolean
}

/**
 * The closure, through resolved links, from `roots` (and, when asked, from the
 * owner's files, whose links keep what they name but never install it).
 */
async function reach(
  world: World,
  roots: readonly LibraryImport[],
  withOwner: boolean,
  excluded: ReadonlySet<string> = new Set(),
): Promise<Reach> {
  const reached = new Set<string>()
  const queue: LibraryImport[] = []
  const arrivals = new Map<string, Arrival>()
  const conflicts = new Map<string, PassLink>()
  const missing = new Map<string, PassLink & { reason: string }>()
  let complete = true

  const enter = (entry: LibraryImport): void => {
    const key = keyOf(refOf(entry))
    if (reached.has(key) || excluded.has(key)) return
    reached.add(key)
    queue.push(entry)
  }
  for (const root of roots) enter(root)
  if (withOwner) {
    for (const entry of await world.owner()) {
      for (const link of await world.ownerLinks(entry)) {
        const resolution = await world.resolve(link, undefined)
        if (resolution.state !== 'present') continue
        const held = world.store.imports.find((candidate) => keyOf(refOf(candidate)) === keyOf(resolution.ref))
        if (held) enter(held)
      }
    }
  }

  for (let index = 0; index < queue.length; index += 1) {
    const entry = queue[index] as LibraryImport
    const subject = world.subjectOfImport(entry)
    const { links, complete: readable } = await world.linksOf(subject)
    if (!readable) complete = false
    for (const link of links) {
      const resolution = await world.resolve(link, entry.catalogue)
      const from = refOf(entry)
      const id = `${keyOf(from)}\0${link.kind}\0${link.name}`
      if (resolution.state === 'present') {
        const held = world.store.imports.find((candidate) => keyOf(refOf(candidate)) === keyOf(resolution.ref))
        if (held) enter(held)
      } else if (resolution.state === 'arrive') {
        const key = keyOf(resolution.ref)
        if (!arrivals.has(key)) arrivals.set(key, { key, subject: resolution.subject })
      } else if (resolution.state === 'conflict') {
        conflicts.set(id, { kind: link.kind, name: link.name, from })
      } else if (resolution.state === 'missing') {
        missing.set(id, { kind: link.kind, name: link.name, from, reason: resolution.reason })
      }
    }
  }
  return { reached, arrivals: [...arrivals.values()], conflicts: [...conflicts.values()], missing: [...missing.values()], complete }
}

/** For an `auto` import: the oldest `requested` import whose closure reaches it. */
export async function cameWith(world: World, target: LibraryImport): Promise<LibraryRef | null> {
  if (target.mark !== 'auto') return null
  const requested = world.store.imports
    .filter((entry) => entry.mark === 'requested')
    .sort((a, b) => a.importedAt.localeCompare(b.importedAt))
  for (const root of requested) {
    const { reached } = await reach(world, [root], false)
    if (reached.has(keyOf(refOf(target)))) return refOf(root)
  }
  return null
}

/** The imports and the owner's files whose links resolve to this import. */
export async function neededBy(
  world: World,
  target: LibraryImport,
  ignoring: ReadonlySet<string> = new Set(),
): Promise<LibraryNeededBy[]> {
  const targetKey = keyOf(refOf(target))
  const needed: LibraryNeededBy[] = []
  for (const entry of world.store.imports) {
    if (keyOf(refOf(entry)) === targetKey || ignoring.has(keyOf(refOf(entry)))) continue
    const { links } = await world.linksOf(world.subjectOfImport(entry))
    for (const link of links) {
      const resolution = await world.resolve(link, entry.catalogue)
      if (resolution.state === 'present' && keyOf(resolution.ref) === targetKey) {
        needed.push({ component: refOf(entry) })
        break
      }
    }
  }
  for (const entry of await world.owner()) {
    for (const link of await world.ownerLinks(entry)) {
      const resolution = await world.resolve(link, undefined)
      if (resolution.state === 'present' && keyOf(resolution.ref) === targetKey) {
        needed.push({ file: entry.file })
        break
      }
    }
  }
  return needed
}

// ── the removal ───────────────────────────────────────────────────────────────

type RemovalMode = 'remove' | 'keep'

interface RemovalSimulation {
  /** What the answer takes away, the component first. */
  readonly leaving: readonly LibraryImport[]
  /** What the answer keeps that would have left with the component: marked `requested`. */
  readonly kept: readonly LibraryImport[]
  readonly blockedBy: readonly LibraryNeededBy[]
}

/** The owner's files and imports that stay (the owner's first: it is the one who can act) and whose links resolve to what leaves. */
async function blockers(world: World, leaving: ReadonlySet<string>): Promise<LibraryNeededBy[]> {
  const found: LibraryNeededBy[] = []
  for (const entry of await world.owner()) {
    for (const link of await world.ownerLinks(entry)) {
      const resolution = await world.resolve(link, undefined)
      if (resolution.state === 'present' && leaving.has(keyOf(resolution.ref))) {
        found.push({ file: entry.file })
        break
      }
    }
  }
  for (const entry of world.store.imports) {
    if (leaving.has(keyOf(refOf(entry)))) continue
    const { links } = await world.linksOf(world.subjectOfImport(entry))
    for (const link of links) {
      const resolution = await world.resolve(link, entry.catalogue)
      if (resolution.state === 'present' && leaving.has(keyOf(resolution.ref))) {
        found.push({ component: refOf(entry) })
        break
      }
    }
  }
  return found
}

/**
 * What the pass would do without `target` (AD-dependances-4): its automatic
 * dependencies that nothing else reaches leave with it (`remove`), or stay,
 * marked `requested` (`keep`). Either way what stays may not link to what leaves.
 */
export async function simulateRemoval(world: World, target: LibraryImport, mode: RemovalMode): Promise<RemovalSimulation> {
  const targetKey = keyOf(refOf(target))
  const without = new Set([targetKey])
  const roots = world.store.imports.filter((entry) => entry.mark === 'requested' && keyOf(refOf(entry)) !== targetKey)
  const after = await reach(world, roots, true, without)
  // An unreadable link may keep an automatic import: then nothing is taken for it.
  const orphans = after.complete
    ? world.store.imports.filter((entry) => entry.mark === 'auto' && !after.reached.has(keyOf(refOf(entry))) && keyOf(refOf(entry)) !== targetKey)
    : []
  const own = await reach(world, [target], false)
  const mine = orphans.filter((entry) => own.reached.has(keyOf(refOf(entry))))
  if (mode === 'remove') {
    const leaving = [target, ...orphans]
    return { leaving, kept: [], blockedBy: await blockers(world, new Set(leaving.map((entry) => keyOf(refOf(entry))))) }
  }
  return { leaving: [target], kept: mine, blockedBy: await blockers(world, without) }
}

/** `GET …/removal`: both answers, side by side. */
export async function describeRemoval(world: World, target: LibraryImport): Promise<LibraryRemoval> {
  const remove = await simulateRemoval(world, target, 'remove')
  const keep = await simulateRemoval(world, target, 'keep')
  const leaving = new Set(remove.leaving.map((entry) => keyOf(refOf(entry))))
  const closure = await reach(world, [target], false)
  const staying: { ref: LibraryRef; because: LibraryStayReason }[] = []
  for (const entry of world.store.imports) {
    const key = keyOf(refOf(entry))
    if (key === keyOf(refOf(target)) || !closure.reached.has(key) || leaving.has(key)) continue
    const needers = entry.mark === 'requested' ? [] : await neededBy(world, entry, leaving)
    const first = needers.find((needer) => 'file' in needer) ?? needers[0]
    staying.push({ ref: refOf(entry), because: first ?? 'was-there' })
  }
  return {
    remove: { leaving: remove.leaving.map(refOf), staying, blockedBy: remove.blockedBy },
    keep: { kept: keep.kept.map(refOf), blockedBy: keep.blockedBy },
    blockedBy: keep.blockedBy,
  }
}

// ── the pass ──────────────────────────────────────────────────────────────────

/**
 * `settle` (AD-dependances-3), inside the store's write chain. Installs what a
 * reached link offers (at the head each clone holds, 50 at most), removes the
 * `auto` imports nothing reaches, and writes nothing when it did neither.
 * `unplaced` is filled with what could not be placed, for the screens to say.
 */
export async function settle(
  env: PassEnv,
  tx: PassTransaction,
  unplaced: Map<string, string>,
  reason: string,
  stopped: () => boolean = () => false,
): Promise<LibraryPass> {
  const reader = new LinkReader(env)
  let store = await tx.read()
  const installed: LibraryRef[] = []
  let last: Reach
  let world: World

  for (;;) {
    world = new World(reader, store, unplaced)
    last = await reach(world, store.imports.filter((entry) => entry.mark === 'requested'), true)
    if (last.arrivals.length === 0 || stopped()) break

    let progressed = false
    for (const arrival of last.arrivals) {
      if (stopped()) break
      if (installed.length >= MAX_INSTALLS) {
        unplaced.set(arrival.key, 'deferred')
        progressed = true
        continue
      }
      const { ref, resolved, tree } = arrival.subject
      try {
        const landed = await landComponent({
          workspaceRoot: env.workspaceRoot,
          tree,
          catalogue: ref.catalogue,
          resolved,
          mark: 'auto',
        })
        store = { ...store, imports: [...store.imports, landed.import] }
        await tx.write(store)
        installed.push(ref)
      } catch (error) {
        unplaced.set(arrival.key, error instanceof LibraryNameTaken ? 'name-taken' : (error as Error).message)
      }
      progressed = true
    }
    if (installed.length >= MAX_INSTALLS) {
      const waiting = last.arrivals.filter((arrival) => unplaced.get(arrival.key) === 'deferred').length
      if (waiting > 0) env.log(`library: ${waiting} dependencies wait for the next pass (${MAX_INSTALLS} installations at most)`)
    }
    if (!progressed) break
  }

  // Nothing that is not reached stays `auto` — unless a link that may keep it could not be read.
  const removed: LibraryRef[] = []
  const stale = store.imports.filter((entry) => entry.mark === 'auto' && !last.reached.has(keyOf(refOf(entry))))
  if (stale.length > 0 && !last.complete) {
    env.log(`library: ${stale.length} automatic import(s) kept: a link that may reach them could not be read`)
  } else if (stale.length > 0 && !stopped()) {
    const gone = new Set(stale.map((entry) => keyOf(refOf(entry))))
    const candidates = { ...store.candidates }
    for (const key of gone) delete candidates[key]
    store = { ...store, imports: store.imports.filter((entry) => !gone.has(keyOf(refOf(entry)))), candidates }
    // The store first: a crash between the two leaves files nobody lists, not a list that boot would put back.
    await tx.write(store)
    for (const entry of stale) {
      await removeImport(env.workspaceRoot, entry)
      removed.push(refOf(entry))
    }
  }
  if (installed.length > 0 || removed.length > 0) {
    env.log(`library: pass (${reason}) installed ${installed.length}, removed ${removed.length}`)
  }

  const final =
    removed.length > 0 || unplaced.size > 0
      ? await reach(new World(reader, store, unplaced), store.imports.filter((entry) => entry.mark === 'requested'), true)
      : last
  return { installed, removed, conflicts: final.conflicts, missing: final.missing }
}
