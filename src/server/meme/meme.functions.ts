import { createHash } from 'node:crypto'
import { z } from 'zod'
import { notFound } from '@tanstack/react-router'
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { MEME_DERIVED_FORMATS } from '~/constants/bunny'
import {
  MEME_EXPORT_MODES,
  MEME_VIDEO_INTENTS,
  type MemeVideoIntent
} from '~/constants/meme'
import {
  RATE_LIMIT_PLAYBACK,
  RATE_LIMIT_TRACK,
  RATE_LIMIT_VIEW
} from '~/constants/rate-limit'
import { HOUR } from '~/constants/time'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import {
  type ActivityEventType,
  ActivityEventType as ActivityEventTypeEnum,
  MemeStatus
} from '~/db/enums'
import { serverEnv } from '~/env/server.server'
import { truncateToUtcDay } from '~/helpers/date'
import {
  localizeCategory,
  localizeMeme,
  VISIBLE_CONTENT_LOCALES
} from '~/helpers/i18n-content'
import { withDefaultMemeTitle } from '~/helpers/meme'
import { extractClientIp } from '~/helpers/request'
import { matchCanViewMeme, matchIsUserAdmin } from '~/helpers/role'
import { ensureAlgoliaUserToken } from '~/lib/algolia-user-token'
import { matchIsAnalyticsConsentGiven } from '~/lib/cookie-consent'
import { logger } from '~/lib/logger'
import { getLocale } from '~/paraglide/runtime'
import {
  recordActivityEvent,
  recordActivityEventNow
} from '~/server/activity/activity.server'
import { findCachedSession } from '~/server/auth/auth.server'
import { findExportCapState, throwCapReached } from '~/server/cap/cap.server'
import { exportGuardMiddleware } from '~/server/export-guard/export-guard.middleware'
import { readMeme } from '~/server/meme/cached-meme.server'
import { serveMemeExport } from '~/server/meme/meme-file.server'
import { buildVisibleMemeFilter } from '~/server/meme/published-meme.server'
import {
  getAlgoliaInsightsClient,
  resolveAlgoliaIndexName,
  safeAlgoliaOp
} from '~/server/platforms/algolia.server'
import { buildSignedStreamUrl } from '~/server/platforms/bunny.server'
import { createRateLimitMiddleware } from '~/server/rate-limit/rate-limit.middleware'

const ISO_DAY_LENGTH = 'YYYY-MM-DD'.length

const META_CRAWLER_USER_AGENT_PATTERN = /meta-webindexer/u

const ACTIVITY_EVENT_TYPE_BY_VIDEO_INTENT = {
  download: ActivityEventTypeEnum.DOWNLOAD,
  share: ActivityEventTypeEnum.SHARE,
  studio: null
} as const satisfies Record<MemeVideoIntent, ActivityEventType | null>

const MEME_EXPORT_FILE_SCHEMA = z.object({
  memeId: z.string(),
  mode: z.enum(MEME_VIDEO_INTENTS),
  format: z.enum(MEME_DERIVED_FORMATS)
})

const MEME_EXPORT_SCHEMA = z.object({
  memeId: z.string(),
  action: z.enum(MEME_EXPORT_MODES)
})

const MEME_VIEW_SCHEMA = z.object({
  memeId: z.string(),
  watchMs: z.number().int().min(0).max(HOUR)
})

const buildVisitorKey = createServerOnlyFn((ipAddress: string, date: Date) => {
  const utcDay = truncateToUtcDay(date).toISOString().slice(0, ISO_DAY_LENGTH)

  return createHash('sha256')
    .update(`${ipAddress}${utcDay}${serverEnv.VISITOR_KEY_SALT}`)
    .digest('hex')
})

const matchCanRequestViewMeme = createServerOnlyFn(
  async (status: MemeStatus) => {
    if (status === MemeStatus.PUBLISHED) {
      return true
    }

    const session = await findCachedSession(getRequest().headers)

    return matchCanViewMeme({ user: session?.user, status })
  }
)

const findViewableMeme = createServerOnlyFn(async (memeId: string) => {
  const meme = await readMeme(memeId)

  if (!meme || !(await matchCanRequestViewMeme(meme.status))) {
    throw notFound()
  }

  const locale = getLocale()

  return {
    ...withDefaultMemeTitle(localizeMeme(meme, locale)),
    categories: meme.categories.map((memeCategory) => {
      return {
        ...memeCategory,
        category: localizeCategory(memeCategory.category, locale)
      }
    })
  }
})

export const getMeme = createServerFn({ method: 'GET' })
  .validator(z.string())
  .handler(({ data: memeId }) => {
    return findViewableMeme(memeId)
  })

export const getMemeWithPlaybackUrl = createServerFn({ method: 'GET' })
  .validator(z.string())
  .middleware([createRateLimitMiddleware(RATE_LIMIT_PLAYBACK)])
  .handler(async ({ data: memeId }) => {
    const meme = await findViewableMeme(memeId)

    return {
      meme,
      playbackUrl: await buildSignedStreamUrl(meme.video.bunnyId)
    }
  })

export const getMemePlaybackUrl = createServerFn({ method: 'GET' })
  .validator(z.string())
  .middleware([createRateLimitMiddleware(RATE_LIMIT_PLAYBACK)])
  .handler(async ({ data: memeId }) => {
    const meme = await readMeme(memeId)

    if (!meme || !(await matchCanRequestViewMeme(meme.status))) {
      throw notFound()
    }

    return buildSignedStreamUrl(meme.video.bunnyId)
  })

const RANDOM_MEME_SCHEMA = z.object({
  exceptId: z.string().optional()
})

export const getRandomMeme = createServerFn({ method: 'GET' })
  .validator((data) => {
    return RANDOM_MEME_SCHEMA.parse(data)
  })
  .handler(async ({ data }) => {
    const { exceptId } = data
    const candidates = db.orm.public.Meme.where(
      buildVisibleMemeFilter(VISIBLE_CONTENT_LOCALES[getLocale()])
    ).with((memes) => {
      return (
        exceptId &&
        memes.where((meme) => {
          return meme.id.neq(exceptId)
        })
      )
    })

    const count = await countRows(candidates)

    if (count === 0) {
      return null
    }

    const randomOffset = Math.floor(Math.random() * count)

    return candidates.select('id').offset(randomOffset).first()
  })

export const getMemeExportFile = createServerFn({ method: 'GET' })
  .validator((data) => {
    return MEME_EXPORT_FILE_SCHEMA.parse(data)
  })
  .middleware([exportGuardMiddleware])
  .handler(async ({ data, context }) => {
    const { memeId, mode, format } = data
    const { session } = context
    const { headers } = getRequest()

    const meme = await db.orm.public.Meme.whereUnique({ id: memeId })
      .select('status')
      .include('video')
      .first()

    if (
      !meme ||
      !matchCanViewMeme({ user: session?.user, status: meme.status })
    ) {
      throw notFound()
    }

    const activityEventType = ACTIVITY_EVENT_TYPE_BY_VIDEO_INTENT[mode]
    const { isPremium, isReached, takenMemeIds } = await findExportCapState({
      user: session?.user,
      headers
    })

    const isOverCap = isReached && !takenMemeIds.includes(memeId)

    if (activityEventType !== null && isOverCap) {
      return throwCapReached('export')
    }

    const response = await serveMemeExport({
      bunnyId: meme.video.bunnyId,
      format,
      isPremium
    })

    logger.info(
      {
        memeId,
        mode,
        format,
        isPremium
      },
      'Meme shared/downloaded'
    )

    if (activityEventType !== null) {
      await recordActivityEventNow({
        type: activityEventType,
        actor: session?.user,
        headers,
        memeId,
        format
      })
    }

    return response
  })

export const recordMemeExport = createServerFn({ method: 'POST' })
  .validator((data) => {
    return MEME_EXPORT_SCHEMA.parse(data)
  })
  .middleware([createRateLimitMiddleware(RATE_LIMIT_TRACK)])
  .handler(async ({ data }) => {
    const { memeId, action } = data

    const day = truncateToUtcDay(new Date())

    await db.transaction(async (transaction) => {
      const { Meme, MemeActionDaily } = transaction.orm.public
      const countedMemes = await Meme.where({
        id: memeId,
        status: MemeStatus.PUBLISHED
      }).updateAndCount((meme, { fns }) => {
        return action === 'share'
          ? { shareCount: fns.add(meme.shareCount, 1) }
          : { downloadCount: fns.add(meme.downloadCount, 1) }
      })

      if (countedMemes === 0) {
        return
      }

      const createdRows = await MemeActionDaily.createAndCount(
        [{ memeId, day, action, count: 1 }],
        { onConflict: 'skip', conflictOn: ['memeId', 'day', 'action'] }
      )

      if (createdRows === 0) {
        await MemeActionDaily.where({ memeId, day, action }).updateAndCount(
          (row, { fns }) => {
            return { count: fns.add(row.count, 1) }
          }
        )
      }
    })
  })

export const recordMemeView = createServerFn({ method: 'POST' })
  .validator((data) => {
    return MEME_VIEW_SCHEMA.parse(data)
  })
  .middleware([createRateLimitMiddleware(RATE_LIMIT_VIEW)])
  .handler(async ({ data }) => {
    const { memeId, watchMs } = data
    const { headers } = getRequest()

    if (META_CRAWLER_USER_AGENT_PATTERN.test(headers.get('user-agent') ?? '')) {
      return
    }

    const session = await findCachedSession(headers)

    if (session && matchIsUserAdmin(session.user)) {
      return
    }

    const now = new Date()
    const visitorKey = buildVisitorKey(extractClientIp(headers), now)
    const day = truncateToUtcDay(now)

    const viewTransaction = db.transaction(async (transaction) => {
      const { Meme, MemeViewDaily } = transaction.orm.public
      const createdViews = await MemeViewDaily.createAndCount(
        [{ memeId, viewerKey: visitorKey, day, watchMs }],
        { onConflict: 'skip' }
      )

      if (createdViews === 1) {
        await Meme.where({ id: memeId }).updateAndCount((meme, { fns }) => {
          return { viewCount: fns.add(meme.viewCount, 1) }
        })
      }
    })

    recordActivityEvent({
      type: ActivityEventTypeEnum.VIEW,
      actor: session?.user,
      headers,
      memeId,
      dedupKey: `${memeId}:${visitorKey}`
    })

    if (matchIsAnalyticsConsentGiven()) {
      void safeAlgoliaOp(
        getAlgoliaInsightsClient().pushEvents({
          events: [
            {
              eventType: 'view',
              eventName: 'Meme Viewed',
              index: resolveAlgoliaIndexName(getLocale()),
              objectIDs: [memeId],
              userToken: ensureAlgoliaUserToken(),
              authenticatedUserToken: session?.user.id
            }
          ]
        })
      )
    }

    await viewTransaction
  })
