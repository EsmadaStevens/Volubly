import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Firebase itself is replaced. Only the App Check set-up in lib/firebase.ts is under test.
const provider = vi.hoisted(() => ({ recaptcha: vi.fn(), custom: vi.fn() }))

vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }))
vi.mock('firebase/app-check', () => ({
  initializeAppCheck: (_app: unknown, opts: { provider: unknown }) => ({ provider: opts.provider }),
  ReCaptchaEnterpriseProvider: class {
    constructor(key: string) {
      provider.recaptcha(key)
    }
  },
  CustomProvider: class {
    constructor() {
      provider.custom()
    }
  },
}))
vi.mock('firebase/ai', () => ({ getAI: () => ({}), GoogleAIBackend: class {} }))
vi.mock('firebase/auth', () => ({ getAuth: () => ({}) }))
vi.mock('firebase/firestore', () => ({ getFirestore: () => ({}) }))

const flag = () => (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: unknown }).FIREBASE_APPCHECK_DEBUG_TOKEN

async function load() {
  vi.resetModules()
  await import('../firebase')
}

beforeEach(() => {
  delete (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: unknown }).FIREBASE_APPCHECK_DEBUG_TOKEN
  provider.recaptcha.mockClear()
  provider.custom.mockClear()
})
afterEach(() => {
  vi.unstubAllEnvs()
  delete (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: unknown }).FIREBASE_APPCHECK_DEBUG_TOKEN
})

describe('App Check debug token', () => {
  it('in a development build the debug flag is set from the token, or to true when there is no token', async () => {
    vi.stubEnv('DEV', true)
    vi.stubEnv('VITE_APPCHECK_DEBUG_TOKEN', 'dev-token-for-test')
    await load()
    expect(flag()).toBe('dev-token-for-test')

    delete (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: unknown }).FIREBASE_APPCHECK_DEBUG_TOKEN
    vi.stubEnv('VITE_APPCHECK_DEBUG_TOKEN', '')
    await load()
    expect(flag()).toBe(true)
  })

  it('in a production build the debug flag is never set, even if a token is present in the environment', async () => {
    vi.stubEnv('DEV', false)
    vi.stubEnv('VITE_APPCHECK_DEBUG_TOKEN', 'dev-token-for-test')
    await load()
    expect(flag()).toBeUndefined()
  })

  it('production uses reCAPTCHA Enterprise when a site key is set, and no debug provider otherwise', async () => {
    vi.stubEnv('DEV', false)
    vi.stubEnv('VITE_RECAPTCHA_SITE_KEY', 'site-key')
    await load()
    expect(provider.recaptcha).toHaveBeenCalledWith('site-key')
    expect(provider.custom).not.toHaveBeenCalled()
  })
})
