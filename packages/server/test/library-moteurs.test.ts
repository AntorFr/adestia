/** AD-plugin-9, on files only: per driver, `revue-code` lands under the zone that driver declares; no engine is run. */
import { cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { git } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/library/plugin-catalogue')
const exists = (p: string) => stat(p).then(() => true, () => false)
const PLUGIN = '/api/library/components/catalogue-test/plugin/revue-code'

const CASES = [
  { id: 'claude-code', skills: '.claude/skills', agents: '.claude/agents', foreign: ['.agents/skills', '.github/skills', '.github/agents', '.codex/skills'] },
  { id: 'copilot-cli', skills: '.github/skills', agents: '.github/agents', foreign: ['.claude/skills', '.claude/agents', '.agents/skills', '.codex/skills'] },
  { id: 'codex-cli', skills: '.agents/skills', agents: undefined, foreign: ['.codex/skills', '.claude/skills', '.claude/agents', '.github/skills', '.github/agents', '.codex/agents'] },
] as const

let root: string
let instance: StartedInstance | undefined

async function files(dir: string): Promise<string[]> {
  const out: string[] = []
  const walk = async (d: string, rel: string): Promise<void> => {
    for (const e of await readdir(d, { withFileTypes: true }).catch(() => [])) {
      const next = rel === '' ? e.name : `${rel}/${e.name}`
      if (e.isDirectory()) await walk(join(d, e.name), next)
      else out.push(next)
    }
  }
  await walk(dir, '')
  return out.sort()
}

beforeEach(async () => {
  root = await tmpDir('adestia-moteurs-')
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

describe.each(CASES)('revue-code on $id', (c) => {
  it('lands every file under the zone the driver declares, and every rewritten link reaches a file outside any zone', async () => {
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
    const baseline = await files(workspace)
    const call = async (method: string, path: string, body?: unknown) => {
      const r = await fetch(new URL(path, instance!.url), {
        method,
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
      const t = await r.text()
      return { status: r.status, json: t === '' ? undefined : JSON.parse(t) }
    }
    expect((await call('POST', '/api/instruction-catalogues', { repo, ref: 'main', id: 'catalogue-test' })).status).toBe(201)
    const put = await call('PUT', PLUGIN)
    expect(put.status).toBe(201)
    expect(put.json.brokenLinks).toEqual([])

    const ours = (await files(workspace)).filter((f) => !baseline.includes(f))
    const skillFiles = ours.filter((f) => f.startsWith(`${c.skills}/`))
    expect(ours.filter((f) => f.endsWith('/SKILL.md') && f.startsWith(`${c.skills}/revue-`))).toHaveLength(20)
    for (const f of ours.filter((f) => f.endsWith('/SKILL.md'))) expect(f.startsWith(`${c.skills}/`), f).toBe(true)
    expect(skillFiles).toContain(`${c.skills}/revue-02/scripts/check.sh`)

    if (c.agents) {
      expect(ours).toContain(`${c.agents}/relecteur${c.id === 'copilot-cli' ? '.agent' : ''}.md`)
    } else {
      const listed = await call('GET', PLUGIN)
      expect(JSON.stringify(listed.json.notLanded)).toContain('codex-incompatible')
      expect(ours.some((f) => /relecteur/.test(f) && f.startsWith('.'))).toBe(false)
    }
    for (const z of c.foreign) expect(await files(join(workspace, z)), `${z} must hold nothing of ours`).toEqual([])

    const zones = [c.skills, ...(c.agents ? [c.agents] : [])]
    let checked = 0
    for (const rel of ours.filter((f) => f.endsWith('.md'))) {
      const text = await readFile(join(workspace, rel), 'utf8')
      expect(text, rel).not.toContain('CLAUDE_PLUGIN_ROOT')
      const targets: string[] = []
      for (const [, l] of text.matchAll(/\]\(([^)#\s]+)\)/g)) if (!/^[a-z]+:/i.test(l!)) targets.push(l!)
      for (const [, l] of text.matchAll(/`((?:\.\.?\/)[^`\s]+)`/g)) targets.push(l!)
      for (const link of targets) {
        const abs = resolve(workspace, dirname(rel), link)
        expect(await exists(abs), `${rel} → ${link}`).toBe(true)
        const inWorkspace = relative(workspace, abs)
        // A shared file lives outside every declared zone; a link to a sibling inside the skill folder is the skill's own.
        if (!inWorkspace.startsWith(dirname(rel))) {
          expect(zones.some((z) => inWorkspace.startsWith(`${z}/`)), `${rel} → ${link} lands inside a zone`).toBe(false)
        }
        checked++
      }
    }
    expect(checked).toBeGreaterThan(0)
    const lint = await readFile(join(workspace, `${c.skills}/revue-03/SKILL.md`), 'utf8')
    expect(lint).toMatch(/`\.[^`]*scripts\/lint\.sh`/)
  }, 60_000)
})
