import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DeviceState } from '../../lib/draftCheck'
import { resetInferenceLog } from '../../lib/inferenceLog'

const device = vi.hoisted(() => ({ state: 'unavailable' as string }))
const generate = vi.hoisted(() => vi.fn())

// The model and the browser are replaced. Everything else (redaction, routing, the check) is real.
vi.mock('../../lib/ai', () => ({
  deviceAvailability: async () => device.state,
  prepareDevice: async () => {},
}))
vi.mock('../../lib/checkDeps', () => ({
  checkDeps: { generate, now: () => Date.now(), record: () => {}, timeoutMs: { on_device: 1000, cloud: 1000 } },
  onDeviceIsCold: () => false,
  warmOnDevice: async () => {},
}))

import { useGhostCheck } from '../useGhostCheck'

async function mount(state: DeviceState, consent: 'yes' | 'no') {
  device.state = state
  localStorage.setItem('volubly.cloudCheckConsent', consent)
  const hook = renderHook(() => useGhostCheck())
  await waitFor(() => expect(hook.result.current.snap.device).toBe(state))
  return hook
}

beforeEach(() => {
  resetInferenceLog()
  generate.mockReset()
  generate.mockImplementation(async (route: string) => ({ text: 'ok', source: route === 'cloud' ? 'in_cloud' : 'on_device' }))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

const phone = fc.stringMatching(/^0[79][0-9]{8}$/)
const word = fc.stringMatching(/^[a-z]{4,8}$/)
const secret = fc.stringMatching(/^[a-z0-9]{8,12}$/)

describe('useGhostCheck.review: what leaves the draft', () => {
  it('never puts a phone number, email, password or key into the cloud prompt (property)', async () => {
    const { result } = await mount('unavailable', 'yes')
    await fc.assert(
      fc.asyncProperty(phone, word, secret, secret, async (num, mail, pw, key) => {
        generate.mockClear()
        const draft = `call ${num} or ${mail}@example.com, password is pw${pw}, key sk-${key}${key}`
        await act(async () => {
          await result.current.review(draft)
        })
        expect(generate).toHaveBeenCalledTimes(1)
        const [route, prompt] = generate.mock.calls[0]
        expect(route).toBe('cloud')
        expect(prompt).not.toContain(num)
        expect(prompt).not.toContain(`${mail}@example.com`)
        expect(prompt).not.toContain(`pw${pw}`)
        expect(prompt).not.toContain(`sk-${key}`)
        expect(prompt).toContain('[number hidden]')
      }),
      { numRuns: 25 },
    )
  })

  it('calls no model without the consent box, when the device has no model', async () => {
    const { result } = await mount('unavailable', 'no')
    let out: Awaited<ReturnType<typeof result.current.review>> | undefined
    await act(async () => {
      out = await result.current.review('hello everyone')
    })
    expect(generate).not.toHaveBeenCalled()
    expect(out?.check.outcome).toBe('unavailable')
    expect(out?.check.verdict).toBeNull()
  })

  it('uses the on-device model, redacted too, when it is ready, even with the box ticked', async () => {
    const { result } = await mount('ready', 'yes')
    await act(async () => {
      await result.current.review('my number is 0977123456')
    })
    expect(generate).toHaveBeenCalledTimes(1)
    const [route, prompt] = generate.mock.calls[0]
    expect(route).toBe('on_device')
    expect(prompt).not.toContain('0977123456')
  })
})
