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
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'

import { type Driver, instructionZones } from '@antorfr/adestia-drivers'
import type {
  LibraryCatalogue,
  LibraryComponent,
  LibraryComponentKind,
  LibraryImport,
  LibraryLockEntry,
  LibraryMember,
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
  planProgram,
  removeImport,
  removeProgramFiles,
  repairImport,
  takenMembers,
} from './library-land.js'
import type { LibraryStore } from './library-store.js'
import { fetchSources, gitEnv } from './sources.js'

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
export interface LibraryProgramView {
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

  constructor(options: LibraryServiceOptions) {
    this.store = options.store
    this.#workspaceRoot = options.workspaceRoot
    this.#dataDir = options.dataDir
    this.#engine = options.engine
    this.#log = options.log ?? (() => undefined)
    this.#mcp = options.mcp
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
    for (const entry of store.imports) {
      imports.push({
        ...entry,
        state: entry.commit === '' ? 'pin-unknown' : 'current',
        // One of its members has no landing on this engine: « Partiel sur ce moteur ».
        partial: await this.#partial(store.catalogues, entry),
      })
    }
    return answer(200, { catalogues, imports })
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
      })
    }
    return answer(200, { commit: synced.commit, components })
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
    return answer(200, {
      catalogue,
      kind: imported.kind,
      name: imported.name,
      description: scanned?.description ?? imported.description,
      ...(scanned?.version !== undefined ? { version: scanned.version } : {}),
      import: imported,
      state: imported.commit === '' ? 'pin-unknown' : 'current',
      members: [...grouped.values()],
      notLanded,
      programs: scanned
        ? programViews(scanned.programs, imported)
        : imported.programs.map((program) => ({ server: program.server, transport: 'stdio' as const, authorised: true })),
      hooks: scanned?.hooks ?? [],
    })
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
    if (await this.#importOf(catalogueId, kind, name)) return answer(409, { error: 'already-imported' })

    const synced = await this.#sync(catalogue, true)
    if ('failure' in synced) return answer(502, { error: synced.failure })

    const tree = await openTree(this.cloneDir(catalogueId), synced.commit)
    const scan = await scanLibrary({ tree, catalogue: catalogueId, engine: this.#engine(), log: this.#log })
    const resolved = findComponent(scan, kind as LibraryComponentKind, name)
    if (!resolved) return answer(404, { error: 'no such component in this catalogue' })

    let landed
    try {
      landed = await landComponent({
        workspaceRoot: this.#workspaceRoot,
        tree,
        catalogue: catalogueId,
        resolved,
        ...(options.mark !== undefined ? { mark: options.mark } : {}),
      })
    } catch (error) {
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

    // A program is authorised only by a person's gesture, never by the pass (AD-programmes-3).
    const wanted = options.mark === 'auto' ? [] : [...new Set(options.programs ?? [])]
    if (options.programs === undefined || wanted.length === 0) {
      return answer(201, { import: landed.import, brokenLinks: landed.brokenLinks, ...(options.programs !== undefined ? { programs: [] } : {}) })
    }
    const outcomes: { server: string; refusal?: string }[] = []
    for (const server of wanted) {
      const done = await this.#serial(importKey(catalogueId, kind, name), () => this.#authorise(catalogueId, kind, name, server))
      outcomes.push(done.status === 200 ? { server } : { server, refusal: refusalOf(done) })
    }
    const after = (await this.#importOf(catalogueId, kind, name)) ?? landed.import
    return answer(201, { import: after, brokenLinks: landed.brokenLinks, programs: outcomes })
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

  /** `DELETE …`: every file of the lock goes (`?dependencies=` is not read here). */
  async remove(catalogue: string, kind: string, name: string): Promise<Answer> {
    const removed = await this.store.update((current) => {
      const found = current.imports.find(
        (entry) => entry.catalogue === catalogue && entry.kind === kind && entry.name === name,
      )
      if (!found) return { store: current, result: undefined }
      const { [`${catalogue}/${kind}/${name}`]: _gone, ...candidates } = current.candidates
      return {
        store: { ...current, imports: current.imports.filter((entry) => entry !== found), candidates },
        result: found,
      }
    })
    if (!removed) return answer(404, { error: 'this component is not imported' })
    // The store first: a crash between the two leaves files nobody lists, not a
    // list that boot would put back.
    await this.#serial(importKey(catalogue, kind, name), () =>
      removeImport(this.#workspaceRoot, removed, this.#mcp?.store),
    )
    return answer(204)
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
    await Promise.race([all, ceiling])
    clearTimeout(timer)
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

const importKey = (catalogue: string, kind: string, name: string): string => `import\0${catalogue}/${kind}/${name}`

/** The refusal word of an authorisation that did not succeed, for an import's answer. */
function refusalOf(done: Answer): string {
  const error = (done.body as { error?: unknown } | undefined)?.error
  return typeof error === 'string' ? error : 'failed'
}

/** The wire's reading of a component's programs; `authorised` only once an import says so. */
export function programViews(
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
