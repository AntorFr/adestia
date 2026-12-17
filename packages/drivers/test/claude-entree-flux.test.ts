/**
 * What the CLI's input carries, and that it ends when the CLI fails (AD-outils-1,
 * CHANGELOG v0.101.0, written from the need alone): the prompt is a stream of ONE
 * user message holding the user's text in ONE text block, never a string, and the
 * input ends whatever way the turn leaves. No CLI, no network.
 */

import { describe, expect, it } from 'vitest'

import { ClaudeCodeDriver } from '../src/claude-code/driver.js'
import type { QueryFn, RawMessage } from '../src/claude-code/sdk-types.js'

const result = { type: 'result', subtype: 'success', session_id: 's', usage: {} } as RawMessage

describe('the CLI input of a Claude turn — content and failure', () => {
  it('is a stream of one user message with the user text in one text block', async () => {
    let prompt: unknown
    const seen: unknown[] = []
    let ended!: () => void
    const done = new Promise<void>((resolve) => (ended = resolve))
    const query: QueryFn = (params) => {
      prompt = params.prompt
      void (async () => {
        if (typeof params.prompt === 'string') return
        for await (const message of params.prompt) seen.push(message)
        ended()
      })()
      return (async function* () {
        yield result
      })() as unknown as ReturnType<QueryFn>
    }
    const driver = new ClaudeCodeDriver({ query, baseEnv: {} })
    for await (const event of driver.runTurn({ prompt: 'Bonjour Alfred', cwd: '/tmp' })) void event
    await done

    expect(typeof prompt).not.toBe('string')
    expect(seen).toHaveLength(1)
    const message = seen[0] as { type: string; message: { role: string; content: unknown } }
    expect(message.type).toBe('user')
    expect(message.message.role).toBe('user')
    expect(message.message.content).toEqual([{ type: 'text', text: 'Bonjour Alfred' }])
  })

  it('ends when the CLI stream throws, and the turn does not stay hanging', async () => {
    let ended!: () => void
    const done = new Promise<void>((resolve) => (ended = resolve))
    const query: QueryFn = (params) => {
      void (async () => {
        if (typeof params.prompt === 'string') return
        for await (const message of params.prompt) void message
        ended()
      })()
      return (async function* () {
        yield { type: 'system', subtype: 'background_tasks_changed', session_id: 's', tasks: [{ task_id: 'a', task_type: 'local_agent' }] } as RawMessage
        throw new Error('the CLI fell over')
      })() as unknown as ReturnType<QueryFn>
    }
    const driver = new ClaudeCodeDriver({ query, baseEnv: {} })
    try {
      for await (const event of driver.runTurn({ prompt: 'go', cwd: '/tmp' })) void event
    } catch {
      // the turn may surface the failure either way; the input is what is judged
    }
    await done
  })
})
