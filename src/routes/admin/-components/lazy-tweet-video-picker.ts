import { lazyComponent } from '~/lib/lazy-component'

export const LazyTweetVideoPicker = lazyComponent(async () => {
  const { TweetVideoPicker } =
    await import('~/routes/admin/-components/tweet-video-picker')

  return TweetVideoPicker
})
