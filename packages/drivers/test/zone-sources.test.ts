import { describe, expect, it } from 'vitest'
import { ClaudeCodeDriver, CodexDriver, CopilotDriver, type Driver } from '../src/index.js'

// AD-49 / AD-plugin-9: every skill or agent zone a driver WRITES cites the engine page and the day it was read.
const drivers: Record<string, Driver> = {
  'claude-code': new ClaudeCodeDriver({ query: (async function* () {}) as never } as never),
  'copilot-cli': new CopilotDriver({ home: '/tmp/none' } as never),
  'codex-cli': new CodexDriver({ home: '/tmp/none' } as never),
}

const expected: Record<string, Record<string, string>> = {
  'claude-code': {
    '.claude/skills': 'https://code.claude.com/docs/en/skills',
    '.claude/agents': 'https://code.claude.com/docs/en/sub-agents',
    '.claude/rules': 'https://code.claude.com/docs/en/memory',
  },
  'copilot-cli': {
    '.github/skills': 'https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills',
    '.github/agents': 'https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/invoke-custom-agents',
    '.github/instructions': 'https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions',
  },
  'codex-cli': { '.agents/skills': 'https://developers.openai.com/codex/skills' },
}

describe('written zones cite their engine page and read date', () => {
  for (const [id, driver] of Object.entries(drivers)) {
    it(`${id}: skills, agents and rules zones written are each cited, with a page and a date`, () => {
      const rules = (driver.instructionPaths?.() ?? [])
        .filter((z): z is Exclude<typeof z, string> => typeof z !== 'string' && z.kind === 'rule')
        .map((z) => z.path)
      const written = [driver.skillsPath?.(), driver.agentsPath?.(), ...rules].filter((p): p is string => typeof p === 'string')
      expect(written.length).toBeGreaterThan(0)
      const sources = driver.zoneSources?.() ?? []
      for (const zone of written) {
        const source = sources.find((s) => s.path === zone)
        expect(source, `zone ${zone} has no citation`).toBeDefined()
        expect(source!.page).toMatch(/^https:\/\//)
        expect(source!.read).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(Number.isNaN(Date.parse(source!.read))).toBe(false)
      }
      expect(Object.fromEntries(sources.map((s) => [s.path, s.page]))).toEqual(expected[id])
    })
  }

  it('rule zones: claude-code and copilot-cli declare one and cite it; codex-cli declares none (AD-49)', () => {
    const rules = (id: string) =>
      (drivers[id]!.instructionPaths?.() ?? []).flatMap((z) => (typeof z !== 'string' && z.kind === 'rule' ? [z.path] : []))
    expect(rules('claude-code')).toEqual(['.claude/rules'])
    expect(rules('copilot-cli')).toEqual(['.github/instructions'])
    expect(rules('codex-cli')).toEqual([])
  })

  it('codex-cli: .codex/skills is read, never written, and carries no citation', () => {
    expect(drivers['codex-cli']!.skillsPath?.()).toBe('.agents/skills')
    expect((drivers['codex-cli']! as CodexDriver).zoneSources().map((s) => s.path)).not.toContain('.codex/skills')
  })
})
