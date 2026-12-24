/**
 * AD-maj-8, the scenario per driver on the files: the epic's criterion played by the routes of
 * the server for `claude-code`, `copilot-cli` and `codex-cli`, with no engine run (the command
 * is an idle stub). The catalogue is a git repository built from the fixtures of the earlier
 * tranches (`plugin-catalogue/`: `revue-code` and its 20 skills; `agent-catalogue/`: `guide` and
 * its companions), v1 then v2 (`revue-05` changed, `revue-20` removed). Every step is read on
 * the disk and in the store.
 */
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library')
const BASE = '/api/library/components/catalogue-test'
const REVUE = `${BASE}/plugin/revue-code`
const GUIDE = `${BASE}/agent/guide`
const REVUE_05_V2 = '---\nname: revue-05\ndescription: Relit un aspect du code, point 05\n---\n\n# Revue 05\n\nRelire le diff selon le point 05, version deux.\n'

const CASES = [
  { id: 'claude-code', skills: '.claude/skills', guide: '.claude/agents/guide.md' },
  { id: 'copilot-cli', skills: '.github/skills', guide: '.github/agents/guide.agent.md' },
  { id: 'codex-cli', skills: '.agents/skills', guide: undefined },
] as const

let root: string
let workspace: string
let data: string
let repo: string
let v1: string
let v2: string
let instance: StartedInstance | undefined

const exists = (path: string): Promise<boolean> => stat(path).then(() => true, () => false)
const sha = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex')

async function files(dir: string, rel = ''): Promise<string[]> {
  const out: string[] = []
  for (const entry of await readdir(join(dir, rel), { withFileTypes: true }).catch(() => [])) {
    const next = rel === '' ? entry.name : `${rel}/${entry.name}`
    if (entry.isDirectory()) out.push(...(await files(dir, next)))
    else out.push(next)
  }
  return out.sort()
}

async function head(): Promise<string> {
  const { execFile } = await import('node:child_process')
  return await new Promise((ok, ko) =>
    execFile('git', ['rev-parse', 'HEAD'], { cwd: repo }, (error, stdout) => (error ? ko(error) : ok(stdout.trim()))),
  )
}

async function buildCatalogue(): Promise<void> {
  await mkdir(repo, { recursive: true })
  await cp(join(FIXTURES, 'plugin-catalogue'), repo, { recursive: true })
  await cp(join(FIXTURES, 'agent-catalogue'), repo, { recursive: true })
  await git(repo, 'init', '-q', '-b', 'main')
  await git(repo, 'add', '--force', '--', '.')
  await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'v1')
  v1 = await head()
  for (const tree of ['plugins/revue-code', 'generated/copilot/revue-code']) {
    await writeFile(join(repo, tree, 'skills/revue-05/SKILL.md'), REVUE_05_V2)
    await rm(join(repo, tree, 'skills/revue-20'), { recursive: true, force: true })
  }
  await git(repo, 'add', '--force', '-A', '--', '.')
  await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'v2')
  v2 = await head()
  await git(repo, 'reset', '-q', '--hard', v1)
}

async function boot(driverId: string): Promise<void> {
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: ${driverId}\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
  expect((await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: 'catalogue-test' })).status).toBe(201)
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

const storeFile = async (): Promise<any> => JSON.parse(await readFile(join(data, 'instruction-catalogues.json'), 'utf8'))
const importOf = async (name: string): Promise<any> => (await storeFile()).imports.find((entry: any) => entry.name === name)
const row = (overview: any, name: string): any => overview.imports.find((entry: any) => entry.name === name)

/** Every relative link of the given landed markdown files leads to something that exists. */
async function everyLinkLeads(landed: string[]): Promise<number> {
  let checked = 0
  for (const rel of landed.filter((f) => f.endsWith('.md'))) {
    const text = await readFile(join(workspace, rel), 'utf8')
    const targets: string[] = []
    for (const [, link] of text.matchAll(/\]\(([^)#\s]+)\)/g)) if (!/^[a-z]+:/i.test(link!)) targets.push(link!)
    for (const [, link] of text.matchAll(/`((?:\.\.?\/)[^`\s]+)`/g)) targets.push(link!)
    for (const link of targets) {
      expect(await exists(resolve(workspace, dirname(rel), link)), `${rel} → ${link}`).toBe(true)
      checked += 1
    }
  }
  return checked
}

/** The lock of an import names files that all exist and whose bytes are the ones the lock holds. */
async function lockMatchesDisk(name: string): Promise<void> {
  const entry = await importOf(name)
  expect(entry.lock.length).toBeGreaterThan(0)
  for (const lock of entry.lock) {
    const bytes = await readFile(join(workspace, lock.file)).catch(() => undefined)
    expect(bytes, `${name}: ${lock.file} is on the disk`).toBeDefined()
    expect(sha(bytes!), `${name}: ${lock.file}`).toBe(lock.sha256)
  }
}

beforeEach(async () => {
  root = await tmpDir('adestia-scenario-')
  workspace = join(root, 'workspace')
  data = join(root, 'data')
  repo = join(root, 'catalogue-repo')
  await mkdir(workspace, { recursive: true })
  await mkdir(data, { recursive: true })
  await buildCatalogue()
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe.each(CASES)('the epic’s criterion on $id', (driver) => {
  it('imports, sees v2, applies it, removes both, each step checked on the disk and in the store', async () => {
    await boot(driver.id)
    const baseline = await files(workspace)
    const ours = async (): Promise<string[]> => (await files(workspace)).filter((f) => !baseline.includes(f))
    const revueSkills = (landed: string[]): string[] =>
      landed.filter((f) => f.startsWith(`${driver.skills}/revue-`) && f.endsWith('/SKILL.md'))

    // Import of both.
    const plugin = await api('PUT', REVUE)
    expect(plugin.status).toBe(201)
    const agent = await api('PUT', GUIDE)
    expect(agent.status).toBe(201)

    let landed = await ours()
    expect(revueSkills(landed)).toHaveLength(20)
    expect(await everyLinkLeads(landed)).toBeGreaterThan(0)
    if (driver.guide) {
      expect(landed).toContain(driver.guide)
      expect(landed.some((f) => f.startsWith('.adestia/library/catalogue-test/guide/'))).toBe(true)
    } else {
      expect(JSON.stringify((await api('GET', GUIDE)).json.notLanded)).toContain('codex-incompatible')
      expect(landed.some((f) => f.includes('/agents/') || f.startsWith('.adestia/library/catalogue-test/guide/'))).toBe(false)
      expect(await importOf('guide')).toMatchObject({ name: 'guide' })
      expect((await importOf('guide')).lock).toEqual([])
    }
    expect((await importOf('revue-code')).commit).toBe(v1)
    await lockMatchesDisk('revue-code')
    if (driver.guide) await lockMatchesDisk('guide')

    // The ref advances to v2: check gives the candidate.
    await git(repo, 'reset', '-q', '--hard', v2)
    const checked = await api('POST', '/api/library/check')
    expect(checked.status).toBe(200)
    const revue = row(checked.json, 'revue-code')
    expect(revue.state).toBe('update')
    expect(revue.candidate.commit).toBe(v2)
    expect(revue.candidate.changed).toEqual(['revue-05'])
    expect(revue.candidate.removed).toEqual(['revue-20'])
    expect(revue.candidate.added).toEqual([])
    // Nothing moved on the disk by the look alone.
    expect(revueSkills(await ours())).toHaveLength(20)
    expect((await importOf('revue-code')).commit).toBe(v1)

    // Apply.
    const applied = await api('POST', `${REVUE}/apply`)
    expect(applied.status).toBe(200)
    landed = await ours()
    expect(revueSkills(landed)).toHaveLength(19)
    expect(landed).not.toContain(`${driver.skills}/revue-20/SKILL.md`)
    const revue05 = await readFile(join(workspace, driver.skills, 'revue-05/SKILL.md'), 'utf8')
    expect(revue05).toContain('Relire le diff selon le point 05, version deux.')
    expect(revue05.replace(/<!-- managed by Adestia[^\n]*-->\n/, '')).toBe(REVUE_05_V2)
    expect((await importOf('revue-code')).commit).toBe(v2)
    await lockMatchesDisk('revue-code')
    const lockedFiles: string[] = (await importOf('revue-code')).lock.map((entry: any) => entry.file)
    expect(lockedFiles).not.toContain(`${driver.skills}/revue-20/SKILL.md`)
    expect(await everyLinkLeads(landed)).toBeGreaterThan(0)
    expect(row((await api('GET', '/api/library')).json, 'revue-code').state).toBe('current')

    // Removal of both: nothing of their locks stays, nothing of theirs under .adestia/library.
    const locks: string[] = [...lockedFiles, ...(await importOf('guide')).lock.map((entry: any) => entry.file)]
    expect((await api('DELETE', REVUE)).status).toBeLessThan(300)
    expect((await api('DELETE', GUIDE)).status).toBeLessThan(300)
    for (const file of locks) expect(await exists(join(workspace, file)), file).toBe(false)
    expect(await ours()).toEqual([])
    expect(await files(join(workspace, '.adestia/library/catalogue-test'))).toEqual([])
    const stored = await storeFile()
    expect(stored.imports.map((entry: any) => entry.name)).toEqual([])
  }, 120_000)
})
