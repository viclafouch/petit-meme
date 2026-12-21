import { PREMIUM_PLAN_PRICING } from '~/constants/plan'
import { formatCentsToEuros } from '~/helpers/number'
import type { Locale } from '~/paraglide/runtime'
import { E2E_LOCALE } from './locales'

export const formatPremiumMonthlyPrice = (locale: Locale = E2E_LOCALE) => {
  return formatCentsToEuros(PREMIUM_PLAN_PRICING.monthly.priceInCents, {
    locale,
    minimumFractionDigits: 2
  })
}
