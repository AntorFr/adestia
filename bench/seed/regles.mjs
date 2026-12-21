/**
 * The populated instance plus the rules catalogue of the server's tests (`style-ts`, the lone
 * rules `commits` and `revue`), and the owner's own rule `commits` in the way. For E-11, E-40,
 * E-41 and « Renommer votre règle » (adestia-bibliotheque-regles).
 *
 *   node bench/launch.mjs --engine fake --seed regles
 */
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { MCP_HEALTH, configFor, populate, storeToken } from './_base.mjs'
import { gitRepo, put } from './_lib.mjs'
import { chatScripts } from './_scripts.mjs'

export { ready } from './_base.mjs'
export const scripts = chatScripts
export const engine = { mcp: MCP_HEALTH, auth: 'armed' }

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'packages', 'server', 'test', 'fixtures', 'library', 'regles')

async function tree(dir, prefix = '') {
  const { readdir } = await import('node:fs/promises')
  const files = {}
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`
    if (entry.isDirectory()) Object.assign(files, await tree(join(dir, entry.name), relative))
    else files[relative] = await readFile(join(dir, entry.name), 'utf8')
  }
  return files
}

export default async function seed(ctx) {
  await populate(ctx)
  await storeToken(ctx.dataDir)
  const repo = join(ctx.base, 'catalogues', 'regles')
  await gitRepo(repo, await tree(FIXTURE))
  const file = join(ctx.dataDir, 'instruction-catalogues.json')
  const store = JSON.parse(await readFile(file, 'utf8'))
  store.catalogues.push({ id: 'regles', repo: `file://${repo}`, ref: 'main', autoUpdate: false })
  await writeFile(file, JSON.stringify(store, null, 2) + '\n', { mode: 0o600 })
  await put(ctx.workspace, '.claude/rules/commits.md', 'Mes commits sont courts.\n')
  return configFor(ctx)
}
