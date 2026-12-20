import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

// adestia-revue-securite : le carnet de travail de la revue n'est plus dans le dépôt, et aucun
// document de référence ne le cite. (La section de revue, récit d'une relecture passée, n'est plus
// dans ARCHITECTURE.md : ses règles présentes sont dans docs/systemes/instance.md.)
const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url))

describe('revue de sécurité — le carnet a quitté le dépôt', () => {
  const carnet = ['docs', 'revue-securite.md'].join('/')
  it('le carnet de travail n’existe plus', () => {
    expect(existsSync(root(carnet))).toBe(false)
  })
  it('aucun document de référence ne le cite encore', () => {
    for (const f of ['ARCHITECTURE.md', 'CLAUDE.md', 'README.md', 'docs/systemes/instance.md', 'docs/systemes/socle.md', '.agent/status.md']) {
      if (existsSync(root(f))) expect(readFileSync(root(f), 'utf8'), f).not.toContain(carnet)
    }
  })
})
