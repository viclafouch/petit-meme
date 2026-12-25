import { z } from 'zod'
import type { ResultType } from '@prisma/orm-postgres/components/runtime'
import { and } from '@prisma/orm-postgres/orm-client'
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { DASHBOARD_FEED_SIZE } from '~/constants/admin'
import { DAY } from '~/constants/time'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { MemeStatus } from '~/db/enums'
import { requireRelated, type WithRelated } from '~/db/require-related.server'
import { toTimestampParam } from '~/db/timestamp-param.server'
import {
  type ChartGranularity,
  generateDateSeries,
  getChartGranularity,
  truncateToGranularity,
  truncateToUtcDay
} from '~/helpers/date'
import { READY_MEME_DRAFT } from '~/server/admin/ai-assist/meme-fill.server'
import {
  AUDIT_METADATA_SCHEMA,
  type AuditMetadata
} from '~/server/admin/audit/audit.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import {
  buildTrendingScores,
  buildTrendingSince
} from '~/server/meme/trending.server'
import { premiumSubscriptionFilter } from '~/server/subscription/subscription.server'

export const PERIOD_SCHEMA = z.enum(['7d', '30d', '90d', 'all'])

export type DashboardPeriod = z.infer<typeof PERIOD_SCHEMA>

const PERIOD_DAYS = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  all: null
} as const satisfies Record<DashboardPeriod, number | null>

export type DashboardTotals = {
  publishedMemes: number
  pendingMemes: number
  readyMemeDrafts: number
  totalUsers: number
  paidPremium: number
  grantedPremium: number
}

const findTotals = async () => {
  const [
    publishedMemes,
    pendingMemes,
    readyMemeDrafts,
    totalUsers,
    paidPremium,
    grantedPremium
  ] = await Promise.all([
    countRows(db.orm.public.Meme.where({ status: MemeStatus.PUBLISHED })),
    countRows(db.orm.public.Meme.where({ status: MemeStatus.PENDING })),
    countRows(db.orm.public.Meme.where(READY_MEME_DRAFT)),
    countRows(db.orm.public.User),
    countRows(db.orm.public.Subscription.where(premiumSubscriptionFilter)),
    countRows(
      db.orm.public.User.where((user) => {
        return user.premiumGrantedAt.isNotNull()
      })
    )
  ])

  return {
    publishedMemes,
    pendingMemes,
    readyMemeDrafts,
    totalUsers,
    paidPremium,
    grantedPremium
  }
}

export const getAdminDashboardTotals = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .handler(() => {
    return findTotals()
  })

const ADMIN_TRENDING_MEMES_COUNT = 10

const PLATFORM_LAUNCH_DATE = new Date('2025-01-01T00:00:00.000Z')

export type ChartDataPoint = {
  date: string
  views: number
  studioGenerations: number
  shares: number
  downloads: number
  signups: number
  aiSearches: number
}

const aggregateRowsByGranularity = (
  rows: { day: Date; count: number }[],
  granularity: ChartGranularity
) => {
  const map = new Map<string, number>()

  for (const row of rows) {
    const key = truncateToGranularity(row.day, granularity)
    map.set(key, (map.get(key) ?? 0) + row.count)
  }

  return map
}

const aggregateActionsByGranularity = (
  rows: { day: Date; action: string; count: number | null }[],
  granularity: ChartGranularity
) => {
  const shares = new Map<string, number>()
  const downloads = new Map<string, number>()

  for (const row of rows) {
    const key = truncateToGranularity(row.day, granularity)
    const target = row.action === 'share' ? shares : downloads
    target.set(key, (target.get(key) ?? 0) + (row.count ?? 0))
  }

  return { shares, downloads }
}

const CREATION_DATES = {
  studioGeneration: db.sql.public.studio_generation.select('created_at'),
  user: db.sql.public.user.select('created_at'),
  aiSearchLog: db.sql.public.ai_search_log.select('created_at')
} as const

const countRowsByDay = (
  source: keyof typeof CREATION_DATES,
  start: Date,
  end: Date
) => {
  return db
    .query(
      db.raw.sql`
    SELECT date_trunc('day', created_at) AS day, COUNT(*) AS count
    FROM (${CREATION_DATES[source]}) AS creations
    WHERE created_at >= ${toTimestampParam(start)}
    AND created_at <= ${toTimestampParam(end)}
    GROUP BY 1
  `
        .returnsRow({ day: 'pg/timestamp-date@1', count: 'pg/int8number@1' })
        .build()
    )
    .toArray()
}

type FindChartDataParams = {
  start: Date
  end: Date
  granularity: ChartGranularity
}

const findChartData = async ({
  start,
  end,
  granularity
}: FindChartDataParams) => {
  const [viewRows, generationRows, actionRows, signupRows, aiSearchRows] =
    await Promise.all([
      db.orm.public.MemeViewDaily.where((view) => {
        return and(view.day.gte(start), view.day.lte(end))
      })
        .groupBy('day')
        .aggregate((aggregate) => {
          return { count: aggregate.count() }
        }),
      countRowsByDay('studioGeneration', start, end),
      db.orm.public.MemeActionDaily.where((action) => {
        return and(action.day.gte(start), action.day.lte(end))
      })
        .groupBy('day', 'action')
        .aggregate((aggregate) => {
          return { count: aggregate.sum('count') }
        }),
      countRowsByDay('user', start, end),
      countRowsByDay('aiSearchLog', start, end)
    ])

  const viewsMap = aggregateRowsByGranularity(viewRows, granularity)
  const generationsMap = aggregateRowsByGranularity(generationRows, granularity)
  const { shares: sharesMap, downloads: downloadsMap } =
    aggregateActionsByGranularity(actionRows, granularity)
  const signupsMap = aggregateRowsByGranularity(signupRows, granularity)
  const aiSearchesMap = aggregateRowsByGranularity(aiSearchRows, granularity)

  const series = generateDateSeries({ start, end, granularity })

  return series.map((dateKey) => {
    return {
      date: dateKey,
      views: viewsMap.get(dateKey) ?? 0,
      studioGenerations: generationsMap.get(dateKey) ?? 0,
      shares: sharesMap.get(dateKey) ?? 0,
      downloads: downloadsMap.get(dateKey) ?? 0,
      signups: signupsMap.get(dateKey) ?? 0,
      aiSearches: aiSearchesMap.get(dateKey) ?? 0
    }
  })
}

export const getAdminDashboardChart = createServerFn({ method: 'GET' })
  .validator((data) => {
    return PERIOD_SCHEMA.parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: period }) => {
    const days = PERIOD_DAYS[period]
    const granularity = getChartGranularity(days)
    const now = new Date()
    const yesterday = new Date(truncateToUtcDay(now).getTime() - DAY)
    const start =
      days === null
        ? PLATFORM_LAUNCH_DATE
        : new Date(yesterday.getTime() - days * DAY)

    return findChartData({ start, end: yesterday, granularity })
  })

const buildRecentAudit = createServerOnlyFn(() => {
  return db.orm.public.AdminAuditLog.select(
    'id',
    'action',
    'targetType',
    'targetId',
    'metadata',
    'createdAt'
  )
    .include('actingAdmin', (admin) => {
      return admin.select('name', 'image')
    })
    .orderBy((entry) => {
      return entry.createdAt.desc()
    })
    .limit(DASHBOARD_FEED_SIZE)
})

type RawAuditLogEntry = ResultType<ReturnType<typeof buildRecentAudit>>

export type AuditLogEntry = Omit<
  WithRelated<RawAuditLogEntry, 'actingAdmin'>,
  'metadata'
> & {
  metadata: AuditMetadata
}

const parseAuditMetadata = (metadata: RawAuditLogEntry['metadata']) => {
  const result = AUDIT_METADATA_SCHEMA.safeParse(metadata)

  return result.success ? result.data : {}
}

const findRecentAudit = async () => {
  const entries = await buildRecentAudit().all()

  return entries.map((entry) => {
    return {
      ...requireRelated(entry, 'actingAdmin'),
      metadata: parseAuditMetadata(entry.metadata)
    } satisfies AuditLogEntry
  })
}

export const listAdminRecentAudit = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .handler(() => {
    return findRecentAudit()
  })

export type TrendingMeme = {
  meme: {
    id: string
    title: string
    video: { bunnyId: string; duration: number }
  }
  rank: number
  score: number
  views: number
  bookmarks: number
  downloads: number
  generations: number
  shares: number
}

const findTrendingMemes = async () => {
  const { bunny_id: bunnyId, duration } = db.sql.public.video.columns
  const scores = buildTrendingScores(buildTrendingSince())
  const rows = await db.query(
    db.raw.sql`
      SELECT trending.*, video.bunny_id AS "bunnyId", video.duration
      FROM (${scores}) AS trending
      INNER JOIN video ON video.id = trending."videoId"
      ORDER BY trending.score DESC
      LIMIT ${ADMIN_TRENDING_MEMES_COUNT}
    `
      .returnsRow({ ...scores.returns, bunnyId, duration })
      .build()
  )

  return rows.map((row, index) => {
    return {
      meme: {
        id: row.memeId,
        title: row.title,
        video: { bunnyId: row.bunnyId, duration: row.duration }
      },
      rank: index + 1,
      score: row.score,
      views: row.views,
      bookmarks: row.bookmarks,
      downloads: row.downloads,
      generations: row.generations,
      shares: row.shares
    }
  })
}

export const listAdminTrendingMemes = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .handler(() => {
    return findTrendingMemes()
  })
