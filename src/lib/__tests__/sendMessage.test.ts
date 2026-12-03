import fc from 'fast-check'
import type { Timestamp } from 'firebase/firestore'
import { beforeEach, describe, expect, it, vi } from 'vitest'

interface Op {
  kind: 'set' | 'update'
  path: string
  data: Record<string, unknown>
}
interface FakeBatch {
  ops: Op[]
  set(ref: { path: string }, data: Record<string, unknown>): void
  update(ref: { path: string }, data: Record<string, unknown>): void
  commit: ReturnType<typeof vi.fn>
}

const state = vi.hoisted(() => ({
  batches: [] as unknown[],
  /** paths that exist, with their data */
  docs: {} as Record<string, Record<string, unknown>>,
  commits: [] as Array<'ok' | 'denied' | 'unavailable'>,
}))

vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  getDoc: async (ref: { path: string }) => {
    const d = state.docs[ref.path]
    return d ? { exists: () => true, data: () => d } : { exists: () => false }
  },
  increment: (n: number) => ({ sentinel: 'increment', n }),
  serverTimestamp: () => ({ sentinel: 'serverTimestamp' }),
  writeBatch: () => {
    const b: FakeBatch = {
      ops: [],
      set(ref, data) {
        b.ops.push({ kind: 'set', path: ref.path, data })
      },
      update(ref, data) {
        b.ops.push({ kind: 'update', path: ref.path, data })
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

import { sendMessage, type SendInput } from '../sendMessage'

const EXPIRES = { sentinel: 'roomExpiresAt' } as unknown as Timestamp
const input = (over: Partial<SendInput> = {}): SendInput => ({
  roomId: 'r1',
  uid: 'u1',
  messageId: 'msg-1',
  body: '  good game  ',
  roomExpiresAt: EXPIRES,
  openedAtMs: Date.now() - 60_000,
  createdAtMs: Date.now() - 7_200_000,
  lastSentAtMs: null,
  ...over,
})
const batch = (i: number) => state.batches[i] as FakeBatch

beforeEach(() => {
  state.batches.length = 0
  state.docs = {}
  state.commits = []
})

describe('sendMessage: what one send writes', () => {
  it('a first post is one batch of four writes: participant, room count, message, rate limit', async () => {
    const r = await sendMessage(input())
    expect(r).toEqual({ status: 'sent' })
    expect(state.batches).toHaveLength(1)
    expect(batch(0).commit).toHaveBeenCalledTimes(1)
    expect(batch(0).ops.map((o) => `${o.kind} ${o.path}`)).toEqual([
      'set rooms/r1/participants/u1',
      'update rooms/r1',
      'set rooms/r1/messages/msg-1',
      'set rooms/r1/rateLimits/u1',
    ])
    expect(batch(0).ops[1].data).toEqual({ postingParticipantCount: { sentinel: 'increment', n: 1 } })
  })

  it('a later post is one batch of two writes: message and rate limit', async () => {
    state.docs['rooms/r1/participants/u1'] = { userId: 'u1' }
    await sendMessage(input())
    expect(batch(0).ops.map((o) => `${o.kind} ${o.path}`)).toEqual(['set rooms/r1/messages/msg-1', 'set rooms/r1/rateLimits/u1'])
  })

  it('the message carries its own id and a trimmed body, and copies the room expiry unchanged', async () => {
    await sendMessage(input())
    const message = batch(0).ops.find((o) => o.path === 'rooms/r1/messages/msg-1')!
    expect(message.data).toMatchObject({ messageId: 'msg-1', senderId: 'u1', body: 'good game', roomId: 'r1' })
    expect(message.data.expiresAt).toBe(EXPIRES)
  })

  it('the message document id is the id it was given, so a retry targets the same document (property)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.uuid(), async (id) => {
        state.batches.length = 0
        state.docs = { 'rooms/r1/participants/u1': { userId: 'u1' } }
        await sendMessage(input({ messageId: id }))
        expect(batch(0).ops.some((o) => o.path === `rooms/r1/messages/${id}`)).toBe(true)
      }),
      { numRuns: 25 },
    )
  })
})

describe('sendMessage: refusals', () => {
  it('writes nothing to a room that has closed', async () => {
    const r = await sendMessage(input({ openedAtMs: Date.now() - 25 * 3_600_000 }))
    expect(r).toEqual({ status: 'failed', code: 'room_closed' })
    expect(state.batches).toHaveLength(0)
  })

  it('writes nothing for a link in a new account\'s first hour, and says why', async () => {
    const r = await sendMessage(input({ body: 'see www.example.com', createdAtMs: Date.now() - 60_000 }))
    expect(r).toEqual({ status: 'failed', code: 'probation_link' })
    expect(state.batches).toHaveLength(0)
  })

  it('writes nothing inside the 3-second wait', async () => {
    const r = await sendMessage(input({ lastSentAtMs: Date.now() - 1000 }))
    expect(r).toEqual({ status: 'failed', code: 'rate_limited' })
    expect(state.batches).toHaveLength(0)
  })

  it('a refusal for a message that is already stored and ours counts as sent, not as an error', async () => {
    state.docs['rooms/r1/messages/msg-1'] = { senderId: 'u1' }
    state.docs['rooms/r1/participants/u1'] = { userId: 'u1' }
    state.commits = ['denied']
    expect(await sendMessage(input())).toEqual({ status: 'already_sent' })
  })

  it('a refusal with no such message is a plain failure, not a success', async () => {
    state.docs['rooms/r1/participants/u1'] = { userId: 'u1' }
    state.commits = ['denied']
    expect(await sendMessage(input())).toEqual({ status: 'failed', code: 'blocked' })
  })

  it('a stored message from someone else with the same id is not treated as ours', async () => {
    state.docs['rooms/r1/messages/msg-1'] = { senderId: 'someone-else' }
    state.docs['rooms/r1/participants/u1'] = { userId: 'u1' }
    state.commits = ['denied']
    expect(await sendMessage(input())).toEqual({ status: 'failed', code: 'blocked' })
  })
})
