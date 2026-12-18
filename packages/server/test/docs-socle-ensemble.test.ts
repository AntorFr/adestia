import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

// adestia-docs-regime-socle : la page du socle porte chaque identifiant de la liste du plan, chaque
// ADR 0001–0099 et chaque sous-page a sa ligne d'index, chaque E-n du plan a sa ligne d'inventaire,
// les plafonds tiennent, aucun titre ne nomme une epic ou une feature, les R-1 à R-15 ont leur ligne.
const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url))
const read = (p: string) => readFileSync(root(p), 'utf8')
const sub = 'docs/systemes/socle'
const subFiles = readdirSync(root(sub)).filter((f) => f.endsWith('.md'))
const adrs = readdirSync(root('docs/adr')).filter((f) => /^00\d\d-.*\.md$/.test(f))
const page = read('docs/systemes/socle.md')
const corpus = [page, ...subFiles.map((f) => read(`${sub}/${f}`)), ...adrs.filter((f) => !f.startsWith('0001')).map((f) => read(`docs/adr/${f}`))].join('\n')

const range = (p: string, a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => `${p}${a + i}`)
const ids = [
  'P-4', 'B-1', ...range('B-', 6, 10), 'B-18', 'B-19', 'E-2', 'E-19', 'E-21', 'E-32',
  'AD-1', 'AD-4', 'AD-5', 'AD-6', 'AD-7', 'AD-9', 'AD-10', 'AD-11', ...range('AD-', 15, 18),
  'AD-20', 'AD-24', 'AD-26', 'AD-27', 'AD-29', 'AD-31',
]
// les E-n des six listes du plan (socle, chat, pages, plugins, instance)
const screens = [
  ...range('E-', 1, 39), 'E-synthese-1', 'E-synthese-2',
]
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

describe('docs socle', () => {
  it.each(ids)('%s se trouve en mot entier dans la page, une sous-page ou un ADR 00xx', (id) => {
    expect(new RegExp(`(?<![\\w-])${escape(id)}(?![\\w-])`).test(corpus)).toBe(true)
  })

  it('chaque ADR 0001–0099 a sa ligne d\'index, son titre AD- et un fichier réel', () => {
    expect(adrs.length).toBeGreaterThanOrEqual(19)
    for (const f of adrs) {
      expect(page, f).toContain(`docs/adr/${f}`)
      expect(read(`docs/adr/${f}`), f).toMatch(/^# AD-/m)
    }
    for (const m of page.matchAll(/`(docs\/adr\/00\d\d-[^`]+)`/g)) expect(existsSync(root(m[1]!)), m[1]).toBe(true)
  })

  it('chaque sous-page est indexée par socle.md', () => {
    expect(subFiles).toEqual(expect.arrayContaining(['donnees.md', 'qualite.md']))
    for (const f of subFiles) expect(page, f).toContain(`${sub}/${f}`)
  })

  it.each(screens.filter((e) => e !== 'E-34' || true))('%s a sa ligne dans l\'inventaire', (e) => {
    const inv = page.slice(page.indexOf('### Inventory'), page.indexOf('### Roles'))
    expect(new RegExp(`^\\| ${escape(e)} \\|`, 'm').test(inv)).toBe(true)
  })

  it('aucun fichier créé ne passe son plafond', () => {
    for (const f of ['docs/systemes/socle.md', ...subFiles.map((s) => `${sub}/${s}`), ...adrs.map((a) => `docs/adr/${a}`)])
      expect(statSync(root(f)).size, f).toBeLessThanOrEqual(50000)
    expect(statSync(root('docs/charte.md')).size).toBeLessThanOrEqual(70000)
  })

  it('aucun titre ne porte un nom d\'epic ou de feature', () => {
    const titles = [page, read('docs/charte.md'), ...subFiles.map((f) => read(`${sub}/${f}`)), ...adrs.map((f) => read(`docs/adr/${f}`))]
      .flatMap((t) => t.split('\n').filter((l) => /^#{1,6} /.test(l)))
    for (const t of titles) expect(t, t).not.toMatch(/adestia-[a-z-]+|\b(epic|as built|target states)\b/i)
  })

  it('le registre qualite garde R-1 à R-15, la ligne R-6 et la phrase d\'inventaire du test de dette', () => {
    const q = read(`${sub}/qualite.md`)
    for (const n of range('', 1, 15)) expect(q, `R-${n}`).toMatch(new RegExp(`^\\| R-${n} \\|`, 'm'))
    expect(q).toMatch(/The final inventory is \*\*\d+\*\*/)
  })

  it('la charte ne renvoie plus aux sources de doc', () => {
    expect(read('docs/charte.md')).not.toMatch(/docs\/ecrans\.md|DESIGN\.md/)
  })
})
