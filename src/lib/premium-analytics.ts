import { track } from '@vercel/analytics'
import type { BillingPeriod } from '~/constants/plan'

export type PremiumSurface =
  | 'offer-banner'
  | 'export-panel'
  | 'export-cap'
  | 'after-export'
  | 'sound'
  | 'bookmarks'
  | 'studio'
  | 'ai-search'

const PREMIUM_ANALYTICS_EVENTS = {
  invitationShown: 'Premium Invitation Shown',
  linkClicked: 'Premium Link Clicked',
  checkoutStarted: 'Premium Checkout Started'
} as const

export const trackPremiumInvitationShown = (surface: PremiumSurface) => {
  track(PREMIUM_ANALYTICS_EVENTS.invitationShown, { surface })
}

export const trackPremiumLinkClicked = (surface: PremiumSurface) => {
  track(PREMIUM_ANALYTICS_EVENTS.linkClicked, { surface })
}

export const trackPremiumCheckoutStarted = (billingPeriod: BillingPeriod) => {
  track(PREMIUM_ANALYTICS_EVENTS.checkoutStarted, { billingPeriod })
}
