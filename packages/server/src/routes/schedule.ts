/**
 * The one write the planif screen makes: the `enabled:` line of a note.
 *
 * The core reads and writes the note, never the plugin (a plugin does not
 * touch the filesystem, DESIGN.md 2026-09-05). Only that line changes: body
 * and other fields stay byte-identical, the note's newline kept. A note that
 * changed or vanished since the screen read it is not overwritten.
 */

import { createHash, randomUUID } from 'node:crypto'
import { readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { FastifyInstance } from 'fastify'

import { splitFrontmatter } from '../frontmatter.js'
import { parseNote, stampField } from '../schedule.js'

/** What the screen sends back to prove it read the current bytes. */
export function noteRevision(source: string): string {
  return createHash('sha256').update(source).digest('hex')
}

const SIMPLE_ID = /^[A-Za-z0-9._-]+$/

function noteOf(id: string, source: string) {
  const note = parseNote(id, source)
  return {
    id,
    title: note.title,
    enabled: note.enabled,
    ...(note.done ? { done: note.done } : {}),
    ...(note.expired ? { expired: note.expired } : {}),
    revision: noteRevision(source),
  }
}

export function registerSchedule(app: FastifyInstance, { dir }: { readonly dir: string }): void {
  app.post<{ Params: { id: string }; Body: { enabled?: unknown; revision?: unknown } }>(
    '/api/schedule/notes/:id/enabled',
    async (request, reply) => {
      const { id } = request.params
      const { enabled, revision } = request.body ?? {}
      // A stem, never a path: no traversal, no extension of the caller's choosing.
      if (!SIMPLE_ID.test(id) || id === '.' || id === '..') {
        return reply.code(400).send({ error: 'bad id' })
      }
      if (typeof enabled !== 'boolean' || typeof revision !== 'string') {
        return reply.code(400).send({ error: 'expected {enabled: boolean, revision: string}' })
      }

      const path = join(dir, `${id}.md`)
      let source: string
      try {
        source = await readFile(path, 'utf8')
      } catch {
        return reply.code(404).send({ error: 'gone' })
      }
      if (noteRevision(source) !== revision) {
        return reply.code(409).send({ error: 'changed', note: noteOf(id, source) })
      }

      const { head } = splitFrontmatter(source)
      if (head === undefined) return reply.code(422).send({ error: 'no frontmatter' })
      const current = noteOf(id, source)
      if ('done' in current || 'expired' in current) {
        return reply.code(422).send({ error: 'closed' })
      }

      const next = stampField(source, 'enabled', enabled ? 'true' : 'false')
      if (next !== source) {
        // Re-read just before the rename: narrows the race to that window.
        const again = await readFile(path, 'utf8').catch(() => undefined)
        if (again === undefined) return reply.code(404).send({ error: 'gone' })
        if (again !== source) {
          return reply.code(409).send({ error: 'changed', note: noteOf(id, again) })
        }
        const mode = (await stat(path)).mode & 0o777
        const temp = join(dir, `.${id}.${randomUUID()}.tmp`)
        try {
          await writeFile(temp, next, { mode })
          await rename(temp, path)
        } catch (error) {
          await unlink(temp).catch(() => undefined)
          throw error
        }
      }
      return { enabled, revision: noteRevision(next) }
    },
  )
}
