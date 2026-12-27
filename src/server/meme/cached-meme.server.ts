import { z } from 'zod'
import { createServerOnlyFn } from '@tanstack/react-start'
import { waitUntil } from '@vercel/functions'
import { FIVE_MINUTES_IN_SECONDS } from '~/constants/time'
import { MemeStatus } from '~/db/generated/prisma/enums'
import { processWithConcurrency } from '~/helpers/promise'
import { captureWithFeature } from '~/lib/sentry'
import { locales } from '~/paraglide/runtime'
import {
  getLibraryCache,
  MEME_PAGE_SCHEMA,
  TWO_NIGHTLY_SYNCS_TTL
} from '~/server/meme/library-cache.server'
import { toLibraryIndexCacheKey } from '~/server/meme/library-index.server'
import {
  findMemePageData,
  type MemePageData
} from '~/server/meme/meme-page.server'
import { toTrendingCacheKey } from '~/server/meme/trending.server'
import {
  EXPIRABLE_MAX_LOAD_MS,
  expireRuntimeCacheKeys,
  fetchThroughRuntimeCache,
  refreshRuntimeCache
} from '~/server/platforms/vercel-runtime-cache.server'

const MEME_ID_PATTERN = /^[\da-z-]{1,64}$/u

const NOT_FOUND_TTL = 2 * FIVE_MINUTES_IN_SECONDS

const REFRESH_CONCURRENCY = 5

const CACHED_MEME_SCHEMA = z.object({
  meme: MEME_PAGE_SCHEMA.nullable()
}) satisfies z.ZodType<{ meme: MemePageData | null }>

const toMemeCacheKey = (memeId: string) => {
  return `meme-${memeId}`
}

export const toMemeCacheTag = toMemeCacheKey

const buildMemeCacheEntry = (memeId: string) => {
  return {
    cache: getLibraryCache(),
    key: toMemeCacheKey(memeId),
    schema: CACHED_MEME_SCHEMA,
    maxLoadMs: EXPIRABLE_MAX_LOAD_MS,
    fetchFresh: async () => {
      return { meme: await findMemePageData(memeId) }
    },
    toOptions: ({ meme }: z.output<typeof CACHED_MEME_SCHEMA>) => {
      if (meme === null) {
        return { ttl: NOT_FOUND_TTL }
      }

      return meme.status === MemeStatus.PUBLISHED
        ? { ttl: TWO_NIGHTLY_SYNCS_TTL }
        : null
    }
  }
}

export const readMeme = createServerOnlyFn(
  async (memeId: string): Promise<MemePageData | null> => {
    if (!MEME_ID_PATTERN.test(memeId)) {
      return null
    }

    const { meme } = await fetchThroughRuntimeCache(buildMemeCacheEntry(memeId))

    return meme
  }
)

export const readPublishedMeme = createServerOnlyFn(async (memeId: string) => {
  const meme = await readMeme(memeId)

  return meme?.status === MemeStatus.PUBLISHED ? meme : null
})

export const refreshMemes = createServerOnlyFn(async (memeIds: string[]) => {
  await processWithConcurrency(memeIds, REFRESH_CONCURRENCY, (memeId) => {
    return refreshRuntimeCache(buildMemeCacheEntry(memeId))
  })
})

const expireKeysShowingMeme = (memeId: string) => {
  return expireRuntimeCacheKeys({
    cache: getLibraryCache(),
    keys: [
      toMemeCacheKey(memeId),
      ...locales.map(toTrendingCacheKey),
      ...locales.map(toLibraryIndexCacheKey)
    ]
  })
}

export const withdrawMeme = createServerOnlyFn(async (memeId: string) => {
  const [isExpired] = await Promise.all([
    expireKeysShowingMeme(memeId),
    getLibraryCache().expireTag(toMemeCacheTag(memeId))
  ])

  return isExpired
})

const reportThrownError = async (refresh: Promise<void>) => {
  try {
    await refresh
  } catch (error) {
    captureWithFeature(error, 'library-cache')
  }
}

const replaceCachedMeme = async (memeId: string) => {
  if (!(await expireKeysShowingMeme(memeId))) {
    throw new Error(`The cache may still hold the old Meme ${memeId}`)
  }

  await refreshMemes([memeId])
}

export const refreshMemeInBackground = createServerOnlyFn((memeId: string) => {
  waitUntil(reportThrownError(replaceCachedMeme(memeId)))
})

export const refreshMemesInBackground = createServerOnlyFn(
  (memeIds: string[]) => {
    waitUntil(reportThrownError(refreshMemes(memeIds)))
  }
)
