/**
 * Chat after a stop or a message sent during a turn (P-2 step 4, E-16), seen from the need and
 * proved at the door, without a browser: the routes the chat calls (`POST /api/conversations`,
 * `POST /api/turn`, `GET /api/turn/attach`, `POST /api/turn/stop`, `GET /api/conversations/:id`) on
 * the bench instance (`bench/launch.mjs --engine fake --seed chat-arret-attente`). The scripted
 * engine throws after its stopped result, as the real Claude engine does; the turn of a message
 * starting with `second` is silent for 6 s (QUIET).
 *
 * Expectations come from the need (the three defects and the exit criterion of the fiche), never
 * from the code. Needs `npm run build` first.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type Instance, launch } from './charte-browser.js'
import { patience } from './patience.js'

const JSON_HEADERS = { 'content-type': 'application/json' }
/** The quiet turn says nothing for 6 s; an answer to the attach must come well before. */
const BEFORE_FIRST_WORD_MS = 3_000
const ENGINE_ERROR = 'Claude Code returned an error result'

// A held turn is silent for 6 s, and the suite plays other browsers at the same time.
vi.setConfig({ testTimeout: patience(90_000) })

let instance: Instance
beforeAll(async () => {
  instance = await launch('chat-arret-attente', '', 'en')
}, patience(120_000))
afterAll(async () => {
  await instance?.stop()
})

const api = (path: string, init?: RequestInit) => fetch(`${instance.url}${path}`, init)
const post = (path: string, body: unknown) => api(path, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) })

async function newConversation(): Promise<string> {
  const res = await post('/api/conversations', {})
  return ((await res.json()) as { id: string }).id
}

/** A turn posted and followed in the background; `text` fills as the stream arrives. */
function startTurn(conversationId: string, prompt: string) {
  const abort = new AbortController()
  const turn = { text: '', ended: false, status: 0, abort }
  const answered = (async () => {
    const res = await fetch(`${instance.url}/api/turn`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ prompt, conversationId }), signal: abort.signal })
    turn.status = res.status
    const reader = res.body?.getReader()
    const decoder = new TextDecoder()
    try {
      while (reader) {
        const { done, value } = await reader.read()
        if (done) break
        turn.text += decoder.decode(value)
      }
    } catch {
      // aborted by the test
    }
    turn.ended = true
  })()
  return { turn, answered }
}

async function until(what: string, check: () => boolean | Promise<boolean>, ms = patience(30_000)) {
  const end = Date.now() + ms
  while (!(await check())) {
    if (Date.now() > end) throw new Error(`waited in vain for: ${what}`)
    await new Promise((r) => setTimeout(r, 100))
  }
}

interface Line { role: string; text?: string; stopped?: boolean; error?: unknown; [k: string]: unknown }
const read = async (id: string) => ((await (await api(`/api/conversations/${id}`)).json()) as { messages: Line[] }).messages

const stop = (id: string) => post('/api/turn/stop', { conversation: id })

/** Sends `first`, then a held `second…` message during its answer, and presses Stop. Returns once both turns are filed. */
async function stopWithHeld(first: string, held: string[]) {
  const id = await newConversation()
  const { turn, answered } = startTurn(id, first)
  await until('the first message filed', async () => (await read(id)).length >= 1)
  if (first === 'stop-speaking') await until('the first words', () => turn.text.includes('Je commence'))
  for (const text of held) expect((await post('/api/turn', { prompt: text, conversationId: id })).status).toBe(202)
  expect((await stop(id)).status).toBe(200)
  await answered
  // The held message's turn runs on its own (silent 6 s, then a word); it settles with its answer filed.
  await until('the held message answered', async () => (await read(id)).some((m) => m.role === 'agent' && (m.text ?? '').includes('Voilà')), patience(40_000))
  return { id, live: turn.text, lines: await read(id) }
}

describe('P-2 step 4 — a stop while a message is held (E-16 data)', () => {
  for (const first of ['stop-silent', 'stop-speaking'])
    describe(`stop before ${first === 'stop-silent' ? 'the first word' : 'the end, in the middle of the answer'} (${first})`, () => {
      it('le message en attente reste dans le fil comme un message ordinaire, après la réponse arrêtée', async () => {
        const { lines } = await stopWithHeld(first, ['second message'])
        const users = lines.filter((m) => m.role === 'user').map((m) => m.text)
        expect(users).toEqual([first, 'second message'])
        // order: first message, stopped answer, held message, its answer
        expect(lines.map((m) => m.role)).toEqual(['user', 'agent', 'user', 'agent'])
      })

      it('la réponse arrêtée porte la marque stopped et aucun texte d’erreur du moteur, ni dans le fichier ni dans le flux', async () => {
        const { lines, live } = await stopWithHeld(first, ['second message'])
        const stopped = lines.find((m) => m.role === 'agent')!
        expect(stopped.stopped).toBe(true)
        expect(stopped.error).toBeUndefined()
        expect(JSON.stringify(lines)).not.toContain(ENGINE_ERROR)
        expect(live).not.toContain(ENGINE_ERROR)
        expect(live).not.toContain('event: error')
        expect(live).toContain('"stopped":true')
      })
    })

  it('le mot déjà écrit avant l’arrêt reste dans la réponse arrêtée', async () => {
    const { lines } = await stopWithHeld('stop-speaking', ['second message'])
    expect(lines.find((m) => m.role === 'agent')!.text).toBe('Je commence par regarder les fiches, puis')
  })

  it('plusieurs messages en attente restent tous, et un long aussi', async () => {
    const long = `second ${'très long '.repeat(400)}fin`
    const { lines } = await stopWithHeld('stop-silent', ['second un', 'second deux', long])
    const filed = lines.filter((m) => m.role === 'user').map((m) => m.text ?? '').join('\n')
    expect(filed).toContain('second un')
    expect(filed).toContain('second deux')
    expect(filed).toContain('fin')
    expect(filed.length).toBeGreaterThan(long.length)
    expect(JSON.stringify(lines)).not.toContain(ENGINE_ERROR)
  })

  for (const first of ['stop-silent', 'stop-speaking'])
    it(`un arrêt sans message en attente (${first}) n’écrit pas non plus l’erreur du moteur`, async () => {
      const id = await newConversation()
      const { turn, answered } = startTurn(id, first)
      await until('the first message filed', async () => (await read(id)).length >= 1)
      if (first === 'stop-speaking') await until('words', () => turn.text.includes('Je commence'))
      expect((await stop(id)).status).toBe(200)
      await answered
      await until('the stop filed', async () => (await read(id)).length >= 2)
      const lines = await read(id)
      expect(lines.map((m) => m.role)).toEqual(['user', 'agent'])
      expect(lines[1]!.stopped).toBe(true)
      expect(lines[1]!.error).toBeUndefined()
      expect(turn.text).not.toContain(ENGINE_ERROR)
    })
})

describe('P-2 step 4 — the working indicator needs the stream answered before the first word', () => {
  it('un tour enchaîné (message en attente) : le rattachement est répondu avant son premier mot', async () => {
    const id = await newConversation()
    const { answered } = startTurn(id, 'stop-silent')
    await until('the first message filed', async () => (await read(id)).length >= 1)
    expect((await post('/api/turn', { prompt: 'second message', conversationId: id })).status).toBe(202)
    await stop(id)
    await answered
    const started = Date.now()
    const abort = new AbortController()
    const res = await api(`/api/turn/attach?conversation=${id}`, { signal: abort.signal })
    const waited = Date.now() - started
    abort.abort()
    expect(res.status).toBe(200)
    expect(waited).toBeLessThan(BEFORE_FIRST_WORD_MS)
  })

  it('un tour qui n’a rien émis, rouvert plus tard : le rattachement est répondu avant son premier mot', async () => {
    const id = await newConversation()
    const { turn } = startTurn(id, 'second quiet') // silent for 6 s
    await until('the message filed', async () => (await read(id)).length >= 1)
    await new Promise((r) => setTimeout(r, 1_000)) // the reader is gone: a reopened conversation
    const started = Date.now()
    const abort = new AbortController()
    const res = await api(`/api/turn/attach?conversation=${id}`, { signal: abort.signal })
    const waited = Date.now() - started
    abort.abort()
    turn.abort.abort()
    expect(res.status).toBe(200)
    expect(waited).toBeLessThan(BEFORE_FIRST_WORD_MS)
  })

  it('sans arrêt, un premier tour silencieux répond déjà avant son premier mot', async () => {
    const id = await newConversation()
    const started = Date.now()
    const abort = new AbortController()
    const res = await api('/api/turn', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ prompt: 'second alone', conversationId: id }), signal: abort.signal })
    const waited = Date.now() - started
    abort.abort()
    expect(res.status).toBe(200)
    expect(waited).toBeLessThan(BEFORE_FIRST_WORD_MS)
  })

  it('rien ne tourne : le rattachement dit 204, sans flux', async () => {
    const id = await newConversation()
    const res = await api(`/api/turn/attach?conversation=${id}`)
    expect(res.status).toBe(204)
  })
})
