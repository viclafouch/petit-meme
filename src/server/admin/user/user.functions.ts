import { z } from 'zod'
import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import {
  ACTIVITY_PAGE_SCHEMA,
  ACTIVITY_RETENTION_DAYS
} from '~/constants/activity'
import { matchIsAuthProviderId, type AuthProviderId } from '~/constants/auth'
import { BAN_REASONS, type BanReason } from '~/constants/ban'
import { USER_EMAIL_RECIPIENT_FIELDS } from '~/constants/user'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import type { Subscription, User } from '~/db/types'
import { AccountBannedEmail } from '~/emails/account-banned-email'
import { AccountUnbannedEmail } from '~/emails/account-unbanned-email'
import { PremiumGrantedEmail } from '~/emails/premium-granted-email'
import { emailSubjects } from '~/emails/subjects'
import { buildSubscriptionInfo, type SubscriptionInfo } from '~/helpers/premium'
import { matchIsUserAdmin, matchIsUserBanned } from '~/helpers/role'
import { matchIsPremiumSubscriptionStatus } from '~/helpers/subscription'
import { buildSubscriptionHistory } from '~/helpers/subscription-history'
import { adminLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import {
  buildRetainedActivity,
  findActivityRows,
  findActivitySummary
} from '~/server/admin/activity/activity.server'
import {
  logAuditAction,
  type AuditAction
} from '~/server/admin/audit/audit.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import { auth } from '~/server/auth/auth.server'
import { throwNotFound, throwUnprocessable } from '~/server/http/http.server'
import { sendEmailInBackground } from '~/server/platforms/resend.server'
import {
  fetchCustomerBilling,
  getStripeClient
} from '~/server/platforms/stripe.server'
import {
  premiumSubscriptionFilter,
  SUBSCRIPTION_STATE_FIELDS
} from '~/server/subscription/subscription.server'

const USER_IP_LIST_SIZE = 8

const NO_STRIPE_BILLING = { subscriptions: [], invoices: [] }

const USERS_DISPLAYED_COUNT = 500

const USER_LIST_FIELDS = [
  'id',
  'name',
  'email',
  'emailVerified',
  'image',
  'role',
  'banned',
  'lastActiveAt',
  'premiumGrantedAt'
] as const satisfies (keyof User)[]

const SUBSCRIPTION_LIST_FIELDS = [
  ...SUBSCRIPTION_STATE_FIELDS,
  'referenceId'
] as const satisfies (keyof Subscription)[]

const USER_DETAIL_FIELDS = [
  ...USER_LIST_FIELDS,
  'banReason',
  'createdAt',
  'generationCount'
] as const satisfies (keyof User)[]

const TARGET_USER_FIELDS = [
  ...USER_EMAIL_RECIPIENT_FIELDS,
  'role',
  'banned',
  'stripeCustomerId'
] as const satisfies (keyof User)[]

const BAN_USER_SCHEMA = z.object({
  userId: z.string(),
  banReason: z.enum(BAN_REASONS)
})

const USER_ACTIVITY_SCHEMA = ACTIVITY_PAGE_SCHEMA.extend({
  userId: z.string()
})

export type AdminUserListItem = Pick<
  User,
  (typeof USER_LIST_FIELDS)[number]
> & {
  provider: AuthProviderId
  subscription: SubscriptionInfo
}

export type AdminUserActivityFilters = z.infer<typeof USER_ACTIVITY_SCHEMA>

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

const resolveAuthProvider = (providerId?: string) => {
  return providerId !== undefined && matchIsAuthProviderId(providerId)
    ? providerId
    : 'credential'
}

const buildUserActivity = (userId: string) => {
  return buildRetainedActivity(ACTIVITY_RETENTION_DAYS).where({ userId })
}

const findLatestIpAddresses = async (userId: string) => {
  const { activity_event: activityEvent } = db.sql.public
  const rows = await db.query(
    activityEvent
      .select((event, fns) => {
        return {
          ipAddress: event.ip_address,
          country: fns.max(event.country),
          eventCount: fns.count(),
          lastSeenAt: fns.max(event.created_at)
        }
      })
      .where((event, fns) => {
        return fns.and(
          fns.eq(event.user_id, userId),
          fns.ne(event.ip_address, null)
        )
      })
      .groupBy((event) => {
        return event.ip_address
      })
      .orderBy(
        (event, fns) => {
          return fns.max(event.created_at)
        },
        { direction: 'desc' }
      )
      .limit(USER_IP_LIST_SIZE)
      .build()
  )

  return rows.flatMap(({ ipAddress, ...group }) => {
    return ipAddress ? [{ ipAddress, ...group }] : []
  })
}

const findTargetUser = async (userId: string) => {
  const user = await db.orm.public.User.whereUnique({ id: userId })
    .select(...TARGET_USER_FIELDS)
    .first()

  if (!user) {
    return throwNotFound('Utilisateur introuvable')
  }

  return user
}

const recordUserAction = ({
  action,
  adminId,
  userId,
  message,
  banReason
}: RecordUserActionParams) => {
  void logAuditAction({
    action,
    actingAdminId: adminId,
    targetId: userId,
    targetType: 'user',
    metadata: banReason === undefined ? undefined : { banReason }
  })

  adminLogger.info({ userId, adminId, banReason }, message)
}

const cancelPremiumSubscription = async (stripeCustomerId: string | null) => {
  if (!stripeCustomerId) {
    return false
  }

  try {
    const subscriptions = await getStripeClient().subscriptions.list({
      customer: stripeCustomerId
    })

    const premiumSubscription = subscriptions.data.find((subscription) => {
      return matchIsPremiumSubscriptionStatus(subscription.status)
    })

    if (!premiumSubscription) {
      return false
    }

    await getStripeClient().subscriptions.update(premiumSubscription.id, {
      cancel_at_period_end: true
    })

    return true
  } catch (error) {
    captureWithFeature(error, 'admin-ban')
    adminLogger.error(
      { error, stripeCustomerId },
      'Failed to cancel Stripe subscription on ban'
    )

    return false
  }
}

const cancelSubscriptionAndNotifyBan = async ({
  bannedUser,
  banReason
}: CancelSubscriptionAndNotifyBanParams) => {
  const hasActiveSubscription = await cancelPremiumSubscription(
    bannedUser.stripeCustomerId
  )

  sendEmailInBackground({
    to: bannedUser.email,
    subject: emailSubjects[bannedUser.locale].accountBanned,
    react: AccountBannedEmail({
      username: bannedUser.name,
      banReason,
      hasActiveSubscription,
      locale: bannedUser.locale
    }),
    logMessage: 'Sending ban notification email'
  })
}

export const listAdminUsers = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .handler(async () => {
    const users = await db.orm.public.User.select(...USER_LIST_FIELDS)
      .orderBy((user) => {
        return user.createdAt.asc()
      })
      .limit(USERS_DISPLAYED_COUNT)
      .all()

    const userIds = users.map((user) => {
      return user.id
    })

    const [accounts, subscriptions] = await Promise.all([
      db.orm.public.Account.where((account) => {
        return account.userId.in(userIds)
      })
        .select('userId', 'providerId')
        .all(),
      db.orm.public.Subscription.where((subscription) => {
        return subscription.referenceId.in(userIds)
      })
        .select(...SUBSCRIPTION_LIST_FIELDS)
        .all()
    ])

    const providerByUserId = new Map(
      accounts.map((account) => {
        return [account.userId, account.providerId] as const
      })
    )

    const subscriptionsByUserId = Object.groupBy(
      subscriptions,
      (subscription) => {
        return subscription.referenceId
      }
    )

    return {
      users: users.map((user) => {
        return {
          ...user,
          provider: resolveAuthProvider(providerByUserId.get(user.id)),
          subscription: buildSubscriptionInfo(
            subscriptionsByUserId[user.id] ?? []
          )
        } satisfies AdminUserListItem
      })
    }
  })

const orNotFound = <Row>(row: Row | null) => {
  if (!row) {
    throw notFound()
  }

  return row
}

export const getAdminUser = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .validator(z.string())
  .handler(async ({ data: userId }) => {
    const user = orNotFound(
      await db.orm.public.User.whereUnique({ id: userId })
        .select(...USER_DETAIL_FIELDS)
        .first()
    )

    const [account, subscriptions, summary, ipAddresses] = await Promise.all([
      db.orm.public.Account.where({ userId }).select('providerId').first(),
      db.orm.public.Subscription.where({ referenceId: userId })
        .select(...SUBSCRIPTION_LIST_FIELDS)
        .all(),
      findActivitySummary(buildUserActivity(userId)),
      findLatestIpAddresses(userId)
    ])

    return {
      user,
      provider: resolveAuthProvider(account?.providerId),
      subscription: buildSubscriptionInfo(subscriptions),
      summary,
      ipAddresses
    }
  })

export type AdminUser = Awaited<ReturnType<typeof getAdminUser>>

export const listAdminUserActivity = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .validator(USER_ACTIVITY_SCHEMA)
  .handler(({ data }) => {
    return findActivityRows({
      events: buildUserActivity(data.userId),
      page: data.page
    })
  })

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

export const banUser = createServerFn({ method: 'POST' })
  .middleware([adminRequiredMiddleware])
  .validator(BAN_USER_SCHEMA)
  .handler(async ({ data, context }) => {
    if (data.userId === context.user.id) {
      return throwUnprocessable('Impossible de vous bannir vous-même')
    }

    const targetUser = await findTargetUser(data.userId)

    if (matchIsUserBanned(targetUser)) {
      return throwUnprocessable('Cet utilisateur est déjà banni')
    }

    if (matchIsUserAdmin(targetUser)) {
      return throwUnprocessable('Impossible de bannir un administrateur')
    }

    const { headers } = getRequest()

    await Promise.all([
      auth.api.banUser({
        body: { userId: data.userId, banReason: data.banReason },
        headers
      }),
      auth.api.revokeUserSessions({
        body: { userId: data.userId },
        headers
      })
    ])

    void cancelSubscriptionAndNotifyBan({
      bannedUser: targetUser,
      banReason: data.banReason
    })

    recordUserAction({
      action: 'ban',
      adminId: context.user.id,
      userId: data.userId,
      banReason: data.banReason,
      message: 'User banned by admin'
    })

    return { success: true }
  })

export const unbanUser = createServerFn({ method: 'POST' })
  .middleware([adminRequiredMiddleware])
  .validator(z.string())
  .handler(async ({ data: userId, context }) => {
    const targetUser = await findTargetUser(userId)

    await auth.api.unbanUser({
      body: { userId },
      headers: getRequest().headers
    })

    sendEmailInBackground({
      to: targetUser.email,
      subject: emailSubjects[targetUser.locale].accountUnbanned,
      react: AccountUnbannedEmail({
        username: targetUser.name,
        locale: targetUser.locale
      }),
      logMessage: 'Sending unban notification email'
    })

    recordUserAction({
      action: 'unban',
      adminId: context.user.id,
      userId,
      message: 'User unbanned by admin'
    })

    return { success: true }
  })

export const deleteUser = createServerFn({ method: 'POST' })
  .middleware([adminRequiredMiddleware])
  .validator(z.string())
  .handler(async ({ data: userId, context }) => {
    if (userId === context.user.id) {
      return throwUnprocessable('Impossible de supprimer votre propre compte')
    }

    const targetUser = await findTargetUser(userId)

    if (matchIsUserAdmin(targetUser)) {
      return throwUnprocessable('Impossible de supprimer un administrateur')
    }

    await auth.api.removeUser({
      body: { userId },
      headers: getRequest().headers
    })

    recordUserAction({
      action: 'delete',
      adminId: context.user.id,
      userId,
      message: 'User removed by admin'
    })

    return { success: true }
  })

export const grantPremium = createServerFn({ method: 'POST' })
  .middleware([adminRequiredMiddleware])
  .validator(z.string())
  .handler(async ({ data: userId, context }) => {
    const targetUser = await findTargetUser(userId)

    if (matchIsUserAdmin(targetUser)) {
      return throwUnprocessable('Un administrateur est déjà Premium')
    }

    if (matchIsUserBanned(targetUser)) {
      return throwUnprocessable(
        "Impossible d'offrir Premium à un utilisateur banni"
      )
    }

    const premiumSubscriptionCount = await countRows(
      db.orm.public.Subscription.where({ referenceId: userId }).where(
        premiumSubscriptionFilter
      )
    )

    if (premiumSubscriptionCount > 0) {
      return throwUnprocessable('Abonnement payant en cours')
    }

    const grantedCount = await db.orm.public.User.where({
      id: userId,
      premiumGrantedAt: null
    }).updateAndCount({ premiumGrantedAt: new Date() })

    if (grantedCount === 0) {
      return throwUnprocessable('Premium est déjà offert à cet utilisateur')
    }

    sendEmailInBackground({
      to: targetUser.email,
      subject: emailSubjects[targetUser.locale].premiumGranted,
      react: PremiumGrantedEmail({
        username: targetUser.name,
        locale: targetUser.locale
      }),
      logMessage: 'Sending premium granted email'
    })

    recordUserAction({
      action: 'premium_grant',
      adminId: context.user.id,
      userId,
      message: 'Premium granted by admin'
    })

    return { success: true }
  })

export const revokePremium = createServerFn({ method: 'POST' })
  .middleware([adminRequiredMiddleware])
  .validator(z.string())
  .handler(async ({ data: userId, context }) => {
    const revokedCount = await db.orm.public.User.where({ id: userId })
      .where((user) => {
        return user.premiumGrantedAt.isNotNull()
      })
      .updateAndCount({ premiumGrantedAt: null })

    if (revokedCount === 0) {
      return throwUnprocessable("Premium n'est pas offert à cet utilisateur")
    }

    recordUserAction({
      action: 'premium_revoke',
      adminId: context.user.id,
      userId,
      message: 'Premium revoked by admin'
    })

    return { success: true }
  })
