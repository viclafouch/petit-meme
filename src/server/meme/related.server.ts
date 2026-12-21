import { createServerOnlyFn } from '@tanstack/react-start'
import {
  MEME_ALGOLIA_INCLUDE,
  RELATED_MEMES_CACHE_TTL,
  RELATED_MEMES_COUNT
} from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import { orderByIds } from '~/helpers/array'
import {
  localizeMeme,
  resolveCategoryTranslation,
  VISIBLE_CONTENT_LOCALES
} from '~/helpers/i18n-content'
import { algoliaLogger } from '~/lib/logger'
import type { Locale } from '~/paraglide/runtime'
import {
  recommendRelatedMemeIds,
  RELATED_MEMES_SCHEMA
} from '~/server/meme/meme-index.server'
import { buildVisibleMemeWhere } from '~/server/meme/published-meme.server'
import { findThroughRecommendCache } from '~/server/meme/recommend-cache.server'
import { findTrendingFirstPageIds } from '~/server/meme/trending.server'

const findRailMemes = async (memeIds: string[], locale: Locale) => {
  if (memeIds.length === 0) {
    return []
  }

  const memes = await prismaClient.meme.findMany({
    where: {
      ...buildVisibleMemeWhere(VISIBLE_CONTENT_LOCALES[locale]),
      id: { in: memeIds }
    },
    include: MEME_ALGOLIA_INCLUDE
  })

  const railMemes = orderByIds(memes, memeIds).map(
    ({ categories, ...meme }) => {
      return {
        ...localizeMeme(meme, locale),
        categoryTitles: categories.map(({ category }) => {
          return resolveCategoryTranslation({
            translations: category.translations,
            requestedLocale: locale,
            fallback: category
          }).title
        }),
        categorySlugs: categories.map(({ category }) => {
          return category.slug
        })
      }
    }
  )

  return RELATED_MEMES_SCHEMA.parse(railMemes)
}

type FindRelatedMemesParams = {
  memeId: string
  locale: Locale
}

const findRecommendedMemes = async ({
  memeId,
  locale
}: FindRelatedMemesParams) => {
  const meme = await prismaClient.meme.findUnique({
    where: { id: memeId },
    include: MEME_ALGOLIA_INCLUDE
  })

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
