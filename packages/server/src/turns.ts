/**
 * The turn desk — the server owns its turns.
 *
 * Before this file, a turn LIVED inside its HTTP request: the driver loop ran
 * in the route handler, so a closed tab, a refresh or a phone putting its
 * browser to sleep tore down the one consumer and with it every message the
 * front end was still holding. The front's queue of messages typed during a
 * turn was RAM in a tab — one reload and they had never existed.
 *
 * Here a turn is a JOB the desk runs detached from any request. An SSE
 * response is merely a SUBSCRIBER: it can drop and come back (`/api/turn/attach`)
 * and the turn neither notices nor cares. The job keeps a replayable event
 * log, so re-attaching rebuilds exactly the state the first subscriber saw —
 * same events, same reducer, no second protocol.
 *
 * Messages posted while a conversation's turn is running are QUEUED here, not
 * in the browser, and each one is persisted to the conversation the moment it is
 * accepted. When the running turn settles the queue leaves as ONE merged turn
 * — texts joined as paragraphs — which is the predecessor's contract
 * (agent-gw's `flushQueue`), now owned by the side that survives a reload.
 *
 * What this deliberately does NOT do: re-dispatch a queue across a server
 * restart. The queued texts are already in the conversation (nothing is lost, the
 * reader sees them), but firing prompts found on disk at boot would have an
 * instance rebooted a week later executing stale instructions unprompted.
 */

import { randomUUID } from 'node:crypto'
import type { Driver, TurnEvent, TurnRequest } from '@antorfr/adestia-drivers'
import type { StoredSignature } from '@antorfr/adestia-schemas'

/** The slice of the app's concurrency limiter the desk needs. */
interface TurnSlotLimiter {
  tryAcquire(): boolean
  release(): void
}

/**
 * One stretch of a turn: the tools it called, then what it said about them.
 *
 * A turn is not one answer — the agent speaks, works again, speaks again —
 * and the transcript keeps those apart, because the browser draws them apart.
 * The cut is the same rule the shell's reducer applies (`web/chat/stream.ts`,
 * `TurnPart`): a tool called after the agent has spoken opens the next part.
 *
 * Written twice on purpose, the way `TurnEvent` is: the web package carries
 * no server dependency, and a browser bundle must not reach in here. What
 * keeps the two honest is the pair of tests that feed the same interleaving
 * to each side and expect the same cut.
 */
interface TurnPart {
  readonly tools: readonly { name: string; target?: string; ok?: boolean }[]
  readonly text: string
  /** Signatures its tools asked for — see `signatures` on the desk. */
  readonly signatures?: readonly StoredSignature[]
}

/** Everything a settled turn learned, for whoever persists it. */
export interface TurnOutcome {
  /** The job that ran it — what a message queued behind it names (`after`). */
  readonly turn?: string
  /** Set by the chat route after comparing Claude sessions. */
  readonly contextLost?: boolean
  /** In order. Empty when the turn produced nothing at all. */
  readonly parts: readonly TurnPart[]
  readonly stopped: boolean
  readonly failure?: string | undefined
  readonly usage?: { contextTokens?: number; outputTokens?: number } | undefined
  readonly sessionId?: string | undefined
}

/**
 * One turn to run: the driver request, and what to do once it is over.
 *
 * `finish` is the ROUTE's closure — the desk runs turns, it does not know
 * about conversation stores. Persistence failing must never kill the chain,
 * so the desk swallows a finish that throws; saying it loudly is the
 * closure's own job.
 */
export interface TurnSpec {
  readonly request: TurnRequest
  /** Chat only: recover a missing Claude session once, before any work. */
  readonly recoverSession?: boolean
  readonly finish: (outcome: TurnOutcome) => Promise<void>
  /**
   * Where the engine session this turn resumes is kept, when a store keeps
   * one — the route's closure, like `finish`.
   *
   * Asked at DISPATCH, and only when the request names no session itself. By
   * then every earlier turn of the chain has run its `finish`, so the store
   * holds the session the last turn left — which the caller of a message
   * cannot promise, and on a real instance did not: a phone slept through a
   * conversation's first turn, woke to a dead stream, and posted the next message
   * with no session at all. The engine opened a fresh one, its id replaced
   * the conversation's own, and the conversation forgot its first turn for good.
   */
  readonly session?: () => Promise<string | undefined>
  /**
   * The write that files this turn's question, when it is still under way.
   *
   * A held message is queued before it is filed (see the route), so the
   * merged turn it rides waits for it: an answer filed before its question
   * would read back above it. A failed write does not hold the turn.
   */
  readonly filed?: Promise<unknown>
}

interface Subscriber {
  event(event: TurnEvent): void
  end(): void
}

/** Thrown by `admit` when the global cap refuses a fresh turn. */
export class TurnCapacityError extends Error {
  constructor() {
    super('too many turns running')
  }
}

/**
 * A running turn, observable and re-observable.
 *
 * The log is COALESCED — consecutive text deltas merge into one event — so a
 * long answer replays as a handful of frames rather than thousands, and the
 * front's reducer rebuilds the identical state either way.
 */
export class TurnJob {
  readonly id = randomUUID()
  readonly #log: TurnEvent[] = []
  readonly #subscribers = new Set<Subscriber>()
  /**
   * How "stop" reaches the engine.
   *
   * It lives on the JOB, which exists from the moment the desk admits the
   * turn — before the driver is asked for anything. So a stop can never
   * arrive too early to be heard, and it addresses THIS turn rather than an
   * engine session id nobody holds yet.
   */
  readonly #stopper = new AbortController()
  #ended = false
  #pendingAsk: string | undefined
  #settle: () => void = () => {}
  /** Resolves when the job is over — what a response handler awaits. */
  readonly done = new Promise<void>((resolve) => {
    this.#settle = resolve
  })

  get ended(): boolean {
    return this.#ended
  }

  /** Carried into the driver's request; aborted by `stop`. */
  get signal(): AbortSignal {
    return this.#stopper.signal
  }

  /**
   * Somebody pressed stop.
   *
   * What it does NOT do: touch the chain's backlog. A message queued behind
   * this turn is already IN the conversation — persisted the moment it was accepted
   * — so dropping it would leave a question in the conversation that nothing
   * will ever answer. Stopping means "stop what you are doing"; the message
   * waiting behind it is the next instruction, and it runs. Whoever wants
   * that one stopped too presses stop again.
   */
  stop(): void {
    this.#stopper.abort()
  }

  /**
   * Whether the engine sits blocked on a person right now.
   *
   * Tracked by the LATEST event, not by the ask desk: an answer arrives as a
   * `scrubAsk`, but a timeout arrives as nothing at all — the driver just
   * auto-denies and resumes — so any event after the question is the proof
   * the turn moved on.
   */
  get waiting(): boolean {
    return this.#pendingAsk !== undefined && !this.#ended
  }

  /** The replayable past of this turn. Read it BEFORE subscribing — same tick
      — and nothing can slip between the snapshot and the live tail. */
  get log(): readonly TurnEvent[] {
    return this.#log
  }

  subscribe(subscriber: Subscriber): () => void {
    if (this.#ended) {
      subscriber.end()
      return () => {}
    }
    this.#subscribers.add(subscriber)
    return () => this.#subscribers.delete(subscriber)
  }

  emit(event: TurnEvent): void {
    this.#pendingAsk = event.type === 'permission-request' ? event.id : undefined
    const last = this.#log.at(-1)
    if (event.type === 'text-delta' && last?.type === 'text-delta') {
      this.#log[this.#log.length - 1] = { type: 'text-delta', text: last.text + event.text }
    } else {
      this.#log.push(event)
    }
    for (const subscriber of [...this.#subscribers]) subscriber.event(event)
  }

  /**
   * Removes an answered question from the replay.
   *
   * The answer travels through the ask desk, never through the event stream,
   * so without this a re-attach would replay a question that nothing can
   * resolve any more and strand the composer behind it.
   */
  scrubAsk(id: string): boolean {
    const index = this.#log.findIndex(
      (event) => event.type === 'permission-request' && event.id === id,
    )
    if (index === -1) return false
    this.#log.splice(index, 1)
    if (this.#pendingAsk === id) this.#pendingAsk = undefined
    return true
  }

  end(): void {
    if (this.#ended) return
    this.#ended = true
    for (const subscriber of [...this.#subscribers]) subscriber.end()
    this.#subscribers.clear()
    this.#settle()
  }
}

/** A running conversation chain: its current job, and what waits behind it. */
interface Chain {
  job: TurnJob
  readonly queue: TurnSpec[]
}

type Admission =
  | {
      readonly mode: 'run'
      start(spec: TurnSpec): TurnJob
      /** Gives the reserved slot back — for a caller whose own step failed. */
      abort(): void
    }
  | {
      readonly mode: 'queued'
      /** The running turn this one waits behind — its answer comes first. */
      readonly behind: string
      /** Call it in the tick `admit` answered: the chain may close at any await. */
      enqueue(spec: TurnSpec): void
      /** Takes back a spec not dispatched yet. False: too late, it runs. */
      withdraw(spec: TurnSpec): boolean
    }

export class TurnDesk {
  readonly #chains = new Map<string, Chain>()
  readonly #loose = new Set<TurnJob>()

  constructor(
    private readonly driver: Pick<Driver, 'runTurn'>,
    private readonly limiter: TurnSlotLimiter,
    /**
     * The instance's own preamble, applied to every dispatched prompt.
     *
     * Here rather than at the three routes that build turns, because the desk
     * is where all three meet: a chat message, a scheduled note and a
     * delegated task are equally entitled to know what shell they are running
     * in, and the last two are the ones where a guess is never contradicted by
     * anybody. Injected rather than known, so the desk keeps running turns and
     * stays ignorant of prose.
     */
    private readonly introduce?: (prompt: string) => string,
    /**
     * Whether a ceremony link is one the operator trusts to draw as a card —
     * `signatures.origins`. Absent, none is: the default draws nothing new.
     */
    private readonly signs: (url: string) => boolean = () => false,
  ) {}

  /** The running turn for a key, when there is one to re-attach to. */
  activeFor(key: string): TurnJob | undefined {
    return this.#chains.get(key)?.job
  }

  /**
   * Every running chain, for status surfaces: key → running or waiting on a
   * person. Loose jobs are not listed — a job without a key has no address a
   * status dot could point at.
   */
  active(): readonly { readonly key: string; readonly state: 'running' | 'waiting' }[] {
    return [...this.#chains].map(([key, chain]) => ({
      key,
      state: chain.job.waiting ? ('waiting' as const) : ('running' as const),
    }))
  }

  /**
   * Decides what a new turn becomes, and reserves what that costs.
   *
   * A key with a running chain queues — no slot needed, the chain already
   * holds one and will spend it on the merged dispatch. Anything else takes a
   * slot now or is refused now: the global cap keeps its meaning, a refusal
   * stays information, and only a conversation's OWN backlog ever waits.
   *
   * The chain is registered HERE, synchronously — not at `start`. The route
   * awaits a store write between the two, and a message POSTed inside that
   * window must find the chain and queue, not race the turn it is meant to
   * follow. A spec queued before `start` is simply the first backlog the
   * chain drains.
   */
  admit(key?: string): Admission {
    if (key) {
      const chain = this.#chains.get(key)
      if (chain) {
        return {
          mode: 'queued',
          behind: chain.job.id,
          enqueue: (spec) => chain.queue.push(spec),
          withdraw: (spec) => {
            const index = chain.queue.indexOf(spec)
            if (index < 0) return false
            chain.queue.splice(index, 1)
            return true
          },
        }
      }
    }
    if (!this.limiter.tryAcquire()) throw new TurnCapacityError()

    const job = new TurnJob()
    if (key) this.#chains.set(key, { job, queue: [] })
    else this.#loose.add(job)

    return {
      mode: 'run',
      abort: () => {
        const chain = key ? this.#chains.get(key) : undefined
        if (chain && chain.queue.length > 0) {
          // The aborted turn dies; its backlog does not. Whoever queued in
          // the admission window was answered "held" and is owed a run — the
          // reserved slot carries over to it (#drive releases it at the end).
          const batch = chain.queue.splice(0)
          const next = new TurnJob()
          chain.job = next
          job.end()
          void this.#drive(key, next, mergeSpecs(batch, undefined))
          return
        }
        this.limiter.release()
        if (key) this.#chains.delete(key)
        else this.#loose.delete(job)
        job.end()
      },
      start: (spec) => {
        void this.#drive(key, job, spec)
        return job
      },
    }
  }

  /**
   * Stops the turn a conversation is running. False means there was none —
   * which is an answer, not a failure: a turn that settled between the press
   * and the request is a turn that stopped.
   */
  stop(key: string): boolean {
    const chain = this.#chains.get(key)
    if (!chain) return false
    chain.job.stop()
    return true
  }

  /** Scrubs an answered question from whatever job still replays it. */
  scrubAsk(id: string): void {
    for (const chain of this.#chains.values()) chain.job.scrubAsk(id)
    for (const job of this.#loose) job.scrubAsk(id)
  }

  /**
   * Runs the chain to exhaustion under its ONE slot.
   *
   * The order inside the loop is the adoption guarantee: the next job is
   * installed as the chain's active one BEFORE the previous announces its
   * end, so a subscriber that hears "over" and asks `activeFor` right away
   * finds the follow-up rather than a gap.
   */
  async #drive(key: string | undefined, job: TurnJob, spec: TurnSpec): Promise<void> {
    let current: { job: TurnJob; spec: TurnSpec } | undefined = { job, spec }
    try {
      while (current) {
        await current.spec.filed?.catch(() => undefined)
        const spec = await resumed(current.spec)
        const outcome = await this.#turn(current.job, spec)
        // Persistence must not kill the chain; the closure reports its own
        // failures. The turn's events already reached every subscriber.
        await spec.finish(outcome).catch(() => undefined)

        const chain = key ? this.#chains.get(key) : undefined
        let next: { job: TurnJob; spec: TurnSpec } | undefined
        if (chain && chain.queue.length > 0) {
          const batch = chain.queue.splice(0)
          next = {
            job: new TurnJob(),
            spec: mergeSpecs(batch, outcome.sessionId ?? spec.request.sessionId),
          }
          chain.job = next.job
        } else if (key) {
          this.#chains.delete(key)
        } else {
          this.#loose.delete(current.job)
        }

        current.job.end()
        current = next
      }
    } finally {
      this.limiter.release()
    }
  }

  /**
   * The request as the ENGINE sees it — never as the conversation stores it.
   *
   * The preamble is fuel, not transcript: `spec.request` is left untouched, so
   * a merge, a re-attach and a reload all still replay what the person
   * actually typed. Framing at dispatch is also what keeps a queued batch from
   * collecting one preamble per message it merged.
   *
   * The job's stop signal rides along for the same reason: what the conversation
   * stores is a message, what the engine gets is a message it can be told to
   * abandon.
   */
  #dispatched(request: TurnRequest, signal: AbortSignal): TurnRequest {
    const addressed = { ...request, signal }
    if (!this.introduce) return addressed
    return { ...addressed, prompt: this.introduce(request.prompt) }
  }

  /** A rejected resume did no work: retry only that observed refusal, once. */
  async *#events(spec: TurnSpec, signal: AbortSignal): AsyncIterable<TurnEvent> {
    const request = this.#dispatched(spec.request, signal)
    let worked = false
    const missing = (message: string) =>
      spec.recoverSession && request.sessionId !== undefined && !worked && !signal.aborted &&
      message.includes(`No conversation found with session ID: ${request.sessionId}`)
    let retry = false
    let result: TurnEvent | undefined
    try {
      for await (const event of this.driver.runTurn(request)) {
        if (event.type === 'error' && missing(event.message)) {
          retry = true
          break
        }
        // Claude can yield a terminal error result, then throw while draining.
        // Hold that result until the resume has actually finished.
        if (event.type === 'result' && spec.recoverSession && request.sessionId && !worked) {
          result = event
          continue
        }
        if (event.type === 'text-delta' || event.type === 'tool-use' ||
            event.type === 'signature-request' || event.type === 'permission-request' ||
            event.type === 'result' || event.type === 'error') worked = true
        yield event
      }
    } catch (error) {
      if (!missing((error as Error).message)) {
        if (result) yield result
        throw error
      }
      retry = true
    }
    if (retry) {
      const { sessionId: _sessionId, ...fresh } = request
      yield* this.driver.runTurn(fresh)
    } else if (result) {
      yield result
    }
  }

  /** One driver turn, accumulated the way the route used to accumulate it. */
  async #turn(job: TurnJob, spec: TurnSpec): Promise<TurnOutcome> {
    const parts: {
      tools: { name: string; target?: string; ok?: boolean }[]
      text: string
      signatures?: StoredSignature[]
    }[] = []
    /**
     * Calls awaiting their result, by driver id — the rows themselves, so
     * marking one needs no search. Names alone mismarked overlapping calls of
     * the same tool; a driver without ids still falls back to that search.
     */
    const pending = new Map<string, { name: string; target?: string; ok?: boolean }>()
    let stopped = false
    let failure: string | undefined
    let usage: TurnOutcome['usage']
    let sessionId: string | undefined

    /** The part being written — opened on demand, since a turn starts empty. */
    const current = () => {
      if (parts.length === 0) parts.push({ tools: [], text: '' })
      return parts[parts.length - 1]!
    }

    try {
      for await (const event of this.#events(spec, job.signal)) {
        // An engine that has already reported its stop may still complain
        // while it drains: that is the stop's echo, not a failed turn.
        if (event.type === 'error' && stopped) continue
        if (event.type === 'signature-request') {
          // Dropped before the browser sees it, not hidden after: an origin
          // the operator did not name is a link in a tool result, nothing
          // more, and the agent's own prose still carries it.
          if (!this.signs(event.url)) continue
          const { type: _type, ...signature } = event
          const part = current()
          part.signatures = [...(part.signatures ?? []), signature]
        }
        job.emit(event)
        if (event.type === 'text-delta') current().text += event.text
        else if (event.type === 'tool-use') {
          const call = { name: event.name, ...(event.target ? { target: event.target } : {}) }
          if (event.id !== undefined) pending.set(event.id, call)
          // Back to work after having spoken: that is the next message.
          const last = parts[parts.length - 1]
          if (last && last.text === '') last.tools.push(call)
          else parts.push({ tools: [call], text: '' })
        } else if (event.type === 'tool-result') {
          const id = event.id
          const known = id === undefined ? undefined : pending.get(id)
          if (known && id !== undefined) {
            known.ok = event.ok
            pending.delete(id)
          } else {
            // No id from this driver: searched back THROUGH the parts, since a
            // slow call can still be running when the agent has already opened
            // the next one.
            for (let index = parts.length - 1; index >= 0; index -= 1) {
              const match = parts[index]!.tools.findLast(
                (tool) => tool.name === event.name && tool.ok === undefined,
              )
              if (match) {
                match.ok = event.ok
                break
              }
            }
          }
        } else if (event.type === 'error') failure = event.message
        else if (event.type === 'result') {
          stopped = event.stopped
          sessionId = event.sessionId
          usage = {
            ...(event.usage?.contextTokens !== undefined
              ? { contextTokens: event.usage.contextTokens }
              : {}),
            ...(event.usage?.outputTokens !== undefined
              ? { outputTokens: event.usage.outputTokens }
              : {}),
          }
        }
      }
    } catch (error) {
      // Thrown after a stopped result: the same echo, neither emitted nor kept.
      if (!stopped) {
        failure = (error as Error).message
        job.emit({ type: 'error', message: failure, fatal: true })
      }
    }

    return {
      turn: job.id,
      parts,
      stopped,
      ...(failure !== undefined ? { failure } : {}),
      ...(usage !== undefined ? { usage } : {}),
      ...(sessionId !== undefined ? { sessionId } : {}),
    }
  }
}

/**
 * The combinatorial flush, exactly the predecessor's: texts join as
 * paragraphs into ONE turn rather than replaying one CLI round-trip per
 * message. The session chains from the turn that just settled — the queued
 * requests were posted before that session id existed.
 */
function mergeSpecs(batch: readonly TurnSpec[], sessionId: string | undefined): TurnSpec {
  const last = batch.at(-1)!
  if (batch.length === 1) {
    return {
      ...last,
      request: { ...last.request, ...(sessionId ? { sessionId } : {}) },
    }
  }
  return {
    request: {
      ...last.request,
      prompt: batch
        .map((spec) => spec.request.prompt)
        .filter((prompt) => prompt !== '')
        .join('\n\n'),
      ...(sessionId ? { sessionId } : {}),
    },
    finish: last.finish,
    ...(last.recoverSession ? { recoverSession: true } : {}),
    ...(last.session ? { session: last.session } : {}),
    filed: Promise.all(batch.map((spec) => (spec.filed ? spec.filed.catch(() => undefined) : Promise.resolve(undefined)))),
  }
}

/**
 * The spec with the session it resumes, read from its store when the request
 * names none.
 *
 * A resolver that throws yields no session rather than a failed turn: the
 * message is already in the conversation, and refusing to run it would lose the
 * answer on top of the memory.
 */
async function resumed(spec: TurnSpec): Promise<TurnSpec> {
  if (spec.request.sessionId !== undefined || !spec.session) return spec
  const sessionId = await spec.session().catch(() => undefined)
  return sessionId ? { ...spec, request: { ...spec.request, sessionId } } : spec
}
