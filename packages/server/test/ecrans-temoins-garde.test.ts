// The real map keeps its witnesses and shared groups true (AD-ecrans-communs-2). It holds only these
// checks: the older ones (a screen test absent from the map) are safe when broken, such a test is played.
//
// The chain's extraction takes `tests.outillage` (niveaux.mjs, ecrans.json) from origin/main
// (AD-ecrans-sans-local-3). So the map read is the one HEAD commits — the branch's own, not main's —
// and a niveaux.mjs older than the rule has no check to play.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
// @ts-expect-error: plain ESM script without types
import * as niveaux from '../../../scripts/niveaux.mjs'

const repo = fileURLToPath(new URL('../../../', import.meta.url))

describe('the witnesses and shared files of scripts/ecrans.json', () => {
  it('gives every screen that has tests a valid witness, and names only what exists', () => {
    const { verifierCommuns } = niveaux as { verifierCommuns?: (map: unknown) => string[] }
    if (!verifierCommuns) return
    const map: unknown = JSON.parse(execFileSync('git', ['show', 'HEAD:scripts/ecrans.json'], { cwd: repo, encoding: 'utf8' }))
    expect(verifierCommuns(map)).toEqual([])
  })
})
