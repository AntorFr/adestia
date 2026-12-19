/**
 * The library store at schema 2 and the move from schema 1, from the task's exit
 * criterion (docs/donnees.md, "What `adestia-bibliotheque` changes"): a schema 1
 * store with three old imports and their files on disk comes up at schema 2,
 * once, with nothing in the workspace moved; a newer schema stops the boot and
 * the file stays as it was. The boot tests start a real instance.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { LibrarySchemaError, LibraryStore } from '../src/library-store.js'
import { MANAGED_MARKER } from '../src/skills.js'
import { start, type StartedInstance } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const exists = (path: string) => stat(path).then(() => true, () => false)

const SKILL_MD = `${MANAGED_MARKER}\n---\nname: tri\ndescription: Trier.\n---\n# Tri\n`
const SKILL_REF = 'notes annexes\n'
const AGENT_MD = `${MANAGED_MARKER}\n---\nname: relecteur\ndescription: Relit.\n---\n# Relecteur\n`
const RULE_MD = `${MANAGED_MARKER}\n# House rules\n`

let root: string
let data: string
let workspace: string
let head: string
let instance: StartedInstance | undefined

/** Every file of a tree with its bytes: what "nothing moved" is compared on. */
async function snapshot(dir: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  const walk = async (d: string): Promise<void> => {
    for (const entry of await readdir(d, { withFileTypes: true })) {
      const path = join(d, entry.name)
      if (entry.isDirectory()) await walk(path)
      else out[path.slice(dir.length)] = await readFile(path, 'utf8')
    }
  }
  await walk(dir)
  return out
}

/** The files that were there before the boot, as they stand now: the boot adds its own, it moves none of these. */
async function untouched(before: Record<string, string>): Promise<Record<string, string>> {
  const now = await snapshot(workspace)
  return Object.fromEntries(Object.keys(before).map((key) => [key, now[key] ?? '<gone>']))
}

const OLD_STORE = {
  catalogues: [
    {
      id: 'core',
      repo: 'https://example.org/core',
      ref: 'main',
      token: 'shh',
      imports: [
        { itemPath: 'dev-flow/skills/tri', kind: 'skill', landedAt: '.claude/skills/tri' },
        { itemPath: 'agents/relecteur.agent.md', kind: 'agent', landedAt: '.claude/agents/relecteur.md' },
      ],
    },
    {
      // Declared, never cloned on this instance.
      id: 'ghost',
      repo: 'https://example.org/ghost',
      ref: 'v2',
      imports: [{ itemPath: 'rules/house-rules.md', kind: 'instruction', landedAt: 'CLAUDE.md' }],
    },
  ],
}

beforeEach(async () => {
  root = await tmpDir('adestia-lib-')
  data = join(root, 'data')
  workspace = join(root, 'workspace')
  await mkdir(data, { recursive: true })
  // The clone of `core`, a real git repository; `ghost` has none.
  const clone = join(data, 'catalogues', 'core')
  await mkdir(clone, { recursive: true })
  await git(clone, 'init', '--quiet', '-b', 'main')
  await writeFile(join(clone, 'README.md'), 'core\n')
  await git(clone, 'add', '--', '.')
  await git(clone, 'commit', '--quiet', '--no-gpg-sign', '-m', 'init')
  const { execFile } = await import('node:child_process')
  head = await new Promise<string>((resolve, reject) =>
    execFile('git', ['-C', clone, 'rev-parse', 'HEAD'], (error, stdout) => (error ? reject(error) : resolve(stdout.trim()))),
  )
  for (const [path, text] of [
    ['.claude/skills/tri/SKILL.md', SKILL_MD],
    ['.claude/skills/tri/ref.md', SKILL_REF],
    ['.claude/agents/relecteur.md', AGENT_MD],
    ['CLAUDE.md', RULE_MD],
    ['notes/mine.md', 'hand-written\n'],
  ] as const) {
    await mkdir(dirname(join(workspace, path)), { recursive: true })
    await writeFile(join(workspace, path), text)
  }
  await writeFile(join(data, 'instruction-catalogues.json'), JSON.stringify(OLD_STORE, null, 2))
})

afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe('schema 1 → 2, on the store', () => {
  it('turns three old imports into three one-member imports, pinned, locked, requested, autoUpdate false', async () => {
    const before = await snapshot(workspace)
    const file = await new LibraryStore({ dataDir: data, workspaceRoot: workspace }).read()

    expect(head).toMatch(/^[0-9a-f]{40}$/)
    expect(file.schema).toBe(2)
    expect(file.candidates).toEqual({})
    expect(file.catalogues).toEqual([
      { id: 'core', repo: 'https://example.org/core', ref: 'main', token: 'shh', autoUpdate: false },
      { id: 'ghost', repo: 'https://example.org/ghost', ref: 'v2', autoUpdate: false },
    ])
    expect(file.imports).toHaveLength(3)
    const byName = Object.fromEntries(file.imports.map((entry) => [entry.name, entry]))

    expect(byName['tri']).toMatchObject({ catalogue: 'core', kind: 'skill', mark: 'requested', commit: head })
    expect(byName['tri']!.lock.map((l) => [l.file, l.sha256]).sort()).toEqual(
      [
        ['.claude/skills/tri/SKILL.md', sha(SKILL_MD)],
        ['.claude/skills/tri/ref.md', sha(SKILL_REF)],
      ].sort(),
    )
    expect(byName['relecteur']).toMatchObject({ catalogue: 'core', kind: 'agent', mark: 'requested', commit: head })
    expect(byName['relecteur']!.lock.map((l) => [l.file, l.sha256])).toEqual([['.claude/agents/relecteur.md', sha(AGENT_MD)]])
    // No clone for `ghost`: pinned to nothing, but still locked from the disk.
    expect(byName['house-rules']).toMatchObject({ catalogue: 'ghost', kind: 'instruction', mark: 'requested', commit: '' })
    expect(byName['house-rules']!.lock.map((l) => [l.file, l.sha256])).toEqual([['CLAUDE.md', sha(RULE_MD)]])

    expect(await snapshot(workspace)).toEqual(before)
  })

  it('keeps the old file beside as .schema1, byte for byte, and writes the new one 0600', async () => {
    const path = join(data, 'instruction-catalogues.json')
    const old = await readFile(path, 'utf8')
    await new LibraryStore({ dataDir: data, workspaceRoot: workspace }).read()
    expect(await readFile(`${path}.schema1`, 'utf8')).toBe(old)
    expect(JSON.parse(await readFile(path, 'utf8')).schema).toBe(2)
    expect((await stat(path)).mode & 0o777).toBe(0o600)
    expect((await readdir(data)).filter((name) => name.endsWith('.tmp'))).toEqual([])
  })

  it('a second read, from a fresh store, changes nothing: same bytes, .schema1 not rewritten', async () => {
    const path = join(data, 'instruction-catalogues.json')
    await new LibraryStore({ dataDir: data, workspaceRoot: workspace }).read()
    const first = await readFile(path, 'utf8')
    await writeFile(`${path}.schema1`, 'marker')
    const again = await new LibraryStore({ dataDir: data, workspaceRoot: workspace }).read()
    expect(await readFile(path, 'utf8')).toBe(first)
    expect(await readFile(`${path}.schema1`, 'utf8')).toBe('marker')
    expect(again.imports).toHaveLength(3)
  })

  it('an old import whose files are gone is migrated with an empty lock, not dropped', async () => {
    await new LibraryStore({ dataDir: data, workspaceRoot: await tmpDir('adestia-lib-empty-') }).read()
    const file = JSON.parse(await readFile(join(data, 'instruction-catalogues.json'), 'utf8'))
    expect(file.imports.map((i: { name: string; lock: unknown[] }) => [i.name, i.lock.length])).toEqual([
      ['tri', 0],
      ['relecteur', 0],
      ['house-rules', 0],
    ])
  })

  it('an absent file reads as an empty schema 2 store and is not created by the read', async () => {
    const empty = await tmpDir('adestia-lib-none-')
    const file = await new LibraryStore({ dataDir: empty, workspaceRoot: workspace }).read()
    expect(file).toEqual({ schema: 2, catalogues: [], imports: [], candidates: {} })
    expect(await exists(join(empty, 'instruction-catalogues.json'))).toBe(false)
  })

  it('refuses a schema above 2 and leaves the file untouched, with no .schema1', async () => {
    const path = join(data, 'instruction-catalogues.json')
    const text = JSON.stringify({ schema: 3, catalogues: [], imports: [], candidates: {}, future: true })
    await writeFile(path, text)
    await expect(new LibraryStore({ dataDir: data, workspaceRoot: workspace }).read()).rejects.toBeInstanceOf(LibrarySchemaError)
    expect(await readFile(path, 'utf8')).toBe(text)
    expect(await exists(`${path}.schema1`)).toBe(false)
  })
})

describe('schema 1 → 2, at boot', () => {
  async function boot(): Promise<void> {
    const idle = join(root, 'idle-engine.sh')
    await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
    await writeFile(
      join(root, 'adestia.config.yaml'),
      `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: claude-code\n  command: ${idle}\n`,
    )
    instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
  }

  it('comes up at schema 2, the sweep spares the imported files, a second boot changes nothing', async () => {
    const before = await snapshot(workspace)
    await boot()
    const path = join(data, 'instruction-catalogues.json')
    const migrated = await readFile(path, 'utf8')
    const file = JSON.parse(migrated)
    expect(file.schema).toBe(2)
    expect(file.imports.map((i: { name: string; commit: string }) => [i.name, i.commit])).toEqual([
      ['tri', head],
      ['relecteur', head],
      ['house-rules', ''],
    ])
    expect(file.catalogues.map((c: { autoUpdate: boolean }) => c.autoUpdate)).toEqual([false, false])
    expect(await exists(`${path}.schema1`)).toBe(true)
    // The imported files carry the managed marker: the boot sweep must not take them for stale.
    expect(await untouched(before)).toEqual(before)

    await instance?.close()
    instance = undefined
    await boot()
    expect(await readFile(path, 'utf8')).toBe(migrated)
    expect(await untouched(before)).toEqual(before)
  })

  it('refuses a schema 3 store: the boot fails and the file is left intact', async () => {
    const path = join(data, 'instruction-catalogues.json')
    const text = JSON.stringify({ schema: 3, catalogues: [], imports: [], candidates: {} })
    await writeFile(path, text)
    await expect(boot()).rejects.toThrow(/schema 3/)
    expect(await readFile(path, 'utf8')).toBe(text)
    expect(await exists(`${path}.schema1`)).toBe(false)
  })

  it('the old item routes and the refresh answer 404', async () => {
    await boot()
    for (const [method, path] of [
      ['GET', '/api/instruction-catalogues/core/items'],
      ['PUT', '/api/instruction-catalogues/core/items/dev-flow/skills/tri'],
      ['DELETE', '/api/instruction-catalogues/core/items/dev-flow/skills/tri'],
      ['POST', '/api/instruction-catalogues/core/refresh'],
    ] as const) {
      const response = await fetch(new URL(path, instance!.url), { method })
      expect(response.status, `${method} ${path}`).toBe(404)
    }
    expect(await exists(join(workspace, '.claude/skills/tri/SKILL.md'))).toBe(true)
  })
})
