import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * Wording check for the rooms, sign-up, profile, demo and service-worker files. It fails on any claim
 * that safety-and-claims.md says we must not make. It scans the whole file, so a comment that repeats
 * a banned phrase would fail too: write the true statement instead. (The Ghost-Mode files have their
 * own list in ghostWording.test.ts.)
 */
const FILES = [
  'src/pages/OnboardingPage.tsx',
  'src/pages/HomePage.tsx',
  'src/pages/RoomPage.tsx',
  'src/components/AuthGate.tsx',
  'src/components/RoomCard.tsx',
  'src/components/SortTabs.tsx',
  'src/components/CreateRoomSheet.tsx',
  'src/components/MessageList.tsx',
  'src/components/ProfileSheet.tsx',
  'src/components/DemoTools.tsx',
  'src/hooks/useSession.ts',
  'src/hooks/useRooms.ts',
  'src/hooks/useRoom.ts',
  'src/hooks/useMessages.ts',
  'src/lib/rooms.ts',
  'src/lib/roomSlots.ts',
  'src/lib/roomUtils.ts',
  'src/lib/sendMessage.ts',
  'src/lib/messageUtils.ts',
  'src/lib/profileEdit.ts',
  'src/lib/username.ts',
  'src/lib/demoData.ts',
  'src/lib/discoveryUtils.ts',
  'public/sw.js',
  'public/manifest.webmanifest',
  'index.html',
]

const BANNED: Array<[string, RegExp]> = [
  ['end-to-end encryption', /end[- ]to[- ]end/i],
  ['RAM only / no storage', /\bRAM[- ]only\b|\bno storage\b/i],
  ['zero logs / no logs / zero data', /\bzero[- ](logs?|data)\b|\bno logs\b/i],
  ['IP masked', /\bIP (address )?(is |are )?(masked|hidden)\b/i],
  ['100% protected', /100\s?%/],
  ['hardware verified', /hardware[- ]verified/i],
  ['child-safe', /child[- ]?safe|safe for (children|kids)/i],
  ['no algorithm', /\bno algorithm\b/i],
  ['unbypassable', /unbypassable|cannot be bypassed/i],
]

describe('rooms, sign-up and profile wording against safety-and-claims.md', () => {
  it.each(FILES)('%s makes none of the claims we must not make', (file) => {
    const src = readFileSync(resolve(process.cwd(), file), 'utf8')
    for (const [name, re] of BANNED) expect(src, `${file} mentions "${name}"`).not.toMatch(re)
  })
})
