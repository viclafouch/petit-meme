import type { Stripe } from 'stripe'
import type { BanReason } from '~/constants/ban'
import { SECOND } from '~/constants/time'
import { USER_EMAIL_RECIPIENT_SELECT } from '~/constants/user'
import { prismaClient } from '~/db/client.server'
import type { Prisma, User } from '~/db/generated/prisma/client'
import { AccountBannedEmail } from '~/emails/account-banned-email'
import { emailSubjects } from '~/emails/subjects'
import { matchIsPremiumSubscriptionStatus } from '~/helpers/subscription'
import { adminLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import {
  logAuditAction,
  type AuditAction
} from '~/server/admin/audit/audit.server'
import { throwNotFound } from '~/server/http/http.server'
import { sendEmailInBackground } from '~/server/platforms/resend.server'
import { getStripeClient } from '~/server/platforms/stripe.server'

const TARGET_USER_SELECT = {
  ...USER_EMAIL_RECIPIENT_SELECT,
  role: true,
  banned: true,
  stripeCustomerId: true
} as const satisfies Prisma.UserSelect

type RecordUserActionParams = {
  action: AuditAction
  adminId: string
  userId: string
  message: string
  banReason?: BanReason
}

type CancelSubscriptionAndNotifyBanParams = {
  bannedUser: Pick<User, 'email' | 'name' | 'locale' | 'stripeCustomerId'>
  banReason: BanReason
}

export const findTargetUser = async (userId: string) => {
  const user = await prismaClient.user.findUnique({
    where: { id: userId },
    select: TARGET_USER_SELECT
  })

  if (!user) {
    return throwNotFound('Utilisateur introuvable')
  }

  return user
}

export const recordUserAction = ({
  action,
  adminId,
  userId,
  message,
  banReason
}: RecordUserActionParams) => {
  logAuditAction({
    action,
    actingAdminId: adminId,
    targetId: userId,
    targetType: 'user',
    metadata: banReason === undefined ? undefined : { banReason }
  })

  adminLogger.info({ userId, adminId, banReason }, message)
}

const STRIPE_TIMEOUT_SECONDS = 10

const STRIPE_CALL_LIMITS = {
  timeout: STRIPE_TIMEOUT_SECONDS * SECOND,
  maxNetworkRetries: 1
} as const satisfies Stripe.RequestOptions

type BannedSubscriptionOutcome = 'none' | 'ending' | 'failed'

const cancelPremiumSubscription = async (
  stripeCustomerId: string | null
): Promise<BannedSubscriptionOutcome> => {
  if (!stripeCustomerId) {
    return 'none'
  }

  try {
    const subscriptions = await getStripeClient().subscriptions.list(
      { customer: stripeCustomerId },
      STRIPE_CALL_LIMITS
    )

    const premiumSubscription = subscriptions.data.find((subscription) => {
      return matchIsPremiumSubscriptionStatus(subscription.status)
    })

    if (!premiumSubscription) {
      return 'none'
    }

    await getStripeClient().subscriptions.update(
      premiumSubscription.id,
      { cancel_at_period_end: true },
      STRIPE_CALL_LIMITS
    )

    return 'ending'
  } catch (error) {
    captureWithFeature(error, 'admin-ban')
    adminLogger.error(
      { error, stripeCustomerId },
      'Failed to cancel Stripe subscription on ban'
    )

    return 'failed'
  }
}

export const cancelSubscriptionAndNotifyBan = async ({
  bannedUser,
  banReason
}: CancelSubscriptionAndNotifyBanParams) => {
  const subscriptionOutcome = await cancelPremiumSubscription(
    bannedUser.stripeCustomerId
  )

  sendEmailInBackground({
    to: bannedUser.email,
    subject: emailSubjects[bannedUser.locale].accountBanned,
    react: AccountBannedEmail({
      username: bannedUser.name,
      banReason,
      hasActiveSubscription: subscriptionOutcome === 'ending',
      locale: bannedUser.locale
    }),
    logMessage: 'Sending ban notification email'
  })

  return subscriptionOutcome
}
