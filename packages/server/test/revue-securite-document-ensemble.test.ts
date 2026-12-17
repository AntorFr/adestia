import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

// adestia-revue-securite, critère amendé (Monsieur, 10/12) : la section sécurité d'ARCHITECTURE.md
// dit, par surface, ce qui a été relu, la menace et le verdict (sain, ou corrigé par telle tâche) ;
// aucune faille non corrigée n'y est décrite ; le carnet de travail n'est plus dans le dépôt.
const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url))
const arch = readFileSync(root('ARCHITECTURE.md'), 'utf8')
const start = arch.indexOf('## Security review of the existing code')
const end = arch.indexOf('\n## ', start + 5)
const section = start < 0 ? '' : arch.slice(start, end < 0 ? undefined : end)

const surfaces = [
  'identity gate and public routes',
  'HTML produced by the server',
  'actions triggered from another site',
  'separation between people',
  'files and content written by the agent',
  'plugins and the MCP layer',
  'inbound delegation and peer return',
  'dependencies',
]
const tasks = [
  'adestia-revue-securite-redirection',
  'adestia-revue-securite-origine',
  'adestia-revue-securite-liens-symboliques',
  'adestia-revue-securite-rappel',
  'adestia-revue-securite-url-mcp',
  'adestia-revue-securite-dependances',
]

describe('revue de sécurité — section d’ARCHITECTURE.md', () => {
  it('existe, avec exactement huit surfaces nommées', () => {
    expect(start).toBeGreaterThan(-1)
    const titres = [...section.matchAll(/^### Surface (\d+) — (.+)$/gm)]
    expect(titres.map((m) => m[1])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
    surfaces.forEach((nom, i) => expect(titres[i]?.[2]).toContain(nom))
  })

  it('chaque surface dit ce qui a été relu, puis un tableau menace / verdict', () => {
    const blocs = section.split(/^### Surface /m).slice(1)
    expect(blocs).toHaveLength(8)
    for (const b of blocs) {
      expect(b).toMatch(/\*Read:\*/)
      expect(b).toContain('| Threat | Verdict |')
      const lignes = b.split('\n').filter((l) => /^\| /.test(l) && !/^\| (Threat|---)/.test(l))
      expect(lignes.length).toBeGreaterThan(0)
      for (const l of lignes) expect(l).toMatch(/^\| [^|]{5,} \| [^|]{15,} \|$/)
    }
  })

  it('cite chacun des six correctifs', () => {
    for (const t of tasks) expect(section).toContain(`\`${t}\``)
  })

  it('ne décrit aucune faille laissée ouverte', () => {
    for (const motif of [
      /known defect/i,
      /défaut connu/i,
      /left open/i,
      /not fixed/i,
      /unfixed/i,
      /\*\*Open\*\*/,
      /\bS\d-[a-g]\d?\b/,
    ]) {
      expect(section).not.toMatch(motif)
    }
  })
})

describe('revue de sécurité — le carnet a quitté le dépôt', () => {
  const carnet = ['docs', 'revue-securite.md'].join('/')
  it('le carnet de travail n’existe plus', () => {
    expect(existsSync(root(carnet))).toBe(false)
  })
  it('aucun document de référence ne le cite encore', () => {
    for (const f of ['ARCHITECTURE.md', 'CLAUDE.md', 'README.md', 'docs/parcours.md', 'docs/ecrans.md', 'docs/donnees.md', '.agent/status.md']) {
      if (existsSync(root(f))) expect(readFileSync(root(f), 'utf8'), f).not.toContain(carnet)
    }
  })
})
