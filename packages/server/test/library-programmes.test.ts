/**
 * The programmes of a component (task « programmes-serveur »): off until a person
 * authorises them, handed back to the owner who edits them. The catalogue is the
 * test one fixtures/library/programmes made a local git repository. Expected
 * values are written out, not read back.
 */
import { cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ConversationStore } from '../src/conversations.js'
import { LibraryService, heldAbove } from '../src/library-service.js'
import { removeImport } from '../src/library-land.js'
import { LibraryStore } from '../src/library-store.js'
import { McpStore } from '../src/mcp-store.js'
import { ShellToolsService } from '../src/shell-tools.js'
import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library/programmes')
const exists = (path: string) => stat(path).then(() => true, () => false)
const SUIVI = '/api/library/components/programmes/plugin/suivi'
const CASSE = '/api/library/components/programmes/plugin/casse'
const CODEX = '/api/library/components/programmes/skill/codex-outil'
const FILE = '.adestia/library/programmes/suivi/server/index.js'

let root: string
let workspace: string
let data: string
let repo: string
let instance: StartedInstance | undefined

async function boot(driver = 'claude-code'): Promise<void> {
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: ${driver}\n  command: ${idle}\n`,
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
async function files(dir: string): Promise<string[]> {
  const out: string[] = []
  const walk = async (d: string, rel: string): Promise<void> => {
    for (const entry of await readdir(d, { withFileTypes: true }).catch(() => [])) {
      const next = rel === '' ? entry.name : `${rel}/${entry.name}`
      if (entry.isDirectory()) await walk(join(d, entry.name), next)
      else out.push(next)
    }
  }
  await walk(dir, '')
  return out.sort()
}
const mcpFile = async (): Promise<any[]> => {
  const raw = await readFile(join(data, 'mcp-servers.json'), 'utf8').catch(() => '')
  if (raw === '') return []
  const parsed = JSON.parse(raw)
  return Array.isArray(parsed) ? parsed : (parsed.servers ?? [])
}
const importsOf = async (): Promise<any[]> =>
  JSON.parse(await readFile(join(data, 'instruction-catalogues.json'), 'utf8')).imports ?? []

beforeEach(async () => {
  root = await tmpDir('adestia-libprog-')
  workspace = join(root, 'workspace')
  data = join(root, 'data')
  repo = join(root, 'catalogue-repo')
  await mkdir(workspace, { recursive: true })
  await mkdir(data, { recursive: true })
  await cp(FIXTURE, repo, { recursive: true })
  await git(repo, 'init', '-q', '-b', 'main')
  await git(repo, 'add', '--force', '--', '.')
  await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'first')
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

async function ready(driver?: string): Promise<void> {
  await boot(driver)
  const created = await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: 'programmes' })
  expect(created.status).toBe(201)
}

describe('a program stays off until authorised', () => {
  it('importing suivi without programs writes no server, no hook, and the detail shows both', async () => {
    await ready()
    const before = await files(workspace)
    const put = await api('PUT', SUIVI)
    expect(put.status).toBe(201)
    expect(put.json.import.programs).toEqual([])
    expect(await mcpFile()).toEqual([])
    const added = (await files(workspace)).filter((f) => !before.includes(f))
    expect(added.filter((f) => f.includes('settings.json') || f.includes('hooks'))).toEqual([])
    expect(await exists(join(workspace, FILE))).toBe(false)
    expect(await exists(join(workspace, '.claude/settings.json'))).toBe(false)

    const detail = await api('GET', SUIVI)
    expect(detail.status).toBe(200)
    expect(detail.json.programs).toHaveLength(1)
    expect(detail.json.programs[0]).toMatchObject({ server: 'suivi-tickets', transport: 'stdio', command: 'node', authorised: false })
    expect(JSON.stringify(detail.json.hooks)).toContain('PreToolUse')
    expect(JSON.stringify(detail.json)).not.toContain('SUIVI_MODE')
  })

  it('the list shows programs and hooks of a component not yet imported', async () => {
    await ready()
    const listed = await api('GET', '/api/library/catalogues/programmes/components')
    const suivi = listed.json.components.find((c: any) => c.name === 'suivi')
    expect(suivi.programs.map((p: any) => p.server)).toEqual(['suivi-tickets'])
    expect(JSON.stringify(suivi.hooks)).toContain('PreToolUse')
    expect(JSON.stringify(suivi)).not.toContain('SUIVI_MODE')
  })

  it('PUT programs authorises then withdraws: server, file, lock and import entry come and go together', async () => {
    await ready()
    await api('PUT', SUIVI)
    const on = await api('PUT', `${SUIVI}/programs`, { server: 'suivi-tickets', authorised: true })
    expect(on.status).toBe(200)
    const servers = await mcpFile()
    expect(servers).toHaveLength(1)
    expect(servers[0]).toMatchObject({
      name: 'suivi-tickets',
      command: 'node',
      args: ['.adestia/library/programmes/suivi/server/index.js'],
      fromComponent: { catalogue: 'programmes', kind: 'plugin', name: 'suivi' },
    })
    expect(await readFile(join(workspace, FILE), 'utf8')).toContain('stand-in MCP server')
    const imp = (await importsOf())[0]
    expect(imp.programs).toEqual([{ server: 'suivi-tickets', sha256: expect.stringMatching(/^[0-9a-f]{64}$/) }])
    expect(imp.lock.filter((l: any) => l.kind === 'program-file')).toEqual([
      expect.objectContaining({ file: FILE, member: 'suivi-tickets' }),
    ])
    expect((await api('GET', SUIVI)).json.programs[0].authorised).toBe(true)

    // A second authorisation changes nothing.
    expect((await api('PUT', `${SUIVI}/programs`, { server: 'suivi-tickets', authorised: true })).status).toBe(200)
    expect(await mcpFile()).toHaveLength(1)
    expect((await importsOf())[0].programs).toHaveLength(1)

    const off = await api('PUT', `${SUIVI}/programs`, { server: 'suivi-tickets', authorised: false })
    expect(off.status).toBe(200)
    expect(await mcpFile()).toEqual([])
    expect(await exists(join(workspace, FILE))).toBe(false)
    const after = (await importsOf())[0]
    expect(after.programs).toEqual([])
    expect(after.lock.filter((l: any) => l.kind === 'program-file')).toEqual([])
    expect((await api('GET', SUIVI)).json.programs[0].authorised).toBe(false)
  })

  it('refuses a bad body, an unknown program, a component not imported', async () => {
    await ready()
    expect((await api('PUT', `${SUIVI}/programs`, { server: 'suivi-tickets', authorised: true })).status).toBe(404)
    await api('PUT', SUIVI)
    expect((await api('PUT', `${SUIVI}/programs`, { server: 'suivi-tickets' })).status).toBe(400)
    expect((await api('PUT', `${SUIVI}/programs`, { server: '', authorised: true })).status).toBe(400)
    expect((await api('PUT', `${SUIVI}/programs`, { server: 'suivi-tickets', authorised: 'true' })).status).toBe(400)
    const unknown = await api('PUT', `${SUIVI}/programs`, { server: 'nope', authorised: true })
    expect(unknown.status).toBe(404)
    expect(await mcpFile()).toEqual([])
  })

  it('import with programs authorises in the same gesture; an unnamed one stays off; a wrong list is 400', async () => {
    await ready()
    expect((await api('PUT', SUIVI, { programs: 'suivi-tickets' })).status).toBe(400)
    expect((await api('PUT', SUIVI, { programs: [1] })).status).toBe(400)
    expect(await mcpFile()).toEqual([])
    const put = await api('PUT', SUIVI, { programs: ['suivi-tickets'] })
    expect(put.status).toBe(201)
    expect(put.json.programs).toEqual([{ server: 'suivi-tickets' }])
    expect(put.json.import.programs.map((p: any) => p.server)).toEqual(['suivi-tickets'])
    expect((await mcpFile()).map((s) => s.name)).toEqual(['suivi-tickets'])
    expect(await exists(join(workspace, FILE))).toBe(true)
  })

  it('import naming a program the component lacks imports anyway and reports the refusal', async () => {
    await ready()
    const put = await api('PUT', SUIVI, { programs: ['nope'] })
    expect(put.status).toBe(201)
    expect(put.json.programs).toEqual([{ server: 'nope', refusal: 'no such program' }])
    expect(await mcpFile()).toEqual([])
    expect((await importsOf())).toHaveLength(1)
  })

  it('a taken name: import succeeds without the program and names the refusal; PUT programs says 409', async () => {
    await ready()
    const added = await api('POST', '/api/mcp/servers', { name: 'suivi-tickets', command: 'echo' })
    expect(added.status).toBeLessThan(300)
    const put = await api('PUT', SUIVI, { programs: ['suivi-tickets'] })
    expect(put.status).toBe(201)
    expect(put.json.programs).toEqual([{ server: 'suivi-tickets', refusal: 'server-name-taken' }])
    expect((await importsOf())[0].programs).toEqual([])
    expect(await exists(join(workspace, FILE))).toBe(false)
    const again = await api('PUT', `${SUIVI}/programs`, { server: 'suivi-tickets', authorised: true })
    expect(again.status).toBe(409)
    expect(again.json).toMatchObject({ error: 'server-name-taken', server: 'suivi-tickets' })
    // The owner's server is untouched.
    const stored = await mcpFile()
    expect(stored).toHaveLength(1)
    expect(stored[0].command).toBe('echo')
    expect(stored[0].fromComponent).toBeUndefined()
  })

  it('a program of an `auto` landing is never authorised, whatever the list says', async () => {
    await ready()
    const service = (instance as any)
    void service
    const store = new LibraryStore({ dataDir: data, workspaceRoot: workspace })
    const mcp = new McpStore(data)
    const library = new LibraryService({
      store,
      workspaceRoot: workspace,
      dataDir: data,
      engine: () => ({ id: 'claude-code', skillsPath: '.claude/skills', zones: [
        { path: '.claude/agents', kind: 'agent', entry: '<name>.md' },
        { path: '.claude/skills', kind: 'skill', entry: '<name>/SKILL.md' },
      ] }),
      mcp: { store: mcp, held: () => undefined },
    })
    const done = await library.import('programmes', 'plugin', 'suivi', { programs: ['suivi-tickets'], mark: 'auto' })
    expect(done.status).toBe(201)
    expect(await mcp.list()).toEqual([])
    expect(await exists(join(workspace, FILE))).toBe(false)
  })
})

describe('a program that cannot be read, a program that is http', () => {
  it('casse reads invalid and its authorisation answers 422 with nothing written', async () => {
    await ready()
    await api('PUT', CASSE)
    const detail = await api('GET', CASSE)
    expect(detail.status).toBe(200)
    expect(detail.json.programs).toHaveLength(1)
    expect(detail.json.programs[0].server).toBe('casse')
    expect(typeof detail.json.programs[0].invalid).toBe('string')
    const on = await api('PUT', `${CASSE}/programs`, { server: 'casse', authorised: true })
    expect(on.status).toBe(422)
    expect(on.json.error).toBe('invalid')
    expect(await mcpFile()).toEqual([])
    const viaImport = await api('PUT', CASSE, { programs: ['casse'] })
    expect([201, 409]).toContain(viaImport.status)
  })

  it('docs-search of codex-outil reads as an http program', async () => {
    await ready('codex-cli')
    const put = await api('PUT', CODEX)
    expect(put.status).toBe(201)
    const detail = await api('GET', CODEX)
    expect(detail.status).toBe(200)
    expect(detail.json.programs).toHaveLength(1)
    expect(detail.json.programs[0]).toMatchObject({ server: 'docs-search', transport: 'http', url: 'https://docs.example.test/mcp' })
    expect(detail.json.programs[0].invalid).toBeUndefined()
    const on = await api('PUT', `${CODEX}/programs`, { server: 'docs-search', authorised: true })
    expect(on.status).toBe(200)
    expect((await mcpFile())[0]).toMatchObject({ name: 'docs-search', url: 'https://docs.example.test/mcp' })
    expect(await files(workspace)).not.toContain('.adestia/library/programmes/codex-outil/docs-search')
  })
})

describe('E-10 gets the server back', () => {
  async function authorised(): Promise<void> {
    await ready()
    expect((await api('PUT', SUIVI, { programs: ['suivi-tickets'] })).status).toBe(201)
  }

  it('PUT /api/mcp/servers on it drops fromComponent and the import entry', async () => {
    await authorised()
    const shown = (await api('GET', '/api/mcp/servers')).json
    const row = (shown.servers ?? shown).find((s: any) => s.name === 'suivi-tickets')
    expect(row.fromComponent).toEqual({ catalogue: 'programmes', kind: 'plugin', name: 'suivi' })
    const put = await api('PUT', '/api/mcp/servers/suivi-tickets', {
      name: 'suivi-tickets', command: 'node', args: ['mon-serveur.js'],
      fromComponent: { catalogue: 'programmes', kind: 'plugin', name: 'suivi' },
    })
    expect(put.status).toBe(200)
    const stored = (await mcpFile())[0]
    expect(stored.args).toEqual(['mon-serveur.js'])
    expect(stored.fromComponent).toBeUndefined()
    expect((await importsOf())[0].programs).toEqual([])
    // Removing the component leaves the owner's server.
    expect((await api('DELETE', SUIVI)).status).toBe(204)
    expect((await mcpFile()).map((s) => s.name)).toEqual(['suivi-tickets'])
  })

  it('DELETE of it drops the import entry', async () => {
    await authorised()
    const del = await api('DELETE', '/api/mcp/servers/suivi-tickets')
    expect(del.status).toBe(200)
    expect(await mcpFile()).toEqual([])
    expect((await importsOf())[0].programs).toEqual([])
  })

  it('a request cannot claim fromComponent on a server it adds', async () => {
    await authorised()
    const post = await api('POST', '/api/mcp/servers', {
      name: 'autre', command: 'echo', fromComponent: { catalogue: 'programmes', kind: 'plugin', name: 'suivi' },
    })
    expect(post.status).toBeLessThan(300)
    const autre = (await mcpFile()).find((s) => s.name === 'autre')
    expect(autre.fromComponent).toBeUndefined()
    // Removing suivi must leave it.
    await api('DELETE', SUIVI)
    expect((await mcpFile()).map((s) => s.name)).toEqual(['autre'])
  })

  it('removing the component takes the server it still carries, and its file', async () => {
    await authorised()
    expect((await api('DELETE', SUIVI)).status).toBe(204)
    expect(await mcpFile()).toEqual([])
    expect(await exists(join(workspace, FILE))).toBe(false)
    expect(await importsOf()).toEqual([])
  })

  it('removeImport called directly releases the carried servers, and only this import’s', async () => {
    const mcp = new McpStore(data)
    const mine = { catalogue: 'c', kind: 'plugin' as const, name: 'p' }
    await mcp.save([
      { name: 'a', command: 'x', fromComponent: mine } as any,
      { name: 'b', command: 'x', fromComponent: { ...mine, name: 'other' } } as any,
      { name: 'c', command: 'x' } as any,
    ])
    const out = await removeImport(workspace, { ...mine, lock: [] }, new Set(), mcp)
    expect(out.releasedPrograms).toEqual(['a'])
    expect((await mcp.list()).map((s) => s.name)).toEqual(['b', 'c'])
    // Without the store, nothing is released.
    await mcp.save([{ name: 'a', command: 'x', fromComponent: mine } as any])
    await removeImport(workspace, { ...mine, lock: [] })
    expect((await mcp.list()).map((s) => s.name)).toEqual(['a'])
  })
})

describe('the agent’s tools', () => {
  it('library_import with programs and library_program_set do the same gestures', async () => {
    const store = new LibraryStore({ dataDir: data, workspaceRoot: workspace })
    const mcp = new McpStore(data)
    const library = new LibraryService({
      store, workspaceRoot: workspace, dataDir: data,
      engine: () => ({ id: 'claude-code', skillsPath: '.claude/skills', zones: [
        { path: '.claude/agents', kind: 'agent', entry: '<name>.md' },
        { path: '.claude/skills', kind: 'skill', entry: '<name>/SKILL.md' },
      ] }),
      mcp: { store: mcp, held: () => undefined },
    })
    const service = new ShellToolsService({ dataDir: data, conversations: new ConversationStore(data), library })
    try {
      const names = service.specs().map((s) => s.name)
      expect(names).toEqual(expect.arrayContaining(['library_import', 'library_program_set']))
      const call = (name: string, args: Record<string, string>) => service.dispatch({ userId: 'u', conversationId: 'c' }, name, args)
      await call('library_catalogue_add', { repo, ref: 'main' })
      const id = JSON.parse((await call('library_catalogues', {}) as any).text).catalogues[0].id as string

      const imp = await call('library_import', { catalogue: id, kind: 'plugin', name: 'suivi' })
      expect(imp.ok).toBe(true)
      expect(await mcp.list()).toEqual([])

      const on = await call('library_program_set', { catalogue: id, kind: 'plugin', name: 'suivi', server: 'suivi-tickets', authorised: 'true' })
      expect(on.ok).toBe(true)
      expect((await mcp.list()).map((s) => s.name)).toEqual(['suivi-tickets'])
      expect(await exists(join(workspace, `.adestia/library/${id}/suivi/server/index.js`))
        || await exists(join(workspace, FILE))).toBe(true)

      expect(await call('library_program_set', { catalogue: id, kind: 'plugin', name: 'suivi', server: 'suivi-tickets', authorised: 'maybe' }))
        .toMatchObject({ ok: false })
      const off = await call('library_program_set', { catalogue: id, kind: 'plugin', name: 'suivi', server: 'suivi-tickets', authorised: 'false' })
      expect(off.ok).toBe(true)
      expect(await mcp.list()).toEqual([])

      await call('library_remove', { catalogue: id, kind: 'plugin', name: 'suivi' })
      const withPrograms = await call('library_import', { catalogue: id, kind: 'plugin', name: 'suivi', programs: 'suivi-tickets' })
      expect(withPrograms.ok).toBe(true)
      expect((await mcp.list()).map((s) => s.name)).toEqual(['suivi-tickets'])
    } finally {
      await service.close()
    }
  })
})

describe('the guards around authorising', () => {
  const engine = () => ({ id: 'claude-code', skillsPath: '.claude/skills', zones: [
    { path: '.claude/agents', kind: 'agent' as const, entry: '<name>.md' },
    { path: '.claude/skills', kind: 'skill' as const, entry: '<name>/SKILL.md' },
  ] })

  it('heldAbove names the operator’s config first, then an ACTIVE plugin only', () => {
    const held = heldAbove(
      { mcpServers: [{ name: 'a' }] },
      [
        { active: true, manifest: { id: 'p1', mcpServers: [{ name: 'a' }, { name: 'b' }] } },
        { active: false, manifest: { id: 'p2', mcpServers: [{ name: 'c' }] } },
      ],
    )
    expect(held('a')).toEqual({ source: 'config' })
    expect(held('b')).toEqual({ source: 'plugin', owner: 'p1' })
    expect(held('c')).toBeUndefined()
    expect(held('d')).toBeUndefined()
  })

  it('a name held above (a plugin) refuses with 409 server-name-taken and writes nothing', async () => {
    await mkdir(workspace, { recursive: true })
    const mcp = new McpStore(data)
    const library = new LibraryService({
      store: new LibraryStore({ dataDir: data, workspaceRoot: workspace }), workspaceRoot: workspace, dataDir: data, engine,
      mcp: { store: mcp, held: (n) => (n === 'suivi-tickets' ? { source: 'plugin', owner: 'autre-plugin' } : undefined) },
    })
    await library.store.update((s) => ({ store: { ...s, catalogues: [...s.catalogues, { id: 'programmes', repo, ref: 'main' } as any] }, result: undefined }))
    expect((await library.import('programmes', 'plugin', 'suivi')).status).toBe(201)
    const out = await library.setProgram('programmes', 'plugin', 'suivi', 'suivi-tickets', true)
    expect(out.status).toBe(409)
    expect(out.body).toMatchObject({ error: 'server-name-taken', holder: { source: 'plugin', owner: 'autre-plugin' } })
    expect(await mcp.list()).toEqual([])
    expect(await exists(join(workspace, FILE))).toBe(false)
  })

  it('a failing write of the import store takes the server and its file back', async () => {
    const mcp = new McpStore(data)
    const store = new LibraryStore({ dataDir: data, workspaceRoot: workspace })
    const library = new LibraryService({ store, workspaceRoot: workspace, dataDir: data, engine, mcp: { store: mcp, held: () => undefined } })
    await store.update((s) => ({ store: { ...s, catalogues: [...s.catalogues, { id: 'programmes', repo, ref: 'main' } as any] }, result: undefined }))
    expect((await library.import('programmes', 'plugin', 'suivi')).status).toBe(201)
    const real = store.update.bind(store)
    store.update = (async () => { throw new Error('disk full') }) as any
    await expect(library.setProgram('programmes', 'plugin', 'suivi', 'suivi-tickets', true)).rejects.toThrow('disk full')
    store.update = real
    expect(await mcp.list()).toEqual([])
    expect(await exists(join(workspace, FILE))).toBe(false)
  })
})
