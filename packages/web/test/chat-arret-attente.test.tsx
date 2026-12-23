// @vitest-environment jsdom
/**
 * A stop with a message waiting (P-2 step 4, E-16, AD-arret-3).
 *
 * The server files a stopped turn (its marker, the held message as an ordinary
 * one) and the engine's own error follows the stopped result on the wire. The
 * screen must take the filed conversation as it is: the second message stays,
 * the stopped answer carries "Turn interrupted." with no error line, and the
 * work indicator is up as soon as the next turn's stream answers, before any
 * event. A refused turn (error, nothing written, not stopped) is unchanged.
 * Every wait is on a signal the stub raises, never on a count of ticks.
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { Chat } from '../src/chat/Chat.js'

beforeEach(() => {
  try {
    localStorage.clear()
  } catch {
    /* no storage, nothing to leak */
  }
})

const encoder = new TextEncoder()
const frame = (event: unknown) => encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

function openStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c
    },
  })
  return {
    response: () => new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }),
    push: (event: unknown) => controller.enqueue(frame(event)),
    close: () => controller.close(),
  }
}

type Stored = { id: string; role: 'user' | 'agent'; text: string; at: string; stopped?: boolean; error?: string }

interface Options {
  /** What the store returns once the turn is over. */
  filed: Stored[]
  /** The turn the server answers a second message's attach with. */
  next?: ReturnType<typeof openStream>
  /** The second POST answers with a stream instead of "held". */
  secondIsStream?: boolean
}

function setup(options: Options) {
  const first = openStream()
  let posts = 0
  let settled = false
  let attaches = 0
  let stopSeen!: () => void
  const stopped = new Promise<void>((resolve) => {
    stopSeen = resolve
  })
  let attached!: () => void
  const attachAnswered = new Promise<void>((resolve) => {
    attached = resolve
  })
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const path = String(url)
    if (path === '/api/turn') {
      posts += 1
      if (posts === 1) return first.response()
      return { ok: true, status: 202, body: null } as unknown as Response // held by the desk
    }
    if (path === '/api/turn/stop') {
      stopSeen()
      return json({ stopped: true })
    }
    if (path.startsWith('/api/turn/attach')) {
      attaches += 1
      if (!settled || !options.next || attaches > 1) return new Response(null, { status: 204 })
      attached()
      return options.next.response()
    }
    if (init?.method === 'POST' && path === '/api/conversations') {
      return json({ id: 'c1', title: 'un', updatedAt: '' })
    }
    if (path === '/api/conversations/c1') {
      return json({ id: 'c1', title: 'un', updatedAt: '', messages: settled ? options.filed : [] })
    }
    if (path === '/api/models') return new Response('{}', { status: 404 })
    return json({ conversations: [] })
  }) as unknown as typeof fetch
  return {
    first,
    fetchImpl,
    stopped,
    attachAnswered,
    posts: () => posts,
    settle: () => {
      settled = true
    },
  }
}

async function send(text: string) {
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: text } })
  await act(async () => {
    fireEvent.keyDown(input, { key: 'Enter' })
  })
}

const FILED_SILENT: Stored[] = [
  { id: 'm0', role: 'user', text: 'un', at: '' },
  { id: 'm1', role: 'agent', text: '', at: '', stopped: true },
  { id: 'm2', role: 'user', text: 'deux', at: '' },
]
const FILED_SPEAKING: Stored[] = [
  { id: 'm0', role: 'user', text: 'un', at: '' },
  { id: 'm1', role: 'agent', text: 'Quelques mots', at: '', stopped: true },
  { id: 'm2', role: 'user', text: 'deux', at: '' },
]

/** Sends two messages, stops, and has the stream end the way the real engine's does. */
async function stopWithHeld(s: ReturnType<typeof setup>, speak: boolean) {
  const view = render(<Chat fetchImpl={s.fetchImpl} />)
  await send('un')
  await waitFor(() => expect(s.posts()).toBe(1))
  if (speak) {
    await act(async () => s.first.push({ type: 'text-delta', text: 'Quelques mots' }))
    await screen.findByText('Quelques mots')
  }
  await send('deux')
  await waitFor(() => expect(s.posts()).toBe(2))
  expect(view.container.querySelectorAll('.adestia-bubble--held')).toHaveLength(1)
  await act(async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }))
  })
  await s.stopped
  s.settle()
  await act(async () => {
    s.first.push({ type: 'result', stopped: true })
    s.first.push({
      type: 'error',
      fatal: true,
      message: 'Claude Code returned an error result: [ede_diagnostic] error_during_execution',
    })
    s.first.close()
  })
  return view
}

describe.each([
  ['before the first word', false, FILED_SILENT],
  ['in the middle of the answer', true, FILED_SPEAKING],
] as const)('a stop %s, with a message waiting', (_name, speak, filed) => {
  it('keeps the second message, marks the answer interrupted with no error line, and shows the indicator before any event', async () => {
    const next = openStream()
    const s = setup({ filed: [...filed], next })
    const { container } = await stopWithHeld(s, speak)
    await s.attachAnswered

    // (a) the message that waited is on screen, and no longer a waiting bubble
    expect(await screen.findByText('deux')).toBeTruthy()
    expect(container.querySelectorAll('.adestia-bubble--held')).toHaveLength(0)
    // (b) the stopped answer is marked, and nothing says the engine failed
    expect(await screen.findByText('Turn interrupted.')).toBeTruthy()
    expect(container.querySelector('.adestia-bubble__error')).toBeNull()
    expect(screen.queryByText(/Claude Code returned/)).toBeNull()
    if (speak) expect(screen.getByText('Quelques mots')).toBeTruthy()
    // (c) the next turn answered and has said nothing yet: the indicator is up
    await waitFor(() => expect(screen.getByRole('status', { name: 'Working' })).toBeTruthy())

    await act(async () => {
      next.push({ type: 'result', stopped: false })
      next.close()
    })
  })
})

describe('without a stop', () => {
  it('(d) shows the indicator at the start of the chained turn', async () => {
    const next = openStream()
    const filed: Stored[] = [
      { id: 'm0', role: 'user', text: 'un', at: '' },
      { id: 'm1', role: 'agent', text: 'fini', at: '' },
      { id: 'm2', role: 'user', text: 'deux', at: '' },
    ]
    const s = setup({ filed, next })
    render(<Chat fetchImpl={s.fetchImpl} />)
    await send('un')
    await waitFor(() => expect(s.posts()).toBe(1))
    await send('deux')
    await waitFor(() => expect(s.posts()).toBe(2))
    s.settle()
    await act(async () => {
      s.first.push({ type: 'result', stopped: false })
      s.first.close()
    })
    await s.attachAnswered
    expect(await screen.findByText('deux')).toBeTruthy()
    await waitFor(() => expect(screen.getByRole('status', { name: 'Working' })).toBeTruthy())
    await act(async () => {
      next.push({ type: 'result', stopped: false })
      next.close()
    })
  })

  it('(e) shows the indicator on reopening a conversation whose turn has emitted nothing', async () => {
    const next = openStream()
    let attached!: () => void
    const attachAnswered = new Promise<void>((resolve) => {
      attached = resolve
    })
    localStorage.setItem('adestia.tabs', JSON.stringify({ open: ['c1'], active: 'c1' }))
    const fetchImpl = (async (url: string) => {
      const path = String(url)
      if (path.startsWith('/api/turn/attach')) {
        attached()
        return next.response()
      }
      if (path === '/api/conversations/c1') {
        return json({
          id: 'c1',
          title: 'un',
          updatedAt: '',
          turn: 'running',
          messages: [{ id: 'm0', role: 'user', text: 'un', at: '' }],
        })
      }
      if (path === '/api/models') return new Response('{}', { status: 404 })
      return json({ conversations: [{ id: 'c1', title: 'un', updatedAt: '' }] })
    }) as unknown as typeof fetch
    render(<Chat fetchImpl={fetchImpl} />)
    await attachAnswered
    await waitFor(() => expect(screen.getByRole('status', { name: 'Working' })).toBeTruthy())
    await act(async () => {
      next.push({ type: 'result', stopped: false })
      next.close()
    })
  })
})

describe('(f) a refused turn', () => {
  it('keeps its bubble and its error line when it is an error with nothing written and no stop', async () => {
    const first = openStream()
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      const path = String(url)
      if (path === '/api/turn') return first.response()
      if (path.startsWith('/api/turn/attach')) return new Response(null, { status: 204 })
      if (init?.method === 'POST' && path === '/api/conversations') return json({ id: 'c1', title: 'un', updatedAt: '' })
      if (path === '/api/conversations/c1') {
        return json({ id: 'c1', title: 'un', updatedAt: '', messages: [] })
      }
      if (path === '/api/models') return new Response('{}', { status: 404 })
      return json({ conversations: [] })
    }) as unknown as typeof fetch
    const { container } = render(<Chat fetchImpl={fetchImpl} />)
    await send('un')
    await waitFor(() => expect(screen.getByRole('status', { name: 'Working' })).toBeTruthy())
    await act(async () => {
      first.push({ type: 'error', fatal: true, message: 'refusé net' })
      first.close()
    })
    expect(await screen.findByText('refusé net')).toBeTruthy()
    expect(container.querySelector('.adestia-bubble--user')?.textContent).toContain('un')
    expect(container.querySelector('.adestia-bubble__error')).not.toBeNull()
    expect(screen.queryByText('Turn interrupted.')).toBeNull()
  })
})
