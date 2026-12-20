/**
 * The instruction zone — the prose the engine reads before every turn, as
 * files a person may open and correct.
 */

import { readFile, stat } from 'node:fs/promises'

import type { FastifyInstance, FastifyReply } from 'fastify'
import { type Driver, instructionZones } from '@antorfr/adestia-drivers'

import {
  describeInstructionPaths,
  instructionKindOf,
  isManaged,
  listInstructions,
  safeInstructionPath,
  writeInstruction,
} from '../instructions.js'
import { instructionMentions, renameInstruction } from '../instruction-rename.js'
import { type LibraryStore, lockedPaths } from '../library-store.js'
import { MANAGED_MARKER } from '../skills.js'

export function registerInstructions(
  app: FastifyInstance,
  {
    driver,
    workspaceRoot,
    catalogues,
  }: {
    readonly driver: Driver
    readonly workspaceRoot: string
    /** Where imported items are remembered; absent, no file carries a source. */
    readonly catalogues?: LibraryStore
  },
): void {
  /**
   * The instruction zone: prose a person may read and correct.
   *
   * 404 when the driver declares none, the same shape as the other
   * driver-gated routes: "this engine has no such concept" and "you have
   * written none" are different facts.
   */
  app.get('/api/instructions', async (_request, reply) => {
    const zones = instructionZones(driver)
    if (zones.length === 0) {
      await reply.code(404).send({ error: 'this driver declares no instruction zone' })
      return reply
    }
    const files = await listInstructions(workspaceRoot, zones)
    // Provenance lives in the store, not in the file (see ARCHITECTURE.md): a
    // file is an import's when it IS its landing path, or sits inside it for
    // a skill's folder. A local file matches nothing and carries no `source`.
    const declared = catalogues ? await catalogues.read() : undefined
    const owners = (declared?.imports ?? []).flatMap((entry) => {
      const catalogue = declared?.catalogues.find((candidate) => candidate.id === entry.catalogue)
      return catalogue ? entry.lock.map((lock) => ({ landedAt: lock.landedAt, catalogue })) : []
    })
    return {
      files: files.map((file) => {
        const owner = owners.find(
          ({ landedAt }) => file.path === landedAt || file.path.startsWith(`${landedAt}/`),
        )
        return owner
          ? {
              ...file,
              source: { catalogue: owner.catalogue.id, repo: owner.catalogue.repo, ref: owner.catalogue.ref },
            }
          : file
      }),
      // Where one may be CREATED. A zone with nothing in it and no way to put
      // anything there is a dead end: the listing shows what exists, and a
      // fresh instance has nothing. The client cannot guess these — only the
      // driver knows where its CLI reads prose.
      paths: await describeInstructionPaths(workspaceRoot, zones),
    }
  })

  const context = () => ({
    workspaceRoot,
    zones: instructionZones(driver),
    ...(catalogues
      ? { imported: async () => lockedPaths(await catalogues.read(), workspaceRoot) }
      : {}),
  })
  const send = async (reply: FastifyReply, outcome: { status: number; body?: unknown }) => {
    await reply.code(outcome.status).send(outcome.body)
    return reply
  }

  app.get<{ Params: { '*': string } }>('/api/instructions/*', async (request, reply) => {
    const mentions = /^(.+)\/mentions$/.exec(request.params['*'])
    if (mentions) return send(reply, await instructionMentions(context(), mentions[1] ?? ''))
    const zones = instructionZones(driver)
    const file = safeInstructionPath(workspaceRoot, zones, request.params['*'])
    if (!file) return reply.code(400).send({ error: 'not an instruction path' })
    try {
      const [info, markdown] = await Promise.all([stat(file), readFile(file, 'utf8')])
      return {
        path: request.params['*'],
        markdown,
        modified: new Date(info.mtimeMs).toISOString(),
        // What this file IS, so a reader opening one by its address alone —
        // a deep link, a reload — is told when the engine reads it without
        // having to find its card again.
        kind: instructionKindOf(workspaceRoot, zones, file),
        // Reported rather than hidden: the listing already omits managed
        // files, and a client that reached one anyway must not be told it can
        // save over something the next restart will rewrite.
        managed: markdown.includes(MANAGED_MARKER),
      }
    } catch {
      return reply.code(404).send({ error: 'no such instruction' })
    }
  })

  app.post<{ Params: { '*': string }; Body: { name?: unknown } }>(
    '/api/instructions/*',
    async (request, reply) => {
      const rename = /^(.+)\/rename$/.exec(request.params['*'])
      if (!rename) return reply.code(404).send({ error: 'no such route' })
      return send(reply, await renameInstruction(context(), rename[1] ?? '', request.body?.name))
    },
  )

  app.put<{ Params: { '*': string }; Body: { markdown?: unknown } }>(
    '/api/instructions/*',
    async (request, reply) => {
      const zones = instructionZones(driver)
      const file = safeInstructionPath(workspaceRoot, zones, request.params['*'])
      if (!file) return reply.code(400).send({ error: 'not an instruction path' })

      const markdown = request.body?.markdown
      if (typeof markdown !== 'string') {
        return reply.code(400).send({ error: 'markdown is required' })
      }
      // Refused rather than accepted-then-lost: the core rewrites this file at
      // every start, so saving it would be a change that disappears without
      // anyone being told.
      if (await isManaged(file)) {
        return reply
          .code(409)
          .send({ error: 'this file is delivered with the product and is rewritten at every start' })
      }

      await writeInstruction(file, markdown)
      return { path: request.params['*'], modified: new Date().toISOString() }
    },
  )
}
