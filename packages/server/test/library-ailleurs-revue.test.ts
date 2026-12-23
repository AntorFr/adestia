/** Reviewer's tests for AD-dependances-6: an entry in another repository is listed in `elsewhere`, never fetched. */
import { cp, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library/deps-ailleurs')
let root: string
let instance: StartedInstance | undefined

async function api(method: string, path: string, body?: unknown) {
  const r = await fetch(new URL(path, instance!.url), {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const text = await r.text()
  return { status: r.status, json: text === '' ? undefined : JSON.parse(text) }
}
async function catalogue(id: string, marketplace?: unknown): Promise<void> {
  const repo = join(root, id)
  await cp(FIXTURE, repo, { recursive: true })
  if (marketplace !== undefined) await writeFile(join(repo, '.claude-plugin/marketplace.json'), JSON.stringify(marketplace))
  await git(repo, 'init', '-q', '-b', 'main')
  await git(repo, 'add', '--force', '--', '.')
  await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'one')
  expect((await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id })).status).toBe(201)
}

beforeEach(async () => {
  root = await tmpDir('adestia-ailleurs-')
  await mkdir(join(root, 'workspace'), { recursive: true })
  await mkdir(join(root, 'data'), { recursive: true })
  await writeFile(join(root, 'idle.sh'), '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${join(root, 'data')}\nworkspace:\n  root: ${join(root, 'workspace')}\ndriver:\n  id: claude-code\n  command: ${join(root, 'idle.sh')}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe('elsewhere', () => {
  it('the fixture: relative entry is a component, github entry is elsewhere with address and ref', async () => {
    await catalogue('deps-ailleurs')
    const listed = await api('GET', '/api/library/catalogues/deps-ailleurs/components')
    expect(listed.status).toBe(200)
    expect(listed.json.components.some((c: any) => c.name === 'revue-locale')).toBe(true)
    expect(listed.json.components.some((c: any) => c.name === 'outils-revue')).toBe(false)
    expect(listed.json.elsewhere).toEqual([
      { name: 'outils-revue', description: 'Des outils de revue, dans un autre dépôt', address: 'github.com/equipe/outils-revue', ref: 'v2' },
    ])
  })

  it('other source shapes: git, url, URL string, scp string, bad ones ignored, relative never elsewhere', async () => {
    await catalogue('formes', {
      name: 'formes',
      plugins: [
        { name: 'a', source: { source: 'git', url: 'https://github.com/x/a.git', ref: 'dev' } },
        { name: 'b', source: { source: 'url', url: 'https://user:pw@gitlab.com/x/b/' } },
        { name: 'c', source: 'https://github.com/x/c.git', ref: 'r1' },
        { name: 'd', source: 'git@github.com:x/d.git' },
        { name: 'e', source: { source: 'github' } },
        { name: 'f', source: { source: 'npm', package: 'zz' } },
        { name: 'g', source: './plugins/revue-locale' },
        { name: 'h', source: { source: 'github', repo: 'x/h' } },
        { source: { source: 'github', repo: 'x/noname' } },
        'junk',
      ],
    })
    const r = await api('GET', '/api/library/catalogues/formes/components')
    expect(r.status).toBe(200)
    expect(r.json.elsewhere).toEqual([
      { name: 'a', description: '', address: 'github.com/x/a', ref: 'dev' },
      { name: 'b', description: '', address: 'gitlab.com/x/b' },
      { name: 'c', description: '', address: 'github.com/x/c', ref: 'r1' },
      { name: 'd', description: '', address: 'github.com/x/d' },
      { name: 'h', description: '', address: 'github.com/x/h' },
    ])
  })

  it('no marketplace entry elsewhere: empty array, and a catalogue with nothing still answers', async () => {
    await catalogue('seul', { name: 'seul', plugins: [{ name: 'revue-locale', source: './plugins/revue-locale' }] })
    const r = await api('GET', '/api/library/catalogues/seul/components')
    expect(r.json.elsewhere).toEqual([])
  })
})
