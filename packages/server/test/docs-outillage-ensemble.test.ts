import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

// adestia-docs-regime-outillage : la page de l'outillage porte chaque identifiant de la liste du
// plan, chaque ADR 0500–0599 a sa ligne d'index, chaque fichier de l'inventaire déplacé est indexé,
// l'ancien dossier n'existe plus, les plafonds tiennent, aucun titre ne nomme une epic.
const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url))
const read = (p: string) => readFileSync(root(p), 'utf8')
const inv = 'docs/systemes/outillage/tests-ecran'
const invFiles = readdirSync(root(inv))
const adrs = readdirSync(root('docs/adr')).filter((f) => /^05\d\d-.*\.md$/.test(f))
const page = read('docs/systemes/outillage.md')
const corpus = [page, ...invFiles.map((f) => read(`${inv}/${f}`)), ...adrs.map((f) => read(`docs/adr/${f}`))].join('\n')

const ids = [
  'P-15', 'B-2', 'B-3', 'B-4', 'B-5', 'B-11', 'B-12', 'B-13', 'B-15', 'B-16', 'AD-2', 'AD-3',
  ...[1, 2, 3, 4, 5].map((n) => `AD-preuve-${n}`), 'AD-ecran-1',
  ...[1, 2, 3, 4, 5].map((n) => `AD-niveaux-${n}`), 'AD-ecrans-liste-1',
  ...[1, 2, 3, 4, 5, 6, 7].map((n) => `AD-ecrans-places-${n}`),
  ...[1, 2, 3].map((n) => `AD-ecrans-sans-local-${n}`), ...[1, 2, 3].map((n) => `AD-socle-${n}`),
]
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

describe('docs outillage', () => {
  it.each(ids)('%s se trouve en mot entier dans la page, l\'inventaire ou un ADR 05xx', (id) => {
    expect(new RegExp(`(?<![\\w-])${escape(id)}(?![\\w-])`).test(corpus)).toBe(true)
  })

  it('chaque ADR de la plage a sa ligne d\'index et son titre AD-', () => {
    expect(adrs.length).toBeGreaterThanOrEqual(27)
    for (const f of adrs) {
      expect(page, f).toContain(`docs/adr/${f}`)
      expect(read(`docs/adr/${f}`), f).toMatch(/^# AD-/m)
    }
    for (const m of page.matchAll(/`(docs\/adr\/05\d\d-[^`]+)`/g)) expect(existsSync(root(m[1]!)), m[1]).toBe(true)
  })

  it('l\'inventaire est à sa place : ancien dossier absent, chaque fichier indexé', () => {
    expect(existsSync(root(['docs', 'tests-ecran'].join('/')))).toBe(false)
    expect(invFiles).toContain('existants.txt')
    for (const f of invFiles) expect(page, f).toContain(`${inv}/${f}`)
  })

  it('la page ne passe pas 50 000 octets', () => {
    expect(statSync(root('docs/systemes/outillage.md')).size).toBeLessThanOrEqual(50000)
    for (const f of adrs) expect(statSync(root(`docs/adr/${f}`)).size, f).toBeLessThanOrEqual(50000)
  })

  it('aucun titre ne porte un nom d\'epic ou de feature', () => {
    const titles = [page, ...adrs.map((f) => read(`docs/adr/${f}`))]
      .flatMap((t) => t.split('\n').filter((l) => /^#{1,6} /.test(l)))
    for (const t of titles) expect(t, t).not.toMatch(/adestia-[a-z-]+|\b(epic|tranche|as built|target states)\b/i)
  })
})
