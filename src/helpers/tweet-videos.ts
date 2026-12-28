import { z } from 'zod'
import {
  extractTweetIdFromUrl,
  extractTweetMediaPosition
} from '~/helpers/tweet-url'

export const TWEET_VIDEO_SCHEMA = z.object({
  url: z.url(),
  tweetId: z.string(),
  position: z.int(),
  origin: z.enum(['own', 'quoted', 'parent']),
  sourceTweetId: z.string().nullable(),
  posterUrl: z.url().nullable(),
  durationMs: z.number().nullable(),
  files: z.array(z.object({ url: z.url(), bitRate: z.number() }))
})

export type TweetVideo = z.infer<typeof TWEET_VIDEO_SCHEMA>

export type TweetVideoOrigin = TweetVideo['origin']

type LocatedVideo = Pick<
  TweetVideo,
  'url' | 'tweetId' | 'position' | 'sourceTweetId'
>

const matchIsMeantByPosition = (
  tweetUrl: string,
  { position }: LocatedVideo
) => {
  return extractTweetMediaPosition(tweetUrl) === position
}

const findLinkedOrFirstVideo = <TVideo extends LocatedVideo>(
  videos: readonly TVideo[],
  tweetUrl: string
) => {
  const tweetId = extractTweetIdFromUrl(tweetUrl)
  const tweetVideos = videos.filter((video) => {
    return video.tweetId === tweetId
  })

  return (
    tweetVideos.find((video) => {
      return matchIsMeantByPosition(tweetUrl, video)
    }) ??
    tweetVideos[0] ??
    videos.find((video) => {
      return (
        video.sourceTweetId === tweetId &&
        extractTweetMediaPosition(tweetUrl) === null
      )
    })
  )
}

export const findOnlyOrLinkedVideo = <TVideo extends LocatedVideo>(
  videos: readonly TVideo[],
  tweetUrl: string
) => {
  if (videos.length === 1) {
    return videos[0]
  }

  const linkedVideo = findLinkedOrFirstVideo(videos, tweetUrl)

  return linkedVideo && matchIsMeantByPosition(tweetUrl, linkedVideo)
    ? linkedVideo
    : undefined
}

type TweetMeme = {
  id: string
  tweetUrl: string | null
}

export const mapMemeIdsByVideoUrl = (
  videos: readonly LocatedVideo[],
  memes: readonly TweetMeme[]
) => {
  return new Map(
    memes.flatMap(({ id, tweetUrl }) => {
      const video =
        tweetUrl === null ? null : findLinkedOrFirstVideo(videos, tweetUrl)

      return video ? [[video.url, id] as const] : []
    })
  )
}
