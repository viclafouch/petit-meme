import { afterEach, describe, expect, it, vi } from 'vitest'
import { matchIsVerifiedGooglebot } from '~/server/seo/googlebot.server'

const GOOGLEBOT_IP_RANGES = {
  creationTime: '2026-11-06T15:46:11.000000',
  prefixes: [
    { ipv4Prefix: '192.178.4.0/27' },
    { ipv6Prefix: '2001:4860:4801:10::/64' }
  ]
}

const GOOGLEBOT_USER_AGENT =
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'

const matchIsVerifiedGooglebotFrom = (ip: string) => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json(GOOGLEBOT_IP_RANGES)
  )

  return matchIsVerifiedGooglebot(
    new Headers({ 'user-agent': GOOGLEBOT_USER_AGENT, 'x-real-ip': ip })
  )
}

describe('matchIsVerifiedGooglebot', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should accept an IPv4 address inside a Googlebot range', async () => {
    expect(await matchIsVerifiedGooglebotFrom('192.178.4.31')).toBe(true)
  })

  it('should accept an IPv6 address inside a Googlebot range', async () => {
    expect(await matchIsVerifiedGooglebotFrom('2001:4860:4801:10::abcd')).toBe(
      true
    )
  })

  it('should refuse an address next to a Googlebot range', async () => {
    expect(await matchIsVerifiedGooglebotFrom('192.178.4.32')).toBe(false)
  })

  it('should refuse a value that is not an IP address', async () => {
    expect(await matchIsVerifiedGooglebotFrom('unknown')).toBe(false)
  })
})
