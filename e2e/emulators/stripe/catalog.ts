import { Stripe } from 'stripe'
import { CENTS_PER_EURO } from '~/constants/number'
import { E2E_ENV } from '../../env'
import { ACCOUNT_CURRENCY } from './account'

type ProductSeed = {
  id: string
  name: string
  created: number
}

type PriceSeed = {
  id: string
  product: ProductSeed
  unitAmount: number
  interval: Stripe.Price.Recurring.Interval
  created: number
}

const PREMIUM_PRODUCT = {
  id: 'prod_e2e_premium',
  name: 'Petit Meme Premium',
  created: 1_735_689_600
} as const satisfies ProductSeed

const PREMIUM_MONTHLY_CENTS = 399
const PREMIUM_YEARLY_CENTS = 2999

const WELCOME_COUPON = {
  id: 'premium-welcome-month',
  object: 'coupon',
  amount_off: 200,
  created: PREMIUM_PRODUCT.created,
  currency: ACCOUNT_CURRENCY,
  duration: 'once',
  duration_in_months: null,
  livemode: false,
  max_redemptions: null,
  metadata: {},
  name: 'Premier mois à 1,99 €',
  percent_off: null,
  redeem_by: null,
  times_redeemed: 0,
  valid: true
} as const satisfies Stripe.Coupon

const SEEDED_PRICES = [
  {
    id: E2E_ENV.STRIPE_MONTHLY_PRICE_ID,
    product: PREMIUM_PRODUCT,
    unitAmount: PREMIUM_MONTHLY_CENTS,
    interval: 'month',
    created: PREMIUM_PRODUCT.created
  },
  {
    id: E2E_ENV.STRIPE_ANNUAL_PRICE_ID,
    product: PREMIUM_PRODUCT,
    unitAmount: PREMIUM_YEARLY_CENTS,
    interval: 'year',
    created: PREMIUM_PRODUCT.created
  }
] as const satisfies readonly PriceSeed[]

const toProduct = ({ id, name, created }: ProductSeed) => {
  return {
    id,
    object: 'product',
    active: true,
    created,
    default_price: null,
    description: null,
    images: [],
    livemode: false,
    marketing_features: [],
    metadata: {},
    name,
    package_dimensions: null,
    shippable: null,
    statement_descriptor: null,
    tax_code: null,
    tax_details: null,
    type: 'service',
    unit_label: null,
    updated: created,
    url: null
  } satisfies Stripe.Product
}

const toPrice = ({ id, product, unitAmount, interval, created }: PriceSeed) => {
  return {
    id,
    object: 'price',
    active: true,
    billing_scheme: 'per_unit',
    created,
    currency: ACCOUNT_CURRENCY,
    custom_unit_amount: null,
    livemode: false,
    lookup_key: null,
    metadata: {},
    nickname: null,
    product: product.id,
    recurring: {
      interval,
      interval_count: 1,
      meter: null,
      trial_period_days: null,
      usage_type: 'licensed'
    },
    tax_behavior: 'unspecified',
    tiers_mode: null,
    transform_quantity: null,
    type: 'recurring',
    unit_amount: unitAmount,
    unit_amount_decimal: Stripe.Decimal.from(unitAmount)
  } satisfies Stripe.Price
}

export const buildCatalog = () => {
  return {
    products: new Map<string, Stripe.Product>([
      [PREMIUM_PRODUCT.id, toProduct(PREMIUM_PRODUCT)]
    ]),
    coupons: new Map<string, Stripe.Coupon>([
      [WELCOME_COUPON.id, WELCOME_COUPON]
    ]),
    prices: new Map<string, Stripe.Price>(
      SEEDED_PRICES.map((seed) => {
        return [seed.id, toPrice(seed)]
      })
    )
  }
}

export const getProductId = ({ product }: Pick<Stripe.Price, 'product'>) => {
  return typeof product === 'string' ? product : product.id
}

export const getRecurring = (price: Stripe.Price) => {
  if (price.recurring === null) {
    throw new Error(`The Stripe emulator price ${price.id} is not recurring`)
  }

  return price.recurring
}

export const toPlan = (price: Stripe.Price) => {
  const recurring = getRecurring(price)

  return {
    id: price.id,
    object: 'plan',
    active: price.active,
    amount: price.unit_amount,
    amount_decimal: price.unit_amount_decimal,
    billing_scheme: price.billing_scheme,
    created: price.created,
    currency: price.currency,
    interval: recurring.interval,
    interval_count: recurring.interval_count,
    livemode: false,
    metadata: price.metadata,
    meter: null,
    nickname: price.nickname,
    product: price.product,
    tiers_mode: null,
    transform_usage: null,
    trial_period_days: null,
    usage_type: recurring.usage_type
  } satisfies Stripe.Plan
}

export const formatAmount = (
  cents: number,
  currency: string,
  locale = 'en'
) => {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(
    cents / CENTS_PER_EURO
  )
}
