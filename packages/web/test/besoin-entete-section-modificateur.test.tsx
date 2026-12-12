// @vitest-environment jsdom
/**
 * E-3 header modifier (AD-entete-1): `adestia-chead--actions` is worn only when the section has
 * controls to show. A read-only folder (no headerAction) keeps the plain header, which reduces
 * to the title block with no actions row.
 */
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Section } from '../src/app/Section.js'

const props = {
  path: 'domaines/diy',
  title: 'DIY',
  entries: [{ path: 'domaines/diy/etabli.md', title: 'etabli', fields: {} }],
  openSection: () => {},
  openPage: () => {},
}

describe('E-3 header modifier', () => {
  it('read-only: no modifier, no actions row, only the icon and the title block', () => {
    const { container } = render(<Section {...props} />)
    const header = container.querySelector('header.adestia-chead')!
    expect(header.classList.contains('adestia-chead--actions')).toBe(false)
    expect(header.querySelector('.adestia-chead__actions')).toBeNull()
    expect(header.querySelectorAll('button').length).toBe(0)
    expect([...header.children].map((c) => c.tagName)).toEqual(['SPAN', 'DIV'])
  })

  it('with controls: the modifier is worn and the controls follow the title block in order', () => {
    const { container } = render(
      <Section {...props} headerAction={<><button aria-label="One">1</button><button aria-label="Two">2</button></>} />,
    )
    const header = container.querySelector('header.adestia-chead')!
    expect(header.classList.contains('adestia-chead--actions')).toBe(true)
    expect([...header.querySelectorAll('.adestia-chead__actions button')].map((b) => b.getAttribute('aria-label'))).toEqual(['One', 'Two'])
    expect(header.lastElementChild?.className).toBe('adestia-chead__actions')
  })
})
