import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import DemoTools from '../DemoTools'

const noop = () => {}

describe('DemoTools banner', () => {
  const html = renderToStaticMarkup(<DemoTools count={3} onChatter={noop} onFlagged={noop} onSpoilers={noop} onClear={noop} />)

  it('says simulated messages stay on your screen, but what you type yourself goes to the real room', () => {
    expect(html).toContain('simulated messages stay on your screen, but anything you type yourself is sent to the real room')
  })

  it('no longer says the demo room writes nothing', () => {
    expect(html).not.toContain('exist only on this screen')
    expect(html).not.toMatch(/nothing is (written|stored)/i)
  })

  it('still shows how many simulated messages there are', () => {
    expect(html).toContain('3 simulated')
  })
})
