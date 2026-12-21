import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import {
  MEMES_FILTERS_SCHEMA,
  MEMES_PER_PAGE,
  TRENDING_MEMES_COUNT,
  type MemesSort
} from '~/constants/meme'
import { VISIBLE_CONTENT_LOCALES } from '~/helpers/i18n-content'
import { resolveMemesSort } from '~/helpers/memes-sort'
import { getLocale, type Locale } from '~/paraglide/runtime'
import {
  type ListLibraryMemesParams,
  findLibraryMemes
} from '~/server/meme/meme-database-search.server'
import { countMemes, searchMemes } from '~/server/meme/meme-index.server'
import { findRelatedMemes } from '~/server/meme/related.server'
import {
  findMemesInOrder,
  findTrendingFirstPageIds,
  findTrendingMemes
} from '~/server/meme/trending.server'
import { matchIsAlgoliaSearchCapped } from '~/server/platforms/algolia-search-cap.server'
import {
  buildAlgoliaExclusionFilter,
  buildAlgoliaPublishedFilter,
  readConsentedAlgoliaUserToken,
  resolveAlgoliaIndexName,
  resolveAlgoliaReplicaPopular,
  resolveAlgoliaReplicaRecent
} from '~/server/platforms/algolia.server'

const SORT_INDEX_RESOLVERS = {
  relevance: resolveAlgoliaIndexName,
  trending: resolveAlgoliaIndexName,
  new: resolveAlgoliaReplicaRecent,
  popular: resolveAlgoliaReplicaPopular
} as const satisfies Record<MemesSort, (locale: Locale) => string>

const buildCategoryFilters = (category: string | undefined) => {
  const filters = [buildAlgoliaPublishedFilter()]

  if (category) {
    filters.push(`categorySlugs:"${category}"`)
  }

  return filters.join(' AND ')
}

const listTrendingMemesPage = async (locale: Locale, page: number) => {
  const firstPageIds = await findTrendingFirstPageIds(
    VISIBLE_CONTENT_LOCALES[locale]
  )
  const indexName = resolveAlgoliaIndexName(locale)
  const filters = [
    buildAlgoliaPublishedFilter(),
    buildAlgoliaExclusionFilter(firstPageIds)
  ]
    .filter(Boolean)
    .join(' AND ')

  if (page <= 1) {
    const [memes, remainingCount] = await Promise.all([
      findMemesInOrder(firstPageIds, locale),
      countMemes({
        cacheKey: `trending-remaining:${indexName}`,
        indexName,
        filters
      })
    ])

    return {
      memes,
      queryID: undefined,
      page: 1,
      total: firstPageIds.length + remainingCount,
      hasNextPage: remainingCount > 0
    }
  }

  const trendingPage = await searchMemes({
    cacheKey: `trending-page:${indexName}:${page}`,
    indexName,
    query: '',
    page: page - 2,
    hitsPerPage: MEMES_PER_PAGE,
    filters,
    userToken: readConsentedAlgoliaUserToken()
  })

  return {
    memes: trendingPage.memes,
    queryID: trendingPage.queryID,
    page,
    total: firstPageIds.length + trendingPage.totalHits,
    hasNextPage: page - 1 < trendingPage.totalPages
  }
}

const listMemesFromAlgolia = async ({
  locale,
  page,
  sort,
  query,
  category
}: ListLibraryMemesParams) => {
  if (sort === 'trending' && !query && !category) {
    return listTrendingMemesPage(locale, page)
  }

  const indexName = SORT_INDEX_RESOLVERS[sort](locale)
  const searchPage = await searchMemes({
    cacheKey: `${indexName}:${query ?? ''}:${page}:${category ?? ''}`,
    indexName,
    query,
    page: page - 1,
    hitsPerPage: MEMES_PER_PAGE,
    filters: buildCategoryFilters(category),
    userToken: readConsentedAlgoliaUserToken(),
    isHighlighted: Boolean(query)
  })

  return {
    memes: searchPage.memes,
    queryID: searchPage.queryID,
    page,
    total: searchPage.totalHits,
    hasNextPage: page < searchPage.totalPages
  }
}

export const listMemes = createServerFn({ method: 'GET' })
  .validator(MEMES_FILTERS_SCHEMA)
  .handler(async ({ data }) => {
    const params = {
      locale: getLocale(),
      page: data.page ?? 1,
      sort: resolveMemesSort(data),
      query: data.query,
      category: data.category
    }

    return (await matchIsAlgoliaSearchCapped())
      ? findLibraryMemes(params)
      : listMemesFromAlgolia(params)
  })

export const listRelatedMemes = createServerFn({ method: 'GET' })
  .validator(z.object({ memeId: z.string() }))
  .handler(({ data }) => {
    return findRelatedMemes({ memeId: data.memeId, locale: getLocale() })
  })

export const listTrendingMemes = createServerFn({ method: 'GET' }).handler(
  () => {
    return findTrendingMemes({
      locale: getLocale(),
      count: TRENDING_MEMES_COUNT
    })
  }
)
