/**
 * Review's additions to the proof of AD-compagnons-2 (edges the coder's test leaves open).
 * AD-compagnons-2, proved on files (task « essai-reel »): for each engine the active driver
 * names, `guide` is imported through the route and the disk says where every file landed and
 * where every rewritten link leads. No engine binary runs; the command is an idle stub.
 * The catalogue is fixtures/library/agent-catalogue made a git repository.
 */
import { cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library/agent-catalogue')
const BASE = '/api/library/components/catalogue-test'
const LIB = '.adestia/library/catalogue-test/guide'
const COMPANIONS = [
  'docs/guide-complet.md',
  'steps/01-lire.md',
  'steps/02-analyser.md',
  'steps/03-ecrire.md',
  'steps/04-rendre.md',
  'templates/rapport.md',
  'tools/verifier.sh',
]

let root: string
let workspace: string
let repo: string
let instance: StartedInstance | undefined
let baseline: string[] = []

async function boot(driverId: string): Promise<void> {
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${join(root, 'data')}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: ${driverId}\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
  const declared = await fetch(new URL('/api/instruction-catalogues', instance.url), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ repo, ref: 'main', id: 'catalogue-test' }),
  })
  expect(declared.status).toBe(201)
  baseline = await files(workspace)
}
/** What the test's imports wrote, the instance's own seeded files left out. */
const landedFiles = async () => (await files(workspace)).filter((f) => !baseline.includes(f))
async function api(method: string, path: string): Promise<{ status: number; json: any }> {
  const response = await fetch(new URL(path, instance!.url), { method })
  const text = await response.text()
  return { status: response.status, json: text === '' ? undefined : JSON.parse(text) }
}
async function files(dir: string, rel = ''): Promise<string[]> {
  const out: string[] = []
  for (const entry of await readdir(join(dir, rel), { withFileTypes: true }).catch(() => [])) {
    const next = rel === '' ? entry.name : `${rel}/${entry.name}`
    if (entry.isDirectory()) out.push(...(await files(dir, next)))
    else out.push(next)
  }
  return out.sort()
}
const exists = (path: string) => stat(path).then(() => true, () => false)

/** Every relative markdown link of the given landed files leads to an existing file or folder. */
async function everyLinkLeads(landed: string[]): Promise<number> {
  let checked = 0
  for (const rel of landed.filter((f) => f.endsWith('.md'))) {
    const text = await readFile(join(workspace, rel), 'utf8')
    for (const [, link] of text.matchAll(/\]\(([^)#\s]+)\)/g)) {
      if (/^[a-z]+:/i.test(link!)) continue
      expect(await exists(resolve(workspace, dirname(rel), link!)), `${rel} → ${link}`).toBe(true)
      checked++
    }
  }
  return checked
}

beforeEach(async () => {
  root = await tmpDir('adestia-essai-')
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


describe('review: edges of the proof', () => {
  it('codex-cli: the component read says codex-incompatible with a path-less landing, nothing on disk', async () => {
    await boot('codex-cli')
    expect((await api('PUT', `${BASE}/agent/guide`)).status).toBe(201)
    const read = (await api('GET', `${BASE}/agent/guide`)).json
    expect(JSON.stringify(read.notLanded)).toContain('codex-incompatible')
    expect(JSON.stringify(read.landings ?? [])).not.toMatch(/guide/)
    expect(await landedFiles()).toEqual([])
  })

  it('claude-code: importing guide twice moves nothing and every link still leads', async () => {
    await boot('claude-code')
    expect((await api('PUT', `${BASE}/agent/guide`)).status).toBe(201)
    const first = await landedFiles()
    const text = await readFile(join(workspace, '.claude/agents/guide.md'), 'utf8')
    await api('PUT', `${BASE}/agent/guide`)
    expect(await landedFiles()).toEqual(first)
    expect(await readFile(join(workspace, '.claude/agents/guide.md'), 'utf8')).toBe(text)
    expect(await everyLinkLeads(first)).toBe(10)
  })

  it('claude-code: no rewritten link of a landed file points outside the workspace', async () => {
    await boot('claude-code')
    await api('PUT', `${BASE}/agent/guide`)
    for (const rel of (await landedFiles()).filter((f) => f.endsWith('.md'))) {
      for (const [, link] of (await readFile(join(workspace, rel), 'utf8')).matchAll(/\]\(([^)#\s]+)\)/g)) {
        if (/^[a-z]+:/i.test(link!)) continue
        expect(resolve(workspace, dirname(rel), link!).startsWith(workspace), `${rel} → ${link}`).toBe(true)
      }
    }
  })
})
