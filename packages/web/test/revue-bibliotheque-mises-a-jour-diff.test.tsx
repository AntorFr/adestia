// @vitest-environment jsdom
/** DiffBlock (E-40 difference): signs kept, headers dropped only at the top, binary and removed files named, not drawn as text. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import { translator } from '../src/app/i18n.js'
import { DiffBlock } from '../src/app/library/UpdateCard.js'

afterEach(cleanup)
const fr = translator('fr')

it('DiffBlock: the two header lines go, a deleted line that starts with dashes later stays with its sign', () => {
  const diff = ['--- a/x', '+++ b/x', '@@ -1,3 +1,3 @@', ' ctx', '--- yaml separator', '+++ plus plus', '+neuf'].join('\n')
  const { container } = render(<DiffBlock t={fr} files={[{ path: 'x', change: 'changed', diff }]} />)
  const rows = [...container.querySelectorAll('.adestia-diff__line')].map((r) => `${r.className.split('--')[1]}|${r.textContent}`)
  expect(rows).toEqual(['hunk|@@ -1,3 +1,3 @@', 'ctx|  ctx', 'del|− -- yaml separator', 'add|+ ++ plus plus', 'add|+ neuf'])
})

it('DiffBlock: a binary or removed file draws its note and no text rows', () => {
  const { container } = render(
    <DiffBlock
      t={fr}
      files={[
        { path: 'a.png', change: 'changed', binary: true },
        { path: 'b.md', change: 'removed' },
      ]}
    />,
  )
  expect(container.querySelectorAll('.adestia-diff__line')).toHaveLength(0)
  expect(container.querySelectorAll('.adestia-diff__note')).toHaveLength(2)
  expect(container.querySelector('.adestia-diff__path')?.textContent).toBe('a.png')
})
