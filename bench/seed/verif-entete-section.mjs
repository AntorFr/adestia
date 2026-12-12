/**
 * Verification of B-entete-1 (E-3 header): a writable folder `ateliers` with a long
 * multi-word title and subtitle, a read-only folder `lecture` with a long title.
 * Written from the need, not from the code.
 */
import { chmod, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import { page, put } from './_lib.mjs'
import { SIGNATURE_ORIGIN, chatScripts } from './_scripts.mjs'

export const scripts = chatScripts
export const engine = { mcp: [], auth: 'absent' }
export const config = { file: 'writable' }

const LONG = 'Atelier des plantes sauvages et des jardins partages du quartier nord en ete'

export default async function seed({ workspace, base, onClose }) {
  await put(workspace, 'pages/ateliers/INDEX.md', page({ title: LONG, description: 'Un sous-titre assez long pour passer a la ligne plusieurs fois dans un en-tete etroit de la page' }, 'Texte.'))
  await put(workspace, 'pages/ateliers/une.md', page({ title: 'Une' }, 'Texte.'))
  await put(base, 'lecture/INDEX.md', page({ title: LONG }, 'Texte.'))
  await put(base, 'lecture/note.md', page({ title: 'Note' }, 'Texte.'))
  await chmod(join(base, 'lecture'), 0o555)
  onClose(async () => {
    await chmod(join(base, 'lecture'), 0o755).catch(() => undefined)
  })
  const plugins = join(base, 'seed-plugins')
  await mkdir(plugins, { recursive: true })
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
      path: ${join(base, 'lecture')}
      label: Lecture
      at: lecture
extensions:
  pluginsDir: ${plugins}
signatures:
  origins: ["${SIGNATURE_ORIGIN}"]
`
}
