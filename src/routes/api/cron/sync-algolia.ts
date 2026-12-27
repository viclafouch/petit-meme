import { createFileRoute } from '@tanstack/react-router'
import { MEME_ALGOLIA_INCLUDE, type MemeAlgoliaData } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import { cronLogger } from '~/lib/logger'
import { refreshCategoriesCache } from '~/server/category/category.server'
import { buildCronHandler } from '~/server/http/cron-handler.server'
import { refreshMemes } from '~/server/meme/cached-meme.server'
import { refreshLibraryIndex } from '~/server/meme/library-index.server'
import { replaceAllIndicesWithMemes } from '~/server/meme/meme-index-sync.server'
import { refreshTrendingMemes } from '~/server/meme/trending.server'
import { invalidateAlgoliaCache } from '~/server/platforms/algolia-cache.server'

const log = cronLogger.child({ job: 'sync-algolia' })

const BATCH_SIZE = 500

type FetchAllMemesParams = {
  memes: MemeAlgoliaData[]
  cursor?: string
}

const fetchAllMemes = async ({
  memes,
  cursor
}: FetchAllMemesParams): Promise<MemeAlgoliaData[]> => {
  const batch = await prismaClient.meme.findMany({
    take: BATCH_SIZE,
    ...(cursor === undefined ? {} : { skip: 1, cursor: { id: cursor } }),
    orderBy: { id: 'asc' },
    include: MEME_ALGOLIA_INCLUDE
  })

  if (batch.length === 0) {
    return memes
  }

  return fetchAllMemes({
    memes: [...memes, ...batch],
    cursor: batch.at(-1)?.id
  })
}

const refreshLibraryCache = async (memes: MemeAlgoliaData[]) => {
  await refreshMemes(
    memes.map(({ id }) => {
      return id
    })
  )
  await Promise.all([
    refreshTrendingMemes(),
    refreshCategoriesCache(),
    refreshLibraryIndex()
  ])
}

export const Route = createFileRoute('/api/cron/sync-algolia')({
  server: {
    handlers: {
      GET: buildCronHandler({
        log,
        run: async () => {
          const allMemes = await fetchAllMemes({ memes: [] })

          const results = await replaceAllIndicesWithMemes(allMemes)

          await invalidateAlgoliaCache()
          await refreshLibraryCache(allMemes)

          const indices = Object.fromEntries(
            results.map(({ locale, count }) => {
              return [locale, count]
            })
          )

          log.info({ totalMemes: allMemes.length, indices }, 'Sync completed')

          return { totalMemes: allMemes.length, indices }
        }
      })
    }
  }
})
