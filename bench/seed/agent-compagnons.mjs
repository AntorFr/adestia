/**
 * E-41 and E-40 of `adestia-bibliotheque-agent-compagnons`: the server's test catalogue (an agent with its
 * companions, four plugins bringing the same skill) made a git repository and declared as `equipe`, and the
 * owner's own agent `guide` (named by his CLAUDE.md), so that importing `guide` finds its name taken.
 */
import { cp } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { gitRepo, put } from './_lib.mjs'
import { SIGNATURE_ORIGIN, chatScripts } from './_scripts.mjs'

export const scripts = chatScripts
export const engine = { mcp: [], auth: 'absent' }
export const config = { file: 'writable' }

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '../../packages/server/test/fixtures/library/agent-catalogue')

export default async function seed({ workspace, base, dataDir }) {
  const plugins = join(base, 'seed-plugins')
  const repo = join(base, 'catalogues', 'equipe')
  await cp(FIXTURE, repo, { recursive: true })
  await gitRepo(repo, {})
  await put(workspace, '.claude/agents/guide.md', '---\nname: guide\ndescription: Le mien.\n---\n\nMon guide.\n')
  await put(workspace, 'CLAUDE.md', '# Consignes\n\nPour une relecture, demander au guide avant d’écrire.\n')
  await put(dataDir, 'instruction-catalogues.json', JSON.stringify({
    schema: 2,
    catalogues: [{ id: 'equipe', repo: `file://${repo}`, ref: 'main', autoUpdate: false }],
    imports: [],
    candidates: {},
  }, null, 2) + '\n', 0o600)
  return `name: Adestia bench
auth:
  mode: none
extensions:
  pluginsDir: ${plugins}
signatures:
  origins: ["${SIGNATURE_ORIGIN}"]
`
}
