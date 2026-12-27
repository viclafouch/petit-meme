import { z } from 'zod'
import { createServerOnlyFn } from '@tanstack/react-start'
import {
  MEMES_PER_PAGE,
  TRENDING_CATEGORY_DAYS,
  TRENDING_CATEGORY_LIMIT,
  TRENDING_WEIGHTS
} from '~/constants/meme'
import { DAY, ONE_DAY_IN_SECONDS } from '~/constants/time'
import { db } from '~/db/client.server'
import type { MemeContentLocale } from '~/db/enums'
import { toTimestampParam } from '~/db/timestamp-param.server'
import { orderByIds } from '~/helpers/array'
import { localizeMemes, VISIBLE_CONTENT_LOCALES } from '~/helpers/i18n-content'
import { type Locale, locales } from '~/paraglide/runtime'
import {
  getLibraryCache,
  MEME_CARD_SCHEMA
} from '~/server/meme/library-cache.server'
import { withLocalizedTexts } from '~/server/meme/meme-rows.server'
import { buildVisibleMemeFilter } from '~/server/meme/published-meme.server'
import {
  EXPIRABLE_MAX_LOAD_MS,
  fetchThroughRuntimeCache,
  refreshRuntimeCache
} from '~/server/platforms/vercel-runtime-cache.server'

export const buildTrendingScores = (since: Date) => {
  const { meme } = db.sql.public
  const sinceParam = toTimestampParam(since)

  return db.raw.sql`
    SELECT
      m.id AS "memeId",
      m.title,
      m.video_id AS "videoId",
      COALESCE(v.views, 0) AS views,
      COALESCE(b.bookmarks, 0) AS bookmarks,
      COALESCE(ds.downloads, 0) AS downloads,
      COALESCE(g.generations, 0) AS generations,
      COALESCE(ds.shares, 0) AS shares,
      COALESCE(v.views, 0) * ${TRENDING_WEIGHTS.views}
        + COALESCE(b.bookmarks, 0) * ${TRENDING_WEIGHTS.bookmarks}
        + COALESCE(ds.downloads, 0) * ${TRENDING_WEIGHTS.downloads}
        + COALESCE(g.generations, 0) * ${TRENDING_WEIGHTS.generations}
        + COALESCE(ds.shares, 0) * ${TRENDING_WEIGHTS.shares}
        AS score
    FROM meme m
    LEFT JOIN (
      SELECT meme_id, COUNT(*) AS views
      FROM meme_view_daily
      WHERE day >= ${sinceParam}
      GROUP BY meme_id
    ) v ON v.meme_id = m.id
    LEFT JOIN (
      SELECT meme_id, COUNT(*) AS bookmarks
      FROM user_bookmark
      WHERE created_at >= ${sinceParam}
      GROUP BY meme_id
    ) b ON b.meme_id = m.id
    LEFT JOIN (
      SELECT
        meme_id,
        SUM(CASE WHEN action = 'download' THEN count ELSE 0 END) AS downloads,
        SUM(CASE WHEN action = 'share' THEN count ELSE 0 END) AS shares
      FROM meme_action_daily
      WHERE day >= ${sinceParam} AND action IN ('download', 'share')
      GROUP BY meme_id
    ) ds ON ds.meme_id = m.id
    LEFT JOIN (
      SELECT meme_id, COUNT(*) AS generations
      FROM studio_generation
      WHERE created_at >= ${sinceParam} AND meme_id IS NOT NULL
      GROUP BY meme_id
    ) g ON g.meme_id = m.id
    WHERE m.status = 'PUBLISHED'
    AND COALESCE(v.views, b.bookmarks, ds.downloads, ds.shares, g.generations)
      IS NOT NULL
  `.returnsRow({
    memeId: meme.columns.id,
    title: meme.columns.title,
    videoId: meme.columns.video_id,
    views: 'pg/int8number@1',
    bookmarks: 'pg/int8number@1',
    downloads: 'pg/int8number@1',
    generations: 'pg/int8number@1',
    shares: 'pg/int8number@1',
    score: 'pg/int8number@1'
  })
}

export const buildTrendingSince = () => {
  return new Date(Date.now() - TRENDING_CATEGORY_DAYS * DAY)
}

const findTrendingMemeIds = async (visibleLocales: MemeContentLocale[]) => {
  const { meme } = db.sql.public
  const visibleMemeIds = meme.select('id').where((row, fns) => {
    return fns.in(row.content_locale, visibleLocales)
  })
  const rows = await db.query(
    db.raw.sql`
      SELECT "memeId"
      FROM (${buildTrendingScores(buildTrendingSince())}) AS trending
      WHERE "memeId" IN (${visibleMemeIds})
      ORDER BY score DESC, "memeId"
      LIMIT ${TRENDING_CATEGORY_LIMIT}
    `
      .returnsRow({ memeId: meme.columns.id })
      .build()
  )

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

  const complementMemes = await db.orm.public.Meme.where(
    buildVisibleMemeFilter(visibleLocales)
  )
    .where((meme) => {
      return meme.id.notIn(trendingIds)
    })
    .select('id')
    .orderBy([
      (meme) => {
        return meme.viewCount.desc()
      },
      (meme) => {
        return meme.id.asc()
      }
    ])
    .limit(MEMES_PER_PAGE - trendingIds.length)
    .all()

  return [
    ...trendingIds,
    ...complementMemes.map((meme) => {
      return meme.id
    })
  ]
}

const findLocalizableMemes = (memeIds: string[]) => {
  return db.orm.public.Meme.with(withLocalizedTexts)
    .where((meme) => {
      return meme.id.in(memeIds)
    })
    .all()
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
