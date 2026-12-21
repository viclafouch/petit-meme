import { describe, expect, it } from 'vitest'
import { BROWSER_NETWORK_ERRORS } from '~/constants/sentry'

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
