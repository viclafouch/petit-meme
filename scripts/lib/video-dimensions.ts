import { or } from '@prisma/orm-postgres/orm-client'
import { db } from '~/db/client.server'
import { toErrorText } from '~/helpers/error'
import { processWithConcurrency } from '~/helpers/promise'
import {
  listLibraryVideos,
  toVideoDimensions
} from '~/server/platforms/bunny.server'

const CONCURRENCY = 3

type BackfillResult = 'done' | 'to-process' | 'unknown-dimensions' | 'failed'

const buildDimensionsByBunnyId = async () => {
  const libraryVideos = await listLibraryVideos()

  return new Map(
    libraryVideos.flatMap((libraryVideo) => {
      const dimensions = toVideoDimensions(libraryVideo)

      return dimensions ? [[libraryVideo.guid, dimensions] as const] : []
    })
  )
}

export const backfillVideoDimensions = async (dryRun: boolean) => {
  const videos = await db.orm.public.Video.where(({ width, height }) => {
    return or(width.isNull(), height.isNull())
  })
    .select('id', 'bunnyId')
    .orderBy(({ id }) => {
      return id.asc()
    })
    .all()
  console.log(`Found ${videos.length} videos without dimensions\n`)

  const dimensionsByBunnyId = await buildDimensionsByBunnyId()

  return processWithConcurrency(
    videos,
    CONCURRENCY,
    async ({ id, bunnyId }, index): Promise<BackfillResult> => {
      const prefix = `  [${index + 1}/${videos.length}] ${bunnyId}`
      const dimensions = dimensionsByBunnyId.get(bunnyId)

      if (!dimensions) {
        console.log(`${prefix} unknown-dimensions`)

        return 'unknown-dimensions'
      }

      if (dryRun) {
        console.log(`${prefix} to-process`)

        return 'to-process'
      }

      try {
        await db.orm.public.Video.where({ id }).updateAndCount(dimensions)
        console.log(`${prefix} done`)

        return 'done'
      } catch (error) {
        console.error(`${prefix} FAILED: ${toErrorText(error)}`)

        return 'failed'
      }
    }
  )
}
