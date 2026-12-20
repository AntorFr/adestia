// Besoin « rouge-adestia-31-balayage-partout » : les lanceurs partiels (jouer.sh, rejouer.sh,
// suite-ecrans.sh) lancent vitest avec les variables que pose l'étape vitest de suite-attestee.sh
// (BENCH_FULL_SWEEP=1, ADESTIA_PATIENCE=4), sinon le balayage B-3 est sauté (it.skipIf) au lieu d'être joué.
// suite-locale.sh n'est pas lu : il exclut les fichiers d'écran, la variable n'y changerait rien.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const repo = fileURLToPath(new URL('../../../', import.meta.url))
const read = (script: string) => readFileSync(repo + 'scripts/' + script, 'utf8')

const PARTIELS = ['jouer.sh', 'rejouer.sh', 'suite-ecrans.sh'] as const

/** Les variables NOM=valeur posées par `env` sur la commande `npx vitest run` d'un script. */
function varsVitest(texte: string): string[] {
  // la commande peut courir sur plusieurs lignes (continuation par « \ »)
  const plat = texte.replace(/\\\n/g, ' ')
  const ligne = plat.split('\n').find((l) => /\bnpx vitest run\b/.test(l) && /\benv\b/.test(l))
  if (!ligne) return []
  const avant = ligne.slice(0, ligne.indexOf('npx vitest run'))
  return avant.slice(avant.lastIndexOf('env') + 3).split(/\s+/).filter((t) => /^[A-Z_][A-Z0-9_]*=/.test(t))
}

/** Écarts : « script : variable » pour chaque variable de la suite absente de la commande vitest du lanceur. */
function ecarts(suite: string, lanceurs: Record<string, string>): string[] {
  const attendues = varsVitest(suite)
  return Object.entries(lanceurs).flatMap(([nom, texte]) => {
    const posees = varsVitest(texte)
    return attendues.filter((v) => !posees.includes(v)).map((v) => `${nom} : ${v}`)
  })
}

describe('les lanceurs partiels jouent vitest comme la suite attestée', () => {
  const suite = read('suite-attestee.sh')

  it('la suite pose BENCH_FULL_SWEEP=1 et ADESTIA_PATIENCE=4 (la référence que la garde lit)', () => {
    expect(varsVitest(suite)).toEqual(expect.arrayContaining(['BENCH_FULL_SWEEP=1', 'ADESTIA_PATIENCE=4']))
  })

  for (const script of PARTIELS) {
    it(`${script} : la commande vitest pose les variables de l'étape vitest de la suite`, () => {
      const manquantes = ecarts(suite, { [script]: read(script) })
      expect(manquantes, `${script} n'a pas la variable de la suite : ${manquantes.join(', ')}`).toEqual([])
    })
  }

  for (const script of PARTIELS) {
    it(`${script} sans BENCH_FULL_SWEEP=1 : la garde est rouge et nomme le script et la variable`, () => {
      const sans = read(script).replace('BENCH_FULL_SWEEP=1 ', '')
      expect(sans).not.toBe(read(script))
      expect(ecarts(suite, { [script]: sans })).toEqual([`${script} : BENCH_FULL_SWEEP=1`])
    })
  }

  it('une variable de la suite retirée du lanceur est rouge aussi (ADESTIA_PATIENCE)', () => {
    const sans = read('jouer.sh').replace('ADESTIA_PATIENCE=4 ', '')
    expect(ecarts(suite, { 'jouer.sh': sans })).toEqual(['jouer.sh : ADESTIA_PATIENCE=4'])
  })

  it('un lanceur sans commande vitest reconnaissable est rouge, pas ignoré', () => {
    expect(ecarts(suite, { 'x.sh': 'echo rien\n' }).length).toBeGreaterThan(0)
  })

  it('suite-locale.sh n’est pas lu : il n’a pas la variable et la garde ne l’exige pas', () => {
    expect(varsVitest(read('suite-locale.sh'))).not.toContain('BENCH_FULL_SWEEP=1')
    expect(PARTIELS as readonly string[]).not.toContain('suite-locale.sh')
  })
})
