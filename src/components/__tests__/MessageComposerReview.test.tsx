import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Timestamp } from 'firebase/firestore'
import type { GhostCheck, Review } from '../../hooks/useGhostCheck'
import { getInferenceSnapshot } from '../../lib/inferenceLog'
import type { ComposerTarget } from '../../lib/whisperTarget'
import MessageComposer from '../MessageComposer'

// The composer imports the room sender, which reaches lib/firebase and starts Firebase.
vi.mock('../../lib/firebase', () => ({ db: {}, auth: {} }))

// A check that found a phone number, so the composer stops and shows the review panel.
const found: Review = {
  plan: { kind: 'review', redactedText: 'call [number hidden]', findingKinds: ['phone'], verdict: null },
  check: { verdict: null, path: 'none', ms: null, note: '', outcome: 'unavailable' },
  redaction: { findings: [{ kind: 'phone', start: 5, end: 15 }], redacted: 'call [number hidden]' },
}

const ghost = {
  snap: getInferenceSnapshot(),
  cloudConsent: false,
  setCloudConsent: () => {},
  progress: null,
  turnOnDevice: async () => {},
  warm: () => {},
  review: async () => found,
  warming: false,
  needsWake: () => false,
} as unknown as GhostCheck

const target: ComposerTarget = {
  preCheck: () => null,
  send: async () => ({ status: 'sent' }),
  explain: () => 'x',
}

async function openReview() {
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'call 0977123456' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  await waitFor(() => expect(screen.getByLabelText('Check before sending')).not.toBeNull())
  return screen.getByLabelText('Check before sending').textContent ?? ''
}

describe('the review panel inside the composer', () => {
  afterEach(cleanup)

  it('a whisper names the other person, not the room', async () => {
    render(<MessageComposer target={target} uid="me" createdAtMs={1} ghost={ghost} />)
    const panel = await openReview()
    expect(panel).toContain('The other person in this whisper would see it.')
    expect(panel).not.toContain('Everyone in the room')
  })

  it('a room still says everyone in the room', async () => {
    render(
      <MessageComposer
        roomId="r1"
        uid="me"
        openedAtMs={Date.now() - 1000}
        expiresAt={{ toMillis: () => Date.now() + 3_600_000 } as unknown as Timestamp}
        createdAtMs={1}
        ghost={ghost}
      />,
    )
    const panel = await openReview()
    expect(panel).toContain('Everyone in the room would see it.')
    expect(panel).not.toContain('whisper')
  })
})
