import React from 'react'
import { useMutation } from '@tanstack/react-query'
import { LazyTweetVideoPicker } from '~/routes/admin/-components/lazy-tweet-video-picker'
import {
  getTweetVideos,
  type TweetVideos
} from '~/server/admin/import/import.functions'

export const useTweetLookup = () => {
  const [tweet, setTweet] = React.useState<TweetVideos | null>(null)

  const billedReadMutation = useMutation({
    mutationKey: ['find-tweet-videos'],
    mutationFn: async (url: string) => {
      const [videos] = await Promise.all([
        getTweetVideos({ data: url }),
        LazyTweetVideoPicker.preload()
      ])

      return videos
    },
    onSuccess: setTweet
  })

  return {
    tweet,
    setTweet,
    findVideos: billedReadMutation.mutate,
    isStarted: !billedReadMutation.isIdle,
    isFinding: billedReadMutation.isPending,
    error: billedReadMutation.error
  }
}

export type TweetLookup = ReturnType<typeof useTweetLookup>
