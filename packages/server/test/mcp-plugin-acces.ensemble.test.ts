/**
 * Feature adestia-plugin-acces-mcp, seen from the doors a plugin author and a
 * person use: a plugin route that asks `opts.mcpAccess(request, server)`, the
 * sign-in routes, `/api/instance` problems, and every route of the core.
 * Real app, real routes, real McpSignIn on a real data directory; only the
 * authorization server is faked, through the injected fetch.
 * Expectations come from docs/systemes/plugins.md (B-MCP step 5) and docs/systemes/plugins/extensions.md
 * (Per-person MCP sign-in, Plugin and its data, Rules of access).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { buildApp } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import { discoverPlugins } from '../src/extensions.js'
import { McpSignIn } from '../src/mcp-signin.js'
import { RESULT, ScriptedDriver } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** An authorization server: code `good-<who>` is valid and mints the access token `ACCESS-<who>`. */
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
    if (body.get('grant_type') === 'authorization_code') {
      const code = body.get('code') ?? ''
      if (!code.startsWith('good-')) return json({ error: 'invalid_grant', error_description: 'refused <b>x</b>' }, 400)
      const who = code.slice(5)
      return json({ access_token: `ACCESS-${who}`, refresh_token: `REFRESH-${who}`, expires_in: 3600 })
    }
    const refresh = body.get('refresh_token') ?? ''
    return json({ access_token: `ACCESS-${refresh.slice(8)}`, refresh_token: refresh, expires_in: 3600 })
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
      identity: user
`

const API = `export default async function api(app, opts) {
  app.get('/access/:name', async (request) => (await opts.mcpAccess(request, request.params.name)) ?? { none: true })
  app.get('/kind', async () => ({ kind: typeof opts.mcpAccess }))
}\n`

async function boot(plugins: Record<string, Record<string, unknown>>, mode: 'proxy' | 'none' = 'proxy') {
  const dataDir = await tmpDir('adestia-plugin-acces-')
  const root = join(dataDir, 'plugins')
  for (const [id, extra] of Object.entries(plugins)) {
    await mkdir(join(root, id), { recursive: true })
    await writeFile(
      join(root, id, 'adestia-plugin.json'),
      JSON.stringify({ schemaVersion: 1, id, kind: 'feature', description: id, api: './api.mjs', ...extra }),
    )
    await writeFile(join(root, id, 'api.mjs'), API)
  }
  const source = `auth:\n  mode: ${mode}\ndataDir: ${dataDir}\nextensions:\n  pluginsDir: ${root}\n  features: [${Object.keys(plugins).join(', ')}]\nmcp:\n  servers:${SERVERS}`
  const config = parseConfig(source)
  const found = await discoverPlugins([root], config.extensions, new Map())
  const app = await buildApp({
    config,
    driver: new ScriptedDriver([RESULT]),
    plugins: found.plugins,
    pluginProblems: found.problems,
    mcpSignIn: new McpSignIn(dataDir, idp),
  })
  return { app, dataDir, found }
}

type App = Awaited<ReturnType<typeof boot>>['app']
const as = (user: string) => ({ 'remote-user': user })
const access = async (app: App, plugin: string, server: string, user: string) =>
  (await app.inject({ method: 'GET', url: `/api/plugin/${plugin}/access/${server}`, headers: as(user) })).json()

async function begin(app: App, server: string, user: string, query = '') {
  const start = await app.inject({ method: 'GET', url: `/api/mcp/signin/${server}${query}`, headers: as(user) })
  expect(start.statusCode).toBe(302)
  return new URL(String(start.headers.location)).searchParams.get('state')!
}
const finish = (app: App, user: string, query: string) =>
  app.inject({ method: 'GET', url: `/api/mcp/signin/callback?${query}`, headers: as(user) })
async function connect(app: App, server: string, user: string) {
  const state = await begin(app, server, user)
  const back = await finish(app, user, `state=${state}&code=good-${user}`)
  expect(back.statusCode).toBe(200)
}

describe('a plugin acts with the caller’s own connection, for the servers it declares', () => {
  it('nominal: S declared, Léa connected to S → S’s address and Léa’s token; before she connects → undefined', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    expect(await access(app, 'alpha', 'srv-s', 'lea')).toEqual({ none: true })
    await connect(app, 'srv-s', 'lea')
    expect(await access(app, 'alpha', 'srv-s', 'lea')).toEqual({ url: 'https://gw.example/s/mcp', token: 'ACCESS-lea' })
  })

  it('a server not declared gets nothing, though the caller is connected to it', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    await connect(app, 'srv-s', 'lea')
    await connect(app, 'srv-t', 'lea')
    expect(await access(app, 'alpha', 'srv-t', 'lea')).toEqual({ none: true })
    expect(await access(app, 'alpha', 'unknown', 'lea')).toEqual({ none: true })
  })

  it('a plugin that declares nothing gets no mcpAccess function at all', async () => {
    const { app } = await boot({ beta: {}, gamma: { mcpAccess: [] } })
    await connect(app, 'srv-s', 'lea')
    const kind = async (id: string) => (await app.inject({ method: 'GET', url: `/api/plugin/${id}/kind`, headers: as('lea') })).json()
    expect(await kind('beta')).toEqual({ kind: 'undefined' })
    expect(await kind('gamma')).toEqual({ kind: 'undefined' })
  })

  it('a plugin gets nothing from another plugin’s declaration', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] }, delta: { mcpAccess: ['srv-t'] } })
    await connect(app, 'srv-s', 'lea')
    expect(await access(app, 'alpha', 'srv-s', 'lea')).toMatchObject({ token: 'ACCESS-lea' })
    expect(await access(app, 'delta', 'srv-s', 'lea')).toEqual({ none: true })
  })

  it('two callers in proxy mode each get their own token, never the other’s', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    await connect(app, 'srv-s', 'lea')
    expect(await access(app, 'alpha', 'srv-s', 'noe')).toEqual({ none: true })
    await connect(app, 'srv-s', 'noe')
    expect(await access(app, 'alpha', 'srv-s', 'lea')).toEqual({ url: 'https://gw.example/s/mcp', token: 'ACCESS-lea' })
    expect(await access(app, 'alpha', 'srv-s', 'noe')).toEqual({ url: 'https://gw.example/s/mcp', token: 'ACCESS-noe' })
  })

  it('a server that is not signIn oauth gets nothing', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['plain'] } })
    expect(await access(app, 'alpha', 'plain', 'lea')).toEqual({ none: true })
  })

  it('no route of the core answers with a token', async () => {
    const { app, dataDir } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    await connect(app, 'srv-s', 'lea')
    const bodies: string[] = []
    for (const url of [
      '/api/mcp/servers',
      '/api/mcp/status',
      '/api/instance',
      '/api/plugins',
      '/api/mcp/signin/srv-s',
      '/api/plugin/alpha/kind',
    ]) {
      const r = await app.inject({ method: 'GET', url, headers: as('lea') })
      bodies.push(`${url} ${r.statusCode} ${JSON.stringify(r.headers)} ${r.body}`)
    }
    const signin = await begin(app, 'srv-t', 'lea')
    const refused = await finish(app, 'lea', `state=${signin}&code=bad`)
    bodies.push(refused.body)
    for (const b of bodies) {
      expect(b).not.toContain('ACCESS-lea')
      expect(b).not.toContain('REFRESH-lea')
    }
    expect(await readFile(join(dataDir, 'mcp-signin.json'), 'utf8')).toContain('REFRESH-lea')
  })
})

describe('a declaration the instance cannot honour is a degraded problem, and the plugin still mounts', () => {
  it('an absent server → missing-mcp-server with its name; the plugin answers', async () => {
    const { app, found } = await boot({ alpha: { mcpAccess: ['nowhere'] } })
    expect((await app.inject({ method: 'GET', url: '/api/plugin/alpha/kind', headers: as('lea') })).statusCode).toBe(200)
    const info = (await app.inject({ method: 'GET', url: '/api/instance', headers: as('lea') })).json() as { pluginProblems: Record<string, unknown>[] }
    const problem = info.pluginProblems.find((p) => p.code === 'missing-mcp-server')
    expect(problem).toBeDefined()
    expect(JSON.stringify(problem)).toContain('nowhere')
    expect(found.problems.some((p) => p.code === 'missing-mcp-server')).toBe(false)
  })

  it('a server without signIn oauth → mcp-server-not-oauth with its name; the plugin answers', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['plain'] } })
    expect((await app.inject({ method: 'GET', url: '/api/plugin/alpha/kind', headers: as('lea') })).statusCode).toBe(200)
    const info = (await app.inject({ method: 'GET', url: '/api/instance', headers: as('lea') })).json() as { pluginProblems: Record<string, unknown>[] }
    const problem = info.pluginProblems.find((p) => p.code === 'mcp-server-not-oauth')
    expect(problem).toBeDefined()
    expect(JSON.stringify(problem)).toContain('plain')
  })

  it('a declaration that is fine raises no such problem', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    const info = (await app.inject({ method: 'GET', url: '/api/instance', headers: as('lea') })).json() as { pluginProblems: Record<string, unknown>[] }
    expect(info.pluginProblems.filter((p) => String(p.code).includes('mcp-server'))).toEqual([])
  })
})

describe('the manifest’s mcpAccess is a list of names', () => {
  it.each([['"srv-s"'], ['{"a":1}'], ['[1]'], ['[""]'], ['[["srv-s"]]'], ['true']])('mcpAccess %s is refused', async (raw) => {
    const dataDir = await tmpDir('adestia-plugin-acces-manifest-')
    const root = join(dataDir, 'plugins')
    await mkdir(join(root, 'bad'), { recursive: true })
    await writeFile(
      join(root, 'bad', 'adestia-plugin.json'),
      `{"schemaVersion":1,"id":"bad","kind":"feature","description":"bad","api":"./api.mjs","mcpAccess":${raw}}`,
    )
    await writeFile(join(root, 'bad', 'api.mjs'), API)
    const config = parseConfig(`dataDir: ${dataDir}\nextensions:\n  pluginsDir: ${root}\n  features: [bad]\n`)
    const found = await discoverPlugins([root], config.extensions, new Map())
    expect(found.plugins.filter((p) => p.active)).toEqual([])
    expect(found.problems.length).toBeGreaterThan(0)
  })

  it('a list of names is accepted, the empty list too', async () => {
    const { found } = await boot({ alpha: { mcpAccess: ['srv-s', 'srv-t'] }, beta: { mcpAccess: [] } })
    expect(found.problems).toEqual([])
    expect(found.plugins.filter((p) => p.active).map((p) => p.manifest.id).sort()).toEqual(['alpha', 'beta'])
  })
})

describe('?then= : a same-site path is followed after a success, and only then', () => {
  const FOLLOWED = '/api/plugin/alpha/connect'
  const follows = (body: string, path: string) => body.includes(path)

  it('nominal: a success with then=/api/plugin/alpha/connect leads there', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    const state = await begin(app, 'srv-s', 'lea', `?then=${encodeURIComponent(FOLLOWED)}`)
    expect(state).not.toContain('connect')
    const back = await finish(app, 'lea', `state=${state}&code=good-lea`)
    expect(back.statusCode).toBe(200)
    expect(follows(back.body, FOLLOWED)).toBe(true)
  })

  it('the path is never carried in the state sent to the provider', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    const start = await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/srv-s?then=${encodeURIComponent(FOLLOWED)}`,
      headers: as('lea'),
    })
    const location = String(start.headers.location)
    expect(location).not.toContain('plugin')
    expect(location).not.toContain('connect')
  })

  it.each([
    ['https://evil.example/x'],
    ['//evil.example/x'],
    ['/\\evil.example/x'],
    ['javascript:alert(1)'],
    ['/api/with space'],
    ['evil.example/x'],
  ])('%j is never followed: the window closes as before', async (then) => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    const reference = await begin(app, 'srv-s', 'ref')
    const plainBody = (await finish(app, 'ref', `state=${reference}&code=good-ref`)).body
    const state = await begin(app, 'srv-s', 'lea', `?then=${encodeURIComponent(then)}`)
    const back = await finish(app, 'lea', `state=${state}&code=good-lea`)
    expect(back.statusCode).toBe(200)
    expect(back.body).not.toContain('evil.example')
    expect(back.body).not.toContain('javascript:')
    expect(back.body).not.toContain('with space')
    expect(back.body.length).toBe(plainBody.length)
  })

  it('no path is followed after a refusal by the provider', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    const state = await begin(app, 'srv-s', 'lea', `?then=${encodeURIComponent(FOLLOWED)}`)
    const back = await finish(app, 'lea', `state=${state}&error=access_denied`)
    expect(follows(back.body, FOLLOWED)).toBe(false)
  })

  it('no path is followed after a refused code exchange', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    const state = await begin(app, 'srv-s', 'lea', `?then=${encodeURIComponent(FOLLOWED)}`)
    const back = await finish(app, 'lea', `state=${state}&code=bad`)
    expect(follows(back.body, FOLLOWED)).toBe(false)
  })

  it('no path is followed after an incomplete answer', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    const state = await begin(app, 'srv-s', 'lea', `?then=${encodeURIComponent(FOLLOWED)}`)
    const back = await finish(app, 'lea', `state=${state}`)
    expect(follows(back.body, FOLLOWED)).toBe(false)
  })

  it('a path left over from a failed sign-in is not followed by the next success without then', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    const failed = await begin(app, 'srv-s', 'lea', `?then=${encodeURIComponent(FOLLOWED)}`)
    await finish(app, 'lea', `state=${failed}&code=bad`)
    const state = await begin(app, 'srv-s', 'lea')
    const back = await finish(app, 'lea', `state=${state}&code=good-lea`)
    expect(follows(back.body, FOLLOWED)).toBe(false)
  })
})

describe('the end page announces the outcome on the adestia.mcp-signin channel', () => {
  it('a success names the server and says ok', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    const state = await begin(app, 'srv-s', 'lea')
    const back = await finish(app, 'lea', `state=${state}&code=good-lea`)
    expect(back.body).toContain('adestia.mcp-signin')
    expect(back.body).toContain('BroadcastChannel')
    expect(back.body).toContain('srv-s')
    expect(back.body).toMatch(/ok['"]?\s*:\s*true/)
  })

  it('a success followed by a then still announces it, before leaving', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    const state = await begin(app, 'srv-s', 'lea', `?then=${encodeURIComponent('/api/plugin/alpha/connect')}`)
    const back = await finish(app, 'lea', `state=${state}&code=good-lea`)
    const at = back.body.indexOf('adestia.mcp-signin')
    const go = back.body.indexOf('/api/plugin/alpha/connect')
    expect(at).toBeGreaterThan(-1)
    expect(go).toBeGreaterThan(at)
  })

  it('a refused exchange names the server and says not ok', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    const state = await begin(app, 'srv-s', 'lea')
    const back = await finish(app, 'lea', `state=${state}&code=bad`)
    expect(back.body).toContain('adestia.mcp-signin')
    expect(back.body).toContain('srv-s')
    expect(back.body).toMatch(/ok['"]?\s*:\s*false/)
  })

  it('a refusal by the provider announces too, and the provider’s text is never a tag', async () => {
    const { app } = await boot({ alpha: { mcpAccess: ['srv-s'] } })
    const state = await begin(app, 'srv-s', 'lea')
    const back = await finish(app, 'lea', `state=${state}&error=${encodeURIComponent('<img src=x onerror=alert(1)>')}`)
    expect(back.body).toContain('adestia.mcp-signin')
    expect(back.body).toMatch(/ok['"]?\s*:\s*false/)
    expect(back.body).not.toContain('<img')
  })
})
