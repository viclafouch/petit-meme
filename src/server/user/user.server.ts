import { createServerOnlyFn } from '@tanstack/react-start'
import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
import { AccountDeletedEmail } from '~/emails/account-deleted-email'
import { emailSubjects } from '~/emails/subjects'
import { authLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import type { Locale } from '~/paraglide/runtime'
import { sendEmailInBackground } from '~/server/platforms/resend.server'
import { getStripeClient } from '~/server/platforms/stripe.server'
import { updateStripeCustomerLocale } from '~/server/subscription/stripe-customer.server'

export const UNCONFIRMED_SIGN_UP_WHERE = {
  emailVerified: false,
  isAnonymized: false,
  accounts: { every: { providerId: 'credential' } },
  bookmarks: { none: {} }
} as const satisfies Prisma.UserWhereInput

type CleanupUserDataParams = {
  userId: string
  email: string
  name: string
  locale: Locale
}

export const cleanupUserData = createServerOnlyFn(
  async ({ userId, email, name, locale }: CleanupUserDataParams) => {
    authLogger.info({ userId, email }, 'Account deletion cleanup initiated')

    sendEmailInBackground({
      to: email,
      subject: emailSubjects[locale].accountDeleted,
      react: AccountDeletedEmail({ username: name, locale }),
      logMessage: 'Sending account deleted email to',
      idempotencyKey: `account-deleted/${userId}`
    })

    const dbUser = await prismaClient.user.findUnique({
      where: { id: userId },
      select: { stripeCustomerId: true }
    })

    if (dbUser?.stripeCustomerId) {
      try {
        await getStripeClient().customers.del(dbUser.stripeCustomerId)
      } catch (error) {
        captureWithFeature(error, 'delete-account')
        authLogger.warn(
          { error, stripeCustomerId: dbUser.stripeCustomerId, userId },
          'Failed to delete Stripe customer (may already be deleted)'
        )
      }
    }

    await prismaClient.subscription.deleteMany({
      where: { referenceId: userId }
    })

    await prismaClient.adminAuditLog.updateMany({
      where: { targetId: userId },
      data: { targetId: '[deleted]' }
    })
  }
)

type SyncUserLocaleParams = {
  userId: string
  locale: Locale
}

export const syncUserLocale = createServerOnlyFn(
  async ({ userId, locale }: SyncUserLocaleParams) => {
    const user = await prismaClient.user.findUnique({
      where: { id: userId },
      select: { locale: true, stripeCustomerId: true }
    })

    if (!user || user.locale === locale) {
      return
    }

    if (user.stripeCustomerId) {
      const isLocaleGiven = await updateStripeCustomerLocale({
        stripeClient: getStripeClient(),
        customerId: user.stripeCustomerId,
        locale
      })

      if (!isLocaleGiven) {
        return
      }
    }

    await prismaClient.user.update({
      where: { id: userId },
      data: { locale }
    })
  }
)
