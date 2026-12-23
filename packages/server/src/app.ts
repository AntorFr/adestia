/**
 * The Fastify application.
 *
 * One rule governs this file: **there is a single spawn site.** Every agent
 * turn — chat, scheduled, delegated over MCP, a callback's wake — goes through
 * the desk built here, so the driver's env contract, the concurrency cap, the
 * preamble and the transcript are applied once. The predecessor had two spawn
 * paths and forgetting one broke a whole channel silently for days; this
 * file had two as well for a while, and the preamble had to be added twice.
 */

import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify'
import type { AskDesk, Driver, DriverDescriptor } from '@antorfr/adestia-drivers'

import { isPublicRoute, resolveIdentity, type Identity } from './auth.js'
import { AttachmentInbox } from './attachments.js'
import { BackgroundReach } from './background.js'
import { ConversationStore } from './conversations.js'
import { ConfigError, type AdestiaConfig } from './config.js'
import { registerCallback } from './routes/callback.js'
import { DelegationChannel } from './delegations.js'
import type { DiscoveredPlugin, DiscoveryProblem } from './extensions.js'
import { McpStore } from './mcp-store.js'
import { McpSignIn } from './mcp-signin.js'
import { registerOidc } from './routes/oidc.js'
import { registerMcp } from './routes/mcp.js'
import { registerFiles } from './routes/files.js'
import { registerPages } from './routes/pages.js'
import { registerSchedule } from './routes/schedule.js'
import { registerArming } from './routes/arming.js'
import { registerConversations } from './routes/conversations.js'
import { identityOf } from './routes/identity.js'
import { registerInstance, type SkinPayload } from './routes/instance.js'
import { registerInstructions } from './routes/instructions.js'
import { registerInstructionCatalogues } from './routes/instruction-catalogues.js'
import { LibraryStore } from './library-store.js'
import { engineOf, heldAbove, LibraryService } from './library-service.js'
import { registerLibrary } from './routes/library.js'
import { outboundServersOf, registerMcpServers } from './routes/mcp-servers.js'
import { registerTurns, type ShellToolsPort, type UserTokens } from './routes/turns.js'
import { registerUpload } from './routes/upload.js'
import { foreignRoots, pagesService, resolveStores } from './stores.js'
import { registerRestart } from './routes/restart.js'
import { registerPlugins } from './routes/plugins.js'
import { registerSettings } from './routes/settings.js'
import { registerEvents } from './routes/watch.js'
import { mountPluginApis } from './routes/plugin-host.js'
import { ArmingFlows, SecretStore } from './secrets.js'
import { registerStatic } from './routes/static.js'
import { buildDesk } from './desk.js'
import { makeRunUnattended } from './unattended.js'
import { registerDelegations } from './routes/delegations.js'
import { baseManifest, withInstanceName, type WebManifest } from './webmanifest.js'

// Public response type exposed through the server's package index.
export type { SkinPayload } from './routes/instance.js'

declare module 'fastify' {
  interface FastifyInstance {
    /**
     * The app's own unattended turn function, exposed on the instance so
     * `start()` can hand it to the clock without a second construction path.
     */
    adestiaRunTurn: (prompt: string) => Promise<void>
  }
}

export interface AppDependencies {
  /** Test seam: the changelog `/api/instance` reads its version from. */
  readonly changelogPath?: string | undefined
  readonly config: AdestiaConfig
  readonly driver: Driver
  readonly plugins: readonly DiscoveredPlugin[]
  readonly pluginProblems: readonly DiscoveryProblem[]
  /** The plugins folder, resolved; named on the Plugins screen. */
  readonly pluginsDir?: string | undefined
  /**
   * Per-user tokens, when the instance keeps them.
   *
   * Present only in `oidc` mode with a rebound audience configured. Its
   * absence is what makes a turn have no caller, and therefore no reach into
   * anybody's own data — `background`-flagged servers excepted, which the
   * background minter opens to the clock's and a callback's turns.
   */
  readonly userTokens?: UserTokens
  /** Where the app says what deserves an operator's eye. Boot's logger. */
  readonly log?: (message: string) => void
  /** Built shell bundle. Absent in dev, where Vite serves it and proxies here. */
  readonly webRoot?: string | undefined
  /** Injected in tests; production stores secrets under the data directory. */
  readonly secrets?: SecretStore
  /**
   * The servers the shell itself wrote. Injected the way `secrets` is.
   *
   * Handed in rather than built here whenever the process already holds one:
   * `start()` keeps the very same instance in the driver's hands, so a server
   * added from a browser is wired on the next turn instead of the next boot.
   */
  readonly mcpStore?: McpStore
  /** Declared instruction catalogues; injected in tests like `mcpStore`. */
  readonly instructionCatalogues?: LibraryStore
  /** The library's service, shared with `start()` (boot re-landing, agent tools); built bare when absent. */
  readonly library?: LibraryService
  readonly mcpSignIn?: McpSignIn
  /**
   * Where the engine's questions wait, in `ask` posture. Absent in `open`,
   * where nothing ever asks and the answer route is not mounted at all.
   */
  readonly asks?: AskDesk
  /**
   * The instance's own tools (`shell-tools.ts`), started by `start()` and
   * injected: the service listens on a unix socket, and an app built bare —
   * every test — must not open one as a side effect. Absent, a chat turn
   * simply carries no tools, the way a scheduled turn always does.
   */
  readonly shellTools?: ShellToolsPort
  /** The active skin, when the configured one was found on disk. */
  readonly skin?: { readonly id: string; readonly dir: string; readonly manifest: SkinPayload }
  /**
   * The merged web app manifest. Built at boot rather than per request: the
   * skin's fragment is read from disk once, and the fields it declared off
   * contract are reported there, with the rest of the extension problems.
   */
  readonly webManifest?: WebManifest | undefined
  /**
   * The config file this instance booted from, so the settings screen can
   * read and rewrite it.
   *
   * Absent in tests that build the app bare, and absent is a decision rather
   * than a gap: no path, no settings route, and a shell that asks gets the
   * same 404 the other capability-gated routes give. An app with no file
   * behind it must not offer a form that writes somewhere invented.
   */
  readonly configPath?: string | undefined
  /**
   * Asks whoever owns the boot loop for a fresh instance.
   *
   * Absent everywhere the loop does not exist — `start()` on its own, and
   * every test that builds the app bare — and the route is then not mounted
   * at all. A button that promised a restart nobody would perform is worse
   * than no button.
   */
  readonly restart?: (() => void) | undefined
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

function headerValue(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value
  const one = first?.split(',')[0]?.trim()
  return one === undefined || one === '' ? undefined : one
}

/**
 * True when a state-changing request was issued by a page of another site.
 *
 * `Origin` is compared with the host being served (`X-Forwarded-Host` when a
 * proxy sets it, else `Host`); without `Origin`, the browser's own
 * `Sec-Fetch-Site` decides. A request carrying neither (tools, `/mcp` and
 * `/callback` peers) is not a browser page and passes. Not a CSRF token, not
 * a `Host` check (DNS rebinding stays a known posture defect).
 */
function isCrossSiteWrite(request: FastifyRequest): boolean {
  if (SAFE_METHODS.has(request.method)) return false
  const origin = headerValue(request.headers.origin)
  if (origin !== undefined) {
    const served = headerValue(request.headers['x-forwarded-host']) ?? headerValue(request.headers.host)
    let originHost: string
    try {
      originHost = new URL(origin).host
    } catch {
      return true // `null` or garbage: a sandboxed or opaque origin
    }
    return served === undefined || originHost.toLowerCase() !== served.toLowerCase()
  }
  const site = headerValue(request.headers['sec-fetch-site'])
  return site === 'cross-site'
}

/** Refuses writes triggered from another site, before any route or session runs. */
function installOriginGuard(app: FastifyInstance): void {
  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!isCrossSiteWrite(request)) return undefined
    await reply.code(403).send({ error: 'cross-site request refused' })
    return reply
  })
}

/** The gate: every route mounted after this is behind the identity check. */
function installIdentityGate(
  app: FastifyInstance,
  config: AdestiaConfig,
  shellPaths: ReadonlySet<string>,
): void {
  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const path = request.url.split('?')[0] ?? request.url
    if (isPublicRoute(path)) return
    // The shell itself, under OIDC: the sign-in and refused screens ARE the
    // shell, so it must load before there is a session. Exact paths read from
    // the bundle at boot, GET/HEAD only; everything else stays gated.
    if (
      config.auth.mode === 'oidc' &&
      (request.method === 'GET' || request.method === 'HEAD') &&
      shellPaths.has(path)
    ) {
      return
    }

    const outcome = resolveIdentity(
      {
        headers: request.headers as Record<string, string | string[] | undefined>,
        session: (request as FastifyRequest & { session?: { identity?: Identity } }).session,
      },
      config.auth,
    )
    if (!outcome.ok) {
      /*
       * A person opening the page gets SENT to sign in; anything else gets the
       * refusal as JSON.
       *
       * This path never ran while the instance sat behind a reverse proxy that
       * authenticated for it: the proxy bounced the browser and Adestia only
       * ever saw requests that already had an identity. Becoming an OIDC
       * client means owning that bounce — otherwise a person typing the
       * address lands on `{"error":"not signed in"}`, which is a correct
       * answer to a question they did not ask.
       *
       * Narrow on purpose: only a GET that asks for a document. A fetch from
       * the already-loaded shell must keep receiving its 401, or the front
       * would parse a login page as data and report something absurd.
       */
      const wantsDocument =
        request.method === 'GET' && String(request.headers.accept ?? '').includes('text/html')
      if (wantsDocument && config.auth.mode === 'oidc') {
        await reply.redirect(`/auth/login?returnTo=${encodeURIComponent(request.url)}`)
        return reply
      }
      await reply.code(outcome.status).send({ error: outcome.reason })
      return reply
    }
    ;(request as FastifyRequest & { identity: Identity }).identity = outcome.identity
    return undefined
  })
}

/**
 * The URL paths of the built shell: `/`, and one per file under `webRoot`.
 * Listed, not matched by prefix — a prefix rule is how a route ends up public
 * by accident. Empty when there is no bundle (dev, where Vite serves it).
 */
async function shellPathsOf(webRoot: string | undefined): Promise<Set<string>> {
  const paths = new Set<string>()
  if (!webRoot) return paths
  paths.add('/')
  const walk = async (dir: string, prefix: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      if (entry.isDirectory()) await walk(join(dir, entry.name), `${prefix}${entry.name}/`)
      else if (entry.isFile()) paths.add(`${prefix}${entry.name}`)
    }
  }
  await walk(webRoot, '/')
  return paths
}

/** Memory, the background reach and the outbound servers every route below shares. */
function resolveShared(deps: AppDependencies, mcpStore: McpStore) {
  const { config, plugins, userTokens } = deps
  // Memory, composed. One store or several, every route below sees the same
  // shape — and a contradiction between declarations is refused here rather
  // than repaired, because the repair would have to guess which half the
  // operator meant.
  const { stores, issues } = resolveStores(config.workspace.stores, config.workspace.root)
  if (issues.length > 0) throw new ConfigError(issues)

  // Declared to every turn: the agent edits pages with its OWN file tools, so
  // a circle mounted outside its home has to be named or the CLI refuses it.
  const agentRoots = foreignRoots(stores, config.workspace.root)

  const outboundServers = outboundServersOf({ config, plugins, mcpStore })

  // The background reach: whose token, if anyone's, a caller-less turn
  // carries to the servers flagged `background`. Built unconditionally so a
  // flag the deployment cannot honour (no rebound) is SAID, not skipped.
  const backgroundReach = new BackgroundReach(userTokens, deps.log)
  return { stores, agentRoots, outboundServers, backgroundReach }
}

export async function buildApp(deps: AppDependencies): Promise<FastifyInstance> {
  const { config, driver, plugins, pluginProblems, userTokens, webRoot } = deps
  /**
   * `forceCloseConnections`, because this server holds streams that never end
   * on their own.
   *
   * Fastify 5 defaults to `'idle'`: it drops idle keep-alive connections and
   * WAITS for requests still in flight. Two of ours are in flight for as long
   * as somebody is looking — the change feed (`/api/events`) and an attached
   * turn — so the wait never ends, and `close()` never returns.
   *
   * That was not a theory. Measured 2026-09-23 against the image: with one
   * `/api/events` stream open, `docker stop` could not shut the container down
   * and it left with code 137, killed. With no browser watching, the same stop
   * took under a second. It was already broken before anything restarted
   * anything; the restart button is merely what made it impossible to miss.
   *
   * What it costs, stated rather than discovered: a request in flight loses
   * its RESPONSE when the server goes down. It does not lose its work — a
   * handler that has already written a page has written it — and a shutdown
   * that cannot shut down is worse than a reply nobody receives.
   */
  const app = Fastify({ logger: false, forceCloseConnections: true })
  const { desk, limiter } = buildDesk(driver, config)
  const conversations = new ConversationStore(config.dataDir)
  const secrets = deps.secrets ?? new SecretStore(config.dataDir)
  const mcpStore = deps.mcpStore ?? new McpStore(config.dataDir)
  // Sign-in state for the servers that are their own authorization server:
  // one client registration per server, one rotating refresh key per person.
  const mcpSignIn = deps.mcpSignIn ?? new McpSignIn(config.dataDir)
  const inbox = new AttachmentInbox(config.dataDir, config.attachments)
  const arming = new ArmingFlows()
  const descriptor: DriverDescriptor = await driver.describe()

  // Mounted FIRST, because it installs the hook that reads the session cookie
  // — and a gate that runs before the session is resolved sees every signed-in
  // user as anonymous. Hook order is the whole correctness of this file.
  app.decorateRequest('identity', null)
  installOriginGuard(app)
  await registerOidc(app, config, userTokens)
  installIdentityGate(app, config, await shellPathsOf(webRoot))

  const { stores, agentRoots, outboundServers, backgroundReach } = resolveShared(deps, mcpStore)

  // Reported by `/api/instance`, filled once the plugin APIs are mounted below.
  let apiProblems: readonly DiscoveryProblem[] = []

  registerInstance(app, {
    config,
    driver,
    descriptor,
    skin: deps.skin,
    plugins,
    problems: () => [...pluginProblems, ...apiProblems],
    background: () => backgroundReach.trouble(),
    running: () => limiter.running,
    changelogPath: deps.changelogPath,
  })
  const library =
    deps.library ??
    new LibraryService({
      store:
        deps.instructionCatalogues ??
        new LibraryStore({ dataDir: config.dataDir, workspaceRoot: config.workspace.root }),
      workspaceRoot: config.workspace.root,
      dataDir: config.dataDir,
      engine: () => engineOf(driver, descriptor.id),
      mcp: { store: mcpStore, held: heldAbove(config, plugins) },
    })
  const instructionCatalogues = library.store
  registerInstructions(app, {
    driver,
    workspaceRoot: config.workspace.root,
    catalogues: instructionCatalogues,
  })
  registerInstructionCatalogues(app, {
    workspaceRoot: config.workspace.root,
    store: instructionCatalogues,
  })
  registerLibrary(app, { library })
  registerMcpServers(app, { config, driver, descriptor, plugins, mcpStore, mcpSignIn, outboundServers, library })
  await registerUpload(app, { config, inbox })
  registerConversations(app, { conversations, desk })
  registerTurns(app, {
    engineId: descriptor.id,
    config,
    desk,
    conversations,
    inbox,
    mcpSignIn,
    outboundServers,
    agentRoots,
    userTokens,
    shellTools: deps.shellTools,
    asks: deps.asks,
  })
  registerArming(app, { driver, descriptor, secrets, arming })

  const runTurn = makeRunUnattended({
    desk,
    backgroundReach,
    outboundServers,
    cwd: config.workspace.root,
    agentRoots,
  })

  registerPages(app, {
    stores,
    locale: config.locale,
    plugins,
    configured: [config.workspace.memory, config.workspace.planif],
  })
  registerSchedule(app, { dir: join(config.workspace.root, config.workspace.planif) })
  // The agent writes these files with its own tools, past every route above;
  // the feed is how a shell already on screen learns they changed.
  registerEvents(app, { stores, watch: config.workspace.watch })
  if (deps.configPath) {
    registerSettings(app, { configPath: deps.configPath })
    registerPlugins(app, {
      configPath: deps.configPath,
      plugins,
      problems: pluginProblems,
      pluginsDir: deps.pluginsDir ?? config.extensions.pluginsDir,
    })
  }
  if (deps.restart) registerRestart(app, { running: () => limiter.running, restart: deps.restart })
  // The same stores: an attachment is a file sitting next to a page, and a
  // second configurable place would be a second thing to explain.
  registerFiles(app, { stores, locale: config.locale, plugins })

  // Mounted before the static catch-all, so a plugin route always wins over
  // the shell's fallback; and after the auth hook, so it is gated like
  // everything else.
  apiProblems = await mountPluginApis(app, plugins, {
    workspaceRoot: config.workspace.root,
    pages: pagesService(stores),
    dataDir: config.dataDir,
    scheduleEnabled: config.schedule.enabled,
    secrets: config.secrets,
    outboundServers,
    // Read per call, not at mount: an operator may add a server while it runs.
    mcpAccess: async (request, name) => {
      const server = (await outboundServers()).find(
        (entry) => entry.name === name && entry.signIn === 'oauth' && entry.url,
      )
      if (!server?.url) return undefined
      const token = (await mcpSignIn.tokensFor([server], identityOf(request).userId))[name]
      return token ? { url: server.url, token } : undefined
    },
  })

  // The delegation channel: inbound MCP work runs through the SAME desk as
  // chat — chaining, capacity, session resume — but in its own key family and
  // its own conversation store. The separation is the authorization boundary: a
  // task_id resolves only in here, never to a person's chat conversation.
  const delegations = new DelegationChannel(desk, {
    dataDir: config.dataDir,
    cwd: config.workspace.root,
    ...(agentRoots.length > 0 ? { roots: agentRoots } : {}),
  })

  registerMcp(app, { config: config.mcp, channel: delegations })
  registerDelegations(app, { channel: delegations })

  registerCallback(app, {
    servers: outboundServers,
    // The clock's spawn path exactly: unattended, loose, capped. A callback
    // wake is nobody at a screen either.
    runTurn,
  })

  // Last, so an API route always wins over the shell's catch-all.
  registerStatic(app, {
    plugins,
    ...(webRoot ? { webRoot } : {}),
    ...(deps.skin ? { skinDir: deps.skin.dir } : {}),
    webManifest:
      deps.webManifest ?? withInstanceName(baseManifest({ locale: config.locale }), config.name),
  })

  app.decorate('adestiaRunTurn', runTurn)

  return app
}
