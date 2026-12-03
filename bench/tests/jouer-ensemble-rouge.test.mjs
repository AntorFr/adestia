/**
 * Feature adestia-tests-par-impact, test d'ensemble (échec) : `tests.jouer` sur une liste qui contient un test
 * rouge ne rend pas 0, et le rapport (resultats.xml) compte l échec ; le test vert de la même liste y reste.
 * Lancé à la main : node --test bench/tests/jouer-ensemble-rouge.test.mjs
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const source = process.env.ADESTIA_SOURCE ?? resolve(dirname(fileURLToPath(import.meta.url)), '../..')
let tmp, repo
const git = (...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd: repo, encoding: 'utf8' })

before(() => {
  tmp = mkdtempSync(join(tmpdir(), 'jouer-rouge-'))
  repo = join(tmp, 'extraction')
  execFileSync('git', ['clone', '-q', '--no-local', source, repo])
  writeFileSync(join(repo, 'packages/content/test/zz-rouge.test.ts'), "import { expect, it } from 'vitest'\nit('zz rouge attendu', () => { expect(1 + 1).toBe(3) })\n")
  git('add', 'packages/content/test/zz-rouge.test.ts')
  git('commit', '-qm', 'un test rouge')
  symlinkSync(join(source, 'node_modules'), join(repo, 'node_modules'))
})
after(() => rmSync(tmp, { recursive: true, force: true }))

test('jouer une liste qui contient un test rouge sort non nul et le rapport compte l échec', { timeout: 560_000 }, () => {
  const liste = join(tmp, 'liste.txt')
  writeFileSync(liste, 'packages/content/test/status.test.ts\npackages/content/test/zz-rouge.test.ts\n')
  const ligne = readFileSync(join(repo, '.sdlc.yaml'), 'utf8').split('\n').find((l) => l.trim().startsWith('jouer:'))
  const cmd = ligne.trim().slice('jouer:'.length).replace(/#.*$/, '').trim().replace('{fichiers}', liste)
  const r = spawnSync('sh', ['-c', cmd], { cwd: repo, encoding: 'utf8', timeout: 540_000, env: { ...process.env, NODE_TEST_CONTEXT: undefined } })
  assert.notEqual(r.status, 0, 'un test rouge doit rendre une sortie non nulle')
  const xml = readFileSync(join(repo, 'resultats.xml'), 'utf8')
  assert.match(xml, /zz rouge attendu/)
  assert.match(xml, /<failure/)
  assert.equal([...xml.matchAll(/<testcase classname="packages\/content\/test\/status\.test\.ts"/g)].length, 6)
})
