/**
 * Reading a catalogue as COMPONENTS, at a commit (AD-45, AD-plugin-1, AD-plugin-2).
 *
 * The clone is never moved: every byte is read through `git ls-tree` and
 * `git cat-file` at the pinned commit, so two imports of one catalogue may sit
 * on two commits at once. What a scan finds is computed, never stored.
 *
 * Readers, in the order of AD-45: marketplaces, plugin manifests, then — for
 * the files no manifest claimed — the shape of a file (a `SKILL.md` folder, an
 * agent, a root `CLAUDE.md`/`AGENTS.md`, a lone rule). Two manifests that name
 * one plugin are FORMS of one component; the engine's own form lands.
 */

import { execFile } from 'node:child_process'
import { posix } from 'node:path'
import { createHash } from 'node:crypto'
import { promisify } from 'node:util'

import { parse as parseYaml } from 'yaml'

import type { InstructionZone } from '@antorfr/adestia-drivers'
import type {
  LibraryComponent,
  LibraryComponentKind,
  LibraryHook,
  LibraryProgramDeclaration,
  LibraryLanding,
  LibraryLandingReason,
  LibraryMember,
} from '@antorfr/adestia-schemas'

import { readMcpServer } from './config.js'
import { field, parseFrontmatter } from './frontmatter.js'

const exec = promisify(execFile)
const GIT_TIMEOUT_MS = 60_000

/** The catalogue as it stood at one commit: regular files only. */
export interface CatalogueTree {
  readonly commit: string
  /** Every regular file, catalogue-relative with forward slashes, sorted. Links and submodules are absent. */
  readonly paths: readonly string[]
  has(path: string): boolean
  /** A folder is a prefix of at least one file. */
  hasDirectory(path: string): boolean
  /** The files under a folder (all depths), sorted. */
  under(directory: string): readonly string[]
  executable(path: string): boolean
  /** Bytes of a regular file. */
  size(path: string): number
  read(path: string): Promise<Buffer>
}

/** Reads a clone at `commit` without touching its working tree. */
export async function openTree(cloneDir: string, commit: string): Promise<CatalogueTree> {
  const run = (args: readonly string[]) =>
    exec('git', [...args], {
      cwd: cloneDir,
      encoding: 'buffer',
      maxBuffer: 256 * 1024 * 1024,
      timeout: GIT_TIMEOUT_MS,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    })
  const listing = (await run(['ls-tree', '-r', '-l', '-z', commit])).stdout.toString('utf8')
  const files = new Map<string, { oid: string; executable: boolean; size: number }>()
  for (const line of listing.split('\0')) {
    if (line === '') continue
    const tab = line.indexOf('\t')
    const [mode, type, oid, size] = line.slice(0, tab).trim().split(/\s+/)
    // 120000 is a link, 160000 a submodule: neither is ever followed.
    if (type !== 'blob' || mode === '120000' || oid === undefined) continue
    files.set(line.slice(tab + 1), { oid, executable: mode === '100755', size: Number(size) || 0 })
  }
  const paths = [...files.keys()].sort()
  const cache = new Map<string, Buffer>()
  return {
    commit,
    paths,
    has: (path) => files.has(path),
    hasDirectory: (path) => (path === '' ? paths.length > 0 : paths.some((p) => p.startsWith(`${path}/`))),
    under: (directory) => (directory === '' ? paths : paths.filter((p) => p.startsWith(`${directory}/`))),
    executable: (path) => files.get(path)?.executable === true,
    size: (path) => files.get(path)?.size ?? 0,
    async read(path) {
      const hit = cache.get(path)
      if (hit) return hit
      const entry = files.get(path)
      if (!entry) throw new Error(`${path} is not a regular file of ${commit}`)
      const bytes = (await run(['cat-file', 'blob', entry.oid])).stdout
      cache.set(path, bytes)
      return bytes
    },
  }
}

/** What the active engine reads, as the scan needs it. */
export interface Engine {
  /** `claude-code`, `copilot-cli`, `codex-cli`. */
  readonly id: string
  readonly zones: readonly InstructionZone[]
  /** Where the driver writes skills; picks among several skill zones. */
  readonly skillsPath?: string | undefined
}

type Family = 'claude' | 'github' | 'agent' | 'legacy' | 'codex'

/** Preference per engine (AD-plugin-1); a missing one falls to the scan order. */
const PREFERRED: Readonly<Record<string, readonly Family[]>> = {
  'claude-code': ['claude', 'agent'],
  'copilot-cli': ['github', 'agent', 'claude', 'legacy'],
  'codex-cli': ['codex', 'agent', 'claude'],
}

interface Form {
  /** Catalogue-relative path of the manifest (or of the marketplace that declares it). */
  readonly id: string
  readonly family: Family
  readonly root: string
  readonly name: string
  readonly description?: string
  readonly version?: string
  readonly spec: Record<string, unknown>
  readonly order: number
}

/** A member with the files it owns, as the landing needs them. */
export interface ResolvedMember extends LibraryMember {
  /** Catalogue paths of every file the member owns (a skill: its whole folder). */
  readonly files: readonly string[]
  /** What a link "inside" the member means: the skill folder, or the file itself. */
  readonly folder: string
  /** Where the slug of the landing came from. */
  readonly slug: string
  /** A root `CLAUDE.md`/`AGENTS.md`, which lands in a single-file zone. */
  readonly singleFile?: boolean
}

export interface ResolvedComponent {
  readonly component: LibraryComponent
  /** Catalogue-relative root of the form that lands; empty for a lone file. */
  readonly root: string
  /** Stored as `form`. */
  readonly form: string
  readonly members: readonly ResolvedMember[]
  /** The chosen form's `dependencies`, as written (AD-dependances-1); read by `library-links.ts`. */
  readonly dependencies?: unknown
}

/** A marketplace entry that lives in another repository (AD-52, AD-dependances-6): offered, never followed. */
interface ElsewhereEntry {
  readonly name: string
  readonly description: string
  /** `github.com/<owner>/<repo>`: the address E-42 accepts. */
  readonly address: string
  readonly ref?: string
}

export interface LibraryScan {
  readonly commit: string
  readonly components: readonly ResolvedComponent[]
  readonly elsewhere: readonly ElsewhereEntry[]
  /** The `name` of each marketplace file of the catalogue (`name@marketplace` is searched by it). */
  readonly marketplaces: readonly string[]
}

const SKIPPED_SEGMENTS = new Set(['node_modules', '.git'])

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readJson(tree: CatalogueTree, path: string): Promise<Record<string, unknown> | undefined> {
  try {
    const parsed: unknown = JSON.parse((await tree.read(path)).toString('utf8'))
    return isObject(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

async function readFields(tree: CatalogueTree, path: string): Promise<Record<string, unknown>> {
  return parseFrontmatter((await tree.read(path).catch(() => Buffer.alloc(0))).toString('utf8'))
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

/** A path from a manifest: relative, inside the catalogue, or nothing. */
function clean(path: string): string | undefined {
  const normal = posix.normalize(path.replace(/^\.\//, ''))
  if (normal.startsWith('..') || posix.isAbsolute(normal)) return undefined
  return normal === '.' ? '' : normal.replace(/\/$/, '')
}

function list(value: unknown): readonly string[] {
  if (typeof value === 'string') return [value]
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : []
}

const MARKETPLACES: readonly { readonly path: string; readonly family: Family }[] = [
  { path: '.claude-plugin/marketplace.json', family: 'claude' },
  { path: '.github/plugin/marketplace.json', family: 'github' },
  { path: '.agents/plugins/marketplace.json', family: 'codex' },
]

function manifestFamily(path: string, spec: Record<string, unknown>): Family | undefined {
  if (path.endsWith('.claude-plugin/plugin.json')) return 'claude'
  if (path.endsWith('.github/plugin/plugin.json')) return 'github'
  if (path.endsWith('.codex-plugin/plugin.json')) return 'codex'
  if (path === 'plugin.json' || path.endsWith('/plugin.json')) return typeof spec.$schema === 'string' ? 'agent' : 'legacy'
  return undefined
}

/** The folder a manifest governs: the one holding `.claude-plugin/` and the like. */
function rootOfManifest(path: string): string {
  const folder = posix.dirname(path)
  for (const marker of ['.claude-plugin', '.github/plugin', '.codex-plugin']) {
    if (folder === marker) return ''
    if (folder.endsWith(`/${marker}`)) return folder.slice(0, -marker.length - 1)
  }
  return folder === '.' ? '' : folder
}

/**
 * A repository address without scheme, credentials, `.git` or trailing slash:
 * `https://github.com/equipe/outils.git` and `git@github.com:equipe/outils` both read
 * `github.com/equipe/outils`. Used on both sides of « déjà dans vos catalogues ».
 */
function normalizeAddress(raw: string): string {
  let value = raw.trim()
  const scp = /^[\w.-]+@([^:/\s]+):(.+)$/.exec(value)
  if (scp) value = `${scp[1]}/${scp[2]}`
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^[^/@\s]+@/, '')
  return value.replace(/\/+$/, '').replace(/\.git$/i, '').replace(/\/+$/, '')
}

/** Where a non-relative marketplace source lives, or nothing when it is not one. */
function elsewhereOf(entry: Record<string, unknown>): { address: string; ref?: string } | undefined {
  const source = entry.source
  const refOf = (holder: Record<string, unknown>) => str(holder.ref) ?? str(entry.ref)
  const make = (address: string, ref: string | undefined) => (address === '' ? undefined : { address, ...(ref ? { ref } : {}) })
  if (typeof source === 'string') {
    if (!/^([a-z][a-z0-9+.-]*:\/\/|[\w.-]+@[^:/\s]+:)/i.test(source.trim())) return undefined
    return make(normalizeAddress(source), str(entry.ref))
  }
  if (!isObject(source)) return undefined
  const kind = str(source.source)
  if (kind === 'github') {
    const repo = str(source.repo)
    if (repo === undefined) return undefined
    return make(normalizeAddress(repo.includes('/') && !/^[^/]+\.[^/]+\//.test(repo) ? `github.com/${repo}` : repo), refOf(source))
  }
  if (kind === 'git' || kind === 'url') {
    const url = str(source.url)
    return url === undefined ? undefined : make(normalizeAddress(url), refOf(source))
  }
  return undefined
}

async function readElsewhere(tree: CatalogueTree): Promise<ElsewhereEntry[]> {
  const found: ElsewhereEntry[] = []
  const seen = new Set<string>()
  for (const marketplace of MARKETPLACES) {
    const file = await readJson(tree, marketplace.path)
    if (!file || !Array.isArray(file.plugins)) continue
    for (const entry of file.plugins) {
      if (!isObject(entry)) continue
      const where = elsewhereOf(entry)
      const name = str(entry.name)
      if (!where || name === undefined) continue
      const key = `${name}\0${where.address}`
      if (seen.has(key)) continue
      seen.add(key)
      found.push({ name, description: str(entry.description) ?? '', address: where.address, ...(where.ref ? { ref: where.ref } : {}) })
    }
  }
  return found
}

async function readMarketplaceNames(tree: CatalogueTree): Promise<string[]> {
  const names: string[] = []
  for (const marketplace of MARKETPLACES) {
    const name = str((await readJson(tree, marketplace.path))?.name)
    if (name !== undefined && !names.includes(name)) names.push(name)
  }
  return names
}

async function readForms(tree: CatalogueTree): Promise<Form[]> {
  const forms: Form[] = []
  let order = 0
  const seen = new Set<string>()
  const add = (form: Omit<Form, 'order'>) => {
    const key = `${form.family}\0${form.root}\0${form.name}`
    if (seen.has(key)) return
    seen.add(key)
    forms.push({ ...form, order: order++ })
  }

  // Marketplaces first: their entries with a relative source.
  for (const marketplace of MARKETPLACES) {
    const file = await readJson(tree, marketplace.path)
    if (!file) continue
    const metadata = isObject(file.metadata) ? file.metadata : {}
    const base = str(metadata.pluginRoot) ?? ''
    const entries = Array.isArray(file.plugins) ? file.plugins : []
    for (const entry of entries) {
      if (!isObject(entry)) continue
      const source = entry.source
      // An entry that lives in another repository is not followed (AD-52); the scan lists it apart.
      if (elsewhereOf(entry) !== undefined) continue
      if (source !== undefined && typeof source !== 'string') continue
      const declared = str(entry.pluginRoot) ?? (typeof source === 'string' ? source : undefined)
      if (declared === undefined) continue
      const relativeSource = declared.startsWith('./') || declared.startsWith('../') || str(entry.pluginRoot) !== undefined
      const root = clean(relativeSource || base === '' ? declared : posix.join(base, declared))
      if (root === undefined) continue
      const manifestPath = posix.join(root, ...(marketplace.family === 'claude' ? ['.claude-plugin', 'plugin.json'] : marketplace.family === 'github' ? ['.github', 'plugin', 'plugin.json'] : ['.codex-plugin', 'plugin.json']))
      const manifest = tree.has(manifestPath) ? await readJson(tree, manifestPath) : undefined
      const name = str(entry.name) ?? str(manifest?.name) ?? (root === '' ? undefined : posix.basename(root))
      if (name === undefined) continue
      const description = str(manifest?.description) ?? str(entry.description)
      const version = str(manifest?.version) ?? str(entry.version)
      add({
        id: manifest ? manifestPath : marketplace.path,
        family: marketplace.family,
        root,
        name,
        ...(description ? { description } : {}),
        ...(version ? { version } : {}),
        spec: { ...entry, ...(manifest ?? {}) },
      })
    }
  }

  // Then the manifests themselves.
  for (const path of tree.paths) {
    if (path.split('/').some((segment) => SKIPPED_SEGMENTS.has(segment))) continue
    if (!path.endsWith('plugin.json') || posix.basename(path) !== 'plugin.json') continue
    const spec = await readJson(tree, path)
    if (!spec) continue
    const family = manifestFamily(path, spec)
    if (!family) continue
    const root = rootOfManifest(path)
    const name = str(spec.name) ?? (root === '' ? undefined : posix.basename(root))
    if (name === undefined) continue
    // The marketplace entry that already named this manifest said it first.
    if (forms.some((form) => form.id === path)) continue
    const description = str(spec.description)
    const version = str(spec.version)
    add({
      id: path,
      family,
      root,
      name,
      ...(description ? { description } : {}),
      ...(version ? { version } : {}),
      spec,
    })
  }
  return forms
}

function chooseForm(forms: readonly Form[], engineId: string): Form {
  const preferred = PREFERRED[engineId] ?? []
  for (const family of preferred) {
    const hit = forms.find((form) => form.family === family)
    if (hit) return hit
  }
  return [...forms].sort((a, b) => a.order - b.order)[0] as Form
}

/** `<name>` of a landed file: the slug is what the path says, never `..`. */
export function slugOf(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return cleaned === '' || /^\.+$/.test(cleaned) ? 'item' : cleaned
}

function skillZone(engine: Engine): InstructionZone | undefined {
  const zones = engine.zones.filter((zone) => zone.kind === 'skill')
  return zones.find((zone) => zone.path === engine.skillsPath) ?? zones[0]
}

function ruleReason(engine: Engine): LibraryLandingReason {
  return engine.id === 'codex-cli' ? 'codex-no-targeted-rule' : 'no-rule-zone'
}

/** Where a rule of a given name lands, in the engine's rule zone (AD-regles-1, AD-regles-3). */
function ruleLanding(slug: string, engine: Engine): LibraryLanding {
  const zone = engine.zones.find((candidate) => candidate.kind === 'rule')
  if (!zone || zone.entry === undefined) return { reason: ruleReason(engine) }
  return { path: posix.join(zone.path, zone.entry.replace('<name>', slug)) }
}

function landingOf(kind: 'skill' | 'agent' | 'rule', slug: string, engine: Engine, singleFile: boolean): LibraryLanding {
  if (kind === 'rule' && singleFile) {
    const zone = engine.zones.find((candidate) => candidate.kind === 'instruction' && candidate.entry === undefined)
    return zone ? { path: zone.path } : { reason: ruleReason(engine) }
  }
  if (kind === 'rule') return ruleLanding(slug, engine)
  const zone = kind === 'skill' ? skillZone(engine) : engine.zones.find((candidate) => candidate.kind === 'agent')
  if (!zone) return { reason: 'codex-incompatible' }
  if (zone.entry === undefined) return { path: zone.path }
  return { path: posix.join(zone.path, zone.entry.includes('/') ? slug : zone.entry.replace('<name>', slug)) }
}

function stem(path: string): string {
  return posix.basename(path).replace(/\.(agent|instructions)\.md$/i, '').replace(/\.md$/i, '')
}

async function skillMember(tree: CatalogueTree, folder: string, engine: Engine): Promise<ResolvedMember> {
  const fields = await readFields(tree, posix.join(folder, 'SKILL.md'))
  const name = field(fields, 'name') ?? posix.basename(folder)
  const slug = slugOf(name)
  return {
    kind: 'skill',
    name,
    originPath: folder,
    landing: landingOf('skill', slug, engine, false),
    files: tree.under(folder),
    folder,
    slug,
  }
}

async function fileMember(
  tree: CatalogueTree,
  kind: 'agent' | 'rule',
  path: string,
  engine: Engine,
  singleFile = false,
): Promise<ResolvedMember> {
  const fields = await readFields(tree, path)
  // A rule has no `name` of its own: the file name is it (AD-regles-2).
  const name = singleFile || kind === 'rule' ? stem(path) : (field(fields, 'name') ?? stem(path))
  const slug = slugOf(name)
  return {
    kind,
    name,
    originPath: path,
    landing: landingOf(kind, slug, engine, singleFile),
    files: [path],
    folder: path,
    slug,
    ...(singleFile ? { singleFile: true } : {}),
  }
}

/** The skill folders a spec names: a skill folder itself, or a folder of them. */
function skillFolders(tree: CatalogueTree, root: string, specs: readonly string[]): string[] {
  const out: string[] = []
  for (const spec of specs) {
    const path = clean(spec)
    if (path === undefined) continue
    const folder = posix.join(root, path)
    if (tree.has(posix.join(folder, 'SKILL.md'))) {
      out.push(folder === '.' ? '' : folder)
      continue
    }
    const children = new Set<string>()
    for (const file of tree.under(folder === '.' ? '' : folder)) {
      const parts = posix.relative(folder, file).split('/')
      if (parts.length === 2 && parts[1] === 'SKILL.md') children.add(posix.join(folder, parts[0] as string))
    }
    out.push(...[...children].sort())
  }
  return out
}

/** The files a spec names: a file, or the `.md` files directly in a folder. */
function markdownFiles(tree: CatalogueTree, root: string, specs: readonly string[]): string[] {
  const out: string[] = []
  for (const spec of specs) {
    const path = clean(spec)
    if (path === undefined) continue
    const target = posix.join(root, path)
    if (tree.has(target)) {
      out.push(target)
      continue
    }
    for (const file of tree.under(target)) {
      if (posix.dirname(file) === target && file.endsWith('.md') && !/^readme/i.test(posix.basename(file))) out.push(file)
    }
  }
  return out
}

async function membersOfForm(tree: CatalogueTree, form: Form, engine: Engine): Promise<ResolvedMember[]> {
  const members: ResolvedMember[] = []
  const seen = new Set<string>()
  const push = (member: ResolvedMember) => {
    const key = `${member.kind}\0${member.name}`
    if (seen.has(key)) return
    seen.add(key)
    members.push(member)
  }
  const skills = list(form.spec.skills)
  for (const folder of skillFolders(tree, form.root, skills.length > 0 ? skills : ['skills'])) {
    push(await skillMember(tree, folder, engine))
  }
  const agents = list(form.spec.agents)
  for (const file of markdownFiles(tree, form.root, agents.length > 0 ? agents : ['agents'])) {
    push(await fileMember(tree, 'agent', file, engine))
  }
  const rules = list(form.spec.rules)
  for (const file of markdownFiles(tree, form.root, rules.length > 0 ? rules : ['rules'])) {
    push(await fileMember(tree, 'rule', file, engine))
  }
  return members
}

function component(
  catalogue: string,
  kind: LibraryComponentKind,
  name: string,
  forms: readonly string[],
  members: readonly ResolvedMember[],
  extra: {
    description?: string | undefined
    version?: string | undefined
    programs?: readonly LibraryProgramDeclaration[]
    hooks?: readonly LibraryHook[]
  },
): LibraryComponent {
  return {
    id: `${catalogue}/${kind}/${name}`,
    name,
    kind,
    forms,
    ...(extra.version ? { version: extra.version } : {}),
    ...(extra.description ? { description: extra.description } : {}),
    members: members.map(({ kind: memberKind, name: memberName, originPath, landing }) => ({
      kind: memberKind,
      name: memberName,
      originPath,
      ...(landing ? { landing } : {}),
    })),
    requires: [],
    programs: extra.programs ?? [],
    hooks: extra.hooks ?? [],
  }
}

// ── programs and hooks (AD-programmes-1) ─────────────────────────────────────

/** JSON with every object's keys sorted: what a fingerprint is taken over. */
function canonicalJson(value: unknown): string {
  const sorted = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(sorted)
    if (isObject(item)) return Object.fromEntries(Object.keys(item).sort().map((key) => [key, sorted(item[key])]))
    return item
  }
  return JSON.stringify(sorted(value))
}

/** One declaration, as written, turned into Adestia's MCP grammar; the grammar's message when it refuses. */
function programOf(server: string, raw: unknown, origin: string): LibraryProgramDeclaration {
  const declaration = isObject(raw) ? raw : {}
  // Read as a component's program: a ${VAR} placeholder is copied as declared.
  const entry: Record<string, unknown> = { name: server, fromComponent: {} }
  for (const key of ['command', 'args', 'env', 'url', 'headers']) {
    if (declaration[key] !== undefined) entry[key] = declaration[key]
  }
  const issues: string[] = []
  const read = isObject(raw) ? readMcpServer(entry, server, issues) : undefined
  const invalid = read ? undefined : (issues[0] ?? `${server} must be a mapping`)
  return {
    server,
    declaration,
    origin,
    sha256: createHash('sha256').update(canonicalJson(raw)).digest('hex'),
    transport: typeof declaration.url === 'string' && typeof declaration.command !== 'string' ? 'http' : 'stdio',
    ...(invalid !== undefined ? { invalid } : {}),
  }
}

/** `{mcpServers: {…}}` or the bare `{name: {…}}` of a `.mcp.json`. */
function serversOf(file: Record<string, unknown>): Record<string, unknown> {
  return isObject(file.mcpServers) ? file.mcpServers : file
}

async function readPrograms(
  tree: CatalogueTree,
  plugin: { readonly root: string; readonly spec: Record<string, unknown>; readonly manifest: string } | undefined,
  skillFolders: readonly string[],
  log: (message: string) => void,
): Promise<LibraryProgramDeclaration[]> {
  const found: LibraryProgramDeclaration[] = []
  const add = (server: string, raw: unknown, origin: string) => {
    if (found.some((program) => program.server === server)) {
      log(`library: program ${server} is declared twice by one component; the first, in ${found.find((p) => p.server === server)?.origin}, is kept`)
      return
    }
    found.push(programOf(server, raw, origin))
  }
  for (const name of plugin ? ['.mcp.json', 'mcp.json'] : []) {
    const path = posix.join(plugin?.root ?? '', name)
    const file = tree.has(path) ? await readJson(tree, path) : undefined
    if (file) for (const [server, raw] of Object.entries(serversOf(file))) add(server, raw, path)
  }
  const root = plugin?.root ?? ''
  const declared = plugin?.spec.mcpServers
  if (isObject(declared)) {
    for (const [server, raw] of Object.entries(declared)) add(server, raw, plugin?.manifest ?? '')
  } else if (typeof declared === 'string') {
    const target = clean(declared)
    const path = target === undefined ? undefined : [posix.join(root, target), target].find((candidate) => tree.has(candidate))
    const file = path === undefined ? undefined : await readJson(tree, path)
    if (file && path !== undefined) for (const [server, raw] of Object.entries(serversOf(file))) add(server, raw, path)
  }
  for (const folder of skillFolders) {
    const path = posix.join(folder, 'agents/openai.yaml')
    if (!tree.has(path)) continue
    let parsed: unknown
    try {
      parsed = parseYaml((await tree.read(path)).toString('utf8'))
    } catch {
      continue
    }
    const tools = isObject(parsed) && isObject(parsed.dependencies) ? parsed.dependencies.tools : undefined
    for (const item of Array.isArray(tools) ? tools : []) {
      if (!isObject(item) || item.type !== 'mcp') continue
      const server = str(item.value)
      if (server !== undefined) add(server, Object.fromEntries(Object.entries(item).filter(([key]) => key !== 'type' && key !== 'value')), path)
    }
  }
  return found
}

/** `{Event: [{matcher?, hooks: [{command}]}]}`, or the same under a `hooks` key. */
function hooksIn(value: unknown): LibraryHook[] {
  const table = isObject(value) && isObject(value.hooks) ? value.hooks : value
  if (!isObject(table)) return []
  const out: LibraryHook[] = []
  for (const [event, groups] of Object.entries(table)) {
    for (const group of Array.isArray(groups) ? groups : []) {
      if (!isObject(group)) continue
      const matcher = str(group.matcher)
      const commands = Array.isArray(group.hooks) ? group.hooks : [group]
      for (const hook of commands) {
        const command = isObject(hook) ? str(hook.command) : undefined
        if (command !== undefined) out.push({ event, ...(matcher !== undefined ? { matcher } : {}), command })
      }
    }
  }
  return out
}

async function readHooks(tree: CatalogueTree, root: string, spec: Record<string, unknown>): Promise<LibraryHook[]> {
  const sources: unknown[] = []
  const declared = spec.hooks
  if (typeof declared === 'string') {
    const target = clean(declared)
    const path = target === undefined ? undefined : [posix.join(root, target), target].find((candidate) => tree.has(candidate))
    if (path !== undefined) sources.push(await readJson(tree, path))
  } else if (declared !== undefined) {
    sources.push(declared)
  }
  const standard = posix.join(root, 'hooks/hooks.json')
  if (tree.has(standard)) sources.push(await readJson(tree, standard))
  const seen = new Set<string>()
  return sources.flatMap(hooksIn).filter((hook) => {
    const key = `${hook.event}\0${hook.matcher ?? ''}\0${hook.command}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function underAny(path: string, roots: ReadonlySet<string>): boolean {
  for (const root of roots) {
    if (root === '' ? true : path.startsWith(`${root}/`)) return true
  }
  return false
}

/** Every component of a catalogue at a commit, for the active engine. */
export async function scanLibrary(options: {
  readonly tree: CatalogueTree
  readonly catalogue: string
  readonly engine: Engine
  /** Where a program declared twice by one component is said. */
  readonly log?: (message: string) => void
}): Promise<LibraryScan> {
  const { tree, catalogue, engine } = options
  const resolved: ResolvedComponent[] = []
  const taken = new Set<string>()

  // 1. Manifests: forms of one plugin are one component.
  const forms = await readForms(tree)
  const byName = new Map<string, Form[]>()
  for (const form of forms) byName.set(form.name, [...(byName.get(form.name) ?? []), form])
  const claimedRoots = new Set<string>()
  for (const form of forms) claimedRoots.add(form.root)

  for (const [name, group] of byName) {
    const chosen = chooseForm(group, engine.id)
    const members = await membersOfForm(tree, chosen, engine)
    const programs = await readPrograms(
      tree,
      { root: chosen.root, spec: chosen.spec, manifest: chosen.id },
      members.filter((member) => member.kind === 'skill').map((member) => member.folder),
      options.log ?? (() => undefined),
    )
    const hooks = await readHooks(tree, chosen.root, chosen.spec)
    const ordered = [...group].sort((a, b) => a.order - b.order)
    taken.add(`plugin\0${name}`)
    resolved.push({
      component: component(catalogue, 'plugin', name, [...new Set(ordered.map((form) => form.id))], members, {
        description: chosen.description,
        version: chosen.version,
        programs,
        hooks,
      }),
      root: chosen.root,
      form: chosen.id,
      members,
      ...(chosen.spec.dependencies !== undefined ? { dependencies: chosen.spec.dependencies } : {}),
    })
  }

  // 2. The files no manifest claimed, by their shape.
  const lone = tree.paths.filter((path) => {
    if (path.split('/').some((segment) => SKIPPED_SEGMENTS.has(segment))) return false
    // A catalogue that is one plugin still has a root instruction of its own.
    if (path === 'CLAUDE.md' || path === 'AGENTS.md') return true
    return !underAny(path, claimedRoots)
  })
  const claimed = new Set<string>()
  const add = (
    kind: LibraryComponentKind,
    name: string,
    member: ResolvedMember,
    root: string,
    extra: { description?: string; programs?: readonly LibraryProgramDeclaration[] },
  ) => {
    const key = `${kind}\0${name}`
    if (taken.has(key)) return
    taken.add(key)
    resolved.push({
      component: component(catalogue, kind, name, [], [member], extra),
      root,
      form: '',
      members: [member],
    })
  }

  for (const path of lone) {
    if (posix.basename(path) !== 'SKILL.md') continue
    const folder = posix.dirname(path) === '.' ? '' : posix.dirname(path)
    const member = await skillMember(tree, folder, engine)
    for (const file of member.files) claimed.add(file)
    const description = field(await readFields(tree, path), 'description')
    const programs = await readPrograms(tree, undefined, [folder], options.log ?? (() => undefined))
    add('skill', member.name, member, '', { ...(description ? { description } : {}), programs })
  }

  for (const path of lone) {
    if (claimed.has(path) || !path.endsWith('.md')) continue
    const base = posix.basename(path)
    const fields = await readFields(tree, path)
    const description = field(fields, 'description')
    if (!path.includes('/') && (base === 'CLAUDE.md' || base === 'AGENTS.md')) {
      const member = await fileMember(tree, 'rule', path, engine, true)
      add('instruction', member.name, member, '', { ...(description ? { description } : {}) })
      continue
    }
    const named = field(fields, 'name') !== undefined && description !== undefined
    const underAgents = path.split('/').slice(0, -1).includes('agents')
    if (/\.agent\.md$/i.test(base) ? named : underAgents && named) {
      const member = await fileMember(tree, 'agent', path, engine)
      add('agent', member.name, member, '', { ...(description ? { description } : {}) })
      continue
    }
    // A lone rule (AD-regles-2): a `.md` under a folder named `rules`, or a
    // `*.instructions.md` under a folder named `instructions`; targeting is optional.
    const folders = path.split('/').slice(0, -1)
    if (/^readme/i.test(base)) continue
    if (folders.includes('rules') || (/\.instructions\.md$/i.test(base) && folders.includes('instructions'))) {
      const member = await fileMember(tree, 'rule', path, engine)
      add('instruction', member.name, member, '', { ...(description ? { description } : {}) })
    }
  }

  resolved.sort((a, b) => a.component.id.localeCompare(b.component.id))
  return {
    commit: tree.commit,
    components: resolved,
    elsewhere: await readElsewhere(tree),
    marketplaces: await readMarketplaceNames(tree),
  }
}

/** One component of a scan, by identity. */
export function findComponent(
  scan: LibraryScan,
  kind: LibraryComponentKind,
  name: string,
): ResolvedComponent | undefined {
  return scan.components.find((entry) => entry.component.kind === kind && entry.component.name === name)
}
