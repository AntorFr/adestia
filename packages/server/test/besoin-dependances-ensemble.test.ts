/**
 * Feature `adestia-bibliotheque-dependances` from its need (B-44, B-45; P-28), by the routes of a real instance.
 * Cases the criterion names that no one test of the route level plays together: a dependency two parents reach stays
 * until the last leaves; an agent and its skill that name each other leave together; two plugins that depend on
 * each other install and leave without error. Expected values are written out from docs/systemes/instance/bibliotheque-parcours.md.
 */
import { cp, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library')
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
async function commit(repo: string): Promise<void> {
  await git(repo, 'init', '-q', '-b', 'main')
  await git(repo, 'add', '--force', '--', '.')
  await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'one')
}
async function declare(id: string, repo: string): Promise<void> {
  expect((await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id })).status).toBe(201)
}
const marks = async () => ((await api('GET', '/api/library')).json.imports as any[]).map((i) => `${i.name}:${i.mark}`).sort()
const URL_ = (cat: string, kind: string, name: string) => `/api/library/components/${cat}/${kind}/${name}`

beforeEach(async () => {
  root = await tmpDir('adestia-depsens-')
  const workspace = join(root, 'workspace')
  const data = join(root, 'data')
  await mkdir(workspace, { recursive: true })
  await mkdir(data, { recursive: true })
  await writeFile(join(root, 'idle.sh'), '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: claude-code\n  command: ${join(root, 'idle.sh')}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
  for (const id of ['deps-equipe', 'deps-commun']) {
    const repo = join(root, id)
    await cp(join(FIX, id), repo, { recursive: true })
    await commit(repo)
    await declare(id, repo)
  }
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe('a dependency two components reach', () => {
  it('conventions-git comes with revue and with the agent assistant: removing revue with its dependencies keeps it, then removing assistant takes it', async () => {
    // red if « avec ses dépendances » removes what another component still names
    expect((await api('PUT', URL_('deps-equipe', 'plugin', 'revue'))).status).toBe(201)
    expect((await api('PUT', URL_('deps-equipe', 'agent', 'assistant'))).status).toBe(201)
    expect(await marks()).toEqual(['assistant:requested', 'conventions-git:auto', 'ma-skill:auto', 'resumer-diff:auto', 'revue:requested'])
    expect((await api('DELETE', `${URL_('deps-equipe', 'plugin', 'revue')}?dependencies=remove`)).status).toBe(204)
    expect(await marks()).toEqual(['assistant:requested', 'conventions-git:auto'])
    expect((await api('DELETE', `${URL_('deps-equipe', 'agent', 'assistant')}?dependencies=remove`)).status).toBe(204)
    expect(await marks()).toEqual([])
  })

  it('removing the dependency alone while a parent stays is refused with 409 and nothing changes', async () => {
    // red if a dependency can be removed from under its parent
    await api('PUT', URL_('deps-equipe', 'agent', 'assistant'))
    const before = await marks()
    expect(before).toEqual(['assistant:requested', 'conventions-git:auto'])
    expect((await api('DELETE', URL_('deps-commun', 'plugin', 'conventions-git'))).status).toBe(409)
    expect(await marks()).toEqual(before)
  })
})

describe('what names itself', () => {
  it('the agent cyclique and its skill cyclique-aide, which name each other, install and leave together', async () => {
    // red if the cycle loops, errors, or leaves one of the two behind
    expect((await api('PUT', URL_('deps-equipe', 'agent', 'cyclique'))).status).toBe(201)
    expect(await marks()).toEqual(['cyclique-aide:auto', 'cyclique:requested'])
    expect((await api('DELETE', `${URL_('deps-equipe', 'agent', 'cyclique')}?dependencies=remove`)).status).toBe(204)
    expect(await marks()).toEqual([])
  })

  it('two plugins that depend on each other install and leave without error', async () => {
    // red if the dependency cycle between plugins loops or fails
    const repo = join(root, 'cycle')
    const plugin = (name: string, other: string) => async () => {
      const dir = join(repo, 'plugins', name, '.claude-plugin')
      await mkdir(dir, { recursive: true })
      await writeFile(join(dir, 'plugin.json'), JSON.stringify({ name, version: '1.0.0', description: name, dependencies: [{ name: other, marketplace: 'cycle' }] }))
      await mkdir(join(repo, 'plugins', name, 'skills', `${name}-skill`), { recursive: true })
      await writeFile(join(repo, 'plugins', name, 'skills', `${name}-skill`, 'SKILL.md'), `---\nname: ${name}-skill\ndescription: ${name}\n---\n\nCorps.\n`)
    }
    await plugin('alpha', 'beta')()
    await plugin('beta', 'alpha')()
    await mkdir(join(repo, '.claude-plugin'), { recursive: true })
    await writeFile(
      join(repo, '.claude-plugin', 'marketplace.json'),
      JSON.stringify({ name: 'cycle', plugins: [{ name: 'alpha', source: './plugins/alpha', description: 'a' }, { name: 'beta', source: './plugins/beta', description: 'b' }] }),
    )
    await commit(repo)
    await declare('cycle', repo)
    expect((await api('PUT', URL_('cycle', 'plugin', 'alpha'))).status).toBe(201)
    expect(await marks()).toEqual(['alpha:requested', 'beta:auto'])
    expect((await api('DELETE', `${URL_('cycle', 'plugin', 'alpha')}?dependencies=remove`)).status).toBe(204)
    expect(await marks()).toEqual([])
  })
})
