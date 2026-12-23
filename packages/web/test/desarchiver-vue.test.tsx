// @vitest-environment jsdom
/**
 * E-16, the archived conversations (B-desarchiver-1, P-2 step 9a): the foot button of the list, the
 * archived view and its Unarchive gesture, on a `fetch` stub whose every answer the test settles itself.
 */

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import { translator } from '../src/app/i18n.js'
import { Chat } from '../src/chat/Chat.js'

interface Call {
  readonly method: string
  readonly url: string
  readonly body: unknown
  readonly answer: (status: number, body?: unknown) => void
  readonly cut: () => void
}

const LIVE = '/api/conversations'
const ARCHIVED = '/api/conversations?archived=only'

/** Every request is held in `calls`; the test answers it. */
function bench(tabs?: { open: string[]; active: string }) {
  const store = new Map<string, string>()
  if (tabs) store.set('adestia.tabs', JSON.stringify(tabs))
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  })
  onTestFinished(() => { vi.unstubAllGlobals() })
  const calls: Call[] = []
  const impl = vi.fn((input: unknown, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    if (url === '/api/turn' && method === 'POST') {
      const frame = `data: ${JSON.stringify({ type: 'result', sessionId: 's1', stopped: false })}\n\n`
      return Promise.resolve({
        ok: true,
        status: 200,
        text: () => Promise.resolve(''),
        json: () => Promise.resolve({}),
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(frame))
            controller.close()
          },
        }),
      } as unknown as Response)
    }
    if (url.startsWith('/api/turn/attach')) {
      return Promise.resolve({ ok: true, status: 204, body: null } as unknown as Response)
    }
    return new Promise<Response>((resolve, reject) => {
      calls.push({
        method,
        url,
        body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
        answer: (status, body) =>
          resolve({ ok: status >= 200 && status < 300, status, json: async () => body ?? {} } as unknown as Response),
        cut: () => reject(new TypeError('fetch failed')),
      })
    })
  })
  const pending = (method: string, url: string) => calls.filter((c) => c.method === method && c.url === url)
  /** Answers every request still unanswered for `method url` and returns how many there were. */
  const answerAll = async (method: string, url: string, status: number, body?: unknown, from = 0) => {
    const mine = pending(method, url).slice(from)
    await act(async () => { for (const c of mine) c.answer(status, body) })
  }
  return { fetchImpl: impl as unknown as typeof fetch, calls, pending, answerAll }
}

const meta = (id: string, title: string, updatedAt = '2026-03-05T10:00:00.000Z') => ({ id, title, updatedAt })
const record = (id: string, title: string) => ({
  id,
  title,
  updatedAt: '',
  messages: [
    { id: 'm1', role: 'user', text: `question ${id}`, at: '' },
    { id: 'm2', role: 'agent', text: `réponse ${id}`, at: '' },
  ],
})

const openList = () => fireEvent.click(screen.getByRole('button', { name: 'Conversations' }))
/** The view's own return button (the header has a « Conversations » one too). */
const back = () => document.querySelector<HTMLElement>('.adestia-conversations__back button')!
const foot = () => screen.queryByRole('button', { name: 'Archived conversations' })

/** The list opened and answered with `rows`; returns the bench. */
async function listed(rows: unknown[], tabs?: { open: string[]; active: string }) {
  const b = bench(tabs)
  render(<Chat fetchImpl={b.fetchImpl} locale="en" />)
  openList()
  await b.answerAll('GET', LIVE, 200, { conversations: rows })
  return b
}

/** …and the archived view opened and answered with `rows`. */
async function viewing(rows: unknown[], live: unknown[] = [meta('c1', 'Vivante')]) {
  const b = await listed(live)
  fireEvent.click(foot()!)
  await b.answerAll('GET', ARCHIVED, 200, { conversations: rows })
  return b
}

beforeEach(() => {
  try { localStorage.clear() } catch { /* no storage */ }
})
afterEach(cleanup)

describe('E-16 foot of the list', () => {
  it('draws the Archived conversations button below the rows once the list answered', async () => {
    await listed([meta('c1', 'Vivante')])
    expect(foot()).not.toBeNull()
    expect(screen.getByText('Vivante')).toBeTruthy()
  })

  it('draws it below « No conversation yet. » too', async () => {
    await listed([])
    expect(screen.getByText('No conversation yet.')).toBeTruthy()
    expect(foot()).not.toBeNull()
  })

  it('draws it neither beside Loading nor beside the list\'s Failure', async () => {
    const b = bench()
    render(<Chat fetchImpl={b.fetchImpl} locale="en" />)
    openList()
    expect(screen.getByRole('status').textContent).toBe('Loading…')
    expect(foot()).toBeNull()
    await b.answerAll('GET', LIVE, 500, { error: 'cassé' })
    expect(screen.getByText('cassé')).toBeTruthy()
    expect(foot()).toBeNull()
  })

  it('does not read the archived list until the button is pressed', async () => {
    const b = await listed([meta('c1', 'Vivante')])
    expect(b.pending('GET', ARCHIVED)).toHaveLength(0)
  })
})

describe('E-16 the archived view', () => {
  it('shows Loading under the return row, then the archived rows with title and date', async () => {
    const b = await listed([meta('c1', 'Vivante')])
    fireEvent.click(foot()!)
    expect(b.pending('GET', ARCHIVED)).toHaveLength(1)
    expect(screen.getByRole('status').textContent).toBe('Loading…')
    expect(screen.getByRole('heading', { name: 'Archived conversations' })).toBeTruthy()
    expect(back().textContent).toContain('Conversations')
    expect(screen.queryByText('Vivante')).toBeNull()
    await b.answerAll('GET', ARCHIVED, 200, {
      conversations: [meta('a1', 'Impôts 2025', '2026-03-05T10:00:00.000Z'), meta('a2', 'Vieux projet', '2025-12-24T10:00:00.000Z')],
    })
    expect(screen.queryByRole('status')).toBeNull()
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    // Hand-written, `en` locale, medium date style.
    expect(within(rows[0]!).getByText('Impôts 2025')).toBeTruthy()
    expect(within(rows[0]!).getByText('Mar 5, 2026')).toBeTruthy()
    expect(within(rows[1]!).getByText('Dec 24, 2025')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Unarchive — Impôts 2025' }).textContent).toContain('Unarchive')
    expect(screen.getByRole('button', { name: 'Unarchive — Vieux projet' })).toBeTruthy()
  })

  it('keeps the full title in the title attribute', async () => {
    const long = 'x'.repeat(200)
    await viewing([meta('a1', long)])
    expect(document.querySelector(`[title="${long}"]`)).not.toBeNull()
  })

  it('shows the empty state when nothing is archived', async () => {
    await viewing([])
    expect(screen.getByText('No archived conversation.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Unarchive/ })).toBeNull()
  })

  it('shows the server sentence and Retry on a 500; Retry reads again and shows the rows', async () => {
    const b = await listed([meta('c1', 'Vivante')])
    fireEvent.click(foot()!)
    await b.answerAll('GET', ARCHIVED, 500, { error: 'magasin cassé' })
    expect(screen.getByText('magasin cassé')).toBeTruthy()
    expect(screen.queryByText('No archived conversation.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(b.pending('GET', ARCHIVED)).toHaveLength(2)
    expect(screen.getByRole('status').textContent).toBe('Loading…')
    await b.answerAll('GET', ARCHIVED, 200, { conversations: [meta('a1', 'Revenue')] }, 1)
    expect(screen.getByText('Revenue')).toBeTruthy()
    expect(screen.queryByText('magasin cassé')).toBeNull()
  })

  it('shows the not-responding sentence when the server is cut', async () => {
    const b = await listed([])
    fireEvent.click(foot()!)
    await act(async () => { b.pending('GET', ARCHIVED)[0]!.cut() })
    expect(screen.getByText('The server is not responding')).toBeTruthy()
  })

  it('goes back to the live list through the return row, reading it again; the view is not remembered', async () => {
    const b = await viewing([meta('a1', 'Archivée')])
    const reads = b.pending('GET', LIVE).length
    fireEvent.click(back())
    expect(b.pending('GET', LIVE)).toHaveLength(reads + 1)
    // Rows on screen stay until the answer: no Loading, no blank.
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByText('Vivante')).toBeTruthy()
    expect(screen.queryByText('Archivée')).toBeNull()
    expect(foot()).not.toBeNull()
    await b.answerAll('GET', LIVE, 200, { conversations: [meta('c1', 'Vivante'), meta('c2', 'Neuve')] }, reads)
    expect(screen.getByText('Neuve')).toBeTruthy()
  })

  it('goes back on Escape', async () => {
    const b = await viewing([meta('a1', 'Archivée')])
    const reads = b.pending('GET', LIVE).length
    fireEvent.keyDown(screen.getByText('Archivée'), { key: 'Escape' })
    expect(foot()).not.toBeNull()
    expect(screen.queryByRole('heading', { name: 'Archived conversations' })).toBeNull()
    expect(b.pending('GET', LIVE)).toHaveLength(reads + 1)
  })
})

describe('E-16 Unarchive', () => {
  it('posts {archived:false}, makes the row leave, rereads the live list and opens no tab', async () => {
    const b = await viewing([meta('a1', 'Archivée'), meta('a2', 'Autre')])
    const reads = b.pending('GET', LIVE).length
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive — Archivée' }))
    const post = b.pending('POST', '/api/conversations/a1/archive')
    expect(post).toHaveLength(1)
    expect(post[0]!.body).toEqual({ archived: false })
    await b.answerAll('POST', '/api/conversations/a1/archive', 200, { ok: true })
    expect(screen.queryByText('Archivée')).toBeNull()
    expect(screen.getByText('Autre')).toBeTruthy()
    expect(b.pending('GET', LIVE)).toHaveLength(reads + 1)
    expect(b.pending('GET', '/api/conversations/a1')).toHaveLength(0)
    expect(JSON.parse(localStorage.getItem('adestia.tabs') ?? '{}').open ?? []).not.toContain('a1')
  })

  it('on the way back, the conversation is in the list and opens with its messages', async () => {
    const b = await viewing([meta('a1', 'Archivée')])
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive — Archivée' }))
    await b.answerAll('POST', '/api/conversations/a1/archive', 200, { ok: true })
    await b.answerAll('GET', LIVE, 200, { conversations: [meta('c1', 'Vivante'), meta('a1', 'Archivée')] }, 1)
    expect(screen.getByText('No archived conversation.')).toBeTruthy()
    fireEvent.click(back())
    await b.answerAll('GET', LIVE, 200, { conversations: [meta('c1', 'Vivante'), meta('a1', 'Archivée')] }, 2)
    fireEvent.click(screen.getByText('Archivée'))
    await b.answerAll('GET', '/api/conversations/a1', 200, record('a1', 'Archivée'))
    expect(screen.getByText('réponse a1')).toBeTruthy()
    expect(screen.getByText('question a1')).toBeTruthy()
  })

  it('makes only the pressed button inert while the request runs', async () => {
    const b = await viewing([meta('a1', 'Archivée'), meta('a2', 'Autre')])
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive — Archivée' }))
    expect(screen.getByRole('button', { name: 'Unarchive — Archivée' }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByRole('button', { name: 'Unarchive — Autre' }).getAttribute('aria-disabled')).toBeNull()
    // A second press while it runs sends nothing more.
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive — Archivée' }))
    expect(b.pending('POST', '/api/conversations/a1/archive')).toHaveLength(1)
    // Another row stays usable.
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive — Autre' }))
    expect(b.pending('POST', '/api/conversations/a2/archive')).toHaveLength(1)
  })

  it('on a 500 keeps the row, says the server\'s error in a role=alert line under it, and the button works again', async () => {
    const b = await viewing([meta('a1', 'Archivée')])
    const reads = b.pending('GET', LIVE).length
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive — Archivée' }))
    await b.answerAll('POST', '/api/conversations/a1/archive', 500, { error: 'disque plein' })
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('disque plein')
    expect(alert.closest('li')?.textContent).toContain('Archivée')
    expect(alert.querySelector('svg use')?.getAttribute('href')).toBe('#adestia-i-circle-alert')
    const button = screen.getByRole('button', { name: 'Unarchive — Archivée' })
    expect(button.getAttribute('aria-disabled')).toBeNull()
    expect(b.pending('GET', LIVE)).toHaveLength(reads)
    // The button remarche: a second press sends again, and the line goes at that press.
    fireEvent.click(button)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(b.pending('POST', '/api/conversations/a1/archive')).toHaveLength(2)
    await b.answerAll('POST', '/api/conversations/a1/archive', 200, { ok: true }, 1)
    expect(screen.queryByText('Archivée')).toBeNull()
  })

  it('on a 500 without a server sentence says the locale\'s request failed (500) line', async () => {
    const b = await viewing([meta('a1', 'Archivée')])
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive — Archivée' }))
    await b.answerAll('POST', '/api/conversations/a1/archive', 500, {})
    expect(screen.getByRole('alert').textContent).toContain('request failed (500)')
  })

  it('on a cut says the request-failed sentence under the row and keeps it', async () => {
    const b = await viewing([meta('a1', 'Archivée')])
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive — Archivée' }))
    await act(async () => { b.pending('POST', '/api/conversations/a1/archive')[0]!.cut() })
    // The helper's own sentence for a cut: the banner of E-32 says why.
    expect(screen.getByRole('alert').textContent).toContain('request failed (0)')
    expect(screen.getByText('Archivée')).toBeTruthy()
  })

  it('on a 404 makes the row leave without any alert', async () => {
    const b = await viewing([meta('a1', 'Archivée'), meta('a2', 'Autre')])
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive — Archivée' }))
    await b.answerAll('POST', '/api/conversations/a1/archive', 404, { error: 'not found' })
    expect(screen.queryByText('Archivée')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText('not found')).toBeNull()
    expect(screen.getByText('Autre')).toBeTruthy()
  })

  it('url-encodes an id that is not a plain segment', async () => {
    const b = await viewing([meta('a/b c', 'Étrange')])
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive — Étrange' }))
    expect(b.pending('POST', '/api/conversations/a%2Fb%20c/archive')).toHaveLength(1)
  })
})

describe('E-16 a turn ends with the view open', () => {
  async function sendWhileViewing() {
    const b = bench({ open: ['c1'], active: 'c1' })
    render(<Chat fetchImpl={b.fetchImpl} locale="en" />)
    await b.answerAll('GET', '/api/conversations/c1', 200, record('c1', 'Vivante'))
    openList()
    await b.answerAll('GET', LIVE, 200, { conversations: [meta('c1', 'Vivante')] })
    fireEvent.click(foot()!)
    await b.answerAll('GET', ARCHIVED, 200, { conversations: [meta('a1', 'Archivée')] })
    expect(screen.getByText('Archivée')).toBeTruthy()
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'ramène-la' } })
    await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }) })
    // The turn's end rereads the thread first; the turn is over once that read answered.
    await vi.waitFor(() => expect(b.pending('GET', '/api/conversations/c1')).toHaveLength(2))
    await b.answerAll('GET', '/api/conversations/c1', 200, record('c1', 'Vivante'), 1)
    return b
  }

  it('reads the archived list again, and a conversation the agent brought back leaves the view', async () => {
    const b = await sendWhileViewing()
    await vi.waitFor(() => expect(b.pending('GET', ARCHIVED)).toHaveLength(2))
    // The reread keeps the rows on screen until it answers: no Loading.
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByText('Archivée')).toBeTruthy()
    await b.answerAll('GET', ARCHIVED, 200, { conversations: [] }, 1)
    expect(screen.queryByText('Archivée')).toBeNull()
    expect(screen.getByText('No archived conversation.')).toBeTruthy()
  })

  it('a failed reread changes nothing: the rows stay, no Failure', async () => {
    const b = await sendWhileViewing()
    await vi.waitFor(() => expect(b.pending('GET', ARCHIVED)).toHaveLength(2))
    await b.answerAll('GET', ARCHIVED, 500, { error: 'boum' }, 1)
    expect(screen.getByText('Archivée')).toBeTruthy()
    expect(screen.queryByText('boum')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })
})

describe('E-16 words in French', () => {
  const fr = translator('fr')
  it('the three keys have French values, and are not the English', () => {
    expect(fr('Archived conversations')).toBe('Conversations archivées')
    expect(fr('Unarchive')).toBe('Désarchiver')
    expect(fr('No archived conversation.')).toBe('Aucune conversation archivée.')
  })

  it('the view speaks French through the shell\'s translator', async () => {
    const b = bench()
    render(<Chat fetchImpl={b.fetchImpl} t={fr} locale="fr" />)
    fireEvent.click(screen.getByRole('button', { name: 'Conversations' }))
    await b.answerAll('GET', LIVE, 200, { conversations: [] })
    fireEvent.click(screen.getByRole('button', { name: 'Conversations archivées' }))
    await b.answerAll('GET', ARCHIVED, 200, { conversations: [meta('a1', 'Archivée', '2026-03-05T10:00:00.000Z')] })
    expect(screen.getByRole('heading', { name: 'Conversations archivées' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Désarchiver — Archivée' })).toBeTruthy()
    expect(screen.getByText('5 mars 2026')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Désarchiver — Archivée' }))
    await b.answerAll('POST', '/api/conversations/a1/archive', 200, {})
    expect(screen.getByText('Aucune conversation archivée.')).toBeTruthy()
  })
})
