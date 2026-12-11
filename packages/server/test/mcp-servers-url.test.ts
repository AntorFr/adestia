/**
 * A server's `url` can carry a credential in its userinfo or in its query
 * values (`https://u:p@host/x?key=abc`). The listing is open to every signed-in
 * reader, so it masks them as it masks `env` and `headers`; a mask handed back
 * on a save means "the value you are holding".
 */

import { afterEach, describe, expect, it } from 'vitest'

import { buildApp, type AppDependencies } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import { McpStore, MCP_MASK } from '../src/mcp-store.js'
import { ScriptedDriver } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

const SECRET_URL = 'https://u:p@hub.example/x?key=abc&mode=fast'

const CONFIG = `auth:
  mode: none
mcp:
  servers:
    - name: from-config
      url: https://cfg:cfgpass@cfg.example/mcp?token=cfgtoken
`

async function instance() {
  const dataDir = await tmpDir('adestia-mcp-url-')
  const store = new McpStore(dataDir)
  const deps: AppDependencies = {
    config: { ...parseConfig(CONFIG), dataDir },
    driver: new ScriptedDriver([], { capabilities: [] }),
    plugins: [],
    pluginProblems: [],
    mcpStore: store,
  }
  return { app: await buildApp(deps), store }
}

type Listed = { name: string; config: { url?: string } }
const listed = async (app: Awaited<ReturnType<typeof instance>>['app']) =>
  ((await app.inject({ method: 'GET', url: '/api/mcp/servers' })).json().servers as Listed[])

describe('the url of an MCP server on the listing', () => {
  it('hides userinfo and query values, for a config server and for one added here', async () => {
    const { app } = await instance()
    await app.inject({ method: 'POST', url: '/api/mcp/servers', payload: { name: 'hub', url: SECRET_URL } })
    const response = await app.inject({ method: 'GET', url: '/api/mcp/servers' })
    const text = response.body
    for (const secret of ['u:p', 'abc', 'cfgpass', 'cfgtoken', 'cfg:']) expect(text).not.toContain(secret)
    const byName = Object.fromEntries((response.json().servers as Listed[]).map((s) => [s.name, s.config.url]))
    expect(byName['hub']).toBe(`https://${MCP_MASK}@hub.example/x?key=${MCP_MASK}&mode=${MCP_MASK}`)
    expect(byName['from-config']).toBe(`https://${MCP_MASK}@cfg.example/mcp?token=${MCP_MASK}`)
  })

  it('does not echo the secret in the answer to the save either', async () => {
    const { app } = await instance()
    const saved = await app.inject({ method: 'POST', url: '/api/mcp/servers', payload: { name: 'hub', url: SECRET_URL } })
    expect(saved.statusCode).toBe(200)
    expect(saved.body).not.toContain('u:p')
    expect(saved.body).not.toContain('abc')
  })

  it('leaves a url with no secret exactly as it is', async () => {
    const { app } = await instance()
    for (const url of ['https://hub.example/mcp', 'https://hub.example:8443/a/b?x=&y#frag', 'https://hub.example/a?b']) {
      await app.inject({ method: 'POST', url: '/api/mcp/servers', payload: { name: 'plain', url } })
      expect((await listed(app)).find((s) => s.name === 'plain')?.config.url).toBe(url)
      await app.inject({ method: 'DELETE', url: '/api/mcp/servers/plain' })
    }
  })

  it('masks a secret hidden in the userinfo alone, and an "@" in a query value is not a userinfo', async () => {
    const { app } = await instance()
    await app.inject({ method: 'POST', url: '/api/mcp/servers', payload: { name: 'a', url: 'https://tok@hub.example/x' } })
    await app.inject({ method: 'POST', url: '/api/mcp/servers', payload: { name: 'b', url: 'https://hub.example/x?mail=a@b.c' } })
    const urls = Object.fromEntries((await listed(app)).map((s) => [s.name, s.config.url]))
    expect(urls['a']).toBe(`https://${MCP_MASK}@hub.example/x`)
    expect(urls['b']).toBe(`https://hub.example/x?mail=${MCP_MASK}`)
  })
})

describe('the url of an MCP server sent back on a save', () => {
  it('keeps the original values when the listing is returned as it was read', async () => {
    const { app, store } = await instance()
    await app.inject({ method: 'POST', url: '/api/mcp/servers', payload: { name: 'hub', url: SECRET_URL } })
    const masked = (await listed(app)).find((s) => s.name === 'hub')!.config.url
    const saved = await app.inject({ method: 'PUT', url: '/api/mcp/servers/hub', payload: { name: 'hub', url: masked } })
    expect(saved.statusCode).toBe(200)
    expect(store.current()[0]?.url).toBe(SECRET_URL)
  })

  it('keeps the secrets when only the host or the path is edited', async () => {
    const { app, store } = await instance()
    await app.inject({ method: 'POST', url: '/api/mcp/servers', payload: { name: 'hub', url: SECRET_URL } })
    const saved = await app.inject({
      method: 'PUT',
      url: '/api/mcp/servers/hub',
      payload: { name: 'hub', url: `https://${MCP_MASK}@other.example/y?key=${MCP_MASK}&mode=slow` },
    })
    expect(saved.statusCode).toBe(200)
    expect(store.current()[0]?.url).toBe('https://u:p@other.example/y?key=abc&mode=slow')
  })

  it('takes a value typed over a mask, and restores the other', async () => {
    const { app, store } = await instance()
    await app.inject({ method: 'POST', url: '/api/mcp/servers', payload: { name: 'hub', url: SECRET_URL } })
    await app.inject({
      method: 'PUT',
      url: '/api/mcp/servers/hub',
      payload: { name: 'hub', url: `https://new:pw@hub.example/x?key=${MCP_MASK}&mode=fast` },
    })
    expect(store.current()[0]?.url).toBe('https://new:pw@hub.example/x?key=abc&mode=fast')
  })

  it('restores repeated keys one by one, in order', async () => {
    const { app, store } = await instance()
    const url = 'https://hub.example/x?k=one&k=two'
    await app.inject({ method: 'POST', url: '/api/mcp/servers', payload: { name: 'hub', url } })
    const masked = (await listed(app)).find((s) => s.name === 'hub')!.config.url
    await app.inject({ method: 'PUT', url: '/api/mcp/servers/hub', payload: { name: 'hub', url: masked } })
    expect(store.current()[0]?.url).toBe(url)
  })

  it('refuses a mask with no stored value behind it, and stores nothing', async () => {
    const { app, store } = await instance()
    for (const url of [`https://${MCP_MASK}@hub.example/x`, `https://hub.example/x?key=${MCP_MASK}`]) {
      const refused = await app.inject({ method: 'POST', url: '/api/mcp/servers', payload: { name: 'hub', url } })
      expect(refused.statusCode).toBe(400)
      expect(refused.json().error).toContain('no stored value')
    }
    expect(store.current()).toEqual([])
  })

  it('refuses a mask for a query key the stored url did not have', async () => {
    const { app, store } = await instance()
    await app.inject({ method: 'POST', url: '/api/mcp/servers', payload: { name: 'hub', url: SECRET_URL } })
    const refused = await app.inject({
      method: 'PUT',
      url: '/api/mcp/servers/hub',
      payload: { name: 'hub', url: `https://${MCP_MASK}@hub.example/x?other=${MCP_MASK}` },
    })
    expect(refused.statusCode).toBe(400)
    expect(store.current()[0]?.url).toBe(SECRET_URL)
  })
})
