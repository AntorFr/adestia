// Helper of scripts/jouer.sh: `plan <dir> <liste>` sorts the files of the list (one per line) by kind
// into <dir>/{vitest,plugins,web-navigateur,guards}.files. A line that is not a playable test file
// (missing, or of no known kind) is named on stderr and the exit status is 2.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [mode, dir, liste] = process.argv.slice(2)
if (mode !== 'plan' || !dir || !liste) { console.error('usage: jouer-plan.mjs plan <dir> <liste>'); process.exit(2) }

// The same kinds suite-attestee.sh plays; the order is the first match.
const kinds = [
  ['vitest', (f) => /^packages\/[^/]+\/test\/(?:.+\/)?[^/]+\.test\.tsx?$/.test(f) && !/\.real\.test\.ts$/.test(f)],
  ['web-navigateur', (f) => /^plugins\/web\/test-navigateur\/[^/]+\.test\.js$/.test(f)],
  ['plugins', (f) => /^plugins\/(?:[^/]+\/)?test\/[^/]+\.test\.js$/.test(f)],
  ['guards', (f) => /^bench\/tests\/[^/]+\.test\.mjs$/.test(f)],
]
const found = Object.fromEntries(kinds.map(([k]) => [k, []]))
const bad = []
const seen = new Set()
for (const raw of readFileSync(liste, 'utf8').split('\n')) {
  const f = raw.trim().replace(/^\.\//, '')
  if (!f || seen.has(f)) continue
  seen.add(f)
  const kind = existsSync(f) && statSync(f).isFile() ? kinds.find(([, ok]) => ok(f)) : null
  if (kind) found[kind[0]].push(f); else bad.push(f)
}
if (bad.length) {
  for (const f of bad) console.error(`jouer.sh: not a playable test file: ${f}`)
  process.exit(2)
}
for (const [k, files] of Object.entries(found)) writeFileSync(join(dir, `${k}.files`), files.join('\n') + (files.length ? '\n' : ''))
