import { PREMIUM_PLAN_NAME } from '~/constants/plan'
import type { Meme, Subscription, User } from '~/db/generated/prisma/client'
import { FREE_CAPS } from '~/helpers/cap'
import { E2E_FILLER_MEMES, E2E_NAMED_MEMES } from './content'

export const E2E_EMAIL_DOMAIN = 'e2e.petitmeme.invalid'
export const E2E_PASSWORD = 'e2e-password-2026'
export const E2E_WRONG_PASSWORD = 'not-the-e2e-password'

type E2eSubscription = Pick<Subscription, 'plan' | 'billingInterval'> &
  Partial<Pick<Subscription, 'status'>>

export type E2eRole = Pick<User, 'id' | 'name' | 'email' | 'emailVerified'> & {
  subscription?: E2eSubscription
  bookmarkedMemeIds?: readonly Meme['id'][]
  providerAvatar?: NonNullable<User['providerAvatar']>
  hasStripeCustomer?: boolean
  role?: 'admin'
  aiSearchCount?: number
  generationCount?: User['generationCount']
}

const MONTHLY_PREMIUM_SUBSCRIPTION = {
  plan: PREMIUM_PLAN_NAME,
  billingInterval: 'month'
} as const satisfies E2eSubscription

const PAYMENT_FAILING_PREMIUM_SUBSCRIPTION = {
  ...MONTHLY_PREMIUM_SUBSCRIPTION,
  status: 'past_due'
} as const satisfies E2eSubscription

const ENDED_PREMIUM_SUBSCRIPTION = {
  ...MONTHLY_PREMIUM_SUBSCRIPTION,
  status: 'canceled'
} as const satisfies E2eSubscription

const LEGACY_ANNUAL_PREMIUM_SUBSCRIPTION = {
  plan: 'premium-annual',
  billingInterval: 'year'
} as const satisfies E2eSubscription

const SELF_SERVED_NON_CATALOGUE_AVATAR_PATH = '/apple-touch-icon.png'

const CAPPED_BOOKMARK_MEME_IDS = E2E_FILLER_MEMES.slice(
  0,
  FREE_CAPS.bookmark
).map((meme) => {
  return meme.id
})

export const E2E_ROLES = {
  creator: {
    id: 'e2e-user-creator',
    name: 'E2E Creator',
    email: `e2e-creator@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    role: 'admin'
  },
  free: {
    id: 'e2e-user-free',
    name: 'E2E Free',
    email: `e2e-free@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  checkout: {
    id: 'e2e-user-checkout',
    name: 'E2E Checkout',
    email: `e2e-checkout+location_fr@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    bookmarkedMemeIds: CAPPED_BOOKMARK_MEME_IDS
  },
  checkoutAnnual: {
    id: 'e2e-user-checkout-annual',
    name: 'E2E Checkout Annual',
    email: `e2e-checkout-annual+location_fr@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  checkoutReturning: {
    id: 'e2e-user-checkout-returning',
    name: 'E2E Checkout Returning',
    email: `e2e-checkout-returning+location_fr@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    subscription: ENDED_PREMIUM_SUBSCRIPTION
  },
  checkoutAfterSignIn: {
    id: 'e2e-user-checkout-after-sign-in',
    name: 'E2E Checkout After Sign In',
    email: `e2e-checkout-after-sign-in+location_fr@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  exportJourney: {
    id: 'e2e-user-export-journey',
    name: 'E2E Export Journey',
    email: `e2e-export-journey@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  checkoutEnglish: {
    id: 'e2e-user-checkout-english',
    name: 'E2E Checkout English',
    email: `e2e-checkout-english+location_fr@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  passwordReset: {
    id: 'e2e-user-password-reset',
    name: 'E2E Password Reset',
    email: `e2e-password-reset@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  deletion: {
    id: 'e2e-user-deletion',
    name: 'E2E Deletion',
    email: `e2e-deletion@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  deletionRefused: {
    id: 'e2e-user-deletion-refused',
    name: 'E2E Deletion Refused',
    email: `e2e-deletion-refused@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  premium: {
    id: 'e2e-user-premium',
    name: 'E2E Premium',
    email: `e2e-premium@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    subscription: MONTHLY_PREMIUM_SUBSCRIPTION
  },
  bookmark: {
    id: 'e2e-user-bookmark',
    name: 'E2E Bookmark',
    email: `e2e-bookmark@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  bookmarkCapped: {
    id: 'e2e-user-bookmark-capped',
    name: 'E2E Bookmark Capped',
    email: `e2e-bookmark-capped@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    bookmarkedMemeIds: CAPPED_BOOKMARK_MEME_IDS
  },
  avatar: {
    id: 'e2e-user-avatar',
    name: 'E2E Avatar',
    email: `e2e-avatar@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  avatarProvider: {
    id: 'e2e-user-avatar-provider',
    name: 'E2E Avatar Provider',
    email: `e2e-avatar-provider@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    providerAvatar: SELF_SERVED_NON_CATALOGUE_AVATAR_PATH
  },
  passwordUpdate: {
    id: 'e2e-user-password-update',
    name: 'E2E Password Update',
    email: `e2e-password-update@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  billingPortal: {
    id: 'e2e-user-billing-portal',
    name: 'E2E Billing Portal',
    email: `e2e-billing-portal@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    subscription: MONTHLY_PREMIUM_SUBSCRIPTION,
    hasStripeCustomer: true
  },
  localeSwitch: {
    id: 'e2e-user-locale-switch',
    name: 'E2E Locale Switch',
    email: `e2e-locale-switch@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    hasStripeCustomer: true
  },
  bookmarks: {
    id: 'e2e-user-bookmarks',
    name: 'E2E Bookmarks',
    email: `e2e-bookmarks@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    bookmarkedMemeIds: [
      E2E_NAMED_MEMES.english.id,
      E2E_NAMED_MEMES.universal.id
    ]
  },
  proposal: {
    id: 'e2e-user-proposal',
    name: 'E2E Proposal',
    email: `e2e-proposal@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  proposalConcurrent: {
    id: 'e2e-user-proposal-concurrent',
    name: 'E2E Proposal Concurrent',
    email: `e2e-proposal-concurrent@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  aiSearch: {
    id: 'e2e-user-ai-search',
    name: 'E2E Ai Search',
    email: `e2e-ai-search@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  aiSearchConcurrent: {
    id: 'e2e-user-ai-search-concurrent',
    name: 'E2E Ai Search Concurrent',
    email: `e2e-ai-search-concurrent@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  aiSearchGlobalCap: {
    id: 'e2e-user-ai-search-global-cap',
    name: 'E2E Ai Search Global Cap',
    email: `e2e-ai-search-global-cap@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    subscription: MONTHLY_PREMIUM_SUBSCRIPTION
  },
  aiSearchNoResults: {
    id: 'e2e-user-ai-search-no-results',
    name: 'E2E Ai Search No Results',
    email: `e2e-ai-search-no-results@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  aiSearchCapped: {
    id: 'e2e-user-ai-search-capped',
    name: 'E2E Ai Search Capped',
    email: `e2e-ai-search-capped@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    aiSearchCount: FREE_CAPS.aiSearch
  },
  aiSearchPremium: {
    id: 'e2e-user-ai-search-premium',
    name: 'E2E Ai Search Premium',
    email: `e2e-ai-search-premium@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    subscription: MONTHLY_PREMIUM_SUBSCRIPTION,
    aiSearchCount: FREE_CAPS.aiSearch
  },
  studio: {
    id: 'e2e-user-studio',
    name: 'E2E Studio',
    email: `e2e-studio@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  studioCapped: {
    id: 'e2e-user-studio-capped',
    name: 'E2E Studio Capped',
    email: `e2e-studio-capped@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    generationCount: FREE_CAPS.generation
  },
  studioPremium: {
    id: 'e2e-user-studio-premium',
    name: 'E2E Studio Premium',
    email: `e2e-studio-premium@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    subscription: MONTHLY_PREMIUM_SUBSCRIPTION,
    generationCount: FREE_CAPS.generation
  },
  premiumPaymentFailing: {
    id: 'e2e-user-premium-payment-failing',
    name: 'E2E Premium Payment Failing',
    email: `e2e-premium-payment-failing@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    subscription: PAYMENT_FAILING_PREMIUM_SUBSCRIPTION
  },
  premiumAnnualLegacy: {
    id: 'e2e-user-premium-annual-legacy',
    name: 'E2E Premium Annual Legacy',
    email: `e2e-premium-annual-legacy@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    subscription: LEGACY_ANNUAL_PREMIUM_SUBSCRIPTION
  },
  session: {
    id: 'e2e-user-session',
    name: 'E2E Session',
    email: `e2e-session@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  billing: {
    id: 'e2e-user-billing',
    name: 'E2E Billing',
    email: `e2e-billing@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    hasStripeCustomer: true
  },
  banned: {
    id: 'e2e-user-banned',
    name: 'E2E Banned',
    email: `e2e-banned@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true,
    hasStripeCustomer: true
  },
  bannedDuringOutage: {
    id: 'e2e-user-banned-during-outage',
    name: 'E2E Banned During Outage',
    email: `e2e-banned-during-outage@${E2E_EMAIL_DOMAIN}`,
    emailVerified: true
  },
  unverified: {
    id: 'e2e-user-unverified',
    name: 'E2E Unverified',
    email: `e2e-unverified@${E2E_EMAIL_DOMAIN}`,
    emailVerified: false
  }
} as const satisfies Record<string, E2eRole>

export type E2eRoleName = keyof typeof E2E_ROLES

export const matchIsE2eRoleName = (name: string): name is E2eRoleName => {
  return Object.hasOwn(E2E_ROLES, name)
}

export const STRIPE_TEST_PAYMENT_METHOD = 'pm_card_visa'

export const STRIPE_OUTAGE_CUSTOMER_ID = 'cus_e2e_outage'
