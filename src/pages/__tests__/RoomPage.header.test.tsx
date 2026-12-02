import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReadySession } from '../../components/AuthGate'
import type { GhostCheck } from '../../hooks/useGhostCheck'
import { getInferenceSnapshot } from '../../lib/inferenceLog'
import type { RoomView } from '../../types'
import RoomPage from '../RoomPage'

/*
 * Renders the real RoomPage header (static markup) with the hooks that read Firebase or a store
 * with no server snapshot stubbed. It checks the Whispers link is in the header, where it sits, that
 * it is left out of demo rooms and for under_13 accounts, and that the rest of the header is as before.
 */
const mocks = vi.hoisted(() => ({
  useRoom: vi.fn(),
  useMessages: vi.fn(),
  useMessageGuard: vi.fn(),
  useGhostCheck: vi.fn(),
  useWideScreen: vi.fn(),
  useProfiles: vi.fn(),
  useWhispers: vi.fn(),
}))
vi.mock('../../hooks/useRoom', () => ({ useRoom: mocks.useRoom }))
vi.mock('../../hooks/useMessages', () => ({ useMessages: mocks.useMessages }))
vi.mock('../../hooks/useMessageGuard', () => ({ useMessageGuard: mocks.useMessageGuard }))
vi.mock('../../hooks/useGhostCheck', () => ({ useGhostCheck: mocks.useGhostCheck }))
vi.mock('../../hooks/useWideScreen', () => ({ useWideScreen: mocks.useWideScreen }))
vi.mock('../../hooks/useProfiles', () => ({ useProfiles: mocks.useProfiles }))
vi.mock('../../hooks/useWhispers', () => ({ useWhispers: mocks.useWhispers }))
vi.mock('../../lib/firebase', () => ({ db: {}, auth: {} }))
// The catch-up bar reads the inference store with no server snapshot, which a static render cannot do.
vi.mock('../../components/CatchUpBar', () => ({ default: () => null }))

const room: RoomView = {
  id: 'r1',
  type: 'live_room',
  title: 'Match day chat',
  maturityLabel: 'all_ages',
  categories: ['sport'],
  openedAtMs: Date.now() - 60 * 60_000,
  postingParticipantCount: 3,
  createdBy: 'someone',
}

const ghost = {
  snap: getInferenceSnapshot(),
  cloudConsent: false,
  setCloudConsent: () => {},
  progress: null,
  turnOnDevice: async () => {},
  warm: () => {},
  review: async () => {
    throw new Error('not used in a static render')
  },
  warming: false,
  needsWake: () => false,
} as unknown as GhostCheck

const session = (band: ReadySession['ageBand'] = '18_plus'): ReadySession => ({
  uid: 'me',
  profile: { username: 'me_1', avatarSeed: 'm' },
  ageBand: band,
  createdAtMs: Date.now() - 100 * 60_000,
  setProfile: () => {},
})

const render = (band: ReadySession['ageBand'], demo: boolean) =>
  renderToStaticMarkup(<RoomPage roomId="r1" session={session(band)} demo={demo} />)

/** The header is everything between <header ...> and </header>. */
const headerOf = (html: string) => {
  const start = html.indexOf('<header')
  const end = html.indexOf('</header>')
  expect(start).toBeGreaterThanOrEqual(0)
  expect(end).toBeGreaterThan(start)
  return html.slice(start, end)
}

beforeEach(() => {
  for (const m of Object.values(mocks)) m.mockReset()
  mocks.useRoom.mockReturnValue({ status: 'ready', room, expiresAt: {} })
  mocks.useMessages.mockReturnValue({ status: 'ready', messages: [] })
  mocks.useMessageGuard.mockReturnValue(new Map())
  mocks.useGhostCheck.mockReturnValue(ghost)
  mocks.useWideScreen.mockReturnValue(false)
  mocks.useProfiles.mockReturnValue(new Map())
  mocks.useWhispers.mockReturnValue({ state: { status: 'loading' }, retry: () => {} })
})

describe('RoomPage header: the Whispers link', () => {
  it.each(['13_17', '18_plus'] as const)('is in the header of a normal room for a %s account', (band) => {
    const header = headerOf(render(band, false))
    expect(header).toContain('href="#whispers"')
    expect(header).toContain('aria-label="Whispers"')
    expect(mocks.useWhispers).toHaveBeenCalledWith('me')
  })

  it('sits on the right of the "Back to rooms" row, before the room title', () => {
    const header = headerOf(render('18_plus', false))
    const back = header.indexOf('Back to rooms')
    const link = header.indexOf('href="#whispers"')
    const title = header.indexOf('Match day chat')
    expect(back).toBeGreaterThanOrEqual(0)
    expect(link).toBeGreaterThan(back)
    expect(title).toBeGreaterThan(link)
    expect(header).toContain('justify-between')
  })

  it('keeps the header one text line tall in that row: the 44px link is pulled in with -my-3', () => {
    const header = headerOf(render('18_plus', false))
    expect(header).toContain('-my-3')
    expect(header).toContain('min-h-[44px]') // the link keeps its 44px touch target
  })

  it('shows the invite count as a number only, with a generic accessible name', () => {
    const now = Date.now()
    mocks.useWhispers.mockReturnValue({
      state: {
        status: 'ready',
        data: [
          { id: 'a', inviterId: 'them', inviteeId: 'me', status: 'requested', createdAtMs: now - 60_000, acceptedAtMs: null, endedBy: null, inviterSlot: 1, inviteeSlot: null, expiresAt: {} },
          { id: 'b', inviterId: 'other', inviteeId: 'me', status: 'requested', createdAtMs: now - 120_000, acceptedAtMs: null, endedBy: null, inviterSlot: 2, inviteeSlot: null, expiresAt: {} },
        ],
      },
      retry: () => {},
    })
    const header = headerOf(render('18_plus', false))
    expect(header).toContain('aria-label="Whispers, 2 invites"')
    expect(header).toContain('>2<')
    expect(header).not.toContain('them')
    expect(header).not.toContain('other')
  })

  it('is left out of demo rooms, and opens no listener there', () => {
    const html = render('18_plus', true)
    expect(headerOf(html)).not.toContain('#whispers')
    expect(mocks.useWhispers).not.toHaveBeenCalled()
  })

  it('is left out for an under_13 account, and opens no listener', () => {
    const html = render('under_13', false)
    expect(headerOf(html)).not.toContain('#whispers')
    expect(mocks.useWhispers).not.toHaveBeenCalled()
  })
})

describe('RoomPage header: everything else is as before', () => {
  it('still has the back link, the title, the time left, the maturity label and the posted count', () => {
    const header = headerOf(render('18_plus', false))
    expect(header).toContain('href="#"')
    expect(header).toContain('Back to rooms')
    expect(header).toContain('Match day chat')
    expect(header).toContain('All ages')
    expect(header).toContain('3 have posted')
    expect(header).toContain('Delay Shield: off')
  })

  it('a demo room has the same header apart from the link', () => {
    const normal = headerOf(render('18_plus', false))
    const demo = headerOf(render('18_plus', true))
    const strip = (h: string) =>
      h
        .replace(/<div class="-my-3 flex">[\s\S]*?<\/div>/, '')
        .replace(/<span role="status"[\s\S]*?<\/span>/, '')
    expect(strip(demo)).toBe(strip(normal))
  })

  it('the room composer, Ghost-Mode and the message area are still rendered', () => {
    const html = render('18_plus', false)
    expect(html).toContain('aria-label="Message"')
    expect(html).toContain('Ghost-Mode')
    expect(html).toContain('No messages yet. Say something to get it started.')
  })
})
