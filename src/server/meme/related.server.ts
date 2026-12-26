import { z } from 'zod'
import { createServerOnlyFn } from '@tanstack/react-start'
import { RELATED_MEMES_COUNT } from '~/constants/meme'
import { SEVEN_DAYS_IN_SECONDS } from '~/constants/time'
import { orderByIds } from '~/helpers/array'
import {
  localizeCategory,
  localizeMeme,
  VISIBLE_CONTENT_LOCALES
} from '~/helpers/i18n-content'
import { algoliaLogger } from '~/lib/logger'
import type { Locale } from '~/paraglide/runtime'
import {
  readMeme,
  readPublishedMeme,
  toMemeCacheTag
} from '~/server/meme/cached-meme.server'
import { getLibraryCache } from '~/server/meme/library-cache.server'
import { RELATED_MEMES_SCHEMA } from '~/server/meme/meme-index.server'
import type { MemePageData } from '~/server/meme/meme-page.server'
import { recommendRelatedMemeIds } from '~/server/meme/meme-recommendation.server'
import { readTrendingMemes } from '~/server/meme/trending.server'
import { fetchThroughRuntimeCache } from '~/server/platforms/vercel-runtime-cache.server'

const toRailMeme = (meme: MemePageData, locale: Locale) => {
  const categories = orderByIds(
    meme.categories.map(({ category }) => {
      return localizeCategory(category, locale)
    }),
    meme.categoryIdsInFilingOrder
  )

  return {
    ...localizeMeme(meme, locale),
    categoryTitles: categories.map(({ title }) => {
      return title
    }),
    categorySlugs: categories.map(({ slug }) => {
      return slug
    })
  }
}

const readRailMemes = async (memeIds: string[], locale: Locale) => {
  const memes = await Promise.all(memeIds.map(readPublishedMeme))

  return RELATED_MEMES_SCHEMA.parse(
    memes
      .filter((meme) => {
        return meme !== null
      })
      .filter(({ contentLocale }) => {
        return VISIBLE_CONTENT_LOCALES[locale].includes(contentLocale)
      })
      .map((meme) => {
        return toRailMeme(meme, locale)
      })
  )
}

type FindRelatedMemesParams = {
  memeId: string
  locale: Locale
}

const recommendMemeIds = async ({ memeId, locale }: FindRelatedMemesParams) => {
  const meme = await readMeme(memeId)

  return meme
    ? recommendRelatedMemeIds({ meme, locale, count: RELATED_MEMES_COUNT })
    : []
}

const readRecommendedMemes = async ({
  memeId,
  locale
}: FindRelatedMemesParams) => {
  try {
    const recommendedIds = await fetchThroughRuntimeCache({
      cache: getLibraryCache(),
      key: `related-${locale}-${memeId}-${RELATED_MEMES_COUNT}`,
      schema: z.array(z.string()),
      fetchFresh: () => {
        return recommendMemeIds({ memeId, locale })
      },
      toOptions: (ids) => {
        return ids.length > 0
          ? { ttl: SEVEN_DAYS_IN_SECONDS, tags: ids.map(toMemeCacheTag) }
          : null
      }
    })

    return await readRailMemes(recommendedIds, locale)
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
    const trendingMemes = await readTrendingMemes(locale)
    const topUpIds = trendingMemes
      .map(({ id }) => {
        return id
      })
      .filter((trendingId) => {
        return !takenIds.has(trendingId)
      })
      .slice(0, count)

    return await readRailMemes(topUpIds, locale)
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
