import type { STRIPE_API_VERSION } from '~/constants/stripe'
import { E2E_ENV } from '../../env'

export const EMULATED_API_VERSION =
  '2026-09-30.endive' satisfies typeof STRIPE_API_VERSION

export const STRIPE_CHANGELOG_URL = 'https://docs.stripe.com/changelog'

export const STRIPE_ORIGIN = E2E_ENV.STRIPE_API_ORIGIN

export const ACCOUNT_COUNTRY = 'FR'

export const ACCOUNT_NAME = 'Petit Meme'

export const ACCOUNT_CURRENCY = 'eur'
