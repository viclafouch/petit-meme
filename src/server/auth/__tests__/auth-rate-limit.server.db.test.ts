import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SECOND } from '~/constants/time'
import { authRateLimitStorage } from '~/server/auth/auth-rate-limit.server'

const KEY = '203.0.113.7|/sign-in/email'
const RULE = { window: 60, max: 3 }
const STARTED_AT = new Date('2026-12-26T10:00:00Z')
const BURST_RULE = { window: 60, max: 12 }
const ALLOWED = { allowed: true, retryAfter: null }

const consume = (rule = RULE, key = KEY) => {
  return authRateLimitStorage.consume(key, rule)
}

const passSeconds = (seconds: number) => {
  vi.setSystemTime(Date.now() + seconds * SECOND)
}

describe('the auth rate limit', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: STARTED_AT })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should allow the requests up to the limit, then refuse with the time left', async () => {
    expect(await consume()).toStrictEqual(ALLOWED)
    expect(await consume()).toStrictEqual(ALLOWED)
    expect(await consume()).toStrictEqual(ALLOWED)

    passSeconds(RULE.window / 2)

    expect(await consume()).toStrictEqual({
      allowed: false,
      retryAfter: RULE.window / 2
    })
  })

  it('should not push the end of the wait back when a refused person insists', async () => {
    await Promise.all([consume(), consume(), consume()])
    passSeconds(RULE.window - 1)

    expect(await consume()).toStrictEqual({ allowed: false, retryAfter: 1 })

    passSeconds(1)

    expect(await consume()).toStrictEqual(ALLOWED)
  })

  it('should answer every request of a burst, and allow exactly the limit', async () => {
    const answers = await Promise.all(
      Array.from({ length: 30 }, () => {
        return consume(BURST_RULE)
      })
    )

    expect(
      answers.filter(({ allowed }) => {
        return allowed
      })
    ).toHaveLength(BURST_RULE.max)
  })

  it('should count each key apart', async () => {
    await Promise.all([consume(), consume(), consume()])

    expect(await consume(RULE, 'another-key')).toStrictEqual(ALLOWED)
  })
})
