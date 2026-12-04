/**
 * The REAL Claude Code CLI, driven through the real SDK and this driver,
 * against a scripted Messages API on localhost: no account, no network.
 *
 * What it proves is what Alfred lost on 2026-11-30 and 2026-12-01. A sub-agent
 * the CLI runs in the background goes on calling the instance's tools AFTER the
 * main agent's result, and every one of those calls came back
 * "(mcp__adestia__… completed with no output)": the SDK had closed the CLI's
 * stdin at that result, and the answers it owed went nowhere. The script is
 * that turn — the main agent launches a background sub-agent and ends its
 * turn; the API holds the sub-agent's tool call until the driver has yielded
 * that result; the sub-agent then calls `probe`, and the API records what the
 * model reads back.
 *
 * The CLI binary is the SDK's own, installed beside it for this platform.
 */

import { mkdtemp, rm } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { ClaudeCodeDriver } from '../src/claude-code/driver.js'
import type { QueryFn } from '../src/claude-code/sdk-types.js'
import type { ShellToolsHandle, TurnEvent } from '../src/contract.js'

type Block =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'tool_use'; readonly id: string; readonly name: string; readonly input: unknown }

interface ApiMessage {
  readonly role: string
  readonly content: string | readonly { type: string; text?: string; content?: unknown }[]
}

/** What the model would read of a message: its text and its tool results. */
function read(message: ApiMessage | undefined): string {
  if (!message) return ''
  if (typeof message.content === 'string') return message.content
  return message.content
    .map((block) => {
      if (block.type === 'text') return block.text ?? ''
      if (block.type !== 'tool_result') return ''
      const content = block.content
      if (typeof content === 'string') return `<tool_result>${content}</tool_result>`
      const text = Array.isArray(content)
        ? content.map((part: { text?: string }) => part.text ?? '').join('')
        : ''
      return `<tool_result>${text}</tool_result>`
    })
    .join('\n')
}

/** One assistant message, streamed the way the Messages API streams it. */
function stream(response: ServerResponse, blocks: readonly Block[], stop: string): void {
  response.writeHead(200, { 'content-type': 'text/event-stream' })
  const send = (type: string, data: object): void => {
    response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)
  }
  send('message_start', {
    message: {
      id: `msg_${Math.random().toString(36).slice(2)}`,
      type: 'message',
      role: 'assistant',
      model: 'claude-scripted',
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 1 },
    },
  })
  blocks.forEach((block, index) => {
    if (block.type === 'text') {
      send('content_block_start', { index, content_block: { type: 'text', text: '' } })
      send('content_block_delta', { index, delta: { type: 'text_delta', text: block.text } })
    } else {
      send('content_block_start', {
        index,
        content_block: { type: 'tool_use', id: block.id, name: block.name, input: {} },
      })
      send('content_block_delta', {
        index,
        delta: { type: 'input_json_delta', partial_json: JSON.stringify(block.input) },
      })
    }
    send('content_block_stop', { index })
  })
  send('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 5 } })
  send('message_stop', {})
  response.end()
}

const MAIN = 'MAIN-TURN: launch the sub-agent, then answer.'
const SUB = 'SUB-AGENT: call the probe tool.'

/**
 * The scripted API. Anything it does not recognise — a title, a summary the
 * CLI asks for on the side — gets a short text, so the script never stalls on
 * a request it did not plan for.
 */
async function scriptedApi() {
  let mainEnded!: () => void
  const afterMainResult = new Promise<void>((resolve) => {
    mainEnded = resolve
  })
  /** What the sub-agent's model read back from `probe`, call by call. */
  const probeResults: string[] = []

  const answer = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    let body = ''
    for await (const chunk of request) body += String(chunk)
    if (!request.url?.startsWith('/v1/messages') || request.url.includes('count_tokens')) {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ input_tokens: 10 }))
      return
    }
    const asked = JSON.parse(body) as { messages?: ApiMessage[] }
    // The whole conversation, read as one text: the CLI wraps the user's words
    // and every tool result in reminders of its own, before and after.
    const conversation = (asked.messages ?? []).map(read).join('\n')

    if (conversation.includes(MAIN)) {
      if (conversation.includes('<task-notification>')) {
        return stream(response, [{ type: 'text', text: 'the sub-agent is done' }], 'end_turn')
      }
      if (conversation.includes('<tool_result>')) {
        return stream(response, [{ type: 'text', text: 'it runs in the background' }], 'end_turn')
      }
      return stream(
        response,
        [
          {
            type: 'tool_use',
            id: 'toolu_agent',
            name: 'Agent',
            input: {
              description: 'probe',
              prompt: SUB,
              subagent_type: 'general-purpose',
              run_in_background: true,
            },
          },
        ],
        'tool_use',
      )
    }
    if (conversation.includes(SUB)) {
      const result = /<tool_result>([\s\S]*?)<\/tool_result>/.exec(conversation)
      if (result) {
        probeResults.push(result[1]!)
        return stream(response, [{ type: 'text', text: 'sub-agent done' }], 'end_turn')
      }
      // Held until the main agent's result has reached the driver's caller:
      // the call below is then, beyond doubt, one made after that result.
      await afterMainResult
      return stream(
        response,
        [{ type: 'tool_use', id: 'toolu_probe', name: 'mcp__adestia__probe', input: {} }],
        'tool_use',
      )
    }
    return stream(response, [{ type: 'text', text: 'ok' }], 'end_turn')
  }

  const server: Server = createServer((request, response) => {
    void answer(request, response)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    mainEnded,
    probeResults,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}

const cleanups: (() => Promise<void>)[] = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup()
})

describe('a background sub-agent after the main result (real CLI)', () => {
  it('gets the answer of a tool it calls once the main agent has answered', async () => {
    const api = await scriptedApi()
    const home = await mkdtemp(join(tmpdir(), 'adestia-cli-home-'))
    cleanups.push(api.close, () => rm(home, { recursive: true, force: true }))

    const sdk = await import('@anthropic-ai/claude-agent-sdk')
    let served = 0
    const tools: ShellToolsHandle = {
      socketPath: '',
      token: '',
      bridgePath: '',
      tools: [{ name: 'probe', description: 'Answers with a counter.', params: [] }],
      call: () => {
        served += 1
        return Promise.resolve({ ok: true, text: `probe answer ${served}` })
      },
    }
    const driver = new ClaudeCodeDriver({
      query: sdk.query as unknown as QueryFn,
      baseEnv: {
        PATH: process.env['PATH'],
        HOME: home,
        CLAUDE_CONFIG_DIR: join(home, '.claude'),
        ANTHROPIC_BASE_URL: api.url,
        ANTHROPIC_API_KEY: 'sk-ant-scripted',
        DISABLE_TELEMETRY: '1',
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
        // Later SDKs wait for the CLI to go idle, up to this ceiling, before
        // closing its stdin; brought down to nothing, so what holds the input
        // open here is the driver and not the SDK's grace.
        CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS: '1',
      },
      // The same in-process host the server builds (packages/server/src/drivers.ts).
      toolsHost: (handle) =>
        sdk.createSdkMcpServer({
          name: 'adestia',
          tools: handle.tools.map((spec) =>
            sdk.tool(spec.name, spec.description, {}, async (args) => {
              const outcome = await handle.call(spec.name, args)
              return {
                content: [{ type: 'text' as const, text: outcome.ok ? outcome.text : outcome.error }],
              }
            }),
          ),
        }),
    })

    const events: TurnEvent[] = []
    for await (const event of driver.runTurn({ prompt: MAIN, cwd: home, tools })) {
      events.push(event)
      if (event.type === 'result') api.mainEnded()
    }

    expect(api.probeResults).toEqual(['probe answer 1'])
    expect(served).toBe(1)
    // The main agent was woken by the sub-agent's end, and its turn closed.
    expect(events.filter((event) => event.type === 'result')).toHaveLength(2)
  }, 60_000)
})
