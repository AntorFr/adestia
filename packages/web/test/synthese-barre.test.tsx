// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { CollectionShell } from '../src/app/Collection.js'
import type { IndexEntry } from '../src/app/sections.js'
import { SyntheseLayout } from '../src/app/Synthese.js'
import { forgetViews } from '../src/app/synthese.js'

// The screen spec (docs/systemes/pages/ecrans.md E-synthese-1): the page title heads the bar, warnings are
// the charter's Notice, and the "Filter on a column" select is the drawn adestia-select.
const ENTRIES: IndexEntry[] = [
  { path: 'p/a.md', title: 'Alpha', fields: { type: 'project-management', 'project-status': 'Red' } },
]

function draw(fields: Record<string, unknown>, title = 'Projets (vue)') {
  return render(
    <CollectionShell.Provider value={{ entries: ENTRIES, t: (k) => k, indexed: true }}>
      <SyntheseLayout path="p/synthese.md" fields={{ type: 'project-summary', ...fields }} title={title} markdown="" revision="r" openPage={() => {}}>
        <p>Les projets.</p>
      </SyntheseLayout>
    </CollectionShell.Provider>,
  )
}

beforeEach(forgetViews)
afterEach(cleanup)

describe('the project summary header, notices and filter select', () => {
  it('shows the page title as a heading, before the table and the count', () => {
    draw({ columns: ['project-status | Status | text'] })
    const h = screen.getByRole('heading', { level: 1 })
    expect(h.textContent).toBe('Projets (vue)')
    expect(h.compareDocumentPosition(screen.getByRole('table')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(h.compareDocumentPosition(screen.getByText('1 project')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('renders an unknown scope and an unreadable column line as Notice (icon, status role)', () => {
    const { container } = draw({ scope: 'monde', columns: ['due | Due | date', 'oops'] })
    const notices = container.querySelectorAll('.adestia-notice')
    expect(notices).toHaveLength(2)
    for (const n of notices) {
      expect(n.getAttribute('role')).toBe('status')
      expect(n.querySelector('svg, .adestia-icon, [class*="icon"]')).toBeTruthy()
    }
    expect(notices[0]!.textContent).toMatch(/Unknown scope « monde »/)
    expect(container.querySelector('.adestia-synthese__notice')).toBeNull()
  })

  it('no notice when the scope and columns are fine', () => {
    const { container } = draw({ columns: ['due | Due | date'] })
    expect(container.querySelector('.adestia-notice')).toBeNull()
  })

  it('the « Filter on a column » select is the drawn adestia-select, not the raw input', () => {
    draw({ columns: ['project-status | Status | text'] })
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }))
    const select = screen.getByRole('combobox', { name: 'Filter on a column' })
    expect(select.classList.contains('adestia-select')).toBe(true)
    expect(select.classList.contains('adestia-input')).toBe(false)
  })

  it('« Filter » is a bordered button of the same weight as Table settings, neither ghost nor small', () => {
    draw({ columns: ['project-status | Status | text'] })
    const filter = screen.getByRole('button', { name: /^Filter/ })
    for (const cls of ['adestia-btn--ghost', 'adestia-btn--sm']) {
      expect(filter.classList.contains(cls)).toBe(false)
    }
    expect(filter.classList.contains('adestia-btn')).toBe(true)
  })
})
