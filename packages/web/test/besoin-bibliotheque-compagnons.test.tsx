// @vitest-environment jsdom
/**
 * Task `adestia-bibliotheque-agent-compagnons-ecran`, the components of E-41 (the name taken and « Renommer le vôtre… », the
 * rename sheet, the member held elsewhere, the component too large) and of E-40 (« partagé avec », « Fichiers compagnons · N »),
 * from the criterion and docs/ecrans.md. Every attendu is a literal written from the fiche; every response is the test's own.
 *
 * Plan (need -> case -> proof):
 *   409 on rename        the sheet says « Ce nom est déjà pris. », keeps the field                                  -> `rename 409`
 *   empty field          « Il faut un nom. » under the field, no request                                             -> `empty name`
 *   success              « Le vôtre s'appelle maintenant mon-guide. » and Importer active                            -> `rename success`
 *   other failure        its reason under the field                                                                  -> `other failure`
 *   mentions 401/403     « Impossible de lire vos fichiers. », the field kept and usable                             -> `mentions refused`
 *   total 25             « et 5 autres »; one name: « le nomme »                                                     -> `mentions total`
 *   held elsewhere       names the holder, the link, Importer disabled, a click leads to the holder's E-40           -> `held elsewhere`
 *   too large            Importer disabled in the detail and in the row                                              -> `too large`
 *   several blocks       only the first shows: too large, then held elsewhere, then name taken                      -> `first block`
 *   offline              Renommer le vôtre… and Renommer disabled, no request                                        -> `offline`
 *   E-40                 « partagé avec <détenteur> » on a member row; « Fichiers compagnons · N » unfolds            -> `shared with`, `companions`
 *   en                   the English keys read as themselves                                                         -> `en`
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { translator } from '../src/app/i18n.js'
import { Component } from '../src/app/library/Component.js'
import { ImportSheet } from '../src/app/library/ImportSheet.js'

afterEach(cleanup)
const fr = translator('fr')
const en = translator('en')

type Reply = { status: number; body: unknown }
function server(routes: Record<string, Reply | (() => Reply)>) {
  const calls: { key: string; body?: unknown }[] = []
  const impl = vi.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`
    calls.push({ key, ...(init?.body !== undefined ? { body: JSON.parse(init.body) as unknown } : {}) })
    const route = routes[key]
    if (route === undefined) return { ok: false, status: 404, json: async () => ({ error: 'unrouted' }) } as unknown as Response
    const { status, body } = typeof route === 'function' ? route() : route
    return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response
  })
  return { impl: impl as unknown as typeof fetch, calls: () => calls.map((c) => c.key), all: calls }
}
const ok = (body: unknown): Reply => ({ status: 200, body })
const CATALOGUE = { id: 'outils', repo: 'file:///x/outils', ref: 'main', hasToken: false, autoUpdate: false }
const GUIDE = {
  name: 'guide',
  kind: 'agent',
  description: 'Guides a review',
  counts: { agent: 1 },
  members: [{ kind: 'agent', name: 'guide', landing: { path: '.claude/agents/guide.md' } }],
  imported: false,
  nameTaken: [{ kind: 'agent', name: 'guide', path: '.claude/agents/guide.md' }],
}
const MENTIONS = '/api/instructions/.claude/agents/guide.md/mentions'
const RENAME = '/api/instructions/.claude/agents/guide.md/rename'
const mention = (path: string) => ({ path, line: 3, excerpt: 'Demandez à guide de relire.' })
const ONE = { mentions: [{ path: 'CLAUDE.md', line: 3, excerpt: 'Demandez à guide de relire.' }], total: 1 }

function sheetOf(components: unknown[], routes: Record<string, Reply | (() => Reply)> = {}, props: Record<string, unknown> = {}) {
  const s = server({
    'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }),
    'GET /api/library/catalogues/outils/components': () => ok({ components }),
    ...routes,
  })
  const onClose = vi.fn()
  render(<ImportSheet open onClose={onClose} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={fr} {...props} />)
  return { s, onClose }
}
async function openDetail(name = 'guide') {
  fireEvent.click(await screen.findByText(name))
}
async function openRename() {
  await openDetail()
  fireEvent.click(await screen.findByRole('button', { name: 'Renommer le vôtre…' }))
  return screen.findByLabelText('Nouveau nom')
}
const renameButton = () => screen.getByRole('button', { name: 'Renommer', exact: true } as never) as HTMLButtonElement
const importButton = () => screen.getByRole('button', { name: 'Importer', exact: true } as never) as HTMLButtonElement

describe('E-41 — Renommer le vôtre… and the rename sheet (B-51)', () => {
  it('rename 409: « Ce nom est déjà pris. » under the field, the typed name kept, the sheet open', async () => {
    // red if a 409 name-taken is shown as a raw code, closes the sheet, or loses the typed name
    const { s } = sheetOf([GUIDE], { [`GET ${MENTIONS}`]: ok(ONE), [`POST ${RENAME}`]: { status: 409, body: { error: 'name-taken' } } })
    const field = (await openRename()) as HTMLInputElement
    fireEvent.change(field, { target: { value: 'pris' } })
    fireEvent.click(renameButton())
    expect(await screen.findByText('Ce nom est déjà pris.')).toBeTruthy()
    expect((screen.getByLabelText('Nouveau nom') as HTMLInputElement).value).toBe('pris')
    expect(s.all.find((c) => c.key === `POST ${RENAME}`)?.body).toEqual({ name: 'pris' })
    expect(importButton).toBeTruthy()
  })

  it('the sheet is titled « Renommer votre agent guide » and cites the file that names it, with its line', async () => {
    sheetOf([GUIDE], { [`GET ${MENTIONS}`]: ok(ONE) })
    await openRename()
    expect(screen.getByRole('heading', { name: 'Renommer votre agent guide' })).toBeTruthy()
    const text = (await screen.findByText(/CLAUDE\.md le nomme/)).textContent ?? ''
    expect(text).toContain('Demandez à guide de relire.')
    expect(text).toContain('Après le renommage, ce texte désignera l’agent importé.')
  })

  it('empty name: « Il faut un nom. » under the field and no rename request', async () => {
    // red if an empty field reaches the server, or the sentence is missing
    const { s } = sheetOf([GUIDE], { [`GET ${MENTIONS}`]: ok(ONE) })
    const field = (await openRename()) as HTMLInputElement
    fireEvent.change(field, { target: { value: '' } })
    fireEvent.click(renameButton())
    expect(await screen.findByText('Il faut un nom.')).toBeTruthy()
    expect(s.calls().filter((c) => c.startsWith('POST'))).toEqual([])
  })

  it('rename success: « Le vôtre s’appelle maintenant mon-guide. », the notice gone, Importer active, the import then made', async () => {
    // red if the notice stays after the rename, Importer stays inert, or the sentence does not name the new name
    const { s } = sheetOf(
      [GUIDE],
      { [`GET ${MENTIONS}`]: ok(ONE), [`POST ${RENAME}`]: ok({ name: 'mon-guide' }), 'PUT /api/library/components/outils/agent/guide': ok({}) },
    )
    const field = (await openRename()) as HTMLInputElement
    expect(importButton().disabled).toBe(true)
    fireEvent.change(field, { target: { value: 'mon-guide' } })
    fireEvent.click(renameButton())
    expect(await screen.findByText('Le vôtre s’appelle maintenant mon-guide.')).toBeTruthy()
    expect(s.all.find((c) => c.key === `POST ${RENAME}`)?.body).toEqual({ name: 'mon-guide' })
    expect(screen.queryByText(/Vous avez déjà un agent nommé guide/)).toBeNull()
    await waitFor(() => expect(importButton().disabled).toBe(false))
    fireEvent.click(importButton())
    await waitFor(() => expect(s.calls()).toContain('PUT /api/library/components/outils/agent/guide'))
  })

  it('other failure: the server’s reason under the field, the sheet kept', async () => {
    const { s } = sheetOf([GUIDE], { [`GET ${MENTIONS}`]: ok(ONE), [`POST ${RENAME}`]: { status: 500, body: { error: 'disque plein' } } })
    const field = (await openRename()) as HTMLInputElement
    fireEvent.change(field, { target: { value: 'autre' } })
    fireEvent.click(renameButton())
    expect(await screen.findByText('disque plein')).toBeTruthy()
    expect(screen.queryByText('Ce nom est déjà pris.')).toBeNull()
    expect((screen.getByLabelText('Nouveau nom') as HTMLInputElement).value).toBe('autre')
    expect(s.calls()).toContain(`POST ${RENAME}`)
  })

  it.each([401, 403])('mentions refused (%i): « Impossible de lire vos fichiers. » and the field kept, usable', async (status) => {
    // red if the refusal blanks the sheet, hides the field, or is shown as « aucun fichier ne le nomme »
    sheetOf([GUIDE], { [`GET ${MENTIONS}`]: { status, body: { error: 'interdit' } }, [`POST ${RENAME}`]: ok({ name: 'mon-guide' }) })
    const field = (await openRename()) as HTMLInputElement
    expect(await screen.findByText('Impossible de lire vos fichiers.')).toBeTruthy()
    expect(screen.queryByText('Aucun de vos autres fichiers ne le nomme.')).toBeNull()
    fireEvent.change(field, { target: { value: 'mon-guide' } })
    expect(renameButton().disabled).toBe(false)
  })

  it('mentions total 25 with 20 listed: « et 5 autres »; a single file says « le nomme », several « le nomment »', async () => {
    const twenty = Array.from({ length: 20 }, (_, i) => mention(`docs/note-${String(i + 1).padStart(2, '0')}.md`))
    sheetOf([GUIDE], { [`GET ${MENTIONS}`]: ok({ mentions: twenty, total: 25 }) })
    await openRename()
    const text = (await screen.findByText(/et 5 autres/)).textContent ?? ''
    expect(text).toContain('docs/note-01.md')
    expect(text).toContain('docs/note-20.md')
    expect(text).toContain('et 5 autres le nomment')
    expect(text).not.toContain('et 25 autres')
  })

  it('no mention: « Aucun de vos autres fichiers ne le nomme. »', async () => {
    sheetOf([GUIDE], { [`GET ${MENTIONS}`]: ok({ mentions: [], total: 0 }) })
    await openRename()
    expect(await screen.findByText('Aucun de vos autres fichiers ne le nomme.')).toBeTruthy()
  })

  it('a skill of the owner’s is renamed by its SKILL.md route, the sheet says « Renommer votre skill revue »', async () => {
    const skill = { ...GUIDE, name: 'revue', kind: 'skill', counts: { skill: 1 }, members: [{ kind: 'skill', name: 'revue', landing: { path: '.claude/skills/revue/SKILL.md' } }], nameTaken: [{ kind: 'skill', name: 'revue', path: '.claude/skills/revue' }] }
    const { s } = sheetOf([skill], {
      'GET /api/instructions/.claude/skills/revue/SKILL.md/mentions': ok({ mentions: [], total: 0 }),
      'POST /api/instructions/.claude/skills/revue/SKILL.md/rename': ok({ name: 'revue-2' }),
    })
    fireEvent.click(await screen.findByText('revue'))
    fireEvent.click(await screen.findByRole('button', { name: 'Renommer le vôtre…' }))
    expect(await screen.findByRole('heading', { name: 'Renommer votre skill revue' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Nouveau nom'), { target: { value: 'revue-2' } })
    fireEvent.click(renameButton())
    await screen.findByText('Le vôtre s’appelle maintenant revue-2.')
    expect(s.calls()).toContain('POST /api/instructions/.claude/skills/revue/SKILL.md/rename')
  })

  it('offline: Renommer le vôtre… is disabled; in the open sheet Renommer is disabled and sends nothing', async () => {
    // red if either button stays live offline
    const online = sheetOf([GUIDE], { [`GET ${MENTIONS}`]: ok(ONE) })
    await openDetail()
    const live = await screen.findByRole('button', { name: 'Renommer le vôtre…' })
    expect((live as HTMLButtonElement).disabled).toBe(false)
    cleanup()
    void online
    const { s } = sheetOf([GUIDE], { [`GET ${MENTIONS}`]: ok(ONE), [`POST ${RENAME}`]: ok({ name: 'x' }) }, { offline: true })
    await openDetail()
    expect(((await screen.findByRole('button', { name: 'Renommer le vôtre…' })) as HTMLButtonElement).disabled).toBe(true)
    expect(s.calls().filter((c) => c.includes('mentions'))).toEqual([])
  })

  it('offline in the open sheet: Renommer is disabled', async () => {
    // the sheet is opened online, then the connection goes: the button follows the prop
    const s = server({
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }),
      'GET /api/library/catalogues/outils/components': ok({ components: [GUIDE] }),
      [`GET ${MENTIONS}`]: ok(ONE),
      [`POST ${RENAME}`]: ok({ name: 'x' }),
    })
    const view = render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={fr} />)
    const field = (await openRename()) as HTMLInputElement
    fireEvent.change(field, { target: { value: 'x' } })
    view.rerender(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={fr} offline />)
    await waitFor(() => expect(renameButton().disabled).toBe(true))
    fireEvent.submit(field.closest('form')!)
    expect(s.calls().filter((c) => c.startsWith('POST'))).toEqual([])
  })

  it('the name taken by a rule offers Renommer le vôtre… (AD-regles-4)', async () => {
    // red if a rule is refused the rename the design now grants it
    const rule = { ...GUIDE, nameTaken: [{ kind: 'rule', name: 'guide', path: '.claude/rules/guide.md' }] }
    sheetOf([rule], { [`GET ${MENTIONS}`]: ok(ONE) })
    await openDetail()
    await screen.findByText(/Vous avez déjà une règle nommée guide/)
    expect(screen.getByRole('button', { name: 'Renommer la vôtre…' })).toBeTruthy()
  })

  it('the name taken by anything but an agent, a skill or a rule offers no Renommer le vôtre…', async () => {
    const other = { ...GUIDE, nameTaken: [{ kind: 'instruction', name: 'guide', path: 'guide.md' }] }
    sheetOf([other])
    await openDetail()
    await screen.findByText(/Vous avez déjà/)
    expect(screen.queryByRole('button', { name: 'Renommer le vôtre…' })).toBeNull()
  })
})

describe('E-41 — a member held elsewhere and a component too large', () => {
  const HELD = {
    ...GUIDE,
    nameTaken: [],
    blocked: { reason: 'member-conflict', member: { kind: 'skill', name: 'resumer' }, holder: 'outils/plugin/outils-communs' },
  }
  it('held elsewhere: the notice names the holder, the link goes to its E-40, Importer is disabled', async () => {
    // red if the holder is not named, the link goes elsewhere, or Importer stays live
    const { s } = sheetOf([HELD])
    await openDetail()
    const text = await screen.findByText(/outils-communs apporte déjà resumer, dans une autre version : retirez outils-communs d’abord\./)
    expect(text).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Ouvrir outils-communs' })
    expect(link.getAttribute('href')).toBe('#/settings/components/outils/plugin/outils-communs')
    expect(importButton().disabled).toBe(true)
    fireEvent.click(importButton())
    expect(s.calls().filter((c) => c.startsWith('PUT'))).toEqual([])
  })

  it('a click on Ouvrir <détenteur> leads to the holder’s E-40 and closes the sheet', async () => {
    const { onClose } = sheetOf([HELD])
    await openDetail()
    const link = await screen.findByRole('link', { name: 'Ouvrir outils-communs' })
    fireEvent.click(link)
    await waitFor(() => expect(location.hash).toBe('#/settings/components/outils/plugin/outils-communs'))
    expect(onClose).toHaveBeenCalled()
  })

  it('too large: the notice and Importer disabled in the detail and in the row', async () => {
    const big = { ...GUIDE, nameTaken: [], blocked: { reason: 'too-large' } }
    const { s } = sheetOf([big])
    await screen.findByText('guide')
    const row = screen.getByRole('button', { name: 'Importer', exact: true } as never) as HTMLButtonElement
    expect(row.disabled).toBe(true)
    await openDetail()
    expect(await screen.findByText(/Ce composant atteint trop de fichiers \(plus de 1 000 ou plus de 50 Mo\) : il n’est pas importable\./)).toBeTruthy()
    expect(importButton().disabled).toBe(true)
    fireEvent.click(importButton())
    expect(s.calls().filter((c) => c.startsWith('PUT'))).toEqual([])
  })

  it('first block only: too large before held elsewhere before name taken', async () => {
    const held = { reason: 'member-conflict', member: { kind: 'skill', name: 'resumer' }, holder: 'outils/plugin/outils-communs' }
    const both = { ...GUIDE, blocked: { reason: 'too-large' } }
    const heldAndTaken = { ...GUIDE, name: 'autre', blocked: held }
    sheetOf([both, heldAndTaken])
    await openDetail('guide')
    await screen.findByText(/trop de fichiers/)
    expect(screen.queryByText(/apporte déjà/)).toBeNull()
    expect(screen.queryByText(/Vous avez déjà un agent nommé guide/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Renommer le vôtre…' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Retour' }))
    await openDetail('autre')
    await screen.findByText(/apporte déjà resumer/)
    expect(screen.queryByText(/Vous avez déjà un agent nommé guide/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Renommer le vôtre…' })).toBeNull()
  })

  it('en: the keys read as themselves', async () => {
    const s = server({
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }),
      'GET /api/library/catalogues/outils/components': ok({ components: [HELD] }),
    })
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={en} />)
    fireEvent.click(await screen.findByText('guide'))
    expect(await screen.findByText('outils-communs already brings resumer, in another version: remove outils-communs first.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open outils-communs' })).toBeTruthy()
  })
})

describe('E-40 — « partagé avec » and the companion files (AD-compagnons-4, AD-45)', () => {
  const lock = (file: string, member: string, extra: Record<string, unknown> = {}) => ({ file, member, kind: 'skill', originPath: file, landedAt: '2026-12-01T10:00:00Z', ...extra })
  const plugin = (files: unknown[]) => ({
    catalogue: 'outils',
    kind: 'plugin',
    name: 'outils-equipe',
    description: 'Outils',
    import: { catalogue: 'outils', name: 'outils-equipe', kind: 'plugin', commit: 'a'.repeat(40), importedAt: '2026-12-01T10:00:00Z', description: 'Outils', lock: files },
    state: 'current',
    members: [
      { kind: 'skill', name: 'resumer', files: [files[0]] },
      { kind: 'skill', name: 'seule', files: [files[1]] },
    ],
    notLanded: [],
  })

  it('shared with: a member whose file another import holds says « partagé avec <détenteur> » with its link; one it owns says nothing', async () => {
    // red if the line is missing, names the wrong holder, or is drawn on a member the component owns
    const s = server({
      'GET /api/library/components/outils/plugin/outils-equipe': ok(
        plugin([
          lock('.claude/skills/resumer/SKILL.md', 'resumer', { heldBy: 'outils/plugin/outils-communs' }),
          lock('.claude/skills/seule/SKILL.md', 'seule'),
        ]),
      ),
    })
    render(<Component item="outils/plugin/outils-equipe" fetchImpl={s.impl} t={fr} />)
    const rows = await screen.findAllByRole('listitem')
    const resumer = rows.find((r) => r.textContent?.includes('resumer'))!
    const seule = rows.find((r) => r.textContent?.includes('seule'))!
    expect(resumer.textContent).toContain('partagé avec outils-communs')
    expect(within(resumer).getByRole('link', { name: 'outils-communs' }).getAttribute('href')).toBe('#/settings/components/outils/plugin/outils-communs')
    expect(seule.textContent).not.toContain('partagé avec')
  })

  const companion = (path: string) => ({ file: `.adestia/library/outils/guide/${path}`, member: 'guide', kind: 'companion', originPath: path, landedAt: '2026-12-01T10:00:00Z' })
  const agent = (companions: string[]) => ({
    catalogue: 'outils',
    kind: 'agent',
    name: 'guide',
    description: 'Guides a review',
    import: {
      catalogue: 'outils',
      name: 'guide',
      kind: 'agent',
      commit: 'a'.repeat(40),
      importedAt: '2026-12-01T10:00:00Z',
      description: 'Guides a review',
      lock: [{ file: '.claude/agents/guide.md', member: 'guide', kind: 'agent', originPath: 'agents/guide.agent.md', landedAt: '2026-12-01T10:00:00Z' }, ...companions.map(companion)],
    },
    state: 'current',
    members: [
      { kind: 'agent', name: 'guide', files: [{ file: '.claude/agents/guide.md', member: 'guide', kind: 'agent', originPath: 'agents/guide.agent.md', landedAt: '2026-12-01T10:00:00Z' }] },
      { kind: 'companion', name: 'guide', files: companions.map(companion) },
    ],
    notLanded: [],
  })

  it('companions: « Fichiers compagnons · 3 » is folded, unfolds to its paths, and a file opens its read-only page', async () => {
    // red if the count is wrong, the row starts open, a path shows its landing prefix, or a file does not open
    const opened = vi.fn()
    const paths = ['docs/guide-complet.md', 'steps/01-lire.md', 'templates/rapport.md']
    const s = server({
      'GET /api/library/components/outils/agent/guide': ok(agent(paths)),
      'GET /api/instructions/.claude/agents/guide.md': ok({ markdown: 'Le texte de guide.' }),
    })
    render(<Component item="outils/agent/guide" fetchImpl={s.impl} t={fr} onOpenFile={opened} />)
    await screen.findByText(/Fichiers compagnons · 3/)
    expect(screen.queryByText('steps/01-lire.md')).toBeNull()
    fireEvent.click(screen.getByText(/Fichiers compagnons · 3/))
    for (const p of paths) expect(await screen.findByText(p)).toBeTruthy()
    expect(screen.queryByText(/\.adestia\/library/)).toBeNull()
    fireEvent.click(screen.getByText('steps/01-lire.md'))
    expect(opened).toHaveBeenCalledWith('.adestia/library/outils/guide/steps/01-lire.md')
  })

  it('companions: the agent’s own text stays the text shown (a companion is not taken for it)', async () => {
    const s = server({
      'GET /api/library/components/outils/agent/guide': ok(agent(['docs/guide-complet.md'])),
      'GET /api/instructions/.claude/agents/guide.md': ok({ markdown: 'Le texte de guide.' }),
    })
    render(<Component item="outils/agent/guide" fetchImpl={s.impl} t={fr} />)
    await waitFor(() => expect((screen.getByLabelText('.claude/agents/guide.md') as HTMLTextAreaElement).value).toBe('Le texte de guide.'))
  })

  it('companion page: read through the component’s route with ?companion=, read-only', async () => {
    const s = server({
      'GET /api/library/components/outils/agent/guide': ok(agent(['steps/01-lire.md'])),
      'GET /api/library/components/outils/agent/guide?companion=.adestia%2Flibrary%2Foutils%2Fguide%2Fsteps%2F01-lire.md': ok({ markdown: 'Lire d’abord.' }),
    })
    render(<Component item="outils/agent/guide/.adestia/library/outils/guide/steps/01-lire.md" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByDisplayValue('Lire d’abord.')).toBeTruthy()
    expect((screen.getByDisplayValue('Lire d’abord.') as HTMLTextAreaElement).readOnly).toBe(true)
  })

  it('an agent without companion shows no « Fichiers compagnons » row', async () => {
    const s = server({
      'GET /api/library/components/outils/agent/guide': ok(agent([])),
      'GET /api/instructions/.claude/agents/guide.md': ok({ markdown: 'x' }),
    })
    render(<Component item="outils/agent/guide" fetchImpl={s.impl} t={fr} />)
    await screen.findByRole('heading', { name: 'guide', level: 1 })
    expect(screen.queryByText(/Fichiers compagnons/)).toBeNull()
  })
})

describe('E-41 — reading order of the import sheet (maquette importDetail)', () => {
  it('the notices sit under « Avant d’importer », after « Ce qu’il apporte », before the footer; none when nothing blocks', async () => {
    // red if the notices come back above « Ce qu’il apporte », or the title is missing
    sheetOf([GUIDE, { ...GUIDE, name: 'libre', nameTaken: [] }])
    await openDetail()
    const taken = await screen.findByRole('button', { name: 'Renommer le vôtre…' })
    const brings = screen.getByText('Ce qu’il apporte')
    const title = screen.getByRole('heading', { name: 'Avant d’importer' })
    const before = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(before(brings, title)).toBe(true)
    expect(before(title, taken)).toBe(true)
    expect(before(taken, importButton())).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Retour' }))
    fireEvent.click(await screen.findByText('libre'))
    await screen.findByRole('button', { name: 'Importer', exact: true } as never)
    expect(screen.queryByRole('heading', { name: 'Avant d’importer' })).toBeNull()
  })
})
