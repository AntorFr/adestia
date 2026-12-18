import { request as httpRequest } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterEach, describe, expect, it } from 'vitest'
import type { TurnEvent, TurnRequest } from '@antorfr/adestia-drivers'

import { buildApp } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import { TurnDesk, type TurnOutcome } from '../src/turns.js'
import { RESULT, ScriptedDriver, driverWith } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

const STOPPED: TurnEvent = { type: 'result', sessionId: 's1', stopped: true }

/** Plays one turn at a desk; returns what the job logged and what finish got. */
async function play(events: (request: TurnRequest) => AsyncIterable<TurnEvent>) {
  const desk = new TurnDesk(driverWith({ runTurn: events }), {
    tryAcquire: () => true,
    release: () => {},
  })
  const finished: TurnOutcome[] = []
  const admission = desk.admit('u/c:1')
  if (admission.mode !== 'run') throw new Error('expected a run')
  const job = admission.start({
    request: { prompt: 'p', cwd: '.' },
    finish: async (outcome) => void finished.push(outcome),
  })
  const live: TurnEvent[] = []
  job.subscribe({ event: (event: TurnEvent) => void live.push(event), end: () => {} })
  await job.done
  return { job, live, finished }
}

const errors = (events: readonly TurnEvent[]) => events.filter((event) => event.type === 'error')

describe('an engine error after its own stop', () => {
  it('ignores a throw that follows a stopped result', async () => {
    const { job, finished } = await play(async function* () {
      yield { type: 'text-delta', text: 'a' }
      yield STOPPED
      throw new Error('Claude Code returned an error result')
    })
    expect(errors(job.log)).toEqual([])
    expect(finished[0]).toMatchObject({ stopped: true })
    expect(finished[0]?.failure).toBeUndefined()
  })

  it('ignores an error event that follows a stopped result', async () => {
    const { job, finished } = await play(async function* () {
      yield STOPPED
      yield { type: 'error', message: 'engine complains', fatal: true }
    })
    expect(errors(job.log)).toEqual([])
    expect(finished[0]).toMatchObject({ stopped: true })
    expect(finished[0]?.failure).toBeUndefined()
  })

  it('still reports a throw before any result', async () => {
    const { job, finished } = await play(async function* () {
      yield { type: 'text-delta', text: 'a' }
      throw new Error('boom')
    })
    expect(errors(job.log)).toEqual([{ type: 'error', message: 'boom', fatal: true }])
    expect(finished[0]?.failure).toBe('boom')
  })

  it('still reports an error event before any result', async () => {
    const { job, finished } = await play(async function* () {
      yield { type: 'error', message: 'early', fatal: true }
    })
    expect(errors(job.log)).toHaveLength(1)
    expect(finished[0]?.failure).toBe('early')
  })

  it('still reports a throw after a result that was not a stop', async () => {
    const { job, finished } = await play(async function* () {
      yield RESULT
      throw new Error('late')
    })
    expect(errors(job.log)).toEqual([{ type: 'error', message: 'late', fatal: true }])
    expect(finished[0]).toMatchObject({ stopped: false, failure: 'late' })
  })
})

describe('a turn stream answers before its first event', () => {
  const open = async () => {
    const dataDir = await tmpDir('adestia-open-')
    let release!: () => void
    const hold = new Promise<void>((resolve) => (release = resolve))
    const driver = new ScriptedDriver([{ type: 'text-delta', text: 'hello' }, RESULT], { hold })
    const app = await buildApp({
      config: { ...parseConfig('auth:\n  mode: none\n'), dataDir },
      driver,
      plugins: [],
      pluginProblems: [],
    })
    await app.listen({ port: 0, host: '127.0.0.1' })
    const port = (app.server.address() as AddressInfo).port
    return { app, driver, release, port }
  }

  /** GET/POST over a real socket: status and first chunk, then the rest. */
  const call = (port: number, method: string, path: string, body?: unknown) =>
    new Promise<{ status: number; first: Promise<string>; all: Promise<string> }>((resolve, reject) => {
      const req = httpRequest({ port, host: '127.0.0.1', method, path, headers: { 'content-type': 'application/json' } }, (res) => {
        let text = ''
        let firstSeen!: (chunk: string) => void
        const first = new Promise<string>((r) => (firstSeen = r))
        const all = new Promise<string>((r) => res.on('end', () => r(text)))
        res.setEncoding('utf8')
        res.on('data', (chunk: string) => {
          if (text === '') firstSeen(chunk)
          text += chunk
        })
        resolve({ status: res.statusCode ?? 0, first, all })
      })
      req.on('error', reject)
      req.end(body === undefined ? undefined : JSON.stringify(body))
    })

  it('POST /api/turn opens with a comment frame while the engine is silent', async () => {
    const { app, driver, release, port } = await open()
    const post = await call(port, 'POST', '/api/turn', { prompt: 'a' })
    await driver.running
    expect(post.status).toBe(200)
    expect(await post.first).toBe(': open\n\n')
    release()
    const body = await post.all
    expect(body.startsWith(': open\n\n')).toBe(true)
    expect(body.split(': open').length).toBe(2)
    expect(body).toContain('event: text-delta')
    expect(body).toContain('event: result')
    await app.close()
  })

  it('GET /api/turn/attach opens before the first event, and the replay stays free of the frame', async () => {
    const { app, driver, release, port } = await open()
    const id = (await app.inject({ method: 'POST', url: '/api/conversations' })).json().id
    const post = await call(port, 'POST', '/api/turn', { prompt: 'a', conversationId: id })
    await driver.running
    await post.first
    const attach = await call(port, 'GET', `/api/turn/attach?conversation=${id}`)
    expect(attach.status).toBe(200)
    expect(await attach.first).toBe(': open\n\n')
    release()
    const body = await attach.all
    expect(body.split(': open').length).toBe(2)
    expect(body).toContain('event: result')
    await app.close()
  })

  it('a stopped turn then throwing leaves no error on the wire nor in the thread', async () => {
    const dataDir = await tmpDir('adestia-stop-')
    const driver = new ScriptedDriver([])
    let pulled!: () => void
    const running = new Promise<void>((resolve) => (pulled = resolve))
    driver.runTurn = async function* (request: TurnRequest) {
      pulled()
      await new Promise<void>((resolve) => request.signal?.addEventListener('abort', () => resolve(), { once: true }))
      yield STOPPED
      throw new Error('Claude Code returned an error result')
    }
    const app = await buildApp({
      config: { ...parseConfig('auth:\n  mode: none\n'), dataDir },
      driver,
      plugins: [],
      pluginProblems: [],
    })
    const { id } = (await app.inject({ method: 'POST', url: '/api/conversations' })).json()
    const turn = app.inject({ method: 'POST', url: '/api/turn', payload: { prompt: 'a', conversationId: id } })
    await running
    await app.inject({ method: 'POST', url: '/api/turn/stop', payload: { conversation: id } })
    const response = await turn
    expect(response.body).not.toContain('event: error')
    const conversation = (await app.inject({ url: `/api/conversations/${id}` })).json()
    const last = conversation.messages.at(-1)
    expect(last).toMatchObject({ role: 'agent', stopped: true })
    expect(last.error).toBeUndefined()
    await app.close()
  })
})
