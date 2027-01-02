// The progress report of the suite and of scripts/jouer.sh (AD-avancement-1): each test file writes
// « en jeu » when it starts and one whole `<testsuite>` block when it ends, in a single append, so
// a cut run keeps the finished files and names those running. Its vitest side is
// scripts/avancement-vitest.mjs.
//
//   node scripts/avancement.mjs jouer --rapport <xml> --concurrence <n> [--faits <list>] <files…>
//
// plays each file in a `node --test` process of its own (AD-avancement-2): one process over several
// files holds the results of a finished file until every file before it has ended. The cases of all
// files are gathered in <xml>, which scripts/suite-rapport.mjs reads as before. Exit status is
// non-zero when one process was. Files named in <list> are left out (AD-avancement-3).
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const AVANCEMENT = 'resultats-avancement.xml'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// What XML 1.0 forbids: control characters, U+FFFE/FFFF and unpaired surrogates.
// eslint-disable-next-line no-control-regex
const INTERDITS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|\p{Surrogate}/gu
const attribut = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(INTERDITS, '')

// The <testcase> elements of a JUnit report, without console output nor comments. Node leaves a raw
// `>` in attribute values: it is escaped (same name once read), or a reader that stops a tag at the
// first `>` would glue a case to its neighbour, or lose it. It leaves one in text too, where XML
// forbids `]]>`: one such sequence stops the reader, and every later file is lost.
export function cas(xml) {
  const elements = xml.match(/<testcase\b(?:[^>"]|"[^"]*")*?(?:\/>|>[\s\S]*?<\/testcase>)/g) ?? []
  return elements.map((c) => c
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(system-out|system-err)>[\s\S]*?<\/\1>/g, '')
    .replace(/"[^"<]*"(?=[^<]*?>)/g, (v) => v.replace(/>/g, '&gt;'))
    .replace(INTERDITS, '')
    .replace(/]]>/g, ']]&gt;'))
}

const ecrire = (dossier, texte) => appendFileSync(join(dossier, AVANCEMENT), texte)

export const enJeu = (fichier, dossier = root) => ecrire(dossier, `<!-- en jeu : ${fichier} -->\n`)

export const fini = (fichier, secondes, elements, dossier = root) =>
  ecrire(dossier, `<testsuite name="${attribut(fichier)}" time="${secondes}">\n${elements.map((c) => `${c}\n`).join('')}</testsuite>\n`)

// Takes the blocks of these files out of the report, which leaves them « en jeu ». The new report is
// written aside, in the ignored .suite-attestee/, then renamed over: a kill leaves one or the other.
export function retirer(fichiers, dossier = root) {
  const noms = new Set(fichiers.map(attribut))
  const rapport = join(dossier, AVANCEMENT)
  if (!noms.size || !existsSync(rapport)) return
  const reste = readFileSync(rapport, 'utf8')
    .replace(/<testsuite name="([^"]*)" time="[^"]*">\n[\s\S]*?<\/testsuite>\n/g, (bloc, nom) => (noms.has(nom) ? '' : bloc))
  const aCote = join(dossier, '.suite-attestee', 'avancement.tmp')
  mkdirSync(dirname(aCote), { recursive: true })
  writeFileSync(aCote, reste)
  renameSync(aCote, rapport)
}

const sansPrefixe = (f) => f.trim().replace(/^\.\//, '')

// A missing option, a missing file or an empty list leaves nothing out.
function lireFaits(liste) {
  if (!liste || !existsSync(liste) || !statSync(liste).isFile()) return new Set()
  return new Set(readFileSync(liste, 'utf8').split('\n').map(sansPrefixe).filter(Boolean))
}

function lancer(fichier, rapport) {
  // Inherited from an outer `node --test`, this variable makes the inner one play nothing.
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT
  return new Promise((ok, ko) => {
    // `node` from the PATH, as the steps that call this do.
    const p = spawn('node', ['--test', '--test-reporter=junit', `--test-reporter-destination=${rapport}`, fichier], { env, stdio: 'inherit' })
    p.on('error', ko)
    p.on('close', (code, signal) => ok({ code, signal }))
  })
}

async function jouerUn(fichier, dossier, nom) {
  mkdirSync(dossier, { recursive: true })
  const rapport = join(dossier, nom)
  enJeu(fichier)
  const t0 = Date.now()
  const { code, signal } = await lancer(fichier, rapport)
  const rouge = code !== 0
  const lu = existsSync(rapport)
  const elements = lu ? cas(readFileSync(rapport, 'utf8')) : []
  if (rouge && !elements.some((c) => /<failure|<error/.test(c))) {
    const pourquoi = signal ? `process killed by ${signal}` : `process exited with status ${code}`
    elements.push(`<testcase name="${attribut(fichier)}" classname="test"><failure message="${pourquoi}"/></testcase>`)
  }
  // No report from a process that ended well: nothing says the file is finished, let alone green.
  if (rouge || lu) fini(fichier, (Date.now() - t0) / 1000, elements)
  return { rouge, elements }
}

async function jouer(args) {
  const options = {}
  while (args[0]?.startsWith('--')) options[args.shift().slice(2)] = args.shift()
  const { rapport, concurrence, faits } = options
  if (!rapport) { console.error('usage: avancement.mjs jouer --rapport <xml> --concurrence <n> [--faits <list>] <files…>'); return 2 }
  const deja = lireFaits(faits)
  const fichiers = args.filter((f) => !deja.has(sansPrefixe(f)))
  const resultats = []
  let suivant = 0
  const ouvrier = async () => {
    while (suivant < fichiers.length) {
      const i = suivant++
      resultats[i] = await jouerUn(fichiers[i], join(`${rapport}.fichiers`, String(i)), basename(rapport))
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Number(concurrence) || 1) }, ouvrier))
  writeFileSync(rapport, `<?xml version="1.0" encoding="utf-8"?>\n<testsuites>\n${resultats.flatMap((r) => r.elements).join('\n')}\n</testsuites>\n`)
  return resultats.some((r) => r.rouge) ? 1 : 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [commande, ...args] = process.argv.slice(2)
  if (commande !== 'jouer') { console.error('usage: avancement.mjs jouer …'); process.exit(2) }
  process.exitCode = await jouer(args)
}
