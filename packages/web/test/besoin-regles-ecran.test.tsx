// @vitest-environment jsdom
/**
 * Task `adestia-bibliotheque-regles-ecran`: E-40 (where each member landed, the group « Règles · N », the page of a
 * lone rule), E-41 (the name taken by a rule, « Renommer votre règle », the rename) and E-11 (a lone rule is a « Règle »).
 * Every attendu is a literal written from the fiche's criterion; every response is the test's own.
 *
 * Plan (need -> case -> proof):
 *   E-40 claude    the member `typescript`, « .claude/rules/typescript.md », in the group « Règles · 1 »         -> `landing claude`
 *   E-40 copilot   « .github/instructions/typescript.instructions.md · applyTo écrit depuis paths »              -> `landing copilot`
 *   E-40 codex     « Codex n'a pas de règle ciblée », no path                                                     -> `landing codex`
 *   E-40 lone      a lone rule's page: Règle chip, its path, no « Instruction »                                  -> `lone rule`
 *   E-41           the notice, Importer disabled, Renommer la vôtre… → « Renommer votre règle commits », success -> `rule name taken`
 *   E-11           an import of a lone rule is a « Règle » card; a root CLAUDE.md component stays « Instruction » -> `E-11 kind`
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Instructions } from '../src/app/Instructions.js'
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
  return { impl: impl as unknown as typeof fetch, calls }
}
const ok = (body: unknown): Reply => ({ status: 200, body })
const WHEN = '2026-12-01T10:00:00Z'
const lock = (file: string, extra: Record<string, unknown> = {}) => ({ file, member: 'typescript', kind: 'rule', originPath: 'rules/typescript.md', landedAt: WHEN, ...extra })
const detail = (over: Record<string, unknown>) => ({
  catalogue: 'test',
  kind: 'plugin',
  name: 'style-ts',
  description: 'Style',
  import: { catalogue: 'test', name: 'style-ts', kind: 'plugin', commit: 'a'.repeat(40), importedAt: WHEN, description: 'Style', lock: [] },
  state: 'current',
  members: [],
  notLanded: [],
  ...over,
})
const page = (d: unknown, item = 'test/plugin/style-ts') => {
  const s = server({
    [`GET /api/library/components/${item}`]: ok(d),
    '.claude/rules/typescript.md': ok({}),
  })
  render(<Component item={item} fetchImpl={s.impl} t={fr} />)
  return s
}

describe('E-40 — where each member landed (AD-regles-4)', () => {
  it('landing claude: group « Règles · 1 », the member typescript and its path .claude/rules/typescript.md', async () => {
    // red if the group, the member or its path line is missing
    const f = lock('.claude/rules/typescript.md')
    page(detail({ import: { ...detail({}).import, lock: [f] }, members: [{ kind: 'rule', name: 'typescript', files: [f] }] }))
    expect(await screen.findByText('Règles · 1')).toBeTruthy()
    const row = (await screen.findByText('typescript')).closest('li')!
    expect(within(row).getByText('.claude/rules/typescript.md')).toBeTruthy()
    expect(row.textContent).not.toContain('applyTo')
  })

  it('landing copilot: the path and « · applyTo écrit depuis paths »', async () => {
    // red if the transform note is dropped or shown on a file that was not rewritten
    const f = lock('.github/instructions/typescript.instructions.md', { transform: 'paths-to-applyTo' })
    page(detail({ import: { ...detail({}).import, lock: [f] }, members: [{ kind: 'rule', name: 'typescript', files: [f] }] }))
    const row = (await screen.findByText('typescript')).closest('li')!
    expect(row.textContent).toContain('.github/instructions/typescript.instructions.md · applyTo écrit depuis paths')
  })

  it('landing codex: the member says « Codex n’a pas de règle ciblée » and shows no path', async () => {
    // red if a rule that did not land is shown with a path, or without its reason
    page(detail({ notLanded: [{ kind: 'rule', name: 'typescript', landing: { reason: 'codex-no-targeted-rule' } }] }))
    expect(await screen.findByText('typescript')).toBeTruthy()
    await waitFor(() => expect(document.body.textContent).toContain('Codex n’a pas de règle ciblée'))
    expect(document.body.textContent).not.toContain('.claude/rules')
    expect(document.body.textContent).not.toContain('applyTo')
  })

  it('lone rule: the page of a rule is a « Règle », with its path, never an « Instruction »', async () => {
    const f = lock('.claude/rules/typescript.md')
    page(
      detail({
        kind: 'instruction',
        name: 'typescript',
        import: { catalogue: 'test', name: 'typescript', kind: 'instruction', commit: 'a'.repeat(40), importedAt: WHEN, description: '', lock: [f] },
        members: [{ kind: 'rule', name: 'typescript', files: [f] }],
      }),
      'test/instruction/typescript',
    )
    expect(await screen.findByRole('heading', { level: 1, name: 'typescript' })).toBeTruthy()
    expect(await screen.findByText('Règle')).toBeTruthy()
    expect(screen.queryByText('Instruction')).toBeNull()
    expect(await screen.findByText('.claude/rules/typescript.md')).toBeTruthy()
  })

  it('lone rule on copilot: its page carries the applyTo note', async () => {
    const f = lock('.github/instructions/typescript.instructions.md', { transform: 'paths-to-applyTo' })
    page(
      detail({
        kind: 'instruction',
        name: 'typescript',
        import: { catalogue: 'test', name: 'typescript', kind: 'instruction', commit: 'a'.repeat(40), importedAt: WHEN, description: '', lock: [f] },
        members: [{ kind: 'rule', name: 'typescript', files: [f] }],
      }),
      'test/instruction/typescript',
    )
    await waitFor(() => expect(document.body.textContent).toContain('.github/instructions/typescript.instructions.md · applyTo écrit depuis paths'))
  })

  it('en: the note reads « applyTo written from paths »', async () => {
    const f = lock('.github/instructions/typescript.instructions.md', { transform: 'paths-to-applyTo' })
    const d = detail({ import: { ...detail({}).import, lock: [f] }, members: [{ kind: 'rule', name: 'typescript', files: [f] }] })
    const s = server({ 'GET /api/library/components/test/plugin/style-ts': ok(d) })
    render(<Component item="test/plugin/style-ts" fetchImpl={s.impl} t={en} />)
    await waitFor(() => expect(document.body.textContent).toContain('applyTo written from paths'))
  })
})

describe('E-41 — the name taken by a rule', () => {
  const CATALOGUE = { id: 'test', repo: 'file:///x/test', ref: 'main', hasToken: false, autoUpdate: false }
  const OFFER = {
    name: 'commits',
    kind: 'instruction',
    description: 'Commits',
    counts: {},
    members: [{ kind: 'rule', name: 'commits', landing: { path: '.claude/rules/commits.md' } }],
    imported: false,
    nameTaken: [{ kind: 'rule', name: 'commits', path: '.claude/rules/commits.md' }],
  }
  const MENTIONS = '/api/instructions/.claude/rules/commits.md/mentions'
  const RENAME = '/api/instructions/.claude/rules/commits.md/rename'

  it('notice, Importer disabled, sheet « Renommer votre règle commits », then « La vôtre s’appelle maintenant mes-commits. » and Importer live', async () => {
    // red if the notice, the button, the sheet title or the post-rename state is missing for a rule
    const s = server({
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }),
      'GET /api/library/catalogues/test/components': ok({ components: [OFFER] }),
      [`GET ${MENTIONS}`]: ok({ mentions: [], total: 0 }),
      [`POST ${RENAME}`]: () => {
        return ok({ path: '.claude/rules/mes-commits.md', name: 'mes-commits', mentions: [], total: 0 })
      },
    })
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByText('commits'))
    expect(await screen.findByText(/Vous avez déjà une règle nommée commits/)).toBeTruthy()
    const importer = () => screen.getByRole('button', { name: 'Importer', exact: true } as never) as HTMLButtonElement
    expect(importer().disabled).toBe(true)
    fireEvent.click(await screen.findByRole('button', { name: 'Renommer la vôtre…' }))
    expect(await screen.findByRole('heading', { name: 'Renommer votre règle commits' })).toBeTruthy()
    fireEvent.change(await screen.findByLabelText('Nouveau nom'), { target: { value: 'mes-commits' } })
    fireEvent.click(screen.getByRole('button', { name: 'Renommer', exact: true } as never))
    expect(await screen.findByText('La vôtre s’appelle maintenant mes-commits.')).toBeTruthy()
    expect(s.calls.find((c) => c.key === `POST ${RENAME}`)?.body).toEqual({ name: 'mes-commits' })
    await waitFor(() => expect(importer().disabled).toBe(false))
  })
})

describe('E-11 — a rule among « Importés »', () => {
  const CATALOGUE = { id: 'test', repo: 'file:///x/test', ref: 'main', hasToken: false, autoUpdate: false }
  const row = (name: string, originPath: string) => ({
    catalogue: 'test',
    name,
    kind: 'instruction',
    commit: 'a'.repeat(40),
    importedAt: WHEN,
    description: '',
    lock: [{ file: `.claude/rules/${name}.md`, member: name, kind: 'rule', originPath, landedAt: WHEN }],
  })
  it('E-11 kind: a lone rule reads « Règle »; a root CLAUDE.md component keeps « Instruction »', async () => {
    // red if the lone rule keeps the word Instruction, or a root CLAUDE.md is promoted to Règle
    const s = server({
      'GET /api/instructions': ok({ files: [], paths: [] }),
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [row('commits', 'rules/commits.md'), row('racine', 'CLAUDE.md')] }),
    })
    render(<Instructions onOpen={vi.fn()} fetchImpl={s.impl} t={fr} onOpenComponent={vi.fn()} />)
    const card = async (n: string) => (await screen.findByText(n)).closest('button') as HTMLElement
    expect(within(await card('commits')).getByText('Règle')).toBeTruthy()
    expect(within(await card('racine')).getByText('Instruction')).toBeTruthy()
    expect(within(await card('racine')).queryByText('Règle')).toBeNull()
  })
})
