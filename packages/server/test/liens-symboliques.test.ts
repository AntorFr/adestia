import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import Fastify, { type FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { safePagePath } from '../src/pages.js'
import { registerFiles } from '../src/routes/files.js'
import { registerPages } from '../src/routes/pages.js'
import { fileIn, resolveStores, type Store } from '../src/stores.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

let base: string
let root: string
let outside: string
let store: Store
let app: FastifyInstance

beforeEach(async () => {
  base = await tmpDir('adestia-liens-')
  root = join(base, 'magasin')
  outside = join(base, 'voisin')
  await mkdir(root, { recursive: true })
  await mkdir(outside, { recursive: true })
  await writeFile(join(outside, 'user-tokens.json'), '{"secret":1}')
  await writeFile(join(outside, 'secret.md'), '# Secret\n')
  store = resolveStores([{ id: 'perso', path: root }], root).stores[0]!
  app = Fastify()
  registerFiles(app, { stores: [store] })
  registerPages(app, { stores: [store] })
  await app.ready()
})

const listed = async (): Promise<string[]> => {
  const body = await app.inject({ url: '/api/files?page=p/page.md' }).then((r) => r.json())
  return body.files.map((f: { path: string }) => f.path)
}

describe('symbolic links in file routes', () => {
  beforeEach(async () => {
    await mkdir(join(root, 'p'), { recursive: true })
    await writeFile(join(root, 'p/page.md'), '# P\n')
  })

  it('404s a link to a file outside the store, and hides it from the list', async () => {
    await symlink(join(outside, 'user-tokens.json'), join(root, 'p/tokens.json'))
    expect((await app.inject({ url: '/api/files/p/tokens.json' })).statusCode).toBe(404)
    expect(await listed()).not.toContain('p/tokens.json')
  })

  it('404s a file reached through a directory link leaving the store', async () => {
    await symlink(outside, join(root, 'p/ext'))
    expect((await app.inject({ url: '/api/files/p/ext/user-tokens.json' })).statusCode).toBe(404)
    expect(await listed()).not.toContain('p/ext/user-tokens.json')
  })

  it('404s a relative link climbing out of the store', async () => {
    await symlink('../../voisin/user-tokens.json', join(root, 'p/rel.json'))
    expect((await app.inject({ url: '/api/files/p/rel.json' })).statusCode).toBe(404)
  })

  it('serves a link to a file inside the store, and lists it', async () => {
    await writeFile(join(root, 'p/real.json'), '{"ok":1}')
    await symlink(join(root, 'p/real.json'), join(root, 'p/alias.json'))
    const response = await app.inject({ url: '/api/files/p/alias.json' })
    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('{"ok":1}')
    expect(await listed()).toContain('p/alias.json')
  })

  it('404s a dangling link', async () => {
    await symlink(join(root, 'nope.json'), join(root, 'p/dangling.json'))
    expect((await app.inject({ url: '/api/files/p/dangling.json' })).statusCode).toBe(404)
    expect(await listed()).not.toContain('p/dangling.json')
  })

  it('404s a link inside the store to a hidden file (dot rule)', async () => {
    await mkdir(join(root, '.git'), { recursive: true })
    await writeFile(join(root, '.git/config'), '[remote]\nurl=token\n')
    await symlink(join(root, '.git/config'), join(root, 'p/innocent.txt'))
    const response = await app.inject({ url: '/api/files/p/innocent.txt' })
    expect(response.statusCode).toBe(404)
    expect(response.body).not.toContain('token')
  })

  it('404s a link to a hidden directory inside the store', async () => {
    await mkdir(join(root, '.git'), { recursive: true })
    await writeFile(join(root, '.git/config'), 'token')
    await symlink(join(root, '.git'), join(root, 'p/g'))
    expect((await app.inject({ url: '/api/files/p/g/config' })).statusCode).toBe(404)
  })

  it('still serves a plain file', async () => {
    await writeFile(join(root, 'p/plain.txt'), 'hi')
    expect((await app.inject({ url: '/api/files/p/plain.txt' })).statusCode).toBe(200)
  })

  it('still answers 400 for a malformed name', async () => {
    expect((await app.inject({ url: '/api/files/p/a%00b.txt' })).statusCode).toBe(400)
  })
})

describe('symbolic links in page routes', () => {
  it('refuses a page link leaving the store, on read and on write', async () => {
    await symlink(join(outside, 'secret.md'), join(root, 'leak.md'))
    expect(safePagePath(store, 'leak.md')).toBeUndefined()
    expect((await app.inject({ url: '/api/pages/leak.md' })).statusCode).toBe(404)
    await app.inject({
      method: 'PUT',
      url: '/api/pages/leak.md',
      payload: { markdown: '# Pwned\n', revision: '0-0' },
    })
    expect(await readFile(join(outside, 'secret.md'), 'utf8')).toBe('# Secret\n')
  })

  it('refuses a page under a directory link leaving the store', async () => {
    await symlink(outside, join(root, 'ext'))
    expect(safePagePath(store, 'ext/secret.md')).toBeUndefined()
    expect((await app.inject({ url: '/api/pages/ext/secret.md' })).statusCode).toBe(404)
  })

  it('refuses a new page created through a directory link leaving the store', async () => {
    await symlink(outside, join(root, 'ext'))
    expect(fileIn(store, 'ext/new.md')).toBeUndefined()
    await app.inject({ method: 'PUT', url: '/api/pages/ext/new.md', payload: { markdown: '# N\n' } })
    await expect(readFile(join(outside, 'new.md'), 'utf8')).rejects.toThrow()
  })

  it('refuses a dangling page link (writing would create its target)', async () => {
    await symlink(join(outside, 'created.md'), join(root, 'dang.md'))
    expect(safePagePath(store, 'dang.md')).toBeUndefined()
  })

  it('serves a page link to a page inside the store', async () => {
    await writeFile(join(root, 'real.md'), '# Real\n')
    await symlink(join(root, 'real.md'), join(root, 'alias.md'))
    const response = await app.inject({ url: '/api/pages/alias.md' })
    expect(response.statusCode).toBe(200)
    expect(response.json().markdown).toBe('# Real\n')
  })

  it('works when the store directory itself is reached through a link', async () => {
    const linked = join(base, 'lien-magasin')
    await symlink(root, linked)
    await writeFile(join(root, 'a.md'), '# A\n')
    const via = resolveStores([{ id: 'perso', path: linked }], linked).stores[0]!
    expect(safePagePath(via, 'a.md')).toBe(join(linked, 'a.md'))
  })
})
