import type { Subscription } from '@better-auth/stripe'
import { FREE_CAPS } from '~/helpers/cap'
import { m } from '~/paraglide/messages'

export type BillingPeriod = 'monthly' | 'yearly'

export const PREMIUM_PLAN_NAME = 'premium'

export const ALREADY_SUBSCRIBED_ERROR_CODE = 'ALREADY_SUBSCRIBED'

export const STRIPE_BILLING_INTERVALS = [
  'day',
  'week',
  'month',
  'year'
] as const satisfies readonly NonNullable<Subscription['billingInterval']>[]

type PlanPricing = {
  priceInCents: number
}

export type Plan = {
  title: string
  description: string
  pricing: Record<BillingPeriod, PlanPricing>
}

const FREE_PLAN_PRICING = {
  monthly: { priceInCents: 0 },
  yearly: { priceInCents: 0 }
} as const satisfies Record<BillingPeriod, PlanPricing>

export const PREMIUM_PLAN_PRICING = {
  monthly: { priceInCents: 399 },
  yearly: { priceInCents: 2999 }
} as const satisfies Record<BillingPeriod, PlanPricing>

export const WELCOME_OFFER = {
  couponId: 'premium-welcome-month',
  firstMonthPriceInCents: 199,
  discountShare: 0.5
} as const

export const getFreePlan = (): Plan => {
  return {
    title: m.plan_free_title(),
    description: m.plan_free_description({ cap: FREE_CAPS.export }),
    pricing: FREE_PLAN_PRICING
  }
}

export const getPremiumPlan = (): Plan => {
  return {
    title: m.plan_premium_title(),
    description: m.plan_premium_description(),
    pricing: PREMIUM_PLAN_PRICING
  }
}

export const getPremiumBenefits = () => {
  return [
    m.premium_benefit_exports(),
    m.premium_benefit_watermark(),
    m.premium_benefit_sound(),
    m.premium_benefit_caps()
  ]
}

export const getBillingPeriodLabel = (period: BillingPeriod) => {
  if (period === 'monthly') {
    return m.pricing_per_month()
  }

  return m.pricing_per_year()
}

export const ANNUAL_DISCOUNT_PERCENT = 37

export const PREMIUM_REMINDER_STORAGE_KEY = 'premium-reminder-dismissed-at'
