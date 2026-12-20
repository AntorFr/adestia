/**
 * An agent's companions and the members two plugins share, through the routes
 * (task « pose »). The catalogue is fixtures/library/agent-catalogue made a git
 * repository; the oversized ones are generated here. Expected values are written out.
 */
import { execFile } from 'node:child_process'
import { cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const run = promisify(execFile)
const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library/agent-catalogue')
const exists = (path: string) => stat(path).then(() => true, () => false)
const BASE = '/api/library/components/catalogue-test'
const AGENT = `${BASE}/agent/guide`
const plugin = (name: string) => `${BASE}/plugin/${name}`

let root: string
let workspace: string
let data: string
let repo: string
let instance: StartedInstance | undefined
let driverId = 'claude-code'
let baseline: string[] = []

async function boot(): Promise<void> {
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: ${driverId}\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
  baseline = await files(workspace)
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
async function commitAll(dir: string, message: string): Promise<void> {
  await git(dir, 'add', '--force', '--', '.')
  await git(dir, 'commit', '-q', '--no-gpg-sign', '-m', message)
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
const ours = async () => (await files(workspace)).filter((f) => !baseline.includes(f))
const stored = async () => JSON.parse(await readFile(join(data, 'instruction-catalogues.json'), 'utf8'))
const lockOf = async (name: string) => (await stored()).imports.find((i: any) => i.name === name).lock as any[]
const listed = async (name: string) =>
  (await api('GET', '/api/library/catalogues/catalogue-test/components')).json.components.find((c: any) => c.name === name)

async function declare(): Promise<void> {
  expect((await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: 'catalogue-test' })).status).toBe(201)
}

beforeEach(async () => {
  driverId = 'claude-code'
  root = await tmpDir('adestia-libcomp-')
  workspace = join(root, 'workspace')
  data = join(root, 'data')
  repo = join(root, 'catalogue-repo')
  await mkdir(workspace, { recursive: true })
  await mkdir(data, { recursive: true })
  await cp(FIXTURE, repo, { recursive: true })
  await git(repo, 'init', '-q', '-b', 'main')
  await commitAll(repo, 'first revision')
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

const COMPANIONS = [
  'docs/guide-complet.md',
  'steps/01-lire.md',
  'steps/02-analyser.md',
  'steps/03-ecrire.md',
  'steps/04-rendre.md',
  'templates/rapport.md',
  'tools/verifier.sh',
]

async function everyLinkResolves(agentRel: string): Promise<void> {
  const landed = (await ours()).filter((f) => f.endsWith('.md'))
  expect(landed).toContain(agentRel)
  for (const rel of landed) {
    const text = await readFile(join(workspace, rel), 'utf8')
    for (const [, link] of text.matchAll(/\]\(([^)#\s]+)\)/g)) {
      if (/^[a-z]+:/i.test(link as string)) continue
      expect(await exists(resolve(workspace, dirname(rel), link as string)), `${rel} → ${link}`).toBe(true)
    }
  }
}

describe('an agent and its companions', () => {
  it('claude-code: the agent in its zone, every reached file under .adestia/library, every link resolves', async () => {
    await boot()
    await declare()
    const put = await api('PUT', AGENT)
    expect(put.status).toBe(201)
    expect(put.json.brokenLinks).toEqual([])
    const onDisk = await ours()
    expect(onDisk).toContain('.claude/agents/guide.md')
    for (const c of COMPANIONS) expect(onDisk, c).toContain(`.adestia/library/catalogue-test/guide/${c}`)
    // nothing from the catalogue root beyond what the links reach
    expect(onDisk.filter((f) => f.startsWith('.adestia/'))).toHaveLength(COMPANIONS.length)
    expect(onDisk).toHaveLength(COMPANIONS.length + 1)
    await everyLinkResolves('.claude/agents/guide.md')

    // a companion's link back to the agent leads to the landed agent
    const back = await readFile(join(workspace, '.adestia/library/catalogue-test/guide/steps/04-rendre.md'), 'utf8')
    const target = /\]\(([^)]*guide[^)]*\.md)\)/.exec(back)![1]!
    expect(resolve(workspace, '.adestia/library/catalogue-test/guide/steps', target)).toBe(join(workspace, '.claude/agents/guide.md'))
    // links between companions keep their text
    const step3 = await readFile(join(workspace, '.adestia/library/catalogue-test/guide/steps/03-ecrire.md'), 'utf8')
    expect(step3).toContain('(04-rendre.md)')

    const lock = await lockOf('guide')
    const companions = lock.filter((e) => e.kind === 'companion')
    expect(companions.map((e) => e.file).sort()).toEqual(COMPANIONS.map((c) => `.adestia/library/catalogue-test/guide/${c}`).sort())
    expect(lock.filter((e) => e.kind === 'agent')).toHaveLength(1)
    expect(lock.map((e) => e.file).sort()).toEqual(onDisk)
  })

  it('DELETE removes the agent and every companion, and the empty folders', async () => {
    await boot()
    await declare()
    expect((await api('PUT', AGENT)).status).toBe(201)
    expect((await api('DELETE', AGENT)).status).toBeLessThan(300)
    expect(await ours()).toEqual([])
    expect(await exists(join(workspace, '.adestia/library/catalogue-test'))).toBe(false)
  })

  it('copilot-cli: only guide.agent.md under .github/agents, the companions beside', async () => {
    driverId = 'copilot-cli'
    await boot()
    await declare()
    expect((await api('PUT', AGENT)).status).toBe(201)
    const onDisk = await ours()
    expect(onDisk.filter((f) => f.startsWith('.github/agents/'))).toEqual(['.github/agents/guide.agent.md'])
    for (const c of COMPANIONS) expect(onDisk).toContain(`.adestia/library/catalogue-test/guide/${c}`)
    await everyLinkResolves('.github/agents/guide.agent.md')
  })

  it('codex-cli: nothing landed, the agent carries codex-incompatible, no lock entry', async () => {
    driverId = 'codex-cli'
    await boot()
    await declare()
    const before = await listed('guide')
    expect(before.members.find((m: any) => m.kind === 'agent').landing).toEqual({ reason: 'codex-incompatible' })
    const put = await api('PUT', AGENT)
    expect(put.status).toBe(201)
    expect(JSON.stringify((await api('GET', AGENT)).json.notLanded)).toContain('codex-incompatible')
    expect(await ours()).toEqual([])
    expect(await lockOf('guide')).toEqual([])
  })

  it('a link that leaves the catalogue is a broken link, left as written, nothing outside copied', async () => {
    await writeFile(join(repo, 'agents/guide.agent.md'), '---\nname: guide\ndescription: d\n---\nSee [x](../../../etc/passwd) and [y](../absent.md).\n')
    await commitAll(repo, 'escape')
    await boot()
    await declare()
    const put = await api('PUT', AGENT)
    expect(put.status).toBe(201)
    expect(put.json.brokenLinks.length).toBe(2)
    expect((await ours()).filter((f) => f.startsWith('.adestia/'))).toEqual([])
  })

  it('a symbolic link is not followed', async () => {
    const { symlink } = await import('node:fs/promises')
    await mkdir(join(root, 'secret'), { recursive: true })
    await writeFile(join(root, 'secret/s.md'), 'SECRET\n')
    await symlink(join(root, 'secret/s.md'), join(repo, 'docs/lien.md'))
    await writeFile(join(repo, 'agents/guide.agent.md'), '---\nname: guide\ndescription: d\n---\nSee [l](../docs/lien.md).\n')
    await commitAll(repo, 'symlink')
    await boot()
    await declare()
    const put = await api('PUT', AGENT)
    expect(put.status).toBe(201)
    for (const f of await ours()) {
      if (f.endsWith('.md')) expect(await readFile(join(workspace, f), 'utf8')).not.toContain('SECRET')
    }
  })
})

describe('the ceiling', () => {
  async function linkToRoot(): Promise<void> {
    await writeFile(join(repo, 'agents/guide.agent.md'), '---\nname: guide\ndescription: d\n---\nSee [all](../).\n')
  }
  it('1 001 files reached: 422 too-large with the count, nothing written, listed as blocked', async () => {
    await linkToRoot()
    await mkdir(join(repo, 'bulk'), { recursive: true })
    for (let i = 0; i < 1001; i++) await writeFile(join(repo, 'bulk', `f${i}.txt`), 'x')
    await commitAll(repo, 'bulk')
    await boot()
    await declare()
    expect((await listed('guide')).blocked).toEqual({ reason: 'too-large' })
    const put = await api('PUT', AGENT)
    expect(put.status).toBe(422)
    expect(put.json.error).toBe('too-large')
    expect(put.json.files).toBeGreaterThan(1000)
    expect(typeof put.json.bytes).toBe('number')
    expect(await ours()).toEqual([])
    expect((await stored()).imports).toEqual([])
  })

  it('one linked file over 50 MB: 422 too-large', async () => {
    await writeFile(join(repo, 'agents/guide.agent.md'), '---\nname: guide\ndescription: d\n---\nSee [big](../big.bin).\n')
    await writeFile(join(repo, 'big.bin'), Buffer.alloc(50 * 1024 * 1024 + 1))
    await commitAll(repo, 'big')
    await boot()
    await declare()
    expect((await listed('guide')).blocked).toEqual({ reason: 'too-large' })
    const put = await api('PUT', AGENT)
    expect(put.status).toBe(422)
    expect(put.json.error).toBe('too-large')
    expect(put.json.bytes).toBeGreaterThan(50 * 1024 * 1024)
    expect(await ours()).toEqual([])
  })

  it('the unblocked catalogue lists guide without blocked', async () => {
    await boot()
    await declare()
    expect((await listed('guide')).blocked).toBeUndefined()
  })
})

describe('members shared by two components', () => {
  const SKILL = '.claude/skills/resumer/SKILL.md'
  const COMMUNS = 'catalogue-test/plugin/outils-communs'
  const EQUIPE = 'catalogue-test/plugin/outils-equipe'

  it('the second import shares resumer; removing the holder keeps it, its links reach the other plugin’s files', async () => {
    await boot()
    await declare()
    expect((await api('PUT', plugin('outils-equipe'))).status).toBe(201)
    expect((await api('PUT', plugin('outils-communs'))).status).toBe(201)
    const second = (await lockOf('outils-communs')).find((e) => e.member === 'resumer' && e.kind === 'skill')
    expect(second.heldBy).toBe(EQUIPE)
    expect((await lockOf('outils-equipe')).find((e) => e.member === 'resumer').heldBy).toBeUndefined()

    expect((await api('DELETE', plugin('outils-equipe'))).status).toBeLessThan(300)
    expect(await exists(join(workspace, SKILL))).toBe(true)
    const text = await readFile(join(workspace, SKILL), 'utf8')
    const link = /\]\(([^)]+regles\.md)\)/.exec(text)![1]!
    const reached = resolve(workspace, dirname(SKILL), link)
    expect(reached).toBe(join(workspace, '.adestia/library/catalogue-test/outils-communs/shared/regles.md'))
    expect(await readFile(reached, 'utf8')).toContain('outils-communs')
    // the holder's own shared file is gone
    expect(await exists(join(workspace, '.adestia/library/catalogue-test/outils-equipe'))).toBe(false)
    // the survivor now owns resumer
    expect((await lockOf('outils-communs')).find((e) => e.member === 'resumer').heldBy).toBeUndefined()
  })

  it('with a third importer, removing the holder crowns one of the two others; the other points to it', async () => {
    await boot()
    await declare()
    for (const n of ['outils-equipe', 'outils-communs', 'outils-encore']) expect((await api('PUT', plugin(n))).status).toBe(201)
    expect((await api('DELETE', plugin('outils-equipe'))).status).toBeLessThan(300)
    const find = async (n: string) => (await lockOf(n)).find((e) => e.member === 'resumer' && e.kind === 'skill')
    const a = await find('outils-communs')
    const b = await find('outils-encore')
    const held = [a, b].filter((e) => e.heldBy === undefined)
    const sharing = [a, b].filter((e) => e.heldBy !== undefined)
    expect(held).toHaveLength(1)
    expect(sharing).toHaveLength(1)
    expect([COMMUNS, 'catalogue-test/plugin/outils-encore']).toContain(sharing[0].heldBy)
    expect(await exists(join(workspace, SKILL))).toBe(true)
    // the oldest other import takes over
    expect(a.heldBy).toBeUndefined()
    expect(b.heldBy).toBe(COMMUNS)
  })

  it('a different resumer is refused 409 member-conflict naming the holder, nothing written', async () => {
    await boot()
    await declare()
    expect((await api('PUT', plugin('outils-equipe'))).status).toBe(201)
    expect((await api('PUT', plugin('outils-communs'))).status).toBe(201)
    const before = await ours()
    const storedBefore = await stored()
    expect((await listed('outils-autres')).blocked).toEqual({
      reason: 'member-conflict',
      member: { kind: 'skill', name: 'resumer' },
      holder: EQUIPE,
    })
    const put = await api('PUT', plugin('outils-autres'))
    expect(put.status).toBe(409)
    expect(put.json.error).toBe('member-conflict')
    expect(put.json.holder).toBe(EQUIPE)
    expect(put.json.member).toEqual({ kind: 'skill', name: 'resumer' })
    expect(await ours()).toEqual(before)
    expect(await stored()).toEqual(storedBefore)
  })

  it('after the holder leaves, the conflict names the new holder', async () => {
    await boot()
    await declare()
    expect((await api('PUT', plugin('outils-equipe'))).status).toBe(201)
    expect((await api('PUT', plugin('outils-communs'))).status).toBe(201)
    await api('DELETE', plugin('outils-equipe'))
    const put = await api('PUT', plugin('outils-autres'))
    expect(put.status).toBe(409)
    expect(put.json.holder).toBe(COMMUNS)
  })

  it('removing the non-holder leaves the holder’s files intact', async () => {
    await boot()
    await declare()
    expect((await api('PUT', plugin('outils-equipe'))).status).toBe(201)
    expect((await api('PUT', plugin('outils-communs'))).status).toBe(201)
    const text = await readFile(join(workspace, SKILL), 'utf8')
    expect((await api('DELETE', plugin('outils-communs'))).status).toBeLessThan(300)
    expect(await readFile(join(workspace, SKILL), 'utf8')).toBe(text)
    expect(await exists(join(workspace, '.adestia/library/catalogue-test/outils-equipe/shared/regles.md'))).toBe(true)
  })

  it('at boot a hand-edited shared resumer is repaired from the holder’s pin only', async () => {
    await boot()
    await declare()
    expect((await api('PUT', plugin('outils-equipe'))).status).toBe(201)
    expect((await api('PUT', plugin('outils-communs'))).status).toBe(201)
    const original = await readFile(join(workspace, SKILL), 'utf8')
    await writeFile(join(workspace, SKILL), `${original}\nédité à la main\n`)
    // the catalogue moves on: the repair must use the pin, not the head
    await writeFile(join(repo, 'plugins/outils-equipe/skills/resumer/SKILL.md'), '---\nname: resumer\ndescription: x\n---\nchanged upstream\n')
    await commitAll(repo, 'second revision')
    await instance?.close()
    instance = undefined
    await boot()
    expect(await readFile(join(workspace, SKILL), 'utf8')).toBe(original)
    const lock = await lockOf('outils-communs')
    expect(lock.find((e) => e.member === 'resumer').heldBy).toBe(EQUIPE)
  })
})
