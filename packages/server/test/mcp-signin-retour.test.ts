/**
 * The way back of an MCP sign-in, from the criterion: after a success the page
 * follows a same-site `then` only; no path after a failure; every outcome is
 * announced on the `adestia.mcp-signin` channel with the server name; provider
 * text is never rendered as markup. Real app and routes, fake authorization server.
 */
import { afterEach, describe, expect, it } from 'vitest'

import { buildApp } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import { McpSignIn } from '../src/mcp-signin.js'
import { RESULT, ScriptedDriver } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

function idp() {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  return (async (input: string | URL | Request, init?: RequestInit) => {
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
      const code = new URLSearchParams(String(init?.body)).get('code')
      if (code === 'good') return json({ access_token: 'a', refresh_token: 'r' })
      if (code === 'norefresh') return json({ access_token: 'a' })
      if (code === 'throw') throw new Error('<img src=x onerror=alert(1)></script>')
      return json({ error: 'invalid_grant' }, 400)
    }
    return json({ error: 'nf' }, 404)
  }) as typeof fetch
}

async function boot() {
  const dataDir = await tmpDir('adestia-retour-')
  return buildApp({
    config: parseConfig(`
auth:
  mode: none
dataDir: ${dataDir}
mcp:
  servers:
    - name: home-assistant
      url: https://ha.example/
      identity: user
      signIn: oauth
`),
    driver: new ScriptedDriver([RESULT]),
    plugins: [],
    pluginProblems: [],
    mcpSignIn: new McpSignIn(dataDir, idp()),
  })
}
type App = Awaited<ReturnType<typeof boot>>

async function begin(app: App, then?: string) {
  const query = then === undefined ? '' : `?then=${encodeURIComponent(then)}`
  const start = await app.inject({ method: 'GET', url: `/api/mcp/signin/home-assistant${query}` })
  expect(start.statusCode).toBe(302)
  const url = new URL(String(start.headers.location))
  return { state: url.searchParams.get('state')!, authorize: url.toString() }
}

const callback = (app: App, state: string, code: string) =>
  app.inject({ method: 'GET', url: `/api/mcp/signin/callback?state=${state}&code=${code}` })

const script = (body: string) => body.match(/<script>([\s\S]*)<\/script>/)![1]!
const follows = (body: string) => /location\.replace\(/.test(script(body))
/** What the page would post: read the literal out of the script. */
const posted = (body: string) =>
  JSON.parse(script(body).match(/postMessage\((\{.*?\})\);c\.close/)![1]!) as Record<string, unknown>
const channel = (body: string) =>
  JSON.parse(script(body).match(/new BroadcastChannel\(("[^"]*")\)/)![1]!) as string

describe('then is followed after a success, same-site only', () => {
  it('a same-site path is followed, after the announcement', async () => {
    const app = await boot()
    const { state } = await begin(app, '/api/plugin/x/connect')
    const res = await callback(app, state, 'good')
    const js = script(res.body)
    expect(js).toContain('location.replace("/api/plugin/x/connect")')
    expect(js.indexOf('postMessage')).toBeGreaterThan(-1)
    expect(js.indexOf('postMessage')).toBeLessThan(js.indexOf('location.replace'))
    expect(js).not.toContain('window.close')
    await app.close()
  })

  it.each([
    ['https://evil.example/x'],
    ['//evil.example/x'],
    ['/\\evil.example'],
    ['javascript:alert(1)'],
    ['/a b'],
    ['/a\tb'],
    ['/a\\b'],
    ['evil'],
    [''],
  ])('%j is never followed: the window closes as before', async (then) => {
    const app = await boot()
    const { state } = await begin(app, then)
    const res = await callback(app, state, 'good')
    expect(res.body).toContain('Connecté')
    expect(follows(res.body)).toBe(false)
    expect(script(res.body)).toContain('window.close')
    expect(res.body).not.toContain('evil')
    await app.close()
  })

  it('no then: closes as before', async () => {
    const app = await boot()
    const { state } = await begin(app)
    const res = await callback(app, state, 'good')
    expect(follows(res.body)).toBe(false)
    await app.close()
  })

  it('the path is kept with the authorization, never in state or the authorize URL', async () => {
    const app = await boot()
    const { state, authorize } = await begin(app, '/api/plugin/x/connect')
    expect(state).not.toContain('plugin')
    expect(authorize).not.toContain('plugin')
    await app.close()
  })

  it('a path in script position cannot break out of the script', async () => {
    const app = await boot()
    const { state } = await begin(app, '/p"</script><img src=x>')
    const res = await callback(app, state, 'good')
    expect(res.body).not.toContain('<img')
    expect(res.body.match(/<\/script>/g)).toHaveLength(1)
    await app.close()
  })
})

describe('no path is followed after a failure', () => {
  it('provider refusal', async () => {
    const app = await boot()
    await begin(app, '/api/plugin/x/connect')
    const res = await app.inject({ method: 'GET', url: '/api/mcp/signin/callback?error=access_denied' })
    expect(follows(res.body)).toBe(false)
    expect(res.body).not.toContain('/api/plugin/x/connect')
    await app.close()
  })

  it('exchange refused', async () => {
    const app = await boot()
    const { state } = await begin(app, '/api/plugin/x/connect')
    const res = await callback(app, state, 'bad')
    expect(res.body).toContain('Connexion échouée')
    expect(follows(res.body)).toBe(false)
    expect(res.body).not.toContain('/api/plugin/x/connect')
    await app.close()
  })

  it('no refresh token', async () => {
    const app = await boot()
    const { state } = await begin(app, '/api/plugin/x/connect')
    const res = await callback(app, state, 'norefresh')
    expect(follows(res.body)).toBe(false)
    expect(res.body).not.toContain('/api/plugin/x/connect')
    await app.close()
  })

  it('incomplete answer', async () => {
    const app = await boot()
    await begin(app, '/api/plugin/x/connect')
    const res = await app.inject({ method: 'GET', url: '/api/mcp/signin/callback?code=good' })
    expect(res.statusCode).toBe(400)
    expect(follows(res.body)).toBe(false)
    await app.close()
  })

  it('unknown state', async () => {
    const app = await boot()
    const res = await callback(app, 'nope', 'good')
    expect(follows(res.body)).toBe(false)
    await app.close()
  })

  it('a state is single use: the replay follows nothing', async () => {
    const app = await boot()
    const { state } = await begin(app, '/api/plugin/x/connect')
    await callback(app, state, 'good')
    const again = await callback(app, state, 'good')
    expect(follows(again.body)).toBe(false)
    expect(again.body).not.toContain('/api/plugin/x/connect')
    await app.close()
  })
})

describe('the outcome is announced on adestia.mcp-signin', () => {
  it('success names the server', async () => {
    const app = await boot()
    const { state } = await begin(app)
    const res = await callback(app, state, 'good')
    expect(channel(res.body)).toBe('adestia.mcp-signin')
    expect(posted(res.body)).toEqual({ server: 'home-assistant', ok: true })
    await app.close()
  })

  it('exchange refused: ok false, server named, problem given', async () => {
    const app = await boot()
    const { state } = await begin(app)
    const res = await callback(app, state, 'bad')
    expect(posted(res.body)).toEqual({
      server: 'home-assistant',
      ok: false,
      problem: 'the token exchange was refused (400)',
    })
    await app.close()
  })

  it('no refresh token: server named', async () => {
    const app = await boot()
    const { state } = await begin(app)
    const res = await callback(app, state, 'norefresh')
    expect(posted(res.body)).toMatchObject({ server: 'home-assistant', ok: false })
    await app.close()
  })

  it('provider refusal and incomplete answer: ok false without a server', async () => {
    const app = await boot()
    const refused = await app.inject({ method: 'GET', url: '/api/mcp/signin/callback?error=access_denied' })
    expect(posted(refused.body)).toEqual({ ok: false, problem: 'access_denied' })
    const incomplete = await app.inject({ method: 'GET', url: '/api/mcp/signin/callback' })
    expect(posted(incomplete.body)).toMatchObject({ ok: false })
    await app.close()
  })

  it('failure announces before closing; provider text never becomes markup', async () => {
    const app = await boot()
    const { state } = await begin(app)
    const res = await callback(app, state, 'throw')
    expect(res.body).not.toContain('<img')
    expect(res.body.match(/<\/script>/g)).toHaveLength(1)
    expect(posted(res.body)).toMatchObject({ server: 'home-assistant', ok: false })
    expect(script(res.body).indexOf('postMessage')).toBeLessThan(script(res.body).indexOf('window.close'))

    const hostile = '</script><img src=x onerror=alert(1)> '
    const refused = await app.inject({
      method: 'GET',
      url: `/api/mcp/signin/callback?error=${encodeURIComponent(hostile)}`,
    })
    expect(refused.body).not.toContain('<img')
    expect(refused.body.match(/<\/script>/g)).toHaveLength(1)
    expect(posted(refused.body)).toMatchObject({ ok: false, problem: hostile })
    await app.close()
  })
})

describe('a refusal or an incomplete answer names the server, to the person who began it', () => {
  const refusal = (app: App, state: string) =>
    app.inject({ method: 'GET', url: `/api/mcp/signin/callback?error=access_denied&state=${state}` })

  it('provider refusal with the person\'s state names the server, and follows no then', async () => {
    const app = await boot()
    const { state } = await begin(app, '/api/plugin/x/connect')
    const res = await refusal(app, state)
    expect(posted(res.body)).toEqual({ server: 'home-assistant', ok: false, problem: 'access_denied' })
    expect(follows(res.body)).toBe(false)
    expect(res.body).not.toContain('/api/plugin/x/connect')
    await app.close()
  })

  it('an answer without a code names the server', async () => {
    const app = await boot()
    const { state } = await begin(app)
    const res = await app.inject({ method: 'GET', url: `/api/mcp/signin/callback?state=${state}` })
    expect(res.statusCode).toBe(400)
    expect(posted(res.body)).toEqual({ server: 'home-assistant', ok: false, problem: 'incomplete answer' })
    await app.close()
  })

  it('naming the server leaves the flow alive: the same state still completes', async () => {
    const app = await boot()
    const { state } = await begin(app, '/api/plugin/x/connect')
    await refusal(app, state)
    const res = await callback(app, state, 'good')
    expect(posted(res.body)).toEqual({ server: 'home-assistant', ok: true })
    expect(follows(res.body)).toBe(true)
    await app.close()
  })

  it('an unknown state names nothing', async () => {
    const app = await boot()
    const res = await refusal(app, 'nope')
    expect(posted(res.body)).toEqual({ ok: false, problem: 'access_denied' })
    await app.close()
  })

  it('a state array or a hostile state value is not a name', async () => {
    const app = await boot()
    const res = await app.inject({
      method: 'GET',
      url: '/api/mcp/signin/callback?error=x&state=a&state=b',
    })
    expect(posted(res.body)).toEqual({ ok: false, problem: 'x' })
    await app.close()
  })

  it('another person holding the state is not told the server; an expired flow neither', async () => {
    const dataDir = await tmpDir('adestia-retour-')
    const service = new McpSignIn(dataDir, idp())
    const server = { name: 'home-assistant', url: 'https://ha.example/', identity: 'user', signIn: 'oauth' } as never
    const started = await service.begin(server, 'alice', 'https://alfred.example', 'Alfred')
    if ('problem' in started) throw new Error(started.problem)
    const state = new URL(started.authorizeUrl).searchParams.get('state')!
    expect(service.serverOf(state, 'alice')).toBe('home-assistant')
    expect(service.serverOf(state, 'mallory')).toBeUndefined()
    expect(service.serverOf('other', 'alice')).toBeUndefined()
    const real = Date.now
    Date.now = () => real() + 24 * 3600 * 1000
    try {
      expect(service.serverOf(state, 'alice')).toBeUndefined()
    } finally {
      Date.now = real
    }
  })
})
