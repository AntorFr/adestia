/**
 * AD-desarchiver-1 through its door: `GET /api/conversations?archived=only` gives back what the
 * user put away, only theirs, in the shape of the living list. Route, store and identity are real.
 */
import { afterEach, describe, expect, it } from 'vitest'

import { buildApp } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import { driverWith } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

const as = (user: string) => ({ 'remote-user': user })

async function open() {
  const dataDir = await tmpDir('adestia-archivees-')
  const app = await buildApp({
    config: { ...parseConfig('auth:\n  mode: proxy\n'), dataDir },
    driver: driverWith({ async *runTurn() {} }),
    plugins: [],
    pluginProblems: [],
  })
  const create = async (user: string) =>
    (await app.inject({ method: 'POST', url: '/api/conversations', headers: as(user) })).json().id as string
  const archive = (user: string, id: string, payload?: unknown) =>
    app.inject({ method: 'POST', url: `/api/conversations/${id}/archive`, headers: as(user), payload: payload as object })
  const list = async (user: string, query = '') => {
    const res = await app.inject({ url: `/api/conversations${query}`, headers: as(user) })
    expect(res.statusCode).toBe(200)
    return res.json().conversations as { id: string; archived?: boolean; turn?: unknown }[]
  }
  return { app, create, archive, list }
}

describe('?archived=only', () => {
  it('rend la seule conversation archivée, la liste par défaut seulement l’autre', async () => {
    // Fails if the filter is dropped or the default list stops hiding archived ones.
    const { app, create, archive, list } = await open()
    const kept = await create('alice')
    const away = await create('alice')
    await archive('alice', away, { archived: true })
    expect((await list('alice')).map((c) => c.id)).toEqual([kept])
    const only = await list('alice', '?archived=only')
    expect(only.map((c) => c.id)).toEqual([away])
    expect(only[0]?.archived).toBe(true)
    await app.close()
  })

  it('désarchiver la ramène : archivées vides, liste vivante complète, messages intacts', async () => {
    const { app, create, archive, list } = await open()
    const old = await create('alice')
    const other = await create('alice')
    await archive('alice', old, { archived: true })
    await archive('alice', old, { archived: false })
    expect(await list('alice', '?archived=only')).toEqual([])
    expect((await list('alice')).map((c) => c.id).sort()).toEqual([old, other].sort())
    const read = await app.inject({ url: `/api/conversations/${old}`, headers: as('alice') })
    expect(read.statusCode).toBe(200)
    expect(read.json().id).toBe(old)
    await app.close()
  })

  it('ne rend jamais les archivées d’un autre utilisateur', async () => {
    // Exclusion: a leak across users. Fails if the filter lists a shared directory.
    const { app, create, archive, list } = await open()
    const mine = await create('alice')
    await archive('alice', mine, { archived: true })
    expect(await list('bob', '?archived=only')).toEqual([])
    expect((await list('alice', '?archived=only')).map((c) => c.id)).toEqual([mine])
    await app.close()
  })

  it('toute autre valeur rend la liste vivante, sans les archivées', async () => {
    const { app, create, archive, list } = await open()
    const kept = await create('alice')
    const away = await create('alice')
    await archive('alice', away, { archived: true })
    for (const q of ['?archived=yes', '?archived=', '?archived=ONLY', '?archived=true', '?archived=only&archived=x']) {
      expect((await list('alice', q)).map((c) => c.id), q).toEqual([kept])
    }
    await app.close()
  })

  it('la liste des archivées va de la plus récente activité à la plus ancienne', async () => {
    const { app, create, archive, list } = await open()
    const first = await create('alice')
    await new Promise((r) => setTimeout(r, 15))
    const second = await create('alice')
    await archive('alice', first, { archived: true })
    await archive('alice', second, { archived: true })
    const only = await list('alice', '?archived=only')
    const all = only.map((c) => c.id)
    expect(all).toHaveLength(2)
    expect(all).toEqual(
      (await Promise.all(all.map(async (id) => [id, (await app.inject({ url: `/api/conversations/${id}`, headers: as('alice') })).json().updatedAt as string] as const)))
        .sort((a, b) => b[1].localeCompare(a[1]))
        .map(([id]) => id),
    )
    const living = await (async () => {
      await archive('alice', first, { archived: false })
      return list('alice')
    })()
    expect(Object.keys(living[0]!).sort()).toEqual(Object.keys(only[0]!).sort())
    await app.close()
  })

  it('le turn calculé par requête figure sur une archivée dont le tour tourne', async () => {
    // Same shape as the living list: fails if the archived branch skips the desk lookup.
    const dataDir = await tmpDir('adestia-archivees-turn-')
    let pulled!: () => void
    const running = new Promise<void>((resolve) => (pulled = resolve))
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    const app = await buildApp({
      config: { ...parseConfig('auth:\n  mode: proxy\n'), dataDir },
      driver: driverWith({
        async *runTurn() {
          pulled()
          await held
          yield { type: 'result', sessionId: 's', stopped: false }
        },
      }),
      plugins: [],
      pluginProblems: [],
    })
    const id = (await app.inject({ method: 'POST', url: '/api/conversations', headers: as('alice') })).json().id as string
    const turn = app.inject({ method: 'POST', url: '/api/turn', headers: as('alice'), payload: { prompt: 'x', conversationId: id } })
    await running
    await app.inject({ method: 'POST', url: `/api/conversations/${id}/archive`, headers: as('alice'), payload: { archived: true } })
    const only = (await app.inject({ url: '/api/conversations?archived=only', headers: as('alice') })).json().conversations
    expect(only).toHaveLength(1)
    expect(only[0].turn).toBe('running')
    release()
    await turn
    await app.close()
  })
})
