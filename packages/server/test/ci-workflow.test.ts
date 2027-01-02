import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const suite = readFileSync(
  fileURLToPath(new URL('../../../scripts/suite-attestee.sh', import.meta.url)),
  'utf8',
)

describe('attested suite script', () => {
  it('plays the documentation and bench-once guards', () => {
    // The script of origin/main is laid over the tree under test: either form of the step.
    expect(suite).toMatch(
      /^step guards\s+node (?:--test|scripts\/avancement\.mjs jouer)\b.*bench\/tests\/doc-besoin\.test\.mjs bench\/tests\/bench-once\.test\.mjs\s*$/m,
    )
  })
})
