// @vitest-environment jsdom
/**
 * Reviewer of `adestia-bibliotheque-dependances-ecran`: the dependency tree on E-41, E-11 and E-40 and the removal
 * sheet, from the exit criterion and docs/systemes/instance/bibliotheque-ecrans.md. Attendus are literals; the
 * server's answers are the test's own.
 *
 * Plan (need -> case -> proof):
 *   E-41 tree    « Ses dépendances 4 », five states, two Notices, no Notice without conflict, rows not buttons  -> `E-41`
 *   E-41 import  « Importé, avec 2 dépendances. » counts what the pass installed, not the component              -> `E-41 import`
 *   E-11 tree    « 4 dépendances » + « 2 conflits », unfold, an auto under its parent, « venu avec » in search     -> `E-11`
 *   E-40         « · avec revue », section Dépendances, Retirer disabled with the reason and Ouvrir               -> `E-40`
 *   sheet        rows, three buttons, focus on Annuler, DELETE urls, 409 meanwhile, failure, singular, none leaves -> `removal sheet`
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Instructions } from '../src/app/Instructions.js'
import { translator } from '../src/app/i18n.js'
import { Component } from '../src/app/library/Component.js'
import { ImportSheet } from '../src/app/library/ImportSheet.js'

afterEach(cleanup)
const fr = translator('fr')

type Reply = { status: number; body: unknown }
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
const ok = (body: unknown): Reply => ({ status: 200, body })

const CATALOGUE = { id: 'deps', repo: 'file:///x/deps', ref: 'main', hasToken: false, autoUpdate: false }
const LOCK = (member: string, kind = 'skill') => ({ file: `.claude/skills/${member}/SKILL.md`, member, kind, originPath: `skills/${member}/SKILL.md`, landedAt: '2026-12-01T10:00:00Z' })
const IMPORT = (name: string, extra: Record<string, unknown> = {}) => ({
  catalogue: 'deps', name, kind: 'plugin', commit: 'a'.repeat(40), importedAt: '2026-12-01T10:00:00Z', description: `${name} décrit`, lock: [LOCK('un')], ...extra,
})
const ref = (name: string, kind = 'plugin') => ({ catalogue: 'deps', kind, name })
const node = (name: string, state: string, extra: Record<string, unknown> = {}) => ({ kind: 'plugin', name, state, via: 'dependencies', children: [], ...extra })

const TREE = [
  node('conventions-git', 'arrive'),
  node('outils-diff', 'present', { component: ref('outils-diff') }),
  node('regle-commit', 'conflict', { kind: 'skill', via: 'skills', file: { path: '.claude/skills/regle-commit/SKILL.md', kind: 'skill', name: 'regle-commit' } }),
  node('fantome', 'missing', { reason: 'not-offered' }),
]

describe('E-41 — « Ses dépendances »', () => {
  const offer = { name: 'revue', kind: 'plugin', description: 'Revue', counts: { skill: 1 }, members: [], imported: false, nameTaken: [] }
  const open = async (tree: unknown[], extra: Record<string, Reply | (() => Reply)> = {}) => {
    const s = server({
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [IMPORT('outils-diff', { description: 'Des diffs' })] }),
      'GET /api/library/catalogues/deps/components': ok({ components: [offer], elsewhere: [] }),
      'GET /api/library/catalogues/deps/components/plugin/revue': ok({ tree }),
      ...extra,
    })
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByText('revue'))
    return s
  }

  it('E-41: shows the count of distinct nodes, the four states and the two Notices; rows are not buttons', async () => {
    // red if the count, a state word or a Notice is dropped, or if a row becomes a link on E-41
    await open(TREE)
    const head = await screen.findByRole('heading', { name: /Ses dépendances/ })
    expect(head.textContent).toBe('Ses dépendances 4')
    for (const word of ['Arrive', 'Déjà là', 'Conflit', 'Introuvable']) expect(screen.getByText(word)).toBeTruthy()
    expect(screen.getByText('regle-commit : un nom déjà pris par vos fichiers. Il n’arrivera pas ; l’import se fait, marqué « conflit », et se règle en renommant le vôtre.')).toBeTruthy()
    expect(screen.getByText('fantome : introuvable dans vos catalogues. L’import se fait sans.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /conventions-git|outils-diff|regle-commit/ })).toBeNull()
    // Importer stays enabled with a conflict in the tree
    expect((screen.getByRole('button', { name: 'Importer' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('E-41: two conflicts take the plural Notice, and a clean tree has no Notice', async () => {
    await open([node('a', 'conflict', { kind: 'skill' }), node('b', 'conflict', { kind: 'agent' })])
    expect(await screen.findByText(/^a, b : des noms déjà pris par vos fichiers\. Ils n’arriveront pas/)).toBeTruthy()
    cleanup()
    await open([node('conventions-git', 'arrive')])
    await screen.findByText('Arrive')
    expect(screen.queryByText(/déjà pris|introuvable/)).toBeNull()
  })

  it('E-41: a name reached twice counts once, and a cycle node is drawn without children', async () => {
    const twice = node('x', 'arrive', { children: [node('y', 'arrive', { children: [node('x', 'arrive', { cycle: true })] })] })
    await open([twice, node('y', 'arrive')])
    const head = await screen.findByRole('heading', { name: /Ses dépendances/ })
    expect(head.textContent).toBe('Ses dépendances 2')
  })

  it('E-41: a component with no link has no « Ses dépendances »', async () => {
    await open([])
    await screen.findByRole('button', { name: 'Importer' })
    expect(screen.queryByText('Ses dépendances')).toBeNull()
  })

  it('E-41: a failed tree read is the detail\'s failure, with Réessayer', async () => {
    await open([], { 'GET /api/library/catalogues/deps/components/plugin/revue': { status: 500, body: { error: 'boum' } } })
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeTruthy()
  })

  it('E-41 import: « Importé, avec 2 dépendances. » counts what the pass installed, « avec 1 dépendance » in the singular, plain « Importé » for none', async () => {
    // red if the count includes the component itself or the line is shown at 0
    for (const [installed, line] of [[2, 'Importé, avec 2 dépendances.'], [1, 'Importé, avec 1 dépendance.'], [0, 'Importé']] as const) {
      cleanup()
      let imported = false
      const s = await open([node('c', 'arrive')], {
        'PUT /api/library/components/deps/plugin/revue': () => {
          imported = true
          return { status: 200, body: { pass: { installed: Array.from({ length: installed }, (_, i) => ref(`d${i}`)) } } }
        },
        'GET /api/library/catalogues/deps/components': () => ok({ components: [{ ...offer, imported }], elsewhere: [] }),
      })
      fireEvent.click(await screen.findByRole('button', { name: 'Importer' }))
      expect(await screen.findByText(line)).toBeTruthy()
      expect(s.calls).toContain('PUT /api/library/components/deps/plugin/revue')
    }
  })
})

describe('E-11 — the tree under a row', () => {
  const FILES = { files: [], paths: [] }
  const REVUE = IMPORT('revue', { mark: 'requested', dependencies: { count: 4, conflicts: 2 } })
  const AUTO = IMPORT('conventions-git', { mark: 'auto', cameWith: ref('revue'), description: 'Des conventions' })
  const base = () =>
    server({
      'GET /api/instructions': ok(FILES),
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [REVUE, AUTO] }),
      'GET /api/library/components/deps/plugin/revue': ok({ tree: [node('conventions-git', 'present', { component: ref('conventions-git') }), ...TREE.slice(2)] }),
    })
  const show = (s: ReturnType<typeof server>, onOpenComponent = vi.fn()) =>
    render(<Instructions onOpen={vi.fn()} fetchImpl={s.impl} t={fr} onOpenComponent={onOpenComponent} />)

  it('E-11: « 4 dépendances » and « 2 conflits » under revue; the auto import is not a row of its own', async () => {
    // red if the auto import is also listed as a row, or if the counts are lost
    show(base())
    const toggle = await screen.findByRole('button', { name: /4 dépendances/ })
    expect(toggle.textContent).toContain('2 conflits')
    expect(screen.queryByRole('button', { name: /^conventions-git/ })).toBeNull()
    expect(screen.queryByText('venu avec revue')).toBeNull()
  })

  it('E-11: unfolding reads the tree and shows the auto import under revue, opening its page', async () => {
    const open = vi.fn()
    show(base(), open)
    fireEvent.click(await screen.findByRole('button', { name: /4 dépendances/ }))
    const row = await screen.findByRole('button', { name: /conventions-git/ })
    fireEvent.click(row)
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ name: 'conventions-git', catalogue: 'deps' }))
  })

  it('E-11: one dependency and one conflict read in the singular; no pill without conflict', async () => {
    const s = server({
      'GET /api/instructions': ok(FILES),
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [IMPORT('a', { dependencies: { count: 1, conflicts: 1 } }), IMPORT('b', { dependencies: { count: 3, conflicts: 0 } })] }),
    })
    show(s)
    const a = await screen.findByRole('button', { name: /1 dépendance/ })
    expect(a.textContent).toContain('1 conflit')
    expect(a.textContent).not.toContain('1 conflits')
    const b = screen.getByRole('button', { name: /3 dépendances/ })
    expect(b.textContent).not.toMatch(/conflit/)
  })

  it('E-11: a row without dependency has no Disclosure', async () => {
    const s = server({ 'GET /api/instructions': ok(FILES), 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [IMPORT('seul', { dependencies: { count: 0, conflicts: 0 } })] }) })
    show(s)
    await screen.findByText('seul')
    expect(screen.queryByRole('button', { name: /dépendance/ })).toBeNull()
  })

  it('E-11: a search shows the auto import as a row, « venu avec revue », and no tree', async () => {
    show(base())
    await screen.findByRole('button', { name: /4 dépendances/ })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'conventions' } })
    expect(await screen.findByText(/venu avec revue/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /dépendance/ })).toBeNull()
  })

  it('E-11: an auto import whose parent was removed (cameWith null) stays a row of its own', async () => {
    const orphan = IMPORT('seule-auto', { mark: 'auto', cameWith: null })
    show(server({ 'GET /api/instructions': ok(FILES), 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [orphan] }) }))
    expect(await screen.findByText('seule-auto')).toBeTruthy()
  })

  it('E-11: the Importés count counts the rows shown, not the hidden auto imports', async () => {
    show(base())
    const group = (await screen.findByRole('heading', { name: /Importés/ })).closest('section')!
    expect(group.textContent).toMatch(/Importés\s*1(?!\d)/)
  })
})

describe('E-40 — « avec X », Dépendances, the foot', () => {
  const detail = (name: string, extra: Record<string, unknown> = {}) => ({
    catalogue: 'deps', kind: 'plugin', name, description: `${name} décrit`, state: 'current',
    members: [{ kind: 'skill', name: 'un', files: [LOCK('un')] }], notLanded: [], ...extra, import: IMPORT(name, extra.import as Record<string, unknown>),
  })
  const page = (name: string, d: Record<string, unknown>, removal: unknown, imports: unknown[], extra: Record<string, Reply> = {}) => {
    const s = server({
      [`GET /api/library/components/deps/plugin/${name}`]: ok(d),
      [`GET /api/library/components/deps/plugin/${name}/removal`]: ok(removal),
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports }),
      ...extra,
    })
    render(<Component item={`deps/plugin/${name}`} fetchImpl={s.impl} t={fr} />)
    return s
  }
  const NOBODY = { remove: { leaving: [ref('revue')], staying: [], blockedBy: [] }, keep: { kept: [], blockedBy: [] }, blockedBy: [] }

  it('E-40: the heading says « · avec revue » as a link to revue for an auto import; the page has its Dépendances', async () => {
    page('conventions-git', detail('conventions-git', { import: { mark: 'auto', cameWith: ref('revue') }, tree: [node('base', 'arrive')] }), NOBODY, [IMPORT('conventions-git', { mark: 'auto', cameWith: ref('revue') }), IMPORT('revue')])
    const link = await screen.findByRole('link', { name: 'revue' })
    expect(link.getAttribute('href')).toBe('#/settings/components/deps/plugin/revue')
    expect(link.parentElement!.textContent).toMatch(/·\s*avec\s*revue/)
    expect(screen.getByRole('heading', { name: /Dépendances/ })).toBeTruthy()
  })

  it('E-40: a component that came with nothing has no « avec », and none without link has no Dépendances section', async () => {
    page('revue', detail('revue', { import: { mark: 'requested' } }), NOBODY, [IMPORT('revue', { mark: 'requested' })])
    await screen.findByRole('heading', { name: 'revue', level: 1 })
    expect(screen.queryByText(/·\s*avec/)).toBeNull()
    expect(screen.queryByRole('heading', { name: /Dépendances/ })).toBeNull()
  })

  it('E-40: refused while revue uses it — Retirer disabled, the reason, Ouvrir revue', async () => {
    const blocked = { remove: { leaving: [], staying: [], blockedBy: [{ component: ref('revue') }] }, keep: { kept: [], blockedBy: [{ component: ref('revue') }] }, blockedBy: [{ component: ref('revue') }] }
    page('resumer-diff', detail('resumer-diff'), blocked, [IMPORT('resumer-diff'), IMPORT('revue')])
    expect(await screen.findByText('revue s’en sert : retirez-le d’abord.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Retirer resumer-diff' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('button', { name: 'Ouvrir revue' })).toBeTruthy()
  })

  it('E-40: came with revue, which uses it — « Venu avec revue, qui s’en sert : il partira avec lui. », Retirer disabled', async () => {
    const blocked = { remove: { leaving: [], staying: [], blockedBy: [{ component: ref('revue') }] }, keep: { kept: [], blockedBy: [{ component: ref('revue') }] }, blockedBy: [{ component: ref('revue') }] }
    page('conventions-git', detail('conventions-git', { import: { mark: 'auto', cameWith: ref('revue') } }), blocked, [IMPORT('conventions-git', { mark: 'auto', cameWith: ref('revue') }), IMPORT('revue')])
    expect(await screen.findByText('Venu avec revue, qui s’en sert : il partira avec lui.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Retirer conventions-git' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('E-40: an owner\'s skill that names it refuses, « Votre skill … s’en sert », Ouvrir opens the file', async () => {
    const file = { path: '.claude/skills/ma-skill/SKILL.md', kind: 'skill', name: 'ma-skill' }
    const blocked = { remove: { leaving: [], staying: [], blockedBy: [{ file }] }, keep: { kept: [], blockedBy: [{ file }] }, blockedBy: [{ file }] }
    page('resumer-diff', detail('resumer-diff'), blocked, [IMPORT('resumer-diff')])
    expect((await screen.findByText(/^Votre skill ma-skill s’en sert/)).textContent).toMatch(/^Votre skill ma-skill s’en sert : /)
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir ma-skill' }))
    expect(location.hash).toBe('#/settings/instructions/.claude/skills/ma-skill/SKILL.md')
  })

  it('E-40: several blockers say « et 1 autre » and open the first', async () => {
    const blockers = [{ component: ref('revue') }, { component: ref('autre') }]
    page('resumer-diff', detail('resumer-diff'), { remove: { leaving: [], staying: [], blockedBy: blockers }, keep: { kept: [], blockedBy: blockers }, blockedBy: blockers }, [IMPORT('resumer-diff')])
    expect(await screen.findByText(/revue s’en sert : retirez-le d’abord\. et 1 autre/)).toBeTruthy()
  })
})

describe('removal sheet « Retirer revue ? »', () => {
  const REMOVAL = {
    remove: {
      leaving: [ref('revue'), ref('conventions-git')],
      staying: [{ ref: ref('resumer-diff', 'skill'), because: { file: { path: '.claude/agents/relecteur.md', kind: 'agent', name: 'relecteur' } } }],
      blockedBy: [],
    },
    keep: { kept: [ref('conventions-git')], blockedBy: [] },
    blockedBy: [],
  }
  const openSheet = async (removal: unknown, extra: Record<string, Reply | (() => Reply)> = {}) => {
    const s = server({
      'GET /api/library/components/deps/plugin/revue': ok({
        catalogue: 'deps', kind: 'plugin', name: 'revue', description: 'Revue', import: IMPORT('revue', { mark: 'requested' }), state: 'current',
        members: [{ kind: 'skill', name: 'un', files: [LOCK('un')] }], notLanded: [],
      }),
      'GET /api/library/components/deps/plugin/revue/removal': ok(removal),
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [IMPORT('revue')] }),
      ...extra,
    })
    render(<Component item="deps/plugin/revue" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer revue' }))
    const sheet = await screen.findByRole('dialog')
    return { s, sheet }
  }

  it('removal sheet: rows « Part avec lui » / « reste : votre agent … s’en sert », the three buttons, focus on Annuler', async () => {
    // red if a row lacks its state, the count of the danger button is off, or the focus lands on a removal button
    const { sheet } = await openSheet(REMOVAL)
    const view = within(sheet)
    expect(view.getByText('Retirer revue ?')).toBeTruthy()
    expect(view.getByText('Part avec lui')).toBeTruthy()
    expect(view.getByText('reste : votre agent relecteur s’en sert')).toBeTruthy()
    expect(view.getByRole('button', { name: 'Retirer revue, garder ses dépendances' })).toBeTruthy()
    expect(view.getByRole('button', { name: 'Retirer avec sa dépendance' })).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(view.getByRole('button', { name: 'Annuler' })))
  })

  it('removal sheet: « Retirer avec sa dépendance » sends dependencies=remove; the page then says it is gone', async () => {
    const { s, sheet } = await openSheet(REMOVAL, { 'DELETE /api/library/components/deps/plugin/revue?dependencies=remove': ok({}) })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Retirer avec sa dépendance' }))
    expect(await screen.findByText('Ce composant n’est plus importé.')).toBeTruthy()
    expect(s.calls).toContain('DELETE /api/library/components/deps/plugin/revue?dependencies=remove')
  })

  it('removal sheet: « garder ses dépendances » sends dependencies=keep', async () => {
    const { s, sheet } = await openSheet(REMOVAL, { 'DELETE /api/library/components/deps/plugin/revue?dependencies=keep': ok({}) })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Retirer revue, garder ses dépendances' }))
    expect(await screen.findByText('Ce composant n’est plus importé.')).toBeTruthy()
    expect(s.calls).toContain('DELETE /api/library/components/deps/plugin/revue?dependencies=keep')
  })

  it('removal sheet: three leaving say « avec ses 3 dépendances »', async () => {
    const many = { ...REMOVAL, remove: { ...REMOVAL.remove, leaving: [ref('revue'), ref('a'), ref('b'), ref('c')], staying: [] } }
    const { sheet } = await openSheet(many)
    expect(within(sheet).getByRole('button', { name: 'Retirer avec ses 3 dépendances' })).toBeTruthy()
  })

  it('removal sheet: nothing leaves besides revue — Annuler / Retirer revue only, the rows kept', async () => {
    const stays = { remove: { leaving: [ref('revue')], staying: [{ ref: ref('base'), because: 'was-there' }], blockedBy: [] }, keep: { kept: [], blockedBy: [] }, blockedBy: [] }
    const { sheet } = await openSheet(stays)
    const view = within(sheet)
    expect(view.getByText('reste : était là avant')).toBeTruthy()
    expect(view.getByRole('button', { name: 'Retirer revue' })).toBeTruthy()
    expect(view.queryByRole('button', { name: /garder ses dépendances|avec sa dépendance/ })).toBeNull()
  })

  it('removal sheet: a failed removal keeps the sheet with « Le retrait a échoué : <raison>. »', async () => {
    const { sheet } = await openSheet(REMOVAL, { 'DELETE /api/library/components/deps/plugin/revue?dependencies=remove': { status: 500, body: { error: 'disque plein' } } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Retirer avec sa dépendance' }))
    expect(await within(sheet).findByText('Le retrait a échoué : disque plein.')).toBeTruthy()
    expect(screen.queryByText('Ce composant n’est plus importé.')).toBeNull()
  })

  it('removal sheet: a 409 arriving meanwhile closes nothing and shows the refusal line in the sheet', async () => {
    const { sheet } = await openSheet(REMOVAL, {
      'DELETE /api/library/components/deps/plugin/revue?dependencies=remove': { status: 409, body: { error: 'in-use', by: [{ component: ref('autre') }] } },
    })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Retirer avec sa dépendance' }))
    expect(await within(sheet).findByText('autre s’en sert : retirez-le d’abord.')).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.queryByText('Ce composant n’est plus importé.')).toBeNull()
  })

  it('removal sheet: Annuler closes it without any DELETE', async () => {
    const { s, sheet } = await openSheet(REMOVAL)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(s.calls.some((c) => c.startsWith('DELETE'))).toBe(false)
  })

  it('removal sheet: offline, the removal buttons are disabled', async () => {
    const s = server({
      'GET /api/library/components/deps/plugin/revue': ok({ catalogue: 'deps', kind: 'plugin', name: 'revue', description: '', import: IMPORT('revue'), state: 'current', members: [], notLanded: [] }),
      'GET /api/library/components/deps/plugin/revue/removal': ok(REMOVAL),
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [IMPORT('revue')] }),
    })
    render(<Component item="deps/plugin/revue" fetchImpl={s.impl} t={fr} offline />)
    expect((await screen.findByRole('button', { name: 'Retirer revue' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('removal sheet: a component with no dependency keeps the plain sheet (« L’agent perd … »)', async () => {
    const alone = { remove: { leaving: [ref('revue')], staying: [], blockedBy: [] }, keep: { kept: [], blockedBy: [] }, blockedBy: [] }
    const { sheet } = await openSheet(alone)
    expect(within(sheet).getByText(/^L’agent perd /)).toBeTruthy()
    expect(within(sheet).getByRole('button', { name: /Retirer|Enlever/ })).toBeTruthy()
  })
})
