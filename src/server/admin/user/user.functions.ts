import { z } from 'zod'
import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { ACTIVITY_PAGE_SCHEMA } from '~/constants/activity'
import type { AuthProviderId } from '~/constants/auth'
import { BAN_REASONS } from '~/constants/ban'
import { HTTP_STATUS } from '~/constants/http'
import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
import { AccountUnbannedEmail } from '~/emails/account-unbanned-email'
import { PremiumGrantedEmail } from '~/emails/premium-granted-email'
import { emailSubjects } from '~/emails/subjects'
import { buildSubscriptionInfo, type SubscriptionInfo } from '~/helpers/premium'
import { matchIsUserAdmin, matchIsUserBanned } from '~/helpers/role'
import {
  findActivityRows,
  findActivitySummary
} from '~/server/admin/activity/activity.server'
import {
  cancelSubscriptionAndNotifyBan,
  findTargetUser,
  recordUserAction
} from '~/server/admin/user/user-moderation.server'
import {
  buildUserActivityWhere,
  resolveAuthProvider,
  SUBSCRIPTION_LIST_SELECT,
  USER_DETAIL_SELECT,
  USER_LIST_SELECT
} from '~/server/admin/user/user-record.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import { auth } from '~/server/auth/auth.server'
import { throwUnprocessable, throwWithStatus } from '~/server/http/http.server'
import { sendEmailInBackground } from '~/server/platforms/resend.server'
import { PREMIUM_SUBSCRIPTION_WHERE } from '~/server/subscription/subscription.server'

const USER_IP_LIST_SIZE = 8

const BAN_USER_SCHEMA = z.object({
  userId: z.string(),
  banReason: z.enum(BAN_REASONS)
})

const USER_ACTIVITY_SCHEMA = ACTIVITY_PAGE_SCHEMA.extend({
  userId: z.string()
})

export type AdminUserListItem = Prisma.UserGetPayload<{
  select: typeof USER_LIST_SELECT
}> & {
  provider: AuthProviderId
  subscription: SubscriptionInfo
}

export type AdminUserActivityFilters = z.infer<typeof USER_ACTIVITY_SCHEMA>

export const listAdminUsers = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .handler(async () => {
    const users = await prismaClient.user.findMany({
      select: USER_LIST_SELECT,
      orderBy: { createdAt: 'asc' },
      take: 500
    })

    const userIds = users.map((user) => {
      return user.id
    })

    const [accounts, subscriptions] = await Promise.all([
      prismaClient.account.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, providerId: true }
      }),
      prismaClient.subscription.findMany({
        where: { referenceId: { in: userIds } },
        select: SUBSCRIPTION_LIST_SELECT
      })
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

export const getAdminUser = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .validator(z.string())
  .handler(async ({ data: userId }) => {
    const user = await prismaClient.user.findUnique({
      where: { id: userId },
      select: USER_DETAIL_SELECT
    })

    if (!user) {
      throw notFound()
    }

    const [account, subscriptions, summary, ipGroups] = await Promise.all([
      prismaClient.account.findFirst({
        where: { userId },
        select: { providerId: true }
      }),
      prismaClient.subscription.findMany({
        where: { referenceId: userId },
        select: SUBSCRIPTION_LIST_SELECT
      }),
      findActivitySummary(buildUserActivityWhere(userId)),
      prismaClient.activityEvent.groupBy({
        by: ['ipAddress'],
        where: { userId, ipAddress: { not: null } },
        _count: { _all: true },
        _max: { createdAt: true, country: true },
        orderBy: { _max: { createdAt: 'desc' } },
        take: USER_IP_LIST_SIZE
      })
    ])

    const ipAddresses = ipGroups.flatMap((group) => {
      if (!group.ipAddress) {
        return []
      }

      return [
        {
          ipAddress: group.ipAddress,
          country: group._max.country,
          eventCount: group._count._all,
          lastSeenAt: group._max.createdAt
        }
      ]
    })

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
      where: buildUserActivityWhere(data.userId),
      page: data.page
    })
  })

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

    await auth.api.banUser({
      body: { userId: data.userId, banReason: data.banReason },
      headers: getRequest().headers
    })

    recordUserAction({
      action: 'ban',
      adminId: context.user.id,
      userId: data.userId,
      banReason: data.banReason,
      message: 'User banned by admin'
    })

    const subscriptionOutcome = await cancelSubscriptionAndNotifyBan({
      bannedUser: targetUser,
      banReason: data.banReason
    })

    if (subscriptionOutcome === 'failed') {
      return throwWithStatus(
        HTTP_STATUS.BAD_GATEWAY,
        new Error(
          "Utilisateur banni, mais l'arrêt de son abonnement a échoué : vérifiez-le dans Stripe"
        )
      )
    }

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

    const premiumSubscriptionCount = await prismaClient.subscription.count({
      where: { ...PREMIUM_SUBSCRIPTION_WHERE, referenceId: userId }
    })

    if (premiumSubscriptionCount > 0) {
      return throwUnprocessable('Abonnement payant en cours')
    }

    const { count } = await prismaClient.user.updateMany({
      where: { id: userId, premiumGrantedAt: null },
      data: { premiumGrantedAt: new Date() }
    })

    if (count === 0) {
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
    const { count } = await prismaClient.user.updateMany({
      where: { id: userId, premiumGrantedAt: { not: null } },
      data: { premiumGrantedAt: null }
    })

    if (count === 0) {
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
