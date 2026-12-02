/**
 * The CLI's input, written from the need alone (AD-outils-1, CHANGELOG v0.101.0).
 *
 * The need: every answer the SDK owes the CLI (an in-process tool's, a
 * permission's) travels on the CLI's input. That input must therefore stay open
 * while the CLI still has background work that can call tools, and close once
 * there is none, or once the user has stopped the turn and a result is in.
 *
 * The SDK here is a fake that behaves as the real one does with the part of
 * the contract that matters: it reads the `prompt` it was handed to its end,
 * and the end of that stream is "the CLI's stdin is closed". No CLI, no
 * account, no network.
 */

import { describe, expect, it } from 'vitest'

import { ClaudeCodeDriver } from '../src/claude-code/driver.js'
import type { TurnEvent } from '../src/contract.js'
import type { QueryFn, RawMessage } from '../src/claude-code/sdk-types.js'

const SESSION = 'sess-need'

const result = (subtype = 'success'): RawMessage =>
  ({ type: 'result', subtype, session_id: SESSION, usage: {} }) as RawMessage

const tasks = (...list: { id: string; ambient?: boolean }[]): RawMessage =>
  ({
    type: 'system',
    subtype: 'background_tasks_changed',
    session_id: SESSION,
    tasks: list.map((task) => ({
      task_id: task.id,
      task_type: 'local_agent',
      ...(task.ambient === undefined ? {} : { ambient: task.ambient }),
    })),
  }) as RawMessage

/** A CLI the test plays by hand, and the stdin the SDK would close for it. */
function fakeCli() {
  const outbox: RawMessage[] = []
  let wake: (() => void) | undefined
  let ended = false
  let closedNow = false
  let signalClosed!: () => void
  const closed = new Promise<void>((resolve) => {
    signalClosed = resolve
  })
  let interrupts = 0

  const query: QueryFn = (params) => {
    // What the real SDK does with a streamed prompt: forward it to the CLI's
    // stdin, and close that stdin when the stream is over.
    void (async () => {
      for await (const message of params.prompt) void message
      closedNow = true
      signalClosed()
    })()
    return {
      async *[Symbol.asyncIterator]() {
        for (;;) {
          const next = outbox.shift()
          if (next) {
            yield next
            continue
          }
          if (ended) return
          await new Promise<void>((resolve) => {
            wake = resolve
          })
        }
      },
      interrupt() {
        interrupts += 1
        return Promise.resolve(undefined)
      },
    }
  }

  return {
    query,
    closed,
    isClosed: () => closedNow,
    interrupts: () => interrupts,
    say(...messages: RawMessage[]) {
      outbox.push(...messages)
      wake?.()
    },
    exit() {
      ended = true
      wake?.()
    },
  }
}

/** Pulls the driver's events one at a time, as the desk does. */
function startTurn(cli: ReturnType<typeof fakeCli>, signal?: AbortSignal) {
  const driver = new ClaudeCodeDriver({ query: cli.query, baseEnv: {} })
  const events = driver.runTurn({ prompt: 'go', cwd: '/tmp', ...(signal ? { signal } : {}) })
  const iterator = events[Symbol.asyncIterator]()
  return {
    /** Reads until the next `result` event; resolves with it. */
    async untilResult(): Promise<TurnEvent> {
      for (;;) {
        const step = await iterator.next()
        if (step.done) throw new Error('the turn ended without a result')
        if (step.value.type === 'result') return step.value
      }
    },
    async untilEnd(): Promise<void> {
      for (;;) if ((await iterator.next()).done) return
    },
  }
}

/** Gives the fake SDK every chance to close the input, to show it did not. */
async function settle(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await new Promise<void>((resolve) => setTimeout(resolve, 0))
}

describe('the CLI input of a Claude turn', () => {
  it('stays open after a result while a background task is live, and closes at the next result', async () => {
    const cli = fakeCli()
    const turn = startTurn(cli)

    cli.say(tasks({ id: 'agent-1' }), result())
    await turn.untilResult()
    await settle()
    expect(cli.isClosed()).toBe(false)

    // The task ends, the main agent is woken and answers: a second result.
    cli.say(tasks(), result())
    await turn.untilResult()
    await cli.closed
    expect(cli.isClosed()).toBe(true)
  })

  it('stays open through several results while the task lives on', async () => {
    const cli = fakeCli()
    const turn = startTurn(cli)

    cli.say(tasks({ id: 'a' }), result())
    await turn.untilResult()
    cli.say(result())
    await turn.untilResult()
    await settle()
    expect(cli.isClosed()).toBe(false)

    cli.say(tasks(), result())
    await turn.untilResult()
    await cli.closed
  })

  it('reads the last report of live tasks as the truth, not as a change to add up', async () => {
    const cli = fakeCli()
    const turn = startTurn(cli)

    // Two tasks, then one report saying only one is left, then none.
    cli.say(tasks({ id: 'a' }, { id: 'b' }), tasks({ id: 'b' }), result())
    await turn.untilResult()
    await settle()
    expect(cli.isClosed()).toBe(false)

    cli.say(tasks(), result())
    await turn.untilResult()
    await cli.closed
  })

  it('closes at the first result when no background task was ever reported', async () => {
    const cli = fakeCli()
    const turn = startTurn(cli)

    cli.say({ type: 'system', subtype: 'init', session_id: SESSION } as RawMessage, result())
    await turn.untilResult()
    await cli.closed
    expect(cli.isClosed()).toBe(true)
  })

  it('is not held by an ambient task', async () => {
    const cli = fakeCli()
    const turn = startTurn(cli)

    cli.say(tasks({ id: 'watcher', ambient: true }), result())
    await turn.untilResult()
    await cli.closed
    expect(cli.isClosed()).toBe(true)
  })

  it('is held by real work even when an ambient task lives beside it', async () => {
    const cli = fakeCli()
    const turn = startTurn(cli)

    cli.say(tasks({ id: 'watcher', ambient: true }, { id: 'work', ambient: false }), result())
    await turn.untilResult()
    await settle()
    expect(cli.isClosed()).toBe(false)

    cli.say(tasks({ id: 'watcher', ambient: true }), result())
    await turn.untilResult()
    await cli.closed
  })

  it('closes at the first result after a stop, background task or not', async () => {
    const cli = fakeCli()
    const stop = new AbortController()
    const turn = startTurn(cli, stop.signal)

    cli.say(tasks({ id: 'agent-1' }), result())
    await turn.untilResult()
    await settle()
    expect(cli.isClosed()).toBe(false)

    // The user stops a turn that is waiting on its background work: nothing
    // promises another result, so the input ends at once.
    stop.abort()
    await cli.closed
    expect(cli.interrupts()).toBe(1)
  })

  it('holds a stop that comes before any result until that result, then closes', async () => {
    const cli = fakeCli()
    const stop = new AbortController()
    const turn = startTurn(cli, stop.signal)

    // The turn is running once it has read the task report.
    const finished = turn.untilResult()
    cli.say(tasks({ id: 'agent-1' }))
    await settle()
    stop.abort()
    expect(cli.interrupts()).toBe(1)
    await settle()
    expect(cli.isClosed()).toBe(false)

    // The interrupt's own result, with a task still reported live.
    cli.say(result('error_during_execution'))
    const last = await finished
    expect(last).toMatchObject({ type: 'result', stopped: true })
    await cli.closed
  })

  it('closes when the CLI is gone without a result', async () => {
    const cli = fakeCli()
    const turn = startTurn(cli)

    cli.say(tasks({ id: 'agent-1' }))
    cli.exit()
    await turn.untilEnd()
    await cli.closed
    expect(cli.isClosed()).toBe(true)
  })
})
