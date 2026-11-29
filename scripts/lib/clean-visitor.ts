import type { BrowserContext } from '@playwright/test'
import {
  ANNOUNCEMENT_BANNER_DISMISSAL,
  LOCALE_BANNER_DISMISSAL
} from '~/constants/banner'
import { CONSENT_COOKIE_KEY, CONSENT_VERSION } from '~/constants/cookie'
import { PREMIUM_REMINDER_STORAGE_KEY } from '~/constants/plan'
import { INSTALL_OFFER_STORAGE_KEY } from '~/constants/pwa'
import type { ConsentState } from '~/helpers/cookie-consent'

type GetCleanVisitorParams = {
  isAnalyticsAccepted: boolean
  now: number
}

type ApplyCleanVisitorParams = {
  context: BrowserContext
  origin: string
  isAnalyticsAccepted: boolean
}

export type CleanVisitor = {
  cookies: { name: string; value: string }[]
  localStorage: Record<string, string>
}

export const getCleanVisitor = ({
  isAnalyticsAccepted,
  now
}: GetCleanVisitorParams): CleanVisitor => {
  const consent = {
    hasConsented: true,
    categories: { necessary: true, analytics: isAnalyticsAccepted },
    consentVersion: CONSENT_VERSION,
    lastUpdated: null
  } satisfies ConsentState
  const dismissals = ANNOUNCEMENT_BANNER_DISMISSAL
    ? [LOCALE_BANNER_DISMISSAL, ANNOUNCEMENT_BANNER_DISMISSAL]
    : [LOCALE_BANNER_DISMISSAL]

  return {
    cookies: [
      { name: CONSENT_COOKIE_KEY, value: JSON.stringify(consent) },
      ...dismissals.map(({ cookieKey, dismissedValue }) => {
        return { name: cookieKey, value: dismissedValue }
      })
    ],
    localStorage: Object.fromEntries(
      [PREMIUM_REMINDER_STORAGE_KEY, INSTALL_OFFER_STORAGE_KEY].map((key) => {
        return [key, String(now)]
      })
    )
  }
}

export const applyCleanVisitor = async ({
  context,
  origin,
  isAnalyticsAccepted
}: ApplyCleanVisitorParams) => {
  const cleanVisitor = getCleanVisitor({ isAnalyticsAccepted, now: Date.now() })

  await context.addCookies(
    cleanVisitor.cookies.map((cookie) => {
      return { ...cookie, url: origin }
    })
  )

  await context.addInitScript((storage) => {
    for (const [key, value] of Object.entries(storage)) {
      localStorage.setItem(key, value)
    }
  }, cleanVisitor.localStorage)
}
