/**
 * Landing a component in the workspace, and taking it away (AD-46, AD-plugin-2
 * to AD-plugin-4).
 *
 * The base is `materializeItem` of `instruction-catalogues.ts`: copy what a
 * member owns, stamp it, never follow a link. What this adds: every file is
 * read at a COMMIT of the clone (the clone does not move), the files a member
 * reaches outside itself are copied to `.adestia/library/<catalogue>/<component>/`,
 * the links that reach them are rewritten, and a lock says what was written.
 *
 * Landing is all or nothing: every target is checked against the managed
 * marker before the first byte is written (a file of the owner's is never
 * overwritten, AD-54), and a failure while writing puts back what was there.
 */

import { createHash } from 'node:crypto'
import { chmod, mkdir, readFile, readdir, rm, rmdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join, posix, resolve, sep } from 'node:path'

import type {
  LibraryImport,
  LibraryLandingReason,
  LibraryLockEntry,
  LibraryMemberKind,
} from '@antorfr/adestia-schemas'

import { retargetRule, type RuleTransform } from './library-rules.js'
import { slugOf, type CatalogueTree, type ResolvedComponent, type ResolvedMember } from './library.js'
import { MANAGED_MARKER, stamped } from './skills.js'

/** One member whose target is held by a file of the owner's. */
interface TakenMember {
  readonly kind: LibraryMemberKind
  readonly name: string
  /** Workspace-relative path of the owner's file or folder. */
  readonly file: string
}

/** « Nom pris »: thrown before anything is written. */
export class LibraryNameTaken extends Error {
  readonly code = 'name-taken'
  constructor(readonly taken: readonly TakenMember[]) {
    super(`name taken by a file that Adestia did not write: ${taken.map((entry) => entry.file).join(', ')}`)
  }
}

/** A component's companions pass the cap (AD-compagnons-1): thrown before anything is written. */
export class LibraryTooLarge extends Error {
  readonly code = 'too-large'
  constructor(
    readonly files: number,
    readonly bytes: number,
  ) {
    super(`too large: ${files} companion files, ${bytes} bytes`)
  }
}

const MAX_COMPANION_FILES = 1000
const MAX_COMPANION_BYTES = 50 * 1024 * 1024

/** Key of a member in a `held` map. */
export const memberKey = (kind: string, name: string): string => `${kind}\0${name}`

interface LandedAnswer {
  readonly import: LibraryImport
  /** Links whose target is not in the catalogue at the pin, left as written. */
  readonly brokenLinks: readonly string[]
  /** Members this engine cannot land, with the reason. */
  readonly notLanded: readonly { readonly kind: LibraryMemberKind; readonly name: string; readonly reason: LibraryLandingReason }[]
}

const TEXT = /\.(md|txt|sh|py|js|json|toml|ya?ml)$/i
const NAME_CHARS = '[A-Za-z0-9_./@+~-]+'

const sha256 = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex')

interface Item {
  readonly origin: string
  readonly target: string
  readonly member: ResolvedMember | undefined
  readonly kind: LibraryMemberKind
  readonly name: string
}

interface Output {
  readonly item: Item
  readonly bytes: Buffer
  readonly rewritten: boolean
  /** The targeting key of a rule renamed for this engine (AD-regles-3). */
  readonly transform?: RuleTransform
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  )
}

async function marked(path: string): Promise<boolean> {
  const text = await readFile(path, 'utf8').catch(() => undefined)
  return text !== undefined && text.includes(MANAGED_MARKER)
}

/** Reads the component's files at the commit and works out every file to write. */
export async function plan(
  tree: CatalogueTree,
  catalogue: string,
  resolved: ResolvedComponent,
): Promise<{ outputs: Output[]; brokenLinks: string[] }> {
  const { component, root } = resolved
  const sharedRoot = posix.join('.adestia', 'library', slugOf(catalogue), slugOf(component.name))
  const landed = resolved.members.filter((member) => member.landing && 'path' in member.landing)

  const queue: Item[] = []
  const fileTarget = new Map<string, string>()
  const folders: { folder: string; target: string }[] = []
  for (const member of landed) {
    const target = (member.landing as { path: string }).path
    if (member.kind === 'skill') folders.push({ folder: member.folder, target })
    for (const file of member.files) {
      const to = member.kind === 'skill' ? posix.join(target, posix.relative(member.folder, file)) : target
      fileTarget.set(file, to)
      queue.push({ origin: file, target: to, member, kind: member.kind, name: member.name })
    }
  }

  const broken = new Set<string>()
  let companionFiles = 0
  let companionBytes = 0
  const registerShared = (origin: string): string | undefined => {
    const known = fileTarget.get(origin)
    if (known) return known
    const inside = root === '' ? origin : posix.relative(root, origin)
    if (inside.startsWith('..')) return undefined
    const target = posix.join(sharedRoot, inside)
    companionFiles += 1
    companionBytes += tree.size(origin)
    if (companionFiles > MAX_COMPANION_FILES || companionBytes > MAX_COMPANION_BYTES) {
      throw new LibraryTooLarge(companionFiles, companionBytes)
    }
    fileTarget.set(origin, target)
    queue.push({ origin, target, member: undefined, kind: 'companion', name: component.name })
    return target
  }

  /** Where a catalogue path lands, registering it as a shared copy when no member owns it. */
  const landedPath = (abs: string): string | undefined => {
    if (tree.has(abs)) return registerShared(abs)
    for (const { folder, target } of folders) {
      if (abs === folder) return target
      if (abs.startsWith(`${folder}/`)) return posix.join(target, posix.relative(folder, abs))
    }
    const inside = root === '' ? abs : posix.relative(root, abs)
    if (inside.startsWith('..')) return undefined
    // The whole folder is counted first, so the refusal says how big it is.
    const fresh = tree.under(abs).filter((file) => !fileTarget.has(file))
    const bytes = fresh.reduce((sum, file) => sum + tree.size(file), 0)
    if (companionFiles + fresh.length > MAX_COMPANION_FILES || companionBytes + bytes > MAX_COMPANION_BYTES) {
      throw new LibraryTooLarge(companionFiles + fresh.length, companionBytes + bytes)
    }
    for (const file of fresh) registerShared(file)
    return posix.join(sharedRoot, inside)
  }

  const rewrite = (text: string, item: Item): string => {
    const own = item.member?.folder
    const within = (abs: string) => own !== undefined && (abs === own || abs.startsWith(`${own}/`))

    const markdown = /(\]\(\s*<?)([^)\s>]*)(>?(?:\s+"[^"]*")?\s*\))/g
    const withLinks = text.replace(markdown, (whole, open: string, raw: string, close: string) => {
      if (raw === '' || raw.startsWith('#') || raw.startsWith('/') || raw.startsWith('$') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) {
        return whole
      }
      const cut = raw.search(/[#?]/)
      const pathPart = cut < 0 ? raw : raw.slice(0, cut)
      const suffix = cut < 0 ? '' : raw.slice(cut)
      let decoded = pathPart
      try {
        decoded = decodeURI(pathPart)
      } catch {
        /* a raw path that is not an encoding stays as written */
      }
      const joined = posix.normalize(posix.join(posix.dirname(item.origin), decoded)).replace(/\/$/, '')
      const abs = joined === '.' ? '' : joined
      if (abs.startsWith('..') || !(tree.has(abs) || tree.hasDirectory(abs))) {
        broken.add(`${item.origin}: ${raw}`)
        return whole
      }
      if (within(abs)) return whole
      const dest = landedPath(abs)
      if (dest === undefined) {
        broken.add(`${item.origin}: ${raw}`)
        return whole
      }
      const relative = posix.relative(posix.dirname(item.target), dest) || posix.basename(dest)
      const next = pathPart.endsWith('/') ? `${relative}/` : relative
      return next === pathPart ? whole : `${open}${next}${suffix}${close}`
    })

    const pluginRoot = new RegExp(`\\$\\{CLAUDE_PLUGIN_ROOT\\}/(${NAME_CHARS})|\\$CLAUDE_PLUGIN_ROOT/(${NAME_CHARS})`, 'g')
    return withLinks.replace(pluginRoot, (whole, braced: string | undefined, bare: string | undefined) => {
      const written = (braced ?? bare ?? '') as string
      // A sentence's full stop is not part of the path.
      const trimmed = written.replace(/[.,]+$/, '')
      const tail = written.slice(trimmed.length)
      const abs = posix.normalize(posix.join(root, trimmed)).replace(/\/$/, '')
      const outside = root !== '' && posix.relative(root, abs).startsWith('..')
      if (outside || abs.startsWith('..') || !(tree.has(abs) || tree.hasDirectory(abs))) {
        broken.add(`${item.origin}: ${whole}`)
        return whole
      }
      const dest = landedPath(abs)
      if (dest === undefined) {
        broken.add(`${item.origin}: ${whole}`)
        return whole
      }
      return `${dest}${tail}`
    })
  }

  const outputs: Output[] = []
  for (let index = 0; index < queue.length; index += 1) {
    const item = queue[index] as Item
    const original = await tree.read(item.origin)
    let bytes = original
    if (TEXT.test(item.origin)) {
      const text = original.toString('utf8')
      const next = rewrite(text, item)
      if (next !== text) bytes = Buffer.from(next, 'utf8')
    }
    let transform: RuleTransform | undefined
    if (item.kind === 'rule' && item.member?.singleFile !== true) {
      const moved = retargetRule(bytes.toString('utf8'), item.target.endsWith('.instructions.md') ? 'applyTo' : 'paths')
      if (moved.transform) {
        transform = moved.transform
        bytes = Buffer.from(moved.text, 'utf8')
      }
    }
    const rewritten = !bytes.equals(original)
    const entry = item.member !== undefined && (item.kind !== 'skill' || posix.basename(item.origin) === 'SKILL.md')
    if (entry && !bytes.toString('utf8').includes(MANAGED_MARKER)) {
      bytes = Buffer.from(stamped(bytes.toString('utf8')), 'utf8')
    }
    outputs.push({ item, bytes, rewritten, ...(transform ? { transform } : {}) })
  }
  return { outputs, brokenLinks: [...broken].sort() }
}

/** Members whose target is held by a file the owner wrote. */
export async function takenMembers(workspaceRoot: string, members: readonly ResolvedMember[]): Promise<TakenMember[]> {
  const taken: TakenMember[] = []
  for (const member of members) {
    if (!member.landing || !('path' in member.landing)) continue
    const target = resolve(workspaceRoot, member.landing.path)
    if (!(await exists(target))) continue
    const entry = member.kind === 'skill' ? join(target, 'SKILL.md') : target
    if (!(await marked(entry))) taken.push({ kind: member.kind, name: member.name, file: member.landing.path })
  }
  return taken
}

/**
 * Lands one component, read from the clone at the tree's commit.
 *
 * @throws LibraryNameTaken before any write, when an owner's file holds a target.
 */
export async function landComponent(options: {
  readonly workspaceRoot: string
  readonly tree: CatalogueTree
  readonly catalogue: string
  readonly resolved: ResolvedComponent
  readonly mark?: 'requested' | 'auto'
  readonly now?: string
  /** Members another import already landed with the same origin bytes (`memberKey` → holder): not written again. */
  readonly held?: ReadonlyMap<string, string>
}): Promise<LandedAnswer> {
  const { workspaceRoot, tree, catalogue, resolved } = options
  const now = options.now ?? new Date().toISOString()
  const root = resolve(workspaceRoot)

  const taken = await takenMembers(root, resolved.members)
  if (taken.length > 0) throw new LibraryNameTaken(taken)

  const planned = await plan(tree, catalogue, resolved)
  const { brokenLinks } = planned
  const held = options.held ?? new Map<string, string>()
  const holderOf = (output: Output): string | undefined =>
    output.item.member === undefined ? undefined : held.get(memberKey(output.item.kind, output.item.name))
  const outputs = planned.outputs.filter((output) => holderOf(output) === undefined)

  // Every target is held in memory and checked before the first write.
  const done: { path: string; previous: Buffer | undefined }[] = []
  const created: string[] = []
  try {
    for (const { item, bytes } of outputs) {
      const path = resolve(root, item.target)
      if (path !== root && !path.startsWith(root + sep)) throw new Error(`${item.target} leaves the workspace`)
      const made = await mkdir(dirname(path), { recursive: true })
      if (made) created.push(made)
      const previous = await readFile(path).catch(() => undefined)
      done.push({ path, previous })
      await writeFile(path, bytes)
      if (tree.executable(item.origin)) await chmod(path, 0o755)
    }
  } catch (error) {
    for (const { path, previous } of done.reverse()) {
      if (previous) await writeFile(path, previous).catch(() => undefined)
      else await rm(path, { force: true }).catch(() => undefined)
    }
    for (const folder of created.reverse()) await rm(folder, { recursive: true, force: true }).catch(() => undefined)
    throw error
  }

  const lock: LibraryLockEntry[] = planned.outputs
    .map((output) => {
      const { item, bytes, rewritten, transform } = output
      const heldBy = holderOf(output)
      return {
        file: item.target,
        member: item.name,
        kind: item.kind,
        originPath: item.origin,
        landedAt: item.target,
        sha256: sha256(bytes),
        rewritten,
        ...(transform ? { transform } : {}),
        ...(heldBy !== undefined ? { heldBy } : {}),
      }
    })
    .sort((a, b) => a.file.localeCompare(b.file))

  const { component } = resolved
  return {
    import: {
      catalogue,
      name: component.name,
      kind: component.kind,
      commit: tree.commit,
      importedAt: now,
      form: resolved.form,
      mark: options.mark ?? 'requested',
      lock,
      description: component.description ?? '',
      programs: [],
      upstream: 'present',
    },
    brokenLinks,
    notLanded: component.members.flatMap((member) =>
      member.landing && 'reason' in member.landing
        ? [{ kind: member.kind, name: member.name, reason: member.landing.reason }]
        : [],
    ),
  }
}

/** Empty folders go, upwards, up to but never including the workspace itself. */
async function pruneEmpty(workspaceRoot: string, start: string): Promise<void> {
  const root = resolve(workspaceRoot)
  let folder = start
  while (folder !== root && folder.startsWith(root + sep)) {
    const entries = await readdir(folder).catch(() => undefined)
    if (!entries || entries.length > 0) return
    await rmdir(folder).catch(() => undefined)
    folder = dirname(folder)
  }
}

/**
 * Removes what an import wrote: each file of its lock, a member only while its
 * entry file still carries the marker (a file somebody took over is theirs),
 * then the folders that are left empty.
 */
export async function removeImport(
  workspaceRoot: string,
  imported: Pick<LibraryImport, 'lock'>,
  /** Files that stay: a member another import takes over (AD-compagnons-4). */
  spare: ReadonlySet<string> = new Set(),
): Promise<{ removed: readonly string[]; kept: readonly string[] }> {
  const root = resolve(workspaceRoot)
  const removed: string[] = []
  const kept: string[] = []

  const entryOf = new Map<string, LibraryLockEntry>()
  for (const entry of imported.lock) {
    if (entry.kind === 'skill' && posix.basename(entry.file) === 'SKILL.md') entryOf.set(entry.member, entry)
  }

  const refused = new Set<string>()
  for (const entry of imported.lock) {
    if (entry.kind === 'companion' || entry.heldBy !== undefined || spare.has(entry.file)) continue
    const guard = entry.kind === 'skill' ? entryOf.get(entry.member) : entry
    if (guard && !(await marked(resolve(root, guard.file)))) refused.add(entry.member + '\0' + entry.kind)
  }

  for (const entry of imported.lock) {
    const path = resolve(root, entry.file)
    if (path !== root && !path.startsWith(root + sep)) continue
    // A member held by another import is not ours to remove.
    if (entry.heldBy !== undefined || spare.has(entry.file)) continue
    if (entry.kind !== 'companion' && refused.has(entry.member + '\0' + entry.kind)) {
      kept.push(entry.file)
      continue
    }
    await rm(path, { force: true })
    removed.push(entry.file)
    await pruneEmpty(root, dirname(path))
  }
  return { removed, kept }
}

/**
 * Boot's repair (AD-plugin-4): every file of the lock that is missing, or whose
 * bytes are no longer the lock's, is written again from the pin. A member's file
 * is rewritten only while its entry still carries the marker — a file somebody
 * took over by removing it is theirs, left and reported; a shared copy is always
 * ours. The lock is not touched: the pin did not move.
 */
export async function repairImport(options: {
  readonly workspaceRoot: string
  readonly tree: CatalogueTree
  readonly catalogue: string
  readonly resolved: ResolvedComponent
  readonly imported: Pick<LibraryImport, 'lock'>
}): Promise<{ repaired: readonly string[]; left: readonly string[]; unknown: readonly string[] }> {
  const { tree, catalogue, resolved, imported } = options
  const root = resolve(options.workspaceRoot)
  const { outputs } = await plan(tree, catalogue, resolved)
  const byTarget = new Map(outputs.map((output) => [output.item.target, output]))

  const entryOf = new Map<string, LibraryLockEntry>()
  for (const entry of imported.lock) {
    if (entry.kind === 'skill' && posix.basename(entry.file) === 'SKILL.md') entryOf.set(entry.member, entry)
  }

  const repaired: string[] = []
  const left: string[] = []
  const unknown: string[] = []
  for (const entry of imported.lock) {
    // A shared member is repaired from its holder's pin only (AD-compagnons-4).
    if (entry.heldBy !== undefined) continue
    const path = resolve(root, entry.file)
    if (path !== root && !path.startsWith(root + sep)) continue
    const present = await readFile(path).catch(() => undefined)
    if (present !== undefined && sha256(present) === entry.sha256) continue

    const output = byTarget.get(entry.file)
    if (!output) {
      unknown.push(entry.file)
      continue
    }
    if (entry.kind !== 'companion') {
      const guard = entry.kind === 'skill' ? (entryOf.get(entry.member) ?? entry) : entry
      const guardPath = resolve(root, guard.file)
      if ((await exists(guardPath)) && !(await marked(guardPath))) {
        left.push(entry.file)
        continue
      }
    }
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, output.bytes)
    if (tree.executable(output.item.origin)) await chmod(path, 0o755)
    repaired.push(entry.file)
  }
  return { repaired, left, unknown }
}

/**
 * A member this import now holds is written again from ITS pin, its links
 * leading to its own companions (AD-compagnons-4). Answers the lock with those
 * entries re-stamped and no longer held.
 */
export async function relandMembers(options: {
  readonly workspaceRoot: string
  readonly tree: CatalogueTree
  readonly catalogue: string
  readonly resolved: ResolvedComponent
  readonly lock: readonly LibraryLockEntry[]
  readonly members: ReadonlySet<string>
}): Promise<LibraryLockEntry[]> {
  const root = resolve(options.workspaceRoot)
  const { outputs } = await plan(options.tree, options.catalogue, options.resolved)
  const byTarget = new Map(
    outputs.filter((output) => output.item.member !== undefined).map((output) => [output.item.target, output]),
  )
  const lock: LibraryLockEntry[] = []
  for (const entry of options.lock) {
    const output = byTarget.get(entry.file)
    if (!options.members.has(memberKey(entry.kind, entry.member)) || !output) {
      lock.push(entry)
      continue
    }
    const path = resolve(root, entry.file)
    if (path !== root && !path.startsWith(root + sep)) continue
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, output.bytes)
    if (options.tree.executable(output.item.origin)) await chmod(path, 0o755)
    const { heldBy: _held, transform: _transform, ...own } = entry
    lock.push({
      ...own,
      sha256: sha256(output.bytes),
      rewritten: output.rewritten,
      ...(output.transform ? { transform: output.transform } : {}),
    })
  }
  return lock
}
