/**
 * AD-maj-8, the edges of the scenario: a look with no new commit proposes nothing and moves
 * nothing, and a second apply of an already applied v2 changes nothing on the disk.
 */
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library')
const REVUE = '/api/library/components/catalogue-test/plugin/revue-code'

let root: string
let data: string
let workspace: string
let repo: string
let instance: StartedInstance | undefined

async function files(dir: string, rel = ''): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const entry of await readdir(join(dir, rel), { withFileTypes: true }).catch(() => [])) {
    const next = rel === '' ? entry.name : `${rel}/${entry.name}`
    if (entry.isDirectory()) Object.assign(out, await files(dir, next))
    else out[next] = createHash('sha256').update(await readFile(join(dir, next))).digest('hex')
  }
  return out
}

async function api(method: string, path: string): Promise<{ status: number; json: any }> {
  const response = await fetch(new URL(path, instance!.url), { method })
  const text = await response.text()
  return { status: response.status, json: text === '' ? undefined : JSON.parse(text) }
}

beforeEach(async () => {
  root = await tmpDir('adestia-scenario-ecarts-')
  workspace = join(root, 'workspace')
  data = join(root, 'data')
  repo = join(root, 'catalogue-repo')
  await mkdir(workspace, { recursive: true })
  await mkdir(repo, { recursive: true })
  await cp(join(FIXTURES, 'plugin-catalogue'), repo, { recursive: true })
  await git(repo, 'init', '-q', '-b', 'main')
  await git(repo, 'add', '--force', '--', '.')
  await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'v1')
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: claude-code\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
  const added = await fetch(new URL('/api/instruction-catalogues', instance.url), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ repo, ref: 'main', id: 'catalogue-test' }),
  })
  expect(added.status).toBe(201)
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

it('a look with no new commit proposes no candidate and leaves every file as it was', async () => {
  expect((await api('PUT', REVUE)).status).toBe(201)
  const before = await files(workspace)
  const checked = await api('POST', '/api/library/check')
  expect(checked.status).toBe(200)
  const row = checked.json.imports.find((entry: any) => entry.name === 'revue-code')
  expect(row.state).not.toBe('update')
  expect(row.candidate ?? null).toBeNull()
  expect(await files(workspace)).toEqual(before)
})

it('a second apply of an applied v2 leaves the disk byte for byte as the first left it', async () => {
  expect((await api('PUT', REVUE)).status).toBe(201)
  await writeFile(join(repo, 'plugins/revue-code/skills/revue-05/SKILL.md'), '---\nname: revue-05\ndescription: Relit un aspect du code, point 05\n---\n\n# Revue 05\n\nVersion deux.\n')
  await rm(join(repo, 'plugins/revue-code/skills/revue-20'), { recursive: true, force: true })
  await git(repo, 'add', '--force', '-A', '--', '.')
  await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'v2')
  expect((await api('POST', '/api/library/check')).status).toBe(200)
  expect((await api('POST', `${REVUE}/apply`)).status).toBe(200)
  const first = await files(workspace)
  expect(Object.keys(first).filter((f) => f.endsWith('revue-20/SKILL.md'))).toEqual([])
  const again = await api('POST', `${REVUE}/apply`)
  expect(again.status).toBeLessThan(500)
  expect(await files(workspace)).toEqual(first)
  expect((await stat(join(workspace, '.claude/skills/revue-05/SKILL.md'))).isFile()).toBe(true)
})
