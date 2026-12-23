/**
 * Reviewer's tests for the dependency pass (task « passe »): deps-equipe and deps-commun as local git
 * catalogues on a real instance over HTTP; expected values written out from the exit criterion.
 */
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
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

const flat = (n: any): any[] => [n, ...n.children.flatMap(flat)]

describe('the preview tree', () => {
  it('revue: conventions-git (^1.2) and resumer-diff arrive, ma-skill conflict, fantome missing; nothing written', async () => {
    const r = await api('GET', '/api/library/catalogues/deps-equipe/components/plugin/revue')
    expect(r.status).toBe(200)
    const nodes = flat({ children: r.json.tree ?? r.json.arrive ?? [] , ...r.json }).filter((n) => n.name)
    const by = (name: string) => nodes.find((n: any) => n.name === name)
    expect(by('conventions-git')).toMatchObject({ state: 'arrive', version: '^1.2' })
    expect(by('resumer-diff').state).toBe('arrive')
    expect(by('ma-skill').state).toBe('conflict')
    expect(by('fantome').state).toBe('missing')
    expect(await readFile(join(workspace, '.claude/skills/ma-skill/SKILL.md'), 'utf8')).toBe(OWNER)
    expect((await stored()).imports).toEqual([])
  })
})

describe('importing revue', () => {
  it('201, pass installs conventions-git and resumer-diff as auto at their clone HEAD; ma-skill untouched; counts and cameWith', async () => {
    const put = await api('PUT', url('plugin', 'revue'))
    expect(put.status).toBe(201)
    const names = put.json.pass.installed.map((r: any) => r.name).sort()
    expect(names).toEqual(['conventions-git', 'resumer-diff'])
    for (const n of ['conventions-git', 'resumer-diff']) {
      const e = await entry(n)
      expect(e.mark).toBe('auto')
    }
    expect((await entry('conventions-git')).commit).toBe(await head(repoOf('deps-commun')))
    expect((await entry('resumer-diff')).commit).toBe(await head(repoOf('deps-equipe')))
    expect((await entry('revue')).mark).toBe('requested')
    expect(await readFile(join(workspace, '.claude/skills/ma-skill/SKILL.md'), 'utf8')).toBe(OWNER)
    expect(put.json.pass.conflicts.map((c: any) => c.name)).toContain('ma-skill')
    expect(put.json.pass.missing.map((c: any) => c.name)).toContain('fantome')

    const list = await api('GET', '/api/library')
    const all = JSON.stringify(list.json)
    const find = (name: string): any => {
      const walk = (v: any): any => {
        if (Array.isArray(v)) { for (const x of v) { const f = walk(x); if (f) return f } return undefined }
        if (v && typeof v === 'object') { if (v.name === name && 'dependencies' in v) return v; for (const x of Object.values(v)) { const f = walk(x); if (f) return f } }
        return undefined
      }
      return walk(list.json)
    }
    expect(all).toContain('cameWith')
    expect(find('revue').dependencies).toEqual({ count: 4, conflicts: 2 })
    expect(JSON.stringify(find('conventions-git').cameWith)).toContain('revue')
  })

  it('the tree of an imported revue is the same on GET and shows neededBy on a dependency', async () => {
    await api('PUT', url('plugin', 'revue'))
    const dep = await api('GET', url('plugin', 'conventions-git', 'deps-commun'))
    expect(dep.status).toBe(200)
    expect(JSON.stringify(dep.json.neededBy)).toContain('revue')
    const rev = await api('GET', url('plugin', 'revue'))
    expect(JSON.stringify(rev.json.tree)).toContain('conventions-git')
  })

  it('codex-cli: relecteur is not landed, resumer-diff still is', async () => {
    driverId = 'codex-cli'
    await reboot()
    const put = await api('PUT', url('plugin', 'revue'))
    expect(put.status).toBe(201)
    expect(put.json.pass.installed.map((r: any) => r.name)).toContain('resumer-diff')
    const { stat } = await import('node:fs/promises')
    await expect(stat(join(workspace, '.claude/agents/relecteur.md'))).rejects.toThrow()
  })

  it('re-importing an auto dependency makes it requested (200)', async () => {
    await api('PUT', url('plugin', 'revue'))
    const again = await api('PUT', url('plugin', 'conventions-git', 'deps-commun'))
    expect(again.status).toBe(200)
    expect((await entry('conventions-git')).mark).toBe('requested')
  })

  it('a requested one is still refused 409 on a second PUT', async () => {
    await api('PUT', url('plugin', 'revue'))
    await api('PUT', url('plugin', 'conventions-git', 'deps-commun'))
    expect((await api('PUT', url('plugin', 'conventions-git', 'deps-commun'))).status).toBe(409)
  })
})

describe('cycles', () => {
  it('importing the agent cyclique lands cyclique-aide as auto, no loop; tree flags cycle', async () => {
    const put = await api('PUT', url('agent', 'cyclique'))
    expect(put.status).toBe(201)
    expect(put.json.pass.installed.map((r: any) => r.name)).toEqual(['cyclique-aide'])
    expect((await entry('cyclique-aide')).mark).toBe('auto')
    const t = await api('GET', url('agent', 'cyclique'))
    expect(JSON.stringify(t.json.tree)).toContain('"cycle":true')
  })
})

describe('at boot', () => {
  it('with deps-commun unreachable nothing is removed', async () => {
    await api('PUT', url('plugin', 'revue'))
    await instance?.close(); instance = undefined
    const { rm } = await import('node:fs/promises')
    await rm(repoOf('deps-commun'), { recursive: true, force: true })
    await boot()
    expect(await entry('conventions-git')).toBeDefined()
    expect(await entry('revue')).toBeDefined()
  })

  it('a fantome skill committed to the equipe clone is installed auto at the next boot, pinned to that commit', async () => {
    await api('PUT', url('plugin', 'revue'))
    expect(await entry('fantome')).toBeUndefined()
    await instance?.close(); instance = undefined
    const clone = join(data, 'catalogues', 'deps-equipe')
    await mkdir(join(clone, 'skills/fantome'), { recursive: true })
    await writeFile(join(clone, 'skills/fantome/SKILL.md'), '---\nname: fantome\ndescription: Apparue\n---\n\nBoo.\n')
    await git(clone, 'add', '--force', '--', '.')
    await git(clone, 'commit', '-q', '--no-gpg-sign', '-m', 'fantome')
    const newHead = await head(clone)
    await boot()
    const f = await entry('fantome')
    expect(f?.mark).toBe('auto')
    expect(f?.commit).toBe(newHead)
  })
})

describe('malformed dependencies', () => {
  it('a dependencies that is not a list is ignored and the plugin imports', async () => {
    const repo = join(root, 'mal')
    await mkdir(join(repo, '.claude-plugin'), { recursive: true })
    await mkdir(join(repo, 'plugins/p/.claude-plugin'), { recursive: true })
    await mkdir(join(repo, 'plugins/p/skills/s'), { recursive: true })
    await writeFile(join(repo, '.claude-plugin/marketplace.json'), JSON.stringify({ name: 'mal', plugins: [{ name: 'p', source: './plugins/p' }] }))
    await writeFile(join(repo, 'plugins/p/.claude-plugin/plugin.json'), JSON.stringify({ name: 'p', version: '1.0.0', dependencies: 'oops' }))
    await writeFile(join(repo, 'plugins/p/skills/s/SKILL.md'), '---\nname: s\ndescription: d\n---\n\nx\n')
    await git(repo, 'init', '-q', '-b', 'main')
    await git(repo, 'add', '--force', '--', '.')
    await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'one')
    expect((await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: 'mal' })).status).toBe(201)
    const put = await api('PUT', '/api/library/components/mal/plugin/p')
    expect(put.status).toBe(201)
    expect(put.json.pass.installed).toEqual([])
  })
})
