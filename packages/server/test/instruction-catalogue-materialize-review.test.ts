/**
 * Review-phase tests for catalogue materialisation: derived from the task's
 * exit criterion and the design (ARCHITECTURE.md), not from the implementation.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { instructionZones, type Driver } from '@antorfr/adestia-drivers'
import { afterEach, describe, expect, it } from 'vitest'

import { materializeItem, withdrawItem, type CatalogueItem } from '../src/instruction-catalogues.js'
import { MANAGED_MARKER } from '../src/skills.js'
import { ScriptedDriver } from './support/driver.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

afterEach(cleanTmp)

const driverWith = (paths: ReturnType<NonNullable<Driver['instructionPaths']>>) =>
  new ScriptedDriver([], { capabilities: [], instructionPaths: paths })

const SKILL = driverWith([{ path: '.claude/skills', kind: 'skill', entry: '<name>/SKILL.md' }])
const CLAUDE_MD = driverWith([{ path: 'CLAUDE.md', kind: 'instruction' }])
const AGENTS = driverWith([{ path: '.claude/agents', kind: 'agent', entry: '<name>.md' }])

const tmp = (prefix: string) => tmpDir(prefix)
async function clone(files: Record<string, string>): Promise<string> {
  const root = await tmp('adestia-rv-clone-')
  for (const [path, body] of Object.entries(files)) {
    await mkdir(join(root, path, '..'), { recursive: true })
    await writeFile(join(root, path), body)
  }
  return root
}

describe('single-file zone (CLAUDE.md, AGENTS.md)', () => {
  const item: CatalogueItem = { itemPath: 'rules/CLAUDE.md', kind: 'instruction', name: 'rules', description: 'd' }

  it('lands a stamped instruction when the file does not exist yet', async () => {
    const root = await clone({ 'rules/CLAUDE.md': '# Rules\n' })
    const workspaceRoot = await tmp('adestia-rv-ws-')
    const { landedAt } = await materializeItem({ workspaceRoot, zones: instructionZones(CLAUDE_MD), catalogueRoot: root, item, catalogueId: 'c' })
    expect(landedAt).toBe('CLAUDE.md')
    expect(await readFile(join(workspaceRoot, 'CLAUDE.md'), 'utf8')).toContain(MANAGED_MARKER)
  })

  it('refuses with a readable error, and leaves the hand-written file untouched, when it already exists', async () => {
    const root = await clone({ 'rules/CLAUDE.md': '# Rules\n' })
    const workspaceRoot = await tmp('adestia-rv-ws-')
    await writeFile(join(workspaceRoot, 'CLAUDE.md'), '# Mine\n')
    await expect(
      materializeItem({ workspaceRoot, zones: instructionZones(CLAUDE_MD), catalogueRoot: root, item, catalogueId: 'c' }),
    ).rejects.toThrow(/CLAUDE\.md.*already exists/)
    expect(await readFile(join(workspaceRoot, 'CLAUDE.md'), 'utf8')).toBe('# Mine\n')
  })

  it('withdraw removes the managed single file but never a hand-written one', async () => {
    const root = await clone({ 'rules/CLAUDE.md': '# Rules\n' })
    const workspaceRoot = await tmp('adestia-rv-ws-')
    await materializeItem({ workspaceRoot, zones: instructionZones(CLAUDE_MD), catalogueRoot: root, item, catalogueId: 'c' })
    await withdrawItem(workspaceRoot, 'CLAUDE.md')
    await expect(readFile(join(workspaceRoot, 'CLAUDE.md'), 'utf8')).rejects.toThrow()

    await writeFile(join(workspaceRoot, 'CLAUDE.md'), '# Mine\n')
    await withdrawItem(workspaceRoot, 'CLAUDE.md')
    expect(await readFile(join(workspaceRoot, 'CLAUDE.md'), 'utf8')).toBe('# Mine\n')
  })
})

describe('agent zone', () => {
  it('agent item lands as a flat stamped file in the declared agent zone', async () => {
    const root = await clone({ 'a/x.agent.md': '---\nname: x\n---\n# X\n' })
    const workspaceRoot = await tmp('adestia-rv-ws-')
    const item: CatalogueItem = { itemPath: 'a/x.agent.md', kind: 'agent', name: 'x', description: 'd' }
    const { landedAt } = await materializeItem({ workspaceRoot, zones: instructionZones(AGENTS), catalogueRoot: root, item, catalogueId: 'c' })
    expect(landedAt).toBe('.claude/agents/x.md')
    expect(await readFile(join(workspaceRoot, landedAt), 'utf8')).toContain(MANAGED_MARKER)
  })
})

describe('hostile or degenerate names', () => {
  it('an item named ".." or "." cannot land outside, or on, the zone folder', async () => {
    for (const name of ['..', '.']) {
      const root = await clone({ 's/x/SKILL.md': '# X\n' })
      const workspaceRoot = await tmp('adestia-rv-ws-')
      const { landedAt } = await materializeItem({
        workspaceRoot,
        zones: instructionZones(SKILL),
        catalogueRoot: root,
        item: { itemPath: 's/x', kind: 'skill', name, description: 'd' },
        catalogueId: 'c',
      })
      expect(landedAt.startsWith('.claude/skills/')).toBe(true)
      expect(landedAt).not.toBe('.claude/skills/')
    }
  })
})
