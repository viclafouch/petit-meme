import { HTTP_STATUS } from '~/constants/http'
import { prismaClient } from '~/db/client.server'
import { processWithConcurrency } from '~/helpers/promise'
import {
  findOnlyOrLinkedVideo,
  mapMemeIdsByVideoUrl,
  type TweetVideo
} from '~/helpers/tweet-videos'
import { adminLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import { createMemeWithVideo } from '~/server/admin/import/meme-creation.server'
import { payForXObjects } from '~/server/admin/import/x-budget.server'
import { throwWithStatus } from '~/server/http/http.server'
import {
  fetchTweetVideo,
  listTweetVideos,
  TweetError
} from '~/server/platforms/twitter.server'

const listMemesOfTweets = (tweetIds: readonly string[]) => {
  return prismaClient.meme.findMany({
    where: {
      OR: tweetIds.map((tweetId) => {
        return { tweetUrl: { contains: tweetId } }
      })
    },
    select: { id: true, tweetUrl: true }
  })
}

const findMemeIds = async (videos: readonly TweetVideo[]) => {
  const tweetIds = videos.flatMap(({ tweetId, sourceTweetId }) => {
    return sourceTweetId === null ? [tweetId] : [tweetId, sourceTweetId]
  })
  const memes = await listMemesOfTweets([...new Set(tweetIds)])

  return mapMemeIdsByVideoUrl(videos, memes)
}

type ImportableVideo = TweetVideo & {
  memeId: string | null
}

type ReadTweetForCreatorParams = {
  tweetUrl: string
  adminId: string
}

export const readTweetForCreator = async ({
  tweetUrl,
  adminId
}: ReadTweetForCreatorParams) => {
  try {
    const videos = await listTweetVideos({
      tweetUrl,
      payForObjects: (count) => {
        return payForXObjects({ count, tweetUrl, adminId })
      }
    })
    const memeIds = await findMemeIds(videos)

    return {
      meantVideoUrl: findOnlyOrLinkedVideo(videos, tweetUrl)?.url ?? null,
      videos: videos.map((video): ImportableVideo => {
        return { ...video, memeId: memeIds.get(video.url) ?? null }
      })
    }
  } catch (error) {
    if (error instanceof TweetError) {
      return throwWithStatus(HTTP_STATUS.UNPROCESSABLE_CONTENT, error)
    }

    throw error
  }
}

type ImportTweetVideoParams = {
  video: ImportableVideo
  adminId: string
}

export type TweetVideoImport = {
  url: string
  memeId: string | null
  error: string | null
}

const UPLOAD_FAILED_MESSAGE = 'L’envoi vers Bunny a échoué, réessaie'

const importTweetVideo = async ({
  video,
  adminId
}: ImportTweetVideoParams): Promise<TweetVideoImport> => {
  const { url, memeId: existingMemeId } = video

  if (existingMemeId !== null) {
    return { url, memeId: existingMemeId, error: null }
  }

  try {
    const memeId = await createMemeWithVideo({
      video: await fetchTweetVideo(video),
      tweetUrl: url,
      adminId
    })

    return { url, memeId, error: null }
  } catch (error) {
    adminLogger.error({ error, url }, 'Import of a tweet video failed')

    if (!(error instanceof TweetError && error.reason === 'video-too-large')) {
      captureWithFeature(error, 'admin-meme-import')
    }

    return {
      url,
      memeId: null,
      error: error instanceof TweetError ? error.message : UPLOAD_FAILED_MESSAGE
    }
  }
}

const PARALLEL_IMPORTS = 3

type ImportTweetVideosParams = {
  videos: ImportableVideo[]
  adminId: string
}

export const importTweetVideos = ({
  videos,
  adminId
}: ImportTweetVideosParams) => {
  return processWithConcurrency(videos, PARALLEL_IMPORTS, (video) => {
    return importTweetVideo({ video, adminId })
  })
}
