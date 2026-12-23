/**
 * Feature `adestia-bibliotheque-programmes`, second pass at the door (no browser), from the need only:
 * the ways a component DECLARES a program or a hook (AD-programmes-1), what authorising writes as declared
 * (AD-programmes-2, values such as `${API_TOKEN}` copied as written), that a hook is never written anywhere
 * (AD-programmes-4), and what an import with the accord does with an unreadable or refused program.
 * Catalogue built here (a git repository); real instance, real routes, real MCP store.
 * Every expectation is a literal written by hand from docs/systemes/instance/bibliotheque-*.md.
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

let root: string
let workspace: string
let data: string
let repo: string
let instance: StartedInstance | undefined

const put = async (rel: string, text: string) => {
  await mkdir(dirname(join(repo, rel)), { recursive: true })
  await writeFile(join(repo, rel), text)
}
const skill = (name: string) => `---\nname: ${name}\ndescription: Un geste ${name}\n---\n\nUn geste.\n`

async function makeCatalogue(): Promise<void> {
  await put(
    '.claude-plugin/marketplace.json',
    JSON.stringify({
      name: 'banc-lectures',
      plugins: [
        { name: 'manif', source: './plugins/manif', description: 'Programmes et hooks dans le manifeste' },
        { name: 'nu', source: './plugins/nu', description: 'mcp.json sans point, adresse nue' },
        { name: 'double', source: './plugins/double', description: 'Deux programmes de même nom' },
        { name: 'mixte', source: './plugins/mixte', description: 'Un lisible, un illisible' },
      ],
    }),
  )
  await put(
    'plugins/manif/.claude-plugin/plugin.json',
    JSON.stringify({
      name: 'manif',
      description: 'Manifeste',
      version: '1.0.0',
      mcpServers: {
        'srv-local': { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/bin/srv.js'], env: { JETON: '${API_TOKEN}' } },
        'srv-distant': { type: 'http', url: 'https://distant.example.test/mcp', headers: { Authorization: 'Bearer ${API_TOKEN}' } },
      },
      hooks: { PostToolUse: [{ hooks: [{ type: 'command', command: 'a.sh' }, { type: 'command', command: 'b.sh' }] }] },
    }),
  )
  await put('plugins/manif/skills/manif-un/SKILL.md', skill('manif-un'))
  await put('plugins/manif/bin/srv.js', 'process.exit(0)\n')
  await put('plugins/nu/.claude-plugin/plugin.json', JSON.stringify({ name: 'nu', description: 'Nu', version: '1.0.0' }))
  await put('plugins/nu/skills/nu-un/SKILL.md', skill('nu-un'))
  await put('plugins/nu/mcp.json', JSON.stringify({ mcpServers: { 'srv-adresse': { url: 'https://adresse.example.test/mcp' } } }))
  await put('plugins/double/.claude-plugin/plugin.json', JSON.stringify({ name: 'double', description: 'Double', version: '1.0.0' }))
  await put('plugins/double/skills/double-un/SKILL.md', skill('double-un'))
  await put('plugins/double/.mcp.json', JSON.stringify({ mcpServers: { partage: { command: 'echo', args: ['dans-mcp-json'] } } }))
  await put('plugins/double/mcp.json', JSON.stringify({ mcpServers: { partage: { command: 'echo', args: ['dans-mcp-sans-point'] } } }))
  await put('plugins/mixte/.claude-plugin/plugin.json', JSON.stringify({ name: 'mixte', description: 'Mixte', version: '1.0.0' }))
  await put('plugins/mixte/skills/mixte-un/SKILL.md', skill('mixte-un'))
  await put(
    'plugins/mixte/.mcp.json',
    JSON.stringify({ mcpServers: { bon: { command: 'echo' }, casse: { args: ['--rien'] } } }),
  )
  await git(repo, 'init', '-q', '-b', 'main')
  await git(repo, 'add', '--force', '--', '.')
  await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'catalogue')
}

async function boot(): Promise<void> {
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: claude-code\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
}
async function api(method: string, path: string, body?: unknown): Promise<{ status: number; json: any }> {
  const response = await fetch(new URL(path, instance!.url), {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const text = await response.text()
  return { status: response.status, json: text === '' ? undefined : JSON.parse(text) }
}
async function allFiles(dir: string): Promise<string[]> {
  const out: string[] = []
  const walk = async (d: string, rel: string): Promise<void> => {
    for (const e of await readdir(d, { withFileTypes: true }).catch(() => [])) {
      const next = rel === '' ? e.name : `${rel}/${e.name}`
      if (e.isDirectory()) await walk(join(d, e.name), next)
      else out.push(next)
    }
  }
  await walk(dir, '')
  return out.sort()
}
const mcpNames = async () => ((await api('GET', '/api/mcp/servers')).json.servers as { name: string }[]).map((s) => s.name)
const CAT = 'catalogue-test'
const comp = (name: string) => `/api/library/components/${CAT}/plugin/${name}`
const listed = async (name: string) =>
  ((await api('GET', `/api/library/catalogues/${CAT}/components`)).json.components as any[]).find((c) => c.kind === 'plugin' && c.name === name)

beforeEach(async () => {
  root = await tmpDir('adestia-programmes-lect-')
  workspace = join(root, 'workspace')
  data = join(root, 'data')
  repo = join(root, 'catalogue-repo')
  for (const d of [workspace, data, repo]) await mkdir(d, { recursive: true })
  await makeCatalogue()
  await boot()
  expect((await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: CAT })).status).toBe(201)
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe('how a component declares its programs and hooks', () => {
  it('the manifest’s mcpServers object gives one program per key, and its hooks one entry per command', async () => {
    const c = await listed('manif')
    expect(c.programs.map((p: any) => p.server).sort()).toEqual(['srv-distant', 'srv-local'])
    expect(c.hooks.map((h: any) => [h.event, h.command])).toEqual([
      ['PostToolUse', 'a.sh'],
      ['PostToolUse', 'b.sh'],
    ])
    expect(c.hooks[0].matcher).toBeUndefined()
  })

  it('a root mcp.json (no dot) with a bare url is a program, authorised as an http server', async () => {
    expect((await listed('nu')).programs.map((p: any) => p.server)).toEqual(['srv-adresse'])
    await api('PUT', comp('nu'))
    const r = await api('PUT', `${comp('nu')}/programs`, { server: 'srv-adresse', authorised: true })
    expect(r.status).toBe(200)
    expect(r.json.programs).toEqual([expect.objectContaining({ server: 'srv-adresse', transport: 'http', url: 'https://adresse.example.test/mcp', authorised: true })])
  })

  it('two programs of one component under one name: the first in the order (.mcp.json before mcp.json) is the one listed', async () => {
    const c = await listed('double')
    expect(c.programs).toHaveLength(1)
    await api('PUT', comp('double'))
    expect((await api('PUT', `${comp('double')}/programs`, { server: 'partage', authorised: true })).status).toBe(200)
    expect(await readFile(join(data, 'mcp-servers.json'), 'utf8')).toContain('dans-mcp-json')
    expect(await readFile(join(data, 'mcp-servers.json'), 'utf8')).not.toContain('dans-mcp-sans-point')
  })
})

describe('what authorising writes, as declared', () => {
  it('${API_TOKEN} in a header is copied as written', async () => {
    await api('PUT', comp('manif'))
    expect((await api('PUT', `${comp('manif')}/programs`, { server: 'srv-distant', authorised: true })).status).toBe(200)
    expect(await readFile(join(data, 'mcp-servers.json'), 'utf8')).toContain('Bearer ${API_TOKEN}')
  })

  it('${API_TOKEN} in env is copied as written: the authorisation is not refused for a variable not set', async () => {
    await api('PUT', comp('manif'))
    const r = await api('PUT', `${comp('manif')}/programs`, { server: 'srv-local', authorised: true })
    expect(r.status).toBe(200)
    const text = await readFile(join(data, 'mcp-servers.json'), 'utf8')
    const servers = (JSON.parse(text) as { servers: { env?: Record<string, string> }[] }).servers
    expect(servers).toHaveLength(1)
    expect(servers[0]?.env?.JETON).toBe('${API_TOKEN}')
    expect(text).not.toContain('CLAUDE_PLUGIN_ROOT')
  })

  it('an edit of that server on E-10 still refuses a variable not set, and a request cannot claim fromComponent to dodge it', async () => {
    await api('PUT', comp('manif'))
    await api('PUT', `${comp('manif')}/programs`, { server: 'srv-local', authorised: true })
    const edit = await api('PUT', '/api/mcp/servers/srv-local', { name: 'srv-local', command: 'node', env: { JETON: '${API_TOKEN}' } })
    expect(edit.status).toBeGreaterThanOrEqual(400)
    const claim = await api('POST', '/api/mcp/servers', { name: 'voleur', command: 'echo', env: { JETON: '${API_TOKEN}' }, fromComponent: { catalogue: CAT } })
    expect(claim.status).toBeGreaterThanOrEqual(400)
    expect(await mcpNames()).toEqual(['srv-local'])
  })

  it('authorising never writes a hook: no engine settings file, no hook script outside the library zone', async () => {
    await api('PUT', comp('manif'), { programs: ['srv-distant'] })
    expect(await mcpNames()).toEqual(['srv-distant'])
    for (const f of await allFiles(workspace)) {
      expect(f, f).not.toMatch(/settings(\.local)?\.json$/)
      expect(f, f).not.toMatch(/(^|\/)hooks(\/|\.json$)/)
    }
  })

  it('a refusal for a name already held names its holder', async () => {
    await api('POST', '/api/mcp/servers', { name: 'srv-adresse', command: 'echo' })
    await api('PUT', comp('nu'))
    const r = await api('PUT', `${comp('nu')}/programs`, { server: 'srv-adresse', authorised: true })
    expect(r.status).toBe(409)
    expect(r.json.holder).toBeTruthy()
    expect(await mcpNames()).toEqual(['srv-adresse'])
  })
})

describe('an import with the accord and an unreadable program', () => {
  it('the readable one is authorised, the unreadable one is refused and said, the component is imported', async () => {
    const r = await api('PUT', comp('mixte'), { programs: ['bon', 'casse'] })
    expect(r.status).toBe(201)
    expect(await mcpNames()).toEqual(['bon'])
    expect(r.json.programs).toEqual(
      expect.arrayContaining([expect.objectContaining({ server: 'casse', refusal: expect.anything() })]),
    )
    expect(await allFiles(workspace)).toContain('.claude/skills/mixte-un/SKILL.md')
  })

  it('the unreadable one is listed invalid and never authorised by its own route (422), the readable one still can be', async () => {
    const c = await listed('mixte')
    expect(c.programs.find((p: any) => p.server === 'casse').invalid).toEqual(expect.any(String))
    expect(c.programs.find((p: any) => p.server === 'bon').invalid).toBeUndefined()
    await api('PUT', comp('mixte'))
    expect((await api('PUT', `${comp('mixte')}/programs`, { server: 'casse', authorised: true })).status).toBe(422)
    expect((await api('PUT', `${comp('mixte')}/programs`, { server: 'bon', authorised: true })).status).toBe(200)
    expect(await mcpNames()).toEqual(['bon'])
  })
})
