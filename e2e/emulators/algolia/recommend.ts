import { http, HttpResponse } from 'msw/http'
import { z } from 'zod'
import type {
  FallbackParams,
  GetRecommendationsParams,
  GetRecommendationsResponse,
  RecommendationsResults,
  RecommendHit,
  RecommendSearchParams,
  RelatedQuery,
  TrendingItemsQuery
} from '@algolia/recommend'
import { answerAlgoliaCall, authorize, readBody } from './api'
import { rankRecords } from './ranking'
import { ATTRIBUTE_LIST_SCHEMA, retrieveAttributes } from './search'
import { type AlgoliaRecord, readStrings } from './settings'
import type { AlgoliaStore } from './store'

const MAX_SCORE = 100
const MAX_RECOMMENDATIONS = 30
const PROCESSING_TIME_MS = 1

const QUERY_PARAMETERS_SCHEMA = z.strictObject({
  filters: z.string().optional(),
  attributesToRetrieve: ATTRIBUTE_LIST_SCHEMA.optional()
}) satisfies z.ZodType<RecommendSearchParams>

const FALLBACK_PARAMETERS_SCHEMA = z.strictObject({
  query: z.string().optional(),
  filters: z.string().optional(),
  attributesToRetrieve: ATTRIBUTE_LIST_SCHEMA.optional()
}) satisfies z.ZodType<FallbackParams>

const BASE_REQUEST_SHAPE = {
  indexName: z.string().min(1),
  threshold: z.number().min(0).max(MAX_SCORE),
  maxRecommendations: z.int().min(1).max(MAX_RECOMMENDATIONS).optional(),
  queryParameters: QUERY_PARAMETERS_SCHEMA.optional(),
  fallbackParameters: FALLBACK_PARAMETERS_SCHEMA.optional()
}

const TRENDING_ITEMS_SHAPE = {
  ...BASE_REQUEST_SHAPE,
  model: z.literal('trending-items')
} satisfies {
  [TKey in keyof TrendingItemsQuery]?: z.ZodType<TrendingItemsQuery[TKey]>
}

const RELATED_PRODUCTS_SHAPE = {
  ...BASE_REQUEST_SHAPE,
  model: z.literal('related-products'),
  objectID: z.string().min(1)
} satisfies { [TKey in keyof RelatedQuery]?: z.ZodType<RelatedQuery[TKey]> }

const RECOMMENDATIONS_SCHEMA = z.strictObject({
  requests: z
    .array(
      z.discriminatedUnion('model', [
        z.strictObject(TRENDING_ITEMS_SHAPE),
        z.strictObject(RELATED_PRODUCTS_SHAPE)
      ])
    )
    .min(1)
}) satisfies z.ZodType<GetRecommendationsParams>

type RecommendationRequest = z.output<
  typeof RECOMMENDATIONS_SCHEMA
>['requests'][number]

const rankRelatedRecords = (
  records: AlgoliaRecord[],
  sourceObjectId: string
) => {
  const source = records.find(({ objectID }) => {
    return objectID === sourceObjectId
  })
  const sourceCategories = new Set(readStrings(source?.categorySlugs))
  const countSharedCategories = (record: AlgoliaRecord) => {
    return readStrings(record.categorySlugs).filter((slug) => {
      return sourceCategories.has(slug)
    }).length
  }

  return records
    .filter((record) => {
      return (
        record.objectID !== sourceObjectId && countSharedCategories(record) > 0
      )
    })
    .toSorted((first, second) => {
      return countSharedCategories(second) - countSharedCategories(first)
    })
}

type RecommendParams = {
  store: AlgoliaStore
  request: RecommendationRequest
}

const recommend = ({ store, request }: RecommendParams) => {
  const index = store.readIndex(request.indexName)
  const records = store.readRecords(index)
  const { queryParameters, fallbackParameters, threshold } = request
  const maxRecommendations = request.maxRecommendations ?? MAX_RECOMMENDATIONS
  const sourceObjectId =
    request.model === 'related-products' ? request.objectID : null
  const filtered = rankRecords({
    records,
    settings: index.settings,
    filters: queryParameters?.filters
  }).records
  const recommended =
    sourceObjectId === null
      ? filtered
      : rankRelatedRecords(filtered, sourceObjectId)
  const hits: RecommendHit[] = recommended
    .map((record, rank) => {
      return {
        ...retrieveAttributes(record, queryParameters?.attributesToRetrieve),
        _score: MAX_SCORE - rank
      }
    })
    .filter(({ _score }) => {
      return _score >= threshold
    })
    .slice(0, maxRecommendations)

  if (hits.length < maxRecommendations && fallbackParameters) {
    const taken = new Set([
      sourceObjectId,
      ...hits.map(({ objectID }) => {
        return objectID
      })
    ])
    const fallbackHits = rankRecords({
      records,
      settings: index.settings,
      query: fallbackParameters.query,
      filters: fallbackParameters.filters
    })
      .records.filter(({ objectID }) => {
        return !taken.has(objectID)
      })
      .slice(0, maxRecommendations - hits.length)
      .map((record) => {
        return retrieveAttributes(
          record,
          fallbackParameters.attributesToRetrieve
        )
      })

    hits.push(...fallbackHits)
  }

  return {
    hits,
    processingTimeMS: PROCESSING_TIME_MS
  } satisfies RecommendationsResults
}

export const buildRecommendHandler = (store: AlgoliaStore) => {
  return http.post('/1/indexes/*/recommendations', ({ request }) => {
    return answerAlgoliaCall(async () => {
      authorize(request, 'search')
      const { requests } = await readBody(request, RECOMMENDATIONS_SCHEMA)

      return HttpResponse.json({
        results: requests.map((recommendRequest) => {
          return recommend({ store, request: recommendRequest })
        })
      } satisfies GetRecommendationsResponse)
    })
  })
}
