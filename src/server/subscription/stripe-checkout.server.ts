import type { Stripe } from 'stripe'
import { type BillingPeriod, WELCOME_OFFER } from '~/constants/plan'
import { stripeLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import {
  matchCanTakeWelcomeOffer,
  type WelcomeOfferCandidate
} from '~/server/subscription/subscription.server'

const MAX_OPEN_CHECKOUT_SESSIONS = 100

type ExpireOpenCheckoutSessionsParams = {
  stripeClient: Stripe
  customerId: string
}

export const expireOpenCheckoutSessions = async ({
  stripeClient,
  customerId
}: ExpireOpenCheckoutSessionsParams) => {
  try {
    const openSessions = await stripeClient.checkout.sessions.list({
      customer: customerId,
      status: 'open',
      limit: MAX_OPEN_CHECKOUT_SESSIONS
    })

    await Promise.allSettled(
      openSessions.data.map((checkoutSession) => {
        return stripeClient.checkout.sessions.expire(checkoutSession.id)
      })
    )
  } catch (error) {
    stripeLogger.error(
      { error, customerId },
      'Failed to expire the open checkouts of the customer'
    )
    captureWithFeature(error, 'stripe-checkout')
  }
}

type BuildWelcomeOfferParams = {
  user: WelcomeOfferCandidate
  billingPeriod: BillingPeriod
}

export const buildWelcomeOfferParams = async ({
  user,
  billingPeriod
}: BuildWelcomeOfferParams): Promise<Stripe.Checkout.SessionCreateParams> => {
  const isOfferDue =
    billingPeriod === 'monthly' && (await matchCanTakeWelcomeOffer(user))

  return isOfferDue ? { discounts: [{ coupon: WELCOME_OFFER.couponId }] } : {}
}
