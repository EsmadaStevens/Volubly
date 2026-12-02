import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { whisperView } from '../../lib/__tests__/whisperFixtures'
import { NEW_INVITE_ANNOUNCE } from '../../lib/whisperCopy'
import type { WhisperView } from '../../lib/whisperTypes'
import WhispersLink, { WhispersLinkView } from '../WhispersLink'

// The announcement is driven by an effect that watches the count, so these tests render for real
// (react-dom/client and act), not as static markup.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const mocks = vi.hoisted(() => ({ useWhispers: vi.fn() }))
vi.mock('../../hooks/useWhispers', () => ({ useWhispers: mocks.useWhispers }))
vi.mock('../../lib/firebase', () => ({ db: {}, auth: {} }))

const NOW = Date.now()
const invite = (id: string) => whisperView({ id, inviterId: 'them', inviteeId: 'me', createdAtMs: NOW - 60_000 }, NOW)
const ready = (list: WhisperView[]) => ({ state: { status: 'ready', data: list }, retry: () => {} })
const loading = () => ({ state: { status: 'loading' }, retry: () => {} })

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

function show() {
  act(() => root.render(createElement(WhispersLink, { uid: 'me', ageBand: '18_plus' })))
}
const said = () => container.querySelector('[role="status"]')?.textContent ?? null
const label = () => container.querySelector('a')?.getAttribute('aria-label')

beforeEach(() => {
  mocks.useWhispers.mockReset()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe('WhispersLinkView', () => {
  it('always has a polite status region for screen readers, empty unless something is announced', () => {
    const html = renderToStaticMarkup(<WhispersLinkView pending={0} />)
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain('sr-only')
    expect(html.replace(/<[^>]*>/g, '')).toBe('Whispers')
  })
  it('puts the announcement in the region', () => {
    const html = renderToStaticMarkup(<WhispersLinkView pending={1} announcement="You have a new whisper invite." />)
    expect(html).toContain('>You have a new whisper invite.<')
  })
  it('the badge is a number only', () => {
    const html = renderToStaticMarkup(<WhispersLinkView pending={3} />)
    expect(html).toContain('>3<')
    expect(html).toContain('aria-label="Whispers, 3 invites"')
  })
})

describe('WhispersLink announcement', () => {
  it('says nothing for invites that were already waiting when the list first loads', () => {
    mocks.useWhispers.mockReturnValue(ready([invite('a'), invite('b'), invite('c')]))
    show()
    expect(label()).toBe('Whispers, 3 invites')
    expect(said()).toBe('')
  })

  it('says nothing while the list is still loading, then nothing at the first load', () => {
    mocks.useWhispers.mockReturnValue(loading())
    show()
    expect(said()).toBe('')
    mocks.useWhispers.mockReturnValue(ready([invite('a')]))
    show()
    expect(said()).toBe('')
  })

  it('announces, generically, when the count goes up', () => {
    mocks.useWhispers.mockReturnValue(ready([invite('a')]))
    show()
    expect(said()).toBe('')
    mocks.useWhispers.mockReturnValue(ready([invite('a'), invite('b')]))
    show()
    expect(said()).toBe(NEW_INVITE_ANNOUNCE)
    expect(label()).toBe('Whispers, 2 invites')
    // generic: no name, nothing about who
    expect(container.textContent).not.toContain('them')
    expect(NEW_INVITE_ANNOUNCE).toBe('You have a new whisper invite.')
  })

  it('announces a rise from zero', () => {
    mocks.useWhispers.mockReturnValue(ready([]))
    show()
    mocks.useWhispers.mockReturnValue(ready([invite('a')]))
    show()
    expect(said()).toBe(NEW_INVITE_ANNOUNCE)
  })

  it('clears the announcement when the count falls or stays the same', () => {
    mocks.useWhispers.mockReturnValue(ready([invite('a')]))
    show()
    mocks.useWhispers.mockReturnValue(ready([invite('a'), invite('b')]))
    show()
    expect(said()).toBe(NEW_INVITE_ANNOUNCE)
    mocks.useWhispers.mockReturnValue(ready([invite('a')]))
    show()
    expect(said()).toBe('')
  })

  it('does not announce an invite that was only replaced by another (the count did not rise)', () => {
    mocks.useWhispers.mockReturnValue(ready([invite('a')]))
    show()
    mocks.useWhispers.mockReturnValue(ready([invite('b')]))
    show()
    expect(said()).toBe('')
  })
})
