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
  LibraryMember,
  LibraryPass,
  LibraryStoreFile,
} from '@antorfr/adestia-schemas'

import { findComponent, openTree, scanLibrary, type CatalogueTree, type Engine, type ResolvedComponent } from './library.js'
import {
  addCatalogue,
  answer,
  type Answer,
  publicCatalogue,
  removeCatalogue,
  setCatalogue,
} from './library-catalogues.js'
import { landComponent, LibraryNameTaken, removeImport, repairImport, takenMembers } from './library-land.js'
import { cameWith, countTree, describeRemoval, LinkReader, neededBy, type PassEnv, settle, simulateRemoval, treeOf, World } from './library-pass.js'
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
  /** This run's last fetch of each catalogue; never stored. */
  readonly #reach = new Map<string, { reachable: boolean; reason?: string }>()
  readonly #chains = new Map<string, Promise<unknown>>()
  readonly #counts = new Map<string, number>()
  readonly #partials = new Map<string, boolean>()
  /** What the last pass could not place (« Introuvable », « En attente »); held in memory until the next pass. */
  #unplaced: ReadonlyMap<string, string> = new Map()

  constructor(options: LibraryServiceOptions) {
    this.store = options.store
    this.#workspaceRoot = options.workspaceRoot
    this.#dataDir = options.dataDir
    this.#engine = options.engine
    this.#log = options.log ?? (() => undefined)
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
      imports.push({
        ...entry,
        state: entry.commit === '' ? 'pin-unknown' : 'current',
        // One of its members has no landing on this engine: « Partiel sur ce moteur ».
        partial: await this.#partial(store.catalogues, entry),
        dependencies: countTree(await treeOf(world, world.subjectOfImport(entry))),
        cameWith: await cameWith(world, entry),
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
        imported,
        nameTaken: taken.map((entry) => ({ kind: entry.kind, name: entry.name, path: entry.file })),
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
    const world = this.#world(await this.store.read())
    return answer(200, {
      tree: await treeOf(world, world.subjectOfImport(imported)),
      neededBy: await neededBy(world, imported),
      catalogue,
      kind: imported.kind,
      name: imported.name,
      description: scanned?.description ?? imported.description,
      ...(scanned?.version !== undefined ? { version: scanned.version } : {}),
      import: imported,
      state: imported.commit === '' ? 'pin-unknown' : 'current',
      members: [...grouped.values()],
      notLanded,
    })
  }

  async #importOf(catalogue: string, kind: string, name: string): Promise<LibraryImport | undefined> {
    return (await this.store.read()).imports.find(
      (entry) => entry.catalogue === catalogue && entry.kind === kind && entry.name === name,
    )
  }

  // ── the gestures ─────────────────────────────────────────────────────────

  /** `PUT …/components/:catalogue/:kind/:name`: one gesture lands the component and pins it. */
  async import(catalogueId: string, kind: string, name: string): Promise<Answer> {
    const catalogue = await this.#catalogue(catalogueId)
    if (!catalogue) return answer(404, { error: 'no such catalogue' })
    if (!KINDS.has(kind)) return answer(404, { error: 'no such component in this catalogue' })
    const held = await this.#importOf(catalogueId, kind, name)
    if (held?.mark === 'auto') {
      // Asked for by the owner now: it stays when its parent goes (AD-dependances-3).
      const promoted = await this.store.update((current) => {
        const found = current.imports.find((entry) => entry.catalogue === catalogueId && entry.kind === kind && entry.name === name)
        if (!found) return { store: current, result: undefined }
        const next = { ...found, mark: 'requested' as const }
        return { store: { ...current, imports: current.imports.map((entry) => (entry === found ? next : entry)) }, result: next }
      })
      if (promoted) return answer(200, { import: promoted, brokenLinks: [], pass: await this.settle('import') })
    }
    if (held) return answer(409, { error: 'already-imported' })

    const synced = await this.#sync(catalogue, true)
    if ('failure' in synced) return answer(502, { error: synced.failure })
    await this.#ensureClones()

    const tree = await openTree(this.cloneDir(catalogueId), synced.commit)
    const scan = await scanLibrary({ tree, catalogue: catalogueId, engine: this.#engine() })
    const resolved = findComponent(scan, kind as LibraryComponentKind, name)
    if (!resolved) return answer(404, { error: 'no such component in this catalogue' })

    let landed
    try {
      landed = await landComponent({ workspaceRoot: this.#workspaceRoot, tree, catalogue: catalogueId, resolved })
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
    return answer(201, { import: landed.import, brokenLinks: landed.brokenLinks, pass: await this.settle('import') })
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
   */
  async remove(catalogue: string, kind: string, name: string, dependencies?: string): Promise<Answer> {
    const mode = dependencies === 'remove' ? 'remove' : 'keep'
    const outcome = await this.store.exclusive(async (tx) => {
      const current = await tx.read()
      const target = current.imports.find((entry) => entry.catalogue === catalogue && entry.kind === kind && entry.name === name)
      if (!target) return undefined
      const simulation = await simulateRemoval(this.#world(current), target, mode)
      if (simulation.blockedBy[0] !== undefined) return { by: simulation.blockedBy[0] }
      const keyOf = (entry: LibraryImport): string => `${entry.catalogue}/${entry.kind}/${entry.name}`
      const gone = new Set(simulation.leaving.map(keyOf))
      const kept = new Set(simulation.kept.map(keyOf))
      const candidates = Object.fromEntries(Object.entries(current.candidates).filter(([key]) => !gone.has(key)))
      // The store first: a crash between the two leaves files nobody lists, not a
      // list that boot would put back.
      await tx.write({
        ...current,
        imports: current.imports
          .filter((entry) => !gone.has(keyOf(entry)))
          .map((entry) => (kept.has(keyOf(entry)) ? { ...entry, mark: 'requested' as const } : entry)),
        candidates,
      })
      for (const entry of simulation.leaving) await removeImport(this.#workspaceRoot, entry)
      return { done: true }
    })
    if (outcome === undefined) return answer(404, { error: 'this component is not imported' })
    if ('by' in outcome) return answer(409, { error: 'in-use', by: outcome.by })
    await this.settle('remove')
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

function countsOf(members: readonly LibraryMember[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const member of members) counts[member.kind] = (counts[member.kind] ?? 0) + 1
  return counts
}
