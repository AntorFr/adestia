/**
 * The library's routes (AD-55, AD-plugin-7): what is imported, what a catalogue
 * offers, the import and its removal. Every answer comes from `LibraryService`,
 * the same one the agent's tools call; a route only reads the address.
 */

import type { FastifyInstance } from 'fastify'

import type { LibraryService } from '../library-service.js'
import { sendAnswer } from './instruction-catalogues.js'

export function registerLibrary(app: FastifyInstance, { library }: { readonly library: LibraryService }): void {
  app.get('/api/library', async (_request, reply) => sendAnswer(reply, await library.overview()))

  app.get<{ Params: { id: string } }>('/api/library/catalogues/:id/components', async (request, reply) =>
    sendAnswer(reply, await library.components(request.params.id)),
  )

  app.get<{ Params: { id: string; kind: string; name: string } }>(
    '/api/library/catalogues/:id/components/:kind/:name',
    async (request, reply) => sendAnswer(reply, await library.preview(request.params.id, request.params.kind, request.params.name)),
  )

  type Address = { Params: { catalogue: string; kind: string; name: string } }
  const path = '/api/library/components/:catalogue/:kind/:name'

  // `?companion=<path>` reads one companion this import landed (E-40's read-only page), the route being the same.
  app.get<Address & { Querystring: { companion?: string } }>(path, async (request, reply) => {
    const { catalogue, kind, name } = request.params
    if (request.query.companion !== undefined) {
      return sendAnswer(reply, await library.companionFile(catalogue, kind, name, request.query.companion))
    }
    return sendAnswer(reply, await library.component(catalogue, kind, name))
  })

  app.put<Address>(path, async (request, reply) => {
    const { catalogue, kind, name } = request.params
    return sendAnswer(reply, await library.import(catalogue, kind, name))
  })

  app.get<Address>(`${path}/removal`, async (request, reply) => {
    const { catalogue, kind, name } = request.params
    return sendAnswer(reply, await library.removal(catalogue, kind, name))
  })

  app.delete<Address & { Querystring: { dependencies?: string } }>(path, async (request, reply) => {
    const { catalogue, kind, name } = request.params
    return sendAnswer(reply, await library.remove(catalogue, kind, name, request.query.dependencies))
  })
}
