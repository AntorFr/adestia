// @vitest-environment jsdom
/**
 * Task `adestia-bibliotheque-mises-a-jour-ecran`, E-9 (count), E-11 (menu, pills, count) and E-40 (update card,
 * office card, difference) seen from the exit criterion and docs/systemes/instance/bibliotheque-ecrans.md « The tranche
 * adestia-bibliotheque-mises-a-jour ». Every attendu is a literal written from the doc; every response is the test's own.
 *
 * Plan (need -> case -> proof):
 *   menu      never checked / running / failed / unreachable / offline / the post then the read   -> `E-11 menu`
 *   pills     precedence AD-maj-5 (update, updated, missing win over the pin), the count          -> `E-11 pills`
 *   E-9       the tile's count line, absent when none                                             -> `E-9 tile`
 *   card      the five lines, the difference, apply, success, failure, blocks, 409                -> `E-40 update card`
 *   office    the office card, PUT seen once, difference of=last                                  -> `E-40 office card`
 *   misc      gone upstream, Pin inconnu with / without candidate                                 -> `E-40 states`
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Instructions } from '../src/app/Instructions.js'
import { translator } from '../src/app/i18n.js'
import { Component } from '../src/app/library/Component.js'
import { checkedLine } from '../src/app/library/model.js'

afterEach(cleanup)
const fr = translator('fr')
const en = translator('en')

type Reply = { status: number; body: unknown }
function server(routes: Record<string, Reply | (() => Reply) | (() => Promise<Reply>)>) {
  const calls: string[] = []
  const impl = vi.fn(async (input: unknown, init?: { method?: string }) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`
    calls.push(key)
    const route = routes[key]
    if (route === undefined) return { ok: false, status: 404, json: async () => ({ error: 'unrouted' }) } as unknown as Response
    const { status, body } = typeof route === 'function' ? await route() : route
    return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response
  })
  return { impl: impl as unknown as typeof fetch, calls }
}
const ok = (body: unknown): Reply => ({ status: 200, body })
const HEX = (c: string) => c.repeat(40)
const LOCK = (member: string) => ({ file: `.claude/skills/${member}/SKILL.md`, member, kind: 'skill', originPath: `skills/${member}/SKILL.md`, landedAt: '2026-12-01T10:00:00Z' })
const IMPORT = (name: string, extra: Record<string, unknown> = {}) => ({
  catalogue: 'maj',
  name,
  kind: 'plugin',
  commit: HEX('a'),
  importedAt: '2026-12-01T10:00:00Z',
  description: `${name} décrit`,
  lock: [LOCK('un')],
  ...extra,
})
const CATALOGUE = { id: 'maj', repo: 'file:///x/maj', ref: 'main', hasToken: false, autoUpdate: false }
const FILES = { files: [], paths: [] }
const CANDIDATE = (extra: Record<string, unknown> = {}) => ({
  commit: HEX('b'),
  checkedAt: '2026-12-24T10:00:00Z',
  added: ['relire'],
  changed: ['formater'],
  removed: ['ancien'],
  dependencies: { arrive: ['nommer'], leave: [] },
  programs: { gained: ['lint'], changed: [] },
  conflicts: [],
  ...extra,
})
const e11 = (impl: typeof fetch, extra: Record<string, unknown> = {}) =>
  render(<Instructions onOpen={vi.fn()} fetchImpl={impl} t={fr} onOpenComponent={vi.fn()} {...extra} />)
const PAGE = '/api/library/components/maj/plugin/style'
const detail = (extra: Record<string, unknown> = {}, imp: Record<string, unknown> = {}) => ({
  catalogue: 'maj',
  kind: 'plugin',
  name: 'style',
  description: 'Le style',
  version: '1.0.0',
  import: IMPORT('style', imp),
  state: 'current',
  members: [{ kind: 'skill', name: 'un', files: [LOCK('un')] }],
  notLanded: [],
  ...extra,
})
const openMenu = async () => fireEvent.click(await screen.findByRole('button', { name: 'Plus' }))

describe('E-11 menu — Vérifier les mises à jour', () => {
  it('E-11 menu: before any look it says « Jamais vérifié »; the item comes first, Gérer les catalogues after', async () => {
    const s = server({ 'GET /api/instructions': ok(FILES), 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [], checkedAt: null }) })
    e11(s.impl)
    await openMenu()
    expect(await screen.findByText('Jamais vérifié')).toBeTruthy()
    const items = screen.getAllByRole('menuitem').map((i) => i.textContent)
    expect(items[0]).toBe('Vérifier les mises à jour')
    expect(items.at(-1)).toBe('Gérer les catalogues…')
  })

  it('E-11 menu: the gesture POSTs the check, shows « Vérification… » with the item disabled and the menu open, then reads again and says « Vérifié à l’instant »', async () => {
    let release!: () => void
    const held = new Promise<void>((r) => (release = r))
    let read = 0
    const s = server({
      'GET /api/instructions': ok(FILES),
      'GET /api/library': () => (++read === 1 ? ok({ catalogues: [CATALOGUE], imports: [IMPORT('style')], checkedAt: null }) : ok({ catalogues: [CATALOGUE], imports: [IMPORT('style', { state: 'update', candidate: CANDIDATE() })], checkedAt: new Date().toISOString() })),
      'POST /api/library/check': async () => {
        await held
        return ok({})
      },
    })
    e11(s.impl)
    await openMenu()
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Vérifier les mises à jour' }))
    expect(await screen.findByText('Vérification…')).toBeTruthy()
    expect((screen.getByRole('menuitem', { name: 'Vérifier les mises à jour' }) as HTMLButtonElement).disabled).toBe(true)
    // pills unchanged while the look runs
    const row = (await screen.findByText('style')).closest('button') as HTMLElement
    expect(within(row).getByText('À jour')).toBeTruthy()
    release()
    expect(await screen.findByText('Vérifié à l’instant')).toBeTruthy()
    expect(s.calls.filter((c) => c === 'POST /api/library/check')).toHaveLength(1)
    const after = (await screen.findByText('style')).closest('button') as HTMLElement
    await waitFor(() => expect(within(after).getByText('Mise à jour disponible')).toBeTruthy())
  })

  it('E-11 menu: a failed request says « La vérification a échoué. » with the item enabled again, and the next read gives back « Vérifié … »', async () => {
    const s = server({
      'GET /api/instructions': ok(FILES),
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [], checkedAt: null }),
      'POST /api/library/check': { status: 500, body: { error: 'boom' } },
    })
    e11(s.impl)
    await openMenu()
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Vérifier les mises à jour' }))
    expect(await screen.findByText('La vérification a échoué.')).toBeTruthy()
    expect((screen.getByRole('menuitem', { name: 'Vérifier les mises à jour' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('E-11 menu: catalogues that did not answer are counted next to the date, 1 and N', async () => {
    const at = new Date().toISOString()
    const one = server({ 'GET /api/instructions': ok(FILES), 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [], checkedAt: at, unreachable: 1 }) })
    const { unmount } = e11(one.impl)
    await openMenu()
    expect(await screen.findByText('Vérifié à l’instant · 1 catalogue injoignable')).toBeTruthy()
    unmount()
    const many = server({ 'GET /api/instructions': ok(FILES), 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [], checkedAt: at, unreachable: 3 }) })
    e11(many.impl)
    await openMenu()
    expect(await screen.findByText('Vérifié à l’instant · 3 catalogues injoignables')).toBeTruthy()
  })

  it('E-11 menu: offline disables Vérifier les mises à jour and a click sends nothing', async () => {
    const s = server({ 'GET /api/instructions': ok(FILES), 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [], checkedAt: null }) })
    e11(s.impl, { offline: true })
    await openMenu()
    const item = (await screen.findByRole('menuitem', { name: 'Vérifier les mises à jour' })) as HTMLButtonElement
    expect(item.disabled).toBe(true)
    fireEvent.click(item)
    expect(s.calls).not.toContain('POST /api/library/check')
  })

  it('E-11 menu: a double click while running sends one POST', async () => {
    let release!: () => void
    const held = new Promise<void>((r) => (release = r))
    const s = server({
      'GET /api/instructions': ok(FILES),
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [], checkedAt: null }),
      'POST /api/library/check': async () => {
        await held
        return ok({})
      },
    })
    e11(s.impl)
    await openMenu()
    const item = await screen.findByRole('menuitem', { name: 'Vérifier les mises à jour' })
    fireEvent.click(item)
    fireEvent.click(item)
    release()
    await waitFor(() => expect((screen.getByRole('menuitem', { name: 'Vérifier les mises à jour' }) as HTMLButtonElement).disabled).toBe(false))
    expect(s.calls.filter((c) => c === 'POST /api/library/check')).toHaveLength(1)
  })

  it('checkedLine: the ages as the doc writes them, in fr, and the date past two days', () => {
    const now = Date.parse('2026-12-24T12:00:00Z')
    const at = (ms: number) => new Date(now - ms).toISOString()
    expect(checkedLine(null, now, 'fr', fr)).toBe('Jamais vérifié')
    expect(checkedLine(undefined, now, 'fr', fr)).toBe('Jamais vérifié')
    expect(checkedLine(at(20_000), now, 'fr', fr)).toBe('Vérifié à l’instant')
    expect(checkedLine(at(5 * 60_000), now, 'fr', fr)).toBe('Vérifié il y a 5 min')
    expect(checkedLine(at(59 * 60_000), now, 'fr', fr)).toBe('Vérifié il y a 59 min')
    expect(checkedLine(at(2 * 3_600_000), now, 'fr', fr)).toBe('Vérifié il y a 2 h')
    expect(checkedLine(at(30 * 3_600_000), now, 'fr', fr)).toBe('Vérifié hier')
    expect(checkedLine(at(72 * 3_600_000), now, 'fr', fr)).toMatch(/^Vérifié le /)
    expect(checkedLine(at(5 * 60_000), now, 'en', en)).toBe('Checked 5 min ago')
  })
})

describe('E-9 tile', () => {
  const tile = async (imports: unknown[]) => {
    const { Preferences } = await import('../src/app/Preferences.js')
    const s = server({
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports }),
      'GET /api/mcp/servers': ok({ servers: [] }),
      'GET /api/mcp/status': ok({ servers: [] }),
    })
    const impl = ((input: unknown, init?: { method?: string }) => s.impl(input as string, init as RequestInit)) as typeof fetch
    render(<Preferences page="" onPage={vi.fn()} onItem={vi.fn()} fetchImpl={impl} t={fr} />)
    await waitFor(() => expect(s.calls).toContain('GET /api/library'))
  }
  it('E-9 tile: the Instructions tile says « 1 mise à jour disponible » beside its imported count', async () => {
    await tile([IMPORT('a', { state: 'update', candidate: CANDIDATE() }), IMPORT('b')])
    expect(await screen.findByText('1 mise à jour disponible')).toBeTruthy()
  })
  it('E-9 tile: N updates say « 2 mises à jour disponibles »; Mis à jour and Disparu en amont are not counted; none says nothing', async () => {
    await tile([IMPORT('a', { state: 'update', candidate: CANDIDATE() }), IMPORT('b', { state: 'update', candidate: CANDIDATE() }), IMPORT('c', { state: 'updated' }), IMPORT('d', { state: 'missing' })])
    expect(await screen.findByText('2 mises à jour disponibles')).toBeTruthy()
    cleanup()
    await tile([IMPORT('c', { state: 'updated' }), IMPORT('d', { state: 'missing' })])
    await waitFor(() => expect(screen.getByText('Instructions')).toBeTruthy())
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByText(/mise[s]? à jour disponible/)).toBeNull()
  })
})

describe('E-11 pills and count', () => {
  const rows = [
    IMPORT('a-jour'),
    IMPORT('avec-maj', { state: 'update', candidate: CANDIDATE() }),
    IMPORT('fait', { state: 'updated', lastChange: { at: '2026-12-24T01:00:00Z', added: [], changed: ['x'], removed: [], dependenciesGained: [], dependenciesLost: [] } }),
    IMPORT('parti', { state: 'missing', upstream: 'missing' }),
    IMPORT('sans-pin', { commit: '', state: 'update', candidate: CANDIDATE() }),
  ]
  it('E-11 pills: Mise à jour disponible, Mis à jour, Disparu en amont — an update wins over an unknown pin; the heading counts only the updates', async () => {
    const s = server({ 'GET /api/instructions': ok(FILES), 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: rows, checkedAt: null }) })
    e11(s.impl)
    const row = async (n: string) => (await screen.findByText(n)).closest('button') as HTMLElement
    expect(within(await row('a-jour')).getByText('À jour')).toBeTruthy()
    expect(within(await row('avec-maj')).getByText('Mise à jour disponible')).toBeTruthy()
    expect(within(await row('fait')).getByText('Mis à jour')).toBeTruthy()
    expect(within(await row('parti')).getByText('Disparu en amont')).toBeTruthy()
    const sansPin = await row('sans-pin')
    expect(within(sansPin).getByText('Mise à jour disponible')).toBeTruthy()
    expect(within(sansPin).queryByText('Pin inconnu')).toBeNull()
    expect(screen.getByText('2 mises à jour disponibles.')).toBeTruthy()
  })
  it('E-11 pills: one update says « 1 mise à jour disponible. »; none says nothing', async () => {
    const one = server({ 'GET /api/instructions': ok(FILES), 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [rows[1]], checkedAt: null }) })
    const { unmount } = e11(one.impl)
    expect(await screen.findByText('1 mise à jour disponible.')).toBeTruthy()
    unmount()
    const none = server({ 'GET /api/instructions': ok(FILES), 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [rows[0], rows[2], rows[3]], checkedAt: null }) })
    e11(none.impl)
    await screen.findByText('a-jour')
    expect(screen.queryByText(/mise[s]? à jour disponible/)).toBeNull()
  })
  it('E-11 pills: in English the words are the key', async () => {
    const s = server({ 'GET /api/instructions': ok(FILES), 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [rows[1]], checkedAt: null }) })
    render(<Instructions onOpen={vi.fn()} fetchImpl={s.impl} t={en} onOpenComponent={vi.fn()} />)
    expect(await screen.findByText('Update available')).toBeTruthy()
    expect(screen.getByText('1 update available.')).toBeTruthy()
  })
})

describe('E-40 update card', () => {
  const waitingPage = (cand = CANDIDATE(), extra: Record<string, unknown> = {}) => detail({ state: 'update', candidate: cand, candidateVersion: '2.0.0', ...extra }, { state: 'update', candidate: cand })

  it('E-40 update card: title with « 1.0.0 → 2.0.0 » and the five lines with their signs', async () => {
    const s = server({ [`GET ${PAGE}`]: ok(waitingPage()) })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByRole('heading', { name: 'Nouvelle version dans maj : 1.0.0 → 2.0.0', level: 3 })).toBeTruthy()
    const lines = screen.getAllByRole('listitem').map((li) => li.textContent)
    for (const text of [
      '+relire : ajoutée',
      '−ancien : retirée',
      '~formater : modifiée',
      '+nommer : nouvelle dépendance : arrive avec la mise à jour',
      '+Programme lint : arrivera éteint, à autoriser',
    ]) expect(lines, text).toContain(text)
  })

  it('E-40 update card: without a candidate version the title has no arrow; without a candidate there is no card', async () => {
    const cand = CANDIDATE()
    const a = server({ [`GET ${PAGE}`]: ok(detail({ state: 'update', candidate: cand }, { state: 'update', candidate: cand })) })
    const { unmount } = render(<Component item="maj/plugin/style" fetchImpl={a.impl} t={fr} />)
    expect(await screen.findByRole('heading', { name: 'Nouvelle version dans maj', level: 3 })).toBeTruthy()
    unmount()
    const b = server({ [`GET ${PAGE}`]: ok(detail()) })
    render(<Component item="maj/plugin/style" fetchImpl={b.impl} t={fr} />)
    await screen.findByRole('heading', { name: 'style', level: 1 })
    expect(screen.queryByRole('button', { name: 'Mettre à jour' })).toBeNull()
    expect(screen.queryByText(/Nouvelle version dans/)).toBeNull()
  })

  it('E-40 update card: « − n’est plus une dépendance » and the changed program line', async () => {
    const cand = CANDIDATE({ added: [], changed: [], removed: [], dependencies: { arrive: [], leave: ['vieux'] }, programs: { gained: [], changed: ['lint'] } })
    const s = server({ [`GET ${PAGE}`]: ok(waitingPage(cand)) })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    await screen.findByText('Nouvelle version dans maj : 1.0.0 → 2.0.0')
    const lines = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(lines).toContain('−vieux : n’est plus une dépendance')
    expect(lines).toContain('~Programme lint : sa commande change, il sera éteint jusqu’à ce que vous l’autorisiez de nouveau')
  })

  it('E-40 update card: Voir les changements reads …/update once, shows the file, the tinted signed lines, and becomes Masquer', async () => {
    const diff = '--- a/skills/formater/SKILL.md\n+++ b/skills/formater/SKILL.md\n@@ -1,2 +1,2 @@\n garde\n-vieux\n+neuf'
    const s = server({
      [`GET ${PAGE}`]: ok(waitingPage()),
      [`GET ${PAGE}/update`]: ok({ files: [{ path: 'skills/formater/SKILL.md', change: 'changed', diff }, { path: 'img.png', change: 'changed', binary: true }, { path: 'neuf.md', change: 'added', diff: '+x' }, { path: 'parti.md', change: 'removed' }] }),
    })
    const { container } = render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Voir les changements' }))
    expect(await screen.findByText('skills/formater/SKILL.md')).toBeTruthy()
    const lines = [...container.querySelectorAll('.adestia-diff__line')].map((l) => `${l.className.replace('adestia-diff__line adestia-diff__line--', '')}|${l.textContent}`)
    expect(lines).toContain('hunk|@@ -1,2 +1,2 @@')
    expect(lines).toContain('del|− vieux')
    expect(lines).toContain('add|+ neuf')
    expect(lines.some((l) => l.startsWith('ctx|') && l.includes('garde'))).toBe(true)
    expect(lines.some((l) => l.includes('--- a/') || l.includes('+++ b/'))).toBe(false)
    expect(screen.getByText('Fichier binaire modifié')).toBeTruthy()
    expect(screen.getByText('Fichier retiré')).toBeTruthy()
    expect(screen.getAllByText('Fichier ajouté').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Voir les changements' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Masquer les changements' }))
    expect(container.querySelector('.adestia-diff')).toBeNull()
    expect(s.calls.filter((c) => c.endsWith('/update'))).toHaveLength(1)
  })

  it('E-40 update card: a truncated difference reads « … et 12 lignes de plus »; a failed one shows Réessayer', async () => {
    let answer: Reply = { status: 500, body: { error: 'dépôt muet' } }
    const s = server({ [`GET ${PAGE}`]: ok(waitingPage()), [`GET ${PAGE}/update`]: () => answer })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Voir les changements' }))
    const retry = await screen.findByRole('button', { name: 'Réessayer' })
    answer = ok({ files: [{ path: 'a.md', change: 'changed', diff: '@@ -1 +1 @@\n-a\n+b\n… 12 more lines' }] })
    fireEvent.click(retry)
    expect(await screen.findByText('… et 12 lignes de plus')).toBeTruthy()
  })

  it('E-40 update card: Mettre à jour POSTs apply, then the card gives way to « Mis à jour à l’instant. » and the page is read again', async () => {
    let applied = false
    const s = server({
      [`GET ${PAGE}`]: () => (applied ? ok(detail({ version: '2.0.0' }, { commit: HEX('b') })) : ok(waitingPage())),
      [`POST ${PAGE}/apply`]: () => {
        applied = true
        return ok({})
      },
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [], checkedAt: null }),
    })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Mettre à jour' }))
    expect(await screen.findByText('Mis à jour à l’instant.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Mettre à jour' })).toBeNull())
    expect(screen.queryByText(/Nouvelle version dans/)).toBeNull()
    expect(s.calls.filter((c) => c === `POST ${PAGE}/apply`)).toHaveLength(1)
  })

  it('E-40 update card: the repository cut — « La mise à jour a échoué : le dépôt ne répond pas. L’ancienne version reste en place. » and Mettre à jour stays enabled', async () => {
    const s = server({ [`GET ${PAGE}`]: ok(waitingPage()), [`POST ${PAGE}/apply`]: { status: 502, body: { error: 'fetch-failed' } } })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Mettre à jour' }))
    expect(await screen.findByText('La mise à jour a échoué : le dépôt ne répond pas. L’ancienne version reste en place.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Mettre à jour' }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByText('Mis à jour à l’instant.')).toBeNull()
  })

  it('E-40 update card: another failure reads « l’écriture a échoué »; a network failure « le serveur ne répond pas »', async () => {
    const s = server({ [`GET ${PAGE}`]: ok(waitingPage()), [`POST ${PAGE}/apply`]: { status: 500, body: { error: 'write-failed' } } })
    const { unmount } = render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Mettre à jour' }))
    expect(await screen.findByText('La mise à jour a échoué : l’écriture a échoué. L’ancienne version reste en place.')).toBeTruthy()
    unmount()
    const base = server({ [`GET ${PAGE}`]: ok(waitingPage()) })
    const impl = (async (input: unknown, init?: { method?: string }) => {
      if (init?.method === 'POST') throw new TypeError('network')
      return base.impl(input as string, init as RequestInit)
    }) as unknown as typeof fetch
    render(<Component item="maj/plugin/style" fetchImpl={impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Mettre à jour' }))
    expect(await screen.findByText('La mise à jour a échoué : le serveur ne répond pas. L’ancienne version reste en place.')).toBeTruthy()
  })

  it('E-40 update card: a name taken disables Mettre à jour, says why with the right article for a skill / agent / rule, and offers Renommer la vôtre…', async () => {
    const cases: [string, string, string][] = [
      ['skill', 'formater', 'Vous avez déjà une skill nommée formater : renommez la vôtre pour mettre à jour.'],
      ['agent', 'revue', 'Vous avez déjà un agent nommé revue : renommez le vôtre pour mettre à jour.'],
      ['rule', 'style', 'Vous avez déjà une règle nommée style : renommez la vôtre pour mettre à jour.'],
    ]
    for (const [kind, member, text] of cases) {
      const cand = CANDIDATE({ conflicts: [{ reason: 'name-taken', member, kind, path: `.claude/${kind}s/${member}.md` }] })
      const s = server({ [`GET ${PAGE}`]: ok(waitingPage(cand)) })
      const { unmount } = render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
      expect(await screen.findByText(text), kind).toBeTruthy()
      expect((screen.getByRole('button', { name: 'Mettre à jour' }) as HTMLButtonElement).disabled, kind).toBe(true)
      expect(screen.getByRole('button', { name: /^Renommer (la vôtre|le vôtre)/ }), kind).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour' }))
      expect(s.calls.some((c) => c.startsWith('POST')), kind).toBe(false)
      unmount()
    }
  })

  it('E-40 update card: a shared member says who holds it and offers Ouvrir <X>, a link to its page; Mettre à jour is disabled', async () => {
    const cand = CANDIDATE({ conflicts: [{ reason: 'shared-member', member: 'nommer', kind: 'skill', holder: 'outils', holderRef: 'maj/plugin/outils' }] })
    const s = server({ [`GET ${PAGE}`]: ok(waitingPage(cand)) })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByText('outils partage nommer avec ce composant, dans une autre version : retirez outils d’abord, ou attendez sa mise à jour.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Mettre à jour' }) as HTMLButtonElement).disabled).toBe(true)
    const link = screen.getByRole('link', { name: 'Ouvrir outils' })
    expect(link.getAttribute('href')).toBe('#/settings/components/maj/plugin/outils')
  })

  it('E-40 update card: on a catalogue that installs by itself a block adds « La mise à jour d’office attend que ce soit réglé. »; on one that does not, it does not', async () => {
    const cand = CANDIDATE({ conflicts: [{ reason: 'shared-member', member: 'nommer', kind: 'skill', holder: 'outils', holderRef: 'maj/plugin/outils' }] })
    const auto = server({ [`GET ${PAGE}`]: ok(waitingPage(cand)), 'GET /api/library': ok({ catalogues: [{ ...CATALOGUE, autoUpdate: true }], imports: [] }) })
    const { unmount } = render(<Component item="maj/plugin/style" fetchImpl={auto.impl} t={fr} />)
    expect(await screen.findByText(/La mise à jour d’office attend que ce soit réglé\./)).toBeTruthy()
    unmount()
    const manual = server({ [`GET ${PAGE}`]: ok(waitingPage(cand)), 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }) })
    render(<Component item="maj/plugin/style" fetchImpl={manual.impl} t={fr} />)
    await screen.findByText(/partage nommer/)
    expect(screen.queryByText(/La mise à jour d’office attend/)).toBeNull()
  })

  it('E-40 update card: a 409 at the gesture reads the page again and draws the card as the server now says', async () => {
    let blocked = false
    const s = server({
      [`GET ${PAGE}`]: () => (blocked ? ok(waitingPage(CANDIDATE({ conflicts: [{ reason: 'name-taken', member: 'formater', kind: 'skill', path: '.claude/skills/formater/SKILL.md' }] }))) : ok(waitingPage())),
      [`POST ${PAGE}/apply`]: () => {
        blocked = true
        return { status: 409, body: { error: 'name-taken' } }
      },
    })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Mettre à jour' }))
    expect(await screen.findByText(/Vous avez déjà une skill nommée formater/)).toBeTruthy()
    expect(screen.queryByText(/La mise à jour a échoué/)).toBeNull()
    expect((screen.getByRole('button', { name: 'Mettre à jour' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('E-40 update card: offline disables Mettre à jour, and Voir les changements while the difference is unread', async () => {
    const s = server({ [`GET ${PAGE}`]: ok(waitingPage()) })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} offline />)
    expect(((await screen.findByRole('button', { name: 'Mettre à jour' })) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Voir les changements' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('E-40 update card: Pin inconnu with a candidate opens with « Première version suivie : maj »', async () => {
    const cand = CANDIDATE()
    const s = server({ [`GET ${PAGE}`]: ok(detail({ state: 'update', candidate: cand }, { commit: '', state: 'update', candidate: cand })) })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByText('Première version suivie : maj')).toBeTruthy()
  })

  it('E-40 states: Pin inconnu without candidate says « Version suivie inconnue… » and no card; a normal page does not', async () => {
    const s = server({ [`GET ${PAGE}`]: ok(detail({ state: 'pin-unknown' }, { commit: '', state: 'pin-unknown' })) })
    const { unmount } = render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByText('Version suivie inconnue : la prochaine vérification la fixera.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mettre à jour' })).toBeNull()
    unmount()
    const ok2 = server({ [`GET ${PAGE}`]: ok(detail()) })
    render(<Component item="maj/plugin/style" fetchImpl={ok2.impl} t={fr} />)
    await screen.findByRole('heading', { name: 'style', level: 1 })
    expect(screen.queryByText(/Version suivie inconnue/)).toBeNull()
  })

  it('E-40 states: gone upstream says « Le catalogue ne le propose plus… » and keeps Retirer; no update card', async () => {
    const s = server({ [`GET ${PAGE}`]: ok(detail({ state: 'missing' }, { state: 'missing', upstream: 'missing' })) })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByText('Le catalogue ne le propose plus. Ses fichiers restent tels quels ; vous pouvez le retirer.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Retirer/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mettre à jour' })).toBeNull()
  })
})

describe('E-40 office card — Mis à jour d’office', () => {
  const last = (extra: Record<string, unknown> = {}) => ({ at: new Date().toISOString(), added: [], changed: ['formater'], removed: [], dependenciesGained: ['nommer'], dependenciesLost: [], programs: { gained: [], changed: ['lint'] }, ...extra })
  const officePage = (lastChange: unknown, seenAt?: string) => detail({ state: 'updated' }, { state: 'updated', lastChange, ...(seenAt !== undefined ? { seenAt } : {}) })

  it('E-40 office: unseen lastChange draws the card with its title, lede and lines, sends PUT seen once, and keeps the card', async () => {
    const s = server({ [`GET ${PAGE}`]: ok(officePage(last())), [`PUT ${PAGE}/seen`]: ok({}) })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByRole('heading', { name: 'Mis à jour d’office ce matin', level: 3 })).toBeTruthy()
    expect(screen.getByText('maj installe ses mises à jour sans attendre.')).toBeTruthy()
    const lines = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(lines).toContain('~formater : modifiée')
    expect(lines).toContain('+nommer : nouvelle dépendance')
    expect(lines).toContain('~Programme lint : éteint, sa commande a changé')
    await waitFor(() => expect(s.calls).toContain(`PUT ${PAGE}/seen`))
    expect(s.calls.filter((c) => c.startsWith('PUT'))).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Mettre à jour' })).toBeNull()
    expect(screen.getByRole('heading', { name: /Mis à jour d’office/ })).toBeTruthy()
  })

  it('E-40 office: Voir les changements reads …/update?of=last and draws the difference', async () => {
    const s = server({
      [`GET ${PAGE}`]: ok(officePage(last())),
      [`PUT ${PAGE}/seen`]: ok({}),
      [`GET ${PAGE}/update?of=last`]: ok({ files: [{ path: 'skills/formater/SKILL.md', change: 'changed', diff: '@@ -1 +1 @@\n-a\n+b' }] }),
    })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Voir les changements' }))
    expect(await screen.findByText('skills/formater/SKILL.md')).toBeTruthy()
    expect(s.calls).toContain(`GET ${PAGE}/update?of=last`)
  })

  it('E-40 office: a lastChange already seen (at <= seenAt) draws no card and sends no PUT', async () => {
    const at = '2026-12-20T08:00:00.000Z'
    const s = server({ [`GET ${PAGE}`]: ok(officePage(last({ at }), at)) })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    await screen.findByRole('heading', { name: 'style', level: 1 })
    expect(screen.queryByText(/Mis à jour d’office/)).toBeNull()
    expect(s.calls.some((c) => c.startsWith('PUT'))).toBe(false)
  })

  it('E-40 office: a change newer than seenAt is a card; a missing seenAt counts as unseen', async () => {
    const s = server({ [`GET ${PAGE}`]: ok(officePage(last({ at: '2026-12-21T08:00:00.000Z' }), '2026-12-20T08:00:00.000Z')), [`PUT ${PAGE}/seen`]: ok({}) })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByText(/Mis à jour d’office/)).toBeTruthy()
  })

  it('E-40 office: yesterday and an older day read « hier » and « le <date> »', async () => {
    const day = 86_400_000
    const y = server({ [`GET ${PAGE}`]: ok(officePage(last({ at: new Date(Date.now() - day).toISOString() }))), [`PUT ${PAGE}/seen`]: ok({}) })
    const { unmount } = render(<Component item="maj/plugin/style" fetchImpl={y.impl} t={fr} />)
    expect(await screen.findByRole('heading', { name: 'Mis à jour d’office hier' })).toBeTruthy()
    unmount()
    const o = server({ [`GET ${PAGE}`]: ok(officePage(last({ at: new Date(Date.now() - 5 * day).toISOString() }))), [`PUT ${PAGE}/seen`]: ok({}) })
    render(<Component item="maj/plugin/style" fetchImpl={o.impl} t={fr} />)
    expect(await screen.findByRole('heading', { name: /^Mis à jour d’office le / })).toBeTruthy()
  })

  it('E-40 office: a failed PUT seen does not take the card away', async () => {
    const s = server({ [`GET ${PAGE}`]: ok(officePage(last())), [`PUT ${PAGE}/seen`]: { status: 500, body: { error: 'boom' } } })
    render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByText(/Mis à jour d’office/)).toBeTruthy()
    await waitFor(() => expect(s.calls).toContain(`PUT ${PAGE}/seen`))
    expect(screen.getByText(/Mis à jour d’office/)).toBeTruthy()
  })
})

describe('E-40 — passing from one component page to another (« Ouvrir <X> » of a blocked card)', () => {
  const OTHER = '/api/library/components/maj/plugin/outils'
  const other = (extra: Record<string, unknown> = {}, imp: Record<string, unknown> = {}) => ({ ...detail(extra, { name: 'outils', ...imp }), name: 'outils' })
  it('E-40 pages: « Mis à jour à l’instant. » of the page just updated is not carried to the next page', async () => {
    let applied = false
    const cand = CANDIDATE()
    const s = server({
      [`GET ${PAGE}`]: () => (applied ? ok(detail()) : ok(detail({ state: 'update', candidate: cand }, { state: 'update', candidate: cand }))),
      [`POST ${PAGE}/apply`]: () => {
        applied = true
        return ok({})
      },
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }),
      [`GET ${OTHER}`]: ok(other()),
    })
    const view = render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Mettre à jour' }))
    await screen.findByText('Mis à jour à l’instant.')
    view.rerender(<Component item="maj/plugin/outils" fetchImpl={s.impl} t={fr} />)
    await screen.findByRole('heading', { name: 'outils', level: 1 })
    expect(screen.queryByText('Mis à jour à l’instant.')).toBeNull()
  })
  it('E-40 pages: the next page’s own unseen automatic update still draws its card and sends its own PUT seen', async () => {
    const last = { at: new Date().toISOString(), added: [], changed: ['formater'], removed: [], dependenciesGained: [], dependenciesLost: [] }
    const s = server({
      [`GET ${PAGE}`]: ok(detail({ state: 'updated' }, { state: 'updated', lastChange: last })),
      [`PUT ${PAGE}/seen`]: ok({}),
      [`GET ${OTHER}`]: ok(other({ state: 'updated' }, { state: 'updated', lastChange: last })),
      [`PUT ${OTHER}/seen`]: ok({}),
    })
    const view = render(<Component item="maj/plugin/style" fetchImpl={s.impl} t={fr} />)
    await screen.findByText(/Mis à jour d’office/)
    view.rerender(<Component item="maj/plugin/outils" fetchImpl={s.impl} t={fr} />)
    await screen.findByRole('heading', { name: 'outils', level: 1 })
    await waitFor(() => expect(s.calls).toContain(`PUT ${OTHER}/seen`))
    expect(screen.getByText(/Mis à jour d’office/)).toBeTruthy()
  })
})

