/**
 * The look (AD-47, AD-maj-1, AD-maj-2): Adestia fetches each declared catalogue
 * after boot and then every 24 h, compares what an import landed with what the
 * catalogue's head would land, and keeps what an update would change — the
 * candidate. Nothing is written to the workspace: the landing is SIMULATED in
 * memory with `plan` of `library-land.ts`, the very function an import lands
 * with, so a candidate and a landing cannot disagree.
 *
 * Time is a `WatchClock` the caller supplies: a test moves it by hand, never
 * waits for it.
 */

import { createHash } from 'node:crypto'

import type {
  LibraryCandidate,
  LibraryCandidateConflict,
  LibraryCatalogue,
  LibraryImport,
  LibraryLockEntry,
  LibraryMemberKind,
  LibraryStoreFile,
} from '@antorfr/adestia-schemas'

import { findComponent, type ResolvedComponent } from './library.js'
import { LibraryTooLarge, plan, takenMembers } from './library-land.js'
import { type World } from './library-pass.js'
import type { LibraryStore } from './library-store.js'

const LOOK_INTERVAL_MS = 24 * 60 * 60 * 1000
/** After boot, not during it: the boot's own ceiling is not spent on the look. */
const FIRST_LOOK_DELAY_MS = 5_000

/** What the look needs of time: now, and a timer that can be cancelled. */
export interface WatchClock {
  now(): number
  setTimer(run: () => void, ms: number): { cancel(): void }
}

export const systemClock: WatchClock = {
  now: () => Date.now(),
  setTimer: (run, ms) => {
    const timer = setTimeout(run, ms)
    timer.unref()
    return { cancel: () => clearTimeout(timer) }
  },
}

/** What the look takes of the service; the service owns the clones and the store. */
interface WatchHost {
  readonly store: LibraryStore
  readonly workspaceRoot: string
  readonly log: (message: string) => void
  /** Fetches the declared ref; the head it reached, or why it could not. */
  fetch(catalogue: LibraryCatalogue): Promise<{ readonly commit: string } | { readonly failure: string }>
  /** The clone holds `commit`, fetching it by SHA when it lacks it. */
  hasCommit(catalogue: LibraryCatalogue, commit: string): Promise<boolean>
  /** A world over the clones as they stand now. */
  world(store: LibraryStoreFile): World
  /** After a look, with what it found: where `autoUpdate` takes hold (AD-maj-4). */
  afterLook?(outcome: LookOutcome): Promise<void>
}

interface LookOutcome {
  readonly checkedAt: string | undefined
  readonly answered: readonly string[]
  readonly unreachable: readonly { readonly catalogue: string; readonly reason: string }[]
}

const sha256 = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex')
const keyOf = (entry: Pick<LibraryImport, 'catalogue' | 'kind' | 'name'>): string => `${entry.catalogue}/${entry.kind}/${entry.name}`
const memberId = (kind: string, name: string): string => `${kind}\0${name}`

/** A landed member as files → sha-256. */
type Landing = Map<string, Map<string, string>>

function landingOfLock(lock: readonly LibraryLockEntry[]): Landing {
  const out: Landing = new Map()
  for (const entry of lock) {
    if (entry.kind === 'program-file') continue
    const files = out.get(memberId(entry.kind, entry.member)) ?? new Map<string, string>()
    files.set(entry.file, entry.sha256)
    out.set(memberId(entry.kind, entry.member), files)
  }
  return out
}

async function landingOfHead(
  tree: Parameters<typeof plan>[0],
  catalogue: string,
  resolved: ResolvedComponent,
): Promise<Landing> {
  const planned = await plan(tree, catalogue, resolved)
  const out: Landing = new Map()
  for (const { item, bytes } of planned.outputs) {
    const kind: string = item.kind
    const files = out.get(memberId(kind, item.name)) ?? new Map<string, string>()
    files.set(item.target, sha256(bytes))
    out.set(memberId(kind, item.name), files)
  }
  return out
}

const sameFiles = (a: Map<string, string>, b: Map<string, string>): boolean =>
  a.size === b.size && [...a].every(([file, sha]) => b.get(file) === sha)

const nameOf = (id: string): string => id.slice(id.indexOf('\0') + 1)
const kindOf = (id: string): string => id.slice(0, id.indexOf('\0'))

/** What one import's look found. */
type Verdict =
  | { readonly state: 'missing' }
  | { readonly state: 'same'; readonly commit: string }
  | { readonly state: 'candidate'; readonly candidate: LibraryCandidate }
  | { readonly state: 'unreadable' }

/**
 * The candidate of one import at the head `commit` of its catalogue, or why
 * there is none. `others` are the other imports, for members they share.
 */
async function examine(
  host: WatchHost,
  world: World,
  catalogue: LibraryCatalogue,
  entry: LibraryImport,
  commit: string,
  others: readonly LibraryImport[],
  checkedAt: string,
): Promise<Verdict> {
  const headScan = await world.reader.scanAt(catalogue.id, commit)
  if (!headScan) return { state: 'unreadable' }
  const resolved = findComponent(headScan.scan, entry.kind, entry.name)
  if (!resolved) return { state: 'missing' }

  let head: Landing
  try {
    head = await landingOfHead(headScan.tree, catalogue.id, resolved)
  } catch (error) {
    if (error instanceof LibraryTooLarge) {
      host.log(`library: ${keyOf(entry)} is too large to read at ${commit.slice(0, 7)}, no candidate`)
      return { state: 'unreadable' }
    }
    throw error
  }
  const landed = landingOfLock(entry.lock)

  const added: string[] = []
  const changed: string[] = []
  const removed: string[] = []
  const changedIds: string[] = []
  for (const [id, files] of head) {
    const before = landed.get(id)
    if (!before) {
      // A shared copy that was not there before is a change of the component, not a member.
      if (kindOf(id) === 'companion') changed.push(nameOf(id))
      else added.push(nameOf(id))
    } else if (!sameFiles(before, files)) {
      changed.push(nameOf(id))
      changedIds.push(id)
    }
  }
  for (const id of landed.keys()) {
    if (head.has(id)) continue
    if (kindOf(id) === 'companion') changed.push(nameOf(id))
    else removed.push(nameOf(id))
  }

  // The pin: its dependencies and programs, when this machine can read it.
  const programsHead = new Map(resolved.component.programs.map((program) => [program.server, program.sha256]))
  const programsPin = new Map<string, string>()
  const linksAt = async (at: string): Promise<Set<string> | undefined> => {
    const subject = await world.subjectOfOffer(catalogue.id, at, entry.kind, entry.name)
    if (!subject) return undefined
    return new Set((await world.linksOf(subject)).links.map((link) => `${link.kind}\0${link.name}`))
  }
  const headLinks = (await linksAt(commit)) ?? new Set<string>()
  let pinLinks: Set<string> | undefined
  if (/^[0-9a-f]{40}$/.test(entry.commit) && (await host.hasCommit(catalogue, entry.commit))) {
    pinLinks = await linksAt(entry.commit)
    const pinScan = await world.reader.scanAt(catalogue.id, entry.commit)
    const atPin = pinScan ? findComponent(pinScan.scan, entry.kind, entry.name) : undefined
    for (const program of atPin?.component.programs ?? []) programsPin.set(program.server, program.sha256)
  }
  // Without a readable pin there is nothing to say a program was gained: only what the owner
  // authorised is remembered, and a changed command is still known from it.
  const pinRead = programsPin.size > 0 || pinLinks !== undefined
  if (!pinRead) for (const program of entry.programs) programsPin.set(program.server, program.sha256)
  const arrive: string[] = []
  const leave: string[] = []
  if (pinLinks) {
    for (const link of headLinks) if (!pinLinks.has(link)) arrive.push(nameOf(link))
    for (const link of pinLinks) if (!headLinks.has(link)) leave.push(nameOf(link))
  }
  const gained = pinRead ? [...programsHead.keys()].filter((server) => !programsPin.has(server)) : []
  const programsChanged = [...programsHead].filter(([server, fingerprint]) => {
    const was = programsPin.get(server)
    return was !== undefined && was !== fingerprint
  })

  const filesDiffer = added.length + changed.length + removed.length > 0
  const programsMoved = gained.length + programsChanged.length > 0
  if (!filesDiffer && !programsMoved && arrive.length + leave.length === 0) {
    return { state: 'same', commit }
  }

  const conflicts: LibraryCandidateConflict[] = []
  const addedIds = [...head.keys()].filter((id) => !landed.has(id) && kindOf(id) !== 'companion')
  const taken = await takenMembers(
    host.workspaceRoot,
    resolved.members.filter((member) => addedIds.includes(memberId(member.kind, member.name))),
  )
  for (const member of taken) {
    conflicts.push({ reason: 'name-taken', member: member.name, kind: member.kind, path: member.file })
  }
  for (const id of changedIds) {
    const files = head.get(id) as Map<string, string>
    const holder = others.find((other) => {
      const theirs = landingOfLock(other.lock).get(id)
      return theirs !== undefined && !sameFiles(theirs, files)
    })
    if (holder) {
      conflicts.push({
        reason: 'shared-member',
        member: nameOf(id),
        kind: kindOf(id) as LibraryMemberKind,
        holder: holder.name,
        holderRef: keyOf(holder),
      })
    }
  }

  return {
    state: 'candidate',
    candidate: {
      commit,
      checkedAt,
      added: added.sort(),
      changed: [...new Set(changed)].sort(),
      removed: removed.sort(),
      dependencies: { arrive: arrive.sort(), leave: leave.sort() },
      programs: { gained: gained.sort(), changed: programsChanged.map(([server]) => server).sort() },
      conflicts,
    },
  }
}

/** The look as a service: one at a time, now or on the clock. */
export class LibraryWatch {
  readonly #host: WatchHost
  readonly #clock: WatchClock
  #running: Promise<LookOutcome> | undefined
  #timer: { cancel(): void } | undefined
  #started = false
  /** When the last look that reached a catalogue finished; held in memory. */
  #checkedAt: string | undefined

  constructor(host: WatchHost, clock: WatchClock) {
    this.#host = host
    this.#clock = clock
  }

  get checkedAt(): string | undefined {
    return this.#checkedAt
  }

  set checkedAt(value: string | undefined) {
    this.#checkedAt = value
  }

  /** The first look comes after boot, the next ones every 24 h from the last. */
  start(): void {
    if (this.#started) return
    this.#started = true
    this.#schedule(FIRST_LOOK_DELAY_MS)
  }

  stop(): void {
    this.#started = false
    this.#timer?.cancel()
    this.#timer = undefined
  }

  #schedule(ms: number): void {
    this.#timer?.cancel()
    this.#timer = this.#clock.setTimer(() => {
      this.#timer = undefined
      void this.look().then(
        () => undefined,
        (error: unknown) => this.#host.log(`library: the look failed — ${(error as Error).message}`),
      ).finally(() => {
        if (this.#started) this.#schedule(LOOK_INTERVAL_MS)
      })
    }, ms)
  }

  /** A look now: a request made while one runs gets that one's result. `only` limits it to one catalogue. */
  look(only?: string): Promise<LookOutcome> {
    if (this.#running) return this.#running
    const made = this.#look(only).finally(() => {
      if (this.#running === made) this.#running = undefined
    })
    this.#running = made
    return made
  }

  /**
   * The import's candidate at `commit` as the disk and the store stand NOW, for the
   * gesture that applies it (AD-maj-3: the conflicts are re-checked at that moment).
   * `undefined` when the update changes nothing any more or the component is gone.
   */
  async recheck(entry: LibraryImport, commit: string): Promise<LibraryCandidate | undefined> {
    const host = this.#host
    const catalogue = (await host.store.catalogues()).find((declared) => declared.id === entry.catalogue)
    if (!catalogue) return undefined
    const snapshot = await host.store.read()
    const current = snapshot.imports.find((other) => keyOf(other) === keyOf(entry)) ?? entry
    const others = snapshot.imports.filter((other) => keyOf(other) !== keyOf(entry))
    const stamp = new Date(this.#clock.now()).toISOString()
    const verdict = await examine(host, host.world(snapshot), catalogue, current, commit, others, stamp)
    return verdict.state === 'candidate' ? verdict.candidate : undefined
  }

  async #look(only: string | undefined): Promise<LookOutcome> {
    const host = this.#host
    const answered: string[] = []
    const unreachable: { catalogue: string; reason: string }[] = []
    const stamp = new Date(this.#clock.now()).toISOString()
    for (const catalogue of await host.store.catalogues()) {
      if (only !== undefined && catalogue.id !== only) continue
      const fetched = await host.fetch(catalogue)
      if ('failure' in fetched) {
        unreachable.push({ catalogue: catalogue.id, reason: fetched.failure })
        continue
      }
      answered.push(catalogue.id)
      try {
        await this.#lookAt(catalogue, fetched.commit, stamp)
      } catch (error) {
        host.log(`library: ${catalogue.id} could not be compared — ${(error as Error).message}`)
      }
    }
    if (answered.length > 0) this.#checkedAt = stamp
    const outcome: LookOutcome = { checkedAt: this.#checkedAt, answered, unreachable }
    if (host.afterLook) {
      try {
        await host.afterLook(outcome)
      } catch (error) {
        host.log(`library: after the look — ${(error as Error).message}`)
      }
    }
    return outcome
  }

  async #lookAt(catalogue: LibraryCatalogue, commit: string, stamp: string): Promise<void> {
    const host = this.#host
    const snapshot = await host.store.read()
    const world = host.world(snapshot)
    const verdicts = new Map<string, Verdict>()
    for (const entry of snapshot.imports) {
      if (entry.catalogue !== catalogue.id) continue
      const others = snapshot.imports.filter((other) => keyOf(other) !== keyOf(entry))
      verdicts.set(keyOf(entry), await examine(host, world, catalogue, entry, commit, others, stamp))
    }
    await host.store.update((current) => {
      const candidates = { ...current.candidates }
      const imports = current.imports.map((entry) => {
        const verdict = verdicts.get(keyOf(entry))
        if (!verdict || entry.catalogue !== catalogue.id) return entry
        const before = snapshot.imports.find((seen) => keyOf(seen) === keyOf(entry))
        // Applied or removed while the look compared: what it found is not about this import any more.
        if (!before || before.commit !== entry.commit) return entry
        if (verdict.state === 'unreadable') return entry
        const base = { ...entry, checkedAt: stamp }
        if (verdict.state === 'missing') {
          delete candidates[keyOf(entry)]
          return { ...base, upstream: 'missing' as const }
        }
        if (verdict.state === 'same') {
          delete candidates[keyOf(entry)]
          // B-46: files equal the head, no pin yet: the head is the pin.
          return { ...base, upstream: 'present' as const, ...(entry.commit === '' ? { commit: verdict.commit } : {}) }
        }
        candidates[keyOf(entry)] = verdict.candidate
        return { ...base, upstream: 'present' as const }
      })
      return { store: { ...current, imports, candidates }, result: undefined }
    })
  }
}
