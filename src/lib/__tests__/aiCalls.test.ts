import { beforeEach, describe, expect, it, vi } from 'vitest'

const generate = vi.hoisted(() => vi.fn())

// The Firebase AI call is replaced by a spy. The checks, the catch-up, the queue and the log are real.
vi.mock('../ai', () => ({ generate }))

import { checkDeps } from '../checkDeps'
import { runCatchUp } from '../catchUp'
import { checkDraft } from '../draftCheck'
import { getInferenceSnapshot, resetInferenceLog } from '../inferenceLog'

const items = [
  { senderId: 'u1', body: 'what a match', name: 'Alice' },
  { senderId: 'u2', body: 'great goal', name: 'Bruno' },
  { senderId: 'u1', body: 'that was close', name: 'Alice' },
  { senderId: 'u2', body: 'see you at full time', name: 'Bruno' },
]

/** Every counted event is one record, so the session totals add up to the number of events. */
function totalRecorded() {
  const { stats } = getInferenceSnapshot()
  return Object.values(stats).reduce((n, s) => n + s.onDevice + s.cloud + s.notChecked, 0)
}

beforeEach(() => {
  resetInferenceLog()
  generate.mockReset()
})

describe('every call to the AI is recorded in Inference activity', () => {
  it('a send check, a reader check and a catch-up, on-device and in the cloud, each leave one record', async () => {
    generate.mockImplementation(async (route: string, prompt: string) => ({
      text: prompt.includes('catch-up') ? '- P1 and P2 talked about the match' : 'ok',
      source: route === 'cloud' ? 'in_cloud' : 'on_device',
    }))
    await checkDraft('hello', { use: 'on_device' }, checkDeps, 'send_check')
    await checkDraft('hello', { use: 'cloud' }, checkDeps, 'send_check')
    await checkDraft('hello', { use: 'on_device' }, checkDeps, 'read_check')
    await runCatchUp('on_device', items, 'test', checkDeps)
    await runCatchUp('cloud', items, 'test', checkDeps)

    expect(generate).toHaveBeenCalledTimes(5)
    const { events } = getInferenceSnapshot()
    expect(events).toHaveLength(5)
    expect(totalRecorded()).toBe(5)
    for (const e of events) {
      expect(['on_device', 'cloud']).toContain(e.route)
      expect(['send_check', 'read_check', 'catch_up']).toContain(e.purpose)
      expect(typeof e.at).toBe('number')
      expect(e.outcome.kind).toBeTruthy()
    }
  })

  it('a call that fails or comes back unclear is still recorded, as not checked', async () => {
    generate.mockRejectedValueOnce(new Error('network'))
    generate.mockResolvedValueOnce({ text: 'I am not sure', source: 'on_device' })
    generate.mockRejectedValueOnce(new Error('network'))
    await checkDraft('hello', { use: 'on_device' }, checkDeps)
    await checkDraft('hello', { use: 'on_device' }, checkDeps)
    await expect(runCatchUp('on_device', items, 'test', checkDeps)).rejects.toBeTruthy()

    expect(generate).toHaveBeenCalledTimes(3)
    expect(getInferenceSnapshot().events).toHaveLength(3)
    expect(getInferenceSnapshot().stats.send_check.notChecked).toBe(2)
    expect(getInferenceSnapshot().stats.catch_up.notChecked).toBe(1)
  })

  it('a check with no route makes no AI call and is recorded as skipped', async () => {
    await checkDraft('hello', { use: 'none', why: 'no model' }, checkDeps)
    expect(generate).not.toHaveBeenCalled()
    expect(getInferenceSnapshot().events.map((e) => e.route)).toEqual(['skipped'])
  })
})
