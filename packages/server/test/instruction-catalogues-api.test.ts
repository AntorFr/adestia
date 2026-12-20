/**
 * The catalogue routes that survive the library store (AD-55): declare, list,
 * delete. Expected values are written by hand from the design
 * (docs/systemes/instance/bibliotheque-donnees.md), not read back from the routes. The routes for items and
 * the refresh are gone and answer 404.
 */

import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import Fastify, { type FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { LibraryStore } from '../src/library-store.js'
import { registerInstructionCatalogues } from '../src/routes/instruction-catalogues.js'
import { registerInstructions } from '../src/routes/instructions.js'
import { MANAGED_MARKER } from '../src/skills.js'
import { ScriptedDriver } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const exists = (path: string) => stat(path).then(() => true, () => false)

let workspace: string
let dataDir: string
let store: LibraryStore
let app: FastifyInstance

beforeEach(async () => {
  workspace = await tmpDir('adestia-cat-api-ws-')
  dataDir = await tmpDir('adestia-cat-api-data-')
  store = new LibraryStore({ dataDir, workspaceRoot: workspace })
  const driver = new ScriptedDriver([], {
    instructionPaths: [
      { path: 'CLAUDE.md', kind: 'instruction' },
      { path: '.claude/skills', kind: 'skill', entry: '<name>/SKILL.md' },
    ],
  })
  app = Fastify()
  registerInstructions(app, { driver, workspaceRoot: workspace, catalogues: store })
  registerInstructionCatalogues(app, { workspaceRoot: workspace, store })
  await app.ready()
})

afterEach(async () => {
  await app.close()
  await cleanTmp()
})

const post = (payload: unknown) => app.inject({ method: 'POST', url: '/api/instruction-catalogues', payload: payload as object })

describe('declaring a catalogue', () => {
  it('answers 201 with the catalogue as the browser sees it: autoUpdate false, the token reported and never returned', async () => {
    const created = await post({ repo: 'https://example.org/core', ref: 'main', id: 'core', token: 'sekret' })
    expect(created.statusCode).toBe(201)
    expect(created.json()).toEqual({
      id: 'core',
      repo: 'https://example.org/core',
      ref: 'main',
      hasToken: true,
      autoUpdate: false,
    })
    expect(created.body).not.toContain('sekret')
    const list = await app.inject({ method: 'GET', url: '/api/instruction-catalogues' })
    expect(list.body).not.toContain('sekret')
    expect(list.json().catalogues).toHaveLength(1)
  })

  it('writes schema 2 on disk, 0600, with the token kept there', async () => {
    await post({ repo: 'https://example.org/core', ref: 'main', id: 'core', token: 'sekret' })
    const path = join(dataDir, 'instruction-catalogues.json')
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({
      schema: 2,
      catalogues: [{ id: 'core', repo: 'https://example.org/core', ref: 'main', token: 'sekret', autoUpdate: false }],
      imports: [],
      candidates: {},
    })
    expect((await stat(path)).mode & 0o777).toBe(0o600)
  })

  it('derives an id from the address when none is given', async () => {
    const created = await post({ repo: 'https://github.com/AntorFr/homelab-sdlc-core', ref: 'main' })
    expect(created.statusCode).toBe(201)
    expect(typeof created.json().id).toBe('string')
    expect(created.json().id).not.toBe('')
  })

  it('rejects a declaration without repo or ref, or with an empty token, and stores nothing', async () => {
    for (const payload of [{ ref: 'main' }, { repo: 'x' }, { repo: ' ', ref: 'main' }, { repo: 'x', ref: 'main', token: '' }]) {
      expect((await post(payload)).statusCode).toBe(400)
    }
    expect((await app.inject({ method: 'POST', url: '/api/instruction-catalogues' })).statusCode).toBe(400)
    expect((await app.inject({ method: 'GET', url: '/api/instruction-catalogues' })).json()).toEqual({ catalogues: [] })
    expect(await exists(join(dataDir, 'instruction-catalogues.json'))).toBe(false)
  })

  it('refuses an id that is not a plain name, and a second catalogue with the same id', async () => {
    expect((await post({ repo: 'x', ref: 'main', id: '../escape' })).statusCode).toBe(400)
    expect((await post({ repo: 'x', ref: 'main', id: 'core' })).statusCode).toBe(201)
    expect((await post({ repo: 'other', ref: 'main', id: 'core' })).statusCode).toBe(409)
    expect((await app.inject({ method: 'GET', url: '/api/instruction-catalogues' })).json().catalogues).toHaveLength(1)
  })

  it('two declarations at once both survive (the writes are serialised)', async () => {
    const results = await Promise.all([
      post({ repo: 'a', ref: 'main', id: 'a' }),
      post({ repo: 'b', ref: 'main', id: 'b' }),
      post({ repo: 'c', ref: 'main', id: 'c' }),
    ])
    expect(results.map((r) => r.statusCode)).toEqual([201, 201, 201])
    const ids = (await app.inject({ method: 'GET', url: '/api/instruction-catalogues' })).json().catalogues.map((c: { id: string }) => c.id)
    expect([...ids].sort()).toEqual(['a', 'b', 'c'])
  })
})

describe('the routes of the per-item import are gone', () => {
  it('answers 404 for items, import, withdrawal and refresh, declared catalogue or not', async () => {
    await post({ repo: 'x', ref: 'main', id: 'core' })
    for (const id of ['core', 'nope']) {
      for (const [method, url] of [
        ['GET', `/api/instruction-catalogues/${id}/items`],
        ['PUT', `/api/instruction-catalogues/${id}/items/a/b`],
        ['DELETE', `/api/instruction-catalogues/${id}/items/a/b`],
        ['POST', `/api/instruction-catalogues/${id}/refresh`],
      ] as const) {
        expect((await app.inject({ method, url })).statusCode, `${method} ${url}`).toBe(404)
      }
    }
  })
})

describe('deleting a catalogue', () => {
  it('answers 404 for an undeclared one', async () => {
    expect((await app.inject({ method: 'DELETE', url: '/api/instruction-catalogues/nope' })).statusCode).toBe(404)
  })

  it('removes it from the list and the file, 204 with no body', async () => {
    await post({ repo: 'x', ref: 'main', id: 'core' })
    const res = await app.inject({ method: 'DELETE', url: '/api/instruction-catalogues/core' })
    expect(res.statusCode).toBe(204)
    expect(res.body).toBe('')
    expect((await app.inject({ method: 'GET', url: '/api/instruction-catalogues' })).json()).toEqual({ catalogues: [] })
    expect(JSON.parse(await readFile(join(dataDir, 'instruction-catalogues.json'), 'utf8')).catalogues).toEqual([])
  })
})

describe('source on /api/instructions, from the lock', () => {
  it('is carried by the files of an import, and by no local file nor plugin-managed one', async () => {
    await writeFile(
      join(dataDir, 'instruction-catalogues.json'),
      JSON.stringify({
        catalogues: [
          {
            id: 'core',
            repo: 'https://example.org/core',
            ref: 'main',
            imports: [{ itemPath: 'dev-flow/skills/tri', kind: 'skill', landedAt: '.claude/skills/tri' }],
          },
        ],
      }),
    )
    await mkdir(join(workspace, '.claude/skills/tri'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/tri/SKILL.md'), `${MANAGED_MARKER}\n# Tri\n`)
    await writeFile(join(workspace, 'CLAUDE.md'), '# local\n')
    // `tri-local` starts with `tri` but is not inside the import.
    await mkdir(join(workspace, '.claude/skills/tri-local'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/tri-local/SKILL.md'), '---\nname: tri-local\n---\n# mine\n')
    await mkdir(join(workspace, '.claude/skills/plugin-one'), { recursive: true })
    await writeFile(join(workspace, '.claude/skills/plugin-one/SKILL.md'), `${MANAGED_MARKER}\n# plugin\n`)

    const files = (await app.inject({ method: 'GET', url: '/api/instructions' })).json().files as Array<Record<string, unknown>>
    const byPath = Object.fromEntries(files.map((file) => [file.path as string, file]))
    expect(byPath['.claude/skills/tri/SKILL.md']!.source).toEqual({
      catalogue: 'core',
      repo: 'https://example.org/core',
      ref: 'main',
    })
    expect('source' in byPath['CLAUDE.md']!).toBe(false)
    expect('source' in byPath['.claude/skills/tri-local/SKILL.md']!).toBe(false)
    expect('source' in byPath['.claude/skills/plugin-one/SKILL.md']!).toBe(false)
  })
})
