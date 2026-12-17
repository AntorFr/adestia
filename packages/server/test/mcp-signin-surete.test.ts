/**
 * Safety of the end of an MCP `signIn: oauth` connection, from the criterion:
 * the callback page escapes what it receives, and the return is accepted only
 * from the identity that began. Real app and routes; only the authorization
 * server is faked through the injected fetch.
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { buildApp } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import { McpSignIn } from '../src/mcp-signin.js'
import { RESULT, ScriptedDriver } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

const config = (dataDir: string, auth: string) =>
  parseConfig(`
auth:
${auth}
dataDir: ${dataDir}
mcp:
  servers:
    - name: home-assistant
      url: https://ha.example/
      identity: user
      signIn: oauth
`)

function idp() {
  const log = { tokenCalls: 0 }
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith('/.well-known/oauth-protected-resource')) {
      return json({ resource: 'https://ha.example/', authorization_servers: ['https://ha.example/'] })
    }
    if (url.endsWith('/.well-known/oauth-authorization-server')) {
      return json({
        authorization_endpoint: 'https://ha.example/idp/auth',
        token_endpoint: 'https://ha.example/idp/token',
        registration_endpoint: 'https://ha.example/idp/register',
      })
    }
    if (url.endsWith('/idp/register')) return json({ client_id: 'c' }, 201)
    if (url.endsWith('/idp/token')) {
      log.tokenCalls += 1
      const body = new URLSearchParams(String(init?.body))
      if (body.get('code') === 'throw') throw new Error('<img src=x onerror=alert(1)></script>')
      if (body.get('code') !== 'good-code') return json({ error: 'invalid_grant' }, 400)
      return json({ access_token: 'a', refresh_token: 'r', expires_in: 3600 })
    }
    return json({ error: 'nf' }, 404)
  }) as typeof fetch
  return { fetchImpl, log }
}

async function boot(auth: string) {
  const dataDir = await tmpDir('adestia-surete-')
  const server = idp()
  const app = await buildApp({
    config: config(dataDir, auth),
    driver: new ScriptedDriver([RESULT]),
    plugins: [],
    pluginProblems: [],
    mcpSignIn: new McpSignIn(dataDir, server.fetchImpl),
  })
  return { app, dataDir, ...server }
}

const PROXY = '  mode: proxy'
const as = (user: string) => ({ 'remote-user': user })

async function begin(app: Awaited<ReturnType<typeof boot>>['app'], user: string) {
  const start = await app.inject({ method: 'GET', url: '/api/mcp/signin/home-assistant', headers: as(user) })
  expect(start.statusCode).toBe(302)
  return new URL(String(start.headers.location)).searchParams.get('state')!
}

async function keyFiles(dataDir: string) {
  try {
    return await readFile(join(dataDir, 'mcp-signin.json'), 'utf8')
  } catch {
    return ''
  }
}

describe('the end page escapes what it receives', () => {
  const PAYLOAD = '<img src=x onerror=alert(1)></script>'

  it('error param: escaped, no tag added, no second </script>', async () => {
    const { app } = await boot('  mode: none')
    const res = await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/callback?error=${encodeURIComponent(PAYLOAD)}`,
    })
    expect(res.body).toContain('&#60;img src=x onerror=alert(1)&#62;&#60;/script&#62;')
    expect(res.body).not.toContain('<img')
    expect(res.body.match(/<\/script>/g)).toHaveLength(1)
    expect(res.body.match(/<script>/g)).toHaveLength(1)
    await app.close()
  })

  it('error repeated (array) and quotes/ampersands are escaped too', async () => {
    const { app } = await boot('  mode: none')
    const res = await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/callback?error=${encodeURIComponent('"><b>')}&error=${encodeURIComponent("'&x")}`,
    })
    expect(res.body).not.toContain('<b>')
    expect(res.body).toContain('&#34;&#62;&#60;b&#62;')
    expect(res.body).toContain('&#39;&#38;x')
    await app.close()
  })

  it('refused exchange text is escaped', async () => {
    const { app } = await boot('  mode: none')
    const start = await app.inject({ method: 'GET', url: '/api/mcp/signin/home-assistant' })
    const state = new URL(String(start.headers.location)).searchParams.get('state')!
    const res = await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/callback?state=${state}&code=throw`,
    })
    expect(res.body).not.toContain('<img')
    expect(res.body.match(/<\/script>/g)).toHaveLength(1)
    expect(res.body).toContain('Connexion échouée')
    expect(res.body).toContain('the token exchange failed: &#60;img src=x onerror=alert(1)&#62;&#60;/script&#62;')
    await app.close()
  })
})

describe('the return is accepted only from who began', () => {
  it('proxy: A begins, B returns with A’s state and a valid code → refusal, no key, no token call', async () => {
    const { app, dataDir, log } = await boot(PROXY)
    const state = await begin(app, 'alice')
    const callsBefore = log.tokenCalls
    const res = await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/callback?state=${state}&code=good-code`,
      headers: as('bob'),
    })
    expect(res.body).toContain('Connexion échouée')
    expect(res.body).not.toContain('Connecté')
    expect(log.tokenCalls).toBe(callsBefore)
    expect(await keyFiles(dataDir)).not.toMatch(/alice|bob|"r"|refresh/)
    const list = await app.inject({ method: 'GET', url: '/api/mcp/servers', headers: as('alice') })
    expect(list.body).not.toContain('"connected":true')
    await app.close()
  })

  it('proxy: A begins and finishes → connected, as before (also after B’s refused try)', async () => {
    const { app, dataDir, log } = await boot(PROXY)
    const state = await begin(app, 'alice')
    await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/callback?state=${state}&code=good-code`,
      headers: as('bob'),
    })
    const ok = await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/callback?state=${state}&code=good-code`,
      headers: as('alice'),
    })
    expect(ok.body).toContain('Connecté')
    expect(log.tokenCalls).toBe(1)
    expect(await keyFiles(dataDir)).toContain('r')
    await app.close()
  })

  it('none mode: begin and finish unchanged', async () => {
    const { app, log } = await boot('  mode: none')
    const start = await app.inject({ method: 'GET', url: '/api/mcp/signin/home-assistant' })
    const state = new URL(String(start.headers.location)).searchParams.get('state')!
    const ok = await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/callback?state=${state}&code=good-code`,
    })
    expect(ok.body).toContain('Connecté')
    expect(log.tokenCalls).toBe(1)
    await app.close()
  })

  it('service: a stranger caller is refused without touching the token endpoint; omitted caller is the in-process path', async () => {
    const dataDir = await tmpDir('adestia-surete-svc-')
    const server = idp()
    const service = new McpSignIn(dataDir, server.fetchImpl)
    const hа = { name: 'home-assistant', url: 'https://ha.example/', identity: 'user', signIn: 'oauth' } as const
    const begun = await service.begin(hа, 'alice', 'https://x.example', 'X')
    if ('problem' in begun) throw new Error(begun.problem)
    const state = new URL(begun.authorizeUrl).searchParams.get('state')!
    expect(await service.complete(state, 'good-code', 'bob')).toMatchObject({ problem: expect.any(String) })
    expect(server.log.tokenCalls).toBe(0)
    expect(await service.connected('home-assistant', 'bob')).toBe(false)
    expect(await service.connected('home-assistant', 'alice')).toBe(false)
    expect(await service.complete(state, 'good-code', 'alice')).toEqual({
      server: 'home-assistant',
      userId: 'alice',
    })
  })
})
