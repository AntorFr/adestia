/**
 * `adestia-nouvelle-page` (B-nouvelle-page-1), the EFFECT at its door, from the need and not from the diff:
 * a REAL instance (`start()`, real routes, stores on disk, real file modes) driven over HTTP. The screen creates
 * a page with `PUT /api/pages/<folder>/<slug>.md` without a revision (ARCHITECTURE.md, E-36): the page is
 * written in the folder, listed in the folder and the index; a title already used is refused and nothing is
 * overwritten; a folder that cannot be written refuses and writes nothing.
 *
 * Plan (need -> case -> proof), every expected value written by hand:
 *   nominal   PUT of a title-only page in `projets` -> 2xx, file on disk, read back, listed in the index with its title
 *   bords     a title with an accent (« Idées du jour », slug `idees-du-jour`) -> listed; the root can hold one as well
 *   échec     the same path again, no revision -> 409, the first file is unchanged
 *   exclusion a read-only folder -> 403 and no file; no `type` key stays in the file the door returns
 *
 * Needs no engine binary and no credential.
 */
import { chmod, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

let root: string
let instance: StartedInstance | undefined
const locked: string[] = []

afterEach(async () => {
  await instance?.close()
  instance = undefined
  for (const dir of locked.splice(0)) await chmod(dir, 0o755).catch(() => undefined)
  await cleanTmp()
})
beforeEach(async () => {
  root = await tmpDir('adestia-nouvelle-page-')
})

const exists = (p: string) => stat(p).then(() => true, () => false)

async function boot(): Promise<{ perso: string; lecture: string }> {
  const perso = join(root, 'workspace', 'pages')
  const lecture = join(root, 'lecture')
  await mkdir(join(perso, 'projets'), { recursive: true })
  await mkdir(join(lecture, 'ancien'), { recursive: true })
  await writeFile(join(perso, 'projets', 'alpha.md'), '---\ntitle: Alpha\n---\n\nTexte.\n')
  await chmod(join(lecture, 'ancien'), 0o555)
  await chmod(lecture, 0o555)
  locked.push(join(lecture, 'ancien'), lecture)
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${join(root, 'data')}\nworkspace:\n  root: ${join(root, 'workspace')}\n  stores:\n    - id: perso\n      path: pages\n      default: true\n    - id: lecture\n      path: ${lecture}\n      at: lecture\ndriver:\n  id: claude-code\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
  return { perso, lecture }
}

async function api(method: string, path: string, body?: unknown) {
  const response = await fetch(new URL(path, instance!.url), {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const text = await response.text()
  return { status: response.status, json: text === '' ? undefined : JSON.parse(text) }
}
const index = async () => (await api('GET', '/api/pages/index')).json as { entries: { path: string; title?: string }[] }
const EMPTY = (title: string) => `---\ntitle: ${title}\n---\n`

describe('New page, the write the + makes', () => {
  it('a title-only page is written in the folder, read back as written and listed in the index with its title', async () => {
    // red if the write does not land in the folder, or the index does not list it with its title
    const { perso } = await boot()
    const made = await api('PUT', '/api/pages/projets/compte-rendu.md', { markdown: EMPTY('Compte rendu') })
    expect(made.status).toBeLessThan(300)
    expect(await readFile(join(perso, 'projets', 'compte-rendu.md'), 'utf8')).toBe('---\ntitle: Compte rendu\n---\n')
    const back = await api('GET', '/api/pages/projets/compte-rendu.md')
    expect(back.status).toBe(200)
    expect(back.json.markdown).not.toMatch(/^type:/m)
    const listed = (await index()).entries.find((e) => e.path === 'projets/compte-rendu.md')
    expect(listed?.title).toBe('Compte rendu')
    expect((await index()).entries.map((e) => e.path)).toContain('projets/alpha.md')
  })

  it('a title with accents makes its slug name, and a page at the root is listed too', async () => {
    // red if the folder part of the path is lost, or a root path is refused
    const { perso } = await boot()
    expect((await api('PUT', '/api/pages/projets/idees-du-jour.md', { markdown: EMPTY('Idées du jour') })).status).toBeLessThan(300)
    expect((await api('PUT', '/api/pages/racine.md', { markdown: EMPTY('Racine') })).status).toBeLessThan(300)
    expect(await exists(join(perso, 'projets', 'idees-du-jour.md'))).toBe(true)
    const paths = (await index()).entries.map((e) => e.path)
    expect(paths).toEqual(expect.arrayContaining(['projets/idees-du-jour.md', 'racine.md']))
  })

  it('a title already used in the folder answers 409 and the existing page is not overwritten', async () => {
    // red if a write without revision overwrites a page that exists
    const { perso } = await boot()
    const again = await api('PUT', '/api/pages/projets/alpha.md', { markdown: EMPTY('Alpha') })
    expect(again.status).toBe(409)
    expect(await readFile(join(perso, 'projets', 'alpha.md'), 'utf8')).toBe('---\ntitle: Alpha\n---\n\nTexte.\n')
    expect(await readdir(join(perso, 'projets'))).toEqual(['alpha.md'])
  })

  it('a read-only folder refuses the write and nothing is created there', async () => {
    // red if a read-only mount accepts a page
    const { lecture } = await boot()
    const refused = await api('PUT', '/api/pages/lecture/ancien/nouvelle.md', { markdown: EMPTY('Nouvelle') })
    expect(refused.status).toBe(403)
    expect(await readdir(join(lecture, 'ancien'))).toEqual([])
  })
})
