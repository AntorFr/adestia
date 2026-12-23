/**
 * The library's routes, its re-landing at boot and the agent's tools, on a real
 * instance over HTTP (task « routes »). The catalogue is the test one
 * (fixtures/library/plugin-catalogue) made a local git repository; no engine
 * binary, no network. Expected values are written out, not read back.
 */
import { execFile } from 'node:child_process'
import { cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ConversationStore } from '../src/conversations.js'
import { LibraryService } from '../src/library-service.js'
import { LibraryStore } from '../src/library-store.js'
import { ShellToolsService } from '../src/shell-tools.js'
import { MANAGED_MARKER } from '../src/skills.js'
import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const run = promisify(execFile)
const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library/plugin-catalogue')
const exists = (path: string) => stat(path).then(() => true, () => false)

let root: string
let workspace: string
let data: string
let repo: string
let instance: StartedInstance | undefined
let driverId = 'claude-code'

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
async function head(dir: string): Promise<string> {
  return (await run('git', ['rev-parse', 'HEAD'], { cwd: dir })).stdout.trim()
}
async function commitAll(dir: string, message: string): Promise<string> {
  await git(dir, 'add', '--force', '--', '.')
  await git(dir, 'commit', '-q', '--no-gpg-sign', '-m', message)
  return head(dir)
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
/** What the instance itself delivered at boot (its own skills): not the library's business. */
let baseline: string[] = []
const ours = async () => (await files(workspace)).filter((f) => !baseline.includes(f))
const stored = async () => JSON.parse(await readFile(join(data, 'instruction-catalogues.json'), 'utf8'))
const PLUGIN = '/api/library/components/catalogue-test/plugin/revue-code'

beforeEach(async () => {
  driverId = 'claude-code'
  root = await tmpDir('adestia-libroutes-')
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

async function declare(extra: Record<string, unknown> = {}): Promise<void> {
  const created = await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: 'catalogue-test', ...extra })
  expect(created.status).toBe(201)
}

describe('listing and importing a plugin', () => {
  it('lists revue-code once, one PUT lands it marked with links that resolve, and the store pins it', async () => {
    await boot()
    await declare()
    const listed = await api('GET', '/api/library/catalogues/catalogue-test/components')
    expect(listed.status).toBe(200)
    expect(listed.json.commit).toBe(await head(repo))
    const plugins = listed.json.components.filter((c: any) => c.kind === 'plugin')
    expect(plugins.map((c: any) => c.name)).toEqual(['revue-code'])
    expect(plugins[0].imported).toBe(false)

    const put = await api('PUT', PLUGIN)
    expect(put.status).toBe(201)
    expect(put.json.brokenLinks).toEqual([])
    expect(put.json.import.commit).toBe(await head(repo))
    expect(put.json.import.commit).toMatch(/^[0-9a-f]{40}$/)

    const skillDirs = (await readdir(join(workspace, '.claude/skills'))).filter((d) => d.startsWith('revue-'))
    expect(skillDirs).toHaveLength(20)
    for (const dir of skillDirs) {
      expect(await readFile(join(workspace, '.claude/skills', dir, 'SKILL.md'), 'utf8')).toContain(MANAGED_MARKER)
    }
    expect(await readFile(join(workspace, '.claude/agents/relecteur.md'), 'utf8')).toContain(MANAGED_MARKER)

    // Every relative link of a landed file, the plugin-root variable included, reaches a file that exists,
    // outside any declared zone when it is a shared one.
    for (const rel of (await ours()).filter((f) => f.endsWith('.md'))) {
      const text = await readFile(join(workspace, rel), 'utf8')
      expect(text).not.toContain('CLAUDE_PLUGIN_ROOT')
      for (const [, link] of text.matchAll(/\]\(([^)#\s]+)\)/g)) {
        if (/^[a-z]+:/i.test(link as string)) continue
        expect(await exists(resolve(workspace, dirname(rel), link as string)), `${rel} → ${link}`).toBe(true)
      }
    }
    expect(await exists(join(workspace, '.adestia/library/catalogue-test/revue-code/shared/guide.md'))).toBe(true)
    expect((await stored()).imports[0].lock.filter((e: any) => e.kind === 'companion').length).toBeGreaterThan(0)

    // One lock entry per file landed, none outside the written files.
    const onDisk = await ours()
    const lock = (await stored()).imports[0]
    expect(lock.commit).toBe(await head(repo))
    const locked = lock.lock.map((e: any) => e.file)
    expect(new Set(locked).size).toBe(locked.length)
    expect([...locked].sort()).toEqual(onDisk) // every file written is locked, and only those
    expect(onDisk.filter((f) => f.endsWith('/SKILL.md'))).toHaveLength(20)
    expect(onDisk).toContain('.claude/agents/relecteur.md')
    expect(onDisk).toContain('.claude/skills/revue-02/scripts/check.sh')
    for (const file of locked) expect(await exists(join(workspace, file))).toBe(true)

    // The listing now says imported; a second PUT is refused and writes nothing.
    const again = await api('GET', '/api/library/catalogues/catalogue-test/components')
    expect(again.json.components.find((c: any) => c.name === 'revue-code').imported).toBe(true)
    expect((await api('PUT', PLUGIN)).status).toBe(409)
    expect((await api('PUT', PLUGIN)).json).toEqual({ error: 'already-imported' })
    expect((await stored()).imports).toHaveLength(1)
  })

  it('answers 404 for a catalogue, a kind or a name that does not exist, and writes nothing', async () => {
    await boot()
    await declare()
    expect((await api('PUT', '/api/library/components/nope/plugin/revue-code')).status).toBe(404)
    expect((await api('PUT', '/api/library/components/catalogue-test/plugin/absent')).status).toBe(404)
    expect((await api('PUT', '/api/library/components/catalogue-test/gadget/revue-code')).status).toBe(404)
    expect((await api('GET', '/api/library/catalogues/nope/components')).status).toBe(404)
    expect((await api('GET', PLUGIN)).status).toBe(404) // not imported
    expect((await api('DELETE', PLUGIN)).status).toBe(404)
    expect(await ours()).toEqual([])
  })

  it('refuses a plugin when a member name is a file of the owner: 409 name-taken, nothing written', async () => {
    await mkdir(join(workspace, '.claude/skills/revue-03'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/revue-03/SKILL.md'), 'MINE\n')
    await boot()
    await declare()
    const listed = await api('GET', '/api/library/catalogues/catalogue-test/components')
    const plugin = listed.json.components.find((c: any) => c.name === 'revue-code')
    expect(plugin.nameTaken.map((t: any) => t.name)).toContain('revue-03')

    const put = await api('PUT', PLUGIN)
    expect(put.status).toBe(409)
    expect(put.json.error).toBe('name-taken')
    expect(put.json.members.map((m: any) => m.name)).toContain('revue-03')
    expect(await ours()).toEqual([])
    expect(await readFile(join(workspace, '.claude/skills/revue-03/SKILL.md'), 'utf8')).toBe('MINE\n')
    expect((await stored()).imports).toEqual([])
  })

  it('DELETE removes every file landed and only those; a neighbour of the owner stays', async () => {
    await mkdir(join(workspace, '.claude/skills/mine'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/mine/SKILL.md'), 'MINE\n')
    await boot()
    await declare()
    expect((await api('PUT', PLUGIN)).status).toBe(201)
    const gone = await api('DELETE', `${PLUGIN}?dependencies=all`)
    expect(gone.status).toBe(204)
    expect(await ours()).toEqual([])
    expect(await exists(join(workspace, '.claude/skills/mine/SKILL.md'))).toBe(true)
    expect((await stored()).imports).toEqual([])
  })

  it('imports the root CLAUDE.md and removes it again; the lone rule lands in the rules zone', async () => {
    await boot()
    await declare()
    const listed = await api('GET', '/api/library/catalogues/catalogue-test/components')
    const rule = listed.json.components.find((c: any) => c.kind === 'instruction' && c.members[0].originPath.endsWith('style.md'))
    expect(rule.members[0].landing).toEqual({ path: '.claude/rules/style.md' })

    const name = listed.json.components.find((c: any) => c.kind === 'instruction' && c.members[0].originPath === 'CLAUDE.md').name
    const real = await api('PUT', `/api/library/components/catalogue-test/instruction/${encodeURIComponent(name)}`)
    expect(real.status).toBe(201)
    expect(await readFile(join(workspace, 'CLAUDE.md'), 'utf8')).toContain('Écrire court.')
    expect((await api('DELETE', `/api/library/components/catalogue-test/instruction/${encodeURIComponent(name)}`)).status).toBe(204)
    expect(await exists(join(workspace, 'CLAUDE.md'))).toBe(false)
  })
})

describe('the catalogue itself', () => {
  it('refuses to delete a catalogue while a component from it is there (409 in-use, with the list), then allows it', async () => {
    await boot()
    await declare()
    expect((await api('PUT', PLUGIN)).status).toBe(201)
    const refused = await api('DELETE', '/api/instruction-catalogues/catalogue-test')
    expect(refused.status).toBe(409)
    expect(refused.json.error).toBe('in-use')
    expect(JSON.stringify(refused.json)).toContain('revue-code')
    expect((await api('GET', '/api/library')).json.catalogues).toHaveLength(1)
    expect(await exists(join(workspace, '.claude/agents/relecteur.md'))).toBe(true)

    expect((await api('DELETE', PLUGIN)).status).toBe(204)
    expect((await api('DELETE', '/api/instruction-catalogues/catalogue-test')).status).toBe(204)
    expect((await api('GET', '/api/library')).json.catalogues).toEqual([])
  })

  it('PATCH sets autoUpdate, GET /api/library renders it and never a token', async () => {
    await boot()
    await declare({ token: 'SECRET-TOKEN-123' })
    const before = await api('GET', '/api/library')
    expect(before.json.catalogues[0]).toMatchObject({ id: 'catalogue-test', autoUpdate: false, hasToken: true, reachable: true })
    expect((await api('PATCH', '/api/instruction-catalogues/catalogue-test', { autoUpdate: true })).status).toBeLessThan(300)
    expect((await api('PATCH', '/api/instruction-catalogues/catalogue-test', { autoUpdate: 'yes' })).status).toBe(400)
    expect((await api('PATCH', '/api/instruction-catalogues/nope', { autoUpdate: true })).status).toBe(404)
    const after = await api('GET', '/api/library')
    expect(after.json.catalogues[0].autoUpdate).toBe(true)
    await api('PUT', PLUGIN)
    const everything = JSON.stringify([
      after.json,
      (await api('GET', '/api/library')).json,
      (await api('GET', '/api/library/catalogues/catalogue-test/components')).json,
      (await api('GET', PLUGIN)).json,
      (await api('GET', '/api/instruction-catalogues')).json,
    ])
    expect(everything).not.toContain('SECRET-TOKEN-123')
  })

  it('a catalogue whose last fetch failed is reachable:false with its reason', async () => {
    await boot()
    const missing = join(root, 'not-a-repo')
    expect((await api('POST', '/api/instruction-catalogues', { repo: missing, ref: 'main', id: 'gone' })).status).toBe(201)
    const listed = await api('GET', '/api/library/catalogues/gone/components')
    expect(listed.status).toBeGreaterThanOrEqual(400)
    const overview = await api('GET', '/api/library')
    const gone = overview.json.catalogues.find((c: any) => c.id === 'gone')
    expect(gone.reachable).toBe(false)
    expect(typeof gone.reason).toBe('string')
    expect(gone.reason.length).toBeGreaterThan(0)
  })
})

describe('boot: back from the pin', () => {
  it('after a second revision and a restart the files are those of the pinned commit; a hand edit that kept the mark is repaired', async () => {
    await boot()
    await declare()
    const put = await api('PUT', PLUGIN)
    const pin = put.json.import.commit as string
    const skill = join(workspace, '.claude/skills/revue-03/SKILL.md')
    const original = await readFile(skill, 'utf8')

    // A new revision on the ref's head.
    const upstream = join(repo, 'plugins/revue-code/skills/revue-03/SKILL.md')
    await writeFile(upstream, (await readFile(upstream, 'utf8')) + '\nNEW-REVISION-LINE\n')
    const second = await commitAll(repo, 'second revision')
    expect(second).not.toBe(pin)

    // A hand edit that keeps the mark, and a deleted file.
    await writeFile(skill, original + '\nHAND EDIT\n')
    await rmFile(join(workspace, '.claude/agents/relecteur.md'))
    await reboot()

    expect(await readFile(skill, 'utf8')).toBe(original)
    expect(await readFile(skill, 'utf8')).not.toContain('NEW-REVISION-LINE')
    expect(await exists(join(workspace, '.claude/agents/relecteur.md'))).toBe(true)
    expect((await stored()).imports[0].commit).toBe(pin)
  })

  it('a member that lost its mark is left as the owner has it', async () => {
    await boot()
    await declare()
    await api('PUT', PLUGIN)
    const skill = join(workspace, '.claude/skills/revue-04/SKILL.md')
    await writeFile(skill, '---\nname: revue-04\ndescription: mine now\n---\nOWNER TEXT\n')
    await reboot()
    expect(await readFile(skill, 'utf8')).toContain('OWNER TEXT')
  })

  it('refetches the pin by SHA when the clone lacks it, never the head of the ref', async () => {
    await boot()
    await declare()
    const pin = (await api('PUT', PLUGIN)).json.import.commit as string
    const upstream = join(repo, 'plugins/revue-code/skills/revue-05/SKILL.md')
    await writeFile(upstream, 'HEAD-ONLY\n')
    await commitAll(repo, 'second')
    await instance?.close()
    instance = undefined
    // The clone is lost, and a file with it.
    const { rm } = await import('node:fs/promises')
    await rm(join(data, 'catalogues'), { recursive: true, force: true })
    await rm(join(workspace, '.claude/skills/revue-05'), { recursive: true })
    await run('git', ['config', 'uploadpack.allowAnySHA1InWant', 'true'], { cwd: repo })
    await boot()
    const back = await readFile(join(workspace, '.claude/skills/revue-05/SKILL.md'), 'utf8')
    expect(back).not.toContain('HEAD-ONLY')
    expect((await stored()).imports[0].commit).toBe(pin)
  })

  it('an import migrated without a commit is left as it is: nothing rewritten', async () => {
    await mkdir(join(workspace, '.claude/skills/old'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/old/SKILL.md'), `${MANAGED_MARKER}\nEDITED\n`)
    await writeFile(
      join(data, 'instruction-catalogues.json'),
      JSON.stringify({
        schema: 2,
        catalogues: [{ id: 'catalogue-test', repo, ref: 'main', autoUpdate: false }],
        imports: [
          {
            catalogue: 'catalogue-test', name: 'revue-03', kind: 'skill', commit: '', importedAt: '', form: '',
            mark: 'requested', description: '', programs: [], upstream: 'present',
            lock: [
              { file: '.claude/skills/old/SKILL.md', member: 'old', kind: 'skill', originPath: 'x', landedAt: '.claude/skills/old', sha256: 'deadbeef', rewritten: false },
              { file: '.claude/skills/old/missing.md', member: 'old', kind: 'skill', originPath: 'y', landedAt: '.claude/skills/old', sha256: 'deadbeef', rewritten: false },
            ],
          },
        ],
        candidates: {},
      }),
    )
    await boot()
    expect(await readFile(join(workspace, '.claude/skills/old/SKILL.md'), 'utf8')).toBe(`${MANAGED_MARKER}\nEDITED\n`)
    expect(await exists(join(workspace, '.claude/skills/old/missing.md'))).toBe(false)
    expect((await api('GET', '/api/library')).json.imports[0].state).toBe('pin-unknown')
  })

  it('a managed file cannot be saved through PUT /api/instructions (409)', async () => {
    await boot()
    await declare()
    await api('PUT', PLUGIN)
    const put = await api('PUT', '/api/instructions/.claude/agents/relecteur.md', { markdown: 'x' })
    expect(put.status).toBe(409)
    expect(await readFile(join(workspace, '.claude/agents/relecteur.md'), 'utf8')).toContain(MANAGED_MARKER)
  })
})

describe('on codex-cli', () => {
  it('lands the skills in .agents/skills and renders the agent without landing, « codex-incompatible »', async () => {
    driverId = 'codex-cli'
    await boot()
    await declare()
    const listed = await api('GET', '/api/library/catalogues/catalogue-test/components')
    const plugin = listed.json.components.find((c: any) => c.name === 'revue-code')
    const agent = plugin.members.find((m: any) => m.kind === 'agent')
    expect(agent.landing).toEqual({ reason: 'codex-incompatible' })

    const put = await api('PUT', PLUGIN)
    expect(put.status).toBe(201)
    expect((await readdir(join(workspace, '.agents/skills'))).filter((d) => d.startsWith('revue-'))).toHaveLength(20)
    expect(await exists(join(workspace, '.claude/skills/revue-03'))).toBe(false)
    expect(await exists(join(workspace, '.claude/agents/relecteur.md'))).toBe(false)
    expect(await exists(join(workspace, '.codex/agents'))).toBe(false)
    const detail = await api('GET', PLUGIN)
    expect(JSON.stringify(detail.json.notLanded)).toContain('codex-incompatible')
  })
})

describe('the agent’s tools', () => {
  it('import then remove revue-code, by the same service, and refuse what the routes refuse', async () => {
    const store = new LibraryStore({ dataDir: data, workspaceRoot: workspace })
    const library = new LibraryService({
      store,
      workspaceRoot: workspace,
      dataDir: data,
      engine: () => ({
        id: 'claude-code',
        skillsPath: '.claude/skills',
        zones: [
          { path: 'CLAUDE.md', kind: 'instruction' },
          { path: '.claude/agents', kind: 'agent', entry: '<name>.md' },
          { path: '.claude/skills', kind: 'skill', entry: '<name>/SKILL.md' },
        ],
      }),
    })
    const service = new ShellToolsService({ dataDir: data, conversations: new ConversationStore(data), library })
    try {
      expect(service.specs().map((s) => s.name)).toEqual(
        expect.arrayContaining([
          'library_catalogues', 'library_components', 'library_import', 'library_remove',
          'library_catalogue_add', 'library_catalogue_remove', 'library_catalogue_set',
        ]),
      )
      const ctx = { userId: 'chloe', conversationId: 'c' }
      const call = (name: string, args: Record<string, string>) => service.dispatch(ctx, name, args)
      const ok = async (name: string, args: Record<string, string>) => {
        const out = await call(name, args)
        if (!out.ok) throw new Error(out.error)
        return out.text === '' ? undefined : out.text
      }

      await ok('library_catalogue_add', { repo, ref: 'main', token: 'T0P-SECRET' })
      const cats = (await ok('library_catalogues', {}))!
      expect(cats).toContain('catalogue-test-repo'.replace('catalogue-test-', 'catalogue-'))
      expect(cats).not.toContain('T0P-SECRET')
      const id = JSON.parse(cats).catalogues[0].id as string

      expect(JSON.parse((await ok('library_components', { catalogue: id }))!).components.map((c: any) => c.name)).toContain('revue-code')
      await ok('library_import', { catalogue: id, kind: 'plugin', name: 'revue-code' })
      expect((await readdir(join(workspace, '.claude/skills'))).filter((d) => d.startsWith('revue-'))).toHaveLength(20)
      expect(await call('library_import', { catalogue: id, kind: 'plugin', name: 'revue-code' })).toMatchObject({
        ok: false, error: expect.stringContaining('already-imported'),
      })
      expect(await call('library_catalogue_remove', { id })).toMatchObject({ ok: false, error: expect.stringContaining('in-use') })
      await ok('library_catalogue_set', { id, autoUpdate: 'true' })
      expect(JSON.parse((await ok('library_catalogues', {}))!).catalogues[0].autoUpdate).toBe(true)
      expect(await call('library_catalogue_set', { id, autoUpdate: 'maybe' })).toMatchObject({ ok: false })

      await ok('library_remove', { catalogue: id, kind: 'plugin', name: 'revue-code' })
      expect((await files(workspace)).filter((f) => f.includes('revue') || f.includes('relecteur'))).toEqual([])
      await ok('library_catalogue_remove', { id })
    } finally {
      await service.close()
    }
  })
})

async function rmFile(path: string): Promise<void> {
  const { rm } = await import('node:fs/promises')
  await rm(path)
}
