// The vitest side of the progress report (AD-avancement-1 and 2), a reporter loaded beside junit:
//   --reporter=junit --reporter=./scripts/avancement-vitest.mjs
// « en jeu » when a module is queued, its block when it ends. Vitest sends no end for a module that
// fails to load (collected as failed) nor for one without tests (seen at the end of the run); a
// module killed with its worker reaches no final state and gets no block. The cases come from
// vitest's own JUnit reporter applied to that one module: the names of resultats.xml.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'

import { JUnitReporter } from 'vitest/reporters'

import { cas, enJeu, fini } from './avancement.mjs'

const TERMINES = new Set(['passed', 'failed', 'skipped'])

export default class Avancement {
  ecrits = new Set()

  onInit(ctx) {
    this.ctx = ctx
    this.dossier = mkdtempSync(join(tmpdir(), 'avancement-'))
    this.numero = 0
    // The JUnit reporter logs « JUNIT report written to … » once per module: silence it.
    this.muet = Object.create(ctx)
    const logger = Object.create(ctx.logger)
    Object.defineProperty(logger, 'log', { value: () => {} })
    Object.defineProperty(this.muet, 'logger', { value: logger })
  }

  fichier(module) {
    return relative(this.ctx.config.root, module.moduleId)
  }

  onTestModuleQueued(module) {
    enJeu(this.fichier(module), this.ctx.config.root)
  }

  async onTestModuleCollected(module) {
    if (module.state() === 'failed' && module.children.allTests().next().done) await this.ecrire(module)
  }

  async onTestModuleEnd(module) {
    await this.ecrire(module)
  }

  async onTestRunEnd(modules) {
    for (const module of modules) if (TERMINES.has(module.state())) await this.ecrire(module)
    rmSync(this.dossier, { recursive: true, force: true })
  }

  async ecrire(module) {
    if (this.ecrits.has(module.id)) return
    this.ecrits.add(module.id)
    const sortie = join(this.dossier, `${this.numero++}.xml`)
    const junit = new JUnitReporter({ outputFile: sortie, includeConsoleOutput: false })
    await junit.onInit(this.muet)
    await junit.onFinished([module.task])
    const secondes = (module.diagnostic().duration || 0) / 1000
    fini(this.fichier(module), secondes, cas(readFileSync(sortie, 'utf8')), this.ctx.config.root)
  }
}
