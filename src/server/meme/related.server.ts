import { createServerOnlyFn } from '@tanstack/react-start'
import { RELATED_MEMES_CACHE_TTL, RELATED_MEMES_COUNT } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import {
  findTranslationByLocale,
  VISIBLE_CONTENT_LOCALES
} from '~/helpers/i18n-content'
import { algoliaLogger } from '~/lib/logger'
import type { Locale } from '~/paraglide/runtime'
import {
  recommendRelatedMemeIds,
  RELATED_MEMES_SCHEMA
} from '~/server/meme/meme-index.server'
import { findMemePageData } from '~/server/meme/meme-page.server'
import { findThroughRecommendCache } from '~/server/meme/recommend-cache.server'
import {
  findMemesInOrder,
  findTrendingFirstPageIds
} from '~/server/meme/trending.server'

type MemeCategoriesRow = {
  memeId: string
  categories: {
    slug: string
    title: string
    translations: { locale: string; title: string }[]
  }[]
}

const findMemeCategories = (memeIds: string[]) => {
  return prismaClient.$queryRaw<MemeCategoriesRow[]>`
    SELECT
      mc.meme_id AS "memeId",
      json_agg(json_build_object(
        'slug', c.slug,
        'title', c.title,
        'translations', COALESCE((
          SELECT json_agg(json_build_object(
            'locale', ct.locale,
            'title', ct.title
          ))
          FROM category_translation ct
          WHERE ct.category_id = c.id
        ), '[]')
      ) ORDER BY mc.ctid) AS categories
    FROM meme_category mc
    JOIN category c ON c.id = mc.category_id
    WHERE mc.meme_id = ANY(${memeIds}::text[])
    GROUP BY mc.meme_id
  `
}

const findRailMemes = async (memeIds: string[], locale: Locale) => {
  if (memeIds.length === 0) {
    return []
  }

  const [memes, categoriesRows] = await Promise.all([
    findMemesInOrder(memeIds, locale),
    findMemeCategories(memeIds)
  ])
  const categoriesByMemeId = new Map(
    categoriesRows.map(({ memeId, categories }) => {
      return [memeId, categories] as const
    })
  )

  return RELATED_MEMES_SCHEMA.parse(
    memes.map((meme) => {
      const categories = categoriesByMemeId.get(meme.id) ?? []

      return {
        ...meme,
        categoryTitles: categories.map((category) => {
          return (
            findTranslationByLocale(category.translations, locale)?.title ??
            category.title
          )
        }),
        categorySlugs: categories.map(({ slug }) => {
          return slug
        })
      }
    })
  )
}

type FindRelatedMemesParams = {
  memeId: string
  locale: Locale
}

const findRecommendedMemes = async ({
  memeId,
  locale
}: FindRelatedMemesParams) => {
  const meme = await findMemePageData(memeId)

  if (!meme) {
    return []
  }

  const recommendedIds = await recommendRelatedMemeIds({
    meme,
    locale,
    count: RELATED_MEMES_COUNT
  })

  return findRailMemes(recommendedIds, locale)
}

const readRecommendedMemes = async ({
  memeId,
  locale
}: FindRelatedMemesParams) => {
  try {
    return await findThroughRecommendCache({
      key: `related:${locale}:${memeId}:${RELATED_MEMES_COUNT}`,
      ttl: RELATED_MEMES_CACHE_TTL,
      parse: (data) => {
        return RELATED_MEMES_SCHEMA.safeParse(data).data ?? null
      },
      compute: () => {
        return findRecommendedMemes({ memeId, locale })
      }
    })
  } catch (error) {
    algoliaLogger.warn(
      { reason: String(error) },
      'Related-products recommendation unavailable'
    )

    return []
  }
}

type FindTrendingTopUpParams = {
  takenIds: ReadonlySet<string>
  count: number
  locale: Locale
}

const findTrendingTopUp = async ({
  takenIds,
  count,
  locale
}: FindTrendingTopUpParams) => {
  try {
    const trendingIds = await findTrendingFirstPageIds(
      VISIBLE_CONTENT_LOCALES[locale]
    )
    const topUpIds = trendingIds
      .filter((trendingId) => {
        return !takenIds.has(trendingId)
      })
      .slice(0, count)

    return await findRailMemes(topUpIds, locale)
  } catch (error) {
    algoliaLogger.warn(
      { reason: String(error) },
      'Trending top-up of related Memes unavailable'
    )

    return []
  }
}

export const findRelatedMemes = createServerOnlyFn(
  async ({ memeId, locale }: FindRelatedMemesParams) => {
    const recommendedMemes = await readRecommendedMemes({ memeId, locale })

    if (recommendedMemes.length >= RELATED_MEMES_COUNT) {
      return recommendedMemes
    }

    const topUpMemes = await findTrendingTopUp({
      takenIds: new Set([
        memeId,
        ...recommendedMemes.map((meme) => {
          return meme.id
        })
      ]),
      count: RELATED_MEMES_COUNT - recommendedMemes.length,
      locale
    })

    return [...recommendedMemes, ...topUpMemes]
  }
)
