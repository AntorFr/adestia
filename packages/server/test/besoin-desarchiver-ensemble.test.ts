/**
 * Ensemble tests of `adestia-desarchiver-conversation`, written from the need
 * (docs/systemes/chat.md P-2 steps 9a and 9b, B-desarchiver-1 and B-desarchiver-2;
 * ARCHITECTURE.md AD-desarchiver-1 and AD-desarchiver-2), through the door the
 * screen and the agent use: the HTTP routes, and the shell tools' dispatch.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'

import { buildApp } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import { ConversationStore } from '../src/conversations.js'
import { ShellToolsService } from '../src/shell-tools.js'
import { driverWith } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

// auth mode none: the one user is « local ».
const ME = 'local'

let dataDir: string
let app: FastifyInstance
let store: ConversationStore

beforeEach(async () => {
  dataDir = await tmpDir('adestia-desarch-')
  app = await buildApp({
    config: { ...parseConfig('auth:\n  mode: none\n'), dataDir },
    driver: driverWith({}),
    plugins: [],
    pluginProblems: [],
  })
  store = new ConversationStore(dataDir)
})
afterEach(async () => {
  await app.close()
})

async function seed(user: string, title: string, at: string, text = `message de ${title}`) {
  const { id } = await store.create(user, title)
  await store.append(user, id, { id: `m-${id}`, role: 'user', text, at })
  return id
}
const listed = async (url: string) =>
  ((await app.inject({ url })).json() as { conversations: { id: string; title: string; archived?: boolean }[] })
    .conversations
const archive = (id: string, archived?: boolean) =>
  app.inject({ method: 'POST', url: `/api/conversations/${id}/archive`, payload: archived === undefined ? {} : { archived } })

describe('B-desarchiver-1 — la liste des archivées et le désarchivage (porte : les routes)', () => {
  it('nominal : archiver puis ?archived=only rend la archivée seule, archived true ; la liste vive garde l autre', async () => {
    const a = await seed(ME, 'Garage', '2026-03-01T10:00:00Z')
    const b = await seed(ME, 'Jardin', '2026-03-02T10:00:00Z')
    expect((await archive(a, true)).statusCode).toBe(200)
    const only = await listed('/api/conversations?archived=only')
    expect(only.map((c) => c.id)).toEqual([a])
    expect(only[0]).toMatchObject({ title: 'Garage', archived: true })
    expect((await listed('/api/conversations')).map((c) => c.id)).toEqual([b])
  })

  it('nominal : désarchiver remet la conversation dans la liste, avec son titre et ses messages ; la vue archivée se vide', async () => {
    const a = await seed(ME, 'Garage', '2026-03-01T10:00:00Z', 'le chauffe-eau fuit')
    const b = await seed(ME, 'Jardin', '2026-03-02T10:00:00Z')
    await archive(a, true)
    const res = await archive(a, false)
    expect(res.statusCode).toBe(200)
    expect(await listed('/api/conversations?archived=only')).toEqual([])
    expect((await listed('/api/conversations')).map((c) => c.id)).toEqual([b, a])
    const thread = (await app.inject({ url: `/api/conversations/${a}` })).json()
    expect(thread.title).toBe('Garage')
    expect(thread.messages.map((m: { text: string }) => m.text)).toEqual(['le chauffe-eau fuit'])
  })

  it('bord : plus récente activité d abord, dans la vue archivée', async () => {
    const old = await seed(ME, 'Ancienne', '2026-01-01T10:00:00Z')
    const mid = await seed(ME, 'Milieu', '2026-02-01T10:00:00Z')
    const recent = await seed(ME, 'Récente', '2026-03-01T10:00:00Z')
    for (const id of [old, recent, mid]) await archive(id, true)
    expect((await listed('/api/conversations?archived=only')).map((c) => c.id)).toEqual([recent, mid, old])
  })

  it('bord : rien d archivé, la réponse est une liste vide', async () => {
    await seed(ME, 'Vive', '2026-03-01T10:00:00Z')
    const res = await app.inject({ url: '/api/conversations?archived=only' })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ conversations: [] })
  })

  it('bord : tout autre valeur du paramètre rend la liste vive, sans les archivées', async () => {
    const a = await seed(ME, 'Garage', '2026-03-01T10:00:00Z')
    const b = await seed(ME, 'Jardin', '2026-03-02T10:00:00Z')
    await archive(a, true)
    for (const q of ['archived=true', 'archived=all', 'archived=', 'archived=ONLY']) {
      expect((await listed(`/api/conversations?${q}`)).map((c) => c.id), q).toEqual([b])
    }
  })

  it('bord : une conversation archivée puis désarchivée deux fois reste dans la liste (idempotent)', async () => {
    const a = await seed(ME, 'Garage', '2026-03-01T10:00:00Z')
    await archive(a, true)
    expect((await archive(a, false)).statusCode).toBe(200)
    expect((await archive(a, false)).statusCode).toBe(200)
    expect((await listed('/api/conversations')).map((c) => c.id)).toEqual([a])
  })

  it('exclusion : les archivées d un autre utilisateur n apparaissent pas dans ma vue archivée', async () => {
    const mine = await seed(ME, 'À moi', '2026-03-01T10:00:00Z')
    const theirs = await seed('autre', 'Secret de l autre', '2026-03-02T10:00:00Z')
    await store.archive('autre', theirs)
    await archive(mine, true)
    expect((await listed('/api/conversations?archived=only')).map((c) => c.id)).toEqual([mine])
  })

  it('exclusion : désarchiver l id d un autre utilisateur répond 404 et ne touche pas sa conversation', async () => {
    const theirs = await seed('autre', 'Secret de l autre', '2026-03-02T10:00:00Z')
    await store.archive('autre', theirs)
    expect((await archive(theirs, false)).statusCode).toBe(404)
    expect((await store.list('autre', true)).find((m) => m.id === theirs)?.archived).toBe(true)
  })

  it('échec : désarchiver un id inconnu répond 404', async () => {
    expect((await archive('01ZZZZZZZZZZZZZZZZZZZZZZZZ', false)).statusCode).toBe(404)
  })

  it('exclusion : un id qui sort du dossier ne désarchive rien (jamais 200)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/conversations/..%2F..%2Fx/archive', payload: { archived: false } })
    expect(res.statusCode).not.toBe(200)
  })
})

describe('B-desarchiver-2 — l agent retrouve et désarchive (porte : dispatch des outils du shell)', () => {
  let tools: ShellToolsService
  beforeEach(() => {
    tools = new ShellToolsService({ dataDir, conversations: store })
  })
  afterEach(async () => {
    await tools.close()
  })
  const ctx = (conversationId: string, userId = ME) => ({ userId, conversationId })

  it('nominal : find liste id, titre, date de dernière activité, la plus récente d abord, seulement les archivées', async () => {
    const live = await seed(ME, 'Vivante', '2026-03-05T10:00:00Z')
    const a = await seed(ME, 'Garage', '2026-03-01T10:00:00Z')
    const b = await seed(ME, 'Jardin', '2026-03-02T10:00:00Z')
    await store.archive(ME, a)
    await store.archive(ME, b)
    const out = await tools.dispatch(ctx(live), 'find_archived_conversations', {})
    expect(out).toEqual({
      ok: true,
      text: `${b} — "Jardin" — last activity 2026-03-02\n${a} — "Garage" — last activity 2026-03-01`,
    })
  })

  it('nominal : unarchive répond « Conversation "X" is back in the list. » et la conversation revient avec ses messages', async () => {
    const live = await seed(ME, 'Vivante', '2026-03-05T10:00:00Z')
    const a = await seed(ME, 'Garage', '2026-03-01T10:00:00Z', 'le chauffe-eau fuit')
    await store.archive(ME, a)
    const out = await tools.dispatch(ctx(live), 'unarchive_conversation', { id: a })
    expect(out).toEqual({ ok: true, text: 'Conversation "Garage" is back in the list.' })
    const read = await store.read(ME, a)
    expect(read?.archived).toBeFalsy()
    expect(read?.messages.map((m) => m.text)).toEqual(['le chauffe-eau fuit'])
    expect((await listed('/api/conversations')).map((c) => c.id).sort()).toEqual([a, live].sort())
  })

  it('bord : what filtre sur les mots du titre, sans casse ni accents, tous les mots requis', async () => {
    const live = await seed(ME, 'Vivante', '2026-03-05T10:00:00Z')
    const a = await seed(ME, 'Réparation du Garage', '2026-03-01T10:00:00Z')
    const b = await seed(ME, 'Garage voisin', '2026-03-02T10:00:00Z')
    await store.archive(ME, a)
    await store.archive(ME, b)
    const one = await tools.dispatch(ctx(live), 'find_archived_conversations', { what: 'reparation GARAGE' })
    expect(one).toEqual({ ok: true, text: `${a} — "Réparation du Garage" — last activity 2026-03-01` })
    const both = await tools.dispatch(ctx(live), 'find_archived_conversations', { what: 'garage' })
    expect(both.ok && both.text.split('\n')).toHaveLength(2)
  })

  it('bord : au plus 30 lignes, puis « … and N more »', async () => {
    const live = await seed(ME, 'Vivante', '2026-04-01T10:00:00Z')
    for (let i = 0; i < 32; i++) {
      const id = await seed(ME, `Archivée ${i}`, `2026-03-${String(i + 1).padStart(2, '0')}T10:00:00Z`)
      await store.archive(ME, id)
    }
    const out = await tools.dispatch(ctx(live), 'find_archived_conversations', {})
    expect(out.ok).toBe(true)
    const lines = out.ok ? out.text.split('\n') : []
    expect(lines).toHaveLength(31)
    expect(lines[30]).toBe('… and 2 more')
  })

  it('échec : rien d archivé, la réponse le dit', async () => {
    const live = await seed(ME, 'Vivante', '2026-03-05T10:00:00Z')
    expect(await tools.dispatch(ctx(live), 'find_archived_conversations', {})).toEqual({
      ok: true,
      text: 'You have no archived conversation.',
    })
  })

  it('échec : what ne correspond à aucun titre, la réponse dit combien sont archivées', async () => {
    const live = await seed(ME, 'Vivante', '2026-03-05T10:00:00Z')
    for (const t of ['Garage', 'Jardin']) await store.archive(ME, await seed(ME, t, '2026-03-01T10:00:00Z'))
    expect(await tools.dispatch(ctx(live), 'find_archived_conversations', { what: 'cuisine' })).toEqual({
      ok: true,
      text: 'No archived conversation\'s title matches "cuisine"; 2 are archived — call again without `what` to see them.',
    })
  })

  it('échec : unarchive d un id inconnu dit « no conversation of yours has the id »', async () => {
    const live = await seed(ME, 'Vivante', '2026-03-05T10:00:00Z')
    expect(await tools.dispatch(ctx(live), 'unarchive_conversation', { id: 'inconnu' })).toMatchObject({
      ok: false,
      error: 'no conversation of yours has the id "inconnu"',
    })
  })

  it('échec : unarchive d une conversation non archivée répond, sans erreur, qu elle est déjà dans la liste', async () => {
    const live = await seed(ME, 'Vivante', '2026-03-05T10:00:00Z')
    const other = await seed(ME, 'Garage', '2026-03-01T10:00:00Z')
    expect(await tools.dispatch(ctx(live), 'unarchive_conversation', { id: other })).toEqual({
      ok: true,
      text: 'Conversation "Garage" is not archived; it is already in the list.',
    })
  })

  it('exclusion : les outils ne voient que les conversations de l utilisateur du tour', async () => {
    const live = await seed(ME, 'Vivante', '2026-03-05T10:00:00Z')
    const theirs = await seed('autre', 'Secret de l autre', '2026-03-02T10:00:00Z')
    await store.archive('autre', theirs)
    expect(await tools.dispatch(ctx(live), 'find_archived_conversations', {})).toEqual({
      ok: true,
      text: 'You have no archived conversation.',
    })
    expect(await tools.dispatch(ctx(live), 'unarchive_conversation', { id: theirs })).toMatchObject({
      ok: false,
      error: `no conversation of yours has the id "${theirs}"`,
    })
    expect((await store.list('autre', true)).find((m) => m.id === theirs)?.archived).toBe(true)
  })

  it('exclusion : un id qui sort du dossier est refusé comme inconnu', async () => {
    const live = await seed(ME, 'Vivante', '2026-03-05T10:00:00Z')
    expect(await tools.dispatch(ctx(live), 'unarchive_conversation', { id: '../../x' })).toMatchObject({ ok: false })
  })
})
