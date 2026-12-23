/**
 * The instance's own tools — the agent acting on the product that runs it.
 *
 * One registry, one dispatch, several ways in. A tool is a name, a schema, a
 * handler and nothing else; every surface that exposes it is generated from
 * the registry, so adding a tool is adding an entry. The target is always
 * IMPLICIT: a handler receives the user and conversation of the turn that
 * called it, resolved on this side — the model only ever handles meaning
 * (a title, an id), never an address. See DESIGN.md, "Shell tools".
 *
 * Two ways in, one dispatch:
 *
 * - IN-PROCESS — a driver that can host tools where this store lives calls
 *   the handle's `call` directly; the turn's context travels by closure and
 *   no token exists on that path at all.
 * - THE SOCKET — a unix socket speaking MCP (newline-delimited JSON-RPC),
 *   fronted by a generic stdio bridge the server writes. The bridge announces
 *   the turn's token; the token resolves, server-side, to the same context
 *   the closure would have carried. A unix socket rather than a port on the
 *   app: the app's listener is published through an ingress, and an organ
 *   only the agent may reach must not exist on the network at all.
 *
 * Both were measured before being committed to (spikes/shell-tools-transport):
 * engines respawn a stdio MCP server on every turn — resumed ones included —
 * so a per-turn token in the bridge's env is fresh by construction; engines
 * open SEVERAL socket connections per turn, so connections here are cheap and
 * carry no state beyond the token they announced; and a dead socket degrades
 * into "server failed" without hurting the turn.
 */

import { createHash, randomUUID, randomBytes } from 'node:crypto'
import { chmod, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { createServer, type Server, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ShellToolOutcome, ShellToolSpec, ShellToolsHandle } from '@antorfr/adestia-drivers'

import type { ConversationStore } from './conversations.js'
import { folderSettingsOf, writeFolderSettings } from './folder-settings.js'
import { parseFrontmatter } from './frontmatter.js'
import type { Answer } from './library-catalogues.js'
import { renameInstruction, type InstructionRenameContext } from './instruction-rename.js'
import type { LibraryService } from './library-service.js'
import { titleOf } from './pages.js'
import { listAll, type Store } from './stores.js'

const answerOf = (status: number, body: unknown): Answer => ({ status, body })

/** A failure worded for the AGENT — anything else is logged, not forwarded. */
class ShellToolError extends Error {}

interface ShellToolContext {
  readonly userId: string
  readonly conversationId: string
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/**
 * A ULID: 48 bits of milliseconds then 80 of randomness, Crockford base32.
 * Hand-rolled (26 lines beat a dependency): ids sort by creation time, which
 * is what makes them the instance's canonical format for page identity.
 */
export function ulid(now = Date.now()): string {
  const chars = new Array<string>(26)
  let time = now
  for (let index = 9; index >= 0; index -= 1) {
    chars[index] = CROCKFORD[time % 32]!
    time = Math.floor(time / 32)
  }
  let value = 0n
  for (const byte of randomBytes(10)) value = (value << 8n) | BigInt(byte)
  for (let index = 25; index >= 10; index -= 1) {
    chars[index] = CROCKFORD[Number(value & 31n)]!
    value >>= 5n
  }
  return chars.join('')
}

/** Renders in a tab and in a list row; anything longer is a paragraph. */
const MAX_TITLE = 120

/**
 * How many pages an answer carries before it becomes a corpus dump.
 *
 * The tool exists to REMOVE round trips, and an answer that costs more
 * context than the hunt it replaced has failed at its one job. Past this, it
 * says how many there are and what would narrow them — which is an answer.
 */
const MAX_ROWS = 60

/** Archived conversations listed at most; the rest is counted, not shown. */
const MAX_ARCHIVED_ROWS = 30

/** Named in the tool's own description, so the agent sees the canon. */
const TYPE_HINT = 'fiche, projet, tache, machine, espace, achat, savoir-faire, contact'

/** Case and accents removed — the corpus writes `idée`, the agent types `idee`. */
const fold = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const word = (value: string | undefined): string => fold(value ?? '')

/** A comma-separated filter: any of these matches, none of them means no filter. */
const alternatives = (value: string | undefined): string[] =>
  (value ?? '')
    .split(',')
    .map((item) => fold(item))
    .filter((item) => item !== '')

const list = (value: unknown): string =>
  Array.isArray(value) ? value.map((item) => text(item)).join(' ') : text(value)

/** Echoes the question back, so a thin answer is legible without scrolling up. */
const asked = (args: Readonly<Record<string, string>>): string => {
  const said = (['what', 'type', 'domain', 'status', 'store'] as const)
    .filter((key) => (args[key] ?? '').trim() !== '')
    .map((key) => `${key}=${args[key]!.trim()}`)
  return said.length > 0 ? ` for ${said.join(', ')}` : ''
}

interface RegisteredTool {
  readonly spec: ShellToolSpec
  /**
   * Returns the sentence the agent reads back. Throws `ShellToolError` for a
   * failure the agent should hear in its own words.
   */
  handler(ctx: ShellToolContext, args: Readonly<Record<string, string>>): Promise<string>
}

interface TokenEntry {
  readonly ctx: ShellToolContext
  readonly expiresAt: number
}

interface ShellToolsOptions {
  readonly dataDir: string
  readonly conversations: ConversationStore
  /**
   * The stores `find_pages` looks through, in precedence order. Absent — as
   * in a test that only exercises dispatch — the tool is still registered and
   * answers that this instance carries no memory, rather than throwing.
   */
  readonly stores?: readonly Store[]
  /**
   * The library (AD-56): the tools below are the buttons of the screen, on the
   * same service as its routes. Absent, they are not registered.
   */
  readonly library?: LibraryService
  /**
   * The owner's instruction zones, for `instruction_rename` (AD-compagnons-5):
   * read at each call because the active engine decides the zones. Absent, the
   * tool is not registered.
   */
  readonly instructions?: () => InstructionRenameContext
  /** Orders the answer the way the page list is ordered. */
  readonly locale?: string | undefined
  readonly log?: (message: string) => void
  /** Safety net only — the primary revocation is the turn settling. */
  readonly tokenTtlMs?: number
}

export class ShellToolsService {
  readonly #conversations: ConversationStore
  readonly #stores: readonly Store[]
  readonly #order: Intl.Collator
  readonly #log: (message: string) => void
  readonly #tokenTtlMs: number
  readonly #tools = new Map<string, RegisteredTool>()
  readonly #tokens = new Map<string, TokenEntry>()
  /** Conversations renamed this turn — compacted when their turn settles. */
  readonly #renamed = new Set<string>()
  readonly #connections = new Set<Socket>()
  #server: Server | undefined
  readonly socketPath: string
  readonly bridgePath: string

  constructor(options: ShellToolsOptions) {
    this.#conversations = options.conversations
    this.#stores = options.stores ?? []
    this.#order = new Intl.Collator(options.locale, { numeric: true })
    this.#log = options.log ?? (() => undefined)
    this.#tokenTtlMs = options.tokenTtlMs ?? 6 * 60 * 60 * 1000

    // A unix socket path is capped around 104 bytes on macOS (108 on Linux);
    // a data directory deep enough to cross that gets a stable short home in
    // the OS temp dir instead — hashed, so two instances never collide.
    const preferred = join(options.dataDir, 'shell-tools.sock')
    this.socketPath =
      Buffer.byteLength(preferred) <= 100
        ? preferred
        : join(
            tmpdir(),
            `adestia-${createHash('sha256').update(options.dataDir).digest('hex').slice(0, 8)}.sock`,
          )
    this.bridgePath = join(options.dataDir, 'shell-tools-bridge.mjs')

    this.#register({
      spec: {
        name: 'rename_conversation',
        description:
          'Rename the conversation this turn belongs to, so its title says what the conversation is about. The target is implicit: pass only the new title.',
        params: [
          {
            name: 'title',
            description: `New title for this conversation — short, specific, plain text (at most ${MAX_TITLE} characters).`,
          },
        ],
      },
      handler: async (ctx, args) => {
        const title = (args['title'] ?? '')
          .replace(/[\u0000-\u001F\u007F]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
        if (title === '') throw new ShellToolError('title must not be empty')
        if (title.length > MAX_TITLE) {
          throw new ShellToolError(
            `title is ${title.length} characters; the maximum is ${MAX_TITLE}`,
          )
        }
        const existing = await this.#conversations.read(ctx.userId, ctx.conversationId)
        if (!existing) throw new ShellToolError('this conversation no longer exists')
        await this.#conversations.rename(ctx.userId, ctx.conversationId, title)
        this.#renamed.add(`${ctx.userId}/${ctx.conversationId}`)
        return `Conversation renamed to "${title}".`
      },
    })

    this.#register({
      spec: {
        name: 'find_archived_conversations',
        description:
          'List the conversations the user has archived, most recent first. Use it when the user '
          + 'archived a conversation by mistake and asks for it back: it answers a line per '
          + 'conversation with its id, title and last activity. The id it gives is the one '
          + '`unarchive_conversation` takes.',
        params: [
          {
            name: 'what',
            description:
              'Words to find in the archived conversations\' titles — accents and case ignored, '
              + 'and EVERY word must match. Absent, every archived conversation is listed.',
            optional: true,
          },
        ],
      },
      handler: async (ctx, args) => {
        const archived = (await this.#conversations.list(ctx.userId, true)).filter((c) => c.archived)
        const what = (args['what'] ?? '').trim()
        if (archived.length === 0) return 'You have no archived conversation.'
        const words = fold(what).split(/\s+/).filter((w) => w !== '')
        const found = archived.filter((c) => {
          const title = fold(c.title)
          return words.every((w) => title.includes(w))
        })
        if (found.length === 0) {
          return `No archived conversation's title matches "${what}"; ${archived.length} are archived — call again without \`what\` to see them.`
        }
        const rows = found
          .slice(0, MAX_ARCHIVED_ROWS)
          .map((c) => `${c.id} — "${c.title}" — last activity ${c.updatedAt.slice(0, 10)}`)
        if (found.length > MAX_ARCHIVED_ROWS) rows.push(`… and ${found.length - MAX_ARCHIVED_ROWS} more`)
        return rows.join('\n')
      },
    })

    this.#register({
      spec: {
        name: 'unarchive_conversation',
        description:
          'Bring an archived conversation back into the user\'s list. Use it when the user '
          + 'archived a conversation by mistake and asks for it back. The id comes from '
          + '`find_archived_conversations`.',
        params: [
          {
            name: 'id',
            description: 'The conversation\'s id, as `find_archived_conversations` gave it.',
          },
        ],
      },
      handler: async (ctx, args) => {
        const id = (args['id'] ?? '').trim()
        const existing = await this.#conversations.read(ctx.userId, id)
        if (!existing) throw new ShellToolError(`no conversation of yours has the id "${id}"`)
        if (!existing.archived) {
          return `Conversation "${existing.title}" is not archived; it is already in the list.`
        }
        await this.#conversations.archive(ctx.userId, id, false)
        return `Conversation "${existing.title}" is back in the list.`
      },
    })

    this.#register({
      spec: {
        name: 'new_id',
        description:
          "Mint a unique id in this instance's canonical format (ULID: 26 characters, sortable by creation time). Use it whenever a page or record needs an id, unless the domain's own instructions define another scheme.",
        params: [],
      },
      handler: () => Promise.resolve(ulid()),
    })

    this.#register({
      spec: {
        name: 'find_pages',
        description:
          'Where a subject is written down. Searches every page\'s '
          + 'path, title, tags and frontmatter — and answers with a line per page: where it '
          + 'sits, what it is called, its type, its domain and its status. Answers WHERE, '
          + 'never what: it does not read a page and does not look inside one. To search '
          + 'page BODIES, keep using Grep; this is what saves you from guessing the folder, '
          + 'the store and the word a page happens to use before you can.',
        params: [
          {
            name: 'what',
            description:
              'Words to find in a page\'s title, path or tags — accents and case ignored, '
              + 'and EVERY word must match. Absent, every page is a candidate.',
            optional: true,
          },
          {
            name: 'type',
            description:
              `What the page IS, from its frontmatter: ${TYPE_HINT}… `
              + 'Several, comma-separated, widen the answer.',
            optional: true,
          },
          {
            name: 'domain',
            description:
              'The `domaine` the page declares. Several, comma-separated, widen the answer.',
            optional: true,
          },
          {
            name: 'status',
            description:
              'Where the page stands: en-cours, veille, clos… '
              + 'Several, comma-separated, widen the answer.',
            optional: true,
          },
          {
            name: 'store',
            description: 'Restrict to one store by id, when this instance composes several.',
            optional: true,
          },
        ],
      },
      handler: (_ctx, args) => this.#findPages(args),
    })

    this.#register({
      spec: {
        name: 'folder_settings',
        description:
          'Read or set the settings of a folder of the memory (title, icon, colour, plugin, '
          + 'attachments, landing page). `get` answers the settings and their `revision`. `set` '
          + 'changes ONLY the settings you pass, keeps the others, and removes one given as an '
          + 'empty string; pass the `revision` you read, and a folder changed since is refused. '
          + 'Settings only, never text.',
        params: [
          { name: 'action', description: '`get` or `set`.' },
          { name: 'folder', description: 'The folder, as its path in the memory (e.g. `projets/maison`).' },
          { name: 'title', description: 'The folder\'s title (set).', optional: true },
          { name: 'ico', description: 'The folder\'s icon (set).', optional: true },
          { name: 'couleur', description: 'The folder\'s colour, one of the palette\'s hues (set).', optional: true },
          { name: 'app', description: 'The plugin that holds this folder (set).', optional: true },
          { name: 'attachments', description: '`true` or `false` (set).', optional: true },
          { name: 'page', description: 'A `.md` page of this folder that opens it (set).', optional: true },
          { name: 'revision', description: 'The `revision` a `get` returned (set).', optional: true },
        ],
      },
      handler: (_ctx, args) => this.#folderSettings(args),
    })

    if (options.library) this.#registerLibraryTools(options.library)
    if (options.instructions) this.#registerInstructionTools(options.instructions)
  }

  /**
   * The library's tools (AD-56, AD-plugin-8). No gesture is reserved to the
   * person: the engine's posture (`open` or `ask`) decides whether a call asks,
   * as for every other tool. Each returns the route's JSON answer, or says the
   * route's refusal.
   */
  #registerLibraryTools(library: LibraryService): void {
    const said = (outcome: Answer): string => {
      const body = outcome.body === undefined ? '' : JSON.stringify(outcome.body)
      if (outcome.status >= 400) throw new ShellToolError(`refused (${outcome.status}): ${body}`)
      return body === '' ? `done (${outcome.status})` : body
    }
    const tool = (
      name: string,
      description: string,
      params: ShellToolSpec['params'],
      handler: (args: Readonly<Record<string, string>>) => Promise<Answer>,
    ): void => {
      this.#register({ spec: { name, description, params }, handler: async (_ctx, args) => said(await handler(args)) })
    }
    const catalogue = { name: 'catalogue', description: 'The catalogue id, as `library_catalogues` lists it.' }
    const kind = {
      name: 'kind',
      description: 'The component kind: `plugin`, `skill`, `agent` or `instruction`.',
    }
    const name = { name: 'name', description: 'The component name, as `library_components` lists it.' }
    const flag = (value: string | undefined): boolean | undefined =>
      value === undefined || value.trim() === '' ? undefined : value.trim() === 'true' ? true : value.trim() === 'false' ? false : undefined
    const flagged = (value: string | undefined, label: string): void => {
      if (value !== undefined && value.trim() !== '' && flag(value) === undefined) {
        throw new ShellToolError(`${label} must be "true" or "false"`)
      }
    }

    tool(
      'library_catalogues',
      'List the catalogues of plugins, skills and agents this instance can import from, with their address, branch and whether updates install by themselves. Never returns a token.',
      [],
      async () => {
        const overview = await library.overview()
        const body = overview.body as { catalogues: unknown }
        return answerOf(200, { catalogues: body.catalogues })
      },
    )
    tool(
      'library_components',
      'List what one catalogue offers (plugins, skills, agents, instructions), each with its members, whether it is already imported and whether a file of the owner holds a member\'s name. Fetches the catalogue when it was never fetched.',
      [catalogue],
      (args) => library.components(args['catalogue'] ?? ''),
    )
    tool(
      'library_import',
      'Import one component of a catalogue into the workspace: its files are unpacked where the engine reads them, pinned to the commit just fetched, and what it depends on is installed with it (the answer\'s `pass` says what). Importing a dependency that came by itself makes it yours. Refused when a file of the owner holds a name, or when it is already imported. A program the component brings (an MCP server that would run on this machine) stays off unless named in `programs`; one whose name is taken is reported in the answer, the component being imported without it.',
      [
        catalogue,
        kind,
        name,
        {
          name: 'programs',
          description: 'Comma-separated server names of the component\'s programs to authorise with the import, as `library_components` lists them.',
          optional: true,
        },
      ],
      (args) => {
        const programs = (args['programs'] ?? '')
          .split(',')
          .map((entry) => entry.trim())
          .filter((entry) => entry !== '')
        return library.import(args['catalogue'] ?? '', args['kind'] ?? '', args['name'] ?? '', programs.length > 0 ? { programs } : {})
      },
    )
    tool(
      'library_program_set',
      'Authorise or withdraw one program of an imported component: an MCP server the component brings, which runs on this machine with the owner\'s rights only once authorised. Authorising writes it among the MCP servers; withdrawing takes it and its files away. Refused when a server of that name already exists, or when the declaration is unreadable.',
      [
        catalogue,
        kind,
        name,
        { name: 'server', description: 'The program\'s server name, as `library_components` lists it.' },
        { name: 'authorised', description: '`true` to authorise, `false` to withdraw.' },
      ],
      (args) => {
        flagged(args['authorised'], 'authorised')
        const authorised = flag(args['authorised'])
        if (authorised === undefined) throw new ShellToolError('authorised must be "true" or "false"')
        return library.setProgram(args['catalogue'] ?? '', args['kind'] ?? '', args['name'] ?? '', args['server'] ?? '', authorised)
      },
    )
    tool(
      'library_tree',
      'Read the dependency tree of a component: what its plugin dependencies, its agents\' `skills:` and its skills\' `agent:` resolve to (present, yours, conflict, arrive, missing), and for an imported one what needs it. A component not yet imported gives the tree its import would bring.',
      [catalogue, kind, name],
      (args) => library.tree(args['catalogue'] ?? '', args['kind'] ?? '', args['name'] ?? ''),
    )
    tool(
      'library_check',
      'Look for updates now: every catalogue is fetched and compared with what was imported. Without `catalogue`, `kind` and `name`, all catalogues; with the three, the catalogue of that import. Answers what `library_catalogues` does, each import with its `state` (`update` when a candidate waits) and its `candidate` (members added, changed, removed; dependencies that arrive or leave; programs gained or changed; conflicts), `checkedAt`, and the catalogues that did not answer.',
      [
        { name: 'catalogue', description: 'The catalogue id of one import to look for; omit to look at everything.', optional: true },
        { name: 'kind', description: 'The kind of that import.', optional: true },
        { name: 'name', description: 'The name of that import.', optional: true },
      ],
      (args) => {
        const given = [args['catalogue'], args['kind'], args['name']].map((value) => value?.trim() ?? '')
        if (given.every((value) => value === '')) return library.check()
        if (given.some((value) => value === '')) throw new ShellToolError('catalogue, kind and name go together: give all three or none')
        return library.check({ catalogue: given[0] as string, kind: given[1] as string, name: given[2] as string })
      },
    )
    tool(
      'library_update',
      'Read what a waiting update would change in an imported component: the candidate (members added, changed, removed; dependencies that arrive or leave; programs gained or changed; conflicts) and, per file, the unified difference (a binary file reads `binary`). With `of` set to `last`, what the last installed update changed instead. Refused when no update waits.',
      [catalogue, kind, name, { name: 'of', description: '`last` for the change the last update made; omit for the waiting update.', optional: true }],
      (args) => {
        const of = args['of']?.trim()
        if (of !== undefined && of !== '' && of !== 'last') throw new ShellToolError('of must be "last" or omitted')
        return library.update(args['catalogue'] ?? '', args['kind'] ?? '', args['name'] ?? '', of === '' ? undefined : of)
      },
    )
    tool(
      'library_apply',
      'Install the waiting update of an imported component: the new files replace the old, the files of removed members go, a program whose command changed is switched off again and a new one stays off, dependencies are settled. Refused (409) while an update would take a name of the owner\'s file or change a member another component shares; an unreachable repository leaves the old version in place (502).',
      [catalogue, kind, name],
      (args) => library.apply(args['catalogue'] ?? '', args['kind'] ?? '', args['name'] ?? ''),
    )
    tool(
      'library_removal',
      'Read what removing an imported component would do: with `dependencies` `remove`, which components leave with it and which stay (and who needs them); with `keep`, which dependencies stay, now yours. `blockedBy` names what refuses the removal: a component or a file of the owner that links to it.',
      [catalogue, kind, name],
      (args) => library.removal(args['catalogue'] ?? '', args['kind'] ?? '', args['name'] ?? ''),
    )
    tool(
      'library_remove',
      'Remove an imported component: every file it landed goes. `dependencies` `remove` also removes the dependencies that came with it and nothing else needs; `keep` (the default) keeps them, now yours. Refused (in-use, with `by`) while a component or a file of the owner links to what would go.',
      [catalogue, kind, name, { name: 'dependencies', description: '`remove` or `keep` (default `keep`).', optional: true }],
      (args) => {
        const mode = args['dependencies']?.trim()
        if (mode !== undefined && mode !== '' && mode !== 'remove' && mode !== 'keep') {
          throw new ShellToolError('dependencies must be "remove" or "keep"')
        }
        return library.remove(args['catalogue'] ?? '', args['kind'] ?? '', args['name'] ?? '', mode === '' ? undefined : mode)
      },
    )
    tool(
      'library_catalogue_add',
      'Declare a catalogue: a git repository and the ref (branch or tag) to read. The ref has no default. `autoUpdate` is "true" or "false" (default false).',
      [
        { name: 'repo', description: 'The repository address.' },
        { name: 'ref', description: 'The branch or tag to read.' },
        { name: 'token', description: 'An access token for a private repository.', optional: true },
        { name: 'autoUpdate', description: '`true` to install updates by itself; default `false`.', optional: true },
      ],
      async (args) => {
        flagged(args['autoUpdate'], 'autoUpdate')
        const auto = flag(args['autoUpdate'])
        return library.addCatalogue({
          repo: args['repo'],
          ref: args['ref'],
          ...(args['token'] !== undefined ? { token: args['token'] } : {}),
          ...(auto !== undefined ? { autoUpdate: auto } : {}),
        })
      },
    )
    tool(
      'library_catalogue_remove',
      'Remove a declared catalogue. Refused while a component imported from it is still there.',
      [{ name: 'id', description: 'The catalogue id.' }],
      (args) => library.removeCatalogue(args['id'] ?? ''),
    )
    tool(
      'library_catalogue_set',
      'Set whether a catalogue installs its updates by itself.',
      [
        { name: 'id', description: 'The catalogue id.' },
        { name: 'autoUpdate', description: '`true` or `false`.' },
      ],
      (args) => {
        flagged(args['autoUpdate'], 'autoUpdate')
        return library.setCatalogue(args['id'] ?? '', { autoUpdate: flag(args['autoUpdate']) })
      },
    )
  }

  /** `instruction_rename` (AD-compagnons-5): the route's rename, its answer carrying the mentions. */
  #registerInstructionTools(context: () => InstructionRenameContext): void {
    this.#register({
      spec: {
        name: 'instruction_rename',
        description:
          'Rename one of the owner\'s own agents, skills or rules: the file (for a skill, its folder; for an agent or a skill, its `name` too; a rule keeps every byte) . Other files are never rewritten; the answer lists those that still name the old one (`mentions`, `total`) so you can tell the owner. Refused when the name is taken or the file is delivered by the product.',
        params: [
          { name: 'path', description: 'The workspace path of the agent or rule file, or of the skill\'s SKILL.md, as the instructions list gives it.' },
          { name: 'name', description: 'The new name; it is turned into a slug.' },
        ],
      },
      handler: async (_ctx, args) => {
        const outcome = await renameInstruction(context(), args['path'] ?? '', args['name'])
        const body = outcome.body === undefined ? '' : JSON.stringify(outcome.body)
        if (outcome.status >= 400) throw new ShellToolError(`refused (${outcome.status}): ${body}`)
        return body
      },
    })
  }

  /** `folder_settings`: the route's rules, through the module that owns them. */
  async #folderSettings(args: Readonly<Record<string, string>>): Promise<string> {
    if (this.#stores.length === 0) return 'This instance carries no memory.'
    const folder = (args['folder'] ?? '').trim().replace(/^\/+|\/+$/g, '')
    const action = (args['action'] ?? '').trim()
    if (action !== 'get' && action !== 'set') throw new ShellToolError('action must be "get" or "set"')
    if (folder === '') throw new ShellToolError('folder is required')

    const show = (settings: object, revision: string | undefined): string =>
      JSON.stringify({ folder, settings, ...(revision === undefined ? {} : { revision }) })

    const current = (await folderSettingsOf(this.#stores, [folder]))[folder]
    if (action === 'get') {
      if (!current) {
        const probe = await writeFolderSettings(this.#stores, { path: folder, settings: {}, revision: '-' })
        if (!probe.ok && probe.status === 404) throw new ShellToolError('no such folder')
        return show({}, undefined)
      }
      const { revision, ...settings } = current
      return show(settings, revision)
    }

    const { revision: read, ...kept } = current ?? { revision: undefined }
    const next: Record<string, unknown> = { ...kept }
    for (const key of ['title', 'ico', 'couleur', 'app', 'page'] as const) {
      const value = args[key]
      if (value === undefined) continue
      if (value.trim() === '') delete next[key]
      else next[key] = value
    }
    const attachments = args['attachments']
    if (attachments !== undefined) {
      if (attachments.trim() === '') delete next['attachments']
      else if (attachments === 'true' || attachments === 'false') next['attachments'] = attachments === 'true'
      else throw new ShellToolError('attachments must be "true" or "false"')
    }
    const done = await writeFolderSettings(this.#stores, {
      path: folder,
      settings: next,
      ...((args['revision'] ?? read) === undefined ? {} : { revision: args['revision'] ?? read }),
    })
    if (!done.ok) {
      throw new ShellToolError(
        done.status === 409
          ? `refused: the settings changed since they were read — get them again (revision ${done.revision ?? 'none'})`
          : `refused: ${done.error}`,
      )
    }
    return show(done.settings, done.revision)
  }

  /**
   * The index, filtered and rendered flat.
   *
   * Every file is read on every call, exactly as `/api/pages/index` does — a
   * measured 10 ms at 200 pages. Caching it is that index's debt to pay (see
   * DESIGN.md), and paying it in a second place here is how two answers start
   * disagreeing about the same corpus.
   */
  async #findPages(args: Readonly<Record<string, string>>): Promise<string> {
    if (this.#stores.length === 0) return 'This instance carries no memory to search.'

    const only = word(args['store'])
    if (only !== '' && !this.#stores.some((store) => fold(store.id) === only)) {
      throw new ShellToolError(
        `no store named "${args['store']}" — this instance carries: `
          + this.#stores.map((store) => store.id).join(', '),
      )
    }

    const terms = fold(args['what'] ?? '')
      .split(/\s+/)
      .filter((term) => term !== '')
    const types = alternatives(args['type'])
    const domains = alternatives(args['domain'])
    const states = alternatives(args['status'])
    const { entries } = await listAll(this.#stores, { keep: (name) => name.endsWith('.md') })
    const rows: { path: string; store: string; cells: string[] }[] = []
    for (const entry of entries) {
      if (only !== '' && fold(entry.store.id) !== only) continue

      const markdown = await readFile(entry.file, 'utf8').catch(() => '')
      const fields = parseFrontmatter(markdown)
      const title = titleOf(markdown, entry.path)
      const type = text(fields['type'])
      // `domaine` is the corpus's word and `status` is already English: the
      // engine accepts the history it has, the skill teaches the canon.
      const domain = text(fields['domaine'] ?? fields['domain'])
      const status = text(fields['status'] ?? fields['statut'])

      if (types.length > 0 && !types.includes(fold(type))) continue
      if (domains.length > 0 && !domains.includes(fold(domain))) continue
      if (states.length > 0 && !states.includes(fold(status))) continue

      if (terms.length > 0) {
        const hay = fold([entry.path, title, list(fields['tags'])].join(' '))
        if (!terms.every((term) => hay.includes(term))) continue
      }

      rows.push({
        path: entry.path,
        store: entry.store.id,
        cells: [entry.path, title, type, domain, status].filter((cell) => cell !== ''),
      })
    }

    if (rows.length === 0) {
      return (
        `No page matches${asked(args)}.`
        + ' Nothing was searched INSIDE the pages — for that, Grep.'
      )
    }

    rows.sort((a, b) => this.#order.compare(a.path, b.path))
    const shown = rows.slice(0, MAX_ROWS)

    // The store is named on every line only when the answer actually MIXES
    // them. Repeating one id down eleven identical rows is the kind of column
    // that costs the context this tool exists to save.
    const stores = new Set(shown.map((row) => row.store))
    const single = this.#stores.length > 1 && stores.size === 1 ? [...stores][0] : undefined
    const from = single !== undefined ? ` in ${single}` : ''

    const head =
      rows.length > shown.length
        ? `${rows.length} pages${asked(args)}${from}, first ${MAX_ROWS}`
          + ' — narrow with type, domain or status.'
        : `${rows.length} page${rows.length > 1 ? 's' : ''}${asked(args)}${from}.`
    return [
      head,
      ...shown.map((row) =>
        `${stores.size > 1 ? `[${row.store}] ` : ''}${row.cells.join(' · ')}`,
      ),
    ].join('\n')
  }

  #register(tool: RegisteredTool): void {
    this.#tools.set(tool.spec.name, tool)
  }

  /**
   * The registry, for a surface that describes it rather than calls it.
   *
   * The registry is already the single source every transport is derived from;
   * the shell's self-introduction is one more reader, and reading it here is
   * what keeps the prose from listing a tool this instance does not register.
   */
  specs(): readonly ShellToolSpec[] {
    return [...this.#tools.values()].map((tool) => tool.spec)
  }

  /** Opens the socket and writes the bridge. Idempotent per process life. */
  async start(): Promise<void> {
    if (this.#server) return
    await mkdir(join(this.bridgePath, '..'), { recursive: true })
    // The bridge carries NO secret — socket path and token travel in the
    // child's env — so its mode can be the default and its content stable.
    await writeFile(this.bridgePath, BRIDGE_SOURCE)
    // A stale socket file from a previous life refuses the new listener.
    await unlink(this.socketPath).catch(() => undefined)

    const server = createServer((connection) => this.#serve(connection))
    this.#server = server
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(this.socketPath, () => {
        server.removeListener('error', reject)
        resolve()
      })
    })
    // Belt to the socket's braces: same host, same user is the trust boundary.
    await chmod(this.socketPath, 0o600).catch(() => undefined)
  }

  async close(): Promise<void> {
    const server = this.#server
    this.#server = undefined
    for (const connection of this.#connections) connection.destroy()
    this.#connections.clear()
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()))
    await unlink(this.socketPath).catch(() => undefined)
  }

  /**
   * Mints this turn's handle. Deliberately NO rotation: a message queued
   * while a turn runs mints its own handle, and retiring the running turn's
   * token then would break a tool call mid-flight. The desk merges a queue
   * into one turn that keeps only the LAST spec, so a queued handle that
   * never runs is simply never released — the TTL (and the purge here) is
   * what makes that a non-event rather than a leak.
   */
  handleFor(ctx: ShellToolContext): ShellToolsHandle {
    const now = Date.now()
    for (const [token, entry] of this.#tokens) {
      if (entry.expiresAt < now) this.#tokens.delete(token)
    }

    const token = randomUUID()
    this.#tokens.set(token, { ctx, expiresAt: now + this.#tokenTtlMs })

    return {
      socketPath: this.socketPath,
      token,
      bridgePath: this.bridgePath,
      tools: [...this.#tools.values()].map((tool) => tool.spec),
      call: (name, args) => this.dispatch(ctx, name, args),
    }
  }

  /**
   * The turn settled: the token dies, and a conversation renamed during the
   * turn is compacted NOW — after the finish closure's own appends, and under
   * the desk's serialization, so the rewrite races nothing of this turn's.
   */
  async release(handle: ShellToolsHandle): Promise<void> {
    const entry = this.#tokens.get(handle.token)
    this.#tokens.delete(handle.token)
    if (!entry) return
    const key = `${entry.ctx.userId}/${entry.ctx.conversationId}`
    if (this.#renamed.delete(key)) {
      await this.#conversations
        .compact(entry.ctx.userId, entry.ctx.conversationId)
        .catch(() => undefined)
    }
  }

  /** The one dispatch — the in-process path and the socket both end here. */
  async dispatch(
    ctx: ShellToolContext,
    name: string,
    args: Readonly<Record<string, unknown>>,
  ): Promise<ShellToolOutcome> {
    const tool = this.#tools.get(name)
    if (!tool) return { ok: false, error: `unknown tool "${name}"` }

    const picked: Record<string, string> = {}
    for (const param of tool.spec.params) {
      const value = args[param.name]
      if (value === undefined || value === null) {
        if (!param.optional) return { ok: false, error: `parameter "${param.name}" is required` }
        continue
      }
      if (typeof value !== 'string') {
        return { ok: false, error: `parameter "${param.name}" must be a string` }
      }
      picked[param.name] = value
    }

    try {
      return { ok: true, text: await tool.handler(ctx, picked) }
    } catch (error) {
      if (error instanceof ShellToolError) return { ok: false, error: error.message }
      // Anything else is the instance's problem, not the agent's prompt.
      this.#log(`shell tool "${name}" failed: ${(error as Error).message}`)
      return { ok: false, error: `tool "${name}" failed on the server` }
    }
  }

  #resolve(token: string | undefined): ShellToolContext | undefined {
    if (!token) return undefined
    const entry = this.#tokens.get(token)
    if (!entry) return undefined
    if (entry.expiresAt < Date.now()) {
      this.#tokens.delete(token)
      return undefined
    }
    return entry.ctx
  }

  /**
   * One socket connection: newline-delimited JSON-RPC, the MCP subset a tool
   * server needs. Engines open several connections per turn (measured), so a
   * connection holds nothing but the token its bridge announced.
   */
  #serve(connection: Socket): void {
    this.#connections.add(connection)
    let token: string | undefined
    let buffer = ''

    const reply = (id: unknown, result: unknown): void => {
      connection.write(`${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`)
    }

    const handle = async (message: {
      id?: unknown
      method?: string
      params?: {
        protocolVersion?: string
        token?: string
        name?: string
        arguments?: Record<string, unknown>
      }
    }): Promise<void> => {
      switch (message.method) {
        case 'bridge/hello':
          token = typeof message.params?.token === 'string' ? message.params.token : undefined
          return
        case 'initialize':
          return reply(message.id, {
            protocolVersion: message.params?.protocolVersion ?? '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: { name: 'adestia', version: '1' },
          })
        case 'notifications/initialized':
          return
        case 'tools/list':
          return reply(message.id, {
            tools: [...this.#tools.values()].map(({ spec }) => ({
              name: spec.name,
              description: spec.description,
              inputSchema: {
                type: 'object',
                properties: Object.fromEntries(
                  spec.params.map((param) => [
                    param.name,
                    { type: 'string', description: param.description },
                  ]),
                ),
                required: spec.params.filter((param) => !param.optional).map((param) => param.name),
              },
            })),
          })
        case 'tools/call': {
          const ctx = this.#resolve(token)
          // Worded for the agent: `isError` reaches the model, a JSON-RPC
          // error reaches a log nobody watches mid-turn.
          const outcome = ctx
            ? await this.dispatch(ctx, message.params?.name ?? '', message.params?.arguments ?? {})
            : { ok: false as const, error: 'this turn\'s token is unknown or expired' }
          return reply(message.id, {
            content: [{ type: 'text', text: outcome.ok ? outcome.text : outcome.error }],
            ...(outcome.ok ? {} : { isError: true }),
          })
        }
        default:
          // `ping` and whatever else a client sends with an id: answer rather
          // than stall a handshake on a method a tool server does not care about.
          if (message.id !== undefined) reply(message.id, {})
      }
    }

    connection.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      let newline = buffer.indexOf('\n')
      while (newline !== -1) {
        const line = buffer.slice(0, newline)
        buffer = buffer.slice(newline + 1)
        newline = buffer.indexOf('\n')
        if (line.trim() === '') continue
        try {
          void handle(JSON.parse(line) as Parameters<typeof handle>[0])
        } catch {
          this.#log('shell tools socket: unparseable frame dropped')
        }
      }
    })
    connection.on('error', () => connection.destroy())
    connection.on('close', () => this.#connections.delete(connection))
  }
}

/**
 * The generic bridge, embedded rather than shipped as an asset: the server
 * writes it under its own data directory at start, which keeps the path real
 * in every deployment — compiled, dev server, container — without asking the
 * build system to carry a loose file. It knows nothing about MCP: it
 * announces the turn's token, then pipes bytes.
 */
const BRIDGE_SOURCE = `// The Adestia stdio<->socket bridge. Written by the server at start; carries
// no secret (socket path and turn token arrive in this process's env).
import { connect } from 'node:net'

const socket = process.env.ADESTIA_TOOLS_SOCKET
if (!socket) {
  console.error('adestia bridge: ADESTIA_TOOLS_SOCKET is not set')
  process.exit(2)
}

const conn = connect(socket)

conn.on('connect', () => {
  conn.write(
    JSON.stringify({
      jsonrpc: '2.0',
      method: 'bridge/hello',
      params: { token: process.env.ADESTIA_TOOLS_TOKEN ?? null },
    }) + '\\n',
  )
  process.stdin.pipe(conn)
  conn.pipe(process.stdout)
})

conn.on('error', (error) => {
  // Loud, so the engine reports a failed server instead of hanging on a pipe.
  console.error('adestia bridge: socket unreachable: ' + error.message)
  process.exit(1)
})

conn.on('close', () => process.exit(0))
process.stdin.on('end', () => process.exit(0))
`
