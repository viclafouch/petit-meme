import { http, HttpResponse } from 'msw/http'
import { z } from 'zod'
import type {
  HighlightResult,
  Hit,
  IndexSettings,
  SearchParamsObject,
  SearchResponse
} from '@algolia/client-search'
import { answerAlgoliaCall, authorize, readBody } from './api'
import { rankRecords } from './ranking'
import { type AlgoliaRecord, readSearchableAttributes } from './settings'
import type { AlgoliaStore } from './store'
import { highlightValue, type QueryWord } from './text'

const DEFAULT_HITS_PER_PAGE = 20
const MAX_HITS_PER_PAGE = 1000
const PAGINATION_LIMITED_TO = 1000
const PROCESSING_TIME_MS = 1

export const ATTRIBUTE_LIST_SCHEMA = z.array(z.string())

const SEARCH_PARAMS_SHAPE = {
  query: z.string().optional(),
  page: z.int().min(0).optional(),
  hitsPerPage: z.int().min(0).max(MAX_HITS_PER_PAGE).optional(),
  filters: z.string().optional(),
  clickAnalytics: z.boolean().optional(),
  userToken: z.string().optional(),
  analyticsTags: z.array(z.string()).optional(),
  removeWordsIfNoResults: z.enum(['none', 'allOptional']).optional(),
  attributesToRetrieve: ATTRIBUTE_LIST_SCHEMA.optional(),
  attributesToHighlight: ATTRIBUTE_LIST_SCHEMA.optional(),
  attributesToSnippet: z.array(z.never()).optional()
} satisfies {
  [TKey in keyof SearchParamsObject]?: z.ZodType<SearchParamsObject[TKey]>
}

const SEARCH_PARAMS_SCHEMA = z.strictObject(
  SEARCH_PARAMS_SHAPE
) satisfies z.ZodType<SearchParamsObject>

export const retrieveAttributes = (
  record: AlgoliaRecord,
  attributesToRetrieve: readonly string[] = ['*']
): AlgoliaRecord => {
  const isEverythingRetrieved = attributesToRetrieve.includes('*')
  const excluded = new Set(
    attributesToRetrieve.flatMap((attribute) => {
      return attribute.startsWith('-') ? [attribute.slice(1)] : []
    })
  )
  const included = new Set(attributesToRetrieve)

  return {
    ...Object.fromEntries(
      Object.entries(record).filter(([name]) => {
        return isEverythingRetrieved ? !excluded.has(name) : included.has(name)
      })
    ),
    objectID: record.objectID
  }
}

type BuildHighlightResultParams = {
  hit: AlgoliaRecord
  settings: IndexSettings
  queryWords: QueryWord[]
  attributesToHighlight: readonly string[] | undefined
}

const buildHighlightResult = ({
  hit,
  settings,
  queryWords,
  attributesToHighlight
}: BuildHighlightResultParams) => {
  const names =
    attributesToHighlight ??
    readSearchableAttributes(settings, hit).map(({ name }) => {
      return name
    })
  const highlightedNames = names.includes('*') ? Object.keys(hit) : names
  const entries = highlightedNames.flatMap(
    (name): [string, HighlightResult][] => {
      const highlight =
        name === 'objectID' || !Object.hasOwn(hit, name)
          ? null
          : highlightValue(hit[name], queryWords)

      return highlight === null ? [] : [[name, highlight]]
    }
  )

  return entries.length === 0 ? null : Object.fromEntries(entries)
}

const toParamsString = (params: Record<string, unknown>) => {
  return new URLSearchParams(
    Object.entries(params).map(([name, value]) => {
      return [name, typeof value === 'string' ? value : JSON.stringify(value)]
    })
  ).toString()
}

const generateQueryId = () => {
  return crypto.randomUUID().replaceAll('-', '')
}

type SearchIndexParams = {
  store: AlgoliaStore
  indexName: string
  params: z.output<typeof SEARCH_PARAMS_SCHEMA>
}

const searchIndex = ({ store, indexName, params }: SearchIndexParams) => {
  const index = store.readIndex(indexName)
  const { settings } = index
  const { queryWords, records } = rankRecords({
    ...params,
    records: store.readRecords(index),
    settings
  })
  const hitsPerPage =
    params.hitsPerPage ?? settings.hitsPerPage ?? DEFAULT_HITS_PER_PAGE
  const page = params.page ?? 0
  const reachable = records.slice(0, PAGINATION_LIMITED_TO)
  const hits = reachable
    .slice(page * hitsPerPage, (page + 1) * hitsPerPage)
    .map((record): Hit<AlgoliaRecord> => {
      const hit = retrieveAttributes(record, params.attributesToRetrieve)
      const highlightResult = buildHighlightResult({
        hit,
        settings,
        queryWords,
        attributesToHighlight: params.attributesToHighlight
      })

      return highlightResult === null
        ? hit
        : { ...hit, _highlightResult: highlightResult }
    })

  return {
    hits,
    nbHits: records.length,
    page,
    nbPages: hitsPerPage === 0 ? 0 : Math.ceil(reachable.length / hitsPerPage),
    hitsPerPage,
    exhaustiveNbHits: true,
    exhaustiveTypo: true,
    exhaustive: { nbHits: true, typo: true },
    query: params.query ?? '',
    params: toParamsString(params),
    processingTimeMS: PROCESSING_TIME_MS,
    ...(params.clickAnalytics ? { queryID: generateQueryId() } : {})
  } satisfies SearchResponse<AlgoliaRecord>
}

export const buildSearchHandler = (store: AlgoliaStore) => {
  return http.post('/1/indexes/:indexName/query', ({ request, params }) => {
    return answerAlgoliaCall(async () => {
      authorize(request, 'search')
      store.countSearchRequest()

      return HttpResponse.json(
        searchIndex({
          store,
          indexName: decodeURIComponent(String(params.indexName)),
          params: await readBody(request, SEARCH_PARAMS_SCHEMA)
        })
      )
    })
  })
}
