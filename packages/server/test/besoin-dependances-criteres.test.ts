/**
 * Feature `adestia-bibliotheque-dependances`, written from its exit criterion alone (B-44, B-45, B-53; P-28), by the
 * routes of a real instance on catalogues built in the test. Every expected value is written out by hand.
 * The cases here: the import brings both kinds of dependency `auto`; a name the owner holds is a Conflit and the
 * parent still lands; a name nobody offers is Introuvable; the three removal answers; the 409s; cycles; the restart
 * pass (catalogue that does not answer removes nothing; a later-offered dependency lands pinned at the clone head).
 */
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

let root: string
let ws: string
let instance: StartedInstance | undefined

async function put(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, text)
}
const skill = (name: string, d = 'une skill') => `---\nname: ${name}\ndescription: ${d}\n---\n\nCorps de ${name}.\n`
const agent = (name: string, skills: string[], d = 'un agent') => `---\nname: ${name}\ndescription: ${d}\nskills: [${skills.join(', ')}]\n---\n\nCorps.\n`
const market = (name: string, plugins: string[]) => JSON.stringify({ name, plugins: plugins.map((p) => ({ name: p, source: `./plugins/${p}` })) })
const manifest = (name: string, deps: Array<{ name: string; marketplace: string }> = []) =>
  JSON.stringify({ name, version: '1.0.0', description: name, ...(deps.length > 0 ? { dependencies: deps } : {}) })
async function commit(repo: string): Promise<string> {
  if (!(await stat(join(repo, '.git')).catch(() => undefined))) await git(repo, 'init', '-q', '-b', 'main')
  await git(repo, 'add', '--force', '--', '.')
  await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'one')
  return (await readFile(join(repo, '.git/refs/heads/main'), 'utf8')).trim()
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
const declare = async (id: string) => expect((await api('POST', '/api/instruction-catalogues', { repo: join(root, id), ref: 'main', id })).status).toBe(201)
const C = (cat: string, kind: string, name: string) => `/api/library/components/${cat}/${kind}/${name}`
const PREVIEW = (cat: string, kind: string, name: string) => `/api/library/catalogues/${cat}/components/${kind}/${name}`
const marks = async () => ((await api('GET', '/api/library')).json.imports as any[]).map((i) => `${i.name}:${i.mark}`).sort()
const states = (tree: any[]) => Object.fromEntries(tree.map((n) => [n.name, n.state]))

async function boot(): Promise<void> {
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
}
async function restart(): Promise<void> {
  await instance?.close()
  instance = undefined
  await boot()
}

/** cat-a: plugin parent (needs plugin dp of cat-b, plugin rien of cat-b which nobody offers; its agent ag names the skill offerte); cat-b: plugin dp. */
async function catalogues(): Promise<void> {
  const a = join(root, 'cat-a')
  const b = join(root, 'cat-b')
  await put(join(a, '.claude-plugin/marketplace.json'), market('cat-a', ['parent']))
  await put(join(a, 'plugins/parent/.claude-plugin/plugin.json'), manifest('parent', [{ name: 'dp', marketplace: 'cat-b' }, { name: 'rien', marketplace: 'cat-b' }]))
  await put(join(a, 'plugins/parent/agents/ag.md'), agent('ag', ['offerte', 'enfin']))
  await put(join(a, 'skills/offerte/SKILL.md'), skill('offerte'))
  await put(join(b, '.claude-plugin/marketplace.json'), market('cat-b', ['dp']))
  await put(join(b, 'plugins/dp/.claude-plugin/plugin.json'), manifest('dp'))
  await put(join(b, 'plugins/dp/skills/sk/SKILL.md'), skill('sk'))
  await commit(a)
  await commit(b)
  await declare('cat-a')
  await declare('cat-b')
}

beforeEach(async () => {
  root = await tmpDir('adestia-depscrit-')
  ws = join(root, 'workspace')
  await mkdir(ws, { recursive: true })
  await mkdir(join(root, 'data'), { recursive: true })
  await writeFile(join(root, 'idle.sh'), '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${join(root, 'data')}\nworkspace:\n  root: ${ws}\ndriver:\n  id: claude-code\n  command: ${join(root, 'idle.sh')}\n`,
  )
  await boot()
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe('import: the dependencies come with it', () => {
  it('a plugin dependency of another declared catalogue and a skill named by skills: arrive auto; the unoffered one is Introuvable', async () => {
    // red if the pass installs nothing, or stores the mark differently
    await catalogues()
    const preview = await api('GET', PREVIEW('cat-a', 'plugin', 'parent'))
    expect(preview.status).toBe(200)
    expect(states(preview.json.tree)).toEqual({ dp: 'arrive', rien: 'missing', offerte: 'arrive', enfin: 'missing' })
    const r = await api('PUT', C('cat-a', 'plugin', 'parent'))
    expect(r.status).toBe(201)
    expect(await marks()).toEqual(['dp:auto', 'offerte:auto', 'parent:requested'])
    const detail = await api('GET', C('cat-a', 'plugin', 'parent'))
    expect(states(detail.json.tree)).toEqual({ dp: 'present', rien: 'missing', offerte: 'present', enfin: 'missing' })
    const overview = (await api('GET', '/api/library')).json.imports.find((i: any) => i.name === 'parent')
    expect(overview.dependencies).toEqual({ count: 4, conflicts: 2 })
    expect(await readFile(join(ws, '.claude/skills/offerte/SKILL.md'), 'utf8')).toContain('Corps de offerte.')
    expect(await readFile(join(ws, '.claude/skills/sk/SKILL.md'), 'utf8')).toContain('Corps de sk.')
  })

  it('a dependency whose name an owner file holds is not laid down: Conflit, the file untouched, the parent imported', async () => {
    // red if the owner's file is overwritten, or the import is refused
    await catalogues()
    await put(join(ws, '.claude/skills/offerte/SKILL.md'), skill('offerte', 'la mienne'))
    const preview = await api('GET', PREVIEW('cat-a', 'plugin', 'parent'))
    expect(states(preview.json.tree)).toEqual({ dp: 'arrive', rien: 'missing', offerte: 'conflict', enfin: 'missing' })
    expect((await api('PUT', C('cat-a', 'plugin', 'parent'))).status).toBe(201)
    expect(await marks()).toEqual(['dp:auto', 'parent:requested'])
    expect(await readFile(join(ws, '.claude/skills/offerte/SKILL.md'), 'utf8')).toBe(skill('offerte', 'la mienne'))
    const detail = await api('GET', C('cat-a', 'plugin', 'parent'))
    expect(states(detail.json.tree).offerte).toBe('conflict')
    const overview = (await api('GET', '/api/library')).json.imports.find((i: any) => i.name === 'parent')
    expect(overview.dependencies).toEqual({ count: 4, conflicts: 3 })
  })

  it('importing an auto dependency by hand makes it requested', async () => {
    await catalogues()
    await api('PUT', C('cat-a', 'plugin', 'parent'))
    const r = await api('PUT', C('cat-b', 'plugin', 'dp'))
    expect(r.status).toBeLessThan(300)
    expect(await marks()).toEqual(['dp:requested', 'offerte:auto', 'parent:requested'])
  })
})

describe('removal: three answers', () => {
  it('« avec ses dépendances » removes the auto ones nothing else reaches and keeps what an owner file or another component names', async () => {
    // red if an owner file's naming does not protect, or the auto ones stay
    await catalogues()
    await api('PUT', C('cat-a', 'plugin', 'parent'))
    await put(join(ws, '.claude/agents/mien.md'), agent('mien', ['offerte']))
    const removal = await api('GET', `${C('cat-a', 'plugin', 'parent')}/removal`)
    expect(removal.status).toBe(200)
    expect(removal.json.remove.leaving.map((c: any) => c.name).sort()).toEqual(['dp', 'parent'])
    expect(JSON.stringify(removal.json.remove.staying)).toContain('offerte')
    expect((await api('DELETE', `${C('cat-a', 'plugin', 'parent')}?dependencies=remove`)).status).toBe(204)
    expect(await marks()).toEqual(['offerte:auto'])
    await expect(stat(join(ws, '.claude/skills/sk/SKILL.md'))).rejects.toThrow()
    await expect(stat(join(ws, '.claude/agents/ag.md'))).rejects.toThrow()
    expect(await readFile(join(ws, '.claude/agents/mien.md'), 'utf8')).toBe(agent('mien', ['offerte']))
  })

  it('« garder ses dépendances » leaves them requested and on disk', async () => {
    // red if keep removes them or leaves them auto
    await catalogues()
    await api('PUT', C('cat-a', 'plugin', 'parent'))
    expect((await api('DELETE', `${C('cat-a', 'plugin', 'parent')}?dependencies=keep`)).status).toBe(204)
    expect(await marks()).toEqual(['dp:requested', 'offerte:requested'])
    expect(await readFile(join(ws, '.claude/skills/sk/SKILL.md'), 'utf8')).toContain('Corps de sk.')
  })

  it('a plain removal with nothing attached still works for a component without dependencies', async () => {
    await catalogues()
    await api('PUT', C('cat-b', 'plugin', 'dp'))
    expect((await api('DELETE', C('cat-b', 'plugin', 'dp'))).status).toBe(204)
    expect(await marks()).toEqual([])
  })
})

describe('removal: refusals', () => {
  it('a dependency alone while its parent is there answers 409 and nothing changes', async () => {
    // red if a dependency can be pulled out from under its parent
    await catalogues()
    await api('PUT', C('cat-a', 'plugin', 'parent'))
    const before = await marks()
    const r = await api('DELETE', C('cat-b', 'plugin', 'dp'))
    expect(r.status).toBe(409)
    expect(await marks()).toEqual(before)
    await readFile(join(ws, '.claude/skills/sk/SKILL.md'), 'utf8')
  })

  it('a component one of whose members an agent that stays names by skills: answers 409; once the agent goes it can leave', async () => {
    // red if the skills: link of an imported agent does not protect a plugin's member
    await catalogues()
    await put(join(root, 'cat-a/agents/solo.md'), agent('solo', ['sk']))
    await commit(join(root, 'cat-a'))
    await instance!.close()
    instance = undefined
    await boot()
    await declare('cat-a').catch(() => undefined)
    expect((await api('PUT', C('cat-b', 'plugin', 'dp'))).status).toBe(201)
    expect((await api('PUT', C('cat-a', 'agent', 'solo'))).status).toBeLessThan(300)
    const refused = await api('DELETE', C('cat-b', 'plugin', 'dp'))
    expect(refused.status).toBe(409)
    expect(JSON.stringify(refused.json)).toContain('solo')
    expect((await api('DELETE', C('cat-a', 'agent', 'solo'))).status).toBe(204)
    expect((await api('DELETE', C('cat-b', 'plugin', 'dp'))).status).toBe(204)
  })

  it('a component a member of which an owner file names in its header answers 409 naming that file', async () => {
    // red if the owner's files do not block
    await catalogues()
    await api('PUT', C('cat-b', 'plugin', 'dp'))
    await put(join(ws, '.claude/agents/mien.md'), agent('mien', ['sk']))
    const r = await api('DELETE', C('cat-b', 'plugin', 'dp'))
    expect(r.status).toBe(409)
    expect(JSON.stringify(r.json)).toContain('mien')
    expect(await marks()).toEqual(['dp:requested'])
  })
})

describe('cycles', () => {
  it('an agent and its skill that name each other, and two plugins that depend on each other, install and leave without error', async () => {
    // red if a cycle loops, errors, or leaves one of the pair
    const c = join(root, 'cyc')
    await put(join(c, '.claude-plugin/marketplace.json'), market('cyc', ['pa', 'pb']))
    await put(join(c, 'plugins/pa/.claude-plugin/plugin.json'), manifest('pa', [{ name: 'pb', marketplace: 'cyc' }]))
    await put(join(c, 'plugins/pa/skills/sa/SKILL.md'), skill('sa'))
    await put(join(c, 'plugins/pb/.claude-plugin/plugin.json'), manifest('pb', [{ name: 'pa', marketplace: 'cyc' }]))
    await put(join(c, 'plugins/pb/skills/sb/SKILL.md'), skill('sb'))
    await put(join(c, 'agents/ag1.md'), agent('ag1', ['sk1']))
    await put(join(c, 'skills/sk1/SKILL.md'), `---\nname: sk1\ndescription: d\nagent: ag1\n---\n\nx\n`)
    await commit(c)
    await declare('cyc')
    expect((await api('PUT', C('cyc', 'plugin', 'pa'))).status).toBe(201)
    expect(await marks()).toEqual(['pa:requested', 'pb:auto'])
    expect((await api('DELETE', `${C('cyc', 'plugin', 'pa')}?dependencies=remove`)).status).toBe(204)
    expect(await marks()).toEqual([])
    expect((await api('PUT', C('cyc', 'agent', 'ag1'))).status).toBe(201)
    expect(await marks()).toEqual(['ag1:requested', 'sk1:auto'])
    expect((await api('DELETE', `${C('cyc', 'agent', 'ag1')}?dependencies=remove`)).status).toBe(204)
    expect(await marks()).toEqual([])
  })
})

describe('the pass at boot', () => {
  it('a catalogue that does not answer removes nothing', async () => {
    // red if an unreachable catalogue makes the pass drop what came from it
    await catalogues()
    await api('PUT', C('cat-a', 'plugin', 'parent'))
    const before = await marks()
    await instance!.close()
    instance = undefined
    await rename(join(root, 'cat-b'), join(root, 'cat-b-parti'))
    await rename(join(root, 'cat-a'), join(root, 'cat-a-parti'))
    await boot()
    expect(await marks()).toEqual(before)
    await readFile(join(ws, '.claude/skills/sk/SKILL.md'), 'utf8')
  })

  it('an Introuvable dependency a declared catalogue offers afterwards is installed auto at the next boot, pinned at that clone head', async () => {
    // red if the boot does not look again, or pins another commit
    await catalogues()
    await api('PUT', C('cat-a', 'plugin', 'parent'))
    expect(await marks()).toEqual(['dp:auto', 'offerte:auto', 'parent:requested'])
    const x = join(root, 'cat-x')
    await put(join(x, 'skills/enfin/SKILL.md'), skill('enfin'))
    const head = await commit(x)
    await declare('cat-x')
    // E-41 lists the new catalogue's components (which clones it) before the owner restarts
    expect((await api('GET', '/api/library/catalogues/cat-x/components')).json.components.map((c: any) => c.name)).toEqual(['enfin'])
    await restart()
    expect(await marks()).toEqual(['dp:auto', 'enfin:auto', 'offerte:auto', 'parent:requested'])
    const imp = (await api('GET', '/api/library')).json.imports.find((i: any) => i.name === 'enfin')
    expect(imp.commit).toBe(head)
    expect(imp.catalogue).toBe('cat-x')
    expect(imp.cameWith).toEqual({ catalogue: 'cat-a', kind: 'plugin', name: 'parent' })
    expect(await readFile(join(ws, '.claude/skills/enfin/SKILL.md'), 'utf8')).toContain('Corps de enfin.')
  })
})
