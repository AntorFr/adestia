/**
 * What a plugin may do as its caller on an MCP server (`mcpAccess`), from the
 * criterion: declared by NAME, the caller's own token, nothing for an
 * undeclared server or a plugin that declares nothing, a degraded problem for
 * a bad declaration, and no core route that hands a token out.
 * Real app and routes; only the authorization server is faked (injected fetch).
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { parsePluginManifest } from '@antorfr/adestia-schemas'

import { buildApp } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import type { DiscoveredPlugin } from '../src/extensions.js'
import { McpSignIn } from '../src/mcp-signin.js'
import { RESULT, ScriptedDriver } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

let issued = 0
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
    if (body.get('grant_type') === 'authorization_code' && body.get('code') !== 'good') {
      return json({ error: 'invalid_grant' }, 400)
    }
    issued += 1
    return json({ access_token: `TOK-${issued}`, refresh_token: `REF-${issued}`, expires_in: 3600 })
  }
  return json({}, 404)
}) as typeof fetch

const SERVERS = `
    - name: srv-s
      url: https://gw.example/s/mcp
      identity: user
      signIn: oauth
    - name: srv-t
      url: https://gw.example/t/mcp
      identity: user
      signIn: oauth
    - name: plain
      url: https://gw.example/plain/mcp
`

async function boot(declares: Record<string, string[] | undefined>, auth = 'mode: proxy') {
  const dataDir = await tmpDir('adestia-mcp-access-')
  const plugins: DiscoveredPlugin[] = []
  for (const [id, mcpAccess] of Object.entries(declares)) {
    const dir = join(dataDir, 'plugins', id)
    await mkdir(dir, { recursive: true })
    await writeFile(
      join(dir, 'api.mjs'),
      `export default async function api(app, opts) {
         app.get('/has', async () => ({ has: typeof opts.mcpAccess }))
         app.get('/access/:name', async (request) => (await opts.mcpAccess(request, request.params.name)) ?? { none: true })
       }\n`,
    )
    plugins.push({
      dir,
      active: true,
      manifest: { schemaVersion: 1, id, kind: 'feature', description: '', api: './api.mjs', ...(mcpAccess ? { mcpAccess } : {}) },
    } as unknown as DiscoveredPlugin)
  }
  const app = await buildApp({
    config: parseConfig(`
auth:
  ${auth}
dataDir: ${dataDir}
mcp:
  servers:${SERVERS}`),
    driver: new ScriptedDriver([RESULT]),
    plugins,
    pluginProblems: [],
    mcpSignIn: new McpSignIn(dataDir, idp),
  })
  return app
}

type App = Awaited<ReturnType<typeof boot>>
const as = (user: string) => ({ 'remote-user': user })
const access = async (app: App, plugin: string, server: string, user: string) =>
  (await app.inject({ method: 'GET', url: `/api/plugin/${plugin}/access/${server}`, headers: as(user) })).json()
async function connect(app: App, server: string, user: string) {
  const start = await app.inject({ method: 'GET', url: `/api/mcp/signin/${server}`, headers: as(user) })
  const state = new URL(String(start.headers.location)).searchParams.get('state')!
  const back = await app.inject({
    method: 'GET',
    url: `/api/mcp/signin/callback?state=${state}&code=good`,
    headers: as(user),
  })
  expect(back.statusCode).toBe(200)
}

describe('a plugin that declares a server', () => {
  it('gets nothing before the caller connects, then the URL and the caller’s token', async () => {
    const app = await boot({ probe: ['srv-s'] })
    expect(await access(app, 'probe', 'srv-s', 'alice')).toEqual({ none: true })
    await connect(app, 'srv-s', 'alice')
    expect(await access(app, 'probe', 'srv-s', 'alice')).toEqual({
      url: 'https://gw.example/s/mcp',
      token: expect.stringMatching(/^TOK-\d+$/),
    })
    await app.close()
  })

  it('gets nothing for T it did not declare, though the caller is connected to T', async () => {
    const app = await boot({ probe: ['srv-s'] })
    await connect(app, 'srv-t', 'alice')
    await connect(app, 'srv-s', 'alice')
    expect(await access(app, 'probe', 'srv-t', 'alice')).toEqual({ none: true })
    await app.close()
  })

  it('gets nothing for a declared server without signIn oauth, or one that does not exist', async () => {
    const app = await boot({ probe: ['plain', 'ghost'] })
    expect(await access(app, 'probe', 'plain', 'alice')).toEqual({ none: true })
    expect(await access(app, 'probe', 'ghost', 'alice')).toEqual({ none: true })
    await app.close()
  })

  it('gives each of two callers their own token, and nothing to the one not connected', async () => {
    const app = await boot({ probe: ['srv-s'] })
    await connect(app, 'srv-s', 'alice')
    expect(await access(app, 'probe', 'srv-s', 'bob')).toEqual({ none: true })
    await connect(app, 'srv-s', 'bob')
    const a = await access(app, 'probe', 'srv-s', 'alice')
    const b = await access(app, 'probe', 'srv-s', 'bob')
    expect(a.token).toMatch(/^TOK-/)
    expect(b.token).toMatch(/^TOK-/)
    expect(a.token).not.toBe(b.token)
    await app.close()
  })

  it('is scoped per plugin: another plugin declaring only T cannot reach S', async () => {
    const app = await boot({ one: ['srv-s'], two: ['srv-t'] })
    await connect(app, 'srv-s', 'alice')
    await connect(app, 'srv-t', 'alice')
    expect((await access(app, 'one', 'srv-s', 'alice')).token).toMatch(/^TOK-/)
    expect(await access(app, 'two', 'srv-s', 'alice')).toEqual({ none: true })
    expect((await access(app, 'two', 'srv-t', 'alice')).token).toMatch(/^TOK-/)
    await app.close()
  })
})

describe('a plugin that declares nothing', () => {
  it('is handed no access at all, not even a function that answers undefined', async () => {
    const app = await boot({ silent: undefined, empty: [] })
    for (const id of ['silent', 'empty']) {
      expect((await app.inject({ method: 'GET', url: `/api/plugin/${id}/has`, headers: as('alice') })).json()).toEqual({ has: 'undefined' })
    }
    expect((await app.inject({ method: 'GET', url: '/api/plugin/silent/has', headers: as('alice') })).statusCode).toBe(200)
    await app.close()
  })

  it('the plugin that declares gets a function', async () => {
    const app = await boot({ probe: ['srv-s'] })
    expect((await app.inject({ method: 'GET', url: '/api/plugin/probe/has', headers: as('alice') })).json()).toEqual({ has: 'function' })
    await app.close()
  })
})

describe('a bad declaration', () => {
  it('mounts, and says degraded missing-mcp-server / mcp-server-not-oauth with the name', async () => {
    const app = await boot({ probe: ['ghost', 'plain', 'srv-s'] })
    expect((await app.inject({ method: 'GET', url: '/api/plugin/probe/has', headers: as('alice') })).statusCode).toBe(200)
    const info = (await app.inject({ method: 'GET', url: '/api/instance', headers: as('alice') })).json()
    const mine = info.pluginProblems.filter((p: { id: string }) => p.id === 'probe')
    expect(mine).toHaveLength(2)
    expect(mine).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ severity: 'degraded', code: 'missing-mcp-server', params: { name: 'ghost' } }),
        expect.objectContaining({ severity: 'degraded', code: 'mcp-server-not-oauth', params: { name: 'plain' } }),
      ]),
    )
    await app.close()
  })

  it('a good declaration raises no problem', async () => {
    const app = await boot({ probe: ['srv-s'] })
    const info = (await app.inject({ method: 'GET', url: '/api/instance', headers: as('alice') })).json()
    expect(info.pluginProblems).toEqual([])
    await app.close()
  })
})

describe('the manifest field', () => {
  const parse = (mcpAccess: unknown) =>
    parsePluginManifest({ schemaVersion: 1, id: 'p', kind: 'feature', description: 'd', mcpAccess }, 'p')
  it('keeps a list of names', () => {
    expect(parse(['a', 'b']).mcpAccess).toEqual(['a', 'b'])
  })
  it('accepts a manifest without it', () => {
    expect(parsePluginManifest({ schemaVersion: 1, id: 'p', kind: 'feature', description: 'd' }, 'p')).not.toHaveProperty('mcpAccess')
  })
  for (const [name, value] of [
    ['a string', 'srv-s'],
    ['an object', { a: 1 }],
    ['a number', 3],
    ['null', null],
    ['a list with a number', ['a', 1]],
    ['a list with an object (the shape of mcpServers)', [{ name: 'a', url: 'https://x' }]],
  ] as const) {
    it(`refuses ${name}`, () => {
      expect(() => parse(value)).toThrow(/mcpAccess/)
    })
  }
})

describe('the core never returns a token', () => {
  it('no core route answers with a token or a refresh token', async () => {
    const app = await boot({ probe: ['srv-s'] })
    await connect(app, 'srv-s', 'alice')
    const seen: string[] = []
    for (const url of [
      '/api/instance',
      '/api/mcp/status',
      '/api/mcp/servers',
      '/api/mcp/connections',
      '/api/mcp/signin/srv-s',
      '/api/health',
    ]) {
      const res = await app.inject({ method: 'GET', url, headers: as('alice') })
      seen.push(`${url} ${res.statusCode} ${JSON.stringify(res.headers)} ${res.body}`)
    }
    const all = seen.join('\n')
    expect(all).not.toMatch(/TOK-\d/)
    expect(all).not.toMatch(/REF-\d/)
    await app.close()
  })
})
