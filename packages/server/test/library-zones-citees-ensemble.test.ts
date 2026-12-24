/**
 * Critère amendé (adestia-bibliotheque-plugin): « chaque zone de skills et d'agents qu'un pilote écrit porte dans le
 * pilote la page de doc du moteur qui la nomme, avec sa date de lecture ; l'image n'épingle aucun moteur ».
 * Preuve sur les fichiers, sans moteur lancé : les zones où l'import POSE réellement des fichiers sont celles que le
 * pilote cite, avec une page https et une date de lecture ; aucune citation ne porte de version de moteur.
 */
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { ClaudeCodeDriver, CodexDriver, CopilotDriver, type Driver } from '@antorfr/adestia-drivers'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library/plugin-catalogue')
const DOCKERFILE = join(dirname(fileURLToPath(import.meta.url)), '../../../Dockerfile')

const CASES: { id: string; driver: () => Driver; zones: string[]; pages: Record<string, string> }[] = [
  {
    id: 'claude-code',
    driver: () => new ClaudeCodeDriver({ query: (async function* () {}) as never } as never),
    zones: ['.claude/agents', '.claude/skills'],
    pages: { '.claude/skills': 'https://code.claude.com/docs/en/skills', '.claude/agents': 'https://code.claude.com/docs/en/sub-agents' },
  },
  {
    id: 'copilot-cli',
    driver: () => new CopilotDriver({ home: '/tmp/none' } as never),
    zones: ['.github/agents', '.github/skills'],
    pages: {
      '.github/skills': 'https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills',
      '.github/agents': 'https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/invoke-custom-agents',
    },
  },
  {
    id: 'codex-cli',
    driver: () => new CodexDriver({ home: '/tmp/none' } as never),
    zones: ['.agents/skills'],
    pages: { '.agents/skills': 'https://developers.openai.com/codex/skills' },
  },
]

let root: string
let instance: StartedInstance | undefined
beforeEach(async () => {
  root = await tmpDir('adestia-zones-citees-')
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

async function walk(dir: string, rel = ''): Promise<string[]> {
  const out: string[] = []
  for (const e of await readdir(join(dir, rel), { withFileTypes: true }).catch(() => [])) {
    const next = rel === '' ? e.name : `${rel}/${e.name}`
    if (e.isDirectory()) out.push(...(await walk(dir, next)))
    else out.push(next)
  }
  return out
}

describe.each(CASES)('zones posées sur $id', (c) => {
  it('chaque zone où l’import pose un fichier est citée par le pilote : page https et date de lecture, sans version de moteur', async () => {
    const workspace = join(root, 'workspace')
    const data = join(root, 'data')
    const repo = join(root, 'repo')
    await mkdir(workspace, { recursive: true })
    await mkdir(data, { recursive: true })
    await cp(FIXTURE, repo, { recursive: true })
    await git(repo, 'init', '-q', '-b', 'main')
    await git(repo, 'add', '--force', '--', '.')
    await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'first')
    const idle = join(root, 'idle.sh')
    await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
    await writeFile(
      join(root, 'adestia.config.yaml'),
      `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: ${c.id}\n  command: ${idle}\n`,
    )
    instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
    const before = await walk(workspace)
    const call = (method: string, path: string, body?: unknown) =>
      fetch(new URL(path, instance!.url), {
        method,
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
    expect((await call('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: 'catalogue-test' })).status).toBe(201)
    expect((await call('PUT', '/api/library/components/catalogue-test/plugin/revue-code')).status).toBe(201)

    // Les zones réellement écrites : dossier de moteur (deux segments) des fichiers de skills et d'agents posés.
    const landed = new Set(
      (await walk(workspace))
        .filter((f) => !before.includes(f) && /^\.(claude|github|agents|codex)\//.test(f))
        .map((f) => f.split('/').slice(0, 2).join('/')),
    )
    expect([...landed].sort()).toEqual(c.zones)

    const sources = c.driver().zoneSources?.() ?? []
    for (const zone of landed) {
      const cite = sources.find((s) => s.path === zone)
      expect(cite, `zone posée ${zone} sans citation`).toBeDefined()
      expect(cite!.page).toBe(c.pages[zone])
      expect(cite!.read).toMatch(/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
      expect(Object.keys(cite!).sort()).toEqual(['page', 'path', 'read'])
      expect(cite!.page).not.toMatch(/\d+\.\d+\.\d+/)
    }
  }, 60_000)
})

const REGLES = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library/regles')
const RULE_CASES: { id: string; driver: () => Driver; zones: string[]; rulePage?: string }[] = [
  {
    id: 'claude-code',
    driver: () => new ClaudeCodeDriver({ query: (async function* () {}) as never } as never),
    zones: ['.claude/rules', '.claude/skills'],
    rulePage: 'https://code.claude.com/docs/en/memory',
  },
  {
    id: 'copilot-cli',
    driver: () => new CopilotDriver({ home: '/tmp/none' } as never),
    zones: ['.github/instructions', '.github/skills'],
    rulePage: 'https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions',
  },
  { id: 'codex-cli', driver: () => new CodexDriver({ home: '/tmp/none' } as never), zones: ['.agents/skills'] },
]

describe.each(RULE_CASES)('zones de règles posées sur $id (style-ts)', (c) => {
  it('la zone de règles où style-ts pose un fichier est citée : page du moteur et date de lecture ; Codex n’en pose aucune', async () => {
    const workspace = join(root, 'workspace')
    const data = join(root, 'data')
    const repo = join(root, 'repo')
    await mkdir(workspace, { recursive: true })
    await mkdir(data, { recursive: true })
    await cp(REGLES, repo, { recursive: true })
    await git(repo, 'init', '-q', '-b', 'main')
    await git(repo, 'add', '--force', '--', '.')
    await git(repo, 'commit', '-q', '--no-gpg-sign', '-m', 'first')
    const idle = join(root, 'idle.sh')
    await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
    await writeFile(
      join(root, 'adestia.config.yaml'),
      `host: 127.0.0.1\nport: 0\ndataDir: ${data}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: ${c.id}\n  command: ${idle}\n`,
    )
    instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
    const call = (method: string, path: string, body?: unknown) =>
      fetch(new URL(path, instance!.url), {
        method,
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
    expect((await call('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: 'regles' })).status).toBe(201)
    expect((await call('PUT', '/api/library/components/regles/plugin/style-ts')).status).toBe(201)

    const landed = new Set(
      (await walk(workspace))
        .filter((f) => /^\.(claude|github|agents|codex)\//.test(f))
        .map((f) => f.split('/').slice(0, 2).join('/')),
    )
    expect([...landed].sort()).toEqual(c.zones)

    const sources = c.driver().zoneSources?.() ?? []
    for (const zone of landed) {
      const cite = sources.find((s) => s.path === zone)
      expect(cite, `zone posée ${zone} sans citation`).toBeDefined()
      expect(cite!.read).toMatch(/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
      expect(cite!.page).toMatch(/^https:\/\//)
      expect(cite!.page).not.toMatch(/\d+\.\d+\.\d+/)
    }
    if (c.rulePage !== undefined) expect(sources.find((s) => /rules|instructions$/.test(s.path))?.page).toBe(c.rulePage)
    else expect(sources.some((s) => /rules|instructions$/.test(s.path))).toBe(false)
  }, 60_000)
})

describe('image sans moteur', () => {
  it('le Dockerfile dit que le moteur n’est pas dans l’image et n’installe aucun paquet de moteur', async () => {
    const text = await readFile(DOCKERFILE, 'utf8')
    expect(text).toContain('NOT baked in')
    expect(text).not.toMatch(/npm (i|install)[^\n]*(@anthropic-ai\/claude-code|@openai\/codex|@github\/copilot)/)
  })
})
