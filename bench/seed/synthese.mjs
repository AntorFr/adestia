/**
 * Seed for the project summary (E-synthese-1): a project P with a sub-project S, a neighbour V,
 * a task, an ordinary page, and three summary pages (children, subtree, space) with hand-written
 * columns. `SYNTHESE_N=500` adds that many projects under `masse/` for the load measure.
 */
import { put } from './_lib.mjs'

/** Frontmatter with block lists, as a person writes `columns:` (a flow list would split a value at its commas). */
function page(front, body) {
  const lines = Object.entries(front)
    .filter(([, value]) => value !== undefined)
    .flatMap(([key, value]) => (Array.isArray(value) ? [`${key}:`, ...value.map((v) => `  - ${v}`)] : [`${key}: ${value}`]))
  return `---\n${lines.join('\n')}\n---\n\n${body}\n`
}

export default async function seed({ workspace }) {
  const p = (path, front, body = 'x') => put(workspace, `pages/${path}`, page(front, body))
  const columns = ['budget | Budget | number | edit', 'phase | Phase | list: Étude, Réalisation, Recette | edit', 'start | Start | date', 'due | Due | date', 'project-status | Status | text']
  await p('p/p.md', { title: 'P', type: 'project-management', 'project-status': 'Green', start: '2027-01-10', due: '2027-06-01', budget: 12000, phase: 'Étude' })
  await p('p/s/s.md', { title: 'S', type: 'project-management', 'project-status': 'Red', due: '2027-03-01', budget: 5000, phase: 'Livraison' })
  await p('p/s/deep/deep.md', { title: 'Deep', type: 'project-management', 'project-status': 'Amber', due: '2027-02-01' })
  await p('v/v.md', { title: 'V', type: 'project-management', 'project-status': 'Red', due: '2027-09-01', phase: 'Recette' })
  await p('p/task.md', { title: 'Une tâche', type: 'todo' })
  await p('p/note.md', { title: 'Note', type: 'note' })
  await p('p/synthese.md', { title: 'Projets (enfants)', type: 'project-summary', columns }, 'Les projets du chantier.')
  await p('p/sub.md', { title: 'Projets (profondeur)', type: 'project-summary', scope: 'subtree', columns })
  await p('p/space.md', { title: 'Projets (espace)', type: 'project-summary', scope: 'space', columns })
  await p('p/bad.md', { title: 'Projets (lignes fausses)', type: 'project-summary', scope: 'monde', columns: ['budget | Budget', ...columns] })
  await p('p/empty-here.md', { title: 'Vide', type: 'project-summary' })
  const n = Number(process.env.SYNTHESE_N ?? 0)
  const statuses = ['Green', 'Amber', 'Red']
  for (let i = 0; i < n; i += 1) {
    const day = String(1 + (i * 7) % 28).padStart(2, '0')
    await p(`masse/m${i}/m${i}.md`, { title: `Projet ${i}`, type: 'project-management', 'project-status': statuses[i % 3], due: i % 11 === 0 ? undefined : `2027-${String(1 + (i % 12)).padStart(2, '0')}-${day}`, budget: i * 37 % 9000, phase: ['Étude', 'Réalisation', 'Recette'][i % 3] })
  }
  if (n > 0) await p('masse/synthese.md', { title: 'Masse', type: 'project-summary', scope: 'subtree', columns })
  return `name: Adestia bench
auth:
  mode: none
workspace:
  stores:
    - id: perso
      path: pages
      label: Perso
      default: true
extensions:
  apps: []
  features: []
`
}
