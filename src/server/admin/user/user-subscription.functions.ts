import { z } from 'zod'
import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { prismaClient } from '~/db/client.server'
import { buildSubscriptionHistory } from '~/helpers/subscription-history'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import { fetchCustomerBilling } from '~/server/platforms/stripe.server'

const NO_STRIPE_BILLING = { subscriptions: [], invoices: [] }

export const getAdminUserSubscriptionHistory = createServerFn({
  method: 'GET'
})
  .middleware([adminRequiredMiddleware])
  .validator(z.string())
  .handler(async ({ data: userId }) => {
    const user = await prismaClient.user.findUnique({
      where: { id: userId },
      select: { stripeCustomerId: true }
    })

    if (!user) {
      throw notFound()
    }

    const billing = user.stripeCustomerId
      ? await fetchCustomerBilling(user.stripeCustomerId)
      : NO_STRIPE_BILLING

    return buildSubscriptionHistory(billing)
  })

export type AdminUserSubscriptionHistory = Awaited<
  ReturnType<typeof getAdminUserSubscriptionHistory>
>
