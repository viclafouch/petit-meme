import type { BannerDismissal } from '~/constants/banner'
import { ONE_YEAR_IN_SECONDS } from '~/constants/time'
import { createClientCookie, readCookie } from '~/lib/cookie'

export const isBannerDismissed = ({
  cookieKey,
  dismissedValue
}: BannerDismissal) => {
  return readCookie(cookieKey) === dismissedValue
}

export const dismissBanner = ({
  cookieKey,
  dismissedValue
}: BannerDismissal) => {
  createClientCookie(cookieKey, dismissedValue, {
    maxAge: ONE_YEAR_IN_SECONDS
  })
}
