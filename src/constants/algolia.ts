import type { IndexSettings, searchClient } from '@algolia/client-search'
import type { Locale } from '~/paraglide/runtime'

export type AlgoliaClientOptions = NonNullable<
  Parameters<typeof searchClient>[2]
>

export const ALGOLIA_FAIL_FAST_ON_RATE_LIMIT = {
  maxRateLimitRetries: 0
} as const satisfies AlgoliaClientOptions

export const ALGOLIA_WAIT_ON_RATE_LIMIT = {
  maxRateLimitRetries: 3
} as const satisfies AlgoliaClientOptions

export const ALGOLIA_BILLING_DAY_OF_MONTH = 13

export const ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD = 36_000

export const ALGOLIA_SEARCH_REQUESTS_WARNING_SHARE_OF_CAP = 0.8

export const ALGOLIA_FREE_SEARCH_REQUESTS_PER_BILLING_PERIOD = 10_000

export const ALGOLIA_SEARCH_REQUESTS_PER_BILLED_BATCH = 1000

export const ALGOLIA_USD_PER_BILLED_BATCH = 0.5

export type AlgoliaPeriodUsage = {
  searchRequests: number
  cap: number
  estimatedCostUsd: number
  capCostUsd: number
  periodStart: Date
  nextPeriodStart: Date
}

const ALGOLIA_SEARCHABLE_ATTRIBUTES = [
  'title',
  'description',
  'keywords',
  'categoryTitles',
  'categoryKeywords'
]

export const ALGOLIA_ATTRIBUTES_FOR_FACETING = [
  'filterOnly(status)',
  'searchable(categorySlugs)',
  'filterOnly(publishedAtTime)',
  'filterOnly(contentLocale)'
]

const ALGOLIA_CUSTOM_RANKING = [
  'desc(viewCount)',
  'desc(shareCount)',
  'desc(downloadCount)',
  'desc(publishedAtTime)'
]

export const ALGOLIA_PRIMARY_INDEX_SETTINGS = {
  fr: {
    searchableAttributes: ALGOLIA_SEARCHABLE_ATTRIBUTES,
    attributesForFaceting: ALGOLIA_ATTRIBUTES_FOR_FACETING,
    customRanking: ALGOLIA_CUSTOM_RANKING,
    queryLanguages: ['fr', 'en'],
    indexLanguages: ['fr', 'en'],
    ignorePlurals: ['fr', 'en'],
    removeStopWords: ['fr', 'en']
  },
  en: {
    searchableAttributes: ALGOLIA_SEARCHABLE_ATTRIBUTES,
    attributesForFaceting: ALGOLIA_ATTRIBUTES_FOR_FACETING,
    customRanking: ALGOLIA_CUSTOM_RANKING,
    queryLanguages: ['en'],
    indexLanguages: ['en'],
    ignorePlurals: ['en'],
    removeStopWords: ['en']
  }
} satisfies Record<Locale, IndexSettings>

export const ALGOLIA_REPLICA_CUSTOM_RANKINGS = {
  popular: ['desc(viewCount)', 'desc(shareCount)', 'desc(downloadCount)'],
  recent: ['desc(publishedAtTime)'],
  created: ['desc(createdAtTime)']
} satisfies Record<string, string[]>
