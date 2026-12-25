import { describe, expect, it } from 'vitest'
import {
  AUTOMATED_BROWSER_USER_AGENT,
  BROWSER_NETWORK_ERRORS
} from '~/constants/sentry'

const matchIsIgnored = (message: string) => {
  return BROWSER_NETWORK_ERRORS.some((pattern) => {
    return pattern.test(message)
  })
}

describe('the ignored browser network errors', () => {
  it.each([
    'Load failed',
    'Load failed (www.petit-meme.io)',
    'Failed to fetch (www.petit-meme.io)',
    'NetworkError when attempting to fetch resource. (www.petit-meme.io)'
  ])('should ignore "%s"', (message) => {
    expect(matchIsIgnored(message)).toBe(true)
  })

  it('should keep an error of our own that starts the same way', () => {
    expect(matchIsIgnored('Failed to fetch watermark asset (404)')).toBe(false)
  })
})

describe('the automated browsers that never start Sentry', () => {
  it.each([
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))',
    'meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)'
  ])('should match "%s"', (userAgent) => {
    expect(AUTOMATED_BROWSER_USER_AGENT.test(userAgent)).toBe(true)
  })

  it.each([
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
  ])('should not match "%s"', (userAgent) => {
    expect(AUTOMATED_BROWSER_USER_AGENT.test(userAgent)).toBe(false)
  })
})
