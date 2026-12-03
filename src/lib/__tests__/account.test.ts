import fc from 'fast-check'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AGE_BANDS } from '../../types'

interface Op {
  kind: 'set'
  path: string
  data: Record<string, unknown>
}
interface FakeBatch {
  ops: Op[]
  set(ref: { path: string }, data: Record<string, unknown>): void
  commit: ReturnType<typeof vi.fn>
}

const batches = vi.hoisted(() => [] as unknown[])

// Firestore is replaced by a recorder, so the test can see exactly what would be written.
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  serverTimestamp: () => ({ sentinel: 'serverTimestamp' }),
  writeBatch: () => {
    const b: FakeBatch = {
      ops: [],
      set(ref, data) {
        b.ops.push({ kind: 'set', path: ref.path, data })
      },
      commit: vi.fn(async () => {}),
    }
    batches.push(b)
    return b
  },
}))
vi.mock('../firebase', () => ({ db: {} }))

import { createAccount } from '../account'

beforeEach(() => {
  batches.length = 0
})

describe('createAccount', () => {
  it('writes a private user document and a public profile in one batch, and nothing else', async () => {
    await createAccount({ uid: 'u1', username: 'Valid_1', avatarSeed: 'abc123', ageBand: '13_17' })
    expect(batches).toHaveLength(1)
    const batch = batches[0] as FakeBatch
    expect(batch.commit).toHaveBeenCalledTimes(1)
    expect(batch.ops).toEqual([
      { kind: 'set', path: 'users/u1', data: { createdAt: { sentinel: 'serverTimestamp' }, ageBandLabel: '13_17' } },
      { kind: 'set', path: 'publicProfiles/u1', data: { username: 'Valid_1', avatarSeed: 'abc123' } },
    ])
  })

  it('the public profile never holds more than a username and an avatar, whatever the band (property)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...AGE_BANDS), fc.stringMatching(/^[A-Za-z0-9_]{3,20}$/), async (band, name) => {
        batches.length = 0
        await createAccount({ uid: 'u2', username: name, avatarSeed: 'seed', ageBand: band })
        const ops = (batches[0] as FakeBatch).ops
        const user = ops.find((o) => o.path === 'users/u2')!
        const profile = ops.find((o) => o.path === 'publicProfiles/u2')!
        expect(Object.keys(user.data).sort()).toEqual(['ageBandLabel', 'createdAt'])
        expect(Object.keys(profile.data).sort()).toEqual(['avatarSeed', 'username'])
        expect(user.data.ageBandLabel).toBe(band)
      }),
      { numRuns: 30 },
    )
  })
})
