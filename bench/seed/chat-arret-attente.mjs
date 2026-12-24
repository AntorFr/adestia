/**
 * E-16 after a stop with a message held (P-2 step 4). The scripted engine throws
 * after its stopped result, as the real Claude engine does.
 *
 *   stop-speaking   writes a few words, then waits for the stop
 *   stop-silent     says nothing until it is stopped
 *   tenu …          a held turn: says nothing until the test releases it, then
 *                   a word. The working indicator can be looked at as long as needed
 *   libere          the release: sent by `POST /api/turn` in a conversation of its
 *                   own, it lets ONE held turn go (a release that comes before the
 *                   wait is kept, not lost). A held turn never released ends alone
 *                   after HOLD_LIMIT_MS so a red test does not keep the instance;
 *                   that limit decides no order.
 *   second …        the door test's turn: nothing for 6 s (QUIET_MS), then a word
 *
 * node bench/launch.mjs --engine fake --seed chat-arret-attente
 */
import { configFor, populate, storeToken } from './_base.mjs'
import { untilStopped } from '../fake-engine.mjs'

export const QUIET_MS = 6000
export const HOLD_LIMIT_MS = 180_000

// One counter for the module: releases that arrived with no turn waiting, and the turns waiting.
let credits = 0
const waiting = []

const release = () => {
  const next = waiting.shift()
  if (next) next()
  else credits += 1
}

const held = (signal) =>
  new Promise((done) => {
    if (credits > 0) {
      credits -= 1
      return done()
    }
    const go = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', leave)
      done()
    }
    const leave = () => {
      const at = waiting.indexOf(go)
      if (at !== -1) waiting.splice(at, 1)
      go()
    }
    const timer = setTimeout(leave, HOLD_LIMIT_MS)
    signal?.addEventListener('abort', leave, { once: true })
    waiting.push(go)
  })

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
    when: /^tenu\b/i,
    events: async function* (_prompt, request) {
      await held(request?.signal)
      yield { type: 'text-delta', text: 'Voilà, je reprends avec votre second message.' }
    },
  },
  {
    when: /^libere$/i,
    events: async function* () {
      release()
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
