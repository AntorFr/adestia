/**
 * Reviewer's tests for the removal (task « retrait »): deps-equipe and deps-commun as local git
 * catalogues on a real instance over HTTP; expected values written out from the exit criterion.
 */
import { cp, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const run = promisify(execFile)
const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library')
let root: string
let workspace: string
let data: string
let instance: StartedInstance | undefined
let driverId = 'claude-code'
const repos: Record<string, string> = {}
const repoOf = (id: string): string => repos[id] as string

async function boot(): Promise<void> {
  await writeFile(join(root, 'idle.sh'), '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: ${driverId}\n  command: ${join(root, 'idle.sh')}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
}
async function reboot(): Promise<void> {
  await instance?.close()
  instance = undefined
  await boot()
}
async function api(method: string, path: string, body?: unknown) {
  const r = await fetch(new URL(path, instance!.url), {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const text = await r.text()
  return { status: r.status, json: text === '' ? undefined : JSON.parse(text) }
}
const head = async (dir: string) => (await run('git', ['rev-parse', 'HEAD'], { cwd: dir })).stdout.trim()
async function catalogue(id: string): Promise<void> {
  const repo = join(root, id)
  repos[id] = repo
  await cp(join(FIX, id), repo, { recursive: true })
  await git(repo, 'init', '-q', '-b', 'main')
  await git(repo, 'add', '--force', '--', '.')
  await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'one')
  expect((await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id })).status).toBe(201)
}
const stored = async () => JSON.parse(await readFile(join(data, 'instruction-catalogues.json'), 'utf8'))
const entry = async (name: string) => (await stored()).imports.find((i: any) => i.name === name)
const url = (kind: string, name: string, cat = 'deps-equipe') => `/api/library/components/${cat}/${kind}/${name}`
const OWNER = 'MA SKILL A MOI\né\n'

beforeEach(async () => {
  driverId = 'claude-code'
  root = await tmpDir('adestia-pass-')
  workspace = join(root, 'workspace')
  data = join(root, 'data')
  await mkdir(join(workspace, '.claude/skills/ma-skill'), { recursive: true })
  await mkdir(data, { recursive: true })
  await writeFile(join(workspace, '.claude/skills/ma-skill/SKILL.md'), OWNER)
  await boot()
  await catalogue('deps-equipe')
  await catalogue('deps-commun')
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})


const exists = (p: string) => stat(join(workspace, p)).then(() => true, () => false)
const names = async () => (await stored()).imports.map((i: any) => i.name).sort()
const lockFiles = async (...ns: string[]) => (await stored()).imports.filter((i: any) => ns.includes(i.name)).flatMap((i: any) => i.lock.map((l: any) => l.file))
const OWNER_AGENT = '---\nname: mon-agent\ndescription: A moi\nskills: [resumer-diff]\n---\n\nx\n'
async function ownerAgent(): Promise<void> {
  await mkdir(join(workspace, '.claude/agents'), { recursive: true })
  await writeFile(join(workspace, '.claude/agents/mon-agent.md'), OWNER_AGENT)
}
const del = (kind: string, name: string, cat = 'deps-equipe', q = '') => api('DELETE', url(kind, name, cat) + q)
const refs = (l: any[]) => l.map((r) => r.name).sort()

describe('refusing while something uses it', () => {
  it('conventions-git alone: 409 in-use, by revue, nothing written', async () => {
    await api('PUT', url('plugin', 'revue'))
    const before = await readFile(join(data, 'instruction-catalogues.json'), 'utf8')
    const r = await del('plugin', 'conventions-git', 'deps-commun')
    expect(r.status).toBe(409)
    expect(r.json.error).toBe('in-use')
    expect(r.json.by).toEqual([{ component: { catalogue: 'deps-equipe', kind: 'plugin', name: 'revue' } }])
    expect(await readFile(join(data, 'instruction-catalogues.json'), 'utf8')).toBe(before)
    for (const f of await lockFiles('conventions-git')) expect(await exists(f)).toBe(true)
  })

  it('resumer-diff named by an owner agent: 409 by its file, files still there; same with remove', async () => {
    await ownerAgent()
    await api('PUT', url('plugin', 'revue'))
    for (const q of ['', '?dependencies=keep', '?dependencies=remove']) {
      const r = await del('skill', 'resumer-diff', 'deps-equipe', q)
      expect(r.status).toBe(409)
      expect(r.json.error).toBe('in-use')
      expect(JSON.stringify(r.json.by)).toContain('.claude/agents/mon-agent.md')
      expect(r.json.by.some((b: any) => b.file?.name === 'mon-agent' && b.file?.kind === 'agent')).toBe(true)
    }
    expect(await names()).toContain('resumer-diff')
  })

  it('assistant (skills: regle-commit, a member of conventions-git requested): removing conventions-git is 409 by assistant', async () => {
    await api('PUT', url('plugin', 'revue'))
    await api('PUT', url('plugin', 'conventions-git', 'deps-commun'))
    expect((await api('PUT', url('agent', 'assistant'))).status).toBe(201)
    // revue still names conventions-git too; take revue away first so assistant is the only one
    expect((await del('plugin', 'revue', 'deps-equipe', '?dependencies=keep')).status).toBe(204)
    const r = await del('plugin', 'conventions-git', 'deps-commun', '?dependencies=remove')
    expect(r.status).toBe(409)
    expect(r.json.by).toEqual([{ component: { catalogue: 'deps-equipe', kind: 'agent', name: 'assistant' } }])
    expect(await names()).toContain('conventions-git')
  })

  it('cyclique with keep: 409, cyclique-aide stays and names it', async () => {
    await api('PUT', url('agent', 'cyclique'))
    const r = await del('agent', 'cyclique')
    expect(r.status).toBe(409)
    expect(r.json.by).toEqual([{ component: { catalogue: 'deps-equipe', kind: 'skill', name: 'cyclique-aide' } }])
    expect(await names()).toEqual(['cyclique', 'cyclique-aide'])
  })

  it('a component that is not imported: 404', async () => {
    expect((await del('plugin', 'revue')).status).toBe(404)
    expect((await api('GET', url('plugin', 'revue') + '/removal')).status).toBe(404)
  })
})

describe('removing with the dependencies', () => {
  it('revue + remove: conventions-git leaves with it, resumer-diff stays while the owner agent names it; announced by GET removal', async () => {
    await ownerAgent()
    await api('PUT', url('plugin', 'revue'))
    const lockOfGone = await lockFiles('revue', 'conventions-git')
    expect(lockOfGone.length).toBeGreaterThan(0)
    const info = await api('GET', url('plugin', 'revue') + '/removal')
    expect(info.status).toBe(200)
    expect(refs(info.json.remove.leaving)).toEqual(['conventions-git', 'revue'])
    expect(info.json.remove.staying).toHaveLength(1)
    expect(info.json.remove.staying[0].ref).toMatchObject({ name: 'resumer-diff', kind: 'skill' })
    expect(info.json.remove.staying[0].because.file.path).toBe('.claude/agents/mon-agent.md')
    expect(info.json.blockedBy).toEqual([])
    expect(info.json.remove.blockedBy).toEqual([])
    expect(await names()).toEqual(['conventions-git', 'resumer-diff', 'revue'])

    const r = await del('plugin', 'revue', 'deps-equipe', '?dependencies=remove')
    expect(r.status).toBe(204)
    expect(await names()).toEqual(['resumer-diff'])
    for (const f of lockOfGone) expect(await exists(f)).toBe(false)
    expect(await exists('.claude/agents/mon-agent.md')).toBe(true)
    expect((await entry('resumer-diff')).mark).toBe('auto')
    expect(await readFile(join(workspace, '.claude/skills/ma-skill/SKILL.md'), 'utf8')).toBe(OWNER)
  })

  it('without an owner agent, remove takes everything: nothing auto is left', async () => {
    await api('PUT', url('plugin', 'revue'))
    const gone = await lockFiles('revue', 'conventions-git', 'resumer-diff')
    const info = await api('GET', url('plugin', 'revue') + '/removal')
    expect(refs(info.json.remove.leaving)).toEqual(['conventions-git', 'resumer-diff', 'revue'])
    expect(info.json.remove.staying).toEqual([])
    expect((await del('plugin', 'revue', 'deps-equipe', '?dependencies=remove')).status).toBe(204)
    expect(await names()).toEqual([])
    for (const f of gone) expect(await exists(f)).toBe(false)
  })

  it('cyclique + remove: leaves with cyclique-aide', async () => {
    await api('PUT', url('agent', 'cyclique'))
    const gone = await lockFiles('cyclique', 'cyclique-aide')
    expect(gone.length).toBeGreaterThan(0)
    const info = await api('GET', url('agent', 'cyclique') + '/removal')
    expect(refs(info.json.remove.leaving)).toEqual(['cyclique', 'cyclique-aide'])
    expect(info.json.remove.blockedBy).toEqual([])
    expect(info.json.keep.blockedBy.length).toBe(1)
    expect(info.json.blockedBy.length).toBe(1)
    expect((await del('agent', 'cyclique', 'deps-equipe', '?dependencies=remove')).status).toBe(204)
    expect(await names()).toEqual([])
    for (const f of gone) expect(await exists(f)).toBe(false)
  })

  it('a dependency imported before revue (requested) stays on remove, announced was-there', async () => {
    await api('PUT', url('plugin', 'conventions-git', 'deps-commun'))
    await api('PUT', url('plugin', 'revue'))
    const info = await api('GET', url('plugin', 'revue') + '/removal')
    expect(info.json.remove.leaving.map((r: any) => r.name)).not.toContain('conventions-git')
    expect(info.json.remove.staying.find((s: any) => s.ref.name === 'conventions-git').because).toBe('was-there')
    expect((await del('plugin', 'revue', 'deps-equipe', '?dependencies=remove')).status).toBe(204)
    expect(await names()).toContain('conventions-git')
  })
})

describe('removing and keeping the dependencies', () => {
  it('revue + keep and the default: both dependencies stay, requested', async () => {
    for (const q of ['?dependencies=keep', '']) {
      await api('PUT', url('plugin', 'revue'))
      const info = await api('GET', url('plugin', 'revue') + '/removal')
      expect(refs(info.json.keep.kept)).toEqual(['conventions-git', 'resumer-diff'])
      const gone = await lockFiles('revue')
      expect((await del('plugin', 'revue', 'deps-equipe', q)).status).toBe(204)
      expect(await names()).toEqual(['conventions-git', 'resumer-diff'])
      expect((await entry('conventions-git')).mark).toBe('requested')
      expect((await entry('resumer-diff')).mark).toBe('requested')
      for (const f of gone) expect(await exists(f)).toBe(false)
      // clean for the next round
      expect((await del('skill', 'resumer-diff')).status).toBe(204)
      expect((await del('plugin', 'conventions-git', 'deps-commun')).status).toBe(204)
      expect(await names()).toEqual([])
    }
  })

  it('an unknown dependencies value behaves as keep', async () => {
    await api('PUT', url('plugin', 'revue'))
    expect((await del('plugin', 'revue', 'deps-equipe', '?dependencies=bogus')).status).toBe(204)
    expect(await names()).toEqual(['conventions-git', 'resumer-diff'])
  })

  it('the removal survives a reboot: nothing comes back', async () => {
    await api('PUT', url('plugin', 'revue'))
    await del('plugin', 'revue', 'deps-equipe', '?dependencies=remove')
    await reboot()
    expect(await names()).toEqual([])
  })
})

describe('the agent’s tools', () => {
  it('library_removal and library_remove(dependencies) do the same as the routes, refusal included', async () => {
    const { ShellToolsService } = await import('../src/shell-tools.js')
    const { ConversationStore } = await import('../src/conversations.js')
    const { LibraryStore } = await import('../src/library-store.js')
    const { LibraryService } = await import('../src/library-service.js')
    await instance?.close(); instance = undefined
    const store = new LibraryStore({ dataDir: data, workspaceRoot: workspace })
    const library = new LibraryService({
      store,
      workspaceRoot: workspace,
      dataDir: data,
      engine: () => ({
        id: 'claude-code',
        skillsPath: '.claude/skills',
        zones: [
          { path: 'CLAUDE.md', kind: 'instruction' },
          { path: '.claude/agents', kind: 'agent', entry: '<name>.md' },
          { path: '.claude/skills', kind: 'skill', entry: '<name>/SKILL.md' },
        ],
      }),
    })
    const service = new ShellToolsService({ dataDir: data, conversations: new ConversationStore(data), library })
    try {
      const names_ = service.specs().map((s) => s.name)
      expect(names_).toEqual(expect.arrayContaining(['library_removal', 'library_remove']))
      const call = (n: string, a: Record<string, string>) => service.dispatch({ userId: 'chloe', conversationId: 'c' }, n, a)
      const eq = { catalogue: 'deps-equipe', kind: 'plugin', name: 'revue' }
      expect(await call('library_import', eq)).toMatchObject({ ok: true })
      const removal = await call('library_removal', eq)
      expect(removal.ok).toBe(true)
      const body = JSON.parse((removal as any).text)
      expect(refs(body.remove.leaving)).toEqual(['conventions-git', 'resumer-diff', 'revue'])
      expect(await call('library_remove', { catalogue: 'deps-commun', kind: 'plugin', name: 'conventions-git' })).toMatchObject({
        ok: false, error: expect.stringContaining('in-use'),
      })
      const refused = await call('library_remove', { catalogue: 'deps-commun', kind: 'plugin', name: 'conventions-git' })
      expect((refused as any).error).toContain('revue')
      expect(await call('library_remove', { ...eq, dependencies: 'sometimes' })).toMatchObject({ ok: false })
      expect(await call('library_remove', { ...eq, dependencies: 'remove' })).toMatchObject({ ok: true })
      expect((await stored()).imports).toEqual([])
    } finally {
      await service.close()
    }
  })
})
