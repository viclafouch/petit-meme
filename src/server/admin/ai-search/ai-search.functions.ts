import type { ResultType } from '@prisma/orm-postgres/components/runtime'
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { USER_PREVIEW_FIELDS } from '~/constants/user'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { requireRelated, type WithRelated } from '~/db/require-related.server'
import { truncateToUtcDay } from '~/helpers/date'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'

const LOGS_DISPLAYED_COUNT = 500

const buildLatestLogs = createServerOnlyFn(() => {
  return db.orm.public.AiSearchLog.include('user', (user) => {
    return user.select(...USER_PREVIEW_FIELDS)
  })
    .orderBy((log) => {
      return log.createdAt.desc()
    })
    .limit(LOGS_DISPLAYED_COUNT)
})

export type AdminAiSearchLog = WithRelated<
  ResultType<ReturnType<typeof buildLatestLogs>>,
  'user'
>

export const listAdminAiSearchLogs = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .handler(async () => {
    const now = new Date()

    const [logs, totalCount, todayCount, zeroResultCount] = await Promise.all([
      buildLatestLogs().all(),
      countRows(db.orm.public.AiSearchLog),
      countRows(
        db.orm.public.AiSearchLog.where((log) => {
          return log.createdAt.gte(truncateToUtcDay(now))
        })
      ),
      countRows(db.orm.public.AiSearchLog.where({ resultCount: 0 }))
    ])

    return {
      logs: logs.map((log) => {
        return requireRelated(log, 'user')
      }),
      stats: {
        totalCount,
        todayCount,
        zeroResultCount,
        displayedCount: logs.length
      }
    }
  })
