/**
 * Independent seed for the feature `adestia-synthese-projets` (B-synthese-1 to B-synthese-5, P-synthese-1),
 * written from the need only. Pages are plain frontmatter files; no plugin is on.
 *
 *   a/    never edited: four projects (a/s1..s3 direct, a/deep/s4 below), a note (fiche) and a todo `projet`
 *         page that are NOT projects, and the summary pages the reading tests open
 *   b/    one project elsewhere in the space
 *   lecture/gele/  a read-only store holding one project and one summary page of scope `space`
 *   m1..m5/  one project each (m3: one more below), one summary page each, for the tests that write
 *   vide/ a summary page over a folder with no project
 * Projects of the space: 4 (a) + 1 (b) + 1 (lecture) + 1+1+2+1+1 (m1..m5) = 12.
 */
import { chmod, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import { put } from './_lib.mjs'
export { scripts, engine, config } from './plugins.mjs'

const md = (lines, body = 'Texte de la page.') => `---\n${lines.join('\n')}\n---\n\n${body}\n`
const project = (title, status, due, extra = []) =>
  md([`title: ${title}`, 'type: project-management', `project-status: ${status}`, `due: ${due}`, ...extra], 'Corps du projet.')
const COLS = [
  '  - budget | Budget | number | edit',
  '  - phase | Phase | list: Étude, Réalisation, Recette | edit',
  '  - project-status | Status | list: Green, Amber, Red',
  '  - due | Échéance | date',
]
const EDITABLE = [
  '  - budget | Budget | number | edit',
  '  - phase | Phase | list: Étude, Réalisation, Recette | edit',
  '  - due | Échéance | date | edit',
  '  - note | Note | text | edit',
  '  - project-status | Status | list: Green, Amber, Red',
]
const summary = (title, scope, cols) => md([`title: ${title}`, 'type: project-summary', ...(scope ? [`scope: ${scope}`] : []), ...(cols ? ['columns:', ...cols] : [])])

export default async function seed({ workspace, onClose }) {
  const p = (path, text) => put(workspace, `pages/${path}`, text)
  await p('a/s1.md', project('Alpha Un', 'Red', '2026-03-10', ['budget: 1000', 'phase: Étude']))
  await p('a/s2.md', project('Alpha Deux', 'Green', '2026-01-05', ['budget: 250', 'phase: Recette']))
  await p('a/s3.md', project('Alpha Trois', 'Red', '2026-02-01', ['phase: Chantier']))
  await p('a/deep/s4.md', project('Sous Projet', 'Amber', '2026-06-01', ['budget: 500', 'phase: Réalisation']))
  await p('a/note.md', md(['title: Note simple', 'type: fiche', 'project-status: Red']))
  await p('a/tache.md', md(['title: Tache todo', 'type: projet', 'project-status: Red']))
  await p('a/directs.md', summary('Synthèse directs', 'children', COLS))
  await p('a/profond.md', summary('Synthèse profonde', 'subtree', COLS))
  await p('a/espace.md', summary('Synthèse espace', 'space', COLS))
  await p('a/defaut.md', summary('Synthèse défaut', '', null))
  await p('a/inconnue.md', summary('Synthèse inconnue', 'partout', ['  - budget | Budget | number', '  - ligne cassée sans barres', '  - phase | Phase | list: Étude, Recette']))
  await p('b/b1.md', project('Beta Projet', 'Red', '2026-04-01', ['budget: 800', 'phase: Étude']))
  await p('vide/resume.md', summary('Synthèse vide', 'children', COLS))
  for (const n of [1, 2, 3, 4, 5]) {
    await p(`m${n}/proj.md`, project(`Projet M${n}`, 'Amber', '2026-05-01', ['budget: 100', 'phase: Étude', 'note: ancien']))
    await p(`m${n}/resume.md`, summary(`Résumé M${n}`, 'children', EDITABLE))
  }
  await p('m3/deep/sous.md', project('Sous M3', 'Green', '2026-07-01'))
  // read-only store: its project, and a summary of the whole space the reader may not write
  await put(workspace, 'lecture/gele/ro.md', project('Lecture Projet', 'Green', '2026-02-20', ['budget: 10', 'phase: Étude']))
  await put(workspace, 'lecture/gele/resume.md', summary('Résumé lecture', 'space', EDITABLE))
  await mkdir(join(workspace, 'pages/neuf'), { recursive: true })
  await chmod(join(workspace, 'lecture/gele'), 0o555)
  onClose(async () => {
    await chmod(join(workspace, 'lecture/gele'), 0o755).catch(() => undefined)
  })
  return `name: Adestia bench
auth:
  mode: none
workspace:
  stores:
    - id: perso
      path: pages
      label: Perso
      default: true
    - id: lecture
      path: lecture
      label: Lecture
extensions:
  apps: []
  features: []
`
}
