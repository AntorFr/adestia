/**
 * The narrow slice of the Agent SDK this driver actually consumes.
 *
 * Structural rather than imported wholesale, for one reason worth stating: it
 * makes the fake-SDK test suite possible. A test can hand the driver a plain
 * async generator instead of dragging a real CLI, an account and a network
 * into every run — which is what makes driver conformance testable at all.
 *
 * Shapes verified against @anthropic-ai/claude-agent-sdk 0.3.237 (sdk.d.ts), and
 * compared again with 0.3.334 on 2026-12-02: nothing read here was removed or
 * renamed, the SDK only added fields.
 */

/**
 * What `options.mcpServers` accepts, verified against sdk.d.ts: a record of
 * name → config, discriminated by `type`.
 */
export type McpServerConfig =
  | {
      readonly type: 'stdio'
      readonly command: string
      readonly args?: readonly string[]
      readonly env?: Readonly<Record<string, string>>
    }
  | {
      readonly type: 'http'
      readonly url: string
      readonly headers?: Readonly<Record<string, string>>
    }

export interface ContentBlock {
  readonly type: string
  readonly name?: string
  readonly input?: unknown
  readonly is_error?: boolean
  /**
   * What ties a result back to its call. A `tool_use` block carries `id`, the
   * matching `tool_result` carries `tool_use_id` — and a `tool_result` carries
   * NO name at all. Leaving both undeclared is what let `block.name` be read
   * off a result: it type-checked, returned undefined every time, and the
   * outcome of every tool call was silently lost.
   */
  readonly id?: string
  readonly tool_use_id?: string
  /** A `tool_result`'s payload: a string, or a list of text blocks. */
  readonly content?: unknown
}

export interface ModelUsageEntry {
  readonly inputTokens?: number
  readonly outputTokens?: number
}

export type SdkMessage =
  | {
      readonly type: 'stream_event'
      readonly session_id?: string
      readonly event: {
        readonly type: string
        readonly delta?: { readonly type?: string; readonly text?: string }
        readonly usage?: { readonly output_tokens?: number }
      }
    }
  | {
      readonly type: 'assistant'
      readonly session_id?: string
      readonly message?: { readonly content?: readonly ContentBlock[] }
    }
  | {
      readonly type: 'user'
      readonly session_id?: string
      readonly message?: { readonly content?: readonly ContentBlock[] }
    }
  | {
      /**
       * Session metadata. Consumed for three things: the CLI's version and what
       * the MCP servers are doing, which the CLI reports when a SESSION starts
       * (the only moment their state is knowable without opening a session just
       * to ask), and the live background tasks of `background_tasks_changed`,
       * which can come at any point of a turn, after a result included.
       */
      readonly type: 'system'
      readonly subtype?: string
      readonly session_id?: string
      /** What the CLI calls itself. The only place it says so. */
      readonly claude_code_version?: string
      /**
       * The SDK names it `mcp_servers` (0.3.237 and 0.3.334 alike, seen on a
       * real init message): read under this name it is never there, and the
       * health panel stays `unknown`. A known defect (ARCHITECTURE.md, Known defects).
       */
      readonly mcpServers?: readonly {
        readonly name: string
        readonly status?: string
        readonly error?: string
      }[]
      /**
       * `background_tasks_changed`: EVERY background task still live after
       * the change — a level, not an edge, so the last one read is the truth.
       * `ambient` marks a task that is not activity (a watcher, an auto-started
       * observer), which may live as long as the process.
       */
      readonly tasks?: readonly {
        readonly task_id?: string
        readonly task_type?: string
        readonly description?: string
        readonly ambient?: boolean
      }[]
    }
  | {
      readonly type: 'result'
      readonly subtype?: string
      readonly session_id?: string
      readonly duration_ms?: number
      readonly total_cost_usd?: number
      readonly usage?: {
        readonly input_tokens?: number
        readonly output_tokens?: number
        readonly cache_read_input_tokens?: number
        readonly cache_creation_input_tokens?: number
      }
      readonly modelUsage?: Readonly<Record<string, ModelUsageEntry>>
    }

/**
 * Anything the SDK yields. Deliberately NOT a member of `SdkMessage`: a
 * catch-all with `type: string` overlaps every literal and silently destroys
 * discrimination, so the union stays closed and unknown messages are filtered
 * out by `isKnownMessage` before the switch.
 */
export interface RawMessage {
  readonly type: string
  readonly session_id?: string
}

const KNOWN_TYPES = new Set(['stream_event', 'assistant', 'user', 'result', 'system'])

/** The SDK has forty-odd message types and gains more; we consume five. */
export function isKnownMessage(message: RawMessage): message is SdkMessage {
  return KNOWN_TYPES.has(message.type)
}

/** A user message as the SDK writes one to the CLI's stdin (`SDKUserMessage`). */
export interface SdkUserInput {
  readonly type: 'user'
  readonly session_id: string
  readonly parent_tool_use_id: null
  readonly message: {
    readonly role: 'user'
    readonly content: readonly { readonly type: 'text'; readonly text: string }[]
  }
}

export interface QueryParams {
  /**
   * Always a stream, never a string: handed a string, the SDK closes the
   * CLI's stdin at its first result, and drops without a word every answer it
   * still owes the CLI after that (see `ClaudeCodeDriver.runTurn`).
   */
  readonly prompt: AsyncIterable<SdkUserInput>
  readonly options?: Record<string, unknown>
}

export type QueryHandle = AsyncIterable<RawMessage> & { interrupt(): Promise<unknown> }

export type QueryFn = (params: QueryParams) => QueryHandle
