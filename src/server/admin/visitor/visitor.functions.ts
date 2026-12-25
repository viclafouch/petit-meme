import { z } from 'zod'
import type { AggregateBuilder } from '@prisma/orm-postgres/orm-client'
import { createServerFn } from '@tanstack/react-start'
import {
  ACTIVITY_IP_RETENTION_DAYS,
  ACTIVITY_PAGE_SCHEMA
} from '~/constants/activity'
import { USER_CONTACT_FIELDS } from '~/constants/user'
import { db } from '~/db/client.server'
import type { Contract } from '~/db/generated/contract'
import {
  buildRetainedActivity,
  findActivityRows,
  findActivitySummary
} from '~/server/admin/activity/activity.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'

const VISITOR_LIST_SIZE = 8

const IP_ADDRESS_MAX_LENGTH = 45

const IP_ADDRESS_SCHEMA = z.string().min(1).max(IP_ADDRESS_MAX_LENGTH)

const buildVisitorActivity = (ipAddress: string) => {
  return buildRetainedActivity(ACTIVITY_IP_RETENTION_DAYS).where({ ipAddress })
}

type VisitorGroup = {
  eventCount: number
  lastSeenAt: Date | null
}

const compareByEventCount = (first: VisitorGroup, second: VisitorGroup) => {
  return second.eventCount - first.eventCount
}

const compareByLastSeen = (first: VisitorGroup, second: VisitorGroup) => {
  return (
    (second.lastSeenAt?.getTime() ?? 0) - (first.lastSeenAt?.getTime() ?? 0)
  )
}

const summarizeGroup = (
  aggregate: AggregateBuilder<Contract, 'ActivityEvent', 'public'>
) => {
  return {
    eventCount: aggregate.count(),
    lastSeenAt: aggregate.max('createdAt')
  }
}

export const getAdminVisitor = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .validator(IP_ADDRESS_SCHEMA)
  .handler(async ({ data: ipAddress }) => {
    const events = buildVisitorActivity(ipAddress)

    const [summary, latestCountry, memeGroups, userAgentGroups, userGroups] =
      await Promise.all([
        findActivitySummary(events),
        events
          .where((event) => {
            return event.country.isNotNull()
          })
          .orderBy((event) => {
            return event.createdAt.desc()
          })
          .select('country')
          .first(),
        events.groupBy('memeId').aggregate(summarizeGroup),
        events.groupBy('userAgent').aggregate(summarizeGroup),
        events.groupBy('userId').aggregate(summarizeGroup)
      ])

    const memeCounts = memeGroups
      .flatMap(({ memeId, ...group }) => {
        return memeId === null ? [] : [{ memeId, ...group }]
      })
      .toSorted(compareByEventCount)
      .slice(0, VISITOR_LIST_SIZE)

    const userAgents = userAgentGroups
      .flatMap(({ userAgent, ...group }) => {
        return userAgent === null ? [] : [{ userAgent, ...group }]
      })
      .toSorted(compareByEventCount)
      .slice(0, VISITOR_LIST_SIZE)

    const userCounts = userGroups
      .flatMap(({ userId, ...group }) => {
        return userId === null ? [] : [{ userId, ...group }]
      })
      .toSorted(compareByLastSeen)
      .slice(0, VISITOR_LIST_SIZE)

    const [memes, users] = await Promise.all([
      db.orm.public.Meme.where((meme) => {
        return meme.id.in(
          memeCounts.map((entry) => {
            return entry.memeId
          })
        )
      })
        .select('id', 'title')
        .all(),
      db.orm.public.User.where((user) => {
        return user.id.in(
          userCounts.map((entry) => {
            return entry.userId
          })
        )
      })
        .select(...USER_CONTACT_FIELDS)
        .all()
    ])

    const memeById = new Map(
      memes.map((meme) => {
        return [meme.id, meme] as const
      })
    )

    const userById = new Map(
      users.map((user) => {
        return [user.id, user] as const
      })
    )

    return {
      ipAddress,
      country: latestCountry?.country ?? null,
      summary,
      memes: memeCounts.flatMap((entry) => {
        const meme = memeById.get(entry.memeId)

        return meme ? [{ meme, eventCount: entry.eventCount }] : []
      }),
      userAgents: userAgents.map(({ userAgent, eventCount }) => {
        return { userAgent, eventCount }
      }),
      users: userCounts.flatMap((entry) => {
        const user = userById.get(entry.userId)

        return user
          ? [
              {
                user,
                eventCount: entry.eventCount,
                lastSeenAt: entry.lastSeenAt
              }
            ]
          : []
      })
    }
  })

export type AdminVisitor = Awaited<ReturnType<typeof getAdminVisitor>>

const VISITOR_ACTIVITY_SCHEMA = ACTIVITY_PAGE_SCHEMA.extend({
  ipAddress: IP_ADDRESS_SCHEMA
})

export type AdminVisitorActivityFilters = z.infer<
  typeof VISITOR_ACTIVITY_SCHEMA
>

export const listAdminVisitorActivity = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .validator(VISITOR_ACTIVITY_SCHEMA)
  .handler(({ data }) => {
    return findActivityRows({
      events: buildVisitorActivity(data.ipAddress),
      page: data.page
    })
  })
