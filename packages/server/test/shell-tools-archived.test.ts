/**
 * `find_archived_conversations` / `unarchive_conversation` — the agent gets back
 * what the user archived by mistake, and only the user's own.
 */
import { appendFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ConversationStore } from '../src/conversations.js'
import { instanceContract } from '../src/introduction.js'
import { resolveStores } from '../src/stores.js'
import { ShellToolsService } from '../src/shell-tools.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

let root: string
let store: ConversationStore
let service: ShellToolsService

beforeEach(async () => {
  root = await tmpDir('adestia-archived-')
  store = new ConversationStore(root)
  service = new ShellToolsService({ dataDir: root, conversations: store })
})
afterEach(async () => {
  await service.close()
})

const CTX = { userId: 'chloe', conversationId: 'live' }
const OTHER = { userId: 'paul', conversationId: 'live' }

/** A conversation with a given title and last activity, archived or not. */
async function seed(userId: string, title: string, day: string, archived = true): Promise<string> {
  const meta = await store.create(userId, title)
  // The store hashes the user directory: find the file by id rather than rebuild its path.
  const base = join(root, 'conversations')
  for (const dir of await readdir(base)) {
    const file = join(base, dir, `${meta.id}.jsonl`)
    if (await stat(file).then(() => true, () => false)) {
      await appendFile(
        file,
        `${JSON.stringify({ type: 'meta', id: meta.id, updatedAt: `${day}T10:00:00.000Z` })}\n`,
      )
    }
  }
  if (archived) await store.archive(userId, meta.id, true)
  return meta.id
}

const call = (ctx: typeof CTX, name: string, args: Record<string, unknown>) =>
  service.dispatch(ctx, name, args)

describe('the registry', () => {
  it('lists both tools, each saying what it is for and where the id comes from', () => {
    const specs = service.specs()
    const find = specs.find((s) => s.name === 'find_archived_conversations')
    const un = specs.find((s) => s.name === 'unarchive_conversation')
    expect(find?.params.map((p) => p.name)).toEqual(['what'])
    expect(find?.params[0]?.optional).toBe(true)
    expect(un?.params.map((p) => p.name)).toEqual(['id'])
    expect(un?.params[0]?.optional).toBeFalsy()
    expect(find?.description).toMatch(/archived/i)
    expect(un?.description).toContain('find_archived_conversations')
  })

  it('shows both names in the instance contract tool table', () => {
    const { stores } = resolveStores([{ id: 'perso', path: 'pages' }], '/w')
    const contract = instanceContract({
      driverId: 'claude-code',
      workspaceRoot: '/w',
      stores,
      memory: 'memory',
      planif: 'planif',
      inbox: '/data/inbox',
      tools: service.specs().map((s) => ({ name: s.name, description: s.description })),
      mcpServers: [],
      apps: [],
    })
    expect(contract.contents).toContain('find_archived_conversations')
    expect(contract.contents).toContain('unarchive_conversation')
  })
})

describe('find_archived_conversations', () => {
  it('lists only the context user\'s archived conversations, newest first', async () => {
    const old = await seed('chloe', 'Vieille', '2025-01-02')
    const recent = await seed('chloe', 'Récente', '2025-06-30')
    await seed('chloe', 'Vivante', '2025-07-01', false)
    await seed('paul', 'Celle de Paul', '2025-07-01')
    const out = await call(CTX, 'find_archived_conversations', {})
    expect(out).toEqual({
      ok: true,
      text: `${recent} — "Récente" — last activity 2025-06-30\n${old} — "Vieille" — last activity 2025-01-02`,
    })
  })

  it('filters on the words, ignoring case and accents, every word required', async () => {
    const tax = await seed('chloe', 'Impôts 2025', '2025-03-03')
    await seed('chloe', 'Impôts 2024', '2025-03-02')
    await seed('chloe', 'Garage', '2025-03-01')
    expect(await call(CTX, 'find_archived_conversations', { what: 'impots' })).toMatchObject({
      ok: true,
      text: expect.stringContaining(`${tax} — "Impôts 2025"`),
    })
    const both = await call(CTX, 'find_archived_conversations', { what: 'IMPOTS 2025' })
    expect(both).toEqual({ ok: true, text: `${tax} — "Impôts 2025" — last activity 2025-03-03` })
    const none = await call(CTX, 'find_archived_conversations', { what: 'impots garage' })
    expect(none).toEqual({
      ok: true,
      text: 'No archived conversation\'s title matches "impots garage"; 3 are archived — call again without `what` to see them.',
    })
  })

  it('cuts at 30 lines and counts the rest', async () => {
    for (let i = 0; i < 35; i += 1) {
      await seed('chloe', `Conv ${i}`, `2025-02-${String((i % 28) + 1).padStart(2, '0')}`)
    }
    const out = await call(CTX, 'find_archived_conversations', {})
    expect(out.ok).toBe(true)
    const lines = (out as { text: string }).text.split('\n')
    expect(lines).toHaveLength(31)
    expect(lines[30]).toBe('… and 5 more')
  })

  it('says so in words when nothing is archived, even if others\' are', async () => {
    await seed('chloe', 'Vivante', '2025-07-01', false)
    await seed('paul', 'Archivée de Paul', '2025-07-01')
    expect(await call(CTX, 'find_archived_conversations', {})).toEqual({
      ok: true,
      text: 'You have no archived conversation.',
    })
    expect(await call(CTX, 'find_archived_conversations', { what: 'Paul' })).toEqual({
      ok: true,
      text: 'You have no archived conversation.',
    })
  })

  it('never finds another user\'s conversation by a `userId` argument', async () => {
    await seed('paul', 'Secrète', '2025-07-01')
    const out = await call(CTX, 'find_archived_conversations', { what: 'secrete', userId: 'paul' })
    expect(JSON.stringify(out)).not.toContain('Secrète')
  })
})

describe('unarchive_conversation', () => {
  it('puts the conversation back, messages intact, and in the list', async () => {
    const id = await seed('chloe', 'Impôts 2025', '2025-03-03')
    await store.append('chloe', id, { id: 'm1', role: 'user', content: 'bonjour' } as never)
    const out = await call(CTX, 'unarchive_conversation', { id })
    expect(out).toEqual({ ok: true, text: 'Conversation "Impôts 2025" is back in the list.' })
    const back = await store.read('chloe', id)
    expect(back?.archived).toBeFalsy()
    expect(back?.messages).toHaveLength(1)
    expect((await store.list('chloe')).map((c) => c.id)).toContain(id)
  })

  it('answers "not archived" for a living conversation and leaves it alone', async () => {
    const id = await seed('chloe', 'Vivante', '2025-07-01', false)
    expect(await call(CTX, 'unarchive_conversation', { id })).toEqual({
      ok: true,
      text: 'Conversation "Vivante" is not archived; it is already in the list.',
    })
  })

  it('errors on an unknown, unsafe or absent id', async () => {
    for (const args of [{ id: 'nope' }, { id: '../paul/x' }, { id: '' }, {}]) {
      const out = await call(CTX, 'unarchive_conversation', args)
      expect(out.ok).toBe(false)
    }
    expect(await call(CTX, 'unarchive_conversation', { id: 'nope' })).toMatchObject({
      ok: false,
      error: expect.stringContaining('no conversation of yours has the id "nope"'),
    })
  })

  it('treats a second user\'s archived id as unknown, and leaves it archived', async () => {
    const theirs = await seed('paul', 'Celle de Paul', '2025-07-01')
    expect(await call(CTX, 'unarchive_conversation', { id: theirs })).toMatchObject({
      ok: false,
      error: expect.stringContaining(`no conversation of yours has the id "${theirs}"`),
    })
    expect((await store.read('paul', theirs))?.archived).toBe(true)
    expect(JSON.stringify(await call(CTX, 'find_archived_conversations', {}))).not.toContain(theirs)
    // and the owner still can
    expect(await call(OTHER, 'unarchive_conversation', { id: theirs })).toMatchObject({ ok: true })
  })
})
