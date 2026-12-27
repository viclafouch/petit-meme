import { notFound } from '@tanstack/react-router'
import { ACTIVITY_RETENTION_DAYS } from '~/constants/activity'
import { matchIsAuthProviderId } from '~/constants/auth'
import { db } from '~/db/client.server'
import type { Subscription, User } from '~/db/types'
import { buildRetainedActivity } from '~/server/admin/activity/activity.server'
import { SUBSCRIPTION_STATE_FIELDS } from '~/server/subscription/subscription.server'

const USER_IP_LIST_SIZE = 8

export const USER_LIST_FIELDS = [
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

export const SUBSCRIPTION_LIST_FIELDS = [
  ...SUBSCRIPTION_STATE_FIELDS,
  'referenceId'
] as const satisfies (keyof Subscription)[]

export const USER_DETAIL_FIELDS = [
  ...USER_LIST_FIELDS,
  'banReason',
  'createdAt',
  'generationCount'
] as const satisfies (keyof User)[]

export const resolveAuthProvider = (providerId?: string) => {
  return providerId !== undefined && matchIsAuthProviderId(providerId)
    ? providerId
    : 'credential'
}

export const orNotFound = <Row>(row: Row | null) => {
  if (!row) {
    throw notFound()
  }

  return row
}

export const buildUserActivity = (userId: string) => {
  return buildRetainedActivity(ACTIVITY_RETENTION_DAYS).where({ userId })
}

export const findLatestIpAddresses = async (userId: string) => {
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
