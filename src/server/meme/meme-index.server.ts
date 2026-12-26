import { z } from 'zod'
import type {
  HighlightResult,
  HighlightResultOption,
  Hit
} from '@algolia/client-search'
import { MemeContentLocale, MemeStatus } from '~/db/generated/prisma/enums'
import { parseHighlightedHtml } from '~/helpers/highlight'
import { algoliaLogger } from '~/lib/logger'
import type { MemeRecord } from '~/server/meme/meme-index-sync.server'
import { createAlgoliaCache } from '~/server/platforms/algolia-cache.server'
import { getAlgoliaSearchClient } from '~/server/platforms/algolia.server'

const PUBLIC_RETRIEVE = [
  '*',
  '-categoryTitles',
  '-categoryKeywords',
  '-categorySlugs',
  '-categoryCount',
  '-createdAtTime',
  '-publishedAtTime',
  '-imageURL'
] as const satisfies readonly string[]

const PUBLIC_SEARCH_PARAMS = {
  attributesToRetrieve: [...PUBLIC_RETRIEVE],
  attributesToSnippet: [] satisfies string[]
}

const ADMIN_SEARCH_PARAMS = {
  attributesToRetrieve: [
    '*',
    '-createdAtTime',
    '-publishedAtTime',
    '-imageURL'
  ],
  attributesToSnippet: [] satisfies string[]
}

const matchIsHighlightResultOption = (
  highlight: HighlightResult
): highlight is HighlightResultOption => {
  return !Array.isArray(highlight) && typeof highlight.matchLevel === 'string'
}

const getHighlightedTitle = (hit: Hit<MemeRecord>) => {
  const titleHighlight = hit._highlightResult?.title
  const isTitleMatched =
    titleHighlight !== undefined &&
    matchIsHighlightResultOption(titleHighlight) &&
    titleHighlight.matchLevel !== 'none'

  return isTitleMatched ? parseHighlightedHtml(titleHighlight.value) : undefined
}

const MEME_HIT_SCHEMA = z.object({
  objectID: z.string(),
  id: z.string(),
  title: z.string(),
  description: z.string(),
  keywords: z.array(z.string()),
  contentLocale: z.enum(MemeContentLocale).optional(),
  status: z.enum(MemeStatus),
  viewCount: z.number(),
  shareCount: z.number(),
  downloadCount: z.number(),
  tweetUrl: z.string().nullable(),
  videoId: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
  publishedAt: z.string().nullable(),
  video: z.object({
    id: z.number(),
    bunnyId: z.string(),
    duration: z.number(),
    width: z.number().nullable().default(null),
    height: z.number().nullable().default(null),
    bunnyStatus: z.number()
  }),
  categoryTitles: z.array(z.string()).default([]),
  categorySlugs: z.array(z.string()).default([])
})

const parseMemeHit = (hit: unknown) => {
  const parsedHit = MEME_HIT_SCHEMA.safeParse(hit)

  if (!parsedHit.success) {
    algoliaLogger.warn(
      { issues: parsedHit.error.issues },
      'Algolia hit does not match the meme schema'
    )

    return null
  }

  return parsedHit.data
}

export const RELATED_MEMES_SCHEMA = z.array(
  MEME_HIT_SCHEMA.omit({ objectID: true, keywords: true }).extend({
    contentLocale: z.enum(MemeContentLocale),
    createdAt: z.coerce.date(),
    updatedAt: z.coerce.date(),
    publishedAt: z.coerce.date().nullable()
  })
)

const MEMES_PAGE_SCHEMA = z.object({
  memes: z.array(
    MEME_HIT_SCHEMA.extend({
      highlightedTitle: z
        .array(z.object({ text: z.string(), isHighlighted: z.boolean() }))
        .optional()
    })
  ),
  queryID: z.string().optional(),
  page: z.number(),
  totalPages: z.number(),
  totalHits: z.number()
})

type MemeHitFields = {
  contentLocale?: MemeContentLocale
  createdAt: string | Date
  updatedAt: string | Date
  publishedAt: string | Date | null
}

const normalizeMemeHit = <THit extends MemeHitFields>(hit: THit) => {
  return {
    ...hit,
    contentLocale: hit.contentLocale ?? MemeContentLocale.FR,
    createdAt: new Date(hit.createdAt),
    updatedAt: new Date(hit.updatedAt),
    publishedAt:
      hit.publishedAt === null || hit.publishedAt === ''
        ? null
        : new Date(hit.publishedAt)
  }
}

type SearchMemesParams = {
  indexName: string
  page: number
  hitsPerPage: number
  query?: string
  filters?: string
  userToken?: string
  isHighlighted?: boolean
  removeWordsIfNoResults?: 'allOptional'
}

type CountMemesParams = {
  indexName: string
  filters: string
}

type SearchAdminMemesParams = {
  indexName: string
  query: string | undefined
  page: number
  hitsPerPage: number
  filters: string | undefined
}

type WithCacheKey<TParams> = TParams & { cacheKey?: string }

const fetchMemesPage = async ({
  indexName,
  query,
  page,
  hitsPerPage,
  filters,
  userToken,
  isHighlighted = false,
  removeWordsIfNoResults
}: SearchMemesParams) => {
  const response = await getAlgoliaSearchClient().searchSingleIndex<MemeRecord>(
    {
      indexName,
      searchParams: {
        query,
        page,
        hitsPerPage,
        filters,
        clickAnalytics: true,
        userToken,
        removeWordsIfNoResults,
        ...PUBLIC_SEARCH_PARAMS
      }
    }
  )

  return {
    memes: response.hits.flatMap((hit) => {
      const meme = parseMemeHit(hit)

      if (!meme) {
        return []
      }

      return [
        {
          ...meme,
          highlightedTitle: isHighlighted ? getHighlightedTitle(hit) : undefined
        }
      ]
    }),
    queryID: response.queryID,
    page: response.page ?? 0,
    totalPages: response.nbPages ?? 0,
    totalHits: response.nbHits ?? 0
  }
}

const fetchMemesCount = async ({ indexName, filters }: CountMemesParams) => {
  const response = await getAlgoliaSearchClient().searchSingleIndex({
    indexName,
    searchParams: {
      filters,
      hitsPerPage: 0,
      attributesToRetrieve: [],
      attributesToHighlight: [],
      attributesToSnippet: []
    }
  })

  return response.nbHits ?? 0
}

const readCachedMemesPage = createAlgoliaCache({
  schema: MEMES_PAGE_SCHEMA,
  fetchFresh: fetchMemesPage
})

const readCachedMemesCount = createAlgoliaCache({
  schema: z.number(),
  fetchFresh: fetchMemesCount
})

export const searchMemes = async ({
  cacheKey,
  ...params
}: WithCacheKey<SearchMemesParams>) => {
  const page =
    cacheKey === undefined
      ? await fetchMemesPage(params)
      : await readCachedMemesPage({ key: cacheKey, params })

  return { ...page, memes: page.memes.map(normalizeMemeHit) }
}

export const countMemes = ({
  cacheKey,
  ...params
}: WithCacheKey<CountMemesParams>) => {
  return cacheKey === undefined
    ? fetchMemesCount(params)
    : readCachedMemesCount({ key: cacheKey, params })
}

export const searchAdminMemes = async ({
  indexName,
  query,
  page,
  hitsPerPage,
  filters
}: SearchAdminMemesParams) => {
  const response = await getAlgoliaSearchClient().searchSingleIndex<MemeRecord>(
    {
      indexName,
      searchParams: {
        query,
        page,
        hitsPerPage,
        filters,
        ...ADMIN_SEARCH_PARAMS
      }
    }
  )

  return {
    hits: response.hits.map(normalizeMemeHit),
    page: response.page,
    totalPages: response.nbPages
  }
}
