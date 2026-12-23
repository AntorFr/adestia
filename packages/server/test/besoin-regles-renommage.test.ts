/**
 * AD-regles-4 — the owner renames one of his own rules: the file moves with its
 * suffix and not one byte of it changes. Over HTTP on a real instance, then
 * through the `instruction_rename` tool. Expected values are written out.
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
// CRLF, a front matter with paths, no trailing newline, a `name:` line that must NOT be rewritten.
const COMMITS = '---\r\npaths:\r\n  - "src/**"\r\nname: commits\r\n---\r\n\r\nCorps é\r\nfin'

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
  root = await tmpDir('adestia-rename-regle-')
  workspace = join(root, 'workspace')
  await mkdir(join(workspace, '.claude/rules/sous'), { recursive: true })
  await writeFile(join(workspace, 'CLAUDE.md'), '# Équipe\n')
  await writeFile(join(workspace, '.claude/rules/commits.md'), COMMITS)
  await writeFile(join(workspace, '.claude/rules/pris.md'), 'autre\n')
  await writeFile(join(workspace, '.claude/rules/sous/profonde.md'), 'x\n')
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe('renaming a rule (AD-regles-4)', () => {
  it('moves .claude/rules/commits.md to mes-commits.md and changes no byte', async () => {
    await boot()
    const done = await rename('.claude/rules/commits.md', 'mes-commits')
    expect(done.status).toBe(200)
    expect(done.json).toMatchObject({ path: '.claude/rules/mes-commits.md' })
    expect(await exists(join(workspace, '.claude/rules/commits.md'))).toBe(false)
    expect(await readFile(join(workspace, '.claude/rules/mes-commits.md'), 'utf8')).toBe(COMMITS)
  })

  it('refuses a taken name with 409 and moves nothing', async () => {
    await boot()
    const out = await rename('.claude/rules/commits.md', 'pris')
    expect(out.status).toBe(409)
    expect(out.json.error).toBe('name-taken')
    expect(await readFile(join(workspace, '.claude/rules/commits.md'), 'utf8')).toBe(COMMITS)
    expect(await readFile(join(workspace, '.claude/rules/pris.md'), 'utf8')).toBe('autre\n')
    expect((await readdir(join(workspace, '.claude/rules'))).sort()).toEqual(['commits.md', 'pris.md', 'sous'])
  })

  it('refuses a rule that is already named so, a nested file and a delivered one', async () => {
    await boot()
    expect((await rename('.claude/rules/absente.md', 'x')).status).toBe(404)
    expect((await rename('.claude/rules/commits.md', '!!!')).status).toBe(400)
    expect((await rename('.claude/rules/sous/profonde.md', 'x')).status).toBe(400)
    expect(await exists(join(workspace, '.claude/rules/sous/profonde.md'))).toBe(true)
    const marked = `${MANAGED_MARKER}\n---\npaths: ["a"]\n---\n`
    await writeFile(join(workspace, '.claude/rules/livree.md'), marked)
    const out = await rename('.claude/rules/livree.md', 'mienne')
    expect(out.status).toBe(409)
    expect(out.json.error).toBe('delivered')
    expect(await readFile(join(workspace, '.claude/rules/livree.md'), 'utf8')).toBe(marked)
  })

  it('slugs a hostile or decorated name: no escape from .claude/rules, a taken name in another case is still taken', async () => {
    await boot()
    // Upper case collides with pris.md once slugged.
    const clash = await rename('.claude/rules/commits.md', 'PRIS')
    expect(clash.status).toBe(409)
    expect(clash.json.error).toBe('name-taken')
    // A path in the name cannot leave the zone: it becomes a flat slug.
    const out = await rename('.claude/rules/commits.md', '../../evil')
    expect(out.status).toBe(200)
    expect(out.json).toMatchObject({ path: '.claude/rules/evil.md' })
    expect(await exists(join(workspace, 'evil.md'))).toBe(false)
    expect(await readFile(join(workspace, '.claude/rules/evil.md'), 'utf8')).toBe(COMMITS)
    // A typed suffix is not kept as a suffix: one `.md`, never `.md.md`.
    const again = await rename('.claude/rules/evil.md', 'final.md')
    expect(again.status).toBe(200)
    expect(again.json.path).toMatch(/^\.claude\/rules\/final(-md)?\.md$/)
    expect(await exists(join(workspace, '.claude/rules/evil.md'))).toBe(false)
  })

  it('still refuses CLAUDE.md, which is an instruction and not a rule', async () => {
    await boot()
    expect((await rename('CLAUDE.md', 'x')).status).toBe(400)
    expect(await readFile(join(workspace, 'CLAUDE.md'), 'utf8')).toBe('# Équipe\n')
  })
})

describe('the instruction_rename tool on a rule', () => {
  it('renames like the route; a taken name is an error', async () => {
    await boot()
    const service = new ShellToolsService({
      dataDir: join(root, 'data2'),
      conversations: new ConversationStore(join(root, 'data2')),
      instructions: () => ({
        workspaceRoot: workspace,
        zones: [
          { path: 'CLAUDE.md', kind: 'instruction' },
          { path: '.claude/rules', kind: 'rule', entry: '<name>.md' },
        ],
      }),
    })
    try {
      const ctx = { userId: 'chloe', conversationId: 'c' }
      const refused = await service.dispatch(ctx, 'instruction_rename', { path: '.claude/rules/commits.md', name: 'pris' })
      expect(refused).toMatchObject({ ok: false, error: expect.stringContaining('name-taken') })
      const out = await service.dispatch(ctx, 'instruction_rename', { path: '.claude/rules/commits.md', name: 'mes-commits' })
      expect(out.ok).toBe(true)
      expect(JSON.parse(out.ok ? out.text : '{}')).toMatchObject({ path: '.claude/rules/mes-commits.md' })
      expect(await readFile(join(workspace, '.claude/rules/mes-commits.md'), 'utf8')).toBe(COMMITS)
    } finally {
      await service.close()
    }
  })
})
