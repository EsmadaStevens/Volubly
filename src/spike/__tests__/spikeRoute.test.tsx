import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Only the routing in App matters here, so every screen is replaced by a label.
vi.mock('../AiSpike', () => ({ default: () => <p>spike page</p> }))
vi.mock('../../components/AuthGate', () => ({ default: () => <p>sign-in gate</p> }))
vi.mock('../../pages/HomePage', () => ({ default: () => <p>home</p> }))
vi.mock('../../pages/RoomPage', () => ({ default: () => <p>room</p> }))
vi.mock('../../pages/WhispersPage', () => ({ default: () => <p>whispers</p> }))
vi.mock('../../pages/WhisperPage', () => ({ default: () => <p>whisper</p> }))
vi.mock('../../lib/background', () => ({ useBackground: () => ({ css: 'none' }) }))

import App from '../../App'

describe('the AI spike page', () => {
  beforeEach(() => {
    window.location.hash = '#spike'
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllEnvs()
    window.location.hash = ''
  })

  it('opens at /#spike in a development build', () => {
    vi.stubEnv('DEV', true)
    render(<App />)
    expect(screen.queryByText('spike page')).not.toBeNull()
  })

  it('is not reachable at /#spike in a production build: the normal sign-in gate shows instead', () => {
    vi.stubEnv('DEV', false)
    render(<App />)
    expect(screen.queryByText('spike page')).toBeNull()
    expect(screen.queryByText('sign-in gate')).not.toBeNull()
  })
})
