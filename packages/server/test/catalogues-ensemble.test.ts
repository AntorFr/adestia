/**
 * Instruction catalogues, end to end: a REAL instance (`start()`, the driver
 * the config names, the real routes, a real workspace and data directory on
 * disk) against REAL git repositories, driven over HTTP.
 *
 * The expectations come from the product need (the feature's functional
 * design), written by hand: what a person declaring, importing, refreshing and
 * retiring catalogue items must find on disk and on the API. Nothing here is
 * read back from what the code returned.
 *
 * Needs: `git` on the PATH. No engine binary, no credential.
 */

import { lstat, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)


const exists = (path: string) => stat(path).then(() => true, () => false)

/** A git repository holding exactly these files, on `main`. */
async function makeRepo(root: string, name: string, files: Record<string, string>): Promise<string> {
  const dir = join(root, name)
  await mkdir(dir, { recursive: true })
  await git(dir, 'init', '--quiet', '-b', 'main')
  await commitFiles(dir, files, 'init')
  return dir
}

async function commitFiles(dir: string, files: Record<string, string>, message: string): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(dir, path)), { recursive: true })
    await writeFile(join(dir, path), content)
  }
  await git(dir, 'add', '--', '.')
  await git(dir, 'commit', '--quiet', '--no-gpg-sign', '-m', message)
}

const skill = (name: string, body: string) =>
  `---\nname: ${name}\ndescription: The ${name} skill\n---\n${body}\n`
const agent = (name: string, body: string) =>
  `---\nname: ${name}\ndescription: The ${name} agent\n---\n${body}\n`

let root: string
let dataDir: string
let workspace: string
let instance: StartedInstance | undefined
let driverId = 'claude-code'

async function boot(): Promise<void> {
  // An engine binary that stays up and says nothing: the driver spawns it at
  // boot (codex-cli), and a process that exits at once breaks its pipe.
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${dataDir}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: ${driverId}\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
}
async function shutdown(): Promise<void> {
  await instance?.close()
  instance = undefined
}
async function reboot(): Promise<void> {
  await shutdown()
  await boot()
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

const declare = (repo: string, id: string, ref = 'main') =>
  api('POST', '/api/instruction-catalogues', { repo: `file://${repo}`, ref, id })
// The library's component routes (AD-55): an item `skills/<n>` is the component skill/<n>, `<n>.agent.md` agent/<n>.
const componentOf = (itemPath: string) =>
  itemPath.startsWith('skills/') ? `skill/${itemPath.slice('skills/'.length)}` : `agent/${itemPath.replace(/\.agent\.md$/, '')}`
const importItem = (id: string, itemPath: string) => api('PUT', `/api/library/components/${id}/${componentOf(itemPath)}`)
const withdrawItem = (id: string, itemPath: string) => api('DELETE', `/api/library/components/${id}/${componentOf(itemPath)}`)
// What a catalogue offers, from the library's route: the component's name and kind, whether it is imported.
const items = async (id: string) => (await api('GET', `/api/library/catalogues/${id}/components`)).json.components as any[]
const importedOf = async () =>
  ((await api('GET', '/api/library')).json.imports as { catalogue: string; kind: string; name: string }[]).map((e) => `${e.catalogue}/${e.kind}/${e.name}`).sort()
const read = (path: string) => readFile(join(workspace, path), 'utf8')

beforeEach(async () => {
  root = await tmpDir('adestia-cat-e2e-')
  dataDir = join(root, 'data')
  workspace = join(root, 'workspace')
  driverId = 'claude-code'
})
afterEach(async () => {
  await shutdown()
})

describe('B-declare: a list of catalogue repositories, kept by the instance, not by the config file', () => {
  it('a declared catalogue is listed with its address and ref, and survives a restart', async () => {
    // Fails if the list lived in memory only, or the ref were dropped.
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'A1') })
    await boot()
    expect((await api('GET', '/api/instruction-catalogues')).json).toEqual({ catalogues: [] })
    const created = await declare(repo, 'core')
    expect(created.status).toBe(201)
    await reboot()
    const listed = (await api('GET', '/api/instruction-catalogues')).json
    expect(listed).toEqual({
      catalogues: [{ id: 'core', repo: `file://${repo}`, ref: 'main', hasToken: false, autoUpdate: false }],
    })
  })

  it('declaring does not write into the instance configuration file', async () => {
    // Fails if the screen's list were saved into adestia.config.yaml.
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'A1') })
    await boot()
    const before = await readFile(join(root, 'adestia.config.yaml'), 'utf8')
    await declare(repo, 'core')
    expect(await readFile(join(root, 'adestia.config.yaml'), 'utf8')).toBe(before)
  })

  it('an address without a ref is refused, and so is a missing address', async () => {
    // A catalogue is repository AND ref; neither is guessed.
    await boot()
    expect((await api('POST', '/api/instruction-catalogues', { repo: 'file:///x' })).status).toBe(400)
    expect((await api('POST', '/api/instruction-catalogues', { ref: 'main' })).status).toBe(400)
    expect((await api('GET', '/api/instruction-catalogues')).json.catalogues).toEqual([])
  })

  it('the same catalogue cannot be declared twice', async () => {
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'A1') })
    await boot()
    expect((await declare(repo, 'core')).status).toBe(201)
    expect((await declare(repo, 'core')).status).toBe(409)
    expect((await api('GET', '/api/instruction-catalogues')).json.catalogues).toHaveLength(1)
  })

  it('a token given with the address is never sent back to the browser', async () => {
    // Fails if the list route returned the stored secret.
    await boot()
    const created = await api('POST', '/api/instruction-catalogues', {
      repo: 'file:///nowhere',
      ref: 'main',
      id: 'priv',
      token: 'SECRET-TOKEN-123',
    })
    expect(created.status).toBe(201)
    const listed = await api('GET', '/api/instruction-catalogues')
    expect(JSON.stringify(created.json) + JSON.stringify(listed.json)).not.toContain('SECRET-TOKEN-123')
    expect(listed.json.catalogues[0].hasToken).toBe(true)
  })

  it('a catalogue can be removed from the list', async () => {
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'A1') })
    await boot()
    await declare(repo, 'core')
    expect((await api('DELETE', '/api/instruction-catalogues/core')).status).toBe(204)
    expect((await api('GET', '/api/instruction-catalogues')).json.catalogues).toEqual([])
    expect((await api('DELETE', '/api/instruction-catalogues/core')).status).toBe(404)
  })
})

describe('B-browse: the grain is the item, found by the shape of the files', () => {
  it('lists skills, agents and the root instruction, each with its kind, and imports none by itself', async () => {
    const repo = await makeRepo(root, 'core', {
      'skills/alpha/SKILL.md': skill('alpha', 'A1'),
      'deep/er/beta/SKILL.md': skill('beta', 'B1'),
      'scout.agent.md': agent('scout', 'S1'),
      'CLAUDE.md': 'root rules\n',
      'README.md': 'not an instruction item\n',
    })
    await boot()
    await declare(repo, 'core')
    const listed = await items('core')
    const summary = listed.map((i) => `${i.kind}:${i.name}:${i.imported}`).sort()
    expect(summary).toEqual([
      'agent:scout:false',
      'instruction:CLAUDE:false',
      'skill:alpha:false',
      'skill:beta:false',
    ])
    expect(await exists(join(workspace, '.claude/skills/alpha'))).toBe(false)
    expect(await exists(join(workspace, '.claude/agents/scout.md'))).toBe(false)
  })

  it('a repository that cannot be reached says so and offers nothing', async () => {
    await boot()
    await declare(join(root, 'does-not-exist'), 'ghost')
    const response = await api('GET', '/api/library/catalogues/ghost/components')
    expect(response.status).toBe(502)
    expect(typeof response.json.error).toBe('string')
  })

  it('an unknown catalogue is a 404, not an empty list', async () => {
    await boot()
    expect((await api('GET', '/api/library/catalogues/nope/components')).status).toBe(404)
  })

  it('a repository holding no instruction at all lists no item', async () => {
    const repo = await makeRepo(root, 'empty', { 'notes.txt': 'nothing here\n' })
    await boot()
    await declare(repo, 'empty')
    expect(await items('empty')).toEqual([])
  })
})

describe('B-import: importing copies the item into the folder the active engine reads', () => {
  it('a skill lands as a real copy, with its extra files, under .claude/skills', async () => {
    const repo = await makeRepo(root, 'core', {
      'skills/alpha/SKILL.md': skill('alpha', 'ALPHA-BODY-1'),
      'skills/alpha/references/notes.md': 'REF-NOTES\n',
      'skills/beta/SKILL.md': skill('beta', 'BETA-BODY-1'),
    })
    await boot()
    await declare(repo, 'core')
    const done = await importItem('core', 'skills/alpha')
    expect(done.status).toBe(201)
    expect(await read('.claude/skills/alpha/SKILL.md')).toContain('ALPHA-BODY-1')
    expect(await read('.claude/skills/alpha/references/notes.md')).toContain('REF-NOTES')
    // A physical copy, not a link into the clone.
    expect((await lstat(join(workspace, '.claude/skills/alpha/SKILL.md'))).isSymbolicLink()).toBe(false)
    expect((await lstat(join(workspace, '.claude/skills/alpha'))).isSymbolicLink()).toBe(false)
    // Only the chosen item.
    expect(await exists(join(workspace, '.claude/skills/beta'))).toBe(false)
    const listed = await items('core')
    expect(listed.find((i) => i.name === 'alpha').imported).toBe(true)
    expect(listed.find((i) => i.name === 'beta').imported).toBe(false)
  })

  it('an agent lands under .claude/agents on a claude-code instance', async () => {
    const repo = await makeRepo(root, 'core', { 'scout.agent.md': agent('scout', 'SCOUT-BODY') })
    await boot()
    await declare(repo, 'core')
    const done = await importItem('core', 'scout.agent.md')
    expect(done.status).toBe(201)
    expect(await read('.claude/agents/scout.md')).toContain('SCOUT-BODY')
  })

  it('the copy is not a live view: upstream moves, the copy stays where it was', async () => {
    // Fails if the import were a link or a read on demand.
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'OLD-BODY') })
    await boot()
    await declare(repo, 'core')
    await importItem('core', 'skills/alpha')
    await commitFiles(repo, { 'skills/alpha/SKILL.md': skill('alpha', 'NEW-BODY') }, 'change')
    expect(await read('.claude/skills/alpha/SKILL.md')).toContain('OLD-BODY')
  })

  it('an item that the catalogue does not offer is a 404 and writes nothing', async () => {
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'A') })
    await boot()
    await declare(repo, 'core')
    const before = (await readdir(join(workspace, '.claude/skills'))).sort()
    expect((await importItem('core', 'skills/zeta')).status).toBe(404)
    expect((await readdir(join(workspace, '.claude/skills'))).sort()).toEqual(before)
  })

  it('a path that climbs out of the catalogue imports nothing', async () => {
    // The URL names an item; it is never a file to read.
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'A') })
    await writeFile(join(root, 'secret.md'), '---\nname: secret\ndescription: s\n---\nTOP-SECRET\n')
    await boot()
    await declare(repo, 'core')
    const response = await api('PUT', '/api/library/components/core/skill/..%2F..%2Fsecret')
    expect([400, 404]).toContain(response.status)
    const response2 = await api('PUT', '/api/library/components/core/skill/../../secret.md')
    expect([400, 404]).toContain(response2.status)
    expect(await exists(join(workspace, '.claude/skills/secret'))).toBe(false)
  })

  it('an import never overwrites or changes a file written by hand with the same name', async () => {
    // Imported and local stay two universes.
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'FROM-CATALOGUE') })
    await boot()
    await mkdir(join(workspace, '.claude/skills/alpha'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/alpha/SKILL.md'), skill('alpha', 'MY-OWN-WORDS'))
    await declare(repo, 'core')
    const response = await importItem('core', 'skills/alpha')
    expect(await read('.claude/skills/alpha/SKILL.md')).toContain('MY-OWN-WORDS')
    expect(await read('.claude/skills/alpha/SKILL.md')).not.toContain('FROM-CATALOGUE')
    // Refused or landed elsewhere: the need only says the local file is not touched.
    expect(response.status).toBeLessThan(500)
  })

  it('withdrawing after a collision with a hand-written file never deletes that file', async () => {
    // Fails if the import were recorded over a local file and then withdrawn with it.
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'FROM-CATALOGUE') })
    await boot()
    await mkdir(join(workspace, '.claude/skills/alpha'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/alpha/SKILL.md'), skill('alpha', 'MY-OWN-WORDS'))
    await declare(repo, 'core')
    await importItem('core', 'skills/alpha')
    await withdrawItem('core', 'skills/alpha')
    expect(await read('.claude/skills/alpha/SKILL.md')).toContain('MY-OWN-WORDS')
  })

  it('the selection is declared state: it survives a restart', async () => {
    const repo = await makeRepo(root, 'core', {
      'skills/alpha/SKILL.md': skill('alpha', 'A'),
      'skills/beta/SKILL.md': skill('beta', 'B'),
    })
    await boot()
    await declare(repo, 'core')
    await importItem('core', 'skills/alpha')
    await reboot()
    expect(await importedOf()).toEqual(['core/skill/alpha'])
    expect((await items('core')).find((i) => i.name === 'alpha').imported).toBe(true)
  })
})

describe('B-provenance: an imported item names its source and is read-only; a local one is neither', () => {
  it('the instructions list gives the catalogue, repository and ref of an import, and nothing of the kind for a local file', async () => {
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'A') })
    await boot()
    await mkdir(join(workspace, '.claude/skills/mine'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/mine/SKILL.md'), skill('mine', 'LOCAL'))
    await declare(repo, 'core')
    await importItem('core', 'skills/alpha')
    const files = (await api('GET', '/api/instructions')).json.files as any[]
    const imported = files.find((f) => f.path === '.claude/skills/alpha/SKILL.md')
    const local = files.find((f) => f.path === '.claude/skills/mine/SKILL.md')
    expect(imported.source).toEqual({ catalogue: 'core', repo: `file://${repo}`, ref: 'main' })
    expect(imported.managed).toBe(true)
    expect(local.source).toBeUndefined()
    expect(local.managed).toBe(false)
  })

  it('an imported file cannot be edited through the instructions API; a local one can', async () => {
    // Fails if the imported copy were as editable as a hand-written file.
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'A') })
    await boot()
    await mkdir(join(workspace, '.claude/skills/mine'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/mine/SKILL.md'), skill('mine', 'LOCAL'))
    await declare(repo, 'core')
    await importItem('core', 'skills/alpha')
    const edit = await api('PUT', '/api/instructions/.claude/skills/alpha/SKILL.md', { markdown: 'HACKED' })
    expect(edit.status).toBe(409)
    expect(await read('.claude/skills/alpha/SKILL.md')).not.toContain('HACKED')
    const own = await api('PUT', '/api/instructions/.claude/skills/mine/SKILL.md', {
      markdown: skill('mine', 'EDITED-LOCAL'),
    })
    expect(own.status).toBe(200)
    expect(await read('.claude/skills/mine/SKILL.md')).toContain('EDITED-LOCAL')
  })
})

describe('B-driver: compatibility is bounded by the zones the ACTIVE driver declares', () => {
  it('on claude-code an agent is importable', async () => {
    const repo = await makeRepo(root, 'core', { 'scout.agent.md': agent('scout', 'S') })
    await boot()
    await declare(repo, 'core')
    expect((await items('core'))[0].members[0].landing).toEqual({ path: '.claude/agents/scout.md' })
    expect((await importItem('core', 'scout.agent.md')).status).toBe(201)
  })

  it('on codex-cli an agent is listed without a landing, « codex-incompatible », nothing is written; a skill still lands', async () => {
    driverId = 'codex-cli'
    const repo = await makeRepo(root, 'core', {
      'scout.agent.md': agent('scout', 'S'),
      'skills/alpha/SKILL.md': skill('alpha', 'A'),
    })
    await boot()
    await declare(repo, 'core')
    const listed = await items('core')
    expect(listed.find((i) => i.kind === 'agent').members[0].landing).toEqual({ reason: 'codex-incompatible' })
    expect(listed.find((i) => i.kind === 'skill').members[0].landing).toEqual({ path: '.agents/skills/alpha' })
    expect(await exists(join(workspace, '.claude/agents'))).toBe(false)
    expect(await exists(join(workspace, '.codex/agents'))).toBe(false)
    expect(await importedOf()).toEqual([])
    expect((await importItem('core', 'skills/alpha')).status).toBe(201)
  })
})

describe('B-reload: at boot an import comes back from its pin, never from the head of the ref', () => {
  it('at boot the imported items are still there, and carry the content of the commit they were pinned to', async () => {
    // AD-47: a restart never moves a copy to the head of the ref. Fails if a
    // restart drops the copies, or takes the repository's later content.
    const repo = await makeRepo(root, 'core', {
      'skills/alpha/SKILL.md': skill('alpha', 'OLD-BODY'),
      'scout.agent.md': agent('scout', 'SCOUT-OLD'),
    })
    await boot()
    await declare(repo, 'core')
    await importItem('core', 'skills/alpha')
    await importItem('core', 'scout.agent.md')
    await commitFiles(
      repo,
      { 'skills/alpha/SKILL.md': skill('alpha', 'NEW-BODY'), 'scout.agent.md': agent('scout', 'SCOUT-NEW') },
      'change',
    )
    await reboot()
    expect(await exists(join(workspace, '.claude/skills/alpha/SKILL.md'))).toBe(true)
    expect(await exists(join(workspace, '.claude/agents/scout.md'))).toBe(true)
    expect(await read('.claude/skills/alpha/SKILL.md')).toContain('OLD-BODY')
    expect(await read('.claude/skills/alpha/SKILL.md')).not.toContain('NEW-BODY')
    expect(await read('.claude/agents/scout.md')).toContain('SCOUT-OLD')
  })

  it('a restart with no upstream change keeps the imported copies in place', async () => {
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'SAME-BODY') })
    await boot()
    await declare(repo, 'core')
    await importItem('core', 'skills/alpha')
    await reboot()
    expect(await read('.claude/skills/alpha/SKILL.md')).toContain('SAME-BODY')
  })
})

describe('B-withdraw: removing an item removes what it copied, and only that', () => {
  it('the copy goes; a local neighbour, another import and the catalogue entry stay', async () => {
    const repo = await makeRepo(root, 'core', {
      'skills/alpha/SKILL.md': skill('alpha', 'A'),
      'skills/beta/SKILL.md': skill('beta', 'B-STAYS'),
    })
    await boot()
    await mkdir(join(workspace, '.claude/skills/mine'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/mine/SKILL.md'), skill('mine', 'LOCAL-STAYS'))
    await declare(repo, 'core')
    await importItem('core', 'skills/alpha')
    await importItem('core', 'skills/beta')
    expect((await withdrawItem('core', 'skills/alpha')).status).toBe(204)
    expect(await exists(join(workspace, '.claude/skills/alpha'))).toBe(false)
    expect(await read('.claude/skills/beta/SKILL.md')).toContain('B-STAYS')
    expect(await read('.claude/skills/mine/SKILL.md')).toContain('LOCAL-STAYS')
    expect(await importedOf()).toEqual(['core/skill/beta'])
    expect((await items('core')).find((i) => i.name === 'alpha').imported).toBe(false)
  })

  it('withdrawing an item that was never imported is a 404 and removes nothing', async () => {
    const repo = await makeRepo(root, 'core', {
      'skills/alpha/SKILL.md': skill('alpha', 'A'),
      'skills/beta/SKILL.md': skill('beta', 'B'),
    })
    await boot()
    await mkdir(join(workspace, '.claude/skills/beta'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/beta/SKILL.md'), skill('beta', 'MY-BETA'))
    await declare(repo, 'core')
    expect((await withdrawItem('core', 'skills/beta')).status).toBe(404)
    expect(await read('.claude/skills/beta/SKILL.md')).toContain('MY-BETA')
  })

  it('a withdrawn item stays withdrawn after a restart', async () => {
    const repo = await makeRepo(root, 'core', { 'skills/alpha/SKILL.md': skill('alpha', 'A') })
    await boot()
    await declare(repo, 'core')
    await importItem('core', 'skills/alpha')
    await withdrawItem('core', 'skills/alpha')
    await reboot()
    expect(await exists(join(workspace, '.claude/skills/alpha'))).toBe(false)
  })
})
