import { prismaClient } from '~/db/client.server'
import { getStripeClient } from '~/server/platforms/stripe.server'
import { STRIPE_TEST_PAYMENT_METHOD } from './constants'

type CreateStripeSubscriptionParams = {
  customerId: string
  priceId: string
  metadata?: Record<string, string>
}

export const createStripeSubscription = async ({
  customerId,
  priceId,
  metadata = {}
}: CreateStripeSubscriptionParams) => {
  const stripeClient = getStripeClient()
  const paymentMethod = await stripeClient.paymentMethods.attach(
    STRIPE_TEST_PAYMENT_METHOD,
    { customer: customerId }
  )

  return stripeClient.subscriptions.create({
    customer: customerId,
    items: [{ price: priceId }],
    default_payment_method: paymentMethod.id,
    metadata
  })
}

const findStripeCustomerId = async (userId: string) => {
  const { stripeCustomerId } = await prismaClient.user.findUniqueOrThrow({
    where: { id: userId },
    select: { stripeCustomerId: true }
  })

  return stripeCustomerId
}

export const getStripeCustomerId = async (userId: string) => {
  const stripeCustomerId = await findStripeCustomerId(userId)

  if (!stripeCustomerId) {
    throw new Error(`${userId} has no Stripe customer`)
  }

  return stripeCustomerId
}

export const findStripeCustomerLocales = async (userId: string) => {
  const stripeCustomerId = await findStripeCustomerId(userId)

  if (!stripeCustomerId) {
    return null
  }

  const customer = await getStripeClient().customers.retrieve(stripeCustomerId)

  return customer.deleted ? null : customer.preferred_locales
}
