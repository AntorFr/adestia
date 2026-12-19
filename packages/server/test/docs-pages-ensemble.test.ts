import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

// adestia-docs-regime-pages : la page des pages porte chaque identifiant de la liste du plan,
// chaque ADR 0200–0299 et chaque sous-page a sa ligne d'index, les plafonds tiennent, aucun titre
// ne nomme une epic ou une feature.
const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url))
const read = (p: string) => readFileSync(root(p), 'utf8')
const sub = 'docs/systemes/pages'
const subFiles = readdirSync(root(sub)).filter((f) => f.endsWith('.md'))
const adrs = readdirSync(root('docs/adr')).filter((f) => /^02\d\d-.*\.md$/.test(f))
const page = read('docs/systemes/pages.md')
const corpus = [page, ...subFiles.map((f) => read(`${sub}/${f}`)), ...adrs.map((f) => read(`docs/adr/${f}`))].join('\n')

const range = (p: string, a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => `${p}${a + i}`)
const ids = [
  'P-5', 'P-6', ...range('P-', 17, 24), 'P-synthese-1', 'B-17', ...range('B-', 23, 33), 'B-35',
  ...range('B-', 36, 41), 'B-nouvelle-page-1', 'B-entete-1', ...range('B-synthese-', 1, 5),
  ...range('E-', 3, 8), 'E-34', 'E-35', 'E-36', 'E-38', 'E-39', 'E-synthese-1', 'E-synthese-2',
  'AD-13', 'AD-21', 'AD-25', ...range('AD-', 32, 44), 'AD-deplacer-1', 'AD-deplacer-2',
  'AD-structure-1', ...range('AD-forms-', 1, 3), 'AD-etat-projet-2', 'AD-etat-projet-3',
  ...range('AD-synthese-', 1, 5), 'AD-entete-1',
]
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

describe('docs pages', () => {
  it.each(ids)('%s se trouve en mot entier dans la page, une sous-page ou un ADR 02xx', (id) => {
    expect(new RegExp(`(?<![\\w-])${escape(id)}(?![\\w-])`).test(corpus)).toBe(true)
  })

  it('chaque ADR de la plage a sa ligne d\'index, son titre AD- et un fichier réel', () => {
    expect(adrs.length).toBeGreaterThanOrEqual(30)
    for (const f of adrs) {
      expect(page, f).toContain(`docs/adr/${f}`)
      expect(read(`docs/adr/${f}`), f).toMatch(/^# AD-/m)
    }
    for (const m of page.matchAll(/`(docs\/adr\/02\d\d-[^`]+)`/g)) expect(existsSync(root(m[1]!)), m[1]).toBe(true)
  })

  it('chaque sous-page est indexée par pages.md', () => {
    expect(subFiles).toEqual(expect.arrayContaining(['ecrans.md', 'grammaire.md', 'donnees.md']))
    for (const f of subFiles) expect(page, f).toContain(`${sub}/${f}`)
  })

  it('aucun fichier créé ne passe 50 000 octets', () => {
    for (const f of ['docs/systemes/pages.md', ...subFiles.map((s) => `${sub}/${s}`), ...adrs.map((a) => `docs/adr/${a}`)])
      expect(statSync(root(f)).size, f).toBeLessThanOrEqual(50000)
  })

  it('aucun titre ne porte un nom d\'epic ou de feature', () => {
    const titles = [page, ...subFiles.map((f) => read(`${sub}/${f}`)), ...adrs.map((f) => read(`docs/adr/${f}`))]
      .flatMap((t) => t.split('\n').filter((l) => /^#{1,6} /.test(l)))
    for (const t of titles) expect(t, t).not.toMatch(/adestia-[a-z-]+|\b(epic|tranche|as built|target states)\b/i)
  })
})
