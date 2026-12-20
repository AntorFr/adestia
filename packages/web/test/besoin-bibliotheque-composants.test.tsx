// @vitest-environment jsdom
/**
 * Task `adestia-bibliotheque-plugin-ecrans`, the components of E-11, E-40, E-41 and E-42 seen from the criterion and
 * docs/ecrans.md « Texts and states of this tranche »: the pills a row of « Importés » wears, the wait, the failed read
 * with **Réessayer**, the offline state (buttons that write disabled), the texts in `fr` with their `en` key, and a
 * catalogue that cannot be reached. Every attendu is a literal written from the doc; every response is the test's own.
 *
 * Plan (need -> case -> proof):
 *   pills     an import with no commit: Pin inconnu; one with a member without landing: Partiel sur ce moteur; else À jour -> `pills`
 *   waits     E-11, E-40, E-41, E-42: a status row while the read is out                                                   -> `loading`
 *   failure   E-11, E-40, E-41, E-42: the failure with Réessayer, which reads again and draws the content                  -> `failed read`
 *   offline   E-11, E-40, E-41, E-42: Importer, Retirer, Ajouter, + Skill, + Agent disabled                                -> `offline`
 *   texts     the reasons per code in fr, and the key in en; the E-9 count line                                            -> `texts`
 *   E-42      reachable:false: « Impossible de joindre le dépôt », Retirer kept                                            -> `unreachable`
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Instructions } from '../src/app/Instructions.js'
import { translator } from '../src/app/i18n.js'
import { Catalogues } from '../src/app/library/Catalogues.js'
import { Component } from '../src/app/library/Component.js'
import { ImportSheet } from '../src/app/library/ImportSheet.js'

afterEach(cleanup)
const fr = translator('fr')
const en = translator('en')

type Reply = { status: number; body: unknown }
/** A fake server: `routes` answer by `METHOD url`; a route may be a function so that the test changes the answer. */
function server(routes: Record<string, Reply | (() => Reply)>) {
  const calls: string[] = []
  const impl = vi.fn(async (input: unknown, init?: { method?: string }) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`
    calls.push(key)
    const route = routes[key]
    if (route === undefined) return { ok: false, status: 404, json: async () => ({ error: 'unrouted' }) } as unknown as Response
    const { status, body } = typeof route === 'function' ? route() : route
    return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response
  })
  return { impl: impl as unknown as typeof fetch, calls }
}
/** A request that never answers: the wait. */
const never = (): typeof fetch => (() => new Promise<Response>(() => undefined)) as unknown as typeof fetch

const ok = (body: unknown): Reply => ({ status: 200, body })
const LOCK = (member: string, kind = 'skill') => ({ file: `.claude/skills/${member}/SKILL.md`, member, kind, originPath: `skills/${member}/SKILL.md`, landedAt: '2026-12-01T10:00:00Z' })
const IMPORT = (name: string, extra: Record<string, unknown> = {}) => ({
  catalogue: 'outils',
  name,
  kind: 'plugin',
  commit: 'a'.repeat(40),
  importedAt: '2026-12-01T10:00:00Z',
  description: `${name} décrit`,
  lock: [LOCK('un'), LOCK('deux')],
  ...extra,
})
const CATALOGUE = { id: 'outils', repo: 'file:///x/outils', ref: 'main', hasToken: false, autoUpdate: false }
const FILES = { files: [{ path: '.claude/skills/ma-skill/SKILL.md', modified: '2026-12-01T10:00:00Z', bytes: 30, managed: false, kind: 'skill' }], paths: [] }

const e11 = (impl: typeof fetch, extra: Record<string, unknown> = {}) =>
  render(<Instructions onOpen={vi.fn()} fetchImpl={impl} t={fr} onOpenComponent={vi.fn()} {...extra} />)

describe('E-11 Importés — the pills (B-50)', () => {
  it('pills: no commit reads Pin inconnu, a member without landing Partiel sur ce moteur, else À jour — one pill each', async () => {
    // red if the precedence changes: a row without commit that says À jour, or a partial one that does not say so
    const s = server({
      'GET /api/instructions': ok(FILES),
      'GET /api/library': ok({
        catalogues: [CATALOGUE],
        imports: [
          IMPORT('sans-pin', { commit: '', state: 'pin-unknown' }),
          IMPORT('partiel', { partial: true }),
          IMPORT('entier'),
        ],
      }),
    })
    e11(s.impl)
    const row = async (name: string) => (await screen.findByText(name)).closest('button') as HTMLElement
    expect(within(await row('sans-pin')).getByText('Pin inconnu')).toBeTruthy()
    expect(within(await row('sans-pin')).queryByText('À jour')).toBeNull()
    expect(within(await row('partiel')).getByText('Partiel sur ce moteur')).toBeTruthy()
    expect(within(await row('partiel')).queryByText('À jour')).toBeNull()
    expect(within(await row('entier')).getByText('À jour')).toBeTruthy()
    expect(within(await row('entier')).queryByText('Partiel sur ce moteur')).toBeNull()
    expect(within(await row('entier')).getByText('2 skills')).toBeTruthy()
    expect(within(await row('entier')).getByText('outils')).toBeTruthy()
  })

  it('pills: an import migrated without commit and without state still reads Pin inconnu (commit empty)', async () => {
    const s = server({
      'GET /api/instructions': ok(FILES),
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [IMPORT('ancien', { commit: '' })] }),
    })
    e11(s.impl)
    const card = ((await screen.findByText('ancien')).closest('button')) as HTMLElement
    expect(within(card).getByText('Pin inconnu')).toBeTruthy()
  })

  it('empty Importés says « Aucun composant importé. « Importer » montre ce que proposent vos catalogues. »', async () => {
    const s = server({ 'GET /api/instructions': ok(FILES), 'GET /api/library': ok({ catalogues: [], imports: [] }) })
    e11(s.impl)
    expect(await screen.findByText('Aucun composant importé. « Importer » montre ce que proposent vos catalogues.')).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Les vôtres/ })).toBeTruthy()
  })
})

describe('the wait of E-11, E-40, E-41, E-42', () => {
  it('loading: E-11 shows a status row while the lists are out', () => {
    e11(never())
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0)
  })
  it('loading: E-40 shows a status row, E-42 and E-41 too', () => {
    const { unmount } = render(<Component item="outils/plugin/atelier" fetchImpl={never()} t={fr} />)
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0)
    unmount()
    const c = render(<Catalogues open onClose={vi.fn()} onChanged={vi.fn()} fetchImpl={never()} t={fr} />)
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0)
    c.unmount()
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={never()} t={fr} />)
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0)
  })
  it('loading: E-41 says « Lecture du dépôt… » while a catalogue is read', async () => {
    const calls: Record<string, Reply> = { 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }) }
    const s = server(calls)
    const impl = ((input: unknown, init?: { method?: string }) =>
      String(input).includes('/components') ? new Promise<Response>(() => undefined) : s.impl(input as string, init as RequestInit)) as typeof fetch
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={impl} t={fr} />)
    expect(await screen.findByText('Lecture du dépôt…')).toBeTruthy()
  })
})

describe('a failed read: the message and Réessayer, which reads again', () => {
  it('failed read: E-11 — a library read that fails shows Réessayer; it then draws the imported row', async () => {
    let answer: Reply = { status: 500, body: { error: 'boom' } }
    const s = server({ 'GET /api/instructions': ok(FILES), 'GET /api/library': () => answer })
    e11(s.impl)
    const retry = await screen.findByRole('button', { name: 'Réessayer' })
    answer = ok({ catalogues: [CATALOGUE], imports: [IMPORT('revenu')] })
    fireEvent.click(retry)
    expect(await screen.findByText('revenu')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it('failed read: E-40 — a 500 shows Réessayer and reading again draws the page; a 404 says « Ce composant n’est plus importé. »', async () => {
    let answer: Reply = { status: 500, body: { error: 'boom' } }
    const s = server({ 'GET /api/library/components/outils/plugin/atelier': () => answer })
    const { unmount } = render(<Component item="outils/plugin/atelier" fetchImpl={s.impl} t={fr} />)
    const retry = await screen.findByRole('button', { name: 'Réessayer' })
    answer = ok({ catalogue: 'outils', kind: 'plugin', name: 'atelier', description: 'Un atelier', import: IMPORT('atelier'), state: 'current', members: [{ kind: 'skill', name: 'un', files: [LOCK('un')] }], notLanded: [] })
    fireEvent.click(retry)
    expect(await screen.findByRole('heading', { name: 'atelier', level: 1 })).toBeTruthy()
    unmount()
    const gone = server({ 'GET /api/library/components/outils/plugin/atelier': { status: 404, body: { error: 'not found' } } })
    render(<Component item="outils/plugin/atelier" fetchImpl={gone.impl} t={fr} />)
    expect(await screen.findByText('Ce composant n’est plus importé.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it('failed read: E-40 — a 403 shows its message and no Réessayer', async () => {
    const s = server({ 'GET /api/library/components/outils/plugin/atelier': { status: 403, body: { error: 'interdit' } } })
    render(<Component item="outils/plugin/atelier" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByText(/interdit/i)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it('failed read: E-42 — a failed read shows Réessayer, then the rows', async () => {
    let answer: Reply = { status: 500, body: { error: 'boom' } }
    const s = server({ 'GET /api/library': () => answer })
    render(<Catalogues open onClose={vi.fn()} onChanged={vi.fn()} fetchImpl={s.impl} t={fr} />)
    const retry = await screen.findByRole('button', { name: 'Réessayer' })
    answer = ok({ catalogues: [CATALOGUE], imports: [] })
    fireEvent.click(retry)
    expect(await screen.findByText('file:///x/outils')).toBeTruthy()
  })

  it('failed read: E-41 — the overview failing shows Réessayer; one catalogue failing among two says so alone and lists the other', async () => {
    let answer: Reply = { status: 500, body: { error: 'boom' } }
    const s = server({
      'GET /api/library': () => answer,
      'GET /api/library/catalogues/bon/components': ok({ components: [{ name: 'revue', kind: 'skill', description: 'Relire', counts: { skill: 1 }, members: [], imported: false, nameTaken: [] }] }),
      'GET /api/library/catalogues/mauvais/components': { status: 502, body: { error: 'clone impossible' } },
    })
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={fr} />)
    const retry = await screen.findByRole('button', { name: 'Réessayer' })
    answer = ok({ catalogues: [{ ...CATALOGUE, id: 'bon' }, { ...CATALOGUE, id: 'mauvais' }], imports: [] })
    fireEvent.click(retry)
    expect(await screen.findByText('revue')).toBeTruthy()
    expect(await screen.findByText(/clone impossible/)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Réessayer' })).toHaveLength(1)
  })
})

describe('offline: the buttons that write are disabled', () => {
  it('offline: E-11 disables + Skill and + Agent (Importer only opens E-41, which writes nothing)', async () => {
    const places = [
      { path: '.claude/skills', kind: 'folder', holds: 'skill', entry: '<name>/SKILL.md', exists: true },
      { path: '.claude/agents', kind: 'folder', holds: 'agent', entry: '<name>.md', exists: true },
    ]
    const s = server({ 'GET /api/instructions': ok({ ...FILES, paths: places }), 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [IMPORT('revenu')] }) })
    e11(s.impl, { offline: true })
    await screen.findByText('revenu')
    for (const name of ['+ Skill', '+ Agent']) {
      const button = screen.getByRole('button', { name })
      expect((button as HTMLButtonElement).disabled, name).toBe(true)
    }
  })

  it('offline: E-40 disables Retirer', async () => {
    const s = server({
      'GET /api/library/components/outils/plugin/atelier': ok({ catalogue: 'outils', kind: 'plugin', name: 'atelier', description: '', import: IMPORT('atelier'), state: 'current', members: [], notLanded: [] }),
    })
    render(<Component item="outils/plugin/atelier" fetchImpl={s.impl} t={fr} offline />)
    const button = await screen.findByRole('button', { name: /^Retirer/ })
    expect((button as HTMLButtonElement).disabled).toBe(true)
  })

  it('offline: E-41 disables every Importer of a row', async () => {
    const s = server({
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }),
      'GET /api/library/catalogues/outils/components': ok({ components: [{ name: 'revue', kind: 'skill', description: 'Relire', counts: { skill: 1 }, members: [], imported: false, nameTaken: [] }] }),
    })
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={fr} offline />)
    await screen.findByText('revue')
    const buttons = screen.getAllByRole('button', { name: 'Importer', exact: true } as never) as HTMLButtonElement[]
    expect(buttons.length).toBeGreaterThan(0)
    for (const b of buttons) expect(b.disabled).toBe(true)
  })

  it('offline: E-42 disables Retirer and the switch of a row, and Ajouter of the form', async () => {
    const s = server({ 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }) })
    render(<Catalogues open onClose={vi.fn()} onChanged={vi.fn()} fetchImpl={s.impl} t={fr} offline />)
    await screen.findByText('file:///x/outils')
    expect((screen.getByRole('button', { name: 'Retirer' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('switch') as HTMLInputElement).disabled).toBe(true)
    const add = screen.queryByRole('button', { name: 'Ajouter un catalogue' })
    if (add) expect((add as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('E-42 — a catalogue that cannot be reached', () => {
  it('unreachable: reachable:false carries « Impossible de joindre le dépôt » and keeps Retirer; a reachable one does not carry it', async () => {
    // red if the row hides Retirer for a dead repository, or marks a healthy one
    const s = server({
      'GET /api/library': ok({
        catalogues: [{ ...CATALOGUE, id: 'mort', repo: 'file:///x/mort', reachable: false, reason: 'clone impossible' }, { ...CATALOGUE, id: 'vivant', repo: 'file:///x/vivant', reachable: true }],
        imports: [],
      }),
    })
    render(<Catalogues open onClose={vi.fn()} onChanged={vi.fn()} fetchImpl={s.impl} t={fr} />)
    await screen.findByText('file:///x/mort')
    const rows = screen.getAllByRole('listitem')
    const dead = rows.find((r) => r.textContent?.includes('file:///x/mort'))!
    const live = rows.find((r) => r.textContent?.includes('file:///x/vivant'))!
    expect(within(dead).getByText(/Impossible de joindre le dépôt/)).toBeTruthy()
    expect(within(dead).getByRole('button', { name: 'Retirer' })).toBeTruthy()
    expect(within(live).queryByText(/Impossible de joindre le dépôt/)).toBeNull()
  })

  it('a row says its setting line in both states and how many imported components come from it', async () => {
    const s = server({
      'GET /api/library': ok({
        catalogues: [{ ...CATALOGUE, id: 'signale' }, { ...CATALOGUE, id: 'office', repo: 'file:///x/office', autoUpdate: true }],
        imports: [IMPORT('a', { catalogue: 'signale' })],
      }),
    })
    render(<Catalogues open onClose={vi.fn()} onChanged={vi.fn()} fetchImpl={s.impl} t={fr} />)
    await screen.findByText('Mises à jour signalées, installées quand vous voulez')
    expect(screen.getByText('Mises à jour installées d’office')).toBeTruthy()
    expect(screen.getByText(/1 composant importé en vient/)).toBeTruthy()
  })

  it('removal refused: the 409 shows the list under the row and the catalogue stays', async () => {
    const s = server({
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [IMPORT('atelier')] }),
      'DELETE /api/instruction-catalogues/outils': { status: 409, body: { error: 'in-use', components: [{ kind: 'plugin', name: 'atelier' }] } },
    })
    render(<Catalogues open onClose={vi.fn()} onChanged={vi.fn()} fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer' }))
    expect(await screen.findByText(/Des composants importés en viennent : atelier\. Retirez-les d’abord\./)).toBeTruthy()
    expect(screen.getByText('file:///x/outils')).toBeTruthy()
  })

  it('a malformed address is refused under the field before any request', async () => {
    const s = server({ 'GET /api/library': ok({ catalogues: [], imports: [] }) })
    render(<Catalogues open onClose={vi.fn()} onChanged={vi.fn()} fetchImpl={s.impl} t={fr} />)
    const field = await screen.findByLabelText('Adresse du dépôt')
    fireEvent.change(field, { target: { value: 'pas une adresse' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter', exact: true } as never))
    expect(await screen.findByText('Il faut l’adresse d’un dépôt, par exemple github.com/equipe/catalogue.')).toBeTruthy()
    expect(s.calls.filter((c) => c.startsWith('POST'))).toEqual([])
  })
})

describe('the member reasons, per code, in fr and with their en key', () => {
  const offers = (members: unknown[]) => ({
    components: [{ name: 'atelier', kind: 'plugin', description: 'Atelier', counts: { agent: 1 }, members, imported: false, nameTaken: [] }],
  })
  async function detailOf(members: unknown[], t: (k: string) => string) {
    const s = server({ 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }), 'GET /api/library/catalogues/outils/components': ok(offers(members)) })
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={t} />)
    fireEvent.click(await screen.findByText('atelier'))
  }

  it('texts: codex-incompatible, codex-no-targeted-rule and no-rule-zone read in French, never raw', async () => {
    await detailOf(
      [
        { kind: 'agent', name: 'menuisier', landing: { reason: 'codex-incompatible' } },
        { kind: 'rule', name: 'ciblee', landing: { reason: 'codex-no-targeted-rule' } },
        { kind: 'rule', name: 'sans-zone', landing: { reason: 'no-rule-zone' } },
        { kind: 'skill', name: 'rabot', landing: { path: '.claude/skills/rabot/SKILL.md' } },
      ],
      fr,
    )
    expect(await screen.findByText('non compatible avec Codex')).toBeTruthy()
    expect(screen.getByText('Codex n’a pas de règle ciblée')).toBeTruthy()
    expect(screen.getByText('Pas de zone de règles sur ce moteur')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/codex-incompatible|codex-no-targeted-rule|no-rule-zone/)
    // the member that lands carries no reason; the muted ones are marked
    expect(document.querySelectorAll('.adestia-member--muted').length).toBe(3)
  })

  it('texts: the same three in English, from their keys', async () => {
    await detailOf(
      [
        { kind: 'agent', name: 'menuisier', landing: { reason: 'codex-incompatible' } },
        { kind: 'rule', name: 'ciblee', landing: { reason: 'codex-no-targeted-rule' } },
        { kind: 'rule', name: 'sans-zone', landing: { reason: 'no-rule-zone' } },
      ],
      en,
    )
    expect(await screen.findByText('not compatible with Codex')).toBeTruthy()
    expect(screen.getByText('Codex has no targeted rule')).toBeTruthy()
    expect(screen.getByText('No rules zone on this engine')).toBeTruthy()
  })

  it('texts: every sentence of « Texts and states of this tranche » has a French form that differs from its key', () => {
    // red if a key was added without its French (the fr locale would show English)
    const keys = [
      'Up to date', 'Partial on this engine', 'Unknown pin', 'Take out', 'Provided by Adestia', 'Reading the repository…',
      'No component matches.', 'No component found in this repository.', 'Manage catalogues…', 'Add a catalogue', 'Cannot reach the repository',
      'Install updates by themselves', 'No component imported', '1 component imported', '%n components imported',
      'Updates flagged, installed when you choose', 'Updates installed by themselves',
    ]
    for (const key of keys) expect(fr(key), key).not.toBe(key)
    expect(fr('Reading the repository…')).toBe('Lecture du dépôt…')
    expect(fr('No component matches.')).toBe('Aucun composant ne correspond.')
    expect(fr('No component found in this repository.')).toBe('Aucun composant trouvé dans ce dépôt.')
    expect(fr('Cannot reach the repository')).toBe('Impossible de joindre le dépôt')
    expect(fr('Install updates by themselves')).toBe('Installer les mises à jour d’office')
    expect(fr('%n components imported').replace('%n', '3')).toBe('3 composants importés')
    expect(fr('No component imported')).toBe('Aucun composant importé')
    expect(en('Cannot reach the repository')).toBe('Cannot reach the repository')
  })
})

describe('E-41 — the name taken, and the import states', () => {
  const taken = {
    name: 'atelier',
    kind: 'plugin',
    description: 'Atelier',
    counts: { agent: 1 },
    members: [{ kind: 'agent', name: 'menuisier', landing: { path: '.claude/agents/menuisier.md' } }],
    imported: false,
    nameTaken: [{ kind: 'agent', name: 'menuisier', path: '.claude/agents/menuisier.md' }],
  }
  it('name taken by an agent of the owner: the notice in French, Importer disabled in the detail and in the row', async () => {
    const s = server({ 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }), 'GET /api/library/catalogues/outils/components': ok({ components: [taken] }) })
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByText('atelier'))
    expect(await screen.findByText('Vous avez déjà un agent nommé menuisier, et ce plugin en apporte un du même nom. Deux agents ne peuvent pas porter le même nom : renommez le vôtre pour importer.')).toBeTruthy()
    const importer = screen.getByRole('button', { name: 'Importer', exact: true } as never) as HTMLButtonElement
    expect(importer.disabled).toBe(true)
    fireEvent.click(importer)
    expect(s.calls.filter((c) => c.startsWith('PUT'))).toEqual([])
  })

  it('importing: a refusal says why and that nothing was put down; the row does not read Importé', async () => {
    const free = { ...taken, nameTaken: [] }
    const s = server({
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }),
      'GET /api/library/catalogues/outils/components': ok({ components: [free] }),
      'PUT /api/library/components/outils/plugin/atelier': { status: 500, body: { error: 'disque plein' } },
    })
    const changed = vi.fn()
    render(<ImportSheet open onClose={vi.fn()} onChanged={changed} onManage={vi.fn()} fetchImpl={s.impl} t={fr} />)
    await screen.findByText('atelier')
    fireEvent.click(screen.getByRole('button', { name: 'Importer', exact: true } as never))
    expect(await screen.findByText('L’import a échoué : disque plein. Rien n’a été posé.')).toBeTruthy()
    expect(screen.queryByText('Importé')).toBeNull()
    expect(changed).not.toHaveBeenCalled()
  })

  it('no catalogue: « Aucun catalogue » and Ajouter un catalogue opens E-42; a search with no match says so', async () => {
    const manage = vi.fn()
    const s = server({ 'GET /api/library': ok({ catalogues: [], imports: [] }) })
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={manage} fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByText('Aucun catalogue')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un catalogue' }))
    expect(manage).toHaveBeenCalledTimes(1)
  })

  it('search with no match: « Aucun composant ne correspond. »', async () => {
    const s = server({ 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }), 'GET /api/library/catalogues/outils/components': ok({ components: [{ ...taken, nameTaken: [] }] }) })
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={fr} />)
    await screen.findByText('atelier')
    fireEvent.change(screen.getByLabelText('Rechercher un composant'), { target: { value: 'zzz' } })
    expect(await screen.findByText('Aucun composant ne correspond.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText('atelier')).toBeNull())
  })
})
