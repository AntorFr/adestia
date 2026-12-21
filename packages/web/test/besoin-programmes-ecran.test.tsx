// @vitest-environment jsdom
/**
 * Task `adestia-bibliotheque-programmes-ecran`: E-41 « Avant d'importer », E-40 « Accès » and its sheet, the removal
 * sheet's « et l'accès à … », E-10 « venu de » and the line of E-33, seen from the criterion. Every attendu is a literal
 * written from the criterion (fr); every response is the test's own.
 *
 * Plan (need -> case -> proof):
 *   E-41 asks      the card, switch off, Voir la commande, hook non installé          -> `E-41 avant d'importer`
 *   E-41 gesture   off imports bare; on sends the server; refusal after import said   -> `E-41 import`
 *   E-41 unread    Déclaration illisible, no switch                                   -> `E-41 illisible`
 *   E-40 access    Pas autorisé, sheet focus Pas maintenant, Autorisé, Retirer         -> `E-40 accès`
 *   E-40 refusal   409 name taken: the words and the link Serveurs MCP                 -> `E-40 refus`
 *   removal        « et l'accès à suivi-tickets » only when authorised                 -> `retrait`
 *   E-10 / E-33    venu de, link to E-40, the note, the E-33 line                      -> `E-10`
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { translator } from '../src/app/i18n.js'
import { Component } from '../src/app/library/Component.js'
import { ImportSheet } from '../src/app/library/ImportSheet.js'
import { McpServers } from '../src/app/McpServers.js'

afterEach(cleanup)
const fr = translator('fr')

type Reply = { status: number; body: unknown }
function server(routes: Record<string, Reply | (() => Reply)>) {
  const calls: { key: string; body?: unknown }[] = []
  const impl = vi.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`
    calls.push({ key, ...(init?.body !== undefined ? { body: JSON.parse(init.body) } : {}) })
    // The removal sheet reads what leaves with the component (dependencies tranche): nothing here.
    const route = routes[key] ?? (key.startsWith('GET ') && key.endsWith('/removal') ? ok({ remove: { leaving: [], staying: [] }, keep: { kept: [] }, blockedBy: [] }) : undefined)
    if (route === undefined) return { ok: false, status: 404, json: async () => ({ error: 'unrouted' }) } as unknown as Response
    const { status, body } = typeof route === 'function' ? route() : route
    return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response
  })
  return { impl: impl as unknown as typeof fetch, calls, puts: () => calls.filter((c) => c.key.startsWith('PUT')) }
}
const ok = (body: unknown): Reply => ({ status: 200, body })

const CATALOGUE = { id: 'outils', repo: 'file:///x/outils', ref: 'main', hasToken: false, autoUpdate: false }
const PROGRAM = { server: 'suivi-tickets', transport: 'stdio', command: 'npx', args: ['-y', 'suivi-mcp'] }
const HOOK = { event: 'PostToolUse', matcher: 'Bash', command: 'echo x' }
const OFFER = (extra: Record<string, unknown> = {}) => ({
  name: 'suivi', kind: 'plugin', description: 'Suivi', counts: { skill: 1 }, members: [], imported: false, nameTaken: [], programs: [PROGRAM], hooks: [HOOK], ...extra,
})
const LISTING = 'GET /api/library/catalogues/outils/components'
const PUT_IMPORT = 'PUT /api/library/components/outils/plugin/suivi'

async function openOffer(routes: Record<string, Reply | (() => Reply)>, extra: Record<string, unknown> = {}) {
  const s = server({ 'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }), ...routes })
  render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={fr} {...extra} />)
  fireEvent.click(await screen.findByText('suivi'))
  return s
}

describe('E-41 avant d\'importer', () => {
  it('E-41 avant d\'importer: the card asks « Lancer le programme suivi-tickets ? », switch off, the command on Voir la commande, the hook non installé', async () => {
    // red if the switch defaults on, the command is always shown or never, or the hook is dropped
    await openOffer({ [LISTING]: ok({ components: [OFFER()] }) })
    expect(await screen.findByText('Lancer le programme suivi-tickets ?')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Avant d’importer' })).toBeTruthy()
    const toggle = screen.getByRole('switch', { name: 'Autoriser suivi-tickets' }) as HTMLInputElement
    expect(toggle.checked).toBe(false)
    expect(document.body.textContent).not.toContain('suivi-mcp')
    fireEvent.click(screen.getByText('Voir la commande'))
    expect(document.querySelector('.adestia-command')?.textContent).toBe('npx -y suivi-mcp')
    const hook = screen.getByText(/Hook PostToolUse \(Bash\) — non installé/)
    expect(hook.textContent).toContain('Adestia ne lance pas les hooks d’un composant.')
  })

  it('E-41 avant d\'importer: an http program shows its address, and nothing of env or headers', async () => {
    await openOffer({ [LISTING]: ok({ components: [OFFER({ programs: [{ server: 'web', transport: 'http', url: 'https://x.example/mcp' }], hooks: [] })] }) })
    fireEvent.click(await screen.findByText('Voir la commande'))
    expect(document.querySelector('.adestia-command')?.textContent).toBe('https://x.example/mcp')
    expect(screen.queryByText(/non installé/)).toBeNull()
  })

  it('E-41 avant d\'importer: a component with neither program nor hook has no section', async () => {
    await openOffer({ [LISTING]: ok({ components: [OFFER({ programs: [], hooks: [] })] }) })
    await screen.findByRole('button', { name: 'Importer', exact: true } as never)
    expect(screen.queryByText('Avant d’importer')).toBeNull()
  })

  it('E-41 avant d\'importer: an already imported component asks nothing', async () => {
    await openOffer({ [LISTING]: ok({ components: [OFFER({ imported: true })] }) })
    await screen.findByText('Suivi')
    expect(screen.queryByText('Avant d’importer')).toBeNull()
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('E-41 avant d\'importer: offline, the switch is disabled', async () => {
    await openOffer({ [LISTING]: ok({ components: [OFFER()] }) }, { offline: true })
    expect((await screen.findByRole('switch', { name: 'Autoriser suivi-tickets' }) as HTMLInputElement).disabled).toBe(true)
  })
})

describe('E-41 import', () => {
  it('E-41 import: the switch left off imports with no accord — the request carries no programs', async () => {
    // red if the accord is sent by default
    const s = await openOffer({ [LISTING]: ok({ components: [OFFER()] }), [PUT_IMPORT]: ok({ programs: [] }) })
    await screen.findByText('Lancer le programme suivi-tickets ?')
    fireEvent.click(screen.getByRole('button', { name: 'Importer', exact: true } as never))
    await waitFor(() => expect(s.puts()).toHaveLength(1))
    expect(s.puts()[0]).toEqual({ key: PUT_IMPORT })
  })

  it('E-41 import: the switch on sends exactly that server; switched on then off sends none', async () => {
    const s = await openOffer({ [LISTING]: ok({ components: [OFFER()] }), [PUT_IMPORT]: ok({ programs: [{ server: 'suivi-tickets', authorised: true }] }) })
    const toggle = await screen.findByRole('switch', { name: 'Autoriser suivi-tickets' })
    fireEvent.click(toggle)
    fireEvent.click(toggle)
    fireEvent.click(toggle)
    expect((toggle as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Importer', exact: true } as never))
    await waitFor(() => expect(s.puts()).toHaveLength(1))
    expect(s.puts()[0]).toEqual({ key: PUT_IMPORT, body: { programs: ['suivi-tickets'] } })
  })

  it('E-41 import: a server the import refused is said under the button, with its name', async () => {
    await openOffer({
      [LISTING]: ok({ components: [OFFER()] }),
      [PUT_IMPORT]: ok({ programs: [{ server: 'suivi-tickets', refusal: 'server-name-taken' }] }),
    })
    fireEvent.click(await screen.findByRole('switch', { name: 'Autoriser suivi-tickets' }))
    fireEvent.click(screen.getByRole('button', { name: 'Importer', exact: true } as never))
    expect(await screen.findByText('Importé sans le programme suivi-tickets : un serveur de ce nom existe déjà dans vos serveurs MCP.')).toBeTruthy()
  })

  it('E-41 import: an offer imported from the list (not opened) sends no accord even after another was switched on', async () => {
    const other = OFFER({ name: 'autre', programs: [{ server: 'autre-prog', transport: 'stdio', command: 'x' }] })
    const s = server({
      'GET /api/library': ok({ catalogues: [CATALOGUE], imports: [] }),
      [LISTING]: ok({ components: [OFFER(), other] }),
      'PUT /api/library/components/outils/plugin/autre': ok({ programs: [] }),
    })
    render(<ImportSheet open onClose={vi.fn()} onChanged={vi.fn()} onManage={vi.fn()} fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByText('suivi'))
    fireEvent.click(await screen.findByRole('switch', { name: 'Autoriser suivi-tickets' }))
    fireEvent.click(screen.getByRole('button', { name: 'Retour' }))
    const row = (await screen.findByText('autre')).closest('li, div') as HTMLElement
    fireEvent.click(within(row.parentElement as HTMLElement).getAllByRole('button', { name: 'Importer', exact: true } as never).at(-1) as HTMLElement)
    await waitFor(() => expect(s.puts().length).toBe(1))
    expect(s.puts()[0]?.body).toBeUndefined()
  })
})

describe('E-41 illisible', () => {
  it('E-41 illisible: an unreadable declaration says why, offers no switch, and the import still goes without it', async () => {
    const s = await openOffer({
      [LISTING]: ok({ components: [OFFER({ programs: [{ server: 'casse', transport: 'stdio', invalid: 'command manquante' }], hooks: [] })] }),
      [PUT_IMPORT]: ok({ programs: [] }),
    })
    expect(await screen.findByText('Déclaration illisible : command manquante. Ce programme ne pourra pas être autorisé.')).toBeTruthy()
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.queryByText('Voir la commande')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Importer', exact: true } as never))
    await waitFor(() => expect(s.puts()).toHaveLength(1))
    expect(s.puts()[0]?.body).toBeUndefined()
  })
})

const DETAIL = (programs: unknown[], extra: Record<string, unknown> = {}) => ({
  catalogue: 'outils', kind: 'plugin', name: 'suivi', description: '',
  import: { catalogue: 'outils', name: 'suivi', kind: 'plugin', commit: 'a'.repeat(40), importedAt: '2026-12-01T10:00:00Z', description: '', lock: [] },
  state: 'current', members: [], notLanded: [], programs, hooks: [HOOK], ...extra,
})
const DETAIL_URL = 'GET /api/library/components/outils/plugin/suivi'
const PROGRAMS_URL = 'PUT /api/library/components/outils/plugin/suivi/programs'

describe('E-40 accès', () => {
  it('E-40 accès: Pas autorisé, Autoriser opens the sheet on Pas maintenant, Autoriser there reads Autorisé and offers Retirer l\'autorisation', async () => {
    // red if the sheet's focus lands on Autoriser, or the state does not follow the answer
    const s = server({
      [DETAIL_URL]: ok(DETAIL([PROGRAM])),
      [PROGRAMS_URL]: ok({ programs: [{ ...PROGRAM, authorised: true }] }),
    })
    render(<Component item="outils/plugin/suivi" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByRole('heading', { name: 'Accès' })).toBeTruthy()
    expect(screen.getByText(/^Pas autorisé/)).toBeTruthy()
    expect(screen.getByText(/Hook PostToolUse \(Bash\) — non installé/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Autoriser' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Lancer le programme suivi-tickets ?')).toBeTruthy()
    expect(document.activeElement).toBe(within(sheet).getByRole('button', { name: 'Pas maintenant' }))
    expect(s.puts()).toEqual([])
    fireEvent.click(within(sheet).getByRole('button', { name: 'Autoriser' }))
    expect(await screen.findByText(/^Autorisé/)).toBeTruthy()
    expect(s.puts()).toEqual([{ key: PROGRAMS_URL, body: { server: 'suivi-tickets', authorised: true } }])
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.queryByText(/^Pas autorisé/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Retirer l’autorisation' })).toBeTruthy()
  })

  it('E-40 accès: Pas maintenant closes the sheet and writes nothing', async () => {
    const s = server({ [DETAIL_URL]: ok(DETAIL([PROGRAM])) })
    render(<Component item="outils/plugin/suivi" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Autoriser' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Pas maintenant' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(s.puts()).toEqual([])
    expect(screen.getByText(/^Pas autorisé/)).toBeTruthy()
  })

  it('E-40 accès: Autorisé d\'emblée after an import with the switch on; Retirer l\'autorisation is immediate (no sheet) and reads Pas autorisé', async () => {
    const s = server({
      [DETAIL_URL]: ok(DETAIL([{ ...PROGRAM, authorised: true }])),
      [PROGRAMS_URL]: ok({ programs: [PROGRAM] }),
    })
    render(<Component item="outils/plugin/suivi" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByText(/^Autorisé/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retirer l’autorisation' }))
    expect(await screen.findByText(/^Pas autorisé/)).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(s.puts()).toEqual([{ key: PROGRAMS_URL, body: { server: 'suivi-tickets', authorised: false } }])
  })

  it('E-40 accès: Voir la commande shows the command of the program', async () => {
    const s = server({ [DETAIL_URL]: ok(DETAIL([PROGRAM])) })
    render(<Component item="outils/plugin/suivi" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByText('Voir la commande'))
    expect(document.querySelector('.adestia-command')?.textContent).toBe('npx -y suivi-mcp')
  })

  it('E-40 accès: an unreadable declaration has no Autoriser', async () => {
    const s = server({ [DETAIL_URL]: ok(DETAIL([{ server: 'casse', transport: 'stdio', invalid: 'JSON invalide' }], { hooks: [] })) })
    render(<Component item="outils/plugin/suivi" fetchImpl={s.impl} t={fr} />)
    expect(await screen.findByText(/Déclaration illisible : JSON invalide/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Autoriser' })).toBeNull()
  })

  it('E-40 accès: a component with no program and no hook has no Accès section', async () => {
    const s = server({ [DETAIL_URL]: ok(DETAIL([], { hooks: [] })) })
    render(<Component item="outils/plugin/suivi" fetchImpl={s.impl} t={fr} />)
    await screen.findByRole('heading', { name: 'suivi', level: 1 })
    expect(screen.queryByRole('heading', { name: 'Accès' })).toBeNull()
  })

  it('E-40 accès: offline, Autoriser and Retirer l\'autorisation are disabled', async () => {
    const s = server({ [DETAIL_URL]: ok(DETAIL([PROGRAM, { server: 'deux', transport: 'stdio', command: 'x', authorised: true }])) })
    render(<Component item="outils/plugin/suivi" fetchImpl={s.impl} t={fr} offline />)
    expect(((await screen.findByRole('button', { name: 'Autoriser' })) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Retirer l’autorisation' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('E-40 refus', () => {
  it('E-40 refus: a server of that name (409) is said in words, with the link Serveurs MCP to E-10, and the state stays Pas autorisé', async () => {
    const s = server({
      [DETAIL_URL]: ok(DETAIL([PROGRAM])),
      [PROGRAMS_URL]: { status: 409, body: { error: 'server-name-taken' } },
    })
    render(<Component item="outils/plugin/suivi" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Autoriser' }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Autoriser' }))
    expect(await screen.findByText('Un serveur nommé suivi-tickets existe déjà dans vos serveurs MCP. Renommez-le ou retirez-le sur la page des serveurs MCP.')).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Serveurs MCP' })
    expect(link.getAttribute('href')).toBe('#/settings/mcp')
    expect(document.body.textContent).not.toContain('server-name-taken')
    expect(screen.getByText(/^Pas autorisé/)).toBeTruthy()
  })

  it('E-40 refus: a failed withdrawal is said on the row and the program stays Autorisé', async () => {
    const s = server({
      [DETAIL_URL]: ok(DETAIL([{ ...PROGRAM, authorised: true }])),
      [PROGRAMS_URL]: { status: 500, body: { error: 'disque plein' } },
    })
    render(<Component item="outils/plugin/suivi" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer l’autorisation' }))
    expect(await screen.findByText('Le retrait de l’autorisation a échoué : disque plein.')).toBeTruthy()
    expect(screen.getByText(/^Autorisé/)).toBeTruthy()
  })
})

describe('retrait', () => {
  const asked = async (programs: unknown[]) => {
    const s = server({ [DETAIL_URL]: ok(DETAIL(programs, { hooks: [] })), [PROGRAMS_URL]: ok({ programs: [{ ...PROGRAM, authorised: true }] }) })
    render(<Component item="outils/plugin/suivi" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: /^Retirer suivi$/ }))
    return screen.findByRole('dialog')
  }

  it('retrait: the sheet of a component with an authorised program says « et l\'accès à suivi-tickets »', async () => {
    const sheet = await asked([{ ...PROGRAM, authorised: true }])
    expect(sheet.textContent).toContain(', et l’accès à suivi-tickets')
  })

  it('retrait: a component whose program is not authorised says nothing of access', async () => {
    const sheet = await asked([PROGRAM])
    expect(sheet.textContent).not.toContain('accès')
  })

  it('retrait: only the authorised ones are named', async () => {
    const sheet = await asked([{ ...PROGRAM, authorised: true }, { server: 'froid', transport: 'stdio', command: 'x' }])
    expect(sheet.textContent).toContain('et l’accès à suivi-tickets')
    expect(sheet.textContent).not.toContain('froid')
  })

  it('retrait: after Autoriser on the page, the sheet names the program just authorised', async () => {
    const s = server({ [DETAIL_URL]: ok(DETAIL([PROGRAM], { hooks: [] })), [PROGRAMS_URL]: ok({ programs: [{ ...PROGRAM, authorised: true }] }) })
    render(<Component item="outils/plugin/suivi" fetchImpl={s.impl} t={fr} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Autoriser' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Autoriser' }))
    await screen.findByText(/^Autorisé/)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: /^Retirer suivi$/ }))
    expect((await screen.findByRole('dialog')).textContent).toContain('et l’accès à suivi-tickets')
  })
})

describe('E-10 venu de', () => {
  const FROM = { catalogue: 'outils', kind: 'plugin', name: 'suivi' }
  const SERVERS = {
    servers: [
      { name: 'suivi-tickets', source: 'ui', editable: true, transport: 'stdio', config: { name: 'suivi-tickets', command: 'npx' }, fromComponent: FROM },
      { name: 'notion', source: 'ui', editable: true, transport: 'stdio', config: { name: 'notion', command: 'npx' } },
    ],
  }
  const routes = { 'GET /api/mcp/servers': ok(SERVERS), 'GET /api/mcp/status': ok({ servers: [] }) }

  it('E-10: the tile of an authorised server says « venu de suivi », the other tile does not', async () => {
    const s = server(routes)
    render(<McpServers onOpen={vi.fn()} fetchImpl={s.impl} t={fr} />)
    const tile = (await screen.findByText('suivi-tickets')).closest('button') as HTMLElement
    expect(within(tile).getByText('venu de suivi')).toBeTruthy()
    const other = screen.getByText('notion').closest('button') as HTMLElement
    expect(within(other).queryByText(/venu de/)).toBeNull()
  })

  it('E-10: the page links to E-40 of the component, and warns that saving it changed makes it the owner\'s', async () => {
    // red if the link goes elsewhere or the note is missing before Enregistrer
    const s = server(routes)
    render(<McpServers open="suivi-tickets" onOpen={vi.fn()} fetchImpl={s.impl} t={fr} />)
    const link = await screen.findByRole('link', { name: 'venu de suivi' })
    expect(link.getAttribute('href')).toBe('#/settings/components/outils/plugin/suivi')
    expect(screen.getByText('Venu de suivi. L’enregistrer modifié en fait le vôtre : suivi ne le tiendra plus.')).toBeTruthy()
  })

  it('E-10: a server of the owner has neither link nor note', async () => {
    const s = server(routes)
    render(<McpServers open="notion" onOpen={vi.fn()} fetchImpl={s.impl} t={fr} />)
    await screen.findByRole('button', { name: 'Supprimer' }).catch(() => undefined)
    await screen.findAllByText('notion')
    expect(screen.queryByText(/venu de/i)).toBeNull()
    expect(document.body.textContent).not.toContain('en fait le vôtre')
  })

  it('E-33: removing an authorised server says which component had authorised it; a server of the owner says nothing of it', async () => {
    const s = server(routes)
    render(<McpServers open="suivi-tickets" onOpen={vi.fn()} fetchImpl={s.impl} t={fr} />)
    const remove = (await screen.findAllByRole('button')).find((b) => /^(Supprimer|Retirer)$/.test(b.textContent ?? '')) as HTMLElement
    fireEvent.click(remove)
    const sheet = await screen.findByRole('dialog')
    expect(sheet.textContent).toContain('Le composant suivi l’avait autorisé ; il reste importé, sans ce programme.')
  })

  it('E-33: a server of the owner is removed with the plain sheet', async () => {
    const s = server(routes)
    render(<McpServers open="notion" onOpen={vi.fn()} fetchImpl={s.impl} t={fr} />)
    const remove = (await screen.findAllByRole('button')).find((b) => /^(Supprimer|Retirer)$/.test(b.textContent ?? '')) as HTMLElement
    fireEvent.click(remove)
    const sheet = await screen.findByRole('dialog')
    expect(sheet.textContent).not.toContain('l’avait autorisé')
  })
})
