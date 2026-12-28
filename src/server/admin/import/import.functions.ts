import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { HTTP_STATUS } from '~/constants/http'
import { MEME_FILE_IMPORT_SCHEMA } from '~/constants/meme-form'
import { TWEET_LINK_SCHEMA } from '~/constants/url'
import { createMemeWithVideo } from '~/server/admin/import/meme-creation.server'
import {
  importTweetVideos,
  readTweetForCreator
} from '~/server/admin/import/tweet-import.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import { throwWithStatus } from '~/server/http/http.server'
import { fetchTweetVideo, TweetError } from '~/server/platforms/twitter.server'

export const getTweetVideos = createServerFn({ method: 'GET' })
  .validator(TWEET_LINK_SCHEMA)
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: tweetUrl, context }) => {
    const { videos, meantVideoUrl } = await readTweetForCreator({
      tweetUrl,
      adminId: context.user.id
    })

    return {
      tweetUrl,
      meantVideoUrl,
      videos: videos.map(({ url, origin, posterUrl, durationMs, memeId }) => {
        return { url, origin, posterUrl, durationMs, memeId }
      })
    }
  })

export type TweetVideos = Awaited<ReturnType<typeof getTweetVideos>>

export const getTweetVideoFile = createServerFn({ method: 'GET' })
  .validator(z.object({ tweetUrl: TWEET_LINK_SCHEMA, videoUrl: z.url() }))
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data, context }) => {
    const { videos } = await readTweetForCreator({
      tweetUrl: data.tweetUrl,
      adminId: context.user.id
    })
    const video = videos.find(({ url }) => {
      return url === data.videoUrl
    })

    if (video === undefined) {
      return throwWithStatus(
        HTTP_STATUS.NOT_FOUND,
        new TweetError('video-unavailable')
      )
    }

    return new Response(await fetchTweetVideo(video), {
      headers: { 'Content-Type': 'video/mp4' }
    })
  })

export const createMemesFromTweet = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      tweetUrl: TWEET_LINK_SCHEMA,
      videoUrls: z.array(z.url()).min(1)
    })
  )
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data, context }) => {
    const { videos } = await readTweetForCreator({
      tweetUrl: data.tweetUrl,
      adminId: context.user.id
    })
    const chosenVideos = videos.filter(({ url }) => {
      return data.videoUrls.includes(url)
    })

    return importTweetVideos({
      videos: chosenVideos,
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
      video: values.video,
      adminId: context.user.id
    })
  })
