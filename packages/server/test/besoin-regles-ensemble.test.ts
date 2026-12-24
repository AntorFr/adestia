/**
 * Feature `adestia-bibliotheque-regles`, B-48 for rules, P-29 steps 1-2, AD-45 (lone rule), AD-54 (rule name).
 * Ensemble level, by the library routes, on a catalogue written here from the besoin (not the dev's fixtures):
 * no engine runs, an idle command only keeps the instance up. Every expected byte is a literal written by hand.
 *
 * Plan (besoin -> case -> test):
 *   claude-code  plugin rule lands .claude/rules/<n>.md, paths: kept          -> `claude-code: ...`
 *   copilot-cli  same rule lands .github/instructions/<n>.instructions.md, applyTo of the same globs, lock says the rename
 *   codex-cli    rule not landed, reason « codex-no-targeted-rule », skill landed
 *   lone rule    lands in the same zone; bords: one string glob, no targeting, applyTo -> paths; Codex: nothing written
 *   name taken   owner's rule of the same name: 409, nothing written, owner's bytes intact; another engine's zone does not block
 *   rename       the owner's rule renamed through the rename route, then the import passes
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { MANAGED_MARKER } from '../src/skills.js'
import { type StartedInstance, start } from '../src/start.js'
import { gitRepo } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const exists = (path: string) => stat(path).then(() => true, () => false)

const SECURITE = [
  '---',
  'description: Sécurité des sources',
  'paths: ["app/**/*.py", "tests/**/*.py"]',
  '---',
  '',
  'Ne journalise jamais un jeton.',
  '',
].join('\n')
const SOBRIETE = ['---', 'description: Sobriété', 'paths: "docs/**/*.md"', '---', '', 'Écris court.', ''].join('\n')
const TOUJOURS = ['---', 'description: Toujours', '---', '', 'Dis bonjour.', ''].join('\n')
const REVUE = ['---', 'description: Relecture', 'applyTo: "src/**/*.ts, test/**/*.ts"', '---', '', 'Relis les noms.', ''].join('\n')

const CATALOGUE: Record<string, string> = {
  '.claude-plugin/marketplace.json': JSON.stringify({
    name: 'cat-regles',
    plugins: [{ name: 'atelier-regles', source: './plugins/atelier-regles', description: 'Une règle et une skill' }],
  }),
  'plugins/atelier-regles/rules/securite.md': SECURITE,
  'plugins/atelier-regles/skills/lime/SKILL.md': '---\nname: lime\ndescription: Lime le code\n---\n\n# Lime\n\nLimer.\n',
  'rules/sobriete.md': SOBRIETE,
  'rules/toujours.md': TOUJOURS,
  '.github/instructions/revue.instructions.md': REVUE,
}

let root: string
let workspace: string
let data: string
let instance: StartedInstance | undefined

async function boot(driverId: string, ownerFiles: Record<string, string> = {}): Promise<void> {
  for (const [path, text] of Object.entries(ownerFiles)) {
    await mkdir(dirname(join(workspace, path)), { recursive: true })
    await writeFile(join(workspace, path), text)
  }
  const repo = join(root, 'catalogue')
  await gitRepo(repo, CATALOGUE)
  const idle = join(root, 'idle.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: ${driverId}\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
  const declared = await api('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: 'cat-regles' })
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
const put = (kind: string, name: string) => api('PUT', `/api/library/components/cat-regles/${kind}/${name}`)
const listing = async () => (await api('GET', '/api/library/catalogues/cat-regles/components')).json.components as any[]
const lock = async () => (JSON.parse(await readFile(join(data, 'instruction-catalogues.json'), 'utf8')).imports as any[]).flatMap((i) => i.lock as any[])
const landed = async (path: string) => (await readFile(join(workspace, path), 'utf8')).replace(`${MANAGED_MARKER}\n`, '')

beforeEach(async () => {
  root = await tmpDir('adestia-regles-ens-')
  workspace = join(root, 'workspace')
  data = join(root, 'data')
  await mkdir(workspace, { recursive: true })
  await mkdir(data, { recursive: true })
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe('B-48 · a plugin rule with paths:, per engine', () => {
  it('claude-code: the rule lands in .claude/rules with its paths: untouched, the skill beside it', async () => {
    // red if the rule zone is not declared, the file lands elsewhere, or paths: is rewritten
    await boot('claude-code')
    expect((await put('plugin', 'atelier-regles')).status).toBe(201)
    expect(await landed('.claude/rules/securite.md')).toBe(SECURITE)
    expect(await exists(join(workspace, '.github/instructions'))).toBe(false)
    expect(await exists(join(workspace, '.claude/skills/lime/SKILL.md'))).toBe(true)
  })

  it('copilot-cli: the rule lands in .github/instructions/<n>.instructions.md with applyTo of the same globs, the lock names the renamed key', async () => {
    // red if paths: is kept, the globs change, the suffix is missing, or the lock does not say the key was renamed
    await boot('copilot-cli')
    expect((await put('plugin', 'atelier-regles')).status).toBe(201)
    const text = await landed('.github/instructions/securite.instructions.md')
    expect(text).toBe(SECURITE.replace('paths: ["app/**/*.py", "tests/**/*.py"]', 'applyTo: "app/**/*.py,tests/**/*.py"'))
    expect(text).not.toContain('paths:')
    expect(await exists(join(workspace, '.claude/rules'))).toBe(false)
    const entry = (await lock()).find((l) => l.file === '.github/instructions/securite.instructions.md')
    expect(entry.transform).toBe('paths-to-applyTo')
    expect(entry.rewritten).toBe(true)
  })

  it('codex-cli: the rule is not landed, the listing gives « codex-no-targeted-rule », the skill lands, the import is made', async () => {
    // red if a rule file is written for Codex (or concatenated into AGENTS.md), or the reason is missing
    await boot('codex-cli')
    const plugin = (await listing()).find((c) => c.name === 'atelier-regles')
    expect(plugin.members.find((m: any) => m.kind === 'rule').landing).toEqual({ reason: 'codex-no-targeted-rule' })
    expect(plugin.members.find((m: any) => m.kind === 'skill').landing.path).toBe('.agents/skills/lime')
    expect((await put('plugin', 'atelier-regles')).status).toBe(201)
    expect(await exists(join(workspace, '.agents/skills/lime/SKILL.md'))).toBe(true)
    for (const path of ['.claude/rules', '.github/instructions', '.codex', 'AGENTS.md', 'CLAUDE.md']) expect(await exists(join(workspace, path))).toBe(false)
    expect((await lock()).some((l) => l.kind === 'rule')).toBe(false)
  })

  it('the listing tells where the rule would land on claude-code', async () => {
    // red if E-40/E-41 have no landing path to show
    await boot('claude-code')
    const rule = (await listing()).find((c) => c.name === 'atelier-regles').members.find((m: any) => m.kind === 'rule')
    expect(rule.landing).toEqual({ path: '.claude/rules/securite.md' })
  })

  it('the listing tells where the rule would land on copilot-cli', async () => {
    await boot('copilot-cli')
    const copilot = (await listing()).find((c) => c.name === 'atelier-regles').members.find((m: any) => m.kind === 'rule')
    expect(copilot.landing).toEqual({ path: '.github/instructions/securite.instructions.md' })
  })
})

describe('AD-45 · a lone rule imported alone lands in the same zone', () => {
  it('claude-code: sobriete (one string glob) and toujours (no targeting) land unchanged in .claude/rules', async () => {
    await boot('claude-code')
    const sobriete = (await listing()).find((c) => c.name === 'sobriete')
    expect(sobriete.kind).toBe('instruction')
    expect((await put('instruction', 'sobriete')).status).toBe(201)
    expect((await put('instruction', 'toujours')).status).toBe(201)
    expect(await landed('.claude/rules/sobriete.md')).toBe(SOBRIETE)
    expect(await landed('.claude/rules/toujours.md')).toBe(TOUJOURS)
  })

  it('copilot-cli: a one-string paths: becomes applyTo with that glob, a rule without targeting is unchanged, an applyTo rule stays as it is', async () => {
    await boot('copilot-cli')
    for (const name of ['sobriete', 'toujours', 'revue']) expect((await put('instruction', name)).status).toBe(201)
    expect(await landed('.github/instructions/sobriete.instructions.md')).toBe(SOBRIETE.replace('paths: "docs/**/*.md"', 'applyTo: "docs/**/*.md"'))
    expect(await landed('.github/instructions/toujours.instructions.md')).toBe(TOUJOURS)
    expect(await landed('.github/instructions/revue.instructions.md')).toBe(REVUE)
    const entry = (await lock()).find((l) => l.file === '.github/instructions/toujours.instructions.md')
    expect(entry.transform).toBeUndefined()
  })

  it('claude-code: an applyTo rule lands with the same globs as paths:', async () => {
    await boot('claude-code')
    expect((await put('instruction', 'revue')).status).toBe(201)
    expect(await landed('.claude/rules/revue.md')).toBe(REVUE.replace('applyTo: "src/**/*.ts, test/**/*.ts"', 'paths: ["src/**/*.ts", "test/**/*.ts"]'))
  })

  it('codex-cli: the lone rule imports (201) and nothing is written', async () => {
    await boot('codex-cli')
    expect((await put('instruction', 'sobriete')).status).toBe(201)
    for (const path of ['.claude', '.github', '.codex', 'AGENTS.md']) expect(await exists(join(workspace, path))).toBe(false)
    expect((await lock()).filter((l) => l.kind === 'rule')).toEqual([])
    expect(await exists(join(workspace, '.agents/skills/sobriete'))).toBe(false)
  })

  it('a rule imported twice is refused 409 already-imported', async () => {
    await boot('claude-code')
    expect((await put('instruction', 'sobriete')).status).toBe(201)
    const again = await put('instruction', 'sobriete')
    expect(again.status).toBe(409)
    expect(again.json.error).toBe('already-imported')
  })
})

describe('AD-54 · the owner holds the rule\'s name', () => {
  const OWNER = '---\ndescription: La mienne\n---\n\nMa règle à moi.\n'

  it('claude-code: the plugin import is refused 409 name-taken, nothing written, the owner\'s file intact; the listing knew it', async () => {
    // red if the import overwrites the owner's rule, or lands the skill anyway
    await boot('claude-code', { '.claude/rules/securite.md': OWNER })
    const plugin = (await listing()).find((c) => c.name === 'atelier-regles')
    expect(plugin.nameTaken).toEqual([{ kind: 'rule', name: 'securite', path: '.claude/rules/securite.md' }])
    const refused = await put('plugin', 'atelier-regles')
    expect(refused.status).toBe(409)
    expect(refused.json.error).toBe('name-taken')
    expect(refused.json.members).toEqual([{ kind: 'rule', name: 'securite', path: '.claude/rules/securite.md' }])
    expect(await readFile(join(workspace, '.claude/rules/securite.md'), 'utf8')).toBe(OWNER)
    expect(await exists(join(workspace, '.claude/skills/lime'))).toBe(false)
  })

  it('a lone rule of the same name as the owner\'s is refused 409 the same way', async () => {
    await boot('claude-code', { '.claude/rules/sobriete.md': OWNER })
    const refused = await put('instruction', 'sobriete')
    expect(refused.status).toBe(409)
    expect(refused.json.error).toBe('name-taken')
    expect(await readFile(join(workspace, '.claude/rules/sobriete.md'), 'utf8')).toBe(OWNER)
  })

  it('the owner\'s rule in another engine\'s zone does not block: copilot-cli with .claude/rules/securite.md imports', async () => {
    await boot('copilot-cli', { '.claude/rules/securite.md': OWNER })
    expect((await put('plugin', 'atelier-regles')).status).toBe(201)
    expect(await readFile(join(workspace, '.claude/rules/securite.md'), 'utf8')).toBe(OWNER)
  })

  it('rename the owner\'s rule, then the import passes; both files are there', async () => {
    // red if the rename route refuses a rule, changes its bytes, or the import stays blocked
    await boot('claude-code', { '.claude/rules/securite.md': OWNER })
    expect((await put('plugin', 'atelier-regles')).status).toBe(409)
    const renamed = await api('POST', '/api/instructions/.claude/rules/securite.md/rename', { name: 'ma-securite' })
    expect(renamed.status).toBe(200)
    expect(renamed.json.path).toBe('.claude/rules/ma-securite.md')
    expect(await readFile(join(workspace, '.claude/rules/ma-securite.md'), 'utf8')).toBe(OWNER)
    expect(await exists(join(workspace, '.claude/rules/securite.md'))).toBe(false)
    expect((await listing()).find((c) => c.name === 'atelier-regles').nameTaken).toEqual([])
    expect((await put('plugin', 'atelier-regles')).status).toBe(201)
    expect(await landed('.claude/rules/securite.md')).toBe(SECURITE)
  })

  it('copilot-cli: the owner\'s rule is renamed with its suffix kept, then the import passes', async () => {
    await boot('copilot-cli', { '.github/instructions/securite.instructions.md': '---\napplyTo: "**"\n---\n\nMa règle.\n' })
    expect((await put('plugin', 'atelier-regles')).status).toBe(409)
    const renamed = await api('POST', '/api/instructions/.github/instructions/securite.instructions.md/rename', { name: 'ma-securite' })
    expect(renamed.status).toBe(200)
    expect(renamed.json.path).toBe('.github/instructions/ma-securite.instructions.md')
    expect((await put('plugin', 'atelier-regles')).status).toBe(201)
  })

  it('bords of the rename: an empty name is 400, a name already taken is 409, a file the library landed is refused', async () => {
    await boot('claude-code', { '.claude/rules/securite.md': OWNER, '.claude/rules/autre.md': OWNER })
    expect((await api('POST', '/api/instructions/.claude/rules/securite.md/rename', { name: '' })).status).toBe(400)
    const taken = await api('POST', '/api/instructions/.claude/rules/securite.md/rename', { name: 'autre' })
    expect(taken.status).toBe(409)
    expect(taken.json.error).toBe('name-taken')
    expect(await readFile(join(workspace, '.claude/rules/securite.md'), 'utf8')).toBe(OWNER)
    expect((await put('instruction', 'toujours')).status).toBe(201)
    const imported = await api('POST', '/api/instructions/.claude/rules/toujours.md/rename', { name: 'autrement' })
    expect(imported.status).toBe(409)
    expect(await exists(join(workspace, '.claude/rules/toujours.md'))).toBe(true)
  })
})
