import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { ACTIVITY_PAGE_SCHEMA } from '~/constants/activity'
import type { AuthProviderId } from '~/constants/auth'
import { BAN_REASONS } from '~/constants/ban'
import { HTTP_STATUS } from '~/constants/http'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import type { User } from '~/db/types'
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
  buildUserActivity,
  findLatestIpAddresses,
  orNotFound,
  resolveAuthProvider,
  SUBSCRIPTION_LIST_FIELDS,
  USER_DETAIL_FIELDS,
  USER_LIST_FIELDS
} from '~/server/admin/user/user-record.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import { auth } from '~/server/auth/auth.server'
import { throwUnprocessable, throwWithStatus } from '~/server/http/http.server'
import { sendEmailInBackground } from '~/server/platforms/resend.server'
import { premiumSubscriptionFilter } from '~/server/subscription/subscription.server'

const USERS_DISPLAYED_COUNT = 500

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
