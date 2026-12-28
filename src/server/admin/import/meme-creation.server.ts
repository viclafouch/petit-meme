import { DEFAULT_MEME_TITLE, MEME_ALGOLIA_INCLUDE } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import {
  MemeContentLocale as MemeContentLocaleEnum,
  MemeFillStatus,
  MemeStatus
} from '~/db/generated/prisma/enums'
import { matchIsPrismaError } from '~/db/prisma-error.server'
import { adminLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import { baseLocale } from '~/paraglide/runtime'
import { logAuditAction } from '~/server/admin/audit/audit.server'
import { deleteMemeFiles } from '~/server/meme/meme-file.server'
import {
  deleteMemeFromAllIndices,
  syncMemeToAllIndices
} from '~/server/meme/meme-index-sync.server'
import { invalidateAlgoliaCache } from '~/server/platforms/algolia-cache.server'
import { safeAlgoliaOp } from '~/server/platforms/algolia.server'
import { createVideo, uploadVideo } from '~/server/platforms/bunny.server'
import { TweetError } from '~/server/platforms/twitter.server'

type CreateMemeWithVideoParams = {
  video: Blob
  adminId: string
  tweetUrl?: string
}

const rollbackMemeCreation = async (memeId: string, bunnyId: string) => {
  await Promise.all([
    prismaClient.meme
      .delete({ where: { id: memeId } })
      .catch((cleanupError: unknown) => {
        adminLogger.error(
          { error: cleanupError, memeId },
          'Failed to rollback meme from DB'
        )
      }),
    safeAlgoliaOp(deleteMemeFromAllIndices(memeId)),
    deleteMemeFiles(bunnyId)
  ])
}

export const createMemeWithVideo = async ({
  video,
  tweetUrl,
  adminId
}: CreateMemeWithVideoParams) => {
  const title = DEFAULT_MEME_TITLE
  const { videoId } = await createVideo(title)
  const meme = await prismaClient.meme
    .create({
      data: {
        title,
        tweetUrl,
        status: MemeStatus.PENDING,
        fillStatus: MemeFillStatus.WAITING,
        contentLocale: MemeContentLocaleEnum.FR,
        video: {
          create: {
            duration: 0,
            bunnyId: videoId
          }
        },
        translations: {
          create: {
            locale: baseLocale,
            title,
            description: '',
            keywords: []
          }
        }
      },
      include: MEME_ALGOLIA_INCLUDE
    })
    .catch(async (error: unknown) => {
      await deleteMemeFiles(videoId)

      if (matchIsPrismaError(error, 'UNIQUE_CONSTRAINT_FAILED')) {
        throw new TweetError('already-imported', { cause: error })
      }

      throw error
    })

  try {
    await Promise.all([
      safeAlgoliaOp(syncMemeToAllIndices(meme)),
      uploadVideo(videoId, video)
    ])
  } catch (error) {
    captureWithFeature(error, 'admin-meme-edit')
    adminLogger.error(
      { error, memeId: meme.id, bunnyVideoId: videoId },
      'Upload/Algolia failed after DB create, rolling back'
    )
    await rollbackMemeCreation(meme.id, videoId)
    throw error
  }

  await invalidateAlgoliaCache()

  logAuditAction({
    action: 'create',
    actingAdminId: adminId,
    targetId: meme.id,
    targetType: 'meme',
    metadata: {
      title,
      source: tweetUrl ? 'twitter' : 'upload'
    }
  })

  adminLogger.info({ memeId: meme.id, tweetUrl }, 'Meme created')

  return meme.id
}
