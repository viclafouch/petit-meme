import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { prismaClient } from '~/db/client.server'
import { processWithConcurrency } from '~/helpers/promise'
import { cronLogger } from '~/lib/logger'
import { buildCronHandler } from '~/server/http/cron-handler.server'
import { fetchWithZod } from '~/server/http/fetch.server'
import {
  buildLibraryApiUrl,
  getBunnyHeaders
} from '~/server/platforms/bunny.server'

const log = cronLogger.child({ job: 'sync-bunny-titles' })

const BATCH_SIZE = 500
const CONCURRENCY = 5

const updateVideoTitle = async (videoId: string, title: string) => {
  return fetchWithZod(
    z.object({ success: z.literal(true) }),
    buildLibraryApiUrl(`/videos/${videoId}`),
    {
      method: 'POST',
      headers: getBunnyHeaders(),
      body: JSON.stringify({ title })
    }
  )
}

type SyncTitlesFromParams = {
  totalProcessed: number
  cursor?: string
}

const syncTitlesFrom = async ({
  totalProcessed,
  cursor
}: SyncTitlesFromParams): Promise<number> => {
  const memes = await prismaClient.meme.findMany({
    take: BATCH_SIZE,
    ...(cursor === undefined ? {} : { skip: 1, cursor: { id: cursor } }),
    orderBy: { id: 'asc' },
    include: { video: true }
  })

  if (memes.length === 0) {
    return totalProcessed
  }

  await processWithConcurrency(memes, CONCURRENCY, async (meme) => {
    await updateVideoTitle(meme.video.bunnyId, meme.title)
    log.debug({ title: meme.title }, 'Updated meme title on Bunny')
  })

  const processedCount = totalProcessed + memes.length
  log.info({ totalProcessed: processedCount }, 'Batch processed')

  return syncTitlesFrom({
    totalProcessed: processedCount,
    cursor: memes.at(-1)?.id
  })
}

export const Route = createFileRoute('/api/cron/sync-bunny-titles')({
  server: {
    handlers: {
      GET: buildCronHandler({
        log,
        run: async () => {
          const totalProcessed = await syncTitlesFrom({ totalProcessed: 0 })

          log.info({ totalProcessed }, 'Completed')

          return { totalProcessed }
        }
      })
    }
  }
})
