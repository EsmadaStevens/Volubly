import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import WhisperNotice from '../../components/WhisperNotice'
import { WhispersView as View } from '../WhispersPage'

/*
 * Wide-screen layout contract.
 * - The whisper chat uses the same large-screen margin, width and column border as a room's main column.
 *   The room's classes are read from the real RoomPage.tsx source, so the two cannot drift apart unnoticed.
 * - The inbox and the notice screens stay narrow on purpose (a short single-column list or one line of text
 *   would look empty stretched across a desktop).
 */
vi.mock('../../lib/firebase', () => ({ db: {}, auth: {} }))

const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8')
const classStrings = (source: string) => [...source.matchAll(/className="([^"]*)"/g)].map((m) => m[1])
const tokens = (s: string) => s.split(/\s+/).filter(Boolean)

const roomSource = read('src/pages/RoomPage.tsx')
const whisperSource = read('src/pages/WhisperPage.tsx')

// The room's outer wrapper has the page padding; its main column has the border.
const roomOuter = tokens(classStrings(roomSource).find((c) => c.includes('lg:flex') && c.includes('lg:max-w-none'))!)
const roomColumn = tokens(classStrings(roomSource).find((c) => c.includes('min-h-screen') && c.includes('lg:border-x'))!)
// The whisper chat's one container.
const chat = tokens(classStrings(whisperSource).find((c) => c.includes('md:max-w-3xl') && c.includes('min-h-screen'))!)

describe('whisper chat matches the room column on large screens', () => {
  it('found the classes to compare', () => {
    expect(roomOuter.length).toBeGreaterThan(0)
    expect(roomColumn.length).toBeGreaterThan(0)
    expect(chat.length).toBeGreaterThan(0)
  })

  it('uses the same column border as the room', () => {
    const roomBorder = roomColumn.filter((t) => t.startsWith('lg:border'))
    expect(roomBorder).toEqual(['lg:border-x', 'lg:border-line/20'])
    for (const t of roomBorder) expect(chat).toContain(t)
  })

  it('drops the width cap on large screens, as the room does', () => {
    expect(roomOuter).toContain('lg:max-w-none')
    expect(chat).toContain('lg:max-w-none')
  })

  it('has the same outer spacing: the room pads its outer wrapper by N, the chat has the same N as a margin', () => {
    const padding = roomOuter.find((t) => /^lg:px-\d+$/.test(t))
    expect(padding).toBeDefined()
    const n = padding!.replace('lg:px-', '')
    expect(chat).toContain(`lg:mx-${n}`)
    // a margin rather than padding: padding on the bordered element would sit inside the border
    expect(chat.some((t) => /^lg:px-/.test(t))).toBe(false)
  })

  it('keeps its phone and tablet sizes', () => {
    expect(chat).toContain('max-w-md')
    expect(chat).toContain('md:max-w-3xl')
  })
})

describe('the inbox and the notice screens stay narrow', () => {
  const rootTokens = (html: string) => {
    const m = /^<(?:main|div) class="([^"]*)"/.exec(html)
    expect(m).not.toBeNull()
    return tokens(m![1])
  }

  it('a notice screen has its narrow classes and no large-screen width class', () => {
    const t = rootTokens(renderToStaticMarkup(<WhisperNotice title="This whisper has ended." />))
    expect(t).toContain('max-w-md')
    expect(t).toContain('md:max-w-xl')
    expect(t.filter((x) => x.startsWith('lg:'))).toEqual([])
  })

  it('the inbox has its narrow classes and no large-screen width class', () => {
    const html = renderToStaticMarkup(
      <View
        status="loading"
        inbox={{ invites: [], open: [], waiting: [] }}
        uid="me"
        profiles={new Map()}
        nowMs={0}
        actions={{
          accept: async () => ({ ok: true }),
          decline: async () => ({ ok: true }),
          declineBlock: async () => ({ ok: true }),
          cancel: async () => ({ ok: true }),
        }}
        onRetry={() => {}}
        onAccepted={() => {}}
      />,
    )
    const t = rootTokens(html)
    expect(t).toContain('max-w-md')
    expect(t).toContain('md:max-w-xl')
    expect(t.filter((x) => x.startsWith('lg:'))).toEqual([])
  })
})
