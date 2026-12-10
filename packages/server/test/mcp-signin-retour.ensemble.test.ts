/**
 * Feature adestia-connexion-mcp-surete, seen from the door a person uses: the
 * sign-in routes of an `identity: user`, `signIn: oauth` MCP server, then a turn.
 * Real app, real routes, real McpSignIn on a real data directory; only the
 * authorization server is faked, through the injected fetch.
 *
 * Need (Livre, critère de sortie), written by Monsieur:
 * 1. `GET /api/mcp/signin/callback?error=<img src=x onerror=alert(1)></script>`
 *    renders a page where that text appears escaped (`&#60;img`), with no tag
 *    added and no second `</script>`; same for the text of a refused exchange.
 * 2. In `proxy` mode, A begins `/api/mcp/signin/<server>`; B reaches the return
 *    with A's state and a valid code: the page says the refusal and no key is
 *    written, neither under A nor under B.
 * 3. A begins and ends: connected as before; in `none` mode nothing changes.
 */

import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { buildApp } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import { McpSignIn } from '../src/mcp-signin.js'
import { RESULT, ScriptedDriver } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

const PAYLOAD = '<img src=x onerror=alert(1)></script>'

const config = (dataDir: string, mode: 'proxy' | 'none') =>
  parseConfig(`
auth:
  mode: ${mode}
dataDir: ${dataDir}
mcp:
  servers:
    - name: home-assistant
      url: https://gw.example/ha/
      identity: user
      signIn: oauth
`)

/** An authorization server: `good-code` is valid, `evil-code` is refused with a hostile text. */
function idp(tokenPath = '/idp/token') {
  const tokenUrl = `https://gw.example${tokenPath}`
  const log = { exchanges: 0 }
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    if (url === 'https://gw.example/.well-known/oauth-authorization-server') {
      return json({
        authorization_endpoint: 'https://gw.example/idp/auth',
        token_endpoint: tokenUrl,
        registration_endpoint: 'https://gw.example/idp/register',
      })
    }
    if (url === 'https://gw.example/idp/register') return json({ client_id: 'shared' }, 201)
    if (url.startsWith('https://gw.example/idp/token')) {
      const body = new URLSearchParams(String(init?.body))
      if (body.get('grant_type') === 'authorization_code') {
        log.exchanges += 1
        if (body.get('code') === 'good-code') {
          return json({ access_token: 'access-1', refresh_token: 'refresh-of-the-code', expires_in: 3600 })
        }
        return json({ error: 'invalid_grant', error_description: PAYLOAD }, 400)
      }
      if (body.get('refresh_token') === 'refresh-of-the-code') {
        return json({ access_token: 'access-2', refresh_token: 'refresh-rotated', expires_in: 3600 })
      }
      return json({ error: 'invalid_grant' }, 400)
    }
    return json({ error: 'not found' }, 404)
  }) as typeof fetch
  return { fetchImpl, log }
}

async function boot(dataDir: string, mode: 'proxy' | 'none', fetchImpl: typeof fetch) {
  const driver = new ScriptedDriver([RESULT])
  const app = await buildApp({
    config: config(dataDir, mode),
    driver,
    plugins: [],
    pluginProblems: [],
    mcpSignIn: new McpSignIn(dataDir, fetchImpl),
  })
  return { app, driver }
}

type App = Awaited<ReturnType<typeof boot>>['app']

const as = (user: string) => ({ 'remote-user': user })

async function begin(app: App, user: string): Promise<string> {
  const start = await app.inject({ method: 'GET', url: '/api/mcp/signin/home-assistant', headers: as(user) })
  expect(start.statusCode).toBe(302)
  return new URL(String(start.headers.location)).searchParams.get('state')!
}

const back = (app: App, user: string, query: string) =>
  app.inject({ method: 'GET', url: `/api/mcp/signin/callback?${query}`, headers: as(user) })

const keyFile = async (dataDir: string): Promise<string> => {
  const path = join(dataDir, 'mcp-signin.json')
  return existsSync(path) ? readFile(path, 'utf8') : ''
}

const scriptClosings = (html: string) => html.split('</script>').length - 1

describe('E-10 sign-in return page: nothing received becomes markup', () => {
  it('the provider’s `error` shows escaped, with no tag added and no second </script>', async () => {
    const dataDir = await tmpDir('adestia-retour-')
    const { app } = await boot(dataDir, 'proxy', idp().fetchImpl)
    const page = await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/callback?error=${encodeURIComponent(PAYLOAD)}`,
      headers: as('alice'),
    })
    expect(page.statusCode).toBe(200)
    expect(page.body).toContain('&#60;img')
    expect(page.body).not.toContain('<img')
    expect(scriptClosings(page.body)).toBe(1)
    await app.close()
  })

  it('quotes, ampersands and angle brackets of `error` are all neutralised', async () => {
    const dataDir = await tmpDir('adestia-retour-')
    const { app } = await boot(dataDir, 'proxy', idp().fetchImpl)
    const page = await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/callback?error=${encodeURIComponent(`"><svg onload=alert(2)>'&amp;`)}`,
      headers: as('alice'),
    })
    expect(page.body).not.toContain('<svg')
    expect(page.body).toContain('&#60;svg')
    expect(scriptClosings(page.body)).toBe(1)
    await app.close()
  })

  it('a benign `error` is still shown as text', async () => {
    const dataDir = await tmpDir('adestia-retour-')
    const { app } = await boot(dataDir, 'proxy', idp().fetchImpl)
    const page = await app.inject({
      method: 'GET',
      url: '/api/mcp/signin/callback?error=access_denied',
      headers: as('alice'),
    })
    expect(page.body).toContain('access_denied')
    expect(page.body).not.toContain('Connecté')
    await app.close()
  })

  it('the text of a refused exchange is escaped too', async () => {
    const dataDir = await tmpDir('adestia-retour-')
    const { app } = await boot(dataDir, 'proxy', idp().fetchImpl)
    const state = await begin(app, 'alice')
    const page = await back(app, 'alice', `state=${state}&code=evil-code`)
    expect(page.body).not.toContain('<img')
    expect(page.body).not.toContain('Connecté')
    expect(scriptClosings(page.body)).toBe(1)
    expect(await keyFile(dataDir)).not.toMatch(/refresh-/)
    await app.close()
  })
})

describe('E-10 sign-in return: only the identity that began may end', () => {
  it('B arriving with A’s state and a valid code is refused and nothing is written', async () => {
    const dataDir = await tmpDir('adestia-retour-')
    const provider = idp()
    const { app, driver } = await boot(dataDir, 'proxy', provider.fetchImpl)
    const state = await begin(app, 'alice')
    const page = await back(app, 'bob', `state=${state}&code=good-code`)

    expect(page.body).not.toContain('Connecté')
    expect(await keyFile(dataDir)).not.toMatch(/refresh-/)

    // Neither A nor B acts with the server afterwards.
    await app.inject({ method: 'POST', url: '/api/turn', headers: as('alice'), payload: { prompt: 'bonjour' } })
    await app.inject({ method: 'POST', url: '/api/turn', headers: as('bob'), payload: { prompt: 'bonjour' } })
    expect(driver.requests.map((request) => request.serverTokens ?? {})).toEqual([{}, {}])
    await app.close()
  })

  it('the refusal leaves A’s pending sign-in intact: A then ends it and is connected as A only', async () => {
    const dataDir = await tmpDir('adestia-retour-')
    const { app, driver } = await boot(dataDir, 'proxy', idp().fetchImpl)
    const state = await begin(app, 'alice')
    await back(app, 'bob', `state=${state}&code=good-code`)

    const own = await back(app, 'alice', `state=${state}&code=good-code`)
    expect(own.body).toContain('Connecté')

    await app.inject({ method: 'POST', url: '/api/turn', headers: as('bob'), payload: { prompt: 'bonjour' } })
    await app.inject({ method: 'POST', url: '/api/turn', headers: as('alice'), payload: { prompt: 'bonjour' } })
    expect(driver.requests[0]!.serverTokens ?? {}).toEqual({})
    expect(driver.requests[1]!.serverTokens).toEqual({ 'home-assistant': 'access-2' })
    await app.close()
  })

  it('B’s refusal is not decided by the authorization server: no code is exchanged for B', async () => {
    const dataDir = await tmpDir('adestia-retour-')
    const provider = idp()
    const { app } = await boot(dataDir, 'proxy', provider.fetchImpl)
    const state = await begin(app, 'alice')
    await back(app, 'bob', `state=${state}&code=good-code`)
    expect(provider.log.exchanges).toBe(0)
    await app.close()
  })

  it('a return with no identity at all writes no key', async () => {
    const dataDir = await tmpDir('adestia-retour-')
    const { app } = await boot(dataDir, 'proxy', idp().fetchImpl)
    const state = await begin(app, 'alice')
    const page = await app.inject({ method: 'GET', url: `/api/mcp/signin/callback?state=${state}&code=good-code` })
    expect(page.body).not.toContain('Connecté')
    expect(await keyFile(dataDir)).not.toMatch(/refresh-/)
    await app.close()
  })
})

describe('E-10 sign-in return: who begins and ends is connected as before', () => {
  it('proxy mode: A begins and ends, A’s turn reaches the server with A’s token', async () => {
    const dataDir = await tmpDir('adestia-retour-')
    const { app, driver } = await boot(dataDir, 'proxy', idp().fetchImpl)
    const state = await begin(app, 'alice')
    const page = await back(app, 'alice', `state=${state}&code=good-code`)
    expect(page.body).toContain('Connecté')
    await app.inject({ method: 'POST', url: '/api/turn', headers: as('alice'), payload: { prompt: 'bonjour' } })
    expect(driver.requests[0]!.serverTokens).toEqual({ 'home-assistant': 'access-2' })
    await app.close()
  })

  it('none mode: nothing changes, the single person connects and the turn reaches the server', async () => {
    const dataDir = await tmpDir('adestia-retour-')
    const { app, driver } = await boot(dataDir, 'none', idp().fetchImpl)
    const start = await app.inject({ method: 'GET', url: '/api/mcp/signin/home-assistant' })
    const state = new URL(String(start.headers.location)).searchParams.get('state')!
    const page = await app.inject({ method: 'GET', url: `/api/mcp/signin/callback?state=${state}&code=good-code` })
    expect(page.body).toContain('Connecté')
    await app.inject({ method: 'POST', url: '/api/turn', payload: { prompt: 'bonjour' } })
    expect(driver.requests[0]!.serverTokens).toEqual({ 'home-assistant': 'access-2' })
    await app.close()
  })
})
