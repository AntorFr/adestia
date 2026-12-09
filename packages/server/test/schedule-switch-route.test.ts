/**
 * POST /api/schedule/notes/:id/enabled — the core route that flips a planif
 * note's `enabled:` line, guarded by the note's revision (sha-256 of its bytes).
 */

import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import Fastify, { type FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Clock, writeState } from '../src/clock.js'
import { registerSchedule } from '../src/routes/schedule.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

let root: string
let dir: string
let app: FastifyInstance

beforeEach(async () => {
  root = await tmpDir('adestia-switch-')
  dir = join(root, 'planif')
  await mkdir(dir, { recursive: true })
  app = Fastify()
  registerSchedule(app, { dir })
  await app.ready()
})

const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const put = (name: string, text: string) => writeFile(join(dir, name), text)
const read = (name: string) => readFile(join(dir, name), 'utf8')
const flip = (id: string, payload: unknown) =>
  app.inject({ method: 'POST', url: `/api/schedule/notes/${id}/enabled`, payload: payload as object })

const LF = '---\ntitle: Daily\nevery: 2h\nenabled: true\nnote: a: b\n---\n\nFais le point.\n\n  trailing  \n'
const CRLF = LF.replace(/\n/g, '\r\n')

describe('flipping a note', () => {
  it('suspends an active note then reactivates it, changing only the enabled line', async () => {
    await put('a.md', LF)
    const off = await flip('a', { enabled: false, revision: sha(LF) })
    expect(off.statusCode).toBe(200)
    const suspended = LF.replace('enabled: true', 'enabled: false')
    expect(await read('a.md')).toBe(suspended)
    expect(off.json()).toEqual({ enabled: false, revision: sha(suspended) })

    const on = await flip('a', { enabled: true, revision: off.json().revision })
    expect(on.statusCode).toBe(200)
    expect(await read('a.md')).toBe(LF)
  })

  it('keeps a CRLF note CRLF, byte for byte but the one line', async () => {
    await put('c.md', CRLF)
    const res = await flip('c', { enabled: false, revision: sha(CRLF) })
    expect(res.statusCode).toBe(200)
    expect(await read('c.md')).toBe(CRLF.replace('enabled: true', 'enabled: false'))
  })

  it('adds the line when the note has none, and leaves a note without it active-readable', async () => {
    const src = '---\ntitle: T\nevery: 2h\n---\n\nBody\n'
    await put('n.md', src)
    const res = await flip('n', { enabled: false, revision: sha(src) })
    expect(res.statusCode).toBe(200)
    const text = await read('n.md')
    expect(text).toContain('enabled: false')
    expect(text.endsWith('---\n\nBody\n')).toBe(true)
    expect(text.replace('enabled: false\n', '')).toBe(src)
  })

  it('answering the state already in place is a 200 and writes nothing', async () => {
    await put('a.md', LF)
    const res = await flip('a', { enabled: true, revision: sha(LF) })
    expect(res.statusCode).toBe(200)
    expect(await read('a.md')).toBe(LF)
  })

  it('leaves no temporary file behind', async () => {
    await put('a.md', LF)
    await flip('a', { enabled: false, revision: sha(LF) })
    expect(await readdir(dir)).toEqual(['a.md'])
  })
})

describe('refusals', () => {
  it('404 for a note that is gone', async () => {
    const res = await flip('missing', { enabled: false, revision: sha('x') })
    expect(res.statusCode).toBe(404)
  })

  it('409 with the current note when it changed since the read, and does not overwrite', async () => {
    await put('a.md', LF)
    const stale = sha(LF)
    const edited = LF.replace('Fais le point.', 'Autre chose.')
    await put('a.md', edited)
    const res = await flip('a', { enabled: false, revision: stale })
    expect(res.statusCode).toBe(409)
    expect(res.json().error).toBe('changed')
    expect(res.json().note).toMatchObject({ id: 'a', enabled: true, revision: sha(edited) })
    expect(await read('a.md')).toBe(edited)
  })

  it('422 for a note without frontmatter, left intact', async () => {
    const src = 'Juste du texte.\n'
    await put('p.md', src)
    const res = await flip('p', { enabled: false, revision: sha(src) })
    expect(res.statusCode).toBe(422)
    expect(await read('p.md')).toBe(src)
  })

  it.each(['done: 2026-01-01', 'expired: 2026-01-01', 'done: true'])('422 for a note closed by %s, left intact', async (line) => {
    const src = `---\ntitle: T\nevery: 2h\n${line}\n---\n\nBody\n`
    await put('d.md', src)
    const res = await flip('d', { enabled: false, revision: sha(src) })
    expect(res.statusCode).toBe(422)
    expect(await read('d.md')).toBe(src)
  })

  it.each(['..', '.', 'a/b', 'a%2Fb', '..%2Fsecret', 'a b'])('400 for the id %s, nothing written', async (id) => {
    await writeFile(join(root, 'secret.md'), LF)
    const res = await app.inject({ method: 'POST', url: `/api/schedule/notes/${id}/enabled`, payload: { enabled: false, revision: sha(LF) } })
    expect([400, 404]).toContain(res.statusCode)
    expect(await readFile(join(root, 'secret.md'), 'utf8')).toBe(LF)
  })

  it.each([
    [{ enabled: 'false', revision: 'x' }],
    [{ enabled: false }],
    [{ revision: 'x' }],
    [{ enabled: false, revision: 3 }],
    [undefined],
  ])('400 for the body %j', async (body) => {
    await put('a.md', LF)
    const res = await flip('a', body)
    expect(res.statusCode).toBe(400)
    expect(await read('a.md')).toBe(LF)
  })
})

describe('what a suspended note does', () => {
  it('the clock does not launch a note the route suspended', async () => {
    const src = '---\nevery: 1h\n---\n\nDo it.\n'
    await put('a.md', src)
    await flip('a', { enabled: false, revision: sha(src) })
    const statePath = join(root, 'data', 'schedule-state.json')
    await mkdir(join(root, 'data'), { recursive: true })
    await writeState(statePath, { lastRun: { a: 0 } })
    const runTurn = vi.fn(async () => undefined)
    await new Clock({ dir, statePath, missionLogDir: join(root, 'm'), runTurn }).tick(61 * 60_000)
    expect(runTurn).not.toHaveBeenCalled()
  })
})
