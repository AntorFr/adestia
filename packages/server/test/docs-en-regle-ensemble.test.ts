// Ensemble de la feature adestia-docs-en-regle, tiré de son critère de sortie : retirer le plafond
// de la charte ne touche à aucun autre plafond, et aucun lien markdown, même relatif, ne mène à
// l'ancien chemin de l'exploration.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url))

// Les plafonds du point de départ, la charte en moins. Un sous-système ou une sous-page neuve peut
// en ajouter ; ceux-ci ne se retirent ni ne se relèvent sans une tâche d'un plan.
const kept = {
  'ARCHITECTURE.md': 40000,
  ...Object.fromEntries(
    [
      'socle', 'socle/donnees', 'socle/qualite',
      'chat', 'chat/moteurs', 'chat/archivees',
      'pages', 'pages/ecrans', 'pages/grammaire', 'pages/donnees',
      'plugins', 'plugins/extensions', 'plugins/ecrans',
      'instance', 'instance/mcp', 'instance/instructions',
      'outillage',
    ].map((page) => [`docs/systemes/${page}.md`, 50000]),
  ),
  ...Object.fromEntries(
    [
      'README', 'avant', 'bench-chat', 'bench-pages', 'bench-plugins-shell', 'serveur',
      'web-chat-charte', 'web-hors-ligne-acces', 'web-mcp-pages',
    ].map((page) => [`docs/systemes/outillage/tests-ecran/${page}.md`, 90000]),
  ),
}

describe('docs en règle : la feature assemblée', () => {
  it('les autres plafonds restent déclarés, aux mêmes valeurs', () => {
    const ceilings = parse(readFileSync(root('.sdlc.yaml'), 'utf8')).docs.plafonds_octets
    expect(Object.keys(kept)).toHaveLength(27)
    expect(ceilings).toMatchObject(kept)
  })

  it("aucun lien markdown, relatif compris, ne mène à l'ancien chemin de l'exploration", () => {
    const pages = execFileSync('git', ['ls-files', '-z', '*.md'], { cwd: root('.'), encoding: 'utf8' })
      .split('\0')
      .filter((f) => f && existsSync(root(f)))
    const links = pages.flatMap((page) =>
      [...readFileSync(root(page), 'utf8').matchAll(/\]\(\s*<?([^)\s>#?]+)|^\s*\[[^\]]+\]:\s*<?([^\s>#?]+)/gm)]
        .map((m) => (m[1] ?? m[2])!)
        .filter((target) => !/^[a-z]+:/i.test(target))
        .map((target) => ({
          page,
          target: target.startsWith('/') ? target.slice(1) : posix.join(posix.dirname(page), target),
        })),
    )
    expect(links.length).toBeGreaterThan(0)
    // Écrit en morceaux, comme le test de la tâche qui cherche ce chemin dans tout le dépôt.
    expect(links.filter((l) => l.target === ['docs', 'exploration.md'].join('/'))).toEqual([])
  })
})
