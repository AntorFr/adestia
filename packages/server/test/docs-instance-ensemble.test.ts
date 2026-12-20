import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

// adestia-docs-regime-instance : la page de l'instance et ses sous-pages portent chaque identifiant
// de la liste du plan, chaque ADR 0400–0499 a sa ligne d'index, les plafonds tiennent, aucun
// chapitre ne porte le nom d'une epic ou d'une feature.
const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url))
const read = (p: string) => readFileSync(root(p), 'utf8')
const pages = ['docs/systemes/instance.md', 'docs/systemes/instance/mcp.md', 'docs/systemes/instance/instructions.md']
const adrDir = root('docs/adr')
const adrs = readdirSync(adrDir).filter((f) => /^04\d\d-.*\.md$/.test(f))
const corpus = [...pages, ...adrs.map((f) => `docs/adr/${f}`)].map(read).join('\n')

const ids = [
  'P-1', 'P-7', 'P-8', 'P-9', 'P-10', 'P-13', 'P-14', 'B-20', 'B-21', 'E-1', 'E-9', 'E-10', 'E-11',
  'E-12', 'E-13', 'E-14', 'E-15', 'E-33', 'AD-22', 'AD-30', 'AD-acces-refuse-1', 'AD-acces-refuse-2',
  'AD-version-1', 'AD-zombies-1',
]
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

describe('docs instance', () => {
  it.each(ids)('%s se trouve en mot entier dans la page, ses sous-pages ou un ADR 04xx', (id) => {
    expect(new RegExp(`(?<![\\w-])${escape(id)}(?![\\w-])`).test(corpus)).toBe(true)
  })

  it('chaque ADR de la plage a sa ligne d\'index dans instance.md, et son fichier existe', () => {
    const page = read('docs/systemes/instance.md')
    expect(adrs.length).toBeGreaterThanOrEqual(6)
    for (const f of adrs) {
      expect(page, f).toContain(`docs/adr/${f}`)
      expect(read(`docs/adr/${f}`), f).toMatch(/^# AD-/m)
    }
    for (const m of page.matchAll(/`(docs\/adr\/04\d\d-[^`]+)`/g)) expect(existsSync(root(m[1]!)), m[1]).toBe(true)
  })

  it('chaque sous-page est indexée par instance.md, et aucune ne passe 50 000 octets', () => {
    const page = read('docs/systemes/instance.md')
    for (const p of pages) {
      expect(statSync(root(p)).size, p).toBeLessThanOrEqual(50000)
      if (p !== pages[0]) expect(page, p).toContain(`\`${p}\``)
    }
  })

  it('aucun titre ne porte un nom d\'epic ou de feature', () => {
    const titles = [...pages.map(read), ...adrs.map((f) => read(`docs/adr/${f}`))]
      .flatMap((t) => t.split('\n').filter((l) => /^#{1,6} /.test(l)))
    for (const t of titles) expect(t, t).not.toMatch(/adestia-[a-z-]+|\b(epic|tranche|as built|target states)\b/i)
  })
})
