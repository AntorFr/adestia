/**
 * The look (AD-maj-1, -2, -5, -7): the exit criterion of the task « regard »,
 * by the routes, on a real instance over HTTP. The catalogue is `maj`, built by
 * the test in three commits (support/maj-catalogue.ts). Expected values are
 * written out; time is a clock the test moves by hand.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ConversationStore } from '../src/conversations.js'
import { LibraryService } from '../src/library-service.js'
import { LibraryStore } from '../src/library-store.js'
import { ShellToolsService } from '../src/shell-tools.js'
import { type StartedInstance, start } from '../src/start.js'
import type { WatchClock } from '../src/library-watch.js'
import { buildMaj, type MajCatalogue, moveTo } from './support/maj-catalogue.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const STYLE = '/api/library/components/maj/plugin/style'
const OUTILS = '/api/library/components/maj/plugin/outils'

let root: string
let workspace: string
let data: string
let maj: MajCatalogue
let instance: StartedInstance | undefined

/** A clock the test moves: timers fire when `advance` passes them, `now` counts its own reads. */
class HandClock implements WatchClock {
  at = Date.parse('2026-12-01T08:00:00Z')
  reads = 0
  timers: { due: number; run: () => void; live: boolean }[] = []
  now(): number {
    this.reads += 1
    return this.at
  }
  setTimer(run: () => void, ms: number): { cancel(): void } {
    const timer = { due: this.at + ms, run, live: true }
    this.timers.push(timer)
    return { cancel: () => { timer.live = false } }
  }
  get pending(): number[] {
    return this.timers.filter((t) => t.live).map((t) => t.due - this.at)
  }
  advance(ms: number): void {
    this.at += ms
    for (const timer of this.timers.filter((t) => t.live && t.due <= this.at)) {
      timer.live = false
      timer.run()
    }
  }
}
let clock: HandClock

async function boot(): Promise<void> {
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: claude-code\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined, libraryClock: clock })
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
const storeFile = async (): Promise<any> => JSON.parse(await readFile(join(data, 'instruction-catalogues.json'), 'utf8'))
const lockHashes = async (): Promise<string[]> => {
  const file = await storeFile()
  return (file.imports as any[]).flatMap((entry) => entry.lock.map((l: any) => `${entry.name}:${l.file}:${l.sha256}`)).sort()
}
const sha = (bytes: Buffer | string): string => createHash('sha256').update(bytes).digest('hex')
const row = (overview: any, name: string): any => overview.imports.find((entry: any) => entry.name === name)

beforeEach(async () => {
  root = await tmpDir('adestia-regard-')
  workspace = join(root, 'workspace')
  data = join(root, 'data')
  await mkdir(workspace, { recursive: true })
  await mkdir(data, { recursive: true })
  maj = await buildMaj(join(root, 'maj-repo'))
  clock = new HandClock()
  await boot()
  const created = await api('POST', '/api/instruction-catalogues', { repo: maj.dir, ref: 'main', id: 'maj' })
  expect(created.status).toBe(201)
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

async function importStyle(): Promise<void> {
  const put = await api('PUT', STYLE, { programs: ['lint-serveur', 'fmt-serveur'] })
  expect(put.status).toBe(201)
  expect(put.json.import.commit).toBe(maj.v1)
}

describe('a catalogue ref that advanced', () => {
  it('a restart changes no file; check gives style one candidate, with exactly what v2 changes', async () => {
    await importStyle()
    const locks = await lockHashes()
    await moveTo(maj.dir, maj.v2)
    await reboot()
    expect(await lockHashes()).toEqual(locks)

    const checked = await api('POST', '/api/library/check')
    expect(checked.status).toBe(200)
    expect(await lockHashes()).toEqual(locks)
    const style = row(checked.json, 'style')
    expect(style.state).toBe('update')
    expect(style.commit).toBe(maj.v1)
    expect(style.candidate).toMatchObject({
      commit: maj.v2,
      added: [],
      changed: ['formater'],
      removed: ['ancien'],
      dependencies: { arrive: ['conventions-git'], leave: [] },
      programs: { gained: ['audit'], changed: ['fmt-serveur'] },
      conflicts: [],
    })
    expect(style.candidate.programs.changed).not.toContain('lint-serveur')
    expect(typeof checked.json.checkedAt).toBe('string')
    expect(checked.json.unreachable).toEqual([])
    // GET agrees with what the check answered.
    expect(row((await api('GET', '/api/library')).json, 'style').candidate.commit).toBe(maj.v2)
  })

  it('the per-import check answers the same candidate; an unknown import is 404', async () => {
    await importStyle()
    await moveTo(maj.dir, maj.v2)
    const one = await api('POST', `${STYLE}/check`)
    expect(one.status).toBe(200)
    expect(row(one.json, 'style').candidate.changed).toEqual(['formater'])
    expect((await api('POST', '/api/library/components/maj/plugin/nope/check')).status).toBe(404)
    expect((await api('POST', '/api/library/components/inconnu/plugin/style/check')).status).toBe(404)
  })

  it('a ref that moves without touching style leaves no candidate, the state current', async () => {
    await importStyle()
    await writeFile(join(maj.dir, 'plugins/conventions-git/skills/regle-commit/SKILL.md'),
      '---\nname: regle-commit\ndescription: La skill regle-commit\n---\n\nAutre texte.\n')
    await git(maj.dir, 'add', '-A', '--', '.')
    await git(maj.dir, 'commit', '-q', '--no-gpg-sign', '-m', 'unrelated')
    const checked = await api('POST', '/api/library/check')
    expect(row(checked.json, 'style').state).toBe('current')
    expect(row(checked.json, 'style').candidate).toBeUndefined()
    expect((await storeFile()).candidates ?? {}).toEqual({})
  })

  it('a candidate goes when the ref goes back to what is landed', async () => {
    await importStyle()
    await moveTo(maj.dir, maj.v2)
    await api('POST', '/api/library/check')
    await moveTo(maj.dir, maj.v1)
    const again = await api('POST', '/api/library/check')
    expect(row(again.json, 'style').state).toBe('current')
    expect((await storeFile()).candidates ?? {}).toEqual({})
  })

  it('v3 only changes nommer: nothing else is reported', async () => {
    await importStyle()
    await moveTo(maj.dir, maj.v3)
    const style = row((await api('POST', '/api/library/check')).json, 'style')
    expect(style.candidate.changed).toEqual(['formater', 'nommer'])
    expect(style.candidate.removed).toEqual(['ancien'])
  })
})

describe('a shared member', () => {
  it('outils imported, ref at v3: style\'s candidate carries shared-member nommer held by outils', async () => {
    await importStyle()
    expect((await api('PUT', OUTILS)).status).toBe(201)
    await moveTo(maj.dir, maj.v3)
    const style = row((await api('POST', '/api/library/check')).json, 'style')
    expect(style.candidate.conflicts).toContainEqual({
      reason: 'shared-member', member: 'nommer', kind: 'skill', holder: 'outils', holderRef: 'maj/plugin/outils',
    })
  })
})

describe('a file of the owner', () => {
  it('named like a member the update adds puts name-taken in conflicts', async () => {
    // v1 without ancien's twin: make the head ADD a member by starting from an import of v1 and
    // adding a new skill upstream whose landing path the owner already holds.
    await importStyle()
    await mkdir(join(maj.dir, 'plugins/style/skills/neuf'), { recursive: true })
    await writeFile(join(maj.dir, 'plugins/style/skills/neuf/SKILL.md'), '---\nname: neuf\ndescription: Neuf\n---\n\nNeuf.\n')
    await git(maj.dir, 'add', '-A', '--', '.')
    await git(maj.dir, 'commit', '-q', '--no-gpg-sign', '-m', 'adds neuf')
    await mkdir(join(workspace, '.claude/skills/neuf'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/neuf/SKILL.md'), 'à moi\n')
    const style = row((await api('POST', '/api/library/check')).json, 'style')
    expect(style.state).toBe('update')
    expect(style.candidate.added).toEqual(['neuf'])
    expect(style.candidate.conflicts).toEqual([
      { reason: 'name-taken', member: 'neuf', kind: 'skill', path: '.claude/skills/neuf' },
    ])
    expect(await readFile(join(workspace, '.claude/skills/neuf/SKILL.md'), 'utf8')).toBe('à moi\n')
  })
})

describe('a component gone from the head', () => {
  it('is upstream missing, state missing, its files intact', async () => {
    await importStyle()
    expect((await api('PUT', OUTILS)).status).toBe(201)
    const before = await readFile(join(workspace, '.claude/skills/nommer/SKILL.md')).catch(() => undefined)
    const hashes = await lockHashes()
    await rm(join(maj.dir, 'plugins/outils'), { recursive: true })
    const market = JSON.parse(await readFile(join(maj.dir, '.claude-plugin/marketplace.json'), 'utf8'))
    market.plugins = market.plugins.filter((p: any) => p.name !== 'outils')
    await writeFile(join(maj.dir, '.claude-plugin/marketplace.json'), JSON.stringify(market))
    await git(maj.dir, 'add', '-A', '--', '.')
    await git(maj.dir, 'commit', '-q', '--no-gpg-sign', '-m', 'drop outils')
    const checked = await api('POST', '/api/library/check')
    const outils = row(checked.json, 'outils')
    expect(outils.state).toBe('missing')
    expect(outils.upstream).toBe('missing')
    expect(outils.candidate).toBeUndefined()
    expect(await lockHashes()).toEqual(hashes)
    if (before) expect(sha(await readFile(join(workspace, '.claude/skills/nommer/SKILL.md')))).toBe(sha(before))
    expect(row(checked.json, 'style').state).toBe('current')
  })
})

describe('an import without a pin', () => {
  async function unpin(): Promise<void> {
    const file = await storeFile()
    for (const entry of file.imports) entry.commit = ''
    await writeFile(join(data, 'instruction-catalogues.json'), JSON.stringify(file))
    await reboot()
  }
  it('whose files equal the head is pinned at the head, no candidate', async () => {
    await importStyle()
    await unpin()
    expect(row((await api('GET', '/api/library')).json, 'style').state).toBe('pin-unknown')
    const checked = await api('POST', '/api/library/check')
    expect(row(checked.json, 'style').state).toBe('current')
    expect((await storeFile()).imports[0].commit).toBe(maj.v1)
    expect((await storeFile()).candidates ?? {}).toEqual({})
  })
  it('whose files differ from the head has a candidate and stays without a pin', async () => {
    await importStyle()
    await unpin()
    await moveTo(maj.dir, maj.v2)
    const style = row((await api('POST', '/api/library/check')).json, 'style')
    expect(style.state).toBe('update')
    expect(style.candidate.changed).toEqual(['formater'])
    expect((await storeFile()).imports[0].commit).toBe('')
  })
})

describe('an unreachable catalogue', () => {
  it('keeps its imports as they are, is counted, and checkedAt does not move', async () => {
    await importStyle()
    await api('POST', '/api/library/check')
    const first = (await api('GET', '/api/library')).json.checkedAt
    expect(typeof first).toBe('string')
    await moveTo(maj.dir, maj.v2)
    await rename(maj.dir, `${maj.dir}-gone`)
    clock.advance(3_600_000)
    const checked = await api('POST', '/api/library/check')
    expect(checked.status).toBe(200)
    expect(checked.json.unreachable).toEqual([{ catalogue: 'maj', reason: expect.any(String) }])
    expect((await api('GET', '/api/library')).json.unreachable).toBe(1)
    expect(checked.json.checkedAt).toBe(first)
    expect(row(checked.json, 'style').state).toBe('current')
    expect(row(checked.json, 'style').candidate).toBeUndefined()
    expect((await api('GET', '/api/library')).json.checkedAt).toBe(first)
  })
})

describe('an unreachable catalogue that comes back', () => {
  it('is looked at again: the candidate appears and checkedAt moves to the new answer', async () => {
    await importStyle()
    await api('POST', '/api/library/check')
    await moveTo(maj.dir, maj.v2)
    await rename(maj.dir, `${maj.dir}-gone`)
    clock.advance(3_600_000)
    const down = await api('POST', '/api/library/check')
    expect(down.json.unreachable).toHaveLength(1)
    expect(row(down.json, 'style').candidate).toBeUndefined()
    await rename(`${maj.dir}-gone`, maj.dir)
    const up = await api('POST', '/api/library/check')
    expect(up.json.unreachable ?? []).toEqual([])
    expect(row(up.json, 'style').state).toBe('update')
    expect(row(up.json, 'style').candidate.commit).toBe(maj.v2)
    expect(up.json.checkedAt).toBe('2026-12-01T09:00:00.000Z')
  })
})

describe('time', () => {
  it('the instance has one look, on the clock the test gave: a check is stamped by it and GET shows the timer\'s look', async () => {
    await importStyle()
    await moveTo(maj.dir, maj.v2)
    const checked = await api('POST', '/api/library/check')
    expect(checked.json.checkedAt).toBe('2026-12-01T08:00:00.000Z')
    expect(row(checked.json, 'style').candidate.checkedAt).toBe('2026-12-01T08:00:00.000Z')
    clock.advance(clock.pending[0]!)
    for (let i = 0; i < 400; i++) {
      if ((await api('GET', '/api/library')).json.checkedAt === '2026-12-01T08:00:05.000Z') return
      await new Promise((r) => setTimeout(r, 25))
    }
    expect((await api('GET', '/api/library')).json.checkedAt).toBe('2026-12-01T08:00:05.000Z')
  })

  it('the first look comes after boot, then every 24 h, with no real wait', async () => {
    await importStyle()
    await moveTo(maj.dir, maj.v2)
    const waiting = clock.pending
    expect(waiting).toHaveLength(1)
    expect(waiting[0]).toBeLessThanOrEqual(60_000)
    expect((await api('GET', '/api/library')).json.checkedAt).toBeNull()
    const until = async (): Promise<any> => {
      for (let i = 0; i < 400; i++) {
        const seen = row((await api('GET', '/api/library')).json, 'style')
        if (seen.candidate) return seen
        await new Promise((r) => setTimeout(r, 25))
      }
      return undefined
    }
    clock.advance(waiting[0]!)
    expect((await until())?.candidate.commit).toBe(maj.v2)

    // The next one is 24 h on: v3 arrives only then.
    await moveTo(maj.dir, maj.v3)
    const next = clock.pending
    expect(next).toHaveLength(1)
    expect(next[0]).toBe(24 * 3_600_000)
    clock.advance(24 * 3_600_000 - 1)
    await new Promise((r) => setTimeout(r, 200))
    expect(row((await api('GET', '/api/library')).json, 'style').candidate.commit).toBe(maj.v2)
    clock.advance(1)
    for (let i = 0; i < 400; i++) {
      if (row((await api('GET', '/api/library')).json, 'style').candidate.commit === maj.v3) break
      await new Promise((r) => setTimeout(r, 25))
    }
    const done = row((await api('GET', '/api/library')).json, 'style')
    expect(done.candidate.commit).toBe(maj.v3)
    expect(done.candidate.checkedAt).toBe('2026-12-02T08:00:05.000Z')
  })

  it('two simultaneous checks are one look', async () => {
    await importStyle()
    await moveTo(maj.dir, maj.v2)
    const before = clock.reads
    const [a, b] = await Promise.all([api('POST', '/api/library/check'), api('POST', '/api/library/check')])
    expect(a.status).toBe(200)
    expect(b.status).toBe(200)
    expect(clock.reads - before).toBe(1)
    expect(row(b.json, 'style').candidate.commit).toBe(maj.v2)
  })
})

describe('the tool library_check', () => {
  it('answers the same candidate as the route', async () => {
    await importStyle()
    await moveTo(maj.dir, maj.v2)
    const route = row((await api('POST', '/api/library/check')).json, 'style').candidate
    const library = new LibraryService({
      store: new LibraryStore({ dataDir: data, workspaceRoot: workspace }),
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
      clock: new HandClock(),
    })
    const service = new ShellToolsService({ dataDir: data, conversations: new ConversationStore(data), library })
    try {
      expect(service.specs().map((s) => s.name)).toContain('library_check')
      const out = await service.dispatch({ userId: 'chloe', conversationId: 'c' }, 'library_check', {})
      expect(out.ok).toBe(true)
      const tool = row(JSON.parse(out.ok ? out.text : '{}'), 'style')
      expect(tool.state).toBe('update')
      expect({ ...tool.candidate, checkedAt: '' }).toEqual({ ...route, checkedAt: '' })
      const partial = await service.dispatch({ userId: 'chloe', conversationId: 'c' }, 'library_check', { catalogue: 'maj' })
      expect(partial.ok).toBe(false)
    } finally {
      await service.close()
    }
  })
})
