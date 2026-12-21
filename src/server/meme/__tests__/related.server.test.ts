import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type MemeAlgoliaData, RELATED_MEMES_COUNT } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
import { localizeMemes } from '~/helpers/i18n-content'
import { findMemePageData } from '~/server/meme/meme-page.server'
import { findRelatedMemes } from '~/server/meme/related.server'
import { findMemesInOrder } from '~/server/meme/trending.server'
import {
  buildAlgoliaPublishedFilter,
  getAlgoliaRecommendClient,
  resolveAlgoliaIndexName
} from '~/server/platforms/algolia.server'

const PUBLISHED_AT = new Date('2026-11-01T10:00:00.000Z')
const CACHE_EXPIRES_AT = new Date('2999-01-01T00:00:00.000Z')

const FRENCH_MEME: MemeAlgoliaData = {
  id: 'meme-french',
  title: 'Des bubulles',
  description: '',
  keywords: ['Drôle', 'réaction', 'bière', 'coupe de champagne'],
  contentLocale: 'FR',
  status: 'PUBLISHED',
  viewCount: 3,
  shareCount: 0,
  downloadCount: 0,
  tweetUrl: null,
  videoId: 7,
  createdAt: PUBLISHED_AT,
  updatedAt: PUBLISHED_AT,
  publishedAt: PUBLISHED_AT,
  video: {
    id: 7,
    bunnyId: 'bunny-french',
    duration: 9,
    width: 1080,
    height: 1920,
    bunnyStatus: 4
  },
  translations: [],
  categories: []
}

const buildUniversalMeme = (id: string): MemeAlgoliaData => {
  return {
    ...FRENCH_MEME,
    id,
    title: `${id} en français`,
    contentLocale: 'UNIVERSAL',
    translations: [
      {
        id: `${id}-en`,
        memeId: id,
        locale: 'en',
        title: `${id} in English`,
        description: '',
        keywords: [],
        createdAt: PUBLISHED_AT,
        updatedAt: PUBLISHED_AT
      }
    ]
  }
}

vi.mock(import('~/server/meme/meme-page.server'), () => {
  return { findMemePageData: vi.fn() }
})
vi.mock(import('~/server/meme/trending.server'), async (importOriginal) => {
  return { ...(await importOriginal()), findMemesInOrder: vi.fn() }
})
vi.stubEnv('VITE_ALGOLIA_APP_ID', 'app-id')
vi.stubEnv('ALGOLIA_SEARCH_KEY', 'search-key')

const getRecommendations = vi.spyOn(
  getAlgoliaRecommendClient(),
  'getRecommendations'
)

const stubCache = (cachedByKeyPrefix: Record<string, Prisma.JsonValue>) => {
  vi.spyOn(prismaClient.recommendCache, 'findUnique').mockImplementation(
    // @ts-expect-error -- the cache row stands in for Prisma's fluent client
    async ({ where }) => {
      const prefix = Object.keys(cachedByKeyPrefix).find((candidate) => {
        return where.key?.startsWith(candidate)
      })

      return prefix
        ? {
            key: where.key,
            data: cachedByKeyPrefix[prefix],
            expiresAt: CACHE_EXPIRES_AT,
            createdAt: PUBLISHED_AT
          }
        : null
    }
  )
}

const TRENDING_IDS = Array.from({ length: 30 }, (_, index) => {
  return `trending-${index}`
})

const readFirstRequest = () => {
  const [params] = getRecommendations.mock.calls[0] ?? []

  return params && 'requests' in params ? params.requests[0] : undefined
}

describe('findRelatedMemes', () => {
  beforeEach(() => {
    vi.spyOn(prismaClient.recommendCache, 'upsert').mockResolvedValue({
      key: '',
      data: [],
      expiresAt: CACHE_EXPIRES_AT,
      createdAt: PUBLISHED_AT
    })
    vi.spyOn(prismaClient, '$queryRaw').mockResolvedValue([])
    vi.mocked(findMemePageData).mockResolvedValue({
      ...FRENCH_MEME,
      _count: { bookmarkedBy: 0 }
    })
    vi.mocked(findMemesInOrder).mockImplementation(async (memeIds, locale) => {
      return localizeMemes(memeIds.map(buildUniversalMeme), locale)
    })
    stubCache({ 'trending-category': TRENDING_IDS })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('should ask the French index for a French Meme opened in English', async () => {
    getRecommendations.mockResolvedValue({
      results: [{ hits: [{ objectID: 'recommended' }], processingTimeMS: 1 }]
    })

    const memes = await findRelatedMemes({
      memeId: FRENCH_MEME.id,
      locale: 'en'
    })

    expect(readFirstRequest()).toMatchObject({
      indexName: resolveAlgoliaIndexName('fr'),
      queryParameters: { filters: buildAlgoliaPublishedFilter(['EN']) }
    })
    expect(memes[0]).toMatchObject({
      id: 'recommended',
      title: 'recommended in English'
    })
  })

  it('should complete the model with the subject of the Meme, without the words every Meme carries', async () => {
    getRecommendations.mockResolvedValue({ results: [] })

    await findRelatedMemes({ memeId: FRENCH_MEME.id, locale: 'fr' })

    expect(readFirstRequest()).toMatchObject({
      fallbackParameters: {
        optionalWords: ['biere', 'coupe', 'de', 'champagne']
      }
    })
  })

  it('should fill a short list with the trending Memes, each one once', async () => {
    getRecommendations.mockResolvedValue({
      results: [{ hits: [{ objectID: 'trending-0' }], processingTimeMS: 1 }]
    })

    const memes = await findRelatedMemes({
      memeId: FRENCH_MEME.id,
      locale: 'fr'
    })
    const memeIds = memes.map(({ id }) => {
      return id
    })

    expect(memeIds).toStrictEqual(TRENDING_IDS.slice(0, RELATED_MEMES_COUNT))
  })

  it('should show the trending Memes when Algolia refuses the call', async () => {
    getRecommendations.mockRejectedValue(new Error('ObjectID does not exist'))

    const memes = await findRelatedMemes({
      memeId: FRENCH_MEME.id,
      locale: 'fr'
    })

    expect(memes).toHaveLength(RELATED_MEMES_COUNT)
  })

  it('should not pay for a call about a Meme that does not exist', async () => {
    vi.mocked(findMemePageData).mockResolvedValue(null)

    await findRelatedMemes({ memeId: 'unknown', locale: 'fr' })

    expect(getRecommendations).not.toHaveBeenCalled()
  })

  it('should keep a Meme cached before its video dimensions were known', async () => {
    const { width, height, ...videoWithoutDimensions } = FRENCH_MEME.video
    const cachedMeme: Prisma.JsonValue = {
      id: 'cached',
      title: 'Il a dit quoi ?',
      description: '',
      keywords: [],
      contentLocale: 'FR',
      status: 'PUBLISHED',
      viewCount: 3,
      shareCount: 0,
      downloadCount: 0,
      tweetUrl: null,
      videoId: 7,
      createdAt: PUBLISHED_AT.toISOString(),
      updatedAt: PUBLISHED_AT.toISOString(),
      publishedAt: PUBLISHED_AT.toISOString(),
      video: videoWithoutDimensions
    }
    stubCache({
      'related:': [cachedMeme],
      'trending-category': TRENDING_IDS
    })

    const [meme] = await findRelatedMemes({
      memeId: FRENCH_MEME.id,
      locale: 'fr'
    })

    expect(meme).toMatchObject({
      id: 'cached',
      video: { width: null, height: null }
    })
    expect(getRecommendations).not.toHaveBeenCalled()
  })
})
