/**
 * Feature adestia-plugin-acces-mcp, criterion 6, from the door a person uses:
 * "the return page publishes the outcome on `adestia.mcp-signin`, with the name
 * of the server, on success as on failure". Here the failures that are not a
 * refused code exchange: the provider's `error=access_denied`, and a return
 * with a state but no code. The server is known (the person began its sign-in).
 * Real app, real routes, real McpSignIn; only the authorization server is faked.
 */

import { afterEach, describe, expect, it } from 'vitest'

import { buildApp } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import { McpSignIn } from '../src/mcp-signin.js'
import { RESULT, ScriptedDriver } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const idp = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input)
  if (url.endsWith('/.well-known/oauth-authorization-server')) {
    return json({
      authorization_endpoint: 'https://gw.example/idp/auth',
      token_endpoint: 'https://gw.example/idp/token',
      registration_endpoint: 'https://gw.example/idp/register',
    })
  }
  if (url.endsWith('/idp/register')) return json({ client_id: 'shared' }, 201)
  if (url.endsWith('/idp/token')) {
    const body = new URLSearchParams(String(init?.body))
    if (body.get('grant_type') === 'authorization_code' && body.get('code') === 'good') {
      return json({ access_token: 'a', refresh_token: 'r', expires_in: 3600 })
    }
    return json({ error: 'invalid_grant' }, 400)
  }
  return json({}, 404)
}) as typeof fetch

async function boot() {
  const dataDir = await tmpDir('adestia-annonce-')
  const config = parseConfig(`
auth:
  mode: proxy
dataDir: ${dataDir}
mcp:
  servers:
    - name: srv-s
      url: https://gw.example/s/mcp
      identity: user
      signIn: oauth
    - name: srv-t
      url: https://gw.example/t/mcp
      identity: user
      signIn: oauth
`)
  return buildApp({
    config,
    driver: new ScriptedDriver([RESULT]),
    plugins: [],
    pluginProblems: [],
    mcpSignIn: new McpSignIn(dataDir, idp),
  })
}
type App = Awaited<ReturnType<typeof boot>>

const as = (user: string) => ({ 'remote-user': user })

async function begin(app: App, server: string, user: string): Promise<string> {
  const start = await app.inject({ method: 'GET', url: `/api/mcp/signin/${server}`, headers: as(user) })
  expect(start.statusCode).toBe(302)
  return new URL(String(start.headers.location)).searchParams.get('state')!
}
const back = (app: App, user: string, query: string) =>
  app.inject({ method: 'GET', url: `/api/mcp/signin/callback?${query}`, headers: as(user) })

const announcesServer = (html: string, name: string) =>
  new RegExp(`server['"]?\\s*:\\s*['"]${name}['"]`).test(html)
const announcesNotOk = (html: string) => /ok['"]?\s*:\s*false/.test(html)

describe('E-10 sign-in return page: the server is named when the sign-in fails without a code exchange', () => {
  it('provider refusal error=access_denied: announced on the channel as not ok, with the server name', async () => {
    const app = await boot()
    const state = await begin(app, 'srv-s', 'lea')
    const page = await back(app, 'lea', `state=${state}&error=access_denied`)
    expect(page.statusCode).toBe(200)
    expect(page.body).toContain('adestia.mcp-signin')
    expect(announcesNotOk(page.body)).toBe(true)
    expect(announcesServer(page.body, 'srv-s')).toBe(true)
    await app.close()
  })

  it('the name is the server that was begun, not another: srv-t begun, srv-t announced', async () => {
    const app = await boot()
    const state = await begin(app, 'srv-t', 'lea')
    const page = await back(app, 'lea', `state=${state}&error=access_denied`)
    expect(announcesServer(page.body, 'srv-t')).toBe(true)
    expect(announcesServer(page.body, 'srv-s')).toBe(false)
    await app.close()
  })

  it('a return with the state but no code: announced as not ok, with the server name', async () => {
    const app = await boot()
    const state = await begin(app, 'srv-s', 'lea')
    const page = await back(app, 'lea', `state=${state}`)
    expect(page.body).toContain('adestia.mcp-signin')
    expect(announcesNotOk(page.body)).toBe(true)
    expect(announcesServer(page.body, 'srv-s')).toBe(true)
    await app.close()
  })

  it('a hostile error text with a known server still names the server and adds no tag', async () => {
    const app = await boot()
    const state = await begin(app, 'srv-s', 'lea')
    const page = await back(app, 'lea', `state=${state}&error=${encodeURIComponent('<img src=x onerror=alert(1)>')}`)
    expect(announcesServer(page.body, 'srv-s')).toBe(true)
    expect(page.body).not.toContain('<img')
    await app.close()
  })

  it('control: a success still names the server and says ok', async () => {
    const app = await boot()
    const state = await begin(app, 'srv-s', 'lea')
    const page = await back(app, 'lea', `state=${state}&code=good`)
    expect(announcesServer(page.body, 'srv-s')).toBe(true)
    expect(/ok['"]?\s*:\s*true/.test(page.body)).toBe(true)
    await app.close()
  })
})
