/**
 * The owner's rename of one of his own agents, skills or rules (AD-compagnons-3).
 *
 * An import never renames the imported component, so when a name is taken the
 * owner renames HIS file instead. That moves the file (a skill: its folder)
 * and sets the `name` of its front matter, and nothing else: the other files
 * that cite the old name are LISTED (`instructionMentions`), never rewritten.
 * The route and the agent's `instruction_rename` tool both call this module,
 * so they cannot disagree.
 */

import { readFile, rename, stat, writeFile } from 'node:fs/promises'
import { basename, join, relative, resolve, sep } from 'node:path'

import type { InstructionZone } from '@antorfr/adestia-drivers'

import { instructionKindOf, isManaged, listInstructions, safeInstructionPath } from './instructions.js'
import type { Answer } from './library-catalogues.js'

const answer = (status: number, body?: unknown): Answer => (body === undefined ? { status } : { status, body })

/** How many files `mentions` quotes; `total` counts them all. */
const MENTIONS_SHOWN = 20
const EXCERPT_LENGTH = 200

export interface InstructionRenameContext {
  readonly workspaceRoot: string
  readonly zones: readonly InstructionZone[]
  /** Absolute paths (files and folders) an import landed; those are not the owner's to rename. */
  readonly imported?: () => Promise<ReadonlySet<string>>
}

interface Mention {
  readonly path: string
  readonly line: number
  readonly excerpt: string
}

/** The same rule as the creation sheet (`slug` of the web client): lower case, ASCII, dashes. */
function slugOf(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

interface Target {
  readonly kind: 'agent' | 'skill' | 'rule'
  /** Absolute file the request named. */
  readonly file: string
  /** What moves: the file itself, or a skill's folder. */
  readonly moved: string
  readonly zone: InstructionZone
  /** The current name, from the file name or the folder name. */
  readonly name: string
  /** Suffix an agent file carries (`.md`, `.agent.md`). */
  readonly suffix: string
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(() => true, () => false)
}

/** Which of the zone's files this request means, or why it cannot be renamed. */
function targetOf(context: InstructionRenameContext, requested: string): Target | Answer {
  const file = safeInstructionPath(context.workspaceRoot, context.zones, requested)
  if (!file) return answer(400, { error: 'not an instruction path' })
  const kind = instructionKindOf(context.workspaceRoot, context.zones, file)
  if (kind !== 'agent' && kind !== 'skill' && kind !== 'rule') {
    return answer(400, { error: 'only an agent, a skill or a rule can be renamed' })
  }
  const zone = context.zones
    .filter((candidate) => candidate.kind === kind)
    .find((candidate) => {
      const root = resolve(context.workspaceRoot, candidate.path)
      return file.startsWith(root + sep)
    })
  if (!zone) return answer(400, { error: 'not an instruction path' })
  const root = resolve(context.workspaceRoot, zone.path)
  const inside = relative(root, file).split(sep)

  if (kind === 'skill') {
    if (inside.length !== 2 || inside[1]?.toUpperCase() !== 'SKILL.MD') {
      return answer(400, { error: 'name the SKILL.md of the skill' })
    }
    const name = inside[0] ?? ''
    return { kind, file, moved: join(root, name), zone, name, suffix: '' }
  }
  const suffix = (zone.entry ?? '<name>.md').replace('<name>', '')
  const base = inside[0] ?? ''
  if (inside.length !== 1 || !base.endsWith(suffix) || base.length === suffix.length) {
    return answer(400, { error: `not ${kind === 'rule' ? 'a rule' : 'an agent'} file of this zone` })
  }
  return { kind, file, moved: file, zone, name: base.slice(0, -suffix.length), suffix }
}

const isAnswer = (value: Target | Answer): value is Answer => 'status' in value

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The owner's own files that name this agent or skill as a whole word.
 *
 * `-` and `_` belong to a name (`guide-complet` is not `guide`). One entry per
 * FILE, its first line holding the name; the first 20 by path, `total` all.
 * Marked files are the product's, not the owner's, and the renamed item
 * itself is not a mention of itself.
 */
async function mentionsOf(context: InstructionRenameContext, target: Target): Promise<{ mentions: Mention[]; total: number }> {
  const files = await listInstructions(context.workspaceRoot, context.zones)
  const own = relative(context.workspaceRoot, target.moved).split(sep).join('/')
  const frontMatterName = await readFile(target.file, 'utf8')
    .then((text) => /^---\r?\n[\s\S]*?^name:[ \t]*["']?([^"'\r\n]+?)["']?[ \t]*$/m.exec(text)?.[1])
    .catch(() => undefined)
  const names = [...new Set([target.name, frontMatterName].filter((n): n is string => !!n))]
  const word = new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${names.map(escape).join('|')})(?![\\p{L}\\p{N}_-])`, 'u')

  const found: Mention[] = []
  for (const file of files) {
    if (file.managed) continue
    if (file.path === own || file.path.startsWith(`${own}/`)) continue
    const lines = (await readFile(join(context.workspaceRoot, file.path), 'utf8').catch(() => '')).split(/\r?\n/)
    const at = lines.findIndex((line) => word.test(line))
    if (at < 0) continue
    found.push({ path: file.path, line: at + 1, excerpt: (lines[at] ?? '').trim().slice(0, EXCERPT_LENGTH) })
  }
  found.sort((a, b) => a.path.localeCompare(b.path))
  return { mentions: found.slice(0, MENTIONS_SHOWN), total: found.length }
}

/** `GET /api/instructions/<path>/mentions`. */
export async function instructionMentions(context: InstructionRenameContext, requested: string): Promise<Answer> {
  const target = targetOf(context, requested)
  if (isAnswer(target)) return target
  if (!(await exists(target.file))) return answer(404, { error: 'no such instruction' })
  return answer(200, await mentionsOf(context, target))
}

/** Sets the front matter `name` when the file has one; every other byte stays. */
function withName(markdown: string, name: string): string {
  const head = /^---\r?\n[\s\S]*?\r?\n---/.exec(markdown)
  if (!head) return markdown
  const changed = head[0].replace(/^name:.*?(\r?)$/m, `name: ${name}$1`)
  return changed === head[0] ? markdown : changed + markdown.slice(head[0].length)
}

/** `POST /api/instructions/<path>/rename` and the `instruction_rename` tool. */
export async function renameInstruction(
  context: InstructionRenameContext,
  requested: string,
  wanted: unknown,
): Promise<Answer> {
  const target = targetOf(context, requested)
  if (isAnswer(target)) return target
  if (typeof wanted !== 'string' || slugOf(wanted) === '') return answer(400, { error: 'name is required' })
  const name = slugOf(wanted)

  if (!(await exists(target.file))) return answer(404, { error: 'no such instruction' })
  if (await isManaged(target.file)) {
    return answer(409, {
      error: 'delivered',
      message: 'this file is delivered with the product and is rewritten at every start',
    })
  }
  if (context.imported && (await context.imported()).has(target.moved)) {
    return answer(409, { error: 'imported', message: 'this file came from a catalogue; remove the import instead' })
  }

  // Taken by anything — a file or a folder, marked or not — in any zone of
  // this kind, since a skill may be read from two folders of one engine.
  const destination = (zone: InstructionZone): string => {
    const root = resolve(context.workspaceRoot, zone.path)
    return join(root, target.kind === 'skill' ? name : `${name}${target.suffix}`)
  }
  for (const zone of context.zones.filter((candidate) => candidate.kind === target.kind)) {
    if (await exists(destination(zone))) return answer(409, { error: 'name-taken' })
  }

  const before = await mentionsOf(context, target)
  const moved = destination(target.zone)
  const original = await readFile(target.file, 'utf8')
  await rename(target.moved, moved)
  const landed = target.kind === 'skill' ? join(moved, basename(target.file)) : moved
  // A rule has no `name` in its front matter: no byte of it changes (AD-regles-4).
  const updated = target.kind === 'rule' ? original : withName(original, name)
  if (updated !== original) {
    try {
      await writeFile(landed, updated, 'utf8')
    } catch (error) {
      await rename(moved, target.moved).catch(() => undefined)
      throw error
    }
  }
  const path = relative(context.workspaceRoot, landed).split(sep).join('/')
  return answer(200, { path, name, ...before })
}
