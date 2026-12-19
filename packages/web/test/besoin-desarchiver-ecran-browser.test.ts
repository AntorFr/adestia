/**
 * E-16 « the archived conversations » (adestia-desarchiver-conversation: B-desarchiver-1, P-2 step 9a),
 * seen from the need through a driven browser on the bench instance (`bench/launch.mjs`, scripted
 * engine, seed `empty`). Expectations come from docs/systemes/chat.md and docs/systemes/chat.md, never from the
 * components. The effect itself (routes, order, isolation of users) is proved without a browser in
 * `packages/server/test/besoin-desarchiver-ensemble.test.ts`; here: the nominal of the gesture, the
 * words, the states, the phone.
 *
 * Playwright and Chromium come from the environment (`npm root -g`). Needs `npm run build` first.
 * `DESARCHIVER_SHOTS=<dir>` writes one capture per scenario.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type Size, type Theme, VIEWPORTS, launch, newBrowser, playwright } from './charte-browser.js'
import { patience } from './patience.js'

const SHOTS = process.env.DESARCHIVER_SHOTS
const WAIT = patience(60_000)

type BrowserOf = Awaited<ReturnType<typeof newBrowser>>

async function visit(browser: BrowserOf, base: string, o: { theme?: Theme; size?: Size; locale?: string; before?: (page: any) => Promise<void> } = {}) {
  const locale = o.locale ?? 'en'
  const context: any = await browser.newContext({
    ...VIEWPORTS[o.size ?? 'desk'],
    colorScheme: o.theme ?? 'light',
    locale: locale === 'fr' ? 'fr-FR' : 'en-US',
    ignoreHTTPSErrors: true,
  })
  const page: any = await context.newPage()
  await page.addInitScript((theme: string) => localStorage.setItem('adestia.theme', theme), o.theme ?? 'light')
  await o.before?.(page)
  await page.goto(`${base}/#/`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.adestia-chat', { timeout: WAIT })
  return { context, page }
}
const shot = async (page: any, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

async function api(base: string, method: string, path: string, body?: unknown) {
  const res = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const text = await res.text()
  return { status: res.status, text }
}
/** A conversation with one exchange (the scripted engine echoes), optionally archived. */
async function conversation(base: string, title: string, prompt: string, archived: boolean) {
  const { id } = JSON.parse((await api(base, 'POST', '/api/conversations', { title })).text) as { id: string }
  expect((await api(base, 'POST', '/api/turn', { prompt, conversationId: id })).status).toBe(200)
  if (archived) expect((await api(base, 'POST', `/api/conversations/${id}/archive`, { archived: true })).status).toBe(200)
  return id
}

async function openList(page: any) {
  await page.getByRole('button', { name: 'Conversations', exact: true }).first().click()
}

describe.skipIf(!playwright)('E-16 — les conversations archivées (B-desarchiver-1)', { timeout: patience(150_000) }, () => {
  let browser: BrowserOf
  let empty: { url: string; stop(): Promise<void> }
  let busy: { url: string; stop(): Promise<void> }
  let frBase: { url: string; stop(): Promise<void> }
  const ids: Record<string, string> = {}

  beforeAll(async () => {
    browser = await newBrowser()
    empty = await launch('empty', '', 'en')
    busy = await launch('empty', '', 'en')
    frBase = await launch('empty', '', 'fr')
    ids.garage = await conversation(busy.url, 'Garage', 'le chauffe-eau fuit', true)
    ids.jardin = await conversation(busy.url, 'Jardin', 'les tomates', false)
  }, patience(180_000))
  afterAll(async () => {
    await browser?.close()
    await Promise.all([empty?.stop(), busy?.stop(), frBase?.stop()])
  })

  it('nominal (desk) : liste, Archived conversations, Unarchive, retour, la conversation est là avec ses messages', async () => {
    const { context, page } = await visit(browser, busy.url)
    await openList(page)
    await page.getByRole('button', { name: 'Archived conversations' }).waitFor({ timeout: WAIT })
    // the live list does not show the archived one
    expect(await page.getByText('Jardin', { exact: true }).count()).toBeGreaterThan(0)
    expect(await page.getByText('Garage', { exact: true }).count()).toBe(0)
    await page.getByRole('button', { name: 'Archived conversations' }).click()

    const unarchive = page.getByRole('button', { name: 'Unarchive — Garage' })
    await unarchive.waitFor({ timeout: WAIT })
    expect(await page.getByRole('button', { name: /^Unarchive — Jardin/ }).count()).toBe(0)
    expect((await unarchive.innerText()).trim()).toBe('Unarchive')
    // the date of last activity: a medium date, in the locale
    expect(await page.locator('.adestia-chat').innerText()).toMatch(/\b[A-Z][a-z]{2} \d{1,2}, \d{4}\b/)
    await shot(page, 'desktop-light-vue-archivees')

    const answered = page.waitForResponse((r: any) => r.url().includes(`/api/conversations/${ids.garage}/archive`) && r.request().method() === 'POST', { timeout: WAIT })
    await unarchive.click()
    expect((await answered).status()).toBe(200)
    await page.getByRole('button', { name: 'Unarchive — Garage' }).waitFor({ state: 'detached', timeout: WAIT })
    await shot(page, 'desktop-light-apres-desarchivage')

    // back to the list (the return row is labelled « Conversations »)
    await page.getByRole('button', { name: 'Conversations', exact: true }).last().click()
    await page.getByText('Garage', { exact: true }).first().waitFor({ timeout: WAIT })
    expect(await page.getByText('Jardin', { exact: true }).count()).toBeGreaterThan(0)
    await page.getByText('Garage', { exact: true }).first().click()
    await page.getByText('le chauffe-eau fuit').first().waitFor({ timeout: WAIT })
    await shot(page, 'desktop-light-conversation-revenue')
    await context.close()
    // put it back for the next scenarios
    await api(busy.url, 'POST', `/api/conversations/${ids.garage}/archive`, { archived: true })
  })

  it('état vide : « No archived conversation. », et le bouton du pied est aussi sous « No conversation yet. »', async () => {
    const { context, page } = await visit(browser, empty.url, { theme: 'dark' })
    await openList(page)
    await page.getByText('No conversation yet.').first().waitFor({ timeout: WAIT })
    await page.getByRole('button', { name: 'Archived conversations' }).click()
    await page.getByText('No archived conversation.').first().waitFor({ timeout: WAIT })
    await shot(page, 'desktop-dark-vue-archivees-vide')
    await context.close()
  })

  it('état échec : la lecture des archivées échoue (500) → message du serveur et Retry, qui relit', async () => {
    let failing = true
    const { context, page } = await visit(browser, busy.url, {
      before: (p) =>
        p.route('**/api/conversations?archived=only', async (route: any) => {
          if (failing) await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'disque absent' }) })
          else await route.continue()
        }),
    })
    await openList(page)
    await page.getByRole('button', { name: 'Archived conversations' }).click()
    await page.getByText('disque absent').first().waitFor({ timeout: WAIT })
    expect(await page.getByRole('button', { name: 'Unarchive — Garage' }).count()).toBe(0)
    await shot(page, 'desktop-light-vue-archivees-echec')
    failing = false
    await page.getByRole('button', { name: 'Retry' }).click()
    await page.getByRole('button', { name: 'Unarchive — Garage' }).waitFor({ timeout: WAIT })
    await context.close()
  })

  it('échec du désarchivage (500) : la ligne reste, une alerte dit la raison du serveur, le bouton reste utilisable', async () => {
    const { context, page } = await visit(browser, busy.url, {
      before: (p) =>
        p.route('**/archive', async (route: any) => {
          if (route.request().method() === 'POST') await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'disque plein' }) })
          else await route.continue()
        }),
    })
    await openList(page)
    await page.getByRole('button', { name: 'Archived conversations' }).click()
    const unarchive = page.getByRole('button', { name: 'Unarchive — Garage' })
    await unarchive.waitFor({ timeout: WAIT })
    const answered = page.waitForResponse((r: any) => r.url().endsWith('/archive') && r.request().method() === 'POST', { timeout: WAIT })
    await unarchive.click()
    expect((await answered).status()).toBe(500)
    await page.locator('.adestia-chat [role=alert]').filter({ hasText: 'disque plein' }).first().waitFor({ timeout: WAIT })
    expect(await unarchive.count()).toBe(1)
    expect(await unarchive.getAttribute('aria-disabled')).not.toBe('true')
    await shot(page, 'desktop-light-desarchivage-echec')
    await context.close()
  })

  it('français : Conversations archivées, Désarchiver, Aucune conversation archivée.', async () => {
    const id = await conversation(frBase.url, 'Cave', 'les bouteilles', true)
    const { context, page } = await visit(browser, frBase.url, { locale: 'fr' })
    await page.getByRole('button', { name: 'Conversations', exact: true }).first().click()
    await page.getByRole('button', { name: 'Conversations archivées' }).click()
    const unarchive = page.getByRole('button', { name: 'Désarchiver — Cave' })
    await unarchive.waitFor({ timeout: WAIT })
    expect((await unarchive.innerText()).trim()).toBe('Désarchiver')
    await shot(page, 'desktop-light-fr-vue-archivees')
    const answered = page.waitForResponse((r: any) => r.url().includes(`/${id}/archive`), { timeout: WAIT })
    await unarchive.click()
    await answered
    await page.getByText('Aucune conversation archivée.').first().waitFor({ timeout: WAIT })
    await context.close()
  })

  it('téléphone (390 px) et titre de 200 caractères : une ligne, titre complet en attribut, le bouton Unarchive reste visible dans l écran', async () => {
    const long = `Longue ${'x'.repeat(193)}`
    expect(long).toHaveLength(200)
    const id = await conversation(busy.url, long, 'bonjour', true)
    const { context, page } = await visit(browser, busy.url, { size: 'phone' })
    await openList(page)
    await page.getByRole('button', { name: 'Archived conversations' }).click()
    const unarchive = page.getByRole('button', { name: `Unarchive — ${long}` })
    await unarchive.waitFor({ timeout: WAIT })
    expect((await unarchive.innerText()).trim()).toBe('Unarchive')
    const box = await unarchive.boundingBox()
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    expect(box.height).toBeGreaterThanOrEqual(44 - 1)
    const title = page.locator(`[title="${long}"]`).first()
    expect(await title.count()).toBe(1)
    expect((await title.boundingBox()).height).toBeLessThan(40) // one line
    await shot(page, 'phone-light-vue-archivees-titre-long')
    await context.close()
    await api(busy.url, 'POST', `/api/conversations/${id}/archive`, { archived: false })
  })
})
