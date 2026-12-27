import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { db } from '~/db/client.server'
import { buildSubscriptionHistory } from '~/helpers/subscription-history'
import { orNotFound } from '~/server/admin/user/user-record.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import { fetchCustomerBilling } from '~/server/platforms/stripe.server'

const NO_STRIPE_BILLING = { subscriptions: [], invoices: [] }

export const getAdminUserSubscriptionHistory = createServerFn({
  method: 'GET'
})
  .middleware([adminRequiredMiddleware])
  .validator(z.string())
  .handler(async ({ data: userId }) => {
    const { stripeCustomerId } = orNotFound(
      await db.orm.public.User.whereUnique({ id: userId })
        .select('stripeCustomerId')
        .first()
    )
    const billing = stripeCustomerId
      ? await fetchCustomerBilling(stripeCustomerId)
      : NO_STRIPE_BILLING

    return buildSubscriptionHistory(billing)
  })

export type AdminUserSubscriptionHistory = Awaited<
  ReturnType<typeof getAdminUserSubscriptionHistory>
>
