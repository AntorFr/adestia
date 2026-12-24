/**
 * The test catalogue `maj` (AD-maj-8): a git repository built by the test in
 * three commits. v1: plugin `style` (skills `nommer`, `formater`, `ancien`;
 * programs `lint-serveur`, `fmt-serveur`), plugin `outils` (a skill `nommer`
 * byte for byte `style`'s: a shared member), plugin `conventions-git`.
 * v2: `style`'s `formater` changed, `ancien` removed, a dependency on
 * `conventions-git`, program `audit` gained, `fmt-serveur`'s command changed.
 * v3: `style`'s `nommer` changed, nothing else.
 */

import { execFile } from 'node:child_process'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'

import { git } from './git.js'

const run = promisify(execFile)

const skill = (name: string, body: string): string => `---\nname: ${name}\ndescription: La skill ${name}\n---\n\n${body}\n`
const NOMMER_V1 = skill('nommer', 'Un nom dit ce que la chose fait.')

function plugin(name: string, extra: Record<string, unknown> = {}): string {
  return `${JSON.stringify({ name, version: '1.0.0', description: `Le plugin ${name}`, ...extra }, null, 2)}\n`
}

const mcp = (servers: Record<string, { command: string; args: string[] }>): string =>
  `${JSON.stringify({ mcpServers: servers }, null, 2)}\n`

const MARKETPLACE = `${JSON.stringify(
  {
    name: 'maj',
    plugins: [
      { name: 'style', source: './plugins/style', description: 'Le style' },
      { name: 'outils', source: './plugins/outils', description: 'Des outils' },
      { name: 'conventions-git', source: './plugins/conventions-git', description: 'Les conventions de commit' },
    ],
  },
  null,
  2,
)}\n`

const V1: Record<string, string> = {
  '.claude-plugin/marketplace.json': MARKETPLACE,
  'plugins/style/.claude-plugin/plugin.json': plugin('style'),
  'plugins/style/skills/nommer/SKILL.md': NOMMER_V1,
  'plugins/style/skills/formater/SKILL.md': skill('formater', 'Formater avec deux espaces.'),
  'plugins/style/skills/ancien/SKILL.md': skill('ancien', 'Une skill qui partira.'),
  'plugins/style/.mcp.json': mcp({
    'lint-serveur': { command: 'node', args: ['lint.js'] },
    'fmt-serveur': { command: 'node', args: ['fmt.js', '--v1'] },
  }),
  'plugins/outils/.claude-plugin/plugin.json': plugin('outils'),
  'plugins/outils/skills/nommer/SKILL.md': NOMMER_V1,
  'plugins/conventions-git/.claude-plugin/plugin.json': plugin('conventions-git'),
  'plugins/conventions-git/skills/regle-commit/SKILL.md': skill('regle-commit', 'Un message de commit dit pourquoi.'),
}

async function write(dir: string, path: string, body: string): Promise<void> {
  await mkdir(dirname(join(dir, path)), { recursive: true })
  await writeFile(join(dir, path), body)
}

async function commit(dir: string, message: string): Promise<string> {
  await git(dir, 'add', '-A', '--', '.')
  await git(dir, 'commit', '-q', '--no-gpg-sign', '--allow-empty', '-m', message)
  return (await run('git', ['rev-parse', 'HEAD'], { cwd: dir })).stdout.trim()
}

export interface MajCatalogue {
  readonly dir: string
  readonly v1: string
  readonly v2: string
  readonly v3: string
}

/** Builds `dir` as a repository holding v1, v2, v3 in that order, left at v1 (use `moveTo`). */
export async function buildMaj(dir: string): Promise<MajCatalogue> {
  await mkdir(dir, { recursive: true })
  await git(dir, 'init', '-q', '-b', 'main')
  for (const [path, body] of Object.entries(V1)) await write(dir, path, body)
  const v1 = await commit(dir, 'v1')

  await write(dir, 'plugins/style/skills/formater/SKILL.md', skill('formater', 'Formater avec quatre espaces.'))
  await rm(join(dir, 'plugins/style/skills/ancien'), { recursive: true })
  await write(dir, 'plugins/style/.claude-plugin/plugin.json', plugin('style', { dependencies: ['conventions-git'] }))
  await write(
    dir,
    'plugins/style/.mcp.json',
    mcp({
      'lint-serveur': { command: 'node', args: ['lint.js'] },
      'fmt-serveur': { command: 'node', args: ['fmt.js', '--v2'] },
      audit: { command: 'node', args: ['audit.js'] },
    }),
  )
  const v2 = await commit(dir, 'v2')

  await write(dir, 'plugins/style/skills/nommer/SKILL.md', skill('nommer', 'Un nom dit ce que la chose fait, et rien d’autre.'))
  const v3 = await commit(dir, 'v3')

  await run('git', ['reset', '--hard', '-q', v1], { cwd: dir })
  return { dir, v1, v2, v3 }
}

/** The ref `main` of the repository moved to a commit of the catalogue. */
export async function moveTo(dir: string, commitSha: string): Promise<void> {
  await run('git', ['reset', '--hard', '-q', commitSha], { cwd: dir })
}
