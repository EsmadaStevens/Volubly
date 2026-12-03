import { describe, expect, it } from 'vitest'

/*
 * Source check: the client sets an age band once, when the account is created, and never changes it.
 * (The rules also refuse a change; this keeps the client from even trying.)
 */
const sources = import.meta.glob('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const appFiles = Object.entries(sources).filter(([path]) => !/\/__tests__\/|\.test\.(ts|tsx)$/.test(path))

const WRITE_CALLS = /\b(setDoc|updateDoc|addDoc|batch\.set|batch\.update|writeBatch|runTransaction)\b/

describe('the age band is written once, at sign-up', () => {
  it('only account.ts writes the ageBandLabel field', () => {
    const writers = appFiles.filter(([, src]) => /\bageBandLabel\b/.test(src) && WRITE_CALLS.test(src)).map(([p]) => p)
    expect(writers).toEqual(['/src/lib/account.ts'])
  })

  it('the only other files that name the field only read it', () => {
    const mentions = appFiles.filter(([, src]) => /\bageBandLabel\b/.test(src)).map(([p]) => p).sort()
    expect(mentions).toEqual(['/src/hooks/useSession.ts', '/src/lib/account.ts', '/src/types/index.ts'])
  })

  it('the profile update writes only the name and avatar', () => {
    const src = sources['/src/lib/profileApi.ts']
    expect(src).toMatch(/updateDoc\([^)]*\), \{ username: profile\.username, avatarSeed: profile\.avatarSeed \}\)/)
    expect(src).not.toMatch(/ageBand/)
  })
})
