/**
 * Besoin B-51 / P-26, de bout en bout par les routes, depuis le critère de la fiche :
 * quand un fichier du propriétaire porte le nom de l'agent importé, l'import répond 409 et ne
 * touche à rien ; le renommage déplace son fichier et change son `name`, laisse intact tout
 * autre fichier qui le nomme, répond 409 vers un nom pris ; puis l'import passe, sans écraser.
 * Attendus écrits en dur.
 */
import { cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library/agent-catalogue')
const AGENT = '/api/library/components/catalogue-test/agent/guide'
const CLAUDE_MD = '# Équipe\n\nPour relire, demandez au guide.\n'
const MINE = '---\nname: guide\ndescription: Mon propre guide.\n---\n\nMon corps à moi.\n'

let root: string
let workspace: string
let repo: string
let instance: StartedInstance | undefined

const exists = (path: string) => stat(path).then(() => true, () => false)
async function boot(driverId: string): Promise<void> {
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${join(root, 'data')}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: ${driverId}\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
  const declared = await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: 'catalogue-test' })
  expect(declared.status).toBe(201)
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
async function tree(dir: string, rel = ''): Promise<string[]> {
  const out: string[] = []
  for (const e of await readdir(join(dir, rel), { withFileTypes: true }).catch(() => [])) {
    const next = rel === '' ? e.name : `${rel}/${e.name}`
    if (e.isDirectory()) out.push(...(await tree(dir, next)))
    else out.push(next)
  }
  return out.sort()
}

beforeEach(async () => {
  root = await tmpDir('adestia-proprio-')
  workspace = join(root, 'workspace')
  repo = join(root, 'catalogue-repo')
  await mkdir(workspace, { recursive: true })
  await mkdir(join(root, 'data'), { recursive: true })
  await cp(FIXTURE, repo, { recursive: true })
  await git(repo, 'init', '-q', '-b', 'main')
  await git(repo, 'add', '--force', '--', '.')
  await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'first revision')
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe.each([
  ['claude-code', '.claude/agents/guide.md', '.claude/agents/mon-guide.md'],
  ['copilot-cli', '.github/agents/guide.agent.md', '.github/agents/mon-guide.agent.md'],
])('%s: un agent du propriétaire porte le nom de l’agent du catalogue', (driverId, mineRel, renamedRel) => {
  it('l’import répond 409 sans rien toucher ; le renommage libère le nom et l’import passe sans écraser', async () => {
    await mkdir(join(workspace, dirname(mineRel)), { recursive: true })
    await writeFile(join(workspace, mineRel), MINE)
    await writeFile(join(workspace, 'CLAUDE.md'), CLAUDE_MD)
    await boot(driverId)
    const before = await tree(workspace)

    // le catalogue le dit avant l'import
    const listing = await api('GET', '/api/library/catalogues/catalogue-test/components')
    expect(listing.json.components.find((c: any) => c.name === 'guide').nameTaken).toBeTruthy()

    // l'import est refusé, rien n'est touché
    const refused = await api('PUT', AGENT)
    expect(refused.status).toBe(409)
    expect(await tree(workspace)).toEqual(before)
    expect(await readFile(join(workspace, mineRel), 'utf8')).toBe(MINE)

    // le renommage vers un nom pris est refusé
    await writeFile(join(workspace, dirname(mineRel), driverId === 'claude-code' ? 'pris.md' : 'pris.agent.md'), '---\nname: pris\n---\n')
    const taken = await api('POST', `/api/instructions/${mineRel}/rename`, { name: 'pris' })
    expect(taken.status).toBe(409)
    expect(await readFile(join(workspace, mineRel), 'utf8')).toBe(MINE)

    // le renommage : fichier déplacé, name changé, CLAUDE.md intact
    const done = await api('POST', `/api/instructions/${mineRel}/rename`, { name: 'mon-guide' })
    expect(done.status).toBe(200)
    expect(done.json.path).toBe(renamedRel)
    expect(await exists(join(workspace, mineRel))).toBe(false)
    expect(await readFile(join(workspace, renamedRel), 'utf8')).toBe(MINE.replace('name: guide', 'name: mon-guide'))
    expect(await readFile(join(workspace, 'CLAUDE.md'), 'utf8')).toBe(CLAUDE_MD)

    // l'import passe : l'agent importé est posé sous le nom libéré, celui du propriétaire reste
    const ok = await api('PUT', AGENT)
    expect(ok.status).toBe(201)
    expect(await readFile(join(workspace, mineRel), 'utf8')).toContain('You guide the person through a review.')
    expect(await readFile(join(workspace, renamedRel), 'utf8')).toBe(MINE.replace('name: guide', 'name: mon-guide'))
    expect(await exists(join(workspace, '.adestia/library/catalogue-test/guide/steps/01-lire.md'))).toBe(true)
  })
})
