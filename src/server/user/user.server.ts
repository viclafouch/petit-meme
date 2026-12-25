import { and } from '@prisma/orm-postgres/orm-client'
import { createServerOnlyFn } from '@tanstack/react-start'
import { db } from '~/db/client.server'
import type { FilterFields } from '~/db/types'
import { AccountDeletedEmail } from '~/emails/account-deleted-email'
import { emailSubjects } from '~/emails/subjects'
import { authLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import type { Locale } from '~/paraglide/runtime'
import { sendEmailInBackground } from '~/server/platforms/resend.server'
import { getStripeClient } from '~/server/platforms/stripe.server'
import { updateStripeCustomerLocale } from '~/server/subscription/stripe-customer.server'

export const unconfirmedSignUpFilter = (user: FilterFields<'User'>) => {
  return and(
    user.emailVerified.eq(false),
    user.isAnonymized.eq(false),
    user.accounts.every({ providerId: 'credential' }),
    user.bookmarks.none()
  )
}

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

    const dbUser = await db.orm.public.User.whereUnique({ id: userId })
      .select('stripeCustomerId')
      .first()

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

    await db.orm.public.Subscription.where({
      referenceId: userId
    }).deleteAndCount()

    await db.orm.public.AdminAuditLog.where({
      targetId: userId
    }).updateAndCount({ targetId: '[deleted]' })
  }
)

type SyncUserLocaleParams = {
  userId: string
  locale: Locale
}

export const syncUserLocale = createServerOnlyFn(
  async ({ userId, locale }: SyncUserLocaleParams) => {
    const user = await db.orm.public.User.whereUnique({ id: userId })
      .select('locale', 'stripeCustomerId')
      .first()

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

    await db.orm.public.User.where({ id: userId }).updateAndCount({ locale })
  }
)
