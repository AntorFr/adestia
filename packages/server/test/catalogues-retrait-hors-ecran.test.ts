/**
 * What removing a catalogue does, through its route on a real instance: the other catalogue
 * stays, the removal persists across a restart, the copies imported from it (the files of its
 * lock) are withdrawn and only those, the instructions list drops them, and a re-declared
 * address starts with nothing imported. The store is seeded as a schema 1 file, which the
 * boot migrates. A catalogue that still has imports is refused (409 in-use, AD-55): its copies are
 * withdrawn one by one through the library's routes first, and only then does the catalogue go.
 *
 * A real instance over HTTP; no engine binary, no credential.
 */
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { MANAGED_MARKER } from '../src/skills.js'
import { type StartedInstance, start } from '../src/start.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const skill = (name: string, body: string) => `${MANAGED_MARKER}\n---\nname: ${name}\ndescription: The ${name} skill\n---\n${body}\n`
const exists = (path: string) => stat(path).then(() => true, () => false)

let root: string
let workspace: string
let data: string
let instance: StartedInstance | undefined

async function put(path: string, text: string): Promise<void> {
  await mkdir(dirname(join(workspace, path)), { recursive: true })
  await writeFile(join(workspace, path), text)
}

async function boot(): Promise<void> {
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: claude-code\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
}
async function reboot(): Promise<void> {
  await instance?.close()
  instance = undefined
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
/** Withdraws every component imported from a catalogue, through the library's route. */
async function withdrawAllOf(catalogue: string): Promise<void> {
  const imports = (await api('GET', '/api/library')).json.imports as { catalogue: string; kind: string; name: string }[]
  for (const entry of imports.filter((e) => e.catalogue === catalogue)) {
    expect((await api('DELETE', `/api/library/components/${catalogue}/${entry.kind}/${entry.name}`)).status).toBe(204)
  }
}
const declaredIds = async () => ((await api('GET', '/api/instruction-catalogues')).json.catalogues as { id: string }[]).map((c) => c.id)
const storedImports = async () =>
  (JSON.parse(await readFile(join(data, 'instruction-catalogues.json'), 'utf8')).imports as { catalogue: string; name: string }[]).map(
    (entry) => `${entry.catalogue}/${entry.name}`,
  )

/** Every file under a directory, as one text. */
async function joinedTree(dir: string): Promise<string> {
  const parts: string[] = []
  const walk = async (d: string): Promise<void> => {
    for (const e of await readdir(d, { withFileTypes: true }).catch(() => [])) {
      if (e.isDirectory()) await walk(join(d, e.name))
      else parts.push(await readFile(join(d, e.name), 'utf8'))
    }
  }
  await walk(dir)
  return parts.join('\n')
}

beforeEach(async () => {
  root = await tmpDir('adestia-cat-retrait-')
  workspace = join(root, 'workspace')
  data = join(root, 'data')
  await mkdir(data, { recursive: true })
  await put('.claude/skills/alpha/SKILL.md', skill('alpha', 'ALPHA-OLD'))
  await put('.claude/agents/scout.md', skill('scout', 'SCOUT-OLD'))
  await put('.claude/skills/gamma/SKILL.md', skill('gamma', 'GAMMA-OLD'))
  // A skill written by hand, in the folder the engine reads.
  await put('.claude/skills/local/SKILL.md', '---\nname: local\ndescription: mine\n---\nLOCAL-HAND\n')
  await writeFile(
    join(data, 'instruction-catalogues.json'),
    JSON.stringify({
      catalogues: [
        {
          id: 'core',
          repo: 'https://example.org/core',
          ref: 'main',
          imports: [
            { itemPath: 'skills/alpha', kind: 'skill', landedAt: '.claude/skills/alpha' },
            { itemPath: 'scout.agent.md', kind: 'agent', landedAt: '.claude/agents/scout.md' },
          ],
        },
        {
          id: 'other',
          repo: 'https://example.org/other',
          ref: 'main',
          imports: [{ itemPath: 'skills/gamma', kind: 'skill', landedAt: '.claude/skills/gamma' }],
        },
      ],
    }),
  )
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe('catalogue removal by its route', () => {
  it('removing one of two catalogues leaves the other in the list, after a restart too', async () => {
    await boot()
    expect(await declaredIds()).toEqual(['core', 'other'])
    expect((await api('DELETE', '/api/instruction-catalogues/core')).status).toBe(409)
    await withdrawAllOf('core')
    expect((await api('DELETE', '/api/instruction-catalogues/core')).status).toBe(204)
    expect(await declaredIds()).toEqual(['other'])
    await reboot()
    expect(await declaredIds()).toEqual(['other'])
  })

  it('refuses while a copy is imported (409 in-use, nothing touched), then withdrawing the copies and the catalogue keeps the other catalogue\'s and the hand-written skill', async () => {
    await boot()
    expect(await storedImports()).toEqual(['core/alpha', 'core/scout', 'other/gamma'])
    const before = await joinedTree(join(workspace, '.claude'))
    for (const text of ['ALPHA-OLD', 'SCOUT-OLD', 'GAMMA-OLD', 'LOCAL-HAND']) expect(before).toContain(text)
    const refused = await api('DELETE', '/api/instruction-catalogues/core')
    expect(refused.status).toBe(409)
    expect(refused.json.error).toBe('in-use')
    expect(await joinedTree(join(workspace, '.claude'))).toBe(before)
    expect(await storedImports()).toEqual(['core/alpha', 'core/scout', 'other/gamma'])
    await withdrawAllOf('core')
    expect((await api('DELETE', '/api/instruction-catalogues/core')).status).toBe(204)
    const after = await joinedTree(join(workspace, '.claude'))
    expect(after).not.toContain('ALPHA-OLD')
    expect(after).not.toContain('SCOUT-OLD')
    expect(after).toContain('GAMMA-OLD')
    expect(after).toContain('LOCAL-HAND')
    expect(await exists(join(workspace, '.claude/skills/alpha/SKILL.md'))).toBe(false)
    expect(await storedImports()).toEqual(['other/gamma'])
  })

  it('after the removal the instructions list no longer holds the withdrawn items, and still holds the others', async () => {
    await boot()
    await withdrawAllOf('core')
    await api('DELETE', '/api/instruction-catalogues/core')
    const paths = ((await api('GET', '/api/instructions')).json.files as { path: string }[]).map((f) => f.path)
    expect(paths).not.toContain('.claude/skills/alpha/SKILL.md')
    expect(paths).toContain('.claude/skills/gamma/SKILL.md')
    expect(paths).toContain('.claude/skills/local/SKILL.md')
  })

  it('declaring the same address again after a removal starts with nothing imported', async () => {
    await boot()
    await withdrawAllOf('core')
    await api('DELETE', '/api/instruction-catalogues/core')
    expect((await api('POST', '/api/instruction-catalogues', { repo: 'https://example.org/core', ref: 'main', id: 'core' })).status).toBe(201)
    expect((await storedImports()).filter((entry) => entry.startsWith('core/'))).toEqual([])
    expect(await joinedTree(join(workspace, '.claude'))).not.toContain('ALPHA-OLD')
  })

  it('never withdraws a file the lock holds when a hand edit took the managed marker away', async () => {
    await boot()
    await put('.claude/skills/alpha/SKILL.md', '# I rewrote it by hand\n')
    await withdrawAllOf('core')
    expect((await api('DELETE', '/api/instruction-catalogues/core')).status).toBe(204)
    expect(await readFile(join(workspace, '.claude/skills/alpha/SKILL.md'), 'utf8')).toBe('# I rewrote it by hand\n')
  })
})
