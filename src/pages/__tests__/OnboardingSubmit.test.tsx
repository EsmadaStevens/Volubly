import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const createAccount = vi.hoisted(() => vi.fn(async () => {}))

vi.mock('../../lib/account', () => ({ createAccount }))
vi.mock('../../lib/firebase', () => ({ db: {}, auth: {} }))

import OnboardingPage from '../OnboardingPage'

/** A birth date this many whole years ago (mid-year, so the day never matters). */
function yearsAgo(years: number): string {
  return `${new Date().getFullYear() - years}-06-15`
}

async function signUp(dob: string, onDone = vi.fn()) {
  render(<OnboardingPage uid="u1" onDone={onDone} />)
  const [name] = screen.getAllByRole('textbox') as HTMLInputElement[]
  fireEvent.change(name, { target: { value: 'Valid_Name' } })
  fireEvent.change(document.querySelector('input[type="date"]') as HTMLInputElement, { target: { value: dob } })
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  return onDone
}

beforeEach(() => createAccount.mockClear())
afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('sign-up keeps an age group, never the date of birth', () => {
  it('a teenager is stored as 13_17, and the date does not appear anywhere in what is saved or passed on', async () => {
    const dob = yearsAgo(15)
    const onDone = await signUp(dob)
    await waitFor(() => expect(createAccount).toHaveBeenCalledTimes(1))
    const arg = createAccount.mock.calls[0] as unknown[]
    const saved = arg[0] as Record<string, unknown>
    expect(Object.keys(saved).sort()).toEqual(['ageBand', 'avatarSeed', 'uid', 'username'])
    expect(saved.ageBand).toBe('13_17')
    expect(JSON.stringify(saved)).not.toContain(dob)
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    expect(JSON.stringify(onDone.mock.calls)).not.toContain(dob)
  })

  it('an adult is stored as 18_plus', async () => {
    const dob = yearsAgo(30)
    await signUp(dob)
    await waitFor(() => expect(createAccount).toHaveBeenCalledTimes(1))
    const saved = (createAccount.mock.calls[0] as unknown[])[0] as Record<string, unknown>
    expect(saved.ageBand).toBe('18_plus')
    expect(JSON.stringify(saved)).not.toContain(dob)
  })

  it('a sign-up that would be under 13 saves nothing and shows the plain refusal', async () => {
    await signUp(yearsAgo(10))
    await waitFor(() => expect(screen.queryByText("We can't create an account for you right now")).not.toBeNull())
    expect(createAccount).not.toHaveBeenCalled()
  })
})
