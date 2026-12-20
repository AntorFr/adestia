/**
 * The owner renames his agent or skill (AD-compagnons-3, AD-compagnons-5): the
 * file moves and its `name` changes, no other file of his is rewritten, and
 * the files that still cite the old name are LISTED. Over HTTP on a real
 * instance, then through the `instruction_rename` tool. Expected values are
 * written out, not read back.
 */
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ConversationStore } from '../src/conversations.js'
import { ShellToolsService } from '../src/shell-tools.js'
import { MANAGED_MARKER } from '../src/skills.js'
import { type StartedInstance, start } from '../src/start.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

let root: string
let workspace: string
let instance: StartedInstance | undefined
const exists = (path: string) => stat(path).then(() => true, () => false)
const CLAUDE = '# Équipe\n\nPour relire, demande au guide.\nLe guide-complet est un autre agent.\n'
const GUIDE = '---\nname: guide\ndescription: Guide.\n---\n\nCorps du guide\r\nfin\n'

async function boot(): Promise<void> {
  const idle = join(root, 'idle-engine.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${join(root, 'data')}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: claude-code\n  command: ${idle}\n`,
  )
  instance = await start({ cwd: root, configPath: 'adestia.config.yaml', log: () => undefined })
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
const rename = (path: string, name: unknown) => api('POST', `/api/instructions/${path}/rename`, { name })

beforeEach(async () => {
  root = await tmpDir('adestia-rename-')
  workspace = join(root, 'workspace')
  await mkdir(join(workspace, '.claude/agents'), { recursive: true })
  await mkdir(join(workspace, '.claude/skills/revue'), { recursive: true })
  await writeFile(join(workspace, 'CLAUDE.md'), CLAUDE)
  await writeFile(join(workspace, '.claude/agents/guide.md'), GUIDE)
  await writeFile(join(workspace, '.claude/agents/pris.md'), '---\nname: pris\n---\n')
  await writeFile(join(workspace, '.claude/skills/revue/SKILL.md'), '---\nname: revue\ndescription: R\n---\n\n# revue\n')
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe('renaming an agent', () => {
  it('moves the file, sets its name, leaves CLAUDE.md byte for byte and lists it as a mention', async () => {
    await boot()
    const mentions = await api('GET', '/api/instructions/.claude/agents/guide.md/mentions')
    expect(mentions.status).toBe(200)
    expect(mentions.json).toEqual({
      mentions: [{ path: 'CLAUDE.md', line: 3, excerpt: 'Pour relire, demande au guide.' }],
      total: 1,
    })

    const done = await rename('.claude/agents/guide.md', 'mon-guide')
    expect(done.status).toBe(200)
    expect(done.json).toMatchObject({ path: '.claude/agents/mon-guide.md', name: 'mon-guide', total: 1 })
    expect(await exists(join(workspace, '.claude/agents/guide.md'))).toBe(false)
    expect(await readFile(join(workspace, '.claude/agents/mon-guide.md'), 'utf8')).toBe(
      GUIDE.replace('name: guide', 'name: mon-guide'),
    )
    expect(await readFile(join(workspace, 'CLAUDE.md'), 'utf8')).toBe(CLAUDE)
  })

  it('refuses a taken name with 409 and moves nothing', async () => {
    await boot()
    const out = await rename('.claude/agents/guide.md', 'pris')
    expect(out.status).toBe(409)
    expect(out.json.error).toBe('name-taken')
    expect(await readFile(join(workspace, '.claude/agents/guide.md'), 'utf8')).toBe(GUIDE)
    expect((await readdir(join(workspace, '.claude/agents'))).sort()).toEqual(['guide.md', 'pris.md'])
  })

  it('answers 404 for a missing file, 400 for a name that slugs to nothing', async () => {
    await boot()
    expect((await rename('.claude/agents/absent.md', 'x')).status).toBe(404)
    expect((await rename('.claude/agents/guide.md', '!!!')).status).toBe(400)
    expect((await rename('.claude/agents/guide.md', 42)).status).toBe(400)
    expect(await exists(join(workspace, '.claude/agents/guide.md'))).toBe(true)
  })

  it('refuses a path that leaves the zones and a file that is not an agent or a skill', async () => {
    await boot()
    expect((await rename('CLAUDE.md', 'x')).status).toBe(400)
    expect((await rename('%2e%2e/outside/guide.md', 'x')).status).toBeGreaterThanOrEqual(400)
    expect(await readFile(join(workspace, 'CLAUDE.md'), 'utf8')).toBe(CLAUDE)
  })

  it('refuses a delivered (marked) file with 409', async () => {
    await boot()
    const marked = `${MANAGED_MARKER}\n---\nname: livre\n---\n`
    await writeFile(join(workspace, '.claude/agents/livre.md'), marked)
    const out = await rename('.claude/agents/livre.md', 'mien')
    expect(out.status).toBe(409)
    expect(out.json.error).toBe('delivered')
    expect(await readFile(join(workspace, '.claude/agents/livre.md'), 'utf8')).toBe(marked)
    expect(await exists(join(workspace, '.claude/agents/mien.md'))).toBe(false)
  })

  it('a file without front matter is only moved', async () => {
    await writeFile(join(workspace, '.claude/agents/nu.md'), 'Juste du texte\n')
    await boot()
    expect((await rename('.claude/agents/nu.md', 'habille')).status).toBe(200)
    expect(await readFile(join(workspace, '.claude/agents/habille.md'), 'utf8')).toBe('Juste du texte\n')
  })

  it('does not count a marked file, the renamed file itself or a longer name as a mention', async () => {
    await writeFile(join(workspace, '.claude/agents/autre.md'), '---\nname: autre\n---\nvoir guide_bis et guide-complet\n')
    await boot()
    await writeFile(join(workspace, '.claude/agents/livre.md'), `${MANAGED_MARKER}\nle guide\n`)
    const out = await api('GET', '/api/instructions/.claude/agents/guide.md/mentions')
    expect(out.json.mentions.map((m: any) => m.path)).toEqual(['CLAUDE.md'])
  })
})

describe('renaming a skill', () => {
  it('moves its folder and changes the name of SKILL.md', async () => {
    await writeFile(join(workspace, '.claude/skills/revue/notes.md'), 'annexe\n')
    await boot()
    const out = await rename('.claude/skills/revue/SKILL.md', 'relecture')
    expect(out.status).toBe(200)
    expect(out.json.path).toBe('.claude/skills/relecture/SKILL.md')
    expect(await exists(join(workspace, '.claude/skills/revue'))).toBe(false)
    expect(await readFile(join(workspace, '.claude/skills/relecture/SKILL.md'), 'utf8')).toBe(
      '---\nname: relecture\ndescription: R\n---\n\n# revue\n',
    )
    expect(await readFile(join(workspace, '.claude/skills/relecture/notes.md'), 'utf8')).toBe('annexe\n')
  })

  it('refuses a taken name, a folder included', async () => {
    await mkdir(join(workspace, '.claude/skills/occupe'), { recursive: true })
    await boot()
    const out = await rename('.claude/skills/revue/SKILL.md', 'occupe')
    expect(out.status).toBe(409)
    expect(await exists(join(workspace, '.claude/skills/revue/SKILL.md'))).toBe(true)
  })
})

describe('mentions are capped', () => {
  it('quotes 20 files, one each, with the total of 25', async () => {
    for (let i = 0; i < 25; i += 1) {
      const name = `note-${String(i).padStart(2, '0')}.md`
      await mkdir(join(workspace, '.claude/agents'), { recursive: true })
      await writeFile(join(workspace, '.claude/agents', name), `---\nname: n${i}\n---\nguide\nencore le guide\n`)
    }
    await writeFile(join(workspace, 'CLAUDE.md'), '')
    await boot()
    const out = await api('GET', '/api/instructions/.claude/agents/guide.md/mentions')
    expect(out.status).toBe(200)
    expect(out.json.total).toBe(25)
    expect(out.json.mentions).toHaveLength(20)
    expect(new Set(out.json.mentions.map((m: any) => m.path)).size).toBe(20)
    expect(out.json.mentions[0]).toMatchObject({ line: 4 })
  })
})

describe('the instruction_rename tool', () => {
  it('renames like the route and its answer carries the mentions; a refusal is an error', async () => {
    await boot()
    const service = new ShellToolsService({
      dataDir: join(root, 'data2'),
      conversations: new ConversationStore(join(root, 'data2')),
      instructions: () => ({
        workspaceRoot: workspace,
        zones: [
          { path: 'CLAUDE.md', kind: 'instruction' },
          { path: '.claude/agents', kind: 'agent', entry: '<name>.md' },
          { path: '.claude/skills', kind: 'skill', entry: '<name>/SKILL.md' },
        ],
      }),
    })
    try {
      expect(service.specs().map((s) => s.name)).toContain('instruction_rename')
      const ctx = { userId: 'chloe', conversationId: 'c' }
      const out = await service.dispatch(ctx, 'instruction_rename', { path: '.claude/agents/guide.md', name: 'mon-guide' })
      expect(out.ok).toBe(true)
      expect(JSON.parse(out.ok ? out.text : '{}')).toMatchObject({
        path: '.claude/agents/mon-guide.md',
        mentions: [{ path: 'CLAUDE.md' }],
        total: 1,
      })
      expect(await readFile(join(workspace, 'CLAUDE.md'), 'utf8')).toBe(CLAUDE)
      const refused = await service.dispatch(ctx, 'instruction_rename', { path: '.claude/agents/mon-guide.md', name: 'pris' })
      expect(refused).toMatchObject({ ok: false, error: expect.stringContaining('name-taken') })
    } finally {
      await service.close()
    }
  })
})
