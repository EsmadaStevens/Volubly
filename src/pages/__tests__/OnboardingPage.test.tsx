import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The page imports the account writer, which reaches lib/firebase and starts Firebase.
vi.mock('../../lib/firebase', () => ({ db: {}, auth: {} }))

import OnboardingPage from '../OnboardingPage'

const BLOCK_KEY = 'volubly.signup-blocked'

function screenText(): string {
  render(<OnboardingPage uid="u1" onDone={() => {}} />)
  return (document.body.textContent ?? '').replace(/\s+/g, ' ')
}

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('the age screen is neutral: it never says the cutoff age', () => {
  it('the sign-up form explains what is kept, and names no age', () => {
    const text = screenText()
    expect(text).toContain('We use your date of birth once to set up your account. We keep an age group, not the date.')
    expect(text).not.toContain('13')
    expect(text).not.toMatch(/\baged?\b.*\band over\b/i)
  })

  it('the screen after a refused sign-up keeps its title, says only thanks, and names no age', () => {
    localStorage.setItem(BLOCK_KEY, '1')
    const text = screenText()
    expect(text).toContain("We can't create an account for you right now")
    expect(text).toContain('Thanks for stopping by.')
    expect(text).not.toContain('13')
    expect(text).not.toMatch(/\baged?\b/i)
  })
})
