/**
 * Data for the Planif switch (adestia-planif-interrupteur), written from its need: schedule notes in
 * every state the switch meets (active with and without `enabled:`, suspended, `\r\n`, no header,
 * closed by `done:` and by `expired:`, invalid), on the pages instance with the planif app.
 */
import { put } from './_lib.mjs'
import besoinPages from './besoin-pages.mjs'

export { ready, scripts, engine, config } from './besoin-pages.mjs'

export const NOTES = {
  'int-explicite': '---\ntitle: Interrupteur explicite\nevery: 2h\nenabled: true\nowner: Léa\n---\n\nPrompt un.\nDeux lignes.\n',
  'int-absente': '---\ntitle: Interrupteur sans ligne\nevery: 2h\nowner: Léa\n---\n\nPrompt deux.',
  'int-suspendue': '---\ntitle: Interrupteur éteinte\nevery: 2h\nenabled: false\n---\n\nPrompt trois.\n',
  'int-crlf': '---\r\ntitle: Interrupteur CRLF\r\nevery: 1d\r\nenabled: true\r\n---\r\n\r\nPrompt quatre.\r\nSuite.\r\n',
  'int-crlf-absente': '---\r\ntitle: Interrupteur CRLF sans ligne\r\nevery: 1d\r\n---\r\n\r\nPrompt cinq.\r\n',
  'int-sans-entete': 'Juste un prompt, sans en-tête.\n',
  'int-close': '---\ntitle: Interrupteur mission close\nevery: 1d\ndone: 2026-01-01\n---\n\nFini.\n',
  'int-expiree': '---\ntitle: Interrupteur mission expirée\nevery: 1d\nuntil: 2026-01-01\nexpired: 2026-01-02\n---\n\nExpirée.\n',
  'int-invalide': '---\ntitle: Interrupteur invalide\nevery: 5m\n---\n\nTrop rapide.\n',
}

export default async function seed(ctx) {
  const yaml = await besoinPages(ctx)
  for (const [id, text] of Object.entries(NOTES)) await put(ctx.workspace, `planif/${id}.md`, text)
  // The clock is on: the test writes the notes that fall due on its tick (their time depends on the hour it runs).
  return `${yaml}\nschedule:\n  enabled: true\n`
}
