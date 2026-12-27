import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RELATED_MEMES_COUNT } from '~/constants/meme'
import { buildFakeMeme } from '~/server/meme/__tests__/meme.fakes'
import {
  findMemePageData,
  type MemePageData
} from '~/server/meme/meme-page.server'
import { findRelatedMemes } from '~/server/meme/related.server'
import { readTrendingMemes } from '~/server/meme/trending.server'
import { createFakeRuntimeCache } from '~/server/platforms/__tests__/runtime-cache.fakes'
import {
  buildAlgoliaPublishedFilter,
  getAlgoliaRecommendClient,
  resolveAlgoliaIndexName
} from '~/server/platforms/algolia.server'

const FRENCH_MEME = buildFakeMeme({
  id: 'meme-french',
  title: 'Des bubulles',
  keywords: ['Drôle', 'réaction', 'bière', 'coupe de champagne'],
  contentLocale: 'FR',
  translations: [],
  categories: []
})

const ARCHIVED_MEME = buildFakeMeme({ id: 'archived', status: 'ARCHIVED' })

const KNOWN_MEMES = new Map([
  [FRENCH_MEME.id, FRENCH_MEME],
  [ARCHIVED_MEME.id, ARCHIVED_MEME]
])

const { cache, reset } = createFakeRuntimeCache()

vi.mock(
  import('~/server/meme/library-cache.server'),
  async (importOriginal) => {
    return {
      ...(await importOriginal()),
      getLibraryCache: () => {
        return cache
      }
    }
  }
)
vi.mock(import('~/server/meme/meme-page.server'), () => {
  return { findMemePageData: vi.fn<typeof findMemePageData>() }
})
vi.mock(import('~/server/meme/trending.server'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    readTrendingMemes: vi.fn<typeof readTrendingMemes>()
  }
})

const spyOnRecommendations = () => {
  return vi.spyOn(getAlgoliaRecommendClient(), 'getRecommendations')
}

let getRecommendations: ReturnType<typeof spyOnRecommendations>

const TRENDING_IDS = Array.from({ length: 30 }, (_, index) => {
  return `trending-${index}`
})

const storeInDatabase = (findMeme: (memeId: string) => MemePageData | null) => {
  vi.mocked(findMemePageData).mockImplementation(async (memeId) => {
    return KNOWN_MEMES.get(memeId) ?? findMeme(memeId)
  })
}

const recommend = (...memeIds: string[]) => {
  getRecommendations.mockResolvedValue({
    results: [
      {
        hits: memeIds.map((objectID) => {
          return { objectID }
        }),
        processingTimeMS: 1
      }
    ]
  })
}

const readFirstRequest = () => {
  const [params] = getRecommendations.mock.calls[0] ?? []

  return params && 'requests' in params ? params.requests[0] : undefined
}

describe('findRelatedMemes', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_ALGOLIA_APP_ID', 'app-id')
    vi.stubEnv('ALGOLIA_SEARCH_KEY', 'search-key')
    getRecommendations = spyOnRecommendations()
    storeInDatabase((id) => {
      return buildFakeMeme({ id })
    })
    vi.mocked(readTrendingMemes).mockResolvedValue(
      TRENDING_IDS.map((id) => {
        return buildFakeMeme({ id })
      })
    )
  })

  afterEach(() => {
    reset()
  })

  it('should ask the French index for a French Meme opened in English', async () => {
    recommend('recommended')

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
      title: 'Meme title',
      categoryTitles: ['Cats'],
      categorySlugs: ['chats']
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
    recommend('trending-0')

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
    storeInDatabase(() => {
      return null
    })

    await findRelatedMemes({ memeId: 'unknown', locale: 'fr' })

    expect(getRecommendations).not.toHaveBeenCalled()
  })

  it.each(['fr', 'en'] as const)(
    'should answer again without the database nor Algolia, in %s',
    async (locale) => {
      recommend('recommended')
      const params = { memeId: FRENCH_MEME.id, locale }
      const fresh = await findRelatedMemes(params)
      vi.mocked(findMemePageData).mockClear()
      getRecommendations.mockClear()

      expect(await findRelatedMemes(params)).toStrictEqual(fresh)
      expect(findMemePageData).not.toHaveBeenCalled()
      expect(getRecommendations).not.toHaveBeenCalled()
    }
  )

  it('should leave out a recommended Meme that is no longer Published', async () => {
    recommend(ARCHIVED_MEME.id, 'recommended')

    const [meme] = await findRelatedMemes({
      memeId: FRENCH_MEME.id,
      locale: 'fr'
    })

    expect(meme?.id).toBe('recommended')
  })

  it('should leave a French Meme out of the English list', async () => {
    recommend(FRENCH_MEME.id, 'recommended')

    const [meme] = await findRelatedMemes({ memeId: 'opened', locale: 'en' })

    expect(meme?.id).toBe('recommended')
  })
})
