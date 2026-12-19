/**
 * E-16 « the archived conversations » — second pass from the need (adestia-desarchiver-conversation:
 * B-desarchiver-1, P-2 step 9a; docs/systemes/chat.md « E-16 — the archived conversations »): the edges the
 * first screen file leaves: 404 on unarchive, the alert line's life, Escape and the view not
 * remembered, the foot button's conditions, the inert button, the active tab, a turn's end with the
 * view open. Expectations come from docs/systemes/chat.md, never from the components.
 *
 * Playwright and Chromium come from the environment. Needs `npm run build` first.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { launch, newBrowser, playwright, VIEWPORTS } from './charte-browser.js'
import { patience } from './patience.js'

const WAIT = patience(60_000)
type BrowserOf = Awaited<ReturnType<typeof newBrowser>>

async function visit(browser: BrowserOf, base: string, before?: (page: any) => Promise<void>) {
  const context: any = await browser.newContext({ ...VIEWPORTS.desk, colorScheme: 'light', locale: 'en-US', ignoreHTTPSErrors: true })
  const page: any = await context.newPage()
  await page.addInitScript(() => localStorage.setItem('adestia.theme', 'light'))
  await before?.(page)
  await page.goto(`${base}/#/`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.adestia-chat', { timeout: WAIT })
  return { context, page }
}
async function api(base: string, method: string, path: string, body?: unknown) {
  const res = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  return { status: res.status, text: await res.text() }
}
async function conversation(base: string, title: string, prompt: string, archived: boolean) {
  const { id } = JSON.parse((await api(base, 'POST', '/api/conversations', { title })).text) as { id: string }
  expect((await api(base, 'POST', '/api/turn', { prompt, conversationId: id })).status).toBe(200)
  if (archived) expect((await api(base, 'POST', `/api/conversations/${id}/archive`, { archived: true })).status).toBe(200)
  return id
}
const openList = (page: any) => page.getByRole('button', { name: 'Conversations', exact: true }).first().click()
const openArchived = async (page: any) => {
  await openList(page)
  await page.getByRole('button', { name: 'Archived conversations', exact: true }).click()
}
const isArchiveCall = (r: any) => r.url().endsWith('/archive') && r.request().method() === 'POST'

describe.skipIf(!playwright)('E-16 — conversations archivées, bords (B-desarchiver-1)', { timeout: patience(150_000) }, () => {
  let browser: BrowserOf
  const instances: { url: string; stop(): Promise<void> }[] = []
  const fresh = async () => {
    const i = await launch('empty', '', 'en')
    instances.push(i)
    return i
  }

  beforeAll(async () => {
    browser = await newBrowser()
  }, patience(60_000))
  afterAll(async () => {
    await browser?.close()
    await Promise.all(instances.map((i) => i.stop()))
  })

  it('404 au désarchivage : la ligne part sans aucune ligne d alerte', async () => {
    const base = await fresh()
    await conversation(base.url, 'Garage', 'le chauffe-eau', true)
    const { context, page } = await visit(browser, base.url, (p) =>
      p.route('**/archive', async (route: any) => {
        if (route.request().method() === 'POST') await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) })
        else await route.continue()
      }),
    )
    await openArchived(page)
    const button = page.getByRole('button', { name: 'Unarchive — Garage' })
    await button.waitFor({ timeout: WAIT })
    const answered = page.waitForResponse(isArchiveCall, { timeout: WAIT })
    await button.click()
    expect((await answered).status()).toBe(404)
    await button.waitFor({ state: 'detached', timeout: WAIT })
    expect(await page.locator('.adestia-chat [role=alert]').count()).toBe(0)
    await context.close()
  })

  it('l alerte d un désarchivage raté disparaît quand on quitte la vue, et le bouton du pied ne porte aucun compte', async () => {
    const base = await fresh()
    await conversation(base.url, 'Garage', 'le chauffe-eau', true)
    const { context, page } = await visit(browser, base.url, (p) =>
      p.route('**/archive', async (route: any) => {
        if (route.request().method() === 'POST') await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'disque plein' }) })
        else await route.continue()
      }),
    )
    await openList(page)
    // no count on the entry: its accessible name is exactly the words
    const entry = page.getByRole('button', { name: 'Archived conversations', exact: true })
    await entry.waitFor({ timeout: WAIT })
    expect((await entry.innerText()).trim()).toBe('Archived conversations')
    await entry.click()
    const button = page.getByRole('button', { name: 'Unarchive — Garage' })
    await button.waitFor({ timeout: WAIT })
    const answered = page.waitForResponse(isArchiveCall, { timeout: WAIT })
    await button.click()
    await answered
    await page.locator('.adestia-chat [role=alert]').filter({ hasText: 'disque plein' }).first().waitFor({ timeout: WAIT })
    // leave the view by the return row, come back: no line
    await page.getByRole('button', { name: 'Conversations', exact: true }).last().click()
    await page.getByRole('button', { name: 'Archived conversations', exact: true }).waitFor({ timeout: WAIT })
    await page.getByRole('button', { name: 'Archived conversations', exact: true }).click()
    await page.getByRole('button', { name: 'Unarchive — Garage' }).waitFor({ timeout: WAIT })
    expect(await page.locator('.adestia-chat [role=alert]').count()).toBe(0)
    await context.close()
  })

  it('Échap dans la vue revient à la liste vive ; fermer puis rouvrir la liste montre la liste vive, pas la vue', async () => {
    const base = await fresh()
    await conversation(base.url, 'Garage', 'le chauffe-eau', true)
    await conversation(base.url, 'Jardin', 'les tomates', false)
    const { context, page } = await visit(browser, base.url)
    await openArchived(page)
    const button = page.getByRole('button', { name: 'Unarchive — Garage' })
    await button.waitFor({ timeout: WAIT })
    await button.focus()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Archived conversations', exact: true }).waitFor({ timeout: WAIT })
    expect(await page.getByRole('button', { name: 'Unarchive — Garage' }).count()).toBe(0)
    expect(await page.getByText('Jardin', { exact: true }).count()).toBeGreaterThan(0)
    // enter the view again, close the list, open it again
    await page.getByRole('button', { name: 'Archived conversations', exact: true }).click()
    await page.getByRole('button', { name: 'Unarchive — Garage' }).waitFor({ timeout: WAIT })
    await page.getByRole('button', { name: 'Conversations', exact: true }).first().click()
    await page.getByRole('button', { name: 'Unarchive — Garage' }).waitFor({ state: 'detached', timeout: WAIT })
    await openList(page)
    await page.getByRole('button', { name: 'Archived conversations', exact: true }).waitFor({ timeout: WAIT })
    expect(await page.getByRole('button', { name: 'Unarchive — Garage' }).count()).toBe(0)
    await context.close()
  })

  it('le bouton « Archived conversations » n est dessiné ni pendant le chargement ni sous l échec de la liste vive', async () => {
    const base = await fresh()
    let mode: 'hold' | 'fail' | 'pass' = 'fail'
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    const { context, page } = await visit(browser, base.url, (p) =>
      p.route(
        (u: URL) => u.pathname === '/api/conversations' && !u.searchParams.has('archived'),
        async (route: any) => {
          if (route.request().method() !== 'GET') return route.continue()
          if (mode === 'fail') return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'disque absent' }) })
          if (mode === 'hold') await held
          return route.continue()
        },
      ),
    )
    await openList(page)
    await page.getByText('disque absent').first().waitFor({ timeout: WAIT })
    expect(await page.getByRole('button', { name: 'Archived conversations', exact: true }).count()).toBe(0)
    // Retry: the read is held, the loading row shows, still no entry
    mode = 'hold'
    await page.getByRole('button', { name: 'Retry' }).click()
    await page.getByText('Loading…').first().waitFor({ timeout: WAIT })
    expect(await page.getByRole('button', { name: 'Archived conversations', exact: true }).count()).toBe(0)
    mode = 'pass'
    release()
    await page.getByRole('button', { name: 'Archived conversations', exact: true }).waitFor({ timeout: WAIT })
    await context.close()
  })

  it('pendant le désarchivage le bouton de cette ligne est inerte, l autre reste utilisable ; la conversation revient sans ouvrir d onglet ni changer l onglet actif', async () => {
    const base = await fresh()
    await conversation(base.url, 'Garage', 'le chauffe-eau', true)
    await conversation(base.url, 'Cave', 'les bouteilles', true)
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    const { context, page } = await visit(browser, base.url, (p) =>
      p.route('**/archive', async (route: any) => {
        if (route.request().method() === 'POST') await held
        await route.continue()
      }),
    )
    const tabs = async () => page.getByRole('tab').allInnerTexts()
    const tabsBefore = await tabs()
    await openArchived(page)
    const garage = page.getByRole('button', { name: 'Unarchive — Garage' })
    const cave = page.getByRole('button', { name: 'Unarchive — Cave' })
    await garage.waitFor({ timeout: WAIT })
    await cave.waitFor({ timeout: WAIT })
    const answered = page.waitForResponse(isArchiveCall, { timeout: WAIT })
    await garage.click()
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.getAttribute('aria-label')?.startsWith('Unarchive — Garage') && b.getAttribute('aria-disabled') === 'true'), null, { timeout: WAIT })
    expect(await cave.getAttribute('aria-disabled')).not.toBe('true')
    release()
    expect((await answered).status()).toBe(200)
    await garage.waitFor({ state: 'detached', timeout: WAIT })
    expect(await tabs()).toEqual(tabsBefore)
    await context.close()
  })

  it('à la fin d un tour, la vue ouverte relit les archivées : une conversation désarchivée ailleurs en sort', async () => {
    const base = await fresh()
    const garage = await conversation(base.url, 'Garage', 'le chauffe-eau', true)
    await conversation(base.url, 'Cave', 'les bouteilles', true)
    const { context, page } = await visit(browser, base.url)
    await openArchived(page)
    await page.getByRole('button', { name: 'Unarchive — Garage' }).waitFor({ timeout: WAIT })
    await page.getByRole('button', { name: 'Unarchive — Cave' }).waitFor({ timeout: WAIT })
    // what the agent's tool does: the conversation is brought back behind the screen's back
    expect((await api(base.url, 'POST', `/api/conversations/${garage}/archive`, { archived: false })).status).toBe(200)
    // the composer sits under the view: a turn is sent from it, the view stays open
    const field = page.locator('.adestia-chat textarea')
    await field.fill('bonjour')
    await field.press('Enter')
    await page.waitForFunction(() => document.querySelectorAll('.adestia-bubble').length >= 2, null, { timeout: WAIT })
    // at the turn's end the archived list is read again: the brought-back conversation leaves, the other stays
    await page.getByRole('button', { name: 'Unarchive — Garage' }).waitFor({ state: 'detached', timeout: WAIT })
    expect(await page.getByRole('button', { name: 'Unarchive — Cave' }).count()).toBe(1)
    await context.close()
  })
})
