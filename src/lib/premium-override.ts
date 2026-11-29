import { COOKIE_PREMIUM_OVERRIDE_KEY } from '~/constants/cookie'
import { ONE_YEAR_IN_SECONDS } from '~/constants/time'
import { createClientCookie, readCookie } from '~/lib/cookie'

export const PREMIUM_OVERRIDES = ['free', 'premium'] as const

export type PremiumOverride = (typeof PREMIUM_OVERRIDES)[number]

export const readPremiumOverride = (): PremiumOverride | null => {
  const value = readCookie(COOKIE_PREMIUM_OVERRIDE_KEY)

  return (
    PREMIUM_OVERRIDES.find((override) => {
      return override === value
    }) ?? null
  )
}

export const writePremiumOverride = (override: PremiumOverride) => {
  createClientCookie(COOKIE_PREMIUM_OVERRIDE_KEY, override, {
    maxAge: ONE_YEAR_IN_SECONDS
  })
}
