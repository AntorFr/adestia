/**
 * The planif plugin serves each note's `revision` — the sha-256 of its bytes —
 * which the screen sends back to the core's switch route.
 */
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import api from '../api.mjs'

test('planif API: every note carries the sha-256 of its exact bytes, CRLF included', async () => {
  const root = await mkdtemp(join(tmpdir(), 'planif-revision-'))
  try {
    await mkdir(join(root, 'ws', 'planif'), { recursive: true })
    const lf = '---\nevery: 2h\n---\n\nA.\n'
    const crlf = lf.replace(/\n/g, '\r\n')
    await writeFile(join(root, 'ws', 'planif', 'lf.md'), lf)
    await writeFile(join(root, 'ws', 'planif', 'crlf.md'), crlf)
    let handler
    await api({ get: (_p, fn) => { handler = fn } }, { workspaceRoot: join(root, 'ws'), dataDir: root, scheduleEnabled: true })
    const { notes } = await handler()
    const by = Object.fromEntries(notes.map((n) => [n.id, n]))
    assert.equal(by.lf.revision, createHash('sha256').update(lf).digest('hex'))
    assert.equal(by.crlf.revision, createHash('sha256').update(crlf).digest('hex'))
    assert.notEqual(by.lf.revision, by.crlf.revision)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
