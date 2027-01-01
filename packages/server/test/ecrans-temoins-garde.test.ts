// The real map keeps its witnesses and shared groups true (AD-ecrans-communs-2). It holds only these
// checks: the older ones (a screen test absent from the map) are safe when broken, such a test is played.
import { describe, expect, it } from 'vitest'
// @ts-expect-error a plain script, no types
import { verifierCommuns } from '../../../scripts/niveaux.mjs'

describe('the witnesses and shared files of scripts/ecrans.json', () => {
  it('gives every screen that has tests a valid witness, and names only what exists', () => {
    expect(verifierCommuns()).toEqual([])
  })
})
