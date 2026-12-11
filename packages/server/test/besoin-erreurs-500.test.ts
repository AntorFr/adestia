/**
 * adestia-erreurs-500 — une requête malformée est refusée, jamais un 500.
 *
 * Écrit depuis le besoin (fiche : « Livre » et critère de sortie 1 et 2), contre le
 * serveur réellement à l'écoute (HTTP), pas contre le code. Les statuts attendus
 * sont écrits à la main :
 *   - cookie d'une autre sorte présenté comme cookie de session : traité comme sans
 *     session (401 sur l'API, jamais 500) ;
 *   - chemin public avec `%` mal formé : le refus que la route rend déjà pour un
 *     chemin interdit (403), jamais 500.
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { request as httpRequest } from 'node:http'
import { join } from 'node:path'

import { type FastifyInstance } from 'fastify'
import { afterEach, describe, expect, it } from 'vitest'

import { buildApp } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import { LOGIN_COOKIE, REFUSED_COOKIE, SESSION_COOKIE, signPayload } from '../src/oidc.js'
import { ScriptedDriver } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const SECRET = 'a-test-secret-long-enough-to-pass'

const OIDC = [
  'auth:',
  '  mode: oidc',
  '  oidc:',
  '    issuer: http://127.0.0.1:1',
  '    clientId: adestia',
  '    clientSecret: s',
  '    redirectUri: https://adestia.example/auth/callback',
  '    groupsClaim: groups',
  '    allowedGroups: [famille]',
  `    sessionSecret: ${SECRET}`,
].join('\n')

let app: FastifyInstance | undefined
let port = 0

afterEach(async () => {
  await app?.close()
  app = undefined
  await cleanTmp()
})

const boot = async (yaml: string) => {
  const webRoot = await tmpDir('besoin500-web-')
  await mkdir(join(webRoot, 'assets'), { recursive: true })
  await writeFile(join(webRoot, 'index.html'), '<!doctype html><title>SHELL</title>')
  await writeFile(join(webRoot, 'assets', 'app.js'), 'export {}')
  await writeFile(join(webRoot, 'sw.js'), 'self')
  const skin = await tmpDir('besoin500-skin-')
  await writeFile(join(skin, 'theme.css'), 'b{}')
  app = await buildApp({
    config: parseConfig(yaml),
    driver: new ScriptedDriver([], { capabilities: [] }),
    plugins: [],
    pluginProblems: [],
    webRoot,
    skin: { dir: skin } as never,
  })
  await app.listen({ port: 0, host: '127.0.0.1' })
  port = (app.server.address() as { port: number }).port
}

/** Raw HTTP: the path goes on the wire exactly as written, `%` included. */
const get = (path: string, cookie?: string) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = httpRequest(
      { host: '127.0.0.1', port, path, method: 'GET', headers: cookie ? { cookie } : {} },
      (res) => {
        let body = ''
        res.on('data', (c) => (body += c))
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }))
      },
    )
    req.on('error', reject)
    req.end()
  })

const inOneHour = () => Date.now() + 3_600_000

const sessionBody = { userId: 'alice', displayName: 'Alice', groups: ['famille'] }

describe('B-1 cookie d une autre sorte présenté comme cookie de session', () => {
  it('nominal : une vraie session ouvre l API (200)', async () => {
    await boot(OIDC)
    const cookie = signPayload({ ...sessionBody, kind: 'session', expiresAt: inOneHour() }, SECRET)
    expect((await get('/api/instance', `${SESSION_COOKIE}=${cookie}`)).status).toBe(200)
  })

  it('un cookie de refus rejoué comme session : 401, pas 500', async () => {
    await boot(OIDC)
    for (const refused of [
      { userId: 'bob', displayName: 'Bob', kind: 'refused', expiresAt: inOneHour() },
      { userId: 'bob', displayName: 'Bob', expiresAt: inOneHour() }, // forme d'avant `kind`
      { userId: 'bob', displayName: 'Bob', idToken: 'x.y.z', kind: 'refused', expiresAt: inOneHour() },
    ]) {
      const cookie = signPayload(refused, SECRET)
      for (const url of ['/api/instance', '/api/threads', '/api/nothing-here']) {
        const r = await get(url, `${SESSION_COOKIE}=${cookie}`)
        expect(r.status, `${url} ${JSON.stringify(refused)}`).toBe(401)
      }
    }
  })

  it('un cookie de connexion rejoué comme session : 401, pas 500', async () => {
    await boot(OIDC)
    for (const login of [
      { state: 's', codeVerifier: 'v', returnTo: '/', kind: 'login', expiresAt: inOneHour() },
      { state: 's', codeVerifier: 'v', returnTo: '/', expiresAt: inOneHour() },
    ]) {
      const cookie = signPayload(login, SECRET)
      expect((await get('/api/instance', `${SESSION_COOKIE}=${cookie}`)).status).toBe(401)
    }
  })

  it('un cookie signé de la forme d une session mais d une autre sorte déclarée : aucune identité', async () => {
    await boot(OIDC)
    for (const kind of ['refused', 'login']) {
      const cookie = signPayload({ ...sessionBody, kind, expiresAt: inOneHour() }, SECRET)
      expect((await get('/api/instance', `${SESSION_COOKIE}=${cookie}`)).status, kind).toBe(401)
    }
  })

  it('une page ne donne pas 500 non plus (redirection ou 401, comme sans session)', async () => {
    await boot(OIDC)
    const cookie = signPayload({ userId: 'bob', displayName: 'Bob', kind: 'refused', expiresAt: inOneHour() }, SECRET)
    const anonymous = await get('/threads/abc')
    const replayed = await get('/threads/abc', `${SESSION_COOKIE}=${cookie}`)
    expect(replayed.status).toBe(anonymous.status)
    expect([302, 401]).toContain(replayed.status)
  })

  it('exclusion : une session ouverte avant `kind` (sans kind) reste valide', async () => {
    await boot(OIDC)
    const cookie = signPayload({ ...sessionBody, expiresAt: inOneHour() }, SECRET)
    expect((await get('/api/instance', `${SESSION_COOKIE}=${cookie}`)).status).toBe(200)
  })

  it('exclusion : un cookie de session présenté à la place des autres cookies ne les remplace pas', async () => {
    await boot(OIDC)
    const session = signPayload({ ...sessionBody, kind: 'session', expiresAt: inOneHour() }, SECRET)
    // /auth/callback lit le cookie de connexion : un cookie de session n'est pas une connexion en cours.
    const callback = await get('/auth/callback?code=x&state=y', `${LOGIN_COOKIE}=${session}`)
    expect(callback.status).toBe(400)
    // /auth/refused lit le cookie de refus : une session n'est pas un refus.
    const refused = await get('/auth/refused', `${REFUSED_COOKIE}=${session}`)
    expect(refused.status).toBe(401)
  })

  it('échec : un cookie illisible ou mal signé ne donne pas 500', async () => {
    await boot(OIDC)
    for (const junk of ['x', 'a.b', '.', 'e30.e30', `${Buffer.from('null').toString('base64url')}.zz`]) {
      expect((await get('/api/instance', `${SESSION_COOKIE}=${junk}`)).status, junk).toBe(401)
    }
    const nullBody = Buffer.from('null').toString('base64url')
    const { createHmac } = await import('node:crypto')
    const sig = createHmac('sha256', SECRET).update(nullBody).digest('base64url')
    expect((await get('/api/instance', `${SESSION_COOKIE}=${nullBody}.${sig}`)).status).toBe(401)
  })
})

describe('B-2 chemin public avec un % mal formé', () => {
  // Le routeur décode une fois le joker de /skin/* : `%25` y arrive en `%`, que safeJoin reçoit mal formé.
  const skinMalformed = ['/skin/%25', '/skin/a/%25zz', '/skin/%25E0%25A4%25A']
  // Sur le shell, l'URL n'est pas décodée avant safeJoin : `%25zz` est un nom valide, jamais 500.
  const shellDouble = ['/assets/%25zz', '/assets/a%25', '/sw.js%25', '/%25E0%25A4%25A']

  it('nominal : le chemin interdit est refusé en 403 (référence)', async () => {
    await boot('')
    expect((await get('/%2e%2e%2f%2e%2e%2fetc/passwd')).status).toBe(403)
  })

  it('sans authentification : un % mal formé rend 403 comme un chemin interdit', async () => {
    await boot('')
    for (const path of skinMalformed) {
      expect((await get(path)).status, path).toBe(403)
    }
    for (const path of shellDouble) {
      expect((await get(path)).status, path).toBeLessThan(500)
    }
  })

  it('un % brut mal formé sur le fil ne donne jamais 500 (refus 4xx)', async () => {
    await boot('')
    for (const path of ['/%', '/%E0%A4%A', '/assets/%zz', '/skin/%', '/plugins/x/%', '/icon.svg%']) {
      const r = await get(path)
      expect(r.status, path).toBeGreaterThanOrEqual(400)
      expect(r.status, path).toBeLessThan(500)
    }
  })

  it('sous OIDC, avec session : même refus 403', async () => {
    await boot(OIDC)
    const cookie = signPayload({ ...sessionBody, kind: 'session', expiresAt: inOneHour() }, SECRET)
    for (const path of skinMalformed) {
      expect((await get(path, `${SESSION_COOKIE}=${cookie}`)).status, path).toBe(403)
    }
  })

  it('sous OIDC, sans session : le garde répond, jamais 500', async () => {
    await boot(OIDC)
    for (const path of [...shellDouble, ...skinMalformed, '/%', '/assets/%zz']) {
      const r = await get(path)
      expect(r.status, path).toBeLessThan(500)
      expect(r.status, path).toBeGreaterThanOrEqual(300)
    }
  })

  it('exclusion : les chemins corrects à espaces et accents encodés se servent toujours', async () => {
    await boot('')
    expect((await get('/assets/app.js')).status).toBe(200)
    expect((await get('/sw.js')).status).toBe(200)
    expect((await get('/%61ssets/app.js')).status).toBe(200)
  })

  it('exclusion : un serveur ayant reçu un % mal formé continue de répondre', async () => {
    await boot('')
    await get('/assets/%25zz')
    expect((await get('/sw.js')).status).toBe(200)
  })
})
