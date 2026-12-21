/**
 * Reviewer of `adestia-bibliotheque-dependances-ecran`, E-11 seen in a driven browser (`--seed besoin-bibliotheque`) over
 * the catalogues of the passe tranche (packages/server/test/fixtures/library/deps-equipe, deps-commun), as local git repositories.
 * What jsdom cannot say is where the row « 4 dépendances » SITS: the owner must be able to press it, and the tree it unfolds
 * must not draw over the next group of the page.
 *
 *   E-11  the Disclosure row of `revue` is what a pointer reaches at its centre; unfolded, the tree stays above « Fournies par Adestia » -> `E-11 tree sits`
 *
 * Needs `npm run build` and Playwright. A pointer that lands on another element is a defect the criterion names: « déplié l'arbre ».
 */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type Instance, launch, newBrowser, open, playwright } from './charte-browser.js'
import { patience } from './patience.js'

vi.setConfig({ testTimeout: patience(180_000) })

const FIX = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'server', 'test', 'fixtures', 'library')
type BrowserOf = Awaited<ReturnType<typeof newBrowser>>

function repoOf(dir: string, id: string): string {
  const repo = join(dir, id)
  cpSync(join(FIX, id), repo, { recursive: true })
  const env = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.org', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.org' }
  for (const args of [['init', '-q', '-b', 'main'], ['add', '--force', '--', '.'], ['commit', '-q', '--no-gpg-sign', '-m', 'one']]) {
    execFileSync('git', args, { cwd: repo, env })
  }
  return repo
}
const call = (base: string, method: string, path: string, body?: unknown) =>
  fetch(`${base}${path}`, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })

describe.skipIf(!playwright || !existsSync(join(FIX, 'deps-equipe')))('E-11 — the tree under « revue »', () => {
  let browser: BrowserOf
  let inst: Instance
  const dir = mkdtempSync(join(tmpdir(), 'revue-deps-'))
  beforeAll(async () => {
    browser = await newBrowser()
    inst = await launch('besoin-bibliotheque', '', 'fr')
    for (const id of ['deps-equipe', 'deps-commun']) {
      expect((await call(inst.url, 'POST', '/api/instruction-catalogues', { repo: repoOf(dir, id), ref: 'main', id })).status).toBe(201)
    }
    expect((await call(inst.url, 'PUT', '/api/library/components/deps-equipe/plugin/revue')).status).toBe(201)
  }, 180_000)
  afterAll(async () => {
    await browser?.close()
    await inst?.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it('E-11 tree sits: the row « N dépendances » is what the pointer reaches, and the unfolded tree stays above « Fournies par Adestia »', async () => {
    // red if the Disclosure overflows its card: another element covers it, or the tree is drawn over the next group
    for (const size of ['desk', 'phone'] as const) {
      const { context, page } = (await open(browser, inst.url, { theme: 'light', size, locale: 'fr', route: '/settings/instructions', shell: false })) as { context: any; page: any }
      const toggle = page.getByRole('button', { name: /dépendances/ }).first()
      await toggle.waitFor({ timeout: patience(30_000) })
      await toggle.scrollIntoViewIfNeeded()
      const covered = await page.evaluate(() => {
        const t = document.querySelector('.adestia-disclosure__toggle')!
        const r = t.getBoundingClientRect()
        const hit = document.elementFromPoint(r.x + 20, r.y + r.height / 2)
        return hit === null || !t.contains(hit) ? (hit?.textContent ?? 'null').slice(0, 40) : ''
      })
      expect(covered, `${size}: what covers the row`).toBe('')
      await toggle.click({ timeout: patience(5_000) })
      await page.getByText('Vous avez déjà une skill de ce nom').first().waitFor({ timeout: patience(15_000) })
      const overlap = await page.evaluate(() => {
        const heading = [...document.querySelectorAll('h2')].find((h) => h.textContent?.includes('Fournies par Adestia'))!.getBoundingClientRect()
        const rows = [...document.querySelectorAll('.adestia-tree__row')].map((e) => e.getBoundingClientRect())
        return rows.some((r) => r.bottom > heading.top && r.top < heading.bottom)
      })
      expect(overlap, `${size}: a tree row is drawn over « Fournies par Adestia »`).toBe(false)
      await context.close()
    }
  })
})
