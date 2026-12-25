import { filesize } from 'filesize'
import { z } from 'zod'
import { or } from '@prisma/orm-postgres/orm-client'
import { createServerFn } from '@tanstack/react-start'
import { HTTP_STATUS } from '~/constants/http'
import { DEFAULT_MEME_TITLE, MAX_SIZE_MEME_IN_BYTES } from '~/constants/meme'
import { MEME_FILE_IMPORT_SCHEMA } from '~/constants/meme-form'
import { TWEET_LINK_SCHEMA } from '~/constants/url'
import { db } from '~/db/client.server'
import { matchIsUniqueViolation } from '~/db/database-error.server'
import {
  MemeContentLocale as MemeContentLocaleEnum,
  MemeFillStatus,
  MemeStatus
} from '~/db/enums'
import { toLikeText } from '~/db/like-pattern.server'
import { extractTweetIdFromUrl } from '~/helpers/tweet-url'
import { adminLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import { baseLocale } from '~/paraglide/runtime'
import { logAuditAction } from '~/server/admin/audit/audit.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import { throwUnprocessable, throwWithStatus } from '~/server/http/http.server'
import { deleteMemeFiles } from '~/server/meme/meme-file.server'
import {
  deleteMemeFromAllIndices,
  syncMemeToAllIndices
} from '~/server/meme/meme-index.server'
import { toMemeRecordRow, withRecord } from '~/server/meme/meme-rows.server'
import { invalidateAlgoliaCache } from '~/server/platforms/algolia-cache.server'
import { safeAlgoliaOp } from '~/server/platforms/algolia.server'
import { createVideo, uploadVideo } from '~/server/platforms/bunny.server'
import { getTweetByUrl, getTweetMedia } from '~/server/platforms/twitter.server'

const TWITTER_MEDIA_HOSTNAME = /^(video|pbs)\.twimg\.com$/u

const TWEET_VIDEO_SCHEMA = z.object({
  videoUrl: z.url({ protocol: /^https$/u, hostname: TWITTER_MEDIA_HOSTNAME })
})

const throwTwitterUnavailable = (
  error: unknown,
  { url, message }: { url: string; message: string }
) => {
  adminLogger.error({ error, url }, message)
  captureWithFeature(error, 'admin-downloader')

  return throwWithStatus(
    HTTP_STATUS.BAD_GATEWAY,
    new Error(message, { cause: error })
  )
}

const fetchAsBase64 = async (url: string) => {
  try {
    const response = await fetch(url)

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`)
    }

    return Buffer.from(await response.arrayBuffer()).toString('base64')
  } catch (error) {
    return throwTwitterUnavailable(error, {
      url,
      message: 'Impossible de télécharger le média depuis Twitter'
    })
  }
}

type CreateMemeWithVideoParams = {
  buffer: Buffer<ArrayBuffer>
  adminId: string
  tweetUrl?: string
}

const ALREADY_IMPORTED_MESSAGE = 'Ce tweet est déjà dans la librairie'

export type ImportedMeme = {
  id: string
  isAlreadyImported: boolean
}

const findMemeIdByTweetId = async (tweetId: string) => {
  const tweetPath = toLikeText(`/status/${tweetId}`)
  const meme = await db.orm.public.Meme.where(({ tweetUrl }) => {
    return or(
      tweetUrl.like(`%${tweetPath}`),
      tweetUrl.like(`%${tweetPath}/%`),
      tweetUrl.like(`%${tweetPath}?%`)
    )
  })
    .select('id')
    .first()

  return meme?.id ?? null
}

const rollbackMemeCreation = async (memeId: string, bunnyId: string) => {
  await Promise.all([
    db.orm.public.Meme.where({ id: memeId })
      .deleteAndCount()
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

const createMemeWithVideo = async ({
  buffer,
  tweetUrl,
  adminId
}: CreateMemeWithVideoParams): Promise<ImportedMeme> => {
  const title = DEFAULT_MEME_TITLE
  const { videoId } = await createVideo(title)
  const meme = await db.orm.public.Meme.with(withRecord)
    .create({
      title,
      tweetUrl,
      status: MemeStatus.PENDING,
      fillStatus: MemeFillStatus.WAITING,
      contentLocale: MemeContentLocaleEnum.FR,
      video: (video) => {
        return video.create({ duration: 0, bunnyId: videoId })
      },
      translations: (translations) => {
        return translations.create({
          locale: baseLocale,
          title,
          description: '',
          keywords: []
        })
      }
    })
    .catch(async (error: unknown) => {
      await deleteMemeFiles(videoId)

      if (matchIsUniqueViolation(error)) {
        return throwWithStatus(
          HTTP_STATUS.CONFLICT,
          new Error(ALREADY_IMPORTED_MESSAGE, { cause: error })
        )
      }

      throw error
    })

  try {
    await Promise.all([
      safeAlgoliaOp(syncMemeToAllIndices(toMemeRecordRow(meme))),
      uploadVideo(videoId, buffer)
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

  void logAuditAction({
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

  return { id: meme.id, isAlreadyImported: false }
}

export const getTweet = createServerFn({ method: 'GET' })
  .validator((url: string) => {
    return TWEET_LINK_SCHEMA.parse(url)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: url }) => {
    try {
      return await getTweetByUrl(url)
    } catch (error) {
      return throwTwitterUnavailable(error, {
        url,
        message: 'Impossible de récupérer le tweet'
      })
    }
  })

export const getTweetVideo = createServerFn({ method: 'GET' })
  .validator((data) => {
    return TWEET_VIDEO_SCHEMA.parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data }) => {
    return fetchAsBase64(data.videoUrl)
  })

export const createMemeFromTweet = createServerFn({ method: 'POST' })
  .validator((url: string) => {
    return TWEET_LINK_SCHEMA.parse(url)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: url, context }): Promise<ImportedMeme> => {
    const tweetId = extractTweetIdFromUrl(url)
    const existingMemeId = tweetId ? await findMemeIdByTweetId(tweetId) : null

    if (existingMemeId) {
      adminLogger.info(
        { memeId: existingMemeId, tweetId },
        'Tweet already imported'
      )

      return { id: existingMemeId, isAlreadyImported: true }
    }

    const tweet = await getTweetByUrl(url)
    const media = await getTweetMedia(tweet.video.url, tweet.poster.url)
    const videoSize = filesize(media.video.blob.size)

    if (media.video.blob.size > MAX_SIZE_MEME_IN_BYTES) {
      adminLogger.warn(
        { tweetId: tweet.id, size: videoSize },
        'Video size too big from Twitter'
      )

      return throwUnprocessable(`La vidéo est trop volumineuse : ${videoSize}`)
    }

    return createMemeWithVideo({
      buffer: Buffer.from(await media.video.blob.arrayBuffer()),
      tweetUrl: tweet.url,
      adminId: context.user.id
    })
  })

export const createMemeFromFile = createServerFn({ method: 'POST' })
  .validator((data) => {
    const formData = z.instanceof(FormData).parse(data)

    return MEME_FILE_IMPORT_SCHEMA.parse({
      video: formData.get('video')
    })
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: values, context }) => {
    return createMemeWithVideo({
      buffer: Buffer.from(await values.video.arrayBuffer()),
      adminId: context.user.id
    })
  })
