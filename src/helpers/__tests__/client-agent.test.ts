import { describe, expect, it } from 'vitest'
import { extractClientAgent } from '~/helpers/client-agent'

const CLAUDE_DESKTOP_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/19.9903.1 Chrome/156.0.8078.129 Safari/537.36 MSIX'
const CHROME_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36'
const IPHONE_SAFARI_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1'
const HEADLESS_CHROME_USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36'

describe('extractClientAgent', () => {
  it('should name the AI app a Chromium build announces', () => {
    expect(extractClientAgent(CLAUDE_DESKTOP_USER_AGENT)).toStrictEqual({
      agent: 'Claude/19.9903.1',
      browser: 'Chrome/156'
    })
  })

  it('should name a plain desktop browser with no agent', () => {
    expect(extractClientAgent(CHROME_USER_AGENT)).toStrictEqual({
      agent: null,
      browser: 'Chrome/158'
    })
  })

  it('should name Safari on an iPhone', () => {
    expect(extractClientAgent(IPHONE_SAFARI_USER_AGENT)).toStrictEqual({
      agent: null,
      browser: 'Safari/19'
    })
  })

  it('should name a headless browser as the agent', () => {
    expect(extractClientAgent(HEADLESS_CHROME_USER_AGENT)).toStrictEqual({
      agent: 'HeadlessChrome/158.0.0.0',
      browser: 'Chrome/158'
    })
  })

  it('should name a script client as the agent', () => {
    expect(extractClientAgent('python-requests/2.33.0')).toStrictEqual({
      agent: 'python-requests/2.33.0',
      browser: null
    })
  })

  it('should name nothing without a user agent', () => {
    expect(extractClientAgent(null)).toStrictEqual({
      agent: null,
      browser: null
    })
  })
})
