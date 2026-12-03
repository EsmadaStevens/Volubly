import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { GhostCheck } from '../../hooks/useGhostCheck'
import { getInferenceSnapshot } from '../../lib/inferenceLog'
import GhostStatus from '../GhostStatus'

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

// Static markup writes an apostrophe as an entity.
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ')

describe('GhostStatus wording', () => {
  const html = text(renderToStaticMarkup(<GhostStatus ghost={ghost} defaultOpen />))

  it('says the cloud check box covers only your own drafts, and a catch-up asks separately', () => {
    expect(html).toContain('The cloud check box covers only your own drafts, never what you read.')
    expect(html).toContain('A catch-up asks you separately before it uses the cloud.')
  })

  it('no longer says the cloud is never used for anything you read', () => {
    expect(html).not.toContain('never to what you read')
  })

  it('says a check that did not finish is not checked, never a pass', () => {
    expect(html).toContain('counted as "not checked", never as a pass')
  })
})
