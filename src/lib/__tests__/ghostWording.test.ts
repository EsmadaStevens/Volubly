import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Outcome } from '../inferenceLog'
import { resultText } from '../inferenceView'

/*
 * Wording check for the Ghost-Mode files. It fails on any claim that safety-and-claims.md says we
 * must not make, and on any result text that could be read as "safe". It scans the whole file, so a
 * comment that repeats a banned phrase would fail too: write the true statement instead.
 */
const FILES = [
  'src/components/GhostStatus.tsx',
  'src/components/CatchUpBar.tsx',
  'src/components/ReviewPanel.tsx',
  'src/components/DelayControl.tsx',
  'src/components/MessageItem.tsx',
  'src/components/MessageComposer.tsx',
  'src/components/TryItCard.tsx',
  'src/lib/draftCheck.ts',
  'src/lib/messageGuard.ts',
  'src/lib/inferenceView.ts',
  'src/lib/catchUp.ts',
  'src/lib/redact.ts',
  'src/lib/spoiler.ts',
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

describe('Ghost-Mode wording against safety-and-claims.md', () => {
  it.each(FILES)('%s makes none of the claims we must not make', (file) => {
    const src = readFileSync(resolve(process.cwd(), file), 'utf8')
    for (const [name, re] of BANNED) expect(src, `${file} mentions "${name}"`).not.toMatch(re)
  })

  it('no result text for a check that did not finish or did not flag calls anything safe', () => {
    const outcomes: Outcome[] = [
      { kind: 'verdict', verdict: 'ok' },
      { kind: 'verdict', verdict: 'threat' },
      { kind: 'summary', points: 2 },
      { kind: 'unavailable' },
      { kind: 'timeout' },
      { kind: 'busy' },
      { kind: 'unclear' },
      { kind: 'error' },
    ]
    for (const o of outcomes) expect(resultText(o)).not.toMatch(/\b(safe|verified|clean|secure|passed)\b/i)
    for (const o of outcomes.slice(3)) expect(resultText(o)).toMatch(/^Not checked/)
  })
})
