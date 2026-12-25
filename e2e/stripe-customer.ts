import { db } from '~/db/client.server'
import { getStripeClient } from '~/server/platforms/stripe.server'

export const findStripeCustomerLocales = async (userId: string) => {
  const { stripeCustomerId } = await db.orm.public.User.whereUnique({
    id: userId
  })
    .select('stripeCustomerId')
    .firstOrThrow()

  if (!stripeCustomerId) {
    return null
  }

  const customer = await getStripeClient().customers.retrieve(stripeCustomerId)

  return customer.deleted ? null : customer.preferred_locales
}
