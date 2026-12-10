import Fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'

import type { McpServerConfig } from '../src/config.js'
import { registerCallback } from '../src/routes/callback.js'

const peer = (name: string): McpServerConfig => ({
  name,
  url: `https://${name}.example/mcp`,
})

/** A peer set where `settled(name, jobId)` says what each peer confirms. */
const build = async (
  settled: (peerName: string, jobId: string) => boolean,
  names: string[] = ['alfred'],
) => {
  const app = Fastify()
  const fetchImpl = vi.fn(async (url: unknown, init?: { body?: unknown }) => {
    const peerName = new URL(String(url)).hostname.split('.')[0]!
    const jobId = JSON.parse(String(init?.body)).params.arguments.job_id as string
    const text = settled(peerName, jobId) ? 'done' : 'no such job — expired'
    return new Response(JSON.stringify({ result: { content: [{ type: 'text', text }] } }))
  }) as unknown as typeof fetch

  // The test owns the wake signal: `nextWake` resolves when the next wake lands.
  const wakes: string[] = []
  let waiter: (() => void) | undefined
  const runTurn = vi.fn(async (prompt: string) => {
    wakes.push(prompt)
    waiter?.()
  })
  registerCallback(app, { servers: async () => names.map(peer), runTurn, fetchImpl })
  await app.ready()

  const knock = async (from: string, job_id: string) => {
    const code = (await app.inject({ method: 'POST', url: '/callback', payload: { from, job_id } }))
      .statusCode
    expect(code).toBe(202)
  }
  /** Knocks and waits for the wake it must cause. */
  const knockAndWake = async (from: string, job_id: string) => {
    const landed = new Promise<void>((resolve) => {
      waiter = resolve
    })
    await knock(from, job_id)
    await landed
  }
  return { app, wakes, knock, knockAndWake }
}

describe('/callback dedupe key', () => {
  it('a forged knock with a peer’s job id does not mute that peer’s real callback', async () => {
    let real = false
    const { app, wakes, knock, knockAndWake } = await build(() => real)
    // Early/forged: the peer says the job is not settled. It must leave no trace.
    await knock('alfred', 'job-00000042')
    // The sentinel proves the forged chain finished (same steps, started first).
    real = true
    await knockAndWake('alfred', 'job-sentinel')
    expect(wakes).toHaveLength(1)

    await knockAndWake('alfred', 'job-00000042')
    expect(wakes).toHaveLength(2)
    expect(wakes[1]).toContain('job-00000042')
    await app.close()
  })

  it('a replay of a settled job wakes once only', async () => {
    const { app, wakes, knock, knockAndWake } = await build(() => true)
    await knockAndWake('alfred', 'job-00000007')
    await knock('alfred', 'job-00000007')
    await knockAndWake('alfred', 'job-sentinel')
    expect(wakes).toHaveLength(2)
    expect(wakes.filter((w) => w.includes('job-00000007'))).toHaveLength(1)
    await app.close()
  })

  it('two peers settling the same job id each wake the agent', async () => {
    const { app, wakes, knockAndWake } = await build(() => true, ['alfred', 'bruno'])
    await knockAndWake('alfred', 'job-00000001')
    await knockAndWake('bruno', 'job-00000001')
    expect(wakes).toHaveLength(2)
    expect(wakes[0]).toContain('ask_alfred_status')
    expect(wakes[1]).toContain('ask_bruno_status')
    await app.close()
  })

  it('a settled job of one peer is not muted by another peer’s earlier knock', async () => {
    // bruno never settles job-1; alfred does. bruno's knock must not mute alfred's.
    const { app, wakes, knock, knockAndWake } = await build(
      (p) => p === 'alfred',
      ['alfred', 'bruno'],
    )
    await knock('bruno', 'job-00000001')
    await knockAndWake('alfred', 'job-00000001')
    expect(wakes).toHaveLength(1)
    expect(wakes[0]).toContain('ask_alfred_status')
    await app.close()
  })
})

describe('/callback dedupe table bound', () => {
  it('holds at most 1000 entries under a flood of new ids, oldest evicted first', async () => {
    const { app, wakes, knock, knockAndWake } = await build(() => true)
    const id = (n: number) => `job-${String(n).padStart(8, '0')}`
    for (let n = 0; n < 1001; n++) await knockAndWake('alfred', id(n))
    expect(wakes).toHaveLength(1001)

    // The newest is still remembered: a replay wakes nothing.
    await knock('alfred', id(1000))
    // The very oldest was evicted (1001 > 1000): it wakes again.
    await knockAndWake('alfred', id(0))
    expect(wakes).toHaveLength(1002)
    expect(wakes[1001]).toContain(id(0))
    await app.close()
  }, 60_000)

  it('does not evict at exactly 1000 entries', async () => {
    const { app, wakes, knock, knockAndWake } = await build(() => true)
    const id = (n: number) => `job-${String(n).padStart(8, '0')}`
    for (let n = 0; n < 1000; n++) await knockAndWake('alfred', id(n))
    await knock('alfred', id(0)) // still remembered: no wake
    await knockAndWake('alfred', 'job-sentinel')
    expect(wakes).toHaveLength(1001)
    expect(wakes[1000]).toContain('job-sentinel')
    await app.close()
  }, 60_000)
})
