// @vitest-environment jsdom
/**
 * The shell's boot path.
 *
 * What matters here is what a user sees when something is not right: a status
 * code is never an answer, and "sign in" and "you will never be let in" must
 * not look the same.
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { App, appTrail, screenView } from '../src/app/App.js'
import type { LoadedPlugin } from '../src/plugins/loader.js'
import { trailOf } from '../src/app/trail.js'

const INSTANCE = {
  driver: { label: 'Test CLI', cliVersion: '1.0', capabilities: [] },
  auth: { mode: 'none' },
  user: { userId: 'local', displayName: 'Local user' },
  skin: 'default',
  plugins: [],
  pluginProblems: [],
  turns: { max: 3, running: 0 },
}

function apiFetch(
  instance: { status?: number; body?: unknown } = {},
  pages?: { path: string; title: string; fields: Record<string, unknown> }[],
  folderSettings: Record<string, Record<string, unknown>> = {},
  folders: string[] = [],
): typeof fetch {
  return ((url: string) => {
    if (String(url).startsWith('/api/instance')) {
      const status = instance.status ?? 200
      return Promise.resolve({
        ok: status < 400,
        status,
        json: () => Promise.resolve(instance.body ?? INSTANCE),
      } as unknown as Response)
    }
    const target = String(url)
    if (target.startsWith('/api/pages/') && !target.startsWith('/api/pages/index')) {
      // A page, as the server spells it: never the index's body (it has no `path`).
      const path = decodeURIComponent(target.slice('/api/pages/'.length).split('?')[0] ?? '')
      const found = (pages ?? []).find((page) => page.path === path)
      if (found === undefined) {
        return Promise.resolve({ ok: false, status: 404 } as unknown as Response)
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ ...found, markdown: '', revision: 'r1', editable: true, diagnostics: [] }),
      } as unknown as Response)
    }
    return Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ entries: pages ?? [], conversations: [], folderSettings, folders }),
    } as unknown as Response)
  }) as unknown as typeof fetch
}

describe('the landing canvas', () => {
  const TILED = {
    ...INSTANCE,
    plugins: [{ id: 'todo', kind: 'app', base: '/plugins/todo/', tile: { label: 'Todo', icon: '\u2611' } }],
  }

  it('never renders the whole corpus as a flat list on the landing canvas', async () => {
    // The defect this exists for: at two hundred pages the home became a wall
    // of links with no hierarchy, and the apps were unreachable without
    // scrolling past all of it.
    const pages = [
      { path: 'notes/INDEX.md', title: 'Notes', fields: {} },
      ...Array.from({ length: 40 }, (_, index) => ({
        path: `notes/page-${index}.md`,
        title: `Page ${index}`,
        fields: {},
      })),
    ]
    const { container } = render(<App fetchImpl={apiFetch({ body: TILED }, pages)} />)

    await waitFor(() => expect(container.querySelector('.adestia-tiles')).toBeTruthy())
    expect(container.querySelector('.adestia-pages')).toBeNull()
    // The forty pages AND `INDEX.md` — a page like another — are represented,
    // as one section carrying its count.
    expect(screen.getByText('41 pages')).toBeTruthy()
  })

})

describe('the address of a folder', () => {
  const PAGES = [
    { path: 'diy/INDEX.md', title: 'Index du dossier', fields: {} },
    { path: 'diy/etabli.md', title: 'Établi', fields: {} },
  ]
  const SETTINGS = { diy: { title: 'Bricolage', revision: 'a' } }

  it('opens the folder route, never the INDEX.md page, when a link names the folder', { timeout: 30_000 }, async () => {
    // AD-40: `[[diy]]` and `#/page/diy` name a FOLDER; no page stands for it.
    location.hash = '#/page/diy'
    const { container } = render(<App fetchImpl={apiFetch({}, PAGES, SETTINGS, ['diy'])} />)
    await waitFor(() => expect(location.hash).toBe('#/section/diy'))
    await waitFor(() => expect(container.querySelector('.adestia-chead')?.textContent).toContain('Bricolage'))
    // The INDEX.md page is a card among the others, not the screen.
    await waitFor(() => expect(container.textContent).toContain('Index du dossier'))
    location.hash = ''
  })

  it('lets a page of that very name win: it is a page and nothing else', { timeout: 30_000 }, async () => {
    const pages = [...PAGES, { path: 'diy.md', title: 'Page diy', fields: {} }]
    location.hash = '#/page/diy'
    render(<App fetchImpl={apiFetch({}, pages, SETTINGS, ['diy'])} />)
    // Let the index land, then check the address was not turned into the folder's.
    await waitFor(() => expect(screen.queryByText('Home')).toBeTruthy())
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(location.hash).toBe('#/page/diy')
    location.hash = ''
  })
})

describe('the breadcrumb', () => {
  const CORPUS = [
    { path: 'domaines/voyages/INDEX.md', title: 'Index', fields: {} },
    { path: 'domaines/voyages/broceliande-2026/INDEX.md', title: 'Index', fields: {} },
    { path: 'domaines/voyages/broceliande-2026/val-sans-retour.md', title: 'Val sans Retour', fields: {} },
  ]
  /** The names come from the `.folder.md` of each folder (AD-40), never from an index page. */
  const SETTINGS = {
    'domaines/voyages': { title: 'Voyages', revision: 'a' },
    'domaines/voyages/broceliande-2026': { title: 'Brocéliande 2026', revision: 'b' },
  }

  /** The crumbs, in order, and whether each is a way back. */
  function crumbs(container: HTMLElement): { label: string; walkable: boolean }[] {
    return [...(container.querySelector('.adestia-crumbs')?.children ?? [])]
      .filter((node) => !node.classList.contains('adestia-crumbs__sep'))
      .map((node) => ({
        label: node.textContent ?? '',
        walkable: node.tagName === 'BUTTON',
      }))
  }

  it('names every folder a page sits in, not merely the nearest one', async () => {
    // The defect: from inside a trip, the trail read "Home / Brocéliande 2026"
    // and the app the trip belongs to was nowhere on it.
    location.hash = '#/section/domaines%2Fvoyages%2Fbroceliande-2026'
    const { container } = render(<App fetchImpl={apiFetch({}, CORPUS, SETTINGS)} />)

    await waitFor(() => expect(crumbs(container).length).toBeGreaterThan(1))
    expect(crumbs(container)).toEqual([
      { label: 'Home', walkable: true },
      { label: 'Voyages', walkable: true },
      // Where the reader IS: named, never a link to the screen under their eyes.
      { label: 'Brocéliande 2026', walkable: false },
    ])
    location.hash = ''
  })

  it('names a folder and the page it OPENS ON once, not twice', () => {
    // The defect: a folder holding a single typed page opens on that page —
    // the two are one screen — and the trail drew both. The reader got
    // "Chantiers / Rénovation cuisine / Rénovation cuisine", the middle copy
    // a link back to the screen already under their eyes, which did nothing.
    const suivi = {
      id: 'project-management',
      kind: 'feature',
      base: '/plugins/project-management/',
      types: ['project-management'],
    } as unknown as LoadedPlugin
    const folderSettings = {
      chantiers: { title: 'Chantiers', app: 'project-management', revision: 'a' },
      'chantiers/cuisine': { title: 'Rénovation cuisine', revision: 'b' },
    }
    const pages = [
      // An ordinary page: it makes `chantiers` a place, and names nothing.
      { path: 'chantiers/INDEX.md', title: 'Index', fields: {} },
      {
        path: 'chantiers/cuisine/cuisine.md',
        title: 'Rénovation cuisine',
        fields: { type: 'project-management' },
      },
      { path: 'chantiers/cuisine/devis.md', title: 'Devis', fields: {} },
    ]
    const trail = trailOf({
      settings: undefined,
      openApp: undefined,
      loaded: [suivi],
      pluginTrail: { id: '', crumbs: [] },
      page: {
        path: 'chantiers/cuisine/cuisine.md',
        title: 'Rénovation cuisine',
      },
      section: undefined,
      pages,
      folderSettings,
      stores: [],
      t: (key: string) => key,
    })
    expect(trail).toEqual([
      // The folder above stays a way back — it leads somewhere else.
      { folder: 'chantiers', label: 'Chantiers' },
      { label: 'Rénovation cuisine' },
    ])
  })

  it('keeps the folder when it opens on a DIFFERENT page', () => {
    // Nothing is dropped for its own sake: from a sibling page, the worksite
    // above is a real step, and a real way back.
    const suivi = {
      id: 'project-management',
      kind: 'feature',
      base: '/plugins/project-management/',
      types: ['project-management'],
    } as unknown as LoadedPlugin
    const folderSettings = {
      chantiers: { title: 'Chantiers', app: 'project-management', revision: 'a' },
      'chantiers/cuisine': { title: 'Rénovation cuisine', revision: 'b' },
    }
    const pages = [
      // An ordinary page: it makes `chantiers` a place, and names nothing.
      { path: 'chantiers/INDEX.md', title: 'Index', fields: {} },
      {
        path: 'chantiers/cuisine/cuisine.md',
        title: 'Rénovation cuisine',
        fields: { type: 'project-management' },
      },
      { path: 'chantiers/cuisine/devis.md', title: 'Devis', fields: {} },
    ]
    const trail = trailOf({
      settings: undefined,
      openApp: undefined,
      loaded: [suivi],
      pluginTrail: { id: '', crumbs: [] },
      page: {
        path: 'chantiers/cuisine/devis.md',
        title: 'Devis',
      },
      section: undefined,
      pages,
      folderSettings,
      stores: [],
      t: (key: string) => key,
    })
    expect(trail).toEqual([
      { folder: 'chantiers', label: 'Chantiers' },
      { folder: 'chantiers/cuisine', label: 'Rénovation cuisine' },
      { label: 'Devis' },
    ])
  })

  it('lets a folder wear its OWN name when its overview is what you are reading', () => {
    // The sibling defect, from a folder no app owns: the crumb borrowed the
    // index page's title, and that title was about to be written again at the
    // end of the trail. Here the two crumbs really are two screens — this one
    // opens the shelf — so the name goes, not the step.
    const pages = [
      { path: 'chantiers/INDEX.md', title: 'Chantiers', fields: {} },
      {
        path: 'chantiers/cuisine/cuisine.md',
        title: 'Rénovation de la cuisine',
        fields: {},
      },
      { path: 'chantiers/cuisine/devis.md', title: 'Devis', fields: {} },
    ]
    const trail = trailOf({
      settings: undefined,
      openApp: undefined,
      loaded: [],
      pluginTrail: { id: '', crumbs: [] },
      page: {
        path: 'chantiers/cuisine/cuisine.md',
        title: 'Rénovation de la cuisine',
      },
      section: undefined,
      pages,
      stores: [],
      t: (key: string) => key,
    })
    expect(trail).toEqual([
      { folder: 'chantiers', label: 'Chantiers' },
      // Its own name, prettified as the tiles already write it — and still a
      // way in to the files filed beside the overview.
      { folder: 'chantiers/cuisine', label: 'Cuisine' },
      { label: 'Rénovation de la cuisine' },
    ])
  })

  it('names a crumb from its .folder.md, and never from an INDEX.md page', () => {
    // AD-40: no page stands for its folder. `INDEX.md` here is titled
    // « Vue d’ensemble » and must not rename the crumb; the file's title does.
    const pages = [
      { path: 'chantiers/INDEX.md', title: 'Vue d’ensemble', fields: {} },
      { path: 'chantiers/cuisine/devis.md', title: 'Devis', fields: {} },
    ]
    const trail = trailOf({
      settings: undefined,
      openApp: undefined,
      loaded: [],
      pluginTrail: { id: '', crumbs: [] },
      page: { path: 'chantiers/cuisine/devis.md', title: 'Devis' },
      section: undefined,
      pages,
      folderSettings: { chantiers: { title: 'Chantiers', revision: 'a' } },
      stores: [],
      t: (key: string) => key,
    })
    expect(trail.map((crumb) => crumb.label)).toEqual(['Chantiers', 'Cuisine', 'Devis'])
  })

  it('skips a grouping folder, which would lead to an empty screen', async () => {
    // `domaines/` holds no page of its own — it is a filing detail, not a place.
    location.hash = '#/section/domaines%2Fvoyages%2Fbroceliande-2026'
    const { container } = render(<App fetchImpl={apiFetch({}, CORPUS, SETTINGS)} />)

    await waitFor(() => expect(crumbs(container).length).toBeGreaterThan(1))
    expect(crumbs(container).map((crumb) => crumb.label)).not.toContain('Domaines')
    location.hash = ''
  })
})

describe('the trail over an open app', () => {
  // The bug: `#/voyages/baden-2026` and `#/voyages` drew the same header —
  // "Accueil / Voyages" — because the shell can name the app and nothing
  // under it. The trip's title lives in a file only the plugin reads.
  const VOYAGES = { label: 'Voyages', root: '/voyages' }

  it('finishes the sentence with what the view says it is showing', () => {
    expect(
      appTrail(VOYAGES, [
        { label: 'Voyages', route: '/voyages' },
        { label: 'Baden 2026', route: '/voyages/baden-2026' },
      ]),
    ).toEqual([
      // The app's name becomes a way BACK, now that something sits below it.
      { label: 'Voyages', route: '/voyages' },
      { label: 'Baden 2026', route: '/voyages/baden-2026' },
    ])
  })

  it('drops the crumbs that repeat what the header already drew', () => {
    // A ported view says the whole trail from Home down; half of it is the
    // shell's own words.
    expect(
      appTrail({ label: "L'Atelier", root: '/atelier' }, [
        { label: 'Accueil', route: '/' },
        { label: "L'Atelier", route: '/atelier' },
        { label: 'Rangement garage', route: '/atelier/rangement-garage' },
      ]).map((crumb) => crumb.label),
    ).toEqual(["L'Atelier", 'Rangement garage'])
  })

  it('leaves the hub screen naming the app alone, and not as a link', () => {
    // `#/voyages` IS the app: a crumb linking to the screen under the
    // reader's eyes is furniture.
    expect(appTrail(VOYAGES, [{ label: 'Voyages', route: '/voyages' }])).toEqual([
      { label: 'Voyages' },
    ])
    expect(appTrail(VOYAGES, [])).toEqual([{ label: 'Voyages' }])
  })

  it('keeps a step that leads nowhere — a screen still loading says so', () => {
    // The engines publish a `…` crumb while a trip loads, with no hash.
    expect(appTrail(VOYAGES, [{ label: '…' }])).toEqual([
      { label: 'Voyages', route: '/voyages' },
      { label: '…' },
    ])
  })
})

describe('boot', () => {
  it('renders the shell once the instance answers', async () => {
    const { container } = render(<App fetchImpl={apiFetch()} />)
    await waitFor(() => expect(container.querySelector('.adestia-shell')).toBeTruthy())
    expect(screen.getByText(/Test CLI/)).toBeTruthy()
  })

  it('invites the user to sign in on a 401', async () => {
    // A status code is not an answer: it leaves the user reading a number with
    // no way forward.
    render(<App fetchImpl={apiFetch({ status: 401 })} />)
    await waitFor(() => expect(screen.getByText('Sign in')).toBeTruthy())
    expect(screen.getByText('Sign in').getAttribute('href')).toContain('/auth/login')
  })

  it('says plainly when an account will never be admitted', async () => {
    // 403 is a different fact from 401: sending them back to login would loop
    // them forever.
    render(<App fetchImpl={apiFetch({ status: 403 })} />)
    await waitFor(() => expect(screen.getByText('Not allowed')).toBeTruthy())
    expect(screen.queryByText('Sign in')).toBeNull()
  })

  it('names a failure it cannot interpret rather than rendering nothing', async () => {
    // A blank page makes its user reload forever.
    render(<App fetchImpl={apiFetch({ status: 500 })} />)
    await waitFor(() => expect(screen.getByText(/could not start/)).toBeTruthy())
  })

  it('offers sign-out only where there is a session to end', async () => {
    render(<App fetchImpl={apiFetch()} />)
    await waitFor(() => expect(screen.getByText(/Test CLI/)).toBeTruthy())
    expect(screen.queryByText('Sign out')).toBeNull()
  })

  it('offers sign-out in oidc mode, behind the cog', async () => {
    // In the menu rather than on the header strip: signing out is a
    // session-sized switch, and the strip is for where you ARE.
    const body = { ...INSTANCE, auth: { mode: 'oidc' } }
    render(<App fetchImpl={apiFetch({ body })} />)
    await screen.findByLabelText('Settings')
    expect(screen.queryByText('Sign out')).toBeNull()
    fireEvent.click(screen.getByLabelText('Settings'))
    await waitFor(() => expect(screen.getByText('Sign out')).toBeTruthy())
  })

  it('surfaces refused extensions where the user will see them', async () => {
    const body = {
      ...INSTANCE,
      pluginProblems: [{ id: 'broken', reason: 'manifest is not valid JSON' }],
    }
    render(<App fetchImpl={apiFetch({ body })} />)
    await waitFor(() => expect(screen.getByText(/not valid JSON/)).toBeTruthy())
  })

  it('surfaces a broken background reach — the failure nobody was awake for', async () => {
    // The background mint fails at 3 a.m.; the next person to open the shell
    // is who it must reach, dated so they know how much went unread.
    const body = {
      ...INSTANCE,
      backgroundTrouble: {
        code: 'mint-failed',
        since: Date.UTC(2026, 8, 28, 3, 0),
        servers: ['google'],
      },
    }
    render(<App fetchImpl={apiFetch({ body })} />)
    await waitFor(() => expect(screen.getByText('Background reading interrupted')).toBeTruthy())
    expect(screen.getByText(/google/)).toBeTruthy()
    expect(screen.getByText(/stopped working/)).toBeTruthy()
  })
})

describe('the screen reported next to the chat', () => {
  it('names the route and its trail', () => {
    expect(
      screenView({ route: '/page/trips/baden.md', watched: true, trail: ['Trips', 'Baden 2026'] }),
    ).toEqual({ route: '/page/trips/baden.md', title: 'Trips › Baden 2026' })
  })

  it('sends the route alone while the trail is still loading', () => {
    // A page's title arrives with the page, one fetch after the route
    // changed. The route already says more than an empty crumb would.
    expect(screenView({ route: '/parcours', watched: true, trail: [] })).toEqual({
      route: '/parcours',
    })
  })

  it('reports nothing from the landing canvas', () => {
    // Home is every conversation and no page: there is no screen to narrate.
    expect(screenView({ route: '', watched: true, trail: [] })).toBeUndefined()
  })

  it('reports nothing when the shell is folded onto the chat', () => {
    // On a phone the canvas is BEHIND the chat, not beside it — describing a
    // page nobody is looking at invents a subject.
    expect(screenView({ route: '/parcours', watched: false, trail: ['Parcours'] })).toBeUndefined()
  })
})

describe('the shell joins its screen to a message', () => {
  /** Boot payloads plus a turn whose body is captured rather than streamed at length. */
  function shellFetch(
    pages: { path: string; title: string; fields: Record<string, unknown> }[],
    onTurn: (body: unknown) => void,
  ): typeof fetch {
    return ((url: string, init?: RequestInit) => {
      const target = String(url)
      if (target.startsWith('/api/instance')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(INSTANCE) } as unknown as Response)
      }
      if (target.startsWith('/api/turn') && init?.body) onTurn(JSON.parse(String(init.body)))
      if (target.startsWith('/api/conversations')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve(
              init?.method === 'POST' ? { id: 'c1', title: 'x', updatedAt: '' } : { conversations: [] },
            ),
        } as unknown as Response)
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        text: () => Promise.resolve(''),
        json: () => Promise.resolve({ entries: pages, conversations: [] }),
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              new TextEncoder().encode(`data: ${JSON.stringify({ type: 'result', sessionId: 's', stopped: false })}\n\n`),
            )
            controller.close()
          },
        }),
      } as unknown as Response)
    }) as unknown as typeof fetch
  }

  // The chat re-attaches after every turn now; a fake that streams for any
  // URL would make that attach look like a running turn, forever.
  const attachIdle = (inner: typeof fetch): typeof fetch =>
    ((url: RequestInfo | URL, init?: RequestInit) =>
      String(url).startsWith('/api/turn/attach')
        ? Promise.resolve({ ok: true, status: 204, body: null } as unknown as Response)
        : (inner as (u: RequestInfo | URL, i?: RequestInit) => Promise<Response>)(
            url,
            init,
          )) as unknown as typeof fetch

  it('names the section it is showing, and stops naming it at home', async () => {
    // The wiring the unit tests above cannot see: the shell's own route and
    // breadcrumb reaching the composer's turn.
    const bodies: unknown[] = []
    location.hash = '#/section/notes'
    render(
      <App
        fetchImpl={attachIdle(
          shellFetch(
            [
              { path: 'notes/INDEX.md', title: 'Notes', fields: {} },
              { path: 'notes/one.md', title: 'One', fields: {} },
            ],
            (body) => bodies.push(body),
          ),
        )}
      />,
    )

    const input = await screen.findByRole('textbox')
    fireEvent.change(input, { target: { value: 'range ça' } })
    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter' })
    })
    await waitFor(() => expect(bodies.length).toBe(1))
    expect((bodies[0] as { view?: unknown }).view).toEqual({ route: '/section/notes', title: 'Notes' })

    await act(async () => {
      location.hash = ''
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'et là ?' } })
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
    })
    await waitFor(() => expect(bodies.length).toBe(2))
    expect('view' in (bodies[1] as Record<string, unknown>)).toBe(false)
  })
})

describe('settings, as an app of the shell', () => {
  /** Navigates the way the browser does, so the shell's listener fires. */
  const go = async (hash: string) => {
    await act(async () => {
      location.hash = hash
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
  }

  /** The shell, booted, with the landing canvas drawn. */
  const shell = async () => {
    const view = render(<App fetchImpl={apiFetch()} />)
    // The mosaic is there on any instance now — the shell's own tile is on it.
    await waitFor(() => expect(view.container.querySelector('.adestia-tiles')).toBeTruthy())
    return view.container
  }

  /** The crumbs, in order, and whether each is a way back. */
  const crumbs = (container: HTMLElement) =>
    [...(container.querySelector('.adestia-crumbs')?.children ?? [])]
      .filter((node) => !node.classList.contains('adestia-crumbs__sep'))
      .map((node) => ({ label: node.textContent ?? '', walkable: node.tagName === 'BUTTON' }))

  it('stands on the landing canvas as an app, on any instance', async () => {
    // Even with no plugin at all: on a fresh instance that tile is the whole
    // way in, since the credential is armed from behind it.
    const container = await shell()
    const labels = [...container.querySelectorAll('.adestia-tile__label')].map((n) => n.textContent)
    expect(labels).toEqual(['Settings'])
    location.hash = ''
  })

  it('opens on the canvas, under a trail that says where you are', async () => {
    // The whole move: settings stopped being a dialog over whatever screen
    // you were on. It is a screen, so it has an address and a place in the
    // trail — and the canvas, not a 460px card, to say itself in.
    const container = await shell()
    await go('#/settings')

    expect(await screen.findByText('MCP servers')).toBeTruthy()
    expect(crumbs(container)).toEqual([
      { label: 'Home', walkable: true },
      // Where the reader IS: named, never a link to the screen under their eyes.
      { label: 'Settings', walkable: false },
    ])
    location.hash = ''
  })

  it('names the page open under it, and leads back to the mosaic', async () => {
    const container = await shell()
    await go('#/settings/instructions')

    await waitFor(() => expect(crumbs(container).length).toBe(3))
    expect(crumbs(container)).toEqual([
      { label: 'Home', walkable: true },
      { label: 'Settings', walkable: true },
      { label: 'Instructions', walkable: false },
    ])
    location.hash = ''
  })

  it('names the file open under the page, and leads back to it', async () => {
    // A trail that stopped at "Instructions" while a file fills the screen
    // cannot say where the reader is, which is the one job it has.
    const container = await shell()
    await go('#/settings/instructions/CLAUDE.md')

    await waitFor(() => expect(crumbs(container).length).toBe(4))
    expect(crumbs(container)).toEqual([
      { label: 'Home', walkable: true },
      { label: 'Settings', walkable: true },
      { label: 'Instructions', walkable: true },
      { label: 'CLAUDE.md', walkable: false },
    ])
    location.hash = ''
  })

  it('names a skill in the trail the way the screen beneath it does', async () => {
    // Every skill's last segment is `SKILL.md`, so the trail read `SKILL.md`
    // under a screen whose title read `page-author` — two names for the file
    // you are looking at, one of them shared with every other skill.
    const container = await shell()
    await go('#/settings/instructions/.claude/skills/page-author/SKILL.md')

    await waitFor(() => expect(crumbs(container).length).toBe(4))
    expect(crumbs(container).at(-1)).toEqual({ label: 'page-author', walkable: false })
    location.hash = ''
  })

  it('sends the addresses of the pages that moved behind the cog', async () => {
    // `credential` and `appearance` were pages of this app until the
    // session-sized switches moved into the menu. A bookmark to one lands on
    // the mosaic rather than on a blank frame under a title that lies.
    await shell()
    await go('#/settings/credential')
    await waitFor(() => expect(location.hash).toBe('#/settings'))
    location.hash = ''
  })

  it('opens a MENU from the cog, not a navigation', async () => {
    // What is behind it is settled without leaving the page you are on: the
    // token, the theme, signing out. Sending somebody to another screen to
    // flip one is what this move undid.
    await shell()
    const gear = screen.getByLabelText('Settings')
    await act(async () => {
      fireEvent.click(gear)
    })
    expect(location.hash).toBe('')
    expect(document.querySelector('.adestia-cog__panel')).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'System' })).toBeTruthy()

    // And it closes on Escape, like every menu owes a person.
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(document.querySelector('.adestia-cog__panel')).toBeNull()
    location.hash = ''
  })

  it('does not hover over a screen it was not opened on', async () => {
    // Nothing in the menu navigates, so this only fires on a Back, a bookmark
    // or a link elsewhere — and a panel left over a screen its owner never
    // opened it on reads as one that is stuck. Seen on a phone, where it
    // covers most of what it floats over.
    await shell()
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Settings'))
    })
    expect(document.querySelector('.adestia-cog__panel')).toBeTruthy()
    await go('#/settings')
    expect(document.querySelector('.adestia-cog__panel')).toBeNull()
    location.hash = ''
  })

  it('climbs ONE level back, never straight to the top', async () => {
    // Two back controls appeared the day the pages grew items of their own —
    // the shell's, which jumped to the mosaic, and the screen's, which went
    // to its own list. This is the survivor, so it has to be right at depth.
    const container = await shell()
    await go('#/settings/instructions/CLAUDE.md')
    const back = await waitFor(() => {
      const found = container.querySelector('.adestia-canvas__body .adestia-switch')
      expect(found).toBeTruthy()
      return found as HTMLElement
    })
    expect(back.textContent).toBe('Instructions')
    await act(async () => {
      fireEvent.click(back)
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(location.hash).toBe('#/settings/instructions')
    location.hash = ''
  })

  it('opens the address the instruction zone used to have', async () => {
    // `#/instructions` was its route back when prose could not be edited in a
    // dialog. A bookmark does not stop being one because a screen moved.
    await shell()
    await go('#/instructions')

    await waitFor(() => expect(location.hash).toBe('#/settings/instructions'))
    location.hash = ''
  })

  it('sends a page nobody has back to the list', async () => {
    // The address bar is user-writable: a title over an empty screen would be
    // a frame lying about what it holds.
    await shell()
    await go('#/settings/chartreuse')

    await waitFor(() => expect(location.hash).toBe('#/settings'))
    location.hash = ''
  })
})


describe('the folded shell', () => {
  /**
   * A phone. jsdom answers every media query with `false`, so a shell that
   * asks whether it is folded is told "no" on a 390px window — the fold has
   * to be stated, not merely sized.
   */
  function fold(width: number): () => void {
    const previous = { width: window.innerWidth, matchMedia: window.matchMedia }
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width })
    window.matchMedia = ((media: string) => ({
      media,
      matches: width <= 820,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia
    return () => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: previous.width,
      })
      window.matchMedia = previous.matchMedia
    }
  }

  const shell = async (container: HTMLElement) =>
    waitFor(() => {
      const el = container.querySelector('.adestia-shell')
      expect(el).toBeTruthy()
      return el as HTMLElement
    })

  it('gives the gesture a handle, and each handle leads where it points', async () => {
    // The swipe is invisible: nothing on a folded screen admits that a second
    // one is waiting. These are that admission — and being buttons, they are
    // also the way through for anyone who never discovers the gesture.
    const restore = fold(390)
    try {
      const { container } = render(<App fetchImpl={apiFetch()} />)
      const folded = await shell(container)
      expect(folded.getAttribute('data-screen')).toBe('chat')

      fireEvent.click(container.querySelector('.adestia-edge[data-side="right"]')!)
      expect(folded.getAttribute('data-screen')).toBe('canvas')

      fireEvent.click(container.querySelector('.adestia-edge[data-side="left"]')!)
      expect(folded.getAttribute('data-screen')).toBe('chat')
    } finally {
      restore()
    }
  })

  it('draws no handle on a desktop, where both panes are already in view', async () => {
    const restore = fold(1200)
    try {
      const { container } = render(<App fetchImpl={apiFetch()} />)
      const wide = await shell(container)
      expect(wide.getAttribute('data-screen')).toBeNull()
      expect(container.querySelectorAll('.adestia-edge')).toHaveLength(0)
    } finally {
      restore()
    }
  })
})

describe('a page that will not load', () => {
  /** Answers the instance, then refuses the page with the status given. */
  function refusing(status: number): typeof fetch {
    return ((url: string) => {
      const target = String(url)
      if (target.startsWith('/api/instance')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(INSTANCE),
        } as unknown as Response)
      }
      if (target.startsWith('/api/pages/') && !target.startsWith('/api/pages/index')) {
        return Promise.resolve({ ok: false, status } as unknown as Response)
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ entries: [], conversations: [] }),
      } as unknown as Response)
    }) as unknown as typeof fetch
  }

  const open = async (status: number) => {
    window.location.hash = '#/page/sante/dietetique/reperes-proteines'
    await act(async () => {
      render(<App fetchImpl={refusing(status)} />)
    })
  }

  it('says the page is not there, and shows the address', async () => {
    // It used to say nothing at all: the screen kept whatever was on it, which
    // is the home, and every reader read that as a broken link.
    await open(404)
    await waitFor(() => expect(screen.getByText('There is no page at this address.')).toBeTruthy(), { timeout: 20_000 })
    // Verbatim, because the address is the one thing that lets somebody see
    // their own typo — or an agent's.
    expect(await screen.findByText('sante/dietetique/reperes-proteines.md')).toBeTruthy()
  }, 30_000)

  it('offers the folder above, which is where you look next', async () => {
    await open(404)
    const up = await waitFor(() => screen.getByText('Open the folder above'))
    expect(up.getAttribute('href')).toBe('#/section/sante/dietetique')
  })

  it('tells a refusal apart from an absence', async () => {
    // A status code is never an answer, and an expired session must not look
    // like a page that was never written.
    await open(401)
    await waitFor(() =>
      expect(
        screen.getByText('This page is out of reach — the session may have expired.'),
      ).toBeTruthy(),
    )
  })
})

/**
 * A folder address typed, bookmarked, or written by the agent.
 *
 * The effect that handles `#/section/…` exists precisely so that "a bookmark
 * from before the plugin existed, a brief whose `cible` the agent wrote by
 * path, a URL somebody typed" land on the same screen the breadcrumb leads
 * to. It must therefore resolve the SAME way `openSection` does.
 */
describe('un dossier atteint par son adresse', () => {
  const CHANTIERS = [
    { path: 'chantiers/INDEX.md', title: 'Chantiers', fields: { app: 'project-management' } },
    {
      path: 'chantiers/adestia/INDEX.md',
      title: 'Adestia v1',
      fields: { type: 'project-management' },
    },
    { path: 'chantiers/adestia/note.md', title: 'Note de lecture', fields: {} },
  ]

  const WITH_PM = {
    ...INSTANCE,
    plugins: [
      {
        id: 'project-management',
        kind: 'feature',
        base: '/plugins/project-management/',
        types: ['project-management'],
      },
    ],
  }

  /**
   * The redirect itself is proven at the BENCH, not here: resolving a folder
   * needs its owning plugin, and a plugin only reaches `loaded` by
   * contributing a front-end facet — a module this environment cannot import.
   * What IS provable here is the guard that makes the redirect safe.
   */
  it('ne remplace pas une adresse par elle-même', async () => {
    // `folderRoute` répond TOUJOURS. Rediriger sur n'importe quelle réponse
    // remplacerait l'adresse par elle-même sur chaque dossier sans
    // propriétaire — une entrée d'historique par affichage, et un Back qui ne
    // remonte plus.
    location.hash = '#/section/chantiers'
    render(<App fetchImpl={apiFetch({ body: WITH_PM }, CHANTIERS)} />)
    await waitFor(() => expect(location.hash).toBe('#/section/chantiers'))
    location.hash = ''
  })
})
