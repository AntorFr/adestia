// Besoin « adestia-rapport-etapes » (critère amendé le 18/12 par Monsieur) : Adestia ne rapporte plus
// d'entrée pour les étapes d'outil de test ; les étapes sans tests gardent la leur ; un outil en échec
// sans test rouge nommé fait sortir chaque niveau en erreur. Rapports d'outil fabriqués ; les niveaux
// (scripts/*.sh) sont joués pour de vrai, avec des bouchons à la place de npm, npx, node --test, curl.
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, describe, expect, it } from 'vitest'

import { cleanTmp, tmpDir } from './support/tmp.js'

const repo = fileURLToPath(new URL('../../../', import.meta.url))
afterEach(cleanTmp)

const TOOLS = [['vitest', 'vitest.xml'], ['plugins', 'plugins.xml'], ['web-navigateur', 'web-navigateur.xml'], ['guards', 'guards.xml']] as const
const BASE = 'install\tok\t3\ntypecheck\tok\t2\nlint\tok\t1\nbuild\tok\t1\nboot\tok\t1\n'
const RED = '<testsuite><testcase classname="c" name="rouge"><failure message="x">boum</failure></testcase><testcase classname="c" name="vert"/></testsuite>'
const GREEN = '<testsuite><testcase classname="c" name="seulvert"/></testsuite>'
const EMPTY = '<testsuites><testsuite name="x" tests="0" failures="0"></testsuite></testsuites>'
const entry = (xml: string, n: string) => new RegExp(`<testcase classname="etape" name="${n}"`).test(xml)

async function report(steps: string, files: Record<string, string> = {}): Promise<string> {
  const dir = await tmpDir('rapport-besoin-')
  writeFileSync(join(dir, 'steps.tsv'), steps)
  for (const [f, c] of Object.entries(files)) writeFileSync(join(dir, f), c)
  const out = join(dir, 'resultats.xml')
  const r = spawnSync('node', [repo + 'scripts/suite-rapport.mjs', dir, out], { encoding: 'utf8' })
  expect(r.status, r.stderr).toBe(0)
  return readFileSync(out, 'utf8')
}

describe('B1 — l\'étape d\'un outil de test n\'a plus d\'entrée dans le rapport', () => {
  for (const [tool, file] of TOOLS) {
    it(`${tool} en échec avec un test rouge : le test rouge paraît seul, aucune entrée d'étape`, async () => {
      const xml = await report(`${BASE}${tool}\tko\t9\n`, { [file]: RED, [`${tool}.log`]: 'LOGTAIL' })
      expect(entry(xml, tool)).toBe(false)
      expect(xml).not.toContain('LOGTAIL')
      expect(xml).toContain('name="rouge"')
      expect(xml).toContain('failures="1"')
      expect(xml).toContain('tests="7"')
    })

    it(`${tool} réussi : pas d'entrée verte non plus, ses cas restent`, async () => {
      const xml = await report(`${BASE}${tool}\tok\t9\n`, { [file]: GREEN })
      expect(entry(xml, tool)).toBe(false)
      expect(xml).toContain('name="seulvert"')
      expect(xml).toContain('failures="0"')
      expect(xml).toContain('tests="6"')
    })

    for (const [label, files] of [['sans rapport', {}], ['sans aucun cas', { [file]: EMPTY }], ['avec seulement des cas verts', { [file]: GREEN }]] as const) {
      it(`${tool} en échec ${label} : aucune entrée d'étape (l'échec se dit par le code de sortie)`, async () => {
        const xml = await report(`${BASE}${tool}\tko\t9\n`, { ...files, [`${tool}.log`]: 'LOGTAIL' })
        expect(entry(xml, tool)).toBe(false)
        expect(xml).not.toContain('LOGTAIL')
        expect(xml).not.toContain(`name="${tool}"`)
      })
    }
  }
})

describe('B2 — les étapes sans tests et les étapes « not run » gardent leur entrée', () => {
  for (const n of ['install', 'install-web', 'typecheck', 'lint', 'build', 'boot']) {
    it(`${n} en échec : entrée rouge avec la fin de son journal, même à côté d'un rapport d'outil rouge`, async () => {
      const steps = n === 'install-web' ? `${BASE}${n}\tko\t1\n` : BASE.replace(new RegExp(`^${n}\tok`, 'm'), `${n}\tko`)
      const xml = await report(steps, { 'vitest.xml': RED, [`${n}.log`]: 'LOGTAIL' })
      expect(xml).toMatch(new RegExp(`<testcase classname="etape" name="${n}"[^>]*><failure[^>]*>LOGTAIL`))
      expect(xml).toContain('failures="2"')
    })

    it(`${n} réussi : entrée verte`, async () => {
      const xml = await report(`${BASE}install-web\tok\t1\n`)
      expect(xml).toMatch(new RegExp(`<testcase classname="etape" name="${n}"[^>]*></testcase>`))
      expect(xml).toContain('failures="0"')
    })
  }

  it('étapes jamais jouées (install en échec) : rouges « not run », pas absentes', async () => {
    const xml = await report('install\tko\t5\n')
    for (const n of ['typecheck', 'lint', 'build', 'boot']) expect(xml).toMatch(new RegExp(`name="${n}"[^>]*><failure message="step ${n} not run"`))
    expect(xml).toContain('failures="5"')
  })

  it('un outil seul joué : les cinq étapes absentes sont « not run », l\'outil n\'a pas d\'entrée', async () => {
    const xml = await report('vitest\tko\t9\n', { 'vitest.xml': RED })
    for (const n of ['install', 'typecheck', 'lint', 'build', 'boot']) expect(xml).toMatch(new RegExp(`name="${n}"[^>]*><failure message="step ${n} not run"`))
    expect(entry(xml, 'vitest')).toBe(false)
    expect(xml).toContain('failures="6"')
  })
})

// ---- B3 / B4 : les niveaux, joués pour de vrai avec des outils bouchonnés ----

const STUB = `#!/bin/sh
# Bouchon d'outil : le rapport et le code de sortie viennent de $STUB_CTL/<nom>.xml et <nom>.rc.
dest=""
for a in "$@"; do
  case $a in
    --outputFile=*) dest=\${a#--outputFile=} ;;
    --test-reporter-destination=*) dest=\${a#*=} ;;
  esac
done
name=""
if [ -n "$dest" ]; then name=$(basename "$dest" .xml)
else
  case "$*" in
    *--omit=dev*) name=install-web ;;
    "ci") name=install ;;
    *"run typecheck"*) name=typecheck ;;
    *"run lint"*) name=lint ;;
    *"run build"*) name=build ;;
  esac
fi
if [ -n "$dest" ] && [ -f "$STUB_CTL/$name.xml" ]; then cp "$STUB_CTL/$name.xml" "$dest"; fi
rc=0
[ -n "$name" ] && [ -f "$STUB_CTL/$name.rc" ] && rc=$(cat "$STUB_CTL/$name.rc")
exit "$rc"
`
const NODE = `#!/bin/sh
case "$1" in
  --test) exec "$STUB_BIN/outil" "$@" ;;
  *adestia.js) exec sleep 30 ;;
  *cli.js) exit 0 ;;
  *) exec "$REAL_NODE" "$@" ;;
esac
`
const CURL = `#!/bin/sh
rc=0
[ -f "$STUB_CTL/boot.rc" ] && rc=$(cat "$STUB_CTL/boot.rc")
exit "$rc"
`

type Level = { script: string; tools: readonly string[]; env?: Record<string, string>; arg?: string; steps: readonly string[] }
const LEVELS: Record<string, Level> = {
  attestee: { script: 'suite-attestee.sh', tools: ['vitest', 'plugins', 'web-navigateur', 'guards'], steps: ['install', 'install-web', 'typecheck', 'lint', 'build', 'boot'] },
  locale: { script: 'suite-locale.sh', tools: ['vitest', 'plugins'], steps: ['install', 'typecheck', 'lint'] },
  ecrans: { script: 'suite-ecrans.sh', tools: ['vitest'], env: { ADESTIA_JOUER_ECRANS: 'packages/server/test/a.test.ts' }, steps: ['build'] },
  jouer: { script: 'jouer.sh', tools: ['vitest', 'plugins', 'web-navigateur', 'guards'], arg: 'liste.txt', steps: ['typecheck', 'build', 'install-web'] },
}

async function play(level: Level, ctl: Record<string, string>): Promise<{ status: number | null; xml: string; out: string }> {
  const root = await tmpDir('niveau-besoin-')
  cpSync(repo + 'scripts', join(root, 'scripts'), { recursive: true })
  for (const d of ['plugins/web/node_modules/playwright-core', 'plugins/p/test', 'plugins/web/test-navigateur', 'bench/tests', 'packages/server/test']) mkdirSync(join(root, d), { recursive: true })
  const files = ['packages/server/test/a.test.ts', 'plugins/p/test/a.test.js', 'plugins/web/test-navigateur/a.test.js', 'bench/tests/a.test.mjs']
  for (const f of files) writeFileSync(join(root, f), '')
  writeFileSync(join(root, 'liste.txt'), files.join('\n') + '\n')
  const bin = join(root, 'bin-bouchons')
  const ctlDir = join(root, 'ctl')
  mkdirSync(bin)
  mkdirSync(ctlDir)
  for (const [n, c] of Object.entries({ outil: STUB, npm: STUB, npx: STUB, node: NODE, curl: CURL })) {
    writeFileSync(join(bin, n), c)
    chmodSync(join(bin, n), 0o755)
  }
  for (const [f, c] of Object.entries(ctl)) writeFileSync(join(ctlDir, f), c)
  const r = spawnSync('sh', [join(root, 'scripts', level.script), ...(level.arg ? [level.arg] : [])], {
    cwd: root,
    encoding: 'utf8',
    timeout: 120_000,
    env: { ...process.env, ...level.env, PATH: `${bin}:${process.env.PATH}`, STUB_CTL: ctlDir, STUB_BIN: bin, REAL_NODE: process.execPath },
  })
  return { status: r.status, xml: readFileSync(join(root, 'resultats.xml'), 'utf8'), out: r.stdout + r.stderr }
}

const allGreen = (level: Level) => Object.fromEntries(level.tools.map((t) => [`${t}.xml`, GREEN]))

describe('B3 — un outil en échec sans test rouge nommé fait sortir chaque niveau en erreur', () => {
  for (const [name, level] of Object.entries(LEVELS)) {
    it(`niveau ${name} : tout vert, sortie 0 et aucun échec rapporté (témoin)`, async () => {
      const r = await play(level, allGreen(level))
      expect(r.status, r.out).toBe(0)
      expect(r.xml).toContain('failures="0"')
    })

    for (const tool of level.tools) {
      for (const [label, report] of [['rapport absent', null], ['rapport sans aucun cas', EMPTY], ['rapport aux seuls cas verts', GREEN]] as const) {
        it(`niveau ${name} : ${tool} en échec, ${label} → sortie non nulle, aucune entrée d'étape ${tool}`, async () => {
          const ctl: Record<string, string> = { ...allGreen(level), [`${tool}.rc`]: '1' }
          if (report === null) delete ctl[`${tool}.xml`]
          else ctl[`${tool}.xml`] = report
          const r = await play(level, ctl)
          expect(r.status, r.out).not.toBe(0)
          expect(entry(r.xml, tool)).toBe(false)
        })
      }
    }
  }
})

describe('B2 aux niveaux — une étape sans tests en échec : sortie non nulle et entrée rouge', () => {
  for (const [name, level] of Object.entries(LEVELS)) {
    for (const step of level.steps.filter((s) => s === 'typecheck' || s === 'build')) {
      it(`niveau ${name} : ${step} en échec → sortie non nulle, entrée « ${step} » rouge`, async () => {
        const r = await play(level, { ...allGreen(level), [`${step}.rc`]: '1' })
        expect(r.status, r.out).not.toBe(0)
        expect(r.xml).toMatch(new RegExp(`<testcase classname="etape" name="${step}"[^>]*><failure`))
      })
    }
  }
})

describe('B1 aux niveaux — un test rouge d\'un outil en échec paraît seul', () => {
  for (const [name, level] of Object.entries(LEVELS)) {
    it(`niveau ${name} : vitest en échec avec un test rouge → ce test rouge, pas d'entrée « vitest », au moins un échec`, async () => {
      const r = await play(level, { ...allGreen(level), 'vitest.xml': RED, 'vitest.rc': '1' })
      expect(entry(r.xml, 'vitest')).toBe(false)
      expect(r.xml).toContain('name="rouge"')
      expect(r.xml).toContain('failures="1"')
    })
  }
})
