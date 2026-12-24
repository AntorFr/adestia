/**
 * The library as one service (AD-55, AD-56): the routes and the agent's tools
 * both call it, so a gesture of the person and a call of the agent cannot
 * answer differently. It owns what no pure module does — fetching a clone, the
 * serialisation of fetches, what this run knows of a catalogue's reach — and
 * the boot's re-landing at the pin (AD-47, AD-plugin-4).
 *
 * Every method answers `{status, body}` (see `library-catalogues.ts`).
 * The clone is read at a commit through `git`, never moved for it.
 */

import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, stat } from 'node:fs/promises'
import { join, posix, resolve } from 'node:path'
import { promisify } from 'node:util'

import { type Driver, instructionZones } from '@antorfr/adestia-drivers'
import type {
  LibraryCatalogue,
  LibraryComponent,
  LibraryBlocked,
  LibraryComponentKind,
  LibraryImport,
  LibraryLockEntry,
  LibraryMember,
  LibraryPass,
  LibraryStoreFile,
  LibraryProgramDeclaration,
} from '@antorfr/adestia-schemas'

import { readMcpServer } from './config.js'
import type { McpStore } from './mcp-store.js'

import { findComponent, openTree, scanLibrary, type CatalogueTree, type Engine, type ResolvedComponent } from './library.js'
import {
  addCatalogue,
  answer,
  type Answer,
  publicCatalogue,
  removeCatalogue,
  setCatalogue,
} from './library-catalogues.js'
import {
  landComponent,
  landProgramFiles,
  LibraryNameTaken,
  LibraryTooLarge,
  memberKey,
  plan,
  planProgram,
  relandMembers,
  removeImport,
  removeProgramFiles,
  repairImport,
  snapshotFiles,
  takenMembers,
} from './library-land.js'
import { cameWith, countTree, describeRemoval, LinkReader, neededBy, type PassEnv, settle, simulateRemoval, treeOf, World } from './library-pass.js'
import type { LibraryStore } from './library-store.js'
import { fetchSources, gitEnv } from './sources.js'
import { changesBetween, type LandedFile } from './library-update.js'
import { LibraryWatch, systemClock, type WatchClock } from './library-watch.js'

const exec = promisify(execFile)
const GIT_TIMEOUT_MS = 60_000
const KINDS: ReadonlySet<string> = new Set(['plugin', 'skill', 'agent', 'instruction'])
const FULL_SHA = /^[0-9a-f]{40}$/

/** The engine's view of a driver, as the scan needs it. */
export function engineOf(driver: Driver, id: string): Engine {
  return { id, zones: instructionZones(driver), skillsPath: driver.skillsPath?.() }
}

interface LibraryServiceOptions {
  readonly store: LibraryStore
  readonly workspaceRoot: string
  readonly dataDir: string
  /** Read at each call: the active engine. */
  readonly engine: () => Engine
  readonly log?: (message: string) => void
  /** The look's time (AD-maj-1): a test supplies its own and moves it by hand. */
  readonly clock?: WatchClock
  /**
   * What authorising a program needs (AD-programmes-2): the shell's MCP layer, the
   * only writer of `mcp-servers.json`, and who holds a name in the layers above it
   * (the operator's config, an active plugin).
   */
  readonly mcp?: {
    readonly store: McpStore
    readonly held: (name: string) => { readonly source: 'config' | 'plugin'; readonly owner?: string } | undefined
  }
}

/** One program as the wire shows it: never its `env` or `headers`. */
interface LibraryProgramView {
  readonly server: string
  readonly transport: 'stdio' | 'http'
  readonly command?: string
  readonly args?: readonly string[]
  readonly url?: string
  readonly origin?: string
  readonly authorised?: boolean
  readonly invalid?: string
}

type Synced = { readonly commit: string } | { readonly failure: string }

async function isDirectory(path: string): Promise<boolean> {
  return stat(path).then((info) => info.isDirectory(), () => false)
}

export class LibraryService {
  readonly store: LibraryStore
  readonly #workspaceRoot: string
  readonly #dataDir: string
  readonly #engine: () => Engine
  readonly #log: (message: string) => void
  readonly #mcp: LibraryServiceOptions['mcp']
  /** This run's last fetch of each catalogue; never stored. */
  readonly #reach = new Map<string, { reachable: boolean; reason?: string }>()
  readonly #chains = new Map<string, Promise<unknown>>()
  readonly #counts = new Map<string, number>()
  readonly #partials = new Map<string, boolean>()
  /** What the last pass could not place (« Introuvable », « En attente »); held in memory until the next pass. */
  #unplaced: ReadonlyMap<string, string> = new Map()
  readonly #watch: LibraryWatch

  constructor(options: LibraryServiceOptions) {
    this.store = options.store
    this.#workspaceRoot = options.workspaceRoot
    this.#dataDir = options.dataDir
    this.#engine = options.engine
    this.#log = options.log ?? (() => undefined)
    this.#mcp = options.mcp
    this.#watch = new LibraryWatch(
      {
        store: this.store,
        workspaceRoot: this.#workspaceRoot,
        log: this.#log,
        fetch: async (catalogue) => {
          const synced = await this.#sync(catalogue, true)
          if ('failure' in synced) return synced
          // A clone left as it stood because the repository did not answer is not an answer.
          const reach = this.#reach.get(catalogue.id)
          return reach?.reachable === false ? { failure: reach.reason ?? 'could not be fetched' } : synced
        },
        hasCommit: (catalogue, commit) => this.#hasCommit(catalogue, commit),
        world: (store) => this.#world(store),
        afterLook: (outcome) => this.#installAutomatically(outcome.answered),
      },
      options.clock ?? systemClock,
    )
  }

  // ── the look (AD-47, AD-maj-1) ───────────────────────────────────────────

  /** The first look after boot, then one every 24 h. */
  startWatching(): void {
    this.#watch.start()
  }

  stopWatching(): void {
    this.#watch.stop()
  }

  /**
   * `POST /api/library/check` (all catalogues) and `POST …/:catalogue/:kind/:name/check`
   * (the import's catalogue): a look now, answered when it is done. Two requests
   * together are one look. The answer is the overview, as `GET /api/library` gives it.
   */
  async check(of?: { readonly catalogue: string; readonly kind: string; readonly name: string }): Promise<Answer> {
    if (of !== undefined && !(await this.#importOf(of.catalogue, of.kind, of.name))) {
      return answer(404, { error: 'this component is not imported' })
    }
    const outcome = await this.#watch.look(of?.catalogue)
    const overview = (await this.overview()).body as Record<string, unknown>
    const imports = overview['imports'] as { catalogue: string; kind: string; name: string }[]
    const one = of ? imports.find((row) => row.catalogue === of.catalogue && row.kind === of.kind && row.name === of.name) : undefined
    return answer(200, {
      ...overview,
      unreachable: outcome.unreachable,
      ...(one ? { import: one } : {}),
    })
  }

  // ── updates (AD-47, AD-maj-3, AD-maj-4, AD-maj-6) ────────────────────────

  /**
   * `POST …/apply`: the update the look kept is installed — the new files all or
   * nothing, the files of removed members gone, the programs that changed
   * switched off, one write of the store, then the pass. `auto` is the look's
   * own application (`seenAt` left as it was, so the pill reads *Mis à jour*).
   */
  apply(catalogue: string, kind: string, name: string, options: { readonly auto?: boolean } = {}): Promise<Answer> {
    return this.#serial(importKey(catalogue, kind, name), () => this.#apply(catalogue, kind, name, options.auto === true))
  }

  async #apply(catalogueId: string, kind: string, name: string, auto: boolean): Promise<Answer> {
    const key = `${catalogueId}/${kind}/${name}`
    const found = (candidates: LibraryStoreFile) => candidates.imports.find((item) => importKeyOf(item) === key)
    const before = await this.store.read()
    const entry = found(before)
    if (!entry) return answer(404, { error: 'this component is not imported' })
    const waiting = before.candidates[key]
    if (!waiting) return answer(404, { error: 'no update is waiting' })
    const declared = await this.#catalogue(catalogueId)
    if (!declared) return answer(404, { error: 'no such catalogue' })
    if (!(await this.#hasCommit(declared, waiting.commit))) {
      return answer(502, { error: 'fetch-failed', reason: this.#reach.get(catalogueId)?.reason ?? 'could not be fetched' })
    }

    // The conflicts are read again on the disk, now: a name taken since the look blocks, one settled does not.
    const fresh = await this.#watch.recheck(entry, waiting.commit)
    const dropCandidate = (candidate: LibraryStoreFile['candidates'][string] | undefined) =>
      this.store.update((current) => {
        const { [key]: _was, ...rest } = current.candidates
        return { store: { ...current, candidates: candidate ? { ...rest, [key]: candidate } : rest }, result: undefined }
      })
    if (!fresh) {
      await dropCandidate(undefined)
      return answer(404, { error: 'no update is waiting' })
    }
    const blocking = fresh.conflicts[0]
    if (blocking) {
      await dropCandidate(fresh)
      if (blocking.reason === 'name-taken') {
        return answer(409, {
          error: 'name-taken',
          members: fresh.conflicts.flatMap((conflict) =>
            conflict.reason === 'name-taken' ? [{ kind: conflict.kind, name: conflict.member, path: conflict.path }] : [],
          ),
        })
      }
      return answer(409, {
        error: 'shared-member',
        member: { kind: blocking.kind, name: blocking.member },
        holder: blocking.holder,
        holderRef: blocking.holderRef,
      })
    }

    const tree = await openTree(this.cloneDir(catalogueId), fresh.commit)
    const scan = await scanLibrary({ tree, catalogue: catalogueId, engine: this.#engine(), log: this.#log })
    const resolved = findComponent(scan, kind as LibraryComponentKind, name)
    if (!resolved) {
      await dropCandidate(undefined)
      return answer(404, { error: 'no update is waiting' })
    }
    const { blocked, tooLarge, held } = await this.#blocked(before.imports, catalogueId, tree, resolved)
    if (tooLarge) return answer(422, { error: 'too-large', files: tooLarge.files, bytes: tooLarge.bytes })
    if (blocked?.reason === 'member-conflict') {
      return answer(409, { error: 'shared-member', member: blocked.member, holder: blocked.holder, holderRef: blocked.holder })
    }

    // Programs: the unchanged stay as they are, the others are withdrawn (AD-programmes-2).
    const keep: { server: string; plan: ReturnType<typeof planProgram> }[] = []
    const withdraw = new Set<string>()
    for (const authorised of entry.programs) {
      const now = resolved.component.programs.find((program) => program.server === authorised.server)
      if (now && now.invalid === undefined && now.sha256 === authorised.sha256) {
        keep.push({ server: now.server, plan: planProgram(tree, catalogueId, resolved, now) })
      } else {
        withdraw.add(authorised.server)
      }
    }

    const planned = await plan(tree, catalogueId, resolved)
    const touched = new Set<string>()
    for (const lock of entry.lock) if (lock.heldBy === undefined && lock.kind !== 'program-file') touched.add(lock.file)
    for (const output of planned.outputs) {
      if (output.item.member === undefined || !held.has(memberKey(output.item.kind, output.item.name))) touched.add(output.item.target)
    }
    for (const program of keep) for (const file of program.plan.files) touched.add(file.target)
    const snapshot = await snapshotFiles(this.#workspaceRoot, touched)

    let landed: Awaited<ReturnType<typeof landComponent>>
    try {
      landed = await landComponent({
        workspaceRoot: this.#workspaceRoot,
        tree,
        catalogue: catalogueId,
        resolved,
        held,
        mark: entry.mark,
        now: entry.importedAt,
      })
    } catch (error) {
      if (error instanceof LibraryTooLarge) return answer(422, { error: 'too-large', files: error.files, bytes: error.bytes })
      if (error instanceof LibraryNameTaken) {
        return answer(409, {
          error: 'name-taken',
          members: error.taken.map((taken) => ({ kind: taken.kind, name: taken.name, path: taken.file })),
        })
      }
      throw error
    }

    const now = new Date().toISOString()
    const lastChange: NonNullable<LibraryImport['lastChange']> = {
      commit: fresh.commit,
      ...(FULL_SHA.test(entry.commit) ? { from: entry.commit } : {}),
      added: fresh.added,
      changed: fresh.changed,
      removed: fresh.removed,
      dependenciesGained: fresh.dependencies.arrive,
      dependenciesLost: fresh.dependencies.leave,
      programs: fresh.programs,
      at: now,
    }
    let written: LibraryImport | undefined
    const programLock: LibraryLockEntry[] = []
    try {
      for (const program of keep) {
        programLock.push(...(await landProgramFiles(this.#workspaceRoot, tree, program.server, program.plan)).lock)
      }
      // A member nobody reaches any more goes; one that another import holds through this one stays.
      const nowFiles = new Set(landed.import.lock.map((lock) => lock.file))
      const others = before.imports.filter((other) => importKeyOf(other) !== key)
      const leaving = entry.lock.filter((lock) => lock.kind !== 'program-file' && lock.heldBy === undefined && !nowFiles.has(lock.file))
      const spared = leaving.filter((lock) => others.some((other) => other.lock.some((theirs) => theirs.heldBy === key && theirs.file === lock.file)))
      await removeImport(this.#workspaceRoot, { lock: leaving.filter((lock) => !spared.includes(lock)) }, new Set(spared.map((lock) => lock.file)))

      const lock = [...landed.import.lock, ...spared, ...programLock].sort(
        (a, b) => a.file.localeCompare(b.file) || a.kind.localeCompare(b.kind) || a.member.localeCompare(b.member),
      )
      written = await this.store.update((current) => {
        const target = found(current)
        if (!target || target.commit !== entry.commit) return { store: current, result: undefined }
        const next: LibraryImport = {
          ...target,
          commit: fresh.commit,
          form: landed.import.form,
          description: landed.import.description,
          lock,
          programs: target.programs.filter((program) => !withdraw.has(program.server)),
          upstream: 'present',
          lastChange,
          ...(auto ? {} : { seenAt: now }),
        }
        const { [key]: _applied, ...candidates } = current.candidates
        return {
          store: { ...current, imports: current.imports.map((other) => (other === target ? next : other)), candidates },
          result: next,
        }
      })
    } catch (error) {
      await snapshot.restore()
      throw error
    }
    if (!written) {
      await snapshot.restore()
      return answer(409, { error: 'changed-meanwhile' })
    }

    // After the store: a crash from here on leaves a program's leftovers, not a pin that lies.
    try {
      const gone = entry.lock.filter(
        (lock) =>
          lock.kind === 'program-file' &&
          (withdraw.has(lock.member) || !programLock.some((kept) => kept.file === lock.file && kept.member === lock.member)),
      )
      if (this.#mcp && withdraw.size > 0) {
        const stored = await this.#mcp.store.list()
        const mine = stored.filter(
          (server) =>
            withdraw.has(server.name) &&
            server.fromComponent?.catalogue === catalogueId &&
            server.fromComponent.kind === kind &&
            server.fromComponent.name === name,
        )
        if (mine.length > 0) await this.#mcp.store.save(stored.filter((server) => !mine.includes(server)))
      }
      await removeProgramFiles(this.#workspaceRoot, gone, written.lock)
    } catch (error) {
      this.#log(`library: ${key} updated, but its changed programs were not all withdrawn — ${(error as Error).message}`)
    }

    let pass: LibraryPass
    try {
      pass = await this.settle('update')
    } catch (error) {
      // Back to the old pin: its entry, its candidate, its files.
      await this.store.update((current) => ({
        store: {
          ...current,
          imports: current.imports.map((other) => (importKeyOf(other) === key ? entry : other)),
          candidates: { ...current.candidates, [key]: waiting },
        },
        result: undefined,
      }))
      await snapshot.restore()
      throw error
    }
    const after = found(await this.store.read()) ?? written
    return answer(200, { import: after, lastChange, pass })
  }

  /** After a look: each candidate of a catalogue that installs by itself, and has no conflict, is applied; the others wait. */
  async #installAutomatically(answered: readonly string[]): Promise<void> {
    for (const id of answered) {
      if (!(await this.#catalogue(id))?.autoUpdate) continue
      for (const entry of (await this.store.read()).imports) {
        if (entry.catalogue !== id) continue
        const candidate = (await this.store.read()).candidates[importKeyOf(entry)]
        if (!candidate || candidate.conflicts.length > 0) continue
        const done = await this.apply(entry.catalogue, entry.kind, entry.name, { auto: true })
        if (done.status !== 200) this.#log(`library: ${importKeyOf(entry)} not updated by itself — ${refusalOf(done)}`)
      }
    }
  }

  /** `PUT …/seen`: the component's page was opened; what was installed since is seen. */
  async seen(catalogue: string, kind: string, name: string): Promise<Answer> {
    const at = new Date().toISOString()
    const done = await this.store.update((current) => {
      const target = current.imports.find((entry) => entry.catalogue === catalogue && entry.kind === kind && entry.name === name)
      if (!target) return { store: current, result: false }
      return { store: { ...current, imports: current.imports.map((entry) => (entry === target ? { ...target, seenAt: at } : entry)) }, result: true }
    })
    return done ? answer(200, { seenAt: at }) : answer(404, { error: 'this component is not imported' })
  }

  /**
   * `GET …/update`: what the waiting update changes, per file — the landed bytes against
   * the landing simulated at the candidate. `of=last`: what the last installed update
   * changed — the landing simulated at the old pin against the landed bytes (AD-maj-6).
   */
  async update(catalogueId: string, kind: string, name: string, of?: string): Promise<Answer> {
    if (of !== undefined && of !== 'last') return answer(400, { error: 'of must be "last"' })
    const store = await this.store.read()
    const entry = store.imports.find((item) => item.catalogue === catalogueId && item.kind === kind && item.name === name)
    if (!entry) return answer(404, { error: 'this component is not imported' })
    const declared = await this.#catalogue(catalogueId)
    const root = resolve(this.#workspaceRoot)
    const onDisk = async (locks: readonly LibraryLockEntry[]): Promise<Map<string, Buffer>> => {
      const out = new Map<string, Buffer>()
      for (const lock of locks) {
        if (lock.kind === 'program-file' || lock.heldBy !== undefined) continue
        const bytes = await readFile(resolve(root, lock.file)).catch(() => undefined)
        if (bytes !== undefined) out.set(lock.file, bytes)
      }
      return out
    }
    const fetchFailed = () =>
      answer(502, { error: 'fetch-failed', reason: this.#reach.get(catalogueId)?.reason ?? 'could not be fetched' })
    const simulated = async (commit: string) => {
      const tree = await openTree(this.cloneDir(catalogueId), commit)
      const scan = await scanLibrary({ tree, catalogue: catalogueId, engine: this.#engine(), log: this.#log })
      const resolved = findComponent(scan, kind as LibraryComponentKind, name)
      return resolved ? { tree, resolved, planned: await plan(tree, catalogueId, resolved) } : undefined
    }

    try {
      if (of === 'last') {
        const last = entry.lastChange
        if (!last) return answer(404, { error: 'no update was installed' })
        if (last.from === undefined) return answer(404, { error: 'the version before it is not known' })
        if (!declared || !(await this.#hasCommit(declared, last.from))) return fetchFailed()
        const heldPaths = new Set(entry.lock.filter((lock) => lock.heldBy !== undefined).map((lock) => lock.file))
        const old = new Map<string, Buffer>()
        for (const { item, bytes } of (await simulated(last.from))?.planned.outputs ?? []) {
          if (!heldPaths.has(item.target)) old.set(item.target, bytes)
        }
        const now: LandedFile[] = []
        for (const [path, bytes] of await onDisk(entry.lock)) now.push({ path, bytes })
        return answer(200, { lastChange: last, files: changesBetween(old, now) })
      }

      const candidate = store.candidates[`${catalogueId}/${kind}/${name}`]
      if (!candidate) return answer(404, { error: 'no update is waiting' })
      if (!declared || !(await this.#hasCommit(declared, candidate.commit))) return fetchFailed()
      const head = await simulated(candidate.commit)
      if (!head) return answer(404, { error: 'no update is waiting' })
      const { held } = await this.#blocked(store.imports, catalogueId, head.tree, head.resolved)
      const now: LandedFile[] = head.planned.outputs
        .filter(({ item }) => item.member === undefined || !held.has(memberKey(item.kind, item.name)))
        .map(({ item, bytes }) => ({
          path: item.target,
          bytes,
          ...(item.member !== undefined ? { member: { kind: item.kind, name: item.name } } : {}),
        }))
      return answer(200, { candidate, files: changesBetween(await onDisk(entry.lock), now) })
    } catch (error) {
      if (error instanceof LibraryTooLarge) return answer(422, { error: 'too-large', files: error.files, bytes: error.bytes })
      throw error
    }
  }

  cloneDir(id: string): string {
    return join(this.#dataDir, 'catalogues', id)
  }

  // ── catalogues ───────────────────────────────────────────────────────────

  addCatalogue(body: Parameters<typeof addCatalogue>[1]): Promise<Answer> {
    return addCatalogue(this.store, body)
  }

  setCatalogue(id: string, body: { autoUpdate?: unknown } | undefined): Promise<Answer> {
    return setCatalogue(this.store, id, body)
  }

  removeCatalogue(id: string): Promise<Answer> {
    return removeCatalogue(this.store, id)
  }

  /** `GET /api/library`: what is declared and what is imported, no token. */
  async overview(): Promise<Answer> {
    const store = await this.store.read()
    const catalogues = []
    for (const catalogue of store.catalogues) {
      const reach = this.#reach.get(catalogue.id) ?? { reachable: true }
      catalogues.push({
        ...publicCatalogue(catalogue),
        components: await this.#countComponents(catalogue),
        reachable: reach.reachable,
        ...(reach.reason !== undefined ? { reason: reach.reason } : {}),
      })
    }
    const imports = []
    const world = this.#world(store)
    for (const entry of store.imports) {
      const candidate = store.candidates[`${entry.catalogue}/${entry.kind}/${entry.name}`]
      imports.push({
        ...entry,
        state: stateOf(entry, candidate),
        ...(candidate !== undefined ? { candidate } : {}),
        // One of its members has no landing on this engine: « Partiel sur ce moteur ».
        partial: await this.#partial(store.catalogues, entry),
        dependencies: countTree(await treeOf(world, world.subjectOfImport(entry))),
        cameWith: await cameWith(world, entry),
      })
    }
    const checkedAt =
      this.#watch.checkedAt ?? store.imports.map((entry) => entry.checkedAt ?? '').sort().pop() ?? ''
    return answer(200, {
      catalogues,
      imports,
      checkedAt: checkedAt === '' ? null : checkedAt,
      unreachable: catalogues.filter((catalogue) => !catalogue.reachable).length,
    })
  }

  /** Whether a member of the import, read at its pin, has no landing on this engine. Never fetches. */
  async #partial(catalogues: readonly LibraryCatalogue[], entry: LibraryImport): Promise<boolean> {
    if (!FULL_SHA.test(entry.commit) || !catalogues.some((candidate) => candidate.id === entry.catalogue)) return false
    const dir = this.cloneDir(entry.catalogue)
    const present = await exec('git', ['-C', dir, 'cat-file', '-e', `${entry.commit}^{commit}`], { timeout: GIT_TIMEOUT_MS }).then(
      () => true,
      () => false,
    )
    if (!present) return false
    const engine = this.#engine()
    const key = `${entry.catalogue}\0${engine.id}\0${entry.commit}\0${entry.kind}\0${entry.name}`
    const known = this.#partials.get(key)
    if (known !== undefined) return known
    try {
      const scan = await scanLibrary({ tree: await openTree(dir, entry.commit), catalogue: entry.catalogue, engine })
      const found = findComponent(scan, entry.kind, entry.name)?.component
      const partial = (found?.members ?? []).some((member) => member.landing !== undefined && 'reason' in member.landing)
      this.#partials.set(key, partial)
      return partial
    } catch {
      return false
    }
  }

  async #countComponents(catalogue: LibraryCatalogue): Promise<number> {
    const dir = this.cloneDir(catalogue.id)
    const commit = await this.#headOf(dir)
    if (commit === undefined) return 0
    const engine = this.#engine()
    const key = `${catalogue.id}\0${engine.id}\0${commit}`
    const known = this.#counts.get(key)
    if (known !== undefined) return known
    try {
      const scan = await scanLibrary({ tree: await openTree(dir, commit), catalogue: catalogue.id, engine })
      this.#counts.set(key, scan.components.length)
      return scan.components.length
    } catch {
      return 0
    }
  }

  // ── dependencies ─────────────────────────────────────────────────────────

  #passEnv(): PassEnv {
    return {
      workspaceRoot: this.#workspaceRoot,
      engine: this.#engine,
      cloneDir: (id) => this.cloneDir(id),
      log: this.#log,
    }
  }

  #world(store: LibraryStoreFile): World {
    return new World(new LinkReader(this.#passEnv()), store, this.#unplaced)
  }

  /**
   * The pass (AD-dependances-3), holding the store's write chain: what the links
   * of the requested imports and of the owner's files offer is installed at the
   * head each clone holds (nothing is fetched), and what nothing reaches any
   * more is removed. `stopped` is the boot's ceiling.
   */
  async settle(reason: string, stopped?: () => boolean): Promise<LibraryPass> {
    const unplaced = new Map<string, string>()
    const pass = await this.store.exclusive((tx) => settle(this.#passEnv(), tx, unplaced, reason, stopped))
    this.#unplaced = unplaced
    return pass
  }

  /**
   * A gesture (the preview, an import) may fetch the clone a declared catalogue
   * lacks, so that its offers can be read; the pass itself never does. A catalogue
   * that does not answer is left out, as it is everywhere.
   */
  async #ensureClones(): Promise<void> {
    for (const declared of await this.store.catalogues()) {
      if (await isDirectory(join(this.cloneDir(declared.id), '.git'))) continue
      await this.#sync(declared, false)
    }
  }

  /** `GET /api/library/catalogues/:id/components/:kind/:name`: one offer, with the tree it would bring. */
  async preview(id: string, kind: string, name: string): Promise<Answer> {
    const catalogue = await this.#catalogue(id)
    if (!catalogue) return answer(404, { error: 'no such catalogue' })
    if (!KINDS.has(kind)) return answer(404, { error: 'no such component in this catalogue' })
    const synced = await this.#sync(catalogue, false)
    if ('failure' in synced) return answer(502, { error: synced.failure })
    const listed = await this.components(id)
    const item = (listed.body as { components?: { name: string; kind: string }[] } | undefined)?.components?.find(
      (candidate) => candidate.kind === kind && candidate.name === name,
    )
    if (!item) return answer(404, { error: 'no such component in this catalogue' })
    await this.#ensureClones()
    const world = this.#world(await this.store.read())
    const subject = await world.subjectOfOffer(id, synced.commit, kind as LibraryComponentKind, name)
    const tree = subject ? await treeOf(world, subject) : []
    return answer(200, { catalogue: id, commit: synced.commit, ...item, tree })
  }

  /** The agent's `library_tree`: the import's tree and what needs it, or the offer's tree when not imported. */
  async tree(catalogue: string, kind: string, name: string): Promise<Answer> {
    const imported = await this.#importOf(catalogue, kind, name)
    if (imported) {
      const world = this.#world(await this.store.read())
      return answer(200, {
        tree: await treeOf(world, world.subjectOfImport(imported)),
        neededBy: await neededBy(world, imported),
      })
    }
    const previewed = await this.preview(catalogue, kind, name)
    if (previewed.status !== 200) return previewed
    return answer(200, { tree: (previewed.body as { tree: unknown }).tree })
  }

  // ── the clone ────────────────────────────────────────────────────────────

  async #headOf(dir: string): Promise<string | undefined> {
    try {
      const { stdout } = await exec('git', ['-C', dir, 'rev-parse', 'HEAD'], { timeout: GIT_TIMEOUT_MS })
      const sha = stdout.trim()
      return FULL_SHA.test(sha) ? sha : undefined
    } catch {
      return undefined
    }
  }

  #serial<T>(id: string, task: () => Promise<T>): Promise<T> {
    const next = (this.#chains.get(id) ?? Promise.resolve()).then(task, task)
    this.#chains.set(id, next.catch(() => undefined))
    return next
  }

  /**
   * The clone at the head of the declared ref, and that head. `force` fetches
   * even when a clone exists (an import pins what it just fetched); without it
   * a clone already there is read as it stands, like the old item listing.
   */
  #sync(catalogue: LibraryCatalogue, force: boolean): Promise<Synced> {
    return this.#serial(catalogue.id, async () => {
      const dir = this.cloneDir(catalogue.id)
      if (!force && (await isDirectory(join(dir, '.git')))) {
        const cached = await this.#headOf(dir)
        if (cached !== undefined) return { commit: cached }
      }
      const { roots, problems } = await fetchSources(
        [
          {
            kind: 'git',
            name: catalogue.id,
            repo: catalogue.repo,
            ref: catalogue.ref,
            ...(catalogue.token !== undefined ? { token: catalogue.token } : {}),
          },
        ],
        join(this.#dataDir, 'catalogues'),
        this.#log,
      )
      const reason = problems[0]?.reason
      if (roots.length === 0) {
        const failure = reason ?? 'could not be fetched'
        this.#reach.set(catalogue.id, { reachable: false, reason: failure })
        return { failure }
      }
      this.#reach.set(catalogue.id, reason === undefined ? { reachable: true } : { reachable: false, reason })
      const commit = await this.#headOf(dir)
      if (commit === undefined) {
        const failure = 'the clone has no commit'
        this.#reach.set(catalogue.id, { reachable: false, reason: failure })
        return { failure }
      }
      return { commit }
    })
  }

  /** The clone holds `commit`, or fetches it by SHA (never the ref's head). */
  async #hasCommit(catalogue: LibraryCatalogue, commit: string): Promise<boolean> {
    const dir = this.cloneDir(catalogue.id)
    const has = () =>
      exec('git', ['-C', dir, 'cat-file', '-e', `${commit}^{commit}`], { timeout: GIT_TIMEOUT_MS }).then(
        () => true,
        () => false,
      )
    if (await has()) return true
    return this.#serial(catalogue.id, async () => {
      const run = (args: readonly string[]) =>
        exec('git', [...args], { cwd: dir, env: gitEnv(catalogue.token), timeout: GIT_TIMEOUT_MS })
      try {
        await mkdir(dir, { recursive: true })
        if (!(await isDirectory(join(dir, '.git')))) {
          await run(['init', '--quiet'])
          await run(['remote', 'add', '--', 'origin', catalogue.repo])
        } else {
          await run(['remote', 'set-url', '--', 'origin', catalogue.repo])
        }
        await run(['fetch', '--depth', '1', '--', 'origin', commit])
      } catch (error) {
        const stderr = (error as { stderr?: string }).stderr
        this.#reach.set(catalogue.id, {
          reachable: false,
          reason: ((stderr && stderr.trim()) || (error as Error).message).split('\n')[0] ?? 'could not be fetched',
        })
        return has()
      }
      return has()
    })
  }

  async #catalogue(id: string): Promise<LibraryCatalogue | undefined> {
    return (await this.store.catalogues()).find((candidate) => candidate.id === id)
  }

  // ── members shared by two imports (AD-compagnons-4) ──────────────────────

  /** A catalogue at a commit, when this machine can read it. */
  async #treeAt(catalogueId: string, commit: string): Promise<CatalogueTree | undefined> {
    const declared = await this.#catalogue(catalogueId)
    if (!declared || !FULL_SHA.test(commit) || !(await this.#hasCommit(declared, commit))) return undefined
    return openTree(this.cloneDir(catalogueId), commit).catch(() => undefined)
  }

  /**
   * The members of `resolved` that another import already landed: the ones whose
   * ORIGIN bytes are equal are held (not written again); the first that differs
   * is a conflict. Never reads the workspace: the landed bytes are rewritten.
   */
  async #sharing(
    imports: readonly LibraryImport[],
    catalogueId: string,
    tree: CatalogueTree,
    resolved: ResolvedComponent,
  ): Promise<{ held: Map<string, string>; conflict?: Extract<LibraryBlocked, { reason: 'member-conflict' }> }> {
    const held = new Map<string, string>()
    const trees = new Map<string, CatalogueTree | undefined>()
    for (const member of resolved.members) {
      if (!member.landing || !('path' in member.landing)) continue
      const holder = imports.find(
        (entry) =>
          !(entry.catalogue === catalogueId && entry.kind === resolved.component.kind && entry.name === resolved.component.name) &&
          entry.lock.some((lock) => lock.kind === member.kind && lock.member === member.name && lock.heldBy === undefined),
      )
      if (!holder) continue
      const id = `${holder.catalogue}/${holder.kind}/${holder.name}`
      const key = `${holder.catalogue}\0${holder.commit}`
      if (!trees.has(key)) trees.set(key, await this.#treeAt(holder.catalogue, holder.commit))
      const theirs = trees.get(key)

      const mine = new Map<string, string>()
      for (const file of member.files) {
        const target = member.kind === 'skill' ? posix.join(member.landing.path, posix.relative(member.folder, file)) : member.landing.path
        mine.set(target, file)
      }
      let same = theirs !== undefined
      const owned = holder.lock.filter((lock) => lock.kind === member.kind && lock.member === member.name && lock.heldBy === undefined)
      if (same && owned.length !== mine.size) same = false
      for (const lock of same ? owned : []) {
        const origin = mine.get(lock.file)
        if (origin === undefined || !theirs!.has(lock.originPath)) {
          same = false
          break
        }
        if (!(await tree.read(origin)).equals(await theirs!.read(lock.originPath))) {
          same = false
          break
        }
      }
      if (!same) return { held, conflict: { reason: 'member-conflict', member: { kind: member.kind, name: member.name }, holder: id } }
      held.set(memberKey(member.kind, member.name), id)
    }
    return { held }
  }

  /** What stops an import, known before the gesture: too large first, then a member held elsewhere. */
  async #blocked(
    imports: readonly LibraryImport[],
    catalogueId: string,
    tree: CatalogueTree,
    resolved: ResolvedComponent,
  ): Promise<{ blocked?: LibraryBlocked; tooLarge?: LibraryTooLarge; held: Map<string, string> }> {
    try {
      await plan(tree, catalogueId, resolved)
    } catch (error) {
      if (error instanceof LibraryTooLarge) return { blocked: { reason: 'too-large' }, tooLarge: error, held: new Map() }
      throw error
    }
    const sharing = await this.#sharing(imports, catalogueId, tree, resolved)
    return { ...(sharing.conflict ? { blocked: sharing.conflict } : {}), held: sharing.held }
  }

  // ── what a catalogue offers ──────────────────────────────────────────────

  /** `GET /api/library/catalogues/:id/components`. */
  async components(id: string): Promise<Answer> {
    const catalogue = await this.#catalogue(id)
    if (!catalogue) return answer(404, { error: 'no such catalogue' })
    const synced = await this.#sync(catalogue, false)
    if ('failure' in synced) return answer(502, { error: synced.failure })

    const scan = await scanLibrary({
      tree: await openTree(this.cloneDir(id), synced.commit),
      catalogue: id,
      engine: this.#engine(),
    })
    const { imports } = await this.store.read()
    const tree = await openTree(this.cloneDir(id), synced.commit)
    const components = []
    for (const resolved of scan.components) {
      const { component } = resolved
      const imported = imports.some(
        (entry) => entry.catalogue === id && entry.kind === component.kind && entry.name === component.name,
      )
      // An owner's file in the way is only said for what is not already ours.
      const taken = imported ? [] : await takenMembers(this.#workspaceRoot, resolved.members)
      const members = component.members.map((member) =>
        taken.some((entry) => entry.kind === member.kind && entry.name === member.name)
          ? { ...member, landing: { reason: 'name-taken' as const } }
          : member,
      )
      const { blocked } = imported ? {} : await this.#blocked(imports, id, tree, resolved)
      components.push({
        name: component.name,
        kind: component.kind,
        description: component.description ?? '',
        ...(component.version !== undefined ? { version: component.version } : {}),
        counts: countsOf(component.members),
        members,
        programs: programViews(component.programs),
        hooks: component.hooks,
        imported,
        nameTaken: taken.map((entry) => ({ kind: entry.kind, name: entry.name, path: entry.file })),
        ...(blocked !== undefined ? { blocked } : {}),
      })
    }
    return answer(200, { commit: synced.commit, components, elsewhere: scan.elsewhere })
  }

  /** `GET /api/library/components/:catalogue/:kind/:name`: an imported one. */
  async component(catalogue: string, kind: string, name: string): Promise<Answer> {
    const imported = await this.#importOf(catalogue, kind, name)
    if (!imported) return answer(404, { error: 'this component is not imported' })

    let scanned: LibraryComponent | undefined
    const declared = await this.#catalogue(catalogue)
    if (declared && FULL_SHA.test(imported.commit) && (await this.#hasCommit(declared, imported.commit))) {
      try {
        const scan = await scanLibrary({
          tree: await openTree(this.cloneDir(catalogue), imported.commit),
          catalogue,
          engine: this.#engine(),
        })
        scanned = findComponent(scan, imported.kind, imported.name)?.component
      } catch {
        scanned = undefined
      }
    }

    const grouped = new Map<string, { kind: string; name: string; files: unknown[] }>()
    for (const entry of imported.lock) {
      const key = `${entry.kind}\0${entry.member}`
      const group = grouped.get(key) ?? { kind: entry.kind, name: entry.member, files: [] }
      group.files.push(entry)
      grouped.set(key, group)
    }
    const notLanded = (scanned?.members ?? []).filter((member) => member.landing !== undefined && 'reason' in member.landing)
    const current = await this.store.read()
    const candidate = current.candidates[`${catalogue}/${kind}/${name}`]
    // The version the waiting update carries, for « <ancienne> → <nouvelle> » on E-40's card.
    let candidateVersion: string | undefined
    if (candidate && declared && (await this.#hasCommit(declared, candidate.commit))) {
      try {
        const scan = await scanLibrary({ tree: await openTree(this.cloneDir(catalogue), candidate.commit), catalogue, engine: this.#engine() })
        candidateVersion = findComponent(scan, imported.kind, imported.name)?.component.version
      } catch {
        candidateVersion = undefined
      }
    }
    const world = this.#world(current)
    return answer(200, {
      tree: await treeOf(world, world.subjectOfImport(imported)),
      neededBy: await neededBy(world, imported),
      catalogue,
      kind: imported.kind,
      name: imported.name,
      description: scanned?.description ?? imported.description,
      ...(scanned?.version !== undefined ? { version: scanned.version } : {}),
      import: imported,
      state: stateOf(imported, candidate),
      ...(candidate !== undefined ? { candidate } : {}),
      ...(candidateVersion !== undefined ? { candidateVersion } : {}),
      members: [...grouped.values()],
      notLanded,
      programs: scanned
        ? programViews(scanned.programs, imported)
        : imported.programs.map((program) => ({ server: program.server, transport: 'stdio' as const, authorised: true })),
      hooks: scanned?.hooks ?? [],
    })
  }

  /**
   * `GET …/components/:catalogue/:kind/:name?companion=`: the text of a companion this import landed, for E-40's
   * read-only page. Only a path the lock names as a companion is read: the zones of the instruction routes do not hold it.
   */
  async companionFile(catalogue: string, kind: string, name: string, file: unknown): Promise<Answer> {
    const imported = await this.#importOf(catalogue, kind, name)
    const entry = imported?.lock.find((lock) => lock.kind === 'companion' && lock.file === file)
    if (!entry) return answer(404, { error: 'no such companion file' })
    const text = await readFile(resolve(this.#workspaceRoot, entry.file), 'utf8').catch(() => undefined)
    if (text === undefined) return answer(404, { error: 'no such companion file' })
    return answer(200, { markdown: text })
  }

  async #importOf(catalogue: string, kind: string, name: string): Promise<LibraryImport | undefined> {
    return (await this.store.read()).imports.find(
      (entry) => entry.catalogue === catalogue && entry.kind === kind && entry.name === name,
    )
  }

  // ── the gestures ─────────────────────────────────────────────────────────

  /** `PUT …/components/:catalogue/:kind/:name`: one gesture lands the component and pins it. */
  async import(
    catalogueId: string,
    kind: string,
    name: string,
    options: { readonly programs?: readonly string[]; readonly mark?: 'requested' | 'auto' } = {},
  ): Promise<Answer> {
    const catalogue = await this.#catalogue(catalogueId)
    if (!catalogue) return answer(404, { error: 'no such catalogue' })
    if (!KINDS.has(kind)) return answer(404, { error: 'no such component in this catalogue' })
    const existing = await this.#importOf(catalogueId, kind, name)
    if (existing?.mark === 'auto') {
      // Asked for by the owner now: it stays when its parent goes (AD-dependances-3).
      const promoted = await this.store.update((current) => {
        const found = current.imports.find((entry) => entry.catalogue === catalogueId && entry.kind === kind && entry.name === name)
        if (!found) return { store: current, result: undefined }
        const next = { ...found, mark: 'requested' as const }
        return { store: { ...current, imports: current.imports.map((entry) => (entry === found ? next : entry)) }, result: next }
      })
      if (promoted) return answer(200, { import: promoted, brokenLinks: [], pass: await this.settle('import') })
    }
    if (existing) return answer(409, { error: 'already-imported' })

    const synced = await this.#sync(catalogue, true)
    if ('failure' in synced) return answer(502, { error: synced.failure })
    await this.#ensureClones()

    const tree = await openTree(this.cloneDir(catalogueId), synced.commit)
    const scan = await scanLibrary({ tree, catalogue: catalogueId, engine: this.#engine(), log: this.#log })
    const resolved = findComponent(scan, kind as LibraryComponentKind, name)
    if (!resolved) return answer(404, { error: 'no such component in this catalogue' })

    const { blocked, tooLarge, held } = await this.#blocked((await this.store.read()).imports, catalogueId, tree, resolved)
    if (tooLarge) return answer(422, { error: 'too-large', files: tooLarge.files, bytes: tooLarge.bytes })
    if (blocked?.reason === 'member-conflict') {
      return answer(409, { error: 'member-conflict', member: blocked.member, holder: blocked.holder })
    }

    let landed
    try {
      landed = await landComponent({
        workspaceRoot: this.#workspaceRoot,
        tree,
        catalogue: catalogueId,
        resolved,
        held,
        ...(options.mark !== undefined ? { mark: options.mark } : {}),
      })
    } catch (error) {
      if (error instanceof LibraryTooLarge) return answer(422, { error: 'too-large', files: error.files, bytes: error.bytes })
      if (error instanceof LibraryNameTaken) {
        return answer(409, {
          error: 'name-taken',
          members: error.taken.map((entry) => ({ kind: entry.kind, name: entry.name, path: entry.file })),
        })
      }
      throw error
    }

    const stored = await this.store
      .update((current) => {
        if (current.imports.some((entry) => entry.catalogue === catalogueId && entry.kind === kind && entry.name === name)) {
          return { store: current, result: false }
        }
        return { store: { ...current, imports: [...current.imports, landed.import] }, result: true }
      })
      .catch(async (error: unknown) => {
        await removeImport(this.#workspaceRoot, landed.import)
        throw error
      })
    if (!stored) {
      // Another gesture got there first: what this one wrote is its own to take back.
      await removeImport(this.#workspaceRoot, landed.import)
      return answer(409, { error: 'already-imported' })
    }
    const pass = await this.settle('import')
    // A program is authorised only by a person's gesture, never by the pass (AD-programmes-3).
    const wanted = options.mark === 'auto' ? [] : [...new Set(options.programs ?? [])]
    if (options.programs === undefined || wanted.length === 0) {
      return answer(201, { import: landed.import, brokenLinks: landed.brokenLinks, pass, ...(options.programs !== undefined ? { programs: [] } : {}) })
    }
    const outcomes: { server: string; refusal?: string }[] = []
    for (const server of wanted) {
      const done = await this.#serial(importKey(catalogueId, kind, name), () => this.#authorise(catalogueId, kind, name, server))
      outcomes.push(done.status === 200 ? { server } : { server, refusal: refusalOf(done) })
    }
    const after = (await this.#importOf(catalogueId, kind, name)) ?? landed.import
    return answer(201, { import: after, brokenLinks: landed.brokenLinks, pass, programs: outcomes })
  }

  /** `PUT …/programs`: authorise or withdraw one program of an imported component. */
  setProgram(catalogue: string, kind: string, name: string, server: string, authorised: boolean): Promise<Answer> {
    return this.#serial(importKey(catalogue, kind, name), () =>
      authorised ? this.#authorise(catalogue, kind, name, server) : this.#withdraw(catalogue, kind, name, server),
    )
  }

  /** The component at the import's pin, or why it cannot be read. */
  async #atPin(imported: LibraryImport): Promise<{ tree: CatalogueTree; resolved: ResolvedComponent } | Answer> {
    const declared = await this.#catalogue(imported.catalogue)
    if (!declared || !FULL_SHA.test(imported.commit) || !(await this.#hasCommit(declared, imported.commit))) {
      return answer(409, { error: 'pin-unreadable' })
    }
    const tree = await openTree(this.cloneDir(imported.catalogue), imported.commit)
    const scan = await scanLibrary({ tree, catalogue: imported.catalogue, engine: this.#engine(), log: this.#log })
    const resolved = findComponent(scan, imported.kind, imported.name)
    return resolved ? { tree, resolved } : answer(409, { error: 'not-at-pin' })
  }

  async #authorise(catalogue: string, kind: string, name: string, server: string): Promise<Answer> {
    const mcp = this.#mcp
    if (!mcp) return answer(501, { error: 'this instance has no MCP store' })
    const imported = await this.#importOf(catalogue, kind, name)
    if (!imported) return answer(404, { error: 'this component is not imported' })
    const at = await this.#atPin(imported)
    if ('status' in at) return at
    const { tree, resolved } = at
    const program = resolved.component.programs.find((candidate) => candidate.server === server)
    if (!program) return answer(404, { error: 'no such program' })
    if (program.invalid !== undefined) return answer(422, { error: 'invalid', server, message: program.invalid })
    if (imported.programs.some((entry) => entry.server === server)) {
      return answer(200, { programs: programViews(resolved.component.programs, imported) })
    }

    const stored = await mcp.store.list()
    const heldAbove = mcp.held(server)
    const heldBelow = stored.find((entry) => entry.name === server)
    if (heldAbove || heldBelow) {
      const owner = heldAbove?.owner ?? (heldBelow?.fromComponent ? `${heldBelow.fromComponent.catalogue}/${heldBelow.fromComponent.kind}/${heldBelow.fromComponent.name}` : undefined)
      return answer(409, {
        error: 'server-name-taken',
        server,
        holder: { source: heldAbove?.source ?? 'ui', ...(owner !== undefined ? { owner } : {}) },
      })
    }

    const plan = planProgram(tree, catalogue, resolved, program)
    const issues: string[] = []
    const entry = readMcpServer({ name: server, ...plan.config, fromComponent: { catalogue, kind, name } }, server, issues)
    if (!entry) return answer(422, { error: 'invalid', server, message: issues[0] ?? 'that is not a server' })

    const files = await landProgramFiles(this.#workspaceRoot, tree, server, plan)
    const takeBack = async (): Promise<void> => {
      await mcp.store
        .list()
        .then((list) => mcp.store.save(list.filter((other) => !(other.name === server && other.fromComponent?.name === name))))
        .catch(() => undefined)
      await files.undo()
    }
    try {
      await mcp.store.save([...stored, entry])
    } catch (error) {
      await files.undo()
      throw error
    }
    try {
      const outcome = await this.store.update((current) => {
        const target = current.imports.find((item) => item.catalogue === catalogue && item.kind === kind && item.name === name)
        if (!target || target.programs.some((item) => item.server === server)) return { store: current, result: undefined }
        const lock = [...target.lock]
        for (const added of files.lock) {
          if (!lock.some((held) => held.file === added.file && held.member === added.member && held.kind === added.kind)) lock.push(added)
        }
        const next: LibraryImport = { ...target, lock, programs: [...target.programs, { server, sha256: program.sha256 }] }
        return { store: { ...current, imports: current.imports.map((item) => (item === target ? next : item)) }, result: next }
      })
      if (!outcome) {
        // The import went, or another gesture authorised it first: what this one wrote is its own to take back.
        await takeBack()
        return answer(409, { error: 'changed-meanwhile' })
      }
      return answer(200, { programs: programViews(resolved.component.programs, outcome) })
    } catch (error) {
      await takeBack()
      throw error
    }
  }

  async #withdraw(catalogue: string, kind: string, name: string, server: string): Promise<Answer> {
    const imported = await this.#importOf(catalogue, kind, name)
    if (!imported) return answer(404, { error: 'this component is not imported' })
    const at = await this.#atPin(imported)
    const declared = 'status' in at ? undefined : at.resolved.component.programs
    const known = imported.programs.some((entry) => entry.server === server) || declared?.some((program) => program.server === server)
    if (known !== true) return answer(404, { error: 'no such program' })

    let dropped: readonly LibraryLockEntry[] = []
    let remaining: readonly LibraryLockEntry[] = []
    const after = await this.store.update((current) => {
      const target = current.imports.find((item) => item.catalogue === catalogue && item.kind === kind && item.name === name)
      if (!target) return { store: current, result: undefined }
      dropped = target.lock.filter((entry) => entry.kind === 'program-file' && entry.member === server)
      remaining = target.lock.filter((entry) => !dropped.includes(entry))
      const next: LibraryImport = {
        ...target,
        lock: remaining as LibraryImport['lock'],
        programs: target.programs.filter((item) => item.server !== server),
      }
      return { store: { ...current, imports: current.imports.map((item) => (item === target ? next : item)) }, result: next }
    })
    if (!after) return answer(404, { error: 'this component is not imported' })

    // The server only while it still carries this import's mark: an edited one is the owner's.
    if (this.#mcp) {
      const stored = await this.#mcp.store.list()
      const mine = stored.find(
        (entry) =>
          entry.name === server &&
          entry.fromComponent?.catalogue === catalogue &&
          entry.fromComponent.kind === kind &&
          entry.fromComponent.name === name,
      )
      if (mine) await this.#mcp.store.save(stored.filter((entry) => entry !== mine))
    }
    await removeProgramFiles(this.#workspaceRoot, dropped, remaining)
    return answer(200, { programs: declared ? programViews(declared, after) : [] })
  }

  /** E-10: the owner edited or removed a server a component's program had written. */
  async releaseProgram(from: { catalogue: string; kind: string; name: string }, server: string): Promise<void> {
    await this.store.releaseProgram(from, server)
  }

  /** `GET …/removal`: what each answer of the removal sheet would do, and what refuses the default. */
  async removal(catalogue: string, kind: string, name: string): Promise<Answer> {
    const imported = await this.#importOf(catalogue, kind, name)
    if (!imported) return answer(404, { error: 'this component is not imported' })
    const world = this.#world(await this.store.read())
    return answer(200, await describeRemoval(world, imported))
  }

  /**
   * `DELETE …?dependencies=remove|keep` (absent, or anything else, is `keep`):
   * the component goes with every file of its lock, and with it, when asked, the
   * automatic dependencies nothing else reaches. Refused (409 `in-use`) while a
   * link of what stays, or a file of the owner, names it or one of its members.
   * A member another import reaches stays: the oldest of those becomes its holder
   * and lands it again from its own pin (AD-compagnons-4).
   */
  async remove(catalogue: string, kind: string, name: string, dependencies?: string): Promise<Answer> {
    const mode = dependencies === 'remove' ? 'remove' : 'keep'
    const transfers = new Map<string, Set<string>>()
    const outcome = await this.store.exclusive(async (tx) => {
      const current = await tx.read()
      const target = current.imports.find((entry) => entry.catalogue === catalogue && entry.kind === kind && entry.name === name)
      if (!target) return undefined
      const simulation = await simulateRemoval(this.#world(current), target, mode)
      if (simulation.blockedBy.length > 0) return { by: simulation.blockedBy }
      const keyOf = (entry: LibraryImport): string => `${entry.catalogue}/${entry.kind}/${entry.name}`
      const gone = new Set(simulation.leaving.map(keyOf))
      const kept = new Set(simulation.kept.map(keyOf))
      const candidates = Object.fromEntries(Object.entries(current.candidates).filter(([key]) => !gone.has(key)))
      const staying = current.imports.filter((entry) => !gone.has(keyOf(entry)))
      // For each leaving import, the member it holds that a staying import reaches:
      // the oldest of those takes it over.
      const spared = new Map<string, Set<string>>()
      const successor = new Map<string, LibraryImport>() // `<leaver>\0<member key>` → new holder
      for (const leaver of simulation.leaving) {
        const id = keyOf(leaver)
        for (const entry of leaver.lock) {
          if (entry.kind === 'companion' || entry.heldBy !== undefined) continue
          const key = memberKey(entry.kind, entry.member)
          if (!successor.has(id + '\0' + key)) {
            const reaching = staying
              .filter((other) => other.lock.some((lock) => lock.heldBy === id && memberKey(lock.kind, lock.member) === key))
              .sort((a, b) => a.importedAt.localeCompare(b.importedAt))[0]
            if (reaching) successor.set(id + '\0' + key, reaching)
          }
          if (successor.has(id + '\0' + key)) {
            const files = spared.get(id) ?? new Set<string>()
            files.add(entry.file)
            spared.set(id, files)
          }
        }
      }
      const imports = staying.map((other) => {
        let changed = false
        const lock: LibraryLockEntry[] = other.lock.map((lock) => {
          if (lock.heldBy === undefined || !gone.has(lock.heldBy)) return lock
          const next = successor.get(lock.heldBy + '\0' + memberKey(lock.kind, lock.member))
          changed = true
          const { heldBy: _held, ...own } = lock
          if (next === other) {
            const mine = transfers.get(keyOf(other)) ?? new Set<string>()
            mine.add(memberKey(lock.kind, lock.member))
            transfers.set(keyOf(other), mine)
            return own
          }
          return next ? { ...own, heldBy: keyOf(next) } : own
        })
        const base = changed ? { ...other, lock } : other
        return kept.has(keyOf(other)) ? { ...base, mark: 'requested' as const } : base
      })
      // The store first: a crash between the two leaves files nobody lists, not a
      // list that boot would put back.
      await tx.write({ ...current, imports, candidates })
      for (const entry of simulation.leaving) {
        await this.#serial(importKey(entry.catalogue, entry.kind, entry.name), () =>
          removeImport(this.#workspaceRoot, entry, spared.get(keyOf(entry)), this.#mcp?.store),
        )
      }
      return { done: true }
    })
    if (outcome === undefined) return answer(404, { error: 'this component is not imported' })
    if ('by' in outcome) return answer(409, { error: 'in-use', by: outcome.by })
    for (const [holder, members] of transfers) {
      try {
        await this.#takeOver(holder, members)
      } catch (error) {
        this.#log(`library: ${holder} could not land its shared member again — ${(error as Error).message}`)
      }
    }
    await this.settle('remove')
    return answer(204)
  }

  /** The new holder lands the members it now holds from its own pin. */
  async #takeOver(holderId: string, members: ReadonlySet<string>): Promise<void> {
    const { imports } = await this.store.read()
    const entry = imports.find((candidate) => `${candidate.catalogue}/${candidate.kind}/${candidate.name}` === holderId)
    if (!entry) return
    const tree = await this.#treeAt(entry.catalogue, entry.commit)
    if (!tree) {
      this.#log(`library: commit ${entry.commit.slice(0, 7)} of ${entry.catalogue} is out of reach, its shared member waits for boot`)
      return
    }
    const scan = await scanLibrary({ tree, catalogue: entry.catalogue, engine: this.#engine() })
    const resolved = findComponent(scan, entry.kind, entry.name)
    if (!resolved) return
    const lock = await relandMembers({
      workspaceRoot: this.#workspaceRoot,
      tree,
      catalogue: entry.catalogue,
      resolved,
      lock: entry.lock,
      members,
    })
    await this.store.update((current) => ({
      store: {
        ...current,
        imports: current.imports.map((candidate) => (candidate === undefined || `${candidate.catalogue}/${candidate.kind}/${candidate.name}` !== holderId ? candidate : { ...candidate, lock })),
      },
      result: undefined,
    }))
  }

  // ── boot ─────────────────────────────────────────────────────────────────

  /**
   * Re-lands every pinned import from its pin (AD-47, AD-plugin-4): what the lock
   * says and the disk does not is written again. Nothing is fetched when nothing
   * is wrong, and never the head of a ref. Within a ceiling: an instance comes up
   * with what it has when a repository does not answer.
   */
  async relandAtBoot(ceilingMs = 20_000): Promise<void> {
    const state = { stopped: false }
    const all = this.#relandAll(state)
    let timer: NodeJS.Timeout | undefined
    const ceiling = new Promise<void>((done) => {
      timer = setTimeout(() => {
        state.stopped = true
        this.#log(`library: re-landing stopped after ${ceilingMs / 1000} s, retried at the next boot`)
        done()
      }, ceilingMs)
      timer.unref()
    })
    await Promise.race([all.then(() => this.#settleAtBoot(state)), ceiling])
    clearTimeout(timer)
  }

  /** The pass after the re-landing, within the same ceiling: what is not done waits for the next boot. */
  async #settleAtBoot(state: { stopped: boolean }): Promise<void> {
    if (state.stopped) return
    try {
      await this.settle('boot', () => state.stopped)
    } catch (error) {
      this.#log(`library: dependencies not settled at boot — ${(error as Error).message}`)
    }
  }

  async #relandAll(state: { stopped: boolean }): Promise<void> {
    const { imports } = await this.store.read()
    for (const entry of imports) {
      if (state.stopped) return
      if (!FULL_SHA.test(entry.commit)) continue // Pin inconnu: no pin to read from, left as it is.
      try {
        await this.#reland(entry, state)
      } catch (error) {
        this.#log(`library: ${entry.catalogue}/${entry.kind}/${entry.name} not re-landed — ${(error as Error).message}`)
      }
    }
  }

  async #reland(entry: LibraryImport, state: { stopped: boolean }): Promise<void> {
    const root = resolve(this.#workspaceRoot)
    let drifted = false
    for (const lock of entry.lock) {
      if (lock.heldBy !== undefined) continue
      const bytes = await readFile(resolve(root, lock.file)).catch(() => undefined)
      if (bytes === undefined || createHash('sha256').update(bytes).digest('hex') !== lock.sha256) {
        drifted = true
        break
      }
    }
    if (!drifted) return

    const catalogue = await this.#catalogue(entry.catalogue)
    if (!catalogue) {
      this.#log(`library: ${entry.catalogue} is no longer declared, ${entry.name} left as it is`)
      return
    }
    if (!(await this.#hasCommit(catalogue, entry.commit))) {
      this.#log(`library: commit ${entry.commit.slice(0, 7)} of ${entry.catalogue} is out of reach, ${entry.name} left as it is`)
      return
    }
    if (state.stopped) return
    const tree: CatalogueTree = await openTree(this.cloneDir(entry.catalogue), entry.commit)
    const scan = await scanLibrary({ tree, catalogue: entry.catalogue, engine: this.#engine() })
    const resolved: ResolvedComponent | undefined = findComponent(scan, entry.kind, entry.name)
    if (!resolved) {
      this.#log(`library: ${entry.name} is not in ${entry.catalogue} at its pin, left as it is`)
      return
    }
    const done = await repairImport({
      workspaceRoot: this.#workspaceRoot,
      tree,
      catalogue: entry.catalogue,
      resolved,
      imported: entry,
    })
    for (const file of done.left) this.#log(`library: ${file} is no longer managed, left as it is`)
    for (const file of done.unknown) this.#log(`library: ${file} is not part of ${entry.name} at its pin on this engine, left as it is`)
    if (done.repaired.length > 0) this.#log(`library: ${done.repaired.length} file(s) of ${entry.name} put back from its pin`)
  }
}

/**
 * Who holds a server name above the shell's own layer: the operator's config, or an
 * active plugin (config first, as the merge of `outboundServersOf` does).
 */
export function heldAbove(
  config: { readonly mcpServers: readonly { readonly name: string }[] },
  plugins: readonly { readonly active: boolean; readonly manifest: { readonly id: string; readonly mcpServers?: readonly { readonly name: string }[] | undefined } }[],
): (name: string) => { readonly source: 'config' | 'plugin'; readonly owner?: string } | undefined {
  return (name) => {
    if (config.mcpServers.some((server) => server.name === name)) return { source: 'config' }
    const plugin = plugins.find((candidate) => candidate.active && (candidate.manifest.mcpServers ?? []).some((server) => server.name === name))
    return plugin ? { source: 'plugin', owner: plugin.manifest.id } : undefined
  }
}

/**
 * The state of an import (AD-maj-5), the first that applies: an update waits, it
 * was updated since its page was opened, its catalogue no longer offers it, its
 * pin is unknown, else current. « Partiel sur ce moteur » is the `partial` flag.
 */
function stateOf(entry: LibraryImport, candidate: unknown): 'update' | 'updated' | 'missing' | 'pin-unknown' | 'current' {
  if (candidate !== undefined) return 'update'
  if (entry.lastChange !== undefined && entry.lastChange.at > (entry.seenAt ?? '')) return 'updated'
  if (entry.upstream === 'missing') return 'missing'
  return entry.commit === '' ? 'pin-unknown' : 'current'
}

const importKey = (catalogue: string, kind: string, name: string): string => `import\0${catalogue}/${kind}/${name}`
const importKeyOf = (entry: Pick<LibraryImport, 'catalogue' | 'kind' | 'name'>): string => `${entry.catalogue}/${entry.kind}/${entry.name}`

/** The refusal word of an authorisation that did not succeed, for an import's answer. */
function refusalOf(done: Answer): string {
  const error = (done.body as { error?: unknown } | undefined)?.error
  return typeof error === 'string' ? error : 'failed'
}

/** The wire's reading of a component's programs; `authorised` only once an import says so. */
function programViews(
  programs: readonly LibraryProgramDeclaration[],
  imported?: Pick<LibraryImport, 'programs'>,
): LibraryProgramView[] {
  return programs.map((program) => {
    const { command, url, args } = program.declaration
    return {
      server: program.server,
      transport: program.transport,
      ...(typeof command === 'string' ? { command } : {}),
      ...(Array.isArray(args) ? { args: args.filter((item): item is string => typeof item === 'string') } : {}),
      ...(typeof url === 'string' ? { url } : {}),
      origin: program.origin,
      ...(imported ? { authorised: imported.programs.some((entry) => entry.server === program.server) } : {}),
      ...(program.invalid !== undefined ? { invalid: program.invalid } : {}),
    }
  })
}

function countsOf(members: readonly LibraryMember[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const member of members) counts[member.kind] = (counts[member.kind] ?? 0) + 1
  return counts
}
