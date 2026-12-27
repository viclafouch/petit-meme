import { createFileRoute } from '@tanstack/react-router'
import type { MemeAlgoliaData } from '~/constants/meme'
import { cronLogger } from '~/lib/logger'
import { refreshCategoriesCache } from '~/server/category/category.server'
import { buildCronHandler } from '~/server/http/cron-handler.server'
import { refreshMemes } from '~/server/meme/cached-meme.server'
import { replaceAllIndicesWithMemes } from '~/server/meme/meme-index-sync.server'
import { findAllMemeRecordRows } from '~/server/meme/meme-rows.server'
import { refreshTrendingMemes } from '~/server/meme/trending.server'
import { invalidateAlgoliaCache } from '~/server/platforms/algolia-cache.server'

const log = cronLogger.child({ job: 'sync-algolia' })

const refreshLibraryCache = async (memes: MemeAlgoliaData[]) => {
  await refreshMemes(
    memes.map(({ id }) => {
      return id
    })
  )
  await Promise.all([refreshTrendingMemes(), refreshCategoriesCache()])
}

export const Route = createFileRoute('/api/cron/sync-algolia')({
  server: {
    handlers: {
      GET: buildCronHandler({
        log,
        run: async () => {
          const allMemes = await findAllMemeRecordRows()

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
