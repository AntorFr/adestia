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

  app.post('/api/library/check', async (_request, reply) => sendAnswer(reply, await library.check()))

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

  // `{programs: [server]}`: the programs to authorise in the same gesture (AD-programmes-3).
  app.put<Address & { Body: unknown }>(path, async (request, reply) => {
    const { catalogue, kind, name } = request.params
    const body = request.body
    const given = body !== null && typeof body === 'object' ? (body as { programs?: unknown }).programs : undefined
    if (given !== undefined && !(Array.isArray(given) && given.every((item) => typeof item === 'string'))) {
      return reply.code(400).send({ error: 'programs must be a list of server names' })
    }
    return sendAnswer(
      reply,
      await library.import(catalogue, kind, name, given === undefined ? {} : { programs: given as string[] }),
    )
  })

  app.put<Address & { Body: unknown }>(`${path}/programs`, async (request, reply) => {
    const { catalogue, kind, name } = request.params
    const body = request.body as { server?: unknown; authorised?: unknown } | null | undefined
    if (typeof body?.server !== 'string' || body.server === '' || typeof body.authorised !== 'boolean') {
      return reply.code(400).send({ error: 'server (a name) and authorised (true or false) are required' })
    }
    return sendAnswer(reply, await library.setProgram(catalogue, kind, name, body.server, body.authorised))
  })

  app.post<Address>(`${path}/check`, async (request, reply) =>
    sendAnswer(reply, await library.check(request.params)),
  )

  app.post<Address>(`${path}/apply`, async (request, reply) => {
    const { catalogue, kind, name } = request.params
    return sendAnswer(reply, await library.apply(catalogue, kind, name))
  })

  app.put<Address>(`${path}/seen`, async (request, reply) => {
    const { catalogue, kind, name } = request.params
    return sendAnswer(reply, await library.seen(catalogue, kind, name))
  })

  app.get<Address & { Querystring: { of?: string } }>(`${path}/update`, async (request, reply) => {
    const { catalogue, kind, name } = request.params
    return sendAnswer(reply, await library.update(catalogue, kind, name, request.query.of))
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
