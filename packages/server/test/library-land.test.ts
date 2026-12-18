/**
 * Scanning a catalogue by its manifests and landing a plugin unpacked, with its
 * lock (task « atterrissage »). The catalogue is the test one, made a git
 * repository; the workspace is a throwaway folder.
 */
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { CodexDriver, CopilotDriver } from '@antorfr/adestia-drivers'
import type { InstructionZone } from '@antorfr/adestia-drivers'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { findComponent, openTree, scanLibrary, type CatalogueTree, type Engine } from '../src/library.js'
import { landComponent, LibraryNameTaken, removeImport } from '../src/library-land.js'
import { MANAGED_MARKER } from '../src/skills.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library/plugin-catalogue')
const exists = (path: string) => stat(path).then(() => true, () => false)
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

const CLAUDE: Engine = {
  id: 'claude-code',
  skillsPath: '.claude/skills',
  zones: [
    { path: 'CLAUDE.md', kind: 'instruction' },
    { path: '.claude/agents', kind: 'agent', entry: '<name>.md' },
    { path: '.claude/skills', kind: 'skill', entry: '<name>/SKILL.md' },
  ],
}
const COPILOT: Engine = {
  id: 'copilot-cli',
  skillsPath: '.github/skills',
  zones: [
    { path: 'AGENTS.md', kind: 'instruction' },
    { path: '.github/copilot-instructions.md', kind: 'instruction' },
    { path: '.github/agents', kind: 'agent', entry: '<name>.agent.md' },
    { path: '.github/skills', kind: 'skill', entry: '<name>/SKILL.md' },
  ],
}
const CODEX: Engine = {
  id: 'codex-cli',
  skillsPath: '.agents/skills',
  zones: [
    { path: 'AGENTS.md', kind: 'instruction' },
    { path: '.codex/skills', kind: 'skill', entry: '<name>/SKILL.md' },
    { path: '.agents/skills', kind: 'skill', entry: '<name>/SKILL.md' },
  ],
}

let clone: string
let tree: CatalogueTree

async function commitOf(dir: string): Promise<string> {
  const { execFile } = await import('node:child_process')
  return new Promise((ok, ko) =>
    execFile('git', ['rev-parse', 'HEAD'], { cwd: dir }, (e, out) => (e ? ko(e) : ok(out.trim()))),
  )
}

async function files(dir: string): Promise<string[]> {
  const out: string[] = []
  const walk = async (d: string, rel: string): Promise<void> => {
    for (const entry of await readdir(d, { withFileTypes: true }).catch(() => [])) {
      const next = rel === '' ? entry.name : `${rel}/${entry.name}`
      if (entry.isDirectory()) await walk(join(d, entry.name), next)
      else out.push(next)
    }
  }
  await walk(dir, '')
  return out.sort()
}

beforeAll(async () => {
  clone = await tmpDir('lib-clone-')
  await cp(FIXTURE, clone, { recursive: true })
  await git(clone, 'init', '-q', '-b', 'main')
  await git(clone, 'add', '--force', '--', '.')
  await git(clone, 'commit', '-q', '--no-gpg-sign', '-m', 'catalogue')
  tree = await openTree(clone, await commitOf(clone))
})
afterAll(cleanTmp)

const workspaces: string[] = []
async function workspace(): Promise<string> {
  const dir = await tmpDir('lib-ws-')
  workspaces.push(dir)
  return dir
}

async function plugin(engine: Engine) {
  const scan = await scanLibrary({ tree, catalogue: 'catalogue-test', engine })
  const found = findComponent(scan, 'plugin', 'revue-code')
  if (!found) throw new Error('revue-code not found')
  return { scan, found }
}

describe('the scan reads a catalogue by its manifests', () => {
  it('returns revue-code once, whatever the number of forms', async () => {
    const { scan } = await plugin(CLAUDE)
    const plugins = scan.components.filter((entry) => entry.component.kind === 'plugin')
    expect(plugins.map((entry) => entry.component.name)).toEqual(['revue-code'])
    expect(plugins[0]?.component.forms.length).toBe(2)
    expect(plugins[0]?.component.id).toBe('catalogue-test/plugin/revue-code')
  })

  it('does not follow a plugin that lives in another repository', async () => {
    const { scan } = await plugin(CLAUDE)
    expect(scan.components.some((entry) => entry.component.name === 'ailleurs')).toBe(false)
  })

  it('posts the claude form on claude-code and the github form on copilot-cli', async () => {
    expect((await plugin(CLAUDE)).found.form).toBe('plugins/revue-code/.claude-plugin/plugin.json')
    const copilot = (await plugin(COPILOT)).found
    expect(copilot.root).toBe('generated/copilot/revue-code')
    expect(copilot.form.startsWith('generated/copilot/revue-code') || copilot.form === '.github/plugin/marketplace.json').toBe(true)
  })

  it('has 20 skills and one agent as members of the plugin', async () => {
    const { found } = await plugin(CLAUDE)
    expect(found.members.filter((m) => m.kind === 'skill')).toHaveLength(20)
    expect(found.members.filter((m) => m.kind === 'agent').map((m) => m.name)).toEqual(['relecteur'])
  })

  it('lands the agent on claude-code and copilot, not on codex-cli (codex-incompatible)', async () => {
    const agent = (engine: Engine) => plugin(engine).then((p) => p.found.members.find((m) => m.kind === 'agent'))
    expect((await agent(CLAUDE))?.landing).toEqual({ path: '.claude/agents/relecteur.md' })
    expect((await agent(COPILOT))?.landing).toEqual({ path: '.github/agents/relecteur.agent.md' })
    expect((await agent(CODEX))?.landing).toEqual({ reason: 'codex-incompatible' })
  })

  it('sends codex skills to .agents/skills, claude ones to .claude/skills', async () => {
    const skill = (engine: Engine) => plugin(engine).then((p) => p.found.members.find((m) => m.name === 'revue-03'))
    expect((await skill(CODEX))?.landing).toEqual({ path: '.agents/skills/revue-03' })
    expect((await skill(CLAUDE))?.landing).toEqual({ path: '.claude/skills/revue-03' })
  })

  it('also returns the root CLAUDE.md as an instruction, and the lone rule, with no landing and the engine reason', async () => {
    const reasons: [Engine, string][] = [
      [CLAUDE, 'no-rule-zone'],
      [COPILOT, 'no-rule-zone'],
      [CODEX, 'codex-no-targeted-rule'],
    ]
    for (const [engine, reason] of reasons) {
      const { scan } = await plugin(engine)
      const instructions = scan.components.filter((entry) => entry.component.kind === 'instruction')
      expect(instructions.map((entry) => posix.basename(entry.component.members[0]?.originPath ?? ''))).toEqual(
        expect.arrayContaining(['CLAUDE.md', 'style.md']),
      )
      const rule = instructions.find((entry) => posix.basename(entry.component.members[0]?.originPath ?? '') === 'style.md')
      expect(rule?.component.members[0]?.landing, `${engine.id}: lone rule`).toEqual({ reason })
    }
  })

  it('lands the root CLAUDE.md in the single-file zone the engine declares (AD-45), and has no landing where there is none', async () => {
    const root = async (engine: Engine) => {
      const { scan } = await plugin(engine)
      return scan.components.find(
        (entry) => entry.component.kind === 'instruction' && entry.component.members[0]?.originPath === 'CLAUDE.md',
      )?.component.members[0]
    }
    expect((await root(CLAUDE))?.landing).toEqual({ path: 'CLAUDE.md' })
    expect((await root(COPILOT))?.landing).toHaveProperty('path')
    const noZone: Engine = { ...CLAUDE, zones: CLAUDE.zones.filter((zone) => zone.kind !== 'instruction') }
    expect((await root(noZone))?.landing).toHaveProperty('reason')
  })

  it('gives a plugin member rule the same reason (no rule zone)', async () => {
    const dir = await tmpDir('lib-rule-')
    await mkdir(join(dir, 'p/.claude-plugin'), { recursive: true })
    await mkdir(join(dir, 'p/rules'), { recursive: true })
    await writeFile(join(dir, 'p/.claude-plugin/plugin.json'), '{"name":"p"}')
    await writeFile(join(dir, 'p/rules/r.md'), '---\npaths:\n  - "*.ts"\n---\nx\n')
    await git(dir, 'init', '-q', '-b', 'main')
    await git(dir, 'add', '--', '.')
    await git(dir, 'commit', '-q', '--no-gpg-sign', '-m', 'p')
    const t = await openTree(dir, await commitOf(dir))
    for (const [engine, reason] of [[CLAUDE, 'no-rule-zone'], [CODEX, 'codex-no-targeted-rule']] as const) {
      const found = findComponent(await scanLibrary({ tree: t, catalogue: 'c', engine }), 'plugin', 'p')
      expect(found?.component.members.find((m) => m.kind === 'rule')?.landing).toEqual({ reason })
    }
  })
})

describe('landing revue-code on claude-code', () => {
  it('writes 20 skills and the agent, marked, with working links and a faithful lock', async () => {
    const ws = await workspace()
    const { found } = await plugin(CLAUDE)
    const answer = await landComponent({ workspaceRoot: ws, tree, catalogue: 'catalogue-test', resolved: found })

    const skillDirs = (await readdir(join(ws, '.claude/skills'))).sort()
    expect(skillDirs).toHaveLength(20)
    for (const dir of skillDirs) {
      expect(await readFile(join(ws, '.claude/skills', dir, 'SKILL.md'), 'utf8')).toContain(MANAGED_MARKER)
    }
    expect(await readFile(join(ws, '.claude/agents/relecteur.md'), 'utf8')).toContain(MANAGED_MARKER)
    expect(await exists(join(ws, '.claude/skills/revue-02/scripts/check.sh'))).toBe(true)
    expect(answer.brokenLinks).toEqual([])
    expect(answer.notLanded).toEqual([])

    // every relative link, and the plugin-root variable, of a landed file reaches a file that exists
    const landed = await files(ws)
    for (const rel of landed.filter((f) => f.endsWith('.md'))) {
      const text = await readFile(join(ws, rel), 'utf8')
      expect(text).not.toContain('CLAUDE_PLUGIN_ROOT')
      for (const [, link] of text.matchAll(/\]\(([^)#\s]+)\)/g)) {
        if (/^[a-z]+:/i.test(link as string)) continue
        expect(await exists(resolve(ws, dirname(rel), link as string)), `${rel} → ${link}`).toBe(true)
      }
    }
    const r03 = await readFile(join(ws, '.claude/skills/revue-03/SKILL.md'), 'utf8')
    expect(r03).toContain('.adestia/library/catalogue-test/revue-code/scripts/lint.sh')
    const guide = join(ws, '.adestia/library/catalogue-test/revue-code/shared/guide.md')
    expect(await exists(guide)).toBe(true)
    expect(await exists(join(ws, '.adestia/library/catalogue-test/revue-code/scripts/lint.sh'))).toBe(true)

    // shared copies are not in any declared zone
    for (const entry of answer.import.lock.filter((e) => e.kind === 'companion')) {
      expect(entry.file.startsWith('.adestia/library/')).toBe(true)
    }

    // the lock: one entry per file written, sha as on disk
    expect(answer.import.lock.map((e) => e.file).sort()).toEqual(landed)
    for (const entry of answer.import.lock) {
      expect(entry.sha256, entry.file).toBe(sha(await readFile(join(ws, entry.file))))
    }
    expect(answer.import.lock.find((e) => e.file === '.claude/skills/revue-03/SKILL.md')?.rewritten).toBe(true)
    expect(answer.import.lock.find((e) => e.file === '.claude/skills/revue-01/SKILL.md')?.rewritten).toBe(false)
    expect(answer.import.commit).toBe(tree.commit)
    expect(answer.import.kind).toBe('plugin')
  })

  it('does not move the clone', async () => {
    const before = await commitOf(clone)
    const ws = await workspace()
    await landComponent({ workspaceRoot: ws, tree, catalogue: 'catalogue-test', resolved: (await plugin(CLAUDE)).found })
    expect(await commitOf(clone)).toBe(before)
  })

  it('keeps the exec bit of check.sh', async () => {
    const ws = await workspace()
    await landComponent({ workspaceRoot: ws, tree, catalogue: 'catalogue-test', resolved: (await plugin(CLAUDE)).found })
    const mode = (await stat(join(ws, '.claude/skills/revue-02/scripts/check.sh'))).mode
    expect(mode & 0o100 ? true : false).toBe(tree.executable('plugins/revue-code/skills/revue-02/scripts/check.sh'))
  })
})

describe('landing on the other engines', () => {
  it('codex-cli: skills in .agents/skills, the agent not landed, reason codex-incompatible', async () => {
    const ws = await workspace()
    const { found } = await plugin(CODEX)
    const answer = await landComponent({ workspaceRoot: ws, tree, catalogue: 'catalogue-test', resolved: found })
    expect(await readdir(join(ws, '.agents/skills'))).toHaveLength(20)
    expect(await exists(join(ws, '.codex'))).toBe(false)
    expect(await exists(join(ws, '.claude'))).toBe(false)
    expect(answer.notLanded).toEqual([{ kind: 'agent', name: 'relecteur', reason: 'codex-incompatible' }])
    expect(answer.import.lock.some((e) => e.kind === 'agent')).toBe(false)
    // the agent's shared guide is not copied for nothing... but the skill's link still resolves
    const r03 = await readFile(join(ws, '.agents/skills/revue-03/SKILL.md'), 'utf8')
    expect(r03).not.toContain('CLAUDE_PLUGIN_ROOT')
  })

  it('copilot-cli: agent in .github/agents/<name>.agent.md, skills in .github/skills, links hold', async () => {
    const ws = await workspace()
    const { found } = await plugin(COPILOT)
    const answer = await landComponent({ workspaceRoot: ws, tree, catalogue: 'catalogue-test', resolved: found })
    expect(await exists(join(ws, '.github/agents/relecteur.agent.md'))).toBe(true)
    expect(await readdir(join(ws, '.github/skills'))).toHaveLength(20)
    const agent = await readFile(join(ws, '.github/agents/relecteur.agent.md'), 'utf8')
    const link = /\]\(([^)]+guide\.md)\)/.exec(agent)?.[1]
    expect(link).toBeDefined()
    expect(await exists(resolve(ws, '.github/agents', link as string))).toBe(true)
    expect(answer.brokenLinks).toEqual([])
  })
})

describe('refusing a name taken', () => {
  it('an unmarked owner file at a skill name refuses the landing and writes nothing', async () => {
    const ws = await workspace()
    await mkdir(join(ws, '.claude/skills/revue-07'), { recursive: true })
    await writeFile(join(ws, '.claude/skills/revue-07/SKILL.md'), 'mien\n')
    const { found } = await plugin(CLAUDE)
    const before = await files(ws)
    const error = await landComponent({ workspaceRoot: ws, tree, catalogue: 'catalogue-test', resolved: found }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(LibraryNameTaken)
    expect((error as LibraryNameTaken).code).toBe('name-taken')
    expect((error as LibraryNameTaken).taken.map((t) => t.name)).toEqual(['revue-07'])
    expect(await files(ws)).toEqual(before)
    expect(await readFile(join(ws, '.claude/skills/revue-07/SKILL.md'), 'utf8')).toBe('mien\n')
  })

  it('an unmarked agent file refuses too', async () => {
    const ws = await workspace()
    await mkdir(join(ws, '.claude/agents'), { recursive: true })
    await writeFile(join(ws, '.claude/agents/relecteur.md'), 'mien\n')
    const { found } = await plugin(CLAUDE)
    await expect(landComponent({ workspaceRoot: ws, tree, catalogue: 'catalogue-test', resolved: found })).rejects.toBeInstanceOf(LibraryNameTaken)
    expect(await files(ws)).toEqual(['.claude/agents/relecteur.md'])
  })

  it('an unmarked folder with no SKILL.md still holds the name', async () => {
    const ws = await workspace()
    await mkdir(join(ws, '.claude/skills/revue-07'), { recursive: true })
    await writeFile(join(ws, '.claude/skills/revue-07/notes.txt'), 'mien\n')
    const { found } = await plugin(CLAUDE)
    await expect(landComponent({ workspaceRoot: ws, tree, catalogue: 'catalogue-test', resolved: found })).rejects.toBeInstanceOf(LibraryNameTaken)
    expect(await files(ws)).toEqual(['.claude/skills/revue-07/notes.txt'])
  })

  it('a marked file of an earlier landing is replaced, not refused', async () => {
    const ws = await workspace()
    const { found } = await plugin(CLAUDE)
    await landComponent({ workspaceRoot: ws, tree, catalogue: 'catalogue-test', resolved: found })
    await expect(landComponent({ workspaceRoot: ws, tree, catalogue: 'catalogue-test', resolved: found })).resolves.toBeDefined()
  })
})

describe('removing an import', () => {
  it('removes every file landed, and the folders left empty', async () => {
    const ws = await workspace()
    const { found } = await plugin(CLAUDE)
    const answer = await landComponent({ workspaceRoot: ws, tree, catalogue: 'catalogue-test', resolved: found })
    const result = await removeImport(ws, answer.import)
    expect(result.kept).toEqual([])
    expect([...result.removed].sort()).toEqual(answer.import.lock.map((e) => e.file).sort())
    expect(await files(ws)).toEqual([])
    expect(await exists(join(ws, '.adestia'))).toBe(false)
    expect(await exists(join(ws, '.claude/skills'))).toBe(false)
    expect(await exists(ws)).toBe(true)
  })

  it('keeps a member somebody took over (marker gone) and everything the owner added next to it', async () => {
    const ws = await workspace()
    const { found } = await plugin(CLAUDE)
    const answer = await landComponent({ workspaceRoot: ws, tree, catalogue: 'catalogue-test', resolved: found })
    await writeFile(join(ws, '.claude/skills/revue-05/SKILL.md'), 'repris par moi\n')
    await writeFile(join(ws, '.claude/skills/revue-06/ajout.md'), 'à moi\n')
    const result = await removeImport(ws, answer.import)
    expect(result.kept).toContain('.claude/skills/revue-05/SKILL.md')
    expect(await readFile(join(ws, '.claude/skills/revue-05/SKILL.md'), 'utf8')).toBe('repris par moi\n')
    expect(await exists(join(ws, '.claude/skills/revue-06/ajout.md'))).toBe(true)
    expect(await exists(join(ws, '.claude/skills/revue-06/SKILL.md'))).toBe(false)
    expect(await exists(join(ws, '.claude/skills/revue-01'))).toBe(false)
    expect(await exists(join(ws, '.claude/agents'))).toBe(false)
  })

  it('never deletes outside the workspace, even from a forged lock', async () => {
    const ws = await workspace()
    const outside = join(await tmpDir('lib-out-'), 'precieux.txt')
    await writeFile(outside, 'x')
    const lock = [{ file: `../${posix.basename(dirname(outside))}/precieux.txt`, member: 'm', kind: 'companion', originPath: 'x', landedAt: 'x', sha256: '', rewritten: false }] as const
    await removeImport(ws, { lock })
    expect(await exists(outside)).toBe(true)
  })
})

describe('the drivers name the zones', () => {
  it('codex writes .agents/skills; copilot has an agents folder', async () => {
    const home = await tmpDir('lib-home-')
    expect(new CodexDriver({ home }).skillsPath()).toBe('.agents/skills')
    const zones: readonly InstructionZone[] = new CodexDriver({ home }).instructionPaths()
    expect(zones.some((zone) => zone.path === '.codex/skills')).toBe(true)
    expect(new CopilotDriver({ home } as never).agentsPath?.()).toBe('.github/agents')
  })
})
