import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DeviceState } from '../../lib/draftCheck'
import { resetInferenceLog, setDeviceState } from '../../lib/inferenceLog'
import type { MessageView } from '../../types'

const generate = vi.hoisted(() => vi.fn())

// The model is replaced by a spy. The bar, the plan and the prompt are real.
vi.mock('../../lib/checkDeps', () => ({
  checkDeps: { generate, now: () => Date.now(), record: () => {} },
}))
vi.mock('../../hooks/useProfiles', () => ({
  useProfiles: () =>
    new Map([
      ['u1', { username: 'Alice' }],
      ['u2', { username: 'Bruno' }],
    ]),
}))

import CatchUpBar from '../CatchUpBar'

const many = (n: number): MessageView[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `m${i}`,
    senderId: i % 2 === 0 ? 'u1' : 'u2',
    body: i === 3 ? 'hey @Bruno, what a match' : `message number ${i}`,
    sentAtMs: i,
    pending: false,
  }))

function renderBar(count: number, device: DeviceState) {
  setDeviceState(device)
  render(<CatchUpBar unseen={many(count)} hidden={new Map()} held={new Map()} onJump={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: 'Catch me up' }))
}

beforeEach(() => {
  resetInferenceLog()
  generate.mockReset()
  generate.mockResolvedValue({ text: '- P1 and P2 talked about the match', source: 'in_cloud' })
})
afterEach(cleanup)

describe('CatchUpBar: the cloud is used only after the person taps', () => {
  it('a big backlog online asks first, and nothing is sent while it waits or after Cancel', async () => {
    renderBar(45, 'unavailable')
    expect(screen.queryByText('Use the cloud for this?')).not.toBeNull()
    expect(generate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(generate).not.toHaveBeenCalled()
    expect(screen.queryByText('Use the cloud for this?')).toBeNull()
  })

  it('a small backlog with no model on the device also asks first', () => {
    renderBar(10, 'unavailable')
    expect(screen.queryByText('Use the cloud for this?')).not.toBeNull()
    expect(generate).not.toHaveBeenCalled()
  })

  it('"Send to cloud this time" sends once, with P-codes and no usernames, and the names come back on screen', async () => {
    renderBar(45, 'unavailable')
    fireEvent.click(screen.getByRole('button', { name: 'Send to cloud this time' }))
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1))
    const [route, prompt] = generate.mock.calls[0]
    expect(route).toBe('cloud')
    expect(prompt).not.toMatch(/alice|bruno/i)
    expect(prompt).toContain('@P2')
    await waitFor(() => expect(screen.queryByText('Alice and Bruno talked about the match')).not.toBeNull())
  })

  it('a small backlog with a ready model runs on this device and never asks for the cloud', async () => {
    renderBar(10, 'ready')
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1))
    expect(generate.mock.calls[0][0]).toBe('on_device')
    expect(screen.queryByText('Use the cloud for this?')).toBeNull()
  })
})
