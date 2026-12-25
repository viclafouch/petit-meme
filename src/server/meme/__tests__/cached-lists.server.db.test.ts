import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MINUTE } from '~/constants/time'
import { spyOnSqlStatements, storeMeme } from '~/db/__tests__/rows.fakes'
import { db } from '~/db/client.server'
import { MemeStatus } from '~/db/enums'
import {
  invalidateCategoriesCache,
  readCachedCategories,
  readCachedCategoryMemeCounts,
  refreshCategoriesCache
} from '~/server/category/category.server'
import { withdrawMeme } from '~/server/meme/cached-meme.server'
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

const MEME_ID = 'meme-id'

const storeLibrary = async () => {
  await storeMeme({
    id: MEME_ID,
    contentLocale: 'UNIVERSAL',
    publishedAt: new Date()
  })
  await db.orm.public.Category.create({
    id: 'chats',
    title: 'Chats',
    slug: 'chats'
  })
  await db.orm.public.MemeCategory.create({
    memeId: MEME_ID,
    categoryId: 'chats'
  })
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

  beforeEach(async () => {
    await storeLibrary()
    vi.useFakeTimers()
    sql = spyOnSqlStatements()
  })

  afterEach(async () => {
    await invalidateCategoriesCache()
    reset()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it.each(['fr', 'en'] as const)(
    'should answer a second read without a SQL statement, in %s',
    async (locale) => {
      const fresh = await readPublicLists(locale)

      expect(sql.mock.calls.length).toBeGreaterThan(0)

      sql.mockClear()

      expect(fresh).toMatchObject(await readPublicLists(locale))
      expect(sql).not.toHaveBeenCalled()
    }
  )

  it.each(['fr', 'en'] as const)(
    'should answer the first read after the nightly sync without a SQL statement, in %s',
    async (locale) => {
      await refreshTrendingMemes()
      await refreshCategoriesCache()
      sql.mockClear()

      await readPublicLists(locale)

      expect(sql).not.toHaveBeenCalled()
    }
  )

  it('should keep the Categories in memory for a minute, then read the cache', async () => {
    await Promise.all([
      readCachedCategoryMemeCounts('fr'),
      readCachedCategoryMemeCounts('fr')
    ])
    const get = vi.spyOn(cache, 'get')
    sql.mockClear()

    await readCachedCategoryMemeCounts('fr')

    expect(get).not.toHaveBeenCalled()

    vi.advanceTimersByTime(MINUTE)
    await readCachedCategoryMemeCounts('fr')

    expect(get).toHaveBeenCalledTimes(1)
    expect(sql).not.toHaveBeenCalled()
  })

  it('should read the Categories again after an edit', async () => {
    await readCachedCategories()
    sql.mockClear()

    await invalidateCategoriesCache()
    await readCachedCategories()

    expect(sql).toHaveBeenCalledTimes(1)
  })

  it.each(['fr', 'en'] as const)(
    'should drop an archived Meme from the trending list, in %s',
    async (locale) => {
      expect(await readTrendingMemes(locale)).toHaveLength(1)

      await db.orm.public.Meme.where({ id: MEME_ID }).updateAndCount({
        status: MemeStatus.ARCHIVED
      })

      const withdrawal = withdrawMeme(MEME_ID)
      await vi.advanceTimersByTimeAsync(0)

      expect(await readTrendingMemes(locale)).toStrictEqual([])

      await vi.runAllTimersAsync()

      expect(await withdrawal).toBe(true)
    }
  )
})
