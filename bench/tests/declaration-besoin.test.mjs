/**
 * Tâche adestia-tests-par-impact-declaration (AD-socle-3), tests écrits depuis le critère de sortie :
 * `.sdlc.yaml` déclare `tests.socle_liste` ({base}) et `tests.jouer` ({fichiers}), `scripts/jouer.sh` et
 * `scripts/jouer-plan.mjs` sont dans `tests.outillage` ; le socle d'un changement d'un seul module, rendu
 * par la commande DÉCLARÉE et joué par la commande DÉCLARÉE, est vert et son rapport ne compte que ces
 * fichiers ; la liste vide rend un rapport à zéro test, sortie 0.
 * Le bout en bout (extraction du dépôt, typecheck, build, une trentaine de fichiers) dure plusieurs minutes.
 * Lancé à la main : node --test bench/tests/declaration-besoin.test.mjs
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const declared = () => parse(readFileSync(resolve(root, '.sdlc.yaml'), 'utf8')).tests
const tmps = []
after(() => { for (const t of tmps) rmSync(t, { recursive: true, force: true }) })

test('.sdlc.yaml déclare socle_liste avec {base} et jouer avec {fichiers}', () => {
  const { socle_liste: socle, jouer } = declared()
  assert.equal(typeof socle, 'string')
  assert.equal(typeof jouer, 'string')
  assert.match(socle, /\{base\}/)
  assert.match(jouer, /\{fichiers\}/)
  assert.doesNotMatch(socle, /\{fichiers\}/)
  assert.doesNotMatch(jouer, /\{base\}/)
  // La commande de la liste ne s'installe pas : elle tourne dans une extraction sans node_modules.
  assert.doesNotMatch(socle, /npm (ci|install)/)
  for (const [, commande] of [['socle_liste', socle], ['jouer', jouer]]) {
    const script = commande.match(/(?:node |sh )?(scripts\/[\w.-]+)/)
    assert.ok(script && existsSync(join(root, script[1])), `la commande déclarée vise un script existant : ${commande}`)
  }
})

test('tests.outillage nomme jouer.sh et jouer-plan.mjs, sans perdre les outils d\'avant', () => {
  const { outillage } = declared()
  assert.ok(Array.isArray(outillage))
  for (const f of ['scripts/jouer.sh', 'scripts/jouer-plan.mjs', 'scripts/niveaux.mjs', 'scripts/rejouer.sh', 'scripts/rejouer-plan.mjs', 'scripts/suite-rapport.mjs', 'scripts/suite-locale.sh', 'scripts/suite-ecrans.sh', 'scripts/suite-attestee.sh', 'scripts/ecrans.json']) {
    assert.ok(outillage.includes(f), `${f} dans outillage`)
  }
  for (const f of outillage) assert.ok(existsSync(join(root, f)), `${f} existe`)
  assert.equal(new Set(outillage).size, outillage.length, 'pas de doublon')
})

test('les clés déjà déclarées sont intactes (commande, ecrans_liste, rejouer, fiche, installation)', () => {
  const d = declared()
  assert.equal(d.commande, 'scripts/suite-attestee.sh --faits {faits}')
  assert.equal(d.rejouer, 'scripts/rejouer.sh {tests}')
  assert.equal(d.installation, 'npm ci')
  assert.equal(d.ecrans_liste, 'node scripts/niveaux.mjs --liste ecrans {base}')
  assert.match(d.fiche, /niveaux\.mjs fiche \{base\}/)
})

test('bout en bout : le socle d\'un changement d\'un module, rendu puis joué par les commandes déclarées', { timeout: 40 * 60_000 }, () => {
  const { socle_liste: socle, jouer } = declared()
  const tmp = mkdtempSync(join(tmpdir(), 'declaration-'))
  tmps.push(tmp)
  const repo = join(tmp, 'r')
  const git = (...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd: repo, encoding: 'utf8' })
  execFileSync('git', ['clone', '-q', root, repo])
  // L'extraction part du commit testé, y compris les scripts déclarés.
  execFileSync('git', ['-C', repo, 'checkout', '-q', '--detach', execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()])
  symlinkSync(join(root, 'node_modules'), join(repo, 'node_modules'))
  const base = git('rev-parse', 'HEAD').trim()
  // Un seul module change : une ligne de commentaire dans une source de plugin.
  const module = 'plugins/todo/web/rows.js'
  appendFileSync(join(repo, module), '\n// changement de test\n')
  git('commit', '-qam', 'un module change')

  // 1. la commande déclarée rend la liste : triée, un chemin par ligne, rien d'autre ; chaque ligne existe.
  const lister = spawnSync('sh', ['-c', socle.replaceAll('{base}', base)], { cwd: repo, encoding: 'utf8' })
  assert.equal(lister.status, 0, lister.stderr)
  const fichiers = lister.stdout.replace(/\n$/, '').split('\n')
  assert.ok(fichiers.length > 0, 'un changement de module atteint au moins un test')
  assert.deepEqual(fichiers, [...fichiers].sort())
  for (const f of fichiers) assert.ok(existsSync(join(repo, f)), `${f} est un fichier du dépôt`)
  const liste = join(tmp, 'liste.txt')
  writeFileSync(liste, `${lister.stdout}`)

  // 2. la commande déclarée joue la liste : verte, et son rapport ne compte que ces fichiers.
  const jeu = spawnSync('sh', ['-c', jouer.replaceAll('{fichiers}', liste)], { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 28 })
  assert.equal(jeu.status, 0, `${jeu.stdout.slice(-3000)}\n${jeu.stderr.slice(-3000)}`)
  const xml = readFileSync(join(repo, 'resultats.xml'), 'utf8')
  assert.match(xml, /failures="0"/)
  assert.match(xml, /skipped="0"/)
  const cases = xml.match(/<testcase\b[^>]*>/g) ?? []
  assert.ok(cases.length > 0)
  // vitest nomme la classe par le fichier ; les étapes sont `etape` ; node --test rend `test` (sans chemin).
  const classes = new Set(cases.map((c) => (c.match(/classname="([^"]*)"/) ?? [])[1]))
  const vitest = fichiers.filter((f) => f.startsWith('packages/'))
  for (const c of classes) assert.ok(c === 'etape' || c === 'test' || fichiers.includes(c), `"${c}" est dans le rapport sans être dans la liste`)
  for (const f of vitest) assert.ok(classes.has(f), `${f} est dans la liste mais ne rend aucun cas`)
  assert.ok(cases.some((c) => /classname="etape" name="typecheck"/.test(c)))
  assert.ok(cases.some((c) => /classname="etape" name="build"/.test(c)))
})

test('la liste vide, par la commande déclarée : rapport à zéro test, sortie 0', () => {
  const { jouer } = declared()
  const tmp = mkdtempSync(join(tmpdir(), 'declaration-vide-'))
  tmps.push(tmp)
  const repo = join(tmp, 'r')
  execFileSync('git', ['clone', '-q', root, repo])
  execFileSync('git', ['-C', repo, 'checkout', '-q', '--detach', execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()])
  const liste = join(tmp, 'vide.txt')
  writeFileSync(liste, '')
  const r = spawnSync('sh', ['-c', jouer.replaceAll('{fichiers}', liste)], { cwd: repo, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /^1\.\.0$/m)
  const xml = readFileSync(join(repo, 'resultats.xml'), 'utf8')
  assert.match(xml, /tests="0"/)
  assert.doesNotMatch(xml, /<testcase/)
  assert.equal(existsSync(join(repo, 'node_modules')), false, 'rien installé')
})
