import { isDeepStrictEqual } from 'node:util'
import { serverEnv } from '~/env/server.server'
import { getStripeClient } from '~/server/platforms/stripe.server'
import {
  readStripePriceContract,
  readWelcomeCouponContract
} from './lib/stripe-price-contract'

const checkStripePrices = async () => {
  const stripe = getStripeClient()
  const [prices, coupon] = await Promise.all([
    readStripePriceContract(stripe, {
      monthly: serverEnv.STRIPE_MONTHLY_PRICE_ID,
      yearly: serverEnv.STRIPE_ANNUAL_PRICE_ID
    }),
    readWelcomeCouponContract(stripe)
  ])
  const results = [
    ...prices.map(({ billingPeriod, priceId, expected, actual }) => {
      return { name: `${billingPeriod} (${priceId})`, expected, actual }
    }),
    {
      name: `welcome offer (${coupon.couponId})`,
      expected: coupon.expected,
      actual: coupon.actual
    }
  ]

  const drifts = results.filter(({ expected, actual }) => {
    return !isDeepStrictEqual(expected, actual)
  })

  for (const { name, expected, actual } of results) {
    console.log(
      isDeepStrictEqual(expected, actual)
        ? `✓ ${name}`
        : `✗ ${name}: Stripe holds ${JSON.stringify(actual)}, the catalog expects ${JSON.stringify(expected)}`
    )
  }

  console.log(
    drifts.length === 0
      ? '\nStripe matches the catalog.'
      : `\nStripe drifts from the catalog on ${drifts.length} line(s).`
  )

  process.exit(drifts.length === 0 ? 0 : 1)
}

void checkStripePrices()
