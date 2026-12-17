/** The Planif switch's notes on an instance whose clock is off (`schedule.enabled` left at its default). */
import { put } from './_lib.mjs'
import besoinPages from './besoin-pages.mjs'
import { NOTES } from './besoin-planif-interrupteur.mjs'

export { ready, scripts, engine, config } from './besoin-pages.mjs'

export default async function seed(ctx) {
  const yaml = await besoinPages(ctx)
  for (const [id, text] of Object.entries(NOTES)) await put(ctx.workspace, `planif/${id}.md`, text)
  return yaml
}
