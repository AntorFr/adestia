/**
 * Tâche adestia-tests-par-impact-jouer, tests écrits depuis le critère de sortie : `scripts/jouer.sh <liste>`
 * sur un arbre temporaire SANS node_modules — liste vide : rapport à zéro test, `1..0`, sortie 0, rien
 * d'installé ; ligne qui n'est pas un fichier jouable (absente, hors genres, absence d'argument) : sortie 2
 * avant tout build ; `jouer-plan.mjs` répartit les fichiers par genre.
 * Lancé à la main : node --test bench/tests/jouer-besoin.test.mjs
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
let tmp
const jouer = (...a) => spawnSync('sh', ['scripts/jouer.sh', ...a], { cwd: tmp, encoding: 'utf8' })
const liste = (contenu) => { const p = join(tmp, 'liste.txt'); writeFileSync(p, contenu); return p }
const touch = (f) => { mkdirSync(dirname(join(tmp, f)), { recursive: true }); writeFileSync(join(tmp, f), '') }

before(() => {
  tmp = mkdtempSync(join(tmpdir(), 'jouer-'))
  mkdirSync(join(tmp, 'scripts'))
  for (const f of ['jouer.sh', 'jouer-plan.mjs', 'suite-rapport.mjs']) copyFileSync(join(source, 'scripts', f), join(tmp, 'scripts', f))
})
after(() => rmSync(tmp, { recursive: true, force: true }))

test('liste vide : 1..0, sortie 0, resultats.xml sans test, rien installé', () => {
  for (const contenu of ['', '\n\n  \n']) {
    rmSync(join(tmp, 'resultats.xml'), { force: true })
    const r = jouer(liste(contenu))
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /^1\.\.0$/m)
    const xml = readFileSync(join(tmp, 'resultats.xml'), 'utf8')
    assert.match(xml, /tests="0"/)
    assert.doesNotMatch(xml, /<testcase/)
  }
  assert.equal(existsSync(join(tmp, 'node_modules')), false)
})

test('fichier inexistant : sortie 2, le fichier est nommé, aucun rapport', () => {
  rmSync(join(tmp, 'resultats.xml'), { force: true })
  const r = jouer(liste('packages/content/test/nexiste-pas.test.ts\n'))
  assert.equal(r.status, 2)
  assert.match(r.stderr, /nexiste-pas\.test\.ts/)
  assert.equal(existsSync(join(tmp, 'resultats.xml')), false)
})

test('fichier existant mais pas un test jouable : sortie 2', () => {
  touch('README.md'); touch('packages/content/src/index.ts'); touch('packages/content/test/aide.ts'); touch('packages/content/test/x.real.test.ts')
  for (const f of ['README.md', 'packages/content/src/index.ts', 'packages/content/test/aide.ts', 'packages/content/test/x.real.test.ts']) {
    const r = jouer(liste(`${f}\n`))
    assert.equal(r.status, 2, f)
    assert.match(r.stderr, /not a playable test file/, f)
  }
})

test('un seul mauvais fichier dans une liste valide : sortie 2 (rien n\'est joué à moitié)', () => {
  touch('packages/content/test/a.test.ts')
  const r = jouer(liste('packages/content/test/a.test.ts\nREADME.md\n'))
  assert.equal(r.status, 2)
  assert.doesNotMatch(r.stdout, /::: typecheck/)
})

test('un répertoire n\'est pas un fichier jouable', () => {
  mkdirSync(join(tmp, 'packages/content/test/d.test.ts'), { recursive: true })
  assert.equal(jouer(liste('packages/content/test/d.test.ts\n')).status, 2)
})

test('absence d\'argument, trop d\'arguments ou liste absente : sortie 2', () => {
  assert.equal(jouer().status, 2)
  assert.equal(jouer('a', 'b').status, 2)
  assert.equal(jouer(join(tmp, 'absente.txt')).status, 2)
})

test('jouer-plan répartit par genre, ignore doublons, ./ et fins de ligne', () => {
  const fichiers = ['packages/web/test/a.test.tsx', 'plugins/web/test-navigateur/n.test.js', 'plugins/x/test/p.test.js', 'plugins/test/q.test.js', 'bench/tests/g.test.mjs']
  fichiers.forEach(touch)
  const dir = join(tmp, 'plan'); mkdirSync(dir)
  const l = liste(`${fichiers[0]}\n./${fichiers[0]}\n  ${fichiers[1]}  \n${fichiers.slice(2).join('\n')}\n`)
  const r = spawnSync('node', ['scripts/jouer-plan.mjs', 'plan', dir, l], { cwd: tmp, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  const lu = (k) => readFileSync(join(dir, `${k}.files`), 'utf8')
  assert.equal(lu('vitest'), `${fichiers[0]}\n`)
  assert.equal(lu('web-navigateur'), `${fichiers[1]}\n`)
  assert.equal(lu('plugins'), `${fichiers[2]}\n${fichiers[3]}\n`)
  assert.equal(lu('guards'), `${fichiers[4]}\n`)
})
