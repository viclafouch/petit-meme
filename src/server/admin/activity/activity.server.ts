import type { ResultType } from '@prisma/orm-postgres/components/runtime'
import { createServerOnlyFn } from '@tanstack/react-start'
import { PAGE_SIZE } from '~/constants/admin'
import { DAY } from '~/constants/time'
import { USER_CONTACT_FIELDS } from '~/constants/user'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { ActivityEventType } from '~/db/enums'

type ActivityEvents = typeof db.orm.public.ActivityEvent

type ActivityPageParams = {
  events: ActivityEvents
  page: number
}

export const buildRetainedActivity = (retentionDays: number) => {
  return db.orm.public.ActivityEvent.where((event) => {
    return event.createdAt.gte(new Date(Date.now() - retentionDays * DAY))
  })
}

export const withActivityRow = db.orm.public.ActivityEvent.fragment(
  (events) => {
    return events
      .select(
        'id',
        'type',
        'createdAt',
        'ipAddress',
        'country',
        'metadata',
        'format'
      )
      .include('user', (user) => {
        return user.select(...USER_CONTACT_FIELDS)
      })
      .include('meme', (meme) => {
        return meme.select('id', 'title')
      })
  }
)

export type AdminActivityRow = ResultType<ReturnType<typeof withActivityRow>>

export const findActivityRows = createServerOnlyFn(
  ({ events, page }: ActivityPageParams) => {
    return events
      .with(withActivityRow)
      .orderBy((event) => {
        return event.createdAt.desc()
      })
      .offset((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .all()
      .toArray()
  }
)

export const findActivityPage = createServerOnlyFn(
  async ({ events, page }: ActivityPageParams) => {
    const [rows, total] = await Promise.all([
      findActivityRows({ events, page }),
      countRows(events)
    ])

    return { rows, total }
  }
)

export type ActivityTotals = Record<ActivityEventType, number>

const pickDateBound = (
  dates: (Date | null)[],
  choose: (...values: number[]) => number
) => {
  const times = dates.flatMap((date) => {
    return date ? [date.getTime()] : []
  })

  return times.length > 0 ? new Date(choose(...times)) : null
}

export const findActivitySummary = createServerOnlyFn(
  async (events: ActivityEvents) => {
    const groups = await events.groupBy('type').aggregate((aggregate) => {
      return {
        total: aggregate.count(),
        firstSeenAt: aggregate.min('createdAt'),
        lastSeenAt: aggregate.max('createdAt')
      }
    })

    const countByType = new Map(
      groups.map((group) => {
        return [group.type, group.total] as const
      })
    )

    const countOf = (type: ActivityEventType) => {
      return countByType.get(type) ?? 0
    }

    const totals: ActivityTotals = {
      [ActivityEventType.VIEW]: countOf(ActivityEventType.VIEW),
      [ActivityEventType.DOWNLOAD]: countOf(ActivityEventType.DOWNLOAD),
      [ActivityEventType.SHARE]: countOf(ActivityEventType.SHARE),
      [ActivityEventType.GENERATION]: countOf(ActivityEventType.GENERATION),
      [ActivityEventType.AI_SEARCH]: countOf(ActivityEventType.AI_SEARCH),
      [ActivityEventType.BOOKMARK_ADDED]: countOf(
        ActivityEventType.BOOKMARK_ADDED
      ),
      [ActivityEventType.SIGNUP]: countOf(ActivityEventType.SIGNUP),
      [ActivityEventType.SUBSCRIPTION]: countOf(ActivityEventType.SUBSCRIPTION),
      [ActivityEventType.EXPORT_BLOCKED]: countOf(
        ActivityEventType.EXPORT_BLOCKED
      )
    }

    return {
      totals,
      total: groups.reduce((sum, group) => {
        return sum + group.total
      }, 0),
      firstSeenAt: pickDateBound(
        groups.map((group) => {
          return group.firstSeenAt
        }),
        Math.min
      ),
      lastSeenAt: pickDateBound(
        groups.map((group) => {
          return group.lastSeenAt
        }),
        Math.max
      )
    }
  }
)
