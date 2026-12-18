/**
 * E-16 after a stop with a message held (P-2 step 4). The scripted engine throws
 * after its stopped result, as the real Claude engine does.
 *
 *   stop-speaking   writes a few words, then waits for the stop
 *   stop-silent     says nothing until it is stopped
 *   second …        the held message's turn: nothing for 6 s, then a word —
 *                   long enough to look at the working indicator
 *
 * node bench/launch.mjs --engine fake --seed chat-arret-attente
 */
import { configFor, populate, storeToken } from './_base.mjs'
import { untilStopped } from '../fake-engine.mjs'

export const QUIET_MS = 6000

export const scripts = [
  {
    when: /^stop-speaking$/i,
    afterStop: 'throw',
    events: async function* (_prompt, request) {
      yield { type: 'text-delta', text: 'Je commence par regarder les fiches, puis' }
      await untilStopped(request?.signal)
    },
  },
  {
    when: /^stop-silent$/i,
    afterStop: 'throw',
    events: async function* (_prompt, request) {
      await untilStopped(request?.signal)
    },
  },
  {
    when: /^second\b/i,
    events: async function* () {
      await new Promise((done) => setTimeout(done, QUIET_MS))
      yield { type: 'text-delta', text: 'Voilà, je reprends avec votre second message.' }
    },
  },
]
export const engine = { auth: 'armed' }
export const config = { file: 'none' }

export default async function seed(ctx) {
  await populate(ctx)
  await storeToken(ctx.dataDir)
  return configFor(ctx, 'maxConcurrentTurns: 4\n')
}
