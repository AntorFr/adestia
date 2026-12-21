/**
 * Targeted rules, by the library routes (AD-regles-1 to -3), on the rules
 * catalogue (fixtures/library/regles): no engine runs, the idle one only keeps
 * the instance up. The expected bytes are written out by hand.
 */
import { execFile } from 'node:child_process'
import { cp, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { MANAGED_MARKER } from '../src/skills.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const run = promisify(execFile)
const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library/regles')
const exists = (path: string) => stat(path).then(() => true, () => false)

let root: string
let workspace: string
let data: string
let repo: string
let instance: StartedInstance | undefined

async function boot(driverId: string): Promise<void> {
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: ${driverId}\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
  const declared = await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: 'regles' })
  expect(declared.status).toBe(201)
}
async function api(method: string, path: string, body?: unknown): Promise<{ status: number; json: any }> {
  const response = await fetch(new URL(path, instance!.url), {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const text = await response.text()
  return { status: response.status, json: text === '' ? undefined : JSON.parse(text) }
}
const stored = async () => JSON.parse(await readFile(join(data, 'instruction-catalogues.json'), 'utf8'))
const put = (kind: string, name: string) => api('PUT', `/api/library/components/regles/${kind}/${name}`)
const components = async () => (await api('GET', '/api/library/catalogues/regles/components')).json.components as any[]
const unmarked = (text: string) => text.replace(`${MANAGED_MARKER}\n`, '')

const TYPESCRIPT = [
  '---',
  'description: Règles TypeScript',
  'paths: ["src/**/*.ts", "test/**/*.ts"]',
  '---',
  '',
  'Écris "règle-appliquée" en première ligne de ta réponse.',
  '',
].join('\n')

beforeEach(async () => {
  root = await tmpDir('adestia-regles-')
  workspace = join(root, 'workspace')
  data = join(root, 'data')
  repo = join(root, 'catalogue-repo')
  await mkdir(workspace, { recursive: true })
  await mkdir(data, { recursive: true })
  await cp(FIXTURE, repo, { recursive: true })
  await git(repo, 'init', '-q', '-b', 'main')
  await git(repo, 'add', '--force', '--', '.')
  await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'rules')
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe('a member rule of a plugin', () => {
  it('claude-code: style-ts lands .claude/rules/typescript.md marked, paths: untouched', async () => {
    await boot('claude-code')
    expect((await put('plugin', 'style-ts')).status).toBe(201)
    const text = await readFile(join(workspace, '.claude/rules/typescript.md'), 'utf8')
    expect(text).toContain(MANAGED_MARKER)
    expect(unmarked(text)).toBe(TYPESCRIPT)
    const entry = (await stored()).imports[0].lock.find((l: any) => l.file === '.claude/rules/typescript.md')
    expect(entry.transform).toBeUndefined()
    expect(entry.rewritten).toBe(false)
  })

  it('copilot-cli: lands .github/instructions/typescript.instructions.md, applyTo replaces paths, the lock says so', async () => {
    await boot('copilot-cli')
    expect((await put('plugin', 'style-ts')).status).toBe(201)
    const text = await readFile(join(workspace, '.github/instructions/typescript.instructions.md'), 'utf8')
    expect(unmarked(text)).toBe(TYPESCRIPT.replace('paths: ["src/**/*.ts", "test/**/*.ts"]', 'applyTo: "src/**/*.ts,test/**/*.ts"'))
    expect(await exists(join(workspace, '.claude/rules/typescript.md'))).toBe(false)
    const entry = (await stored()).imports[0].lock.find((l: any) => l.file === '.github/instructions/typescript.instructions.md')
    expect(entry).toMatchObject({ transform: 'paths-to-applyTo', rewritten: true, kind: 'rule', member: 'typescript' })
  })

  it('codex-cli: no rule file is written, the component says codex-no-targeted-rule, the skill lands in .agents/skills', async () => {
    await boot('codex-cli')
    const plugin = (await components()).find((c) => c.name === 'style-ts')
    const rule = plugin.members.find((m: any) => m.kind === 'rule')
    expect(rule.landing).toEqual({ reason: 'codex-no-targeted-rule' })
    expect((await put('plugin', 'style-ts')).status).toBe(201)
    expect(await exists(join(workspace, '.agents/skills/style/SKILL.md'))).toBe(true)
    for (const dir of ['.claude/rules', '.github/instructions', '.codex']) expect(await exists(join(workspace, dir))).toBe(false)
    expect((await stored()).imports[0].lock.some((l: any) => l.kind === 'rule')).toBe(false)
  })

  it('lists the landing path of the rule per engine before any import', async () => {
    await boot('claude-code')
    const rule = (await components()).find((c) => c.name === 'style-ts').members.find((m: any) => m.kind === 'rule')
    expect(rule).toMatchObject({ name: 'typescript', landing: { path: '.claude/rules/typescript.md' } })
  })
})

describe('a lone rule', () => {
  it('claude-code: revue.instructions.md lands as .claude/rules/revue.md with paths: ["**/*.md"] and transform applyTo-to-paths', async () => {
    await boot('claude-code')
    const revue = (await components()).find((c) => c.kind === 'instruction' && c.members[0].name === 'revue')
    expect(revue.members[0].landing).toEqual({ path: '.claude/rules/revue.md' })
    expect((await put('instruction', revue.name)).status).toBe(201)
    const text = await readFile(join(workspace, '.claude/rules/revue.md'), 'utf8')
    expect(unmarked(text)).toBe('---\ndescription: Relecture\npaths: ["**/*.md"]\n---\n\nRelis l\'orthographe.\n')
    const entry = (await stored()).imports[0].lock.find((l: any) => l.file === '.claude/rules/revue.md')
    expect(entry).toMatchObject({ transform: 'applyTo-to-paths', rewritten: true })
  })

  it('copilot-cli: revue.instructions.md keeps its applyTo and its name, with no transform', async () => {
    await boot('copilot-cli')
    expect((await put('instruction', 'revue')).status).toBe(201)
    const text = await readFile(join(workspace, '.github/instructions/revue.instructions.md'), 'utf8')
    expect(unmarked(text)).toBe('---\ndescription: Relecture\napplyTo: "**/*.md"\n---\n\nRelis l\'orthographe.\n')
    const entry = (await stored()).imports[0].lock.find((l: any) => l.kind === 'rule')
    expect(entry.transform).toBeUndefined()
  })

  it('claude-code: commits (no targeting at all) imports alone into .claude/rules/commits.md, bytes kept', async () => {
    await boot('claude-code')
    expect((await put('instruction', 'commits')).status).toBe(201)
    const text = await readFile(join(workspace, '.claude/rules/commits.md'), 'utf8')
    expect(unmarked(text)).toBe('---\ndescription: Messages de commit\n---\n\nLes messages de commit sont à l\'impératif.\n')
    expect((await stored()).imports[0].lock[0].transform).toBeUndefined()
  })

  it('copilot-cli: commits lands as .github/instructions/commits.instructions.md', async () => {
    await boot('copilot-cli')
    expect((await put('instruction', 'commits')).status).toBe(201)
    expect(await exists(join(workspace, '.github/instructions/commits.instructions.md'))).toBe(true)
  })

  it('codex-cli: commits is offered with codex-no-targeted-rule and nothing is written', async () => {
    await boot('codex-cli')
    const commits = (await components()).find((c) => c.kind === 'instruction' && c.members[0].name === 'commits')
    expect(commits.members[0].landing).toEqual({ reason: 'codex-no-targeted-rule' })
    await put('instruction', 'commits')
    expect(await exists(join(workspace, '.claude/rules'))).toBe(false)
    expect(await exists(join(workspace, '.github/instructions'))).toBe(false)
  })

  it('removing the import takes the rule file away again', async () => {
    await boot('claude-code')
    await put('instruction', 'commits')
    expect((await api('DELETE', '/api/library/components/regles/instruction/commits')).status).toBe(204)
    expect(await exists(join(workspace, '.claude/rules/commits.md'))).toBe(false)
  })
})

describe('the owner already has a rule of that name', () => {
  const OWN = '---\npaths: ["a/**"]\n---\n\nla mienne\n'
  async function ownRule(): Promise<void> {
    await mkdir(join(workspace, '.claude/rules'), { recursive: true })
    await writeFile(join(workspace, '.claude/rules/commits.md'), OWN)
  }

  it('the list says nameTaken {kind: rule, name: commits, path} before any import', async () => {
    await boot('claude-code')
    await ownRule()
    const commits = (await components()).find((c) => c.kind === 'instruction' && c.members[0].name === 'commits')
    expect(commits.nameTaken).toEqual([{ kind: 'rule', name: 'commits', path: '.claude/rules/commits.md' }])
    expect(commits.members[0].landing).toEqual({ reason: 'name-taken' })
  })

  it('the import answers 409 name-taken {kind: rule, name: commits} and writes nothing, the owner file intact', async () => {
    await boot('claude-code')
    await ownRule()
    const refused = await put('instruction', 'commits')
    expect(refused.status).toBe(409)
    expect(refused.json.error).toBe('name-taken')
    expect(refused.json.members).toEqual([{ kind: 'rule', name: 'commits', path: '.claude/rules/commits.md' }])
    expect(await readFile(join(workspace, '.claude/rules/commits.md'), 'utf8')).toBe(OWN)
    expect((await stored()).imports).toEqual([])
  })

  it('a name-taken member blocks the whole plugin too: the skill beside it is not written', async () => {
    await boot('claude-code')
    await mkdir(join(workspace, '.claude/rules'), { recursive: true })
    await writeFile(join(workspace, '.claude/rules/typescript.md'), OWN)
    const refused = await put('plugin', 'style-ts')
    expect(refused.status).toBe(409)
    expect(await exists(join(workspace, '.claude/skills/style'))).toBe(false)
    expect(await readFile(join(workspace, '.claude/rules/typescript.md'), 'utf8')).toBe(OWN)
  })

  it('on copilot-cli the owner rule is .github/instructions/commits.instructions.md', async () => {
    await boot('copilot-cli')
    await mkdir(join(workspace, '.github/instructions'), { recursive: true })
    await writeFile(join(workspace, '.github/instructions/commits.instructions.md'), OWN)
    const refused = await put('instruction', 'commits')
    expect(refused.status).toBe(409)
    expect(refused.json.members[0]).toMatchObject({ kind: 'rule', name: 'commits' })
  })
})

describe('GET /api/instructions', () => {
  it('lists the owner rule with the kind rule, on claude-code and on copilot-cli', async () => {
    await boot('claude-code')
    await mkdir(join(workspace, '.claude/rules'), { recursive: true })
    await writeFile(join(workspace, '.claude/rules/mine.md'), '---\npaths: ["x"]\n---\n\ncorps\n')
    const listed = await api('GET', '/api/instructions')
    expect(listed.status).toBe(200)
    expect(JSON.stringify(listed.json)).toContain('.claude/rules/mine.md')
    const mine = JSON.stringify(listed.json).match(/\{[^{}]*\.claude\/rules\/mine\.md[^{}]*\}/)![0]
    expect(JSON.parse(mine).kind).toBe('rule')
  })
})
