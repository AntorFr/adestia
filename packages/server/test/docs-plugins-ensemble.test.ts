import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

// adestia-docs-regime-plugins : la page des plugins porte chaque identifiant de la liste du plan,
// chaque ADR 0300–0399 et chaque sous-page a sa ligne d'index, les plafonds tiennent, aucun titre
// ne nomme une epic ou une feature.
const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url))
const read = (p: string) => readFileSync(root(p), 'utf8')
const sub = 'docs/systemes/plugins'
const subFiles = readdirSync(root(sub)).filter((f) => f.endsWith('.md'))
const adrs = readdirSync(root('docs/adr')).filter((f) => /^03\d\d-.*\.md$/.test(f))
const page = read('docs/systemes/plugins.md')
const corpus = [page, ...subFiles.map((f) => read(`${sub}/${f}`)), ...adrs.map((f) => read(`docs/adr/${f}`))].join('\n')

const range = (p: string, a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => `${p}${a + i}`)
const ids = [
  'P-11', 'P-12', 'P-plugins-1', 'B-34', ...range('B-plugins-', 1, 4), 'E-20', ...range('E-', 22, 31), 'E-37',
  'AD-8', 'AD-14', 'AD-24', 'AD-etat-projet-1', ...range('AD-plugins-', 1, 3), ...range('AD-web-', 1, 8), 'AD-planif-1',
]
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

describe('docs plugins', () => {
  it.each(ids)('%s se trouve en mot entier dans la page, une sous-page ou un ADR 03xx', (id) => {
    expect(new RegExp(`(?<![\\w-])${escape(id)}(?![\\w-])`).test(corpus)).toBe(true)
  })

  it("chaque ADR de la plage a sa ligne d'index, son titre AD- et un fichier réel", () => {
    expect(adrs.length).toBeGreaterThanOrEqual(16)
    for (const f of adrs) {
      expect(page, f).toContain(`docs/adr/${f}`)
      expect(read(`docs/adr/${f}`), f).toMatch(/^# AD-/m)
    }
    for (const m of page.matchAll(/`(docs\/adr\/03\d\d-[^`]+)`/g)) expect(existsSync(root(m[1]!)), m[1]).toBe(true)
  })

  it('chaque sous-page est indexée par plugins.md', () => {
    expect(subFiles).toEqual(expect.arrayContaining(['extensions.md', 'ecrans.md']))
    for (const f of subFiles) expect(page, f).toContain(`${sub}/${f}`)
  })

  it('aucun fichier créé ne passe 50 000 octets', () => {
    for (const f of ['docs/systemes/plugins.md', ...subFiles.map((s) => `${sub}/${s}`), ...adrs.map((a) => `docs/adr/${a}`)])
      expect(statSync(root(f)).size, f).toBeLessThanOrEqual(50000)
  })

  it("aucun titre ne porte un nom d'epic ou de feature", () => {
    const titles = [page, ...subFiles.map((f) => read(`${sub}/${f}`)), ...adrs.map((f) => read(`docs/adr/${f}`))]
      .flatMap((t) => t.split('\n').filter((l) => /^#{1,6} /.test(l)))
    for (const t of titles) expect(t, t).not.toMatch(/adestia-[a-z-]+|\b(epic|tranche|as built|target states)\b/i)
  })
})
