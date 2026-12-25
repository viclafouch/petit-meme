import { z } from 'zod'
import { createServerOnlyFn } from '@tanstack/react-start'
import {
  type MEME_LOCALIZABLE_INCLUDE,
  MEMES_PER_PAGE,
  TRENDING_CATEGORY_DAYS,
  TRENDING_CATEGORY_LIMIT,
  TRENDING_WEIGHTS
} from '~/constants/meme'
import type { MEME_FILL_OMIT } from '~/constants/meme-fill'
import { DAY, ONE_DAY_IN_SECONDS } from '~/constants/time'
import { prismaClient } from '~/db/client.server'
import { Prisma } from '~/db/generated/prisma/client'
import { type MemeContentLocale, MemeStatus } from '~/db/generated/prisma/enums'
import { orderByIds } from '~/helpers/array'
import { localizeMemes, VISIBLE_CONTENT_LOCALES } from '~/helpers/i18n-content'
import { type Locale, locales } from '~/paraglide/runtime'
import {
  getLibraryCache,
  MEME_CARD_SCHEMA
} from '~/server/meme/library-cache.server'
import { buildVisibleMemeWhere } from '~/server/meme/published-meme.server'
import {
  EXPIRABLE_MAX_LOAD_MS,
  fetchThroughRuntimeCache,
  refreshRuntimeCache
} from '~/server/platforms/vercel-runtime-cache.server'

type TrendingMemeRow = {
  memeId: string
}

export const buildTrendingSignalsSql = (since: Date) => {
  return Prisma.sql`
    LEFT JOIN (
      SELECT "meme_id", COUNT(*)::bigint AS views
      FROM "meme_view_daily"
      WHERE day >= ${since}
      GROUP BY "meme_id"
    ) v ON v."meme_id" = m.id
    LEFT JOIN (
      SELECT "meme_id", COUNT(*)::bigint AS bookmarks
      FROM "user_bookmark"
      WHERE "created_at" >= ${since}
      GROUP BY "meme_id"
    ) b ON b."meme_id" = m.id
    LEFT JOIN (
      SELECT
        "meme_id",
        SUM(CASE WHEN action = 'download' THEN count ELSE 0 END)::bigint AS downloads,
        SUM(CASE WHEN action = 'share' THEN count ELSE 0 END)::bigint AS shares
      FROM "meme_action_daily"
      WHERE day >= ${since} AND action IN ('download', 'share')
      GROUP BY "meme_id"
    ) ds ON ds."meme_id" = m.id
    LEFT JOIN (
      SELECT "meme_id", COUNT(*)::bigint AS generations
      FROM "studio_generation"
      WHERE "created_at" >= ${since} AND "meme_id" IS NOT NULL
      GROUP BY "meme_id"
    ) g ON g."meme_id" = m.id
  `
}

export const TRENDING_ACTIVITY_SQL = Prisma.sql`(
  COALESCE(v.views, 0)
  + COALESCE(b.bookmarks, 0)
  + COALESCE(ds.downloads, 0)
  + COALESCE(g.generations, 0)
  + COALESCE(ds.shares, 0)
)`

export const TRENDING_SCORE_SQL = Prisma.sql`(
  COALESCE(v.views, 0) * ${TRENDING_WEIGHTS.views}
  + COALESCE(b.bookmarks, 0) * ${TRENDING_WEIGHTS.bookmarks}
  + COALESCE(ds.downloads, 0) * ${TRENDING_WEIGHTS.downloads}
  + COALESCE(g.generations, 0) * ${TRENDING_WEIGHTS.generations}
  + COALESCE(ds.shares, 0) * ${TRENDING_WEIGHTS.shares}
)`

export const buildTrendingSince = () => {
  return new Date(Date.now() - TRENDING_CATEGORY_DAYS * DAY)
}

const findTrendingMemeIds = async (visibleLocales: MemeContentLocale[]) => {
  const since = buildTrendingSince()

  const rows = await prismaClient.$queryRaw<TrendingMemeRow[]>`
    SELECT m.id AS "memeId"
    FROM "meme" m
    ${buildTrendingSignalsSql(since)}
    WHERE m.status = ${MemeStatus.PUBLISHED}
    AND m."content_locale" IN (${Prisma.join(visibleLocales)})
    AND ${TRENDING_ACTIVITY_SQL} > 0
    ORDER BY ${TRENDING_SCORE_SQL} DESC
    LIMIT ${TRENDING_CATEGORY_LIMIT}
  `

  return rows.map((row) => {
    return row.memeId
  })
}

const findTrendingFirstPageIds = async (
  visibleLocales: MemeContentLocale[]
) => {
  const trendingIds = await findTrendingMemeIds(visibleLocales)

  if (trendingIds.length >= MEMES_PER_PAGE) {
    return trendingIds.slice(0, MEMES_PER_PAGE)
  }

  const complementMemes = await prismaClient.meme.findMany({
    take: MEMES_PER_PAGE - trendingIds.length,
    select: { id: true },
    orderBy: { viewCount: 'desc' },
    where: {
      ...buildVisibleMemeWhere(visibleLocales),
      id: { notIn: trendingIds }
    }
  })

  return [
    ...trendingIds,
    ...complementMemes.map((meme) => {
      return meme.id
    })
  ]
}

type LocalizableMeme = Prisma.MemeGetPayload<{
  include: typeof MEME_LOCALIZABLE_INCLUDE
  omit: typeof MEME_FILL_OMIT
}>

const findLocalizableMemes = (memeIds: string[]) => {
  return prismaClient.$queryRaw<LocalizableMeme[]>`
    SELECT
      m.id,
      m.title,
      m.video_id AS "videoId",
      m.view_count AS "viewCount",
      m.share_count AS "shareCount",
      m.download_count AS "downloadCount",
      m.tweet_url AS "tweetUrl",
      m.description,
      m.keywords,
      m.content_locale::text AS "contentLocale",
      m.created_at AS "createdAt",
      m.updated_at AS "updatedAt",
      m.published_at AS "publishedAt",
      m.status::text AS status,
      json_build_object(
        'id', v.id,
        'bunnyId', v.bunny_id,
        'duration', v.duration,
        'width', v.width,
        'height', v.height,
        'bunnyStatus', v.bunny_status
      ) AS video,
      COALESCE((
        SELECT json_agg(json_build_object(
          'locale', mt.locale,
          'title', mt.title,
          'description', mt.description
        ))
        FROM meme_translation mt
        WHERE mt.meme_id = m.id
      ), '[]') AS translations
    FROM meme m
    JOIN video v ON v.id = m.video_id
    WHERE m.id = ANY(${memeIds}::text[])
  `
}

const findTrendingMemes = async (locale: Locale) => {
  const memeIds = await findTrendingFirstPageIds(
    VISIBLE_CONTENT_LOCALES[locale]
  )
  const memes = await findLocalizableMemes(memeIds)

  return localizeMemes(orderByIds(memes, memeIds), locale)
}

const TRENDING_MEMES_SCHEMA = z.array(MEME_CARD_SCHEMA) satisfies z.ZodType<
  Awaited<ReturnType<typeof findTrendingMemes>>
>

export const toTrendingCacheKey = (locale: Locale) => {
  return `trending-${locale}`
}

const buildTrendingCacheEntry = (locale: Locale) => {
  return {
    cache: getLibraryCache(),
    key: toTrendingCacheKey(locale),
    schema: TRENDING_MEMES_SCHEMA,
    maxLoadMs: EXPIRABLE_MAX_LOAD_MS,
    fetchFresh: () => {
      return findTrendingMemes(locale)
    },
    toOptions: (memes: unknown[]) => {
      return memes.length > 0 ? { ttl: ONE_DAY_IN_SECONDS } : null
    }
  }
}

export const readTrendingMemes = createServerOnlyFn((locale: Locale) => {
  return fetchThroughRuntimeCache(buildTrendingCacheEntry(locale))
})

export const refreshTrendingMemes = createServerOnlyFn(async () => {
  await Promise.all(
    locales.map((locale) => {
      return refreshRuntimeCache(buildTrendingCacheEntry(locale))
    })
  )
})
