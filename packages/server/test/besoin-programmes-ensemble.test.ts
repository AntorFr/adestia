/**
 * Feature `adestia-bibliotheque-programmes`, the effects at their door (no browser), written from the need only
 * (B-49 without updates, B-52 authorisation, AD-50, AD-55; P-25 steps 3 and 5): « le programme qu'apporte un
 * plugin reste éteint tant que quelqu'un ne l'a pas autorisé ».
 * Door: the real instance (`start()`), its real HTTP routes, its real MCP store, over a catalogue of my own
 * (a git repository built here): a plugin `atelier` declaring the MCP server `outil-tickets` and a hook, a plugin
 * `abime` whose declaration is unreadable, a skill `lecteur-docs` whose Codex declaration names an http tool.
 * Every expectation is a literal written by hand from the feature sheet and docs/systemes/instance/bibliotheque-*.md.
 * What the owner sees (E-40, E-41, E-10, E-33) is in packages/web/test/besoin-programmes-ecrans-ensemble.test.ts.
 */
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ConversationStore } from '../src/conversations.js'
import { LibraryService } from '../src/library-service.js'
import { LibraryStore } from '../src/library-store.js'
import { McpStore } from '../src/mcp-store.js'
import { ShellToolsService } from '../src/shell-tools.js'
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
async function makeCatalogue(): Promise<void> {
  await put(
    '.claude-plugin/marketplace.json',
    JSON.stringify({
      name: 'banc-programmes',
      plugins: [
        { name: 'atelier', source: './plugins/atelier', description: 'Un atelier qui apporte un serveur MCP et un hook' },
        { name: 'abime', source: './plugins/abime', description: 'Une déclaration illisible' },
      ],
    }),
  )
  await put('plugins/atelier/.claude-plugin/plugin.json', JSON.stringify({ name: 'atelier', description: 'Atelier', version: '1.0.0' }))
  await put('plugins/atelier/skills/atelier-un/SKILL.md', '---\nname: atelier-un\ndescription: Premier geste\n---\n\nPremier geste.\n')
  await put('plugins/atelier/server/index.js', 'process.exit(0)\n')
  await put('plugins/atelier/hooks/garde.sh', '#!/bin/sh\nexit 0\n')
  await put(
    'plugins/atelier/.mcp.json',
    JSON.stringify({ mcpServers: { 'outil-tickets': { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/server/index.js'], env: { MODE: 'lecture' } } } }),
  )
  await put(
    'plugins/atelier/hooks/hooks.json',
    JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: '${CLAUDE_PLUGIN_ROOT}/hooks/garde.sh' }] }] } }),
  )
  await put('plugins/abime/.claude-plugin/plugin.json', JSON.stringify({ name: 'abime', description: 'Abîmé', version: '1.0.0' }))
  await put('plugins/abime/skills/abime-un/SKILL.md', '---\nname: abime-un\ndescription: Un geste\n---\n\nUn geste.\n')
  await put('plugins/abime/.mcp.json', JSON.stringify({ mcpServers: { abime: { args: ['--rien'] } } }))
  await put('skills/lecteur-docs/SKILL.md', '---\nname: lecteur-docs\ndescription: Lit la doc\n---\n\nLit la doc avec `chercheur-docs`.\n')
  await put(
    'skills/lecteur-docs/agents/openai.yaml',
    'dependencies:\n  tools:\n    - type: "mcp"\n      value: "chercheur-docs"\n      transport: "streamable_http"\n      url: "https://docs.example.test/mcp"\n',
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
const mcpServer = async (name: string) => ((await api('GET', '/api/mcp/servers')).json.servers as any[]).find((s) => s.name === name)

const CAT = 'catalogue-test'
const ATELIER = `/api/library/components/${CAT}/plugin/atelier`
const PROGRAMS = `${ATELIER}/programs`

beforeEach(async () => {
  root = await tmpDir('adestia-programmes-ens-')
  workspace = join(root, 'workspace')
  data = join(root, 'data')
  repo = join(root, 'catalogue-repo')
  await mkdir(workspace, { recursive: true })
  await mkdir(data, { recursive: true })
  await mkdir(repo, { recursive: true })
  await makeCatalogue()
  await boot()
  const created = await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: CAT })
  expect(created.status).toBe(201)
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe('the scan gives the programs and the hooks of a component, and the import is off by default', () => {
  it('the plugin lists its program (not authorised) and its hook', async () => {
    const listing = await api('GET', `/api/library/catalogues/${CAT}/components`)
    expect(listing.status).toBe(200)
    const detail = { json: listing.json.components.find((c: any) => c.kind === 'plugin' && c.name === 'atelier') }
    expect(detail.json.programs.map((p: any) => p.server)).toEqual(['outil-tickets'])
    expect(detail.json.hooks).toEqual([expect.objectContaining({ event: 'PreToolUse', matcher: 'Bash' })])
  })

  it('import without the accord lands the plugin, writes nothing in the MCP list and does not install the hook', async () => {
    const imported = await api('PUT', ATELIER)
    expect(imported.status).toBe(201)
    expect(await mcpNames()).toEqual([])
    expect(await readFile(join(data, 'mcp-servers.json'), 'utf8').catch(() => '[]')).not.toContain('outil-tickets')
    const files = await allFiles(workspace)
    expect(files).toContain('.claude/skills/atelier-un/SKILL.md')
    for (const f of files) {
      expect(f.endsWith('.mcp.json'), f).toBe(false)
      expect(f, f).not.toBe('.claude/settings.json')
      expect(f, f).not.toBe('.claude/settings.local.json')
      expect(f.includes('garde.sh'), f).toBe(false)
    }
    const after = await api('GET', ATELIER)
    expect(after.json.programs.map((p: any) => [p.server, p.authorised])).toEqual([['outil-tickets', false]])
  })

  it('import with the accord writes the server marked fromComponent, its script path made relative to the workspace', async () => {
    const imported = await api('PUT', ATELIER, { programs: ['outil-tickets'] })
    expect(imported.status).toBe(201)
    const server = await mcpServer('outil-tickets')
    expect(server).toBeTruthy()
    expect(server.fromComponent).toEqual({ catalogue: CAT, kind: 'plugin', name: 'atelier' })
    expect(server.transport).toBe('stdio')
    expect(server.config.command).toBe('node')
    expect(JSON.stringify(server.config.args)).not.toContain('CLAUDE_PLUGIN_ROOT')
    expect(server.config.args[0]).toMatch(/server\/index\.js$/)
    expect(server.config.args[0].startsWith('/')).toBe(false)
    // the file the server runs exists where the path says (workspace-relative)
    expect((await stat(join(workspace, server.config.args[0]))).isFile()).toBe(true)
    // still no hook anywhere
    expect((await allFiles(workspace)).some((f) => f.includes('garde.sh') && !f.includes('.adestia/'))).toBe(false)
    const after = await api('GET', ATELIER)
    expect(after.json.programs.map((p: any) => [p.server, p.authorised])).toEqual([['outil-tickets', true]])
  })

  it('authorisation survives a restart of the instance', async () => {
    await api('PUT', ATELIER, { programs: ['outil-tickets'] })
    await instance!.close()
    instance = undefined
    await boot()
    expect(await mcpNames()).toEqual(['outil-tickets'])
    expect((await api('GET', ATELIER)).json.programs[0].authorised).toBe(true)
  })
})

describe('PUT …/programs authorises then withdraws', () => {
  it('authorise writes the server, withdraw takes it and its files away, the plugin stays', async () => {
    await api('PUT', ATELIER)
    const before = await allFiles(workspace)

    const on = await api('PUT', PROGRAMS, { server: 'outil-tickets', authorised: true })
    expect(on.status).toBe(200)
    expect(on.json.programs).toEqual([expect.objectContaining({ server: 'outil-tickets', transport: 'stdio', command: 'node', authorised: true })])
    expect((await mcpServer('outil-tickets')).fromComponent).toEqual({ catalogue: CAT, kind: 'plugin', name: 'atelier' })

    const off = await api('PUT', PROGRAMS, { server: 'outil-tickets', authorised: false })
    expect(off.status).toBe(200)
    expect(off.json.programs[0].authorised).toBe(false)
    expect(await mcpNames()).toEqual([])
    expect(await allFiles(workspace)).toEqual(before)
    expect(await allFiles(workspace)).toContain('.claude/skills/atelier-un/SKILL.md')
  })

  it('an unknown server answers 404 and writes nothing', async () => {
    await api('PUT', ATELIER)
    const r = await api('PUT', PROGRAMS, { server: 'inconnu', authorised: true })
    expect(r.status).toBe(404)
    expect(await mcpNames()).toEqual([])
  })

  it('an unreadable declaration is listed with a reason and refused 422', async () => {
    const all = await api('GET', `/api/library/catalogues/${CAT}/components`)
    const listed = { json: all.json.components.find((c: any) => c.kind === 'plugin' && c.name === 'abime') }
    expect(listed.json.programs).toEqual([expect.objectContaining({ server: 'abime' })])
    expect(typeof listed.json.programs[0].invalid).toBe('string')
    expect(listed.json.programs[0].invalid.length).toBeGreaterThan(0)
    await api('PUT', `/api/library/components/${CAT}/plugin/abime`)
    const r = await api('PUT', `/api/library/components/${CAT}/plugin/abime/programs`, { server: 'abime', authorised: true })
    expect(r.status).toBe(422)
    expect(await mcpNames()).toEqual([])
  })

  it('a name already held by the owner refuses 409 server-name-taken, nothing written, the owner’s server untouched', async () => {
    const added = await api('POST', '/api/mcp/servers', { name: 'outil-tickets', command: 'echo' })
    expect(added.status).toBeLessThan(300)
    await api('PUT', ATELIER)
    const r = await api('PUT', PROGRAMS, { server: 'outil-tickets', authorised: true })
    expect(r.status).toBe(409)
    expect(r.json.error).toBe('server-name-taken')
    expect(r.json.server).toBe('outil-tickets')
    const mine = await mcpServer('outil-tickets')
    expect(mine.fromComponent).toBeUndefined()
    expect(mine.config.command).toBe('echo')
  })

  it('import with the accord on a name already held: 201, the plugin lands without the program, the refusal is said', async () => {
    await api('POST', '/api/mcp/servers', { name: 'outil-tickets', command: 'echo' })
    const r = await api('PUT', ATELIER, { programs: ['outil-tickets'] })
    expect(r.status).toBe(201)
    expect(JSON.stringify(r.json.programs)).toContain('refusal')
    expect(await allFiles(workspace)).toContain('.claude/skills/atelier-un/SKILL.md')
    expect((await mcpServer('outil-tickets')).config.command).toBe('echo')
  })

  it('a skill’s Codex tool declaration authorises as an http server', async () => {
    await api('PUT', `/api/library/components/${CAT}/skill/lecteur-docs`)
    const r = await api('PUT', `/api/library/components/${CAT}/skill/lecteur-docs/programs`, { server: 'chercheur-docs', authorised: true })
    expect(r.status).toBe(200)
    const s = await mcpServer('chercheur-docs')
    expect(s.transport).toBe('http')
    expect(s.config.url).toBe('https://docs.example.test/mcp')
    expect(s.fromComponent).toEqual({ catalogue: CAT, kind: 'skill', name: 'lecteur-docs' })
  })
})

describe('the owner’s hand on E-10 takes the program from the component', () => {
  beforeEach(async () => {
    await api('PUT', ATELIER, { programs: ['outil-tickets'] })
    expect(await mcpNames()).toEqual(['outil-tickets'])
  })

  it('editing the server by PUT /api/mcp/servers drops fromComponent and the page reads not authorised', async () => {
    const r = await api('PUT', '/api/mcp/servers/outil-tickets', { name: 'outil-tickets', command: 'node', args: ['mien.js'] })
    expect(r.status).toBe(200)
    expect((await mcpServer('outil-tickets')).fromComponent).toBeUndefined()
    const page = await api('GET', ATELIER)
    expect(page.json.programs[0].authorised).toBe(false)
  })

  it('an edited server is the owner’s: authorising again is refused 409, and removing the component keeps it', async () => {
    await api('PUT', '/api/mcp/servers/outil-tickets', { name: 'outil-tickets', command: 'node', args: ['mien.js'] })
    expect((await api('PUT', PROGRAMS, { server: 'outil-tickets', authorised: true })).status).toBe(409)
    expect((await api('DELETE', ATELIER)).status).toBeLessThan(300)
    expect(await mcpNames()).toEqual(['outil-tickets'])
  })

  it('deleting the server by the MCP route drops it and the page reads not authorised; the plugin stays imported', async () => {
    const r = await api('DELETE', '/api/mcp/servers/outil-tickets')
    expect(r.status).toBe(200)
    expect(await mcpNames()).toEqual([])
    const page = await api('GET', ATELIER)
    expect(page.json.programs[0].authorised).toBe(false)
    expect(await allFiles(workspace)).toContain('.claude/skills/atelier-un/SKILL.md')
  })

  it('removing the component takes from the MCP list the server that still carries fromComponent', async () => {
    const r = await api('DELETE', ATELIER)
    expect(r.status).toBeLessThan(300)
    expect(await mcpNames()).toEqual([])
    expect((await allFiles(workspace)).filter((f) => f.includes('atelier') || f.includes('outil'))).toEqual([])
  })

  it('removing a component that never had its program authorised leaves the owner’s other servers alone', async () => {
    await api('POST', '/api/mcp/servers', { name: 'autre', command: 'echo' })
    await api('DELETE', ATELIER)
    expect(await mcpNames()).toEqual(['autre'])
  })
})

describe('the agent’s tools authorise and withdraw (B-52), as the routes do', () => {
  it('library_import with programs, library_program_set true then false, refusals told', async () => {
    const mcp = new McpStore(join(root, 'tools-data'))
    const wsT = join(root, 'tools-ws')
    const dataT = join(root, 'tools-data')
    await mkdir(wsT, { recursive: true })
    await mkdir(dataT, { recursive: true })
    const library = new LibraryService({
      store: new LibraryStore({ dataDir: dataT, workspaceRoot: wsT }),
      workspaceRoot: wsT,
      dataDir: dataT,
      engine: () => ({
        id: 'claude-code',
        skillsPath: '.claude/skills',
        zones: [
          { path: '.claude/agents', kind: 'agent', entry: '<name>.md' },
          { path: '.claude/skills', kind: 'skill', entry: '<name>/SKILL.md' },
        ],
      }),
      mcp: { store: mcp, held: () => undefined },
    })
    const service = new ShellToolsService({ dataDir: dataT, conversations: new ConversationStore(dataT), library })
    try {
      const call = (name: string, args: Record<string, string>) => service.dispatch({ userId: 'u', conversationId: 'c' }, name, args)
      expect((await call('library_catalogue_add', { repo, ref: 'main' })).ok).toBe(true)
      const id = JSON.parse((await call('library_catalogues', {}) as any).text).catalogues[0].id as string

      expect((await call('library_import', { catalogue: id, kind: 'plugin', name: 'atelier' })).ok).toBe(true)
      expect((await mcp.list()).map((s) => s.name)).toEqual([])

      const on = await call('library_program_set', { catalogue: id, kind: 'plugin', name: 'atelier', server: 'outil-tickets', authorised: 'true' })
      expect(on.ok).toBe(true)
      expect((await mcp.list()).map((s) => [s.name, s.fromComponent?.name])).toEqual([['outil-tickets', 'atelier']])

      const off = await call('library_program_set', { catalogue: id, kind: 'plugin', name: 'atelier', server: 'outil-tickets', authorised: 'false' })
      expect(off.ok).toBe(true)
      expect(await mcp.list()).toEqual([])

      expect((await call('library_program_set', { catalogue: id, kind: 'plugin', name: 'atelier', server: 'inconnu', authorised: 'true' })).ok).toBe(false)

      await call('library_remove', { catalogue: id, kind: 'plugin', name: 'atelier' })
      expect((await call('library_import', { catalogue: id, kind: 'plugin', name: 'atelier', programs: 'outil-tickets' })).ok).toBe(true)
      expect((await mcp.list()).map((s) => s.name)).toEqual(['outil-tickets'])
    } finally {
      await service.close()
    }
  })
})
