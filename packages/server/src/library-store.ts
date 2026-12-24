/**
 * The library's store: `D/instruction-catalogues.json` at schema 2 (AD-plugin-5).
 *
 * Declared catalogues, what was imported from them (with one lock entry per
 * landed file), and the update candidates. Same discipline as `McpStore`:
 * written only by this process, serialised, atomic (tmp + rename) and 0600
 * because a catalogue may carry a bearer token.
 *
 * A file without `schema` is the first store (one list of catalogues, each with
 * imports of single items). It is migrated once, the first time it is read:
 * each old import becomes an import of a one-member component, its lock built
 * from the files as they stand on disk, pinned to the commit the clone holds.
 * The old file is kept beside as `.schema1`. No file of the workspace moves.
 * A file from a newer schema is refused and left untouched.
 */

import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { chmod, copyFile, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { promisify } from 'node:util'

import type {
  LibraryCandidate,
  LibraryCandidateConflict,
  LibraryCatalogue,
  LibraryComponentKind,
  LibraryImport,
  LibraryLockEntry,
  LibraryLockKind,
  LibraryMemberKind,
  LibraryProgram,
  LibraryStoreFile,
} from '@antorfr/adestia-schemas'

const run = promisify(execFile)

const LIBRARY_SCHEMA = 2

/** A store written by a newer product: refused rather than read wrong. */
export class LibrarySchemaError extends Error {
  constructor(readonly found: unknown) {
    super(`instruction-catalogues.json has schema ${String(found)}, this version reads up to ${LIBRARY_SCHEMA}`)
    this.name = 'LibrarySchemaError'
  }
}

const KINDS: ReadonlySet<string> = new Set(['plugin', 'skill', 'agent', 'instruction'])
const MEMBER_KINDS: ReadonlySet<string> = new Set(['skill', 'agent', 'rule', 'companion', 'program-file'])
const isObject = (raw: unknown): raw is Record<string, unknown> =>
  raw !== null && typeof raw === 'object' && !Array.isArray(raw)
const strings = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((s): s is string => typeof s === 'string') : [])

function readCatalogue(raw: unknown): LibraryCatalogue | undefined {
  if (!isObject(raw)) return undefined
  const { id, repo, ref, token, autoUpdate } = raw
  if (typeof id !== 'string' || id === '') return undefined
  if (typeof repo !== 'string' || repo === '') return undefined
  if (typeof ref !== 'string' || ref === '') return undefined
  if (token !== undefined && typeof token !== 'string') return undefined
  return { id, repo, ref, ...(token !== undefined ? { token } : {}), autoUpdate: autoUpdate === true }
}

function readLock(raw: unknown): LibraryLockEntry | undefined {
  if (!isObject(raw)) return undefined
  const { file, member, kind, originPath, landedAt, sha256, rewritten, heldBy, transform } = raw
  if (typeof file !== 'string' || file === '') return undefined
  if (typeof member !== 'string' || typeof originPath !== 'string') return undefined
  if (typeof kind !== 'string' || !MEMBER_KINDS.has(kind)) return undefined
  if (typeof landedAt !== 'string' || typeof sha256 !== 'string') return undefined
  return {
    file,
    member,
    kind: kind as LibraryLockKind,
    originPath,
    landedAt,
    sha256,
    rewritten: rewritten === true,
    ...(transform === 'paths-to-applyTo' || transform === 'applyTo-to-paths' ? { transform } : {}),
    ...(typeof heldBy === 'string' && heldBy !== '' ? { heldBy } : {}),
  }
}

function readImport(raw: unknown): LibraryImport | undefined {
  if (!isObject(raw)) return undefined
  const { catalogue, name, kind, commit, importedAt, form, mark, lock, description, programs, checkedAt, upstream } = raw
  if (typeof catalogue !== 'string' || catalogue === '') return undefined
  if (typeof name !== 'string' || name === '') return undefined
  if (typeof kind !== 'string' || !KINDS.has(kind)) return undefined
  const programList: LibraryProgram[] = []
  for (const entry of Array.isArray(programs) ? programs : []) {
    if (isObject(entry) && typeof entry.server === 'string' && typeof entry.sha256 === 'string') {
      programList.push({ server: entry.server, sha256: entry.sha256 })
    }
  }
  return {
    catalogue,
    name,
    kind: kind as LibraryComponentKind,
    commit: typeof commit === 'string' ? commit : '',
    importedAt: typeof importedAt === 'string' ? importedAt : '',
    form: typeof form === 'string' ? form : '',
    mark: mark === 'auto' ? 'auto' : 'requested',
    lock: (Array.isArray(lock) ? lock : []).map(readLock).filter((e): e is LibraryLockEntry => e !== undefined),
    description: typeof description === 'string' ? description : '',
    programs: programList,
    ...(typeof checkedAt === 'string' ? { checkedAt } : {}),
    upstream: upstream === 'missing' ? 'missing' : 'present',
    ...(isObject(raw.lastChange) ? { lastChange: raw.lastChange as unknown as LibraryImport['lastChange'] } : {}),
    ...(typeof raw.seenAt === 'string' ? { seenAt: raw.seenAt } : {}),
  } as LibraryImport
}

function readCandidates(raw: unknown): Record<string, LibraryCandidate> {
  const kept: Record<string, LibraryCandidate> = {}
  if (!isObject(raw)) return kept
  for (const [key, value] of Object.entries(raw)) {
    if (!isObject(value) || typeof value.commit !== 'string') continue
    kept[key] = {
      commit: value.commit,
      checkedAt: typeof value.checkedAt === 'string' ? value.checkedAt : '',
      added: strings(value.added),
      changed: strings(value.changed),
      removed: strings(value.removed),
      dependencies: {
        arrive: strings(isObject(value.dependencies) ? value.dependencies.arrive : undefined),
        leave: strings(isObject(value.dependencies) ? value.dependencies.leave : undefined),
      },
      programs: {
        gained: strings(isObject(value.programs) ? value.programs.gained : undefined),
        changed: strings(isObject(value.programs) ? value.programs.changed : undefined),
      },
      conflicts: (Array.isArray(value.conflicts) ? value.conflicts : []).filter(
        (item): item is LibraryCandidateConflict => isObject(item) && (item.reason === 'name-taken' || item.reason === 'shared-member'),
      ),
    }
  }
  return kept
}

const empty = (): LibraryStoreFile => ({ schema: 2, catalogues: [], imports: [], candidates: {} })

function readStore(parsed: unknown): LibraryStoreFile {
  if (!isObject(parsed)) return empty()
  return {
    schema: 2,
    catalogues: (Array.isArray(parsed.catalogues) ? parsed.catalogues : [])
      .map(readCatalogue)
      .filter((c): c is LibraryCatalogue => c !== undefined),
    imports: (Array.isArray(parsed.imports) ? parsed.imports : [])
      .map(readImport)
      .filter((i): i is LibraryImport => i !== undefined),
    candidates: readCandidates(parsed.candidates),
  }
}

// ── migration, schema 1 → 2 ────────────────────────────────────────────────

const OLD_KINDS: Readonly<Record<string, { kind: LibraryComponentKind; member: LibraryMemberKind }>> = {
  skill: { kind: 'skill', member: 'skill' },
  agent: { kind: 'agent', member: 'agent' },
  instruction: { kind: 'instruction', member: 'rule' },
}

/** The component's name, from where the item sat in its catalogue. */
function nameFromItemPath(itemPath: string): string {
  const last = basename(itemPath.replace(/\/+$/, ''))
  return last.replace(/\.agent\.md$/i, '').replace(/\.md$/i, '') || last
}

async function filesUnder(absolute: string): Promise<string[]> {
  const info = await stat(absolute).catch(() => undefined)
  if (!info) return []
  if (info.isFile()) return [absolute]
  if (!info.isDirectory()) return []
  const found: string[] = []
  for (const entry of await readdir(absolute, { withFileTypes: true })) {
    const child = join(absolute, entry.name)
    if (entry.isDirectory()) found.push(...(await filesUnder(child)))
    else if (entry.isFile()) found.push(child)
  }
  return found.sort()
}

async function headOf(clone: string): Promise<string> {
  try {
    const { stdout } = await run('git', ['-C', clone, 'rev-parse', 'HEAD'])
    const sha = stdout.trim()
    return /^[0-9a-f]{40}$/.test(sha) ? sha : ''
  } catch {
    return ''
  }
}

async function migrateImports(
  old: Record<string, unknown>,
  dataDir: string,
  workspaceRoot: string,
  now: string,
): Promise<LibraryStoreFile> {
  const catalogues: LibraryCatalogue[] = []
  const imports: LibraryImport[] = []
  for (const entry of Array.isArray(old.catalogues) ? old.catalogues : []) {
    const catalogue = readCatalogue({ ...(isObject(entry) ? entry : {}), autoUpdate: false })
    if (!catalogue) continue
    catalogues.push(catalogue)
    const pin = await headOf(join(dataDir, 'catalogues', catalogue.id))
    for (const raw of isObject(entry) && Array.isArray(entry.imports) ? entry.imports : []) {
      if (!isObject(raw)) continue
      const { itemPath, kind, landedAt } = raw
      if (typeof itemPath !== 'string' || itemPath === '' || typeof landedAt !== 'string' || landedAt === '') continue
      const mapped = typeof kind === 'string' ? OLD_KINDS[kind] : undefined
      if (!mapped) continue
      const name = nameFromItemPath(itemPath)
      const root = resolve(workspaceRoot, landedAt)
      const lock: LibraryLockEntry[] = []
      for (const file of await filesUnder(root)) {
        const bytes = await readFile(file).catch(() => undefined)
        if (!bytes) continue
        const inside = relative(root, file).split(/[\\/]/).join('/')
        const path = relative(workspaceRoot, file).split(/[\\/]/).join('/')
        lock.push({
          file: path,
          member: name,
          kind: mapped.member,
          originPath: inside === '' || inside.startsWith('..') ? itemPath : `${itemPath.replace(/\/+$/, '')}/${inside}`,
          landedAt: path,
          sha256: createHash('sha256').update(bytes).digest('hex'),
          rewritten: false,
        })
      }
      imports.push({
        catalogue: catalogue.id,
        name,
        kind: mapped.kind,
        commit: pin,
        importedAt: now,
        form: 'single',
        mark: 'requested',
        lock,
        description: '',
        programs: [],
        upstream: 'present',
      })
    }
  }
  return { schema: 2, catalogues, imports, candidates: {} }
}

// ── the store ──────────────────────────────────────────────────────────────

interface LibraryStoreOptions {
  readonly dataDir: string
  /** Needed to migrate a schema 1 file (the lock is built from the disk). */
  readonly workspaceRoot: string
}

export class LibraryStore {
  readonly #path: string
  readonly #dataDir: string
  readonly #workspaceRoot: string
  #queue: Promise<unknown> = Promise.resolve()
  #cache: LibraryStoreFile = empty()

  constructor({ dataDir, workspaceRoot }: LibraryStoreOptions) {
    this.#path = join(dataDir, 'instruction-catalogues.json')
    this.#dataDir = dataDir
    this.#workspaceRoot = workspaceRoot
  }

  /** The last known content, without touching the disk. */
  current(): LibraryStoreFile {
    return this.#cache
  }

  /**
   * The store, migrated first when it is still schema 1. Throws
   * `LibrarySchemaError` for a newer schema, the file untouched.
   */
  async read(): Promise<LibraryStoreFile> {
    return this.#enqueue(() => this.#load())
  }

  async catalogues(): Promise<readonly LibraryCatalogue[]> {
    return (await this.read()).catalogues
  }

  /** Read-modify-write as one step of the write chain. */
  async update<T>(
    mutate: (store: LibraryStoreFile) => Promise<{ store: LibraryStoreFile; result: T }> | { store: LibraryStoreFile; result: T },
  ): Promise<T> {
    return this.#enqueue(async () => {
      const { store, result } = await mutate(await this.#load())
      await this.#persist(store)
      return result
    })
  }

  /**
   * A task that holds the write chain from start to end (the pass of AD-dependances-3):
   * nothing else reads or writes the store meanwhile. Inside, use `tx` only — a
   * call to `read()` or `update()` would wait for this very task.
   */
  async exclusive<T>(
    task: (tx: { read(): Promise<LibraryStoreFile>; write(store: LibraryStoreFile): Promise<void> }) => Promise<T>,
  ): Promise<T> {
    return this.#enqueue(() =>
      task({
        read: () => this.#load(),
        write: (store) => this.#persist(store),
      }),
    )
  }

  /**
   * The owner took a program's server over (E-10 edit or removal): the import no
   * longer holds it authorised (AD-programmes-3). The program's files stay in the
   * lock — the server still runs them, and removing the component takes them.
   * Answers whether an entry was dropped.
   */
  async releaseProgram(from: { catalogue: string; kind: string; name: string }, server: string): Promise<boolean> {
    return this.update((current) => {
      const target = current.imports.find(
        (entry) => entry.catalogue === from.catalogue && entry.kind === from.kind && entry.name === from.name,
      )
      if (!target?.programs.some((program) => program.server === server)) return { store: current, result: false }
      const next = { ...target, programs: target.programs.filter((program) => program.server !== server) }
      return {
        store: { ...current, imports: current.imports.map((entry) => (entry === target ? next : entry)) },
        result: true,
      }
    })
  }

  async #enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.#queue.then(task)
    this.#queue = next.catch(() => undefined)
    return next
  }

  async #load(): Promise<LibraryStoreFile> {
    let raw: string
    try {
      raw = await readFile(this.#path, 'utf8')
    } catch {
      this.#cache = empty()
      return this.#cache
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      // Hand-edited into nonsense: an instance must boot, the file is not rewritten here.
      this.#cache = empty()
      return this.#cache
    }
    const schema = isObject(parsed) ? parsed.schema : undefined
    if (schema === undefined) {
      const migrated = await migrateImports(
        isObject(parsed) ? parsed : {},
        this.#dataDir,
        this.#workspaceRoot,
        new Date().toISOString(),
      )
      const keep = `${this.#path}.schema1`
      await copyFile(this.#path, keep).catch(() => undefined)
      await this.#persist(migrated)
      return migrated
    }
    if (typeof schema !== 'number' || schema > LIBRARY_SCHEMA) throw new LibrarySchemaError(schema)
    this.#cache = readStore(parsed)
    return this.#cache
  }

  async #persist(store: LibraryStoreFile): Promise<void> {
    await mkdir(dirname(this.#path), { recursive: true })
    const temporary = `${this.#path}.${randomUUID()}.tmp`
    try {
      // Mode at creation: a file created 0644 then chmod-ed may hold a token meanwhile.
      await writeFile(temporary, `${JSON.stringify(store, null, 2)}\n`, { mode: 0o600 })
      await chmod(temporary, 0o600)
      await rename(temporary, this.#path)
    } catch (error) {
      await unlink(temporary).catch(() => undefined)
      throw error
    }
    this.#cache = store
  }
}

/** Every file a lock holds, absolute, with its folders: what the boot sweep must spare. */
export function lockedPaths(store: LibraryStoreFile, workspaceRoot: string): Set<string> {
  const spared = new Set<string>()
  const root = resolve(workspaceRoot)
  for (const entry of store.imports) {
    for (const lock of entry.lock) {
      let path = resolve(root, lock.landedAt)
      while (path !== root && path.startsWith(root)) {
        spared.add(path)
        path = dirname(path)
      }
    }
  }
  return spared
}
