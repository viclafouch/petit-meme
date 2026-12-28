import type React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { captureWithFeature } from '~/lib/sentry'
import { invalidateAdminMemesOverview } from '~/queries/admin/meme'
import {
  createMemesFromTweet,
  type TweetVideos
} from '~/server/admin/import/import.functions'
import type { TweetVideoImport } from '~/server/admin/import/tweet-import.server'

const markImportedVideos = (
  tweet: TweetVideos,
  imports: readonly TweetVideoImport[]
): TweetVideos => {
  const memeIds = new Map(
    imports.map(({ url, memeId }) => {
      return [url, memeId]
    })
  )

  return {
    ...tweet,
    videos: tweet.videos.map((video) => {
      return { ...video, memeId: memeIds.get(video.url) ?? video.memeId }
    })
  }
}

type UseTweetImportParams = {
  tweet: TweetVideos
  setTweet: React.Dispatch<React.SetStateAction<TweetVideos | null>>
  onImported: (memeIds: string[]) => Promise<void>
}

export const useTweetImport = ({
  tweet,
  setTweet,
  onImported
}: UseTweetImportParams) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationKey: ['import-memes-from-tweet'],
    mutationFn: (videoUrls: string[]) => {
      return createMemesFromTweet({
        data: { tweetUrl: tweet.tweetUrl, videoUrls }
      })
    },
    onSuccess: async (imports) => {
      const memeIds = imports.flatMap(({ memeId }) => {
        return memeId === null ? [] : [memeId]
      })

      if (memeIds.length === imports.length) {
        await onImported(memeIds)

        return
      }

      await invalidateAdminMemesOverview(queryClient)
      setTweet(markImportedVideos(tweet, imports))
    },
    onError: (error) => {
      captureWithFeature(error, 'admin-meme-import')
    }
  })
}
