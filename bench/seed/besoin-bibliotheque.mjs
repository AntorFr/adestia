/**
 * Independent seed for the library screens (E-11 redone, E-40, E-41, E-42), written from the need: an instance
 * with no catalogue, no import and no instruction of its own, so that the test declares the test catalogue itself
 * (E-42) and imports from it (E-41). `BESOIN_PRIS=1` puts a skill of the owner's named `revue-03` in the engine's
 * skills zone, the name the test plugin `revue-code` also brings (the name-taken notice of E-41).
 */
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import { put } from './_lib.mjs'
import { SIGNATURE_ORIGIN, chatScripts } from './_scripts.mjs'

export const scripts = chatScripts
export const engine = { mcp: [], auth: 'absent' }
export const config = { file: 'writable' }

export default async function seed({ workspace, base }) {
  const plugins = join(base, 'seed-plugins')
  await mkdir(plugins, { recursive: true })
  if (process.env.BESOIN_PRIS === '1') {
    await put(workspace, '.claude/skills/revue-03/SKILL.md', '---\nname: revue-03\ndescription: La mienne.\n---\n\nMienne.\n')
  }
  return `name: Adestia bench
auth:
  mode: none
extensions:
  pluginsDir: ${plugins}
signatures:
  origins: ["${SIGNATURE_ORIGIN}"]
`
}
