import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MINUTE } from '~/constants/time'
import { resolveLikePrisma } from '~/db/__tests__/prisma.fakes'
import { prismaClient } from '~/db/client.server'
import {
  invalidateCategoriesCache,
  readCachedCategories,
  readCachedCategoryMemeCounts,
  refreshCategoriesCache
} from '~/server/category/category.server'
import { buildFakeMeme } from '~/server/meme/__tests__/meme.fakes'
import { withdrawMeme } from '~/server/meme/cached-meme.server'
import {
  readLibraryIndex,
  refreshLibraryIndex
} from '~/server/meme/library-index.server'
import {
  readTrendingMemes,
  refreshTrendingMemes
} from '~/server/meme/trending.server'
import { createFakeRuntimeCache } from '~/server/platforms/__tests__/runtime-cache.fakes'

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

const PUBLISHED_AT = new Date('2026-11-01T10:00:00.000Z')
const CATEGORY = {
  id: 'chats',
  title: 'Chats',
  slug: 'chats',
  keywords: [],
  family: null,
  emoji: null,
  createdAt: PUBLISHED_AT,
  updatedAt: PUBLISHED_AT,
  translations: [],
  _count: { memes: 1 }
}

const MEME_ID = 'meme-id'

const buildTrendingRow = () => {
  const { categories, _count, ...trendingRow } = buildFakeMeme({ id: MEME_ID })

  return { memeId: MEME_ID, ...trendingRow }
}

const spyOnSqlStatements = () => {
  const queryRaw = vi
    .spyOn(prismaClient, '$queryRaw')
    .mockReturnValue(resolveLikePrisma([buildTrendingRow()]))
  const findMemes = vi
    .spyOn(prismaClient.meme, 'findMany')
    .mockReturnValue(resolveLikePrisma([]))
  const spies = [
    queryRaw,
    findMemes,
    vi.spyOn(prismaClient.meme, 'count').mockReturnValue(resolveLikePrisma(1)),
    vi
      .spyOn(prismaClient.category, 'findMany')
      .mockReturnValue(resolveLikePrisma([CATEGORY])),
    vi
      .spyOn(prismaClient.memeCategory, 'groupBy')
      .mockReturnValue(
        resolveLikePrisma([{ categoryId: 'chats', _count: { _all: 1 } }])
      )
  ]

  return {
    queryRaw,
    findMemes,
    count: () => {
      return spies.reduce((total, spy) => {
        return total + spy.mock.calls.length
      }, 0)
    },
    clear: () => {
      for (const spy of spies) {
        spy.mockClear()
      }
    }
  }
}

const readPublicLists = async (locale: 'fr' | 'en') => {
  return {
    trending: await readTrendingMemes(locale),
    categories: await readCachedCategories(),
    counts: await readCachedCategoryMemeCounts(locale)
  }
}

describe('the cached lists', () => {
  let sql: ReturnType<typeof spyOnSqlStatements>

  beforeEach(() => {
    vi.useFakeTimers()
    sql = spyOnSqlStatements()
  })

  afterEach(async () => {
    await invalidateCategoriesCache()
    reset()
    vi.useRealTimers()
  })

  it.each(['fr', 'en'] as const)(
    'should answer a second read without a SQL statement, in %s',
    async (locale) => {
      const fresh = await readPublicLists(locale)

      expect(sql.count()).toBeGreaterThan(0)

      sql.clear()

      expect(fresh).toMatchObject(await readPublicLists(locale))
      expect(sql.count()).toBe(0)
    }
  )

  it.each(['fr', 'en'] as const)(
    'should answer the first read after the nightly sync without a SQL statement, in %s',
    async (locale) => {
      await refreshTrendingMemes()
      await refreshCategoriesCache()
      await refreshLibraryIndex()
      sql.clear()

      await readPublicLists(locale)
      await readLibraryIndex(locale)

      expect(sql.count()).toBe(0)
    }
  )

  it('should keep the Categories in memory for a minute, then read the cache', async () => {
    await Promise.all([
      readCachedCategoryMemeCounts('fr'),
      readCachedCategoryMemeCounts('fr')
    ])
    const get = vi.spyOn(cache, 'get')
    sql.clear()

    await readCachedCategoryMemeCounts('fr')

    expect(get).not.toHaveBeenCalled()

    vi.advanceTimersByTime(MINUTE)
    await readCachedCategoryMemeCounts('fr')

    expect(get).toHaveBeenCalledTimes(1)
    expect(sql.count()).toBe(0)
  })

  it('should read the Categories again after an edit', async () => {
    await readCachedCategories()
    sql.clear()

    await invalidateCategoriesCache()
    await readCachedCategories()

    expect(sql.count()).toBe(1)
  })

  it.each(['fr', 'en'] as const)(
    'should drop an archived Meme from the trending list, in %s',
    async (locale) => {
      expect(await readTrendingMemes(locale)).toHaveLength(1)

      sql.queryRaw.mockReturnValue(resolveLikePrisma([]))

      const withdrawal = withdrawMeme(MEME_ID)
      await vi.advanceTimersByTimeAsync(0)

      expect(await readTrendingMemes(locale)).toStrictEqual([])

      await vi.runAllTimersAsync()

      expect(await withdrawal).toBe(true)
    }
  )

  it.each(['fr', 'en'] as const)(
    'should drop an archived Meme from the library index, in %s',
    async (locale) => {
      sql.findMemes.mockReturnValue(
        resolveLikePrisma([buildFakeMeme({ id: MEME_ID })])
      )

      expect(await readLibraryIndex(locale)).toHaveLength(1)

      sql.findMemes.mockReturnValue(resolveLikePrisma([]))

      const withdrawal = withdrawMeme(MEME_ID)
      await vi.advanceTimersByTimeAsync(0)

      expect(await readLibraryIndex(locale)).toStrictEqual([])

      await vi.runAllTimersAsync()

      expect(await withdrawal).toBe(true)
    }
  )

  it('should read the library index once, then again after a Category edit', async () => {
    await readLibraryIndex('fr')
    await readLibraryIndex('fr')

    expect(sql.findMemes).toHaveBeenCalledTimes(1)

    await invalidateCategoriesCache()
    await readLibraryIndex('fr')

    expect(sql.findMemes).toHaveBeenCalledTimes(2)
  })
})
