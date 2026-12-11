import type { Stripe } from 'stripe'
import { stripeLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'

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
