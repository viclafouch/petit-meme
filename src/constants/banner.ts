import {
  COOKIE_LOCALE_BANNER_DISMISSED_KEY,
  COOKIE_OFFER_BANNER_DISMISSED_KEY
} from '~/constants/cookie'
import { WELCOME_OFFER } from '~/constants/plan'

export type BannerDismissal = {
  cookieKey: string
  dismissedValue: string
}

export const LOCALE_BANNER_DISMISSAL = {
  cookieKey: COOKIE_LOCALE_BANNER_DISMISSED_KEY,
  dismissedValue: '1'
} as const satisfies BannerDismissal

export const OFFER_BANNER_DISMISSAL = {
  cookieKey: COOKIE_OFFER_BANNER_DISMISSED_KEY,
  dismissedValue: WELCOME_OFFER.couponId
} as const satisfies BannerDismissal
