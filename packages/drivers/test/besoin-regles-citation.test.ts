/**
 * Feature `adestia-bibliotheque-regles`, critère amendé (owner, 2026-12-18): the proof is on the files, no engine run.
 * The rule zones of `claude-code` and `copilot-cli` carry, in the driver, the engine's documentation page that names them
 * and the date it was read; a test fails if either is missing. `codex-cli` declares no rule zone.
 *
 * Red if a rule zone loses its citation, cites a page of another host, an empty or malformed date, or a date in the future;
 * or if Codex gains a rule zone (rejected: AD-49).
 */
import { describe, expect, it } from 'vitest'

import { ClaudeCodeDriver, CodexDriver, CopilotDriver, type Driver } from '../src/index.js'

const claude: Driver = new ClaudeCodeDriver({ query: (async function* () {}) as never } as never)
const copilot: Driver = new CopilotDriver({ home: '/tmp/none' } as never)
const codex: Driver = new CodexDriver({ home: '/tmp/none' } as never)

const ruleZones = (driver: Driver) =>
  (driver.instructionPaths?.() ?? []).flatMap((z) => (typeof z !== 'string' && z.kind === 'rule' ? [z.path] : []))
const citation = (driver: Driver, zone: string) => (driver.zoneSources?.() ?? []).find((s) => s.path === zone)

describe('the rule zones cite the engine page and the day it was read', () => {
  it('claude-code: .claude/rules is cited by a code.claude.com page, with a real past date', () => {
    expect(ruleZones(claude)).toEqual(['.claude/rules'])
    const source = citation(claude, '.claude/rules')
    expect(source, 'no citation for .claude/rules').toBeDefined()
    expect(new URL(source!.page).host).toBe('code.claude.com')
    expect(source!.read).toMatch(/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
    expect(Date.parse(source!.read)).toBeLessThanOrEqual(Date.now())
  })

  it('copilot-cli: .github/instructions is cited by a docs.github.com page, with a real past date', () => {
    expect(ruleZones(copilot)).toEqual(['.github/instructions'])
    const source = citation(copilot, '.github/instructions')
    expect(source, 'no citation for .github/instructions').toBeDefined()
    expect(new URL(source!.page).host).toBe('docs.github.com')
    expect(source!.read).toMatch(/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
    expect(Date.parse(source!.read)).toBeLessThanOrEqual(Date.now())
  })

  it('codex-cli declares no rule zone and no citation for one', () => {
    expect(ruleZones(codex)).toEqual([])
    expect((codex.zoneSources?.() ?? []).map((s) => s.path)).not.toContain('.claude/rules')
    expect((codex.zoneSources?.() ?? []).map((s) => s.path)).not.toContain('.github/instructions')
  })

  it('every zone each driver writes (skills, agents, rules) has a citation: none is left bare', () => {
    for (const driver of [claude, copilot, codex]) {
      const written = [driver.skillsPath?.(), driver.agentsPath?.(), ...ruleZones(driver)].filter((p): p is string => typeof p === 'string')
      expect(written.length).toBeGreaterThan(0)
      for (const zone of written) expect(citation(driver, zone), `zone ${zone} has no citation`).toBeDefined()
    }
  })
})
