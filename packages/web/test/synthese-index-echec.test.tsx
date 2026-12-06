// @vitest-environment jsdom
/**
 * E-synthese-1, « Index failed or not answering »: the shared error line with
 * Retry and no table, never Loading for ever. The index answers are held or
 * refused by the test; nothing waits on a timer.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { App } from '../src/app/App.js'
import { CollectionShell } from '../src/app/Collection.js'
import type { IndexEntry } from '../src/app/sections.js'
import { SyntheseLayout } from '../src/app/Synthese.js'
import { forgetViews } from '../src/app/synthese.js'

const ENTRIES: IndexEntry[] = [
  { path: 'p/a.md', title: 'Alpha', fields: { type: 'project-management' } },
]

function draw(shell: { indexed?: boolean; indexFailed?: boolean; refreshIndex?: () => Promise<void>; t?: (k: string) => string }) {
  return render(
    <CollectionShell.Provider value={{ entries: ENTRIES, t: shell.t ?? ((k) => k), ...shell }}>
      <SyntheseLayout path="p/synthese.md" fields={{ type: 'project-summary', columns: ['due | Due | date'] }} title="Projets" markdown="" revision="r" openPage={() => {}}>
        <p>Les projets.</p>
      </SyntheseLayout>
    </CollectionShell.Provider>,
  )
}

beforeEach(forgetViews)
afterEach(() => { cleanup(); location.hash = '' })

describe('a summary whose index failed', () => {
  it('shows the shared error line with Retry, no table, no count, no Loading; the page words stay', () => {
    const { container } = draw({ indexed: false, indexFailed: true })
    expect(screen.getByText('Something went wrong. Try again.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
    expect(container.querySelector('table')).toBeNull()
    expect(screen.queryByText('Loading…')).toBeNull()
    expect(screen.queryByText(/project/)).toBeNull()
    expect(screen.getByText('Les projets.')).toBeTruthy()
  })

  it('Retry asks the shell to read the index again, once per click', () => {
    const refreshIndex = vi.fn(async () => {})
    draw({ indexed: false, indexFailed: true, refreshIndex })
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(refreshIndex).toHaveBeenCalledTimes(1)
  })

  it('says it in French too', () => {
    draw({ indexed: false, indexFailed: true, t: (k) => (k === 'Something went wrong. Try again.' ? 'Une erreur est survenue. Réessayez.' : k === 'Retry' ? 'Réessayer' : k) })
    expect(screen.getByText('Une erreur est survenue. Réessayez.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
  })

  it('while the index has simply not answered, it is Loading, not the error', () => {
    draw({ indexed: false, indexFailed: false })
    expect(screen.getByText('Loading…')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  it('an index that was read keeps the table, whatever the failure flag says', () => {
    const { container } = draw({ indexed: true, indexFailed: true })
    expect(container.querySelector('table')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })
})

describe('the shell: a summary page opened while the index answers 500', () => {
  function shell() {
    const state = { indexStatus: 500, indexCalls: 0 }
    const json = (status: number, body: unknown) =>
      Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response)
    const impl = ((input: unknown) => {
      const url = String(input)
      if (url.startsWith('/api/instance')) {
        return json(200, {
          driver: { label: 'Test CLI', cliVersion: '1.0', capabilities: [] },
          auth: { mode: 'none' },
          user: { userId: 'local', displayName: 'Local user' },
          skin: 'default', plugins: [], pluginProblems: [], turns: { max: 3, running: 0 },
        })
      }
      if (url.startsWith('/api/pages/index')) {
        state.indexCalls += 1
        return state.indexStatus === 200
          ? json(200, { entries: [...ENTRIES, { path: 'p/synthese.md', title: 'Projets', fields: { type: 'project-summary' } }], conversations: [] })
          : json(500, {})
      }
      if (url.startsWith('/api/pages/')) {
        return json(200, {
          path: 'p/synthese.md', title: 'Projets', markdown: '---\ntype: project-summary\ncolumns:\n  - "due | Due | date"\n---\n\nLes projets.\n',
          revision: '1-1', editable: true, diagnostics: [], fields: { type: 'project-summary', columns: ['due | Due | date'] },
        })
      }
      return json(200, { entries: [], conversations: [] })
    }) as unknown as typeof fetch
    return { impl, state }
  }

  it('shows the error line with Retry instead of Loading for ever; Retry with the index back brings the table', async () => {
    location.hash = '#/page/p/synthese.md'
    const { impl, state } = shell()
    const { container } = render(<App fetchImpl={impl} />)
    await screen.findByText('Something went wrong. Try again.', {}, { timeout: 10000 })
    expect(container.querySelector('table')).toBeNull()
    expect(screen.queryByText('Loading…')).toBeNull()

    state.indexStatus = 200
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(container.querySelector('table')).not.toBeNull(), { timeout: 10000 })
    expect(screen.queryByText('Something went wrong. Try again.')).toBeNull()
    expect(screen.getByRole('link', { name: 'Alpha' })).toBeTruthy()
    expect(state.indexCalls).toBe(2)
  })

  it('Retry while the index still fails keeps the error line', async () => {
    location.hash = '#/page/p/synthese.md'
    const { impl, state } = shell()
    render(<App fetchImpl={impl} />)
    await screen.findByText('Something went wrong. Try again.', {}, { timeout: 10000 })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry' })) })
    await waitFor(() => expect(state.indexCalls).toBe(2))
    expect(screen.getByText('Something went wrong. Try again.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })
})
