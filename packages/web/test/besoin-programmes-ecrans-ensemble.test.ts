/**
 * Feature `adestia-bibliotheque-programmes`, what the owner sees, written from the need only (fiche « Livre » and
 * « Critère de sortie »; docs/systemes/instance/bibliotheque-parcours.md steps 1-7 and 9-10, bibliotheque-ecrans.md
 * « The tranche … programmes »): E-41 « Avant d'importer », E-40 « Accès » and its sheet, E-10 « venu de », E-33's extra
 * line, E-40's removal sentence. A driven browser on the bench instance (`--seed besoin-bibliotheque`), over a catalogue
 * of my own made a local git repository here: plugin `atelier` (MCP server `outil-tickets` + a PreToolUse hook) and
 * plugin `abime` (unreadable declaration). What the routes do is in packages/server/test/besoin-programmes-ensemble.test.ts;
 * here the nominal of each gesture, the words, and the states. Expectations are literals written by hand.
 *
 * Plan (need -> case -> proof):
 *   P-25 step 3 / E-41     the card, switch off, Voir la commande, hook non installé            -> `E-41`
 *   P-25 step 3 / E-40     Pas autorisé, Autoriser › sheet › Pas maintenant (nothing) › Autoriser -> Autorisé -> `parcours`
 *   E-10 / E-33            venu de atelier + link to E-40; Supprimer: the extra line; E-40 again Pas autorisé -> `parcours`
 *   P-25 step 5            import with the switch on: Autorisé at once; removal sentence « et l'accès à … » -> `import allumé`
 *   P-25 step 9            unreadable: « Déclaration illisible » without switch, then without Autoriser   -> `illisible`
 *   P-25 step 10           name held: the sentence under Importer; the sheet's refusal + Serveurs MCP     -> `nom pris`
 *   phone, dark            no horizontal scroll on E-41 and E-40                                          -> `téléphone sombre`
 *   offline (E-32)         not driven: the offline banner needs the service worker's cache (see the report)
 *
 * Playwright and Chromium come from the environment. Needs `npm run build`. `PROGRAMMES_SHOTS=<dir>` writes captures.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type Instance, type Size, launch, newBrowser, open, playwright } from './charte-browser.js'
import { patience } from './patience.js'

vi.setConfig({ testTimeout: patience(180_000) })

const SHOTS = process.env.PROGRAMMES_SHOTS
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const T = (ms: number) => patience(ms)
type BrowserOf = Awaited<ReturnType<typeof newBrowser>>

function catalogueRepo(): { dir: string; address: string } {
  const dir = mkdtempSync(join(tmpdir(), 'programmes-ecrans-'))
  const repo = join(dir, 'banc')
  const put = (rel: string, text: string) => {
    mkdirSync(dirname(join(repo, rel)), { recursive: true })
    writeFileSync(join(repo, rel), text)
  }
  put('.claude-plugin/marketplace.json', JSON.stringify({ name: 'banc', plugins: [
    { name: 'atelier', source: './plugins/atelier', description: 'Atelier' },
    { name: 'abime', source: './plugins/abime', description: 'Abime' },
  ] }))
  put('plugins/atelier/.claude-plugin/plugin.json', JSON.stringify({ name: 'atelier', description: 'Atelier', version: '1.0.0' }))
  put('plugins/atelier/skills/atelier-un/SKILL.md', '---\nname: atelier-un\ndescription: Premier geste\n---\n\nPremier geste.\n')
  put('plugins/atelier/server/index.js', 'process.exit(0)\n')
  put('plugins/atelier/hooks/garde.sh', '#!/bin/sh\n')
  put('plugins/atelier/.mcp.json', JSON.stringify({ mcpServers: { 'outil-tickets': { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/server/index.js'] } } }))
  put('plugins/atelier/hooks/hooks.json', JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: '${CLAUDE_PLUGIN_ROOT}/hooks/garde.sh' }] }] } }))
  put('plugins/abime/.claude-plugin/plugin.json', JSON.stringify({ name: 'abime', description: 'Abime', version: '1.0.0' }))
  put('plugins/abime/skills/abime-un/SKILL.md', '---\nname: abime-un\ndescription: Un geste\n---\n\nUn geste.\n')
  put('plugins/abime/.mcp.json', JSON.stringify({ mcpServers: { abime: { args: ['--rien'] } } }))
  const env = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.org', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.org' }
  for (const args of [['init', '-q', '-b', 'main'], ['add', '--force', '--', '.'], ['commit', '-q', '--no-gpg-sign', '-m', 'catalogue']]) {
    execFileSync('git', args, { cwd: repo, env })
  }
  return { dir, address: `file://${repo}` }
}

const visit = (browser: BrowserOf, base: string, route: string, size: Size = 'desk', theme: 'light' | 'dark' = 'light') =>
  open(browser, base, { theme, size, locale: 'fr', route, shell: size === 'phone' }) as Promise<{ context: any; page: any }>
const shot = async (page: any, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const call = async (base: string, method: string, path: string, body?: unknown) => {
  const r = await fetch(`${base}${path}`, { method, ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) })
  const text = await r.text()
  return { status: r.status, json: text === '' ? undefined : JSON.parse(text) }
}
const servers = async (base: string) => ((await call(base, 'GET', '/api/mcp/servers')).json.servers as { name: string }[]).map((s) => s.name)
/** On a phone the shell opens on the chat: the apps button slides the canvas in. */
const toCanvas = async (page: any) => {
  await page.getByRole('button', { name: 'Ouvrir les apps' }).first().click()
  await page.waitForFunction(() => (document.querySelector('.adestia-canvas')?.getBoundingClientRect().left ?? 999) <= 1, undefined, { timeout: T(15_000) })
}
const E40 = '/settings/components/banc/plugin/atelier'
const wroteTo = (method: string, tail: string) => (r: any) => r.request().method() === method && new URL(r.url()).pathname.endsWith(tail)

describe.skipIf(!playwright)('the programs of a plugin stay off until someone authorises them (E-41, E-40, E-10, E-33)', () => {
  let browser: BrowserOf
  const instances: Instance[] = []
  const dirs: string[] = []
  beforeAll(async () => {
    browser = await newBrowser()
  }, 120_000)
  afterAll(async () => {
    await browser?.close()
    for (const i of instances) await i.stop()
    for (const d of dirs) rmSync(d, { recursive: true, force: true })
  })
  async function fresh(): Promise<Instance> {
    const repo = catalogueRepo()
    dirs.push(repo.dir)
    const inst = await launch('besoin-bibliotheque', '', 'fr')
    instances.push(inst)
    expect((await call(inst.url, 'POST', '/api/instruction-catalogues', { repo: repo.address, ref: 'main', id: 'banc' })).status).toBe(201)
    return inst
  }
  async function openE41(page: any, component: string) {
    await page.getByRole('button', { name: 'Importer', exact: true }).first().click()
    const pick = page.getByRole('dialog')
    await pick.locator('.adestia-pick__open', { hasText: component }).first().waitFor({ timeout: T(30_000) })
    await pick.locator('.adestia-pick__open', { hasText: component }).first().click()
    return pick
  }

  it('parcours: E-41 asks with the switch off, Importer leaves it off, E-40 Autoriser (Pas maintenant then Autoriser), E-10 venu de, E-33 extra line', async () => {
    // red if the switch defaults on, the command is not behind Voir la commande, the hook is not said not installed, Pas maintenant authorises, the sheet is skipped, the E-10 mention or link is missing, or E-33 forgets the extra line
    const inst = await fresh()
    const { context, page } = await visit(browser, inst.url, '/settings/instructions')
    await page.getByRole('heading', { name: 'Importés' }).waitFor({ timeout: T(30_000) })
    const pick = await openE41(page, 'atelier')

    // E-41
    await pick.getByRole('heading', { name: 'Avant d’importer' }).waitFor({ timeout: T(15_000) })
    await pick.getByText('Lancer le programme outil-tickets ?').waitFor({ timeout: T(5_000) })
    await pick.getByText('Il tournerait sur cette machine, avec vos droits.', { exact: false }).waitFor({ timeout: T(5_000) })
    const toggle = pick.getByRole('switch', { name: 'Autoriser outil-tickets' })
    expect(await toggle.isChecked()).toBe(false)
    expect(await pick.getByText('server/index.js', { exact: false }).count()).toBe(0)
    await pick.getByText('Voir la commande', { exact: true }).click()
    await pick.getByText('server/index.js', { exact: false }).first().waitFor({ timeout: T(5_000) })
    expect(await pick.getByText('Hook PreToolUse (Bash) — non installé', { exact: false }).count()).toBe(1)
    await shot(page, 'e41-avant-d-importer')

    // Importer with the switch off: the plugin lands, nothing is authorised
    const done = page.waitForResponse(wroteTo('PUT', '/plugin/atelier'), { timeout: T(30_000) })
    await pick.getByRole('button', { name: 'Importer', exact: true }).click()
    expect((await done).status()).toBe(201)
    expect(await servers(inst.url)).toEqual([])

    // E-40 Accès
    await page.goto(`${inst.url}/#${E40}`)
    await page.getByRole('heading', { name: 'Accès' }).waitFor({ timeout: T(20_000) })
    await page.getByText('Programme outil-tickets').first().waitFor({ timeout: T(5_000) })
    await page.getByText('Pas autorisé : il n’est pas lancé, le plugin est là sans lui.').waitFor({ timeout: T(5_000) })
    expect(await page.getByRole('button', { name: 'Retirer l’autorisation' }).count()).toBe(0)
    expect(await page.getByText('Hook PreToolUse (Bash) — non installé', { exact: false }).count()).toBe(1)
    await shot(page, 'e40-pas-autorise')

    await page.getByRole('button', { name: 'Autoriser', exact: true }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByText('Lancer le programme outil-tickets ?').waitFor({ timeout: T(5_000) })
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Pas maintenant')
    await shot(page, 'e40-feuille')
    await sheet.getByRole('button', { name: 'Pas maintenant' }).click()
    await sheet.waitFor({ state: 'detached', timeout: T(5_000) })
    expect(await servers(inst.url)).toEqual([])
    await page.getByText('Pas autorisé : il n’est pas lancé, le plugin est là sans lui.').waitFor({ timeout: T(5_000) })

    await page.getByRole('button', { name: 'Autoriser', exact: true }).click()
    const authorised = page.waitForResponse(wroteTo('PUT', '/plugin/atelier/programs'), { timeout: T(30_000) })
    await page.getByRole('dialog').getByRole('button', { name: 'Autoriser', exact: true }).click()
    expect((await authorised).status()).toBe(200)
    await page.getByText('Autorisé : il tourne sur cette machine et l’agent s’en sert comme d’un outil.').waitFor({ timeout: T(15_000) })
    expect(await page.getByRole('button', { name: 'Retirer l’autorisation' }).count()).toBe(1)
    expect(await servers(inst.url)).toEqual(['outil-tickets'])
    await shot(page, 'e40-autorise')

    // E-10: « venu de atelier », a link to E-40, the note before saving
    await page.goto(`${inst.url}/#/settings/mcp`)
    await page.getByText('venu de atelier', { exact: true }).first().waitFor({ timeout: T(15_000) })
    await shot(page, 'e10-venu-de')
    await page.getByText('outil-tickets').first().click()
    const from = page.getByRole('link', { name: /venu de atelier/i }).first()
    await from.waitFor({ timeout: T(15_000) })
    expect(await from.getAttribute('href')).toMatch(/#\/settings\/components\/banc\/plugin\/atelier$/)
    await page.getByText('Venu de atelier. L’enregistrer modifié en fait le vôtre : atelier ne le tiendra plus.').waitFor({ timeout: T(15_000) })

    // E-33: Supprimer says the component stays, without the program
    await page.getByRole('button', { name: 'Supprimer', exact: true }).click()
    const ask = page.getByRole('dialog')
    await ask.getByText('Le composant atelier l’avait autorisé ; il reste importé, sans ce programme.').waitFor({ timeout: T(10_000) })
    await shot(page, 'e33-ligne')
    const removed = page.waitForResponse(wroteTo('DELETE', '/api/mcp/servers/outil-tickets'), { timeout: T(30_000) })
    await ask.getByRole('button', { name: 'Supprimer', exact: true }).click()
    expect((await removed).status()).toBe(200)
    await page.goto(`${inst.url}/#${E40}`)
    await page.getByText('Pas autorisé : il n’est pas lancé, le plugin est là sans lui.').waitFor({ timeout: T(15_000) })
    expect(await page.getByRole('button', { name: 'Autoriser', exact: true }).count()).toBe(1)
    await context.close()
  })

  it('import allumé: the switch on imports and authorises in one gesture; the removal sentence names the access', async () => {
    // red if the switch on does not authorise, or the removal sheet forgets « et l'accès à outil-tickets »
    const inst = await fresh()
    const { context, page } = await visit(browser, inst.url, '/settings/instructions')
    await page.getByRole('heading', { name: 'Importés' }).waitFor({ timeout: T(30_000) })
    const pick = await openE41(page, 'atelier')
    await pick.getByRole('heading', { name: 'Avant d’importer' }).waitFor({ timeout: T(15_000) })
    await pick.getByRole('switch', { name: 'Autoriser outil-tickets' }).click()
    expect(await pick.getByRole('switch', { name: 'Autoriser outil-tickets' }).isChecked()).toBe(true)
    const done = page.waitForResponse(wroteTo('PUT', '/plugin/atelier'), { timeout: T(30_000) })
    await pick.getByRole('button', { name: 'Importer', exact: true }).click()
    expect((await done).status()).toBe(201)
    expect(await servers(inst.url)).toEqual(['outil-tickets'])

    await page.goto(`${inst.url}/#${E40}`)
    await page.getByText('Autorisé : il tourne sur cette machine et l’agent s’en sert comme d’un outil.').waitFor({ timeout: T(20_000) })
    await page.getByRole('button', { name: /^Retirer atelier$/ }).click()
    const ask = page.getByRole('dialog')
    await ask.getByText('L’agent perd 1 skill, et l’accès à outil-tickets.', { exact: false }).waitFor({ timeout: T(10_000) })
    await shot(page, 'e40-retrait-acces')
    const gone = page.waitForResponse(wroteTo('DELETE', '/plugin/atelier'), { timeout: T(30_000) })
    await ask.getByRole('button', { name: 'Retirer', exact: true }).click()
    expect((await gone).status()).toBeLessThan(300)
    expect(await servers(inst.url)).toEqual([])
    await page.goto(`${inst.url}/#/settings/mcp`)
    await page.getByText('Ajouter un serveur').first().waitFor({ timeout: T(15_000) })
    expect(await page.getByText('outil-tickets').count()).toBe(0)
    await context.close()
  })

  it('illisible: the card reads « Déclaration illisible » without switch, E-40 the same line without Autoriser', async () => {
    // red if an unreadable declaration offers a switch or an Autoriser button
    const inst = await fresh()
    const { context, page } = await visit(browser, inst.url, '/settings/instructions')
    await page.getByRole('heading', { name: 'Importés' }).waitFor({ timeout: T(30_000) })
    const pick = await openE41(page, 'abime')
    await pick.getByText('Déclaration illisible', { exact: false }).waitFor({ timeout: T(15_000) })
    await pick.getByText('Ce programme ne pourra pas être autorisé.', { exact: false }).waitFor({ timeout: T(5_000) })
    expect(await pick.getByRole('switch').count()).toBe(0)
    await shot(page, 'e41-illisible')
    const done = page.waitForResponse(wroteTo('PUT', '/plugin/abime'), { timeout: T(30_000) })
    await pick.getByRole('button', { name: 'Importer', exact: true }).click()
    expect((await done).status()).toBe(201)
    await page.goto(`${inst.url}/#/settings/components/banc/plugin/abime`)
    await page.getByText('Déclaration illisible', { exact: false }).first().waitFor({ timeout: T(20_000) })
    expect(await page.getByRole('button', { name: 'Autoriser', exact: true }).count()).toBe(0)
    expect(await servers(inst.url)).toEqual([])
    await context.close()
  })

  it('nom pris: import says it came without the program; E-40 Autoriser keeps the sheet with the refusal and the link Serveurs MCP', async () => {
    // red if the refusal is silent, the sheet closes on a refusal, or the link to E-10 is missing
    const inst = await fresh()
    expect((await call(inst.url, 'POST', '/api/mcp/servers', { name: 'outil-tickets', command: 'echo' })).status).toBeLessThan(300)
    const { context, page } = await visit(browser, inst.url, '/settings/instructions')
    await page.getByRole('heading', { name: 'Importés' }).waitFor({ timeout: T(30_000) })
    const pick = await openE41(page, 'atelier')
    await pick.getByRole('heading', { name: 'Avant d’importer' }).waitFor({ timeout: T(15_000) })
    await pick.getByRole('switch', { name: 'Autoriser outil-tickets' }).click()
    const done = page.waitForResponse(wroteTo('PUT', '/plugin/atelier'), { timeout: T(30_000) })
    await pick.getByRole('button', { name: 'Importer', exact: true }).click()
    expect((await done).status()).toBe(201)
    await pick.getByText('Importé sans le programme outil-tickets : un serveur de ce nom existe déjà dans vos serveurs MCP.').waitFor({ timeout: T(15_000) })
    await shot(page, 'e41-nom-pris')

    await page.goto(`${inst.url}/#${E40}`)
    await page.getByRole('button', { name: 'Autoriser', exact: true }).click()
    const refused = page.waitForResponse(wroteTo('PUT', '/plugin/atelier/programs'), { timeout: T(30_000) })
    await page.getByRole('dialog').getByRole('button', { name: 'Autoriser', exact: true }).click()
    expect((await refused).status()).toBe(409)
    const sheet = page.getByRole('dialog')
    await sheet.getByText('Un serveur nommé outil-tickets existe déjà dans vos serveurs MCP. Renommez-le ou retirez-le sur la page des serveurs MCP.').waitFor({ timeout: T(10_000) })
    expect(await sheet.getByRole('link', { name: 'Serveurs MCP' }).getAttribute('href')).toMatch(/#\/settings\/mcp$/)
    await shot(page, 'e40-nom-pris')
    expect(await servers(inst.url)).toEqual(['outil-tickets'])
    expect((await call(inst.url, 'GET', '/api/mcp/servers')).json.servers[0].fromComponent).toBeUndefined()
    await context.close()
  })

  it('téléphone sombre: nothing of E-41, its sheet\'s command, E-40 or its authorisation sheet leaves the 390 px screen', async () => {
    // red if the command block, a row or a button overflows the phone width (the shell clips it: only the boxes tell)
    const inst = await fresh()
    const { context, page } = await visit(browser, inst.url, '/settings/instructions', 'phone', 'dark')
    await page.getByRole('heading', { name: 'Importés' }).waitFor({ timeout: T(30_000) })
    await toCanvas(page)
    const beyondOn = (pg: any, root: string) =>
      pg.evaluate((sel: string) => {
        const out: string[] = []
        for (const el of document.querySelectorAll(`${sel} *`)) {
          const r = (el as HTMLElement).getBoundingClientRect()
          if (r.width > 0 && r.height > 0 && (r.right > window.innerWidth + 1 || r.left < -1)) out.push(`${el.tagName}.${(el as HTMLElement).className} ${Math.round(r.left)}..${Math.round(r.right)}`)
        }
        return out
      }, root)
    const pick = await openE41(page, 'atelier')
    await pick.getByRole('heading', { name: 'Avant d’importer' }).waitFor({ timeout: T(15_000) })
    await pick.getByText('Voir la commande', { exact: true }).click()
    await pick.getByText('server/index.js', { exact: false }).first().waitFor({ timeout: T(5_000) })
    await shot(page, 'e41-telephone-sombre')
    expect(await beyondOn(page, '[role=dialog]')).toEqual([])
    const done = page.waitForResponse(wroteTo('PUT', '/plugin/atelier'), { timeout: T(30_000) })
    await pick.getByRole('button', { name: 'Importer', exact: true }).click()
    await done
    await context.close()
    const second = await visit(browser, inst.url, E40, 'phone', 'dark')
    const page2 = second.page
    await toCanvas(page2)
    await page2.getByRole('heading', { name: 'Accès' }).waitFor({ timeout: T(20_000) })
    await page2.getByText('Voir la commande', { exact: true }).click()
    await page2.getByText('server/index.js', { exact: false }).first().waitFor({ timeout: T(5_000) })
    await shot(page2, 'e40-telephone-sombre')
    expect(await beyondOn(page2, '.adestia-canvas__body')).toEqual([])
    await page2.getByRole('button', { name: 'Autoriser', exact: true }).click()
    await page2.getByRole('dialog').getByText('Lancer le programme outil-tickets ?').waitFor({ timeout: T(5_000) })
    await shot(page2, 'e40-feuille-telephone-sombre')
    expect(await beyondOn(page2, '[role=dialog]')).toEqual([])
    await second.context.close()
  })
})
