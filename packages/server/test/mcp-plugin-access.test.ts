/**
 * What a plugin may know of a person's MCP sign-in (`mcpAccess`), and the
 * callback page every sign-in ends on: its outcome broadcast to the page,
 * the provider's words never reflected as markup, and `?then=` kept on this
 * origin.
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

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
    return json({ access_token: `access-${issued}`, refresh_token: `refresh-${issued}`, expires_in: 3600 })
  }
  return json({}, 404)
}) as typeof fetch

async function boot() {
  const dataDir = await tmpDir('adestia-plugin-access-')
  const pluginDir = join(dataDir, 'probe')
  await mkdir(pluginDir, { recursive: true })
  await writeFile(
    join(pluginDir, 'api.mjs'),
    `export default async function api(app, opts) {
       app.get('/access/:name', async (request) => (await opts.mcpAccess(request, request.params.name)) ?? { none: true })
     }\n`,
  )
  const plugin = {
    dir: pluginDir,
    active: true,
    manifest: { schemaVersion: 1, id: 'probe', kind: 'feature', description: '', api: './api.mjs' },
  } as unknown as DiscoveredPlugin
  const app = await buildApp({
    config: parseConfig(`
auth:
  mode: none
dataDir: ${dataDir}
mcp:
  servers:
    - name: microsoft-mcp
      url: https://gw.example/microsoft-mcp/mcp
      identity: user
      signIn: oauth
    - name: machine
      url: https://gw.example/machine/mcp
`),
    driver: new ScriptedDriver([RESULT]),
    plugins: [plugin],
    pluginProblems: [],
    mcpSignIn: new McpSignIn(dataDir, idp),
  })
  return app
}

type App = Awaited<ReturnType<typeof boot>>
const stateOf = (location: unknown) => new URL(String(location)).searchParams.get('state')!
const callback = (app: App, state: string, code = 'good') =>
  app.inject({ method: 'GET', url: `/api/mcp/signin/callback?state=${state}&code=${code}` })

describe('a plugin’s access to the caller’s sign-in', () => {
  it('is nothing before the person connects, then their own URL and token', async () => {
    const app = await boot()
    expect((await app.inject({ method: 'GET', url: '/api/plugin/probe/access/microsoft-mcp' })).json()).toEqual({ none: true })

    const start = await app.inject({ method: 'GET', url: '/api/mcp/signin/microsoft-mcp' })
    await callback(app, stateOf(start.headers.location))

    const access = (await app.inject({ method: 'GET', url: '/api/plugin/probe/access/microsoft-mcp' })).json()
    expect(access).toEqual({ url: 'https://gw.example/microsoft-mcp/mcp', token: expect.stringMatching(/^access-/) })
    await app.close()
  })

  it('is nothing for a server nobody signs in to, or one that does not exist', async () => {
    const app = await boot()
    for (const name of ['machine', 'nope']) {
      expect((await app.inject({ method: 'GET', url: `/api/plugin/probe/access/${name}` })).json()).toEqual({ none: true })
    }
    await app.close()
  })
})

describe('the callback page', () => {
  it('broadcasts the outcome, and goes on to `then` when it is a path of this origin', async () => {
    const app = await boot()
    const start = await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/microsoft-mcp?then=${encodeURIComponent('/api/plugin/probe/next?x=1')}`,
    })
    const back = await callback(app, stateOf(start.headers.location))
    expect(back.body).toContain('postMessage({"server":"microsoft-mcp","ok":true})')
    expect(back.body).toContain('location.replace("/api/plugin/probe/next?x=1")')
    await app.close()
  })

  it('refuses to go anywhere else: another host, a scheme, a protocol-relative path', async () => {
    const app = await boot()
    for (const then of ['https://evil.example/', '//evil.example/x', '/\\evil.example', 'javascript:alert(1)']) {
      const start = await app.inject({
        method: 'GET',
        url: `/api/mcp/signin/microsoft-mcp?then=${encodeURIComponent(then)}`,
      })
      const back = await callback(app, stateOf(start.headers.location))
      expect(back.body).not.toContain('location.replace')
      expect(back.body).toContain('window.close()')
    }
    await app.close()
  })

  it('reports a failure with its server, and never reflects the provider’s words as markup', async () => {
    const app = await boot()
    const start = await app.inject({ method: 'GET', url: '/api/mcp/signin/microsoft-mcp?then=/x' })
    const failed = await callback(app, stateOf(start.headers.location), 'bad')
    expect(failed.body).toContain('"server":"microsoft-mcp"')
    expect(failed.body).toContain('"ok":false')
    expect(failed.body).not.toContain('location.replace')

    const refused = await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/callback?error=${encodeURIComponent('<img src=x onerror=alert(1)></script>')}`,
    })
    expect(refused.body).not.toContain('<img')
    expect(refused.body.split('</script>')).toHaveLength(2)
    expect(refused.body).toContain('&#60;img')
    await app.close()
  })
})
