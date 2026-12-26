import { ACTIVITY_RETENTION_DAYS } from '~/constants/activity'
import { matchIsAuthProviderId } from '~/constants/auth'
import type { Prisma } from '~/db/generated/prisma/client'
import { buildRetainedActivityWhere } from '~/server/admin/activity/activity.server'
import { SUBSCRIPTION_STATE_SELECT } from '~/server/subscription/subscription.server'

export const USER_LIST_SELECT = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  image: true,
  role: true,
  banned: true,
  lastActiveAt: true,
  premiumGrantedAt: true
} as const satisfies Prisma.UserSelect

export const SUBSCRIPTION_LIST_SELECT = {
  ...SUBSCRIPTION_STATE_SELECT,
  referenceId: true
} as const satisfies Prisma.SubscriptionSelect

export const USER_DETAIL_SELECT = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  image: true,
  role: true,
  banned: true,
  banReason: true,
  createdAt: true,
  lastActiveAt: true,
  generationCount: true,
  premiumGrantedAt: true
} as const satisfies Prisma.UserSelect

export const resolveAuthProvider = (providerId?: string) => {
  return providerId !== undefined && matchIsAuthProviderId(providerId)
    ? providerId
    : 'credential'
}

export const buildUserActivityWhere = (userId: string) => {
  return buildRetainedActivityWhere({ userId }, ACTIVITY_RETENTION_DAYS)
}
