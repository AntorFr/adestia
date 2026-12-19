/** tests.fichiers, review cases: exact lines for real titles, quoting, step names. node --test bench/tests/tests-fichiers-revue.test.mjs */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { fichiersJoues } from '../../scripts/niveaux.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const run = (...a) => {
  const r = spawnSync('node', ['scripts/tests-fichiers.mjs', ...a], { cwd: root, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout.split('\n').filter(Boolean)
}

test('every plain node --test title of the played node files gives its own file, sorted, tab-separated', () => {
  for (const f of fichiersJoues().filter((x) => /^(plugins\/.*\.js|bench\/tests\/.*\.mjs)$/.test(x)).slice(0, 25)) {
    for (const m of readFileSync(resolve(root, f), 'utf8').matchAll(/^\s*(?:test|it)\('([^'\\\n]+)'/gm)) {
      const nom = `test > ${m[1]}`
      const lignes = run(nom)
      const fs = lignes.map((l) => { const [n, p] = l.split('\t'); assert.equal(n, nom); return p })
      assert.ok(fs.includes(f), `${nom} -> ${f}`)
      assert.deepEqual(fs, [...fs].sort())
    }
  }
})

test('a vitest name with nested describes gives its file; a step gives nothing', () => {
  const nom = 'packages/server/test/app.test.ts > A > b > c'
  assert.deepEqual(run(nom), [`${nom}\tpackages/server/test/app.test.ts`])
  assert.deepEqual(run('etape > build', 'etape > typecheck'), [])
})

test('several names give their lines in argument order, a quoted name is unquoted', () => {
  const a = 'bench/tests/doc-besoin.test.mjs > x'
  const b = 'bench/tests/bench-once.test.mjs > y'
  assert.deepEqual(run(`'${a}'`, b), [`${a}\tbench/tests/doc-besoin.test.mjs`, `${b}\tbench/tests/bench-once.test.mjs`])
})
