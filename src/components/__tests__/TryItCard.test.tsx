import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TryItBody } from '../TryItCard'

describe('TryItBody', () => {
  it('gives four steps, names the phone route and the whisper invite, and offers a way to dismiss', () => {
    const html = renderToStaticMarkup(<TryItBody onDismiss={() => {}} />)
    expect(html).toContain('Try Volubly in 30 seconds')
    expect(html.match(/<li>/g)).toHaveLength(4)
    expect(html).toContain('Tap someone&#x27;s name in a room to invite them to a one-hour whisper.')
    expect(html).toContain('nobody asked')
    expect(html).toContain('Got it')
    expect(html).toContain('cloud check')
  })
  it('has no dismiss button when none is given', () => {
    expect(renderToStaticMarkup(<TryItBody />)).not.toContain('Got it')
  })
})
