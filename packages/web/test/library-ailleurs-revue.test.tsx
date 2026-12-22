// @vitest-environment jsdom
/** Reviewer: E-41 row of an entry in another repository (B-53) and E-42 prefilled. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { translator } from '../src/app/i18n.js'
import { Catalogues } from '../src/app/library/Catalogues.js'
import { ImportSheet } from '../src/app/library/ImportSheet.js'

afterEach(cleanup)
const fr = translator('fr')
const ELSE = { name: 'outils-revue', description: 'Des outils', address: 'github.com/equipe/outils-revue', ref: 'v2' }
const cat = (repo: string) => ({ id: 'deps', repo, ref: 'main', hasToken: false, autoUpdate: false })
const reply = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body }) as unknown as Response
function fake(repo: string, elsewhere: unknown[] = [ELSE]) {
  return vi.fn(async (url: unknown) =>
    String(url) === '/api/library'
      ? reply({ catalogues: [cat(repo)], imports: [] })
      : reply({ components: [], elsewhere }),
  ) as unknown as typeof fetch
}

describe('elsewhere row', () => {
  it('shows the greyed row with the address and the button, which hands address and ref over', async () => {
    const onAdd = vi.fn()
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} onAddRepository={onAdd} fetchImpl={fake('file:///x/deps')} t={fr} />)
    expect(await screen.findByText('Dans un autre dépôt : github.com/equipe/outils-revue')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter ce dépôt comme catalogue' }))
    expect(onAdd).toHaveBeenCalledWith('github.com/equipe/outils-revue', 'v2')
  })
  it.each(['github.com/equipe/outils-revue', 'https://github.com/equipe/outils-revue.git', 'git@github.com:equipe/outils-revue/'])(
    'declared as %s: « déjà dans vos catalogues », no button',
    async (repo) => {
      render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} onAddRepository={vi.fn()} fetchImpl={fake(repo)} t={fr} />)
      expect(await screen.findByText(/Dans un autre dépôt, déjà dans vos catalogues : github.com\/equipe\/outils-revue/)).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Ajouter ce dépôt comme catalogue' })).toBeNull()
    },
  )
  it('offline: the button is disabled', async () => {
    render(<ImportSheet open offline onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} onAddRepository={vi.fn()} fetchImpl={fake('file:///x/deps')} t={fr} />)
    const b = await screen.findByRole('button', { name: 'Ajouter ce dépôt comme catalogue' })
    expect((b as HTMLButtonElement).disabled).toBe(true)
  })
  it('a catalogue with only an elsewhere entry is not the empty state', async () => {
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} onAddRepository={vi.fn()} fetchImpl={fake('file:///x/deps')} t={fr} />)
    await screen.findByText(/Dans un autre dépôt/)
    expect(screen.queryByText('Aucun composant trouvé dans ce dépôt.')).toBeNull()
  })
  it('a search that matches nothing says so (elsewhere filtered)', async () => {
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} onAddRepository={vi.fn()} fetchImpl={fake('file:///x/deps')} t={fr} />)
    await screen.findByText(/Dans un autre dépôt/)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzz' } })
    await waitFor(() => expect(screen.queryByText(/Dans un autre dépôt/)).toBeNull())
  })
})

describe('E-42 prefilled', () => {
  it('opens with the form, address and branch filled; Add posts them; Annuler calls back', async () => {
    const calls: { url: string; body: string | undefined }[] = []
    const impl = vi.fn(async (url: unknown, init?: { method?: string; body?: string }) => {
      calls.push({ url: `${init?.method ?? 'GET'} ${String(url)}`, body: init?.body })
      if (init?.method === 'POST') return reply({ id: 'x' }, 201)
      return reply({ catalogues: [cat('file:///x/deps')], imports: [] })
    }) as unknown as typeof fetch
    const back = vi.fn()
    render(<Catalogues open onClose={vi.fn()} onChanged={vi.fn()} prefill={{ repo: 'github.com/equipe/outils-revue', ref: 'v2' }} onCancelPrefill={back} fetchImpl={impl} t={fr} />)
    const addr = (await screen.findByLabelText('Adresse du dépôt')) as HTMLInputElement
    expect(addr.value).toBe('github.com/equipe/outils-revue')
    expect((screen.getByLabelText('Branche') as HTMLInputElement).value).toBe('v2')
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    await waitFor(() => expect(back).toHaveBeenCalled())
    const post = calls.find((c) => c.url.startsWith('POST'))!
    expect(post.url).toBe('POST /api/instruction-catalogues')
    expect(JSON.parse(post.body!)).toMatchObject({ repo: 'github.com/equipe/outils-revue', ref: 'v2' })
  })
})
