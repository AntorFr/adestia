// Tâche adestia-docs-en-regle-corrections, tirée de sa fiche et d'AD-regime-1 (« Confirmation ») :
// le plafond de la charte n'est plus déclaré, l'exploration est rangée sous les maquettes, aucune
// page .md de docs/ ne reste hors des places admises.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url))
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root('.'), encoding: 'utf8', maxBuffer: 1 << 28 })
  .split('\0')
  .filter((f) => f && existsSync(root(f)))
// Écrit en morceaux : ce fichier ne doit pas porter lui-même l'ancien chemin.
const former = ['docs', 'exploration.md'].join('/')

describe('docs en règle : les deux corrections', () => {
  it('.sdlc.yaml déclare des plafonds, mais aucun pour la charte', () => {
    const ceilings = parse(readFileSync(root('.sdlc.yaml'), 'utf8')).docs.plafonds_octets as Record<string, number>
    expect(Object.keys(ceilings).length).toBeGreaterThan(0)
    expect(Object.keys(ceilings)).not.toContain('docs/charte.md')
  })

  it("l'exploration est rangée parmi les esquisses, et plus à l'ancien chemin", () => {
    expect(existsSync(root('docs/maquettes/esquisses/exploration.md'))).toBe(true)
    expect(existsSync(root(former))).toBe(false)
  })

  it('aucun .md de docs/ hors de adr, maquettes, guides, systemes et charte*', () => {
    const outside = tracked.filter(
      (f) => /^docs\/.*\.md$/.test(f) && !/^docs\/((adr|maquettes|guides|systemes)\/|charte)/.test(f),
    )
    expect(outside).toEqual([])
  })

  it("aucun fichier du dépôt ne cite l'ancien chemin", () => {
    const citing = tracked.filter((f) => readFileSync(root(f), 'utf8').includes(former))
    expect(citing).toEqual([])
  })
})
