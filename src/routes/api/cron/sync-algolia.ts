import { createFileRoute } from '@tanstack/react-router'
import { MEME_ALGOLIA_INCLUDE, type MemeAlgoliaData } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import { cronLogger } from '~/lib/logger'
import { buildCronHandler } from '~/server/http/cron-handler.server'
import { replaceAllIndicesWithMemes } from '~/server/meme/meme-index.server'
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

export const Route = createFileRoute('/api/cron/sync-algolia')({
  server: {
    handlers: {
      GET: buildCronHandler({
        log,
        run: async () => {
          const allMemes = await fetchAllMemes({ memes: [] })

          const results = await replaceAllIndicesWithMemes(allMemes)

          await invalidateAlgoliaCache()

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
