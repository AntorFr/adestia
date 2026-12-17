/**
 * The catalogue routes that survive the move to the library store: declare a
 * repository and delete one. Listing items, importing and refreshing by item
 * are gone (AD-55); the library routes replace them.
 */

import type { FastifyInstance } from 'fastify'
import type { LibraryCatalogue, LibraryView } from '@antorfr/adestia-schemas'

import { withdrawItem } from '../instruction-catalogues.js'
import type { LibraryStore } from '../library-store.js'

interface CatalogueRoutesOptions {
  readonly workspaceRoot: string
  readonly store: LibraryStore
}

/** A catalogue as the browser sees it: the token is reported, never returned. */
function publicCatalogue(catalogue: LibraryCatalogue): LibraryView {
  return {
    id: catalogue.id,
    repo: catalogue.repo,
    ref: catalogue.ref,
    hasToken: catalogue.token !== undefined,
    autoUpdate: catalogue.autoUpdate,
  }
}

/** A folder name derived from the address: `https://host/org/name.git` → `name`. */
function idFromRepo(repo: string): string {
  const last = repo.replace(/[/\\]+$/, '').split(/[/\\:]/).pop() ?? ''
  const cleaned = last
    .replace(/\.git$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^[-.]+|-+$/g, '')
  return cleaned === '' ? 'catalogue' : cleaned
}

const VALID_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/

export function registerInstructionCatalogues(
  app: FastifyInstance,
  { workspaceRoot, store }: CatalogueRoutesOptions,
): void {
  app.get('/api/instruction-catalogues', async () => ({
    catalogues: (await store.catalogues()).map(publicCatalogue),
  }))

  app.post<{ Body: { repo?: unknown; ref?: unknown; token?: unknown; id?: unknown } }>(
    '/api/instruction-catalogues',
    async (request, reply) => {
      const { repo, ref, token, id: requested } = request.body ?? {}
      if (typeof repo !== 'string' || repo.trim() === '') {
        return reply.code(400).send({ error: 'repo is required' })
      }
      // No default, for the reason a plugin source has none: what is fetched
      // is chosen, not whatever the default branch happens to be today.
      if (typeof ref !== 'string' || ref.trim() === '') {
        return reply.code(400).send({ error: 'ref is required' })
      }
      // Git would take either as an option (`--upload-pack=<cmd>` runs one).
      if (repo.trim().startsWith('-')) {
        return reply.code(400).send({ error: 'repo must not begin with "-"' })
      }
      if (ref.trim().startsWith('-')) {
        return reply.code(400).send({ error: 'ref must not begin with "-"' })
      }
      if (token !== undefined && (typeof token !== 'string' || token === '')) {
        return reply.code(400).send({ error: 'token must be a non-empty string' })
      }
      if (requested !== undefined && (typeof requested !== 'string' || !VALID_ID.test(requested))) {
        return reply.code(400).send({ error: 'id must be a plain name' })
      }
      const id = (requested as string | undefined) ?? idFromRepo(repo.trim())

      const created = await store.update((current) => {
        if (current.catalogues.some((candidate) => candidate.id === id)) {
          return { store: current, result: undefined }
        }
        const catalogue: LibraryCatalogue = {
          id,
          repo: repo.trim(),
          ref: ref.trim(),
          ...(typeof token === 'string' ? { token } : {}),
          autoUpdate: false,
        }
        return { store: { ...current, catalogues: [...current.catalogues, catalogue] }, result: catalogue }
      })
      if (!created) return reply.code(409).send({ error: `a catalogue "${id}" is already declared` })
      return reply.code(201).send(publicCatalogue(created))
    },
  )

  app.delete<{ Params: { id: string } }>('/api/instruction-catalogues/:id', async (request, reply) => {
    const { id } = request.params
    // The copies it delivered go with it: an import whose catalogue is gone
    // could never be refreshed or withdrawn again.
    const removed = await store.update((current) => {
      const catalogue = current.catalogues.find((candidate) => candidate.id === id)
      const gone = current.imports.filter((entry) => entry.catalogue === id)
      return {
        store: {
          ...current,
          catalogues: current.catalogues.filter((candidate) => candidate.id !== id),
          imports: current.imports.filter((entry) => entry.catalogue !== id),
        },
        result: catalogue ? { gone } : undefined,
      }
    })
    if (!removed) return reply.code(404).send({ error: 'no such catalogue' })
    for (const entry of removed.gone) {
      for (const lock of entry.lock) await withdrawItem(workspaceRoot, lock.landedAt)
    }
    return reply.code(204).send()
  })
}
