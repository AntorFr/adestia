/**
 * Applying an update (AD-maj-3, -4, -6, -7): the exit criterion of the task « appliquer »,
 * by the routes, on a real instance over HTTP, on the catalogue `maj` (support/maj-catalogue.ts).
 * Expected values are written out from the criterion, not read back from the code.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ConversationStore } from '../src/conversations.js'
import { LibraryService } from '../src/library-service.js'
import { LibraryStore } from '../src/library-store.js'
import { ShellToolsService } from '../src/shell-tools.js'
import { type StartedInstance, start } from '../src/start.js'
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

async function boot(): Promise<void> {
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: claude-code\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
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
const importOf = async (name: string): Promise<any> => (await storeFile()).imports.find((entry: any) => entry.name === name)
const sha = (bytes: Buffer | string): string => createHash('sha256').update(bytes).digest('hex')
const row = (overview: any, name: string): any => overview.imports.find((entry: any) => entry.name === name)
const read = (path: string): Promise<string> => readFile(join(workspace, path), 'utf8')
const exists = (path: string): Promise<boolean> => stat(join(workspace, path)).then(() => true, () => false)
/** Every file the lock of an import names, with the bytes' hash: « octet pour octet ». */
async function snapshot(): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {}
  for (const entry of (await storeFile()).imports) {
    for (const lock of entry.lock) {
      out[`${entry.name}:${lock.file}`] = await readFile(join(workspace, lock.file)).then(sha, () => null)
    }
  }
  return out
}
async function until<T>(read: () => Promise<T | undefined>): Promise<T | undefined> {
  for (let i = 0; i < 400; i += 1) {
    const found = await read()
    if (found !== undefined) return found
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  return undefined
}

beforeEach(async () => {
  root = await tmpDir('adestia-appliquer-')
  workspace = join(root, 'workspace')
  data = join(root, 'data')
  await mkdir(workspace, { recursive: true })
  await mkdir(data, { recursive: true })
  maj = await buildMaj(join(root, 'maj-repo'))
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
}
async function waiting(commit: string): Promise<void> {
  await moveTo(maj.dir, commit)
  const checked = await api('POST', '/api/library/check')
  expect(row(checked.json, 'style').state).toBe('update')
}
const serversByName = async (): Promise<string[]> => {
  const listed = await api('GET', '/api/mcp/servers')
  const servers = Array.isArray(listed.json) ? listed.json : (listed.json.servers ?? [])
  return servers.map((server: any) => server.name).sort()
}

describe('POST …/apply on the candidate of v2', () => {
  it('lands v2: pin, formater, ancien gone, dependency by the pass, programs, lastChange, state current', async () => {
    await importStyle()
    expect(await serversByName()).toEqual(['fmt-serveur', 'lint-serveur'])
    expect(await read('.claude/skills/formater/SKILL.md')).toContain('deux espaces')
    expect(await exists('.claude/skills/ancien/SKILL.md')).toBe(true)
    expect(await exists('.claude/skills/regle-commit/SKILL.md')).toBe(false)
    await waiting(maj.v2)

    const applied = await api('POST', `${STYLE}/apply`)
    expect(applied.status).toBe(200)

    expect((await importOf('style')).commit).toBe(maj.v2)
    expect(await read('.claude/skills/formater/SKILL.md')).toContain('quatre espaces')
    expect(await read('.claude/skills/formater/SKILL.md')).not.toContain('deux espaces')
    expect(await exists('.claude/skills/ancien/SKILL.md')).toBe(false)
    expect(await exists('.claude/skills/ancien')).toBe(false)
    // conventions-git arrives by the pass, installed automatically.
    expect(await exists('.claude/skills/regle-commit/SKILL.md')).toBe(true)
    const dependency = await importOf('conventions-git')
    expect(dependency).toBeDefined()
    expect(dependency.mark).toBe('auto')

    // Programs: audit gained and off; fmt-serveur changed so withdrawn; lint-serveur unchanged and still authorised.
    const detail = (await api('GET', STYLE)).json
    const programs: any[] = detail.programs
    const byName = (name: string) => programs.find((program) => program.server === program.name && false) ?? programs.find((program) => (program.server ?? program.name) === name)
    expect(byName('audit')?.authorised).toBe(false)
    expect(byName('fmt-serveur')?.authorised).toBe(false)
    expect(byName('lint-serveur')?.authorised).toBe(true)
    expect(await serversByName()).toEqual(['lint-serveur'])
    const stored = await importOf('style')
    expect(stored.programs.map((program: any) => program.server)).toEqual(['lint-serveur'])

    expect(stored.lastChange).toMatchObject({
      commit: maj.v2,
      from: maj.v1,
      added: [],
      changed: ['formater'],
      removed: ['ancien'],
      dependenciesGained: ['conventions-git'],
      programs: { gained: ['audit'], changed: ['fmt-serveur'] },
    })
    expect((await storeFile()).candidates ?? {}).toEqual({})
    const overview = (await api('GET', '/api/library')).json
    expect(row(overview, 'style').state).toBe('current')
    expect(row(overview, 'style').candidate).toBeUndefined()
  })

  it('answers 404 when no update waits, and for an import that is not there', async () => {
    await importStyle()
    expect((await api('POST', `${STYLE}/apply`)).status).toBe(404)
    expect((await api('POST', '/api/library/components/maj/plugin/nope/apply')).status).toBe(404)
    expect((await importOf('style')).commit).toBe(maj.v1)
  })

  it('a second apply right after the first finds nothing waiting and changes nothing', async () => {
    await importStyle()
    await waiting(maj.v2)
    expect((await api('POST', `${STYLE}/apply`)).status).toBe(200)
    const files = await snapshot()
    expect((await api('POST', `${STYLE}/apply`)).status).toBe(404)
    expect(await snapshot()).toEqual(files)
  })
})

describe('an apply whose commit cannot be fetched', () => {
  it('answers 502 fetch-failed and leaves the old pin and its files byte for byte', async () => {
    await importStyle()
    await waiting(maj.v2)
    const files = await snapshot()
    const before = await storeFile()
    // The repository goes, and the clone with it: the commit cannot be had again.
    await rename(maj.dir, `${maj.dir}-gone`)
    await rm(join(data, 'catalogues', 'maj'), { recursive: true, force: true })

    const applied = await api('POST', `${STYLE}/apply`)
    expect(applied.status).toBe(502)
    expect(applied.json.error).toBe('fetch-failed')
    expect(await snapshot()).toEqual(files)
    expect((await importOf('style')).commit).toBe(maj.v1)
    expect(await read('.claude/skills/formater/SKILL.md')).toContain('deux espaces')
    expect(await exists('.claude/skills/ancien/SKILL.md')).toBe(true)
    expect(await exists('.claude/skills/regle-commit/SKILL.md')).toBe(false)
    expect((await importOf('style')).lock).toEqual(before.imports[0].lock)
    expect(await serversByName()).toEqual(['fmt-serveur', 'lint-serveur'])
  })
})

describe('a name taken by a file of the owner', () => {
  async function addNeuf(): Promise<void> {
    await mkdir(join(maj.dir, 'plugins/style/skills/neuf'), { recursive: true })
    await writeFile(join(maj.dir, 'plugins/style/skills/neuf/SKILL.md'), '---\nname: neuf\ndescription: Neuf\n---\n\nNeuf.\n')
    await git(maj.dir, 'add', '-A', '--', '.')
    await git(maj.dir, 'commit', '-q', '--no-gpg-sign', '-m', 'adds neuf')
  }
  it('409 name-taken, nothing moves, then the owner renames and the next look lets it through', async () => {
    await importStyle()
    await addNeuf()
    await mkdir(join(workspace, '.claude/skills/neuf'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/neuf/SKILL.md'), 'à moi\n')
    const checked = await api('POST', '/api/library/check')
    expect(row(checked.json, 'style').state).toBe('update')
    const files = await snapshot()
    const store = await storeFile()

    const applied = await api('POST', `${STYLE}/apply`)
    expect(applied.status).toBe(409)
    expect(applied.json.error).toBe('name-taken')
    expect(applied.json.members).toEqual([{ kind: 'skill', name: 'neuf', path: '.claude/skills/neuf' }])
    expect(await read('.claude/skills/neuf/SKILL.md')).toBe('à moi\n')
    expect(await snapshot()).toEqual(files)
    expect((await importOf('style')).commit).toBe(maj.v1)
    expect((await importOf('style')).lock).toEqual(store.imports[0].lock)
    expect(await exists('.claude/skills/ancien/SKILL.md')).toBe(true)

    await rename(join(workspace, '.claude/skills/neuf'), join(workspace, '.claude/skills/neuf-a-moi'))
    const again = await api('POST', '/api/library/check')
    expect(row(again.json, 'style').candidate.conflicts).toEqual([])
    expect((await api('POST', `${STYLE}/apply`)).status).toBe(200)
    expect(await read('.claude/skills/neuf/SKILL.md')).toContain('Neuf.')
  })

  it('the name taken AFTER the look is caught at the gesture, the disk read again', async () => {
    await importStyle()
    await addNeuf()
    const checked = await api('POST', '/api/library/check')
    expect(row(checked.json, 'style').candidate.conflicts).toEqual([])
    await mkdir(join(workspace, '.claude/skills/neuf'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/neuf/SKILL.md'), 'arrivé depuis\n')
    const files = await snapshot()
    const applied = await api('POST', `${STYLE}/apply`)
    expect(applied.status).toBe(409)
    expect(applied.json.error).toBe('name-taken')
    expect(await read('.claude/skills/neuf/SKILL.md')).toBe('arrivé depuis\n')
    expect(await snapshot()).toEqual(files)
    expect((await importOf('style')).commit).toBe(maj.v1)
  })

  it('the name settled AFTER the look lets the apply through', async () => {
    await importStyle()
    await addNeuf()
    await mkdir(join(workspace, '.claude/skills/neuf'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/neuf/SKILL.md'), 'à moi\n')
    await api('POST', '/api/library/check')
    await rm(join(workspace, '.claude/skills/neuf'), { recursive: true })
    expect((await api('POST', `${STYLE}/apply`)).status).toBe(200)
    expect((await importOf('style')).commit).not.toBe(maj.v1)
  })
})

describe('a shared member', () => {
  it('outils imported and the ref at v3: apply of style is 409 shared-member and nommer keeps its bytes for both', async () => {
    await importStyle()
    expect((await api('PUT', OUTILS)).status).toBe(201)
    const nommer = await read('.claude/skills/nommer/SKILL.md')
    await waiting(maj.v3)
    const files = await snapshot()

    const applied = await api('POST', `${STYLE}/apply`)
    expect(applied.status).toBe(409)
    expect(applied.json.error).toBe('shared-member')
    expect(applied.json.member).toEqual({ kind: 'skill', name: 'nommer' })
    expect(applied.json.holder).toBe('outils')
    expect(await read('.claude/skills/nommer/SKILL.md')).toBe(nommer)
    expect(await snapshot()).toEqual(files)
    expect((await importOf('style')).commit).toBe(maj.v1)
    expect((await importOf('outils')).commit).toBe(maj.v1)
    // The other members of v3 did not land either: all or nothing.
    expect(await read('.claude/skills/formater/SKILL.md')).toContain('deux espaces')
    expect(await exists('.claude/skills/ancien/SKILL.md')).toBe(true)
  })
})

describe('autoUpdate', () => {
  async function auto(on: boolean): Promise<void> {
    expect((await api('PATCH', '/api/instruction-catalogues/maj', { autoUpdate: on })).status).toBeLessThan(300)
  }
  it('the look applies by itself: Mis à jour until PUT …/seen, then À jour; of=last gives what it changed', async () => {
    await importStyle()
    await auto(true)
    await moveTo(maj.dir, maj.v2)
    const checked = await api('POST', '/api/library/check')
    expect(checked.status).toBe(200)

    const style = await until(async () => {
      const seen = row((await api('GET', '/api/library')).json, 'style')
      return seen.state === 'updated' ? seen : undefined
    })
    expect(style?.state).toBe('updated')
    expect((await importOf('style')).commit).toBe(maj.v2)
    expect(await exists('.claude/skills/ancien/SKILL.md')).toBe(false)
    expect(await read('.claude/skills/formater/SKILL.md')).toContain('quatre espaces')
    expect((await storeFile()).candidates ?? {}).toEqual({})

    const last = await api('GET', `${STYLE}/update?of=last`)
    expect(last.status).toBe(200)
    expect(last.json.lastChange.commit).toBe(maj.v2)
    const byPath = (path: string) => last.json.files.find((file: any) => file.path === path)
    expect(byPath('.claude/skills/formater/SKILL.md').change).toBe('changed')
    expect(byPath('.claude/skills/formater/SKILL.md').diff).toContain('-Formater avec deux espaces.')
    expect(byPath('.claude/skills/formater/SKILL.md').diff).toContain('+Formater avec quatre espaces.')
    expect(byPath('.claude/skills/ancien/SKILL.md').change).toBe('removed')

    // Reading the difference does not mark it seen.
    expect(row((await api('GET', '/api/library')).json, 'style').state).toBe('updated')
    const seen = await api('PUT', `${STYLE}/seen`)
    expect(seen.status).toBe(200)
    expect(row((await api('GET', '/api/library')).json, 'style').state).toBe('current')
  })

  it('a manual apply reads À jour at once, seenAt written', async () => {
    await importStyle()
    await waiting(maj.v2)
    await api('POST', `${STYLE}/apply`)
    expect((await importOf('style')).seenAt).toEqual(expect.any(String))
    expect(row((await api('GET', '/api/library')).json, 'style').state).toBe('current')
  })

  it('with a name taken the update waits (Mise à jour disponible), and goes through at the look after the rename', async () => {
    await importStyle()
    await auto(true)
    await mkdir(join(maj.dir, 'plugins/style/skills/neuf'), { recursive: true })
    await writeFile(join(maj.dir, 'plugins/style/skills/neuf/SKILL.md'), '---\nname: neuf\ndescription: Neuf\n---\n\nNeuf.\n')
    await git(maj.dir, 'add', '-A', '--', '.')
    await git(maj.dir, 'commit', '-q', '--no-gpg-sign', '-m', 'adds neuf')
    await mkdir(join(workspace, '.claude/skills/neuf'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/neuf/SKILL.md'), 'à moi\n')

    const checked = await api('POST', '/api/library/check')
    expect(row(checked.json, 'style').state).toBe('update')
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect((await importOf('style')).commit).toBe(maj.v1)
    expect(await read('.claude/skills/neuf/SKILL.md')).toBe('à moi\n')
    expect(row((await api('GET', '/api/library')).json, 'style').state).toBe('update')

    await rename(join(workspace, '.claude/skills/neuf'), join(workspace, '.claude/skills/neuf-a-moi'))
    await api('POST', '/api/library/check')
    const done = await until(async () => {
      const seen = row((await api('GET', '/api/library')).json, 'style')
      return seen.state === 'updated' ? seen : undefined
    })
    expect(done?.state).toBe('updated')
    expect(await read('.claude/skills/neuf/SKILL.md')).toContain('Neuf.')
    expect(await read('.claude/skills/neuf-a-moi/SKILL.md')).toBe('à moi\n')
  })

  it('a shared-member conflict also waits under autoUpdate', async () => {
    await importStyle()
    expect((await api('PUT', OUTILS)).status).toBe(201)
    await auto(true)
    await moveTo(maj.dir, maj.v3)
    const checked = await api('POST', '/api/library/check')
    expect(row(checked.json, 'style').state).toBe('update')
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect((await importOf('style')).commit).toBe(maj.v1)
  })

  it('without autoUpdate the look installs nothing', async () => {
    await importStyle()
    await moveTo(maj.dir, maj.v2)
    await api('POST', '/api/library/check')
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect((await importOf('style')).commit).toBe(maj.v1)
    expect((await importOf('style')).lastChange).toBeUndefined()
  })
})

describe('PUT …/seen', () => {
  it('404 for an import that is not there', async () => {
    expect((await api('PUT', '/api/library/components/maj/plugin/nope/seen')).status).toBe(404)
  })
})

describe('GET …/update', () => {
  it('gives the difference of formater, per file, unified; ancien removed; the files on disk untouched', async () => {
    await importStyle()
    await waiting(maj.v2)
    const files = await snapshot()
    const got = await api('GET', `${STYLE}/update`)
    expect(got.status).toBe(200)
    expect(got.json.candidate.commit).toBe(maj.v2)
    const formater = got.json.files.find((file: any) => file.path === '.claude/skills/formater/SKILL.md')
    expect(formater.change).toBe('changed')
    expect(formater.diff).toContain('--- a/.claude/skills/formater/SKILL.md')
    expect(formater.diff).toContain('+++ b/.claude/skills/formater/SKILL.md')
    expect(formater.diff).toContain('-Formater avec deux espaces.')
    expect(formater.diff).toContain('+Formater avec quatre espaces.')
    expect(formater.diff).toMatch(/@@ -\d+,\d+ \+\d+,\d+ @@/)
    expect(formater.member).toEqual({ kind: 'skill', name: 'formater' })
    const ancien = got.json.files.find((file: any) => file.path === '.claude/skills/ancien/SKILL.md')
    expect(ancien.change).toBe('removed')
    // Nothing else changed: the unchanged nommer is not listed.
    expect(got.json.files.some((file: any) => file.path.includes('nommer'))).toBe(false)
    expect(await snapshot()).toEqual(files)
    expect((await importOf('style')).commit).toBe(maj.v1)
  })

  it('404 when nothing waits; of=last is 404 before any update, 400 for another value', async () => {
    await importStyle()
    expect((await api('GET', `${STYLE}/update`)).status).toBe(404)
    expect((await api('GET', `${STYLE}/update?of=last`)).status).toBe(404)
    expect((await api('GET', `${STYLE}/update?of=first`)).status).toBe(400)
    expect((await api('GET', '/api/library/components/maj/plugin/nope/update')).status).toBe(404)
  })

  it('of=last after a manual apply gives what that apply changed', async () => {
    await importStyle()
    await waiting(maj.v2)
    await api('POST', `${STYLE}/apply`)
    const last = await api('GET', `${STYLE}/update?of=last`)
    expect(last.status).toBe(200)
    expect(last.json.files.find((file: any) => file.path === '.claude/skills/formater/SKILL.md').diff).toContain('+Formater avec quatre espaces.')
    expect((await api('GET', `${STYLE}/update`)).status).toBe(404)
  })

  it('a binary file reads binary with no diff, and a long text is cut at 2 000 lines', async () => {
    await importStyle()
    const dir = join(maj.dir, 'plugins/style/skills/formater')
    await writeFile(join(dir, 'icone.bin'), Buffer.from([0, 1, 2, 3, 255]))
    const long = Array.from({ length: 5000 }, (_, index) => `ligne ${index}`).join('\n')
    await writeFile(join(dir, 'SKILL.md'), `---\nname: formater\ndescription: La skill formater\n---\n\n${long}\n`)
    await git(maj.dir, 'add', '-A', '--', '.')
    await git(maj.dir, 'commit', '-q', '--no-gpg-sign', '-m', 'binary and long')
    await api('POST', '/api/library/check')
    const got = await api('GET', `${STYLE}/update`)
    expect(got.status).toBe(200)
    const binary = got.json.files.find((file: any) => file.path.endsWith('icone.bin'))
    expect(binary).toMatchObject({ change: 'added', binary: true })
    expect(binary.diff).toBeUndefined()
    const text = got.json.files.find((file: any) => file.path === '.claude/skills/formater/SKILL.md')
    const lines = text.diff.split('\n')
    expect(lines).toHaveLength(2001)
    expect(lines[2000]).toMatch(/^… et \d+ lignes de plus$/)
  })
})

describe('the tools library_update and library_apply', () => {
  it('under the posture open, read the same update and apply it', async () => {
    await importStyle()
    await waiting(maj.v2)
    const route = (await api('GET', `${STYLE}/update`)).json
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
    })
    const service = new ShellToolsService({
      dataDir: data,
      conversations: new ConversationStore(data),
      library,
    })
    const caller = { userId: 'chloe', conversationId: 'c' }
    try {
      const names = service.specs().map((spec) => spec.name)
      expect(names).toContain('library_update')
      expect(names).toContain('library_apply')
      const read = await service.dispatch(caller, 'library_update', { catalogue: 'maj', kind: 'plugin', name: 'style' })
      expect(read.ok).toBe(true)
      expect(JSON.parse(read.ok ? read.text : '{}')).toEqual(route)
      const bad = await service.dispatch(caller, 'library_update', { catalogue: 'maj', kind: 'plugin', name: 'style', of: 'x' })
      expect(bad.ok).toBe(false)
      const applied = await service.dispatch(caller, 'library_apply', { catalogue: 'maj', kind: 'plugin', name: 'style' })
      expect(applied.ok).toBe(true)
      expect((await importOf('style')).commit).toBe(maj.v2)
      expect(await exists('.claude/skills/ancien/SKILL.md')).toBe(false)
      const none = await service.dispatch(caller, 'library_apply', { catalogue: 'maj', kind: 'plugin', name: 'style' })
      expect(none.ok).toBe(false)
    } finally {
      await service.close()
    }
  })
})
