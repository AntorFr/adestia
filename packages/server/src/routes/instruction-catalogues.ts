/**
 * The catalogue declaration routes (AD-55): declare a repository, set its
 * `autoUpdate`, delete it. What a catalogue offers and what is imported from it
 * is `routes/library.ts`; the rules are in `library-catalogues.ts`, shared with
 * the agent's tools.
 */

import type { FastifyInstance, FastifyReply } from 'fastify'

import {
  addCatalogue,
  type Answer,
  publicCatalogue,
  removeCatalogue,
  setCatalogue,
} from '../library-catalogues.js'
import type { LibraryStore } from '../library-store.js'

interface CatalogueRoutesOptions {
  readonly workspaceRoot: string
  readonly store: LibraryStore
}

/** Sends an answer: 204 has no body. */
export function sendAnswer(reply: FastifyReply, { status, body }: Answer): FastifyReply {
  return body === undefined ? reply.code(status).send() : reply.code(status).send(body)
}

export function registerInstructionCatalogues(app: FastifyInstance, { store }: CatalogueRoutesOptions): void {
  app.get('/api/instruction-catalogues', async () => ({
    catalogues: (await store.catalogues()).map(publicCatalogue),
  }))

  app.post<{ Body: { repo?: unknown; ref?: unknown; token?: unknown; id?: unknown; autoUpdate?: unknown } }>(
    '/api/instruction-catalogues',
    async (request, reply) => sendAnswer(reply, await addCatalogue(store, request.body)),
  )

  app.patch<{ Params: { id: string }; Body: { autoUpdate?: unknown } }>(
    '/api/instruction-catalogues/:id',
    async (request, reply) => sendAnswer(reply, await setCatalogue(store, request.params.id, request.body)),
  )

  app.delete<{ Params: { id: string } }>('/api/instruction-catalogues/:id', async (request, reply) =>
    sendAnswer(reply, await removeCatalogue(store, request.params.id)),
  )
}
