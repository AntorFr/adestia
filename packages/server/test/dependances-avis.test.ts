import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const lock = JSON.parse(readFileSync(root + 'package-lock.json', 'utf8'))
const server = JSON.parse(readFileSync(root + 'packages/server/package.json', 'utf8'))

const parse = (v: string) => v.replace(/^[^\d]*/, '').split('.').map(Number)
const atLeast = (v: string, min: string) => {
  const a = parse(v)
  const b = parse(min)
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return true
}

const FLOORS: Record<string, string> = { fastify: '5.12.5', zod: '4.6.6', 'prosemirror-view': '1.42.3' }

describe('S9 · paquets de production à avis atteignable', () => {
  for (const [name, min] of Object.entries(FLOORS)) {
    it(`${name} est verrouillé à ${min} au moins, sans copie plus ancienne`, () => {
      const entries = Object.entries(lock.packages as Record<string, { version?: string }>).filter(
        ([k]) => k === `node_modules/${name}` || k.endsWith(`/node_modules/${name}`),
      )
      expect(entries.length).toBeGreaterThan(0)
      for (const [k, v] of entries) {
        expect(v.version, k).toBeTruthy()
        expect(atLeast(v.version!, min), `${k} ${v.version}`).toBe(true)
      }
    })
  }

  it('les déclarations du serveur ne rouvrent pas la plage corrigée', () => {
    expect(atLeast(server.dependencies.fastify, FLOORS.fastify)).toBe(true)
    expect(atLeast(server.dependencies.zod, FLOORS.zod)).toBe(true)
    expect(lock.packages['packages/server'].dependencies.fastify).toBe(server.dependencies.fastify)
  })

  it('la fourche git de micromark-extension-directive reste épinglée', () => {
    expect(lock.packages['node_modules/micromark-extension-directive'].resolved).toContain(
      'AntorFr/micromark-extension-directive.git#',
    )
  })
})
