import { and } from '@prisma/orm-postgres/orm-client'
import { createServerOnlyFn } from '@tanstack/react-start'
import { AppError, type AppErrorCode } from '~/constants/error'
import { HTTP_STATUS } from '~/constants/http'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { ActivityEventType } from '~/db/enums'
import { buildCapState, type CapKind } from '~/helpers/cap'
import { getDayStart, truncateToUtcMonth } from '~/helpers/date'
import { extractClientIp, extractClientTimeZone } from '~/helpers/request'
import type { SessionUser } from '~/helpers/role'
import { buildVisibleBookmarks } from '~/server/bookmark/bookmark.server'
import { throwWithStatus } from '~/server/http/http.server'
import { matchIsUserPremium } from '~/server/subscription/subscription.server'

type AccountCapKind = Exclude<CapKind, 'export'>

type FindCapStateParams = {
  user: SessionUser
  kind: AccountCapKind
}

type CapReachedError = {
  status: (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS]
  message: string
  code: AppErrorCode
}

const COUNT_CAP_USE = {
  bookmark: (userId) => {
    return countRows(buildVisibleBookmarks(db, userId))
  },
  generation: async (userId) => {
    const { generationCount } = await db.orm.public.User.whereUnique({
      id: userId
    })
      .select('generationCount')
      .firstOrThrow()

    return generationCount
  },
  aiSearch: (userId) => {
    return countRows(
      db.orm.public.AiSearchLog.where({ userId }).where((log) => {
        return log.createdAt.gte(truncateToUtcMonth(new Date()))
      })
    )
  }
} as const satisfies Record<AccountCapKind, (userId: string) => Promise<number>>

const PREMIUM_REQUIRED_ERROR = {
  status: HTTP_STATUS.FORBIDDEN,
  message: 'premium_required',
  code: 'PREMIUM_REQUIRED'
} as const satisfies CapReachedError

const CAP_REACHED_ERRORS = {
  bookmark: PREMIUM_REQUIRED_ERROR,
  generation: PREMIUM_REQUIRED_ERROR,
  aiSearch: {
    status: HTTP_STATUS.TOO_MANY_REQUESTS,
    message: 'ai_search_quota_exceeded',
    code: 'AI_SEARCH_QUOTA_EXCEEDED'
  },
  export: {
    status: HTTP_STATUS.TOO_MANY_REQUESTS,
    message: 'export_cap_reached',
    code: 'EXPORT_CAP_REACHED'
  }
} as const satisfies Record<CapKind, CapReachedError>

export const findCapState = createServerOnlyFn(
  async ({ user, kind }: FindCapStateParams) => {
    const [usedCount, isPremium] = await Promise.all([
      COUNT_CAP_USE[kind](user.id),
      matchIsUserPremium(user)
    ])

    return buildCapState({ kind, usedCount, isPremium })
  }
)

type Exporter = {
  user: SessionUser | undefined
  headers: Headers
}

const findMemeIdsTakenToday = async ({ user, headers }: Exporter) => {
  const exporter = user
    ? { userId: user.id }
    : { userId: null, ipAddress: extractClientIp(headers) }

  const dayStart = getDayStart(new Date(), extractClientTimeZone(headers))
  const takenMemes = await db.orm.public.ActivityEvent.where(exporter)
    .where((event) => {
      return and(
        event.type.in([ActivityEventType.DOWNLOAD, ActivityEventType.SHARE]),
        event.createdAt.gte(dayStart)
      )
    })
    .select('memeId')
    .distinct('memeId')
    .all()

  return takenMemes.flatMap(({ memeId }) => {
    return memeId === null ? [] : [memeId]
  })
}

export const findExportCapState = createServerOnlyFn(
  async (exporter: Exporter) => {
    const isPremium = exporter.user
      ? await matchIsUserPremium(exporter.user)
      : false
    const takenMemeIds = isPremium ? [] : await findMemeIdsTakenToday(exporter)

    return {
      ...buildCapState({
        kind: 'export',
        usedCount: takenMemeIds.length,
        isPremium
      }),
      takenMemeIds
    }
  }
)

export const throwCapReached = (kind: CapKind) => {
  const { status, message, code } = CAP_REACHED_ERRORS[kind]

  return throwWithStatus(status, new AppError(message, { code }))
}
