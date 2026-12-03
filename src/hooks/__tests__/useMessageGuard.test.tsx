import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DeviceState } from '../../lib/draftCheck'
import { resetInferenceLog, setDeviceState } from '../../lib/inferenceLog'
import type { MessageView } from '../../types'

// Replace only the model call, so the test can see exactly what the reader hook asks for.
vi.mock('../../lib/draftCheck', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/draftCheck')>()),
  checkDraft: vi.fn(),
}))
vi.mock('../../lib/checkDeps', () => ({ checkDeps: { marker: 'deps' } }))

import { checkDraft } from '../../lib/draftCheck'
import { useMessageGuard } from '../useMessageGuard'

const msg = (id: string, senderId: string, body: string): MessageView => ({ id, senderId, body, sentAtMs: 1, pending: false })

beforeEach(() => {
  resetInferenceLog()
  vi.mocked(checkDraft).mockReset()
  vi.mocked(checkDraft).mockResolvedValue({ verdict: 'ok', path: 'on_device', ms: 5, note: '', outcome: 'verdict' })
  // The person has ticked the cloud box and is online: neither may matter to the reader check.
  localStorage.setItem('volubly.cloudCheckConsent', 'yes')
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('useMessageGuard: other people\'s messages stay on this device', () => {
  it('asks only the on-device model, as a reader check, even with cloud consent and a connection', async () => {
    setDeviceState('ready')
    const messages = [
      msg('r-1', 'them', 'good game so far'),
      msg('r-2', 'them', 'what a pass'),
      msg('r-mine', 'me', 'thanks, it was close'),
      msg('r-phone', 'them', 'call me on 0977 123 456'),
      msg('r-link', 'them', 'see https://example.com/x'),
    ]
    renderHook(() => useMessageGuard(messages, 'me'))
    await waitFor(() => expect(checkDraft).toHaveBeenCalledTimes(2))

    for (const call of vi.mocked(checkDraft).mock.calls) {
      expect(call[1]).toEqual({ use: 'on_device' })
      expect(call[3]).toBe('read_check')
    }
    const bodies = vi.mocked(checkDraft).mock.calls.map((c) => c[0]).sort()
    expect(bodies).toEqual(['good game so far', 'what a pass'])
  })

  it('asks no model at all unless the on-device model is ready, whatever the consent or connection', async () => {
    const notReady: DeviceState[] = ['unknown', 'downloadable', 'downloading', 'unavailable']
    for (const [i, device] of notReady.entries()) {
      resetInferenceLog()
      setDeviceState(device)
      const { unmount } = renderHook(() => useMessageGuard([msg(`n-${i}`, 'them', 'hello there')], 'me'))
      await Promise.resolve()
      await new Promise((r) => setTimeout(r, 10))
      expect(checkDraft).not.toHaveBeenCalled()
      unmount()
    }
  })
})
