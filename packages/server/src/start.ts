/**
 * Boot — from a config file to a listening server.
 *
 * The order here is the product's contract with its operator: read the config,
 * discover what is mounted, build the driver, then listen. Anything wrong with
 * the first three is reported before the port opens, because a server that
 * accepts requests while half-configured is a server that fails per-request,
 * at the worst possible moment, in front of a user.
 */

import { mkdir, readFile, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { AskDesk, assertConformance, type AuthManagement, type Driver, instructionZones } from '@antorfr/adestia-drivers'
import type { FastifyInstance } from 'fastify'

import { buildApp, type AppDependencies } from './app.js'
import { buildDriver } from './drivers.js'
import { inboxDir } from './attachments.js'
import { ConfigError, parseConfig, type AdestiaConfig } from './config.js'
import { ConversationStore } from './conversations.js'
import type { InstructionRenameContext } from './instruction-rename.js'
import { ShellToolsService } from './shell-tools.js'
import { Clock, scheduleStatePath } from './clock.js'
import {
  claimedTypeCollisions,
  discoverPlugins,
  discoverSkins,
  mcpServersFor,
  registerPluginVocabulary,
  unmatchedActivations,
  type DiscoveredPlugin,
  type DiscoveredSkin,
  type McpServer,
} from './extensions.js'
import { McpStore } from './mcp-store.js'
import { runSetups } from './plugin-host.js'
import { UserTokens } from './user-tokens.js'
import { SecretStore } from './secrets.js'
import { fetchSources } from './sources.js'
import { baseManifest, mergeSkinManifest, withInstanceName, type WebManifest } from './webmanifest.js'
import { engineOf, heldAbove, LibraryService } from './library-service.js'
import { LibraryStore, lockedPaths } from './library-store.js'
import type { WatchClock } from './library-watch.js'
import { collectSkills, deliverAgents, deliverSkills, sweepManagedSkills } from './skills.js'
import { foreignRoots, resolveStores, type Store } from './stores.js'

const DEFAULT_CONFIG_FILE = 'adestia.config.yaml'

export interface StartOptions {
  readonly configPath?: string
  /** Built shell bundle; discovered next to the server package by default. */
  readonly webRoot?: string
  /** Where relative config paths resolve from. */
  readonly cwd?: string
  /** Injected in tests; production builds the driver from the config. */
  readonly driverFactory?: (config: AdestiaConfig) => Driver | Promise<Driver>
  readonly log?: (message: string) => void
  /** The library's look runs on this clock (AD-maj-1); a test supplies one it moves by hand. */
  readonly libraryClock?: WatchClock
  /**
   * Asks the caller for a fresh instance, in this same process.
   *
   * `start()` deliberately does not own that loop: it builds ONE instance and
   * hands back something that closes. Whoever called it decides whether a new
   * one follows — the CLI does, a test may, and an embedder may refuse.
   */
  readonly restart?: (() => void) | undefined
}

export interface StartedInstance {
  readonly app: FastifyInstance
  readonly config: AdestiaConfig
  readonly url: string
  readonly clock: Clock | undefined
  close(): Promise<void>
}

export async function loadConfigFile(
  path: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<AdestiaConfig> {
  try {
    return parseConfig(await readFile(path, 'utf8'), env)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      // A missing config file is a legitimate first run: defaults give a
      // single-user instance on loopback — and the environment can still
      // override, which is how the container image works with no file at all.
      return parseConfig('', env)
    }
    throw error
  }
}

/** The web bundle ships beside the server package; found, never configured. */
async function findWebRoot(): Promise<string | undefined> {
  const candidate = fileURLToPath(new URL('../../../web/dist-web/', import.meta.url))
  try {
    await stat(join(candidate, 'index.html'))
    return candidate
  } catch {
    return undefined
  }
}

type BootLog = (message: string) => void

async function prepareWorkspace(config: AdestiaConfig, cwd: string, log: BootLog) {
  // BEFORE the first mkdir, and that ordering is the whole point: a umask
  // applies at CREATION and never retroactively, so a workspace created three
  // lines earlier would keep the old mode forever.
  //
  // It reaches further than this process. A umask is inherited by every child,
  // and almost nothing in a store is written by the server: the agent's CLI
  // writes it, and the tools that CLI launches write it. They inherit this
  // without knowing it exists — which is exactly why the setting belongs here
  // and not at any of those spawn sites.
  if (config.workspace.umask !== undefined) {
    if (process.platform === 'win32') {
      // Said out loud rather than ignored. Windows has no umask — permissions
      // are ACLs there — so the key is inert, and a shared store on that
      // platform needs a different answer. A setting that silently does
      // nothing is the failure this whole feature exists to prevent.
      log('workspace.umask has no effect on Windows: permissions there are ACLs, not mode bits')
    } else {
      process.umask(config.workspace.umask)
      log(`umask ${config.workspace.umask.toString(8).padStart(4, '0')}`)
    }
  }

  // The workspace must exist before a turn is ever attempted. Spawning a CLI
  // into a missing directory fails with a message that blames the BINARY
  // ("native binary ... failed to launch ... does not match this system's
  // libc"), which sends an operator debugging their platform instead of their
  // path. Observed 2026-08-21; failing here costs one line and saves an hour.
  const workspaceRoot = resolve(cwd, config.workspace.root)
  try {
    const info = await stat(workspaceRoot)
    if (!info.isDirectory()) {
      throw new ConfigError([`workspace.root "${workspaceRoot}" exists but is not a directory`])
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    // Creating it is the friendlier default for a first run: the agent's home
    // is Adestia's to own, unlike a plugins folder someone mounts deliberately.
    await mkdir(workspaceRoot, { recursive: true })
    log(`created workspace at ${workspaceRoot}`)
  }

  // Memory, resolved once at boot so the agent's contract and the boot log say
  // the same thing the routes will serve. Refused here rather than repaired: a
  // contradiction between declarations makes a tree nobody can predict.
  const { stores, issues: storeIssues } = resolveStores(config.workspace.stores, workspaceRoot)
  if (storeIssues.length > 0) throw new ConfigError([...storeIssues])
  if (stores.length > 1) {
    log(
      `memory: ${stores.length} stores — ${stores
        .map((store) => `${store.id} at ${store.dir}${store.at ? ` on ${store.at}/` : ''}`)
        .join(', ')}`,
    )
  }
  return { workspaceRoot, stores }
}

async function discoverExtensions(config: AdestiaConfig, cwd: string, log: BootLog) {
  // Extensions from somewhere else, fetched BEFORE discovery reads anything:
  // a source is a directory this instance did not ship, and by the time the
  // folders are walked it has to be as ordinary as the bundled one. The clone
  // lives in `dataDir` — the one place an instance can always write and always
  // keeps, unlike a plugins folder that is part of a read-only image.
  const cacheDir = join(resolve(cwd, config.dataDir), 'extensions')
  const { roots: sourceRoots, problems: sourceProblems } = await fetchSources(
    config.extensions.sources,
    cacheDir,
    log,
  )
  // Which declared source each root came of, for the Plugins screen: the
  // fetch hands back bare paths, and both kinds of source have a name.
  const sourceNames = new Map(
    config.extensions.sources.map((source) => [
      source.kind === 'dir' ? resolve(source.dir) : join(cacheDir, source.name),
      source.name,
    ]),
  )

  // The bundled directory FIRST: a fetched repository adds plugins, it never
  // stands in for one the image ships. See `discoverPlugins`.
  const { plugins, problems } = await discoverPlugins(
    [resolve(cwd, config.extensions.pluginsDir), ...sourceRoots],
    config.extensions,
    sourceNames,
  )
  const { skins, problems: skinProblems } = await discoverSkins([
    resolve(cwd, config.extensions.skinsDir),
    ...sourceRoots,
  ])

  for (const problem of [...sourceProblems, ...problems, ...skinProblems]) {
    // Refusals are loud, always: a plugin you believe is loaded and is not
    // costs far more than one that says why it was rejected.
    log(`extension "${problem.id}" refused: ${problem.reason}`)
  }

  for (const miss of unmatchedActivations(plugins, config.extensions)) {
    log(`extensions.${miss.list}: "${miss.id}" activated nothing — ${miss.reason}`)
  }

  // Before anything reads a page: `editable` and the refusal on save both run
  // through the vocabulary, so a block taught late is a page refused early.
  for (const clash of registerPluginVocabulary(plugins)) {
    log(
      `extension "${clash.id}": block ":::${clash.name}" is the core's own and was not taken over`,
    )
  }

  for (const collision of claimedTypeCollisions(plugins)) {
    log(
      `page type "${collision.type}" is claimed by more than one active plugin: ${collision.ids.join(', ')}`,
    )
  }

  const active = plugins.filter((plugin) => plugin.active)
  log(
    `${active.length} of ${plugins.length} plugin(s) active, ${skins.length} skin(s) available`,
  )

  const activeSkin = skins.find((s) => s.manifest.id === config.extensions.skin)
  if (config.extensions.skin !== 'default' && !activeSkin) {
    // Not fatal — the shell falls back — but silence here means running under
    // another body's name and icon without ever being told.
    log(`skin "${config.extensions.skin}" is configured but was not found; using the default`)
  } else if (activeSkin) {
    log(`skin "${activeSkin.manifest.id}" active`)
  }
  return { plugins, sourceProblems, problems, activeSkin }
}

async function readWebManifest(
  config: AdestiaConfig,
  activeSkin: DiscoveredSkin | undefined,
  log: BootLog,
) {
  /**
   * What the instance is called once it is installed.
   *
   * Read here, at boot, rather than when a browser asks: a fragment that is
   * malformed or half off-contract must be reported beside the other
   * extension problems, not swallowed into a request nobody watches. The
   * product's own manifest is the floor — a skin that ships none, or ships a
   * broken one, still installs.
   */
  const webManifestBase = baseManifest({ locale: config.locale })
  let webManifest = webManifestBase
  if (activeSkin?.manifest.manifest) {
    const path = join(activeSkin.dir, activeSkin.manifest.manifest)
    try {
      const merged = mergeSkinManifest(webManifestBase, JSON.parse(await readFile(path, 'utf8')))
      webManifest = merged.manifest
      if (merged.ignored.length > 0) {
        log(
          `skin "${activeSkin.manifest.id}": web manifest field(s) off contract, ignored: ${merged.ignored.join(', ')}`,
        )
      }
    } catch (error) {
      log(
        `skin "${activeSkin.manifest.id}": web manifest not read (${(error as Error).message}); using the product's`,
      )
    }
  }
  // Applied over the skin's, because the operator is the only one who knows
  // that THIS instance is the workshop's and the other is the kitchen's.
  webManifest = withInstanceName(webManifest, config.name)
  if (config.name) log(`instance named "${config.name}"`)
  return webManifest
}

async function prepareMcp(
  config: AdestiaConfig,
  dataDir: string,
  plugins: readonly DiscoveredPlugin[],
  log: BootLog,
) {
  // The shell's own layer, primed before anything asks for it. Read here
  // rather than lazily so a malformed file is a line in the boot log instead
  // of a surprise on somebody's first turn.
  const mcpStore = new McpStore(dataDir)
  await mcpStore.list()

  /**
   * The layers the product owns, merged — and merged PER CALL rather than
   * once.
   *
   * A driver is still HANDED its servers rather than going looking for them,
   * which is what keeps "where does this server come from" a question with
   * one answer. What changed is that the answer can now change while the
   * process runs: a server added from the settings screen is written to
   * `mcp-servers.json`, and both drivers build their map at the spawn site,
   * so asking again per turn is what makes the button do something before the
   * next restart.
   *
   * The shell's layer goes FIRST, so a name the operator also wrote in the
   * config file wins — the file somebody edited by hand beats the one a
   * screen wrote. The write path refuses that collision outright; this is
   * what happens when the config gains the name afterwards.
   */
  const wiredMcpServers = () =>
    mcpServersFor([...mcpStore.current(), ...config.mcpServers], plugins).servers

  const { problems: mcpProblems } = mcpServersFor(config.mcpServers, plugins)
  for (const problem of mcpProblems) {
    log(`extension "${problem.id}" — ${problem.reason}`)
  }
  const mcpServers = wiredMcpServers()
  if (mcpServers.length > 0) {
    log(`${mcpServers.length} MCP server(s) wired: ${mcpServers.map((s) => s.name).join(', ')}`)
  }
  return { mcpStore, mcpServers, wiredMcpServers }
}

async function startShellTools(
  config: AdestiaConfig,
  dataDir: string,
  stores: readonly Store[],
  library: LibraryService,
  instructions: () => InstructionRenameContext,
  log: BootLog,
) {
  // The instance's own tools: one registry, hosted in-process by a driver
  // that can and served over a unix socket to every other (shell-tools.ts).
  // Started here, not in buildApp — the app is built bare in tests, and a
  // unix socket must never open as a side effect of building routes.
  const shellTools = new ShellToolsService({
    dataDir,
    conversations: new ConversationStore(dataDir),
    // The same stores the pages API answers for, so `find_pages` and the
    // browser's index can never disagree about what memory contains.
    stores,
    library,
    instructions,
    ...(config.locale ? { locale: config.locale } : {}),
    log,
  })
  await shellTools.start()
  log(`shell tools ready (${shellTools.socketPath})`)
  return shellTools
}

async function checkPermissions(config: AdestiaConfig, driver: Driver, log: BootLog) {
  // `ask` on an engine that cannot be asked is refused OUT LOUD rather than
  // degraded. Copilot in programmatic mode has no return channel: every
  // question it raised would become a silent refusal mid-turn, which reads as
  // "the tool is broken" to everyone including the agent. The operator picks
  // `open` themselves, knowing what they pick.
  if (config.permissions.mode === 'ask') {
    const { capabilities } = await driver.describe()
    if (!capabilities.includes('interactivePermissions')) {
      throw new ConfigError([
        `permissions.mode is "ask" but driver "${config.driver.id}" cannot ask: it has no way to reach a person mid-turn, so every question would become a silent refusal. Use permissions.mode: open, or a driver that declares interactivePermissions.`,
      ])
    }
    log('permissions: ask — the engine decides what needs a person, the chat asks it')
  } else {
    log('permissions: open — every tool runs unasked (container and MCP servers are the bounds)')
  }
}

async function restoreCredentials(
  config: AdestiaConfig,
  driver: Driver,
  dataDir: string,
  log: BootLog,
) {
  // A token armed in a previous run is loaded before the first turn: an
  // instance that forgets its credential on restart is an instance someone
  // has to re-arm every deploy.
  const secrets = new SecretStore(dataDir)
  const stored = await secrets.read(config.driver.id)
  const armable = driver as Driver & AuthManagement
  if (stored && armable.credentialVar && armable.setCredentials) {
    armable.setCredentials({ [armable.credentialVar]: stored.value }, stored.savedAt)
    log(`driver credential loaded (armed ${stored.savedAt})`)
  }
  return secrets
}

async function deliverContracts(
  config: AdestiaConfig,
  driver: Driver,
  workspaceRoot: string,
  dataDir: string,
  stores: readonly Store[],
  plugins: readonly DiscoveredPlugin[],
  shellTools: ShellToolsService,
  mcpServers: readonly McpServer[],
  library: LibraryService,
  log: BootLog,
) {
  // Contracts are refreshed at every boot rather than installed once: a
  // plugin upgraded in place would otherwise leave the agent reading last
  // version's instructions for code that has changed underneath it.
  const skillsPath = (driver as Driver & { skillsPath?(): string | undefined }).skillsPath?.()
  if (skillsPath) {
    // Said at BOOT, never discovered in a turn. On a CLI that cannot be told
    // to work outside its working directory, a store mounted elsewhere is
    // refused read by read — and that reads as an agent gone stupid rather
    // than as a missing declaration.
    const foreign = foreignRoots(stores, workspaceRoot)
    if (foreign.length > 0 && driver.acceptsRoots?.() !== true) {
      log(
        `driver "${config.driver.id}" cannot be told to work outside the workspace: ` +
          `${foreign.join(', ')} will be refused to the agent — mount those stores under ${workspaceRoot}`,
      )
    }

    /**
     * What the instance tells its agent about itself.
     *
     * Read off what this boot actually DID — the tools really registered, the
     * plugins really active — rather than off the config that asked for it.
     * The whole value of a generated introduction is that it cannot describe
     * an instance other than the one running it.
     */
    const { skills, agents, problems: skillProblems } = await collectSkills(plugins, stores, {
      ...(config.name ? { name: config.name } : {}),
      ...(config.locale ? { locale: config.locale } : {}),
      ...(config.url ? { url: config.url } : {}),
      driverId: config.driver.id,
      workspaceRoot,
      stores,
      memory: config.workspace.memory,
      planif: config.workspace.planif,
      inbox: inboxDir(dataDir),
      tools: shellTools.specs().map(({ name, description }) => ({ name, description })),
      mcpServers: mcpServers.map((server) => server.name),
      ...(config.mcp.enabled ? { inboundName: config.mcp.agentName } : {}),
      apps: plugins
        .filter((plugin) => plugin.active)
        .map((plugin) => ({
          id: plugin.manifest.id,
          label: plugin.manifest.tile?.label ?? plugin.manifest.id,
          description: plugin.manifest.description,
          types: plugin.manifest.types ?? [],
        })),
    })
    for (const problem of skillProblems) log(`skill not delivered — ${problem}`)
    // Copies a catalogue import wrote carry the same marker as a delivered
    // contract, so the sweep below would take them for stale ones and delete
    // them at every restart while the state file still lists them.
    // Reading is what migrates a schema 1 store, once; a newer schema throws
    // here and stops the boot with the file untouched.
    const imported = lockedPaths(await library.store.read(), workspaceRoot)
    const { written, removed } = await deliverSkills(join(workspaceRoot, skillsPath), skills, imported)
    log(`${written} agent contract(s) delivered${removed > 0 ? `, ${removed} withdrawn` : ''}`)

    // The other skill zones the engine still reads (Codex: `.codex/skills`) no
    // longer receive anything: what Adestia delivered there is swept, the copies
    // above stand where the engine looks (AD-plugin-6).
    for (const zone of instructionZones(driver)) {
      if (zone.kind !== 'skill' || resolve(workspaceRoot, zone.path) === resolve(workspaceRoot, skillsPath)) continue
      const swept = await sweepManagedSkills(join(workspaceRoot, zone.path), imported)
      if (swept > 0) log(`${swept} delivered skill(s) moved out of ${zone.path}`)
    }

    // Subagents ride with the skills that name them. Run even when no plugin
    // ships one, so an agent whose plugin was turned off is withdrawn.
    const agentsPath = driver.agentsPath?.()
    if (agentsPath) {
      const delivered = await deliverAgents(join(workspaceRoot, agentsPath), agents, imported)
      for (const path of delivered.kept) {
        log(`subagent not delivered — ${path} exists and was not written by Adestia`)
      }
      if (delivered.written > 0 || delivered.removed > 0) {
        log(
          `${delivered.written} subagent(s) delivered` +
            (delivered.removed > 0 ? `, ${delivered.removed} withdrawn` : ''),
        )
      }
    } else if (agents.length > 0) {
      // A skill naming its envelope with `agent:` would then run without it:
      // said at boot, rather than discovered as a review that was not one.
      log(
        `driver "${config.driver.id}" reads no subagents: ` +
          `${agents.map((agent) => agent.path).join(', ')} not delivered`,
      )
    }
  }

  // Last, and within a ceiling: what an import wrote is put back from its pin
  // where the disk no longer says what the lock says (AD-47). The sweeps above
  // spared every locked file; the pin, not the head of the ref, is read.
  await library.relandAtBoot()
}

async function mountBootApp(
  options: StartOptions,
  cwd: string,
  workspaceRoot: string,
  configPath: string,
  deps: AppDependencies & {
    secrets: SecretStore
    mcpStore: McpStore
    shellTools: ShellToolsService
  },
  activeSkin: DiscoveredSkin | undefined,
  webManifest: WebManifest,
  log: BootLog,
) {
  const { config, driver, plugins, pluginProblems, secrets, mcpStore, asks, shellTools } = deps
  const dataDir = resolve(cwd, config.dataDir)
  // One resolved config from here on. The absolute workspace path means a turn
  // never depends on the server's cwd at spawn — and returning the same object
  // the app runs on keeps callers from reading a different truth.
  const resolved: AdestiaConfig = {
    ...config,
    workspace: { ...config.workspace, root: workspaceRoot },
  }

  const webRoot = options.webRoot ?? (await findWebRoot())
  if (!webRoot) {
    // Not fatal: `adestia` is useful as an API in development, where Vite serves
    // the shell. But an operator who expected a web page deserves to know why
    // they are looking at JSON.
    log('no built web shell found; serving the API only (run `npm run build:web`)')
  }

  /**
   * Per-user tokens, only where they can exist and are wanted.
   *
   * `oidc` mode with a rebound audience. In `proxy` mode the session lives
   * with the reverse proxy and the product holds nothing to refresh — no
   * amount of configuration changes that, so it is not offered.
   */
  const rebound =
    resolved.auth.mode === 'oidc' && resolved.auth.oidc?.reboundAudience?.length
      ? new UserTokens(dataDir, {
          issuer: resolved.auth.oidc.issuer,
          clientId: resolved.auth.oidc.clientId,
          clientSecret: resolved.auth.oidc.clientSecret,
        })
      : undefined
  if (rebound) {
    log(`user rebound on: turns act as their caller for ${resolved.auth.oidc!.reboundAudience!.join(', ')}`)
  }

  const app = await buildApp({
    // The file this instance booted from, handed on so the settings screen
    // edits the very same one — never a second copy resolved differently.
    configPath,
    ...(options.restart ? { restart: options.restart } : {}),
    config: {
      ...resolved,
      dataDir: resolve(cwd, resolved.dataDir),
      // ⚠️ Resolved for the same reason `dataDir` is: this value becomes the
      // CLI's working directory at the spawn site. Left relative, the driver
      // hands `./workspace` to a subprocess whose own cwd is not this
      // process's — and the agent then writes its files somewhere else
      // entirely (observed 2026-08-26: `pages/essai.md` landed in the
      // launching user's HOME). A container config names an absolute path,
      // which is why this never bit in production.
      workspace: { ...resolved.workspace, root: workspaceRoot },
    },
    driver,
    plugins,
    pluginProblems,
    pluginsDir: resolve(cwd, config.extensions.pluginsDir),
    ...(rebound ? { userTokens: rebound } : {}),
    // The boot log, so what the app must say out loud (a background reach
    // that failed to mint) lands where the clock's own refusals already do.
    log,
    secrets,
    // The very same instance the driver is asking: a server added over the
    // API has to be the server the next turn is handed, and two stores
    // reading one file would agree only by luck.
    mcpStore,
    ...(asks ? { asks } : {}),
    shellTools,
    // The one service of the instance: the routes, the timer and the agent
    // tool must share one look and one clock (AD-maj-1).
    ...(deps.library ? { library: deps.library } : {}),
    ...(activeSkin
      ? {
          skin: {
            id: activeSkin.manifest.id,
            dir: activeSkin.dir,
            manifest: {
              ...(activeSkin.manifest.styles ? { styles: activeSkin.manifest.styles } : {}),
              ...(activeSkin.manifest.module ? { module: activeSkin.manifest.module } : {}),
              ...(activeSkin.manifest.icon ? { icon: activeSkin.manifest.icon } : {}),
              ...(activeSkin.manifest.scheme ? { scheme: activeSkin.manifest.scheme } : {}),
            },
          },
        }
      : {}),
    ...(webRoot ? { webRoot } : {}),
    webManifest,
  })
  return { app, resolved }
}

async function listen(app: FastifyInstance, resolved: AdestiaConfig, log: BootLog) {
  await app.listen({ host: resolved.host, port: resolved.port })

  // The bound port, not the configured one: with `port: 0` they differ, and
  // printing 0 tells the operator nothing they can open.
  const address = app.server.address()
  const port = typeof address === 'object' && address ? address.port : resolved.port
  const url = `http://${resolved.host}:${port}`
  log(`Adestia listening on ${url} (auth: ${resolved.auth.mode})`)
  if (
    resolved.auth.mode === 'none' &&
    resolved.host !== '127.0.0.1' &&
    resolved.host !== 'localhost'
  ) {
    // The one warning worth shouting: an ungated agent reachable from the
    // network is a shell anyone can drive.
    log('WARNING: auth is disabled and the server is not bound to loopback.')
  }
  return url
}

function startClock(
  app: FastifyInstance,
  resolved: AdestiaConfig,
  workspaceRoot: string,
  dataDir: string,
  log: BootLog,
) {
  // The clock runs through the app's own turn function, never its own path.
  let clock: Clock | undefined
  if (resolved.schedule.enabled) {
    const runTurn = app.adestiaRunTurn
    clock = new Clock({
      dir: join(workspaceRoot, resolved.workspace.planif),
      statePath: scheduleStatePath(dataDir),
      // The agent's own memory zone, where a mission's log accumulates.
      missionLogDir: join(workspaceRoot, resolved.workspace.memory, 'missions'),
      runTurn: (prompt) => runTurn(prompt),
      log,
      ...(resolved.schedule.tickMs ? { tickMs: resolved.schedule.tickMs } : {}),
    })
    clock.start()
    log(`scheduled turns enabled (notes in ${resolved.workspace.planif}/)`)
  }
  return clock
}

export async function start(options: StartOptions = {}): Promise<StartedInstance> {
  const cwd = options.cwd ?? process.cwd()
  const log = options.log ?? ((message: string) => console.log(message))
  const configPath = resolve(cwd, options.configPath ?? DEFAULT_CONFIG_FILE)

  const config = await loadConfigFile(configPath)
  const { workspaceRoot, stores } = await prepareWorkspace(config, cwd, log)
  const { plugins, sourceProblems, problems, activeSkin } = await discoverExtensions(config, cwd, log)
  const webManifest = await readWebManifest(config, activeSkin, log)
  const dataDir = resolve(cwd, config.dataDir)
  const { mcpStore, mcpServers, wiredMcpServers } = await prepareMcp(config, dataDir, plugins, log)

  // Built only in `ask` posture, and handed to the driver so IT can declare
  // `interactivePermissions`. In `open` there is no desk, nothing asks, and
  // the capability is honestly absent.
  const asks = config.permissions.mode === 'ask' ? new AskDesk() : undefined

  const driver = options.driverFactory
    ? await options.driverFactory(config)
    : await buildDriver(config, dataDir, wiredMcpServers, asks, log)

  // A descriptor that promises what the driver cannot deliver stops the boot,
  // naming the driver and each gap, rather than surfacing as an empty panel.
  assertConformance(driver, await driver.describe())

  const library = new LibraryService({
    store: new LibraryStore({ dataDir, workspaceRoot }),
    workspaceRoot,
    dataDir,
    engine: () => engineOf(driver, config.driver.id),
    log,
    ...(options.libraryClock ? { clock: options.libraryClock } : {}),
    mcp: { store: mcpStore, held: heldAbove(config, plugins) },
  })
  const shellTools = await startShellTools(
    config,
    dataDir,
    stores,
    library,
    () => ({
      workspaceRoot,
      zones: instructionZones(driver),
      imported: async () => lockedPaths(await library.store.read(), workspaceRoot),
    }),
    log,
  )
  await checkPermissions(config, driver, log)
  const secrets = await restoreCredentials(config, driver, dataDir, log)

  // Setup runs BEFORE the app is built: a plugin's API may depend on whatever
  // its setup wired up, and mounting first would make that ordering luck.
  const setupProblems = await runSetups(plugins, log)
  for (const problem of setupProblems) log(`extension "${problem.id}": ${problem.reason}`)

  await deliverContracts(
    config, driver, workspaceRoot, dataDir, stores, plugins, shellTools, mcpServers, library, log,
  )
  const { app, resolved } = await mountBootApp(
    options, cwd, workspaceRoot, configPath,
    {
      config,
      driver,
      plugins,
      pluginProblems: [...sourceProblems, ...problems, ...setupProblems],
      secrets,
      mcpStore,
      ...(asks ? { asks } : {}),
      shellTools,
      library,
    },
    activeSkin, webManifest, log,
  )
  const url = await listen(app, resolved, log)
  const clock = startClock(app, resolved, workspaceRoot, dataDir, log)
  library.startWatching()

  return {
    app,
    config: resolved,
    url,
    clock,
    close: async () => {
      clock?.stop()
      library.stopWatching()
      await app.close()
      await shellTools.close()
    },
  }
}
