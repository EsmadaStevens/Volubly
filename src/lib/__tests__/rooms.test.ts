import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ROOM_LIFETIME_MS } from '../../types'

interface Op {
  path: string
  data: Record<string, unknown>
}
interface FakeBatch {
  ops: Op[]
  set(ref: { path: string }, data: Record<string, unknown>): void
  commit: ReturnType<typeof vi.fn>
}

const state = vi.hoisted(() => ({
  batches: [] as unknown[],
  /** slot id -> when it was opened (ms), or absent when the slot does not exist */
  slots: {} as Record<string, number>,
  /** what each commit does, in order; an empty list means every commit succeeds */
  commits: [] as Array<'ok' | 'denied' | 'unavailable'>,
}))

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, name: string) => ({ collectionPath: name }),
  doc: (a: unknown, ...path: string[]) =>
    path.length === 0 ? { id: 'newRoom', path: `${(a as { collectionPath: string }).collectionPath}/newRoom` } : { id: path[path.length - 1], path: path.join('/') },
  getDoc: async (ref: { id: string }) => {
    const at = state.slots[ref.id]
    return at === undefined ? { exists: () => false } : { exists: () => true, data: () => ({ openedAt: { toMillis: () => at } }) }
  },
  serverTimestamp: () => ({ sentinel: 'serverTimestamp' }),
  Timestamp: { fromMillis: (ms: number) => ({ ms }) },
  writeBatch: () => {
    const b: FakeBatch = {
      ops: [],
      set(ref, data) {
        b.ops.push({ path: ref.path, data })
      },
      commit: vi.fn(async () => {
        const next = state.commits.shift() ?? 'ok'
        if (next === 'denied') throw Object.assign(new Error('denied'), { code: 'permission-denied' })
        if (next === 'unavailable') throw Object.assign(new Error('down'), { code: 'unavailable' })
      }),
    }
    state.batches.push(b)
    return b
  },
}))
vi.mock('../firebase', () => ({ db: {} }))

import { createRoom } from '../rooms'
import { RoomLimitError } from '../roomSlots'

const input = { uid: 'u1', type: 'live_room' as const, title: 'Cup final', maturityLabel: 'all_ages' as const, categories: ['sport' as const] }
const batch = (i: number) => state.batches[i] as FakeBatch

beforeEach(() => {
  state.batches.length = 0
  state.slots = {}
  state.commits = []
})

describe('createRoom writes the room and a slot together', () => {
  it('one batch holds the room and one slot, and nothing else', async () => {
    const id = await createRoom(input)
    expect(id).toBe('newRoom')
    expect(state.batches).toHaveLength(1)
    expect(batch(0).commit).toHaveBeenCalledTimes(1)
    expect(batch(0).ops.map((o) => o.path)).toEqual(['rooms/newRoom', 'roomSlots/u1_1'])
    expect(Object.keys(batch(0).ops[0].data).sort()).toEqual(
      ['categories', 'createdBy', 'expiresAt', 'maturityLabel', 'openedAt', 'postingParticipantCount', 'title', 'type'],
    )
    expect(Object.keys(batch(0).ops[1].data).sort()).toEqual(['expiresAt', 'openedAt', 'roomId', 'userId'])
    expect(batch(0).ops[1].data).toMatchObject({ userId: 'u1', roomId: 'newRoom' })
  })

  it('uses the free slot when the other one is still in use', async () => {
    state.slots = { u1_1: Date.now() - 60_000 }
    await createRoom(input)
    expect(batch(0).ops.map((o) => o.path)).toEqual(['rooms/newRoom', 'roomSlots/u1_2'])
  })

  it('at the limit (both rooms still open) it writes nothing and raises the limit error', async () => {
    state.slots = { u1_1: Date.now() - 60_000, u1_2: Date.now() - 3_600_000 }
    await expect(createRoom(input)).rejects.toBeInstanceOf(RoomLimitError)
    expect(state.batches).toHaveLength(0)
  })

  it('a slot that opened more than 24 hours ago counts as free', async () => {
    state.slots = { u1_1: Date.now() - ROOM_LIFETIME_MS - 120_000, u1_2: Date.now() - 60_000 }
    await createRoom(input)
    expect(batch(0).ops.map((o) => o.path)).toEqual(['rooms/newRoom', 'roomSlots/u1_1'])
  })

  it('if the first slot is refused, the other one is tried in a fresh batch', async () => {
    state.commits = ['denied', 'ok']
    const id = await createRoom(input)
    expect(id).toBe('newRoom')
    expect(state.batches).toHaveLength(2)
    expect(batch(0).ops[1].path).toBe('roomSlots/u1_1')
    expect(batch(1).ops[1].path).toBe('roomSlots/u1_2')
  })

  it('any other failure is raised as it is, not turned into the limit error', async () => {
    state.commits = ['unavailable']
    await expect(createRoom(input)).rejects.toMatchObject({ code: 'unavailable' })
    expect(state.batches).toHaveLength(1)
  })
})
