/**
 * The protocol between the server and the browser — the shapes that cross
 * the wire, declared once.
 *
 * Each of these used to be written twice, on either side, so that the web
 * package carried no server code; a test pinned the two copies together.
 * Declared here they are imported as TYPES only, which the compiler erases:
 * the shell's bundle still holds nothing of the server, and there is nothing
 * left to drift. The turn events are not here on purpose: the browser reads
 * the very events the engine emitted, relayed frame by frame, so their one
 * declaration is the driver contract's.
 */

/**
 * A signature the hub's façade asked for during a turn — the card the thread
 * keeps. The ceremony's page is the authority on what is being signed; this
 * is only the way to it, and when it lapses.
 */
export interface StoredSignature {
  readonly id: string
  readonly kind: 'consent' | 'grant'
  readonly url: string
  readonly expiresAt?: string
}

export interface StoredMessage {
  readonly id: string
  readonly role: 'user' | 'agent'
  readonly text: string
  readonly at: string
  readonly tools?: readonly { name: string; target?: string; ok?: boolean }[]
  /** Signatures its tools asked for, in the order they were asked. */
  readonly signatures?: readonly StoredSignature[]
  /** First agent message after Claude lost the resumed session; absent otherwise. */
  readonly contextLost?: boolean
  readonly stopped?: boolean
  readonly error?: string
  readonly usage?: { contextTokens?: number; outputTokens?: number }
  /** An agent message: the desk turn that wrote it. */
  readonly turn?: string
  /**
   * A user message posted while a turn was running: that turn's id.
   *
   * The message is filed the moment it is accepted, the answer it waited
   * behind only when that turn ends — so the file holds them in the wrong
   * order, and the store puts this one back after the answer when it reads.
   */
  readonly after?: string
}

export interface ConversationMeta {
  readonly id: string
  readonly title: string
  readonly updatedAt: string
  /** The CLI session this conversation resumes; absent once it has expired. */
  readonly sessionId?: string
  /**
   * Put away rather than deleted.
   *
   * A conversation nobody needs today is not a conversation nobody will want next month,
   * and the only tool for that was a delete that took the whole record with
   * it. Archiving hides it from the list and keeps every word.
   */
  readonly archived?: boolean
  /**
   * What the desk is doing for this conversation right now, when anything.
   *
   * Computed by the server per request, never stored: 'running' feeds the
   * working dot, 'waiting' the one that says the engine is blocked on a
   * person. Absent means at rest — the honest default for a listing that
   * mostly shows finished conversations.
   */
  readonly turn?: 'running' | 'waiting'
}

export interface Conversation extends ConversationMeta {
  readonly messages: readonly StoredMessage[]
}

/** Where an outbound MCP server was declared. Only `ui` is the shell's to change. */
export type McpSource = 'config' | 'plugin' | 'ui'

/** One outbound MCP server, as the browser may see it. */
export interface McpServerView {
  readonly name: string
  readonly source: McpSource
  /** The plugin that brought it, when one did. */
  readonly owner?: string
  readonly editable: boolean
  readonly transport: 'stdio' | 'http'
  /** The declaration itself, secrets masked. What the detail screen draws. */
  readonly config: Readonly<Record<string, unknown>>
  /**
   * A `ui` server whose name the config or a plugin has since taken.
   *
   * The write path refuses a collision, so this only happens when a file was
   * edited behind us — and a server silently doing nothing is exactly the
   * failure the layered merge exists to make visible.
   */
  readonly shadowed?: boolean
  /** The imported component whose program this server is, until the owner edits or removes it. */
  readonly fromComponent?: { readonly catalogue: string; readonly kind: string; readonly name: string }
}

/**
 * The folder fields of `GET /api/pages/index` (AD-38). `folders` lists every
 * folder that exists as a directory in some store, empty ones included, so a
 * folder with no page yet still shows; `writableFolders` is the subset where
 * a page or a folder may be written.
 */
export interface PageIndexFolders {
  readonly writableFolders: readonly string[]
  readonly folders: readonly string[]
  /** AD-40: the settings of each folder that has a file, keyed by logical folder; `{}` when none. */
  readonly folderSettings: Readonly<Record<string, FolderSettingsEntry>>
}

/** The six settings of a folder (AD-40); a key absent is a default. */
export interface FolderSettings {
  readonly title?: string
  readonly ico?: string
  readonly couleur?: string
  readonly app?: string
  readonly attachments?: boolean
  readonly page?: string
}
/** What the index carries: the settings and the revision of the file read. */
export type FolderSettingsEntry = FolderSettings & { readonly revision: string }

/** `PUT /api/folders/settings` `{path, settings, revision?}` → 200. */
export interface FolderSettingsRequest {
  readonly path: string
  readonly settings: FolderSettings
  readonly revision?: string
}
export interface FolderSettingsResponse {
  readonly settings: FolderSettings
  readonly revision: string
}

/** `POST /api/folders` `{path}` → 201 with the logical path made. */
export interface CreateFolderRequest {
  readonly path: string
}
export interface CreateFolderResponse {
  readonly path: string
}

/**
 * `POST /api/folders/rename` `{path, name}` → 200 (AD-39). `name` is the new
 * last segment; the folder keeps its parent.
 */
export interface RenameFolderRequest {
  readonly path: string
  readonly name: string
}
export interface RenameFolderResponse {
  /** The folder's new logical path. */
  readonly path: string
  /** Pages still holding a link to the old path (read-only store, failed write); the rename stands. */
  readonly unrewritten: number
}
