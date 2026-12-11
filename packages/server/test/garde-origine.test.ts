/**
 * A page of another site must not trigger a write route (S4-c, S4-e, S1-c).
 *
 * Every case goes through `buildApp` and the real routes: the guard is a hook
 * at the root, so the only honest proof is the answer of the route a foreign
 * page would hit, and whether its effect happened.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildApp, type AppDependencies } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import { ScriptedDriver } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

const MODES = {
  none: { yaml: 'auth:\n  mode: none\n', headers: {} as Record<string, string> },
  proxy: { yaml: 'auth:\n  mode: proxy\n', headers: { 'remote-user': 'chloe' } },
} as const

const OIDC = [
  'auth:',
  '  mode: oidc',
  '  oidc:',
  '    issuer: https://id.invalid',
  '    clientId: adestia',
  '    clientSecret: shhh',
  '    redirectUri: https://adestia.example/auth/callback',
  '    sessionSecret: a-test-secret-long-enough-to-pass',
].join('\n')

const MULTIPART = {
  'content-type': 'multipart/form-data; boundary=XX',
}
const FILE_BODY =
  '--XX\r\ncontent-disposition: form-data; name="f"; filename="a.txt"\r\ncontent-type: text/plain\r\n\r\nhello\r\n--XX--\r\n'

async function instance(yaml: string, extra: Partial<AppDependencies> = {}) {
  let restarts = 0
  const app = await buildApp({
    config: { ...parseConfig(yaml), dataDir: await tmpDir('adestia-origine-') },
    driver: new ScriptedDriver([], { capabilities: [] }),
    plugins: [],
    pluginProblems: [],
    restart: () => {
      restarts += 1
    },
    ...extra,
  })
  return { app, restarts: () => restarts }
}

describe.each(Object.entries(MODES))('mode %s', (_name, mode) => {
  const send = (
    app: Awaited<ReturnType<typeof instance>>['app'],
    method: 'POST' | 'GET',
    url: string,
    headers: Record<string, string>,
    body?: string,
  ) => app.inject({ method, url, headers: { ...mode.headers, ...headers }, ...(body ? { payload: body } : {}) })

  const FOREIGN = { origin: 'https://evil.example', host: 'adestia.example' }
  const SAME = { origin: 'https://adestia.example', host: 'adestia.example' }

  it('refuses a restart asked from a foreign origin, and restarts nothing', async () => {
    // Two instances, so the count of the refused ask is not polluted by the
    // allowed one. The restart fires after the response has left (`finish`,
    // then `setImmediate`): the same-origin ask awaits the launcher's own
    // signal, and the refused one settles through a later round trip.
    const refused = await instance(mode.yaml)
    const response = await send(refused.app, 'POST', '/api/restart', FOREIGN)
    expect(response.statusCode).toBe(403)
    expect(response.json()).toEqual({ error: 'cross-site request refused' })
    // A second, allowed request on the same instance would also restart; the
    // refused one must have left the count at zero before it.
    await new Promise((r) => setImmediate(r))
    await new Promise((r) => setImmediate(r))
    expect(refused.restarts()).toBe(0)

    // Same-origin ask: proves the instance does restart when allowed, so the
    // zero above is the guard's doing and not a missing wiring.
    const allowed = await instance(mode.yaml)
    expect((await send(allowed.app, 'POST', '/api/restart', SAME)).statusCode).toBe(202)
    await vi.waitFor(() => expect(allowed.restarts()).toBeGreaterThan(0))
  })

  it('refuses a foreign upload and a foreign conversation creation', async () => {
    const { app } = await instance(mode.yaml)
    expect((await send(app, 'POST', '/api/upload', { ...FOREIGN, ...MULTIPART }, FILE_BODY)).statusCode).toBe(403)
    expect((await send(app, 'POST', '/api/conversations', FOREIGN)).statusCode).toBe(403)
    // Nothing was created by the refused request.
    const listed = (await send(app, 'GET', '/api/conversations', {})).json()
    expect(JSON.stringify(listed)).toBe(JSON.stringify((await send(app, 'GET', '/api/conversations', {})).json()))
    expect(listed.conversations ?? listed).toHaveLength(0)
  })

  it('lets the same origin and a request without Origin through', async () => {
    const { app } = await instance(mode.yaml)
    expect((await send(app, 'POST', '/api/conversations', SAME)).statusCode).toBe(200)
    expect((await send(app, 'POST', '/api/conversations', {})).statusCode).toBe(200)
    expect(
      (await send(app, 'POST', '/api/upload', { ...SAME, ...MULTIPART }, FILE_BODY)).statusCode,
    ).toBe(200)
    expect((await send(app, 'POST', '/api/upload', MULTIPART, FILE_BODY)).statusCode).toBe(200)
  })

  it('judges Origin against X-Forwarded-Host when a proxy sets it', async () => {
    const { app } = await instance(mode.yaml)
    const behind = { host: 'adestia.svc:8730', 'x-forwarded-host': 'adestia.example' }
    expect((await send(app, 'POST', '/api/conversations', { ...behind, origin: 'https://adestia.example' })).statusCode).toBe(200)
    expect((await send(app, 'POST', '/api/conversations', { ...behind, origin: 'https://evil.example' })).statusCode).toBe(403)
    // An Origin equal to the INTERNAL host is not the served host.
    expect((await send(app, 'POST', '/api/conversations', { ...behind, origin: 'http://adestia.svc:8730' })).statusCode).toBe(403)
  })

  it('refuses a null, malformed or port-different Origin', async () => {
    const { app } = await instance(mode.yaml)
    for (const origin of ['null', 'not a url', 'https://adestia.example:9999', 'https://adestia.example.evil.example']) {
      expect((await send(app, 'POST', '/api/conversations', { host: 'adestia.example', origin })).statusCode, origin).toBe(403)
    }
  })

  it('falls back on Sec-Fetch-Site only when there is no Origin', async () => {
    const { app } = await instance(mode.yaml)
    expect((await send(app, 'POST', '/api/conversations', { 'sec-fetch-site': 'cross-site' })).statusCode).toBe(403)
    expect((await send(app, 'POST', '/api/conversations', { 'sec-fetch-site': 'same-origin' })).statusCode).toBe(200)
    expect((await send(app, 'POST', '/api/conversations', { 'sec-fetch-site': 'none' })).statusCode).toBe(200)
    // Origin present and equal wins over a contradictory Sec-Fetch-Site.
    expect((await send(app, 'POST', '/api/conversations', { ...SAME, 'sec-fetch-site': 'cross-site' })).statusCode).toBe(200)
  })

  it('does not touch reads', async () => {
    const { app } = await instance(mode.yaml)
    expect((await send(app, 'GET', '/api/conversations', FOREIGN)).statusCode).toBe(200)
  })

  it('still welcomes /mcp and /callback peers, which carry no Origin', async () => {
    const { app } = await instance(mode.yaml)
    // Not the guard's 403: /mcp answers its own 401 to an unauthenticated peer
    // here, and /callback its own answer to a ping.
    const mcp = await app.inject({ method: 'POST', url: '/mcp', payload: { jsonrpc: '2.0', id: 1, method: 'ping' } })
    expect(mcp.statusCode).not.toBe(403)
    const callback = await app.inject({ method: 'POST', url: '/callback', payload: { from: 'nobody', job_id: 'job-1' } })
    expect(callback.statusCode).not.toBe(403)
  })
})

describe('mode oidc: POST /auth/logout', () => {
  it('refuses a foreign page, and signs out for the same origin or no Origin', async () => {
    const { app } = await instance(OIDC)
    const foreign = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      headers: { origin: 'https://evil.example', host: 'adestia.example' },
    })
    expect(foreign.statusCode).toBe(403)
    expect(foreign.headers['set-cookie']).toBeUndefined()
    const crossSite = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      headers: { 'sec-fetch-site': 'cross-site' },
    })
    expect(crossSite.statusCode).toBe(403)
    const same = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      headers: { origin: 'https://adestia.example', host: 'adestia.example' },
    })
    expect(same.statusCode).toBe(200)
    expect((await app.inject({ method: 'POST', url: '/auth/logout' })).statusCode).toBe(200)
  })
})
