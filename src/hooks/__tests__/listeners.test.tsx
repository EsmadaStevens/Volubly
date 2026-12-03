import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({
  /** every listener that was opened, with its unsubscribe spy */
  opened: [] as Array<{ unsubscribe: ReturnType<typeof vi.fn> }>,
  authUnsubscribe: undefined as ReturnType<typeof vi.fn> | undefined,
}))

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  query: (...parts: unknown[]) => ({ parts }),
  where: (...a: unknown[]) => ({ where: a }),
  orderBy: (...a: unknown[]) => ({ orderBy: a }),
  limit: (n: number) => ({ limit: n }),
  limitToLast: (n: number) => ({ limitToLast: n }),
  Timestamp: { fromMillis: (ms: number) => ({ ms }) },
  getDoc: async () => ({ exists: () => false }),
  onSnapshot: () => {
    const unsubscribe = vi.fn()
    fake.opened.push({ unsubscribe })
    return unsubscribe
  },
}))
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: () => {
    fake.authUnsubscribe = vi.fn()
    return fake.authUnsubscribe
  },
  signInAnonymously: async () => {},
}))
vi.mock('../../lib/firebase', () => ({ db: {}, auth: {} }))

import { useMessages } from '../useMessages'
import { useRoom } from '../useRoom'
import { useRooms } from '../useRooms'
import { useSession } from '../useSession'

beforeEach(() => {
  fake.opened.length = 0
  fake.authUnsubscribe = undefined
})
afterEach(cleanup)

describe('every listener is closed when its screen goes away', () => {
  it('useRooms: closed on unmount, and replaced (not stacked) when the order changes', () => {
    const { rerender, unmount } = renderHook(({ order }) => useRooms('18_plus', order), { initialProps: { order: 'newest' as 'newest' | 'ending_soon' } })
    expect(fake.opened).toHaveLength(1)
    rerender({ order: 'ending_soon' })
    expect(fake.opened).toHaveLength(2)
    expect(fake.opened[0].unsubscribe).toHaveBeenCalledTimes(1)
    unmount()
    expect(fake.opened[1].unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('useRoom: closed on unmount, and replaced when another room is opened', () => {
    const { rerender, unmount } = renderHook(({ id }) => useRoom(id), { initialProps: { id: 'r1' } })
    rerender({ id: 'r2' })
    expect(fake.opened).toHaveLength(2)
    expect(fake.opened[0].unsubscribe).toHaveBeenCalledTimes(1)
    unmount()
    expect(fake.opened[1].unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('useMessages: closed on unmount, and replaced when another room is opened', () => {
    const { rerender, unmount } = renderHook(({ id }) => useMessages(id), { initialProps: { id: 'r1' } })
    rerender({ id: 'r2' })
    expect(fake.opened).toHaveLength(2)
    expect(fake.opened[0].unsubscribe).toHaveBeenCalledTimes(1)
    unmount()
    expect(fake.opened[1].unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('useSession: the sign-in listener is closed on unmount', () => {
    const { unmount } = renderHook(() => useSession())
    expect(fake.authUnsubscribe).toBeDefined()
    unmount()
    expect(fake.authUnsubscribe).toHaveBeenCalledTimes(1)
  })
})
